import React, { useState } from 'react';
import { Phone, ShieldCheck, X } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useApp } from '../context/AppContext';
import { User, UserRole } from '../types';

export function AuthModal({ onClose }: { onClose: () => void }) {
  const { loginWithTokens, demoLogin, selectedCity, showToast } = useApp();
  const [phone, setPhone] = useState('9876543210');
  const [name, setName] = useState('');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await apiFetch<{ message: string; devOtp?: string }>('/auth/send-otp', {
        method: 'POST',
        body: JSON.stringify({ phone }),
      });
      setDevOtp(res.devOtp || '1234');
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
      const res = await apiFetch<{ user: User; accessToken: string; refreshToken: string }>(
        '/auth/verify-otp',
        {
          method: 'POST',
          body: JSON.stringify({
            phone,
            otp,
            name: name.trim() || undefined,
            cityId: selectedCity?._id,
          }),
        }
      );
      loginWithTokens(res.user, res.accessToken, res.refreshToken);
      showToast(`Welcome, ${res.user.name}!`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid OTP');
    } finally {
      setBusy(false);
    }
  };

  const handleDemo = async (role: UserRole) => {
    setBusy(true);
    try {
      await demoLogin(role);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-saffron text-white font-bold">
              TY
            </div>
            <div>
              <h2 className="font-bold text-navy text-lg leading-tight">Mobile OTP Login</h2>
              <p className="text-xs text-slate-500">TownYaar — Passwordless Access</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500">
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mt-3 rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        {step === 'phone' ? (
          <form onSubmit={handleSendOtp} className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                10-Digit Mobile Number
              </label>
              <div className="flex items-center rounded-xl border border-slate-300 px-3 py-2 focus-within:border-saffron">
                <Phone className="w-4 h-4 text-slate-400 mr-2" />
                <span className="text-sm font-medium text-slate-500 mr-2">+91</span>
                <input
                  type="tel"
                  maxLength={10}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                  placeholder="9876543210"
                  className="w-full text-sm outline-none"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Your Name (for new accounts)
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Rohan Rawat"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-saffron"
              />
            </div>

            <button
              type="submit"
              disabled={busy || phone.length !== 10}
              className="w-full rounded-xl bg-navy py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {busy ? 'Sending OTP...' : 'Send 4-Digit OTP'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="mt-4 space-y-3">
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
              Dev Mode OTP: <span className="font-bold text-sm">{devOtp}</span> (or master code{' '}
              <span className="font-bold">1234</span>)
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Enter OTP sent to +91 {phone}
              </label>
              <input
                type="text"
                maxLength={4}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                placeholder="4-digit OTP"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-center tracking-widest font-bold text-lg outline-none focus:border-saffron"
                required
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setStep('phone')}
                className="flex-1 rounded-xl border border-slate-200 py-2 text-sm font-medium text-slate-600"
              >
                Change Number
              </button>
              <button
                type="submit"
                disabled={busy || otp.length !== 4}
                className="flex-1 rounded-xl bg-saffron py-2 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-50"
              >
                {busy ? 'Verifying...' : 'Verify & Login'}
              </button>
            </div>
          </form>
        )}

        <div className="mt-6 pt-4 border-t border-slate-100">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 mb-2">
            <ShieldCheck className="w-4 h-4 text-forest" />
            <span>Quick 1-Click Role Switch (Demo Environment)</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ['customer', 'Customer (Aarav)'],
                ['store_owner', 'Store Owner (5 Shops)'],
                ['delivery_partner', 'Delivery Boy (Vikram)'],
                ['city_manager', 'City Manager (Ramnagar)'],
                ['super_admin', 'Super Admin (Founder)'],
              ] as Array<[UserRole, string]>
            ).map(([role, label]) => (
              <button
                key={role}
                type="button"
                disabled={busy}
                onClick={() => handleDemo(role)}
                className="rounded-xl border border-slate-200 px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:border-saffron hover:bg-orange-50 transition"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
