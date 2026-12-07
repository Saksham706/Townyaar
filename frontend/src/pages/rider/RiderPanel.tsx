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
  ListChecks,
} from 'lucide-react';
import { apiFetch, formatINR } from '../../api/client';
import { useApp } from '../../context/AppContext';
import { LedgerEntry, Order } from '../../types';
import { StatusBadge } from '../../components/StatusBadge';
import { DashboardLayout, SidebarNavItem } from '../../components/DashboardLayout';

export function RiderPanel() {
  const { user, platformConfig, refreshUser, socket, showToast } = useApp();
  const [section, setSection] = useState<'active' | 'available' | 'ledger'>('active');
  const [myOrders, setMyOrders] = useState<Order[]>([]);
  const [availableOrders, setAvailableOrders] = useState<Order[]>([]);
  const [cashInHandPaise, setCashInHandPaise] = useState(0);
  const [cashLimitPaise, setCashLimitPaise] = useState(0);
  const [codBlocked, setCodBlocked] = useState(false);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [pickupOtpMap, setPickupOtpMap] = useState<Record<string, string>>({});
  const [deliveryOtpMap, setDeliveryOtpMap] = useState<Record<string, string>>({});
  const [collectionModeMap, setCollectionModeMap] = useState<
    Record<string, 'cash' | 'upi_doorstep'>
  >({});

  const loadRiderData = useCallback(async () => {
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
  }, []);

  useEffect(() => {
    loadRiderData().catch(() => {});
  }, [loadRiderData]);

  useEffect(() => {
    if (!socket) return;
    const refresh = () => loadRiderData();
    socket.on('order:updated', refresh);
    socket.on('rider:assigned', refresh);
    return () => {
      socket.off('order:updated', refresh);
      socket.off('rider:assigned', refresh);
    };
  }, [socket, loadRiderData]);

  if (!user) return null;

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
      setSection('active');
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

  const cashPercent =
    cashLimitPaise > 0 ? Math.min(100, Math.round((cashInHandPaise / cashLimitPaise) * 100)) : 0;

  const navItems: SidebarNavItem[] = [
    { id: 'active', label: 'My Assigned Trips', icon: Bike, badge: myOrders.length },
    { id: 'available', label: 'Open City Queue', icon: ListChecks, badge: availableOrders.length },
    { id: 'ledger', label: 'Earnings & COD Ledger', icon: Wallet },
  ];

  return (
    <DashboardLayout
      roleBadge="Delivery Partner"
      title={`Rider Hub — ${user.name}`}
      subtitle={`${user.riderProfile?.vehicleNumber || user.riderProfile?.vehicleType || 'Fleet'} • ${totalDeliveries} deliveries completed`}
      navItems={navItems}
      activeId={section}
      onSelect={(id) => setSection(id as typeof section)}
      sidebarExtra={
        <div className="space-y-2.5">
          <button
            onClick={toggleOnline}
            className={`w-full rounded-xl py-2 text-xs font-extrabold transition ${
              isOnline ? 'bg-emerald-500 text-white' : 'bg-white/10 text-slate-300'
            }`}
          >
            {isOnline ? '● ONLINE (Active)' : '○ OFFLINE'}
          </button>
          <div className="rounded-xl bg-white/10 p-2.5 text-xs">
            <div className="flex justify-between text-[10px] text-slate-300">
              <span>COD Cash</span>
              <span>
                {formatINR(cashInHandPaise)} / {formatINR(cashLimitPaise)}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full rounded-full bg-white/20 overflow-hidden">
              <div
                className={`h-full ${codBlocked ? 'bg-rose-400' : 'bg-saffron'}`}
                style={{ width: `${cashPercent}%` }}
              />
            </div>
          </div>
        </div>
      }
      headerActions={
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-1.5 text-right">
          <div className="text-[10px] font-bold text-emerald-700 uppercase">Earnings</div>
          <div className="text-sm font-black text-emerald-900">
            {formatINR(earningsBalancePaise)}
          </div>
        </div>
      }
    >
      {codBlocked && (
        <div className="mb-4 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-bold text-rose-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          Cash-in-Hand limit reached! Deposit collected COD cash with your City Admin to unlock new COD trips.
        </div>
      )}

      {section === 'available' && (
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

      {section === 'active' && (
        <div className="space-y-4">
          {myOrders.length === 0 ? (
            <div className="rounded-2xl bg-white p-8 text-center border border-slate-200 text-sm text-slate-500">
              No assigned trips yet. Check &quot;Open City Queue&quot; or wait for Admin dispatch.
            </div>
          ) : (
            myOrders.map((order) => {
              const store = typeof order.storeId === 'object' ? order.storeId : null;
              const cust = typeof order.customerId === 'object' ? order.customerId : null;
              const coords = store?.location?.coordinates;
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
                        Collect:{' '}
                        <span className="font-bold text-navy">
                          {order.paymentStatus === 'paid'
                            ? 'PREPAID (₹0)'
                            : formatINR(order.pricing.grandTotalPaise)}
                        </span>{' '}
                        • Your payout: {formatINR(order.pricing.riderPayoutPaise)}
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
                      {coords && (
                        <a
                          href={`https://www.google.com/maps/search/?api=1&query=${coords[1]},${coords[0]}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-saffron font-bold pt-1"
                        >
                          <Navigation className="w-3 h-3" /> Open Store in Maps
                        </a>
                      )}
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

                  {['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP'].includes(order.status) && (
                    <div className="rounded-xl bg-purple-50 border border-purple-200 p-4 space-y-2">
                      <p className="text-xs font-bold text-purple-900">
                        Step 1: Enter 4-Digit Pickup OTP from {store?.name}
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
                              disabled={!platformConfig?.upiId}
                              onClick={() =>
                                setCollectionModeMap((m) => ({ ...m, [order._id]: 'upi_doorstep' }))
                              }
                              className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold disabled:opacity-40 ${
                                collectionMode === 'upi_doorstep'
                                  ? 'border-forest bg-white text-forest'
                                  : 'border-emerald-200 text-slate-600'
                              }`}
                            >
                              <QrCode className="w-4 h-4" /> Doorstep UPI QR
                            </button>
                          </div>

                          {collectionMode === 'upi_doorstep' && platformConfig?.upiId && (
                            <div className="rounded-xl bg-white p-3 border border-emerald-200 text-center text-xs">
                              <p className="font-bold text-navy">
                                {platformConfig.upiMerchantName} Official UPI —{' '}
                                {formatINR(order.pricing.grandTotalPaise)}
                              </p>
                              <p className="text-slate-500">
                                UPI ID:{' '}
                                <span className="font-mono font-bold">{platformConfig.upiId}</span>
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
                          className="flex-1 flex items-center justify-center gap-1 rounded-xl bg-[#0C831F] py-2 text-xs font-bold text-white"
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

      {section === 'ledger' && (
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
    </DashboardLayout>
  );
}
