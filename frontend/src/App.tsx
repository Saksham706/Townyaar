import React from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { AppProvider, getRoleHomePath, useApp } from './context/AppContext';
import { Navbar } from './components/Navbar';
import { LoginPage } from './pages/auth/LoginPage';
import { CustomerPanel } from './pages/customer/CustomerPanel';
import { StoreOwnerPanel } from './pages/store/StoreOwnerPanel';
import { RiderPanel } from './pages/rider/RiderPanel';
import { CityManagerPanel } from './pages/cityManager/CityManagerPanel';
import { AdminPanel } from './pages/admin/AdminPanel';
import { UserRole } from './types';

function ProtectedRoute({
  allowedRoles,
  children,
}: {
  allowedRoles: UserRole[];
  children: React.ReactNode;
}) {
  const { user, loadingAuth } = useApp();

  if (loadingAuth) {
    return (
      <div className="flex items-center justify-center py-20 text-sm font-semibold text-slate-500">
        Verifying session...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <div className="rounded-2xl bg-white p-8 text-center border border-slate-200 shadow-xs space-y-4">
          <ShieldAlert className="w-12 h-12 text-rose-500 mx-auto" />
          <h2 className="text-xl font-extrabold text-navy">403 — Access Restricted</h2>
          <p className="text-xs text-slate-600">
            Your account role (<strong>{user.role.replace('_', ' ')}</strong>) does not have permission to open this portal.
          </p>
          <Link
            to={getRoleHomePath(user.role)}
            className="inline-block rounded-xl bg-navy px-5 py-2.5 text-xs font-bold text-white"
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
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar />

      <main className="flex-1">
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<CustomerHomeRoute />} />
          <Route
            path="/store"
            element={
              <ProtectedRoute allowedRoles={['store_owner']}>
                <StoreOwnerPanel />
              </ProtectedRoute>
            }
          />
          <Route
            path="/rider"
            element={
              <ProtectedRoute allowedRoles={['delivery_partner']}>
                <RiderPanel />
              </ProtectedRoute>
            }
          />
          <Route
            path="/city-manager"
            element={
              <ProtectedRoute allowedRoles={['city_manager']}>
                <CityManagerPanel />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['super_admin']}>
                <AdminPanel />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-navy px-4 py-2.5 text-xs font-bold text-white shadow-xl border border-slate-700">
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
