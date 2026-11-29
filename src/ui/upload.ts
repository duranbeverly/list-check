// Own file selection, upload progress, and recoverable file states.
import { getRequiredElement } from './dom';

export interface UploadActions {
  file: (file: File) => void;
  sample: () => void;
  cancel: () => void;
}

export interface UploadProgress {
  people: number;
  percent: number;
}

export function connectUpload(actions: UploadActions) {
  const fileInput = getRequiredElement('file-input', HTMLInputElement);
  const uploadZone = getRequiredElement('upload-zone', HTMLDivElement);
  const uploadPrompt = getRequiredElement('upload-prompt', HTMLElement);
  const dropInstruction = getRequiredElement('drop-instruction', HTMLElement);
  const dropIcon = getRequiredElement('drop-icon', SVGSVGElement);
  const dragPrivacy = getRequiredElement('drag-privacy', HTMLSpanElement);
  const sampleButton = getRequiredElement('sample-button', HTMLButtonElement);
  const privacyNote = getRequiredElement('privacy-note', HTMLParagraphElement);
  const chooseDifferentFile = getRequiredElement('choose-different-file', HTMLButtonElement);
  const selectedFile = getRequiredElement('selected-file', HTMLDivElement);
  const selectedFileName = getRequiredElement('selected-file-name', HTMLElement);
  const fileStatus = getRequiredElement('file-status', HTMLDivElement);
  const fileStatusTitle = getRequiredElement('file-status-title', HTMLHeadingElement);
  const fileStatusIcon = getRequiredElement('file-status-icon', SVGSVGElement);
  const fileStatusText = getRequiredElement('file-status-text', HTMLSpanElement);
  const loadingSpinner = getRequiredElement('loading-spinner', SVGSVGElement);
  const fileStatusColumns = getRequiredElement('file-status-columns', HTMLUListElement);
  const fileStatusActions = getRequiredElement('file-status-actions', HTMLDivElement);
  const chooseAgainButton = getRequiredElement('choose-again-button', HTMLButtonElement);
  const trySampleButton = getRequiredElement('try-sample-button', HTMLButtonElement);
  const checkingProgress = getRequiredElement('checking-progress', HTMLDivElement);
  const progressTitle = getRequiredElement('checking-progress-title', HTMLHeadingElement);
  const progressBar = getRequiredElement('checking-progress-bar', HTMLDivElement);
  const progressFill = getRequiredElement('checking-progress-fill', HTMLSpanElement);
  const progressPercent = getRequiredElement('checking-progress-percent', HTMLSpanElement);
  const cancelButton = getRequiredElement('cancel-check', HTMLButtonElement);
  const examplePreview = getRequiredElement('example-preview', HTMLElement);
  let dragDepth = 0;

  function clearStatus() {
    fileStatus.hidden = true;
    fileStatus.className = 'file-status';
    fileStatus.setAttribute('role', 'status');
    fileStatus.setAttribute('aria-live', 'polite');
    fileStatusTitle.hidden = true;
    fileStatusIcon.toggleAttribute('hidden', true);
    loadingSpinner.toggleAttribute('hidden', true);
    fileStatusText.textContent = '';
    fileStatusColumns.replaceChildren();
    fileStatusColumns.hidden = true;
    fileStatusActions.hidden = true;
  }

  function setStatus(message: string) {
    checkingProgress.hidden = true;
    cancelButton.hidden = true;
    privacyNote.hidden = Boolean(selectedFileName.textContent) || uploadZone.classList.contains('is-drag-over');
    clearStatus();
    if (!message) return;
    fileStatus.hidden = false;
    fileStatus.classList.add('file-status--plain');
    fileStatusText.textContent = message;
    loadingSpinner.toggleAttribute('hidden', !message.startsWith('Loading'));
  }

  function showError(title: string, message: string, columns: string[] = []) {
    checkingProgress.hidden = true;
    cancelButton.hidden = true;
    clearStatus();
    fileStatus.hidden = false;
    fileStatus.classList.add('file-status--error');
    fileStatus.setAttribute('role', 'alert');
    fileStatus.removeAttribute('aria-live');
    fileStatusTitle.textContent = title;
    fileStatusTitle.hidden = false;
    fileStatusIcon.toggleAttribute('hidden', false);
    fileStatusText.textContent = message;
    if (columns.length > 0) {
      renderColumns(columns);
      fileStatusColumns.hidden = false;
    }
  }

  function renderColumns(columns: string[]) {
    fileStatusColumns.replaceChildren();
    for (const column of columns) {
      const chip = document.createElement('li');
      chip.textContent = column;
      fileStatusColumns.append(chip);
    }
  }

  function showHeaderOnly(columns: string[]) {
    checkingProgress.hidden = true;
    cancelButton.hidden = true;
    clearStatus();
    fileStatus.hidden = false;
    fileStatus.classList.add('file-status--empty');
    fileStatus.setAttribute('role', 'status');
    fileStatusTitle.textContent = 'We found the column names but no people yet';
    fileStatusTitle.hidden = false;
    fileStatusText.textContent = 'Add people beneath the column names, or choose another file.';
    renderColumns(columns);
    fileStatusColumns.hidden = columns.length === 0;
    fileStatusActions.hidden = false;
  }

  function processFile(file: File) {
    actions.file(file);
    fileInput.value = '';
  }

  function setSelectedFile(fileName: string | null) {
    selectedFileName.textContent = fileName ?? '';
    selectedFile.hidden = !fileName;
    chooseDifferentFile.hidden = !fileName;
    sampleButton.hidden = Boolean(fileName);
    privacyNote.hidden = Boolean(fileName) || uploadZone.classList.contains('is-drag-over');
    uploadZone.classList.toggle('has-selected-file', Boolean(fileName));
  }

  function setDragState(active: boolean) {
    uploadZone.classList.toggle('is-drag-over', active);
    uploadPrompt.hidden = active;
    dropInstruction.hidden = !active;
    dropIcon.toggleAttribute('hidden', !active);
    dragPrivacy.hidden = !active;
    privacyNote.hidden = active || Boolean(selectedFileName.textContent);
  }

  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (file) processFile(file);
  });
  chooseDifferentFile.addEventListener('click', () => fileInput.click());
  chooseAgainButton.addEventListener('click', () => fileInput.click());
  trySampleButton.addEventListener('click', actions.sample);
  sampleButton.addEventListener('click', actions.sample);
  cancelButton.addEventListener('click', actions.cancel);

  uploadZone.addEventListener('dragenter', (event) => {
    event.preventDefault();
    dragDepth += 1;
    setDragState(true);
  });
  uploadZone.addEventListener('dragover', (event) => {
    event.preventDefault();
    setDragState(true);
  });
  uploadZone.addEventListener('dragleave', (event) => {
    event.preventDefault();
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) setDragState(false);
  });
  uploadZone.addEventListener('drop', (event) => {
    event.preventDefault();
    dragDepth = 0;
    setDragState(false);
    const file = event.dataTransfer?.files[0];
    if (file) processFile(file);
  });

  return {
    setStatus,
    showError,
    showHeaderOnly,
    setSelectedFile,
    setProgress(progress: UploadProgress) {
      clearStatus();
      progressTitle.textContent = progress.people > 0
        ? `Checking ${progress.people.toLocaleString()} people…`
        : 'Checking your list…';
      progressPercent.textContent = `${progress.percent}%`;
      progressFill.style.width = `${progress.percent}%`;
      progressBar.setAttribute('aria-valuenow', String(progress.percent));
      progressBar.setAttribute(
        'aria-valuetext',
        `${progress.percent}% complete; ${progress.people.toLocaleString()} people checked`,
      );
      checkingProgress.hidden = false;
      privacyNote.hidden = true;
    },
    setCancelVisible(visible: boolean) {
      cancelButton.hidden = !visible;
    },
    showExample(visible: boolean) {
      examplePreview.hidden = !visible;
    },
    chooseFile() {
      fileInput.click();
    },
    focusStatus() {
      fileStatus.focus();
    },
    reset() {
      fileInput.value = '';
      setSelectedFile(null);
      setStatus('');
      cancelButton.hidden = true;
      examplePreview.hidden = false;
    },
  };
}
