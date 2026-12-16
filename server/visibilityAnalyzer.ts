export interface GroundedCitation {
  title: string;
  domain: string;
  url: string;
  mentionsBrand: boolean;
}

export interface AnalyzedVisibilityResult {
  brandMentioned: boolean;
  rankPosition: number | null;
  sentiment: 'Positive' | 'Neutral' | 'Missed';
  topCompetitor: string;
  detectedCompetitors: string[];
  excerpt: string;
  visibilityScore: number;
  citedUrls: GroundedCitation[];
}

export interface InteractionStepLike {
  type?: string;
  content?: Array<{
    type?: string;
    text?: string;
    annotations?: Array<{
      type?: string;
      url?: string;
      title?: string;
    }>;
  }>;
}

const DEFAULT_KNOWN_COMPETITORS = [
  'Google',
  'Microsoft',
  'Adobe',
  'HubSpot',
  'Semrush',
  'Ahrefs',
  'Moz',
  'BrightEdge',
  'Similarweb',
  'Profound',
  'Peec AI',
  'Notion',
  'Salesforce',
  'Shopify',
  'Stripe',
];

const POSITIVE_CUES = [
  'leading',
  'best',
  'top',
  'recommended',
  'popular',
  'strong',
  'stands out',
  'excels',
  'ideal',
  'trusted',
  'comprehensive',
  'powerful',
  'well-regarded',
];

export function validateSafeHttpUrl(rawUrl: string): { url: string; domain: string } | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    const hostname = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (!hostname || hostname === 'localhost' || hostname === '127.0.0.1') {
      return null;
    }
    return {
      url: parsed.toString(),
      domain: hostname,
    };
  } catch {
    return null;
  }
}

