import { useState } from 'react';
import { formatINR } from '../api/client';
import { useApp } from '../context/AppContext';

export interface TimeSeriesPoint {
  label: string;
  orders: number;
  delivered: number;
  paymentPaise: number;
  revenuePaise: number;
  codPaise: number;
  onlineOrUpiPaise: number;
}

interface Props {
  data: TimeSeriesPoint[];
  currency?: string;
}

export function OrdersPaymentsChart({ data, currency = '₹' }: Props) {
  const { theme } = useApp();
  const isDark = theme === 'dark';

  const [metricView, setMetricView] = useState<'payments_orders' | 'payment_split'>('payments_orders');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const maxPayment = Math.max(100, ...data.map((d) => d.paymentPaise));
  const maxOrders = Math.max(1, ...data.map((d) => d.orders));
  const activePoint = hoverIdx !== null ? data[hoverIdx] : data[data.length - 1] || null;

  const width = 760;
  const height = 250;
  const padLeft = 56;
  const padRight = 24;
  const padTop = 20;
  const padBottom = 38;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const stepX = data.length > 0 ? plotW / data.length : plotW;
  const barW = Math.max(8, Math.min(28, stepX * 0.55));

  const orderLinePoints = data
    .map((d, i) => {
      const cx = padLeft + i * stepX + stepX / 2;
      const cy = padTop + plotH - (d.orders / maxOrders) * plotH;
      return `${cx},${cy}`;
    })
    .join(' ');

  const labelStep = data.length > 14 ? Math.ceil(data.length / 8) : 1;

  // Theme-adaptive chart palette
  const gridStroke = isDark ? 'rgba(212, 175, 55, 0.16)' : '#FFE0C7';
  const hoverBg = isDark ? 'rgba(212, 175, 55, 0.08)' : '#FFF0E2';
  const primaryBar = isDark ? '#D4AF37' : '#0F2C4C';
  const primaryBarHover = isDark ? '#F5C451' : '#FF5A00';
  const lineStroke = isDark ? '#F5C451' : '#FF5A00';
  const codBar = isDark ? '#F5C451' : '#FF5A00';
  const onlineBar = isDark ? '#10B981' : '#0C831F';

  return (
    <div className="ty-card rounded-2xl p-5 space-y-4 animate-ty-enter">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-extrabold text-navy dark:text-[#F5C451] text-sm sm:text-base">
            Orders &amp; Total Payment Trend
          </h3>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Hover any bar to inspect exact orders, delivered count, and payment breakdown
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl bg-[#FFF3E7] dark:bg-[#0A0A0E] border border-orange-200/70 dark:border-[#D4AF37]/25 p-1">
          <button
            type="button"
            onClick={() => setMetricView('payments_orders')}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
              metricView === 'payments_orders'
                ? 'bg-white dark:bg-gradient-to-r dark:from-[#F5C451] dark:to-[#D4AF37] text-[#FF5A00] dark:text-[#09090B] shadow-xs'
                : 'text-slate-600 dark:text-zinc-400 hover:text-navy dark:hover:text-[#F5C451]'
            }`}
          >
            Payment &amp; Orders
          </button>
          <button
            type="button"
            onClick={() => setMetricView('payment_split')}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
              metricView === 'payment_split'
                ? 'bg-white dark:bg-gradient-to-r dark:from-[#F5C451] dark:to-[#D4AF37] text-[#FF5A00] dark:text-[#09090B] shadow-xs'
                : 'text-slate-600 dark:text-zinc-400 hover:text-navy dark:hover:text-[#F5C451]'
            }`}
          >
            COD vs Online/UPI
          </button>
        </div>
      </div>

      {/* Interactive Inspector Strip */}
      {activePoint && (
        <div className="ty-surface-soft grid grid-cols-2 sm:grid-cols-5 gap-2 rounded-xl px-3.5 py-2.5 text-xs">
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400 dark:text-zinc-500">
              Bucket
            </div>
            <div className="font-extrabold text-navy dark:text-amber-50">{activePoint.label}</div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400 dark:text-zinc-500">
              Total Payment
            </div>
            <div className="font-extrabold text-[#0C831F] dark:text-emerald-400 tabular-nums">
              {formatINR(activePoint.paymentPaise, currency)}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400 dark:text-zinc-500">
              Orders / Delivered
            </div>
            <div className="font-extrabold text-navy dark:text-amber-50 tabular-nums">
              {activePoint.orders} / {activePoint.delivered}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400 dark:text-zinc-500">
              COD vs Online
            </div>
            <div className="font-bold text-slate-700 dark:text-zinc-300 tabular-nums">
              {formatINR(activePoint.codPaise, currency)} /{' '}
              {formatINR(activePoint.onlineOrUpiPaise, currency)}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400 dark:text-zinc-500">
              Platform Revenue
            </div>
            <div className="font-extrabold text-[#FF5A00] dark:text-[#F5C451] tabular-nums">
              {formatINR(activePoint.revenuePaise, currency)}
            </div>
          </div>
        </div>
      )}

      {/* Responsive SVG Chart */}
      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[520px] h-60 select-none">
          {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
            const y = padTop + plotH * (1 - tick);
            const val = Math.round(maxPayment * tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke={gridStroke}
                  strokeDasharray="3 3"
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-500 dark:fill-zinc-400 text-[10px] font-semibold"
                >
                  {formatINR(val, currency)}
                </text>
              </g>
            );
          })}

          {data.map((d, i) => {
            const cx = padLeft + i * stepX + stepX / 2;
            const x = cx - barW / 2;
            const totalH = (d.paymentPaise / maxPayment) * plotH;
            const codH = (d.codPaise / maxPayment) * plotH;
            const onlineH = (d.onlineOrUpiPaise / maxPayment) * plotH;
            const isHovered = hoverIdx === i;

            return (
              <g
                key={d.label + i}
                className="cursor-pointer"
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
              >
                <rect
                  x={padLeft + i * stepX}
                  y={padTop}
                  width={stepX}
                  height={plotH}
                  fill={isHovered ? hoverBg : 'transparent'}
                  rx={6}
                />

                {metricView === 'payments_orders' ? (
                  <rect
                    x={x}
                    y={padTop + plotH - totalH}
                    width={barW}
                    height={Math.max(totalH > 0 ? 3 : 0, totalH)}
                    rx={5}
                    fill={isHovered ? primaryBarHover : primaryBar}
                    style={{ transition: 'all 0.25s ease' }}
                  />
                ) : (
                  <>
                    <rect
                      x={x}
                      y={padTop + plotH - codH}
                      width={barW}
                      height={Math.max(codH > 0 ? 2 : 0, codH)}
                      rx={4}
                      fill={codBar}
                    />
                    <rect
                      x={x}
                      y={padTop + plotH - codH - onlineH}
                      width={barW}
                      height={Math.max(onlineH > 0 ? 2 : 0, onlineH)}
                      rx={4}
                      fill={onlineBar}
                    />
                  </>
                )}

                {i % labelStep === 0 && (
                  <text
                    x={cx}
                    y={height - 12}
                    textAnchor="middle"
                    className="fill-slate-500 dark:fill-zinc-400 text-[10px] font-semibold"
                  >
                    {d.label}
                  </text>
                )}
              </g>
            );
          })}

          {metricView === 'payments_orders' && data.length > 1 && (
            <>
              <polyline
                fill="none"
                stroke={lineStroke}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={orderLinePoints}
              />
              {data.map((d, i) => {
                const cx = padLeft + i * stepX + stepX / 2;
                const cy = padTop + plotH - (d.orders / maxOrders) * plotH;
                return (
                  <circle
                    key={`pt-${i}`}
                    cx={cx}
                    cy={cy}
                    r={hoverIdx === i ? 5.5 : 3.2}
                    fill={lineStroke}
                    stroke={isDark ? '#0B0B0F' : '#FFFFFF'}
                    strokeWidth="1.5"
                  />
                );
              })}
            </>
          )}
        </svg>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-zinc-300 pt-2 border-t border-orange-100 dark:border-[#D4AF37]/15">
        {metricView === 'payments_orders' ? (
          <>
            <span className="flex items-center gap-1.5 font-semibold">
              <span className="h-2.5 w-2.5 rounded-xs bg-navy dark:bg-[#D4AF37] inline-block" /> Total Payment ({currency})
            </span>
            <span className="flex items-center gap-1.5 font-semibold">
              <span className="h-2.5 w-2.5 rounded-full bg-[#FF5A00] dark:bg-[#F5C451] inline-block" /> Order Volume Trend
            </span>
          </>
        ) : (
          <>
            <span className="flex items-center gap-1.5 font-semibold">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#FF5A00] dark:bg-[#F5C451] inline-block" /> Cash on Delivery (COD)
            </span>
            <span className="flex items-center gap-1.5 font-semibold">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#0C831F] dark:bg-emerald-400 inline-block" /> Online / Doorstep UPI
            </span>
          </>
        )}
      </div>
    </div>
  );
}
