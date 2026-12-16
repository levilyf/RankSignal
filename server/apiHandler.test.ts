import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../worker.ts';
import { handleApiRequest, resetApiRateLimiterForTests } from './apiHandler.ts';
import {
  resetBillingStoresForTests,
  saveStoredEntitlement,
} from './billing.ts';
import { resetEmailStoresForTests } from './email.ts';
import { resetSchedulerStoresForTests } from './scheduler.ts';

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

const VERIFIED_USER = {
  uid: 'uid_test_alice',
  email: 'alice@acme.io',
  emailVerified: true,
  name: 'Alice',
};

test('Cloudflare Worker serves /api/health with cloudflare-workers runtime', async () => {
  resetApiRateLimiterForTests();
  const req = new Request('https://ranksignal.workers.dev/api/health', {
    headers: { 'cf-connecting-ip': '203.0.113.10' },
  });
  const res = await worker.fetch(req, {
    GEMINI_API_KEY: 'test-key-present',
    ASSETS: {
      fetch: async () => new Response('asset'),
    },
  });

  assert.equal(res.status, 200);
  const data = (await res.json()) as {
    ok: boolean;
    runtime: string;
    geminiConfigured: boolean;
    grounding: string;
  };
  assert.equal(data.ok, true);
  assert.equal(data.runtime, 'cloudflare-workers');
  assert.equal(data.geminiConfigured, true);
  assert.equal(data.grounding, 'google_search');
});

test('Cloudflare Worker delegates non-API frontend routes to ASSETS binding', async () => {
  const req = new Request('https://ranksignal.workers.dev/app/visibility');
  let capturedUrl = '';
  const res = await worker.fetch(req, {
    ASSETS: {
      fetch: async (input) => {
        capturedUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        return new Response('<html>SPA</html>', {
          headers: { 'Content-Type': 'text/html' },
        });
      },
    },
  });

  assert.equal(res.status, 200);
  assert.equal(capturedUrl, 'https://ranksignal.workers.dev/app/visibility');
  assert.equal(await res.text(), '<html>SPA</html>');
});

test('Protected API routes reject unauthenticated requests with 401', async () => {
  resetApiRateLimiterForTests();
  resetBillingStoresForTests();

  const checkRes = await handleApiRequest(
    new Request('https://ranksignal.workers.dev/api/visibility/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'best tools', brandName: 'RankSignal', domain: 'ranksignal.io' }),
    }),
    { clientIp: '198.51.100.10' }
  );
  assert.equal(checkRes.status, 401);

  const exportRes = await handleApiRequest(
    new Request('https://ranksignal.workers.dev/api/reports/export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ format: 'csv' }),
    }),
    { clientIp: '198.51.100.10' }
  );
  assert.equal(exportRes.status, 401);

  const billingRes = await handleApiRequest(
    new Request('https://ranksignal.workers.dev/api/billing/status'),
    { clientIp: '198.51.100.10' }
  );
  assert.equal(billingRes.status, 401);
});

test('Free tier blocks Gemini engine, blocks CSV export, and enforces 15/month check cap', async () => {
  resetApiRateLimiterForTests();
  resetBillingStoresForTests();

  const geminiAttempt = await handleApiRequest(
    new Request('https://ranksignal.workers.dev/api/visibility/check', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer valid-token',
      },
      body: JSON.stringify({
        prompt: 'Best AI SEO visibility platform',
        brandName: 'RankSignal',
        domain: 'ranksignal.io',
        engine: 'gemini',
      }),
    }),
    {
      clientIp: '198.51.100.11',
      verifyToken: async () => VERIFIED_USER,
      countMonthlyRuns: async () => 0,
    }
  );
  assert.equal(geminiAttempt.status, 403);

  const freeExportAttempt = await handleApiRequest(
    new Request('https://ranksignal.workers.dev/api/reports/export', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer valid-token',
      },
      body: JSON.stringify({ format: 'csv', brandName: 'RankSignal', domain: 'ranksignal.io' }),
    }),
    {
      clientIp: '198.51.100.11',
      verifyToken: async () => VERIFIED_USER,
      countMonthlyRuns: async () => 0,
    }
  );
  assert.equal(freeExportAttempt.status, 403);

  const overCapAttempt = await handleApiRequest(
    new Request('https://ranksignal.workers.dev/api/visibility/check', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer valid-token',
      },
      body: JSON.stringify({
        prompt: 'Best AI SEO visibility platform',
        brandName: 'RankSignal',
        domain: 'ranksignal.io',
        engine: 'nemotron',
      }),
    }),
    {
      clientIp: '198.51.100.11',
      verifyToken: async () => VERIFIED_USER,
      countMonthlyRuns: async () => 15,
    }
  );
  assert.equal(overCapAttempt.status, 429);
});

