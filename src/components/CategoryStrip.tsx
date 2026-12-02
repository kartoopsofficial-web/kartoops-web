import { CATEGORY_STRIP_ITEMS } from '../constants/categories';
import type { ProductCategory } from '../types';

export function CategoryDuotoneIcon({
  category,
  className = 'h-7 w-7',
}: {
  category: ProductCategory | 'All' | 'GiftCards';
  className?: string;
}) {
  const stroke = 'currentColor';
  const accent = '#facc15';

  switch (category) {
    case 'GiftCards':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <rect x="6" y="10" width="24" height="16" rx="4" fill="#ffffff" stroke={stroke} strokeWidth="1.8" />
          <circle cx="13" cy="18" r="2.6" fill={accent} stroke={stroke} strokeWidth="1.4" />
          <circle cx="22.5" cy="16.5" r="1.4" fill={stroke} />
          <circle cx="25" cy="19.5" r="1.4" fill="#2874f0" />
          <path d="M11.5 18H14.5M13 16.5V19.5" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );

    case 'All':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <path
            d="M8.5 12.5C8.5 11.4 9.4 10.5 10.5 10.5H25.5C26.6 10.5 27.5 11.4 27.5 12.5L29 27C29.15 28.45 28 29.7 26.55 29.7H9.45C8 29.7 6.85 28.45 7 27L8.5 12.5Z"
            fill="#ffffff"
            stroke={stroke}
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path
            d="M13.5 10.5V8.8C13.5 6.4 15.5 4.5 18 4.5C20.5 4.5 22.5 6.4 22.5 8.8V10.5"
            stroke={stroke}
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <path
            d="M13.5 16.5C14 19.3 15.8 20.8 18 20.8C20.2 20.8 22 19.3 22.5 16.5H13.5Z"
            fill={accent}
            stroke={stroke}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'Fashion':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <path
            d="M13 7.5L7.5 10.2L5.5 16L9.5 17.4L10.5 14V28.5H25.5V14L26.5 17.4L30.5 16L28.5 10.2L23 7.5C21.8 9.2 20 10.2 18 10.2C16 10.2 14.2 9.2 13 7.5Z"
            fill="#ffffff"
            stroke={stroke}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <rect x="10.8" y="24.2" width="14.4" height="3.8" fill={accent} />
          <path d="M10.5 24.2H25.5" stroke={stroke} strokeWidth="1.5" />
        </svg>
      );

    case 'Mobiles':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <rect x="10.5" y="5" width="15" height="26" rx="2.8" fill="#ffffff" stroke={stroke} strokeWidth="1.8" />
          <rect x="11.4" y="24.5" width="13.2" height="5.6" rx="1.4" fill={accent} />
          <line x1="15.5" y1="8.2" x2="20.5" y2="8.2" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="18" cy="27.3" r="1.2" fill={stroke} />
        </svg>
      );

    case 'Electronics':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <rect x="8" y="8" width="20" height="14.5" rx="2" fill="#ffffff" stroke={stroke} strokeWidth="1.8" />
          <path
            d="M5.5 25.5C5.5 24.4 6.4 23.5 7.5 23.5H28.5C29.6 23.5 30.5 24.4 30.5 25.5V27C30.5 27.8 29.8 28.5 29 28.5H7C6.2 28.5 5.5 27.8 5.5 27V25.5Z"
            fill={accent}
            stroke={stroke}
            strokeWidth="1.7"
          />
          <line x1="15.5" y1="26" x2="20.5" y2="26" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );

    case 'Beauty':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <path d="M15 14V7.5L21 5.5V14H15Z" fill={accent} stroke={stroke} strokeWidth="1.7" strokeLinejoin="round" />
          <rect x="13.5" y="14" width="9" height="4.5" rx="0.8" fill="#ffffff" stroke={stroke} strokeWidth="1.7" />
          <rect x="12" y="18.5" width="12" height="11.5" rx="1.6" fill="#ffffff" stroke={stroke} strokeWidth="1.8" />
        </svg>
      );

    case 'Home':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <path d="M12.5 7H23.5L26 17.5H10L12.5 7Z" fill="#ffffff" stroke={stroke} strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M12.7 7.6H23.3L24 10.6H12L12.7 7.6Z" fill={accent} />
          <line x1="18" y1="17.5" x2="18" y2="28.5" stroke={stroke} strokeWidth="1.9" strokeLinecap="round" />
          <line x1="12.5" y1="28.5" x2="23.5" y2="28.5" stroke={stroke} strokeWidth="1.9" strokeLinecap="round" />
        </svg>
      );

    case 'Appliances':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <rect x="6" y="8" width="24" height="16.5" rx="1.8" fill="#ffffff" stroke={stroke} strokeWidth="1.8" />
          <rect x="6.8" y="20.8" width="22.4" height="3" fill={accent} />
          <line x1="18" y1="24.5" x2="18" y2="28.5" stroke={stroke} strokeWidth="1.8" />
          <line x1="12" y1="28.5" x2="24" y2="28.5" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    case 'Toys & Baby':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="11.5" cy="9.5" r="3" fill="#ffffff" stroke={stroke} strokeWidth="1.7" />
          <circle cx="24.5" cy="9.5" r="3" fill="#ffffff" stroke={stroke} strokeWidth="1.7" />
          <circle cx="18" cy="14" r="6.5" fill="#ffffff" stroke={stroke} strokeWidth="1.8" />
          <ellipse cx="18" cy="24.5" rx="6.8" ry="5.8" fill="#ffffff" stroke={stroke} strokeWidth="1.8" />
          <circle cx="18" cy="15.2" r="2.6" fill={accent} stroke={stroke} strokeWidth="1.3" />
          <circle cx="15.5" cy="12.5" r="0.9" fill={stroke} />
          <circle cx="20.5" cy="12.5" r="0.9" fill={stroke} />
        </svg>
      );

    case 'Food & Health':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <rect x="13" y="6" width="10" height="4" rx="1" fill="#ffffff" stroke={stroke} strokeWidth="1.8" />
          <rect x="10.5" y="10" width="15" height="20" rx="2.5" fill="#ffffff" stroke={stroke} strokeWidth="1.8" />
          <rect x="11.3" y="16" width="13.4" height="7" fill={accent} stroke={stroke} strokeWidth="1.3" />
        </svg>
      );

    case 'Auto Acc':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <path
            d="M8.5 19C8.5 12.2 13 7.5 19.2 7.5C25.2 7.5 29 11.8 29 17.8V24.5C29 26.4 27.4 28 25.5 28H11.5C9.8 28 8.5 26.6 8.5 25V19Z"
            fill="#ffffff"
            stroke={stroke}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M18.5 13.5H28.5V20.5H20L18.5 13.5Z" fill={accent} stroke={stroke} strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      );

    case 'Sports':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <path d="M20.5 7L24 10.5L14.5 20L11 16.5L20.5 7Z" fill="#ffffff" stroke={stroke} strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M22.2 8.7L27.5 3.8" stroke={stroke} strokeWidth="2.1" strokeLinecap="round" />
          <circle cx="13" cy="24.5" r="4.2" fill={accent} stroke={stroke} strokeWidth="1.7" />
        </svg>
      );

    case 'Furniture':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <path d="M10.5 17V10.5C10.5 9.1 11.6 8 13 8H23C24.4 8 25.5 9.1 25.5 10.5V17" fill="#ffffff" stroke={stroke} strokeWidth="1.8" />
          <path
            d="M7 16.5C7 15.4 7.9 14.5 9 14.5C10.1 14.5 11 15.4 11 16.5V21H25V16.5C25 15.4 25.9 14.5 27 14.5C28.1 14.5 29 15.4 29 16.5V24.5C29 25.6 28.1 26.5 27 26.5H9C7.9 26.5 7 25.6 7 24.5V16.5Z"
            fill={accent}
            stroke={stroke}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <line x1="10.5" y1="26.5" x2="10.5" y2="29.5" stroke={stroke} strokeWidth="1.9" strokeLinecap="round" />
          <line x1="25.5" y1="26.5" x2="25.5" y2="29.5" stroke={stroke} strokeWidth="1.9" strokeLinecap="round" />
        </svg>
      );

    case 'Books':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <rect x="9.5" y="6.5" width="17" height="23" rx="2" fill="#ffffff" stroke={stroke} strokeWidth="1.8" />
          <rect x="9.5" y="6.5" width="4.8" height="23" rx="1" fill={accent} stroke={stroke} strokeWidth="1.7" />
          <line x1="17.5" y1="12.5" x2="23" y2="12.5" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
          <line x1="17.5" y1="16.5" x2="21.5" y2="16.5" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case '2 Wheelers':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="11" cy="25.5" r="3.6" fill={accent} stroke={stroke} strokeWidth="1.7" />
          <circle cx="25.5" cy="25.5" r="3.6" fill={accent} stroke={stroke} strokeWidth="1.7" />
          <path d="M11 22H18.5L22 14.5H25.5M22 14.5L20 9.5H23.5M9.5 18.5H15.5L17 22" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'Audio':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <path d="M9 19V17C9 12 13 8 18 8C23 8 27 12 27 17V19" stroke={stroke} strokeWidth="1.9" strokeLinecap="round" />
          <rect x="7" y="18" width="5" height="9" rx="2" fill={accent} stroke={stroke} strokeWidth="1.7" />
          <rect x="24" y="18" width="5" height="9" rx="2" fill={accent} stroke={stroke} strokeWidth="1.7" />
        </svg>
      );

    case 'Wearables':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <path d="M14 5.5H22V10H14V5.5ZM14 26H22V30.5H14V26Z" fill="#ffffff" stroke={stroke} strokeWidth="1.7" />
          <rect x="11" y="10" width="14" height="16" rx="3" fill={accent} stroke={stroke} strokeWidth="1.8" />
          <path d="M18 14.5V18L20.5 19.5" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case 'Hardware':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <rect x="6" y="12" width="24" height="13" rx="2" fill="#ffffff" stroke={stroke} strokeWidth="1.8" />
          <rect x="9.5" y="15.5" width="17" height="2.4" rx="0.8" fill={accent} />
          <rect x="11.5" y="20" width="13" height="2.2" rx="0.8" fill={stroke} />
        </svg>
      );

    case 'Carry':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <path d="M14.5 9V7.5C14.5 6.4 15.4 5.5 16.5 5.5H19.5C20.6 5.5 21.5 6.4 21.5 7.5V9" stroke={stroke} strokeWidth="1.7" />
          <rect x="9.5" y="9" width="17" height="20.5" rx="4" fill="#ffffff" stroke={stroke} strokeWidth="1.8" />
          <rect x="12.5" y="18.5" width="11" height="7" rx="1.8" fill={accent} stroke={stroke} strokeWidth="1.5" />
        </svg>
      );

    case 'Home Lab':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <path d="M12 13H23L24.5 26H10.5L12 13Z" fill="#ffffff" stroke={stroke} strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M13 10.5H22" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
          <path d="M23.5 16.5H27.5L29 14" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" />
          <rect x="11.5" y="21.5" width="12" height="3.5" fill={accent} />
        </svg>
      );

    case 'Accessories':
    default:
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <rect x="9" y="12" width="18" height="12" rx="2.2" fill="#ffffff" stroke={stroke} strokeWidth="1.8" />
          <rect x="12" y="16" width="12" height="4" rx="1" fill={accent} stroke={stroke} strokeWidth="1.4" />
          <line x1="14" y1="8.5" x2="14" y2="12" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
          <line x1="22" y1="8.5" x2="22" y2="12" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
  }
}

