import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Download,
  FileJson,
  FileSpreadsheet,
  Loader2,
  Printer,
  Sparkles,
} from 'lucide-react';
import {
  CompetitorRow,
  MAIN_VISIBILITY_SERIES,
  TIME_RANGE_OPTIONS,
  TimeRange,
  TrackedWebsite,
} from '../data/rankSignalModel';
import {
  downloadServerReport,
  ExecutiveBriefResult,
  generateExecutiveBrief,
} from '../lib/apiClient';
import {
  getCitedSourcesViewData,
  getCompetitorViewData,
} from '../utils/rankSignalLogic';
import { DemoDataBanner, MultiSeriesTrendChart } from './UiStates';

interface ReportsViewProps {
  website: TrackedWebsite;
  extraCompetitors: CompetitorRow[];
  isAgencyPlan: boolean;
  isFreePlan?: boolean;
  onOpenBilling?: () => void;
}

type ReportType = 'executive' | 'competitors' | 'citations';

export function ReportsView({
  website,
  extraCompetitors,
  isAgencyPlan,
  isFreePlan = false,
  onOpenBilling,
}: ReportsViewProps) {
  const [timeRange, setTimeRange] = useState<TimeRange>('30d');
  const [reportType, setReportType] = useState<ReportType>('executive');
  const [whiteLabel, setWhiteLabel] = useState(isAgencyPlan);
  const [exportBanner, setExportBanner] = useState('');
  const [exportingFormat, setExportingFormat] = useState<'csv' | 'json' | null>(null);

  const [briefLoading, setBriefLoading] = useState(false);
  const [briefError, setBriefError] = useState('');
  const [executiveBrief, setExecutiveBrief] = useState<ExecutiveBriefResult | null>(null);

  const compData = useMemo(
    () => getCompetitorViewData(website.brandName, timeRange, 'all', 'all', extraCompetitors),
    [website.brandName, timeRange, extraCompetitors]
  );

  const sources = useMemo(
    () => getCitedSourcesViewData(timeRange, 'citations', 'desc'),
    [timeRange]
  );

  const labels = MAIN_VISIBILITY_SERIES[timeRange].map((p) => p.label);
  const trendLines = useMemo(() => {
    const colors = ['#FF5A0A', '#134385', '#64748B'];
    return compData.rows.slice(0, 3).map((r, i) => ({
      id: r.id,
      label: r.name,
      color: colors[i] ?? '#94A3B8',
      strokeWidth: r.isSubject ? 2.8 : 2,
      values: r.monthlySeries,
    }));
  }, [compData.rows]);

  const handleServerExport = async (format: 'csv' | 'json') => {
    setExportingFormat(format);
    setBriefError('');
    try {
      const { blob, filename } = await downloadServerReport({
        format,
        brandName: website.brandName,
        domain: website.domain,
        timeRange,
        reportType,
        whiteLabel,
        rows: compData.rows.map((r) => ({
          name: r.name,
          visibilityShare: r.visibilityShare,
          mentions: r.mentions,
          trendPp: r.trendPp,
        })),
        sources: sources.map((s) => ({
          domain: s.domain,
          citations: s.citations,
          sharePercent: s.sharePercent,
        })),
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setExportBanner(`Exported ${filename} via RankSignal backend.`);
      window.setTimeout(() => setExportBanner(''), 3500);
    } catch (err) {
      setBriefError(
        err instanceof Error ? err.message : 'Unable to export report right now.'
      );
    } finally {
      setExportingFormat(null);
    }
  };

  const handleGenerateBrief = async () => {
    setBriefLoading(true);
    setBriefError('');
    try {
      const res = await generateExecutiveBrief({
        brandName: website.brandName,
        domain: website.domain,
        timeRange,
        visibilityShare: compData.subjectShare,
        competitors: compData.rows.map((r) => ({
          name: r.name,
          visibilityShare: r.visibilityShare,
          trendPp: r.trendPp,
        })),
        topSources: sources.map((s) => ({
          domain: s.domain,
          citations: s.citations,
          sharePercent: s.sharePercent,
        })),
      });
      setExecutiveBrief(res.brief);
    } catch (err) {
      setBriefError(
        err instanceof Error
          ? err.message
          : 'Unable to generate AI executive brief right now.'
      );
    } finally {
      setBriefLoading(false);
    }
  };

  return (
    <div className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 pt-7 pb-16 space-y-6">
      <DemoDataBanner
        compact
        note="Historical baseline charts use demonstration data. AI Executive Briefs and CSV/JSON exports are generated live by the RankSignal server."
      />

      {isFreePlan && (
        <div className="p-3.5 rounded-xl bg-[#FDF2E9] border border-[#F5D3B8] text-xs text-[#9A4212] flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong>Free plan cap:</strong> CSV/JSON exports and AI Executive Briefs are locked on the Free tier. Upgrade to Starter or above to unlock exports.
          </span>
          {onOpenBilling && (
            <button
              type="button"
              onClick={onOpenBilling}
              className="font-semibold text-[#D94A08] hover:underline cursor-pointer whitespace-nowrap"
            >
              Upgrade plan →
            </button>
          )}
        </div>
      )}

      {/* Header + Date-Range & Export Controls */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-[-0.03em] text-[#0D1520]">
            Reports & Exports
          </h1>
          <p className="mt-1 text-sm text-[#4B5563]">
            Generate AI executive briefs, historical trend benchmarks, and server-side exports for{' '}
            <strong className="text-[#0D1520]">{website.brandName}</strong>.
          </p>
        </div>

        <div className="flex flex-wrap xl:flex-nowrap items-center gap-2 shrink-0">
          <div className="relative inline-flex items-center">
            <Calendar className="w-3.5 h-3.5 text-[#4B5563] absolute left-3 pointer-events-none" />
            <select
              aria-label="Report date range"
              value={timeRange}
              onChange={(e) => setTimeRange(e.target.value as TimeRange)}
              className="appearance-none bg-[#FFFDFB] border border-[#E7DED4] rounded-xl pl-8 pr-7 py-2 text-xs font-medium text-[#0D1520] cursor-pointer focus:outline-none focus:border-[#FF5A0A]"
            >
              {TIME_RANGE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-[#5A6270] absolute right-2 pointer-events-none" />
          </div>

          <button
            type="button"
            disabled={briefLoading || isFreePlan}
            onClick={() => void handleGenerateBrief()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#0D1520] hover:bg-[#1E293B] disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98] rounded-xl transition-all cursor-pointer whitespace-nowrap"
          >
            {briefLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-[#FF5A0A]" />
            )}
            <span>{briefLoading ? 'Drafting brief…' : 'Generate AI brief'}</span>
          </button>

          <button
            type="button"
            disabled={exportingFormat !== null || isFreePlan}
            onClick={() => void handleServerExport('csv')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#FF5A0A] hover:bg-[#E84E04] disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98] rounded-xl transition-all cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>{exportingFormat === 'csv' ? 'Exporting…' : 'Export CSV'}</span>
          </button>

          <button
            type="button"
            disabled={exportingFormat !== null || isFreePlan}
            onClick={() => void handleServerExport('json')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0D1520] bg-[#FFFDFB] border border-[#E5DBD0] hover:bg-[#FAF4ED] disabled:opacity-50 disabled:cursor-not-allowed rounded-xl cursor-pointer whitespace-nowrap"
          >
            <FileJson className="w-3.5 h-3.5 text-[#134385]" />
            <span>{exportingFormat === 'json' ? 'Exporting…' : 'JSON'}</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0D1520] bg-[#FFFDFB] border border-[#E5DBD0] hover:bg-[#FAF4ED] rounded-xl cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5 text-[#5A6270]" />
            <span>Print PDF</span>
          </button>
        </div>
      </div>

      {exportBanner && (
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3.5 py-2 rounded-xl">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>{exportBanner}</span>
        </div>
      )}

      {briefError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{briefError}</span>
        </div>
      )}

      {/* Live AI Executive Brief Panel */}
      {executiveBrief && (
        <section
          data-testid="ai-executive-brief"
          className="rs-view-enter bg-[#FFFDFB] border-2 border-[#FF5A0A]/25 rounded-2xl p-6 space-y-5 shadow-[0_2px_12px_rgba(255,90,10,0.06)]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#FF5A0A]" />
              <h2 className="font-display text-lg font-bold text-[#0D1520]">
                AI Executive Strategy Brief
              </h2>
            </div>
            <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
              Generated live via Gemini
            </span>
          </div>

          <p className="text-sm text-[#1F2937] leading-relaxed">
            {executiveBrief.executiveSummary}
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-emerald-50/50 border border-emerald-200/80">
              <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-800 mb-2">
                Key Wins
              </h3>
              <ul className="space-y-1.5 text-xs text-[#1F2937] list-disc pl-4">
                {executiveBrief.keyWins.map((win, idx) => (
                  <li key={idx}>{win}</li>
                ))}
              </ul>
            </div>
            <div className="p-4 rounded-xl bg-amber-50/60 border border-amber-200/80">
              <h3 className="text-xs font-bold uppercase tracking-wider text-amber-900 mb-2">
                Priority Gaps & Risks
              </h3>
              <ul className="space-y-1.5 text-xs text-[#1F2937] list-disc pl-4">
                {executiveBrief.priorityRisks.map((risk, idx) => (
                  <li key={idx}>{risk}</li>
                ))}
              </ul>
            </div>
          </div>

          {executiveBrief.recommendedActions.length > 0 && (
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#5A6270] mb-2.5">
                Recommended Next Actions
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {executiveBrief.recommendedActions.slice(0, 3).map((act, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-xl bg-[#FAF5EF] border border-[#EDE4DA] space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#0D1520]">{act.title}</span>
                      <span className="text-[10px] font-semibold text-[#D94A08] bg-[#FCEEE2] px-2 py-0.5 rounded-full shrink-0">
                        {act.priority}
                      </span>
                    </div>
                    <p className="text-xs text-[#4B5563] leading-relaxed">{act.rationale}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Report Template Selector + Agency White-Label Option */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-[#F2EAE1] rounded-xl self-start">
          {[
            { id: 'executive' as const, label: 'Visibility Summary' },
            { id: 'competitors' as const, label: 'Competitor Report' },
            { id: 'citations' as const, label: 'Citation Audit' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setReportType(tab.id)}
              className={`px-3.5 py-1.5 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                reportType === tab.id
                  ? 'bg-white text-[#0D1520] shadow-xs'
                  : 'text-[#5A6270] hover:text-[#0D1520]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-medium text-[#374151] cursor-pointer">
          <input
            type="checkbox"
            checked={whiteLabel}
            onChange={(e) => setWhiteLabel(e.target.checked)}
            className="accent-[#FF5A0A] rounded"
          />
          <span>White-label client header (Agency)</span>
        </label>
      </div>

      {/* Report Preview Canvas */}
      <div className="bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-6 sm:p-8 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-6 border-b border-[#F0E8DE]">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[#FF5A0A]">
              {whiteLabel
                ? `${website.brandName} · Client Visibility Brief`
                : 'RankSignal Executive Report'}
            </div>
            <h2 className="mt-1 font-display text-2xl font-extrabold text-[#0D1520]">
              {reportType === 'executive'
                ? 'AI Search Visibility Summary'
                : reportType === 'competitors'
                ? 'Competitor Share-of-Voice Benchmark'
                : 'Cited Domains & Authority Audit'}
            </h2>
            <p className="mt-1 text-xs text-[#5A6270]">
              Domain: {website.domain} · Period:{' '}
              {TIME_RANGE_OPTIONS.find((o) => o.id === timeRange)?.label}
            </p>
          </div>
          <div className="text-left sm:text-right">
            <div className="text-xs text-[#5A6270]">Headline Visibility Share</div>
            <div className="font-display text-3xl font-extrabold text-[#0D1520] tabular-nums">
              {compData.subjectShare}%
            </div>
          </div>
        </div>

        {/* Historical Trends Chart */}
        <div>
          <h3 className="font-display text-base font-bold text-[#0D1520] mb-3">
            Historical visibility trend ({timeRange})
          </h3>
          <MultiSeriesTrendChart
            labels={labels}
            series={trendLines}
            ariaLabel="Historical visibility trend report chart"
          />
        </div>

        {/* Competitor / Citation Table depending on report type */}
        {reportType === 'citations' ? (
          <div>
            <h3 className="font-display text-base font-bold text-[#0D1520] mb-3">
              Top cited source domains
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#F0E8DE] text-xs text-[#5A6270]">
                    <th className="py-2.5 pr-3">Domain</th>
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3 text-right">Citations</th>
                    <th className="py-2.5 pl-3 text-right">Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3ECE4]">
                  {sources.map((src) => (
                    <tr key={src.id}>
                      <td className="py-3 pr-3 font-semibold text-[#0D1520]">{src.domain}</td>
                      <td className="py-3 px-3 text-[#5A6270]">{src.category}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {src.citations}
                      </td>
                      <td className="py-3 pl-3 text-right font-mono tabular-nums">
                        {src.sharePercent.toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div>
            <h3 className="font-display text-base font-bold text-[#0D1520] mb-3">
              Competitor comparison snapshot
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#F0E8DE] text-xs text-[#5A6270]">
                    <th className="py-2.5 pr-3">Brand</th>
                    <th className="py-2.5 px-3 text-right">Visibility Share</th>
                    <th className="py-2.5 px-3 text-right">Mentions</th>
                    <th className="py-2.5 pl-3 text-right">Trend ({timeRange})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3ECE4]">
                  {compData.rows.map((row) => (
                    <tr key={row.id} className={row.isSubject ? 'bg-[#FDF2E9]' : ''}>
                      <td className="py-3 pr-3 font-semibold text-[#0D1520]">{row.name}</td>
                      <td className="py-3 px-3 text-right font-mono font-bold tabular-nums">
                        {row.visibilityShare}%
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {row.mentions.toLocaleString()}
                      </td>
                      <td className="py-3 pl-3 text-right font-mono font-semibold text-[#FF5A0A] tabular-nums">
                        {row.trendPp >= 0 ? `+${row.trendPp}` : row.trendPp} pp
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="pt-4 border-t border-[#F0E8DE] flex flex-wrap items-center justify-between gap-3 text-xs text-[#5A6270]">
          <span>Server-verified export with formula-injection protection.</span>
          <button
            type="button"
            onClick={() => void handleServerExport('csv')}
            className="inline-flex items-center gap-1.5 font-semibold text-[#FF5A0A] hover:text-[#D94A08] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download full CSV</span>
          </button>
        </div>
      </div>
    </div>
  );
}
