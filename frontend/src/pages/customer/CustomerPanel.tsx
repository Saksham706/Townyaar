import React, { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search,
  Star,
  Clock,
  MapPin,
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  CheckCircle2,
  Package,
  CreditCard,
  Banknote,
  QrCode,
  ArrowLeft,
} from 'lucide-react';
import { apiFetch, formatINR } from '../../api/client';
import { useApp } from '../../context/AppContext';
import { Address, Category, Order, Store, StoreProduct } from '../../types';
import { LeafletMapPicker } from '../../components/LeafletMapPicker';
import { StatusBadge } from '../../components/StatusBadge';

export function CustomerPanel() {
  const {
    user,
    cities,
    selectedCity,
    platformConfig,
    integrations,
    cartStore,
    cartItems,
    addToCart,
    updateCartQty,
    clearCart,
    socket,
    showToast,
  } = useApp();
  const navigate = useNavigate();

  const [tab, setTab] = useState<'browse' | 'orders'>('browse');
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [search, setSearch] = useState('');
  const [stores, setStores] = useState<Store[]>([]);
  const [activeStore, setActiveStore] = useState<Store | null>(null);
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [selectedVariantMap, setSelectedVariantMap] = useState<Record<string, string>>({});
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('');
  const [showNewAddress, setShowNewAddress] = useState(false);
  const [newAddrLabel, setNewAddrLabel] = useState('Home');
  const [newAddrText, setNewAddrText] = useState('');
  const [newAddrLandmark, setNewAddrLandmark] = useState('');
  const [pinLat, setPinLat] = useState<number | null>(null);
  const [pinLng, setPinLng] = useState<number | null>(null);
  const [customNote, setCustomNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'upi_on_delivery' | 'online'>('cod');
  const [placingOrder, setPlacingOrder] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]);
  const [reviewDraft, setReviewDraft] = useState<Record<string, { rating: number; comment: string }>>({});

  const currency = platformConfig?.defaultCurrencySymbol || '₹';

  useEffect(() => {
    if (selectedCity) {
      setPinLat(selectedCity.center.lat);
      setPinLng(selectedCity.center.lng);
      setActiveStore(null);
    }
  }, [selectedCity]);

  useEffect(() => {
    apiFetch<{ categories: Category[] }>('/categories')
      .then((d) => setCategories(d.categories.filter((c) => c.isActive)))
      .catch(() => setCategories([]));
  }, []);

  const loadStores = useCallback(async () => {
    if (!selectedCity) {
      setStores([]);
      return;
    }
    const params = new URLSearchParams({ cityId: selectedCity._id });
    if (selectedCategory) params.set('categoryId', selectedCategory);
    if (search.trim()) params.set('search', search.trim());
    const activeAddr = addresses.find((a) => a._id === selectedAddressId);
    if (activeAddr) {
      params.set('lat', String(activeAddr.location.lat));
      params.set('lng', String(activeAddr.location.lng));
    }
    const data = await apiFetch<{ stores: Store[] }>(`/stores?${params.toString()}`);
    setStores(data.stores);
  }, [selectedCity, selectedCategory, search, addresses, selectedAddressId]);

  useEffect(() => {
    loadStores().catch(() => {});
  }, [loadStores]);

  const loadAddresses = useCallback(async () => {
    if (!user || !selectedCity) {
      setAddresses([]);
      return;
    }
    try {
      const d = await apiFetch<{ addresses: Address[] }>(`/addresses?cityId=${selectedCity._id}`);
      setAddresses(d.addresses);
      if (d.addresses.length > 0 && !d.addresses.some((a) => a._id === selectedAddressId)) {
        setSelectedAddressId(d.addresses[0]._id);
      }
    } catch {
      setAddresses([]);
    }
  }, [user, selectedCity, selectedAddressId]);

  useEffect(() => {
    loadAddresses();
  }, [loadAddresses]);

  const loadOrders = useCallback(async () => {
    if (!user) {
      setOrders([]);
      return;
    }
    try {
      const d = await apiFetch<{ orders: Order[] }>('/orders');
      setOrders(d.orders);
    } catch {
      setOrders([]);
    }
  }, [user]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    if (!socket) return;
    const refresh = () => loadOrders();
    socket.on('order:updated', refresh);
    socket.on('rider:assigned', refresh);
    return () => {
      socket.off('order:updated', refresh);
      socket.off('rider:assigned', refresh);
    };
  }, [socket, loadOrders]);

  const openStore = async (store: Store) => {
    setActiveStore(store);
    const data = await apiFetch<{ products: StoreProduct[] }>(`/products?storeId=${store._id}`);
    setProducts(data.products);
    const vMap: Record<string, string> = {};
    data.products.forEach((p) => {
      if (p.variants.length > 0) vMap[p._id] = p.variants[0]._id;
    });
    setSelectedVariantMap(vMap);
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return navigate('/login');
    if (!selectedCity || pinLat === null || pinLng === null) return;
    try {
      const res = await apiFetch<{ address: Address }>('/addresses', {
        method: 'POST',
        body: JSON.stringify({
          cityId: selectedCity._id,
          label: newAddrLabel,
          fullAddress: newAddrText,
          landmark: newAddrLandmark,
          lat: pinLat,
          lng: pinLng,
          isDefault: true,
        }),
      });
      setAddresses((prev) => [res.address, ...prev]);
      setSelectedAddressId(res.address._id);
      setShowNewAddress(false);
      setNewAddrText('');
      setNewAddrLandmark('');
      showToast('Delivery address saved to MongoDB');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save address');
    }
  };

  const itemsTotalPaise = cartItems.reduce((sum, i) => sum + i.unitPricePaise * i.quantity, 0);
  const deliveryFeePaise =
    cartItems.length === 0 || !selectedCity
      ? 0
      : itemsTotalPaise >= selectedCity.freeDeliveryAbovePaise
        ? 0
        : selectedCity.defaultDeliveryFeePaise;
  const grandTotalPaise = itemsTotalPaise + deliveryFeePaise;

  const handlePlaceOrder = async () => {
    if (!user) return navigate('/login');
    if (!cartStore || cartItems.length === 0) return;

    const chosenAddr = addresses.find((a) => a._id === selectedAddressId);
    if (!chosenAddr) {
      setShowNewAddress(true);
      showToast('Please save a delivery address with map pin first');
      return;
    }

    if (paymentMethod === 'online' && !integrations?.razorpayConfigured) {
      showToast('Online payment is not configured on backend yet. Choose COD or Doorstep UPI.');
      return;
    }

    setPlacingOrder(true);
    try {
      const res = await apiFetch<{ order: Order }>('/orders', {
        method: 'POST',
        body: JSON.stringify({
          storeId: cartStore._id,
          items: cartItems.map((i) => ({
            storeProductId: i.storeProductId,
            variantId: i.variantId,
            quantity: i.quantity,
          })),
          customNote,
          paymentMethod,
          deliveryAddress: {
            label: chosenAddr.label,
            fullAddress: chosenAddr.fullAddress,
            landmark: chosenAddr.landmark,
            lat: chosenAddr.location.lat,
            lng: chosenAddr.location.lng,
          },
        }),
      });

      clearCart();
      setCustomNote('');
      setOrders((prev) => [res.order, ...prev]);
      setTab('orders');
      showToast(`Order ${res.order.orderNumber} placed!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Checkout failed');
    } finally {
      setPlacingOrder(false);
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    try {
      const res = await apiFetch<{ order: Order }>(`/orders/${orderId}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Cancelled by customer' }),
      });
      setOrders((prev) => prev.map((o) => (o._id === orderId ? res.order : o)));
      showToast('Order cancelled');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cancel failed');
    }
  };

  const handleSubmitReview = async (orderId: string) => {
    const draft = reviewDraft[orderId] || { rating: 5, comment: '' };
    try {
      const res = await apiFetch<{ order: Order }>(`/orders/${orderId}/review`, {
        method: 'POST',
        body: JSON.stringify(draft),
      });
      setOrders((prev) => prev.map((o) => (o._id === orderId ? res.order : o)));
      showToast('Thank you for your review!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Review failed');
    }
  };

  if (cities.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-14">
        <div className="rounded-2xl bg-white p-8 text-center border border-slate-200 shadow-xs space-y-3">
          <MapPin className="w-10 h-10 text-saffron mx-auto" />
          <h2 className="text-xl font-extrabold text-navy">No Cities Launched Yet</h2>
          <p className="text-sm text-slate-600">
            The MongoDB database currently has no active cities. Sign in as Super Admin to create your first city, categories, and stores.
          </p>
          <Link
            to="/superadmin/login"
            className="inline-block rounded-xl bg-navy px-5 py-2.5 text-xs font-bold text-white"
          >
            Super Admin Setup
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      {/* Top Customer Sub-Nav */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-navy">
            {selectedCity ? `Explore ${selectedCity.name}` : 'Local Marketplace'}
          </h1>
          <p className="text-sm text-slate-500">
            Order from local businesses • Delivered by {platformConfig?.brandName || 'TownYaar'} riders
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-xl bg-white p-1 border border-slate-200 shadow-xs">
          <button
            onClick={() => setTab('browse')}
            className={`rounded-lg px-4 py-1.5 text-xs font-bold transition ${
              tab === 'browse' ? 'bg-navy text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Browse Stores
          </button>
          <button
            onClick={() => setTab('orders')}
            className={`rounded-lg px-4 py-1.5 text-xs font-bold transition ${
              tab === 'orders' ? 'bg-navy text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            My Orders ({orders.length})
          </button>
        </div>
      </div>

      {tab === 'orders' ? (
        <div className="space-y-4">
          {!user ? (
            <div className="rounded-2xl bg-white p-8 text-center border border-slate-200">
              <p className="text-sm text-slate-600 mb-3">
                Sign in with your mobile number to view your orders.
              </p>
              <Link
                to="/login"
                className="inline-block rounded-xl bg-saffron px-5 py-2 text-sm font-bold text-white"
              >
                Login with OTP
              </Link>
            </div>
          ) : orders.length === 0 ? (
            <div className="rounded-2xl bg-white p-8 text-center border border-slate-200">
              <Package className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <p className="font-semibold text-slate-700">No orders yet</p>
              <button
                onClick={() => setTab('browse')}
                className="mt-3 rounded-xl bg-navy px-4 py-2 text-xs font-bold text-white"
              >
                Start Shopping
              </button>
            </div>
          ) : (
            orders.map((order) => {
              const storeObj = typeof order.storeId === 'object' ? order.storeId : null;
              const riderObj =
                order.deliveryPartnerId && typeof order.deliveryPartnerId === 'object'
                  ? order.deliveryPartnerId
                  : null;
              return (
                <div
                  key={order._id}
                  className="rounded-2xl bg-white p-5 border border-slate-200 shadow-xs space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-navy">{order.orderNumber}</span>
                        <StatusBadge status={order.status} />
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold uppercase text-slate-600">
                          {order.paymentMethod.replace(/_/g, ' ')} • {order.paymentStatus.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        {storeObj?.name} • {new Date(order.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-extrabold text-navy">
                        {formatINR(order.pricing.grandTotalPaise, currency)}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Items {formatINR(order.pricing.itemsTotalPaise, currency)} + Delivery{' '}
                        {formatINR(order.pricing.deliveryFeePaise, currency)}
                      </div>
                    </div>
                  </div>

                  {!['DELIVERED', 'CANCELLED', 'REJECTED'].includes(order.status) && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-orange-50 border border-orange-200 px-4 py-3">
                      <div>
                        <p className="text-xs font-bold text-saffron uppercase">
                          Share Delivery OTP with Rider
                        </p>
                        <p className="text-xs text-slate-600">
                          {riderObj
                            ? `Rider assigned: ${riderObj.name} (+91 ${riderObj.phone})`
                            : 'Waiting for delivery partner assignment'}
                        </p>
                      </div>
                      <div className="rounded-xl bg-white px-4 py-1.5 border border-orange-300 text-xl font-black tracking-widest text-navy">
                        {order.deliveryOtp}
                      </div>
                    </div>
                  )}

                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="space-y-1.5">
                      <p className="text-xs font-bold text-slate-500 uppercase">Items</p>
                      {order.items.map((item, idx) => (
                        <div key={idx} className="flex justify-between text-xs text-slate-700">
                          <span>
                            {item.quantity}x {item.name} ({item.variantLabel})
                          </span>
                          <span className="font-semibold">
                            {formatINR(item.lineTotalPaise, currency)}
                          </span>
                        </div>
                      ))}
                      {order.customNote && (
                        <p className="text-xs italic text-slate-500 pt-1">Note: {order.customNote}</p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-xs font-bold text-slate-500 uppercase">Delivery Address</p>
                      <p className="text-xs text-slate-700">
                        <span className="font-semibold">{order.deliveryAddress.label}:</span>{' '}
                        {order.deliveryAddress.fullAddress}
                      </p>
                      {order.deliveryAddress.landmark && (
                        <p className="text-xs text-slate-500">
                          Landmark: {order.deliveryAddress.landmark} ({order.deliveryAddress.distanceKm} km)
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    {!['OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED', 'REJECTED'].includes(order.status) && (
                      <button
                        onClick={() => handleCancelOrder(order._id)}
                        className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                      >
                        Cancel Order
                      </button>
                    )}

                    {order.status === 'DELIVERED' && !order.review?.rating && (
                      <div className="flex flex-wrap items-center gap-2 w-full">
                        <select
                          value={reviewDraft[order._id]?.rating ?? 5}
                          onChange={(e) =>
                            setReviewDraft((p) => ({
                              ...p,
                              [order._id]: {
                                rating: Number(e.target.value),
                                comment: p[order._id]?.comment || '',
                              },
                            }))
                          }
                          className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-semibold"
                        >
                          {[5, 4, 3, 2, 1].map((r) => (
                            <option key={r} value={r}>
                              {r} ★
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          placeholder="Leave a quick review..."
                          value={reviewDraft[order._id]?.comment ?? ''}
                          onChange={(e) =>
                            setReviewDraft((p) => ({
                              ...p,
                              [order._id]: {
                                rating: p[order._id]?.rating ?? 5,
                                comment: e.target.value,
                              },
                            }))
                          }
                          className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs outline-none"
                        />
                        <button
                          onClick={() => handleSubmitReview(order._id)}
                          className="rounded-lg bg-forest px-3 py-1.5 text-xs font-bold text-white"
                        >
                          Submit Review
                        </button>
                      </div>
                    )}

                    {order.review?.rating && (
                      <div className="flex items-center gap-1.5 text-xs text-emerald-700 font-semibold">
                        <CheckCircle2 className="w-4 h-4" />
                        Rated {order.review.rating}/5 {order.review.comment ? `— "${order.review.comment}"` : ''}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left Column */}
          <div className="lg:col-span-8 space-y-5">
            {!activeStore ? (
              <>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={`Search stores in ${selectedCity?.name || 'your town'}...`}
                    className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 py-2.5 text-sm outline-none focus:border-saffron"
                  />
                </div>

                <div className="flex gap-2 overflow-x-auto pb-1">
                  <button
                    onClick={() => setSelectedCategory('')}
                    className={`whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-bold border transition ${
                      selectedCategory === ''
                        ? 'bg-navy text-white border-navy'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-saffron'
                    }`}
                  >
                    All Stores
                  </button>
                  {categories.map((c) => (
                    <button
                      key={c._id}
                      onClick={() => setSelectedCategory(c._id)}
                      className={`whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-bold border transition ${
                        selectedCategory === c._id
                          ? 'bg-navy text-white border-navy'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-saffron'
                      }`}
                    >
                      {c.icon} {c.name}
                    </button>
                  ))}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  {stores.length === 0 ? (
                    <div className="sm:col-span-2 rounded-2xl bg-white p-8 text-center border border-slate-200 text-sm text-slate-500">
                      No approved stores found in {selectedCity?.name} for this filter.
                    </div>
                  ) : (
                    stores.map((store) => {
                      const cat = typeof store.categoryId === 'object' ? store.categoryId : null;
                      return (
                        <button
                          key={store._id}
                          onClick={() => openStore(store)}
                          className="text-left rounded-2xl bg-white p-4 border border-slate-200 shadow-xs hover:border-saffron hover:shadow-md transition flex flex-col justify-between gap-3"
                        >
                          <div className="space-y-2">
                            {store.imageUrl && (
                              <img
                                src={store.imageUrl}
                                alt={store.name}
                                className="h-32 w-full rounded-xl object-cover"
                              />
                            )}
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                {cat && (
                                  <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 mb-1.5">
                                    {cat.icon} {cat.name}
                                  </span>
                                )}
                                <h3 className="font-extrabold text-navy text-base">{store.name}</h3>
                              </div>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                                  store.isOpen
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : 'bg-rose-100 text-rose-700'
                                }`}
                              >
                                {store.isOpen ? 'OPEN' : 'CLOSED'}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 line-clamp-2">
                              {store.description}
                            </p>
                          </div>

                          <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-600">
                            <span className="flex items-center gap-1 font-semibold text-amber-600">
                              <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                              {store.ratingAvg} ({store.ratingCount})
                            </span>
                            <span className="flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-slate-400" />
                              ~{store.avgPrepMinutes} min prep
                            </span>
                            <span className="flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 text-saffron" />
                              {store.distanceKm !== null && store.distanceKm !== undefined
                                ? `${store.distanceKm} km`
                                : `${store.deliveryRadiusKm} km radius`}
                            </span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </>
            ) : (
              <div className="space-y-4">
                <div className="rounded-2xl bg-white p-4 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => setActiveStore(null)}
                      className="rounded-xl border border-slate-200 p-2 hover:bg-slate-100"
                    >
                      <ArrowLeft className="w-4 h-4 text-navy" />
                    </button>
                    <div>
                      <h2 className="text-lg font-extrabold text-navy">{activeStore.name}</h2>
                      <p className="text-xs text-slate-500">{activeStore.address}</p>
                    </div>
                  </div>
                  <div className="text-right text-xs">
                    <span className="font-bold text-amber-600">★ {activeStore.ratingAvg}</span>
                    <div className="text-slate-500">Prep ~{activeStore.avgPrepMinutes} min</div>
                  </div>
                </div>

                {products.length === 0 ? (
                  <div className="rounded-2xl bg-white p-8 text-center border border-slate-200 text-sm text-slate-500">
                    This store has not added products yet.
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {products.map((prod) => {
                      const chosenVariantId =
                        selectedVariantMap[prod._id] || prod.variants[0]?._id;
                      const variant =
                        prod.variants.find((v) => v._id === chosenVariantId) || prod.variants[0];
                      if (!variant) return null;

                      const inCart = cartItems.find(
                        (c) => c.storeProductId === prod._id && c.variantId === variant._id
                      );

                      return (
                        <div
                          key={prod._id}
                          className={`rounded-2xl bg-white p-4 border border-slate-200 flex flex-col justify-between gap-3 ${
                            !prod.isAvailable ? 'opacity-60' : ''
                          }`}
                        >
                          <div className="flex gap-3">
                            {prod.imageUrl && (
                              <img
                                src={prod.imageUrl}
                                alt={prod.name}
                                className="h-16 w-16 rounded-xl object-cover shrink-0 border border-slate-100"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <span className="text-[11px] font-semibold text-slate-400 uppercase">
                                    {prod.brand}
                                  </span>
                                  <h4 className="font-bold text-navy text-sm">{prod.name}</h4>
                                </div>
                                {!prod.isAvailable && (
                                  <span className="rounded-md bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                                    OUT OF STOCK
                                  </span>
                                )}
                              </div>
                              {prod.description && (
                                <p className="text-xs text-slate-500 mt-1">{prod.description}</p>
                              )}
                            </div>
                          </div>

                          <div className="space-y-2.5">
                            {prod.variants.length > 1 ? (
                              <select
                                value={variant._id}
                                onChange={(e) =>
                                  setSelectedVariantMap((m) => ({
                                    ...m,
                                    [prod._id]: e.target.value,
                                  }))
                                }
                                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                              >
                                {prod.variants.map((v) => (
                                  <option key={v._id} value={v._id}>
                                    {v.label} — {formatINR(v.pricePaise, currency)}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <div className="text-xs font-medium text-slate-500">{variant.label}</div>
                            )}

                            <div className="flex items-center justify-between">
                              <div>
                                <span className="text-base font-extrabold text-navy">
                                  {formatINR(variant.pricePaise, currency)}
                                </span>
                                {variant.mrpPaise > variant.pricePaise && (
                                  <span className="ml-1.5 text-xs text-slate-400 line-through">
                                    {formatINR(variant.mrpPaise, currency)}
                                  </span>
                                )}
                              </div>

                              {!prod.isAvailable || !activeStore.isOpen ? (
                                <span className="text-xs font-semibold text-slate-400">
                                  Unavailable
                                </span>
                              ) : inCart ? (
                                <div className="flex items-center gap-2 rounded-xl bg-navy px-2 py-1 text-white">
                                  <button
                                    onClick={() => updateCartQty(prod._id, variant._id, -1)}
                                    className="p-1 hover:text-saffron"
                                  >
                                    <Minus className="w-3.5 h-3.5" />
                                  </button>
                                  <span className="text-xs font-bold min-w-4 text-center">
                                    {inCart.quantity}
                                  </span>
                                  <button
                                    onClick={() => updateCartQty(prod._id, variant._id, 1)}
                                    className="p-1 hover:text-saffron"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  onClick={() =>
                                    addToCart(activeStore, {
                                      storeProductId: prod._id,
                                      variantId: variant._id,
                                      name: prod.name,
                                      variantLabel: variant.label,
                                      unitPricePaise: variant.pricePaise,
                                      imageUrl: prod.imageUrl,
                                    })
                                  }
                                  className="rounded-xl bg-saffron px-3.5 py-1.5 text-xs font-bold text-white hover:opacity-95"
                                >
                                  + Add
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Column: Cart */}
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-2xl bg-white p-5 border border-slate-200 shadow-xs space-y-4 sticky top-20">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <ShoppingCart className="w-5 h-5 text-saffron" />
                  <h3 className="font-extrabold text-navy">Your Cart</h3>
                </div>
                {cartItems.length > 0 && (
                  <button
                    onClick={clearCart}
                    className="text-xs text-rose-500 hover:underline flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Clear
                  </button>
                )}
              </div>

              {cartItems.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">
                  Select a store and add items to place an order.
                </p>
              ) : (
                <>
                  <div className="rounded-xl bg-slate-50 px-3 py-2 text-xs">
                    Ordering from: <span className="font-bold text-navy">{cartStore?.name}</span>
                  </div>

                  <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                    {cartItems.map((item) => (
                      <div
                        key={`${item.storeProductId}-${item.variantId}`}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-slate-800 truncate">{item.name}</p>
                          <p className="text-slate-400">
                            {item.variantLabel} • {formatINR(item.unitPricePaise, currency)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-1.5 py-0.5">
                          <button
                            onClick={() => updateCartQty(item.storeProductId, item.variantId, -1)}
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="font-bold px-1">{item.quantity}</span>
                          <button
                            onClick={() => updateCartQty(item.storeProductId, item.variantId, 1)}
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        <span className="font-bold text-navy w-14 text-right">
                          {formatINR(item.unitPricePaise * item.quantity, currency)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Additional note for shop
                    </label>
                    <input
                      type="text"
                      value={customNote}
                      onChange={(e) => setCustomNote(e.target.value)}
                      placeholder="Optional delivery or item substitution note"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-saffron"
                    />
                  </div>

                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-navy">Delivery Address</span>
                      <button
                        type="button"
                        onClick={() => setShowNewAddress(!showNewAddress)}
                        className="text-xs font-semibold text-saffron hover:underline"
                      >
                        {showNewAddress ? 'Close Map' : '+ Pin / New Address'}
                      </button>
                    </div>

                    {addresses.length > 0 && !showNewAddress && (
                      <select
                        value={selectedAddressId}
                        onChange={(e) => setSelectedAddressId(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium"
                      >
                        {addresses.map((a) => (
                          <option key={a._id} value={a._id}>
                            {a.label}: {a.fullAddress}
                          </option>
                        ))}
                      </select>
                    )}

                    {(showNewAddress || addresses.length === 0) &&
                      pinLat !== null &&
                      pinLng !== null && (
                        <form
                          onSubmit={handleSaveAddress}
                          className="space-y-2 rounded-xl bg-slate-50 p-3 border border-slate-200"
                        >
                          <LeafletMapPicker
                            lat={pinLat}
                            lng={pinLng}
                            onChange={(lat, lng) => {
                              setPinLat(lat);
                              setPinLng(lng);
                            }}
                            height="160px"
                          />
                          <div className="grid grid-cols-3 gap-2">
                            <input
                              type="text"
                              value={newAddrLabel}
                              onChange={(e) => setNewAddrLabel(e.target.value)}
                              placeholder="Label"
                              className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                            />
                            <input
                              type="text"
                              value={newAddrLandmark}
                              onChange={(e) => setNewAddrLandmark(e.target.value)}
                              placeholder="Landmark"
                              className="col-span-2 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                            />
                          </div>
                          <input
                            type="text"
                            required
                            value={newAddrText}
                            onChange={(e) => setNewAddrText(e.target.value)}
                            placeholder="Full address (House no, Street, Colony)"
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <button
                            type="submit"
                            className="w-full rounded-lg bg-navy py-1.5 text-xs font-bold text-white"
                          >
                            Save Pinned Address
                          </button>
                        </form>
                      )}
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-slate-100">
                    <span className="text-xs font-bold text-navy">Payment Method</span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[
                        { id: 'cod', label: 'Cash (COD)', icon: Banknote, enabled: true },
                        {
                          id: 'upi_on_delivery',
                          label: 'Doorstep UPI',
                          icon: QrCode,
                          enabled: Boolean(platformConfig?.upiId),
                        },
                        {
                          id: 'online',
                          label: 'Pay Online',
                          icon: CreditCard,
                          enabled: Boolean(integrations?.razorpayConfigured),
                        },
                      ].map((m) => {
                        const Icon = m.icon;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            disabled={!m.enabled}
                            title={
                              m.enabled
                                ? m.label
                                : `${m.label} requires configuration in Super Admin / .env`
                            }
                            onClick={() => setPaymentMethod(m.id as typeof paymentMethod)}
                            className={`flex flex-col items-center gap-1 rounded-xl border p-2 text-[11px] font-semibold transition disabled:opacity-40 ${
                              paymentMethod === m.id
                                ? 'border-saffron bg-orange-50 text-saffron'
                                : 'border-slate-200 text-slate-600'
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                            <span>{m.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1 pt-2 border-t border-slate-100 text-xs">
                    <div className="flex justify-between text-slate-600">
                      <span>Items Total</span>
                      <span>{formatINR(itemsTotalPaise, currency)}</span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Delivery Fee</span>
                      <span>
                        {deliveryFeePaise === 0 ? (
                          <span className="text-forest font-bold">FREE</span>
                        ) : (
                          formatINR(deliveryFeePaise, currency)
                        )}
                      </span>
                    </div>
                    {selectedCity && deliveryFeePaise > 0 && (
                      <p className="text-[11px] text-forest">
                        Add {formatINR(selectedCity.freeDeliveryAbovePaise - itemsTotalPaise, currency)}{' '}
                        more for FREE delivery
                      </p>
                    )}
                    <div className="flex justify-between font-extrabold text-navy text-sm pt-1.5 border-t border-slate-100">
                      <span>To Pay</span>
                      <span>{formatINR(grandTotalPaise, currency)}</span>
                    </div>
                  </div>

                  <button
                    disabled={placingOrder}
                    onClick={handlePlaceOrder}
                    className="w-full rounded-xl bg-saffron py-3 text-sm font-extrabold text-white shadow-sm hover:opacity-95 disabled:opacity-50"
                  >
                    {placingOrder
                      ? 'Placing Order...'
                      : user
                        ? `Place Order • ${formatINR(grandTotalPaise, currency)}`
                        : 'Login with OTP to Place Order'}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
