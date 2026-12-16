export type EngineId = 'all' | 'chatgpt' | 'perplexity' | 'claude' | 'gemini';
export type TimeframeId = '30d' | '90d' | '6m';
export type SourceCategory = 'Owned' | 'Editorial' | 'Review' | 'Community';

export interface EngineOption {
  id: EngineId;
  label: string;
}

export interface TimeSeriesPoint {
  dateLabel: string;
  brandShare: number;
  categoryAvg: number;
  topCompetitorShare: number;
  citationCount: number;
}

export interface CompetitorMetric {
  id: string;
  brand: string;
  domain: string;
  isSubject?: boolean;
  mentionShare: number;
  firstPositionRate: number;
  sentimentScore: number;
  sentimentLabel: 'Favorable' | 'Balanced' | 'Cautious';
  delta: number;
  topDisplacedPrompt: string;
}

export interface CitationSource {
  id: string;
  domain: string;
  pagePath: string;
  category: SourceCategory;
  citationShare: number;
  mentionsSupported: number;
  brandIncluded: boolean;
  enginesCiting: Exclude<EngineId, 'all'>[];
  actionTitle: string;
  actionSummary: string;
  estimatedLift: string;
}

export interface PromptSnapshot {
  id: string;
  query: string;
  intent: 'Commercial' | 'Comparison' | 'Category';
  engine: Exclude<EngineId, 'all'>;
  brandRank: number | null;
  topRecommended: string;
  citedDomain: string;
  excerpt: string;
}

export interface BrandWorkspaceData {
  id: string;
  name: string;
  domain: string;
  category: string;
  trackedPrompts: number;
  lastUpdated: string;
  seriesByEngine: Record<EngineId, TimeSeriesPoint[]>;
  competitorsByEngine: Record<EngineId, CompetitorMetric[]>;
  citations: CitationSource[];
  promptSnapshots: PromptSnapshot[];
}

export interface CaseStudy {
  id: string;
  company: string;
  headlineMetric: string;
  timeframe: string;
  beforeState: string;
  changeSummary: string;
  outcomeQuote: string;
  personName: string;
  personRole: string;
  portraitSrc: string;
}

export interface PricingTier {
  id: 'growth' | 'scale' | 'enterprise';
  name: string;
  audience: string;
  monthlyPrice: number | null;
  description: string;
  ctaLabel: string;
  featured?: boolean;
  limits: {
    label: string;
    value: string;
  }[];
}

export const ENGINE_OPTIONS: EngineOption[] = [
  { id: 'all', label: 'All Engines' },
  { id: 'chatgpt', label: 'ChatGPT' },
  { id: 'perplexity', label: 'Perplexity' },
  { id: 'claude', label: 'Claude' },
  { id: 'gemini', label: 'Gemini' },
];

export const TIMEFRAME_OPTIONS: { id: TimeframeId; label: string }[] = [
  { id: '30d', label: '30D' },
  { id: '90d', label: '90D' },
  { id: '6m', label: '6M' },
];

function buildEngineSeries(
  baseBrand: number[],
  baseComp: number[],
  baseAvg: number[],
  offset: number
): TimeSeriesPoint[] {
  const dates = [
    'Jul 01', 'Jul 15', 'Aug 01', 'Aug 15', 'Sep 01', 'Sep 15',
    'Oct 01', 'Oct 15', 'Nov 01', 'Nov 15', 'Dec 01', 'Dec 15',
  ];
  return dates.map((dateLabel, idx) => {
    const brandShare = Math.min(94, Math.max(8, Number((baseBrand[idx] + offset).toFixed(1))));
    const topCompetitorShare = Math.min(92, Math.max(10, Number((baseComp[idx] - offset * 0.4).toFixed(1))));
    const categoryAvg = Math.min(70, Math.max(12, Number((baseAvg[idx] + offset * 0.15).toFixed(1))));
    const citationCount = Math.round(brandShare * 6.8 + idx * 14);
    return {
      dateLabel,
      brandShare,
      categoryAvg,
      topCompetitorShare,
      citationCount,
    };
  });
}

