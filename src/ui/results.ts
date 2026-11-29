// Render the checked-list summary, download guidance, and grouped review details.
import { countOptOutSources, describeOptOutSources, formatReviewReason } from '../rules';
import type { MemberBuckets } from '../types';
import { getRequiredElement } from './dom';

export interface ResultsReport {
  fileName: string;
  rowCount: number;
  optOutColumn: string | null;
  buckets: MemberBuckets;
  phoneNote: string;
  encodingNote: string;
}

export interface ResultsView {
  render: (report: ResultsReport) => void;
  clear: () => void;
}

const readyCount = getRequiredElement('ready-count', HTMLSpanElement);
const reviewCount = getRequiredElement('review-count', HTMLSpanElement);
const optedOutCount = getRequiredElement('opted-out-count', HTMLSpanElement);
const readyTile = getRequiredElement('ready-tile', HTMLElement);
const reviewTile = getRequiredElement('review-tile', HTMLElement);
const optedOutTile = getRequiredElement('opted-out-tile', HTMLElement);
const checkedFileName = getRequiredElement('checked-file-name', HTMLParagraphElement);
const optOutNote = getRequiredElement('opt-out-note-text', HTMLSpanElement);
const reportNotes = getRequiredElement('report-notes', HTMLParagraphElement);
const summary = getRequiredElement('summary', HTMLParagraphElement);
const reviewSection = getRequiredElement('review-section', HTMLElement);
const reviewCardHeading = getRequiredElement('review-heading', HTMLHeadingElement);
const reviewTable = getRequiredElement('review-table', HTMLTableElement);
const reviewCaption = getRequiredElement('review-caption', HTMLTableCaptionElement);
const reviewBody = getRequiredElement('review-table-body', HTMLTableSectionElement);
const reviewEmpty = getRequiredElement('review-empty', HTMLParagraphElement);
const reviewNote = getRequiredElement('review-note', HTMLParagraphElement);
const optOutSources = getRequiredElement('opt-out-sources', HTMLParagraphElement);
const nextStep = getRequiredElement('next-step-text', HTMLSpanElement);
const nextStepIcon = getRequiredElement('all-ready-icon', SVGSVGElement);
const resultsCard = getRequiredElement('results-card', HTMLElement);

interface ReviewFinding {
  rows: number[];
  people: string[];
  values: string[];
  found: string;
  fix: string;
}

interface ReviewFindingDetails {
  key: string;
  found: string;
  fix: string;
}

function setEmptyMessage(message: string, state?: 'ready' | 'opted-out') {
  reviewEmpty.className = state ? `review-empty review-empty--${state}` : 'review-empty';
  reviewEmpty.replaceChildren();
  if (state) reviewEmpty.append(createStateIcon(state));
  const text = document.createElement('span');
  text.textContent = message;
  reviewEmpty.append(text);
}

function createStateIcon(state: 'ready' | 'opted-out'): SVGSVGElement {
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('class', 'review-empty-icon');
  icon.setAttribute('width', '24');
  icon.setAttribute('height', '24');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');
  const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  circle.setAttribute('cx', '12');
  circle.setAttribute('cy', '12');
  circle.setAttribute('r', '9');
  circle.setAttribute('fill', 'none');
  circle.setAttribute('stroke', 'currentColor');
  circle.setAttribute('stroke-width', '2');
  icon.append(circle);
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', state === 'ready' ? 'm20 6-11 11-5-5' : 'm4.9 4.9 14.2 14.2');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-width', '2');
  icon.append(path);
  return icon;
}

