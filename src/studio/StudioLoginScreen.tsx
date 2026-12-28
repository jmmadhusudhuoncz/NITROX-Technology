import React, { useEffect, useState } from 'react';
import {
  Lock,
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Eye,
  EyeOff,
  ShieldCheck,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient';
import { NitroxLogo } from '../components/NitroxLogo';
import {
  clearBrowserAdminLoginFailures,
  getBrowserAdminLoginRateLimit,
  recordBrowserAdminLoginFailure,
} from '../utils/securityHardening';
import { isTableAvailableInLiveDb, markTableMissingInLiveDb } from '../utils/schemaAdapter';

async function recordAdminAuthAuditEvent(
  eventType:
    | 'login_failed'
    | 'login_rate_limited'
    | 'login_succeeded'
    | 'password_reset_requested',
  attemptedEmail: string,
  details: Record<string, unknown> = {}
) {
  if (!isSupabaseConfigured || !supabase || !isTableAvailableInLiveDb('admin_auth_events')) {
    return;
  }
  try {
    const { error } = await supabase.from('admin_auth_events').insert({
      event_type: eventType,
      attempted_email: attemptedEmail.trim().toLowerCase().slice(0, 120),
      details,
    });
    if (error && (error.code === '42P01' || error.code === 'PGRST205')) {
      markTableMissingInLiveDb('admin_auth_events');
    }
  } catch {
    // Non-fatal if Migration 026 has not been applied yet
  }
}

export function StudioLoginScreen({
  onNavigate,
  accessError,
}: {
  onNavigate: (path: string) => void;
  accessError?: string | null;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resetMode, setResetMode] = useState(false);
  const [lockoutSeconds, setLockoutSeconds] = useState<number>(() => {
    const status = getBrowserAdminLoginRateLimit();
    return status.allowed ? 0 : status.retryAfterSeconds;
  });

  useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const timer = window.setInterval(() => {
      const status = getBrowserAdminLoginRateLimit();
      setLockoutSeconds(status.allowed ? 0 : status.retryAfterSeconds);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockoutSeconds]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    if (!isSupabaseConfigured || !supabase) {
      setError('Supabase environment variables are not configured.');
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    const rateStatus = getBrowserAdminLoginRateLimit();
    if (!rateStatus.allowed) {
      setLockoutSeconds(rateStatus.retryAfterSeconds);
      setError(
        `Too many failed sign-in attempts. Please wait ${rateStatus.retryAfterSeconds}s before trying again.`
      );
      void recordAdminAuthAuditEvent('login_rate_limited', cleanEmail, {
        failed_count: rateStatus.failedCount,
        retry_after_seconds: rateStatus.retryAfterSeconds,
      });
      return;
    }

    setSubmitting(true);

    if (resetMode) {
      const recoveryPath = window.location.pathname.startsWith('/studio')
        ? '/studio'
        : '/admin';
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(
        cleanEmail,
        {
          redirectTo: `${window.location.origin}${recoveryPath}`,
        }
      );
      setSubmitting(false);
      void recordAdminAuthAuditEvent('password_reset_requested', cleanEmail, {
        success: !resetErr,
      });
      if (resetErr) {
        setError(resetErr.message);
      } else {
        setInfoMessage(
          'If this email is registered as an authorized NITROX Admin, a recovery link has been dispatched.'
        );
      }
      return;
    }

    const { error: signInErr } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });
    setSubmitting(false);

    if (signInErr) {
      const nextStatus = recordBrowserAdminLoginFailure(cleanEmail);
      void recordAdminAuthAuditEvent('login_failed', cleanEmail, {
        failed_count: nextStatus.failedCount,
      });
      if (!nextStatus.allowed) {
        setLockoutSeconds(nextStatus.retryAfterSeconds);
        setError(
          `Account sign-in temporarily paused for ${nextStatus.retryAfterSeconds}s due to repeated failed attempts.`
        );
      } else {
        setError(
          `Invalid administrator credentials (${nextStatus.remainingAttempts} attempt${
            nextStatus.remainingAttempts === 1 ? '' : 's'
          } remaining before temporary cooldown).`
        );
      }
      return;
    }

    clearBrowserAdminLoginFailures();
    setLockoutSeconds(0);
    void recordAdminAuthAuditEvent('login_succeeded', cleanEmail);
  };

  return (
    <div className="min-h-screen bg-[#F2F3F5] text-[#050505] flex flex-col justify-center items-center px-4 py-10">
      <div className="w-full max-w-lg">
        {/* Login Form */}
        <div className="bg-[#FFFFFF] border border-[#050505]/10 rounded-3xl p-6 sm:p-8 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-6 pb-5 border-b border-[#050505]/10">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-[#050505]">
                  <NitroxLogo compact size="sm" />
                </div>
                <div>
                  <p className="font-display text-sm font-extrabold text-[#050505]">
                    NITROX TECHNOLOGY
                  </p>
                  <p className="text-[11px] text-[#050505]/60">
                    Agency Management Workspace
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 text-[10px] font-mono font-bold uppercase tracking-widest bg-[#164BFF] text-[#FFFFFF] rounded-full">
                4-Admin RBAC
              </span>
            </div>

            <h1 className="font-display text-2xl font-bold text-[#050505] mb-1">
              {resetMode ? 'Recover Admin Access' : 'Sign In to Admin Panel'}
            </h1>
            <p className="text-xs text-[#050505]/65 mb-6 leading-relaxed">
              {resetMode
                ? 'Enter your authorized department admin email to receive a password recovery link.'
                : 'Sign in with one of the 4 authorized NITROX department accounts. You will be automatically directed to your role-specific dashboard.'}
            </p>

            {(error || accessError) && (
              <div
                role="alert"
                className="mb-5 p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] flex items-start gap-2.5 text-xs text-[#DC2626]"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error || accessError}</span>
              </div>
            )}

            {infoMessage && (
              <div className="mb-5 p-3.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] flex items-start gap-2.5 text-xs text-[#047857]">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{infoMessage}</span>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#050505] mb-1.5">
                  Authorized Admin Email
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your authorized Admin email"
                  required
                  className="w-full px-3.5 py-2.5 bg-[#F2F3F5] border border-[#050505]/12 rounded-xl text-sm text-[#050505] placeholder-[#050505]/45 focus:outline-none focus:border-[#164BFF] focus:bg-[#FFFFFF]"
                />
              </div>

              {!resetMode && (
                <div>
                  <label className="block text-xs font-semibold text-[#050505] mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••••"
                      required
                      className="w-full pl-3.5 pr-10 py-2.5 bg-[#F2F3F5] border border-[#050505]/12 rounded-xl text-sm text-[#050505] placeholder-[#050505]/45 focus:outline-none focus:border-[#164BFF] focus:bg-[#FFFFFF]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide Password' : 'Show Password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#050505]/50 hover:text-[#050505] focus:outline-none"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || lockoutSeconds > 0}
                className="w-full py-3 bg-[#164BFF] hover:bg-[#0E35C4] disabled:opacity-50 text-[#FFFFFF] font-bold text-sm rounded-xl flex items-center justify-center gap-2 transition-colors shadow-sm"
              >
                {resetMode ? (
                  <KeyRound className="w-4 h-4 text-[#B7FF00]" />
                ) : (
                  <Lock className="w-4 h-4 text-[#B7FF00]" />
                )}
                {lockoutSeconds > 0
                  ? `Locked (${lockoutSeconds}s cooldown)`
                  : submitting
                  ? 'Verifying Admin Role...'
                  : resetMode
                  ? 'Send Reset Link'
                  : 'Sign In to Admin Panel'}
              </button>
            </form>
          </div>

          <div>
            <div className="mt-5 pt-5 border-t border-[#050505]/10 flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => {
                  setResetMode((prev) => !prev);
                  setError(null);
                  setInfoMessage(null);
                }}
                className="text-[#164BFF] font-semibold hover:underline"
              >
                {resetMode ? 'Back to Sign In' : 'Forgot Password?'}
              </button>

              <button
                type="button"
                onClick={() => onNavigate('/')}
                className="inline-flex items-center gap-1.5 text-[#050505]/70 hover:text-[#050505] font-medium"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Return to Website
              </button>
            </div>

            <div className="mt-4 pt-3 border-t border-[#F2F3F5] flex items-center justify-center gap-1.5 text-[11px] font-mono text-[#050505]/60">
              <ShieldCheck className="w-3.5 h-3.5 text-[#164BFF]" />
              <span>Protected by Supabase Auth &amp; Row-Level Security</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
