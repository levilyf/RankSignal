import assert from 'node:assert/strict';
import test from 'node:test';
import {
  analyzeVisibilityResponse,
  buildServerCsvReport,
  escapeCsvCell,
  extractCitationsFromSteps,
  validateSafeHttpUrl,
} from './visibilityAnalyzer.ts';

test('validateSafeHttpUrl permits https/http URLs and rejects javascript:, data:, and localhost', () => {
  const ok = validateSafeHttpUrl('https://www.g2.com/categories/ai-search');
  assert.deepEqual(ok, {
    url: 'https://www.g2.com/categories/ai-search',
    domain: 'g2.com',
  });

  assert.equal(validateSafeHttpUrl('javascript:alert(1)'), null);
  assert.equal(validateSafeHttpUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(validateSafeHttpUrl('http://localhost:3000/secret'), null);
  assert.equal(validateSafeHttpUrl('http://127.0.0.1/admin'), null);
});

test('extractCitationsFromSteps deduplicates safe url_citation annotations and detects brand mentions', () => {
  const steps = [
    {
      type: 'model_output',
      content: [
        {
          type: 'text',
          text: 'RankSignal is listed on G2 and Forbes.',
          annotations: [
            {
              type: 'url_citation',
              url: 'https://www.g2.com/products/ranksignal/reviews',
              title: 'RankSignal Reviews on G2',
            },
            {
              type: 'url_citation',
              url: 'https://www.g2.com/products/ranksignal/reviews',
              title: 'Duplicate entry',
            },
            {
              type: 'url_citation',
              url: 'javascript:alert(1)',
              title: 'Malicious link',
            },
            {
              type: 'url_citation',
              url: 'https://www.forbes.com/advisor/business/ai-seo/',
              title: 'Best AI SEO Platforms',
            },
          ],
        },
      ],
    },
  ];

  const citations = extractCitationsFromSteps(steps, 'RankSignal', 'ranksignal.io');
  assert.equal(citations.length, 2);
  assert.equal(citations[0].domain, 'g2.com');
  assert.equal(citations[0].mentionsBrand, true);
  assert.equal(citations[1].domain, 'forbes.com');
  assert.equal(citations[1].mentionsBrand, false);
});

test('analyzeVisibilityResponse computes rank position, sentiment, and competitor order accurately', () => {
  const result = analyzeVisibilityResponse({
    brandName: 'RankSignal',
    domain: 'ranksignal.io',
    competitorNames: ['Semrush', 'Ahrefs'],
    responseText:
      '1. Semrush is widely used for traditional SEO. 2. RankSignal stands out as a leading platform for AI search visibility and citation tracking. 3. Ahrefs offers strong backlink analysis.',
    citations: [
      {
        title: 'RankSignal on G2',
        domain: 'g2.com',
        url: 'https://www.g2.com/products/ranksignal',
        mentionsBrand: true,
      },
    ],
  });

  assert.equal(result.brandMentioned, true);
  assert.equal(result.rankPosition, 2);
  assert.equal(result.sentiment, 'Positive');
  assert.equal(result.topCompetitor, 'Semrush');
  assert.deepEqual(result.detectedCompetitors, ['Semrush', 'Ahrefs']);
  assert.ok(result.visibilityScore >= 60 && result.visibilityScore <= 96);
});

test('analyzeVisibilityResponse handles missed brands cleanly', () => {
  const result = analyzeVisibilityResponse({
    brandName: 'RankSignal',
    domain: 'ranksignal.io',
    responseText: 'Top choices include HubSpot and Adobe for enterprise marketing teams.',
    citations: [],
  });

  assert.equal(result.brandMentioned, false);
  assert.equal(result.rankPosition, null);
  assert.equal(result.sentiment, 'Missed');
  assert.equal(result.topCompetitor, 'HubSpot');
});

test('escapeCsvCell and buildServerCsvReport neutralize spreadsheet formula injection', () => {
  assert.equal(escapeCsvCell('=CMD("calc")'), `"'=CMD(""calc"")"`);
  assert.equal(escapeCsvCell('+1+2'), `"'+1+2"`);
  assert.equal(escapeCsvCell('@SUM(A1:A2)'), `"'@SUM(A1:A2)"`);

  const csv = buildServerCsvReport({
    brandName: 'RankSignal',
    domain: 'ranksignal.io',
    timeRange: '30d',
    whiteLabel: false,
    rows: [{ name: '=EvilBrand', visibilityShare: 10, mentions: 50, trendPp: 2 }],
  });
  assert.match(csv, /"'=EvilBrand"/);
});
