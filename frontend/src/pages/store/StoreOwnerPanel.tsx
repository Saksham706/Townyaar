import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Store as StoreIcon,
  Plus,
  Bell,
  Package,
  Wallet,
  Search,
  Check,
  X,
  Upload,
  Link2,
  Building,
  LayoutDashboard,
  IndianRupee,
  ShoppingBag,
  Star,
  TrendingUp,
  Pencil,
  RefreshCw,
  ArrowDownLeft,
  ArrowUpRight,
  Clock,
  MapPin,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { apiFetch, formatINR, uploadImageFile } from '../../api/client';
import { useApp } from '../../context/AppContext';
import {
  Category,
  LedgerEntry,
  MasterProduct,
  Order,
  OrderStatus,
  Store,
  StoreDaySchedule,
  StoreProduct,
} from '../../types';
import { StatusBadge } from '../../components/StatusBadge';
import { LeafletMapPicker } from '../../components/LeafletMapPicker';
import { DashboardLayout, SidebarNavItem } from '../../components/DashboardLayout';
import { OrdersPaymentsChart, TimeSeriesPoint } from '../../components/OverviewCharts';
import { RightDrawer } from '../../components/RightDrawer';
import {
  BranchScheduleFields,
  createDefaultWeeklySchedule,
  formatBranchTimingSummary,
} from '../../components/BranchScheduleFields';

type StoreOverviewPeriod = 'today' | 'weekly' | 'monthly' | 'all';
type StoreDrawerType = null | 'createStore' | 'editStore' | 'addProduct' | 'editProduct' | 'csv';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new Ctx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function playOrderRingtone() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Two-burst melodic order ringtone chime (D5 -> A5 -> D6, repeated)
    const notes = [587.33, 880, 1174.66];
    [0, 0.55].forEach((burstOffset) => {
      notes.forEach((freq, idx) => {
        const start = now + burstOffset + idx * 0.11;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.28, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.26);
      });
    });
  } catch {
    // ignore if browser blocks audio
  }
}

