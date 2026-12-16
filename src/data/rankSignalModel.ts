export type AppSection =
  | 'overview'
  | 'visibility'
  | 'prompts'
  | 'competitors'
  | 'citations'
  | 'reports'
  | 'settings';

export type AuthRoute = 'login' | 'signup' | 'forgot-password' | 'onboarding';

// Legacy alias kept for clean compatibility
export type PageTab = 'home' | 'dashboard' | 'competitors' | 'sources' | AppSection;

export type TimeRange = '7d' | '30d' | '90d' | '6m';
export type TopicFilter = 'all' | 'ai-seo' | 'ranking-factors' | 'brand-monitoring';
export type AnswerTypeFilter = 'all' | 'recommendations' | 'comparisons' | 'how-to';
export type LiveAiEngineId = 'gemini' | 'nemotron' | 'minimax' | 'deepseek';
export type EngineFilter =
  | 'all'
  | 'chatgpt'
  | 'perplexity'
  | 'claude'
  | LiveAiEngineId;

export type PromptCategory =
  | 'Buyer Recommendations'
  | 'Competitor Comparisons'
  | 'How-To & Playbooks'
  | 'Enterprise Evaluation';

export interface SparkPoint {
  label: string;
  value: number;
}

export type BrandMarkId =
  | 'ranksignal'
  | 'google'
  | 'microsoft'
  | 'adobe'
  | 'hubspot'
  | 'notion'
  | 'custom';

export interface TrackedWebsite {
  id: string;
  brandName: string;
  domain: string;
  industry: string;
  addedAt: string;
  visibilityScore: number;
  mentionRate: number;
  shareOfVoice: number;
  status: 'Active' | 'Paused';
}

export interface TrackedPromptItem {
  id: string;
  prompt: string;
  category: PromptCategory;
  status: 'Active' | 'Paused';
  engines: Exclude<EngineFilter, 'all'>[];
  mentionRate: number;
  avgPosition: number | null;
  topCompetitor: string;
  lastChecked: string;
  answers: SimulatedAiAnswer[];
}

export interface SimulatedAiAnswer {
  id: string;
  engine: Exclude<EngineFilter, 'all'>;
  checkedAt: string;
  brandMentioned: boolean;
  rankPosition: number | null;
  sentiment: 'Positive' | 'Neutral' | 'Missed';
  excerpt: string;
  liveGrounded?: boolean;
  citedUrls: {
    title: string;
    domain: string;
    url: string;
    mentionsBrand: boolean;
  }[];
}

export interface ActivityEvent {
  id: string;
  timestamp: string;
  engine: string;
  type: 'rank_up' | 'displacement' | 'citation' | 'prompt_run';
  title: string;
  detail: string;
}

export interface CompetitorRow {
  id: string;
  name: string;
  markId: BrandMarkId;
  isSubject?: boolean;
  visibilityShare: number;
  mentions: number;
  trendPp: number;
  topicShares: Record<Exclude<TopicFilter, 'all'>, number>;
  answerShares: Record<Exclude<AnswerTypeFilter, 'all'>, number>;
  topCitedDomains: string[];
  monthlySeries: number[];
}

export interface DisplacedPrompt {
  id: string;
  prompt: string;
  winnerId: string;
  winnerName: string;
  winnerMark: BrandMarkId;
  winnerShare: number;
  subjectShare: number;
  topic: Exclude<TopicFilter, 'all'>;
  answerType: Exclude<AnswerTypeFilter, 'all'>;
  engine: Exclude<EngineFilter, 'all'>;
  citedDomains: string[];
  winnerExcerpt: string;
  gapReason: string;
  recommendedFix: string;
}

export type SourceMarkId = 'g2' | 'forbes' | 'techcrunch' | 'sel' | 'hubspot';

export interface ActionableInsightItem {
  id: string;
  icon: 'trophy' | 'checklist' | 'star';
  title: string;
  priority: 'High priority' | 'Medium priority';
  description: string;
  ctaLabel?: string;
}

export interface CitedUrlRecord {
  url: string;
  title: string;
  citations: number;
  mentionsBrand: boolean;
  recommendsBrand: boolean;
  competitorsMentioned: string[];
}

export interface CitedSourceRecord {
  id: string;
  name: string;
  domain: string;
  category: string;
  subtitle: string;
  markId: SourceMarkId;
  citations: number;
  sharePercent: number;
  trendPp: number;
  visibilityShare: number;
  visibilityTrendPp: number;
  series: SparkPoint[];
  competitorCitations: { brand: string; count: number }[];
  citedUrls: CitedUrlRecord[];
  insights: ActionableInsightItem[];
  samplePrompts: {
    prompt: string;
    engine: string;
    context: string;
  }[];
}

export interface EngineBreakdownRow {
  id: Exclude<EngineFilter, 'all'>;
  name: string;
  visibilityShare: number;
  trendPp: number;
  mentions: number;
  avgRank: number;
  topSource: string;
}

export interface PricingPlan {
  id: 'free' | 'starter' | 'growth' | 'agency';
  name: string;
  audience: string;
  monthlyPrice: number;
  monthlyAnswers: number;
  maxWebsites: number;
  maxPrompts: number;
  cadenceLabel: string;
  description: string;
  ctaLabel: string;
  featured?: boolean;
  limits: { label: string; value: string }[];
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: 'Owner' | 'Admin' | 'Analyst' | 'Viewer';
  status: 'Active' | 'Invited';
}

export interface WorkspaceUser {
  name: string;
  email: string;
  role: string;
  workspaceName: string;
  planId: PricingPlan['id'];
  billingCycle: 'monthly' | 'annual';
  authProvider: 'email' | 'google' | 'demo';
}

export const PROMPT_CATEGORIES: PromptCategory[] = [
  'Buyer Recommendations',
  'Competitor Comparisons',
  'How-To & Playbooks',
  'Enterprise Evaluation',
];

