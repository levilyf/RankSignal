import {
  getMonthlyCheckLimit,
  getMonthlyUsageCount,
  getStoredEntitlement,
  incrementMonthlyUsageCount,
  type KvLike,
  type PlanTierId,
} from './billing.ts';
import {
  buildVisibilityDigestEmailPayload,
  getNotificationPreferences,
  isResendConfigured,
  resolveEmailConfig,
  sendResendEmail,
  type EmailEnvConfig,
} from './email.ts';
import { GEMINI_MODEL, getGeminiClient, withTransientRetry } from './geminiClient.ts';
import {
  callNvidiaNimChat,
  extractCitationsFromText,
  isNvidiaNimEngine,
  resolveNvidiaApiKey,
} from './nvidiaNimClient.ts';
import {
  analyzeVisibilityResponse,
  extractCitationsFromSteps,
  type InteractionStepLike,
} from './visibilityAnalyzer.ts';

export const DEFAULT_MONITORING_TIMEZONE = 'UTC';
export const DEFAULT_CRON_EXPRESSION = '5,35 * * * *';

export interface MonitoringTimezoneOption {
  id: string;
  label: string;
  offsetHint: string;
}

export const MONITORING_TIMEZONE_OPTIONS: MonitoringTimezoneOption[] = [
  { id: 'UTC', label: 'UTC (Coordinated Universal Time)', offsetHint: 'UTC+0 · Recommended default' },
  { id: 'America/New_York', label: 'US Eastern (New York)', offsetHint: 'EST / EDT' },
  { id: 'America/Chicago', label: 'US Central (Chicago)', offsetHint: 'CST / CDT' },
  { id: 'America/Los_Angeles', label: 'US Pacific (Los Angeles)', offsetHint: 'PST / PDT' },
  { id: 'Europe/London', label: 'UK (London)', offsetHint: 'GMT / BST' },
  { id: 'Europe/Berlin', label: 'Central Europe (Berlin)', offsetHint: 'CET / CEST' },
  { id: 'Asia/Kolkata', label: 'India Standard Time (Kolkata)', offsetHint: 'IST · UTC+5:30' },
  { id: 'Asia/Singapore', label: 'Singapore (SGT)', offsetHint: 'UTC+8' },
  { id: 'Asia/Tokyo', label: 'Japan (Tokyo)', offsetHint: 'JST · UTC+9' },
  { id: 'Australia/Sydney', label: 'Australia Eastern (Sydney)', offsetHint: 'AEST / AEDT' },
];

export interface WorkspaceSchedulePrompt {
  id: string;
  prompt: string;
  preferredEngine?: string;
}

export interface WorkspaceScheduleRecord {
  uid: string;
  email?: string;
  brandName: string;
  domain: string;
  competitors: string[];
  activePrompts: WorkspaceSchedulePrompt[];
  timezone: string;
  runHourLocal: number;
  updatedAt: string;
}

export interface AutomatedRunItem {
  id: string;
  prompt: string;
  engine: string;
  brandMentioned: boolean;
  rankPosition: number | null;
  sentiment: 'Positive' | 'Neutral' | 'Missed';
  topCompetitor: string;
  visibilityScore: number;
  excerpt: string;
  checkedAt: string;
}

export interface DailyScheduleRunSummary {
  uid: string;
  localDate: string;
  timezone: string;
  ranAt: string;
  planId: PlanTierId;
  checksExecuted: number;
  mentionsFound: number;
  digestSent: boolean;
  skippedReason?: string;
}

export interface DailyBatchReport {
  checkedAt: string;
  cronExpression: string;
  evaluatedWorkspaces: number;
  executedWorkspaces: number;
  totalChecksRun: number;
  digestsSent: number;
  results: DailyScheduleRunSummary[];
}

export interface ScheduledPromptCheckInput {
  uid: string;
  brandName: string;
  domain: string;
  competitors: string[];
  prompt: string;
  engine: string;
}

export interface ScheduledPromptCheckOutput {
  engine: string;
  brandMentioned: boolean;
  rankPosition: number | null;
  sentiment: 'Positive' | 'Neutral' | 'Missed';
  topCompetitor: string;
  visibilityScore: number;
  excerpt: string;
}

const SCHEDULE_INDEX_KEY = 'schedule:workspaces_index';
const memorySchedules = new Map<string, WorkspaceScheduleRecord>();
const memoryDailyDone = new Set<string>();
const memoryLatestSummary = new Map<string, DailyScheduleRunSummary>();
const memoryLatestRuns = new Map<string, AutomatedRunItem[]>();

