import React, { useState } from 'react';
import { Menu, X, LucideIcon, Sparkles } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { ThemeToggle } from './ThemeToggle';
import { ProfileMenu } from './ProfileMenu';

export interface SidebarNavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  badge?: string | number;
}

interface Props {
  roleBadge?: string;
  title: string;
  subtitle?: string;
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
  const [mobileOpen, setMobileOpen] = useState(false);

  const sidebarContent = (
    <div className="flex h-full flex-col ty-canvas border-r border-orange-200/80 dark:border-[#D4AF37]/25 shadow-[4px_0_24px_rgba(255,90,0,0.06)] dark:shadow-[4px_0_28px_rgba(0,0,0,0.85)] transition-colors duration-300">
      {/* Sidebar Header — 64px height aligned with top navbar */}
      <div className="h-16 shrink-0 flex items-center justify-between px-4 border-b border-orange-200/80 dark:border-[#D4AF37]/25 bg-white/95 dark:bg-[#0B0B0F]/95 backdrop-blur-md">
        <div className="flex-1 min-w-0 flex items-center justify-center">
          <BrandLogo size="md" />
        </div>
        <button
          onClick={() => setMobileOpen(false)}
          aria-label="Close sidebar"
          className="lg:hidden rounded-lg p-1.5 ml-1 text-navy dark:text-[#F5C451] hover:bg-orange-100/70 dark:hover:bg-[#19191F] transition shrink-0"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {sidebarExtra && (
        <div className="px-4 py-3 border-b border-orange-200/60 dark:border-[#D4AF37]/15">
          {sidebarExtra}
        </div>
      )}

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1.5">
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
              className={`group w-full flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold transition-all duration-200 cursor-pointer ${
                active
                  ? 'ty-btn-accent translate-x-0.5'
                  : 'text-navy/80 hover:bg-white/80 hover:text-[#FF5A00] hover:shadow-[0_4px_12px_rgba(255,90,0,0.08)] dark:text-zinc-300 dark:hover:bg-[#19191F] dark:hover:text-[#F5C451]'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 transition-transform duration-200 group-hover:scale-110 ${
                    active ? '' : 'opacity-80'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge !== undefined && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold tabular-nums ${
                    active
                      ? 'bg-white/25 text-white dark:bg-[#09090B]/20 dark:text-[#09090B]'
                      : 'bg-white/80 text-[#FF5A00] border border-orange-200/70 dark:bg-[#D4AF37]/15 dark:text-[#D4AF37] dark:border-[#D4AF37]/30'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );

  return (
    <div className="min-h-screen flex ty-canvas transition-colors duration-300">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-68 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden animate-ty-enter">
          <div className="w-68 h-full">{sidebarContent}</div>
          <div
            className="flex-1 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 min-h-16 border-b border-orange-200/80 dark:border-[#D4AF37]/25 bg-white/95 dark:bg-[#0B0B0F]/95 backdrop-blur-md shadow-[0_2px_12px_rgba(255,90,0,0.05)] dark:shadow-[0_4px_16px_rgba(0,0,0,0.65)] px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 transition-colors duration-300">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="lg:hidden shrink-0 rounded-xl border border-orange-200 dark:border-[#D4AF37]/30 bg-orange-50/60 dark:bg-[#141418] p-2 text-navy dark:text-[#F5C451] hover:bg-orange-100/70 dark:hover:bg-[#19191F] transition cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-sm sm:text-base font-black text-navy dark:text-[#F5C451] tracking-tight leading-tight truncate">
                  {title}
                </h1>
                {roleBadge && (
                  <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-orange-50 dark:bg-[#D4AF37]/15 border border-orange-200/80 dark:border-[#D4AF37]/40 px-2.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-[#FF5A00] dark:text-[#F5C451]">
                    <Sparkles className="w-2.5 h-2.5" />
                    <span>{roleBadge}</span>
                  </span>
                )}
              </div>
              {subtitle && (
                <p className="hidden md:block text-[11px] font-medium text-slate-500 dark:text-zinc-400 leading-tight mt-0.5 truncate">
                  {subtitle}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {headerActions}
            <ThemeToggle compact />
            <ProfileMenu />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
