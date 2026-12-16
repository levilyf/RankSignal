export type PlanTierId = 'free' | 'starter' | 'growth' | 'agency';
export type BillingCycleId = 'monthly' | 'annual';
export type BillingProviderId = 'dodo' | 'lemon_squeezy';

export interface KvLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

export interface BillingEntitlementRecord {
  uid: string;
  email?: string;
  planId: PlanTierId;
  billingCycle: BillingCycleId;
  provider?: BillingProviderId;
  status: 'free' | 'active' | 'on_hold' | 'cancelled' | 'expired';
  customerId?: string;
  subscriptionId?: string;
  updatedAt: string;
}

export interface MonthlyUsageRecord {
  monthKey: string; // YYYY-MM
  count: number;
  updatedAt: string;
}

export interface BillingEnvConfig {
  appUrl?: string;
  dodoApiKey?: string;
  dodoWebhookKey?: string;
  dodoEnv?: string; // 'test' | 'live'
  dodoProductIds?: Partial<Record<`${Exclude<PlanTierId, 'free'>}_${BillingCycleId}`, string>>;
  lemonApiKey?: string;
  lemonStoreId?: string;
  lemonWebhookSecret?: string;
  lemonVariantIds?: Partial<Record<`${Exclude<PlanTierId, 'free'>}_${BillingCycleId}`, string>>;
}

export const PLAN_MONTHLY_CHECK_LIMITS: Record<PlanTierId, number> = {
  free: 15,
  starter: 450,
  growth: 3600,
  agency: 10800,
};

const PAID_PLANS = new Set<Exclude<PlanTierId, 'free'>>(['starter', 'growth', 'agency']);

// Shared fallback in-memory stores (overridden by Cloudflare BILLING_KV when configured)
const memoryEntitlements = new Map<string, BillingEntitlementRecord>();
const memoryMonthlyUsage = new Map<string, MonthlyUsageRecord>();

export function resetBillingStoresForTests(): void {
  memoryEntitlements.clear();
  memoryMonthlyUsage.clear();
}

export function getCurrentMonthKey(now = new Date()): string {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function getMonthStartIso(now = new Date()): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0)).toISOString();
}

export function isPaidPlanId(value: unknown): value is Exclude<PlanTierId, 'free'> {
  return typeof value === 'string' && PAID_PLANS.has(value as Exclude<PlanTierId, 'free'>);
}

export function normalizePlanTier(value: unknown): PlanTierId {
  if (value === 'starter' || value === 'growth' || value === 'agency') return value;
  return 'free';
}

export function normalizeBillingCycle(value: unknown): BillingCycleId {
  return value === 'annual' ? 'annual' : 'monthly';
}

export function canUseEngineOnPlan(planId: PlanTierId, engine: string): boolean {
  if (planId === 'free') {
    return engine === 'nemotron' || engine === 'minimax' || engine === 'deepseek';
  }
  return true;
}

export function canUseExportsAndBriefs(planId: PlanTierId): boolean {
  return planId !== 'free';
}

export function canUseWhiteLabelExport(planId: PlanTierId): boolean {
  return planId === 'agency';
}

export function getMonthlyCheckLimit(planId: PlanTierId): number {
  return PLAN_MONTHLY_CHECK_LIMITS[planId] ?? 15;
}

export async function getStoredEntitlement(
  uid: string,
  kv?: KvLike
): Promise<BillingEntitlementRecord> {
  const key = `entitlement:${uid}`;
  if (kv) {
    try {
      const raw = await kv.get(key);
      if (raw) {
        const parsed = JSON.parse(raw) as BillingEntitlementRecord;
        return parsed;
      }
    } catch {
      // Fall back to memory store
    }
  }

  return (
    memoryEntitlements.get(uid) ?? {
      uid,
      planId: 'free',
      billingCycle: 'monthly',
      status: 'free',
      updatedAt: new Date(0).toISOString(),
    }
  );
}

