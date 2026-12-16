import { FormEvent, useId, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Globe,
  Loader2,
  MailCheck,
  Plus,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  AuthRoute,
  LegalDocId,
  PROMPT_CATEGORIES,
  PromptCategory,
  WorkspaceUser,
} from '../data/rankSignalModel';
import { isValidAuditDomain, normalizeAuditDomain } from '../utils/rankSignalLogic';
import { BrandIcon, RankSignalLogoMark } from './BrandMarks';

interface AuthViewProps {
  route: AuthRoute;
  onNavigateAuth: (route: AuthRoute) => void;
  onOpenLegal?: (doc: LegalDocId) => void;
  onBackToLanding: () => void;
  onEnterDemoWorkspace: (user: WorkspaceUser) => void;
  onGoogleSignIn: (isSignup: boolean) => Promise<void>;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailSignUp: (name: string, email: string, password: string) => Promise<void>;
  onSendPasswordReset: (email: string) => Promise<void>;
  pendingVerificationEmail?: string | null;
  onResendVerification?: () => Promise<void>;
  onCheckVerification?: () => Promise<void>;
  onCancelVerification?: () => Promise<void>;
  pendingOtpEmail?: string | null;
  onVerifyOtp?: (code: string) => Promise<void>;
  onResendOtp?: () => Promise<void>;
  onCancelOtp?: () => Promise<void>;
  authLoading?: boolean;
  googleLoading?: boolean;
  externalError?: string;
  onCompleteOnboarding: (payload: {
    brandName: string;
    domain: string;
    industry: string;
    competitors: string[];
    categories: PromptCategory[];
  }) => void;
  currentUser: WorkspaceUser;
}

const SUGGESTED_COMPETITORS = ['Google', 'Microsoft', 'Adobe', 'HubSpot', 'Semrush', 'Ahrefs'];