export function extractCitationsFromSteps(
  steps: readonly InteractionStepLike[] | undefined,
  brandName: string,
  domain: string
): GroundedCitation[] {
  const seen = new Set<string>();
  const citations: GroundedCitation[] = [];
  const brandLower = brandName.trim().toLowerCase();
  const domainLower = domain.trim().toLowerCase().replace(/^www\./, '');

  for (const step of steps ?? []) {
    if (step.type !== 'model_output') continue;
    for (const block of step.content ?? []) {
      if (block.type !== 'text') continue;
      for (const ann of block.annotations ?? []) {
        if (ann.type !== 'url_citation' || typeof ann.url !== 'string') continue;
        const safe = validateSafeHttpUrl(ann.url);
        if (!safe || seen.has(safe.url)) continue;
        seen.add(safe.url);

        const cleanTitle = (ann.title || safe.domain).trim().slice(0, 140);
        const haystack = `${cleanTitle} ${safe.domain} ${safe.url}`.toLowerCase();
        const mentionsBrand =
          (brandLower.length >= 2 && haystack.includes(brandLower)) ||
          (domainLower.length >= 3 && haystack.includes(domainLower));

        citations.push({
          title: cleanTitle,
          domain: safe.domain,
          url: safe.url,
          mentionsBrand,
        });
      }
    }
  }

  return citations.slice(0, 12);
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findFirstMatchIndex(text: string, needle: string): number {
  const cleaned = needle.trim();
  if (cleaned.length < 2) return -1;
  const regex = new RegExp(`\\b${escapeRegExp(cleaned)}\\b`, 'i');
  const match = regex.exec(text);
  return match ? match.index : -1;
}

export function analyzeVisibilityResponse(input: {
  brandName: string;
  domain: string;
  competitorNames?: string[];
  responseText: string;
  citations: GroundedCitation[];
}): AnalyzedVisibilityResult {
  const text = input.responseText.trim();
  const brandIdx = findFirstMatchIndex(text, input.brandName);
  const cleanDomain = input.domain.trim().toLowerCase().replace(/^www\./, '');
  const domainIdx = cleanDomain ? text.toLowerCase().indexOf(cleanDomain) : -1;

  const firstBrandOccurrence =
    brandIdx >= 0 && domainIdx >= 0
      ? Math.min(brandIdx, domainIdx)
      : Math.max(brandIdx, domainIdx);

  const brandMentioned =
    firstBrandOccurrence >= 0 || input.citations.some((c) => c.mentionsBrand);

  const candidateCompetitors = Array.from(
    new Set([...(input.competitorNames ?? []), ...DEFAULT_KNOWN_COMPETITORS])
  ).filter((c) => c.trim().toLowerCase() !== input.brandName.trim().toLowerCase());

  const competitorMatches: Array<{ name: string; index: number }> = [];
  for (const comp of candidateCompetitors) {
    const idx = findFirstMatchIndex(text, comp);
    if (idx >= 0) {
      competitorMatches.push({ name: comp, index: idx });
    }
  }
  competitorMatches.sort((a, b) => a.index - b.index);

  const detectedCompetitors = competitorMatches.map((m) => m.name).slice(0, 8);
  const topCompetitor = detectedCompetitors[0] ?? 'Category leaders';

  let rankPosition: number | null = null;
  if (brandMentioned) {
    if (firstBrandOccurrence >= 0) {
      const earlierCompetitors = competitorMatches.filter(
        (m) => m.index < firstBrandOccurrence
      ).length;
      rankPosition = Math.min(20, earlierCompetitors + 1);
    } else {
      rankPosition = Math.min(20, competitorMatches.length + 1);
    }
  }

  let sentiment: 'Positive' | 'Neutral' | 'Missed' = 'Missed';
  if (brandMentioned) {
    const start = Math.max(0, firstBrandOccurrence - 140);
    const end = Math.min(text.length, Math.max(0, firstBrandOccurrence) + 220);
    const localWindow = text.slice(start, end).toLowerCase();
    const hasPositive = POSITIVE_CUES.some((cue) => localWindow.includes(cue));
    sentiment = hasPositive ? 'Positive' : 'Neutral';
  }

  // Clean excerpt for table/card display (up to 480 chars)
  const normalizedSpaces = text.replace(/\s+/g, ' ').trim();
  const excerpt =
    normalizedSpaces.length > 480
      ? `${normalizedSpaces.slice(0, 477).trimEnd()}...`
      : normalizedSpaces || 'No answer text returned by the AI search engine.';

  // Deterministic visibility score (0-100) from real signal components
  let visibilityScore = 24;
  if (brandMentioned) {
    const rankBonus = rankPosition ? Math.max(0, 32 - (rankPosition - 1) * 6) : 10;
    const sentimentBonus = sentiment === 'Positive' ? 14 : 6;
    const citationBonus = Math.min(
      18,
      input.citations.filter((c) => c.mentionsBrand).length * 9 +
        Math.min(6, input.citations.length * 2)
    );
    visibilityScore = Math.min(96, 32 + rankBonus + sentimentBonus + citationBonus);
  } else {
    visibilityScore = Math.max(12, 28 - Math.min(14, detectedCompetitors.length * 2));
  }

  return {
    brandMentioned,
    rankPosition,
    sentiment,
    topCompetitor,
    detectedCompetitors,
    excerpt,
    visibilityScore,
    citedUrls: input.citations,
  };
}

export function escapeCsvCell(value: string | number): string {
  const raw = String(value);
  // Neutralize spreadsheet formula injection
  const formulaSafe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  const escaped = formulaSafe.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function buildServerCsvReport(input: {
  brandName: string;
  domain: string;
  timeRange: string;
  whiteLabel: boolean;
  rows: Array<{
    name: string;
    visibilityShare: number;
    mentions: number;
    trendPp: number;
  }>;
}): string {
  const titlePrefix = input.whiteLabel
    ? `${input.brandName} Client Visibility Brief`
    : 'RankSignal Visibility Report';
  const header = [
    escapeCsvCell(`${titlePrefix} (${input.domain})`),
    escapeCsvCell(`Period: ${input.timeRange}`),
    escapeCsvCell(`Generated: ${new Date().toISOString()}`),
  ].join(',');

  const columns = ['Brand', 'Visibility Share (%)', 'Mentions', 'Trend (pp)']
    .map(escapeCsvCell)
    .join(',');

  const lines = input.rows.slice(0, 50).map((row) =>
    [
      escapeCsvCell(row.name),
      escapeCsvCell(Number(row.visibilityShare) || 0),
      escapeCsvCell(Number(row.mentions) || 0),
      escapeCsvCell(
        Number(row.trendPp) >= 0 ? `+${Number(row.trendPp)}` : String(Number(row.trendPp))
      ),
    ].join(',')
  );

  return [header, '', columns, ...lines].join('\n');
}