export async function saveStoredEntitlement(
  record: BillingEntitlementRecord,
  kv?: KvLike
): Promise<void> {
  memoryEntitlements.set(record.uid, record);
  if (kv) {
    await kv.put(`entitlement:${record.uid}`, JSON.stringify(record));
  }
}

export async function getMonthlyUsageCount(
  uid: string,
  kv?: KvLike,
  now = new Date()
): Promise<number> {
  const monthKey = getCurrentMonthKey(now);
  const storageKey = `usage:${uid}:${monthKey}`;
  if (kv) {
    try {
      const raw = await kv.get(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as MonthlyUsageRecord;
        if (parsed.monthKey === monthKey && Number.isFinite(parsed.count)) {
          return parsed.count;
        }
      }
    } catch {
      // Ignore KV parse issues
    }
  }
  const mem = memoryMonthlyUsage.get(storageKey);
  return mem && mem.monthKey === monthKey ? mem.count : 0;
}

export async function incrementMonthlyUsageCount(
  uid: string,
  baselineCount = 0,
  kv?: KvLike,
  now = new Date()
): Promise<number> {
  const monthKey = getCurrentMonthKey(now);
  const storageKey = `usage:${uid}:${monthKey}`;
  const current = await getMonthlyUsageCount(uid, kv, now);
  const nextCount = Math.max(current, baselineCount) + 1;
  const payload: MonthlyUsageRecord = {
    monthKey,
    count: nextCount,
    updatedAt: now.toISOString(),
  };
  memoryMonthlyUsage.set(storageKey, payload);
  if (kv) {
    await kv.put(storageKey, JSON.stringify(payload), { expirationTtl: 60 * 60 * 24 * 45 });
  }
  return nextCount;
}

// ---------------------------------------------------------------------------
// Provider Environment Resolution & Availability
// ---------------------------------------------------------------------------
function readEnv(key: string): string {
  if (typeof process !== 'undefined' && process?.env && typeof process.env[key] === 'string') {
    return process.env[key]!.trim();
  }
  return '';
}

export function resolveBillingConfig(override?: Partial<BillingEnvConfig>): BillingEnvConfig {
  return {
    appUrl: (override?.appUrl ?? readEnv('APP_URL')).replace(/\/+$/, ''),
    dodoApiKey: override?.dodoApiKey ?? readEnv('DODO_PAYMENTS_API_KEY'),
    dodoWebhookKey: override?.dodoWebhookKey ?? readEnv('DODO_PAYMENTS_WEBHOOK_KEY'),
    dodoEnv: override?.dodoEnv ?? (readEnv('DODO_PAYMENTS_ENV') || 'test'),
    dodoProductIds: {
      starter_monthly: override?.dodoProductIds?.starter_monthly ?? readEnv('DODO_PRODUCT_STARTER_MONTHLY'),
      starter_annual: override?.dodoProductIds?.starter_annual ?? readEnv('DODO_PRODUCT_STARTER_ANNUAL'),
      growth_monthly: override?.dodoProductIds?.growth_monthly ?? readEnv('DODO_PRODUCT_GROWTH_MONTHLY'),
      growth_annual: override?.dodoProductIds?.growth_annual ?? readEnv('DODO_PRODUCT_GROWTH_ANNUAL'),
      agency_monthly: override?.dodoProductIds?.agency_monthly ?? readEnv('DODO_PRODUCT_AGENCY_MONTHLY'),
      agency_annual: override?.dodoProductIds?.agency_annual ?? readEnv('DODO_PRODUCT_AGENCY_ANNUAL'),
    },
    lemonApiKey: override?.lemonApiKey ?? readEnv('LEMONSQUEEZY_API_KEY'),
    lemonStoreId: override?.lemonStoreId ?? readEnv('LEMONSQUEEZY_STORE_ID'),
    lemonWebhookSecret: override?.lemonWebhookSecret ?? readEnv('LEMONSQUEEZY_WEBHOOK_SECRET'),
    lemonVariantIds: {
      starter_monthly: override?.lemonVariantIds?.starter_monthly ?? readEnv('LEMONSQUEEZY_VARIANT_STARTER_MONTHLY'),
      starter_annual: override?.lemonVariantIds?.starter_annual ?? readEnv('LEMONSQUEEZY_VARIANT_STARTER_ANNUAL'),
      growth_monthly: override?.lemonVariantIds?.growth_monthly ?? readEnv('LEMONSQUEEZY_VARIANT_GROWTH_MONTHLY'),
      growth_annual: override?.lemonVariantIds?.growth_annual ?? readEnv('LEMONSQUEEZY_VARIANT_GROWTH_ANNUAL'),
      agency_monthly: override?.lemonVariantIds?.agency_monthly ?? readEnv('LEMONSQUEEZY_VARIANT_AGENCY_MONTHLY'),
      agency_annual: override?.lemonVariantIds?.agency_annual ?? readEnv('LEMONSQUEEZY_VARIANT_AGENCY_ANNUAL'),
    },
  };
}

