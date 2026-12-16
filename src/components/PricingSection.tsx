import { useState } from 'react';
import { PRICING_TIERS } from '../data/rankSignalData';
import { calculateTierPrice } from '../utils/analytics';

interface PricingSectionProps {
  onSelectPlan: (planName: string, billingCycle: 'monthly' | 'annual') => void;
}

export function PricingSection({ onSelectPlan }: PricingSectionProps) {
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('annual');

  return (
    <section id="pricing" className="scroll-mt-20 py-20 sm:py-24 border-t border-slate-200/80">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
          <div className="max-w-xl">
            <p className="text-sm font-medium text-[#1D4ED8] mb-2">Pricing</p>
            <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight text-[#0B1220]">
              Predictable plans sized by daily prompt volume
            </h2>
            <p className="mt-3 text-base text-slate-600">
              Every plan includes daily historical tracking, verbatim answer snapshots, and full source citation exports.
            </p>
          </div>

          {/* Billing cadence segmented control (lives in pricing section, never in top bar) */}
          <div
            role="group"
            aria-label="Billing cadence"
            className="inline-flex items-center gap-1 p-1 bg-slate-200/75 rounded-lg self-start md:self-auto"
          >
            <button
              type="button"
              onClick={() => setBillingCycle('monthly')}
              aria-pressed={billingCycle === 'monthly'}
              className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                billingCycle === 'monthly'
                  ? 'bg-white text-[#0B1220] shadow-xs'
                  : 'text-slate-600 hover:text-[#0B1220]'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('annual')}
              aria-pressed={billingCycle === 'annual'}
              className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                billingCycle === 'annual'
                  ? 'bg-white text-[#0B1220] shadow-xs'
                  : 'text-slate-600 hover:text-[#0B1220]'
              }`}
            >
              Annual · Save 20%
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
          {PRICING_TIERS.map((tier) => {
            const effectivePrice = calculateTierPrice(tier.monthlyPrice, billingCycle);
            return (
              <div
                key={tier.id}
                className={`bg-white rounded-xl p-6 sm:p-8 flex flex-col justify-between ${
                  tier.featured
                    ? 'border-2 border-[#1D4ED8]'
                    : 'border border-slate-200'
                }`}
              >
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-xl font-semibold text-[#0B1220]">{tier.name}</h3>
                    {tier.featured && (
                      <span className="text-xs font-semibold text-[#1D4ED8]">
                        Most Popular
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{tier.audience}</p>

                  <div className="mt-6 pb-6 border-b border-slate-200">
                    {effectivePrice !== null ? (
                      <div className="flex items-baseline gap-1.5">
                        <span
                          data-testid={`price-${tier.id}`}
                          className="text-3xl sm:text-4xl font-mono font-semibold tabular-nums text-[#0B1220]"
                        >
                          ${effectivePrice}
                        </span>
                        <span className="text-sm text-slate-500">/ month</span>
                      </div>
                    ) : (
                      <div
                        data-testid={`price-${tier.id}`}
                        className="text-3xl sm:text-4xl font-display font-semibold text-[#0B1220]"
                      >
                        Custom
                      </div>
                    )}
                    <p className="mt-1.5 text-xs text-slate-500">
                      {effectivePrice !== null
                        ? billingCycle === 'annual'
                          ? 'Billed annually · 20% savings applied'
                          : 'Billed monthly · cancel anytime'
                        : 'Annual enterprise agreement & custom SLA'}
                    </p>
                  </div>

                  <p className="mt-5 text-sm text-slate-600 leading-relaxed">
                    {tier.description}
                  </p>

                  {/* Concrete numeric limits table instead of vague checkmark rows */}
                  <dl className="mt-6 divide-y divide-slate-100 text-xs">
                    {tier.limits.map((limit) => (
                      <div
                        key={limit.label}
                        className="py-2.5 flex items-baseline justify-between gap-3"
                      >
                        <dt className="text-slate-500">{limit.label}</dt>
                        <dd className="font-mono font-medium text-[#0B1220] text-right">
                          {limit.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>

                <div className="mt-8">
                  <button
                    type="button"
                    onClick={() => onSelectPlan(tier.name, billingCycle)}
                    className={`w-full px-4 py-2.5 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      tier.featured
                        ? 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white'
                        : 'bg-slate-100 hover:bg-slate-200/80 text-[#0B1220]'
                    }`}
                  >
                    {tier.ctaLabel}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