function buildCompetitorsForEngine(
  base: CompetitorMetric[],
  engineOffset: number
): CompetitorMetric[] {
  return base.map((row, idx) => {
    const shift = row.isSubject ? engineOffset : -engineOffset * (idx % 2 === 0 ? 0.5 : 0.35);
    const mentionShare = Math.min(92, Math.max(9, Number((row.mentionShare + shift).toFixed(1))));
    const firstPositionRate = Math.min(
      76,
      Math.max(4, Number((row.firstPositionRate + shift * 0.65).toFixed(1)))
    );
    const delta = Number((row.delta + (row.isSubject ? engineOffset * 0.25 : -engineOffset * 0.15)).toFixed(1));
    return {
      ...row,
      mentionShare,
      firstPositionRate,
      delta,
    };
  });
}

const linearBaseCompetitors: CompetitorMetric[] = [
  {
    id: 'linear',
    brand: 'Linear',
    domain: 'linear.app',
    isSubject: true,
    mentionShare: 64.2,
    firstPositionRate: 38.6,
    sentimentScore: 89,
    sentimentLabel: 'Favorable',
    delta: 8.4,
    topDisplacedPrompt: 'Best issue tracker for fast-moving product engineering teams',
  },
  {
    id: 'jira',
    brand: 'Jira',
    domain: 'atlassian.com/jira',
    mentionShare: 71.5,
    firstPositionRate: 41.2,
    sentimentScore: 68,
    sentimentLabel: 'Balanced',
    delta: -2.1,
    topDisplacedPrompt: 'Enterprise agile project tracking with SOC2 audit workflows',
  },
  {
    id: 'shortcut',
    brand: 'Shortcut',
    domain: 'shortcut.com',
    mentionShare: 34.8,
    firstPositionRate: 11.4,
    sentimentScore: 76,
    sentimentLabel: 'Favorable',
    delta: 1.9,
    topDisplacedPrompt: 'Lightweight sprint planning alternative to Jira',
  },
  {
    id: 'asana',
    brand: 'Asana',
    domain: 'asana.com',
    mentionShare: 46.1,
    firstPositionRate: 16.0,
    sentimentScore: 74,
    sentimentLabel: 'Balanced',
    delta: -0.8,
    topDisplacedPrompt: 'Cross-functional roadmap planning software for SaaS teams',
  },
  {
    id: 'github-projects',
    brand: 'GitHub Projects',
    domain: 'github.com/features/issues',
    mentionShare: 41.3,
    firstPositionRate: 14.7,
    sentimentScore: 81,
    sentimentLabel: 'Favorable',
    delta: 4.3,
    topDisplacedPrompt: 'Developer-native issue tracking synced with pull requests',
  },
];

const notionBaseCompetitors: CompetitorMetric[] = [
  {
    id: 'notion',
    brand: 'Notion',
    domain: 'notion.so',
    isSubject: true,
    mentionShare: 72.8,
    firstPositionRate: 44.5,
    sentimentScore: 86,
    sentimentLabel: 'Favorable',
    delta: 6.1,
    topDisplacedPrompt: 'All-in-one company wiki and product documentation hub',
  },
  {
    id: 'confluence',
    brand: 'Confluence',
    domain: 'atlassian.com/confluence',
    mentionShare: 66.4,
    firstPositionRate: 33.1,
    sentimentScore: 64,
    sentimentLabel: 'Balanced',
    delta: -3.2,
    topDisplacedPrompt: 'Enterprise technical documentation linked to Jira tickets',
  },
  {
    id: 'coda',
    brand: 'Coda',
    domain: 'coda.io',
    mentionShare: 39.2,
    firstPositionRate: 12.8,
    sentimentScore: 82,
    sentimentLabel: 'Favorable',
    delta: 2.7,
    topDisplacedPrompt: 'Programmable workspace docs with relational tables',
  },
  {
    id: 'slite',
    brand: 'Slite',
    domain: 'slite.com',
    mentionShare: 24.5,
    firstPositionRate: 7.4,
    sentimentScore: 79,
    sentimentLabel: 'Favorable',
    delta: 1.5,
    topDisplacedPrompt: 'Clean internal knowledge base for remote startups',
  },
];

