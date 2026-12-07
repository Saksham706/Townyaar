import React, { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  BookOpen,
  MapPin,
  Store as StoreIcon,
  Users,
  Wallet,
  Upload,
  Trash2,
  Search,
  Tags,
  Settings,
  Calendar,
  Building2,
  ShoppingBag,
  IndianRupee,
  TrendingUp,
} from 'lucide-react';
import { apiFetch, formatINR, uploadImageFile } from '../../api/client';
import { useApp } from '../../context/AppContext';
import {
  Category,
  City,
  LedgerEntry,
  MasterProduct,
  OrderStatus,
  Store,
  User,
  UserRole,
} from '../../types';
import { LeafletMapPicker } from '../../components/LeafletMapPicker';
import { DashboardLayout, SidebarNavItem } from '../../components/DashboardLayout';
import { OrdersPaymentsChart, TimeSeriesPoint } from '../../components/OverviewCharts';
import { StatusBadge } from '../../components/StatusBadge';

type AnalyticsPeriod = 'today' | 'yesterday' | 'weekly' | 'monthly' | 'yearly';

interface CityManagerOption {
  _id: string;
  name: string;
  phone: string;
  cityId?: { _id: string; name: string; slug: string };
}

interface RecentOrderRow {
  _id: string;
  orderNumber: string;
  storeName: string;
  customerName: string;
  cityName: string;
  paymentMethod: string;
  paymentStatus: string;
  status: OrderStatus;
  grandTotalPaise: number;
  createdAt: string;
}

interface PlatformAnalytics {
  period: AnalyticsPeriod;
  selectedManager: {
    _id: string;
    name: string;
    phone: string;
    cityName: string;
    cityId: string;
  } | null;
  cityManagers: CityManagerOption[];
  totalOrders: number;
  deliveredOrders: number;
  activeOrders: number;
  cancelledOrders: number;
  gmvPaise: number;
  totalPaymentsPaise: number;
  grossOrderValuePaise: number;
  platformRevenuePaise: number;
  storePayablesPaise: number;
  riderPayoutsPaise: number;
  avgOrderValuePaise: number;
  codOrders: number;
  upiDoorstepOrders: number;
  onlineOrders: number;
  codPaymentsPaise: number;
  upiDoorstepPaymentsPaise: number;
  onlinePaymentsPaise: number;
  storesCount: number;
  ridersCount: number;
  customersCount: number;
  masterProductsCount: number;
  citiesCount: number;
  statusCounts: Record<OrderStatus, number>;
  timeSeries: TimeSeriesPoint[];
  recentOrders: RecentOrderRow[];
}

