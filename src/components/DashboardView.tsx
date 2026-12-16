import { useState } from 'react';
import {
  ArrowUp,
  ArrowUpRight,
  Calendar,
  ChevronDown,
  Cpu,
} from 'lucide-react';
import {
  DISPLACED_PROMPTS,
  ENGINE_BREAKDOWN,
  ENGINE_OPTIONS,
  EngineFilter,
  MAIN_VISIBILITY_SERIES,
  PageTab,
  TIME_RANGE_OPTIONS,
  TimeRange,
} from '../data/rankSignalModel';
import { SparkleAccentIcon } from './BrandMarks';
import { VisibilityShareCard } from './VisibilityShareCard';

interface DashboardViewProps {
  brandName: string;
  brandDomain: string;
  onNavigate: (tab: PageTab, sourceId?: string) => void;
  onOpenAudit: () => void;
}

export function DashboardView({
  brandName,
  brandDomain,
  onNavigate,
  onOpenAudit,
}: DashboardViewProps) {
  const [timeRange, setTimeRange] = useState<TimeRange>('30d');
  const [engine, setEngine] = useState<EngineFilter>('all');

  const selectedEngineRow = ENGINE_BREAKDOWN.find((e) => e.id === engine);
  const currentShare = selectedEngineRow ? selectedEngineRow.visibilityShare : 38;
  const currentTrend = selectedEngineRow ? selectedEngineRow.trendPp : 6;
  const totalMentions = selectedEngineRow
    ? selectedEngineRow.mentions
    : ENGINE_BREAKDOWN.reduce((sum, item) => sum + item.mentions, 0);

  const visibleEngines =
    engine === 'all'
      ? ENGINE_BREAKDOWN
      : ENGINE_BREAKDOWN.filter((item) => item.id === engine);

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-20 sm:pt-10">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7">
          <div className="text-xs font-medium text-[#5A6270] mb-1">
            Workspace · {brandDomain}
          </div>
          <h1 className="font-display text-3xl sm:text-[42px] font-extrabold tracking-[-0.03em] leading-tight text-[#0D1520]">
            {brandName} visibility dashboard
          </h1>
          <p className="mt-2 text-base text-[#4B5563]">
            Monitor daily AI mention share, ranking position, and source citations across major answer engines.
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <div className="relative inline-flex items-center">
              <Calendar
                className="w-4 h-4 text-[#4B5563] absolute left-3.5 pointer-events-none"
                aria-hidden="true"
              />
              <label htmlFor="dash-time" className="sr-only">
                Timeframe
              </label>
              <select
                id="dash-time"
                value={timeRange}
                onChange={(e) => setTimeRange(e.target.value as TimeRange)}
                className="appearance-none bg-[#FFFDFB] border border-[#E7DED4] hover:border-[#D6C9BB] rounded-xl pl-9 pr-9 py-2 text-sm font-medium text-[#0D1520] cursor-pointer focus:outline-none focus:border-[#FF5A0A]"
              >
                {TIME_RANGE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="w-4 h-4 text-[#5A6270] absolute right-3 pointer-events-none"
                aria-hidden="true"
              />
            </div>

            <div className="relative inline-flex items-center">
              <Cpu
                className="w-4 h-4 text-[#4B5563] absolute left-3.5 pointer-events-none"
                aria-hidden="true"
              />
              <label htmlFor="dash-engine" className="sr-only">
                AI Engine
              </label>
              <select
                id="dash-engine"
                value={engine}
                onChange={(e) => setEngine(e.target.value as EngineFilter)}
                className="appearance-none bg-[#FFFDFB] border border-[#E7DED4] hover:border-[#D6C9BB] rounded-xl pl-9 pr-9 py-2 text-sm font-medium text-[#0D1520] cursor-pointer focus:outline-none focus:border-[#FF5A0A]"
              >
                {ENGINE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="w-4 h-4 text-[#5A6270] absolute right-3 pointer-events-none"
                aria-hidden="true"
              />
            </div>

            <button
              type="button"
              onClick={onOpenAudit}
              className="px-3.5 py-2 text-sm font-semibold text-[#D94A08] bg-[#FCEEE2] hover:bg-[#F9E2CF] rounded-xl transition-colors cursor-pointer"
            >
              Switch brand
            </button>
          </div>
        </div>

        <div className="lg:col-span-5">
          <VisibilityShareCard
            sharePercent={currentShare}
            trendPp={currentTrend}
            series={MAIN_VISIBILITY_SERIES[timeRange]}
            showCalloutBadge
          />
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="mt-7 grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-5">
          <div className="text-xs font-medium text-[#5A6270]">Total AI Mentions</div>
          <div className="mt-1.5 font-display text-3xl font-extrabold text-[#0D1520] tabular-nums">
            {totalMentions.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-[#FF5A0A] font-semibold">
            ↑ +18.4% vs. prior period
          </div>
        </div>

        <div className="bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-5">
          <div className="text-xs font-medium text-[#5A6270]">Average Answer Position</div>
          <div className="mt-1.5 font-display text-3xl font-extrabold text-[#0D1520] tabular-nums">
            #{selectedEngineRow ? selectedEngineRow.avgRank.toFixed(1) : '1.9'}
          </div>
          <div className="mt-1 text-xs text-[#5A6270]">
            Top-3 recommendation rate: 74%
          </div>
        </div>

        <div className="bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-5">
          <div className="text-xs font-medium text-[#5A6270]">Active Cited Domains</div>
          <div className="mt-1.5 font-display text-3xl font-extrabold text-[#0D1520] tabular-nums">
            391
          </div>
          <div className="mt-1 text-xs text-[#5A6270]">
            Top source: {selectedEngineRow ? selectedEngineRow.topSource : 'g2.com'}
          </div>
        </div>
      </div>

      {/* Engine Breakdown + Recent Answer Signals */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl overflow-hidden">
          <div className="p-6 pb-4 flex items-center justify-between gap-4">
            <h2 className="font-display text-xl font-bold text-[#0D1520]">
              Visibility by AI engine
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('competitors')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF5A0A] hover:text-[#D94A08] cursor-pointer"
            >
              <span>Compare competitors</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#F0E8DE] text-xs font-medium text-[#5A6270]">
                  <th className="py-3 pl-6 pr-3 font-medium">AI Engine</th>
                  <th className="py-3 px-3 font-medium">Visibility Share</th>
                  <th className="py-3 px-3 text-right font-medium">Mentions</th>
                  <th className="py-3 pl-3 pr-6 text-right font-medium">Trend</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3ECE4]">
                {visibleEngines.map((row) => (
                  <tr key={row.id} className="hover:bg-[#FAF6F0] transition-colors">
                    <td className="py-4 pl-6 pr-3 text-sm font-semibold text-[#0D1520]">
                      {row.name}
                    </td>
                    <td className="py-4 px-3">
                      <div className="flex items-center gap-3">
                        <span className="w-10 text-sm font-bold text-[#0D1520] tabular-nums">
                          {row.visibilityShare}%
                        </span>
                        <div className="w-28 h-2.5 rounded-full bg-[#F2EAE1] overflow-hidden">
                          <div
                            className="h-full w-full rounded-full bg-[#FF5A0A] rs-bar-scale"
                            style={{ transform: `scaleX(${Math.min(1, (row.visibilityShare * 1.8) / 100)})` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="py-4 px-3 text-right font-mono text-sm text-[#1F2937] tabular-nums">
                      {row.mentions.toLocaleString()}
                    </td>
                    <td className="py-4 pl-3 pr-6 text-right font-mono text-sm font-semibold text-[#FF5A0A] tabular-nums">
                      <span className="inline-flex items-center justify-end gap-0.5">
                        <ArrowUp className="w-3.5 h-3.5 stroke-[2.5]" />+{row.trendPp} pp
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-5 bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-6">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <SparkleAccentIcon className="w-5 h-5" />
              <h2 className="font-display text-xl font-bold text-[#0D1520]">
                Priority opportunities
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('sources', 'g2')}
              className="text-xs font-semibold text-[#FF5A0A] hover:text-[#D94A08] cursor-pointer"
            >
              All insights
            </button>
          </div>

          <div className="mt-4 divide-y divide-[#F3ECE4]">
            {DISPLACED_PROMPTS.slice(0, 3).map((item) => (
              <div key={item.id} className="py-3.5 first:pt-1 last:pb-0">
                <div className="text-sm font-bold text-[#0D1520]">“{item.prompt}”</div>
                <p className="mt-1 text-xs text-[#4B5563] leading-relaxed">
                  {item.winnerName} leads ({item.winnerShare}% vs. {item.subjectShare}%) via{' '}
                  <span className="font-mono text-[#0D1520]">{item.citedDomains[0]}</span>.
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
