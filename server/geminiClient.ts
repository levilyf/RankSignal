import { GoogleGenAI } from '@google/genai';

export const GEMINI_MODEL = 'gemini-4-hydrogen';

let cachedClient: GoogleGenAI | null = null;
let cachedKey: string | undefined;

export function getGeminiClient(explicitApiKey?: string): GoogleGenAI {
  const envKey =
    typeof process !== 'undefined' && process?.env ? process.env.GEMINI_API_KEY : undefined;
  const apiKey = (explicitApiKey ?? envKey)?.trim();
  if (!apiKey) {
    const err = new Error(
      'GEMINI_API_KEY is not configured on the server. Add your key in Settings > Secrets or Cloudflare Worker secrets.'
    ) as Error & { statusCode?: number; code?: string };
    err.statusCode = 503;
    err.code = 'MISSING_API_KEY';
    throw err;
  }

  if (!cachedClient || cachedKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedKey = apiKey;
  }

  return cachedClient;
}

export function classifyGeminiError(error: unknown): {
  status: number;
  code: string;
  message: string;
} {
  if (error && typeof error === 'object') {
    const errObj = error as {
      statusCode?: number;
      status?: number;
      code?: string;
      message?: string;
    };

    if (errObj.code === 'MISSING_API_KEY') {
      return {
        status: 503,
        code: 'MISSING_API_KEY',
        message:
          'Live AI monitoring requires GEMINI_API_KEY on the server. Check Settings > Secrets.',
      };
    }

    const msg = String(errObj.message || '');
    const status = Number(errObj.statusCode ?? errObj.status ?? 0);

    if (
      status === 401 ||
      status === 403 ||
      msg.includes('PERMISSION_DENIED') ||
      msg.includes('API_KEY_INVALID')
    ) {
      return {
        status: 502,
        code: 'API_KEY_INVALID',
        message:
          'The configured Gemini API key was rejected. Please verify your key in Settings > Secrets.',
      };
    }

    if (status === 429 || msg.includes('RESOURCE_EXHAUSTED')) {
      return {
        status: 429,
        code: 'RATE_LIMITED',
        message:
          'Gemini API rate limit reached. Wait a moment and try again, or upgrade your API quota in Settings > Secrets.',
      };
    }

    if (status === 400 || msg.includes('INVALID_ARGUMENT')) {
      return {
        status: 400,
        code: 'INVALID_REQUEST',
        message: 'The AI search request could not be processed. Adjust the prompt and try again.',
      };
    }
  }

  return {
    status: 502,
    code: 'UPSTREAM_ERROR',
    message: 'Live AI search provider is temporarily unavailable. Please try again shortly.',
  };
}

export async function withTransientRetry<T>(fn: () => Promise<T>, maxRetries = 1): Promise<T> {
  let attempt = 0;
  let lastError: unknown;

  while (attempt <= maxRetries) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const errObj = error as { status?: number; statusCode?: number; message?: string };
      const status = Number(errObj?.status ?? errObj?.statusCode ?? 0);
      const isTransient =
        status === 503 ||
        status === 500 ||
        String(errObj?.message || '').toLowerCase().includes('fetch failed');

      if (!isTransient || attempt === maxRetries) {
        throw error;
      }

      const backoffMs = 400 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, backoffMs));
      attempt += 1;
    }
  }

  throw lastError;
}
