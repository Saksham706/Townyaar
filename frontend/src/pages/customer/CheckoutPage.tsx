import React, { useState } from 'react';
import {
  ArrowLeft,
  Banknote,
  CheckCircle2,
  Clock,
  CreditCard,
  MapPin,
  Minus,
  Pencil,
  Plus,
  QrCode,
  ShoppingBag,
  Trash2,
  Zap,
} from 'lucide-react';
import { formatINR } from '../../api/client';
import { CartItem } from '../../context/AppContext';
import { Address, City, IntegrationsConfig, PlatformConfig, Store, User } from '../../types';
import { LeafletMapPicker } from '../../components/LeafletMapPicker';
import { forwardGeocodeQuery } from '../../utils/locationApi';

interface CheckoutPageProps {
  user: User | null;
  selectedCity: City | null;
  detectedArea: string;
  cartStore: Store | null;
  cartItems: CartItem[];
  currency: string;
  itemsTotalPaise: number;
  deliveryFeePaise: number;
  grandTotalPaise: number;
  addresses: Address[];
  selectedAddressId: string;
  onSelectAddress: (id: string) => void;
  onSaveNewAddress: (payload: {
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
  }) => Promise<boolean>;
  onUpdateAddress: (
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
  ) => Promise<boolean>;
  onDeleteAddress: (id: string) => Promise<void>;
  pinLat: number | null;
  pinLng: number | null;
  onPinChange: (lat: number, lng: number) => void;
  customNote: string;
  onCustomNoteChange: (note: string) => void;
  paymentMethod: 'cod' | 'upi_on_delivery' | 'online';
  onPaymentMethodChange: (method: 'cod' | 'upi_on_delivery' | 'online') => void;
  platformConfig: PlatformConfig | null;
  integrations: IntegrationsConfig | null;
  placingOrder: boolean;
  onUpdateCartQty: (storeProductId: string, variantId: string, delta: number) => void;
  onClearCart: () => void;
  onPlaceOrder: () => void;
  onBackToShop: () => void;
  onOpenLogin: () => void;
}