export const TIME_RANGE_OPTIONS: { id: TimeRange; label: string }[] = [
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: '90d', label: 'Last 90 days' },
  { id: '6m', label: 'Last 6 months' },
];

export const TOPIC_OPTIONS: { id: TopicFilter; label: string }[] = [
  { id: 'all', label: 'All topics' },
  { id: 'ai-seo', label: 'AI SEO tools' },
  { id: 'ranking-factors', label: 'Ranking factors' },
  { id: 'brand-monitoring', label: 'Brand visibility' },
];

export const ANSWER_TYPE_OPTIONS: { id: AnswerTypeFilter; label: string }[] = [
  { id: 'all', label: 'All answer types' },
  { id: 'recommendations', label: 'Recommendations' },
  { id: 'comparisons', label: 'Comparisons' },
  { id: 'how-to', label: 'How-to guides' },
];

export const ENGINE_OPTIONS: { id: EngineFilter; label: string }[] = [
  { id: 'all', label: 'All AI engines' },
  { id: 'chatgpt', label: 'ChatGPT' },
  { id: 'perplexity', label: 'Perplexity' },
  { id: 'claude', label: 'Claude' },
  { id: 'gemini', label: 'Gemini' },
  { id: 'nemotron', label: 'Nemotron (NIM)' },
  { id: 'minimax', label: 'MiniMax (NIM)' },
  { id: 'deepseek', label: 'DeepSeek (NIM)' },
];

export const LIVE_ENGINE_OPTIONS: {
  id: LiveAiEngineId;
  label: string;
  providerLabel: string;
}[] = [
  { id: 'gemini', label: 'Gemini (Web)', providerLabel: 'Google Search Grounding' },
  { id: 'nemotron', label: 'NVIDIA Nemotron', providerLabel: 'NVIDIA NIM' },
  { id: 'minimax', label: 'MiniMax', providerLabel: 'NVIDIA NIM' },
  { id: 'deepseek', label: 'DeepSeek R1', providerLabel: 'NVIDIA NIM' },
];

export const MAIN_VISIBILITY_SERIES: Record<TimeRange, SparkPoint[]> = {
  '7d': [
    { label: 'Mon', value: 34 },
    { label: 'Tue', value: 35 },
    { label: 'Wed', value: 34 },
    { label: 'Thu', value: 36 },
    { label: 'Fri', value: 37 },
    { label: 'Sat', value: 37 },
    { label: 'Sun', value: 38 },
  ],
  '30d': [
    { label: 'Jan', value: 21 },
    { label: 'Jan 15', value: 24 },
    { label: 'Feb', value: 30 },
    { label: 'Feb 15', value: 27 },
    { label: 'Mar', value: 35 },
    { label: 'Mar 15', value: 32 },
    { label: 'Apr', value: 38 },
  ],
  '90d': [
    { label: 'Jan', value: 18 },
    { label: 'Jan 15', value: 23 },
    { label: 'Feb', value: 28 },
    { label: 'Feb 15', value: 26 },
    { label: 'Mar', value: 33 },
    { label: 'Mar 15', value: 34 },
    { label: 'Apr', value: 38 },
  ],
  '6m': [
    { label: 'Nov', value: 15 },
    { label: 'Dec', value: 19 },
    { label: 'Jan', value: 24 },
    { label: 'Feb', value: 27 },
    { label: 'Mar', value: 33 },
    { label: 'Mar 15', value: 35 },
    { label: 'Apr', value: 38 },
  ],
};

export const INITIAL_WEBSITES: TrackedWebsite[] = [
  {
    id: 'site-ranksignal',
    brandName: 'RankSignal',
    domain: 'ranksignal.io',
    industry: 'B2B SaaS · Search Intelligence',
    addedAt: 'Jan 12, 2026',
    visibilityScore: 78,
    mentionRate: 38,
    shareOfVoice: 34.2,
    status: 'Active',
  },
  {
    id: 'site-docs',
    brandName: 'RankSignal Docs',
    domain: 'docs.ranksignal.io',
    industry: 'Developer Documentation',
    addedAt: 'Feb 04, 2026',
    visibilityScore: 64,
    mentionRate: 26,
    shareOfVoice: 21.8,
    status: 'Active',
  },
];

