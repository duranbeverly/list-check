// Manage the processing Worker and its delayed progress/cancel affordance.
import type {
  OptOutResolution,
  WorkerProgress,
  WorkerRequest,
  WorkerResultResponse,
  WorkerResponse,
} from './workerProtocol';

export interface ProcessingCallbacks {
  progress: (id: number, progress: Pick<WorkerProgress, 'people' | 'percent'>) => void;
  response: (response: WorkerResultResponse) => void;
  error: (id: number, message: string) => void;
}

export function connectProcessing(callbacks: ProcessingCallbacks) {
  let worker: Worker | null = null;
  let progressTimer = 0;
  let latestProgress = { people: 0, percent: 0 };
  let progressVisible = false;

  function stop() {
    window.clearTimeout(progressTimer);
    progressTimer = 0;
    progressVisible = false;
    worker?.terminate();
    worker = null;
  }

  function startProgress(id: number) {
    window.clearTimeout(progressTimer);
    latestProgress = { people: 0, percent: 0 };
    progressVisible = false;
    progressTimer = window.setTimeout(() => {
      progressVisible = true;
      callbacks.progress(id, latestProgress);
    }, 1000);
  }

  function createWorker(id: number): Worker {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      if (event.data.id !== id) return;
      if (event.data.type === 'progress') {
        latestProgress = { people: event.data.people, percent: event.data.percent };
        if (progressVisible) callbacks.progress(id, latestProgress);
        return;
      }
      window.clearTimeout(progressTimer);
      progressTimer = 0;
      progressVisible = false;
      callbacks.response(event.data);
    };
    worker.onerror = () => callbacks.error(id, 'Could not check this file. Try a smaller CSV.');
    worker.onmessageerror = () => callbacks.error(id, 'Could not read the file result. Try again.');
    return worker;
  }

  return {
    start(id: number, file: File, externalOptOutHashes: string[] = []) {
      stop();
      startProgress(id);
      const request: WorkerRequest = { id, type: 'process', file, externalOptOutHashes };
      createWorker(id).postMessage(request);
    },
    resolve(id: number, resolution: OptOutResolution) {
      if (!worker) return;
      startProgress(id);
      worker.postMessage({ id, type: 'resolve-opt-out', resolution } satisfies WorkerRequest);
    },
    previewOptOutColumn(id: number, column: string) {
      worker?.postMessage({ id, type: 'preview-opt-out-column', column } satisfies WorkerRequest);
    },
    stop,
    isActive() {
      return worker !== null;
    },
  };
}
