import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canUseEngineOnPlan,
  canUseExportsAndBriefs,
  getMonthlyCheckLimit,
  parseDodoWebhookEvent,
  parseLemonSqueezyWebhookEvent,
  verifyDodoWebhookSignature,
  verifyLemonSqueezyWebhookSignature,
  type BillingEnvConfig,
} from './billing.ts';

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

const TEST_BILLING_CONFIG: BillingEnvConfig = {
  dodoProductIds: {
    starter_monthly: 'pdt_starter_m',
    growth_annual: 'pdt_growth_a',
  },
  lemonVariantIds: {
    starter_monthly: '9001',
    agency_monthly: '9003',
  },
};

test('Dodo Payments Standard Webhooks HMAC signature verification accepts valid payloads and rejects tampering/stale timestamps', async () => {
  const rawSecret = new TextEncoder().encode('super-secret-dodo-webhook-key-32b');
  const secret = `whsec_${toBase64(rawSecret)}`;
  const rawBody = JSON.stringify({
    type: 'subscription.active',
    data: {
      subscription_id: 'sub_dodo_123',
      customer_id: 'cus_dodo_456',
      product_id: 'pdt_starter_m',
      metadata: { uid: 'uid_1', planId: 'starter', billingCycle: 'monthly' },
    },
  });
  const webhookId = 'msg_12345';
  const nowSec = 1_800_000_000;
  const ts = String(nowSec);

  const key = await crypto.subtle.importKey(
    'raw',
    rawSecret,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBytes = new Uint8Array(
    await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${webhookId}.${ts}.${rawBody}`))
  );
  const header = `v1,${toBase64(sigBytes)}`;

  assert.equal(
    await verifyDodoWebhookSignature({
      rawBody,
      webhookId,
      webhookTimestamp: ts,
      webhookSignature: header,
      secret,
      nowSeconds: nowSec,
    }),
    true
  );

  // Tampered body fails
  assert.equal(
    await verifyDodoWebhookSignature({
      rawBody: rawBody.replace('starter', 'agency'),
      webhookId,
      webhookTimestamp: ts,
      webhookSignature: header,
      secret,
      nowSeconds: nowSec,
    }),
    false
  );

  // Stale timestamp (> 5 minutes) fails
  assert.equal(
    await verifyDodoWebhookSignature({
      rawBody,
      webhookId,
      webhookTimestamp: String(nowSec - 600),
      webhookSignature: header,
      secret,
      nowSeconds: nowSec,
    }),
    false
  );

  const entitlement = parseDodoWebhookEvent(JSON.parse(rawBody), TEST_BILLING_CONFIG);
  assert.equal(entitlement?.uid, 'uid_1');
  assert.equal(entitlement?.planId, 'starter');
  assert.equal(entitlement?.provider, 'dodo');
  assert.equal(entitlement?.status, 'active');
});

test('Lemon Squeezy X-Signature HMAC-SHA256 verification and event mapping work accurately', async () => {
  const secret = 'ls_webhook_secret_key';
  const rawBody = JSON.stringify({
    meta: {
      event_name: 'subscription_created',
      custom_data: { uid: 'uid_ls_9', planId: 'agency', billingCycle: 'monthly' },
    },
    data: {
      id: '445566',
      attributes: {
        status: 'active',
        customer_id: 7788,
        variant_id: 9003,
        user_email: 'buyer@agency.io',
      },
    },
  });

  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigHex = toHex(
    new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(rawBody)))
  );

  assert.equal(
    await verifyLemonSqueezyWebhookSignature({
      rawBody,
      signatureHeader: sigHex,
      secret,
    }),
    true
  );
  assert.equal(
    await verifyLemonSqueezyWebhookSignature({
      rawBody,
      signatureHeader: '0'.repeat(64),
      secret,
    }),
    false
  );

  const entitlement = parseLemonSqueezyWebhookEvent(JSON.parse(rawBody), TEST_BILLING_CONFIG);
  assert.equal(entitlement?.uid, 'uid_ls_9');
  assert.equal(entitlement?.planId, 'agency');
  assert.equal(entitlement?.provider, 'lemon_squeezy');
  assert.equal(entitlement?.subscriptionId, '445566');
});

test('Plan entitlement helpers enforce Free-plan engine locks, export locks, and 15/month cap', () => {
  assert.equal(getMonthlyCheckLimit('free'), 15);
  assert.equal(canUseEngineOnPlan('free', 'nemotron'), true);
  assert.equal(canUseEngineOnPlan('free', 'gemini'), false);
  assert.equal(canUseEngineOnPlan('starter', 'gemini'), true);
  assert.equal(canUseExportsAndBriefs('free'), false);
  assert.equal(canUseExportsAndBriefs('starter'), true);
});
