import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Quote,
  ShieldCheck,
  Sparkles,
  Star,
  ArrowRight,
  ShoppingBag,
  Send,
  AlertCircle,
  KeyRound,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { ScrollReveal } from '../components/ScrollReveal';
import { submitClientReview } from '../lib/cmsService';
import { verifyGuestReviewEligibility } from '../lib/guestOrderService';
import { useSectionLoadState } from '../hooks/useDelayedSkeleton';
import {
  ReviewsSectionSkeleton,
  SectionEmptyCard,
  SectionErrorRetryCard,
  SectionPendingPlaceholder,
} from '../components/NitroxSkeletons';

interface ReviewsPageProps {
  onNavigate: (path: string) => void;
}

export function ReviewsPage({ onNavigate }: ReviewsPageProps) {
  const { testimonials, projects, initialLoading, dataError, refreshBundle } = useSite();

  const [reviewOrderCode, setReviewOrderCode] = useState('');
  const [reviewSecret, setReviewSecret] = useState('');
  const [verificationState, setVerificationState] = useState<'unverified' | 'verified' | 'error'>('unverified');
  const [verificationNote, setVerificationNote] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const [reviewName, setReviewName] = useState('');
  const [reviewRole, setReviewRole] = useState('');
  const [reviewCompany, setReviewCompany] = useState('');
  const [reviewProjectSlug, setReviewProjectSlug] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewQuote, setReviewQuote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const publishedTestimonials = useMemo(
    () =>
      testimonials
        .filter((t) => t.is_published)
        .sort((a, b) => a.display_order - b.display_order),
    [testimonials]
  );

  const publishedProjects = useMemo(
    () => projects.filter((p) => p.is_published),
    [projects]
  );

  const projectReviews = useMemo(
    () =>
      projects.filter(
        (p) => p.is_published && Boolean(p.client_review_quote?.trim())
      ),
    [projects]
  );

  const reviewsLoadState = useSectionLoadState({
    isLoading: initialLoading,
    hasData:
      !initialLoading &&
      (publishedTestimonials.length > 0 || projectReviews.length > 0),
    error: dataError,
  });

  const handleVerifyCompletedRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerificationNote(null);
    if (!reviewOrderCode.trim() || !reviewSecret.trim()) {
      setVerificationState('error');
      setVerificationNote('Enter both your Reference Code and Tracking Secret to verify a completed project.');
      return;
    }
    setVerifying(true);
    const res = await verifyGuestReviewEligibility(reviewOrderCode, reviewSecret);
    setVerifying(false);
    if (res.eligible) {
      setVerificationState('verified');
      setVerificationNote(`Verified Completed Project: ${res.reference_code}`);
    } else {
      setVerificationState('error');
      setVerificationNote(res.reason || 'Reference code and tracking secret could not be verified as Completed.');
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);

    const cleanOrderCode = reviewOrderCode.trim().toUpperCase();
    if (!reviewName.trim()) {
      setErrorMsg('Please enter your name.');
      return;
    }
    if (!reviewQuote.trim() || reviewQuote.trim().length < 12) {
      setErrorMsg('Please enter a review of at least 12 characters.');
      return;
    }

    setSubmitting(true);
    const companyWithProject = [
      reviewCompany.trim(),
      reviewProjectSlug ? `Project: ${reviewProjectSlug}` : '',
    ]
      .filter(Boolean)
      .join(' · ');

    const res = await submitClientReview({
      author_name: reviewName.trim(),
      author_role: reviewRole.trim() || 'Verified Agency Client',
      company_name: companyWithProject || undefined,
      rating: reviewRating,
      quote: reviewQuote.trim(),
      order_code: cleanOrderCode,
    });
    setSubmitting(false);

    if (!res.success) {
      setErrorMsg(res.error || 'Could not submit review right now. Please try again.');
      return;
    }

    setSubmitted(true);
    setReviewName('');
    setReviewRole('');
    setReviewCompany('');
    setReviewProjectSlug('');
    setReviewRating(5);
    setReviewQuote('');
  };

  return (
    <div className="min-h-screen bg-[#050814] text-white py-10 sm:py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        {/* Royal Blue & Deep Navy Glass Hero */}
        <ScrollReveal>
          <section className="relative overflow-hidden rounded-[32px] nitrox-glass-hero p-7 sm:p-11 space-y-5">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 -right-20 w-80 h-80 rounded-full bg-[#B7FF00]/20 blur-[110px]"
            />
            <div className="relative z-10 space-y-5">
              <div className="inline-flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-[0.2em] text-[#B7FF00]">
                <Sparkles className="w-3.5 h-3.5 text-[#B7FF00]" />
                <span>CLIENT REVIEWS &amp; VERIFIED QUALITY ASSURANCE</span>
              </div>
              <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-white max-w-4xl leading-[1.06]">
                Built on{' '}
                <span className="inline-block bg-[#B7FF00] text-[#050814] px-3 py-0.5 rounded-xl">
                  Transparency
                </span>{' '}
                &amp; Verified Delivery.
              </h1>
              <p className="text-sm sm:text-base text-white/90 max-w-3xl leading-relaxed">
                NITROX Technology adheres to a strict zero-fabrication policy: we never publish invented ratings or synthetic reviews. Client reviews appear here and inside project case studies strictly after verified project completion and admin approval.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('/order')}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-extrabold bg-[#B7FF00] text-[#050814] shadow-[0_10px_24px_rgba(183,255,0,0.35)] hover:bg-[#C8FF33] transition-all cursor-pointer"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>Start a Project</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/portal')}
                  className="px-6 py-3 rounded-full text-sm font-semibold bg-[#050814]/80 border border-white/25 text-white hover:border-[#B7FF00] transition-colors cursor-pointer"
                >
                  Open Client Dashboard
                </button>
              </div>
            </div>
          </section>
        </ScrollReveal>

        {/* Verified Testimonials & Project Feedback with Independent Loading Lifecycle */}
        {reviewsLoadState === 'pending' ? (
          <SectionPendingPlaceholder minHeightClass="min-h-[260px]" />
        ) : reviewsLoadState === 'skeleton' ? (
          <ReviewsSectionSkeleton />
        ) : reviewsLoadState === 'error' ? (
          <SectionErrorRetryCard
            title="Unable to Load Client Reviews"
            message={dataError || 'Could not retrieve verified testimonials from Supabase.'}
            onRetry={() => void refreshBundle()}
            testId="reviews-page-error"
          />
        ) : reviewsLoadState === 'empty' ? (
          <SectionEmptyCard
            title="No Verified Reviews Published Yet"
            description="Reviews appear here strictly after verified project completion and administrator moderation."
            testId="reviews-page-empty"
          />
        ) : (
          <>
            {publishedTestimonials.length > 0 && (
              <section className="space-y-6">
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                  Verified Client Reviews ({publishedTestimonials.length})
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {publishedTestimonials.map((t, idx) => (
                    <ScrollReveal key={t.id} delayMs={idx * 60}>
                      <div className="h-full nitrox-glass-card rounded-3xl p-6 flex flex-col justify-between gap-4">
                        <div className="space-y-3">
                          <div className="flex items-center justify-between">
                            <Quote className="w-6 h-6 text-[#B7FF00]" />
                            <div className="flex items-center gap-0.5 text-[#B7FF00]">
                              {Array.from({ length: t.rating || 5 }).map((_, i) => (
                                <Star key={i} className="w-3.5 h-3.5 fill-current" />
                              ))}
                            </div>
                          </div>
                          <p className="text-sm text-white/90 leading-relaxed">
                            &ldquo;{t.quote}&rdquo;
                          </p>
                        </div>
                        <div className="pt-4 border-t border-white/10 flex items-center justify-between">
                          <div>
                            <p className="font-display text-sm font-extrabold text-white">
                              {t.author_name}
                            </p>
                            <p className="text-xs text-white/65">
                              {t.author_role}
                              {t.company_name ? ` · ${t.company_name}` : ''}
                            </p>
                          </div>
                          <CheckCircle2 className="w-4 h-4 text-[#B7FF00]" />
                        </div>
                      </div>
                    </ScrollReveal>
                  ))}
                </div>
              </section>
            )}

            {projectReviews.length > 0 && (
              <section className="space-y-6">
                <h2 className="font-display text-2xl font-extrabold text-white">
                  Project Case Study Feedback
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {projectReviews.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-3xl nitrox-glass-card p-6 space-y-3"
                    >
                      <span className="text-[10px] font-mono font-bold uppercase text-[#B7FF00]">
                        Project: {p.name}
                      </span>
                      <p className="text-sm text-white/90 leading-relaxed">
                        &ldquo;{p.client_review_quote}&rdquo;
                      </p>
                      <div className="flex items-center justify-between pt-2 text-xs text-white/70">
                        <span>
                          — {p.client_review_author || 'Verified Client'}{' '}
                          {p.client_review_role ? `(${p.client_review_role})` : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => onNavigate(`/projects/${p.slug}`)}
                          className="text-[#B7FF00] font-mono font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>View Project</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}

        {/* Submit a Client Review Section */}
        <section
          data-testid="reviews-page-submission-section"
          className="rounded-[32px] nitrox-glass-surface border border-[#164BFF]/50 p-6 sm:p-10 space-y-6"
        >
          <div className="space-y-2 max-w-2xl">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#164BFF] text-[#B7FF00] text-[11px] font-mono font-bold uppercase">
              SUBMIT YOUR CLIENT REVIEW
            </span>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
              Completed a Project With NITROX? Leave Your Rating
            </h2>
            <p className="text-xs sm:text-sm text-white/75 leading-relaxed">
              Submit your review below. Once verified by our project administration team, your review will be published on the NITROX Technology platform.
            </p>
          </div>

          <div className="rounded-2xl bg-[#050814]/80 border border-[#164BFF]/50 p-5 space-y-3">
            <div className="flex items-start gap-3">
              <KeyRound className="w-5 h-5 text-[#B7FF00] shrink-0 mt-0.5" />
              <div>
                <h3 className="font-display text-sm font-extrabold text-white">
                  Verify Completed Request (Optional — Unlocks Verified Client Tag)
                </h3>
                <p className="text-xs text-white/75 mt-0.5">
                  No account required. Enter your Reference Code and Tracking Secret from a Completed project, or submit moderated feedback directly below.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={reviewOrderCode}
                onChange={(e) => {
                  setReviewOrderCode(e.target.value.toUpperCase());
                  setVerificationState('unverified');
                }}
                placeholder="Reference Code (e.g. NTR-ORD-XXXXXX)"
                className="px-4 py-2.5 rounded-xl bg-[#0B122B] border border-[#164BFF]/45 text-xs text-white font-mono placeholder-white/40 focus:outline-none focus:border-[#B7FF00]"
              />
              <input
                type="password"
                value={reviewSecret}
                onChange={(e) => {
                  setReviewSecret(e.target.value);
                  setVerificationState('unverified');
                }}
                placeholder="Private Tracking Secret"
                className="px-4 py-2.5 rounded-xl bg-[#0B122B] border border-[#164BFF]/45 text-xs text-white font-mono placeholder-white/40 focus:outline-none focus:border-[#B7FF00]"
              />
              <button
                type="button"
                disabled={verifying}
                onClick={handleVerifyCompletedRequest}
                className="px-5 py-2.5 rounded-xl bg-[#164BFF] hover:bg-[#2557FF] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                {verifying ? 'Verifying...' : 'Verify Completion'}
              </button>
            </div>

            {verificationNote && (
              <p
                role="status"
                className={`text-xs font-semibold ${
                  verificationState === 'verified' ? 'text-[#B7FF00]' : 'text-amber-300'
                }`}
              >
                {verificationNote}
              </p>
            )}
          </div>

          {submitted ? (
            <div
              data-testid="reviews-page-submit-success"
              className="rounded-2xl bg-[#164BFF]/20 border border-[#B7FF00] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-6 h-6 text-[#B7FF00] shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-base font-extrabold text-white">
                    Review Received &amp; Queued for Admin Verification
                  </h3>
                  <p className="text-xs sm:text-sm text-white/80 mt-1">
                    Thank you for sharing your feedback with NITROX Technology. Your review has been stored in Supabase.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSubmitted(false)}
                className="px-5 py-2.5 rounded-full bg-[#B7FF00] text-[#050814] text-xs font-extrabold shrink-0 cursor-pointer"
              >
                Submit Another Review
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmitReview} className="space-y-4" noValidate>
              {errorMsg && (
                <div
                  role="alert"
                  className="p-3.5 rounded-2xl bg-red-500/15 border border-red-500/40 text-red-200 text-xs font-semibold flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="page-rev-name" className="block text-xs font-mono font-bold text-white/85">
                    Your Name <span className="text-[#B7FF00]">*</span>
                  </label>
                  <input
                    id="page-rev-name"
                    type="text"
                    required
                    value={reviewName}
                    onChange={(e) => setReviewName(e.target.value)}
                    placeholder="Rockey Dev"
                    className="w-full px-4 py-3 rounded-2xl bg-[#050814]/90 border border-[#164BFF]/45 text-sm text-white placeholder-white/40 focus:outline-none focus:border-[#B7FF00]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="page-rev-role" className="block text-xs font-mono font-bold text-white/85">
                    Role / Position
                  </label>
                  <input
                    id="page-rev-role"
                    type="text"
                    value={reviewRole}
                    onChange={(e) => setReviewRole(e.target.value)}
                    placeholder="CEO / Product Manager"
                    className="w-full px-4 py-3 rounded-2xl bg-[#050814]/90 border border-[#164BFF]/45 text-sm text-white placeholder-white/40 focus:outline-none focus:border-[#B7FF00]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="page-rev-company" className="block text-xs font-mono font-bold text-white/85">
                    Company / Organization
                  </label>
                  <input
                    id="page-rev-company"
                    type="text"
                    value={reviewCompany}
                    onChange={(e) => setReviewCompany(e.target.value)}
                    placeholder="Company Name"
                    className="w-full px-4 py-3 rounded-2xl bg-[#050814]/90 border border-[#164BFF]/45 text-sm text-white placeholder-white/40 focus:outline-none focus:border-[#B7FF00]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                <div className="space-y-1.5">
                  <label htmlFor="page-rev-project" className="block text-xs font-mono font-bold text-white/85">
                    Related Project (Optional)
                  </label>
                  <select
                    id="page-rev-project"
                    value={reviewProjectSlug}
                    onChange={(e) => setReviewProjectSlug(e.target.value)}
                    className="w-full px-4 py-3 rounded-2xl bg-[#050814]/90 border border-[#164BFF]/45 text-sm text-white focus:outline-none focus:border-[#B7FF00]"
                  >
                    <option value="">General Agency Service</option>
                    {publishedProjects.map((p) => (
                      <option key={p.id} value={p.slug}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-mono font-bold text-white/85">
                    Star Rating <span className="text-[#B7FF00]">*</span>
                  </span>
                  <div className="flex items-center gap-2 pt-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setReviewRating(star)}
                        aria-label={`Rate ${star} stars`}
                        className="p-2 rounded-xl bg-[#050814] border border-white/15 hover:border-[#B7FF00] transition-colors cursor-pointer"
                      >
                        <Star
                          className={`w-4 h-4 ${
                            star <= reviewRating
                              ? 'fill-[#B7FF00] text-[#B7FF00]'
                              : 'text-white/30'
                          }`}
                        />
                      </button>
                    ))}
                    <span className="text-xs font-mono font-bold text-[#B7FF00] ml-2">
                      {reviewRating}.0 / 5.0
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="page-rev-quote" className="block text-xs font-mono font-bold text-white/85">
                  Your Review <span className="text-[#B7FF00]">*</span>
                </label>
                <textarea
                  id="page-rev-quote"
                  rows={4}
                  required
                  value={reviewQuote}
                  onChange={(e) => setReviewQuote(e.target.value)}
                  placeholder="Describe your experience working with NITROX Technology..."
                  className="w-full px-4 py-3 rounded-2xl bg-[#050814]/90 border border-[#164BFF]/45 text-sm text-white placeholder-white/40 focus:outline-none focus:border-[#B7FF00]"
                />
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={submitting}
                  data-testid="reviews-page-submit-btn"
                  className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#B7FF00] hover:bg-[#C8FF33] disabled:opacity-60 text-[#050814] text-xs sm:text-sm font-extrabold shadow-[0_10px_28px_rgba(183,255,0,0.35)] transition-all cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>{submitting ? 'Submitting Review...' : 'Submit Verified Review'}</span>
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Quality & Transparency Pillars */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              tag: '01 • DIRECT DEPARTMENT ACCOUNTABILITY',
              title: 'Choose Your Specialist Before Ordering',
              body: 'Preview each department specialist’s real skills, tools, and assigned projects in our Order Wizard before you submit a project brief.',
            },
            {
              tag: '02 • LIVE MILESTONE & QUOTATION PORTAL',
              title: 'Transparent Client Dashboard',
              body: 'Every client order receives a unique tracking code, live progress bar, formal quotation breakdown, two-way messaging, and downloadable files.',
            },
            {
              tag: '03 • ZERO FABRICATED REVIEWS',
              title: 'Verified Engagements Only',
              body: 'Reviews are managed in the role-protected NITROX Admin Studio and published only from authentic client deliveries.',
            },
          ].map((item, idx) => (
            <ScrollReveal key={item.title} delayMs={idx * 65}>
              <div className="h-full nitrox-glass-card rounded-3xl p-6 space-y-3">
                <ShieldCheck className="w-6 h-6 text-[#B7FF00]" />
                <p className="text-[10px] font-mono font-bold uppercase text-[#B7FF00]">
                  {item.tag}
                </p>
                <h3 className="font-display text-lg font-extrabold text-white">
                  {item.title}
                </h3>
                <p className="text-xs sm:text-sm text-white/75 leading-relaxed">
                  {item.body}
                </p>
              </div>
            </ScrollReveal>
          ))}
        </section>
      </div>
    </div>
  );
}
