import {
  AnswerTypeFilter,
  AppSection,
  AuthRoute,
  BASE_COMPETITORS,
  CITED_SOURCES,
  CitedSourceRecord,
  CompetitorRow,
  DISPLACED_PROMPTS,
  DisplacedPrompt,
  LegalDocId,
  MAIN_VISIBILITY_SERIES,
  SparkPoint,
  TimeRange,
  TopicFilter,
} from '../data/rankSignalModel';

export type CitationSortKey = 'citations' | 'sharePercent' | 'trendPp';
export type SortDir = 'asc' | 'desc';

export interface AuditFormInput {
  brandName: string;
  domain: string;
  workEmail: string;
}

export interface AuditValidation {
  valid: boolean;
  errors: Partial<Record<keyof AuditFormInput, string>>;
}

export interface PlanEconomicsEstimate {
  monthlyAnswers: number;
  apiAndGroundingCost: number;
  infraAndParsingCost: number;
  paymentFee: number;
  totalCogs: number;
  grossMarginPercent: number;
}

export function normalizeAuditDomain(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split('/')[0]
    .trim();
}

export function isValidAuditDomain(raw: string): boolean {
  const cleaned = normalizeAuditDomain(raw);
  return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(
    cleaned
  );
}

export function getRangeMultiplier(timeRange: TimeRange): number {
  if (timeRange === '7d') return 0.25;
  if (timeRange === '30d') return 1;
  if (timeRange === '90d') return 2.8;
  return 5.4;
}

export function getCompetitorViewData(
  subjectName: string,
  timeRange: TimeRange,
  topic: TopicFilter,
  answerType: AnswerTypeFilter,
  extraCompetitors: CompetitorRow[] = []
): {
  rows: CompetitorRow[];
  subjectShare: number;
  subjectTrendPp: number;
  series: SparkPoint[];
  displacedPrompts: DisplacedPrompt[];
} {
  const rangeMultiplier = getRangeMultiplier(timeRange);
  const trendFactor =
    timeRange === '7d' ? 0.5 : timeRange === '30d' ? 1 : timeRange === '90d' ? 1.5 : 2;

  const sourceList = [...BASE_COMPETITORS, ...extraCompetitors];

  const rows: CompetitorRow[] = sourceList
    .map((row) => {
      let share = row.visibilityShare;
      if (topic !== 'all' && answerType !== 'all') {
        share = Math.round((row.topicShares[topic] + row.answerShares[answerType]) / 2);
      } else if (topic !== 'all') {
        share = row.topicShares[topic];
      } else if (answerType !== 'all') {
        share = row.answerShares[answerType];
      }

      const shareRatio = share / Math.max(row.visibilityShare, 1);
      const mentions = Math.max(12, Math.round(row.mentions * rangeMultiplier * shareRatio));
      const trendPp = Math.round(row.trendPp * trendFactor);

      return {
        ...row,
        name: row.isSubject ? subjectName : row.name,
        visibilityShare: share,
        mentions,
        trendPp,
      };
    })
    .sort((a, b) => b.visibilityShare - a.visibilityShare);

  const subjectRow = rows.find((r) => r.isSubject) ?? rows[0];
  const baseSeries = MAIN_VISIBILITY_SERIES[timeRange];
  const deltaShift = subjectRow.visibilityShare - 38;
  const series: SparkPoint[] = baseSeries.map((pt, idx) => ({
    label: pt.label,
    value: Math.max(
      6,
      Math.min(92, Math.round(pt.value + deltaShift * ((idx + 1) / baseSeries.length)))
    ),
  }));

  const displacedPrompts = DISPLACED_PROMPTS.filter((item) => {
    const matchesTopic = topic === 'all' || item.topic === topic;
    const matchesAnswer = answerType === 'all' || item.answerType === answerType;
    return matchesTopic && matchesAnswer;
  });

  return {
    rows,
    subjectShare: subjectRow.visibilityShare,
    subjectTrendPp: subjectRow.trendPp,
    series,
    displacedPrompts:
      displacedPrompts.length > 0 ? displacedPrompts : DISPLACED_PROMPTS.slice(0, 3),
  };
}

export function getCitedSourcesViewData(
  timeRange: TimeRange,
  sortKey: CitationSortKey,
  sortDir: SortDir
): CitedSourceRecord[] {
  const mult =
    timeRange === '7d' ? 0.28 : timeRange === '30d' ? 1 : timeRange === '90d' ? 2.75 : 5.2;
  const trendMult =
    timeRange === '7d' ? 0.45 : timeRange === '30d' ? 1 : timeRange === '90d' ? 1.4 : 1.9;

  const scaled = CITED_SOURCES.map((src) => ({
    ...src,
    citations: Math.max(5, Math.round(src.citations * mult)),
    trendPp: Number((src.trendPp * trendMult).toFixed(1)),
  }));

  const dir = sortDir === 'asc' ? 1 : -1;
  return [...scaled].sort((a, b) => (a[sortKey] - b[sortKey]) * dir);
}

export function computeShareOfVoice(
  rows: Pick<CompetitorRow, 'id' | 'name' | 'mentions' | 'isSubject'>[]
): { id: string; name: string; mentions: number; sovPercent: number; isSubject?: boolean }[] {
  const total = rows.reduce((sum, r) => sum + Math.max(0, r.mentions), 0);
  if (total === 0) {
    return rows.map((r) => ({ ...r, sovPercent: 0 }));
  }
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    mentions: r.mentions,
    isSubject: r.isSubject,
    sovPercent: Number(((r.mentions / total) * 100).toFixed(1)),
  }));
}

