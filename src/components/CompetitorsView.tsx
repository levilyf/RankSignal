import { FormEvent, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Calendar,
  ChevronDown,
  Layers,
  Link2,
  MessageSquare,
  Plus,
  X,
} from 'lucide-react';
import {
  ANSWER_TYPE_OPTIONS,
  AnswerTypeFilter,
  AppSection,
  CompetitorRow,
  DisplacedPrompt,
  MAIN_VISIBILITY_SERIES,
  TIME_RANGE_OPTIONS,
  TOPIC_OPTIONS,
  TimeRange,
  TopicFilter,
} from '../data/rankSignalModel';
import {
  computeShareOfVoice,
  getCompetitorViewData,
} from '../utils/rankSignalLogic';
import { BrandIcon, SparkleAccentIcon } from './BrandMarks';
import { DemoDataBanner, MultiSeriesTrendChart } from './UiStates';
import { VisibilityShareCard } from './VisibilityShareCard';

interface CompetitorsViewProps {
  brandName: string;
  extraCompetitors: CompetitorRow[];
  onAddCompetitor: (name: string) => void;
  onNavigate: (section: AppSection, sourceId?: string) => void;
}

const SOV_COLORS = ['#FF5A0A', '#134385', '#3B6CB7', '#6B8FC9', '#A6BCDC', '#D3B79C'];

