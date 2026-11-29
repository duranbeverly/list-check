// Optional: also block people who opted out in Action Network.
// The member list never leaves the browser. When VITE_OPTOUT_API_URL is set at build time,
// the page downloads the hashed opt-out list from the List Check server and every match
// happens here. Without it, List Check works exactly as before and makes no extra requests.
import type { Member } from './types';

export type Freshness = 'fresh' | 'stale' | 'critical' | 'never_synced';

export interface ExternalOptOuts {
  source: 'Action Network';
  hashes: string[];
  lastGoodSyncAt: string | null;
  freshness: Freshness;
}

export type ExternalOptOutState =
  | { kind: 'off' }
  | { kind: 'loaded'; data: ExternalOptOuts }
  | { kind: 'unreachable' };

export const OPT_OUT_API_URL: string = import.meta.env.VITE_OPTOUT_API_URL ?? '';

// Must match the server exactly: SHA-256 of the +1 (E.164) number, as lowercase hex.
export async function hashPhone(e164: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(e164));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function loadExternalOptOuts(
  apiUrl: string = OPT_OUT_API_URL,
  fetchImpl: typeof fetch = fetch,
): Promise<ExternalOptOutState> {
  if (!apiUrl) return { kind: 'off' };
  try {
    const base = apiUrl.replace(/\/$/, '');
    const [statusResponse, hashesResponse] = await Promise.all([
      fetchImpl(`${base}/api/suppression/status`),
      fetchImpl(`${base}/api/suppression/hashes`),
    ]);
    if (!statusResponse.ok || !hashesResponse.ok) return { kind: 'unreachable' };
    const status = (await statusResponse.json()) as { lastGoodSyncAt: string | null; freshness: Freshness };
    const { hashes } = (await hashesResponse.json()) as { hashes: string[] };
    return {
      kind: 'loaded',
      data: { source: 'Action Network', hashes, lastGoodSyncAt: status.lastGoodSyncAt, freshness: status.freshness },
    };
  } catch {
    return { kind: 'unreachable' };
  }
}

// Returns the clean phone numbers on this list that opted out in Action Network.
export async function findExternalOptOutPhones(
  members: Member[],
  hashes: ReadonlySet<string>,
): Promise<Set<string>> {
  const matched = new Set<string>();
  if (hashes.size === 0) return matched;
  const checked = new Set<string>();
  for (const member of members) {
    if (!member.phone?.ok || checked.has(member.phone.phone)) continue;
    checked.add(member.phone.phone);
    if (hashes.has(await hashPhone(member.phone.phone))) matched.add(member.phone.phone);
  }
  return matched;
}

// Staff can ask for a fresh sync from the page. The server allows one start per 5 minutes.
export async function requestSync(
  apiUrl: string = OPT_OUT_API_URL,
  fetchImpl: typeof fetch = fetch,
): Promise<'started' | 'already_recent' | 'failed'> {
  if (!apiUrl) return 'failed';
  try {
    const response = await fetchImpl(`${apiUrl.replace(/\/$/, '')}/api/suppression/request-sync`, { method: 'POST' });
    if (!response.ok) return 'failed';
    const { status } = (await response.json()) as { status: string };
    return status === 'started' || status === 'already_recent' ? status : 'failed';
  } catch {
    return 'failed';
  }
}

// When Action Network opt-outs can't be trusted, staff must type CONTINUE before downloading
// the ready list: a failed sync, data over 72 hours old, no sync yet, or the server unreachable.
export function needsTypedConfirmation(state: ExternalOptOutState): boolean {
  if (state.kind === 'off') return false;
  if (state.kind === 'unreachable') return true;
  return state.data.freshness === 'critical' || state.data.freshness === 'never_synced';
}

// Offer "Request a sync" whenever the data isn't fresh.
export function canRequestSync(state: ExternalOptOutState): boolean {
  return state.kind === 'loaded' && state.data.freshness !== 'fresh';
}

export type ExternalOptOutTone = 'ok' | 'warning' | 'error';

export function externalOptOutTone(state: ExternalOptOutState): ExternalOptOutTone {
  if (state.kind !== 'loaded') return 'error';
  if (state.data.freshness === 'fresh') return 'ok';
  return state.data.freshness === 'stale' ? 'warning' : 'error';
}

// Plain-language status for the results page.
export function describeExternalOptOuts(state: ExternalOptOutState, now: Date = new Date()): string {
  if (state.kind === 'off') return '';
  if (state.kind === 'unreachable') {
    return "Couldn't reach Action Network opt-outs, so this check used only your file.";
  }
  const { lastGoodSyncAt, freshness } = state.data;
  if (freshness === 'never_synced' || !lastGoodSyncAt) {
    return 'Action Network opt-outs haven\'t synced yet, so this check used only your file.';
  }
  const age = describeAge(now.getTime() - Date.parse(lastGoodSyncAt));
  if (freshness === 'critical') {
    return `Action Network opt-outs are out of date (last synced ${age} ago). People who opted out since then may still be on the ready list.`;
  }
  if (freshness === 'stale') {
    return `Action Network opt-outs last synced ${age} ago. Anyone who opted out since then won't be caught yet.`;
  }
  return `Also checked Action Network opt-outs, synced ${age} ago.`;
}

// Results are a snapshot. Once they're older than this, new Action Network opt-outs may be
// missing, so the ready downloads ask for a fresh check. The server syncs every 15 minutes.
export const RESULTS_MAX_AGE_MS = 60 * 60_000;

export function resultsAreOld(checkedAt: number, now: number = Date.now()): boolean {
  return now - checkedAt > RESULTS_MAX_AGE_MS;
}

export function describeOldResults(checkedAt: number, now: number = Date.now()): string {
  return `These results are from ${describeAge(now - checkedAt)} ago. Check the file again to include the newest Action Network opt-outs.`;
}

function describeAge(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'}`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} hour${hours === 1 ? '' : 's'}`;
  const days = Math.round(hours / 24);
  return `${days} days`;
}
