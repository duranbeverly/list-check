// Share the typed message contract between the page and processing Worker.
import type { ColumnMapping, MemberBuckets, RawRow } from './types';

export type OptOutResolution =
  | { column: string; values: string[] }
  | { column: null; mode: 'none' };

export type WorkerRequest =
  // externalOptOutHashes: hashed Action Network opt-outs, when that sync is turned on.
  | { id: number; type: 'process'; file: File; externalOptOutHashes?: string[] }
  | { id: number; type: 'preview-opt-out-column'; column: string }
  | { id: number; type: 'resolve-opt-out'; resolution: OptOutResolution };

export interface OptOutValueCount {
  value: string;
  count: number;
}

export interface WorkerProgress {
  people: number;
  percent: number;
}

export interface WorkerMetadata {
  fileName: string;
  rowCount: number;
  headers: string[];
  columns: ColumnMapping;
  encodingNote: string;
}

export type WorkerResponse =
  | ({ id: number; type: 'progress' } & WorkerProgress)
  | { id: number; type: 'empty-list'; metadata: WorkerMetadata }
  | { id: number; type: 'opt-out-needed'; metadata: WorkerMetadata }
  | {
    id: number;
    type: 'opt-out-preview';
    column: string;
    values: OptOutValueCount[];
    otherCount: number;
  }
  | {
    id: number;
    type: 'result';
    metadata: WorkerMetadata;
    buckets: MemberBuckets;
    mappingMessage: string;
  }
  | { id: number; type: 'error'; message: string; title?: string; columns?: string[] };

export type WorkerResultResponse = Exclude<WorkerResponse, { type: 'progress' }>;

export interface ParsedList {
  fileName: string;
  rows: RawRow[];
  headers: string[];
  rowsWithExtraValues: ReadonlySet<number>;
  encodingNote: string;
  columns: ColumnMapping;
}
