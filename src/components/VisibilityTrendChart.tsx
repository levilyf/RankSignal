import { useState } from 'react';
import { TimeSeriesPoint } from '../data/rankSignalData';

interface VisibilityTrendChartProps {
  brandName: string;
  topCompetitorName: string;
  series: TimeSeriesPoint[];
}

export function VisibilityTrendChart({
  brandName,
  topCompetitorName,
  series,
}: VisibilityTrendChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const width = 760;
  const height = 250;
  const padLeft = 42;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 34;

  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const yTicks = [0, 25, 50, 75, 100];

  const getX = (index: number) => {
    if (series.length <= 1) return padLeft;
    return padLeft + (index / (series.length - 1)) * plotW;
  };

  const getY = (val: number) => {
    const clamped = Math.max(0, Math.min(100, val));
    return padTop + plotH - (clamped / 100) * plotH;
  };

  const buildPath = (accessor: (p: TimeSeriesPoint) => number) =>
    series
      .map((point, idx) => `${idx === 0 ? 'M' : 'L'} ${getX(idx).toFixed(1)} ${getY(accessor(point)).toFixed(1)}`)
      .join(' ');

  const brandPath = buildPath((p) => p.brandShare);
  const competitorPath = buildPath((p) => p.topCompetitorShare);
  const categoryPath = buildPath((p) => p.categoryAvg);

  const areaPath =
    series.length > 0
      ? `${brandPath} L ${getX(series.length - 1).toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${getX(0).toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : '';

  const activeIdx = hoveredIdx !== null && hoveredIdx < series.length ? hoveredIdx : series.length - 1;
  const activePoint = series[activeIdx];

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <div className="flex flex-wrap items-center gap-5 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <span className="inline-block w-3 h-0.5 bg-[#1D4ED8]" aria-hidden="true" />
            <span className="font-medium text-[#0B1220]">{brandName}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-block w-3 h-0.5 bg-slate-500" aria-hidden="true" />
            <span>Top Rival ({topCompetitorName})</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-block w-3 border-t border-dashed border-slate-400" aria-hidden="true" />
            <span>Category Average</span>
          </div>
        </div>

        {activePoint && (
          <div
            data-testid="chart-active-readout"
            className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-slate-600"
          >
            <span className="text-slate-500">{activePoint.dateLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-[#1D4ED8]">{brandName} {activePoint.brandShare.toFixed(1)}%</span>
            <span aria-hidden="true">·</span>
            <span>Rival {activePoint.topCompetitorShare.toFixed(1)}%</span>
            <span aria-hidden="true">·</span>
            <span>{activePoint.citationCount} citations</span>
          </div>
        )}
      </div>

      <div className="relative w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`Historical AI visibility trend chart for ${brandName} versus ${topCompetitorName}`}
          className="w-full h-auto min-w-[540px] block"
        >
          <defs>
            <linearGradient id="rsBrandArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1D4ED8" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Horizontal Gridlines & Y Labels */}
          {yTicks.map((tick) => {
            const y = getY(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] font-mono"
                >
                  {tick}%
                </text>
              </g>
            );
          })}

          {/* Area under Subject Brand */}
          <path d={areaPath} fill="url(#rsBrandArea)" />

          {/* Category Average Line */}
          <path
            d={categoryPath}
            fill="none"
            stroke="#94A3B8"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />

          {/* Top Competitor Line */}
          <path
            d={competitorPath}
            fill="none"
            stroke="#475569"
            strokeWidth="1.75"
          />

          {/* Subject Brand Line */}
          <path
            d={brandPath}
            fill="none"
            stroke="#1D4ED8"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Active vertical guide */}
          {activePoint && (
            <line
              x1={getX(activeIdx)}
              y1={padTop}
              x2={getX(activeIdx)}
              y2={padTop + plotH}
              stroke="#CBD5E1"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
          )}

          {/* Interactive Data Points & X-axis labels */}
          {series.map((point, idx) => {
            const cx = getX(idx);
            const cy = getY(point.brandShare);
            const isSelected = idx === activeIdx;
            const showLabel =
              series.length <= 8 || idx % 2 === 0 || idx === series.length - 1;

            return (
              <g key={point.dateLabel}>
                {showLabel && (
                  <text
                    x={cx}
                    y={height - 10}
                    textAnchor="middle"
                    className="fill-slate-500 text-[10px] font-mono"
                  >
                    {point.dateLabel}
                  </text>
                )}

                <circle
                  cx={cx}
                  cy={cy}
                  r={isSelected ? 4.5 : 2.5}
                  className={isSelected ? 'fill-[#1D4ED8] stroke-white' : 'fill-white stroke-[#1D4ED8]'}
                  strokeWidth={isSelected ? 2 : 1.5}
                />

                {/* Wide invisible hover/focus hit area */}
                <rect
                  x={cx - Math.max(18, plotW / Math.max(series.length * 2, 1))}
                  y={padTop}
                  width={Math.max(36, plotW / Math.max(series.length, 1))}
                  height={plotH}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => setHoveredIdx(idx)}
                />
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
