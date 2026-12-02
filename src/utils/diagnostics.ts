import { SEED_APP_CONFIG } from '../data/seed';
import type {
  AccentColor,
  AppConfig,
  DeliveryStatus,
  DiagnosticIssue,
  DiagnosticReport,
  GiftCardPack,
  Order,
  Product,
  Project,
} from '../types';
import { sanitizeCustomBannerHtml } from './validation';

const VALID_ACCENTS = new Set<AccentColor>(['blue', 'emerald', 'indigo', 'amber', 'rose']);
const VALID_DELIVERY_STATUSES = new Set<DeliveryStatus>([
  'Order Placed',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
]);

export interface DiagnosticsInput {
  appConfig: AppConfig;
  products: Product[];
  orders: Order[];
  projects: Project[];
  giftCards?: GiftCardPack[];
  runtimeErrors: string[];
  corruptStorageKeys?: string[];
}

export function scanAppHealth(input: DiagnosticsInput): DiagnosticReport {
  const issues: DiagnosticIssue[] = [];

  if (!input.appConfig.brandName?.trim()) {
    issues.push({
      id: 'cfg-brand-empty',
      severity: 'high',
      area: 'config',
      message: 'Store brand name is empty.',
      autoFixable: true,
    });
  }
  if (!VALID_ACCENTS.has(input.appConfig.accentColor)) {
    issues.push({
      id: 'cfg-accent-invalid',
      severity: 'medium',
      area: 'config',
      message: `Invalid accent color "${String(input.appConfig.accentColor)}".`,
      autoFixable: true,
    });
  }
  if (
    typeof input.appConfig.freeShippingThreshold !== 'number' ||
    !Number.isFinite(input.appConfig.freeShippingThreshold) ||
    input.appConfig.freeShippingThreshold < 0
  ) {
    issues.push({
      id: 'cfg-threshold-invalid',
      severity: 'medium',
      area: 'config',
      message: 'Free shipping threshold is negative or invalid.',
      autoFixable: true,
    });
  }
  if ((input.appConfig.footerNote || '').length > 140) {
    issues.push({
      id: 'cfg-footer-oversized',
      severity: 'medium',
      area: 'config',
      message: 'Footer note exceeds 140-character Firestore limit.',
      autoFixable: true,
    });
  }
  if (!Array.isArray(input.appConfig.searchPlaceholders) || input.appConfig.searchPlaceholders.length === 0) {
    issues.push({
      id: 'cfg-search-placeholders',
      severity: 'low',
      area: 'config',
      message: 'Animated search placeholder suggestions are missing.',
      autoFixable: true,
    });
  }
  if (input.appConfig.customBannerHtml && /<script|on[a-z]+=/i.test(input.appConfig.customBannerHtml)) {
    issues.push({
      id: 'cfg-banner-unsafe',
      severity: 'high',
      area: 'config',
      message: 'Custom AI banner HTML contains unsafe inline scripts/handlers.',
      autoFixable: true,
    });
  }

  const seenProdIds = new Set<string>();
  for (const prod of input.products) {
    if (seenProdIds.has(prod.id)) {
      issues.push({
        id: `prod-dup-${prod.id}`,
        severity: 'high',
        area: 'products',
        message: `Duplicate product ID "${prod.id}" causes React key glitches.`,
        autoFixable: true,
      });
    }
    seenProdIds.add(prod.id);

    if (!Number.isFinite(prod.price) || prod.price <= 0) {
      issues.push({
        id: `prod-price-${prod.id}`,
        severity: 'high',
        area: 'products',
        message: `Product "${prod.name}" has invalid price (${prod.price}).`,
        autoFixable: true,
      });
    }
    if (!Number.isFinite(prod.stock) || prod.stock < 0) {
      issues.push({
        id: `prod-stock-${prod.id}`,
        severity: 'medium',
        area: 'products',
        message: `Product "${prod.name}" has negative stock (${prod.stock}).`,
        autoFixable: true,
      });
    }
    if (prod.imageUrl && (/^javascript:/i.test(prod.imageUrl) || prod.imageUrl.includes('undefined'))) {
      issues.push({
        id: `prod-img-${prod.id}`,
        severity: 'medium',
        area: 'products',
        message: `Product "${prod.name}" has a broken image URL.`,
        autoFixable: true,
      });
    }
  }

  for (const gc of input.giftCards || []) {
    if (!Number.isFinite(gc.price) || gc.price <= 0) {
      issues.push({
        id: `gc-price-${gc.id}`,
        severity: 'high',
        area: 'giftcards',
        message: `Gift card "${gc.title}" has invalid price (${gc.price}).`,
        autoFixable: true,
      });
    }
  }

  const seenOrderIds = new Set<string>();
  for (const ord of input.orders) {
    if (seenOrderIds.has(ord.id)) {
      issues.push({
        id: `ord-dup-${ord.id}`,
        severity: 'high',
        area: 'orders',
        message: `Duplicate order ID "${ord.id}" detected.`,
        autoFixable: true,
      });
    }
    seenOrderIds.add(ord.id);

    if (!VALID_DELIVERY_STATUSES.has(ord.deliveryStatus)) {
      issues.push({
        id: `ord-status-${ord.id}`,
        severity: 'high',
        area: 'orders',
        message: `Order ${ord.orderNumber} has invalid delivery status.`,
        autoFixable: true,
      });
    }
    if (!ord.etaLabel?.trim() || ord.etaLabel.length > 64) {
      issues.push({
        id: `ord-eta-${ord.id}`,
        severity: 'low',
        area: 'orders',
        message: `Order ${ord.orderNumber} ETA note is empty or exceeds 64 chars.`,
        autoFixable: true,
      });
    }
    if (!Number.isFinite(ord.totalAmount) || ord.totalAmount < 0) {
      issues.push({
        id: `ord-amt-${ord.id}`,
        severity: 'high',
        area: 'orders',
        message: `Order ${ord.orderNumber} has invalid total amount.`,
        autoFixable: true,
      });
    }
  }

  const seenProjIds = new Set<string>();
  for (const proj of input.projects) {
    if (seenProjIds.has(proj.id)) {
      issues.push({
        id: `proj-dup-${proj.id}`,
        severity: 'high',
        area: 'projects',
        message: `Duplicate project ID "${proj.id}" detected.`,
        autoFixable: true,
      });
    }
    seenProjIds.add(proj.id);

    if (!Number.isFinite(proj.progress) || proj.progress < 0 || proj.progress > 100) {
      issues.push({
        id: `proj-prog-${proj.id}`,
        severity: 'medium',
        area: 'projects',
        message: `Project "${proj.title}" progress (${proj.progress}%) is out of 0-100 range.`,
        autoFixable: true,
      });
    }
  }

  for (const key of input.corruptStorageKeys || []) {
    issues.push({
      id: `storage-${key}`,
      severity: 'high',
      area: 'storage',
      message: `Corrupt local cache key "${key}" detected.`,
      autoFixable: true,
    });
  }

  input.runtimeErrors.forEach((errMsg, idx) => {
    issues.push({
      id: `runtime-${idx}`,
      severity: 'high',
      area: 'runtime',
      message: `Runtime error caught: ${errMsg.slice(0, 120)}`,
      autoFixable: true,
    });
  });

  return {
    healthy: issues.length === 0,
    issueCount: issues.length,
    issues,
    scannedAt: new Date().toISOString(),
  };
}

