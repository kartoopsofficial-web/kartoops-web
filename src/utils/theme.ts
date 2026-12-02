import type { AccentColor, ThemePreset } from '../types';

export interface AccentThemeClasses {
  label: string;
  swatchBg: string;
  primaryBg: string;
  primaryHoverBg: string;
  accentText: string;
  accentUnderline: string;
  softBadge: string;
  rangeAccent: string;
}

export const ACCENT_THEMES: Record<AccentColor, AccentThemeClasses> = {
  blue: {
    label: 'Flipkart Royal Blue',
    swatchBg: 'bg-[#2874f0]',
    primaryBg: 'bg-[#2874f0]',
    primaryHoverBg: 'hover:bg-[#1f62d4]',
    accentText: 'text-[#2874f0] dark:text-blue-400',
    accentUnderline: 'bg-[#2874f0] dark:bg-blue-400',
    softBadge: 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300',
    rangeAccent: 'accent-[#2874f0]',
  },
  emerald: {
    label: 'Emerald Green',
    swatchBg: 'bg-emerald-700',
    primaryBg: 'bg-emerald-700',
    primaryHoverBg: 'hover:bg-emerald-800',
    accentText: 'text-emerald-700 dark:text-emerald-400',
    accentUnderline: 'bg-emerald-700 dark:bg-emerald-400',
    softBadge: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300',
    rangeAccent: 'accent-emerald-700',
  },
  indigo: {
    label: 'Royal Indigo',
    swatchBg: 'bg-indigo-700',
    primaryBg: 'bg-indigo-700',
    primaryHoverBg: 'hover:bg-indigo-800',
    accentText: 'text-indigo-700 dark:text-indigo-400',
    accentUnderline: 'bg-indigo-700 dark:bg-indigo-400',
    softBadge: 'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-300',
    rangeAccent: 'accent-indigo-700',
  },
  amber: {
    label: 'Amazon Gold / Amber',
    swatchBg: 'bg-amber-600',
    primaryBg: 'bg-amber-600',
    primaryHoverBg: 'hover:bg-amber-700',
    accentText: 'text-amber-700 dark:text-amber-400',
    accentUnderline: 'bg-amber-600 dark:bg-amber-400',
    softBadge: 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300',
    rangeAccent: 'accent-amber-600',
  },
  rose: {
    label: 'Crimson Rose',
    swatchBg: 'bg-rose-700',
    primaryBg: 'bg-rose-700',
    primaryHoverBg: 'hover:bg-rose-800',
    accentText: 'text-rose-700 dark:text-rose-400',
    accentUnderline: 'bg-rose-700 dark:bg-rose-400',
    softBadge: 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300',
    rangeAccent: 'accent-rose-700',
  },
};

export interface PresetStyle {
  label: string;
  headerBg: string;
  headerBorder: string;
  ctaAmazonBg: string;
}

export const THEME_PRESETS: Record<ThemePreset, PresetStyle> = {
  'flipkart-hybrid': {
    label: 'Flipkart + Amazon Hybrid',
    headerBg: 'bg-[#2874f0]',
    headerBorder: 'border-[#1f62d4]',
    ctaAmazonBg: 'bg-[#ff9f00] hover:bg-[#f39300] text-slate-950',
  },
  'black-gold': {
    label: 'Black & Gold Luxury',
    headerBg: 'bg-[#131921]',
    headerBorder: 'border-amber-500/40',
    ctaAmazonBg: 'bg-[#febd69] hover:bg-[#f3a847] text-slate-950',
  },
  diwali: {
    label: 'Great Indian Festival',
    headerBg: 'bg-gradient-to-r from-[#2874f0] via-indigo-700 to-amber-600',
    headerBorder: 'border-amber-400/50',
    ctaAmazonBg: 'bg-[#ff9f00] hover:bg-[#e58e00] text-slate-950',
  },
  emerald: {
    label: 'Emerald Commerce',
    headerBg: 'bg-emerald-700',
    headerBorder: 'border-emerald-800',
    ctaAmazonBg: 'bg-amber-400 hover:bg-amber-500 text-slate-950',
  },
};

export function getAccentTheme(color: AccentColor | undefined): AccentThemeClasses {
  if (color && color in ACCENT_THEMES) {
    return ACCENT_THEMES[color];
  }
  return ACCENT_THEMES.blue;
}

export function getThemePreset(preset: ThemePreset | undefined): PresetStyle {
  if (preset && preset in THEME_PRESETS) {
    return THEME_PRESETS[preset];
  }
  return THEME_PRESETS['flipkart-hybrid'];
}
