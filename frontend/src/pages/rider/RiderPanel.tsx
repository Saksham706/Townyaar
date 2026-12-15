import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Bike,
  CheckCircle2,
  Clock,
  ListChecks,
  MapPin,
  Navigation,
  Package,
  Phone,
  Power,
  QrCode,
  RefreshCw,
  ShoppingBag,
  Volume2,
  VolumeX,
  Wallet,
} from 'lucide-react';
import { apiFetch, formatINR } from '../../api/client';
import { useApp } from '../../context/AppContext';
import { LedgerEntry, Order } from '../../types';
import { StatusBadge } from '../../components/StatusBadge';
import { BrandLogo } from '../../components/BrandLogo';
import { ThemeToggle } from '../../components/ThemeToggle';
import { ProfileMenu } from '../../components/ProfileMenu';

let riderAudioCtx: AudioContext | null = null;

function getRiderAudioCtx(): AudioContext | null {
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (!riderAudioCtx) riderAudioCtx = new Ctx();
    if (riderAudioCtx.state === 'suspended') {
      riderAudioCtx.resume().catch(() => {});
    }
    return riderAudioCtx;
  } catch {
    return null;
  }
}

function playRiderAlert() {
  try {
    const ctx = getRiderAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [659.25, 880, 1174.66].forEach((freq, idx) => {
      const start = now + idx * 0.11;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.24, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.24);
    });
  } catch {
    // ignore if browser blocks audio
  }
}

