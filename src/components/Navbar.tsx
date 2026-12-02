import {
  Bell,
  Briefcase,
  ChevronRight,
  Coins,
  CreditCard,
  ExternalLink,
  Gamepad2,
  Grid,
  Headphones,
  Heart,
  Home,
  Lock,
  LogOut,
  MapPin,
  Menu,
  Mic,
  Moon,
  Package,
  Plus,
  Search,
  ShieldCheck,
  ShoppingCart,
  Store,
  Sun,
  UserCircle2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ALL_PRODUCT_CATEGORIES } from '../constants/categories';
import type {
  AccentColor,
  AddressEntry,
  AppSection,
  KioskSession,
  Product,
  ProductCategory,
  ThemePreset,
} from '../types';
import { formatCoins, formatCurrencyINR } from '../utils/commerce';
import { getAccentTheme, getThemePreset } from '../utils/theme';
import { isValidIndianMobile, isValidIndianPincode } from '../utils/validation';
import { CategoryDuotoneIcon, CategoryStrip } from './CategoryStrip';
import { PWAInstallButton } from './PWAInstallButton';

interface NavbarProps {
  activeSection: AppSection;
  onNavigate: (section: AppSection) => void;
  cartCount: number;
  ordersCount: number;
  wishlistCount: number;
  oopsCoins: number;
  avatarDataUrl?: string;
  onOpenCart: () => void;
  selectedCategory: ProductCategory | 'All';
  onSelectCategory: (category: ProductCategory | 'All') => void;
  onOpenWishlist: () => void;
  unreadNotifications: number;
  userDisplayName: string | null;
  userEmail: string | null;
  isPhoneVerified: boolean;
  kioskSession: KioskSession;
  onOpenAuth: (preferredView?: 'signup' | 'signin') => void;
  onLogoutAll: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  announcement: string;
  brandName: string;
  accentColor: AccentColor;
  themePreset?: ThemePreset;
  primaryCtaLabel: string;
  searchQuery: string;
  onSearchChange: (val: string) => void;
  onSearchSubmit: (val: string) => void;
  onBrowseCatalog: () => void;
  searchPlaceholders: string[];
  products: Product[];
  onQuickSelectProduct: (product: Product) => void;
  addresses: AddressEntry[];
  selectedAddressId?: string;
  onSelectAddress: (id: string) => void;
  onAddAddress: (addr: Omit<AddressEntry, 'id'>) => void;
}

const DEFAULT_SEARCH_HINTS = [
  'Search shoes...',
  'Search t-shirt...',
  'Search phone...',
  'Search Steam gift card...',
  'Search BGMI UC...',
  'Search headphones...',
];

