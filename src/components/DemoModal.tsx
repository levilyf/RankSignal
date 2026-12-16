import { useEffect } from 'react';
import { Check, X } from 'lucide-react';
import { DemoRequestForm, SubmittedRequest } from './ContactSection';

interface DemoModalProps {
  isOpen: boolean;
  defaultPlan: string;
  defaultDomain?: string;
  contextNote?: string;
  submission: SubmittedRequest | null;
  onClose: () => void;
  onSuccess: (sub: SubmittedRequest) => void;
  onReset: () => void;
}

export function DemoModal({
  isOpen,
  defaultPlan,
  defaultDomain,
  contextNote,
  submission,
  onClose,
  onSuccess,
  onReset,
}: DemoModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="demo-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B1220]/60 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h2 id="demo-modal-title" className="text-base font-semibold text-[#0B1220]">
            Request a RankSignal Demo
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close demo dialog"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-[#0B1220] hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6">
          {submission ? (
            <div data-testid="modal-confirmation">
              <div className="w-10 h-10 rounded-full bg-emerald-100 text-[#16A34A] flex items-center justify-center mb-4">
                <Check className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-semibold text-[#0B1220]">
                Your walkthrough is confirmed
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                We’re preparing a live multi-engine baseline for{' '}
                <span className="font-mono font-medium text-[#0B1220]">
                  {submission.companyDomain}
                </span>{' '}
                under the <span className="font-medium text-[#0B1220]">{submission.planInterest}</span>{' '}
                plan and sent calendar options to {submission.workEmail}.
              </p>

              <div className="mt-6 flex items-center gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
                >
                  Return to RankSignal
                </button>
                <button
                  type="button"
                  onClick={onReset}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-[#0B1220] cursor-pointer"
                >
                  Request Another
                </button>
              </div>
            </div>
          ) : (
            <DemoRequestForm
              key={`${defaultPlan}-${defaultDomain ?? ''}-${contextNote ?? ''}`}
              defaultPlan={defaultPlan}
              defaultDomain={defaultDomain}
              contextNote={contextNote}
              onSuccess={onSuccess}
            />
          )}
        </div>
      </div>
    </div>
  );
}
