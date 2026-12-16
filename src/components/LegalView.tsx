import { ArrowLeft, Mail, ShieldCheck } from 'lucide-react';
import { LegalDocId } from '../data/rankSignalModel';

interface LegalViewProps {
  activeDoc: LegalDocId;
  onSelectDoc: (doc: LegalDocId) => void;
  onBackHome: () => void;
}

interface LegalSection {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

interface LegalDocumentContent {
  id: LegalDocId;
  tabLabel: string;
  title: string;
  subtitle: string;
  effectiveDate: string;
  sections: LegalSection[];
}

const LEGAL_DOCUMENTS: Record<LegalDocId, LegalDocumentContent> = {
  terms: {
    id: 'terms',
    tabLabel: 'Terms of Service',
    title: 'Terms of Service',
    subtitle:
      'Governs your access to RankSignal AI search visibility monitoring, prompt analytics, and paid workspace plans.',
    effectiveDate: 'December 16, 2026',
    sections: [
      {
        heading: '1. Accounts & Workspace Eligibility',
        paragraphs: [
          'RankSignal ("RankSignal", "we", "our") provides AI search visibility intelligence for businesses, marketing teams, and agencies. By creating an account or accessing our platform, you agree to these Terms of Service and confirm that you are authorized to act on behalf of your organization.',
          'You are responsible for safeguarding your login credentials, email verification links, and one-time passcodes (OTPs), as well as all activity carried out inside your workspace.',
        ],
      },
      {
        heading: '2. Plans, Check Allowances & Acceptable Use',
        paragraphs: [
          'Free accounts include manual AI visibility checks up to the monthly cap displayed in your plan settings. Paid subscriptions (Starter, Growth, and Agency) unlock higher monthly allowances, additional websites, white-label exports, and web-grounded search visibility checks.',
        ],
        bullets: [
          'Do not attempt to bypass monthly quota limits, reverse engineer underlying AI provider keys, or resell raw API access.',
          'Only track brands, domains, and public commercial comparison queries for legitimate marketing, SEO, and competitive research.',
          'Do not submit unlawful, abusive, or deceptive prompts designed to interfere with third-party AI services or platform stability.',
        ],
      },
      {
        heading: '3. Subscriptions, Billing & Taxes',
        paragraphs: [
          'Paid subscriptions renew automatically on a monthly or annual cycle unless cancelled prior to the renewal date. Checkout, invoicing, sales tax/VAT collection, and payment processing are handled securely by our authorized Merchant of Record partners (Dodo Payments or Lemon Squeezy).',
          'You can update payment methods, download tax invoices, switch billing intervals, or cancel your subscription at any time from Settings → Billing.',
        ],
      },
      {
        heading: '4. Intellectual Property & Reports',
        paragraphs: [
          'You retain full ownership of the brand names, domains, custom prompts, and exported CSV, JSON, and executive brief reports generated in your workspace. Agency customers may share white-label reports with their clients.',
          'RankSignal retains all rights to the RankSignal software, scoring methodology, interface design, and platform trademarks.',
        ],
      },
      {
        heading: '5. AI Output Disclaimers & Liability',
        paragraphs: [
          'Third-party AI engines generate probabilistic responses that evolve over time. Visibility scores, citation counts, and share-of-voice benchmarks reflect point-in-time observations and do not guarantee future placement in external AI search products.',
          'To the maximum extent permitted by law, RankSignal’s aggregate liability arising from your use of the service is limited to the fees you paid to RankSignal in the 12 months preceding a claim.',
        ],
      },
      {
        heading: '6. Contact & Changes',
        paragraphs: [
          'We may update these Terms from time to time and will post the updated effective date above. Questions about these Terms may be sent to rudrathod.69@gmail.com.',
        ],
      },
    ],
  },
  privacy: {
    id: 'privacy',
    tabLabel: 'Privacy Policy',
    title: 'Privacy Policy',
    subtitle:
      'Explains what account, workspace, and telemetry data RankSignal collects and how we protect your information.',
    effectiveDate: 'December 16, 2026',
    sections: [
      {
        heading: '1. Information We Collect',
        paragraphs: [
          'We collect only the information needed to operate your RankSignal account, run visibility checks, and manage subscriptions.',
        ],
        bullets: [
          'Account details: Your name, work email address, and authentication identifiers provided through email/password sign-up or Google Sign-In.',
          'Workspace data: Tracked brand names, website domains, custom monitoring prompts, competitor lists, team member invitations, and saved AI visibility results.',
          'Billing metadata: Subscription tier, billing cycle, renewal status, and customer/subscription identifiers from our Merchant of Record. RankSignal never collects or stores raw payment card numbers.',
        ],
      },
      {
        heading: '2. How We Use Information',
        paragraphs: [
          'We use your information strictly to deliver and secure the RankSignal service:',
        ],
        bullets: [
          'Authenticate your session, verify your email address, and send 6-digit login security codes (OTPs).',
          'Execute live and scheduled AI visibility prompts for the brands and competitors you configure.',
          'Send onboarding welcome messages, billing confirmations, and daily visibility digests or product updates when enabled in your notification preferences.',
          'Enforce plan allowances and prevent abuse or unauthorized access.',
        ],
      },
      {
        heading: '3. Service Providers & Data Sharing',
        paragraphs: [
          'RankSignal does not sell your personal information or workspace data. We rely on trusted infrastructure providers solely to run the service:',
        ],
        bullets: [
          'Google Firebase (Authentication & Cloud Firestore) for secure login and workspace data storage.',
          'Configured AI inference providers (Google Gemini and core model providers) to evaluate the prompts you submit.',
          'Resend for transactional security codes, welcome notices, and opt-in visibility digests.',
          'Dodo Payments and Lemon Squeezy as Merchant of Record for payment checkout, tax compliance, and subscription management.',
        ],
      },
      {
        heading: '4. Data Retention, Security & Your Rights',
        paragraphs: [
          'All traffic between your browser and RankSignal is encrypted over HTTPS/TLS. Verification passcodes expire automatically, and webhook payloads are cryptographically verified before updating entitlements.',
          'You may update notification settings, remove websites or prompts directly inside Settings, or request full account and workspace deletion anytime by emailing rudrathod.69@gmail.com.',
        ],
      },
    ],
  },
  refund: {
    id: 'refund',
    tabLabel: 'Refund Policy',
    title: 'Refund & Cancellation Policy',
    subtitle:
      'Clear, straightforward cancellation and refund terms for Starter, Growth, and Agency subscriptions.',
    effectiveDate: 'December 16, 2026',
    sections: [
      {
        heading: '1. Cancel Anytime in Self-Serve Billing',
        paragraphs: [
          'You can cancel your RankSignal paid subscription at any time from Settings → Billing using the Customer Billing Portal. When you cancel, your workspace retains full access to paid features until the end of your current monthly or annual billing period, and you will not be charged again.',
        ],
      },
      {
        heading: '2. 14-Day First-Subscription Refund Guarantee',
        paragraphs: [
          'If you purchase a Starter, Growth, or Agency plan for the first time and decide RankSignal is not the right fit, you may request a full 100% refund within 14 calendar days of your initial payment provided less than 20% of that billing period’s monthly AI check allowance has been used.',
        ],
      },
      {
        heading: '3. Renewals, Duplicate Charges & Upgrades',
        paragraphs: [
          'Duplicate charges and verified billing errors are refunded immediately in full upon review.',
          'If an annual or monthly subscription renews unintentionally and no new checks or exports have been run after the renewal date, email rudrathod.69@gmail.com within 7 calendar days of the renewal charge and we will work with our Merchant of Record to issue a refund.',
          'Upgrades apply immediately on a prorated basis where supported by the checkout provider; downgrades take effect at the start of the next billing cycle while preserving your historical visibility reports.',
        ],
      },
      {
        heading: '4. How Refunds Are Processed',
        paragraphs: [
          'Approved refunds are processed through our Merchant of Record (Dodo Payments or Lemon Squeezy) back to your original payment method. Depending on your card issuer or bank, funds typically appear within 5 to 10 business days.',
          'To request a refund or billing adjustment, email rudrathod.69@gmail.com from your workspace email address with your order or invoice reference.',
        ],
      },
    ],
  },
};

const DOC_ORDER: LegalDocId[] = ['terms', 'privacy', 'refund'];

export function LegalView({ activeDoc, onSelectDoc, onBackHome }: LegalViewProps) {
  const doc = LEGAL_DOCUMENTS[activeDoc];

  return (
    <div className="max-w-[920px] mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5A6270] hover:text-[#0D1520] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to home</span>
        </button>

        <nav
          aria-label="Legal documents"
          className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#F2EBE2] border border-[#E6DACB] rounded-xl"
        >
          {DOC_ORDER.map((docId) => {
            const item = LEGAL_DOCUMENTS[docId];
            const selected = docId === activeDoc;
            return (
              <button
                key={docId}
                type="button"
                aria-current={selected ? 'page' : undefined}
                onClick={() => onSelectDoc(docId)}
                className={`px-3.5 py-1.5 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                  selected
                    ? 'bg-[#FFFDFB] text-[#0D1520] shadow-xs'
                    : 'text-[#5A6270] hover:text-[#0D1520]'
                }`}
              >
                {item.tabLabel}
              </button>
            );
          })}
        </nav>
      </div>

      <article className="bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-6 sm:p-10 shadow-[0_2px_12px_rgba(24,18,12,0.03)]">
        <header className="pb-6 border-b border-[#EFE7DE]">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D94A08] mb-2">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            <span>RankSignal Legal &amp; Compliance</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-[-0.025em] text-[#0D1520]">
            {doc.title}
          </h1>
          <p className="mt-2.5 text-sm sm:text-base text-[#4B5563] leading-relaxed max-w-[65ch]">
            {doc.subtitle}
          </p>
          <p className="mt-3 text-xs text-[#6B7280]">
            Last updated: <span className="font-medium text-[#374151]">{doc.effectiveDate}</span> ·
            Entity: <span className="font-medium text-[#374151]">RankSignal Inc.</span>
          </p>
        </header>

        <div className="mt-8 space-y-7">
          {doc.sections.map((section) => (
            <section key={section.heading}>
              <h2 className="font-display text-lg font-bold text-[#0D1520]">
                {section.heading}
              </h2>
              <div className="mt-2.5 space-y-2.5 text-sm text-[#374151] leading-relaxed">
                {section.paragraphs.map((p) => (
                  <p key={p}>{p}</p>
                ))}
              </div>
              {section.bullets && (
                <ul className="mt-3 space-y-2 pl-5 list-disc text-sm text-[#374151] leading-relaxed marker:text-[#FF5A0A]">
                  {section.bullets.map((bullet) => (
                    <li key={bullet}>{bullet}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>

        <footer className="mt-10 pt-6 border-t border-[#EFE7DE] flex flex-wrap items-center justify-between gap-4 text-xs text-[#5A6270]">
          <div className="inline-flex items-center gap-2">
            <Mail className="w-4 h-4 text-[#FF5A0A]" aria-hidden="true" />
            <span>
              Billing or legal questions? Contact{' '}
              <a
                href="mailto:rudrathod.69@gmail.com"
                className="font-semibold text-[#0D1520] hover:text-[#FF5A0A] underline underline-offset-4 decoration-[#D9CBB9]"
              >
                rudrathod.69@gmail.com
              </a>
            </span>
          </div>
          <div className="flex items-center gap-4">
            {DOC_ORDER.filter((id) => id !== activeDoc).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => onSelectDoc(id)}
                className="font-semibold text-[#FF5A0A] hover:text-[#D94A08] cursor-pointer"
              >
                Read {LEGAL_DOCUMENTS[id].tabLabel}
              </button>
            ))}
          </div>
        </footer>
      </article>
    </div>
  );
}
