// Build and save the selected CSV bucket without sending list data elsewhere.
import { toCsv, toSolidarityTechCsv } from '../rules';
import type { MemberBuckets } from '../types';
import { getRequiredElement } from './dom';

interface DownloadReport {
  fileName: string;
  headers: string[];
  buckets: MemberBuckets;
}

const readyButton = getRequiredElement('download-ready', HTMLButtonElement);
const reviewButton = getRequiredElement('download-review', HTMLButtonElement);
const optedOutButton = getRequiredElement('download-opted-out', HTMLButtonElement);
const solidarityButton = getRequiredElement('download-solidarity-tech', HTMLButtonElement);
const gate = getRequiredElement('confirm-gate', HTMLDivElement);
const gateInput = getRequiredElement('confirm-gate-input', HTMLInputElement);
const gateHint = getRequiredElement('confirm-gate-hint', HTMLParagraphElement);
const UNTRUSTED_HINT = gateHint.textContent?.trim() ?? '';
const OLD_RESULTS_HINT =
  'These results are more than an hour old, so people who opted out in Action Network since then may still be on the ready list. Check the file again, or type CONTINUE to use these results.';
let currentReport: DownloadReport | null = null;
let locked = false;
let resultsOld = false;

// When Action Network opt-outs can't be trusted, or the results are too old to include the newest
// opt-outs, the ready downloads wait for a typed CONTINUE.
function applyLock() {
  const needsConfirm = locked || resultsOld;
  gateHint.textContent = resultsOld && !locked ? OLD_RESULTS_HINT : UNTRUSTED_HINT;
  const unlocked = !needsConfirm || gateInput.value.trim().toUpperCase() === 'CONTINUE';
  gate.hidden = !needsConfirm || readyButton.hidden;
  for (const button of [readyButton, solidarityButton]) {
    button.disabled = !unlocked;
    if (unlocked) button.removeAttribute('aria-describedby');
    else button.setAttribute('aria-describedby', 'confirm-gate-hint');
  }
}
gateInput.addEventListener('input', applyLock);

function setButton(button: HTMLButtonElement, label: string, count: number, primary: boolean) {
  button.hidden = count === 0;
  button.className = primary ? 'button-primary' : 'button-secondary';
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('class', 'download-icon');
  icon.setAttribute('width', '16');
  icon.setAttribute('height', '16');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  path.setAttribute('stroke-width', '2');
  icon.append(path);
  const text = document.createElement('span');
  text.textContent = `${label} (${count})`;
  button.replaceChildren(icon, text);
}

function download(bucket: keyof MemberBuckets | 'solidarityTech') {
  if (!currentReport) return;
  const rows = currentReport.buckets[bucket === 'solidarityTech' ? 'ready' : bucket];
  if (rows.length === 0) return;
  const baseName = currentReport.fileName.replace(/\.csv$/i, '');
  const suffix = bucket === 'ready' ? 'ready'
    : bucket === 'solidarityTech' ? 'ready-solidarity-tech'
      : bucket === 'needsReview' ? 'needs-review' : 'opted-out';
  const csv = bucket === 'solidarityTech' ? toSolidarityTechCsv(rows) : toCsv(rows, currentReport.headers);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${baseName}-${suffix}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

readyButton.addEventListener('click', () => download('ready'));
reviewButton.addEventListener('click', () => download('needsReview'));
optedOutButton.addEventListener('click', () => download('optedOut'));
solidarityButton.addEventListener('click', () => download('solidarityTech'));

export const downloads = {
  setReport(report: DownloadReport) {
    currentReport = report;
    const { ready, needsReview, optedOut } = report.buckets;
    setButton(readyButton, 'Download ready list', ready.length, ready.length > 0);
    setButton(reviewButton, 'To review', needsReview.length, false);
    setButton(
      optedOutButton,
      'Opted out',
      optedOut.length,
      false,
    );
    setButton(solidarityButton, 'For Solidarity Tech', ready.length, false);
    applyLock();
  },
  setLocked(value: boolean) {
    locked = value;
    resultsOld = false;
    gateInput.value = '';
    applyLock();
  },
  setResultsOld(value: boolean) {
    if (resultsOld === value) return;
    resultsOld = value;
    gateInput.value = '';
    applyLock();
  },
  clear() {
    currentReport = null;
    readyButton.hidden = true;
    reviewButton.hidden = true;
    optedOutButton.hidden = true;
    solidarityButton.hidden = true;
    gate.hidden = true;
    gateInput.value = '';
    locked = false;
    resultsOld = false;
  },
};
