import { AppSection, AuthRoute, LegalDocId } from '../data/rankSignalModel';
import { RankSignalLogoMark } from './BrandMarks';

interface SiteFooterProps {
  isSignedIn?: boolean;
  onNavigateApp: (section: AppSection) => void;
  onOpenAuth: (route: AuthRoute) => void;
  onOpenLegal?: (doc: LegalDocId) => void;
}

export function SiteFooter({
  isSignedIn = false,
  onNavigateApp,
  onOpenAuth,
  onOpenLegal,
}: SiteFooterProps) {
  return (
    <footer className="border-t border-[#ECE3D8] bg-[#F8F3EC]">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col gap-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-2.5">
            <RankSignalLogoMark className="w-6 h-6" />
            <span className="font-display text-base font-bold text-[#0D1520]">RankSignal</span>
            <span className="text-xs text-[#6B7280] ml-2">
              AI Search Visibility Intelligence
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-[#4B5563]">
            <a href="#features" className="hover:text-[#0D1520]">
              Features
            </a>
            <a href="#pricing" className="hover:text-[#0D1520]">
              Pricing
            </a>
            <a href="#faq" className="hover:text-[#0D1520]">
              FAQ
            </a>
            <button
              type="button"
              onClick={() => onNavigateApp('overview')}
              className="hover:text-[#0D1520] cursor-pointer"
            >
              Live Demo
            </button>
            {isSignedIn ? (
              <button
                type="button"
                onClick={() => onNavigateApp('overview')}
                className="font-semibold text-[#FF5A0A] hover:text-[#D94A08] cursor-pointer"
              >
                Open workspace
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="hover:text-[#0D1520] cursor-pointer"
                >
                  Log in
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="font-semibold text-[#FF5A0A] hover:text-[#D94A08] cursor-pointer"
                >
                  Sign up
                </button>
              </>
            )}
          </div>
        </div>

        <div className="pt-5 border-t border-[#EAE0D4] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#6B7280]">
          <div>© {new Date().getFullYear()} RankSignal Inc. All rights reserved.</div>
          <nav aria-label="Legal" className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
            <button
              type="button"
              onClick={() => onOpenLegal?.('terms')}
              className="hover:text-[#0D1520] cursor-pointer"
            >
              Terms of Service
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal?.('privacy')}
              className="hover:text-[#0D1520] cursor-pointer"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal?.('refund')}
              className="hover:text-[#0D1520] cursor-pointer"
            >
              Refund Policy
            </button>
          </nav>
        </div>
      </div>
    </footer>
  );
}
