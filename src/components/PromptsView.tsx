import { FormEvent, useMemo, useState } from 'react';
import {
  Loader2,
  Pause,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  EngineFilter,
  PROMPT_CATEGORIES,
  PromptCategory,
  TrackedPromptItem,
} from '../data/rankSignalModel';
import { DemoDataBanner, EmptyStateCard } from './UiStates';

interface PromptsViewProps {
  prompts: TrackedPromptItem[];
  maxPrompts: number;
  cadenceLabel?: string;
  initialOpenCreate?: boolean;
  onConsumeInitialCreate?: () => void;
  onCreatePrompt: (payload: {
    prompt: string;
    category: PromptCategory;
    engines: Exclude<EngineFilter, 'all'>[];
  }) => void;
  onToggleStatus: (id: string) => void;
  onDeletePrompt: (id: string) => void;
  onInspectVisibility: () => void;
  onRunLivePrompt?: (promptText: string, promptId: string) => Promise<void>;
}

const ALL_ENGINES: Exclude<EngineFilter, 'all'>[] = [
  'chatgpt',
  'perplexity',
  'claude',
  'gemini',
];

export function PromptsView({
  prompts,
  maxPrompts,
  cadenceLabel = 'Daily monitoring',
  initialOpenCreate = false,
  onConsumeInitialCreate,
  onCreatePrompt,
  onToggleStatus,
  onDeletePrompt,
  onInspectVisibility,
  onRunLivePrompt,
}: PromptsViewProps) {
  const [runningId, setRunningId] = useState<string | null>(null);
  const [runMessage, setRunMessage] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | PromptCategory>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Active' | 'Paused'>('All');
  const [search, setSearch] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(initialOpenCreate);

  const [newPromptText, setNewPromptText] = useState('');
  const [newCategory, setNewCategory] = useState<PromptCategory>('Buyer Recommendations');
  const [selectedEngines, setSelectedEngines] =
    useState<Exclude<EngineFilter, 'all'>[]>(ALL_ENGINES);
  const [createError, setCreateError] = useState('');

  if (initialOpenCreate && !showCreateForm) {
    setShowCreateForm(true);
    onConsumeInitialCreate?.();
  }

  const filtered = useMemo(() => {
    return prompts.filter((p) => {
      if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
      if (statusFilter !== 'All' && p.status !== statusFilter) return false;
      if (search.trim() && !p.prompt.toLowerCase().includes(search.toLowerCase())) {
        return false;
      }
      return true;
    });
  }, [prompts, categoryFilter, statusFilter, search]);

  const toggleEngine = (eng: Exclude<EngineFilter, 'all'>) => {
    setSelectedEngines((prev) =>
      prev.includes(eng)
        ? prev.length > 1
          ? prev.filter((e) => e !== eng)
          : prev
        : [...prev, eng]
    );
  };

  const atPromptCap = prompts.length >= maxPrompts;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (atPromptCap) {
      setCreateError(
        `Prompt cap reached (${prompts.length} / ${maxPrompts}). Upgrade your plan in Settings > Billing to monitor more prompts.`
      );
      return;
    }
    if (newPromptText.trim().length < 6) {
      setCreateError('Enter a descriptive search prompt (at least 6 characters).');
      return;
    }
    setCreateError('');
    onCreatePrompt({
      prompt: newPromptText.trim(),
      category: newCategory,
      engines: selectedEngines,
    });
    setNewPromptText('');
    setShowCreateForm(false);
  };

  return (
    <div className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 pt-7 pb-12 space-y-6">
      <DemoDataBanner
        compact
        note="Prompts sync to Firebase Cloud when signed in. Click the sparkle button on any prompt to run a live web-grounded Gemini check."
      />
      {runMessage && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
          {runMessage}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-[-0.03em] text-[#0D1520]">
            Prompt Library
          </h1>
          <p className="mt-1 text-sm text-[#4B5563]">
            Create custom commercial prompts, organize them by category, and control monitoring status.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-medium text-[#5A6270] bg-[#FAF5EF] border border-[#EDE4DA] px-2.5 py-1 rounded-lg whitespace-nowrap">
            {cadenceLabel === 'Manual checks only' ? cadenceLabel : `${cadenceLabel} · 12:00 AM`}
          </span>
          <span
            className={`text-xs font-medium tabular-nums ${
              atPromptCap ? 'text-[#D94A08] font-semibold' : 'text-[#5A6270]'
            }`}
          >
            {prompts.length} / {maxPrompts} plan quota
          </span>
          <button
            type="button"
            disabled={atPromptCap}
            onClick={() => setShowCreateForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#FF5A0A] hover:bg-[#E84E04] disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98] rounded-xl transition-all cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{atPromptCap ? 'Prompt cap reached' : 'Create prompt'}</span>
          </button>
        </div>
      </div>

      {atPromptCap && (
        <div className="p-3.5 rounded-xl bg-[#FDF2E9] border border-[#F5D3B8] text-xs text-[#9A4212] flex flex-wrap items-center justify-between gap-2">
          <span>
            You are at the <strong>{maxPrompts}-prompt cap</strong> for your current plan. Delete an existing prompt or upgrade in Settings → Billing for higher quotas.
          </span>
        </div>
      )}

      {/* Create Custom Prompt Panel */}
      {showCreateForm && (
        <form
          onSubmit={handleSubmit}
          className="rs-view-enter bg-[#FFFDFB] border-2 border-[#FF5A0A]/30 rounded-2xl p-6 space-y-4 shadow-[0_2px_10px_rgba(255,90,10,0.06)]"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#0D1520]">
              New monitored prompt
            </h2>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              aria-label="Close prompt form"
              className="text-[#5A6270] hover:text-[#0D1520] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {createError && <p className="text-xs text-red-700">{createError}</p>}

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-8">
              <label htmlFor="new-prompt-input" className="block text-xs font-semibold text-[#374151] mb-1.5">
                Search prompt
              </label>
              <input
                id="new-prompt-input"
                type="text"
                value={newPromptText}
                onChange={(e) => setNewPromptText(e.target.value)}
                placeholder="e.g. best AI search visibility tools for B2B SaaS"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
              />
            </div>

            <div className="md:col-span-4">
              <label htmlFor="new-prompt-cat" className="block text-xs font-semibold text-[#374151] mb-1.5">
                Category
              </label>
              <select
                id="new-prompt-cat"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as PromptCategory)}
                className="w-full px-3 py-2.5 text-sm bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
              >
                {PROMPT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[#5A6270]">Engines:</span>
              {ALL_ENGINES.map((eng) => {
                const on = selectedEngines.includes(eng);
                return (
                  <button
                    key={eng}
                    type="button"
                    onClick={() => toggleEngine(eng)}
                    className={`px-2.5 py-1 text-xs font-semibold capitalize rounded-lg border transition-colors cursor-pointer ${
                      on
                        ? 'bg-[#FCEEE2] border-[#FF5A0A]/40 text-[#D94A08]'
                        : 'bg-white border-[#E5DBD0] text-[#5A6270]'
                    }`}
                  >
                    {eng}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="px-3.5 py-2 text-xs font-semibold text-[#5A6270] hover:text-[#0D1520] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-[#FF5A0A] hover:bg-[#E84E04] rounded-xl cursor-pointer"
              >
                Add to library
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Category Tabs + Search + Status Filter */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['All', ...PROMPT_CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-xl transition-colors cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-[#FCEEE2] text-[#0D1520]'
                  : 'text-[#5A6270] hover:text-[#0D1520] hover:bg-[#F4ECE3]/70'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px]">
            <Search className="w-4 h-4 text-[#8B939E] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search prompts..."
              className="w-full pl-9 pr-3 py-1.5 text-sm bg-[#FFFDFB] border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
            />
          </div>

          <select
            aria-label="Filter by monitoring status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'All' | 'Active' | 'Paused')}
            className="bg-[#FFFDFB] border border-[#E5DBD0] rounded-xl px-3 py-1.5 text-xs font-semibold text-[#0D1520]"
          >
            <option value="All">All statuses</option>
            <option value="Active">Active</option>
            <option value="Paused">Paused</option>
          </select>
        </div>
      </div>

      {/* Prompt List or Empty State */}
      {filtered.length === 0 ? (
        <EmptyStateCard
          title="No prompts match your current filters"
          description="Clear your category or search filters, or create a new commercial prompt to start tracking it in your demo workspace."
          actionLabel="Create prompt"
          onAction={() => setShowCreateForm(true)}
          secondaryLabel="Reset filters"
          onSecondary={() => {
            setCategoryFilter('All');
            setStatusFilter('All');
            setSearch('');
          }}
        />
      ) : (
        <section className="bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#F0E8DE] text-xs font-medium text-[#5A6270]">
                  <th className="py-3 pl-6 pr-3">Prompt & Category</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Mention Rate</th>
                  <th className="py-3 px-3 text-right">Avg Rank</th>
                  <th className="py-3 px-3">Top Rival</th>
                  <th className="py-3 pl-3 pr-6 text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3ECE4]">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-[#FAF6F0] transition-colors">
                    <td className="py-4 pl-6 pr-3 max-w-md">
                      <button
                        type="button"
                        onClick={onInspectVisibility}
                        className="text-left text-sm font-bold text-[#0D1520] hover:text-[#FF5A0A] transition-colors cursor-pointer"
                      >
                        “{item.prompt}”
                      </button>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#6B7280]">
                        <span>{item.category}</span>
                        <span>·</span>
                        <span className="capitalize">{item.engines.join(', ')}</span>
                      </div>
                    </td>
                    <td className="py-4 px-3">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 text-xs font-semibold rounded-full ${
                          item.status === 'Active'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-[#F2EAE1] text-[#5A6270]'
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td className="py-4 px-3 text-right font-mono text-sm font-semibold text-[#0D1520] tabular-nums">
                      {item.mentionRate}%
                    </td>
                    <td className="py-4 px-3 text-right font-mono text-sm text-[#374151] tabular-nums">
                      {item.avgPosition ? `#${item.avgPosition.toFixed(1)}` : '—'}
                    </td>
                    <td className="py-4 px-3 text-xs font-medium text-[#374151]">
                      {item.topCompetitor}
                    </td>
                    <td className="py-4 pl-3 pr-6 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {onRunLivePrompt && (
                          <button
                            type="button"
                            disabled={runningId !== null}
                            onClick={async () => {
                              setRunningId(item.id);
                              setRunMessage('');
                              try {
                                await onRunLivePrompt(item.prompt, item.id);
                                setRunMessage(
                                  `Live visibility check finished for “${item.prompt}”. Open AI Visibility to inspect citations.`
                                );
                              } catch (err) {
                                setRunMessage(
                                  err instanceof Error
                                    ? err.message
                                    : 'Unable to complete live check.'
                                );
                              } finally {
                                setRunningId(null);
                              }
                            }}
                            title="Run live web-grounded Gemini check"
                            aria-label="Run live Gemini check"
                            className="w-8 h-8 rounded-lg inline-flex items-center justify-center bg-[#FCEEE2] border border-[#F5D6BA] text-[#D94A08] hover:bg-[#F9E1CC] disabled:opacity-50 cursor-pointer"
                          >
                            {runningId === item.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Sparkles className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onToggleStatus(item.id)}
                          aria-label={
                            item.status === 'Active' ? 'Pause prompt' : 'Resume prompt'
                          }
                          className="w-8 h-8 rounded-lg inline-flex items-center justify-center bg-white border border-[#E5DBD0] text-[#4B5563] hover:text-[#0D1520] cursor-pointer"
                        >
                          {item.status === 'Active' ? (
                            <Pause className="w-3.5 h-3.5" />
                          ) : (
                            <Play className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePrompt(item.id)}
                          aria-label="Delete prompt"
                          className="w-8 h-8 rounded-lg inline-flex items-center justify-center bg-white border border-[#E5DBD0] text-[#6B7280] hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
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
    </div>
  );
}