export function AdminPanel() {
  const { user: currentUser, platformConfig, integrations, refreshCities, refreshConfig, showToast } =
    useApp();
  const [section, setSection] = useState<
    'overview' | 'cities' | 'categories' | 'master' | 'stores' | 'users' | 'ledger' | 'settings'
  >('overview');

  // Overview Filters
  const [period, setPeriod] = useState<AnalyticsPeriod>('monthly');
  const [selectedCityManagerId, setSelectedCityManagerId] = useState<string>('');

  // Sub-tabs
  const [masterTab, setMasterTab] = useState<'browse' | 'add' | 'csv'>('browse');
  const [storeTab, setStoreTab] = useState<'all' | 'pending' | 'payouts'>('all');
  const [userFilterTab, setUserFilterTab] = useState<
    'all' | 'city_manager' | 'store_owner' | 'delivery_partner' | 'customer'
  >('all');

  const [analytics, setAnalytics] = useState<PlatformAnalytics | null>(null);
  const [masterItems, setMasterItems] = useState<MasterProduct[]>([]);
  const [masterSearch, setMasterSearch] = useState('');
  const [categories, setCategories] = useState<Category[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);

  const [newCategory, setNewCategory] = useState({ name: '', icon: '🛍️', description: '' });
  const [newMaster, setNewMaster] = useState({
    name: '',
    brand: '',
    barcode: '',
    categoryId: '',
    defaultUnit: '',
    mrpRupees: '',
    description: '',
    imageUrl: '',
  });
  const [bulkCsv, setBulkCsv] = useState('');
  const [uploading, setUploading] = useState(false);

  const [newCity, setNewCity] = useState({
    name: '',
    state: '',
    lat: 29.3948,
    lng: 79.1265,
    deliveryRupees: '25',
    freeAboveRupees: '299',
    commissionPercent: '10',
    riderPayoutRupees: '25',
    cashLimitRupees: '2000',
  });

  const [newUser, setNewUser] = useState({
    phone: '',
    name: '',
    role: 'city_manager' as 'city_manager' | 'store_owner',
    cityId: '',
  });
  const [staffFormError, setStaffFormError] = useState('');

  const [settingsForm, setSettingsForm] = useState({
    brandName: '',
    tagline: '',
    upiId: '',
    upiMerchantName: '',
    supportPhone: '',
    supportEmail: '',
  });

  useEffect(() => {
    if (platformConfig) {
      setSettingsForm({
        brandName: platformConfig.brandName || '',
        tagline: platformConfig.tagline || '',
        upiId: platformConfig.upiId || '',
        upiMerchantName: platformConfig.upiMerchantName || '',
        supportPhone: platformConfig.supportPhone || '',
        supportEmail: platformConfig.supportEmail || '',
      });
    }
  }, [platformConfig]);

  const loadAnalytics = useCallback(async () => {
    const params = new URLSearchParams({ period });
    if (selectedCityManagerId) params.set('cityManagerId', selectedCityManagerId);
    const aRes = await apiFetch<PlatformAnalytics>(`/admin/analytics?${params.toString()}`);
    setAnalytics(aRes);
  }, [period, selectedCityManagerId]);

  const loadAll = useCallback(async () => {
    const [mRes, cRes, catRes, sRes, uRes, lRes] = await Promise.all([
      apiFetch<{ items: MasterProduct[] }>(
        `/master-catalog${masterSearch ? `?search=${encodeURIComponent(masterSearch)}` : ''}`
      ),
      apiFetch<{ cities: City[] }>('/cities'),
      apiFetch<{ categories: Category[] }>('/categories'),
      apiFetch<{ stores: Store[] }>('/stores?includeUnapproved=true'),
      apiFetch<{ users: User[] }>('/admin/users'),
      apiFetch<{ entries: LedgerEntry[] }>('/ledger'),
    ]);
    setMasterItems(mRes.items);
    setCities(cRes.cities);
    setCategories(catRes.categories);
    setStores(sRes.stores);
    setUsers(uRes.users);
    setLedger(lRes.entries);
    if (catRes.categories[0]) {
      setNewMaster((p) => (p.categoryId ? p : { ...p, categoryId: catRes.categories[0]._id }));
    }
    if (cRes.cities[0]) {
      setNewUser((p) => (p.cityId ? p : { ...p, cityId: cRes.cities[0]._id }));
    }
  }, [masterSearch]);

  useEffect(() => {
    loadAnalytics().catch(() => {});
  }, [loadAnalytics]);

  useEffect(() => {
    loadAll().catch(() => {});
  }, [loadAll]);

  const handleMasterImageUpload = async (file: File) => {
    setUploading(true);
    try {
      const url = await uploadImageFile(file);
      setNewMaster((p) => ({ ...p, imageUrl: url }));
      showToast('Uploaded image to Cloudinary!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/categories', { method: 'POST', body: JSON.stringify(newCategory) });
      setNewCategory({ name: '', icon: '🛍️', description: '' });
      await loadAll();
      showToast('Category added to MongoDB');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create category');
    }
  };

  const handleDeleteCategory = async (id: string, name: string) => {
    if (!window.confirm(`Delete category "${name}"?`)) return;
    try {
      await apiFetch(`/categories/${id}`, { method: 'DELETE' });
      await loadAll();
      showToast(`Deleted category "${name}"`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete category');
    }
  };

  const handleCreateMaster = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMaster.categoryId) return showToast('Create a category first');
    try {
      await apiFetch('/master-catalog', {
        method: 'POST',
        body: JSON.stringify({
          name: newMaster.name,
          brand: newMaster.brand || 'Generic',
          barcode: newMaster.barcode || undefined,
          categoryId: newMaster.categoryId,
          defaultUnit: newMaster.defaultUnit || '1 pc',
          description: newMaster.description,
          imageUrl: newMaster.imageUrl,
          defaultVariants: [
            {
              label: newMaster.defaultUnit || '1 pc',
              mrpPaise: Math.round(Number(newMaster.mrpRupees || 0) * 100),
            },
          ],
        }),
      });
      setNewMaster({
        ...newMaster,
        name: '',
        brand: '',
        barcode: '',
        defaultUnit: '',
        mrpRupees: '',
        description: '',
        imageUrl: '',
      });
      setMasterTab('browse');
      await Promise.all([loadAll(), loadAnalytics()]);
      showToast('Added item to Master Catalog');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create item');
    }
  };

  const handleBulkMasterCsv = async () => {
    if (!bulkCsv.trim()) return;
    try {
      const res = await apiFetch<{ createdCount: number; updatedCount: number }>(
        '/master-catalog/bulk-csv',
        { method: 'POST', body: JSON.stringify({ csvText: bulkCsv }) }
      );
      setBulkCsv('');
      setMasterTab('browse');
      await Promise.all([loadAll(), loadAnalytics()]);
      showToast(`CSV Imported: ${res.createdCount} created, ${res.updatedCount} updated`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'CSV import failed');
    }
  };

  const handleDeleteMaster = async (id: string) => {
    await apiFetch(`/master-catalog/${id}`, { method: 'DELETE' });
    await Promise.all([loadAll(), loadAnalytics()]);
    showToast('Deleted Master Catalog item');
  };

  const handleCreateCity = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/cities', {
        method: 'POST',
        body: JSON.stringify({
          name: newCity.name,
          state: newCity.state,
          center: { lat: newCity.lat, lng: newCity.lng },
          defaultDeliveryFeePaise: Math.round(Number(newCity.deliveryRupees) * 100),
          freeDeliveryAbovePaise: Math.round(Number(newCity.freeAboveRupees) * 100),
          defaultCommissionPercent: Number(newCity.commissionPercent),
          defaultRiderPayoutPaise: Math.round(Number(newCity.riderPayoutRupees) * 100),
          riderCashLimitPaise: Math.round(Number(newCity.cashLimitRupees) * 100),
        }),
      });
      setNewCity({ ...newCity, name: '', state: '' });
      await Promise.all([loadAll(), loadAnalytics(), refreshCities()]);
      showToast('New city launched in MongoDB!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create city');
    }
  };

  const handleDeleteCity = async (id: string, name: string) => {
    if (!window.confirm(`Delete city "${name}"?`)) return;
    try {
      await apiFetch(`/cities/${id}`, { method: 'DELETE' });
      await Promise.all([loadAll(), loadAnalytics(), refreshCities()]);
      showToast(`Deleted city "${name}"`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete city');
    }
  };

  const handleToggleStoreApproval = async (store: Store) => {
    await apiFetch(`/stores/${store._id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isApproved: !store.isApproved }),
    });
    await Promise.all([loadAll(), loadAnalytics()]);
    showToast(`${store.name} ${!store.isApproved ? 'approved' : 'unapproved'}`);
  };

  const handleSettleStore = async (store: Store) => {
    if (store.payableBalancePaise <= 0) return;
    await apiFetch('/ledger/store-payout', {
      method: 'POST',
      body: JSON.stringify({ storeId: store._id, amountPaise: store.payableBalancePaise }),
    });
    await Promise.all([loadAll(), loadAnalytics()]);
    showToast(`Settled ${formatINR(store.payableBalancePaise)} payout to ${store.name}`);
  };

  const handleDeleteStore = async (id: string, name: string) => {
    if (!window.confirm(`Delete store "${name}"?`)) return;
    try {
      await apiFetch(`/stores/${id}`, { method: 'DELETE' });
      await Promise.all([loadAll(), loadAnalytics()]);
      showToast(`Deleted store "${name}"`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete store');
    }
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setStaffFormError('');
    try {
      await apiFetch('/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          phone: newUser.phone,
          name: newUser.name,
          role: newUser.role,
          cityId: newUser.cityId || undefined,
        }),
      });
      setNewUser({ ...newUser, phone: '', name: '' });
      await Promise.all([loadAll(), loadAnalytics()]);
      showToast(`${newUser.role === 'city_manager' ? 'Admin' : 'Store Owner'} created in MongoDB!`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create account';
      setStaffFormError(msg);
      showToast(msg);
    }
  };

  const handleRoleChange = async (userId: string, role: UserRole) => {
    await apiFetch(`/admin/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    });
    await Promise.all([loadAll(), loadAnalytics()]);
    showToast('Role updated');
  };

  const handleDeleteUser = async (userId: string, name: string) => {
    if (!window.confirm(`Delete user "${name}"?`)) return;
    try {
      await apiFetch(`/admin/users/${userId}`, { method: 'DELETE' });
      await Promise.all([loadAll(), loadAnalytics()]);
      showToast(`Deleted user "${name}"`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete user');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/config', { method: 'PATCH', body: JSON.stringify(settingsForm) });
      await refreshConfig();
      showToast('Platform settings saved to MongoDB!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update settings');
    }
  };

  const navItems: SidebarNavItem[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'cities', label: 'Cities & Pricing', icon: MapPin, badge: cities.length },
    { id: 'categories', label: 'Categories', icon: Tags, badge: categories.length },
    { id: 'master', label: 'Master Catalog', icon: BookOpen, badge: masterItems.length },
    { id: 'stores', label: 'Stores & Payouts', icon: StoreIcon, badge: stores.length },
    { id: 'users', label: 'Admins & Store Owners', icon: Users, badge: users.length },
    { id: 'ledger', label: 'Central Ledger', icon: Wallet, badge: ledger.length },
    { id: 'settings', label: 'Platform Settings', icon: Settings },
  ];

  const filteredStores = stores.filter((s) => {
    if (storeTab === 'pending') return !s.isApproved;
    if (storeTab === 'payouts') return s.payableBalancePaise > 0;
    return true;
  });

  const filteredUsers = users.filter((u) =>
    userFilterTab === 'all' ? true : u.role === userFilterTab
  );

  const currency = platformConfig?.defaultCurrencySymbol || '₹';

  return (
    <DashboardLayout
      roleBadge="Super Admin"
      title="Super Admin Command Center"
      subtitle="Platform governance, cities, Master Catalog, Admins, Store Owners & Ledger"
      navItems={navItems}
      activeId={section}
      onSelect={(id) => setSection(id as typeof section)}
      headerActions={
        section === 'overview' && analytics ? (
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-saffron hidden sm:block" />
            <select
              value={selectedCityManagerId}
              onChange={(e) => setSelectedCityManagerId(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-navy outline-none focus:border-saffron"
            >
              <option value="">Overall Website (All Cities)</option>
              {analytics.cityManagers.map((cm) => (
                <option key={cm._id} value={cm._id}>
                  {cm.name} — {cm.cityId?.name || 'Unassigned'}
                </option>
              ))}
            </select>
          </div>
        ) : undefined
      }
    >
      {section === 'overview' && analytics && (
        <div className="space-y-6">
          {/* Top Scope & Time Period Filter Bar */}
          <div className="rounded-2xl bg-white p-4 border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-navy/5 px-3 py-1.5 text-xs font-bold text-navy">
                <Building2 className="w-3.5 h-3.5 text-saffron" />
                {analytics.selectedManager
                  ? `City Manager: ${analytics.selectedManager.name} (${analytics.selectedManager.cityName})`
                  : 'Scope: Overall Website Data (All Cities)'}
              </span>
              {analytics.selectedManager && (
                <button
                  onClick={() => setSelectedCityManagerId('')}
                  className="text-xs font-semibold text-saffron hover:underline"
                >
                  Reset to Overall
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Calendar className="w-4 h-4 text-slate-400 mr-1" />
              {(
                [
                  ['today', 'Today'],
                  ['yesterday', 'Yesterday'],
                  ['weekly', 'Weekly'],
                  ['monthly', 'Monthly'],
                  ['yearly', 'Yearly'],
                ] as Array<[AnalyticsPeriod, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setPeriod(key)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    period === key
                      ? 'bg-saffron text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Primary KPI Row */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl bg-white p-5 border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                <span>Total Payments</span>
                <IndianRupee className="w-4 h-4 text-[#0C831F]" />
              </div>
              <div className="text-2xl font-black text-[#0C831F] mt-1.5">
                {formatINR(analytics.totalPaymentsPaise, currency)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Gross Orders: {formatINR(analytics.grossOrderValuePaise, currency)}
              </div>
            </div>

            <div className="rounded-2xl bg-white p-5 border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                <span>Total Orders</span>
                <ShoppingBag className="w-4 h-4 text-navy" />
              </div>
              <div className="text-2xl font-black text-navy mt-1.5">{analytics.totalOrders}</div>
              <div className="text-[11px] text-slate-500 mt-1">
                <span className="text-emerald-700 font-semibold">
                  {analytics.deliveredOrders} Delivered
                </span>{' '}
                • {analytics.activeOrders} Active • {analytics.cancelledOrders} Cancelled
              </div>
            </div>

            <div className="rounded-2xl bg-white p-5 border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                <span>Platform Revenue</span>
                <TrendingUp className="w-4 h-4 text-saffron" />
              </div>
              <div className="text-2xl font-black text-saffron mt-1.5">
                {formatINR(analytics.platformRevenuePaise, currency)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Avg Order Value: {formatINR(analytics.avgOrderValuePaise, currency)}
              </div>
            </div>

            <div className="rounded-2xl bg-white p-5 border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                <span>Active Network</span>
                <StoreIcon className="w-4 h-4 text-navy" />
              </div>
              <div className="text-2xl font-black text-navy mt-1.5">
                {analytics.citiesCount} / {analytics.storesCount} / {analytics.ridersCount}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Cities / Stores / Riders • {analytics.customersCount} Customers
              </div>
            </div>
          </div>

          {/* Interactive Orders & Payment Trend Chart */}
          <OrdersPaymentsChart data={analytics.timeSeries} currency={currency} />

          {/* Payment Split & Order Status Pipeline */}
          <div className="grid gap-5 lg:grid-cols-2">
            {/* Payment Breakdown */}
            <div className="rounded-2xl bg-white p-5 border border-slate-200 shadow-xs space-y-4">
              <h3 className="font-extrabold text-navy text-sm sm:text-base">
                Payment Methods &amp; Settlement Split
              </h3>
              <div className="space-y-3 text-xs">
                {[
                  {
                    label: `Cash on Delivery (${analytics.codOrders} orders)`,
                    amount: analytics.codPaymentsPaise,
                    color: 'bg-saffron',
                  },
                  {
                    label: `Doorstep UPI QR (${analytics.upiDoorstepOrders} orders)`,
                    amount: analytics.upiDoorstepPaymentsPaise,
                    color: 'bg-[#0C831F]',
                  },
                  {
                    label: `Online Razorpay (${analytics.onlineOrders} orders)`,
                    amount: analytics.onlinePaymentsPaise,
                    color: 'bg-navy',
                  },
                ].map((row) => {
                  const pct =
                    analytics.totalPaymentsPaise > 0
                      ? Math.round((row.amount / analytics.totalPaymentsPaise) * 100)
                      : 0;
                  return (
                    <div key={row.label} className="space-y-1">
                      <div className="flex justify-between font-semibold text-slate-700">
                        <span>{row.label}</span>
                        <span className="font-extrabold text-navy">
                          {formatINR(row.amount, currency)} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div className={`h-full ${row.color}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 text-xs">
                <div className="rounded-xl bg-slate-50 p-2.5">
                  <div className="text-[10px] font-bold text-slate-400">Delivered GMV</div>
                  <div className="font-extrabold text-navy">
                    {formatINR(analytics.gmvPaise, currency)}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-2.5">
                  <div className="text-[10px] font-bold text-slate-400">Store Net Pay</div>
                  <div className="font-extrabold text-emerald-700">
                    {formatINR(analytics.storePayablesPaise, currency)}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-2.5">
                  <div className="text-[10px] font-bold text-slate-400">Rider Payouts</div>
                  <div className="font-extrabold text-saffron">
                    {formatINR(analytics.riderPayoutsPaise, currency)}
                  </div>
                </div>
              </div>
            </div>

            {/* Order Status Pipeline */}
            <div className="rounded-2xl bg-white p-5 border border-slate-200 shadow-xs space-y-4">
              <h3 className="font-extrabold text-navy text-sm sm:text-base">
                Order Status Breakdown
              </h3>
              <div className="space-y-2.5 text-xs">
                {[
                  {
                    label: 'Pending Shop / Payment',
                    count:
                      analytics.statusCounts.PENDING_SHOP_ACCEPTANCE +
                      analytics.statusCounts.PENDING_PAYMENT,
                    color: 'bg-amber-500',
                  },
                  {
                    label: 'Accepted / Preparing / Ready',
                    count:
                      analytics.statusCounts.ACCEPTED +
                      analytics.statusCounts.PREPARING +
                      analytics.statusCounts.READY_FOR_PICKUP,
                    color: 'bg-indigo-500',
                  },
                  {
                    label: 'Out for Delivery',
                    count: analytics.statusCounts.OUT_FOR_DELIVERY,
                    color: 'bg-sky-500',
                  },
                  {
                    label: 'Delivered',
                    count: analytics.statusCounts.DELIVERED,
                    color: 'bg-[#0C831F]',
                  },
                  {
                    label: 'Cancelled / Rejected',
                    count: analytics.statusCounts.CANCELLED + analytics.statusCounts.REJECTED,
                    color: 'bg-rose-500',
                  },
                ].map((st) => {
                  const pct =
                    analytics.totalOrders > 0
                      ? Math.round((st.count / analytics.totalOrders) * 100)
                      : 0;
                  return (
                    <div key={st.label} className="space-y-1">
                      <div className="flex justify-between font-semibold text-slate-700">
                        <span>{st.label}</span>
                        <span className="font-extrabold text-navy">
                          {st.count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div className={`h-full ${st.color}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Recent Orders Table */}
          <div className="rounded-2xl bg-white p-5 border border-slate-200 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-navy text-sm sm:text-base">
                Recent Orders ({analytics.recentOrders.length})
              </h3>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setSection('cities')}
                  className="rounded-xl bg-navy px-3 py-1.5 text-xs font-bold text-white"
                >
                  + Launch City
                </button>
                <button
                  onClick={() => setSection('users')}
                  className="rounded-xl bg-saffron px-3 py-1.5 text-xs font-bold text-white"
                >
                  + Create Admin / Store Owner
                </button>
              </div>
            </div>

            {analytics.recentOrders.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                No orders found for this city manager &amp; time period yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3 font-bold">Order #</th>
                      <th className="py-2 pr-3 font-bold">City</th>
                      <th className="py-2 pr-3 font-bold">Store</th>
                      <th className="py-2 pr-3 font-bold">Customer</th>
                      <th className="py-2 pr-3 font-bold">Payment</th>
                      <th className="py-2 pr-3 font-bold">Status</th>
                      <th className="py-2 text-right font-bold">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {analytics.recentOrders.map((o) => (
                      <tr key={o._id}>
                        <td className="py-2.5 pr-3 font-extrabold text-navy">{o.orderNumber}</td>
                        <td className="py-2.5 pr-3 text-slate-600">{o.cityName}</td>
                        <td className="py-2.5 pr-3 font-semibold text-slate-700">{o.storeName}</td>
                        <td className="py-2.5 pr-3 text-slate-600">{o.customerName}</td>
                        <td className="py-2.5 pr-3 uppercase text-[11px] font-semibold text-slate-600">
                          {o.paymentMethod.replace(/_/g, ' ')}
                        </td>
                        <td className="py-2.5 pr-3">
                          <StatusBadge status={o.status} />
                        </td>
                        <td className="py-2.5 text-right font-extrabold text-navy">
                          {formatINR(o.grandTotalPaise, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {section === 'cities' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleCreateCity}
            className="lg:col-span-5 rounded-2xl bg-white p-5 border border-slate-200 space-y-3 h-fit"
          >
            <h3 className="font-extrabold text-navy text-sm">Launch New City</h3>
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                placeholder="City Name"
                value={newCity.name}
                onChange={(e) => setNewCity({ ...newCity, name: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                required
                placeholder="State"
                value={newCity.state}
                onChange={(e) => setNewCity({ ...newCity, state: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>

            <LeafletMapPicker
              lat={newCity.lat}
              lng={newCity.lng}
              onChange={(lat, lng) => setNewCity({ ...newCity, lat, lng })}
              height="160px"
            />

            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="Delivery Fee ₹"
                value={newCity.deliveryRupees}
                onChange={(e) => setNewCity({ ...newCity, deliveryRupees: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                placeholder="Free Above ₹"
                value={newCity.freeAboveRupees}
                onChange={(e) => setNewCity({ ...newCity, freeAboveRupees: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                placeholder="Rider Pay ₹"
                value={newCity.riderPayoutRupees}
                onChange={(e) => setNewCity({ ...newCity, riderPayoutRupees: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                placeholder="COD Limit ₹"
                value={newCity.cashLimitRupees}
                onChange={(e) => setNewCity({ ...newCity, cashLimitRupees: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <button type="submit" className="w-full rounded-xl bg-saffron py-2.5 text-xs font-bold text-white">
              Add City to MongoDB
            </button>
          </form>

          <div className="lg:col-span-7 grid gap-3 sm:grid-cols-2 h-fit">
            {cities.map((c) => (
              <div key={c._id} className="rounded-2xl bg-white p-4 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-extrabold text-navy">
                    {c.name}, {c.state}
                  </h4>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                      Active
                    </span>
                    <button
                      type="button"
                      title="Delete city"
                      onClick={() => handleDeleteCity(c._id, c.name)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-xs text-slate-600">
                  <div>
                    Delivery: <span className="font-bold">{formatINR(c.defaultDeliveryFeePaise)}</span>
                  </div>
                  <div>
                    Free Above: <span className="font-bold">{formatINR(c.freeDeliveryAbovePaise)}</span>
                  </div>
                  <div>
                    Rider Pay: <span className="font-bold">{formatINR(c.defaultRiderPayoutPaise)}</span>
                  </div>
                  <div>
                    COD Limit: <span className="font-bold">{formatINR(c.riderCashLimitPaise)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {section === 'categories' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleCreateCategory}
            className="lg:col-span-4 rounded-2xl bg-white p-5 border border-slate-200 space-y-3 h-fit"
          >
            <h3 className="font-extrabold text-navy text-sm">Create Store Category</h3>
            <input
              required
              placeholder="Category Name (e.g. Grocery & Kirana)"
              value={newCategory.name}
              onChange={(e) => setNewCategory({ ...newCategory, name: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              placeholder="Emoji Icon (e.g. 🛒)"
              value={newCategory.icon}
              onChange={(e) => setNewCategory({ ...newCategory, icon: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              placeholder="Description"
              value={newCategory.description}
              onChange={(e) => setNewCategory({ ...newCategory, description: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <button type="submit" className="w-full rounded-xl bg-saffron py-2.5 text-xs font-bold text-white">
              Save Category
            </button>
          </form>

          <div className="lg:col-span-8 grid gap-3 sm:grid-cols-2 h-fit">
            {categories.map((c) => (
              <div
                key={c._id}
                className="rounded-2xl bg-white p-4 border border-slate-200 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="text-2xl shrink-0">{c.icon}</div>
                  <div className="min-w-0">
                    <div className="font-extrabold text-navy text-sm truncate">{c.name}</div>
                    <div className="text-xs text-slate-500 truncate">
                      {c.description || c.slug}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  title="Delete category"
                  onClick={() => handleDeleteCategory(c._id, c.name)}
                  className="rounded-xl p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {section === 'master' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
            {[
              { id: 'browse', label: `Browse Master SKUs (${masterItems.length})` },
              { id: 'add', label: '+ Add Single SKU' },
              { id: 'csv', label: 'Bulk CSV Import' },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setMasterTab(t.id as typeof masterTab)}
                className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                  masterTab === t.id
                    ? 'bg-navy text-white'
                    : 'bg-white text-slate-600 border border-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {masterTab === 'add' && (
            <form
              onSubmit={handleCreateMaster}
              className="max-w-2xl rounded-2xl bg-white p-6 border border-slate-200 space-y-3"
            >
              <h3 className="font-extrabold text-navy text-sm">Add Global Master Catalog SKU</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  required
                  placeholder="Product Name"
                  value={newMaster.name}
                  onChange={(e) => setNewMaster({ ...newMaster, name: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <input
                  placeholder="Brand"
                  value={newMaster.brand}
                  onChange={(e) => setNewMaster({ ...newMaster, brand: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <input
                  placeholder="EAN Barcode (optional)"
                  value={newMaster.barcode}
                  onChange={(e) => setNewMaster({ ...newMaster, barcode: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <select
                  value={newMaster.categoryId}
                  onChange={(e) => setNewMaster({ ...newMaster, categoryId: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                >
                  {categories.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.icon} {c.name}
                    </option>
                  ))}
                </select>
                <input
                  required
                  placeholder="Default Unit (e.g. 500 ml)"
                  value={newMaster.defaultUnit}
                  onChange={(e) => setNewMaster({ ...newMaster, defaultUnit: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <input
                  required
                  type="number"
                  placeholder="Default MRP ₹"
                  value={newMaster.mrpRupees}
                  onChange={(e) => setNewMaster({ ...newMaster, mrpRupees: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                {integrations?.cloudinaryConfigured && (
                  <label className="sm:col-span-2 flex items-center gap-2 rounded-xl border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-600 cursor-pointer">
                    <Upload className="w-4 h-4 text-saffron" />
                    <span>
                      {uploading
                        ? 'Uploading...'
                        : newMaster.imageUrl
                          ? 'Image uploaded to Cloudinary ✓'
                          : 'Upload Product Image (Cloudinary)'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleMasterImageUpload(f);
                      }}
                    />
                  </label>
                )}
              </div>
              <button type="submit" className="rounded-xl bg-saffron px-5 py-2 text-xs font-bold text-white">
                Save to Master Catalog
              </button>
            </form>
          )}

          {masterTab === 'csv' && (
            <div className="max-w-2xl rounded-2xl bg-white p-6 border border-slate-200 space-y-3">
              <h3 className="font-extrabold text-navy text-sm">Bulk Master Catalog CSV Import</h3>
              <textarea
                rows={6}
                value={bulkCsv}
                onChange={(e) => setBulkCsv(e.target.value)}
                placeholder="barcode,name,brand,category,variant,mrp_rupees"
                className="w-full rounded-xl border border-slate-200 p-3 text-xs font-mono"
              />
              <button
                onClick={handleBulkMasterCsv}
                className="rounded-xl bg-navy px-5 py-2 text-xs font-bold text-white"
              >
                Import CSV
              </button>
            </div>
          )}

          {masterTab === 'browse' && (
            <div className="rounded-2xl bg-white p-5 border border-slate-200 space-y-4">
              <div className="relative max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={masterSearch}
                  onChange={(e) => setMasterSearch(e.target.value)}
                  placeholder="Search SKU or barcode..."
                  className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-xs"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {masterItems.map((m) => {
                  const cat = typeof m.categoryId === 'object' ? m.categoryId : null;
                  return (
                    <div
                      key={m._id}
                      className="rounded-xl border border-slate-200 p-3.5 flex items-start justify-between gap-2"
                    >
                      <div className="flex gap-3 min-w-0">
                        {m.imageUrl && (
                          <img
                            src={m.imageUrl}
                            alt={m.name}
                            className="h-12 w-12 rounded-lg object-cover shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="text-[10px] font-bold uppercase text-slate-400">
                            {cat?.icon} {m.brand} {m.barcode ? `• #${m.barcode}` : ''}
                          </div>
                          <div className="font-bold text-sm text-navy truncate">{m.name}</div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {m.defaultVariants
                              .map((v) => `${v.label}: ${formatINR(v.mrpPaise)}`)
                              .join(' | ')}
                          </div>
                        </div>
                      </div>
                      <button
                        onClick={() => handleDeleteMaster(m._id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {section === 'stores' && (
        <div className="space-y-4">
          <div className="flex gap-2 border-b border-slate-200 pb-3">
            {[
              { id: 'all', label: `All Stores (${stores.length})` },
              {
                id: 'pending',
                label: `Pending Approval (${stores.filter((s) => !s.isApproved).length})`,
              },
              {
                id: 'payouts',
                label: `Payable Due (${stores.filter((s) => s.payableBalancePaise > 0).length})`,
              },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setStoreTab(t.id as typeof storeTab)}
                className={`rounded-xl px-4 py-2 text-xs font-bold ${
                  storeTab === t.id
                    ? 'bg-navy text-white'
                    : 'bg-white text-slate-600 border border-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {filteredStores.map((s) => {
              const city = typeof s.cityId === 'object' ? s.cityId.name : '';
              const owner = typeof s.ownerId === 'object' ? s.ownerId.name : '';
              return (
                <div
                  key={s._id}
                  className="rounded-2xl bg-white p-5 border border-slate-200 flex items-center justify-between gap-3"
                >
                  <div>
                    <h4 className="font-extrabold text-navy">{s.name}</h4>
                    <p className="text-xs text-slate-500">
                      {city} • Owner: {owner} • Commission {s.commissionPercent}%
                    </p>
                    <p className="text-xs font-semibold text-emerald-700 mt-1">
                      Payable: {formatINR(s.payableBalancePaise)} (Sales {formatINR(s.totalSalesPaise)})
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleToggleStoreApproval(s)}
                      className={`rounded-xl px-3 py-2 text-xs font-bold ${
                        s.isApproved
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {s.isApproved ? 'Approved' : 'Approve'}
                    </button>
                    <button
                      disabled={s.payableBalancePaise <= 0}
                      onClick={() => handleSettleStore(s)}
                      className="rounded-xl bg-[#0C831F] px-3 py-2 text-xs font-bold text-white disabled:opacity-40"
                    >
                      Settle
                    </button>
                    <button
                      type="button"
                      title="Delete store"
                      onClick={() => handleDeleteStore(s._id, s.name)}
                      className="rounded-xl p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {section === 'users' && (
        <div className="space-y-5">
          <form
            onSubmit={handleCreateStaff}
            className="rounded-2xl bg-white p-5 border border-slate-200 space-y-3"
          >
            <div>
              <h3 className="font-extrabold text-navy text-sm">
                Create Admin or Store Owner Manually
              </h3>
              <p className="text-xs text-slate-500">
                Super Admin creates City Admins and Store Owners here. Store Owners, Delivery Partners, and Customers can also register directly on the website.
              </p>
            </div>
            {staffFormError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700">
                {staffFormError}
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-5">
              <input
                required
                maxLength={10}
                placeholder="10-digit Mobile"
                value={newUser.phone}
                onChange={(e) =>
                  setNewUser({ ...newUser, phone: e.target.value.replace(/\D/g, '') })
                }
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                required
                placeholder="Full Name"
                value={newUser.name}
                onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <select
                value={newUser.role}
                onChange={(e) =>
                  setNewUser({
                    ...newUser,
                    role: e.target.value as 'city_manager' | 'store_owner',
                  })
                }
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
              >
                <option value="city_manager">Admin (City Manager)</option>
                <option value="store_owner">Store Owner</option>
              </select>
              <select
                value={newUser.cityId}
                onChange={(e) => setNewUser({ ...newUser, cityId: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              >
                <option value="">Select City...</option>
                {cities.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="rounded-xl bg-saffron text-xs font-bold text-white py-2"
              >
                + Create Account
              </button>
            </div>
          </form>

          <div className="flex flex-wrap gap-2">
            {[
              { id: 'all', label: `All (${users.length})` },
              {
                id: 'city_manager',
                label: `Admins (${users.filter((u) => u.role === 'city_manager').length})`,
              },
              {
                id: 'store_owner',
                label: `Store Owners (${users.filter((u) => u.role === 'store_owner').length})`,
              },
              {
                id: 'delivery_partner',
                label: `Delivery Partners (${users.filter((u) => u.role === 'delivery_partner').length})`,
              },
              {
                id: 'customer',
                label: `Customers (${users.filter((u) => u.role === 'customer').length})`,
              },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setUserFilterTab(t.id as typeof userFilterTab)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-bold ${
                  userFilterTab === t.id
                    ? 'bg-navy text-white'
                    : 'bg-white text-slate-600 border border-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-100">
            {filteredUsers.map((u) => {
              const city = typeof u.cityId === 'object' && u.cityId ? u.cityId.name : 'Global';
              return (
                <div
                  key={u._id}
                  className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <span className="font-bold text-navy">{u.name}</span>{' '}
                    <span className="text-slate-500">(+91 {u.phone})</span>
                    <span className="ml-2 rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold">
                      {city}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={u.role}
                      onChange={(e) => handleRoleChange(u._id, e.target.value as UserRole)}
                      className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold"
                    >
                      <option value="customer">customer</option>
                      <option value="store_owner">store_owner</option>
                      <option value="delivery_partner">delivery_partner</option>
                      <option value="city_manager">city_manager (Admin)</option>
                      <option value="super_admin">super_admin</option>
                    </select>
                    {currentUser?._id !== u._id && (
                      <button
                        type="button"
                        title="Delete account"
                        onClick={() => handleDeleteUser(u._id, u.name)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {section === 'ledger' && (
        <div className="rounded-2xl bg-white p-5 border border-slate-200 divide-y divide-slate-100">
          {ledger.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No ledger transactions recorded yet.</p>
          ) : (
            ledger.map((l) => (
              <div key={l._id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-navy">
                      {l.entityType}
                    </span>
                    <span className="font-bold text-navy">{l.entryType.replace(/_/g, ' ')}</span>
                  </div>
                  <p className="text-slate-500 mt-0.5">{l.note}</p>
                </div>
                <div className="text-right">
                  <div
                    className={`font-extrabold ${
                      l.direction === 'credit' ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {l.direction === 'credit' ? '+' : '-'}
                    {formatINR(l.amountPaise)}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {new Date(l.createdAt).toLocaleString()}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {section === 'settings' && (
        <form
          onSubmit={handleSaveSettings}
          className="max-w-xl rounded-2xl bg-white p-6 border border-slate-200 space-y-4"
        >
          <h3 className="font-extrabold text-navy">Global Platform Settings (MongoDB)</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Brand Name</label>
              <input
                value={settingsForm.brandName}
                onChange={(e) => setSettingsForm({ ...settingsForm, brandName: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Tagline</label>
              <input
                value={settingsForm.tagline}
                onChange={(e) => setSettingsForm({ ...settingsForm, tagline: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                Doorstep UPI ID
              </label>
              <input
                placeholder="e.g. merchant@bank"
                value={settingsForm.upiId}
                onChange={(e) => setSettingsForm({ ...settingsForm, upiId: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                UPI Merchant Name
              </label>
              <input
                value={settingsForm.upiMerchantName}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, upiMerchantName: e.target.value })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Support Phone</label>
              <input
                value={settingsForm.supportPhone}
                onChange={(e) => setSettingsForm({ ...settingsForm, supportPhone: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Support Email</label>
              <input
                type="email"
                value={settingsForm.supportEmail}
                onChange={(e) => setSettingsForm({ ...settingsForm, supportEmail: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600 space-y-1">
            <div>
              Cloudinary:{' '}
              <strong className={integrations?.cloudinaryConfigured ? 'text-forest' : 'text-amber-700'}>
                {integrations?.cloudinaryConfigured ? 'Connected' : 'Not Configured'}
              </strong>
            </div>
            <div>
              Razorpay:{' '}
              <strong className={integrations?.razorpayConfigured ? 'text-forest' : 'text-amber-700'}>
                {integrations?.razorpayConfigured ? 'Connected' : 'Not Configured'}
              </strong>
            </div>
          </div>
          <button type="submit" className="rounded-xl bg-navy px-5 py-2.5 text-xs font-bold text-white">
            Save Platform Settings
          </button>
        </form>
      )}
    </DashboardLayout>
  );
}
