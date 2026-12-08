import { OrderStatus } from '../types';

const STATUS_STYLE: Record<OrderStatus, string> = {
  PENDING_PAYMENT:
    'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-700/40',
  PENDING_SHOP_ACCEPTANCE:
    'bg-orange-100 text-[#FF5A00] border-orange-200 dark:bg-[#D4AF37]/15 dark:text-[#F5C451] dark:border-[#D4AF37]/40',
  ACCEPTED:
    'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-700/40',
  PREPARING:
    'bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-700/40',
  READY_FOR_PICKUP:
    'bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-700/40',
  OUT_FOR_DELIVERY:
    'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-700/40',
  DELIVERED:
    'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-700/40',
  REJECTED:
    'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-700/40',
  CANCELLED:
    'bg-slate-200 text-slate-700 border-slate-300 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700',
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
        STATUS_STYLE[status] ||
        'bg-slate-100 text-slate-700 border-slate-200 dark:bg-zinc-800 dark:text-zinc-300'
      }`}
    >
      {status.replace(/_/g, ' ')}
    </span>
  );
}
