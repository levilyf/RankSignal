import type { KvLike, PlanTierId } from './billing.ts';

export const DEFAULT_RESEND_FROM_EMAIL = 'RankSignal <onboarding@resend.dev>';
const RESEND_API_ENDPOINT = 'https://api.resend.com/emails';
const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const OTP_RESEND_COOLDOWN_MS = 30 * 1000; // 30 seconds
const OTP_MAX_ATTEMPTS = 5;

export interface EmailEnvConfig {
  resendApiKey?: string;
  resendFromEmail?: string;
  resendReplyTo?: string;
  appUrl?: string;
}

export interface NotificationPreferencesRecord {
  uid: string;
  weeklyDigest: boolean;
  displacementAlerts: boolean;
  newCitations: boolean;
  productUpdates: boolean;
  timezone?: string;
  updatedAt: string;
}

export interface StoredOtpChallenge {
  uid: string;
  email: string;
  salt: string;
  codeHash: string;
  attempts: number;
  maxAttempts: number;
  createdAtMs: number;
  expiresAtMs: number;
}

const memoryOtpChallenges = new Map<string, StoredOtpChallenge>();
const memoryWelcomeSent = new Set<string>();
const memoryNotifPrefs = new Map<string, NotificationPreferencesRecord>();

function readEnvString(key: string): string | undefined {
  if (typeof process !== 'undefined' && process?.env && typeof process.env[key] === 'string') {
    const trimmed = process.env[key]!.trim();
    return trimmed || undefined;
  }
  return undefined;
}

export function resolveEmailConfig(overrides?: Partial<EmailEnvConfig>): EmailEnvConfig {
  const fromCandidate = overrides?.resendFromEmail ?? readEnvString('RESEND_FROM_EMAIL');
  const replyCandidate = overrides?.resendReplyTo ?? readEnvString('RESEND_REPLY_TO');

  return {
    resendApiKey: (overrides?.resendApiKey ?? readEnvString('RESEND_API_KEY'))?.trim() || undefined,
    resendFromEmail: sanitizeHeaderText(fromCandidate || DEFAULT_RESEND_FROM_EMAIL, 160) || DEFAULT_RESEND_FROM_EMAIL,
    resendReplyTo: replyCandidate ? sanitizeHeaderText(replyCandidate, 160) : undefined,
    appUrl: (overrides?.appUrl ?? readEnvString('APP_URL'))?.trim() || undefined,
  };
}

export function isResendConfigured(config: EmailEnvConfig): boolean {
  return Boolean(config.resendApiKey && config.resendFromEmail);
}

export function sanitizeHeaderText(value: string, maxLen = 160): string {
  return value.replace(/[\r\n\u0000-\u001F\u007F]+/g, ' ').trim().slice(0, maxLen);
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function maskEmailAddress(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return email;
  if (local.length <= 2) return `${local[0] ?? '*'}*@${domain}`;
  return `${local[0]}${'*'.repeat(Math.min(5, local.length - 2))}${local[local.length - 1]}@${domain}`;
}

export function generateNumericOtpCode(): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(arr[0] % 1_000_000).padStart(6, '0');
}

function generateRandomHex(bytes = 16): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function hashOtpCode(params: {
  uid: string;
  salt: string;
  code: string;
}): Promise<string> {
  return sha256Hex(`ranksignal-otp:v1:${params.uid}:${params.salt}:${params.code}`);
}

export async function getOtpChallenge(
  uid: string,
  kv?: KvLike
): Promise<StoredOtpChallenge | null> {
  if (kv) {
    const raw = await kv.get(`auth:otp:${uid}`);
    if (raw) {
      try {
        return JSON.parse(raw) as StoredOtpChallenge;
      } catch {
        return null;
      }
    }
  }
  return memoryOtpChallenges.get(uid) ?? null;
}

export async function saveOtpChallenge(
  challenge: StoredOtpChallenge,
  kv?: KvLike
): Promise<void> {
  memoryOtpChallenges.set(challenge.uid, challenge);
  if (kv) {
    await kv.put(`auth:otp:${challenge.uid}`, JSON.stringify(challenge), {
      expirationTtl: Math.ceil(OTP_TTL_MS / 1000) + 60,
    });
  }
}

