import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Phone, ArrowRight, ShieldCheck, LucideIcon } from 'lucide-react';
import { apiFetch } from '../api/client';
import { getRoleHomePath, useApp } from '../context/AppContext';
import { User, UserRole } from '../types';

interface PortalAuthProps {
  portalRole: UserRole;
  title: string;
  subtitle: string;
  allowSignUp: boolean;
  icon: LucideIcon;
  badgeText: string;
}

export function PortalAuthForm({
  portalRole,
  title,
  subtitle,
  allowSignUp,
  icon: Icon,
  badgeText,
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
    if (user && user.role === portalRole) {
      navigate(getRoleHomePath(user.role), { replace: true });
    }
  }, [user, portalRole, navigate]);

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
      navigate(getRoleHomePath(res.user.role), { replace: true });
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
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="rounded-2xl bg-white p-7 border border-slate-200 shadow-lg space-y-5">
        <div className="text-center space-y-2">
          <div className="mx-auto flex flex-col items-center gap-1.5">
            <img
              src="/TownYaar_Horizontal_WithoutBackground.png"
              alt={platformConfig?.brandName || 'TownYaar'}
              className="h-20 w-auto object-contain"
            />
            <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-[11px] font-bold uppercase text-navy">
              <Icon className="w-3.5 h-3.5 text-saffron" />
              <span>{badgeText}</span>
            </div>
          </div>
          <h1 className="text-xl font-extrabold text-navy">{title}</h1>
          <p className="text-xs text-slate-500">{subtitle}</p>
        </div>

        {allowSignUp && step === 'form' && (
          <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => resetForm('signin')}
              className={`rounded-lg py-2 text-xs font-bold transition ${
                mode === 'signin' ? 'bg-white text-navy shadow-xs' : 'text-slate-600'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => resetForm('signup')}
              className={`rounded-lg py-2 text-xs font-bold transition ${
                mode === 'signup' ? 'bg-white text-navy shadow-xs' : 'text-slate-600'
              }`}
            >
              Sign Up
            </button>
          </div>
        )}

        {isBootstrapSuperAdmin && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900 flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-forest shrink-0 mt-0.5" />
            <span>
              Initial setup: No Super Admin exists in MongoDB yet. Verify your mobile OTP below to
              create the first Super Admin account.
            </span>
          </div>
        )}

        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        {step === 'form' ? (
          <form onSubmit={handleSendOtp} className="space-y-3.5">
            {((allowSignUp && mode === 'signup') || isBootstrapSuperAdmin) && (
              <>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Full Name</label>
                  <input
                    required
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter your full name"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-saffron"
                  />
                </div>

                {cities.length > 0 && portalRole !== 'super_admin' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">City</label>
                    <select
                      value={cityId || selectedCity?._id || ''}
                      onChange={(e) => setCityId(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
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
                      className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold bg-white"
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
                      placeholder="Vehicle Number"
                      className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                )}
              </>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                10-Digit Mobile Number
              </label>
              <div className="flex items-center rounded-xl border border-slate-300 px-3 py-2.5 focus-within:border-saffron">
                <Phone className="w-4 h-4 text-slate-400 mr-2" />
                <span className="text-sm font-semibold text-slate-500 mr-2">+91</span>
                <input
                  type="tel"
                  maxLength={10}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter mobile number"
                  className="w-full text-sm outline-none"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy || phone.length !== 10}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-navy py-3 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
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
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
                SMS Gateway Echo (Dev): Your MongoDB OTP is{' '}
                <span className="font-black text-sm tracking-wider">{devOtp}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Enter 4-Digit OTP sent to +91 {phone}
              </label>
              <input
                required
                type="text"
                maxLength={4}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                placeholder="4-digit OTP"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-center tracking-widest font-bold text-lg outline-none focus:border-saffron"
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
                className="flex-1 rounded-xl border border-slate-200 py-2.5 text-xs font-bold text-slate-600"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={busy || otp.length !== 4}
                className="flex-1 rounded-xl bg-saffron py-2.5 text-xs font-bold text-white hover:opacity-95 disabled:opacity-50"
              >
                {busy ? 'Verifying...' : 'Verify & Open Portal'}
              </button>
            </div>
          </form>
        )}

        <div className="pt-3 border-t border-slate-100 text-center text-[11px] text-slate-500 space-x-3">
          <Link to="/" className="hover:text-navy font-semibold">
            {platformConfig?.brandName || 'TownYaar'} Storefront
          </Link>
          <span>•</span>
          <Link to="/login" className="hover:text-navy">
            Customer
          </Link>
          <span>•</span>
          <Link to="/delivery-partner/login" className="hover:text-navy">
            Delivery Partner
          </Link>
          <span>•</span>
          <Link to="/store-owner/login" className="hover:text-navy">
            Store Owner
          </Link>
        </div>
      </div>
    </div>
  );
}
