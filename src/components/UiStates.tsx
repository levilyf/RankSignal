import { ReactNode, useState } from 'react';
import { AlertCircle, Database, RefreshCw, SearchX } from 'lucide-react';

export function DemoDataBanner({
  compact = false,
  note = 'Showing realistic demonstration data. External AI provider connections are not active in this preview.',
}: {
  compact?: boolean;
  note?: string;
}) {
  return (
    <div
      role="status"
      className={`flex items-start sm:items-center gap-2.5 bg-[#FDF4EB] border border-[#F3DEC8] rounded-xl text-[#5C3A1E] ${
        compact ? 'px-3.5 py-2 text-xs' : 'px-4 py-2.5 text-xs sm:text-sm'
      }`}
    >
      <Database className="w-4 h-4 text-[#FF5A0A] shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
      <p className="leading-snug">
        <strong className="font-semibold text-[#0D1520]">Demo data:</strong> {note}
      </p>
    </div>
  );
}

export function CardSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading panel"
      className="bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-6 space-y-4 animate-pulse"
    >
      <div className="h-5 w-40 rounded-md bg-[#EFE6DC]" />
      <div className="h-3.5 w-64 rounded-md bg-[#F4ECE3]" />
      <div className="pt-2 space-y-3">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-10 w-full rounded-xl bg-[#F6EFE7]" />
        ))}
      </div>
    </div>
  );
}

export function EmptyStateCard({
  title,
  description,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondary,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
}) {
  return (
    <div className="bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl px-6 py-12 text-center">
      <div className="w-11 h-11 rounded-2xl bg-[#FCEFE4] border border-[#F7DFCA] flex items-center justify-center mx-auto">
        <SearchX className="w-5 h-5 text-[#FF5A0A]" aria-hidden="true" />
      </div>
      <h3 className="mt-4 font-display text-lg font-bold text-[#0D1520]">{title}</h3>
      <p className="mt-1.5 text-sm text-[#4B5563] max-w-md mx-auto leading-relaxed">
        {description}
      </p>
      {(actionLabel || secondaryLabel) && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#FF5A0A] hover:bg-[#E84E04] active:scale-[0.98] rounded-xl transition-all cursor-pointer"
            >
              {actionLabel}
            </button>
          )}
          {secondaryLabel && onSecondary && (
            <button
              type="button"
              onClick={onSecondary}
              className="px-4 py-2 text-sm font-medium text-[#0D1520] bg-[#F5ECE3] hover:bg-[#ECE0D3] rounded-xl transition-colors cursor-pointer"
            >
              {secondaryLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function InlineErrorBanner({
  title = 'Could not refresh live provider snapshot',
  message = 'External AI search connectors are disabled in demo mode. Displaying the last cached demonstration snapshot instead.',
  onRetry,
  onDismiss,
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
  onDismiss?: () => void;
}) {
  return (
    <div
      role="alert"
      className="bg-red-50/90 border border-red-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <div className="text-sm font-semibold text-red-900">{title}</div>
          <p className="mt-0.5 text-xs text-red-800 leading-relaxed">{message}</p>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-900 bg-white border border-red-200 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Retry</span>
          </button>
        )}
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="px-2.5 py-1.5 text-xs font-medium text-red-700 hover:text-red-900 cursor-pointer"
          >
            Dismiss
          </button>
        )}
      </div>
    </div>
  );
}

export interface MultiSeriesLine {
  id: string;
  label: string;
  color: string;
  values: number[];
  strokeWidth?: number;
}

