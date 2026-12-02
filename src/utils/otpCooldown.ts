export interface OtpCooldownRecord {
  wrongAttempts: number;
  cooldownLevel: 0 | 1 | 2;
  blockedUntil: number;
}

const COOLDOWN_STORAGE_KEY = 'kartoops_otp_cooldowns_v1';
export const THIRTY_MINUTES_MS = 30 * 60 * 1000;
export const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

export function isValidEmailFormat(email: string): boolean {
  const trimmed = email.trim();
  if (trimmed.length < 5 || trimmed.length > 160) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

export interface PasswordStrengthResult {
  valid: boolean;
  label: 'Too Short' | 'Weak' | 'Medium' | 'Strong';
  score: 0 | 1 | 2 | 3;
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  if (password.length < 6) {
    return { valid: false, label: 'Too Short', score: 0 };
  }
  let checks = 0;
  if (password.length >= 8) checks += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) checks += 1;
  if (/\d/.test(password) || /[^a-zA-Z0-9]/.test(password)) checks += 1;

  if (checks >= 3) return { valid: true, label: 'Strong', score: 3 };
  if (checks >= 1) return { valid: true, label: 'Medium', score: 2 };
  return { valid: true, label: 'Weak', score: 1 };
}

function normalizeCooldownKey(target: string): string {
  return target.trim().toLowerCase();
}

function readCooldownMap(): Record<string, OtpCooldownRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(COOLDOWN_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, OtpCooldownRecord>) : {};
  } catch {
    return {};
  }
}

function writeCooldownMap(map: Record<string, OtpCooldownRecord>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(COOLDOWN_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function getOtpCooldownState(
  target: string,
  now = Date.now(),
  storeMap?: Record<string, OtpCooldownRecord>,
): { isBlocked: boolean; remainingMs: number; record: OtpCooldownRecord } {
  const key = normalizeCooldownKey(target);
  const map = storeMap ?? readCooldownMap();
  const existing = map[key] || { wrongAttempts: 0, cooldownLevel: 0, blockedUntil: 0 };
  const remainingMs = Math.max(0, existing.blockedUntil - now);
  return {
    isBlocked: remainingMs > 0,
    remainingMs,
    record: existing,
  };
}

export function recordWrongOtpAttempt(
  target: string,
  now = Date.now(),
  storeMap?: Record<string, OtpCooldownRecord>,
): {
  record: OtpCooldownRecord;
  triggeredCooldown: 'none' | '30m' | '2h';
  attemptsRemainingBeforeLock: number;
} {
  const key = normalizeCooldownKey(target);
  const map = storeMap ?? readCooldownMap();
  const prev = map[key] || { wrongAttempts: 0, cooldownLevel: 0, blockedUntil: 0 };

  const nextWrong = prev.wrongAttempts + 1;
  let nextLevel: 0 | 1 | 2 = prev.cooldownLevel;
  let nextBlockedUntil = prev.blockedUntil;
  let triggeredCooldown: 'none' | '30m' | '2h' = 'none';

  // First 3 wrong attempts -> 30 minutes cooldown
  // After 3 more wrong attempts (6 total) -> 2 hours cooldown
  if (prev.cooldownLevel === 0 && nextWrong >= 3) {
    nextLevel = 1;
    nextBlockedUntil = now + THIRTY_MINUTES_MS;
    triggeredCooldown = '30m';
  } else if (prev.cooldownLevel >= 1 && nextWrong >= 6 && nextWrong % 3 === 0) {
    nextLevel = 2;
    nextBlockedUntil = now + TWO_HOURS_MS;
    triggeredCooldown = '2h';
  }

  const nextRecord: OtpCooldownRecord = {
    wrongAttempts: nextWrong,
    cooldownLevel: nextLevel,
    blockedUntil: nextBlockedUntil,
  };
  map[key] = nextRecord;
  if (!storeMap) writeCooldownMap(map);

  const cycleRemainder = nextWrong % 3;
  const attemptsRemainingBeforeLock = triggeredCooldown !== 'none' ? 0 : 3 - cycleRemainder;

  return {
    record: nextRecord,
    triggeredCooldown,
    attemptsRemainingBeforeLock,
  };
}

export function clearOtpCooldown(
  target: string,
  storeMap?: Record<string, OtpCooldownRecord>,
): void {
  const key = normalizeCooldownKey(target);
  const map = storeMap ?? readCooldownMap();
  if (key in map) {
    delete map[key];
    if (!storeMap) writeCooldownMap(map);
  }
}

export function formatRemainingCooldown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
  }
  return `${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}
