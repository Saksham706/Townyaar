import { Moon, Sun } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function ThemeToggle({ compact: _compact = true }: { compact?: boolean }) {
  const { theme, toggleTheme } = useApp();
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
      title={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
      className={`group inline-flex h-8 w-8 items-center justify-center rounded-full border transition-all duration-300 cursor-pointer active:scale-95 ${
        isDark
          ? 'border-[#D4AF37]/40 bg-[#141418] text-[#F5C451] shadow-[0_3px_10px_rgba(212,175,55,0.18)] hover:border-[#F5C451] hover:bg-[#1B1B22]'
          : 'border-orange-200/90 bg-white/95 text-[#FF5A00] shadow-[0_2px_8px_rgba(255,90,0,0.12)] hover:border-[#FF5A00]/60 hover:bg-[#FFF5EC]'
      }`}
    >
      {isDark ? (
        <Sun className="h-3.5 w-3.5 text-[#F5C451] transition-transform duration-300 group-hover:rotate-45" />
      ) : (
        <Moon className="h-3.5 w-3.5 text-[#FF5A00] transition-transform duration-300 group-hover:-rotate-12" />
      )}
    </button>
  );
}
