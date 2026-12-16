import {
  canUseEngineOnPlan,
  canUseExportsAndBriefs,
  canUseWhiteLabelExport,
  createDodoCheckoutSession,
  createDodoPortalSession,
  createLemonSqueezyCheckoutSession,
  fetchLemonSqueezyPortalUrl,
  getBillingProvidersStatus,
  getMonthlyCheckLimit,
  getMonthlyUsageCount,
  getMonthStartIso,
  getStoredEntitlement,
  incrementMonthlyUsageCount,
  isPaidPlanId,
  normalizeBillingCycle,
  parseDodoWebhookEvent,
  parseLemonSqueezyWebhookEvent,
  resolveBillingConfig,
  saveStoredEntitlement,
  verifyDodoWebhookSignature,
  verifyLemonSqueezyWebhookSignature,
  type BillingEnvConfig,
  type BillingProviderId,
  type KvLike,
} from './billing.ts';
import {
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

const DOMAIN_REGEX = /^[a-z0-9][a-z0-9.-]{1,118}[a-z0-9]$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_JSON_BODY_BYTES = 64 * 1024; // 64 KiB

export interface ApiHandlerContext {
  geminiApiKey?: string;
  nvidiaApiKey?: string;
  nvidiaModelOverrides?: Record<string, string | undefined>;
  firebaseProjectId?: string;
  firebaseDatabaseId?: string;
  billingKv?: KvLike;
  billingConfig?: Partial<BillingEnvConfig>;
  clientIp?: string;
  runtime?: 'cloudflare-workers' | 'node-express';
  /** Optional dependency overrides for deterministic unit tests */
  verifyToken?: (token: string) => Promise<VerifiedFirebaseUser>;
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

async function getAuthoritativeUsageCount(params: {
  uid: string;
  idToken: string;
  context: ApiHandlerContext;
}): Promise<number> {
  const kvUsed = await getMonthlyUsageCount(params.uid, params.context.billingKv);
  const firestoreCounter = params.context.countMonthlyRuns
    ? await params.context.countMonthlyRuns({
        idToken: params.idToken,
        uid: params.uid,
        monthStartIso: getMonthStartIso(),
      })
    : await countUserMonthlyRunsViaFirestoreRest({
        idToken: params.idToken,
        uid: params.uid,
        monthStartIso: getMonthStartIso(),
        projectId: params.context.firebaseProjectId,
        databaseId: params.context.firebaseDatabaseId,
        fetchFn: params.context.fetchFn,
      });

  return Math.max(kvUsed, firestoreCounter ?? 0);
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

  // -------------------------------------------------------------------------
  // POST /api/webhooks/dodo — Dodo Payments Standard Webhooks (Raw Body Verified)
  // -------------------------------------------------------------------------
  if (pathname === '/api/webhooks/dodo') {
    if (method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed.' }, 405, { Allow: 'POST' });
    }
    if (!billingConfig.dodoWebhookKey) {
      return jsonResponse(
        { error: 'Dodo webhook secret is not configured.', code: 'WEBHOOK_NOT_CONFIGURED' },
        503
      );
    }
    const rawRes = await readBoundedTextBody(request);
    if (!rawRes.ok) return rawRes.response;

    const webhookId = request.headers.get('webhook-id') || '';
    const webhookTimestamp = request.headers.get('webhook-timestamp') || '';
    const webhookSignature = request.headers.get('webhook-signature') || '';

    const validSig = await verifyDodoWebhookSignature({
      rawBody: rawRes.rawText,
      webhookId,
      webhookTimestamp,
      webhookSignature,
      secret: billingConfig.dodoWebhookKey,
    });
    if (!validSig) {
      return jsonResponse({ error: 'Invalid Dodo webhook signature.', code: 'INVALID_SIGNATURE' }, 401);
    }

    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(rawRes.rawText) as Record<string, unknown>;
    } catch {
      return jsonResponse({ error: 'Invalid JSON webhook body.' }, 400);
    }

    const entitlement = parseDodoWebhookEvent(payload, billingConfig);
    if (entitlement) {
      await saveStoredEntitlement(entitlement, context.billingKv);
    }

    return jsonResponse({ received: true, updated: Boolean(entitlement) });
  }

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

    const entitlement = await getStoredEntitlement(authResult.user.uid, context.billingKv);
    const used = await getAuthoritativeUsageCount({
      uid: authResult.user.uid,
      idToken: authResult.idToken,
      context,
    });
    const limit = getMonthlyCheckLimit(entitlement.planId);

    return jsonResponse({
      ok: true,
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

    const provider: BillingProviderId =
      body.provider === 'lemon_squeezy' ? 'lemon_squeezy' : 'dodo';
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

    if (!billingProviders[provider].configured) {
      const hint =
        provider === 'dodo'
          ? 'Configure DODO_PAYMENTS_API_KEY, DODO_PAYMENTS_WEBHOOK_KEY, and DODO_PRODUCT_* environment variables.'
          : 'Configure LEMONSQUEEZY_API_KEY, LEMONSQUEEZY_STORE_ID, LEMONSQUEEZY_WEBHOOK_SECRET, and LEMONSQUEEZY_VARIANT_* environment variables.';
      return jsonResponse(
        {
          error: `${
            provider === 'dodo' ? 'Dodo Payments' : 'Lemon Squeezy'
          } checkout is not configured on this server yet. ${hint}`,
          code: 'BILLING_NOT_CONFIGURED',
          provider,
        },
        503
      );
    }

    try {
      const session =
        provider === 'dodo'
          ? await createDodoCheckoutSession({
              config: billingConfig,
              uid: authResult.user.uid,
              email: authResult.user.email,
              name: authResult.user.name || '',
              planId: body.planId,
              billingCycle,
              returnUrl,
              fetchFn: context.fetchFn,
            })
          : await createLemonSqueezyCheckoutSession({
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
  // POST /api/billing/portal — Launch Dodo or Lemon Squeezy Customer Portal
  // -------------------------------------------------------------------------
  if (pathname === '/api/billing/portal') {
    if (method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed.' }, 405, { Allow: 'POST' });
    }
    const authResult = await authenticateRequest(request, context);
    if (!authResult.ok) return authResult.response;

    const entitlement = await getStoredEntitlement(authResult.user.uid, context.billingKv);
    if (entitlement.planId === 'free' || !entitlement.provider) {
      return jsonResponse(
        { error: 'Upgrade to a paid plan before opening the customer billing portal.' },
        400
      );
    }

    try {
      const portalUrl =
        entitlement.provider === 'dodo'
          ? await createDodoPortalSession({
              config: billingConfig,
              customerId: entitlement.customerId || '',
              returnUrl: resolveSafeReturnUrl(url, billingConfig.appUrl, 'billing=portal'),
              fetchFn: context.fetchFn,
            })
          : await fetchLemonSqueezyPortalUrl({
              config: billingConfig,
              subscriptionId: entitlement.subscriptionId || '',
              fetchFn: context.fetchFn,
            });

      return jsonResponse({ ok: true, provider: entitlement.provider, portalUrl });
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
            'Web-grounded Gemini Search requires a Starter plan or higher. On the Free plan, use NVIDIA Nemotron, MiniMax, or DeepSeek R1.',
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