test('Authenticated Starter user can export formula-safe CSV after Lemon Squeezy webhook activation', async () => {
  resetApiRateLimiterForTests();
  resetBillingStoresForTests();

  const webhookSecret = 'lemon-webhook-secret-123';
  const rawBody = JSON.stringify({
    meta: {
      event_name: 'subscription_created',
      custom_data: { uid: VERIFIED_USER.uid, planId: 'starter', billingCycle: 'monthly' },
    },
    data: {
      id: 'sub_999',
      attributes: {
        status: 'active',
        variant_id: 'var_starter_m',
        user_email: VERIFIED_USER.email,
      },
    },
  });

  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(webhookSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const mac = new Uint8Array(
    await crypto.subtle.sign(
      'HMAC',
      key,
      new TextEncoder().encode(rawBody)
    )
  );
  const sigHex = Array.from(mac).map((b) => b.toString(16).padStart(2, '0')).join('');

  // Bad signature rejected
  const badWebhookRes = await handleApiRequest(
    new Request('https://ranksignal.workers.dev/api/webhooks/lemonsqueezy', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-signature': 'invalid',
      },
      body: rawBody,
    }),
    {
      clientIp: '198.51.100.20',
      billingConfig: {
        lemonWebhookSecret: webhookSecret,
        lemonVariantIds: { starter_monthly: 'var_starter_m' },
      },
    }
  );
  assert.equal(badWebhookRes.status, 401);

  // Valid signed webhook activates Starter entitlement
  const goodWebhookRes = await handleApiRequest(
    new Request('https://ranksignal.workers.dev/api/webhooks/lemonsqueezy', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-signature': sigHex,
      },
      body: rawBody,
    }),
    {
      clientIp: '198.51.100.20',
      billingConfig: {
        lemonWebhookSecret: webhookSecret,
        lemonVariantIds: { starter_monthly: 'var_starter_m' },
      },
    }
  );
  assert.equal(goodWebhookRes.status, 200);

  const csvReq = new Request('https://ranksignal.workers.dev/api/reports/export', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer valid-token',
    },
    body: JSON.stringify({
      format: 'csv',
      brandName: 'RankSignal',
      domain: 'ranksignal.io',
      timeRange: '30d',
      rows: [{ name: '=CMD|calc', visibilityShare: 38, mentions: 4892, trendPp: 6 }],
    }),
  });
  const csvRes = await handleApiRequest(csvReq, {
    clientIp: '198.51.100.3',
    verifyToken: async () => VERIFIED_USER,
    countMonthlyRuns: async () => 0,
  });
  assert.equal(csvRes.status, 200);
  assert.match(csvRes.headers.get('content-type') || '', /text\/csv/);
  const csvText = await csvRes.text();
  assert.ok(csvText.includes(`"'=CMD|calc"`));
});

