import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Edit3,
  Gamepad2,
  Lock,
  Minus,
  Moon,
  Package,
  Plus,
  RefreshCw,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Tag,
  Trash2,
  Truck,
  Wand2,
  Wrench,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { ALL_PRODUCT_CATEGORIES } from '../constants/categories';
import { STORE_UPI_ID } from '../data/seed';
import type {
  AccentColor,
  AiEditPlan,
  AppConfig,
  DeliveryStatus,
  DiagnosticReport,
  GiftCardBrand,
  GiftCardPack,
  HighlightBadge,
  KioskSession,
  Order,
  PaymentStatus,
  PriceDropAlert,
  Product,
  ProductCategory,
  Project,
  PromoCoupon,
  RestockRequest,
  ThemePreset,
} from '../types';
import {
  DELIVERY_STEPS,
  computeWorkspaceAnalytics,
  formatCurrencyINR,
  getNextDeliveryStatus,
} from '../utils/commerce';
import { ACCENT_THEMES, THEME_PRESETS, getAccentTheme } from '../utils/theme';

interface AdminKioskPanelProps {
  kioskSession: KioskSession;
  isFirebaseBootstrappedAdmin: boolean;
  getFirebaseIdToken: () => Promise<string | null>;
  onOpenAuth: () => void;
  onLogoutKiosk: () => void;
  products: Product[];
  giftCards: GiftCardPack[];
  coupons: PromoCoupon[];
  orders: Order[];
  projects: Project[];
  restockRequests: RestockRequest[];
  priceDropAlerts: PriceDropAlert[];
  appConfig: AppConfig;
  darkMode: boolean;
  onToggleDarkMode: (next?: boolean) => void;
  diagnosticsReport: DiagnosticReport;
  onRunAutoRepair: () => string[];
  onAddProduct: (input: {
    name: string;
    brand: string;
    category: ProductCategory;
    price: number;
    stock: number;
    description: string;
    highlightBadge?: HighlightBadge;
    highlights?: string[];
  }) => void;
  onUpdateProduct: (productId: string, patch: Partial<Product>) => void;
  onUpdateProductStock: (productId: string, stock: number) => void;
  onDeleteProduct: (productId: string) => void;
  onAddGiftCard: (pack: Omit<GiftCardPack, 'id'>) => void;
  onUpdateGiftCard: (id: string, patch: Partial<GiftCardPack>) => void;
  onDeleteGiftCard: (id: string) => void;
  onAddCoupon: (coupon: PromoCoupon) => void;
  onToggleCoupon: (code: string) => void;
  onDeleteCoupon: (code: string) => void;
  onUpdateOrder: (
    orderId: string,
    patch: {
      deliveryStatus?: DeliveryStatus;
      etaLabel?: string;
      paymentStatus?: PaymentStatus;
    },
  ) => void;
  onUpdateAppConfig: (next: AppConfig) => void;
  onApplyAiPlan: (plan: AiEditPlan) => string[];
}

interface AiHistoryEntry {
  id: string;
  prompt: string;
  summary: string;
  provider?: string;
  changes: string[];
  timestamp: string;
}

const ACCENT_OPTIONS: AccentColor[] = ['blue', 'emerald', 'indigo', 'amber', 'rose'];
const THEME_OPTIONS: ThemePreset[] = ['flipkart-hybrid', 'black-gold', 'diwali', 'emerald'];
const BADGE_OPTIONS: HighlightBadge[] = ['None', 'Best Seller', 'Hot Deal', 'Limited Stock'];
const GIFT_BRANDS: GiftCardBrand[] = ['Steam Wallet', 'Google Play', 'Roblox Robux', 'BGMI UC'];

const QUICK_AI_PROMPTS = [
  'Add a custom HTML/CSS promotional banner saying "Maha Diwali Sale - 20% OFF"',
  'Theme ko Black & Gold Luxury mode me change karo',
  'Steam Wallet gift cards par 5% discount lagao',
  'Sabhi customer wallet me 50 Oops Coins reward kar do',
  'App ke saare glitches, errors aur data bugs scan karke automatic fix kar do',
];

