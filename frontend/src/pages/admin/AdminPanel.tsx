import React, { useCallback, useEffect, useState } from 'react';
import {
  Shield,
  BookOpen,
  MapPin,
  Store as StoreIcon,
  Users,
  Wallet,
  Plus,
  Upload,
  Trash2,
  Search,
} from 'lucide-react';
import { apiFetch, formatINR } from '../../api/client';
import { useApp } from '../../context/AppContext';
import {
  Category,
  City,
  LedgerEntry,
  MasterProduct,
  Store,
  User,
  UserRole,
} from '../../types';

interface PlatformAnalytics {
  totalOrders: number;
  deliveredOrders: number;
  activeOrders: number;
  gmvPaise: number;
  platformRevenuePaise: number;
  codOrders: number;
  onlineOrders: number;
  storesCount: number;
  ridersCount: number;
  masterProductsCount: number;
  citiesCount: number;
}

export function AdminPanel() {
  const { user, demoLogin, showToast } = useApp();
  const [tab, setTab] = useState<'master' | 'cities' | 'stores' | 'users' | 'ledger'>('master');
  const [analytics, setAnalytics] = useState<PlatformAnalytics | null>(null);
  const [masterItems, setMasterItems] = useState<MasterProduct[]>([]);
  const [masterSearch, setMasterSearch] = useState('');
  const [categories, setCategories] = useState<Category[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);

  // Master Product form
  const [newMaster, setNewMaster] = useState({
    name: '',
    brand: '',
    barcode: '',
    categoryId: '',
    defaultUnit: '500 g',
    mrpRupees: '90',
    description: '',
  });
  const [bulkCsv, setBulkCsv] = useState('');

  // City form
  const [newCity, setNewCity] = useState({
    name: '',
    state: 'Uttarakhand',
    lat: '29.3803',
    lng: '79.4636',
    deliveryRupees: '25',
    freeAboveRupees: '299',
    commissionPercent: '10',
    riderPayoutRupees: '25',
    cashLimitRupees: '2000',
  });

  // New User form
  const [newUser, setNewUser] = useState({
    phone: '',
    name: '',
    role: 'delivery_partner' as UserRole,
    cityId: '',
  });

  const isAllowed = user && user.role === 'super_admin';

  const loadAll = useCallback(async () => {
    if (!isAllowed) return;
    const [aRes, mRes, cRes, catRes, sRes, uRes, lRes] = await Promise.all([
      apiFetch<PlatformAnalytics>('/admin/analytics'),
      apiFetch<{ items: MasterProduct[] }>(
        `/master-catalog${masterSearch ? `?search=${encodeURIComponent(masterSearch)}` : ''}`
      ),
      apiFetch<{ cities: City[] }>('/cities'),
      apiFetch<{ categories: Category[] }>('/categories'),
      apiFetch<{ stores: Store[] }>('/stores?includeUnapproved=true'),
      apiFetch<{ users: User[] }>('/admin/users'),
      apiFetch<{ entries: LedgerEntry[] }>('/ledger'),
    ]);
    setAnalytics(aRes);
    setMasterItems(mRes.items);
    setCities(cRes.cities);
    setCategories(catRes.categories);
    setStores(sRes.stores);
    setUsers(uRes.users);
    setLedger(lRes.entries);
    if (catRes.categories[0] && !newMaster.categoryId) {
      setNewMaster((p) => ({ ...p, categoryId: catRes.categories[0]._id }));
    }
    if (cRes.cities[0] && !newUser.cityId) {
      setNewUser((p) => ({ ...p, cityId: cRes.cities[0]._id }));
    }
  }, [isAllowed, masterSearch, newMaster.categoryId, newUser.cityId]);

  useEffect(() => {
    loadAll().catch(() => {});
  }, [loadAll]);

  if (!isAllowed) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <div className="rounded-2xl bg-white p-8 text-center border border-slate-200 shadow-xs space-y-4">
          <Shield className="w-12 h-12 text-saffron mx-auto" />
          <h2 className="text-xl font-extrabold text-navy">Super Admin &amp; Master Catalog Panel</h2>
          <p className="text-sm text-slate-600">
            Manage multi-city expansion, the global Master Catalog (CRUD + CSV Bulk Import), store payouts, user roles, and the central ledger.
          </p>
          <button
            onClick={() => demoLogin('super_admin')}
            className="rounded-xl bg-saffron px-5 py-2.5 text-sm font-bold text-white"
          >
            Login as Demo Super Admin (Saksham)
          </button>
        </div>
      </div>
    );
  }

  const handleCreateMaster = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/master-catalog', {
        method: 'POST',
        body: JSON.stringify({
          name: newMaster.name,
          brand: newMaster.brand || 'Generic',
          barcode: newMaster.barcode || undefined,
          categoryId: newMaster.categoryId,
          defaultUnit: newMaster.defaultUnit,
          description: newMaster.description,
          defaultVariants: [
            {
              label: newMaster.defaultUnit,
              mrpPaise: Math.round(Number(newMaster.mrpRupees) * 100),
            },
          ],
        }),
      });
      setNewMaster({
        ...newMaster,
        name: '',
        brand: '',
        barcode: '',
        description: '',
      });
      await loadAll();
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
        {
          method: 'POST',
          body: JSON.stringify({ csvText: bulkCsv }),
        }
      );
      setBulkCsv('');
      await loadAll();
      showToast(`Master Catalog CSV: ${res.createdCount} created, ${res.updatedCount} updated`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'CSV import failed');
    }
  };

  const handleDeleteMaster = async (id: string) => {
    await apiFetch(`/master-catalog/${id}`, { method: 'DELETE' });
    await loadAll();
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
          center: { lat: Number(newCity.lat), lng: Number(newCity.lng) },
          defaultDeliveryFeePaise: Math.round(Number(newCity.deliveryRupees) * 100),
          freeDeliveryAbovePaise: Math.round(Number(newCity.freeAboveRupees) * 100),
          defaultCommissionPercent: Number(newCity.commissionPercent),
          defaultRiderPayoutPaise: Math.round(Number(newCity.riderPayoutRupees) * 100),
          riderCashLimitPaise: Math.round(Number(newCity.cashLimitRupees) * 100),
        }),
      });
      setNewCity({ ...newCity, name: '' });
      await loadAll();
      showToast('New city launched!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create city');
    }
  };

  const handleSettleStore = async (store: Store) => {
    if (store.payableBalancePaise <= 0) return;
    await apiFetch('/ledger/store-payout', {
      method: 'POST',
      body: JSON.stringify({ storeId: store._id, amountPaise: store.payableBalancePaise }),
    });
    await loadAll();
    showToast(`Settled ${formatINR(store.payableBalancePaise)} payout to ${store.name}`);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/admin/users', {
        method: 'POST',
        body: JSON.stringify(newUser),
      });
      setNewUser({ ...newUser, phone: '', name: '' });
      await loadAll();
      showToast('User created');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create user');
    }
  };

  const handleRoleChange = async (userId: string, role: UserRole) => {
    await apiFetch(`/admin/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    });
    await loadAll();
    showToast('Role updated');
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-navy">TownYaar Super Admin Command Center</h1>
        <p className="text-sm text-slate-500">
          Multi-city infrastructure, Global Master Catalog, Store Settlements &amp; Central Ledger
        </p>
      </div>

      {analytics && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-2xl bg-white p-4 border border-slate-200">
            <div className="text-xs font-bold text-slate-500">Platform GMV</div>
            <div className="text-xl font-black text-navy mt-1">{formatINR(analytics.gmvPaise)}</div>
          </div>
          <div className="rounded-2xl bg-white p-4 border border-slate-200">
            <div className="text-xs font-bold text-slate-500">Platform Revenue</div>
            <div className="text-xl font-black text-forest mt-1">
              {formatINR(analytics.platformRevenuePaise)}
            </div>
          </div>
          <div className="rounded-2xl bg-white p-4 border border-slate-200">
            <div className="text-xs font-bold text-slate-500">Master Catalog SKUs</div>
            <div className="text-xl font-black text-saffron mt-1">
              {analytics.masterProductsCount}
            </div>
          </div>
          <div className="rounded-2xl bg-white p-4 border border-slate-200">
            <div className="text-xs font-bold text-slate-500">Cities / Stores</div>
            <div className="text-xl font-black text-navy mt-1">
              {analytics.citiesCount} / {analytics.storesCount}
            </div>
          </div>
          <div className="rounded-2xl bg-white p-4 border border-slate-200">
            <div className="text-xs font-bold text-slate-500">Delivered (COD / Online)</div>
            <div className="text-xl font-black text-navy mt-1">
              {analytics.deliveredOrders} ({analytics.codOrders}/{analytics.onlineOrders})
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'master', label: `Master Catalog (${masterItems.length})`, icon: BookOpen },
          { id: 'cities', label: `Cities & Pricing (${cities.length})`, icon: MapPin },
          { id: 'stores', label: `Stores & Payouts (${stores.length})`, icon: StoreIcon },
          { id: 'users', label: `Users & Roles (${users.length})`, icon: Users },
          { id: 'ledger', label: `Central Ledger (${ledger.length})`, icon: Wallet },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold border ${
                tab === t.id
                  ? 'bg-navy text-white border-navy'
                  : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              <Icon className="w-4 h-4" /> {t.label}
            </button>
          );
        })}
      </div>

      {/* MASTER CATALOG TAB */}
      {tab === 'master' && (
        <div className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-2">
            {/* Add Single Master SKU */}
            <form
              onSubmit={handleCreateMaster}
              className="rounded-2xl bg-white p-5 border border-slate-200 space-y-3"
            >
              <h3 className="font-extrabold text-navy flex items-center gap-2 text-sm">
                <Plus className="w-4 h-4 text-saffron" /> Add Global Master Catalog SKU
              </h3>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <input
                  required
                  placeholder="Product Name (e.g. Amul Gold Milk)"
                  value={newMaster.name}
                  onChange={(e) => setNewMaster({ ...newMaster, name: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <input
                  placeholder="Brand (e.g. Amul)"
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
                  placeholder="Default Unit (e.g. 500 ml)"
                  value={newMaster.defaultUnit}
                  onChange={(e) => setNewMaster({ ...newMaster, defaultUnit: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <input
                  type="number"
                  placeholder="Default MRP ₹"
                  value={newMaster.mrpRupees}
                  onChange={(e) => setNewMaster({ ...newMaster, mrpRupees: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <button
                type="submit"
                className="rounded-xl bg-saffron px-4 py-2 text-xs font-bold text-white"
              >
                Save to Master Catalog
              </button>
            </form>

            {/* Bulk CSV Import */}
            <div className="rounded-2xl bg-white p-5 border border-slate-200 space-y-3">
              <h3 className="font-extrabold text-navy flex items-center gap-2 text-sm">
                <Upload className="w-4 h-4 text-forest" /> Bulk Master Catalog CSV Import
              </h3>
              <textarea
                rows={4}
                value={bulkCsv}
                onChange={(e) => setBulkCsv(e.target.value)}
                placeholder={`barcode,name,brand,category,variant,mrp_rupees\n8901491101837,Lays Classic Salted,Lays,grocery,50 g,20\n8901063010116,Britannia Good Day,Britannia,grocery,100 g,25`}
                className="w-full rounded-xl border border-slate-200 p-2.5 text-xs font-mono"
              />
              <button
                onClick={handleBulkMasterCsv}
                className="rounded-xl bg-navy px-4 py-2 text-xs font-bold text-white"
              >
                Run Bulk CSV Import
              </button>
            </div>
          </div>

          <div className="rounded-2xl bg-white p-5 border border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-extrabold text-navy">Global Master Catalog Library</h3>
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={masterSearch}
                  onChange={(e) => setMasterSearch(e.target.value)}
                  placeholder="Search SKU or barcode..."
                  className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {masterItems.map((m) => {
                const cat = typeof m.categoryId === 'object' ? m.categoryId : null;
                return (
                  <div
                    key={m._id}
                    className="rounded-xl border border-slate-200 p-3.5 flex items-start justify-between gap-2"
                  >
                    <div>
                      <div className="text-[10px] font-bold uppercase text-slate-400">
                        {cat?.icon} {m.brand} {m.barcode ? `• #${m.barcode}` : ''}
                      </div>
                      <div className="font-bold text-sm text-navy">{m.name}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {m.defaultVariants.map((v) => `${v.label}: ${formatINR(v.mrpPaise)}`).join(' | ')}
                      </div>
                    </div>
                    <button
                      onClick={() => handleDeleteMaster(m._id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* CITIES TAB */}
      {tab === 'cities' && (
        <div className="grid gap-5 lg:grid-cols-12">
          <form
            onSubmit={handleCreateCity}
            className="lg:col-span-4 rounded-2xl bg-white p-5 border border-slate-200 space-y-3 h-fit"
          >
            <h3 className="font-extrabold text-navy text-sm">Launch New Town / City</h3>
            <input
              required
              placeholder="City Name (e.g. Nainital)"
              value={newCity.name}
              onChange={(e) => setNewCity({ ...newCity, name: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="Lat"
                value={newCity.lat}
                onChange={(e) => setNewCity({ ...newCity, lat: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                placeholder="Lng"
                value={newCity.lng}
                onChange={(e) => setNewCity({ ...newCity, lng: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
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
            <button type="submit" className="w-full rounded-xl bg-saffron py-2 text-xs font-bold text-white">
              Add City
            </button>
          </form>

          <div className="lg:col-span-8 grid gap-3 sm:grid-cols-2">
            {cities.map((c) => (
              <div key={c._id} className="rounded-2xl bg-white p-4 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="font-extrabold text-navy">{c.name}, {c.state}</h4>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                    Active
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-xs text-slate-600">
                  <div>Delivery Fee: <span className="font-bold">{formatINR(c.defaultDeliveryFeePaise)}</span></div>
                  <div>Free Above: <span className="font-bold">{formatINR(c.freeDeliveryAbovePaise)}</span></div>
                  <div>Rider Payout: <span className="font-bold">{formatINR(c.defaultRiderPayoutPaise)}</span></div>
                  <div>Rider Cash Limit: <span className="font-bold">{formatINR(c.riderCashLimitPaise)}</span></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* STORES & SETTLEMENTS TAB */}
      {tab === 'stores' && (
        <div className="grid gap-4 md:grid-cols-2">
          {stores.map((s) => {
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
                    Payable Balance: {formatINR(s.payableBalancePaise)} (Gross Sales {formatINR(s.totalSalesPaise)})
                  </p>
                </div>
                <button
                  disabled={s.payableBalancePaise <= 0}
                  onClick={() => handleSettleStore(s)}
                  className="rounded-xl bg-forest px-3.5 py-2 text-xs font-bold text-white disabled:opacity-40"
                >
                  Settle Payout
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* USERS & ROLES TAB */}
      {tab === 'users' && (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateUser}
            className="rounded-2xl bg-white p-4 border border-slate-200 grid gap-3 sm:grid-cols-5"
          >
            <input
              required
              maxLength={10}
              placeholder="10-digit Mobile"
              value={newUser.phone}
              onChange={(e) => setNewUser({ ...newUser, phone: e.target.value })}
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
              onChange={(e) => setNewUser({ ...newUser, role: e.target.value as UserRole })}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
            >
              <option value="customer">Customer</option>
              <option value="store_owner">Store Owner</option>
              <option value="delivery_partner">Delivery Partner</option>
              <option value="city_manager">City Manager</option>
              <option value="super_admin">Super Admin</option>
            </select>
            <select
              value={newUser.cityId}
              onChange={(e) => setNewUser({ ...newUser, cityId: e.target.value })}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
            >
              {cities.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>
            <button type="submit" className="rounded-xl bg-navy text-xs font-bold text-white py-2">
              + Create Staff / User
            </button>
          </form>

          <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-100">
            {users.map((u) => {
              const city = typeof u.cityId === 'object' && u.cityId ? u.cityId.name : 'Global';
              return (
                <div key={u._id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-bold text-navy">{u.name}</span>{' '}
                    <span className="text-slate-500">(+91 {u.phone})</span>
                    <span className="ml-2 rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold">
                      {city}
                    </span>
                  </div>
                  <select
                    value={u.role}
                    onChange={(e) => handleRoleChange(u._id, e.target.value as UserRole)}
                    className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold"
                  >
                    <option value="customer">customer</option>
                    <option value="store_owner">store_owner</option>
                    <option value="delivery_partner">delivery_partner</option>
                    <option value="city_manager">city_manager</option>
                    <option value="super_admin">super_admin</option>
                  </select>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* CENTRAL LEDGER TAB */}
      {tab === 'ledger' && (
        <div className="rounded-2xl bg-white p-5 border border-slate-200 divide-y divide-slate-100">
          {ledger.map((l) => (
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
          ))}
        </div>
      )}
    </div>
  );
}
