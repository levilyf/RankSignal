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
  clientIp?: string;
  runtime?: 'cloudflare-workers' | 'node-express';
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

async function readBoundedJsonBody(
  request: Request
): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; response: Response }> {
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
  // POST /api/visibility/check — Live Gemini or NVIDIA NIM (Nemotron / MiniMax / DeepSeek)
  // -------------------------------------------------------------------------
  if (pathname === '/api/visibility/check') {
    if (method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed.' }, 405, { Allow: 'POST' });
    }
    const parsed = await readBoundedJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.body;

    const prompt = cleanString(body.prompt, 240);
    const brandName = cleanString(body.brandName, 80);
    const domain = normalizeDomain(body.domain);
    const targetEngine = resolveLiveEngine(
      body.engine,
      geminiConfigured,
      nvidiaConfigured
    );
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
        ...analysis,
      });
    } catch (error) {
      const mapped = classifyGeminiError(error);
      return jsonResponse({ error: mapped.message, code: mapped.code }, mapped.status);
    }
  }

  // -------------------------------------------------------------------------
  // POST /api/audit/run — Live Free AI Visibility Audit (Gemini or NVIDIA NIM)
  // -------------------------------------------------------------------------
  if (pathname === '/api/audit/run') {
    if (method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed.' }, 405, { Allow: 'POST' });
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

    if (isNvidiaNimEngine(targetEngine)) {
      try {
        const nimRes = await callNvidiaNimChat({
          engineId: targetEngine,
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
          engine: targetEngine,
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
      return jsonResponse({ error: mapped.message, code: mapped.code }, mapped.status);
    }
  }

  // -------------------------------------------------------------------------
  // POST /api/reports/brief — Structured AI Executive Visibility Brief
  // -------------------------------------------------------------------------
  if (pathname === '/api/reports/brief') {
    if (method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed.' }, 405, { Allow: 'POST' });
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
  // POST /api/reports/export — Safe Server-Side CSV / JSON Export
  // -------------------------------------------------------------------------
  if (pathname === '/api/reports/export') {
    if (method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed.' }, 405, { Allow: 'POST' });
    }
    const parsed = await readBoundedJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.body;

    const format = body.format === 'json' ? 'json' : 'csv';
    const brandName = cleanString(body.brandName, 80) || 'RankSignal';
    const domain = normalizeDomain(body.domain) || 'ranksignal.io';
    const timeRange = cleanString(body.timeRange, 10) || '30d';
    const reportType = cleanString(body.reportType, 20) || 'executive';
    const whiteLabel = Boolean(body.whiteLabel);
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
