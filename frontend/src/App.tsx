import React from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { AppProvider, getRoleHomePath, useApp } from './context/AppContext';
import { Navbar } from './components/Navbar';
import { BrandLogo } from './components/BrandLogo';
import {
  CustomerAuthPage,
  DeliveryPartnerAuthPage,
  StoreOwnerAuthPage,
  AdminAuthPage,
  SuperAdminAuthPage,
} from './pages/auth/RoleAuthPages';
import { CustomerPanel } from './pages/customer/CustomerPanel';
import { StoreOwnerPanel } from './pages/store/StoreOwnerPanel';
import { RiderPanel } from './pages/rider/RiderPanel';
import { CityManagerPanel } from './pages/cityManager/CityManagerPanel';
import { AdminPanel } from './pages/admin/AdminPanel';
import { UserRole } from './types';

function ProtectedRoute({
  allowedRoles,
  loginPath,
  children,
}: {
  allowedRoles: UserRole[];
  loginPath: string;
  children: React.ReactNode;
}) {
  const { user, loadingAuth } = useApp();

  if (loadingAuth) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-24 text-sm font-semibold text-slate-600 dark:text-[#F5C451]">
        <BrandLogo size="md" />
        <span>Verifying session...</span>
      </div>
    );
  }

  if (!user) {
    return <Navigate to={loginPath} replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 animate-ty-enter">
        <div className="ty-card rounded-3xl p-8 text-center space-y-4">
          <div className="flex justify-center">
            <BrandLogo size="md" />
          </div>
          <ShieldAlert className="w-12 h-12 text-rose-500 mx-auto" />
          <h2 className="text-xl font-extrabold text-navy dark:text-[#F5C451]">
            403 — Access Restricted
          </h2>
          <p className="text-xs text-slate-600 dark:text-zinc-300">
            Your account role (<strong>{user.role.replace('_', ' ')}</strong>) does not have
            permission to open this portal.
          </p>
          <Link
            to={getRoleHomePath(user.role)}
            className="ty-btn-accent inline-block rounded-xl px-5 py-2.5 text-xs font-bold"
          >
            Go to Your Portal
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

function CustomerHomeRoute() {
  const { user, loadingAuth } = useApp();
  if (!loadingAuth && user && user.role !== 'customer') {
    return <Navigate to={getRoleHomePath(user.role)} replace />;
  }
  return <CustomerPanel />;
}

function AppShell() {
  const { toast } = useApp();

  return (
    <div className="min-h-screen flex flex-col ty-canvas transition-colors duration-300">
      <main className="flex-1">
        <Routes>
          {/* Customer Portal & Sign Up / Sign In */}
          <Route path="/" element={<CustomerHomeRoute />} />
          <Route
            path="/login"
            element={
              <>
                <Navbar />
                <CustomerAuthPage />
              </>
            }
          />

          {/* Delivery Partner Portal & Sign Up / Sign In */}
          <Route
            path="/delivery-partner/login"
            element={
              <>
                <Navbar />
                <DeliveryPartnerAuthPage />
              </>
            }
          />
          <Route
            path="/delivery-partner"
            element={
              <ProtectedRoute allowedRoles={['delivery_partner']} loginPath="/delivery-partner/login">
                <RiderPanel />
              </ProtectedRoute>
            }
          />

          {/* Store Owner Portal & Sign In / Sign Up */}
          <Route
            path="/store-owner/login"
            element={
              <>
                <Navbar />
                <StoreOwnerAuthPage />
              </>
            }
          />
          <Route
            path="/store-owner"
            element={
              <ProtectedRoute allowedRoles={['store_owner']} loginPath="/store-owner/login">
                <StoreOwnerPanel />
              </ProtectedRoute>
            }
          />

          {/* Admin (City Manager) Portal & Sign In */}
          <Route
            path="/admin/login"
            element={
              <>
                <Navbar />
                <AdminAuthPage />
              </>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['city_manager']} loginPath="/admin/login">
                <CityManagerPanel />
              </ProtectedRoute>
            }
          />

          {/* Super Admin Portal & Sign In */}
          <Route
            path="/superadmin/login"
            element={
              <>
                <Navbar />
                <SuperAdminAuthPage />
              </>
            }
          />
          <Route
            path="/superadmin"
            element={
              <ProtectedRoute allowedRoles={['super_admin']} loginPath="/superadmin/login">
                <AdminPanel />
              </ProtectedRoute>
            }
          />

          {/* Legacy route redirects */}
          <Route path="/store" element={<Navigate to="/store-owner" replace />} />
          <Route path="/rider" element={<Navigate to="/delivery-partner" replace />} />
          <Route path="/city-manager" element={<Navigate to="/admin" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-navy dark:bg-[#141418] px-4 py-2.5 text-xs font-bold text-white dark:text-[#F5C451] shadow-xl border border-orange-400/40 dark:border-[#D4AF37]/45 animate-ty-enter">
          {toast}
        </div>
      )}
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </BrowserRouter>
  );
}

export default App;