function getReviewFindingDetails(
  member: MemberBuckets['needsReview'][number],
  reason: string,
): ReviewFindingDetails {
  if (reason === 'phone too short') {
    return { key: `row:${member.row}:${reason}`, found: 'is too short.', fix: 'Check the number.' };
  }
  if (reason === 'phone not a valid number') {
    return {
      key: `row:${member.row}:${reason}`,
      found: 'is not a valid number.',
      fix: 'Check the number.',
    };
  }
  if (reason === 'phone multiple numbers') {
    return {
      key: `row:${member.row}:${reason}`,
      found: 'has two numbers in one cell.',
      fix: 'Keep one.',
    };
  }
  if (reason === 'phone has extension') {
    return {
      key: `row:${member.row}:${reason}`,
      found: 'appears to include an extension.',
      fix: 'Use a mobile number if available.',
    };
  }
  if (reason === 'phone Excel shortened this number') {
    return {
      key: `row:${member.row}:${reason}`,
      found: 'was shortened by Excel.',
      fix: 'Re-export the phone column as text.',
    };
  }
  if (reason === 'phone international number') {
    return {
      key: `row:${member.row}:${reason}`,
      found: 'is an international number.',
      fix: 'Check that your texting tool supports it.',
    };
  }
  if (reason === 'phone missing') {
    return {
      key: `row:${member.row}:${reason}`,
      found: 'Phone number is missing.',
      fix: 'Add the number if available.',
    };
  }
  if (reason === 'row has extra values') {
    return {
      key: `row:${member.row}:${reason}`,
      found: 'This row has extra values.',
      fix: 'Check the columns.',
    };
  }
  if (reason.startsWith('same email as row ')) {
    return {
      key: `email:${member.email.trim().toLowerCase()}`,
      found: 'appears on multiple rows.',
      fix: 'Check whether this is a shared address or a duplicate person.',
    };
  }
  if (reason.startsWith('same phone as row ')) {
    return {
      key: `phone:${member.phone?.ok ? member.phone.phone : member.phoneValue.trim()}`,
      found: 'appears on multiple rows.',
      fix: 'Confirm who uses this number.',
    };
  }
  if (reason.startsWith('shared phone with opted-out row ')) {
    return {
      key: `phone:${member.phone?.ok ? member.phone.phone : member.phoneValue.trim()}`,
      found: 'is shared with someone who opted out.',
      fix: 'Keep everyone using this number out of texts.',
    };
  }
  if (reason.startsWith('shared phone with row ')) {
    return {
      key: `phone:${member.phone?.ok ? member.phone.phone : member.phoneValue.trim()}`,
      found: 'is shared with another person.',
      fix: 'Confirm who uses this number.',
    };
  }
  if (reason.startsWith('Opt-out value') || reason.startsWith('Subscription status')) {
    return {
      key: `opt-out:${member.row}:${reason}`,
      found: reason.startsWith('Subscription status')
        ? 'has an unclear subscription status.'
        : 'has an unclear opt-out value.',
      fix: 'Confirm permission before texting.',
    };
  }

  const formatted = formatReviewReason(reason);
  const sentenceBreak = formatted.indexOf('. ');
  return sentenceBreak === -1
    ? { key: `row:${member.row}:${reason}`, found: formatted, fix: 'Check this row before importing.' }
    : {
      key: `row:${member.row}:${reason}`,
      found: formatted.slice(0, sentenceBreak + 1),
      fix: formatted.slice(sentenceBreak + 2),
    };
}

function getReviewValue(member: MemberBuckets['needsReview'][number], reason: string): string {
  if (reason === 'row has extra values' || reason === 'phone missing') return '';
  if (reason.startsWith('Opt-out value') || reason.startsWith('Subscription status')) {
    return member.optOut;
  }
  if (reason.startsWith('same email as row ')) return member.email;
  if (reason.includes('phone')) return member.phoneValue;
  return member.phoneValue || member.email || member.optOut;
}

function createReviewFindings(members: MemberBuckets['needsReview']): ReviewFinding[] {
  const findings = new Map<string, ReviewFinding>();
  for (const member of members) {
    for (const reason of member.reasons) {
      const details = getReviewFindingDetails(member, reason);
      let finding = findings.get(details.key);
      if (!finding) {
        finding = { rows: [], people: [], values: [], found: details.found, fix: details.fix };
        findings.set(details.key, finding);
      }

      const person = `${member.firstName} ${member.lastName}`.trim() || 'Name not provided';
      const value = getReviewValue(member, reason);
      if (!finding.rows.includes(member.row)) finding.rows.push(member.row);
      if (!finding.people.includes(person)) finding.people.push(person);
      if (value && !finding.values.some((existing) => existing.toLowerCase() === value.toLowerCase())) {
        finding.values.push(value);
      }
    }
  }
  return [...findings.values()].sort(
    (first, second) => (first.rows[0] ?? 0) - (second.rows[0] ?? 0),
  );
}

function appendReviewRow(finding: ReviewFinding) {
  const row = document.createElement('tr');
  row.className = 'review-finding-row';
  const rowCell = document.createElement('td');
  rowCell.dataset.label = finding.rows.length === 1 ? 'Row' : 'Rows';
  rowCell.textContent = finding.rows.join(', ');

  const nameCell = document.createElement('td');
  nameCell.dataset.label = 'Name';
  nameCell.textContent = finding.people.join(', ');

  const foundCell = document.createElement('td');
  foundCell.dataset.label = 'What we found';
  if (finding.values.length > 0) {
    finding.values.forEach((value, index) => {
      if (index > 0) foundCell.append(document.createTextNode('; '));
      const valueCode = document.createElement('code');
      valueCode.className = 'review-value';
      valueCode.textContent = value;
      foundCell.append(valueCode);
    });
    foundCell.append(document.createTextNode(` ${finding.found}`));
  } else {
    foundCell.textContent = finding.found;
  }

  const fixCell = document.createElement('td');
  fixCell.dataset.label = 'What to do';
  fixCell.textContent = finding.fix;
  row.append(rowCell, nameCell, foundCell, fixCell);
  reviewBody.append(row);
}

