import emailjs from '@emailjs/browser';
import type { ConfirmationResult } from 'firebase/auth';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Phone,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { RecaptchaVerifier, auth, signInWithPhoneNumber } from '../firebase';
import type { KioskSession } from '../types';
import {
  EMAILJS_OTP_TEMPLATE_ID,
  EMAILJS_PUBLIC_KEY,
  EMAILJS_SERVICE_ID,
} from '../utils/emailService';
import {
  clearOtpCooldown,
  evaluatePasswordStrength,
  formatRemainingCooldown,
  getOtpCooldownState,
  isValidEmailFormat,
  recordWrongOtpAttempt,
} from '../utils/otpCooldown';
import { extractTenDigitIndianMobile, isValidIndianMobile } from '../utils/validation';

interface AuthModalProps {
  open: boolean;
  initialView?: 'signup' | 'signin';
  onClose: () => void;
  userEmail: string | null;
  userDisplayName: string | null;
  verifiedPhone: string | null;
  kioskSession: KioskSession;
  onGoogleSignIn: () => Promise<void>;
  onEmailSignIn: (
    email: string,
    displayName: string,
    token?: string | null,
    isNewRegistration?: boolean,
  ) => Promise<void>;
  onPhoneSessionLogin: (proofToken: string, displayName: string, firebaseIdToken?: string, verifiedPhoneStr?: string) => Promise<void>;
  onLogoutAll: () => Promise<void>;
  onPhoneVerified: (phone: string) => void;
  onKioskAuthenticated: (session: KioskSession) => void;
}

