import { useState } from 'react';
import { formatINR } from '../api/client';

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

  // Build order trend polyline points
  const orderLinePoints = data
    .map((d, i) => {
      const cx = padLeft + i * stepX + stepX / 2;
      const cy = padTop + plotH - (d.orders / maxOrders) * plotH;
      return `${cx},${cy}`;
    })
    .join(' ');

  const labelStep = data.length > 14 ? Math.ceil(data.length / 8) : 1;

  return (
    <div className="rounded-2xl bg-white p-5 border border-slate-200 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-extrabold text-navy text-sm sm:text-base">
            Orders &amp; Total Payment Trend
          </h3>
          <p className="text-xs text-slate-500">
            Hover any bar to inspect exact orders, delivered count, and payment breakdown
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setMetricView('payments_orders')}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              metricView === 'payments_orders'
                ? 'bg-white text-navy shadow-xs'
                : 'text-slate-600'
            }`}
          >
            Payment &amp; Orders
          </button>
          <button
            type="button"
            onClick={() => setMetricView('payment_split')}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              metricView === 'payment_split'
                ? 'bg-white text-navy shadow-xs'
                : 'text-slate-600'
            }`}
          >
            COD vs Online/UPI
          </button>
        </div>
      </div>

      {/* Interactive Inspector Strip */}
      {activePoint && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs">
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400">Bucket</div>
            <div className="font-extrabold text-navy">{activePoint.label}</div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400">Total Payment</div>
            <div className="font-extrabold text-[#0C831F]">
              {formatINR(activePoint.paymentPaise, currency)}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400">Orders / Delivered</div>
            <div className="font-extrabold text-navy">
              {activePoint.orders} / {activePoint.delivered}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400">COD vs Online</div>
            <div className="font-bold text-slate-700">
              {formatINR(activePoint.codPaise, currency)} /{' '}
              {formatINR(activePoint.onlineOrUpiPaise, currency)}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400">Platform Revenue</div>
            <div className="font-extrabold text-saffron">
              {formatINR(activePoint.revenuePaise, currency)}
            </div>
          </div>
        </div>
      )}

      {/* Responsive SVG Chart */}
      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[520px] h-60 select-none">
          {/* Y-axis horizontal gridlines */}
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
                  stroke="#E2E8F0"
                  strokeDasharray="3 3"
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] font-semibold"
                >
                  {formatINR(val, currency)}
                </text>
              </g>
            );
          })}

          {/* Bars */}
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
                {/* Invisible wider hit zone */}
                <rect
                  x={padLeft + i * stepX}
                  y={padTop}
                  width={stepX}
                  height={plotH}
                  fill={isHovered ? '#F1F5F9' : 'transparent'}
                  rx={4}
                />

                {metricView === 'payments_orders' ? (
                  <rect
                    x={x}
                    y={padTop + plotH - totalH}
                    width={barW}
                    height={Math.max(totalH > 0 ? 3 : 0, totalH)}
                    rx={4}
                    fill={isHovered ? '#0C831F' : '#0F2C4C'}
                  />
                ) : (
                  <>
                    <rect
                      x={x}
                      y={padTop + plotH - codH}
                      width={barW}
                      height={Math.max(codH > 0 ? 2 : 0, codH)}
                      rx={3}
                      fill="#FF6B00"
                    />
                    <rect
                      x={x}
                      y={padTop + plotH - codH - onlineH}
                      width={barW}
                      height={Math.max(onlineH > 0 ? 2 : 0, onlineH)}
                      rx={3}
                      fill="#0C831F"
                    />
                  </>
                )}

                {i % labelStep === 0 && (
                  <text
                    x={cx}
                    y={height - 12}
                    textAnchor="middle"
                    className="fill-slate-500 text-[10px] font-semibold"
                  >
                    {d.label}
                  </text>
                )}
              </g>
            );
          })}

          {/* Orders overlay line in Payment & Orders view */}
          {metricView === 'payments_orders' && data.length > 1 && (
            <>
              <polyline
                fill="none"
                stroke="#FF6B00"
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
                    r={hoverIdx === i ? 5 : 3}
                    fill="#FF6B00"
                    stroke="#ffffff"
                    strokeWidth="1.5"
                  />
                );
              })}
            </>
          )}
        </svg>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 pt-1 border-t border-slate-100">
        {metricView === 'payments_orders' ? (
          <>
            <span className="flex items-center gap-1.5 font-semibold">
              <span className="h-2.5 w-2.5 rounded-xs bg-navy inline-block" /> Total Payment (₹)
            </span>
            <span className="flex items-center gap-1.5 font-semibold">
              <span className="h-2.5 w-2.5 rounded-full bg-saffron inline-block" /> Order Volume Trend
            </span>
          </>
        ) : (
          <>
            <span className="flex items-center gap-1.5 font-semibold">
              <span className="h-2.5 w-2.5 rounded-xs bg-saffron inline-block" /> Cash on Delivery (COD)
            </span>
            <span className="flex items-center gap-1.5 font-semibold">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#0C831F] inline-block" /> Online / Doorstep UPI
            </span>
          </>
        )}
      </div>
    </div>
  );
}