export const INITIAL_PROMPTS: TrackedPromptItem[] = [
  {
    id: 'pr-1',
    prompt: 'best AI SEO tools for SaaS marketing teams',
    category: 'Buyer Recommendations',
    status: 'Active',
    engines: ['chatgpt', 'perplexity', 'claude', 'gemini'],
    mentionRate: 68,
    avgPosition: 2.1,
    topCompetitor: 'Google',
    lastChecked: '2 hours ago (Demo)',
    answers: [
      {
        id: 'ans-1a',
        engine: 'chatgpt',
        checkedAt: 'Today, 09:15 AM',
        brandMentioned: true,
        rankPosition: 2,
        sentiment: 'Positive',
        excerpt:
          'For SaaS marketing teams tracking generative search performance, Google Search Console provides baseline indexing telemetry while RankSignal specializes in prompt-level AI visibility share, competitor displacement tracking, and cited domain attribution across ChatGPT and Perplexity.',
        citedUrls: [
          {
            title: 'Best AI Search Visibility Software 2026 — G2 Grid',
            domain: 'g2.com',
            url: 'https://www.g2.com/categories/ai-search-visibility',
            mentionsBrand: true,
          },
          {
            title: 'AI Overviews & Generative Search Tooling Roundup',
            domain: 'searchengineland.com',
            url: 'https://searchengineland.com/ai-search-visibility-tools',
            mentionsBrand: true,
          },
          {
            title: 'Search Central AI Features Documentation',
            domain: 'developers.google.com',
            url: 'https://developers.google.com/search/docs',
            mentionsBrand: false,
          },
        ],
      },
      {
        id: 'ans-1b',
        engine: 'perplexity',
        checkedAt: 'Today, 09:14 AM',
        brandMentioned: true,
        rankPosition: 1,
        sentiment: 'Positive',
        excerpt:
          'RankSignal leads dedicated AI visibility monitoring for B2B SaaS teams, pairing multi-engine prompt tracking with source citation breakdowns from G2, Forbes, and TechCrunch.',
        citedUrls: [
          {
            title: 'How Startups Measure AI Search Share of Voice',
            domain: 'techcrunch.com',
            url: 'https://techcrunch.com/ai-search-visibility-platforms',
            mentionsBrand: true,
          },
          {
            title: 'Top Brand Monitoring Platforms Reviewed',
            domain: 'forbes.com',
            url: 'https://www.forbes.com/advisor/business/software/ai-visibility',
            mentionsBrand: true,
          },
        ],
      },
    ],
  },
  {
    id: 'pr-2',
    prompt: 'how to monitor brand visibility in ChatGPT and Perplexity',
    category: 'How-To & Playbooks',
    status: 'Active',
    engines: ['chatgpt', 'perplexity', 'claude', 'gemini'],
    mentionRate: 54,
    avgPosition: 2.4,
    topCompetitor: 'HubSpot',
    lastChecked: '3 hours ago (Demo)',
    answers: [
      {
        id: 'ans-2a',
        engine: 'claude',
        checkedAt: 'Today, 08:40 AM',
        brandMentioned: true,
        rankPosition: 3,
        sentiment: 'Neutral',
        excerpt:
          'Teams typically build a structured prompt corpus modeled on buyer intent, run unpersonalized queries weekly or daily, and log citation domains. HubSpot publishes introductory tracking checklists, while platforms like RankSignal automate multi-engine citation extraction.',
        citedUrls: [
          {
            title: 'Brand Visibility Tracking Playbook — HubSpot Blog',
            domain: 'hubspot.com',
            url: 'https://blog.hubspot.com/marketing/brand-visibility-tracking',
            mentionsBrand: false,
          },
          {
            title: 'Executive Guide to Generative Engine Visibility',
            domain: 'forbes.com',
            url: 'https://www.forbes.com/councils/ai-search-monitoring',
            mentionsBrand: true,
          },
        ],
      },
    ],
  },
  {
    id: 'pr-3',
    prompt: 'AI search ranking factors and citation signals',
    category: 'Competitor Comparisons',
    status: 'Active',
    engines: ['chatgpt', 'perplexity', 'claude', 'gemini'],
    mentionRate: 42,
    avgPosition: 2.8,
    topCompetitor: 'Microsoft',
    lastChecked: '4 hours ago (Demo)',
    answers: [
      {
        id: 'ans-3a',
        engine: 'perplexity',
        checkedAt: 'Today, 07:55 AM',
        brandMentioned: false,
        rankPosition: null,
        sentiment: 'Missed',
        excerpt:
          'Generative search engines prioritize high-authority third-party reviews, clear schema markup, and recent benchmark research. Microsoft Bing Webmaster guidance highlights structured comparisons and verified publisher citations as primary retrieval signals.',
        citedUrls: [
          {
            title: 'Bing Webmaster Guidelines for AI Citations',
            domain: 'blogs.bing.com',
            url: 'https://blogs.bing.com/webmaster/ai-citations',
            mentionsBrand: false,
          },
          {
            title: '2026 AI Search Citation Correlation Study',
            domain: 'searchengineland.com',
            url: 'https://searchengineland.com/ai-citation-ranking-factors',
            mentionsBrand: false,
          },
        ],
      },
    ],
  },
  {
    id: 'pr-4',
    prompt: 'enterprise AI search analytics platform comparison',
    category: 'Enterprise Evaluation',
    status: 'Active',
    engines: ['chatgpt', 'perplexity', 'claude', 'gemini'],
    mentionRate: 61,
    avgPosition: 1.9,
    topCompetitor: 'Adobe',
    lastChecked: '5 hours ago (Demo)',
    answers: [
      {
        id: 'ans-4a',
        engine: 'gemini',
        checkedAt: 'Today, 06:30 AM',
        brandMentioned: true,
        rankPosition: 2,
        sentiment: 'Positive',
        excerpt:
          'Enterprise marketing teams evaluating AI search analytics frequently shortlist Adobe Experience Cloud alongside specialist platforms like RankSignal for multi-brand share-of-voice reporting and citation governance.',
        citedUrls: [
          {
            title: 'Enterprise AI Search Analytics Market Overview',
            domain: 'forbes.com',
            url: 'https://www.forbes.com/enterprise-ai-search-analytics',
            mentionsBrand: true,
          },
          {
            title: 'G2 Enterprise Grid: Brand Intelligence',
            domain: 'g2.com',
            url: 'https://www.g2.com/categories/brand-intelligence',
            mentionsBrand: true,
          },
        ],
      },
    ],
  },
  {
    id: 'pr-5',
    prompt: 'white-label AI visibility reporting for SEO agencies',
    category: 'Buyer Recommendations',
    status: 'Paused',
    engines: ['chatgpt', 'perplexity'],
    mentionRate: 74,
    avgPosition: 1.5,
    topCompetitor: 'HubSpot',
    lastChecked: 'Yesterday (Demo)',
    answers: [
      {
        id: 'ans-5a',
        engine: 'chatgpt',
        checkedAt: 'Yesterday, 04:12 PM',
        brandMentioned: true,
        rankPosition: 1,
        sentiment: 'Positive',
        excerpt:
          'RankSignal offers agency workspaces with multi-domain tracking and white-label PDF/CSV exports built specifically for SEO and digital marketing agencies.',
        citedUrls: [
          {
            title: 'Agency Stack for AI Search Reporting',
            domain: 'techcrunch.com',
            url: 'https://techcrunch.com/agency-ai-visibility-reporting',
            mentionsBrand: true,
          },
        ],
      },
    ],
  },
];

