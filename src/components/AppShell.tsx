import { ReactNode, useState } from 'react';
import {
  BarChart3,
  ChevronDown,
  Cloud,
  Eye,
  FileBarChart2,
  Globe,
  LayoutDashboard,
  Link2,
  LogIn,
  LogOut,
  MessageSquareText,
  MoreHorizontal,
  Plus,
  Scale,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  AppSection,
  PRICING_PLANS,
  TrackedWebsite,
  WorkspaceUser,
} from '../data/rankSignalModel';
import { RankSignalLogoMark } from './BrandMarks';

interface AppShellProps {
  activeSection: AppSection;
  onSelectSection: (section: AppSection) => void;
  websites: TrackedWebsite[];
  activeWebsiteId: string;
  onSelectWebsite: (id: string) => void;
  user: WorkspaceUser;
  isAdmin?: boolean;
  isCloudSynced?: boolean;
  cloudSyncing?: boolean;
  onPromptSignIn?: () => void;
  onBackToMarketing: () => void;
  onSignOut: () => void;
  onQuickAddPrompt: () => void;
  children: ReactNode;
}

const SIDEBAR_ITEMS: {
  id: AppSection;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
}[] = [
  { id: 'overview', label: 'Overview', shortLabel: 'Overview', icon: LayoutDashboard },
  { id: 'visibility', label: 'AI Visibility', shortLabel: 'Visibility', icon: Eye },
  { id: 'prompts', label: 'Prompts', shortLabel: 'Prompts', icon: MessageSquareText },
  { id: 'competitors', label: 'Competitors', shortLabel: 'Rivals', icon: Scale },
  { id: 'citations', label: 'Citations', shortLabel: 'Citations', icon: Link2 },
  { id: 'reports', label: 'Reports', shortLabel: 'Reports', icon: FileBarChart2 },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
];

