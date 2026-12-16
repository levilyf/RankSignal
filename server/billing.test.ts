import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canUseEngineOnPlan,
  canUseExportsAndBriefs,
  getMonthlyCheckLimit,
  parseLemonSqueezyWebhookEvent,
  verifyLemonSqueezyWebhookSignature,
  type BillingEnvConfig,
} from './billing.ts';

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

const TEST_BILLING_CONFIG: BillingEnvConfig = {
  lemonVariantIds: {
    starter_monthly: '9001',
    agency_monthly: '9003',
  },
};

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