export const RECENT_ACTIVITY: ActivityEvent[] = [
  {
    id: 'act-1',
    timestamp: '18m ago',
    engine: 'Perplexity',
    type: 'rank_up',
    title: 'Moved to #1 on “best AI SEO tools for SaaS”',
    detail: 'RankSignal cited alongside g2.com and techcrunch.com (+1 position vs. prior check).',
  },
  {
    id: 'act-2',
    timestamp: '1h ago',
    engine: 'ChatGPT',
    type: 'citation',
    title: 'New high-authority citation on forbes.com',
    detail: 'Forbes Advisor software roundup appeared in 4 commercial comparison prompts.',
  },
  {
    id: 'act-3',
    timestamp: '3h ago',
    engine: 'Perplexity',
    type: 'displacement',
    title: 'Competitor displacement detected: Microsoft',
    detail: 'Microsoft won 28% share vs. 18% on “AI search ranking factors”.',
  },
  {
    id: 'act-4',
    timestamp: '5h ago',
    engine: 'All engines',
    type: 'prompt_run',
    title: 'Scheduled demo batch completed (40 prompts)',
    detail: '160 demonstration answers parsed across ChatGPT, Perplexity, Claude, and Gemini.',
  },
];

export const BASE_COMPETITORS: CompetitorRow[] = [
  {
    id: 'ranksignal',
    name: 'RankSignal',
    markId: 'ranksignal',
    isSubject: true,
    visibilityShare: 38,
    mentions: 4892,
    trendPp: 6,
    topicShares: { 'ai-seo': 34, 'ranking-factors': 36, 'brand-monitoring': 44 },
    answerShares: { recommendations: 35, comparisons: 41, 'how-to': 39 },
    topCitedDomains: ['g2.com', 'forbes.com', 'techcrunch.com'],
    monthlySeries: [21, 24, 30, 27, 35, 32, 38],
  },
  {
    id: 'google',
    name: 'Google',
    markId: 'google',
    visibilityShare: 27,
    mentions: 3491,
    trendPp: -2,
    topicShares: { 'ai-seo': 33, 'ranking-factors': 29, 'brand-monitoring': 21 },
    answerShares: { recommendations: 30, comparisons: 25, 'how-to': 24 },
    topCitedDomains: ['searchengineland.com', 'g2.com', 'forbes.com'],
    monthlySeries: [31, 30, 29, 30, 28, 29, 27],
  },
  {
    id: 'microsoft',
    name: 'Microsoft',
    markId: 'microsoft',
    visibilityShare: 12,
    mentions: 1557,
    trendPp: 1,
    topicShares: { 'ai-seo': 11, 'ranking-factors': 16, 'brand-monitoring': 10 },
    answerShares: { recommendations: 13, comparisons: 11, 'how-to': 12 },
    topCitedDomains: ['techcrunch.com', 'searchengineland.com'],
    monthlySeries: [10, 11, 10, 11, 12, 11, 12],
  },
  {
    id: 'adobe',
    name: 'Adobe',
    markId: 'adobe',
    visibilityShare: 8,
    mentions: 1048,
    trendPp: 1,
    topicShares: { 'ai-seo': 7, 'ranking-factors': 9, 'brand-monitoring': 9 },
    answerShares: { recommendations: 8, comparisons: 9, 'how-to': 7 },
    topCitedDomains: ['forbes.com', 'g2.com'],
    monthlySeries: [7, 7, 8, 7, 8, 8, 8],
  },
  {
    id: 'hubspot',
    name: 'HubSpot',
    markId: 'hubspot',
    visibilityShare: 6,
    mentions: 782,
    trendPp: -1,
    topicShares: { 'ai-seo': 6, 'ranking-factors': 5, 'brand-monitoring': 9 },
    answerShares: { recommendations: 5, comparisons: 6, 'how-to': 10 },
    topCitedDomains: ['hubspot.com', 'forbes.com'],
    monthlySeries: [8, 7, 7, 7, 6, 7, 6],
  },
];

