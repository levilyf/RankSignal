import { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  Calendar,
  ChevronDown,
  Clock,
  Link2,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import {
  AppSection,
  CompetitorRow,
  ENGINE_BREAKDOWN,
  MAIN_VISIBILITY_SERIES,
  RECENT_ACTIVITY,
  TIME_RANGE_OPTIONS,
  TimeRange,
  TrackedWebsite,
} from '../data/rankSignalModel';
import {
  computeShareOfVoice,
  getCitedSourcesViewData,
  getCompetitorViewData,
  getRangeMultiplier,
} from '../utils/rankSignalLogic';
import { LiveMonitoringRunRecord } from '../lib/workspaceRepository';
import { BrandIcon, SparkleAccentIcon } from './BrandMarks';
import { CardSkeleton, DemoDataBanner } from './UiStates';
import { VisibilityShareCard } from './VisibilityShareCard';

interface OverviewViewProps {
  website: TrackedWebsite;
  extraCompetitors: CompetitorRow[];
  promptCount: number;
  liveRuns?: LiveMonitoringRunRecord[];
  onNavigate: (section: AppSection) => void;
}

export function OverviewView({
  website,
  extraCompetitors,
  promptCount,
  liveRuns = [],
  onNavigate,
}: OverviewViewProps) {
  const [timeRange, setTimeRange] = useState<TimeRange>('30d');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const mult = getRangeMultiplier(timeRange);

  const competitorData = useMemo(
    () => getCompetitorViewData(website.brandName, timeRange, 'all', 'all', extraCompetitors),
    [website.brandName, timeRange, extraCompetitors]
  );

  const sovList = useMemo(() => computeShareOfVoice(competitorData.rows), [competitorData.rows]);
  const subjectSov = sovList.find((item) => item.isSubject)?.sovPercent ?? website.shareOfVoice;
  const topRival = competitorData.rows.find((row) => !row.isSubject);

  const citedSources = useMemo(
    () => getCitedSourcesViewData(timeRange, 'citations', 'desc'),
    [timeRange]
  );
  const totalCitations = citedSources.reduce((sum, src) => sum + src.citations, 0);

  const visibilityScore = Math.min(
    96,
    Math.max(
      42,
      Math.round(website.visibilityScore + (timeRange === '7d' ? -2 : timeRange === '90d' ? 3 : timeRange === '6m' ? 5 : 0))
    )
  );

  const handleRangeChange = (next: TimeRange) => {
    setTimeRange(next);
    setIsRefreshing(true);
    window.setTimeout(() => setIsRefreshing(false), 180);
  };

  return (
    <div className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 pt-7 pb-12 space-y-6">
      <DemoDataBanner />

      {/* Header + Date Range Filter */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-[-0.03em] text-[#0D1520]">
            {website.brandName} Overview
          </h1>
          <p className="mt-1 text-sm text-[#4B5563]">
            AI visibility score, share of voice, competitor rankings, and recent demo checks for{' '}
            <span className="font-medium text-[#0D1520]">{website.domain}</span>.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <div className="relative inline-flex items-center">
            <Calendar
              className="w-4 h-4 text-[#4B5563] absolute left-3 pointer-events-none"
              aria-hidden="true"
            />
            <label htmlFor="overview-range-filter" className="sr-only">
              Date range
            </label>
            <select
              id="overview-range-filter"
              value={timeRange}
              onChange={(e) => handleRangeChange(e.target.value as TimeRange)}
              className="appearance-none bg-[#FFFDFB] border border-[#E7DED4] hover:border-[#D6C9BB] rounded-xl pl-9 pr-8 py-2 text-xs sm:text-sm font-medium text-[#0D1520] cursor-pointer focus:outline-none focus:border-[#FF5A0A]"
            >
              {TIME_RANGE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
            <ChevronDown
              className="w-4 h-4 text-[#5A6270] absolute right-2.5 pointer-events-none"
              aria-hidden="true"
            />
          </div>

          <button
            type="button"
            onClick={() => handleRangeChange(timeRange)}
            aria-label="Refresh demo snapshot"
            className="w-9 h-9 inline-flex items-center justify-center rounded-xl bg-[#FFFDFB] border border-[#E7DED4] text-[#4B5563] hover:text-[#0D1520] hover:border-[#D6C9BB] cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* 4 Core KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-5">
          <div className="text-xs font-medium text-[#5A6270]">Overall AI Visibility Score</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span
              data-testid="overview-visibility-score"
              className="font-display text-3xl font-extrabold text-[#0D1520] tabular-nums"
            >
              {visibilityScore}
            </span>
            <span className="text-xs font-semibold text-[#6B7280]">/ 100</span>
          </div>
          <div className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#FF5A0A]">
            <ArrowUp className="w-3 h-3 stroke-[2.5]" />
            <span>+5 pts vs. prior period</span>
          </div>
        </div>

        <div className="bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-5">
          <div className="text-xs font-medium text-[#5A6270]">Brand Mention Rate</div>
          <div className="mt-2 font-display text-3xl font-extrabold text-[#0D1520] tabular-nums">
            {competitorData.subjectShare}%
          </div>
          <div className="mt-2 text-xs text-[#5A6270] tabular-nums">
            Across {promptCount} tracked demo prompts
          </div>
        </div>

        <div className="bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-5">
          <div className="text-xs font-medium text-[#5A6270]">Share of Voice</div>
          <div className="mt-2 font-display text-3xl font-extrabold text-[#0D1520] tabular-nums">
            {subjectSov}%
          </div>
          <div className="mt-2 text-xs text-[#5A6270] truncate">
            Leading {topRival?.name ?? 'Google'} ({topRival?.visibilityShare ?? 27}% mention share)
          </div>
        </div>

        <div className="bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-5">
          <div className="text-xs font-medium text-[#5A6270]">Citation Count</div>
          <div className="mt-2 font-display text-3xl font-extrabold text-[#0D1520] tabular-nums">
            {totalCitations.toLocaleString()}
          </div>
          <div className="mt-2 text-xs text-[#5A6270] inline-flex items-center gap-1">
            <Link2 className="w-3 h-3 text-[#FF5A0A]" />
            <span>Top domain: {citedSources[0]?.domain ?? 'g2.com'}</span>
          </div>
        </div>
      </div>

      {/* Main Trend + Competitor Visibility Grid */}
      {isRefreshing ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7">
            <CardSkeleton rows={3} />
          </div>
          <div className="lg:col-span-5">
            <CardSkeleton rows={4} />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Visibility Trend over time + AI engine breakdown */}
          <div className="lg:col-span-7 space-y-6">
            <VisibilityShareCard
              sharePercent={competitorData.subjectShare}
              trendPp={competitorData.subjectTrendPp}
              series={MAIN_VISIBILITY_SERIES[timeRange]}
              showCalloutBadge
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5A6270]">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#0D1520]">
                  <TrendingUp className="w-3.5 h-3.5 text-[#FF5A0A]" />
                  <span>Hover any point on the curve to inspect historical visibility</span>
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('visibility')}
                  className="inline-flex items-center gap-1 font-semibold text-[#FF5A0A] hover:text-[#D94A08] cursor-pointer"
                >
                  <span>Inspect AI answers</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </VisibilityShareCard>

            {/* Engine visibility breakdown */}
            <section className="bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-6">
              <div className="flex items-center justify-between gap-3 mb-4">
                <h2 className="font-display text-lg font-bold text-[#0D1520]">
                  Visibility by AI engine
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('visibility')}
                  className="text-xs font-semibold text-[#FF5A0A] hover:text-[#D94A08] cursor-pointer"
                >
                  View monitoring →
                </button>
              </div>

              <div className="space-y-3.5">
                {ENGINE_BREAKDOWN.map((row) => (
                  <div
                    key={row.id}
                    className="grid grid-cols-12 items-center gap-3 text-sm"
                  >
                    <div className="col-span-3 font-semibold text-[#0D1520]">{row.name}</div>
                    <div className="col-span-6 flex items-center gap-2.5">
                      <span className="w-9 font-bold text-[#0D1520] tabular-nums">
                        {row.visibilityShare}%
                      </span>
                      <div className="flex-1 h-2.5 rounded-full bg-[#F2EAE1] overflow-hidden">
                        <div
                          className="h-full w-full rounded-full bg-[#FF5A0A] rs-bar-scale"
                          style={{ transform: `scaleX(${row.visibilityShare / 65})` }}
                        />
                      </div>
                    </div>
                    <div className="col-span-3 text-right font-mono text-xs text-[#5A6270] tabular-nums">
                      {Math.round(row.mentions * mult).toLocaleString()} mentions
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Right: Competitor Visibility + Recent Monitoring Activity */}
          <div className="lg:col-span-5 space-y-6">
            <section className="bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-6">
              <div className="flex items-center justify-between gap-3 mb-4">
                <h2 className="font-display text-lg font-bold text-[#0D1520]">
                  Competitor visibility
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('competitors')}
                  className="text-xs font-semibold text-[#FF5A0A] hover:text-[#D94A08] cursor-pointer"
                >
                  Full comparison →
                </button>
              </div>

              <div className="space-y-3">
                {competitorData.rows.slice(0, 5).map((row) => (
                  <div
                    key={row.id}
                    className={`flex items-center justify-between gap-3 p-2.5 rounded-xl ${
                      row.isSubject ? 'bg-[#FDF2E9]' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <BrandIcon markId={row.markId} className="w-4 h-4 shrink-0" />
                      <span
                        className={`text-sm truncate ${
                          row.isSubject ? 'font-bold text-[#0D1520]' : 'font-medium text-[#374151]'
                        }`}
                      >
                        {row.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <div className="w-20 h-2.5 rounded-full bg-[#F2EAE1] overflow-hidden">
                        <div
                          className={`h-full w-full rounded-full rs-bar-scale ${
                            row.isSubject ? 'bg-[#FF5A0A]' : 'bg-[#134385]'
                          }`}
                          style={{ transform: `scaleX(${Math.min(1, row.visibilityShare / 60)})` }}
                        />
                      </div>
                      <span className="w-9 text-right text-xs font-bold text-[#0D1520] tabular-nums">
                        {row.visibilityShare}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Recent monitoring activity */}
            <section className="bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-6">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2">
                  <SparkleAccentIcon className="w-4 h-4" />
                  <h2 className="font-display text-lg font-bold text-[#0D1520]">
                    Recent monitoring activity
                  </h2>
                </div>
                <span className="text-[11px] font-medium text-[#6B7280]">
                  {liveRuns.length > 0 ? `${liveRuns.length} live + demo` : 'Demo feed'}
                </span>
              </div>

              <div className="divide-y divide-[#F2EAE1]">
                {liveRuns.slice(0, 3).map((run) => (
                  <div key={run.id} className="py-3 first:pt-0">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#6B7280]">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800 capitalize">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        Live {run.engine}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" aria-hidden="true" />
                        {run.checkedAt}
                      </span>
                    </div>
                    <div className="mt-1 text-sm font-semibold text-[#0D1520] leading-snug">
                      {run.brandMentioned
                        ? `${run.brandName} ranked ${run.rankPosition ? `#${run.rankPosition}` : 'cited'} on “${run.prompt}”`
                        : `${run.brandName} not mentioned on “${run.prompt}”`}
                    </div>
                    <p className="mt-0.5 text-xs text-[#5A6270] leading-relaxed">
                      {run.citedUrls.length > 0
                        ? `Grounded with ${run.citedUrls.length} web citations (${run.citedUrls
                            .slice(0, 2)
                            .map((u) => u.domain)
                            .join(', ')}).`
                        : `Top rival surfaced: ${run.topCompetitor}.`}
                    </p>
                  </div>
                ))}
                {RECENT_ACTIVITY.map((ev) => (
                  <div key={ev.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#6B7280]">
                      <span className="font-semibold text-[#0D1520]">{ev.engine}</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" aria-hidden="true" />
                        {ev.timestamp}
                      </span>
                    </div>
                    <div className="mt-1 text-sm font-semibold text-[#0D1520] leading-snug">
                      {ev.title}
                    </div>
                    <p className="mt-0.5 text-xs text-[#5A6270] leading-relaxed">{ev.detail}</p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
