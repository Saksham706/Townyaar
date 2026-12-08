import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface RightDrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  widthClass?: string;
  children: React.ReactNode;
}

export function RightDrawer({
  open,
  onClose,
  title,
  subtitle,
  widthClass = 'max-w-lg',
  children,
}: RightDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      {/* Animated Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/45 dark:bg-black/75 backdrop-blur-xs animate-ty-backdrop"
      />

      {/* Animated Right Slide-Over Panel */}
      <aside
        className={`relative z-10 w-full ${widthClass} h-full flex flex-col bg-[#FFF8F2] dark:bg-[#0D0D11] border-l border-orange-200/80 dark:border-[#D4AF37]/30 shadow-[-16px_0_48px_rgba(255,90,0,0.16)] dark:shadow-[-20px_0_56px_rgba(0,0,0,0.92)] animate-ty-drawer-right`}
      >
        {/* Drawer Header */}
        <div className="flex items-start justify-between gap-3 px-6 py-4 border-b border-orange-200/80 dark:border-[#D4AF37]/20 bg-[#FFF6EE]/95 dark:bg-[#0B0B0F]/95 backdrop-blur-md">
          <div className="min-w-0">
            <h3 className="font-display text-base sm:text-lg font-extrabold text-navy dark:text-[#F5C451] leading-tight">
              {title}
            </h3>
            {subtitle && (
              <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close form drawer"
            className="rounded-xl border border-orange-200/80 dark:border-[#D4AF37]/30 bg-white/90 dark:bg-[#141418] p-2 text-slate-500 dark:text-[#F5C451] hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 dark:hover:bg-rose-950/40 dark:hover:text-rose-300 transition cursor-pointer shrink-0 active:scale-95"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Drawer Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6">{children}</div>
      </aside>
    </div>
  );
}
