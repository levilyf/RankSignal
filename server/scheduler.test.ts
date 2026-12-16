import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getLocalClockInTimezone,
  getNextMidnightRunIso,
  isValidIanaTimezone,
  isWithinMidnightRunWindow,
  normalizeMonitoringTimezone,
  resetSchedulerStoresForTests,
  runDailyScheduledBatch,
  saveWorkspaceSchedule,
} from './scheduler.ts';
import {
  getMonthlyUsageCount,
  resetBillingStoresForTests,
  saveStoredEntitlement,
} from './billing.ts';
import { resetEmailStoresForTests, saveNotificationPreferences } from './email.ts';

test('timezone helpers normalize invalid zones and detect 12:00 AM local midnight accurately', () => {
  assert.equal(isValidIanaTimezone('America/New_York'), true);
  assert.equal(isValidIanaTimezone('Asia/Kolkata'), true);
  assert.equal(isValidIanaTimezone('Invalid/Mars_Time'), false);
  assert.equal(normalizeMonitoringTimezone('Invalid/Mars_Time'), 'UTC');

  // 2026-06-15T00:05:00Z -> 00:05 in UTC, 20:05 prior day in New York (EDT UTC-4), 05:35 in Kolkata (IST UTC+5:30)
  const utcMidnight = new Date('2026-06-15T00:05:00.000Z');
  assert.equal(isWithinMidnightRunWindow(utcMidnight, 'UTC'), true);
  assert.equal(isWithinMidnightRunWindow(utcMidnight, 'America/New_York'), false);
  assert.equal(isWithinMidnightRunWindow(utcMidnight, 'Asia/Kolkata'), false);

  // 2026-06-15T18:35:00Z -> 00:05 AM on 2026-06-16 in Asia/Kolkata (UTC+5:30)
  const istMidnight = new Date('2026-06-15T18:35:00.000Z');
  const istClock = getLocalClockInTimezone(istMidnight, 'Asia/Kolkata');
  assert.equal(istClock.localDate, '2026-06-16');
  assert.equal(istClock.hour, 0);
  assert.equal(istClock.minute, 5);
  assert.equal(isWithinMidnightRunWindow(istMidnight, 'Asia/Kolkata'), true);

  // Next midnight run ISO is always strictly in the future within ~25 hours
  const nextRunIso = getNextMidnightRunIso(utcMidnight, 'America/New_York');
  const deltaHours = (Date.parse(nextRunIso) - utcMidnight.getTime()) / (60 * 60 * 1000);
  assert.ok(deltaHours > 0 && deltaHours <= 25);
});

