import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Mail,
  MapPin,
  Phone,
  Save,
  Sparkles,
  UserRound,
} from 'lucide-react';
import { apiFetch } from '../../api/client';
import { useApp } from '../../context/AppContext';
import { City, User } from '../../types';

export const AI_AVATAR_OPTIONS = [
  { id: 'buddy', label: 'Shop Buddy', src: '/ai-assistant.jpg' },
  { id: 'stylist', label: 'Style Guide', src: '/ai-avatar-2.jpg' },
  { id: 'robot', label: 'RoboYaar', src: '/ai-avatar-3.jpg' },
  { id: 'foodie', label: 'Foodie Chef', src: '/ai-avatar-4.jpg' },
];

interface CustomerProfileViewProps {
  user: User | null;
  cities: City[];
  aiEnabled: boolean;
  onToggleAi: (enabled: boolean) => void;
  aiAvatar: string;
  onSelectAiAvatar: (src: string) => void;
  onBackToShop: () => void;
  onOpenLogin: () => void;
}

export function CustomerProfileView({
  user,
  cities,
  aiEnabled,
  onToggleAi,
  aiAvatar,
  onSelectAiAvatar,
  onBackToShop,
  onOpenLogin,
}: CustomerProfileViewProps) {
  const { refreshUser, showToast } = useApp();

  const initialCityId =
    typeof user?.cityId === 'string' ? user.cityId : user?.cityId?._id || '';

  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [cityId, setCityId] = useState(initialCityId);
  const [saving, setSaving] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (name.trim().length < 2) {
      showToast('Name must be at least 2 characters');
      return;
    }
    setSaving(true);
    try {
      await apiFetch('/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          ...(cityId ? { cityId } : {}),
        }),
      });
      await refreshUser();
      showToast('Profile details updated');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="w-full max-w-3xl mx-auto space-y-6 pb-10 animate-ty-enter">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-navy dark:text-white">
            My Profile &amp; AI Settings
          </h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Update your personal details and customize your YaarAI shopping assistant
          </p>
        </div>
        <button
          type="button"
          onClick={onBackToShop}
          className="shrink-0 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#15151C] px-3.5 py-2 text-xs font-bold text-navy dark:text-white hover:border-[#FF5A00] dark:hover:border-[#F5C451] transition cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Shop
        </button>
      </div>

      {/* Personal Details Card */}
      <div className="ty-card rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex items-center gap-3 border-b border-slate-100 dark:border-zinc-800 pb-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-orange-50 dark:bg-[#F5C451]/15 text-[#FF5A00] dark:text-[#F5C451]">
            <UserRound className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-black text-navy dark:text-white">Personal Details</h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Manage your name, email, and default city
            </p>
          </div>
        </div>

        {!user ? (
          <div className="py-4 text-center space-y-3">
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Sign in to edit your personal details. You can still customize YaarAI below!
            </p>
            <button
              type="button"
              onClick={onOpenLogin}
              className="ty-btn-accent rounded-xl px-5 py-2.5 text-xs font-black uppercase tracking-wider cursor-pointer"
            >
              Sign In / Sign Up
            </button>
          </div>
        ) : (
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                  Full Name
                </label>
                <input
                  required
                  minLength={2}
                  maxLength={60}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your full name"
                  className="ty-input w-full rounded-xl px-3.5 py-2.5 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                  Mobile Number
                </label>
                <div className="ty-input w-full rounded-xl px-3.5 py-2.5 text-xs flex items-center gap-2 opacity-75">
                  <Phone className="w-3.5 h-3.5 text-[#FF5A00] dark:text-[#F5C451]" />
                  <span>+91 {user.phone}</span>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="ty-input w-full rounded-xl pl-9 pr-3.5 py-2.5 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
                  Default City
                </label>
                <div className="relative">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    value={cityId}
                    onChange={(e) => setCityId(e.target.value)}
                    className="ty-input w-full rounded-xl pl-9 pr-3.5 py-2.5 text-xs"
                  >
                    <option value="">Select City</option>
                    {cities.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name}, {c.state}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={saving}
                className="ty-btn-accent inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-black uppercase tracking-wider disabled:opacity-50 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* YaarAI Settings & Avatar Picker Card */}
      <div className="ty-card rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 dark:border-zinc-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-orange-50 dark:bg-[#F5C451]/15 text-[#FF5A00] dark:text-[#F5C451]">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-navy dark:text-white">
                YaarAI Shopping Assistant
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Enable or disable the floating AI mood &amp; product assistant
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={aiEnabled}
            onClick={() => {
              const next = !aiEnabled;
              onToggleAi(next);
              showToast(next ? 'YaarAI Assistant enabled' : 'YaarAI Assistant disabled');
            }}
            className={`relative inline-flex h-7 w-13 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
              aiEnabled
                ? 'bg-[#FF5A00] dark:bg-[#F5C451]'
                : 'bg-slate-200 dark:bg-zinc-700'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white dark:bg-zinc-950 shadow-sm transition-transform ${
                aiEnabled ? 'translate-x-7' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-navy dark:text-white">
              Choose AI Assistant Avatar
            </span>
            <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
              {aiEnabled ? 'Active on storefront' : 'AI currently disabled'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {AI_AVATAR_OPTIONS.map((av) => {
              const selected = aiAvatar === av.src;
              return (
                <button
                  key={av.id}
                  type="button"
                  onClick={() => {
                    onSelectAiAvatar(av.src);
                    showToast(`AI Avatar set to ${av.label}`);
                  }}
                  className={`relative rounded-2xl border p-3 flex flex-col items-center gap-2 transition cursor-pointer ${
                    selected
                      ? 'border-[#FF5A00] bg-orange-50/70 dark:border-[#F5C451] dark:bg-[#F5C451]/10 shadow-sm'
                      : 'border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#14141A] hover:border-[#FF5A00]/50 dark:hover:border-[#F5C451]/50'
                  }`}
                >
                  {selected && (
                    <CheckCircle2 className="w-4 h-4 text-[#FF5A00] dark:text-[#F5C451] absolute right-2.5 top-2.5" />
                  )}
                  <div className="h-16 w-16 rounded-full overflow-hidden border-2 border-orange-200 dark:border-zinc-700 bg-white">
                    <img
                      src={av.src}
                      alt={av.label}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <span className="text-xs font-extrabold text-navy dark:text-white">
                    {av.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
