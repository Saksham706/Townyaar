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
  Zap,
  X,
  ChevronRight,
  LogOut,
  User as UserIcon,
} from 'lucide-react';
import { apiFetch, formatINR } from '../../api/client';
import { useApp } from '../../context/AppContext';
import { Address, Category, Order, Store, StoreProduct } from '../../types';
import { LeafletMapPicker } from '../../components/LeafletMapPicker';
import { StatusBadge } from '../../components/StatusBadge';
import { BrandLogo } from '../../components/BrandLogo';
import { ThemeToggle } from '../../components/ThemeToggle';

export function CustomerPanel() {
  const {
    user,
    cities,
    selectedCity,
    setSelectedCityId,
    platformConfig,
    integrations,
    cartStore,
    cartItems,
    addToCart,
    updateCartQty,
    clearCart,
    logout,
    socket,
    showToast,
  } = useApp();
  const navigate = useNavigate();

  const [view, setView] = useState<'shop' | 'orders'>('shop');
  const [shopTab, setShopTab] = useState<'products' | 'stores'>('products');
  const [cartOpen, setCartOpen] = useState(false);

  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [search, setSearch] = useState('');
  const [stores, setStores] = useState<Store[]>([]);
  const [cityProducts, setCityProducts] = useState<StoreProduct[]>([]);
  const [activeStore, setActiveStore] = useState<Store | null>(null);
  const [storeProducts, setStoreProducts] = useState<StoreProduct[]>([]);
  const [selectedVariantMap, setSelectedVariantMap] = useState<Record<string, string>>({});
  const [cardImgMap, setCardImgMap] = useState<Record<string, number>>({});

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

  const loadMarketplace = useCallback(async () => {
    if (!selectedCity) {
      setStores([]);
      setCityProducts([]);
      return;
    }
    const storeParams = new URLSearchParams({ cityId: selectedCity._id });
    if (selectedCategory) storeParams.set('categoryId', selectedCategory);
    if (search.trim()) storeParams.set('search', search.trim());
    const activeAddr = addresses.find((a) => a._id === selectedAddressId);
    if (activeAddr) {
      storeParams.set('lat', String(activeAddr.location.lat));
      storeParams.set('lng', String(activeAddr.location.lng));
    }

    const prodParams = new URLSearchParams({
      cityId: selectedCity._id,
      availableOnly: 'true',
    });
    if (search.trim()) prodParams.set('search', search.trim());

    const [sData, pData] = await Promise.all([
      apiFetch<{ stores: Store[] }>(`/stores?${storeParams.toString()}`),
      apiFetch<{ products: StoreProduct[] }>(`/products?${prodParams.toString()}`),
    ]);

    setStores(sData.stores);

    // Filter products to approved/open stores and selected category
    const approvedStoreIds = new Set(sData.stores.map((s) => s._id));
    const filteredProds = pData.products.filter((p) => {
      const storeObj = p.storeId && typeof p.storeId === 'object' ? p.storeId : null;
      const storeId = storeObj ? storeObj._id : String(p.storeId || '');
      const catId =
        p.categoryId && typeof p.categoryId === 'object'
          ? p.categoryId._id
          : String(p.categoryId || '');
      const matchesStore = approvedStoreIds.has(storeId) || (!selectedCategory && (!storeObj || storeObj.isApproved !== false));
      const matchesCat = !selectedCategory || catId === selectedCategory || (storeObj && approvedStoreIds.has(storeId));
      return matchesStore && matchesCat;
    });
    setCityProducts(filteredProds);
  }, [selectedCity, selectedCategory, search, addresses, selectedAddressId]);

  useEffect(() => {
    loadMarketplace().catch(() => {});
  }, [loadMarketplace]);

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
    setStoreProducts(data.products);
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
      showToast('Delivery address saved');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save address');
    }
  };

  const itemsCount = cartItems.reduce((sum, i) => sum + i.quantity, 0);
  const itemsTotalPaise = cartItems.reduce((sum, i) => sum + i.unitPricePaise * i.quantity, 0);
  const deliveryFeePaise =
    cartItems.length === 0 || !selectedCity
      ? 0
      : itemsTotalPaise >= selectedCity.freeDeliveryAbovePaise
        ? 0
        : selectedCity.defaultDeliveryFeePaise;
  const grandTotalPaise = itemsTotalPaise + deliveryFeePaise;

  const handlePlaceOrder = async () => {
    if (!user) {
      setCartOpen(false);
      return navigate('/login');
    }
    if (!cartStore || cartItems.length === 0) return;

    const chosenAddr = addresses.find((a) => a._id === selectedAddressId);
    if (!chosenAddr) {
      setShowNewAddress(true);
      showToast('Please pin & save a delivery address first');
      return;
    }

    if (paymentMethod === 'online' && !integrations?.razorpayConfigured) {
      showToast('Online payment is not configured yet. Choose COD or Doorstep UPI.');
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
      setCartOpen(false);
      setOrders((prev) => [res.order, ...prev]);
      setView('orders');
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

  const renderProductCard = (prod: StoreProduct, fallbackStore?: Store) => {
    const storeObj =
      (typeof prod.storeId === 'object' ? prod.storeId : null) || fallbackStore || null;
    const chosenVariantId = selectedVariantMap[prod._id] || prod.variants[0]?._id;
    const variant = prod.variants.find((v) => v._id === chosenVariantId) || prod.variants[0];
    if (!variant || !storeObj) return null;

    const discountPct =
      variant.mrpPaise > variant.pricePaise
        ? Math.round(((variant.mrpPaise - variant.pricePaise) / variant.mrpPaise) * 100)
        : 0;

    const inCart = cartItems.find(
      (c) => c.storeProductId === prod._id && c.variantId === variant._id
    );
    const gallery = Array.from(
      new Set([...(prod.images || []), prod.imageUrl].map((s) => (s || '').trim()).filter(Boolean))
    );
    const activeImgIdx = Math.min(cardImgMap[prod._id] ?? 0, Math.max(0, gallery.length - 1));
    const activeImg = gallery[activeImgIdx] || '';

    return (
      <div
        key={prod._id}
        className={`rounded-2xl bg-white p-3.5 border border-slate-200 hover:border-emerald-500/50 hover:shadow-md transition flex flex-col justify-between gap-2.5 ${
          !prod.isAvailable || !storeObj.isOpen ? 'opacity-65' : ''
        }`}
      >
        <div>
          <div className="relative mb-2.5 flex h-28 items-center justify-center rounded-xl bg-slate-50 overflow-hidden">
            {activeImg ? (
              <img src={activeImg} alt={prod.name} className="h-full w-full object-contain p-2" />
            ) : (
              <span className="text-3xl">🛍️</span>
            )}
            {discountPct > 0 && (
              <span className="absolute left-2 top-2 rounded-md bg-blue-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                {discountPct}% OFF
              </span>
            )}
            {gallery.length > 1 && (
              <div className="absolute bottom-1.5 right-1.5 flex items-center gap-1 rounded-full bg-white/95 px-1.5 py-1 shadow-xs">
                {gallery.map((_, idx) => (
                  <button
                    key={`${prod._id}-dot-${idx}`}
                    type="button"
                    aria-label={`Photo ${idx + 1}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setCardImgMap((m) => ({ ...m, [prod._id]: idx }));
                    }}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      idx === activeImgIdx ? 'w-3.5 bg-[#FF5A00]' : 'w-1.5 bg-slate-300 hover:bg-slate-400'
                    }`}
                  />
                ))}
              </div>
            )}
            <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-0.5 rounded-md bg-white/95 px-1.5 py-0.5 text-[10px] font-extrabold text-navy shadow-xs">
              <Zap className="w-2.5 h-2.5 text-saffron fill-saffron" />
              {storeObj.avgPrepMinutes || 15} MINS
            </span>
          </div>

          <div className="text-[10px] font-bold text-slate-400 truncate">
            {prod.brand} • {storeObj.name}
          </div>
          <h4 className="font-bold text-navy text-xs sm:text-sm line-clamp-2 min-h-9 mt-0.5">
            {prod.name}
          </h4>
        </div>

        <div className="space-y-2">
          {prod.variants.length > 1 ? (
            <select
              value={variant._id}
              onChange={(e) =>
                setSelectedVariantMap((m) => ({ ...m, [prod._id]: e.target.value }))
              }
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 outline-none"
            >
              {prod.variants.map((v) => (
                <option key={v._id} value={v._id}>
                  {v.label} — {formatINR(v.pricePaise, currency)}
                </option>
              ))}
            </select>
          ) : (
            <div className="text-[11px] font-semibold text-slate-500">{variant.label}</div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <div>
              <div className="text-sm font-black text-navy">
                {formatINR(variant.pricePaise, currency)}
              </div>
              {variant.mrpPaise > variant.pricePaise && (
                <div className="text-[10px] text-slate-400 line-through">
                  {formatINR(variant.mrpPaise, currency)}
                </div>
              )}
            </div>

            {!prod.isAvailable || !storeObj.isOpen ? (
              <span className="text-[11px] font-bold text-slate-400">Closed</span>
            ) : inCart ? (
              <div className="flex items-center gap-2 rounded-lg bg-[#0C831F] px-2 py-1.5 text-white shadow-xs">
                <button
                  onClick={() => updateCartQty(prod._id, variant._id, -1)}
                  className="hover:opacity-80"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="text-xs font-extrabold min-w-3 text-center">
                  {inCart.quantity}
                </span>
                <button
                  onClick={() => updateCartQty(prod._id, variant._id, 1)}
                  className="hover:opacity-80"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                onClick={() =>
                  addToCart(storeObj, {
                    storeProductId: prod._id,
                    variantId: variant._id,
                    name: prod.name,
                    variantLabel: variant.label,
                    unitPricePaise: variant.pricePaise,
                    imageUrl: prod.imageUrl,
                  })
                }
                className="rounded-lg border border-[#0C831F] bg-emerald-50/50 px-4 py-1.5 text-xs font-extrabold text-[#0C831F] hover:bg-[#0C831F] hover:text-white transition"
              >
                ADD
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen ty-canvas flex flex-col transition-colors duration-300">
      {/* Blinkit-Style Sticky Header */}
      <header className="sticky top-0 z-40 min-h-[72px] flex items-center border-b border-orange-200/80 dark:border-[#D4AF37]/25 bg-[#FFF6EE]/92 dark:bg-[#0B0B0F]/92 backdrop-blur-md shadow-[0_4px_18px_rgba(255,90,0,0.08)] dark:shadow-[0_6px_24px_rgba(0,0,0,0.75)]">
        <div className="mx-auto w-full flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex items-center gap-4">
            <button
              onClick={() => {
                setView('shop');
                setActiveStore(null);
              }}
              className="flex items-center gap-2 text-left cursor-pointer hover:opacity-95 transition"
            >
              <BrandLogo size="md" />
            </button>

            {cities.length > 0 && (
              <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                <MapPin className="w-4 h-4 text-saffron shrink-0" />
                <select
                  value={selectedCity?._id || ''}
                  onChange={(e) => setSelectedCityId(e.target.value)}
                  className="bg-transparent text-xs font-extrabold text-navy outline-none cursor-pointer"
                >
                  {cities.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name}, {c.state}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Search Bar */}
          <div className="order-3 w-full md:order-2 md:flex-1 md:max-w-xl relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setView('shop');
              }}
              placeholder={`Search milk, snacks, groceries or stores in ${selectedCity?.name || 'town'}...`}
              className="w-full rounded-xl border border-slate-200 bg-slate-100/80 pl-10 pr-4 py-2.5 text-xs sm:text-sm outline-none focus:bg-white focus:border-[#0C831F] transition"
            />
          </div>

          {/* Account + Orders + Green Cart Pill */}
          <div className="order-2 md:order-3 flex items-center gap-2">
            <ThemeToggle compact />
            {user ? (
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setView(view === 'orders' ? 'shop' : 'orders')}
                  className={`rounded-xl px-3 py-2 text-xs font-bold border transition ${
                    view === 'orders'
                      ? 'bg-navy text-white border-navy'
                      : 'bg-white text-navy border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Orders ({orders.length})
                </button>
                <div className="hidden lg:flex items-center gap-1 text-xs font-semibold text-slate-700 px-2">
                  <UserIcon className="w-3.5 h-3.5 text-slate-400" />
                  <span>{user.name.split(' ')[0]}</span>
                </div>
                <button
                  onClick={() => {
                    logout();
                    navigate('/login');
                  }}
                  title="Logout"
                  className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <Link
                  to="/store-owner/login"
                  className="hidden xl:inline-block rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-600 hover:text-navy"
                >
                  Sell on TownYaar
                </Link>
                <Link
                  to="/delivery-partner/login"
                  className="hidden xl:inline-block rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-600 hover:text-navy"
                >
                  Deliver
                </Link>
                <Link
                  to="/login"
                  className="rounded-xl px-3.5 py-2 text-xs font-extrabold text-navy hover:bg-slate-100"
                >
                  Login
                </Link>
              </div>
            )}

            <button
              onClick={() => setCartOpen(true)}
              className="flex items-center gap-2 rounded-xl bg-[#0C831F] px-3.5 py-2 text-white shadow-sm hover:opacity-95 transition"
            >
              <ShoppingCart className="w-4 h-4" />
              {itemsCount > 0 ? (
                <div className="text-left leading-tight">
                  <div className="text-[11px] font-extrabold">{itemsCount} items</div>
                  <div className="text-xs font-black">{formatINR(grandTotalPaise, currency)}</div>
                </div>
              ) : (
                <span className="text-xs font-extrabold">My Cart</span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 space-y-6">
        {cities.length === 0 ? (
          <div className="mx-auto max-w-xl rounded-2xl bg-white p-8 text-center border border-slate-200 shadow-xs space-y-3">
            <MapPin className="w-10 h-10 text-saffron mx-auto" />
            <h2 className="text-xl font-extrabold text-navy">No Cities Launched Yet</h2>
            <p className="text-sm text-slate-600">
              Sign in as Super Admin to create your first city, categories, Master Catalog SKUs, and stores in MongoDB.
            </p>
            <Link
              to="/superadmin/login"
              className="inline-block rounded-xl bg-navy px-5 py-2.5 text-xs font-bold text-white"
            >
              Open Super Admin Portal
            </Link>
          </div>
        ) : view === 'orders' ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-extrabold text-navy">My Orders</h2>
              <button
                onClick={() => setView('shop')}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-navy"
              >
                ← Back to Shopping
              </button>
            </div>

            {orders.length === 0 ? (
              <div className="rounded-2xl bg-white p-8 text-center border border-slate-200">
                <Package className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                <p className="font-semibold text-slate-700">No orders placed yet</p>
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
                        </div>
                        <p className="text-xs text-slate-500 mt-1">
                          {storeObj?.name} • {new Date(order.createdAt).toLocaleString()}
                        </p>
                      </div>
                      <div className="text-right">
                        <div className="text-lg font-extrabold text-navy">
                          {formatINR(order.pricing.grandTotalPaise, currency)}
                        </div>
                        <div className="text-[11px] uppercase text-slate-500">
                          {order.paymentMethod.replace(/_/g, ' ')} •{' '}
                          {order.paymentStatus.replace(/_/g, ' ')}
                        </div>
                      </div>
                    </div>

                    {!['DELIVERED', 'CANCELLED', 'REJECTED'].includes(order.status) && (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3">
                        <div>
                          <p className="text-xs font-bold text-[#0C831F] uppercase">
                            Share Delivery OTP with Rider
                          </p>
                          <p className="text-xs text-slate-600">
                            {riderObj
                              ? `Rider: ${riderObj.name} (+91 ${riderObj.phone})`
                              : 'Assigning nearest delivery partner'}
                          </p>
                        </div>
                        <div className="rounded-xl bg-white px-4 py-1.5 border border-emerald-300 text-xl font-black tracking-widest text-navy">
                          {order.deliveryOtp}
                        </div>
                      </div>
                    )}

                    <div className="grid gap-3 md:grid-cols-2 text-xs">
                      <div className="space-y-1">
                        {order.items.map((item, idx) => (
                          <div key={idx} className="flex justify-between">
                            <span>
                              {item.quantity}x {item.name} ({item.variantLabel})
                            </span>
                            <span className="font-semibold">
                              {formatINR(item.lineTotalPaise, currency)}
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className="text-slate-600">
                        <span className="font-bold text-navy">{order.deliveryAddress.label}:</span>{' '}
                        {order.deliveryAddress.fullAddress}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                      {!['OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED', 'REJECTED'].includes(
                        order.status
                      ) && (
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
                            placeholder="Rate your delivery experience..."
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
                            className="rounded-lg bg-[#0C831F] px-3 py-1.5 text-xs font-bold text-white"
                          >
                            Submit Review
                          </button>
                        </div>
                      )}

                      {order.review?.rating && (
                        <div className="flex items-center gap-1.5 text-xs text-emerald-700 font-semibold">
                          <CheckCircle2 className="w-4 h-4" />
                          Rated {order.review.rating}/5{' '}
                          {order.review.comment ? `— "${order.review.comment}"` : ''}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : activeStore ? (
          /* Single Store Shelf */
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

            {storeProducts.length === 0 ? (
              <div className="rounded-2xl bg-white p-8 text-center border border-slate-200 text-sm text-slate-500">
                No products listed in this store yet.
              </div>
            ) : (
              <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
                {storeProducts.map((p) => renderProductCard(p, activeStore))}
              </div>
            )}
          </div>
        ) : (
          /* Blinkit Home View */
          <>
            {/* Dynamic Hero Banner */}
            <div className="rounded-3xl bg-gradient-to-r from-[#0C831F] via-emerald-700 to-navy p-6 sm:p-8 text-white shadow-md flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-2 max-w-xl">
                <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold">
                  <Zap className="w-3.5 h-3.5 text-amber-300 fill-amber-300" />
                  Live in {selectedCity?.name}, {selectedCity?.state}
                </span>
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                  Groceries, fresh food &amp; daily essentials delivered fast.
                </h1>
                <p className="text-xs sm:text-sm text-emerald-100">
                  Free delivery on orders above{' '}
                  <strong>
                    {formatINR(selectedCity?.freeDeliveryAbovePaise || 0, currency)}
                  </strong>{' '}
                  • Otherwise flat{' '}
                  <strong>
                    {formatINR(selectedCity?.defaultDeliveryFeePaise || 0, currency)}
                  </strong>
                </p>
              </div>
              <button
                onClick={() => setShopTab(shopTab === 'products' ? 'stores' : 'products')}
                className="rounded-2xl bg-amber-400 px-5 py-3 text-xs font-black text-navy shadow-sm hover:bg-amber-300 transition flex items-center gap-1"
              >
                <span>
                  {shopTab === 'products' ? 'Browse Local Stores' : 'Shop Instant Products'}
                </span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Blinkit Category Tiles */}
            <div className="flex gap-3 overflow-x-auto pb-2">
              <button
                onClick={() => setSelectedCategory('')}
                className={`shrink-0 w-24 rounded-2xl p-3 border text-center transition ${
                  selectedCategory === ''
                    ? 'bg-emerald-50 border-[#0C831F] shadow-xs'
                    : 'bg-white border-slate-200 hover:border-emerald-300'
                }`}
              >
                <div className="text-2xl mb-1">✨</div>
                <div className="text-[11px] font-bold text-navy truncate">All Items</div>
              </button>
              {categories.map((c) => (
                <button
                  key={c._id}
                  onClick={() => setSelectedCategory(c._id)}
                  className={`shrink-0 w-28 rounded-2xl p-3 border text-center transition ${
                    selectedCategory === c._id
                      ? 'bg-emerald-50 border-[#0C831F] shadow-xs'
                      : 'bg-white border-slate-200 hover:border-emerald-300'
                  }`}
                >
                  <div className="text-2xl mb-1">{c.icon}</div>
                  <div className="text-[11px] font-bold text-navy truncate">{c.name}</div>
                </button>
              ))}
            </div>

            {/* Products vs Stores Toggle Tabs */}
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <div className="flex gap-2">
                <button
                  onClick={() => setShopTab('products')}
                  className={`rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                    shopTab === 'products'
                      ? 'bg-navy text-white'
                      : 'bg-white text-slate-600 border border-slate-200'
                  }`}
                >
                  Instant Products ({cityProducts.length})
                </button>
                <button
                  onClick={() => setShopTab('stores')}
                  className={`rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                    shopTab === 'stores'
                      ? 'bg-navy text-white'
                      : 'bg-white text-slate-600 border border-slate-200'
                  }`}
                >
                  Stores in {selectedCity?.name} ({stores.length})
                </button>
              </div>
            </div>

            {shopTab === 'products' ? (
              cityProducts.length === 0 ? (
                <div className="rounded-2xl bg-white p-10 text-center border border-slate-200 text-sm text-slate-500">
                  No products available in {selectedCity?.name} yet. Store Owners can link Master Catalog SKUs to appear here!
                </div>
              ) : (
                <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                  {cityProducts.map((p) => renderProductCard(p))}
                </div>
              )
            ) : stores.length === 0 ? (
              <div className="rounded-2xl bg-white p-10 text-center border border-slate-200 text-sm text-slate-500">
                No approved stores found in {selectedCity?.name}.
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {stores.map((store) => {
                  const cat = typeof store.categoryId === 'object' ? store.categoryId : null;
                  return (
                    <button
                      key={store._id}
                      onClick={() => openStore(store)}
                      className="text-left rounded-2xl bg-white p-4 border border-slate-200 shadow-xs hover:border-[#0C831F] hover:shadow-md transition flex flex-col justify-between gap-3"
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
                              <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 mb-1">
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
                        <p className="text-xs text-slate-500 line-clamp-2">{store.description}</p>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-600">
                        <span className="flex items-center gap-1 font-semibold text-amber-600">
                          <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                          {store.ratingAvg} ({store.ratingCount})
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />~{store.avgPrepMinutes} min
                        </span>
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-saffron" />
                          {store.distanceKm !== null && store.distanceKm !== undefined
                            ? `${store.distanceKm} km`
                            : `${store.deliveryRadiusKm} km`}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}
      </main>

      {/* Blinkit Slide-Over Cart & Checkout Drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="flex-1 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setCartOpen(false)}
          />
          <div className="w-full max-w-md bg-white h-full flex flex-col shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <ShoppingCart className="w-5 h-5 text-[#0C831F]" />
                <h3 className="font-extrabold text-navy">My Cart ({itemsCount})</h3>
              </div>
              <div className="flex items-center gap-3">
                {cartItems.length > 0 && (
                  <button
                    onClick={clearCart}
                    className="text-xs font-semibold text-rose-500 flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Clear
                  </button>
                )}
                <button
                  onClick={() => setCartOpen(false)}
                  className="rounded-lg p-1 hover:bg-slate-100"
                >
                  <X className="w-5 h-5 text-slate-500" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {cartItems.length === 0 ? (
                <div className="py-16 text-center space-y-3">
                  <ShoppingCart className="w-12 h-12 text-slate-200 mx-auto" />
                  <p className="text-sm font-semibold text-slate-600">Your cart is empty</p>
                  <button
                    onClick={() => setCartOpen(false)}
                    className="rounded-xl bg-[#0C831F] px-5 py-2 text-xs font-bold text-white"
                  >
                    Browse Products
                  </button>
                </div>
              ) : (
                <>
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs flex items-center justify-between">
                    <div>
                      <div className="font-extrabold text-[#0C831F]">
                        ⚡ Delivery in ~{(cartStore?.avgPrepMinutes || 15) + 10} mins
                      </div>
                      <div className="text-slate-600">From {cartStore?.name}</div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {cartItems.map((item) => (
                      <div
                        key={`${item.storeProductId}-${item.variantId}`}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-slate-800 truncate">{item.name}</p>
                          <p className="text-slate-400">
                            {item.variantLabel} • {formatINR(item.unitPricePaise, currency)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 rounded-lg bg-[#0C831F] px-2 py-1 text-white">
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
                        <span className="font-extrabold text-navy w-14 text-right">
                          {formatINR(item.unitPricePaise * item.quantity, currency)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Shop / Delivery Note
                    </label>
                    <input
                      type="text"
                      value={customNote}
                      onChange={(e) => setCustomNote(e.target.value)}
                      placeholder="Optional note..."
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none"
                    />
                  </div>

                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-navy">Delivery Address</span>
                      <button
                        type="button"
                        onClick={() => setShowNewAddress(!showNewAddress)}
                        className="text-xs font-bold text-[#0C831F]"
                      >
                        {showNewAddress ? 'Close Map' : '+ Pin New Address'}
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
                            height="150px"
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
                            placeholder="Full address (House no, Street)"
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
                            onClick={() => setPaymentMethod(m.id as typeof paymentMethod)}
                            className={`flex flex-col items-center gap-1 rounded-xl border p-2 text-[11px] font-semibold transition disabled:opacity-40 ${
                              paymentMethod === m.id
                                ? 'border-[#0C831F] bg-emerald-50 text-[#0C831F]'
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
                </>
              )}
            </div>

            {cartItems.length > 0 && (
              <div className="border-t border-slate-200 p-5 bg-slate-50 space-y-3">
                <div className="space-y-1 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Items Total</span>
                    <span>{formatINR(itemsTotalPaise, currency)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Delivery Fee</span>
                    <span>
                      {deliveryFeePaise === 0 ? (
                        <span className="text-[#0C831F] font-bold">FREE</span>
                      ) : (
                        formatINR(deliveryFeePaise, currency)
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between font-black text-navy text-sm pt-1">
                    <span>Grand Total</span>
                    <span>{formatINR(grandTotalPaise, currency)}</span>
                  </div>
                </div>

                <button
                  disabled={placingOrder}
                  onClick={handlePlaceOrder}
                  className="w-full rounded-xl bg-[#0C831F] py-3.5 text-sm font-extrabold text-white shadow-sm hover:opacity-95 disabled:opacity-50"
                >
                  {placingOrder
                    ? 'Placing Order...'
                    : user
                      ? `Place Order • ${formatINR(grandTotalPaise, currency)}`
                      : 'Sign In to Place Order'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Branded Footer */}
      <footer className="border-t border-orange-200/80 dark:border-[#D4AF37]/25 bg-[#FFF6EE]/90 dark:bg-[#0B0B0F]/95 mt-10">
        <div className="mx-auto max-w-7xl px-4 py-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BrandLogo size="md" />
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
            <Link to="/store-owner/login" className="hover:text-navy font-semibold">
              Store Owner Portal
            </Link>
            <Link to="/delivery-partner/login" className="hover:text-navy font-semibold">
              Delivery Partner
            </Link>
            <Link to="/admin/login" className="hover:text-navy font-semibold">
              Admin
            </Link>
            {platformConfig?.supportPhone && (
              <span>Support: {platformConfig.supportPhone}</span>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
