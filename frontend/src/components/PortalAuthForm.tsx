import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Phone, ArrowRight, ShieldCheck, LucideIcon } from 'lucide-react';
import { apiFetch } from '../api/client';
import { getRoleHomePath, useApp } from '../context/AppContext';
import { User, UserRole } from '../types';
import { BrandLogo } from './BrandLogo';

interface PortalAuthProps {
  portalRole: UserRole;
  title: string;
  subtitle: string;
  allowSignUp: boolean;
  icon: LucideIcon;
  badgeText: string;
  onSuccess?: () => void;
  isModal?: boolean;
}

export function PortalAuthForm({
  portalRole,
  title,
  subtitle,
  allowSignUp,
  icon: Icon,
  badgeText,
  onSuccess,
  isModal = false,
}: PortalAuthProps) {
  const { user, cities, selectedCity, hasSuperAdmin, loginWithTokens, platformConfig, showToast } =
    useApp();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [name, setName] = useState('');
  const [cityId, setCityId] = useState(selectedCity?._id || '');
  const [vehicleType, setVehicleType] = useState<'bike' | 'scooter' | 'cycle' | 'ev'>('bike');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [step, setStep] = useState<'form' | 'otp'>('form');
  const [canBootstrap, setCanBootstrap] = useState(false);
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isModal && user && user.role === portalRole) {
      navigate(getRoleHomePath(user.role), { replace: true });
    }
  }, [isModal, user, portalRole, navigate]);

  useEffect(() => {
    if (!cityId && selectedCity?._id) {
      setCityId(selectedCity._id);
    }
  }, [cityId, selectedCity]);

  const isBootstrapSuperAdmin = portalRole === 'super_admin' && !hasSuperAdmin;

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await apiFetch<{
        devOtp?: string;
        canBootstrapSuperAdmin: boolean;
      }>('/auth/send-otp', {
        method: 'POST',
        body: JSON.stringify({
          phone,
          portalRole,
          mode: allowSignUp ? mode : 'signin',
        }),
      });
      setCanBootstrap(res.canBootstrapSuperAdmin);
      setDevOtp(res.devOtp || null);
      setStep('otp');
      showToast('OTP sent to your mobile');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send OTP');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const needsName = (allowSignUp && mode === 'signup') || canBootstrap;
      const payload: Record<string, unknown> = {
        phone,
        otp,
        portalRole,
        mode: allowSignUp ? mode : 'signin',
      };

      if (needsName) {
        payload.name = name.trim();
        if (cityId || selectedCity?._id) payload.cityId = cityId || selectedCity?._id;
        if (portalRole === 'delivery_partner') {
          payload.vehicleType = vehicleType;
          payload.vehicleNumber = vehicleNumber;
        }
      }

      const res = await apiFetch<{ user: User; accessToken: string; refreshToken: string }>(
        '/auth/verify-otp',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );

      loginWithTokens(res.user, res.accessToken, res.refreshToken);
      showToast(`Signed in as ${res.user.name}`);
      if (onSuccess) {
        onSuccess();
      } else {
        navigate(getRoleHomePath(res.user.role), { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid or expired OTP');
    } finally {
      setBusy(false);
    }
  };

  const resetForm = (nextMode: 'signin' | 'signup') => {
    setMode(nextMode);
    setStep('form');
    setOtp('');
    setError('');
    setDevOtp(null);
  };

  return (
    <div className={isModal ? 'w-full' : 'mx-auto max-w-md px-4 py-12 animate-ty-enter'}>
      <div className={isModal ? 'space-y-5' : 'ty-card rounded-3xl p-7 space-y-5'}>
        <div className="text-center space-y-3">
          <div className="mx-auto flex flex-col items-center gap-2.5">
            <BrandLogo size="lg" />
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF2E5] dark:bg-[#D4AF37]/15 border border-orange-200 dark:border-[#D4AF37]/40 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-navy dark:text-[#F5C451]">
              <Icon className="w-3.5 h-3.5 text-[#FF5A00] dark:text-[#F5C451]" />
              <span>{badgeText}</span>
            </div>
          </div>
          <h1 className="text-xl font-black text-navy dark:text-[#F5C451]">{title}</h1>
          <p className="text-xs text-slate-500 dark:text-zinc-400">{subtitle}</p>
        </div>

        {allowSignUp && step === 'form' && (
          <div className="grid grid-cols-2 rounded-xl bg-[#FFF3E7] dark:bg-[#0A0A0E] border border-orange-200/60 dark:border-[#D4AF37]/25 p-1">
            <button
              type="button"
              onClick={() => resetForm('signin')}
              className={`rounded-lg py-2 text-xs font-bold transition cursor-pointer ${
                mode === 'signin'
                  ? 'bg-white dark:bg-gradient-to-r dark:from-[#F5C451] dark:to-[#D4AF37] text-[#FF5A00] dark:text-[#09090B] shadow-xs'
                  : 'text-slate-600 dark:text-zinc-400'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => resetForm('signup')}
              className={`rounded-lg py-2 text-xs font-bold transition cursor-pointer ${
                mode === 'signup'
                  ? 'bg-white dark:bg-gradient-to-r dark:from-[#F5C451] dark:to-[#D4AF37] text-[#FF5A00] dark:text-[#09090B] shadow-xs'
                  : 'text-slate-600 dark:text-zinc-400'
              }`}
            >
              Sign Up
            </button>
          </div>
        )}

        {isBootstrapSuperAdmin && (
          <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-700/40 p-3 text-xs text-emerald-900 dark:text-emerald-200 flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-forest dark:text-emerald-400 shrink-0 mt-0.5" />
            <span>
              Initial setup: No Super Admin exists in MongoDB yet. Verify your mobile OTP below to
              create the first Super Admin account.
            </span>
          </div>
        )}

        {error && (
          <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-700/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {step === 'form' ? (
          <form onSubmit={handleSendOtp} className="space-y-3.5">
            {((allowSignUp && mode === 'signup') || isBootstrapSuperAdmin) && (
              <>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-amber-100 mb-1">
                    Full Name
                  </label>
                  <input
                    required
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter your full name (e.g. Aarav Sharma)"
                    className="ty-input w-full rounded-xl px-3 py-2.5 text-sm"
                  />
                </div>

                {cities.length > 0 && portalRole !== 'super_admin' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-amber-100 mb-1">
                      City
                    </label>
                    <select
                      value={cityId || selectedCity?._id || ''}
                      onChange={(e) => setCityId(e.target.value)}
                      className="ty-input w-full rounded-xl px-3 py-2.5 text-sm"
                    >
                      {cities.map((c) => (
                        <option key={c._id} value={c._id}>
                          {c.name}, {c.state}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {portalRole === 'delivery_partner' && (
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={vehicleType}
                      onChange={(e) =>
                        setVehicleType(e.target.value as 'bike' | 'scooter' | 'cycle' | 'ev')
                      }
                      className="ty-input rounded-xl px-3 py-2 text-xs font-semibold"
                    >
                      <option value="bike">Bike</option>
                      <option value="scooter">Scooter</option>
                      <option value="ev">EV</option>
                      <option value="cycle">Cycle</option>
                    </select>
                    <input
                      type="text"
                      value={vehicleNumber}
                      onChange={(e) => setVehicleNumber(e.target.value)}
                      placeholder="Vehicle Number (e.g. UK04 AB 1234)"
                      className="ty-input rounded-xl px-3 py-2 text-xs"
                    />
                  </div>
                )}
              </>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-amber-100 mb-1">
                10-Digit Mobile Number
              </label>
              <div className="ty-input flex items-center rounded-xl px-3 py-2.5">
                <Phone className="w-4 h-4 text-[#FF5A00] dark:text-[#F5C451] mr-2 shrink-0" />
                <span className="text-sm font-semibold text-slate-500 dark:text-zinc-400 mr-2">
                  +91
                </span>
                <input
                  type="tel"
                  maxLength={10}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter 10-digit mobile number"
                  className="w-full bg-transparent text-sm outline-none text-navy dark:text-amber-50 placeholder:text-[#9A7B65] dark:placeholder:text-[#8A8168]"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy || phone.length !== 10}
              className="ty-btn-accent w-full flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold disabled:opacity-50 cursor-pointer"
            >
              <span>
                {busy
                  ? 'Sending OTP...'
                  : allowSignUp && mode === 'signup'
                    ? 'Send OTP & Sign Up'
                    : 'Send OTP & Sign In'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            {devOtp && (
              <div className="rounded-xl bg-amber-50 dark:bg-[#D4AF37]/15 border border-amber-200 dark:border-[#D4AF37]/40 p-3 text-xs text-amber-900 dark:text-[#F5C451]">
                SMS Gateway Echo (Dev): Your MongoDB OTP is{' '}
                <span className="font-black text-sm tracking-wider">{devOtp}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-amber-100 mb-1">
                Enter 4-Digit OTP sent to +91 {phone}
              </label>
              <input
                required
                type="text"
                maxLength={4}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                placeholder="Enter 4-digit OTP (e.g. 1234)"
                className="ty-input w-full rounded-xl px-3 py-2.5 text-center tracking-widest font-bold text-lg"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setStep('form');
                  setOtp('');
                  setError('');
                }}
                className="flex-1 rounded-xl border border-orange-200 dark:border-[#D4AF37]/30 py-2.5 text-xs font-bold text-slate-600 dark:text-zinc-300 hover:bg-orange-50 dark:hover:bg-[#19191F] transition cursor-pointer"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={busy || otp.length !== 4}
                className="ty-btn-accent flex-1 rounded-xl py-2.5 text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Verifying...' : 'Verify & Open Portal'}
              </button>
            </div>
          </form>
        )}

        <div className="pt-3 border-t border-orange-100 dark:border-[#D4AF37]/15 text-center text-[11px] text-slate-500 dark:text-zinc-400 space-x-3">
          <Link to="/" className="hover:text-[#FF5A00] dark:hover:text-[#F5C451] font-semibold">
            {platformConfig?.brandName || 'TownYaar'} Storefront
          </Link>
          <span>•</span>
          <Link to="/login" className="hover:text-[#FF5A00] dark:hover:text-[#F5C451]">
            Customer
          </Link>
          <span>•</span>
          <Link
            to="/delivery-partner/login"
            className="hover:text-[#FF5A00] dark:hover:text-[#F5C451]"
          >
            Delivery Partner
          </Link>
          <span>•</span>
          <Link to="/store-owner/login" className="hover:text-[#FF5A00] dark:hover:text-[#F5C451]">
            Store Owner
          </Link>
        </div>
      </div>
    </div>
  );
}