export function AuthView({
  route,
  onNavigateAuth,
  onOpenLegal,
  onBackToLanding,
  onEnterDemoWorkspace,
  onGoogleSignIn,
  onEmailSignIn,
  onEmailSignUp,
  onSendPasswordReset,
  pendingVerificationEmail = null,
  onResendVerification,
  onCheckVerification,
  onCancelVerification,
  pendingOtpEmail = null,
  onVerifyOtp,
  onResendOtp,
  onCancelOtp,
  authLoading = false,
  googleLoading = false,
  externalError = '',
  onCompleteOnboarding,
  currentUser,
}: AuthViewProps) {
  const idPrefix = useId();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpResent, setOtpResent] = useState(false);
  const [formError, setFormError] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const [verificationResent, setVerificationResent] = useState(false);

  // Onboarding wizard state
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [brandName, setBrandName] = useState('Acme Analytics');
  const [domain, setDomain] = useState('acmeanalytics.io');
  const [industry, setIndustry] = useState('B2B SaaS');
  const [selectedCompetitors, setSelectedCompetitors] = useState<string[]>([
    'Google',
    'Microsoft',
    'HubSpot',
  ]);
  const [customCompetitor, setCustomCompetitor] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<PromptCategory[]>([
    'Buyer Recommendations',
    'Competitor Comparisons',
  ]);

  const displayedError = formError || externalError;
  const busy = authLoading || googleLoading;

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setFormError('Enter a valid work email address.');
      return;
    }
    if (password.trim().length < 6) {
      setFormError('Enter your password (at least 6 characters).');
      return;
    }
    setFormError('');
    await onEmailSignIn(email.trim(), password);
  };

  const handleSignupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setFormError('Enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setFormError('Enter a valid work email address.');
      return;
    }
    if (password.trim().length < 8) {
      setFormError('Choose a password with at least 8 characters.');
      return;
    }
    setFormError('');
    await onEmailSignUp(name.trim(), email.trim(), password);
  };

  const handleGoogleLogin = (isSignup: boolean) => {
    setFormError('');
    void onGoogleSignIn(isSignup);
  };

  const handleForgotSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setFormError('Enter the work email associated with your account.');
      return;
    }
    setFormError('');
    try {
      await onSendPasswordReset(email.trim());
      setResetSent(true);
    } catch {
      // Error surfaced via externalError
    }
  };

  const addCustomCompetitor = () => {
    const cleaned = customCompetitor.trim();
    if (!cleaned) return;
    if (!selectedCompetitors.includes(cleaned)) {
      setSelectedCompetitors((prev) => [...prev, cleaned]);
    }
    setCustomCompetitor('');
  };

  const toggleCategory = (cat: PromptCategory) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? (prev.length > 1 ? prev.filter((c) => c !== cat) : prev) : [...prev, cat]
    );
  };

  const handleFinishOnboarding = () => {
    const cleanDomain = normalizeAuditDomain(domain);
    if (brandName.trim().length < 2 || !isValidAuditDomain(cleanDomain)) {
      setFormError('Enter a valid brand name and website domain.');
      setStep(1);
      return;
    }
    setFormError('');
    onCompleteOnboarding({
      brandName: brandName.trim(),
      domain: cleanDomain,
      industry: industry.trim() || 'B2B SaaS',
      competitors: selectedCompetitors,
      categories: selectedCategories,
    });
  };

  return (
    <div className="min-h-screen bg-[#FBF7F2] text-[#0D1520] flex flex-col">
      {/* Minimal clean auth header */}
      <header className="h-16 px-4 sm:px-6 lg:px-8 max-w-[1200px] w-full mx-auto flex items-center justify-between">
        <button
          type="button"
          onClick={onBackToLanding}
          className="group inline-flex items-center gap-2.5 cursor-pointer"
        >
          <RankSignalLogoMark className="w-7 h-7" />
          <span className="font-display text-xl font-bold tracking-[-0.025em] text-[#0D1520]">
            RankSignal
          </span>
        </button>

        <button
          type="button"
          onClick={onBackToLanding}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4B5563] hover:text-[#0D1520] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to website</span>
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
        {pendingOtpEmail ? (
          <div className="rs-view-enter w-full max-w-md bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-6 sm:p-8 shadow-[0_2px_12px_rgba(24,18,12,0.04)] text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#FCEEE2] border border-[#F5D3B8] flex items-center justify-center mx-auto">
              <ShieldCheck className="w-6 h-6 text-[#D94A08]" />
            </div>
            <h1 className="font-display text-2xl font-extrabold text-[#0D1520]">
              Enter your 6-digit login code
            </h1>
            <p className="text-sm text-[#4B5563] leading-relaxed">
              We sent a one-time security code to{' '}
              <strong className="text-[#0D1520]">{pendingOtpEmail}</strong>. Enter it below to
              finish signing in.
            </p>

            {displayedError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 text-left">
                {displayedError}
              </div>
            )}

            {otpResent && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                Fresh 6-digit code sent via Resend. Check your inbox and spam folder.
              </div>
            )}

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const cleaned = otpCode.replace(/\D/g, '').slice(0, 6);
                if (cleaned.length !== 6) {
                  setFormError('Enter the 6-digit code from your email.');
                  return;
                }
                setFormError('');
                await onVerifyOtp?.(cleaned);
              }}
              className="space-y-3 text-left"
              noValidate
            >
              <div>
                <label
                  htmlFor={`${idPrefix}-otp-code`}
                  className="block text-xs font-semibold text-[#374151] mb-1.5"
                >
                  6-digit verification code
                </label>
                <input
                  id={`${idPrefix}-otp-code`}
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full px-4 py-3 text-center text-2xl font-mono font-bold tracking-[0.45em] bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#FF5A0A] hover:bg-[#E84E04] disabled:opacity-60 rounded-xl cursor-pointer"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Verify &amp; continue</span>
              </button>
            </form>

            <div className="pt-1 space-y-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setOtpResent(false);
                  setFormError('');
                  await onResendOtp?.();
                  setOtpResent(true);
                }}
                className="w-full px-4 py-2 text-xs font-semibold text-[#0D1520] bg-[#F5ECE3] hover:bg-[#ECE0D3] rounded-xl cursor-pointer"
              >
                Resend 6-digit code
              </button>

              <button
                type="button"
                onClick={() => {
                  setOtpCode('');
                  setOtpResent(false);
                  void onCancelOtp?.();
                }}
                className="text-xs font-medium text-[#5A6270] hover:text-[#0D1520] cursor-pointer"
              >
                Use a different account
              </button>
            </div>
          </div>
        ) : pendingVerificationEmail ? (
          <div className="rs-view-enter w-full max-w-md bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-6 sm:p-8 shadow-[0_2px_12px_rgba(24,18,12,0.04)] text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#FCEEE2] border border-[#F5D3B8] flex items-center justify-center mx-auto">
              <MailCheck className="w-6 h-6 text-[#D94A08]" />
            </div>
            <h1 className="font-display text-2xl font-extrabold text-[#0D1520]">
              Verify your work email
            </h1>
            <p className="text-sm text-[#4B5563] leading-relaxed">
              We sent a verification link to{' '}
              <strong className="text-[#0D1520]">{pendingVerificationEmail}</strong>. Open that
              email and click the link to activate your Free cloud workspace.
            </p>

            {displayedError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 text-left">
                {displayedError}
              </div>
            )}

            {verificationResent && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                Verification email resent. Check your inbox and spam folder.
              </div>
            )}

            <div className="pt-2 space-y-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => void onCheckVerification?.()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#FF5A0A] hover:bg-[#E84E04] disabled:opacity-60 rounded-xl cursor-pointer"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>I&apos;ve verified — Continue</span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setVerificationResent(false);
                  await onResendVerification?.();
                  setVerificationResent(true);
                }}
                className="w-full px-4 py-2 text-xs font-semibold text-[#0D1520] bg-[#F5ECE3] hover:bg-[#ECE0D3] rounded-xl cursor-pointer"
              >
                Resend verification email
              </button>

              <button
                type="button"
                onClick={() => void onCancelVerification?.()}
                className="text-xs font-medium text-[#5A6270] hover:text-[#0D1520] cursor-pointer"
              >
                Use a different account
              </button>
            </div>
          </div>
        ) : route === 'onboarding' ? (
          <div className="rs-view-enter w-full max-w-xl bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-6 sm:p-8 shadow-[0_2px_12px_rgba(24,18,12,0.04)]">
            <div className="flex items-center justify-between gap-4 pb-5 border-b border-[#EFE7DE]">
              <div>
                <div className="text-xs font-semibold text-[#FF5A0A]">
                  Workspace setup · Step {step} of 3
                </div>
                <h1 className="mt-1 font-display text-2xl font-extrabold tracking-[-0.025em] text-[#0D1520]">
                  {step === 1
                    ? 'Add your brand and website'
                    : step === 2
                    ? 'Select competitors to benchmark'
                    : 'Choose starter prompt categories'}
                </h1>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {[1, 2, 3].map((n) => (
                  <span
                    key={n}
                    className={`h-2 rounded-full transition-all duration-200 ${
                      n === step
                        ? 'w-7 bg-[#FF5A0A]'
                        : n < step
                        ? 'w-2 bg-[#FF5A0A]/50'
                        : 'w-2 bg-[#E8DDD0]'
                    }`}
                  />
                ))}
              </div>
            </div>

            {formError && (
              <div className="mt-4 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                {formError}
              </div>
            )}

            {step === 1 && (
              <div className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor={`${idPrefix}-onb-brand`}
                    className="block text-xs font-semibold text-[#374151] mb-1.5"
                  >
                    Brand name
                  </label>
                  <input
                    id={`${idPrefix}-onb-brand`}
                    type="text"
                    value={brandName}
                    onChange={(e) => setBrandName(e.target.value)}
                    placeholder="e.g. Linear"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
                  />
                </div>
                <div>
                  <label
                    htmlFor={`${idPrefix}-onb-domain`}
                    className="block text-xs font-semibold text-[#374151] mb-1.5"
                  >
                    Website domain
                  </label>
                  <div className="relative">
                    <Globe
                      className="w-4 h-4 text-[#8B939E] absolute left-3.5 top-3"
                      aria-hidden="true"
                    />
                    <input
                      id={`${idPrefix}-onb-domain`}
                      type="text"
                      value={domain}
                      onChange={(e) => setDomain(e.target.value)}
                      placeholder="acmeanalytics.io"
                      className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
                    />
                  </div>
                </div>
                <div>
                  <label
                    htmlFor={`${idPrefix}-onb-industry`}
                    className="block text-xs font-semibold text-[#374151] mb-1.5"
                  >
                    Primary category
                  </label>
                  <input
                    id={`${idPrefix}-onb-industry`}
                    type="text"
                    value={industry}
                    onChange={(e) => setIndustry(e.target.value)}
                    placeholder="B2B SaaS, DevTools, Marketing Agency..."
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
                  />
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="mt-6 space-y-4">
                <p className="text-sm text-[#4B5563]">
                  Pick rivals you want compared against <strong>{brandName || 'your brand'}</strong>{' '}
                  in AI-generated buyer shortlists.
                </p>

                <div className="flex flex-wrap gap-2">
                  {SUGGESTED_COMPETITORS.map((comp) => {
                    const active = selectedCompetitors.includes(comp);
                    return (
                      <button
                        key={comp}
                        type="button"
                        onClick={() =>
                          setSelectedCompetitors((prev) =>
                            prev.includes(comp) ? prev.filter((c) => c !== comp) : [...prev, comp]
                          )
                        }
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#FCEEE2] border-[#FF5A0A]/40 text-[#D94A08]'
                            : 'bg-white border-[#E7DED4] text-[#374151] hover:border-[#D5C7B8]'
                        }`}
                      >
                        {active && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                        <span>{comp}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex gap-2 pt-2">
                  <input
                    type="text"
                    value={customCompetitor}
                    onChange={(e) => setCustomCompetitor(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addCustomCompetitor();
                      }
                    }}
                    placeholder="Add another competitor name..."
                    className="flex-1 px-3.5 py-2 text-sm bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
                  />
                  <button
                    type="button"
                    onClick={addCustomCompetitor}
                    className="inline-flex items-center gap-1 px-3.5 py-2 text-sm font-semibold text-[#0D1520] bg-[#F5ECE3] hover:bg-[#ECE0D3] rounded-xl cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add</span>
                  </button>
                </div>

                {selectedCompetitors.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {selectedCompetitors.map((comp) => (
                      <span
                        key={comp}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-[#FAF5EF] border border-[#EDE4DA] rounded-lg text-[#0D1520]"
                      >
                        {comp}
                        <button
                          type="button"
                          aria-label={`Remove ${comp}`}
                          onClick={() =>
                            setSelectedCompetitors((prev) => prev.filter((c) => c !== comp))
                          }
                          className="text-[#7A828F] hover:text-[#0D1520] cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {step === 3 && (
              <div className="mt-6 space-y-4">
                <p className="text-sm text-[#4B5563]">
                  Select the commercial prompt groups to load into your workspace.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {PROMPT_CATEGORIES.map((cat) => {
                    const checked = selectedCategories.includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => toggleCategory(cat)}
                        className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                          checked
                            ? 'bg-[#FDF2E9] border-[#FF5A0A] text-[#0D1520]'
                            : 'bg-white border-[#E7DED4] text-[#374151] hover:border-[#D5C7B8]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold">{cat}</span>
                          <span
                            className={`w-4 h-4 rounded-full flex items-center justify-center ${
                              checked ? 'bg-[#FF5A0A] text-white' : 'border border-[#D1C4B6]'
                            }`}
                          >
                            {checked && <Check className="w-3 h-3" />}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="p-3.5 rounded-xl bg-[#FAF5EF] border border-[#EDE4DA] text-xs text-[#4B5563] flex items-start gap-2.5">
                  <Sparkles className="w-4 h-4 text-[#FF5A0A] shrink-0 mt-0.5" />
                  <span>
                    Your workspace starts on the <strong>$0 Free plan</strong> (1 website, 5 tracked
                    prompts, 15 live AI checks/month). Upgrade anytime in Settings.
                  </span>
                </div>
              </div>
            )}

            <div className="mt-8 pt-5 border-t border-[#EFE7DE] flex items-center justify-between gap-3">
              {step > 1 ? (
                <button
                  type="button"
                  onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
                  className="px-4 py-2 text-sm font-medium text-[#4B5563] hover:text-[#0D1520] cursor-pointer"
                >
                  Back
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleFinishOnboarding}
                  className="text-xs font-medium text-[#5A6270] hover:text-[#0D1520] underline underline-offset-4 cursor-pointer"
                >
                  Skip setup &amp; continue
                </button>
              )}

              {step < 3 ? (
                <button
                  type="button"
                  onClick={() => {
                    if (step === 1) {
                      if (brandName.trim().length < 2 || !isValidAuditDomain(domain)) {
                        setFormError('Enter a valid brand name and website domain.');
                        return;
                      }
                      setFormError('');
                    }
                    setStep((s) => (s === 1 ? 2 : 3));
                  }}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-[#FF5A0A] hover:bg-[#E84E04] active:scale-[0.98] rounded-xl transition-all cursor-pointer"
                >
                  <span>Continue</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleFinishOnboarding}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-[#FF5A0A] hover:bg-[#E84E04] active:scale-[0.98] rounded-xl transition-all cursor-pointer"
                >
                  <span>Launch workspace</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="rs-view-enter w-full max-w-md bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-6 sm:p-8 shadow-[0_2px_12px_rgba(24,18,12,0.04)]">
            {route === 'forgot-password' ? (
              resetSent ? (
                <div className="text-center py-4 space-y-3">
                  <div className="rs-pop-check w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-6 h-6 text-emerald-600" />
                  </div>
                  <h1 className="font-display text-2xl font-extrabold text-[#0D1520]">
                    Reset link sent
                  </h1>
                  <p className="text-sm text-[#4B5563] leading-relaxed">
                    We sent password recovery instructions to{' '}
                    <strong className="text-[#0D1520]">{email}</strong>. Check your inbox and spam
                    folder to finish resetting your password.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setResetSent(false);
                      onNavigateAuth('login');
                    }}
                    className="mt-2 inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-[#FF5A0A] hover:bg-[#E84E04] rounded-xl cursor-pointer"
                  >
                    <span>Return to login</span>
                  </button>
                </div>
              ) : (
                <>
                  <h1 className="font-display text-2xl font-extrabold tracking-[-0.025em] text-[#0D1520]">
                    Reset your password
                  </h1>
                  <p className="mt-1.5 text-sm text-[#4B5563]">
                    Enter your work email and we’ll send password recovery instructions.
                  </p>

                  {displayedError && (
                    <div className="mt-4 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                      {displayedError}
                    </div>
                  )}

                  <form onSubmit={handleForgotSubmit} className="mt-6 space-y-4" noValidate>
                    <div>
                      <label
                        htmlFor={`${idPrefix}-reset-email`}
                        className="block text-xs font-semibold text-[#374151] mb-1.5"
                      >
                        Work email
                      </label>
                      <input
                        id={`${idPrefix}-reset-email`}
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="alex@company.com"
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#FF5A0A] hover:bg-[#E84E04] disabled:opacity-60 rounded-xl transition-colors cursor-pointer"
                    >
                      {authLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>Send reset instructions</span>
                    </button>
                  </form>

                  <p className="mt-5 text-center text-xs text-[#5A6270]">
                    Remembered your password?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setFormError('');
                        onNavigateAuth('login');
                      }}
                      className="font-semibold text-[#FF5A0A] hover:text-[#D94A08] cursor-pointer"
                    >
                      Log in
                    </button>
                  </p>
                </>
              )
            ) : (
              <>
                <h1 className="font-display text-2xl font-extrabold tracking-[-0.025em] text-[#0D1520]">
                  {route === 'login' ? 'Welcome back' : 'Create your RankSignal account'}
                </h1>
                <p className="mt-1.5 text-sm text-[#4B5563]">
                  {route === 'login'
                    ? 'Sign in to access your AI search visibility workspace.'
                    : 'Start free with 15 monthly AI visibility checks and upgrade anytime.'}
                </p>

                {/* Google Login UI (Firebase Auth) */}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleGoogleLogin(route === 'signup')}
                  className="mt-6 w-full inline-flex items-center justify-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-[#0D1520] bg-white border border-[#E5DBD0] hover:bg-[#FAF6F0] active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed rounded-xl transition-all cursor-pointer"
                >
                  <BrandIcon markId="google" className="w-4 h-4 shrink-0" />
                  <span>
                    {googleLoading
                      ? 'Connecting to Google…'
                      : route === 'login'
                      ? 'Continue with Google'
                      : 'Sign up with Google'}
                  </span>
                </button>
                <p className="mt-2 text-center text-[11px] text-[#6B7280]">
                  Syncs your tracked websites, prompts, and billing securely to Firebase Cloud.
                </p>

                <div className="my-5 flex items-center gap-3 text-xs text-[#7A828F]">
                  <span className="h-px flex-1 bg-[#EFE7DE]" />
                  <span>or continue with email</span>
                  <span className="h-px flex-1 bg-[#EFE7DE]" />
                </div>

                {displayedError && (
                  <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                    {displayedError}
                  </div>
                )}

                <form
                  onSubmit={route === 'login' ? handleLoginSubmit : handleSignupSubmit}
                  className="space-y-4"
                  noValidate
                >
                  {route === 'signup' && (
                    <div>
                      <label
                        htmlFor={`${idPrefix}-name`}
                        className="block text-xs font-semibold text-[#374151] mb-1.5"
                      >
                        Full name
                      </label>
                      <input
                        id={`${idPrefix}-name`}
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Alex Morgan"
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
                      />
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor={`${idPrefix}-email`}
                      className="block text-xs font-semibold text-[#374151] mb-1.5"
                    >
                      Work email
                    </label>
                    <input
                      id={`${idPrefix}-email`}
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="alex@company.com"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor={`${idPrefix}-password`}
                        className="block text-xs font-semibold text-[#374151]"
                      >
                        Password
                      </label>
                      {route === 'login' && (
                        <button
                          type="button"
                          onClick={() => {
                            setFormError('');
                            onNavigateAuth('forgot-password');
                          }}
                          className="text-xs font-medium text-[#FF5A0A] hover:text-[#D94A08] cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <input
                      id={`${idPrefix}-password`}
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={route === 'signup' ? 'At least 8 characters' : '••••••••'}
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="group w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#FF5A0A] hover:bg-[#E84E04] active:scale-[0.98] disabled:opacity-60 rounded-xl transition-all cursor-pointer"
                  >
                    {authLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{route === 'login' ? 'Log in' : 'Create free account'}</span>
                    {!authLoading && (
                      <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                    )}
                  </button>
                </form>

                <div className="mt-5 pt-4 border-t border-[#EFE7DE] flex flex-col gap-2.5 text-center">
                  <button
                    type="button"
                    onClick={() => onEnterDemoWorkspace(currentUser)}
                    className="text-xs font-semibold text-[#134385] hover:text-[#0D1520] cursor-pointer"
                  >
                    Skip login and explore Demo Workspace →
                  </button>
                  <p className="text-xs text-[#5A6270]">
                    {route === 'login' ? (
                      <>
                        New to RankSignal?{' '}
                        <button
                          type="button"
                          onClick={() => {
                            setFormError('');
                            onNavigateAuth('signup');
                          }}
                          className="font-semibold text-[#FF5A0A] hover:text-[#D94A08] cursor-pointer"
                        >
                          Create an account
                        </button>
                      </>
                    ) : (
                      <>
                        Already have an account?{' '}
                        <button
                          type="button"
                          onClick={() => {
                            setFormError('');
                            onNavigateAuth('login');
                          }}
                          className="font-semibold text-[#FF5A0A] hover:text-[#D94A08] cursor-pointer"
                        >
                          Log in
                        </button>
                      </>
                    )}
                  </p>

                  {onOpenLegal && (
                    <p className="text-[11px] text-[#6B7280] leading-relaxed">
                      By continuing, you agree to our{' '}
                      <button
                        type="button"
                        onClick={() => onOpenLegal('terms')}
                        className="underline underline-offset-2 hover:text-[#0D1520] cursor-pointer"
                      >
                        Terms of Service
                      </button>
                      ,{' '}
                      <button
                        type="button"
                        onClick={() => onOpenLegal('privacy')}
                        className="underline underline-offset-2 hover:text-[#0D1520] cursor-pointer"
                      >
                        Privacy Policy
                      </button>
                      , and{' '}
                      <button
                        type="button"
                        onClick={() => onOpenLegal('refund')}
                        className="underline underline-offset-2 hover:text-[#0D1520] cursor-pointer"
                      >
                        Refund Policy
                      </button>
                      .
                    </p>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
