import { FormEvent, useEffect, useId, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  ExternalLink,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import { LiveAuditResponse, runLiveBrandAudit } from '../lib/apiClient';
import {
  AuditFormInput,
  normalizeAuditDomain,
  validateAuditForm,
} from '../utils/rankSignalLogic';
import { RankSignalLogoMark } from './BrandMarks';

interface FreeAuditModalProps {
  isOpen: boolean;
  contextNote?: string;
  onClose: () => void;
  onOpenWorkspace?: () => void;
  onCompleteAudit: (
    brandName: string,
    domain: string,
    email: string,
    liveResult?: LiveAuditResponse
  ) => void;
}

export function FreeAuditModal({
  isOpen,
  contextNote,
  onClose,
  onOpenWorkspace,
  onCompleteAudit,
}: FreeAuditModalProps) {
  const formId = useId();
  const [brandName, setBrandName] = useState('');
  const [domain, setDomain] = useState('');
  const [workEmail, setWorkEmail] = useState('');
  const [errors, setErrors] = useState<Partial<Record<keyof AuditFormInput, string>>>({});
  const [isRunning, setIsRunning] = useState(false);
  const [apiError, setApiError] = useState('');
  const [submittedAudit, setSubmittedAudit] = useState<{
    brandName: string;
    domain: string;
    workEmail: string;
    result: LiveAuditResponse;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isRunning) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isRunning, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const check = validateAuditForm({ brandName, domain, workEmail });
    if (!check.valid) {
      setErrors(check.errors);
      return;
    }

    const cleanedDomain = normalizeAuditDomain(domain);
    const cleanedBrand = brandName.trim();
    const cleanedEmail = workEmail.trim();
    setErrors({});
    setApiError('');
    setIsRunning(true);

    try {
      const result = await runLiveBrandAudit({
        brandName: cleanedBrand,
        domain: cleanedDomain,
        workEmail: cleanedEmail,
        contextNote,
      });
      setSubmittedAudit({
        brandName: cleanedBrand,
        domain: cleanedDomain,
        workEmail: cleanedEmail,
        result,
      });
      onCompleteAudit(cleanedBrand, cleanedDomain, cleanedEmail, result);
    } catch (err) {
      setApiError(
        err instanceof Error
          ? err.message
          : 'Unable to run the live AI visibility audit right now.'
      );
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="free-audit-title"
      className="rs-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0D1520]/50 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isRunning) onClose();
      }}
    >
      <div className="rs-modal-panel w-full max-w-lg bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="px-6 py-4 border-b border-[#EFE7DE] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2">
            <RankSignalLogoMark className="w-5 h-5" />
            <h2 id="free-audit-title" className="font-display text-base font-bold text-[#0D1520]">
              Live AI visibility audit
            </h2>
          </div>
          <button
            type="button"
            disabled={isRunning}
            onClick={onClose}
            aria-label="Close audit dialog"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#5A6270] hover:bg-[#F5ECE3] disabled:opacity-40 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto">
          {submittedAudit ? (
            <div data-testid="audit-confirmation" className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                    <Check className="w-5 h-5 stroke-[2.5]" />
                  </div>
                  <div>
                    <h3 className="font-display text-lg font-bold text-[#0D1520]">
                      Live audit complete for {submittedAudit.brandName}
                    </h3>
                    <div className="text-xs text-[#5A6270]">
                      Grounded with Google Search · {submittedAudit.domain}
                    </div>
                  </div>
                </div>
                <span className="font-display text-2xl font-extrabold text-[#FF5A0A] tabular-nums">
                  {submittedAudit.result.visibilityScore}/100
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="p-3 rounded-xl bg-[#FAF5EF] border border-[#EDE4DA]">
                  <div className="text-[11px] text-[#5A6270]">Brand Mention</div>
                  <div className="mt-0.5 text-sm font-bold text-[#0D1520]">
                    {submittedAudit.result.brandMentioned ? 'Mentioned' : 'Not cited'}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#FAF5EF] border border-[#EDE4DA]">
                  <div className="text-[11px] text-[#5A6270]">Rank Signal</div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-[#FF5A0A]">
                    {submittedAudit.result.rankPosition
                      ? `#${submittedAudit.result.rankPosition}`
                      : 'Unranked'}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#FAF5EF] border border-[#EDE4DA]">
                  <div className="text-[11px] text-[#5A6270]">Cited Sources</div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-[#0D1520]">
                    {submittedAudit.result.citedUrls.length}
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#F8F5F1] border border-[#EDE6DD] text-xs text-[#1F2937] leading-relaxed">
                {submittedAudit.result.excerpt}
              </div>

              {submittedAudit.result.citedUrls.length > 0 && (
                <div>
                  <div className="text-xs font-semibold text-[#0D1520] mb-1.5">
                    Live grounded source citations
                  </div>
                  <div className="space-y-1.5">
                    {submittedAudit.result.citedUrls.slice(0, 4).map((cite) => (
                      <a
                        key={cite.url}
                        href={cite.url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white border border-[#EDE4DA] hover:border-[#D9CBB9] text-xs"
                      >
                        <span className="truncate font-medium text-[#0D1520]">
                          {cite.title || cite.domain}
                        </span>
                        <ExternalLink className="w-3.5 h-3.5 text-[#5A6270] shrink-0" />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-2 flex items-center gap-3">
                <button
                  type="button"
                  onClick={onOpenWorkspace ?? onClose}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-[#FF5A0A] hover:bg-[#E84E04] rounded-xl cursor-pointer"
                >
                  <span>Open in workspace</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSubmittedAudit(null)}
                  className="px-3 py-2 text-sm font-medium text-[#5A6270] hover:text-[#0D1520] cursor-pointer"
                >
                  Audit another brand
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
              {contextNote && (
                <div className="p-3 bg-[#FAF4ED] border border-[#EFE3D6] rounded-xl text-xs text-[#4B5563]">
                  Focus: <span className="font-semibold text-[#0D1520]">{contextNote}</span>
                </div>
              )}

              {apiError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{apiError}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor={`${formId}-brand`}
                  className="block text-xs font-semibold text-[#374151] mb-1.5"
                >
                  Brand Name
                </label>
                <input
                  id={`${formId}-brand`}
                  type="text"
                  disabled={isRunning}
                  value={brandName}
                  onChange={(e) => {
                    setBrandName(e.target.value);
                    if (errors.brandName) setErrors((p) => ({ ...p, brandName: undefined }));
                  }}
                  placeholder="Linear"
                  aria-invalid={Boolean(errors.brandName)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2D8CC] rounded-xl text-[#0D1520] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#FF5A0A] focus:ring-2 focus:ring-[#FF5A0A]/15"
                />
                {errors.brandName && (
                  <p role="alert" className="mt-1 text-xs text-[#DC2626]">
                    {errors.brandName}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor={`${formId}-domain`}
                  className="block text-xs font-semibold text-[#374151] mb-1.5"
                >
                  Website Domain
                </label>
                <input
                  id={`${formId}-domain`}
                  type="text"
                  disabled={isRunning}
                  value={domain}
                  onChange={(e) => {
                    setDomain(e.target.value);
                    if (errors.domain) setErrors((p) => ({ ...p, domain: undefined }));
                  }}
                  placeholder="linear.app"
                  aria-invalid={Boolean(errors.domain)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2D8CC] rounded-xl text-[#0D1520] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#FF5A0A] focus:ring-2 focus:ring-[#FF5A0A]/15"
                />
                {errors.domain && (
                  <p role="alert" className="mt-1 text-xs text-[#DC2626]">
                    {errors.domain}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor={`${formId}-email`}
                  className="block text-xs font-semibold text-[#374151] mb-1.5"
                >
                  Work Email
                </label>
                <input
                  id={`${formId}-email`}
                  type="email"
                  disabled={isRunning}
                  value={workEmail}
                  onChange={(e) => {
                    setWorkEmail(e.target.value);
                    if (errors.workEmail) setErrors((p) => ({ ...p, workEmail: undefined }));
                  }}
                  placeholder="alex@company.com"
                  aria-invalid={Boolean(errors.workEmail)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2D8CC] rounded-xl text-[#0D1520] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#FF5A0A] focus:ring-2 focus:ring-[#FF5A0A]/15"
                />
                {errors.workEmail && (
                  <p role="alert" className="mt-1 text-xs text-[#DC2626]">
                    {errors.workEmail}
                  </p>
                )}
              </div>

              <div className="p-3 rounded-xl bg-[#FAF5EF] border border-[#EDE4DA] text-xs text-[#4B5563] flex items-start gap-2">
                <Sparkles className="w-4 h-4 text-[#FF5A0A] shrink-0 mt-0.5" />
                <span>
                  Runs a live Gemini search check with Google Search grounding to inspect real web
                  citations and competing brands.
                </span>
              </div>

              <button
                type="submit"
                disabled={isRunning}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#FF5A0A] hover:bg-[#E84E04] disabled:opacity-65 rounded-xl transition-colors cursor-pointer"
              >
                {isRunning ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Running live web-grounded audit…</span>
                  </>
                ) : (
                  <>
                    <span>Run live AI audit</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
