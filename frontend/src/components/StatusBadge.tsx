import { OrderStatus } from '../types';

const STATUS_STYLE: Record<OrderStatus, string> = {
  PENDING_PAYMENT: 'bg-amber-100 text-amber-800 border-amber-200',
  PENDING_SHOP_ACCEPTANCE: 'bg-orange-100 text-orange-800 border-orange-200',
  ACCEPTED: 'bg-sky-100 text-sky-800 border-sky-200',
  PREPARING: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  READY_FOR_PICKUP: 'bg-purple-100 text-purple-800 border-purple-200',
  OUT_FOR_DELIVERY: 'bg-blue-100 text-blue-800 border-blue-200',
  DELIVERED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  REJECTED: 'bg-rose-100 text-rose-800 border-rose-200',
  CANCELLED: 'bg-slate-200 text-slate-700 border-slate-300',
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
        STATUS_STYLE[status] || 'bg-slate-100 text-slate-700'
      }`}
    >
      {status.replace(/_/g, ' ')}
    </span>
  );
}