export function getBillingProvidersStatus(config: BillingEnvConfig): {
  dodo: { configured: boolean; mode: 'test' | 'live' };
  lemon_squeezy: { configured: boolean };
} {
  const hasAnyDodoProduct = Object.values(config.dodoProductIds ?? {}).some(Boolean);
  const hasAnyLemonVariant = Object.values(config.lemonVariantIds ?? {}).some(Boolean);
  return {
    dodo: {
      configured: Boolean(config.dodoApiKey && hasAnyDodoProduct),
      mode: config.dodoEnv === 'live' ? 'live' : 'test',
    },
    lemon_squeezy: {
      configured: Boolean(config.lemonApiKey && config.lemonStoreId && hasAnyLemonVariant),
    },
  };
}

// ---------------------------------------------------------------------------
// Web Crypto Timing-Safe Helpers
// ---------------------------------------------------------------------------
function constantTimeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Dodo Payments (Checkout, Portal, Standard Webhooks Verification)
// ---------------------------------------------------------------------------
export function getDodoBaseUrl(config: BillingEnvConfig): string {
  if (config.dodoEnv === 'live' || config.dodoApiKey?.startsWith('dodo_live_')) {
    return 'https://live.dodopayments.com';
  }
  return 'https://test.dodopayments.com';
}

