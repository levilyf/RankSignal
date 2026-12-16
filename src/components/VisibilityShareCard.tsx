import { ReactNode, useId, useState } from 'react';
import { ArrowDown, ArrowUp, Info } from 'lucide-react';
import { SparkPoint } from '../data/rankSignalModel';

interface VisibilityShareCardProps {
  sharePercent: number;
  trendPp: number;
  series: SparkPoint[];
  tooltipText?: string;
  showCalloutBadge?: boolean;
  children?: ReactNode;
}

function buildSmoothCurve(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cx = ((p0.x + p1.x) / 2).toFixed(1);
    d += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

export function VisibilityShareCard({
  sharePercent,
  trendPp,
  series,
  tooltipText = 'Percentage of tracked AI search answers mentioning your brand compared to the prior period.',
  showCalloutBadge = false,
  children,
}: VisibilityShareCardProps) {
  const gradId = useId();
  const [hoverTip, setHoverTip] = useState(false);
  const [pinnedTip, setPinnedTip] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const showTip = hoverTip || pinnedTip;

  const width = 260;
  const height = 104;
  const padX = 8;
  const padTop = 18;
  const padBottom = 22;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;

  const vals = series.map((p) => p.value);
  const minVal = Math.max(0, Math.min(...vals) - 4);
  const maxVal = Math.max(...vals) + 4;
  const span = Math.max(1, maxVal - minVal);

  const coords = series.map((pt, idx) => ({
    x: padX + (idx / Math.max(series.length - 1, 1)) * plotW,
    y: padTop + plotH - ((pt.value - minVal) / span) * plotH,
    label: pt.label,
    value: pt.value,
  }));

  const linePath = buildSmoothCurve(coords);
  const last = coords[coords.length - 1];
  const first = coords[0];
  const areaPath =
    coords.length > 0
      ? `${linePath} L ${last.x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${first.x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : '';

  const xLabels =
    series.length >= 7
      ? [series[0], series[2], series[4], series[6]].map((pt, i) => ({
          label: pt.label,
          x: padX + (i / 3) * plotW,
        }))
      : coords.map((c) => ({ label: c.label, x: c.x }));

  const activeIndex =
    hoveredIdx !== null && hoveredIdx < coords.length ? hoveredIdx : coords.length - 1;
  const activeCoord = coords[activeIndex] ?? last;
  const displayedValue =
    hoveredIdx !== null && activeCoord ? activeCoord.value : sharePercent;

  const formatPct = (n: number) => (Number.isInteger(n) ? `${n}%` : `${n.toFixed(1)}%`);
  const formattedMain = formatPct(sharePercent);
  const formattedBadge = formatPct(displayedValue);
  const seriesKey = `${sharePercent}-${series.map((s) => s.value).join(',')}`;

  return (
    <div className="bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl shadow-[0_1px_2px_rgba(24,18,12,0.03)] overflow-hidden transition-shadow duration-200 hover:shadow-[0_4px_14px_rgba(24,18,12,0.05)]">
      <div className="p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          {/* Left KPI readout */}
          <div className="shrink-0">
            <div className="relative inline-flex items-center gap-1.5">
              <span className="text-sm font-medium text-[#4B5563]">Visibility Share</span>
              <button
                type="button"
                onClick={() => {
                  setPinnedTip((prev) => {
                    const next = !prev;
                    if (!next) setHoverTip(false);
                    return next;
                  });
                }}
                onMouseEnter={() => setHoverTip(true)}
                onMouseLeave={() => setHoverTip(false)}
                onBlur={() => {
                  setHoverTip(false);
                  setPinnedTip(false);
                }}
                aria-expanded={showTip}
                aria-label="About Visibility Share"
                className="p-1 -m-1 rounded-md text-[#8B939E] hover:text-[#0D1520] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FF5A0A]"
              >
                <Info className="w-3.5 h-3.5" />
              </button>
              {showTip && (
                <div
                  role="tooltip"
                  className="rs-modal-panel absolute left-0 top-6 z-20 w-60 p-2.5 text-xs text-[#0D1520] bg-white border border-[#E5DBD0] rounded-xl shadow-md leading-relaxed"
                >
                  {tooltipText}
                </div>
              )}
            </div>

            <div
              data-testid="visibility-share-value"
              className="mt-1 font-display text-[44px] sm:text-[50px] font-extrabold leading-none tracking-[-0.03em] text-[#0D1520] tabular-nums"
            >
              {formattedMain}
            </div>

            <div className="mt-2.5 flex items-center gap-1.5 text-sm">
              <span
                className={`inline-flex items-center gap-0.5 font-semibold tabular-nums ${
                  trendPp >= 0 ? 'text-[#FF5A0A]' : 'text-[#64748B]'
                }`}
              >
                {trendPp >= 0 ? (
                  <ArrowUp className="w-3.5 h-3.5 stroke-[2.5]" />
                ) : (
                  <ArrowDown className="w-3.5 h-3.5 stroke-[2.5]" />
                )}
                {trendPp >= 0 ? `+${trendPp}` : trendPp} pp
              </span>
              <span className="text-[#5A6270] text-xs">vs. last month</span>
            </div>
          </div>

          {/* Right smooth wavy orange trend curve with interactive hover scrub */}
          <div className="relative flex-1 max-w-[280px] w-full">
            {(showCalloutBadge || hoveredIdx !== null) && (
              <div className="absolute right-0 -top-1 px-2 py-0.5 bg-white border border-[#ECE4DB] rounded-md text-xs font-semibold text-[#0D1520] tabular-nums shadow-xs transition-opacity duration-150">
                {hoveredIdx !== null && activeCoord
                  ? `${activeCoord.label} · ${formattedBadge}`
                  : formattedBadge}
              </div>
            )}
            <svg
              key={seriesKey}
              viewBox={`0 0 ${width} ${height}`}
              role="img"
              aria-label={`Visibility share trend reaching ${formattedMain}`}
              className="w-full h-auto block"
              onMouseLeave={() => setHoveredIdx(null)}
            >
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FF5A0A" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#FF5A0A" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {[0.2, 0.55, 0.9].map((ratio) => {
                const y = padTop + plotH * ratio;
                return (
                  <line
                    key={ratio}
                    x1={padX}
                    y1={y}
                    x2={width - padX}
                    y2={y}
                    stroke="#F1E9DF"
                    strokeWidth="1"
                  />
                );
              })}

              <path d={areaPath} fill={`url(#${gradId})`} className="rs-area-reveal" />
              <path
                d={linePath}
                fill="none"
                stroke="#FF5A0A"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="rs-curve-path"
              />

              {hoveredIdx !== null && activeCoord && (
                <line
                  x1={activeCoord.x}
                  y1={padTop}
                  x2={activeCoord.x}
                  y2={padTop + plotH}
                  stroke="#F0D9C5"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
              )}

              {activeCoord && (
                <circle
                  cx={activeCoord.x}
                  cy={activeCoord.y}
                  r={hoveredIdx !== null ? 4.8 : 4}
                  fill="#FF5A0A"
                  stroke="#FFFDFB"
                  strokeWidth="1.8"
                  style={{ transition: 'cx 140ms ease-out, cy 140ms ease-out' }}
                />
              )}

              {coords.map((pt, idx) => (
                <rect
                  key={`${pt.label}-${idx}`}
                  x={pt.x - plotW / Math.max(coords.length * 2, 1)}
                  y={padTop}
                  width={plotW / Math.max(coords.length, 1)}
                  height={plotH}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onClick={() => setHoveredIdx(idx)}
                />
              ))}

              {xLabels.map((item, idx) => (
                <text
                  key={`${item.label}-${idx}`}
                  x={item.x}
                  y={height - 4}
                  textAnchor={
                    idx === 0 ? 'start' : idx === xLabels.length - 1 ? 'end' : 'middle'
                  }
                  className="fill-[#6B7280] text-[10px]"
                >
                  {item.label}
                </text>
              ))}
            </svg>
          </div>
        </div>
      </div>

      {children && (
        <div className="border-t border-[#F0E8DE] px-5 py-4 sm:px-6 bg-[#FFFDFB]">
          {children}
        </div>
      )}
    </div>
  );
}
