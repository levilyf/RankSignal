import { useState } from 'react';
import { X } from 'lucide-react';

interface FooterProps {
  onOpenDemo: (plan?: string) => void;
}

export function Footer({ onOpenDemo }: FooterProps) {
  const [infoModal, setInfoModal] = useState<'privacy' | 'security' | null>(null);

  return (
    <footer className="border-t border-slate-200 bg-[#F8F9FB]">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-10 border-b border-slate-200">
          <div className="md:col-span-5">
            <a
              href="#top"
              className="font-display text-lg font-bold tracking-tight text-[#0B1220]"
            >
              RankSignal
            </a>
            <p className="mt-3 text-sm text-slate-600 max-w-sm leading-relaxed">
              AI Search Visibility Intelligence for marketing, SEO, and revenue teams monitoring brand share across generative answer engines.
            </p>
          </div>

          <div className="md:col-span-3">
            <h3 className="text-xs font-semibold text-[#0B1220] mb-3">Platform</h3>
            <ul className="space-y-2 text-sm text-slate-600">
              <li>
                <a href="#platform" className="hover:text-[#0B1220] transition-colors">
                  Visibility Workbench
                </a>
              </li>
              <li>
                <a href="#capabilities" className="hover:text-[#0B1220] transition-colors">
                  Core Capabilities
                </a>
              </li>
              <li>
                <a href="#customers" className="hover:text-[#0B1220] transition-colors">
                  Customer Outcomes
                </a>
              </li>
              <li>
                <a href="#pricing" className="hover:text-[#0B1220] transition-colors">
                  Pricing
                </a>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4">
            <h3 className="text-xs font-semibold text-[#0B1220] mb-3">Company & Trust</h3>
            <ul className="space-y-2 text-sm text-slate-600">
              <li>
                <button
                  type="button"
                  onClick={() => onOpenDemo('Scale')}
                  className="hover:text-[#0B1220] transition-colors cursor-pointer"
                >
                  Request a Demo
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setInfoModal('security')}
                  className="hover:text-[#0B1220] transition-colors cursor-pointer"
                >
                  Security & SOC 2 Type II
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setInfoModal('privacy')}
                  className="hover:text-[#0B1220] transition-colors cursor-pointer"
                >
                  Privacy Policy
                </button>
              </li>
              <li>
                <a href="mailto:hello@ranksignal.ai" className="hover:text-[#0B1220] transition-colors">
                  hello@ranksignal.ai
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500">
          <span>© {new Date().getFullYear()} RankSignal Inc. All rights reserved.</span>
          <span>San Francisco · London</span>
        </div>
      </div>

      {infoModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="footer-policy-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B1220]/60"
          onClick={(e) => {
            if (e.target === e.currentTarget) setInfoModal(null);
          }}
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 shadow-xl">
            <div className="flex items-center justify-between gap-4 mb-3">
              <h3 id="footer-policy-title" className="text-base font-semibold text-[#0B1220]">
                {infoModal === 'security' ? 'Security & Compliance' : 'Privacy Policy'}
              </h3>
              <button
                type="button"
                onClick={() => setInfoModal(null)}
                aria-label="Close policy dialog"
                className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              {infoModal === 'security'
                ? 'RankSignal maintains SOC 2 Type II controls, TLS 1.3 encryption in transit, AES-256 encryption at rest, and strict single-tenant workspace isolation for enterprise prompt corpora.'
                : 'RankSignal collects only the contact details you explicitly provide to schedule product walkthroughs or deliver requested visibility reports. We never sell or share customer prompt sets.'}
            </p>
            <div className="mt-5">
              <button
                type="button"
                onClick={() => setInfoModal(null)}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </footer>
  );
}
