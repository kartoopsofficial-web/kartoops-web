import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCartTotals,
  calculateCheckoutTotals,
  calculateProfileCompletion,
  checkIndianPincodeDelivery,
  computeWorkspaceAnalytics,
  filterProducts,
  formatCoins,
  getDeliveryStepIndex,
  getNextDeliveryStatus,
  recommendIndianSize,
} from './commerce';
import { SEED_COUPONS } from '../data/seed';
import type { Order, Product, Project, UserProfile } from '../types';
import {
  isValidBgmiPlayerId,
  isValidIndianMobile,
  isValidPhone,
  isValidUpiId,
  sanitizeCustomBannerHtml,
  validateCheckoutShipping,
  validateFakeOrderGuard,
} from './validation';

const FIXTURE_PRODUCTS: Product[] = [
  {
    id: 'prod-studio-headphones',
    name: 'Aether Studio ANC Headphones',
    brand: 'Aether Acoustics',
    category: 'Audio',
    price: 12999,
    stock: 6,
    rating: 4.8,
    description: 'Studio headphones',
    published: true,
    createdBy: 'test',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'prod-titanium-watch',
    name: 'Chronos Titanium Watch',
    brand: 'Chronos',
    category: 'Electronics',
    price: 21999,
    stock: 15,
    rating: 4.7,
    description: 'Titanium smartwatch',
    published: true,
    createdBy: 'test',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'prod-oversized-tee',
    name: 'Heavyweight Oversized Tee',
    brand: 'Karto Studio',
    category: 'Fashion',
    price: 1299,
    originalPrice: 1799,
    stock: 20,
    rating: 4.6,
    description: 'Cotton tee',
    published: true,
    createdBy: 'test',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'prod-cargo-joggers',
    name: 'Urban Cargo Joggers',
    brand: 'Karto Studio',
    category: 'Fashion',
    price: 2199,
    stock: 5,
    rating: 4.5,
    description: 'Utility joggers',
    published: true,
    createdBy: 'test',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
];

const FIXTURE_USER_PROFILE: UserProfile = {
  fullName: 'Test Shopper',
  phone: '+919820112233',
  email: 'shopper@example.com',
  oopsCoins: 25,
  addresses: [
    {
      id: 'addr-1',
      label: 'HOME',
      fullName: 'Test Shopper',
      phone: '+919820112233',
      street: '10 Main Street',
      city: 'Mumbai',
      postalCode: '400001',
    },
  ],
  selectedAddressId: 'addr-1',
};

const FIXTURE_ORDERS: Order[] = [
  {
    id: 'ord-1',
    ownerId: 'u1',
    orderNumber: 'KRT-1001',
    totalAmount: 14029,
    itemCount: 1,
    itemsSummary: 'Headphones',
    paymentMethod: 'UPI',
    paymentStatus: 'Paid',
    deliveryStatus: 'Shipped',
    encryptedPii: '',
    etaLabel: 'In transit',
    mfaVerified: true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'ord-2',
    ownerId: 'u1',
    orderNumber: 'KRT-1002',
    totalAmount: 10298,
    itemCount: 2,
    itemsSummary: 'Fashion',
    paymentMethod: 'COD',
    paymentStatus: 'COD Due',
    deliveryStatus: 'Order Placed',
    encryptedPii: '',
    etaLabel: 'Confirmed',
    mfaVerified: true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
];

const FIXTURE_PROJECTS: Project[] = [
  {
    id: 'proj-1',
    title: 'Launch 1',
    client: 'Internal',
    status: 'Active',
    budget: 100000,
    spent: 40000,
    progress: 40,
    dueDate: '2026-12-30',
    ownerId: 'u1',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'proj-2',
    title: 'Launch 2',
    client: 'Internal',
    status: 'Review',
    budget: 50000,
    spent: 25000,
    progress: 80,
    dueDate: '2026-12-30',
    ownerId: 'u1',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'proj-3',
    title: 'Launch 3',
    client: 'Internal',
    status: 'Planning',
    budget: 75000,
    spent: 10000,
    progress: 15,
    dueDate: '2026-12-30',
    ownerId: 'u1',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
];

test('formatCoins displays integer values cleanly and decimals to 2 decimal places', () => {
  assert.equal(formatCoins(25), '25');
  assert.equal(formatCoins(25.5), '25.50');
  assert.equal(formatCoins(0.5), '0.50');
});

test('filterProducts filters by search, category, maxPrice, and sort order', () => {
  const audioOnly = filterProducts(FIXTURE_PRODUCTS, {
    search: '',
    category: 'Audio',
    maxPrice: 20000,
    sortBy: 'featured',
  });
  assert.equal(audioOnly.length, 1);
  assert.equal(audioOnly[0].id, 'prod-studio-headphones');

  const under8000 = filterProducts(FIXTURE_PRODUCTS, {
    search: '',
    category: 'All',
    maxPrice: 8000,
    sortBy: 'price-asc',
  });
  assert.ok(under8000.every((p) => p.price <= 8000));
  assert.ok(under8000[0].price <= under8000[under8000.length - 1].price);

  const searchMatches = filterProducts(FIXTURE_PRODUCTS, {
    search: 'titanium',
    category: 'All',
    maxPrice: 30000,
    sortBy: 'featured',
  });
  assert.equal(searchMatches.length, 1);
  assert.equal(searchMatches[0].id, 'prod-titanium-watch');

  const fashionOnly = filterProducts(FIXTURE_PRODUCTS, {
    search: '',
    category: 'Fashion',
    maxPrice: 200000,
    sortBy: 'featured',
  });
  assert.equal(fashionOnly.length, 2);
  assert.ok(fashionOnly.every((p) => p.category === 'Fashion'));
});

test('calculateCartTotals and calculateCheckoutTotals handle coupons and 20% Oops Coin cap', () => {
  const cheapItem = FIXTURE_PRODUCTS.find((p) => p.price === 1299)!;
  const upiTotals = calculateCartTotals([{ product: cheapItem, quantity: 1 }], 999, 'UPI');
  assert.equal(upiTotals.shippingFee, 0);
  assert.equal(upiTotals.codFee, 0);
  assert.equal(upiTotals.freeGiftUnlocked, true);

  const welcomeCoupon = SEED_COUPONS.find((c) => c.code === 'WELCOME100')!;
  const discounted = calculateCheckoutTotals({
    cart: [{ product: cheapItem, quantity: 1 }],
    freeShippingThreshold: 999,
    paymentMethod: 'UPI',
    coupon: welcomeCoupon,
    useOopsCoins: true,
    availableOopsCoins: 500, // should cap at 20% of (1299 - 100 = 1199) => 239
  });
  assert.equal(discounted.couponDiscount, 100);
  assert.equal(discounted.oopsCoinsUsed, Math.floor(1199 * 0.2));
  assert.ok(discounted.totalSavings > 500);
});

test('recommendIndianSize and checkIndianPincodeDelivery return valid Indian sizes and ETA', () => {
  assert.equal(
    recommendIndianSize({ heightFeet: 5, heightInches: 5, weightKg: 54, fit: 'Regular' }),
    'S',
  );
  assert.equal(
    recommendIndianSize({ heightFeet: 5, heightInches: 9, weightKg: 72, fit: 'Regular' }),
    'L',
  );
  assert.equal(
    recommendIndianSize({ heightFeet: 5, heightInches: 9, weightKg: 72, fit: 'Oversized' }),
    'XL',
  );
  assert.equal(checkIndianPincodeDelivery('560001').valid, true);
  assert.equal(checkIndianPincodeDelivery('0012').valid, false);
});

test('calculateProfileCompletion computes percentage out of 5 fields', () => {
  const base = calculateProfileCompletion(FIXTURE_USER_PROFILE);
  assert.equal(base.percentage, 80); // missing only avatarDataUrl
  const full = calculateProfileCompletion({
    ...FIXTURE_USER_PROFILE,
    avatarDataUrl: 'data:image/png;base64,abc',
  });
  assert.equal(full.percentage, 100);
});

test('delivery step progression advances cleanly and terminates at Delivered', () => {
  assert.equal(getDeliveryStepIndex('Order Placed'), 0);
  assert.equal(getNextDeliveryStatus('Order Placed'), 'Packed');
  assert.equal(getNextDeliveryStatus('Out for Delivery'), 'Delivered');
  assert.equal(getNextDeliveryStatus('Delivered'), null);
});

test('computeWorkspaceAnalytics aggregates revenue, projects, and low stock', () => {
  const analytics = computeWorkspaceAnalytics(FIXTURE_ORDERS, FIXTURE_PROJECTS, FIXTURE_PRODUCTS);
  assert.equal(analytics.totalOrders, 2);
  assert.equal(analytics.totalRevenue, 14029 + 10298);
  assert.equal(analytics.settledRevenue, 14029);
  assert.equal(analytics.pendingCodAmount, 10298);
  assert.equal(analytics.activeProjects, 3);
  assert.equal(analytics.lowStockCount, FIXTURE_PRODUCTS.filter((p) => p.stock <= 8).length);
});

test('validation helpers and Fake Order Guard enforce authentic mobile/address & sanitize HTML', () => {
  assert.equal(isValidPhone('+919876543210'), true);
  assert.equal(isValidPhone('123'), false);
  assert.equal(isValidUpiId('8340144403@axl'), true);
  assert.equal(isValidUpiId('invalid-upi'), false);

  assert.equal(isValidIndianMobile('9999999999'), false);
  assert.equal(isValidIndianMobile('9876543210'), false);
  assert.equal(isValidIndianMobile('9820112233'), true);
  assert.equal(isValidBgmiPlayerId('5123456789'), true);
  assert.equal(isValidBgmiPlayerId('123'), false);

  assert.ok(
    validateFakeOrderGuard({
      fullName: 'Rohan Mehta',
      phone: '9999999999',
      address: '12 MG Road, Bengaluru',
      postalCode: '560001',
    })?.includes('Fake Order Guard'),
  );
  assert.equal(
    validateFakeOrderGuard({
      fullName: 'Rohan Mehta',
      phone: '9820112233',
      address: '12 MG Road, Indiranagar, Bengaluru',
      postalCode: '560038',
    }),
    null,
  );
  assert.equal(
    validateCheckoutShipping({
      fullName: 'Priya Nair',
      phone: '+919876543210',
      address: '12 MG Road, Bengaluru',
      postalCode: '560001',
    }),
    null,
  );

  const sanitized = sanitizeCustomBannerHtml(
    '<div onclick="alert(1)">Hello</div><script>evil()</script>',
  );
  assert.equal(sanitized.includes('<script>'), false);
  assert.equal(sanitized.includes('onclick'), false);
  assert.equal(sanitized.includes('Hello'), true);
});

import {
  clearOtpCooldown,
  evaluatePasswordStrength,
  getOtpCooldownState,
  isValidEmailFormat,
  recordWrongOtpAttempt,
  type OtpCooldownRecord,
} from './otpCooldown';

test('OTP cooldown enforces 30m after 3 wrong tries, 2h after 3 more, and clears on success', () => {
  assert.equal(isValidEmailFormat('shopper@gmail.com'), true);
  assert.equal(isValidEmailFormat('bad-email@x'), false);
  assert.equal(evaluatePasswordStrength('12345').valid, false);
  assert.equal(evaluatePasswordStrength('KartoOps@2026').label, 'Strong');

  const store: Record<string, OtpCooldownRecord> = {};
  const target = 'email:test@example.com';
  const t0 = 1_700_000_000_000;

  assert.equal(recordWrongOtpAttempt(target, t0, store).triggeredCooldown, 'none');
  assert.equal(recordWrongOtpAttempt(target, t0 + 1000, store).triggeredCooldown, 'none');
  const firstLock = recordWrongOtpAttempt(target, t0 + 2000, store);
  assert.equal(firstLock.triggeredCooldown, '30m');
  assert.equal(getOtpCooldownState(target, t0 + 5000, store).isBlocked, true);

  // Advance past 30 minutes -> 3 more wrong attempts -> 2 hours cooldown
  const after30m = t0 + 31 * 60 * 1000;
  assert.equal(getOtpCooldownState(target, after30m, store).isBlocked, false);
  assert.equal(recordWrongOtpAttempt(target, after30m, store).triggeredCooldown, 'none');
  assert.equal(recordWrongOtpAttempt(target, after30m + 1000, store).triggeredCooldown, 'none');
  const secondLock = recordWrongOtpAttempt(target, after30m + 2000, store);
  assert.equal(secondLock.triggeredCooldown, '2h');
  assert.equal(getOtpCooldownState(target, after30m + 60 * 60 * 1000, store).isBlocked, true);

  // Successful OTP login/reset clears cooldown back to fresh
  clearOtpCooldown(target, store);
  assert.equal(getOtpCooldownState(target, after30m, store).isBlocked, false);
  assert.equal(recordWrongOtpAttempt(target, after30m + 5000, store).attemptsRemainingBeforeLock, 2);
});

