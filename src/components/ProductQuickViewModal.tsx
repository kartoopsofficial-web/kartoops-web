import {
  Bell,
  Check,
  CheckCircle2,
  Clock,
  Flame,
  Heart,
  Link2,
  MapPin,
  MessageCircle,
  Ruler,
  Share2,
  ShoppingBag,
  Sparkles,
  Star,
  Truck,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { STORE_UPI_ID, STORE_WHATSAPP_NUMBER } from '../data/seed';
import type { AddressEntry, Product, ProductReview } from '../types';
import {
  type ApparelFitPreference,
  type IndianApparelSize,
  buildWhatsAppOrderMessage,
  checkIndianPincodeDelivery,
  formatCurrencyINR,
  recommendIndianSize,
} from '../utils/commerce';
import { validateFakeOrderGuard } from '../utils/validation';
import { CategoryDuotoneIcon } from './CategoryStrip';

interface ProductQuickViewModalProps {
  product: Product | null;
  allProducts: Product[];
  isWishlisted: boolean;
  onToggleWishlist: (productId: string) => void;
  userDisplayName: string | null;
  selectedAddress: AddressEntry | null;
  onClose: () => void;
  onAddToCart: (product: Product, selectedSize?: string) => void;
  onAddBundleToCart: (items: Product[]) => void;
  onSubmitReview: (productId: string, review: ProductReview) => void;
  onSavePriceDropAlert: (payload: { productId: string; productName: string; whatsapp: string; targetPrice: number }) => void;
  onWhatsAppQuickOrder: (payload: {
    product: Product;
    size?: string;
    fullName: string;
    phone: string;
    address: string;
    postalCode: string;
  }) => string;
}

const QA_CHIPS: { label: string; answer: string }[] = [
  {
    label: 'Delivery Time',
    answer: 'Metro cities (Mumbai, Delhi, Bengaluru, Hyderabad) me 2-3 days aur baaki Pan-India me 3-4 working days me express delivery hoti hai! 🚚',
  },
  {
    label: 'Cash on Delivery',
    answer: 'Haanji! Cash on Delivery (COD) available hai — par UPI se pay karne par instant ₹50 extra discount + priority shipping milti hai! 💸',
  },
  {
    label: 'Return Policy',
    answer: 'Agar product defective, damaged, ya galat aaye toh delivery ke 48 hours ke andar photo/video WhatsApp (8340144403) karein — 100% free replacement ya full refund! 🛡️',
  },
  {
    label: 'Material Quality',
    answer: '100% genuine studio-tested quality with sealed brand box & multi-point inspection before dispatch ✅',
  },
];

const SIZES: IndianApparelSize[] = ['S', 'M', 'L', 'XL', 'XXL'];

export function ProductQuickViewModal({
  product,
  allProducts,
  isWishlisted,
  onToggleWishlist,
  userDisplayName,
  selectedAddress,
  onClose,
  onAddToCart,
  onAddBundleToCart,
  onSubmitReview,
  onSavePriceDropAlert,
  onWhatsAppQuickOrder,
}: ProductQuickViewModalProps) {
  const [activeThumb, setActiveThumb] = useState(0);
  const [selectedSize, setSelectedSize] = useState<IndianApparelSize | ''>('');
  const [sizeFinderOpen, setSizeFinderOpen] = useState(false);
  const [heightFt, setHeightFt] = useState(5);
  const [heightIn, setHeightIn] = useState(8);
  const [weightKg, setWeightKg] = useState(68);
  const [fitPref, setFitPref] = useState<ApparelFitPreference>('Regular');
  const [suggestedSize, setSuggestedSize] = useState<IndianApparelSize | null>(null);

  const [pincode, setPincode] = useState(selectedAddress?.postalCode || '');
  const [pinStatus, setPinStatus] = useState<{ valid: boolean; message: string } | null>(null);
  const [urgencySec, setUrgencySec] = useState(14 * 60 + 42);
  const [activeQa, setActiveQa] = useState<string | null>(null);
  const [shareCouponUnlocked, setShareCouponUnlocked] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Price drop alert
  const [priceDropOpen, setPriceDropOpen] = useState(false);
  const [pdWhatsapp, setPdWhatsapp] = useState('');
  const [pdTargetPrice, setPdTargetPrice] = useState('');
  const [pdSaved, setPdSaved] = useState(false);

  // Bundle checkbox
  const [bundleAddonSelected, setBundleAddonSelected] = useState(true);

  // Review state
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState('');
  const [revSubmitting, setRevSubmitting] = useState(false);

  // Quick Buy on WhatsApp Form
  const [waFormOpen, setWaFormOpen] = useState(false);
  const [waName, setWaName] = useState(selectedAddress?.fullName || userDisplayName || '');
  const [waPhone, setWaPhone] = useState(selectedAddress?.phone || '');
  const [waAddress, setWaAddress] = useState(selectedAddress ? `${selectedAddress.street}, ${selectedAddress.city}` : '');
  const [waPin, setWaPin] = useState(selectedAddress?.postalCode || '');
  const [waError, setWaError] = useState('');
  const [waReadyUrl, setWaReadyUrl] = useState('');

  useEffect(() => {
    if (!product) return;
    setActiveThumb(0);
    setSelectedSize(product.sizes?.[1] as IndianApparelSize || (product.category === 'Fashion' ? 'M' : ''));
    setSuggestedSize(null);
    setPinStatus(null);
    setActiveQa(null);
    setWaFormOpen(false);
    setWaReadyUrl('');
    setWaError('');
    setPdTargetPrice(String(Math.round(product.price * 0.85)));
    setPdSaved(false);
  }, [product]);

  useEffect(() => {
    if (!product) return;
    const t = setInterval(() => {
      setUrgencySec((prev) => (prev > 30 ? prev - 1 : 14 * 60));
    }, 1000);
    return () => clearInterval(t);
  }, [product]);

  const companionProduct = useMemo(() => {
    if (!product) return null;
    return (
      allProducts.find(
        (p) => p.id !== product.id && p.published && p.stock > 0 && p.price < 8000,
      ) || allProducts.find((p) => p.id !== product.id && p.published && p.stock > 0) || null
    );
  }, [allProducts, product]);

  if (!product) return null;

  const needsSize = product.category === 'Fashion' || Boolean(product.sizes?.length);
  const galleryThumbs =
    product.gallery && product.gallery.length >= 4
      ? product.gallery.slice(0, 4)
      : product.imageUrl
        ? [product.imageUrl, product.imageUrl, product.imageUrl, product.imageUrl]
        : [];
  const reviewsList = product.reviews || [];

  const minUrg = String(Math.floor(urgencySec / 60)).padStart(2, '0');
  const secUrg = String(urgencySec % 60).padStart(2, '0');

  const handleFindSize = () => {
    const rec = recommendIndianSize({
      heightFeet: heightFt,
      heightInches: heightIn,
      weightKg,
      fit: fitPref,
    });
    setSuggestedSize(rec);
    setSelectedSize(rec);
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (revComment.trim().length < 4 || revSubmitting) return;
    setRevSubmitting(true);
    const author = userDisplayName?.trim() || 'Verified Customer';
    let aiReply =
      revRating < 3
        ? `Maafi chahte hain ${author}! Aapki madad ke liye WhatsApp Support (https://wa.me/${STORE_WHATSAPP_NUMBER}) par photo bhejein — 48h replacement guarantee active hai.`
        : `Bahut shukriya ${author} ji! Aapka ${revRating}★ review humare liye bahut special hai ❤️`;

    try {
      const resp = await fetch('/api/ai/review-reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          authorName: author,
          rating: revRating,
          comment: revComment.trim(),
          productName: product.name,
        }),
      });
      const data = (await resp.json()) as { reply?: string };
      if (data.reply) aiReply = data.reply;
    } catch {
      // use local Hinglish fallback
    }

    onSubmitReview(product.id, {
      id: `rev-${Date.now()}`,
      authorName: author,
      rating: revRating,
      comment: revComment.trim(),
      verifiedBuyer: true,
      createdAt: new Date().toISOString(),
      aiReply,
    });
    setRevComment('');
    setRevSubmitting(false);
  };

  const handleWaSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setWaError('');
    if (needsSize && !selectedSize) {
      setWaError('Please select a Size (S, M, L, XL, XXL) before ordering.');
      return;
    }
    const guardErr = validateFakeOrderGuard({
      fullName: waName,
      phone: waPhone,
      address: waAddress,
      postalCode: waPin,
    });
    if (guardErr) {
      setWaError(guardErr);
      return;
    }

    const orderNum = onWhatsAppQuickOrder({
      product,
      size: selectedSize || undefined,
      fullName: waName.trim(),
      phone: waPhone.trim(),
      address: waAddress.trim(),
      postalCode: waPin.trim(),
    });

    const msg = buildWhatsAppOrderMessage({
      orderNumber: orderNum,
      productSummary: `${product.name} × 1`,
      selectedSize: selectedSize || undefined,
      customerName: waName.trim(),
      phone: waPhone.trim(),
      fullAddress: waAddress.trim(),
      postalCode: waPin.trim(),
      totalAmount: product.price,
      paymentMethod: 'UPI',
      upiId: STORE_UPI_ID,
    });
    setWaReadyUrl(`https://wa.me/${STORE_WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`);
  };

  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(
    `Check out ${product.name} at just ${formatCurrencyINR(product.price)} on KartoOps! ${typeof window !== 'undefined' ? window.location.origin : ''}/?product=${product.id}`,
  )}`;

  const discountPct =
    product.originalPrice && product.originalPrice > product.price
      ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/65 p-0 backdrop-blur-md sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
    >
      <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-2xl dark:border-slate-800 dark:bg-slate-900 animate-modal-slide-up">
        {/* Sticky Top Bar inside Quick-View */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white/95 px-5 py-3 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-bold text-[#2874f0]">{product.brand}</span>
            <span>·</span>
            <span>{product.category}</span>
            {product.highlightBadge && product.highlightBadge !== 'None' && (
              <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                {product.highlightBadge}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleWishlist(product.id)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-rose-600 dark:border-slate-700"
              aria-label="Toggle wishlist"
            >
              <Heart className={`h-4 w-4 ${isWishlisted ? 'fill-rose-600 text-rose-600' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close product details"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid gap-6 p-5 sm:p-6 md:grid-cols-12">
          {/* Left: 4-Thumbnail Interactive Gallery */}
          <div className="space-y-3 md:col-span-5">
            <div className="group relative aspect-square overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950">
              {galleryThumbs.length > 0 ? (
                <img
                  src={galleryThumbs[activeThumb] || product.imageUrl}
                  alt={product.name}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-110"
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-3 p-6">
                  <CategoryDuotoneIcon category={product.category} className="h-24 w-24" />
                  <span className="text-xs font-semibold text-slate-500">{product.brand}</span>
                </div>
              )}
              {discountPct > 0 && (
                <span className="absolute left-3 top-3 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-extrabold text-white shadow-sm">
                  {discountPct}% OFF
                </span>
              )}
            </div>

            {/* 4 Thumbnail Previews */}
            <div className="grid grid-cols-4 gap-2">
              {[0, 1, 2, 3].map((idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveThumb(idx)}
                  className={`aspect-square overflow-hidden rounded-xl border-2 bg-slate-50 p-1 transition-all dark:bg-slate-950 ${
                    activeThumb === idx
                      ? 'border-[#2874f0] ring-2 ring-blue-500/20'
                      : 'border-slate-200 opacity-75 hover:opacity-100 dark:border-slate-800'
                  }`}
                >
                  {galleryThumbs[idx] ? (
                    <img
                      src={galleryThumbs[idx]}
                      alt={`${product.name} view ${idx + 1}`}
                      className="h-full w-full rounded-lg object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center">
                      <CategoryDuotoneIcon category={product.category} className="h-6 w-6" />
                    </div>
                  )}
                </button>
              ))}
            </div>

            {/* Share on WhatsApp to Unlock ₹50 Coupon + Price Drop Alert */}
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <a
                  href={whatsappShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setShareCouponUnlocked(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  Share on WhatsApp to Unlock ₹50 Coupon
                </a>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(`${window.location.origin}/?product=${product.id}`);
                    setCopiedLink(true);
                    setTimeout(() => setCopiedLink(false), 2000);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2874f0] hover:underline"
                >
                  {copiedLink ? <Check className="h-3 w-3" /> : <Link2 className="h-3 w-3" />}
                  {copiedLink ? 'Copied' : 'Copy Link'}
                </button>
              </div>
              {shareCouponUnlocked && (
                <p className="rounded-lg bg-emerald-100 px-2.5 py-1.5 text-[11px] font-bold text-emerald-900">
                  🎉 Unlocked! Use coupon <code className="font-mono underline">SHARE50</code> at checkout for ₹50 OFF!
                </p>
              )}

              <button
                type="button"
                onClick={() => setPriceDropOpen((o) => !o)}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Bell className="h-3.5 w-3.5 text-amber-500" />
                Notify Me on Price Drop
              </button>
              {priceDropOpen && (
                <div className="space-y-2 pt-1">
                  {pdSaved ? (
                    <p className="text-[11px] font-bold text-emerald-700">
                      ✅ Price Drop Alert active! We&apos;ll message {pdWhatsapp} when price drops to ₹{pdTargetPrice}.
                    </p>
                  ) : (
                    <div className="grid grid-cols-3 gap-1.5">
                      <input
                        type="tel"
                        value={pdWhatsapp}
                        onChange={(e) => setPdWhatsapp(e.target.value)}
                        placeholder="WhatsApp No."
                        className="col-span-2 h-8 rounded border border-slate-300 px-2 text-[11px] dark:border-slate-700 dark:bg-slate-900"
                      />
                      <input
                        type="number"
                        value={pdTargetPrice}
                        onChange={(e) => setPdTargetPrice(e.target.value)}
                        placeholder="Target ₹"
                        className="h-8 rounded border border-slate-300 px-2 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (pdWhatsapp.trim().length >= 10) {
                            onSavePriceDropAlert({
                              productId: product.id,
                              productName: product.name,
                              whatsapp: pdWhatsapp.trim(),
                              targetPrice: Number(pdTargetPrice) || product.price,
                            });
                            setPdSaved(true);
                          }
                        }}
                        className="col-span-3 h-8 rounded bg-[#2874f0] text-[11px] font-bold text-white"
                      >
                        Set Alert
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right: Specs, Rating, Stock Urgency, Size Finder, Delivery Check, Bundle & Reviews */}
          <div className="space-y-4 md:col-span-7">
            <div>
              <h2 id="pdp-title" className="text-xl font-extrabold text-slate-900 sm:text-2xl dark:text-white">
                {product.name}
              </h2>
              <div className="mt-2 flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-0.5 text-xs font-bold text-white">
                  {product.rating.toFixed(1)} <Star className="h-3 w-3 fill-white" />
                </span>
                <span className="text-xs font-medium text-slate-500">
                  {reviewsList.length} Verified Ratings &amp; Reviews
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-baseline gap-2.5">
                <span className="font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
                  {formatCurrencyINR(product.price)}
                </span>
                {product.originalPrice && product.originalPrice > product.price && (
                  <span className="font-mono text-sm text-slate-400 line-through">
                    {formatCurrencyINR(product.originalPrice)}
                  </span>
                )}
                <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  Free Delivery
                </span>
              </div>
            </div>

            {/* Stock Urgency Bar + Countdown */}
            <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs dark:border-amber-900/50 dark:bg-amber-950/30">
              <div className="flex flex-wrap items-center justify-between gap-2 font-bold text-amber-900 dark:text-amber-200">
                <span className="flex items-center gap-1.5">
                  <Flame className="h-4 w-4 text-rose-600" />
                  {product.stock > 0
                    ? `Hurry! Only ${Math.min(product.stock, 9)} items left in stock`
                    : 'Currently Out of Stock'}
                </span>
                <span className="flex items-center gap-1 font-mono text-[11px] text-rose-700 dark:text-rose-400">
                  <Clock className="h-3.5 w-3.5" />
                  Deal ends in {minUrg}:{secUrg}
                </span>
              </div>
            </div>

            {/* 3-Bullet Highlights */}
            <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
              {(product.highlights && product.highlights.length > 0
                ? product.highlights
                : [
                    product.description,
                    'UPI, Razorpay, Card & COD supported with Oops Coins cashback',
                    '48-Hour Defective / Wrong Item Free Replacement Policy',
                  ]
              ).map((bullet, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span>{bullet}</span>
                </li>
              ))}
            </ul>

            {/* Interactive Size Selector (S, M, L, XL, XXL) + Find My Size */}
            {needsSize && (
              <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    Select Size {selectedSize ? `(${selectedSize})` : '(Required)'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSizeFinderOpen((s) => !s)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#2874f0] hover:underline"
                  >
                    <Ruler className="h-3.5 w-3.5" />
                    Find My Size
                  </button>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {SIZES.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setSelectedSize(sz)}
                      className={`h-9 min-w-[44px] rounded-lg border px-3 text-xs font-extrabold transition-all ${
                        selectedSize === sz
                          ? 'border-[#2874f0] bg-[#2874f0] text-white shadow-xs'
                          : 'border-slate-300 bg-white text-slate-800 hover:border-[#2874f0] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200'
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>

                {sizeFinderOpen && (
                  <div className="mt-3 space-y-2.5 rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-950">
                    <div className="grid grid-cols-3 gap-2">
                      <label className="block">
                        <span className="text-[11px] text-slate-500">Height (ft)</span>
                        <input
                          type="number"
                          min={4}
                          max={7}
                          value={heightFt}
                          onChange={(e) => setHeightFt(Number(e.target.value))}
                          className="mt-1 h-8 w-full rounded border border-slate-300 px-2 dark:border-slate-700 dark:bg-slate-900"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[11px] text-slate-500">Inches</span>
                        <input
                          type="number"
                          min={0}
                          max={11}
                          value={heightIn}
                          onChange={(e) => setHeightIn(Number(e.target.value))}
                          className="mt-1 h-8 w-full rounded border border-slate-300 px-2 dark:border-slate-700 dark:bg-slate-900"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[11px] text-slate-500">Weight (kg)</span>
                        <input
                          type="number"
                          min={35}
                          max={150}
                          value={weightKg}
                          onChange={(e) => setWeightKg(Number(e.target.value))}
                          className="mt-1 h-8 w-full rounded border border-slate-300 px-2 dark:border-slate-700 dark:bg-slate-900"
                        />
                      </label>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex gap-1.5">
                        {(['Slim', 'Regular', 'Oversized'] as const).map((fit) => (
                          <button
                            key={fit}
                            type="button"
                            onClick={() => setFitPref(fit)}
                            className={`rounded px-2.5 py-1 text-[11px] font-semibold ${
                              fitPref === fit ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-700'
                            }`}
                          >
                            {fit}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={handleFindSize}
                        className="rounded-lg bg-[#2874f0] px-3 py-1.5 text-[11px] font-bold text-white"
                      >
                        Calculate Best Fit
                      </button>
                    </div>
                    {suggestedSize && (
                      <p className="font-bold text-emerald-700 dark:text-emerald-400">
                        Recommended Size: {suggestedSize} (Auto-selected for you!)
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Check Delivery Indian Pincode Box */}
            <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                <MapPin className="h-4 w-4 text-[#2874f0]" />
                <input
                  type="text"
                  maxLength={6}
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter 6-digit Pincode"
                  aria-label="Check delivery pincode"
                  className="h-8 w-36 rounded-lg border border-slate-300 px-2.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <button
                  type="button"
                  onClick={() => setPinStatus(checkIndianPincodeDelivery(pincode))}
                  className="h-8 rounded-lg bg-slate-900 px-3 text-xs font-bold text-white hover:bg-slate-800 dark:bg-[#2874f0]"
                >
                  Check Delivery
                </button>
              </div>
              {pinStatus && (
                <p
                  className={`mt-2 flex items-center gap-1.5 text-xs font-semibold ${
                    pinStatus.valid ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600'
                  }`}
                >
                  <Truck className="h-3.5 w-3.5" />
                  {pinStatus.message}
                </p>
              )}
            </div>

            {/* Dual Action CTAs */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={product.stock <= 0}
                onClick={() => {
                  onAddToCart(product, selectedSize || undefined);
                  onClose();
                }}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#ff9f00] px-4 text-xs font-extrabold text-slate-950 shadow-sm hover:bg-[#f39300] disabled:opacity-50"
              >
                <ShoppingBag className="h-4 w-4" />
                Add to Cart
              </button>
              <button
                type="button"
                disabled={product.stock <= 0}
                onClick={() => setWaFormOpen((o) => !o)}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
              >
                <MessageCircle className="h-4 w-4" />
                Quick Buy on WhatsApp
              </button>
            </div>

            {/* Expandable Quick Buy on WhatsApp Form (Full Validation + Prefilled Link) */}
            {waFormOpen && (
              <form
                onSubmit={handleWaSubmit}
                className="space-y-3 rounded-xl border-2 border-emerald-500/40 bg-emerald-50/40 p-4 dark:bg-emerald-950/20"
              >
                <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                  Instant WhatsApp Checkout Form
                </p>
                {waError && <p className="text-xs font-semibold text-red-600">{waError}</p>}
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <input
                    type="text"
                    value={waName}
                    onChange={(e) => setWaName(e.target.value)}
                    placeholder="Customer Full Name"
                    className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                    required
                  />
                  <input
                    type="tel"
                    value={waPhone}
                    onChange={(e) => setWaPhone(e.target.value)}
                    placeholder="10-digit Mobile Number"
                    className="h-9 rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                    required
                  />
                </div>
                <input
                  type="text"
                  value={waAddress}
                  onChange={(e) => setWaAddress(e.target.value)}
                  placeholder="Full Delivery Address (House, Street, City)"
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                  required
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={6}
                    value={waPin}
                    onChange={(e) => setWaPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="6-digit Pincode"
                    className="h-9 w-36 rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                    required
                  />
                  <button
                    type="submit"
                    className="h-9 flex-1 rounded-lg bg-emerald-600 px-4 text-xs font-extrabold text-white hover:bg-emerald-700"
                  >
                    Confirm Order on WhatsApp
                  </button>
                </div>
                {waReadyUrl && (
                  <div className="rounded-lg bg-white p-3 text-xs shadow-xs dark:bg-slate-900">
                    <p className="font-extrabold text-emerald-700">
                      ✅ Order Confirmed! Thank You. — Be with us, Deal with us!
                    </p>
                    <a
                      href={waReadyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      <MessageCircle className="h-4 w-4" />
                      Send Order Details on WhatsApp Now
                    </a>
                  </div>
                )}
              </form>
            )}

            {/* Frequently Bought Together */}
            {companionProduct && (
              <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
                <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                  Frequently Bought Together
                </p>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={bundleAddonSelected}
                      onChange={(e) => setBundleAddonSelected(e.target.checked)}
                      className="accent-[#2874f0]"
                    />
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      + {companionProduct.name} ({formatCurrencyINR(companionProduct.price)})
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      onAddBundleToCart(
                        bundleAddonSelected ? [product, companionProduct] : [product],
                      );
                      onClose();
                    }}
                    className="rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white dark:bg-[#2874f0]"
                  >
                    Add {bundleAddonSelected ? 'Both' : 'Item'} ·{' '}
                    {formatCurrencyINR(
                      product.price + (bundleAddonSelected ? companionProduct.price : 0),
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* Ask a Question Chips */}
            <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
              <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                Ask a Question (Instant Hinglish Answers)
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {QA_CHIPS.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => setActiveQa(chip.answer)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-[#2874f0] hover:text-[#2874f0] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
              {activeQa && (
                <p className="mt-2.5 rounded-lg bg-blue-50 p-2.5 text-xs text-slate-800 dark:bg-blue-950/30 dark:text-blue-200">
                  {activeQa}
                </p>
              )}
            </div>

            {/* Customer Reviews & Interactive Write a Review */}
            <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Customer Reviews ({product.rating.toFixed(1)}/5 ★)
                </h3>
                <span className="text-[11px] text-slate-500">
                  Posting as: <strong>{userDisplayName || 'Verified Customer'}</strong>
                </span>
              </div>

              <form onSubmit={(e) => void handleReviewSubmit(e)} className="space-y-2 rounded-lg bg-slate-50 p-3 dark:bg-slate-950">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Rate this product (1-5 Stars):
                  </span>
                  <div className="flex gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRevRating(star)}
                        aria-label={`Rate ${star} stars`}
                      >
                        <Star
                          className={`h-4 w-4 ${
                            star <= revRating
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-300'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={revComment}
                    onChange={(e) => setRevComment(e.target.value)}
                    placeholder="Share your honest experience..."
                    className="h-9 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
                    required
                  />
                  <button
                    type="submit"
                    disabled={revSubmitting}
                    className="h-9 rounded-lg bg-[#2874f0] px-3.5 text-xs font-bold text-white disabled:opacity-50"
                  >
                    {revSubmitting ? 'Posting...' : 'Write a Review'}
                  </button>
                </div>
              </form>

              <div className="space-y-2.5">
                {reviewsList.length === 0 ? (
                  <p className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                    No reviews yet — be the first to review!
                  </p>
                ) : (
                  reviewsList.map((rev) => (
                    <div key={rev.id} className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 text-xs dark:border-slate-800 dark:bg-slate-950/60">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {rev.authorName}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          {rev.rating} ★
                        </span>
                      </div>
                      <p className="mt-1 text-slate-700 dark:text-slate-300">{rev.comment}</p>
                      {rev.aiReply && (
                        <p className="mt-2 flex items-start gap-1.5 rounded bg-blue-50/80 px-2.5 py-1.5 text-[11px] text-slate-700 dark:bg-blue-950/30 dark:text-blue-200">
                          <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-[#2874f0]" />
                          <span>
                            <strong>KartoOps Store Reply:</strong> {rev.aiReply}
                          </span>
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
