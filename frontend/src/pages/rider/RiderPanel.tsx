import { useCallback, useEffect, useState } from 'react';
import {
  Bike,
  Wallet,
  AlertTriangle,
  MapPin,
  Navigation,
  CheckCircle2,
  QrCode,
  Banknote,
} from 'lucide-react';
import { apiFetch, formatINR } from '../../api/client';
import { useApp } from '../../context/AppContext';
import { LedgerEntry, Order } from '../../types';
import { StatusBadge } from '../../components/StatusBadge';

export function RiderPanel() {
  const { user, demoLogin, refreshUser, socket, showToast } = useApp();
  const [tab, setTab] = useState<'active' | 'available' | 'ledger'>('active');
  const [myOrders, setMyOrders] = useState<Order[]>([]);
  const [availableOrders, setAvailableOrders] = useState<Order[]>([]);
  const [cashInHandPaise, setCashInHandPaise] = useState(0);
  const [cashLimitPaise, setCashLimitPaise] = useState(200000);
  const [codBlocked, setCodBlocked] = useState(false);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [pickupOtpMap, setPickupOtpMap] = useState<Record<string, string>>({});
  const [deliveryOtpMap, setDeliveryOtpMap] = useState<Record<string, string>>({});
  const [collectionModeMap, setCollectionModeMap] = useState<
    Record<string, 'cash' | 'upi_doorstep'>
  >({});

  const isAllowed = user && user.role === 'delivery_partner';

  const loadRiderData = useCallback(async () => {
    if (!isAllowed) return;
    const [myRes, availRes, ledgerRes] = await Promise.all([
      apiFetch<{ orders: Order[] }>('/orders'),
      apiFetch<{
        orders: Order[];
        cashInHandPaise: number;
        cashLimitPaise: number;
        codBlocked: boolean;
      }>('/riders/available-orders'),
      apiFetch<{ entries: LedgerEntry[] }>('/ledger'),
    ]);
    setMyOrders(myRes.orders);
    setAvailableOrders(availRes.orders);
    setCashInHandPaise(availRes.cashInHandPaise);
    setCashLimitPaise(availRes.cashLimitPaise);
    setCodBlocked(availRes.codBlocked);
    setLedger(ledgerRes.entries);
  }, [isAllowed]);

  useEffect(() => {
    loadRiderData().catch(() => {});
  }, [loadRiderData]);

  useEffect(() => {
    if (!socket || !isAllowed) return;
    const refresh = () => loadRiderData();
    socket.on('order:updated', refresh);
    socket.on('rider:assigned', refresh);
    return () => {
      socket.off('order:updated', refresh);
      socket.off('rider:assigned', refresh);
    };
  }, [socket, isAllowed, loadRiderData]);

  if (!isAllowed) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <div className="rounded-2xl bg-white p-8 text-center border border-slate-200 shadow-xs space-y-4">
          <Bike className="w-12 h-12 text-saffron mx-auto" />
          <h2 className="text-xl font-extrabold text-navy">TownYaar Delivery Partner Panel</h2>
          <p className="text-sm text-slate-600">
            Accept city trips, verify Pickup &amp; Delivery OTPs, collect COD Cash or Doorstep UPI QR, and track your Cash-in-Hand limit.
          </p>
          <button
            onClick={() => demoLogin('delivery_partner')}
            className="rounded-xl bg-saffron px-5 py-2.5 text-sm font-bold text-white"
          >
            Login as Demo Rider (Vikram Rawat — Ramnagar)
          </button>
        </div>
      </div>
    );
  }

  const isOnline = user.riderProfile?.isOnline ?? false;
  const earningsBalancePaise = user.riderProfile?.earningsBalancePaise ?? 0;
  const totalDeliveries = user.riderProfile?.totalDeliveries ?? 0;

  const toggleOnline = async () => {
    await apiFetch('/riders/toggle-online', {
      method: 'POST',
      body: JSON.stringify({ isOnline: !isOnline }),
    });
    await refreshUser();
    showToast(`You are now ${!isOnline ? 'ONLINE' : 'OFFLINE'}`);
  };

  const acceptTrip = async (orderId: string) => {
    try {
      await apiFetch(`/orders/${orderId}/assign-rider`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      await loadRiderData();
      setTab('active');
      showToast('Trip accepted!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not accept trip');
    }
  };

  const handlePickup = async (orderId: string) => {
    const otp = pickupOtpMap[orderId] || '';
    try {
      await apiFetch(`/orders/${orderId}/pickup`, {
        method: 'POST',
        body: JSON.stringify({ pickupOtp: otp }),
      });
      await loadRiderData();
      showToast('Pickup OTP verified! On the way to customer.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Pickup OTP failed');
    }
  };

  const handleDeliver = async (order: Order) => {
    const otp = deliveryOtpMap[order._id] || '';
    const mode =
      collectionModeMap[order._id] ||
      (order.paymentMethod === 'upi_on_delivery' ? 'upi_doorstep' : 'cash');
    try {
      await apiFetch(`/orders/${order._id}/deliver`, {
        method: 'POST',
        body: JSON.stringify({ deliveryOtp: otp, collectionMode: mode }),
      });
      await Promise.all([loadRiderData(), refreshUser()]);
      showToast(`Order ${order.orderNumber} Delivered! Trip payout credited.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delivery verification failed');
    }
  };

  const cashPercent = Math.min(100, Math.round((cashInHandPaise / Math.max(1, cashLimitPaise)) * 100));

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 space-y-5">
      {/* Rider Status & COD Limit Bar */}
      <div className="rounded-2xl bg-white p-5 border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy text-white">
              <Bike className="w-6 h-6 text-saffron" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-navy">{user.name}</h1>
              <p className="text-xs text-slate-500">
                {user.riderProfile?.vehicleNumber || 'TownYaar Rider'} • {totalDeliveries} deliveries completed
              </p>
            </div>
          </div>

          <button
            onClick={toggleOnline}
            className={`rounded-full px-4 py-2 text-xs font-extrabold transition ${
              isOnline ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'
            }`}
          >
            {isOnline ? '● ONLINE (Ready for Trips)' : '○ OFFLINE'}
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5">
            <div className="text-xs font-bold text-emerald-700">Trip Earnings Payable</div>
            <div className="text-xl font-black text-emerald-900 mt-0.5">
              {formatINR(earningsBalancePaise)}
            </div>
          </div>

          <div
            className={`rounded-xl border p-3.5 ${
              codBlocked ? 'bg-rose-50 border-rose-300' : 'bg-amber-50 border-amber-200'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-bold">
              <span className={codBlocked ? 'text-rose-700' : 'text-amber-800'}>
                COD Cash-in-Hand (Owed to TownYaar)
              </span>
              <span>
                {formatINR(cashInHandPaise)} / {formatINR(cashLimitPaise)}
              </span>
            </div>
            <div className="mt-2 h-2 w-full rounded-full bg-white overflow-hidden">
              <div
                className={`h-full ${codBlocked ? 'bg-rose-600' : 'bg-saffron'}`}
                style={{ width: `${cashPercent}%` }}
              />
            </div>
            {codBlocked && (
              <p className="mt-1.5 flex items-center gap-1 text-[11px] font-bold text-rose-700">
                <AlertTriangle className="w-3.5 h-3.5" />
                Cash limit reached! Deposit COD cash with City Manager to unlock COD trips.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2">
        {[
          { id: 'active', label: `My Assigned Trips (${myOrders.length})` },
          { id: 'available', label: `Open City Queue (${availableOrders.length})` },
          { id: 'ledger', label: 'Earnings & COD Ledger' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as typeof tab)}
            className={`rounded-xl px-4 py-2 text-xs font-bold border ${
              tab === t.id
                ? 'bg-navy text-white border-navy'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'available' && (
        <div className="space-y-3">
          {availableOrders.length === 0 ? (
            <div className="rounded-2xl bg-white p-8 text-center border border-slate-200 text-sm text-slate-500">
              No unassigned orders in your city right now.
            </div>
          ) : (
            availableOrders.map((order) => {
              const store = typeof order.storeId === 'object' ? order.storeId : null;
              return (
                <div
                  key={order._id}
                  className="rounded-2xl bg-white p-4 border border-slate-200 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-navy">{order.orderNumber}</span>
                      <StatusBadge status={order.status} />
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-bold uppercase">
                        {order.paymentMethod.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      Pickup: <span className="font-semibold">{store?.name}</span> ({store?.address})
                    </p>
                    <p className="text-xs text-slate-500">
                      Drop: {order.deliveryAddress.fullAddress} ({order.deliveryAddress.distanceKm} km)
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-extrabold text-emerald-700 mb-1">
                      Earn {formatINR(order.pricing.riderPayoutPaise)}
                    </div>
                    <button
                      onClick={() => acceptTrip(order._id)}
                      className="rounded-xl bg-saffron px-4 py-2 text-xs font-bold text-white"
                    >
                      Accept Delivery
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'active' && (
        <div className="space-y-4">
          {myOrders.length === 0 ? (
            <div className="rounded-2xl bg-white p-8 text-center border border-slate-200 text-sm text-slate-500">
              No assigned trips yet. Check &quot;Open City Queue&quot; or wait for City Manager dispatch.
            </div>
          ) : (
            myOrders.map((order) => {
              const store = typeof order.storeId === 'object' ? order.storeId : null;
              const cust = typeof order.customerId === 'object' ? order.customerId : null;
              const [sLng, sLat] = store?.location?.coordinates || [79.1265, 29.3948];
              const collectionMode =
                collectionModeMap[order._id] ||
                (order.paymentMethod === 'upi_on_delivery' ? 'upi_doorstep' : 'cash');

              return (
                <div
                  key={order._id}
                  className="rounded-2xl bg-white p-5 border border-slate-200 shadow-xs space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-navy">{order.orderNumber}</span>
                        <StatusBadge status={order.status} />
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        Collect: <span className="font-bold text-navy">{order.paymentStatus === 'paid' ? 'PREPAID (₹0)' : formatINR(order.pricing.grandTotalPaise)}</span> • Your payout: {formatINR(order.pricing.riderPayoutPaise)}
                      </p>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2 text-xs">
                    <div className="rounded-xl bg-slate-50 p-3 space-y-1">
                      <div className="font-bold text-navy flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-saffron" /> Pickup From Store
                      </div>
                      <p className="font-semibold">{store?.name}</p>
                      <p className="text-slate-500">{store?.address}</p>
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${sLat},${sLng}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-saffron font-bold pt-1"
                      >
                        <Navigation className="w-3 h-3" /> Open Store in Maps
                      </a>
                    </div>

                    <div className="rounded-xl bg-slate-50 p-3 space-y-1">
                      <div className="font-bold text-navy flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-forest" /> Deliver To Customer
                      </div>
                      <p className="font-semibold">
                        {cust?.name} (+91 {cust?.phone})
                      </p>
                      <p className="text-slate-500">{order.deliveryAddress.fullAddress}</p>
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${order.deliveryAddress.lat},${order.deliveryAddress.lng}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-forest font-bold pt-1"
                      >
                        <Navigation className="w-3 h-3" /> Open Customer in Maps
                      </a>
                    </div>
                  </div>

                  {/* Step 1: Pickup OTP */}
                  {['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP'].includes(order.status) && (
                    <div className="rounded-xl bg-purple-50 border border-purple-200 p-4 space-y-2">
                      <p className="text-xs font-bold text-purple-900">
                        Step 1: Enter 4-Digit Pickup OTP from {store?.name} (No cash paid to shop)
                      </p>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          maxLength={4}
                          placeholder="Pickup OTP"
                          value={pickupOtpMap[order._id] || ''}
                          onChange={(e) =>
                            setPickupOtpMap((m) => ({ ...m, [order._id]: e.target.value }))
                          }
                          className="w-36 rounded-xl border border-purple-300 bg-white px-3 py-2 text-center font-bold tracking-widest text-sm"
                        />
                        <button
                          onClick={() => handlePickup(order._id)}
                          className="flex-1 rounded-xl bg-purple-700 py-2 text-xs font-bold text-white"
                        >
                          Verify Pickup &amp; Start Delivery
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Step 2: Delivery OTP + COD / Doorstep UPI */}
                  {order.status === 'OUT_FOR_DELIVERY' && (
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 space-y-3">
                      <p className="text-xs font-bold text-emerald-900">
                        Step 2: Collect Payment &amp; Verify Customer&apos;s 4-Digit Delivery OTP
                      </p>

                      {order.paymentStatus !== 'paid' && (
                        <div className="space-y-2">
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setCollectionModeMap((m) => ({ ...m, [order._id]: 'cash' }))
                              }
                              className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold ${
                                collectionMode === 'cash'
                                  ? 'border-saffron bg-white text-saffron'
                                  : 'border-emerald-200 text-slate-600'
                              }`}
                            >
                              <Banknote className="w-4 h-4" /> Cash ({formatINR(order.pricing.grandTotalPaise)})
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setCollectionModeMap((m) => ({ ...m, [order._id]: 'upi_doorstep' }))
                              }
                              className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold ${
                                collectionMode === 'upi_doorstep'
                                  ? 'border-forest bg-white text-forest'
                                  : 'border-emerald-200 text-slate-600'
                              }`}
                            >
                              <QrCode className="w-4 h-4" /> Doorstep UPI QR
                            </button>
                          </div>

                          {collectionMode === 'upi_doorstep' && (
                            <div className="rounded-xl bg-white p-3 border border-emerald-200 text-center text-xs">
                              <p className="font-bold text-navy">
                                TownYaar Official UPI QR — {formatINR(order.pricing.grandTotalPaise)}
                              </p>
                              <p className="text-slate-500">
                                UPI ID: <span className="font-mono font-bold">townyaar@icici</span> (Money goes directly to TownYaar — ₹0 added to your Cash-in-Hand!)
                              </p>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="flex gap-2">
                        <input
                          type="text"
                          maxLength={4}
                          placeholder="Delivery OTP"
                          value={deliveryOtpMap[order._id] || ''}
                          onChange={(e) =>
                            setDeliveryOtpMap((m) => ({ ...m, [order._id]: e.target.value }))
                          }
                          className="w-36 rounded-xl border border-emerald-300 bg-white px-3 py-2 text-center font-bold tracking-widest text-sm"
                        />
                        <button
                          onClick={() => handleDeliver(order)}
                          className="flex-1 flex items-center justify-center gap-1 rounded-xl bg-forest py-2 text-xs font-bold text-white"
                        >
                          <CheckCircle2 className="w-4 h-4" /> Complete Delivery
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'ledger' && (
        <div className="rounded-2xl bg-white p-5 border border-slate-200 space-y-3">
          <div className="flex items-center gap-2 font-extrabold text-navy">
            <Wallet className="w-5 h-5 text-saffron" />
            <span>Rider Earnings &amp; Cash-in-Hand Ledger</span>
          </div>
          {ledger.length === 0 ? (
            <p className="text-xs text-slate-500">No ledger entries yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {ledger.map((l) => (
                <div key={l._id} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold text-navy">{l.entryType.replace(/_/g, ' ')}</div>
                    <div className="text-slate-500">{l.note}</div>
                  </div>
                  <div
                    className={`font-extrabold ${
                      l.direction === 'credit' ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {l.direction === 'credit' ? '+' : 'Debt '}
                    {formatINR(l.amountPaise)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
