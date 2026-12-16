import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../worker.ts';
import { handleApiRequest, resetApiRateLimiterForTests } from './apiHandler.ts';
import {
  resetBillingStoresForTests,
  saveStoredEntitlement,
} from './billing.ts';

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

test('Authenticated Starter user can export formula-safe CSV after Dodo webhook activation', async () => {
  resetApiRateLimiterForTests();
  resetBillingStoresForTests();

  const rawSecret = new TextEncoder().encode('dodo-webhook-test-secret');
  const webhookSecret = `whsec_${toBase64(rawSecret)}`;
  const rawBody = JSON.stringify({
    type: 'subscription.active',
    data: {
      subscription_id: 'sub_999',
      customer_id: 'cus_999',
      product_id: 'pdt_starter_m',
      metadata: { uid: VERIFIED_USER.uid, planId: 'starter', billingCycle: 'monthly' },
    },
  });
  const webhookId = 'wh_test_1';
  const webhookTs = String(Math.floor(Date.now() / 1000));
  const key = await crypto.subtle.importKey(
    'raw',
    rawSecret,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = toBase64(
    new Uint8Array(
      await crypto.subtle.sign(
        'HMAC',
        key,
        new TextEncoder().encode(`${webhookId}.${webhookTs}.${rawBody}`)
      )
    )
  );

  // Bad signature rejected
  const badWebhookRes = await handleApiRequest(
    new Request('https://ranksignal.workers.dev/api/webhooks/dodo', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'webhook-id': webhookId,
        'webhook-timestamp': webhookTs,
        'webhook-signature': 'v1,invalid',
      },
      body: rawBody,
    }),
    {
      clientIp: '198.51.100.20',
      billingConfig: {
        dodoWebhookKey: webhookSecret,
        dodoProductIds: { starter_monthly: 'pdt_starter_m' },
      },
    }
  );
  assert.equal(badWebhookRes.status, 401);

  // Valid signed webhook activates Starter entitlement
  const goodWebhookRes = await handleApiRequest(
    new Request('https://ranksignal.workers.dev/api/webhooks/dodo', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'webhook-id': webhookId,
        'webhook-timestamp': webhookTs,
        'webhook-signature': `v1,${sig}`,
      },
      body: rawBody,
    }),
    {
      clientIp: '198.51.100.20',
      billingConfig: {
        dodoWebhookKey: webhookSecret,
        dodoProductIds: { starter_monthly: 'pdt_starter_m' },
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
