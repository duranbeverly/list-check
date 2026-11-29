// Show where Action Network opt-outs stand, offer a fresh sync when they're old,
// and lock the ready downloads behind a typed CONTINUE when they can't be trusted.
import {
  canRequestSync,
  describeExternalOptOuts,
  describeOldResults,
  resultsAreOld,
  externalOptOutTone,
  needsTypedConfirmation,
  requestSync,
  type ExternalOptOutState,
} from '../externalOptOuts';
import { downloads } from './downloads';
import { getRequiredElement } from './dom';

const block = getRequiredElement('external-opt-outs', HTMLDivElement);
const badge = getRequiredElement('external-opt-outs-badge', HTMLSpanElement);
const text = getRequiredElement('external-opt-outs-text', HTMLSpanElement);
const requestButton = getRequiredElement('request-sync', HTMLButtonElement);
const requestStatus = getRequiredElement('request-sync-status', HTMLParagraphElement);
const setupNote = getRequiredElement('opt-out-external-note', HTMLParagraphElement);

const BADGE_TEXT = { ok: 'Up to date', warning: 'Out of date', error: 'Not checked' } as const;

requestButton.addEventListener('click', async () => {
  requestButton.disabled = true;
  requestStatus.textContent = 'Asking for a sync…';
  const result = await requestSync();
  requestStatus.textContent = result === 'failed'
    ? "Couldn't ask for a sync. Try again in a few minutes."
    : 'Sync requested. It usually takes a few minutes. Check the file again after that.';
  requestButton.disabled = result !== 'failed';
});

// Results are a snapshot. If the page stays open past the limit (a tab left overnight),
// say so and lock the ready downloads until the file is checked again.
let checkedAt: number | null = null;
let ageTimer: number | undefined;

function checkAge() {
  if (checkedAt === null || block.hidden || !resultsAreOld(checkedAt)) return;
  block.dataset.tone = 'warning';
  badge.textContent = BADGE_TEXT.warning;
  text.textContent = describeOldResults(checkedAt);
  requestButton.hidden = true;
  requestStatus.textContent = '';
  downloads.setResultsOld(true);
}

function stopAgeCheck() {
  checkedAt = null;
  window.clearInterval(ageTimer);
  ageTimer = undefined;
}

// Background tabs slow their timers, so check again as soon as the tab is visible.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') checkAge();
});

export const externalOptOutStatus = {
  // Before results: say Action Network opt-outs are checked no matter what's picked.
  showSetupNote(state: ExternalOptOutState) {
    setupNote.hidden = state.kind === 'off';
  },
  show(state: ExternalOptOutState, loadedAt: number = Date.now()) {
    stopAgeCheck();
    const message = describeExternalOptOuts(state);
    block.hidden = message === '';
    downloads.setLocked(needsTypedConfirmation(state));
    if (block.hidden) return;
    const tone = externalOptOutTone(state);
    block.dataset.tone = tone;
    badge.textContent = BADGE_TEXT[tone];
    text.textContent = message;
    requestButton.hidden = !canRequestSync(state);
    requestButton.disabled = false;
    requestStatus.textContent = '';
    checkedAt = loadedAt;
    checkAge();
    ageTimer = window.setInterval(checkAge, 60_000);
  },
  hide() {
    stopAgeCheck();
    block.hidden = true;
  },
};
