import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  UserCheck,
} from 'lucide-react';
import {
  type PublicTrackedRequestView,
  type RequestWorkflowStatus,
} from '../utils/guestOrderSystem';
import {
  respondToGuestQuotation,
  trackGuestRequest,
} from '../lib/guestOrderService';
import { ScrollReveal } from '../components/ScrollReveal';
import { triggerVerifiedDownload } from '../utils/downloadHelper';
import { useOnlineStatus } from '../hooks/usePWA';
import { requireOnlineForAction } from '../utils/pwaHelpers';
import { useDelayedSkeleton } from '../hooks/useDelayedSkeleton';
import { ClientPortalTrackerSkeleton } from '../components/NitroxSkeletons';
import { useSite } from '../context/SiteContext';
import { resolveWebsiteContent } from '../utils/websiteContentConfig';

interface ClientPortalPageProps {
  onNavigate: (path: string) => void;
}

const PROGRESS_RAIL_STEPS: RequestWorkflowStatus[] = [
  'New Request',
  'Under Review',
  'Contacted',
  'Quotation Preparing',
  'Quotation Sent',
  'Negotiation',
  'Approved',
  'In Progress',
  'Completed',
];

function getStatusBadgeTone(status: RequestWorkflowStatus): string {
  switch (status) {
    case 'Completed':
      return 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]';
    case 'Approved':
    case 'In Progress':
      return 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]';
    case 'Quotation Sent':
    case 'Quotation Preparing':
    case 'Negotiation':
      return 'bg-[#F0FDFA] text-[#0F766E] border-[#99F6E4]';
    case 'On Hold':
    case 'Cancelled':
    case 'Rejected':
      return 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]';
    default:
      return 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]';
  }
}

