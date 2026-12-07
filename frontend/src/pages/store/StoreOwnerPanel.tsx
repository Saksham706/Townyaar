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
} from 'lucide-react';
import { apiFetch, formatINR } from '../../api/client';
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
    // ignore if browser blocks autoplay before user gesture
  }
}

export function StoreOwnerPanel() {
  const { user, cities, demoLogin, socket, showToast } = useApp();
  const [stores, setStores] = useState<Store[]>([]);
  const [activeStoreId, setActiveStoreId] = useState<string>('');
  const [tab, setTab] = useState<'orders' | 'inventory' | 'master' | 'ledger'>('orders');
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [masterItems, setMasterItems] = useState<MasterProduct[]>([]);
  const [masterSearch, setMasterSearch] = useState('');
  const [linkPriceMap, setLinkPriceMap] = useState<Record<string, string>>({});
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  // New store modal
  const [showNewStore, setShowNewStore] = useState(false);
  const [newStore, setNewStore] = useState({
    name: '',
    cityId: '',
    categoryId: '',
    phone: '9876543211',
    address: '',
    fssaiNumber: '',
    lat: 29.3948,
    lng: 79.1265,
  });

  // Custom product modal & CSV
  const [showAddCustom, setShowAddCustom] = useState(false);
  const [customProd, setCustomProd] = useState({
    name: '',
    brand: 'Local',
    variantLabel: '1 pc',
    mrpRupees: '50',
    priceRupees: '45',
    stock: '25',
  });
  const [csvText, setCsvText] = useState('');

  const isAllowed = user && ['store_owner', 'super_admin'].includes(user.role);

  useEffect(() => {
    apiFetch<{ categories: Category[] }>('/categories')
      .then((d) => {
        setCategories(d.categories);
        if (d.categories[0]) {
          setNewStore((s) => ({ ...s, categoryId: d.categories[0]._id }));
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
    if (!isAllowed) return;
    const d = await apiFetch<{ stores: Store[] }>('/stores/my-stores');
    setStores(d.stores);
    if (d.stores.length > 0 && !d.stores.some((s) => s._id === activeStoreId)) {
      setActiveStoreId(d.stores[0]._id);
    }
  }, [isAllowed, activeStoreId]);

  useEffect(() => {
    loadStores().catch(() => {});
  }, [loadStores]);

  const activeStore = stores.find((s) => s._id === activeStoreId) || null;

  const loadStoreData = useCallback(async () => {
    if (!isAllowed || !activeStoreId) return;
    const [oRes, pRes, lRes] = await Promise.all([
      apiFetch<{ orders: Order[] }>(`/orders?storeId=${activeStoreId}`),
      apiFetch<{ products: StoreProduct[] }>(`/products?storeId=${activeStoreId}`),
      apiFetch<{ entries: LedgerEntry[] }>(`/ledger?entityType=store&entityId=${activeStoreId}`),
    ]);
    setOrders(oRes.orders);
    setProducts(pRes.products);
    setLedger(lRes.entries);
  }, [isAllowed, activeStoreId]);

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
    if (tab === 'master') loadMasterCatalog().catch(() => {});
  }, [tab, loadMasterCatalog]);

  if (!isAllowed) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <div className="rounded-2xl bg-white p-8 text-center border border-slate-200 shadow-xs space-y-4">
          <StoreIcon className="w-12 h-12 text-saffron mx-auto" />
          <h2 className="text-xl font-extrabold text-navy">Store Owner Panel</h2>
          <p className="text-sm text-slate-600">
            Manage multiple stores across cities, link items from the Master Catalog, and track live orders.
          </p>
          <button
            onClick={() => demoLogin('store_owner')}
            className="rounded-xl bg-saffron px-5 py-2.5 text-sm font-bold text-white"
          >
            Login as Demo Store Owner (Ramesh Joshi — 5 Stores)
          </button>
        </div>
      </div>
    );
  }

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
    const defaultMrp = item.defaultVariants[0]?.mrpPaise ?? 5000;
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
          brand: customProd.brand,
          variants: [
            {
              label: customProd.variantLabel,
              mrpPaise: Math.round(Number(customProd.mrpRupees) * 100),
              pricePaise: Math.round(Number(customProd.priceRupees) * 100),
              stock: Number(customProd.stock),
              isAvailable: true,
            },
          ],
        }),
      });
      setShowAddCustom(false);
      setCustomProd({ name: '', brand: 'Local', variantLabel: '1 pc', mrpRupees: '50', priceRupees: '45', stock: '25' });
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
      await loadStoreData();
      showToast(`Imported ${res.imported} products into store!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'CSV import failed');
    }
  };

  const handleCreateStore = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ store: Store }>('/stores', {
        method: 'POST',
        body: JSON.stringify(newStore),
      });
      setStores((prev) => [res.store, ...prev]);
      setActiveStoreId(res.store._id);
      setShowNewStore(false);
      showToast('Store created! City Manager approval required before going live.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create store');
    }
  };

  const linkedMasterIds = new Set(products.map((p) => p.masterProductId).filter(Boolean));

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 space-y-6">
      {/* Header + Multi-Store Switcher */}
      <div className="rounded-2xl bg-white p-5 border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy text-white">
            <StoreIcon className="w-6 h-6 text-saffron" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <select
                value={activeStoreId}
                onChange={(e) => setActiveStoreId(e.target.value)}
                className="text-lg font-extrabold text-navy bg-slate-50 border border-slate-200 rounded-xl px-3 py-1 outline-none"
              >
                {stores.map((s) => {
                  const cityName = typeof s.cityId === 'object' ? s.cityId.name : '';
                  return (
                    <option key={s._id} value={s._id}>
                      {s.name} ({cityName})
                    </option>
                  );
                })}
              </select>
              {activeStore && (
                <button
                  onClick={toggleStoreOpen}
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    activeStore.isOpen
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-rose-100 text-rose-700'
                  }`}
                >
                  {activeStore.isOpen ? 'OPEN • Tap to Close' : 'CLOSED • Tap to Open'}
                </button>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Multi-Store Owner Account ({stores.length} stores) • Commission{' '}
              {activeStore?.commissionPercent ?? 10}% •{' '}
              {activeStore?.isApproved ? 'Approved' : 'Pending City Manager Approval'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {activeStore && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2 text-right">
              <div className="text-[11px] font-bold text-emerald-700 uppercase">Payable Balance</div>
              <div className="text-lg font-black text-emerald-900">
                {formatINR(activeStore.payableBalancePaise)}
              </div>
            </div>
          )}
          <button
            onClick={() => setShowNewStore(!showNewStore)}
            className="flex items-center gap-1.5 rounded-xl bg-navy px-4 py-2.5 text-xs font-bold text-white"
          >
            <Plus className="w-4 h-4" /> Add Branch Store
          </button>
        </div>
      </div>

      {showNewStore && (
        <form
          onSubmit={handleCreateStore}
          className="rounded-2xl bg-white p-5 border border-slate-200 space-y-4"
        >
          <h3 className="font-extrabold text-navy">Add Another Store Under Your Account</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              required
              placeholder="Store Name (e.g. Kashipur Mart)"
              value={newStore.name}
              onChange={(e) => setNewStore({ ...newStore, name: e.target.value })}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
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
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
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
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              {categories.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.icon} {c.name}
                </option>
              ))}
            </select>
            <input
              required
              placeholder="Full Shop Address"
              value={newStore.address}
              onChange={(e) => setNewStore({ ...newStore, address: e.target.value })}
              className="sm:col-span-2 rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              placeholder="FSSAI License (optional)"
              value={newStore.fssaiNumber}
              onChange={(e) => setNewStore({ ...newStore, fssaiNumber: e.target.value })}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <LeafletMapPicker
            lat={newStore.lat}
            lng={newStore.lng}
            onChange={(lat, lng) => setNewStore({ ...newStore, lat, lng })}
            height="180px"
          />
          <div className="flex gap-2">
            <button type="submit" className="rounded-xl bg-saffron px-5 py-2 text-xs font-bold text-white">
              Create Store
            </button>
            <button
              type="button"
              onClick={() => setShowNewStore(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'orders', label: `Live Orders (${orders.length})`, icon: Bell },
          { id: 'inventory', label: `Store Inventory (${products.length})`, icon: Package },
          { id: 'master', label: 'Master Catalog Linker', icon: Link2 },
          { id: 'ledger', label: 'Sales & Payout Ledger', icon: Wallet },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold border transition ${
                tab === t.id
                  ? 'bg-navy text-white border-navy'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-saffron'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {tab === 'orders' && (
        <div className="grid gap-4 md:grid-cols-2">
          {orders.length === 0 ? (
            <div className="md:col-span-2 rounded-2xl bg-white p-8 text-center border border-slate-200 text-sm text-slate-500">
              No orders for {activeStore?.name} yet.
            </div>
          ) : (
            orders.map((order) => {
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
                        You earn {formatINR(order.pricing.storeNetPaise)}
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
                          className="flex-1 flex items-center justify-center gap-1 rounded-xl bg-forest py-2 text-xs font-bold text-white"
                        >
                          <Check className="w-4 h-4" /> Accept Order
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
                        Start Packing / Preparing
                      </button>
                    )}
                    {['ACCEPTED', 'PREPARING'].includes(order.status) && (
                      <button
                        onClick={() => updateOrderStatus(order._id, 'READY_FOR_PICKUP')}
                        className="flex-1 rounded-xl bg-saffron py-2 text-xs font-bold text-white"
                      >
                        Mark Ready for Pickup
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'inventory' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-extrabold text-navy">
              {activeStore?.name} — Store Catalog ({products.length} items)
            </h3>
            <div className="flex gap-2">
              <button
                onClick={() => setTab('master')}
                className="rounded-xl bg-saffron px-3.5 py-2 text-xs font-bold text-white"
              >
                + Add from Master Catalog
              </button>
              <button
                onClick={() => setShowAddCustom(!showAddCustom)}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-navy"
              >
                + Custom Item
              </button>
            </div>
          </div>

          {showAddCustom && (
            <form
              onSubmit={handleCreateCustomProduct}
              className="rounded-2xl bg-white p-4 border border-slate-200 grid gap-3 sm:grid-cols-6"
            >
              <input
                required
                placeholder="Item name"
                value={customProd.name}
                onChange={(e) => setCustomProd({ ...customProd, name: e.target.value })}
                className="sm:col-span-2 rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                placeholder="Variant (e.g. 500g)"
                value={customProd.variantLabel}
                onChange={(e) => setCustomProd({ ...customProd, variantLabel: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                type="number"
                placeholder="MRP ₹"
                value={customProd.mrpRupees}
                onChange={(e) => setCustomProd({ ...customProd, mrpRupees: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                type="number"
                placeholder="Price ₹"
                value={customProd.priceRupees}
                onChange={(e) => setCustomProd({ ...customProd, priceRupees: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <button type="submit" className="rounded-xl bg-navy text-xs font-bold text-white py-2">
                Save Item
              </button>
            </form>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((p) => (
              <div
                key={p._id}
                className="rounded-2xl bg-white p-4 border border-slate-200 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">
                    {p.brand} {p.masterProductId ? '• Master Linked' : '• Store Custom'}
                  </div>
                  <div className="font-bold text-sm text-navy">{p.name}</div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    {p.variants.map((v) => `${v.label}: ${formatINR(v.pricePaise)}`).join(' | ')}
                  </div>
                </div>
                <button
                  onClick={() => toggleProductStock(p._id)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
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

          {/* Store Bulk CSV Upload */}
          <div className="rounded-2xl bg-white p-4 border border-slate-200 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-navy">
              <Upload className="w-4 h-4 text-saffron" /> Bulk Store Inventory CSV Upload
              (auto-links Master barcodes)
            </div>
            <textarea
              rows={3}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={`barcode,name,variant,mrp_rupees,selling_rupees,stock\n8901058000290,Maggi 2-Minute Masala Noodles,70 g,14,13,60`}
              className="w-full rounded-xl border border-slate-200 p-2.5 text-xs font-mono"
            />
            <button
              onClick={handleBulkStoreCsv}
              className="rounded-xl bg-navy px-4 py-2 text-xs font-bold text-white"
            >
              Import CSV to Store
            </button>
          </div>
        </div>
      )}

      {tab === 'master' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-white p-4 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-extrabold text-navy">
                Global Master Catalog — 1-Click Add to {activeStore?.name}
              </h3>
              <p className="text-xs text-slate-500">
                Reuse pre-built SKU names, brands, barcodes &amp; units. Just set your store price!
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
              const defaultRupees = ((item.defaultVariants[0]?.mrpPaise ?? 5000) / 100).toString();
              return (
                <div
                  key={item._id}
                  className="rounded-2xl bg-white p-4 border border-slate-200 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span className="font-bold uppercase">{item.brand}</span>
                      {item.barcode && <span className="font-mono">#{item.barcode}</span>}
                    </div>
                    <h4 className="font-bold text-navy text-sm mt-0.5">{item.name}</h4>
                    <p className="text-xs text-slate-500 mt-1">
                      Default: {item.defaultVariants.map((v) => `${v.label} (${formatINR(v.mrpPaise)})`).join(', ')}
                    </p>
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

      {tab === 'ledger' && (
        <div className="rounded-2xl bg-white p-5 border border-slate-200 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-navy">Store Financial Ledger</h3>
            <div className="text-xs text-slate-500">
              Total Gross Sales: <span className="font-bold text-navy">{formatINR(activeStore?.totalSalesPaise || 0)}</span>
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
    </div>
  );
}
