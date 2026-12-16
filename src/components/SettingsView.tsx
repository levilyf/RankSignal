import { FormEvent, useEffect, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Building2,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Globe,
  Loader2,
  Plus,
  ShieldCheck,
  Trash2,
  User,
  Users,
} from 'lucide-react';
import {
  PRICING_PLANS,
  PricingPlan,
  TeamMember,
  TrackedWebsite,
  WorkspaceUser,
} from '../data/rankSignalModel';
import type { BillingProviderId, BillingStatusResponse } from '../lib/apiClient';
import {
  calculatePlanPrice,
  isValidAuditDomain,
  normalizeAuditDomain,
} from '../utils/rankSignalLogic';

interface SettingsViewProps {
  user: WorkspaceUser;
  websites: TrackedWebsite[];
  team: TeamMember[];
  isCloudAccount?: boolean;
  billingStatus?: BillingStatusResponse | null;
  billingBusyPlan?: PricingPlan['id'] | null;
  billingPortalLoading?: boolean;
  billingError?: string;
  billingReturnBanner?: string;
  initialTab?: SettingsTab;
  onStartCheckout?: (
    provider: BillingProviderId,
    planId: Exclude<PricingPlan['id'], 'free'>
  ) => Promise<void>;
  onOpenBillingPortal?: () => Promise<void>;
  onRefreshBillingStatus?: () => Promise<void>;
  onUpdateUser: (patch: Partial<WorkspaceUser>) => void;
  onAddWebsite: (brandName: string, domain: string, industry: string) => void;
  onRemoveWebsite: (id: string) => void;
  onInviteMember: (name: string, email: string, role: TeamMember['role']) => void;
  onRemoveMember: (id: string) => void;
  onResetDemoWorkspace: () => void;
}

export type SettingsTab =
  | 'profile'
  | 'workspace'
  | 'websites'
  | 'billing'
  | 'notifications'
  | 'team';

const TABS: { id: SettingsTab; label: string; icon: typeof User }[] = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'workspace', label: 'Workspace', icon: Building2 },
  { id: 'websites', label: 'Tracked websites', icon: Globe },
  { id: 'billing', label: 'Subscription & billing', icon: CreditCard },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'team', label: 'Team members', icon: Users },
];

