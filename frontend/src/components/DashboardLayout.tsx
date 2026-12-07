import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, Menu, X, LucideIcon } from 'lucide-react';
import { getRoleLoginPath, useApp } from '../context/AppContext';

export interface SidebarNavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  badge?: string | number;
}

interface Props {
  roleBadge: string;
  title: string;
  subtitle: string;
  navItems: SidebarNavItem[];
  activeId: string;
  onSelect: (id: string) => void;
  sidebarExtra?: React.ReactNode;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
}

export function DashboardLayout({
  roleBadge,
  title,
  subtitle,
  navItems,
  activeId,
  onSelect,
  sidebarExtra,
  headerActions,
  children,
}: Props) {
  const { user, platformConfig, logout } = useApp();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = () => {
    const target = getRoleLoginPath(user?.role);
    logout();
    navigate(target);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-navy text-white">
      <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white p-1 shadow-xs shrink-0">
            <img
              src="/Logo_wihtout_Background.png"
              alt="TownYaar"
              className="h-full w-full object-contain"
            />
          </div>
          <div>
            <div className="text-sm font-extrabold leading-tight">
              {platformConfig?.brandName || 'TownYaar'}
            </div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
              {roleBadge}
            </div>
          </div>
        </div>
        <button
          onClick={() => setMobileOpen(false)}
          className="lg:hidden rounded-lg p-1 text-slate-300 hover:bg-white/10"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {sidebarExtra && (
        <div className="px-4 py-3 border-b border-white/10">{sidebarExtra}</div>
      )}

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeId === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                onSelect(item.id);
                setMobileOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold transition ${
                active
                  ? 'bg-saffron text-white shadow-sm'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </span>
              {item.badge !== undefined && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                    active ? 'bg-white/20 text-white' : 'bg-white/10 text-slate-300'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-4 space-y-3">
        <div className="text-xs">
          <div className="font-bold text-white truncate">{user?.name}</div>
          <div className="text-[11px] text-slate-400">+91 {user?.phone}</div>
        </div>
        <button
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 rounded-xl bg-white/10 py-2 text-xs font-bold text-rose-200 hover:bg-rose-600 hover:text-white transition"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64 h-full">{sidebarContent}</div>
          <div
            className="flex-1 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-xl border border-slate-200 p-2 text-navy hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-navy leading-tight">
                {title}
              </h1>
              <p className="text-xs text-slate-500">{subtitle}</p>
            </div>
          </div>
          {headerActions && <div className="flex items-center gap-2">{headerActions}</div>}
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
