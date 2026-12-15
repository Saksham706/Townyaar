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
  ArrowUpRight,
  ArrowDownLeft,
  CheckCircle2,
  Clock,
  RefreshCw,
  CreditCard,
  Plus,
  Pencil,
  Bike,
  Star,
  Navigation,
} from 'lucide-react';
import { apiFetch, formatINR, uploadImageFile } from '../../api/client';
import {
  detectLocationByIP,
  forwardGeocodeQuery,
  lookupIndianPincode,
  reverseGeocodeCoords,
} from '../../utils/locationApi';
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
import { LiveGridDashboard } from '../../components/LiveGridDashboard';
import { OrdersPaymentsChart, TimeSeriesPoint } from '../../components/OverviewCharts';
import { StatusBadge } from '../../components/StatusBadge';
import { BrandLogo } from '../../components/BrandLogo';
import { RightDrawer } from '../../components/RightDrawer';
import { formatBranchTimingSummary } from '../../components/BranchScheduleFields';

type AnalyticsPeriod = 'today' | 'yesterday' | 'weekly' | 'monthly' | 'yearly';
type AdminDrawerType =
  | null
  | 'city'
  | 'category'
  | 'master'
  | 'csv'
  | 'store'
  | 'storePayout'
  | 'riderSettlement'
  | 'staff'
  | 'editUser'
  | 'settings';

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

const DEFAULT_CITY_FORM = {
  id: '',
  name: '',
  state: '',
  pincode: '',
  address: '',
  lat: 29.3948,
  lng: 79.1265,
  deliveryRupees: '25',
  freeAboveRupees: '299',
  commissionPercent: '10',
  riderPayoutRupees: '25',
  cashLimitRupees: '2000',
  isActive: true,
};

const DEFAULT_CATEGORY_FORM = {
  id: '',
  name: '',
  icon: '🛍️',
  description: '',
  isActive: true,
};

const DEFAULT_MASTER_FORM = {
  id: '',
  name: '',
  brand: '',
  barcode: '',
  categoryId: '',
  defaultUnit: '',
  mrpRupees: '',
  description: '',
  imageUrl: '',
  imagesText: '',
};