export async function clearOtpChallenge(uid: string, kv?: KvLike): Promise<void> {
  memoryOtpChallenges.delete(uid);
  if (kv?.delete) {
    await kv.delete(`auth:otp:${uid}`);
  } else if (kv) {
    await kv.put(`auth:otp:${uid}`, '', { expirationTtl: 1 });
  }
}

export async function createOtpChallengeForUser(params: {
  uid: string;
  email: string;
  kv?: KvLike;
  nowMs?: number;
}): Promise<
  | { ok: true; code: string; expiresInSeconds: number }
  | { ok: false; code: 'OTP_COOLDOWN'; retryAfterSeconds: number }
> {
  const nowMs = params.nowMs ?? Date.now();
  const existing = await getOtpChallenge(params.uid, params.kv);
  if (existing && nowMs - existing.createdAtMs < OTP_RESEND_COOLDOWN_MS) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((OTP_RESEND_COOLDOWN_MS - (nowMs - existing.createdAtMs)) / 1000)
    );
    return { ok: false, code: 'OTP_COOLDOWN', retryAfterSeconds };
  }

  const code = generateNumericOtpCode();
  const salt = generateRandomHex(16);
  const codeHash = await hashOtpCode({ uid: params.uid, salt, code });

  const challenge: StoredOtpChallenge = {
    uid: params.uid,
    email: params.email.trim().toLowerCase(),
    salt,
    codeHash,
    attempts: 0,
    maxAttempts: OTP_MAX_ATTEMPTS,
    createdAtMs: nowMs,
    expiresAtMs: nowMs + OTP_TTL_MS,
  };

  await saveOtpChallenge(challenge, params.kv);
  return { ok: true, code, expiresInSeconds: Math.floor(OTP_TTL_MS / 1000) };
}

export async function verifyOtpChallengeForUser(params: {
  uid: string;
  submittedCode: string;
  kv?: KvLike;
  nowMs?: number;
}): Promise<
  | { ok: true }
  | { ok: false; code: 'OTP_NOT_FOUND' | 'OTP_EXPIRED' | 'OTP_TOO_MANY_ATTEMPTS' | 'OTP_INVALID'; message: string; remainingAttempts?: number }
> {
  const nowMs = params.nowMs ?? Date.now();
  const cleaned = params.submittedCode.trim();
  if (!/^\d{6}$/.test(cleaned)) {
    return {
      ok: false,
      code: 'OTP_INVALID',
      message: 'Enter the 6-digit numeric verification code from your email.',
    };
  }

  const challenge = await getOtpChallenge(params.uid, params.kv);
  if (!challenge || !challenge.codeHash) {
    return {
      ok: false,
      code: 'OTP_NOT_FOUND',
      message: 'No active login code found. Request a new 6-digit code.',
    };
  }

  if (nowMs > challenge.expiresAtMs) {
    await clearOtpChallenge(params.uid, params.kv);
    return {
      ok: false,
      code: 'OTP_EXPIRED',
      message: 'This 6-digit code has expired. Request a new code.',
    };
  }

  if (challenge.attempts >= challenge.maxAttempts) {
    await clearOtpChallenge(params.uid, params.kv);
    return {
      ok: false,
      code: 'OTP_TOO_MANY_ATTEMPTS',
      message: 'Too many incorrect attempts. Request a fresh 6-digit code.',
    };
  }

  const submittedHash = await hashOtpCode({
    uid: params.uid,
    salt: challenge.salt,
    code: cleaned,
  });

  if (!timingSafeEqualHex(submittedHash, challenge.codeHash)) {
    const nextAttempts = challenge.attempts + 1;
    const remainingAttempts = Math.max(0, challenge.maxAttempts - nextAttempts);
    if (remainingAttempts <= 0) {
      await clearOtpChallenge(params.uid, params.kv);
      return {
        ok: false,
        code: 'OTP_TOO_MANY_ATTEMPTS',
        message: 'Too many incorrect attempts. Request a fresh 6-digit code.',
        remainingAttempts: 0,
      };
    }

    await saveOtpChallenge({ ...challenge, attempts: nextAttempts }, params.kv);
    return {
      ok: false,
      code: 'OTP_INVALID',
      message: `Incorrect verification code. ${remainingAttempts} attempt${remainingAttempts === 1 ? '' : 's'} remaining.`,
      remainingAttempts,
    };
  }

  await clearOtpChallenge(params.uid, params.kv);
  return { ok: true };
}

