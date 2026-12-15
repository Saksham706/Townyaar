import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search,
  Star,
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
  Zap,
  X,
  ChevronDown,
  ChevronRight,
  LogOut,
  Menu,
  User as UserIcon,
  Heart,
  Truck,
  Navigation,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  ShoppingBag,
} from 'lucide-react';
import { apiFetch, formatINR } from '../../api/client';
import { CartItem, useApp } from '../../context/AppContext';
import { Address, Category, City, Order, Store, StoreProduct } from '../../types';
import { BrandLogo } from '../../components/BrandLogo';
import { ThemeToggle } from '../../components/ThemeToggle';
import { PortalAuthForm } from '../../components/PortalAuthForm';
import { AiShoppingAssistant } from '../../components/AiShoppingAssistant';
import { ProductDetailModal } from './ProductDetailModal';
import { CheckoutPage } from './CheckoutPage';
import { CategoriesPage } from './CategoriesPage';
import { CategoryIcon } from './CategoryIcon';
import { OrdersView } from './OrdersView';
import { CustomerProfileView } from './CustomerProfileView';
import {
  detectLocationByIP,
  forwardGeocodeQuery,
  lookupIndianPincode,
  reverseGeocodeCoords,
} from '../../utils/locationApi';

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function findNearestCity(lat: number, lng: number, cityList: City[]): City | null {
  if (cityList.length === 0) return null;
  let best = cityList[0];
  let minDist = Infinity;
  for (const c of cityList) {
    const d = haversineKm(lat, lng, c.center.lat, c.center.lng);
    if (d < minDist) {
      minDist = d;
      best = c;
    }
  }
  return best;
}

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

  const [view, setView] = useState<
    'shop' | 'orders' | 'checkout' | 'categories' | 'wishlist' | 'profile'
  >('shop');
  const [aiEnabled, setAiEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ty_ai_enabled') !== '0';
    } catch {
      return true;
    }
  });
  const [aiAvatar, setAiAvatar] = useState<string>(() => {
    try {
      return localStorage.getItem('ty_ai_avatar') || '/ai-assistant.jpg';
    } catch {
      return '/ai-assistant.jpg';
    }
  });

  const handleToggleAi = (enabled: boolean) => {
    setAiEnabled(enabled);
    try {
      localStorage.setItem('ty_ai_enabled', enabled ? '1' : '0');
    } catch {
      // ignore
    }
  };

  const handleSelectAiAvatar = (src: string) => {
    setAiAvatar(src);
    try {
      localStorage.setItem('ty_ai_avatar', src);
    } catch {
      // ignore
    }
  };
  const [cartOpen, setCartOpen] = useState(false);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [categoriesMenuOpen, setCategoriesMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  // Live Location State
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [detectedArea, setDetectedArea] = useState<string>('');
  const [detectedState, setDetectedState] = useState<string>('');
  const [locating, setLocating] = useState<boolean>(false);
  const [locationMenuOpen, setLocationMenuOpen] = useState<boolean>(false);
  const [manualLocationInput, setManualLocationInput] = useState<string>('');
  const [manualLocating, setManualLocating] = useState<boolean>(false);
  const [serviceAvailable, setServiceAvailable] = useState<boolean>(true);
  const [checkedPincodeInfo, setCheckedPincodeInfo] = useState<{
    pincode: string;
    area: string;
    state: string;
  } | null>(null);
  const geoAttemptedRef = useRef(false);

  // Catalog & Products State
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [stores, setStores] = useState<Store[]>([]);
  const [cityProducts, setCityProducts] = useState<StoreProduct[]>([]);
  const [activeProduct, setActiveProduct] = useState<StoreProduct | null>(null);
  const [selectedVariantMap, setSelectedVariantMap] = useState<Record<string, string>>({});
  const [cardImgMap, setCardImgMap] = useState<Record<string, number>>({});
<<<<<<< HEAD
  const [wishlist, setWishlist] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem('ty_wishlist');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [serverWishlistProducts, setServerWishlistProducts] = useState<StoreProduct[]>([]);
  useEffect(() => {
    if (!user) {
      localStorage.setItem('ty_wishlist', JSON.stringify(wishlist));
    }
  }, [wishlist, user]);
=======
>>>>>>> 5490cdad402c6a458b660446591a71b5537b2823

  const applyWishlistPayload = useCallback(
    (payload: { wishlistIds: string[]; products: StoreProduct[] }) => {
      const nextMap: Record<string, boolean> = {};
      (payload.wishlistIds || []).forEach((id) => {
        nextMap[id] = true;
      });
      setWishlist(nextMap);
      setServerWishlistProducts(payload.products || []);
    },
    []
  );

  useEffect(() => {
    if (!user) {
      setServerWishlistProducts([]);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        let guestIds: string[] = [];
        try {
          const raw = localStorage.getItem('ty_wishlist');
          if (raw) {
            const parsed = JSON.parse(raw) as Record<string, boolean>;
            guestIds = Object.keys(parsed).filter((k) => parsed[k]);
          }
        } catch {
          guestIds = [];
        }
        const data =
          guestIds.length > 0
            ? await apiFetch<{ wishlistIds: string[]; products: StoreProduct[] }>('/auth/wishlist/sync', {
                method: 'PUT',
                body: JSON.stringify({ productIds: guestIds }),
              })
            : await apiFetch<{ wishlistIds: string[]; products: StoreProduct[] }>('/auth/wishlist');
        if (!cancelled) {
          applyWishlistPayload(data);
          try {
            localStorage.removeItem('ty_wishlist');
          } catch {
            // ignore
          }
        }
      } catch {
        // ignore
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, applyWishlistPayload]);

  const toggleWishlist = useCallback(
    async (productId: string) => {
      const wasLiked = Boolean(wishlist[productId]);
      setWishlist((w) => ({ ...w, [productId]: !wasLiked }));
      if (!user) return;
      try {
        const data = await apiFetch<{ wishlistIds: string[]; products: StoreProduct[] }>(
          '/auth/wishlist/toggle',
          {
            method: 'POST',
            body: JSON.stringify({ productId }),
          }
        );
        applyWishlistPayload(data);
      } catch {
        setWishlist((w) => ({ ...w, [productId]: wasLiked }));
      }
    },
    [wishlist, user, applyWishlistPayload]
  );

  const wishlistCount = Object.values(wishlist).filter(Boolean).length;
  const wishlistedProducts = useMemo(() => {
    const byId = new Map<string, StoreProduct>();
    serverWishlistProducts.forEach((p) => {
      if (wishlist[p._id]) byId.set(p._id, p);
    });
    cityProducts.forEach((p) => {
      if (wishlist[p._id]) byId.set(p._id, p);
    });
    return Array.from(byId.values());
  }, [wishlist, serverWishlistProducts, cityProducts]);
  const [newsletterEmail, setNewsletterEmail] = useState('');

  // Flash Sale Countdown State
  const [countdown, setCountdown] = useState({ days: 2, hrs: 14, mins: 36, secs: 48 });
  const [heroSlideIdx, setHeroSlideIdx] = useState(0);
  const [heroTransition, setHeroTransition] = useState(true);
  const [heroPaused, setHeroPaused] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Checkout & Orders State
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

  const productsSectionRef = useRef<HTMLElement | null>(null);

  const currency = platformConfig?.defaultCurrencySymbol || '₹';

  // Live Flash Sale Timer
  useEffect(() => {
    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev.secs > 0) return { ...prev, secs: prev.secs - 1 };
        if (prev.mins > 0) return { ...prev, mins: prev.mins - 1, secs: 59 };
        if (prev.hrs > 0) return { ...prev, hrs: prev.hrs - 1, mins: 59, secs: 59 };
        if (prev.days > 0) return { ...prev, days: prev.days - 1, hrs: 23, mins: 59, secs: 59 };
        return { days: 2, hrs: 14, mins: 36, secs: 48 };
      });
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Direct Live Location Detection (GPS primary + Free IP & BigDataCloud fallback)
  const detectLiveLocation = useCallback(
    async (silent = false) => {
      setLocating(true);

      const applyDetectedCoords = async (
        latitude: number,
        longitude: number,
        presetArea?: string,
        presetState?: string
      ) => {
        setUserCoords({ lat: latitude, lng: longitude });
        setPinLat(latitude);
        setPinLng(longitude);

        let resolvedArea = presetArea || '';
        let resolvedState = presetState || '';
        if (!resolvedArea) {
          const geo = await reverseGeocodeCoords(latitude, longitude);
          resolvedArea = geo.area || '';
          resolvedState = geo.state || '';
        }
        if (resolvedArea) setDetectedArea(resolvedArea);
        if (resolvedState) setDetectedState(resolvedState);

        if (cities.length > 0) {
          const nearest = findNearestCity(latitude, longitude, cities);
          if (nearest) {
            const distKm = haversineKm(latitude, longitude, nearest.center.lat, nearest.center.lng);
            const nameMatches =
              resolvedArea &&
              (resolvedArea.toLowerCase().includes(nearest.name.toLowerCase()) ||
                nearest.name.toLowerCase().includes(resolvedArea.toLowerCase()));

            if (distKm <= 30 || nameMatches) {
              setSelectedCityId(nearest._id);
              setServiceAvailable(true);
              setCheckedPincodeInfo(null);
            } else {
              setServiceAvailable(false);
              setCheckedPincodeInfo({
                pincode: '',
                area: resolvedArea || 'your area',
                state: resolvedState,
              });
            }
          }
        }
      };

      const fallbackToIP = async () => {
        const ipLoc = await detectLocationByIP();
        if (ipLoc) {
          await applyDetectedCoords(ipLoc.lat, ipLoc.lng, ipLoc.area, ipLoc.state);
          if (!silent) showToast(`Detected location: ${ipLoc.area || 'your area'}`);
        } else if (!silent) {
          showToast('Could not detect location — using nearest service area');
        }
        setLocating(false);
      };

      if (!('geolocation' in navigator)) {
        await fallbackToIP();
        return;
      }

      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          await applyDetectedCoords(pos.coords.latitude, pos.coords.longitude);
          setLocating(false);
          if (!silent) showToast('Live location updated');
        },
        async () => {
          await fallbackToIP();
        },
        { enableHighAccuracy: true, timeout: 7000, maximumAge: 60000 }
      );
    },
    [cities, setSelectedCityId, showToast]
  );

  // Location detection runs only when the user clicks "Detect My Live Location"

  const handleManualLocationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const query = manualLocationInput.trim();
    if (!query) return;

    setManualLocating(true);
    const digitsOnly = query.replace(/\D/g, '');
    const isPincodeQuery = /^\d{6}$/.test(digitsOnly) && query.replace(/\s+/g, '') === digitsOnly;

    if (isPincodeQuery) {
      const pinRes = await lookupIndianPincode(digitsOnly);
      if (!pinRes.valid) {
        setManualLocating(false);
        showToast('Invalid pincode — please enter a valid 6-digit Indian pincode');
        return;
      }

      const areaLower = `${pinRes.area} ${pinRes.district}`.toLowerCase();
      const cityByName = cities.find(
        (c) =>
          areaLower.includes(c.name.toLowerCase()) ||
          c.name.toLowerCase().includes(pinRes.area.toLowerCase())
      );

      let matchedCity: City | null = cityByName || null;
      let isAvailable = Boolean(cityByName);

      if (pinRes.lat !== undefined && pinRes.lng !== undefined && cities.length > 0) {
        const nearest = findNearestCity(pinRes.lat, pinRes.lng, cities);
        if (nearest) {
          const distKm = haversineKm(pinRes.lat, pinRes.lng, nearest.center.lat, nearest.center.lng);
          if (distKm <= 30) {
            try {
              const sRes = await apiFetch<{ stores: Store[] }>(
                `/stores?cityId=${nearest._id}&lat=${pinRes.lat}&lng=${pinRes.lng}`
              );
              const withinRadius = sRes.stores.some((s) => s.isWithinRadius !== false);
              if (withinRadius || distKm <= 15) {
                matchedCity = nearest;
                isAvailable = true;
              }
            } catch {
              if (distKm <= 15) {
                matchedCity = nearest;
                isAvailable = true;
              }
            }
          } else if (!cityByName) {
            isAvailable = false;
          }
        }
      }

      if (isAvailable && matchedCity) {
        setSelectedCityId(matchedCity._id);
        setDetectedArea(`${pinRes.area} (${pinRes.pincode})`);
        setDetectedState(pinRes.state || matchedCity.state);
        setUserCoords({
          lat: pinRes.lat ?? matchedCity.center.lat,
          lng: pinRes.lng ?? matchedCity.center.lng,
        });
        setPinLat(pinRes.lat ?? matchedCity.center.lat);
        setPinLng(pinRes.lng ?? matchedCity.center.lng);
        setServiceAvailable(true);
        setCheckedPincodeInfo(null);
        showToast(`Service available in ${pinRes.area} (${pinRes.pincode})!`);
      } else {
        setDetectedArea(`${pinRes.area} (${pinRes.pincode})`);
        setDetectedState(pinRes.state);
        setServiceAvailable(false);
        setCheckedPincodeInfo({
          pincode: pinRes.pincode,
          area: pinRes.area,
          state: pinRes.state,
        });
        showToast(`Service not available in ${pinRes.pincode} yet`);
      }

      setManualLocating(false);
      setLocationMenuOpen(false);
      setManualLocationInput('');
      return;
    }

    const lower = query.toLowerCase();
    const directCityMatch = cities.find(
      (c) =>
        c.name.toLowerCase().includes(lower) ||
        lower.includes(c.name.toLowerCase()) ||
        c.slug.toLowerCase().includes(lower)
    );

    if (directCityMatch) {
      setSelectedCityId(directCityMatch._id);
      setDetectedArea(directCityMatch.name);
      setDetectedState(directCityMatch.state);
      setUserCoords({ lat: directCityMatch.center.lat, lng: directCityMatch.center.lng });
      setPinLat(directCityMatch.center.lat);
      setPinLng(directCityMatch.center.lng);
      setServiceAvailable(true);
      setCheckedPincodeInfo(null);
      setManualLocating(false);
      setLocationMenuOpen(false);
      setManualLocationInput('');
      showToast(`Location set to ${directCityMatch.name}`);
      return;
    }

    let resolvedArea = query;
    let resolvedState = '';
    let isAvailable = false;
    const geo = await forwardGeocodeQuery(`${query}, India`);
    if (geo) {
      if (geo.area) resolvedArea = geo.area;
      if (geo.state) resolvedState = geo.state;
      if (cities.length > 0) {
        const nearest = findNearestCity(geo.lat, geo.lng, cities);
        if (nearest) {
          const distKm = haversineKm(geo.lat, geo.lng, nearest.center.lat, nearest.center.lng);
          if (distKm <= 25) {
            setSelectedCityId(nearest._id);
            setUserCoords({ lat: geo.lat, lng: geo.lng });
            setPinLat(geo.lat);
            setPinLng(geo.lng);
            isAvailable = true;
          }
        }
      }
    }

    setDetectedArea(resolvedArea);
    setDetectedState(resolvedState);
    if (isAvailable) {
      setServiceAvailable(true);
      setCheckedPincodeInfo(null);
      showToast(`Location set to ${resolvedArea}`);
    } else {
      setServiceAvailable(false);
      setCheckedPincodeInfo({
        pincode: query,
        area: resolvedArea,
        state: resolvedState,
      });
      showToast(`Service not available in ${resolvedArea} yet`);
    }
    setManualLocating(false);
    setLocationMenuOpen(false);
    setManualLocationInput('');
  };

  useEffect(() => {
    if (selectedCity && !userCoords) {
      setPinLat(selectedCity.center.lat);
      setPinLng(selectedCity.center.lng);
    }
  }, [selectedCity, userCoords]);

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
    if (search.trim()) storeParams.set('search', search.trim());

    const activeAddr = addresses.find((a) => a._id === selectedAddressId);
    const refLat = userCoords?.lat ?? activeAddr?.location.lat;
    const refLng = userCoords?.lng ?? activeAddr?.location.lng;

    if (refLat !== undefined && refLng !== undefined) {
      storeParams.set('lat', String(refLat));
      storeParams.set('lng', String(refLng));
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

    const localStores =
      refLat !== undefined && refLng !== undefined
        ? sData.stores.filter((s) => s.isWithinRadius !== false)
        : sData.stores;
    setStores(localStores);

    const eligibleStoreIds = new Set(localStores.map((s) => s._id));
    const filteredProds = pData.products.filter((p) => {
      const storeObj = p.storeId && typeof p.storeId === 'object' ? p.storeId : null;
      const storeId = storeObj ? storeObj._id : String(p.storeId || '');
      return eligibleStoreIds.has(storeId);
    });
    setCityProducts(filteredProds);
  }, [selectedCity, search, addresses, selectedAddressId, userCoords]);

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
      const d = await apiFetch<{ orders: Order[] }>('/orders?scope=customer');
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
    const refreshOrders = () => loadOrders();
    const refreshCatalog = () => loadMarketplace().catch(() => {});
    const onWishlistUpdated = (payload: { wishlistIds: string[]; products: StoreProduct[] }) => {
      if (payload && Array.isArray(payload.wishlistIds)) {
        applyWishlistPayload(payload);
      }
    };
    socket.on('order:created', refreshOrders);
    socket.on('order:updated', refreshOrders);
    socket.on('rider:assigned', refreshOrders);
    socket.on('order:deleted', refreshOrders);
    socket.on('catalog:updated', refreshCatalog);
    socket.on('store:updated', refreshCatalog);
    socket.on('wishlist:updated', onWishlistUpdated);
    return () => {
      socket.off('order:created', refreshOrders);
      socket.off('order:updated', refreshOrders);
      socket.off('rider:assigned', refreshOrders);
      socket.off('order:deleted', refreshOrders);
      socket.off('catalog:updated', refreshCatalog);
      socket.off('store:updated', refreshCatalog);
      socket.off('wishlist:updated', onWishlistUpdated);
    };
  }, [socket, loadOrders, loadMarketplace, applyWishlistPayload]);

  const handleSaveNewAddress = async (payload: {
    label: string;
    recipientName: string;
    recipientPhone: string;
    fullAddress: string;
    landmark: string;
    cityName: string;
    state: string;
    pincode: string;
    lat: number;
    lng: number;
  }): Promise<boolean> => {
    if (!user) {
      setLoginModalOpen(true);
      return false;
    }
    if (!selectedCity) return false;
    try {
      const res = await apiFetch<{ address: Address }>('/addresses', {
        method: 'POST',
        body: JSON.stringify({
          cityId: selectedCity._id,
          ...payload,
          isDefault: true,
        }),
      });
      setAddresses((prev) => [res.address, ...prev]);
      setSelectedAddressId(res.address._id);
      showToast('Delivery address saved');
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save address');
      return false;
    }
  };

  const handleUpdateAddress = async (
    id: string,
    payload: {
      label: string;
      recipientName: string;
      recipientPhone: string;
      fullAddress: string;
      landmark: string;
      cityName: string;
      state: string;
      pincode: string;
      lat: number;
      lng: number;
    }
  ): Promise<boolean> => {
    if (!user) {
      setLoginModalOpen(true);
      return false;
    }
    try {
      const res = await apiFetch<{ address: Address }>(`/addresses/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setAddresses((prev) => prev.map((a) => (a._id === id ? res.address : a)));
      setSelectedAddressId(res.address._id);
      showToast('Delivery address updated');
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update address');
      return false;
    }
  };

  const handleDeleteAddress = async (id: string) => {
    if (!user) {
      setLoginModalOpen(true);
      return;
    }
    try {
      await apiFetch(`/addresses/${id}`, { method: 'DELETE' });
      setAddresses((prev) => {
        const next = prev.filter((a) => a._id !== id);
        if (selectedAddressId === id) {
          setSelectedAddressId(next[0]?._id || '');
        }
        return next;
      });
      showToast('Address deleted');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete address');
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
      setLoginModalOpen(true);
      return;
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

  const handleCancelOrder = async (orderId: string, reason: string) => {
    try {
      const res = await apiFetch<{ order: Order }>(`/orders/${orderId}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      setOrders((prev) => prev.map((o) => (o._id === orderId ? res.order : o)));
      showToast('Order cancelled');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cancel failed');
    }
  };

  const handleDeleteOrder = async (orderId: string) => {
    try {
      await apiFetch<{ deleted: boolean }>(`/orders/${orderId}`, {
        method: 'DELETE',
      });
      setOrders((prev) => prev.filter((o) => o._id !== orderId));
      showToast('Order deleted from history');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleSubmitReview = async (orderId: string, rating: number, comment: string) => {
    try {
      const res = await apiFetch<{ order: Order }>(`/orders/${orderId}/review`, {
        method: 'POST',
        body: JSON.stringify({ rating, comment }),
      });
      setOrders((prev) => prev.map((o) => (o._id === orderId ? res.order : o)));
      showToast('Thank you for your review!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Review failed');
    }
  };

  const resolveProductStore = (prod: StoreProduct): Store | null => {
    if (typeof prod.storeId === 'object' && prod.storeId !== null) return prod.storeId;
    return stores.find((s) => s._id === String(prod.storeId)) || null;
  };

  const handleBuyNow = (store: Store, item: Omit<CartItem, 'quantity'>) => {
    const existing = cartItems.find(
      (c) => c.storeProductId === item.storeProductId && c.variantId === item.variantId
    );
    if (!existing) {
      addToCart(store, item);
    }
    setActiveProduct(null);
    setView('checkout');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const locationLabel = detectedArea
    ? detectedState
      ? `${detectedArea}, ${detectedState}`
      : detectedArea
    : selectedCity
      ? `${selectedCity.name}, ${selectedCity.state}`
      : 'Detecting location...';

  const scrollToSection = (ref: React.RefObject<HTMLElement | null>) => {
    setView('shop');
    setActiveProduct(null);
    setTimeout(() => {
      ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const renderProductCard = (prod: StoreProduct, idx: number) => {
    const storeObj = resolveProductStore(prod);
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
<<<<<<< HEAD
    const isLiked = Boolean(wishlist[prod._id]);
=======
>>>>>>> 5490cdad402c6a458b660446591a71b5537b2823

    return (
      <div
        key={prod._id}
        onClick={() => setActiveProduct(prod)}
        className={`group min-w-0 w-full cursor-pointer rounded-2xl bg-white dark:bg-[#15151B] border border-slate-200/80 dark:border-zinc-800/90 hover:border-[#FF5A00]/60 dark:hover:border-[#F5C451]/60 shadow-[0_4px_18px_rgba(15,44,76,0.05)] dark:shadow-[0_8px_24px_rgba(0,0,0,0.45)] hover:shadow-xl transition-all duration-300 flex flex-col justify-between overflow-hidden ${
          !prod.isAvailable || !storeObj.isOpen ? 'opacity-65' : ''
        }`}
      >
        <div>
<<<<<<< HEAD
          {/* Image Stage */}
          <div className="relative h-36 sm:h-48 w-full bg-slate-50 dark:bg-[#0D0D12] flex items-center justify-center overflow-hidden p-3 sm:p-4">
            {activeImg ? (
              <img
                src={activeImg}
                alt={prod.name}
                className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105"
              />
=======
          <div className="relative mb-2.5 flex h-28 items-center justify-center rounded-xl bg-slate-50 overflow-hidden">
            {activeImg ? (
              <img src={activeImg} alt={prod.name} className="h-full w-full object-contain p-2" />
>>>>>>> 5490cdad402c6a458b660446591a71b5537b2823
            ) : (
              <span className="text-4xl">🛍️</span>
            )}

            {/* Top Badges: NEW / SALE / % OFF */}
            {discountPct > 0 ? (
              <span className="absolute left-2.5 top-2.5 rounded-md bg-[#FF5A00] dark:bg-[#F5C451] px-2 py-0.5 text-[10px] font-black text-white dark:text-zinc-950 shadow-xs">
                -{discountPct}%
              </span>
            ) : idx < 4 ? (
              <span className="absolute left-2.5 top-2.5 rounded-md bg-slate-900 dark:bg-[#FF5A00] px-2 py-0.5 text-[10px] font-black text-white shadow-xs">
                NEW
              </span>
            ) : null}

            {/* Wishlist Heart */}
            <button
              type="button"
              aria-label="Toggle wishlist"
              onClick={(e) => {
                e.stopPropagation();
                toggleWishlist(prod._id);
              }}
              className="absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-white/95 dark:bg-zinc-900/90 border border-slate-200/80 dark:border-zinc-700 text-slate-500 dark:text-zinc-300 hover:text-rose-500 transition cursor-pointer"
            >
              <Heart
                className={`w-3.5 h-3.5 ${isLiked ? 'fill-rose-500 text-rose-500' : ''}`}
              />
            </button>

            {/* Gallery Dots */}
            {gallery.length > 1 && (
              <div className="absolute bottom-2 right-2.5 flex items-center gap-1 rounded-full bg-white/95 dark:bg-zinc-900/90 px-1.5 py-1 shadow-xs">
                {gallery.map((_, gIdx) => (
                  <button
                    key={`${prod._id}-dot-${gIdx}`}
                    type="button"
                    aria-label={`Photo ${gIdx + 1}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setCardImgMap((m) => ({ ...m, [prod._id]: gIdx }));
                    }}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      gIdx === activeImgIdx
                        ? 'w-3.5 bg-[#FF5A00] dark:bg-[#F5C451]'
                        : 'w-1.5 bg-slate-300 dark:bg-zinc-600'
                    }`}
                  />
                ))}
              </div>
            )}
<<<<<<< HEAD

            {/* Delivery ETA Pill */}
            <span className="absolute bottom-2 left-2.5 inline-flex items-center gap-0.5 rounded-full bg-white/95 dark:bg-zinc-900/95 px-2 py-0.5 text-[10px] font-extrabold text-navy dark:text-amber-100 shadow-xs">
              <Zap className="w-2.5 h-2.5 text-[#FF5A00] dark:text-[#F5C451] fill-current" />
              {storeObj.avgPrepMinutes || 15}m
=======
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
>>>>>>> 5490cdad402c6a458b660446591a71b5537b2823
            </span>
          </div>

          {/* Card Body */}
          <div className="p-3.5 pb-2 space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500 truncate">
              {prod.brand || 'Local Pick'}
            </div>
            <h4 className="font-extrabold text-navy dark:text-white text-xs sm:text-sm line-clamp-2 min-h-9 group-hover:text-[#FF5A00] dark:group-hover:text-[#F5C451] transition">
              {prod.name}
            </h4>

            {/* Dynamic Product Rating */}
            <div className="flex items-center gap-1 pt-0.5">
              <div className="flex items-center gap-0.5">
                {[1, 2, 3, 4, 5].map((s) => (
                  <Star
                    key={s}
                    className={`w-3 h-3 ${
                      s <= Math.round(prod.ratingAvg || 0)
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-slate-300 dark:text-zinc-700'
                    }`}
                  />
                ))}
              </div>
              <span className="text-[10px] font-semibold text-slate-400 dark:text-zinc-400">
                {prod.ratingCount && prod.ratingCount > 0
                  ? `${(prod.ratingAvg || 0).toFixed(1)} (${prod.ratingCount})`
                  : 'No reviews'}
              </span>
            </div>
          </div>
        </div>

        {/* Footer: Variant + Price + Add Button */}
        <div className="px-3.5 pb-3.5 space-y-2.5">
          {prod.variants.length > 1 ? (
            <select
              value={variant._id}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) =>
                setSelectedVariantMap((m) => ({ ...m, [prod._id]: e.target.value }))
              }
              className="w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-[#0D0D12] px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-zinc-200 outline-none"
            >
              {prod.variants.map((v) => (
                <option key={v._id} value={v._id}>
                  {v.label} — {formatINR(v.pricePaise, currency)}
                </option>
              ))}
            </select>
          ) : (
            <div className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
              {variant.label}
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-sm sm:text-base font-black text-navy dark:text-white">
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
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex items-center gap-2 rounded-full bg-[#FF5A00] dark:bg-[#F5C451] px-2.5 py-1.5 text-white dark:text-zinc-950 shadow-sm"
              >
                <button
                  type="button"
                  onClick={() => updateCartQty(prod._id, variant._id, -1)}
                  className="hover:opacity-80 cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="text-xs font-black min-w-3 text-center">
                  {inCart.quantity}
                </span>
                <button
                  type="button"
                  onClick={() => updateCartQty(prod._id, variant._id, 1)}
                  className="hover:opacity-80 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  addToCart(storeObj, {
                    storeProductId: prod._id,
                    variantId: variant._id,
                    name: prod.name,
                    variantLabel: variant.label,
                    unitPricePaise: variant.pricePaise,
                    imageUrl: prod.imageUrl,
                  });
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5A00] dark:bg-[#F5C451] px-3.5 py-1.5 text-[11px] font-black uppercase tracking-wide text-white dark:text-zinc-950 shadow-sm hover:brightness-105 transition cursor-pointer"
              >
                <ShoppingCart className="w-3.5 h-3.5" />
                Add
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  // Compute location-based offers dynamically from available products & city config
  const discountedOffers = cityProducts
    .map((p) => {
      const v = p.variants[0];
      if (!v || v.mrpPaise <= v.pricePaise) return null;
      const pct = Math.round(((v.mrpPaise - v.pricePaise) / v.mrpPaise) * 100);
      return { product: p, variant: v, discountPct: pct, savingsPaise: v.mrpPaise - v.pricePaise };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => b.discountPct - a.discountPct);

  const topOffer = discountedOffers[0] || null;
  const maxDiscountPct = topOffer ? topOffer.discountPct : 30;
  const spotlightProduct = topOffer?.product || cityProducts[0] || null;
  const spotlightStore = spotlightProduct ? resolveProductStore(spotlightProduct) : null;
  const bestSellerProducts = cityProducts.slice(0, 3);
  const activeProductStore = activeProduct ? resolveProductStore(activeProduct) : null;

  // Build at least 4 OTT-style dynamic hero slides from the latest products & location offers
  const heroSlides = React.useMemo(() => {
    const slides: Array<{
      id: string;
      badge: string;
      title: string;
      highlight: string;
      subtitle: string;
      product: StoreProduct | null;
      store: Store | null;
    }> = [];

    const latestFour = cityProducts.slice(0, 4);
    latestFour.forEach((prod, i) => {
      const st = resolveProductStore(prod);
      slides.push({
        id: `prod-${prod._id}`,
        badge: i === 0 ? 'LATEST ARRIVAL' : `TRENDING PICK #${i + 1}`,
        title: prod.name,
        highlight: prod.brand || 'Fresh Local Find',
        subtitle:
          prod.description ||
          `Freshly stocked in ${detectedArea || selectedCity?.name || 'your area'} — delivered in ~${st?.avgPrepMinutes || 15} mins.`,
        product: prod,
        store: st,
      });
    });

    while (slides.length < 4) {
      const idx = slides.length;
      if (idx === 0) {
        slides.push({
          id: 'offer-express',
          badge: 'UPGRADE TO NEXT GEN',
          title: 'Next Gen Local Shopping',
          highlight: `Live in ${detectedArea || selectedCity?.name || 'Your Area'}`,
          subtitle:
            'Discover curated products available right in your location with lightning-fast delivery and exclusive neighborhood deals.',
          product: null,
          store: null,
        });
      } else if (idx === 1) {
        slides.push({
          id: 'offer-free-delivery',
          badge: 'ZERO DELIVERY FEE',
          title: `Free Delivery Above ${formatINR(selectedCity?.freeDeliveryAbovePaise || 29900, currency)}`,
          highlight: 'Fast Local Dispatch',
          subtitle: `Order daily essentials and groceries in ${detectedArea || selectedCity?.name || 'your town'} with zero delivery charges.`,
          product: null,
          store: null,
        });
      } else if (idx === 2) {
        slides.push({
          id: 'offer-flash',
          badge: 'LIMITED TIME OFFER',
          title: `Save Up To ${maxDiscountPct}% Today`,
          highlight: 'Neighborhood Flash Deals',
          subtitle:
            'Grab top discounts on local favorites before the countdown ends.',
          product: null,
          store: null,
        });
      } else {
        slides.push({
          id: 'offer-support',
          badge: 'TRUSTED LOCAL QUALITY',
          title: '15-Minute Express Delivery',
          highlight: 'Verified Local Sellers',
          subtitle:
            'Fresh, authentic products delivered straight to your doorstep with COD & UPI support.',
          product: null,
          store: null,
        });
      }
    }
    return slides;
  }, [cityProducts, detectedArea, selectedCity, currency, maxDiscountPct, stores]);

  const loopSlides = [...heroSlides, heroSlides[0]];

  useEffect(() => {
    if (heroSlideIdx > heroSlides.length) {
      setHeroTransition(false);
      setHeroSlideIdx(0);
    }
  }, [heroSlides.length, heroSlideIdx]);

  useEffect(() => {
    if (heroPaused || view !== 'shop' || activeProduct) return;
    const id = setInterval(() => {
      setHeroTransition(true);
      setHeroSlideIdx((prev) => (prev >= heroSlides.length ? 1 : prev + 1));
    }, 4500);
    return () => clearInterval(id);
  }, [heroPaused, heroSlides.length, view, activeProduct]);

  const handleHeroTransitionEnd = () => {
    if (heroSlideIdx === heroSlides.length) {
      setHeroTransition(false);
      setHeroSlideIdx(0);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => setHeroTransition(true));
      });
    }
  };

  return (
    <div className="min-h-screen overflow-x-clip ty-canvas flex flex-col transition-colors duration-300">
      {/* Top Announcement Bar (Design 2 & 3) */}
      <div className="bg-zinc-950 dark:bg-[#050507] text-white border-b border-zinc-800/80 py-1.5 px-4 text-[11px] font-semibold">
        <div className="mx-auto max-w-7xl flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5 text-amber-300">
              <Truck className="w-3.5 h-3.5" />
              Free Delivery Over {formatINR(selectedCity?.freeDeliveryAbovePaise || 29900, currency)}
            </span>
            <span className="hidden sm:inline text-zinc-400">|</span>
            <span className="hidden sm:inline text-zinc-200">
              🔥 Flash Deals Up To 50% OFF
            </span>
          </div>
          <div className="flex items-center gap-3 text-zinc-300">
            <span className="inline-flex items-center gap-1">
              <Zap className="w-3 h-3 text-[#FF5A00] dark:text-[#F5C451]" />
              Express 15-Min Delivery
            </span>
          </div>
        </div>
      </div>

      {/* Main Sticky Header */}
      <header className="sticky top-0 z-40 border-b border-orange-200/80 dark:border-[#D4AF37]/25 bg-white/95 dark:bg-[#0B0B0F]/95 backdrop-blur-md shadow-xs">
        <div className="mx-auto w-full flex max-w-7xl flex-nowrap items-center justify-between gap-1.5 sm:gap-3 px-2.5 sm:px-4 py-2 sm:py-3">
          {/* Logo + Mobile Menu + Live Location */}
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0 flex-1 md:flex-initial">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden inline-flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#15151C] text-navy dark:text-zinc-200 cursor-pointer"
            >
              <Menu className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setView('shop');
                setActiveProduct(null);
              }}
              className="flex items-center gap-2 text-left cursor-pointer hover:opacity-95 transition shrink-0"
            >
              <BrandLogo size="sm" className="[&_img]:h-6 sm:[&_img]:h-9" />
            </button>

            {/* Live GPS Location Pill */}
            <div className="relative min-w-0 flex-1 sm:flex-initial">
              <button
                type="button"
                onClick={() => setLocationMenuOpen((o) => !o)}
                className="flex items-center gap-1 sm:gap-2 rounded-full border border-orange-200 dark:border-[#D4AF37]/35 bg-orange-50/70 dark:bg-[#15151C] px-2 sm:px-3 py-1 sm:py-1.5 text-left transition hover:border-[#FF5A00] dark:hover:border-[#F5C451] cursor-pointer max-w-full min-w-0"
              >
                <span className="relative flex h-1.5 w-1.5 sm:h-2 sm:w-2 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-1.5 w-1.5 sm:h-2 sm:w-2 bg-emerald-500" />
                </span>
                <MapPin className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#FF5A00] dark:text-[#F5C451] shrink-0" />
                <span className="text-[11px] sm:text-xs font-extrabold text-navy dark:text-white min-w-0 sm:max-w-[180px] truncate">
                  {locating ? 'Detecting...' : locationLabel}
                </span>
              </button>

              {locationMenuOpen && (
                <div className="absolute left-0 mt-2 w-[calc(100vw-2rem)] max-w-72 rounded-2xl bg-white dark:bg-[#15151C] border border-slate-200 dark:border-zinc-800 shadow-2xl p-4 space-y-3 z-50">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-navy dark:text-white">
                      Your Delivery Location
                    </span>
                    <button
                      type="button"
                      onClick={() => setLocationMenuOpen(false)}
                      className="text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      detectLiveLocation(false);
                      setLocationMenuOpen(false);
                    }}
                    className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#FF5A00] dark:bg-[#F5C451] py-2.5 text-xs font-extrabold text-white dark:text-zinc-950 hover:brightness-105 transition cursor-pointer"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    {locating ? 'Detecting...' : 'Detect My Live Location'}
                  </button>

                  {/* Pincode / Area Input */}
                  <form
                    onSubmit={handleManualLocationSubmit}
                    className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-zinc-800"
                  >
                    <label className="text-[11px] font-bold text-slate-500 dark:text-zinc-400">
                      Check delivery by Indian pincode or area:
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={manualLocationInput}
                        onChange={(e) => setManualLocationInput(e.target.value)}
                        placeholder="Enter 6-digit pincode (e.g. 244715)"
                        className="ty-input flex-1 rounded-xl px-3 py-2 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={manualLocating || !manualLocationInput.trim()}
                        className="rounded-xl bg-slate-900 dark:bg-[#F5C451] px-3.5 py-2 text-xs font-extrabold text-white dark:text-zinc-950 disabled:opacity-40 cursor-pointer"
                      >
                        {manualLocating ? '...' : 'Check'}
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          </div>

          {/* Desktop Navigation Links */}
          <nav className="hidden lg:flex items-center gap-6 text-xs font-bold text-slate-600 dark:text-zinc-300">
            <button
              type="button"
              onClick={() => {
                setView('shop');
                setActiveProduct(null);
                setSelectedCategory('');
                setCategoriesMenuOpen(false);
              }}
              className={`py-1 transition cursor-pointer ${
                view === 'shop' && !activeProduct
                  ? 'text-[#FF5A00] dark:text-[#F5C451] font-extrabold'
                  : 'hover:text-[#FF5A00] dark:hover:text-[#F5C451]'
              }`}
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => {
                setCategoriesMenuOpen(false);
                scrollToSection(productsSectionRef);
              }}
              className="py-1 hover:text-[#FF5A00] dark:hover:text-[#F5C451] transition cursor-pointer"
            >
              Shop
            </button>

            {/* Categories Dropdown (4-5 items + View All) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setCategoriesMenuOpen((o) => !o)}
                className={`inline-flex items-center gap-1 py-1 transition cursor-pointer ${
                  view === 'categories'
                    ? 'text-[#FF5A00] dark:text-[#F5C451] font-extrabold'
                    : 'hover:text-[#FF5A00] dark:hover:text-[#F5C451]'
                }`}
              >
                <span>Categories</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {categoriesMenuOpen && (
                <div className="absolute left-0 mt-3 w-60 rounded-2xl bg-white dark:bg-[#15151C] border border-slate-200 dark:border-zinc-800 shadow-2xl p-2 z-50">
                  <ul className="space-y-0.5">
                    {categories.slice(0, 5).map((cat) => (
                      <li key={cat._id}>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCategory(cat._id);
                            setActiveProduct(null);
                            setView('categories');
                            setCategoriesMenuOpen(false);
                          }}
                          className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 dark:text-zinc-200 hover:bg-orange-50 dark:hover:bg-zinc-800/80 hover:text-[#FF5A00] dark:hover:text-[#F5C451] transition cursor-pointer text-left"
                        >
                          <CategoryIcon
                            name={cat.slug || cat.name}
                            className="w-4 h-4 text-[#FF5A00] dark:text-[#F5C451] shrink-0"
                          />
                          <span className="truncate">{cat.name}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-1.5 pt-1.5 border-t border-slate-100 dark:border-zinc-800">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory('');
                        setActiveProduct(null);
                        setView('categories');
                        setCategoriesMenuOpen(false);
                      }}
                      className="w-full flex items-center justify-between rounded-xl px-3 py-2 text-xs font-black text-[#FF5A00] dark:text-[#F5C451] hover:bg-orange-50 dark:hover:bg-zinc-800/80 transition cursor-pointer"
                    >
                      <span>View All Categories</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setCategoriesMenuOpen(false);
                scrollToSection(productsSectionRef);
              }}
              className="py-1 hover:text-[#FF5A00] dark:hover:text-[#F5C451] transition cursor-pointer"
            >
              Best Sellers
            </button>
          </nav>

          {/* Right Controls: Inline Search, Wishlist, Theme, Compact Cart, Profile (far right) */}
          <div className="order-2 md:order-3 flex items-center gap-1 sm:gap-2 shrink-0">
            {searchOpen ? (
              <div className="flex items-center gap-1.5 rounded-full border border-[#FF5A00] dark:border-[#F5C451] bg-white dark:bg-[#15151C] pl-2.5 pr-1.5 h-7 sm:h-8 w-36 sm:w-56 transition-all">
                <Search className="w-3.5 h-3.5 text-[#FF5A00] dark:text-[#F5C451] shrink-0" />
                <input
                  type="text"
                  autoFocus
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setView('shop');
                    setActiveProduct(null);
                  }}
                  placeholder={`Search in ${detectedArea || selectedCity?.name || 'area'}...`}
                  className="w-full bg-transparent text-xs text-navy dark:text-white outline-none placeholder:text-slate-400"
                />
                <button
                  type="button"
                  aria-label="Close search"
                  onClick={() => {
                    setSearch('');
                    setSearchOpen(false);
                  }}
                  className="rounded-full p-0.5 text-slate-400 hover:text-navy dark:hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                aria-label="Search products"
                title="Search products"
                onClick={() => setSearchOpen(true)}
                className={`relative inline-flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full border transition cursor-pointer ${
                  search.trim()
                    ? 'border-[#FF5A00] bg-orange-50 text-[#FF5A00] dark:border-[#F5C451] dark:bg-[#F5C451]/15 dark:text-[#F5C451]'
                    : 'border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#15151C] text-navy dark:text-zinc-200 hover:border-[#FF5A00] dark:hover:border-[#F5C451]'
                }`}
              >
                <Search className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Wishlist Icon Button */}
            <button
              type="button"
              aria-label="Wishlist"
              title="Wishlist"
              onClick={() => {
                setActiveProduct(null);
                setProfileMenuOpen(false);
                setView(view === 'wishlist' ? 'shop' : 'wishlist');
              }}
              className={`relative hidden min-[390px]:inline-flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full border transition cursor-pointer ${
                view === 'wishlist'
                  ? 'border-[#FF5A00] bg-orange-50 text-[#FF5A00] dark:border-[#F5C451] dark:bg-[#F5C451]/15 dark:text-[#F5C451]'
                  : 'border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#15151C] text-navy dark:text-zinc-200 hover:border-[#FF5A00] dark:hover:border-[#F5C451]'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${wishlistCount > 0 ? 'fill-rose-500 text-rose-500' : ''}`} />
              {wishlistCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#FF5A00] dark:bg-[#F5C451] px-1 text-[9px] font-black text-white dark:text-zinc-950 shadow-xs">
                  {wishlistCount}
                </span>
              )}
            </button>

            <div className="hidden min-[420px]:inline-flex">
              <ThemeToggle compact />
            </div>

            {/* Compact Cart Button (stays small when items are selected) */}
            <button
              type="button"
              aria-label="Shopping Cart"
              title={
                itemsCount > 0
                  ? `Cart (${itemsCount} items • ${formatINR(grandTotalPaise, currency)})`
                  : 'Shopping Cart'
              }
              onClick={() => setCartOpen(true)}
              className="relative inline-flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full bg-[#FF5A00] dark:bg-[#F5C451] text-white dark:text-zinc-950 shadow-xs hover:brightness-105 transition cursor-pointer"
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              {itemsCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-navy dark:bg-zinc-950 border border-white dark:border-[#F5C451] px-1 text-[9px] font-black text-white dark:text-[#F5C451]">
                  {itemsCount}
                </span>
              )}
            </button>

            {/* Profile Icon + Popover Card (Far Right) */}
            <div className="relative">
              <button
                type="button"
                aria-label="Profile"
                title={user ? user.name : 'Account'}
                onClick={() => setProfileMenuOpen((o) => !o)}
                className={`inline-flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full border transition cursor-pointer font-black text-xs ${
                  profileMenuOpen || user
                    ? 'border-[#FF5A00] bg-orange-50 text-[#FF5A00] dark:border-[#F5C451] dark:bg-[#F5C451]/15 dark:text-[#F5C451]'
                    : 'border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#15151C] text-navy dark:text-zinc-200 hover:border-[#FF5A00] dark:hover:border-[#F5C451]'
                }`}
              >
                {user ? (
                  <span>{user.name.charAt(0).toUpperCase()}</span>
                ) : (
                  <UserIcon className="w-3.5 h-3.5" />
                )}
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-3 w-64 rounded-2xl bg-white dark:bg-[#15151C] border border-slate-200 dark:border-zinc-800 shadow-2xl p-4 space-y-3 z-50">
                  {user ? (
                    <>
                      <div className="flex items-center gap-3 pb-3 border-b border-slate-100 dark:border-zinc-800">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#FF5A00] to-amber-500 dark:from-[#F5C451] dark:to-amber-600 text-sm font-black text-white dark:text-zinc-950">
                          {user.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-black text-navy dark:text-white truncate">
                            {user.name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                            +91 {user.phone}
                          </div>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveProduct(null);
                            setView('profile');
                            setProfileMenuOpen(false);
                          }}
                          className="w-full flex items-center justify-between rounded-xl px-3 py-2 text-xs font-bold text-slate-700 dark:text-zinc-200 hover:bg-orange-50 dark:hover:bg-zinc-800 transition cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <UserIcon className="w-3.5 h-3.5 text-[#FF5A00] dark:text-[#F5C451]" />
                            My Profile &amp; AI
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveProduct(null);
                            setView('orders');
                            setProfileMenuOpen(false);
                          }}
                          className="w-full flex items-center justify-between rounded-xl px-3 py-2 text-xs font-bold text-slate-700 dark:text-zinc-200 hover:bg-orange-50 dark:hover:bg-zinc-800 transition cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <Package className="w-3.5 h-3.5 text-[#FF5A00] dark:text-[#F5C451]" />
                            My Orders
                          </span>
                          <span className="rounded-full bg-slate-100 dark:bg-zinc-800 px-2 py-0.5 text-[10px] font-black">
                            {orders.length}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveProduct(null);
                            setView('wishlist');
                            setProfileMenuOpen(false);
                          }}
                          className="w-full flex items-center justify-between rounded-xl px-3 py-2 text-xs font-bold text-slate-700 dark:text-zinc-200 hover:bg-orange-50 dark:hover:bg-zinc-800 transition cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <Heart className="w-3.5 h-3.5 text-rose-500" />
                            My Wishlist
                          </span>
                          <span className="rounded-full bg-slate-100 dark:bg-zinc-800 px-2 py-0.5 text-[10px] font-black">
                            {wishlistCount}
                          </span>
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          logout();
                          navigate('/');
                        }}
                        className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-900/60 py-2 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        Sign Out
                      </button>
                    </>
                  ) : (
                    <div className="space-y-3 text-center">
                      <div className="flex h-11 w-11 mx-auto items-center justify-center rounded-full bg-orange-50 dark:bg-[#F5C451]/15 text-[#FF5A00] dark:text-[#F5C451]">
                        <UserIcon className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-xs font-black text-navy dark:text-white">
                          Welcome to TownYaar
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                          Sign in to track orders &amp; save addresses
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          setLoginModalOpen(true);
                        }}
                        className="ty-btn-accent w-full rounded-xl py-2.5 text-xs font-black uppercase tracking-wider cursor-pointer"
                      >
                        Sign In / Sign Up
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-3 sm:px-4 py-4 sm:py-6 space-y-8 sm:space-y-10 overflow-x-hidden">
        {cities.length === 0 ? (
          <div className="mx-auto max-w-xl ty-card rounded-3xl p-8 text-center space-y-3">
            <MapPin className="w-10 h-10 text-[#FF5A00] dark:text-[#F5C451] mx-auto" />
            <h2 className="text-xl font-extrabold text-navy dark:text-white">
              No Service Areas Launched Yet
            </h2>
            <p className="text-sm text-slate-600 dark:text-zinc-300">
              Sign in as Super Admin to configure cities, categories, and products.
            </p>
            <Link
              to="/superadmin/login"
              className="ty-btn-accent inline-block rounded-xl px-5 py-2.5 text-xs font-bold"
            >
              Open Super Admin Portal
            </Link>
          </div>
        ) : !serviceAvailable ? (
          <div className="mx-auto max-w-xl ty-card rounded-3xl p-8 sm:p-10 text-center space-y-4 my-8 animate-ty-enter">
            <div className="flex h-16 w-16 mx-auto items-center justify-center rounded-full bg-orange-50 dark:bg-[#F5C451]/15 text-[#FF5A00] dark:text-[#F5C451]">
              <MapPin className="w-8 h-8" />
            </div>
            <div className="space-y-1.5">
              <span className="inline-block rounded-full bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3 py-0.5 text-[11px] font-black uppercase tracking-wider text-rose-600 dark:text-rose-400">
                Service Not Available
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-navy dark:text-white">
                We haven&apos;t launched in{' '}
                {checkedPincodeInfo
                  ? `${checkedPincodeInfo.area}${checkedPincodeInfo.state ? `, ${checkedPincodeInfo.state}` : ''} (${checkedPincodeInfo.pincode})`
                  : locationLabel}{' '}
                yet!
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 max-w-md mx-auto leading-relaxed">
                TownYaar is expanding fast across India. Try another pincode or switch back to your
                live location to browse available products.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setLocationMenuOpen(true)}
                className="ty-btn-accent rounded-xl px-5 py-2.5 text-xs font-black uppercase tracking-wider cursor-pointer"
              >
                Try Another Pincode
              </button>
              <button
                type="button"
                onClick={() => detectLiveLocation(false)}
                className="rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#15151C] px-5 py-2.5 text-xs font-bold text-navy dark:text-white hover:border-[#FF5A00] dark:hover:border-[#F5C451] transition cursor-pointer inline-flex items-center gap-1.5"
              >
                <Navigation className="w-3.5 h-3.5 text-[#FF5A00] dark:text-[#F5C451]" />
                Use My Live Location
              </button>
            </div>
          </div>
        ) : view === 'categories' ? (
          <CategoriesPage
            categories={categories}
            products={cityProducts}
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
            renderProductCard={renderProductCard}
            onBackHome={() => {
              setSelectedCategory('');
              setView('shop');
            }}
            locationLabel={locationLabel}
          />
        ) : view === 'wishlist' ? (
          <div className="animate-ty-enter space-y-6 pb-10">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setView('shop')}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#15151C] px-4 py-2 text-xs font-bold text-navy dark:text-white hover:border-[#FF5A00] dark:hover:border-[#F5C451] transition cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back to Shop
                </button>
                <div>
                  <h1 className="text-xl sm:text-2xl font-black text-navy dark:text-white flex items-center gap-2">
                    <Heart className="w-5 h-5 fill-rose-500 text-rose-500" />
                    My Wishlist ({wishlistedProducts.length})
                  </h1>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Your saved items in {locationLabel}
                  </p>
                </div>
              </div>
            </div>

            {wishlistedProducts.length === 0 ? (
              <div className="ty-card rounded-3xl p-12 text-center space-y-3">
                <Heart className="w-12 h-12 text-slate-300 dark:text-zinc-600 mx-auto" />
                <h2 className="text-lg font-black text-navy dark:text-white">
                  Your Wishlist is Empty
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Tap the heart icon on any product card to save it here for later.
                </p>
                <button
                  type="button"
                  onClick={() => setView('shop')}
                  className="ty-btn-accent rounded-xl px-6 py-2.5 text-xs font-black uppercase tracking-wider cursor-pointer"
                >
                  Explore Products
                </button>
              </div>
            ) : (
              <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {wishlistedProducts.map((p, idx) => renderProductCard(p, idx))}
              </div>
            )}
          </div>
        ) : view === 'checkout' ? (
          <CheckoutPage
            user={user}
            selectedCity={selectedCity}
            detectedArea={detectedArea}
            cartStore={cartStore}
            cartItems={cartItems}
            currency={currency}
            itemsTotalPaise={itemsTotalPaise}
            deliveryFeePaise={deliveryFeePaise}
            grandTotalPaise={grandTotalPaise}
            addresses={addresses}
            selectedAddressId={selectedAddressId}
            onSelectAddress={setSelectedAddressId}
            onSaveNewAddress={handleSaveNewAddress}
            onUpdateAddress={handleUpdateAddress}
            onDeleteAddress={handleDeleteAddress}
            pinLat={pinLat}
            pinLng={pinLng}
            onPinChange={(lat, lng) => {
              setPinLat(lat);
              setPinLng(lng);
            }}
            customNote={customNote}
            onCustomNoteChange={setCustomNote}
            paymentMethod={paymentMethod}
            onPaymentMethodChange={setPaymentMethod}
            platformConfig={platformConfig}
            integrations={integrations}
            placingOrder={placingOrder}
            onUpdateCartQty={updateCartQty}
            onClearCart={clearCart}
            onPlaceOrder={handlePlaceOrder}
            onBackToShop={() => setView('shop')}
            onOpenLogin={() => setLoginModalOpen(true)}
          />
        ) : view === 'profile' ? (
          <CustomerProfileView
            user={user}
            cities={cities}
            aiEnabled={aiEnabled}
            onToggleAi={handleToggleAi}
            aiAvatar={aiAvatar}
            onSelectAiAvatar={handleSelectAiAvatar}
            onBackToShop={() => setView('shop')}
            onOpenLogin={() => setLoginModalOpen(true)}
          />
        ) : view === 'orders' ? (
          <OrdersView
            orders={orders}
            currency={currency}
            onBackToShop={() => setView('shop')}
            onCancelOrder={handleCancelOrder}
            onDeleteOrder={handleDeleteOrder}
            onSubmitReview={handleSubmitReview}
            onProductReviewed={() => loadMarketplace().catch(() => {})}
          />
        ) : activeProduct && activeProductStore ? (
          /* Product Detail View (Design 1) */
          <ProductDetailModal
            product={activeProduct}
            store={activeProductStore}
            relatedProducts={cityProducts.filter((p) => p._id !== activeProduct._id)}
            orders={orders}
            currency={currency}
            cartItems={cartItems}
            onClose={() => setActiveProduct(null)}
            onSelectProduct={(prod) => {
              setActiveProduct(prod);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onAddToCart={addToCart}
            onUpdateCartQty={updateCartQty}
            onBuyNow={handleBuyNow}
            onReviewSubmitted={() => loadMarketplace().catch(() => {})}
          />
        ) : (
          /* Storefront Home View (Unified Light & Dark Design) */
          <div className="space-y-12">
            {/* HERO SECTION — OTT-Style Auto-Sliding Latest Products Carousel (4+ Slides) */}
            <section
              onMouseEnter={() => setHeroPaused(true)}
              onMouseLeave={() => setHeroPaused(false)}
              className="relative rounded-3xl bg-gradient-to-br from-white via-[#FFF9F4] to-[#FFF2E6] dark:from-[#0F0F14] dark:via-[#13131A] dark:to-[#09090D] border border-orange-200/80 dark:border-[#D4AF37]/25 shadow-[0_14px_40px_-10px_rgba(255,90,0,0.14)] dark:shadow-[0_20px_50px_rgba(0,0,0,0.85)] overflow-hidden"
            >
              <div className="absolute right-0 top-0 h-full w-1/2 bg-[radial-gradient(circle_at_70%_45%,rgba(255,90,0,0.12),transparent_60%)] dark:bg-[radial-gradient(circle_at_70%_45%,rgba(255,90,0,0.20),transparent_60%)] pointer-events-none" />

              {/* Seamless Circular Horizontal Sliding Track */}
              <div
                onTransitionEnd={handleHeroTransitionEnd}
                className={`flex relative z-10 ${
                  heroTransition ? 'transition-transform duration-700 ease-in-out' : ''
                }`}
                style={{ transform: `translateX(-${heroSlideIdx * 100}%)` }}
              >
                {loopSlides.map((slide, sIdx) => (
                  <div
                    key={`${slide.id}-${sIdx}`}
                    className="w-full shrink-0 grid lg:grid-cols-12 items-center gap-5 sm:gap-8 p-4 sm:p-10 lg:p-12 pb-10 sm:pb-14"
                  >
                    {/* Left: Slide Info */}
                    <div className="lg:col-span-6 min-w-0 space-y-3 sm:space-y-5">
                      <div className="space-y-1.5 sm:space-y-2">
                        <p className="text-[11px] sm:text-xs font-black uppercase tracking-wider text-[#FF5A00] dark:text-[#F5C451]">
                          {slide.highlight}
                        </p>
                        <h1 className="text-xl sm:text-4xl lg:text-5xl font-black tracking-tight text-navy dark:text-white uppercase leading-[1.1] line-clamp-2">
                          {slide.title}
                        </h1>
                      </div>

                      <p className="text-xs sm:text-base text-slate-600 dark:text-zinc-400 max-w-lg leading-relaxed line-clamp-2">
                        {slide.subtitle}
                      </p>

                      <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 pt-1">
                        {slide.product && slide.store && slide.product.variants[0] ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setActiveProduct(slide.product)}
                              className="rounded-xl bg-[#FF5A00] hover:bg-[#FF6A1A] px-4 sm:px-6 py-2.5 sm:py-3 text-xs sm:text-sm font-black uppercase tracking-wider text-white shadow-[0_10px_25px_rgba(255,90,0,0.35)] transition inline-flex items-center gap-1.5 sm:gap-2 cursor-pointer"
                            >
                              View Product <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const p = slide.product!;
                                const v = p.variants[0];
                                addToCart(slide.store!, {
                                  storeProductId: p._id,
                                  variantId: v._id,
                                  name: p.name,
                                  variantLabel: v.label,
                                  unitPricePaise: v.pricePaise,
                                  imageUrl: p.imageUrl,
                                });
                              }}
                              className="rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#15151C] px-4 sm:px-5 py-2.5 sm:py-3 text-xs sm:text-sm font-extrabold text-navy dark:text-white hover:border-[#FF5A00] dark:hover:border-[#F5C451] transition cursor-pointer"
                            >
                              Add to Cart
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => scrollToSection(productsSectionRef)}
                            className="rounded-xl bg-[#FF5A00] hover:bg-[#FF6A1A] px-5 sm:px-7 py-2.5 sm:py-3.5 text-xs sm:text-sm font-black uppercase tracking-wider text-white shadow-[0_10px_25px_rgba(255,90,0,0.35)] transition inline-flex items-center gap-2 cursor-pointer"
                          >
                            Shop Now <ArrowRight className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Right: Slide Visual Stage */}
                    <div className="lg:col-span-6 min-w-0">
                      {slide.product && slide.store && slide.product.variants[0] ? (
                        (() => {
                          const sp = slide.product!;
                          const spStore = slide.store!;
                          const spVar = sp.variants[0];
                          const spDiscount =
                            spVar.mrpPaise > spVar.pricePaise
                              ? Math.round(((spVar.mrpPaise - spVar.pricePaise) / spVar.mrpPaise) * 100)
                              : 0;
                          return (
                            <div className="rounded-2xl sm:rounded-3xl bg-white/95 dark:bg-[#09090D] border border-orange-200/80 dark:border-zinc-800/90 p-4 sm:p-7 relative overflow-hidden shadow-lg dark:shadow-none">
                              <div className="absolute inset-x-12 bottom-0 h-1 bg-gradient-to-r from-transparent via-[#FF5A00] to-transparent opacity-85" />
                              <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-5">
                                <div
                                  onClick={() => setActiveProduct(sp)}
                                  className="relative h-32 w-32 sm:h-48 sm:w-48 shrink-0 rounded-2xl bg-slate-50 dark:bg-[#13131A] border border-slate-200/70 dark:border-zinc-800 flex items-center justify-center p-3 sm:p-4 cursor-pointer group overflow-hidden"
                                >
                                  <span className="absolute left-2.5 top-2.5 z-20 inline-flex items-center gap-1 rounded-full bg-[#FF5A00] dark:bg-[#F5C451] px-2.5 py-0.5 text-[10px] font-black uppercase text-white dark:text-zinc-950 shadow-sm">
                                    <Sparkles className="w-3 h-3" />
                                    {spDiscount > 0 ? `${spDiscount}% OFF` : 'NEW'}
                                  </span>
                                  {sp.imageUrl ? (
                                    <img
                                      src={sp.imageUrl}
                                      alt={sp.name}
                                      className="relative z-10 max-h-full max-w-full object-contain transition-transform duration-300 group-hover:scale-105"
                                    />
                                  ) : (
                                    <span className="text-5xl">🛍️</span>
                                  )}
                                </div>

                                <div className="flex-1 text-center sm:text-left space-y-2 min-w-0">
                                  <span className="text-[11px] font-black uppercase tracking-wider text-[#FF5A00] dark:text-[#F5C451]">
                                    {sp.brand || 'Latest Product'}
                                  </span>
                                  <h3
                                    onClick={() => setActiveProduct(sp)}
                                    className="text-lg sm:text-xl font-black text-navy dark:text-white leading-tight cursor-pointer hover:text-[#FF5A00] dark:hover:text-[#F5C451] transition line-clamp-2"
                                  >
                                    {sp.name}
                                  </h3>
                                  <div className="flex items-center justify-center sm:justify-start gap-1">
                                    {[1, 2, 3, 4, 5].map((s) => (
                                      <Star
                                        key={s}
                                        className={`w-3.5 h-3.5 ${
                                          s <= Math.round(sp.ratingAvg || 0)
                                            ? 'fill-amber-400 text-amber-400'
                                            : 'text-slate-300 dark:text-zinc-700'
                                        }`}
                                      />
                                    ))}
                                    <span className="ml-1 text-xs font-semibold text-slate-500 dark:text-zinc-400">
                                      {sp.ratingCount && sp.ratingCount > 0
                                        ? `${(sp.ratingAvg || 0).toFixed(1)} (${sp.ratingCount})`
                                        : 'No reviews yet'}
                                    </span>
                                  </div>
                                  <div className="flex items-baseline justify-center sm:justify-start gap-2 pt-1">
                                    <span className="text-2xl font-black text-[#FF5A00] dark:text-[#F5C451]">
                                      {formatINR(spVar.pricePaise, currency)}
                                    </span>
                                    {spVar.mrpPaise > spVar.pricePaise && (
                                      <span className="text-xs font-semibold text-slate-400 line-through">
                                        {formatINR(spVar.mrpPaise, currency)}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] font-bold text-slate-500 dark:text-zinc-400">
                                    ⚡ Delivery in ~{spStore.avgPrepMinutes || 15} mins • {spVar.label}
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        })()
                      ) : (
                        <div className="rounded-3xl bg-gradient-to-r from-[#FF5A00] to-rose-500 dark:from-[#171721] dark:to-[#1E1E2A] dark:border dark:border-[#F5C451]/30 p-6 sm:p-8 text-white space-y-4 shadow-lg">
                          <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-wider text-amber-200 dark:text-[#F5C451]">
                            <span>Live Offers • {detectedArea || selectedCity?.name}</span>
                            <span>
                              {String(countdown.hrs).padStart(2, '0')}h :{' '}
                              {String(countdown.mins).padStart(2, '0')}m :{' '}
                              {String(countdown.secs).padStart(2, '0')}s
                            </span>
                          </div>
                          <div className="text-2xl sm:text-3xl font-black">{slide.title}</div>
                          <p className="text-xs text-white/90 dark:text-zinc-300">{slide.subtitle}</p>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Centered OTT Carousel Dots */}
              <div className="absolute inset-x-0 bottom-4 z-20 flex items-center justify-center px-5">
                <div className="flex items-center gap-2">
                  {heroSlides.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      aria-label={`Go to slide ${idx + 1}`}
                      onClick={() => {
                        setHeroTransition(true);
                        setHeroSlideIdx(idx);
                      }}
                      className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                        idx === heroSlideIdx % heroSlides.length
                          ? 'w-8 bg-[#FF5A00] dark:bg-[#F5C451]'
                          : 'w-2 bg-slate-300 dark:bg-zinc-700 hover:bg-slate-400'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </section>

            {/* NEW ARRIVALS / FEATURED PRODUCTS IN YOUR LOCATION */}
            <section ref={productsSectionRef} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg sm:text-xl font-black tracking-tight text-navy dark:text-white dark:uppercase">
                    Featured Products in {detectedArea || selectedCity?.name}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Showing {cityProducts.length} products available for your location
                  </p>
                </div>
                {selectedCategory && (
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('')}
                    className="text-xs font-bold text-[#FF5A00] dark:text-[#F5C451] hover:underline cursor-pointer"
                  >
                    Clear Category Filter
                  </button>
                )}
              </div>

              {(() => {
                const shopProducts = selectedCategory
                  ? cityProducts.filter((p) => {
                      const catId =
                        p.categoryId && typeof p.categoryId === 'object'
                          ? p.categoryId._id
                          : String(p.categoryId || '');
                      return catId === selectedCategory;
                    })
                  : cityProducts;
                return shopProducts.length === 0 ? (
                  <div className="ty-card rounded-3xl p-10 text-center space-y-2">
                    <Package className="w-10 h-10 text-slate-300 dark:text-zinc-600 mx-auto" />
                    <p className="text-sm font-bold text-navy dark:text-white">
                      No products available in this location yet
                    </p>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">
                      Try clearing your search or switching your delivery location above.
                    </p>
                  </div>
                ) : (
                  <div className="grid gap-2.5 sm:gap-4 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                    {shopProducts.map((p, idx) => renderProductCard(p, idx))}
                  </div>
                );
              })()}
            </section>

            {/* BEST SELLERS HORIZONTAL CARDS (Design 2) */}
            {bestSellerProducts.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg sm:text-xl font-black tracking-tight text-navy dark:text-white dark:uppercase">
                    Best Sellers
                  </h2>
                </div>
                <div className="grid gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {bestSellerProducts.map((prod) => {
                    const storeObj = resolveProductStore(prod);
                    const variant = prod.variants[0];
                    if (!storeObj || !variant) return null;
                    return (
                      <div
                        key={`best-${prod._id}`}
                        onClick={() => setActiveProduct(prod)}
                        className="ty-card ty-card-interactive min-w-0 w-full overflow-hidden rounded-2xl p-3 sm:p-4 flex items-center gap-3 sm:gap-4 cursor-pointer"
                      >
                        <div className="relative h-20 w-20 sm:h-24 sm:w-24 shrink-0 rounded-xl bg-slate-50 dark:bg-[#0D0D12] flex items-center justify-center p-2">
                          <span className="absolute -top-2 -left-2 rounded-md bg-amber-400 px-1.5 py-0.5 text-[9px] font-black uppercase text-zinc-950">
                            Bestseller
                          </span>
                          {prod.imageUrl ? (
                            <img
                              src={prod.imageUrl}
                              alt={prod.name}
                              className="max-h-full max-w-full object-contain"
                            />
                          ) : (
                            <span className="text-3xl">🛍️</span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <h4
                            onClick={() => setActiveProduct(prod)}
                            className="text-sm font-extrabold text-navy dark:text-white truncate cursor-pointer hover:text-[#FF5A00] dark:hover:text-[#F5C451]"
                          >
                            {prod.name}
                          </h4>
                          <div className="text-sm font-black text-[#FF5A00] dark:text-[#F5C451]">
                            {formatINR(variant.pricePaise, currency)}
                          </div>
                          <div className="flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star key={s} className="w-3 h-3 fill-amber-400 text-amber-400" />
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              addToCart(storeObj, {
                                storeProductId: prod._id,
                                variantId: variant._id,
                                name: prod.name,
                                variantLabel: variant.label,
                                unitPricePaise: variant.pricePaise,
                                imageUrl: prod.imageUrl,
                              });
                            }}
                            className="mt-1 inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-[#F5C451] px-3 py-1.5 text-[11px] font-extrabold text-white dark:text-zinc-950 hover:opacity-90 transition cursor-pointer"
                          >
                            Quick Add <ShoppingCart className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* PROMOTIONAL FLASH SALE BANNER — Unified Light & Dark Design */}
            <section className="rounded-3xl bg-gradient-to-r from-white via-[#FFF7F0] to-[#FFEFE0] dark:from-[#14141B] dark:via-[#191922] dark:to-[#111116] border border-orange-200/80 dark:border-[#D4AF37]/30 p-5 sm:p-10 relative overflow-hidden shadow-sm">
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                <div className="w-full md:w-auto space-y-4">
                  <span className="text-xs font-black uppercase tracking-widest text-[#FF5A00] dark:text-[#FF6A1A]">
                    Limited Time Offer
                  </span>
                  <h3 className="text-2xl sm:text-4xl font-black text-navy dark:text-white uppercase">
                    Save Up To <span className="text-[#FF5A00] dark:text-[#FF6A1A]">30%</span>
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400">
                    Big savings on top local picks in {detectedArea || selectedCity?.name}.
                  </p>
                  <div className="grid grid-cols-4 gap-2 sm:flex sm:items-center sm:gap-2.5 w-full sm:w-auto">
                    {[
                      { v: countdown.days, l: 'DAYS' },
                      { v: countdown.hrs, l: 'HRS' },
                      { v: countdown.mins, l: 'MINS' },
                      { v: countdown.secs, l: 'SECS' },
                    ].map((t) => (
                      <div
                        key={t.l}
                        className="rounded-xl bg-white dark:bg-[#0B0B0F] border border-orange-200 dark:border-zinc-800 px-2 sm:px-3.5 py-2 text-center sm:min-w-[56px] shadow-xs"
                      >
                        <div className="text-sm sm:text-base font-black text-navy dark:text-white">
                          {String(t.v).padStart(2, '0')}
                        </div>
                        <div className="text-[9px] font-bold text-slate-400 dark:text-zinc-500">
                          {t.l}
                        </div>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => scrollToSection(productsSectionRef)}
                    className="hidden md:inline-flex rounded-xl bg-[#FF5A00] hover:bg-[#FF6A1A] px-6 py-3 text-xs font-black uppercase tracking-wider text-white items-center gap-2 cursor-pointer shadow-sm"
                  >
                    Shop Deals <ArrowRight className="w-4 h-4" />
                  </button>
                </div>

                {spotlightProduct && (
                  <button
                    type="button"
                    onClick={() => setActiveProduct(spotlightProduct)}
                    className="mx-auto md:mx-0 h-36 w-36 sm:h-44 sm:w-44 shrink-0 rounded-2xl bg-white dark:bg-[#0B0B0F] border border-orange-200/80 dark:border-zinc-800 p-4 flex items-center justify-center hover:border-[#FF5A00] dark:hover:border-[#F5C451] transition cursor-pointer shadow-md"
                  >
                    {spotlightProduct.imageUrl ? (
                      <img
                        src={spotlightProduct.imageUrl}
                        alt={spotlightProduct.name}
                        className="max-h-full max-w-full object-contain"
                      />
                    ) : (
                      <span className="text-4xl">🛍️</span>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => scrollToSection(productsSectionRef)}
                  className="md:hidden w-full justify-center rounded-xl bg-[#FF5A00] hover:bg-[#FF6A1A] px-6 py-3 text-xs font-black uppercase tracking-wider text-white inline-flex items-center gap-2 cursor-pointer shadow-sm"
                >
                  Shop Deals <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </section>
          </div>
        )}
      </main>

      {/* Slide-Over Shopping Cart Drawer (E-Commerce Format) */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="flex-1 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => setCartOpen(false)}
          />
          <div className="w-full max-w-md bg-white dark:bg-[#121216] h-full flex flex-col shadow-2xl border-l border-slate-200 dark:border-zinc-800">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-zinc-800">
              <div className="flex items-center gap-2">
                <ShoppingCart className="w-5 h-5 text-[#FF5A00] dark:text-[#F5C451]" />
                <h3 className="font-extrabold text-navy dark:text-white">
                  Shopping Cart ({itemsCount})
                </h3>
              </div>
              <div className="flex items-center gap-3">
                {cartItems.length > 0 && (
                  <button
                    type="button"
                    onClick={clearCart}
                    className="text-xs font-semibold text-rose-500 flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setCartOpen(false)}
                  className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <X className="w-5 h-5 text-slate-500 dark:text-zinc-400" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {cartItems.length === 0 ? (
                <div className="py-16 text-center space-y-3">
                  <ShoppingCart className="w-12 h-12 text-slate-200 dark:text-zinc-700 mx-auto" />
                  <p className="text-sm font-semibold text-slate-600 dark:text-zinc-300">
                    Your cart is empty
                  </p>
                  <button
                    type="button"
                    onClick={() => setCartOpen(false)}
                    className="ty-btn-accent rounded-xl px-5 py-2 text-xs font-bold cursor-pointer"
                  >
                    Browse Products
                  </button>
                </div>
              ) : (
                <>
                  {/* Free Delivery Progress Bar */}
                  {selectedCity && (
                    <div className="rounded-2xl bg-orange-50/80 dark:bg-[#191922] border border-orange-200/80 dark:border-zinc-800 p-3.5 space-y-2">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-navy dark:text-white">
                          {itemsTotalPaise >= selectedCity.freeDeliveryAbovePaise
                            ? '🎉 You unlocked FREE delivery!'
                            : `Add ${formatINR(selectedCity.freeDeliveryAbovePaise - itemsTotalPaise, currency)} more for FREE delivery`}
                        </span>
                        <span className="text-[#FF5A00] dark:text-[#F5C451]">
                          ⚡ ~{(cartStore?.avgPrepMinutes || 15) + 10}m
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-orange-200/60 dark:bg-zinc-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#FF5A00] dark:bg-[#F5C451] transition-all duration-300"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.round(
                                (itemsTotalPaise / Math.max(1, selectedCity.freeDeliveryAbovePaise)) *
                                  100
                              )
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Itemized Cart Cards with Product Thumbnails */}
                  <div className="space-y-3">
                    {cartItems.map((item) => (
                      <div
                        key={`${item.storeProductId}-${item.variantId}`}
                        className="flex items-center gap-3 rounded-2xl border border-slate-200/80 dark:border-zinc-800 bg-slate-50/50 dark:bg-[#16161D] p-3"
                      >
                        <div className="h-14 w-14 shrink-0 rounded-xl bg-white dark:bg-[#0D0D12] border border-slate-200/60 dark:border-zinc-800 flex items-center justify-center p-1 overflow-hidden">
                          {item.imageUrl ? (
                            <img
                              src={item.imageUrl}
                              alt={item.name}
                              className="max-h-full max-w-full object-contain"
                            />
                          ) : (
                            <span className="text-xl">🛍️</span>
                          )}
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-xs font-extrabold text-navy dark:text-white truncate">
                            {item.name}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                            {item.variantLabel} • {formatINR(item.unitPricePaise, currency)}
                          </p>
                          <div className="flex items-center gap-2 pt-0.5">
                            <div className="inline-flex items-center gap-2 rounded-lg bg-[#FF5A00] dark:bg-[#F5C451] px-2 py-1 text-white dark:text-zinc-950">
                              <button
                                type="button"
                                onClick={() =>
                                  updateCartQty(item.storeProductId, item.variantId, -1)
                                }
                                className="cursor-pointer"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="text-xs font-black px-0.5">{item.quantity}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateCartQty(item.storeProductId, item.variantId, 1)
                                }
                                className="cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        </div>

                        <div className="text-right space-y-1">
                          <div className="text-xs font-black text-navy dark:text-white">
                            {formatINR(item.unitPricePaise * item.quantity, currency)}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              updateCartQty(item.storeProductId, item.variantId, -item.quantity)
                            }
                            title="Remove item"
                            className="text-[10px] font-semibold text-slate-400 hover:text-rose-500 cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>

            {cartItems.length > 0 && (
              <div className="border-t border-slate-200 dark:border-zinc-800 p-5 bg-slate-50 dark:bg-[#0D0D12] space-y-3">
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-600 dark:text-zinc-400">
                    <span>Subtotal</span>
                    <span>{formatINR(itemsTotalPaise, currency)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600 dark:text-zinc-400">
                    <span>Estimated Delivery</span>
                    <span>
                      {deliveryFeePaise === 0 ? (
                        <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                          FREE
                        </span>
                      ) : (
                        formatINR(deliveryFeePaise, currency)
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between font-black text-navy dark:text-white text-sm pt-1.5 border-t border-slate-200/70 dark:border-zinc-800">
                    <span>Total</span>
                    <span className="text-[#FF5A00] dark:text-[#F5C451]">
                      {formatINR(grandTotalPaise, currency)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setCartOpen(false);
                    setActiveProduct(null);
                    setView('checkout');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="ty-btn-accent w-full rounded-xl py-3.5 text-sm font-black uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  Proceed to Checkout <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Rich Multi-Column Footer (Design 3) */}
      <footer className="border-t border-orange-200/80 dark:border-[#D4AF37]/25 bg-white dark:bg-[#08080B] mt-12">
        <div className="mx-auto max-w-7xl px-4 py-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3">
            <BrandLogo size="md" />
            <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
              Your neighborhood hyperlocal marketplace. Everything your town needs, delivered fast to
              your particular location.
            </p>
          </div>

          <div className="space-y-2.5 text-xs">
            <h4 className="font-black uppercase tracking-wider text-navy dark:text-white">
              Shop
            </h4>
            <ul className="space-y-1.5 text-slate-500 dark:text-zinc-400">
              <li>
                <button
                  type="button"
                  onClick={() => scrollToSection(productsSectionRef)}
                  className="hover:text-[#FF5A00] dark:hover:text-[#F5C451] cursor-pointer"
                >
                  All Products
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('');
                    setActiveProduct(null);
                    setView('categories');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="hover:text-[#FF5A00] dark:hover:text-[#F5C451] cursor-pointer"
                >
                  Categories
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => scrollToSection(productsSectionRef)}
                  className="hover:text-[#FF5A00] dark:hover:text-[#F5C451] cursor-pointer"
                >
                  Best Sellers
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5 text-xs">
            <h4 className="font-black uppercase tracking-wider text-navy dark:text-white">
              Portals &amp; Support
            </h4>
            <ul className="space-y-1.5 text-slate-500 dark:text-zinc-400">
              <li>
                <Link
                  to="/store-owner/login"
                  className="hover:text-[#FF5A00] dark:hover:text-[#F5C451]"
                >
                  Store Owner Portal
                </Link>
              </li>
              <li>
                <Link
                  to="/delivery-partner/login"
                  className="hover:text-[#FF5A00] dark:hover:text-[#F5C451]"
                >
                  Delivery Partner
                </Link>
              </li>
              <li>
                <Link to="/admin/login" className="hover:text-[#FF5A00] dark:hover:text-[#F5C451]">
                  Admin
                </Link>
              </li>
              {platformConfig?.supportPhone && <li>Support: {platformConfig.supportPhone}</li>}
            </ul>
          </div>

          <div className="space-y-3 text-xs">
            <h4 className="font-black uppercase tracking-wider text-navy dark:text-white">
              Stay Connected
            </h4>
            <p className="text-slate-500 dark:text-zinc-400">
              Subscribe for flash deals &amp; local offers.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newsletterEmail.trim()) return;
                showToast('Subscribed for local deals!');
                setNewsletterEmail('');
              }}
              className="flex gap-2"
            >
              <input
                type="email"
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                placeholder="Enter your email"
                className="ty-input flex-1 rounded-xl px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="rounded-xl bg-[#FF5A00] dark:bg-[#F5C451] px-3 py-2 text-white dark:text-zinc-950 font-black cursor-pointer"
              >
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
            <div className="flex flex-wrap gap-1.5 pt-1 text-[10px] font-bold text-slate-500 dark:text-zinc-400">
              <span className="rounded bg-slate-100 dark:bg-zinc-800 px-2 py-0.5">COD</span>
              <span className="rounded bg-slate-100 dark:bg-zinc-800 px-2 py-0.5">UPI</span>
              <span className="rounded bg-slate-100 dark:bg-zinc-800 px-2 py-0.5">VISA</span>
              <span className="rounded bg-slate-100 dark:bg-zinc-800 px-2 py-0.5">GPay</span>
            </div>
          </div>
        </div>
        <div className="border-t border-slate-100 dark:border-zinc-900 py-4 px-4 text-center text-[11px] text-slate-400 dark:text-zinc-500">
          © {new Date().getFullYear()} {platformConfig?.brandName || 'TownYaar'}. All rights
          reserved.
        </div>
      </footer>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="flex-1 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="w-72 max-w-full bg-white dark:bg-[#121216] h-full p-5 overflow-y-auto shadow-2xl space-y-5 border-r border-slate-200 dark:border-zinc-800">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-3">
              <BrandLogo size="sm" />
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-full p-1 text-slate-400 hover:text-navy dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setView('shop');
                  setActiveProduct(null);
                  setSelectedCategory('');
                  setMobileMenuOpen(false);
                }}
                className="w-full text-left rounded-xl px-3 py-2.5 text-navy dark:text-white hover:bg-orange-50 dark:hover:bg-zinc-800 transition cursor-pointer"
              >
                Home
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  scrollToSection(productsSectionRef);
                }}
                className="w-full text-left rounded-xl px-3 py-2.5 text-navy dark:text-white hover:bg-orange-50 dark:hover:bg-zinc-800 transition cursor-pointer"
              >
                Shop Products
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveProduct(null);
                  setView('wishlist');
                  setMobileMenuOpen(false);
                }}
                className="w-full flex items-center justify-between rounded-xl px-3 py-2.5 text-navy dark:text-white hover:bg-orange-50 dark:hover:bg-zinc-800 transition cursor-pointer"
              >
                <span>Wishlist</span>
                {wishlistCount > 0 && (
                  <span className="rounded-full bg-[#FF5A00] dark:bg-[#F5C451] px-2 py-0.5 text-[10px] font-black text-white dark:text-zinc-950">
                    {wishlistCount}
                  </span>
                )}
              </button>
              {user && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveProduct(null);
                    setView('orders');
                    setMobileMenuOpen(false);
                  }}
                  className="w-full flex items-center justify-between rounded-xl px-3 py-2.5 text-navy dark:text-white hover:bg-orange-50 dark:hover:bg-zinc-800 transition cursor-pointer"
                >
                  <span>My Orders</span>
                  <span className="rounded-full bg-slate-100 dark:bg-zinc-800 px-2 py-0.5 text-[10px] font-black">
                    {orders.length}
                  </span>
                </button>
              )}
            </div>

            <div className="space-y-2 border-t border-slate-100 dark:border-zinc-800 pt-4">
              <div className="text-[11px] font-black uppercase tracking-wider text-slate-400 dark:text-zinc-500 px-2">
                Categories
              </div>
              <ul className="space-y-1">
                {categories.slice(0, 5).map((cat) => (
                  <li key={`mob-${cat._id}`}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory(cat._id);
                        setActiveProduct(null);
                        setView('categories');
                        setMobileMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 dark:text-zinc-200 hover:bg-orange-50 dark:hover:bg-zinc-800 transition cursor-pointer text-left"
                    >
                      <CategoryIcon
                        name={cat.slug || cat.name}
                        className="w-4 h-4 text-[#FF5A00] dark:text-[#F5C451] shrink-0"
                      />
                      <span className="truncate">{cat.name}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('');
                  setActiveProduct(null);
                  setView('categories');
                  setMobileMenuOpen(false);
                }}
                className="w-full flex items-center justify-between rounded-xl px-3 py-2 text-xs font-black text-[#FF5A00] dark:text-[#F5C451] hover:bg-orange-50 dark:hover:bg-zinc-800 transition cursor-pointer"
              >
                <span>View All Categories</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 dark:border-zinc-800 pt-4 px-2">
              <span className="text-xs font-bold text-slate-600 dark:text-zinc-300">Appearance</span>
              <ThemeToggle compact />
            </div>
          </div>
        </div>
      )}

      {/* Login Pop-Up Modal */}
      {loginModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => setLoginModalOpen(false)}
          />
          <div className="relative z-10 w-full max-w-md ty-card rounded-3xl p-6 sm:p-7 shadow-2xl animate-ty-enter">
            <button
              type="button"
              aria-label="Close login modal"
              onClick={() => setLoginModalOpen(false)}
              className="absolute right-4 top-4 rounded-full p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-zinc-800 hover:text-navy dark:hover:text-white transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <PortalAuthForm
              portalRole="customer"
              badgeText="Customer Account"
              title="Sign In & Sign Up"
              subtitle="Order groceries, food & local essentials across your town"
              allowSignUp={true}
              icon={ShoppingBag}
              isModal={true}
              onSuccess={() => setLoginModalOpen(false)}
            />
          </div>
        </div>
      )}
      {/* Draggable YaarAI Mood & Shopping Assistant */}
      {aiEnabled && (
        <AiShoppingAssistant
          cityId={selectedCity?._id}
          areaLabel={detectedArea || selectedCity?.name}
          currency={currency}
          avatarUrl={aiAvatar}
          resolveStore={resolveProductStore}
          onAddToCart={addToCart}
          onViewProduct={(prod) => {
            setActiveProduct(prod);
            setView('shop');
          }}
        />
      )}
    </div>
  );
}