export function AdminPanel() {
  const {
    user: currentUser,
    platformConfig,
    integrations,
    socket,
    refreshCities,
    refreshConfig,
    showToast,
  } = useApp();

  const [section, setSection] = useState<
    | 'overview'
    | 'grid'
    | 'cities'
    | 'categories'
    | 'master'
    | 'stores'
    | 'payments'
    | 'users'
    | 'ledger'
    | 'settings'
  >('overview');
  const [activeDrawer, setActiveDrawer] = useState<AdminDrawerType>(null);

  // Overview Filters
  const [period, setPeriod] = useState<AnalyticsPeriod>('monthly');
  const [selectedCityManagerId, setSelectedCityManagerId] = useState<string>('');
  const [refreshing, setRefreshing] = useState(false);

  // Sub-tabs & Search Filters
  const [storeTab, setStoreTab] = useState<'all' | 'pending' | 'approved'>('all');
  const [storeSearch, setStoreSearch] = useState('');
  const [paymentModeTab, setPaymentModeTab] = useState<'stores' | 'riders'>('stores');
  const [paymentTab, setPaymentTab] = useState<'due' | 'all' | 'settled'>('due');
  const [paymentSearch, setPaymentSearch] = useState('');
  const [riderSearch, setRiderSearch] = useState('');
  const [userFilterTab, setUserFilterTab] = useState<
    'all' | 'city_manager' | 'store_owner' | 'delivery_partner' | 'customer'
  >('all');
  const [userSearch, setUserSearch] = useState('');
  const [ledgerEntityTab, setLedgerEntityTab] = useState<'all' | 'store' | 'rider' | 'platform'>(
    'all'
  );
  const [ledgerSearch, setLedgerSearch] = useState('');

  // Data state
  const [analytics, setAnalytics] = useState<PlatformAnalytics | null>(null);
  const [masterItems, setMasterItems] = useState<MasterProduct[]>([]);
  const [masterImgIndex, setMasterImgIndex] = useState<Record<string, number>>({});
  const [masterSearch, setMasterSearch] = useState('');
  const [categories, setCategories] = useState<Category[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);

  // Form states
  const [cityForm, setCityForm] = useState(DEFAULT_CITY_FORM);
  const [cityLocating, setCityLocating] = useState(false);
  const [citySearchQuery, setCitySearchQuery] = useState('');
  const [categoryForm, setCategoryForm] = useState(DEFAULT_CATEGORY_FORM);
  const [masterForm, setMasterForm] = useState(DEFAULT_MASTER_FORM);
  const [bulkCsv, setBulkCsv] = useState('');
  const [uploading, setUploading] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  const [storeEditForm, setStoreEditForm] = useState({
    id: '',
    name: '',
    commissionPercent: '10',
    deliveryRadiusKm: '6',
    avgPrepMinutes: '15',
    isApproved: true,
    isFeatured: false,
    isOpen: true,
  });

  const [storePayoutForm, setStorePayoutForm] = useState({
    storeId: '',
    storeName: '',
    maxRupees: 0,
    amountRupees: '',
    note: 'Store bank / UPI payout settlement',
  });

  const [riderSettleForm, setRiderSettleForm] = useState({
    riderId: '',
    riderName: '',
    action: 'deposit' as 'deposit' | 'payout',
    maxRupees: 0,
    amountRupees: '',
    note: '',
  });

  const [newUser, setNewUser] = useState({
    phone: '',
    name: '',
    role: 'city_manager' as 'city_manager' | 'store_owner',
    cityId: '',
  });
  const [staffFormError, setStaffFormError] = useState('');

  const [editUserForm, setEditUserForm] = useState({
    id: '',
    name: '',
    phone: '',
    role: 'customer' as UserRole,
    cityId: '',
    isActive: true,
  });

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
    try {
      const params = new URLSearchParams({ period });
      if (selectedCityManagerId) params.set('cityManagerId', selectedCityManagerId);
      const aRes = await apiFetch<PlatformAnalytics>(`/admin/analytics?${params.toString()}`);
      setAnalytics(aRes);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load analytics');
    }
  }, [period, selectedCityManagerId, showToast]);

  const loadMasterCatalog = useCallback(async (searchQuery: string) => {
    try {
      const mRes = await apiFetch<{ items: MasterProduct[] }>(
        `/master-catalog${searchQuery ? `?search=${encodeURIComponent(searchQuery)}` : ''}`
      );
      setMasterItems(mRes.items);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load Master Catalog');
    }
  }, [showToast]);

  const loadAll = useCallback(async () => {
    try {
      const [cRes, catRes, sRes, uRes, lRes] = await Promise.all([
        apiFetch<{ cities: City[] }>('/cities'),
        apiFetch<{ categories: Category[] }>('/categories'),
        apiFetch<{ stores: Store[] }>('/stores?includeUnapproved=true'),
        apiFetch<{ users: User[] }>('/admin/users'),
        apiFetch<{ entries: LedgerEntry[] }>('/ledger'),
      ]);
      setCities(cRes.cities);
      setCategories(catRes.categories);
      setStores(sRes.stores);
      setUsers(uRes.users);
      setLedger(lRes.entries);
      if (catRes.categories[0]) {
        setMasterForm((p) => (p.categoryId ? p : { ...p, categoryId: catRes.categories[0]._id }));
      }
      if (cRes.cities[0]) {
        setNewUser((p) => (p.cityId ? p : { ...p, cityId: cRes.cities[0]._id }));
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load dashboard data');
    }
  }, [showToast]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadMasterCatalog(masterSearch);
    }, 200);
    return () => clearTimeout(timer);
  }, [masterSearch, loadMasterCatalog]);

  useEffect(() => {
    if (!socket) return;
    const refresh = () => {
      loadAnalytics();
      loadAll();
    };
    socket.on('order:created', refresh);
    socket.on('order:updated', refresh);
    socket.on('rider:assigned', refresh);
    return () => {
      socket.off('order:created', refresh);
      socket.off('order:updated', refresh);
      socket.off('rider:assigned', refresh);
    };
  }, [socket, loadAnalytics, loadAll]);

  const handleManualRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([loadAnalytics(), loadAll(), loadMasterCatalog(masterSearch)]);
      showToast('Dashboard data refreshed');
    } finally {
      setRefreshing(false);
    }
  };

  // --- CITIES CRUD ---
  const openCreateCityDrawer = () => {
    setCityForm(DEFAULT_CITY_FORM);
    setCitySearchQuery('');
    setActiveDrawer('city');
  };

  const openEditCityDrawer = (city: City) => {
    setCityForm({
      id: city._id,
      name: city.name,
      state: city.state,
      pincode: city.pincode || '',
      address: city.address || '',
      lat: city.center.lat,
      lng: city.center.lng,
      deliveryRupees: String(Math.round(city.defaultDeliveryFeePaise / 100)),
      freeAboveRupees: String(Math.round(city.freeDeliveryAbovePaise / 100)),
      commissionPercent: String(city.defaultCommissionPercent ?? 10),
      riderPayoutRupees: String(Math.round(city.defaultRiderPayoutPaise / 100)),
      cashLimitRupees: String(Math.round(city.riderCashLimitPaise / 100)),
      isActive: city.isActive,
    });
    setCitySearchQuery('');
    setActiveDrawer('city');
  };

  const applyGeoToCityForm = (geo: {
    lat?: number;
    lng?: number;
    city?: string;
    state?: string;
    pincode?: string;
    area?: string;
    formatted?: string;
  }) => {
    setCityForm((prev) => ({
      ...prev,
      name: geo.city || prev.name,
      state: geo.state || prev.state,
      pincode: geo.pincode || prev.pincode,
      address: geo.formatted || geo.area || prev.address,
      lat: typeof geo.lat === 'number' ? geo.lat : prev.lat,
      lng: typeof geo.lng === 'number' ? geo.lng : prev.lng,
    }));
  };

  const handleAutoDetectCity = async () => {
    setCityLocating(true);
    try {
      const gpsGeo = await new Promise<{
        lat: number;
        lng: number;
        city?: string;
        state?: string;
        pincode?: string;
        area?: string;
        formatted?: string;
      } | null>((resolve) => {
        if (!navigator.geolocation) {
          resolve(null);
          return;
        }
        navigator.geolocation.getCurrentPosition(
          async (pos) => {
            const { latitude, longitude } = pos.coords;
            const rev = await reverseGeocodeCoords(latitude, longitude).catch(() => null);
            resolve(
              rev
                ? { ...rev, lat: latitude, lng: longitude }
                : { lat: latitude, lng: longitude }
            );
          },
          () => resolve(null),
          { enableHighAccuracy: true, timeout: 7000 }
        );
      });

      const resolved = gpsGeo || (await detectLocationByIP().catch(() => null));
      if (!resolved) {
        showToast('Could not auto-detect location. Enter pincode or tap on the map.');
        return;
      }
      applyGeoToCityForm({
        lat: resolved.lat,
        lng: resolved.lng,
        city: resolved.area,
        state: resolved.state,
        area: resolved.area,
        formatted: [resolved.area, resolved.state].filter(Boolean).join(', '),
      });
      showToast(`Detected ${resolved.area || 'location'}`);
    } finally {
      setCityLocating(false);
    }
  };

  const handleLocateCityQuery = async (rawQuery?: string) => {
    const q = (rawQuery ?? citySearchQuery).trim();
    if (!q) return;
    setCityLocating(true);
    try {
      const cleanPin = q.replace(/\D/g, '');
      if (/^\d{6}$/.test(cleanPin) && q === cleanPin) {
        const pinRes = await lookupIndianPincode(cleanPin);
        if (pinRes.valid) {
          applyGeoToCityForm({
            city: pinRes.district || pinRes.area,
            state: pinRes.state,
            pincode: pinRes.pincode,
            area: pinRes.area,
            formatted: [pinRes.area, pinRes.district, pinRes.state, pinRes.pincode]
              .filter(Boolean)
              .join(', '),
            lat: pinRes.lat,
            lng: pinRes.lng,
          });
          showToast(`Found ${pinRes.district || pinRes.area} (${pinRes.pincode})`);
          return;
        }
      }
      const geo = await forwardGeocodeQuery(q);
      if (!geo) {
        showToast('Location not found. Try a city name or 6-digit pincode.');
        return;
      }
      applyGeoToCityForm({
        lat: geo.lat,
        lng: geo.lng,
        city: geo.area,
        state: geo.state,
        area: geo.area,
        formatted: [geo.area, geo.state].filter(Boolean).join(', '),
      });
      showToast(`Pinned ${geo.area || q}`);
    } finally {
      setCityLocating(false);
    }
  };

  const handleCityMapPinChange = async (lat: number, lng: number) => {
    setCityForm((prev) => ({ ...prev, lat, lng }));
    try {
      const rev = await reverseGeocodeCoords(lat, lng);
      if (rev) {
        applyGeoToCityForm({
          lat,
          lng,
          city: rev.area,
          state: rev.state,
          area: rev.area,
          formatted: [rev.area, rev.state].filter(Boolean).join(', '),
        });
      }
    } catch {
      // ignore reverse-geocode errors on drag/tap
    }
  };

  const handleCityPincodeChange = (val: string) => {
    const cleaned = val.replace(/\D/g, '').slice(0, 6);
    setCityForm((prev) => ({ ...prev, pincode: cleaned }));
    if (cleaned.length === 6) {
      handleLocateCityQuery(cleaned).catch(() => {});
    }
  };

  const handleSaveCity = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    try {
      const payload = {
        name: cityForm.name.trim(),
        state: cityForm.state.trim(),
        pincode: cityForm.pincode.trim(),
        address: cityForm.address.trim(),
        center: { lat: cityForm.lat, lng: cityForm.lng },
        defaultDeliveryFeePaise: Math.max(0, Math.round(Number(cityForm.deliveryRupees || 0) * 100)),
        freeDeliveryAbovePaise: Math.max(0, Math.round(Number(cityForm.freeAboveRupees || 0) * 100)),
        defaultCommissionPercent: Math.min(50, Math.max(0, Number(cityForm.commissionPercent || 10))),
        defaultRiderPayoutPaise: Math.max(0, Math.round(Number(cityForm.riderPayoutRupees || 0) * 100)),
        riderCashLimitPaise: Math.max(0, Math.round(Number(cityForm.cashLimitRupees || 0) * 100)),
        isActive: cityForm.isActive,
      };
      if (cityForm.id) {
        await apiFetch(`/cities/${cityForm.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
        showToast(`Updated city "${payload.name}"`);
      } else {
        await apiFetch('/cities', { method: 'POST', body: JSON.stringify(payload) });
        showToast(`Launched city "${payload.name}"`);
      }
      setCityForm(DEFAULT_CITY_FORM);
      setActiveDrawer(null);
      await Promise.all([loadAll(), loadAnalytics(), refreshCities()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save city');
    } finally {
      setBusyAction(false);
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

  // --- CATEGORIES CRUD ---
  const openCreateCategoryDrawer = () => {
    setCategoryForm(DEFAULT_CATEGORY_FORM);
    setActiveDrawer('category');
  };

  const openEditCategoryDrawer = (cat: Category) => {
    setCategoryForm({
      id: cat._id,
      name: cat.name,
      icon: cat.icon || '🛍️',
      description: cat.description || '',
      isActive: cat.isActive,
    });
    setActiveDrawer('category');
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    try {
      const payload = {
        name: categoryForm.name.trim(),
        icon: categoryForm.icon.trim() || '🛍️',
        description: categoryForm.description.trim(),
        isActive: categoryForm.isActive,
      };
      if (categoryForm.id) {
        await apiFetch(`/categories/${categoryForm.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        showToast(`Updated category "${payload.name}"`);
      } else {
        await apiFetch('/categories', { method: 'POST', body: JSON.stringify(payload) });
        showToast('Category added to MongoDB');
      }
      setCategoryForm(DEFAULT_CATEGORY_FORM);
      setActiveDrawer(null);
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save category');
    } finally {
      setBusyAction(false);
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

  // --- MASTER CATALOG CRUD ---
  const handleMasterImageUpload = async (file: File) => {
    setUploading(true);
    try {
      const url = await uploadImageFile(file);
      setMasterForm((p) => {
        const extra = p.imagesText
          .split(/[\n,]+/)
          .map((s) => s.trim())
          .filter(Boolean);
        const merged = Array.from(new Set([p.imageUrl.trim(), url, ...extra].filter(Boolean)));
        return {
          ...p,
          imageUrl: merged[0] || url,
          imagesText: merged.slice(1).join('\n'),
        };
      });
      showToast('Uploaded image to Cloudinary!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const openCreateMasterDrawer = () => {
    setMasterForm({
      ...DEFAULT_MASTER_FORM,
      categoryId: categories[0]?._id || '',
    });
    setActiveDrawer('master');
  };

  const openEditMasterDrawer = (item: MasterProduct) => {
    const catId =
      item.categoryId && typeof item.categoryId === 'object'
        ? item.categoryId._id
        : item.categoryId || '';
    const firstVar = item.defaultVariants[0];
    const allImgs = Array.from(
      new Set([item.imageUrl, ...(item.images || [])].map((s) => (s || '').trim()).filter(Boolean))
    );
    setMasterForm({
      id: item._id,
      name: item.name,
      brand: item.brand,
      barcode: item.barcode || '',
      categoryId: catId || categories[0]?._id || '',
      defaultUnit: firstVar?.label || item.defaultUnit || '1 pc',
      mrpRupees: firstVar ? String(firstVar.mrpPaise / 100) : '0',
      description: item.description || '',
      imageUrl: allImgs[0] || '',
      imagesText: allImgs.slice(1).join('\n'),
    });
    setActiveDrawer('master');
  };

  const handleSaveMaster = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!masterForm.categoryId) return showToast('Create a category first');
    setBusyAction(true);
    try {
      const unitLabel = masterForm.defaultUnit.trim() || '1 pc';
      const mrpPaise = Math.max(0, Math.round(Number(masterForm.mrpRupees || 0) * 100));
      const allImgs = Array.from(
        new Set(
          [masterForm.imageUrl.trim(), ...masterForm.imagesText.split(/[\n,|]+/)]
            .map((s) => s.trim())
            .filter(Boolean)
        )
      );
      const payload = {
        name: masterForm.name.trim(),
        brand: masterForm.brand.trim() || 'Generic',
        barcode: masterForm.barcode.trim() || '',
        categoryId: masterForm.categoryId,
        defaultUnit: unitLabel,
        description: masterForm.description.trim(),
        imageUrl: allImgs[0] || '',
        images: allImgs,
        defaultVariants: [{ label: unitLabel, mrpPaise }],
      };
      if (masterForm.id) {
        await apiFetch(`/master-catalog/${masterForm.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        showToast(`Updated "${payload.name}"`);
      } else {
        await apiFetch('/master-catalog', {
          method: 'POST',
          body: JSON.stringify({
            ...payload,
            barcode: payload.barcode || undefined,
          }),
        });
        showToast('Added item to Master Catalog');
      }
      setMasterForm({ ...DEFAULT_MASTER_FORM, categoryId: categories[0]?._id || '' });
      setActiveDrawer(null);
      await Promise.all([loadMasterCatalog(masterSearch), loadAnalytics()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save catalog item');
    } finally {
      setBusyAction(false);
    }
  };

  const handleBulkMasterCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkCsv.trim()) return;
    setBusyAction(true);
    try {
      const res = await apiFetch<{ createdCount: number; updatedCount: number }>(
        '/master-catalog/bulk-csv',
        { method: 'POST', body: JSON.stringify({ csvText: bulkCsv }) }
      );
      setBulkCsv('');
      setActiveDrawer(null);
      await Promise.all([loadMasterCatalog(masterSearch), loadAnalytics()]);
      showToast(`CSV Imported: ${res.createdCount} created, ${res.updatedCount} updated`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'CSV import failed');
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteMaster = async (id: string, name: string) => {
    if (!window.confirm(`Delete Master SKU "${name}"?`)) return;
    try {
      await apiFetch(`/master-catalog/${id}`, { method: 'DELETE' });
      await Promise.all([loadMasterCatalog(masterSearch), loadAnalytics()]);
      showToast(`Deleted "${name}" from Master Catalog`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete Master Catalog item');
    }
  };

  // --- STORES & PAYOUTS ---
  const handleToggleStoreApproval = async (store: Store) => {
    try {
      await apiFetch(`/stores/${store._id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isApproved: !store.isApproved }),
      });
      await Promise.all([loadAll(), loadAnalytics()]);
      showToast(`${store.name} ${!store.isApproved ? 'approved' : 'unapproved'}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update store approval');
    }
  };

  const openEditStoreDrawer = (s: Store) => {
    setStoreEditForm({
      id: s._id,
      name: s.name,
      commissionPercent: String(s.commissionPercent ?? 10),
      deliveryRadiusKm: String(s.deliveryRadiusKm ?? 6),
      avgPrepMinutes: String(s.avgPrepMinutes ?? 15),
      isApproved: s.isApproved,
      isFeatured: s.isFeatured,
      isOpen: s.isOpen,
    });
    setActiveDrawer('store');
  };

  const handleSaveStore = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    try {
      await apiFetch(`/stores/${storeEditForm.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          commissionPercent: Math.min(50, Math.max(0, Number(storeEditForm.commissionPercent || 0))),
          deliveryRadiusKm: Math.min(30, Math.max(1, Number(storeEditForm.deliveryRadiusKm || 6))),
          avgPrepMinutes: Math.min(120, Math.max(5, Number(storeEditForm.avgPrepMinutes || 15))),
          isApproved: storeEditForm.isApproved,
          isFeatured: storeEditForm.isFeatured,
          isOpen: storeEditForm.isOpen,
        }),
      });
      setActiveDrawer(null);
      await Promise.all([loadAll(), loadAnalytics()]);
      showToast(`Updated store "${storeEditForm.name}"`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update store');
    } finally {
      setBusyAction(false);
    }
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

  const openStorePayoutDrawer = (store: Store) => {
    if (store.payableBalancePaise <= 0) return;
    const maxRupees = store.payableBalancePaise / 100;
    setStorePayoutForm({
      storeId: store._id,
      storeName: store.name,
      maxRupees,
      amountRupees: String(maxRupees),
      note: `Store payout settlement for ${store.name}`,
    });
    setActiveDrawer('storePayout');
  };

  const handleConfirmStorePayout = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountPaise = Math.round(Number(storePayoutForm.amountRupees || 0) * 100);
    if (amountPaise <= 0) return showToast('Enter a valid payout amount');
    setBusyAction(true);
    try {
      await apiFetch('/ledger/store-payout', {
        method: 'POST',
        body: JSON.stringify({
          storeId: storePayoutForm.storeId,
          amountPaise,
          note: storePayoutForm.note.trim() || 'Store payout settlement',
        }),
      });
      setActiveDrawer(null);
      await Promise.all([loadAll(), loadAnalytics()]);
      showToast(`Settled ${formatINR(amountPaise, currency)} payout to ${storePayoutForm.storeName}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Store payout failed');
    } finally {
      setBusyAction(false);
    }
  };

  const openRiderSettleDrawer = (rider: User, action: 'deposit' | 'payout') => {
    const balancePaise =
      action === 'deposit'
        ? rider.riderProfile?.cashInHandPaise ?? 0
        : rider.riderProfile?.earningsBalancePaise ?? 0;
    if (balancePaise <= 0) return;
    const maxRupees = balancePaise / 100;
    setRiderSettleForm({
      riderId: rider._id,
      riderName: rider.name,
      action,
      maxRupees,
      amountRupees: String(maxRupees),
      note:
        action === 'deposit'
          ? `COD cash deposit received from ${rider.name}`
          : `Rider trip earnings settled for ${rider.name}`,
    });
    setActiveDrawer('riderSettlement');
  };

  const handleConfirmRiderSettlement = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountPaise = Math.round(Number(riderSettleForm.amountRupees || 0) * 100);
    if (amountPaise <= 0) return showToast('Enter a valid amount');
    setBusyAction(true);
    try {
      const endpoint =
        riderSettleForm.action === 'deposit' ? '/ledger/rider-deposit' : '/ledger/rider-payout';
      await apiFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          riderId: riderSettleForm.riderId,
          amountPaise,
          note: riderSettleForm.note.trim() || undefined,
        }),
      });
      setActiveDrawer(null);
      await Promise.all([loadAll(), loadAnalytics()]);
      showToast(
        riderSettleForm.action === 'deposit'
          ? `Recorded ${formatINR(amountPaise, currency)} COD deposit from ${riderSettleForm.riderName}`
          : `Paid ${formatINR(amountPaise, currency)} earnings to ${riderSettleForm.riderName}`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Rider settlement failed');
    } finally {
      setBusyAction(false);
    }
  };

  // --- USERS ---
  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setStaffFormError('');
    setBusyAction(true);
    try {
      await apiFetch('/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          phone: newUser.phone,
          name: newUser.name.trim(),
          role: newUser.role,
          cityId: newUser.cityId || undefined,
        }),
      });
      setNewUser({ ...newUser, phone: '', name: '' });
      setActiveDrawer(null);
      await Promise.all([loadAll(), loadAnalytics()]);
      showToast(`${newUser.role === 'city_manager' ? 'Admin' : 'Store Owner'} created in MongoDB!`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create account';
      setStaffFormError(msg);
      showToast(msg);
    } finally {
      setBusyAction(false);
    }
  };

  const openEditUserDrawer = (u: User) => {
    const cid = u.cityId && typeof u.cityId === 'object' ? u.cityId._id : u.cityId || '';
    setEditUserForm({
      id: u._id,
      name: u.name,
      phone: u.phone,
      role: u.role,
      cityId: cid,
      isActive: u.isActive,
    });
    setActiveDrawer('editUser');
  };

  const handleSaveEditUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    try {
      await apiFetch(`/admin/users/${editUserForm.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editUserForm.name.trim(),
          role: editUserForm.role,
          cityId: editUserForm.cityId ? editUserForm.cityId : null,
          isActive: editUserForm.isActive,
        }),
      });
      setActiveDrawer(null);
      await Promise.all([loadAll(), loadAnalytics()]);
      showToast(`Updated account "${editUserForm.name}"`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update user');
    } finally {
      setBusyAction(false);
    }
  };

  const handleRoleChange = async (userId: string, role: UserRole) => {
    try {
      await apiFetch(`/admin/users/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      await Promise.all([loadAll(), loadAnalytics()]);
      showToast('Role updated');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update role');
    }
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

  // --- PLATFORM SETTINGS ---
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    try {
      await apiFetch('/config', { method: 'PATCH', body: JSON.stringify(settingsForm) });
      await refreshConfig();
      setActiveDrawer(null);
      showToast('Platform settings saved to MongoDB!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update settings');
    } finally {
      setBusyAction(false);
    }
  };

  const payableDueStores = stores.filter((s) => s.payableBalancePaise > 0);
  const totalPayablePaise = stores.reduce((sum, s) => sum + (s.payableBalancePaise || 0), 0);
  const totalStoreSalesPaise = stores.reduce((sum, s) => sum + (s.totalSalesPaise || 0), 0);
  const storePayoutLedger = ledger.filter(
    (l) => l.entityType === 'store' && l.entryType === 'STORE_PAYOUT_SETTLED'
  );

  const riders = users.filter((u) => u.role === 'delivery_partner');
  const totalRiderCashInHandPaise = riders.reduce(
    (sum, r) => sum + (r.riderProfile?.cashInHandPaise ?? 0),
    0
  );
  const totalRiderEarningsPaise = riders.reduce(
    (sum, r) => sum + (r.riderProfile?.earningsBalancePaise ?? 0),
    0
  );

  const navItems: SidebarNavItem[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'grid', label: '6km² Grid & Activity', icon: MapPin },
    { id: 'cities', label: 'Cities & Pricing', icon: MapPin, badge: cities.length },
    { id: 'categories', label: 'Categories', icon: Tags, badge: categories.length },
    { id: 'master', label: 'Master Catalog', icon: BookOpen, badge: masterItems.length },
    { id: 'stores', label: 'Stores', icon: StoreIcon, badge: stores.length },
    { id: 'payments', label: 'Payments', icon: CreditCard, badge: payableDueStores.length },
    { id: 'users', label: 'Admins & Store Owners', icon: Users, badge: users.length },
    { id: 'ledger', label: 'Central Ledger', icon: Wallet, badge: ledger.length },
    { id: 'settings', label: 'Platform Settings', icon: Settings },
  ];

  const filteredStores = stores.filter((s) => {
    const matchesTab =
      storeTab === 'pending'
        ? !s.isApproved
        : storeTab === 'approved'
          ? s.isApproved
          : true;
    const q = storeSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      s.name.toLowerCase().includes(q) ||
      Boolean(s.cityId && typeof s.cityId === 'object' && s.cityId.name.toLowerCase().includes(q)) ||
      Boolean(s.ownerId && typeof s.ownerId === 'object' && s.ownerId.name.toLowerCase().includes(q));
    return matchesTab && matchesSearch;
  });

  const filteredPaymentStores = stores.filter((s) => {
    const matchesTab =
      paymentTab === 'due'
        ? s.payableBalancePaise > 0
        : paymentTab === 'settled'
          ? s.payableBalancePaise <= 0
          : true;
    const q = paymentSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      s.name.toLowerCase().includes(q) ||
      Boolean(s.cityId && typeof s.cityId === 'object' && s.cityId.name.toLowerCase().includes(q));
    return matchesTab && matchesSearch;
  });

  const filteredRiders = riders.filter((r) => {
    const q = riderSearch.trim().toLowerCase();
    return !q || r.name.toLowerCase().includes(q) || r.phone.toLowerCase().includes(q);
  });

  const filteredUsers = users.filter((u) => {
    const matchesRole = userFilterTab === 'all' ? true : u.role === userFilterTab;
    const q = userSearch.trim().toLowerCase();
    const matchesSearch =
      !q || u.name.toLowerCase().includes(q) || u.phone.toLowerCase().includes(q);
    return matchesRole && matchesSearch;
  });

  const filteredLedger = ledger.filter((l) => {
    const matchesEntity = ledgerEntityTab === 'all' ? true : l.entityType === ledgerEntityTab;
    const q = ledgerSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      l.note.toLowerCase().includes(q) ||
      l.entryType.toLowerCase().includes(q) ||
      (l.orderId?.orderNumber || '').toLowerCase().includes(q);
    return matchesEntity && matchesSearch;
  });

  const currency = platformConfig?.defaultCurrencySymbol || '₹';

  return (
    <DashboardLayout
      title="Super Admin Panel"
      navItems={navItems}
      activeId={section}
      onSelect={(id) => {
        setSection(id as typeof section);
        setActiveDrawer(null);
      }}
      sidebarExtra={
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="ty-card rounded-xl p-2.5">
            <div className="text-[10px] font-bold text-slate-500 dark:text-zinc-400">
              Active Cities
            </div>
            <div className="font-black text-navy dark:text-[#F5C451] tabular-nums mt-0.5">
              {cities.length}
            </div>
          </div>
          <div className="ty-card rounded-xl p-2.5">
            <div className="text-[10px] font-bold text-slate-500 dark:text-zinc-400">
              Live Stores
            </div>
            <div className="font-black text-[#FF5A00] dark:text-emerald-400 tabular-nums mt-0.5">
              {stores.filter((s) => s.isApproved).length}/{stores.length}
            </div>
          </div>
        </div>
      }
      headerActions={
        <div className="flex flex-wrap items-center gap-2">
          {section === 'overview' && analytics && (
            <select
              value={selectedCityManagerId}
              onChange={(e) => setSelectedCityManagerId(e.target.value)}
              className="ty-input rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer"
            >
              <option value="">Overall Website (All Cities)</option>
              {analytics.cityManagers.map((cm) => (
                <option key={cm._id} value={cm._id}>
                  {cm.name} — {cm.cityId?.name || 'Unassigned'}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={handleManualRefresh}
            title="Refresh telemetry"
            className="inline-flex items-center gap-1 rounded-lg border border-orange-200 dark:border-[#D4AF37]/30 bg-white dark:bg-[#141418] px-2.5 py-1 text-[11px] font-bold text-navy dark:text-[#F5C451] hover:bg-orange-50 dark:hover:bg-[#1B1B22] transition cursor-pointer active:scale-95"
          >
            <RefreshCw className={`w-3 h-3 ${refreshing ? 'animate-spin' : ''}`} />
            <span className="hidden md:inline">Refresh</span>
          </button>
        </div>
      }
    >
      {/* OVERVIEW SECTION */}
      {section === 'overview' && !analytics && (
        <div className="space-y-6">
          <div className="ty-card rounded-2xl p-5 h-16 ty-skeleton" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="ty-card rounded-2xl p-5 h-32 ty-skeleton" />
            ))}
          </div>
          <div className="ty-card rounded-2xl p-5 h-80 ty-skeleton" />
        </div>
      )}

      {section === 'overview' && analytics && (
        <div className="space-y-6">
          {/* Top Scope & Time Period Filter Bar */}
          <div className="ty-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 animate-ty-enter">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-2 rounded-xl bg-[#FFF2E5] dark:bg-[#D4AF37]/15 border border-orange-200 dark:border-[#D4AF37]/35 px-3 py-1.5 text-xs font-extrabold text-navy dark:text-[#F5C451]">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#FF5A00] dark:bg-[#F5C451] opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-[#FF5A00] dark:bg-[#F5C451]" />
                </span>
                <Building2 className="w-3.5 h-3.5 text-[#FF5A00] dark:text-[#F5C451]" />
                {analytics.selectedManager
                  ? `City Admin: ${analytics.selectedManager.name} (${analytics.selectedManager.cityName})`
                  : 'Scope: Overall Platform Telemetry (All Cities)'}
              </span>
              {analytics.selectedManager && (
                <button
                  onClick={() => setSelectedCityManagerId('')}
                  className="text-xs font-bold text-[#FF5A00] dark:text-[#F5C451] hover:underline cursor-pointer"
                >
                  Reset to Overall
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Calendar className="w-4 h-4 text-[#FF5A00] dark:text-[#D4AF37] mr-1" />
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
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                    period === key
                      ? 'ty-btn-accent'
                      : 'bg-[#FFF5EC] dark:bg-[#19191F] text-slate-600 dark:text-zinc-300 border border-orange-200/60 dark:border-[#D4AF37]/20 hover:border-[#FF5A00]/50 dark:hover:border-[#D4AF37]/50'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Primary KPI Row */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="ty-card ty-card-interactive rounded-2xl p-5 relative overflow-hidden animate-ty-enter animate-ty-delay-1">
              <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#0C831F] to-emerald-400" />
              <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-zinc-400">
                <span>Total Payments</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-[#0C831F] dark:text-emerald-400">
                  <IndianRupee className="w-4 h-4" />
                </span>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-[#0C831F] dark:text-emerald-400 mt-2 tabular-nums">
                {formatINR(analytics.totalPaymentsPaise, currency)}
              </div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 mt-1.5">
                Gross Orders:{' '}
                <strong className="text-navy dark:text-amber-50">
                  {formatINR(analytics.grossOrderValuePaise, currency)}
                </strong>
              </div>
            </div>

            <div className="ty-card ty-card-interactive rounded-2xl p-5 relative overflow-hidden animate-ty-enter animate-ty-delay-2">
              <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-navy to-sky-500 dark:from-[#F5C451] dark:to-[#D4AF37]" />
              <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-zinc-400">
                <span>Total Orders</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-100 dark:bg-[#D4AF37]/15 text-navy dark:text-[#F5C451]">
                  <ShoppingBag className="w-4 h-4" />
                </span>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-navy dark:text-amber-50 mt-2 tabular-nums">
                {analytics.totalOrders}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1.5">
                <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                  {analytics.deliveredOrders} Delivered
                </span>{' '}
                • {analytics.activeOrders} Active • {analytics.cancelledOrders} Cancelled
              </div>
            </div>

            <div className="ty-card ty-card-interactive rounded-2xl p-5 relative overflow-hidden animate-ty-enter animate-ty-delay-3">
              <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#FF5A00] to-amber-400 dark:from-[#F5C451] dark:to-amber-600" />
              <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-zinc-400">
                <span>Platform Revenue</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-100 dark:bg-[#D4AF37]/15 text-[#FF5A00] dark:text-[#F5C451]">
                  <TrendingUp className="w-4 h-4" />
                </span>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-[#FF5A00] dark:text-[#F5C451] mt-2 tabular-nums">
                {formatINR(analytics.platformRevenuePaise, currency)}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1.5">
                Avg Order Value:{' '}
                <strong className="text-navy dark:text-amber-50">
                  {formatINR(analytics.avgOrderValuePaise, currency)}
                </strong>
              </div>
            </div>

            <div className="ty-card ty-card-interactive rounded-2xl p-5 relative overflow-hidden animate-ty-enter animate-ty-delay-4">
              <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-500 to-[#FF5A00] dark:from-[#D4AF37] dark:to-yellow-200" />
              <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-zinc-400">
                <span>Active Network</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-100 dark:bg-[#D4AF37]/15 text-[#FF5A00] dark:text-[#F5C451]">
                  <StoreIcon className="w-4 h-4" />
                </span>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-navy dark:text-[#F5C451] mt-2 tabular-nums">
                {analytics.citiesCount} / {analytics.storesCount} / {analytics.ridersCount}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1.5">
                Cities / Stores / Riders •{' '}
                <strong className="text-navy dark:text-amber-50">{analytics.customersCount}</strong>{' '}
                Customers
              </div>
            </div>
          </div>

          <OrdersPaymentsChart data={analytics.timeSeries} currency={currency} />

          <div className="grid gap-5 lg:grid-cols-2">
            {/* Payment Breakdown */}
            <div className="ty-card rounded-2xl p-5 space-y-4 animate-ty-enter">
              <div className="flex items-center justify-between">
                <h3 className="font-extrabold text-navy dark:text-[#F5C451] text-sm sm:text-base">
                  Payment Methods &amp; Settlement Split
                </h3>
                <span className="rounded-full bg-[#FFF2E5] dark:bg-[#D4AF37]/15 px-2.5 py-0.5 text-[10px] font-bold text-[#FF5A00] dark:text-[#F5C451]">
                  Live Split
                </span>
              </div>
              <div className="space-y-3.5 text-xs">
                {[
                  {
                    label: `Cash on Delivery (${analytics.codOrders} orders)`,
                    amount: analytics.codPaymentsPaise,
                    color: 'bg-[#FF5A00] dark:bg-[#F5C451]',
                  },
                  {
                    label: `Doorstep UPI QR (${analytics.upiDoorstepOrders} orders)`,
                    amount: analytics.upiDoorstepPaymentsPaise,
                    color: 'bg-[#0C831F] dark:bg-emerald-400',
                  },
                  {
                    label: `Online Razorpay (${analytics.onlineOrders} orders)`,
                    amount: analytics.onlinePaymentsPaise,
                    color: 'bg-navy dark:bg-amber-600',
                  },
                ].map((row) => {
                  const pct =
                    analytics.totalPaymentsPaise > 0
                      ? Math.round((row.amount / analytics.totalPaymentsPaise) * 100)
                      : 0;
                  return (
                    <div key={row.label} className="space-y-1.5">
                      <div className="flex justify-between font-semibold text-slate-700 dark:text-zinc-300">
                        <span>{row.label}</span>
                        <span className="font-extrabold text-navy dark:text-amber-50 tabular-nums">
                          {formatINR(row.amount, currency)} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-orange-100/80 dark:bg-[#1C1C22] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-700 ease-out ${row.color}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-3 gap-2.5 pt-3 border-t border-orange-100 dark:border-[#D4AF37]/15 text-xs">
                <div className="ty-surface-soft rounded-xl p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-400 dark:text-zinc-500">
                    Delivered GMV
                  </div>
                  <div className="font-black text-navy dark:text-amber-50 mt-0.5 tabular-nums">
                    {formatINR(analytics.gmvPaise, currency)}
                  </div>
                </div>
                <div className="ty-surface-soft rounded-xl p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-400 dark:text-zinc-500">
                    Store Net Pay
                  </div>
                  <div className="font-black text-emerald-700 dark:text-emerald-400 mt-0.5 tabular-nums">
                    {formatINR(analytics.storePayablesPaise, currency)}
                  </div>
                </div>
                <div className="ty-surface-soft rounded-xl p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-400 dark:text-zinc-500">
                    Rider Payouts
                  </div>
                  <div className="font-black text-[#FF5A00] dark:text-[#F5C451] mt-0.5 tabular-nums">
                    {formatINR(analytics.riderPayoutsPaise, currency)}
                  </div>
                </div>
              </div>
            </div>

            {/* Order Status Pipeline */}
            <div className="ty-card rounded-2xl p-5 space-y-4 animate-ty-enter">
              <div className="flex items-center justify-between">
                <h3 className="font-extrabold text-navy dark:text-[#F5C451] text-sm sm:text-base">
                  Order Status Breakdown
                </h3>
                <span className="rounded-full bg-[#FFF2E5] dark:bg-[#D4AF37]/15 px-2.5 py-0.5 text-[10px] font-bold text-navy dark:text-[#F5C451]">
                  {analytics.totalOrders} Total
                </span>
              </div>
              <div className="space-y-3 text-xs">
                {[
                  {
                    label: 'Pending Shop / Payment',
                    count:
                      analytics.statusCounts.PENDING_SHOP_ACCEPTANCE +
                      analytics.statusCounts.PENDING_PAYMENT,
                    color: 'bg-amber-500 dark:bg-[#F5C451]',
                  },
                  {
                    label: 'Accepted / Preparing / Ready',
                    count:
                      analytics.statusCounts.ACCEPTED +
                      analytics.statusCounts.PREPARING +
                      analytics.statusCounts.READY_FOR_PICKUP,
                    color: 'bg-indigo-500 dark:bg-amber-400',
                  },
                  {
                    label: 'Out for Delivery',
                    count: analytics.statusCounts.OUT_FOR_DELIVERY,
                    color: 'bg-[#FF5A00] dark:bg-[#D4AF37]',
                  },
                  {
                    label: 'Delivered',
                    count: analytics.statusCounts.DELIVERED,
                    color: 'bg-[#0C831F] dark:bg-emerald-400',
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
                    <div key={st.label} className="space-y-1.5">
                      <div className="flex justify-between font-semibold text-slate-700 dark:text-zinc-300">
                        <span>{st.label}</span>
                        <span className="font-extrabold text-navy dark:text-amber-50 tabular-nums">
                          {st.count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-orange-100/80 dark:bg-[#1C1C22] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-700 ease-out ${st.color}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Recent Orders Table */}
          <div className="ty-card rounded-2xl p-5 space-y-4 animate-ty-enter">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-extrabold text-navy dark:text-[#F5C451] text-sm sm:text-base">
                  Recent Orders ({analytics.recentOrders.length})
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Real-time order stream across selected city manager scope
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => {
                    setSection('cities');
                    openCreateCityDrawer();
                  }}
                  className="rounded-xl bg-navy dark:bg-[#19191F] dark:border dark:border-[#D4AF37]/40 px-3.5 py-2 text-xs font-bold text-white dark:text-[#F5C451] hover:opacity-95 transition cursor-pointer"
                >
                  + Launch City
                </button>
                <button
                  onClick={() => {
                    setSection('users');
                    setActiveDrawer('staff');
                  }}
                  className="ty-btn-accent rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer"
                >
                  + Create Admin / Store Owner
                </button>
              </div>
            </div>

            {analytics.recentOrders.length === 0 ? (
              <div className="ty-surface-soft rounded-xl py-8 text-center text-xs text-slate-500 dark:text-zinc-400">
                No orders found for this city manager &amp; time period yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-orange-200/70 dark:border-[#D4AF37]/20 text-slate-500 dark:text-zinc-400">
                      <th className="py-2.5 pr-3 font-bold">Order #</th>
                      <th className="py-2.5 pr-3 font-bold">City</th>
                      <th className="py-2.5 pr-3 font-bold">Store</th>
                      <th className="py-2.5 pr-3 font-bold">Customer</th>
                      <th className="py-2.5 pr-3 font-bold">Payment</th>
                      <th className="py-2.5 pr-3 font-bold">Status</th>
                      <th className="py-2.5 text-right font-bold">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-orange-100/70 dark:divide-[#D4AF37]/10">
                    {analytics.recentOrders.map((o) => (
                      <tr
                        key={o._id}
                        className="hover:bg-[#FFF5EC]/70 dark:hover:bg-[#D4AF37]/5 transition-colors"
                      >
                        <td className="py-3 pr-3 font-extrabold text-navy dark:text-[#F5C451]">
                          {o.orderNumber}
                        </td>
                        <td className="py-3 pr-3 text-slate-600 dark:text-zinc-300">{o.cityName}</td>
                        <td className="py-3 pr-3 font-semibold text-slate-700 dark:text-amber-50">
                          {o.storeName}
                        </td>
                        <td className="py-3 pr-3 text-slate-600 dark:text-zinc-300">
                          {o.customerName}
                        </td>
                        <td className="py-3 pr-3 uppercase text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
                          {o.paymentMethod.replace(/_/g, ' ')}
                        </td>
                        <td className="py-3 pr-3">
                          <StatusBadge status={o.status} />
                        </td>
                        <td className="py-3 text-right font-extrabold text-navy dark:text-[#F5C451] tabular-nums">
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

      {/* CITIES SECTION */}
      {section === 'cities' && (
        <div className="space-y-5 animate-ty-enter">
          <div className="ty-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-extrabold text-navy dark:text-[#F5C451] text-sm">
                Active Cities &amp; Delivery Pricing ({cities.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Manage operating towns, commission rates, delivery fees, rider payouts &amp; COD limits
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateCityDrawer}
              className="ty-btn-accent inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Launch New City</span>
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {cities.map((c) => (
              <div key={c._id} className="ty-card ty-card-interactive rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="font-extrabold text-navy dark:text-[#F5C451] text-sm">
                      {c.name}, {c.state}
                    </h4>
                    <span className="text-[10px] font-semibold text-slate-400 dark:text-zinc-500">
                      {c.center.lat.toFixed(3)}, {c.center.lng.toFixed(3)} • Commission{' '}
                      {c.defaultCommissionPercent}%
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                        c.isActive
                          ? 'bg-emerald-100 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-700/40 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-100 dark:bg-zinc-800 border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-400'
                      }`}
                    >
                      {c.isActive ? 'Active' : 'Paused'}
                    </span>
                    <button
                      type="button"
                      title="Edit city"
                      onClick={() => openEditCityDrawer(c)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-orange-50 dark:hover:bg-[#19191F] hover:text-[#FF5A00] dark:hover:text-[#F5C451] transition cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Delete city"
                      onClick={() => handleDeleteCity(c._id, c.name)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="ty-surface-soft rounded-xl p-2">
                    <div className="text-[10px] text-slate-400 dark:text-zinc-500">Delivery</div>
                    <div className="font-extrabold text-navy dark:text-amber-50 tabular-nums">
                      {formatINR(c.defaultDeliveryFeePaise, currency)}
                    </div>
                  </div>
                  <div className="ty-surface-soft rounded-xl p-2">
                    <div className="text-[10px] text-slate-400 dark:text-zinc-500">Free Above</div>
                    <div className="font-extrabold text-navy dark:text-amber-50 tabular-nums">
                      {formatINR(c.freeDeliveryAbovePaise, currency)}
                    </div>
                  </div>
                  <div className="ty-surface-soft rounded-xl p-2">
                    <div className="text-[10px] text-slate-400 dark:text-zinc-500">Rider Pay</div>
                    <div className="font-extrabold text-[#FF5A00] dark:text-[#F5C451] tabular-nums">
                      {formatINR(c.defaultRiderPayoutPaise, currency)}
                    </div>
                  </div>
                  <div className="ty-surface-soft rounded-xl p-2">
                    <div className="text-[10px] text-slate-400 dark:text-zinc-500">COD Limit</div>
                    <div className="font-extrabold text-navy dark:text-amber-50 tabular-nums">
                      {formatINR(c.riderCashLimitPaise, currency)}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CATEGORIES SECTION */}
      {section === 'categories' && (
        <div className="space-y-5 animate-ty-enter">
          <div className="ty-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-extrabold text-navy dark:text-[#F5C451] text-sm">
                Store Categories ({categories.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Organize storefront shelves and store classifications across all towns
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateCategoryDrawer}
              className="ty-btn-accent inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create Category</span>
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((c) => (
              <div
                key={c._id}
                className="ty-card ty-card-interactive rounded-2xl p-4 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FFF2E5] dark:bg-[#D4AF37]/15 border border-orange-200/70 dark:border-[#D4AF37]/30 text-2xl shrink-0">
                    {c.icon}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-extrabold text-navy dark:text-[#F5C451] text-sm truncate">
                        {c.name}
                      </span>
                      {!c.isActive && (
                        <span className="rounded bg-slate-200 dark:bg-zinc-800 px-1.5 py-0.5 text-[9px] font-bold text-slate-600 dark:text-zinc-400">
                          Hidden
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-zinc-400 truncate">
                      {c.description || c.slug}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    title="Edit category"
                    onClick={() => openEditCategoryDrawer(c)}
                    className="rounded-xl p-2 text-slate-400 hover:bg-orange-50 dark:hover:bg-[#19191F] hover:text-[#FF5A00] dark:hover:text-[#F5C451] transition cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Delete category"
                    onClick={() => handleDeleteCategory(c._id, c.name)}
                    className="rounded-xl p-2 text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 transition cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MASTER CATALOG SECTION */}
      {section === 'master' && (
        <div className="space-y-4 animate-ty-enter">
          <div className="ty-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-[#FF5A00] dark:text-[#D4AF37] absolute left-3 top-2.5" />
              <input
                type="text"
                value={masterSearch}
                onChange={(e) => setMasterSearch(e.target.value)}
                placeholder="Search SKU name, brand, or barcode..."
                className="ty-input w-full rounded-xl pl-9 pr-3 py-2 text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveDrawer('csv')}
                className="rounded-xl border border-orange-200 dark:border-[#D4AF37]/35 bg-white dark:bg-[#141418] px-4 py-2 text-xs font-bold text-navy dark:text-[#F5C451] hover:bg-orange-50 dark:hover:bg-[#1B1B22] transition cursor-pointer"
              >
                Bulk CSV Import
              </button>
              <button
                type="button"
                onClick={openCreateMasterDrawer}
                className="ty-btn-accent inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Single SKU</span>
              </button>
            </div>
          </div>

          <div className="ty-card rounded-2xl p-5">
            {masterItems.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-zinc-400 py-8 text-center">
                No Master Catalog SKUs match your search.
              </p>
            ) : (
              <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {masterItems.map((m) => {
                  const cat = m.categoryId && typeof m.categoryId === 'object' ? m.categoryId : null;
                  const gallery = Array.from(
                    new Set(
                      [...(m.images || []), m.imageUrl]
                        .map((s) => (s || '').trim())
                        .filter(Boolean)
                    )
                  );
                  const activeIdx = Math.min(
                    masterImgIndex[m._id] ?? 0,
                    Math.max(0, gallery.length - 1)
                  );
                  const activeSrc = gallery[activeIdx] || '';
                  return (
                    <div
                      key={m._id}
                      className="ty-surface-soft ty-card-interactive rounded-xl p-3.5 flex items-start justify-between gap-2.5"
                    >
                      <div className="flex gap-3 min-w-0">
                        {gallery.length > 0 && (
                          <div className="shrink-0 space-y-1.5">
                            <div className="relative h-16 w-16 rounded-xl bg-white dark:bg-[#111116] border border-orange-200/70 dark:border-[#D4AF37]/30 overflow-hidden flex items-center justify-center p-1">
                              <img
                                src={activeSrc}
                                alt={m.name}
                                className="h-full w-full object-contain rounded-lg"
                              />
                              {gallery.length > 1 && (
                                <span className="absolute bottom-0.5 right-0.5 rounded bg-black/70 px-1 py-0.2 text-[9px] font-bold text-white tabular-nums">
                                  {activeIdx + 1}/{gallery.length}
                                </span>
                              )}
                            </div>
                            {gallery.length > 1 && (
                              <div className="flex items-center gap-1 flex-wrap max-w-16">
                                {gallery.map((imgUrl, idx) => (
                                  <button
                                    key={`${m._id}-thumb-${idx}`}
                                    type="button"
                                    onClick={() =>
                                      setMasterImgIndex((prev) => ({ ...prev, [m._id]: idx }))
                                    }
                                    title={`View photo ${idx + 1}`}
                                    className={`h-4 w-4 rounded border overflow-hidden cursor-pointer transition ${
                                      idx === activeIdx
                                        ? 'border-[#FF5A00] dark:border-[#F5C451] ring-1 ring-[#FF5A00]/50 dark:ring-[#F5C451]/50'
                                        : 'border-orange-200/60 dark:border-zinc-700 opacity-70 hover:opacity-100'
                                    }`}
                                  >
                                    <img
                                      src={imgUrl}
                                      alt={`${m.name} view ${idx + 1}`}
                                      className="h-full w-full object-cover"
                                    />
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="text-[10px] font-bold uppercase text-slate-500 dark:text-zinc-400">
                            {cat?.icon} {m.brand} {m.barcode ? `• #${m.barcode}` : ''}
                          </div>
                          <div className="font-bold text-sm text-navy dark:text-[#F5C451] truncate">
                            {m.name}
                          </div>
                          <div className="text-xs text-slate-600 dark:text-zinc-300 mt-0.5 tabular-nums">
                            {m.defaultVariants
                              .map((v) => `${v.label}: ${formatINR(v.mrpPaise, currency)}`)
                              .join(' | ')}
                          </div>
                          {gallery.length > 1 && (
                            <div className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 mt-1">
                              {gallery.length} catalog images
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditMasterDrawer(m)}
                          title="Edit SKU"
                          className="p-1.5 text-slate-400 hover:text-[#FF5A00] dark:hover:text-[#F5C451] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteMaster(m._id, m.name)}
                          title="Delete SKU"
                          className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* STORES TAB */}
      {section === 'stores' && (
        <div className="space-y-4 animate-ty-enter">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-orange-200/70 dark:border-[#D4AF37]/20 pb-3">
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'all', label: `All Stores (${stores.length})` },
                {
                  id: 'pending',
                  label: `Pending Approval (${stores.filter((s) => !s.isApproved).length})`,
                },
                {
                  id: 'approved',
                  label: `Approved (${stores.filter((s) => s.isApproved).length})`,
                },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setStoreTab(t.id as typeof storeTab)}
                  className={`rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                    storeTab === t.id
                      ? 'ty-btn-accent'
                      : 'ty-card text-slate-600 dark:text-zinc-300'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-68">
              <Search className="w-4 h-4 text-[#FF5A00] dark:text-[#D4AF37] absolute left-3 top-2.5" />
              <input
                type="text"
                value={storeSearch}
                onChange={(e) => setStoreSearch(e.target.value)}
                placeholder="Filter stores by name, owner, or city..."
                className="ty-input w-full rounded-xl pl-9 pr-3 py-2 text-xs"
              />
            </div>
          </div>

          {filteredStores.length === 0 ? (
            <div className="ty-card rounded-2xl p-8 text-center text-xs text-slate-500 dark:text-zinc-400">
              No stores match this filter.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {filteredStores.map((s) => {
                const city = s.cityId && typeof s.cityId === 'object' ? s.cityId.name : 'Unassigned';
                const owner = s.ownerId && typeof s.ownerId === 'object' ? s.ownerId.name : 'Unknown';
                return (
                  <div
                    key={s._id}
                    className="ty-card ty-card-interactive rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h4 className="font-extrabold text-navy dark:text-[#F5C451] truncate">
                          {s.name}
                        </h4>
                        {s.isApproved ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        ) : (
                          <Clock className="w-4 h-4 text-amber-500 shrink-0" />
                        )}
                        {s.isFeatured && (
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500 shrink-0" />
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-zinc-400">
                        {city} • Owner: {owner} • Commission {s.commissionPercent}% •{' '}
                        {s.isOpen ? 'Open' : 'Closed'}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                        {s.address || 'No address set'}{' '}
                        {s.fssaiNumber ? `• FSSAI ${s.fssaiNumber}` : ''}
                      </p>
                      <p className="text-[11px] font-semibold text-[#FF5A00] dark:text-[#F5C451] truncate">
                        {formatBranchTimingSummary(s)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleToggleStoreApproval(s)}
                        className={`rounded-xl px-3 py-2 text-xs font-bold cursor-pointer transition ${
                          s.isApproved
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border dark:border-emerald-700/40'
                            : 'ty-btn-accent'
                        }`}
                      >
                        {s.isApproved ? 'Approved' : 'Approve'}
                      </button>
                      <button
                        type="button"
                        title="Edit store settings"
                        onClick={() => openEditStoreDrawer(s)}
                        className="rounded-xl p-2 text-slate-400 hover:bg-orange-50 dark:hover:bg-[#19191F] hover:text-[#FF5A00] dark:hover:text-[#F5C451] transition cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        title="Delete store"
                        onClick={() => handleDeleteStore(s._id, s.name)}
                        className="rounded-xl p-2 text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 transition cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* PAYMENTS TAB (STORE PAYOUTS + RIDER COD & EARNINGS) */}
      {section === 'payments' && (
        <div className="space-y-5 animate-ty-enter">
          {/* Sub-navigation: Store Payouts vs Rider Cash Desk */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setPaymentModeTab('stores')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                paymentModeTab === 'stores'
                  ? 'ty-btn-accent'
                  : 'ty-card text-slate-600 dark:text-zinc-300'
              }`}
            >
              <StoreIcon className="w-3.5 h-3.5" />
              <span>Store Payouts ({payableDueStores.length} due)</span>
            </button>
            <button
              type="button"
              onClick={() => setPaymentModeTab('riders')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                paymentModeTab === 'riders'
                  ? 'ty-btn-accent'
                  : 'ty-card text-slate-600 dark:text-zinc-300'
              }`}
            >
              <Bike className="w-3.5 h-3.5" />
              <span>Delivery Partner COD &amp; Payouts ({riders.length})</span>
            </button>
          </div>

          {paymentModeTab === 'stores' ? (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="ty-card ty-card-interactive rounded-2xl p-5 relative overflow-hidden">
                  <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#FF5A00] to-amber-400 dark:from-[#F5C451] dark:to-[#D4AF37]" />
                  <div className="text-xs font-bold text-slate-500 dark:text-zinc-400">
                    Total Store Payable Due
                  </div>
                  <div className="text-2xl font-black text-[#FF5A00] dark:text-[#F5C451] mt-1.5 tabular-nums">
                    {formatINR(totalPayablePaise, currency)}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                    Across {payableDueStores.length} stores awaiting settlement
                  </div>
                </div>

                <div className="ty-card ty-card-interactive rounded-2xl p-5 relative overflow-hidden">
                  <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#0C831F] to-emerald-400" />
                  <div className="text-xs font-bold text-slate-500 dark:text-zinc-400">
                    Cumulative Store Sales
                  </div>
                  <div className="text-2xl font-black text-[#0C831F] dark:text-emerald-400 mt-1.5 tabular-nums">
                    {formatINR(totalStoreSalesPaise, currency)}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                    Lifetime gross volume across {stores.length} stores
                  </div>
                </div>

                <div className="ty-card ty-card-interactive rounded-2xl p-5 relative overflow-hidden">
                  <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-navy to-sky-500 dark:from-[#D4AF37] dark:to-amber-500" />
                  <div className="text-xs font-bold text-slate-500 dark:text-zinc-400">
                    Settled Store Payouts
                  </div>
                  <div className="text-2xl font-black text-navy dark:text-amber-50 mt-1.5 tabular-nums">
                    {storePayoutLedger.length}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                    Completed store settlements in ledger
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-orange-200/70 dark:border-[#D4AF37]/20 pb-3">
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'due', label: `Payable Due (${payableDueStores.length})` },
                    { id: 'all', label: `All Store Balances (${stores.length})` },
                    {
                      id: 'settled',
                      label: `Zero Due (${stores.length - payableDueStores.length})`,
                    },
                  ].map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setPaymentTab(t.id as typeof paymentTab)}
                      className={`rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                        paymentTab === t.id
                          ? 'ty-btn-accent'
                          : 'ty-card text-slate-600 dark:text-zinc-300'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-68">
                  <Search className="w-4 h-4 text-[#FF5A00] dark:text-[#D4AF37] absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={paymentSearch}
                    onChange={(e) => setPaymentSearch(e.target.value)}
                    placeholder="Search store payments by name or city..."
                    className="ty-input w-full rounded-xl pl-9 pr-3 py-2 text-xs"
                  />
                </div>
              </div>

              {filteredPaymentStores.length === 0 ? (
                <div className="ty-card rounded-2xl p-8 text-center text-xs text-slate-500 dark:text-zinc-400">
                  No store payment records match this filter.
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {filteredPaymentStores.map((s) => {
                    const city = s.cityId && typeof s.cityId === 'object' ? s.cityId.name : 'Unassigned';
                    const owner = s.ownerId && typeof s.ownerId === 'object' ? s.ownerId.name : 'Unknown';
                    return (
                      <div
                        key={s._id}
                        className="ty-card ty-card-interactive rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-2">
                            <h4 className="font-extrabold text-navy dark:text-[#F5C451]">{s.name}</h4>
                            <span className="rounded-md bg-[#FFF2E5] dark:bg-[#D4AF37]/15 px-2 py-0.5 text-[10px] font-bold text-[#FF5A00] dark:text-[#F5C451]">
                              {s.commissionPercent}% fee
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-zinc-400">
                            {city} • Owner: {owner}
                          </p>
                          <div className="flex flex-wrap gap-3 pt-1 text-xs tabular-nums">
                            <span className="font-bold text-emerald-700 dark:text-emerald-400">
                              Payable: {formatINR(s.payableBalancePaise, currency)}
                            </span>
                            <span className="text-slate-500 dark:text-zinc-400">
                              Total Sales: {formatINR(s.totalSalesPaise, currency)}
                            </span>
                          </div>
                        </div>

                        <button
                          disabled={s.payableBalancePaise <= 0}
                          onClick={() => openStorePayoutDrawer(s)}
                          className="rounded-xl bg-[#0C831F] dark:bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white disabled:opacity-40 cursor-pointer hover:opacity-95 transition active:scale-98"
                        >
                          Settle Payout
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="ty-card ty-card-interactive rounded-2xl p-5 relative overflow-hidden">
                  <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#FF5A00] to-amber-400 dark:from-[#F5C451] dark:to-[#D4AF37]" />
                  <div className="text-xs font-bold text-slate-500 dark:text-zinc-400">
                    Rider COD Cash-in-Hand
                  </div>
                  <div className="text-2xl font-black text-[#FF5A00] dark:text-[#F5C451] mt-1.5 tabular-nums">
                    {formatINR(totalRiderCashInHandPaise, currency)}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                    Cash owed by riders to TownYaar
                  </div>
                </div>

                <div className="ty-card ty-card-interactive rounded-2xl p-5 relative overflow-hidden">
                  <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#0C831F] to-emerald-400" />
                  <div className="text-xs font-bold text-slate-500 dark:text-zinc-400">
                    Rider Earnings Payable
                  </div>
                  <div className="text-2xl font-black text-[#0C831F] dark:text-emerald-400 mt-1.5 tabular-nums">
                    {formatINR(totalRiderEarningsPaise, currency)}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                    Trip payouts pending to riders
                  </div>
                </div>

                <div className="ty-card ty-card-interactive rounded-2xl p-5 relative overflow-hidden">
                  <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-navy to-sky-500 dark:from-[#D4AF37] dark:to-amber-500" />
                  <div className="text-xs font-bold text-slate-500 dark:text-zinc-400">
                    Delivery Partners
                  </div>
                  <div className="text-2xl font-black text-navy dark:text-amber-50 mt-1.5 tabular-nums">
                    {riders.filter((r) => r.riderProfile?.isOnline).length} / {riders.length}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                    Online / Total registered riders
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-[#FF5A00] dark:text-[#D4AF37] absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={riderSearch}
                    onChange={(e) => setRiderSearch(e.target.value)}
                    placeholder="Search delivery partner by name or phone..."
                    className="ty-input w-full rounded-xl pl-9 pr-3 py-2 text-xs"
                  />
                </div>
              </div>

              {filteredRiders.length === 0 ? (
                <div className="ty-card rounded-2xl p-8 text-center text-xs text-slate-500 dark:text-zinc-400">
                  No delivery partners found.
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {filteredRiders.map((r) => {
                    const city = typeof r.cityId === 'object' && r.cityId ? r.cityId.name : 'Global';
                    return (
                      <div
                        key={r._id}
                        className="ty-card ty-card-interactive rounded-2xl p-5 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <h4 className="font-extrabold text-navy dark:text-[#F5C451]">{r.name}</h4>
                            <p className="text-xs text-slate-500 dark:text-zinc-400">
                              +91 {r.phone} • {city} • {r.riderProfile?.totalDeliveries ?? 0} deliveries
                            </p>
                          </div>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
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
                            <div className="text-base font-black text-amber-950 dark:text-amber-50 tabular-nums">
                              {formatINR(r.riderProfile?.cashInHandPaise ?? 0, currency)}
                            </div>
                          </div>
                          <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-700/40 p-3">
                            <div className="text-emerald-800 dark:text-emerald-300 font-semibold">
                              Earnings Payable
                            </div>
                            <div className="text-base font-black text-emerald-950 dark:text-emerald-200 tabular-nums">
                              {formatINR(r.riderProfile?.earningsBalancePaise ?? 0, currency)}
                            </div>
                          </div>
                        </div>

                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={(r.riderProfile?.cashInHandPaise ?? 0) === 0}
                            onClick={() => openRiderSettleDrawer(r, 'deposit')}
                            className="flex-1 rounded-xl bg-navy dark:bg-[#1E1E26] dark:border dark:border-[#D4AF37]/40 py-2 text-xs font-bold text-white dark:text-[#F5C451] disabled:opacity-40 cursor-pointer"
                          >
                            Record Cash Deposit
                          </button>
                          <button
                            type="button"
                            disabled={(r.riderProfile?.earningsBalancePaise ?? 0) === 0}
                            onClick={() => openRiderSettleDrawer(r, 'payout')}
                            className="flex-1 rounded-xl bg-[#0C831F] dark:bg-emerald-600 py-2 text-xs font-bold text-white disabled:opacity-40 cursor-pointer"
                          >
                            Pay Trip Earnings
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* USERS SECTION */}
      {section === 'users' && (
        <div className="space-y-5 animate-ty-enter">
          <div className="ty-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-extrabold text-navy dark:text-[#F5C451] text-sm">
                Admins, Store Owners &amp; Platform Users ({users.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Create City Admins &amp; Store Owners, assign cities, or manage role permissions
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveDrawer('staff')}
              className="ty-btn-accent inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create Admin / Store Owner</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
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
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                    userFilterTab === t.id
                      ? 'ty-btn-accent'
                      : 'ty-card text-slate-600 dark:text-zinc-300'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-[#FF5A00] dark:text-[#D4AF37] absolute left-3 top-2.5" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search user name or phone..."
                className="ty-input w-full rounded-xl pl-9 pr-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="ty-card rounded-2xl divide-y divide-orange-100/70 dark:divide-[#D4AF37]/15">
            {filteredUsers.map((u) => {
              const city = typeof u.cityId === 'object' && u.cityId ? u.cityId.name : 'Global';
              return (
                <div
                  key={u._id}
                  className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs hover:bg-[#FFF5EC]/60 dark:hover:bg-[#D4AF37]/5 transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FFF2E5] dark:bg-[#D4AF37]/15 text-[11px] font-black text-[#FF5A00] dark:text-[#F5C451] shrink-0">
                      {(u.name || 'U').slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <span className="font-bold text-navy dark:text-amber-50">{u.name}</span>{' '}
                      <span className="text-slate-500 dark:text-zinc-400">(+91 {u.phone})</span>
                      <span className="ml-2 rounded-md bg-orange-100/80 dark:bg-[#D4AF37]/15 px-2 py-0.5 text-[10px] font-bold text-[#FF5A00] dark:text-[#F5C451]">
                        {city}
                      </span>
                      {!u.isActive && (
                        <span className="ml-1.5 rounded-md bg-rose-100 dark:bg-rose-950/60 px-1.5 py-0.5 text-[10px] font-bold text-rose-600 dark:text-rose-300">
                          Inactive
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <select
                      value={u.role}
                      onChange={(e) => handleRoleChange(u._id, e.target.value as UserRole)}
                      className="ty-input rounded-lg px-2.5 py-1 text-xs font-semibold"
                    >
                      <option value="customer">customer</option>
                      <option value="store_owner">store_owner</option>
                      <option value="delivery_partner">delivery_partner</option>
                      <option value="city_manager">city_manager (Admin)</option>
                      <option value="super_admin">super_admin</option>
                    </select>
                    <button
                      type="button"
                      title="Edit user details & assigned city"
                      onClick={() => openEditUserDrawer(u)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-orange-50 dark:hover:bg-[#19191F] hover:text-[#FF5A00] dark:hover:text-[#F5C451] transition cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {currentUser?._id !== u._id && (
                      <button
                        type="button"
                        title="Delete account"
                        onClick={() => handleDeleteUser(u._id, u.name)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* CENTRAL LEDGER SECTION */}
      {section === 'ledger' && (
        <div className="space-y-4 animate-ty-enter">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'all', label: `All Entries (${ledger.length})` },
                {
                  id: 'store',
                  label: `Stores (${ledger.filter((l) => l.entityType === 'store').length})`,
                },
                {
                  id: 'rider',
                  label: `Riders (${ledger.filter((l) => l.entityType === 'rider').length})`,
                },
                {
                  id: 'platform',
                  label: `Platform (${ledger.filter((l) => l.entityType === 'platform').length})`,
                },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setLedgerEntityTab(t.id as typeof ledgerEntityTab)}
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                    ledgerEntityTab === t.id
                      ? 'ty-btn-accent'
                      : 'ty-card text-slate-600 dark:text-zinc-300'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-[#FF5A00] dark:text-[#D4AF37] absolute left-3 top-2.5" />
              <input
                type="text"
                value={ledgerSearch}
                onChange={(e) => setLedgerSearch(e.target.value)}
                placeholder="Search ledger by order #, note, or type..."
                className="ty-input w-full rounded-xl pl-9 pr-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="ty-card rounded-2xl p-5 divide-y divide-orange-100/70 dark:divide-[#D4AF37]/15">
            {filteredLedger.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-zinc-400 py-6 text-center">
                No ledger transactions recorded yet.
              </p>
            ) : (
              filteredLedger.map((l) => {
                const cityName = typeof l.cityId === 'object' && l.cityId ? l.cityId.name : '';
                return (
                  <div
                    key={l._id}
                    className="py-3 flex items-center justify-between gap-3 text-xs hover:bg-[#FFF5EC]/50 dark:hover:bg-[#D4AF37]/5 px-2 rounded-xl transition-colors"
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={`mt-0.5 flex h-8 w-8 items-center justify-center rounded-xl shrink-0 ${
                          l.direction === 'credit'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
                            : 'bg-orange-100 text-[#FF5A00] dark:bg-[#D4AF37]/15 dark:text-[#F5C451]'
                        }`}
                      >
                        {l.direction === 'credit' ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </span>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-[#FFF2E5] dark:bg-[#D4AF37]/15 px-2 py-0.5 text-[10px] font-bold uppercase text-navy dark:text-[#F5C451]">
                            {l.entityType}
                          </span>
                          <span className="font-bold text-navy dark:text-amber-50">
                            {l.entryType.replace(/_/g, ' ')}
                          </span>
                          {cityName && (
                            <span className="text-[10px] font-semibold text-slate-400 dark:text-zinc-500">
                              • {cityName}
                            </span>
                          )}
                          {l.orderId?.orderNumber && (
                            <span className="font-mono text-[10px] font-bold text-[#FF5A00] dark:text-[#F5C451]">
                              #{l.orderId.orderNumber}
                            </span>
                          )}
                        </div>
                        <p className="text-slate-500 dark:text-zinc-400 mt-0.5">{l.note}</p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`font-black tabular-nums ${
                          l.direction === 'credit'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-[#FF5A00] dark:text-[#F5C451]'
                        }`}
                      >
                        {l.direction === 'credit' ? '+' : '-'}
                        {formatINR(l.amountPaise, currency)}
                      </div>
                      <div className="text-[10px] text-slate-400 dark:text-zinc-500">
                        {new Date(l.createdAt).toLocaleString()}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* PLATFORM SETTINGS SECTION */}
      {section === 'settings' && (
        <div className="grid gap-6 lg:grid-cols-12 animate-ty-enter">
          <div className="ty-card lg:col-span-8 rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-orange-100 dark:border-[#D4AF37]/15 pb-3">
              <div>
                <h3 className="font-extrabold text-navy dark:text-[#F5C451]">
                  Global Platform Settings (MongoDB)
                </h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Platform identity, doorstep UPI details &amp; customer support contacts
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveDrawer('settings')}
                className="ty-btn-accent inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit Settings</span>
              </button>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2 text-xs">
              {[
                { label: 'Brand Name', value: settingsForm.brandName || 'TownYaar' },
                { label: 'Tagline', value: settingsForm.tagline || 'Not configured' },
                { label: 'Doorstep UPI ID', value: settingsForm.upiId || 'Not configured' },
                {
                  label: 'UPI Merchant Name',
                  value: settingsForm.upiMerchantName || 'Not configured',
                },
                { label: 'Support Phone', value: settingsForm.supportPhone || 'Not configured' },
                { label: 'Support Email', value: settingsForm.supportEmail || 'Not configured' },
              ].map((item) => (
                <div key={item.label} className="ty-surface-soft rounded-xl p-3.5">
                  <div className="text-[10px] font-bold uppercase text-slate-400 dark:text-zinc-500">
                    {item.label}
                  </div>
                  <div className="font-bold text-navy dark:text-amber-50 mt-1 truncate">
                    {item.value}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="ty-card lg:col-span-4 rounded-2xl p-6 space-y-4 h-fit">
            <h4 className="font-extrabold text-navy dark:text-[#F5C451] text-sm">
              Brand Identity &amp; Integrations
            </h4>
            <div className="ty-surface-soft rounded-xl p-4 flex flex-col items-center gap-2 text-center">
              <BrandLogo size="lg" />
              <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                Active website brand mark
              </span>
            </div>

            <div className="space-y-2 text-xs">
              <div className="ty-surface-soft rounded-xl p-3 flex items-center justify-between">
                <span className="font-semibold text-slate-600 dark:text-zinc-300">Cloudinary</span>
                <strong
                  className={
                    integrations?.cloudinaryConfigured
                      ? 'text-forest dark:text-emerald-400'
                      : 'text-amber-700 dark:text-[#F5C451]'
                  }
                >
                  {integrations?.cloudinaryConfigured ? 'Connected' : 'Not Configured'}
                </strong>
              </div>
              <div className="ty-surface-soft rounded-xl p-3 flex items-center justify-between">
                <span className="font-semibold text-slate-600 dark:text-zinc-300">Razorpay</span>
                <strong
                  className={
                    integrations?.razorpayConfigured
                      ? 'text-forest dark:text-emerald-400'
                      : 'text-amber-700 dark:text-[#F5C451]'
                  }
                >
                  {integrations?.razorpayConfigured ? 'Connected' : 'Not Configured'}
                </strong>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== 6KM GRID & LIVE ACTIVITY ==================== */}
      {section === 'grid' && (
        <LiveGridDashboard
          isSuperAdmin
          managers={users.filter((u) => u.role === 'city_manager')}
        />
      )}

      {/* ==================== ANIMATED RIGHT-SIDEBAR DRAWERS ==================== */}

      {/* CITY LAUNCH / EDIT DRAWER */}
      <RightDrawer
        open={activeDrawer === 'city'}
        onClose={() => setActiveDrawer(null)}
        title={cityForm.id ? `Edit City — ${cityForm.name}` : 'Launch New City'}
        subtitle="Configure service center coordinates, commission %, delivery fees & rider COD limits"
        widthClass="max-w-lg"
      >
        <form onSubmit={handleSaveCity} className="space-y-4">
          {/* Auto-Detect & Pincode / Place Lookup */}
          <div className="rounded-2xl bg-orange-50/70 dark:bg-zinc-900/70 border border-orange-200/80 dark:border-zinc-800 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-navy dark:text-white">
                Location Auto-Fill
              </span>
              <button
                type="button"
                disabled={cityLocating}
                onClick={handleAutoDetectCity}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF5A00] dark:bg-[#F5C451] px-3 py-1.5 text-[11px] font-black text-white dark:text-zinc-950 hover:brightness-105 disabled:opacity-60 transition cursor-pointer"
              >
                <Navigation className="w-3 h-3" />
                {cityLocating ? 'Detecting...' : 'Auto-Detect Location'}
              </button>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Search city, area, or 6-digit pincode..."
                value={citySearchQuery}
                onChange={(e) => setCitySearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleLocateCityQuery();
                  }
                }}
                className="ty-input flex-1 rounded-xl px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                disabled={cityLocating || !citySearchQuery.trim()}
                onClick={() => handleLocateCityQuery()}
                className="rounded-xl border border-orange-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-1.5 text-xs font-extrabold text-navy dark:text-white hover:border-[#FF5A00] dark:hover:border-[#F5C451] disabled:opacity-50 transition cursor-pointer"
              >
                Locate
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                City Name
              </label>
              <input
                required
                placeholder="e.g. Haldwani"
                value={cityForm.name}
                onChange={(e) => setCityForm({ ...cityForm, name: e.target.value })}
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                State
              </label>
              <input
                required
                placeholder="e.g. Uttarakhand"
                value={cityForm.state}
                onChange={(e) => setCityForm({ ...cityForm, state: e.target.value })}
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Pincode
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="e.g. 263139"
                value={cityForm.pincode}
                onChange={(e) => handleCityPincodeChange(e.target.value)}
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
              Exact City / Service Center Location
            </label>
            <input
              placeholder="e.g. Tikonia Chauraha, Haldwani, Nainital, Uttarakhand"
              value={cityForm.address}
              onChange={(e) => setCityForm({ ...cityForm, address: e.target.value })}
              className="ty-input w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>

          <div className="rounded-xl overflow-hidden border border-orange-200/70 dark:border-[#D4AF37]/25">
            <LeafletMapPicker
              lat={cityForm.lat}
              lng={cityForm.lng}
              onChange={handleCityMapPinChange}
              height="170px"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Delivery Fee (₹)
              </label>
              <input
                type="number"
                min={0}
                placeholder="e.g. 25"
                value={cityForm.deliveryRupees}
                onChange={(e) => setCityForm({ ...cityForm, deliveryRupees: e.target.value })}
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Free Delivery Above (₹)
              </label>
              <input
                type="number"
                min={0}
                placeholder="e.g. 299"
                value={cityForm.freeAboveRupees}
                onChange={(e) => setCityForm({ ...cityForm, freeAboveRupees: e.target.value })}
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Default Commission (%)
              </label>
              <input
                type="number"
                min={0}
                max={50}
                placeholder="e.g. 10"
                value={cityForm.commissionPercent}
                onChange={(e) => setCityForm({ ...cityForm, commissionPercent: e.target.value })}
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Rider Pay (₹)
              </label>
              <input
                type="number"
                min={0}
                placeholder="e.g. 25"
                value={cityForm.riderPayoutRupees}
                onChange={(e) => setCityForm({ ...cityForm, riderPayoutRupees: e.target.value })}
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Rider COD Limit (₹)
              </label>
              <input
                type="number"
                min={0}
                placeholder="e.g. 2000"
                value={cityForm.cashLimitRupees}
                onChange={(e) => setCityForm({ ...cityForm, cashLimitRupees: e.target.value })}
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
          </div>

          {cityForm.id && (
            <label className="ty-surface-soft flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-bold text-navy dark:text-amber-50 cursor-pointer">
              <span>City Active Status</span>
              <input
                type="checkbox"
                checked={cityForm.isActive}
                onChange={(e) => setCityForm({ ...cityForm, isActive: e.target.checked })}
                className="h-4 w-4 accent-[#FF5A00] dark:accent-[#D4AF37]"
              />
            </label>
          )}

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setActiveDrawer(null)}
              className="flex-1 rounded-xl border border-orange-200 dark:border-[#D4AF37]/30 py-2.5 text-xs font-bold text-slate-600 dark:text-zinc-300 hover:bg-orange-50 dark:hover:bg-[#19191F] transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyAction}
              className="ty-btn-accent flex-1 rounded-xl py-2.5 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {busyAction ? 'Saving...' : cityForm.id ? 'Save City Changes' : '+ Launch City'}
            </button>
          </div>
        </form>
      </RightDrawer>

      {/* CATEGORY CREATE / EDIT DRAWER */}
      <RightDrawer
        open={activeDrawer === 'category'}
        onClose={() => setActiveDrawer(null)}
        title={categoryForm.id ? `Edit Category — ${categoryForm.name}` : 'Create Store Category'}
        subtitle="Organize stores and Master Catalog products"
        widthClass="max-w-md"
      >
        <form onSubmit={handleSaveCategory} className="space-y-4">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
              Category Name
            </label>
            <input
              required
              placeholder="e.g. Grocery & Kirana"
              value={categoryForm.name}
              onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })}
              className="ty-input w-full rounded-xl px-3 py-2.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
              Emoji Icon
            </label>
            <input
              placeholder="e.g. 🛒"
              value={categoryForm.icon}
              onChange={(e) => setCategoryForm({ ...categoryForm, icon: e.target.value })}
              className="ty-input w-full rounded-xl px-3 py-2.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
              Description
            </label>
            <input
              placeholder="Short category description..."
              value={categoryForm.description}
              onChange={(e) => setCategoryForm({ ...categoryForm, description: e.target.value })}
              className="ty-input w-full rounded-xl px-3 py-2.5 text-xs"
            />
          </div>
          {categoryForm.id && (
            <label className="ty-surface-soft flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-bold text-navy dark:text-amber-50 cursor-pointer">
              <span>Visible on Storefront</span>
              <input
                type="checkbox"
                checked={categoryForm.isActive}
                onChange={(e) => setCategoryForm({ ...categoryForm, isActive: e.target.checked })}
                className="h-4 w-4 accent-[#FF5A00] dark:accent-[#D4AF37]"
              />
            </label>
          )}
          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setActiveDrawer(null)}
              className="flex-1 rounded-xl border border-orange-200 dark:border-[#D4AF37]/30 py-2.5 text-xs font-bold text-slate-600 dark:text-zinc-300 hover:bg-orange-50 dark:hover:bg-[#19191F] transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyAction}
              className="ty-btn-accent flex-1 rounded-xl py-2.5 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {busyAction ? 'Saving...' : categoryForm.id ? 'Save Category' : 'Create Category'}
            </button>
          </div>
        </form>
      </RightDrawer>

      {/* MASTER SKU CREATE / EDIT DRAWER */}
      <RightDrawer
        open={activeDrawer === 'master'}
        onClose={() => setActiveDrawer(null)}
        title={masterForm.id ? `Edit Master SKU — ${masterForm.name}` : 'Add Global Master Catalog SKU'}
        subtitle="Create or update a reusable catalog SKU for Store Owners"
        widthClass="max-w-lg"
      >
        <form onSubmit={handleSaveMaster} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Product Name
              </label>
              <input
                required
                placeholder="Product Name (e.g. Amul Taaza Milk)"
                value={masterForm.name}
                onChange={(e) => setMasterForm({ ...masterForm, name: e.target.value })}
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Brand
              </label>
              <input
                placeholder="Brand (e.g. Amul)"
                value={masterForm.brand}
                onChange={(e) => setMasterForm({ ...masterForm, brand: e.target.value })}
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                EAN Barcode
              </label>
              <input
                placeholder="EAN Barcode (optional, e.g. 8901262010016)"
                value={masterForm.barcode}
                onChange={(e) => setMasterForm({ ...masterForm, barcode: e.target.value })}
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Category
              </label>
              <select
                value={masterForm.categoryId}
                onChange={(e) => setMasterForm({ ...masterForm, categoryId: e.target.value })}
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              >
                {categories.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.icon} {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Default Unit
              </label>
              <input
                required
                placeholder="Default Unit (e.g. 500 ml)"
                value={masterForm.defaultUnit}
                onChange={(e) => setMasterForm({ ...masterForm, defaultUnit: e.target.value })}
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Default MRP (₹)
              </label>
              <input
                required
                type="number"
                min={0}
                step="0.01"
                placeholder="Default MRP ₹ (e.g. 28)"
                value={masterForm.mrpRupees}
                onChange={(e) => setMasterForm({ ...masterForm, mrpRupees: e.target.value })}
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Primary Cover Image URL (or /assets/catalog/...)
              </label>
              <input
                placeholder="/assets/catalog/milk-studio.jpg or https://..."
                value={masterForm.imageUrl}
                onChange={(e) => setMasterForm({ ...masterForm, imageUrl: e.target.value })}
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Additional Gallery Images (Amazon-style, one URL per line)
              </label>
              <textarea
                rows={3}
                placeholder="/assets/catalog/milk-glass-closeup.jpg&#10;/assets/catalog/milk-specs.jpg"
                value={masterForm.imagesText}
                onChange={(e) => setMasterForm({ ...masterForm, imagesText: e.target.value })}
                className="ty-input w-full rounded-xl px-3 py-2 text-xs font-mono"
              />
              {(() => {
                const previewList = Array.from(
                  new Set(
                    [masterForm.imageUrl.trim(), ...masterForm.imagesText.split(/[\n,|]+/)]
                      .map((s) => s.trim())
                      .filter(Boolean)
                  )
                );
                if (previewList.length === 0) return null;
                return (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {previewList.map((imgUrl, idx) => (
                      <div
                        key={`master-preview-${idx}`}
                        className="relative group h-14 w-14 rounded-xl bg-white dark:bg-[#111116] border border-orange-200/80 dark:border-[#D4AF37]/35 overflow-hidden p-1"
                      >
                        <img
                          src={imgUrl}
                          alt={`Gallery preview ${idx + 1}`}
                          onClick={() => {
                            const others = previewList.filter((_, i) => i !== idx);
                            setMasterForm({
                              ...masterForm,
                              imageUrl: imgUrl,
                              imagesText: others.join('\n'),
                            });
                          }}
                          title={idx === 0 ? 'Cover Image' : 'Click to make Cover Image'}
                          className="h-full w-full object-contain rounded-lg cursor-pointer"
                        />
                        <span className="absolute left-0.5 top-0.5 rounded bg-black/65 px-1 text-[8px] font-bold text-white">
                          {idx === 0 ? 'Cover' : idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const remaining = previewList.filter((_, i) => i !== idx);
                            setMasterForm({
                              ...masterForm,
                              imageUrl: remaining[0] || '',
                              imagesText: remaining.slice(1).join('\n'),
                            });
                          }}
                          title="Remove image"
                          className="absolute right-0.5 top-0.5 h-4 w-4 rounded-full bg-rose-600 text-white text-[9px] font-bold leading-none flex items-center justify-center opacity-85 hover:opacity-100 cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Description
              </label>
              <input
                placeholder="Short Product Description (optional)"
                value={masterForm.description}
                onChange={(e) => setMasterForm({ ...masterForm, description: e.target.value })}
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            {integrations?.cloudinaryConfigured && (
              <label className="sm:col-span-2 flex items-center gap-2 rounded-xl border border-dashed border-orange-300 dark:border-[#D4AF37]/40 px-3 py-2.5 text-xs text-slate-600 dark:text-zinc-300 cursor-pointer hover:bg-[#FFF5EC] dark:hover:bg-[#19191F] transition">
                <Upload className="w-4 h-4 text-[#FF5A00] dark:text-[#F5C451]" />
                <span>
                  {uploading
                    ? 'Uploading...'
                    : masterForm.imageUrl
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
          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setActiveDrawer(null)}
              className="flex-1 rounded-xl border border-orange-200 dark:border-[#D4AF37]/30 py-2.5 text-xs font-bold text-slate-600 dark:text-zinc-300 hover:bg-orange-50 dark:hover:bg-[#19191F] transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyAction}
              className="ty-btn-accent flex-1 rounded-xl py-2.5 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {busyAction ? 'Saving...' : masterForm.id ? 'Update SKU' : 'Save to Master Catalog'}
            </button>
          </div>
        </form>
      </RightDrawer>

      {/* BULK CSV IMPORT DRAWER */}
      <RightDrawer
        open={activeDrawer === 'csv'}
        onClose={() => setActiveDrawer(null)}
        title="Bulk Master Catalog CSV Import"
        subtitle="Paste CSV rows with headers to batch-create or update Master SKUs"
        widthClass="max-w-lg"
      >
        <form onSubmit={handleBulkMasterCsv} className="space-y-4">
          <div className="ty-surface-soft rounded-xl p-3 text-[11px] text-slate-600 dark:text-zinc-300 flex items-center justify-between gap-2">
            <span>Headers: barcode,name,brand,category,variant,mrp_rupees,image_urls</span>
            <button
              type="button"
              onClick={() =>
                setBulkCsv(
                  'barcode,name,brand,category,variant,mrp_rupees,image_urls\n8901058851298,Maggi 2-Minute Noodles,Nestle,Snacks & Beverages,70 g,14,/assets/catalog/noodles-studio.jpg|/assets/catalog/noodles-bowl-closeup.jpg|/assets/catalog/noodles-specs.jpg'
                )
              }
              className="font-bold text-[#FF5A00] dark:text-[#F5C451] hover:underline shrink-0 cursor-pointer"
            >
              Insert Sample
            </button>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
              CSV Data
            </label>
            <textarea
              required
              rows={8}
              value={bulkCsv}
              onChange={(e) => setBulkCsv(e.target.value)}
              placeholder="Paste CSV lines: barcode,name,brand,category,variant,mrp_rupees"
              className="ty-input w-full rounded-xl p-3 text-xs font-mono"
            />
          </div>
          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setActiveDrawer(null)}
              className="flex-1 rounded-xl border border-orange-200 dark:border-[#D4AF37]/30 py-2.5 text-xs font-bold text-slate-600 dark:text-zinc-300 hover:bg-orange-50 dark:hover:bg-[#19191F] transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyAction}
              className="ty-btn-accent flex-1 rounded-xl py-2.5 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {busyAction ? 'Importing...' : 'Import CSV'}
            </button>
          </div>
        </form>
      </RightDrawer>

      {/* EDIT STORE DRAWER */}
      <RightDrawer
        open={activeDrawer === 'store'}
        onClose={() => setActiveDrawer(null)}
        title={`Edit Store — ${storeEditForm.name}`}
        subtitle="Adjust platform commission %, delivery radius, prep time & visibility flags"
        widthClass="max-w-md"
      >
        <form onSubmit={handleSaveStore} className="space-y-4">
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Commission (%)
              </label>
              <input
                type="number"
                min={0}
                max={50}
                placeholder="e.g. 10"
                value={storeEditForm.commissionPercent}
                onChange={(e) =>
                  setStoreEditForm({ ...storeEditForm, commissionPercent: e.target.value })
                }
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Radius (km)
              </label>
              <input
                type="number"
                min={1}
                max={30}
                placeholder="e.g. 6"
                value={storeEditForm.deliveryRadiusKm}
                onChange={(e) =>
                  setStoreEditForm({ ...storeEditForm, deliveryRadiusKm: e.target.value })
                }
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Prep (min)
              </label>
              <input
                type="number"
                min={5}
                max={120}
                placeholder="e.g. 15"
                value={storeEditForm.avgPrepMinutes}
                onChange={(e) =>
                  setStoreEditForm({ ...storeEditForm, avgPrepMinutes: e.target.value })
                }
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="space-y-2">
            {[
              { key: 'isApproved', label: 'Approved for Storefront' },
              { key: 'isFeatured', label: 'Featured Store Badge' },
              { key: 'isOpen', label: 'Store Currently Open' },
            ].map((toggle) => (
              <label
                key={toggle.key}
                className="ty-surface-soft flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-bold text-navy dark:text-amber-50 cursor-pointer"
              >
                <span>{toggle.label}</span>
                <input
                  type="checkbox"
                  checked={storeEditForm[toggle.key as 'isApproved' | 'isFeatured' | 'isOpen']}
                  onChange={(e) =>
                    setStoreEditForm({ ...storeEditForm, [toggle.key]: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#FF5A00] dark:accent-[#D4AF37]"
                />
              </label>
            ))}
          </div>

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setActiveDrawer(null)}
              className="flex-1 rounded-xl border border-orange-200 dark:border-[#D4AF37]/30 py-2.5 text-xs font-bold text-slate-600 dark:text-zinc-300 hover:bg-orange-50 dark:hover:bg-[#19191F] transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyAction}
              className="ty-btn-accent flex-1 rounded-xl py-2.5 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {busyAction ? 'Saving...' : 'Save Store Changes'}
            </button>
          </div>
        </form>
      </RightDrawer>

      {/* STORE PAYOUT SETTLEMENT DRAWER */}
      <RightDrawer
        open={activeDrawer === 'storePayout'}
        onClose={() => setActiveDrawer(null)}
        title={`Settle Store Payout — ${storePayoutForm.storeName}`}
        subtitle={`Available payable balance: ${formatINR(Math.round(storePayoutForm.maxRupees * 100), currency)}`}
        widthClass="max-w-md"
      >
        <form onSubmit={handleConfirmStorePayout} className="space-y-4">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
              Settlement Amount (₹)
            </label>
            <input
              required
              type="number"
              min={1}
              max={storePayoutForm.maxRupees}
              step="0.01"
              placeholder={`Up to ₹${storePayoutForm.maxRupees}`}
              value={storePayoutForm.amountRupees}
              onChange={(e) =>
                setStorePayoutForm({ ...storePayoutForm, amountRupees: e.target.value })
              }
              className="ty-input w-full rounded-xl px-3 py-2.5 text-xs font-bold"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
              Settlement Reference / UTR Note
            </label>
            <input
              placeholder="e.g. NEFT UTR 4321987654 or UPI settlement"
              value={storePayoutForm.note}
              onChange={(e) => setStorePayoutForm({ ...storePayoutForm, note: e.target.value })}
              className="ty-input w-full rounded-xl px-3 py-2.5 text-xs"
            />
          </div>
          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setActiveDrawer(null)}
              className="flex-1 rounded-xl border border-orange-200 dark:border-[#D4AF37]/30 py-2.5 text-xs font-bold text-slate-600 dark:text-zinc-300 hover:bg-orange-50 dark:hover:bg-[#19191F] transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyAction}
              className="flex-1 rounded-xl bg-[#0C831F] dark:bg-emerald-600 py-2.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
            >
              {busyAction ? 'Processing...' : 'Confirm Payout'}
            </button>
          </div>
        </form>
      </RightDrawer>

      {/* RIDER COD DEPOSIT / EARNINGS PAYOUT DRAWER */}
      <RightDrawer
        open={activeDrawer === 'riderSettlement'}
        onClose={() => setActiveDrawer(null)}
        title={
          riderSettleForm.action === 'deposit'
            ? `Record COD Cash Deposit — ${riderSettleForm.riderName}`
            : `Pay Trip Earnings — ${riderSettleForm.riderName}`
        }
        subtitle={`Current balance: ${formatINR(Math.round(riderSettleForm.maxRupees * 100), currency)}`}
        widthClass="max-w-md"
      >
        <form onSubmit={handleConfirmRiderSettlement} className="space-y-4">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
              Amount (₹)
            </label>
            <input
              required
              type="number"
              min={1}
              max={riderSettleForm.maxRupees}
              step="0.01"
              placeholder={`Up to ₹${riderSettleForm.maxRupees}`}
              value={riderSettleForm.amountRupees}
              onChange={(e) =>
                setRiderSettleForm({ ...riderSettleForm, amountRupees: e.target.value })
              }
              className="ty-input w-full rounded-xl px-3 py-2.5 text-xs font-bold"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
              Ledger Note
            </label>
            <input
              placeholder="e.g. Cash deposited at office / UPI ref"
              value={riderSettleForm.note}
              onChange={(e) => setRiderSettleForm({ ...riderSettleForm, note: e.target.value })}
              className="ty-input w-full rounded-xl px-3 py-2.5 text-xs"
            />
          </div>
          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setActiveDrawer(null)}
              className="flex-1 rounded-xl border border-orange-200 dark:border-[#D4AF37]/30 py-2.5 text-xs font-bold text-slate-600 dark:text-zinc-300 hover:bg-orange-50 dark:hover:bg-[#19191F] transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyAction}
              className="ty-btn-accent flex-1 rounded-xl py-2.5 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {busyAction
                ? 'Saving...'
                : riderSettleForm.action === 'deposit'
                  ? 'Record Cash Deposit'
                  : 'Confirm Payout'}
            </button>
          </div>
        </form>
      </RightDrawer>

      {/* CREATE STAFF DRAWER */}
      <RightDrawer
        open={activeDrawer === 'staff'}
        onClose={() => setActiveDrawer(null)}
        title="Create Admin or Store Owner"
        subtitle="Provision a new City Admin or Store Owner account in MongoDB"
        widthClass="max-w-md"
      >
        <form onSubmit={handleCreateStaff} className="space-y-4">
          {staffFormError && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-700/40 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
              {staffFormError}
            </div>
          )}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
              Mobile Number
            </label>
            <input
              required
              maxLength={10}
              placeholder="10-digit Mobile (e.g. 9876543210)"
              value={newUser.phone}
              onChange={(e) =>
                setNewUser({ ...newUser, phone: e.target.value.replace(/\D/g, '') })
              }
              className="ty-input w-full rounded-xl px-3 py-2.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
              Full Name
            </label>
            <input
              required
              placeholder="Full Name (e.g. Rohan Verma)"
              value={newUser.name}
              onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
              className="ty-input w-full rounded-xl px-3 py-2.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
              Role
            </label>
            <select
              value={newUser.role}
              onChange={(e) =>
                setNewUser({
                  ...newUser,
                  role: e.target.value as 'city_manager' | 'store_owner',
                })
              }
              className="ty-input w-full rounded-xl px-3 py-2.5 text-xs font-semibold"
            >
              <option value="city_manager">Admin (City Manager)</option>
              <option value="store_owner">Store Owner</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
              Assigned City
            </label>
            <select
              value={newUser.cityId}
              onChange={(e) => setNewUser({ ...newUser, cityId: e.target.value })}
              className="ty-input w-full rounded-xl px-3 py-2.5 text-xs"
            >
              <option value="">Select City...</option>
              {cities.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setActiveDrawer(null)}
              className="flex-1 rounded-xl border border-orange-200 dark:border-[#D4AF37]/30 py-2.5 text-xs font-bold text-slate-600 dark:text-zinc-300 hover:bg-orange-50 dark:hover:bg-[#19191F] transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyAction}
              className="ty-btn-accent flex-1 rounded-xl py-2.5 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {busyAction ? 'Creating...' : '+ Create Account'}
            </button>
          </div>
        </form>
      </RightDrawer>

      {/* EDIT USER DRAWER */}
      <RightDrawer
        open={activeDrawer === 'editUser'}
        onClose={() => setActiveDrawer(null)}
        title={`Edit User — ${editUserForm.name}`}
        subtitle={`+91 ${editUserForm.phone}`}
        widthClass="max-w-md"
      >
        <form onSubmit={handleSaveEditUser} className="space-y-4">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
              Full Name
            </label>
            <input
              required
              placeholder="Enter full name"
              value={editUserForm.name}
              onChange={(e) => setEditUserForm({ ...editUserForm, name: e.target.value })}
              className="ty-input w-full rounded-xl px-3 py-2.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
              Role
            </label>
            <select
              value={editUserForm.role}
              onChange={(e) => setEditUserForm({ ...editUserForm, role: e.target.value as UserRole })}
              className="ty-input w-full rounded-xl px-3 py-2.5 text-xs font-semibold"
            >
              <option value="customer">customer</option>
              <option value="store_owner">store_owner</option>
              <option value="delivery_partner">delivery_partner</option>
              <option value="city_manager">city_manager (Admin)</option>
              <option value="super_admin">super_admin</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
              Assigned City
            </label>
            <select
              value={editUserForm.cityId}
              onChange={(e) => setEditUserForm({ ...editUserForm, cityId: e.target.value })}
              className="ty-input w-full rounded-xl px-3 py-2.5 text-xs"
            >
              <option value="">Global (No City Restriction)</option>
              {cities.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <label className="ty-surface-soft flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-bold text-navy dark:text-amber-50 cursor-pointer">
            <span>Account Active</span>
            <input
              type="checkbox"
              checked={editUserForm.isActive}
              onChange={(e) => setEditUserForm({ ...editUserForm, isActive: e.target.checked })}
              className="h-4 w-4 accent-[#FF5A00] dark:accent-[#D4AF37]"
            />
          </label>
          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setActiveDrawer(null)}
              className="flex-1 rounded-xl border border-orange-200 dark:border-[#D4AF37]/30 py-2.5 text-xs font-bold text-slate-600 dark:text-zinc-300 hover:bg-orange-50 dark:hover:bg-[#19191F] transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyAction}
              className="ty-btn-accent flex-1 rounded-xl py-2.5 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {busyAction ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </RightDrawer>

      {/* PLATFORM SETTINGS DRAWER */}
      <RightDrawer
        open={activeDrawer === 'settings'}
        onClose={() => setActiveDrawer(null)}
        title="Edit Platform Settings"
        subtitle="Update global brand configuration, UPI merchant ID, and support details"
        widthClass="max-w-lg"
      >
        <form onSubmit={handleSaveSettings} className="space-y-4">
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Brand Name
              </label>
              <input
                placeholder="e.g. TownYaar"
                value={settingsForm.brandName}
                onChange={(e) => setSettingsForm({ ...settingsForm, brandName: e.target.value })}
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Tagline
              </label>
              <input
                placeholder="e.g. Everything your town need"
                value={settingsForm.tagline}
                onChange={(e) => setSettingsForm({ ...settingsForm, tagline: e.target.value })}
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Doorstep UPI ID
              </label>
              <input
                placeholder="e.g. townyaar@hdfcbank"
                value={settingsForm.upiId}
                onChange={(e) => setSettingsForm({ ...settingsForm, upiId: e.target.value })}
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-zinc-300 mb-1">
                UPI Merchant Name
              </label>
              <input
                placeholder="e.g. TownYaar Commerce Pvt Ltd"
                value={settingsForm.upiMerchantName}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, upiMerchantName: e.target.value })
                }
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Support Phone
              </label>
              <input
                placeholder="e.g. +91 98765 43210"
                value={settingsForm.supportPhone}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, supportPhone: e.target.value })
                }
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Support Email
              </label>
              <input
                type="email"
                placeholder="e.g. support@townyaar.com"
                value={settingsForm.supportEmail}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, supportEmail: e.target.value })
                }
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setActiveDrawer(null)}
              className="flex-1 rounded-xl border border-orange-200 dark:border-[#D4AF37]/30 py-2.5 text-xs font-bold text-slate-600 dark:text-zinc-300 hover:bg-orange-50 dark:hover:bg-[#19191F] transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyAction}
              className="ty-btn-accent flex-1 rounded-xl py-2.5 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {busyAction ? 'Saving...' : 'Save Platform Settings'}
            </button>
          </div>
        </form>
      </RightDrawer>
    </DashboardLayout>
  );
}
