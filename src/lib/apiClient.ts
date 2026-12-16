import { EngineFilter, LiveAiEngineId, TimeRange } from '../data/rankSignalModel';

export interface BackendHealthStatus {
  ok: boolean;
  service: string;
  geminiConfigured: boolean;
  nvidiaConfigured?: boolean;
  model: string;
  grounding: string;
  timestamp: string;
}

export interface LiveCitedUrl {
  title: string;
  domain: string;
  url: string;
  mentionsBrand: boolean;
}

export interface LiveVisibilityCheckResponse {
  ok: true;
  id: string;
  engine: Exclude<EngineFilter, 'all'>;
  model: string;
  liveGrounded: boolean;
  checkedAt: string;
  prompt: string;
  brandName: string;
  domain: string;
  brandMentioned: boolean;
  rankPosition: number | null;
  sentiment: 'Positive' | 'Neutral' | 'Missed';
  topCompetitor: string;
  detectedCompetitors: string[];
  excerpt: string;
  fullAnswer: string;
  visibilityScore: number;
  citedUrls: LiveCitedUrl[];
}

export interface LiveAuditResponse {
  ok: true;
  liveGrounded: boolean;
  model: string;
  checkedAt: string;
  auditPrompt: string;
  brandName: string;
  domain: string;
  visibilityScore: number;
  mentionRate: number;
  shareOfVoice: number;
  brandMentioned: boolean;
  rankPosition: number | null;
  sentiment: 'Positive' | 'Neutral' | 'Missed';
  topCompetitor: string;
  detectedCompetitors: string[];
  excerpt: string;
  citedUrls: LiveCitedUrl[];
}

export interface ExecutiveBriefResult {
  executiveSummary: string;
  keyWins: string[];
  priorityRisks: string[];
  recommendedActions: {
    title: string;
    priority: string;
    rationale: string;
  }[];
}

export interface ExecutiveBriefResponse {
  ok: true;
  model: string;
  generatedAt: string;
  brief: ExecutiveBriefResult;
}

async function parseJsonOrThrow<T>(response: Response): Promise<T> {
  let body: Record<string, unknown> = {};
  try {
    body = (await response.json()) as Record<string, unknown>;
  } catch {
    // Non-JSON response
  }
  if (!response.ok) {
    const message =
      typeof body.error === 'string'
        ? body.error
        : `Request failed with status ${response.status}.`;
    throw new Error(message);
  }
  return body as T;
}

export async function fetchBackendHealth(): Promise<BackendHealthStatus> {
  const res = await fetch('/api/health');
  return parseJsonOrThrow<BackendHealthStatus>(res);
}

export async function runLiveVisibilityCheck(payload: {
  prompt: string;
  brandName: string;
  domain: string;
  competitors?: string[];
  engine?: LiveAiEngineId;
}): Promise<LiveVisibilityCheckResponse> {
  const res = await fetch('/api/visibility/check', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<LiveVisibilityCheckResponse>(res);
}

export async function runLiveBrandAudit(payload: {
  brandName: string;
  domain: string;
  workEmail: string;
  industry?: string;
  contextNote?: string;
  engine?: LiveAiEngineId;
}): Promise<LiveAuditResponse> {
  const res = await fetch('/api/audit/run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<LiveAuditResponse>(res);
}

export async function generateExecutiveBrief(payload: {
  brandName: string;
  domain: string;
  timeRange: TimeRange;
  visibilityShare: number;
  competitors: { name: string; visibilityShare: number; trendPp: number }[];
  topSources: { domain: string; citations: number; sharePercent: number }[];
  engine?: LiveAiEngineId;
}): Promise<ExecutiveBriefResponse> {
  const res = await fetch('/api/reports/brief', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<ExecutiveBriefResponse>(res);
}

export async function downloadServerReport(payload: {
  format: 'csv' | 'json';
  brandName: string;
  domain: string;
  timeRange: TimeRange;
  reportType: string;
  whiteLabel: boolean;
  rows: { name: string; visibilityShare: number; mentions: number; trendPp: number }[];
  sources: { domain: string; citations: number; sharePercent: number }[];
}): Promise<{ blob: Blob; filename: string }> {
  const res = await fetch('/api/reports/export', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error('Failed to generate export on the server.');
  }
  const disposition = res.headers.get('content-disposition') || '';
  const match = /filename="([^"]+)"/.exec(disposition);
  const filename =
    match?.[1] || `ranksignal-${payload.domain}-${payload.timeRange}.${payload.format}`;
  const blob = await res.blob();
  return { blob, filename };
}
