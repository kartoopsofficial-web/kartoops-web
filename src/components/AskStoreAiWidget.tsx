import { Bot, Eye, Gamepad2, Send, ShoppingCart, Sparkles, Tag, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { GiftCardPack, Product, PromoCoupon } from '../types';
import { formatCurrencyINR } from '../utils/commerce';

interface AskStoreAiWidgetProps {
  products: Product[];
  giftCards: GiftCardPack[];
  coupons: PromoCoupon[];
  oopsCoins: number;
  storeUpiId?: string;
  onQuickViewProduct: (product: Product) => void;
  onAddToCart: (product: Product) => void;
  onOpenGiftCards: () => void;
}

interface ChatBubble {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  matchedProductIds?: string[];
  matchedGiftCardBrands?: string[];
  suggestedCoupon?: string;
}

const QUICK_CHIPS = [
  'Suggest shoes or headphones in stock',
  'Compare Steam & BGMI Gift Card prices',
  'My Oops Coins & active coupons?',
  'Bhaiya thoda discount mil sakta hai?',
];

export function AskStoreAiWidget({
  products,
  giftCards,
  coupons,
  oopsCoins,
  storeUpiId,
  onQuickViewProduct,
  onAddToCart,
  onOpenGiftCards,
}: AskStoreAiWidgetProps) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const [messages, setMessages] = useState<ChatBubble[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Namaste / Assalamu Alaikum / Sat Sri Akal / Hello! Welcome to KartoOps 🙏✨ Main aapka Real-Time Shopping AI hoon. Koi product, size, live stock, Gaming Gift Cards (Steam, BGMI UC, Roblox, Google Play) check karna ho, ya SAVE10 discount bargain karna ho — puchiye!',
    },
  ]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || busy) return;

    const userMsg: ChatBubble = { id: `u-${Date.now()}`, role: 'user', text: trimmed };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setBusy(true);

    try {
      const resp = await fetch('/api/ai/store-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          upiId: storeUpiId,
          oopsCoins,
          coupons: coupons.filter((c) => c.active),
          giftCards: giftCards.map((g) => ({
            id: g.id,
            brand: g.brand,
            title: g.title,
            denominationLabel: g.denominationLabel,
            price: g.price,
            originalPrice: g.originalPrice,
            inStock: g.inStock,
          })),
          catalog: products
            .filter((p) => p.published)
            .map((p) => ({
              id: p.id,
              name: p.name,
              brand: p.brand,
              category: p.category,
              price: p.price,
              originalPrice: p.originalPrice,
              stock: p.stock,
              sizes: p.sizes,
              badge: p.highlightBadge,
            })),
        }),
      });
      const data = (await resp.json()) as {
        reply?: string;
        matchedProductIds?: string[];
        matchedGiftCardBrands?: string[];
        suggestedCoupon?: string;
      };
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text:
            data.reply ||
            'Namaste / Assalamu Alaikum / Hello! Use WELCOME100 for ₹100 OFF, aur kisi bhi item ka naam likhein live stock aur Quick View cards dekhne ke liye!',
          matchedProductIds: data.matchedProductIds,
          matchedGiftCardBrands: data.matchedGiftCardBrands,
          suggestedCoupon: data.suggestedCoupon,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: 'Network slow hai — aap WELCOME100 coupon checkout me try kar sakte hain ya 8340144403 par WhatsApp karein!',
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed bottom-16 right-4 z-40 md:bottom-5">
      {open ? (
        <div
          className="flex h-[480px] w-[340px] sm:w-[390px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 animate-modal-slide-up"
          role="dialog"
          aria-label="Ask Store AI Assistant"
        >
          <div className="flex items-center justify-between bg-[#2874f0] px-4 py-3 text-white">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-300" />
              <div>
                <p className="text-xs font-extrabold leading-tight">
                  KartoOps Live Store AI &amp; Shopkeeper
                </p>
                <p className="text-[10px] text-blue-100">
                  Live Catalog ({products.length}) · Gift Cards · {oopsCoins} Coins
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close Ask Store AI"
              className="rounded-lg p-1 text-white/90 hover:bg-white/15"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-3.5 text-xs">
            {messages.map((m) => {
              const matchedProducts = (m.matchedProductIds || [])
                .map((pid) => products.find((p) => p.id === pid))
                .filter((p): p is Product => Boolean(p));

              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'} gap-2`}
                >
                  <div
                    className={`max-w-[90%] whitespace-pre-line rounded-xl px-3 py-2 leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-[#2874f0] text-white'
                        : 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-100'
                    }`}
                  >
                    {m.text}
                  </div>

                  {m.suggestedCoupon && (
                    <div className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-emerald-400 bg-emerald-50 px-2.5 py-1 text-[11px] font-extrabold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                      <Tag className="h-3 w-3" />
                      Code Unlocked: {m.suggestedCoupon}
                    </div>
                  )}

                  {matchedProducts.length > 0 && (
                    <div className="w-full space-y-2">
                      {matchedProducts.map((prod) => (
                        <div
                          key={prod.id}
                          className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-2 shadow-xs dark:border-slate-700 dark:bg-slate-950"
                        >
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-800">
                            {prod.imageUrl ? (
                              <img
                                src={prod.imageUrl}
                                alt={prod.name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <span className="text-[10px] font-extrabold text-slate-500">
                                {prod.brand.slice(0, 3).toUpperCase()}
                              </span>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[11px] font-extrabold text-slate-900 dark:text-white">
                              {prod.name}
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                              <span className="font-extrabold text-[#2874f0]">
                                {formatCurrencyINR(prod.price)}
                              </span>
                              <span
                                className={`font-bold ${
                                  prod.stock > 0 ? 'text-emerald-600' : 'text-rose-600'
                                }`}
                              >
                                {prod.stock > 0 ? `${prod.stock} in stock` : 'Out of Stock'}
                              </span>
                              {prod.sizes && prod.sizes.length > 0 && (
                                <span className="text-slate-500">({prod.sizes.join('/')})</span>
                              )}
                            </div>
                          </div>
                          <div className="flex shrink-0 flex-col gap-1">
                            <button
                              type="button"
                              onClick={() => onQuickViewProduct(prod)}
                              className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[10px] font-bold text-slate-800 hover:border-[#2874f0] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                            >
                              <Eye className="h-3 w-3" />
                              Quick View
                            </button>
                            <button
                              type="button"
                              disabled={prod.stock <= 0}
                              onClick={() => onAddToCart(prod)}
                              className="inline-flex items-center justify-center gap-1 rounded-md bg-[#ff9f00] px-2 py-1 text-[10px] font-extrabold text-slate-950 hover:bg-[#f39300] disabled:opacity-50"
                            >
                              <ShoppingCart className="h-3 w-3" />
                              Add to Cart
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {m.matchedGiftCardBrands && m.matchedGiftCardBrands.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenGiftCards();
                        setOpen(false);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-[11px] font-extrabold text-[#2874f0] hover:bg-blue-100 dark:border-blue-900 dark:bg-blue-950/50"
                    >
                      <Gamepad2 className="h-3.5 w-3.5" />
                      Open Gaming Gift Cards ({m.matchedGiftCardBrands.join(', ')}) →
                    </button>
                  )}
                </div>
              );
            })}
            {busy && (
              <p className="text-[11px] italic text-slate-400">Checking live store &amp; prices...</p>
            )}
            <div ref={scrollEndRef} />
          </div>

          <div className="flex gap-1.5 overflow-x-auto border-t border-slate-100 px-3 py-2 [scrollbar-width:none] dark:border-slate-800">
            {QUICK_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => void sendMessage(chip)}
                className="shrink-0 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-700 hover:border-[#2874f0] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
              >
                {chip}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="flex gap-2 border-t border-slate-200 p-2.5 dark:border-slate-800"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Search products, Gift Cards, or bargain..."
              className="h-9 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            <button
              type="submit"
              disabled={busy}
              aria-label="Send message to Store AI"
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#ff9f00] text-slate-950 hover:bg-[#f39300] disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex h-11 items-center gap-2 rounded-full bg-[#2874f0] px-4 text-xs font-extrabold text-white shadow-xl ring-2 ring-white transition-transform hover:scale-105 dark:ring-slate-900"
        >
          <Bot className="h-4 w-4 text-amber-300" />
          <span>Ask Store AI</span>
        </button>
      )}
    </div>
  );
}