export function SettingsView({
  user,
  websites,
  team,
  isCloudAccount = false,
  billingStatus = null,
  billingBusyPlan = null,
  billingPortalLoading = false,
  billingError = '',
  billingReturnBanner = '',
  initialTab,
  onStartCheckout,
  onOpenBillingPortal,
  onRefreshBillingStatus,
  onUpdateUser,
  onAddWebsite,
  onRemoveWebsite,
  onInviteMember,
  onRemoveMember,
  onResetDemoWorkspace,
}: SettingsViewProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab ?? 'profile');
  const [savedNotice, setSavedNotice] = useState('');
  const [selectedProvider, setSelectedProvider] = useState<BillingProviderId>('dodo');

  // Profile & workspace controlled fields
  const [nameInput, setNameInput] = useState(user.name);
  const [roleInput, setRoleInput] = useState(user.role);
  const [workspaceNameInput, setWorkspaceNameInput] = useState(user.workspaceName);

  // Add website form
  const [newBrand, setNewBrand] = useState('');
  const [newDomain, setNewDomain] = useState('');
  const [siteError, setSiteError] = useState('');

  // Invite team member
  const [memberName, setMemberName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState<TeamMember['role']>('Analyst');

  // Notifications
  const [notifPrefs, setNotifPrefs] = useState({
    weeklyDigest: true,
    displacementAlerts: true,
    newCitations: true,
    productUpdates: false,
  });

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  useEffect(() => {
    if (billingStatus?.entitlement?.provider) {
      setSelectedProvider(billingStatus.entitlement.provider);
    } else if (
      billingStatus?.providers &&
      !billingStatus.providers.dodo.configured &&
      billingStatus.providers.lemon_squeezy.configured
    ) {
      setSelectedProvider('lemon_squeezy');
    }
  }, [billingStatus]);

  const effectivePlanId = isCloudAccount
    ? billingStatus?.entitlement?.planId ?? user.planId
    : user.planId;
  const activePlan =
    PRICING_PLANS.find((p) => p.id === effectivePlanId) ?? PRICING_PLANS[0];
  const atWebsiteCap = websites.length >= activePlan.maxWebsites;

  const flashSaved = (msg: string) => {
    setSavedNotice(msg);
    window.setTimeout(() => setSavedNotice(''), 2800);
  };

  const handleSaveProfile = (e: FormEvent) => {
    e.preventDefault();
    onUpdateUser({ name: nameInput.trim() || user.name, role: roleInput.trim() || user.role });
    flashSaved(isCloudAccount ? 'Profile saved to cloud workspace.' : 'Profile preferences saved locally.');
  };

  const handleSaveWorkspace = (e: FormEvent) => {
    e.preventDefault();
    onUpdateUser({ workspaceName: workspaceNameInput.trim() || user.workspaceName });
    flashSaved('Workspace settings updated.');
  };

  const handleAddSite = (e: FormEvent) => {
    e.preventDefault();
    if (atWebsiteCap) {
      setSiteError(
        `You reached the ${activePlan.maxWebsites}-website limit on your ${activePlan.name} plan. Upgrade in Billing to track additional domains.`
      );
      return;
    }
    const cleaned = normalizeAuditDomain(newDomain);
    if (newBrand.trim().length < 2 || !isValidAuditDomain(cleaned)) {
      setSiteError('Enter a valid brand name and domain (e.g. acme.com).');
      return;
    }
    setSiteError('');
    onAddWebsite(newBrand.trim(), cleaned, 'B2B SaaS');
    setNewBrand('');
    setNewDomain('');
    flashSaved(`Added ${cleaned} to tracked websites.`);
  };

  const handleInvite = (e: FormEvent) => {
    e.preventDefault();
    if (!memberName.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(memberEmail.trim())) {
      return;
    }
    onInviteMember(memberName.trim(), memberEmail.trim(), memberRole);
    setMemberName('');
    setMemberEmail('');
    flashSaved('Team roster updated.');
  };

  const handlePlanAction = async (planId: PricingPlan['id']) => {
    if (!isCloudAccount) {
      onUpdateUser({ planId });
      flashSaved(`Switched demo preview to ${planId.toUpperCase()}.`);
      return;
    }

    if (planId === 'free') {
      if (billingStatus?.entitlement?.provider && onOpenBillingPortal) {
        await onOpenBillingPortal();
      }
      return;
    }

    if (onStartCheckout) {
      await onStartCheckout(selectedProvider, planId);
    }
  };

  const usageUsed = billingStatus?.usage?.used ?? 0;
  const usageLimit = billingStatus?.usage?.limit ?? activePlan.monthlyAnswers;
  const usagePct = usageLimit > 0 ? Math.min(100, Math.round((usageUsed / usageLimit) * 100)) : 0;

  return (
    <div className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 pt-7 pb-16 space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-[-0.03em] text-[#0D1520]">
          Workspace Settings
        </h1>
        <p className="mt-1 text-sm text-[#4B5563]">
          Manage your profile, tracked websites, subscription plan, alerts, and team access.
        </p>
      </div>

      {savedNotice && (
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3.5 py-2 rounded-xl">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>{savedNotice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Settings sub-navigation */}
        <nav
          aria-label="Settings sections"
          className="lg:col-span-3 bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-2 flex lg:flex-col gap-1 overflow-x-auto"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2.5 px-3 py-2.5 text-xs sm:text-sm rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#FCEEE2] text-[#0D1520] font-semibold'
                    : 'text-[#4B5563] font-medium hover:text-[#0D1520] hover:bg-[#FAF5EF]'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${active ? 'text-[#FF5A0A]' : 'text-[#6B7280]'}`}
                />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Active Settings Content Panel */}
        <div
          key={activeTab}
          className="rs-view-enter lg:col-span-9 bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-6 sm:p-7"
        >
          {activeTab === 'profile' && (
            <form onSubmit={handleSaveProfile} className="space-y-5 max-w-lg">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0D1520]">Profile details</h2>
                <p className="mt-0.5 text-xs text-[#5A6270]">
                  Personal information displayed across reports and workspace activity.
                </p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1.5">Full name</label>
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1.5">Work email</label>
                <input
                  type="email"
                  value={user.email}
                  disabled
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF5EF] border border-[#EDE4DA] text-[#6B7280] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1.5">Role / title</label>
                <input
                  type="text"
                  value={roleInput}
                  onChange={(e) => setRoleInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
                />
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 text-sm font-semibold text-white bg-[#FF5A0A] hover:bg-[#E84E04] rounded-xl cursor-pointer"
              >
                Save profile
              </button>
            </form>
          )}

          {activeTab === 'workspace' && (
            <div className="space-y-6 max-w-lg">
              <form onSubmit={handleSaveWorkspace} className="space-y-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#0D1520]">
                    Workspace management
                  </h2>
                  <p className="mt-0.5 text-xs text-[#5A6270]">
                    Configure your organization display name and workspace preferences.
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1.5">
                    Workspace name
                  </label>
                  <input
                    type="text"
                    value={workspaceNameInput}
                    onChange={(e) => setWorkspaceNameInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
                  />
                </div>
                <button
                  type="submit"
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-[#FF5A0A] hover:bg-[#E84E04] rounded-xl cursor-pointer"
                >
                  Save workspace
                </button>
              </form>

              <div className="pt-5 border-t border-[#F0E8DE]">
                <h3 className="text-sm font-bold text-[#0D1520]">Reset workspace profile</h3>
                <p className="mt-1 text-xs text-[#5A6270]">
                  {isCloudAccount
                    ? 'Restore default display name and workspace title without changing your subscription plan.'
                    : 'Restore default RankSignal demonstration websites, prompts, competitors, and team members.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onResetDemoWorkspace();
                    flashSaved('Workspace defaults restored.');
                  }}
                  className="mt-3 px-4 py-2 text-xs font-semibold text-[#0D1520] bg-[#F5ECE3] hover:bg-[#ECE0D3] rounded-xl cursor-pointer"
                >
                  Restore defaults
                </button>
              </div>
            </div>
          )}

          {activeTab === 'websites' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#0D1520]">
                    Tracked websites
                  </h2>
                  <p className="mt-0.5 text-xs text-[#5A6270]">
                    Using {websites.length} of {activePlan.maxWebsites} websites on your{' '}
                    {activePlan.name} plan.
                  </p>
                </div>
              </div>

              <form onSubmit={handleAddSite} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={newBrand}
                  onChange={(e) => setNewBrand(e.target.value)}
                  placeholder="Brand name"
                  className="px-3.5 py-2 text-sm bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
                />
                <input
                  type="text"
                  value={newDomain}
                  onChange={(e) => setNewDomain(e.target.value)}
                  placeholder="domain.com"
                  className="px-3.5 py-2 text-sm bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
                />
                <button
                  type="submit"
                  disabled={atWebsiteCap}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#FF5A0A] hover:bg-[#E84E04] disabled:opacity-50 disabled:cursor-not-allowed rounded-xl cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{atWebsiteCap ? 'Plan cap reached' : 'Add website'}</span>
                </button>
              </form>
              {atWebsiteCap && !siteError && (
                <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[#FDF2E9] border border-[#F5D3B8] text-xs text-[#9A4212]">
                  <span>
                    Website cap reached ({websites.length} / {activePlan.maxWebsites} on{' '}
                    {activePlan.name}). Upgrade to track additional domains.
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveTab('billing')}
                    className="font-semibold text-[#D94A08] hover:underline cursor-pointer"
                  >
                    View plans →
                  </button>
                </div>
              )}
              {siteError && <p className="text-xs text-red-700">{siteError}</p>}

              <div className="divide-y divide-[#F0E8DE] border border-[#EDE4DA] rounded-xl overflow-hidden">
                {websites.map((site) => (
                  <div
                    key={site.id}
                    className="p-4 flex items-center justify-between gap-3 bg-white"
                  >
                    <div>
                      <div className="text-sm font-bold text-[#0D1520]">{site.brandName}</div>
                      <div className="text-xs text-[#5A6270]">
                        {site.domain} · Added {site.addedAt}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
                        {site.status}
                      </span>
                      {websites.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onRemoveWebsite(site.id)}
                          aria-label={`Remove ${site.domain}`}
                          className="text-[#6B7280] hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'billing' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#0D1520]">
                    Subscription &amp; billing
                  </h2>
                  <p className="mt-0.5 text-xs text-[#5A6270]">
                    Current plan: <strong className="text-[#0D1520]">{activePlan.name}</strong> (
                    {user.billingCycle} billing
                    {isCloudAccount
                      ? ` · ${billingStatus?.entitlement?.status ?? 'free'}`
                      : ' · demo preview mode'}
                    ).
                  </p>
                </div>

                <div className="inline-flex items-center gap-1 p-1 bg-[#F2EAE1] rounded-xl">
                  {(['monthly', 'annual'] as const).map((cycle) => (
                    <button
                      key={cycle}
                      type="button"
                      onClick={() => onUpdateUser({ billingCycle: cycle })}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg capitalize cursor-pointer ${
                        user.billingCycle === cycle
                          ? 'bg-white text-[#0D1520] shadow-xs'
                          : 'text-[#5A6270]'
                      }`}
                    >
                      {cycle === 'annual' ? 'Annual (-15%)' : 'Monthly'}
                    </button>
                  ))}
                </div>
              </div>

              {billingReturnBanner && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-3">
                  <span>{billingReturnBanner}</span>
                  {onRefreshBillingStatus && (
                    <button
                      type="button"
                      onClick={() => void onRefreshBillingStatus()}
                      className="font-semibold text-emerald-800 underline cursor-pointer shrink-0"
                    >
                      Refresh status
                    </button>
                  )}
                </div>
              )}

              {billingError && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{billingError}</span>
                </div>
              )}

              {/* Server-enforced usage + Checkout Provider Selector */}
              {isCloudAccount ? (
                <div className="p-4 rounded-xl bg-[#FAF5EF] border border-[#EDE4DA] space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#0D1520]">
                        <ShieldCheck className="w-4 h-4 text-[#FF5A0A]" />
                        <span>Monthly live check quota</span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#5A6270]">
                        <strong className="text-[#0D1520] tabular-nums">{usageUsed}</strong> of{' '}
                        <strong className="text-[#0D1520] tabular-nums">{usageLimit}</strong>{' '}
                        checks used this month on {activePlan.name}.
                      </p>
                    </div>

                    {effectivePlanId !== 'free' &&
                      billingStatus?.entitlement?.provider &&
                      onOpenBillingPortal && (
                        <button
                          type="button"
                          disabled={billingPortalLoading}
                          onClick={() => void onOpenBillingPortal()}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0D1520] bg-white border border-[#E5DBD0] hover:bg-[#FAF6F0] rounded-xl cursor-pointer"
                        >
                          {billingPortalLoading ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <ExternalLink className="w-3.5 h-3.5" />
                          )}
                          <span>Manage subscription &amp; invoices</span>
                        </button>
                      )}
                  </div>

                  <div className="h-2 rounded-full bg-[#EAE0D5] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#FF5A0A] transition-all"
                      style={{ width: `${usagePct}%` }}
                    />
                  </div>

                  <div className="pt-2 border-t border-[#EAE0D5] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-[#0D1520]">
                        Checkout provider (Merchant of Record)
                      </div>
                      <div className="text-[11px] text-[#5A6270]">
                        Choose Dodo Payments or Lemon Squeezy for global tax-handled checkout.
                      </div>
                    </div>

                    <div className="inline-flex items-center gap-1 p-1 bg-white border border-[#E5DBD0] rounded-xl self-start">
                      <button
                        type="button"
                        onClick={() => setSelectedProvider('dodo')}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                          selectedProvider === 'dodo'
                            ? 'bg-[#0D1520] text-white'
                            : 'text-[#4B5563] hover:text-[#0D1520]'
                        }`}
                      >
                        Dodo Payments
                        {billingStatus?.providers?.dodo?.configured ? ' · Ready' : ''}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedProvider('lemon_squeezy')}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                          selectedProvider === 'lemon_squeezy'
                            ? 'bg-[#0D1520] text-white'
                            : 'text-[#4B5563] hover:text-[#0D1520]'
                        }`}
                      >
                        Lemon Squeezy
                        {billingStatus?.providers?.lemon_squeezy?.configured ? ' · Ready' : ''}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-[#FAF5EF] border border-[#EDE4DA] text-xs text-[#5A6270]">
                  You are exploring the local <strong>Demo Workspace</strong>. Plan switching below
                  previews tier layouts locally—sign in with Google or email to start a real Dodo
                  Payments or Lemon Squeezy checkout.
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {PRICING_PLANS.map((plan) => {
                  const isCurrent = plan.id === effectivePlanId;
                  const isFree = plan.monthlyPrice === 0;
                  const price = calculatePlanPrice(plan.monthlyPrice, user.billingCycle);
                  const isBusy = billingBusyPlan === plan.id;
                  const disableFreeButton = isCurrent || (isCloudAccount && isFree && !billingStatus?.entitlement?.provider);

                  return (
                    <div
                      key={plan.id}
                      className={`p-4 rounded-xl border flex flex-col justify-between ${
                        isCurrent
                          ? 'bg-[#FDF2E9] border-[#FF5A0A]'
                          : 'bg-white border-[#EDE4DA]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display font-bold text-[#0D1520]">
                            {plan.name}
                          </span>
                          {isCurrent && (
                            <span className="text-[11px] font-semibold text-[#D94A08]">
                              Current
                            </span>
                          )}
                        </div>
                        <div className="mt-2 font-display text-2xl font-extrabold text-[#0D1520] tabular-nums">
                          ${price}
                          <span className="text-xs font-normal text-[#5A6270]">
                            {isFree ? ' / forever' : ' / mo'}
                          </span>
                        </div>
                        <div className="mt-2 text-xs text-[#5A6270] space-y-0.5">
                          <div>
                            {plan.maxWebsites} {plan.maxWebsites === 1 ? 'website' : 'websites'} ·{' '}
                            {plan.maxPrompts} prompts
                          </div>
                          <div className="text-[11px] text-[#6B7280]">
                            {isFree
                              ? `${plan.monthlyAnswers} manual checks / mo`
                              : plan.cadenceLabel}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={disableFreeButton || billingBusyPlan !== null}
                        onClick={() => void handlePlanAction(plan.id)}
                        className={`mt-4 w-full py-2 text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors ${
                          isCurrent
                            ? 'bg-[#FCE5D2] text-[#9A4212] cursor-default'
                            : disableFreeButton
                            ? 'bg-[#F2EAE1] text-[#6B7280] cursor-not-allowed'
                            : 'bg-[#0D1520] hover:bg-[#1E293B] text-white cursor-pointer disabled:opacity-60'
                        }`}
                      >
                        {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>
                          {isCurrent
                            ? 'Active plan'
                            : isFree
                            ? isCloudAccount
                              ? billingStatus?.entitlement?.provider
                                ? 'Manage / Cancel in Portal'
                                : 'Default free tier'
                              : 'Switch to Free'
                            : isCloudAccount
                            ? `Upgrade via ${
                                selectedProvider === 'dodo' ? 'Dodo' : 'Lemon Squeezy'
                              }`
                            : `Switch to ${plan.name}`}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'notifications' && (
            <div className="space-y-5 max-w-xl">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0D1520]">
                  Notification preferences
                </h2>
                <p className="mt-0.5 text-xs text-[#5A6270]">
                  Choose which AI visibility alerts are sent to {user.email}.
                </p>
              </div>

              <div className="divide-y divide-[#F0E8DE]">
                {[
                  {
                    key: 'weeklyDigest' as const,
                    title: 'Weekly visibility digest',
                    desc: 'Executive summary of visibility share, mention rate, and top movements every Monday.',
                  },
                  {
                    key: 'displacementAlerts' as const,
                    title: 'Competitor displacement alerts',
                    desc: 'Notify when a rival overtakes your brand on a tracked high-intent prompt.',
                  },
                  {
                    key: 'newCitations' as const,
                    title: 'New high-authority citations',
                    desc: 'Alert when AI engines cite new pages on G2, Forbes, TechCrunch, or industry publications.',
                  },
                  {
                    key: 'productUpdates' as const,
                    title: 'Engine coverage & changelog',
                    desc: 'Updates on newly supported AI search engines and citation parsing models.',
                  },
                ].map((item) => (
                  <label
                    key={item.key}
                    className="py-4 first:pt-1 flex items-start justify-between gap-4 cursor-pointer"
                  >
                    <div>
                      <div className="text-sm font-semibold text-[#0D1520]">{item.title}</div>
                      <div className="mt-0.5 text-xs text-[#5A6270]">{item.desc}</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={notifPrefs[item.key]}
                      onChange={(e) => {
                        setNotifPrefs((prev) => ({ ...prev, [item.key]: e.target.checked }));
                        flashSaved('Notification preference updated.');
                      }}
                      className="mt-1 w-4 h-4 accent-[#FF5A0A] cursor-pointer"
                    />
                  </label>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'team' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0D1520]">Team members</h2>
                <p className="mt-0.5 text-xs text-[#5A6270]">
                  Invite SEO specialists, brand marketers, or agency clients to view reports.
                </p>
              </div>

              <form onSubmit={handleInvite} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <input
                  type="text"
                  value={memberName}
                  onChange={(e) => setMemberName(e.target.value)}
                  placeholder="Full name"
                  className="sm:col-span-4 px-3 py-2 text-sm bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
                />
                <input
                  type="email"
                  value={memberEmail}
                  onChange={(e) => setMemberEmail(e.target.value)}
                  placeholder="teammate@company.com"
                  className="sm:col-span-4 px-3 py-2 text-sm bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
                />
                <select
                  aria-label="Member role"
                  value={memberRole}
                  onChange={(e) => setMemberRole(e.target.value as TeamMember['role'])}
                  className="sm:col-span-2 px-3 py-2 text-sm bg-white border border-[#E5DBD0] rounded-xl"
                >
                  <option value="Admin">Admin</option>
                  <option value="Analyst">Analyst</option>
                  <option value="Viewer">Viewer</option>
                </select>
                <button
                  type="submit"
                  className="sm:col-span-2 px-3 py-2 text-sm font-semibold text-white bg-[#FF5A0A] hover:bg-[#E84E04] rounded-xl cursor-pointer"
                >
                  Invite
                </button>
              </form>

              <div className="divide-y divide-[#F0E8DE] border border-[#EDE4DA] rounded-xl overflow-hidden">
                {team.map((member) => (
                  <div
                    key={member.id}
                    className="p-4 bg-white flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#0D1520] truncate">
                        {member.name}
                      </div>
                      <div className="text-xs text-[#5A6270] truncate">{member.email}</div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-xs font-semibold text-[#374151] bg-[#F5EFE8] px-2.5 py-0.5 rounded-full">
                        {member.role}
                      </span>
                      <span
                        className={`text-xs font-medium ${
                          member.status === 'Active' ? 'text-emerald-700' : 'text-[#6B7280]'
                        }`}
                      >
                        {member.status}
                      </span>
                      {member.role !== 'Owner' && (
                        <button
                          type="button"
                          onClick={() => onRemoveMember(member.id)}
                          aria-label={`Remove ${member.name}`}
                          className="text-[#6B7280] hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