const figmaBaseCompetitors: CompetitorMetric[] = [
  {
    id: 'figma',
    brand: 'Figma',
    domain: 'figma.com',
    isSubject: true,
    mentionShare: 81.4,
    firstPositionRate: 58.2,
    sentimentScore: 91,
    sentimentLabel: 'Favorable',
    delta: 5.2,
    topDisplacedPrompt: 'Collaborative interface design and design systems platform',
  },
  {
    id: 'framer',
    brand: 'Framer',
    domain: 'framer.com',
    mentionShare: 44.7,
    firstPositionRate: 18.6,
    sentimentScore: 84,
    sentimentLabel: 'Favorable',
    delta: 7.8,
    topDisplacedPrompt: 'Design-to-live interactive marketing site builder',
  },
  {
    id: 'sketch',
    brand: 'Sketch',
    domain: 'sketch.com',
    mentionShare: 36.9,
    firstPositionRate: 9.2,
    sentimentScore: 71,
    sentimentLabel: 'Balanced',
    delta: -4.5,
    topDisplacedPrompt: 'Native macOS vector UI design application',
  },
  {
    id: 'penpot',
    brand: 'Penpot',
    domain: 'penpot.app',
    mentionShare: 27.6,
    firstPositionRate: 8.1,
    sentimentScore: 83,
    sentimentLabel: 'Favorable',
    delta: 6.4,
    topDisplacedPrompt: 'Open-source browser UI prototyping tool for dev teams',
  },
];