export function Navbar({
  activeSection,
  onNavigate,
  cartCount,
  ordersCount,
  wishlistCount,
  oopsCoins,
  avatarDataUrl,
  onOpenCart,
  selectedCategory,
  onSelectCategory,
  onOpenWishlist,
  unreadNotifications,
  userDisplayName,
  userEmail,
  isPhoneVerified,
  kioskSession,
  onOpenAuth,
  onLogoutAll,
  darkMode,
  onToggleDarkMode,
  announcement,
  brandName,
  accentColor,
  themePreset,
  primaryCtaLabel,
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  onBrowseCatalog,
  searchPlaceholders,
  products,
  onQuickSelectProduct,
  addresses,
  selectedAddressId,
  onSelectAddress,
  onAddAddress,
}: NavbarProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [hintIndex, setHintIndex] = useState(0);
  const [typedLength, setTypedLength] = useState(0);
  const [searchFocused, setSearchFocused] = useState(false);
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceFallbackOpen, setVoiceFallbackOpen] = useState(false);
  const [voiceInputDraft, setVoiceInputDraft] = useState('');
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [showAddAddressForm, setShowAddAddressForm] = useState(false);

  // Add new address form state
  const [addrLabel, setAddrLabel] = useState<'HOME' | 'WORK' | 'OTHER'>('HOME');
  const [addrName, setAddrName] = useState(userDisplayName || '');
  const [addrPhone, setAddrPhone] = useState('');
  const [addrStreet, setAddrStreet] = useState('');
  const [addrCity, setAddrCity] = useState('');
  const [addrPin, setAddrPin] = useState('');
  const [addrError, setAddrError] = useState('');

  const searchWrapRef = useRef<HTMLDivElement>(null);
  const theme = getAccentTheme(accentColor);
  const preset = getThemePreset(themePreset);

  const activeHints =
    searchPlaceholders.length > 0 ? searchPlaceholders : DEFAULT_SEARCH_HINTS;

  const selectedAddress =
    addresses.find((a) => a.id === selectedAddressId) || addresses[0] || null;

  useEffect(() => {
    const currentPhrase = activeHints[hintIndex % activeHints.length] || 'Search products...';
    if (typedLength < currentPhrase.length) {
      const charTimer = setTimeout(() => setTypedLength((prev) => prev + 1), 65);
      return () => clearTimeout(charTimer);
    }
    const pauseTimer = setTimeout(() => {
      setTypedLength(0);
      setHintIndex((prev) => (prev + 1) % activeHints.length);
    }, 1800);
    return () => clearTimeout(pauseTimer);
  }, [activeHints, hintIndex, typedLength]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const currentPhrase = activeHints[hintIndex % activeHints.length] || 'Search products...';
  const animatedPlaceholderText = currentPhrase.slice(0, typedLength);

  const liveMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter(
        (p) =>
          p.published &&
          (p.name.toLowerCase().includes(q) ||
            p.brand.toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q)),
      )
      .slice(0, 6);
  }, [products, searchQuery]);

  const isLoggedIn = Boolean(
    userEmail || userDisplayName || isPhoneVerified || kioskSession.authenticated,
  );

  const navigateAndClose = (section: AppSection) => {
    onNavigate(section);
    setDrawerOpen(false);
  };

  const applyVoiceTranscript = async (transcript: string) => {
    try {
      const resp = await fetch('/api/ai/voice-intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript }),
      });
      const data = (await resp.json()) as { query?: string };
      const q = data.query || transcript;
      onSearchChange(q);
      onSearchSubmit(q);
    } catch {
      onSearchChange(transcript);
      onSearchSubmit(transcript);
    }
  };

  const handleVoiceSearchClick = () => {
    type SpeechRecognitionCtor = new () => {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: () => void;
    };
    const w = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const Recognition = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Recognition) {
      setVoiceFallbackOpen(true);
      return;
    }
    try {
      const rec = new Recognition();
      rec.lang = 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      setVoiceListening(true);
      rec.onresult = (ev) => {
        const spoken = ev.results?.[0]?.[0]?.transcript || '';
        if (spoken.trim()) {
          void applyVoiceTranscript(spoken.trim());
        }
        setVoiceListening(false);
      };
      rec.onerror = () => {
        setVoiceListening(false);
        setVoiceFallbackOpen(true);
      };
      rec.onend = () => setVoiceListening(false);
      rec.start();
    } catch {
      setVoiceListening(false);
      setVoiceFallbackOpen(true);
    }
  };

  const handleSaveNewAddress = (e: React.FormEvent) => {
    e.preventDefault();
    setAddrError('');
    if (addrName.trim().length < 2) {
      setAddrError('Enter recipient full name.');
      return;
    }
    if (!isValidIndianMobile(addrPhone)) {
      setAddrError('Enter valid 10-digit Indian mobile number (6-9 start, no dummy digits).');
      return;
    }
    if (addrStreet.trim().length < 8) {
      setAddrError('Enter full house/flat, street & landmark (min 8 chars).');
      return;
    }
    if (!isValidIndianPincode(addrPin)) {
      setAddrError('Enter valid 6-digit Indian Pincode.');
      return;
    }
    onAddAddress({
      label: addrLabel,
      fullName: addrName.trim(),
      phone: addrPhone.trim(),
      street: addrStreet.trim(),
      city: addrCity.trim() || 'India',
      postalCode: addrPin.trim(),
    });
    setAddrStreet('');
    setAddrCity('');
    setAddrPin('');
    setShowAddAddressForm(false);
    setAddressModalOpen(false);
  };

  return (
    <>
      <header className={`sticky top-0 z-40 border-b text-white shadow-sm ${preset.headerBg} ${preset.headerBorder}`}>
        {/* Row 1: Flipkart Royal Blue Hybrid Top Bar */}
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6 lg:px-8">
          {/* Left: 3-Line Menu + Brand */}
          <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open 3-line navigation menu"
              aria-expanded={drawerOpen}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-white/15 px-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/25 whitespace-nowrap"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Menu</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('store')}
              className="flex items-center gap-1.5 truncate font-display text-base font-extrabold tracking-tight text-white sm:text-xl"
            >
              <span className="truncate">{brandName}</span>
              <span className="hidden rounded bg-amber-300 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-950 sm:inline">
                Plus
              </span>
            </button>
          </div>

          {/* Right Quick Actions: Oops Coins, Right-Upper Current Address, Track Order, Login/Profile, Cart */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {/* Current Address Right-Upper Corner Chip */}
            <button
              type="button"
              onClick={() => setAddressModalOpen(true)}
              className="hidden lg:inline-flex h-9 items-center gap-1.5 rounded-lg bg-white/12 px-2.5 text-left text-[11px] text-white hover:bg-white/20"
              title="Change delivery address"
            >
              <MapPin className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
              <span className="max-w-[165px] truncate font-medium">
                {selectedAddress
                  ? `${selectedAddress.city} ${selectedAddress.postalCode}`
                  : '+ Add Delivery Address'}
              </span>
            </button>

            {/* Gift Cards Top Shortcut */}
            <button
              type="button"
              onClick={() => onNavigate('gift-cards')}
              className={`hidden md:inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeSection === 'gift-cards'
                  ? 'bg-amber-300 text-slate-950'
                  : 'bg-white/15 text-white hover:bg-white/25'
              }`}
            >
              <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Gift Cards</span>
            </button>

            {/* Oops Coin Wallet Pill */}
            <button
              type="button"
              onClick={() => onNavigate('tracking')}
              title="KartoOps Coins Wallet (1 Coin = ₹1, max 20% discount)"
              className="inline-flex h-9 items-center gap-1 rounded-lg bg-amber-400/20 px-2.5 text-xs font-bold text-amber-200 ring-1 ring-amber-300/40 hover:bg-amber-400/30 whitespace-nowrap"
            >
              <Coins className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              <span className="font-mono tabular-nums">{formatCoins(oopsCoins)}</span>
              <span className="hidden sm:inline text-[11px]">Coins</span>
            </button>

            {/* Track Order Desktop Button */}
            <button
              type="button"
              onClick={() => onNavigate('tracking')}
              className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-lg bg-white/12 px-2.5 text-xs font-semibold text-white hover:bg-white/20 whitespace-nowrap"
            >
              <Package className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Track Order</span>
            </button>

            {/* Login / Profile */}
            <button
              type="button"
              onClick={() => onOpenAuth(isLoggedIn ? undefined : 'signin')}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-2.5 sm:px-3 text-xs font-bold text-[#2874f0] shadow-xs transition-colors hover:bg-blue-50 whitespace-nowrap"
            >
              {avatarDataUrl ? (
                <img src={avatarDataUrl} alt="" className="h-5 w-5 rounded-full object-cover" />
              ) : kioskSession.authenticated ? (
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
              ) : (
                <UserCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span className="max-w-[85px] truncate">
                {kioskSession.authenticated
                  ? kioskSession.operatorName
                  : userDisplayName || 'Login'}
              </span>
            </button>

            {/* Cart with Vibrant Red Badge (#ff3b30) */}
            <button
              type="button"
              onClick={onOpenCart}
              aria-label={`Open my cart with ${cartCount} items`}
              className="relative inline-flex h-9 items-center gap-1.5 rounded-lg bg-white/15 px-3 text-xs font-bold text-white hover:bg-white/25 whitespace-nowrap"
            >
              <ShoppingCart className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Cart</span>
              {cartCount > 0 && (
                <span className="inline-flex min-w-[20px] h-5 items-center justify-center rounded-full bg-[#ff3b30] px-1.5 text-[11px] font-extrabold text-white tabular-nums shadow-xs">
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Row 2: Wide White Live Search Bar + Voice Search + Search + Browse Catalog */}
        <div className="border-t border-white/15 bg-black/10">
          <div ref={searchWrapRef} className="relative mx-auto max-w-7xl px-3 py-2 sm:px-6 lg:px-8">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setSearchFocused(false);
                onSearchSubmit(searchQuery);
              }}
              className="flex flex-wrap items-center gap-2 sm:flex-nowrap"
            >
              <div className="relative min-w-0 flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                {!searchQuery && !searchFocused && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-9 right-10 flex items-center truncate text-sm text-slate-400"
                  >
                    <span>{animatedPlaceholderText}</span>
                    <span className="ml-0.5 inline-block h-4 w-[1.5px] animate-pulse bg-[#2874f0]" />
                  </span>
                )}
                <input
                  type="search"
                  aria-label="Search products by name, brand, or category"
                  value={searchQuery}
                  onFocus={() => setSearchFocused(true)}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder={searchFocused ? currentPhrase : ''}
                  className="h-10 w-full rounded-lg border-0 bg-white pl-9 pr-10 text-sm text-slate-900 shadow-xs focus:ring-2 focus:ring-amber-300 focus:outline-none sm:h-11"
                />
                <button
                  type="button"
                  onClick={handleVoiceSearchClick}
                  aria-label="Voice Search"
                  title="Voice Search (Speak product name)"
                  className={`absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md transition-colors ${
                    voiceListening
                      ? 'animate-pulse bg-red-100 text-red-600'
                      : 'text-slate-500 hover:bg-slate-100 hover:text-[#2874f0]'
                  }`}
                >
                  <Mic className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="flex w-full items-center gap-2 sm:w-auto shrink-0">
                <button
                  type="submit"
                  className="inline-flex h-10 sm:h-11 flex-1 sm:flex-none items-center justify-center gap-1.5 rounded-lg bg-[#ff9f00] px-4 text-xs font-bold text-slate-950 transition-colors hover:bg-[#f39300] whitespace-nowrap"
                >
                  <Search className="h-3.5 w-3.5" aria-hidden="true" />
                  Search
                </button>

                <button
                  type="button"
                  onClick={onBrowseCatalog}
                  className="inline-flex h-10 sm:h-11 flex-1 sm:flex-none items-center justify-center rounded-lg bg-white/15 px-3.5 text-xs font-semibold text-white ring-1 ring-white/30 transition-colors hover:bg-white/25 whitespace-nowrap"
                >
                  {primaryCtaLabel || 'Browse Catalog'}
                </button>
              </div>
            </form>

            {/* Live Instant Search Dropdown with Thumbnail + Price */}
            {searchFocused && searchQuery.trim().length > 0 && (
              <div className="absolute inset-x-3 top-full z-50 mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-2xl sm:inset-x-6 lg:inset-x-8 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
                {liveMatches.length === 0 ? (
                  <p className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                    No instant matches for &ldquo;{searchQuery}&rdquo; — press Search or try Gift Cards!
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {liveMatches.map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setSearchFocused(false);
                            onQuickSelectProduct(item);
                          }}
                          className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/70"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            {item.imageUrl ? (
                              <img
                                src={item.imageUrl}
                                alt=""
                                className="h-10 w-10 shrink-0 rounded-lg object-cover"
                              />
                            ) : (
                              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800">
                                <CategoryDuotoneIcon category={item.category} className="h-6 w-6" />
                              </span>
                            )}
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                                {item.name}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {item.brand} · {item.category}
                              </p>
                            </div>
                          </div>
                          <span className="font-mono text-xs font-bold text-[#2874f0] dark:text-amber-400 whitespace-nowrap">
                            {formatCurrencyINR(item.price)}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Real-Time Category Strip */}
      <CategoryStrip
        selectedCategory={selectedCategory}
        isGiftCardsActive={activeSection === 'gift-cards'}
        onSelectCategory={(cat) => {
          onSelectCategory(cat);
          onNavigate('store');
        }}
        onOpenGiftCards={() => onNavigate('gift-cards')}
      />

      {/* Compact Single-Line Address Bar + Utility Links */}
      <div className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/80">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-3 py-2 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => setAddressModalOpen(true)}
            className="flex min-w-0 flex-1 items-center gap-2 text-left text-xs text-slate-700 hover:text-[#2874f0] dark:text-slate-300"
          >
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#2874f0]" aria-hidden="true" />
            {selectedAddress ? (
              <span className="truncate">
                <strong className="mr-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                  {selectedAddress.label}
                </strong>
                <span>
                  {selectedAddress.street}, {selectedAddress.city} - {selectedAddress.postalCode}
                </span>
              </span>
            ) : (
              <span className="truncate font-semibold text-[#2874f0]">
                + Add New Delivery Address
              </span>
            )}
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
          </button>

          <div className="hidden md:flex items-center gap-3 shrink-0 text-xs">
            <span className="max-w-[260px] truncate text-slate-500 dark:text-slate-400">
              {announcement}
            </span>
            <button
              type="button"
              onClick={onOpenWishlist}
              className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-[#2874f0] dark:text-slate-300"
            >
              <Heart className="h-3.5 w-3.5 text-rose-500" aria-hidden="true" />
              Wishlist ({wishlistCount})
            </button>
            <button
              type="button"
              onClick={() => onNavigate('support')}
              className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-[#2874f0] dark:text-slate-300"
            >
              <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
              Support
            </button>
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Admin
            </button>
            <PWAInstallButton />
            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Bottom 5-Tab Thumb Navigation (Home, Categories, Oops Coins, Wishlist, Profile) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid h-14 grid-cols-5 border-t border-slate-200 bg-white/95 backdrop-blur-md md:hidden dark:border-slate-800 dark:bg-slate-950/95"
      >
        <button
          type="button"
          onClick={() => onNavigate('store')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
            activeSection === 'store' ? 'text-[#2874f0] dark:text-blue-400' : 'text-slate-500'
          }`}
        >
          <Home className="h-4 w-4" aria-hidden="true" />
          <span>Home</span>
        </button>

        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-slate-500"
        >
          <Grid className="h-4 w-4" aria-hidden="true" />
          <span>Categories</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('gift-cards')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
            activeSection === 'gift-cards' ? 'text-[#2874f0] dark:text-amber-400' : 'text-slate-500'
          }`}
        >
          <Coins className="h-4 w-4 text-amber-500" aria-hidden="true" />
          <span>{formatCoins(oopsCoins)} Coins</span>
        </button>

        <button
          type="button"
          onClick={onOpenWishlist}
          className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-slate-500"
        >
          <Heart className="h-4 w-4" aria-hidden="true" />
          <span>Wishlist</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('tracking')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
            activeSection === 'tracking' ? 'text-[#2874f0] dark:text-blue-400' : 'text-slate-500'
          }`}
        >
          <UserCircle2 className="h-4 w-4" aria-hidden="true" />
          <span>Profile</span>
        </button>
      </nav>

      {/* Smooth Animated Sliding 3-Line Navigation Drawer */}
      <div
        className={`fixed inset-0 z-50 flex transition-opacity duration-300 ${
          drawerOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        }`}
        role="dialog"
        aria-modal="true"
        aria-hidden={!drawerOpen}
        aria-label="All navigation options"
      >
        <div
          className={`flex h-full w-full max-w-xs sm:max-w-sm flex-col border-r border-slate-200 bg-white shadow-2xl transition-transform duration-300 ease-out dark:border-slate-800 dark:bg-slate-950 ${
            drawerOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className={`flex items-center justify-between px-5 py-4 text-white ${preset.headerBg}`}>
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                onOpenAuth(isLoggedIn ? undefined : 'signin');
              }}
              className="flex min-w-0 items-center gap-3 text-left"
            >
              {avatarDataUrl ? (
                <img src={avatarDataUrl} alt="" className="h-9 w-9 rounded-full object-cover ring-2 ring-white" />
              ) : (
                <UserCircle2 className="h-8 w-8 shrink-0" aria-hidden="true" />
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-bold leading-tight">
                  Hello,{' '}
                  {kioskSession.authenticated
                    ? kioskSession.operatorName
                    : userDisplayName || 'Sign In'}
                </p>
                <p className="truncate text-[11px] text-white/85">
                  {kioskSession.authenticated
                    ? 'Admin Kiosk Active · Persistent'
                    : userEmail
                      ? `${userEmail} · Stay Logged In`
                      : 'Sign Up or Sign In permanently'}
                </p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close navigation menu"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white/90 hover:bg-white/15"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto p-5">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                My Shopping, Coins &amp; Orders
              </p>
              <div className="mt-2 grid gap-1">
                <button
                  type="button"
                  onClick={() => navigateAndClose('store')}
                  className="flex min-h-[40px] items-center justify-between rounded-lg px-3 text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-900"
                >
                  <span className="flex items-center gap-3">
                    <Store className="h-4 w-4 text-[#2874f0]" />
                    Browse {brandName} Store
                  </span>
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                </button>

                <button
                  type="button"
                  onClick={() => navigateAndClose('gift-cards')}
                  className="flex min-h-[40px] items-center justify-between rounded-lg px-3 text-sm font-semibold text-slate-900 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-slate-900"
                >
                  <span className="flex items-center gap-3">
                    <Gamepad2 className="h-4 w-4 text-amber-500" />
                    🎮 Gaming &amp; Digital Gift Cards
                  </span>
                  <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                    2% OFF
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => navigateAndClose('tracking')}
                  className="flex min-h-[40px] items-center justify-between rounded-lg px-3 text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-900"
                >
                  <span className="flex items-center gap-3">
                    <Package className="h-4 w-4 text-slate-500" />
                    My Orders, Profile &amp; Tracking
                  </span>
                  <span className="font-mono text-xs font-semibold text-slate-500">{ordersCount}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onOpenCart();
                  }}
                  className="flex min-h-[40px] items-center justify-between rounded-lg px-3 text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-900"
                >
                  <span className="flex items-center gap-3">
                    <ShoppingCart className="h-4 w-4 text-slate-500" />
                    My Cart &amp; Checkout
                  </span>
                  <span className="font-mono text-xs font-semibold text-slate-500">{cartCount}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onOpenWishlist();
                  }}
                  className="flex min-h-[40px] items-center justify-between rounded-lg px-3 text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-900"
                >
                  <span className="flex items-center gap-3">
                    <Heart className="h-4 w-4 text-rose-500" />
                    Saved Wishlist
                  </span>
                  <span className="font-mono text-xs font-semibold text-slate-500">{wishlistCount}</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigateAndClose('tracking')}
                  className="flex min-h-[40px] items-center justify-between rounded-lg px-3 text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-900"
                >
                  <span className="flex items-center gap-3">
                    <Bell className="h-4 w-4 text-slate-500" />
                    Alerts &amp; Oops Coins ({formatCoins(oopsCoins)})
                  </span>
                  <span className="font-mono text-xs font-semibold text-slate-500">{unreadNotifications}</span>
                </button>
              </div>
            </div>

            <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Shop by Category
              </p>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {ALL_PRODUCT_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      onSelectCategory(cat);
                      navigateAndClose('store');
                    }}
                    className={`min-h-[36px] rounded-lg border px-2.5 text-left text-xs font-medium ${
                      selectedCategory === cat
                        ? 'border-[#2874f0] bg-blue-50 text-[#2874f0] dark:bg-blue-950/50 dark:text-blue-300'
                        : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Support, Billing &amp; Admin AI
              </p>
              <div className="mt-2 grid gap-1">
                <button
                  type="button"
                  onClick={() => navigateAndClose('support')}
                  className="flex min-h-[40px] items-center justify-between rounded-lg px-3 text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-900"
                >
                  <span className="flex items-center gap-3">
                    <Headphones className="h-4 w-4 text-slate-500" />
                    24×7 Support Desk
                  </span>
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                </button>

                <a
                  href="https://discord.gg/SS9YpekrD"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-[40px] items-center justify-between rounded-lg px-3 text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-900"
                >
                  <span className="flex items-center gap-3">
                    <ExternalLink className="h-4 w-4 text-indigo-500" />
                    Join Discord Server
                  </span>
                  <span className="text-[11px] text-slate-400">discord.gg</span>
                </a>

                <button
                  type="button"
                  onClick={() => navigateAndClose('billing')}
                  className="flex min-h-[40px] items-center justify-between rounded-lg px-3 text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-900"
                >
                  <span className="flex items-center gap-3">
                    <CreditCard className="h-4 w-4 text-slate-500" />
                    Billing &amp; Receipts
                  </span>
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                </button>

                <button
                  type="button"
                  onClick={() => navigateAndClose('projects')}
                  className="flex min-h-[40px] items-center justify-between rounded-lg px-3 text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-900"
                >
                  <span className="flex items-center gap-3">
                    <Briefcase className="h-4 w-4 text-slate-500" />
                    Projects Workspace
                  </span>
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                </button>

                <button
                  type="button"
                  onClick={() => navigateAndClose('admin')}
                  className="flex min-h-[40px] items-center justify-between rounded-lg px-3 text-sm font-semibold text-slate-900 hover:bg-slate-100 dark:text-white dark:hover:bg-slate-900"
                >
                  <span className="flex items-center gap-3">
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    Admin AI Edit &amp; Kiosk
                  </span>
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                </button>
              </div>
            </div>

            {/* Privacy & 48-Hour Defective Item Guarantee */}
            <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-3.5 text-xs dark:border-blue-900/40 dark:bg-blue-950/30">
              <p className="font-bold text-slate-900 dark:text-white">
                Privacy &amp; 48-Hour Defective Item Policy
              </p>
              <p className="mt-1 leading-relaxed text-slate-600 dark:text-slate-300">
                We respect your privacy and keep your personal details 100% safe. If you receive a
                defective, damaged, or wrong item, contact us within 48 hours with a photo/video for
                a free replacement or full refund. Your information is only used to process orders and
                resolve support issues quickly.
              </p>
            </div>
          </div>

          <div className="space-y-2.5 border-t border-slate-200 px-5 py-3.5 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <PWAInstallButton />
              <button
                type="button"
                onClick={onToggleDarkMode}
                className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
              >
                {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                {darkMode ? 'Light' : 'Dark'}
              </button>
            </div>

            {isLoggedIn ? (
              <button
                type="button"
                onClick={() => {
                  onLogoutAll();
                  setDrawerOpen(false);
                }}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 text-xs font-semibold text-red-700 hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Log Out
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onOpenAuth('signin');
                }}
                className={`inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg px-4 text-xs font-semibold text-white ${theme.primaryBg} ${theme.primaryHoverBg}`}
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                Login
              </button>
            )}
          </div>
        </div>

        <button
          type="button"
          aria-label="Close menu backdrop"
          onClick={() => setDrawerOpen(false)}
          className="flex-1 bg-slate-950/50 backdrop-blur-xs"
        />
      </div>

      {/* Voice Search Prompt Fallback Modal */}
      {voiceFallbackOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <Mic className="h-4 w-4 text-[#2874f0]" />
                AI Voice &amp; Natural Language Search
              </h2>
              <button
                type="button"
                onClick={() => setVoiceFallbackOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Speak or type naturally (e.g., &ldquo;show me running shoes&rdquo; or &ldquo;wireless headphones&rdquo;).
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (voiceInputDraft.trim()) {
                  void applyVoiceTranscript(voiceInputDraft.trim());
                  setVoiceFallbackOpen(false);
                  setVoiceInputDraft('');
                }
              }}
              className="mt-4 flex gap-2"
            >
              <input
                type="text"
                value={voiceInputDraft}
                onChange={(e) => setVoiceInputDraft(e.target.value)}
                placeholder="e.g. show me sneakers or titanium watch..."
                className="h-10 flex-1 rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                autoFocus
              />
              <button
                type="submit"
                className="h-10 rounded-lg bg-[#2874f0] px-4 text-xs font-bold text-white"
              >
                Find
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Select or Change Delivery Address Modal */}
      {addressModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="addr-modal-title"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <h2 id="addr-modal-title" className="text-base font-bold text-slate-900 dark:text-white">
                Select or Change Delivery Address
              </h2>
              <button
                type="button"
                onClick={() => setAddressModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5">
              {addresses.length === 0 && !showAddAddressForm && (
                <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                  No delivery addresses saved yet. Add your real address to save it permanently.
                </p>
              )}
              {addresses.map((addr) => {
                const isSelected = selectedAddress?.id === addr.id;
                return (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() => {
                      onSelectAddress(addr.id);
                      setAddressModalOpen(false);
                    }}
                    className={`w-full rounded-xl border p-3.5 text-left transition-colors ${
                      isSelected
                        ? 'border-[#2874f0] bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/30'
                        : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="rounded bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-800 dark:bg-slate-700 dark:text-slate-100">
                        {addr.label}
                      </span>
                      {isSelected && (
                        <span className="text-[11px] font-bold text-[#2874f0]">Current Address</span>
                      )}
                    </div>
                    <p className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                      {addr.fullName} · {addr.phone}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {addr.street}, {addr.city} - {addr.postalCode}
                    </p>
                  </button>
                );
              })}
            </div>

            {!showAddAddressForm ? (
              <button
                type="button"
                onClick={() => setShowAddAddressForm(true)}
                className="mt-4 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[#2874f0] bg-blue-50/40 text-xs font-bold text-[#2874f0] hover:bg-blue-50 dark:bg-blue-950/20"
              >
                <Plus className="h-4 w-4" />
                + Add New Delivery Address
              </button>
            ) : (
              <form onSubmit={handleSaveNewAddress} className="mt-4 space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                <p className="text-xs font-bold text-slate-900 dark:text-white">Add New Address</p>
                {addrError && <p className="text-xs font-medium text-red-600">{addrError}</p>}
                <div className="flex gap-2">
                  {(['HOME', 'WORK', 'OTHER'] as const).map((lbl) => (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => setAddrLabel(lbl)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                        addrLabel === lbl
                          ? 'bg-[#2874f0] text-white'
                          : 'border border-slate-200 text-slate-600'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <input
                    type="text"
                    value={addrName}
                    onChange={(e) => setAddrName(e.target.value)}
                    placeholder="Full Name"
                    className="h-9 rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                    required
                  />
                  <input
                    type="tel"
                    value={addrPhone}
                    onChange={(e) => setAddrPhone(e.target.value)}
                    placeholder="10-digit Mobile"
                    className="h-9 rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                    required
                  />
                </div>
                <input
                  type="text"
                  value={addrStreet}
                  onChange={(e) => setAddrStreet(e.target.value)}
                  placeholder="House No, Street, Area, Landmark"
                  className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                  required
                />
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <input
                    type="text"
                    value={addrCity}
                    onChange={(e) => setAddrCity(e.target.value)}
                    placeholder="City"
                    className="h-9 rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                    required
                  />
                  <input
                    type="text"
                    value={addrPin}
                    onChange={(e) => setAddrPin(e.target.value)}
                    placeholder="6-digit Pincode"
                    className="h-9 rounded-lg border border-slate-300 px-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                    required
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="h-9 flex-1 rounded-lg bg-[#2874f0] text-xs font-bold text-white"
                  >
                    Save &amp; Select Address
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddAddressForm(false)}
                    className="h-9 rounded-lg border border-slate-300 px-3 text-xs"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
