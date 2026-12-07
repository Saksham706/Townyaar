import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { apiFetch, clearTokens, getToken, setTokens } from '../api/client';
import { City, Store, User, UserRole } from '../types';

export interface CartItem {
  storeProductId: string;
  variantId: string;
  name: string;
  variantLabel: string;
  unitPricePaise: number;
  imageUrl: string;
  quantity: number;
}

interface AppContextValue {
  user: User | null;
  loadingAuth: boolean;
  cities: City[];
  selectedCity: City | null;
  setSelectedCityId: (id: string) => void;
  refreshUser: () => Promise<void>;
  loginWithTokens: (user: User, accessToken: string, refreshToken: string) => void;
  demoLogin: (role: UserRole) => Promise<User>;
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
  const [user, setUser] = useState<User | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [cities, setCities] = useState<City[]>([]);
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

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3500);
  }, []);

  const setSelectedCityId = useCallback((id: string) => {
    setSelectedCityIdState(id);
    localStorage.setItem('ty_city_id', id);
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
    apiFetch<{ cities: City[] }>('/cities')
      .then((d) => {
        setCities(d.cities);
        if (!selectedCityId && d.cities.length > 0) {
          setSelectedCityId(d.cities[0]._id);
        }
      })
      .catch(() => {});
  }, [selectedCityId, setSelectedCityId]);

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
  };

  const demoLogin = async (role: UserRole): Promise<User> => {
    const data = await apiFetch<{ user: User; accessToken: string; refreshToken: string }>(
      '/auth/demo-login',
      {
        method: 'POST',
        body: JSON.stringify({ role }),
      }
    );
    loginWithTokens(data.user, data.accessToken, data.refreshToken);
    showToast(`Switched to ${data.user.name} (${role.replace('_', ' ')})`);
    return data.user;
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
        user,
        loadingAuth,
        cities,
        selectedCity,
        setSelectedCityId,
        refreshUser,
        loginWithTokens,
        demoLogin,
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