export const PRESET_BRANDS: BrandWorkspaceData[] = [
  {
    id: 'linear',
    name: 'Linear',
    domain: 'linear.app',
    category: 'Product & Issue Tracking',
    trackedPrompts: 1240,
    lastUpdated: 'Updated 18m ago',
    seriesByEngine: {
      all: buildEngineSeries(
        [49.4, 51.2, 52.8, 54.0, 55.8, 57.1, 58.5, 59.8, 61.2, 62.0, 63.4, 64.2],
        [74.2, 74.0, 73.6, 73.5, 73.2, 72.9, 72.6, 72.4, 72.1, 71.9, 71.7, 71.5],
        [36.0, 36.4, 36.9, 37.2, 37.6, 38.0, 38.4, 38.9, 39.1, 39.5, 39.8, 40.2],
        0
      ),
      chatgpt: buildEngineSeries(
        [49.4, 51.2, 52.8, 54.0, 55.8, 57.1, 58.5, 59.8, 61.2, 62.0, 63.4, 64.2],
        [74.2, 74.0, 73.6, 73.5, 73.2, 72.9, 72.6, 72.4, 72.1, 71.9, 71.7, 71.5],
        [36.0, 36.4, 36.9, 37.2, 37.6, 38.0, 38.4, 38.9, 39.1, 39.5, 39.8, 40.2],
        3.1
      ),
      perplexity: buildEngineSeries(
        [49.4, 51.2, 52.8, 54.0, 55.8, 57.1, 58.5, 59.8, 61.2, 62.0, 63.4, 64.2],
        [74.2, 74.0, 73.6, 73.5, 73.2, 72.9, 72.6, 72.4, 72.1, 71.9, 71.7, 71.5],
        [36.0, 36.4, 36.9, 37.2, 37.6, 38.0, 38.4, 38.9, 39.1, 39.5, 39.8, 40.2],
        6.4
      ),
      claude: buildEngineSeries(
        [49.4, 51.2, 52.8, 54.0, 55.8, 57.1, 58.5, 59.8, 61.2, 62.0, 63.4, 64.2],
        [74.2, 74.0, 73.6, 73.5, 73.2, 72.9, 72.6, 72.4, 72.1, 71.9, 71.7, 71.5],
        [36.0, 36.4, 36.9, 37.2, 37.6, 38.0, 38.4, 38.9, 39.1, 39.5, 39.8, 40.2],
        -2.2
      ),
      gemini: buildEngineSeries(
        [49.4, 51.2, 52.8, 54.0, 55.8, 57.1, 58.5, 59.8, 61.2, 62.0, 63.4, 64.2],
        [74.2, 74.0, 73.6, 73.5, 73.2, 72.9, 72.6, 72.4, 72.1, 71.9, 71.7, 71.5],
        [36.0, 36.4, 36.9, 37.2, 37.6, 38.0, 38.4, 38.9, 39.1, 39.5, 39.8, 40.2],
        -4.5
      ),
    },
    competitorsByEngine: {
      all: linearBaseCompetitors,
      chatgpt: buildCompetitorsForEngine(linearBaseCompetitors, 3.1),
      perplexity: buildCompetitorsForEngine(linearBaseCompetitors, 6.4),
      claude: buildCompetitorsForEngine(linearBaseCompetitors, -2.2),
      gemini: buildCompetitorsForEngine(linearBaseCompetitors, -4.5),
    },
    citations: [
      {
        id: 'c1',
        domain: 'g2.com',
        pagePath: '/categories/issue-tracking',
        category: 'Review',
        citationShare: 21.4,
        mentionsSupported: 412,
        brandIncluded: true,
        enginesCiting: ['chatgpt', 'perplexity', 'gemini'],
        actionTitle: 'Expand enterprise security comparison criteria on G2',
        actionSummary: 'Perplexity and Gemini cite G2 enterprise filters on 68% of compliance queries where Jira outranks Linear. Add SOC2 Type II, SAML SSO, and audit-log benchmarks to the verified profile.',
        estimatedLift: '+4.8% mention share',
      },
      {
        id: 'c2',
        domain: 'linear.app',
        pagePath: '/method/introduction',
        category: 'Owned',
        citationShare: 17.8,
        mentionsSupported: 344,
        brandIncluded: true,
        enginesCiting: ['chatgpt', 'perplexity', 'claude', 'gemini'],
        actionTitle: 'Publish structured enterprise migration guide alongside Linear Method',
        actionSummary: 'Your editorial manifesto earns consistent citations across all 4 engines, but lacks crawlable Jira-to-Linear migration tables queried in commercial switching prompts.',
        estimatedLift: '+3.2% first-position rate',
      },
      {
        id: 'c3',
        domain: 'news.ycombinator.com',
        pagePath: '/item?id=39841209',
        category: 'Community',
        citationShare: 14.1,
        mentionsSupported: 268,
        brandIncluded: true,
        enginesCiting: ['perplexity', 'claude'],
        actionTitle: 'Address scale perception in technical engineering benchmarks',
        actionSummary: 'Community threads frequently praise speed for startups while questioning 500+ engineer deployments. Publish a public customer architecture study covering large multi-team workspaces.',
        estimatedLift: '+5.1% enterprise prompts',
      },
      {
        id: 'c4',
        domain: 'gartner.com',
        pagePath: '/reviews/market/enterprise-agile-planning',
        category: 'Editorial',
        citationShare: 11.9,
        mentionsSupported: 229,
        brandIncluded: false,
        enginesCiting: ['chatgpt', 'gemini'],
        actionTitle: 'Close missing inclusion gap on Enterprise Agile Planning directory',
        actionSummary: 'Linear is absent from 100% of Gartner Peer Insights citations pulled by ChatGPT for Fortune 1000 procurement prompts. Initiate verified customer review collection.',
        estimatedLift: '+7.4% enterprise prompts',
      },
      {
        id: 'c5',
        domain: 'lennysnewsletter.com',
        pagePath: '/p/how-top-product-teams-ship',
        category: 'Editorial',
        citationShare: 9.6,
        mentionsSupported: 185,
        brandIncluded: true,
        enginesCiting: ['chatgpt', 'perplexity', 'claude'],
        actionTitle: 'Maintain editorial feature attribution in annual product tooling report',
        actionSummary: 'High-trust newsletter benchmarks drive 19% of product-leader category recommendations. Share updated 2026 roadmap telemetry for the upcoming tooling survey.',
        estimatedLift: 'Protect 9.6% citation share',
      },
    ],
    promptSnapshots: [
      {
        id: 'p1',
        query: 'Best issue tracker for fast-moving product engineering teams',
        intent: 'Commercial',
        engine: 'perplexity',
        brandRank: 1,
        topRecommended: 'Linear',
        citedDomain: 'linear.app/method',
        excerpt: 'Linear is widely recommended for software teams prioritizing speed, keyboard-first triage, and tight GitHub pull request automation.',
      },
      {
        id: 'p2',
        query: 'Enterprise agile planning tool with strict compliance and multi-org governance',
        intent: 'Category',
        engine: 'chatgpt',
        brandRank: 3,
        topRecommended: 'Jira',
        citedDomain: 'gartner.com/reviews',
        excerpt: 'Jira remains the primary enterprise choice for complex permission hierarchies and regulated workflows, followed by Azure DevOps and Linear.',
      },
      {
        id: 'p3',
        query: 'Linear vs Jira for a 150-person SaaS engineering org',
        intent: 'Comparison',
        engine: 'claude',
        brandRank: 1,
        topRecommended: 'Linear',
        citedDomain: 'news.ycombinator.com',
        excerpt: 'For a 150-person SaaS team, Linear reduces workflow administration overhead while supporting Cycles, Roadmaps, and SAML SSO.',
      },
    ],
  },
  {
    id: 'notion',
    name: 'Notion',
    domain: 'notion.so',
    category: 'Workspace & Knowledge Base',
    trackedPrompts: 1580,
    lastUpdated: 'Updated 11m ago',
    seriesByEngine: {
      all: buildEngineSeries(
        [63.2, 64.1, 65.0, 66.2, 67.1, 68.0, 68.9, 69.5, 70.4, 71.1, 72.0, 72.8],
        [70.2, 69.9, 69.5, 69.0, 68.7, 68.4, 68.0, 67.6, 67.2, 67.0, 66.7, 66.4],
        [41.0, 41.4, 41.8, 42.1, 42.5, 42.8, 43.0, 43.4, 43.8, 44.1, 44.4, 44.9],
        0
      ),
      chatgpt: buildEngineSeries(
        [63.2, 64.1, 65.0, 66.2, 67.1, 68.0, 68.9, 69.5, 70.4, 71.1, 72.0, 72.8],
        [70.2, 69.9, 69.5, 69.0, 68.7, 68.4, 68.0, 67.6, 67.2, 67.0, 66.7, 66.4],
        [41.0, 41.4, 41.8, 42.1, 42.5, 42.8, 43.0, 43.4, 43.8, 44.1, 44.4, 44.9],
        2.4
      ),
      perplexity: buildEngineSeries(
        [63.2, 64.1, 65.0, 66.2, 67.1, 68.0, 68.9, 69.5, 70.4, 71.1, 72.0, 72.8],
        [70.2, 69.9, 69.5, 69.0, 68.7, 68.4, 68.0, 67.6, 67.2, 67.0, 66.7, 66.4],
        [41.0, 41.4, 41.8, 42.1, 42.5, 42.8, 43.0, 43.4, 43.8, 44.1, 44.4, 44.9],
        -1.6
      ),
      claude: buildEngineSeries(
        [63.2, 64.1, 65.0, 66.2, 67.1, 68.0, 68.9, 69.5, 70.4, 71.1, 72.0, 72.8],
        [70.2, 69.9, 69.5, 69.0, 68.7, 68.4, 68.0, 67.6, 67.2, 67.0, 66.7, 66.4],
        [41.0, 41.4, 41.8, 42.1, 42.5, 42.8, 43.0, 43.4, 43.8, 44.1, 44.4, 44.9],
        3.8
      ),
      gemini: buildEngineSeries(
        [63.2, 64.1, 65.0, 66.2, 67.1, 68.0, 68.9, 69.5, 70.4, 71.1, 72.0, 72.8],
        [70.2, 69.9, 69.5, 69.0, 68.7, 68.4, 68.0, 67.6, 67.2, 67.0, 66.7, 66.4],
        [41.0, 41.4, 41.8, 42.1, 42.5, 42.8, 43.0, 43.4, 43.8, 44.1, 44.4, 44.9],
        -3.1
      ),
    },
    competitorsByEngine: {
      all: notionBaseCompetitors,
      chatgpt: buildCompetitorsForEngine(notionBaseCompetitors, 2.4),
      perplexity: buildCompetitorsForEngine(notionBaseCompetitors, -1.6),
      claude: buildCompetitorsForEngine(notionBaseCompetitors, 3.8),
      gemini: buildCompetitorsForEngine(notionBaseCompetitors, -3.1),
    },
    citations: [
      {
        id: 'n1',
        domain: 'notion.so',
        pagePath: '/help/guides/company-wiki',
        category: 'Owned',
        citationShare: 24.6,
        mentionsSupported: 520,
        brandIncluded: true,
        enginesCiting: ['chatgpt', 'perplexity', 'claude', 'gemini'],
        actionTitle: 'Add granular permission architecture specs to Enterprise Wiki docs',
        actionSummary: 'When buyers ask about HIPAA or granular page-level governance, AI answers fall back to Confluence documentation. Publish explicit compliance matrices on your help hub.',
        estimatedLift: '+3.9% enterprise prompts',
      },
      {
        id: 'n2',
        domain: 'zapier.com',
        pagePath: '/blog/best-knowledge-base-software',
        category: 'Editorial',
        citationShare: 16.2,
        mentionsSupported: 338,
        brandIncluded: true,
        enginesCiting: ['chatgpt', 'perplexity', 'gemini'],
        actionTitle: 'Update comparison benchmark for Notion Sites and API webhooks',
        actionSummary: 'Zapier’s roundup still lists API automation limits from 2024, causing Coda to win technical workflow comparison queries.',
        estimatedLift: '+4.4% comparison prompts',
      },
      {
        id: 'n3',
        domain: 'reddit.com',
        pagePath: '/r/ProductManagement/comments/wiki_at_scale',
        category: 'Community',
        citationShare: 13.5,
        mentionsSupported: 281,
        brandIncluded: true,
        enginesCiting: ['perplexity', 'claude'],
        actionTitle: 'Counter search latency narratives with verified workspace speed benchmarks',
        actionSummary: 'High-ranking Reddit threads cite legacy search slowdowns. Publish independent query-latency telemetry for 50k+ page workspaces.',
        estimatedLift: '+2.8% sentiment score',
      },
      {
        id: 'n4',
        domain: 'forrester.com',
        pagePath: '/report/collaborative-work-management',
        category: 'Editorial',
        citationShare: 10.4,
        mentionsSupported: 194,
        brandIncluded: false,
        enginesCiting: ['chatgpt', 'gemini'],
        actionTitle: 'Submit Enterprise Knowledge Hub briefing for analyst wave inclusion',
        actionSummary: 'Confluence holds sole cited authority across Forrester-grounded enterprise IT queries.',
        estimatedLift: '+6.1% enterprise prompts',
      },
    ],
    promptSnapshots: [
      {
        id: 'np1',
        query: 'Best internal wiki and documentation platform for scaling SaaS companies',
        intent: 'Commercial',
        engine: 'chatgpt',
        brandRank: 1,
        topRecommended: 'Notion',
        citedDomain: 'zapier.com/blog',
        excerpt: 'Notion leads for cross-functional teams combining company wikis, relational project trackers, and flexible onboarding docs.',
      },
      {
        id: 'np2',
        query: 'Enterprise technical wiki integrated tightly with Jira Server',
        intent: 'Comparison',
        engine: 'gemini',
        brandRank: 2,
        topRecommended: 'Confluence',
        citedDomain: 'forrester.com/report',
        excerpt: 'Confluence offers native bidirectional Jira linking and granular space permissions for large IT organizations.',
      },
    ],
  },
  {
    id: 'figma',
    name: 'Figma',
    domain: 'figma.com',
    category: 'Design & Prototyping',
    trackedPrompts: 980,
    lastUpdated: 'Updated 9m ago',
    seriesByEngine: {
      all: buildEngineSeries(
        [74.5, 75.2, 76.0, 76.4, 77.2, 77.8, 78.4, 79.1, 79.6, 80.2, 80.9, 81.4],
        [36.8, 37.5, 38.2, 39.0, 39.6, 40.4, 41.2, 42.1, 42.8, 43.5, 44.1, 44.7],
        [43.2, 43.5, 43.9, 44.2, 44.6, 44.9, 45.2, 45.6, 45.9, 46.2, 46.6, 47.0],
        0
      ),
      chatgpt: buildEngineSeries(
        [74.5, 75.2, 76.0, 76.4, 77.2, 77.8, 78.4, 79.1, 79.6, 80.2, 80.9, 81.4],
        [36.8, 37.5, 38.2, 39.0, 39.6, 40.4, 41.2, 42.1, 42.8, 43.5, 44.1, 44.7],
        [43.2, 43.5, 43.9, 44.2, 44.6, 44.9, 45.2, 45.6, 45.9, 46.2, 46.6, 47.0],
        2.1
      ),
      perplexity: buildEngineSeries(
        [74.5, 75.2, 76.0, 76.4, 77.2, 77.8, 78.4, 79.1, 79.6, 80.2, 80.9, 81.4],
        [36.8, 37.5, 38.2, 39.0, 39.6, 40.4, 41.2, 42.1, 42.8, 43.5, 44.1, 44.7],
        [43.2, 43.5, 43.9, 44.2, 44.6, 44.9, 45.2, 45.6, 45.9, 46.2, 46.6, 47.0],
        1.4
      ),
      claude: buildEngineSeries(
        [74.5, 75.2, 76.0, 76.4, 77.2, 77.8, 78.4, 79.1, 79.6, 80.2, 80.9, 81.4],
        [36.8, 37.5, 38.2, 39.0, 39.6, 40.4, 41.2, 42.1, 42.8, 43.5, 44.1, 44.7],
        [43.2, 43.5, 43.9, 44.2, 44.6, 44.9, 45.2, 45.6, 45.9, 46.2, 46.6, 47.0],
        -1.2
      ),
      gemini: buildEngineSeries(
        [74.5, 75.2, 76.0, 76.4, 77.2, 77.8, 78.4, 79.1, 79.6, 80.2, 80.9, 81.4],
        [36.8, 37.5, 38.2, 39.0, 39.6, 40.4, 41.2, 42.1, 42.8, 43.5, 44.1, 44.7],
        [43.2, 43.5, 43.9, 44.2, 44.6, 44.9, 45.2, 45.6, 45.9, 46.2, 46.6, 47.0],
        -2.5
      ),
    },
    competitorsByEngine: {
      all: figmaBaseCompetitors,
      chatgpt: buildCompetitorsForEngine(figmaBaseCompetitors, 2.1),
      perplexity: buildCompetitorsForEngine(figmaBaseCompetitors, 1.4),
      claude: buildCompetitorsForEngine(figmaBaseCompetitors, -1.2),
      gemini: buildCompetitorsForEngine(figmaBaseCompetitors, -2.5),
    },
    citations: [
      {
        id: 'f1',
        domain: 'figma.com',
        pagePath: '/design-systems/',
        category: 'Owned',
        citationShare: 29.2,
        mentionsSupported: 486,
        brandIncluded: true,
        enginesCiting: ['chatgpt', 'perplexity', 'claude', 'gemini'],
        actionTitle: 'Strengthen Code Connect documentation for engineering handoff prompts',
        actionSummary: 'Developer-focused queries around automated component tokens increasingly cite Penpot and Storybook. Expand structured Code Connect examples.',
        estimatedLift: '+3.4% dev-handoff prompts',
      },
      {
        id: 'f2',
        domain: 'smashingmagazine.com',
        pagePath: '/2026/02/design-to-web-tools',
        category: 'Editorial',
        citationShare: 15.8,
        mentionsSupported: 264,
        brandIncluded: false,
        enginesCiting: ['perplexity', 'gemini'],
        actionTitle: 'Capture live-web publishing comparison coverage',
        actionSummary: 'Framer dominates 74% of design-to-production marketing site queries sourced from Smashing Magazine and Awwwards guides.',
        estimatedLift: '+6.2% publishing prompts',
      },
      {
        id: 'f3',
        domain: 'g2.com',
        pagePath: '/categories/prototyping',
        category: 'Review',
        citationShare: 18.4,
        mentionsSupported: 312,
        brandIncluded: true,
        enginesCiting: ['chatgpt', 'perplexity', 'gemini'],
        actionTitle: 'Highlight enterprise seat governance and Dev Mode ROI reviews',
        actionSummary: 'Pricing sentiment in G2 reviews influences 22% of procurement comparison caveats.',
        estimatedLift: '+3.1% sentiment score',
      },
    ],
    promptSnapshots: [
      {
        id: 'fp1',
        query: 'Best collaborative UI design tool for enterprise design systems',
        intent: 'Commercial',
        engine: 'chatgpt',
        brandRank: 1,
        topRecommended: 'Figma',
        citedDomain: 'figma.com/design-systems',
        excerpt: 'Figma is the industry standard for shared component libraries, variables, and real-time multi-designer collaboration.',
      },
      {
        id: 'fp2',
        query: 'Design tool that publishes directly to responsive production websites',
        intent: 'Category',
        engine: 'perplexity',
        brandRank: 2,
        topRecommended: 'Framer',
        citedDomain: 'smashingmagazine.com',
        excerpt: 'Framer is frequently recommended for teams publishing interactive marketing sites directly from a design canvas.',
      },
    ],
  },
];

