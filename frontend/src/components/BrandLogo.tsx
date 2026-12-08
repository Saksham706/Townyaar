import { useApp } from '../context/AppContext';

interface BrandLogoProps {
  /** Height / fill sizing preset */
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  sm: 'h-7 w-auto',
  md: 'h-9 w-auto',
  lg: 'h-12 w-auto',
  xl: 'h-16 w-auto',
  full: 'h-full w-full max-h-[38px]',
};

export function BrandLogo({ size = 'md', className = '' }: BrandLogoProps) {
  const { platformConfig, theme } = useApp();
  const isFull = size === 'full';
  const logoSrc = theme === 'dark' ? '/TownYaar_Logo_Dark.png' : '/TownYaar_Logo.png';

  return (
    <div
      className={`inline-flex items-center justify-center select-none bg-transparent ${
        isFull ? 'w-full h-full' : ''
      } ${className}`}
    >
      <img
        src={logoSrc}
        alt={platformConfig?.brandName || 'TownYaar — Everything your town need'}
        className={`${SIZE_CLASSES[size]} object-contain shrink-0 transition-opacity duration-300`}
      />
    </div>
  );
}