export async function hasWelcomeEmailBeenSent(uid: string, kv?: KvLike): Promise<boolean> {
  if (memoryWelcomeSent.has(uid)) return true;
  if (kv) {
    const val = await kv.get(`email:welcome_sent:${uid}`);
    if (val) {
      memoryWelcomeSent.add(uid);
      return true;
    }
  }
  return false;
}

export async function markWelcomeEmailSent(uid: string, kv?: KvLike): Promise<void> {
  memoryWelcomeSent.add(uid);
  if (kv) {
    await kv.put(`email:welcome_sent:${uid}`, new Date().toISOString());
  }
}

export async function getNotificationPreferences(
  uid: string,
  kv?: KvLike
): Promise<NotificationPreferencesRecord> {
  if (kv) {
    const raw = await kv.get(`email:prefs:${uid}`);
    if (raw) {
      try {
        return JSON.parse(raw) as NotificationPreferencesRecord;
      } catch {
        // Fallback below
      }
    }
  }
  return (
    memoryNotifPrefs.get(uid) ?? {
      uid,
      weeklyDigest: true,
      displacementAlerts: true,
      newCitations: true,
      productUpdates: false,
      timezone: 'UTC',
      updatedAt: new Date(0).toISOString(),
    }
  );
}

export async function saveNotificationPreferences(
  record: NotificationPreferencesRecord,
  kv?: KvLike
): Promise<NotificationPreferencesRecord> {
  memoryNotifPrefs.set(record.uid, record);
  if (kv) {
    await kv.put(`email:prefs:${record.uid}`, JSON.stringify(record));
  }
  return record;
}

export function resetEmailStoresForTests(): void {
  memoryOtpChallenges.clear();
  memoryWelcomeSent.clear();
  memoryNotifPrefs.clear();
}

function renderEmailShell(params: {
  eyebrow: string;
  headline: string;
  bodyHtml: string;
  ctaLabel?: string;
  ctaUrl?: string;
  footerNote?: string;
}): string {
  const safeEyebrow = escapeHtml(params.eyebrow);
  const safeHeadline = escapeHtml(params.headline);
  const safeFooter = escapeHtml(
    params.footerNote || 'RankSignal — AI Search Visibility Intelligence'
  );
  const ctaBlock =
    params.ctaLabel && params.ctaUrl && /^https?:\/\//i.test(params.ctaUrl)
      ? `<div style="margin-top:24px;">
           <a href="${escapeHtml(params.ctaUrl)}" style="display:inline-block;padding:12px 22px;background:#FF5A0A;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;border-radius:10px;">
             ${escapeHtml(params.ctaLabel)}
           </a>
         </div>`
      : '';

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:24px 12px;background:#FBF7F2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0D1520;">
  <div style="max-width:560px;margin:0 auto;background:#FFFDFB;border:1px solid #EDE4DA;border-radius:16px;padding:32px;">
    <div style="font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#D94A08;">
      ${safeEyebrow}
    </div>
    <h1 style="margin:8px 0 16px;font-size:22px;line-height:1.3;font-weight:800;color:#0D1520;">
      ${safeHeadline}
    </h1>
    <div style="font-size:14px;line-height:1.65;color:#374151;">
      ${params.bodyHtml}
    </div>
    ${ctaBlock}
    <div style="margin-top:28px;padding-top:16px;border-top:1px solid #EFE7DE;font-size:12px;color:#6B7280;">
      ${safeFooter}
    </div>
  </div>
</body>
</html>`;
}

export function buildOtpEmailPayload(params: {
  recipientEmail: string;
  code: string;
  expiresMinutes?: number;
}) {
  const expiresMinutes = params.expiresMinutes ?? 10;
  const safeCode = escapeHtml(params.code);
  const subject = `Your RankSignal sign-in code: ${sanitizeHeaderText(params.code, 12)}`;
  const html = renderEmailShell({
    eyebrow: 'RankSignal Login Security',
    headline: 'Confirm your sign-in',
    bodyHtml: `
      <p style="margin:0 0 14px;">Enter the 6-digit verification code below to finish signing in to your RankSignal workspace:</p>
      <div style="margin:18px 0;padding:18px;background:#FAF5EF;border:1px solid #EDE4DA;border-radius:12px;text-align:center;">
        <span style="font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:32px;font-weight:800;letter-spacing:8px;color:#0D1520;">${safeCode}</span>
      </div>
      <p style="margin:0;color:#5A6270;font-size:13px;">This code expires in ${expiresMinutes} minutes and can only be used once. If you didn’t request this sign-in, you can safely ignore this email.</p>
    `,
  });
  const text = `Your RankSignal sign-in code is: ${params.code}\n\nThis code expires in ${expiresMinutes} minutes. If you didn't request this sign-in, you can ignore this email.`;
  return { to: params.recipientEmail, subject, html, text };
}

