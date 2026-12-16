import { useState } from 'react';
import { ArrowRight, Menu, X } from 'lucide-react';
import { AuthRoute } from '../data/rankSignalModel';
import { RankSignalLogoMark } from './BrandMarks';

interface MarketingHeaderProps {
  isSignedIn?: boolean;
  onEnterApp: () => void;
  onOpenAuth: (route: AuthRoute) => void;
}

export function MarketingHeader({
  isSignedIn = false,
  onEnterApp,
  onOpenAuth,
}: MarketingHeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 bg-[#FBF7F2]/95 backdrop-blur-sm border-b border-[#EDE4DA]">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Brand mark */}
        <a
          href="#top"
          className="group inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FF5A0A] rounded-md"
        >
          <RankSignalLogoMark className="w-7 h-7 shrink-0" />
          <span className="font-display text-xl font-bold tracking-[-0.025em] text-[#0D1520]">
            RankSignal
          </span>
        </a>

        {/* Zone 2: Clean marketing navigation */}
        <nav
          aria-label="Marketing"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4B5563]"
        >
          <a
            href="#features"
            className="py-1 hover:text-[#0D1520] hover:underline underline-offset-8 decoration-[#DFD3C6] transition-colors whitespace-nowrap shrink-0"
          >
            Features
          </a>
          <a
            href="#how-it-works"
            className="py-1 hover:text-[#0D1520] hover:underline underline-offset-8 decoration-[#DFD3C6] transition-colors whitespace-nowrap shrink-0"
          >
            How it works
          </a>
          <a
            href="#pricing"
            className="py-1 hover:text-[#0D1520] hover:underline underline-offset-8 decoration-[#DFD3C6] transition-colors whitespace-nowrap shrink-0"
          >
            Pricing
          </a>
          <a
            href="#faq"
            className="py-1 hover:text-[#0D1520] hover:underline underline-offset-8 decoration-[#DFD3C6] transition-colors whitespace-nowrap shrink-0"
          >
            FAQ
          </a>
          <button
            type="button"
            onClick={onEnterApp}
            className="py-1 hover:text-[#0D1520] hover:underline underline-offset-8 decoration-[#DFD3C6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Live Demo
          </button>
        </nav>

        {/* Zone 3: Auth / Workspace Actions */}
        <div className="flex items-center gap-3 shrink-0">
          {isSignedIn ? (
            <button
              type="button"
              onClick={onEnterApp}
              className="group inline-flex items-center gap-1.5 px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#FF5A0A] hover:bg-[#E84E04] active:scale-[0.98] rounded-xl transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF5A0A]"
            >
              <span>Open workspace</span>
              <ArrowRight
                className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="hidden sm:inline-flex px-2.5 py-2 text-sm font-semibold text-[#374151] hover:text-[#0D1520] transition-colors whitespace-nowrap cursor-pointer"
              >
                Log in
              </button>

              <button
                type="button"
                onClick={() => onOpenAuth('signup')}
                className="group inline-flex items-center gap-1.5 px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#FF5A0A] hover:bg-[#E84E04] active:scale-[0.98] rounded-xl transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF5A0A]"
              >
                <span>Sign up</span>
                <ArrowRight
                  className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </button>
            </>
          )}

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
          aria-label="Mobile marketing"
          className="md:hidden border-t border-[#EDE4DA] bg-[#FFFDFB] px-4 py-3 flex flex-col gap-1"
        >
          <a
            href="#features"
            onClick={() => setMobileOpen(false)}
            className="px-3.5 py-2.5 text-sm font-medium text-[#4B5563] hover:text-[#0D1520] hover:bg-[#FAF5EF] rounded-xl"
          >
            Features
          </a>
          <a
            href="#how-it-works"
            onClick={() => setMobileOpen(false)}
            className="px-3.5 py-2.5 text-sm font-medium text-[#4B5563] hover:text-[#0D1520] hover:bg-[#FAF5EF] rounded-xl"
          >
            How it works
          </a>
          <a
            href="#pricing"
            onClick={() => setMobileOpen(false)}
            className="px-3.5 py-2.5 text-sm font-medium text-[#4B5563] hover:text-[#0D1520] hover:bg-[#FAF5EF] rounded-xl"
          >
            Pricing
          </a>
          <a
            href="#faq"
            onClick={() => setMobileOpen(false)}
            className="px-3.5 py-2.5 text-sm font-medium text-[#4B5563] hover:text-[#0D1520] hover:bg-[#FAF5EF] rounded-xl"
          >
            FAQ
          </a>
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onEnterApp();
            }}
            className="px-3.5 py-2.5 text-sm font-semibold text-[#D94A08] bg-[#FCEEE2] rounded-xl text-left cursor-pointer"
          >
            {isSignedIn ? 'Open Workspace Dashboard' : 'Open Live Demo Dashboard'}
          </button>
          {!isSignedIn && (
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenAuth('login');
              }}
              className="px-3.5 py-2.5 text-sm font-semibold text-[#0D1520] hover:bg-[#FAF5EF] rounded-xl text-left cursor-pointer"
            >
              Log in
            </button>
          )}
        </nav>
      )}
    </header>
  );
}
