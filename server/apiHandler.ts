import {
  canUseEngineOnPlan,
  canUseExportsAndBriefs,
  canUseWhiteLabelExport,
  createLemonSqueezyCheckoutSession,
  ensureUserEntitlementIndexed,
  fetchLemonSqueezyPortalUrl,
  getBillingProvidersStatus,
  getMonthlyCheckLimit,
  getMonthlyUsageCount,
  getMonthlyUsageRecord,
  getMonthStartIso,
  getStoredEntitlement,
  incrementMonthlyUsageCount,
  isAdminEmail,
  isPaidPlanId,
  listAllStoredEntitlements,
  normalizeBillingCycle,
  normalizePlanTier,
  parseLemonSqueezyWebhookEvent,
  resetMonthlyUsageCount,
  resolveBillingConfig,
  saveStoredEntitlement,
  verifyLemonSqueezyWebhookSignature,
  type BillingEntitlementRecord,
  type BillingEnvConfig,
  type BillingProviderId,
  type KvLike,
  type PlanTierId,
} from './billing.ts';
import {
  buildAdminUpdateEmailPayload,
  buildAllSampleEmails,
  buildOtpEmailPayload,
  buildPlanActivatedEmailPayload,
  buildVisibilityDigestEmailPayload,
  buildWelcomeEmailPayload,
  createOtpChallengeForUser,
  getNotificationPreferences,
  hasWelcomeEmailBeenSent,
  isResendConfigured,
  markWelcomeEmailSent,
  maskEmailAddress,
  resolveEmailConfig,
  saveNotificationPreferences,
  sendResendEmail,
  verifyOtpChallengeForUser,
  type EmailEnvConfig,
} from './email.ts';
import {
  checkFirestoreAdminGrantViaRest,
  countUserMonthlyRunsViaFirestoreRest,
  extractBearerToken,
  verifyFirebaseIdToken,
  type VerifiedFirebaseUser,
} from './firebaseAuth.ts';
import {
  classifyGeminiError,
  GEMINI_MODEL,
  getGeminiClient,
  withTransientRetry,
} from './geminiClient.ts';
import {
  callNvidiaNimChat,
  classifyNvidiaError,
  extractCitationsFromText,
  isNvidiaNimEngine,
  NVIDIA_NIM_ENGINES,
  resolveNvidiaApiKey,
  resolveNvidiaModel,
  type NvidiaNimEngineId,
} from './nvidiaNimClient.ts';
import {
  analyzeVisibilityResponse,
  buildServerCsvReport,
  extractCitationsFromSteps,
  type InteractionStepLike,
} from './visibilityAnalyzer.ts';
import {
  DEFAULT_CRON_EXPRESSION,
  getLatestAutomatedRuns,
  getLatestDailyRunSummary,
  getNextMidnightRunIso,
  getWorkspaceSchedule,
  MONITORING_TIMEZONE_OPTIONS,
  normalizeMonitoringTimezone,
  runDailyScheduledBatch,
  saveWorkspaceSchedule,
} from './scheduler.ts';

const DOMAIN_REGEX = /^[a-z0-9][a-z0-9.-]{1,118}[a-z0-9]$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const FIRESTORE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const MAX_JSON_BODY_BYTES = 64 * 1024; // 64 KiB

const PLAN_MONTHLY_PRICE_USD: Record<PlanTierId, number> = {
  free: 0,
  starter: 59,
  growth: 349,
  agency: 899,
};

export interface ApiHandlerContext {
  geminiApiKey?: string;
  nvidiaApiKey?: string;
  nvidiaModelOverrides?: Record<string, string | undefined>;
  firebaseProjectId?: string;
  firebaseDatabaseId?: string;
  adminEmails?: string;
  emailConfig?: Partial<EmailEnvConfig>;
  billingKv?: KvLike;
  billingConfig?: Partial<BillingEnvConfig>;
  clientIp?: string;
  runtime?: 'cloudflare-workers' | 'node-express';
  /** Optional dependency overrides for deterministic unit tests */
  verifyToken?: (token: string) => Promise<VerifiedFirebaseUser>;
  checkAdminGrant?: (params: { idToken: string; uid: string }) => Promise<boolean>;
  countMonthlyRuns?: (params: { idToken: string; uid: string; monthStartIso: string }) => Promise<number | null>;
  fetchFn?: typeof fetch;
}

interface RateWindowEntry {
  count: number;
  resetAt: number;
}

const rateHits = new Map<string, RateWindowEntry>();

function checkRateLimit(
  key: string,
  windowMs = 60_000,
  maxRequests = 30
): { allowed: true } | { allowed: false; retryAfterSeconds: number } {
  const now = Date.now();
  const current = rateHits.get(key);

  if (!current || now >= current.resetAt) {
    rateHits.set(key, { count: 1, resetAt: now + windowMs });
    if (rateHits.size > 500) {
      for (const [k, v] of rateHits.entries()) {
        if (now >= v.resetAt) rateHits.delete(k);
      }
    }
    return { allowed: true };
  }

  if (current.count >= maxRequests) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
    };
  }

  current.count += 1;
  return { allowed: true };
}

export function resetApiRateLimiterForTests(): void {
  rateHits.clear();
}

function cleanString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function normalizeDomain(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split('/')[0]
    .slice(0, 120);
}

function sanitizeFilenameSegment(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9.-]+/g, '-').slice(0, 60) || 'workspace';
}

function jsonResponse(
  data: unknown,
  status = 200,
  extraHeaders?: Record<string, string>
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  });
}

async function readBoundedTextBody(
  request: Request
): Promise<{ ok: true; rawText: string } | { ok: false; response: Response }> {
  const contentLength = Number(request.headers.get('content-length') || 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_JSON_BODY_BYTES) {
    return {
      ok: false,
      response: jsonResponse({ error: 'Request payload too large (max 64KB).' }, 413),
    };
  }

  let rawText = '';
  try {
    rawText = await request.text();
  } catch {
    return {
      ok: false,
      response: jsonResponse({ error: 'Unable to read request body.' }, 400),
    };
  }

  const byteLength = new TextEncoder().encode(rawText).byteLength;
  if (byteLength > MAX_JSON_BODY_BYTES) {
    return {
      ok: false,
      response: jsonResponse({ error: 'Request payload too large (max 64KB).' }, 413),
    };
  }

  return { ok: true, rawText };
}

async function readBoundedJsonBody(
  request: Request
): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; response: Response }> {
  const rawRes = await readBoundedTextBody(request);
  if (!rawRes.ok) return rawRes;
  const rawText = rawRes.rawText;

  if (!rawText.trim()) {
    return { ok: true, body: {} };
  }

  try {
    const parsed: unknown = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        ok: false,
        response: jsonResponse({ error: 'Expected a JSON object body.' }, 400),
      };
    }
    return { ok: true, body: parsed as Record<string, unknown> };
  } catch {
    return {
      ok: false,
      response: jsonResponse({ error: 'Invalid JSON request body.' }, 400),
    };
  }
}

function extractJsonObject(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  const slice =
    firstBrace >= 0 && lastBrace > firstBrace
      ? candidate.slice(firstBrace, lastBrace + 1)
      : candidate;
  return JSON.parse(slice) as Record<string, unknown>;
}

function resolveLiveEngine(
  requested: unknown,
  geminiConfigured: boolean,
  nvidiaConfigured: boolean
): 'gemini' | NvidiaNimEngineId {
  if (isNvidiaNimEngine(requested)) {
    return requested;
  }
  if (requested === 'gemini') {
    return 'gemini';
  }
  if (!geminiConfigured && nvidiaConfigured) {
    return 'nemotron';
  }
  return 'gemini';
}

function resolveSafeReturnUrl(
  requestUrl: URL,
  configuredAppUrl: string | undefined,
  querySuffix: string
): string {
  const baseOrigin =
    configuredAppUrl && /^https?:\/\//i.test(configuredAppUrl)
      ? configuredAppUrl
      : requestUrl.origin;
  return `${baseOrigin.replace(/\/+$/, '')}/?${querySuffix}#/app/settings`;
}

async function authenticateRequest(
  request: Request,
  context: ApiHandlerContext
): Promise<
  | { ok: true; user: VerifiedFirebaseUser; idToken: string }
  | { ok: false; response: Response }
