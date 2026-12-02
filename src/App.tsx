import { type User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { Bell, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AdminKioskPanel } from './components/AdminKioskPanel';
import { AskStoreAiWidget } from './components/AskStoreAiWidget';
import { AuthModal } from './components/AuthModal';
import { BillingTransactions } from './components/BillingTransactions';
import { CartCheckoutDrawer } from './components/CartCheckoutDrawer';
import { GiftCardsSection } from './components/GiftCardsSection';
import { Navbar } from './components/Navbar';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ProfileTracking } from './components/ProfileTracking';
import { ProjectsDashboard } from './components/ProjectsDashboard';
import { Storefront } from './components/Storefront';
import { SupportDiscord } from './components/SupportDiscord';
import { ALL_PRODUCT_CATEGORIES } from './constants/categories';
import {
  SEED_APP_CONFIG,
  SEED_COUPONS,
  SEED_GIFT_CARDS,
  SEED_NOTIFICATIONS,
  SEED_ORDERS,
  SEED_PRODUCTS,
  SEED_PROJECTS,
  SEED_SUPPORT_MESSAGES,
  SEED_TASKS,
  SEED_TRANSACTIONS,
  SEED_USER_PROFILE,
} from './data/seed';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from './firebase';
import type {
  AddressEntry,
  AiEditPlan,
  AppConfig,
  AppNotification,
  AppSection,
  CartItem,
  DeliveryStatus,
  GiftCardPack,
  HighlightBadge,
  KioskSession,
  Order,
  PaymentMethod,
  PaymentStatus,
  PersistentAccountSession,
  PriceDropAlert,
  Product,
  ProductCategory,
  ProductReview,
  Project,
  ProjectStatus,
  ProjectTask,
  PromoCoupon,
  RestockRequest,
  SupportMessage,
  TaskPriority,
  TaskStatus,
  Transaction,
  UserProfile,
} from './types';
import { formatCoins } from './utils/commerce';
import { applyDiagnosticRepairs, scanAppHealth } from './utils/diagnostics';
import { sendOrderConfirmationEmail } from './utils/emailService';

const NEXT_TASK_STATUS: Record<TaskStatus, TaskStatus> = {
  Todo: 'In Progress',
  'In Progress': 'Done',
  Done: 'Todo',
};

const STORAGE_KEYS = {
  kiosk: 'kartoops_kiosk_session',
  account: 'kartoops_account_session',
  phone: 'kartoops_verified_phone',
  config: 'kartoops_app_config',
  products: 'kartoops_products',
  giftCards: 'kartoops_gift_cards',
  coupons: 'kartoops_coupons',
  userProfile: 'kartoops_user_profile',
  restockAlerts: 'kartoops_restock_alerts',
  priceAlerts: 'kartoops_price_alerts',
  orders: 'kartoops_orders',
  projects: 'kartoops_projects',
  wishlist: 'kartoops_wishlist',
  darkMode: 'kartoops_dark_mode',
} as const;

const EMPTY_KIOSK: KioskSession = {
  authenticated: false,
  role: null,
  token: null,
  operatorName: null,
};

function safeReadStorage<T>(key: string, fallback: T, corruptCollector?: string[]): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    if (corruptCollector && !corruptCollector.includes(key)) {
      corruptCollector.push(key);
    }
    return fallback;
  }
}

function safeWriteStorage(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    if (value === null || value === undefined) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // ignore quota or sandbox storage blocks
  }
}

const LEGACY_SEED_PRODUCT_IDS = new Set([
  'prod-studio-headphones',
  'prod-titanium-watch',
  'prod-mech-keyboard',
  'prod-commuter-pack',
  'prod-pour-over-kettle',
  'prod-usbc-dock',
  'prod-architect-lamp',
  'prod-walnut-tray',
  'prod-eink-folio',
  'prod-fashion-tee-sneakers',
  'prod-fashion-sneakers',
  'prod-mobiles-5g',
  'prod-electronics-laptop',
  'prod-beauty-serum',
  'prod-home-lamp',
  'prod-appliances-purifier',
  'prod-toys-stem',
  'prod-food-protein',
  'prod-auto-dashcam',
  'prod-sports-bat',
  'prod-furniture-chair',
  'prod-books-systems',
  'prod-2wheelers-scooter',
]);
const LEGACY_SEED_ORDER_IDS = new Set(['ord-demo-1042', 'ord-demo-1038']);
const LEGACY_SEED_PROJECT_IDS = new Set([
  'proj-q4-fulfillment',
  'proj-android-pwa',
  'proj-discord-bridge',
]);
const LEGACY_SEED_ADDRESS_IDS = new Set(['addr-home-1', 'addr-work-1']);

function runOneTimeCleanStoreMigration(): void {
  if (typeof window === 'undefined') return;
  try {
    if (window.localStorage.getItem('kartoops_clean_v3')) return;

    const rawProducts = window.localStorage.getItem(STORAGE_KEYS.products);
    if (rawProducts) {
      try {
        const parsed = JSON.parse(rawProducts) as Product[];
        if (Array.isArray(parsed)) {
          const filtered = parsed.filter(
            (p) => p && !LEGACY_SEED_PRODUCT_IDS.has(p.id) && p.createdBy !== 'system',
          );
          window.localStorage.setItem(STORAGE_KEYS.products, JSON.stringify(filtered));
        }
      } catch {
        window.localStorage.removeItem(STORAGE_KEYS.products);
      }
    }

    const rawOrders = window.localStorage.getItem(STORAGE_KEYS.orders);
    if (rawOrders) {
      try {
        const parsed = JSON.parse(rawOrders) as Order[];
        if (Array.isArray(parsed)) {
          const filtered = parsed.filter((o) => o && !LEGACY_SEED_ORDER_IDS.has(o.id));
          window.localStorage.setItem(STORAGE_KEYS.orders, JSON.stringify(filtered));
        }
      } catch {
        window.localStorage.removeItem(STORAGE_KEYS.orders);
      }
    }

    const rawProjects = window.localStorage.getItem(STORAGE_KEYS.projects);
    if (rawProjects) {
      try {
        const parsed = JSON.parse(rawProjects) as Project[];
        if (Array.isArray(parsed)) {
          const filtered = parsed.filter((pr) => pr && !LEGACY_SEED_PROJECT_IDS.has(pr.id));
          window.localStorage.setItem(STORAGE_KEYS.projects, JSON.stringify(filtered));
        }
      } catch {
        window.localStorage.removeItem(STORAGE_KEYS.projects);
      }
    }

    const rawProfile = window.localStorage.getItem(STORAGE_KEYS.userProfile);
    if (rawProfile) {
      try {
        const parsed = JSON.parse(rawProfile) as UserProfile;
        if (parsed && typeof parsed === 'object') {
          const cleanAddresses = Array.isArray(parsed.addresses)
            ? parsed.addresses.filter((a) => a && !LEGACY_SEED_ADDRESS_IDS.has(a.id))
            : [];
          const isDemoIdentity =
            parsed.fullName === 'Aarav Sharma' && parsed.phone === '+919876543210';
          const cleanedProfile: UserProfile = {
            ...parsed,
            fullName: isDemoIdentity ? '' : parsed.fullName || '',
            phone: isDemoIdentity ? '' : parsed.phone || '',
            oopsCoins:
              isDemoIdentity && parsed.oopsCoins === 100
                ? 25
                : typeof parsed.oopsCoins === 'number'
                  ? parsed.oopsCoins
                  : 25,
            addresses: cleanAddresses,
            selectedAddressId: cleanAddresses.some((a) => a.id === parsed.selectedAddressId)
              ? parsed.selectedAddressId
              : cleanAddresses[0]?.id,
          };
          window.localStorage.setItem(STORAGE_KEYS.userProfile, JSON.stringify(cleanedProfile));
        }
      } catch {
        window.localStorage.removeItem(STORAGE_KEYS.userProfile);
      }
    }

    window.localStorage.setItem('kartoops_clean_v3', '1');
  } catch {
    // ignore storage access issues
  }
}

