import type { User } from 'firebase/auth';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  LogOut,
  Mail,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { auth, googleProvider } from '../firebase';
import { isSafeHttpUrl } from '../lib/seo';

interface AuthModalProps {
  isOpen: boolean;
  user: User | null;
  isAdmin: boolean;
  onClose: () => void;
  onOpenAdmin: () => void;
}

type AuthTab = 'login' | 'register' | 'reset';

export function AuthModal({ isOpen, user, isAdmin, onClose, onOpenAdmin }: AuthModalProps) {
  const [tab, setTab] = useState<AuthTab>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [photoURL, setPhotoURL] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setDisplayName(user.displayName || '');
      setPhotoURL(user.photoURL || '');
    }
    setError(null);
    setNotice(null);
  }, [user, isOpen]);

  if (!isOpen) return null;

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await signInWithPopup(auth, googleProvider);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (tab === 'login') {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        onClose();
      } else if (tab === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (displayName.trim()) {
          await updateProfile(cred.user, {
            displayName: displayName.trim().slice(0, 80),
          });
        }
        await sendEmailVerification(cred.user);
        setNotice(
          'Account created! Please check your inbox and verify your email to enable cloud sync.'
        );
      } else {
        await sendPasswordResetEmail(auth, email.trim());
        setNotice('Password reset instructions sent to your email address.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication request failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const safePhoto =
        photoURL.trim() && isSafeHttpUrl(photoURL.trim()) ? photoURL.trim() : user.photoURL || '';
      await updateProfile(user, {
        displayName: displayName.trim().slice(0, 80) || user.displayName,
        photoURL: safePhoto,
      });
      setNotice('Profile updated successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (!user) return;
    setBusy(true);
    setError(null);
    try {
      await sendEmailVerification(user);
      setNotice('Verification link sent. Refresh after verifying.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send verification email.');
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    try {
      await signOut(auth);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="User Account"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md rounded-2xl border border-zinc-200 dark:border-white/12 bg-white dark:bg-[#141418] p-6 sm:p-7 shadow-2xl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close account modal"
          className="absolute right-4 top-4 inline-flex h-9 w-9 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-white/10"
        >
          <X className="h-5 w-5" />
        </button>

        {user ? (
          <div className="space-y-5">
            <div className="flex items-center gap-4">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Profile picture'}
                  className="h-14 w-14 rounded-full object-cover border border-rose-500/40"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-rose-600/15 text-rose-600 dark:text-rose-400">
                  <UserIcon className="h-7 w-7" />
                </div>
              )}
              <div className="min-w-0">
                <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-white truncate">
                  {user.displayName || 'Boflix Member'}
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">{user.email}</p>
                {isAdmin && (
                  <span className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Administrator Access
                  </span>
                )}
              </div>
            </div>

            {!user.emailVerified && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 p-3.5 text-xs text-amber-800 dark:text-amber-200">
                <p className="font-semibold">Email verification pending</p>
                <p className="mt-1">
                  Verify your email address to enable cross-device Firestore cloud sync.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleResendVerification()}
                  className="mt-2 font-semibold text-amber-900 dark:text-amber-100 underline"
                >
                  Resend Verification Email
                </button>
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs text-rose-700 dark:text-rose-200">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
            {notice && (
              <div className="flex items-start gap-2 rounded-lg border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 p-3 text-xs text-emerald-700 dark:text-emerald-200">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{notice}</span>
              </div>
            )}

            <form onSubmit={handleUpdateProfile} className="space-y-3 border-t border-zinc-200 dark:border-white/10 pt-4">
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="h-10 w-full rounded-lg border border-zinc-300 dark:border-white/12 bg-zinc-50 dark:bg-[#09090B] px-3 text-sm text-zinc-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Avatar Image URL (HTTPS)
                </label>
                <input
                  type="url"
                  value={photoURL}
                  onChange={(e) => setPhotoURL(e.target.value)}
                  placeholder="https://..."
                  className="h-10 w-full rounded-lg border border-zinc-300 dark:border-white/12 bg-zinc-50 dark:bg-[#09090B] px-3 text-sm text-zinc-900 dark:text-white"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[42px] rounded-lg bg-rose-600 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {busy ? 'Saving...' : 'Save Profile'}
              </button>
            </form>

            <div className="flex items-center gap-2 pt-2 border-t border-zinc-200 dark:border-white/10">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAdmin();
                  }}
                  className="flex-1 inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-rose-500/50 bg-rose-600/15 text-xs font-semibold text-rose-600 dark:text-rose-300 hover:bg-rose-600/25"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>Admin Dashboard</span>
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSignOut()}
                className="flex-1 inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-zinc-300 dark:border-white/12 bg-zinc-100 dark:bg-white/5 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-white/10"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div>
              <h2 className="font-display text-xl font-bold text-zinc-900 dark:text-white">
                {tab === 'login'
                  ? 'Sign in to Boflix'
                  : tab === 'register'
                    ? 'Create your Boflix account'
                    : 'Reset your password'}
              </h2>
              <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                Sync your watchlist, favorites, and continue watching progress across devices.
              </p>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleGoogleSignIn()}
              className="flex w-full min-h-[44px] items-center justify-center gap-2.5 rounded-lg border border-zinc-300 dark:border-white/15 bg-white dark:bg-[#09090B] px-4 text-sm font-semibold text-zinc-900 dark:text-white hover:bg-zinc-50 dark:hover:bg-white/5 transition-colors disabled:opacity-50"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24">
                <path
                  fill="#EA4335"
                  d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.6 2.8C6.1 7.2 8.8 5 12 5z"
                />
                <path
                  fill="#4285F4"
                  d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.7z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.2 14.8c-.2-.8-.4-1.6-.4-2.5s.2-1.7.4-2.5L1.6 7C.6 9 0 11.2 0 12.3s.6 3.4 1.6 5.3l3.6-2.8z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.2 0-5.9-2.2-6.8-5.1l-3.6 2.8C3.5 21.4 7.4 24 12 24z"
                />
              </svg>
              <span>Continue with Google</span>
            </button>

            <div className="relative flex items-center justify-center">
              <span className="h-px w-full bg-zinc-200 dark:bg-white/10" />
              <span className="bg-white dark:bg-[#141418] px-3 text-[11px] uppercase tracking-wider text-zinc-500">
                or
              </span>
              <span className="h-px w-full bg-zinc-200 dark:bg-white/10" />
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs text-rose-700 dark:text-rose-200">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
            {notice && (
              <div className="flex items-start gap-2 rounded-lg border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 p-3 text-xs text-emerald-700 dark:text-emerald-200">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{notice}</span>
              </div>
            )}

            <form onSubmit={handleEmailAuth} className="space-y-3">
              {tab === 'register' && (
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Name
                  </label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Your name"
                    className="h-10 w-full rounded-lg border border-zinc-300 dark:border-white/12 bg-zinc-50 dark:bg-[#09090B] px-3 text-sm text-zinc-900 dark:text-white"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="h-10 w-full rounded-lg border border-zinc-300 dark:border-white/12 bg-zinc-50 dark:bg-[#09090B] pl-9 pr-3 text-sm text-zinc-900 dark:text-white"
                  />
                </div>
              </div>

              {tab !== 'reset' && (
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="h-10 w-full rounded-lg border border-zinc-300 dark:border-white/12 bg-zinc-50 dark:bg-[#09090B] px-3 text-sm text-zinc-900 dark:text-white"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-lg bg-rose-600 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {tab === 'login'
                    ? 'Sign In'
                    : tab === 'register'
                      ? 'Create Account'
                      : 'Send Reset Link'}
                </span>
              </button>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-600 dark:text-zinc-400 pt-2">
              {tab === 'login' ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('register');
                      setError(null);
                    }}
                    className="hover:text-rose-600 dark:hover:text-rose-400 font-medium"
                  >
                    Create an account
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('reset');
                      setError(null);
                    }}
                    className="hover:text-rose-600 dark:hover:text-rose-400"
                  >
                    Forgot password?
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setTab('login');
                    setError(null);
                  }}
                  className="hover:text-rose-600 dark:hover:text-rose-400 font-medium"
                >
                  Back to Sign In
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
