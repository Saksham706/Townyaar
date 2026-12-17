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
import {
  playNotificationChime,
  startRingtoneLoop,
  stopRingtoneLoop,
  unlockRingtoneAudio,
} from '../utils/ringtone';
import {
  registerPushServiceWorker,
  requestWebPushPermission,
  showWebPushNotification,
} from '../utils/webPush';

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
  soundEnabled: boolean;
  toggleSound: () => void;
  pushPermission: NotificationPermission;
  requestPushPermission: () => Promise<void>;
  activeRingtoneAlert: { title: string; message: string; variant: 'store' | 'rider' } | null;
  dismissRingtoneAlert: () => void;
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
    try {
      const raw = localStorage.getItem('ty_cart_store');
      return raw ? JSON.parse(raw) : null;
    } catch {
      localStorage.removeItem('ty_cart_store');
      return null;
    }
  });
  const [cartItems, setCartItems] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem('ty_cart_items');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      localStorage.removeItem('ty_cart_items');
      return [];
    }
  });
  const [socket, setSocket] = useState<Socket | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ty_sound_enabled') !== '0';
    } catch {
      return true;
    }
  });
  const [pushPermission, setPushPermission] = useState<NotificationPermission>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default'
  );
  const [activeRingtoneAlert, setActiveRingtoneAlert] = useState<{
    title: string;
    message: string;
    variant: 'store' | 'rider';
  } | null>(null);

  const toggleSound = useCallback(() => {
    unlockRingtoneAudio();
    setSoundEnabled((prev) => {
      const next = !prev;
      localStorage.setItem('ty_sound_enabled', next ? '1' : '0');
      if (!next) stopRingtoneLoop();
      return next;
    });
  }, []);

  const dismissRingtoneAlert = useCallback(() => {
    stopRingtoneLoop();
    setActiveRingtoneAlert(null);
  }, []);

  const requestPushPermission = useCallback(async () => {
    unlockRingtoneAudio();
    const perm = await requestWebPushPermission();
    setPushPermission(perm);
    if (perm === 'granted') {
      showWebPushNotification('TownYaar Alerts Enabled', 'You will now receive real-time order & dispatch notifications.');
    }
  }, []);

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
    registerPushServiceWorker();
    const unlock = () => unlockRingtoneAudio();
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => window.removeEventListener('pointerdown', unlock);
  }, [refreshCities, refreshConfig]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    let activeSocket: Socket | null = null;
    // Defer socket creation by one tick so React StrictMode's immediate
    // mount -> unmount -> remount cycle in dev cancels the first timer
    // instead of aborting an in-flight WebSocket handshake.
    // Reconnects whenever user?._id changes so socket.handshake.auth.token stays in sync.
    const timer = window.setTimeout(() => {
      const token = getToken();
      activeSocket = io(import.meta.env.VITE_SOCKET_URL || '/', {
        transports: ['polling', 'websocket'],
        auth: token ? { token } : undefined,
      });
      setSocket(activeSocket);
    }, 0);

    return () => {
      window.clearTimeout(timer);
      if (activeSocket) {
        activeSocket.disconnect();
      }
    };
  }, [user?._id]);

  useEffect(() => {
    if (!socket) return;
    const joinRooms = () => {
      const rooms: string[] = [];
      if (user) {
        rooms.push(`user:${user._id}`);
        if (user.role === 'delivery_partner') rooms.push(`rider:${user._id}`);
        if (user.role === 'super_admin') rooms.push('admin');
        if (user.assignedGridIds && user.assignedGridIds.length > 0) {
          user.assignedGridIds.forEach((gid) => rooms.push(`grid:${gid}`));
        }
      }
      if (selectedCityId) rooms.push(`city:${selectedCityId}`);
      if (rooms.length > 0) socket.emit('join', rooms);
    };
    joinRooms();
    socket.on('connect', joinRooms);
    return () => {
      socket.off('connect', joinRooms);
    };
  }, [socket, user, selectedCityId]);

  useEffect(() => {
    if (!socket || !user) return;

    const handleOrderCreated = (order: { orderNumber?: string; storeId?: { name?: string }; storeGridId?: string }) => {
      const orderNum = order?.orderNumber || 'New Order';
      if (user.role === 'store_owner') {
        if (soundEnabled) startRingtoneLoop('store');
        setActiveRingtoneAlert({
          title: `New Order ${orderNum}`,
          message: 'A customer placed an order at your nearest store. Please confirm!',
          variant: 'store',
        });
        showWebPushNotification(`New Order ${orderNum}`, 'Tap to confirm and auto-assign nearest rider.', `order-new-${orderNum}`, '/store-owner');
      } else if (user.role === 'city_manager' || user.role === 'super_admin') {
        if (soundEnabled) playNotificationChime();
        showWebPushNotification(`Order Placed: ${orderNum}`, `Zone ${order?.storeGridId || 'City'}`, `admin-new-${orderNum}`);
      }
    };

    const handleRiderAssigned = (order: {
      orderNumber?: string;
      deliveryPartnerId?: { _id?: string; name?: string } | string;
      storeId?: { name?: string };
      riderToStoreKm?: number;
    }) => {
      const riderId =
        typeof order?.deliveryPartnerId === 'string'
          ? order.deliveryPartnerId
          : order?.deliveryPartnerId?._id;
      const orderNum = order?.orderNumber || 'Order';

      if (user.role === 'delivery_partner' && riderId === user._id) {
        if (soundEnabled) startRingtoneLoop('rider');
        setActiveRingtoneAlert({
          title: `Delivery Assigned: ${orderNum}`,
          message: `Pickup at ${order?.storeId?.name || 'Store'} (${order?.riderToStoreKm ?? 0} km away)`,
          variant: 'rider',
        });
        showWebPushNotification(`New Delivery: ${orderNum}`, `Pickup from ${order?.storeId?.name || 'Store'}`, `rider-assign-${orderNum}`, '/delivery-partner');
      } else if (user.role === 'customer') {
        if (soundEnabled) playNotificationChime();
        showWebPushNotification(`Rider Assigned (${orderNum})`, 'A delivery partner is on the way to the store.', `cust-assign-${orderNum}`);
      }
    };

    const handleOrderUpdated = (order: { orderNumber?: string; status?: string; customerId?: { _id?: string } | string }) => {
      const custId = typeof order?.customerId === 'string' ? order.customerId : order?.customerId?._id;
      const orderNum = order?.orderNumber || 'Order';
      if (user.role === 'customer' && custId === user._id) {
        if (soundEnabled) playNotificationChime();
        showWebPushNotification(`Order ${orderNum}: ${order?.status}`, 'Your order status just updated.', `cust-upd-${orderNum}-${order?.status}`);
      }
    };

    socket.on('order:created', handleOrderCreated);
    socket.on('rider:assigned', handleRiderAssigned);
    socket.on('order:updated', handleOrderUpdated);
    return () => {
      socket.off('order:created', handleOrderCreated);
      socket.off('rider:assigned', handleRiderAssigned);
      socket.off('order:updated', handleOrderUpdated);
    };
  }, [socket, user, soundEnabled]);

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
    if (getToken()) {
      apiFetch('/auth/logout', { method: 'POST' }).catch(() => {});
    }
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
        soundEnabled,
        toggleSound,
        pushPermission,
        requestPushPermission,
        activeRingtoneAlert,
        dismissRingtoneAlert,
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
