import type { ProductCategory } from '../types';

export interface CategoryMeta {
  id: ProductCategory | 'All';
  label: string;
  shortLabel: string;
  tagline: string;
}

export const CATEGORY_STRIP_ITEMS: CategoryMeta[] = [
  { id: 'All', label: 'For You', shortLabel: 'For You', tagline: 'All curated categories & featured gear' },
  { id: 'Fashion', label: 'Fashion', shortLabel: 'Fashion', tagline: 'Streetwear, tees, footwear & essentials' },
  { id: 'Mobiles', label: 'Mobiles', shortLabel: 'Mobiles', tagline: '5G smartphones, cases & fast chargers' },
  { id: 'Electronics', label: 'Electronics', shortLabel: 'Electronics', tagline: 'Laptops, monitors & smart gadgets' },
  { id: 'Beauty', label: 'Beauty', shortLabel: 'Beauty', tagline: 'Skincare, grooming & daily care' },
  { id: 'Home', label: 'Home', shortLabel: 'Home', tagline: 'Lighting, decor & everyday comfort' },
  { id: 'Appliances', label: 'Appliances', shortLabel: 'Appliances', tagline: 'Smart TVs, air purifiers & kitchen tech' },
  { id: 'Toys & Baby', label: 'Toys & Baby', shortLabel: 'Toys, baby...', tagline: 'STEM kits, plush toys & baby care' },
  { id: 'Food & Health', label: 'Food & Health', shortLabel: 'Food and...', tagline: 'Protein, specialty brew & wellness' },
  { id: 'Auto Acc', label: 'Auto Acc', shortLabel: 'Auto acc...', tagline: 'Helmets, dashcams & vehicle gear' },
  { id: 'Sports', label: 'Sports', shortLabel: 'Sports &...', tagline: 'Cricket, gym & outdoor fitness gear' },
  { id: 'Furniture', label: 'Furniture', shortLabel: 'Furniture', tagline: 'Ergonomic chairs, desks & lounge seating' },
  { id: 'Books', label: 'Books', shortLabel: 'Books', tagline: 'Tech, engineering & bestseller editions' },
  { id: '2 Wheelers', label: '2 Wheelers', shortLabel: '2 Wheele...', tagline: 'Electric scooters, riding gear & EV locks' },
  { id: 'Audio', label: 'Audio', shortLabel: 'Audio', tagline: 'ANC headphones, studio DACs & speakers' },
  { id: 'Wearables', label: 'Wearables', shortLabel: 'Wearables', tagline: 'Titanium smartwatches & fitness bands' },
  { id: 'Hardware', label: 'Hardware', shortLabel: 'Hardware', tagline: 'Keyboards, e-ink folios & creator gear' },
  { id: 'Carry', label: 'Carry', shortLabel: 'Carry', tagline: 'Ballistic packs, slings & travel sleeves' },
  { id: 'Home Lab', label: 'Home Lab', shortLabel: 'Home Lab', tagline: 'Desk lamps, brewers & workstation lights' },
  { id: 'Accessories', label: 'Accessories', shortLabel: 'Accesso...', tagline: 'Thunderbolt hubs, GaN bricks & trays' },
];

export const ALL_PRODUCT_CATEGORIES: ProductCategory[] = CATEGORY_STRIP_ITEMS.filter(
  (item): item is CategoryMeta & { id: ProductCategory } => item.id !== 'All',
).map((item) => item.id);