export function CompetitorsView({
  brandName,
  extraCompetitors,
  onAddCompetitor,
  onNavigate,
}: CompetitorsViewProps) {
  const [timeRange, setTimeRange] = useState<TimeRange>('30d');
  const [topic, setTopic] = useState<TopicFilter>('all');
  const [answerType, setAnswerType] = useState<AnswerTypeFilter>('all');
  const [selectedBrandId, setSelectedBrandId] = useState<string>('ranksignal');
  const [activeComparison, setActiveComparison] = useState<DisplacedPrompt | null>(null);
  const [newCompName, setNewCompName] = useState('');

  const viewData = useMemo(
    () =>
      getCompetitorViewData(
        brandName,
        timeRange,
        topic,
        answerType,
        extraCompetitors
      ),
    [brandName, timeRange, topic, answerType, extraCompetitors]
  );

  const sovRows = useMemo(() => computeShareOfVoice(viewData.rows), [viewData.rows]);

  const movementLabels = MAIN_VISIBILITY_SERIES[timeRange].map((p) => p.label);
  const movementSeries = useMemo(() => {
    const palette = ['#FF5A0A', '#134385', '#475569', '#94A3B8'];
    return viewData.rows.slice(0, 4).map((row, idx) => {
      const shift = row.visibilityShare - (row.monthlySeries[row.monthlySeries.length - 1] ?? row.visibilityShare);
      return {
        id: row.id,
        label: row.name,
        color: palette[idx] ?? '#64748B',
        strokeWidth: row.isSubject ? 2.8 : 2,
        values: row.monthlySeries.map((v, i) =>
          Math.max(
            3,
            Math.round(v + shift * ((i + 1) / Math.max(row.monthlySeries.length, 1)))
          )
        ),
      };
    });
  }, [viewData.rows]);

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    if (newCompName.trim().length < 2) return;
    onAddCompetitor(newCompName.trim());
    setNewCompName('');
  };

  return (
    <div className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 pt-7 pb-16 space-y-6">
      <DemoDataBanner compact />

      {/* Top Header + Visibility Share Card matching Mockup 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7">
          <h1 className="font-display text-3xl sm:text-[40px] font-extrabold tracking-[-0.03em] leading-tight text-[#0D1520]">
            Competitor comparison
          </h1>
          <p className="mt-2 text-sm sm:text-base text-[#4B5563]">
            See how your brand stacks up in AI search, share of voice, movement over time, and where competitors win.
          </p>

          {/* 3 Clean Filter Dropdowns matching Mockup 1 */}
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <div className="relative inline-flex items-center">
              <Calendar
                className="w-4 h-4 text-[#4B5563] absolute left-3.5 pointer-events-none"
                aria-hidden="true"
              />
              <label htmlFor="comp-time-filter" className="sr-only">
                Timeframe
              </label>
              <select
                id="comp-time-filter"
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
              <Layers
                className="w-4 h-4 text-[#4B5563] absolute left-3.5 pointer-events-none"
                aria-hidden="true"
              />
              <label htmlFor="comp-topic-filter" className="sr-only">
                Topic filter
              </label>
              <select
                id="comp-topic-filter"
                value={topic}
                onChange={(e) => setTopic(e.target.value as TopicFilter)}
                className="appearance-none bg-[#FFFDFB] border border-[#E7DED4] hover:border-[#D6C9BB] rounded-xl pl-9 pr-9 py-2 text-sm font-medium text-[#0D1520] cursor-pointer focus:outline-none focus:border-[#FF5A0A]"
              >
                {TOPIC_OPTIONS.map((opt) => (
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
              <MessageSquare
                className="w-4 h-4 text-[#4B5563] absolute left-3.5 pointer-events-none"
                aria-hidden="true"
              />
              <label htmlFor="comp-answer-filter" className="sr-only">
                Answer type filter
              </label>
              <select
                id="comp-answer-filter"
                value={answerType}
                onChange={(e) => setAnswerType(e.target.value as AnswerTypeFilter)}
                className="appearance-none bg-[#FFFDFB] border border-[#E7DED4] hover:border-[#D6C9BB] rounded-xl pl-9 pr-9 py-2 text-sm font-medium text-[#0D1520] cursor-pointer focus:outline-none focus:border-[#FF5A0A]"
              >
                {ANSWER_TYPE_OPTIONS.map((opt) => (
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
          </div>
        </div>

        <div className="lg:col-span-5">
          <VisibilityShareCard
            sharePercent={viewData.subjectShare}
            trendPp={viewData.subjectTrendPp}
            series={viewData.series}
          />
        </div>
      </div>

      {/* Main 2-Column Content matching Mockup 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Card: Brands in AI search */}
        <section className="lg:col-span-7 bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl shadow-[0_1px_2px_rgba(24,18,12,0.03)] overflow-hidden">
          <div className="px-6 pt-6 pb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-xl font-bold text-[#0D1520]">
              Brands in AI search
            </h2>

            <form onSubmit={handleAdd} className="flex items-center gap-1.5">
              <input
                type="text"
                value={newCompName}
                onChange={(e) => setNewCompName(e.target.value)}
                placeholder="Add competitor..."
                className="w-36 px-3 py-1.5 text-xs bg-white border border-[#E5DBD0] rounded-lg focus:outline-none focus:border-[#FF5A0A]"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#0D1520] bg-[#F5ECE3] hover:bg-[#ECE0D3] rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </form>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#F0E8DE] text-xs font-medium text-[#5A6270]">
                  <th className="py-3 pl-6 pr-3 font-medium">Brand</th>
                  <th className="py-3 px-3 font-medium">Visibility Share</th>
                  <th className="py-3 px-3 text-right font-medium">Mentions</th>
                  <th className="py-3 pl-3 pr-6 text-right font-medium">
                    Trend ({timeRange})
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3ECE4]">
                {viewData.rows.map((row) => {
                  const isHighlighted = row.isSubject || selectedBrandId === row.id;
                  const barWidth = Math.max(
                    8,
                    Math.min(100, Math.round((row.visibilityShare / 65) * 100))
                  );
                  return (
                    <tr
                      key={row.id}
                      onClick={() => setSelectedBrandId(row.id)}
                      className={`transition-colors cursor-pointer ${
                        row.isSubject
                          ? 'bg-[#FDF2E9]'
                          : isHighlighted
                          ? 'bg-[#FAF5EF]'
                          : 'hover:bg-[#FAF6F0]'
                      }`}
                    >
                      <td className="py-4 pl-6 pr-3 relative">
                        {row.isSubject && (
                          <span
                            aria-hidden="true"
                            className="absolute left-0 top-1 bottom-1 w-[3px] rounded-r bg-[#FF5A0A]"
                          />
                        )}
                        <div className="flex items-center gap-3">
                          <BrandIcon markId={row.markId} className="w-5 h-5 shrink-0" />
                          <span
                            className={`text-sm whitespace-nowrap ${
                              row.isSubject
                                ? 'font-bold text-[#0D1520]'
                                : 'font-medium text-[#1F2937]'
                            }`}
                          >
                            {row.name}
                          </span>
                        </div>
                      </td>

                      <td className="py-4 px-3">
                        <div className="flex items-center gap-3">
                          <span className="w-10 text-sm font-bold text-[#0D1520] tabular-nums shrink-0">
                            {row.visibilityShare}%
                          </span>
                          <div className="w-28 sm:w-36 h-3 rounded-full bg-[#F2EAE1] overflow-hidden shrink-0">
                            <div
                              className={`h-full w-full rounded-full rs-bar-scale ${
                                row.isSubject ? 'bg-[#FF5A0A]' : 'bg-[#134385]'
                              }`}
                              style={{ transform: `scaleX(${barWidth / 100})` }}
                            />
                          </div>
                        </div>
                      </td>

                      <td className="py-4 px-3 text-right font-mono text-sm text-[#1F2937] tabular-nums whitespace-nowrap">
                        {row.mentions.toLocaleString()}
                      </td>

                      <td className="py-4 pl-3 pr-6 text-right text-sm tabular-nums whitespace-nowrap">
                        <span
                          className={`inline-flex items-center justify-end gap-0.5 font-semibold ${
                            row.trendPp >= 0 ? 'text-[#FF5A0A]' : 'text-[#5A6270]'
                          }`}
                        >
                          {row.trendPp >= 0 ? (
                            <ArrowUp className="w-3.5 h-3.5 stroke-[2.5]" />
                          ) : (
                            <ArrowDown className="w-3.5 h-3.5 stroke-[2.5]" />
                          )}
                          {row.trendPp >= 0 ? `+${row.trendPp}` : row.trendPp} pp
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right Card: Recommended instead */}
        <section className="lg:col-span-5 bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-6 shadow-[0_1px_2px_rgba(24,18,12,0.03)]">
          <div className="flex items-center gap-2">
            <SparkleAccentIcon className="w-5 h-5 shrink-0" />
            <h2 className="font-display text-xl font-bold text-[#0D1520]">
              Recommended instead
            </h2>
          </div>
          <p className="mt-1.5 text-sm text-[#4B5563]">
            Prompts where a competitor is more visible than {brandName}.
          </p>

          <div className="mt-5 space-y-3.5">
            {viewData.displacedPrompts.map((item) => (
              <div
                key={item.id}
                className="bg-[#FFFDFB] border border-[#EFE7DE] rounded-xl p-4 flex items-center justify-between gap-3 hover:border-[#E2D5C7] hover:-translate-y-0.5 hover:shadow-[0_4px_12px_rgba(24,18,12,0.04)] transition-all duration-150"
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#0D1520] leading-snug">
                    “{item.prompt}”
                  </div>
                  <div className="mt-2 flex items-center gap-2 text-xs text-[#4B5563]">
                    <BrandIcon markId={item.winnerMark} className="w-4 h-4 shrink-0" />
                    <span className="truncate">
                      <strong className="font-semibold text-[#0D1520]">
                        {item.winnerName} wins:
                      </strong>{' '}
                      <span className="tabular-nums">
                        {item.winnerShare}% vs. {item.subjectShare}%
                      </span>
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveComparison(item)}
                  className="group inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#0D1520] bg-[#FFFDFB] border border-[#E5DBD0] hover:bg-[#FAF4ED] active:scale-[0.97] rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Compare</span>
                  <ArrowUpRight
                    className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    aria-hidden="true"
                  />
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Share of Voice + Competitor Movement Over Time + Commonly Cited Sources */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Competitor Movement Over Time Chart */}
        <section className="lg:col-span-7 bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-6">
          <h2 className="font-display text-lg font-bold text-[#0D1520]">
            Competitor movement over time
          </h2>
          <p className="mt-1 text-xs text-[#5A6270] mb-4">
            Hover across the timeline to compare brand visibility shifts ({timeRange}).
          </p>
          <MultiSeriesTrendChart
            labels={movementLabels}
            series={movementSeries}
            ariaLabel="Competitor visibility movement over time"
          />
        </section>

        {/* Share of Voice Chart + Commonly Cited Sources */}
        <section className="lg:col-span-5 bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-6 space-y-6">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0D1520]">
              Share of voice distribution
            </h2>
            <p className="mt-1 text-xs text-[#5A6270]">
              Proportion of total tracked brand mentions across AI answers.
            </p>

            {/* Stacked Share-of-Voice bar */}
            <div className="mt-4 h-3.5 w-full rounded-full overflow-hidden flex bg-[#F2EAE1]">
              {sovRows.map((item, idx) => (
                <div
                  key={item.id}
                  style={{
                    width: `${item.sovPercent}%`,
                    backgroundColor: SOV_COLORS[idx % SOV_COLORS.length],
                  }}
                  title={`${item.name}: ${item.sovPercent}%`}
                  className="h-full transition-all duration-300"
                />
              ))}
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
              {sovRows.slice(0, 6).map((item, idx) => (
                <div key={item.id} className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 truncate text-[#374151]">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: SOV_COLORS[idx % SOV_COLORS.length] }}
                    />
                    <span className="truncate">{item.name}</span>
                  </span>
                  <span className="font-mono font-semibold text-[#0D1520] tabular-nums">
                    {item.sovPercent}%
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-5 border-t border-[#F0E8DE]">
            <h3 className="font-display text-sm font-bold text-[#0D1520]">
              Commonly cited sources by competitor
            </h3>
            <div className="mt-3 space-y-2.5">
              {viewData.rows.slice(0, 4).map((row) => (
                <div
                  key={`src-${row.id}`}
                  className="flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <span className="font-semibold text-[#0D1520]">{row.name}</span>
                  <div className="flex flex-wrap gap-1.5">
                    {row.topCitedDomains.map((dom) => (
                      <button
                        key={dom}
                        type="button"
                        onClick={() =>
                          onNavigate(
                            'citations',
                            dom.includes('g2')
                              ? 'g2'
                              : dom.includes('forbes')
                              ? 'forbes'
                              : dom.includes('techcrunch')
                              ? 'techcrunch'
                              : dom.includes('hubspot')
                              ? 'hubspot'
                              : 'sel'
                          )
                        }
                        className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#F5EFE8] hover:bg-[#EDE4DA] text-[#374151] rounded-md transition-colors cursor-pointer"
                      >
                        <Link2 className="w-3 h-3 text-[#6B7280]" />
                        {dom}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Prompt Comparison Detail Modal */}
      {activeComparison && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="compare-modal-title"
          className="rs-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0D1520]/50 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveComparison(null);
          }}
        >
          <div className="rs-modal-panel w-full max-w-lg bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EFE7DE] flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <SparkleAccentIcon className="w-4 h-4" />
                <h3
                  id="compare-modal-title"
                  className="font-display text-base font-bold text-[#0D1520]"
                >
                  Prompt comparison
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveComparison(null)}
                aria-label="Close comparison dialog"
                className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#5A6270] hover:bg-[#F5ECE3] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div>
                <div className="text-xs text-[#5A6270] mb-1 capitalize">
                  Monitored prompt · {activeComparison.engine}
                </div>
                <div className="font-display text-lg font-bold text-[#0D1520]">
                  “{activeComparison.prompt}”
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-[#FDF2E9] border border-[#F8DEC7]">
                  <div className="text-xs text-[#5A6270]">{brandName} share</div>
                  <div className="mt-1 font-display text-2xl font-extrabold text-[#FF5A0A] tabular-nums">
                    {activeComparison.subjectShare}%
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F3F6FA] border border-[#E2E8F0]">
                  <div className="text-xs text-[#5A6270]">{activeComparison.winnerName} share</div>
                  <div className="mt-1 font-display text-2xl font-extrabold text-[#134385] tabular-nums">
                    {activeComparison.winnerShare}%
                  </div>
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-[#0D1520] mb-1.5">
                  AI answer excerpt (Demo)
                </div>
                <p className="text-sm text-[#4B5563] bg-[#F8F5F1] border border-[#EDE6DD] rounded-xl p-3.5 leading-relaxed">
                  {activeComparison.winnerExcerpt}
                </p>
              </div>

              <div>
                <div className="text-xs font-semibold text-[#0D1520] mb-1">
                  Recommended action
                </div>
                <p className="text-sm text-[#4B5563] leading-relaxed">
                  {activeComparison.recommendedFix}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EFE7DE]">
                <button
                  type="button"
                  onClick={() => {
                    const targetDomain = activeComparison.citedDomains[0];
                    setActiveComparison(null);
                    onNavigate(
                      'citations',
                      targetDomain?.includes('g2')
                        ? 'g2'
                        : targetDomain?.includes('forbes')
                        ? 'forbes'
                        : targetDomain?.includes('techcrunch')
                        ? 'techcrunch'
                        : targetDomain?.includes('hubspot')
                        ? 'hubspot'
                        : 'sel'
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#FF5A0A] hover:bg-[#E84E04] rounded-xl transition-colors cursor-pointer"
                >
                  <span>Inspect cited sources</span>
                  <ArrowUpRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveComparison(null)}
                  className="px-4 py-2 text-sm font-medium text-[#5A6270] hover:text-[#0D1520] cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