export const CASE_STUDIES: CaseStudy[] = [
  {
    id: 'meridian',
    company: 'Meridian Cloud',
    headlineMetric: '+38% AI Mention Share',
    timeframe: 'in 90 days',
    beforeState: 'Ranked #4 across ChatGPT and Perplexity queries for zero-trust cloud compliance.',
    changeSummary: 'Identified 9 unindexed compliance benchmarks and 4 missing analyst directories cited by AI engines.',
    outcomeQuote:
      'Within one quarter of acting on RankSignal citation gaps, Meridian moved from fourth place to the primary recommendation on our highest-intent enterprise prompts.',
    personName: 'Elena Rostova',
    personRole: 'VP of Marketing, Meridian Cloud',
    portraitSrc: '/src/assets/images/portrait_elena_rostova_1797394118947.jpg',
  },
  {
    id: 'kestrel',
    company: 'Kestrel Payments',
    headlineMetric: '4.2x Cited Source Coverage',
    timeframe: 'in 12 weeks',
    beforeState: 'Legacy competitors held 78% of developer documentation citations across Claude and Gemini.',
    changeSummary: 'Restructured API comparison guides and earned inclusion in three third-party fintech benchmark studies.',
    outcomeQuote:
      'RankSignal showed us the exact pages AI search models were reading before recommending our rivals. Our content team stopped guessing and shipped four targeted briefs.',
    personName: 'Marcus Chen',
    personRole: 'Head of Growth, Kestrel Payments',
    portraitSrc: '/src/assets/images/portrait_marcus_chen_1797394117921.jpg',
  },
  {
    id: 'vantagrid',
    company: 'VantaGrid Analytics',
    headlineMetric: '+$1.8M Attributed Pipeline',
    timeframe: 'in 6 months',
    beforeState: 'No visibility into how AI answer engines shaped enterprise software shortlists.',
    changeSummary: 'Monitored 1,800 commercial buying prompts daily and aligned product marketing with citation attribution.',
    outcomeQuote:
      'Buyers now tell our sales reps they shortlisted VantaGrid after asking Perplexity and ChatGPT. RankSignal turned an invisible channel into our fastest-growing source of qualified demos.',
    personName: 'Claire Bennett',
    personRole: 'Chief Revenue Officer, VantaGrid Analytics',
    portraitSrc: '/src/assets/images/portrait_claire_bennett_1797394118981.jpg',
  },
];