export function calculatePlanPrice(
  monthlyPrice: number | null,
  billing: 'monthly' | 'annual'
): number | null {
  if (monthlyPrice === null) return null;
  return billing === 'annual' ? Math.round(monthlyPrice * 0.85) : monthlyPrice;
}

export function estimatePlanEconomics(
  revenueMonthly: number,
  monthlyAnswers: number,
  perAnswerApiCost = 0.021,
  perAnswerParsingCost = 0.003,
  fixedInfraCost = 6
): PlanEconomicsEstimate {
  const apiAndGroundingCost = Number((monthlyAnswers * perAnswerApiCost).toFixed(2));
  const infraAndParsingCost = Number(
    (monthlyAnswers * perAnswerParsingCost + fixedInfraCost).toFixed(2)
  );
  const paymentFee = Number((revenueMonthly * 0.029 + 0.3).toFixed(2));
  const totalCogs = Number(
    (apiAndGroundingCost + infraAndParsingCost + paymentFee).toFixed(2)
  );
  const grossMarginPercent =
    revenueMonthly > 0
      ? Number((((revenueMonthly - totalCogs) / revenueMonthly) * 100).toFixed(1))
      : 0;

  return {
    monthlyAnswers,
    apiAndGroundingCost,
    infraAndParsingCost,
    paymentFee,
    totalCogs,
    grossMarginPercent,
  };
}

export function buildVisibilityReportCsv(
  brandName: string,
  timeRange: TimeRange,
  rows: CompetitorRow[]
): string {
  const header = ['Brand', 'Visibility Share (%)', 'Mentions', `Trend (${timeRange} pp)`, 'Top Cited Domains'];
  const lines = rows.map((r) => [
    `"${r.name.replace(/"/g, '""')}"`,
    String(r.visibilityShare),
    String(r.mentions),
    String(r.trendPp),
    `"${r.topCitedDomains.join('; ')}"`,
  ]);
  const meta = `# RankSignal Demo Visibility Report — ${brandName} (${timeRange})`;
  return [meta, header.join(','), ...lines.map((l) => l.join(','))].join('\n');
}

export function validateAuditForm(input: AuditFormInput): AuditValidation {
  const errors: Partial<Record<keyof AuditFormInput, string>> = {};

  if (!input.brandName.trim() || input.brandName.trim().length < 2) {
    errors.brandName = 'Enter your brand name (at least 2 characters).';
  }

  if (!input.domain.trim()) {
    errors.domain = 'Enter your website domain (e.g., acme.com).';
  } else if (!isValidAuditDomain(input.domain)) {
    errors.domain = 'Enter a valid domain name (e.g., acme.com).';
  }

  const email = input.workEmail.trim();
  if (!email) {
    errors.workEmail = 'Enter your work email address.';
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    errors.workEmail = 'Enter a valid email address (e.g., alex@acme.com).';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export type AppRootMode = 'marketing' | 'auth' | 'legal' | 'app';

export interface ParsedAppRoute {
  mode: AppRootMode;
  authRoute: AuthRoute;
  legalDoc: LegalDocId;
  section: AppSection;
  anchorId?: string;
}

const VALID_APP_SECTIONS: AppSection[] = [
  'overview',
  'visibility',
  'prompts',
  'competitors',
  'citations',
  'reports',
  'settings',
  'admin',
];

export function parseRouteFromHash(rawHash: string): ParsedAppRoute {
  const hash = (rawHash || '').replace(/^#/, '').trim();
  if (hash === '/login') {
    return { mode: 'auth', authRoute: 'login', legalDoc: 'terms', section: 'overview' };
  }
  if (hash === '/signup') {
    return { mode: 'auth', authRoute: 'signup', legalDoc: 'terms', section: 'overview' };
  }
  if (hash === '/forgot-password') {
    return { mode: 'auth', authRoute: 'forgot-password', legalDoc: 'terms', section: 'overview' };
  }
  if (hash === '/onboarding') {
    return { mode: 'auth', authRoute: 'onboarding', legalDoc: 'terms', section: 'overview' };
  }
  if (hash === '/terms') {
    return { mode: 'legal', authRoute: 'login', legalDoc: 'terms', section: 'overview' };
  }
  if (hash === '/privacy') {
    return { mode: 'legal', authRoute: 'login', legalDoc: 'privacy', section: 'overview' };
  }
  if (hash === '/refund' || hash === '/refund-policy') {
    return { mode: 'legal', authRoute: 'login', legalDoc: 'refund', section: 'overview' };
  }
  if (hash.startsWith('/app')) {
    const seg = hash.replace(/^\/app\/?/, '').split('/')[0] as AppSection;
    const section = VALID_APP_SECTIONS.includes(seg) ? seg : 'overview';
    return { mode: 'app', authRoute: 'login', legalDoc: 'terms', section };
  }
  const anchorId =
    hash && !hash.startsWith('/') && ['top', 'features', 'how-it-works', 'pricing', 'faq'].includes(hash)
      ? hash
      : undefined;
  return {
    mode: 'marketing',
    authRoute: 'login',
    legalDoc: 'terms',
    section: 'overview',
    anchorId,
  };
}