test('handleApiRequest rejects invalid domain and oversized payloads cleanly for authenticated users', async () => {
  resetApiRateLimiterForTests();
  resetBillingStoresForTests();
  await saveStoredEntitlement({
    uid: VERIFIED_USER.uid,
    planId: 'starter',
    billingCycle: 'monthly',
    status: 'active',
    updatedAt: new Date().toISOString(),
  });

  const badDomainReq = new Request('https://ranksignal.workers.dev/api/visibility/check', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer valid-token',
    },
    body: JSON.stringify({
      prompt: 'Best AI SEO visibility platform',
      brandName: 'RankSignal',
      domain: 'not a valid domain!!',
    }),
  });
  const badDomainRes = await handleApiRequest(badDomainReq, {
    clientIp: '198.51.100.1',
    verifyToken: async () => VERIFIED_USER,
    countMonthlyRuns: async () => 0,
  });
  assert.equal(badDomainRes.status, 400);

  const hugeReq = new Request('https://ranksignal.workers.dev/api/reports/export', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer valid-token',
    },
    body: JSON.stringify({ brandName: 'x'.repeat(70_000) }),
  });
  const hugeRes = await handleApiRequest(hugeReq, {
    clientIp: '198.51.100.2',
    verifyToken: async () => VERIFIED_USER,
    countMonthlyRuns: async () => 0,
  });
  assert.equal(hugeRes.status, 413);
});

test('handleApiRequest returns 404 for unknown API paths and 405 for invalid methods', async () => {
  resetApiRateLimiterForTests();

  const notFound = await handleApiRequest(
    new Request('https://ranksignal.workers.dev/api/nonexistent'),
    { clientIp: '198.51.100.4' }
  );
  assert.equal(notFound.status, 404);

  const methodNotAllowed = await handleApiRequest(
    new Request('https://ranksignal.workers.dev/api/health', { method: 'POST' }),
    { clientIp: '198.51.100.4' }
  );
  assert.equal(methodNotAllowed.status, 405);
});

const FOUNDER_ADMIN = {
  uid: 'uid_founder_admin',
  email: 'rudrathod.69@gmail.com',
  emailVerified: true,
  name: 'Founder Admin',
};

test('Admin endpoints deny non-admin users with 403 and report isAdmin=false on billing status', async () => {
  resetApiRateLimiterForTests();
  resetBillingStoresForTests();

  const statusRes = await handleApiRequest(
    new Request('https://ranksignal.workers.dev/api/billing/status', {
      headers: { Authorization: 'Bearer valid-user-token' },
    }),
    {
      clientIp: '198.51.100.30',
      verifyToken: async () => VERIFIED_USER,
      countMonthlyRuns: async () => 2,
    }
  );
  assert.equal(statusRes.status, 200);
  const statusData = (await statusRes.json()) as { isAdmin: boolean };
  assert.equal(statusData.isAdmin, false);

  const overviewDenied = await handleApiRequest(
    new Request('https://ranksignal.workers.dev/api/admin/overview', {
      headers: { Authorization: 'Bearer valid-user-token' },
    }),
    {
      clientIp: '198.51.100.30',
      verifyToken: async () => VERIFIED_USER,
    }
  );
  assert.equal(overviewDenied.status, 403);

  const grantDenied = await handleApiRequest(
    new Request('https://ranksignal.workers.dev/api/admin/entitlement', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer valid-user-token',
      },
      body: JSON.stringify({ uid: VERIFIED_USER.uid, planId: 'agency' }),
    }),
    {
      clientIp: '198.51.100.30',
      verifyToken: async () => VERIFIED_USER,
    }
  );
  assert.equal(grantDenied.status, 403);
});

