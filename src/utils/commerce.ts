import type {
  CartItem,
  DeliveryStatus,
  Order,
  PaymentMethod,
  Product,
  ProductCategory,
  Project,
  PromoCoupon,
  UserProfile,
} from '../types';

export interface ProductFilterOptions {
  search: string;
  category: ProductCategory | 'All';
  maxPrice: number;
  sortBy: 'featured' | 'price-asc' | 'price-desc' | 'rating';
}

export const DELIVERY_STEPS: DeliveryStatus[] = [
  'Order Placed',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
];

export function filterProducts(products: Product[], options: ProductFilterOptions): Product[] {
  const query = options.search.trim().toLowerCase();

  const filtered = products.filter((item) => {
    if (!item.published) return false;
    if (options.category !== 'All' && item.category !== options.category) return false;
    if (item.price > options.maxPrice) return false;
    if (query) {
      const matchesName = item.name.toLowerCase().includes(query);
      const matchesBrand = item.brand.toLowerCase().includes(query);
      const matchesCat = item.category.toLowerCase().includes(query);
      const matchesDesc = item.description.toLowerCase().includes(query);
      if (!matchesName && !matchesBrand && !matchesCat && !matchesDesc) return false;
    }
    return true;
  });

  return [...filtered].sort((a, b) => {
    if (options.sortBy === 'price-asc') return a.price - b.price;
    if (options.sortBy === 'price-desc') return b.price - a.price;
    if (options.sortBy === 'rating') return b.rating - a.rating;
    return 0;
  });
}

export interface CartTotals {
  subtotal: number;
  mrpTotal: number;
  productSavings: number;
  couponDiscount: number;
  oopsCoinDiscount: number;
  oopsCoinsUsed: number;
  upiPrepaidDiscount: number;
  shippingFee: number;
  codFee: number;
  taxAmount: number;
  total: number;
  totalSavings: number;
  itemCount: number;
  freeShippingRemaining: number;
  freeGiftProgressPercent: number;
  freeGiftUnlocked: boolean;
}

export function calculateCartTotals(
  cart: CartItem[],
  freeShippingThreshold: number,
  paymentMethod: PaymentMethod,
): CartTotals {
  return calculateCheckoutTotals({
    cart,
    freeShippingThreshold,
    paymentMethod,
    coupon: null,
    useOopsCoins: false,
    availableOopsCoins: 0,
  });
}

export function calculateCheckoutTotals(params: {
  cart: CartItem[];
  freeShippingThreshold: number;
  paymentMethod: PaymentMethod;
  coupon?: PromoCoupon | null;
  useOopsCoins?: boolean;
  availableOopsCoins?: number;
  applyUpiInstantBonus?: boolean;
}): CartTotals {
  const {
    cart,
    freeShippingThreshold,
    paymentMethod,
    coupon,
    useOopsCoins = false,
    availableOopsCoins = 0,
    applyUpiInstantBonus = false,
  } = params;

  const subtotal = cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  const mrpTotal = cart.reduce(
    (sum, item) => sum + (item.product.originalPrice && item.product.originalPrice > item.product.price
      ? item.product.originalPrice
      : item.product.price) * item.quantity,
    0,
  );
  const productSavings = Math.max(0, mrpTotal - subtotal);
  const itemCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  let couponDiscount = 0;
  let forceFreeShipping = false;
  if (coupon && coupon.active && subtotal > 0 && subtotal >= coupon.minOrder) {
    if (coupon.type === 'flat') {
      couponDiscount = Math.min(subtotal, Math.round(coupon.value));
    } else if (coupon.type === 'percent') {
      couponDiscount = Math.min(subtotal, Math.round((subtotal * coupon.value) / 100));
    } else if (coupon.type === 'freeship') {
      forceFreeShipping = true;
    }
  }

  const afterCoupon = Math.max(0, subtotal - couponDiscount);
  const maxOopsCoinsAllowed = Math.floor(afterCoupon * 0.2);
  const oopsCoinsUsed =
    useOopsCoins && availableOopsCoins > 0
      ? Math.min(availableOopsCoins, maxOopsCoinsAllowed)
      : 0;
  const oopsCoinDiscount = oopsCoinsUsed;

  const upiPrepaidDiscount =
    applyUpiInstantBonus && (paymentMethod === 'UPI' || paymentMethod === 'RAZORPAY') && subtotal >= 499
      ? 50
      : 0;

  const shippingFee =
    subtotal === 0 || forceFreeShipping || subtotal >= freeShippingThreshold ? 0 : 99;
  const codFee = subtotal > 0 && paymentMethod === 'COD' ? 49 : 0;
  const taxableBase = Math.max(0, subtotal - couponDiscount - oopsCoinDiscount - upiPrepaidDiscount);
  const taxAmount = Math.round(taxableBase * 0.08);
  const total = Math.max(0, taxableBase + shippingFee + codFee + taxAmount);

  const freeShippingRemaining = Math.max(0, freeShippingThreshold - subtotal);
  const freeGiftTarget = 999;
  const freeGiftProgressPercent = Math.min(100, Math.round((subtotal / freeGiftTarget) * 100));
  const freeGiftUnlocked = subtotal >= freeGiftTarget;
  const shippingSaved = subtotal > 0 && shippingFee === 0 ? 99 : 0;
  const totalSavings = productSavings + couponDiscount + oopsCoinDiscount + upiPrepaidDiscount + shippingSaved;

  return {
    subtotal,
    mrpTotal,
    productSavings,
    couponDiscount,
    oopsCoinDiscount,
    oopsCoinsUsed,
    upiPrepaidDiscount,
    shippingFee,
    codFee,
    taxAmount,
    total,
    totalSavings,
    itemCount,
    freeShippingRemaining,
    freeGiftProgressPercent,
    freeGiftUnlocked,
  };
}