export function RiderPanel() {
  const { user, platformConfig, refreshUser, socket, showToast } = useApp();
  const [section, setSection] = useState<'active' | 'available' | 'ledger'>('active');
  const [tripTab, setTripTab] = useState<'active' | 'completed'>('active');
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
  const [busyId, setBusyId] = useState<string | null>(null);
  const [togglingOnline, setTogglingOnline] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [riderGridId, setRiderGridId] = useState<string>(user?.riderProfile?.gridId || '');
  const [syncingGps, setSyncingGps] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ty_rider_sound') !== '0';
    } catch {
      return true;
    }
  });

  const currency = '₹';
  const isOnline = user?.riderProfile?.isOnline ?? false;

  const loadRiderData = useCallback(async () => {
    const [myRes, availRes, ledgerRes] = await Promise.all([
      apiFetch<{ orders: Order[] }>('/orders'),
      apiFetch<{
        orders: Order[];
        isOnline?: boolean;
        cashInHandPaise: number;
        cashLimitPaise: number;
        codBlocked: boolean;
        riderGridId?: string;
      }>('/riders/available-orders'),
      apiFetch<{ entries: LedgerEntry[] }>('/ledger'),
    ]);
    setMyOrders(myRes.orders);
    setAvailableOrders(availRes.orders);
    setCashInHandPaise(availRes.cashInHandPaise);
    setCashLimitPaise(availRes.cashLimitPaise);
    setCodBlocked(availRes.codBlocked);
    if (availRes.riderGridId) setRiderGridId(availRes.riderGridId);
    setLedger(ledgerRes.entries);
  }, []);

  const syncGpsLocation = async () => {
    setSyncingGps(true);
    const sendCoords = async (lat: number, lng: number) => {
      try {
        const res = await apiFetch<{ gridCell: { gridId: string } }>('/riders/location', {
          method: 'POST',
          body: JSON.stringify({ lat, lng }),
        });
        setRiderGridId(res.gridCell.gridId);
        showToast(`GPS synced to 6km² zone ${res.gridCell.gridId}`);
        loadRiderData().catch(() => {});
      } catch (err) {
        showToast((err as Error).message || 'Failed to sync GPS');
      } finally {
        setSyncingGps(false);
      }
    };

    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => sendCoords(pos.coords.latitude, pos.coords.longitude),
        () => {
          const cityObj = user?.cityId && typeof user.cityId === 'object' ? user.cityId : null;
          sendCoords(cityObj?.center?.lat ?? 29.5971, cityObj?.center?.lng ?? 79.6593);
        },
        { timeout: 5000 }
      );
    } else {
      const cityObj = user?.cityId && typeof user.cityId === 'object' ? user.cityId : null;
      await sendCoords(cityObj?.center?.lat ?? 29.5971, cityObj?.center?.lng ?? 79.6593);
    }
  };

  useEffect(() => {
    loadRiderData().catch(() => {});
  }, [loadRiderData]);

  useEffect(() => {
    const unlock = () => {
      getRiderAudioCtx();
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const prevAvailCountRef = useRef<number | null>(null);
  useEffect(() => {
    if (
      isOnline &&
      prevAvailCountRef.current !== null &&
      availableOrders.length > prevAvailCountRef.current
    ) {
      if (soundEnabled) playRiderAlert();
    }
    prevAvailCountRef.current = isOnline ? availableOrders.length : 0;
  }, [availableOrders.length, isOnline, soundEnabled]);

  useEffect(() => {
    if (!socket || !user) return;
    const cityId =
      user.cityId && typeof user.cityId === 'object' ? user.cityId._id : user.cityId;
    const joinRiderRooms = () => {
      const rooms = [`rider:${user._id}`, `user:${user._id}`];
      if (cityId && isOnline) rooms.push(`city:${cityId}`);
      socket.emit('join', rooms);
    };
    joinRiderRooms();
    socket.on('connect', joinRiderRooms);

    const onAssigned = (order: Order) => {
      if (isOnline && soundEnabled) playRiderAlert();
      showToast(`Trip assigned: ${order.orderNumber}`);
      loadRiderData().catch(() => {});
    };
    const refresh = () => {
      loadRiderData().catch(() => {});
    };

    socket.on('order:created', refresh);
    socket.on('order:updated', refresh);
    socket.on('rider:assigned', onAssigned);
    return () => {
      socket.off('connect', joinRiderRooms);
      socket.off('order:created', refresh);
      socket.off('order:updated', refresh);
      socket.off('rider:assigned', onAssigned);
    };
  }, [socket, user, isOnline, soundEnabled, loadRiderData, showToast]);

  const activeTrips = useMemo(
    () => myOrders.filter((o) => !['DELIVERED', 'CANCELLED', 'REJECTED'].includes(o.status)),
    [myOrders]
  );
  const completedTrips = useMemo(
    () => myOrders.filter((o) => ['DELIVERED', 'CANCELLED', 'REJECTED'].includes(o.status)),
    [myOrders]
  );

  if (!user) return null;

  const earningsBalancePaise = user.riderProfile?.earningsBalancePaise ?? 0;

  const handleManualRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([loadRiderData(), refreshUser()]);
      showToast('Rider data refreshed');
    } catch {
      showToast('Failed to refresh');
    } finally {
      setRefreshing(false);
    }
  };

  const toggleOnline = async () => {
    setTogglingOnline(true);
    const nextOnline = !isOnline;
    try {
      await apiFetch('/riders/toggle-online', {
        method: 'POST',
        body: JSON.stringify({ isOnline: nextOnline }),
      });
      await Promise.all([refreshUser(), loadRiderData()]);
      showToast(`You are now ${nextOnline ? 'ONLINE' : 'OFFLINE'}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update status');
    } finally {
      setTogglingOnline(false);
    }
  };

  const acceptTrip = async (orderId: string) => {
    if (!isOnline) {
      showToast('Go ONLINE to accept delivery orders');
      return;
    }
    setBusyId(orderId);
    try {
      await apiFetch(`/orders/${orderId}/assign-rider`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      await loadRiderData();
      setSection('active');
      setTripTab('active');
      showToast('Trip accepted!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not accept trip');
    } finally {
      setBusyId(null);
    }
  };

  const handlePickup = async (orderId: string) => {
    const otp = (pickupOtpMap[orderId] || '').trim();
    if (otp.length !== 4) {
      showToast('Enter the 4-digit Pickup OTP from store');
      return;
    }
    setBusyId(orderId);
    try {
      await apiFetch(`/orders/${orderId}/pickup`, {
        method: 'POST',
        body: JSON.stringify({ pickupOtp: otp }),
      });
      await loadRiderData();
      showToast('Pickup OTP verified! On the way to customer.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Pickup OTP failed');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeliver = async (order: Order) => {
    const otp = (deliveryOtpMap[order._id] || '').trim();
    if (otp.length !== 4) {
      showToast('Enter the 4-digit Delivery OTP from customer');
      return;
    }
    const mode =
      collectionModeMap[order._id] ||
      (order.paymentMethod === 'upi_on_delivery' ? 'upi_doorstep' : 'cash');
    setBusyId(order._id);
    try {
      await apiFetch(`/orders/${order._id}/deliver`, {
        method: 'POST',
        body: JSON.stringify({ deliveryOtp: otp, collectionMode: mode }),
      });
      await Promise.all([loadRiderData(), refreshUser()]);
      showToast(`Order ${order.orderNumber} Delivered! Trip payout credited.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delivery verification failed');
    } finally {
      setBusyId(null);
    }
  };

  const cashPercent =
    cashLimitPaise > 0 ? Math.min(100, Math.round((cashInHandPaise / cashLimitPaise) * 100)) : 0;

  const displayedTrips = tripTab === 'active' ? activeTrips : completedTrips;
  const visibleQueueOrders = isOnline ? availableOrders : [];

  return (
    <div className="min-h-screen ty-canvas flex flex-col transition-colors duration-300">
      {/* Mobile-First Sticky Top Navbar with Integrated Tabs */}
      <header className="sticky top-0 z-40 border-b border-orange-200/80 dark:border-[#D4AF37]/25 bg-white/95 dark:bg-[#0B0B0F]/95 backdrop-blur-md shadow-[0_2px_12px_rgba(255,90,0,0.05)]">
        <div className="mx-auto w-full max-w-2xl px-3 sm:px-4 pt-2.5 pb-2 space-y-2.5">
          {/* Row 1: Brand + Online Toggle + Quick Controls */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <BrandLogo size="sm" className="[&_img]:h-6 sm:[&_img]:h-7 shrink-0" />
              <button
                type="button"
                disabled={togglingOnline}
                onClick={toggleOnline}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-black transition cursor-pointer border shrink-0 ${
                  isOnline
                    ? 'bg-emerald-500 border-emerald-500 text-white shadow-xs'
                    : 'bg-slate-100 border-slate-200 text-slate-600 dark:bg-zinc-900 dark:border-zinc-700 dark:text-zinc-300'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    isOnline ? 'bg-white animate-pulse' : 'bg-slate-400 dark:bg-zinc-500'
                  }`}
                />
                {togglingOnline ? '...' : isOnline ? 'ONLINE' : 'OFFLINE'}
              </button>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const next = !soundEnabled;
                  setSoundEnabled(next);
                  try {
                    localStorage.setItem('ty_rider_sound', next ? '1' : '0');
                  } catch {
                    // ignore
                  }
                  if (next) {
                    playRiderAlert();
                    showToast('Trip alert sound enabled');
                  } else {
                    showToast('Trip alert sound muted');
                  }
                }}
                aria-label={soundEnabled ? 'Mute alerts' : 'Enable alerts'}
                title={soundEnabled ? 'Trip alerts ON' : 'Trip alerts muted'}
                className={`inline-flex h-8 w-8 items-center justify-center rounded-full border transition cursor-pointer ${
                  soundEnabled
                    ? 'border-orange-200 dark:border-[#D4AF37]/30 bg-orange-50 dark:bg-[#141418] text-[#FF5A00] dark:text-[#F5C451]'
                    : 'border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#141418] text-slate-400 dark:text-zinc-500'
                }`}
              >
                {soundEnabled ? (
                  <Volume2 className="w-3.5 h-3.5" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={handleManualRefresh}
                aria-label="Refresh trips"
                title="Refresh"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-orange-200 dark:border-[#D4AF37]/30 bg-white dark:bg-[#141418] text-navy dark:text-[#F5C451] hover:bg-orange-50 dark:hover:bg-[#1B1B22] transition cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              </button>
              <ThemeToggle compact />
              <ProfileMenu />
            </div>
          </div>

          {/* Row 2: Navbar Navigation Tabs */}
          <nav className="grid grid-cols-3 gap-1.5 rounded-2xl bg-orange-50/70 dark:bg-[#141418] p-1 border border-orange-200/70 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setSection('active')}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2 px-2 text-xs font-extrabold transition cursor-pointer ${
                section === 'active'
                  ? 'bg-[#FF5A00] dark:bg-[#F5C451] text-white dark:text-zinc-950 shadow-xs'
                  : 'text-slate-600 dark:text-zinc-300 hover:text-navy dark:hover:text-white'
              }`}
            >
              <Bike className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Trips</span>
              <span
                className={`rounded-full px-1.5 py-0.2 text-[10px] font-black ${
                  section === 'active'
                    ? 'bg-white/25 text-white dark:bg-zinc-950/20 dark:text-zinc-950'
                    : 'bg-white dark:bg-zinc-800 text-[#FF5A00] dark:text-[#F5C451]'
                }`}
              >
                {activeTrips.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSection('available')}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2 px-2 text-xs font-extrabold transition cursor-pointer ${
                section === 'available'
                  ? 'bg-[#FF5A00] dark:bg-[#F5C451] text-white dark:text-zinc-950 shadow-xs'
                  : 'text-slate-600 dark:text-zinc-300 hover:text-navy dark:hover:text-white'
              }`}
            >
              <ListChecks className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Queue</span>
              <span
                className={`rounded-full px-1.5 py-0.2 text-[10px] font-black ${
                  section === 'available'
                    ? 'bg-white/25 text-white dark:bg-zinc-950/20 dark:text-zinc-950'
                    : 'bg-white dark:bg-zinc-800 text-[#FF5A00] dark:text-[#F5C451]'
                }`}
              >
                {visibleQueueOrders.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSection('ledger')}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2 px-2 text-xs font-extrabold transition cursor-pointer ${
                section === 'ledger'
                  ? 'bg-[#FF5A00] dark:bg-[#F5C451] text-white dark:text-zinc-950 shadow-xs'
                  : 'text-slate-600 dark:text-zinc-300 hover:text-navy dark:hover:text-white'
              }`}
            >
              <Wallet className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{formatINR(earningsBalancePaise, currency)}</span>
            </button>
          </nav>
        </div>
      </header>

      {/* Mobile-First Content Area */}
      <main className="flex-1 mx-auto w-full max-w-2xl px-3 sm:px-4 py-4 space-y-4">
        <div className="rounded-2xl border border-orange-200/80 dark:border-[#D4AF37]/25 bg-white dark:bg-[#141418] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-xs">
          <div className="flex items-center gap-2 text-xs">
            <MapPin className="w-4 h-4 text-[#FF5A00] dark:text-[#F5C451] shrink-0" />
            <div>
              <span className="font-bold text-navy dark:text-amber-50">
                6km² Zone: {riderGridId || 'Not synced'}
              </span>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                Orders are sorted by shortest Rider → Store → Customer distance
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={syncGpsLocation}
            disabled={syncingGps}
            className="inline-flex items-center gap-1.5 rounded-xl bg-orange-50 dark:bg-zinc-900 border border-orange-200 dark:border-[#D4AF37]/30 px-3 py-1.5 text-xs font-bold text-[#FF5A00] dark:text-[#F5C451] hover:bg-orange-100 transition cursor-pointer"
          >
            <Navigation className={`w-3.5 h-3.5 ${syncingGps ? 'animate-spin' : ''}`} />
            {syncingGps ? 'Syncing...' : 'Sync Live GPS'}
          </button>
        </div>

        {codBlocked && (
          <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3.5 py-2.5 text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              COD cash limit reached ({formatINR(cashInHandPaise, currency)} /{' '}
              {formatINR(cashLimitPaise, currency)}). Deposit cash with Admin to accept COD trips.
            </span>
          </div>
        )}

        {/* OPEN CITY QUEUE */}
        {section === 'available' && (
          <div className="space-y-3">
            {!isOnline ? (
              <div className="ty-card rounded-3xl p-8 text-center space-y-3">
                <div className="flex h-12 w-12 mx-auto items-center justify-center rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-300">
                  <Power className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-black text-navy dark:text-white">
                    You are currently OFFLINE
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Go ONLINE to receive live orders and accept deliveries in your city.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={togglingOnline}
                  onClick={toggleOnline}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-5 py-2.5 text-xs font-black text-white shadow-sm transition cursor-pointer"
                >
                  <Power className="w-3.5 h-3.5" />
                  {togglingOnline ? 'Going Online...' : 'Go Online Now'}
                </button>
              </div>
            ) : visibleQueueOrders.length === 0 ? (
              <div className="ty-card rounded-3xl p-8 text-center space-y-2">
                <ListChecks className="w-9 h-9 text-slate-300 dark:text-zinc-600 mx-auto" />
                <p className="text-sm font-bold text-navy dark:text-white">
                  No unassigned orders right now
                </p>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Stay ONLINE — new ready orders appear here in real time.
                </p>
              </div>
            ) : (
              visibleQueueOrders.map((order) => {
                const store = typeof order.storeId === 'object' ? order.storeId : null;
                const blockedForCod = codBlocked && order.paymentMethod === 'cod';
                return (
                  <div
                    key={order._id}
                    className="ty-card rounded-2xl p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-black text-navy dark:text-white">
                            {order.orderNumber}
                          </span>
                          <StatusBadge status={order.status} />
                          <span className="rounded-md bg-slate-100 dark:bg-zinc-800 px-2 py-0.5 text-[10px] font-black uppercase text-slate-600 dark:text-zinc-300">
                            {order.paymentMethod.replace(/_/g, ' ')}
                          </span>
                        </div>
                      </div>
                      <div className="text-sm font-black text-emerald-600 dark:text-emerald-400 shrink-0">
                        +{formatINR(order.pricing.riderPayoutPaise, currency)}
                      </div>
                    </div>

                    <div className="space-y-1 text-xs">
                      <p className="text-slate-600 dark:text-zinc-300">
                        <span className="font-bold text-navy dark:text-white">Pickup:</span>{' '}
                        {store?.name || 'Store'} ({store?.address || 'City center'})
                      </p>
                      <p className="text-slate-500 dark:text-zinc-400">
                        <span className="font-bold text-navy dark:text-zinc-200">Drop:</span>{' '}
                        {order.deliveryAddress.fullAddress} ({order.deliveryAddress.distanceKm} km)
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={busyId === order._id || blockedForCod}
                      onClick={() => acceptTrip(order._id)}
                      className="w-full rounded-xl bg-[#FF5A00] dark:bg-[#F5C451] py-2.5 text-xs font-black text-white dark:text-zinc-950 hover:brightness-105 disabled:opacity-45 transition cursor-pointer"
                    >
                      {busyId === order._id
                        ? 'Accepting...'
                        : blockedForCod
                          ? 'COD Blocked'
                          : 'Accept Delivery'}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* MY ASSIGNED TRIPS */}
        {section === 'active' && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTripTab('active')}
                className={`flex-1 rounded-xl py-2 text-xs font-extrabold border transition cursor-pointer ${
                  tripTab === 'active'
                    ? 'border-[#FF5A00] bg-[#FF5A00] text-white dark:border-[#F5C451] dark:bg-[#F5C451] dark:text-zinc-950'
                    : 'border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#15151C] text-slate-600 dark:text-zinc-300'
                }`}
              >
                Active ({activeTrips.length})
              </button>
              <button
                type="button"
                onClick={() => setTripTab('completed')}
                className={`flex-1 rounded-xl py-2 text-xs font-extrabold border transition cursor-pointer ${
                  tripTab === 'completed'
                    ? 'border-[#FF5A00] bg-[#FF5A00] text-white dark:border-[#F5C451] dark:bg-[#F5C451] dark:text-zinc-950'
                    : 'border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#15151C] text-slate-600 dark:text-zinc-300'
                }`}
              >
                Completed ({completedTrips.length})
              </button>
            </div>

            {displayedTrips.length === 0 ? (
              <div className="ty-card rounded-3xl p-8 text-center space-y-3">
                <Bike className="w-9 h-9 text-slate-300 dark:text-zinc-600 mx-auto" />
                <div className="space-y-1">
                  <p className="text-sm font-bold text-navy dark:text-white">
                    {tripTab === 'active'
                      ? 'No active trips right now'
                      : 'No completed deliveries yet'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    {!isOnline && tripTab === 'active'
                      ? 'You are OFFLINE. Go ONLINE to receive and accept orders.'
                      : tripTab === 'active'
                        ? 'Check "Queue" to accept ready orders nearby.'
                        : 'Your delivered trips will appear here.'}
                  </p>
                </div>
                {!isOnline && tripTab === 'active' && (
                  <button
                    type="button"
                    disabled={togglingOnline}
                    onClick={toggleOnline}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-black text-white transition cursor-pointer"
                  >
                    <Power className="w-3.5 h-3.5" />
                    Go Online Now
                  </button>
                )}
              </div>
            ) : (
              displayedTrips.map((order) => {
                const store = typeof order.storeId === 'object' ? order.storeId : null;
                const cust = typeof order.customerId === 'object' ? order.customerId : null;
                const coords = store?.location?.coordinates;
                const collectionMode =
                  collectionModeMap[order._id] ||
                  (order.paymentMethod === 'upi_on_delivery' ? 'upi_doorstep' : 'cash');

                return (
                  <div key={order._id} className="ty-card rounded-2xl p-4 space-y-3.5">
                    <div className="flex items-start justify-between gap-2 border-b border-slate-100 dark:border-zinc-800 pb-2.5">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-black text-navy dark:text-white">
                            {order.orderNumber}
                          </span>
                          <StatusBadge status={order.status} />
                        </div>
                        <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
                          Collect:{' '}
                          <span className="font-black text-navy dark:text-white">
                            {order.paymentStatus === 'paid'
                              ? `PREPAID (${currency}0)`
                              : formatINR(order.pricing.grandTotalPaise, currency)}
                          </span>{' '}
                          • Payout:{' '}
                          <span className="font-black text-emerald-600 dark:text-emerald-400">
                            {formatINR(order.pricing.riderPayoutPaise, currency)}
                          </span>
                        </p>
                      </div>
                      <span className="text-[11px] font-semibold text-slate-400 dark:text-zinc-500 flex items-center gap-1 shrink-0">
                        <Clock className="w-3 h-3" />
                        {new Date(order.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>

                    {/* Pickup & Dropoff */}
                    <div className="grid gap-2.5 sm:grid-cols-2 text-xs">
                      <div className="rounded-xl bg-slate-50 dark:bg-[#0E0E13] border border-slate-200/70 dark:border-zinc-800 p-3 space-y-1">
                        <div className="font-black text-navy dark:text-white flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-[#FF5A00] dark:text-[#F5C451]" />
                          Pickup From Store
                        </div>
                        <p className="font-bold text-slate-800 dark:text-zinc-200">
                          {store?.name || 'Local Store'}
                        </p>
                        <p className="text-slate-500 dark:text-zinc-400">{store?.address}</p>
                        <div className="flex flex-wrap items-center gap-3 pt-1">
                          {coords && (
                            <a
                              href={`https://www.google.com/maps/search/?api=1&query=${coords[1]},${coords[0]}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[#FF5A00] dark:text-[#F5C451] font-extrabold"
                            >
                              <Navigation className="w-3 h-3" /> Maps
                            </a>
                          )}
                          {store?.phone && (
                            <a
                              href={`tel:${store.phone}`}
                              className="inline-flex items-center gap-1 text-slate-600 dark:text-zinc-300 font-bold"
                            >
                              <Phone className="w-3 h-3" /> Call Store
                            </a>
                          )}
                        </div>
                      </div>

                      <div className="rounded-xl bg-slate-50 dark:bg-[#0E0E13] border border-slate-200/70 dark:border-zinc-800 p-3 space-y-1">
                        <div className="font-black text-navy dark:text-white flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          Deliver To Customer
                        </div>
                        <p className="font-bold text-slate-800 dark:text-zinc-200">
                          {cust?.name || 'Customer'} {cust?.phone ? `(+91 ${cust.phone})` : ''}
                        </p>
                        <p className="text-slate-500 dark:text-zinc-400">
                          {order.deliveryAddress.fullAddress}
                        </p>
                        <div className="flex flex-wrap items-center gap-3 pt-1">
                          <a
                            href={`https://www.google.com/maps/search/?api=1&query=${order.deliveryAddress.lat},${order.deliveryAddress.lng}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-extrabold"
                          >
                            <Navigation className="w-3 h-3" /> Maps
                          </a>
                          {cust?.phone && (
                            <a
                              href={`tel:${cust.phone}`}
                              className="inline-flex items-center gap-1 text-slate-600 dark:text-zinc-300 font-bold"
                            >
                              <Phone className="w-3 h-3" /> Call Customer
                            </a>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Items */}
                    <div className="rounded-xl bg-orange-50/50 dark:bg-[#0E0E13] border border-orange-200/60 dark:border-zinc-800 p-3 space-y-1">
                      <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                        <ShoppingBag className="w-3 h-3 text-[#FF5A00] dark:text-[#F5C451]" />
                        Items ({order.items.length})
                      </div>
                      {order.items.map((item, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between text-xs text-slate-700 dark:text-zinc-200"
                        >
                          <span className="font-semibold truncate pr-2">
                            {item.quantity}x {item.name} ({item.variantLabel})
                          </span>
                          <span className="font-bold shrink-0">
                            {formatINR(item.lineTotalPaise, currency)}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Step 1: Pickup OTP */}
                    {['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP'].includes(order.status) && (
                      <div className="rounded-xl bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800/60 p-3.5 space-y-2">
                        <p className="text-xs font-extrabold text-purple-900 dark:text-purple-200">
                          Step 1: Enter 4-Digit Pickup OTP from {store?.name}
                        </p>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={4}
                            placeholder="OTP"
                            value={pickupOtpMap[order._id] || ''}
                            onChange={(e) =>
                              setPickupOtpMap((m) => ({ ...m, [order._id]: e.target.value }))
                            }
                            className="w-28 rounded-xl border border-purple-300 dark:border-purple-700 bg-white dark:bg-[#0B0B0F] px-3 py-2 text-center font-black tracking-widest text-sm text-navy dark:text-white outline-none"
                          />
                          <button
                            type="button"
                            disabled={busyId === order._id}
                            onClick={() => handlePickup(order._id)}
                            className="flex-1 rounded-xl bg-purple-700 hover:bg-purple-800 py-2 px-3 text-xs font-black text-white disabled:opacity-50 transition cursor-pointer"
                          >
                            {busyId === order._id ? 'Verifying...' : 'Verify Pickup'}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Step 2: Delivery OTP */}
                    {order.status === 'OUT_FOR_DELIVERY' && (
                      <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 p-3.5 space-y-2.5">
                        <p className="text-xs font-extrabold text-emerald-900 dark:text-emerald-200">
                          Step 2: Collect Payment &amp; Verify Delivery OTP
                        </p>

                        {order.paymentStatus !== 'paid' && (
                          <div className="space-y-2">
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setCollectionModeMap((m) => ({ ...m, [order._id]: 'cash' }))
                                }
                                className={`flex items-center justify-center gap-1 rounded-xl border py-2 px-2 text-xs font-bold cursor-pointer transition ${
                                  collectionMode === 'cash'
                                    ? 'border-[#FF5A00] bg-white dark:bg-zinc-900 text-[#FF5A00] dark:text-[#F5C451]'
                                    : 'border-emerald-200 dark:border-emerald-800 text-slate-600 dark:text-zinc-300'
                                }`}
                              >
                                <Banknote className="w-3.5 h-3.5" /> Cash (
                                {formatINR(order.pricing.grandTotalPaise, currency)})
                              </button>
                              <button
                                type="button"
                                disabled={!platformConfig?.upiId}
                                onClick={() =>
                                  setCollectionModeMap((m) => ({
                                    ...m,
                                    [order._id]: 'upi_doorstep',
                                  }))
                                }
                                className={`flex items-center justify-center gap-1 rounded-xl border py-2 px-2 text-xs font-bold disabled:opacity-40 cursor-pointer transition ${
                                  collectionMode === 'upi_doorstep'
                                    ? 'border-emerald-600 bg-white dark:bg-zinc-900 text-emerald-700 dark:text-emerald-400'
                                    : 'border-emerald-200 dark:border-emerald-800 text-slate-600 dark:text-zinc-300'
                                }`}
                              >
                                <QrCode className="w-3.5 h-3.5" /> UPI QR
                              </button>
                            </div>

                            {collectionMode === 'upi_doorstep' && platformConfig?.upiId && (
                              <div className="rounded-xl bg-white dark:bg-[#0B0B0F] p-2.5 border border-emerald-200 dark:border-emerald-800 text-center text-xs">
                                <p className="font-bold text-navy dark:text-white">
                                  {platformConfig.upiMerchantName} —{' '}
                                  {formatINR(order.pricing.grandTotalPaise, currency)}
                                </p>
                                <p className="text-slate-500 dark:text-zinc-400">
                                  UPI:{' '}
                                  <span className="font-mono font-bold text-navy dark:text-[#F5C451]">
                                    {platformConfig.upiId}
                                  </span>
                                </p>
                              </div>
                            )}
                          </div>
                        )}

                        <div className="flex gap-2">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={4}
                            placeholder="OTP"
                            value={deliveryOtpMap[order._id] || ''}
                            onChange={(e) =>
                              setDeliveryOtpMap((m) => ({ ...m, [order._id]: e.target.value }))
                            }
                            className="w-28 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-[#0B0B0F] px-3 py-2 text-center font-black tracking-widest text-sm text-navy dark:text-white outline-none"
                          />
                          <button
                            type="button"
                            disabled={busyId === order._id}
                            onClick={() => handleDeliver(order)}
                            className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 py-2 px-3 text-xs font-black text-white disabled:opacity-50 transition cursor-pointer"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            {busyId === order._id ? 'Completing...' : 'Complete Delivery'}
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

        {/* EARNINGS & COD LEDGER */}
        {section === 'ledger' && (
          <div className="space-y-3">
            {/* Compact COD Cash Meter */}
            <div className="ty-card rounded-2xl p-4 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-slate-600 dark:text-zinc-400">COD Cash-in-Hand</span>
                <span className="text-navy dark:text-white font-black tabular-nums">
                  {formatINR(cashInHandPaise, currency)} / {formatINR(cashLimitPaise, currency)}
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-orange-100 dark:bg-zinc-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    codBlocked ? 'bg-rose-500' : 'bg-[#FF5A00] dark:bg-[#F5C451]'
                  }`}
                  style={{ width: `${cashPercent}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400 pt-0.5">
                <span>Earnings Balance</span>
                <span className="font-black text-emerald-600 dark:text-emerald-400">
                  {formatINR(earningsBalancePaise, currency)}
                </span>
              </div>
            </div>

            <div className="ty-card rounded-2xl p-4 space-y-3">
              <div className="flex items-center gap-2 font-black text-sm text-navy dark:text-white border-b border-slate-100 dark:border-zinc-800 pb-2.5">
                <Wallet className="w-4 h-4 text-[#FF5A00] dark:text-[#F5C451]" />
                <span>Earnings &amp; COD Ledger</span>
              </div>

              {ledger.length === 0 ? (
                <div className="py-6 text-center space-y-2">
                  <Package className="w-8 h-8 text-slate-300 dark:text-zinc-600 mx-auto" />
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    No ledger entries yet. Complete a delivery to see payouts here.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-zinc-800">
                  {ledger.map((l) => (
                    <div
                      key={l._id}
                      className="py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-extrabold text-navy dark:text-white truncate">
                          {l.entryType.replace(/_/g, ' ')}
                          {l.orderId?.orderNumber ? ` • ${l.orderId.orderNumber}` : ''}
                        </div>
                        <div className="text-slate-500 dark:text-zinc-400 truncate">{l.note}</div>
                        <div className="text-[10px] text-slate-400 dark:text-zinc-500">
                          {new Date(l.createdAt).toLocaleString()}
                        </div>
                      </div>
                      <div
                        className={`font-black tabular-nums shrink-0 ${
                          l.direction === 'credit'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {l.direction === 'credit' ? '+' : 'Debt '}
                        {formatINR(l.amountPaise, currency)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