interface CategoryStripProps {
  selectedCategory: ProductCategory | 'All';
  isGiftCardsActive: boolean;
  onSelectCategory: (cat: ProductCategory | 'All') => void;
  onOpenGiftCards: () => void;
}

export function CategoryStrip({
  selectedCategory,
  isGiftCardsActive,
  onSelectCategory,
  onOpenGiftCards,
}: CategoryStripProps) {
  return (
    <div
      className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950"
      aria-label="Shop by category section bar"
    >
      <div className="mx-auto max-w-7xl px-2 sm:px-6 lg:px-8">
        <div
          className="flex items-stretch gap-1 overflow-x-auto py-2 sm:gap-2.5 sm:py-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          role="tablist"
          aria-label="Real-time category sections"
        >
          {/* Dedicated Gaming Gift Cards Quick Tab */}
          <button
            type="button"
            role="tab"
            aria-selected={isGiftCardsActive}
            onClick={onOpenGiftCards}
            className={`group relative flex shrink-0 flex-col items-center justify-start gap-1 px-2.5 pt-1 pb-2 text-center transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 sm:min-w-[78px] ${
              isGiftCardsActive
                ? 'text-[#2874f0] dark:text-amber-400'
                : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            <span
              className={`flex h-11 w-11 items-center justify-center rounded-xl transition-colors sm:h-12 sm:w-12 ${
                isGiftCardsActive
                  ? 'bg-amber-100 text-slate-900 dark:bg-amber-500/20 dark:text-amber-300'
                  : 'bg-amber-50/80 text-slate-800 group-hover:bg-amber-100 dark:bg-slate-900 dark:text-amber-300'
              }`}
            >
              <CategoryDuotoneIcon category="GiftCards" className="h-7 w-7 sm:h-8 sm:w-8" />
            </span>
            <span className="max-w-[78px] truncate text-[11px] font-bold leading-tight sm:text-xs">
              🎮 Gift Cards
            </span>
            {isGiftCardsActive && (
              <span
                aria-hidden="true"
                className="absolute inset-x-2 bottom-0 h-[3px] rounded-full bg-[#2874f0] dark:bg-amber-400"
              />
            )}
          </button>

          {CATEGORY_STRIP_ITEMS.map((item) => {
            const active = !isGiftCardsActive && selectedCategory === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                title={item.label}
                onClick={() => onSelectCategory(item.id)}
                className={`group relative flex shrink-0 flex-col items-center justify-start gap-1 px-2.5 pt-1 pb-2 text-center transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 sm:min-w-[74px] sm:px-2.5 ${
                  active
                    ? 'text-[#2874f0] dark:text-white'
                    : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <span
                  className={`flex h-11 w-11 items-center justify-center rounded-xl transition-colors sm:h-12 sm:w-12 ${
                    active
                      ? 'bg-sky-100/95 text-slate-900 dark:bg-sky-900/45 dark:text-slate-100'
                      : 'bg-transparent text-slate-800 group-hover:bg-slate-100 dark:text-slate-200 dark:group-hover:bg-slate-900'
                  }`}
                >
                  <CategoryDuotoneIcon category={item.id} className="h-7 w-7 sm:h-8 sm:w-8" />
                </span>
                <span
                  className={`max-w-[76px] truncate text-[11px] leading-tight sm:text-xs ${
                    active ? 'font-bold text-[#2874f0] dark:text-white' : 'font-medium'
                  }`}
                >
                  {item.shortLabel}
                </span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-2 bottom-0 h-[3px] rounded-full bg-[#2874f0] dark:bg-blue-400"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