export type IndianApparelSize = 'S' | 'M' | 'L' | 'XL' | 'XXL';
export type ApparelFitPreference = 'Slim' | 'Regular' | 'Oversized';

export function recommendIndianSize(params: {
  heightFeet: number;
  heightInches: number;
  weightKg: number;
  fit: ApparelFitPreference;
}): IndianApparelSize {
  const totalInches = Math.max(48, Math.min(84, params.heightFeet * 12 + params.heightInches));
  const heightCm = totalInches * 2.54;
  const w = Math.max(35, Math.min(160, params.weightKg));

  let index = 1; // 0:S, 1:M, 2:L, 3:XL, 4:XXL
  if (w < 58 && heightCm < 170) index = 0;
  else if (w < 68 && heightCm < 176) index = 1;
  else if (w < 79 && heightCm < 182) index = 2;
  else if (w < 92) index = 3;
  else index = 4;

  if (params.fit === 'Slim' && index > 0 && w < 85) {
    index -= 1;
  } else if (params.fit === 'Oversized' && index < 4) {
    index += 1;
  }

  const sizes: IndianApparelSize[] = ['S', 'M', 'L', 'XL', 'XXL'];
  return sizes[index];
}

export function calculateProfileCompletion(profile: Partial<UserProfile>): {
  percentage: number;
  missingFields: string[];
} {
  const checks = [
    { label: 'Profile Photo', ok: Boolean(profile.avatarDataUrl) },
    { label: 'Full Name', ok: Boolean(profile.fullName && profile.fullName.trim().length >= 2) },
    { label: 'Mobile Number', ok: Boolean(profile.phone && profile.phone.trim().length >= 10) },
    {
      label: 'Delivery Address',
      ok: Boolean(
        profile.addresses &&
          profile.addresses.length > 0 &&
          profile.addresses[0].street.trim().length >= 5,
      ),
    },
    {
      label: 'Pincode',
      ok: Boolean(
        profile.addresses &&
          profile.addresses.length > 0 &&
          /^\d{6}$/.test(profile.addresses[0].postalCode.trim()),
      ),
    },
  ];
  const completedCount = checks.filter((c) => c.ok).length;
  return {
    percentage: Math.round((completedCount / checks.length) * 100),
    missingFields: checks.filter((c) => !c.ok).map((c) => c.label),
  };
}

export function checkIndianPincodeDelivery(pin: string): {
  valid: boolean;
  message: string;
} {
  const cleaned = pin.trim();
  if (!/^[1-9]\d{5}$/.test(cleaned)) {
    return {
      valid: false,
      message: 'Please enter a valid 6-digit Indian pincode (e.g. 560001 or 110001).',
    };
  }
  const metroPrefixes = ['11', '40', '56', '60', '50', '70', '41', '38', '12', '20'];
  const fastLane = metroPrefixes.some((p) => cleaned.startsWith(p));
  return {
    valid: true,
    message: fastLane
      ? 'Express Delivery in 2-3 Days | Free Shipping & Cash on Delivery Available'
      : 'Delivery in 3-4 Days | Free Shipping & Cash on Delivery Available',
  };
}

