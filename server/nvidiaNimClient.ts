import {
  validateSafeHttpUrl,
  type GroundedCitation,
} from './visibilityAnalyzer.ts';

export const NVIDIA_NIM_CHAT_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';

export type NvidiaNimEngineId = 'nemotron' | 'minimax' | 'deepseek';

export interface NvidiaNimEngineSpec {
  id: NvidiaNimEngineId;
  label: string;
  defaultModel: string;
  fallbackModels: string[];
  envOverrideKey: 'NVIDIA_NEMOTRON_MODEL' | 'NVIDIA_MINIMAX_MODEL' | 'NVIDIA_DEEPSEEK_MODEL';
}

export const NVIDIA_NIM_ENGINES: Record<NvidiaNimEngineId, NvidiaNimEngineSpec> = {
  nemotron: {
    id: 'nemotron',
    label: 'Nemotron',
    defaultModel: 'nvidia/llama-3.1-nemotron-70b-instruct',
    fallbackModels: ['nvidia/llama-3.3-nemotron-super-49b-v1.5', 'meta/llama-3.1-70b-instruct'],
    envOverrideKey: 'NVIDIA_NEMOTRON_MODEL',
  },
  minimax: {
    id: 'minimax',
    label: 'MiniMax',
    defaultModel: 'minimaxai/minimax-m3.1-flash',
    fallbackModels: ['minimaxai/minimax-m2.5'],
    envOverrideKey: 'NVIDIA_MINIMAX_MODEL',
  },
  deepseek: {
    id: 'deepseek',
    label: 'DeepSeek R1',
    defaultModel: 'deepseek-ai/deepseek-r1',
    fallbackModels: ['deepseek-ai/deepseek-r1-0528'],
    envOverrideKey: 'NVIDIA_DEEPSEEK_MODEL',
  },
};

const SAFE_MODEL_ID_REGEX = /^[a-zA-Z0-9._-]{2,60}\/[a-zA-Z0-9._-]{2,80}$/;

export function isNvidiaNimEngine(value: unknown): value is NvidiaNimEngineId {
  return value === 'nemotron' || value === 'minimax' || value === 'deepseek';
}

export function resolveNvidiaModel(
  engineId: NvidiaNimEngineId,
  envOverrides?: Record<string, string | undefined>
): string {
  const spec = NVIDIA_NIM_ENGINES[engineId];
  const procEnv =
    typeof process !== 'undefined' && process?.env ? process.env : undefined;
  const candidate = (
    envOverrides?.[spec.envOverrideKey] ?? procEnv?.[spec.envOverrideKey]
  )?.trim();

  if (candidate && SAFE_MODEL_ID_REGEX.test(candidate)) {
    return candidate;
  }
  return spec.defaultModel;
}

export function resolveNvidiaApiKey(explicitKey?: string): string {
  const procEnv =
    typeof process !== 'undefined' && process?.env ? process.env : undefined;
  return (
    explicitKey ??
    procEnv?.NVIDIA_API_KEY ??
    procEnv?.NVIDIA_NIM_API_KEY ??
    ''
  ).trim();
}

