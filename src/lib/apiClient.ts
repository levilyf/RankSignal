import { EngineFilter, LiveAiEngineId, PricingPlan, TimeRange } from '../data/rankSignalModel';
import { auth } from './firebase';

export type BillingProviderId = 'dodo' | 'lemon_squeezy';

export interface BackendHealthStatus {
  ok: boolean;
  service: string;
  geminiConfigured: boolean;
  nvidiaConfigured?: boolean;
  billingProviders?: {
    dodo: { configured: boolean; mode: 'test' | 'live' };
    lemon_squeezy: { configured: boolean };
  };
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
  usage?: {
    used: number;
    limit: number;
    remaining: number;
  };
}

export interface LiveAuditResponse {
  ok: true;
  liveGrounded: boolean;
  engine?: Exclude<EngineFilter, 'all'>;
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

export interface BillingStatusResponse {
  ok: true;
  entitlement: {
    uid: string;
    email?: string;
    planId: PricingPlan['id'];
    billingCycle: 'monthly' | 'annual';
    provider?: BillingProviderId;
    status: 'free' | 'active' | 'on_hold' | 'cancelled' | 'expired';
    customerId?: string;
    subscriptionId?: string;
    updatedAt: string;
  };
  usage: {
    used: number;
    limit: number;
    remaining: number;
  };
  providers: {
    dodo: { configured: boolean; mode: 'test' | 'live' };
    lemon_squeezy: { configured: boolean };
  };
}

export interface BillingCheckoutResponse {
  ok: true;
  provider: BillingProviderId;
  checkoutUrl: string;
  sessionId: string;
}

export interface BillingPortalResponse {
  ok: true;
  provider: BillingProviderId;
  portalUrl: string;
}

async function getAuthHeaders(includeJsonContentType = true): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};
  if (includeJsonContentType) {
    headers['Content-Type'] = 'application/json';
  }
  const currentUser = auth.currentUser;
  if (currentUser) {
    try {
      const token = await currentUser.getIdToken();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    } catch {
      // Let backend return explicit 401 if token retrieval fails
    }
  }
  return headers;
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

export async function fetchBillingStatus(): Promise<BillingStatusResponse> {
  const headers = await getAuthHeaders(false);
  const res = await fetch('/api/billing/status', { headers });
  return parseJsonOrThrow<BillingStatusResponse>(res);
}

export async function createBillingCheckout(payload: {
  provider: BillingProviderId;
  planId: Exclude<PricingPlan['id'], 'free'>;
  billingCycle: 'monthly' | 'annual';
}): Promise<BillingCheckoutResponse> {
  const headers = await getAuthHeaders(true);
  const res = await fetch('/api/billing/checkout', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<BillingCheckoutResponse>(res);
}

export async function openBillingPortal(): Promise<BillingPortalResponse> {
  const headers = await getAuthHeaders(true);
  const res = await fetch('/api/billing/portal', {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  return parseJsonOrThrow<BillingPortalResponse>(res);
}

export async function runLiveVisibilityCheck(payload: {
  prompt: string;
  brandName: string;
  domain: string;
  competitors?: string[];
  engine?: LiveAiEngineId;
}): Promise<LiveVisibilityCheckResponse> {
  const headers = await getAuthHeaders(true);
  const res = await fetch('/api/visibility/check', {
    method: 'POST',
    headers,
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
  const headers = await getAuthHeaders(true);
  const res = await fetch('/api/reports/brief', {
    method: 'POST',
    headers,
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
  const headers = await getAuthHeaders(true);
  const res = await fetch('/api/reports/export', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    let message = 'Failed to generate export on the server.';
    try {
      const errBody = (await res.json()) as Record<string, unknown>;
      if (typeof errBody.error === 'string') message = errBody.error;
    } catch {
      // Ignore parse error
    }
    throw new Error(message);
  }
  const disposition = res.headers.get('content-disposition') || '';
  const match = /filename="([^"]+)"/.exec(disposition);
  const filename =
    match?.[1] || `ranksignal-${payload.domain}-${payload.timeRange}.${payload.format}`;
  const blob = await res.blob();
  return { blob, filename };
}
