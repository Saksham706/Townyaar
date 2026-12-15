import React, { useEffect, useState, useCallback } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Minus,
  Plus,
  ShoppingCart,
  Star,
  X,
} from 'lucide-react';
import { apiFetch, formatINR, getToken, uploadImageFile } from '../../api/client';
import { CartItem, useApp } from '../../context/AppContext';
import { Order, ProductReview, Store, StoreProduct } from '../../types';

interface ProductDetailModalProps {
  product: StoreProduct;
  store: Store;
  relatedProducts: StoreProduct[];
  orders: Order[];
  currency: string;
  cartItems: CartItem[];
  onClose: () => void;
  onSelectProduct: (prod: StoreProduct) => void;
  onAddToCart: (store: Store, item: Omit<CartItem, 'quantity'>) => void;
  onUpdateCartQty: (storeProductId: string, variantId: string, delta: number) => void;
  onBuyNow: (store: Store, item: Omit<CartItem, 'quantity'>) => void;
  onReviewSubmitted: () => void;
}

export function ProductDetailModal({
  product,
  store,
  relatedProducts,
  orders,
  currency,
  cartItems,
  onClose,
  onSelectProduct,
  onAddToCart,
  onUpdateCartQty,
  onBuyNow,
  onReviewSubmitted,
}: ProductDetailModalProps) {
  const { showToast } = useApp();
  const gallery = Array.from(
    new Set([...(product.images || []), product.imageUrl].map((s) => (s || '').trim()).filter(Boolean))
  );
  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const [selectedVariantId, setSelectedVariantId] = useState(product.variants[0]?._id || '');

  // Live Reviews State
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [ratingAvg, setRatingAvg] = useState<number>(product.ratingAvg || 0);
  const [ratingCount, setRatingCount] = useState<number>(product.ratingCount || 0);
  const [breakdown, setBreakdown] = useState<Record<number, number>>({
    5: 0,
    4: 0,
    3: 0,
    2: 0,
    1: 0,
  });
  const [loadingReviews, setLoadingReviews] = useState(true);
  const [lightboxPhoto, setLightboxPhoto] = useState<string | null>(null);

  // Write Review State (for customers with a DELIVERED order of this product)
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [draftRating, setDraftRating] = useState(5);
  const [draftComment, setDraftComment] = useState('');
  const [draftPhotos, setDraftPhotos] = useState<string[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);

  const deliveredOrderForProduct = orders.find(
    (o) =>
      o.status === 'DELIVERED' &&
      o.items.some((item) => String(item.storeProductId) === String(product._id))
  );

  const loadReviews = useCallback(async () => {
    setLoadingReviews(true);
    try {
      const data = await apiFetch<{
        reviews: ProductReview[];
        ratingAvg: number;
        ratingCount: number;
        breakdown: Record<number, number>;
      }>(`/products/${product._id}/reviews`);
      setReviews(data.reviews);
      setRatingAvg(data.ratingAvg);
      setRatingCount(data.ratingCount);
      setBreakdown(data.breakdown);
    } catch {
      setReviews([]);
    } finally {
      setLoadingReviews(false);
    }
  }, [product._id]);

  useEffect(() => {
    setActiveImgIdx(0);
    setSelectedVariantId(product.variants[0]?._id || '');
    setShowReviewForm(false);
    loadReviews();
  }, [product._id, product.variants, loadReviews]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const token = getToken();
    if (!token) {
      showToast('Please sign in to upload photos');
      return;
    }

    setUploadingPhoto(true);
    try {
      const uploaded: string[] = [];
      for (const file of files.slice(0, 4 - draftPhotos.length)) {
        const url = await uploadImageFile(file);
        if (url) uploaded.push(url);
      }
      setDraftPhotos((prev) => [...prev, ...uploaded].slice(0, 4));
      if (uploaded.length > 0) showToast('Photo(s) uploaded');
    } catch {
      showToast('Failed to upload photo');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deliveredOrderForProduct) return;
    setSubmittingReview(true);
    try {
      await apiFetch(`/products/${product._id}/reviews`, {
        method: 'POST',
        body: JSON.stringify({
          orderId: deliveredOrderForProduct._id,
          rating: draftRating,
          comment: draftComment.trim(),
          photos: draftPhotos,
        }),
      });
      showToast('Review submitted!');
      setShowReviewForm(false);
      setDraftComment('');
      setDraftPhotos([]);
      await loadReviews();
      onReviewSubmitted();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to submit review');
    } finally {
      setSubmittingReview(false);
    }
  };

  const variant =
    product.variants.find((v) => v._id === selectedVariantId) || product.variants[0];

  if (!variant) return null;

  const activeImg = gallery[Math.min(activeImgIdx, Math.max(0, gallery.length - 1))] || '';
  const savingsPaise = Math.max(0, variant.mrpPaise - variant.pricePaise);
  const inCart = cartItems.find(
    (c) => c.storeProductId === product._id && c.variantId === variant._id
  );

  const allReviewPhotos = reviews.flatMap((r) => r.photos || []).filter(Boolean);

  const cartPayload: Omit<CartItem, 'quantity'> = {
    storeProductId: product._id,
    variantId: variant._id,
    name: product.name,
    variantLabel: variant.label,
    unitPricePaise: variant.pricePaise,
    imageUrl: product.imageUrl,
  };

  return (
    <div className="animate-ty-enter max-w-4xl mx-auto space-y-8 pb-8">
      {/* Breadcrumb / Back */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#14141A] px-3.5 py-1.5 text-xs font-bold text-navy dark:text-amber-100 hover:border-[#FF5A00] dark:hover:border-[#F5C451] transition cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Products
        </button>
        <span className="text-xs font-semibold text-slate-500 dark:text-zinc-400">
          {product.brand || 'Local Favorite'} • ~{store.avgPrepMinutes || 15} min delivery
        </span>
      </div>

      {/* Compact 2-Column Product Hero */}
      <div className="ty-card rounded-2xl p-4 sm:p-6">
        <div className="grid gap-6 md:grid-cols-12 items-start">
          {/* Left: Compact Gallery */}
          <div className="md:col-span-5 space-y-3">
            <div className="relative flex h-56 sm:h-64 w-full items-center justify-center rounded-2xl bg-slate-50 dark:bg-[#0D0D12] border border-slate-200/70 dark:border-zinc-800/80 overflow-hidden p-4">
              {activeImg ? (
                <img
                  src={activeImg}
                  alt={product.name}
                  className="max-h-full max-w-full object-contain transition-transform duration-300 hover:scale-105"
                />
              ) : (
                <span className="text-5xl">🛍️</span>
              )}
              {savingsPaise > 0 && (
                <span className="absolute left-3 top-3 rounded-full bg-[#FF5A00] dark:bg-[#F5C451] px-2.5 py-0.5 text-[10px] font-black text-white dark:text-zinc-950 shadow-sm">
                  SAVE {formatINR(savingsPaise, currency)}
                </span>
              )}
            </div>

            {gallery.length > 1 && (
              <div className="flex flex-wrap gap-2">
                {gallery.slice(0, 4).map((img, idx) => (
                  <button
                    key={`${product._id}-thumb-${idx}`}
                    type="button"
                    onClick={() => setActiveImgIdx(idx)}
                    className={`h-14 w-14 rounded-xl border p-1.5 bg-slate-50 dark:bg-[#0D0D12] flex items-center justify-center transition cursor-pointer ${
                      idx === activeImgIdx
                        ? 'border-[#FF5A00] dark:border-[#F5C451] ring-2 ring-[#FF5A00]/20 dark:ring-[#F5C451]/25'
                        : 'border-slate-200 dark:border-zinc-800 hover:border-slate-300'
                    }`}
                  >
                    <img src={img} alt="" className="max-h-full max-w-full object-contain" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right: Compact Info & Actions */}
          <div className="md:col-span-7 space-y-3.5">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#FF5A00] dark:text-[#F5C451]">
                {product.brand || 'TownYaar Verified'}
              </p>
              <h1 className="mt-0.5 text-xl sm:text-2xl font-black tracking-tight text-navy dark:text-white">
                {product.name}
              </h1>
              <p className="mt-0.5 text-xs font-medium text-slate-500 dark:text-zinc-400">
                Delivered fresh from {store.name}
              </p>
            </div>

            {/* Dynamic Rating */}
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-0.5">
                {[1, 2, 3, 4, 5].map((s) => (
                  <Star
                    key={s}
                    className={`w-3.5 h-3.5 ${
                      s <= Math.round(ratingAvg)
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-slate-300 dark:text-zinc-700'
                    }`}
                  />
                ))}
              </div>
              <span className="text-xs font-extrabold text-navy dark:text-white">
                {ratingCount > 0 ? ratingAvg.toFixed(1) : 'No ratings yet'}
              </span>
              {ratingCount > 0 && (
                <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                  ({ratingCount} {ratingCount === 1 ? 'Review' : 'Reviews'})
                </span>
              )}
            </div>

            {/* Price */}
            <div className="flex flex-wrap items-baseline gap-2.5">
              <span className="text-2xl font-black text-[#FF5A00] dark:text-[#F5C451]">
                {formatINR(variant.pricePaise, currency)}
              </span>
              {variant.mrpPaise > variant.pricePaise && (
                <span className="text-xs font-semibold text-slate-400 line-through">
                  {formatINR(variant.mrpPaise, currency)}
                </span>
              )}
              {savingsPaise > 0 && (
                <span className="rounded-md bg-emerald-100 dark:bg-emerald-500/20 px-2 py-0.5 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300">
                  Save {formatINR(savingsPaise, currency)}
                </span>
              )}
            </div>

            {/* Description */}
            <p className="text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-zinc-300">
              {product.description ||
                'Freshly sourced from trusted neighborhood sellers in your location with fast doorstep delivery.'}
            </p>

            {/* Variant Selector */}
            {product.variants.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  Pack Size
                </span>
                <div className="flex flex-wrap gap-2">
                  {product.variants.map((v) => (
                    <button
                      key={v._id}
                      type="button"
                      onClick={() => setSelectedVariantId(v._id)}
                      className={`rounded-xl px-3 py-1.5 text-xs font-bold border transition cursor-pointer ${
                        v._id === variant._id
                          ? 'border-[#FF5A00] bg-[#FF5A00]/10 text-[#FF5A00] dark:border-[#F5C451] dark:bg-[#F5C451]/15 dark:text-[#F5C451]'
                          : 'border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300 hover:border-slate-300'
                      }`}
                    >
                      {v.label} • {formatINR(v.pricePaise, currency)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Primary Action Buttons */}
            <div className="pt-1">
              {!product.isAvailable || !store.isOpen ? (
                <div className="rounded-xl bg-slate-100 dark:bg-zinc-800 py-2.5 text-center text-xs font-bold text-slate-500 dark:text-zinc-400">
                  Currently Unavailable at this moment
                </div>
              ) : (
                <div className="flex flex-wrap gap-2.5">
                  {inCart ? (
                    <div className="flex-1 min-w-[160px] flex items-center justify-between rounded-full bg-[#FF5A00] dark:bg-[#F5C451] px-4 py-2.5 text-white dark:text-zinc-950 shadow-sm">
                      <button
                        type="button"
                        onClick={() => onUpdateCartQty(product._id, variant._id, -1)}
                        className="p-0.5 hover:opacity-80 cursor-pointer"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="text-xs font-black">
                        {inCart.quantity} in Cart •{' '}
                        {formatINR(variant.pricePaise * inCart.quantity, currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateCartQty(product._id, variant._id, 1)}
                        className="p-0.5 hover:opacity-80 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onAddToCart(store, cartPayload)}
                      className="flex-1 min-w-[150px] rounded-full bg-[#FF5A00] dark:bg-[#F5C451] py-2.5 px-5 text-xs font-black uppercase tracking-wider text-white dark:text-zinc-950 shadow-sm hover:brightness-105 transition flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <ShoppingCart className="w-3.5 h-3.5" />
                      ADD TO CART
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onBuyNow(store, cartPayload)}
                    className="flex-1 min-w-[140px] rounded-full bg-slate-900 dark:bg-zinc-800 border border-transparent dark:border-zinc-700 py-2.5 px-5 text-xs font-black uppercase tracking-wider text-white hover:bg-slate-800 dark:hover:bg-zinc-700 transition cursor-pointer"
                  >
                    BUY NOW
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* CUSTOMER RATINGS & REVIEWS (Dynamic Amazon/Flipkart Style) */}
      <section className="ty-card rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-zinc-800 pb-3">
          <div>
            <h2 className="text-base sm:text-lg font-black uppercase tracking-wide text-navy dark:text-white">
              Ratings &amp; Reviews
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Verified feedback &amp; photos from customers who received this product
            </p>
          </div>
          {deliveredOrderForProduct && (
            <button
              type="button"
              onClick={() => setShowReviewForm((v) => !v)}
              className="rounded-xl bg-[#FF5A00] dark:bg-[#F5C451] px-4 py-2 text-xs font-black text-white dark:text-zinc-950 hover:brightness-105 transition cursor-pointer"
            >
              {showReviewForm ? 'Close Review Form' : 'Write a Review'}
            </button>
          )}
        </div>

        {/* Write Review Form (for delivered buyers) */}
        {showReviewForm && deliveredOrderForProduct && (
          <form
            onSubmit={handleSubmitReview}
            className="rounded-2xl bg-slate-50 dark:bg-[#0E0E13] border border-slate-200 dark:border-zinc-800 p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-navy dark:text-white">
                Rate {product.name}
              </span>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setDraftRating(star)}
                    className="p-0.5 cursor-pointer"
                  >
                    <Star
                      className={`w-5 h-5 ${
                        star <= draftRating
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-slate-300 dark:text-zinc-700'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <textarea
              rows={2}
              value={draftComment}
              onChange={(e) => setDraftComment(e.target.value)}
              placeholder="Share your experience with quality, freshness, or packaging..."
              className="ty-input w-full rounded-xl px-3 py-2 text-xs"
            />

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#15151C] px-3 py-1.5 text-xs font-bold text-navy dark:text-white hover:border-[#FF5A00] cursor-pointer">
                <Camera className="w-3.5 h-3.5 text-[#FF5A00] dark:text-[#F5C451]" />
                {uploadingPhoto ? 'Uploading...' : 'Add Photos'}
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={uploadingPhoto || draftPhotos.length >= 4}
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>
              <span className="text-[11px] text-slate-400">Up to 4 photos</span>
            </div>

            {draftPhotos.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {draftPhotos.map((url, idx) => (
                  <div
                    key={idx}
                    className="relative h-14 w-14 rounded-xl border border-slate-200 dark:border-zinc-700 overflow-hidden bg-white dark:bg-zinc-900"
                  >
                    <img src={url} alt="" className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() =>
                        setDraftPhotos((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="absolute right-0.5 top-0.5 rounded-full bg-slate-900/80 p-0.5 text-white cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <button
              type="submit"
              disabled={submittingReview || uploadingPhoto}
              className="ty-btn-accent rounded-xl px-5 py-2 text-xs font-black uppercase tracking-wider disabled:opacity-50 cursor-pointer"
            >
              {submittingReview ? 'Submitting...' : 'Submit Review'}
            </button>
          </form>
        )}

        {/* Rating Breakdown + Customer Photos */}
        {loadingReviews ? (
          <div className="py-6 text-center text-xs text-slate-400">Loading reviews...</div>
        ) : ratingCount === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500 dark:text-zinc-400">
            No customer reviews yet. Order this product and share your review with photos after
            delivery!
          </div>
        ) : (
          <div className="space-y-5">
            <div className="grid gap-6 sm:grid-cols-12 items-center">
              {/* Average Score */}
              <div className="sm:col-span-4 text-center sm:text-left space-y-1">
                <div className="text-4xl font-black text-navy dark:text-white">
                  {ratingAvg.toFixed(1)}
                  <span className="text-base text-slate-400 font-bold"> / 5</span>
                </div>
                <div className="flex items-center justify-center sm:justify-start gap-0.5">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star
                      key={s}
                      className={`w-4 h-4 ${
                        s <= Math.round(ratingAvg)
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-slate-300 dark:text-zinc-700'
                      }`}
                    />
                  ))}
                </div>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Based on {ratingCount} verified {ratingCount === 1 ? 'review' : 'reviews'}
                </p>
              </div>

              {/* Star Breakdown Bars */}
              <div className="sm:col-span-8 space-y-1.5">
                {[5, 4, 3, 2, 1].map((star) => {
                  const count = breakdown[star] || 0;
                  const pct = ratingCount > 0 ? Math.round((count / ratingCount) * 100) : 0;
                  return (
                    <div key={star} className="flex items-center gap-2 text-xs">
                      <span className="w-8 font-bold text-slate-600 dark:text-zinc-300">
                        {star} ★
                      </span>
                      <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-amber-400"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-8 text-right text-[11px] font-semibold text-slate-400">
                        {count}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Customer Photos Gallery */}
            {allReviewPhotos.length > 0 && (
              <div className="space-y-2 border-t border-slate-100 dark:border-zinc-800 pt-4">
                <div className="text-xs font-black uppercase tracking-wider text-navy dark:text-white">
                  Customer Photos ({allReviewPhotos.length})
                </div>
                <div className="flex flex-wrap gap-2">
                  {allReviewPhotos.map((photo, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setLightboxPhoto(photo)}
                      className="h-16 w-16 rounded-xl border border-slate-200 dark:border-zinc-700 overflow-hidden hover:border-[#FF5A00] transition cursor-pointer"
                    >
                      <img src={photo} alt="" className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Individual Reviews List */}
            <div className="divide-y divide-slate-100 dark:divide-zinc-800 border-t border-slate-100 dark:border-zinc-800">
              {reviews.map((rev) => (
                <div key={rev._id} className="py-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FF5A00]/15 dark:bg-[#F5C451]/15 text-[11px] font-black text-[#FF5A00] dark:text-[#F5C451]">
                        {rev.userName.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-extrabold text-navy dark:text-white">
                            {rev.userName}
                          </span>
                          {rev.verifiedPurchase && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                              <CheckCircle2 className="w-3 h-3" /> Verified Buyer
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <span className="text-[11px] text-slate-400">
                      {new Date(rev.createdAt).toLocaleDateString()}
                    </span>
                  </div>

                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`w-3.5 h-3.5 ${
                          s <= rev.rating
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-slate-300 dark:text-zinc-700'
                        }`}
                      />
                    ))}
                  </div>

                  {rev.comment && (
                    <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed">
                      {rev.comment}
                    </p>
                  )}

                  {rev.photos && rev.photos.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {rev.photos.map((img, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setLightboxPhoto(img)}
                          className="h-14 w-14 rounded-xl border border-slate-200 dark:border-zinc-700 overflow-hidden hover:border-[#FF5A00] transition cursor-pointer"
                        >
                          <img src={img} alt="" className="h-full w-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* RELATED PRODUCTS */}
      {relatedProducts.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-base sm:text-lg font-black uppercase tracking-wide text-navy dark:text-white">
            RELATED PRODUCTS
          </h2>
          <div className="grid gap-4 grid-cols-2 sm:grid-cols-4">
            {relatedProducts.slice(0, 4).map((rel) => {
              const relVar = rel.variants[0];
              if (!relVar) return null;
              const relCount = rel.ratingCount || 0;
              const relAvg = rel.ratingAvg || 0;
              return (
                <button
                  key={rel._id}
                  type="button"
                  onClick={() => {
                    setActiveImgIdx(0);
                    setSelectedVariantId(rel.variants[0]?._id || '');
                    onSelectProduct(rel);
                  }}
                  className="ty-card ty-card-interactive rounded-2xl p-3.5 text-left flex flex-col gap-2.5 cursor-pointer"
                >
                  <div className="h-28 w-full rounded-xl bg-slate-50 dark:bg-[#0D0D12] flex items-center justify-center overflow-hidden p-2">
                    {rel.imageUrl ? (
                      <img
                        src={rel.imageUrl}
                        alt={rel.name}
                        className="max-h-full max-w-full object-contain"
                      />
                    ) : (
                      <span className="text-3xl">🛍️</span>
                    )}
                  </div>
                  <div>
                    <h4 className="text-xs font-extrabold text-navy dark:text-white line-clamp-1">
                      {rel.name}
                    </h4>
                    <div className="flex items-center gap-1 mt-1">
                      <Star
                        className={`w-3 h-3 ${
                          relCount > 0
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-slate-300 dark:text-zinc-700'
                        }`}
                      />
                      <span className="text-[10px] font-semibold text-slate-400">
                        {relCount > 0 ? `${relAvg.toFixed(1)} (${relCount})` : 'No reviews'}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <span className="text-xs font-black text-[#FF5A00] dark:text-[#F5C451]">
                        {formatINR(relVar.pricePaise, currency)}
                      </span>
                      {relVar.mrpPaise > relVar.pricePaise && (
                        <span className="text-[10px] text-slate-400 line-through">
                          {formatINR(relVar.mrpPaise, currency)}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Photo Lightbox Modal */}
      {lightboxPhoto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm"
            onClick={() => setLightboxPhoto(null)}
          />
          <div className="relative z-10 max-w-xl max-h-[85vh] rounded-2xl overflow-hidden bg-white dark:bg-zinc-900 p-2 shadow-2xl">
            <button
              type="button"
              onClick={() => setLightboxPhoto(null)}
              className="absolute right-3 top-3 rounded-full bg-slate-900/80 p-1.5 text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <img
              src={lightboxPhoto}
              alt="Customer review"
              className="max-h-[80vh] w-auto object-contain rounded-xl"
            />
          </div>
        </div>
      )}
    </div>
  );
}
