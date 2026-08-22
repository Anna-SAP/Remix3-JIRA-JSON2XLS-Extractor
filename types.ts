export interface KeyValuePair {
  Key: string;
  Value: string;
  Lang?: string;
}

export enum ProcessStatus {
  IDLE = 'IDLE',
  SCANNING = 'SCANNING',
  LANGUAGE_SELECTION = 'LANGUAGE_SELECTION',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  ERROR = 'ERROR',
}

export interface ProcessingStats {
  filesProcessed: number;
  totalPairs: number;
  outputFilename: string;
  detectedFormat?: string;
}

export interface ProcessingResult {
  blob: Blob;
  jsonBlob: Blob;
  stats: ProcessingStats;
  data: KeyValuePair[];
}
