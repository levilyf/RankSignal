import { useState } from 'react';
import { CASE_STUDIES, CaseStudy } from '../data/rankSignalData';

function CaseStudyCard({ study }: { study: CaseStudy }) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <article className="bg-[#11192B] border border-slate-800 rounded-xl p-6 sm:p-7 flex flex-col justify-between">
      <div>
        <div className="text-xs font-mono text-slate-400 mb-3">
          {study.company} · {study.timeframe}
        </div>
        <div className="font-display text-2xl sm:text-[26px] font-semibold tracking-tight text-white">
          {study.headlineMetric}
        </div>

        <dl className="mt-5 pt-5 border-t border-slate-800 space-y-3 text-xs leading-relaxed">
          <div>
            <dt className="text-slate-400 font-medium">Before</dt>
            <dd className="text-slate-300 mt-0.5">{study.beforeState}</dd>
          </div>
          <div>
            <dt className="text-slate-400 font-medium">Action Taken</dt>
            <dd className="text-slate-300 mt-0.5">{study.changeSummary}</dd>
          </div>
        </dl>

        <blockquote className="mt-5 pt-5 border-t border-slate-800 text-sm text-slate-200 leading-relaxed tracking-[0.01em]">
          “{study.outcomeQuote}”
        </blockquote>
      </div>

      <div className="mt-6 pt-5 border-t border-slate-800 flex items-center gap-3.5">
        <div className="w-11 h-11 rounded-full overflow-hidden bg-slate-800 shrink-0 border border-slate-700">
          {!imgFailed ? (
            <img
              src={study.portraitSrc}
              alt={`${study.personName}, ${study.personRole}`}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-xs font-semibold text-slate-300">
              {study.personName
                .split(' ')
                .map((n) => n[0])
                .join('')}
            </div>
          )}
        </div>
        <div className="min-w-0">
          <div className="text-sm font-semibold text-white truncate">{study.personName}</div>
          <div className="text-xs text-slate-400 truncate">{study.personRole}</div>
        </div>
      </div>
    </article>
  );
}

export function CustomersSection() {
  return (
    <section id="customers" className="scroll-mt-20 py-20 sm:py-24 bg-[#0B1220] text-white">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-12">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-blue-400 mb-2">Customer Outcomes</p>
            <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight text-white">
              Quantified visibility gains from marketing and revenue teams
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-x-8 gap-y-3 text-xs text-slate-300 font-mono tabular-nums">
            <div>
              <div className="text-lg font-semibold text-white">4.8M+</div>
              <div className="text-slate-400">Prompts analyzed monthly</div>
            </div>
            <div>
              <div className="text-lg font-semibold text-white">310+</div>
              <div className="text-slate-400">B2B software teams</div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {CASE_STUDIES.map((study) => (
            <CaseStudyCard key={study.id} study={study} />
          ))}
        </div>
      </div>
    </section>
  );
}