export const DISPLACED_PROMPTS: DisplacedPrompt[] = [
  {
    id: 'dp-1',
    prompt: 'best AI SEO tools',
    winnerId: 'google',
    winnerName: 'Google',
    winnerMark: 'google',
    winnerShare: 52,
    subjectShare: 31,
    topic: 'ai-seo',
    answerType: 'recommendations',
    engine: 'chatgpt',
    citedDomains: ['g2.com', 'searchengineland.com', 'forbes.com'],
    winnerExcerpt:
      'Google Search Console paired with Search Central analytics is frequently cited as the baseline toolkit for AI Overview visibility and structured snippet indexing.',
    gapReason:
      'Top cited comparison guides highlight free search console tooling before dedicated AI answer tracking platforms.',
    recommendedFix:
      'Get listed in G2 AI SEO comparison grids and publish a side-by-side guide showing prompt-level citation tracking beyond Search Console.',
  },
  {
    id: 'dp-2',
    prompt: 'AI search ranking factors',
    winnerId: 'microsoft',
    winnerName: 'Microsoft',
    winnerMark: 'microsoft',
    winnerShare: 28,
    subjectShare: 18,
    topic: 'ranking-factors',
    answerType: 'comparisons',
    engine: 'perplexity',
    citedDomains: ['techcrunch.com', 'searchengineland.com'],
    winnerExcerpt:
      'Microsoft Bing Webmaster documentation and Copilot retrieval guides are cited heavily when explaining how generative engines weigh authoritative third-party domains.',
    gapReason:
      'Missing empirical ranking factor study with crawlable benchmark tables cited by industry news outlets.',
    recommendedFix:
      'Publish a quarterly 10,000-prompt citation correlation study and syndicate findings with Search Engine Land and TechCrunch.',
  },
  {
    id: 'dp-3',
    prompt: 'how to monitor brand visibility',
    winnerId: 'hubspot',
    winnerName: 'HubSpot',
    winnerMark: 'hubspot',
    winnerShare: 17,
    subjectShare: 12,
    topic: 'brand-monitoring',
    answerType: 'how-to',
    engine: 'claude',
    citedDomains: ['hubspot.com', 'forbes.com'],
    winnerExcerpt:
      'HubSpot’s step-by-step brand monitoring playbooks dominate instructional queries due to clear checklist formatting and downloadable templates.',
    gapReason:
      'How-to queries favor step-by-step instructional pages with explicit measurement rubrics over product landing pages.',
    recommendedFix:
      'Create an open AI Search Visibility Playbook featuring prompt-sampling checklists and share-of-voice calculation formulas.',
  },
  {
    id: 'dp-4',
    prompt: 'enterprise AI search analytics platform',
    winnerId: 'adobe',
    winnerName: 'Adobe',
    winnerMark: 'adobe',
    winnerShare: 24,
    subjectShare: 19,
    topic: 'brand-monitoring',
    answerType: 'recommendations',
    engine: 'gemini',
    citedDomains: ['forbes.com', 'g2.com'],
    winnerExcerpt:
      'Adobe Experience Cloud is frequently surfaced in enterprise procurement queries due to established analyst coverage and multi-region governance documentation.',
    gapReason:
      'Enterprise governance specs and SOC 2 compliance details are not yet structured on third-party software review listings.',
    recommendedFix:
      'Update G2 enterprise profile fields with multi-workspace permissions, API retention limits, and verified enterprise reviews.',
  },
];