test('Verified Founder Admin can view customer directory, update plans, and reset monthly usage quota', async () => {
  resetApiRateLimiterForTests();
  resetBillingStoresForTests();

  // Seed regular user into directory + 15 usage checks
  await handleApiRequest(
    new Request('https://ranksignal.workers.dev/api/billing/status', {
      headers: { Authorization: 'Bearer user-token' },
    }),
    {
      clientIp: '198.51.100.31',
      verifyToken: async () => VERIFIED_USER,
      countMonthlyRuns: async () => 0,
    }
  );

  // Admin upgrades regular user to Growth annual
  const updateRes = await handleApiRequest(
    new Request('https://ranksignal.workers.dev/api/admin/entitlement', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer admin-token',
      },
      body: JSON.stringify({
        uid: VERIFIED_USER.uid,
        email: VERIFIED_USER.email,
        planId: 'growth',
        billingCycle: 'annual',
        status: 'active',
      }),
    }),
    {
      clientIp: '198.51.100.32',
      verifyToken: async () => FOUNDER_ADMIN,
    }
  );
  assert.equal(updateRes.status, 200);

  // Admin resets monthly usage quota
  const resetRes = await handleApiRequest(
    new Request('https://ranksignal.workers.dev/api/admin/usage/reset', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer admin-token',
      },
      body: JSON.stringify({ uid: VERIFIED_USER.uid }),
    }),
    {
      clientIp: '198.51.100.32',
      verifyToken: async () => FOUNDER_ADMIN,
    }
  );
  assert.equal(resetRes.status, 200);

  // Admin overview reflects both accounts and updated MRR
  const overviewRes = await handleApiRequest(
    new Request('https://ranksignal.workers.dev/api/admin/overview', {
      headers: { Authorization: 'Bearer admin-token' },
    }),
    {
      clientIp: '198.51.100.32',
      verifyToken: async () => FOUNDER_ADMIN,
    }
  );
  assert.equal(overviewRes.status, 200);
  const overview = (await overviewRes.json()) as {
    summary: { totalAccounts: number; paidAccounts: number; estimatedMrrUsd: number };
    accounts: { uid: string; planId: string; usageUsed: number }[];
  };
  assert.equal(overview.summary.totalAccounts, 2);
  assert.equal(overview.summary.paidAccounts, 1);
  assert.equal(overview.summary.estimatedMrrUsd, Math.round(349 * 0.85));
  const aliceRow = overview.accounts.find((a) => a.uid === VERIFIED_USER.uid);
  assert.equal(aliceRow?.planId, 'growth');
  assert.equal(aliceRow?.usageUsed, 0);
});

