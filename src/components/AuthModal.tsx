import React, { useState } from 'react';
import { Eye, EyeOff, LogOut, Mail, ShieldCheck, UserCheck } from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  formatFirebaseAuthError,
  resetGmailPassword,
  signInWithGmail,
  signOutAccount,
  signUpWithGmail,
  type CloudPlayerData,
} from '../firebase';

interface AuthModalProps {
  currentUser: User | null;
  currentNickname: string;
  currentSeedData: CloudPlayerData;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  onAuthenticated: (user: User, profile: CloudPlayerData) => void;
  onSignedOut: () => void;
  onUpdateNickname: (nextName: string) => void;
  onClose: () => void;
}

type AuthTab = 'signin' | 'signup';

export const AuthModal: React.FC<AuthModalProps> = ({
  currentUser,
  currentNickname,
  currentSeedData,
  syncStatus,
  onAuthenticated,
  onSignedOut,
  onUpdateNickname,
  onClose,
}) => {
  const [tab, setTab] = useState<AuthTab>('signin');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [runnerName, setRunnerName] = useState<string>(currentNickname || 'Runner');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMsg('Enter a valid email address (for example, runner@example.com).');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }

    if (tab === 'signup') {
      if (password !== confirmPassword) {
        setErrorMsg('Passwords do not match.');
        return;
      }
      if (!runnerName.trim()) {
        setErrorMsg('Enter a runner name for your profile.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (tab === 'signup') {
        const { user, profile } = await signUpWithGmail(
          trimmedEmail,
          password,
          runnerName,
          currentSeedData
        );
        onAuthenticated(user, profile);
      } else {
        const { user, profile } = await signInWithGmail(
          trimmedEmail,
          password,
          currentSeedData
        );
        onAuthenticated(user, profile);
      }
    } catch (err) {
      setErrorMsg(formatFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMsg('Enter your email address above first to send a password reset link.');
      return;
    }
    setSubmitting(true);
    try {
      await resetGmailPassword(trimmedEmail);
      setInfoMsg(`Password reset email sent to ${trimmedEmail}.`);
    } catch (err) {
      setErrorMsg(formatFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await signOutAccount();
      onSignedOut();
    } catch (err) {
      setErrorMsg(formatFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center overflow-y-auto bg-[#060913]/85 p-3 backdrop-blur-md sm:p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-800 bg-[#0D1322]/96 p-5 shadow-2xl sm:p-7">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">
              {currentUser ? 'Player Account' : tab === 'signin' ? 'Sign In' : 'Create Account'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              {currentUser
                ? 'Your scores, orbs, trails, and challenges sync across sessions.'
                : 'Use your email and the password you set up to save progress.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 shrink-0 items-center rounded-lg border border-slate-700 bg-slate-900 px-3.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 hover:text-white"
          >
            Back
          </button>
        </div>

        {errorMsg && (
          <div className="mt-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-rose-300">
            {errorMsg}
          </div>
        )}

        {infoMsg && (
          <div className="mt-4 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-emerald-300">
            {infoMsg}
          </div>
        )}

        {currentUser ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-lg border border-slate-800 bg-[#060913] p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <UserCheck className="h-4 w-4 shrink-0 text-cyan-300" />
                  <span className="truncate font-mono text-xs text-slate-200">
                    {currentUser.email || 'Signed-in Runner'}
                  </span>
                </div>
                <span className="shrink-0 font-mono text-[11px] text-emerald-300">
                  {syncStatus === 'syncing'
                    ? 'Saving...'
                    : syncStatus === 'error'
                      ? 'Sync Issue'
                      : 'Cloud Synced'}
                </span>
              </div>

              <div className="mt-4">
                <label
                  htmlFor="account-runner-name"
                  className="block text-xs font-medium text-slate-400"
                >
                  Runner Name
                </label>
                <input
                  id="account-runner-name"
                  type="text"
                  maxLength={16}
                  value={currentNickname}
                  onChange={(e) => onUpdateNickname(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-700 bg-[#0D1322] px-3 text-sm text-white outline-none focus:border-cyan-400"
                />
              </div>

              <div className="mt-4 grid grid-cols-3 gap-3 border-t border-slate-800/80 pt-3 font-mono tabular-nums">
                <div>
                  <div className="text-[11px] text-slate-400">Best Score</div>
                  <div className="mt-0.5 text-sm font-semibold text-white">
                    {currentSeedData.highScores.bestScore.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">Orbs</div>
                  <div className="mt-0.5 text-sm font-semibold text-emerald-300">
                    {currentSeedData.cosmetics.orbBalance}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">Max Lvl</div>
                  <div className="mt-0.5 text-sm font-semibold text-cyan-300">
                    {currentSeedData.highScores.bestLevel}/12
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-400">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-300" />
              <span>Account progress is stored privately for this email only.</span>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={handleSignOut}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 text-sm font-semibold text-rose-200 transition-colors hover:bg-rose-500/20 disabled:opacity-50"
            >
              <LogOut className="h-4 w-4" />
              <span>{submitting ? 'Signing Out...' : 'Sign Out'}</span>
            </button>
          </div>
        ) : (
          <>
            {/* Tabs */}
            <div className="mt-4 grid grid-cols-2 gap-1 rounded-lg border border-slate-800 bg-[#060913] p-1">
              <button
                type="button"
                onClick={() => {
                  setTab('signin');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={`h-10 rounded-md text-xs font-semibold transition-colors ${
                  tab === 'signin'
                    ? 'bg-slate-800 text-cyan-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('signup');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={`h-10 rounded-md text-xs font-semibold transition-colors ${
                  tab === 'signup'
                    ? 'bg-slate-800 text-cyan-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Sign Up
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              {tab === 'signup' && (
                <div>
                  <label
                    htmlFor="auth-runner-name"
                    className="block text-xs font-medium text-slate-400"
                  >
                    Runner Name
                  </label>
                  <input
                    id="auth-runner-name"
                    type="text"
                    maxLength={16}
                    value={runnerName}
                    onChange={(e) => setRunnerName(e.target.value)}
                    placeholder="Runner"
                    className="mt-1 h-10 w-full rounded-lg border border-slate-700 bg-[#060913] px-3 text-sm text-white outline-none focus:border-cyan-400"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-gmail"
                  className="block text-xs font-medium text-slate-400"
                >
                  Email Address
                </label>
                <div className="relative mt-1">
                  <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    id="auth-gmail"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="player@example.com"
                    className="h-10 w-full rounded-lg border border-slate-700 bg-[#060913] pr-3 pl-9 text-sm text-white outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-medium text-slate-400"
                >
                  Password
                </label>
                <div className="relative mt-1">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={tab === 'signup' ? 'new-password' : 'current-password'}
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={tab === 'signup' ? 'At least 6 characters' : 'Enter your password'}
                    className="h-10 w-full rounded-lg border border-slate-700 bg-[#060913] pr-10 pl-3 text-sm text-white outline-none focus:border-cyan-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1.5 text-slate-400 hover:text-slate-200"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {tab === 'signup' && (
                <div>
                  <label
                    htmlFor="auth-confirm-password"
                    className="block text-xs font-medium text-slate-400"
                  >
                    Confirm Password
                  </label>
                  <input
                    id="auth-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    className="mt-1 h-10 w-full rounded-lg border border-slate-700 bg-[#060913] px-3 text-sm text-white outline-none focus:border-cyan-400"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="mt-2 h-11 w-full rounded-lg bg-cyan-400 px-5 font-display text-sm font-bold text-[#041018] transition-colors hover:bg-cyan-300 disabled:opacity-50"
              >
                {submitting
                  ? tab === 'signup'
                    ? 'Creating Account...'
                    : 'Signing In...'
                  : tab === 'signup'
                    ? 'Sign Up with Email'
                    : 'Sign In'}
              </button>

              {tab === 'signin' && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleResetPassword}
                    className="text-xs text-slate-400 transition-colors hover:text-cyan-300"
                  >
                    Forgot password?
                  </button>
                </div>
              )}
            </form>
          </>
        )}
      </div>
    </div>
  );
};
