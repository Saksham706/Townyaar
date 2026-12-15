import React, { useCallback, useEffect, useState } from 'react';
import {
  Bike,
  Store as StoreIcon,
  Banknote,
  CheckCircle,
  UserPlus,
  ShoppingBag,
  TrendingUp,
  MapPin,
} from 'lucide-react';
import { apiFetch, formatINR } from '../../api/client';
import { useApp } from '../../context/AppContext';
import { Order, Store, User } from '../../types';
import { StatusBadge } from '../../components/StatusBadge';
import { DashboardLayout, SidebarNavItem } from '../../components/DashboardLayout';
import { RightDrawer } from '../../components/RightDrawer';
import { LiveGridDashboard } from '../../components/LiveGridDashboard';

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
  const [section, setSection] = useState<'dispatch' | 'grid' | 'riders' | 'stores'>('dispatch');
  const [provisionOpen, setProvisionOpen] = useState(false);
  const [dispatchTab, setDispatchTab] = useState<'active' | 'completed'>('active');

  const [analytics, setAnalytics] = useState<CityAnalytics | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [riders, setRiders] = useState<User[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [assignRiderMap, setAssignRiderMap] = useState<Record<string, string>>({});
  const [newStaff, setNewStaff] = useState({
    phone: '',
    name: '',
    role: 'delivery_partner' as 'delivery_partner' | 'store_owner',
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
      setNewStaff({ phone: '', name: '', role: 'delivery_partner', vehicleNumber: '' });
      setProvisionOpen(false);
      await loadCityData();
      showToast('Account created in your city!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create account');
    }
  };

  const navItems: SidebarNavItem[] = [
    { id: 'dispatch', label: 'Dispatch Board', icon: Bike, badge: orders.length },
    { id: 'grid', label: '6km² Grid & Activity', icon: MapPin },
    { id: 'riders', label: 'Riders & Cash Desk', icon: Banknote, badge: riders.length },
    { id: 'stores', label: 'City Stores', icon: StoreIcon, badge: stores.length },
  ];

  const activeOrders = orders.filter(
    (o) => !['DELIVERED', 'REJECTED', 'CANCELLED'].includes(o.status)
  );
  const completedOrders = orders.filter((o) =>
    ['DELIVERED', 'REJECTED', 'CANCELLED'].includes(o.status)
  );
  const shownOrders = dispatchTab === 'active' ? activeOrders : completedOrders;

  return (
    <DashboardLayout
      roleBadge={`Admin • ${cityName}`}
      title={`Admin Portal — ${cityName}`}
      subtitle="City dispatch, rider COD cash desk, store approvals & partner creation"
      navItems={navItems}
      activeId={section}
      onSelect={(id) => setSection(id as typeof section)}
      headerActions={
        <button
          type="button"
          onClick={() => setProvisionOpen(true)}
          className="ty-btn-accent inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer"
        >
          <UserPlus className="w-3.5 h-3.5" />
          <span>Create Rider / Store</span>
        </button>
      }
      sidebarExtra={
        analytics && (
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="ty-card rounded-xl p-2.5">
              <div className="text-[10px] font-bold text-slate-500 dark:text-zinc-400">
                City GMV
              </div>
              <div className="font-black text-navy dark:text-[#F5C451] tabular-nums mt-0.5">
                {formatINR(analytics.gmvPaise)}
              </div>
            </div>
            <div className="ty-card rounded-xl p-2.5">
              <div className="text-[10px] font-bold text-slate-500 dark:text-zinc-400">Active</div>
              <div className="font-black text-[#FF5A00] dark:text-emerald-400 tabular-nums mt-0.5">
                {analytics.activeOrders} orders
              </div>
            </div>
          </div>
        )
      }
    >
      {/* Top City KPI Strip */}
      {analytics && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-6">
          <div className="ty-card ty-card-interactive rounded-2xl p-4 relative overflow-hidden animate-ty-enter animate-ty-delay-1">
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#FF5A00] to-amber-400 dark:from-[#F5C451] dark:to-[#D4AF37]" />
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-zinc-400">
              <span>City GMV</span>
              <TrendingUp className="w-4 h-4 text-[#FF5A00] dark:text-[#F5C451]" />
            </div>
            <div className="text-2xl font-black text-navy dark:text-[#F5C451] mt-1.5 tabular-nums">
              {formatINR(analytics.gmvPaise)}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
              {analytics.deliveredOrders} delivered orders
            </div>
          </div>

          <div className="ty-card ty-card-interactive rounded-2xl p-4 relative overflow-hidden animate-ty-enter animate-ty-delay-2">
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-navy to-sky-500 dark:from-[#D4AF37] dark:to-amber-500" />
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-zinc-400">
              <span>Active Orders</span>
              <ShoppingBag className="w-4 h-4 text-navy dark:text-[#F5C451]" />
            </div>
            <div className="text-2xl font-black text-navy dark:text-amber-50 mt-1.5 tabular-nums">
              {analytics.activeOrders}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
              Out of {analytics.totalOrders} total orders
            </div>
          </div>

          <div className="ty-card ty-card-interactive rounded-2xl p-4 relative overflow-hidden animate-ty-enter animate-ty-delay-3">
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#0C831F] to-emerald-400" />
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-zinc-400">
              <span>Online Riders</span>
              <Bike className="w-4 h-4 text-[#0C831F] dark:text-emerald-400" />
            </div>
            <div className="text-2xl font-black text-[#0C831F] dark:text-emerald-400 mt-1.5 tabular-nums">
              {riders.filter((r) => r.riderProfile?.isOnline).length} / {riders.length}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
              Ready for dispatch
            </div>
          </div>

          <div className="ty-card ty-card-interactive rounded-2xl p-4 relative overflow-hidden animate-ty-enter animate-ty-delay-4">
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-500 to-[#FF5A00] dark:from-[#F5C451] dark:to-yellow-200" />
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-zinc-400">
              <span>City Stores</span>
              <StoreIcon className="w-4 h-4 text-[#FF5A00] dark:text-[#F5C451]" />
            </div>
            <div className="text-2xl font-black text-navy dark:text-[#F5C451] mt-1.5 tabular-nums">
              {stores.filter((s) => s.isApproved).length} / {stores.length}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
              Approved &amp; operating
            </div>
          </div>
        </div>
      )}

      {section === 'dispatch' && (
        <div className="space-y-4 animate-ty-enter">
          <div className="flex gap-2 border-b border-orange-200/70 dark:border-[#D4AF37]/20 pb-3">
            <button
              onClick={() => setDispatchTab('active')}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                dispatchTab === 'active'
                  ? 'ty-btn-accent'
                  : 'ty-card text-slate-600 dark:text-zinc-300'
              }`}
            >
              Active Orders ({activeOrders.length})
            </button>
            <button
              onClick={() => setDispatchTab('completed')}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                dispatchTab === 'completed'
                  ? 'ty-btn-accent'
                  : 'ty-card text-slate-600 dark:text-zinc-300'
              }`}
            >
              Completed / Cancelled ({completedOrders.length})
            </button>
          </div>

          {shownOrders.length === 0 ? (
            <div className="ty-card rounded-2xl p-8 text-center text-sm text-slate-500 dark:text-zinc-400">
              No orders in this tab.
            </div>
          ) : (
            shownOrders.map((order) => {
              const store = typeof order.storeId === 'object' ? order.storeId : null;
              const rider =
                order.deliveryPartnerId && typeof order.deliveryPartnerId === 'object'
                  ? order.deliveryPartnerId
                  : null;
              return (
                <div
                  key={order._id}
                  className="ty-card ty-card-interactive rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-navy dark:text-[#F5C451]">
                        {order.orderNumber}
                      </span>
                      <StatusBadge status={order.status} />
                      <span className="text-xs font-bold text-slate-600 dark:text-zinc-300 tabular-nums">
                        {formatINR(order.pricing.grandTotalPaise)} ({order.paymentMethod.toUpperCase()})
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-zinc-300">
                      Store: <span className="font-semibold">{store?.name}</span> → Drop:{' '}
                      {order.deliveryAddress.fullAddress}
                    </p>
                    <p className="text-[11px] text-slate-400 dark:text-zinc-500">
                      Pickup OTP:{' '}
                      <span className="font-mono font-bold text-navy dark:text-[#F5C451]">
                        {order.pickupOtp}
                      </span>{' '}
                      • Delivery OTP:{' '}
                      <span className="font-mono font-bold text-navy dark:text-[#F5C451]">
                        {order.deliveryOtp}
                      </span>
                    </p>
                  </div>

                  {['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP'].includes(order.status) ? (
                    <div className="flex items-center gap-2">
                      <select
                        value={assignRiderMap[order._id] || rider?._id || ''}
                        onChange={(e) =>
                          setAssignRiderMap((m) => ({ ...m, [order._id]: e.target.value }))
                        }
                        className="ty-input rounded-xl px-3 py-2 text-xs font-semibold"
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
                        className="ty-btn-accent rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
                      >
                        {rider ? 'Reassign' : 'Assign Rider'}
                      </button>
                    </div>
                  ) : (
                    <div className="text-xs font-semibold text-slate-500 dark:text-zinc-400">
                      {rider ? `Rider: ${rider.name}` : 'No rider assigned'}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {section === 'riders' && (
        <div className="grid gap-4 md:grid-cols-2 animate-ty-enter">
          {riders.map((r) => (
            <div
              key={r._id}
              className="ty-card ty-card-interactive rounded-2xl p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-extrabold text-navy dark:text-[#F5C451]">{r.name}</h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    +91 {r.phone} • {r.riderProfile?.vehicleNumber || r.riderProfile?.vehicleType} •{' '}
                    {r.riderProfile?.totalDeliveries} deliveries
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                    r.riderProfile?.isOnline
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-slate-200 text-slate-600 dark:bg-zinc-800 dark:text-zinc-400'
                  }`}
                >
                  {r.riderProfile?.isOnline ? 'ONLINE' : 'OFFLINE'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-amber-50 dark:bg-[#D4AF37]/10 border border-amber-200 dark:border-[#D4AF37]/30 p-3">
                  <div className="text-amber-800 dark:text-[#F5C451] font-semibold">
                    COD Cash-in-Hand
                  </div>
                  <div className="text-lg font-black text-amber-950 dark:text-amber-50 tabular-nums">
                    {formatINR(r.riderProfile?.cashInHandPaise ?? 0)}
                  </div>
                </div>
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-700/40 p-3">
                  <div className="text-emerald-800 dark:text-emerald-300 font-semibold">
                    Earnings Payable
                  </div>
                  <div className="text-lg font-black text-emerald-950 dark:text-emerald-200 tabular-nums">
                    {formatINR(r.riderProfile?.earningsBalancePaise ?? 0)}
                  </div>
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  disabled={(r.riderProfile?.cashInHandPaise ?? 0) === 0}
                  onClick={() => recordCashDeposit(r)}
                  className="flex-1 rounded-xl bg-navy dark:bg-[#1E1E26] dark:border dark:border-[#D4AF37]/40 py-2 text-xs font-bold text-white dark:text-[#F5C451] disabled:opacity-40 cursor-pointer"
                >
                  Record Cash Deposit
                </button>
                <button
                  disabled={(r.riderProfile?.earningsBalancePaise ?? 0) === 0}
                  onClick={() => settleRiderEarnings(r)}
                  className="flex-1 rounded-xl bg-[#0C831F] dark:bg-emerald-600 py-2 text-xs font-bold text-white disabled:opacity-40 cursor-pointer"
                >
                  Pay Trip Earnings
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {section === 'grid' && <LiveGridDashboard />}

      {section === 'stores' && (
        <div className="grid gap-4 md:grid-cols-2 animate-ty-enter">
          {stores.map((s) => (
            <div
              key={s._id}
              className="ty-card ty-card-interactive rounded-2xl p-5 flex items-center justify-between gap-3"
            >
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-extrabold text-navy dark:text-[#F5C451]">{s.name}</h3>
                  {s.isApproved && (
                    <CheckCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-zinc-400">{s.address}</p>
                <p className="text-[11px] text-slate-400 dark:text-zinc-500 mt-1 tabular-nums">
                  FSSAI: {s.fssaiNumber || 'Not provided'} • Payable:{' '}
                  {formatINR(s.payableBalancePaise)}
                </p>
              </div>
              <button
                onClick={() => toggleStoreApproval(s)}
                className={`rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer ${
                  s.isApproved
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'ty-btn-accent'
                }`}
              >
                {s.isApproved ? 'Approved' : 'Approve Store'}
              </button>
            </div>
          ))}
        </div>
      )}

      <RightDrawer
        open={provisionOpen}
        onClose={() => setProvisionOpen(false)}
        title={`Create Delivery Partner or Store Owner (${cityName})`}
        subtitle="Delivery Partners and Store Owners can also register directly on the website"
        widthClass="max-w-md"
      >
        <form onSubmit={handleProvisionAccount} className="space-y-4">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
              Mobile Number
            </label>
            <input
              required
              maxLength={10}
              placeholder="10-digit Mobile Number (e.g. 9876543210)"
              value={newStaff.phone}
              onChange={(e) => setNewStaff({ ...newStaff, phone: e.target.value.replace(/\D/g, '') })}
              className="ty-input w-full rounded-xl px-3 py-2.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
              Full Name
            </label>
            <input
              required
              placeholder="Full Name (e.g. Amit Bisht)"
              value={newStaff.name}
              onChange={(e) => setNewStaff({ ...newStaff, name: e.target.value })}
              className="ty-input w-full rounded-xl px-3 py-2.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
              Role
            </label>
            <select
              value={newStaff.role}
              onChange={(e) =>
                setNewStaff({
                  ...newStaff,
                  role: e.target.value as 'delivery_partner' | 'store_owner',
                })
              }
              className="ty-input w-full rounded-xl px-3 py-2.5 text-xs font-semibold"
            >
              <option value="delivery_partner">Delivery Partner</option>
              <option value="store_owner">Store Owner</option>
            </select>
          </div>
          {newStaff.role === 'delivery_partner' && (
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Vehicle Number
              </label>
              <input
                placeholder="Vehicle Number (optional, e.g. UK04 AB 1234)"
                value={newStaff.vehicleNumber}
                onChange={(e) => setNewStaff({ ...newStaff, vehicleNumber: e.target.value })}
                className="ty-input w-full rounded-xl px-3 py-2.5 text-xs"
              />
            </div>
          )}
          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setProvisionOpen(false)}
              className="flex-1 rounded-xl border border-orange-200 dark:border-[#D4AF37]/30 py-2.5 text-xs font-bold text-slate-600 dark:text-zinc-300 hover:bg-orange-50 dark:hover:bg-[#19191F] transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="ty-btn-accent flex-1 rounded-xl py-2.5 text-xs font-bold cursor-pointer"
            >
              Create Account
            </button>
          </div>
        </form>
      </RightDrawer>
    </DashboardLayout>
  );
}
