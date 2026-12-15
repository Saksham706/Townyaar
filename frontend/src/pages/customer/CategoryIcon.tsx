import {
  BookOpen,
  CakeSlice,
  Coffee,
  Cpu,
  LayoutGrid,
  Milk,
  Pill,
  ShoppingBasket,
  Sparkles,
  Utensils,
  Wrench,
  LucideIcon,
} from 'lucide-react';

export function getCategoryIcon(nameOrSlug = ''): LucideIcon {
  const s = nameOrSlug.toLowerCase();
  if (s.includes('grocery') || s.includes('kirana')) return ShoppingBasket;
  if (s.includes('dairy') || s.includes('milk') || s.includes('bread')) return Milk;
  if (s.includes('snack') || s.includes('beverage') || s.includes('drink')) return Coffee;
  if (s.includes('restaurant') || s.includes('food') || s.includes('meal')) return Utensils;
  if (s.includes('baker') || s.includes('sweet') || s.includes('cake')) return CakeSlice;
  if (s.includes('personal') || s.includes('care') || s.includes('beauty')) return Sparkles;
  if (s.includes('stationery') || s.includes('book')) return BookOpen;
  if (s.includes('hardware') || s.includes('tool')) return Wrench;
  if (s.includes('electronic') || s.includes('gadget')) return Cpu;
  if (s.includes('pharma') || s.includes('med')) return Pill;
  return LayoutGrid;
}

export function CategoryIcon({
  name,
  className = 'w-4 h-4',
}: {
  name?: string;
  className?: string;
}) {
  const Icon = getCategoryIcon(name);
  return <Icon className={className} />;
}