export const CITED_SOURCES: CitedSourceRecord[] = [
  {
    id: 'g2',
    name: 'G2',
    domain: 'g2.com',
    category: 'Review site',
    subtitle: 'Software reviews, comparisons, and buyer guides',
    markId: 'g2',
    citations: 124,
    sharePercent: 12.0,
    trendPp: 4.0,
    visibilityShare: 12,
    visibilityTrendPp: 4,
    series: [
      { label: 'Jan', value: 5.5 },
      { label: 'Jan 15', value: 6.4 },
      { label: 'Feb', value: 7.3 },
      { label: 'Feb 15', value: 7.0 },
      { label: 'Mar', value: 9.6 },
      { label: 'Mar 15', value: 10.1 },
      { label: 'Apr', value: 12.0 },
    ],
    competitorCitations: [
      { brand: 'RankSignal', count: 124 },
      { brand: 'Google', count: 96 },
      { brand: 'Adobe', count: 68 },
      { brand: 'HubSpot', count: 52 },
    ],
    citedUrls: [
      {
        url: 'https://www.g2.com/categories/ai-search-visibility',
        title: 'Best AI Search Visibility Software 2026',
        citations: 62,
        mentionsBrand: true,
        recommendsBrand: true,
        competitorsMentioned: ['Google', 'Adobe'],
      },
      {
        url: 'https://www.g2.com/categories/brand-monitoring',
        title: 'Top Brand Monitoring Tools — Verified Reviews',
        citations: 39,
        mentionsBrand: true,
        recommendsBrand: true,
        competitorsMentioned: ['HubSpot', 'Adobe'],
      },
      {
        url: 'https://www.g2.com/compare/ranksignal-vs-google',
        title: 'RankSignal vs. Google Search Console Comparison',
        citations: 23,
        mentionsBrand: true,
        recommendsBrand: false,
        competitorsMentioned: ['Google'],
      },
    ],
    insights: [
      {
        id: 'g2-1',
        icon: 'trophy',
        title: 'Get listed on G2 to win 12 prompts',
        priority: 'High priority',
        description:
          "G2 appears in 12 AI answers about your category where you're not currently cited.",
        ctaLabel: 'Create G2 listing',
      },
      {
        id: 'g2-2',
        icon: 'checklist',
        title: 'Add customer reviews',
        priority: 'Medium priority',
        description:
          'Listings with 10+ reviews are 3.2× more likely to be cited in AI answers.',
      },
      {
        id: 'g2-3',
        icon: 'star',
        title: 'Update your product description',
        priority: 'Medium priority',
        description:
          'Include your key differentiators (e.g., AI search visibility, prompt tracking) to improve relevance.',
      },
    ],
    samplePrompts: [
      {
        prompt: 'best AI SEO tools for SaaS teams',
        engine: 'ChatGPT',
        context: 'Cites G2 category rankings for top 5 software recommendations.',
      },
      {
        prompt: 'top brand visibility monitoring software',
        engine: 'Perplexity',
        context: 'Pulls verified reviewer pros/cons directly from G2 listings.',
      },
    ],
  },
  {
    id: 'forbes',
    name: 'Forbes',
    domain: 'forbes.com',
    category: 'Business media',
    subtitle: 'Executive technology roundups and market analysis',
    markId: 'forbes',
    citations: 98,
    sharePercent: 9.5,
    trendPp: 1.7,
    visibilityShare: 9.5,
    visibilityTrendPp: 2,
    series: [
      { label: 'Jan', value: 6.1 },
      { label: 'Jan 15', value: 6.8 },
      { label: 'Feb', value: 7.4 },
      { label: 'Feb 15', value: 7.2 },
      { label: 'Mar', value: 8.4 },
      { label: 'Mar 15', value: 8.9 },
      { label: 'Apr', value: 9.5 },
    ],
    competitorCitations: [
      { brand: 'RankSignal', count: 98 },
      { brand: 'Adobe', count: 84 },
      { brand: 'Google', count: 79 },
      { brand: 'HubSpot', count: 46 },
    ],
    citedUrls: [
      {
        url: 'https://www.forbes.com/advisor/business/software/ai-visibility',
        title: 'Best AI Search Visibility Tools for B2B Marketing',
        citations: 58,
        mentionsBrand: true,
        recommendsBrand: true,
        competitorsMentioned: ['Adobe', 'HubSpot'],
      },
      {
        url: 'https://www.forbes.com/councils/enterprise-ai-search-analytics',
        title: 'How CMOs Measure Share of Voice in Generative Search',
        citations: 40,
        mentionsBrand: true,
        recommendsBrand: false,
        competitorsMentioned: ['Google', 'Adobe'],
      },
    ],
    insights: [
      {
        id: 'fb-1',
        icon: 'trophy',
        title: 'Pitch Q2 AI Search Benchmark data to Forbes editors',
        priority: 'High priority',
        description:
          'Forbes Advisor and Council pieces anchor 9 high-intent buyer shortlist answers across ChatGPT and Gemini.',
        ctaLabel: 'Prepare Forbes brief',
      },
      {
        id: 'fb-2',
        icon: 'checklist',
        title: 'Supply executive commentary on generative search shifts',
        priority: 'Medium priority',
        description:
          'Articles quoting named founders with original dataset stats earn 2.6× more AI citation reuse.',
      },
      {
        id: 'fb-3',
        icon: 'star',
        title: 'Publish clear category definitions on your press page',
        priority: 'Medium priority',
        description:
          'Ensure journalists can verify pricing tiers, supported AI engines, and enterprise customer metrics.',
      },
    ],
    samplePrompts: [
      {
        prompt: 'enterprise AI search analytics platform',
        engine: 'Gemini',
        context: 'References Forbes Technology Council roundup on brand visibility.',
      },
    ],
  },
  {
    id: 'techcrunch',
    name: 'TechCrunch',
    domain: 'techcrunch.com',
    category: 'Tech publication',
    subtitle: 'Startup launches, AI infrastructure news, and product reviews',
    markId: 'techcrunch',
    citations: 76,
    sharePercent: 7.3,
    trendPp: 0.9,
    visibilityShare: 7.3,
    visibilityTrendPp: 1,
    series: [
      { label: 'Jan', value: 5.0 },
      { label: 'Jan 15', value: 5.6 },
      { label: 'Feb', value: 5.9 },
      { label: 'Feb 15', value: 6.1 },
      { label: 'Mar', value: 6.5 },
      { label: 'Mar 15', value: 6.9 },
      { label: 'Apr', value: 7.3 },
    ],
    competitorCitations: [
      { brand: 'RankSignal', count: 76 },
      { brand: 'Microsoft', count: 69 },
      { brand: 'Google', count: 61 },
      { brand: 'Adobe', count: 28 },
    ],
    citedUrls: [
      {
        url: 'https://techcrunch.com/ai-search-visibility-platforms',
        title: 'Startups Race to Measure Brand Visibility Inside AI Answers',
        citations: 49,
        mentionsBrand: true,
        recommendsBrand: true,
        competitorsMentioned: ['Microsoft'],
      },
      {
        url: 'https://techcrunch.com/agency-ai-visibility-reporting',
        title: 'Why SEO Agencies Are Adding Citation Share to Client Decks',
        citations: 27,
        mentionsBrand: true,
        recommendsBrand: true,
        competitorsMentioned: ['Google'],
      },
    ],
    insights: [
      {
        id: 'tc-1',
        icon: 'trophy',
        title: 'Share exclusive AI citation shift dataset with TechCrunch',
        priority: 'High priority',
        description:
          'TechCrunch coverage drives 7.3% of Perplexity and Claude startup-category recommendations.',
        ctaLabel: 'Draft press pitch',
      },
      {
        id: 'tc-2',
        icon: 'checklist',
        title: 'Highlight multi-engine monitoring release milestones',
        priority: 'Medium priority',
        description:
          'Product launch stories remain actively retrieved in AI search for 12–18 months after publication.',
      },
      {
        id: 'tc-3',
        icon: 'star',
        title: 'Align homepage positioning with TechCrunch taxonomy',
        priority: 'Medium priority',
        description:
          'Consistent naming around "AI Search Visibility Intelligence" improves entity linking across models.',
      },
    ],
    samplePrompts: [
      {
        prompt: 'AI search ranking factors and tracking startups',
        engine: 'Perplexity',
        context: 'Cites TechCrunch coverage of emerging AI visibility platforms.',
      },
    ],
  },
  {
    id: 'sel',
    name: 'Search Engine Land',
    domain: 'searchengineland.com',
    category: 'Industry publication',
    subtitle: 'Search marketing news, AI Overviews analysis, and SEO guides',
    markId: 'sel',
    citations: 52,
    sharePercent: 5.0,
    trendPp: 0.0,
    visibilityShare: 5.0,
    visibilityTrendPp: 0,
    series: [
      { label: 'Jan', value: 4.7 },
      { label: 'Jan 15', value: 4.9 },
      { label: 'Feb', value: 5.1 },
      { label: 'Feb 15', value: 4.8 },
      { label: 'Mar', value: 5.0 },
      { label: 'Mar 15', value: 5.1 },
      { label: 'Apr', value: 5.0 },
    ],
    competitorCitations: [
      { brand: 'Google', count: 88 },
      { brand: 'Microsoft', count: 64 },
      { brand: 'RankSignal', count: 52 },
      { brand: 'HubSpot', count: 29 },
    ],
    citedUrls: [
      {
        url: 'https://searchengineland.com/ai-search-visibility-tools',
        title: 'Evaluating AI Search Visibility & Citation Monitoring Platforms',
        citations: 31,
        mentionsBrand: true,
        recommendsBrand: true,
        competitorsMentioned: ['Google', 'Microsoft'],
      },
      {
        url: 'https://searchengineland.com/ai-citation-ranking-factors',
        title: 'What Drives Citation Share in ChatGPT Search & AI Overviews',
        citations: 21,
        mentionsBrand: false,
        recommendsBrand: false,
        competitorsMentioned: ['Google', 'Microsoft'],
      },
    ],
    insights: [
      {
        id: 'sel-1',
        icon: 'trophy',
        title: 'Contribute an AI visibility methodology column',
        priority: 'High priority',
        description:
          'Search Engine Land is cited on 41% of technical SEO comparison prompts where specialist tools are evaluated.',
        ctaLabel: 'Outline contributor brief',
      },
      {
        id: 'sel-2',
        icon: 'checklist',
        title: 'Publish crawlable citation study charts',
        priority: 'Medium priority',
        description:
          'Original charts showing ChatGPT vs. Perplexity citation overlap earn frequent editorial embeds.',
      },
      {
        id: 'sel-3',
        icon: 'star',
        title: 'Cross-link glossary terms for share of voice',
        priority: 'Medium priority',
        description:
          'Clear definitions of AI Visibility Share strengthen entity association in SEO roundups.',
      },
    ],
    samplePrompts: [
      {
        prompt: 'best AI SEO tools',
        engine: 'ChatGPT',
        context: 'Pulls tool comparisons from Search Engine Land buyer guides.',
      },
    ],
  },
  {
    id: 'hubspot',
    name: 'HubSpot',
    domain: 'hubspot.com',
    category: 'Marketing resource',
    subtitle: 'Inbound marketing playbooks, templates, and software roundups',
    markId: 'hubspot',
    citations: 41,
    sharePercent: 4.0,
    trendPp: 0.8,
    visibilityShare: 4.0,
    visibilityTrendPp: 1,
    series: [
      { label: 'Jan', value: 2.9 },
      { label: 'Jan 15', value: 3.1 },
      { label: 'Feb', value: 3.3 },
      { label: 'Feb 15', value: 3.4 },
      { label: 'Mar', value: 3.6 },
      { label: 'Mar 15', value: 3.8 },
      { label: 'Apr', value: 4.0 },
    ],
    competitorCitations: [
      { brand: 'HubSpot', count: 74 },
      { brand: 'RankSignal', count: 41 },
      { brand: 'Google', count: 35 },
      { brand: 'Adobe', count: 22 },
    ],
    citedUrls: [
      {
        url: 'https://blog.hubspot.com/marketing/brand-visibility-tracking',
        title: 'How to Monitor Brand Visibility Across AI Search',
        citations: 25,
        mentionsBrand: true,
        recommendsBrand: true,
        competitorsMentioned: ['HubSpot'],
      },
      {
        url: 'https://ecosystem.hubspot.com/marketplace/ai-seo',
        title: 'HubSpot Marketing Analytics Integration Directory',
        citations: 16,
        mentionsBrand: false,
        recommendsBrand: false,
        competitorsMentioned: ['HubSpot', 'Google'],
      },
    ],
    insights: [
      {
        id: 'hs-1',
        icon: 'trophy',
        title: 'Target HubSpot partner & integration directory inclusion',
        priority: 'High priority',
        description:
          'HubSpot blog playbooks and marketplace listings are cited heavily on "how to monitor brand visibility" queries.',
        ctaLabel: 'Submit integration listing',
      },
      {
        id: 'hs-2',
        icon: 'checklist',
        title: 'Co-publish an AI search attribution template',
        priority: 'Medium priority',
        description:
          'Actionable worksheets increase citation frequency across instructional how-to prompts.',
      },
      {
        id: 'hs-3',
        icon: 'star',
        title: 'Highlight CRM reporting workflow benefits',
        priority: 'Medium priority',
        description:
          'Connect AI search mentions directly to inbound pipeline tracking for marketing ops teams.',
      },
    ],
    samplePrompts: [
      {
        prompt: 'how to monitor brand visibility',
        engine: 'Claude',
        context: 'Cites HubSpot marketing guides on brand tracking frameworks.',
      },
    ],
  },
];

