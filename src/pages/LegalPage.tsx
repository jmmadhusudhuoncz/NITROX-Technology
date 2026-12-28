import { ArrowLeft, ShieldCheck, FileText, RefreshCcw } from 'lucide-react';
import { useSite } from '../context/SiteContext';
import {
  BASELINE_PRIVACY_POLICY,
  BASELINE_TERMS_CONDITIONS,
} from '../data/baselineShowcase';

const BASELINE_REFUND_POLICY = `1. Milestone-Based Engagement & Quotation Transparency
NITROX Technology operates on transparent, itemized quotations and milestone-based project execution. Before any work begins, clients receive a written scope, architecture plan, timeline, and milestone schedule inside the Request Tracker (/track).

2. Pre-Execution Cancellation & Full Refund Window
If a client cancels a service order or specialist booking prior to the start of active engineering, design, or 3D production work, 100% of any advance deposit is refundable within 5–7 business days.

3. Active Milestone Revision & Satisfaction Guarantee
Each project milestone includes structured review and revision cycles with your assigned NITROX department lead (Programming & SEO, Creative & 3D/Game/UI-UX, Marketing & Graphic Design, or Project Management & Cybersecurity). If a deliverable does not match the agreed technical specifications in the approved quotation, our engineering team will rectify the milestone at zero additional cost.

4. Pro-Rata Refund on Unstarted Milestones
If a multi-milestone engagement is terminated mid-project by mutual agreement, completed and approved milestones remain billable (and all completed source files/assets are handed over), while 100% of prepaid funds allocated to unstarted future milestones are refunded.

5. Digital Deliverables, APK & Source Code Handoff
Once final production source code, ZIP archives, APK builds, or editable design packages have been unlocked and downloaded from your Request Tracker after final sign-off, completed milestone fees are non-refundable.

6. How to Request a Billing Review or Refund
To request a milestone adjustment or refund review, open your request in the Request Tracker (/track) or submit a request through our official Contact Desk (/contact) referencing your Reference Code.`;

interface LegalPageProps {
  mode: 'privacy' | 'terms' | 'refund';
  onNavigate: (path: string) => void;
}

export function LegalPage({ mode, onNavigate }: LegalPageProps) {
  const { settings } = useSite();

  const isPrivacy = mode === 'privacy';
  const isRefund = mode === 'refund';

  const title = isPrivacy
    ? 'Privacy Policy'
    : isRefund
    ? 'Refund & Milestone Policy'
    : 'Terms & Conditions';

  const rawContent = isPrivacy
    ? settings.privacy_policy_content || BASELINE_PRIVACY_POLICY
    : isRefund
    ? BASELINE_REFUND_POLICY
    : settings.terms_conditions_content || BASELINE_TERMS_CONDITIONS;

  const paragraphs = rawContent
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#050814] py-10 sm:py-16">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex items-center gap-2 text-xs font-mono font-bold text-[#164BFF] hover:text-[#050814] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Home</span>
        </button>

        <div className="editorial-card rounded-3xl p-6 sm:p-10 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#050814]/10 pb-5">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#164BFF] text-[#B7FF00] flex items-center justify-center shadow-sm">
                {isPrivacy ? (
                  <ShieldCheck className="w-5 h-5" />
                ) : isRefund ? (
                  <RefreshCcw className="w-5 h-5" />
                ) : (
                  <FileText className="w-5 h-5" />
                )}
              </div>
              <div>
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#164BFF]">
                  {settings.brand_name || 'NITROX Technology'} • OFFICIAL LEGAL DOCUMENT
                </span>
                <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#050814]">
                  {title}
                </h1>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'privacy', label: 'Privacy Policy', href: '/privacy-policy' },
                { id: 'terms', label: 'Terms & Conditions', href: '/terms' },
                { id: 'refund', label: 'Refund Policy', href: '/refund-policy' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onNavigate(tab.href)}
                  className={`px-3.5 py-2 rounded-full text-xs font-mono font-bold transition-colors ${
                    mode === tab.id
                      ? 'bg-[#164BFF] text-white'
                      : 'bg-[#F4F7FF] text-[#050814]/80 hover:text-[#164BFF]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4 text-sm sm:text-base text-[#050814]/80 leading-relaxed">
            {paragraphs.map((block, idx) => {
              const isHeading =
                /^\d+\./.test(block) ||
                block.startsWith('#') ||
                (block.length < 70 && !block.endsWith('.'));
              return isHeading ? (
                <h2
                  key={idx}
                  className="font-display text-lg font-extrabold text-[#050814] pt-2"
                >
                  {block.replace(/^#+\s*/, '')}
                </h2>
              ) : (
                <p key={idx} className="whitespace-pre-line">
                  {block}
                </p>
              );
            })}
          </div>

          <div className="pt-4 border-t border-[#050814]/10 flex flex-wrap items-center justify-between gap-3 text-xs text-[#050814]/65">
            <span>
              Official Agency Desk:{' '}
              <strong className="text-[#050814]">NITROX Technology</strong>
            </span>
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('/contact')}
                className="font-mono font-bold text-[#164BFF] hover:underline"
              >
                Contact Support →
              </button>
              <button
                type="button"
                onClick={() =>
                  onNavigate(
                    isPrivacy
                      ? '/terms'
                      : isRefund
                      ? '/privacy-policy'
                      : '/refund-policy'
                  )
                }
                className="font-mono font-bold text-[#164BFF] hover:underline"
              >
                Read{' '}
                {isPrivacy
                  ? 'Terms & Conditions'
                  : isRefund
                  ? 'Privacy Policy'
                  : 'Refund Policy'}{' '}
                →
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
