import {
  ArrowLeftRight,
  BellRing,
  Check,
  Headphones,
  Heart,
  ShoppingBag,
  Star,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { CATEGORY_STRIP_ITEMS } from '../constants/categories';
import type {
  AddressEntry,
  AppConfig,
  Product,
  ProductCategory,
  ProductReview,
} from '../types';
import { filterProducts, formatCurrencyINR } from '../utils/commerce';
import { getAccentTheme } from '../utils/theme';
import { isValidIndianMobile } from '../utils/validation';
import { CategoryDuotoneIcon } from './CategoryStrip';
import { HeroDealsAndPromos } from './HeroDealsAndPromos';
import { ProductQuickViewModal } from './ProductQuickViewModal';

interface StorefrontProps {
  products: Product[];
  appConfig: AppConfig;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  selectedCategory: ProductCategory | 'All';
  onCategoryChange: (cat: ProductCategory | 'All') => void;
  wishlistIds: string[];
  onToggleWishlist: (productId: string) => void;
  showSavedOnly: boolean;
  onToggleSavedOnly: (val: boolean) => void;
  cartCount: number;
  userDisplayName: string | null;
  selectedAddress: AddressEntry | null;
  quickInspectedProductId?: string | null;
  onClearQuickInspect?: () => void;
  onOpenCart: () => void;
  onOpenSupport: () => void;
  onOpenGiftCards: () => void;
  onOpenAdmin?: () => void;
  onAddToCart: (product: Product, selectedSize?: string) => void;
  onAddBundleToCart: (items: Product[]) => void;
  onBuyNow: (product: Product, selectedSize?: string) => void;
  onSubmitReview: (productId: string, review: ProductReview) => void;
  onSaveRestockRequest: (payload: { productId: string; productName: string; whatsapp: string }) => void;
  onSavePriceDropAlert: (payload: {
    productId: string;
    productName: string;
    whatsapp: string;
    targetPrice: number;
  }) => void;
  onWhatsAppQuickOrder: (payload: {
    product: Product;
    size?: string;
    fullName: string;
    phone: string;
    address: string;
    postalCode: string;
  }) => string;
}

const MAX_PRICE_CEILING = 200000;

function getInitialProductId(): string | null {
  if (typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get('product');
}

export function Storefront({
  products,
  appConfig,
  searchQuery,
  onSearchChange,
  selectedCategory,
  onCategoryChange,
  wishlistIds,
  onToggleWishlist,
  showSavedOnly,
  onToggleSavedOnly,
  cartCount,
  userDisplayName,
  selectedAddress,
  quickInspectedProductId,
  onClearQuickInspect,
  onOpenCart,
  onOpenSupport,
  onOpenGiftCards,
  onOpenAdmin,
  onAddToCart,
  onAddBundleToCart,
  onBuyNow,
  onSubmitReview,
  onSaveRestockRequest,
  onSavePriceDropAlert,
  onWhatsAppQuickOrder,
}: StorefrontProps) {
  const initialProductId = useMemo(() => getInitialProductId(), []);
  const [maxPrice, setMaxPrice] = useState<number>(MAX_PRICE_CEILING);
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc' | 'rating'>(
    'featured',
  );
  const [selectedProductId, setSelectedProductId] = useState<string | null>(initialProductId);
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});

  // Product Compare Tool (up to 2 products side by side)
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareModalOpen, setCompareModalOpen] = useState(false);

  // Restock Alert modal for Out-of-Stock items
  const [restockTarget, setRestockTarget] = useState<Product | null>(null);
  const [restockPhone, setRestockPhone] = useState('');
  const [restockError, setRestockError] = useState('');
  const [restockDone, setRestockDone] = useState(false);

  const theme = getAccentTheme(appConfig.accentColor);
  const activeCategoryMeta =
    CATEGORY_STRIP_ITEMS.find((c) => c.id === selectedCategory) || CATEGORY_STRIP_ITEMS[0];

  useEffect(() => {
    if (quickInspectedProductId) {
      setSelectedProductId(quickInspectedProductId);
    }
  }, [quickInspectedProductId]);

  const selectedProduct = useMemo(
    () => (selectedProductId ? products.find((p) => p.id === selectedProductId) || null : null),
    [products, selectedProductId],
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const trimmed = searchQuery.trim();
    if (trimmed) params.set('q', trimmed);
    else params.delete('q');
    if (selectedCategory !== 'All') params.set('category', selectedCategory);
    else params.delete('category');
    if (selectedProductId) params.set('product', selectedProductId);
    else params.delete('product');

    const queryStr = params.toString();
    const nextUrl = `${window.location.pathname}${queryStr ? `?${queryStr}` : ''}${window.location.hash}`;
    window.history.replaceState(null, '', nextUrl);
  }, [searchQuery, selectedCategory, selectedProductId]);

  const filtered = useMemo(() => {
    const base = filterProducts(products, {
      search: searchQuery,
      category: selectedCategory,
      maxPrice: maxPrice >= MAX_PRICE_CEILING ? Number.MAX_SAFE_INTEGER : maxPrice,
      sortBy,
    });
    return showSavedOnly ? base.filter((p) => wishlistIds.includes(p.id)) : base;
  }, [products, searchQuery, selectedCategory, maxPrice, sortBy, showSavedOnly, wishlistIds]);

  const compareProducts = useMemo(
    () => compareIds.map((id) => products.find((p) => p.id === id)).filter(Boolean) as Product[],
    [compareIds, products],
  );

  const toggleCompare = (productId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(productId)) return prev.filter((id) => id !== productId);
      if (prev.length >= 2) return [prev[1], productId];
      return [...prev, productId];
    });
  };

  const handleRestockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setRestockError('');
    if (!restockTarget) return;
    if (!isValidIndianMobile(restockPhone)) {
      setRestockError('Enter valid 10-digit WhatsApp mobile number.');
      return;
    }
    onSaveRestockRequest({
      productId: restockTarget.id,
      productName: restockTarget.name,
      whatsapp: restockPhone.trim(),
    });
    setRestockDone(true);
  };

  return (
    <section aria-labelledby="store-heading" className="space-y-6">
      {appConfig.showPromoBanner === false && (
        <h1
          id="store-heading"
          className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white"
        >
          {appConfig.brandName?.trim() || 'KartoOps'} — Studio Hardware Store &amp; Project Workspace
        </h1>
      )}
      {/* Great Indian Deal Fest Slider, Welcome Deal, Lightning Deals, Spin & Win, Recent Buyer */}
      <HeroDealsAndPromos
        appConfig={appConfig}
        products={products}
        onInspectProduct={(p) => setSelectedProductId(p.id)}
        onOpenGiftCards={onOpenGiftCards}
      />

      {/* Quick Service Bar */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <button
          type="button"
          onClick={onOpenCart}
          className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3.5 text-left transition-colors hover:border-[#2874f0] hover:bg-blue-50/30 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/80"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-[#2874f0] dark:bg-blue-950/50 dark:text-blue-400">
            <ShoppingBag className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-bold text-slate-900 dark:text-white">
              My Cart &amp; Rewards
            </span>
            <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
              {cartCount} {cartCount === 1 ? 'item' : 'items'} · Oops Coins Accepted
            </span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => onToggleSavedOnly(!showSavedOnly)}
          className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition-colors ${
            showSavedOnly
              ? 'border-[#2874f0] bg-[#2874f0] text-white'
              : 'border-slate-200 bg-white hover:border-[#2874f0] hover:bg-blue-50/30 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/80'
          }`}
        >
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
              showSavedOnly
                ? 'bg-white/20 text-white'
                : 'bg-rose-50 text-rose-600 dark:bg-rose-950/40'
            }`}
          >
            <Heart className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span
              className={`block text-sm font-bold ${
                showSavedOnly ? 'text-white' : 'text-slate-900 dark:text-white'
              }`}
            >
              Saved Wishlist
            </span>
            <span
              className={`block truncate text-xs ${
                showSavedOnly ? 'text-white/85' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {wishlistIds.length} saved items
            </span>
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenSupport}
          className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3.5 text-left transition-colors hover:border-[#2874f0] hover:bg-blue-50/30 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/80"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400">
            <Headphones className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-bold text-slate-900 dark:text-white">
              24×7 Support &amp; Discord
            </span>
            <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
              48h Replacement Guarantee
            </span>
          </span>
        </button>
      </div>

      {/* Real-Time Section Controls */}
      <div
        id="catalog-grid"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 sm:px-5 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-100/90 text-slate-900 dark:bg-sky-900/40 dark:text-slate-100">
            <CategoryDuotoneIcon category={selectedCategory} className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
              {selectedCategory === 'All'
                ? 'For You — Trending Deals'
                : `${activeCategoryMeta.label} Section`}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {activeCategoryMeta.tagline} ·{' '}
              <span className="font-mono font-bold text-slate-700 dark:text-slate-200">
                {filtered.length}
              </span>{' '}
              {filtered.length === 1 ? 'item' : 'items'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label
              htmlFor="price-filter"
              className="text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap"
            >
              Max:{' '}
              <span className="font-mono font-bold tabular-nums">
                {maxPrice >= MAX_PRICE_CEILING ? 'Any' : formatCurrencyINR(maxPrice)}
              </span>
            </label>
            <input
              id="price-filter"
              type="range"
              min={500}
              max={MAX_PRICE_CEILING}
              step={500}
              value={maxPrice}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
              className="w-24 sm:w-28 accent-[#2874f0]"
            />
          </div>

          <select
            aria-label="Sort products"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="featured">Sort: Featured</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
            <option value="rating">Top Rated</option>
          </select>

          {(selectedCategory !== 'All' || searchQuery.trim() || showSavedOnly) && (
            <button
              type="button"
              onClick={() => {
                onCategoryChange('All');
                onSearchChange('');
                onToggleSavedOnly(false);
                setMaxPrice(MAX_PRICE_CEILING);
              }}
              className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
            >
              Show All
            </button>
          )}
        </div>
      </div>

      {/* 4-Column Desktop Flipkart + Amazon + Myntra Hybrid Grid */}
      {products.length === 0 ? (
        <div
          data-testid="empty-storefront-state"
          className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center dark:border-slate-700 dark:bg-slate-900"
        >
          <p className="text-base font-extrabold text-slate-900 dark:text-white">
            No products added yet — Admin can add items from the Admin Panel
          </p>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
            The storefront starts 100% clean. Add real SKUs in Admin → Inventory or browse Gaming Gift Cards.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            {onOpenAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className={`rounded-lg px-4 py-2.5 text-xs font-bold text-white shadow-xs ${theme.primaryBg}`}
              >
                Open Admin Panel
              </button>
            )}
            <button
              type="button"
              onClick={onOpenGiftCards}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              Browse Gaming Gift Cards
            </button>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center dark:border-slate-800 dark:bg-slate-900">
          <p className="text-base font-bold text-slate-900 dark:text-white">
            No items in {selectedCategory === 'All' ? 'this view' : `"${selectedCategory}"`} yet
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Add items to this category from Admin → Inventory or reset your filters.
          </p>
          <button
            type="button"
            onClick={() => {
              onSearchChange('');
              onCategoryChange('All');
              onToggleSavedOnly(false);
              setMaxPrice(MAX_PRICE_CEILING);
            }}
            className={`mt-4 rounded-lg px-4 py-2 text-xs font-bold text-white ${theme.primaryBg}`}
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div
          data-testid="product-grid"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          {filtered.map((product) => {
            const hasImage = Boolean(product.imageUrl) && !imgErrors[product.id];
            const isOutOfStock = product.stock <= 0;
            const isComparing = compareIds.includes(product.id);
            const discountPct =
              product.originalPrice && product.originalPrice > product.price
                ? Math.round(
                    ((product.originalPrice - product.price) / product.originalPrice) * 100,
                  )
                : 0;

            return (
              <article
                key={product.id}
                className="group relative flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
              >
                {/* Top Left Highlight / Out of Stock Badge */}
                <div className="absolute left-2.5 top-2.5 z-10 flex flex-col gap-1">
                  {isOutOfStock ? (
                    <span className="rounded-md bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold uppercase text-white shadow-xs">
                      Out of Stock
                    </span>
                  ) : (
                    product.highlightBadge &&
                    product.highlightBadge !== 'None' && (
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase shadow-xs ${
                          product.highlightBadge === 'Best Seller'
                            ? 'bg-[#ff9f00] text-slate-950'
                            : product.highlightBadge === 'Hot Deal'
                              ? 'bg-rose-600 text-white'
                              : 'bg-indigo-600 text-white'
                        }`}
                      >
                        {product.highlightBadge}
                      </span>
                    )
                  )}
                </div>

                {/* Top Right Wishlist & Compare Controls */}
                <div className="absolute right-2.5 top-2.5 z-10 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => toggleCompare(product.id)}
                    aria-label={`Compare ${product.name}`}
                    className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-[10px] font-bold shadow-xs transition-colors ${
                      isComparing
                        ? 'bg-[#2874f0] text-white'
                        : 'bg-white/90 text-slate-700 hover:bg-white dark:bg-slate-900/90 dark:text-slate-200'
                    }`}
                  >
                    {isComparing ? <Check className="h-3 w-3" /> : <ArrowLeftRight className="h-3 w-3" />}
                    Compare
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleWishlist(product.id)}
                    aria-label={
                      wishlistIds.includes(product.id)
                        ? `Remove ${product.name} from wishlist`
                        : `Save ${product.name} to wishlist`
                    }
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-white/90 text-slate-500 shadow-xs hover:text-rose-600 dark:bg-slate-900/90"
                  >
                    <Heart
                      className={`h-3.5 w-3.5 ${
                        wishlistIds.includes(product.id) ? 'fill-rose-600 text-rose-600' : ''
                      }`}
                    />
                  </button>
                </div>

                {/* Clickable Image Surface -> Quick-View Slide-Up Modal */}
                <button
                  type="button"
                  onClick={() => setSelectedProductId(product.id)}
                  aria-label={`Quick view ${product.name}`}
                  className="aspect-[4/3] w-full overflow-hidden bg-slate-100 text-left dark:bg-slate-800"
                >
                  {hasImage ? (
                    <img
                      src={product.imageUrl}
                      alt={product.name}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setImgErrors((prev) => ({ ...prev, [product.id]: true }))
                      }
                      className={`h-full w-full object-cover transition-transform duration-200 group-hover:scale-105 ${
                        isOutOfStock ? 'opacity-60 grayscale' : ''
                      }`}
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100 p-4 dark:from-slate-800 dark:to-slate-900">
                      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-100/90 dark:bg-sky-900/40">
                        <CategoryDuotoneIcon category={product.category} className="h-9 w-9" />
                      </span>
                      <span className="mt-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        {product.category} · {product.brand}
                      </span>
                    </div>
                  )}
                </button>

                <div className="flex flex-1 flex-col p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      {product.brand}
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                      {product.rating.toFixed(1)}
                      <Star className="h-2.5 w-2.5 fill-white" aria-hidden="true" />
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedProductId(product.id)}
                    className="mt-1.5 line-clamp-1 text-left text-sm font-bold text-slate-900 hover:text-[#2874f0] dark:text-white dark:hover:text-blue-400"
                  >
                    {product.name}
                  </button>

                  <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    {product.description}
                  </p>

                  <div className="mt-auto pt-3">
                    <div className="flex flex-wrap items-baseline gap-1.5">
                      <span className="font-mono text-base font-extrabold text-slate-900 tabular-nums dark:text-white">
                        {formatCurrencyINR(product.price)}
                      </span>
                      {product.originalPrice && product.originalPrice > product.price && (
                        <span className="font-mono text-[11px] text-slate-400 line-through tabular-nums">
                          {formatCurrencyINR(product.originalPrice)}
                        </span>
                      )}
                      {discountPct > 0 && (
                        <span className="text-[11px] font-extrabold text-emerald-700 dark:text-emerald-400">
                          {discountPct}% off
                        </span>
                      )}
                    </div>

                    <div className="mt-1 flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        Free Delivery
                      </span>
                      <span
                        className={`font-semibold ${
                          isOutOfStock
                            ? 'text-rose-600 dark:text-rose-400'
                            : product.stock <= 5
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-slate-500'
                        }`}
                      >
                        {isOutOfStock
                          ? 'Sold Out'
                          : product.stock <= 5
                            ? `Only ${product.stock} left!`
                            : `${product.stock} in stock`}
                      </span>
                    </div>

                    {isOutOfStock ? (
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled
                          className="min-h-[38px] cursor-not-allowed rounded-lg bg-slate-200 px-2 text-[11px] font-bold text-slate-500 dark:bg-slate-800"
                        >
                          Buy Now
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRestockTarget(product);
                            setRestockDone(false);
                            setRestockError('');
                          }}
                          className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg bg-[#2874f0] px-2 text-[11px] font-bold text-white hover:bg-blue-700"
                        >
                          <BellRing className="h-3 w-3" />
                          Notify Me
                        </button>
                      </div>
                    ) : (
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => onAddToCart(product)}
                          aria-label={`Add ${product.name} to cart`}
                          className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 text-[11px] font-bold text-slate-900 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          <ShoppingBag className="h-3 w-3" aria-hidden="true" />
                          Add to Cart
                        </button>
                        <button
                          type="button"
                          onClick={() => onBuyNow(product)}
                          aria-label={`Buy ${product.name} now`}
                          className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg bg-[#ff9f00] px-2 text-[11px] font-extrabold text-slate-950 shadow-xs hover:bg-[#f39300] whitespace-nowrap"
                        >
                          <Zap className="h-3 w-3" aria-hidden="true" />
                          Buy Now
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Floating Compare (2) Tray */}
      {compareProducts.length > 0 && (
        <div className="fixed bottom-16 left-1/2 z-30 flex -translate-x-1/2 items-center gap-3 rounded-full border border-slate-200 bg-slate-900 px-4 py-2 text-xs text-white shadow-2xl md:bottom-5">
          <span className="font-bold">Compare ({compareProducts.length}/2)</span>
          <button
            type="button"
            disabled={compareProducts.length < 2}
            onClick={() => setCompareModalOpen(true)}
            className="rounded-full bg-[#ff9f00] px-3 py-1 font-extrabold text-slate-950 disabled:opacity-50"
          >
            {compareProducts.length < 2 ? 'Pick 1 More' : 'Compare Now'}
          </button>
          <button
            type="button"
            aria-label="Clear compare list"
            onClick={() => setCompareIds([])}
            className="text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 2-Product Side-by-Side Compare Modal */}
      {compareModalOpen && compareProducts.length === 2 && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Compare products side by side"
        >
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900 animate-modal-slide-up">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
                <ArrowLeftRight className="h-4 w-4 text-[#2874f0]" />
                Product Comparison
              </h2>
              <button
                type="button"
                onClick={() => setCompareModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-4">
              {compareProducts.map((item) => (
                <div
                  key={item.id}
                  className="space-y-2 rounded-xl border border-slate-200 p-4 text-xs dark:border-slate-800"
                >
                  <p className="text-[11px] font-bold uppercase text-[#2874f0]">{item.brand}</p>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {item.name}
                  </h3>
                  <div className="space-y-1.5 border-t border-slate-100 pt-2 dark:border-slate-800">
                    <p>
                      <span className="text-slate-500">Price:</span>{' '}
                      <strong className="font-mono">{formatCurrencyINR(item.price)}</strong>
                    </p>
                    <p>
                      <span className="text-slate-500">Rating:</span>{' '}
                      <strong className="text-emerald-700">{item.rating.toFixed(1)} ★</strong>
                    </p>
                    <p>
                      <span className="text-slate-500">Category:</span> <strong>{item.category}</strong>
                    </p>
                    <p>
                      <span className="text-slate-500">Stock:</span>{' '}
                      <strong>{item.stock > 0 ? `${item.stock} available` : 'Out of stock'}</strong>
                    </p>
                    <p className="text-slate-600 dark:text-slate-300">{item.description}</p>
                  </div>
                  <button
                    type="button"
                    disabled={item.stock <= 0}
                    onClick={() => {
                      onBuyNow(item);
                      setCompareModalOpen(false);
                    }}
                    className="mt-2 min-h-[38px] w-full rounded-lg bg-[#ff9f00] text-xs font-extrabold text-slate-950 disabled:opacity-50"
                  >
                    Buy Now
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Out of Stock Restock Notification Modal */}
      {restockTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900 animate-modal-slide-up">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
                <BellRing className="h-4 w-4 text-[#2874f0]" />
                Notify Me When Back
              </h2>
              <button
                type="button"
                onClick={() => setRestockTarget(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
              Enter your 10-digit WhatsApp number to get an instant restock alert for{' '}
              <strong>{restockTarget.name}</strong>.
            </p>
            {restockDone ? (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-bold text-emerald-800">
                ✅ Alert saved! Admin inventory team notified for {restockPhone}.
              </div>
            ) : (
              <form onSubmit={handleRestockSubmit} className="mt-4 space-y-3">
                {restockError && <p className="text-xs font-semibold text-red-600">{restockError}</p>}
                <input
                  type="tel"
                  value={restockPhone}
                  onChange={(e) => setRestockPhone(e.target.value)}
                  placeholder="10-digit WhatsApp mobile (e.g. 9820411223)"
                  className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  required
                />
                <button
                  type="submit"
                  className="min-h-[40px] w-full rounded-lg bg-[#2874f0] text-xs font-bold text-white"
                >
                  Save Restock Alert
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Rich Glassmorphism Slide-Up Quick-View PDP Modal */}
      <ProductQuickViewModal
        product={selectedProduct}
        allProducts={products}
        isWishlisted={selectedProduct ? wishlistIds.includes(selectedProduct.id) : false}
        onToggleWishlist={onToggleWishlist}
        userDisplayName={userDisplayName}
        selectedAddress={selectedAddress}
        onClose={() => {
          setSelectedProductId(null);
          onClearQuickInspect?.();
        }}
        onAddToCart={onAddToCart}
        onAddBundleToCart={onAddBundleToCart}
        onSubmitReview={onSubmitReview}
        onSavePriceDropAlert={onSavePriceDropAlert}
        onWhatsAppQuickOrder={onWhatsAppQuickOrder}
      />
    </section>
  );
}
