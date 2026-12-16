export type PlanTierId = 'free' | 'starter' | 'growth' | 'agency';
export type BillingCycleId = 'monthly' | 'annual';
export type BillingProviderId = 'lemon_squeezy';

export interface KvLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete?(key: string): Promise<void>;
  list?(options?: { prefix?: string; limit?: number }): Promise<{ keys: { name: string }[] }>;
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
  resetAtIso?: string;
  updatedAt: string;
}

export interface BillingEnvConfig {
  appUrl?: string;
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

export const DEFAULT_FOUNDER_ADMIN_EMAIL = 'rudrathod.69@gmail.com';
const ENTITLEMENTS_INDEX_KEY = 'admin:entitlements_index';

const PAID_PLANS = new Set<Exclude<PlanTierId, 'free'>>(['starter', 'growth', 'agency']);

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

export function resolveAdminEmails(override?: string): string[] {
  const raw = (override ?? readEnv('ADMIN_EMAILS')).trim();
  const set = new Set<string>([DEFAULT_FOUNDER_ADMIN_EMAIL.toLowerCase()]);
  if (raw) {
    for (const part of raw.split(',')) {
      const cleaned = part.trim().toLowerCase();
      if (cleaned && cleaned.includes('@')) {
        set.add(cleaned);
      }
    }
  }
  return Array.from(set);
}

export function isAdminEmail(email: string | undefined, adminEmailsOverride?: string): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return resolveAdminEmails(adminEmailsOverride).includes(normalized);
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

async function addUidToEntitlementsIndex(uid: string, kv?: KvLike): Promise<void> {
  if (!kv) return;
  try {
    const raw = await kv.get(ENTITLEMENTS_INDEX_KEY);
    const list: string[] = raw ? (JSON.parse(raw) as string[]) : [];
    if (!Array.isArray(list)) return;
    if (!list.includes(uid)) {
      const next = [uid, ...list].slice(0, 250);
      await kv.put(ENTITLEMENTS_INDEX_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore KV index write failure
  }
}

export async function saveStoredEntitlement(
  record: BillingEntitlementRecord,
  kv?: KvLike
): Promise<void> {
  memoryEntitlements.set(record.uid, record);
  if (kv) {
    await kv.put(`entitlement:${record.uid}`, JSON.stringify(record));
    await addUidToEntitlementsIndex(record.uid, kv);
  }
}

export async function ensureUserEntitlementIndexed(params: {
  uid: string;
  email?: string;
  kv?: KvLike;
}): Promise<BillingEntitlementRecord> {
  const current = await getStoredEntitlement(params.uid, params.kv);
  const alreadyPersisted =
    memoryEntitlements.has(params.uid) ||
    current.updatedAt !== new Date(0).toISOString();
  const needsEmailUpdate = Boolean(params.email && !current.email);

  if (!alreadyPersisted || needsEmailUpdate) {
    const next: BillingEntitlementRecord = {
      ...current,
      uid: params.uid,
      email: params.email || current.email,
      updatedAt:
        current.updatedAt === new Date(0).toISOString()
          ? new Date().toISOString()
          : current.updatedAt,
    };
    await saveStoredEntitlement(next, params.kv);
    return next;
  }
  return current;
}

export async function listAllStoredEntitlements(
  kv?: KvLike
): Promise<BillingEntitlementRecord[]> {
  const byUid = new Map<string, BillingEntitlementRecord>();
  for (const [uid, record] of memoryEntitlements.entries()) {
    byUid.set(uid, record);
  }

  if (kv) {
    const uids = new Set<string>();
    try {
      if (typeof kv.list === 'function') {
        const listed = await kv.list({ prefix: 'entitlement:', limit: 250 });
        for (const item of listed.keys ?? []) {
          if (item.name.startsWith('entitlement:')) {
            uids.add(item.name.slice('entitlement:'.length));
          }
        }
      }
      const indexRaw = await kv.get(ENTITLEMENTS_INDEX_KEY);
      if (indexRaw) {
        const parsed = JSON.parse(indexRaw) as string[];
        if (Array.isArray(parsed)) {
          for (const id of parsed) {
            if (typeof id === 'string' && id) uids.add(id);
          }
        }
      }
    } catch {
      // Fall back cleanly to memory entries
    }

    for (const uid of uids) {
      if (!byUid.has(uid)) {
        const rec = await getStoredEntitlement(uid, kv);
        if (rec.updatedAt !== new Date(0).toISOString()) {
          byUid.set(uid, rec);
        }
      }
    }
  }

  return Array.from(byUid.values()).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt)
  );
}

export async function getMonthlyUsageRecord(
  uid: string,
  kv?: KvLike,
  now = new Date()
): Promise<MonthlyUsageRecord> {
  const monthKey = getCurrentMonthKey(now);
  const storageKey = `usage:${uid}:${monthKey}`;
  if (kv) {
    try {
      const raw = await kv.get(storageKey);
      if (raw) {
        return JSON.parse(raw) as MonthlyUsageRecord;
      }
    } catch {
      // Fall back to memory store
    }
  }

  const memoryKey = `${uid}:${monthKey}`;
  return (
    memoryMonthlyUsage.get(memoryKey) ?? {
      monthKey,
      count: 0,
      resetAtIso: getMonthStartIso(now),
      updatedAt: new Date(0).toISOString(),
    }
  );
}

export async function getMonthlyUsageCount(
  uid: string,
  kv?: KvLike,
  now = new Date()
): Promise<number> {
  const rec = await getMonthlyUsageRecord(uid, kv, now);
  return rec.count;
}

export async function incrementMonthlyUsageCount(
  uid: string,
  currentCount: number,
  kv?: KvLike,
  now = new Date()
): Promise<number> {
  const monthKey = getCurrentMonthKey(now);
  const storageKey = `usage:${uid}:${monthKey}`;
  const memoryKey = `${uid}:${monthKey}`;
  const nextCount = currentCount + 1;

  const payload: MonthlyUsageRecord = {
    monthKey,
    count: nextCount,
    resetAtIso: getMonthStartIso(now),
    updatedAt: new Date().toISOString(),
  };

  memoryMonthlyUsage.set(memoryKey, payload);
  if (kv) {
    await kv.put(storageKey, JSON.stringify(payload), { expirationTtl: 60 * 60 * 24 * 45 });
  }
  return nextCount;
}

export async function resetMonthlyUsageCount(
  uid: string,
  kv?: KvLike,
  now = new Date()
): Promise<number> {
  const monthKey = getCurrentMonthKey(now);
  const storageKey = `usage:${uid}:${monthKey}`;
  const memoryKey = `${uid}:${monthKey}`;

  const payload: MonthlyUsageRecord = {
    monthKey,
    count: 0,
    resetAtIso: getMonthStartIso(now),
    updatedAt: new Date().toISOString(),
  };
  memoryMonthlyUsage.set(storageKey, payload);
  if (kv) {
    await kv.put(storageKey, JSON.stringify(payload), { expirationTtl: 60 * 60 * 24 * 45 });
  }
  return 0;
}

function readEnv(key: string): string {
  if (typeof process !== 'undefined' && process?.env && typeof process.env[key] === 'string') {
    return process.env[key]!.trim();
  }
  return '';
}

export function resolveBillingConfig(override?: Partial<BillingEnvConfig>): BillingEnvConfig {
  return {
    appUrl: (override?.appUrl ?? readEnv('APP_URL')).replace(/\/+$/, ''),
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
  lemon_squeezy: { configured: boolean };
} {
  const hasAnyLemonVariant = Object.values(config.lemonVariantIds ?? {}).some(Boolean);
  return {
    lemon_squeezy: {
      configured: Boolean(config.lemonApiKey && config.lemonStoreId && hasAnyLemonVariant),
    },
  };
}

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
