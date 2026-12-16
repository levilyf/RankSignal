import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAdminUpdateEmailPayload,
  buildOtpEmailPayload,
  buildWelcomeEmailPayload,
  createOtpChallengeForUser,
  escapeHtml,
  maskEmailAddress,
  resetEmailStoresForTests,
  sendResendEmail,
  verifyOtpChallengeForUser,
} from './email.ts';

test('OTP lifecycle creates 6-digit challenge, verifies valid code once, and enforces cooldown/lockout', async () => {
  resetEmailStoresForTests();
  const baseTime = 1_700_000_000_000;

  const created = await createOtpChallengeForUser({
    uid: 'user-otp-1',
    email: 'founder@ranksignal.io',
    nowMs: baseTime,
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  assert.match(created.code, /^\d{6}$/);

  // Resend within 30s triggers cooldown
  const cooldownRes = await createOtpChallengeForUser({
    uid: 'user-otp-1',
    email: 'founder@ranksignal.io',
    nowMs: baseTime + 5_000,
  });
  assert.equal(cooldownRes.ok, false);
  if (!cooldownRes.ok) {
    assert.equal(cooldownRes.code, 'OTP_COOLDOWN');
  }

  // Wrong code decrements remaining attempts
  const wrongRes = await verifyOtpChallengeForUser({
    uid: 'user-otp-1',
    submittedCode: created.code === '000000' ? '111111' : '000000',
    nowMs: baseTime + 10_000,
  });
  assert.equal(wrongRes.ok, false);
  if (!wrongRes.ok) {
    assert.equal(wrongRes.code, 'OTP_INVALID');
    assert.equal(wrongRes.remainingAttempts, 4);
  }

  // Correct code succeeds and clears challenge (replay rejected)
  const validRes = await verifyOtpChallengeForUser({
    uid: 'user-otp-1',
    submittedCode: created.code,
    nowMs: baseTime + 15_000,
  });
  assert.equal(validRes.ok, true);

  const replayRes = await verifyOtpChallengeForUser({
    uid: 'user-otp-1',
    submittedCode: created.code,
    nowMs: baseTime + 16_000,
  });
  assert.equal(replayRes.ok, false);
  if (!replayRes.ok) {
    assert.equal(replayRes.code, 'OTP_NOT_FOUND');
  }
});

test('OTP verification expires cleanly after 10 minutes', async () => {
  resetEmailStoresForTests();
  const baseTime = 1_700_000_000_000;

  const created = await createOtpChallengeForUser({
    uid: 'user-otp-exp',
    email: 'user@company.com',
    nowMs: baseTime,
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;

  const expiredRes = await verifyOtpChallengeForUser({
    uid: 'user-otp-exp',
    submittedCode: created.code,
    nowMs: baseTime + 11 * 60 * 1000,
  });
  assert.equal(expiredRes.ok, false);
  if (!expiredRes.ok) {
    assert.equal(expiredRes.code, 'OTP_EXPIRED');
  }
});

test('Email templates escape untrusted HTML and sanitize subjects', () => {
  assert.equal(escapeHtml('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;');
  assert.equal(maskEmailAddress('rudrathod.69@gmail.com'), 'r*****9@gmail.com');

  const welcome = buildWelcomeEmailPayload({
    recipientEmail: 'user@company.com',
    userName: '<img src=x onerror=alert(1)>',
    workspaceName: 'Acme & Co',
  });
  assert.equal(welcome.html.includes('<img src=x'), false);
  assert.equal(welcome.html.includes('&lt;img src=x'), true);
  assert.equal(welcome.html.includes('Acme &amp; Co'), true);

  const adminMsg = buildAdminUpdateEmailPayload({
    recipientEmail: 'customer@company.com',
    subject: "Release Notes\r\nBcc: attacker@evil.com",
    message: '<b>New engine</b> live today.',
  });
  assert.equal(adminMsg.subject.includes('\r'), false);
  assert.equal(adminMsg.subject.includes('\n'), false);
  assert.equal(adminMsg.html.includes('<b>New engine</b>'), false);
  assert.equal(adminMsg.html.includes('&lt;b&gt;New engine&lt;/b&gt;'), true);

  const otpPayload = buildOtpEmailPayload({
    recipientEmail: 'user@company.com',
    code: '482910',
  });
  assert.equal(otpPayload.subject.includes('482910'), true);
  assert.equal(otpPayload.html.includes('482910'), true);
});

test('sendResendEmail posts Bearer authorization and JSON payload to Resend REST API', async () => {
  let capturedUrl = '';
  let capturedAuth = '';
  let capturedBody = '';

  const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    capturedUrl = String(input);
    const headers = new Headers(init?.headers);
    capturedAuth = headers.get('Authorization') || '';
    capturedBody = String(init?.body || '');
    return new Response(JSON.stringify({ id: 're_test_123' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  const result = await sendResendEmail({
    config: {
      resendApiKey: 're_secret_test_key',
      resendFromEmail: 'RankSignal <hello@ranksignal.io>',
    },
    to: 'customer@company.com',
    subject: 'Welcome to RankSignal',
    html: '<p>Hello</p>',
    text: 'Hello',
    fetchFn: mockFetch,
  });

  assert.equal(result.id, 're_test_123');
  assert.equal(capturedUrl, 'https://api.resend.com/emails');
  assert.equal(capturedAuth, 'Bearer re_secret_test_key');
  const parsed = JSON.parse(capturedBody);
  assert.equal(parsed.from, 'RankSignal <hello@ranksignal.io>');
  assert.deepEqual(parsed.to, ['customer@company.com']);
});