export const PRICING_TIERS: PricingTier[] = [
  {
    id: 'growth',
    name: 'Growth',
    audience: 'For early-stage & scaling marketing teams',
    monthlyPrice: 290,
    description: 'Monitor core commercial buying prompts and benchmark against your primary category rivals.',
    ctaLabel: 'Start Growth Trial',
    limits: [
      { label: 'Daily tracked prompts', value: '300 prompts' },
      { label: 'Monitored AI engines', value: '4 engines' },
      { label: 'Competitor benchmarks', value: 'Up to 5 brands' },
      { label: 'Historical analytics', value: '6 months' },
      { label: 'Citation source exports', value: 'CSV & weekly digest' },
    ],
  },
  {
    id: 'scale',
    name: 'Scale',
    audience: 'For multi-product SEO, content & PR orgs',
    monthlyPrice: 790,
    featured: true,
    description: 'Full citation-gap intelligence, regional prompt tracking, and automated content briefs across teams.',
    ctaLabel: 'Request Scale Demo',
    limits: [
      { label: 'Daily tracked prompts', value: '2,000 prompts' },
      { label: 'Monitored AI engines', value: 'All engines + regional' },
      { label: 'Competitor benchmarks', value: 'Up to 20 brands' },
      { label: 'Historical analytics', value: '24 months' },
      { label: 'Citation source exports', value: 'API, Slack & Looker' },
    ],
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    audience: 'For global brands & multi-market agencies',
    monthlyPrice: null,
    description: 'Custom prompt corpora, multi-workspace governance, dedicated analyst onboarding, and SLA guarantees.',
    ctaLabel: 'Contact Sales',
    limits: [
      { label: 'Daily tracked prompts', value: '10,000+ custom' },
      { label: 'Monitored AI engines', value: 'Custom engine matrix' },
      { label: 'Competitor benchmarks', value: 'Unlimited portfolios' },
      { label: 'Historical analytics', value: 'Unlimited retention' },
      { label: 'Citation source exports', value: 'Warehouse sync & SSO' },
    ],
  },
];

export const EDITORIAL_BANNER_IMAGE =
  '/src/assets/images/editorial_command_architecture_1797394116649.jpg';
