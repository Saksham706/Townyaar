import React, { useCallback, useEffect, useState } from 'react';
import { Bike, Store as StoreIcon, Banknote, CheckCircle, UserPlus } from 'lucide-react';
import { apiFetch, formatINR } from '../../api/client';
import { useApp } from '../../context/AppContext';
import { Order, Store, User } from '../../types';
import { StatusBadge } from '../../components/StatusBadge';

interface CityAnalytics {
  totalOrders: number;
  deliveredOrders: number;
  activeOrders: number;
  gmvPaise: number;
  codOrders: number;
  onlineOrders: number;
  storesCount: number;
  ridersCount: number;
}

export function CityManagerPanel() {
  const { user, socket, showToast } = useApp();
  const [tab, setTab] = useState<'dispatch' | 'riders' | 'stores' | 'provision'>('dispatch');
  const [analytics, setAnalytics] = useState<CityAnalytics | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [riders, setRiders] = useState<User[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [assignRiderMap, setAssignRiderMap] = useState<Record<string, string>>({});
  const [newStaff, setNewStaff] = useState({
    phone: '',
    name: '',
    role: 'store_owner' as 'store_owner' | 'delivery_partner',
    vehicleNumber: '',
  });

  const cityId =
    user?.cityId && typeof user.cityId === 'object' ? user.cityId._id : user?.cityId;
  const cityName =
    user?.cityId && typeof user.cityId === 'object' ? user.cityId.name : 'Assigned City';

  const loadCityData = useCallback(async () => {
    const storeQuery = cityId ? `?cityId=${cityId}&includeUnapproved=true` : '?includeUnapproved=true';
    const [aRes, oRes, rRes, sRes] = await Promise.all([
      apiFetch<CityAnalytics>('/admin/analytics'),
      apiFetch<{ orders: Order[] }>('/orders'),
      apiFetch<{ riders: User[] }>('/riders'),
      apiFetch<{ stores: Store[] }>(`/stores${storeQuery}`),
    ]);
    setAnalytics(aRes);
    setOrders(oRes.orders);
    setRiders(rRes.riders);
    setStores(sRes.stores);
  }, [cityId]);

  useEffect(() => {
    loadCityData().catch(() => {});
  }, [loadCityData]);

  useEffect(() => {
    if (!socket) return;
    const refresh = () => loadCityData();
    socket.on('order:created', refresh);
    socket.on('order:updated', refresh);
    socket.on('rider:assigned', refresh);
    return () => {
      socket.off('order:created', refresh);
      socket.off('order:updated', refresh);
      socket.off('rider:assigned', refresh);
    };
  }, [socket, loadCityData]);

  const assignRider = async (orderId: string) => {
    const riderId = assignRiderMap[orderId] || riders.find((r) => r.riderProfile?.isOnline)?._id;
    if (!riderId) return showToast('Select a delivery partner');
    try {
      await apiFetch(`/orders/${orderId}/assign-rider`, {
        method: 'POST',
        body: JSON.stringify({ riderId }),
      });
      await loadCityData();
      showToast('Rider assigned!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Assignment failed');
    }
  };

  const recordCashDeposit = async (rider: User) => {
    const amountPaise = rider.riderProfile?.cashInHandPaise ?? 0;
    if (amountPaise <= 0) return;
    try {
      await apiFetch('/ledger/rider-deposit', {
        method: 'POST',
        body: JSON.stringify({ riderId: rider._id, amountPaise }),
      });
      await loadCityData();
      showToast(`Recorded ${formatINR(amountPaise)} COD deposit from ${rider.name}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to record deposit');
    }
  };

  const settleRiderEarnings = async (rider: User) => {
    const amountPaise = rider.riderProfile?.earningsBalancePaise ?? 0;
    if (amountPaise <= 0) return;
    try {
      await apiFetch('/ledger/rider-payout', {
        method: 'POST',
        body: JSON.stringify({ riderId: rider._id, amountPaise }),
      });
      await loadCityData();
      showToast(`Paid ${formatINR(amountPaise)} earnings to ${rider.name}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to settle earnings');
    }
  };

  const toggleStoreApproval = async (store: Store) => {
    await apiFetch(`/stores/${store._id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isApproved: !store.isApproved }),
    });
    await loadCityData();
    showToast(`${store.name} ${!store.isApproved ? 'approved' : 'unapproved'}`);
  };

  const handleProvisionAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          phone: newStaff.phone,
          name: newStaff.name,
          role: newStaff.role,
          cityId: cityId || undefined,
          vehicleNumber: newStaff.role === 'delivery_partner' ? newStaff.vehicleNumber : undefined,
        }),
      });
      setNewStaff({ phone: '', name: '', role: 'store_owner', vehicleNumber: '' });
      await loadCityData();
      showToast('Account created in your city!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create account');
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-navy">Admin Portal — {cityName}</h1>
        <p className="text-sm text-slate-500">
          City dispatch, rider COD cash reconciliation, store approvals &amp; local partner provisioning
        </p>
      </div>

      {analytics && (
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="rounded-2xl bg-white p-4 border border-slate-200">
            <div className="text-xs font-bold text-slate-500">City GMV</div>
            <div className="text-2xl font-black text-navy mt-1">{formatINR(analytics.gmvPaise)}</div>
          </div>
          <div className="rounded-2xl bg-white p-4 border border-slate-200">
            <div className="text-xs font-bold text-slate-500">Active / Total Orders</div>
            <div className="text-2xl font-black text-saffron mt-1">
              {analytics.activeOrders} / {analytics.totalOrders}
            </div>
          </div>
          <div className="rounded-2xl bg-white p-4 border border-slate-200">
            <div className="text-xs font-bold text-slate-500">City Stores</div>
            <div className="text-2xl font-black text-navy mt-1">{analytics.storesCount}</div>
          </div>
          <div className="rounded-2xl bg-white p-4 border border-slate-200">
            <div className="text-xs font-bold text-slate-500">City Riders</div>
            <div className="text-2xl font-black text-forest mt-1">{analytics.ridersCount}</div>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'dispatch', label: `Live Dispatch (${orders.length})`, icon: Bike },
          { id: 'riders', label: `Rider Cash Desk (${riders.length})`, icon: Banknote },
          { id: 'stores', label: `City Stores (${stores.length})`, icon: StoreIcon },
          { id: 'provision', label: 'Add Store Owner / Rider', icon: UserPlus },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold border ${
                tab === t.id
                  ? 'bg-navy text-white border-navy'
                  : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              <Icon className="w-4 h-4" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'dispatch' && (
        <div className="space-y-3">
          {orders.length === 0 ? (
            <div className="rounded-2xl bg-white p-8 text-center border border-slate-200 text-sm text-slate-500">
              No orders in {cityName} yet.
            </div>
          ) : (
            orders.map((order) => {
              const store = typeof order.storeId === 'object' ? order.storeId : null;
              const rider =
                order.deliveryPartnerId && typeof order.deliveryPartnerId === 'object'
                  ? order.deliveryPartnerId
                  : null;
              return (
                <div
                  key={order._id}
                  className="rounded-2xl bg-white p-4 border border-slate-200 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-navy">{order.orderNumber}</span>
                      <StatusBadge status={order.status} />
                      <span className="text-xs font-bold text-slate-600">
                        {formatINR(order.pricing.grandTotalPaise)} ({order.paymentMethod.toUpperCase()})
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      Store: <span className="font-semibold">{store?.name}</span> → Drop:{' '}
                      {order.deliveryAddress.fullAddress}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Pickup OTP:{' '}
                      <span className="font-mono font-bold text-navy">{order.pickupOtp}</span> •
                      Delivery OTP:{' '}
                      <span className="font-mono font-bold text-navy">{order.deliveryOtp}</span>
                    </p>
                  </div>

                  {['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP'].includes(order.status) ? (
                    <div className="flex items-center gap-2">
                      <select
                        value={assignRiderMap[order._id] || rider?._id || ''}
                        onChange={(e) =>
                          setAssignRiderMap((m) => ({ ...m, [order._id]: e.target.value }))
                        }
                        className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                      >
                        <option value="">Select Rider...</option>
                        {riders.map((r) => (
                          <option key={r._id} value={r._id}>
                            {r.name} ({r.riderProfile?.isOnline ? 'Online' : 'Offline'}) • COD{' '}
                            {formatINR(r.riderProfile?.cashInHandPaise ?? 0)}
                          </option>
                        ))}
                      </select>
                      <button
                        onClick={() => assignRider(order._id)}
                        className="rounded-xl bg-saffron px-4 py-2 text-xs font-bold text-white"
                      >
                        {rider ? 'Reassign' : 'Assign Rider'}
                      </button>
                    </div>
                  ) : (
                    <div className="text-xs font-semibold text-slate-500">
                      {rider ? `Rider: ${rider.name}` : 'No rider assigned'}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'riders' && (
        <div className="grid gap-4 md:grid-cols-2">
          {riders.map((r) => (
            <div key={r._id} className="rounded-2xl bg-white p-5 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-extrabold text-navy">{r.name}</h3>
                  <p className="text-xs text-slate-500">
                    +91 {r.phone} • {r.riderProfile?.vehicleNumber || r.riderProfile?.vehicleType} •{' '}
                    {r.riderProfile?.totalDeliveries} deliveries
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                    r.riderProfile?.isOnline
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {r.riderProfile?.isOnline ? 'ONLINE' : 'OFFLINE'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3">
                  <div className="text-amber-800 font-semibold">COD Cash-in-Hand</div>
                  <div className="text-lg font-black text-amber-950">
                    {formatINR(r.riderProfile?.cashInHandPaise ?? 0)}
                  </div>
                </div>
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
                  <div className="text-emerald-800 font-semibold">Earnings Payable</div>
                  <div className="text-lg font-black text-emerald-950">
                    {formatINR(r.riderProfile?.earningsBalancePaise ?? 0)}
                  </div>
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  disabled={(r.riderProfile?.cashInHandPaise ?? 0) === 0}
                  onClick={() => recordCashDeposit(r)}
                  className="flex-1 rounded-xl bg-navy py-2 text-xs font-bold text-white disabled:opacity-40"
                >
                  Record Cash Deposit
                </button>
                <button
                  disabled={(r.riderProfile?.earningsBalancePaise ?? 0) === 0}
                  onClick={() => settleRiderEarnings(r)}
                  className="flex-1 rounded-xl bg-forest py-2 text-xs font-bold text-white disabled:opacity-40"
                >
                  Pay Trip Earnings
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'stores' && (
        <div className="grid gap-4 md:grid-cols-2">
          {stores.map((s) => (
            <div
              key={s._id}
              className="rounded-2xl bg-white p-5 border border-slate-200 flex items-center justify-between gap-3"
            >
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-extrabold text-navy">{s.name}</h3>
                  {s.isApproved && <CheckCircle className="w-4 h-4 text-emerald-600" />}
                </div>
                <p className="text-xs text-slate-500">{s.address}</p>
                <p className="text-[11px] text-slate-400 mt-1">
                  FSSAI: {s.fssaiNumber || 'Not provided'} • Payable:{' '}
                  {formatINR(s.payableBalancePaise)}
                </p>
              </div>
              <button
                onClick={() => toggleStoreApproval(s)}
                className={`rounded-xl px-3.5 py-2 text-xs font-bold ${
                  s.isApproved ? 'bg-emerald-100 text-emerald-800' : 'bg-saffron text-white'
                }`}
              >
                {s.isApproved ? 'Approved' : 'Approve Store'}
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === 'provision' && (
        <form
          onSubmit={handleProvisionAccount}
          className="max-w-lg rounded-2xl bg-white p-6 border border-slate-200 space-y-3"
        >
          <h3 className="font-extrabold text-navy">
            Provision Store Owner or Delivery Partner ({cityName})
          </h3>
          <p className="text-xs text-slate-500">
            Store Owners created here can immediately sign in at <code>/store-owner/login</code> using their mobile OTP.
          </p>
          <input
            required
            maxLength={10}
            placeholder="10-digit Mobile Number"
            value={newStaff.phone}
            onChange={(e) => setNewStaff({ ...newStaff, phone: e.target.value.replace(/\D/g, '') })}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
          <input
            required
            placeholder="Full Name"
            value={newStaff.name}
            onChange={(e) => setNewStaff({ ...newStaff, name: e.target.value })}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
          <select
            value={newStaff.role}
            onChange={(e) =>
              setNewStaff({
                ...newStaff,
                role: e.target.value as 'store_owner' | 'delivery_partner',
              })
            }
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
          >
            <option value="store_owner">Store Owner</option>
            <option value="delivery_partner">Delivery Partner</option>
          </select>
          {newStaff.role === 'delivery_partner' && (
            <input
              placeholder="Vehicle Number (optional)"
              value={newStaff.vehicleNumber}
              onChange={(e) => setNewStaff({ ...newStaff, vehicleNumber: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
          )}
          <button type="submit" className="rounded-xl bg-saffron px-5 py-2 text-xs font-bold text-white">
            Create Account
          </button>
        </form>
      )}
    </div>
  );
}