export function buildWelcomeEmailPayload(params: {
  recipientEmail: string;
  userName?: string;
  workspaceName?: string;
  appUrl?: string;
}) {
  const displayName = params.userName?.trim() || 'there';
  const safeWorkspace = escapeHtml(params.workspaceName?.trim() || 'your workspace');
  const subject = 'Welcome to RankSignal — your AI search workspace is ready';
  const html = renderEmailShell({
    eyebrow: 'Welcome to RankSignal',
    headline: `Welcome aboard, ${displayName}`,
    bodyHtml: `
      <p style="margin:0 0 12px;">Your cloud workspace (<strong>${safeWorkspace}</strong>) is ready on the Free plan with <strong>15 monthly live AI checks</strong> included.</p>
      <ul style="margin:12px 0;padding-left:18px;color:#374151;">
        <li style="margin-bottom:6px;">Run live brand checks across Nemotron, MiniMax, DeepSeek R1, and Gemini (Starter+).</li>
        <li style="margin-bottom:6px;">Track competitor mention share and third-party citation domains like G2 and Forbes Advisor.</li>
        <li>Manage alert digests anytime in <strong>Settings → Notifications</strong>.</li>
      </ul>
    `,
    ctaLabel: 'Open RankSignal Workspace',
    ctaUrl: params.appUrl ? `${params.appUrl.replace(/\/+$/, '')}/#/app/overview` : undefined,
  });
  const text = `Welcome to RankSignal!\n\nYour workspace (${params.workspaceName || 'RankSignal'}) is live with 15 monthly free AI checks.\nOpen your workspace: ${params.appUrl || 'RankSignal'}`;
  return { to: params.recipientEmail, subject, html, text };
}

export function buildPlanActivatedEmailPayload(params: {
  recipientEmail: string;
  planId: PlanTierId;
  billingCycle: 'monthly' | 'annual';
  providerLabel: string;
  appUrl?: string;
}) {
  const planTitle = params.planId.charAt(0).toUpperCase() + params.planId.slice(1);
  const safePlan = escapeHtml(planTitle);
  const safeProvider = escapeHtml(params.providerLabel);
  const cycleLabel = params.billingCycle === 'annual' ? 'Annual' : 'Monthly';
  const subject = `RankSignal ${sanitizeHeaderText(planTitle, 20)} plan activated`;
  const html = renderEmailShell({
    eyebrow: 'Billing & Plan Confirmation',
    headline: `Your ${planTitle} plan is active`,
    bodyHtml: `
      <p style="margin:0 0 12px;">Thanks for upgrading! Your workspace has been activated on the <strong>${safePlan} (${cycleLabel})</strong> tier via ${safeProvider}.</p>
      <p style="margin:0;">Web-grounded Gemini Search checks, automated monitoring limits, and CSV/JSON exports are now unlocked in your account.</p>
    `,
    ctaLabel: 'Manage Subscription',
    ctaUrl: params.appUrl ? `${params.appUrl.replace(/\/+$/, '')}/#/app/settings` : undefined,
  });
  const text = `Your RankSignal ${planTitle} (${cycleLabel}) plan is now active via ${params.providerLabel}.`;
  return { to: params.recipientEmail, subject, html, text };
}