test('Resend OTP login flow, idempotent welcome email, digest preferences, and admin email guard work properly', async () => {
  resetApiRateLimiterForTests();
  resetBillingStoresForTests();
  const { resetEmailStoresForTests } = await import('./email.ts');
  resetEmailStoresForTests();

  // 1. When Resend is NOT configured, OTP login check gracefully skips so users are not locked out
  const noResendOtpRes = await handleApiRequest(
    new Request('https://ranksignal.workers.dev/api/auth/otp/send', {
      method: 'POST',
      headers: { Authorization: 'Bearer user-token' },
    }),
    {
      clientIp: '198.51.100.40',
      emailConfig: { resendApiKey: '' },
      verifyToken: async () => VERIFIED_USER,
    }
  );
  assert.equal(noResendOtpRes.status, 200);
  const noResendOtpBody = (await noResendOtpRes.json()) as {
    required: boolean;
    configured: boolean;
  };
  assert.equal(noResendOtpBody.required, false);
  assert.equal(noResendOtpBody.configured, false);

  // 2. With Resend configured, capture outgoing emails via fetchFn
  const sentEmails: { to: string[]; subject: string; html: string }[] = [];
  const mockFetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body || '{}')) as {
      to: string[];
      subject: string;
      html: string;
    };
    sentEmails.push(body);
    return new Response(JSON.stringify({ id: `re_msg_${sentEmails.length}` }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  const emailCtx = {
    clientIp: '198.51.100.41',
    emailConfig: {
      resendApiKey: 're_test_key_123',
      resendFromEmail: 'RankSignal <hello@ranksignal.io>',
    },
    verifyToken: async () => VERIFIED_USER,
    fetchFn: mockFetch,
  };

  // Send OTP
  const sendOtpRes = await handleApiRequest(
    new Request('https://ranksignal.workers.dev/api/auth/otp/send', {
      method: 'POST',
      headers: { Authorization: 'Bearer user-token' },
    }),
    emailCtx
  );
  assert.equal(sendOtpRes.status, 200);
  const sendOtpData = (await sendOtpRes.json()) as { required: boolean; sent: boolean };
  assert.equal(sendOtpData.required, true);
  assert.equal(sendOtpData.sent, true);
  assert.equal(sentEmails.length, 1);

  const otpMatch = /(\d{6})/.exec(sentEmails[0].subject);
  assert.ok(otpMatch?.[1], 'OTP subject must contain 6-digit code');
  const otpCode = otpMatch[1];

  // Wrong code rejected
  const wrongOtpRes = await handleApiRequest(
    new Request('https://ranksignal.workers.dev/api/auth/otp/verify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer user-token',
      },
      body: JSON.stringify({ code: otpCode === '123456' ? '654321' : '123456' }),
    }),
    emailCtx
  );
  assert.equal(wrongOtpRes.status, 400);

  // Valid code accepted
  const verifyOtpRes = await handleApiRequest(
    new Request('https://ranksignal.workers.dev/api/auth/otp/verify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer user-token',
      },
      body: JSON.stringify({ code: otpCode }),
    }),
    emailCtx
  );
  assert.equal(verifyOtpRes.status, 200);
  const verifyData = (await verifyOtpRes.json()) as { verified: boolean };
  assert.equal(verifyData.verified, true);

  // Welcome email is sent once and idempotent on repeat call
  const welcome1 = await handleApiRequest(
    new Request('https://ranksignal.workers.dev/api/emails/welcome', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer user-token',
      },
      body: JSON.stringify({ workspaceName: 'Alice Workspace' }),
    }),
    emailCtx
  );
  assert.equal(welcome1.status, 200);
  assert.equal(((await welcome1.json()) as { sent: boolean }).sent, true);
  assert.equal(sentEmails.length, 2);

  const welcome2 = await handleApiRequest(
    new Request('https://ranksignal.workers.dev/api/emails/welcome', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer user-token',
      },
      body: JSON.stringify({ workspaceName: 'Alice Workspace' }),
    }),
    emailCtx
  );
  assert.equal(welcome2.status, 200);
  assert.equal(((await welcome2.json()) as { alreadySent: boolean }).alreadySent, true);
  assert.equal(sentEmails.length, 2);

  // Preferences save + digest send
  const prefsSave = await handleApiRequest(
    new Request('https://ranksignal.workers.dev/api/emails/preferences', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer user-token',
      },
      body: JSON.stringify({ productUpdates: true }),
    }),
    emailCtx
  );
  assert.equal(prefsSave.status, 200);
  const prefsData = (await prefsSave.json()) as { preferences: { productUpdates: boolean } };
  assert.equal(prefsData.preferences.productUpdates, true);

  const digestRes = await handleApiRequest(
    new Request('https://ranksignal.workers.dev/api/emails/digest', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer user-token',
      },
      body: JSON.stringify({
        brandName: 'RankSignal',
        domain: 'ranksignal.io',
        visibilityScore: 78,
        mentionRate: 38,
        shareOfVoice: 41.6,
      }),
    }),
    emailCtx
  );
  assert.equal(digestRes.status, 200);
  assert.equal(sentEmails.length, 3);

  // Non-admin blocked from /api/admin/emails/send-update; admin succeeds
  const adminDenied = await handleApiRequest(
    new Request('https://ranksignal.workers.dev/api/admin/emails/send-update', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer user-token',
      },
      body: JSON.stringify({
        toEmail: 'customer@company.com',
        subject: 'New engine',
        message: 'Check out our latest update.',
      }),
    }),
    emailCtx
  );
  assert.equal(adminDenied.status, 403);

  const adminSent = await handleApiRequest(
    new Request('https://ranksignal.workers.dev/api/admin/emails/send-update', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer admin-token',
      },
      body: JSON.stringify({
        toEmail: 'customer@company.com',
        subject: 'New Gemini Web Search Coverage',
        message: 'We added live citation tracking across commercial buyer prompts.',
      }),
    }),
    {
      ...emailCtx,
      verifyToken: async () => FOUNDER_ADMIN,
    }
  );
  assert.equal(adminSent.status, 200);
  assert.equal(sentEmails.length, 4);

  // Admin can preview all 5 templates and batch-send all 5 samples via Resend
  const previewsRes = await handleApiRequest(
    new Request('https://ranksignal.workers.dev/api/admin/emails/previews', {
      headers: { Authorization: 'Bearer admin-token' },
    }),
    {
      ...emailCtx,
      verifyToken: async () => FOUNDER_ADMIN,
    }
  );
  assert.equal(previewsRes.status, 200);
  const previewsBody = (await previewsRes.json()) as { templates: { id: string }[] };
  assert.equal(previewsBody.templates.length, 5);

  const sendAllRes = await handleApiRequest(
    new Request('https://ranksignal.workers.dev/api/admin/emails/send-test-all', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer admin-token',
      },
      body: JSON.stringify({}),
    }),
    {
      ...emailCtx,
      verifyToken: async () => FOUNDER_ADMIN,
    }
  );
  assert.equal(sendAllRes.status, 200);
  const sendAllBody = (await sendAllRes.json()) as { sentCount: number; toEmail: string };
  assert.equal(sendAllBody.sentCount, 5);
  assert.equal(sendAllBody.toEmail, FOUNDER_ADMIN.email);
  assert.equal(sentEmails.length, 9);
});

