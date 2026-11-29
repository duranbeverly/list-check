// Build and save the selected CSV bucket without sending list data elsewhere.
import { toCsv } from '../rules';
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
let currentReport: DownloadReport | null = null;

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

function download(bucket: keyof MemberBuckets) {
  if (!currentReport) return;
  const rows = currentReport.buckets[bucket];
  if (rows.length === 0) return;
  const baseName = currentReport.fileName.replace(/\.csv$/i, '');
  const suffix = bucket === 'ready' ? 'ready' : bucket === 'needsReview' ? 'needs-review' : 'opted-out';
  const blob = new Blob([toCsv(rows, currentReport.headers)], { type: 'text/csv;charset=utf-8' });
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
  },
  clear() {
    currentReport = null;
    readyButton.hidden = true;
    reviewButton.hidden = true;
    optedOutButton.hidden = true;
  },
};
