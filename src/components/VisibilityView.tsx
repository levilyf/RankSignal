import { FormEvent, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Globe,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  ENGINE_BREAKDOWN,
  ENGINE_OPTIONS,
  EngineFilter,
  LIVE_ENGINE_OPTIONS,
  LiveAiEngineId,
  SimulatedAiAnswer,
  TrackedPromptItem,
  TrackedWebsite,
} from '../data/rankSignalModel';
import { isValidAuditDomain, normalizeAuditDomain } from '../utils/rankSignalLogic';
import {
  CardSkeleton,
  DemoDataBanner,
  EmptyStateCard,
  InlineErrorBanner,
} from './UiStates';

interface VisibilityViewProps {
  website: TrackedWebsite;
  prompts: TrackedPromptItem[];
  isFreePlan?: boolean;
  liveChecksUsed?: number;
  liveChecksLimit?: number;
  onOpenBilling?: () => void;
  onAddWebsite: (brandName: string, domain: string, industry: string) => void;
  onAddCompetitor: (name: string) => void;
  onOpenPrompts: () => void;
  onRunLiveCheck: (
    promptText: string,
    promptId?: string,
    engine?: LiveAiEngineId
  ) => Promise<{ promptText: string; answer: SimulatedAiAnswer }>;
}

export function VisibilityView({
  website,
  prompts,
  isFreePlan = false,
  liveChecksUsed = 0,
  liveChecksLimit = 10,
  onOpenBilling,
  onAddWebsite,
  onAddCompetitor,
  onOpenPrompts,
  onRunLiveCheck,
}: VisibilityViewProps) {
  const atLiveCheckCap = isFreePlan && liveChecksUsed >= liveChecksLimit;
  const [engineFilter, setEngineFilter] = useState<EngineFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAnswer, setSelectedAnswer] = useState<{
    promptText: string;
    answer: SimulatedAiAnswer;
  } | null>(null);

  const [showAddSite, setShowAddSite] = useState(false);
  const [siteBrand, setSiteBrand] = useState('');
  const [siteDomain, setSiteDomain] = useState('');
  const [siteIndustry, setSiteIndustry] = useState('B2B SaaS');
  const [siteError, setSiteError] = useState('');

  const [newCompetitor, setNewCompetitor] = useState('');
  const [compAddedMsg, setCompAddedMsg] = useState('');

  const [liveEngine, setLiveEngine] = useState<LiveAiEngineId>('nemotron');
  const [livePromptInput, setLivePromptInput] = useState('');
  const [isRunningLive, setIsRunningLive] = useState(false);
  const [runningRowId, setRunningRowId] = useState<string | null>(null);
  const [liveError, setLiveError] = useState('');
  const [liveSuccessMsg, setLiveSuccessMsg] = useState('');

  const flattenedAnswers = useMemo(() => {
    const items: { prompt: TrackedPromptItem; answer: SimulatedAiAnswer }[] = [];
    for (const p of prompts) {
      for (const ans of p.answers) {
        if (engineFilter !== 'all' && ans.engine !== engineFilter) continue;
        if (
          searchQuery.trim() &&
          !p.prompt.toLowerCase().includes(searchQuery.toLowerCase()) &&
          !ans.excerpt.toLowerCase().includes(searchQuery.toLowerCase())
        ) {
          continue;
        }
        items.push({ prompt: p, answer: ans });
      }
    }
    // Sort live grounded checks first
    items.sort((a, b) => Number(Boolean(b.answer.liveGrounded)) - Number(Boolean(a.answer.liveGrounded)));
    return items;
  }, [prompts, engineFilter, searchQuery]);

  const handleSiteSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeAuditDomain(siteDomain);
    if (siteBrand.trim().length < 2 || !isValidAuditDomain(cleaned)) {
      setSiteError('Enter a valid brand name and domain (e.g. acme.com).');
      return;
    }
    setSiteError('');
    onAddWebsite(siteBrand.trim(), cleaned, siteIndustry.trim() || 'B2B SaaS');
    setSiteBrand('');
    setSiteDomain('');
    setShowAddSite(false);
  };

  const handleCompetitorSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (newCompetitor.trim().length < 2) return;
    onAddCompetitor(newCompetitor.trim());
    setCompAddedMsg(`Added ${newCompetitor.trim()} to competitor tracking.`);
    setNewCompetitor('');
    window.setTimeout(() => setCompAddedMsg(''), 3000);
  };

  const effectiveLiveEngine: LiveAiEngineId =
    isFreePlan && liveEngine === 'gemini' ? 'nemotron' : liveEngine;

  const activeLiveEngineMeta =
    LIVE_ENGINE_OPTIONS.find((e) => e.id === effectiveLiveEngine) ?? LIVE_ENGINE_OPTIONS[1];

  const executeLiveCheck = async (promptText: string, promptId?: string) => {
    const trimmed = promptText.trim();
    if (trimmed.length < 6) {
      setLiveError('Enter a search prompt with at least 6 characters.');
      return;
    }
    setLiveError('');
    setLiveSuccessMsg('');
    setIsRunningLive(true);
    setRunningRowId(promptId ?? 'custom');
    try {
      const result = await onRunLiveCheck(trimmed, promptId, effectiveLiveEngine);
      setSelectedAnswer(result);
      setLivePromptInput('');
      setLiveSuccessMsg(
        `Live ${activeLiveEngineMeta.label} check completed (${result.answer.citedUrls.length} sources cited).`
      );
      window.setTimeout(() => setLiveSuccessMsg(''), 4500);
    } catch (err) {
      setLiveError(
        err instanceof Error
          ? err.message
          : 'Live AI search check failed. Please try again.'
      );
    } finally {
      setIsRunningLive(false);
      setRunningRowId(null);
    }
  };

  const handleHeaderLiveSync = () => {
    const targetPrompt = prompts.find((p) => p.status === 'Active') ?? prompts[0];
    const queryText =
      targetPrompt?.prompt ||
      `best ${website.industry || 'B2B SaaS'} tools compared to ${website.brandName}`;
    void executeLiveCheck(queryText, targetPrompt?.id);
  };

  return (
    <div className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 pt-7 pb-12 space-y-6">
      <DemoDataBanner note="Gemini Search Grounding checks run live via the RankSignal backend. ChatGPT, Perplexity, and Claude baseline rows remain demonstration records." />

      {liveError && (
        <InlineErrorBanner
          title="Live Gemini check could not complete"
          message={liveError}
          onRetry={handleHeaderLiveSync}
          onDismiss={() => setLiveError('')}
        />
      )}

      {liveSuccessMsg && (
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3.5 py-2 rounded-xl">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>{liveSuccessMsg}</span>
        </div>
      )}

      {/* Header + Quick Setup Actions */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-[-0.03em] text-[#0D1520]">
            AI Visibility Monitoring
          </h1>
          <p className="mt-1 text-sm text-[#4B5563]">
            Run live web-grounded Gemini checks and inspect brand mentions, rankings, and cited URLs
            for <strong className="text-[#0D1520]">{website.brandName}</strong>.
          </p>
        </div>

        <div className="flex flex-wrap xl:flex-nowrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowAddSite((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0D1520] bg-[#FFFDFB] border border-[#E5DBD0] hover:bg-[#FAF4ED] rounded-xl cursor-pointer whitespace-nowrap"
          >
            <Globe className="w-4 h-4 text-[#FF5A0A]" />
            <span>Add website</span>
          </button>

          <button
            type="button"
            disabled={isRunningLive}
            onClick={handleHeaderLiveSync}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0D1520] hover:bg-[#1E293B] disabled:opacity-60 rounded-xl cursor-pointer transition-colors whitespace-nowrap"
          >
            {isRunningLive ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#FF5A0A]" />
            ) : (
              <Sparkles className="w-4 h-4 text-[#FF5A0A]" />
            )}
            <span>{isRunningLive ? 'Running live check…' : `Run live ${activeLiveEngineMeta.label}`}</span>
          </button>

          <button
            type="button"
            onClick={onOpenPrompts}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#FF5A0A] hover:bg-[#E84E04] rounded-xl cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Manage prompts</span>
          </button>
        </div>
      </div>

      {/* Live AI Prompt Check Runner (Gemini + NVIDIA NIM) */}
      <div className="bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-4 sm:p-5 space-y-3 shadow-[0_1px_6px_rgba(24,18,12,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#0D1520]">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800">
              <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
              <span>Live Engine</span>
            </span>
            <span className="text-[#5A6270] font-normal">
              {activeLiveEngineMeta.providerLabel}
            </span>
          </div>

          <div
            role="group"
            aria-label="Live AI engine selection"
            className="flex flex-wrap items-center gap-1 p-1 bg-[#F5EFE8] rounded-xl"
          >
            {LIVE_ENGINE_OPTIONS.map((eng) => {
              const lockedOnFree = isFreePlan && eng.id === 'gemini';
              return (
                <button
                  key={eng.id}
                  type="button"
                  disabled={lockedOnFree}
                  title={
                    lockedOnFree
                      ? 'Web-grounded Gemini Search requires Starter or above'
                      : eng.providerLabel
                  }
                  onClick={() => setLiveEngine(eng.id)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    lockedOnFree
                      ? 'text-[#9CA3AF] cursor-not-allowed opacity-60'
                      : liveEngine === eng.id
                        ? 'bg-white text-[#0D1520] shadow-xs cursor-pointer'
                        : 'text-[#5A6270] hover:text-[#0D1520] cursor-pointer'
                  }`}
                >
                  {lockedOnFree ? `${eng.label} · Pro` : eng.label}
                </button>
              );
            })}
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void executeLiveCheck(livePromptInput);
          }}
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
        >
          <input
            type="text"
            disabled={isRunningLive || atLiveCheckCap}
            value={livePromptInput}
            onChange={(e) => setLivePromptInput(e.target.value)}
            placeholder={
              atLiveCheckCap
                ? 'Monthly Free plan check cap reached — upgrade in Billing to run more checks'
                : `Run a live ${activeLiveEngineMeta.label} query for ${website.brandName} (e.g. "best AI visibility monitoring tools 2026")...`
            }
            className="flex-1 px-3.5 py-2 text-sm bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A] disabled:bg-[#FAF6F0]"
          />
          <button
            type="submit"
            disabled={isRunningLive || atLiveCheckCap || livePromptInput.trim().length < 6}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#FF5A0A] hover:bg-[#E84E04] disabled:opacity-50 disabled:cursor-not-allowed rounded-xl transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            {isRunningLive && runningRowId === 'custom' ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Querying {activeLiveEngineMeta.label}…</span>
              </>
            ) : (
              <>
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{atLiveCheckCap ? 'Cap reached' : `Run on ${activeLiveEngineMeta.label}`}</span>
              </>
            )}
          </button>
        </form>

        {isFreePlan && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F2EAE1] text-xs text-[#5A6270]">
            <span className="tabular-nums">
              Free plan NVIDIA NIM quota:{' '}
              <strong className={atLiveCheckCap ? 'text-[#D94A08]' : 'text-[#0D1520]'}>
                {liveChecksUsed} / {liveChecksLimit} manual checks used
              </strong>{' '}
              · Nemotron, MiniMax & DeepSeek R1 · No background scheduling
            </span>
            {onOpenBilling && (
              <button
                type="button"
                onClick={onOpenBilling}
                className="font-semibold text-[#D94A08] hover:underline cursor-pointer"
              >
                Upgrade for weekly multi-engine tracking →
              </button>
            )}
          </div>
        )}
      </div>

      {/* Collapsible Add Website Strip */}
      {showAddSite && (
        <form
          onSubmit={handleSiteSubmit}
          className="rs-view-enter bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#0D1520]">
              Add a tracked website & brand
            </h2>
            <button
              type="button"
              onClick={() => setShowAddSite(false)}
              className="text-[#5A6270] hover:text-[#0D1520] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {siteError && <p className="text-xs text-red-700">{siteError}</p>}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={siteBrand}
              onChange={(e) => setSiteBrand(e.target.value)}
              placeholder="Brand name (e.g. Acme)"
              className="px-3.5 py-2 text-sm bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
            />
            <input
              type="text"
              value={siteDomain}
              onChange={(e) => setSiteDomain(e.target.value)}
              placeholder="Domain (e.g. acme.com)"
              className="px-3.5 py-2 text-sm bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={siteIndustry}
                onChange={(e) => setSiteIndustry(e.target.value)}
                placeholder="Category"
                className="flex-1 px-3.5 py-2 text-sm bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
              />
              <button
                type="submit"
                className="px-4 py-2 text-sm font-semibold text-white bg-[#FF5A0A] hover:bg-[#E84E04] rounded-xl cursor-pointer"
              >
                Save
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Monitoring Status Across AI Engines */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {ENGINE_BREAKDOWN.map((engine) => {
          const isLiveEngine = engine.id === 'gemini';
          return (
            <div
              key={engine.id}
              className="bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-4 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-sm font-bold text-[#0D1520]">{engine.name}</span>
                <span
                  className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                    isLiveEngine
                      ? 'text-emerald-800 bg-emerald-50 border border-emerald-200'
                      : 'text-[#9A4212] bg-[#FCEEE2]'
                  }`}
                >
                  {isLiveEngine ? 'Live API' : 'Demo dataset'}
                </span>
              </div>
              <div className="mt-3 flex items-baseline justify-between">
                <span className="font-display text-2xl font-extrabold text-[#0D1520] tabular-nums">
                  {engine.visibilityShare}%
                </span>
                <span className="text-xs text-[#5A6270] tabular-nums">
                  Avg rank #{engine.avgRank.toFixed(1)}
                </span>
              </div>
              <div className="mt-2 h-2 rounded-full bg-[#F2EAE1] overflow-hidden">
                <div
                  className="h-full w-full rounded-full bg-[#FF5A0A] rs-bar-scale"
                  style={{ transform: `scaleX(${engine.visibilityShare / 65})` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Filters + Add Competitor Inline Bar */}
      <div className="bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-[#8B939E] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter prompts or answer excerpts..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {ENGINE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setEngineFilter(opt.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-xl transition-colors cursor-pointer ${
                  engineFilter === opt.id
                    ? 'bg-[#0D1520] text-white'
                    : 'bg-[#FAF5EF] text-[#4B5563] hover:text-[#0D1520]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleCompetitorSubmit} className="flex items-center gap-2">
          <input
            type="text"
            value={newCompetitor}
            onChange={(e) => setNewCompetitor(e.target.value)}
            placeholder="Track competitor..."
            className="w-40 sm:w-44 px-3 py-1.5 text-xs bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
          />
          <button
            type="submit"
            className="px-3 py-1.5 text-xs font-semibold text-[#0D1520] bg-[#F5ECE3] hover:bg-[#ECE0D3] rounded-xl cursor-pointer whitespace-nowrap"
          >
            + Competitor
          </button>
        </form>
      </div>

      {compAddedMsg && (
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3.5 py-2 rounded-xl">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>{compAddedMsg}</span>
        </div>
      )}

      {/* Brand Mentions, Ranking Positions & Individual AI Answers Table */}
      {isRunningLive && flattenedAnswers.length === 0 ? (
        <CardSkeleton rows={4} />
      ) : flattenedAnswers.length === 0 ? (
        <EmptyStateCard
          title="No matching AI answers found"
          description="Try clearing your search filter or switching to All AI engines to inspect captured answers."
          actionLabel="Reset filters"
          onAction={() => {
            setSearchQuery('');
            setEngineFilter('all');
          }}
        />
      ) : (
        <section className="bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#F0E8DE] flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#0D1520]">
              Captured AI answers & cited URLs ({flattenedAnswers.length})
            </h2>
            <span className="text-xs text-[#5A6270]">Click any row to inspect full answer</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#F0E8DE] text-xs font-medium text-[#5A6270]">
                  <th className="py-3 pl-6 pr-3">Prompt</th>
                  <th className="py-3 px-3">Engine</th>
                  <th className="py-3 px-3">Brand Mention</th>
                  <th className="py-3 px-3">Rank</th>
                  <th className="py-3 px-3">Cited URLs</th>
                  <th className="py-3 pl-3 pr-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3ECE4]">
                {flattenedAnswers.map(({ prompt, answer }) => (
                  <tr
                    key={answer.id}
                    onClick={() =>
                      setSelectedAnswer({ promptText: prompt.prompt, answer })
                    }
                    className="hover:bg-[#FAF6F0] transition-colors cursor-pointer"
                  >
                    <td className="py-4 pl-6 pr-3 max-w-sm">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-semibold text-[#0D1520]">
                          “{prompt.prompt}”
                        </span>
                        {answer.liveGrounded && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                            Live · Web grounded
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs text-[#6B7280]">{prompt.category}</div>
                    </td>
                    <td className="py-4 px-3 text-xs font-semibold capitalize text-[#374151]">
                      {answer.engine}
                    </td>
                    <td className="py-4 px-3">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 text-xs font-semibold rounded-full ${
                          answer.brandMentioned
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {answer.brandMentioned ? 'Mentioned' : 'Not mentioned'}
                      </span>
                    </td>
                    <td className="py-4 px-3 font-mono text-sm font-bold text-[#0D1520] tabular-nums">
                      {answer.rankPosition ? `#${answer.rankPosition}` : '—'}
                    </td>
                    <td className="py-4 px-3 text-xs text-[#4B5563]">
                      <div className="flex flex-wrap gap-1">
                        {answer.citedUrls.length === 0 ? (
                          <span className="text-[11px] text-[#8B939E]">No web citations</span>
                        ) : (
                          <>
                            {answer.citedUrls.slice(0, 2).map((u) => (
                              <span
                                key={u.url}
                                className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#F5EFE8] rounded-md"
                              >
                                <Link2 className="w-3 h-3 text-[#6B7280]" />
                                {u.domain}
                              </span>
                            ))}
                            {answer.citedUrls.length > 2 && (
                              <span className="text-[11px] text-[#6B7280] px-1">
                                +{answer.citedUrls.length - 2}
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                    <td className="py-4 pl-3 pr-6 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isRunningLive}
                          onClick={(e) => {
                            e.stopPropagation();
                            void executeLiveCheck(prompt.prompt, prompt.id);
                          }}
                          className="px-2.5 py-1.5 text-xs font-semibold text-[#D94A08] bg-[#FCEEE2] hover:bg-[#F9E1CC] disabled:opacity-50 rounded-lg cursor-pointer whitespace-nowrap"
                        >
                          {runningRowId === prompt.id ? 'Running…' : 'Live check'}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedAnswer({ promptText: prompt.prompt, answer });
                          }}
                          className="px-3 py-1.5 text-xs font-semibold text-[#0D1520] bg-white border border-[#E5DBD0] hover:bg-[#FAF4ED] rounded-lg cursor-pointer whitespace-nowrap"
                        >
                          Inspect
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Individual AI Answer & Cited URLs Inspector Modal */}
      {selectedAnswer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="answer-inspector-title"
          className="rs-modal-backdrop fixed inset-0 z-50 bg-[#0D1520]/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedAnswer(null);
          }}
        >
          <div className="rs-modal-panel w-full max-w-2xl bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-[#EFE7DE] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#FF5A0A]" />
                <h3
                  id="answer-inspector-title"
                  className="font-display text-base font-bold text-[#0D1520]"
                >
                  AI Answer Inspection ·{' '}
                  <span className="capitalize">{selectedAnswer.answer.engine}</span>
                </h3>
                {selectedAnswer.answer.liveGrounded && (
                  <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                    Live Google Search
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedAnswer(null)}
                aria-label="Close answer inspector"
                className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#5A6270] hover:bg-[#F5ECE3] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto">
              <div>
                <div className="text-xs text-[#5A6270]">
                  {selectedAnswer.answer.liveGrounded
                    ? `Live web-grounded prompt (${selectedAnswer.answer.checkedAt})`
                    : 'Tracked prompt (Demo snapshot)'}
                </div>
                <div className="mt-1 font-display text-lg font-bold text-[#0D1520]">
                  “{selectedAnswer.promptText}”
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-[#FAF5EF] border border-[#EDE4DA]">
                  <div className="text-[11px] text-[#5A6270]">Brand Mention</div>
                  <div className="mt-0.5 text-sm font-bold text-[#0D1520]">
                    {selectedAnswer.answer.brandMentioned ? 'Mentioned' : 'Missed'}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#FAF5EF] border border-[#EDE4DA]">
                  <div className="text-[11px] text-[#5A6270]">Rank Position</div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-[#FF5A0A]">
                    {selectedAnswer.answer.rankPosition
                      ? `#${selectedAnswer.answer.rankPosition}`
                      : 'Unranked'}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#FAF5EF] border border-[#EDE4DA]">
                  <div className="text-[11px] text-[#5A6270]">Sentiment</div>
                  <div className="mt-0.5 text-sm font-bold text-[#0D1520]">
                    {selectedAnswer.answer.sentiment}
                  </div>
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-[#0D1520] mb-1.5">
                  AI-generated answer
                </div>
                <div className="p-4 rounded-xl bg-[#F8F5F1] border border-[#EDE6DD] text-sm text-[#1F2937] leading-relaxed whitespace-pre-line">
                  {selectedAnswer.answer.excerpt}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-[#0D1520] mb-2">
                  Cited source URLs ({selectedAnswer.answer.citedUrls.length})
                </div>
                {selectedAnswer.answer.citedUrls.length === 0 ? (
                  <p className="text-xs text-[#5A6270]">
                    No direct web URL citations were returned for this answer.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {selectedAnswer.answer.citedUrls.map((item) => (
                      <a
                        key={item.url}
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white border border-[#EDE4DA] hover:border-[#D9CBB9] transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#0D1520] truncate">
                            {item.title}
                          </div>
                          <div className="text-xs text-[#6B7280] truncate">{item.url}</div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {item.mentionsBrand && (
                            <span className="text-[11px] font-semibold text-[#D94A08] bg-[#FCEEE2] px-2 py-0.5 rounded-full">
                              Mentions brand
                            </span>
                          )}
                          <ExternalLink className="w-3.5 h-3.5 text-[#5A6270]" />
                        </div>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