export async function verifyDodoWebhookSignature(params: {
  rawBody: string;
  webhookId: string;
  webhookTimestamp: string;
  webhookSignature: string;
  secret: string;
  nowSeconds?: number;
}): Promise<boolean> {
  const { rawBody, webhookId, webhookTimestamp, webhookSignature, secret } = params;
  if (!rawBody || !webhookId || !webhookTimestamp || !webhookSignature || !secret) {
    return false;
  }

  const ts = Number(webhookTimestamp);
  const nowSec = params.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (!Number.isFinite(ts) || Math.abs(nowSec - ts) > 300) {
    return false;
  }

  const cleanSecret = secret.startsWith('whsec_') ? secret.slice(6) : secret;
  let secretBytes: Uint8Array;
  try {
    secretBytes = base64ToBytes(cleanSecret);
  } catch {
    secretBytes = new TextEncoder().encode(cleanSecret);
  }

  const key = await crypto.subtle.importKey(
    'raw',
    secretBytes as unknown as BufferSource,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signedContent = `${webhookId}.${webhookTimestamp}.${rawBody}`;
  const mac = new Uint8Array(
    await crypto.subtle.sign(
      'HMAC',
      key,
      new TextEncoder().encode(signedContent) as unknown as BufferSource
    )
  );
  const expectedB64 = bytesToBase64(mac);
  const expectedBytes = new TextEncoder().encode(expectedB64);

  // Standard Webhooks header may contain space-delimited entries like "v1,<sig> v1,<sig2>"
  const candidates = webhookSignature.split(/\s+/).filter(Boolean);
  for (const candidate of candidates) {
    const [version, sig] = candidate.split(',', 2);
    if (version !== 'v1' || !sig) continue;
    const sigBytes = new TextEncoder().encode(sig);
    if (constantTimeEqualBytes(expectedBytes, sigBytes)) {
      return true;
    }
  }
  return false;
}

export async function createDodoCheckoutSession(params: {
  config: BillingEnvConfig;
  uid: string;
  email: string;
  name: string;
  planId: Exclude<PlanTierId, 'free'>;
  billingCycle: BillingCycleId;
  returnUrl: string;
  fetchFn?: typeof fetch;
}): Promise<{ checkoutUrl: string; sessionId: string }> {
  const { config, uid, email, name, planId, billingCycle, returnUrl } = params;
  const keyName = `${planId}_${billingCycle}` as const;
  const productId = config.dodoProductIds?.[keyName];
  if (!config.dodoApiKey || !productId) {
    throw new Error(
      `Dodo Payments is not configured for ${planId} (${billingCycle}). Add DODO_PAYMENTS_API_KEY and DODO_PRODUCT_${planId.toUpperCase()}_${billingCycle.toUpperCase()}.`
    );
  }

  const fetchFn = params.fetchFn ?? fetch;
  const res = await fetchFn(`${getDodoBaseUrl(config)}/checkouts`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.dodoApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      product_cart: [{ product_id: productId, quantity: 1 }],
      customer: {
        email,
        name: name || email.split('@')[0] || 'RankSignal User',
      },
      return_url: returnUrl,
      metadata: {
        uid,
        planId,
        billingCycle,
      },
    }),
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const errMsg =
      typeof data.message === 'string'
        ? data.message
        : `Dodo Payments checkout error (${res.status}).`;
    throw new Error(errMsg);
  }

  const checkoutUrl = String(data.checkout_url ?? data.url ?? '');
  const sessionId = String(data.session_id ?? data.id ?? '');
  if (!checkoutUrl) {
    throw new Error('Dodo Payments did not return a checkout URL.');
  }

  return { checkoutUrl, sessionId };
}

export async function createDodoPortalSession(params: {
  config: BillingEnvConfig;
  customerId: string;
  returnUrl?: string;
  fetchFn?: typeof fetch;
}): Promise<string> {
  const { config, customerId, returnUrl } = params;
  if (!config.dodoApiKey || !customerId) {
    throw new Error('Missing Dodo Payments API key or customer ID.');
  }
  const fetchFn = params.fetchFn ?? fetch;
  const res = await fetchFn(
    `${getDodoBaseUrl(config)}/customers/${encodeURIComponent(customerId)}/customer-portal/sessions`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.dodoApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(returnUrl ? { return_url: returnUrl } : {}),
    }
  );
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || typeof data.link !== 'string') {
    throw new Error('Unable to open Dodo Payments customer portal.');
  }
  return data.link;
}

export function resolvePlanFromDodoProductId(
  productId: string | undefined,
  config: BillingEnvConfig
): { planId: PlanTierId; billingCycle: BillingCycleId } | null {
  if (!productId) return null;
  for (const [k, v] of Object.entries(config.dodoProductIds ?? {})) {
    if (v && v === productId) {
      const [planId, billingCycle] = k.split('_') as [PlanTierId, BillingCycleId];
      return { planId, billingCycle };
    }
  }
  return null;
}

