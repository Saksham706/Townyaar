import React, { useCallback, useEffect, useState } from 'react';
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
} from 'lucide-react';
import { apiFetch, formatINR, uploadImageFile } from '../../api/client';
import { useApp } from '../../context/AppContext';
import {
  Category,
  LedgerEntry,
  MasterProduct,
  Order,
  Store,
  StoreProduct,
} from '../../types';
import { StatusBadge } from '../../components/StatusBadge';
import { LeafletMapPicker } from '../../components/LeafletMapPicker';
import { DashboardLayout, SidebarNavItem } from '../../components/DashboardLayout';

function playAlertBeep() {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
  } catch {
    // ignore if browser blocks audio
  }
}

export function StoreOwnerPanel() {
  const { user, cities, integrations, socket, showToast } = useApp();
  const [stores, setStores] = useState<Store[]>([]);
  const [activeStoreId, setActiveStoreId] = useState<string>('');
  const [section, setSection] = useState<
    'orders' | 'inventory' | 'master' | 'branches' | 'ledger'
  >('orders');
  const [orderTab, setOrderTab] = useState<'incoming' | 'active' | 'history'>('incoming');
  const [invTab, setInvTab] = useState<'products' | 'add' | 'csv'>('products');

  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [masterItems, setMasterItems] = useState<MasterProduct[]>([]);
  const [masterSearch, setMasterSearch] = useState('');
  const [linkPriceMap, setLinkPriceMap] = useState<Record<string, string>>({});
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [newStore, setNewStore] = useState({
    name: '',
    cityId: '',
    categoryId: '',
    phone: user?.phone || '',
    address: '',
    fssaiNumber: '',
    imageUrl: '',
    lat: 0,
    lng: 0,
  });

  const [customProd, setCustomProd] = useState({
    name: '',
    brand: '',
    variantLabel: '',
    mrpRupees: '',
    priceRupees: '',
    stock: '25',
    imageUrl: '',
  });
  const [csvText, setCsvText] = useState('');
  const [uploading, setUploading] = useState(false);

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
    const d = await apiFetch<{ stores: Store[] }>('/stores/my-stores');
    setStores(d.stores);
    if (d.stores.length > 0 && !d.stores.some((s) => s._id === activeStoreId)) {
      setActiveStoreId(d.stores[0]._id);
    } else if (d.stores.length === 0) {
      setSection('branches');
    }
  }, [activeStoreId]);

  useEffect(() => {
    loadStores().catch(() => {});
  }, [loadStores]);

  const activeStore = stores.find((s) => s._id === activeStoreId) || null;

  const loadStoreData = useCallback(async () => {
    if (!activeStoreId) return;
    const [oRes, pRes, lRes] = await Promise.all([
      apiFetch<{ orders: Order[] }>(`/orders?storeId=${activeStoreId}`),
      apiFetch<{ products: StoreProduct[] }>(`/products?storeId=${activeStoreId}`),
      apiFetch<{ entries: LedgerEntry[] }>(`/ledger?entityType=store&entityId=${activeStoreId}`),
    ]);
    setOrders(oRes.orders);
    setProducts(pRes.products);
    setLedger(lRes.entries);
  }, [activeStoreId]);

  useEffect(() => {
    loadStoreData().catch(() => {});
  }, [loadStoreData]);

  useEffect(() => {
    if (!socket || !activeStoreId) return;
    socket.emit('join', `store:${activeStoreId}`);
    const onNewOrder = (order: Order) => {
      playAlertBeep();
      showToast(`New order ${order.orderNumber}!`);
      loadStoreData();
    };
    const onUpdate = () => loadStoreData();
    socket.on('order:created', onNewOrder);
    socket.on('order:updated', onUpdate);
    socket.on('rider:assigned', onUpdate);
    return () => {
      socket.off('order:created', onNewOrder);
      socket.off('order:updated', onUpdate);
      socket.off('rider:assigned', onUpdate);
    };
  }, [socket, activeStoreId, loadStoreData, showToast]);

  const loadMasterCatalog = useCallback(async () => {
    const q = masterSearch ? `?search=${encodeURIComponent(masterSearch)}` : '';
    const d = await apiFetch<{ items: MasterProduct[] }>(`/master-catalog${q}`);
    setMasterItems(d.items);
  }, [masterSearch]);

  useEffect(() => {
    if (section === 'master') loadMasterCatalog().catch(() => {});
  }, [section, loadMasterCatalog]);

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

  const toggleStoreOpen = async () => {
    if (!activeStore) return;
    const res = await apiFetch<{ store: Store }>(`/stores/${activeStore._id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isOpen: !activeStore.isOpen }),
    });
    setStores((prev) => prev.map((s) => (s._id === activeStore._id ? res.store : s)));
    showToast(`${res.store.name} is now ${res.store.isOpen ? 'OPEN' : 'CLOSED'}`);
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
    const res = await apiFetch<{ product: StoreProduct }>(`/products/${productId}/toggle`, {
      method: 'PATCH',
    });
    setProducts((prev) => prev.map((p) => (p._id === productId ? res.product : p)));
    showToast(`${res.product.name} marked ${res.product.isAvailable ? 'In Stock' : 'Out of Stock'}`);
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
    try {
      await apiFetch('/products', {
        method: 'POST',
        body: JSON.stringify({
          storeId: activeStoreId,
          name: customProd.name,
          brand: customProd.brand || 'Local',
          imageUrl: customProd.imageUrl,
          variants: [
            {
              label: customProd.variantLabel || '1 pc',
              mrpPaise: Math.round(Number(customProd.mrpRupees) * 100),
              pricePaise: Math.round(Number(customProd.priceRupees) * 100),
              stock: Number(customProd.stock),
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
        imageUrl: '',
      });
      setInvTab('products');
      await loadStoreData();
      showToast('Custom product added');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add product');
    }
  };

  const handleBulkStoreCsv = async () => {
    if (!activeStoreId || !csvText.trim()) return;
    try {
      const res = await apiFetch<{ imported: number }>('/products/bulk-csv', {
        method: 'POST',
        body: JSON.stringify({ storeId: activeStoreId, csvText }),
      });
      setCsvText('');
      setInvTab('products');
      await loadStoreData();
      showToast(`Imported ${res.imported} products into store!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'CSV import failed');
    }
  };

  const handleCreateStore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStore.cityId || !newStore.categoryId) {
      return showToast('Cities and Categories must be created by Super Admin first.');
    }
    try {
      const res = await apiFetch<{ store: Store }>('/stores', {
        method: 'POST',
        body: JSON.stringify(newStore),
      });
      setStores((prev) => [res.store, ...prev]);
      setActiveStoreId(res.store._id);
      setNewStore({ ...newStore, name: '', address: '', fssaiNumber: '', imageUrl: '' });
      setSection('inventory');
      showToast('Store created! Pending Admin approval before going live.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create store');
    }
  };

  const linkedMasterIds = new Set(products.map((p) => p.masterProductId).filter(Boolean));
  const incomingOrders = orders.filter((o) => o.status === 'PENDING_SHOP_ACCEPTANCE');
  const activeOrders = orders.filter((o) =>
    ['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY'].includes(o.status)
  );
  const historyOrders = orders.filter((o) =>
    ['DELIVERED', 'REJECTED', 'CANCELLED'].includes(o.status)
  );
  const shownOrders =
    orderTab === 'incoming' ? incomingOrders : orderTab === 'active' ? activeOrders : historyOrders;

  const navItems: SidebarNavItem[] = [
    { id: 'orders', label: 'Live Orders', icon: Bell, badge: incomingOrders.length || orders.length },
    { id: 'inventory', label: 'Store Inventory', icon: Package, badge: products.length },
    { id: 'master', label: 'Master Catalog Linker', icon: Link2 },
    { id: 'branches', label: 'My Store Branches', icon: Building, badge: stores.length },
    { id: 'ledger', label: 'Sales & Payout Ledger', icon: Wallet },
  ];

  return (
    <DashboardLayout
      roleBadge="Store Owner"
      title={activeStore ? activeStore.name : 'Store Owner Portal'}
      subtitle={
        activeStore
          ? `${activeStore.address} • Commission ${activeStore.commissionPercent}% • ${
              activeStore.isApproved ? 'Approved' : 'Pending Approval'
            }`
          : 'Create your first store branch to start selling'
      }
      navItems={navItems}
      activeId={section}
      onSelect={(id) => setSection(id as typeof section)}
      sidebarExtra={
        stores.length > 0 && (
          <div className="space-y-2">
            <label className="block text-[10px] font-bold uppercase text-slate-400">
              Active Branch ({stores.length})
            </label>
            <select
              value={activeStoreId}
              onChange={(e) => setActiveStoreId(e.target.value)}
              className="w-full rounded-xl bg-white/10 border border-white/15 px-2.5 py-2 text-xs font-bold text-white outline-none"
            >
              {stores.map((s) => {
                const cityName = typeof s.cityId === 'object' ? s.cityId.name : '';
                return (
                  <option key={s._id} value={s._id} className="text-navy">
                    {s.name} ({cityName})
                  </option>
                );
              })}
            </select>
            {activeStore && (
              <button
                onClick={toggleStoreOpen}
                className={`w-full rounded-xl py-1.5 text-[11px] font-extrabold ${
                  activeStore.isOpen
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                    : 'bg-rose-500/20 text-rose-200 border border-rose-400/30'
                }`}
              >
                {activeStore.isOpen ? '● STORE OPEN' : '○ STORE CLOSED'}
              </button>
            )}
          </div>
        )
      }
      headerActions={
        activeStore && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-1.5 text-right">
            <div className="text-[10px] font-bold text-emerald-700 uppercase">Payable</div>
            <div className="text-sm font-black text-emerald-900">
              {formatINR(activeStore.payableBalancePaise)}
            </div>
          </div>
        )
      }
    >
      {section === 'branches' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleCreateStore}
            className="lg:col-span-6 rounded-2xl bg-white p-5 border border-slate-200 space-y-4 h-fit"
          >
            <h3 className="font-extrabold text-navy flex items-center gap-2 text-sm">
              <Plus className="w-4 h-4 text-saffron" /> Add Store Branch
            </h3>
            {cities.length === 0 || categories.length === 0 ? (
              <p className="text-xs text-rose-600">
                Super Admin must add at least one City and Category first.
              </p>
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    required
                    placeholder="Store Name"
                    value={newStore.name}
                    onChange={(e) => setNewStore({ ...newStore, name: e.target.value })}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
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
                    className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  >
                    {cities.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={newStore.categoryId}
                    onChange={(e) => setNewStore({ ...newStore, categoryId: e.target.value })}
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
                    placeholder="Contact Phone"
                    value={newStore.phone}
                    onChange={(e) => setNewStore({ ...newStore, phone: e.target.value })}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                  <input
                    required
                    placeholder="Full Shop Address"
                    value={newStore.address}
                    onChange={(e) => setNewStore({ ...newStore, address: e.target.value })}
                    className="sm:col-span-2 rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                  <input
                    placeholder="FSSAI License (optional)"
                    value={newStore.fssaiNumber}
                    onChange={(e) => setNewStore({ ...newStore, fssaiNumber: e.target.value })}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                  {integrations?.cloudinaryConfigured && (
                    <label className="flex items-center gap-2 rounded-xl border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-600 cursor-pointer">
                      <Upload className="w-4 h-4 text-saffron" />
                      <span>
                        {uploading ? 'Uploading...' : newStore.imageUrl ? 'Uploaded ✓' : 'Store Photo'}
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

                {newStore.lat !== 0 && newStore.lng !== 0 && (
                  <LeafletMapPicker
                    lat={newStore.lat}
                    lng={newStore.lng}
                    onChange={(lat, lng) => setNewStore({ ...newStore, lat, lng })}
                    height="170px"
                  />
                )}

                <button type="submit" className="rounded-xl bg-saffron px-5 py-2.5 text-xs font-bold text-white">
                  Create Store Branch
                </button>
              </>
            )}
          </form>

          <div className="lg:col-span-6 space-y-3">
            {stores.map((s) => {
              const cityName = typeof s.cityId === 'object' ? s.cityId.name : '';
              return (
                <div
                  key={s._id}
                  onClick={() => setActiveStoreId(s._id)}
                  className={`cursor-pointer rounded-2xl bg-white p-4 border transition flex items-center justify-between gap-3 ${
                    s._id === activeStoreId ? 'border-saffron shadow-sm' : 'border-slate-200'
                  }`}
                >
                  <div>
                    <div className="font-extrabold text-navy text-sm">
                      {s.name} ({cityName})
                    </div>
                    <div className="text-xs text-slate-500">{s.address}</div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      s.isApproved ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {s.isApproved ? 'Approved' : 'Pending'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeStore && section === 'orders' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
            {[
              { id: 'incoming', label: `Incoming (${incomingOrders.length})` },
              { id: 'active', label: `Preparing & Ready (${activeOrders.length})` },
              { id: 'history', label: `History (${historyOrders.length})` },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setOrderTab(t.id as typeof orderTab)}
                className={`rounded-xl px-4 py-2 text-xs font-bold ${
                  orderTab === t.id
                    ? 'bg-navy text-white'
                    : 'bg-white text-slate-600 border border-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {shownOrders.length === 0 ? (
              <div className="md:col-span-2 rounded-2xl bg-white p-8 text-center border border-slate-200 text-sm text-slate-500">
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
                    className="rounded-2xl bg-white p-5 border border-slate-200 shadow-xs space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold text-navy">{order.orderNumber}</span>
                          <StatusBadge status={order.status} />
                        </div>
                        <p className="text-xs text-slate-500 mt-1">
                          Customer: {cust?.name} (+91 {cust?.phone})
                        </p>
                      </div>
                      <div className="text-right">
                        <div className="font-extrabold text-navy">
                          {formatINR(order.pricing.itemsTotalPaise)}
                        </div>
                        <div className="text-[11px] text-emerald-700 font-semibold">
                          Net {formatINR(order.pricing.storeNetPaise)}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl bg-slate-50 p-3 space-y-1 text-xs">
                      {order.items.map((i, idx) => (
                        <div key={idx} className="flex justify-between">
                          <span>
                            {i.quantity}x {i.name} ({i.variantLabel})
                          </span>
                          <span className="font-semibold">{formatINR(i.lineTotalPaise)}</span>
                        </div>
                      ))}
                      {order.customNote && (
                        <p className="text-saffron font-semibold pt-1">Note: {order.customNote}</p>
                      )}
                    </div>

                    {['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP'].includes(order.status) && (
                      <div className="flex items-center justify-between rounded-xl bg-purple-50 border border-purple-200 px-3 py-2">
                        <div className="text-xs">
                          <span className="font-bold text-purple-900">Rider Pickup OTP:</span>{' '}
                          <span className="text-slate-600">
                            {rider ? `${rider.name} assigned` : 'Waiting for rider'}
                          </span>
                        </div>
                        <span className="font-black text-lg tracking-widest text-purple-900">
                          {order.pickupOtp}
                        </span>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2 pt-1">
                      {order.status === 'PENDING_SHOP_ACCEPTANCE' && (
                        <>
                          <button
                            onClick={() => updateOrderStatus(order._id, 'ACCEPTED')}
                            className="flex-1 flex items-center justify-center gap-1 rounded-xl bg-[#0C831F] py-2 text-xs font-bold text-white"
                          >
                            <Check className="w-4 h-4" /> Accept
                          </button>
                          <button
                            onClick={() => updateOrderStatus(order._id, 'REJECTED')}
                            className="flex items-center justify-center gap-1 rounded-xl border border-rose-200 px-4 py-2 text-xs font-bold text-rose-600"
                          >
                            <X className="w-4 h-4" /> Reject
                          </button>
                        </>
                      )}
                      {order.status === 'ACCEPTED' && (
                        <button
                          onClick={() => updateOrderStatus(order._id, 'PREPARING')}
                          className="flex-1 rounded-xl bg-indigo-600 py-2 text-xs font-bold text-white"
                        >
                          Start Packing
                        </button>
                      )}
                      {['ACCEPTED', 'PREPARING'].includes(order.status) && (
                        <button
                          onClick={() => updateOrderStatus(order._id, 'READY_FOR_PICKUP')}
                          className="flex-1 rounded-xl bg-saffron py-2 text-xs font-bold text-white"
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

      {activeStore && section === 'inventory' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
            {[
              { id: 'products', label: `My Products (${products.length})` },
              { id: 'add', label: '+ Custom Product' },
              { id: 'csv', label: 'Bulk CSV Upload' },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setInvTab(t.id as typeof invTab)}
                className={`rounded-xl px-4 py-2 text-xs font-bold ${
                  invTab === t.id
                    ? 'bg-navy text-white'
                    : 'bg-white text-slate-600 border border-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {invTab === 'add' && (
            <form
              onSubmit={handleCreateCustomProduct}
              className="max-w-2xl rounded-2xl bg-white p-5 border border-slate-200 grid gap-3 sm:grid-cols-2"
            >
              <input
                required
                placeholder="Item name"
                value={customProd.name}
                onChange={(e) => setCustomProd({ ...customProd, name: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                placeholder="Brand"
                value={customProd.brand}
                onChange={(e) => setCustomProd({ ...customProd, brand: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                required
                placeholder="Variant (e.g. 500g)"
                value={customProd.variantLabel}
                onChange={(e) => setCustomProd({ ...customProd, variantLabel: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                required
                type="number"
                placeholder="MRP ₹"
                value={customProd.mrpRupees}
                onChange={(e) => setCustomProd({ ...customProd, mrpRupees: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                required
                type="number"
                placeholder="Selling Price ₹"
                value={customProd.priceRupees}
                onChange={(e) => setCustomProd({ ...customProd, priceRupees: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                type="number"
                placeholder="Stock"
                value={customProd.stock}
                onChange={(e) => setCustomProd({ ...customProd, stock: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              {integrations?.cloudinaryConfigured && (
                <label className="sm:col-span-2 flex items-center gap-2 rounded-xl border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-600 cursor-pointer">
                  <Upload className="w-4 h-4 text-saffron" />
                  <span>
                    {customProd.imageUrl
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
                          setCustomProd({ ...customProd, imageUrl: url })
                        );
                    }}
                  />
                </label>
              )}
              <button
                type="submit"
                className="sm:col-span-2 rounded-xl bg-saffron text-xs font-bold text-white py-2.5"
              >
                Save Custom Item
              </button>
            </form>
          )}

          {invTab === 'csv' && (
            <div className="max-w-2xl rounded-2xl bg-white p-5 border border-slate-200 space-y-3">
              <div className="text-xs font-bold text-navy">
                Bulk Store CSV Upload (auto-links Master Catalog barcodes)
              </div>
              <textarea
                rows={5}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder="barcode,name,variant,mrp_rupees,selling_rupees,stock"
                className="w-full rounded-xl border border-slate-200 p-3 text-xs font-mono"
              />
              <button
                onClick={handleBulkStoreCsv}
                className="rounded-xl bg-navy px-5 py-2 text-xs font-bold text-white"
              >
                Import CSV to Store
              </button>
            </div>
          )}

          {invTab === 'products' && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {products.map((p) => (
                <div
                  key={p._id}
                  className="rounded-2xl bg-white p-4 border border-slate-200 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {p.imageUrl && (
                      <img
                        src={p.imageUrl}
                        alt={p.name}
                        className="h-12 w-12 rounded-xl object-cover shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase text-slate-400">
                        {p.brand} {p.masterProductId ? '• Master Linked' : '• Store Custom'}
                      </div>
                      <div className="font-bold text-sm text-navy truncate">{p.name}</div>
                      <div className="text-xs text-slate-600 mt-0.5">
                        {p.variants.map((v) => `${v.label}: ${formatINR(v.pricePaise)}`).join(' | ')}
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => toggleProductStock(p._id)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold shrink-0 ${
                      p.isAvailable
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-rose-100 text-rose-700'
                    }`}
                  >
                    {p.isAvailable ? 'In Stock' : 'Out'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeStore && section === 'master' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-white p-4 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-extrabold text-navy text-sm">
                Global Master Catalog — 1-Click Add to {activeStore.name}
              </h3>
              <p className="text-xs text-slate-500">
                Fetched directly from MongoDB MasterProducts collection.
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={masterSearch}
                onChange={(e) => setMasterSearch(e.target.value)}
                placeholder="Search name, brand, or barcode..."
                className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-xs outline-none"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {masterItems.map((item) => {
              const alreadyLinked = linkedMasterIds.has(item._id);
              const defaultRupees = ((item.defaultVariants[0]?.mrpPaise ?? 0) / 100).toString();
              return (
                <div
                  key={item._id}
                  className="rounded-2xl bg-white p-4 border border-slate-200 flex flex-col justify-between gap-3"
                >
                  <div className="flex gap-3">
                    {item.imageUrl && (
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        className="h-14 w-14 rounded-xl object-cover shrink-0"
                      />
                    )}
                    <div>
                      <div className="flex items-center justify-between text-[11px] text-slate-400 gap-2">
                        <span className="font-bold uppercase">{item.brand}</span>
                        {item.barcode && <span className="font-mono">#{item.barcode}</span>}
                      </div>
                      <h4 className="font-bold text-navy text-sm mt-0.5">{item.name}</h4>
                      <p className="text-xs text-slate-500 mt-1">
                        {item.defaultVariants
                          .map((v) => `${v.label} (${formatINR(v.mrpPaise)})`)
                          .join(', ')}
                      </p>
                    </div>
                  </div>

                  {alreadyLinked ? (
                    <span className="rounded-xl bg-emerald-50 border border-emerald-200 py-2 text-center text-xs font-bold text-emerald-700">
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
                        className="w-28 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs"
                      />
                      <button
                        onClick={() => linkMasterProduct(item)}
                        className="flex-1 rounded-xl bg-saffron py-1.5 text-xs font-bold text-white"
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

      {activeStore && section === 'ledger' && (
        <div className="rounded-2xl bg-white p-5 border border-slate-200 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-navy">Store Financial Ledger</h3>
            <div className="text-xs text-slate-500">
              Total Gross Sales:{' '}
              <span className="font-bold text-navy">
                {formatINR(activeStore.totalSalesPaise || 0)}
              </span>
            </div>
          </div>
          {ledger.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No completed order settlements yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {ledger.map((l) => (
                <div key={l._id} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold text-navy">{l.entryType.replace(/_/g, ' ')}</div>
                    <div className="text-slate-500">{l.note}</div>
                  </div>
                  <div
                    className={`font-extrabold ${
                      l.direction === 'credit' ? 'text-emerald-700' : 'text-rose-600'
                    }`}
                  >
                    {l.direction === 'credit' ? '+' : '-'}
                    {formatINR(l.amountPaise)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </DashboardLayout>
  );
}
