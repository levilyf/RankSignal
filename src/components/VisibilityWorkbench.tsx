import { FormEvent, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpRight, Search } from 'lucide-react';
import {
  BrandWorkspaceData,
  ENGINE_OPTIONS,
  EngineId,
  PRESET_BRANDS,
  TIMEFRAME_OPTIONS,
  TimeframeId,
} from '../data/rankSignalData';
import {
  computeWorkspaceSummary,
  createCustomBrandWorkspace,
  isValidDomain,
  sliceSeriesByTimeframe,
  sortAndFilterCompetitors,
  SortDirection,
  SortField,
} from '../utils/analytics';
import { VisibilityTrendChart } from './VisibilityTrendChart';

type WorkbenchTab = 'visibility' | 'competitors' | 'citations';

interface VisibilityWorkbenchProps {
  onRequestAudit: (domain: string, contextNote?: string) => void;
}

export function VisibilityWorkbench({ onRequestAudit }: VisibilityWorkbenchProps) {
  const [activeBrand, setActiveBrand] = useState<BrandWorkspaceData>(PRESET_BRANDS[0]);
  const [engine, setEngine] = useState<EngineId>('all');
  const [timeframe, setTimeframe] = useState<TimeframeId>('6m');
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('visibility');

  // Custom domain audit state
  const [domainInput, setDomainInput] = useState('');
  const [domainError, setDomainError] = useState('');

  // Competitor table state
  const [competitorSearch, setCompetitorSearch] = useState('');
  const [sortField, setSortField] = useState<SortField>('mentionShare');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');

  // Citation inspector selection
  const [selectedCitationId, setSelectedCitationId] = useState<string>(
    PRESET_BRANDS[0].citations[0].id
  );

  const summary = useMemo(
    () => computeWorkspaceSummary(activeBrand, engine, timeframe),
    [activeBrand, engine, timeframe]
  );

  const slicedSeries = useMemo(() => {
    const raw = activeBrand.seriesByEngine[engine] ?? activeBrand.seriesByEngine.all;
    return sliceSeriesByTimeframe(raw, timeframe);
  }, [activeBrand, engine, timeframe]);

  const sortedCompetitors = useMemo(() => {
    const rows = activeBrand.competitorsByEngine[engine] ?? activeBrand.competitorsByEngine.all;
    return sortAndFilterCompetitors(rows, competitorSearch, sortField, sortDirection);
  }, [activeBrand, engine, competitorSearch, sortField, sortDirection]);

  const filteredCitations = useMemo(() => {
    if (engine === 'all') return activeBrand.citations;
    return activeBrand.citations.filter((c) => c.enginesCiting.includes(engine));
  }, [activeBrand, engine]);

  const activeCitation =
    filteredCitations.find((c) => c.id === selectedCitationId) ??
    filteredCitations[0] ??
    activeBrand.citations[0];

  const handleSelectPreset = (brand: BrandWorkspaceData) => {
    setActiveBrand(brand);
    setSelectedCitationId(brand.citations[0]?.id ?? '');
    setDomainError('');
    setDomainInput('');
    setCompetitorSearch('');
  };

  const handleCustomDomainSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = domainInput.trim();
    if (!trimmed) {
      setDomainError('Enter a domain name to preview visibility (e.g., stripe.com).');
      return;
    }
    if (!isValidDomain(trimmed)) {
      setDomainError('Enter a valid domain format such as stripe.com or datadog.com.');
      return;
    }
    const workspace = createCustomBrandWorkspace(trimmed);
    setActiveBrand(workspace);
    setSelectedCitationId(workspace.citations[0]?.id ?? '');
    setDomainError('');
    setCompetitorSearch('');
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortField(field);
      setSortDirection('desc');
    }
  };

  return (
    <div
      id="platform"
      className="scroll-mt-20 bg-white border border-slate-200 rounded-xl overflow-hidden shadow-[0_1px_3px_rgba(11,18,32,0.04)]"
    >
      {/* Top Workbench Bar: Brand selector + Custom Domain Instant Audit */}
      <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
            Workspace Sample
          </span>
          <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            {PRESET_BRANDS.map((brand) => {
              const isActive = activeBrand.id === brand.id;
              return (
                <button
                  key={brand.id}
                  type="button"
                  onClick={() => handleSelectPreset(brand)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-white text-[#0B1220] shadow-xs'
                      : 'text-slate-600 hover:text-[#0B1220]'
                  }`}
                >
                  {brand.name}
                </button>
              );
            })}
          </div>
          {activeBrand.id.startsWith('custom-') && (
            <span className="text-xs font-mono text-[#1D4ED8]">
              Active audit: {activeBrand.domain}
            </span>
          )}
        </div>

        {/* Custom domain instant audit form */}
        <form
          onSubmit={handleCustomDomainSubmit}
          noValidate
          className="flex flex-col sm:flex-row sm:items-center gap-2"
        >
          <label htmlFor="audit-domain-input" className="sr-only">
            Preview any company domain
          </label>
          <div className="relative">
            <input
              id="audit-domain-input"
              type="text"
              value={domainInput}
              onChange={(e) => {
                setDomainInput(e.target.value);
                if (domainError) setDomainError('');
              }}
              placeholder="Preview any domain (e.g. stripe.com)"
              aria-invalid={Boolean(domainError)}
              aria-describedby={domainError ? 'audit-domain-error' : undefined}
              className="w-full sm:w-64 px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-[#0B1220] placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
            />
          </div>
          <button
            type="submit"
            className="px-3.5 py-1.5 text-xs font-semibold text-[#0B1220] bg-white border border-slate-300 hover:border-slate-400 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Run Snapshot
          </button>
        </form>
      </div>

      {domainError && (
        <div
          id="audit-domain-error"
          role="alert"
          className="px-5 py-2.5 text-xs text-[#DC2626] bg-red-50/70 border-b border-red-200/80"
        >
          {domainError}
        </div>
      )}

      {/* Workspace Identity & Engine/Timeframe Controls */}
      <div className="px-5 py-4 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
            <h2 className="text-base sm:text-lg font-semibold text-[#0B1220]">
              {activeBrand.name}
            </h2>
            <span className="text-xs font-mono text-slate-500">{activeBrand.domain}</span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span className="text-xs text-slate-500">{activeBrand.category}</span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span className="text-xs text-slate-500">{activeBrand.lastUpdated}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* AI Engine Filter */}
          <div
            role="group"
            aria-label="Filter by AI search engine"
            className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg"
          >
            {ENGINE_OPTIONS.map((opt) => {
              const active = engine === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setEngine(opt.id)}
                  aria-pressed={active}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white text-[#0B1220] shadow-xs'
                      : 'text-slate-600 hover:text-[#0B1220]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Timeframe Filter */}
          <div
            role="group"
            aria-label="Filter by timeframe"
            className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
          >
            {TIMEFRAME_OPTIONS.map((tf) => {
              const active = timeframe === tf.id;
              return (
                <button
                  key={tf.id}
                  type="button"
                  onClick={() => setTimeframe(tf.id)}
                  aria-pressed={active}
                  className={`px-2.5 py-1 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white text-[#0B1220] shadow-xs'
                      : 'text-slate-600 hover:text-[#0B1220]'
                  }`}
                >
                  {tf.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 4-Column Hairline KPI Summary Row (No nested card boxes) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-slate-200 border-b border-slate-200">
        <div className="px-5 py-4">
          <div className="text-xs text-slate-500 mb-1">AI Mention Rate</div>
          <div className="flex items-baseline gap-2.5">
            <span
              data-testid="kpi-mention-rate"
              className="text-2xl font-mono font-semibold tabular-nums text-[#0B1220]"
            >
              {summary.mentionRate.toFixed(1)}%
            </span>
            <span
              className={`text-xs font-mono tabular-nums font-medium ${
                summary.mentionDelta >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
              }`}
            >
              {summary.mentionDelta >= 0 ? '+' : ''}
              {summary.mentionDelta.toFixed(1)} pts
            </span>
          </div>
        </div>

        <div className="px-5 py-4">
          <div className="text-xs text-slate-500 mb-1">Primary Recommendation</div>
          <div className="flex items-baseline gap-2.5">
            <span
              data-testid="kpi-first-position"
              className="text-2xl font-mono font-semibold tabular-nums text-[#0B1220]"
            >
              {summary.firstPositionRate.toFixed(1)}%
            </span>
            <span className="text-xs text-slate-500">Rank #1 share</span>
          </div>
        </div>

        <div className="px-5 py-4">
          <div className="text-xs text-slate-500 mb-1">Avg. Answer Position</div>
          <div className="flex items-baseline gap-2.5">
            <span className="text-2xl font-mono font-semibold tabular-nums text-[#0B1220]">
              #{summary.avgPosition.toFixed(1)}
            </span>
            <span className="text-xs text-slate-500">Across {summary.trackedPrompts.toLocaleString()} prompts</span>
          </div>
        </div>

        <div className="px-5 py-4">
          <div className="text-xs text-slate-500 mb-1">Cited Source Domains</div>
          <div className="flex items-baseline gap-2.5">
            <span className="text-2xl font-mono font-semibold tabular-nums text-[#0B1220]">
              {summary.citedDomainsCount}
            </span>
            <span className="text-xs text-slate-500">Verified sources</span>
          </div>
        </div>
      </div>

      {/* Workbench View Tabs */}
      <div className="px-5 border-b border-slate-200 flex items-center justify-between gap-4 overflow-x-auto">
        <div role="tablist" aria-label="Intelligence views" className="flex items-center gap-6">
          {[
            { id: 'visibility' as const, label: 'Historical Visibility' },
            { id: 'competitors' as const, label: 'Competitor Matrix' },
            { id: 'citations' as const, label: 'Citation Sources' },
          ].map((tab) => {
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={isSelected}
                onClick={() => setActiveTab(tab.id)}
                className={`py-3.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isSelected
                    ? 'border-[#1D4ED8] text-[#1D4ED8]'
                    : 'border-transparent text-slate-600 hover:text-[#0B1220]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() =>
            onRequestAudit(
              activeBrand.domain,
              `Full multi-engine visibility audit for ${activeBrand.domain}`
            )
          }
          className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:text-[#1E40AF] whitespace-nowrap shrink-0 cursor-pointer"
        >
          Export full report for {activeBrand.name}
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Tab Panel 1: Historical Visibility + Live Prompt Answer Excerpts */}
      {activeTab === 'visibility' && (
        <div role="tabpanel" className="p-5 sm:p-6">
          <VisibilityTrendChart
            brandName={activeBrand.name}
            topCompetitorName={summary.topCompetitorName}
            series={slicedSeries}
          />

          <div className="mt-6 pt-6 border-t border-slate-200">
            <div className="flex items-center justify-between gap-4 mb-3">
              <h3 className="text-sm font-semibold text-[#0B1220]">
                Recent Answer Snapshots
              </h3>
              <span className="text-xs text-slate-500">
                Daily verified prompt captures
              </span>
            </div>

            <div className="divide-y divide-slate-200">
              {activeBrand.promptSnapshots.map((snap) => (
                <div
                  key={snap.id}
                  className="py-3.5 flex flex-col md:flex-row md:items-start justify-between gap-3"
                >
                  <div className="max-w-2xl">
                    <div className="text-sm font-medium text-[#0B1220]">
                      “{snap.query}”
                    </div>
                    <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                      {snap.excerpt}
                    </p>
                  </div>

                  <div className="flex flex-wrap md:flex-col md:items-end gap-x-2 gap-y-1 text-xs shrink-0">
                    <div className="font-mono tabular-nums font-medium text-[#0B1220]">
                      {snap.brandRank === 1 ? (
                        <span className="text-[#16A34A]">Rank #1 Recommended</span>
                      ) : (
                        <span className="text-[#D97706]">
                          Rank #{snap.brandRank} (Displaced by {snap.topRecommended})
                        </span>
                      )}
                    </div>
                    <div className="text-slate-500 font-mono">
                      {snap.engine} · {snap.intent} · {snap.citedDomain}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab Panel 2: Competitor Displacement Matrix */}
      {activeTab === 'competitors' && (
        <div role="tabpanel" className="p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <p className="text-xs sm:text-sm text-slate-600">
              Compare how often AI search engines mention and recommend {activeBrand.name} versus category competitors.
            </p>
            <div className="relative w-full sm:w-64 shrink-0">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <label htmlFor="competitor-filter" className="sr-only">
                Filter competitors or prompts
              </label>
              <input
                id="competitor-filter"
                type="text"
                value={competitorSearch}
                onChange={(e) => setCompetitorSearch(e.target.value)}
                placeholder="Filter brand or prompt..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-[#0B1220] placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
              />
            </div>
          </div>

          {sortedCompetitors.length === 0 ? (
            <div className="py-10 text-center border border-slate-200 rounded-lg bg-slate-50/50">
              <p className="text-sm font-medium text-[#0B1220]">
                No competitors match “{competitorSearch}”
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Clear your search filter to view all tracked category benchmarks.
              </p>
              <button
                type="button"
                onClick={() => setCompetitorSearch('')}
                className="mt-4 px-3.5 py-1.5 text-xs font-semibold text-[#1D4ED8] border border-slate-300 bg-white hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                Reset Filter
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-2.5 pr-4 font-medium">Brand</th>
                    <th className="py-2.5 px-3 text-right font-medium">
                      <button
                        type="button"
                        onClick={() => handleSort('mentionShare')}
                        className="inline-flex items-center gap-1 hover:text-[#0B1220] cursor-pointer whitespace-nowrap"
                      >
                        Mention Share
                        {sortField === 'mentionShare' &&
                          (sortDirection === 'desc' ? (
                            <ArrowDown className="w-3 h-3" />
                          ) : (
                            <ArrowUp className="w-3 h-3" />
                          ))}
                      </button>
                    </th>
                    <th className="py-2.5 px-3 text-right font-medium">
                      <button
                        type="button"
                        onClick={() => handleSort('firstPositionRate')}
                        className="inline-flex items-center gap-1 hover:text-[#0B1220] cursor-pointer whitespace-nowrap"
                      >
                        #1 Position
                        {sortField === 'firstPositionRate' &&
                          (sortDirection === 'desc' ? (
                            <ArrowDown className="w-3 h-3" />
                          ) : (
                            <ArrowUp className="w-3 h-3" />
                          ))}
                      </button>
                    </th>
                    <th className="py-2.5 px-3 text-right font-medium">
                      <button
                        type="button"
                        onClick={() => handleSort('sentimentScore')}
                        className="inline-flex items-center gap-1 hover:text-[#0B1220] cursor-pointer whitespace-nowrap"
                      >
                        Sentiment
                        {sortField === 'sentimentScore' &&
                          (sortDirection === 'desc' ? (
                            <ArrowDown className="w-3 h-3" />
                          ) : (
                            <ArrowUp className="w-3 h-3" />
                          ))}
                      </button>
                    </th>
                    <th className="py-2.5 px-3 text-right font-medium">
                      <button
                        type="button"
                        onClick={() => handleSort('delta')}
                        className="inline-flex items-center gap-1 hover:text-[#0B1220] cursor-pointer whitespace-nowrap"
                      >
                        Period Delta
                        {sortField === 'delta' &&
                          (sortDirection === 'desc' ? (
                            <ArrowDown className="w-3 h-3" />
                          ) : (
                            <ArrowUp className="w-3 h-3" />
                          ))}
                      </button>
                    </th>
                    <th className="py-2.5 pl-4 font-medium hidden md:table-cell">
                      Top Winning Prompt
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {sortedCompetitors.map((row) => (
                    <tr
                      key={row.id}
                      className={`transition-colors ${
                        row.isSubject
                          ? 'bg-[#1D4ED8]/[0.04]'
                          : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-3 pr-4">
                        <div className="font-medium text-[#0B1220] whitespace-nowrap">
                          {row.brand}
                          {row.isSubject && (
                            <span className="ml-2 text-xs font-normal text-[#1D4ED8]">
                              Tracked Brand
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-mono text-slate-500">{row.domain}</div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-[#0B1220] whitespace-nowrap">
                        {row.mentionShare.toFixed(1)}%
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {row.firstPositionRate.toFixed(1)}%
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {row.sentimentScore}/100 · {row.sentimentLabel}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono tabular-nums font-medium whitespace-nowrap ${
                          row.delta >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                        }`}
                      >
                        {row.delta >= 0 ? '+' : ''}
                        {row.delta.toFixed(1)} pts
                      </td>
                      <td className="py-3 pl-4 text-xs text-slate-600 hidden md:table-cell max-w-xs truncate">
                        {row.topDisplacedPrompt}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab Panel 3: Citation Sources & Actionable Insight Panel */}
      {activeTab === 'citations' && (
        <div role="tabpanel" className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          {/* Left: Cited Sources List */}
          <div className="lg:col-span-7 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h3 className="text-sm font-semibold text-[#0B1220]">
                Most Cited Source Domains
              </h3>
              {engine !== 'all' ? (
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span>
                    Showing {filteredCitations.length} of {activeBrand.citations.length} for{' '}
                    <span className="capitalize font-medium text-[#0B1220]">{engine}</span>
                  </span>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => setEngine('all')}
                    className="font-medium text-[#1D4ED8] hover:underline cursor-pointer"
                  >
                    Show all
                  </button>
                </div>
              ) : (
                <span className="text-xs text-slate-500">
                  Select a source to inspect action brief
                </span>
              )}
            </div>

            <div className="divide-y divide-slate-200">
              {filteredCitations.map((citation) => {
                const isSelected = activeCitation?.id === citation.id;
                return (
                  <button
                    key={citation.id}
                    type="button"
                    onClick={() => setSelectedCitationId(citation.id)}
                    aria-pressed={isSelected}
                    className={`w-full text-left py-3.5 px-3 -mx-3 rounded-lg transition-colors flex items-center justify-between gap-4 cursor-pointer ${
                      isSelected ? 'bg-slate-100/90' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-mono font-medium text-[#0B1220] truncate">
                        {citation.domain}
                        <span className="text-slate-400 font-normal">{citation.pagePath}</span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                        <span>{citation.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{citation.mentionsSupported} cited answers</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            citation.brandIncluded
                              ? 'text-[#16A34A] font-medium'
                              : 'text-[#DC2626] font-medium'
                          }
                        >
                          {citation.brandIncluded
                            ? `${activeBrand.name} cited`
                            : `${activeBrand.name} missing (Gap)`}
                        </span>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-sm font-mono tabular-nums font-semibold text-[#0B1220]">
                        {citation.citationShare.toFixed(1)}%
                      </div>
                      <div className="text-[11px] text-slate-500">citation share</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Actionable Insight Inspector */}
          <div className="lg:col-span-5 p-5 sm:p-6 bg-slate-50/50 flex flex-col justify-between">
            {activeCitation && (
              <div>
                <div className="text-xs text-slate-500 mb-2">
                  Actionable Brief · {activeCitation.category} Source
                </div>
                <h4 className="text-base font-semibold text-[#0B1220] leading-snug">
                  {activeCitation.actionTitle}
                </h4>

                <div className="mt-3 text-xs font-mono text-slate-600 break-all">
                  {activeCitation.domain}
                  {activeCitation.pagePath}
                </div>

                <p className="mt-4 text-sm text-slate-600 leading-relaxed">
                  {activeCitation.actionSummary}
                </p>

                <dl className="mt-5 pt-5 border-t border-slate-200 grid grid-cols-2 gap-4 text-xs">
                  <div>
                    <dt className="text-slate-500">Projected Impact</dt>
                    <dd className="mt-1 font-mono font-semibold text-[#16A34A]">
                      {activeCitation.estimatedLift}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Engines Citing Source</dt>
                    <dd className="mt-1 font-mono text-[#0B1220] capitalize">
                      {activeCitation.enginesCiting.join(', ')}
                    </dd>
                  </div>
                </dl>
              </div>
            )}

            <div className="mt-6 pt-5 border-t border-slate-200">
              <button
                type="button"
                onClick={() =>
                  onRequestAudit(
                    activeBrand.domain,
                    activeCitation
                      ? `Citation action brief for ${activeCitation.domain}${activeCitation.pagePath}`
                      : undefined
                  )
                }
                className="w-full px-4 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors cursor-pointer"
              >
                Request Full Citation Audit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