> {
  const token = extractBearerToken(request);
  if (!token) {
    return {
      ok: false,
      response: jsonResponse(
        {
          error: 'Sign in with a verified RankSignal account to access this endpoint.',
          code: 'AUTH_REQUIRED',
        },
        401
      ),
    };
  }

  try {
    const user = context.verifyToken
      ? await context.verifyToken(token)
      : await verifyFirebaseIdToken(token, {
          projectId: context.firebaseProjectId,
          fetchFn: context.fetchFn,
        });

    if (!user.emailVerified) {
      return {
        ok: false,
        response: jsonResponse(
          {
            error: 'Verify your email address before running live checks or managing billing.',
            code: 'EMAIL_NOT_VERIFIED',
          },
          403
        ),
      };
    }

    return { ok: true, user, idToken: token };
  } catch (err) {
    return {
      ok: false,
      response: jsonResponse(
        {
          error: err instanceof Error ? err.message : 'Invalid or expired authentication token.',
          code: 'INVALID_AUTH_TOKEN',
        },
        401
      ),
    };
  }
}

async function isCallerAdmin(
  user: VerifiedFirebaseUser,
  idToken: string,
  context: ApiHandlerContext
): Promise<boolean> {
  if (!user.emailVerified) return false;
  if (isAdminEmail(user.email, context.adminEmails)) return true;
  if (context.checkAdminGrant) {
    return context.checkAdminGrant({ idToken, uid: user.uid });
  }
  if (context.verifyToken) {
    return false;
  }
  return checkFirestoreAdminGrantViaRest({
    idToken,
    uid: user.uid,
    projectId: context.firebaseProjectId,
    databaseId: context.firebaseDatabaseId,
    fetchFn: context.fetchFn,
  });
}

async function authorizeAdminRequest(
  request: Request,
  context: ApiHandlerContext
): Promise<
  | { ok: true; user: VerifiedFirebaseUser; idToken: string }
  | { ok: false; response: Response }
> {
  const authResult = await authenticateRequest(request, context);
  if (!authResult.ok) return authResult;
  const allowed = await isCallerAdmin(authResult.user, authResult.idToken, context);
  if (!allowed) {
    return {
      ok: false,
      response: jsonResponse(
        {
          error: 'Founder Admin permissions are required for this action.',
          code: 'ADMIN_REQUIRED',
        },
        403
      ),
    };
  }
  return authResult;
}

async function getAuthoritativeUsageCount(params: {
  uid: string;
  idToken: string;
  context: ApiHandlerContext;
}): Promise<number> {
  const usageRec = await getMonthlyUsageRecord(params.uid, params.context.billingKv);
  const baseMonthStart = getMonthStartIso();
  const effectiveSinceIso =
    usageRec.resetAtIso && usageRec.resetAtIso > baseMonthStart
      ? usageRec.resetAtIso
      : baseMonthStart;

  const firestoreCounter = params.context.countMonthlyRuns
    ? await params.context.countMonthlyRuns({
        idToken: params.idToken,
        uid: params.uid,
        monthStartIso: effectiveSinceIso,
      })
    : await countUserMonthlyRunsViaFirestoreRest({
        idToken: params.idToken,
        uid: params.uid,
        monthStartIso: effectiveSinceIso,
        projectId: params.context.firebaseProjectId,
        databaseId: params.context.firebaseDatabaseId,
        fetchFn: params.context.fetchFn,
      });

  return Math.max(usageRec.count, firestoreCounter ?? 0);
}