export function parseDodoWebhookEvent(
  payload: Record<string, unknown>,
  config: BillingEnvConfig
): BillingEntitlementRecord | null {
  const eventType = String(payload.type ?? '');
  const data = (payload.data ?? {}) as Record<string, unknown>;
  const metadata = (data.metadata ?? {}) as Record<string, unknown>;
  const customer = (data.customer ?? {}) as Record<string, unknown>;

  const uid = typeof metadata.uid === 'string' ? metadata.uid.trim() : '';
  if (!uid) return null;

  const matchedProduct = resolvePlanFromDodoProductId(
    typeof data.product_id === 'string' ? data.product_id : undefined,
    config
  );
  const planId = matchedProduct?.planId ?? normalizePlanTier(metadata.planId);
  const billingCycle = matchedProduct?.billingCycle ?? normalizeBillingCycle(metadata.billingCycle);

  const isRevoke =
    eventType === 'subscription.cancelled' ||
    eventType === 'subscription.expired' ||
    eventType === 'subscription.failed' ||
    eventType === 'payment.failed';

  const isOnHold = eventType === 'subscription.on_hold';

  const isActivate =
    eventType === 'subscription.active' ||
    eventType === 'subscription.renewed' ||
    eventType === 'payment.succeeded';

  if (!isActivate && !isRevoke && !isOnHold) {
    return null;
  }

  return {
    uid,
    email: typeof customer.email === 'string' ? customer.email : undefined,
    planId: isRevoke ? 'free' : planId,
    billingCycle,
    provider: 'dodo',
    status: isRevoke ? 'expired' : isOnHold ? 'on_hold' : 'active',
    customerId:
      typeof customer.customer_id === 'string'
        ? customer.customer_id
        : typeof data.customer_id === 'string'
        ? data.customer_id
        : undefined,
    subscriptionId:
      typeof data.subscription_id === 'string'
        ? data.subscription_id
        : typeof data.payment_id === 'string'
        ? data.payment_id
        : undefined,
    updatedAt: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Lemon Squeezy (Checkout, Portal, X-Signature Verification)
// ---------------------------------------------------------------------------
export async function verifyLemonSqueezyWebhookSignature(params: {
  rawBody: string;
  signatureHeader: string;
  secret: string;
}): Promise<boolean> {
  const { rawBody, signatureHeader, secret } = params;
  if (!rawBody || !signatureHeader || !secret) return false;

  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret) as unknown as BufferSource,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const mac = new Uint8Array(
    await crypto.subtle.sign(
      'HMAC',
      key,
      new TextEncoder().encode(rawBody) as unknown as BufferSource
    )
  );
  const expectedHex = bytesToHex(mac);
  return constantTimeEqualBytes(
    new TextEncoder().encode(expectedHex),
    new TextEncoder().encode(signatureHeader.trim().toLowerCase())
  );
}

export async function createLemonSqueezyCheckoutSession(params: {
  config: BillingEnvConfig;
  uid: string;
  email: string;
  name: string;
  planId: Exclude<PlanTierId, 'free'>;
  billingCycle: BillingCycleId;
  returnUrl: string;
  fetchFn?: typeof fetch;
}): Promise<{ checkoutUrl: string; sessionId: string }> {
  const { config, uid, email, name, planId, billingCycle, returnUrl } = params;
  const keyName = `${planId}_${billingCycle}` as const;
  const variantId = config.lemonVariantIds?.[keyName];
  if (!config.lemonApiKey || !config.lemonStoreId || !variantId) {
    throw new Error(
      `Lemon Squeezy is not configured for ${planId} (${billingCycle}). Add LEMONSQUEEZY_API_KEY, LEMONSQUEEZY_STORE_ID, and LEMONSQUEEZY_VARIANT_${planId.toUpperCase()}_${billingCycle.toUpperCase()}.`
    );
  }

  const fetchFn = params.fetchFn ?? fetch;
  const res = await fetchFn('https://api.lemonsqueezy.com/v1/checkouts', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.lemonApiKey}`,
      Accept: 'application/vnd.api+json',
      'Content-Type': 'application/vnd.api+json',
    },
    body: JSON.stringify({
      data: {
        type: 'checkouts',
        attributes: {
          product_options: {
            redirect_url: returnUrl,
          },
          checkout_data: {
            email,
            name: name || email.split('@')[0] || 'RankSignal User',
            custom: {
              uid,
              planId,
              billingCycle,
            },
          },
        },
        relationships: {
          store: {
            data: { type: 'stores', id: String(config.lemonStoreId) },
          },
          variant: {
            data: { type: 'variants', id: String(variantId) },
          },
        },
      },
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    data?: { id?: string; attributes?: { url?: string } };
    errors?: { detail?: string }[];
  };
  if (!res.ok || !data?.data?.attributes?.url) {
    const detail = data?.errors?.[0]?.detail;
    throw new Error(detail || `Lemon Squeezy checkout error (${res.status}).`);
  }

  return {
    checkoutUrl: data.data.attributes.url,
    sessionId: String(data.data.id ?? ''),
  };
}

export async function fetchLemonSqueezyPortalUrl(params: {
  config: BillingEnvConfig;
  subscriptionId: string;
  fetchFn?: typeof fetch;
}): Promise<string> {
  const { config, subscriptionId } = params;
  if (!config.lemonApiKey || !subscriptionId) {
    throw new Error('Missing Lemon Squeezy API key or subscription ID.');
  }
  const fetchFn = params.fetchFn ?? fetch;
  const res = await fetchFn(
    `https://api.lemonsqueezy.com/v1/subscriptions/${encodeURIComponent(subscriptionId)}`,
    {
      headers: {
        Authorization: `Bearer ${config.lemonApiKey}`,
        Accept: 'application/vnd.api+json',
      },
    }
  );
  const data = (await res.json().catch(() => ({}))) as {
    data?: { attributes?: { urls?: { customer_portal?: string } } };
  };
  const portalUrl = data?.data?.attributes?.urls?.customer_portal;
  if (!res.ok || !portalUrl) {
    throw new Error('Unable to load Lemon Squeezy customer portal URL.');
  }
  return portalUrl;
}