export function stripThinkingBlocks(raw: string): string {
  return raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

export function extractCitationsFromText(
  text: string,
  brandName: string,
  domain: string
): GroundedCitation[] {
  const seen = new Set<string>();
  const citations: GroundedCitation[] = [];
  const brandLower = brandName.trim().toLowerCase();
  const domainLower = domain.trim().toLowerCase().replace(/^www\./, '');

  const urlRegex = /https?:\/\/[^\s)>"'\]`]+/gi;
  const matches = text.match(urlRegex) ?? [];

  for (const rawMatch of matches) {
    const cleaned = rawMatch.replace(/[.,;:!?]+$/, '');
    const safe = validateSafeHttpUrl(cleaned);
    if (!safe || seen.has(safe.url)) continue;
    seen.add(safe.url);

    const haystack = `${safe.domain} ${safe.url}`.toLowerCase();
    const mentionsBrand =
      (brandLower.length >= 2 && haystack.includes(brandLower)) ||
      (domainLower.length >= 3 && haystack.includes(domainLower));

    citations.push({
      title: safe.domain,
      domain: safe.domain,
      url: safe.url,
      mentionsBrand,
    });
  }

  return citations.slice(0, 12);
}

export interface NvidiaNimErrorInfo {
  status: number;
  code: string;
  message: string;
}

export function classifyNvidiaError(error: unknown): NvidiaNimErrorInfo {
  if (error && typeof error === 'object') {
    const errObj = error as {
      statusCode?: number;
      status?: number;
      code?: string;
      message?: string;
    };

    if (errObj.code === 'MISSING_NVIDIA_KEY') {
      return {
        status: 503,
        code: 'MISSING_NVIDIA_KEY',
        message:
          'This AI engine is not configured on the server right now.',
      };
    }

    const status = Number(errObj.statusCode ?? errObj.status ?? 0);
    if (status === 401 || status === 403) {
      return {
        status: 502,
        code: 'API_KEY_INVALID',
        message:
          'The configured AI engine credentials were rejected. Please try again later.',
      };
    }

    if (status === 404) {
      return {
        status: 400,
        code: 'MODEL_NOT_FOUND',
        message:
          'The selected AI model is unavailable on this account.',
      };
    }

    if (status === 429) {
      return {
        status: 429,
        code: 'RATE_LIMITED',
        message:
          'AI engine rate limit reached. Wait a moment and try again.',
      };
    }
  }

  return {
    status: 502,
    code: 'UPSTREAM_ERROR',
    message: 'This AI engine is temporarily unavailable. Please try again shortly.',
  };
}

export async function callNvidiaNimChat(options: {
  engineId: NvidiaNimEngineId;
  apiKey?: string;
  envOverrides?: Record<string, string | undefined>;
  systemInstruction: string;
  userPrompt: string;
  maxTokens?: number;
  temperature?: number;
  responseFormatJson?: boolean;
}): Promise<{ text: string; model: string }> {
  const apiKey = resolveNvidiaApiKey(options.apiKey);
  if (!apiKey) {
    const err = new Error('Missing NVIDIA_API_KEY') as Error & {
      statusCode?: number;
      code?: string;
    };
    err.statusCode = 503;
    err.code = 'MISSING_NVIDIA_KEY';
    throw err;
  }

  const primaryModel = resolveNvidiaModel(options.engineId, options.envOverrides);
  const spec = NVIDIA_NIM_ENGINES[options.engineId];
  const candidateModels =
    primaryModel === spec.defaultModel
      ? [primaryModel, ...spec.fallbackModels]
      : [primaryModel];

  let lastError: unknown;

  for (let mIdx = 0; mIdx < candidateModels.length; mIdx += 1) {
    const model = candidateModels[mIdx];
    const bodyPayload: Record<string, unknown> = {
      model,
      messages: [
        { role: 'system', content: options.systemInstruction },
        { role: 'user', content: options.userPrompt },
      ],
      temperature: options.temperature ?? 0.2,
      max_tokens: options.maxTokens ?? 700,
      stream: false,
    };

    if (options.responseFormatJson) {
      bodyPayload.response_format = { type: 'json_object' };
    }

    let attempt = 0;
    let tryNextModel = false;

    while (attempt <= 1) {
      try {
        const response = await fetch(NVIDIA_NIM_CHAT_URL, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(bodyPayload),
          signal: AbortSignal.timeout(25_000),
        });

        if (!response.ok) {
          const errText = await response.text().catch(() => '');
          const err = new Error(errText || `NVIDIA NIM HTTP ${response.status}`) as Error & {
            statusCode?: number;
          };
          err.statusCode = response.status;
          if ((response.status === 404 || response.status === 410) && mIdx < candidateModels.length - 1) {
            lastError = err;
            tryNextModel = true;
            break;
          }
          if ((response.status === 502 || response.status === 503 || response.status === 504) && attempt === 0) {
            lastError = err;
            attempt += 1;
            await new Promise((r) => setTimeout(r, 400));
            continue;
          }
          throw err;
        }

        const data = (await response.json()) as {
          choices?: Array<{
            message?: {
              content?: string | null;
            };
          }>;
        };

        const rawContent = data.choices?.[0]?.message?.content ?? '';
        return {
          text: stripThinkingBlocks(String(rawContent)),
          model,
        };
      } catch (error) {
        lastError = error;
        if (attempt === 0 && error instanceof TypeError) {
          attempt += 1;
          await new Promise((r) => setTimeout(r, 400));
          continue;
        }
        throw error;
      }
    }

    if (tryNextModel) continue;
  }

  throw lastError;
}
