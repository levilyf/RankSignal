import { FormEvent, useId, useState } from 'react';
import { Check } from 'lucide-react';
import {
  DemoRequestInput,
  normalizeDomain,
  validateDemoRequest,
} from '../utils/analytics';

export interface SubmittedRequest {
  id: string;
  fullName: string;
  workEmail: string;
  companyDomain: string;
  planInterest: string;
  submittedAt: string;
}

interface DemoRequestFormProps {
  defaultPlan: string;
  defaultDomain?: string;
  contextNote?: string;
  onSuccess: (submission: SubmittedRequest) => void;
  submitLabel?: string;
}

export function DemoRequestForm({
  defaultPlan,
  defaultDomain = '',
  contextNote,
  onSuccess,
  submitLabel = 'Request Visibility Walkthrough',
}: DemoRequestFormProps) {
  const formId = useId();
  const [fullName, setFullName] = useState('');
  const [workEmail, setWorkEmail] = useState('');
  const [companyDomain, setCompanyDomain] = useState(defaultDomain);
  const [planInterest, setPlanInterest] = useState(defaultPlan);
  const [errors, setErrors] = useState<Partial<Record<keyof DemoRequestInput, string>>>({});

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const validation = validateDemoRequest({
      fullName,
      workEmail,
      companyDomain,
      planInterest,
    });

    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    onSuccess({
      id: `RS-${Date.now().toString().slice(-5)}`,
      fullName: fullName.trim(),
      workEmail: workEmail.trim(),
      companyDomain: normalizeDomain(companyDomain),
      planInterest,
      submittedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    });
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {contextNote && (
        <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600">
          Included brief: <span className="font-medium text-[#0B1220]">{contextNote}</span>
        </div>
      )}

      <div>
        <label htmlFor={`${formId}-full-name`} className="block text-xs font-medium text-slate-700 mb-1.5">
          Full Name
        </label>
        <input
          id={`${formId}-full-name`}
          name="fullName"
          type="text"
          value={fullName}
          onChange={(e) => {
            setFullName(e.target.value);
            if (errors.fullName) setErrors((prev) => ({ ...prev, fullName: undefined }));
          }}
          placeholder="Jordan Vance"
          aria-invalid={Boolean(errors.fullName)}
          className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-[#0B1220] placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
        />
        {errors.fullName && (
          <p role="alert" className="mt-1 text-xs text-[#DC2626]">
            {errors.fullName}
          </p>
        )}
      </div>

      <div>
        <label htmlFor={`${formId}-work-email`} className="block text-xs font-medium text-slate-700 mb-1.5">
          Work Email
        </label>
        <input
          id={`${formId}-work-email`}
          name="workEmail"
          type="email"
          value={workEmail}
          onChange={(e) => {
            setWorkEmail(e.target.value);
            if (errors.workEmail) setErrors((prev) => ({ ...prev, workEmail: undefined }));
          }}
          placeholder="jordan@company.com"
          aria-invalid={Boolean(errors.workEmail)}
          className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-[#0B1220] placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
        />
        {errors.workEmail && (
          <p role="alert" className="mt-1 text-xs text-[#DC2626]">
            {errors.workEmail}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label
            htmlFor={`${formId}-company-domain`}
            className="block text-xs font-medium text-slate-700 mb-1.5"
          >
            Company Domain
          </label>
          <input
            id={`${formId}-company-domain`}
            name="companyDomain"
            type="text"
            value={companyDomain}
            onChange={(e) => {
              setCompanyDomain(e.target.value);
              if (errors.companyDomain)
                setErrors((prev) => ({ ...prev, companyDomain: undefined }));
            }}
            placeholder="company.com"
            aria-invalid={Boolean(errors.companyDomain)}
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-[#0B1220] placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
          />
          {errors.companyDomain && (
            <p role="alert" className="mt-1 text-xs text-[#DC2626]">
              {errors.companyDomain}
            </p>
          )}
        </div>

        <div>
          <label htmlFor={`${formId}-plan`} className="block text-xs font-medium text-slate-700 mb-1.5">
            Plan Interest
          </label>
          <select
            id={`${formId}-plan`}
            name="planInterest"
            value={planInterest}
            onChange={(e) => setPlanInterest(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-[#0B1220] focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
          >
            <option value="Growth">Growth</option>
            <option value="Scale">Scale</option>
            <option value="Enterprise">Enterprise</option>
          </select>
        </div>
      </div>

      <button
        type="submit"
        className="w-full px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors cursor-pointer"
      >
        {submitLabel}
      </button>
    </form>
  );
}

interface ContactSectionProps {
  recentSubmission: SubmittedRequest | null;
  onSubmission: (sub: SubmittedRequest) => void;
  onResetSubmission: () => void;
}

export function ContactSection({
  recentSubmission,
  onSubmission,
  onResetSubmission,
}: ContactSectionProps) {
  return (
    <section id="contact" className="scroll-mt-20 py-20 sm:py-24 border-t border-slate-200/80 bg-white">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        <div className="lg:col-span-6">
          <p className="text-sm font-medium text-[#1D4ED8] mb-2">Get Started</p>
          <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight text-[#0B1220]">
            Benchmark your brand’s AI search visibility before your next quarter
          </h2>
          <p className="mt-4 text-base text-slate-600 leading-relaxed max-w-xl">
            Share your domain and our analysts will prepare a 50-prompt baseline across ChatGPT, Perplexity, Claude, and Gemini for your walkthrough—complete with top competitor displacements and missing citation sources.
          </p>

          <dl className="mt-8 pt-6 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm">
            <div>
              <dt className="font-semibold text-[#0B1220]">Baseline turnaround</dt>
              <dd className="mt-1 text-slate-600">Delivered within 1 business day</dd>
            </div>
            <div>
              <dt className="font-semibold text-[#0B1220]">Security & compliance</dt>
              <dd className="mt-1 text-slate-600">SOC 2 Type II · GDPR compliant</dd>
            </div>
          </dl>
        </div>

        <div className="lg:col-span-6 bg-[#F8F9FB] border border-slate-200 rounded-xl p-6 sm:p-8">
          {recentSubmission ? (
            <div data-testid="contact-confirmation" className="py-2">
              <div className="w-10 h-10 rounded-full bg-emerald-100 text-[#16A34A] flex items-center justify-center mb-4">
                <Check className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-semibold text-[#0B1220]">
                Baseline audit requested for {recentSubmission.companyDomain}
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Thank you, {recentSubmission.fullName}. We sent your 50-prompt baseline intake confirmation to{' '}
                <span className="font-medium text-[#0B1220]">{recentSubmission.workEmail}</span>.
              </p>

              <dl className="mt-5 pt-5 border-t border-slate-200 space-y-2 text-xs font-mono">
                <div className="flex justify-between">
                  <dt className="text-slate-500">Reference ID</dt>
                  <dd className="text-[#0B1220]">{recentSubmission.id}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Selected Plan</dt>
                  <dd className="text-[#0B1220]">{recentSubmission.planInterest}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Domain Queued</dt>
                  <dd className="text-[#0B1220]">{recentSubmission.companyDomain}</dd>
                </div>
              </dl>

              <button
                type="button"
                onClick={onResetSubmission}
                className="mt-6 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                Submit Another Domain
              </button>
            </div>
          ) : (
            <DemoRequestForm defaultPlan="Scale" onSuccess={onSubmission} />
          )}
        </div>
      </div>
    </section>
  );
}