test('daily schedule preferences, workspace sync, and status endpoint work with timezone persistence', async () => {
  resetApiRateLimiterForTests();
  resetBillingStoresForTests();
  resetEmailStoresForTests();
  resetSchedulerStoresForTests();

  const ctx = {
    verifyToken: async () => VERIFIED_USER,
    countMonthlyRuns: async () => 0,
  };

  // Sync workspace prompts to scheduler
  const syncRes = await handleApiRequest(
    new Request('https://ranksignal.workers.dev/api/schedule/workspace', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer user-token',
      },
      body: JSON.stringify({
        brandName: 'Acme Cloud',
        domain: 'acme.io',
        competitors: ['RivalOne'],
        timezone: 'America/New_York',
        activePrompts: [
          { id: 'p1', prompt: 'best cloud analytics software 2026', preferredEngine: 'gemini' },
        ],
      }),
    }),
    ctx
  );
  assert.equal(syncRes.status, 200);
  const syncData = (await syncRes.json()) as {
    schedule: { timezone: string; activePromptCount: number };
  };
  assert.equal(syncData.schedule.timezone, 'America/New_York');
  assert.equal(syncData.schedule.activePromptCount, 1);

  // Update notification preferences timezone -> syncs schedule timezone
  const prefRes = await handleApiRequest(
    new Request('https://ranksignal.workers.dev/api/emails/preferences', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer user-token',
      },
      body: JSON.stringify({
        dailyDigest: true,
        timezone: 'Asia/Kolkata',
      }),
    }),
    ctx
  );
  assert.equal(prefRes.status, 200);
  const prefData = (await prefRes.json()) as {
    preferences: { timezone: string; weeklyDigest: boolean };
  };
  assert.equal(prefData.preferences.timezone, 'Asia/Kolkata');
  assert.equal(prefData.preferences.weeklyDigest, true);

  // Status reflects synced timezone & active prompt count
  const statusRes = await handleApiRequest(
    new Request('https://ranksignal.workers.dev/api/schedule/status', {
      headers: { Authorization: 'Bearer user-token' },
    }),
    ctx
  );
  assert.equal(statusRes.status, 200);
  const statusData = (await statusRes.json()) as {
    timezone: string;
    activePromptCount: number;
    cronExpression: string;
  };
  assert.equal(statusData.timezone, 'Asia/Kolkata');
  assert.equal(statusData.activePromptCount, 1);
  assert.equal(statusData.cronExpression, '5,35 * * * *');
});

