import { handleApiRequest } from './server/apiHandler.ts';
import type { KvLike } from './server/billing.ts';

interface AssetsBinding {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

export interface Env {
  ASSETS: AssetsBinding;
  BILLING_KV?: KvLike;
  APP_URL?: string;
  FIREBASE_PROJECT_ID?: string;
  FIREBASE_DATABASE_ID?: string;
  GEMINI_API_KEY?: string;
  NVIDIA_API_KEY?: string;
  NVIDIA_NIM_API_KEY?: string;
  NVIDIA_NEMOTRON_MODEL?: string;
  NVIDIA_MINIMAX_MODEL?: string;
  NVIDIA_DEEPSEEK_MODEL?: string;
  DODO_PAYMENTS_API_KEY?: string;
  DODO_PAYMENTS_WEBHOOK_KEY?: string;
  DODO_PAYMENTS_ENV?: string;
  DODO_PRODUCT_STARTER_MONTHLY?: string;
  DODO_PRODUCT_STARTER_ANNUAL?: string;
  DODO_PRODUCT_GROWTH_MONTHLY?: string;
  DODO_PRODUCT_GROWTH_ANNUAL?: string;
  DODO_PRODUCT_AGENCY_MONTHLY?: string;
  DODO_PRODUCT_AGENCY_ANNUAL?: string;
  LEMONSQUEEZY_API_KEY?: string;
  LEMONSQUEEZY_STORE_ID?: string;
  LEMONSQUEEZY_WEBHOOK_SECRET?: string;
  LEMONSQUEEZY_VARIANT_STARTER_MONTHLY?: string;
  LEMONSQUEEZY_VARIANT_STARTER_ANNUAL?: string;
  LEMONSQUEEZY_VARIANT_GROWTH_MONTHLY?: string;
  LEMONSQUEEZY_VARIANT_GROWTH_ANNUAL?: string;
  LEMONSQUEEZY_VARIANT_AGENCY_MONTHLY?: string;
  LEMONSQUEEZY_VARIANT_AGENCY_ANNUAL?: string;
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
        firebaseProjectId: env.FIREBASE_PROJECT_ID,
        firebaseDatabaseId: env.FIREBASE_DATABASE_ID,
        billingKv: env.BILLING_KV,
        billingConfig: {
          appUrl: env.APP_URL,
          dodoApiKey: env.DODO_PAYMENTS_API_KEY,
          dodoWebhookKey: env.DODO_PAYMENTS_WEBHOOK_KEY,
          dodoEnv: env.DODO_PAYMENTS_ENV,
          dodoProductIds: {
            starter_monthly: env.DODO_PRODUCT_STARTER_MONTHLY,
            starter_annual: env.DODO_PRODUCT_STARTER_ANNUAL,
            growth_monthly: env.DODO_PRODUCT_GROWTH_MONTHLY,
            growth_annual: env.DODO_PRODUCT_GROWTH_ANNUAL,
            agency_monthly: env.DODO_PRODUCT_AGENCY_MONTHLY,
            agency_annual: env.DODO_PRODUCT_AGENCY_ANNUAL,
          },
          lemonApiKey: env.LEMONSQUEEZY_API_KEY,
          lemonStoreId: env.LEMONSQUEEZY_STORE_ID,
          lemonWebhookSecret: env.LEMONSQUEEZY_WEBHOOK_SECRET,
          lemonVariantIds: {
            starter_monthly: env.LEMONSQUEEZY_VARIANT_STARTER_MONTHLY,
            starter_annual: env.LEMONSQUEEZY_VARIANT_STARTER_ANNUAL,
            growth_monthly: env.LEMONSQUEEZY_VARIANT_GROWTH_MONTHLY,
            growth_annual: env.LEMONSQUEEZY_VARIANT_GROWTH_ANNUAL,
            agency_monthly: env.LEMONSQUEEZY_VARIANT_AGENCY_MONTHLY,
            agency_annual: env.LEMONSQUEEZY_VARIANT_AGENCY_ANNUAL,
          },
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
