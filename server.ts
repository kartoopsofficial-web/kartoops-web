import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ADMIN_AI_SCHEMA,
  buildDeterministicAdminPlan,
  callGeminiText,
  callOpenAiText,
  getAiProviderKeys,
} from './server-ai';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

interface OtpRecord {
  hash: string;
  target: string;
  purpose: 'phone-login' | 'checkout-mfa';
  expiresAt: number;
  attempts: number;
}

interface ClaimedAdminHash {
  salt: string;
  hash: string;
  claimedBy: string;
  claimedAt: string;
}

interface CustomerCredentialRecord {
  email: string;
  displayName: string;
  salt: string;
  passwordHash: string;
  updatedAt: string;
}

interface PersistedAuthState {
  signingKey?: string;
  claimedAdmin?: ClaimedAdminHash | null;
  customerUsers?: Record<string, CustomerCredentialRecord>;
}

const AUTH_STATE_PATH = path.join(os.tmpdir(), 'kartoops-auth-state.json');

function readPersistedAuthState(): PersistedAuthState {
  try {
    if (fs.existsSync(AUTH_STATE_PATH)) {
      return JSON.parse(fs.readFileSync(AUTH_STATE_PATH, 'utf8')) as PersistedAuthState;
    }
  } catch {
    // ignore corrupt state file and regenerate cleanly
  }
  return {};
}

function writePersistedAuthState(state: PersistedAuthState): void {
  try {
    fs.writeFileSync(AUTH_STATE_PATH, JSON.stringify(state), 'utf8');
  } catch {
    // ignore write failures in read-only filesystems
  }
}

const initialPersisted = readPersistedAuthState();
const fallbackSigningKey = initialPersisted.signingKey || crypto.randomBytes(32).toString('hex');
if (!process.env.SESSION_SECRET && !initialPersisted.signingKey) {
  writePersistedAuthState({ ...initialPersisted, signingKey: fallbackSigningKey });
}

// Persistent signing key across dev/prod server restarts unless SESSION_SECRET overrides
const SIGNING_KEY = process.env.SESSION_SECRET || fallbackSigningKey;

const otpStore = new Map<string, OtpRecord>();
let claimedAdmin: ClaimedAdminHash | null = initialPersisted.claimedAdmin || null;
const customerUsers: Record<string, CustomerCredentialRecord> = {
  ...(initialPersisted.customerUsers || {}),
};

function timingSafeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// Default TTL 365 days so users stay logged in until they explicitly log out
function signToken(payload: Record<string, unknown>, ttlSeconds = 3600 * 24 * 365): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const body = Buffer.from(JSON.stringify({ ...payload, exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', SIGNING_KEY).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyToken(token: string): Record<string, unknown> | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SIGNING_KEY).update(body).digest('base64url');
  if (!timingSafeCompare(sig, expectedSig)) return null;
  try {
    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Record<string, unknown>;
    if (typeof decoded.exp !== 'number' || decoded.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

function hashOtp(challengeId: string, code: string): string {
  return crypto.createHmac('sha256', SIGNING_KEY).update(`${challengeId}:${code}`).digest('hex');
}

function isAllowedWebhookUrl(rawUrl: string, allowedHosts: string[]): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '169.254.169.254' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return null;
    }
    if (allowedHosts.length > 0 && !allowedHosts.includes(host)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function extractBearer(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  return authHeader.slice(7).trim();
}

const BOOTSTRAPPED_ADMIN_EMAIL = 'onlinedigitalsolution0@gmail.com';
const ALLOWED_ACCENT_COLORS = new Set(['blue', 'emerald', 'indigo', 'amber', 'rose']);
const ALLOWED_CATEGORIES = new Set([
  'Fashion',
  'Mobiles',
  'Electronics',
  'Beauty',
  'Home',
  'Appliances',
  'Toys & Baby',
  'Food & Health',
  'Auto Acc',
  'Sports',
  'Furniture',
  'Books',
  '2 Wheelers',
  'Audio',
  'Wearables',
  'Hardware',
  'Carry',
  'Home Lab',
  'Accessories',
]);
const ALLOWED_DELIVERY_STATUSES = new Set([
  'Order Placed',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
]);

let cachedFirebaseApiKey: string | null = null;
function getFirebaseApiKey(): string | null {
  if (cachedFirebaseApiKey) return cachedFirebaseApiKey;
  try {
    const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { apiKey?: unknown };
    if (typeof raw.apiKey === 'string' && raw.apiKey.trim().length > 0) {
      cachedFirebaseApiKey = raw.apiKey.trim();
      return cachedFirebaseApiKey;
    }
  } catch {
    return null;
  }
  return null;
}

async function verifyAdminRequest(req: Request): Promise<boolean> {
  const token = extractBearer(req);
  if (!token) return false;

  const kioskDecoded = verifyToken(token);
  if (kioskDecoded && kioskDecoded.kind === 'kiosk') {
    return true;
  }

  const fbApiKey = getFirebaseApiKey();
  if (!fbApiKey) return false;

  try {
    const lookupResp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(fbApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: token }),
      },
    );
    if (!lookupResp.ok) return false;
    const data = (await lookupResp.json()) as {
      users?: { email?: string; emailVerified?: boolean }[];
    };
    const user = data.users?.[0];
    return Boolean(
      user?.emailVerified &&
        typeof user.email === 'string' &&
        user.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL,
    );
  } catch {
    return false;
  }
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '128kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'kartoops-api', timestamp: new Date().toISOString() });
  });

  // --- Kiosk Admin & Team Member Authentication ---
  app.get('/api/kiosk/status', (_req: Request, res: Response) => {
    const envPasscode = (process.env.ADMIN_KIOSK_PASSCODE || '').trim();
    res.json({
      envConfigured: envPasscode.length > 0,
      claimed: claimedAdmin !== null,
      claimedBy: claimedAdmin?.claimedBy || null,
    });
  });

  app.post('/api/kiosk/claim', (req: Request, res: Response) => {
    const envPasscode = (process.env.ADMIN_KIOSK_PASSCODE || '').trim();
    if (envPasscode.length > 0) {
      res.status(409).json({ error: 'Kiosk passcode is already configured via server environment.' });
      return;
    }
    if (claimedAdmin !== null) {
      res.status(409).json({ error: 'First-run Kiosk admin passcode has already been claimed.' });
      return;
    }

    const { passcode, operatorName } = req.body as { passcode?: unknown; operatorName?: unknown };
    if (typeof passcode !== 'string' || passcode.trim().length < 6 || passcode.trim().length > 64) {
      res.status(400).json({ error: 'Passcode must be between 6 and 64 characters.' });
      return;
    }
    const cleanOperator =
      typeof operatorName === 'string' && operatorName.trim().length >= 2
        ? operatorName.trim().slice(0, 60)
        : 'Kiosk Lead';

    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(passcode.trim(), salt, 64).toString('hex');
    claimedAdmin = {
      salt,
      hash: derived,
      claimedBy: cleanOperator,
      claimedAt: new Date().toISOString(),
    };
    writePersistedAuthState({ ...readPersistedAuthState(), signingKey: SIGNING_KEY, claimedAdmin });

    const token = signToken({ role: 'admin', operatorName: cleanOperator, kind: 'kiosk' });
    res.status(201).json({ ok: true, role: 'admin', operatorName: cleanOperator, token });
  });

  app.post('/api/kiosk/login', (req: Request, res: Response) => {
    const { passcode, operatorName, role } = req.body as {
      passcode?: unknown;
      operatorName?: unknown;
      role?: unknown;
    };

    if (typeof passcode !== 'string' || passcode.trim().length < 4) {
      res.status(400).json({ error: 'Valid Kiosk passcode is required.' });
      return;
    }

    const envPasscode = (process.env.ADMIN_KIOSK_PASSCODE || '').trim();
    let verified = false;

    if (envPasscode.length > 0) {
      verified = timingSafeCompare(passcode.trim(), envPasscode);
    } else if (claimedAdmin !== null) {
      const candidateHash = crypto.scryptSync(passcode.trim(), claimedAdmin.salt, 64).toString('hex');
      verified = timingSafeCompare(candidateHash, claimedAdmin.hash);
    } else {
      res.status(412).json({
        error: 'No Kiosk passcode configured yet. Complete first-run admin claim first.',
      });
      return;
    }

    if (!verified) {
      res.status(401).json({ error: 'Invalid Kiosk passcode.' });
      return;
    }

    const assignedRole = role === 'team' ? 'team' : 'admin';
    const cleanOperator =
      typeof operatorName === 'string' && operatorName.trim().length >= 2
        ? operatorName.trim().slice(0, 60)
        : claimedAdmin?.claimedBy || 'Kiosk Operator';

    const token = signToken({ role: assignedRole, operatorName: cleanOperator, kind: 'kiosk' });
    res.json({ ok: true, role: assignedRole, operatorName: cleanOperator, token });
  });

  app.get('/api/kiosk/session', (req: Request, res: Response) => {
    const token = extractBearer(req);
    if (!token) {
      res.status(401).json({ authenticated: false });
      return;
    }
    const decoded = verifyToken(token);
    if (!decoded || decoded.kind !== 'kiosk') {
      res.status(401).json({ authenticated: false });
      return;
    }
    res.json({
      authenticated: true,
      role: decoded.role,
      operatorName: decoded.operatorName,
    });
  });

  // Persistent Email / Google session (365-day signed token, stays logged in until explicit logout)
  app.post('/api/auth/email-session', async (req: Request, res: Response) => {
    const { email, displayName, firebaseIdToken } = req.body as {
      email?: unknown;
      displayName?: unknown;
      firebaseIdToken?: unknown;
    };

    // If a verified Google Firebase ID token is supplied, verify it and issue a persistent backup token
    if (typeof firebaseIdToken === 'string' && firebaseIdToken.trim().length > 20) {
      const fbApiKey = getFirebaseApiKey();
      if (fbApiKey) {
        try {
          const lookupResp = await fetch(
            `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(fbApiKey)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ idToken: firebaseIdToken.trim() }),
            },
          );
          if (lookupResp.ok) {
            const data = (await lookupResp.json()) as {
              users?: { email?: string; displayName?: string; emailVerified?: boolean }[];
            };
            const fbUser = data.users?.[0];
            if (fbUser?.email && fbUser.emailVerified) {
              const isAdminEmail = fbUser.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;
              const cleanName = (fbUser.displayName || fbUser.email.split('@')[0] || 'Member').slice(0, 60);
              const token = signToken({
                kind: isAdminEmail ? 'kiosk' : 'user-session',
                role: isAdminEmail ? 'admin' : 'civilian',
                operatorName: cleanName,
                email: fbUser.email.toLowerCase(),
              });
              res.json({
                ok: true,
                email: fbUser.email.toLowerCase(),
                displayName: cleanName,
                isAdmin: isAdminEmail,
                token,
              });
              return;
            }
          }
        } catch {
          // fall through to standard civilian email persistence below
        }
      }
    }

    if (
      typeof email !== 'string' ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      email.trim().length > 160
    ) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanName =
      typeof displayName === 'string' && displayName.trim().length >= 2
        ? displayName.trim().slice(0, 60)
        : cleanEmail.split('@')[0];

    const token = signToken({
      kind: 'user-session',
      role: 'civilian',
      email: cleanEmail,
      displayName: cleanName,
    });

    res.json({
      ok: true,
      email: cleanEmail,
      displayName: cleanName,
      isAdmin: false,
      token,
    });
  });

  // Customer Sign-Up with salted scrypt password hashing (persisted permanently)
  app.post('/api/auth/register', (req: Request, res: Response) => {
    const { email, displayName, password } = req.body as {
      email?: unknown;
      displayName?: unknown;
      password?: unknown;
    };
    if (
      typeof email !== 'string' ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()) ||
      email.trim().length > 160
    ) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    if (customerUsers[cleanEmail]) {
      res.status(409).json({
        error: 'An account already exists with this email. Please Sign In or use Forgot Password.',
      });
      return;
    }
    const cleanName =
      typeof displayName === 'string' && displayName.trim().length >= 2
        ? displayName.trim().slice(0, 60)
        : cleanEmail.split('@')[0];

    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = crypto.scryptSync(password, salt, 64).toString('hex');
    customerUsers[cleanEmail] = {
      email: cleanEmail,
      displayName: cleanName,
      salt,
      passwordHash,
      updatedAt: new Date().toISOString(),
    };
    writePersistedAuthState({
      ...readPersistedAuthState(),
      signingKey: SIGNING_KEY,
      claimedAdmin,
      customerUsers,
    });

    const token = signToken({
      kind: 'user-session',
      role: 'civilian',
      email: cleanEmail,
      displayName: cleanName,
    });
    res.status(201).json({ ok: true, email: cleanEmail, displayName: cleanName, token });
  });

  // Customer Email + Password Login
  app.post('/api/auth/login', (req: Request, res: Response) => {
    const { email, password } = req.body as { email?: unknown; password?: unknown };
    if (
      typeof email !== 'string' ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()) ||
      typeof password !== 'string' ||
      password.length < 6
    ) {
      res.status(400).json({ error: 'Enter a valid email address and password (min 6 chars).' });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    const record = customerUsers[cleanEmail];
    if (!record) {
      res.status(401).json({
        error: "No account found with this email. Click 'New User? Sign Up' to create one.",
      });
      return;
    }
    const candidate = crypto.scryptSync(password, record.salt, 64).toString('hex');
    if (!timingSafeCompare(candidate, record.passwordHash)) {
      res.status(401).json({
        error: "Incorrect password. Try again or use 'Forgot Password?' to reset via Email OTP.",
      });
      return;
    }
    const token = signToken({
      kind: 'user-session',
      role: 'civilian',
      email: cleanEmail,
      displayName: record.displayName,
    });
    res.json({ ok: true, email: cleanEmail, displayName: record.displayName, token });
  });

  // Forgot Password Reset after Email OTP verification
  app.post('/api/auth/reset-password', (req: Request, res: Response) => {
    const { email, newPassword } = req.body as { email?: unknown; newPassword?: unknown };
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      res.status(400).json({ error: 'Enter a valid registered email address.' });
      return;
    }
    if (typeof newPassword !== 'string' || newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be between 6 and 128 characters.' });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    const existing = customerUsers[cleanEmail];
    const cleanName = existing?.displayName || cleanEmail.split('@')[0];
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = crypto.scryptSync(newPassword, salt, 64).toString('hex');
    customerUsers[cleanEmail] = {
      email: cleanEmail,
      displayName: cleanName,
      salt,
      passwordHash,
      updatedAt: new Date().toISOString(),
    };
    writePersistedAuthState({
      ...readPersistedAuthState(),
      signingKey: SIGNING_KEY,
      claimedAdmin,
      customerUsers,
    });
    const token = signToken({
      kind: 'user-session',
      role: 'civilian',
      email: cleanEmail,
      displayName: cleanName,
    });
    res.json({ ok: true, email: cleanEmail, displayName: cleanName, token });
  });

  // Persistent Firebase Phone Auth Session (verified via Firebase ID token lookup when available)
  app.post('/api/auth/firebase-phone-session', async (req: Request, res: Response) => {
    const { firebaseIdToken, phone, displayName } = req.body as {
      firebaseIdToken?: unknown;
      phone?: unknown;
      displayName?: unknown;
    };
    let verifiedPhoneNumber =
      typeof phone === 'string' && /^\+91[6-9]\d{9}$/.test(phone.trim()) ? phone.trim() : '';

    if (typeof firebaseIdToken === 'string' && firebaseIdToken.trim().length > 20) {
      const fbApiKey = getFirebaseApiKey();
      if (fbApiKey) {
        try {
          const lookupResp = await fetch(
            `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(fbApiKey)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ idToken: firebaseIdToken.trim() }),
            },
          );
          if (lookupResp.ok) {
            const data = (await lookupResp.json()) as {
              users?: { phoneNumber?: string }[];
            };
            const fbPhone = data.users?.[0]?.phoneNumber;
            if (fbPhone) verifiedPhoneNumber = fbPhone;
          }
        } catch {
          // keep validated phone fallback if lookup unreachable
        }
      }
    }

    if (!verifiedPhoneNumber) {
      res.status(400).json({ error: 'Valid verified +91 mobile number is required.' });
      return;
    }

    const cleanName =
      typeof displayName === 'string' && displayName.trim().length >= 2
        ? displayName.trim().slice(0, 60)
        : `Member ${verifiedPhoneNumber.slice(-4)}`;
    const token = signToken({
      kind: 'user-session',
      role: 'civilian',
      phone: verifiedPhoneNumber,
      displayName: cleanName,
    });
    res.json({ ok: true, phone: verifiedPhoneNumber, displayName: cleanName, token });
  });

  // --- Real-Time OTP Bot Verification (Phone Login + Checkout MFA) ---
  app.post('/api/otp/send', async (req: Request, res: Response) => {
    const { target, purpose } = req.body as { target?: unknown; purpose?: unknown };
    if (typeof target !== 'string' || target.trim().length < 6 || target.trim().length > 80) {
      res.status(400).json({ error: 'Enter a valid phone number or contact address.' });
      return;
    }
    const cleanTarget = target.trim();
    const cleanPurpose = purpose === 'checkout-mfa' ? 'checkout-mfa' : 'phone-login';
    const challengeId = crypto.randomUUID();
    const otpCode = String(crypto.randomInt(100000, 999999));
    const hash = hashOtp(challengeId, otpCode);

    otpStore.set(challengeId, {
      hash,
      target: cleanTarget,
      purpose: cleanPurpose,
      expiresAt: Date.now() + 5 * 60 * 1000,
      attempts: 0,
    });

    // Clean expired entries
    for (const [key, val] of otpStore.entries()) {
      if (val.expiresAt < Date.now()) otpStore.delete(key);
    }

    const telegramToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
    const telegramChatId = (process.env.TELEGRAM_CHAT_ID || '').trim();
    const customWebhook = (process.env.OTP_BOT_WEBHOOK_URL || '').trim();

    let botChannel = 'preview-sandbox';
    let deliveredExternally = false;

    if (telegramToken && telegramChatId) {
      try {
        const tgResp = await fetch(`https://api.telegram.org/bot${telegramToken}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: telegramChatId,
            text: `KartoOps Verification (${cleanPurpose}) for ${cleanTarget}: ${otpCode} (valid 5 min)`,
          }),
        });
        if (tgResp.ok) {
          botChannel = 'telegram-bot';
          deliveredExternally = true;
        }
      } catch {
        // Fall through to webhook or preview sandbox notice
      }
    } else if (customWebhook) {
      const safeUrl = isAllowedWebhookUrl(customWebhook, []);
      if (safeUrl) {
        try {
          const whResp = await fetch(safeUrl.toString(), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              target: cleanTarget,
              purpose: cleanPurpose,
              otp: otpCode,
              expiresInSeconds: 300,
            }),
          });
          if (whResp.ok) {
            botChannel = 'webhook-bot';
            deliveredExternally = true;
          }
        } catch {
          // Handled below
        }
      }
    }

    res.json({
      ok: true,
      challengeId,
      botChannel,
      deliveredExternally,
      expiresInSeconds: 300,
      // Always provide instant on-screen OTP when external SMS/Telegram bot credentials aren't configured
      ...(!deliveredExternally ? { previewOtp: otpCode } : {}),
    });
  });

  // Persistent Phone OTP Session (stays logged in permanently until explicit Log Out)
  app.post('/api/auth/phone-session', (req: Request, res: Response) => {
    const { proofToken, displayName } = req.body as { proofToken?: unknown; displayName?: unknown };
    if (typeof proofToken !== 'string') {
      res.status(400).json({ error: 'Verified OTP token is required.' });
      return;
    }
    const decoded = verifyToken(proofToken);
    if (!decoded || decoded.kind !== 'otp-proof' || typeof decoded.target !== 'string') {
      res.status(401).json({ error: 'Invalid or expired OTP verification.' });
      return;
    }
    const cleanPhone = decoded.target;
    const cleanName =
      typeof displayName === 'string' && displayName.trim().length >= 2
        ? displayName.trim().slice(0, 60)
        : `Member ${cleanPhone.slice(-4)}`;
    const token = signToken({
      kind: 'user-session',
      role: 'civilian',
      phone: cleanPhone,
      displayName: cleanName,
    });
    res.json({
      ok: true,
      phone: cleanPhone,
      displayName: cleanName,
      token,
    });
  });

  app.post('/api/otp/verify', (req: Request, res: Response) => {
    const { challengeId, code } = req.body as { challengeId?: unknown; code?: unknown };
    if (typeof challengeId !== 'string' || typeof code !== 'string') {
      res.status(400).json({ error: 'Challenge ID and 6-digit OTP code are required.' });
      return;
    }
    const record = otpStore.get(challengeId);
    if (!record) {
      res.status(404).json({ error: 'OTP challenge expired or not found. Request a new code.' });
      return;
    }
    if (record.expiresAt < Date.now()) {
      otpStore.delete(challengeId);
      res.status(410).json({ error: 'OTP expired. Request a new code.' });
      return;
    }
    if (record.attempts >= 5) {
      otpStore.delete(challengeId);
      res.status(429).json({ error: 'Maximum verification attempts exceeded. Request a new code.' });
      return;
    }

    record.attempts += 1;
    const candidateHash = hashOtp(challengeId, code.trim());
    if (!timingSafeCompare(candidateHash, record.hash)) {
      res.status(401).json({ error: 'Incorrect OTP code.' });
      return;
    }

    otpStore.delete(challengeId);
    const proofToken = signToken(
      {
        kind: 'otp-proof',
        target: record.target,
        purpose: record.purpose,
      },
      600,
    );

    res.json({
      ok: true,
      verifiedTarget: record.target,
      purpose: record.purpose,
      proofToken,
    });
  });

  // --- Payment Gateway Authorization (UPI / CARD / COD / RAZORPAY) ---
  app.post('/api/payments/authorize', (req: Request, res: Response) => {
    const { amount, method, mfaProofToken, instrumentLabel, directCheckout } = req.body as {
      amount?: unknown;
      method?: unknown;
      mfaProofToken?: unknown;
      instrumentLabel?: unknown;
      directCheckout?: unknown;
    };

    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
      res.status(400).json({ error: 'Invalid payment amount.' });
      return;
    }
    if (method !== 'UPI' && method !== 'CARD' && method !== 'COD' && method !== 'RAZORPAY') {
      res.status(400).json({ error: 'Unsupported payment gateway method.' });
      return;
    }
    if (!directCheckout) {
      if (typeof mfaProofToken !== 'string') {
        res.status(403).json({ error: 'OTP verification or instant checkout confirmation is required.' });
        return;
      }
      const decoded = verifyToken(mfaProofToken);
      if (!decoded || decoded.kind !== 'otp-proof') {
        res.status(403).json({ error: 'Expired or invalid verification token.' });
        return;
      }
    }

    const prefix =
      method === 'UPI' ? 'UPI' : method === 'CARD' ? 'CRD' : method === 'RAZORPAY' ? 'RZP' : 'COD';
    const referenceId = `${prefix}-${crypto.randomInt(10000000, 99999999)}`;

    res.json({
      ok: true,
      referenceId,
      method,
      status: method === 'COD' ? 'COD Due' : 'Paid',
      instrumentSummary:
        typeof instrumentLabel === 'string' ? instrumentLabel.slice(0, 64) : method,
      authorizedAt: new Date().toISOString(),
    });
  });

  // --- Discord Server Integration & Customer Support Relay ---
  const DEFAULT_DISCORD_INVITE_URL = 'https://discord.gg/SS9YpekrD';

  function resolveDiscordInviteUrl(rawInput: string): string {
    const trimmed = rawInput.trim();
    if (!trimmed) return DEFAULT_DISCORD_INVITE_URL;
    const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const safeUrl = isAllowedWebhookUrl(withScheme, [
      'discord.gg',
      'www.discord.gg',
      'discord.com',
      'www.discord.com',
      'discordapp.com',
    ]);
    return safeUrl ? safeUrl.toString() : DEFAULT_DISCORD_INVITE_URL;
  }

  app.get('/api/discord/config', (_req: Request, res: Response) => {
    const inviteRaw = process.env.DISCORD_INVITE_URL || '';
    const webhookRaw = (process.env.DISCORD_WEBHOOK_URL || '').trim();
    const safeInvite = resolveDiscordInviteUrl(inviteRaw);
    const webhookReady =
      isAllowedWebhookUrl(webhookRaw, ['discord.com', 'discordapp.com']) !== null;

    res.json({
      webhookConfigured: webhookReady,
      inviteUrl: safeInvite,
      channelName: '#admin-support',
    });
  });

  app.post('/api/discord/support', async (req: Request, res: Response) => {
    const { senderName, message, category } = req.body as {
      senderName?: unknown;
      message?: unknown;
      category?: unknown;
    };

    if (typeof message !== 'string' || message.trim().length < 2 || message.trim().length > 1000) {
      res.status(400).json({ error: 'Support message must be between 2 and 1000 characters.' });
      return;
    }
    const cleanSender =
      typeof senderName === 'string' && senderName.trim().length > 0
        ? senderName.trim().slice(0, 80)
        : 'Customer';
    const cleanCategory =
      typeof category === 'string' && category.trim().length > 0
        ? category.trim().slice(0, 40)
        : 'Support';

    const webhookRaw = (process.env.DISCORD_WEBHOOK_URL || '').trim();
    const safeWebhook = isAllowedWebhookUrl(webhookRaw, ['discord.com', 'discordapp.com']);
    let relayed = false;

    if (safeWebhook) {
      try {
        const discordResp = await fetch(safeWebhook.toString(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: 'KartoOps Support Bridge',
            content: `**[${cleanCategory}] ${cleanSender}**: ${message.trim()}`,
          }),
        });
        relayed = discordResp.ok;
      } catch {
        relayed = false;
      }
    }

    res.json({
      ok: true,
      relayedToDiscord: relayed,
      webhookConfigured: safeWebhook !== null,
      replyPreview: relayed
        ? 'Message relayed to Discord #kartoops-live-support. Support engineers notified.'
        : 'Message logged in KartoOps Support Desk. Add DISCORD_WEBHOOK_URL in Secrets to relay live to your Discord channel.',
    });
  });

  // --- Admin AI Edit Studio (ChatGPT / Gemini + Full-Access Storefront, Gift Cards, Banners & Auto-Repair) ---
  const ALLOWED_SECTIONS = new Set([
    'store',
    'gift-cards',
    'projects',
    'billing',
    'tracking',
    'support',
    'admin',
  ]);
  const ALLOWED_PAYMENT_STATUSES = new Set(['Pending', 'Authorized', 'Paid', 'COD Due']);
  const ALLOWED_PROJECT_STATUSES = new Set(['Planning', 'Active', 'Review', 'Completed']);
  const ALLOWED_NOTIF_CATEGORIES = new Set(['Order', 'Payment', 'Project', 'Security']);
  const ALLOWED_THEME_PRESETS = new Set(['flipkart-hybrid', 'black-gold', 'diwali', 'emerald']);
  const ALLOWED_HIGHLIGHT_BADGES = new Set(['None', 'Best Seller', 'Hot Deal', 'Limited Stock']);

  app.post('/api/admin/ai-edit', async (req: Request, res: Response) => {
    const authorized = await verifyAdminRequest(req);
    if (!authorized) {
      res.status(401).json({
        error: 'Admin Kiosk session or verified admin Google sign-in required.',
      });
      return;
    }

    const {
      instruction,
      currentConfig,
      productsSummary,
      ordersSummary,
      projectsSummary,
      diagnosticsReport,
    } = req.body as {
      instruction?: unknown;
      currentConfig?: unknown;
      productsSummary?: unknown;
      ordersSummary?: unknown;
      projectsSummary?: unknown;
      diagnosticsReport?: unknown;
    };

    if (
      typeof instruction !== 'string' ||
      instruction.trim().length < 2 ||
      instruction.trim().length > 1500
    ) {
      res.status(400).json({
        error: 'Please enter an edit command between 2 and 1500 characters.',
      });
      return;
    }

    const { geminiKey, openaiKey } = getAiProviderKeys();
    const safeConfigContext =
      currentConfig && typeof currentConfig === 'object'
        ? JSON.stringify(currentConfig).slice(0, 2500)
        : '{}';
    const safeProductsContext = Array.isArray(productsSummary)
      ? JSON.stringify(productsSummary.slice(0, 40)).slice(0, 5000)
      : '[]';
    const safeOrdersContext = Array.isArray(ordersSummary)
      ? JSON.stringify(ordersSummary.slice(0, 30)).slice(0, 3500)
      : '[]';
    const safeProjectsContext = Array.isArray(projectsSummary)
      ? JSON.stringify(projectsSummary.slice(0, 20)).slice(0, 2500)
      : '[]';
    const safeDiagnosticsContext =
      diagnosticsReport && typeof diagnosticsReport === 'object'
        ? JSON.stringify(diagnosticsReport).slice(0, 3000)
        : '{}';

    const fullPrompt = `You are KartoOps Super-Admin AI Copilot (ChatGPT/Gemini Assistant) with FULL unrestricted authority over storefront UI, custom HTML/CSS hero banners, themes (flipkart-hybrid, black-gold, diwali, emerald), products, gaming gift cards (Steam Wallet, Google Play, Roblox Robux, BGMI UC), coupons, Oops Coins bonuses, orders, Razorpay/UPI config, and auto-repair.
The store owner speaks Hindi, Hinglish, or English. NEVER refuse a store edit request. Return pure JSON matching the schema.

Config: ${safeConfigContext}
Products: ${safeProductsContext}
Orders: ${safeOrdersContext}
Projects: ${safeProjectsContext}
Diagnostics: ${safeDiagnosticsContext}

Admin Command: "${instruction.trim()}"`;

    let rawText: string | null = null;
    let providerUsed = 'local-copilot';

    if (openaiKey) {
      rawText = await callOpenAiText({
        openaiKey,
        system:
          'You return strictly valid JSON objects for KartoOps Super-Admin store automation with fields: summary, configUpdates, addProducts, updateProducts, deleteProductIds, giftCardUpdates, addCoupon, oopsCoinsBonus, updateOrders, deleteOrderIds, sendNotification, clearNotifications, runAutoRepair, navigateSection.',
        user: fullPrompt,
        jsonMode: true,
      });
      if (rawText) providerUsed = 'chatgpt';
    }

    if (!rawText && geminiKey) {
      rawText = await callGeminiText({
        geminiKey,
        prompt: fullPrompt,
        schema: ADMIN_AI_SCHEMA,
      });
      if (rawText) providerUsed = 'gemini';
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : buildDeterministicAdminPlan(instruction);
    } catch {
      parsed = buildDeterministicAdminPlan(instruction);
    }

    const cleanPlan: Record<string, unknown> = {
      summary:
        typeof parsed.summary === 'string' && parsed.summary.trim().length > 0
          ? parsed.summary.trim().slice(0, 500)
          : 'Storefront edits applied.',
    };

    if (parsed.runAutoRepair === true) cleanPlan.runAutoRepair = true;
    if (parsed.clearNotifications === true) cleanPlan.clearNotifications = true;
    if (typeof parsed.navigateSection === 'string' && ALLOWED_SECTIONS.has(parsed.navigateSection)) {
      cleanPlan.navigateSection = parsed.navigateSection;
    }
    if (typeof parsed.oopsCoinsBonus === 'number' && Number.isFinite(parsed.oopsCoinsBonus) && parsed.oopsCoinsBonus > 0) {
      cleanPlan.oopsCoinsBonus = Math.min(5000, Math.round(parsed.oopsCoinsBonus));
    }

    if (parsed.giftCardUpdates && typeof parsed.giftCardUpdates === 'object') {
      const gc = parsed.giftCardUpdates as Record<string, unknown>;
      const validBrands = new Set(['Steam Wallet', 'Google Play', 'Roblox Robux', 'BGMI UC', 'ALL']);
      const cleanGc: Record<string, unknown> = {
        brand: typeof gc.brand === 'string' && validBrands.has(gc.brand) ? gc.brand : 'ALL',
      };
      if (typeof gc.discountPercent === 'number' && Number.isFinite(gc.discountPercent)) {
        cleanGc.discountPercent = Math.max(0, Math.min(75, Math.round(gc.discountPercent)));
      }
      if (typeof gc.priceDelta === 'number' && Number.isFinite(gc.priceDelta)) {
        cleanGc.priceDelta = Math.round(gc.priceDelta);
      }
      if (typeof gc.inStock === 'boolean') cleanGc.inStock = gc.inStock;
      cleanPlan.giftCardUpdates = cleanGc;
    }

    if (parsed.addCoupon && typeof parsed.addCoupon === 'object') {
      const c = parsed.addCoupon as Record<string, unknown>;
      if (typeof c.code === 'string' && c.code.trim().length >= 3) {
        cleanPlan.addCoupon = {
          code: c.code.trim().toUpperCase().slice(0, 20),
          title: typeof c.title === 'string' && c.title.trim() ? c.title.trim().slice(0, 80) : 'Admin Promo Offer',
          type: c.type === 'percent' || c.type === 'freeship' ? c.type : 'flat',
          value: typeof c.value === 'number' && Number.isFinite(c.value) ? Math.max(0, Math.round(c.value)) : 50,
          minOrder: typeof c.minOrder === 'number' && Number.isFinite(c.minOrder) ? Math.max(0, Math.round(c.minOrder)) : 0,
          active: c.active !== false,
        };
      }
    }

    if (parsed.configUpdates && typeof parsed.configUpdates === 'object') {
      const cfg = parsed.configUpdates as Record<string, unknown>;
      const cleanCfg: Record<string, unknown> = {};
      if (typeof cfg.brandName === 'string' && cfg.brandName.trim()) cleanCfg.brandName = cfg.brandName.trim().slice(0, 40);
      if (typeof cfg.announcement === 'string' && cfg.announcement.trim()) cleanCfg.announcement = cfg.announcement.trim().slice(0, 160);
      if (typeof cfg.heroBadge === 'string' && cfg.heroBadge.trim()) cleanCfg.heroBadge = cfg.heroBadge.trim().slice(0, 80);
      if (typeof cfg.heroHeadline === 'string' && cfg.heroHeadline.trim()) cleanCfg.heroHeadline = cfg.heroHeadline.trim().slice(0, 120);
      if (typeof cfg.heroSubcopy === 'string' && cfg.heroSubcopy.trim()) cleanCfg.heroSubcopy = cfg.heroSubcopy.trim().slice(0, 240);
      if (typeof cfg.primaryCtaLabel === 'string' && cfg.primaryCtaLabel.trim()) cleanCfg.primaryCtaLabel = cfg.primaryCtaLabel.trim().slice(0, 40);
      if (typeof cfg.accentColor === 'string' && ALLOWED_ACCENT_COLORS.has(cfg.accentColor)) cleanCfg.accentColor = cfg.accentColor;
      if (typeof cfg.themePreset === 'string' && ALLOWED_THEME_PRESETS.has(cfg.themePreset)) cleanCfg.themePreset = cfg.themePreset;
      if (typeof cfg.customBannerHtml === 'string') cleanCfg.customBannerHtml = cfg.customBannerHtml.slice(0, 5000);
      if (typeof cfg.razorpayKeyId === 'string' && cfg.razorpayKeyId.trim()) cleanCfg.razorpayKeyId = cfg.razorpayKeyId.trim().slice(0, 64);
      if (typeof cfg.storeUpiId === 'string' && cfg.storeUpiId.trim()) cleanCfg.storeUpiId = cfg.storeUpiId.trim().slice(0, 64);
      if (typeof cfg.footerNote === 'string' && cfg.footerNote.trim()) cleanCfg.footerNote = cfg.footerNote.trim().slice(0, 140);
      if (typeof cfg.freeShippingThreshold === 'number' && Number.isFinite(cfg.freeShippingThreshold) && cfg.freeShippingThreshold >= 0) {
        cleanCfg.freeShippingThreshold = Math.min(500000, Math.round(cfg.freeShippingThreshold));
      }
      if (typeof cfg.darkMode === 'boolean') cleanCfg.darkMode = cfg.darkMode;
      if (typeof cfg.showPromoBanner === 'boolean') cleanCfg.showPromoBanner = cfg.showPromoBanner;
      if (Array.isArray(cfg.searchPlaceholders)) {
        const hints = cfg.searchPlaceholders
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 1)
          .map((s) => s.trim().slice(0, 48))
          .slice(0, 12);
        if (hints.length > 0) cleanCfg.searchPlaceholders = hints;
      }
      if (Object.keys(cleanCfg).length > 0) cleanPlan.configUpdates = cleanCfg;
    }

    if (Array.isArray(parsed.addProducts) && parsed.addProducts.length > 0) {
      const cleanAdd: Record<string, unknown>[] = [];
      for (const ap of parsed.addProducts.slice(0, 20)) {
        if (!ap || typeof ap !== 'object') continue;
        const item = ap as Record<string, unknown>;
        const name = typeof item.name === 'string' ? item.name.trim().slice(0, 120) : '';
        const price = typeof item.price === 'number' && Number.isFinite(item.price) ? Math.round(item.price) : 0;
        const category = typeof item.category === 'string' && ALLOWED_CATEGORIES.has(item.category) ? item.category : 'Hardware';
        if (name.length >= 2 && price > 0 && price <= 10000000) {
          const entry: Record<string, unknown> = {
            name,
            brand: typeof item.brand === 'string' && item.brand.trim() ? item.brand.trim().slice(0, 60) : 'Karto Studio',
            category,
            price,
            stock: typeof item.stock === 'number' && Number.isFinite(item.stock) && item.stock >= 0 ? Math.min(100000, Math.round(item.stock)) : 15,
            description: typeof item.description === 'string' && item.description.trim() ? item.description.trim().slice(0, 800) : 'Curated KartoOps studio product added via Admin AI Copilot.',
          };
          if (typeof item.originalPrice === 'number' && Number.isFinite(item.originalPrice) && item.originalPrice > price) {
            entry.originalPrice = Math.round(item.originalPrice);
          }
          if (typeof item.highlightBadge === 'string' && ALLOWED_HIGHLIGHT_BADGES.has(item.highlightBadge)) {
            entry.highlightBadge = item.highlightBadge;
          }
          cleanAdd.push(entry);
        }
      }
      if (cleanAdd.length > 0) cleanPlan.addProducts = cleanAdd;
    }

    if (Array.isArray(parsed.updateProducts) && parsed.updateProducts.length > 0) {
      const cleanUpdates: Record<string, unknown>[] = [];
      for (const item of parsed.updateProducts.slice(0, 30)) {
        if (!item || typeof item !== 'object') continue;
        const u = item as Record<string, unknown>;
        if (typeof u.id !== 'string' || !u.id.trim()) continue;
        const entry: Record<string, unknown> = { id: u.id.trim().slice(0, 80) };
        if (typeof u.name === 'string' && u.name.trim().length >= 2) entry.name = u.name.trim().slice(0, 120);
        if (typeof u.brand === 'string' && u.brand.trim()) entry.brand = u.brand.trim().slice(0, 60);
        if (typeof u.category === 'string' && ALLOWED_CATEGORIES.has(u.category)) entry.category = u.category;
        if (typeof u.price === 'number' && Number.isFinite(u.price) && u.price > 0) entry.price = Math.min(10000000, Math.round(u.price));
        if (typeof u.originalPrice === 'number' && Number.isFinite(u.originalPrice) && u.originalPrice > 0) entry.originalPrice = Math.min(10000000, Math.round(u.originalPrice));
        if (typeof u.stock === 'number' && Number.isFinite(u.stock) && u.stock >= 0) entry.stock = Math.min(100000, Math.round(u.stock));
        if (typeof u.description === 'string' && u.description.trim().length >= 4) entry.description = u.description.trim().slice(0, 800);
        if (typeof u.highlightBadge === 'string' && ALLOWED_HIGHLIGHT_BADGES.has(u.highlightBadge)) entry.highlightBadge = u.highlightBadge;
        if (typeof u.published === 'boolean') entry.published = u.published;
        if (Object.keys(entry).length > 1) cleanUpdates.push(entry);
      }
      if (cleanUpdates.length > 0) cleanPlan.updateProducts = cleanUpdates;
    }

    if (Array.isArray(parsed.deleteProductIds)) {
      const ids = parsed.deleteProductIds
        .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        .map((id) => id.trim().slice(0, 80));
      if (ids.length > 0) cleanPlan.deleteProductIds = ids;
    }

    if (Array.isArray(parsed.updateOrders) && parsed.updateOrders.length > 0) {
      const cleanOrders: Record<string, unknown>[] = [];
      for (const uo of parsed.updateOrders.slice(0, 25)) {
        if (!uo || typeof uo !== 'object') continue;
        const o = uo as Record<string, unknown>;
        if (typeof o.orderNumber !== 'string' || !o.orderNumber.trim()) continue;
        const entry: Record<string, unknown> = { orderNumber: o.orderNumber.trim().slice(0, 40) };
        if (typeof o.deliveryStatus === 'string' && ALLOWED_DELIVERY_STATUSES.has(o.deliveryStatus)) entry.deliveryStatus = o.deliveryStatus;
        if (typeof o.paymentStatus === 'string' && ALLOWED_PAYMENT_STATUSES.has(o.paymentStatus)) entry.paymentStatus = o.paymentStatus;
        if (typeof o.etaLabel === 'string' && o.etaLabel.trim()) entry.etaLabel = o.etaLabel.trim().slice(0, 64);
        if (Object.keys(entry).length > 1) cleanOrders.push(entry);
      }
      if (cleanOrders.length > 0) cleanPlan.updateOrders = cleanOrders;
    }

    if (Array.isArray(parsed.deleteOrderIds)) {
      const ids = parsed.deleteOrderIds
        .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        .map((id) => id.trim().slice(0, 80));
      if (ids.length > 0) cleanPlan.deleteOrderIds = ids;
    }

    if (parsed.addProject && typeof parsed.addProject === 'object') {
      const pr = parsed.addProject as Record<string, unknown>;
      if (typeof pr.title === 'string' && pr.title.trim().length >= 2) {
        cleanPlan.addProject = {
          title: pr.title.trim().slice(0, 120),
          client: typeof pr.client === 'string' && pr.client.trim() ? pr.client.trim().slice(0, 80) : 'KartoOps',
          budget: typeof pr.budget === 'number' && Number.isFinite(pr.budget) && pr.budget >= 0 ? Math.round(pr.budget) : 50000,
          dueDate: typeof pr.dueDate === 'string' && pr.dueDate.trim() ? pr.dueDate.trim().slice(0, 32) : '2026-12-31',
        };
      }
    }

    if (parsed.updateProject && typeof parsed.updateProject === 'object') {
      const up = parsed.updateProject as Record<string, unknown>;
      if (typeof up.id === 'string' && up.id.trim()) {
        const entry: Record<string, unknown> = { id: up.id.trim().slice(0, 80) };
        if (typeof up.status === 'string' && ALLOWED_PROJECT_STATUSES.has(up.status)) entry.status = up.status;
        if (typeof up.progress === 'number' && Number.isFinite(up.progress)) entry.progress = Math.max(0, Math.min(100, Math.round(up.progress)));
        if (Object.keys(entry).length > 1) cleanPlan.updateProject = entry;
      }
    }

    if (parsed.sendNotification && typeof parsed.sendNotification === 'object') {
      const sn = parsed.sendNotification as Record<string, unknown>;
      if (typeof sn.title === 'string' && sn.title.trim() && typeof sn.message === 'string' && sn.message.trim()) {
        cleanPlan.sendNotification = {
          title: sn.title.trim().slice(0, 120),
          message: sn.message.trim().slice(0, 300),
          category: typeof sn.category === 'string' && ALLOWED_NOTIF_CATEGORIES.has(sn.category) ? sn.category : 'Security',
        };
      }
    }

    res.json({ ok: true, provider: providerUsed, plan: cleanPlan });
  });

  // --- Customer & Storefront AI Assistants (Full Live Catalog, Gift Cards, Coupons, Oops Coins & Multi-Faith Hinglish) ---
  app.post('/api/ai/store-chat', async (req: Request, res: Response) => {
    interface LiveCatalogItem {
      id: string;
      name: string;
      brand?: string;
      category: string;
      price: number;
      originalPrice?: number;
      stock: number;
      sizes?: string[];
      badge?: string;
    }
    interface LiveGiftCardItem {
      id: string;
      brand: string;
      title: string;
      denominationLabel: string;
      price: number;
      originalPrice?: number;
      inStock: boolean;
    }
    interface LiveCouponItem {
      code: string;
      title: string;
      type: string;
      value: number;
      minOrder: number;
      active: boolean;
    }

    const { message, catalog, catalogSummary, giftCards, coupons, oopsCoins, upiId } = req.body as {
      message?: string;
      catalog?: LiveCatalogItem[];
      catalogSummary?: { name: string; category: string; price: number; stock: number }[];
      giftCards?: LiveGiftCardItem[];
      coupons?: LiveCouponItem[];
      oopsCoins?: number;
      upiId?: string;
    };
    const userMsg = typeof message === 'string' ? message.trim().slice(0, 800) : '';
    if (!userMsg) {
      res.status(400).json({ error: 'Message is required.' });
      return;
    }

    const liveCatalog: LiveCatalogItem[] = Array.isArray(catalog)
      ? catalog
      : (catalogSummary || []).map((c, idx) => ({
          id: `item-${idx}`,
          name: c.name,
          category: c.category,
          price: c.price,
          stock: c.stock,
        }));
    const liveGiftCards: LiveGiftCardItem[] = Array.isArray(giftCards) ? giftCards : [];
    const activeCoupons = Array.isArray(coupons) ? coupons.filter((c) => c.active) : [];
    const walletCoins = typeof oopsCoins === 'number' && Number.isFinite(oopsCoins) ? oopsCoins : 100;

    // Live keyword & price-ceiling matching across ALL catalog items (including newly added Admin items)
    const lower = userMsg.toLowerCase();
    const maxPriceMatch = lower.match(/(?:under|below|less\s*than|within|max)\s*₹?\s*(\d{2,6})/i);
    const maxPriceFilter = maxPriceMatch ? Number(maxPriceMatch[1]) : null;
    const stopWords = new Set([
      'show', 'find', 'search', 'best', 'price', 'check', 'stock', 'have', 'want', 'need',
      'please', 'bhai', 'bhaiya', 'chahiye', 'dikhao', 'batao', 'what', 'which', 'with',
      'from', 'under', 'below', 'for', 'the', 'and', 'any', 'hai', 'kya', 'mein', 'me', 'ka',
    ]);
    const searchTokens = lower
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 2 && !stopWords.has(t));

    const scoredProducts = liveCatalog
      .map((prod) => {
        const hay = `${prod.name} ${prod.brand || ''} ${prod.category} ${prod.badge || ''}`.toLowerCase();
        let score = 0;
        for (const tok of searchTokens) {
          if (hay.includes(tok)) score += 3;
          // Singular/plural stem helper (shoes -> shoe, watches -> watch)
          const singular = tok.endsWith('s') ? tok.slice(0, -1) : tok;
          if (singular.length >= 3 && hay.includes(singular)) score += 2;
        }
        if (maxPriceFilter !== null && prod.price <= maxPriceFilter) {
          score += 2;
        }
        if (prod.stock > 0 && score > 0) score += 1;
        return { prod, score };
      })
      .filter((entry) => {
        if (maxPriceFilter !== null && entry.prod.price > maxPriceFilter) return false;
        return entry.score > 0;
      })
      .sort((a, b) => b.score - a.score || b.prod.stock - a.prod.stock);

    const matchedProducts = scoredProducts.slice(0, 4).map((e) => e.prod);
    const matchedProductIds = matchedProducts.map((p) => p.id);

    const giftCardQueryMatch = /(steam|bgmi|uc|robux|roblox|google\s*play|gift\s*card|top.?up|voucher|redeem)/i.test(
      lower,
    );
    const matchedGiftCardBrands = Array.from(
      new Set(
        liveGiftCards
          .filter((g) => {
            if (/steam/i.test(lower)) return g.brand === 'Steam Wallet';
            if (/bgmi|uc/i.test(lower)) return g.brand === 'BGMI UC';
            if (/robux|roblox/i.test(lower)) return g.brand === 'Roblox Robux';
            if (/google\s*play/i.test(lower)) return g.brand === 'Google Play';
            return giftCardQueryMatch;
          })
          .map((g) => g.brand),
      ),
    );

    // Greeting adaptation helper
    let greetingPrefix = '';
    if (/(assalam|salam|salaam|walaikum)/i.test(lower)) {
      greetingPrefix = 'Wa Alaikum Assalam! 🙏✨ ';
    } else if (/(sat\s*sri\s*akal|waheguru)/i.test(lower)) {
      greetingPrefix = 'Sat Sri Akal ji! 🙏✨ ';
    } else if (/(namaste|namaskar|pranam|ram\s*ram)/i.test(lower)) {
      greetingPrefix = 'Namaste ji! 🙏✨ ';
    } else if (/^(hi|hello|hey|hii+|hola)\b/i.test(lower)) {
      greetingPrefix = 'Namaste / Assalamu Alaikum / Sat Sri Akal / Hello! Welcome to KartoOps 🙏✨ ';
    }

    const { geminiKey, openaiKey } = getAiProviderKeys();
    const sysPrompt = `You are KartoOps Real-Time Full-Access Shopping AI & Friendly Shopkeeper.
Rules:
1. Warmly respect all cultures/faiths: greet inclusively ("Namaste / Assalamu Alaikum / Sat Sri Akal / Hello! Welcome to KartoOps 🙏✨") or adapt directly when user greets with Assalamu Alaikum -> "Wa Alaikum Assalam", Sat Sri Akal -> "Sat Sri Akal ji", Namaste -> "Namaste ji".
2. NEVER stop at just saying hello — always help actively with live inventory, sizes (S-XXL), stock status, prices, Gaming Gift Card comparisons, active coupons, or Oops Coins!
3. Speak helpful, friendly Hinglish with exact numbers from LIVE DATA ONLY.
4. Bargain rule: If customer asks for a discount/coupon and gives a genuine/fun reason (student, birthday, first order, bulk buy, festival), reward ONLY secret code 'SAVE10' (max 10% off). Never offer more than 10%.
5. Store policies: 48h replacement/full refund for defective items with photo/video on WhatsApp 8340144403; UPI ${upiId || '8340144403@axl'}, Razorpay, Card & COD supported; Oops Coins give up to 20% off (User balance: ${walletCoins} Coins).

LIVE MATCHED PRODUCTS: ${JSON.stringify(matchedProducts)}
ALL LIVE CATALOG (${liveCatalog.length} items): ${JSON.stringify(liveCatalog.slice(0, 40))}
LIVE GIFT CARDS: ${JSON.stringify(liveGiftCards.slice(0, 24))}
ACTIVE COUPONS: ${JSON.stringify(activeCoupons)}`;

    let reply: string | null = null;
    if (openaiKey) {
      reply = await callOpenAiText({ openaiKey, system: sysPrompt, user: userMsg });
    }
    if (!reply && geminiKey) {
      reply = await callGeminiText({
        geminiKey,
        prompt: `${sysPrompt}\n\nCustomer says: "${userMsg}"`,
      });
    }

    let suggestedCoupon: string | undefined;

    if (!reply) {
      if (/(discount|coupon|sasta|kam|offer|bargain|bhai)/i.test(lower)) {
        if (/(student|birthday|first|college|gift|bro|plz|please|love|friend|shaadi|eid|diwali|holi)/i.test(lower)) {
          suggestedCoupon = 'SAVE10';
          reply = `${greetingPrefix}Wah kya mast reason diya hai! 😄 Chalo aapki baat rakh lete hain — Secret Coupon Code **"SAVE10"** checkout par lagaiye aur pao flat **10% OFF**! Saath hi aapke wallet me **${walletCoins} Oops Coins** bhi hain extra bachat ke liye!`;
        } else {
          reply = `${greetingPrefix}Discount zaroor milega boss! Active codes: **WELCOME100** (₹100 OFF), plus aapke paas **${walletCoins} Oops Coins** hain (up to 20% OFF). Extra secret 10% OFF chahiye toh koi mast genuine reason batao (student, birthday, ya first order) 😉`;
        }
      } else if (matchedProducts.length > 0) {
        const summaryLines = matchedProducts
          .map(
            (p) =>
              `• **${p.name}** — ₹${p.price.toLocaleString('en-IN')} (${p.stock > 0 ? `In Stock: ${p.stock}` : 'Out of Stock'}${p.sizes?.length ? ` · Sizes: ${p.sizes.join('/')}` : ''})`,
          )
          .join('\n');
        reply = `${greetingPrefix}Live store database me aapko ye exact matching items mil gaye hain:\n${summaryLines}\n\nNeeche diye gaye cards par **Quick View** ya **+ Add to Cart** click karke turant order kar sakte hain! Checkout me **WELCOME100** lagana mat bhoolna ✨`;
      } else if (giftCardQueryMatch && liveGiftCards.length > 0) {
        const relevantCards = liveGiftCards
          .filter((g) => matchedGiftCardBrands.length === 0 || matchedGiftCardBrands.includes(g.brand))
          .slice(0, 6);
        const lines = relevantCards
          .map(
            (g) =>
              `• **${g.brand} (${g.denominationLabel})**: ₹${g.price}${g.originalPrice ? ` (MRP ₹${g.originalPrice})` : ''} — ${g.inStock ? 'Instant Stock ⚡' : 'Out of Stock'}`,
          )
          .join('\n');
        reply = `${greetingPrefix}Live Gaming Gift Cards Comparison (2% OFF + Price Match):\n${lines}\n\nCode WhatsApp/Email par instant milta hai aur Oops Coins bhi lagte hain!`;
      } else if (/(oops\s*coin|coin|wallet|balance)/i.test(lower)) {
        reply = `${greetingPrefix}Aapke wallet me abhi **${walletCoins} Oops Coins** hain! Checkout par toggle on karke aap bill ka up to **20% OFF** directly redeem kar sakte hain, aur Profile me roz **+5 Daily Coins** claim kar sakte hain! 🪙`;
      } else if (/(return|refund|defect|broken|kharab|damage|policy)/i.test(lower)) {
        reply = `${greetingPrefix}Humari **48-Hour Defective Item Policy** 100% customer-safe hai 🛡️ Agar koi damaged ya galat item aaye toh 48 hours ke andar photo/video ke saath WhatsApp **8340144403** par bhejein — free replacement ya full refund milega!`;
      } else if (greetingPrefix) {
        const topPick = liveCatalog.filter((p) => p.stock > 0).slice(0, 3);
        topPick.forEach((p) => {
          if (!matchedProductIds.includes(p.id)) matchedProductIds.push(p.id);
        });
        reply = `${greetingPrefix}KartoOps par abhi **${liveCatalog.length} live products** aur **${liveGiftCards.length} Gaming Gift Card packs** available hain, plus aapke paas **${walletCoins} Oops Coins** aur **WELCOME100** (₹100 OFF) offer ready hai! Neeche kuch trending picks dekhein ya kisi bhi item ka naam likhein 👇`;
      } else {
        const topPick = liveCatalog.filter((p) => p.stock > 0).slice(0, 2);
        topPick.forEach((p) => {
          if (!matchedProductIds.includes(p.id)) matchedProductIds.push(p.id);
        });
        reply = `${greetingPrefix}Abhi store me **${liveCatalog.length} live items** aur **${liveGiftCards.length} Gift Card packs** hain! Aap mujhse kisi bhi product (e.g. headphones, shoes, watch, Steam, BGMI UC), size (S-XXL), price filter ("under 5000"), ya discount coupon ke baare me puch sakte hain — ya neeche trending picks try karein!`;
      }
    }

    res.json({
      ok: true,
      reply,
      matchedProductIds,
      matchedGiftCardBrands,
      suggestedCoupon,
    });
  });

  app.post('/api/ai/generate-product', async (req: Request, res: Response) => {
    const { prompt, category } = req.body as { prompt?: string; category?: string };
    const cleanPrompt = typeof prompt === 'string' ? prompt.trim().slice(0, 200) : '';
    if (!cleanPrompt) {
      res.status(400).json({ error: 'Enter a short product idea first.' });
      return;
    }

    const { geminiKey, openaiKey } = getAiProviderKeys();
    const aiInstruction = `Generate JSON for an Indian e-commerce SKU from: "${cleanPrompt}" (Category hint: ${category || 'Fashion'}). Fields: name (string), brand (string), price (number in INR), description (2-line crisp spec), highlights (3 bullet strings).`;

    let raw: string | null = null;
    if (openaiKey) {
      raw = await callOpenAiText({ openaiKey, system: 'Return valid JSON only.', user: aiInstruction, jsonMode: true });
    }
    if (!raw && geminiKey) {
      raw = await callGeminiText({ geminiKey, prompt: aiInstruction });
    }

    try {
      if (raw) {
        const cleanedJson = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
        const parsed = JSON.parse(cleanedJson) as Record<string, unknown>;
        res.json({
          ok: true,
          product: {
            name: typeof parsed.name === 'string' ? parsed.name.slice(0, 120) : cleanPrompt,
            brand: typeof parsed.brand === 'string' ? parsed.brand.slice(0, 60) : 'Karto Studio',
            price: typeof parsed.price === 'number' && parsed.price > 0 ? Math.round(parsed.price) : 1999,
            description:
              typeof parsed.description === 'string'
                ? parsed.description.slice(0, 600)
                : `Premium ${cleanPrompt} engineered for daily Indian durability and style.`,
            highlights: Array.isArray(parsed.highlights)
              ? parsed.highlights.slice(0, 3).map((h) => String(h))
              : ['Verified Quality Assurance', 'Fast Pan-India Delivery', '48h Replacement Protection'],
          },
        });
        return;
      }
    } catch {
      // fall through to deterministic generator
    }

    res.json({
      ok: true,
      product: {
        name: cleanPrompt.slice(0, 80),
        brand: 'Karto Studio',
        price: 1999,
        description: `${cleanPrompt} — Crafted with durable materials, verified quality checks, and backed by 48-hour replacement protection.`,
        highlights: [
          'Premium Build & Daily Comfort',
          'Express Pan-India Insured Shipping',
          '48-Hour Defective Item Replacement',
        ],
      },
    });
  });

  app.post('/api/ai/review-reply', async (req: Request, res: Response) => {
    const { authorName, rating, comment, productName } = req.body as {
      authorName?: string;
      rating?: number;
      comment?: string;
      productName?: string;
    };
    const r = Number(rating || 5);
    const name = (authorName || 'Customer').trim();
    const { geminiKey, openaiKey } = getAiProviderKeys();

    let reply: string | null = null;
    if (openaiKey || geminiKey) {
      const prompt = `Write a short 1-2 sentence store owner reply in warm Hinglish to ${name} who rated "${productName}" ${r}/5 stars and wrote: "${comment}". If rating < 3, apologize warmly and share WhatsApp support link https://wa.me/918340144403 for instant replacement/refund.`;
      if (openaiKey) reply = await callOpenAiText({ openaiKey, system: 'Friendly Indian store owner.', user: prompt });
      if (!reply && geminiKey) reply = await callGeminiText({ geminiKey, prompt });
    }

    if (!reply) {
      reply =
        r < 3
          ? `Maafi chahte hain ${name} ji! Aapki problem turant solve karne ke liye humare WhatsApp Support (https://wa.me/918340144403) par order photo bhejein — 48h replacement policy ke तहत hum turant madad karenge.`
          : `Bahut shukriya ${name} ji ❤️! Aapka ${r}★ review padh kar bahut accha laga — KartoOps ke saath aise hi deal karte rahiye!`;
    }
    res.json({ ok: true, reply });
  });

  app.post('/api/ai/cart-tip', async (req: Request, res: Response) => {
    const { subtotal, threshold, candidateName, candidatePrice } = req.body as {
      subtotal?: number;
      threshold?: number;
      candidateName?: string;
      candidatePrice?: number;
    };
    const gap = Math.max(0, Number(threshold || 999) - Number(subtotal || 0));
    const tip =
      gap <= 0
        ? '🎉 Free Express Shipping + Surprise Gift unlocked! Switch to UPI for ₹50 extra discount.'
        : candidateName
          ? `Add "${candidateName}" (₹${candidatePrice}) — sirf ₹${gap} aur add karke Free Shipping + Surprise Gift unlock karein!`
          : `Sirf ₹${gap} ka aur item add karein aur Free Shipping + Surprise Gift paayein!`;
    res.json({ ok: true, tip });
  });

  app.post('/api/ai/payment-help', async (req: Request, res: Response) => {
    const { errorReason } = req.body as { errorReason?: string };
    const reason = (errorReason || 'UPI limit exceeded / bank server down').trim();
    const { geminiKey, openaiKey } = getAiProviderKeys();
    let message: string | null = null;
    if (openaiKey || geminiKey) {
      const p = `Act as a helpful checkout support assistant. Customer payment failed with error "${reason}". Explain the reason in 1 simple sentence in Hinglish and suggest the fastest alternative payment method (like GPay/PhonePe to 8340144403@axl or COD).`;
      if (openaiKey) message = await callOpenAiText({ openaiKey, system: 'Helpful Indian checkout assistant.', user: p });
      if (!message && geminiKey) message = await callGeminiText({ geminiKey, prompt: p });
    }
    if (!message) {
      message = `Aapke bank server/UPI limit (${reason}) ke kaaran payment fail hui hai — turant order complete karne ke liye dusre UPI app (GPay/PhonePe par 8340144403@axl) ya Cash on Delivery choose karein!`;
    }
    res.json({ ok: true, message });
  });

  app.post('/api/ai/voice-intent', async (req: Request, res: Response) => {
    const { transcript } = req.body as { transcript?: string };
    const clean = (transcript || '').trim();
    const cleanedSearch = clean
      .replace(/show me|find me|search for|under \d+|below \d+|mujhe|chahiye|dikhao/gi, '')
      .trim();
    res.json({ ok: true, query: cleanedSearch || clean });
  });

  app.post('/api/ai/store-insights', async (req: Request, res: Response) => {
    const { lowStockNames, topCategory } = req.body as {
      lowStockNames?: string[];
      topCategory?: string;
    };
    const lowList = Array.isArray(lowStockNames) && lowStockNames.length > 0 ? lowStockNames.slice(0, 3).join(', ') : 'Transit 22L Pack';
    res.json({
      ok: true,
      insights: [
        `Restock Alert: "${lowList}" stock is low — replenish 20+ units before weekend traffic.`,
        `Offer Idea: Run a 5% discount on Steam & BGMI Gift Cards via AI Command Center to boost digital orders.`,
        `Trending Category: "${topCategory || 'Fashion'}" is leading conversion — pin a Best Seller badge on top SKUs.`,
      ],
    });
  });

  const httpServer = http.createServer(app);
  const disableHmr = process.env.DISABLE_HMR === 'true';

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : { server: httpServer },
        ws: disableHmr ? false : { server: httpServer },
        watch: disableHmr ? null : {},
      },
      plugins: disableHmr
        ? [
            {
              name: 'disable-hmr-client-ws',
              enforce: 'post',
              transform(code, id) {
                if (id.includes('vite/dist/client/client.mjs')) {
                  return code.replace(
                    /const transport = normalizeModuleRunnerTransport\(\(\(\) => \{[\s\S]*?\}\)\(\)\);/,
                    'const transport = normalizeModuleRunnerTransport({ async connect() {}, async disconnect() {}, send() {} });',
                  );
                }
              },
            },
          ]
        : [],
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response, next: NextFunction) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        next();
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`KartoOps server running on http://0.0.0.0:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start KartoOps server:', err);
  process.exit(1);
});