export function AuthModal({
  open,
  initialView = 'signup',
  onClose,
  userEmail,
  userDisplayName,
  verifiedPhone,
  kioskSession,
  onGoogleSignIn,
  onEmailSignIn,
  onPhoneSessionLogin,
  onLogoutAll,
  onPhoneVerified,
  onKioskAuthenticated,
}: AuthModalProps) {
  const [mode, setMode] = useState<'civilian' | 'kiosk'>('civilian');
  const [authView, setAuthView] = useState<'signin' | 'signup' | 'forgot'>(initialView);

  // Login / Sign-up state
  const [nameInput, setNameInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Forgot Password (EmailJS OTP) state
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotStep, setForgotStep] = useState<'email' | 'otp' | 'reset'>('email');
  const [generatedEmailOtp, setGeneratedEmailOtp] = useState<string | null>(null);
  const [emailOtpInput, setEmailOtpInput] = useState('');
  const [emailOtpStatus, setEmailOtpStatus] = useState('');
  const [emailDemoToast, setEmailDemoToast] = useState<string | null>(null);
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [showResetNewPass, setShowResetNewPass] = useState(false);
  const [showResetConfirmPass, setShowResetConfirmPass] = useState(false);
  const [emailResendTimer, setEmailResendTimer] = useState(0);

  // Firebase +91 Mobile SMS OTP state
  const [phoneDigits, setPhoneDigits] = useState('');
  const [smsStep, setSmsStep] = useState<'input' | 'verify'>('input');
  const [smsOtpInput, setSmsOtpInput] = useState('');
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [fallbackChallengeId, setFallbackChallengeId] = useState<string | null>(null);
  const [fallbackPreviewOtp, setFallbackPreviewOtp] = useState<string | null>(null);
  const [smsStatusMsg, setSmsStatusMsg] = useState('');
  const [smsResendTimer, setSmsResendTimer] = useState(0);
  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);

  // Live cooldown tick (updates 30m / 2h countdown every second when active)
  const [nowTick, setNowTick] = useState(() => Date.now());

  // Kiosk state
  const [kioskStatus, setKioskStatus] = useState<{
    envConfigured: boolean;
    claimed: boolean;
  }>({ envConfigured: false, claimed: false });
  const [kioskPasscode, setKioskPasscode] = useState('');
  const [kioskOperator, setKioskOperator] = useState('');
  const [kioskRole, setKioskRole] = useState<'admin' | 'team'>('admin');

  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    try {
      emailjs.init({ publicKey: EMAILJS_PUBLIC_KEY });
    } catch {
      // safe no-op if already initialized
    }
  }, []);

  useEffect(() => {
    if (open && !userEmail && !verifiedPhone) {
      setAuthView(initialView);
      setError('');
    }
  }, [open, initialView, userEmail, verifiedPhone]);

  useEffect(() => {
    if (!open) return;
    fetch('/api/kiosk/status')
      .then((r) => r.json())
      .then((data) => {
        setKioskStatus({
          envConfigured: Boolean(data.envConfigured),
          claimed: Boolean(data.claimed),
        });
      })
      .catch(() => {});
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => {
      setNowTick(Date.now());
      setEmailResendTimer((t) => (t > 0 ? t - 1 : 0));
      setSmsResendTimer((t) => (t > 0 ? t - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [open]);

  useEffect(() => {
    if (!fallbackChallengeId && open) return;
    const sweep = () => {
      document.querySelectorAll('body > div').forEach((node) => {
        if (
          node.id !== 'root' &&
          node.querySelector(
            'iframe[src*="google.com/recaptcha"], iframe[src*="recaptcha.net"], iframe[title*="recaptcha"]',
          )
        ) {
          node.remove();
        }
      });
    };
    sweep();
    const t1 = window.setTimeout(sweep, 300);
    const t2 = window.setTimeout(sweep, 1000);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [fallbackChallengeId, open]);

  useEffect(() => {
    return () => {
      try {
        recaptchaVerifierRef.current?.clear();
        recaptchaVerifierRef.current = null;
      } catch {
        // ignore cleanup
      }
    };
  }, []);

  if (!open) return null;

  const needsFirstRunClaim = !kioskStatus.envConfigured && !kioskStatus.claimed;
  const isLoggedIn = Boolean(userEmail || verifiedPhone);

  // Real-time field validations
  const cleanEmail = emailInput.trim();
  const emailTouched = cleanEmail.length > 0;
  const emailValid = isValidEmailFormat(cleanEmail);
  const passwordStrength = evaluatePasswordStrength(passwordInput);
  const passwordsMatch =
    confirmPasswordInput.length > 0 && passwordInput === confirmPasswordInput;

  const cleanForgotEmail = forgotEmail.trim();
  const forgotEmailTouched = cleanForgotEmail.length > 0;
  const forgotEmailValid = isValidEmailFormat(cleanForgotEmail);
  const resetStrength = evaluatePasswordStrength(resetNewPassword);
  const resetPasswordsMatch =
    resetConfirmPassword.length > 0 && resetNewPassword === resetConfirmPassword;

  const emailCooldown = forgotEmailValid
    ? getOtpCooldownState(`email:${cleanForgotEmail}`, nowTick)
    : { isBlocked: false, remainingMs: 0, record: { wrongAttempts: 0, cooldownLevel: 0 as const, blockedUntil: 0 } };

  const cleanTenDigits = extractTenDigitIndianMobile(phoneDigits).slice(0, 10);
  const e164Phone = `+91${cleanTenDigits}`;
  const phoneValid = isValidIndianMobile(e164Phone);
  const smsCooldown = phoneValid
    ? getOtpCooldownState(`phone:${e164Phone}`, nowTick)
    : { isBlocked: false, remainingMs: 0, record: { wrongAttempts: 0, cooldownLevel: 0 as const, blockedUntil: 0 } };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailValid) {
      setError('Enter a valid Email address.');
      return;
    }
    if (passwordInput.length < 6) {
      setError('Enter your password (at least 6 characters).');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const resp = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, password: passwordInput }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        email?: string;
        displayName?: string;
        token?: string;
        error?: string;
      };
      if (!resp.ok || !data.email) {
        setError(data.error || 'Login failed. Check your email or password.');
        return;
      }
      await onEmailSignIn(data.email, data.displayName || data.email.split('@')[0], data.token || null);
      setPasswordInput('');
      onClose();
    } catch {
      setError('Unable to reach authentication server.');
    } finally {
      setBusy(false);
    }
  };

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (nameInput.trim().length < 2) {
      setError('Please enter your Full Name (at least 2 characters).');
      return;
    }
    if (!emailValid) {
      setError('Enter a valid Email address.');
      return;
    }
    if (!passwordStrength.valid) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (!passwordsMatch) {
      setError('Passwords do not match. Check Confirm Password.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const resp = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          displayName: nameInput.trim(),
          password: passwordInput,
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        email?: string;
        displayName?: string;
        token?: string;
        error?: string;
      };
      if (!resp.ok || !data.email) {
        setError(data.error || 'Sign-up failed.');
        return;
      }
      await onEmailSignIn(
        data.email,
        data.displayName || nameInput.trim(),
        data.token || null,
        true,
      );
      setPasswordInput('');
      setConfirmPasswordInput('');
      onClose();
    } catch {
      setError('Unable to create account right now.');
    } finally {
      setBusy(false);
    }
  };

  const triggerSendEmailOtp = async () => {
    if (!forgotEmailValid) {
      setError('Enter a valid Email address for password reset.');
      return;
    }
    const cd = getOtpCooldownState(`email:${cleanForgotEmail}`);
    if (cd.isBlocked) {
      setError(
        `Too many wrong OTP attempts. Try again in ${formatRemainingCooldown(cd.remainingMs)}.`,
      );
      return;
    }

    setError('');
    setEmailDemoToast(null);
    setEmailOtpStatus('Sending OTP...');
    setBusy(true);

    const generatedOtp = String(Math.floor(100000 + Math.random() * 900000));
    setGeneratedEmailOtp(generatedOtp);

    try {
      emailjs.init({ publicKey: EMAILJS_PUBLIC_KEY });
      await emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_OTP_TEMPLATE_ID, {
        email: cleanForgotEmail,
        otp_code: generatedOtp,
      });
      setEmailOtpStatus('OTP sent to your email! Check Inbox or Spam');
      setForgotStep('otp');
      setEmailResendTimer(30);
    } catch {
      setEmailDemoToast(
        `Demo OTP Preview Toast: Use 6-digit code ${generatedOtp} (EmailJS preview fallback active).`,
      );
      setEmailOtpStatus('Demo OTP Preview ready below — enter the 6-digit code to verify.');
      setForgotStep('otp');
      setEmailResendTimer(30);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyEmailOtp = (e: React.FormEvent) => {
    e.preventDefault();
    const cd = getOtpCooldownState(`email:${cleanForgotEmail}`);
    if (cd.isBlocked) {
      setError(
        `OTP verification locked. Please wait ${formatRemainingCooldown(cd.remainingMs)}.`,
      );
      return;
    }
    if (!generatedEmailOtp || emailOtpInput.trim() !== generatedEmailOtp) {
      const outcome = recordWrongOtpAttempt(`email:${cleanForgotEmail}`);
      setNowTick(Date.now());
      if (outcome.triggeredCooldown === '30m') {
        setError('3 wrong OTP attempts! Cooldown active for 30 minutes.');
      } else if (outcome.triggeredCooldown === '2h') {
        setError('3 more wrong OTP attempts! Extended cooldown active for 2 hours.');
      } else {
        setError(
          `Incorrect OTP code. ${outcome.attemptsRemainingBeforeLock} attempt(s) left before cooldown.`,
        );
      }
      return;
    }
    // Clear cooldown on successful OTP verification
    clearOtpCooldown(`email:${cleanForgotEmail}`);
    setError('');
    setEmailDemoToast(null);
    setEmailOtpStatus('✅ Email OTP verified! Set your new password below.');
    setForgotStep('reset');
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetStrength.valid) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (!resetPasswordsMatch) {
      setError('New passwords do not match.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const resp = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanForgotEmail,
          newPassword: resetNewPassword,
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        email?: string;
        displayName?: string;
        token?: string;
        error?: string;
      };
      if (!resp.ok || !data.email) {
        setError(data.error || 'Could not reset password.');
        return;
      }
      await onEmailSignIn(data.email, data.displayName || data.email.split('@')[0], data.token || null);
      setForgotStep('email');
      setAuthView('signin');
      setResetNewPassword('');
      setResetConfirmPassword('');
      setEmailOtpInput('');
      setGeneratedEmailOtp(null);
      onClose();
    } catch {
      setError('Unable to reach password reset service.');
    } finally {
      setBusy(false);
    }
  };

  const cleanupRecaptchaArtifacts = () => {
    if (recaptchaVerifierRef.current) {
      try {
        recaptchaVerifierRef.current.clear();
      } catch {
        // ignore
      }
      recaptchaVerifierRef.current = null;
    }
    if (typeof document !== 'undefined') {
      const container = document.getElementById('recaptcha-container');
      if (container) container.innerHTML = '';
      document.querySelectorAll('body > div').forEach((node) => {
        if (
          node.id !== 'root' &&
          node.querySelector(
            'iframe[src*="google.com/recaptcha"], iframe[src*="recaptcha.net"], iframe[title*="recaptcha"]',
          )
        ) {
          node.remove();
        }
      });
    }
  };

  const triggerSendFirebaseSmsOtp = async () => {
    if (!phoneValid) {
      setError('Enter a valid 10-digit Indian mobile number (starting with 6-9).');
      return;
    }
    const cd = getOtpCooldownState(`phone:${e164Phone}`);
    if (cd.isBlocked) {
      setError(
        `Too many wrong SMS OTP attempts. Try again in ${formatRemainingCooldown(cd.remainingMs)}.`,
      );
      return;
    }

    setError('');
    setBusy(true);
    setFallbackChallengeId(null);
    setFallbackPreviewOtp(null);
    setSmsStatusMsg('Sending SMS OTP via Firebase...');

    try {
      cleanupRecaptchaArtifacts();
      const verifier = new RecaptchaVerifier(auth, 'recaptcha-container', {
        size: 'invisible',
      });
      recaptchaVerifierRef.current = verifier;

      let timeoutId: number | undefined;
      const result = await Promise.race([
        signInWithPhoneNumber(auth, e164Phone, verifier),
        new Promise<ConfirmationResult>((_, reject) => {
          timeoutId = window.setTimeout(() => {
            reject(new Error('firebase-recaptcha-timeout'));
          }, 4500);
        }),
      ]).finally(() => {
        if (timeoutId !== undefined) window.clearTimeout(timeoutId);
      });

      setConfirmationResult(result);
      setSmsStep('verify');
      setSmsResendTimer(30);
      setSmsStatusMsg(`6-digit SMS OTP sent to ${e164Phone}.`);
    } catch (fbErr) {
      cleanupRecaptchaArtifacts();
      window.setTimeout(cleanupRecaptchaArtifacts, 350);
      // If Firebase Console Phone provider isn't enabled or reCAPTCHA times out on localhost/iframe, use server OTP relay fallback cleanly
      const fbMsg = fbErr instanceof Error ? fbErr.message : '';
      try {
        const resp = await fetch('/api/otp/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ target: e164Phone, purpose: 'phone-login' }),
        });
        const data = (await resp.json()) as {
          challengeId?: string;
          previewOtp?: string;
          error?: string;
        };
        if (resp.ok && data.challengeId) {
          setConfirmationResult(null);
          setFallbackChallengeId(data.challengeId);
          setFallbackPreviewOtp(data.previewOtp || null);
          setSmsStep('verify');
          setSmsResendTimer(30);
          setSmsStatusMsg(
            fbMsg.includes('operation-not-allowed') || fbMsg.includes('billing')
              ? `Firebase SMS needs Phone Sign-In enabled in Firebase Console — switched to instant OTP relay for ${e164Phone}.`
              : `OTP ready for ${e164Phone}.`,
          );
        } else {
          setError(data.error || fbMsg || 'Unable to send SMS OTP.');
        }
      } catch {
        setError(fbMsg || 'Failed to send SMS OTP.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleVerifySmsOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cd = getOtpCooldownState(`phone:${e164Phone}`);
    if (cd.isBlocked) {
      setError(
        `SMS OTP locked due to wrong attempts. Try again in ${formatRemainingCooldown(cd.remainingMs)}.`,
      );
      return;
    }
    if (smsOtpInput.trim().length !== 6) {
      setError('Enter the 6-digit SMS OTP.');
      return;
    }

    setError('');
    setBusy(true);
    try {
      if (confirmationResult) {
        const credential = await confirmationResult.confirm(smsOtpInput.trim());
        const idToken = await credential.user.getIdToken();
        clearOtpCooldown(`phone:${e164Phone}`);
        onPhoneVerified(e164Phone);
        await onPhoneSessionLogin(
          '',
          nameInput.trim() || `Member ${cleanTenDigits.slice(-4)}`,
          idToken,
          e164Phone,
        );
        setSmsStep('input');
        setSmsOtpInput('');
        setConfirmationResult(null);
        onClose();
        return;
      }

      if (fallbackChallengeId) {
        const resp = await fetch('/api/otp/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            challengeId: fallbackChallengeId,
            code: smsOtpInput.trim(),
          }),
        });
        const data = (await resp.json()) as {
          verifiedTarget?: string;
          proofToken?: string;
          error?: string;
        };
        if (!resp.ok || !data.verifiedTarget || !data.proofToken) {
          throw new Error(data.error || 'Incorrect OTP code.');
        }
        clearOtpCooldown(`phone:${e164Phone}`);
        onPhoneVerified(data.verifiedTarget);
        await onPhoneSessionLogin(
          data.proofToken,
          nameInput.trim() || `Member ${data.verifiedTarget.slice(-4)}`,
        );
        setSmsStep('input');
        setSmsOtpInput('');
        setFallbackChallengeId(null);
        setFallbackPreviewOtp(null);
        onClose();
      }
    } catch (err) {
      const outcome = recordWrongOtpAttempt(`phone:${e164Phone}`);
      setNowTick(Date.now());
      if (outcome.triggeredCooldown === '30m') {
        setError('3 wrong OTP attempts! Mobile OTP locked for 30 minutes.');
      } else if (outcome.triggeredCooldown === '2h') {
        setError('3 more wrong OTP attempts! Mobile OTP locked for 2 hours.');
      } else {
        const baseMsg = err instanceof Error ? err.message : 'Incorrect OTP code.';
        setError(
          `${baseMsg} (${outcome.attemptsRemainingBeforeLock} attempt(s) left before cooldown)`,
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleKioskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (kioskPasscode.trim().length < 6) {
      setError('Kiosk passcode must be at least 6 characters.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const endpoint = needsFirstRunClaim ? '/api/kiosk/claim' : '/api/kiosk/login';
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          passcode: kioskPasscode.trim(),
          operatorName: kioskOperator.trim() || 'Admin Operator',
          role: kioskRole,
        }),
      });
      const data = (await resp.json()) as {
        token?: string;
        role?: 'admin' | 'team';
        operatorName?: string;
        error?: string;
      };
      if (!resp.ok || !data.token) {
        setError(data.error || 'Kiosk authentication failed.');
        return;
      }
      onKioskAuthenticated({
        authenticated: true,
        role: data.role || 'admin',
        token: data.token,
        operatorName: data.operatorName || 'Admin Operator',
      });
      setKioskPasscode('');
      onClose();
    } catch {
      setError('Unable to reach Kiosk authentication service.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 animate-modal-slide-up">
        {/* Flipkart Blue + Amazon Gold Hybrid Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between bg-[#2874f0] px-6 py-4 text-white">
          <div>
            <h2 id="auth-modal-title" className="text-lg font-extrabold">
              {mode === 'kiosk'
                ? 'Admin & Team Kiosk'
                : authView === 'forgot'
                  ? 'Reset Password via Email OTP'
                  : authView === 'signup'
                    ? 'Create Your KartoOps Account'
                    : 'Sign In to KartoOps'}
            </h2>
            <p className="text-[11px] text-blue-100">
              Saved permanently in your browser until you click Log Out
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-white/90 hover:bg-white/15"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6">
          {/* Top Mode Switch: Shopper Account vs Admin Kiosk */}
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => {
                setMode('civilian');
                setError('');
              }}
              className={`min-h-[38px] rounded-lg text-xs font-bold transition-colors ${
                mode === 'civilian'
                  ? 'bg-white text-[#2874f0] shadow-xs dark:bg-slate-950 dark:text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Shopper Account
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('kiosk');
                setError('');
              }}
              className={`min-h-[38px] rounded-lg text-xs font-bold transition-colors ${
                mode === 'kiosk'
                  ? 'bg-white text-emerald-700 shadow-xs dark:bg-slate-950 dark:text-emerald-400'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Admin / Team Kiosk
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
            >
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {mode === 'civilian' ? (
            <div className="mt-4 space-y-4">
              {isLoggedIn && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/30">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 text-xs font-extrabold text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Always Logged In Active
                        </span>
                        {verifiedPhone && (
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            ✅ Mobile Verified
                          </span>
                        )}
                      </div>
                      <p className="mt-1 truncate text-sm font-bold text-slate-900 dark:text-white">
                        {userDisplayName || 'KartoOps Shopper'}
                      </p>
                      <p className="truncate text-xs text-slate-600 dark:text-slate-300">
                        {userEmail || verifiedPhone}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthView('signin');
                        setSmsStep('input');
                        setError('');
                        void onLogoutAll();
                      }}
                      className="rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-bold text-red-700 hover:bg-red-50"
                    >
                      Log Out
                    </button>
                  </div>
                </div>
              )}

              {!isLoggedIn && authView === 'forgot' && (
                <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/40 p-4 dark:border-blue-900/40 dark:bg-slate-950">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthView('signin');
                        setForgotStep('email');
                        setError('');
                        setEmailOtpStatus('');
                        setEmailDemoToast(null);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#2874f0] hover:underline"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Back to Login
                    </button>
                    <span className="text-[11px] font-bold text-slate-500">EmailJS OTP Reset</span>
                  </div>

                  {emailCooldown.isBlocked && (
                    <div className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                      <Clock className="h-4 w-4 shrink-0 text-amber-600" />
                      <span>
                        OTP Cooldown Active: Wait {formatRemainingCooldown(emailCooldown.remainingMs)} before retrying.
                      </span>
                    </div>
                  )}

                  {emailOtpStatus && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
                      {emailOtpStatus}
                    </div>
                  )}

                  {emailDemoToast && (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-[11px] font-bold text-indigo-900 dark:border-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-200">
                      <span>{emailDemoToast}</span>
                      {generatedEmailOtp && (
                        <button
                          type="button"
                          onClick={() => setEmailOtpInput(generatedEmailOtp)}
                          className="shrink-0 rounded bg-[#2874f0] px-2 py-1 text-[10px] text-white"
                        >
                          Fill OTP
                        </button>
                      )}
                    </div>
                  )}

                  {forgotStep === 'email' && (
                    <div className="space-y-2.5">
                      <div>
                        <div className="flex items-center justify-between">
                          <label htmlFor="forgot-email" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                            Enter Registered Email
                          </label>
                          {forgotEmailTouched && (
                            <span
                              className={`text-[11px] font-extrabold ${
                                forgotEmailValid ? 'text-emerald-600' : 'text-rose-600'
                              }`}
                            >
                              {forgotEmailValid ? 'Valid ✓' : 'Invalid format ✕'}
                            </span>
                          )}
                        </div>
                        <input
                          id="forgot-email"
                          type="email"
                          value={forgotEmail}
                          onChange={(e) => setForgotEmail(e.target.value)}
                          placeholder="you@gmail.com"
                          className={`mt-1 h-10 w-full rounded-lg border bg-white px-3 text-xs dark:bg-slate-900 dark:text-white ${
                            !forgotEmailTouched
                              ? 'border-slate-300 dark:border-slate-700'
                              : forgotEmailValid
                                ? 'border-emerald-500'
                                : 'border-rose-500'
                          }`}
                        />
                      </div>
                      <button
                        type="button"
                        disabled={busy || emailCooldown.isBlocked}
                        onClick={() => void triggerSendEmailOtp()}
                        className="min-h-[40px] w-full rounded-lg bg-[#2874f0] px-4 text-xs font-extrabold text-white hover:bg-blue-700 disabled:opacity-50"
                      >
                        {busy ? 'Sending OTP...' : 'Send OTP'}
                      </button>
                    </div>
                  )}

                  {forgotStep === 'otp' && (
                    <form onSubmit={handleVerifyEmailOtp} className="space-y-2.5">
                      <label htmlFor="forgot-otp-input" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                        Enter 6-Digit Email OTP ({cleanForgotEmail})
                      </label>
                      <div className="flex gap-2">
                        <input
                          id="forgot-otp-input"
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={emailOtpInput}
                          onChange={(e) => setEmailOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="6-digit OTP"
                          className="h-10 flex-1 rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm tracking-widest dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                          required
                        />
                        <button
                          type="submit"
                          disabled={busy || emailCooldown.isBlocked}
                          className="min-h-[40px] rounded-lg bg-emerald-600 px-4 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          Verify OTP
                        </button>
                      </div>
                      <div className="flex items-center justify-between text-[11px]">
                        <button
                          type="button"
                          disabled={busy || emailResendTimer > 0 || emailCooldown.isBlocked}
                          onClick={() => void triggerSendEmailOtp()}
                          className="inline-flex items-center gap-1 font-bold text-[#2874f0] hover:underline disabled:text-slate-400"
                        >
                          <RefreshCw className="h-3 w-3" />
                          {emailResendTimer > 0 ? `Resend OTP in ${emailResendTimer}s` : 'Resend OTP'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setForgotStep('email')}
                          className="text-slate-500 hover:underline"
                        >
                          Change email
                        </button>
                      </div>
                    </form>
                  )}

                  {forgotStep === 'reset' && (
                    <form onSubmit={(e) => void handleResetPasswordSubmit(e)} className="space-y-3">
                      <div>
                        <div className="flex items-center justify-between">
                          <label htmlFor="reset-pass" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                            New Password
                          </label>
                          {resetNewPassword.length > 0 && (
                            <span
                              className={`text-[11px] font-bold ${
                                resetStrength.score >= 2
                                  ? 'text-emerald-600'
                                  : resetStrength.valid
                                    ? 'text-amber-600'
                                    : 'text-rose-600'
                              }`}
                            >
                              Strength: {resetStrength.label}
                            </span>
                          )}
                        </div>
                        <div className="relative mt-1">
                          <input
                            id="reset-pass"
                            type={showResetNewPass ? 'text' : 'password'}
                            value={resetNewPassword}
                            onChange={(e) => setResetNewPassword(e.target.value)}
                            placeholder="Enter new password (min 6 chars)"
                            className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-3 pr-10 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                            required
                          />
                          <button
                            type="button"
                            onClick={() => setShowResetNewPass((s) => !s)}
                            aria-label={showResetNewPass ? 'Hide new password' : 'Show new password'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                          >
                            {showResetNewPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between">
                          <label htmlFor="reset-confirm-pass" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                            Confirm New Password
                          </label>
                          {resetConfirmPassword.length > 0 && (
                            <span
                              className={`text-[11px] font-extrabold ${
                                resetPasswordsMatch ? 'text-emerald-600' : 'text-rose-600'
                              }`}
                            >
                              {resetPasswordsMatch ? '✅ Passwords Match' : '❌ Passwords Do Not Match'}
                            </span>
                          )}
                        </div>
                        <div className="relative mt-1">
                          <input
                            id="reset-confirm-pass"
                            type={showResetConfirmPass ? 'text' : 'password'}
                            value={resetConfirmPassword}
                            onChange={(e) => setResetConfirmPassword(e.target.value)}
                            placeholder="Re-enter new password"
                            className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-3 pr-10 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                            required
                          />
                          <button
                            type="button"
                            onClick={() => setShowResetConfirmPass((s) => !s)}
                            aria-label={showResetConfirmPass ? 'Hide confirm password' : 'Show confirm password'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                          >
                            {showResetConfirmPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={busy || !resetStrength.valid || !resetPasswordsMatch}
                        className="min-h-[40px] w-full rounded-lg bg-[#ff9f00] px-4 text-xs font-extrabold text-slate-950 hover:bg-[#f39300] disabled:opacity-50"
                      >
                        {busy ? 'Saving...' : 'Save New Password & Sign In'}
                      </button>
                    </form>
                  )}
                </div>
              )}

              {!isLoggedIn && authView !== 'forgot' && (
                <>
                  {/* Login vs Sign-Up Toggle Banner */}
                  <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2 text-xs dark:border-amber-900/40 dark:bg-amber-950/20">
                    <span className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-amber-200">
                      {authView === 'signup' ? (
                        <>
                          <UserPlus className="h-3.5 w-3.5 text-[#2874f0]" />
                          New User? Get 25 KartoOps Coins
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                          Welcome back! Sign In
                        </>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthView((v) => (v === 'signup' ? 'signin' : 'signup'));
                        setError('');
                      }}
                      className="font-extrabold text-[#2874f0] hover:underline"
                    >
                      {authView === 'signup' ? 'Already have an account? Sign In' : 'New User? Sign Up'}
                    </button>
                  </div>

                  <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={async () => {
                        setError('');
                        setBusy(true);
                        try {
                          await onGoogleSignIn();
                          onClose();
                        } catch (err) {
                          setError(
                            err instanceof Error
                              ? err.message
                              : 'Google sign-in popup was closed or blocked.',
                          );
                        } finally {
                          setBusy(false);
                        }
                      }}
                      disabled={busy}
                      className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-xs font-bold text-slate-900 shadow-xs hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      <Mail className="h-4 w-4 text-[#2874f0]" />
                      Continue with Google (Gmail)
                    </button>

                    {authView === 'signin' ? (
                      <form
                        onSubmit={(e) => void handleLoginSubmit(e)}
                        className="space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800"
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <label htmlFor="login-email" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                              Enter your Email
                            </label>
                            {emailTouched && (
                              <span
                                className={`text-[11px] font-extrabold ${
                                  emailValid ? 'text-emerald-600' : 'text-rose-600'
                                }`}
                              >
                                {emailValid ? 'Valid ✓' : 'Invalid format ✕'}
                              </span>
                            )}
                          </div>
                          <input
                            id="login-email"
                            type="email"
                            value={emailInput}
                            onChange={(e) => setEmailInput(e.target.value)}
                            placeholder="Enter your Email (e.g. you@gmail.com)"
                            className={`mt-1 h-10 w-full rounded-lg border bg-white px-3 text-xs dark:bg-slate-950 dark:text-white ${
                              !emailTouched
                                ? 'border-slate-300 dark:border-slate-700'
                                : emailValid
                                  ? 'border-emerald-500'
                                  : 'border-rose-500'
                            }`}
                            required
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between">
                            <label htmlFor="login-password" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                              Enter your Password
                            </label>
                            <div className="flex items-center gap-2">
                              {passwordInput.length > 0 && (
                                <span
                                  className={`text-[11px] font-extrabold ${
                                    passwordStrength.valid ? 'text-emerald-600' : 'text-rose-600'
                                  }`}
                                >
                                  {passwordStrength.valid ? 'Valid ✓' : 'Min 6 chars ✕'}
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setForgotEmail(emailInput.trim());
                                  setForgotStep('email');
                                  setError('');
                                  setAuthView('forgot');
                                }}
                                className="text-[11px] font-extrabold text-[#2874f0] hover:underline"
                              >
                                Forgot Password?
                              </button>
                            </div>
                          </div>
                          <div className="relative mt-1">
                            <Lock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                            <input
                              id="login-password"
                              type={showPassword ? 'text' : 'password'}
                              value={passwordInput}
                              onChange={(e) => setPasswordInput(e.target.value)}
                              placeholder="Enter your Password"
                              className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-10 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                              required
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((s) => !s)}
                              aria-label={showPassword ? 'Hide password' : 'Show password'}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 dark:text-slate-400"
                            >
                              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            </button>
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={busy}
                          className="min-h-[40px] w-full rounded-lg bg-[#ff9f00] px-4 text-xs font-extrabold text-slate-950 hover:bg-[#f39300] disabled:opacity-60"
                        >
                          {busy ? 'Signing In...' : 'Sign In Permanently'}
                        </button>
                        <div className="pt-1 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              setAuthView('signup');
                              setError('');
                            }}
                            className="text-xs font-bold text-[#2874f0] hover:underline"
                          >
                            New User? Create Account (Sign Up)
                          </button>
                        </div>
                      </form>
                    ) : (
                      <form
                        onSubmit={(e) => void handleSignUpSubmit(e)}
                        className="space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800"
                      >
                        <div>
                          <label htmlFor="signup-name" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                            Full Name (Shown on Reviews &amp; Orders)
                          </label>
                          <input
                            id="signup-name"
                            type="text"
                            value={nameInput}
                            onChange={(e) => setNameInput(e.target.value)}
                            placeholder="Enter your full name"
                            className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            required
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between">
                            <label htmlFor="signup-email" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                              Enter Email
                            </label>
                            {emailTouched && (
                              <span
                                className={`text-[11px] font-extrabold ${
                                  emailValid ? 'text-emerald-600' : 'text-rose-600'
                                }`}
                              >
                                {emailValid ? 'Valid ✓' : 'Invalid format ✕'}
                              </span>
                            )}
                          </div>
                          <input
                            id="signup-email"
                            type="email"
                            value={emailInput}
                            onChange={(e) => setEmailInput(e.target.value)}
                            placeholder="Enter Email (you@gmail.com)"
                            className={`mt-1 h-9 w-full rounded-lg border bg-white px-3 text-xs dark:bg-slate-950 dark:text-white ${
                              !emailTouched
                                ? 'border-slate-300 dark:border-slate-700'
                                : emailValid
                                  ? 'border-emerald-500'
                                  : 'border-rose-500'
                            }`}
                            required
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between">
                            <label htmlFor="signup-password" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                              New Password
                            </label>
                            {passwordInput.length > 0 && (
                              <span
                                className={`text-[11px] font-extrabold ${
                                  passwordStrength.score >= 3
                                    ? 'text-emerald-600'
                                    : passwordStrength.score === 2
                                      ? 'text-blue-600'
                                      : passwordStrength.valid
                                        ? 'text-amber-600'
                                        : 'text-rose-600'
                                }`}
                              >
                                Strength: {passwordStrength.label}
                              </span>
                            )}
                          </div>
                          <div className="relative mt-1">
                            <input
                              id="signup-password"
                              type={showPassword ? 'text' : 'password'}
                              value={passwordInput}
                              onChange={(e) => setPasswordInput(e.target.value)}
                              placeholder="New Password (min 6 chars)"
                              className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-3 pr-10 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                              required
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((s) => !s)}
                              aria-label={showPassword ? 'Hide new password' : 'Show new password'}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 dark:text-slate-400"
                            >
                              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            </button>
                          </div>
                          {passwordInput.length > 0 && (
                            <div className="mt-1.5 grid grid-cols-3 gap-1">
                              {[1, 2, 3].map((bar) => (
                                <div
                                  key={bar}
                                  className={`h-1 rounded-full ${
                                    passwordStrength.score >= bar
                                      ? passwordStrength.score === 3
                                        ? 'bg-emerald-500'
                                        : passwordStrength.score === 2
                                          ? 'bg-blue-500'
                                          : 'bg-amber-500'
                                      : 'bg-slate-200 dark:bg-slate-800'
                                  }`}
                                />
                              ))}
                            </div>
                          )}
                        </div>

                        <div>
                          <div className="flex items-center justify-between">
                            <label htmlFor="signup-confirm-password" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                              Confirm Password
                            </label>
                            {confirmPasswordInput.length > 0 && (
                              <span
                                className={`text-[11px] font-extrabold ${
                                  passwordsMatch ? 'text-emerald-600' : 'text-rose-600'
                                }`}
                              >
                                {passwordsMatch ? '✅ Passwords Match' : '❌ Passwords Do Not Match'}
                              </span>
                            )}
                          </div>
                          <div className="relative mt-1">
                            <input
                              id="signup-confirm-password"
                              type={showConfirmPassword ? 'text' : 'password'}
                              value={confirmPasswordInput}
                              onChange={(e) => setConfirmPasswordInput(e.target.value)}
                              placeholder="Confirm Password"
                              className={`h-9 w-full rounded-lg border bg-white pl-3 pr-10 text-xs dark:bg-slate-950 dark:text-white ${
                                confirmPasswordInput.length === 0
                                  ? 'border-slate-300 dark:border-slate-700'
                                  : passwordsMatch
                                    ? 'border-emerald-500'
                                    : 'border-rose-500'
                              }`}
                              required
                            />
                            <button
                              type="button"
                              onClick={() => setShowConfirmPassword((s) => !s)}
                              aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 dark:text-slate-400"
                            >
                              {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            </button>
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={busy}
                          className="min-h-[40px] w-full rounded-lg bg-[#ff9f00] px-4 text-xs font-extrabold text-slate-950 hover:bg-[#f39300] disabled:opacity-60"
                        >
                          {busy ? 'Creating Account...' : 'Create Account'}
                        </button>
                        <div className="pt-1 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              setAuthView('signin');
                              setError('');
                            }}
                            className="text-xs font-bold text-[#2874f0] hover:underline"
                          >
                            Already have an account? Login
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                </>
              )}

              {/* Firebase Phone Authentication (+91 SMS OTP) */}
              <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900 dark:text-white">
                    <Phone className="h-4 w-4 text-[#2874f0]" />
                    <span>Verify Mobile with SMS OTP</span>
                  </div>
                  {verifiedPhone && (
                    <span className="rounded bg-emerald-100 px-2 py-0.5 text-[11px] font-extrabold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                      ✅ Mobile Verified ({verifiedPhone})
                    </span>
                  )}
                </div>

                {smsCooldown.isBlocked && (
                  <div className="mt-2 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                    <Clock className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                    <span>
                      SMS OTP locked for {formatRemainingCooldown(smsCooldown.remainingMs)} after repeated wrong attempts.
                    </span>
                  </div>
                )}

                {smsStatusMsg && (
                  <p className="mt-2 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    {smsStatusMsg}
                  </p>
                )}

                {smsStep === 'input' ? (
                  <div className="mt-2.5 flex gap-2">
                    <div className="flex h-10 flex-1 items-center overflow-hidden rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950">
                      <span className="border-r border-slate-200 bg-slate-50 px-2.5 py-2 font-mono text-xs font-bold text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
                        +91
                      </span>
                      <input
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        aria-label="10-digit Indian mobile number"
                        value={cleanTenDigits}
                        onChange={(e) => setPhoneDigits(extractTenDigitIndianMobile(e.target.value))}
                        placeholder="9820411223"
                        className="h-full w-full bg-transparent px-2.5 font-mono text-xs outline-none dark:text-white"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={busy || smsCooldown.isBlocked}
                      onClick={() => void triggerSendFirebaseSmsOtp()}
                      className="min-h-[40px] whitespace-nowrap rounded-lg bg-[#2874f0] px-3.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      {busy ? 'Sending...' : 'Send SMS OTP'}
                    </button>
                  </div>
                ) : (
                  <form onSubmit={(e) => void handleVerifySmsOtp(e)} className="mt-2.5 space-y-2.5">
                    {fallbackPreviewOtp && (
                      <div className="flex items-center justify-between rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 font-mono text-xs font-bold text-blue-900 dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-200">
                        <span>Instant Preview OTP: {fallbackPreviewOtp}</span>
                        <button
                          type="button"
                          onClick={() => setSmsOtpInput(fallbackPreviewOtp)}
                          className="rounded bg-[#2874f0] px-2 py-0.5 font-sans text-[10px] text-white"
                        >
                          Auto-Fill
                        </button>
                      </div>
                    )}
                    <div className="flex gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        aria-label="Enter 6-digit SMS OTP"
                        value={smsOtpInput}
                        onChange={(e) => setSmsOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="6-digit OTP"
                        className="h-10 flex-1 rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs tracking-widest dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                        required
                      />
                      <button
                        type="submit"
                        disabled={busy || smsCooldown.isBlocked}
                        className="min-h-[40px] rounded-lg bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        Verify OTP
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <button
                        type="button"
                        disabled={busy || smsResendTimer > 0 || smsCooldown.isBlocked}
                        onClick={() => void triggerSendFirebaseSmsOtp()}
                        className="inline-flex items-center gap-1 font-bold text-[#2874f0] hover:underline disabled:text-slate-400"
                      >
                        <RefreshCw className="h-3 w-3" />
                        {smsResendTimer > 0 ? `Resend OTP in ${smsResendTimer}s` : 'Resend OTP'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSmsStep('input');
                          setSmsOtpInput('');
                        }}
                        className="text-slate-500 hover:underline"
                      >
                        Change number
                      </button>
                    </div>
                  </form>
                )}
                <div id="recaptcha-container" />
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleKioskSubmit(e)} className="mt-4 space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                  <KeyRound className="h-4 w-4 text-[#2874f0]" />
                  <span>
                    {needsFirstRunClaim
                      ? 'First-Run Admin Kiosk Claim'
                      : 'Restricted Kiosk Authentication'}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {needsFirstRunClaim
                    ? 'Set your initial Admin Kiosk passcode (min 6 chars) to unlock AI Edit, Razorpay, Gift Cards & Inventory.'
                    : 'Enter your Admin or Team Kiosk passcode to unlock full store controls.'}
                </p>
              </div>

              {kioskSession.authenticated ? (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-bold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
                  <span className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4" />
                    Signed in as {kioskSession.operatorName} ({kioskSession.role})
                  </span>
                  <button
                    type="button"
                    onClick={() => void onLogoutAll()}
                    className="rounded bg-white px-2.5 py-1 text-red-600 shadow-xs"
                  >
                    Logout
                  </button>
                </div>
              ) : (
                <>
                  <div>
                    <label htmlFor="kiosk-op" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Operator Name
                    </label>
                    <input
                      id="kiosk-op"
                      type="text"
                      value={kioskOperator}
                      onChange={(e) => setKioskOperator(e.target.value)}
                      placeholder="e.g. Store Owner"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>

                  {!needsFirstRunClaim && (
                    <div>
                      <label htmlFor="kiosk-role" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Access Role
                      </label>
                      <select
                        id="kiosk-role"
                        value={kioskRole}
                        onChange={(e) => setKioskRole(e.target.value as 'admin' | 'team')}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      >
                        <option value="admin">Admin (Full Control)</option>
                        <option value="team">Team Member (Interface &amp; Dispatch)</option>
                      </select>
                    </div>
                  )}

                  <div>
                    <label htmlFor="kiosk-pin" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {needsFirstRunClaim ? 'Create Admin Kiosk Passcode (min 6 chars)' : 'Kiosk Passcode'}
                    </label>
                    <input
                      id="kiosk-pin"
                      type="password"
                      value={kioskPasscode}
                      onChange={(e) => setKioskPasscode(e.target.value)}
                      placeholder="••••••"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      required
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[44px] w-full rounded-xl bg-[#2874f0] px-4 text-xs font-extrabold text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    {busy
                      ? 'Verifying...'
                      : needsFirstRunClaim
                        ? 'Claim & Unlock Kiosk'
                        : 'Unlock Kiosk Console'}
                  </button>
                </>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
