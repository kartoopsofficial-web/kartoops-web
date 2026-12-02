import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Gift,
  Sparkles,
  Tag,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AppConfig, Product } from '../types';
import { formatCurrencyINR } from '../utils/commerce';
import { sanitizeCustomBannerHtml } from '../utils/validation';
import { CategoryDuotoneIcon } from './CategoryStrip';

interface HeroDealsAndPromosProps {
  appConfig: AppConfig;
  products: Product[];
  onInspectProduct: (product: Product) => void;
  onOpenGiftCards: () => void;
  onApplyQuickCoupon?: (code: string) => void;
}

const HERO_SLIDES = [
  {
    id: 'slide-festival',
    badge: 'GREAT INDIAN DEAL FEST · LIVE NOW',
    title: 'KartoOps — Studio Hardware Store & Up to 60% OFF Tech Deals',
    sub: 'Flipkart Express Delivery + Amazon Protected Checkout. Apply code WELCOME100 for instant ₹100 OFF.',
    cta: 'Shop Top Deals',
    gradient: 'from-[#2874f0] via-blue-700 to-indigo-900',
    target: 'catalog' as const,
  },
  {
    id: 'slide-gaming',
    badge: 'INSTANT DIGITAL DELIVERY · 2% OFF',
    title: 'KartoOps Digital Store — Steam, BGMI UC, Roblox & Google Play',
    sub: 'Instant code delivery via WhatsApp & Email with Price Match Guarantee. Use Oops Coins for extra savings!',
    cta: 'Explore Gift Cards',
    gradient: 'from-slate-900 via-indigo-950 to-amber-700',
    target: 'gift-cards' as const,
  },
  {
    id: 'slide-super-saver',
    badge: 'PREPAID UPI BONUS · ₹50 EXTRA OFF',
    title: 'KartoOps Express — Switch COD to UPI & Priority Same-Day Dispatch',
    sub: 'Plus earn +10 Oops Coins on every confirmed order and scratch & win rewards post-checkout.',
    cta: 'Browse All Sections',
    gradient: 'from-emerald-700 via-teal-700 to-slate-900',
    target: 'catalog' as const,
  },
];

const SPIN_REWARDS = [
  { label: '₹50 OFF', code: 'SHARE50', color: '#2874f0' },
  { label: 'Free Delivery', code: 'FREEDEL', color: '#059669' },
  { label: '10% OFF', code: 'SAVE10', color: '#d97706' },
  { label: 'Buy 1 Get 1 Offer', code: 'FLAT15', color: '#7c3aed' },
];

