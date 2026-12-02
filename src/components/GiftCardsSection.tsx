import {
  CheckCircle2,
  Coins,
  Gamepad2,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  Tag,
  X,
  Zap,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { STORE_UPI_ID, STORE_WHATSAPP_NUMBER } from '../data/seed';
import type { GiftCardBrand, GiftCardPack } from '../types';
import { buildWhatsAppGiftCardMessage, formatCoins, formatCurrencyINR } from '../utils/commerce';
import { isValidBgmiPlayerId, isValidIndianMobile } from '../utils/validation';

interface GiftCardsSectionProps {
  giftCards: GiftCardPack[];
  oopsCoins: number;
  storeUpiId?: string;
  userDisplayName: string | null;
  onGiftCardPurchased: (payload: {
    pack: GiftCardPack;
    finalAmount: number;
    oopsCoinsUsed: number;
    deliveryTarget: string;
    bgmiPlayerId?: string;
    bgmiCharName?: string;
    orderNumber: string;
  }) => void;
}

const BRAND_TABS: { id: GiftCardBrand; subtitle: string; badge: string }[] = [
  { id: 'Steam Wallet', subtitle: 'PC & Steam Store INR Codes', badge: '2% OFF' },
  { id: 'Google Play', subtitle: 'Android Apps, Games & Subscriptions', badge: '2% OFF' },
  { id: 'Roblox Robux', subtitle: 'Instant Digital Pin Codes', badge: 'Instant Pin' },
  { id: 'BGMI UC', subtitle: 'Direct Player ID UC Top-Up', badge: 'No Physical Shipping' },
];

export function GiftCardsSection({
  giftCards,
  oopsCoins,
  storeUpiId,
  userDisplayName,
  onGiftCardPurchased,
}: GiftCardsSectionProps) {
  const [activeBrand, setActiveBrand] = useState<GiftCardBrand>('Steam Wallet');
  const [selectedPack, setSelectedPack] = useState<GiftCardPack | null>(null);
  const [deliveryTarget, setDeliveryTarget] = useState('');
  const [bgmiPlayerId, setBgmiPlayerId] = useState('');
  const [bgmiCharName, setBgmiCharName] = useState('');
  const [useCoins, setUseCoins] = useState(false);
  const [error, setError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<{
    orderNumber: string;
    whatsappUrl: string;
    finalAmount: number;
  } | null>(null);

  const visiblePacks = useMemo(
    () => giftCards.filter((gc) => gc.brand === activeBrand),
    [giftCards, activeBrand],
  );

  const openCheckout = (pack: GiftCardPack) => {
    setSelectedPack(pack);
    setError('');
    setConfirmedOrder(null);
    setUseCoins(false);
  };

  const maxCoinsForPack = selectedPack ? Math.floor(selectedPack.price * 0.2) : 0;
  const coinsUsed =
    selectedPack && useCoins ? Math.min(oopsCoins, maxCoinsForPack) : 0;
  const finalPayable = selectedPack ? Math.max(1, selectedPack.price - coinsUsed) : 0;

  const handleConfirmDigitalOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPack) return;
    setError('');

    const trimmedTarget = deliveryTarget.trim();
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedTarget);
    const isPhone = isValidIndianMobile(trimmedTarget);
    if (!isEmail && !isPhone) {
      setError('Enter a valid 10-digit WhatsApp mobile number or Email for instant code delivery.');
      return;
    }

    if (selectedPack.brand === 'BGMI UC') {
      if (!isValidBgmiPlayerId(bgmiPlayerId)) {
        setError('Enter valid numeric BGMI Player ID (8-14 digits).');
        return;
      }
      if (bgmiCharName.trim().length < 2) {
        setError('Enter your in-game BGMI Character Name.');
        return;
      }
    }

    const orderNumber = `GC-${Math.floor(10000 + Math.random() * 89999)}`;
    const activeUpi = storeUpiId || STORE_UPI_ID;

    onGiftCardPurchased({
      pack: selectedPack,
      finalAmount: finalPayable,
      oopsCoinsUsed: coinsUsed,
      deliveryTarget: trimmedTarget,
      bgmiPlayerId: selectedPack.brand === 'BGMI UC' ? bgmiPlayerId.trim() : undefined,
      bgmiCharName: selectedPack.brand === 'BGMI UC' ? bgmiCharName.trim() : undefined,
      orderNumber,
    });

    const msg = buildWhatsAppGiftCardMessage({
      orderNumber,
      brand: selectedPack.brand,
      title: selectedPack.title,
      amount: finalPayable,
      deliveryTarget: trimmedTarget,
      bgmiPlayerId: selectedPack.brand === 'BGMI UC' ? bgmiPlayerId.trim() : undefined,
      bgmiCharName: selectedPack.brand === 'BGMI UC' ? bgmiCharName.trim() : undefined,
      upiId: activeUpi,
    });

    setConfirmedOrder({
      orderNumber,
      finalAmount: finalPayable,
      whatsappUrl: `https://wa.me/${STORE_WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`,
    });
  };

  return (
    <section aria-labelledby="giftcards-heading" className="space-y-6">
      {/* Banner Header */}
      <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950 to-[#2874f0] p-6 text-white shadow-md sm:p-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-400 px-2.5 py-0.5 text-[11px] font-extrabold uppercase text-slate-950">
              <Zap className="h-3.5 w-3.5" />
              Instant Digital Delivery · 0 Shipping Fee
            </span>
            <h1 id="giftcards-heading" className="mt-2.5 text-2xl font-extrabold sm:text-3xl">
              🎮 Gaming &amp; Digital Gift Cards Store
            </h1>
            <p className="mt-1.5 max-w-2xl text-xs sm:text-sm text-blue-100">
              Official Steam Wallet, Google Play, Roblox Robux &amp; BGMI UC top-ups with 2% OFF,
              Price Match Guarantee, and Oops Coins rewards.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 font-bold backdrop-blur-xs">
              <ShieldCheck className="h-4 w-4 text-emerald-300" />
              Price Match Guarantee
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 font-bold backdrop-blur-xs">
              <Coins className="h-4 w-4 text-amber-300" />
              {formatCoins(oopsCoins)} Coins Ready
            </span>
          </div>
        </div>
      </div>

      {/* 4 Brand Tabs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" role="tablist" aria-label="Gift card brands">
        {BRAND_TABS.map((b) => {
          const active = activeBrand === b.id;
          return (
            <button
              key={b.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveBrand(b.id)}
              className={`flex flex-col items-start rounded-xl border p-4 text-left transition-all ${
                active
                  ? 'border-[#2874f0] bg-blue-50/70 ring-2 ring-[#2874f0]/20 dark:bg-blue-950/40'
                  : 'border-slate-200 bg-white hover:border-[#2874f0] dark:border-slate-800 dark:bg-slate-900'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900 dark:text-white">
                  <Gamepad2 className={`h-4 w-4 ${active ? 'text-[#2874f0]' : 'text-slate-500'}`} />
                  {b.id}
                </span>
                <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-800">
                  {b.badge}
                </span>
              </div>
              <span className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {b.subtitle}
              </span>
            </button>
          );
        })}
      </div>

      {/* Cards Grid (4-Col Desktop) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {visiblePacks.map((pack) => {
          const hasSavings = pack.originalPrice && pack.originalPrice > pack.price;
          return (
            <article
              key={pack.id}
              className="flex flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition-all hover:-translate-y-0.5 hover:border-[#2874f0] hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 rounded bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300">
                  <Tag className="h-3 w-3" />
                  {pack.tag || '2% OFF'}
                </span>
                <span
                  className={`text-[11px] font-bold ${
                    pack.inStock ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  {pack.inStock ? 'Instant Stock' : 'Out of Stock'}
                </span>
              </div>

              <h3 className="mt-3 text-base font-extrabold text-slate-900 dark:text-white">
                {pack.title}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {pack.brand} · {pack.denominationLabel}
              </p>

              {pack.bonusLabel && (
                <p className="mt-2 inline-flex w-fit items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-900">
                  <Sparkles className="h-3 w-3" />
                  {pack.bonusLabel}
                </p>
              )}

              <div className="mt-auto pt-4">
                <div className="flex items-baseline gap-2">
                  <span className="font-mono text-xl font-extrabold text-slate-900 dark:text-white">
                    {formatCurrencyINR(pack.price)}
                  </span>
                  {hasSavings && (
                    <span className="font-mono text-xs text-slate-400 line-through">
                      {formatCurrencyINR(pack.originalPrice!)}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  disabled={!pack.inStock}
                  onClick={() => openCheckout(pack)}
                  className="mt-3 min-h-[40px] w-full rounded-lg bg-[#ff9f00] text-xs font-extrabold text-slate-950 shadow-xs hover:bg-[#f39300] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                >
                  {pack.inStock ? 'Buy Instant Code' : 'Currently Out of Stock'}
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Smart Digital Checkout Modal */}
      {selectedPack && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gc-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900 animate-modal-slide-up">
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
              <div>
                <p className="text-[11px] font-extrabold uppercase text-[#2874f0]">
                  ⚡ Instant Code Delivery on WhatsApp/Email
                </p>
                <h2 id="gc-modal-title" className="mt-0.5 text-lg font-extrabold text-slate-900 dark:text-white">
                  {selectedPack.title}
                </h2>
                <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  No Physical Shipping · Verified Official Digital Top-Up
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPack(null)}
                aria-label="Close digital checkout"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {confirmedOrder ? (
              <div className="mt-5 space-y-4 text-center">
                <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
                <div>
                  <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                    Order Confirmed! Thank You.
                  </h3>
                  <p className="text-xs font-bold text-[#2874f0]">
                    Be with us, Deal with us · {confirmedOrder.orderNumber}
                  </p>
                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                    Pay <strong className="font-mono">{formatCurrencyINR(confirmedOrder.finalAmount)}</strong> to UPI{' '}
                    <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-bold text-slate-900">
                      {storeUpiId || STORE_UPI_ID}
                    </code>{' '}
                    and send your screenshot on WhatsApp to get your instant code! Email confirmation triggered.
                  </p>
                </div>

                <a
                  href={confirmedOrder.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-xs font-extrabold text-white hover:bg-emerald-700"
                >
                  <MessageCircle className="h-4 w-4" />
                  Confirm &amp; Send Screenshot on WhatsApp
                </a>
                <button
                  type="button"
                  onClick={() => setSelectedPack(null)}
                  className="text-xs font-semibold text-slate-500 hover:underline"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleConfirmDigitalOrder} className="mt-4 space-y-3.5">
                {error && (
                  <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                    {error}
                  </p>
                )}

                <div>
                  <label htmlFor="gc-target" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    WhatsApp Number or Email (For Instant Delivery)
                  </label>
                  <input
                    id="gc-target"
                    type="text"
                    value={deliveryTarget}
                    onChange={(e) => setDeliveryTarget(e.target.value)}
                    placeholder="10-digit WhatsApp mobile or you@gmail.com"
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    required
                  />
                </div>

                {selectedPack.brand === 'BGMI UC' && (
                  <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-amber-200 bg-amber-50/60 p-3 dark:border-amber-900/50 dark:bg-amber-950/20">
                    <div>
                      <label htmlFor="bgmi-id" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                        BGMI Player ID
                      </label>
                      <input
                        id="bgmi-id"
                        type="text"
                        value={bgmiPlayerId}
                        onChange={(e) => setBgmiPlayerId(e.target.value.replace(/\D/g, ''))}
                        placeholder="5123456789"
                        className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor="bgmi-name" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                        Character Name
                      </label>
                      <input
                        id="bgmi-name"
                        type="text"
                        value={bgmiCharName}
                        onChange={(e) => setBgmiCharName(e.target.value)}
                        placeholder={userDisplayName || 'OP_Jonathan'}
                        className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                        required
                      />
                    </div>
                  </div>
                )}

                {oopsCoins > 0 && maxCoinsForPack > 0 && (
                  <label className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2.5 text-xs dark:border-amber-900/50 dark:bg-amber-950/30">
                    <span className="flex items-center gap-2 font-semibold text-slate-800 dark:text-amber-200">
                      <Coins className="h-4 w-4 text-amber-500" />
                      Use {formatCoins(Math.min(oopsCoins, maxCoinsForPack))} Oops Coins (-₹
                      {formatCoins(Math.min(oopsCoins, maxCoinsForPack))})
                    </span>
                    <input
                      type="checkbox"
                      checked={useCoins}
                      onChange={(e) => setUseCoins(e.target.checked)}
                      className="h-4 w-4 accent-[#2874f0]"
                    />
                  </label>
                )}

                <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs dark:bg-slate-950">
                  <span className="font-semibold text-slate-600 dark:text-slate-400">
                    Payable via UPI ({storeUpiId || STORE_UPI_ID})
                  </span>
                  <span className="font-mono text-base font-extrabold text-[#2874f0]">
                    {formatCurrencyINR(finalPayable)}
                  </span>
                </div>

                <button
                  type="submit"
                  className="min-h-[44px] w-full rounded-xl bg-[#ff9f00] text-xs font-extrabold text-slate-950 shadow-sm hover:bg-[#f39300]"
                >
                  Order Now · {formatCurrencyINR(finalPayable)}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
