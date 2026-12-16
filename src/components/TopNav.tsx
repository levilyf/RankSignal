import { useState } from 'react';
import {
  ArrowRight,
  BarChart2,
  FileText,
  Home,
  Menu,
  Scale,
  X,
} from 'lucide-react';
import { PageTab } from '../data/rankSignalModel';
import { RankSignalLogoMark } from './BrandMarks';

interface TopNavProps {
  activeTab: PageTab;
  onNavigate: (tab: PageTab) => void;
  onOpenAudit: () => void;
}

const NAV_ITEMS: { id: PageTab; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'dashboard', label: 'Dashboard', icon: BarChart2 },
  { id: 'competitors', label: 'Competitors', icon: Scale },
  { id: 'sources', label: 'Sources and insights', icon: FileText },
];

export function TopNav({ activeTab, onNavigate, onOpenAudit }: TopNavProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNavClick = (tab: PageTab) => {
    onNavigate(tab);
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <header className="sticky top-0 z-40 bg-[#FBF7F2]/95 backdrop-blur-sm border-b border-[#EDE4DA]">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
        {/* Brand Zone */}
        <button
          type="button"
          onClick={() => handleNavClick('home')}
          className="inline-flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FF5A0A] rounded-md"
        >
          <RankSignalLogoMark className="w-7 h-7 shrink-0" />
          <span className="font-display text-xl font-bold tracking-[-0.025em] text-[#0D1520]">
            RankSignal
          </span>
        </button>

        {/* Center Nav Zone */}
        <nav aria-label="Primary" className="hidden md:flex items-center gap-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`inline-flex items-center gap-2 px-3.5 py-2 text-sm rounded-xl transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FF5A0A] ${
                  isActive
                    ? 'bg-[#FCEEE2] text-[#0D1520] font-semibold'
                    : 'text-[#4B5563] font-medium hover:text-[#0D1520] hover:bg-[#F5ECE3]/70'
                }`}
              >
                <Icon className="w-4 h-4 stroke-[1.9]" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Primary CTA Zone */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenAudit}
            className="inline-flex items-center gap-1.5 px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#FF5A0A] hover:bg-[#E84E04] rounded-xl transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF5A0A]"
          >
            <span>Start free audit</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-xl text-[#0D1520] hover:bg-[#F2E9DF] transition-colors cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          aria-label="Mobile"
          className="md:hidden border-t border-[#EDE4DA] bg-[#FFFDFB] px-4 py-3 flex flex-col gap-1"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`flex items-center gap-2.5 px-3.5 py-2.5 text-sm rounded-xl text-left cursor-pointer ${
                  isActive
                    ? 'bg-[#FCEEE2] text-[#0D1520] font-semibold'
                    : 'text-[#4B5563] font-medium hover:bg-[#FAF5EF]'
                }`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
}