export function MultiSeriesTrendChart({
  labels,
  series,
  height = 200,
  unit = '%',
  ariaLabel = 'Multi-series trend chart',
  headerRight,
}: {
  labels: string[];
  series: MultiSeriesLine[];
  height?: number;
  unit?: string;
  ariaLabel?: string;
  headerRight?: ReactNode;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const width = 560;
  const padLeft = 34;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 26;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const allValues = series.flatMap((s) => s.values);
  const maxVal = Math.max(10, Math.ceil((Math.max(...allValues, 10) + 5) / 10) * 10);
  const minVal = 0;
  const span = Math.max(1, maxVal - minVal);

  const getX = (idx: number) =>
    padLeft + (idx / Math.max(labels.length - 1, 1)) * plotW;
  const getY = (val: number) =>
    padTop + plotH - ((val - minVal) / span) * plotH;

  const buildPath = (vals: number[]) => {
    if (vals.length === 0) return '';
    let d = `M ${getX(0).toFixed(1)} ${getY(vals[0]).toFixed(1)}`;
    for (let i = 0; i < vals.length - 1; i += 1) {
      const x0 = getX(i);
      const y0 = getY(vals[i]);
      const x1 = getX(i + 1);
      const y1 = getY(vals[i + 1]);
      const cx = ((x0 + x1) / 2).toFixed(1);
      d += ` C ${cx} ${y0.toFixed(1)}, ${cx} ${y1.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`;
    }
    return d;
  };

  const activeIdx = hoveredIdx !== null ? hoveredIdx : labels.length - 1;
  const seriesKey = `${labels.join(',')}-${series.map((s) => s.values.join(',')).join('|')}`;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          {series.map((line) => (
            <div key={line.id} className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: line.color }}
                aria-hidden="true"
              />
              <span className="font-medium text-[#374151]">{line.label}</span>
              <span className="font-mono font-semibold text-[#0D1520] tabular-nums">
                {line.values[activeIdx] ?? 0}
                {unit}
              </span>
            </div>
          ))}
        </div>
        {headerRight ?? (
          <span className="text-xs font-medium text-[#5A6270] tabular-nums">
            {labels[activeIdx] ?? ''}
          </span>
        )}
      </div>

      <svg
        key={seriesKey}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={ariaLabel}
        className="w-full h-auto block"
        onMouseLeave={() => setHoveredIdx(null)}
      >
        {[0, 0.5, 1].map((ratio) => {
          const y = padTop + plotH * ratio;
          const tickVal = Math.round(maxVal - ratio * span);
          return (
            <g key={ratio}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#F0E8DE"
                strokeWidth="1"
              />
              <text
                x={padLeft - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-[#7A828F] text-[10px] font-mono"
              >
                {tickVal}
                {unit}
              </text>
            </g>
          );
        })}

        {hoveredIdx !== null && (
          <line
            x1={getX(hoveredIdx)}
            y1={padTop}
            x2={getX(hoveredIdx)}
            y2={padTop + plotH}
            stroke="#E7D7C7"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
        )}

        {series.map((line) => (
          <g key={line.id}>
            <path
              d={buildPath(line.values)}
              fill="none"
              stroke={line.color}
              strokeWidth={line.strokeWidth ?? 2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="rs-curve-path"
            />
            {line.values[activeIdx] !== undefined && (
              <circle
                cx={getX(activeIdx)}
                cy={getY(line.values[activeIdx])}
                r={hoveredIdx !== null ? 4.2 : 3.4}
                fill={line.color}
                stroke="#FFFDFB"
                strokeWidth="1.5"
                style={{ transition: 'cx 140ms ease-out, cy 140ms ease-out' }}
              />
            )}
          </g>
        ))}

        {labels.map((lbl, idx) => (
          <g key={`${lbl}-${idx}`}>
            <rect
              x={getX(idx) - plotW / Math.max(labels.length * 2, 1)}
              y={padTop}
              width={plotW / Math.max(labels.length, 1)}
              height={plotH}
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setHoveredIdx(idx)}
              onClick={() => setHoveredIdx(idx)}
            />
            <text
              x={getX(idx)}
              y={height - 6}
              textAnchor={
                idx === 0 ? 'start' : idx === labels.length - 1 ? 'end' : 'middle'
              }
              className="fill-[#6B7280] text-[10px]"
            >
              {lbl}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
