export const BLUEPRINT_LIMITS = {
  idPattern: /^[a-zA-Z0-9_-]{1,128}$/,
  productNameMax: 120,
  productBrandMax: 60,
  productDescMax: 800,
  projectTitleMax: 120,
  projectClientMax: 80,
  taskTitleMax: 160,
  supportBodyMax: 1000,
  phoneE164Pattern: /^\+?[1-9]\d{7,14}$/,
  indianMobilePattern: /^[6-9]\d{9}$/,
  upiPattern: /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9]{2,32}$/,
  postalPattern: /^[a-zA-Z0-9\s-]{4,12}$/,
  indianPinPattern: /^[1-9]\d{5}$/,
} as const;

export function sanitizeText(input: string, maxLength: number): string {
  return input.trim().slice(0, maxLength);
}

export function isValidPhone(phone: string): boolean {
  const normalized = phone.replace(/[\s()-]/g, '');
  return BLUEPRINT_LIMITS.phoneE164Pattern.test(normalized);
}

export function extractTenDigitIndianMobile(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

export function isValidIndianMobile(phone: string): boolean {
  const ten = extractTenDigitIndianMobile(phone);
  if (!BLUEPRINT_LIMITS.indianMobilePattern.test(ten)) {
    return false;
  }
  // Reject repeating fake digits like 9999999999, 8888888888, 6666666666
  if (/^(\d)\1{9}$/.test(ten)) {
    return false;
  }
  // Reject obvious sequential fake numbers
  if (ten === '9876543210' || ten === '1234567890' || ten === '6789012345') {
    return false;
  }
  return true;
}

export function normalizePhone(phone: string): string {
  const cleaned = phone.replace(/[\s()-]/g, '');
  return cleaned.startsWith('+') ? cleaned : `+91${cleaned}`;
}

export function isValidUpiId(upiId: string): boolean {
  return BLUEPRINT_LIMITS.upiPattern.test(upiId.trim());
}

export function isValidPostalCode(postal: string): boolean {
  return BLUEPRINT_LIMITS.postalPattern.test(postal.trim());
}

export function isValidIndianPincode(pin: string): boolean {
  return BLUEPRINT_LIMITS.indianPinPattern.test(pin.trim());
}

export function validateCheckoutShipping(input: {
  fullName: string;
  phone: string;
  address: string;
  postalCode: string;
}): string | null {
  if (input.fullName.trim().length < 2) return 'Please enter your full recipient name.';
  if (!isValidPhone(input.phone)) return 'Enter a valid phone number (8-15 digits, e.g. +919876543210).';
  if (input.address.trim().length < 8) return 'Enter a complete delivery street address.';
  if (!isValidPostalCode(input.postalCode)) return 'Enter a valid postal or PIN code.';
  return null;
}

export function validateFakeOrderGuard(input: {
  fullName: string;
  phone: string;
  address: string;
  postalCode: string;
}): string | null {
  if (input.fullName.trim().length < 2) {
    return 'Please enter your full recipient name.';
  }
  if (!isValidIndianMobile(input.phone)) {
    return 'Fake Order Guard: Enter a genuine 10-digit Indian mobile number starting with 6-9 (no dummy repeating digits).';
  }
  if (input.address.trim().length < 10) {
    return 'Fake Order Guard: Please enter a complete delivery address (at least 10 characters with house/street/landmark).';
  }
  if (!isValidIndianPincode(input.postalCode) && !isValidPostalCode(input.postalCode)) {
    return 'Enter a valid 6-digit Indian Pincode (e.g. 560001).';
  }
  return null;
}

export function isValidBgmiPlayerId(playerId: string): boolean {
  return /^\d{8,14}$/.test(playerId.trim());
}

export function sanitizeCustomBannerHtml(rawHtml: string): string {
  if (!rawHtml || typeof rawHtml !== 'string') return '';
  return rawHtml
    .replace(/<\s*(script|iframe|object|embed|applet|link|meta|base)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|iframe|object|embed|applet|link|meta|base)[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript\s*:/gi, '')
    .replace(/expression\s*\(/gi, '')
    .slice(0, 6000);
}
