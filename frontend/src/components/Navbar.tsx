import { Link, useLocation } from 'react-router-dom';
import {
  MapPin,
  Store,
  Bike,
  Building2,
  Shield,
  ShoppingBag,
  Volume2,
  VolumeX,
  Bell,
  BellRing,
} from 'lucide-react';
import { getRoleHomePath, useApp } from '../context/AppContext';
import { BrandLogo } from './BrandLogo';
import { ThemeToggle } from './ThemeToggle';
import { ProfileMenu } from './ProfileMenu';

const ROLE_META = {
  customer: {
    label: 'Customer',
    icon: ShoppingBag,
    color: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-700/40',
  },
  store_owner: {
    label: 'Store Owner',
    icon: Store,
    color: 'bg-orange-100 text-[#FF5A00] dark:bg-[#D4AF37]/15 dark:text-[#F5C451] dark:border-[#D4AF37]/35',
  },
  delivery_partner: {
    label: 'Delivery Partner',
    icon: Bike,
    color: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-700/40',
  },
  city_manager: {
    label: 'Admin',
    icon: Building2,
    color: 'bg-amber-100 text-amber-900 dark:bg-[#D4AF37]/20 dark:text-[#F5C451] dark:border-[#D4AF37]/40',
  },
  super_admin: {
    label: 'Super Admin',
    icon: Shield,
    color: 'bg-orange-100 text-[#FF5A00] border-orange-200 dark:bg-[#D4AF37]/20 dark:text-[#F5C451] dark:border-[#D4AF37]/50',
  },
};

export function Navbar() {
  const {
    user,
    cities,
    selectedCity,
    setSelectedCityId,
    soundEnabled,
    toggleSound,
    pushPermission,
    requestPushPermission,
    activeRingtoneAlert,
    dismissRingtoneAlert,
  } = useApp();
  const location = useLocation();

  const homePath = user ? getRoleHomePath(user.role) : '/';
  const roleInfo = user ? ROLE_META[user.role] : null;
  const RoleIcon = roleInfo?.icon;
  const isAuthPage = location.pathname.endsWith('/login');

  return (
    <>
      <header className="sticky top-0 z-40 min-h-[44px] flex items-center border-b border-orange-200/80 dark:border-[#D4AF37]/25 bg-[#FFF6EE]/90 dark:bg-[#0B0B0F]/92 backdrop-blur-md shadow-[0_2px_12px_rgba(255,90,0,0.08)] dark:shadow-[0_4px_16px_rgba(0,0,0,0.7)] transition-colors duration-300">
      <div className="mx-auto w-full flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-1.5">
        <div className="flex items-center gap-3">
          <Link to={homePath} className="flex items-center hover:opacity-95 transition">
            <BrandLogo size="sm" />
          </Link>

          {!isAuthPage && (!user || user.role === 'customer') && cities.length > 0 && (
            <div className="flex items-center gap-1.5 rounded-xl border border-orange-200 dark:border-[#D4AF37]/30 bg-[#FFF6EE] dark:bg-[#141418] px-2.5 py-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#FF5A00] dark:text-[#F5C451]" />
              <select
                value={selectedCity?._id || ''}
                onChange={(e) => setSelectedCityId(e.target.value)}
                className="bg-transparent text-xs font-semibold text-navy dark:text-amber-50 outline-none cursor-pointer"
              >
                {cities.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}, {c.state}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          {user && pushPermission !== 'granted' && (
            <button
              type="button"
              onClick={requestPushPermission}
              title="Enable Web Push Notifications"
              className="inline-flex items-center gap-1 rounded-xl border border-orange-200 dark:border-[#D4AF37]/30 px-2.5 py-1.5 text-xs font-semibold text-[#FF5A00] dark:text-[#F5C451] hover:bg-orange-50 dark:hover:bg-[#1E1E26] transition"
            >
              <Bell className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Enable Push</span>
            </button>
          )}
          <button
            type="button"
            onClick={toggleSound}
            title={soundEnabled ? 'Ringtone & Sound Alerts On' : 'Sound Alerts Muted'}
            className={`inline-flex items-center gap-1 rounded-xl border px-2 py-1.5 text-xs font-semibold transition ${
              soundEnabled
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-700/40 dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'border-slate-200 bg-slate-100 text-slate-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>
          <ThemeToggle compact />

          {user && roleInfo && RoleIcon ? (
            <>
              <Link
                to={homePath}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${roleInfo.color}`}
              >
                <RoleIcon className="w-3.5 h-3.5" />
                <span>{roleInfo.label}</span>
              </Link>

              <ProfileMenu />
            </>
          ) : (
            !isAuthPage && (
              <div className="flex items-center gap-2">
                <Link
                  to="/delivery-partner/login"
                  className="hidden sm:inline-block rounded-xl border border-orange-200 dark:border-[#D4AF37]/30 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-zinc-300 hover:text-navy dark:hover:text-[#F5C451] transition"
                >
                  Delivery Partner
                </Link>
                <Link
                  to="/store-owner/login"
                  className="hidden sm:inline-block rounded-xl border border-orange-200 dark:border-[#D4AF37]/30 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-zinc-300 hover:text-navy dark:hover:text-[#F5C451] transition"
                >
                  Store Owner
                </Link>
                <Link
                  to="/login"
                  className="ty-btn-accent rounded-xl px-4 py-2 text-xs font-bold"
                >
                  Sign In / Sign Up
                </Link>
              </div>
            )
          )}
        </div>
      </div>
    </header>
      {activeRingtoneAlert && (
        <div className="sticky top-[44px] z-40 bg-gradient-to-r from-[#FF5A00] to-amber-600 text-white px-4 py-2.5 shadow-lg">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <BellRing className="w-5 h-5 animate-bounce shrink-0" />
              <div>
                <p className="text-sm font-bold leading-tight">{activeRingtoneAlert.title}</p>
                <p className="text-xs text-white/90">{activeRingtoneAlert.message}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={dismissRingtoneAlert}
              className="rounded-lg bg-white text-[#FF5A00] px-3 py-1.5 text-xs font-extrabold shadow hover:bg-orange-50 transition"
            >
              Stop Ringtone / Acknowledge
            </button>
          </div>
        </div>
      )}
    </>
  );
}