function renderReviewTable(buckets: MemberBuckets) {
  reviewBody.replaceChildren();
  reviewNote.hidden = true;
  const findings = createReviewFindings(buckets.needsReview);
  const peopleToReview = buckets.needsReview.length;

  if (peopleToReview === 0 && buckets.ready.length > 0) {
    reviewSection.hidden = true;
    reviewTable.hidden = true;
    reviewCardHeading.textContent = '';
    reviewEmpty.hidden = true;
    return;
  }

  reviewSection.hidden = false;
  if (peopleToReview === 0) {
    reviewCardHeading.hidden = true;
    reviewTable.hidden = true;
    reviewEmpty.hidden = false;
    if (buckets.optedOut.length > 0) {
      setEmptyMessage('Everyone on this list opted out. No one is ready to import.', 'opted-out');
    } else {
      setEmptyMessage('No people need review.', 'ready');
    }
    return;
  }

  reviewEmpty.hidden = true;
  reviewCardHeading.hidden = false;
  reviewCardHeading.textContent = `${peopleToReview.toLocaleString()} people to review`;
  reviewTable.hidden = false;
  const shownFindings = Math.min(findings.length, 10);
  reviewCaption.textContent = `${findings.length} findings for ${peopleToReview} people to review`;
  findings.slice(0, shownFindings).forEach(appendReviewRow);
  reviewNote.textContent = `Showing ${shownFindings} of ${peopleToReview}. The download has all of them, with these notes in a why column.`;
  reviewNote.hidden = false;

  if (findings.length > shownFindings) {
    const row = document.createElement('tr');
    row.className = 'review-more-row';
    const cell = document.createElement('td');
    cell.colSpan = 4;
    cell.textContent = `And ${findings.length - shownFindings} more findings in the download.`;
    row.append(cell);
    reviewBody.append(row);
  }
}

function renderStatCount(tile: HTMLElement, element: HTMLSpanElement, count: number) {
  const isEmpty = count === 0;
  tile.classList.toggle('stat-tile--empty', isEmpty);
  element.textContent = isEmpty ? 'None' : String(count);
}

function setNextStep(buckets: MemberBuckets) {
  const ready = buckets.ready.length;
  const review = buckets.needsReview.length;
  nextStepIcon.toggleAttribute('hidden', ready === 0 || review > 0);

  if (ready > 0 && review > 0) {
    nextStep.textContent = `Next: import the ${ready} ready ${ready === 1 ? 'person' : 'people'}. Fix the ${review} below when you can.`;
  } else if (ready > 0) {
    nextStep.textContent = `All ${ready} ${ready === 1 ? 'person is' : 'people are'} ready. Nothing to fix.`;
  } else if (review > 0) {
    nextStep.textContent = `Next: fix the ${review} ${review === 1 ? 'person' : 'people'} below before importing.`;
  } else if (buckets.optedOut.length > 0) {
    nextStep.textContent = 'Everyone on this list opted out. Keep them out of the import.';
  } else {
    nextStep.textContent = 'No people to check yet.';
  }
}

export const resultsView: ResultsView = {
  render({ fileName, rowCount, optOutColumn, buckets, phoneNote, encodingNote }) {
    renderStatCount(readyTile, readyCount, buckets.ready.length);
    renderStatCount(reviewTile, reviewCount, buckets.needsReview.length);
    renderStatCount(optedOutTile, optedOutCount, buckets.optedOut.length);
    checkedFileName.textContent = `${fileName} · ${rowCount.toLocaleString()} people`;
    optOutNote.textContent = optOutColumn ? `opt-outs from ${optOutColumn}` : 'No opt-out column';
    reportNotes.textContent = [phoneNote, encodingNote].filter(Boolean).join(' ');
    summary.textContent = `${buckets.ready.length} ready, ${buckets.needsReview.length} to review, ${buckets.optedOut.length} opted out.`;
    optOutSources.textContent = describeOptOutSources(countOptOutSources(buckets.optedOut));
    optOutSources.hidden = optOutSources.textContent === '';
    setNextStep(buckets);
    renderReviewTable(buckets);
  },
  clear() {
    resultsCard.hidden = true;
    readyCount.textContent = '';
    reviewCount.textContent = '';
    optedOutCount.textContent = '';
    readyTile.classList.remove('stat-tile--empty');
    reviewTile.classList.remove('stat-tile--empty');
    optedOutTile.classList.remove('stat-tile--empty');
    checkedFileName.textContent = '';
    optOutNote.textContent = '';
    reportNotes.textContent = '';
    summary.textContent = '';
    nextStep.textContent = '';
    nextStepIcon.toggleAttribute('hidden', true);
    optOutSources.textContent = '';
    optOutSources.hidden = true;
    reviewBody.replaceChildren();
    reviewTable.hidden = true;
    reviewEmpty.hidden = true;
    reviewNote.hidden = true;
    reviewSection.hidden = false;
    reviewCardHeading.hidden = false;
    reviewCardHeading.textContent = '';
  },
};