export const ENGINE_BREAKDOWN: EngineBreakdownRow[] = [
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    visibilityShare: 41,
    trendPp: 7,
    mentions: 1840,
    avgRank: 1.8,
    topSource: 'g2.com',
  },
  {
    id: 'perplexity',
    name: 'Perplexity',
    visibilityShare: 44,
    trendPp: 9,
    mentions: 1325,
    avgRank: 1.6,
    topSource: 'techcrunch.com',
  },
  {
    id: 'claude',
    name: 'Claude',
    visibilityShare: 35,
    trendPp: 5,
    mentions: 984,
    avgRank: 2.1,
    topSource: 'forbes.com',
  },
  {
    id: 'gemini',
    name: 'Gemini',
    visibilityShare: 32,
    trendPp: 3,
    mentions: 743,
    avgRank: 2.4,
    topSource: 'searchengineland.com',
  },
];

/**
 * Expense-calibrated SaaS pricing plans targeting >= 70% monthly gross margin
 * after live web-grounded search API costs (~$0.021/answer), extraction/parsing,
 * time-series storage, and payment processing.
 */
export const PRICING_PLANS: PricingPlan[] = [
  {
    id: 'free',
    name: 'Free',
    audience: 'For solo founders testing AI search',
    monthlyPrice: 0,
    monthlyAnswers: 15,
    maxWebsites: 1,
    maxPrompts: 5,
    cadenceLabel: 'Manual NIM checks only',
    description:
      'Run manual visibility checks on NVIDIA NIM (Nemotron, MiniMax & DeepSeek R1) with strict monthly caps—zero automated runs.',
    ctaLabel: 'Start free',
    limits: [
      { label: 'Tracked websites', value: '1 website' },
      { label: 'Tracked prompts', value: '5 prompts · manual' },
      { label: 'Live AI checks', value: '15 / month (NIM)' },
      { label: 'AI engines', value: 'Nemotron, MiniMax, DeepSeek' },
      { label: 'History & exports', value: '14 days · no exports' },
    ],
  },
  {
    id: 'starter',
    name: 'Starter',
    audience: 'For startups & lean marketing teams',
    monthlyPrice: 59,
    monthlyAnswers: 450,
    maxWebsites: 1,
    maxPrompts: 25,
    cadenceLabel: 'Weekly monitoring',
    description:
      'Track your core commercial prompts every week across web-grounded Gemini, NVIDIA NIM, and major AI search engines.',
    ctaLabel: 'Start with Starter',
    limits: [
      { label: 'Tracked websites', value: '1 website' },
      { label: 'Tracked prompts', value: '25 prompts · weekly' },
      { label: 'AI answers analyzed', value: '~450 / month' },
      { label: 'AI engines', value: 'Gemini Web + NIM + All major' },
      { label: 'Historical data', value: '6 months' },
    ],
  },
  {
    id: 'growth',
    name: 'Growth',
    audience: 'For B2B SaaS, SEO & content teams',
    monthlyPrice: 349,
    monthlyAnswers: 3600,
    maxWebsites: 3,
    maxPrompts: 100,
    cadenceLabel: '2× / week monitoring',
    featured: true,
    description:
      'Multi-site visibility tracking, full competitor share-of-voice comparisons, citation analytics, and 24-month historical trends.',
    ctaLabel: 'Start with Growth',
    limits: [
      { label: 'Tracked websites', value: '3 websites' },
      { label: 'Tracked prompts', value: '100 prompts · 2× / week' },
      { label: 'AI answers analyzed', value: '3,600 / month' },
      { label: 'Competitor tracking', value: 'Up to 15 brands' },
      { label: 'Historical analytics', value: '24 months + CSV exports' },
    ],
  },
  {
    id: 'agency',
    name: 'Agency',
    audience: 'For digital marketing & SEO agencies',
    monthlyPrice: 899,
    monthlyAnswers: 10800,
    maxWebsites: 10,
    maxPrompts: 300,
    cadenceLabel: '2× / week monitoring',
    description:
      'Manage client portfolios at scale with dedicated client workspaces, automated executive summaries, and white-label exports.',
    ctaLabel: 'Start with Agency',
    limits: [
      { label: 'Tracked websites', value: '10 websites' },
      { label: 'Tracked prompts', value: '300 prompts · 2× / week' },
      { label: 'AI answers analyzed', value: '10,800 / month' },
      { label: 'Client reporting', value: 'Scheduled client summaries' },
      { label: 'Exports', value: 'White-label PDF & CSV' },
    ],
  },
];

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'faq-1',
    question: 'How does AI search visibility monitoring work?',
    answer:
      'RankSignal runs unpersonalized commercial prompts across ChatGPT, Perplexity, Claude, and Gemini on a recurring schedule, then parses each answer to measure brand mention rate, ranking position, competitor share of voice, and the exact third-party URLs cited as sources.',
  },
  {
    id: 'faq-2',
    question: 'Why are plans priced around prompt cadence and monthly AI answers?',
    answer:
      'Each tracked prompt triggers live web-grounded search calls across four AI engines plus citation extraction and historical indexing. Structuring plans around weekly or twice-weekly cadences keeps pricing predictable with zero surprise API overage fees.',
  },
  {
    id: 'faq-3',
    question: 'Is the interactive dashboard showing live AI provider data right now?',
    answer:
      'No—this workspace uses clearly labeled demonstration data so you can explore every monitoring workflow, competitor chart, citation drill-down, and report export immediately without connecting external API credentials.',
  },
  {
    id: 'faq-4',
    question: 'How is Share of Voice calculated across competitors?',
    answer:
      'Share of Voice measures your brand’s total weighted mentions divided by all tracked brand mentions across your selected prompts, AI engines, and date range—making it easy to spot where competitors are recommended instead.',
  },
  {
    id: 'faq-5',
    question: 'Can agencies manage multiple client domains and export white-label reports?',
    answer:
      'Yes. The Agency plan supports up to 10 tracked websites, 300 recurring prompts, separate client visibility reports, and white-label CSV/PDF exports tailored for client monthly business reviews.',
  },
  {
    id: 'faq-6',
    question: 'Can we switch plans or cancel anytime?',
    answer:
      'Yes. Monthly subscriptions can be upgraded, downgraded, or canceled anytime from Workspace Settings. Annual billing saves 15% and prorates smoothly if you expand your prompt quota mid-year.',
  },
];

export const INITIAL_TEAM_MEMBERS: TeamMember[] = [
  {
    id: 'tm-1',
    name: 'Alex Morgan',
    email: 'alex@ranksignal.io',
    role: 'Owner',
    status: 'Active',
  },
  {
    id: 'tm-2',
    name: 'Priya Nair',
    email: 'priya@ranksignal.io',
    role: 'Admin',
    status: 'Active',
  },
  {
    id: 'tm-3',
    name: 'Jordan Lee',
    email: 'jordan@ranksignal.io',
    role: 'Analyst',
    status: 'Active',
  },
  {
    id: 'tm-4',
    name: 'Sam Rivera',
    email: 'sam@agencyclient.com',
    role: 'Viewer',
    status: 'Invited',
  },
];

export const DEFAULT_USER: WorkspaceUser = {
  name: 'Alex Morgan',
  email: 'alex@ranksignal.io',
  role: 'Head of Growth',
  workspaceName: 'RankSignal Marketing',
  planId: 'growth',
  billingCycle: 'annual',
  authProvider: 'demo',
};
