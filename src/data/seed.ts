import type {
  AppConfig,
  AppNotification,
  GiftCardPack,
  Order,
  Product,
  ProductReview,
  Project,
  ProjectTask,
  PromoCoupon,
  SupportMessage,
  Transaction,
  UserProfile,
} from '../types';

export const STORE_UPI_ID = '8340144403@axl';
export const STORE_WHATSAPP_NUMBER = '918340144403';

export const DEFAULT_VERIFIED_REVIEWS: ProductReview[] = [];

export const SEED_APP_CONFIG: AppConfig = {
  brandName: 'KartoOps',
  announcement: 'Great Indian Deal Fest Live! Use WELCOME100 for ₹100 OFF · Instant UPI & COD Checkout',
  heroBadge: 'Flipkart Speed × Amazon Trust × Gaming Digital Cards',
  heroHeadline: 'KartoOps — Studio Hardware Store, Tech & Instant Digital Gift Cards',
  heroSubcopy:
    'Shop verified electronics, fashion & gaming top-ups (Steam, BGMI UC, Roblox, Google Play) with Oops Coins rewards, 48h replacement guarantee & live tracking.',
  primaryCtaLabel: 'Browse Catalog',
  accentColor: 'blue',
  themePreset: 'flipkart-hybrid',
  footerNote: 'KartoOps · Be with us, Deal with us · 48h Replacement Policy',
  freeShippingThreshold: 999,
  searchPlaceholders: [
    'Search shoes...',
    'Search t-shirt...',
    'Search phone...',
    'Search headphones...',
    'Search Steam gift card...',
    'Search BGMI UC...',
    'Search smartwatch...',
  ],
  showPromoBanner: true,
  customBannerHtml: '',
  razorpayKeyId: 'rzp_live_KartoOpsStore01',
  storeUpiId: STORE_UPI_ID,
  storeWhatsappNumber: STORE_WHATSAPP_NUMBER,
};

