// Connect upload, worker processing, and the focused UI modules.
import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/700.css';
import './style.css';
import { loadExternalOptOuts } from './externalOptOuts';
import { externalOptOutStatus } from './ui/externalOptOutStatus';
import { getFileError } from './fileValidation';
import { connectProcessing } from './processing';
import { connectNavigation } from './ui/navigation';
import { connectOptOutPanel } from './ui/optOutPanel';
import { connectReportController } from './ui/reportController';
import { connectUpload } from './ui/upload';
import type { WorkerRequest, WorkerResultResponse } from './workerProtocol';

let requestId = 0;
// Loaded again for every check, so a tab left open (or a check after "Request a sync") uses the
// newest opt-outs. The hash download carries an ETag, so the browser's cache makes repeats cheap.
// Stays 'off' (no request at all) unless VITE_OPTOUT_API_URL was set at build time.
let externalOptOuts = loadExternalOptOuts();
let optOutsLoadedAt = Date.now();
void externalOptOuts.then(externalOptOutStatus.showSetupNote);

const upload = connectUpload({
  file: processFile,
  sample: loadSample,
  cancel: cancelCheck,
});
let reportController: ReturnType<typeof connectReportController>;
const optOutPanel = connectOptOutPanel({
  useColumn: (column, values) => resolveOptOut({ column, values }),
  confirmNone: () => resolveOptOut({ column: null, mode: 'none' }),
  previewColumn: (column) => processing.previewOptOutColumn(requestId, column),
  chooseFile: () => upload.chooseFile(),
  change: () => reportController.changeOptOut(),
});
const navigation = connectNavigation(resetToStepOne);
reportController = connectReportController({ upload, optOutPanel, navigation });
const processing = connectProcessing({
  progress(id, progress) {
    if (id !== requestId || !processing.isActive()) return;
    upload.setProgress(progress);
    upload.setCancelVisible(true);
  },
  response: handleWorkerResponse,
  error(id, message) {
    if (id === requestId) showFileError(message);
  },
});

function stopWorker() {
  processing.stop();
  upload.setCancelVisible(false);
}

function resetToStepOne() {
  requestId += 1;
  stopWorker();
  reportController.clear();
  upload.reset();
}

function showFileError(message: string, title?: string, columns: string[] = []) {
  stopWorker();
  reportController.clear();
  navigation.showChooseStep();
  upload.showError(title ?? "We couldn't check this file", message, columns);
  upload.focusStatus();
}

function handleWorkerResponse(response: WorkerResultResponse) {
  if (response.id !== requestId) return;
  if (response.type === 'empty-list') {
    upload.showHeaderOnly(response.metadata.headers);
    upload.focusStatus();
    return;
  }
  if (response.type === 'opt-out-preview') {
    optOutPanel.showValueCounts(response.column, response.values, response.otherCount);
    return;
  }
  upload.setCancelVisible(false);
  if (response.type === 'error') {
    showFileError(response.message, response.title, response.columns);
    return;
  }
  reportController.handleResponse(response);
  if (response.type === 'result') void showExternalOptOutNote();
}

async function showExternalOptOutNote() {
  const loadedAt = optOutsLoadedAt;
  externalOptOutStatus.show(await externalOptOuts, loadedAt);
}

function processFile(file: File) {
  requestId += 1;
  stopWorker();
  navigation.showChooseStep();
  reportController.clear();
  upload.showExample(false);
  upload.setSelectedFile(file.name);
  const fileError = getFileError(file);
  if (fileError) {
    showFileError(fileError);
    return;
  }

  const id = requestId;
  externalOptOutStatus.hide();
  upload.setStatus('Checking your list…');
  externalOptOuts = loadExternalOptOuts();
  optOutsLoadedAt = Date.now();
  void externalOptOuts.then((state) => {
    if (id !== requestId) return;
    processing.start(id, file, state.kind === 'loaded' ? state.data.hashes : []);
  });
}

function resolveOptOut(resolution: Extract<WorkerRequest, { type: 'resolve-opt-out' }>['resolution']) {
  if (!processing.isActive()) return;
  upload.setStatus('Checking your list…');
  processing.resolve(requestId, resolution);
}

function cancelCheck() {
  if (!processing.isActive()) return;
  requestId += 1;
  stopWorker();
  reportController.clear();
  upload.setStatus('Check canceled. Choose a file to try again.');
  upload.focusStatus();
}

async function loadSample() {
  requestId += 1;
  stopWorker();
  reportController.clear();
  upload.showExample(false);
  upload.setStatus('Loading the sample list…');
  const id = requestId;
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}sample-members.csv`);
    if (id !== requestId) return;
    if (!response.ok) {
      showFileError('Could not load the sample. Choose a CSV file instead.');
      return;
    }
    const sample = new File([await response.text()], 'sample-members.csv', { type: 'text/csv' });
    if (id === requestId) processFile(sample);
  } catch {
    if (id === requestId) showFileError('Could not load the sample. Choose a CSV file instead.');
  }
}

if (document.readyState === 'complete') {
  document.documentElement.classList.add('app-ready');
} else {
  window.addEventListener('load', () => document.documentElement.classList.add('app-ready'), { once: true });
}
