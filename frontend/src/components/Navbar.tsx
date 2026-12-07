import { Link, useLocation } from 'react-router-dom';
import {
  MapPin,
  Store as StoreIcon,
  Bike,
  Building2,
  Shield,
  ShoppingBag,
  LogOut,
  User as UserIcon,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { UserRole } from '../types';

const NAV_PANELS: Array<{
  path: string;
  label: string;
  role: UserRole;
  icon: typeof ShoppingBag;
}> = [
  { path: '/', label: 'Customer', role: 'customer', icon: ShoppingBag },
  { path: '/store', label: 'Store Owner', role: 'store_owner', icon: StoreIcon },
  { path: '/rider', label: 'Delivery Boy', role: 'delivery_partner', icon: Bike },
  { path: '/city-manager', label: 'City Manager', role: 'city_manager', icon: Building2 },
  { path: '/admin', label: 'Super Admin', role: 'super_admin', icon: Shield },
];

export function Navbar({ onOpenAuth }: { onOpenAuth: () => void }) {
  const { user, cities, selectedCity, setSelectedCityId, demoLogin, logout } = useApp();
  const location = useLocation();

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5">
        <div className="flex items-center gap-3">
          <Link to="/" className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy text-white font-black text-sm shadow-xs">
              <span className="text-saffron">T</span>Y
            </div>
            <div>
              <div className="text-base font-extrabold tracking-tight leading-none">
                <span className="text-navy">Town</span>
                <span className="text-saffron">Yaar</span>
              </div>
              <div className="text-[10px] font-medium text-slate-500">
                Your Town. Your People. Your App.
              </div>
            </div>
          </Link>

          <div className="hidden sm:flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5">
            <MapPin className="w-3.5 h-3.5 text-saffron" />
            <select
              value={selectedCity?._id || ''}
              onChange={(e) => setSelectedCityId(e.target.value)}
              className="bg-transparent text-xs font-semibold text-navy outline-none cursor-pointer"
            >
              {cities.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}, {c.state}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 5 Role Panels Navigation */}
        <nav className="flex items-center gap-1 overflow-x-auto py-0.5">
          {NAV_PANELS.map((panel) => {
            const Icon = panel.icon;
            const active = location.pathname === panel.path;
            return (
              <Link
                key={panel.path}
                to={panel.path}
                className={`flex items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-navy text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-navy'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{panel.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          {user ? (
            <div className="flex items-center gap-2">
              <select
                title="Quick switch demo role"
                value={user.role}
                onChange={(e) => demoLogin(e.target.value as UserRole)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-navy outline-none"
              >
                <option value="customer">Customer</option>
                <option value="store_owner">Store Owner</option>
                <option value="delivery_partner">Delivery Partner</option>
                <option value="city_manager">City Manager</option>
                <option value="super_admin">Super Admin</option>
              </select>
              <div className="hidden md:flex items-center gap-1.5 text-xs">
                <UserIcon className="w-3.5 h-3.5 text-slate-400" />
                <span className="font-semibold text-slate-800">{user.name}</span>
              </div>
              <button
                onClick={logout}
                title="Logout"
                className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              onClick={onOpenAuth}
              className="rounded-xl bg-saffron px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:opacity-95"
            >
              Login / OTP
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