function formatMoney(amount: number, currency = 'USD'): string {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency || 'USD',
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export function ClientPortalPage({ onNavigate }: ClientPortalPageProps) {
  const { settings } = useSite();
  const portalContent = resolveWebsiteContent(settings);
  const isOnline = useOnlineStatus();
  const [referenceCodeInput, setReferenceCodeInput] = useState(() => {
    if (typeof window !== 'undefined') {
      return (new URLSearchParams(window.location.search).get('code') || '').trim().toUpperCase();
    }
    return '';
  });
  const [trackingSecretInput, setTrackingSecretInput] = useState('');
  const [showSecret, setShowSecret] = useState(false);

  const [loading, setLoading] = useState(false);
  const showTrackerSkeleton = useDelayedSkeleton(loading, 120);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [trackedRequest, setTrackedRequest] = useState<PublicTrackedRequestView | null>(null);
  const [activeCredentials, setActiveCredentials] = useState<{
    referenceCode: string;
    trackingSecret: string;
  } | null>(null);

  const [revisionNote, setRevisionNote] = useState('');
  const [decisionBusy, setDecisionBusy] = useState(false);
  const [decisionFeedback, setDecisionFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const code = new URLSearchParams(window.location.search).get('code');
    if (code && code.trim()) {
      setReferenceCodeInput(code.trim().toUpperCase());
    }
  }, []);

  const performLookup = useCallback(
    async (refCode: string, secret: string) => {
      setErrorMsg(null);
      setDecisionFeedback(null);

      const onlineCheck = requireOnlineForAction(isOnline, 'track your live request status');
      if (!onlineCheck.allowed) {
        setErrorMsg(onlineCheck.message);
        return;
      }

      const cleanCode = refCode.trim().toUpperCase();
      const cleanSecret = secret.trim();

      if (!cleanCode || !cleanSecret) {
        setErrorMsg('Please enter both your Reference Code and private Tracking Secret.');
        return;
      }

      setLoading(true);
      const res = await trackGuestRequest(cleanCode, cleanSecret);
      setLoading(false);

      if (!res.ok) {
        setErrorMsg(res.error);
        return;
      }

      setTrackedRequest(res.request);
      setActiveCredentials({ referenceCode: cleanCode, trackingSecret: cleanSecret });
    },
    [isOnline]
  );

  const handleSubmitTracking = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrackedRequest(null);
    await performLookup(referenceCodeInput, trackingSecretInput);
  };

  const handleRefreshStatus = async () => {
    if (!activeCredentials) return;
    await performLookup(activeCredentials.referenceCode, activeCredentials.trackingSecret);
  };

  const handleResetTracker = () => {
    setTrackedRequest(null);
    setActiveCredentials(null);
    setTrackingSecretInput('');
    setErrorMsg(null);
    setDecisionFeedback(null);
    setRevisionNote('');
  };

  const handleQuotationDecision = async (decision: 'Accepted' | 'Revision Requested') => {
    if (!activeCredentials || !trackedRequest?.quotation) return;
    const onlineCheck = requireOnlineForAction(isOnline, 'respond to your quotation');
    if (!onlineCheck.allowed) {
      setDecisionFeedback({ type: 'err', text: onlineCheck.message });
      return;
    }
    setDecisionBusy(true);
    setDecisionFeedback(null);

    const res = await respondToGuestQuotation({
      referenceCode: activeCredentials.referenceCode,
      trackingSecret: activeCredentials.trackingSecret,
      decision,
      notes: decision === 'Revision Requested' ? revisionNote.trim() : undefined,
    });

    setDecisionBusy(false);
    if (!res.ok) {
      setDecisionFeedback({
        type: 'err',
        text: res.error || 'Could not update your quotation decision right now.',
      });
      return;
    }

    setDecisionFeedback({
      type: 'ok',
      text:
        decision === 'Accepted'
          ? 'Quotation accepted. Our NITROX delivery team has updated your project status.'
          : 'Revision requested. Our team will review your notes and send an updated quotation.',
    });
    setRevisionNote('');
    await performLookup(activeCredentials.referenceCode, activeCredentials.trackingSecret);
  };

  const activeStageIndex = useMemo(() => {
    if (!trackedRequest) return -1;
    return PROGRESS_RAIL_STEPS.indexOf(trackedRequest.currentStatus);
  }, [trackedRequest]);

  const isOffRailTerminal =
    trackedRequest &&
    (trackedRequest.currentStatus === 'On Hold' ||
      trackedRequest.currentStatus === 'Cancelled' ||
      trackedRequest.currentStatus === 'Rejected');

  return (
    <div className="min-h-screen py-8 sm:py-12 bg-[#F4F7FF] text-[#050814]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Hero Header Banner */}
        <ScrollReveal>
          <section className="relative overflow-hidden bg-[#050814] border border-[#164BFF]/40 rounded-[28px] p-6 sm:p-10 text-white shadow-[0_24px_60px_rgba(8,15,32,0.22)]">
            <div
              className="pointer-events-none absolute -top-24 -right-16 w-80 h-80 rounded-full bg-[#164BFF]/30 blur-[100px]"
              aria-hidden="true"
            />
            <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-3 max-w-2xl">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-mono font-bold bg-white/10 border border-white/15 text-[#B7FF00]">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#B7FF00]" />
                  <span>NO ACCOUNT REQUIRED · PRIVATE REQUEST TRACKING</span>
                </div>
                <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
                  {portalContent.portal_page_title}
                </h1>
                <p className="text-xs sm:text-sm text-white/80 leading-relaxed">
                  {portalContent.portal_page_subtitle}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onNavigate('/order')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#B7FF00] hover:bg-[#C8FF33] text-[#050814] text-xs font-extrabold cursor-pointer transition-colors"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span>New Service Order</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/order?mode=book')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 text-xs font-bold cursor-pointer transition-colors"
                >
                  <UserCheck className="w-3.5 h-3.5 text-[#B7FF00]" />
                  <span>Book Specialist</span>
                </button>
              </div>
            </div>
          </section>
        </ScrollReveal>

        {/* Dual Credential Verification Form */}
        <section
          aria-label="Request tracking verification"
          className="bg-white border border-[#050814]/10 rounded-[24px] p-6 sm:p-8 shadow-sm space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#164BFF]/10 text-[#164BFF] flex items-center justify-center">
                <Lock className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-display text-base sm:text-lg font-extrabold text-[#050814]">
                  Verify Request Credentials
                </h2>
                <p className="text-xs text-slate-600">
                  {portalContent.portal_lookup_instruction}
                </p>
              </div>
            </div>
            {trackedRequest && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleRefreshStatus()}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-[#050814] cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-[#164BFF] ${loading ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
                <button
                  type="button"
                  onClick={handleResetTracker}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Track Another
                </button>
              </div>
            )}
          </div>

          <form
            onSubmit={handleSubmitTracking}
            className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end"
          >
            <div className="md:col-span-5 space-y-1.5">
              <label
                htmlFor="track-reference-code"
                className="block text-xs font-bold text-[#050814]"
              >
                Reference Code *
              </label>
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#164BFF]" />
                <input
                  id="track-reference-code"
                  type="text"
                  required
                  value={referenceCodeInput}
                  onChange={(e) => setReferenceCodeInput(e.target.value.toUpperCase())}
                  placeholder="NTR-ORD-XXXXXX / NTR-BKG-... / NTR-CUS-..."
                  className="w-full pl-10 pr-3.5 py-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-mono text-[#050814] placeholder-slate-400 focus:outline-none focus:border-[#164BFF] focus:bg-white"
                />
              </div>
            </div>

            <div className="md:col-span-5 space-y-1.5">
              <label
                htmlFor="track-secret-token"
                className="block text-xs font-bold text-[#050814]"
              >
                Private Tracking Secret *
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#164BFF]" />
                <input
                  id="track-secret-token"
                  type={showSecret ? 'text' : 'password'}
                  required
                  value={trackingSecretInput}
                  onChange={(e) => setTrackingSecretInput(e.target.value)}
                  placeholder="ntx_..."
                  className="w-full pl-10 pr-10 py-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-mono text-[#050814] placeholder-slate-400 focus:outline-none focus:border-[#164BFF] focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowSecret((prev) => !prev)}
                  aria-label={showSecret ? 'Hide tracking secret' : 'Show tracking secret'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-[#050814] cursor-pointer"
                >
                  {showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={loading}
                data-testid="track-request-submit-btn"
                className="w-full py-3 px-5 rounded-xl bg-[#164BFF] hover:bg-[#0E35C4] disabled:opacity-60 text-white text-sm font-extrabold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer shadow-sm"
              >
                <ClipboardCheck className="w-4 h-4 text-[#B7FF00]" />
                <span>{loading ? 'Checking...' : 'Track Status'}</span>
              </button>
            </div>
          </form>

          {errorMsg && (
            <div
              role="alert"
              data-testid="track-error-alert"
              className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-700 flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Lost Secret Recovery Guidance */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600">
            <span>
              <strong>Lost your Tracking Secret?</strong> Contact NITROX Admin through our Contact
              page with your Reference Code — after manual verification, an Admin can issue a fresh
              replacement Tracking Secret.
            </span>
            <button
              type="button"
              onClick={() => onNavigate('/contact')}
              className="inline-flex items-center gap-1 font-bold text-[#164BFF] hover:underline shrink-0 cursor-pointer"
            >
              <span>Contact Admin</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>

        {/* LOADING SKELETON FOR CREDENTIAL LOOKUP */}
        {loading && !trackedRequest && showTrackerSkeleton && (
          <ClientPortalTrackerSkeleton />
        )}

        {/* SANITIZED TRACKING RESULT VIEW */}
        {trackedRequest && (
          <div data-testid="tracked-request-details" className="space-y-6">
            {/* Summary Card */}
            <section className="bg-white border border-[#050814]/10 rounded-[24px] p-6 sm:p-8 shadow-sm space-y-6">
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b border-slate-100 pb-5">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-3 py-1 rounded-lg bg-[#050814] text-[#B7FF00] font-mono text-xs font-extrabold">
                      {trackedRequest.referenceCode}
                    </span>
                    <span className="px-3 py-1 rounded-lg bg-[#164BFF]/10 text-[#164BFF] text-xs font-bold">
                      {trackedRequest.requestTypeLabel}
                    </span>
                    <span
                      data-testid="tracked-current-status"
                      className={`px-3 py-1 rounded-lg border text-xs font-bold ${getStatusBadgeTone(
                        trackedRequest.currentStatus
                      )}`}
                    >
                      {trackedRequest.currentStatus}
                    </span>
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#050814]">
                    {trackedRequest.projectTitle}
                  </h2>
                  {trackedRequest.serviceName && (
                    <p className="text-xs sm:text-sm text-slate-600">
                      Service / Scope: <strong className="text-[#050814]">{trackedRequest.serviceName}</strong>
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 border border-slate-200/80 rounded-2xl p-4 shrink-0">
                  <div>
                    <p className="text-slate-500 font-mono text-[10px] uppercase">Submitted</p>
                    <p className="font-bold text-[#050814] mt-0.5">
                      {new Date(trackedRequest.submissionDate).toLocaleDateString()}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 font-mono text-[10px] uppercase">Last Updated</p>
                    <p className="font-bold text-[#050814] mt-0.5">
                      {new Date(trackedRequest.lastUpdated).toLocaleDateString()}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 font-mono text-[10px] uppercase">Assigned Specialist</p>
                    <p className="font-bold text-[#164BFF] mt-0.5">
                      {trackedRequest.specialistName || 'Auto-Assigned Lead'}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 font-mono text-[10px] uppercase">Delivery Estimate</p>
                    <p className="font-bold text-[#050814] mt-0.5">
                      {trackedRequest.deliveryEstimate || trackedRequest.preferredDeadline || 'To Be Confirmed'}
                    </p>
                  </div>
                </div>
              </div>

              {/* 12-Stage Workflow Progress Stepper */}
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#050814] uppercase tracking-wide">
                    Workflow Progress
                  </span>
                  <span className="font-mono text-slate-500">
                    Stage {trackedRequest.currentStatus}
                  </span>
                </div>

                {isOffRailTerminal && (
                  <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
                    Current workflow state: <strong>{trackedRequest.currentStatus}</strong>. Contact
                    NITROX Admin if you need to reopen or adjust this request.
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-9 gap-2">
                  {PROGRESS_RAIL_STEPS.map((stage, idx) => {
                    const reached = activeStageIndex >= idx;
                    const current = trackedRequest.currentStatus === stage;
                    return (
                      <div
                        key={stage}
                        className={`p-2.5 rounded-xl border text-center transition-colors ${
                          current
                            ? 'bg-[#164BFF] border-[#164BFF] text-white shadow-sm'
                            : reached
                            ? 'bg-[#050814] border-[#050814] text-[#B7FF00]'
                            : 'bg-slate-50 border-slate-200 text-slate-500'
                        }`}
                      >
                        <p className="text-[10px] font-mono opacity-75">
                          {String(idx + 1).padStart(2, '0')}
                        </p>
                        <p className="text-[11px] font-bold leading-tight mt-0.5">{stage}</p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {trackedRequest.requiredFeatures.length > 0 && (
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <p className="text-xs font-bold text-[#050814]">Selected Scope / Features</p>
                  <div className="flex flex-wrap gap-2">
                    {trackedRequest.requiredFeatures.map((feat) => (
                      <span
                        key={feat}
                        className="px-3 py-1 rounded-lg bg-slate-100 text-xs font-semibold text-slate-800"
                      >
                        {feat}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Published Quotation Card */}
            {trackedRequest.quotation && (
              <section
                data-testid="tracked-published-quotation"
                className="bg-white border border-[#164BFF]/30 rounded-[24px] p-6 sm:p-8 shadow-sm space-y-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <span className="text-xs font-mono font-bold text-[#164BFF]">
                      FORMAL QUOTATION v{trackedRequest.quotation.version}
                    </span>
                    <h3 className="font-display text-lg sm:text-xl font-extrabold text-[#050814]">
                      Published Investment Breakdown
                    </h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-3 py-1 rounded-lg border text-xs font-bold ${
                        trackedRequest.quotation.clientDecision === 'Accepted'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : trackedRequest.quotation.clientDecision === 'Revision Requested'
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-blue-50 text-[#164BFF] border-blue-200'
                      }`}
                    >
                      Client Decision: {trackedRequest.quotation.clientDecision}
                    </span>
                  </div>
                </div>

                {decisionFeedback && (
                  <div
                    role="status"
                    className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                      decisionFeedback.type === 'ok'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-red-50 border-red-200 text-red-700'
                    }`}
                  >
                    {decisionFeedback.type === 'ok' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{decisionFeedback.text}</span>
                  </div>
                )}

                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs">
                        <th className="py-3 px-4 font-bold">Item / Milestone</th>
                        <th className="py-3 px-4 font-bold text-right">Qty</th>
                        <th className="py-3 px-4 font-bold text-right">Unit Price</th>
                        <th className="py-3 px-4 font-bold text-right">Line Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {trackedRequest.quotation.items.map((item) => (
                        <tr key={item.id}>
                          <td className="py-3 px-4">
                            <p className="font-bold text-[#050814]">{item.title}</p>
                            {item.description && (
                              <p className="text-xs text-slate-500 mt-0.5">{item.description}</p>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-mono">{item.quantity}</td>
                          <td className="py-3 px-4 text-right font-mono">
                            {formatMoney(item.unitPrice, trackedRequest.quotation?.currency)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold text-[#050814]">
                            {formatMoney(item.lineTotal, trackedRequest.quotation?.currency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                  <div className="md:col-span-7 space-y-2 text-xs text-slate-600">
                    {trackedRequest.quotation.deliveryEstimate && (
                      <p>
                        <strong className="text-[#050814]">Estimated Delivery:</strong>{' '}
                        {trackedRequest.quotation.deliveryEstimate}
                      </p>
                    )}
                    {trackedRequest.quotation.validUntil && (
                      <p>
                        <strong className="text-[#050814]">Valid Until:</strong>{' '}
                        {trackedRequest.quotation.validUntil}
                      </p>
                    )}
                    {trackedRequest.quotation.notes && (
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                        <p className="font-bold text-[#050814] mb-1">Quotation Notes</p>
                        <p className="whitespace-pre-wrap leading-relaxed">
                          {trackedRequest.quotation.notes}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="md:col-span-5 p-4 rounded-2xl bg-[#050814] text-white space-y-2 text-xs">
                    <div className="flex justify-between text-white/75">
                      <span>Subtotal</span>
                      <span className="font-mono">
                        {formatMoney(
                          trackedRequest.quotation.subtotal,
                          trackedRequest.quotation.currency
                        )}
                      </span>
                    </div>
                    {trackedRequest.quotation.discountAmount > 0 && (
                      <div className="flex justify-between text-[#B7FF00]">
                        <span>
                          Discount (
                          {trackedRequest.quotation.discountType === 'percentage'
                            ? `${trackedRequest.quotation.discountValue}%`
                            : 'Fixed'}
                          )
                        </span>
                        <span className="font-mono">
                          -
                          {formatMoney(
                            trackedRequest.quotation.discountAmount,
                            trackedRequest.quotation.currency
                          )}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between items-center pt-2 border-t border-white/15 text-sm font-extrabold">
                      <span>Total Quotation</span>
                      <span className="font-mono text-lg text-[#B7FF00]">
                        {formatMoney(
                          trackedRequest.quotation.totalAmount,
                          trackedRequest.quotation.currency
                        )}
                      </span>
                    </div>
                  </div>
                </div>

                {trackedRequest.quotation.clientDecision !== 'Accepted' && (
                  <div className="pt-4 border-t border-slate-100 space-y-3">
                    <label
                      htmlFor="quotation-revision-notes"
                      className="block text-xs font-bold text-[#050814]"
                    >
                      Revision / Scope Note (Optional when requesting revision)
                    </label>
                    <textarea
                      id="quotation-revision-notes"
                      rows={2}
                      value={revisionNote}
                      onChange={(e) => setRevisionNote(e.target.value)}
                      placeholder="Need milestone adjustments or feature changes? Add notes here..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-[#050814] focus:outline-none focus:border-[#164BFF]"
                    />
                    <div className="flex flex-wrap items-center justify-end gap-3">
                      <button
                        type="button"
                        disabled={decisionBusy}
                        onClick={() => void handleQuotationDecision('Revision Requested')}
                        className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-[#050814] cursor-pointer"
                      >
                        Request Revision
                      </button>
                      <button
                        type="button"
                        disabled={decisionBusy}
                        onClick={() => void handleQuotationDecision('Accepted')}
                        className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#B7FF00] hover:bg-[#C8FF33] text-[#050814] text-xs font-extrabold cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{decisionBusy ? 'Saving...' : 'Accept Quotation'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* Published Updates + Published Deliverables + Status Timeline */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Public Progress Updates */}
              <section className="lg:col-span-7 bg-white border border-[#050814]/10 rounded-[24px] p-6 shadow-sm space-y-4">
                <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                  <MessageSquare className="w-4 h-4 text-[#164BFF]" />
                  <h3 className="font-display text-base font-extrabold text-[#050814]">
                    Progress Updates ({trackedRequest.publicUpdates.length})
                  </h3>
                </div>

                {trackedRequest.publicUpdates.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">
                    No milestone notes published yet. As our team reviews and updates your request,
                    milestones will appear here automatically.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {trackedRequest.publicUpdates.map((upd) => (
                      <div
                        key={upd.id}
                        className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-[#050814]">{upd.title}</span>
                          <span className="font-mono text-[11px] text-slate-500">
                            {new Date(upd.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                          {upd.message}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Deliverables & History */}
              <div className="lg:col-span-5 space-y-6">
                <section className="bg-white border border-[#050814]/10 rounded-[24px] p-6 shadow-sm space-y-4">
                  <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                    <Download className="w-4 h-4 text-[#164BFF]" />
                    <h3 className="font-display text-base font-extrabold text-[#050814]">
                      Published Deliverables ({trackedRequest.deliverables.length})
                    </h3>
                  </div>

                  {downloadNotice && (
                    <p className="text-xs text-[#164BFF] font-medium">{downloadNotice}</p>
                  )}

                  {trackedRequest.deliverables.length === 0 ? (
                    <p className="text-xs text-slate-500 py-2">
                      Deliverable packages become downloadable here once approved and released by your
                      NITROX specialist.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {trackedRequest.deliverables.map((d) => (
                        <div
                          key={d.id}
                          className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-[#050814] truncate">{d.fileName}</p>
                            <p className="font-mono text-[11px] text-slate-500">
                              {(d.fileSizeBytes / 1024).toFixed(0)} KB ·{' '}
                              {new Date(d.uploadedAt).toLocaleDateString()}
                            </p>
                          </div>
                          {d.signedUrl ? (
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await triggerVerifiedDownload({
                                  title: d.fileName,
                                  fileKind: d.mimeType,
                                  rawUrl: d.signedUrl || '',
                                });
                                setDownloadNotice(res.message);
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#164BFF] hover:bg-[#0E35C4] text-white font-bold shrink-0 cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5 text-[#B7FF00]" />
                              <span>Download</span>
                            </button>
                          ) : (
                            <span className="text-[11px] font-mono text-slate-400">
                              Link Pending
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="bg-white border border-[#050814]/10 rounded-[24px] p-6 shadow-sm space-y-4">
                  <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                    <Clock className="w-4 h-4 text-[#164BFF]" />
                    <h3 className="font-display text-base font-extrabold text-[#050814]">
                      Status Timeline
                    </h3>
                  </div>
                  {trackedRequest.statusHistory.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Request received on {new Date(trackedRequest.submissionDate).toLocaleString()}.
                    </p>
                  ) : (
                    <ol className="space-y-2.5 text-xs">
                      {trackedRequest.statusHistory.map((h, i) => (
                        <li
                          key={`${h.status}-${h.changedAt}-${i}`}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-50"
                        >
                          <span className="font-bold text-[#050814]">{h.status}</span>
                          <span className="font-mono text-[11px] text-slate-500">
                            {new Date(h.changedAt).toLocaleString()}
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                </section>
              </div>
            </div>
          </div>
        )}

        {/* Bottom 3-Workflow Quick Action Strip */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => onNavigate('/order')}
            className="text-left p-5 rounded-2xl bg-white border border-slate-200 hover:border-[#164BFF] transition-colors space-y-2 cursor-pointer shadow-xs"
          >
            <div className="flex items-center justify-between">
              <ShoppingBag className="w-5 h-5 text-[#164BFF]" />
              <span className="text-[11px] font-mono font-bold text-[#164BFF]">NTR-ORD</span>
            </div>
            <h3 className="font-display text-base font-extrabold text-[#050814]">
              Order a Service
            </h3>
            <p className="text-xs text-slate-600">
              Submit a software, design, SEO, 3D, or cybersecurity order directly as a guest.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('/order?mode=book')}
            className="text-left p-5 rounded-2xl bg-white border border-slate-200 hover:border-[#164BFF] transition-colors space-y-2 cursor-pointer shadow-xs"
          >
            <div className="flex items-center justify-between">
              <Calendar className="w-5 h-5 text-[#164BFF]" />
              <span className="text-[11px] font-mono font-bold text-[#164BFF]">NTR-BKG</span>
            </div>
            <h3 className="font-display text-base font-extrabold text-[#050814]">
              Book a Specialist
            </h3>
            <p className="text-xs text-slate-600">
              Schedule a 1-on-1 discovery consultation with a NITROX department lead or auto-assign.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('/order?mode=custom')}
            className="text-left p-5 rounded-2xl bg-white border border-slate-200 hover:border-[#164BFF] transition-colors space-y-2 cursor-pointer shadow-xs"
          >
            <div className="flex items-center justify-between">
              <SlidersHorizontal className="w-5 h-5 text-[#050814]" />
              <span className="text-[11px] font-mono font-bold text-[#050814]">NTR-CUS</span>
            </div>
            <h3 className="font-display text-base font-extrabold text-[#050814]">
              Custom Project Request
            </h3>
            <p className="text-xs text-slate-600">
              Request a tailored platform build with custom stack, timeline, and brief uploads.
            </p>
          </button>
        </section>
      </div>
    </div>
  );
}
