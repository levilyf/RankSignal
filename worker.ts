import { handleApiRequest } from './server/apiHandler.ts';

interface AssetsBinding {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

export interface Env {
  ASSETS: AssetsBinding;
  GEMINI_API_KEY?: string;
  NVIDIA_API_KEY?: string;
  NVIDIA_NIM_API_KEY?: string;
  NVIDIA_NEMOTRON_MODEL?: string;
  NVIDIA_MINIMAX_MODEL?: string;
  NVIDIA_DEEPSEEK_MODEL?: string;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      const clientIp =
        request.headers.get('cf-connecting-ip') ||
        request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
        'unknown';

      return handleApiRequest(request, {
        geminiApiKey: env.GEMINI_API_KEY,
        nvidiaApiKey: env.NVIDIA_API_KEY || env.NVIDIA_NIM_API_KEY,
        nvidiaModelOverrides: {
          NVIDIA_NEMOTRON_MODEL: env.NVIDIA_NEMOTRON_MODEL,
          NVIDIA_MINIMAX_MODEL: env.NVIDIA_MINIMAX_MODEL,
          NVIDIA_DEEPSEEK_MODEL: env.NVIDIA_DEEPSEEK_MODEL,
        },
        clientIp,
        runtime: 'cloudflare-workers',
      });
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Static assets binding (ASSETS) is not configured.', { status: 500 });
  },
};
