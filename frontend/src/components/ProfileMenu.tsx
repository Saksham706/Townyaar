import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LogOut,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { getRoleLoginPath, useApp } from '../context/AppContext';
import { UserRole } from '../types';

const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  city_manager: 'City Admin',
  store_owner: 'Store Owner',
  delivery_partner: 'Delivery Partner',
  customer: 'Customer',
};

export function ProfileMenu() {
  const { user, logout } = useApp();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  if (!user) return null;

  const initials = (user.name || 'U')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  const roleLabel = ROLE_LABELS[user.role] || user.role;
  const isRider = user.role === 'delivery_partner';
  const riderOnline = user.riderProfile?.isOnline ?? false;
  const statusOnline = isRider ? riderOnline : true;
  const statusText = isRider ? (riderOnline ? 'Online' : 'Offline') : 'Active';
  const cityLabel =
    user.cityId && typeof user.cityId === 'object'
      ? user.cityId.state
        ? `${user.cityId.name}, ${user.cityId.state}`
        : user.cityId.name
      : user.role === 'super_admin'
        ? 'Global Platform (All Cities)'
        : 'Platform Account';

  const handleLogout = () => {
    setOpen(false);
    const target = getRoleLoginPath(user.role);
    logout();
    navigate(target);
  };

  return (
    <div ref={containerRef} className="relative">
      {/* Navbar Profile Trigger Button */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Open profile card"
        title={`${user.name} (${roleLabel})`}
        className={`group flex items-center justify-center rounded-full border p-0.5 transition-all duration-200 cursor-pointer active:scale-95 ${
          open
            ? 'border-[#FF5A00] bg-white shadow-[0_6px_18px_rgba(255,90,0,0.22)] dark:border-[#F5C451] dark:bg-[#19191F] dark:shadow-[0_6px_20px_rgba(212,175,55,0.28)]'
            : 'border-orange-200/90 bg-white/95 hover:border-[#FF5A00]/60 shadow-[0_3px_12px_rgba(255,90,0,0.12)] dark:border-[#D4AF37]/35 dark:bg-[#141418] dark:hover:border-[#F5C451] dark:shadow-[0_4px_14px_rgba(0,0,0,0.65)]'
        }`}
      >
        <span className="relative flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-[#FF6A1A] to-[#FF5A00] text-[11px] font-black text-white shadow-xs dark:from-[#F5C451] dark:to-[#D4AF37] dark:text-[#09090B]">
          {initials || <UserRound className="w-3.5 h-3.5" />}
          <span
            className={`absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full ring-2 ring-white dark:ring-[#141418] ${
              statusOnline
                ? 'bg-[#0C831F] dark:bg-emerald-400'
                : 'bg-slate-400 dark:bg-zinc-500'
            }`}
          />
        </span>
      </button>

      {/* Profile Popover Card */}
      {open && (
        <div
          role="menu"
          className="ty-card absolute right-0 mt-2.5 w-76 rounded-2xl overflow-hidden shadow-[0_18px_42px_-6px_rgba(255,90,0,0.22),0_4px_14px_rgba(15,44,76,0.08)] dark:shadow-[0_20px_48px_rgba(0,0,0,0.92),0_0_24px_rgba(212,175,55,0.18)] z-50 animate-ty-enter"
        >
          {/* Card Header Banner */}
          <div className="bg-gradient-to-r from-[#FF5A00]/12 via-amber-400/10 to-orange-100/40 dark:from-[#D4AF37]/20 dark:via-[#F5C451]/10 dark:to-transparent px-4 py-4 border-b border-orange-200/70 dark:border-[#D4AF37]/20">
            <div className="flex items-center gap-3">
              <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FF6A1A] to-[#FF5A00] text-sm font-black text-white shadow-[0_6px_16px_rgba(255,90,0,0.30)] dark:from-[#F5C451] dark:to-[#D4AF37] dark:text-[#09090B] dark:shadow-[0_6px_18px_rgba(212,175,55,0.32)]">
                {initials || <UserRound className="w-5 h-5" />}
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="font-display text-sm font-extrabold text-navy dark:text-[#F5C451] truncate">
                  {user.name}
                </h4>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/95 dark:bg-[#19191F] border border-orange-200 dark:border-[#D4AF37]/40 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#FF5A00] dark:text-[#F5C451]">
                    <ShieldCheck className="w-3 h-3" />
                    {roleLabel}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 text-[10px] font-bold ${
                      statusOnline
                        ? 'text-[#0C831F] dark:text-emerald-400'
                        : 'text-slate-500 dark:text-zinc-400'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        statusOnline
                          ? 'bg-[#0C831F] dark:bg-emerald-400'
                          : 'bg-slate-400 dark:bg-zinc-500'
                      }`}
                    />
                    {statusText}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Account Details */}
          <div className="p-3.5 space-y-2.5">
            <div className="ty-surface-soft rounded-xl p-3 space-y-2 text-xs">
              <div className="flex items-center gap-2.5 text-slate-700 dark:text-zinc-200">
                <Phone className="w-3.5 h-3.5 text-[#FF5A00] dark:text-[#F5C451] shrink-0" />
                <span className="font-semibold tabular-nums">+91 {user.phone}</span>
              </div>
              {user.email && (
                <div className="flex items-center gap-2.5 text-slate-600 dark:text-zinc-300">
                  <Mail className="w-3.5 h-3.5 text-[#FF5A00] dark:text-[#F5C451] shrink-0" />
                  <span className="truncate">{user.email}</span>
                </div>
              )}
              <div className="flex items-center gap-2.5 text-slate-600 dark:text-zinc-300">
                <MapPin className="w-3.5 h-3.5 text-[#FF5A00] dark:text-[#F5C451] shrink-0" />
                <span className="truncate font-medium">{cityLabel}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="w-full flex items-center justify-center gap-2 rounded-xl border border-rose-200 dark:border-rose-500/35 bg-rose-50/80 dark:bg-rose-950/35 py-2.5 text-xs font-extrabold text-rose-600 dark:text-rose-300 hover:bg-rose-600 hover:text-white hover:border-rose-600 dark:hover:bg-rose-600 dark:hover:text-white transition-all duration-200 cursor-pointer active:scale-98"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
