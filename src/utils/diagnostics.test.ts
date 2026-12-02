import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_APP_CONFIG } from '../data/seed';
import type { Order, Product, Project } from '../types';
import { applyDiagnosticRepairs, scanAppHealth } from './diagnostics';

const FIXTURE_PRODUCTS: Product[] = [
  {
    id: 'prod-1',
    name: 'Test SKU',
    brand: 'Karto Studio',
    category: 'Audio',
    price: 1999,
    stock: 10,
    rating: 4.8,
    description: 'Studio headphones',
    published: true,
    createdBy: 'test',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
];

const FIXTURE_ORDERS: Order[] = [
  {
    id: 'ord-1',
    ownerId: 'u1',
    orderNumber: 'KRT-1001',
    totalAmount: 1999,
    itemCount: 1,
    itemsSummary: 'Test SKU',
    paymentMethod: 'UPI',
    paymentStatus: 'Paid',
    deliveryStatus: 'Order Placed',
    encryptedPii: '',
    etaLabel: 'Confirmed',
    mfaVerified: true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
];

const FIXTURE_PROJECTS: Project[] = [];

test('scanAppHealth reports healthy state on clean seed data', () => {
  const report = scanAppHealth({
    appConfig: SEED_APP_CONFIG,
    products: FIXTURE_PRODUCTS,
    orders: FIXTURE_ORDERS,
    projects: FIXTURE_PROJECTS,
    runtimeErrors: [],
    corruptStorageKeys: [],
  });
  assert.equal(report.healthy, true);
  assert.equal(report.issueCount, 0);
});

test('scanAppHealth detects and applyDiagnosticRepairs fixes broken config, prices, duplicates, and runtime errors', () => {
  const brokenConfig = {
    ...SEED_APP_CONFIG,
    brandName: '',
    freeShippingThreshold: -100,
    footerNote: 'x'.repeat(165),
  };
  const brokenProducts = [
    { ...FIXTURE_PRODUCTS[0], price: -50, stock: -3 },
    { ...FIXTURE_PRODUCTS[0] }, // duplicate id
  ];
  const brokenOrders = [
    { ...FIXTURE_ORDERS[0], etaLabel: 'E'.repeat(80) },
  ];

  const report = scanAppHealth({
    appConfig: brokenConfig,
    products: brokenProducts,
    orders: brokenOrders,
    projects: FIXTURE_PROJECTS,
    runtimeErrors: ['TypeError: sample glitch'],
    corruptStorageKeys: ['kartoops_wishlist'],
  });

  assert.equal(report.healthy, false);
  assert.ok(report.issueCount >= 6);

  const repaired = applyDiagnosticRepairs({
    appConfig: brokenConfig,
    products: brokenProducts,
    orders: brokenOrders,
    projects: FIXTURE_PROJECTS,
    runtimeErrors: ['TypeError: sample glitch'],
    corruptStorageKeys: ['kartoops_wishlist'],
  });

  assert.ok(repaired.appConfig.brandName.length > 0);
  assert.equal(repaired.appConfig.freeShippingThreshold, 999);
  assert.equal(repaired.appConfig.footerNote.length, 140);
  assert.equal(repaired.products.length, 1);
  assert.ok(repaired.products[0].price > 0);
  assert.equal(repaired.products[0].stock, 0);
  assert.equal(repaired.orders[0].etaLabel.length, 64);
  assert.ok(repaired.fixes.length >= 6);
});
