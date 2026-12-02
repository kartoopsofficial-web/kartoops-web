import {
  Check,
  CheckCircle2,
  Coins,
  Copy,
  Gift,
  HelpCircle,
  Lock,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { STORE_UPI_ID, STORE_WHATSAPP_NUMBER } from '../data/seed';
import type {
  AddressEntry,
  CartItem,
  OrderPiiPayload,
  PaymentMethod,
  Product,
  PromoCoupon,
} from '../types';
import {
  buildWhatsAppOrderMessage,
  calculateCheckoutTotals,
  formatCoins,
  formatCurrencyINR,
} from '../utils/commerce';
import { encryptPayload, maskSensitiveValue } from '../utils/crypto';
import {
  extractTenDigitIndianMobile,
  isValidIndianPincode,
  isValidUpiId,
  normalizePhone,
  validateFakeOrderGuard,
} from '../utils/validation';

interface CartCheckoutDrawerProps {
  open: boolean;
  onClose: () => void;
  cart: CartItem[];
  allProducts: Product[];
  freeShippingThreshold: number;
  encryptionKey: string;
  coupons: PromoCoupon[];
  oopsCoins: number;
  userEmail?: string | null;
  userDisplayName?: string | null;
  verifiedPhone?: string | null;
  addresses: AddressEntry[];
  selectedAddressId?: string;
  razorpayKeyId?: string;
  storeUpiId?: string;
  onAddAddress: (addr: Omit<AddressEntry, 'id'>) => void;
  onQuickAddProduct: (product: Product) => void;
  onUpdateQty: (productId: string, delta: number) => void;
  onRemoveItem: (productId: string) => void;
  onRewardCouponOrCoins: (payload: { bonusCoins?: number; unlockCode?: string }) => void;
  onOrderCompleted: (payload: {
    items: CartItem[];
    totalAmount: number;
    paymentMethod: PaymentMethod;
    paymentStatus: 'Paid' | 'COD Due';
    referenceId: string;
    encryptedPii: string;
    encryptedReceiptMeta: string;
    plainSummary: string;
    utrNumber?: string;
    couponApplied?: string;
    oopsCoinsUsed?: number;
    customerEmail?: string;
    customerName?: string;
    deliveryAddressSummary?: string;
  }) => string;
}

const SIZES = ['S', 'M', 'L', 'XL', 'XXL'] as const;

export function CartCheckoutDrawer({
  open,
  onClose,
  cart,
  allProducts,
  freeShippingThreshold,
  encryptionKey,
  coupons,
  oopsCoins,
  userEmail,
  userDisplayName,
  verifiedPhone,
  addresses,
  selectedAddressId,
  razorpayKeyId,
  storeUpiId,
  onAddAddress,
  onQuickAddProduct,
  onUpdateQty,
  onRemoveItem,
  onRewardCouponOrCoins,
  onOrderCompleted,
}: CartCheckoutDrawerProps) {
  const [step, setStep] = useState<'cart' | 'shipping' | 'review' | 'confirmed'>('cart');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [applyUpiInstantBonus, setApplyUpiInstantBonus] = useState(false);

  const selectedAddr = useMemo(
    () => addresses.find((a) => a.id === selectedAddressId) || addresses[0] || null,
    [addresses, selectedAddressId],
  );

  const verifiedDigits = verifiedPhone ? extractTenDigitIndianMobile(verifiedPhone) : '';
  const initialPhone =
    verifiedDigits ||
    (selectedAddr?.phone ? extractTenDigitIndianMobile(selectedAddr.phone) : '');

  const [fullName, setFullName] = useState(selectedAddr?.fullName || userDisplayName || '');
  const [customerEmail, setCustomerEmail] = useState(userEmail || '');
  const [phone, setPhone] = useState(initialPhone);
  const [address, setAddress] = useState(
    selectedAddr ? `${selectedAddr.street}, ${selectedAddr.city}` : '',
  );
  const [postalCode, setPostalCode] = useState(selectedAddr?.postalCode || '');
  const [selectedSize, setSelectedSize] = useState<string>(
    cart.find((c) => c.selectedSize)?.selectedSize || 'M',
  );
  const [showAddAddressInline, setShowAddAddressInline] = useState(addresses.length === 0);
  const [addressSavedBanner, setAddressSavedBanner] = useState('');

  useEffect(() => {
    if (userEmail) {
      setCustomerEmail(userEmail);
    }
  }, [userEmail]);

  useEffect(() => {
    if (!fullName && userDisplayName) {
      setFullName(userDisplayName);
    }
  }, [userDisplayName, fullName]);

  useEffect(() => {
    if (!verifiedPhone) return;
    const clean = extractTenDigitIndianMobile(verifiedPhone);
    if (clean.length === 10) {
      setPhone(clean);
    }
  }, [verifiedPhone]);

  // Payment instruments
  const [upiId, setUpiId] = useState('');
  const [utrNumber, setUtrNumber] = useState('');
  const [screenshotName, setScreenshotName] = useState('');
  const [cardLast4, setCardLast4] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);

  // Coupons & Oops Coins
  const [couponInput, setCouponInput] = useState('');
  const [appliedCouponCode, setAppliedCouponCode] = useState<string>('');
  const [couponFeedback, setCouponFeedback] = useState('');
  const [useOopsCoins, setUseOopsCoins] = useState(false);

  // AI Cart Tip & Payment Failure Assistant
  const [cartAiTip, setCartAiTip] = useState('');
  const [paymentHelpOpen, setPaymentHelpOpen] = useState(false);
  const [paymentFailureReason, setPaymentFailureReason] = useState('UPI limit exceeded / bank server down');
  const [paymentHelpReply, setPaymentHelpReply] = useState('');
  const [paymentHelpBusy, setPaymentHelpBusy] = useState(false);

  // Confirmed & Scratch Card State
  const [confirmedData, setConfirmedData] = useState<{
    orderNumber: string;
    totalAmount: number;
    whatsappUrl: string;
    confirmationEmail?: string;
  } | null>(null);
  const [scratched, setScratched] = useState(false);
  const [scratchRewardLabel, setScratchRewardLabel] = useState('+25 Bonus Oops Coins');
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const activeMerchantUpi = storeUpiId || STORE_UPI_ID;

  const appliedCoupon = useMemo(
    () =>
      coupons.find(
        (c) => c.active && c.code.toUpperCase() === appliedCouponCode.toUpperCase(),
      ) || null,
    [coupons, appliedCouponCode],
  );

  const totals = calculateCheckoutTotals({
    cart,
    freeShippingThreshold,
    paymentMethod,
    coupon: appliedCoupon,
    useOopsCoins,
    availableOopsCoins: oopsCoins,
    applyUpiInstantBonus,
  });

  const recommendedAddon = useMemo(() => {
    const gap = Math.max(0, 999 - totals.subtotal);
    if (gap <= 0) return null;
    const inCartIds = new Set(cart.map((c) => c.product.id));
    return (
      allProducts.find((p) => p.published && p.stock > 0 && !inCartIds.has(p.id) && p.price >= gap) ||
      allProducts.find((p) => p.published && p.stock > 0 && !inCartIds.has(p.id)) ||
      null
    );
  }, [allProducts, cart, totals.subtotal]);

  useEffect(() => {
    if (!open || cart.length === 0) return;
    fetch('/api/ai/cart-tip', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subtotal: totals.subtotal,
        threshold: 999,
        candidateName: recommendedAddon?.name,
        candidatePrice: recommendedAddon?.price,
      }),
    })
      .then((r) => r.json())
      .then((data: { tip?: string }) => {
        if (data.tip) setCartAiTip(data.tip);
      })
      .catch(() => {});
  }, [open, cart.length, totals.subtotal, recommendedAddon?.name, recommendedAddon?.price]);

  // Draw silver foil overlay on Scratch & Win canvas when confirmed
  useEffect(() => {
    if (step !== 'confirmed' || scratched) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('✨ SCRATCH HERE TO WIN ✨', canvas.width / 2, canvas.height / 2 + 5);
  }, [step, scratched]);

  if (!open) return null;

  const hasApparel = cart.some(
    (c) => c.product.category === 'Fashion' || Boolean(c.product.sizes?.length),
  );

  const handleApplyCoupon = (codeOverride?: string) => {
    const code = (codeOverride ?? couponInput).trim().toUpperCase();
    setCouponFeedback('');
    if (!code) return;
    const found = coupons.find((c) => c.active && c.code.toUpperCase() === code);
    if (!found) {
      setCouponFeedback('Invalid or expired coupon code.');
      return;
    }
    if (totals.subtotal < found.minOrder) {
      setCouponFeedback(`Minimum order of ₹${found.minOrder} required for ${found.code}.`);
      return;
    }
    setAppliedCouponCode(found.code);
    setCouponInput(found.code);
    setCouponFeedback(`Coupon ${found.code} applied!`);
  };

  const handleSelectSavedAddress = (addr: AddressEntry) => {
    setFullName(addr.fullName);
    setPhone(addr.phone);
    setAddress(`${addr.street}, ${addr.city}`);
    setPostalCode(addr.postalCode);
    setError('');
  };

  const handleSaveAddressClick = () => {
    setError('');
    setAddressSavedBanner('');
    const guardErr = validateFakeOrderGuard({
      fullName,
      phone,
      address,
      postalCode,
    });
    if (guardErr) {
      setError(guardErr);
      return;
    }
    const cityGuess = address.split(',').pop()?.trim() || 'India';
    onAddAddress({
      label: 'HOME',
      fullName: fullName.trim(),
      phone: phone.trim(),
      street: address.trim(),
      city: cityGuess,
      postalCode: postalCode.trim(),
    });
    setShowAddAddressInline(false);
    setAddressSavedBanner('Delivery address saved to your profile!');
  };

  const handleValidateShippingAndReview = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (hasApparel && !selectedSize) {
      setError('Please select your Size (S, M, L, XL, XXL).');
      return;
    }

    const guardErr = validateFakeOrderGuard({
      fullName,
      phone,
      address,
      postalCode,
    });
    if (guardErr) {
      setError(guardErr);
      return;
    }

    if (paymentMethod === 'UPI' && upiId.trim() && !isValidUpiId(upiId)) {
      setError('Enter a valid UPI ID (e.g. name@okaxis) or leave blank to scan store QR/UPI.');
      return;
    }
    if (paymentMethod === 'CARD' && !/^\d{4}$/.test(cardLast4.trim())) {
      setError('Enter the last 4 digits of your card.');
      return;
    }

    if ((showAddAddressInline || addresses.length === 0) && isValidIndianPincode(postalCode)) {
      const cityGuess = address.split(',').pop()?.trim() || 'India';
      onAddAddress({
        label: 'HOME',
        fullName: fullName.trim(),
        phone: phone.trim(),
        street: address.trim(),
        city: cityGuess,
        postalCode: postalCode.trim(),
      });
      setShowAddAddressInline(false);
    }

    setStep('review');
  };

  const handleFinalOrderConfirm = async () => {
    setError('');
    setBusy(true);
    try {
      const instrumentMask =
        paymentMethod === 'UPI'
          ? upiId.trim()
            ? maskSensitiveValue(upiId, 6)
            : `UPI → ${activeMerchantUpi}`
          : paymentMethod === 'RAZORPAY'
            ? `Razorpay (${razorpayKeyId || 'rzp_live'})`
            : paymentMethod === 'CARD'
              ? `CARD •••• ${cardLast4.trim()}`
              : 'Cash on Delivery';

      const payResp = await fetch('/api/payments/authorize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: totals.total,
          method: paymentMethod,
          directCheckout: true,
          instrumentLabel: instrumentMask,
        }),
      });
      const payData = (await payResp.json()) as {
        ok?: boolean;
        referenceId?: string;
        status?: 'Paid' | 'COD Due';
        error?: string;
      };
      if (!payResp.ok || !payData.referenceId) {
        setError(payData.error || 'Payment authorization failed.');
        return;
      }

      const piiPayload: OrderPiiPayload = {
        fullName: fullName.trim(),
        phone: normalizePhone(phone),
        address: address.trim(),
        postalCode: postalCode.trim(),
        paymentInstrumentMask: instrumentMask,
      };

      const encryptedPii = await encryptPayload(piiPayload, encryptionKey);
      const encryptedReceiptMeta = await encryptPayload(
        {
          recipient: piiPayload.fullName,
          phoneMask: maskSensitiveValue(piiPayload.phone, 4),
          instrumentMask,
          gatewayRef: payData.referenceId,
        },
        encryptionKey,
      );

      const plainSummary = cart
        .map(
          (c) =>
            `${c.product.name}${c.selectedSize || (hasApparel ? selectedSize : '') ? ` (${c.selectedSize || selectedSize})` : ''} × ${c.quantity}`,
        )
        .join(', ')
        .slice(0, 480);

      const assignedOrderNum = onOrderCompleted({
        items: cart,
        totalAmount: totals.total,
        paymentMethod,
        paymentStatus: payData.status === 'COD Due' ? 'COD Due' : 'Paid',
        referenceId: payData.referenceId,
        encryptedPii,
        encryptedReceiptMeta,
        plainSummary,
        utrNumber: utrNumber.trim() || undefined,
        couponApplied: appliedCoupon?.code,
        oopsCoinsUsed: totals.oopsCoinsUsed,
        customerEmail: customerEmail.trim() || undefined,
        customerName: fullName.trim(),
        deliveryAddressSummary: `${address.trim()} - ${postalCode.trim()}`,
      });

      const waMsg = buildWhatsAppOrderMessage({
        orderNumber: assignedOrderNum,
        productSummary: plainSummary,
        selectedSize: hasApparel ? selectedSize : undefined,
        customerName: fullName.trim(),
        phone: normalizePhone(phone),
        fullAddress: address.trim(),
        postalCode: postalCode.trim(),
        totalAmount: totals.total,
        paymentMethod,
        upiId: activeMerchantUpi,
        utrNumber: utrNumber.trim() || undefined,
      });

      setConfirmedData({
        orderNumber: assignedOrderNum,
        totalAmount: totals.total,
        whatsappUrl: `https://wa.me/${STORE_WHATSAPP_NUMBER}?text=${encodeURIComponent(waMsg)}`,
        confirmationEmail: customerEmail.trim() || undefined,
      });
      setScratched(false);
      setScratchRewardLabel(Math.random() > 0.4 ? '+25 Bonus Oops Coins' : 'FLAT15 Coupon Unlocked');
      setStep('confirmed');
    } catch {
      setError('Checkout encryption or order processing failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleAskPaymentHelp = async () => {
    setPaymentHelpBusy(true);
    try {
      const resp = await fetch('/api/ai/payment-help', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ errorReason: paymentFailureReason }),
      });
      const data = (await resp.json()) as { message?: string };
      setPaymentHelpReply(
        data.message ||
          `Server/UPI issue ke kaaran payment ruki hai — turant complete karne ke liye GPay/PhonePe se ${activeMerchantUpi} par pay karein ya Cash on Delivery chunein!`,
      );
    } catch {
      setPaymentHelpReply(
        `Bank server down lag raha hai — dusre UPI app par ${activeMerchantUpi} try karein ya COD select karein.`,
      );
    } finally {
      setPaymentHelpBusy(false);
    }
  };

  const revealScratchCard = () => {
    if (scratched) return;
    setScratched(true);
    if (scratchRewardLabel.includes('25')) {
      onRewardCouponOrCoins({ bonusCoins: 25 });
    } else {
      onRewardCouponOrCoins({ unlockCode: 'FLAT15' });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cart-drawer-title"
    >
      <div className="flex h-full w-full max-w-lg flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-950">
        {/* Header */}
        <div className="flex items-center justify-between bg-[#2874f0] px-6 py-4 text-white">
          <div>
            <h2 id="cart-drawer-title" className="text-base font-extrabold">
              {step === 'cart'
                ? 'My Cart & Rewards'
                : step === 'shipping'
                  ? 'Delivery Address & Payment'
                  : step === 'review'
                    ? 'Review Your Details'
                    : 'Order Confirmed! Thank You.'}
            </h2>
            <p className="text-[11px] text-blue-100">
              {step === 'confirmed'
                ? 'Be with us, Deal with us · +10 Oops Coins Credited!'
                : `${totals.itemCount} items · AES-GCM 256-bit Protected`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (step === 'confirmed') setStep('cart');
              onClose();
            }}
            aria-label="Close shopping bag"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-white/90 hover:bg-white/15"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {error && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {step === 'cart' && (
            <>
              {cart.length === 0 ? (
                <div className="py-16 text-center">
                  <p className="text-base font-bold text-slate-900 dark:text-white">
                    Your KartoOps cart is empty
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Add products or gaming gift cards to unlock Free Shipping &amp; Oops Coins!
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* ₹999 Free Gift & Express Shipping Progress Bar */}
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 dark:border-emerald-900/50 dark:bg-emerald-950/30">
                    <div className="flex items-center justify-between text-xs font-bold text-emerald-900 dark:text-emerald-200">
                      <span className="flex items-center gap-1.5">
                        <Gift className="h-4 w-4 text-emerald-600" />
                        {totals.freeGiftUnlocked
                          ? '🎉 Surprise Gift + Free Express Delivery Unlocked!'
                          : `Add ₹${Math.max(0, 999 - totals.subtotal)} more for Free Express Shipping & Surprise Gift`}
                      </span>
                      <span className="font-mono">{totals.freeGiftProgressPercent}%</span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/80 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                        style={{ width: `${totals.freeGiftProgressPercent}%` }}
                      />
                    </div>
                  </div>

                  {/* Cart AI Smart Tip */}
                  {cartAiTip && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-950 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-100">
                      <p className="flex-1 font-medium">
                        <Sparkles className="mr-1 inline h-3.5 w-3.5 text-[#2874f0]" />
                        {cartAiTip}
                      </p>
                      {recommendedAddon && !totals.freeGiftUnlocked && (
                        <button
                          type="button"
                          onClick={() => onQuickAddProduct(recommendedAddon)}
                          className="rounded-lg bg-[#2874f0] px-2.5 py-1 text-[11px] font-bold text-white"
                        >
                          + Add ₹{recommendedAddon.price}
                        </button>
                      )}
                    </div>
                  )}

                  {/* Cart Items List */}
                  <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                    {cart.map(({ product, quantity, selectedSize: itemSize }) => (
                      <div key={product.id} className="flex items-center justify-between gap-3 p-3.5">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                            {product.name}
                          </p>
                          <p className="mt-0.5 font-mono text-xs text-slate-500">
                            {formatCurrencyINR(product.price)} each
                            {itemSize ? ` · Size ${itemSize}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(product.id, -1)}
                            aria-label={`Decrease quantity of ${product.name}`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-6 text-center font-mono text-xs font-bold tabular-nums">
                            {quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(product.id, 1)}
                            aria-label={`Increase quantity of ${product.name}`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(product.id)}
                            aria-label={`Remove ${product.name}`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Coupon Code Input + Quick Apply Pills */}
                  <div className="space-y-2 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-900 dark:text-white">
                      <span className="flex items-center gap-1.5">
                        <Tag className="h-3.5 w-3.5 text-[#2874f0]" />
                        Apply Coupon Code
                      </span>
                      {appliedCoupon && (
                        <button
                          type="button"
                          onClick={() => {
                            setAppliedCouponCode('');
                            setCouponInput('');
                            setCouponFeedback('');
                          }}
                          className="text-[11px] text-rose-600 hover:underline"
                        >
                          Remove ({appliedCoupon.code})
                        </button>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                        placeholder="WELCOME100 / SAVE10 / SHARE50"
                        className="h-9 flex-1 rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs uppercase dark:border-slate-700 dark:bg-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() => handleApplyCoupon()}
                        className="h-9 rounded-lg bg-slate-900 px-3.5 text-xs font-bold text-white dark:bg-[#2874f0]"
                      >
                        Apply
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {coupons
                        .filter((c) => c.active)
                        .slice(0, 4)
                        .map((c) => (
                          <button
                            key={c.code}
                            type="button"
                            onClick={() => handleApplyCoupon(c.code)}
                            className="rounded border border-dashed border-blue-300 bg-blue-50/70 px-2 py-0.5 font-mono text-[10px] font-bold text-[#2874f0] hover:bg-blue-100"
                          >
                            {c.code}
                          </button>
                        ))}
                    </div>
                    {couponFeedback && (
                      <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                        {couponFeedback}
                      </p>
                    )}
                  </div>

                  {/* Oops Coins Redemption Toggle */}
                  {oopsCoins > 0 && (
                    <label className="flex items-center justify-between rounded-xl border border-amber-300 bg-amber-50/80 px-3.5 py-2.5 text-xs dark:border-amber-900/50 dark:bg-amber-950/30">
                      <span className="flex items-center gap-2 font-bold text-amber-950 dark:text-amber-200">
                        <Coins className="h-4 w-4 text-amber-500" />
                        Redeem KartoOps Coins (Balance: {formatCoins(oopsCoins)}, max 20% OFF)
                      </span>
                      <input
                        type="checkbox"
                        checked={useOopsCoins}
                        onChange={(e) => setUseOopsCoins(e.target.checked)}
                        className="h-4 w-4 accent-[#2874f0]"
                      />
                    </label>
                  )}

                  {totals.totalSavings > 0 && (
                    <p className="rounded-xl bg-emerald-600 px-3.5 py-2 text-center text-xs font-extrabold text-white">
                      🎉 You save {formatCurrencyINR(totals.totalSavings)} on this order!
                    </p>
                  )}
                </div>
              )}
            </>
          )}

          {step === 'shipping' && (
            <form id="shipping-form" onSubmit={handleValidateShippingAndReview} className="space-y-4">
              {/* Clean + Add New Delivery Address Bar */}
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddAddressInline(true);
                    setAddressSavedBanner('');
                    if (addresses.length > 0) {
                      setFullName(userDisplayName || '');
                      setPhone(verifiedDigits || '');
                      setAddress('');
                      setPostalCode('');
                    }
                  }}
                  className="flex w-full items-center justify-between rounded-xl border border-dashed border-[#2874f0] bg-blue-50/60 px-3.5 py-2.5 text-xs font-bold text-[#2874f0] hover:bg-blue-50 dark:bg-blue-950/20"
                >
                  <span className="inline-flex items-center gap-2">
                    <Plus className="h-4 w-4" />
                    + Add New Delivery Address
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500">
                    {addresses.length === 0 ? 'Save to your account' : `${addresses.length} saved`}
                  </span>
                </button>

                {addressSavedBanner && (
                  <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700">
                    ✅ {addressSavedBanner}
                  </p>
                )}

                {addresses.length > 0 && (
                  <div className="grid grid-cols-2 gap-2">
                    {addresses.map((addr) => (
                      <button
                        key={addr.id}
                        type="button"
                        onClick={() => handleSelectSavedAddress(addr)}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-left text-[11px] hover:border-[#2874f0] dark:border-slate-800 dark:bg-slate-900"
                      >
                        <span className="inline-flex items-center gap-1 font-extrabold text-[#2874f0]">
                          <MapPin className="h-3 w-3" /> {addr.label}
                        </span>
                        <p className="truncate font-bold text-slate-900 dark:text-white">
                          {addr.fullName}
                        </p>
                        <p className="truncate text-slate-500">
                          {addr.street} · {addr.postalCode}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Size Selector for Fashion/Apparel */}
              {hasApparel && (
                <div>
                  <span className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Confirm Size (Required)
                  </span>
                  <div className="mt-1.5 flex gap-2">
                    {SIZES.map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setSelectedSize(sz)}
                        className={`h-8 min-w-[40px] rounded-lg border text-xs font-extrabold ${
                          selectedSize === sz
                            ? 'border-[#2874f0] bg-[#2874f0] text-white'
                            : 'border-slate-300 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                        }`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="chk-name" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Full Recipient Name
                </label>
                <input
                  id="chk-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter full name"
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  required
                />
              </div>

              <div>
                <label htmlFor="chk-email" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Order Confirmation Email (EmailJS)
                </label>
                <input
                  id="chk-email"
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="you@gmail.com (for instant order confirmation email)"
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between gap-1">
                    <label htmlFor="chk-phone" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                      10-Digit Mobile Number
                    </label>
                    {verifiedDigits && extractTenDigitIndianMobile(phone) === verifiedDigits && (
                      <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                        ✅ Mobile Verified
                      </span>
                    )}
                  </div>
                  <input
                    id="chk-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="10-digit mobile number"
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="chk-postal" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    6-Digit Pincode
                  </label>
                  <input
                    id="chk-postal"
                    type="text"
                    maxLength={6}
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="6-digit Pincode"
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    required
                  />
                </div>
              </div>

              <div>
                <label htmlFor="chk-address" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Full Delivery Address (House, Street, Landmark, City)
                </label>
                <textarea
                  id="chk-address"
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="House No, Street, Area, Landmark, City"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  required
                />
                <div className="mt-1.5 flex justify-end">
                  <button
                    type="button"
                    onClick={handleSaveAddressClick}
                    className="rounded-lg border border-[#2874f0] px-3 py-1 text-[11px] font-bold text-[#2874f0] hover:bg-blue-50"
                  >
                    Save Delivery Address
                  </button>
                </div>
              </div>

              {/* Payment Gateway Selector */}
              <div>
                <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Select Payment Method
                </p>
                <div className="mt-2 grid grid-cols-4 gap-1.5">
                  {(['UPI', 'RAZORPAY', 'CARD', 'COD'] as PaymentMethod[]).map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => {
                        setPaymentMethod(method);
                        if (method !== 'UPI' && method !== 'RAZORPAY') {
                          setApplyUpiInstantBonus(false);
                        }
                      }}
                      className={`min-h-[40px] rounded-lg border text-[11px] font-extrabold transition-colors ${
                        paymentMethod === method
                          ? 'border-[#2874f0] bg-blue-50 text-[#2874f0] dark:bg-blue-950/50 dark:text-blue-300'
                          : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      {method === 'COD' ? 'Cash (COD)' : method === 'RAZORPAY' ? 'Razorpay' : method}
                    </button>
                  ))}
                </div>
              </div>

              {/* COD-to-UPI Persuasive ₹50 Off + Priority Shipping Nudge */}
              {paymentMethod === 'COD' && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs dark:border-amber-900/50 dark:bg-amber-950/30">
                  <p className="font-extrabold text-amber-950 dark:text-amber-200">
                    💡 Switch to UPI / Prepaid &amp; Save ₹50 + ₹49 COD Fee!
                  </p>
                  <p className="mt-1 text-slate-700 dark:text-slate-300">
                    Your {formatCurrencyINR(totals.subtotal)} cart gets an instant ₹50 prepaid discount
                    plus Priority Same-Day Dispatch when you pay via UPI!
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentMethod('UPI');
                      setApplyUpiInstantBonus(true);
                    }}
                    className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-[#2874f0] px-3 py-1.5 text-[11px] font-extrabold text-white"
                  >
                    <Zap className="h-3.5 w-3.5 text-amber-300" />
                    Switch to UPI &amp; Unlock ₹50 OFF
                  </button>
                </div>
              )}

              {/* UPI QR / Store VPA + UTR + Screenshot Upload */}
              {(paymentMethod === 'UPI' || paymentMethod === 'RAZORPAY') && (
                <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/50 p-3.5 text-xs dark:border-blue-900/50 dark:bg-blue-950/20">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-extrabold text-slate-900 dark:text-white">
                        {paymentMethod === 'RAZORPAY'
                          ? `Razorpay Merchant (${razorpayKeyId || 'rzp_live_KartoOps'})`
                          : 'Pay via UPI ID / QR'}
                      </p>
                      <p className="font-mono text-xs font-bold text-[#2874f0]">
                        {activeMerchantUpi}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(activeMerchantUpi);
                        setCopiedUpi(true);
                        setTimeout(() => setCopiedUpi(false), 2000);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#2874f0] shadow-xs"
                    >
                      {copiedUpi ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      {copiedUpi ? 'Copied' : 'Copy UPI'}
                    </button>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="Your UPI ID (optional)"
                      className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                    <input
                      type="text"
                      value={utrNumber}
                      onChange={(e) => setUtrNumber(e.target.value)}
                      placeholder="12-digit UTR / Ref (optional)"
                      className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>

                  <label className="flex cursor-pointer items-center justify-between rounded-lg border border-dashed border-slate-300 bg-white px-3 py-2 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300">
                    <span className="flex items-center gap-1.5 truncate">
                      <Upload className="h-3.5 w-3.5 text-[#2874f0]" />
                      {screenshotName ? `Attached: ${screenshotName}` : 'Attach Payment Screenshot (Optional)'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => setScreenshotName(e.target.files?.[0]?.name || '')}
                      className="sr-only"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => setPaymentHelpOpen((o) => !o)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#2874f0] hover:underline"
                  >
                    <HelpCircle className="h-3.5 w-3.5" />
                    Payment failed or bank server down? Ask Hinglish Checkout Assistant
                  </button>

                  {paymentHelpOpen && (
                    <div className="space-y-2 rounded-lg bg-white p-3 dark:bg-slate-900">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={paymentFailureReason}
                          onChange={(e) => setPaymentFailureReason(e.target.value)}
                          className="h-8 flex-1 rounded border border-slate-300 px-2 text-[11px] dark:border-slate-700 dark:bg-slate-950"
                        />
                        <button
                          type="button"
                          disabled={paymentHelpBusy}
                          onClick={() => void handleAskPaymentHelp()}
                          className="h-8 rounded bg-[#2874f0] px-2.5 text-[11px] font-bold text-white"
                        >
                          {paymentHelpBusy ? '...' : 'Get Help'}
                        </button>
                      </div>
                      {paymentHelpReply && (
                        <p className="text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
                          {paymentHelpReply}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {paymentMethod === 'CARD' && (
                <div>
                  <label htmlFor="chk-card" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Card Last 4 Digits (Tokenized)
                  </label>
                  <input
                    id="chk-card"
                    type="text"
                    maxLength={4}
                    value={cardLast4}
                    onChange={(e) => setCardLast4(e.target.value.replace(/\D/g, ''))}
                    placeholder="4242"
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm dark:border-slate-700 dark:bg-slate-900"
                    required
                  />
                </div>
              )}
            </form>
          )}

          {/* Review Your Details Confirmation Step */}
          {step === 'review' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-slate-900">
                <p className="font-extrabold uppercase tracking-wider text-[#2874f0]">
                  Review Your Order Details
                </p>
                <div className="mt-3 space-y-1.5 text-slate-700 dark:text-slate-300">
                  <p>
                    <strong>Recipient:</strong> {fullName} ({normalizePhone(phone)})
                  </p>
                  <p>
                    <strong>Address:</strong> {address} - {postalCode}
                  </p>
                  {hasApparel && (
                    <p>
                      <strong>Selected Size:</strong> {selectedSize}
                    </p>
                  )}
                  <p>
                    <strong>Payment Mode:</strong> {paymentMethod}
                    {utrNumber.trim() ? ` · UTR ${utrNumber.trim()} [Verification Pending]` : ''}
                  </p>
                  <p>
                    <strong>Final Payable:</strong>{' '}
                    <span className="font-mono text-sm font-extrabold text-slate-900 dark:text-white">
                      {formatCurrencyINR(totals.total)}
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  100% Protected Checkout: 48-Hour Defective Item Replacement Guarantee &amp; instant
                  +10 Oops Coins reward on confirmation.
                </span>
              </div>
            </div>
          )}

          {/* Post-Order Celebration + Scratch & Win Canvas + WhatsApp Confirmation */}
          {step === 'confirmed' && confirmedData && (
            <div className="space-y-5 py-2 text-center">
              <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-600" />
              <div>
                <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">
                  Order Confirmed! Thank You.
                </h3>
                <p className="mt-1 text-sm font-extrabold text-[#2874f0]">
                  Be with us, Deal with us ✨
                </p>
                <p className="mt-1 font-mono text-xs text-slate-500">
                  Order ID: {confirmedData.orderNumber} · {formatCurrencyINR(confirmedData.totalAmount)}
                </p>
                {confirmedData.confirmationEmail && (
                  <p className="mt-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    Order confirmation email sent to {confirmedData.confirmationEmail}
                  </p>
                )}
              </div>

              {/* Interactive HTML5 Canvas Scratch & Win Card */}
              <div className="rounded-2xl border-2 border-amber-300 bg-amber-50/70 p-4 dark:border-amber-700/60 dark:bg-amber-950/30">
                <p className="text-xs font-extrabold uppercase text-amber-900 dark:text-amber-200">
                  🎁 Post-Order Scratch &amp; Win Bonus
                </p>
                {scratched ? (
                  <div className="mt-3 rounded-xl bg-white p-4 shadow-xs dark:bg-slate-900">
                    <p className="text-base font-extrabold text-emerald-600">
                      🎉 You Won {scratchRewardLabel}!
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Automatically added to your KartoOps account!
                    </p>
                  </div>
                ) : (
                  <div className="mt-3 flex flex-col items-center gap-2">
                    <canvas
                      ref={canvasRef}
                      width={260}
                      height={76}
                      onMouseMove={(e) => {
                        if (e.buttons === 1) revealScratchCard();
                      }}
                      onClick={revealScratchCard}
                      className="cursor-pointer rounded-xl border border-slate-300 shadow-inner"
                    />
                    <button
                      type="button"
                      onClick={revealScratchCard}
                      className="text-[11px] font-bold text-[#2874f0] hover:underline"
                    >
                      Tap or drag to scratch &amp; claim reward
                    </button>
                  </div>
                )}
              </div>

              <a
                href={confirmedData.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700"
              >
                <MessageCircle className="h-4 w-4" />
                Send Order &amp; Screenshot on WhatsApp (8340144403)
              </a>

              <button
                type="button"
                onClick={() => {
                  setStep('cart');
                  onClose();
                }}
                className="min-h-[40px] w-full rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
              >
                Track My Order
              </button>
            </div>
          )}
        </div>

        {/* Footer Totals & Action Buttons */}
        {cart.length > 0 && step !== 'confirmed' && (
          <div className="border-t border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatCurrencyINR(totals.subtotal)}</span>
              </div>
              {totals.couponDiscount > 0 && (
                <div className="flex justify-between font-bold text-emerald-700">
                  <span>Coupon ({appliedCoupon?.code})</span>
                  <span className="font-mono">-{formatCurrencyINR(totals.couponDiscount)}</span>
                </div>
              )}
              {totals.oopsCoinDiscount > 0 && (
                <div className="flex justify-between font-bold text-amber-700">
                  <span>Oops Coins ({totals.oopsCoinsUsed})</span>
                  <span className="font-mono">-{formatCurrencyINR(totals.oopsCoinDiscount)}</span>
                </div>
              )}
              {totals.upiPrepaidDiscount > 0 && (
                <div className="flex justify-between font-bold text-emerald-700">
                  <span>UPI Priority Discount</span>
                  <span className="font-mono">-{formatCurrencyINR(totals.upiPrepaidDiscount)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Delivery</span>
                <span className="font-mono font-bold text-emerald-700">
                  {totals.shippingFee === 0 ? 'FREE' : formatCurrencyINR(totals.shippingFee)}
                </span>
              </div>
              {totals.codFee > 0 && (
                <div className="flex justify-between">
                  <span>COD Handling Fee</span>
                  <span className="font-mono">{formatCurrencyINR(totals.codFee)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-extrabold text-slate-900 dark:border-slate-800 dark:text-white">
                <span>Total Payable</span>
                <span className="font-mono tabular-nums">{formatCurrencyINR(totals.total)}</span>
              </div>
            </div>

            <div className="mt-4 flex gap-3">
              {step !== 'cart' && (
                <button
                  type="button"
                  onClick={() => setStep(step === 'review' ? 'shipping' : 'cart')}
                  className="min-h-[44px] rounded-xl border border-slate-300 px-4 text-xs font-bold text-slate-700 hover:bg-white dark:border-slate-700 dark:text-slate-200"
                >
                  Back
                </button>
              )}

              {step === 'cart' && (
                <button
                  type="button"
                  onClick={() => setStep('shipping')}
                  className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#ff9f00] px-4 text-xs font-extrabold text-slate-950 shadow-sm hover:bg-[#f39300]"
                >
                  <Lock className="h-4 w-4" aria-hidden="true" />
                  Buy All ({totals.itemCount} {totals.itemCount === 1 ? 'Item' : 'Items'}) •{' '}
                  {formatCurrencyINR(totals.total)} →
                </button>
              )}

              {step === 'shipping' && (
                <button
                  type="submit"
                  form="shipping-form"
                  className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#2874f0] px-4 text-xs font-extrabold text-white shadow-sm hover:bg-blue-700"
                >
                  Order Now
                </button>
              )}

              {step === 'review' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleFinalOrderConfirm()}
                  className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
                >
                  {busy ? 'Confirming Order...' : 'Confirm Order Now'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