export function buildVisibilityDigestEmailPayload(params: {
  recipientEmail: string;
  brandName: string;
  domain: string;
  visibilityScore: number;
  mentionRate: number;
  shareOfVoice: number;
  topCompetitor?: string;
  appUrl?: string;
}) {
  const cleanBrand = sanitizeHeaderText(params.brandName || 'Your brand', 80);
  const safeDomain = escapeHtml(params.domain || 'yourdomain.com');
  const safeTopComp = escapeHtml(params.topCompetitor || 'Category leaders');
  const subject = `RankSignal Daily Visibility Update: ${cleanBrand} (${Math.round(params.visibilityScore)}/100)`;
  const html = renderEmailShell({
    eyebrow: 'Daily AI Visibility Digest',
    headline: `${cleanBrand} visibility snapshot`,
    bodyHtml: `
      <p style="margin:0 0 14px;">Here is your latest AI search visibility summary for <strong>${safeDomain}</strong>:</p>
      <table role="presentation" style="width:100%;border-collapse:collapse;background:#FAF5EF;border:1px solid #EDE4DA;border-radius:12px;">
        <tr>
          <td style="padding:12px 14px;border-bottom:1px solid #EDE4DA;font-size:13px;color:#5A6270;">Visibility Score</td>
          <td style="padding:12px 14px;border-bottom:1px solid #EDE4DA;font-size:14px;font-weight:700;text-align:right;">${Math.round(params.visibilityScore)} / 100</td>
        </tr>
        <tr>
          <td style="padding:12px 14px;border-bottom:1px solid #EDE4DA;font-size:13px;color:#5A6270;">Mention Rate</td>
          <td style="padding:12px 14px;border-bottom:1px solid #EDE4DA;font-size:14px;font-weight:700;text-align:right;">${Math.round(params.mentionRate)}%</td>
        </tr>
        <tr>
          <td style="padding:12px 14px;border-bottom:1px solid #EDE4DA;font-size:13px;color:#5A6270;">Share of Voice</td>
          <td style="padding:12px 14px;border-bottom:1px solid #EDE4DA;font-size:14px;font-weight:700;text-align:right;">${Number(params.shareOfVoice).toFixed(1)}%</td>
        </tr>
        <tr>
          <td style="padding:12px 14px;font-size:13px;color:#5A6270;">Primary Rival</td>
          <td style="padding:12px 14px;font-size:14px;font-weight:700;text-align:right;">${safeTopComp}</td>
        </tr>
      </table>
    `,
    ctaLabel: 'Inspect Full Report',
    ctaUrl: params.appUrl ? `${params.appUrl.replace(/\/+$/, '')}/#/app/reports` : undefined,
    footerNote: 'You can change digest and displacement alert preferences in Settings → Notifications.',
  });
  const text = `${cleanBrand} (${params.domain}) AI Visibility Update:\n- Visibility Score: ${Math.round(params.visibilityScore)}/100\n- Mention Rate: ${Math.round(params.mentionRate)}%\n- Share of Voice: ${Number(params.shareOfVoice).toFixed(1)}%\n- Primary Rival: ${params.topCompetitor || 'Category leaders'}`;
  return { to: params.recipientEmail, subject, html, text };
}

export function buildAdminUpdateEmailPayload(params: {
  recipientEmail: string;
  subject: string;
  message: string;
  appUrl?: string;
}) {
  const cleanSubject = sanitizeHeaderText(params.subject, 140) || 'RankSignal Workspace Update';
  const safeParagraphs = params.message
    .trim()
    .slice(0, 4000)
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 12px;">${escapeHtml(p).replace(/\n/g, '<br>')}</p>`)
    .join('');

  const html = renderEmailShell({
    eyebrow: 'RankSignal Product & Account Update',
    headline: cleanSubject,
    bodyHtml: safeParagraphs || '<p style="margin:0;">You have a new update in your RankSignal workspace.</p>',
    ctaLabel: 'Open RankSignal',
    ctaUrl: params.appUrl ? `${params.appUrl.replace(/\/+$/, '')}/#/app/overview` : undefined,
  });

  return {
    to: params.recipientEmail,
    subject: cleanSubject,
    html,
    text: params.message.trim().slice(0, 4000),
  };
}

