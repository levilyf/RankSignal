import { useState } from 'react';
import { EDITORIAL_BANNER_IMAGE } from '../data/rankSignalData';

interface CapabilitiesSectionProps {
  onOpenDemo: (plan?: string) => void;
}

const CAPABILITIES = [
  {
    index: '01.',
    title: 'Multi-Engine Prompt Monitoring',
    spanClass: 'lg:col-span-7',
    description:
      'Track commercial, comparison, and category-defining buyer prompts every day across ChatGPT, Perplexity, Claude, and Gemini. Group prompts by product line, funnel stage, and geography to spot visibility shifts before pipeline drops.',
    metrics: [
      { label: 'Capture Cadence', value: 'Daily deterministic runs' },
      { label: 'Regional Coverage', value: '42 locales & languages' },
      { label: 'Answer Storage', value: 'Full verbatim snapshots' },
    ],
  },
  {
    index: '02.',
    title: 'Competitor Displacement Intelligence',
    spanClass: 'lg:col-span-5',
    description:
      'See exactly which competitors appear when your brand is omitted, how models frame pricing or capability trade-offs, and which rivals are gaining primary recommendation share week over week.',
    metrics: [
      { label: 'Benchmark Depth', value: 'Up to 20 rivals per workspace' },
      { label: 'Position Tracking', value: 'Rank #1 vs. shortlist mentions' },
    ],
  },
  {
    index: '03.',
    title: 'Source & Citation Attribution',
    spanClass: 'lg:col-span-5',
    description:
      'Trace every AI recommendation back to the exact URLs models retrieve—spanning your own documentation, analyst directories, software review sites, and technical forums.',
    metrics: [
      { label: 'Source Taxonomy', value: 'Owned · Editorial · Review · Community' },
      { label: 'Gap Detection', value: 'Unlisted third-party directories' },
    ],
  },
  {
    index: '04.',
    title: 'Actionable Visibility Briefs',
    spanClass: 'lg:col-span-7',
    description:
      'Turn raw citation telemetry into concrete workstreams for SEO, product marketing, and PR teams. Every brief identifies the exact missing proof points, target third-party publications, and documentation updates needed to improve rank.',
    metrics: [
      { label: 'Prioritization', value: 'Ranked by prompt volume & lift' },
      { label: 'Workflow Export', value: 'CSV, Slack alerts & API webhooks' },
      { label: 'Attribution Loop', value: 'Track post-publish rank gains' },
    ],
  },
];

export function CapabilitiesSection({ onOpenDemo }: CapabilitiesSectionProps) {
  const [bannerError, setBannerError] = useState(false);

  return (
    <section id="capabilities" className="scroll-mt-20 py-20 sm:py-24 border-t border-slate-200/80">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-12">
          <p className="text-sm font-medium text-[#1D4ED8] mb-2">Platform Capabilities</p>
          <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight text-[#0B1220]">
            Built to measure and influence how AI search evaluates your market
          </h2>
          <p className="mt-4 text-base text-slate-600 leading-relaxed">
            Traditional rank trackers stop at ten blue links. RankSignal measures synthesized answers, citation authority, and competitive positioning inside every major AI search engine.
          </p>
        </div>

        {/* Asymmetric 12-column Bento Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {CAPABILITIES.map((cap) => (
            <article
              key={cap.index}
              className={`${cap.spanClass} bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col justify-between`}
            >
              <div>
                <h3 className="text-lg sm:text-xl font-semibold text-[#0B1220] tracking-tight">
                  <span className="font-mono text-sm font-medium text-slate-400 mr-2.5">
                    {cap.index}{' '}
                  </span>
                  {cap.title}
                </h3>
                <p className="mt-3 text-sm sm:text-[15px] text-slate-600 leading-relaxed max-w-[65ch]">
                  {cap.description}
                </p>
              </div>

              <dl
                className={`mt-7 pt-5 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 ${
                  cap.metrics.length >= 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-2'
                } gap-4`}
              >
                {cap.metrics.map((metric) => (
                  <div key={metric.label}>
                    <dt className="text-xs text-slate-500">{metric.label}</dt>
                    <dd className="mt-1 text-xs font-medium text-[#0B1220] font-mono">
                      {metric.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </article>
          ))}
        </div>

        {/* Architectural Methodology Split with Generated Photography */}
        <div className="mt-10 bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-6 p-6 sm:p-10 flex flex-col justify-between">
            <div>
              <p className="text-sm font-medium text-[#1D4ED8] mb-2">
                Measurement Methodology
              </p>
              <h3 className="text-xl sm:text-2xl font-semibold text-[#0B1220] tracking-tight">
                Repeatable prompt sampling instead of one-off manual checks
              </h3>
              <p className="mt-3 text-sm sm:text-[15px] text-slate-600 leading-relaxed">
                AI answers vary across runs. RankSignal executes clean, unpersonalized multi-sample queries across every tracked prompt so your historical trend lines separate true authority gains from model randomness.
              </p>

              <dl className="mt-6 pt-6 border-t border-slate-200 space-y-3.5 text-sm">
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-slate-500">Unpersonalized browser contexts</dt>
                  <dd className="font-mono text-xs font-medium text-[#0B1220] text-right">
                    Zero history bias
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-slate-500">Citation URL verification</dt>
                  <dd className="font-mono text-xs font-medium text-[#0B1220] text-right">
                    HTTP & canonical check
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-slate-500">Warehouse & BI exports</dt>
                  <dd className="font-mono text-xs font-medium text-[#0B1220] text-right">
                    Snowflake · BigQuery · API
                  </dd>
                </div>
              </dl>
            </div>

            <div className="mt-8">
              <button
                type="button"
                onClick={() => onOpenDemo('Enterprise')}
                className="px-5 py-2.5 text-sm font-semibold text-[#0B1220] bg-slate-100 hover:bg-slate-200/80 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                Review Methodology With Our Team
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 min-h-[260px] lg:min-h-0 bg-slate-100 relative">
            {!bannerError ? (
              <img
                src={EDITORIAL_BANNER_IMAGE}
                alt="Architectural frosted-glass workspace representing RankSignal analytical precision"
                referrerPolicy="no-referrer"
                onError={() => setBannerError(true)}
                className="w-full h-full object-cover block"
              />
            ) : (
              <div className="w-full h-full min-h-[260px] bg-gradient-to-br from-slate-100 via-slate-200 to-slate-100 flex items-center justify-center p-8">
                <div className="text-center">
                  <div className="font-display text-lg font-semibold text-slate-700">
                    RankSignal Data Architecture
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Multi-sample deterministic prompt execution
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
