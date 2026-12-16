import { handleApiRequest } from './server/apiHandler.ts';
import type { KvLike } from './server/billing.ts';
import { runDailyScheduledBatch } from './server/scheduler.ts';

interface AssetsBinding {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

interface ScheduledControllerLike {
  cron: string;
  scheduledTime: number;
}

interface ExecutionContextLike {
  waitUntil(promise: Promise<unknown>): void;
}

export interface Env {
  ASSETS: AssetsBinding;
  BILLING_KV?: KvLike;
  APP_URL?: string;
  FIREBASE_PROJECT_ID?: string;
  FIREBASE_DATABASE_ID?: string;
  ADMIN_EMAILS?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  RESEND_REPLY_TO?: string;
  GEMINI_API_KEY?: string;
  NVIDIA_API_KEY?: string;
  NVIDIA_NIM_API_KEY?: string;
  NVIDIA_NEMOTRON_MODEL?: string;
  NVIDIA_MINIMAX_MODEL?: string;
  NVIDIA_DEEPSEEK_MODEL?: string;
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
        adminEmails: env.ADMIN_EMAILS,
        emailConfig: {
          resendApiKey: env.RESEND_API_KEY,
          resendFromEmail: env.RESEND_FROM_EMAIL,
          resendReplyTo: env.RESEND_REPLY_TO,
          appUrl: env.APP_URL,
        },
        billingKv: env.BILLING_KV,
        billingConfig: {
          appUrl: env.APP_URL,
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

  async scheduled(
    controller: ScheduledControllerLike,
    env: Env,
    ctx: ExecutionContextLike
  ): Promise<void> {
    const runPromise = runDailyScheduledBatch({
      now: new Date(controller.scheduledTime || Date.now()),
      kv: env.BILLING_KV,
      geminiApiKey: env.GEMINI_API_KEY,
      nvidiaApiKey: env.NVIDIA_API_KEY || env.NVIDIA_NIM_API_KEY,
      nvidiaModelOverrides: {
        NVIDIA_NEMOTRON_MODEL: env.NVIDIA_NEMOTRON_MODEL,
        NVIDIA_MINIMAX_MODEL: env.NVIDIA_MINIMAX_MODEL,
        NVIDIA_DEEPSEEK_MODEL: env.NVIDIA_DEEPSEEK_MODEL,
      },
      emailConfig: {
        resendApiKey: env.RESEND_API_KEY,
        resendFromEmail: env.RESEND_FROM_EMAIL,
        resendReplyTo: env.RESEND_REPLY_TO,
        appUrl: env.APP_URL,
      },
    });
    if (ctx && typeof ctx.waitUntil === 'function') {
      ctx.waitUntil(runPromise);
    } else {
      await runPromise;
    }
  },
};
