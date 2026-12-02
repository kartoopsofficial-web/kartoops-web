export type ProductCategory =
  | 'Fashion'
  | 'Mobiles'
  | 'Electronics'
  | 'Beauty'
  | 'Home'
  | 'Appliances'
  | 'Toys & Baby'
  | 'Food & Health'
  | 'Auto Acc'
  | 'Sports'
  | 'Furniture'
  | 'Books'
  | '2 Wheelers'
  | 'Audio'
  | 'Wearables'
  | 'Hardware'
  | 'Carry'
  | 'Home Lab'
  | 'Accessories';

export type HighlightBadge = 'None' | 'Best Seller' | 'Hot Deal' | 'Limited Stock';

export interface ProductReview {
  id: string;
  authorName: string;
  rating: number;
  comment: string;
  verifiedBuyer: boolean;
  createdAt: string;
  aiReply?: string;
}

export interface Product {
  id: string;
  name: string;
  brand: string;
  category: ProductCategory;
  price: number;
  originalPrice?: number;
  stock: number;
  rating: number;
  description: string;
  imageUrl?: string;
  gallery?: string[];
  highlights?: string[];
  sizes?: string[];
  highlightBadge?: HighlightBadge;
  reviews?: ProductReview[];
  published: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type GiftCardBrand = 'Steam Wallet' | 'Google Play' | 'Roblox Robux' | 'BGMI UC';

export interface GiftCardPack {
  id: string;
  brand: GiftCardBrand;
  title: string;
  denominationLabel: string;
  price: number;
  originalPrice?: number;
  bonusLabel?: string;
  tag?: string;
  inStock: boolean;
}

export interface PromoCoupon {
  code: string;
  title: string;
  type: 'flat' | 'percent' | 'freeship';
  value: number;
  minOrder: number;
  active: boolean;
}

export interface AddressEntry {
  id: string;
  label: 'HOME' | 'WORK' | 'OTHER';
  fullName: string;
  phone: string;
  street: string;
  city: string;
  postalCode: string;
}

export interface UserProfile {
  avatarDataUrl?: string;
  fullName: string;
  phone: string;
  email: string;
  addresses: AddressEntry[];
  selectedAddressId?: string;
  oopsCoins: number;
  lastDailyClaimAt?: string;
}

export interface RestockRequest {
  id: string;
  productId: string;
  productName: string;
  whatsapp: string;
  createdAt: string;
}

export interface PriceDropAlert {
  id: string;
  productId: string;
  productName: string;
  whatsapp: string;
  targetPrice: number;
  createdAt: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
  selectedSize?: string;
}

export type ProjectStatus = 'Planning' | 'Active' | 'Review' | 'Completed';
export type TaskPriority = 'Low' | 'Medium' | 'High';
export type TaskStatus = 'Todo' | 'In Progress' | 'Done';

export interface ProjectTask {
  id: string;
  projectId: string;
  title: string;
  assignee: string;
  priority: TaskPriority;
  status: TaskStatus;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface Project {
  id: string;
  title: string;
  client: string;
  status: ProjectStatus;
  budget: number;
  spent: number;
  progress: number;
  dueDate: string;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export type PaymentMethod = 'UPI' | 'CARD' | 'COD' | 'RAZORPAY';
export type PaymentStatus = 'Pending' | 'Authorized' | 'Paid' | 'COD Due';
export type DeliveryStatus =
  | 'Order Placed'
  | 'Packed'
  | 'Shipped'
  | 'Out for Delivery'
  | 'Delivered';

export interface OrderPiiPayload {
  fullName: string;
  phone: string;
  address: string;
  postalCode: string;
  paymentInstrumentMask: string;
}

export interface Order {
  id: string;
  ownerId: string;
  orderNumber: string;
  totalAmount: number;
  itemCount: number;
  itemsSummary: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  deliveryStatus: DeliveryStatus;
  encryptedPii: string;
  etaLabel: string;
  mfaVerified: boolean;
  utrNumber?: string;
  couponApplied?: string;
  oopsCoinsUsed?: number;
  createdAt: string;
  updatedAt: string;
}

export interface Transaction {
  id: string;
  ownerId: string;
  referenceId: string;
  orderNumber: string;
  amount: number;
  method: PaymentMethod;
  status: 'Settled' | 'Pending COD' | 'Failed';
  encryptedReceiptMeta: string;
  createdAt: string;
}

export interface SupportMessage {
  id: string;
  ownerId: string;
  senderName: string;
  senderRole: 'customer' | 'support' | 'discord-bot';
  body: string;
  relayedToDiscord: boolean;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  ownerId: string;
  title: string;
  message: string;
  category: 'Order' | 'Payment' | 'Project' | 'Security';
  read: boolean;
  createdAt: string;
}

export type AccentColor = 'blue' | 'emerald' | 'indigo' | 'amber' | 'rose';
export type ThemePreset = 'flipkart-hybrid' | 'black-gold' | 'diwali' | 'emerald';

export interface AppConfig {
  brandName: string;
  announcement: string;
  heroBadge: string;
  heroHeadline: string;
  heroSubcopy: string;
  primaryCtaLabel: string;
  accentColor: AccentColor;
  themePreset?: ThemePreset;
  footerNote: string;
  freeShippingThreshold: number;
  searchPlaceholders?: string[];
  showPromoBanner?: boolean;
  customBannerHtml?: string;
  razorpayKeyId?: string;
  storeUpiId?: string;
  storeWhatsappNumber?: string;
}

export type AppSection =
  | 'projects'
  | 'store'
  | 'gift-cards'
  | 'billing'
  | 'tracking'
  | 'support'
  | 'admin';

export interface KioskSession {
  authenticated: boolean;
  role: 'admin' | 'team' | null;
  token: string | null;
  operatorName: string | null;
}

export interface PersistentAccountSession {
  email: string;
  displayName: string;
  provider: 'google' | 'email' | 'phone';
  phone?: string;
  token: string | null;
  signedInAt: string;
}

export interface EncryptedEnvelope {
  v: 1;
  alg: 'AES-GCM';
  salt: string;
  iv: string;
  ciphertext: string;
}

export interface DiagnosticIssue {
  id: string;
  severity: 'high' | 'medium' | 'low';
  area: 'products' | 'orders' | 'config' | 'projects' | 'storage' | 'runtime' | 'giftcards';
  message: string;
  autoFixable: boolean;
}

export interface DiagnosticReport {
  healthy: boolean;
  issueCount: number;
  issues: DiagnosticIssue[];
  scannedAt: string;
}

export interface AiEditPlan {
  summary: string;
  configUpdates?: Partial<AppConfig> & { darkMode?: boolean };
  addProduct?: {
    name: string;
    brand?: string;
    category: ProductCategory;
    price: number;
    originalPrice?: number;
    stock?: number;
    description?: string;
    imageUrl?: string;
    highlightBadge?: HighlightBadge;
  };
  addProducts?: {
    name: string;
    brand?: string;
    category: ProductCategory;
    price: number;
    originalPrice?: number;
    stock?: number;
    description?: string;
    imageUrl?: string;
    highlightBadge?: HighlightBadge;
  }[];
  updateProducts?: {
    id: string;
    name?: string;
    brand?: string;
    category?: ProductCategory;
    price?: number;
    originalPrice?: number;
    stock?: number;
    description?: string;
    imageUrl?: string;
    highlightBadge?: HighlightBadge;
    published?: boolean;
  }[];
  deleteProductIds?: string[];
  giftCardUpdates?: {
    brand?: GiftCardBrand | 'ALL';
    discountPercent?: number;
    priceDelta?: number;
    inStock?: boolean;
  };
  addCoupon?: PromoCoupon;
  oopsCoinsBonus?: number;
  updateOrder?: {
    orderNumber: string;
    deliveryStatus?: DeliveryStatus;
    paymentStatus?: PaymentStatus;
    etaLabel?: string;
  };
  updateOrders?: {
    orderNumber: string;
    deliveryStatus?: DeliveryStatus;
    paymentStatus?: PaymentStatus;
    etaLabel?: string;
  }[];
  deleteOrderIds?: string[];
  addProject?: {
    title: string;
    client: string;
    budget: number;
    dueDate: string;
  };
  updateProject?: {
    id: string;
    status?: ProjectStatus;
    progress?: number;
  };
  sendNotification?: {
    title: string;
    message: string;
    category?: AppNotification['category'];
  };
  clearNotifications?: boolean;
  runAutoRepair?: boolean;
  navigateSection?: AppSection;
}