export default function App() {
  useMemo(() => {
    runOneTimeCleanStoreMigration();
    return true;
  }, []);

  const [corruptStorageKeys, setCorruptStorageKeys] = useState<string[]>(() => {
    const detected: string[] = [];
    safeReadStorage(STORAGE_KEYS.config, SEED_APP_CONFIG, detected);
    safeReadStorage(STORAGE_KEYS.products, SEED_PRODUCTS, detected);
    safeReadStorage(STORAGE_KEYS.orders, SEED_ORDERS, detected);
    safeReadStorage(STORAGE_KEYS.wishlist, [], detected);
    return detected;
  });
  const [runtimeErrors, setRuntimeErrors] = useState<string[]>([]);

  const [activeSection, setActiveSection] = useState<AppSection>('store');
  const [darkMode, setDarkMode] = useState<boolean>(() =>
    safeReadStorage<boolean>(STORAGE_KEYS.darkMode, false),
  );

  // Persistent Auth & Kiosk state (stays logged in across reloads until explicit Log Out)
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [verifiedPhone, setVerifiedPhone] = useState<string | null>(() =>
    safeReadStorage<string | null>(STORAGE_KEYS.phone, null),
  );
  const [persistentAccount, setPersistentAccount] = useState<PersistentAccountSession | null>(() =>
    safeReadStorage<PersistentAccountSession | null>(STORAGE_KEYS.account, null),
  );
  const [kioskSession, setKioskSession] = useState<KioskSession>(() =>
    safeReadStorage<KioskSession>(STORAGE_KEYS.kiosk, EMPTY_KIOSK),
  );

  // Modals & Drawers — Mandatory first-visit Sign-Up gate when not logged in
  const [cartOpen, setCartOpen] = useState(false);
  const [authInitialView, setAuthInitialView] = useState<'signup' | 'signin'>('signup');
  const [authOpen, setAuthOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const autostart = new URLSearchParams(window.location.search).get('autostart') === '1';
    if (autostart) return false;
    const savedAcct = safeReadStorage<PersistentAccountSession | null>(STORAGE_KEYS.account, null);
    const savedPhone = safeReadStorage<string | null>(STORAGE_KEYS.phone, null);
    return !savedAcct && !savedPhone;
  });
  const [quickInspectProductId, setQuickInspectProductId] = useState<string | null>(null);

  // Domain State
  const [appConfig, setAppConfig] = useState<AppConfig>(() => ({
    ...SEED_APP_CONFIG,
    ...safeReadStorage<Partial<AppConfig>>(STORAGE_KEYS.config, {}),
  }));
  const [products, setProducts] = useState<Product[]>(() =>
    safeReadStorage<Product[]>(STORAGE_KEYS.products, SEED_PRODUCTS),
  );
  const [giftCards, setGiftCards] = useState<GiftCardPack[]>(() =>
    safeReadStorage<GiftCardPack[]>(STORAGE_KEYS.giftCards, SEED_GIFT_CARDS),
  );
  const [coupons, setCoupons] = useState<PromoCoupon[]>(() =>
    safeReadStorage<PromoCoupon[]>(STORAGE_KEYS.coupons, SEED_COUPONS),
  );
  const [userProfile, setUserProfile] = useState<UserProfile>(() =>
    safeReadStorage<UserProfile>(STORAGE_KEYS.userProfile, SEED_USER_PROFILE),
  );
  const [restockRequests, setRestockRequests] = useState<RestockRequest[]>(() =>
    safeReadStorage<RestockRequest[]>(STORAGE_KEYS.restockAlerts, []),
  );
  const [priceDropAlerts, setPriceDropAlerts] = useState<PriceDropAlert[]>(() =>
    safeReadStorage<PriceDropAlert[]>(STORAGE_KEYS.priceAlerts, []),
  );
  const [projects, setProjects] = useState<Project[]>(() =>
    safeReadStorage<Project[]>(STORAGE_KEYS.projects, SEED_PROJECTS),
  );
  const [tasks, setTasks] = useState<ProjectTask[]>(SEED_TASKS);
  const [orders, setOrders] = useState<Order[]>(() =>
    safeReadStorage<Order[]>(STORAGE_KEYS.orders, SEED_ORDERS),
  );
  const [transactions, setTransactions] = useState<Transaction[]>(SEED_TRANSACTIONS);
  const [supportMessages, setSupportMessages] = useState<SupportMessage[]>(SEED_SUPPORT_MESSAGES);
  const [notifications, setNotifications] = useState<AppNotification[]>(SEED_NOTIFICATIONS);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [searchQuery, setSearchQuery] = useState(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('q') || '';
  });
  const [selectedCategory, setSelectedCategory] = useState<ProductCategory | 'All'>(() => {
    if (typeof window === 'undefined') return 'All';
    const rawCat = new URLSearchParams(window.location.search).get('category') || 'All';
    return (['All', ...ALL_PRODUCT_CATEGORIES] as string[]).includes(rawCat)
      ? (rawCat as ProductCategory | 'All')
      : 'All';
  });
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const [supportPrefill, setSupportPrefill] = useState<string>('');
  const [wishlistIds, setWishlistIds] = useState<string[]>(() =>
    safeReadStorage<string[]>(STORAGE_KEYS.wishlist, []),
  );

  // Push Notification state
  const [pushPermission, setPushPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported',
  );
  const [toastAlert, setToastAlert] = useState<{ title: string; message: string } | null>(null);

  const isShopperLoggedIn = Boolean(firebaseUser || persistentAccount || verifiedPhone);
  const effectiveEmail = firebaseUser?.email || persistentAccount?.email || null;
  const effectiveDisplayName =
    firebaseUser?.displayName ||
    persistentAccount?.displayName ||
    (isShopperLoggedIn ? userProfile.fullName : null) ||
    null;

  const encryptionKey = firebaseUser
    ? `kartoops-e2ee-${firebaseUser.uid}`
    : persistentAccount
      ? `kartoops-e2ee-${persistentAccount.email || persistentAccount.phone}`
      : 'kartoops-e2ee-preview-vault';

  const isBootstrappedAdmin =
    Boolean(firebaseUser?.emailVerified) &&
    firebaseUser?.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

  // Persist domain & session state cleanly to localStorage
  useEffect(() => safeWriteStorage(STORAGE_KEYS.darkMode, darkMode), [darkMode]);
  useEffect(() => safeWriteStorage(STORAGE_KEYS.phone, verifiedPhone), [verifiedPhone]);
  useEffect(() => safeWriteStorage(STORAGE_KEYS.account, persistentAccount), [persistentAccount]);
  useEffect(() => safeWriteStorage(STORAGE_KEYS.kiosk, kioskSession), [kioskSession]);
  useEffect(() => safeWriteStorage(STORAGE_KEYS.config, appConfig), [appConfig]);
  useEffect(() => safeWriteStorage(STORAGE_KEYS.products, products), [products]);
  useEffect(() => safeWriteStorage(STORAGE_KEYS.giftCards, giftCards), [giftCards]);
  useEffect(() => safeWriteStorage(STORAGE_KEYS.coupons, coupons), [coupons]);
  useEffect(() => safeWriteStorage(STORAGE_KEYS.userProfile, userProfile), [userProfile]);
  useEffect(() => safeWriteStorage(STORAGE_KEYS.restockAlerts, restockRequests), [restockRequests]);
  useEffect(() => safeWriteStorage(STORAGE_KEYS.priceAlerts, priceDropAlerts), [priceDropAlerts]);
  useEffect(() => safeWriteStorage(STORAGE_KEYS.projects, projects), [projects]);
  useEffect(() => safeWriteStorage(STORAGE_KEYS.orders, orders), [orders]);

  // Global runtime error capture for Auto Glitch Detector
  useEffect(() => {
    const onError = (ev: ErrorEvent) => {
      if (ev.message) {
        setRuntimeErrors((prev) => [ev.message, ...prev].slice(0, 10));
      }
    };
    const onUnhandled = (ev: PromiseRejectionEvent) => {
      const msg =
        ev.reason instanceof Error ? ev.reason.message : String(ev.reason || 'Promise error');
      setRuntimeErrors((prev) => [msg, ...prev].slice(0, 10));
    };
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onUnhandled);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onUnhandled);
    };
  }, []);

  // Validate persisted Kiosk session silently
  useEffect(() => {
    if (!kioskSession.authenticated || !kioskSession.token) return;
    fetch('/api/kiosk/session', {
      headers: { Authorization: `Bearer ${kioskSession.token}` },
    })
      .then((r) => {
        if (r.status === 401) {
          setKioskSession(EMPTY_KIOSK);
        }
      })
      .catch(() => {});
  }, [kioskSession.authenticated, kioskSession.token]);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [darkMode]);

  // Firebase Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user?.email) {
        setAuthOpen(false);
        setPersistentAccount((prev) => ({
          email: user.email!,
          displayName: user.displayName || prev?.displayName || user.email!.split('@')[0],
          provider: 'google',
          token: prev?.token || null,
          signedInAt: prev?.signedInAt || new Date().toISOString(),
        }));
      }
    });
    return () => unsubscribe();
  }, []);

  // Public Storefront Catalog & Config
  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;
    const hasLocalConfig =
      typeof window !== 'undefined' && Boolean(window.localStorage.getItem(STORAGE_KEYS.config));
    const hasLocalProducts =
      typeof window !== 'undefined' && Boolean(window.localStorage.getItem(STORAGE_KEYS.products));

    const loadPublicStorefront = async () => {
      if (!hasLocalProducts) {
        try {
          const prodSnap = await getDocs(
            query(collection(db, 'products'), where('published', '==', true)),
          );
          if (!cancelled && !prodSnap.empty) {
            setProducts(prodSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as Product));
          }
        } catch {
          // Retain seed catalog
        }
      }

      if (!hasLocalConfig) {
        try {
          const cfgSnap = await getDoc(doc(db, 'appConfig', 'storefront'));
          if (!cancelled && cfgSnap.exists()) {
            const data = cfgSnap.data() as Partial<AppConfig>;
            setAppConfig((prev) => ({
              ...prev,
              brandName: data.brandName || prev.brandName,
              announcement: data.announcement || prev.announcement,
              heroBadge: data.heroBadge || prev.heroBadge,
              heroHeadline: data.heroHeadline || prev.heroHeadline,
              heroSubcopy: data.heroSubcopy || prev.heroSubcopy,
              primaryCtaLabel: data.primaryCtaLabel || prev.primaryCtaLabel,
              accentColor: data.accentColor || prev.accentColor,
              footerNote: data.footerNote || prev.footerNote,
              freeShippingThreshold:
                typeof data.freeShippingThreshold === 'number'
                  ? data.freeShippingThreshold
                  : prev.freeShippingThreshold,
            }));
          }
        } catch {
          // Retain default storefront config
        }
      }
    };

    void loadPublicStorefront();
    return () => {
      cancelled = true;
    };
  }, [authReady]);

  // Firestore listeners (authenticated user)
  useEffect(() => {
    if (!authReady || !firebaseUser) return;

    const uid = firebaseUser.uid;
    const unsubs: (() => void)[] = [];

    void setDoc(
      doc(db, 'users', uid),
      {
        displayName: firebaseUser.displayName || 'KartoOps Member',
        accountType: 'civilian',
        phoneVerified: Boolean(verifiedPhone),
        pushEnabled: pushPermission === 'granted',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    ).catch(() => {});

    const ordersQuery = isBootstrappedAdmin
      ? query(collection(db, 'orders'))
      : query(collection(db, 'orders'), where('ownerId', '==', uid));
    unsubs.push(
      onSnapshot(
        ordersQuery,
        (snap) => {
          if (!snap.empty) {
            setOrders(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Order));
          }
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'orders'),
      ),
    );

    const txnQuery = query(collection(db, 'transactions'), where('ownerId', '==', uid));
    unsubs.push(
      onSnapshot(
        txnQuery,
        (snap) => {
          if (!snap.empty) {
            setTransactions(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Transaction));
          }
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'transactions'),
      ),
    );

    const projQuery = query(collection(db, 'projects'), where('ownerId', '==', uid));
    unsubs.push(
      onSnapshot(
        projQuery,
        (snap) => {
          if (!snap.empty) {
            setProjects(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Project));
          }
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'projects'),
      ),
    );

    return () => {
      for (const unsub of unsubs) unsub();
    };
  }, [authReady, firebaseUser, isBootstrappedAdmin, pushPermission, verifiedPhone]);

  const dispatchPushNotification = useCallback(
    (title: string, message: string, category: AppNotification['category']) => {
      const nowIso = new Date().toISOString();
      const newNotif: AppNotification = {
        id: `notif-${Date.now()}`,
        ownerId: firebaseUser?.uid || 'demo-user',
        title,
        message,
        category,
        read: false,
        createdAt: nowIso,
      };
      setNotifications((prev) => [newNotif, ...prev]);
      setToastAlert({ title, message });
      setTimeout(() => {
        setToastAlert((current) => (current?.title === title ? null : current));
      }, 4500);

      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification(title, { body: message, icon: '/pwa-192x192.png' });
        } catch {
          // ignore
        }
      }

      if (firebaseUser) {
        void setDoc(doc(db, 'notifications', newNotif.id), {
          ownerId: firebaseUser.uid,
          title: title.slice(0, 120),
          message: message.slice(0, 300),
          category,
          read: false,
          createdAt: serverTimestamp(),
        }).catch((err) => handleFirestoreError(err, OperationType.CREATE, 'notifications'));
      }
    },
    [firebaseUser],
  );

  const handleEnablePush = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPushPermission('unsupported');
      dispatchPushNotification(
        'In-App Push Feed Active',
        'Order updates and rewards appear in your live alert feed.',
        'Security',
      );
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setPushPermission(result);
      dispatchPushNotification(
        'Push Notifications Enabled',
        'Real-time updates for packing, shipping & Oops Coins enabled.',
        'Order',
      );
    } catch {
      setPushPermission('denied');
    }
  };

  // Profile, Address & Daily Oops Coins Handlers
  const handleAddAddress = (addr: Omit<AddressEntry, 'id'>) => {
    const newEntry: AddressEntry = { ...addr, id: `addr-${Date.now()}` };
    setUserProfile((prev) => ({
      ...prev,
      addresses: [newEntry, ...prev.addresses],
      selectedAddressId: newEntry.id,
    }));
  };

  const handleSelectAddress = (id: string) => {
    setUserProfile((prev) => ({ ...prev, selectedAddressId: id }));
  };

  const handleClaimDailyCoins = (): { claimed: boolean; message: string } => {
    const now = Date.now();
    const last = userProfile.lastDailyClaimAt ? Date.parse(userProfile.lastDailyClaimAt) : 0;
    if (last && now - last < 24 * 60 * 60 * 1000) {
      return {
        claimed: false,
        message: 'Daily +0.50 KartoOps Coin already claimed today! Come back tomorrow.',
      };
    }
    setUserProfile((prev) => ({
      ...prev,
      oopsCoins: Number((prev.oopsCoins + 0.5).toFixed(2)),
      lastDailyClaimAt: new Date(now).toISOString(),
    }));
    return {
      claimed: true,
      message: '🎉 +0.50 KartoOps Coin added to your wallet!',
    };
  };

  // Cart & Checkout handlers
  const handleAddToCart = (product: Product, selectedSize?: string) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id
            ? {
                ...item,
                quantity: Math.min(product.stock, item.quantity + 1),
                selectedSize: selectedSize || item.selectedSize,
              }
            : item,
        );
      }
      return [...prev, { product, quantity: 1, selectedSize }];
    });
    setCartOpen(true);
  };

  const handleAddBundleToCart = (items: Product[]) => {
    setCart((prev) => {
      const next = [...prev];
      for (const prod of items) {
        const idx = next.findIndex((i) => i.product.id === prod.id);
        if (idx >= 0) {
          next[idx] = { ...next[idx], quantity: Math.min(prod.stock, next[idx].quantity + 1) };
        } else {
          next.push({ product: prod, quantity: 1 });
        }
      }
      return next;
    });
    setCartOpen(true);
  };

  const handleBuyNow = (product: Product, selectedSize?: string) => {
    setCart([{ product, quantity: 1, selectedSize }]);
    setCartOpen(true);
  };

  const handleUpdateQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.product.id === productId
            ? { ...item, quantity: item.quantity + delta }
            : item,
        )
        .filter((item) => item.quantity > 0),
    );
  };

  const handleRemoveCartItem = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const handleOrderCompleted = (payload: {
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
  }): string => {
    const orderNum = `KRT-${Math.floor(1050 + Math.random() * 8900)}`;
    const nowIso = new Date().toISOString();
    const orderId = `ord-${Date.now()}`;
    const txnId = `txn-${Date.now()}`;
    const ownerId = firebaseUser?.uid || 'demo-user';
    const itemCount = payload.items.reduce((acc, i) => acc + i.quantity, 0);
    const initialEtaLabel = 'Order Confirmed! Thank You — Ready for Admin Dispatch';

    const newOrder: Order = {
      id: orderId,
      ownerId,
      orderNumber: orderNum,
      totalAmount: payload.totalAmount,
      itemCount,
      itemsSummary: payload.plainSummary,
      paymentMethod: payload.paymentMethod,
      paymentStatus: payload.paymentStatus,
      deliveryStatus: 'Order Placed',
      encryptedPii: payload.encryptedPii,
      etaLabel: initialEtaLabel,
      mfaVerified: true,
      utrNumber: payload.utrNumber,
      couponApplied: payload.couponApplied,
      oopsCoinsUsed: payload.oopsCoinsUsed,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const newTxn: Transaction = {
      id: txnId,
      ownerId,
      referenceId: payload.referenceId,
      orderNumber: orderNum,
      amount: payload.totalAmount,
      method: payload.paymentMethod,
      status: payload.paymentStatus === 'Paid' ? 'Settled' : 'Pending COD',
      encryptedReceiptMeta: payload.encryptedReceiptMeta,
      createdAt: nowIso,
    };

    setOrders((prev) => [newOrder, ...prev]);
    setTransactions((prev) => [newTxn, ...prev]);
    setProducts((prev) =>
      prev.map((prod) => {
        const ordered = payload.items.find((i) => i.product.id === prod.id);
        return ordered ? { ...prod, stock: Math.max(0, prod.stock - ordered.quantity) } : prod;
      }),
    );

    // Deduct redeemed coins and award +10 KartoOps Coins for confirmed order
    setUserProfile((prev) => ({
      ...prev,
      oopsCoins: Number(
        (Math.max(0, prev.oopsCoins - (payload.oopsCoinsUsed || 0)) + 10).toFixed(2),
      ),
    }));
    setCart([]);

    dispatchPushNotification(
      `Order ${orderNum} Confirmed! (+10 KartoOps Coins)`,
      `${payload.paymentMethod} (${payload.referenceId}) verified. Be with us, Deal with us!`,
      'Order',
    );

    const recipientEmail = (payload.customerEmail || effectiveEmail || '').trim();
    if (recipientEmail) {
      void sendOrderConfirmationEmail({
        email: recipientEmail,
        customerName: payload.customerName || effectiveDisplayName || 'KartoOps Customer',
        orderNumber: orderNum,
        itemsSummary: payload.plainSummary,
        totalAmount: payload.totalAmount,
        paymentMethod: payload.paymentMethod,
        deliveryAddress: payload.deliveryAddressSummary,
      }).then((res) => {
        if (res.sent) {
          dispatchPushNotification(
            `Order Email Sent (${orderNum})`,
            `Order confirmation dispatched to ${res.email}.`,
            'Order',
          );
        }
      });
    }

    if (firebaseUser) {
      void setDoc(doc(db, 'orders', orderId), {
        ownerId: firebaseUser.uid,
        orderNumber: orderNum,
        totalAmount: payload.totalAmount,
        itemCount,
        itemsSummary: payload.plainSummary,
        paymentMethod: payload.paymentMethod,
        paymentStatus: payload.paymentStatus,
        deliveryStatus: 'Order Placed',
        encryptedPii: payload.encryptedPii,
        etaLabel: initialEtaLabel,
        mfaVerified: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.CREATE, `orders/${orderId}`));

      void setDoc(doc(db, 'transactions', txnId), {
        ownerId: firebaseUser.uid,
        referenceId: payload.referenceId,
        orderNumber: orderNum,
        amount: payload.totalAmount,
        method: payload.paymentMethod,
        status: payload.paymentStatus === 'Paid' ? 'Settled' : 'Pending COD',
        encryptedReceiptMeta: payload.encryptedReceiptMeta,
        createdAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.CREATE, `transactions/${txnId}`));
    }

    return orderNum;
  };

  const handleGiftCardPurchased = (payload: {
    pack: GiftCardPack;
    finalAmount: number;
    oopsCoinsUsed: number;
    deliveryTarget: string;
    bgmiPlayerId?: string;
    bgmiCharName?: string;
    orderNumber: string;
  }) => {
    const nowIso = new Date().toISOString();
    const orderId = `ord-gc-${Date.now()}`;
    const summaryText = `${payload.pack.brand}: ${payload.pack.title} -> ${payload.deliveryTarget}`;
    const newOrder: Order = {
      id: orderId,
      ownerId: firebaseUser?.uid || 'demo-user',
      orderNumber: payload.orderNumber,
      totalAmount: payload.finalAmount,
      itemCount: 1,
      itemsSummary: summaryText,
      paymentMethod: 'UPI',
      paymentStatus: 'Paid',
      deliveryStatus: 'Order Placed',
      encryptedPii: '',
      etaLabel: 'Instant Digital Code Delivery in Progress',
      mfaVerified: true,
      oopsCoinsUsed: payload.oopsCoinsUsed,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setOrders((prev) => [newOrder, ...prev]);
    setUserProfile((prev) => ({
      ...prev,
      oopsCoins: Number((Math.max(0, prev.oopsCoins - payload.oopsCoinsUsed) + 10).toFixed(2)),
    }));
    dispatchPushNotification(
      `Gift Card Order ${payload.orderNumber} Confirmed!`,
      `Instant digital delivery queued for ${payload.deliveryTarget}. +10 KartoOps Coins added!`,
      'Order',
    );

    const targetIsEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.deliveryTarget.trim());
    const recipientEmail = targetIsEmail
      ? payload.deliveryTarget.trim()
      : (effectiveEmail || '').trim();
    if (recipientEmail) {
      void sendOrderConfirmationEmail({
        email: recipientEmail,
        customerName: effectiveDisplayName || 'KartoOps Gamer',
        orderNumber: payload.orderNumber,
        itemsSummary: summaryText,
        totalAmount: payload.finalAmount,
        paymentMethod: 'UPI (Digital Gift Card)',
        deliveryAddress: `Digital Delivery -> ${payload.deliveryTarget}`,
      });
    }
  };

  const handleWhatsAppQuickOrder = (payload: {
    product: Product;
    size?: string;
    fullName: string;
    phone: string;
    address: string;
    postalCode: string;
  }): string => {
    const orderNumber = `WA-${Math.floor(10000 + Math.random() * 89999)}`;
    const nowIso = new Date().toISOString();
    const itemsSummary = `${payload.product.name}${payload.size ? ` (${payload.size})` : ''} × 1`;
    const newOrder: Order = {
      id: `ord-wa-${Date.now()}`,
      ownerId: firebaseUser?.uid || 'demo-user',
      orderNumber,
      totalAmount: payload.product.price,
      itemCount: 1,
      itemsSummary,
      paymentMethod: 'UPI',
      paymentStatus: 'Authorized',
      deliveryStatus: 'Order Placed',
      encryptedPii: '',
      etaLabel: 'WhatsApp Quick Order — Ready for Dispatch',
      mfaVerified: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setOrders((prev) => [newOrder, ...prev]);
    setUserProfile((prev) => ({
      ...prev,
      oopsCoins: Number((prev.oopsCoins + 10).toFixed(2)),
    }));
    dispatchPushNotification(
      `WhatsApp Order ${orderNumber} Created!`,
      `${payload.product.name} confirmed for ${payload.fullName}. +10 KartoOps Coins earned!`,
      'Order',
    );

    if (effectiveEmail) {
      void sendOrderConfirmationEmail({
        email: effectiveEmail,
        customerName: payload.fullName,
        orderNumber,
        itemsSummary,
        totalAmount: payload.product.price,
        paymentMethod: 'WhatsApp UPI Quick Order',
        deliveryAddress: `${payload.address} - ${payload.postalCode}`,
      });
    }
    return orderNumber;
  };

  const handleSubmitReview = (productId: string, review: ProductReview) => {
    setProducts((prev) =>
      prev.map((prod) => {
        if (prod.id !== productId) return prod;
        const nextReviews = [review, ...(prod.reviews || [])];
        const avg =
          nextReviews.reduce((acc, r) => acc + r.rating, 0) / nextReviews.length;
        return {
          ...prod,
          reviews: nextReviews,
          rating: Number(avg.toFixed(1)),
          updatedAt: new Date().toISOString(),
        };
      }),
    );
  };

  // Project Management handlers
  const handleCreateProject = (input: {
    title: string;
    client: string;
    budget: number;
    dueDate: string;
  }) => {
    const id = `proj-${Date.now()}`;
    const nowIso = new Date().toISOString();
    const ownerId = firebaseUser?.uid || 'demo-user';
    const nextProj: Project = {
      id,
      title: input.title,
      client: input.client,
      status: 'Active',
      budget: input.budget,
      spent: 0,
      progress: 0,
      dueDate: input.dueDate,
      ownerId,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setProjects((prev) => [nextProj, ...prev]);
  };

  const handleUpdateProjectStatus = (projectId: string, status: ProjectStatus) => {
    const progress =
      status === 'Completed' ? 100 : status === 'Review' ? 85 : status === 'Active' ? 50 : 15;
    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId ? { ...p, status, progress, updatedAt: new Date().toISOString() } : p,
      ),
    );
  };

  const handleCreateTask = (input: {
    projectId: string;
    title: string;
    assignee: string;
    priority: TaskPriority;
  }) => {
    const id = `task-${Date.now()}`;
    const nowIso = new Date().toISOString();
    const nextTask: ProjectTask = {
      id,
      projectId: input.projectId,
      title: input.title,
      assignee: input.assignee,
      priority: input.priority,
      status: 'Todo',
      ownerId: firebaseUser?.uid || 'demo-user',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setTasks((prev) => [nextTask, ...prev]);
  };

  const handleToggleTaskStatus = (taskId: string) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? { ...t, status: NEXT_TASK_STATUS[t.status], updatedAt: new Date().toISOString() }
          : t,
      ),
    );
  };

  const handleDeleteTask = (taskId: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
  };

  // Support & Discord handlers
  const handleSendSupportMessage = (body: string, relayedToDiscord: boolean, botReply?: string) => {
    const nowIso = new Date().toISOString();
    const ownerId = firebaseUser?.uid || 'demo-user';
    const customerMsg: SupportMessage = {
      id: `msg-${Date.now()}`,
      ownerId,
      senderName: effectiveDisplayName || 'Customer',
      senderRole: 'customer',
      body,
      relayedToDiscord,
      createdAt: nowIso,
    };

    const nextList: SupportMessage[] = [customerMsg];
    if (botReply) {
      nextList.push({
        id: `msg-bot-${Date.now() + 1}`,
        ownerId,
        senderName: relayedToDiscord ? 'Discord Bridge' : 'KartoOps Support',
        senderRole: relayedToDiscord ? 'discord-bot' : 'support',
        body: botReply,
        relayedToDiscord,
        createdAt: new Date(Date.now() + 250).toISOString(),
      });
    }
    setSupportMessages((prev) => [...prev, ...nextList]);
  };

  // Admin Inventory & Gift Card handlers
  const handleAddProduct = (input: {
    name: string;
    brand: string;
    category: ProductCategory;
    price: number;
    stock: number;
    description: string;
    highlightBadge?: HighlightBadge;
    highlights?: string[];
  }) => {
    const id = `prod-${Date.now()}`;
    const nowIso = new Date().toISOString();
    const created: Product = {
      id,
      name: input.name,
      brand: input.brand,
      category: input.category,
      price: input.price,
      stock: input.stock,
      rating: 4.8,
      description: input.description,
      highlightBadge: input.highlightBadge || 'None',
      highlights: input.highlights,
      published: true,
      createdBy: firebaseUser?.uid || kioskSession.operatorName || 'kiosk-admin',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setProducts((prev) => [created, ...prev]);
    dispatchPushNotification('Inventory Published', `${input.name} added to catalog.`, 'Project');
  };

  const handleUpdateProduct = (productId: string, patch: Partial<Product>) => {
    setProducts((prev) =>
      prev.map((p) =>
        p.id === productId ? { ...p, ...patch, updatedAt: new Date().toISOString() } : p,
      ),
    );
  };

  const handleUpdateProductStock = (productId: string, stock: number) => {
    setProducts((prev) => prev.map((p) => (p.id === productId ? { ...p, stock } : p)));
    if (isBootstrappedAdmin && firebaseUser) {
      void updateDoc(doc(db, 'products', productId), {
        stock,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  };

  const handleDeleteProduct = (productId: string) => {
    setProducts((prev) => prev.filter((p) => p.id !== productId));
    if (isBootstrappedAdmin && firebaseUser) {
      void deleteDoc(doc(db, 'products', productId)).catch(() => {});
    }
  };

  const handleUpdateAppConfig = (next: AppConfig) => {
    const normalized: AppConfig = {
      ...next,
      footerNote: (next.footerNote || '').slice(0, 140),
    };
    setAppConfig(normalized);
    if (isBootstrappedAdmin && firebaseUser) {
      // Strictly write only keys permitted by firestore.rules isValidAppConfig()
      void setDoc(doc(db, 'appConfig', 'storefront'), {
        brandName: normalized.brandName.slice(0, 40),
        announcement: normalized.announcement.slice(0, 160),
        heroBadge: normalized.heroBadge.slice(0, 80),
        heroHeadline: normalized.heroHeadline.slice(0, 120),
        heroSubcopy: normalized.heroSubcopy.slice(0, 240),
        primaryCtaLabel: normalized.primaryCtaLabel.slice(0, 40),
        accentColor: normalized.accentColor,
        footerNote: normalized.footerNote.slice(0, 140),
        freeShippingThreshold: normalized.freeShippingThreshold,
        updatedBy: firebaseUser.uid,
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, 'appConfig/storefront'));
    }
  };

  const handleUpdateOrder = (
    orderId: string,
    patch: {
      deliveryStatus?: DeliveryStatus;
      etaLabel?: string;
      paymentStatus?: PaymentStatus;
    },
  ) => {
    const target = orders.find((o) => o.id === orderId);
    if (!target) return;

    const nextStatus = patch.deliveryStatus ?? target.deliveryStatus;
    const defaultEtaForStage =
      patch.deliveryStatus && !patch.etaLabel
        ? patch.deliveryStatus === 'Delivered'
          ? 'Delivered successfully'
          : patch.deliveryStatus === 'Out for Delivery'
            ? 'Courier out for final delivery today'
            : patch.deliveryStatus === 'Order Placed'
              ? 'Order Confirmed — Ready for Admin'
              : `Status updated: ${patch.deliveryStatus}`
        : target.etaLabel;
    const nextEta = (patch.etaLabel ?? defaultEtaForStage).slice(0, 64);
    const nextPayment =
      patch.paymentStatus ?? (nextStatus === 'Delivered' ? 'Paid' : target.paymentStatus);

    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              deliveryStatus: nextStatus,
              etaLabel: nextEta,
              paymentStatus: nextPayment,
              updatedAt: new Date().toISOString(),
            }
          : o,
      ),
    );

    dispatchPushNotification(
      `Order ${target.orderNumber}: ${nextStatus}`,
      `${nextEta} · Payment: ${nextPayment}`,
      'Order',
    );
  };

  const diagnosticsReport = useMemo(
    () =>
      scanAppHealth({
        appConfig,
        products,
        orders,
        projects,
        giftCards,
        runtimeErrors,
        corruptStorageKeys,
      }),
    [appConfig, products, orders, projects, giftCards, runtimeErrors, corruptStorageKeys],
  );

  const handleRunAutoRepair = useCallback((): string[] => {
    const repaired = applyDiagnosticRepairs({
      appConfig,
      products,
      orders,
      projects,
      giftCards,
      runtimeErrors,
      corruptStorageKeys,
    });
    if (repaired.fixes.length > 0) {
      setAppConfig(repaired.appConfig);
      setProducts(repaired.products);
      setOrders(repaired.orders);
      setProjects(repaired.projects);
      if (repaired.giftCards) setGiftCards(repaired.giftCards);
      if (typeof window !== 'undefined') {
        for (const badKey of corruptStorageKeys) {
          window.localStorage.removeItem(badKey);
        }
      }
      setCorruptStorageKeys([]);
      setRuntimeErrors([]);
      dispatchPushNotification(
        'App Auto-Fix Completed',
        `Automatically repaired ${repaired.fixes.length} glitch(es).`,
        'Security',
      );
    }
    return repaired.fixes;
  }, [appConfig, products, orders, projects, giftCards, runtimeErrors, corruptStorageKeys, dispatchPushNotification]);

  const handleApplyAiPlan = (plan: AiEditPlan): string[] => {
    const changes: string[] = [];

    if (plan.runAutoRepair) {
      const repairFixes = handleRunAutoRepair();
      changes.push(
        ...(repairFixes.length > 0
          ? repairFixes.map((f) => `Auto-Fix: ${f}`)
          : ['Auto-Fix Scan: All store systems healthy.']),
      );
    }

    if (plan.configUpdates) {
      const { darkMode: nextDark, ...cfgFields } = plan.configUpdates;
      if (typeof nextDark === 'boolean') {
        setDarkMode(nextDark);
        changes.push(`Theme switched to ${nextDark ? 'Dark Mode' : 'Light Mode'}`);
      }
      if (Object.keys(cfgFields).length > 0) {
        const merged: AppConfig = {
          ...appConfig,
          ...cfgFields,
          footerNote: (cfgFields.footerNote ?? appConfig.footerNote).slice(0, 140),
        };
        handleUpdateAppConfig(merged);
        if (cfgFields.themePreset) changes.push(`Theme Preset -> ${cfgFields.themePreset}`);
        if (cfgFields.customBannerHtml) changes.push('Custom HTML Promotional Banner injected live');
        if (cfgFields.brandName) changes.push(`Brand -> ${cfgFields.brandName}`);
        if (cfgFields.accentColor) changes.push(`Accent Color -> ${cfgFields.accentColor}`);
        if (cfgFields.heroHeadline) changes.push(`Hero Headline -> "${cfgFields.heroHeadline}"`);
        if (cfgFields.razorpayKeyId) changes.push(`Razorpay Key updated`);
        if (cfgFields.storeUpiId) changes.push(`Store UPI -> ${cfgFields.storeUpiId}`);
      }
    }

    if (plan.giftCardUpdates) {
      const { brand = 'ALL', discountPercent, priceDelta, inStock } = plan.giftCardUpdates;
      setGiftCards((prev) =>
        prev.map((gc) => {
          if (brand !== 'ALL' && gc.brand !== brand) return gc;
          let nextPrice = gc.price;
          if (typeof discountPercent === 'number' && discountPercent > 0) {
            const base = gc.originalPrice || gc.price;
            nextPrice = Math.max(1, Math.round(base * (1 - discountPercent / 100)));
          } else if (typeof priceDelta === 'number') {
            nextPrice = Math.max(1, gc.price + priceDelta);
          }
          return {
            ...gc,
            price: nextPrice,
            tag: typeof discountPercent === 'number' ? `${discountPercent}% OFF` : gc.tag,
            inStock: typeof inStock === 'boolean' ? inStock : gc.inStock,
          };
        }),
      );
      changes.push(`Updated ${brand} Gift Card packs`);
    }

    if (plan.addCoupon) {
      setCoupons((prev) => [
        plan.addCoupon!,
        ...prev.filter((c) => c.code.toUpperCase() !== plan.addCoupon!.code.toUpperCase()),
      ]);
      changes.push(`Added Promo Coupon ${plan.addCoupon.code}`);
    }

    if (typeof plan.oopsCoinsBonus === 'number' && plan.oopsCoinsBonus > 0) {
      setUserProfile((prev) => ({
        ...prev,
        oopsCoins: prev.oopsCoins + plan.oopsCoinsBonus!,
      }));
      changes.push(`Credited +${plan.oopsCoinsBonus} Bonus Oops Coins to Wallet`);
    }

    const toAddList = [
      ...(plan.addProduct ? [plan.addProduct] : []),
      ...(plan.addProducts || []),
    ];
    for (const item of toAddList) {
      handleAddProduct({
        name: item.name,
        brand: item.brand || 'Karto Studio',
        category: item.category,
        price: item.price,
        stock: item.stock ?? 20,
        description: item.description || 'Curated KartoOps item added via Admin AI.',
        highlightBadge: item.highlightBadge || 'None',
      });
      changes.push(`Added SKU: ${item.name} (₹${item.price})`);
    }

    if (plan.updateProducts && plan.updateProducts.length > 0) {
      const updateMap = new Map(plan.updateProducts.map((u) => [u.id, u]));
      setProducts((prev) =>
        prev.map((prod) => {
          const patch = updateMap.get(prod.id);
          return patch ? { ...prod, ...patch, updatedAt: new Date().toISOString() } : prod;
        }),
      );
      changes.push(`Updated ${plan.updateProducts.length} catalog product(s)`);
    }

    if (plan.deleteProductIds && plan.deleteProductIds.length > 0) {
      const delSet = new Set(plan.deleteProductIds);
      setProducts((prev) => prev.filter((p) => !delSet.has(p.id)));
      changes.push(`Deleted ${delSet.size} catalog product(s)`);
    }

    const orderUpdates = [
      ...(plan.updateOrder ? [plan.updateOrder] : []),
      ...(plan.updateOrders || []),
    ];
    for (const ou of orderUpdates) {
      const targetOrder = orders.find(
        (o) =>
          o.orderNumber.toLowerCase() === ou.orderNumber.toLowerCase() ||
          o.id.toLowerCase() === ou.orderNumber.toLowerCase(),
      );
      if (targetOrder) {
        handleUpdateOrder(targetOrder.id, {
          deliveryStatus: ou.deliveryStatus,
          paymentStatus: ou.paymentStatus,
          etaLabel: ou.etaLabel,
        });
        changes.push(`Order ${targetOrder.orderNumber} updated`);
      }
    }

    if (plan.navigateSection) {
      setActiveSection(plan.navigateSection);
    }

    return changes;
  };

  const handleToggleWishlist = (productId: string) => {
    setWishlistIds((prev) => {
      const next = prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId];
      safeWriteStorage(STORAGE_KEYS.wishlist, next);
      return next;
    });
  };

  const handleEmailSignIn = async (
    email: string,
    displayName: string,
    existingToken?: string | null,
    isNewRegistration?: boolean,
  ) => {
    let resolvedEmail = email.trim().toLowerCase();
    let resolvedName = displayName.trim() || resolvedEmail.split('@')[0];
    let resolvedToken = existingToken ?? null;

    if (!resolvedToken) {
      const resp = await fetch('/api/auth/email-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: resolvedEmail, displayName: resolvedName }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        email?: string;
        displayName?: string;
        token?: string;
        error?: string;
      };
      if (!resp.ok || !data.email) {
        throw new Error(data.error || 'Email sign-in failed.');
      }
      resolvedEmail = data.email;
      resolvedName = data.displayName || resolvedName;
      resolvedToken = data.token || null;
    }

    setPersistentAccount({
      email: resolvedEmail,
      displayName: resolvedName,
      provider: 'email',
      token: resolvedToken,
      signedInAt: new Date().toISOString(),
    });
    setUserProfile((prev) => ({
      ...prev,
      email: resolvedEmail,
      fullName: resolvedName || prev.fullName,
      oopsCoins: isNewRegistration ? 25 : prev.oopsCoins,
      lastDailyClaimAt: isNewRegistration ? undefined : prev.lastDailyClaimAt,
    }));
    dispatchPushNotification(
      isNewRegistration ? 'Welcome! +25 KartoOps Coins Credited' : 'Always Logged In Active',
      isNewRegistration
        ? `Account created for ${resolvedEmail} with 25 starter KartoOps Coins!`
        : `${resolvedEmail} signed in permanently until you click Log Out.`,
      'Security',
    );
  };

  const handlePhoneSessionLogin = async (
    proofToken: string,
    displayName: string,
    firebaseIdToken?: string,
    verifiedPhoneStr?: string,
  ) => {
    const useFirebaseRoute = Boolean(firebaseIdToken || !proofToken);
    const resp = await fetch(
      useFirebaseRoute ? '/api/auth/firebase-phone-session' : '/api/auth/phone-session',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          useFirebaseRoute
            ? { firebaseIdToken, phone: verifiedPhoneStr, displayName }
            : { proofToken, displayName },
        ),
      },
    );
    const data = (await resp.json()) as {
      ok?: boolean;
      phone?: string;
      displayName?: string;
      token?: string;
      error?: string;
    };
    if (!resp.ok || !data.phone) {
      throw new Error(data.error || 'Phone session login failed.');
    }
    setVerifiedPhone(data.phone);
    setPersistentAccount({
      email: '',
      phone: data.phone,
      displayName: data.displayName || `Member ${data.phone.slice(-4)}`,
      provider: 'phone',
      token: data.token || null,
      signedInAt: new Date().toISOString(),
    });
    setUserProfile((prev) => ({
      ...prev,
      phone: data.phone!,
      fullName: data.displayName || prev.fullName,
    }));
    dispatchPushNotification(
      'Mobile Verified (Always Logged In)',
      `${data.phone} verified & auto-filled for instant checkout.`,
      'Security',
    );
  };

  const handleGoogleSignIn = async () => {
    const result = await signInWithPopup(auth, googleProvider);
    const fbUser = result.user;
    let backupToken: string | null = null;
    try {
      const idToken = await fbUser.getIdToken();
      const resp = await fetch('/api/auth/email-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: fbUser.email,
          displayName: fbUser.displayName,
          firebaseIdToken: idToken,
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        isAdmin?: boolean;
        token?: string;
        displayName?: string;
      };
      if (resp.ok && data.token) {
        backupToken = data.token;
        if (data.isAdmin) {
          setKioskSession({
            authenticated: true,
            role: 'admin',
            token: data.token,
            operatorName: data.displayName || fbUser.displayName || 'Store Admin',
          });
        }
      }
    } catch {
      // ignore backup failure
    }
    if (fbUser.email) {
      setPersistentAccount({
        email: fbUser.email,
        displayName: fbUser.displayName || fbUser.email.split('@')[0],
        provider: 'google',
        token: backupToken,
        signedInAt: new Date().toISOString(),
      });
    }
    dispatchPushNotification(
      'Gmail Verified (Always Logged In)',
      'Signed in securely with Google.',
      'Security',
    );
  };

  const handleLogoutAll = async () => {
    try {
      await signOut(auth);
    } catch {
      // ignore
    }
    setPersistentAccount(null);
    setKioskSession(EMPTY_KIOSK);
    setVerifiedPhone(null);
    setUserProfile((prev) => ({
      ...prev,
      fullName: '',
      email: '',
      phone: '',
    }));
    safeWriteStorage(STORAGE_KEYS.account, null);
    safeWriteStorage(STORAGE_KEYS.kiosk, null);
    safeWriteStorage(STORAGE_KEYS.phone, null);
    dispatchPushNotification('Logged Out Safely', 'Session signed out. Tap Login anytime to sign back in.', 'Security');
  };

  const openAuthModal = (preferredView?: 'signup' | 'signin') => {
    setAuthInitialView(preferredView || (isShopperLoggedIn ? 'signin' : 'signup'));
    setAuthOpen(true);
  };

  const handleBrowseCatalog = () => {
    setActiveSection('store');
    setTimeout(() => {
      document.getElementById('catalog-grid')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 60);
  };

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const unreadCount = notifications.filter((n) => !n.read).length;
  const selectedAddress =
    userProfile.addresses.find((a) => a.id === userProfile.selectedAddressId) ||
    userProfile.addresses[0] ||
    null;
  const wishlistProducts = useMemo(
    () => products.filter((p) => wishlistIds.includes(p.id)),
    [products, wishlistIds],
  );

  return (
    <div
      data-theme-preset={appConfig.themePreset || 'flipkart-hybrid'}
      className={`min-h-screen pb-20 md:pb-12 ${
        appConfig.themePreset === 'black-gold'
          ? 'bg-slate-950 text-amber-50'
          : 'bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100'
      }`}
    >
      <Navbar
        activeSection={activeSection}
        onNavigate={setActiveSection}
        cartCount={cartCount}
        ordersCount={orders.length}
        wishlistCount={wishlistIds.length}
        oopsCoins={userProfile.oopsCoins}
        avatarDataUrl={userProfile.avatarDataUrl}
        onOpenCart={() => setCartOpen(true)}
        selectedCategory={selectedCategory}
        onSelectCategory={(cat) => {
          setSelectedCategory(cat);
          setShowSavedOnly(false);
          setActiveSection('store');
        }}
        onOpenWishlist={() => {
          setShowSavedOnly(true);
          setActiveSection('store');
        }}
        unreadNotifications={unreadCount}
        userDisplayName={effectiveDisplayName}
        userEmail={effectiveEmail}
        isPhoneVerified={Boolean(verifiedPhone)}
        kioskSession={kioskSession}
        onOpenAuth={(preferredView) => openAuthModal(preferredView)}
        onLogoutAll={() => void handleLogoutAll()}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
        announcement={appConfig.announcement}
        brandName={appConfig.brandName}
        accentColor={appConfig.accentColor}
        themePreset={appConfig.themePreset}
        primaryCtaLabel={appConfig.primaryCtaLabel}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onSearchSubmit={(val) => {
          setSearchQuery(val);
          handleBrowseCatalog();
        }}
        onBrowseCatalog={handleBrowseCatalog}
        searchPlaceholders={appConfig.searchPlaceholders || []}
        products={products}
        onQuickSelectProduct={(prod) => {
          setActiveSection('store');
          setQuickInspectProductId(prod.id);
        }}
        addresses={userProfile.addresses}
        selectedAddressId={userProfile.selectedAddressId}
        onSelectAddress={handleSelectAddress}
        onAddAddress={handleAddAddress}
      />

      <main className="mx-auto max-w-7xl px-3 py-6 sm:px-6 lg:px-8">
        {activeSection === 'projects' && (
          <ProjectsDashboard
            projects={projects}
            tasks={tasks}
            onCreateProject={handleCreateProject}
            onUpdateProjectStatus={handleUpdateProjectStatus}
            onCreateTask={handleCreateTask}
            onToggleTaskStatus={handleToggleTaskStatus}
            onDeleteTask={handleDeleteTask}
          />
        )}

        {activeSection === 'store' && (
          <Storefront
            products={products}
            appConfig={appConfig}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            selectedCategory={selectedCategory}
            onCategoryChange={setSelectedCategory}
            wishlistIds={wishlistIds}
            onToggleWishlist={handleToggleWishlist}
            showSavedOnly={showSavedOnly}
            onToggleSavedOnly={setShowSavedOnly}
            cartCount={cartCount}
            userDisplayName={effectiveDisplayName}
            selectedAddress={selectedAddress}
            quickInspectedProductId={quickInspectProductId}
            onClearQuickInspect={() => setQuickInspectProductId(null)}
            onOpenCart={() => setCartOpen(true)}
            onOpenSupport={() => setActiveSection('support')}
            onOpenGiftCards={() => setActiveSection('gift-cards')}
            onOpenAdmin={() => setActiveSection('admin')}
            onAddToCart={handleAddToCart}
            onAddBundleToCart={handleAddBundleToCart}
            onBuyNow={handleBuyNow}
            onSubmitReview={handleSubmitReview}
            onSaveRestockRequest={(req) => {
              setRestockRequests((prev) => [
                { ...req, id: `rst-${Date.now()}`, createdAt: new Date().toISOString() },
                ...prev,
              ]);
            }}
            onSavePriceDropAlert={(al) => {
              setPriceDropAlerts((prev) => [
                { ...al, id: `pda-${Date.now()}`, createdAt: new Date().toISOString() },
                ...prev,
              ]);
            }}
            onWhatsAppQuickOrder={handleWhatsAppQuickOrder}
          />
        )}

        {activeSection === 'gift-cards' && (
          <GiftCardsSection
            giftCards={giftCards}
            oopsCoins={userProfile.oopsCoins}
            storeUpiId={appConfig.storeUpiId}
            userDisplayName={effectiveDisplayName}
            onGiftCardPurchased={handleGiftCardPurchased}
          />
        )}

        {activeSection === 'billing' && (
          <BillingTransactions transactions={transactions} encryptionKey={encryptionKey} />
        )}

        {activeSection === 'tracking' && (
          <ProfileTracking
            userDisplayName={effectiveDisplayName}
            userEmail={effectiveEmail}
            verifiedPhone={verifiedPhone}
            userProfile={userProfile}
            onUpdateUserProfile={(patch) =>
              setUserProfile((prev) => ({ ...prev, ...patch }))
            }
            onClaimDailyCoins={handleClaimDailyCoins}
            wishlistProducts={wishlistProducts}
            onMoveWishlistToCart={(prod) => handleAddToCart(prod)}
            onRemoveFromWishlist={handleToggleWishlist}
            orders={orders}
            notifications={notifications}
            encryptionKey={encryptionKey}
            pushPermission={pushPermission}
            onEnablePush={() => void handleEnablePush()}
            onMarkNotificationRead={(id) =>
              setNotifications((prev) =>
                prev.map((n) => (n.id === id ? { ...n, read: true } : n)),
              )
            }
            onOpenAuth={() => setAuthOpen(true)}
            onOpenSupportForOrder={(orderNum) => {
              setSupportPrefill(`Need help with Order ${orderNum}: `);
              setActiveSection('support');
            }}
            onShopCatalog={() => setActiveSection('store')}
          />
        )}

        {activeSection === 'support' && (
          <SupportDiscord
            messages={supportMessages}
            senderName={effectiveDisplayName || 'Customer'}
            prefillMessage={supportPrefill}
            onSendMessage={handleSendSupportMessage}
          />
        )}

        {activeSection === 'admin' && (
          <AdminKioskPanel
            kioskSession={kioskSession}
            isFirebaseBootstrappedAdmin={isBootstrappedAdmin}
            getFirebaseIdToken={async () =>
              (firebaseUser ? await firebaseUser.getIdToken() : null) ||
              persistentAccount?.token ||
              null
            }
            onOpenAuth={() => setAuthOpen(true)}
            onLogoutKiosk={() => setKioskSession(EMPTY_KIOSK)}
            products={products}
            giftCards={giftCards}
            coupons={coupons}
            orders={orders}
            projects={projects}
            restockRequests={restockRequests}
            priceDropAlerts={priceDropAlerts}
            appConfig={appConfig}
            darkMode={darkMode}
            onToggleDarkMode={(next) =>
              setDarkMode((prev) => (typeof next === 'boolean' ? next : !prev))
            }
            diagnosticsReport={diagnosticsReport}
            onRunAutoRepair={handleRunAutoRepair}
            onAddProduct={handleAddProduct}
            onUpdateProduct={handleUpdateProduct}
            onUpdateProductStock={handleUpdateProductStock}
            onDeleteProduct={handleDeleteProduct}
            onAddGiftCard={(pack) =>
              setGiftCards((prev) => [{ ...pack, id: `gc-${Date.now()}` }, ...prev])
            }
            onUpdateGiftCard={(id, patch) =>
              setGiftCards((prev) => prev.map((g) => (g.id === id ? { ...g, ...patch } : g)))
            }
            onDeleteGiftCard={(id) =>
              setGiftCards((prev) => prev.filter((g) => g.id !== id))
            }
            onAddCoupon={(cp) =>
              setCoupons((prev) => [
                cp,
                ...prev.filter((c) => c.code.toUpperCase() !== cp.code.toUpperCase()),
              ])
            }
            onToggleCoupon={(code) =>
              setCoupons((prev) =>
                prev.map((c) => (c.code === code ? { ...c, active: !c.active } : c)),
              )
            }
            onDeleteCoupon={(code) =>
              setCoupons((prev) => prev.filter((c) => c.code !== code))
            }
            onUpdateOrder={handleUpdateOrder}
            onUpdateAppConfig={handleUpdateAppConfig}
            onApplyAiPlan={handleApplyAiPlan}
          />
        )}
      </main>

      <footer className="mt-10 border-t border-slate-200 bg-white py-8 dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:px-6 lg:px-8 dark:text-slate-400">
          <p>{appConfig.footerNote}</p>
          <div className="flex flex-wrap gap-5">
            <button type="button" onClick={() => setActiveSection('store')} className="hover:text-[#2874f0]">
              Storefront
            </button>
            <button type="button" onClick={() => setActiveSection('gift-cards')} className="hover:text-[#2874f0]">
              Gaming Gift Cards
            </button>
            <button type="button" onClick={() => setCartOpen(true)} className="hover:text-[#2874f0]">
              My Cart
            </button>
            <button type="button" onClick={() => setActiveSection('support')} className="hover:text-[#2874f0]">
              Discord Support
            </button>
            <button type="button" onClick={() => setActiveSection('admin')} className="hover:text-[#2874f0]">
              Admin AI Studio
            </button>
          </div>
        </div>
      </footer>

      {/* Push Notification Toast */}
      {toastAlert && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-4 top-20 z-50 flex w-full max-w-sm items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-lg dark:border-slate-700 dark:bg-slate-900"
        >
          <Bell className="mt-0.5 h-4 w-4 shrink-0 text-[#2874f0]" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-slate-900 dark:text-white">{toastAlert.title}</p>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">{toastAlert.message}</p>
          </div>
          <button
            type="button"
            onClick={() => setToastAlert(null)}
            aria-label="Dismiss notification"
            className="text-slate-400 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <CartCheckoutDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        allProducts={products}
        freeShippingThreshold={appConfig.freeShippingThreshold}
        encryptionKey={encryptionKey}
        coupons={coupons}
        oopsCoins={userProfile.oopsCoins}
        userEmail={effectiveEmail}
        userDisplayName={effectiveDisplayName}
        verifiedPhone={verifiedPhone}
        addresses={userProfile.addresses}
        selectedAddressId={userProfile.selectedAddressId}
        razorpayKeyId={appConfig.razorpayKeyId}
        storeUpiId={appConfig.storeUpiId}
        onAddAddress={handleAddAddress}
        onQuickAddProduct={(p) => handleAddToCart(p)}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveCartItem}
        onRewardCouponOrCoins={({ bonusCoins, unlockCode }) => {
          if (bonusCoins) {
            setUserProfile((prev) => ({
              ...prev,
              oopsCoins: Number((prev.oopsCoins + bonusCoins).toFixed(2)),
            }));
          }
          if (unlockCode) {
            setCoupons((prev) =>
              prev.some((c) => c.code === unlockCode)
                ? prev.map((c) => (c.code === unlockCode ? { ...c, active: true } : c))
                : [
                    {
                      code: unlockCode,
                      title: 'Scratch & Win 15% OFF Bonus',
                      type: 'percent',
                      value: 15,
                      minOrder: 499,
                      active: true,
                    },
                    ...prev,
                  ],
            );
          }
        }}
        onOrderCompleted={handleOrderCompleted}
      />

      <AuthModal
        open={authOpen}
        initialView={authInitialView}
        onClose={() => setAuthOpen(false)}
        userEmail={effectiveEmail}
        userDisplayName={effectiveDisplayName}
        verifiedPhone={verifiedPhone}
        kioskSession={kioskSession}
        onGoogleSignIn={handleGoogleSignIn}
        onEmailSignIn={handleEmailSignIn}
        onPhoneSessionLogin={handlePhoneSessionLogin}
        onLogoutAll={handleLogoutAll}
        onPhoneVerified={(phone) => {
          setVerifiedPhone(phone);
          setUserProfile((prev) => ({ ...prev, phone }));
        }}
        onKioskAuthenticated={(session) => {
          setKioskSession(session);
          setActiveSection('admin');
          dispatchPushNotification(
            'Kiosk Access Granted',
            `${session.operatorName} unlocked ${session.role} controls.`,
            'Security',
          );
        }}
      />

      {/* Floating Hinglish Store AI & Bargain Shopkeeper */}
      <AskStoreAiWidget
        products={products}
        giftCards={giftCards}
        coupons={coupons}
        oopsCoins={Number(formatCoins(userProfile.oopsCoins))}
        storeUpiId={appConfig.storeUpiId}
        onQuickViewProduct={(prod) => {
          setActiveSection('store');
          setQuickInspectProductId(prod.id);
        }}
        onAddToCart={(prod) => handleAddToCart(prod)}
        onOpenGiftCards={() => setActiveSection('gift-cards')}
      />

      <OfflineIndicator />
    </div>
  );
}
