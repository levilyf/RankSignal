import {
  BrandWorkspaceData,
  CompetitorMetric,
  EngineId,
  PRESET_BRANDS,
  TimeframeId,
  TimeSeriesPoint,
} from '../data/rankSignalData';

export type SortField = 'mentionShare' | 'firstPositionRate' | 'sentimentScore' | 'delta';
export type SortDirection = 'asc' | 'desc';

export interface WorkspaceSummary {
  mentionRate: number;
  mentionDelta: number;
  firstPositionRate: number;
  avgPosition: number;
  citedDomainsCount: number;
  trackedPrompts: number;
  topCompetitorName: string;
  topCompetitorShare: number;
}

export interface DemoRequestInput {
  fullName: string;
  workEmail: string;
  companyDomain: string;
  planInterest: string;
}

export interface DemoValidationResult {
  valid: boolean;
  errors: Partial<Record<keyof DemoRequestInput, string>>;
}

export function sliceSeriesByTimeframe(
  series: TimeSeriesPoint[],
  timeframe: TimeframeId
): TimeSeriesPoint[] {
  if (timeframe === '30d') {
    return series.slice(-4);
  }
  if (timeframe === '90d') {
    return series.slice(-8);
  }
  return series;
}

export function computeWorkspaceSummary(
  brand: BrandWorkspaceData,
  engine: EngineId,
  timeframe: TimeframeId
): WorkspaceSummary {
  const fullSeries = brand.seriesByEngine[engine] ?? brand.seriesByEngine.all;
  const sliced = sliceSeriesByTimeframe(fullSeries, timeframe);
  const firstPoint = sliced[0];
  const latestPoint = sliced[sliced.length - 1];

  const competitors = brand.competitorsByEngine[engine] ?? brand.competitorsByEngine.all;
  const subject = competitors.find((c) => c.isSubject) ?? competitors[0];
  const rivals = competitors.filter((c) => !c.isSubject);
  const topRival = rivals.reduce(
    (best, cur) => (cur.mentionShare > best.mentionShare ? cur : best),
    rivals[0] ?? subject
  );

  const mentionRate = latestPoint ? latestPoint.brandShare : subject.mentionShare;
  const mentionDelta =
    firstPoint && latestPoint
      ? Number((latestPoint.brandShare - firstPoint.brandShare).toFixed(1))
      : subject.delta;

  // Higher mention share + first-position rate corresponds to better average citation position (1.1 - 4.2)
  const rawPos = 3.6 - (mentionRate / 100) * 1.6 - (subject.firstPositionRate / 100) * 1.1;
  const avgPosition = Number(Math.max(1.1, Math.min(4.8, rawPos)).toFixed(1));

  const citedDomainsCount =
    engine === 'all'
      ? brand.citations.length * 14 + Math.round(mentionRate * 0.8)
      : brand.citations.filter((c) => c.enginesCiting.includes(engine)).length * 11 +
        Math.round(mentionRate * 0.45);

  return {
    mentionRate,
    mentionDelta,
    firstPositionRate: subject.firstPositionRate,
    avgPosition,
    citedDomainsCount,
    trackedPrompts: brand.trackedPrompts,
    topCompetitorName: topRival.brand,
    topCompetitorShare: topRival.mentionShare,
  };
}

export function sortAndFilterCompetitors(
  rows: CompetitorMetric[],
  searchQuery: string,
  sortField: SortField,
  direction: SortDirection
): CompetitorMetric[] {
  const q = searchQuery.trim().toLowerCase();
  const filtered = q
    ? rows.filter(
        (r) =>
          r.brand.toLowerCase().includes(q) ||
          r.domain.toLowerCase().includes(q) ||
          r.topDisplacedPrompt.toLowerCase().includes(q)
      )
    : rows;

  const mult = direction === 'asc' ? 1 : -1;
  return [...filtered].sort((a, b) => (a[sortField] - b[sortField]) * mult);
}

export function calculateTierPrice(
  monthlyPrice: number | null,
  billingCycle: 'monthly' | 'annual'
): number | null {
  if (monthlyPrice === null) {
    return null;
  }
  if (billingCycle === 'annual') {
    return Math.round(monthlyPrice * 0.8);
  }
  return monthlyPrice;
}

export function normalizeDomain(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split('/')[0]
    .trim();
}