export function CheckoutPage({
  user,
  selectedCity,
  detectedArea,
  cartStore,
  cartItems,
  currency,
  itemsTotalPaise,
  deliveryFeePaise,
  grandTotalPaise,
  addresses,
  selectedAddressId,
  onSelectAddress,
  onSaveNewAddress,
  onUpdateAddress,
  onDeleteAddress,
  pinLat,
  pinLng,
  onPinChange,
  customNote,
  onCustomNoteChange,
  paymentMethod,
  onPaymentMethodChange,
  platformConfig,
  integrations,
  placingOrder,
  onUpdateCartQty,
  onClearCart,
  onPlaceOrder,
  onBackToShop,
  onOpenLogin,
}: CheckoutPageProps) {
  const [showNewAddressForm, setShowNewAddressForm] = useState(addresses.length === 0);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [deliverySpeed, setDeliverySpeed] = useState<'express' | 'standard'>('express');
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [mapPinTouched, setMapPinTouched] = useState(false);

  // Full Address Form State
  const [label, setLabel] = useState('Home');
  const [recipientName, setRecipientName] = useState(user?.name || '');
  const [recipientPhone, setRecipientPhone] = useState(user?.phone || '');
  const [fullAddress, setFullAddress] = useState('');
  const [landmark, setLandmark] = useState('');
  const [cityName, setCityName] = useState(detectedArea || selectedCity?.name || '');
  const [stateName, setStateName] = useState(selectedCity?.state || '');
  const [pincode, setPincode] = useState('');
  const [savingAddr, setSavingAddr] = useState(false);

  const startCreateAddress = () => {
    setEditingAddressId(null);
    setLabel('Home');
    setRecipientName(user?.name || '');
    setRecipientPhone(user?.phone || '');
    setFullAddress('');
    setLandmark('');
    setCityName(selectedCity?.name || detectedArea || '');
    setStateName(selectedCity?.state || '');
    setPincode('');
    setMapPinTouched(false);
    if (selectedCity) {
      onPinChange(selectedCity.center.lat, selectedCity.center.lng);
    }
    setShowNewAddressForm(true);
  };

  const startEditAddress = (addr: Address) => {
    setEditingAddressId(addr._id);
    setLabel(addr.label || 'Home');
    setRecipientName(addr.recipientName || user?.name || '');
    setRecipientPhone(addr.recipientPhone || user?.phone || '');
    setFullAddress(addr.fullAddress || '');
    setLandmark(addr.landmark || '');
    setCityName(addr.cityName || selectedCity?.name || '');
    setStateName(addr.state || selectedCity?.state || '');
    setPincode(addr.pincode || '');
    setMapPinTouched(false);
    onPinChange(addr.location.lat, addr.location.lng);
    setShowNewAddressForm(true);
  };

  const handleAddressSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenLogin();
      return;
    }
    setSavingAddr(true);

    let resolvedLat = pinLat ?? selectedCity?.center.lat ?? 29.3949;
    let resolvedLng = pinLng ?? selectedCity?.center.lng ?? 79.1265;

    // If user didn't manually drag the GPS pin, geocode the entered address or snap to service city
    if (!mapPinTouched) {
      let geocoded = false;
      const q = [fullAddress, landmark, cityName, stateName, pincode].filter(Boolean).join(', ');
      const geo = await forwardGeocodeQuery(q);
      if (geo) {
        resolvedLat = geo.lat;
        resolvedLng = geo.lng;
        geocoded = true;
      }

      if (
        !geocoded &&
        selectedCity &&
        cityName.trim().toLowerCase().includes(selectedCity.name.toLowerCase())
      ) {
        resolvedLat = selectedCity.center.lat;
        resolvedLng = selectedCity.center.lng;
      }
    }

    const payload = {
      label,
      recipientName: recipientName.trim(),
      recipientPhone: recipientPhone.trim(),
      fullAddress: fullAddress.trim(),
      landmark: landmark.trim(),
      cityName: cityName.trim(),
      state: stateName.trim(),
      pincode: pincode.trim(),
      lat: resolvedLat,
      lng: resolvedLng,
    };

    const ok = editingAddressId
      ? await onUpdateAddress(editingAddressId, payload)
      : await onSaveNewAddress(payload);

    setSavingAddr(false);
    if (ok) {
      setShowNewAddressForm(false);
      setEditingAddressId(null);
      setMapPinTouched(false);
      setFullAddress('');
      setLandmark('');
      setPincode('');
    }
  };

  if (cartItems.length === 0) {
    return (
      <div className="ty-card rounded-3xl p-12 text-center space-y-4 max-w-lg mx-auto my-8">
        <ShoppingBag className="w-12 h-12 text-slate-300 dark:text-zinc-600 mx-auto" />
        <h2 className="text-xl font-black text-navy dark:text-white">Your Cart is Empty</h2>
        <p className="text-xs text-slate-500 dark:text-zinc-400">
          Add products from your location to proceed to checkout.
        </p>
        <button
          type="button"
          onClick={onBackToShop}
          className="ty-btn-accent rounded-xl px-6 py-3 text-xs font-black uppercase tracking-wider cursor-pointer"
        >
          Browse Products
        </button>
      </div>
    );
  }

  return (
    <div className="animate-ty-enter space-y-6 pb-10">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToShop}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#15151C] px-4 py-2 text-xs font-bold text-navy dark:text-white hover:border-[#FF5A00] dark:hover:border-[#F5C451] transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Continue Shopping
          </button>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-navy dark:text-white">
              Checkout &amp; Delivery
            </h1>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Complete your delivery details and choose a payment method
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClearCart}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-500 hover:underline cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Clear Cart
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12 items-start">
        {/* LEFT COLUMN: Address, Delivery Method, Payment Method */}
        <div className="lg:col-span-8 space-y-6">
          {/* STEP 1: DELIVERY ADDRESS */}
          <section className="ty-card rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-zinc-800 pb-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FF5A00] dark:bg-[#F5C451] text-xs font-black text-white dark:text-zinc-950">
                  1
                </span>
                <h2 className="text-base font-black text-navy dark:text-white">
                  Delivery Address
                </h2>
              </div>
              {addresses.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (showNewAddressForm) {
                      setShowNewAddressForm(false);
                      setEditingAddressId(null);
                    } else {
                      startCreateAddress();
                    }
                  }}
                  className="text-xs font-extrabold text-[#FF5A00] dark:text-[#F5C451] hover:underline cursor-pointer"
                >
                  {showNewAddressForm ? 'Cancel' : '+ Add New Address'}
                </button>
              )}
            </div>

            {!user && (
              <div className="rounded-2xl bg-orange-50 dark:bg-[#F5C451]/10 border border-orange-200 dark:border-[#F5C451]/30 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs font-semibold text-navy dark:text-amber-100">
                  Sign in to save addresses and place your order.
                </div>
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="rounded-xl bg-[#FF5A00] dark:bg-[#F5C451] px-4 py-2 text-xs font-black text-white dark:text-zinc-950 cursor-pointer"
                >
                  Sign In / Sign Up
                </button>
              </div>
            )}

            {/* Saved Addresses Radio Cards */}
            {addresses.length > 0 && !showNewAddressForm && (
              <div className="grid gap-3 sm:grid-cols-2">
                {addresses.map((addr) => {
                  const selected = addr._id === selectedAddressId;
                  return (
                    <div
                      key={addr._id}
                      onClick={() => onSelectAddress(addr._id)}
                      className={`text-left rounded-2xl p-4 border transition cursor-pointer space-y-1.5 relative ${
                        selected
                          ? 'border-[#FF5A00] bg-orange-50/70 dark:border-[#F5C451] dark:bg-[#F5C451]/10 shadow-xs'
                          : 'border-slate-200 dark:border-zinc-800 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 rounded-md bg-orange-50 text-[#FF5A00] border border-orange-200 dark:bg-zinc-800 dark:text-[#F5C451] dark:border-zinc-700 px-2 py-0.5 text-[10px] font-black uppercase">
                          <MapPin className="w-2.5 h-2.5 text-[#FF5A00] dark:text-[#F5C451]" />
                          {addr.label}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label="Edit address"
                            title="Edit address"
                            onClick={(e) => {
                              e.stopPropagation();
                              startEditAddress(addr);
                            }}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-white dark:hover:bg-zinc-800 hover:text-[#FF5A00] dark:hover:text-[#F5C451] transition cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="Delete address"
                            title="Delete address"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteAddress(addr._id);
                            }}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 hover:text-rose-600 dark:hover:text-rose-400 transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                          {selected && (
                            <CheckCircle2 className="w-4 h-4 text-[#FF5A00] dark:text-[#F5C451]" />
                          )}
                        </div>
                      </div>
                      {(addr.recipientName || addr.recipientPhone) && (
                        <div className="text-xs font-extrabold text-navy dark:text-white">
                          {addr.recipientName} {addr.recipientPhone ? `• ${addr.recipientPhone}` : ''}
                        </div>
                      )}
                      <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed">
                        {addr.fullAddress}
                        {addr.landmark ? `, ${addr.landmark}` : ''}
                      </p>
                      {(addr.cityName || addr.state || addr.pincode) && (
                        <p className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                          {[addr.cityName, addr.state, addr.pincode].filter(Boolean).join(', ')}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Full E-Commerce New Address Form */}
            {(showNewAddressForm || addresses.length === 0) && (
              <form
                onSubmit={handleAddressSubmit}
                className="space-y-4 rounded-2xl bg-slate-50/80 dark:bg-[#0E0E13] p-4 sm:p-5 border border-slate-200 dark:border-zinc-800"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-navy dark:text-white">
                    {editingAddressId ? 'Edit Delivery Address' : 'New Delivery Address'}
                  </span>
                  <div className="flex gap-1.5">
                    {['Home', 'Work', 'Other'].map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setLabel(tag)}
                        className={`rounded-lg px-3 py-1 text-[11px] font-bold border transition cursor-pointer ${
                          label === tag
                            ? 'border-[#FF5A00] bg-[#FF5A00] text-white dark:border-[#F5C451] dark:bg-[#F5C451] dark:text-zinc-950'
                            : 'border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-300'
                        }`}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={recipientName}
                      onChange={(e) => setRecipientName(e.target.value)}
                      placeholder="e.g. Aarav Sharma"
                      className="ty-input w-full rounded-xl px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                      Mobile Number *
                    </label>
                    <input
                      type="tel"
                      required
                      value={recipientPhone}
                      onChange={(e) => setRecipientPhone(e.target.value)}
                      placeholder="10-digit mobile number"
                      className="ty-input w-full rounded-xl px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                    House / Flat No., Building, Street *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullAddress}
                    onChange={(e) => setFullAddress(e.target.value)}
                    placeholder="House No. 42, Sector / Street Name"
                    className="ty-input w-full rounded-xl px-3 py-2 text-xs"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                      Locality / Landmark
                    </label>
                    <input
                      type="text"
                      value={landmark}
                      onChange={(e) => setLandmark(e.target.value)}
                      placeholder="Near Main Market / Temple"
                      className="ty-input w-full rounded-xl px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                      Pincode *
                    </label>
                    <input
                      type="text"
                      required
                      pattern="[0-9]{6}"
                      maxLength={6}
                      value={pincode}
                      onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="6-digit Pincode (e.g. 244715)"
                      className="ty-input w-full rounded-xl px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                      City / Town *
                    </label>
                    <input
                      type="text"
                      required
                      value={cityName}
                      onChange={(e) => setCityName(e.target.value)}
                      placeholder="City"
                      className="ty-input w-full rounded-xl px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                      State *
                    </label>
                    <input
                      type="text"
                      required
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      placeholder="State"
                      className="ty-input w-full rounded-xl px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                {/* Optional Map Pin */}
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setShowMapPicker((m) => !m)}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#FF5A00] dark:text-[#F5C451] hover:underline cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    {showMapPicker ? 'Hide Map Pin' : 'Adjust Exact GPS Pin on Map'}
                  </button>
                  {showMapPicker && pinLat !== null && pinLng !== null && (
                    <LeafletMapPicker
                      lat={pinLat}
                      lng={pinLng}
                      onChange={(lat, lng) => {
                        setMapPinTouched(true);
                        onPinChange(lat, lng);
                      }}
                      height="170px"
                    />
                  )}
                </div>

                <button
                  type="submit"
                  disabled={savingAddr}
                  className="ty-btn-accent rounded-xl px-5 py-2.5 text-xs font-black uppercase tracking-wider disabled:opacity-50 cursor-pointer"
                >
                  {savingAddr
                    ? 'Saving...'
                    : editingAddressId
                      ? 'Update Address'
                      : 'Save & Deliver Here'}
                </button>
              </form>
            )}
          </section>

          {/* STEP 2: DELIVERY METHOD & INSTRUCTIONS */}
          <section className="ty-card rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2.5 border-b border-slate-100 dark:border-zinc-800 pb-3">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FF5A00] dark:bg-[#F5C451] text-xs font-black text-white dark:text-zinc-950">
                2
              </span>
              <h2 className="text-base font-black text-navy dark:text-white">
                Delivery Method &amp; Instructions
              </h2>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setDeliverySpeed('express')}
                className={`text-left rounded-2xl p-4 border transition cursor-pointer flex items-start gap-3 ${
                  deliverySpeed === 'express'
                    ? 'border-[#FF5A00] bg-orange-50/70 dark:border-[#F5C451] dark:bg-[#F5C451]/10'
                    : 'border-slate-200 dark:border-zinc-800'
                }`}
              >
                <Zap className="w-5 h-5 text-[#FF5A00] dark:text-[#F5C451] shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-extrabold text-navy dark:text-white">
                    Express Local Delivery
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                    Arrives in ~{(cartStore?.avgPrepMinutes || 15) + 10} mins
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setDeliverySpeed('standard')}
                className={`text-left rounded-2xl p-4 border transition cursor-pointer flex items-start gap-3 ${
                  deliverySpeed === 'standard'
                    ? 'border-[#FF5A00] bg-orange-50/70 dark:border-[#F5C451] dark:bg-[#F5C451]/10'
                    : 'border-slate-200 dark:border-zinc-800'
                }`}
              >
                <Clock className="w-5 h-5 text-[#FF5A00] dark:text-[#F5C451] shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-extrabold text-navy dark:text-white">
                    Standard Delivery
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                    Flexible 45–60 min delivery window
                  </div>
                </div>
              </button>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                Delivery Instructions (Optional)
              </label>
              <input
                type="text"
                value={customNote}
                onChange={(e) => onCustomNoteChange(e.target.value)}
                placeholder="e.g. Call when outside, leave at security desk..."
                className="ty-input w-full rounded-xl px-3.5 py-2.5 text-xs"
              />
            </div>
          </section>

          {/* STEP 3: PAYMENT METHOD */}
          <section className="ty-card rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2.5 border-b border-slate-100 dark:border-zinc-800 pb-3">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FF5A00] dark:bg-[#F5C451] text-xs font-black text-white dark:text-zinc-950">
                3
              </span>
              <h2 className="text-base font-black text-navy dark:text-white">
                Payment Method
              </h2>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              {[
                {
                  id: 'cod' as const,
                  label: 'Cash on Delivery',
                  sub: 'Pay cash at doorstep',
                  icon: Banknote,
                  enabled: true,
                },
                {
                  id: 'upi_on_delivery' as const,
                  label: 'Doorstep UPI',
                  sub: 'GPay / PhonePe / QR',
                  icon: QrCode,
                  enabled: Boolean(platformConfig?.upiId),
                },
                {
                  id: 'online' as const,
                  label: 'Pay Online',
                  sub: 'Cards, UPI & Netbanking',
                  icon: CreditCard,
                  enabled: Boolean(integrations?.razorpayConfigured),
                },
              ].map((m) => {
                const Icon = m.icon;
                const active = paymentMethod === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={!m.enabled}
                    onClick={() => onPaymentMethodChange(m.id)}
                    className={`text-left rounded-2xl p-4 border transition disabled:opacity-40 cursor-pointer space-y-1.5 ${
                      active
                        ? 'border-[#FF5A00] bg-orange-50/70 dark:border-[#F5C451] dark:bg-[#F5C451]/10'
                        : 'border-slate-200 dark:border-zinc-800'
                    }`}
                  >
                    <Icon
                      className={`w-5 h-5 ${
                        active
                          ? 'text-[#FF5A00] dark:text-[#F5C451]'
                          : 'text-slate-500 dark:text-zinc-400'
                      }`}
                    />
                    <div className="text-xs font-extrabold text-navy dark:text-white">
                      {m.label}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400">{m.sub}</div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN: STICKY ORDER SUMMARY */}
        <aside className="lg:col-span-4 ty-card rounded-3xl p-5 sm:p-6 space-y-5 lg:sticky lg:top-24">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-3">
            <h2 className="text-base font-black text-navy dark:text-white">Order Summary</h2>
            <span className="text-xs font-bold text-slate-500 dark:text-zinc-400">
              {cartItems.reduce((s, i) => s + i.quantity, 0)} items
            </span>
          </div>

          <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
            {cartItems.map((item) => (
              <div
                key={`${item.storeProductId}-${item.variantId}`}
                className="flex items-center gap-3"
              >
                <div className="h-12 w-12 shrink-0 rounded-xl bg-slate-50 dark:bg-[#0D0D12] border border-slate-200/70 dark:border-zinc-800 flex items-center justify-center p-1 overflow-hidden">
                  {item.imageUrl ? (
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : (
                    <span className="text-lg">🛍️</span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-navy dark:text-white truncate">
                    {item.name}
                  </p>
                  <p className="text-[11px] text-slate-400 dark:text-zinc-400">
                    {item.variantLabel} • {formatINR(item.unitPricePaise, currency)}
                  </p>
                  <div className="mt-1 inline-flex items-center gap-2 rounded-lg bg-slate-100 dark:bg-zinc-800 px-2 py-0.5 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => onUpdateCartQty(item.storeProductId, item.variantId, -1)}
                      className="hover:text-[#FF5A00] cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span>{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() => onUpdateCartQty(item.storeProductId, item.variantId, 1)}
                      className="hover:text-[#FF5A00] cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <div className="text-xs font-black text-navy dark:text-white">
                  {formatINR(item.unitPricePaise * item.quantity, currency)}
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-2 border-t border-slate-100 dark:border-zinc-800 pt-4 text-xs">
            <div className="flex justify-between text-slate-600 dark:text-zinc-400">
              <span>Subtotal</span>
              <span>{formatINR(itemsTotalPaise, currency)}</span>
            </div>
            <div className="flex justify-between text-slate-600 dark:text-zinc-400">
              <span>Delivery Fee</span>
              <span>
                {deliveryFeePaise === 0 ? (
                  <span className="text-emerald-600 dark:text-emerald-400 font-bold">FREE</span>
                ) : (
                  formatINR(deliveryFeePaise, currency)
                )}
              </span>
            </div>
            <div className="flex justify-between font-black text-base text-navy dark:text-white pt-2 border-t border-slate-100 dark:border-zinc-800">
              <span>Total</span>
              <span className="text-[#FF5A00] dark:text-[#F5C451]">
                {formatINR(grandTotalPaise, currency)}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={placingOrder}
            onClick={onPlaceOrder}
            className="ty-btn-accent w-full rounded-xl py-3.5 text-sm font-black uppercase tracking-wider disabled:opacity-50 cursor-pointer"
          >
            {placingOrder
              ? 'Placing Order...'
              : user
                ? `Place Order • ${formatINR(grandTotalPaise, currency)}`
                : 'Sign In to Place Order'}
          </button>
        </aside>
      </div>
    </div>
  );
}