test('runDailyScheduledBatch enforces paid plan, 12 AM timezone window, per-day idempotency, quota, and daily digest email', async () => {
  resetSchedulerStoresForTests();
  resetBillingStoresForTests();
  resetEmailStoresForTests();

  const kvStore = new Map<string, string>();
  const mockKv = {
    async get(key: string) {
      return kvStore.get(key) ?? null;
    },
    async put(key: string, value: string) {
      kvStore.set(key, value);
    },
    async list(options?: { prefix?: string }) {
      const prefix = options?.prefix ?? '';
      return {
        keys: Array.from(kvStore.keys())
          .filter((k) => k.startsWith(prefix))
          .map((name) => ({ name })),
      };
    },
  };

  // Free user should always be skipped
  await saveStoredEntitlement(
    {
      uid: 'free-user',
      email: 'free@example.com',
      planId: 'free',
      billingCycle: 'monthly',
      status: 'free',
      updatedAt: new Date().toISOString(),
    },
    mockKv
  );
  await saveWorkspaceSchedule(
    {
      uid: 'free-user',
      email: 'free@example.com',
      brandName: 'FreeBrand',
      domain: 'freebrand.io',
      competitors: [],
      activePrompts: [{ id: 'p1', prompt: 'best AI visibility tools' }],
      timezone: 'UTC',
      runHourLocal: 0,
      updatedAt: new Date().toISOString(),
    },
    mockKv
  );

  // Paid Starter user in America/New_York (EDT UTC-4 in July -> 04:05 UTC = 00:05 EDT)
  await saveStoredEntitlement(
    {
      uid: 'starter-user',
      email: 'founder@acme.io',
      planId: 'starter',
      billingCycle: 'monthly',
      status: 'active',
      updatedAt: new Date().toISOString(),
    },
    mockKv
  );
  await saveNotificationPreferences(
    {
      uid: 'starter-user',
      weeklyDigest: true,
      displacementAlerts: true,
      newCitations: true,
      productUpdates: false,
      timezone: 'America/New_York',
      updatedAt: new Date().toISOString(),
    },
    mockKv
  );
  await saveWorkspaceSchedule(
    {
      uid: 'starter-user',
      email: 'founder@acme.io',
      brandName: 'Acme',
      domain: 'acme.io',
      competitors: ['RivalOne'],
      activePrompts: [
        { id: 'p1', prompt: 'best analytics software 2026', preferredEngine: 'gemini' },
        { id: 'p2', prompt: 'acme vs rivalone comparison', preferredEngine: 'gemini' },
      ],
      timezone: 'America/New_York',
      runHourLocal: 0,
      updatedAt: new Date().toISOString(),
    },
    mockKv
  );

  const sentEmails: { to: string[]; subject: string }[] = [];
  const mockFetch: typeof fetch = async (_input, init) => {
    const parsed = JSON.parse(String(init?.body ?? '{}')) as {
      to: string[];
      subject: string;
    };
    sentEmails.push(parsed);
    return new Response(JSON.stringify({ id: 'resend-daily-1' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  let promptCalls = 0;
  const mockExecutor = async () => {
    promptCalls += 1;
    return {
      engine: 'gemini',
      brandMentioned: true,
      rankPosition: 2,
      sentiment: 'Positive' as const,
      topCompetitor: 'RivalOne',
      visibilityScore: 76,
      excerpt: 'Acme ranks #2 alongside RivalOne.',
    };
  };

  // At 00:05 UTC -> 20:05 EDT -> neither free-user (free tier) nor starter-user (8 PM local) executes
  const wrongHourReport = await runDailyScheduledBatch({
    now: new Date('2026-07-10T00:05:00.000Z'),
    kv: mockKv,
    emailConfig: { resendApiKey: 're_test_123', appUrl: 'https://ranksignal.io' },
    fetchFn: mockFetch,
    executePromptCheck: mockExecutor,
  });
  assert.equal(wrongHourReport.executedWorkspaces, 0);
  assert.equal(promptCalls, 0);

  // At 04:05 UTC -> 00:05 EDT (12:05 AM New York) -> executes Starter workspace & sends daily digest!
  const nyMidnightReport = await runDailyScheduledBatch({
    now: new Date('2026-07-10T04:05:00.000Z'),
    kv: mockKv,
    emailConfig: { resendApiKey: 're_test_123', appUrl: 'https://ranksignal.io' },
    fetchFn: mockFetch,
    executePromptCheck: mockExecutor,
  });
  assert.equal(nyMidnightReport.executedWorkspaces, 1);
  assert.equal(nyMidnightReport.totalChecksRun, 2);
  assert.equal(nyMidnightReport.digestsSent, 1);
  assert.equal(promptCalls, 2);
  assert.equal(sentEmails.length, 1);
  assert.ok(sentEmails[0].subject.includes('Daily Visibility Update'));

  const usageAfter = await getMonthlyUsageCount(
    'starter-user',
    mockKv,
    new Date('2026-07-10T04:05:00.000Z')
  );
  assert.equal(usageAfter, 2);

  // Second tick 30 minutes later (04:35 UTC = 00:35 EDT) must be idempotent for same local date!
  const duplicateTickReport = await runDailyScheduledBatch({
    now: new Date('2026-07-10T04:35:00.000Z'),
    kv: mockKv,
    emailConfig: { resendApiKey: 're_test_123', appUrl: 'https://ranksignal.io' },
    fetchFn: mockFetch,
    executePromptCheck: mockExecutor,
  });
  assert.equal(duplicateTickReport.executedWorkspaces, 0);
  assert.equal(promptCalls, 2);
});
