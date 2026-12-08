import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { apiFetch, clearTokens, getToken, setTokens } from '../api/client';
import {
  City,
  IntegrationsConfig,
  PlatformConfig,
  Store,
  User,
  UserRole,
} from '../types';

export interface CartItem {
  storeProductId: string;
  variantId: string;
  name: string;
  variantLabel: string;
  unitPricePaise: number;
  imageUrl: string;
  quantity: number;
}

export function getRoleHomePath(role?: UserRole): string {
  switch (role) {
    case 'store_owner':
      return '/store-owner';
    case 'delivery_partner':
      return '/delivery-partner';
    case 'city_manager':
      return '/admin';
    case 'super_admin':
      return '/superadmin';
    default:
      return '/';
  }
}

export function getRoleLoginPath(role?: UserRole): string {
  switch (role) {
    case 'store_owner':
      return '/store-owner/login';
    case 'delivery_partner':
      return '/delivery-partner/login';
    case 'city_manager':
      return '/admin/login';
    case 'super_admin':
      return '/superadmin/login';
    default:
      return '/login';
  }
}

export type ThemeMode = 'light' | 'dark';

interface AppContextValue {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  user: User | null;
  loadingAuth: boolean;
  cities: City[];
  selectedCity: City | null;
  setSelectedCityId: (id: string) => void;
  refreshCities: () => Promise<void>;
  platformConfig: PlatformConfig | null;
  integrations: IntegrationsConfig | null;
  hasSuperAdmin: boolean;
  refreshConfig: () => Promise<void>;
  refreshUser: () => Promise<void>;
  loginWithTokens: (user: User, accessToken: string, refreshToken: string) => void;
  logout: () => void;
  cartStore: Store | null;
  cartItems: CartItem[];
  addToCart: (store: Store, item: Omit<CartItem, 'quantity'>) => void;
  updateCartQty: (storeProductId: string, variantId: string, delta: number) => void;
  clearCart: () => void;
  socket: Socket | null;
  toast: string | null;
  showToast: (msg: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('ty_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });
  const [user, setUser] = useState<User | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [cities, setCities] = useState<City[]>([]);
  const [platformConfig, setPlatformConfig] = useState<PlatformConfig | null>(null);
  const [integrations, setIntegrations] = useState<IntegrationsConfig | null>(null);
  const [hasSuperAdmin, setHasSuperAdmin] = useState(true);
  const [selectedCityId, setSelectedCityIdState] = useState<string>(
    () => localStorage.getItem('ty_city_id') || ''
  );
  const [cartStore, setCartStore] = useState<Store | null>(() => {
    const raw = localStorage.getItem('ty_cart_store');
    return raw ? JSON.parse(raw) : null;
  });
  const [cartItems, setCartItems] = useState<CartItem[]>(() => {
    const raw = localStorage.getItem('ty_cart_items');
    return raw ? JSON.parse(raw) : [];
  });
  const [socket, setSocket] = useState<Socket | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
    localStorage.setItem('ty_theme', next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      localStorage.setItem('ty_theme', next);
      return next;
    });
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3500);
  }, []);

  const setSelectedCityId = useCallback((id: string) => {
    setSelectedCityIdState(id);
    localStorage.setItem('ty_city_id', id);
  }, []);

  const refreshCities = useCallback(async () => {
    try {
      const d = await apiFetch<{ cities: City[] }>('/cities');
      setCities(d.cities);
      if (d.cities.length > 0 && !d.cities.some((c) => c._id === selectedCityId)) {
        setSelectedCityId(d.cities[0]._id);
      }
    } catch {
      setCities([]);
    }
  }, [selectedCityId, setSelectedCityId]);

  const refreshConfig = useCallback(async () => {
    try {
      const d = await apiFetch<{
        config: PlatformConfig;
        integrations: IntegrationsConfig;
        hasSuperAdmin: boolean;
      }>('/config/public');
      setPlatformConfig(d.config);
      setIntegrations(d.integrations);
      setHasSuperAdmin(d.hasSuperAdmin);
    } catch {
      // ignore initial network errors
    }
  }, []);

  const refreshUser = useCallback(async () => {
    if (!getToken()) {
      setUser(null);
      setLoadingAuth(false);
      return;
    }
    try {
      const data = await apiFetch<{ user: User }>('/auth/me');
      setUser(data.user);
    } catch {
      clearTokens();
      setUser(null);
    } finally {
      setLoadingAuth(false);
    }
  }, []);

  useEffect(() => {
    refreshCities();
    refreshConfig();
  }, [refreshCities, refreshConfig]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    const s = io('/', { transports: ['websocket', 'polling'] });
    setSocket(s);
    return () => {
      s.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!socket || !user) return;
    const rooms = [`user:${user._id}`];
    if (selectedCityId) rooms.push(`city:${selectedCityId}`);
    if (user.role === 'delivery_partner') rooms.push(`rider:${user._id}`);
    socket.emit('join', rooms);
  }, [socket, user, selectedCityId]);

  useEffect(() => {
    if (cartStore) localStorage.setItem('ty_cart_store', JSON.stringify(cartStore));
    else localStorage.removeItem('ty_cart_store');
    localStorage.setItem('ty_cart_items', JSON.stringify(cartItems));
  }, [cartStore, cartItems]);

  const loginWithTokens = (u: User, accessToken: string, refreshToken: string) => {
    setTokens(accessToken, refreshToken);
    setUser(u);
    if (u.cityId) {
      const cid = typeof u.cityId === 'string' ? u.cityId : u.cityId._id;
      setSelectedCityId(cid);
    }
    refreshConfig();
  };

  const logout = () => {
    clearTokens();
    setUser(null);
    showToast('Logged out');
  };

  const addToCart = (store: Store, item: Omit<CartItem, 'quantity'>) => {
    if (cartStore && cartStore._id !== store._id && cartItems.length > 0) {
      const ok = window.confirm(
        `Your cart has items from ${cartStore.name}. Clear cart and start a new order from ${store.name}?`
      );
      if (!ok) return;
      setCartStore(store);
      setCartItems([{ ...item, quantity: 1 }]);
      showToast(`Added ${item.name} from ${store.name}`);
      return;
    }

    setCartStore(store);
    setCartItems((prev) => {
      const idx = prev.findIndex(
        (p) => p.storeProductId === item.storeProductId && p.variantId === item.variantId
      );
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1 };
        return copy;
      }
      return [...prev, { ...item, quantity: 1 }];
    });
    showToast(`Added ${item.name}`);
  };

  const updateCartQty = (storeProductId: string, variantId: string, delta: number) => {
    setCartItems((prev) => {
      const next = prev
        .map((item) =>
          item.storeProductId === storeProductId && item.variantId === variantId
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((i) => i.quantity > 0);
      if (next.length === 0) setCartStore(null);
      return next;
    });
  };

  const clearCart = () => {
    setCartItems([]);
    setCartStore(null);
  };

  const selectedCity = cities.find((c) => c._id === selectedCityId) || cities[0] || null;

  return (
    <AppContext.Provider
      value={{
        theme,
        setTheme,
        toggleTheme,
        user,
        loadingAuth,
        cities,
        selectedCity,
        setSelectedCityId,
        refreshCities,
        platformConfig,
        integrations,
        hasSuperAdmin,
        refreshConfig,
        refreshUser,
        loginWithTokens,
        logout,
        cartStore,
        cartItems,
        addToCart,
        updateCartQty,
        clearCart,
        socket,
        toast,
        showToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
