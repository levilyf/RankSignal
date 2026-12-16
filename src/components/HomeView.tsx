import { useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  FileText,
  Link2,
  Scale,
  TrendingUp,
} from 'lucide-react';
import {
  AppSection,
  AuthRoute,
  FAQ_ITEMS,
  MAIN_VISIBILITY_SERIES,
  PRICING_PLANS,
} from '../data/rankSignalModel';
import { calculatePlanPrice } from '../utils/rankSignalLogic';
import { BrandIcon, SparkleAccentIcon } from './BrandMarks';
import { VisibilityShareCard } from './VisibilityShareCard';

interface HomeViewProps {
  brandName: string;
  onNavigate: (section: AppSection, sourceId?: string) => void;
  onOpenAuth: (route: AuthRoute) => void;
  onOpenAudit: (planName?: string) => void;
}

const TRUSTED_BRANDS = [
  { id: 'google' as const, name: 'Google', showMark: false },
  { id: 'microsoft' as const, name: 'Microsoft', showMark: true },
  { id: 'adobe' as const, name: 'Adobe', showMark: true },
  { id: 'hubspot' as const, name: 'HubSpot', showMark: false },
  { id: 'notion' as const, name: 'Notion', showMark: true },
];

export function HomeView({
  brandName,
  onNavigate,
  onOpenAuth,
  onOpenAudit,
}: HomeViewProps) {
  const [billing, setBilling] = useState<'monthly' | 'annual'>('annual');
  const [openFaqId, setOpenFaqId] = useState<string>(FAQ_ITEMS[0].id);

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-20 sm:pt-14 sm:pb-24">
      {/* Hero Split matching Mockup 2 */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
        <div className="lg:col-span-6 rs-stagger-1">
          <h1 className="font-display text-[clamp(2.5rem,4.5vw,3.85rem)] font-extrabold tracking-[-0.03em] leading-[1.06] text-[#0D1520]">
            See how AI search talks about your brand
          </h1>
          <p className="mt-5 text-lg sm:text-[19px] text-[#4B5563] leading-relaxed max-w-[44ch]">
            Track your visibility in AI search, compare with competitors, and get cited sources.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => onOpenAudit()}
              className="group inline-flex items-center gap-2 px-6 py-3.5 text-base font-semibold text-white bg-[#FF5A0A] hover:bg-[#E84E04] active:scale-[0.98] rounded-xl transition-all duration-150 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF5A0A]"
            >
              <span>Start free audit</span>
              <ArrowRight
                className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </button>
          </div>
        </div>

        {/* Right Preview Card matching Mockup 2 */}
        <div className="lg:col-span-6 rs-stagger-2">
          <VisibilityShareCard
            sharePercent={38}
            trendPp={6}
            series={MAIN_VISIBILITY_SERIES['30d']}
            showCalloutBadge
          >
            <div>
              <div className="flex items-center gap-1.5 text-sm font-semibold text-[#0D1520] mb-3">
                <SparkleAccentIcon className="w-4 h-4" />
                <span>AI Answer Preview</span>
              </div>

              <div className="bg-[#F8F5F1] border border-[#EDE6DD] rounded-xl p-4">
                <p className="text-sm text-[#1F2937] leading-relaxed">
                  {brandName} is a leading platform for AI search visibility intelligence...
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {[
                    { id: 'forbes', label: 'Forbes' },
                    { id: 'techcrunch', label: 'TechCrunch' },
                    { id: 'sel', label: 'Search Engine Land' },
                  ].map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => onNavigate('citations', chip.id)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#1F2937] bg-[#EFEBE5] hover:bg-[#E7DFD5] rounded-full transition-colors cursor-pointer"
                    >
                      <Link2 className="w-3 h-3 text-[#5A6270]" aria-hidden="true" />
                      <span>{chip.label}</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => onNavigate('citations', 'g2')}
                    className="text-xs font-medium text-[#5A6270] hover:text-[#0D1520] px-1.5 py-1 cursor-pointer"
                  >
                    +2 more
                  </button>
                </div>
              </div>
            </div>
          </VisibilityShareCard>
        </div>
      </section>

      {/* Trusted By Strip matching Mockup 2 */}
      <section
        aria-label="Trusted brands"
        className="mt-14 sm:mt-16 py-6 border-y border-[#ECE3D8]/80"
      >
        <div className="flex flex-wrap items-center justify-center lg:justify-between gap-x-6 gap-y-4">
          <span className="text-sm font-medium text-[#4B5563]">
            Trusted by leading brands
          </span>

          <div className="flex flex-wrap items-center justify-center gap-x-7 gap-y-3">
            {TRUSTED_BRANDS.map((brand) => (
              <div
                key={brand.id}
                className="flex items-center gap-2 pl-6 first:pl-0 border-l first:border-l-0 border-[#E5DBD0] text-[#0D1520]"
              >
                {brand.showMark && (
                  <BrandIcon markId={brand.id} className="w-4 h-4 shrink-0" />
                )}
                <span
                  className={`text-lg font-display font-bold tracking-tight ${
                    brand.id === 'google' ? 'font-semibold tracking-normal' : ''
                  }`}
                >
                  {brand.name}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3 Feature Entry Points matching Mockup 2 (each launches directly into the separate Dashboard app) */}
      <section
        id="features"
        className="scroll-mt-20 mt-12 sm:mt-14 grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8 rs-stagger-3"
      >
        <button
          type="button"
          onClick={() => onNavigate('visibility')}
          className="group text-left flex items-start gap-4 p-4 -m-4 rounded-2xl hover:bg-[#FFFDFB] hover:-translate-y-0.5 hover:shadow-[0_4px_14px_rgba(24,18,12,0.05)] active:translate-y-0 transition-all duration-150 cursor-pointer"
        >
          <div className="w-12 h-12 rounded-2xl bg-[#FCEFE4] border border-[#F6DEC9] flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105">
            <TrendingUp className="w-5 h-5 text-[#FF5A0A]" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-[#0D1520] group-hover:text-[#FF5A0A] transition-colors">
              Visibility tracking
            </h2>
            <p className="mt-1 text-sm text-[#4B5563] leading-relaxed">
              See your share of AI search with real-time data.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('competitors')}
          className="group text-left flex items-start gap-4 p-4 -m-4 rounded-2xl hover:bg-[#FFFDFB] hover:-translate-y-0.5 hover:shadow-[0_4px_14px_rgba(24,18,12,0.05)] active:translate-y-0 transition-all duration-150 cursor-pointer"
        >
          <div className="w-12 h-12 rounded-2xl bg-[#EEF1F6] border border-[#DFE5EE] flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105">
            <Scale className="w-5 h-5 text-[#134385]" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-[#0D1520] group-hover:text-[#134385] transition-colors">
              Competitor comparison
            </h2>
            <p className="mt-1 text-sm text-[#4B5563] leading-relaxed">
              Understand how you stack up against competitors.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('citations', 'g2')}
          className="group text-left flex items-start gap-4 p-4 -m-4 rounded-2xl hover:bg-[#FFFDFB] hover:-translate-y-0.5 hover:shadow-[0_4px_14px_rgba(24,18,12,0.05)] active:translate-y-0 transition-all duration-150 cursor-pointer"
        >
          <div className="w-12 h-12 rounded-2xl bg-[#EEF1F6] border border-[#DFE5EE] flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105">
            <FileText className="w-5 h-5 text-[#134385]" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-[#0D1520] group-hover:text-[#134385] transition-colors">
              Source citations
            </h2>
            <p className="mt-1 text-sm text-[#4B5563] leading-relaxed">
              Discover where your brand appears in AI answers.
            </p>
          </div>
        </button>
      </section>

      {/* How it works + Direct bridge into the separate Dashboard workspace */}
      <section
        id="how-it-works"
        className="scroll-mt-20 mt-20 pt-16 border-t border-[#ECE3D8]"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div className="max-w-xl">
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-[-0.025em] text-[#0D1520]">
              From raw AI answers to measurable growth
            </h2>
            <p className="mt-2.5 text-base text-[#4B5563]">
              RankSignal runs scheduled unpersonalized prompts across leading AI engines and shows your team exactly what to improve next.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('overview')}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#0D1520] bg-[#FFFDFB] border border-[#E5DBD0] hover:bg-[#F6EFE7] rounded-xl transition-colors whitespace-nowrap self-start md:self-auto cursor-pointer"
          >
            <span>Explore demo dashboard</span>
            <ArrowRight className="w-4 h-4 text-[#FF5A0A]" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              step: '01.',
              title: 'Track commercial prompts',
              body: 'Monitor how ChatGPT, Perplexity, Claude, and Gemini answer high-intent buying and comparison queries every day.',
            },
            {
              step: '02.',
              title: 'Spot competitor displacements',
              body: 'See the exact prompts where rivals outrank your brand, how much share they hold, and which claims drive their lead.',
            },
            {
              step: '03.',
              title: 'Win high-authority citations',
              body: 'Follow prioritized source insights across G2, Forbes, TechCrunch, and industry guides to earn more AI recommendations.',
            },
          ].map((item) => (
            <article
              key={item.step}
              className="bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-6"
            >
              <div className="font-mono text-xs font-semibold text-[#FF5A0A] mb-2">
                {item.step}
              </div>
              <h3 className="font-display text-lg font-bold text-[#0D1520]">
                {item.title}
              </h3>
              <p className="mt-2 text-sm text-[#4B5563] leading-relaxed">
                {item.body}
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* Pricing Section in matching warm cream / orange / charcoal design */}
      <section
        id="pricing"
        className="scroll-mt-20 mt-20 pt-16 border-t border-[#ECE3D8]"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-[-0.025em] text-[#0D1520]">
              Simple pricing as you grow
            </h2>
            <p className="mt-2 text-base text-[#4B5563]">
              Start with a free brand audit and upgrade when your team is ready for daily tracking.
            </p>
          </div>

          <div
            role="group"
            aria-label="Billing frequency"
            className="inline-flex items-center gap-1 p-1 bg-[#F2EAE1] rounded-xl self-start md:self-auto"
          >
            <button
              type="button"
              onClick={() => setBilling('monthly')}
              aria-pressed={billing === 'monthly'}
              className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                billing === 'monthly'
                  ? 'bg-white text-[#0D1520] shadow-xs'
                  : 'text-[#5A6270] hover:text-[#0D1520]'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBilling('annual')}
              aria-pressed={billing === 'annual'}
              className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                billing === 'annual'
                  ? 'bg-white text-[#0D1520] shadow-xs'
                  : 'text-[#5A6270] hover:text-[#0D1520]'
              }`}
            >
              Annual · Save 15%
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
          {PRICING_PLANS.map((plan) => {
            const isFree = plan.monthlyPrice === 0;
            const price = calculatePlanPrice(plan.monthlyPrice, billing);
            return (
              <div
                key={plan.id}
                className={`bg-[#FFFDFB] rounded-2xl p-5 sm:p-6 flex flex-col justify-between transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[0_6px_18px_rgba(24,18,12,0.05)] ${
                  plan.featured
                    ? 'border-2 border-[#FF5A0A] shadow-[0_2px_10px_rgba(255,90,10,0.08)]'
                    : 'border border-[#EDE4DA]'
                }`}
              >
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="font-display text-xl font-bold text-[#0D1520]">
                      {plan.name}
                    </h3>
                    {plan.featured && (
                      <span className="text-xs font-semibold text-[#D94A08] bg-[#FCEEE2] px-2.5 py-0.5 rounded-full whitespace-nowrap">
                        Most popular
                      </span>
                    )}
                    {isFree && (
                      <span className="text-xs font-semibold text-[#4B5563] bg-[#F2EAE1] px-2.5 py-0.5 rounded-full whitespace-nowrap">
                        Capped
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[#5A6270] min-h-[2rem]">{plan.audience}</p>

                  <div className="mt-5 pb-5 border-b border-[#EFE7DE]">
                    <div className="flex items-baseline gap-1.5">
                      <span
                        data-testid={`plan-price-${plan.id}`}
                        className="font-display text-4xl font-extrabold text-[#0D1520] tabular-nums"
                      >
                        ${price}
                      </span>
                      <span className="text-sm text-[#5A6270]">
                        {isFree ? '/ forever' : '/ month'}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-[#6B7280] tabular-nums">
                      {isFree
                        ? 'No credit card · Manual checks only'
                        : billing === 'annual' && price !== null
                          ? `Billed annually ($${(price * 12).toLocaleString()}/yr)`
                          : 'Billed monthly · Cancel anytime'}
                    </p>
                  </div>

                  <p className="mt-4 text-xs sm:text-sm text-[#4B5563] leading-relaxed">
                    {plan.description}
                  </p>

                  <dl className="mt-5 divide-y divide-[#F2EAE1] text-xs">
                    {plan.limits.map((lim) => (
                      <div
                        key={lim.label}
                        className="py-2.5 flex items-baseline justify-between gap-3"
                      >
                        <dt className="text-[#5A6270]">{lim.label}</dt>
                        <dd className="font-semibold text-[#0D1520] text-right tabular-nums">
                          {lim.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className={`group mt-7 w-full inline-flex items-center justify-center gap-1.5 px-4 py-3 text-sm font-semibold rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer ${
                    plan.featured
                      ? 'bg-[#FF5A0A] hover:bg-[#E84E04] text-white'
                      : 'bg-[#F5ECE3] hover:bg-[#ECE0D3] text-[#0D1520]'
                  }`}
                >
                  <span>{plan.ctaLabel}</span>
                  <ArrowRight
                    className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </button>
              </div>
            );
          })}
        </div>

        <p className="mt-6 text-xs text-[#5A6270]">
          Free accounts include 15 manual NVIDIA NIM checks per month (Nemotron, MiniMax & DeepSeek R1) with no background runs. Paid plans unlock web-grounded Gemini Search and scheduled multi-engine tracking with predictable monthly allowances.
        </p>
      </section>

      {/* FAQ Section in matching warm cream & charcoal design */}
      <section
        id="faq"
        className="scroll-mt-20 mt-20 pt-16 border-t border-[#ECE3D8]"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          <div className="lg:col-span-4">
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-[-0.025em] text-[#0D1520]">
              Frequently asked questions
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#4B5563] leading-relaxed">
              Clear answers on AI search monitoring, demo workspace data, and multi-client agency plans.
            </p>
            <button
              type="button"
              onClick={() => onOpenAudit('Questions before starting')}
              className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#FF5A0A] hover:text-[#D94A08] cursor-pointer"
            >
              <span>Request a tailored brand audit</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="lg:col-span-8 bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl divide-y divide-[#F0E8DE] overflow-hidden">
            {FAQ_ITEMS.map((item) => {
              const isOpen = openFaqId === item.id;
              return (
                <div key={item.id}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqId(isOpen ? '' : item.id)}
                    className="w-full px-6 py-5 text-left flex items-center justify-between gap-4 hover:bg-[#FAF6F0]/70 transition-colors cursor-pointer"
                  >
                    <span className="font-display text-base font-bold text-[#0D1520]">
                      {item.question}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#5A6270] shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-[#FF5A0A]' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen && (
                    <div className="rs-view-enter px-6 pb-5 text-sm text-[#4B5563] leading-relaxed">
                      {item.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