export function StoreOwnerPanel() {
  const { user, cities, platformConfig, integrations, socket, showToast } = useApp();
  const [stores, setStores] = useState<Store[]>([]);
  const [loadingStores, setLoadingStores] = useState(true);
  const [activeStoreId, setActiveStoreId] = useState<string>('');
  const [section, setSection] = useState<
    'overview' | 'orders' | 'inventory' | 'master' | 'branches' | 'ledger'
  >('overview');
  const [activeDrawer, setActiveDrawer] = useState<StoreDrawerType>(null);

  // Filters & Sub-tabs
  const [overviewPeriod, setOverviewPeriod] = useState<StoreOverviewPeriod>('monthly');
  const [orderTab, setOrderTab] = useState<'incoming' | 'active' | 'history'>('incoming');
  const [orderSearch, setOrderSearch] = useState('');
  const [invFilter, setInvFilter] = useState<'all' | 'in_stock' | 'out_of_stock'>('all');
  const [invSearch, setInvSearch] = useState('');
  const [ledgerTab, setLedgerTab] = useState<'all' | 'credits' | 'payouts'>('all');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [payoutMethod, setPayoutMethod] = useState<'upi' | 'bank_transfer'>('upi');
  const [payoutDestination, setPayoutDestination] = useState('');
  const [bankHolderName, setBankHolderName] = useState(user?.name || '');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [bankIfsc, setBankIfsc] = useState('');
  const [bankName, setBankName] = useState('');
  const [payoutAmountRupees, setPayoutAmountRupees] = useState('');
  const [requestingPayout, setRequestingPayout] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ty_store_sound') !== '0';
    } catch {
      return true;
    }
  });

  // Data
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [masterItems, setMasterItems] = useState<MasterProduct[]>([]);
  const [masterSearch, setMasterSearch] = useState('');
  const [linkPriceMap, setLinkPriceMap] = useState<Record<string, string>>({});
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  // Forms
  const [newStore, setNewStore] = useState({
    name: '',
    description: '',
    cityId: '',
    categoryId: '',
    phone: user?.phone || '',
    address: '',
    deliveryRadiusKm: '6',
    avgPrepMinutes: '15',
    openingTime: '09:00',
    closingTime: '21:00',
    weeklySchedule: createDefaultWeeklySchedule('09:00', '21:00') as StoreDaySchedule[],
    fssaiNumber: '',
    imageUrl: '',
    lat: 29.3948,
    lng: 79.1265,
  });

  const [editStoreForm, setEditStoreForm] = useState({
    id: '',
    name: '',
    description: '',
    phone: '',
    address: '',
    deliveryRadiusKm: '6',
    avgPrepMinutes: '15',
    openingTime: '09:00',
    closingTime: '21:00',
    weeklySchedule: createDefaultWeeklySchedule('09:00', '21:00') as StoreDaySchedule[],
    fssaiNumber: '',
    imageUrl: '',
    lat: 29.3948,
    lng: 79.1265,
  });

  const [customProd, setCustomProd] = useState({
    name: '',
    brand: '',
    variantLabel: '',
    mrpRupees: '',
    priceRupees: '',
    stock: '25',
    description: '',
    imageUrl: '',
    imagesText: '',
  });

  const [editProdForm, setEditProdForm] = useState({
    id: '',
    name: '',
    description: '',
    imageUrl: '',
    imagesText: '',
    isAvailable: true,
    variantId: '',
    variantLabel: '',
    mrpRupees: '',
    priceRupees: '',
    stock: '25',
  });

  const [cardImgIdx, setCardImgIdx] = useState<Record<string, number>>({});
  const [csvText, setCsvText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  const currency = platformConfig?.defaultCurrencySymbol || '₹';

  useEffect(() => {
    apiFetch<{ categories: Category[] }>('/categories')
      .then((d) => {
        setCategories(d.categories);
        if (d.categories[0]) {
          setNewStore((s) => ({ ...s, categoryId: s.categoryId || d.categories[0]._id }));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (cities[0] && !newStore.cityId) {
      setNewStore((s) => ({
        ...s,
        cityId: cities[0]._id,
        lat: cities[0].center.lat,
        lng: cities[0].center.lng,
      }));
    }
  }, [cities, newStore.cityId]);

  const loadStores = useCallback(async () => {
    try {
      const d = await apiFetch<{ stores: Store[] }>('/stores/my-stores');
      setStores(d.stores);
      if (d.stores.length > 0 && !d.stores.some((s) => s._id === activeStoreId)) {
        setActiveStoreId(d.stores[0]._id);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load stores');
    } finally {
      setLoadingStores(false);
    }
  }, [activeStoreId, showToast]);

  useEffect(() => {
    loadStores();
  }, [loadStores]);

  const activeStore = stores.find((s) => s._id === activeStoreId) || null;

  const loadStoreData = useCallback(async () => {
    if (!activeStoreId) return;
    try {
      const [oRes, pRes, lRes] = await Promise.all([
        apiFetch<{ orders: Order[] }>(`/orders?storeId=${activeStoreId}`),
        apiFetch<{ products: StoreProduct[] }>(`/products?storeId=${activeStoreId}`),
        apiFetch<{ entries: LedgerEntry[] }>(`/ledger?entityType=store&entityId=${activeStoreId}`),
      ]);
      setOrders(oRes.orders);
      setProducts(pRes.products);
      setLedger(lRes.entries);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load store data');
    }
  }, [activeStoreId, showToast]);

  useEffect(() => {
    loadStoreData();
  }, [loadStoreData]);

  useEffect(() => {
    const unlock = () => {
      getAudioContext();
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  useEffect(() => {
    if (!socket || !activeStoreId) return;
    const joinStoreRooms = () => {
      const storeRooms = Array.from(
        new Set([activeStoreId, ...stores.map((s) => s._id)].filter(Boolean))
      ).map((id) => `store:${id}`);
      if (storeRooms.length > 0) socket.emit('join', storeRooms);
    };
    joinStoreRooms();
    socket.on('connect', joinStoreRooms);
    const onNewOrder = (order: Order) => {
      if (soundEnabled) playOrderRingtone();
      showToast(`New order ${order.orderNumber}!`);
      loadStoreData();
    };
    const onUpdate = () => {
      loadStoreData();
      loadStores();
    };
    socket.on('order:created', onNewOrder);
    socket.on('order:updated', onUpdate);
    socket.on('rider:assigned', onUpdate);
    return () => {
      socket.off('connect', joinStoreRooms);
      socket.off('order:created', onNewOrder);
      socket.off('order:updated', onUpdate);
      socket.off('rider:assigned', onUpdate);
    };
  }, [socket, activeStoreId, stores, soundEnabled, loadStoreData, loadStores, showToast]);

  const loadMasterCatalog = useCallback(
    async (query: string) => {
      try {
        const q = query ? `?search=${encodeURIComponent(query)}` : '';
        const d = await apiFetch<{ items: MasterProduct[] }>(`/master-catalog${q}`);
        setMasterItems(d.items);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to load Master Catalog');
      }
    },
    [showToast]
  );

  useEffect(() => {
    if (section === 'master') {
      const t = setTimeout(() => {
        loadMasterCatalog(masterSearch);
      }, 200);
      return () => clearTimeout(t);
    }
  }, [section, masterSearch, loadMasterCatalog]);

  const handleManualRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([loadStores(), loadStoreData()]);
      if (section === 'master') await loadMasterCatalog(masterSearch);
      showToast('Store dashboard refreshed');
    } finally {
      setRefreshing(false);
    }
  };

  const handleImageUpload = async (file: File, onDone: (url: string) => void) => {
    setUploading(true);
    try {
      const url = await uploadImageFile(file);
      onDone(url);
      showToast('Image uploaded to Cloudinary!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const toggleStoreOpen = async (targetStore: Store = activeStore!) => {
    if (!targetStore) return;
    try {
      const res = await apiFetch<{ store: Store }>(`/stores/${targetStore._id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isOpen: !targetStore.isOpen }),
      });
      setStores((prev) => prev.map((s) => (s._id === targetStore._id ? res.store : s)));
      showToast(`${res.store.name} is now ${res.store.isOpen ? 'OPEN' : 'CLOSED'}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update store status');
    }
  };

  const updateOrderStatus = async (
    orderId: string,
    status: 'ACCEPTED' | 'PREPARING' | 'READY_FOR_PICKUP' | 'REJECTED'
  ) => {
    try {
      await apiFetch(`/orders/${orderId}/shop-status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadStoreData();
      showToast(`Order marked ${status.replace(/_/g, ' ')}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Status update failed');
    }
  };

  const toggleProductStock = async (productId: string) => {
    try {
      const res = await apiFetch<{ product: StoreProduct }>(`/products/${productId}/toggle`, {
        method: 'PATCH',
      });
      setProducts((prev) => prev.map((p) => (p._id === productId ? res.product : p)));
      showToast(`${res.product.name} marked ${res.product.isAvailable ? 'In Stock' : 'Out of Stock'}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to toggle product stock');
    }
  };

  const linkMasterProduct = async (item: MasterProduct) => {
    if (!activeStoreId) return;
    const rawRupees = linkPriceMap[item._id];
    const defaultMrp = item.defaultVariants[0]?.mrpPaise ?? 0;
    const pricePaise = rawRupees ? Math.round(Number(rawRupees) * 100) : defaultMrp;
    try {
      await apiFetch('/products/link-master', {
        method: 'POST',
        body: JSON.stringify({
          storeId: activeStoreId,
          masterProductId: item._id,
          pricePaise,
          stock: 30,
        }),
      });
      showToast(`Added "${item.name}" to ${activeStore?.name}`);
      await loadStoreData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to link product');
    }
  };

  const handleCreateCustomProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStoreId) return;
    setBusyAction(true);
    try {
      const allImgs = Array.from(
        new Set(
          [customProd.imageUrl.trim(), ...customProd.imagesText.split(/[\n,|]+/)]
            .map((s) => s.trim())
            .filter(Boolean)
        )
      );
      await apiFetch('/products', {
        method: 'POST',
        body: JSON.stringify({
          storeId: activeStoreId,
          name: customProd.name.trim(),
          brand: customProd.brand.trim() || 'Local',
          description: customProd.description.trim(),
          imageUrl: allImgs[0] || '',
          images: allImgs,
          variants: [
            {
              label: customProd.variantLabel.trim() || '1 pc',
              mrpPaise: Math.max(0, Math.round(Number(customProd.mrpRupees || 0) * 100)),
              pricePaise: Math.max(0, Math.round(Number(customProd.priceRupees || 0) * 100)),
              stock: Math.max(0, Number(customProd.stock || 0)),
              isAvailable: true,
            },
          ],
        }),
      });
      setCustomProd({
        name: '',
        brand: '',
        variantLabel: '',
        mrpRupees: '',
        priceRupees: '',
        stock: '25',
        description: '',
        imageUrl: '',
        imagesText: '',
      });
      setActiveDrawer(null);
      await loadStoreData();
      showToast('Custom product added');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add product');
    } finally {
      setBusyAction(false);
    }
  };

  const openEditProductDrawer = (p: StoreProduct) => {
    const firstVar = p.variants[0];
    const allImgs = Array.from(
      new Set([p.imageUrl, ...(p.images || [])].map((s) => (s || '').trim()).filter(Boolean))
    );
    setEditProdForm({
      id: p._id,
      name: p.name,
      description: p.description || '',
      imageUrl: allImgs[0] || '',
      imagesText: allImgs.slice(1).join('\n'),
      isAvailable: p.isAvailable,
      variantId: firstVar?._id || '',
      variantLabel: firstVar?.label || '1 pc',
      mrpRupees: firstVar ? String(firstVar.mrpPaise / 100) : '0',
      priceRupees: firstVar ? String(firstVar.pricePaise / 100) : '0',
      stock: firstVar ? String(firstVar.stock) : '25',
    });
    setActiveDrawer('editProduct');
  };

  const handleSaveEditProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    try {
      const existing = products.find((x) => x._id === editProdForm.id);
      const updatedVariants = existing?.variants.length
        ? existing.variants.map((v, idx) =>
            idx === 0
              ? {
                  _id: v._id,
                  label: editProdForm.variantLabel.trim() || v.label,
                  mrpPaise: Math.max(0, Math.round(Number(editProdForm.mrpRupees || 0) * 100)),
                  pricePaise: Math.max(0, Math.round(Number(editProdForm.priceRupees || 0) * 100)),
                  stock: Math.max(0, Number(editProdForm.stock || 0)),
                  isAvailable: editProdForm.isAvailable,
                }
              : v
          )
        : [
            {
              label: editProdForm.variantLabel.trim() || '1 pc',
              mrpPaise: Math.max(0, Math.round(Number(editProdForm.mrpRupees || 0) * 100)),
              pricePaise: Math.max(0, Math.round(Number(editProdForm.priceRupees || 0) * 100)),
              stock: Math.max(0, Number(editProdForm.stock || 0)),
              isAvailable: editProdForm.isAvailable,
            },
          ];

      const allImgs = Array.from(
        new Set(
          [editProdForm.imageUrl.trim(), ...editProdForm.imagesText.split(/[\n,|]+/)]
            .map((s) => s.trim())
            .filter(Boolean)
        )
      );
      await apiFetch(`/products/${editProdForm.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editProdForm.name.trim(),
          description: editProdForm.description.trim(),
          imageUrl: allImgs[0] || '',
          images: allImgs,
          isAvailable: editProdForm.isAvailable,
          variants: updatedVariants,
        }),
      });
      setActiveDrawer(null);
      await loadStoreData();
      showToast(`Updated "${editProdForm.name}"`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update product');
    } finally {
      setBusyAction(false);
    }
  };

  const handleBulkStoreCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStoreId || !csvText.trim()) return;
    setBusyAction(true);
    try {
      const res = await apiFetch<{ imported: number }>('/products/bulk-csv', {
        method: 'POST',
        body: JSON.stringify({ storeId: activeStoreId, csvText }),
      });
      setCsvText('');
      setActiveDrawer(null);
      await loadStoreData();
      showToast(`Imported ${res.imported} products into store!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'CSV import failed');
    } finally {
      setBusyAction(false);
    }
  };

  const openCreateStoreDrawer = () => {
    const defaultCity = cities[0];
    setNewStore({
      name: '',
      description: '',
      cityId: defaultCity?._id || '',
      categoryId: categories[0]?._id || '',
      phone: user?.phone || '',
      address: '',
      deliveryRadiusKm: '6',
      avgPrepMinutes: '15',
      openingTime: '09:00',
      closingTime: '21:00',
      weeklySchedule: createDefaultWeeklySchedule('09:00', '21:00'),
      fssaiNumber: '',
      imageUrl: '',
      lat: defaultCity?.center.lat ?? 29.3948,
      lng: defaultCity?.center.lng ?? 79.1265,
    });
    setActiveDrawer('createStore');
  };

  const handleCreateStore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStore.cityId || !newStore.categoryId) {
      return showToast('Cities and Categories must be created by Super Admin first.');
    }
    setBusyAction(true);
    try {
      const res = await apiFetch<{ store: Store }>('/stores', {
        method: 'POST',
        body: JSON.stringify({
          name: newStore.name.trim(),
          description: newStore.description.trim(),
          cityId: newStore.cityId,
          categoryId: newStore.categoryId,
          phone: newStore.phone.trim(),
          address: newStore.address.trim(),
          deliveryRadiusKm: Math.min(30, Math.max(1, Number(newStore.deliveryRadiusKm || 6))),
          avgPrepMinutes: Math.min(120, Math.max(5, Number(newStore.avgPrepMinutes || 15))),
          openingTime: newStore.openingTime || '09:00',
          closingTime: newStore.closingTime || '21:00',
          weeklySchedule: newStore.weeklySchedule,
          fssaiNumber: newStore.fssaiNumber.trim(),
          imageUrl: newStore.imageUrl.trim(),
          lat: newStore.lat,
          lng: newStore.lng,
        }),
      });
      setStores((prev) => [res.store, ...prev]);
      setActiveStoreId(res.store._id);
      setActiveDrawer(null);
      setSection('overview');
      showToast('Store created! Pending Admin approval before going live.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create store');
    } finally {
      setBusyAction(false);
    }
  };

  const openEditStoreDrawer = (s: Store) => {
    const [lng, lat] = s.location?.coordinates || [79.1265, 29.3948];
    const openT = s.openingTime || '09:00';
    const closeT = s.closingTime || '21:00';
    setEditStoreForm({
      id: s._id,
      name: s.name,
      description: s.description || '',
      phone: s.phone,
      address: s.address,
      deliveryRadiusKm: String(s.deliveryRadiusKm ?? 6),
      avgPrepMinutes: String(s.avgPrepMinutes ?? 15),
      openingTime: openT,
      closingTime: closeT,
      weeklySchedule:
        s.weeklySchedule && s.weeklySchedule.length === 7
          ? s.weeklySchedule
          : createDefaultWeeklySchedule(openT, closeT),
      fssaiNumber: s.fssaiNumber || '',
      imageUrl: s.imageUrl || '',
      lat,
      lng,
    });
    setActiveDrawer('editStore');
  };

  const handleSaveEditStore = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    try {
      const res = await apiFetch<{ store: Store }>(`/stores/${editStoreForm.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editStoreForm.name.trim(),
          description: editStoreForm.description.trim(),
          phone: editStoreForm.phone.trim(),
          address: editStoreForm.address.trim(),
          deliveryRadiusKm: Math.min(30, Math.max(1, Number(editStoreForm.deliveryRadiusKm || 6))),
          avgPrepMinutes: Math.min(120, Math.max(5, Number(editStoreForm.avgPrepMinutes || 15))),
          openingTime: editStoreForm.openingTime || '09:00',
          closingTime: editStoreForm.closingTime || '21:00',
          weeklySchedule: editStoreForm.weeklySchedule,
          fssaiNumber: editStoreForm.fssaiNumber.trim(),
          imageUrl: editStoreForm.imageUrl.trim(),
          lat: editStoreForm.lat,
          lng: editStoreForm.lng,
        }),
      });
      setStores((prev) => prev.map((s) => (s._id === res.store._id ? res.store : s)));
      setActiveDrawer(null);
      showToast(`Updated "${res.store.name}"`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update store');
    } finally {
      setBusyAction(false);
    }
  };

  // --- DERIVED METRICS & OVERVIEW TELEMETRY ---
  const linkedMasterIds = new Set(products.map((p) => p.masterProductId).filter(Boolean));
  const incomingOrders = orders.filter((o) => o.status === 'PENDING_SHOP_ACCEPTANCE');
  const activeOrders = orders.filter((o) =>
    ['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY'].includes(o.status)
  );
  const historyOrders = orders.filter((o) =>
    ['DELIVERED', 'REJECTED', 'CANCELLED'].includes(o.status)
  );

  const shownOrders = (
    orderTab === 'incoming' ? incomingOrders : orderTab === 'active' ? activeOrders : historyOrders
  ).filter((o) => {
    const q = orderSearch.trim().toLowerCase();
    if (!q) return true;
    const custName = o.customerId && typeof o.customerId === 'object' ? o.customerId.name : '';
    return o.orderNumber.toLowerCase().includes(q) || custName.toLowerCase().includes(q);
  });

  useEffect(() => {
    if (!soundEnabled || incomingOrders.length === 0) return;
    const timer = setInterval(() => {
      playOrderRingtone();
    }, 10000);
    return () => clearInterval(timer);
  }, [soundEnabled, incomingOrders.length]);

  const filteredProducts = products.filter((p) => {
    const matchesStock =
      invFilter === 'in_stock' ? p.isAvailable : invFilter === 'out_of_stock' ? !p.isAvailable : true;
    const q = invSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.brand.toLowerCase().includes(q) ||
      (p.barcode || '').toLowerCase().includes(q);
    return matchesStock && matchesSearch;
  });

  const filteredLedger = ledger.filter((l) => {
    const matchesTab =
      ledgerTab === 'credits'
        ? l.direction === 'credit'
        : ledgerTab === 'payouts'
          ? l.direction === 'debit'
          : true;
    const q = ledgerSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      l.note.toLowerCase().includes(q) ||
      l.entryType.toLowerCase().includes(q) ||
      (l.orderId?.orderNumber || '').toLowerCase().includes(q);
    return matchesTab && matchesSearch;
  });

  const overviewAnalytics = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    let cutoff = new Date(0);
    if (overviewPeriod === 'today') cutoff = startOfToday;
    else if (overviewPeriod === 'weekly') cutoff = new Date(startOfToday.getTime() - 6 * 86400000);
    else if (overviewPeriod === 'monthly') cutoff = new Date(startOfToday.getTime() - 29 * 86400000);

    const scoped = orders.filter((o) => new Date(o.createdAt) >= cutoff);
    const delivered = scoped.filter((o) => o.status === 'DELIVERED');
    const netEarnedPaise = delivered.reduce((s, o) => s + o.pricing.storeNetPaise, 0);
    const grossSalesPaise = delivered.reduce((s, o) => s + o.pricing.itemsTotalPaise, 0);
    const codOrders = delivered.filter((o) => o.paymentMethod === 'cod');
    const upiOrders = delivered.filter((o) => o.paymentMethod === 'upi_on_delivery');
    const onlineOrders = scoped.filter(
      (o) => o.paymentMethod === 'online' && !['REJECTED', 'CANCELLED'].includes(o.status)
    );

    const statusCounts: Record<OrderStatus, number> = {
      PENDING_PAYMENT: 0,
      PENDING_SHOP_ACCEPTANCE: 0,
      ACCEPTED: 0,
      PREPARING: 0,
      READY_FOR_PICKUP: 0,
      OUT_FOR_DELIVERY: 0,
      DELIVERED: 0,
      REJECTED: 0,
      CANCELLED: 0,
    };
    scoped.forEach((o) => {
      if (statusCounts[o.status] !== undefined) statusCounts[o.status] += 1;
    });

    // Build chart timeSeries
    const bucketCount = overviewPeriod === 'today' ? 8 : overviewPeriod === 'weekly' ? 7 : 14;
    const stepMs =
      overviewPeriod === 'today'
        ? 3 * 3600 * 1000
        : overviewPeriod === 'weekly'
          ? 24 * 3600 * 1000
          : 2 * 24 * 3600 * 1000;
    const seriesStart =
      overviewPeriod === 'today'
        ? startOfToday
        : new Date(startOfToday.getTime() - (bucketCount - 1) * stepMs);

    const timeSeries: TimeSeriesPoint[] = Array.from({ length: bucketCount }, (_, idx) => {
      const from = new Date(seriesStart.getTime() + idx * stepMs);
      const to = new Date(from.getTime() + stepMs - 1);
      const bOrders = scoped.filter((o) => {
        const t = new Date(o.createdAt).getTime();
        return t >= from.getTime() && t <= to.getTime();
      });
      const bValid = bOrders.filter((o) => !['REJECTED', 'CANCELLED'].includes(o.status));
      const bDelivered = bOrders.filter((o) => o.status === 'DELIVERED');
      const bPaid = bOrders.filter((o) => o.status === 'DELIVERED' || o.paymentStatus === 'paid');
      const paymentPaise = bPaid.reduce((s, o) => s + o.pricing.itemsTotalPaise, 0);
      const codPaise = bDelivered
        .filter((o) => o.paymentMethod === 'cod')
        .reduce((s, o) => s + o.pricing.itemsTotalPaise, 0);
      const revenuePaise = bDelivered.reduce((s, o) => s + o.pricing.storeNetPaise, 0);

      return {
        label:
          overviewPeriod === 'today'
            ? `${String(from.getHours()).padStart(2, '0')}:00`
            : from.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
        orders: bValid.length,
        delivered: bDelivered.length,
        paymentPaise,
        revenuePaise,
        codPaise,
        onlineOrUpiPaise: Math.max(0, paymentPaise - codPaise),
      };
    });

    return {
      scoped,
      delivered,
      netEarnedPaise,
      grossSalesPaise,
      codCount: codOrders.length,
      upiCount: upiOrders.length,
      onlineCount: onlineOrders.length,
      statusCounts,
      timeSeries,
    };
  }, [orders, overviewPeriod]);

  const navItems: SidebarNavItem[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    {
      id: 'orders',
      label: 'Live Orders',
      icon: Bell,
      badge: incomingOrders.length || orders.length,
    },
    { id: 'inventory', label: 'Store Inventory', icon: Package, badge: products.length },
    { id: 'master', label: 'Master Catalog Linker', icon: Link2 },
    { id: 'branches', label: 'My Store Branches', icon: Building, badge: stores.length },
    { id: 'ledger', label: 'Sales & Payout Ledger', icon: Wallet, badge: ledger.length },
  ];

  return (
    <DashboardLayout
      title={activeStore ? activeStore.name : 'Store Owner Panel'}
      navItems={navItems}
      activeId={section}
      onSelect={(id) => {
        setSection(id as typeof section);
        setActiveDrawer(null);
      }}
      sidebarExtra={
        stores.length > 0 ? (
          <div className="space-y-2">
            <label className="block text-[10px] font-bold uppercase text-slate-500 dark:text-zinc-400">
              Active Branch ({stores.length})
            </label>
            <select
              value={activeStoreId}
              onChange={(e) => setActiveStoreId(e.target.value)}
              className="ty-input w-full rounded-xl px-2.5 py-2 text-xs font-bold cursor-pointer"
            >
              {stores.map((s) => {
                const cityName = s.cityId && typeof s.cityId === 'object' ? s.cityId.name : '';
                return (
                  <option key={s._id} value={s._id}>
                    {s.name}{cityName ? ` (${cityName})` : ''}
                  </option>
                );
              })}
            </select>
            {activeStore && (
              <button
                type="button"
                onClick={() => toggleStoreOpen(activeStore)}
                className={`w-full rounded-xl py-1.5 text-[11px] font-extrabold border transition cursor-pointer ${
                  activeStore.isOpen
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-700/40'
                    : 'bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-700/40'
                }`}
              >
                {activeStore.isOpen ? '● STORE OPEN' : '○ STORE CLOSED'}
              </button>
            )}
          </div>
        ) : (
          <div className="ty-card rounded-xl p-3 space-y-2 text-xs">
            <div className="text-[10px] font-bold uppercase text-slate-500 dark:text-zinc-400">
              No Store Branch Yet
            </div>
            <button
              type="button"
              onClick={openCreateStoreDrawer}
              className="ty-btn-accent w-full rounded-lg py-1.5 text-[11px] font-bold cursor-pointer"
            >
              + Create Store
            </button>
          </div>
        )
      }
      headerActions={
        <div className="flex flex-wrap items-center gap-2">
          {activeStore && (
            <div className="hidden sm:flex items-center gap-1.5 rounded-lg border border-emerald-200 dark:border-emerald-700/40 bg-emerald-50/90 dark:bg-emerald-950/50 px-2.5 py-1 text-[11px]">
              <span className="font-bold text-emerald-700 dark:text-emerald-300 uppercase">
                Payable:
              </span>
              <span className="font-black text-emerald-900 dark:text-emerald-200 tabular-nums">
                {formatINR(activeStore.payableBalancePaise, currency)}
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              const next = !soundEnabled;
              setSoundEnabled(next);
              try {
                localStorage.setItem('ty_store_sound', next ? '1' : '0');
              } catch {
                // ignore
              }
              if (next) {
                playOrderRingtone();
                showToast('Order ringtone enabled');
              } else {
                showToast('Order ringtone muted');
              }
            }}
            title={soundEnabled ? 'Order ringtone ON (click to mute)' : 'Order ringtone muted (click to enable)'}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer active:scale-95 ${
              soundEnabled
                ? 'border-orange-200 dark:border-[#D4AF37]/30 bg-orange-50 dark:bg-[#141418] text-[#FF5A00] dark:text-[#F5C451]'
                : 'border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#141418] text-slate-400 dark:text-zinc-500'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
            <span className="hidden md:inline">{soundEnabled ? 'Ringtone On' : 'Muted'}</span>
          </button>
          <button
            type="button"
            onClick={handleManualRefresh}
            title="Refresh store data"
            className="inline-flex items-center gap-1 rounded-lg border border-orange-200 dark:border-[#D4AF37]/30 bg-white dark:bg-[#141418] px-2.5 py-1 text-[11px] font-bold text-navy dark:text-[#F5C451] hover:bg-orange-50 dark:hover:bg-[#1B1B22] transition cursor-pointer active:scale-95"
          >
            <RefreshCw className={`w-3 h-3 ${refreshing ? 'animate-spin' : ''}`} />
            <span className="hidden md:inline">Refresh</span>
          </button>
        </div>
      }
    >
      {/* LOADING SKELETON */}
      {loadingStores && (
        <div className="space-y-5">
          <div className="ty-card rounded-2xl p-5 h-20 ty-skeleton" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="ty-card rounded-2xl p-5 h-32 ty-skeleton" />
            ))}
          </div>
        </div>
      )}

      {/* ONBOARDING EMPTY STATE WHEN OWNER HAS NO STORE BRANCHES */}
      {!loadingStores && !activeStore && section !== 'branches' && (
        <div className="ty-card rounded-3xl p-8 sm:p-10 text-center max-w-2xl mx-auto space-y-5 animate-ty-enter">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FFF2E5] dark:bg-[#D4AF37]/15 border border-orange-200 dark:border-[#D4AF37]/35 text-[#FF5A00] dark:text-[#F5C451]">
            <StoreIcon className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h2 className="font-display text-xl sm:text-2xl font-black text-navy dark:text-[#F5C451]">
              Launch Your First Store Branch
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 max-w-md mx-auto">
              Create your store branch to unlock live order alerts, 1-click Master Catalog product
              linking, inventory stock control, and automated payout settlements.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-3 text-left text-xs pt-2">
            {[
              { step: '01', title: 'Register Branch', desc: 'Pin your shop location & city' },
              { step: '02', title: 'Add Catalog SKUs', desc: 'Link Master SKUs or upload CSV' },
              { step: '03', title: 'Accept Orders', desc: 'Verify pickup OTP & track payouts' },
            ].map((s) => (
              <div key={s.step} className="ty-surface-soft rounded-2xl p-3.5 space-y-1">
                <div className="text-[10px] font-black text-[#FF5A00] dark:text-[#F5C451]">
                  STEP {s.step}
                </div>
                <div className="font-extrabold text-navy dark:text-amber-50">{s.title}</div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">{s.desc}</div>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={openCreateStoreDrawer}
            className="ty-btn-accent inline-flex items-center gap-2 rounded-xl px-6 py-3 text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create First Store Branch</span>
          </button>
        </div>
      )}

      {/* ==================== OVERVIEW TAB ==================== */}
      {!loadingStores && activeStore && section === 'overview' && (
        <div className="space-y-6">
          {/* Top Scope & Time Period Filter Bar */}
          <div className="ty-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 animate-ty-enter">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-xl bg-[#FFF2E5] dark:bg-[#D4AF37]/15 border border-orange-200 dark:border-[#D4AF37]/35 px-3 py-1.5 text-xs font-extrabold text-navy dark:text-[#F5C451]">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#FF5A00] dark:bg-[#F5C451] opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-[#FF5A00] dark:bg-[#F5C451]" />
                </span>
                <span>{activeStore.name}</span>
                <span className="text-slate-400 dark:text-zinc-500">•</span>
                <span
                  className={
                    activeStore.isApproved
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-300'
                  }
                >
                  {activeStore.isApproved ? 'Approved' : 'Pending Approval'}
                </span>
              </span>
              <span className="text-xs font-semibold text-slate-500 dark:text-zinc-400 hidden md:inline">
                Commission {activeStore.commissionPercent}% • Prep ~{activeStore.avgPrepMinutes} min
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['today', 'Today'],
                  ['weekly', 'Weekly'],
                  ['monthly', 'Monthly'],
                  ['all', 'All Time'],
                ] as Array<[StoreOverviewPeriod, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setOverviewPeriod(key)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                    overviewPeriod === key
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
                <span>Net Store Earnings</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-[#0C831F] dark:text-emerald-400">
                  <IndianRupee className="w-4 h-4" />
                </span>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-[#0C831F] dark:text-emerald-400 mt-2 tabular-nums">
                {formatINR(overviewAnalytics.netEarnedPaise, currency)}
              </div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 mt-1.5">
                Gross Item Sales:{' '}
                <strong className="text-navy dark:text-amber-50">
                  {formatINR(overviewAnalytics.grossSalesPaise, currency)}
                </strong>
              </div>
            </div>

            <div className="ty-card ty-card-interactive rounded-2xl p-5 relative overflow-hidden animate-ty-enter animate-ty-delay-2">
              <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#FF5A00] to-amber-400 dark:from-[#F5C451] dark:to-[#D4AF37]" />
              <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-zinc-400">
                <span>Payable Balance</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-100 dark:bg-[#D4AF37]/15 text-[#FF5A00] dark:text-[#F5C451]">
                  <TrendingUp className="w-4 h-4" />
                </span>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-[#FF5A00] dark:text-[#F5C451] mt-2 tabular-nums">
                {formatINR(activeStore.payableBalancePaise, currency)}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1.5">
                Lifetime Sales:{' '}
                <strong className="text-navy dark:text-amber-50">
                  {formatINR(activeStore.totalSalesPaise || 0, currency)}
                </strong>
              </div>
            </div>

            <div className="ty-card ty-card-interactive rounded-2xl p-5 relative overflow-hidden animate-ty-enter animate-ty-delay-3">
              <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-navy to-sky-500 dark:from-[#D4AF37] dark:to-amber-500" />
              <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-zinc-400">
                <span>Store Orders</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-100 dark:bg-[#D4AF37]/15 text-navy dark:text-[#F5C451]">
                  <ShoppingBag className="w-4 h-4" />
                </span>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-navy dark:text-amber-50 mt-2 tabular-nums">
                {overviewAnalytics.scoped.length}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1.5">
                <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                  {overviewAnalytics.delivered.length} Delivered
                </span>{' '}
                • {incomingOrders.length} Incoming • {activeOrders.length} Active
              </div>
            </div>

            <div className="ty-card ty-card-interactive rounded-2xl p-5 relative overflow-hidden animate-ty-enter animate-ty-delay-4">
              <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-500 to-[#FF5A00] dark:from-[#F5C451] dark:to-yellow-200" />
              <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-zinc-400">
                <span>Catalog &amp; Rating</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-100 dark:bg-[#D4AF37]/15 text-[#FF5A00] dark:text-[#F5C451]">
                  <Star className="w-4 h-4" />
                </span>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-navy dark:text-[#F5C451] mt-2 tabular-nums">
                {products.filter((p) => p.isAvailable).length} / {products.length}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1.5">
                In Stock SKUs •{' '}
                <strong className="text-amber-600 dark:text-[#F5C451]">
                  ★ {activeStore.ratingAvg} ({activeStore.ratingCount})
                </strong>
              </div>
            </div>
          </div>

          {/* Interactive Chart */}
          <OrdersPaymentsChart data={overviewAnalytics.timeSeries} currency={currency} />

          {/* Order Pipeline & Quick Store Actions */}
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="ty-card rounded-2xl p-5 space-y-4 animate-ty-enter">
              <div className="flex items-center justify-between">
                <h3 className="font-extrabold text-navy dark:text-[#F5C451] text-sm sm:text-base">
                  Order Fulfillment Breakdown
                </h3>
                <span className="rounded-full bg-[#FFF2E5] dark:bg-[#D4AF37]/15 px-2.5 py-0.5 text-[10px] font-bold text-navy dark:text-[#F5C451]">
                  {overviewAnalytics.scoped.length} Orders
                </span>
              </div>
              <div className="space-y-3 text-xs">
                {[
                  {
                    label: 'Incoming (Needs Acceptance)',
                    count: overviewAnalytics.statusCounts.PENDING_SHOP_ACCEPTANCE,
                    color: 'bg-amber-500 dark:bg-[#F5C451]',
                  },
                  {
                    label: 'Accepted / Preparing / Ready',
                    count:
                      overviewAnalytics.statusCounts.ACCEPTED +
                      overviewAnalytics.statusCounts.PREPARING +
                      overviewAnalytics.statusCounts.READY_FOR_PICKUP,
                    color: 'bg-indigo-500 dark:bg-amber-400',
                  },
                  {
                    label: 'Out for Delivery',
                    count: overviewAnalytics.statusCounts.OUT_FOR_DELIVERY,
                    color: 'bg-[#FF5A00] dark:bg-[#D4AF37]',
                  },
                  {
                    label: 'Delivered',
                    count: overviewAnalytics.statusCounts.DELIVERED,
                    color: 'bg-[#0C831F] dark:bg-emerald-400',
                  },
                  {
                    label: 'Cancelled / Rejected',
                    count:
                      overviewAnalytics.statusCounts.CANCELLED +
                      overviewAnalytics.statusCounts.REJECTED,
                    color: 'bg-rose-500',
                  },
                ].map((st) => {
                  const pct =
                    overviewAnalytics.scoped.length > 0
                      ? Math.round((st.count / overviewAnalytics.scoped.length) * 100)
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

            <div className="ty-card rounded-2xl p-5 space-y-4 animate-ty-enter">
              <div className="flex items-center justify-between">
                <h3 className="font-extrabold text-navy dark:text-[#F5C451] text-sm sm:text-base">
                  Branch Snapshot &amp; Quick Actions
                </h3>
                <Sparkles className="w-4 h-4 text-[#FF5A00] dark:text-[#F5C451]" />
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <div className="ty-surface-soft rounded-xl p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-400 dark:text-zinc-500">
                    COD Orders
                  </div>
                  <div className="font-black text-navy dark:text-amber-50 mt-0.5 tabular-nums">
                    {overviewAnalytics.codCount}
                  </div>
                </div>
                <div className="ty-surface-soft rounded-xl p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-400 dark:text-zinc-500">
                    Doorstep UPI
                  </div>
                  <div className="font-black text-[#0C831F] dark:text-emerald-400 mt-0.5 tabular-nums">
                    {overviewAnalytics.upiCount}
                  </div>
                </div>
                <div className="ty-surface-soft rounded-xl p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-400 dark:text-zinc-500">
                    Online Paid
                  </div>
                  <div className="font-black text-[#FF5A00] dark:text-[#F5C451] mt-0.5 tabular-nums">
                    {overviewAnalytics.onlineCount}
                  </div>
                </div>
              </div>

              <div className="ty-surface-soft rounded-xl p-3.5 space-y-1.5 text-xs">
                <div className="flex items-center gap-2 text-slate-600 dark:text-zinc-300">
                  <MapPin className="w-3.5 h-3.5 text-[#FF5A00] dark:text-[#F5C451] shrink-0" />
                  <span className="truncate">{activeStore.address}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-500 dark:text-zinc-400">
                  <Clock className="w-3.5 h-3.5 text-[#FF5A00] dark:text-[#F5C451] shrink-0" />
                  <span>
                    {formatBranchTimingSummary(activeStore)} • Radius {activeStore.deliveryRadiusKm}{' '}
                    km
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setActiveDrawer('addProduct')}
                  className="ty-btn-accent rounded-xl py-2.5 text-xs font-bold cursor-pointer"
                >
                  + Add Custom Product
                </button>
                <button
                  type="button"
                  onClick={() => setSection('master')}
                  className="rounded-xl bg-navy dark:bg-[#19191F] dark:border dark:border-[#D4AF37]/40 py-2.5 text-xs font-bold text-white dark:text-[#F5C451] hover:opacity-95 transition cursor-pointer"
                >
                  Link Master Catalog
                </button>
              </div>
            </div>
          </div>

          {/* Recent Orders Table */}
          <div className="ty-card rounded-2xl p-5 space-y-4 animate-ty-enter">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-extrabold text-navy dark:text-[#F5C451] text-sm sm:text-base">
                  Recent Store Orders ({Math.min(8, orders.length)})
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Live order activity for {activeStore.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSection('orders')}
                className="rounded-xl border border-orange-200 dark:border-[#D4AF37]/30 bg-white dark:bg-[#141418] px-3.5 py-1.5 text-xs font-bold text-navy dark:text-[#F5C451] hover:bg-orange-50 dark:hover:bg-[#1B1B22] transition cursor-pointer"
              >
                Open Live Orders Board
              </button>
            </div>

            {orders.length === 0 ? (
              <div className="ty-surface-soft rounded-xl py-8 text-center text-xs text-slate-500 dark:text-zinc-400">
                No orders received at {activeStore.name} yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-orange-200/70 dark:border-[#D4AF37]/20 text-slate-500 dark:text-zinc-400">
                      <th className="py-2.5 pr-3 font-bold">Order #</th>
                      <th className="py-2.5 pr-3 font-bold">Customer</th>
                      <th className="py-2.5 pr-3 font-bold">Items</th>
                      <th className="py-2.5 pr-3 font-bold">Payment</th>
                      <th className="py-2.5 pr-3 font-bold">Status</th>
                      <th className="py-2.5 text-right font-bold">Store Net</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-orange-100/70 dark:divide-[#D4AF37]/10">
                    {orders.slice(0, 8).map((o) => {
                      const cust = typeof o.customerId === 'object' ? o.customerId : null;
                      return (
                        <tr
                          key={o._id}
                          className="hover:bg-[#FFF5EC]/70 dark:hover:bg-[#D4AF37]/5 transition-colors"
                        >
                          <td className="py-3 pr-3 font-extrabold text-navy dark:text-[#F5C451]">
                            {o.orderNumber}
                          </td>
                          <td className="py-3 pr-3 text-slate-600 dark:text-zinc-300">
                            {cust?.name || 'Customer'}
                          </td>
                          <td className="py-3 pr-3 text-slate-600 dark:text-zinc-300">
                            {o.items.length} items
                          </td>
                          <td className="py-3 pr-3 uppercase text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
                            {o.paymentMethod.replace(/_/g, ' ')}
                          </td>
                          <td className="py-3 pr-3">
                            <StatusBadge status={o.status} />
                          </td>
                          <td className="py-3 text-right font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                            {formatINR(o.pricing.storeNetPaise, currency)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== LIVE ORDERS TAB ==================== */}
      {!loadingStores && activeStore && section === 'orders' && (
        <div className="space-y-4 animate-ty-enter">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-orange-200/70 dark:border-[#D4AF37]/20 pb-3">
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'incoming', label: `Incoming (${incomingOrders.length})` },
                { id: 'active', label: `Preparing & Ready (${activeOrders.length})` },
                { id: 'history', label: `History (${historyOrders.length})` },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setOrderTab(t.id as typeof orderTab)}
                  className={`rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                    orderTab === t.id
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
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Search order # or customer..."
                className="ty-input w-full rounded-xl pl-9 pr-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {shownOrders.length === 0 ? (
              <div className="ty-card md:col-span-2 rounded-2xl p-8 text-center text-sm text-slate-500 dark:text-zinc-400">
                No orders in this tab.
              </div>
            ) : (
              shownOrders.map((order) => {
                const cust = typeof order.customerId === 'object' ? order.customerId : null;
                const rider =
                  order.deliveryPartnerId && typeof order.deliveryPartnerId === 'object'
                    ? order.deliveryPartnerId
                    : null;
                return (
                  <div
                    key={order._id}
                    className="ty-card ty-card-interactive rounded-2xl p-5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-extrabold text-navy dark:text-[#F5C451]">
                            {order.orderNumber}
                          </span>
                          <StatusBadge status={order.status} />
                        </div>
                        <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
                          Customer: {cust?.name} (+91 {cust?.phone})
                        </p>
                      </div>
                      <div className="text-right tabular-nums">
                        <div className="font-extrabold text-navy dark:text-amber-50">
                          {formatINR(order.pricing.itemsTotalPaise, currency)}
                        </div>
                        <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                          Net {formatINR(order.pricing.storeNetPaise, currency)}
                        </div>
                      </div>
                    </div>

                    <div className="ty-surface-soft rounded-xl p-3 space-y-1 text-xs">
                      {order.items.map((i, idx) => (
                        <div key={idx} className="flex justify-between text-slate-700 dark:text-zinc-200">
                          <span>
                            {i.quantity}x {i.name} ({i.variantLabel})
                          </span>
                          <span className="font-semibold tabular-nums">
                            {formatINR(i.lineTotalPaise, currency)}
                          </span>
                        </div>
                      ))}
                      {order.customNote && (
                        <p className="text-[#FF5A00] dark:text-[#F5C451] font-semibold pt-1">
                          Note: {order.customNote}
                        </p>
                      )}
                    </div>

                    {['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP'].includes(order.status) && (
                      <div className="flex items-center justify-between rounded-xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-700/40 px-3 py-2">
                        <div className="text-xs">
                          <span className="font-bold text-purple-900 dark:text-purple-200">
                            Rider Pickup OTP:
                          </span>{' '}
                          <span className="text-slate-600 dark:text-zinc-300">
                            {rider ? `${rider.name} assigned` : 'Waiting for rider'}
                          </span>
                        </div>
                        <span className="font-black text-lg tracking-widest text-purple-900 dark:text-purple-200">
                          {order.pickupOtp}
                        </span>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2 pt-1">
                      {order.status === 'PENDING_SHOP_ACCEPTANCE' && (
                        <>
                          <button
                            onClick={() => updateOrderStatus(order._id, 'ACCEPTED')}
                            className="flex-1 flex items-center justify-center gap-1 rounded-xl bg-[#0C831F] dark:bg-emerald-600 py-2 text-xs font-bold text-white cursor-pointer"
                          >
                            <Check className="w-4 h-4" /> Accept
                          </button>
                          <button
                            onClick={() => updateOrderStatus(order._id, 'REJECTED')}
                            className="flex items-center justify-center gap-1 rounded-xl border border-rose-200 dark:border-rose-700/40 px-4 py-2 text-xs font-bold text-rose-600 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          >
                            <X className="w-4 h-4" /> Reject
                          </button>
                        </>
                      )}
                      {order.status === 'ACCEPTED' && (
                        <button
                          onClick={() => updateOrderStatus(order._id, 'PREPARING')}
                          className="flex-1 rounded-xl bg-navy dark:bg-[#1E1E26] dark:border dark:border-[#D4AF37]/40 py-2 text-xs font-bold text-white dark:text-[#F5C451] cursor-pointer"
                        >
                          Start Packing
                        </button>
                      )}
                      {['ACCEPTED', 'PREPARING'].includes(order.status) && (
                        <button
                          onClick={() => updateOrderStatus(order._id, 'READY_FOR_PICKUP')}
                          className="ty-btn-accent flex-1 rounded-xl py-2 text-xs font-bold cursor-pointer"
                        >
                          Ready for Pickup
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ==================== STORE INVENTORY TAB ==================== */}
      {!loadingStores && activeStore && section === 'inventory' && (
        <div className="space-y-4 animate-ty-enter">
          <div className="ty-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {[
                { id: 'all', label: `All (${products.length})` },
                {
                  id: 'in_stock',
                  label: `In Stock (${products.filter((p) => p.isAvailable).length})`,
                },
                {
                  id: 'out_of_stock',
                  label: `Out (${products.filter((p) => !p.isAvailable).length})`,
                },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setInvFilter(t.id as typeof invFilter)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                    invFilter === t.id
                      ? 'ty-btn-accent'
                      : 'ty-surface-soft text-slate-600 dark:text-zinc-300'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-56">
                <Search className="w-4 h-4 text-[#FF5A00] dark:text-[#D4AF37] absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={invSearch}
                  onChange={(e) => setInvSearch(e.target.value)}
                  placeholder="Search store inventory..."
                  className="ty-input w-full rounded-xl pl-9 pr-3 py-2 text-xs"
                />
              </div>
              <button
                type="button"
                onClick={() => setActiveDrawer('csv')}
                className="rounded-xl border border-orange-200 dark:border-[#D4AF37]/35 bg-white dark:bg-[#141418] px-3.5 py-2 text-xs font-bold text-navy dark:text-[#F5C451] hover:bg-orange-50 dark:hover:bg-[#1B1B22] transition cursor-pointer"
              >
                Bulk CSV
              </button>
              <button
                type="button"
                onClick={() => setActiveDrawer('addProduct')}
                className="ty-btn-accent inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Custom Product</span>
              </button>
            </div>
          </div>

          {filteredProducts.length === 0 ? (
            <div className="ty-card rounded-2xl p-8 text-center text-xs text-slate-500 dark:text-zinc-400">
              No products found in {activeStore.name}. Add a custom product or link from Master
              Catalog!
            </div>
          ) : (
            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredProducts.map((p) => {
                const gallery = Array.from(
                  new Set([...(p.images || []), p.imageUrl].map((s) => (s || '').trim()).filter(Boolean))
                );
                const idx = Math.min(cardImgIdx[p._id] ?? 0, Math.max(0, gallery.length - 1));
                const activeSrc = gallery[idx] || '';
                return (
                <div
                  key={p._id}
                  className="ty-card ty-card-interactive rounded-2xl p-4 flex items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {gallery.length > 0 && (
                      <div className="shrink-0 space-y-1">
                        <div className="relative h-14 w-14 rounded-xl bg-white dark:bg-[#111116] border border-orange-200/70 dark:border-[#D4AF37]/30 overflow-hidden p-1">
                          <img
                            src={activeSrc}
                            alt={p.name}
                            className="h-full w-full object-contain rounded-lg"
                          />
                          {gallery.length > 1 && (
                            <span className="absolute bottom-0.5 right-0.5 rounded bg-black/70 px-1 text-[8px] font-bold text-white">
                              {idx + 1}/{gallery.length}
                            </span>
                          )}
                        </div>
                        {gallery.length > 1 && (
                          <div className="flex items-center gap-1 flex-wrap max-w-14">
                            {gallery.map((imgUrl, i) => (
                              <button
                                key={`${p._id}-pthumb-${i}`}
                                type="button"
                                onClick={() => setCardImgIdx((m) => ({ ...m, [p._id]: i }))}
                                className={`h-3.5 w-3.5 rounded border overflow-hidden cursor-pointer ${
                                  i === idx
                                    ? 'border-[#FF5A00] dark:border-[#F5C451]'
                                    : 'border-orange-200/60 dark:border-zinc-700 opacity-70 hover:opacity-100'
                                }`}
                              >
                                <img src={imgUrl} alt="" className="h-full w-full object-cover" />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase text-slate-400 dark:text-zinc-500">
                        {p.brand} {p.masterProductId ? '• Master Linked' : '• Store Custom'}
                      </div>
                      <div className="font-bold text-sm text-navy dark:text-[#F5C451] truncate">
                        {p.name}
                      </div>
                      <div className="text-xs text-slate-600 dark:text-zinc-300 mt-0.5 tabular-nums">
                        {p.variants
                          .map((v) => `${v.label}: ${formatINR(v.pricePaise, currency)} (${v.stock})`)
                          .join(' | ')}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      title="Edit product"
                      onClick={() => openEditProductDrawer(p)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-orange-50 dark:hover:bg-[#19191F] hover:text-[#FF5A00] dark:hover:text-[#F5C451] transition cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => toggleProductStock(p._id)}
                      className={`rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer ${
                        p.isAvailable
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                      }`}
                    >
                      {p.isAvailable ? 'In Stock' : 'Out'}
                    </button>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== MASTER CATALOG LINKER TAB ==================== */}
      {!loadingStores && activeStore && section === 'master' && (
        <div className="space-y-4 animate-ty-enter">
          <div className="ty-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-extrabold text-navy dark:text-[#F5C451] text-sm">
                Global Master Catalog — 1-Click Add to {activeStore.name}
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Link verified Master Catalog SKUs to your store with custom selling prices
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-[#FF5A00] dark:text-[#D4AF37] absolute left-3 top-2.5" />
              <input
                type="text"
                value={masterSearch}
                onChange={(e) => setMasterSearch(e.target.value)}
                placeholder="Search name, brand, or barcode..."
                className="ty-input w-full rounded-xl pl-9 pr-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {masterItems.map((item) => {
              const alreadyLinked = linkedMasterIds.has(item._id);
              const defaultRupees = ((item.defaultVariants[0]?.mrpPaise ?? 0) / 100).toString();
              const gallery = Array.from(
                new Set(
                  [...(item.images || []), item.imageUrl]
                    .map((s) => (s || '').trim())
                    .filter(Boolean)
                )
              );
              const idx = Math.min(
                cardImgIdx[`master-${item._id}`] ?? 0,
                Math.max(0, gallery.length - 1)
              );
              const activeSrc = gallery[idx] || '';
              return (
                <div
                  key={item._id}
                  className="ty-card ty-card-interactive rounded-2xl p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex gap-3">
                    {gallery.length > 0 && (
                      <div className="shrink-0 space-y-1.5">
                        <div className="relative h-16 w-16 rounded-xl bg-white dark:bg-[#111116] border border-orange-200/70 dark:border-[#D4AF37]/30 overflow-hidden p-1">
                          <img
                            src={activeSrc}
                            alt={item.name}
                            className="h-full w-full object-contain rounded-lg"
                          />
                          {gallery.length > 1 && (
                            <span className="absolute bottom-0.5 right-0.5 rounded bg-black/70 px-1 text-[8px] font-bold text-white">
                              {idx + 1}/{gallery.length}
                            </span>
                          )}
                        </div>
                        {gallery.length > 1 && (
                          <div className="flex items-center gap-1 flex-wrap max-w-16">
                            {gallery.map((imgUrl, i) => (
                              <button
                                key={`m-${item._id}-${i}`}
                                type="button"
                                onClick={() =>
                                  setCardImgIdx((m) => ({ ...m, [`master-${item._id}`]: i }))
                                }
                                className={`h-4 w-4 rounded border overflow-hidden cursor-pointer ${
                                  i === idx
                                    ? 'border-[#FF5A00] dark:border-[#F5C451]'
                                    : 'border-orange-200/60 dark:border-zinc-700 opacity-70 hover:opacity-100'
                                }`}
                              >
                                <img src={imgUrl} alt="" className="h-full w-full object-cover" />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center justify-between text-[11px] text-slate-400 dark:text-zinc-500 gap-2">
                        <span className="font-bold uppercase">{item.brand}</span>
                        {item.barcode && <span className="font-mono">#{item.barcode}</span>}
                      </div>
                      <h4 className="font-bold text-navy dark:text-[#F5C451] text-sm mt-0.5 truncate">
                        {item.name}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1 tabular-nums">
                        {item.defaultVariants
                          .map((v) => `${v.label} (${formatINR(v.mrpPaise, currency)})`)
                          .join(', ')}
                      </p>
                    </div>
                  </div>

                  {alreadyLinked ? (
                    <span className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-700/40 py-2 text-center text-xs font-bold text-emerald-700 dark:text-emerald-300">
                      ✓ Already in Store Catalog
                    </span>
                  ) : (
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        placeholder={`Price ₹ (${defaultRupees})`}
                        value={linkPriceMap[item._id] ?? ''}
                        onChange={(e) =>
                          setLinkPriceMap((m) => ({ ...m, [item._id]: e.target.value }))
                        }
                        className="ty-input w-28 rounded-xl px-2.5 py-1.5 text-xs"
                      />
                      <button
                        onClick={() => linkMasterProduct(item)}
                        className="ty-btn-accent flex-1 rounded-xl py-1.5 text-xs font-bold cursor-pointer"
                      >
                        + Link to Store
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== MY STORE BRANCHES TAB ==================== */}
      {!loadingStores && section === 'branches' && (
        <div className="space-y-5 animate-ty-enter">
          <div className="ty-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-extrabold text-navy dark:text-[#F5C451] text-sm">
                My Store Branches ({stores.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Switch active branch, toggle store open/closed hours, or update branch details
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateStoreDrawer}
              className="ty-btn-accent inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Store Branch</span>
            </button>
          </div>

          {stores.length === 0 ? (
            <div className="ty-card rounded-2xl p-8 text-center text-xs text-slate-500 dark:text-zinc-400">
              No store branches yet. Click <strong>Add Store Branch</strong> to launch your shop!
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {stores.map((s) => {
                const cityName = s.cityId && typeof s.cityId === 'object' ? s.cityId.name : '';
                const isSelected = s._id === activeStoreId;
                return (
                  <div
                    key={s._id}
                    className={`ty-card ty-card-interactive rounded-2xl p-5 space-y-3 ${
                      isSelected
                        ? 'ring-2 ring-[#FF5A00]/60 dark:ring-[#F5C451]/60'
                        : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="font-extrabold text-navy dark:text-[#F5C451] text-sm truncate">
                            {s.name}
                          </h4>
                          <span className="rounded-md bg-[#FFF2E5] dark:bg-[#D4AF37]/15 px-2 py-0.5 text-[10px] font-bold text-[#FF5A00] dark:text-[#F5C451]">
                            {cityName}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                          {s.address}
                        </p>
                        <p className="text-[11px] font-semibold text-[#FF5A00] dark:text-[#F5C451] mt-1 flex items-center gap-1">
                          <Clock className="w-3 h-3 shrink-0" />
                          <span className="truncate">{formatBranchTimingSummary(s)}</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            s.isApproved
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-[#D4AF37]/20 dark:text-[#F5C451]'
                          }`}
                        >
                          {s.isApproved ? 'Approved' : 'Pending'}
                        </span>
                        <button
                          type="button"
                          title="Edit store branch"
                          onClick={() => openEditStoreDrawer(s)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-orange-50 dark:hover:bg-[#19191F] hover:text-[#FF5A00] dark:hover:text-[#F5C451] transition cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div className="ty-surface-soft rounded-xl p-2.5">
                        <div className="text-[10px] text-slate-400 dark:text-zinc-500">Payable</div>
                        <div className="font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          {formatINR(s.payableBalancePaise, currency)}
                        </div>
                      </div>
                      <div className="ty-surface-soft rounded-xl p-2.5">
                        <div className="text-[10px] text-slate-400 dark:text-zinc-500">Sales</div>
                        <div className="font-extrabold text-navy dark:text-amber-50 tabular-nums">
                          {formatINR(s.totalSalesPaise || 0, currency)}
                        </div>
                      </div>
                      <div className="ty-surface-soft rounded-xl p-2.5">
                        <div className="text-[10px] text-slate-400 dark:text-zinc-500">
                          Commission
                        </div>
                        <div className="font-extrabold text-[#FF5A00] dark:text-[#F5C451] tabular-nums">
                          {s.commissionPercent}%
                        </div>
                      </div>
                    </div>

                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveStoreId(s._id);
                          setSection('overview');
                        }}
                        className={`flex-1 rounded-xl py-2 text-xs font-bold cursor-pointer transition ${
                          isSelected
                            ? 'ty-btn-accent'
                            : 'bg-navy dark:bg-[#19191F] dark:border dark:border-[#D4AF37]/40 text-white dark:text-[#F5C451]'
                        }`}
                      >
                        {isSelected ? '✓ Active Branch' : 'Switch to Branch'}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleStoreOpen(s)}
                        className={`rounded-xl px-3.5 py-2 text-xs font-bold border cursor-pointer transition ${
                          s.isOpen
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-700/40'
                            : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-700/40'
                        }`}
                      >
                        {s.isOpen ? 'Open' : 'Closed'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== SALES & PAYOUT LEDGER TAB ==================== */}
      {!loadingStores && activeStore && section === 'ledger' && (
        <div className="space-y-5 animate-ty-enter">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="ty-card ty-card-interactive rounded-2xl p-5 relative overflow-hidden">
              <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#0C831F] to-emerald-400" />
              <div className="text-xs font-bold text-slate-500 dark:text-zinc-400">
                Total Gross Sales
              </div>
              <div className="text-2xl font-black text-navy dark:text-amber-50 mt-1.5 tabular-nums">
                {formatINR(activeStore.totalSalesPaise || 0, currency)}
              </div>
            </div>
            <div className="ty-card ty-card-interactive rounded-2xl p-5 relative overflow-hidden">
              <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#FF5A00] to-amber-400 dark:from-[#F5C451] dark:to-[#D4AF37]" />
              <div className="text-xs font-bold text-slate-500 dark:text-zinc-400">
                Current Payable Balance
              </div>
              <div className="text-2xl font-black text-[#FF5A00] dark:text-[#F5C451] mt-1.5 tabular-nums">
                {formatINR(activeStore.payableBalancePaise, currency)}
              </div>
            </div>
            <div className="ty-card ty-card-interactive rounded-2xl p-5 relative overflow-hidden">
              <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-navy to-sky-500 dark:from-[#D4AF37] dark:to-amber-500" />
              <div className="text-xs font-bold text-slate-500 dark:text-zinc-400">
                Ledger Transactions
              </div>
              <div className="text-2xl font-black text-navy dark:text-[#F5C451] mt-1.5 tabular-nums">
                {ledger.length}
              </div>
            </div>
          </div>

          {activeStore.payableBalancePaise > 0 && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (payoutMethod === 'upi' && !payoutDestination.trim()) {
                  showToast('Enter your UPI ID');
                  return;
                }
                if (payoutMethod === 'bank_transfer') {
                  if (!bankHolderName.trim() || !/^\d{9,18}$/.test(bankAccountNumber.trim())) {
                    showToast('Enter valid Account Holder Name and 9–18 digit Account Number');
                    return;
                  }
                  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(bankIfsc.trim().toUpperCase())) {
                    showToast('Enter valid 11-character IFSC Code (e.g. SBIN0001234)');
                    return;
                  }
                }
                const parsedPaise = payoutAmountRupees.trim()
                  ? Math.round(Number(payoutAmountRupees) * 100)
                  : activeStore.payableBalancePaise;
                if (!parsedPaise || parsedPaise <= 0) {
                  showToast('Enter a valid payout amount');
                  return;
                }
                setRequestingPayout(true);
                try {
                  const res = await apiFetch<{ paidPaise: number }>('/ledger/store-self-payout', {
                    method: 'POST',
                    body: JSON.stringify({
                      storeId: activeStore._id,
                      amountPaise: parsedPaise,
                      payoutMethod,
                      payoutDestination: payoutMethod === 'upi' ? payoutDestination.trim() : undefined,
                      bankDetails:
                        payoutMethod === 'bank_transfer'
                          ? {
                              accountHolderName: bankHolderName.trim(),
                              accountNumber: bankAccountNumber.trim(),
                              ifscCode: bankIfsc.trim().toUpperCase(),
                              bankName: bankName.trim() || undefined,
                            }
                          : undefined,
                    }),
                  });
                  showToast(`Payout of ${formatINR(res.paidPaise, currency)} processed!`);
                  setPayoutAmountRupees('');
                  await Promise.all([loadStores(), loadStoreData()]);
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'Payout failed');
                } finally {
                  setRequestingPayout(false);
                }
              }}
              className="ty-card rounded-2xl p-4 sm:p-5 border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/40 dark:bg-emerald-950/15 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-black text-navy dark:text-amber-50 flex items-center gap-1.5">
                    <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    Instant Payout Anytime
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Withdraw up to {formatINR(activeStore.payableBalancePaise, currency)} directly to your UPI or Bank Account.
                  </p>
                </div>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-4">
                <select
                  value={payoutMethod}
                  onChange={(e) => setPayoutMethod(e.target.value as 'upi' | 'bank_transfer')}
                  className="ty-input rounded-xl px-3 py-2 text-xs font-semibold"
                >
                  <option value="upi">UPI Instant</option>
                  <option value="bank_transfer">Bank Transfer (IMPS)</option>
                </select>

                {payoutMethod === 'upi' ? (
                  <input
                    type="text"
                    required
                    value={payoutDestination}
                    onChange={(e) => setPayoutDestination(e.target.value)}
                    placeholder="UPI ID (e.g. store@okaxis)"
                    className="ty-input sm:col-span-2 rounded-xl px-3 py-2 text-xs"
                  />
                ) : (
                  <input
                    type="text"
                    required
                    value={bankHolderName}
                    onChange={(e) => setBankHolderName(e.target.value)}
                    placeholder="Account Holder Name"
                    className="ty-input sm:col-span-2 rounded-xl px-3 py-2 text-xs"
                  />
                )}

                <div className="flex gap-2">
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    max={(activeStore.payableBalancePaise / 100).toFixed(2)}
                    value={payoutAmountRupees}
                    onChange={(e) => setPayoutAmountRupees(e.target.value)}
                    placeholder={`₹${(activeStore.payableBalancePaise / 100).toFixed(0)}`}
                    className="ty-input w-24 rounded-xl px-2.5 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={requestingPayout}
                    className="flex-1 rounded-xl bg-emerald-600 text-white px-3 py-2 text-xs font-extrabold hover:bg-emerald-700 disabled:opacity-50 transition cursor-pointer whitespace-nowrap"
                  >
                    {requestingPayout ? 'Paying...' : 'Withdraw'}
                  </button>
                </div>
              </div>

              {payoutMethod === 'bank_transfer' && (
                <div className="grid gap-2.5 sm:grid-cols-3 pt-0.5">
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    maxLength={18}
                    value={bankAccountNumber}
                    onChange={(e) => setBankAccountNumber(e.target.value.replace(/\D/g, ''))}
                    placeholder="Bank Account Number (9–18 digits)"
                    className="ty-input rounded-xl px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    required
                    maxLength={11}
                    value={bankIfsc}
                    onChange={(e) => setBankIfsc(e.target.value.toUpperCase())}
                    placeholder="IFSC Code (e.g. SBIN0001234)"
                    className="ty-input rounded-xl px-3 py-2 text-xs uppercase font-mono"
                  />
                  <input
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="Bank Name (Optional, e.g. SBI)"
                    className="ty-input rounded-xl px-3 py-2 text-xs"
                  />
                </div>
              )}
            </form>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'all', label: `All (${ledger.length})` },
                {
                  id: 'credits',
                  label: `Order Earnings (${ledger.filter((l) => l.direction === 'credit').length})`,
                },
                {
                  id: 'payouts',
                  label: `Payout Settlements (${ledger.filter((l) => l.direction === 'debit').length})`,
                },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setLedgerTab(t.id as typeof ledgerTab)}
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                    ledgerTab === t.id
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
                value={ledgerSearch}
                onChange={(e) => setLedgerSearch(e.target.value)}
                placeholder="Search order # or note..."
                className="ty-input w-full rounded-xl pl-9 pr-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="ty-card rounded-2xl p-5 divide-y divide-orange-100/70 dark:divide-[#D4AF37]/15">
            {filteredLedger.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-zinc-400 py-6 text-center">
                No completed order settlements yet.
              </p>
            ) : (
              filteredLedger.map((l) => (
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
                      <div className="font-bold text-navy dark:text-amber-50">
                        {l.entryType.replace(/_/g, ' ')}
                        {l.orderId?.orderNumber && (
                          <span className="ml-2 font-mono text-[10px] text-[#FF5A00] dark:text-[#F5C451]">
                            #{l.orderId.orderNumber}
                          </span>
                        )}
                      </div>
                      <div className="text-slate-500 dark:text-zinc-400 mt-0.5">{l.note}</div>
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
              ))
            )}
          </div>
        </div>
      )}

      {/* ==================== ANIMATED RIGHT-SIDEBAR DRAWERS ==================== */}

      {/* CREATE STORE BRANCH DRAWER */}
      <RightDrawer
        open={activeDrawer === 'createStore'}
        onClose={() => setActiveDrawer(null)}
        title="Add Store Branch"
        subtitle="Register your shop branch and pin its exact coordinates on the map"
        widthClass="max-w-lg"
      >
        {cities.length === 0 || categories.length === 0 ? (
          <p className="text-xs text-rose-600 dark:text-rose-300">
            Super Admin must add at least one City and Category first.
          </p>
        ) : (
          <form onSubmit={handleCreateStore} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                  Store Name
                </label>
                <input
                  required
                  placeholder="e.g. Agarwal Kirana & Dairy"
                  value={newStore.name}
                  onChange={(e) => setNewStore({ ...newStore, name: e.target.value })}
                  className="ty-input w-full rounded-xl px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                  Contact Phone
                </label>
                <input
                  required
                  placeholder="10-digit Contact Phone"
                  value={newStore.phone}
                  onChange={(e) => setNewStore({ ...newStore, phone: e.target.value })}
                  className="ty-input w-full rounded-xl px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                  City
                </label>
                <select
                  value={newStore.cityId}
                  onChange={(e) => {
                    const c = cities.find((x) => x._id === e.target.value);
                    setNewStore({
                      ...newStore,
                      cityId: e.target.value,
                      lat: c?.center.lat ?? newStore.lat,
                      lng: c?.center.lng ?? newStore.lng,
                    });
                  }}
                  className="ty-input w-full rounded-xl px-3 py-2 text-xs"
                >
                  {cities.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                  Category
                </label>
                <select
                  value={newStore.categoryId}
                  onChange={(e) => setNewStore({ ...newStore, categoryId: e.target.value })}
                  className="ty-input w-full rounded-xl px-3 py-2 text-xs"
                >
                  {categories.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.icon} {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                  Full Shop Address
                </label>
                <input
                  required
                  placeholder="Shop No, Market Road, Landmark..."
                  value={newStore.address}
                  onChange={(e) => setNewStore({ ...newStore, address: e.target.value })}
                  className="ty-input w-full rounded-xl px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                  Delivery Radius (km)
                </label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  placeholder="e.g. 6"
                  value={newStore.deliveryRadiusKm}
                  onChange={(e) => setNewStore({ ...newStore, deliveryRadiusKm: e.target.value })}
                  className="ty-input w-full rounded-xl px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                  Avg Prep Time (min)
                </label>
                <input
                  type="number"
                  min={5}
                  max={120}
                  placeholder="e.g. 15"
                  value={newStore.avgPrepMinutes}
                  onChange={(e) => setNewStore({ ...newStore, avgPrepMinutes: e.target.value })}
                  className="ty-input w-full rounded-xl px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                  FSSAI License (optional)
                </label>
                <input
                  placeholder="14-digit FSSAI License"
                  value={newStore.fssaiNumber}
                  onChange={(e) => setNewStore({ ...newStore, fssaiNumber: e.target.value })}
                  className="ty-input w-full rounded-xl px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                  Description (optional)
                </label>
                <input
                  placeholder="Fresh groceries & daily needs..."
                  value={newStore.description}
                  onChange={(e) => setNewStore({ ...newStore, description: e.target.value })}
                  className="ty-input w-full rounded-xl px-3 py-2 text-xs"
                />
              </div>
              {integrations?.cloudinaryConfigured && (
                <label className="sm:col-span-2 flex items-center gap-2 rounded-xl border border-dashed border-orange-300 dark:border-[#D4AF37]/40 px-3 py-2.5 text-xs text-slate-600 dark:text-zinc-300 cursor-pointer hover:bg-[#FFF5EC] dark:hover:bg-[#19191F] transition">
                  <Upload className="w-4 h-4 text-[#FF5A00] dark:text-[#F5C451]" />
                  <span>
                    {uploading
                      ? 'Uploading...'
                      : newStore.imageUrl
                        ? 'Store photo uploaded ✓'
                        : 'Upload Store Photo (Cloudinary)'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleImageUpload(f, (url) => setNewStore({ ...newStore, imageUrl: url }));
                    }}
                  />
                </label>
              )}
            </div>

            <BranchScheduleFields
              openingTime={newStore.openingTime}
              closingTime={newStore.closingTime}
              weeklySchedule={newStore.weeklySchedule}
              onChange={(next) =>
                setNewStore((prev) => ({
                  ...prev,
                  openingTime: next.openingTime,
                  closingTime: next.closingTime,
                  weeklySchedule: next.weeklySchedule,
                }))
              }
            />

            <div className="rounded-xl overflow-hidden border border-orange-200/70 dark:border-[#D4AF37]/25">
              <LeafletMapPicker
                lat={newStore.lat}
                lng={newStore.lng}
                onChange={(lat, lng) => setNewStore({ ...newStore, lat, lng })}
                height="170px"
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
                {busyAction ? 'Creating...' : 'Create Store Branch'}
              </button>
            </div>
          </form>
        )}
      </RightDrawer>

      {/* EDIT STORE BRANCH DRAWER */}
      <RightDrawer
        open={activeDrawer === 'editStore'}
        onClose={() => setActiveDrawer(null)}
        title={`Edit Store — ${editStoreForm.name}`}
        subtitle="Update shop contact info, delivery radius, prep time & coordinates"
        widthClass="max-w-lg"
      >
        <form onSubmit={handleSaveEditStore} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Store Name
              </label>
              <input
                required
                placeholder="Store Name"
                value={editStoreForm.name}
                onChange={(e) => setEditStoreForm({ ...editStoreForm, name: e.target.value })}
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Contact Phone
              </label>
              <input
                required
                placeholder="Contact Phone"
                value={editStoreForm.phone}
                onChange={(e) => setEditStoreForm({ ...editStoreForm, phone: e.target.value })}
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Full Shop Address
              </label>
              <input
                required
                placeholder="Full Shop Address"
                value={editStoreForm.address}
                onChange={(e) => setEditStoreForm({ ...editStoreForm, address: e.target.value })}
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Delivery Radius (km)
              </label>
              <input
                type="number"
                min={1}
                max={30}
                placeholder="e.g. 6"
                value={editStoreForm.deliveryRadiusKm}
                onChange={(e) =>
                  setEditStoreForm({ ...editStoreForm, deliveryRadiusKm: e.target.value })
                }
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Avg Prep Time (min)
              </label>
              <input
                type="number"
                min={5}
                max={120}
                placeholder="e.g. 15"
                value={editStoreForm.avgPrepMinutes}
                onChange={(e) =>
                  setEditStoreForm({ ...editStoreForm, avgPrepMinutes: e.target.value })
                }
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                FSSAI License
              </label>
              <input
                placeholder="FSSAI License (optional)"
                value={editStoreForm.fssaiNumber}
                onChange={(e) =>
                  setEditStoreForm({ ...editStoreForm, fssaiNumber: e.target.value })
                }
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Description
              </label>
              <input
                placeholder="Short store description..."
                value={editStoreForm.description}
                onChange={(e) =>
                  setEditStoreForm({ ...editStoreForm, description: e.target.value })
                }
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
          </div>

          <BranchScheduleFields
            openingTime={editStoreForm.openingTime}
            closingTime={editStoreForm.closingTime}
            weeklySchedule={editStoreForm.weeklySchedule}
            onChange={(next) =>
              setEditStoreForm((prev) => ({
                ...prev,
                openingTime: next.openingTime,
                closingTime: next.closingTime,
                weeklySchedule: next.weeklySchedule,
              }))
            }
          />

          <div className="rounded-xl overflow-hidden border border-orange-200/70 dark:border-[#D4AF37]/25">
            <LeafletMapPicker
              lat={editStoreForm.lat}
              lng={editStoreForm.lng}
              onChange={(lat, lng) => setEditStoreForm({ ...editStoreForm, lat, lng })}
              height="160px"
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
              {busyAction ? 'Saving...' : 'Save Branch Changes'}
            </button>
          </div>
        </form>
      </RightDrawer>

      {/* ADD CUSTOM PRODUCT DRAWER */}
      <RightDrawer
        open={activeDrawer === 'addProduct'}
        onClose={() => setActiveDrawer(null)}
        title="Add Custom Store Product"
        subtitle={`Add an exclusive item directly to ${activeStore?.name || 'your store'}`}
        widthClass="max-w-lg"
      >
        <form onSubmit={handleCreateCustomProduct} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Item Name
              </label>
              <input
                required
                placeholder="Item name (e.g. Fresh Paneer)"
                value={customProd.name}
                onChange={(e) => setCustomProd({ ...customProd, name: e.target.value })}
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Brand
              </label>
              <input
                placeholder="Brand (e.g. Local Dairy)"
                value={customProd.brand}
                onChange={(e) => setCustomProd({ ...customProd, brand: e.target.value })}
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Variant / Unit
              </label>
              <input
                required
                placeholder="Variant (e.g. 500g)"
                value={customProd.variantLabel}
                onChange={(e) => setCustomProd({ ...customProd, variantLabel: e.target.value })}
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Stock Qty
              </label>
              <input
                type="number"
                min={0}
                placeholder="Stock (e.g. 25)"
                value={customProd.stock}
                onChange={(e) => setCustomProd({ ...customProd, stock: e.target.value })}
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                MRP (₹)
              </label>
              <input
                required
                type="number"
                min={0}
                step="0.01"
                placeholder="MRP ₹ (e.g. 120)"
                value={customProd.mrpRupees}
                onChange={(e) => setCustomProd({ ...customProd, mrpRupees: e.target.value })}
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Selling Price (₹)
              </label>
              <input
                required
                type="number"
                min={0}
                step="0.01"
                placeholder="Selling Price ₹ (e.g. 110)"
                value={customProd.priceRupees}
                onChange={(e) => setCustomProd({ ...customProd, priceRupees: e.target.value })}
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Cover Image URL (or /assets/catalog/...)
              </label>
              <input
                placeholder="/assets/catalog/milk-studio.jpg or https://..."
                value={customProd.imageUrl}
                onChange={(e) => setCustomProd({ ...customProd, imageUrl: e.target.value })}
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Additional Gallery Images (one URL per line)
              </label>
              <textarea
                rows={2}
                placeholder="/assets/catalog/milk-glass-closeup.jpg&#10;/assets/catalog/milk-specs.jpg"
                value={customProd.imagesText}
                onChange={(e) => setCustomProd({ ...customProd, imagesText: e.target.value })}
                className="ty-input w-full rounded-xl px-3 py-2 text-xs font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Description
              </label>
              <input
                placeholder="Short description (optional)"
                value={customProd.description}
                onChange={(e) => setCustomProd({ ...customProd, description: e.target.value })}
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            {integrations?.cloudinaryConfigured && (
              <label className="sm:col-span-2 flex items-center gap-2 rounded-xl border border-dashed border-orange-300 dark:border-[#D4AF37]/40 px-3 py-2.5 text-xs text-slate-600 dark:text-zinc-300 cursor-pointer hover:bg-[#FFF5EC] dark:hover:bg-[#19191F] transition">
                <Upload className="w-4 h-4 text-[#FF5A00] dark:text-[#F5C451]" />
                <span>
                  {uploading
                    ? 'Uploading...'
                    : customProd.imageUrl
                      ? 'Product image uploaded ✓'
                      : 'Upload Product Photo (Cloudinary)'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                    onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f)
                      handleImageUpload(f, (url) =>
                        setCustomProd((prev) => {
                          const extra = prev.imagesText
                            .split(/[\n,|]+/)
                            .map((s) => s.trim())
                            .filter(Boolean);
                          const merged = Array.from(
                            new Set([prev.imageUrl.trim(), url, ...extra].filter(Boolean))
                          );
                          return {
                            ...prev,
                            imageUrl: merged[0] || url,
                            imagesText: merged.slice(1).join('\n'),
                          };
                        })
                      );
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
              {busyAction ? 'Saving...' : 'Save Custom Item'}
            </button>
          </div>
        </form>
      </RightDrawer>

      {/* EDIT PRODUCT DRAWER */}
      <RightDrawer
        open={activeDrawer === 'editProduct'}
        onClose={() => setActiveDrawer(null)}
        title={`Edit Product — ${editProdForm.name}`}
        subtitle="Update selling price, MRP, stock count & availability"
        widthClass="max-w-md"
      >
        <form onSubmit={handleSaveEditProduct} className="space-y-4">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
              Item Name
            </label>
            <input
              required
              placeholder="Item name"
              value={editProdForm.name}
              onChange={(e) => setEditProdForm({ ...editProdForm, name: e.target.value })}
              className="ty-input w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Variant Label
              </label>
              <input
                required
                placeholder="e.g. 500g"
                value={editProdForm.variantLabel}
                onChange={(e) =>
                  setEditProdForm({ ...editProdForm, variantLabel: e.target.value })
                }
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Stock Qty
              </label>
              <input
                type="number"
                min={0}
                placeholder="e.g. 25"
                value={editProdForm.stock}
                onChange={(e) => setEditProdForm({ ...editProdForm, stock: e.target.value })}
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                MRP (₹)
              </label>
              <input
                required
                type="number"
                min={0}
                step="0.01"
                placeholder="MRP ₹"
                value={editProdForm.mrpRupees}
                onChange={(e) => setEditProdForm({ ...editProdForm, mrpRupees: e.target.value })}
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Selling Price (₹)
              </label>
              <input
                required
                type="number"
                min={0}
                step="0.01"
                placeholder="Selling Price ₹"
                value={editProdForm.priceRupees}
                onChange={(e) => setEditProdForm({ ...editProdForm, priceRupees: e.target.value })}
                className="ty-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
              Cover Image URL
            </label>
            <input
              placeholder="/assets/catalog/milk-studio.jpg or https://..."
              value={editProdForm.imageUrl}
              onChange={(e) => setEditProdForm({ ...editProdForm, imageUrl: e.target.value })}
              className="ty-input w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
              Additional Gallery Images (one URL per line)
            </label>
            <textarea
              rows={2}
              placeholder="/assets/catalog/milk-glass-closeup.jpg&#10;/assets/catalog/milk-specs.jpg"
              value={editProdForm.imagesText}
              onChange={(e) => setEditProdForm({ ...editProdForm, imagesText: e.target.value })}
              className="ty-input w-full rounded-xl px-3 py-2 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
              Description
            </label>
            <input
              placeholder="Short description (optional)"
              value={editProdForm.description}
              onChange={(e) => setEditProdForm({ ...editProdForm, description: e.target.value })}
              className="ty-input w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>
          <label className="ty-surface-soft flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-bold text-navy dark:text-amber-50 cursor-pointer">
            <span>Available In Stock</span>
            <input
              type="checkbox"
              checked={editProdForm.isAvailable}
              onChange={(e) => setEditProdForm({ ...editProdForm, isAvailable: e.target.checked })}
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

      {/* BULK STORE CSV DRAWER */}
      <RightDrawer
        open={activeDrawer === 'csv'}
        onClose={() => setActiveDrawer(null)}
        title="Bulk Store CSV Upload"
        subtitle="Auto-links Master Catalog barcodes when matched"
        widthClass="max-w-lg"
      >
        <form onSubmit={handleBulkStoreCsv} className="space-y-4">
          <div className="ty-surface-soft rounded-xl p-3 text-[11px] text-slate-600 dark:text-zinc-300 flex items-center justify-between gap-2">
            <span>Headers: barcode,name,variant,mrp_rupees,selling_rupees,stock</span>
            <button
              type="button"
              onClick={() =>
                setCsvText(
                  'barcode,name,variant,mrp_rupees,selling_rupees,stock\n8901058851298,Maggi Noodles,70 g,14,13,40'
                )
              }
              className="font-bold text-[#FF5A00] dark:text-[#F5C451] hover:underline shrink-0 cursor-pointer"
            >
              Insert Sample
            </button>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
              CSV Content
            </label>
            <textarea
              required
              rows={7}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="barcode,name,variant,mrp_rupees,selling_rupees,stock"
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
              {busyAction ? 'Importing...' : 'Import CSV to Store'}
            </button>
          </div>
        </form>
      </RightDrawer>
    </DashboardLayout>
  );
}