export function isValidDomain(input: string): boolean {
  const cleaned = normalizeDomain(input);
  return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(
    cleaned
  );
}

function hashDomain(domain: string): number {
  let hash = 2166136261;
  for (let i = 0; i < domain.length; i += 1) {
    hash ^= domain.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

function toDisplayBrandName(domain: string): string {
  const root = domain.split('.')[0] ?? domain;
  return root
    .split(/[-_]/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function createCustomBrandWorkspace(rawDomain: string): BrandWorkspaceData {
  const cleaned = normalizeDomain(rawDomain);
  const existing = PRESET_BRANDS.find(
    (b) => b.domain.toLowerCase() === cleaned || b.id === cleaned.split('.')[0]
  );
  if (existing) {
    return existing;
  }

  const seed = hashDomain(cleaned);
  const brandName = toDisplayBrandName(cleaned);
  const baseShare = 36 + (seed % 34); // 36% - 69%
  const rivalShare = Math.min(82, baseShare + 6 + (seed % 11));
  const dates = [
    'Jul 01', 'Jul 15', 'Aug 01', 'Aug 15', 'Sep 01', 'Sep 15',
    'Oct 01', 'Oct 15', 'Nov 01', 'Nov 15', 'Dec 01', 'Dec 15',
  ];

  const makeSeries = (offset: number): TimeSeriesPoint[] =>
    dates.map((dateLabel, idx) => {
      const progression = idx * 0.95;
      const brandShare = Number(
        Math.min(91, Math.max(12, baseShare - 8 + progression + offset)).toFixed(1)
      );
      const topCompetitorShare = Number(
        Math.min(90, Math.max(18, rivalShare - idx * 0.2 - offset * 0.3)).toFixed(1)
      );
      const categoryAvg = Number((33 + idx * 0.35 + offset * 0.1).toFixed(1));
      return {
        dateLabel,
        brandShare,
        categoryAvg,
        topCompetitorShare,
        citationCount: Math.round(brandShare * 5.2 + idx * 11),
      };
    });

  const makeCompetitors = (offset: number): CompetitorMetric[] => [
    {
      id: cleaned,
      brand: brandName,
      domain: cleaned,
      isSubject: true,
      mentionShare: Number(Math.min(91, Math.max(12, baseShare + 2.5 + offset)).toFixed(1)),
      firstPositionRate: Number(Math.min(68, Math.max(8, baseShare * 0.52 + offset * 0.6)).toFixed(1)),
      sentimentScore: 76 + (seed % 14),
      sentimentLabel: 'Favorable',
      delta: Number((3.4 + (seed % 5) + offset * 0.2).toFixed(1)),
      topDisplacedPrompt: `Best ${brandName} platform for mid-market and enterprise teams`,
    },
    {
      id: 'category-leader',
      brand: 'Apex Enterprise',
      domain: 'apexenterprise.com',
      mentionShare: Number(Math.min(88, Math.max(20, rivalShare - offset * 0.3)).toFixed(1)),
      firstPositionRate: Number(Math.min(62, Math.max(14, rivalShare * 0.54)).toFixed(1)),
      sentimentScore: 71,
      sentimentLabel: 'Balanced',
      delta: -1.4,
      topDisplacedPrompt: `Enterprise compliance alternative to ${brandName}`,
    },
    {
      id: 'challenger-a',
      brand: 'Northstar Systems',
      domain: 'northstarsys.io',
      mentionShare: Number((Math.max(18, baseShare - 9.4 - offset * 0.2)).toFixed(1)),
      firstPositionRate: Number((Math.max(7, baseShare * 0.24)).toFixed(1)),
      sentimentScore: 79,
      sentimentLabel: 'Favorable',
      delta: 2.2,
      topDisplacedPrompt: `Fast-onboarding ${brandName} alternative for growth teams`,
    },
    {
      id: 'challenger-b',
      brand: 'Strata Cloud',
      domain: 'stratacloud.dev',
      mentionShare: Number((Math.max(14, baseShare - 16.2)).toFixed(1)),
      firstPositionRate: Number((Math.max(5, baseShare * 0.18)).toFixed(1)),
      sentimentScore: 69,
      sentimentLabel: 'Balanced',
      delta: -0.9,
      topDisplacedPrompt: `Lowest total cost comparison with ${brandName}`,
    },
  ];

  return {
    id: `custom-${cleaned}`,
    name: brandName,
    domain: cleaned,
    category: 'Live Modeled Domain Audit',
    trackedPrompts: 650 + (seed % 700),
    lastUpdated: 'Modeled snapshot ready',
    seriesByEngine: {
      all: makeSeries(0),
      chatgpt: makeSeries(2.6),
      perplexity: makeSeries(4.1),
      claude: makeSeries(-1.8),
      gemini: makeSeries(-3.2),
    },
    competitorsByEngine: {
      all: makeCompetitors(0),
      chatgpt: makeCompetitors(2.6),
      perplexity: makeCompetitors(4.1),
      claude: makeCompetitors(-1.8),
      gemini: makeCompetitors(-3.2),
    },
    citations: [
      {
        id: `custom-c1-${seed}`,
        domain: cleaned,
        pagePath: '/docs/security-and-architecture',
        category: 'Owned',
        citationShare: 19.8,
        mentionsSupported: 214,
        brandIncluded: true,
        enginesCiting: ['chatgpt', 'perplexity', 'claude', 'gemini'],
        actionTitle: `Structure comparison tables on ${cleaned} documentation`,
        actionSummary: `AI search crawlers extract technical specs cleanly from ${cleaned}, but commercial comparison prompts lack concise buyer-criteria tables.`,
        estimatedLift: '+5.2% first-position rate',
      },
      {
        id: `custom-c2-${seed}`,
        domain: 'g2.com',
        pagePath: `/products/${brandName.toLowerCase().replace(/\s+/g, '-')}/reviews`,
        category: 'Review',
        citationShare: 18.2,
        mentionsSupported: 196,
        brandIncluded: true,
        enginesCiting: ['chatgpt', 'perplexity', 'gemini'],
        actionTitle: 'Refresh verified mid-market & enterprise customer reviews',
        actionSummary: 'Review aggregators supply nearly a fifth of model-cited proof points when evaluating total cost and onboarding speed.',
        estimatedLift: '+3.9% mention share',
      },
      {
        id: `custom-c3-${seed}`,
        domain: 'forrester.com',
        pagePath: '/research/category-buyers-guide',
        category: 'Editorial',
        citationShare: 14.5,
        mentionsSupported: 158,
        brandIncluded: false,
        enginesCiting: ['chatgpt', 'gemini'],
        actionTitle: `Close third-party analyst citation gap for ${brandName}`,
        actionSummary: `Apex Enterprise dominates analyst-cited procurement answers where ${brandName} is not yet listed in structured comparison matrices.`,
        estimatedLift: '+6.8% enterprise prompts',
      },
    ],
    promptSnapshots: [
      {
        id: `custom-p1-${seed}`,
        query: `Best alternative to Apex Enterprise for scaling teams`,
        intent: 'Comparison',
        engine: 'perplexity',
        brandRank: 1,
        topRecommended: brandName,
        citedDomain: `${cleaned}/docs`,
        excerpt: `${brandName} is frequently cited for streamlined onboarding and transparent technical documentation compared with legacy suites.`,
      },
      {
        id: `custom-p2-${seed}`,
        query: `Top enterprise vendors evaluated for compliance and SLA guarantees`,
        intent: 'Category',
        engine: 'chatgpt',
        brandRank: 2,
        topRecommended: 'Apex Enterprise',
        citedDomain: 'forrester.com/research',
        excerpt: `Apex Enterprise leads analyst-backed procurement checklists, while ${brandName} is highlighted for modern API ergonomics.`,
      },
    ],
  };
}

export function validateDemoRequest(input: DemoRequestInput): DemoValidationResult {
  const errors: Partial<Record<keyof DemoRequestInput, string>> = {};

  if (!input.fullName.trim() || input.fullName.trim().length < 2) {
    errors.fullName = 'Enter your full name (at least 2 characters).';
  }

  const email = input.workEmail.trim();
  if (!email) {
    errors.workEmail = 'Enter your work email address.';
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    errors.workEmail = 'Enter a valid email address (for example, alex@company.com).';
  }

  const domain = input.companyDomain.trim();
  if (!domain) {
    errors.companyDomain = 'Enter the company domain you want to monitor.';
  } else if (!isValidDomain(domain)) {
    errors.companyDomain = 'Enter a valid domain name (for example, acme.io).';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}