export function AdminKioskPanel({
  kioskSession,
  isFirebaseBootstrappedAdmin,
  getFirebaseIdToken,
  onOpenAuth,
  onLogoutKiosk,
  products,
  giftCards,
  coupons,
  orders,
  projects,
  restockRequests,
  priceDropAlerts,
  appConfig,
  darkMode,
  onToggleDarkMode,
  diagnosticsReport,
  onRunAutoRepair,
  onAddProduct,
  onUpdateProduct,
  onUpdateProductStock,
  onDeleteProduct,
  onAddGiftCard,
  onUpdateGiftCard,
  onDeleteGiftCard,
  onAddCoupon,
  onToggleCoupon,
  onDeleteCoupon,
  onUpdateOrder,
  onUpdateAppConfig,
  onApplyAiPlan,
}: AdminKioskPanelProps) {
  const hasAccess = kioskSession.authenticated || isFirebaseBootstrappedAdmin;
  const theme = getAccentTheme(appConfig.accentColor);

  const [tab, setTab] = useState<
    'ai-edit' | 'interface' | 'orders' | 'inventory' | 'giftcards' | 'analytics'
  >('ai-edit');

  // AI Edit Studio state
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiHistory, setAiHistory] = useState<AiHistoryEntry[]>([]);
  const [repairLog, setRepairLog] = useState<string[]>([]);

  // Inventory & Generate with AI state
  const [aiGenIdea, setAiGenIdea] = useState('');
  const [aiGenBusy, setAiGenBusy] = useState(false);
  const [prodName, setProdName] = useState('');
  const [prodBrand, setProdBrand] = useState('');
  const [prodCategory, setProdCategory] = useState<ProductCategory>('Fashion');
  const [prodPrice, setProdPrice] = useState('1990');
  const [prodStock, setProdStock] = useState('15');
  const [prodDesc, setProdDesc] = useState('');
  const [prodBadge, setProdBadge] = useState<HighlightBadge>('None');
  const [inventoryNotice, setInventoryNotice] = useState('');
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  // Gift cards manager state
  const [gcBrandFilter, setGcBrandFilter] = useState<GiftCardBrand | 'ALL'>('ALL');
  const [newGcBrand, setNewGcBrand] = useState<GiftCardBrand>('Steam Wallet');
  const [newGcTitle, setNewGcTitle] = useState('');
  const [newGcDenom, setNewGcDenom] = useState('');
  const [newGcPrice, setNewGcPrice] = useState('490');

  // Interface, Razorpay, Store UPI & Coupons state
  const [brandDraft, setBrandDraft] = useState(appConfig.brandName);
  const [announcementDraft, setAnnouncementDraft] = useState(appConfig.announcement);
  const [badgeDraft, setBadgeDraft] = useState(appConfig.heroBadge);
  const [headlineDraft, setHeadlineDraft] = useState(appConfig.heroHeadline);
  const [subcopyDraft, setSubcopyDraft] = useState(appConfig.heroSubcopy);
  const [ctaDraft, setCtaDraft] = useState(appConfig.primaryCtaLabel);
  const [accentDraft, setAccentDraft] = useState<AccentColor>(appConfig.accentColor);
  const [themePresetDraft, setThemePresetDraft] = useState<ThemePreset>(
    appConfig.themePreset || 'flipkart-hybrid',
  );
  const [customBannerDraft, setCustomBannerDraft] = useState(appConfig.customBannerHtml || '');
  const [razorpayKeyDraft, setRazorpayKeyDraft] = useState(appConfig.razorpayKeyId || '');
  const [storeUpiDraft, setStoreUpiDraft] = useState(appConfig.storeUpiId || STORE_UPI_ID);
  const [footerDraft, setFooterDraft] = useState(appConfig.footerNote);
  const [thresholdDraft, setThresholdDraft] = useState(String(appConfig.freeShippingThreshold));
  const [searchHintsDraft, setSearchHintsDraft] = useState(
    (appConfig.searchPlaceholders || []).join(', '),
  );
  const [showPromoBannerDraft, setShowPromoBannerDraft] = useState(
    appConfig.showPromoBanner !== false,
  );
  const [savedNotice, setSavedNotice] = useState('');

  // Coupon creator state
  const [cpCode, setCpCode] = useState('');
  const [cpType, setCpType] = useState<'flat' | 'percent'>('flat');
  const [cpValue, setCpValue] = useState('150');
  const [cpMin, setCpMin] = useState('499');

  // Order Processing Console state
  const [orderFilter, setOrderFilter] = useState<'all' | 'confirmed' | 'processing' | 'delivered'>(
    'all',
  );
  const [etaDrafts, setEtaDrafts] = useState<Record<string, string>>({});

  // AI Store Insights state
  const [aiInsights, setAiInsights] = useState<string[]>([]);

  useEffect(() => {
    setBrandDraft(appConfig.brandName);
    setAnnouncementDraft(appConfig.announcement);
    setBadgeDraft(appConfig.heroBadge);
    setHeadlineDraft(appConfig.heroHeadline);
    setSubcopyDraft(appConfig.heroSubcopy);
    setCtaDraft(appConfig.primaryCtaLabel);
    setAccentDraft(appConfig.accentColor);
    setThemePresetDraft(appConfig.themePreset || 'flipkart-hybrid');
    setCustomBannerDraft(appConfig.customBannerHtml || '');
    setRazorpayKeyDraft(appConfig.razorpayKeyId || '');
    setStoreUpiDraft(appConfig.storeUpiId || STORE_UPI_ID);
    setFooterDraft(appConfig.footerNote);
    setThresholdDraft(String(appConfig.freeShippingThreshold));
    setSearchHintsDraft((appConfig.searchPlaceholders || []).join(', '));
    setShowPromoBannerDraft(appConfig.showPromoBanner !== false);
  }, [appConfig]);

  useEffect(() => {
    if (tab !== 'analytics') return;
    const lowNames = products.filter((p) => p.stock <= 8).map((p) => p.name);
    fetch('/api/ai/store-insights', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lowStockNames: lowNames, topCategory: 'Fashion' }),
    })
      .then((r) => r.json())
      .then((data: { insights?: string[] }) => {
        if (Array.isArray(data.insights)) setAiInsights(data.insights);
      })
      .catch(() => {});
  }, [tab, products]);

  const analytics = computeWorkspaceAnalytics(orders, projects, products);

  const confirmedOrdersCount = orders.filter((o) => o.deliveryStatus === 'Order Placed').length;
  const processingOrdersCount = orders.filter(
    (o) =>
      o.deliveryStatus === 'Packed' ||
      o.deliveryStatus === 'Shipped' ||
      o.deliveryStatus === 'Out for Delivery',
  ).length;
  const codDueCount = orders.filter((o) => o.paymentStatus === 'COD Due').length;

  const filteredOrders = orders.filter((order) => {
    if (orderFilter === 'confirmed') return order.deliveryStatus === 'Order Placed';
    if (orderFilter === 'processing') {
      return (
        order.deliveryStatus === 'Packed' ||
        order.deliveryStatus === 'Shipped' ||
        order.deliveryStatus === 'Out for Delivery'
      );
    }
    if (orderFilter === 'delivered') return order.deliveryStatus === 'Delivered';
    return true;
  });

  if (!hasAccess) {
    return (
      <section aria-labelledby="kiosk-locked-heading" className="py-12">
        <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-[#2874f0] dark:bg-slate-800 dark:text-white">
            <Lock className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1
            id="kiosk-locked-heading"
            className="mt-4 text-xl font-extrabold text-slate-900 dark:text-white"
          >
            Restricted Admin Kiosk Control
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            AI Edit Command Center, Gift Cards pricing, Razorpay/UPI settings, order processing,
            and live inventory require Admin or Team Kiosk login.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="mt-6 min-h-[44px] rounded-xl bg-[#2874f0] px-6 text-sm font-bold text-white hover:bg-blue-700"
          >
            Open Kiosk &amp; Admin Login
          </button>
        </div>
      </section>
    );
  }

  const executeAiInstruction = async (instructionText: string) => {
    const trimmed = instructionText.trim();
    if (trimmed.length < 2 || aiBusy) return;

    setAiError('');
    setAiBusy(true);
    try {
      const authToken = kioskSession.token || (await getFirebaseIdToken());
      if (!authToken) {
        setAiError('Admin session token unavailable. Please unlock Kiosk or sign in again.');
        return;
      }

      const resp = await fetch('/api/admin/ai-edit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          instruction: trimmed,
          currentConfig: { ...appConfig, darkMode },
          productsSummary: products.map((p) => ({
            id: p.id,
            name: p.name,
            brand: p.brand,
            category: p.category,
            price: p.price,
            stock: p.stock,
            published: p.published,
          })),
          ordersSummary: orders.map((o) => ({
            id: o.id,
            orderNumber: o.orderNumber,
            deliveryStatus: o.deliveryStatus,
            paymentStatus: o.paymentStatus,
            etaLabel: o.etaLabel,
            itemsSummary: o.itemsSummary,
          })),
          projectsSummary: projects.map((pr) => ({
            id: pr.id,
            title: pr.title,
            client: pr.client,
            status: pr.status,
            progress: pr.progress,
          })),
          diagnosticsReport,
        }),
      });

      const data = (await resp.json()) as {
        ok?: boolean;
        provider?: string;
        plan?: AiEditPlan;
        error?: string;
      };
      if (!resp.ok || !data.plan) {
        setAiError(data.error || 'AI Edit could not process that request.');
        return;
      }

      const appliedChanges = onApplyAiPlan(data.plan);
      setAiHistory((prev) => [
        {
          id: `ai-${Date.now()}`,
          prompt: trimmed,
          summary: data.plan!.summary,
          provider: data.provider,
          changes: appliedChanges,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
        ...prev,
      ]);
      setAiPrompt('');
    } catch {
      setAiError('Network error reaching AI Edit Studio.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleGenerateWithAi = async () => {
    if (!aiGenIdea.trim() || aiGenBusy) return;
    setAiGenBusy(true);
    try {
      const resp = await fetch('/api/ai/generate-product', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: aiGenIdea.trim(), category: prodCategory }),
      });
      const data = (await resp.json()) as {
        product?: {
          name: string;
          brand: string;
          price: number;
          description: string;
        };
      };
      if (data.product) {
        setProdName(data.product.name);
        setProdBrand(data.product.brand);
        setProdPrice(String(data.product.price));
        setProdDesc(data.product.description);
        setInventoryNotice('AI generated product title, brand, INR price & spec! Click Publish SKU.');
      }
    } catch {
      // ignore
    } finally {
      setAiGenBusy(false);
    }
  };

  const handleInventoryAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const price = Number(prodPrice);
    const stock = Number(prodStock);
    if (prodName.trim().length < 2 || !Number.isFinite(price) || price <= 0) return;

    onAddProduct({
      name: prodName.trim(),
      brand: prodBrand.trim() || 'Karto Studio',
      category: prodCategory,
      price,
      stock: Number.isFinite(stock) && stock >= 0 ? stock : 10,
      highlightBadge: prodBadge,
      description:
        prodDesc.trim() || `Precision ${prodCategory} item verified by KartoOps inventory team.`,
    });
    setInventoryNotice(`Published "${prodName.trim()}" live inside the "${prodCategory}" section.`);
    setTimeout(() => setInventoryNotice(''), 4000);
    setProdName('');
    setProdBrand('');
    setProdDesc('');
    setAiGenIdea('');
  };

  const handleSaveInterface = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedHints = searchHintsDraft
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    onUpdateAppConfig({
      ...appConfig,
      brandName: brandDraft.trim() || appConfig.brandName,
      announcement: announcementDraft.trim() || appConfig.announcement,
      heroBadge: badgeDraft.trim() || appConfig.heroBadge,
      heroHeadline: headlineDraft.trim() || appConfig.heroHeadline,
      heroSubcopy: subcopyDraft.trim() || appConfig.heroSubcopy,
      primaryCtaLabel: ctaDraft.trim() || appConfig.primaryCtaLabel,
      accentColor: accentDraft,
      themePreset: themePresetDraft,
      customBannerHtml: customBannerDraft,
      razorpayKeyId: razorpayKeyDraft.trim(),
      storeUpiId: storeUpiDraft.trim() || STORE_UPI_ID,
      footerNote: (footerDraft.trim() || appConfig.footerNote).slice(0, 140),
      freeShippingThreshold: Number(thresholdDraft) >= 0 ? Number(thresholdDraft) : 999,
      searchPlaceholders: parsedHints.length > 0 ? parsedHints : appConfig.searchPlaceholders,
      showPromoBanner: showPromoBannerDraft,
    });
    setSavedNotice('All storefront interface, Razorpay & custom banner changes published live!');
    setTimeout(() => setSavedNotice(''), 3500);
  };

  const handleAddCouponSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = cpCode.trim().toUpperCase();
    if (clean.length < 3) return;
    onAddCoupon({
      code: clean,
      title: `${clean} Admin Offer (${cpType === 'flat' ? `₹${cpValue}` : `${cpValue}%`} OFF)`,
      type: cpType,
      value: Math.max(1, Number(cpValue) || 10),
      minOrder: Math.max(0, Number(cpMin) || 0),
      active: true,
    });
    setCpCode('');
  };

  const handleAddGiftCardSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const p = Number(newGcPrice);
    if (newGcTitle.trim().length < 2 || !Number.isFinite(p) || p <= 0) return;
    onAddGiftCard({
      brand: newGcBrand,
      title: newGcTitle.trim(),
      denominationLabel: newGcDenom.trim() || `₹${p}`,
      price: Math.round(p),
      originalPrice: Math.round(p * 1.03),
      tag: '2% OFF',
      inStock: true,
    });
    setNewGcTitle('');
    setNewGcDenom('');
  };

  const visibleGiftCards =
    gcBrandFilter === 'ALL'
      ? giftCards
      : giftCards.filter((gc) => gc.brand === gcBrandFilter);

  return (
    <section aria-labelledby="admin-heading" className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between dark:border-slate-800">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Kiosk Session Active · {kioskSession.operatorName || 'Store Owner'}
          </p>
          <h1
            id="admin-heading"
            className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl dark:text-white"
          >
            Admin AI Command Center &amp; Store Console
          </h1>
        </div>
        {kioskSession.authenticated && (
          <button
            type="button"
            onClick={onLogoutKiosk}
            className="min-h-[38px] rounded-lg border border-slate-300 px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 whitespace-nowrap"
          >
            Lock Kiosk Session
          </button>
        )}
      </div>

      {/* Admin Sub-Navigation */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Admin console sections">
        {[
          { id: 'ai-edit', label: 'AI Command Center', icon: Wand2 },
          { id: 'interface', label: 'Interface, Razorpay & Coupons', icon: Settings },
          { id: 'orders', label: `Orders (${confirmedOrdersCount} New)`, icon: Truck },
          { id: 'inventory', label: 'Inventory & Alerts', icon: Package },
          { id: 'giftcards', label: '🎮 Manage Gift Cards', icon: Gamepad2 },
          { id: 'analytics', label: 'Analytics & Insights', icon: BarChart3 },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id as typeof tab)}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-3.5 text-xs font-bold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#2874f0] text-white shadow-xs'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: AI COMMAND CENTER */}
      {tab === 'ai-edit' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void executeAiInstruction(aiPrompt);
              }}
              className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
            >
              <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
                <Sparkles className="h-4 w-4 text-[#2874f0]" />
                Full-Access AI Command Center (ChatGPT / Gemini + Local Copilot)
              </h2>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Hindi, Hinglish, ya English me kuch bhi boliye — Custom HTML/CSS Banners inject karna,
                Black &amp; Gold / Diwali theme badalna, Steam Gift Cards par % discount lagana, Oops
                Coins reward karna, ya bugs auto-fix karna!
              </p>

              {aiError && (
                <div role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                  {aiError}
                </div>
              )}

              <textarea
                id="ai-edit-input"
                rows={3}
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="Example: Steam Wallet gift cards par 5% discount lagao aur Black & Gold theme on karo..."
                className="mt-4 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                required
              />

              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <span className="text-[11px] text-slate-500">
                  Sanitized HTML Banners · Theme Presets · Bulk Pricing · Auto Glitch Repair
                </span>
                <button
                  type="submit"
                  disabled={aiBusy || aiPrompt.trim().length < 2}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#ff9f00] px-5 text-xs font-extrabold text-slate-950 hover:bg-[#f39300] disabled:opacity-60"
                >
                  <Send className="h-3.5 w-3.5" />
                  {aiBusy ? 'Executing AI Command...' : 'Execute with AI'}
                </button>
              </div>
            </form>

            {/* Glitch Auto-Fix */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
                  {diagnosticsReport.healthy ? (
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-amber-600" />
                  )}
                  Auto Glitch, Bug &amp; Error Detector
                </h3>
                <span
                  className={`rounded-md px-2.5 py-1 text-[11px] font-bold ${
                    diagnosticsReport.healthy
                      ? 'bg-emerald-50 text-emerald-800'
                      : 'bg-amber-50 text-amber-800'
                  }`}
                >
                  {diagnosticsReport.healthy
                    ? 'Healthy · 0 Issues'
                    : `${diagnosticsReport.issueCount} Detected`}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const fixes = onRunAutoRepair();
                    setRepairLog(
                      fixes.length > 0
                        ? fixes
                        : ['No glitches or errors found — everything is running smoothly.'],
                    );
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                >
                  <Wrench className="h-3.5 w-3.5" />
                  Scan &amp; Auto-Fix Glitches
                </button>
                <button
                  type="button"
                  disabled={aiBusy}
                  onClick={() =>
                    void executeAiInstruction(
                      'App ke saare glitches, data errors aur config bugs automatically inspect aur repair kar do.',
                    )
                  }
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#2874f0] px-3.5 text-xs font-bold text-white"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  AI Deep Repair
                </button>
              </div>
              {repairLog.length > 0 && (
                <ul className="mt-3 space-y-1 rounded-lg bg-emerald-50 p-3 text-[11px] text-emerald-900">
                  {repairLog.map((line, i) => (
                    <li key={i}>• {line}</li>
                  ))}
                </ul>
              )}
            </div>

            {/* One-click Prompt Chips */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                One-Click Power Commands
              </p>
              <div className="mt-2.5 grid gap-2">
                {QUICK_AI_PROMPTS.map((example) => (
                  <button
                    key={example}
                    type="button"
                    onClick={() => setAiPrompt(example)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs font-medium text-slate-700 hover:border-[#2874f0] dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300"
                  >
                    {example}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-5 lg:col-span-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Live Storefront Snapshot
              </h3>
              <dl className="mt-3 space-y-2 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate-500">Theme Preset</dt>
                  <dd className="font-bold">{THEME_PRESETS[appConfig.themePreset || 'flipkart-hybrid'].label}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Store UPI ID</dt>
                  <dd className="font-mono font-bold text-[#2874f0]">{appConfig.storeUpiId || STORE_UPI_ID}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Razorpay Key</dt>
                  <dd className="font-mono font-bold">{appConfig.razorpayKeyId || 'rzp_live_KartoOps'}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Catalog / Gift Cards</dt>
                  <dd className="font-mono font-bold">{products.length} SKUs · {giftCards.length} Cards</dd>
                </div>
              </dl>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                AI Action Execution Log
              </h3>
              {aiHistory.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">
                  Run any command on the left to modify themes, banners, gift cards, products, or orders.
                </p>
              ) : (
                <div className="mt-3 space-y-2.5">
                  {aiHistory.map((entry) => (
                    <div key={entry.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-950">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 dark:text-white line-clamp-1">
                          &ldquo;{entry.prompt}&rdquo;
                        </span>
                        <span className="font-mono text-[10px] text-slate-400">
                          {entry.provider || 'ai'} · {entry.timestamp}
                        </span>
                      </div>
                      <p className="mt-1 font-semibold text-emerald-700">{entry.summary}</p>
                      {entry.changes.length > 0 && (
                        <ul className="mt-1.5 space-y-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                          {entry.changes.map((c, idx) => (
                            <li key={idx}>• {c}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: INTERFACE, THEME PRESETS, CUSTOM HTML BANNER, RAZORPAY & COUPONS */}
      {tab === 'interface' && (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveInterface}
            className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Storefront Interface, Custom Banner &amp; Razorpay Settings
                </h2>
                <p className="text-xs text-slate-500">
                  Configure Theme Presets, Custom HTML Promotional Banners, Razorpay Merchant Key, and Store UPI ID.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onToggleDarkMode()}
                className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-bold dark:border-slate-700 dark:bg-slate-950"
              >
                {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                {darkMode ? 'Dark Mode' : 'Light Mode'}
              </button>
            </div>

            {savedNotice && (
              <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800">
                {savedNotice}
              </p>
            )}

            {/* Theme Presets */}
            <div>
              <p className="text-xs font-bold text-slate-700 dark:text-slate-300">Theme Preset</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {THEME_OPTIONS.map((tp) => (
                  <button
                    key={tp}
                    type="button"
                    onClick={() => setThemePresetDraft(tp)}
                    className={`rounded-lg border px-3.5 py-2 text-xs font-bold ${
                      themePresetDraft === tp
                        ? 'border-[#2874f0] bg-[#2874f0] text-white'
                        : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                    }`}
                  >
                    {THEME_PRESETS[tp].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cfg-rzp" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Razorpay Merchant Key ID
                </label>
                <input
                  id="cfg-rzp"
                  type="text"
                  value={razorpayKeyDraft}
                  onChange={(e) => setRazorpayKeyDraft(e.target.value)}
                  placeholder="rzp_live_YourKeyHere"
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="cfg-upi" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Merchant UPI ID (Used in Checkout QR &amp; WhatsApp)
                </label>
                <input
                  id="cfg-upi"
                  type="text"
                  value={storeUpiDraft}
                  onChange={(e) => setStoreUpiDraft(e.target.value)}
                  placeholder="8340144403@axl"
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="cfg-brand" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Brand Name
                </label>
                <input
                  id="cfg-brand"
                  type="text"
                  value={brandDraft}
                  onChange={(e) => setBrandDraft(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="cfg-cta" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Browse CTA Label
                </label>
                <input
                  id="cfg-cta"
                  type="text"
                  value={ctaDraft}
                  onChange={(e) => setCtaDraft(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="cfg-thresh" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Free Shipping Threshold (₹)
                </label>
                <input
                  id="cfg-thresh"
                  type="number"
                  value={thresholdDraft}
                  onChange={(e) => setThresholdDraft(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
            </div>

            <div>
              <label htmlFor="cfg-head" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Hero Headline
              </label>
              <input
                id="cfg-head"
                type="text"
                value={headlineDraft}
                onChange={(e) => setHeadlineDraft(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <div>
              <label htmlFor="cfg-banner-html" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Custom HTML/CSS Hero Promotional Banner (Sanitized Live Slot)
              </label>
              <textarea
                id="cfg-banner-html"
                rows={3}
                value={customBannerDraft}
                onChange={(e) => setCustomBannerDraft(e.target.value)}
                placeholder='<div style="background:#111827;color:#fbbf24;padding:16px;border-radius:12px;">✨ Custom Sale Banner</div>'
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              {ACCENT_OPTIONS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setAccentDraft(color)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold ${
                    accentDraft === color ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200'
                  }`}
                >
                  <span className={`h-2.5 w-2.5 rounded-full ${ACCENT_THEMES[color].swatchBg}`} />
                  {ACCENT_THEMES[color].label}
                </button>
              ))}
            </div>

            <button
              type="submit"
              className="min-h-[42px] rounded-xl bg-[#2874f0] px-6 text-xs font-extrabold text-white hover:bg-blue-700"
            >
              Publish Interface &amp; Payment Settings
            </button>
          </form>

          {/* Coupons Manager */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
              <Tag className="h-4 w-4 text-[#2874f0]" />
              Checkout Promo Coupons ({coupons.length})
            </h3>
            <form onSubmit={handleAddCouponSubmit} className="mt-3 grid gap-2 sm:grid-cols-5">
              <input
                type="text"
                value={cpCode}
                onChange={(e) => setCpCode(e.target.value.toUpperCase())}
                placeholder="CODE (e.g. DIWALI200)"
                className="h-9 rounded-lg border border-slate-300 px-3 font-mono text-xs uppercase dark:border-slate-700 dark:bg-slate-950"
                required
              />
              <select
                value={cpType}
                onChange={(e) => setCpType(e.target.value as 'flat' | 'percent')}
                className="h-9 rounded-lg border border-slate-300 px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="flat">Flat ₹ OFF</option>
                <option value="percent">% Percent OFF</option>
              </select>
              <input
                type="number"
                value={cpValue}
                onChange={(e) => setCpValue(e.target.value)}
                placeholder="Value"
                className="h-9 rounded-lg border border-slate-300 px-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              <input
                type="number"
                value={cpMin}
                onChange={(e) => setCpMin(e.target.value)}
                placeholder="Min Order ₹"
                className="h-9 rounded-lg border border-slate-300 px-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              <button type="submit" className="h-9 rounded-lg bg-[#ff9f00] text-xs font-extrabold text-slate-950">
                + Add Coupon
              </button>
            </form>

            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {coupons.map((cp) => (
                <div
                  key={cp.code}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                >
                  <div>
                    <p className="font-mono font-extrabold text-[#2874f0]">{cp.code}</p>
                    <p className="text-[11px] text-slate-500">
                      {cp.type === 'flat' ? `₹${cp.value} OFF` : cp.type === 'percent' ? `${cp.value}% OFF` : 'Free Shipping'} · Min ₹{cp.minOrder}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleCoupon(cp.code)}
                      className={`rounded px-2 py-1 text-[10px] font-bold ${
                        cp.active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {cp.active ? 'Active' : 'Paused'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCoupon(cp.code)}
                      aria-label={`Delete coupon ${cp.code}`}
                      className="text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: ORDER PROCESSING CONSOLE */}
      {tab === 'orders' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Confirmed (Ready for Admin)</p>
              <p className="mt-1 font-mono text-2xl font-extrabold text-emerald-700">{confirmedOrdersCount}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">In Transit</p>
              <p className="mt-1 font-mono text-2xl font-extrabold">{processingOrdersCount}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Delivered</p>
              <p className="mt-1 font-mono text-2xl font-extrabold">{analytics.deliveredOrders}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">COD Due</p>
              <p className="mt-1 font-mono text-2xl font-extrabold text-amber-600">{codDueCount}</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { id: 'all', label: `All (${orders.length})` },
              { id: 'confirmed', label: `New Confirmed (${confirmedOrdersCount})` },
              { id: 'processing', label: `Processing (${processingOrdersCount})` },
              { id: 'delivered', label: `Delivered (${analytics.deliveredOrders})` },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setOrderFilter(f.id as typeof orderFilter)}
                className={`rounded-lg px-3.5 py-2 text-xs font-bold ${
                  orderFilter === f.id ? 'bg-[#2874f0] text-white' : 'border border-slate-200 bg-white text-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="space-y-4">
            {filteredOrders.length === 0 ? (
              <div
                data-testid="admin-empty-orders"
                className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-slate-900"
              >
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  {orders.length === 0
                    ? '0 Orders yet — customer orders appear here automatically'
                    : 'No orders match this status filter'}
                </p>
              </div>
            ) : (
              filteredOrders.map((order) => {
              const nextStatus = getNextDeliveryStatus(order.deliveryStatus);
              const etaDraft = etaDrafts[order.id] ?? order.etaLabel;
              return (
                <article key={order.id} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-extrabold">{order.orderNumber}</span>
                        <span className="rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                          {order.deliveryStatus}
                        </span>
                        <span className="text-xs text-slate-500">
                          {order.paymentMethod} · {order.paymentStatus}
                          {order.utrNumber ? ` · UTR: ${order.utrNumber}` : ''}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{order.itemsSummary}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-base font-extrabold">{formatCurrencyINR(order.totalAmount)}</span>
                      {nextStatus ? (
                        <button
                          type="button"
                          onClick={() => onUpdateOrder(order.id, { deliveryStatus: nextStatus })}
                          className="rounded-lg bg-[#2874f0] px-3.5 py-2 text-xs font-bold text-white"
                        >
                          Next: {nextStatus}
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600">
                          <CheckCircle2 className="h-4 w-4" /> Delivered
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {DELIVERY_STEPS.map((stage) => (
                      <button
                        key={stage}
                        type="button"
                        onClick={() => onUpdateOrder(order.id, { deliveryStatus: stage })}
                        className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${
                          order.deliveryStatus === stage
                            ? 'bg-slate-900 text-white dark:bg-[#2874f0]'
                            : 'border border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {stage}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={etaDraft}
                      onChange={(e) => setEtaDrafts((p) => ({ ...p, [order.id]: e.target.value }))}
                      className="h-9 flex-1 rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                    <button
                      type="button"
                      onClick={() => onUpdateOrder(order.id, { etaLabel: etaDraft.trim() || order.etaLabel })}
                      className="h-9 rounded-lg border border-slate-300 px-3 text-xs font-bold"
                    >
                      Save Note
                    </button>
                  </div>
                </article>
              );
            })
            )}
          </div>
        </div>
      )}

      {/* TAB 4: INVENTORY + GENERATE WITH AI + EDIT + STEPPER + RESTOCK ALERTS */}
      {tab === 'inventory' && (
        <div className="space-y-6">
          <form onSubmit={handleInventoryAdd} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Add &amp; Auto-Generate Catalog Product
                </h2>
                <p className="text-xs text-slate-500">
                  Use ✨ Generate with AI or enter product fields manually.
                </p>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={aiGenIdea}
                  onChange={(e) => setAiGenIdea(e.target.value)}
                  placeholder="AI Idea: Wireless Gaming Mouse under 1500"
                  className="h-9 w-60 rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <button
                  type="button"
                  disabled={aiGenBusy}
                  onClick={() => void handleGenerateWithAi()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#2874f0] px-3 text-xs font-bold text-white"
                >
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                  {aiGenBusy ? 'Generating...' : 'Generate with AI'}
                </button>
              </div>
            </div>

            {inventoryNotice && (
              <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800">
                {inventoryNotice}
              </p>
            )}

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
              <input
                type="text"
                value={prodName}
                onChange={(e) => setProdName(e.target.value)}
                placeholder="Product name"
                className="lg:col-span-2 h-10 rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                required
              />
              <input
                type="text"
                value={prodBrand}
                onChange={(e) => setProdBrand(e.target.value)}
                placeholder="Brand"
                className="h-10 rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              <select
                value={prodCategory}
                onChange={(e) => setProdCategory(e.target.value as ProductCategory)}
                className="h-10 rounded-lg border border-slate-300 px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                {ALL_PRODUCT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
              <input
                type="number"
                min={10}
                value={prodPrice}
                onChange={(e) => setProdPrice(e.target.value)}
                placeholder="Price ₹"
                className="h-10 rounded-lg border border-slate-300 px-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                required
              />
              <select
                value={prodBadge}
                onChange={(e) => setProdBadge(e.target.value as HighlightBadge)}
                className="h-10 rounded-lg border border-slate-300 px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                {BADGE_OPTIONS.map((b) => (
                  <option key={b} value={b}>{b === 'None' ? 'No Badge' : b}</option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                type="text"
                value={prodDesc}
                onChange={(e) => setProdDesc(e.target.value)}
                placeholder="Product specification..."
                className="h-10 flex-1 rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              <input
                type="number"
                min={0}
                value={prodStock}
                onChange={(e) => setProdStock(e.target.value)}
                placeholder="Stock"
                className="h-10 w-24 rounded-lg border border-slate-300 px-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              <button
                type="submit"
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[#ff9f00] px-5 text-xs font-extrabold text-slate-950"
              >
                <Plus className="h-4 w-4" />
                Publish SKU
              </button>
            </div>
          </form>

          {/* Products Table with Quick +/- Stock, In/Out Toggle, Badge & Edit Modal */}
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 font-bold text-slate-600 dark:border-slate-800 dark:bg-slate-950">
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Badge</th>
                  <th className="px-4 py-3 text-right">Price</th>
                  <th className="px-4 py-3 text-center">Stock Control (+/-)</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {products.length === 0 ? (
                  <tr data-testid="admin-empty-inventory">
                    <td
                      colSpan={5}
                      className="px-4 py-8 text-center text-xs font-semibold text-slate-500 dark:text-slate-400"
                    >
                      No products added yet — add your first SKU above
                    </td>
                  </tr>
                ) : (
                  products.map((prod) => (
                  <tr key={prod.id}>
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900 dark:text-white">{prod.name}</p>
                      <p className="text-[11px] text-slate-500">{prod.brand} · {prod.category}</p>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        aria-label={`Badge for ${prod.name}`}
                        value={prod.highlightBadge || 'None'}
                        onChange={(e) =>
                          onUpdateProduct(prod.id, { highlightBadge: e.target.value as HighlightBadge })
                        }
                        className="h-8 rounded border border-slate-300 px-2 text-[11px] dark:border-slate-700 dark:bg-slate-950"
                      >
                        {BADGE_OPTIONS.map((b) => (
                          <option key={b} value={b}>{b}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold">
                      {formatCurrencyINR(prod.price)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onUpdateProductStock(prod.id, Math.max(0, prod.stock - 1))}
                          aria-label={`Decrease stock for ${prod.name}`}
                          className="flex h-7 w-7 items-center justify-center rounded border border-slate-300 hover:bg-slate-100"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <input
                          type="number"
                          min={0}
                          value={prod.stock}
                          onChange={(e) =>
                            onUpdateProductStock(prod.id, Math.max(0, Number(e.target.value)))
                          }
                          className="h-7 w-14 rounded border border-slate-300 text-center font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                        />
                        <button
                          type="button"
                          onClick={() => onUpdateProductStock(prod.id, prod.stock + 1)}
                          aria-label={`Increase stock for ${prod.name}`}
                          className="flex h-7 w-7 items-center justify-center rounded border border-slate-300 hover:bg-slate-100"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateProductStock(prod.id, prod.stock > 0 ? 0 : 15)}
                          className={`ml-1 rounded px-2 py-1 text-[10px] font-bold ${
                            prod.stock > 0
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {prod.stock > 0 ? 'In Stock' : 'Out'}
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setEditingProduct(prod)}
                          aria-label={`Edit ${prod.name}`}
                          className="rounded p-1.5 text-[#2874f0] hover:bg-blue-50"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteProduct(prod.id)}
                          aria-label={`Delete ${prod.name}`}
                          className="rounded p-1.5 text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Customer Restock & Price Drop Alerts */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-xs font-extrabold uppercase text-slate-500">
                Back-in-Stock Requests ({restockRequests.length})
              </h3>
              {restockRequests.length === 0 ? (
                <p className="mt-2 text-xs text-slate-400">No out-of-stock requests yet.</p>
              ) : (
                <ul className="mt-2 space-y-1.5 text-xs">
                  {restockRequests.slice(0, 8).map((r) => (
                    <li key={r.id} className="flex justify-between rounded bg-slate-50 px-2.5 py-1.5 dark:bg-slate-950">
                      <span className="font-semibold">{r.productName}</span>
                      <span className="font-mono text-[#2874f0]">{r.whatsapp}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-xs font-extrabold uppercase text-slate-500">
                Price Drop Alerts ({priceDropAlerts.length})
              </h3>
              {priceDropAlerts.length === 0 ? (
                <p className="mt-2 text-xs text-slate-400">No price drop alerts subscribed yet.</p>
              ) : (
                <ul className="mt-2 space-y-1.5 text-xs">
                  {priceDropAlerts.slice(0, 8).map((a) => (
                    <li key={a.id} className="flex justify-between rounded bg-slate-50 px-2.5 py-1.5 dark:bg-slate-950">
                      <span className="font-semibold">{a.productName} (Target ₹{a.targetPrice})</span>
                      <span className="font-mono text-emerald-700">{a.whatsapp}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: 🎮 MANAGE GIFT CARDS */}
      {tab === 'giftcards' && (
        <div className="space-y-5">
          <form onSubmit={handleAddGiftCardSubmit} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
              🎮 Add New Gaming / Digital Gift Card Pack
            </h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-5">
              <select
                value={newGcBrand}
                onChange={(e) => setNewGcBrand(e.target.value as GiftCardBrand)}
                className="h-10 rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                {GIFT_BRANDS.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
              <input
                type="text"
                value={newGcTitle}
                onChange={(e) => setNewGcTitle(e.target.value)}
                placeholder="Pack Title (e.g. Steam ₹750)"
                className="h-10 rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                required
              />
              <input
                type="text"
                value={newGcDenom}
                onChange={(e) => setNewGcDenom(e.target.value)}
                placeholder="Label (e.g. ₹750 Code)"
                className="h-10 rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              <input
                type="number"
                min={1}
                value={newGcPrice}
                onChange={(e) => setNewGcPrice(e.target.value)}
                placeholder="Selling Price ₹"
                className="h-10 rounded-lg border border-slate-300 px-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                required
              />
              <button
                type="submit"
                className="h-10 rounded-lg bg-[#ff9f00] text-xs font-extrabold text-slate-950"
              >
                + Add Gift Card
              </button>
            </div>
          </form>

          <div className="flex flex-wrap gap-2">
            {(['ALL', ...GIFT_BRANDS] as const).map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setGcBrandFilter(b)}
                className={`rounded-lg px-3.5 py-2 text-xs font-bold ${
                  gcBrandFilter === b
                    ? 'bg-[#2874f0] text-white'
                    : 'border border-slate-200 bg-white text-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                {b}
              </button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visibleGiftCards.map((gc) => (
              <div
                key={gc.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 text-xs dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-[#2874f0]">{gc.brand}</span>
                    <p className="text-sm font-extrabold text-slate-900 dark:text-white">{gc.title}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUpdateGiftCard(gc.id, { inStock: !gc.inStock })}
                    className={`rounded px-2 py-1 text-[10px] font-bold ${
                      gc.inStock ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {gc.inStock ? 'In Stock' : 'Out of Stock'}
                  </button>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onUpdateGiftCard(gc.id, { price: Math.max(1, gc.price - 10) })}
                      className="rounded border border-slate-300 px-2 py-1 font-mono text-[11px] font-bold hover:bg-slate-100"
                    >
                      -₹10
                    </button>
                    <input
                      type="number"
                      min={1}
                      value={gc.price}
                      onChange={(e) =>
                        onUpdateGiftCard(gc.id, { price: Math.max(1, Number(e.target.value)) })
                      }
                      aria-label={`Price for ${gc.title}`}
                      className="h-8 w-20 rounded border border-slate-300 text-center font-mono font-extrabold dark:border-slate-700 dark:bg-slate-950"
                    />
                    <button
                      type="button"
                      onClick={() => onUpdateGiftCard(gc.id, { price: gc.price + 10 })}
                      className="rounded border border-slate-300 px-2 py-1 font-mono text-[11px] font-bold hover:bg-slate-100"
                    >
                      +₹10
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteGiftCard(gc.id)}
                    aria-label={`Delete ${gc.title}`}
                    className="text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 6: ANALYTICS & AI STORE INSIGHTS */}
      {tab === 'analytics' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Gross Revenue</p>
              <p className="mt-1 font-mono text-2xl font-extrabold">{formatCurrencyINR(analytics.totalRevenue)}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Delivered Orders</p>
              <p className="mt-1 font-mono text-2xl font-extrabold">
                {analytics.deliveredOrders} / {analytics.totalOrders}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Avg Project Progress</p>
              <p className="mt-1 font-mono text-2xl font-extrabold">{analytics.avgProjectProgress}%</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Low Stock SKUs</p>
              <p className="mt-1 font-mono text-2xl font-extrabold text-amber-600">{analytics.lowStockCount}</p>
            </div>
          </div>

          <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-5 dark:border-blue-900/50 dark:bg-blue-950/30">
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
              <Sparkles className="h-4 w-4 text-[#2874f0]" />
              AI Store Insights &amp; Growth Recommendations
            </h3>
            <ul className="mt-3 space-y-2 text-xs text-slate-700 dark:text-slate-200">
              {aiInsights.map((ins, i) => (
                <li key={i} className="rounded-lg bg-white/80 px-3 py-2 font-medium dark:bg-slate-900">
                  {ins}
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Catalog Valuation by Category
            </h2>
            <div className="mt-4 space-y-3">
              {(() => {
                const maxCatRev = Math.max(1, ...analytics.categoryShare.map((i) => i.revenue));
                return analytics.categoryShare.map((cat) => (
                  <div key={cat.category} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold">
                        {cat.category} ({cat.count})
                      </span>
                      <span className="font-mono">{formatCurrencyINR(cat.revenue)}</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className={`h-full ${theme.primaryBg}`}
                        style={{
                          width: `${Math.min(100, Math.round((cat.revenue / maxCatRev) * 100))}%`,
                        }}
                      />
                    </div>
                  </div>
                ));
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Edit Product Modal */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <h3 className="text-base font-extrabold">Edit Product Details</h3>
              <button type="button" onClick={() => setEditingProduct(null)} className="rounded p-1 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onUpdateProduct(editingProduct.id, editingProduct);
                setEditingProduct(null);
              }}
              className="mt-4 space-y-3 text-xs"
            >
              <input
                type="text"
                value={editingProduct.name}
                onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                className="h-9 w-full rounded-lg border border-slate-300 px-3 dark:border-slate-700 dark:bg-slate-950"
                required
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  value={editingProduct.price}
                  onChange={(e) => setEditingProduct({ ...editingProduct, price: Number(e.target.value) })}
                  className="h-9 rounded-lg border border-slate-300 px-3 font-mono dark:border-slate-700 dark:bg-slate-950"
                  required
                />
                <input
                  type="number"
                  value={editingProduct.stock}
                  onChange={(e) => setEditingProduct({ ...editingProduct, stock: Math.max(0, Number(e.target.value)) })}
                  className="h-9 rounded-lg border border-slate-300 px-3 font-mono dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <textarea
                rows={3}
                value={editingProduct.description}
                onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                className="w-full rounded-lg border border-slate-300 p-3 dark:border-slate-700 dark:bg-slate-950"
              />
              <button type="submit" className="h-10 w-full rounded-xl bg-[#2874f0] font-extrabold text-white">
                Save Changes
              </button>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