export function resolvePlanFromLemonVariantId(
  variantId: string | number | undefined,
  config: BillingEnvConfig
): { planId: PlanTierId; billingCycle: BillingCycleId } | null {
  if (variantId === undefined || variantId === null) return null;
  const target = String(variantId);
  for (const [k, v] of Object.entries(config.lemonVariantIds ?? {})) {
    if (v && v === target) {
      const [planId, billingCycle] = k.split('_') as [PlanTierId, BillingCycleId];
      return { planId, billingCycle };
    }
  }
  return null;
}

export function parseLemonSqueezyWebhookEvent(
  payload: Record<string, unknown>,
  config: BillingEnvConfig
): BillingEntitlementRecord | null {
  const meta = (payload.meta ?? {}) as Record<string, unknown>;
  const customData = (meta.custom_data ?? {}) as Record<string, unknown>;
  const eventName = String(meta.event_name ?? '');
  const data = (payload.data ?? {}) as Record<string, unknown>;
  const attributes = (data.attributes ?? {}) as Record<string, unknown>;

  const uid = typeof customData.uid === 'string' ? customData.uid.trim() : '';
  if (!uid) return null;

  const matchedVariant = resolvePlanFromLemonVariantId(
    attributes.variant_id as string | number | undefined,
    config
  );
  const planId = matchedVariant?.planId ?? normalizePlanTier(customData.planId);
  const billingCycle =
    matchedVariant?.billingCycle ?? normalizeBillingCycle(customData.billingCycle);

  const subStatus = String(attributes.status ?? '').toLowerCase();
  const isExpiredOrRevoked =
    eventName === 'subscription_expired' ||
    subStatus === 'expired' ||
    subStatus === 'unpaid';

  const isActivate =
    eventName === 'subscription_created' ||
    eventName === 'subscription_updated' ||
    eventName === 'subscription_resumed' ||
    eventName === 'subscription_payment_success' ||
    eventName === 'order_created';

  const isCancelled = eventName === 'subscription_cancelled' || subStatus === 'cancelled';

  if (!isActivate && !isExpiredOrRevoked && !isCancelled) {
    return null;
  }

  return {
    uid,
    email: typeof attributes.user_email === 'string' ? attributes.user_email : undefined,
    planId: isExpiredOrRevoked ? 'free' : planId,
    billingCycle,
    provider: 'lemon_squeezy',
    status: isExpiredOrRevoked ? 'expired' : isCancelled ? 'cancelled' : 'active',
    customerId:
      attributes.customer_id !== undefined ? String(attributes.customer_id) : undefined,
    subscriptionId: data.id !== undefined ? String(data.id) : undefined,
    updatedAt: new Date().toISOString(),
  };
}
