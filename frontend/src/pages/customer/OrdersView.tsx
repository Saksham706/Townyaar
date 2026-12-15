import React, { useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  MapPin,
  Navigation,
  Package,
  PackageCheck,
  Phone,
  Star,
  Store,
  Trash2,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import { apiFetch, formatINR, getToken, uploadImageFile } from '../../api/client';
import { useApp } from '../../context/AppContext';
import { Order } from '../../types';
import { StatusBadge } from '../../components/StatusBadge';

interface OrdersViewProps {
  orders: Order[];
  currency: string;
  onBackToShop: () => void;
  onCancelOrder: (orderId: string, reason: string) => Promise<void>;
  onDeleteOrder: (orderId: string) => Promise<void>;
  onSubmitReview: (orderId: string, rating: number, comment: string) => Promise<void>;
  onProductReviewed?: () => void;
}

const CANCEL_REASONS = [
  'Ordered by mistake',
  'Changed delivery address',
  'Taking too long to deliver',
  'Want to modify items',
  'Other',
];

const TRACKING_STEPS: Array<{ key: Order['status']; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { key: 'PENDING_SHOP_ACCEPTANCE', label: 'Order Placed', icon: ClipboardCheck },
  { key: 'ACCEPTED', label: 'Accepted by Store', icon: Store },
  { key: 'PREPARING', label: 'Preparing Order', icon: Package },
  { key: 'READY_FOR_PICKUP', label: 'Ready for Pickup', icon: PackageCheck },
  { key: 'OUT_FOR_DELIVERY', label: 'Out for Delivery', icon: Truck },
  { key: 'DELIVERED', label: 'Delivered', icon: CheckCircle2 },
];

type OrderTab = 'all' | 'ordered' | 'arriving' | 'delivered' | 'cancelled';

const ORDERED_STATUSES: Order['status'][] = [
  'PENDING_PAYMENT',
  'PENDING_SHOP_ACCEPTANCE',
  'ACCEPTED',
  'PREPARING',
];
const ARRIVING_STATUSES: Order['status'][] = ['READY_FOR_PICKUP', 'OUT_FOR_DELIVERY'];
const DELIVERED_STATUSES: Order['status'][] = ['DELIVERED'];
const CANCELLED_STATUSES: Order['status'][] = ['CANCELLED', 'REJECTED'];

export function OrdersView({
  orders,
  currency,
  onBackToShop,
  onCancelOrder,
  onDeleteOrder,
  onSubmitReview,
  onProductReviewed,
}: OrdersViewProps) {
  const { showToast } = useApp();
  const [statusTab, setStatusTab] = useState<OrderTab>('all');
  const [detailOrderId, setDetailOrderId] = useState<string | null>(null);
  const [trackOrderId, setTrackOrderId] = useState<string | null>(null);
  const [cancelOrderId, setCancelOrderId] = useState<string | null>(null);

  const [cancelReasonPick, setCancelReasonPick] = useState<string>(CANCEL_REASONS[0]);
  const [cancelCustomReason, setCancelCustomReason] = useState<string>('');
  const [cancelling, setCancelling] = useState(false);

  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState<string>('');
  const [submittingReview, setSubmittingReview] = useState(false);

  // Per-product review with photo uploads
  const [prodReviewDraft, setProdReviewDraft] = useState<
    Record<
      string,
      { rating: number; comment: string; photos: string[]; uploading?: boolean; submitted?: boolean }
    >
  >({});

  const handleProductPhotoUpload = async (
    productId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const token = getToken();
    if (!token) return;

    setProdReviewDraft((prev) => ({
      ...prev,
      [productId]: {
        rating: prev[productId]?.rating ?? 5,
        comment: prev[productId]?.comment ?? '',
        photos: prev[productId]?.photos ?? [],
        uploading: true,
      },
    }));

    try {
      const uploaded: string[] = [];
      for (const file of files.slice(0, 4)) {
        const url = await uploadImageFile(file);
        if (url) uploaded.push(url);
      }
      setProdReviewDraft((prev) => {
        const curr = prev[productId] || { rating: 5, comment: '', photos: [] };
        return {
          ...prev,
          [productId]: {
            ...curr,
            photos: [...curr.photos, ...uploaded].slice(0, 4),
            uploading: false,
          },
        };
      });
      if (uploaded.length > 0) showToast('Photo(s) added to review');
    } catch {
      showToast('Photo upload failed');
      setProdReviewDraft((prev) => ({
        ...prev,
        [productId]: {
          rating: prev[productId]?.rating ?? 5,
          comment: prev[productId]?.comment ?? '',
          photos: prev[productId]?.photos ?? [],
          uploading: false,
        },
      }));
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmitProductReview = async (orderId: string, productId: string) => {
    const draft = prodReviewDraft[productId] || { rating: 5, comment: '', photos: [] };
    try {
      await apiFetch(`/products/${productId}/reviews`, {
        method: 'POST',
        body: JSON.stringify({
          orderId,
          rating: draft.rating,
          comment: draft.comment.trim(),
          photos: draft.photos,
        }),
      });
      setProdReviewDraft((prev) => ({
        ...prev,
        [productId]: { ...draft, submitted: true },
      }));
      showToast('Product review published!');
      onProductReviewed?.();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to submit review');
    }
  };

  // Always read latest live order object from orders array (so Socket.IO updates reflect live!)
  const detailOrder = orders.find((o) => o._id === detailOrderId) || null;
  const trackOrder = orders.find((o) => o._id === trackOrderId) || null;
  const cancelTarget = orders.find((o) => o._id === cancelOrderId) || null;

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget) return;
    const finalReason =
      cancelReasonPick === 'Other'
        ? cancelCustomReason.trim() || 'Cancelled by customer'
        : cancelCustomReason.trim()
          ? `${cancelReasonPick} — ${cancelCustomReason.trim()}`
          : cancelReasonPick;

    setCancelling(true);
    await onCancelOrder(cancelTarget._id, finalReason);
    setCancelling(false);
    setCancelOrderId(null);
    setCancelCustomReason('');
    setCancelReasonPick(CANCEL_REASONS[0]);
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailOrder) return;
    setSubmittingReview(true);
    await onSubmitReview(detailOrder._id, reviewRating, reviewComment.trim());
    setSubmittingReview(false);
    setReviewComment('');
  };

  const filteredOrders = orders.filter((o) => {
    if (statusTab === 'ordered') return ORDERED_STATUSES.includes(o.status);
    if (statusTab === 'arriving') return ARRIVING_STATUSES.includes(o.status);
    if (statusTab === 'delivered') return DELIVERED_STATUSES.includes(o.status);
    if (statusTab === 'cancelled') return CANCELLED_STATUSES.includes(o.status);
    return true;
  });

  const tabCounts = {
    all: orders.length,
    ordered: orders.filter((o) => ORDERED_STATUSES.includes(o.status)).length,
    arriving: orders.filter((o) => ARRIVING_STATUSES.includes(o.status)).length,
    delivered: orders.filter((o) => DELIVERED_STATUSES.includes(o.status)).length,
    cancelled: orders.filter((o) => CANCELLED_STATUSES.includes(o.status)).length,
  };

  return (
    <>
      <div className="w-full max-w-5xl mx-auto space-y-5 sm:space-y-6 pb-10 animate-ty-enter min-w-0">
      {/* Header */}
      <div className="flex items-start sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl sm:text-2xl font-black text-navy dark:text-white">
            My Orders ({orders.length})
          </h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Track live order status, view details, or manage active orders • Past orders auto-delete after 30 days
          </p>
        </div>
        <button
          type="button"
          onClick={onBackToShop}
          className="shrink-0 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#15151C] px-3 py-1.5 sm:px-4 sm:py-2 text-xs font-bold text-navy dark:text-white hover:border-[#FF5A00] dark:hover:border-[#F5C451] transition cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Shop
        </button>
      </div>

      {/* Status Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto border-b border-orange-200/70 dark:border-zinc-800 pb-3">
        {[
          { id: 'all' as const, label: 'All Orders', count: tabCounts.all },
          { id: 'ordered' as const, label: 'Ordered', count: tabCounts.ordered },
          { id: 'arriving' as const, label: 'Arriving', count: tabCounts.arriving },
          { id: 'delivered' as const, label: 'Delivered', count: tabCounts.delivered },
          { id: 'cancelled' as const, label: 'Cancelled', count: tabCounts.cancelled },
        ].map((tab) => {
          const active = statusTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusTab(tab.id)}
              className={`shrink-0 inline-flex items-center gap-1.5 sm:gap-2 rounded-full px-3 py-1.5 sm:px-4 sm:py-2 text-xs font-extrabold border transition cursor-pointer ${
                active
                  ? 'border-[#FF5A00] bg-[#FF5A00] text-white dark:border-[#F5C451] dark:bg-[#F5C451] dark:text-zinc-950 shadow-xs'
                  : 'border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#15151C] text-slate-600 dark:text-zinc-300 hover:border-[#FF5A00]/60 dark:hover:border-[#F5C451]/60'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                  active
                    ? 'bg-white/25 text-white dark:bg-zinc-950/20 dark:text-zinc-950'
                    : 'bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Order Cards Grid */}
      {filteredOrders.length === 0 ? (
        <div className="ty-card rounded-3xl p-12 text-center space-y-2">
          <Package className="w-10 h-10 text-slate-300 dark:text-zinc-600 mx-auto" />
          <p className="font-bold text-sm text-slate-700 dark:text-zinc-300">
            {orders.length === 0 ? 'No orders placed yet' : `No ${statusTab} orders found`}
          </p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2">
          {filteredOrders.map((order) => {
            const storeObj = typeof order.storeId === 'object' ? order.storeId : null;
            const canCancel = ![
              'OUT_FOR_DELIVERY',
              'DELIVERED',
              'CANCELLED',
              'REJECTED',
            ].includes(order.status);

            const isActive = !['DELIVERED', 'CANCELLED', 'REJECTED'].includes(order.status);

            return (
              <div
                key={order._id}
                className="ty-card ty-card-interactive min-w-0 w-full overflow-hidden rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3 min-w-0">
                  <div className="flex items-start justify-between gap-2 sm:gap-3 min-w-0">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        <span className="text-sm sm:text-base font-black text-navy dark:text-white">
                          {order.orderNumber}
                        </span>
                        <StatusBadge status={order.status} />
                      </div>
                      <p className="text-[11px] sm:text-xs text-slate-500 dark:text-zinc-400 mt-1 truncate">
                        {storeObj?.name || 'Local Store'} •{' '}
                        {new Date(order.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-base sm:text-lg font-black text-[#FF5A00] dark:text-[#F5C451]">
                        {formatINR(order.pricing.grandTotalPaise, currency)}
                      </div>
                      <div className="text-[10px] font-bold uppercase text-slate-400">
                        {order.paymentMethod.replace(/_/g, ' ')}
                      </div>
                    </div>
                  </div>

                  {/* Item Preview */}
                  <div className="rounded-xl bg-slate-50/80 dark:bg-[#0E0E13] border border-slate-200/60 dark:border-zinc-800/80 p-3 space-y-1 min-w-0">
                    {order.items.slice(0, 2).map((item, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-zinc-200 min-w-0"
                      >
                        <span className="font-semibold truncate min-w-0">
                          {item.quantity}x {item.name} ({item.variantLabel})
                        </span>
                        <span className="font-bold shrink-0">
                          {formatINR(item.lineTotalPaise, currency)}
                        </span>
                      </div>
                    ))}
                    {order.items.length > 2 && (
                      <div className="text-[11px] font-bold text-[#FF5A00] dark:text-[#F5C451]">
                        +{order.items.length - 2} more item(s)
                      </div>
                    )}
                  </div>

                  {/* Address & Active OTP Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-zinc-400 min-w-0">
                    <span className="inline-flex items-center gap-1 min-w-0 max-w-full sm:max-w-[70%]">
                      <MapPin className="w-3.5 h-3.5 text-[#FF5A00] dark:text-[#F5C451] shrink-0" />
                      <span className="font-bold text-navy dark:text-zinc-200 shrink-0">
                        {order.deliveryAddress.label}:
                      </span>{' '}
                      <span className="truncate">{order.deliveryAddress.fullAddress}</span>
                    </span>
                    {isActive && (
                      <span className="shrink-0 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 text-[11px] font-black text-emerald-700 dark:text-emerald-400">
                        OTP: {order.deliveryOtp}
                      </span>
                    )}
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => setDetailOrderId(order._id)}
                    className="flex-1 min-w-[100px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-[#191922] px-2.5 sm:px-3.5 py-2 text-xs font-bold text-navy dark:text-white hover:border-[#FF5A00] dark:hover:border-[#F5C451] transition cursor-pointer whitespace-nowrap"
                  >
                    <Eye className="w-3.5 h-3.5 shrink-0" />
                    View Details
                  </button>
                  <button
                    type="button"
                    onClick={() => setTrackOrderId(order._id)}
                    className="flex-1 min-w-[100px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#FF5A00] dark:bg-[#F5C451] px-2.5 sm:px-3.5 py-2 text-xs font-black text-white dark:text-zinc-950 hover:brightness-105 transition cursor-pointer whitespace-nowrap"
                  >
                    <Navigation className="w-3.5 h-3.5 shrink-0" />
                    Track Order
                  </button>
                  {canCancel ? (
                    <button
                      type="button"
                      onClick={() => setCancelOrderId(order._id)}
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-rose-200 dark:border-rose-900/60 px-3 py-2 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition cursor-pointer whitespace-nowrap"
                    >
                      Cancel
                    </button>
                  ) : ['DELIVERED', 'CANCELLED', 'REJECTED'].includes(order.status) ? (
                    <button
                      type="button"
                      aria-label="Delete order"
                      title="Delete order from history"
                      onClick={() => onDeleteOrder(order._id)}
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 dark:border-zinc-700 text-slate-400 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 dark:hover:border-rose-800 dark:hover:bg-rose-950/30 dark:hover:text-rose-400 transition cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
      </div>

      {/* VIEW DETAILS MODAL */}
      {detailOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm"
            onClick={() => setDetailOrderId(null)}
          />
          <div className="relative z-10 w-full max-w-lg ty-card rounded-3xl p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto space-y-4 animate-ty-enter">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-zinc-800 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-black text-navy dark:text-white">
                    Order {detailOrder.orderNumber}
                  </h3>
                  <StatusBadge status={detailOrder.status} />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                  Placed on {new Date(detailOrder.createdAt).toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailOrderId(null)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Ordered Products */}
            <div className="space-y-2">
              <div className="text-[11px] font-black uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                Ordered Products
              </div>
              <div className="rounded-2xl bg-slate-50 dark:bg-[#0E0E13] border border-slate-200/70 dark:border-zinc-800 divide-y divide-slate-200/60 dark:divide-zinc-800">
                {detailOrder.items.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <div className="font-bold text-navy dark:text-white">
                        {item.quantity}x {item.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                        {item.variantLabel} • {formatINR(item.unitPricePaise, currency)} each
                      </div>
                    </div>
                    <span className="font-black text-navy dark:text-white">
                      {formatINR(item.lineTotalPaise, currency)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Delivery Address */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-black uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                Delivery Address
              </div>
              <div className="rounded-2xl bg-slate-50 dark:bg-[#0E0E13] border border-slate-200/70 dark:border-zinc-800 p-3.5 text-xs space-y-1">
                <div className="flex items-center gap-1.5 font-extrabold text-navy dark:text-white">
                  <MapPin className="w-3.5 h-3.5 text-[#FF5A00] dark:text-[#F5C451]" />
                  {detailOrder.deliveryAddress.label}
                </div>
                <p className="text-slate-600 dark:text-zinc-300">
                  {detailOrder.deliveryAddress.fullAddress}
                  {detailOrder.deliveryAddress.landmark
                    ? `, ${detailOrder.deliveryAddress.landmark}`
                    : ''}
                </p>
              </div>
            </div>

            {/* Payment & Pricing Summary */}
            <div className="rounded-2xl bg-slate-50 dark:bg-[#0E0E13] border border-slate-200/70 dark:border-zinc-800 p-3.5 space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-600 dark:text-zinc-400">
                <span>Items Subtotal</span>
                <span>{formatINR(detailOrder.pricing.itemsTotalPaise, currency)}</span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-zinc-400">
                <span>Delivery Fee</span>
                <span>
                  {detailOrder.pricing.deliveryFeePaise === 0
                    ? 'FREE'
                    : formatINR(detailOrder.pricing.deliveryFeePaise, currency)}
                </span>
              </div>
              <div className="flex justify-between font-black text-sm text-navy dark:text-white pt-1.5 border-t border-slate-200/70 dark:border-zinc-800">
                <span>Grand Total ({detailOrder.paymentMethod.replace(/_/g, ' ')})</span>
                <span className="text-[#FF5A00] dark:text-[#F5C451]">
                  {formatINR(detailOrder.pricing.grandTotalPaise, currency)}
                </span>
              </div>
            </div>

            {/* Active Delivery OTP */}
            {!['DELIVERED', 'CANCELLED', 'REJECTED'].includes(detailOrder.status) && (
              <div className="flex items-center justify-between rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 px-4 py-3">
                <div className="text-xs">
                  <div className="font-black text-emerald-700 dark:text-emerald-400 uppercase">
                    Delivery OTP
                  </div>
                  <div className="text-slate-600 dark:text-zinc-300">Share with rider on arrival</div>
                </div>
                <div className="rounded-xl bg-white dark:bg-zinc-900 px-3.5 py-1 border border-emerald-300 dark:border-emerald-700 text-lg font-black tracking-widest text-navy dark:text-white">
                  {detailOrder.deliveryOtp}
                </div>
              </div>
            )}

            {/* Per-Product Review & Photo Upload when Delivered */}
            {detailOrder.status === 'DELIVERED' && (
              <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-zinc-800">
                <div className="text-xs font-black uppercase tracking-wider text-navy dark:text-white">
                  Rate &amp; Review Delivered Products (with Photos)
                </div>
                {detailOrder.items.map((item) => {
                  const pid = String(item.storeProductId);
                  const draft = prodReviewDraft[pid] || {
                    rating: 5,
                    comment: '',
                    photos: [],
                  };
                  return (
                    <div
                      key={pid}
                      className="rounded-2xl bg-slate-50 dark:bg-[#0E0E13] border border-slate-200/70 dark:border-zinc-800 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-navy dark:text-white truncate">
                          {item.name} ({item.variantLabel})
                        </span>
                        {draft.submitted ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Reviewed
                          </span>
                        ) : (
                          <div className="flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <button
                                key={s}
                                type="button"
                                onClick={() =>
                                  setProdReviewDraft((p) => ({
                                    ...p,
                                    [pid]: { ...draft, rating: s },
                                  }))
                                }
                                className="cursor-pointer"
                              >
                                <Star
                                  className={`w-4 h-4 ${
                                    s <= draft.rating
                                      ? 'fill-amber-400 text-amber-400'
                                      : 'text-slate-300 dark:text-zinc-700'
                                  }`}
                                />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {!draft.submitted && (
                        <>
                          <input
                            type="text"
                            value={draft.comment}
                            onChange={(e) =>
                              setProdReviewDraft((p) => ({
                                ...p,
                                [pid]: { ...draft, comment: e.target.value },
                              }))
                            }
                            placeholder={`How was ${item.name}?`}
                            className="ty-input w-full rounded-xl px-3 py-1.5 text-xs"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#15151C] px-3 py-1.5 text-[11px] font-bold text-navy dark:text-white cursor-pointer">
                              <Camera className="w-3.5 h-3.5 text-[#FF5A00] dark:text-[#F5C451]" />
                              {draft.uploading ? 'Uploading...' : 'Upload Photos'}
                              <input
                                type="file"
                                accept="image/*"
                                multiple
                                disabled={draft.uploading || draft.photos.length >= 4}
                                onChange={(e) => handleProductPhotoUpload(pid, e)}
                                className="hidden"
                              />
                            </label>
                            <button
                              type="button"
                              disabled={draft.uploading}
                              onClick={() => handleSubmitProductReview(detailOrder._id, pid)}
                              className="ty-btn-accent rounded-xl px-3.5 py-1.5 text-[11px] font-black cursor-pointer"
                            >
                              Submit Review
                            </button>
                          </div>
                          {draft.photos.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {draft.photos.map((url, idx) => (
                                <div
                                  key={idx}
                                  className="relative h-12 w-12 rounded-lg overflow-hidden border border-slate-200 dark:border-zinc-700"
                                >
                                  <img src={url} alt="" className="h-full w-full object-cover" />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setProdReviewDraft((p) => ({
                                        ...p,
                                        [pid]: {
                                          ...draft,
                                          photos: draft.photos.filter((_, i) => i !== idx),
                                        },
                                      }))
                                    }
                                    className="absolute right-0.5 top-0.5 rounded-full bg-slate-900/80 p-0.5 text-white cursor-pointer"
                                  >
                                    <X className="w-2.5 h-2.5" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Overall Delivery Review Section if Delivered */}
            {detailOrder.status === 'DELIVERED' && !detailOrder.review?.rating && (
              <form
                onSubmit={handleReviewSubmit}
                className="space-y-2 pt-2 border-t border-slate-100 dark:border-zinc-800"
              >
                <div className="text-xs font-extrabold text-navy dark:text-white">
                  Rate Your Order
                </div>
                <div className="flex gap-2">
                  <select
                    value={reviewRating}
                    onChange={(e) => setReviewRating(Number(e.target.value))}
                    className="ty-input rounded-xl px-2.5 py-2 text-xs font-bold"
                  >
                    {[5, 4, 3, 2, 1].map((r) => (
                      <option key={r} value={r}>
                        {r} ★
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder="Share your feedback..."
                    className="ty-input flex-1 rounded-xl px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={submittingReview}
                    className="ty-btn-accent rounded-xl px-4 py-2 text-xs font-black cursor-pointer"
                  >
                    {submittingReview ? '...' : 'Submit'}
                  </button>
                </div>
              </form>
            )}

            {detailOrder.review?.rating && (
              <div className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-bold">
                <CheckCircle2 className="w-4 h-4" />
                Rated {detailOrder.review.rating}/5{' '}
                {detailOrder.review.comment ? `— "${detailOrder.review.comment}"` : ''}
              </div>
            )}
          </div>
        </div>
      )}

      {/* LIVE ORDER TRACKING MODAL */}
      {trackOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm"
            onClick={() => setTrackOrderId(null)}
          />
          <div className="relative z-10 w-full max-w-2xl ty-card rounded-3xl p-5 sm:p-6 shadow-2xl space-y-5 animate-ty-enter">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-zinc-800 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <Truck className="w-4 h-4 text-[#FF5A00] dark:text-[#F5C451]" />
                  <h3 className="text-base font-black text-navy dark:text-white">
                    Live Order Tracking
                  </h3>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                  {trackOrder.orderNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTrackOrderId(null)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {['CANCELLED', 'REJECTED'].includes(trackOrder.status) ? (
              <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/50 p-4 text-center space-y-2">
                <XCircle className="w-8 h-8 text-rose-500 mx-auto" />
                <div className="text-sm font-black text-rose-600 dark:text-rose-400">
                  Order {trackOrder.status}
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto pb-1">
                <div className="relative min-w-[520px] pt-1 pb-2">
                  {(() => {
                    const activeIdx = Math.max(
                      0,
                      TRACKING_STEPS.findIndex((s) => s.key === trackOrder.status),
                    );
                    const progressPct = (activeIdx / (TRACKING_STEPS.length - 1)) * 100;
                    return (
                      <>
                        {/* Background connecting line */}
                        <div className="absolute top-6 left-[8.33%] right-[8.33%] h-0.5 bg-slate-200 dark:bg-zinc-800 rounded-full" />
                        {/* Active progress line */}
                        <div
                          className="absolute top-6 left-[8.33%] h-0.5 bg-[#FF5A00] dark:bg-[#F5C451] rounded-full transition-all duration-500"
                          style={{ width: `${(progressPct * 83.34) / 100}%` }}
                        />
                        <div className="relative grid grid-cols-6 gap-1">
                          {TRACKING_STEPS.map((step, idx) => {
                            const completed = activeIdx >= idx;
                            const isCurrent = activeIdx === idx;
                            const StepIcon = step.icon;
                            return (
                              <div key={step.key} className="flex flex-col items-center text-center gap-2">
                                <div
                                  className={`relative z-10 flex h-10 w-10 items-center justify-center rounded-full border-2 transition-all ${
                                    isCurrent
                                      ? 'bg-[#FF5A00] dark:bg-[#F5C451] border-orange-200 dark:border-[#F5C451]/40 text-white dark:text-zinc-950 shadow-md shadow-orange-500/25 scale-105'
                                      : completed
                                        ? 'bg-[#FF5A00] dark:bg-[#F5C451] border-[#FF5A00] dark:border-[#F5C451] text-white dark:text-zinc-950'
                                        : 'bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-700 text-slate-400 dark:text-zinc-500'
                                  }`}
                                >
                                  <StepIcon className="w-4 h-4" />
                                </div>
                                <div className="space-y-0.5 px-0.5">
                                  <p
                                    className={`text-[11px] leading-tight font-bold ${
                                      isCurrent
                                        ? 'text-[#FF5A00] dark:text-[#F5C451] font-black'
                                        : completed
                                          ? 'text-navy dark:text-white'
                                          : 'text-slate-400 dark:text-zinc-500'
                                    }`}
                                  >
                                    {step.label}
                                  </p>
                                  {isCurrent && (
                                    <span className="inline-block rounded-full bg-emerald-50 dark:bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                                      Live
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </>
                    );
                  })()}
                </div>
              </div>
            )}

            {/* Rider & OTP Box */}
            {!['DELIVERED', 'CANCELLED', 'REJECTED'].includes(trackOrder.status) && (
              <div className="rounded-2xl bg-slate-50 dark:bg-[#0E0E13] border border-slate-200/70 dark:border-zinc-800 p-3.5 flex items-center justify-between gap-3">
                <div className="text-xs space-y-0.5">
                  <div className="font-extrabold text-navy dark:text-white">
                    {trackOrder.deliveryPartnerId &&
                    typeof trackOrder.deliveryPartnerId === 'object'
                      ? `Rider: ${trackOrder.deliveryPartnerId.name}`
                      : 'Assigning nearest rider...'}
                  </div>
                  {trackOrder.deliveryPartnerId &&
                    typeof trackOrder.deliveryPartnerId === 'object' && (
                      <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-zinc-400">
                        <Phone className="w-3 h-3" /> +91 {trackOrder.deliveryPartnerId.phone}
                      </div>
                    )}
                </div>
                <div className="text-right">
                  <div className="text-[10px] font-bold uppercase text-slate-400">OTP</div>
                  <div className="text-base font-black tracking-widest text-[#FF5A00] dark:text-[#F5C451]">
                    {trackOrder.deliveryOtp}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* CANCEL ORDER REASON MODAL */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm"
            onClick={() => setCancelOrderId(null)}
          />
          <form
            onSubmit={handleConfirmCancel}
            className="relative z-10 w-full max-w-md ty-card rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4 animate-ty-enter"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-zinc-800 pb-3">
              <div>
                <h3 className="text-base font-black text-navy dark:text-white">
                  Cancel Order {cancelTarget.orderNumber}
                </h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                  Please select a reason for cancelling this order
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCancelOrderId(null)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              {CANCEL_REASONS.map((reason) => (
                <label
                  key={reason}
                  className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-bold cursor-pointer transition ${
                    cancelReasonPick === reason
                      ? 'border-[#FF5A00] bg-orange-50/70 text-[#FF5A00] dark:border-[#F5C451] dark:bg-[#F5C451]/10 dark:text-[#F5C451]'
                      : 'border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300'
                  }`}
                >
                  <input
                    type="radio"
                    name="cancelReason"
                    checked={cancelReasonPick === reason}
                    onChange={() => setCancelReasonPick(reason)}
                    className="accent-[#FF5A00] dark:accent-[#F5C451]"
                  />
                  {reason}
                </label>
              ))}
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                {cancelReasonPick === 'Other'
                  ? 'Please specify your reason *'
                  : 'Additional details (optional)'}
              </label>
              <input
                type="text"
                required={cancelReasonPick === 'Other'}
                value={cancelCustomReason}
                onChange={(e) => setCancelCustomReason(e.target.value)}
                placeholder="Write a brief reason..."
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCancelOrderId(null)}
                className="flex-1 rounded-xl border border-slate-200 dark:border-zinc-700 py-2.5 text-xs font-bold text-slate-600 dark:text-zinc-300 cursor-pointer"
              >
                Keep Order
              </button>
              <button
                type="submit"
                disabled={cancelling}
                className="flex-1 rounded-xl bg-rose-600 hover:bg-rose-700 py-2.5 text-xs font-black text-white disabled:opacity-50 cursor-pointer"
              >
                {cancelling ? 'Cancelling...' : 'Confirm Cancel'}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