export const SEED_GIFT_CARDS: GiftCardPack[] = [
  // Steam Wallet
  { id: 'gc-steam-99', brand: 'Steam Wallet', title: 'Steam Wallet ₹99', denominationLabel: '₹99 Code', price: 97, originalPrice: 99, tag: '2% OFF', inStock: true },
  { id: 'gc-steam-150', brand: 'Steam Wallet', title: 'Steam Wallet ₹150', denominationLabel: '₹150 Code', price: 147, originalPrice: 150, tag: '2% OFF', inStock: true },
  { id: 'gc-steam-175', brand: 'Steam Wallet', title: 'Steam Wallet ₹175', denominationLabel: '₹175 Code', price: 171, originalPrice: 175, tag: '2% OFF', inStock: true },
  { id: 'gc-steam-250', brand: 'Steam Wallet', title: 'Steam Wallet ₹250', denominationLabel: '₹250 Code', price: 245, originalPrice: 250, tag: '2% OFF', inStock: true },
  { id: 'gc-steam-500', brand: 'Steam Wallet', title: 'Steam Wallet ₹500', denominationLabel: '₹500 Code', price: 490, originalPrice: 500, tag: '2% OFF · Best Seller', inStock: true },
  { id: 'gc-steam-1000', brand: 'Steam Wallet', title: 'Steam Wallet ₹1,000', denominationLabel: '₹1,000 Code', price: 980, originalPrice: 1000, tag: '2% OFF · Price Match', inStock: true },
  { id: 'gc-steam-2500', brand: 'Steam Wallet', title: 'Steam Wallet ₹2,500', denominationLabel: '₹2,500 Code', price: 2450, originalPrice: 2500, tag: '2% OFF', inStock: true },
  { id: 'gc-steam-5000', brand: 'Steam Wallet', title: 'Steam Wallet ₹5,000', denominationLabel: '₹5,000 Code', price: 4900, originalPrice: 5000, tag: '2% OFF · Price Match', inStock: true },

  // Google Play
  { id: 'gc-gplay-10', brand: 'Google Play', title: 'Google Play ₹10', denominationLabel: '₹10 Code', price: 10, originalPrice: 10, tag: 'Instant Code', inStock: true },
  { id: 'gc-gplay-50', brand: 'Google Play', title: 'Google Play ₹50', denominationLabel: '₹50 Code', price: 49, originalPrice: 50, tag: '2% OFF', inStock: true },
  { id: 'gc-gplay-100', brand: 'Google Play', title: 'Google Play ₹100', denominationLabel: '₹100 Code', price: 98, originalPrice: 100, tag: '2% OFF · Popular', inStock: true },
  { id: 'gc-gplay-300', brand: 'Google Play', title: 'Google Play ₹300', denominationLabel: '₹300 Code', price: 294, originalPrice: 300, tag: '2% OFF', inStock: true },
  { id: 'gc-gplay-500', brand: 'Google Play', title: 'Google Play ₹500', denominationLabel: '₹500 Code', price: 490, originalPrice: 500, tag: '2% OFF', inStock: true },
  { id: 'gc-gplay-1000', brand: 'Google Play', title: 'Google Play ₹1,000', denominationLabel: '₹1,000 Code', price: 980, originalPrice: 1000, tag: '2% OFF · Price Match', inStock: true },
  { id: 'gc-gplay-1500', brand: 'Google Play', title: 'Google Play ₹1,500', denominationLabel: '₹1,500 Code', price: 1470, originalPrice: 1500, tag: '2% OFF', inStock: true },

  // Roblox Robux
  { id: 'gc-robux-100', brand: 'Roblox Robux', title: '100 Robux Digital Code', denominationLabel: '100 Robux', price: 149, originalPrice: 169, tag: 'Instant Pin', inStock: true },
  { id: 'gc-robux-250', brand: 'Roblox Robux', title: '250 Robux Digital Code', denominationLabel: '250 Robux', price: 349, originalPrice: 399, tag: 'Hot Deal', inStock: true },
  { id: 'gc-robux-400', brand: 'Roblox Robux', title: '400 Robux Digital Code', denominationLabel: '400 Robux', price: 499, originalPrice: 549, tag: 'Best Seller', inStock: true },
  { id: 'gc-robux-800', brand: 'Roblox Robux', title: '800 Robux Digital Code', denominationLabel: '800 Robux', price: 949, originalPrice: 1049, tag: 'Value Pack', inStock: true },
  { id: 'gc-robux-1500', brand: 'Roblox Robux', title: '1,500 Robux Digital Code', denominationLabel: '1,500 Robux', price: 1699, originalPrice: 1899, tag: 'Price Match Guarantee', inStock: true },

  // BGMI UC
  { id: 'gc-bgmi-60', brand: 'BGMI UC', title: '60 UC Instant Top-Up', denominationLabel: '60 UC', price: 75, originalPrice: 79, tag: 'Direct Player ID', inStock: true },
  { id: 'gc-bgmi-325', brand: 'BGMI UC', title: '300 + 25 Bonus UC', denominationLabel: '325 UC', price: 380, originalPrice: 399, bonusLabel: '+25 Bonus UC', tag: 'Best Seller', inStock: true },
  { id: 'gc-bgmi-660', brand: 'BGMI UC', title: '600 + 60 Bonus UC', denominationLabel: '660 UC', price: 750, originalPrice: 799, bonusLabel: '+60 Bonus UC', tag: 'Royal Pass Pack', inStock: true },
  { id: 'gc-bgmi-1800', brand: 'BGMI UC', title: '1,500 + 300 Bonus UC', denominationLabel: '1,800 UC', price: 1900, originalPrice: 1999, bonusLabel: '+300 Bonus UC', tag: 'Hot Deal', inStock: true },
  { id: 'gc-bgmi-3850', brand: 'BGMI UC', title: '3,000 + 850 Bonus UC', denominationLabel: '3,850 UC', price: 3800, originalPrice: 3999, bonusLabel: '+850 Bonus UC', tag: 'Price Match Guarantee', inStock: true },
];

export const SEED_COUPONS: PromoCoupon[] = [
  { code: 'WELCOME100', title: 'Super Saver Welcome Deal (Flat ₹100 OFF)', type: 'flat', value: 100, minOrder: 499, active: true },
  { code: 'SHARE50', title: 'WhatsApp Share Instant ₹50 OFF', type: 'flat', value: 50, minOrder: 299, active: true },
  { code: 'SAVE10', title: 'Shopkeeper Special 10% OFF', type: 'percent', value: 10, minOrder: 299, active: true },
  { code: 'FLAT15', title: 'Scratch & Win 15% OFF Bonus', type: 'percent', value: 15, minOrder: 499, active: true },
  { code: 'FREEDEL', title: 'Spin & Win Free Express Delivery', type: 'freeship', value: 0, minOrder: 0, active: true },
];

export const SEED_USER_PROFILE: UserProfile = {
  fullName: '',
  phone: '',
  email: '',
  oopsCoins: 25,
  addresses: [],
  selectedAddressId: undefined,
};

export const SEED_PRODUCTS: Product[] = [];

export const SEED_PROJECTS: Project[] = [];

export const SEED_TASKS: ProjectTask[] = [];

export const SEED_ORDERS: Order[] = [];

export const SEED_TRANSACTIONS: Transaction[] = [];

export const SEED_SUPPORT_MESSAGES: SupportMessage[] = [
  {
    id: 'msg-welcome-1',
    ownerId: 'demo-user',
    senderName: 'KartoOps Care',
    senderRole: 'support',
    body: 'Welcome to KartoOps Live Support! Ask about order tracking, UPI (8340144403@axl) / COD billing, 48h defective item replacement, or join our Discord community.',
    relayedToDiscord: false,
    createdAt: '2026-11-30T06:30:00Z',
  },
];

export const SEED_NOTIFICATIONS: AppNotification[] = [];
