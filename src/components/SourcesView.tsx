import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  ExternalLink,
  FileText,
  Link2,
  Star,
  Trophy,
} from 'lucide-react';
import {
  CITED_SOURCES,
  TIME_RANGE_OPTIONS,
  TimeRange,
} from '../data/rankSignalModel';
import {
  CitationSortKey,
  SortDir,
  getCitedSourcesViewData,
} from '../utils/rankSignalLogic';
import { SourceMark } from './BrandMarks';
import { DemoDataBanner } from './UiStates';
import { VisibilityShareCard } from './VisibilityShareCard';

interface SourcesViewProps {
  brandName: string;
  selectedSourceId: string;
  onSelectSource: (sourceId: string) => void;
  onOpenAudit: (contextNote?: string) => void;
}

export function SourcesView({
  brandName,
  selectedSourceId,
  onSelectSource,
  onOpenAudit,
}: SourcesViewProps) {
  const [timeRange, setTimeRange] = useState<TimeRange>('30d');
  const [subTab, setSubTab] = useState<'citations' | 'urls' | 'insights'>('citations');
  const [sortKey, setSortKey] = useState<CitationSortKey>('citations');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [completedInsights, setCompletedInsights] = useState<Record<string, boolean>>({});

  const sources = useMemo(
    () => getCitedSourcesViewData(timeRange, sortKey, sortDir),
    [timeRange, sortKey, sortDir]
  );

  const activeSource =
    sources.find((s) => s.id === selectedSourceId) ??
    sources[0] ??
    CITED_SOURCES[0];

  const maxCompCitation = Math.max(
    ...activeSource.competitorCitations.map((c) => c.count),
    1
  );

  const handleSort = (key: CitationSortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  const toggleInsightDone = (insightId: string) => {
    setCompletedInsights((prev) => ({
      ...prev,
      [insightId]: !prev[insightId],
    }));
  };

  const renderInsightIcon = (type: 'trophy' | 'checklist' | 'star', done: boolean) => {
    if (done) {
      return (
        <div className="rs-pop-check w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
          <Check className="w-5 h-5 text-emerald-600" aria-hidden="true" />
        </div>
      );
    }
    if (type === 'trophy') {
      return (
        <div className="w-10 h-10 rounded-xl bg-[#FCEFE4] border border-[#F7DFCA] flex items-center justify-center shrink-0">
          <Trophy className="w-5 h-5 text-[#FF5A0A]" aria-hidden="true" />
        </div>
      );
    }
    if (type === 'checklist') {
      return (
        <div className="w-10 h-10 rounded-xl bg-[#EEF2F6] border border-[#DFE6EE] flex items-center justify-center shrink-0">
          <FileText className="w-5 h-5 text-[#2C4259]" aria-hidden="true" />
        </div>
      );
    }
    return (
      <div className="w-10 h-10 rounded-xl bg-[#EEF2F6] border border-[#DFE6EE] flex items-center justify-center shrink-0">
        <Star className="w-5 h-5 text-[#2C4259]" aria-hidden="true" />
      </div>
    );
  };

  return (
    <div className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 pt-7 pb-16 space-y-6">
      <DemoDataBanner compact />

      {/* Top Source Profile Header + Citation History Card matching Mockup 3 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6">
          <button
            type="button"
            onClick={() => {
              onSelectSource('g2');
              setSubTab('citations');
            }}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#374151] hover:text-[#0D1520] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>All cited sources</span>
          </button>

          <div key={activeSource.id} className="rs-view-enter mt-4 flex items-start gap-4">
            <SourceMark markId={activeSource.markId} size="lg" />
            <div>
              <h1
                data-testid="active-source-heading"
                className="font-display text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] text-[#0D1520] leading-tight"
              >
                {activeSource.name}
              </h1>
              <p className="mt-1 text-sm sm:text-base text-[#4B5563]">
                {activeSource.subtitle}
              </p>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <a
                  href={`https://${activeSource.domain}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-[#1F2937] bg-[#F5EFE8] hover:bg-[#EDE4DA] rounded-full transition-colors"
                >
                  <Link2 className="w-3 h-3 text-[#5A6270]" aria-hidden="true" />
                  <span>{activeSource.domain}</span>
                  <ExternalLink className="w-3 h-3 text-[#5A6270]" aria-hidden="true" />
                </a>
                <span className="inline-flex items-center px-3 py-1 text-xs font-medium text-[#374151] bg-[#F5EFE8] rounded-full">
                  {activeSource.category}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6">
          <VisibilityShareCard
            sharePercent={activeSource.visibilityShare}
            trendPp={activeSource.visibilityTrendPp}
            series={activeSource.series}
            showCalloutBadge
            tooltipText={`Citation history: share of AI answers citing ${activeSource.domain} across your tracked prompts.`}
          />
        </div>
      </div>

      {/* Sub-Tabs matching Mockup 3 + Cited URLs */}
      <div className="border-b border-[#EAE0D5]">
        <div role="tablist" aria-label="Citation analytics views" className="flex items-center gap-7">
          {[
            { id: 'citations' as const, label: 'Cited domains' },
            { id: 'urls' as const, label: `Brand URLs (${activeSource.citedUrls.length})` },
            { id: 'insights' as const, label: 'Sample prompts' },
          ].map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setSubTab(tab.id)}
                className={`pb-3 text-sm sm:text-base font-semibold border-b-[3px] -mb-px transition-colors cursor-pointer ${
                  active
                    ? 'border-[#FF5A0A] text-[#0D1520]'
                    : 'border-transparent text-[#5A6270] hover:text-[#0D1520]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main 2-Column Content matching Mockup 3 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Card: Cited sources table / Brand URLs / Sample Prompts */}
        <div className="lg:col-span-7 space-y-6">
          <section className="bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl shadow-[0_1px_2px_rgba(24,18,12,0.03)] overflow-hidden">
            <div className="p-6 pb-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-bold text-[#0D1520]">
                  {subTab === 'citations'
                    ? 'Most frequently cited websites'
                    : subTab === 'urls'
                    ? `Cited URLs on ${activeSource.domain}`
                    : `Prompts citing ${activeSource.name}`}
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-[#5A6270]">
                  {subTab === 'citations'
                    ? 'Where AI answers mention your brand, including citation frequency and trend.'
                    : subTab === 'urls'
                    ? `Specific pages on ${activeSource.domain} that mention or recommend ${brandName}.`
                    : `Representative AI search prompts retrieving ${activeSource.domain}.`}
                </p>
              </div>

              <div className="relative inline-flex items-center shrink-0">
                <label htmlFor="sources-time-filter" className="sr-only">
                  Citation timeframe
                </label>
                <select
                  id="sources-time-filter"
                  value={timeRange}
                  onChange={(e) => setTimeRange(e.target.value as TimeRange)}
                  className="appearance-none bg-[#FFFDFB] border border-[#E7DED4] hover:border-[#D6C9BB] rounded-xl pl-3.5 pr-8 py-1.5 text-xs sm:text-sm font-medium text-[#0D1520] cursor-pointer focus:outline-none focus:border-[#FF5A0A]"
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
            </div>

            {subTab === 'citations' ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#F0E8DE] text-xs font-medium text-[#5A6270]">
                      <th className="py-3 pl-6 pr-3 font-medium">Domain</th>
                      <th className="py-3 px-3 text-right font-medium">
                        <button
                          type="button"
                          onClick={() => handleSort('citations')}
                          className="inline-flex items-center gap-1 hover:text-[#0D1520] cursor-pointer whitespace-nowrap"
                        >
                          <span>Citations</span>
                          {sortKey === 'citations' &&
                            (sortDir === 'desc' ? (
                              <ArrowDown className="w-3 h-3" />
                            ) : (
                              <ArrowUp className="w-3 h-3" />
                            ))}
                        </button>
                      </th>
                      <th className="py-3 px-3 text-right font-medium">
                        <button
                          type="button"
                          onClick={() => handleSort('sharePercent')}
                          className="inline-flex items-center gap-1 hover:text-[#0D1520] cursor-pointer whitespace-nowrap"
                        >
                          <span>Share of citations</span>
                          {sortKey === 'sharePercent' &&
                            (sortDir === 'desc' ? (
                              <ArrowDown className="w-3 h-3" />
                            ) : (
                              <ArrowUp className="w-3 h-3" />
                            ))}
                        </button>
                      </th>
                      <th className="py-3 pl-3 pr-6 text-right font-medium">
                        <button
                          type="button"
                          onClick={() => handleSort('trendPp')}
                          className="inline-flex items-center gap-1 hover:text-[#0D1520] cursor-pointer whitespace-nowrap"
                        >
                          <span>Trend ({timeRange})</span>
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3ECE4]">
                    {sources.map((src) => {
                      const isSelected = src.id === activeSource.id;
                      return (
                        <tr
                          key={src.id}
                          onClick={() => onSelectSource(src.id)}
                          className={`transition-colors cursor-pointer ${
                            isSelected ? 'bg-[#FDF1E7]' : 'hover:bg-[#FAF6F0]'
                          }`}
                        >
                          <td className="py-3.5 pl-6 pr-3">
                            <div className="flex items-center gap-3">
                              <SourceMark markId={src.markId} size="sm" />
                              <button
                                type="button"
                                onClick={() => onSelectSource(src.id)}
                                className="text-sm font-semibold text-[#0D1520] hover:text-[#FF5A0A] transition-colors cursor-pointer whitespace-nowrap"
                              >
                                {src.domain}
                              </button>
                            </div>
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono text-sm font-semibold text-[#0D1520] tabular-nums">
                            {src.citations}
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono text-sm font-semibold text-[#0D1520] tabular-nums">
                            {src.sharePercent.toFixed(1)}%
                          </td>
                          <td className="py-3.5 pl-3 pr-6 text-right font-mono text-sm font-semibold tabular-nums whitespace-nowrap">
                            {src.trendPp > 0 ? (
                              <span className="inline-flex items-center justify-end gap-1 text-[#FF5A0A]">
                                <ArrowUp className="w-3.5 h-3.5 stroke-[2.5]" />
                                +{src.trendPp.toFixed(1)} pp
                              </span>
                            ) : src.trendPp < 0 ? (
                              <span className="inline-flex items-center justify-end gap-1 text-[#5A6270]">
                                <ArrowDown className="w-3.5 h-3.5 stroke-[2.5]" />
                                {src.trendPp.toFixed(1)} pp
                              </span>
                            ) : (
                              <span className="text-[#7A828F]">— 0.0 pp</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : subTab === 'urls' ? (
              <div className="px-6 pb-6 divide-y divide-[#F3ECE4]">
                {activeSource.citedUrls.map((u) => (
                  <div key={u.url} className="py-4 first:pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <a
                        href={u.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-sm font-bold text-[#0D1520] hover:text-[#FF5A0A]"
                      >
                        <span className="truncate">{u.title}</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      </a>
                      <div className="mt-0.5 text-xs text-[#6B7280] truncate">{u.url}</div>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {u.recommendsBrand ? (
                          <span className="text-[11px] font-semibold bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full">
                            Recommends {brandName}
                          </span>
                        ) : u.mentionsBrand ? (
                          <span className="text-[11px] font-semibold bg-[#FCEEE2] text-[#D94A08] px-2 py-0.5 rounded-full">
                            Mentions {brandName}
                          </span>
                        ) : (
                          <span className="text-[11px] font-medium bg-[#F2EAE1] text-[#5A6270] px-2 py-0.5 rounded-full">
                            Competitor-only
                          </span>
                        )}
                        {u.competitorsMentioned.map((c) => (
                          <span
                            key={c}
                            className="text-[11px] text-[#5A6270] bg-[#FAF5EF] border border-[#EDE4DA] px-2 py-0.5 rounded-full"
                          >
                            {c}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="font-mono text-sm font-bold text-[#0D1520] tabular-nums">
                        {u.citations}
                      </div>
                      <div className="text-[11px] text-[#6B7280]">citations</div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="px-6 pb-6 divide-y divide-[#F3ECE4]">
                {activeSource.samplePrompts.map((item) => (
                  <div key={item.prompt} className="py-4 first:pt-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="text-sm font-bold text-[#0D1520]">“{item.prompt}”</div>
                      <span className="text-xs font-medium text-[#5A6270] bg-[#F5EFE8] px-2.5 py-0.5 rounded-full">
                        {item.engine}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm text-[#4B5563]">{item.context}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Competitor Citation Comparison on Selected Source */}
          <section className="bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-6">
            <h2 className="font-display text-lg font-bold text-[#0D1520]">
              Competitor citation comparison on {activeSource.domain}
            </h2>
            <p className="mt-1 text-xs text-[#5A6270]">
              How frequently {activeSource.name} is cited alongside each brand in AI answers.
            </p>

            <div className="mt-4 space-y-3">
              {activeSource.competitorCitations.map((entry) => {
                const isBrand = entry.brand === 'RankSignal';
                const label = isBrand ? brandName : entry.brand;
                return (
                  <div key={entry.brand} className="flex items-center gap-3 text-sm">
                    <span
                      className={`w-28 truncate ${
                        isBrand ? 'font-bold text-[#0D1520]' : 'font-medium text-[#374151]'
                      }`}
                    >
                      {label}
                    </span>
                    <div className="flex-1 h-2.5 rounded-full bg-[#F2EAE1] overflow-hidden">
                      <div
                        className={`h-full w-full rounded-full rs-bar-scale ${
                          isBrand ? 'bg-[#FF5A0A]' : 'bg-[#134385]'
                        }`}
                        style={{
                          transform: `scaleX(${Math.max(0.08, entry.count / maxCompCitation)})`,
                        }}
                      />
                    </div>
                    <span className="w-16 text-right font-mono text-xs font-semibold text-[#0D1520] tabular-nums">
                      {entry.count} cites
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right Card: Actionable insights matching Mockup 3 */}
        <section
          key={`insights-${activeSource.id}`}
          className="rs-view-enter lg:col-span-5 bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-6 shadow-[0_1px_2px_rgba(24,18,12,0.03)]"
        >
          <h2 className="font-display text-xl font-bold text-[#0D1520]">
            Actionable insights
          </h2>
          <p className="mt-1 text-sm text-[#5A6270]">
            Specific ways to grow your visibility on {activeSource.name}.
          </p>

          <div className="mt-5 divide-y divide-[#F0E8DE]">
            {activeSource.insights.map((insight) => {
              const isDone = Boolean(completedInsights[insight.id]);
              return (
                <div key={insight.id} className="py-5 first:pt-2 last:pb-1">
                  <div className="flex items-start gap-3.5">
                    {renderInsightIcon(insight.icon, isDone)}

                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h3 className="text-sm font-bold text-[#0D1520] leading-snug">
                          {insight.title}
                        </h3>
                        <span
                          className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full whitespace-nowrap shrink-0 transition-colors duration-150 ${
                            isDone
                              ? 'bg-emerald-50 text-emerald-700'
                              : insight.priority === 'High priority'
                              ? 'bg-[#FCEEE2] text-[#D94A08]'
                              : 'bg-[#EDF2F7] text-[#334E68]'
                          }`}
                        >
                          {isDone ? 'Completed' : insight.priority}
                        </span>
                      </div>

                      <p className="mt-1.5 text-sm text-[#4B5563] leading-relaxed">
                        {insight.description}
                      </p>

                      <div className="mt-3.5 flex flex-wrap items-center gap-3">
                        {insight.ctaLabel && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenAudit(`${insight.ctaLabel} (${activeSource.domain})`)
                            }
                            className="group inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#FF5A0A] hover:bg-[#E84E04] active:scale-[0.98] rounded-xl transition-all duration-150 cursor-pointer"
                          >
                            <span>{insight.ctaLabel}</span>
                            <ArrowRight
                              className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5"
                              aria-hidden="true"
                            />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleInsightDone(insight.id)}
                          className="text-xs font-medium text-[#5A6270] hover:text-[#0D1520] underline underline-offset-4 decoration-[#D8CCC0] cursor-pointer"
                        >
                          {isDone ? 'Mark open' : 'Mark complete'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
