import { FormEvent, useId, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Globe,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import {
  AuthRoute,
  PROMPT_CATEGORIES,
  PromptCategory,
  WorkspaceUser,
} from '../data/rankSignalModel';
import { isValidAuditDomain, normalizeAuditDomain } from '../utils/rankSignalLogic';
import { BrandIcon, RankSignalLogoMark } from './BrandMarks';

interface AuthViewProps {
  route: AuthRoute;
  onNavigateAuth: (route: AuthRoute) => void;
  onBackToLanding: () => void;
  onAuthenticate: (user: WorkspaceUser, goToOnboarding: boolean) => void;
  onGoogleSignIn: (isSignup: boolean) => Promise<void>;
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
  onBackToLanding,
  onAuthenticate,
  onGoogleSignIn,
  googleLoading = false,
  externalError = '',
  onCompleteOnboarding,
  currentUser,
}: AuthViewProps) {
  const idPrefix = useId();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState('');
  const [resetSent, setResetSent] = useState(false);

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

  const handleLoginSubmit = (e: FormEvent) => {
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
    const derivedName =
      email.split('@')[0].replace(/[._-]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) ||
      'Alex Morgan';
    onAuthenticate(
      {
        ...currentUser,
        name: derivedName,
        email: email.trim(),
        authProvider: 'email',
      },
      false
    );
  };

  const handleSignupSubmit = (e: FormEvent) => {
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
    onAuthenticate(
      {
        ...currentUser,
        name: name.trim(),
        email: email.trim(),
        workspaceName: `${name.trim().split(' ')[0]}'s Workspace`,
        authProvider: 'email',
      },
      true
    );
  };

  const handleGoogleLogin = (isSignup: boolean) => {
    setFormError('');
    void onGoogleSignIn(isSignup);
  };

  const handleForgotSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setFormError('Enter the work email associated with your account.');
      return;
    }
    setFormError('');
    setResetSent(true);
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
        {route === 'onboarding' ? (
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
                  Select the commercial prompt groups to pre-load in your demonstration workspace.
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
                    Your workspace initializes with realistic demonstration monitoring data so you
                    can test charts, citations, and exports right away.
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
                  Skip setup & use demo defaults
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
                    In this frontend preview, no real email is dispatched. If{' '}
                    <strong className="text-[#0D1520]">{email}</strong> matches an account, a reset
                    link would arrive shortly.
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

                  {formError && (
                    <div className="mt-4 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                      {formError}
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
                      className="w-full px-4 py-2.5 text-sm font-semibold text-white bg-[#FF5A0A] hover:bg-[#E84E04] rounded-xl transition-colors cursor-pointer"
                    >
                      Send reset instructions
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
                    : 'Start tracking how AI search recommends your brand in minutes.'}
                </p>

                {/* Google Login UI (Firebase Auth) */}
                <button
                  type="button"
                  disabled={googleLoading}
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
                  Syncs your tracked websites, prompts, and team securely to Firebase Cloud.
                </p>

                <div className="my-5 flex items-center gap-3 text-xs text-[#7A828F]">
                  <span className="h-px flex-1 bg-[#EFE7DE]" />
                  <span>or preview with email</span>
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
                    className="group w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#FF5A0A] hover:bg-[#E84E04] active:scale-[0.98] rounded-xl transition-all cursor-pointer"
                  >
                    <span>{route === 'login' ? 'Log in' : 'Create account'}</span>
                    <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                  </button>
                </form>

                <div className="mt-5 pt-4 border-t border-[#EFE7DE] flex flex-col gap-2.5 text-center">
                  <button
                    type="button"
                    onClick={() => onAuthenticate(currentUser, false)}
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
                </div>
              </>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