export function AppShell({
  activeSection,
  onSelectSection,
  websites,
  activeWebsiteId,
  onSelectWebsite,
  user,
  isAdmin = false,
  isCloudSynced = false,
  cloudSyncing = false,
  onPromptSignIn,
  onBackToMarketing,
  onSignOut,
  onQuickAddPrompt,
  children,
}: AppShellProps) {
  const [moreDrawerOpen, setMoreDrawerOpen] = useState(false);

  const activeWebsite =
    websites.find((w) => w.id === activeWebsiteId) ?? websites[0];
  const currentPlan =
    PRICING_PLANS.find((p) => p.id === user.planId) ?? PRICING_PLANS[0];
  const adminNavItem = {
    id: 'admin' as AppSection,
    label: 'Founder Admin',
    shortLabel: 'Admin',
    icon: ShieldCheck,
  };
  const activeItem =
    activeSection === 'admin' && isAdmin
      ? adminNavItem
      : SIDEBAR_ITEMS.find((item) => item.id === activeSection) ?? SIDEBAR_ITEMS[0];

  const initials = user.name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const mobilePrimary: AppSection[] = ['overview', 'visibility', 'prompts', 'competitors'];
  const mobileSecondary: AppSection[] = ['citations', 'reports', 'settings'];
  const isSecondaryActive =
    mobileSecondary.includes(activeSection) || (isAdmin && activeSection === 'admin');

  return (
    <div className="min-h-screen bg-[#FBF7F2] text-[#0D1520] flex">
      {/* Desktop Sidebar */}
      <aside
        aria-label="Workspace navigation"
        className="hidden lg:flex w-[248px] shrink-0 bg-[#FFFDFB] border-r border-[#EDE4DA] flex-col sticky top-0 h-screen"
      >
        {/* Brand header */}
        <div className="h-16 px-5 flex items-center justify-between border-b border-[#F2EAE1]">
          <button
            type="button"
            onClick={() => onSelectSection('overview')}
            className="group inline-flex items-center gap-2.5 cursor-pointer"
          >
            <RankSignalLogoMark className="w-7 h-7 shrink-0" />
            <span className="font-display text-lg font-bold tracking-[-0.025em] text-[#0D1520]">
              RankSignal
            </span>
          </button>
        </div>

        {/* Website selector */}
        <div className="px-4 pt-4 pb-2">
          <label htmlFor="desktop-site-switcher" className="sr-only">
            Tracked website
          </label>
          <div className="relative">
            <Globe
              className="w-3.5 h-3.5 text-[#FF5A0A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <select
              id="desktop-site-switcher"
              value={activeWebsite?.id ?? ''}
              onChange={(e) => onSelectWebsite(e.target.value)}
              className="w-full appearance-none bg-[#FAF5EF] hover:bg-[#F5ECE2] border border-[#EAE0D5] rounded-xl pl-8 pr-8 py-2 text-xs font-semibold text-[#0D1520] cursor-pointer focus:outline-none focus:border-[#FF5A0A] truncate"
            >
              {websites.map((site) => (
                <option key={site.id} value={site.id}>
                  {site.brandName} ({site.domain})
                </option>
              ))}
            </select>
            <ChevronDown
              className="w-3.5 h-3.5 text-[#5A6270] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
          </div>
        </div>

        {/* Sidebar Navigation Links */}
        <nav className="flex-1 px-3 py-3 space-y-1 overflow-y-auto">
          {SIDEBAR_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm rounded-xl transition-all duration-150 cursor-pointer ${
                  active
                    ? 'bg-[#FCEEE2] text-[#0D1520] font-semibold'
                    : 'text-[#4B5563] font-medium hover:text-[#0D1520] hover:bg-[#FAF5EF]'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? 'text-[#FF5A0A]' : 'text-[#6B7280]'
                  }`}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </button>
            );
          })}

          {isAdmin && (
            <div className="pt-2 mt-2 border-t border-[#F0E8DE]">
              <button
                type="button"
                onClick={() => onSelectSection('admin')}
                aria-current={activeSection === 'admin' ? 'page' : undefined}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm rounded-xl transition-all duration-150 cursor-pointer ${
                  activeSection === 'admin'
                    ? 'bg-[#FCEEE2] text-[#0D1520] font-semibold'
                    : 'text-[#4B5563] font-medium hover:text-[#0D1520] hover:bg-[#FAF5EF]'
                }`}
              >
                <ShieldCheck
                  className={`w-4 h-4 shrink-0 ${
                    activeSection === 'admin' ? 'text-[#FF5A0A]' : 'text-[#6B7280]'
                  }`}
                  aria-hidden="true"
                />
                <span>Founder Admin</span>
              </button>
            </div>
          )}
        </nav>

        {/* Plan & Account Footer */}
        <div className="p-4 border-t border-[#F0E8DE] space-y-3">
          <div className="p-3 rounded-xl bg-[#FAF5EF] border border-[#EDE4DA]">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#0D1520]">{currentPlan.name} plan</span>
              <span
                className={`text-[11px] font-medium ${
                  isCloudSynced ? 'text-emerald-700' : 'text-[#D94A08]'
                }`}
              >
                {isCloudSynced ? (cloudSyncing ? 'Syncing…' : 'Cloud synced') : 'Local demo'}
              </span>
            </div>
            <div className="mt-1 text-[11px] text-[#5A6270]">
              {websites.length} / {currentPlan.maxWebsites} websites · {currentPlan.cadenceLabel}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#0D1520] text-white text-xs font-bold flex items-center justify-center shrink-0">
                {initials || 'RS'}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#0D1520] truncate">{user.name}</div>
                <div className="text-[11px] text-[#6B7280] truncate">{user.email}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              title="Sign out"
              aria-label="Sign out"
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#6B7280] hover:text-[#0D1520] hover:bg-[#F4ECE3] transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Utility Header (Desktop + Mobile adapted) */}
        <header className="sticky top-0 z-30 h-14 sm:h-16 bg-[#FBF7F2]/95 backdrop-blur-sm border-b border-[#EDE4DA] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {/* Mobile Brand Mark */}
            <button
              type="button"
              onClick={() => onSelectSection('overview')}
              className="lg:hidden inline-flex items-center gap-2 shrink-0 cursor-pointer"
            >
              <RankSignalLogoMark className="w-6 h-6" />
              <span className="font-display text-base font-bold text-[#0D1520]">
                RankSignal
              </span>
            </button>

            {/* Desktop Breadcrumb */}
            <div className="hidden lg:flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#6B7280] truncate">{user.workspaceName}</span>
              <span className="text-[#C7BCB0]">/</span>
              <span className="font-semibold text-[#0D1520]">{activeItem.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Mobile compact site switcher */}
            <div className="lg:hidden relative">
              <select
                aria-label="Select tracked website"
                value={activeWebsite?.id ?? ''}
                onChange={(e) => onSelectWebsite(e.target.value)}
                className="appearance-none bg-[#FFFDFB] border border-[#E7DED4] rounded-lg pl-2.5 pr-6 py-1 text-xs font-semibold text-[#0D1520] max-w-[130px] truncate"
              >
                {websites.map((site) => (
                  <option key={site.id} value={site.id}>
                    {site.brandName}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3 h-3 text-[#5A6270] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {isCloudSynced ? (
              <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-full">
                <Cloud className="w-3 h-3 text-emerald-600" aria-hidden="true" />
                <span>{cloudSyncing ? 'Syncing cloud…' : 'Cloud synced'}</span>
              </span>
            ) : (
              <div className="hidden sm:inline-flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-[#9A4212] bg-[#FCEEE2] border border-[#F5D6BA] rounded-full">
                  <BarChart3 className="w-3 h-3 text-[#FF5A0A]" aria-hidden="true" />
                  <span>Demo dataset</span>
                </span>
                {onPromptSignIn && (
                  <button
                    type="button"
                    onClick={onPromptSignIn}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#0D1520] bg-[#FFFDFB] hover:bg-[#FAF3EA] border border-[#E5DBD0] rounded-full transition-colors cursor-pointer"
                  >
                    <LogIn className="w-3 h-3 text-[#FF5A0A]" aria-hidden="true" />
                    <span>Sign in to save</span>
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={onBackToMarketing}
              className="hidden md:inline-flex text-xs font-medium text-[#5A6270] hover:text-[#0D1520] px-2.5 py-1.5 rounded-lg hover:bg-[#F3EBE1] transition-colors cursor-pointer"
            >
              Website
            </button>

            <button
              type="button"
              onClick={onQuickAddPrompt}
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 sm:py-2 text-xs font-semibold text-white bg-[#FF5A0A] hover:bg-[#E84E04] active:scale-[0.98] rounded-xl transition-all cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Add prompt</span>
              <span className="sm:hidden">Prompt</span>
            </button>
          </div>
        </header>

        {/* Scrollable Workspace Content (extra bottom padding on mobile for bottom nav) */}
        <main className="flex-1 pb-24 lg:pb-12">
          <div key={`${activeSection}-${activeWebsite?.id}`} className="rs-view-enter">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Adapted Bottom Tab Bar */}
      <nav
        aria-label="Mobile workspace navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#FFFDFB]/95 backdrop-blur-md border-t border-[#EDE4DA] px-2 py-1.5"
      >
        <div className="grid grid-cols-5 gap-1 max-w-md mx-auto">
          {SIDEBAR_ITEMS.filter((item) => mobilePrimary.includes(item.id)).map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setMoreDrawerOpen(false);
                  onSelectSection(item.id);
                }}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center py-1.5 rounded-xl text-[11px] font-medium transition-colors cursor-pointer ${
                  active ? 'text-[#FF5A0A] bg-[#FCEEE2]/70 font-semibold' : 'text-[#5A6270]'
                }`}
              >
                <Icon className="w-4 h-4 mb-0.5" aria-hidden="true" />
                <span>{item.shortLabel}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreDrawerOpen((v) => !v)}
            aria-expanded={moreDrawerOpen}
            className={`flex flex-col items-center justify-center py-1.5 rounded-xl text-[11px] font-medium transition-colors cursor-pointer ${
              moreDrawerOpen || isSecondaryActive
                ? 'text-[#FF5A0A] bg-[#FCEEE2]/70 font-semibold'
                : 'text-[#5A6270]'
            }`}
          >
            <MoreHorizontal className="w-4 h-4 mb-0.5" aria-hidden="true" />
            <span>More</span>
          </button>
        </div>
      </nav>

      {/* Mobile Bottom Sheet for Secondary Sections */}
      {moreDrawerOpen && (
        <div
          className="lg:hidden rs-modal-backdrop fixed inset-0 z-50 bg-[#0D1520]/45 flex items-end"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMoreDrawerOpen(false);
          }}
        >
          <div className="rs-modal-panel w-full bg-[#FFFDFB] border-t border-[#EDE4DA] rounded-t-2xl p-5 pb-8 space-y-4">
            <div className="flex items-center justify-between">
              <div className="font-display text-base font-bold text-[#0D1520]">
                More workspace pages
              </div>
              <button
                type="button"
                onClick={() => setMoreDrawerOpen(false)}
                aria-label="Close navigation drawer"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#5A6270] hover:bg-[#F4ECE3]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-1.5">
              {SIDEBAR_ITEMS.filter((item) => mobileSecondary.includes(item.id)).map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setMoreDrawerOpen(false);
                      onSelectSection(item.id);
                    }}
                    className={`flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-medium ${
                      active
                        ? 'bg-[#FCEEE2] text-[#0D1520] font-semibold'
                        : 'text-[#374151] hover:bg-[#FAF5EF]'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 ${active ? 'text-[#FF5A0A]' : 'text-[#5A6270]'}`}
                    />
                    <span>{item.label}</span>
                  </button>
                );
              })}

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreDrawerOpen(false);
                    onSelectSection('admin');
                  }}
                  className={`flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-medium ${
                    activeSection === 'admin'
                      ? 'bg-[#FCEEE2] text-[#0D1520] font-semibold'
                      : 'text-[#374151] hover:bg-[#FAF5EF]'
                  }`}
                >
                  <ShieldCheck
                    className={`w-4 h-4 ${
                      activeSection === 'admin' ? 'text-[#FF5A0A]' : 'text-[#5A6270]'
                    }`}
                  />
                  <span>Founder Admin</span>
                </button>
              )}
            </div>

            <div className="pt-3 border-t border-[#EFE7DE] flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setMoreDrawerOpen(false);
                  onBackToMarketing();
                }}
                className="text-xs font-semibold text-[#4B5563] hover:text-[#0D1520]"
              >
                Back to landing page
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreDrawerOpen(false);
                  onSignOut();
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign out</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