export function HeroDealsAndPromos({
  appConfig,
  products,
  onInspectProduct,
  onOpenGiftCards,
}: HeroDealsAndPromosProps) {
  const [slideIdx, setSlideIdx] = useState(0);
  const [welcomeDismissed, setWelcomeDismissed] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [spinOpen, setSpinOpen] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [spinDeg, setSpinDeg] = useState(0);
  const [wonReward, setWonReward] = useState<(typeof SPIN_REWARDS)[number] | null>(null);
  const [countdownSec, setCountdownSec] = useState(2 * 3600 + 44 * 60 + 18);

  useEffect(() => {
    const slideTimer = setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 5500);
    return () => clearInterval(slideTimer);
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setCountdownSec((prev) => (prev > 60 ? prev - 1 : 2 * 3600 + 44 * 60));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const hrs = String(Math.floor(countdownSec / 3600)).padStart(2, '0');
  const mins = String(Math.floor((countdownSec % 3600) / 60)).padStart(2, '0');
  const secs = String(countdownSec % 60).padStart(2, '0');

  const safeCustomBanner = appConfig.customBannerHtml
    ? sanitizeCustomBannerHtml(appConfig.customBannerHtml)
    : '';

  const lightningDeals = products.filter((p) => p.published && p.stock > 0).slice(0, 6);

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      // ignore clipboard restrictions
    }
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2200);
  };

  const handleSpinWheel = () => {
    if (spinning) return;
    setSpinning(true);
    setWonReward(null);
    const chosenIdx = Math.floor(Math.random() * SPIN_REWARDS.length);
    const extraTurns = 360 * 5;
    const segmentOffset = chosenIdx * 90 + 45;
    setSpinDeg((prev) => prev + extraTurns + segmentOffset);
    setTimeout(() => {
      setSpinning(false);
      setWonReward(SPIN_REWARDS[chosenIdx]);
    }, 2200);
  };

  const currentSlide = HERO_SLIDES[slideIdx];

  return (
    <div className="space-y-4">
      {/* Admin Custom HTML/CSS Promotional Banner Slot */}
      {safeCustomBanner && (
        <div
          className="overflow-hidden rounded-2xl shadow-sm"
          dangerouslySetInnerHTML={{ __html: safeCustomBanner }}
        />
      )}

      {/* Super Saver Welcome Deal Banner (WELCOME100) + Spin & Win Trigger */}
      {!welcomeDismissed && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-gradient-to-r from-amber-50 via-yellow-50 to-orange-50 px-4 py-2.5 text-slate-900 dark:border-amber-700/60 dark:from-amber-950/50 dark:via-slate-900 dark:to-amber-950/30 dark:text-amber-100">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 rounded-md bg-amber-400 px-2 py-0.5 font-extrabold text-slate-950">
              <Gift className="h-3.5 w-3.5" aria-hidden="true" />
              WELCOME DEAL
            </span>
            <span className="font-semibold">
              Flat ₹100 OFF on first order with code <code className="rounded bg-white px-1.5 py-0.5 font-mono font-bold text-[#2874f0] dark:bg-slate-800 dark:text-amber-300">WELCOME100</code>
            </span>
            <button
              type="button"
              onClick={() => void handleCopyCode('WELCOME100')}
              className="inline-flex items-center gap-1 rounded-md border border-amber-400 bg-white px-2 py-0.5 text-[11px] font-bold text-slate-900 hover:bg-amber-100"
            >
              {copiedCode === 'WELCOME100' ? (
                <>
                  <Check className="h-3 w-3 text-emerald-600" /> Copied!
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" /> Copy Code
                </>
              )}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSpinOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#2874f0] px-3 py-1 text-[11px] font-bold text-white shadow-xs hover:bg-blue-700"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              Spin &amp; Win Extra OFF
            </button>
            <button
              type="button"
              aria-label="Close welcome deal banner"
              onClick={() => setWelcomeDismissed(true)}
              className="rounded p-1 text-slate-500 hover:bg-amber-200/50"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Amazon / Flipkart Style Hero Carousel */}
      {appConfig.showPromoBanner !== false && (
        <div
          className={`relative overflow-hidden rounded-2xl bg-gradient-to-r ${currentSlide.gradient} p-6 text-white shadow-md transition-all duration-500 sm:px-9 sm:py-8`}
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-white/15 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-300 backdrop-blur-xs">
                <Zap className="h-3.5 w-3.5" />
                {currentSlide.badge}
              </span>
              <h1
                id="store-heading"
                className="mt-2.5 text-2xl font-extrabold tracking-tight text-white sm:text-3xl text-balance"
              >
                {(() => {
                  const brandName = appConfig.brandName?.trim() || 'KartoOps';
                  const raw = slideIdx === 0 ? appConfig.heroHeadline : currentSlide.title;
                  return raw.toLowerCase().includes(brandName.toLowerCase())
                    ? raw
                    : `${brandName} — ${raw}`;
                })()}
              </h1>
              <p className="mt-2 text-xs sm:text-sm leading-relaxed text-blue-100">
                {slideIdx === 0 ? appConfig.heroSubcopy : currentSlide.sub}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (currentSlide.target === 'gift-cards') {
                      onOpenGiftCards();
                    } else {
                      document.getElementById('catalog-grid')?.scrollIntoView({ behavior: 'smooth' });
                    }
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#ff9f00] px-4 text-xs font-extrabold text-slate-950 shadow-sm hover:bg-[#f39300]"
                >
                  {currentSlide.cta}
                </button>
                <button
                  type="button"
                  onClick={() => setSpinOpen(true)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-white/15 px-4 text-xs font-bold text-white ring-1 ring-white/30 hover:bg-white/25"
                >
                  🎡 Spin &amp; Win Wheel
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 self-end lg:self-center">
              <button
                type="button"
                aria-label="Previous promotional slide"
                onClick={() =>
                  setSlideIdx((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)
                }
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/30"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <div className="flex gap-1.5">
                {HERO_SLIDES.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-label={`Slide ${idx + 1}`}
                    onClick={() => setSlideIdx(idx)}
                    className={`h-2 rounded-full transition-all ${
                      slideIdx === idx ? 'w-6 bg-amber-300' : 'w-2 bg-white/40'
                    }`}
                  />
                ))}
              </div>
              <button
                type="button"
                aria-label="Next promotional slide"
                onClick={() => setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/30"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Today's Lightning Deals Carousel (Only shown when real products exist) */}
      {lightningDeals.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
            <div className="flex items-center gap-2.5">
              <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900 sm:text-base dark:text-white">
                <Zap className="h-4 w-4 fill-amber-500 text-amber-500" />
                Today&apos;s Lightning Deals
              </h2>
              <span className="rounded bg-red-600 px-2 py-0.5 text-[10px] font-extrabold uppercase text-white">
                Up to 60% OFF
              </span>
            </div>
            <div className="flex items-center gap-1.5 font-mono text-xs font-bold text-rose-600 dark:text-rose-400">
              <Clock className="h-3.5 w-3.5" />
              <span>Ends in {hrs}:{mins}:{secs}</span>
            </div>
          </div>

          <div className="flex gap-3 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {lightningDeals.map((deal) => {
              const discountPct =
                deal.originalPrice && deal.originalPrice > deal.price
                  ? Math.round(((deal.originalPrice - deal.price) / deal.originalPrice) * 100)
                  : 20;
              return (
                <button
                  key={deal.id}
                  type="button"
                  onClick={() => onInspectProduct(deal)}
                  className="group flex w-44 shrink-0 flex-col rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-left transition-all hover:border-[#2874f0] hover:bg-white dark:border-slate-800 dark:bg-slate-950 dark:hover:border-blue-500"
                >
                  <div className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-lg bg-white dark:bg-slate-900">
                    {deal.imageUrl ? (
                      <img
                        src={deal.imageUrl}
                        alt={deal.name}
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                      />
                    ) : (
                      <CategoryDuotoneIcon category={deal.category} className="h-10 w-10" />
                    )}
                    <span className="absolute left-1.5 top-1.5 rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                      {discountPct}% OFF
                    </span>
                  </div>
                  <p className="mt-2 line-clamp-1 text-xs font-bold text-slate-900 dark:text-white">
                    {deal.name}
                  </p>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="font-mono text-xs font-extrabold text-slate-900 dark:text-white">
                      {formatCurrencyINR(deal.price)}
                    </span>
                    {deal.originalPrice && (
                      <span className="font-mono text-[10px] text-slate-400 line-through">
                        {formatCurrencyINR(deal.originalPrice)}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Spin & Win Interactive Modal */}
      {spinOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="spin-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-2xl dark:border-slate-800 dark:bg-slate-900 animate-modal-slide-up">
            <div className="flex items-center justify-between">
              <h2 id="spin-modal-title" className="text-lg font-extrabold text-slate-900 dark:text-white">
                🎡 KartoOps Spin &amp; Win Wheel
              </h2>
              <button
                type="button"
                onClick={() => setSpinOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Spin the wheel once to unlock an instant checkout discount coupon!
            </p>

            {/* Wheel Visual */}
            <div className="relative mx-auto my-6 flex h-52 w-52 items-center justify-center">
              <div className="absolute -top-3 z-10 h-0 w-0 border-x-[10px] border-t-[16px] border-x-transparent border-t-rose-600" />
              <div
                className="relative h-48 w-48 rounded-full border-4 border-amber-400 shadow-lg transition-transform duration-[2200ms] ease-out"
                style={{
                  transform: `rotate(${spinDeg}deg)`,
                  background:
                    'conic-gradient(#2874f0 0deg 90deg, #059669 90deg 180deg, #d97706 180deg 270deg, #7c3aed 270deg 360deg)',
                }}
              >
                <span className="absolute left-6 top-9 -rotate-45 text-[11px] font-extrabold text-white">
                  ₹50 OFF
                </span>
                <span className="absolute right-4 top-9 rotate-45 text-[10px] font-extrabold text-white">
                  Free Del
                </span>
                <span className="absolute bottom-9 right-6 -rotate-45 text-[11px] font-extrabold text-white">
                  10% OFF
                </span>
                <span className="absolute bottom-9 left-5 rotate-45 text-[10px] font-extrabold text-white">
                  BOGO 15%
                </span>
              </div>
              <div className="absolute h-10 w-10 rounded-full border-2 border-amber-300 bg-white shadow-md flex items-center justify-center text-xs font-extrabold text-slate-900">
                WIN
              </div>
            </div>

            {wonReward ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/30">
                <p className="text-sm font-extrabold text-emerald-800 dark:text-emerald-300">
                  🎉 Mubarak ho! You won {wonReward.label}!
                </p>
                <div className="mt-2 flex items-center justify-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 font-mono text-sm font-extrabold text-[#2874f0] shadow-xs">
                    <Tag className="h-3.5 w-3.5" />
                    {wonReward.code}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyCode(wonReward.code)}
                    className="rounded-lg bg-[#2874f0] px-3 py-1.5 text-xs font-bold text-white"
                  >
                    {copiedCode === wonReward.code ? 'Copied!' : 'Copy Code'}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={spinning}
                onClick={handleSpinWheel}
                className="min-h-[44px] w-full rounded-xl bg-[#ff9f00] text-sm font-extrabold text-slate-950 shadow-sm hover:bg-[#f39300] disabled:opacity-60"
              >
                {spinning ? 'Spinning Wheel...' : 'Spin Now & Win!'}
              </button>
            )}
          </div>
        </div>
      )}

    </div>
  );
}