export function applyDiagnosticRepairs(input: DiagnosticsInput): {
  appConfig: AppConfig;
  products: Product[];
  orders: Order[];
  projects: Project[];
  giftCards: GiftCardPack[];
  fixes: string[];
} {
  const fixes: string[] = [];

  const cfg = { ...input.appConfig };
  if (!cfg.brandName?.trim()) {
    cfg.brandName = SEED_APP_CONFIG.brandName;
    fixes.push('Restored missing store brand name.');
  }
  if (!VALID_ACCENTS.has(cfg.accentColor)) {
    cfg.accentColor = 'blue';
    fixes.push('Reset invalid accent color to Flipkart Royal Blue.');
  }
  if (typeof cfg.freeShippingThreshold !== 'number' || !Number.isFinite(cfg.freeShippingThreshold) || cfg.freeShippingThreshold < 0) {
    cfg.freeShippingThreshold = 999;
    fixes.push('Normalized negative/invalid free shipping threshold to ₹999.');
  }
  if ((cfg.footerNote || '').length > 140) {
    cfg.footerNote = cfg.footerNote.slice(0, 140);
    fixes.push('Trimmed footer tagline to stay within Firestore 140-char constraint.');
  }
  if (!Array.isArray(cfg.searchPlaceholders) || cfg.searchPlaceholders.length === 0) {
    cfg.searchPlaceholders = SEED_APP_CONFIG.searchPlaceholders;
    fixes.push('Restored animated search suggestions.');
  }
  if (cfg.customBannerHtml && /<script|on[a-z]+=/i.test(cfg.customBannerHtml)) {
    cfg.customBannerHtml = sanitizeCustomBannerHtml(cfg.customBannerHtml);
    fixes.push('Sanitized unsafe script tags from custom HTML banner.');
  }

  const prodSeen = new Set<string>();
  const products: Product[] = [];
  for (const prod of input.products) {
    if (prodSeen.has(prod.id)) {
      fixes.push(`Removed duplicate product entry "${prod.name}".`);
      continue;
    }
    prodSeen.add(prod.id);
    const nextProd = { ...prod };
    if (!Number.isFinite(nextProd.price) || nextProd.price <= 0) {
      nextProd.price = 999;
      fixes.push(`Repaired invalid price on "${nextProd.name}" -> ₹999.`);
    }
    if (!Number.isFinite(nextProd.stock) || nextProd.stock < 0) {
      nextProd.stock = 0;
      fixes.push(`Normalized negative stock on "${nextProd.name}" -> 0.`);
    }
    if (
      nextProd.imageUrl &&
      (/^javascript:/i.test(nextProd.imageUrl) || nextProd.imageUrl.includes('undefined'))
    ) {
      delete nextProd.imageUrl;
      fixes.push(`Removed broken image URL from "${nextProd.name}".`);
    }
    products.push(nextProd);
  }

  const giftCards: GiftCardPack[] = (input.giftCards || []).map((gc) => {
    if (!Number.isFinite(gc.price) || gc.price <= 0) {
      fixes.push(`Fixed invalid gift card price on "${gc.title}" -> ₹99.`);
      return { ...gc, price: 99 };
    }
    return gc;
  });

  const ordSeen = new Set<string>();
  const orders: Order[] = [];
  for (const ord of input.orders) {
    if (ordSeen.has(ord.id)) {
      fixes.push(`Removed duplicate order entry ${ord.orderNumber}.`);
      continue;
    }
    ordSeen.add(ord.id);
    const nextOrd = { ...ord };
    if (!VALID_DELIVERY_STATUSES.has(nextOrd.deliveryStatus)) {
      nextOrd.deliveryStatus = 'Order Placed';
      fixes.push(`Normalized invalid delivery status on ${nextOrd.orderNumber}.`);
    }
    if (!nextOrd.etaLabel?.trim()) {
      nextOrd.etaLabel = 'Order Confirmed — Tracking Active';
      fixes.push(`Added missing tracking ETA on ${nextOrd.orderNumber}.`);
    } else if (nextOrd.etaLabel.length > 64) {
      nextOrd.etaLabel = nextOrd.etaLabel.slice(0, 64);
      fixes.push(`Trimmed oversized ETA note on ${nextOrd.orderNumber} to 64 chars.`);
    }
    if (!Number.isFinite(nextOrd.totalAmount) || nextOrd.totalAmount < 0) {
      nextOrd.totalAmount = 0;
      fixes.push(`Fixed invalid amount on ${nextOrd.orderNumber}.`);
    }
    orders.push(nextOrd);
  }

  const projSeen = new Set<string>();
  const projects: Project[] = [];
  for (const proj of input.projects) {
    if (projSeen.has(proj.id)) {
      fixes.push(`Removed duplicate project "${proj.title}".`);
      continue;
    }
    projSeen.add(proj.id);
    const nextProj = { ...proj };
    if (!Number.isFinite(nextProj.progress) || nextProj.progress < 0 || nextProj.progress > 100) {
      nextProj.progress = Math.max(0, Math.min(100, Number(nextProj.progress) || 0));
      fixes.push(`Clamped progress % on "${nextProj.title}".`);
    }
    projects.push(nextProj);
  }

  if ((input.corruptStorageKeys || []).length > 0) {
    fixes.push(`Cleared ${input.corruptStorageKeys!.length} corrupt local cache key(s).`);
  }
  if (input.runtimeErrors.length > 0) {
    fixes.push(`Cleared ${input.runtimeErrors.length} captured runtime error alert(s).`);
  }

  return { appConfig: cfg, products, orders, projects, giftCards, fixes };
}
