export interface RequestHistoryEntry {
  id: string;
  endpointId: string;
  endpointLabel: string;
  endpointGroup?: string;
  method: string;
  url: string;
  requestBody: string | null;
  requestHeaders: Record<string, string>;
  responseSummary: string;
  responsePreview: string;
  responseBody: string;
  responseContentType?: string;
  responseTruncated: boolean;
  status: number | null;
  timestamp: string;
  completedAt?: string;
  latencyMs?: number;
  variantKey?: string;
}

export const HISTORY_MAX_ITEMS = 20;
export const HISTORY_STORAGE_KEY = "rzp-tool-history";