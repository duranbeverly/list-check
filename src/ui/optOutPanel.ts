// Own opt-out column selection, safety confirmation, and column-value preview.
import type { OptOutValueCount, WorkerMetadata } from '../workerProtocol';
import { getRequiredElement } from './dom';

export interface OptOutPanelActions {
  useColumn: (column: string, values: string[]) => void;
  confirmNone: () => void;
  previewColumn: (column: string) => void;
  chooseFile: () => void;
  change: () => void;
}

export interface OptOutPanel {
  show: (metadata: WorkerMetadata) => void;
  showValueCounts: (column: string, values: OptOutValueCount[], otherCount: number) => void;
  hide: () => void;
  clear: () => void;
  showChangeButton: (visible: boolean) => void;
}

export function connectOptOutPanel(actions: OptOutPanelActions): OptOutPanel {
  const panel = getRequiredElement('opt-out-setup', HTMLElement);
  const warning = getRequiredElement('opt-out-warning', HTMLParagraphElement);
  const fileName = getRequiredElement('opt-out-file-name', HTMLElement);
  const fileCounts = getRequiredElement('opt-out-file-counts', HTMLSpanElement);
  const chooseFile = getRequiredElement('opt-out-choose-file', HTMLButtonElement);
  const question = getRequiredElement('opt-out-question', HTMLHeadingElement);
  const hasColumnChoice = getRequiredElement('has-opt-out-column', HTMLInputElement);
  const noColumnChoice = getRequiredElement('has-no-opt-out-column', HTMLInputElement);
  const columnCard = getRequiredElement('opt-out-column-card', HTMLDivElement);
  const noColumnCard = getRequiredElement('opt-out-none-card', HTMLDivElement);
  const columnPath = getRequiredElement('opt-out-column-controls', HTMLDivElement);
  const noColumnPath = getRequiredElement('confirm-no-opt-outs-controls', HTMLDivElement);
  const column = getRequiredElement('opt-out-column', HTMLSelectElement);
  const valueLoading = getRequiredElement('opt-out-value-loading', HTMLParagraphElement);
  const valueSelection = getRequiredElement('opt-out-value-selection', HTMLFieldSetElement);
  const valueOptions = getRequiredElement('opt-out-value-options', HTMLDivElement);
  const valueCounts = getRequiredElement('opt-out-value-counts', HTMLParagraphElement);
  const confirmCheck = getRequiredElement('confirm-no-opt-outs-check', HTMLInputElement);
  const continueButton = getRequiredElement('opt-out-continue', HTMLButtonElement);
  const continueReason = getRequiredElement('opt-out-continue-reason', HTMLParagraphElement);
  const change = getRequiredElement('change-opt-out', HTMLButtonElement);
  const changeGroup = getRequiredElement('opt-out-change-group', HTMLSpanElement);
  let valuesLoaded = false;

  function selectedValues(): string[] {
    return Array.from(valueOptions.querySelectorAll<HTMLInputElement>('input:checked'))
      .map((input) => input.value);
  }

  function updateChoiceControls() {
    const usingColumn = hasColumnChoice.checked;
    const confirmingNone = noColumnChoice.checked;
    columnPath.hidden = !usingColumn;
    noColumnPath.hidden = !confirmingNone;
    columnCard.classList.toggle('is-selected', usingColumn);
    noColumnCard.classList.toggle('is-selected', confirmingNone);
    continueButton.disabled = true;
    if (!usingColumn && !confirmingNone) {
      continueReason.textContent = 'Choose one option to continue.';
    } else if (usingColumn && !column.value) {
      continueReason.textContent = 'Select a column to continue.';
    } else if (usingColumn && !valuesLoaded) {
      continueReason.textContent = 'Checking the column values…';
    } else if (usingColumn && selectedValues().length === 0) {
      continueReason.textContent = 'Choose at least one value that means opted out.';
    } else if (confirmingNone && !confirmCheck.checked) {
      continueReason.textContent = 'Tick the box to continue.';
    } else {
      continueButton.disabled = false;
      continueReason.textContent = '';
    }
  }

  hasColumnChoice.addEventListener('change', updateChoiceControls);
  noColumnChoice.addEventListener('change', updateChoiceControls);
  column.addEventListener('change', () => {
    const selected = column.value !== '';
    valuesLoaded = false;
    valueOptions.replaceChildren();
    valueSelection.hidden = true;
    valueLoading.hidden = !selected;
    valueCounts.textContent = '';
    valueCounts.hidden = true;
    if (selected) {
      actions.previewColumn(column.value);
    }
    updateChoiceControls();
  });
  valueOptions.addEventListener('change', updateChoiceControls);
  confirmCheck.addEventListener('change', updateChoiceControls);
  continueButton.addEventListener('click', () => {
    if (hasColumnChoice.checked && column.value && valuesLoaded && selectedValues().length > 0) {
      actions.useColumn(column.value, selectedValues());
    } else if (noColumnChoice.checked && confirmCheck.checked) {
      actions.confirmNone();
    }
  });
  chooseFile.addEventListener('click', actions.chooseFile);
  change.addEventListener('click', actions.change);

  function clear() {
    panel.hidden = true;
    warning.textContent = '';
    fileName.textContent = '';
    fileCounts.textContent = '';
    valueLoading.hidden = true;
    valueSelection.hidden = true;
    valueOptions.replaceChildren();
    valueCounts.textContent = '';
    valueCounts.hidden = true;
    valuesLoaded = false;
    hasColumnChoice.checked = false;
    noColumnChoice.checked = false;
    column.replaceChildren(new Option('Choose a column', ''));
    confirmCheck.checked = false;
    updateChoiceControls();
    changeGroup.hidden = true;
  }

  return {
    show(metadata) {
      const { fileName: name, rowCount, headers, columns } = metadata;
      column.replaceChildren(new Option('Choose a column', ''));
      for (const header of headers) column.add(new Option(header, header));
      column.value = '';
      valuesLoaded = false;
      valueLoading.hidden = true;
      valueSelection.hidden = true;
      valueOptions.replaceChildren();
      valueCounts.textContent = '';
      valueCounts.hidden = true;
      hasColumnChoice.checked = false;
      noColumnChoice.checked = false;
      confirmCheck.checked = false;
      updateChoiceControls();
      fileName.textContent = name;
      fileCounts.textContent = `${rowCount.toLocaleString()} ${rowCount === 1 ? 'person' : 'people'} · ${headers.length} columns`;
      warning.textContent = columns.optOut
        ? `We found a possible opt-out column: ${columns.optOut}. People who said stop must never get a text, so please choose.`
        : "We couldn't tell which column records opt-outs. People who said stop must never get a text, so please choose.";
      panel.hidden = false;
      question.focus({ preventScroll: true });
    },
    showValueCounts(columnName, values, otherCount) {
      if (column.value !== columnName) return;
      valueOptions.replaceChildren();
      // Blank cells almost never mean "stop", so they are not offered as a choice:
      // ticking one by mistake would remove everyone with an empty cell.
      const blankCount = values.find(({ value }) => value === '')?.count ?? 0;
      const choices = values.filter(({ value }) => value !== '');
      for (const [index, { value, count }] of choices.entries()) {
        const label = document.createElement('label');
        label.className = 'opt-out-value-option';
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.value = value;
        checkbox.id = `opt-out-value-${index}`;
        const text = document.createElement('span');
        text.textContent = `${value} (${count})`;
        label.htmlFor = checkbox.id;
        label.append(checkbox, text);
        valueOptions.append(label);
      }
      valueLoading.hidden = true;
      valueSelection.hidden = choices.length === 0;
      const notes: string[] = [];
      if (choices.length === 0) {
        notes.push(`This column is empty. Choose another column, or choose "It has no opt-out information".`);
      } else if (blankCount > 0) {
        notes.push(`Blank cells (${blankCount}) count as not opted out.`);
      }
      if (otherCount > 0) {
        notes.push(`${otherCount} people have other values; unclear values stay in To review.`);
      }
      valueCounts.textContent = notes.join(' ');
      valueCounts.hidden = notes.length === 0;
      valuesLoaded = true;
      updateChoiceControls();
    },
    hide() {
      panel.hidden = true;
    },
    clear,
    showChangeButton(visible) {
      changeGroup.hidden = !visible;
    },
  };
}
