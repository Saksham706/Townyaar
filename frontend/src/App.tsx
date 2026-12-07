import { useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { Navbar } from './components/Navbar';
import { AuthModal } from './components/AuthModal';
import { CustomerPanel } from './pages/customer/CustomerPanel';
import { StoreOwnerPanel } from './pages/store/StoreOwnerPanel';
import { RiderPanel } from './pages/rider/RiderPanel';
import { CityManagerPanel } from './pages/cityManager/CityManagerPanel';
import { AdminPanel } from './pages/admin/AdminPanel';

function AppShell() {
  const { toast } = useApp();
  const [authOpen, setAuthOpen] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar onOpenAuth={() => setAuthOpen(true)} />

      <main className="flex-1">
        <Routes>
          <Route path="/" element={<CustomerPanel onOpenAuth={() => setAuthOpen(true)} />} />
          <Route path="/store" element={<StoreOwnerPanel />} />
          <Route path="/rider" element={<RiderPanel />} />
          <Route path="/city-manager" element={<CityManagerPanel />} />
          <Route path="/admin" element={<AdminPanel />} />
        </Routes>
      </main>

      {authOpen && <AuthModal onClose={() => setAuthOpen(false)} />}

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