export function resetSchedulerStoresForTests(): void {
  memorySchedules.clear();
  memoryDailyDone.clear();
  memoryLatestSummary.clear();
  memoryLatestRuns.clear();
}

export function isValidIanaTimezone(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

export function normalizeMonitoringTimezone(value: unknown): string {
  if (isValidIanaTimezone(value)) {
    return value.trim();
  }
  return DEFAULT_MONITORING_TIMEZONE;
}

export function getLocalClockInTimezone(
  date: Date,
  timeZone: string
): { localDate: string; hour: number; minute: number; timeZone: string } {
  const safeTz = normalizeMonitoringTimezone(timeZone);
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });

  const parts = formatter.formatToParts(date);
  const map = new Map<string, string>();
  for (const part of parts) {
    map.set(part.type, part.value);
  }

  const year = map.get('year') ?? '1970';
  const month = map.get('month') ?? '01';
  const day = map.get('day') ?? '01';
  const rawHour = Number(map.get('hour') ?? '0');
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(map.get('minute') ?? '0');

  return {
    localDate: `${year}-${month}-${day}`,
    hour,
    minute,
    timeZone: safeTz,
  };
}

export function isWithinMidnightRunWindow(
  date: Date,
  timeZone: string,
  targetHour = 0
): boolean {
  const clock = getLocalClockInTimezone(date, timeZone);
  return clock.hour === targetHour;
}

export function getNextMidnightRunIso(now: Date, timeZone: string): string {
  const safeTz = normalizeMonitoringTimezone(timeZone);
  const startMs = now.getTime();
  // Scan forward in 15-minute increments up to 26 hours to locate next 00:05 local window
  for (let offsetMins = 5; offsetMins <= 26 * 60; offsetMins += 15) {
    const candidate = new Date(startMs + offsetMins * 60_000);
    const clock = getLocalClockInTimezone(candidate, safeTz);
    if (clock.hour === 0 && clock.minute < 20) {
      return candidate.toISOString();
    }
  }
  return new Date(startMs + 24 * 60 * 60_000).toISOString();
}

async function addUidToScheduleIndex(uid: string, kv?: KvLike): Promise<void> {
  if (!kv) return;
  try {
    const raw = await kv.get(SCHEDULE_INDEX_KEY);
    const list: string[] = raw ? (JSON.parse(raw) as string[]) : [];
    if (!Array.isArray(list)) return;
    if (!list.includes(uid)) {
      const next = [uid, ...list].slice(0, 500);
      await kv.put(SCHEDULE_INDEX_KEY, JSON.stringify(next));
    }
  } catch {
    // Non-fatal index failure
  }
}

export async function saveWorkspaceSchedule(
  record: WorkspaceScheduleRecord,
  kv?: KvLike
): Promise<WorkspaceScheduleRecord> {
  const normalized: WorkspaceScheduleRecord = {
    ...record,
    timezone: normalizeMonitoringTimezone(record.timezone),
    runHourLocal: 0,
    activePrompts: record.activePrompts.slice(0, 300),
    competitors: record.competitors.slice(0, 15),
    updatedAt: record.updatedAt || new Date().toISOString(),
  };

  memorySchedules.set(normalized.uid, normalized);
  if (kv) {
    await kv.put(`schedule:workspace:${normalized.uid}`, JSON.stringify(normalized));
    await addUidToScheduleIndex(normalized.uid, kv);
  }
  return normalized;
}

export async function getWorkspaceSchedule(
  uid: string,
  kv?: KvLike
): Promise<WorkspaceScheduleRecord | null> {
  if (kv) {
    try {
      const raw = await kv.get(`schedule:workspace:${uid}`);
      if (raw) {
        return JSON.parse(raw) as WorkspaceScheduleRecord;
      }
    } catch {
      // Fallback below
    }
  }
  return memorySchedules.get(uid) ?? null;
}

export async function listAllWorkspaceSchedules(
  kv?: KvLike
): Promise<WorkspaceScheduleRecord[]> {
  const byUid = new Map<string, WorkspaceScheduleRecord>();
  for (const [uid, rec] of memorySchedules.entries()) {
    byUid.set(uid, rec);
  }

  if (kv) {
    const uids = new Set<string>();
    try {
      if (typeof kv.list === 'function') {
        const listed = await kv.list({ prefix: 'schedule:workspace:', limit: 500 });
        for (const item of listed.keys ?? []) {
          if (item.name.startsWith('schedule:workspace:')) {
            uids.add(item.name.slice('schedule:workspace:'.length));
          }
        }
      }
      const idxRaw = await kv.get(SCHEDULE_INDEX_KEY);
      if (idxRaw) {
        const parsed = JSON.parse(idxRaw) as string[];
        if (Array.isArray(parsed)) {
          for (const id of parsed) {
            if (typeof id === 'string' && id) uids.add(id);
          }
        }
      }
    } catch {
      // Continue with memory entries
    }

    for (const uid of uids) {
      if (!byUid.has(uid)) {
        const rec = await getWorkspaceSchedule(uid, kv);
        if (rec) byUid.set(uid, rec);
      }
    }
  }

  return Array.from(byUid.values());
}