export async function sendResendEmail(params: {
  config: EmailEnvConfig;
  to: string;
  subject: string;
  html: string;
  text: string;
  fetchFn?: typeof fetch;
}): Promise<{ id: string }> {
  if (!params.config.resendApiKey) {
    throw new Error('RESEND_API_KEY is not configured on this server.');
  }

  const doFetch = params.fetchFn ?? fetch;
  const payload: Record<string, unknown> = {
    from: sanitizeHeaderText(params.config.resendFromEmail || DEFAULT_RESEND_FROM_EMAIL, 160),
    to: [params.to.trim().toLowerCase()],
    subject: sanitizeHeaderText(params.subject, 160),
    html: params.html,
    text: params.text,
  };
  if (params.config.resendReplyTo) {
    payload.reply_to = sanitizeHeaderText(params.config.resendReplyTo, 160);
  }

  const response = await doFetch(RESEND_API_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.config.resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const data = (await response.json().catch(() => ({}))) as {
    id?: string;
    message?: string;
    name?: string;
  };

  if (!response.ok || !data.id) {
    throw new Error(data.message || `Resend API error (${response.status}).`);
  }

  return { id: data.id };
}

export interface RenderedEmailSample {
  id: 'otp' | 'welcome' | 'plan_activated' | 'visibility_digest' | 'product_update';
  label: string;
  subject: string;
  html: string;
  text: string;
}

export function buildAllSampleEmails(params: {
  recipientEmail: string;
  appUrl?: string;
}): RenderedEmailSample[] {
  const otp = buildOtpEmailPayload({
    recipientEmail: params.recipientEmail,
    code: '482910',
    expiresMinutes: 10,
  });
  const welcome = buildWelcomeEmailPayload({
    recipientEmail: params.recipientEmail,
    userName: 'Rudra',
    workspaceName: "Rudra's Workspace",
    appUrl: params.appUrl,
  });
  const planActivated = buildPlanActivatedEmailPayload({
    recipientEmail: params.recipientEmail,
    planId: 'growth',
    billingCycle: 'monthly',
    providerLabel: 'Lemon Squeezy',
    appUrl: params.appUrl,
  });
  const digest = buildVisibilityDigestEmailPayload({
    recipientEmail: params.recipientEmail,
    brandName: 'RankSignal',
    domain: 'ranksignal.io',
    visibilityScore: 78,
    mentionRate: 38,
    shareOfVoice: 41.6,
    topCompetitor: 'Google',
    appUrl: params.appUrl,
  });
  const productUpdate = buildAdminUpdateEmailPayload({
    recipientEmail: params.recipientEmail,
    subject: 'New Gemini Web Search & Citation Tracking Live',
    message:
      'Hi Rudra,\n\nYour RankSignal workspace now supports live web-grounded Gemini Search tracking alongside Nemotron, MiniMax, and DeepSeek R1.\n\nOpen your dashboard to run your latest prompt checks and review updated citation sources.',
    appUrl: params.appUrl,
  });

  return [
    { id: 'otp', label: 'Login 6-Digit OTP', subject: otp.subject, html: otp.html, text: otp.text },
    { id: 'welcome', label: 'Welcome Email', subject: welcome.subject, html: welcome.html, text: welcome.text },
    {
      id: 'plan_activated',
      label: 'Plan Activated',
      subject: planActivated.subject,
      html: planActivated.html,
      text: planActivated.text,
    },
    {
      id: 'visibility_digest',
      label: 'Visibility Digest',
      subject: digest.subject,
      html: digest.html,
      text: digest.text,
    },
    {
      id: 'product_update',
      label: 'Customer Update',
      subject: productUpdate.subject,
      html: productUpdate.html,
      text: productUpdate.text,
    },
  ];
}
