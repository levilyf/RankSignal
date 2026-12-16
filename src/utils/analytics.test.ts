import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESET_BRANDS } from '../data/rankSignalData';
import {
  calculateTierPrice,
  computeWorkspaceSummary,
  createCustomBrandWorkspace,
  isValidDomain,
  normalizeDomain,
  sliceSeriesByTimeframe,
  sortAndFilterCompetitors,
  validateDemoRequest,
} from './analytics';

test('sliceSeriesByTimeframe returns expected point counts for 30d, 90d, and 6m', () => {
  const linearSeries = PRESET_BRANDS[0].seriesByEngine.all;
  assert.equal(sliceSeriesByTimeframe(linearSeries, '30d').length, 4);
  assert.equal(sliceSeriesByTimeframe(linearSeries, '90d').length, 8);
  assert.equal(sliceSeriesByTimeframe(linearSeries, '6m').length, 12);
});

test('computeWorkspaceSummary reflects engine and timeframe differences accurately', () => {
  const linear = PRESET_BRANDS[0];
  const all30 = computeWorkspaceSummary(linear, 'all', '30d');
  const perplexity90 = computeWorkspaceSummary(linear, 'perplexity', '90d');

  assert.equal(all30.mentionRate, 64.2);
  assert.ok(perplexity90.mentionRate > all30.mentionRate);
  assert.ok(perplexity90.mentionDelta > all30.mentionDelta);
  assert.ok(all30.avgPosition >= 1.1 && all30.avgPosition <= 4.8);
});

test('sortAndFilterCompetitors filters by brand/prompt and sorts numerically', () => {
  const rows = PRESET_BRANDS[0].competitorsByEngine.all;
  const sortedDesc = sortAndFilterCompetitors(rows, '', 'mentionShare', 'desc');
  assert.equal(sortedDesc[0].brand, 'Jira');

  const sortedAsc = sortAndFilterCompetitors(rows, '', 'mentionShare', 'asc');
  assert.equal(sortedAsc[0].brand, 'Shortcut');

  const filtered = sortAndFilterCompetitors(rows, 'github', 'mentionShare', 'desc');
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].brand, 'GitHub Projects');
});

test('createCustomBrandWorkspace is deterministic and normalizes URLs', () => {
  assert.equal(normalizeDomain('https://www.Stripe.com/pricing'), 'stripe.com');
  assert.equal(isValidDomain('stripe.com'), true);
  assert.equal(isValidDomain('not a domain'), false);

  const first = createCustomBrandWorkspace('https://www.stripe.com');
  const second = createCustomBrandWorkspace('stripe.com');
  assert.equal(first.name, 'Stripe');
  assert.equal(first.domain, 'stripe.com');
  assert.deepEqual(first.seriesByEngine.all, second.seriesByEngine.all);
  assert.equal(first.citations.length, 3);
});

test('calculateTierPrice applies 20% annual discount and preserves null enterprise pricing', () => {
  assert.equal(calculateTierPrice(290, 'monthly'), 290);
  assert.equal(calculateTierPrice(290, 'annual'), 232);
  assert.equal(calculateTierPrice(null, 'annual'), null);
});

test('validateDemoRequest catches missing or malformed fields and passes valid payloads', () => {
  const emptyResult = validateDemoRequest({
    fullName: '',
    workEmail: 'invalid-email',
    companyDomain: 'bad_domain',
    planInterest: 'Scale',
  });
  assert.equal(emptyResult.valid, false);
  assert.ok(emptyResult.errors.fullName);
  assert.ok(emptyResult.errors.workEmail);
  assert.ok(emptyResult.errors.companyDomain);

  const validResult = validateDemoRequest({
    fullName: 'Jordan Vance',
    workEmail: 'jordan@meridiancloud.io',
    companyDomain: 'meridiancloud.io',
    planInterest: 'Scale',
  });
  assert.equal(validResult.valid, true);
  assert.deepEqual(validResult.errors, {});
});
