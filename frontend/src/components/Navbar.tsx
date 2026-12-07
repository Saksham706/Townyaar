import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  MapPin,
  LogOut,
  User as UserIcon,
  Store,
  Bike,
  Building2,
  Shield,
  ShoppingBag,
} from 'lucide-react';
import { getRoleHomePath, getRoleLoginPath, useApp } from '../context/AppContext';

const ROLE_META = {
  customer: { label: 'Customer', icon: ShoppingBag, color: 'bg-sky-100 text-sky-800' },
  store_owner: { label: 'Store Owner', icon: Store, color: 'bg-orange-100 text-orange-800' },
  delivery_partner: {
    label: 'Delivery Partner',
    icon: Bike,
    color: 'bg-emerald-100 text-emerald-800',
  },
  city_manager: { label: 'Admin', icon: Building2, color: 'bg-purple-100 text-purple-800' },
  super_admin: { label: 'Super Admin', icon: Shield, color: 'bg-rose-100 text-rose-800' },
};

export function Navbar() {
  const { user, cities, selectedCity, setSelectedCityId, platformConfig, logout } = useApp();
  const navigate = useNavigate();
  const location = useLocation();

  const homePath = user ? getRoleHomePath(user.role) : '/';
  const roleInfo = user ? ROLE_META[user.role] : null;
  const RoleIcon = roleInfo?.icon;
  const isAuthPage = location.pathname.endsWith('/login');

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5">
        <div className="flex items-center gap-3">
          <Link to={homePath} className="flex items-center gap-2.5">
            <img
              src="/Logo_wihtout_Background.png"
              alt="TownYaar"
              className="h-10 w-10 object-contain shrink-0"
            />
            <div>
              <div className="text-base font-extrabold tracking-tight leading-none">
                <span className="text-navy">Town</span>
                <span className="text-saffron">Yaar</span>
              </div>
              <div className="text-[10px] font-medium text-slate-500">
                {platformConfig?.tagline || 'Your Town. Your People. Your App.'}
              </div>
            </div>
          </Link>

          {!isAuthPage && (!user || user.role === 'customer') && cities.length > 0 && (
            <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5">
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
          )}
        </div>

        <div className="flex items-center gap-3">
          {user && roleInfo && RoleIcon ? (
            <>
              <Link
                to={homePath}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${roleInfo.color}`}
              >
                <RoleIcon className="w-3.5 h-3.5" />
                <span>{roleInfo.label}</span>
              </Link>

              <div className="hidden sm:flex items-center gap-1.5 text-xs">
                <UserIcon className="w-3.5 h-3.5 text-slate-400" />
                <span className="font-semibold text-slate-800">{user.name}</span>
                <span className="text-slate-400">({user.phone})</span>
              </div>

              <button
                onClick={() => {
                  const targetLogin = getRoleLoginPath(user.role);
                  logout();
                  navigate(targetLogin);
                }}
                className="flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-600"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Logout</span>
              </button>
            </>
          ) : (
            !isAuthPage && (
              <div className="flex items-center gap-2">
                <Link
                  to="/delivery-partner/login"
                  className="hidden sm:inline-block rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:text-navy"
                >
                  Delivery Partner
                </Link>
                <Link
                  to="/store-owner/login"
                  className="hidden sm:inline-block rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:text-navy"
                >
                  Store Owner
                </Link>
                <Link
                  to="/login"
                  className="rounded-xl bg-saffron px-4 py-2 text-xs font-bold text-white shadow-xs hover:opacity-95"
                >
                  Sign In / Sign Up
                </Link>
              </div>
            )
          )}
        </div>
      </div>
    </header>
  );
}
