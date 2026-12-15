import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Filter,
  LayoutGrid,
  Package,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { Category, StoreProduct } from '../../types';
import { CategoryIcon } from './CategoryIcon';

interface CategoriesPageProps {
  categories: Category[];
  products: StoreProduct[];
  selectedCategory: string;
  onSelectCategory: (catId: string) => void;
  renderProductCard: (prod: StoreProduct, idx: number) => React.ReactNode;
  onBackHome: () => void;
  locationLabel: string;
}

type PriceFilter = 'all' | 'under_100' | '100_300' | 'above_300';
type SortOption = 'featured' | 'price_asc' | 'price_desc' | 'discount';

export function CategoriesPage({
  categories,
  products,
  selectedCategory,
  onSelectCategory,
  renderProductCard,
  onBackHome,
  locationLabel,
}: CategoriesPageProps) {
  const [priceFilter, setPriceFilter] = useState<PriceFilter>('all');
  const [discountOnly, setDiscountOnly] = useState(false);
  const [inStockOnly, setInStockOnly] = useState(true);
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [mobileCatsOpen, setMobileCatsOpen] = useState(false);

  const getCategoryId = (p: StoreProduct) =>
    p.categoryId && typeof p.categoryId === 'object'
      ? p.categoryId._id
      : String(p.categoryId || '');

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of products) {
      const cid = getCategoryId(p);
      map[cid] = (map[cid] || 0) + 1;
    }
    return map;
  }, [products]);

  const filteredProducts = useMemo(() => {
    const list = products.filter((p) => {
      if (selectedCategory && getCategoryId(p) !== selectedCategory) return false;
      const v = p.variants[0];
      if (!v) return false;
      if (inStockOnly && (!p.isAvailable || v.stock <= 0)) return false;
      if (discountOnly && v.mrpPaise <= v.pricePaise) return false;

      const priceInr = v.pricePaise / 100;
      if (priceFilter === 'under_100' && priceInr >= 100) return false;
      if (priceFilter === '100_300' && (priceInr < 100 || priceInr > 300)) return false;
      if (priceFilter === 'above_300' && priceInr <= 300) return false;
      return true;
    });

    const sorted = [...list];
    if (sortBy === 'price_asc') {
      sorted.sort((a, b) => (a.variants[0]?.pricePaise || 0) - (b.variants[0]?.pricePaise || 0));
    } else if (sortBy === 'price_desc') {
      sorted.sort((a, b) => (b.variants[0]?.pricePaise || 0) - (a.variants[0]?.pricePaise || 0));
    } else if (sortBy === 'discount') {
      const getPct = (p: StoreProduct) => {
        const v = p.variants[0];
        if (!v || v.mrpPaise <= v.pricePaise) return 0;
        return Math.round(((v.mrpPaise - v.pricePaise) / v.mrpPaise) * 100);
      };
      sorted.sort((a, b) => getPct(b) - getPct(a));
    }
    return sorted;
  }, [products, selectedCategory, inStockOnly, discountOnly, priceFilter, sortBy]);

  const activeCategoryObj = categories.find((c) => c._id === selectedCategory) || null;
  const hasActiveFilters =
    priceFilter !== 'all' || discountOnly || !inStockOnly || sortBy !== 'featured';

  const resetFilters = () => {
    onSelectCategory('');
    setPriceFilter('all');
    setDiscountOnly(false);
    setInStockOnly(true);
    setSortBy('featured');
  };

  const CategoriesList = (
    <div className="space-y-2">
      <h3 className="text-xs font-black uppercase tracking-wider text-navy dark:text-white flex items-center gap-1.5">
        <LayoutGrid className="w-3.5 h-3.5 text-[#FF5A00] dark:text-[#F5C451]" />
        Categories
      </h3>
      <ul className="space-y-1">
        <li>
          <button
            type="button"
            onClick={() => {
              onSelectCategory('');
              setMobileCatsOpen(false);
            }}
            className={`w-full flex items-center justify-between rounded-xl px-3 py-2 text-xs font-bold transition cursor-pointer ${
              selectedCategory === ''
                ? 'bg-[#FF5A00] text-white dark:bg-[#F5C451] dark:text-zinc-950 shadow-xs'
                : 'text-slate-700 dark:text-zinc-300 hover:bg-orange-50 dark:hover:bg-zinc-800/70'
            }`}
          >
            <span className="flex items-center gap-2">
              <LayoutGrid className="w-3.5 h-3.5" />
              All Categories
            </span>
            <span className="text-[10px] opacity-80">{products.length}</span>
          </button>
        </li>
        {categories.map((cat) => {
          const active = selectedCategory === cat._id;
          return (
            <li key={cat._id}>
              <button
                type="button"
                onClick={() => {
                  onSelectCategory(cat._id);
                  setMobileCatsOpen(false);
                }}
                className={`w-full flex items-center justify-between rounded-xl px-3 py-2 text-xs font-bold transition cursor-pointer ${
                  active
                    ? 'bg-[#FF5A00] text-white dark:bg-[#F5C451] dark:text-zinc-950 shadow-xs'
                    : 'text-slate-700 dark:text-zinc-300 hover:bg-orange-50 dark:hover:bg-zinc-800/70'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <CategoryIcon name={cat.slug || cat.name} className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{cat.name}</span>
                </span>
                <span className="text-[10px] opacity-80">{categoryCounts[cat._id] || 0}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );

  return (
    <div className="animate-ty-enter space-y-6 pb-10">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#15151C] px-4 py-2 text-xs font-bold text-navy dark:text-white hover:border-[#FF5A00] dark:hover:border-[#F5C451] transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Home
          </button>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-navy dark:text-white flex items-center gap-2">
              {activeCategoryObj ? (
                <>
                  <CategoryIcon
                    name={activeCategoryObj.slug || activeCategoryObj.name}
                    className="w-5 h-5 text-[#FF5A00] dark:text-[#F5C451]"
                  />
                  {activeCategoryObj.name}
                </>
              ) : (
                'All Categories'
              )}
            </h1>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              {filteredProducts.length} products available in {locationLabel}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMobileCatsOpen(true)}
          className="lg:hidden inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#15151C] px-3.5 py-2 text-xs font-bold text-navy dark:text-white cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#FF5A00] dark:text-[#F5C451]" />
          Categories
        </button>
      </div>

      {/* Main 2-Column Layout: Clean Categories Sidebar + Top Filters & Product Grid */}
      <div className="grid gap-6 lg:grid-cols-12 items-start">
        <aside className="hidden lg:block lg:col-span-3 ty-card rounded-3xl p-5 sticky top-24">
          {CategoriesList}
        </aside>

        <div className="lg:col-span-9 space-y-4">
          {/* Top Horizontal Filter Bar above Product Cards */}
          <div className="ty-card rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-zinc-400 mr-1">
                <Filter className="w-3.5 h-3.5 text-[#FF5A00] dark:text-[#F5C451]" />
                Filters:
              </span>

              {/* Price Range Pills */}
              {[
                { id: 'all' as const, label: 'All Prices' },
                { id: 'under_100' as const, label: 'Under ₹100' },
                { id: '100_300' as const, label: '₹100 – ₹300' },
                { id: 'above_300' as const, label: 'Above ₹300' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPriceFilter(opt.id)}
                  className={`rounded-full px-3 py-1.5 text-[11px] font-bold border transition cursor-pointer ${
                    priceFilter === opt.id
                      ? 'border-[#FF5A00] bg-[#FF5A00] text-white dark:border-[#F5C451] dark:bg-[#F5C451] dark:text-zinc-950'
                      : 'border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-300 hover:border-[#FF5A00]/60'
                  }`}
                >
                  {opt.label}
                </button>
              ))}

              {/* Deals Only Toggle Pill */}
              <button
                type="button"
                onClick={() => setDiscountOnly((d) => !d)}
                className={`rounded-full px-3 py-1.5 text-[11px] font-bold border transition cursor-pointer ${
                  discountOnly
                    ? 'border-[#FF5A00] bg-orange-50 text-[#FF5A00] dark:border-[#F5C451] dark:bg-[#F5C451]/15 dark:text-[#F5C451]'
                    : 'border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-300 hover:border-[#FF5A00]/60'
                }`}
              >
                Deals &amp; Discounts
              </button>

              {/* In Stock Only Toggle Pill */}
              <button
                type="button"
                onClick={() => setInStockOnly((s) => !s)}
                className={`rounded-full px-3 py-1.5 text-[11px] font-bold border transition cursor-pointer ${
                  inStockOnly
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:border-emerald-500/60 dark:bg-emerald-500/15 dark:text-emerald-300'
                    : 'border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-300 hover:border-slate-300'
                }`}
              >
                In Stock Only
              </button>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-bold text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
              )}
            </div>

            {/* Sort Dropdown */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="ty-input rounded-xl px-3 py-1.5 text-xs font-bold"
            >
              <option value="featured">Sort: Featured</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="discount">Biggest Discount</option>
            </select>
          </div>

          {filteredProducts.length === 0 ? (
            <div className="ty-card rounded-3xl p-12 text-center space-y-3">
              <Package className="w-10 h-10 text-slate-300 dark:text-zinc-600 mx-auto" />
              <h3 className="text-base font-extrabold text-navy dark:text-white">
                No products match your filters
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Try clearing some filters or switching categories.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="ty-btn-accent rounded-xl px-5 py-2 text-xs font-bold cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 xl:grid-cols-4">
              {filteredProducts.map((p, idx) => renderProductCard(p, idx))}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Categories Drawer */}
      {mobileCatsOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="flex-1 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => setMobileCatsOpen(false)}
          />
          <div className="w-80 max-w-full bg-white dark:bg-[#121216] h-full p-5 overflow-y-auto shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-3">
              <span className="text-sm font-black text-navy dark:text-white">Categories</span>
              <button
                type="button"
                onClick={() => setMobileCatsOpen(false)}
                className="p-1 text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {CategoriesList}
          </div>
        </div>
      )}
    </div>
  );
}
