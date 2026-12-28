import React, { useCallback, useEffect, useState } from 'react';
import {
  ShieldCheck,
  KeyRound,
  QrCode,
  Copy,
  CheckCircle2,
  AlertCircle,
  Trash2,
  LogOut,
  Lock,
  RefreshCw,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient';
import { NitroxLogo } from '../components/NitroxLogo';
import { sanitizeImageSrc } from '../utils/svgSanitizer';
import { consumeBrowserActionRateLimit } from '../utils/securityHardening';
import { isTableAvailableInLiveDb, markTableMissingInLiveDb } from '../utils/schemaAdapter';

interface TotpFactorSummary {
  id: string;
  friendly_name?: string;
  status: string;
  created_at?: string;
}

async function logMfaAuditEvent(
  eventType: 'mfa_enrolled' | 'mfa_verified' | 'mfa_failed' | 'mfa_unenrolled',
  email: string | undefined,
  userId: string | undefined,
  details: Record<string, unknown> = {}
) {
  if (!isSupabaseConfigured || !supabase || !isTableAvailableInLiveDb('admin_auth_events')) {
    return;
  }
  try {
    const { error } = await supabase.from('admin_auth_events').insert({
      event_type: eventType,
      attempted_email: email?.trim().toLowerCase().slice(0, 120) || null,
      user_id: userId || null,
      details,
    });
    if (error && (error.code === '42P01' || error.code === 'PGRST205')) {
      markTableMissingInLiveDb('admin_auth_events');
    }
  } catch {
    // Non-fatal if Migration 026/027 has not been applied yet
  }
}

/**
 * Interactive AAL2 TOTP Verification Gate rendered when an Admin account has
 * an enrolled verified MFA factor and the current session is still at AAL1.
 */
export function AdminMfaChallengeScreen({
  email,
  userId,
  onVerified,
  onSignOut,
}: {
  email?: string;
  userId: string;
  onVerified: () => void;
  onSignOut: () => void;
}) {
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [factorId, setFactorId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadFactor() {
      if (!supabase) return;
      const { data, error: listErr } = await supabase.auth.mfa.listFactors();
      if (!active) return;
      if (listErr) {
        setError(listErr.message);
        return;
      }
      const verifiedTotp = (data?.totp || []).find((f) => f.status === 'verified');
      if (verifiedTotp) {
        setFactorId(verifiedTotp.id);
      } else {
        // No verified factor remaining — allow session through cleanly
        onVerified();
      }
    }
    void loadFactor();
    return () => {
      active = false;
    };
  }, [onVerified]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanCode = code.replace(/\D/g, '').slice(0, 6);
    if (cleanCode.length !== 6) {
      setError('Enter the 6-digit code from your authenticator app.');
      return;
    }
    const rate = consumeBrowserActionRateLimit('admin_mfa_challenge', 6, 5 * 60 * 1000);
    if (!rate.allowed) {
      setError(`Too many MFA attempts. Wait ${rate.retryAfterSeconds}s before trying again.`);
      return;
    }
    if (!supabase || !factorId) {
      setError('MFA factor could not be resolved. Please sign in again.');
      return;
    }

    setSubmitting(true);
    try {
      const { data: challengeData, error: challengeErr } = await supabase.auth.mfa.challenge({
        factorId,
      });
      if (challengeErr || !challengeData?.id) {
        setSubmitting(false);
        setError(challengeErr?.message || 'Could not initiate MFA challenge.');
        void logMfaAuditEvent('mfa_failed', email, userId, { stage: 'challenge' });
        return;
      }

      const { error: verifyErr } = await supabase.auth.mfa.verify({
        factorId,
        challengeId: challengeData.id,
        code: cleanCode,
      });
      setSubmitting(false);

      if (verifyErr) {
        setError('Invalid or expired 6-digit code. Please check your authenticator app and try again.');
        void logMfaAuditEvent('mfa_failed', email, userId, { stage: 'verify' });
        return;
      }

      void logMfaAuditEvent('mfa_verified', email, userId, { factor_id: factorId });
      onVerified();
    } catch (err) {
      setSubmitting(false);
      setError(err instanceof Error ? err.message : 'MFA verification failed.');
    }
  };

  return (
    <div
      data-testid="admin-mfa-challenge-screen"
      className="min-h-screen bg-[#F2F3F5] text-[#050505] flex flex-col justify-center items-center px-4 py-10"
    >
      <div className="w-full max-w-md bg-white border border-[#050505]/10 rounded-3xl p-6 sm:p-8 shadow-sm space-y-5">
        <div className="flex items-center justify-between pb-4 border-b border-[#050505]/10">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#050505]">
              <NitroxLogo compact size="sm" />
            </div>
            <div>
              <p className="font-display text-sm font-extrabold text-[#050505]">
                Two-Factor Verification
              </p>
              <p className="text-[11px] text-[#050505]/60 font-mono">AAL2 Security Gate</p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-[#164BFF] text-white text-[10px] font-mono font-bold uppercase">
            MFA Required
          </span>
        </div>

        <p className="text-xs text-[#050505]/70 leading-relaxed">
          Enter the 6-digit verification code generated by your authenticator app for{' '}
          <strong className="text-[#050505]">{email || 'your Admin account'}</strong>.
        </p>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleVerify} className="space-y-4">
          <div>
            <label
              htmlFor="admin-mfa-code"
              className="block text-xs font-semibold text-[#050505] mb-1.5"
            >
              6-Digit Authenticator Code
            </label>
            <input
              id="admin-mfa-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              required
              className="w-full px-4 py-3 text-center tracking-[0.45em] font-mono text-lg font-bold bg-[#F2F3F5] border border-[#050505]/15 rounded-xl text-[#050505] focus:outline-none focus:border-[#164BFF] focus:bg-white"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !factorId}
            className="w-full py-3 bg-[#164BFF] hover:bg-[#0E35C4] disabled:opacity-50 text-white font-bold text-sm rounded-xl inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Lock className="w-4 h-4 text-[#B7FF00]" />
            <span>{submitting ? 'Verifying Code...' : 'Verify & Unlock Admin Panel'}</span>
          </button>
        </form>

        <div className="pt-3 border-t border-[#050505]/10 flex items-center justify-between text-xs">
          <span className="text-[11px] font-mono text-[#050505]/55">
            Supabase Auth TOTP (AAL2)
          </span>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 text-red-600 hover:text-red-700 font-semibold cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Admin Multi-Factor Authentication (TOTP) enrollment & management panel
 * embedded inside the existing Main Admin Panel Security Audit & Account views.
 */
export function AdminMfaSettingsPanel({
  userEmail,
  userId,
}: {
  userEmail?: string;
  userId?: string;
}) {
  const [factors, setFactors] = useState<TotpFactorSummary[]>([]);
  const [aal, setAal] = useState<{ currentLevel: string | null; nextLevel: string | null }>({
    currentLevel: null,
    nextLevel: null,
  });
  const [loading, setLoading] = useState(true);
  const [enrolling, setEnrolling] = useState(false);
  const [pendingEnroll, setPendingEnroll] = useState<{
    factorId: string;
    qrCode: string;
    secret: string;
  } | null>(null);
  const [verifyCode, setVerifyCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const loadMfaState = useCallback(async () => {
    setLoading(true);
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }
    try {
      const [factorsRes, aalRes] = await Promise.all([
        supabase.auth.mfa.listFactors(),
        supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      ]);
      if (!factorsRes.error && factorsRes.data) {
        setFactors(
          (factorsRes.data.totp || []).map((f) => ({
            id: f.id,
            friendly_name: f.friendly_name,
            status: f.status,
            created_at: f.created_at,
          }))
        );
      }
      if (!aalRes.error && aalRes.data) {
        setAal({
          currentLevel: aalRes.data.currentLevel,
          nextLevel: aalRes.data.nextLevel,
        });
      }
    } catch {
      // ignore gracefully if MFA API unavailable
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMfaState();
  }, [loadMfaState]);

  const handleStartEnroll = async () => {
    setFeedback(null);
    if (!isSupabaseConfigured || !supabase) {
      setFeedback({ type: 'err', msg: 'Supabase Auth is not configured.' });
      return;
    }
    setEnrolling(true);
    try {
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: `NITROX Admin (${new Date().toISOString().slice(0, 10)})`,
      });
      setEnrolling(false);
      if (error || !data) {
        setFeedback({
          type: 'err',
          msg: error?.message || 'Unable to start MFA enrollment. Ensure TOTP MFA is enabled in Supabase Auth settings.',
        });
        return;
      }
      const safeQr = sanitizeImageSrc(data.totp?.qr_code) || '';
      setPendingEnroll({
        factorId: data.id,
        qrCode: safeQr,
        secret: data.totp?.secret || '',
      });
      setVerifyCode('');
    } catch (err) {
      setEnrolling(false);
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'MFA enrollment error.',
      });
    }
  };

  const handleConfirmEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!supabase || !pendingEnroll) return;
    const cleanCode = verifyCode.replace(/\D/g, '').slice(0, 6);
    if (cleanCode.length !== 6) {
      setFeedback({ type: 'err', msg: 'Enter the 6-digit code from your authenticator app.' });
      return;
    }
    setVerifying(true);
    try {
      const { data: challenge, error: chErr } = await supabase.auth.mfa.challenge({
        factorId: pendingEnroll.factorId,
      });
      if (chErr || !challenge?.id) {
        setVerifying(false);
        setFeedback({ type: 'err', msg: chErr?.message || 'Failed to create MFA challenge.' });
        return;
      }
      const { error: verErr } = await supabase.auth.mfa.verify({
        factorId: pendingEnroll.factorId,
        challengeId: challenge.id,
        code: cleanCode,
      });
      setVerifying(false);
      if (verErr) {
        setFeedback({ type: 'err', msg: 'Invalid 6-digit verification code. Please try again.' });
        void logMfaAuditEvent('mfa_failed', userEmail, userId, { stage: 'enroll_verify' });
        return;
      }
      void logMfaAuditEvent('mfa_enrolled', userEmail, userId, {
        factor_id: pendingEnroll.factorId,
      });
      setPendingEnroll(null);
      setVerifyCode('');
      setFeedback({
        type: 'ok',
        msg: 'Two-Factor Authentication (TOTP) is now active on your Admin account (Session upgraded to AAL2).',
      });
      await loadMfaState();
    } catch (err) {
      setVerifying(false);
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Unable to confirm MFA enrollment.',
      });
    }
  };

  const handleUnenroll = async (factorId: string) => {
    if (!supabase) return;
    setFeedback(null);
    const { error } = await supabase.auth.mfa.unenroll({ factorId });
    if (error) {
      setFeedback({ type: 'err', msg: error.message });
      return;
    }
    void logMfaAuditEvent('mfa_unenrolled', userEmail, userId, { factor_id: factorId });
    setFeedback({ type: 'ok', msg: 'Authenticator factor removed from your Admin account.' });
    await loadMfaState();
  };

  const verifiedFactors = factors.filter((f) => f.status === 'verified');
  const isAal2 = aal.currentLevel === 'aal2';

  return (
    <div
      data-testid="admin-mfa-settings-panel"
      className="bg-white border border-gray-200 rounded-xl p-5 space-y-4 text-[#111111]"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[#111111] flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#164BFF]" />
            <span>Admin Multi-Factor Authentication (TOTP / 2FA)</span>
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">
            Protect Admin sign-ins with time-based 6-digit codes via Google Authenticator, Authy, or 1Password.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center">
          <span
            className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold ${
              isAal2
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-amber-50 text-amber-800 border border-amber-200'
            }`}
          >
            {isAal2 ? 'AAL2 VERIFIED' : 'AAL1 · ENABLE 2FA'}
          </span>
          <button
            type="button"
            onClick={() => void loadMfaState()}
            aria-label="Refresh MFA status"
            className="p-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 text-gray-600 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{feedback.msg}</span>
        </div>
      )}

      {verifiedFactors.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-mono uppercase tracking-wider text-gray-500 font-bold">
            Active Authenticator Factors ({verifiedFactors.length})
          </p>
          {verifiedFactors.map((f) => (
            <div
              key={f.id}
              className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#FAFAFA] border border-gray-200 text-xs"
            >
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <div>
                  <p className="font-bold text-[#111111]">
                    {f.friendly_name || 'Authenticator App (TOTP)'}
                  </p>
                  <p className="text-[11px] text-gray-500 font-mono">
                    Status: verified {f.created_at ? `· Added ${new Date(f.created_at).toLocaleDateString()}` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleUnenroll(f.id)}
                className="px-2.5 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove</span>
              </button>
            </div>
          ))}
        </div>
      )}

      {!pendingEnroll ? (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-gray-600">
            {verifiedFactors.length > 0
              ? 'Your Admin account requires a 6-digit TOTP code on every new sign-in.'
              : 'No authenticator app enrolled yet. Enrolling upgrades your Admin session to AAL2.'}
          </p>
          <button
            type="button"
            disabled={enrolling}
            onClick={() => void handleStartEnroll()}
            className="px-4 py-2 rounded-xl bg-[#164BFF] hover:bg-[#0E35C4] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <QrCode className="w-3.5 h-3.5 text-[#B7FF00]" />
            <span>
              {enrolling
                ? 'Generating QR Code...'
                : verifiedFactors.length > 0
                ? 'Add Backup Authenticator'
                : 'Set Up Authenticator App (TOTP)'}
            </span>
          </button>
        </div>
      ) : (
        <form
          onSubmit={handleConfirmEnroll}
          className="p-4 rounded-xl bg-[#FAFAFA] border border-[#164BFF]/30 space-y-4"
        >
          <div className="flex flex-col sm:flex-row items-center gap-4">
            {pendingEnroll.qrCode && (
              <div className="bg-white p-2 rounded-xl border border-gray-200 shrink-0">
                <img
                  src={pendingEnroll.qrCode}
                  alt="Scan TOTP MFA QR Code"
                  className="w-36 h-36 object-contain"
                />
              </div>
            )}
            <div className="space-y-2.5 text-xs flex-1">
              <p className="font-bold text-[#111111]">
                Step 1: Scan the QR code with your Authenticator App
              </p>
              <p className="text-gray-600">
                Or manually enter this secret key into Google Authenticator, Authy, or 1Password:
              </p>
              <div className="flex items-center gap-2">
                <code className="px-2.5 py-1.5 rounded-lg bg-white border border-gray-200 font-mono text-[11px] break-all select-all">
                  {pendingEnroll.secret}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(pendingEnroll.secret).catch(() => {});
                    setCopiedSecret(true);
                    window.setTimeout(() => setCopiedSecret(false), 1800);
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-100 text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  <span>{copiedSecret ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3 pt-2 border-t border-gray-200">
            <div className="flex-1">
              <label className="block text-xs font-semibold text-[#111111] mb-1">
                Step 2: Enter the 6-digit code to confirm
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={verifyCode}
                onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                required
                className="w-full px-3.5 py-2 rounded-xl bg-white border border-gray-300 font-mono text-sm tracking-[0.3em] font-bold focus:outline-none focus:border-[#164BFF]"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPendingEnroll(null)}
                className="px-3.5 py-2 rounded-xl border border-gray-300 bg-white hover:bg-gray-100 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={verifying}
                className="px-4 py-2 rounded-xl bg-[#050814] hover:bg-[#164BFF] disabled:opacity-50 text-[#B7FF00] hover:text-white text-xs font-bold cursor-pointer"
              >
                {verifying ? 'Confirming...' : 'Activate 2FA'}
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