export function buildWhatsAppOrderMessage(params: {
  orderNumber?: string;
  productSummary: string;
  selectedSize?: string;
  customerName: string;
  phone: string;
  fullAddress: string;
  postalCode: string;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  upiId: string;
  utrNumber?: string;
}): string {
  const sizeLine = params.selectedSize ? `\nSize: ${params.selectedSize}` : '';
  const orderLine = params.orderNumber ? `Order ID: ${params.orderNumber}\n` : '';
  const utrLine = params.utrNumber?.trim()
    ? `\nUTR / Ref: ${params.utrNumber.trim()} [Payment Verification Pending]`
    : '';
  return (
    `Namaste ${params.customerName}! Thank you for your order on KartoOps! 🙏\n` +
    `${orderLine}Item(s): ${params.productSummary}${sizeLine}\n` +
    `Total Payable: ₹${params.totalAmount.toLocaleString('en-IN')}\n` +
    `Payment Mode: ${params.paymentMethod}${utrLine}\n` +
    `Delivery Address: ${params.fullAddress} - ${params.postalCode}\n` +
    `Mobile: ${params.phone}\n\n` +
    `UPI ID: ${params.upiId}\n` +
    `Kripya payment screenshot yahi WhatsApp (8340144403) par share karein taaki hum aapka order turant pack kar sakein! 🚀`
  );
}

export function buildWhatsAppGiftCardMessage(params: {
  orderNumber: string;
  brand: string;
  title: string;
  amount: number;
  deliveryTarget: string;
  bgmiPlayerId?: string;
  bgmiCharName?: string;
  upiId: string;
}): string {
  const bgmiInfo = params.bgmiPlayerId
    ? `\nBGMI Player ID: ${params.bgmiPlayerId}\nCharacter Name: ${params.bgmiCharName || 'N/A'}`
    : '';
  return (
    `⚡ Instant Digital Gift Card Order (${params.orderNumber})\n` +
    `Pack: ${params.brand} — ${params.title}\n` +
    `Amount: ₹${params.amount.toLocaleString('en-IN')}\n` +
    `Instant Delivery To: ${params.deliveryTarget}${bgmiInfo}\n` +
    `UPI ID: ${params.upiId}\n` +
    `Please send payment screenshot here for instant code/UC delivery!`
  );
}

export function getDeliveryStepIndex(status: DeliveryStatus): number {
  const idx = DELIVERY_STEPS.indexOf(status);
  return idx === -1 ? 0 : idx;
}

export function getNextDeliveryStatus(status: DeliveryStatus): DeliveryStatus | null {
  const idx = getDeliveryStepIndex(status);
  if (idx >= DELIVERY_STEPS.length - 1) return null;
  return DELIVERY_STEPS[idx + 1];
}

export interface WorkspaceAnalytics {
  totalRevenue: number;
  settledRevenue: number;
  pendingCodAmount: number;
  totalOrders: number;
  deliveredOrders: number;
  activeProjects: number;
  avgProjectProgress: number;
  lowStockCount: number;
  categoryShare: { category: string; revenue: number; count: number }[];
}

export function computeWorkspaceAnalytics(
  orders: Order[],
  projects: Project[],
  products: Product[],
): WorkspaceAnalytics {
  const totalRevenue = orders.reduce((acc, o) => acc + o.totalAmount, 0);
  const settledRevenue = orders
    .filter((o) => o.paymentStatus === 'Paid' || o.paymentStatus === 'Authorized')
    .reduce((acc, o) => acc + o.totalAmount, 0);
  const pendingCodAmount = orders
    .filter((o) => o.paymentStatus === 'COD Due')
    .reduce((acc, o) => acc + o.totalAmount, 0);
  const deliveredOrders = orders.filter((o) => o.deliveryStatus === 'Delivered').length;
  const activeProjects = projects.filter((p) => p.status !== 'Completed').length;
  const avgProjectProgress =
    projects.length > 0
      ? Math.round(projects.reduce((acc, p) => acc + p.progress, 0) / projects.length)
      : 0;
  const lowStockCount = products.filter((p) => p.stock <= 8).length;

  const catMap = new Map<string, { revenue: number; count: number }>();
  for (const prod of products) {
    const existing = catMap.get(prod.category) ?? { revenue: 0, count: 0 };
    catMap.set(prod.category, {
      revenue: existing.revenue + prod.price,
      count: existing.count + 1,
    });
  }

  const categoryShare = Array.from(catMap.entries()).map(([category, val]) => ({
    category,
    revenue: val.revenue,
    count: val.count,
  }));

  return {
    totalRevenue,
    settledRevenue,
    pendingCodAmount,
    totalOrders: orders.length,
    deliveredOrders,
    activeProjects,
    avgProjectProgress,
    lowStockCount,
    categoryShare,
  };
}

export function formatCurrencyINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatCoins(coins: number): string {
  const normalized = Math.round((Number.isFinite(coins) ? coins : 0) * 100) / 100;
  return Number.isInteger(normalized) ? String(normalized) : normalized.toFixed(2);
}

