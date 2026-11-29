import { readFileSync } from 'node:fs';
import Papa from 'papaparse';
import { describe, expect, it } from 'vitest';
import { guessColumns } from '../src/columns';
import {
  canRequestSync,
  describeExternalOptOuts,
  needsTypedConfirmation,
  RESULTS_MAX_AGE_MS,
  describeOldResults,
  resultsAreOld,
  requestSync,
  type ExternalOptOutState,
  type ExternalOptOuts,
  type Freshness,
  findExternalOptOutPhones,
  hashPhone,
  loadExternalOptOuts,
} from '../src/externalOptOuts';
import { checkList, findDuplicates, formatReviewReason, toMembers } from '../src/rules';
import type { RawRow } from '../src/types';

function sampleMembers() {
  const csv = readFileSync(new URL('../public/sample-members.csv', import.meta.url), 'utf8');
  const results = Papa.parse<RawRow>(csv, { header: true, skipEmptyLines: false, delimiter: ',' });
  return toMembers(results.data, guessColumns(results.meta.fields ?? []));
}

describe('hashPhone', () => {
  // Same vectors the List Check server's tests use: the browser and server must agree byte for byte.
  it('matches the server hash for a clean +1 number', async () => {
    expect(await hashPhone('+15715550101')).toBe('f7cec6375c547017e576ff4deffb5219dd9b51e79f7811145019ce3646ff7071');
    expect(await hashPhone('+15715550111')).toBe('ba4b7401dd6f1dd047ce0765ff62cb1da6cc7b355bc62114bb5ad23ff74bfdac');
  });
});

describe('Action Network opt-outs', () => {
  it('moves people who opted out in Action Network to opted out, with a plain reason', async () => {
    const members = sampleMembers();
    const hashes = new Set([await hashPhone('+15715550101'), await hashPhone('+15715550111')]);
    const phones = await findExternalOptOutPhones(members, hashes);
    expect([...phones].sort()).toEqual(['+15715550101', '+15715550111']);

    const buckets = checkList(members, findDuplicates(members), phones);
    const blocked = buckets.optedOut.filter((m) => m.reasons.includes('opted out in Action Network'));
    // Luis shares Ana's number, and a STOP applies to the number, so he's blocked too.
    expect(blocked.map((m) => `${m.firstName} ${m.lastName}`)).toEqual(['Maria Lopez', 'Ana Reyes', 'Luis Reyes']);
    expect(buckets.ready.some((m) => m.phone?.ok && phones.has(m.phone.phone))).toBe(false);
    expect(formatReviewReason('opted out in Action Network')).toBe('Opted out in Action Network.');
  });

  it('changes nothing when the sync is off', async () => {
    const members = sampleMembers();
    const without = checkList(members, findDuplicates(members));
    const withEmpty = checkList(members, findDuplicates(members), await findExternalOptOutPhones(members, new Set()));
    expect(withEmpty).toEqual(without);
  });

  it('makes no request at all when no API URL is configured', async () => {
    let calls = 0;
    const state = await loadExternalOptOuts('', async () => { calls += 1; return new Response('{}'); });
    expect(state).toEqual({ kind: 'off' });
    expect(calls).toBe(0);
  });

  it('falls back to the file alone when the server is unreachable', async () => {
    const state = await loadExternalOptOuts('https://api.example.test', async () => { throw new TypeError('offline'); });
    expect(state).toEqual({ kind: 'unreachable' });
    expect(describeExternalOptOuts(state)).toBe("Couldn't reach Action Network opt-outs, so this check used only your file.");
  });

  it('says how fresh the opt-outs are', () => {
    const now = new Date('2026-11-28T12:00:00Z');
    const loaded = (freshness: 'fresh' | 'stale' | 'critical', hoursAgo: number) => ({
      kind: 'loaded' as const,
      data: { source: 'Action Network' as const, hashes: [], freshness, lastGoodSyncAt: new Date(now.getTime() - hoursAgo * 3_600_000).toISOString() },
    });
    expect(describeExternalOptOuts(loaded('fresh', 0.1), now)).toBe('Also checked Action Network opt-outs, synced 6 minutes ago.');
    expect(describeExternalOptOuts(loaded('stale', 30), now)).toContain("won't be caught yet");
    expect(describeExternalOptOuts(loaded('critical', 80), now)).toContain('out of date (last synced 3 days ago)');
  });
});

describe('freshness gating', () => {
  const loaded = (freshness: Freshness): ExternalOptOutState => ({
    kind: 'loaded',
    data: { source: 'Action Network', hashes: [], lastGoodSyncAt: '2026-11-28T12:00:00Z', freshness } as ExternalOptOuts,
  });

  it('asks for CONTINUE only when Action Network opt-outs cannot be trusted', () => {
    expect(needsTypedConfirmation({ kind: 'off' })).toBe(false);
    expect(needsTypedConfirmation(loaded('fresh'))).toBe(false);
    expect(needsTypedConfirmation(loaded('stale'))).toBe(false);
    expect(needsTypedConfirmation(loaded('critical'))).toBe(true);
    expect(needsTypedConfirmation({ kind: 'unreachable' })).toBe(true);
  });

  it('offers a sync request whenever the data is not fresh', () => {
    expect(canRequestSync(loaded('fresh'))).toBe(false);
    expect(canRequestSync(loaded('stale'))).toBe(true);
    expect(canRequestSync(loaded('critical'))).toBe(true);
  });

  it('reports a sync request result in one word', async () => {
    const ok = (async () => new Response(JSON.stringify({ status: 'started' }))) as typeof fetch;
    const down = (async () => { throw new Error('offline'); }) as typeof fetch;
    expect(await requestSync('https://api.example', ok)).toBe('started');
    expect(await requestSync('https://api.example', down)).toBe('failed');
    expect(await requestSync('', ok)).toBe('failed');
  });
});

describe('old results', () => {
  const checkedAt = Date.parse('2026-11-29T09:00:00Z');

  it('treats results as old only after an hour', () => {
    expect(RESULTS_MAX_AGE_MS).toBe(60 * 60_000);
    expect(resultsAreOld(checkedAt, checkedAt + 59 * 60_000)).toBe(false);
    expect(resultsAreOld(checkedAt, checkedAt + 60 * 60_000)).toBe(false);
    expect(resultsAreOld(checkedAt, checkedAt + 61 * 60_000)).toBe(true);
  });

  it('catches a tab left open overnight', () => {
    expect(resultsAreOld(checkedAt, checkedAt + 18 * 60 * 60_000)).toBe(true);
  });

  it('tells staff how old the results are and what to do', () => {
    expect(describeOldResults(checkedAt, checkedAt + 3 * 60 * 60_000)).toBe(
      'These results are from 3 hours ago. Check the file again to include the newest Action Network opt-outs.',
    );
  });
});
