import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Send,
  Paperclip,
  CheckCircle2,
  AlertCircle,
  ShoppingBag,
  ArrowUpRight,
  Copy,
  X,
  ShieldCheck,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { useLanguage } from '../context/LanguageContext';
import {
  submitContactEnquiry,
  uploadEnquiryAttachment,
} from '../lib/cmsService';
import {
  validateEnquiryInput,
  isHoneypotTriggered,
} from '../utils/validation';
import { validateUploadFileSecurity } from '../utils/storageHelper';
import { inspectAttachmentFileClient } from '../lib/guestOrderService';
import { consumeBrowserActionRateLimit } from '../utils/securityHardening';
import { BASELINE_CONTACT_FORM_SETTINGS } from '../data/baselineShowcase';
import { useOnlineStatus } from '../hooks/usePWA';
import { requireOnlineForAction } from '../utils/pwaHelpers';

interface ProjectInquiryFormProps {
  onNavigate: (path: string) => void;
  defaultService?: string;
  variant?: 'dark' | 'light';
}

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB

export function ProjectInquiryForm({
  onNavigate,
  defaultService = '',
  variant = 'light',
}: ProjectInquiryFormProps) {
  const { services, settings } = useSite();
  const { t, languageCode } = useLanguage();
  const isOnline = useOnlineStatus();

  const publishedServices = useMemo(
    () =>
      services
        .filter((s) => s.is_published)
        .sort((a, b) => a.display_order - b.display_order),
    [services]
  );

  const budgetOptions = useMemo(() => {
    const raw = settings.contact_form_settings?.budget_options;
    return raw && raw.length > 0 ? raw : BASELINE_CONTACT_FORM_SETTINGS.budget_options;
  }, [settings.contact_form_settings]);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [country, setCountry] = useState('');
  const [serviceName, setServiceName] = useState(
    defaultService || publishedServices[0]?.name || 'Full-Stack Development'
  );
  const [projectDescription, setProjectDescription] = useState('');
  const [budgetRange, setBudgetRange] = useState('');
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [websiteUrl, setWebsiteUrl] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [uploadStatusText, setUploadStatusText] = useState<string | null>(null);
  const submittingRef = useRef(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [attachmentFailed, setAttachmentFailed] = useState(false);
  const [submittedConfirmation, setSubmittedConfirmation] = useState<{
    referenceId: string;
    serviceName: string;
  } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [lastSubmitSignature, setLastSubmitSignature] = useState<string | null>(null);

  useEffect(() => {
    if (defaultService) {
      setServiceName(defaultService);
    } else if (!serviceName && publishedServices.length > 0) {
      setServiceName(publishedServices[0].name);
    }
  }, [defaultService, publishedServices, serviceName]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    setAttachmentFailed(false);
    const file = e.target.files?.[0] || null;
    e.target.value = '';
    if (!file) {
      setAttachmentFile(null);
      return;
    }
    const secCheck = validateUploadFileSecurity(file.name, file.type, true);
    if (!secCheck.valid) {
      setErrorMsg(secCheck.error || 'Selected file type is not allowed.');
      setAttachmentFile(null);
      return;
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      setErrorMsg('Attachment exceeds 10 MB limit. Please choose a file under 10 MB.');
      setAttachmentFile(null);
      return;
    }
    const deepCheck = await inspectAttachmentFileClient(file);
    if (!deepCheck.ok) {
      setErrorMsg(deepCheck.error || 'File content does not match declared file format.');
      setAttachmentFile(null);
      return;
    }
    setAttachmentFile(file);
  };

  const executeInquirySubmit = async (skipAttachment = false) => {
    if (submittingRef.current || submitting) return;
    setErrorMsg(null);
    setAttachmentFailed(false);

    const onlineCheck = requireOnlineForAction(isOnline, 'submit your project inquiry');
    if (!onlineCheck.allowed) {
      setErrorMsg(onlineCheck.message);
      return;
    }

    const cleanName = name.trim();
    const cleanEmail = email.trim();
    const cleanPhone = phone.trim();
    const cleanService = serviceName.trim();
    const cleanDescription = projectDescription.trim();

    if (isHoneypotTriggered(websiteUrl)) {
      setSubmittedConfirmation({
        referenceId: `NTX-INQ-${String(Date.now()).slice(-6)}`,
        serviceName: cleanService || 'Agency Inquiry',
      });
      return;
    }

    const validation = validateEnquiryInput({
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone || undefined,
      service_interest: cleanService,
      message: cleanDescription,
    });
    if (!validation.valid) {
      setErrorMsg(
        Object.values(validation.errors)[0] ||
          'Please complete all required fields with valid information.'
      );
      return;
    }
    if (!cleanService) {
      setErrorMsg('Please select a Service.');
      return;
    }

    const submitSignature = `${cleanEmail.toLowerCase()}|${cleanService}|${cleanDescription.slice(0, 120)}`;
    if (lastSubmitSignature === submitSignature) {
      setErrorMsg(
        'This inquiry has already been submitted. Modify your message details if you need to send a follow-up.'
      );
      return;
    }

    const rate = consumeBrowserActionRateLimit('public_contact_inquiry', 5, 10 * 60 * 1000);
    if (!rate.allowed) {
      setErrorMsg(
        `Too many inquiries submitted recently. Please wait ${rate.retryAfterSeconds}s before submitting another message.`
      );
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);

    try {
      let attachmentPath: string | null = null;

      if (!skipAttachment && attachmentFile) {
        setUploadStatusText(`Uploading private attachment: ${attachmentFile.name}...`);
        const up = await uploadEnquiryAttachment(attachmentFile);
        if (!up.path) {
          setAttachmentFailed(true);
          setErrorMsg(
            up.error ||
              `Could not upload attachment "${attachmentFile.name}". Please retry or submit without the attachment.`
          );
          setUploadStatusText(null);
          return;
        }
        attachmentPath = up.path;
        setUploadStatusText(null);
      }

      const detailsWithPhone = cleanPhone
        ? `${cleanDescription}\n\nContact Phone / WhatsApp: ${cleanPhone}`
        : cleanDescription;

      const enquiryRes = await submitContactEnquiry({
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone || undefined,
        country: country.trim() || undefined,
        subject: cleanService || 'Website Project Inquiry',
        service_interest: cleanService,
        project_type: cleanService,
        budget_range: budgetRange || 'Flexible / Request Quotation',
        project_timeline: 'Standard Agency Schedule',
        message: detailsWithPhone,
        attachment_url: attachmentPath || undefined,
        attachment_name: !skipAttachment && attachmentPath ? attachmentFile?.name : undefined,
        privacy_consent: true,
      });

      if (!enquiryRes.success) {
        setErrorMsg(
          enquiryRes.error || 'Unable to submit your inquiry right now. Please try again.'
        );
        return;
      }

      setLastSubmitSignature(submitSignature);
      setAttachmentFailed(false);
      setSubmittedConfirmation({
        referenceId: `NTX-INQ-${String(Date.now()).slice(-6)}`,
        serviceName: cleanService,
      });
      setName('');
      setEmail('');
      setPhone('');
      setCountry('');
      setProjectDescription('');
      setBudgetRange('');
      setAttachmentFile(null);
    } catch {
      setErrorMsg('An unexpected error occurred while submitting. Please try again.');
    } finally {
      submittingRef.current = false;
      setUploadStatusText(null);
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeInquirySubmit(false);
  };

  const handleCopyCode = () => {
    if (!submittedConfirmation) return;
    navigator.clipboard?.writeText(submittedConfirmation.referenceId).catch(() => {});
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 2000);
  };

  const isDark = variant === 'dark';

  if (submittedConfirmation) {
    return (
      <div
        data-testid="inquiry-order-success"
        className={`rounded-[28px] p-6 sm:p-10 border-2 space-y-6 ${
          isDark
            ? 'bg-[#050814] border-[#B7FF00] text-white shadow-[0_24px_60px_rgba(8,13,32,0.75)]'
            : 'bg-[#FFFFFF] border-[#164BFF] text-[#050814] shadow-[0_24px_60px_rgba(8,13,32,0.2)]'
        }`}
      >
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#164BFF] text-[#B7FF00] flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[11px] font-mono font-bold uppercase tracking-widest text-[#164BFF]">
              INQUIRY RECEIVED BY NITROX DESK
            </span>
            <h3 className="font-display text-2xl font-extrabold">
              Project Inquiry Recorded
            </h3>
          </div>
        </div>

        <p className={`text-sm leading-relaxed ${isDark ? 'text-white/80' : 'text-[#334155]'}`}>
          Thank you! Your inquiry for <strong>{submittedConfirmation.serviceName}</strong> has
          been saved to the NITROX Technology agency desk. To launch a milestone-tracked
          project order or book a live specialist slot, continue in the verified Order &amp;
          Booking Portal.
        </p>

        <div
          className={`p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-3 ${
            isDark
              ? 'bg-[#101A3B] border-[#164BFF]/50'
              : 'bg-[#F4F7FF] border-[#164BFF]/25'
          }`}
        >
          <div>
            <p className="text-[10px] font-mono uppercase tracking-widest opacity-70">
              Enquiry Desk Reference
            </p>
            <p
              data-testid="submitted-order-code"
              className="font-mono text-lg sm:text-xl font-extrabold text-[#B7FF00] bg-[#050814] px-3.5 py-1 rounded-lg inline-block mt-1"
            >
              {submittedConfirmation.referenceId}
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyCode}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#164BFF] hover:bg-[#050814] text-white text-xs font-mono font-bold transition-colors"
          >
            <Copy className="w-3.5 h-3.5 text-[#B7FF00]" />
            <span>{copiedCode ? 'Copied!' : 'Copy Reference'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => onNavigate('/order')}
            className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-[#B7FF00] hover:bg-[#C6FF33] text-[#050814] text-xs sm:text-sm font-extrabold transition-all shadow-[0_8px_24px_rgba(183,255,0,0.3)]"
          >
            <span>Start Verified Trackable Order</span>
            <ArrowUpRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setSubmittedConfirmation(null)}
            className={`inline-flex items-center gap-2 px-5 py-3.5 rounded-full text-xs sm:text-sm font-bold border transition-colors ${
              isDark
                ? 'bg-white/10 hover:bg-white/15 border-white/20 text-white'
                : 'bg-[#F4F7FF] hover:bg-[#E2E8F0] border-[#164BFF]/25 text-[#050814]'
            }`}
          >
            <span>Submit Another Inquiry</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      data-testid="project-inquiry-order-form"
      noValidate
      className={`rounded-[28px] p-6 sm:p-9 border-2 space-y-5 ${
        isDark
          ? 'bg-[#050814] border-[#164BFF]/50 text-white shadow-[0_24px_60px_-16px_rgba(8,13,32,0.8)]'
          : 'bg-[#FFFFFF] border-white text-[#050814] shadow-[0_24px_60px_-12px_rgba(8,13,32,0.35)]'
      }`}
    >
      {/* Hidden Honeypot Anti-Spam Trap */}
      <input
        type="text"
        name="website_url"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        value={websiteUrl}
        onChange={(e) => setWebsiteUrl(e.target.value)}
        className="hidden"
      />
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#164BFF]/15">
        <div>
          <span className="text-[11px] font-mono font-extrabold uppercase tracking-widest text-white bg-[#164BFF] px-3 py-1 rounded-md">
            INTERNATIONAL PROJECT INQUIRY &amp; ORDER
          </span>
          <h3 className="font-display text-xl sm:text-2xl font-extrabold mt-2">
            Start Your Project With NITROX
          </h3>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('/order')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold border transition-colors ${
            isDark
              ? 'bg-[#164BFF] hover:bg-[#2557FF] border-white/20 text-white'
              : 'bg-[#050814] hover:bg-[#164BFF] text-[#B7FF00] border-[#050814]'
          }`}
        >
          <ShoppingBag className="w-3.5 h-3.5" />
          <span>Full 6-Step Wizard</span>
        </button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          data-testid="inquiry-error-alert"
          className={`p-3.5 rounded-2xl border text-xs font-semibold space-y-2.5 ${
            isDark
              ? 'bg-red-500/15 border-red-400/50 text-red-200'
              : 'bg-red-500/15 border-red-500/40 text-red-700'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle
              className={`w-4 h-4 shrink-0 mt-0.5 ${isDark ? 'text-red-300' : 'text-red-600'}`}
            />
            <span>{errorMsg}</span>
          </div>
          {attachmentFailed && (
            <div className="flex flex-wrap items-center gap-2 pl-6">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void executeInquirySubmit(false)}
                className="px-3 py-1.5 rounded-lg bg-[#164BFF] hover:bg-[#2557FF] text-white font-bold text-xs disabled:opacity-50 cursor-pointer"
              >
                Retry Upload
              </button>
              <button
                type="button"
                disabled={submitting}
                data-testid="submit-inquiry-without-attachment-btn"
                onClick={() => {
                  setAttachmentFile(null);
                  setAttachmentFailed(false);
                  void executeInquirySubmit(true);
                }}
                className={`px-3 py-1.5 rounded-lg border font-bold text-xs disabled:opacity-50 cursor-pointer ${
                  isDark
                    ? 'bg-white/10 border-white/25 text-white hover:bg-white/20'
                    : 'bg-white border-red-400 text-red-700 hover:bg-red-50'
                }`}
              >
                Submit Inquiry Without Attachment
              </button>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* 1. Name (Required) */}
        <div className="space-y-1.5">
          <label
            htmlFor="inquiry-name"
            className="block text-xs font-mono font-bold uppercase tracking-wider opacity-85"
          >
            {languageCode === 'en' ? 'Your Name' : t('contact.name')}{' '}
            <span className={isDark ? 'text-[#B7FF00]' : 'text-[#164BFF]'}>*</span>
          </label>
          <input
            id="inquiry-name"
            name="name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Rockey Dev / Company Lead"
            className={`w-full px-4 py-3.5 rounded-2xl text-sm border focus:outline-none focus:ring-2 focus:ring-[#164BFF] transition-all ${
              isDark
                ? 'bg-[#101A3B] border-[#164BFF]/40 text-white placeholder-white/40'
                : 'bg-[#F4F7FF] border-[#164BFF]/25 text-[#050814] placeholder-[#64748B]'
            }`}
          />
        </div>

        {/* 2. Email (Required) */}
        <div className="space-y-1.5">
          <label
            htmlFor="inquiry-email"
            className="block text-xs font-mono font-bold uppercase tracking-wider opacity-85"
          >
            {t('contact.email')}{' '}
            <span className={isDark ? 'text-[#B7FF00]' : 'text-[#164BFF]'}>*</span>
          </label>
          <input
            id="inquiry-email"
            name="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            className={`w-full px-4 py-3.5 rounded-2xl text-sm border focus:outline-none focus:ring-2 focus:ring-[#164BFF] transition-all ${
              isDark
                ? 'bg-[#101A3B] border-[#164BFF]/40 text-white placeholder-white/40'
                : 'bg-[#F4F7FF] border-[#164BFF]/25 text-[#050814] placeholder-[#64748B]'
            }`}
          />
        </div>

        {/* 3. Phone / WhatsApp */}
        <div className="space-y-1.5">
          <label
            htmlFor="inquiry-phone"
            className="block text-xs font-mono font-bold uppercase tracking-wider opacity-85"
          >
            {t('contact.phone')}
          </label>
          <input
            id="inquiry-phone"
            name="phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+1 / +880 1866-075871"
            className={`w-full px-4 py-3.5 rounded-2xl text-sm border focus:outline-none focus:ring-2 focus:ring-[#164BFF] transition-all ${
              isDark
                ? 'bg-[#101A3B] border-[#164BFF]/40 text-white placeholder-white/40'
                : 'bg-[#F4F7FF] border-[#164BFF]/25 text-[#050814] placeholder-[#64748B]'
            }`}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* 3. Service (Required) */}
        <div className="space-y-1.5">
          <label
            htmlFor="inquiry-service"
            className="block text-xs font-mono font-bold uppercase tracking-wider opacity-85"
          >
            Service{' '}
            <span className={isDark ? 'text-[#B7FF00]' : 'text-[#164BFF]'}>*</span>
          </label>
          <select
            id="inquiry-service"
            name="service"
            required
            value={serviceName}
            onChange={(e) => setServiceName(e.target.value)}
            className={`w-full px-4 py-3.5 rounded-2xl text-sm border focus:outline-none focus:ring-2 focus:ring-[#164BFF] transition-all ${
              isDark
                ? 'bg-[#101A3B] border-[#164BFF]/40 text-white'
                : 'bg-[#F4F7FF] border-[#164BFF]/25 text-[#050814]'
            }`}
          >
            {serviceName &&
              serviceName !== 'Custom Multi-Department Project' &&
              !publishedServices.some((svc) => svc.name === serviceName) && (
                <option value={serviceName}>{serviceName}</option>
              )}
            {publishedServices.map((svc) => (
              <option key={svc.id} value={svc.name}>
                {svc.name}
              </option>
            ))}
            <option value="Custom Multi-Department Project">
              Custom Multi-Department Project
            </option>
          </select>
        </div>

        {/* 4. Budget (Optional) */}
        <div className="space-y-1.5">
          <label
            htmlFor="inquiry-budget"
            className="block text-xs font-mono font-bold uppercase tracking-wider opacity-85"
          >
            Estimated Budget <span className="opacity-60">(Optional)</span>
          </label>
          <select
            id="inquiry-budget"
            name="budget"
            value={budgetRange}
            onChange={(e) => setBudgetRange(e.target.value)}
            className={`w-full px-4 py-3.5 rounded-2xl text-sm border focus:outline-none focus:ring-2 focus:ring-[#164BFF] transition-all ${
              isDark
                ? 'bg-[#101A3B] border-[#164BFF]/40 text-white'
                : 'bg-[#F4F7FF] border-[#164BFF]/25 text-[#050814]'
            }`}
          >
            <option value="">Flexible / Request Quotation</option>
            {budgetOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>

        {/* 5. Country (Optional) */}
        <div className="space-y-1.5">
          <label
            htmlFor="inquiry-country"
            className="block text-xs font-mono font-bold uppercase tracking-wider opacity-85"
          >
            Country <span className="opacity-60">(Optional)</span>
          </label>
          <input
            id="inquiry-country"
            name="country"
            type="text"
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            placeholder="e.g. United States, UK, Bangladesh"
            className={`w-full px-4 py-3.5 rounded-2xl text-sm border focus:outline-none focus:ring-2 focus:ring-[#164BFF] transition-all ${
              isDark
                ? 'bg-[#101A3B] border-[#164BFF]/40 text-white placeholder-white/40'
                : 'bg-[#F4F7FF] border-[#164BFF]/25 text-[#050814] placeholder-[#64748B]'
            }`}
          />
        </div>
      </div>

      {/* 5. Project Description (Required) */}
      <div className="space-y-1.5">
        <label
          htmlFor="inquiry-description"
          className="block text-xs font-mono font-bold uppercase tracking-wider opacity-85"
        >
          {languageCode === 'en' ? 'Project Description' : t('contact.message')}{' '}
          <span className={isDark ? 'text-[#B7FF00]' : 'text-[#164BFF]'}>*</span>
        </label>
        <textarea
          id="inquiry-description"
          name="description"
          rows={4}
          required
          value={projectDescription}
          onChange={(e) => setProjectDescription(e.target.value)}
          placeholder="Describe your project goals, features, target platforms (Web, Android, 3D, Branding, SEO), and desired timeline..."
          className={`w-full px-4 py-3.5 rounded-2xl text-sm border focus:outline-none focus:ring-2 focus:ring-[#164BFF] transition-all resize-y ${
            isDark
              ? 'bg-[#101A3B] border-[#164BFF]/40 text-white placeholder-white/40'
              : 'bg-[#F4F7FF] border-[#164BFF]/25 text-[#050814] placeholder-[#64748B]'
          }`}
        />
      </div>

      {/* 6. File Attachment (Optional) */}
      <div className="space-y-1.5">
        <span className="block text-xs font-mono font-bold uppercase tracking-wider opacity-85">
          Project Brief or Reference File <span className="opacity-60">(Optional · Max 10 MB)</span>
        </span>
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border border-dashed ${
            isDark
              ? 'bg-[#101A3B]/70 border-[#164BFF]/50'
              : 'bg-[#F4F7FF] border-[#164BFF]/35'
          }`}
        >
          <label
            htmlFor="inquiry-attachment"
            className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer hover:text-[#164BFF] transition-colors truncate"
          >
            <Paperclip className="w-4 h-4 text-[#164BFF] shrink-0" />
            <span className="truncate">
              {attachmentFile ? attachmentFile.name : 'Attach PDF, ZIP, Image, or Document'}
            </span>
            <input
              id="inquiry-attachment"
              type="file"
              onChange={handleFileChange}
              className="sr-only"
            />
          </label>
          {attachmentFile && (
            <button
              type="button"
              onClick={() => setAttachmentFile(null)}
              aria-label="Remove attachment"
              className="p-1 rounded-full hover:bg-black/10 text-xs"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        {uploadStatusText && (
          <p
            className={`text-xs font-medium pt-1 ${isDark ? 'text-[#B7FF00]' : 'text-[#164BFF]'}`}
          >
            {uploadStatusText}
          </p>
        )}
      </div>

      <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-[11px] font-medium opacity-80">
          <ShieldCheck
            className={`w-4 h-4 shrink-0 ${isDark ? 'text-[#B7FF00]' : 'text-[#164BFF]'}`}
          />
          <span>Direct delivery to NITROX Agency Desk · For milestone tracking, use Order Wizard</span>
        </div>

        <button
          type="submit"
          disabled={submitting}
          data-testid="submit-project-inquiry-btn"
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-[#B7FF00] hover:bg-[#C6FF33] disabled:opacity-60 text-[#050814] text-xs sm:text-sm font-extrabold tracking-wide whitespace-nowrap shrink-0 shadow-[0_10px_28px_rgba(183,255,0,0.34)] transition-all cursor-pointer"
        >
          <Send className="w-4 h-4 shrink-0" />
          <span>
            {submitting
              ? t('contact.sending')
              : languageCode === 'en'
              ? 'Submit Project Inquiry'
              : t('contact.send')}
          </span>
        </button>
      </div>
    </form>
  );
}