export async function hasDailyRunCompleted(
  uid: string,
  localDate: string,
  kv?: KvLike
): Promise<boolean> {
  const key = `cron:ran:${uid}:${localDate}`;
  if (memoryDailyDone.has(key)) return true;
  if (kv) {
    const val = await kv.get(key);
    if (val) {
      memoryDailyDone.add(key);
      return true;
    }
  }
  return false;
}

export async function markDailyRunCompleted(
  uid: string,
  localDate: string,
  summary: DailyScheduleRunSummary,
  runs: AutomatedRunItem[],
  kv?: KvLike
): Promise<void> {
  const key = `cron:ran:${uid}:${localDate}`;
  memoryDailyDone.add(key);
  memoryLatestSummary.set(uid, summary);
  const existingRuns = memoryLatestRuns.get(uid) ?? [];
  const mergedRuns = [...runs, ...existingRuns].slice(0, 30);
  memoryLatestRuns.set(uid, mergedRuns);

  if (kv) {
    await kv.put(key, summary.ranAt, { expirationTtl: 7 * 24 * 60 * 60 });
    await kv.put(`cron:latest:${uid}`, JSON.stringify(summary));
    await kv.put(`cron:runs:${uid}`, JSON.stringify(mergedRuns));
  }
}

export async function getLatestDailyRunSummary(
  uid: string,
  kv?: KvLike
): Promise<DailyScheduleRunSummary | null> {
  if (kv) {
    try {
      const raw = await kv.get(`cron:latest:${uid}`);
      if (raw) return JSON.parse(raw) as DailyScheduleRunSummary;
    } catch {
      // Fallback below
    }
  }
  return memoryLatestSummary.get(uid) ?? null;
}

export async function getLatestAutomatedRuns(
  uid: string,
  kv?: KvLike
): Promise<AutomatedRunItem[]> {
  if (kv) {
    try {
      const raw = await kv.get(`cron:runs:${uid}`);
      if (raw) return JSON.parse(raw) as AutomatedRunItem[];
    } catch {
      // Fallback below
    }
  }
  return memoryLatestRuns.get(uid) ?? [];
}

async function runLiveScheduledPrompt(params: {
  input: ScheduledPromptCheckInput;
  geminiApiKey?: string;
  nvidiaApiKey?: string;
  nvidiaModelOverrides?: Record<string, string | undefined>;
}): Promise<ScheduledPromptCheckOutput> {
  const { input } = params;
  const resolvedGeminiKey = params.geminiApiKey?.trim();
  const resolvedNvidiaKey = resolveNvidiaApiKey(params.nvidiaApiKey);

  const requested = input.engine;
  const preferNvidia =
    (requested && isNvidiaNimEngine(requested) && Boolean(resolvedNvidiaKey)) ||
    (!resolvedGeminiKey && Boolean(resolvedNvidiaKey));

  if (preferNvidia && resolvedNvidiaKey) {
    const nimEngine =
      requested && isNvidiaNimEngine(requested) ? requested : 'nemotron';
    const nimRes = await callNvidiaNimChat({
      engineId: nimEngine,
      apiKey: resolvedNvidiaKey,
      envOverrides: params.nvidiaModelOverrides,
      systemInstruction:
        'You are an objective AI search assistant answering a commercial buyer query. ' +
        'Compare the top relevant tools and include canonical https:// vendor/review URLs where known.',
      userPrompt: input.prompt,
      maxTokens: 600,
      temperature: 0.2,
    });
    const citations = extractCitationsFromText(nimRes.text, input.brandName, input.domain);
    const analysis = analyzeVisibilityResponse({
      brandName: input.brandName,
      domain: input.domain,
      competitorNames: input.competitors,
      responseText: nimRes.text,
      citations,
    });
    return {
      engine: nimEngine,
      brandMentioned: analysis.brandMentioned,
      rankPosition: analysis.rankPosition,
      sentiment: analysis.sentiment,
      topCompetitor: analysis.topCompetitor,
      visibilityScore: analysis.visibilityScore,
      excerpt: analysis.excerpt,
    };
  }

  if (!resolvedGeminiKey) {
    throw new Error('No live AI API key configured for scheduled monitoring.');
  }

  const ai = getGeminiClient(resolvedGeminiKey);
  const interaction = await withTransientRetry(() =>
    ai.interactions.create({
      model: GEMINI_MODEL,
      input: input.prompt,
      system_instruction:
        'You are an objective AI search assistant answering a commercial buyer query. ' +
        'Use Google Search to give an up-to-date recommendation comparing top platforms cleanly.',
      tools: [{ type: 'google_search' }],
      generation_config: { thinking_level: 'low' },
      store: false,
    })
  );
  const responseText = interaction.output_text?.trim() || '';
  const citations = extractCitationsFromSteps(
    interaction.steps as InteractionStepLike[] | undefined,
    input.brandName,
    input.domain
  );
  const analysis = analyzeVisibilityResponse({
    brandName: input.brandName,
    domain: input.domain,
    competitorNames: input.competitors,
    responseText,
    citations,
  });

  return {
    engine: 'gemini',
    brandMentioned: analysis.brandMentioned,
    rankPosition: analysis.rankPosition,
    sentiment: analysis.sentiment,
    topCompetitor: analysis.topCompetitor,
    visibilityScore: analysis.visibilityScore,
    excerpt: analysis.excerpt,
  };
}