export async function handleApiRequest(
  request: Request,
  context: ApiHandlerContext = {}
): Promise<Response> {
  const url = new URL(request.url);
  const pathname = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method.toUpperCase();

  const clientKey =
    context.clientIp ||
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown';

  const billingConfig = resolveBillingConfig(context.billingConfig);
  const billingProviders = getBillingProvidersStatus(billingConfig);
  const emailConfig = resolveEmailConfig({
    appUrl: billingConfig.appUrl,
    ...context.emailConfig,
  });
  const resendConfigured = isResendConfigured(emailConfig);



  // -------------------------------------------------------------------------
  // POST /api/webhooks/lemonsqueezy — Lemon Squeezy HMAC X-Signature Verified
  // -------------------------------------------------------------------------
  if (pathname === '/api/webhooks/lemonsqueezy') {
    if (method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed.' }, 405, { Allow: 'POST' });
    }
    if (!billingConfig.lemonWebhookSecret) {
      return jsonResponse(
        { error: 'Lemon Squeezy webhook secret is not configured.', code: 'WEBHOOK_NOT_CONFIGURED' },
        503
      );
    }
    const rawRes = await readBoundedTextBody(request);
    if (!rawRes.ok) return rawRes.response;

    const signatureHeader = request.headers.get('x-signature') || '';
    const validSig = await verifyLemonSqueezyWebhookSignature({
      rawBody: rawRes.rawText,
      signatureHeader,
      secret: billingConfig.lemonWebhookSecret,
    });
    if (!validSig) {
      return jsonResponse(
        { error: 'Invalid Lemon Squeezy webhook signature.', code: 'INVALID_SIGNATURE' },
        401
      );
    }

    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(rawRes.rawText) as Record<string, unknown>;
    } catch {
      return jsonResponse({ error: 'Invalid JSON webhook body.' }, 400);
    }

    const entitlement = parseLemonSqueezyWebhookEvent(payload, billingConfig);
    if (entitlement) {
      await saveStoredEntitlement(entitlement, context.billingKv);
      if (resendConfigured && entitlement.email && entitlement.status === 'active' && entitlement.planId !== 'free') {
        try {
          const emailPayload = buildPlanActivatedEmailPayload({
            recipientEmail: entitlement.email,
            planId: entitlement.planId,
            billingCycle: entitlement.billingCycle,
            providerLabel: 'Lemon Squeezy',
            appUrl: emailConfig.appUrl,
          });
          await sendResendEmail({
            config: emailConfig,
            ...emailPayload,
            fetchFn: context.fetchFn,
          });
        } catch {
          // Non-fatal: webhook acknowledgement must still succeed
        }
      }
    }

    return jsonResponse({ received: true, updated: Boolean(entitlement) });
  }

  // Global per-IP rate limit for interactive API endpoints
  const rate = checkRateLimit(clientKey);
  if (!rate.allowed) {
    return jsonResponse(
      {
        error: 'Too many requests. Please wait a moment and try again.',
        code: 'RATE_LIMITED',
      },
      429,
      { 'Retry-After': String(rate.retryAfterSeconds) }
    );
  }

  const resolvedGeminiKey = (
    context.geminiApiKey ??
    (typeof process !== 'undefined' && process?.env ? process.env.GEMINI_API_KEY : undefined)
  )?.trim();
  const resolvedNvidiaKey = resolveNvidiaApiKey(context.nvidiaApiKey);
  const geminiConfigured = Boolean(resolvedGeminiKey);
  const nvidiaConfigured = Boolean(resolvedNvidiaKey);

  // -------------------------------------------------------------------------
  // GET /api/health
  // -------------------------------------------------------------------------
  if (pathname === '/api/health') {
    if (method !== 'GET') {
      return jsonResponse({ error: 'Method not allowed.' }, 405, { Allow: 'GET' });
    }
    return jsonResponse({
      ok: true,
      service: 'ranksignal-api',
      runtime: context.runtime ?? 'node-express',
      geminiConfigured,
      nvidiaConfigured,
      billingProviders,
      emailProvider: {
        provider: 'resend',
        configured: resendConfigured,
        fromEmail: emailConfig.resendFromEmail,
      },
      model: GEMINI_MODEL,
      grounding: 'google_search',
      engines: [
        {
          id: 'gemini',
          label: 'Gemini (Web)',
          provider: 'google-gemini',
          model: GEMINI_MODEL,
          configured: geminiConfigured,
          webGrounded: true,
        },
        ...(['nemotron', 'minimax', 'deepseek'] as const).map((engId) => ({
          id: engId,
          label: NVIDIA_NIM_ENGINES[engId].label,
          provider: 'nvidia-nim',
          model: resolveNvidiaModel(engId, context.nvidiaModelOverrides),
          configured: nvidiaConfigured,
          webGrounded: false,
        })),
      ],
      timestamp: new Date().toISOString(),
    });
  }

  // -------------------------------------------------------------------------
  // GET /api/billing/status — Authenticated Entitlement & Quota Status
  // -------------------------------------------------------------------------
  if (pathname === '/api/billing/status') {
    if (method !== 'GET') {
      return jsonResponse({ error: 'Method not allowed.' }, 405, { Allow: 'GET' });
    }
    const authResult = await authenticateRequest(request, context);
    if (!authResult.ok) return authResult.response;

    const entitlement = await ensureUserEntitlementIndexed({
      uid: authResult.user.uid,
      email: authResult.user.email,
      kv: context.billingKv,
    });
    const used = await getAuthoritativeUsageCount({
      uid: authResult.user.uid,
      idToken: authResult.idToken,
      context,
    });
    const limit = getMonthlyCheckLimit(entitlement.planId);
    const admin = await isCallerAdmin(authResult.user, authResult.idToken, context);

    return jsonResponse({
      ok: true,
      isAdmin: admin,
      entitlement,
      usage: {
        used,
        limit,
        remaining: Math.max(0, limit - used),
      },
      providers: billingProviders,
    });
  }

  // -------------------------------------------------------------------------
  // GET /api/admin/overview — Founder Admin Directory, Usage & System Health
  // -------------------------------------------------------------------------
  if (pathname === '/api/admin/overview') {
    if (method !== 'GET') {
      return jsonResponse({ error: 'Method not allowed.' }, 405, { Allow: 'GET' });
    }
    const adminAuth = await authorizeAdminRequest(request, context);
    if (!adminAuth.ok) return adminAuth.response;

    await ensureUserEntitlementIndexed({
      uid: adminAuth.user.uid,
      email: adminAuth.user.email,
      kv: context.billingKv,
    });

    const records = await listAllStoredEntitlements(context.billingKv);
    const accounts = await Promise.all(
      records.map(async (rec) => {
        const usageUsed = await getMonthlyUsageCount(rec.uid, context.billingKv);
        const usageLimit = getMonthlyCheckLimit(rec.planId);
        return {
          ...rec,
          usageUsed,
          usageLimit,
        };
      })
    );

    const summary = {
      totalAccounts: accounts.length,
      paidAccounts: accounts.filter((a) => a.planId !== 'free' && a.status === 'active').length,
      freeAccounts: accounts.filter((a) => a.planId === 'free').length,
      starterAccounts: accounts.filter((a) => a.planId === 'starter').length,
      growthAccounts: accounts.filter((a) => a.planId === 'growth').length,
      agencyAccounts: accounts.filter((a) => a.planId === 'agency').length,
      estimatedMrrUsd: accounts.reduce((sum, a) => {
        if (a.planId === 'free' || a.status !== 'active') return sum;
        const base = PLAN_MONTHLY_PRICE_USD[a.planId] ?? 0;
        return sum + (a.billingCycle === 'annual' ? Math.round(base * 0.85) : base);
      }, 0),
      totalMonthlyChecksUsed: accounts.reduce((sum, a) => sum + a.usageUsed, 0),
    };

    return jsonResponse({
      ok: true,
      adminEmail: adminAuth.user.email,
      runtime: context.runtime ?? 'node-express',
      billingProviders,
      emailProvider: {
        provider: 'resend',
        configured: resendConfigured,
        fromEmail: emailConfig.resendFromEmail,
      },
      engines: [
        {
          id: 'gemini',
          label: 'Gemini (Web)',
          configured: geminiConfigured,
          webGrounded: true,
        },
        ...(['nemotron', 'minimax', 'deepseek'] as const).map((engId) => ({
          id: engId,
          label: NVIDIA_NIM_ENGINES[engId].label,
          configured: nvidiaConfigured,
          webGrounded: false,
        })),
      ],
      summary,
      accounts,
    });
  }

  // -------------------------------------------------------------------------
  // POST /api/auth/otp/send — Send 6-Digit Login OTP via Resend
  // -------------------------------------------------------------------------
  if (pathname === '/api/auth/otp/send') {
    if (method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed.' }, 405, { Allow: 'POST' });
    }
    const authResult = await authenticateRequest(request, context);
    if (!authResult.ok) return authResult.response;

    if (!resendConfigured) {
      return jsonResponse({
        ok: true,
        required: false,
        sent: false,
        configured: false,
        maskedEmail: maskEmailAddress(authResult.user.email),
      });
    }

    const challenge = await createOtpChallengeForUser({
      uid: authResult.user.uid,
      email: authResult.user.email,
      kv: context.billingKv,
    });
    if (!challenge.ok) {
      return jsonResponse(
        {
          error: `Please wait ${challenge.retryAfterSeconds}s before requesting another login code.`,
          code: challenge.code,
          retryAfterSeconds: challenge.retryAfterSeconds,
        },
        429,
        { 'Retry-After': String(challenge.retryAfterSeconds) }
      );
    }

    try {
      const otpEmail = buildOtpEmailPayload({
        recipientEmail: authResult.user.email,
        code: challenge.code,
        expiresMinutes: Math.round(challenge.expiresInSeconds / 60),
      });
      await sendResendEmail({
        config: emailConfig,
        ...otpEmail,
        fetchFn: context.fetchFn,
      });

      return jsonResponse({
        ok: true,
        required: true,
        sent: true,
        configured: true,
        expiresInSeconds: challenge.expiresInSeconds,
        maskedEmail: maskEmailAddress(authResult.user.email),
      });
    } catch (err) {
      return jsonResponse(
        {
          error: err instanceof Error ? err.message : 'Unable to send login OTP email.',
          code: 'RESEND_SEND_FAILED',
        },
        502
      );
    }
  }

  // -------------------------------------------------------------------------
  // POST /api/auth/otp/verify — Verify 6-Digit Login OTP
  // -------------------------------------------------------------------------
  if (pathname === '/api/auth/otp/verify') {
    if (method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed.' }, 405, { Allow: 'POST' });
    }
    const authResult = await authenticateRequest(request, context);
    if (!authResult.ok) return authResult.response;

    const parsed = await readBoundedJsonBody(request);
    if (!parsed.ok) return parsed.response;

    const submittedCode = cleanString(parsed.body.code, 12);
    const verified = await verifyOtpChallengeForUser({
      uid: authResult.user.uid,
      submittedCode,
      kv: context.billingKv,
    });

    if (!verified.ok) {
      return jsonResponse(
        {
          error: verified.message,
          code: verified.code,
          remainingAttempts: verified.remainingAttempts,
        },
        400
      );
    }

    return jsonResponse({
      ok: true,
      verified: true,
    });
  }

  // -------------------------------------------------------------------------
  // POST /api/emails/welcome — Idempotent Welcome Email via Resend
  // -------------------------------------------------------------------------
  if (pathname === '/api/emails/welcome') {
    if (method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed.' }, 405, { Allow: 'POST' });
    }
    const authResult = await authenticateRequest(request, context);
    if (!authResult.ok) return authResult.response;

    if (!resendConfigured) {
      return jsonResponse({ ok: true, sent: false, configured: false });
    }

    const alreadySent = await hasWelcomeEmailBeenSent(authResult.user.uid, context.billingKv);
    if (alreadySent) {
      return jsonResponse({ ok: true, sent: false, alreadySent: true, configured: true });
    }

    const parsed = await readBoundedJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const workspaceName = cleanString(parsed.body.workspaceName, 100);
    const userName = cleanString(parsed.body.name, 100) || authResult.user.name;

    try {
      const payload = buildWelcomeEmailPayload({
        recipientEmail: authResult.user.email,
        userName,
        workspaceName,
        appUrl: emailConfig.appUrl,
      });
      const sent = await sendResendEmail({
        config: emailConfig,
        ...payload,
        fetchFn: context.fetchFn,
      });
      await markWelcomeEmailSent(authResult.user.uid, context.billingKv);
      return jsonResponse({ ok: true, sent: true, configured: true, messageId: sent.id });
    } catch (err) {
      return jsonResponse(
        {
          error: err instanceof Error ? err.message : 'Unable to send welcome email.',
          code: 'RESEND_SEND_FAILED',
        },
        502
      );
    }
  }

  // -------------------------------------------------------------------------
  // GET / POST /api/emails/preferences — Saved Digest & Schedule Preferences
  // -------------------------------------------------------------------------
  if (pathname === '/api/emails/preferences') {
    if (method !== 'GET' && method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed.' }, 405, { Allow: 'GET, POST' });
    }
    const authResult = await authenticateRequest(request, context);
    if (!authResult.ok) return authResult.response;

    if (method === 'GET') {
      const preferences = await getNotificationPreferences(authResult.user.uid, context.billingKv);
      return jsonResponse({
        ok: true,
        configured: resendConfigured,
        preferences: {
          ...preferences,
          timezone: normalizeMonitoringTimezone(preferences.timezone),
        },
        timezoneOptions: MONITORING_TIMEZONE_OPTIONS,
      });
    }

    const parsed = await readBoundedJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const current = await getNotificationPreferences(authResult.user.uid, context.billingKv);
    const nextDigest =
      typeof parsed.body.dailyDigest === 'boolean'
        ? parsed.body.dailyDigest
        : typeof parsed.body.weeklyDigest === 'boolean'
        ? parsed.body.weeklyDigest
        : current.weeklyDigest;
    const nextTimezone =
      typeof parsed.body.timezone === 'string'
        ? normalizeMonitoringTimezone(parsed.body.timezone)
        : normalizeMonitoringTimezone(current.timezone);

    const updated = await saveNotificationPreferences(
      {
        uid: authResult.user.uid,
        weeklyDigest: nextDigest,
        displacementAlerts:
          typeof parsed.body.displacementAlerts === 'boolean'
            ? parsed.body.displacementAlerts
            : current.displacementAlerts,
        newCitations:
          typeof parsed.body.newCitations === 'boolean'
            ? parsed.body.newCitations
            : current.newCitations,
        productUpdates:
          typeof parsed.body.productUpdates === 'boolean'
            ? parsed.body.productUpdates
            : current.productUpdates,
        timezone: nextTimezone,
        updatedAt: new Date().toISOString(),
      },
      context.billingKv
    );

    const existingSchedule = await getWorkspaceSchedule(authResult.user.uid, context.billingKv);
    if (existingSchedule) {
      await saveWorkspaceSchedule(
        {
          ...existingSchedule,
          timezone: nextTimezone,
          updatedAt: new Date().toISOString(),
        },
        context.billingKv
      );
    }

    return jsonResponse({
      ok: true,
      configured: resendConfigured,
      preferences: updated,
      timezoneOptions: MONITORING_TIMEZONE_OPTIONS,
    });
  }

  // -------------------------------------------------------------------------
  // GET /api/schedule/status & POST /api/schedule/workspace — Daily Midnight Cron Sync
  // -------------------------------------------------------------------------
  if (pathname === '/api/schedule/status') {
    if (method !== 'GET') {
      return jsonResponse({ error: 'Method not allowed.' }, 405, { Allow: 'GET' });
    }
    const authResult = await authenticateRequest(request, context);
    if (!authResult.ok) return authResult.response;

    const [entitlement, prefs, schedule, latestSummary, recentRuns] = await Promise.all([
      getStoredEntitlement(authResult.user.uid, context.billingKv),
      getNotificationPreferences(authResult.user.uid, context.billingKv),
      getWorkspaceSchedule(authResult.user.uid, context.billingKv),
      getLatestDailyRunSummary(authResult.user.uid, context.billingKv),
      getLatestAutomatedRuns(authResult.user.uid, context.billingKv),
    ]);

    const timezone = normalizeMonitoringTimezone(prefs.timezone || schedule?.timezone);
    const now = new Date();
    const automatedEnabled = entitlement.planId !== 'free' && entitlement.status === 'active';

    return jsonResponse({
      ok: true,
      automatedEnabled,
      planId: entitlement.planId,
      cadence: automatedEnabled ? 'daily' : 'manual',
      runTimeLabel: '12:00 AM local midnight',
      timezone,
      cronExpression: DEFAULT_CRON_EXPRESSION,
      nextRunAt: automatedEnabled ? getNextMidnightRunIso(now, timezone) : null,
      activePromptCount: schedule?.activePrompts.length ?? 0,
      latestSummary,
      recentRuns: recentRuns.slice(0, 12),
      timezoneOptions: MONITORING_TIMEZONE_OPTIONS,
    });
  }

  if (pathname === '/api/schedule/workspace') {
    if (method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed.' }, 405, { Allow: 'POST' });
    }
    const authResult = await authenticateRequest(request, context);
    if (!authResult.ok) return authResult.response;

    const parsed = await readBoundedJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.body;

    const brandName = cleanString(body.brandName, 80);
    const domain = normalizeDomain(body.domain);
    if (brandName.length < 2 || !DOMAIN_REGEX.test(domain)) {
      return jsonResponse(
        { error: 'Valid brandName and domain are required to sync monitoring schedule.' },
        400
      );
    }

    const prefs = await getNotificationPreferences(authResult.user.uid, context.billingKv);
    const timezone = normalizeMonitoringTimezone(
      typeof body.timezone === 'string' ? body.timezone : prefs.timezone
    );

    const competitors = (Array.isArray(body.competitors) ? body.competitors : [])
      .filter((c: unknown): c is string => typeof c === 'string')
      .map((c: string) => c.trim().slice(0, 60))
      .filter((c: string) => c.length >= 2)
      .slice(0, 15);

    const rawPrompts = Array.isArray(body.activePrompts) ? body.activePrompts : [];
    const activePrompts = rawPrompts
      .slice(0, 300)
      .map((item: unknown, idx: number) => {
        if (!item || typeof item !== 'object') return null;
        const obj = item as Record<string, unknown>;
        const promptText = cleanString(obj.prompt, 240);
        if (promptText.length < 6) return null;
        return {
          id: cleanString(obj.id, 64) || `p-${idx + 1}`,
          prompt: promptText,
          preferredEngine: cleanString(obj.preferredEngine, 24) || undefined,
        };
      })
      .filter((p): p is NonNullable<typeof p> => p !== null);

    const saved = await saveWorkspaceSchedule(
      {
        uid: authResult.user.uid,
        email: authResult.user.email,
        brandName,
        domain,
        competitors,
        activePrompts,
        timezone,
        runHourLocal: 0,
        updatedAt: new Date().toISOString(),
      },
      context.billingKv
    );

    return jsonResponse({
      ok: true,
      schedule: {
        brandName: saved.brandName,
        domain: saved.domain,
        timezone: saved.timezone,
        activePromptCount: saved.activePrompts.length,
        nextRunAt: getNextMidnightRunIso(new Date(), saved.timezone),
      },
    });
  }

  // -------------------------------------------------------------------------
  // POST /api/emails/digest — Send Visibility Update Digest via Resend
  // -------------------------------------------------------------------------
  if (pathname === '/api/emails/digest') {
    if (method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed.' }, 405, { Allow: 'POST' });
    }
    const authResult = await authenticateRequest(request, context);
    if (!authResult.ok) return authResult.response;

    if (!resendConfigured) {
      return jsonResponse(
        {
          error: 'Resend email delivery is not configured on this server yet (RESEND_API_KEY missing).',
          code: 'EMAIL_NOT_CONFIGURED',
        },
        503
      );
    }

    const parsed = await readBoundedJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.body;
    const brandName = cleanString(body.brandName, 80) || 'RankSignal';
    const domain = normalizeDomain(body.domain) || 'ranksignal.io';
    const visibilityScore = Math.max(0, Math.min(100, Number(body.visibilityScore ?? 78)));
    const mentionRate = Math.max(0, Math.min(100, Number(body.mentionRate ?? 38)));
    const shareOfVoice = Math.max(0, Math.min(100, Number(body.shareOfVoice ?? 41.6)));
    const topCompetitor = cleanString(body.topCompetitor, 60) || 'Category leaders';

    try {
      const emailPayload = buildVisibilityDigestEmailPayload({
        recipientEmail: authResult.user.email,
        brandName,
        domain,
        visibilityScore,
        mentionRate,
        shareOfVoice,
        topCompetitor,
        appUrl: emailConfig.appUrl,
      });
      const sent = await sendResendEmail({
        config: emailConfig,
        ...emailPayload,
        fetchFn: context.fetchFn,
      });
      return jsonResponse({
        ok: true,
        sent: true,
        messageId: sent.id,
        recipient: maskEmailAddress(authResult.user.email),
      });
    } catch (err) {
      return jsonResponse(
        {
          error: err instanceof Error ? err.message : 'Unable to send visibility digest email.',
          code: 'RESEND_SEND_FAILED',
        },
        502
      );
    }
  }

  // -------------------------------------------------------------------------
  // POST /api/admin/emails/send-update — Admin-Initiated Customer/Product Update
  // -------------------------------------------------------------------------
  if (pathname === '/api/admin/emails/send-update') {
    if (method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed.' }, 405, { Allow: 'POST' });
    }
    const adminAuth = await authorizeAdminRequest(request, context);
    if (!adminAuth.ok) return adminAuth.response;

    if (!resendConfigured) {
      return jsonResponse(
        {
          error: 'Configure RESEND_API_KEY in server secrets before sending update emails.',
          code: 'EMAIL_NOT_CONFIGURED',
        },
        503
      );
    }

    const parsed = await readBoundedJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const recipientEmail = cleanString(parsed.body.toEmail, 254).toLowerCase();
    const subject = cleanString(parsed.body.subject, 140);
    const message = cleanString(parsed.body.message, 4000);

    if (!EMAIL_REGEX.test(recipientEmail)) {
      return jsonResponse({ error: 'Provide a valid recipient email address.' }, 400);
    }
    if (subject.length < 3 || message.length < 8) {
      return jsonResponse(
        { error: 'Provide both an email subject and update message body.' },
        400
      );
    }

    try {
      const payload = buildAdminUpdateEmailPayload({
        recipientEmail,
        subject,
        message,
        appUrl: emailConfig.appUrl,
      });
      const sent = await sendResendEmail({
        config: emailConfig,
        ...payload,
        fetchFn: context.fetchFn,
      });
      return jsonResponse({ ok: true, sent: true, messageId: sent.id, toEmail: recipientEmail });
    } catch (err) {
      return jsonResponse(
        {
          error: err instanceof Error ? err.message : 'Unable to deliver update email.',
          code: 'RESEND_SEND_FAILED',
        },
        502
      );
    }
  }

  // -------------------------------------------------------------------------
  // GET /api/admin/emails/previews — Preview All 5 Transactional Templates
  // -------------------------------------------------------------------------
  if (pathname === '/api/admin/emails/previews') {
    if (method !== 'GET') {
      return jsonResponse({ error: 'Method not allowed.' }, 405, { Allow: 'GET' });
    }
    const adminAuth = await authorizeAdminRequest(request, context);
    if (!adminAuth.ok) return adminAuth.response;

    const templates = buildAllSampleEmails({
      recipientEmail: adminAuth.user.email,
      appUrl: emailConfig.appUrl,
    });

    return jsonResponse({
      ok: true,
      configured: resendConfigured,
      fromEmail: emailConfig.resendFromEmail,
      recipientEmail: adminAuth.user.email,
      templates,
    });
  }

  // -------------------------------------------------------------------------
  // POST /api/admin/emails/send-test-all — Send All 5 Sample Emails via Resend
  // -------------------------------------------------------------------------
  if (pathname === '/api/admin/emails/send-test-all') {
    if (method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed.' }, 405, { Allow: 'POST' });
    }
    const adminAuth = await authorizeAdminRequest(request, context);
    if (!adminAuth.ok) return adminAuth.response;

    if (!resendConfigured) {
      return jsonResponse(
        {
          error:
            'Add RESEND_API_KEY to your server secrets first (no custom domain needed—onboarding@resend.dev works automatically).',
          code: 'EMAIL_NOT_CONFIGURED',
        },
        503
      );
    }

    const parsed = await readBoundedJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const requestedEmail = cleanString(parsed.body.toEmail, 254).toLowerCase();
    const toEmail = requestedEmail || adminAuth.user.email.toLowerCase();
    if (!EMAIL_REGEX.test(toEmail)) {
      return jsonResponse({ error: 'Provide a valid recipient email address.' }, 400);
    }

    const samples = buildAllSampleEmails({
      recipientEmail: toEmail,
      appUrl: emailConfig.appUrl,
    });

    try {
      const results = [];
      for (const item of samples) {
        const sent = await sendResendEmail({
          config: emailConfig,
          to: toEmail,
          subject: `[Sample] ${item.subject}`,
          html: item.html,
          text: item.text,
          fetchFn: context.fetchFn,
        });
        results.push({ id: item.id, messageId: sent.id });
      }
      return jsonResponse({
        ok: true,
        sentCount: results.length,
        toEmail,
        fromEmail: emailConfig.resendFromEmail,
        results,
      });
    } catch (err) {
      return jsonResponse(
        {
          error: err instanceof Error ? err.message : 'Unable to send sample emails.',
          code: 'RESEND_SEND_FAILED',
        },
        502
      );
    }
  }

  // -------------------------------------------------------------------------
  // POST /api/admin/cron/run — Manually Trigger Daily Monitoring Batch (Admin)
  // -------------------------------------------------------------------------
  if (pathname === '/api/admin/cron/run') {
    if (method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed.' }, 405, { Allow: 'POST' });
    }
    const adminAuth = await authorizeAdminRequest(request, context);
    if (!adminAuth.ok) return adminAuth.response;

    const parsed = await readBoundedJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const force = Boolean(parsed.body.force);
    const targetUid = cleanString(parsed.body.uid, 128) || undefined;

    const report = await runDailyScheduledBatch({
      force,
      targetUid,
      kv: context.billingKv,
      geminiApiKey: resolvedGeminiKey,
      nvidiaApiKey: resolvedNvidiaKey,
      nvidiaModelOverrides: context.nvidiaModelOverrides,
      emailConfig,
      fetchFn: context.fetchFn,
    });

    return jsonResponse({
      ok: true,
      report,
    });
  }

  // -------------------------------------------------------------------------
  // POST /api/admin/entitlement — Grant or Update Customer Plan Tier
  // -------------------------------------------------------------------------
  if (pathname === '/api/admin/entitlement') {
    if (method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed.' }, 405, { Allow: 'POST' });
    }
    const adminAuth = await authorizeAdminRequest(request, context);
    if (!adminAuth.ok) return adminAuth.response;

    const parsed = await readBoundedJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.body;

    const targetUid = cleanString(body.uid, 128);
    if (!FIRESTORE_ID_REGEX.test(targetUid)) {
      return jsonResponse({ error: 'Provide a valid Firebase user UID.' }, 400);
    }

    const rawPlan = cleanString(body.planId, 20);
    if (!['free', 'starter', 'growth', 'agency'].includes(rawPlan)) {
      return jsonResponse(
        { error: 'Select a valid plan tier (free, starter, growth, or agency).' },
        400
      );
    }
    const planId = normalizePlanTier(rawPlan);
    const billingCycle = normalizeBillingCycle(body.billingCycle);
    const rawEmail = cleanString(body.email, 254).toLowerCase();
    if (rawEmail && !EMAIL_REGEX.test(rawEmail)) {
      return jsonResponse({ error: 'Provide a valid customer email address.' }, 400);
    }

    const existing = await getStoredEntitlement(targetUid, context.billingKv);
    const allowedStatuses = new Set(['free', 'active', 'on_hold', 'cancelled', 'expired']);
    const requestedStatus = cleanString(body.status, 20);
    const resolvedStatus: BillingEntitlementRecord['status'] =
      planId === 'free'
        ? requestedStatus === 'cancelled' || requestedStatus === 'expired'
          ? requestedStatus
          : 'free'
        : allowedStatuses.has(requestedStatus) && requestedStatus !== 'free'
        ? (requestedStatus as BillingEntitlementRecord['status'])
        : 'active';

    const updated: BillingEntitlementRecord = {
      ...existing,
      uid: targetUid,
      email: rawEmail || existing.email,
      planId,
      billingCycle,
      status: resolvedStatus,
      updatedAt: new Date().toISOString(),
    };

    await saveStoredEntitlement(updated, context.billingKv);

    return jsonResponse({
      ok: true,
      entitlement: updated,
      usageLimit: getMonthlyCheckLimit(planId),
    });
  }

  // -------------------------------------------------------------------------
  // POST /api/admin/usage/reset — Reset a Customer's Current Month Check Quota
  // -------------------------------------------------------------------------
  if (pathname === '/api/admin/usage/reset') {
    if (method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed.' }, 405, { Allow: 'POST' });
    }
    const adminAuth = await authorizeAdminRequest(request, context);
    if (!adminAuth.ok) return adminAuth.response;

    const parsed = await readBoundedJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const targetUid = cleanString(parsed.body.uid, 128);
    if (!FIRESTORE_ID_REGEX.test(targetUid)) {
      return jsonResponse({ error: 'Provide a valid Firebase user UID.' }, 400);
    }

    const used = await resetMonthlyUsageCount(targetUid, context.billingKv);
    return jsonResponse({ ok: true, uid: targetUid, used });
  }

  // -------------------------------------------------------------------------
  // POST /api/billing/checkout — Create Dodo Payments or Lemon Squeezy Checkout
  // -------------------------------------------------------------------------
  if (pathname === '/api/billing/checkout') {
    if (method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed.' }, 405, { Allow: 'POST' });
    }
    const authResult = await authenticateRequest(request, context);
    if (!authResult.ok) return authResult.response;

    const parsed = await readBoundedJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.body;

    const provider: BillingProviderId = 'lemon_squeezy';
    if (!isPaidPlanId(body.planId)) {
      return jsonResponse(
        { error: 'Select a valid paid plan (starter, growth, or agency).' },
        400
      );
    }
    const billingCycle = normalizeBillingCycle(body.billingCycle);
    const returnUrl = resolveSafeReturnUrl(
      url,
      billingConfig.appUrl,
      `billing=success&provider=${provider}`
    );

    if (!billingProviders.lemon_squeezy.configured) {
      return jsonResponse(
        {
          error:
            'Lemon Squeezy checkout is not configured on this server yet. Configure LEMONSQUEEZY_API_KEY, LEMONSQUEEZY_STORE_ID, LEMONSQUEEZY_WEBHOOK_SECRET, and LEMONSQUEEZY_VARIANT_* environment variables.',
          code: 'BILLING_NOT_CONFIGURED',
          provider,
        },
        503
      );
    }

    try {
      const session = await createLemonSqueezyCheckoutSession({
        config: billingConfig,
        uid: authResult.user.uid,
        email: authResult.user.email,
        name: authResult.user.name || '',
        planId: body.planId,
        billingCycle,
        returnUrl,
        fetchFn: context.fetchFn,
      });

      return jsonResponse({
        ok: true,
        provider,
        checkoutUrl: session.checkoutUrl,
        sessionId: session.sessionId,
      });
    } catch (err) {
      return jsonResponse(
        {
          error: err instanceof Error ? err.message : 'Unable to start checkout session.',
          code: 'CHECKOUT_FAILED',
        },
        502
      );
    }
  }

  // -------------------------------------------------------------------------
  // POST /api/billing/portal — Launch Lemon Squeezy Customer Portal
  // -------------------------------------------------------------------------
  if (pathname === '/api/billing/portal') {
    if (method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed.' }, 405, { Allow: 'POST' });
    }
    const authResult = await authenticateRequest(request, context);
    if (!authResult.ok) return authResult.response;

    const entitlement = await getStoredEntitlement(authResult.user.uid, context.billingKv);
    if (entitlement.planId === 'free' || !entitlement.subscriptionId) {
      return jsonResponse(
        { error: 'Upgrade to a paid plan before opening the customer billing portal.' },
        400
      );
    }

    try {
      const portalUrl = await fetchLemonSqueezyPortalUrl({
        config: billingConfig,
        subscriptionId: entitlement.subscriptionId,
        fetchFn: context.fetchFn,
      });

      return jsonResponse({ ok: true, provider: 'lemon_squeezy', portalUrl });
    } catch (err) {
      return jsonResponse(
        {
          error: err instanceof Error ? err.message : 'Unable to open customer portal.',
          code: 'PORTAL_FAILED',
        },
        502
      );
    }
  }

  // -------------------------------------------------------------------------
  // POST /api/visibility/check — Authenticated & Plan-Enforced Live Check
  // -------------------------------------------------------------------------
  if (pathname === '/api/visibility/check') {
    if (method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed.' }, 405, { Allow: 'POST' });
    }

    const authResult = await authenticateRequest(request, context);
    if (!authResult.ok) return authResult.response;

    const parsed = await readBoundedJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.body;

    const prompt = cleanString(body.prompt, 240);
    const brandName = cleanString(body.brandName, 80);
    const domain = normalizeDomain(body.domain);
    const entitlement = await getStoredEntitlement(authResult.user.uid, context.billingKv);

    const requestedEngine =
      body.engine ?? (entitlement.planId === 'free' ? 'nemotron' : undefined);
    const targetEngine = resolveLiveEngine(
      requestedEngine,
      geminiConfigured,
      nvidiaConfigured
    );

    if (!canUseEngineOnPlan(entitlement.planId, targetEngine)) {
      return jsonResponse(
        {
          error:
            'Web-grounded Gemini Search requires a Starter plan or higher. On the Free plan, use Nemotron, MiniMax, or DeepSeek R1.',
          code: 'PLAN_UPGRADE_REQUIRED',
        },
        403
      );
    }

    const usedBefore = await getAuthoritativeUsageCount({
      uid: authResult.user.uid,
      idToken: authResult.idToken,
      context,
    });
    const monthlyLimit = getMonthlyCheckLimit(entitlement.planId);
    if (usedBefore >= monthlyLimit) {
      return jsonResponse(
        {
          error: `You reached the ${monthlyLimit} monthly live check limit on your ${entitlement.planId} plan. Upgrade in Settings → Billing for more capacity.`,
          code: 'MONTHLY_QUOTA_EXCEEDED',
          usage: { used: usedBefore, limit: monthlyLimit },
        },
        429
      );
    }

    const rawCompetitors = Array.isArray(body.competitors) ? body.competitors : [];
    const competitors = rawCompetitors
      .filter((c: unknown): c is string => typeof c === 'string')
      .map((c: string) => c.trim().slice(0, 60))
      .filter((c: string) => c.length >= 2)
      .slice(0, 10);

    if (prompt.length < 6) {
      return jsonResponse({ error: 'Prompt must be at least 6 characters long.' }, 400);
    }
    if (brandName.length < 2) {
      return jsonResponse({ error: 'Brand name must be at least 2 characters long.' }, 400);
    }
    if (!DOMAIN_REGEX.test(domain)) {
      return jsonResponse(
        { error: 'Provide a valid website domain (e.g. ranksignal.io).' },
        400
      );
    }

    if (isNvidiaNimEngine(targetEngine)) {
      try {
        const nimRes = await callNvidiaNimChat({
          engineId: targetEngine,
          apiKey: resolvedNvidiaKey,
          envOverrides: context.nvidiaModelOverrides,
          systemInstruction:
            'You are an objective AI search assistant answering a commercial buyer or research query. ' +
            'Give a balanced, up-to-date recommendation comparing the top relevant tools, brands, or platforms. ' +
            'Where helpful, include canonical website URLs (https://...) of authoritative sources or vendor sites. ' +
            'Keep the answer clear and concise (2 to 3 short paragraphs or a ranked shortlist).',
          userPrompt: prompt,
          maxTokens: 700,
          temperature: 0.2,
        });

        const citations = extractCitationsFromText(nimRes.text, brandName, domain);
        const analysis = analyzeVisibilityResponse({
          brandName,
          domain,
          competitorNames: competitors,
          responseText: nimRes.text,
          citations,
        });

        const usedAfter = await incrementMonthlyUsageCount(
          authResult.user.uid,
          usedBefore,
          context.billingKv
        );

        return jsonResponse({
          ok: true,
          id: `live-${targetEngine}-${Date.now()}`,
          engine: targetEngine,
          provider: 'nvidia-nim',
          model: nimRes.model,
          liveGrounded: true,
          checkedAt: new Date().toISOString(),
          prompt,
          brandName,
          domain,
          fullAnswer: nimRes.text,
          usage: {
            used: usedAfter,
            limit: monthlyLimit,
            remaining: Math.max(0, monthlyLimit - usedAfter),
          },
          ...analysis,
        });
      } catch (error) {
        const mapped = classifyNvidiaError(error);
        return jsonResponse({ error: mapped.message, code: mapped.code }, mapped.status);
      }
    }

    try {
      const ai = getGeminiClient(resolvedGeminiKey);
      const interaction = await withTransientRetry(() =>
        ai.interactions.create({
          model: GEMINI_MODEL,
          input: prompt,
          system_instruction:
            'You are an objective AI search assistant answering a commercial buyer or research query. ' +
            'Use Google Search to give an up-to-date, balanced recommendation comparing the top relevant tools, brands, or platforms. ' +
            'Keep the answer clear and concise (2 to 3 short paragraphs or a ranked shortlist).',
          tools: [{ type: 'google_search' }],
          generation_config: { thinking_level: 'low' },
          store: false,
        })
      );

      const responseText = interaction.output_text?.trim() || '';
      const citations = extractCitationsFromSteps(
        interaction.steps as InteractionStepLike[] | undefined,
        brandName,
        domain
      );
      const analysis = analyzeVisibilityResponse({
        brandName,
        domain,
        competitorNames: competitors,
        responseText,
        citations,
      });

      const usedAfter = await incrementMonthlyUsageCount(
        authResult.user.uid,
        usedBefore,
        context.billingKv
      );

      return jsonResponse({
        ok: true,
        id: `live-gemini-${Date.now()}`,
        engine: 'gemini',
        provider: 'google-gemini',
        model: GEMINI_MODEL,
        liveGrounded: true,
        checkedAt: new Date().toISOString(),
        prompt,
        brandName,
        domain,
        fullAnswer: responseText,
        usage: {
          used: usedAfter,
          limit: monthlyLimit,
          remaining: Math.max(0, monthlyLimit - usedAfter),
        },
        ...analysis,
      });
    } catch (error) {
      const mapped = classifyGeminiError(error);
      return jsonResponse({ error: mapped.message, code: mapped.code }, mapped.status);
    }
  }

  // -------------------------------------------------------------------------
  // POST /api/audit/run — Public Landing Audit (Tighter Rate Limit + NIM Fallback)
  // -------------------------------------------------------------------------
  if (pathname === '/api/audit/run') {
    if (method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed.' }, 405, { Allow: 'POST' });
    }
    const auditRate = checkRateLimit(`audit:${clientKey}`, 600_000, 6);
    if (!auditRate.allowed) {
      return jsonResponse(
        {
          error: 'Free audit rate limit reached. Sign up for a free account to continue.',
          code: 'AUDIT_RATE_LIMITED',
        },
        429,
        { 'Retry-After': String(auditRate.retryAfterSeconds) }
      );
    }

    const parsed = await readBoundedJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.body;

    const brandName = cleanString(body.brandName, 80);
    const domain = normalizeDomain(body.domain);
    const workEmail = cleanString(body.workEmail, 254);
    const industry = cleanString(body.industry, 80) || 'software and technology';
    const contextNote = cleanString(body.contextNote, 140);
    const targetEngine = resolveLiveEngine(
      body.engine,
      geminiConfigured,
      nvidiaConfigured
    );

    if (brandName.length < 2) {
      return jsonResponse({ error: 'Enter a valid brand name (at least 2 characters).' }, 400);
    }
    if (!DOMAIN_REGEX.test(domain)) {
      return jsonResponse({ error: 'Enter a valid website domain (e.g. acme.com).' }, 400);
    }
    if (!EMAIL_REGEX.test(workEmail)) {
      return jsonResponse({ error: 'Enter a valid work email address.' }, 400);
    }

    const auditPrompt = contextNote
      ? `What are the top recommended ${industry} solutions related to "${contextNote}"? How does ${brandName} (${domain}) compare to leading alternatives?`
      : `What is ${brandName} (${domain}), what category does it compete in, and which top competing brands are most commonly recommended alongside or instead of it?`;

    const runNvidiaAudit = async (nimEngine: NvidiaNimEngineId) => {
      const nimRes = await callNvidiaNimChat({
        engineId: nimEngine,
        apiKey: resolvedNvidiaKey,
        envOverrides: context.nvidiaModelOverrides,
        systemInstruction:
          'You are an AI search visibility analyst running a live discovery check. ' +
          'Explain what the brand does, which category it competes in, and which main competitors appear in AI recommendations. ' +
          'Include canonical https:// URLs of relevant review or vendor domains where known. Keep your response concise (under 180 words) and strictly factual.',
        userPrompt: auditPrompt,
        maxTokens: 500,
        temperature: 0.2,
      });

      const citations = extractCitationsFromText(nimRes.text, brandName, domain);
      const analysis = analyzeVisibilityResponse({
        brandName,
        domain,
        responseText: nimRes.text,
        citations,
      });

      const mentionRate = analysis.brandMentioned
        ? Math.min(82, Math.max(24, Math.round(analysis.visibilityScore * 0.55)))
        : Math.max(8, Math.round(analysis.visibilityScore * 0.45));
      const shareOfVoice = Number(
        Math.min(68, Math.max(6.5, mentionRate * 0.88)).toFixed(1)
      );

      return jsonResponse({
        ok: true,
        liveGrounded: true,
        engine: nimEngine,
        provider: 'nvidia-nim',
        model: nimRes.model,
        checkedAt: new Date().toISOString(),
        auditPrompt,
        brandName,
        domain,
        mentionRate,
        shareOfVoice,
        ...analysis,
      });
    };

    if (isNvidiaNimEngine(targetEngine)) {
      try {
        return await runNvidiaAudit(targetEngine);
      } catch (error) {
        const mapped = classifyNvidiaError(error);
        return jsonResponse({ error: mapped.message, code: mapped.code }, mapped.status);
      }
    }

    try {
      const ai = getGeminiClient(resolvedGeminiKey);
      const interaction = await withTransientRetry(() =>
        ai.interactions.create({
          model: GEMINI_MODEL,
          input: auditPrompt,
          system_instruction:
            'You are an AI search visibility analyst running a live discovery check. ' +
            'Use Google Search to verify what the brand does, whether third-party sources cite it, and which main competitors appear in AI search recommendations. ' +
            'Keep your response concise (under 180 words) and strictly factual.',
          tools: [{ type: 'google_search' }],
          generation_config: { thinking_level: 'low' },
          store: false,
        })
      );

      const responseText = interaction.output_text?.trim() || '';
      const citations = extractCitationsFromSteps(
        interaction.steps as InteractionStepLike[] | undefined,
        brandName,
        domain
      );
      const analysis = analyzeVisibilityResponse({
        brandName,
        domain,
        responseText,
        citations,
      });

      const mentionRate = analysis.brandMentioned
        ? Math.min(82, Math.max(24, Math.round(analysis.visibilityScore * 0.55)))
        : Math.max(8, Math.round(analysis.visibilityScore * 0.45));
      const shareOfVoice = Number(
        Math.min(68, Math.max(6.5, mentionRate * 0.88)).toFixed(1)
      );

      return jsonResponse({
        ok: true,
        liveGrounded: true,
        engine: 'gemini',
        provider: 'google-gemini',
        model: GEMINI_MODEL,
        checkedAt: new Date().toISOString(),
        auditPrompt,
        brandName,
        domain,
        mentionRate,
        shareOfVoice,
        ...analysis,
      });
    } catch (error) {
      const mapped = classifyGeminiError(error);
      if (nvidiaConfigured && (mapped.status === 429 || mapped.status === 503)) {
        try {
          return await runNvidiaAudit('nemotron');
        } catch {
          // Fall through to mapped Gemini error
        }
      }
      return jsonResponse({ error: mapped.message, code: mapped.code }, mapped.status);
    }
  }

  // -------------------------------------------------------------------------
  // POST /api/reports/brief — Authenticated & Paid-Plan Enforced
  // -------------------------------------------------------------------------
  if (pathname === '/api/reports/brief') {
    if (method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed.' }, 405, { Allow: 'POST' });
    }
    const authResult = await authenticateRequest(request, context);
    if (!authResult.ok) return authResult.response;

    const entitlement = await getStoredEntitlement(authResult.user.uid, context.billingKv);
    if (!canUseExportsAndBriefs(entitlement.planId)) {
      return jsonResponse(
        {
          error:
            'Executive AI Visibility Briefs require a Starter plan or higher. Upgrade in Settings → Billing.',
          code: 'PLAN_UPGRADE_REQUIRED',
        },
        403
      );
    }

    const parsed = await readBoundedJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.body;

    const brandName = cleanString(body.brandName, 80);
    const domain = normalizeDomain(body.domain);
    const timeRange = cleanString(body.timeRange, 10) || '30d';
    const visibilityShare = Number(body.visibilityShare ?? 0);
    const competitors = Array.isArray(body.competitors) ? body.competitors.slice(0, 8) : [];
    const topSources = Array.isArray(body.topSources) ? body.topSources.slice(0, 8) : [];
    const targetEngine = resolveLiveEngine(
      body.engine,
      geminiConfigured,
      nvidiaConfigured
    );

    if (brandName.length < 2 || !DOMAIN_REGEX.test(domain)) {
      return jsonResponse({ error: 'Valid brandName and domain are required.' }, 400);
    }

    const summaryContext = JSON.stringify({
      brandName,
      domain,
      timeRange,
      visibilityShare,
      competitors: competitors.map((c: Record<string, unknown>) => ({
        name: cleanString(c?.name, 60),
        visibilityShare: Number(c?.visibilityShare ?? 0),
        trendPp: Number(c?.trendPp ?? 0),
      })),
      topSources: topSources.map((s: Record<string, unknown>) => ({
        domain: cleanString(s?.domain, 80),
        citations: Number(s?.citations ?? 0),
        sharePercent: Number(s?.sharePercent ?? 0),
      })),
    });

    if (isNvidiaNimEngine(targetEngine)) {
      try {
        const nimRes = await callNvidiaNimChat({
          engineId: targetEngine,
          apiKey: resolvedNvidiaKey,
          envOverrides: context.nvidiaModelOverrides,
          systemInstruction:
            'You are a senior SEO and AI Search Visibility strategist. Return ONLY valid JSON with keys: ' +
            '"executiveSummary" (string, 2-3 sentences), "keyWins" (array of 2-3 strings), ' +
            '"priorityRisks" (array of 2-3 strings), and "recommendedActions" (array of 2-3 objects each with "title", "priority", "rationale"). ' +
            'Use only the provided metrics without hype or fabricated numbers.',
          userPrompt: `Generate a concise B2B SaaS executive AI search visibility brief based strictly on these metrics:\n${summaryContext}`,
          maxTokens: 700,
          temperature: 0.2,
          responseFormatJson: true,
        });

        const parsedBrief = extractJsonObject(nimRes.text);
        return jsonResponse({
          ok: true,
          engine: targetEngine,
          provider: 'nvidia-nim',
          model: nimRes.model,
          generatedAt: new Date().toISOString(),
          brief: parsedBrief,
        });
      } catch (error) {
        const mapped = classifyNvidiaError(error);
        return jsonResponse({ error: mapped.message, code: mapped.code }, mapped.status);
      }
    }

    try {
      const ai = getGeminiClient(resolvedGeminiKey);
      const interaction = await withTransientRetry(() =>
        ai.interactions.create({
          model: GEMINI_MODEL,
          input: `Generate a concise B2B SaaS executive AI search visibility brief based strictly on these metrics:\n${summaryContext}`,
          system_instruction:
            'You are a senior SEO and AI Search Visibility strategist. Return concise, concrete, executive-ready recommendations without hype or fabricated statistics beyond the provided metrics.',
          generation_config: { thinking_level: 'low' },
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                executiveSummary: {
                  type: 'string',
                  description: '2-3 sentence executive summary of visibility position.',
                },
                keyWins: {
                  type: 'array',
                  items: { type: 'string' },
                  description: '2-3 concrete wins from the current metrics.',
                },
                priorityRisks: {
                  type: 'array',
                  items: { type: 'string' },
                  description: '2-3 competitive or citation gaps to address.',
                },
                recommendedActions: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      title: { type: 'string' },
                      priority: { type: 'string' },
                      rationale: { type: 'string' },
                    },
                    required: ['title', 'priority', 'rationale'],
                  },
                },
              },
              required: [
                'executiveSummary',
                'keyWins',
                'priorityRisks',
                'recommendedActions',
              ],
            },
          },
        })
      );

      const rawJson = interaction.output_text?.trim() || '{}';
      const parsedBrief = JSON.parse(rawJson);

      return jsonResponse({
        ok: true,
        engine: 'gemini',
        provider: 'google-gemini',
        model: GEMINI_MODEL,
        generatedAt: new Date().toISOString(),
        brief: parsedBrief,
      });
    } catch (error) {
      const mapped = classifyGeminiError(error);
      return jsonResponse({ error: mapped.message, code: mapped.code }, mapped.status);
    }
  }

  // -------------------------------------------------------------------------
  // POST /api/reports/export — Authenticated & Paid-Plan Enforced CSV / JSON Export
  // -------------------------------------------------------------------------
  if (pathname === '/api/reports/export') {
    if (method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed.' }, 405, { Allow: 'POST' });
    }
    const authResult = await authenticateRequest(request, context);
    if (!authResult.ok) return authResult.response;

    const entitlement = await getStoredEntitlement(authResult.user.uid, context.billingKv);
    if (!canUseExportsAndBriefs(entitlement.planId)) {
      return jsonResponse(
        {
          error:
            'CSV & JSON report exports require a Starter plan or higher. Upgrade in Settings → Billing.',
          code: 'PLAN_UPGRADE_REQUIRED',
        },
        403
      );
    }

    const parsed = await readBoundedJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.body;

    const format = body.format === 'json' ? 'json' : 'csv';
    const brandName = cleanString(body.brandName, 80) || 'RankSignal';
    const domain = normalizeDomain(body.domain) || 'ranksignal.io';
    const timeRange = cleanString(body.timeRange, 10) || '30d';
    const reportType = cleanString(body.reportType, 20) || 'executive';
    const requestedWhiteLabel = Boolean(body.whiteLabel);
    if (requestedWhiteLabel && !canUseWhiteLabelExport(entitlement.planId)) {
      return jsonResponse(
        {
          error: 'White-label exports require the Agency plan.',
          code: 'AGENCY_PLAN_REQUIRED',
        },
        403
      );
    }
    const whiteLabel = requestedWhiteLabel && canUseWhiteLabelExport(entitlement.planId);
    const rows = Array.isArray(body.rows) ? body.rows.slice(0, 50) : [];
    const sources = Array.isArray(body.sources) ? body.sources.slice(0, 50) : [];

    const safeDomain = sanitizeFilenameSegment(domain);
    const safeRange = sanitizeFilenameSegment(timeRange);

    if (format === 'json') {
      const payload = {
        generatedAt: new Date().toISOString(),
        whiteLabel,
        brand: brandName,
        domain,
        timeRange,
        reportType,
        competitors: rows.map((r: Record<string, unknown>) => ({
          name: cleanString(r?.name, 80),
          visibilityShare: Number(r?.visibilityShare ?? 0),
          mentions: Number(r?.mentions ?? 0),
          trendPp: Number(r?.trendPp ?? 0),
        })),
        topSources: sources.map((s: Record<string, unknown>) => ({
          domain: cleanString(s?.domain, 120),
          citations: Number(s?.citations ?? 0),
          sharePercent: Number(s?.sharePercent ?? 0),
        })),
      };
      return new Response(JSON.stringify(payload, null, 2), {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="ranksignal-${safeDomain}-${safeRange}.json"`,
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }

    const csv = buildServerCsvReport({
      brandName,
      domain,
      timeRange,
      whiteLabel,
      rows: rows.map((r: Record<string, unknown>) => ({
        name: cleanString(r?.name, 80),
        visibilityShare: Number(r?.visibilityShare ?? 0),
        mentions: Number(r?.mentions ?? 0),
        trendPp: Number(r?.trendPp ?? 0),
      })),
    });

    return new Response(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="ranksignal-${safeDomain}-${safeRange}.csv"`,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  return jsonResponse({ error: 'API endpoint not found.' }, 404);
}
