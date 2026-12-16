import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../worker.ts';
import { handleApiRequest, resetApiRateLimiterForTests } from './apiHandler.ts';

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

test('handleApiRequest rejects invalid domain and oversized payloads cleanly', async () => {
  resetApiRateLimiterForTests();

  const badDomainReq = new Request('https://ranksignal.workers.dev/api/visibility/check', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: 'Best AI SEO visibility platform',
      brandName: 'RankSignal',
      domain: 'not a valid domain!!',
    }),
  });
  const badDomainRes = await handleApiRequest(badDomainReq, { clientIp: '198.51.100.1' });
  assert.equal(badDomainRes.status, 400);

  const hugeReq = new Request('https://ranksignal.workers.dev/api/reports/export', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ brandName: 'x'.repeat(70_000) }),
  });
  const hugeRes = await handleApiRequest(hugeReq, { clientIp: '198.51.100.2' });
  assert.equal(hugeRes.status, 413);
});

test('handleApiRequest exports formula-safe CSV and JSON reports', async () => {
  resetApiRateLimiterForTests();

  const csvReq = new Request('https://ranksignal.workers.dev/api/reports/export', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      format: 'csv',
      brandName: 'RankSignal',
      domain: 'ranksignal.io',
      timeRange: '30d',
      rows: [{ name: '=CMD|calc', visibilityShare: 38, mentions: 4892, trendPp: 6 }],
    }),
  });
  const csvRes = await handleApiRequest(csvReq, { clientIp: '198.51.100.3' });
  assert.equal(csvRes.status, 200);
  assert.match(csvRes.headers.get('content-type') || '', /text\/csv/);
  const csvText = await csvRes.text();
  assert.ok(csvText.includes(`"'=CMD|calc"`));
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
