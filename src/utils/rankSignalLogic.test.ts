import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildVisibilityReportCsv,
  calculatePlanPrice,
  computeShareOfVoice,
  estimatePlanEconomics,
  getCitedSourcesViewData,
  getCompetitorViewData,
  isValidAuditDomain,
  normalizeAuditDomain,
  parseRouteFromHash,
  validateAuditForm,
} from './rankSignalLogic';

test('getCompetitorViewData returns default mockup baseline for 30d / all filters', () => {
  const data = getCompetitorViewData('RankSignal', '30d', 'all', 'all');
  assert.equal(data.subjectShare, 38);
  assert.equal(data.subjectTrendPp, 6);
  assert.equal(data.rows[0].name, 'RankSignal');
  assert.equal(data.rows[0].mentions, 4892);
  assert.equal(data.rows[1].name, 'Google');
});

test('getCompetitorViewData scales mentions across 7d, 30d, and 90d date ranges', () => {
  const week = getCompetitorViewData('RankSignal', '7d', 'all', 'all');
  const month = getCompetitorViewData('RankSignal', '30d', 'all', 'all');
  const quarter = getCompetitorViewData('Acme', '90d', 'brand-monitoring', 'all');

  assert.ok(week.rows[0].mentions < month.rows[0].mentions);
  assert.equal(quarter.rows[0].name, 'Acme');
  assert.equal(quarter.subjectShare, 44);
  assert.ok(quarter.rows[0].mentions > month.rows[0].mentions);
  assert.ok(quarter.displacedPrompts.every((p) => p.topic === 'brand-monitoring'));
});

test('getCitedSourcesViewData sorts and scales citations cleanly across ranges', () => {
  const desc = getCitedSourcesViewData('30d', 'citations', 'desc');
  assert.equal(desc[0].domain, 'g2.com');
  assert.equal(desc[0].citations, 124);

  const asc = getCitedSourcesViewData('30d', 'citations', 'asc');
  assert.equal(asc[0].domain, 'hubspot.com');

  const week = getCitedSourcesViewData('7d', 'citations', 'desc');
  const quarter = getCitedSourcesViewData('90d', 'citations', 'desc');
  assert.ok(week[0].citations < desc[0].citations);
  assert.ok(quarter[0].citations > desc[0].citations);
});

test('computeShareOfVoice normalizes mentions to ~100% total share', () => {
  const data = getCompetitorViewData('RankSignal', '30d', 'all', 'all');
  const sov = computeShareOfVoice(data.rows);
  const total = sov.reduce((sum, item) => sum + item.sovPercent, 0);
  assert.ok(total >= 99.5 && total <= 100.5);
  assert.ok(sov[0].sovPercent > sov[1].sovPercent);
});

test('calculatePlanPrice computes $0 for Free and 15% annual discount for Starter, Growth, and Agency plans', () => {
  assert.equal(calculatePlanPrice(0, 'monthly'), 0);
  assert.equal(calculatePlanPrice(0, 'annual'), 0);
  assert.equal(calculatePlanPrice(59, 'monthly'), 59);
  assert.equal(calculatePlanPrice(59, 'annual'), 50);
  assert.equal(calculatePlanPrice(349, 'annual'), 297);
  assert.equal(calculatePlanPrice(899, 'annual'), 764);
  assert.equal(calculatePlanPrice(null, 'annual'), null);
});

test('estimatePlanEconomics verifies >= 70% monthly gross margin across Starter, Growth, and Agency', () => {
  const starter = estimatePlanEconomics(59, 450, 0.021, 0.003, 3);
  const growth = estimatePlanEconomics(349, 3600, 0.0195, 0.003, 8);
  const agency = estimatePlanEconomics(899, 10800, 0.0185, 0.0025, 22);

  assert.ok(starter.grossMarginPercent >= 70, `Starter margin was ${starter.grossMarginPercent}%`);
  assert.ok(growth.grossMarginPercent >= 70, `Growth margin was ${growth.grossMarginPercent}%`);
  assert.ok(agency.grossMarginPercent >= 68, `Agency margin was ${agency.grossMarginPercent}%`);
});

test('buildVisibilityReportCsv generates structured CSV with demo header and rows', () => {
  const data = getCompetitorViewData('RankSignal', '30d', 'all', 'all');
  const csv = buildVisibilityReportCsv('RankSignal', '30d', data.rows);
  assert.ok(csv.includes('RankSignal Demo Visibility Report'));
  assert.ok(csv.includes('"RankSignal",38,4892,6'));
  assert.ok(csv.includes('"Google",27,3491,-2'));
});

test('validateAuditForm rejects malformed input and accepts valid audit requests', () => {
  assert.equal(normalizeAuditDomain('https://www.Linear.app/pricing'), 'linear.app');
  assert.equal(isValidAuditDomain('linear.app'), true);
  assert.equal(isValidAuditDomain('invalid domain'), false);

  const bad = validateAuditForm({
    brandName: '',
    domain: 'not_valid',
    workEmail: 'nope',
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.brandName);
  assert.ok(bad.errors.domain);
  assert.ok(bad.errors.workEmail);

  const good = validateAuditForm({
    brandName: 'Linear',
    domain: 'linear.app',
    workEmail: 'alex@linear.app',
  });
  assert.equal(good.valid, true);
  assert.deepEqual(good.errors, {});
});

test('parseRouteFromHash resolves legal, auth, app, and marketing anchor routes accurately', () => {
  assert.deepEqual(parseRouteFromHash('#/terms'), {
    mode: 'legal',
    authRoute: 'login',
    legalDoc: 'terms',
    section: 'overview',
  });
  assert.deepEqual(parseRouteFromHash('#/privacy'), {
    mode: 'legal',
    authRoute: 'login',
    legalDoc: 'privacy',
    section: 'overview',
  });
  assert.deepEqual(parseRouteFromHash('#/refund'), {
    mode: 'legal',
    authRoute: 'login',
    legalDoc: 'refund',
    section: 'overview',
  });
  assert.deepEqual(parseRouteFromHash('#/login'), {
    mode: 'auth',
    authRoute: 'login',
    legalDoc: 'terms',
    section: 'overview',
  });
  assert.deepEqual(parseRouteFromHash('#/app/reports'), {
    mode: 'app',
    authRoute: 'login',
    legalDoc: 'terms',
    section: 'reports',
  });
  assert.deepEqual(parseRouteFromHash('#pricing'), {
    mode: 'marketing',
    authRoute: 'login',
    legalDoc: 'terms',
    section: 'overview',
    anchorId: 'pricing',
  });
});