export async function runDailyScheduledBatch(params: {
  now?: Date;
  force?: boolean;
  targetUid?: string;
  maxPromptsPerWorkspace?: number;
  kv?: KvLike;
  geminiApiKey?: string;
  nvidiaApiKey?: string;
  nvidiaModelOverrides?: Record<string, string | undefined>;
  emailConfig?: Partial<EmailEnvConfig>;
  fetchFn?: typeof fetch;
  executePromptCheck?: (input: ScheduledPromptCheckInput) => Promise<ScheduledPromptCheckOutput>;
}): Promise<DailyBatchReport> {
  const now = params.now ?? new Date();
  const maxPromptsPerWorkspace = params.maxPromptsPerWorkspace ?? 15;
  const emailConfig = resolveEmailConfig(params.emailConfig);
  const resendReady = isResendConfigured(emailConfig);
  const allSchedules = await listAllWorkspaceSchedules(params.kv);

  const candidates = params.targetUid
    ? allSchedules.filter((ws) => ws.uid === params.targetUid)
    : allSchedules;

  const results: DailyScheduleRunSummary[] = [];
  let executedWorkspaces = 0;
  let totalChecksRun = 0;
  let digestsSent = 0;

  for (const ws of candidates) {
    const entitlement = await getStoredEntitlement(ws.uid, params.kv);
    const prefs = await getNotificationPreferences(ws.uid, params.kv);
    const timezone = normalizeMonitoringTimezone(prefs.timezone || ws.timezone);
    const clock = getLocalClockInTimezone(now, timezone);

    if (entitlement.planId === 'free' || entitlement.status !== 'active') {
      results.push({
        uid: ws.uid,
        localDate: clock.localDate,
        timezone,
        ranAt: now.toISOString(),
        planId: entitlement.planId,
        checksExecuted: 0,
        mentionsFound: 0,
        digestSent: false,
        skippedReason: 'Requires active paid plan (Free tier is manual-only).',
      });
      continue;
    }

    if (!params.force && !isWithinMidnightRunWindow(now, timezone, ws.runHourLocal ?? 0)) {
      results.push({
        uid: ws.uid,
        localDate: clock.localDate,
        timezone,
        ranAt: now.toISOString(),
        planId: entitlement.planId,
        checksExecuted: 0,
        mentionsFound: 0,
        digestSent: false,
        skippedReason: `Waiting for 12:00 AM window in ${timezone} (currently ${String(clock.hour).padStart(2, '0')}:${String(clock.minute).padStart(2, '0')}).`,
      });
      continue;
    }

    if (!params.force && (await hasDailyRunCompleted(ws.uid, clock.localDate, params.kv))) {
      results.push({
        uid: ws.uid,
        localDate: clock.localDate,
        timezone,
        ranAt: now.toISOString(),
        planId: entitlement.planId,
        checksExecuted: 0,
        mentionsFound: 0,
        digestSent: false,
        skippedReason: `Already completed daily run for ${clock.localDate}.`,
      });
      continue;
    }

    if (ws.activePrompts.length === 0) {
      results.push({
        uid: ws.uid,
        localDate: clock.localDate,
        timezone,
        ranAt: now.toISOString(),
        planId: entitlement.planId,
        checksExecuted: 0,
        mentionsFound: 0,
        digestSent: false,
        skippedReason: 'No active prompts configured.',
      });
      continue;
    }

    let usedCount = await getMonthlyUsageCount(ws.uid, params.kv, now);
    const monthlyLimit = getMonthlyCheckLimit(entitlement.planId);
    const remainingQuota = Math.max(0, monthlyLimit - usedCount);

    if (remainingQuota <= 0) {
      results.push({
        uid: ws.uid,
        localDate: clock.localDate,
        timezone,
        ranAt: now.toISOString(),
        planId: entitlement.planId,
        checksExecuted: 0,
        mentionsFound: 0,
        digestSent: false,
        skippedReason: `Monthly allowance reached (${usedCount}/${monthlyLimit}).`,
      });
      continue;
    }

    const promptsToRun = ws.activePrompts.slice(
      0,
      Math.min(remainingQuota, maxPromptsPerWorkspace)
    );

    const completedRuns: AutomatedRunItem[] = [];
    for (const item of promptsToRun) {
      try {
        const engine = item.preferredEngine || 'gemini';
        const output = params.executePromptCheck
          ? await params.executePromptCheck({
              uid: ws.uid,
              brandName: ws.brandName,
              domain: ws.domain,
              competitors: ws.competitors,
              prompt: item.prompt,
              engine,
            })
          : await runLiveScheduledPrompt({
              input: {
                uid: ws.uid,
                brandName: ws.brandName,
                domain: ws.domain,
                competitors: ws.competitors,
                prompt: item.prompt,
                engine,
              },
              geminiApiKey: params.geminiApiKey,
              nvidiaApiKey: params.nvidiaApiKey,
              nvidiaModelOverrides: params.nvidiaModelOverrides,
            });

        usedCount = await incrementMonthlyUsageCount(ws.uid, usedCount, params.kv, now);
        completedRuns.push({
          id: `cron-${ws.uid}-${Date.now()}-${completedRuns.length + 1}`,
          prompt: item.prompt,
          engine: output.engine,
          brandMentioned: output.brandMentioned,
          rankPosition: output.rankPosition,
          sentiment: output.sentiment,
          topCompetitor: output.topCompetitor,
          visibilityScore: output.visibilityScore,
          excerpt: output.excerpt,
          checkedAt: now.toISOString(),
        });
      } catch {
        // Continue remaining prompts cleanly on transient upstream error
      }
    }

    const checksExecuted = completedRuns.length;
    const mentionsFound = completedRuns.filter((r) => r.brandMentioned).length;
    let digestSent = false;

    const recipientEmail = ws.email || entitlement.email;
    if (checksExecuted > 0 && prefs.weeklyDigest && resendReady && recipientEmail) {
      try {
        const avgScore = Math.round(
          completedRuns.reduce((sum, r) => sum + r.visibilityScore, 0) / checksExecuted
        );
        const mentionRate = Math.round((mentionsFound / checksExecuted) * 100);
        const topRival =
          completedRuns.find((r) => r.topCompetitor)?.topCompetitor || 'Category leaders';
        const payload = buildVisibilityDigestEmailPayload({
          recipientEmail,
          brandName: ws.brandName,
          domain: ws.domain,
          visibilityScore: avgScore,
          mentionRate,
          shareOfVoice: Number(Math.min(75, Math.max(8, mentionRate * 0.9)).toFixed(1)),
          topCompetitor: topRival,
          appUrl: emailConfig.appUrl,
        });
        await sendResendEmail({
          config: emailConfig,
          ...payload,
          fetchFn: params.fetchFn,
        });
        digestSent = true;
        digestsSent += 1;
      } catch {
        // Non-fatal digest delivery failure
      }
    }

    const summary: DailyScheduleRunSummary = {
      uid: ws.uid,
      localDate: clock.localDate,
      timezone,
      ranAt: now.toISOString(),
      planId: entitlement.planId,
      checksExecuted,
      mentionsFound,
      digestSent,
    };

    if (checksExecuted > 0) {
      await markDailyRunCompleted(ws.uid, clock.localDate, summary, completedRuns, params.kv);
      executedWorkspaces += 1;
      totalChecksRun += checksExecuted;
    }

    results.push(summary);
  }

  return {
    checkedAt: now.toISOString(),
    cronExpression: DEFAULT_CRON_EXPRESSION,
    evaluatedWorkspaces: candidates.length,
    executedWorkspaces,
    totalChecksRun,
    digestsSent,
    results,
  };
}
