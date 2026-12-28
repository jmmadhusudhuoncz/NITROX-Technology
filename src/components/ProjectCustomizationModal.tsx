import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  FileText,
  KeyRound,
  Paperclip,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  User,
  X,
} from 'lucide-react';
import type { Project } from '../types/database';
import { useSite } from '../context/SiteContext';
import {
  CUSTOMIZATION_BUDGET_RANGES,
  CUSTOMIZATION_DESIGN_PREFERENCES,
  CUSTOMIZATION_PROJECT_TYPES,
  CUSTOMIZATION_TIMELINES,
  isPubliclyVisibleProject,
} from '../utils/projectShowcase';
import {
  CONTACT_PREFERENCES,
  isSafeExternalHttpUrl,
  validateGuestSubmission,
  type ContactPreference,
  type GuestRequestInput,
} from '../utils/guestOrderSystem';
import {
  inspectAttachmentFileClient,
  submitGuestClientRequest,
  uploadGuestReferenceAttachment,
  type GuestSubmitSuccessResponse,
  type UploadedGuestAttachment,
} from '../lib/guestOrderService';
import { resolvePublicTeamDisplay } from '../utils/agencyUpgrade';

interface ProjectCustomizationModalProps {
  isOpen: boolean;
  initialProject: Project;
  allProjects: Project[];
  onClose: () => void;
  onNavigate: (path: string) => void;
}

const COMMON_AGENCY_FEATURES = [
  'Admin CMS & Content Control',
  'Role-Based Permissions (RBAC)',
  'Responsive Mobile-First UI',
  'SEO & Performance Optimization',
  'Payment / Billing Integration',
  'Analytics & Reporting Dashboard',
  'API & Third-Party Integrations',
  'Database & Workflow Automation',
  'Multi-Language Support',
];

const COMMON_TECH_OPTIONS = [
  'React',
  'TypeScript',
  'Tailwind CSS',
  'Supabase',
  'PostgreSQL',
  'Node.js',
  'Python',
  'Blender',
  'Unreal Engine',
  'Figma',
  'Android / Kotlin',
];

export function ProjectCustomizationModal({
  isOpen,
  initialProject,
  allProjects,
  onClose,
  onNavigate,
}: ProjectCustomizationModalProps) {
  const { teamMembers } = useSite();

  const selectableProjects = useMemo(
    () => allProjects.filter(isPubliclyVisibleProject),
    [allProjects]
  );

  const selectableSpecialists = useMemo(
    () => resolvePublicTeamDisplay(teamMembers).publishedMembers,
    [teamMembers]
  );

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedProjectId, setSelectedProjectId] = useState<string>(initialProject.id);
  const selectedProject = useMemo(
    () => selectableProjects.find((p) => p.id === selectedProjectId) || initialProject,
    [selectableProjects, selectedProjectId, initialProject]
  );

  // Step 1: Project Scope & Requirements
  const [projectType, setProjectType] = useState<string>(CUSTOMIZATION_PROJECT_TYPES[0]);
  const [desiredFeatures, setDesiredFeatures] = useState<string[]>(() =>
    Array.isArray(initialProject.features) ? initialProject.features.slice(0, 3) : []
  );
  const [preferredTechs, setPreferredTechs] = useState<string[]>(() =>
    Array.isArray(initialProject.tech_stack) ? initialProject.tech_stack.slice(0, 4) : []
  );
  const [designPreferences, setDesignPreferences] = useState<string>(
    CUSTOMIZATION_DESIGN_PREFERENCES[0]
  );
  const [additionalFunctionality, setAdditionalFunctionality] = useState('');
  const [requiredModifications, setRequiredModifications] = useState('');
  const [referenceUrl, setReferenceUrl] = useState('');
  const [budgetRange, setBudgetRange] = useState<string>(CUSTOMIZATION_BUDGET_RANGES[2]);
  const [expectedTimeline, setExpectedTimeline] = useState<string>(CUSTOMIZATION_TIMELINES[1]);
  const [requirementsNotes, setRequirementsNotes] = useState('');

  // Step 2: Guest Contact Details (No account or login required)
  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientCountry, setClientCountry] = useState('');
  const [contactPreference, setContactPreference] = useState<ContactPreference>('Email');
  const [companyName, setCompanyName] = useState('');
  const [preferredSpecialistId, setPreferredSpecialistId] = useState('');
  const [additionalMessage, setAdditionalMessage] = useState('');
  const [referenceFile, setReferenceFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [uploadStatusText, setUploadStatusText] = useState<string | null>(null);
  const submittingRef = useRef(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [attachmentFailed, setAttachmentFailed] = useState(false);
  const [submittedResult, setSubmittedResult] = useState<GuestSubmitSuccessResponse | null>(null);
  const [copiedField, setCopiedField] = useState<'code' | 'secret' | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    setSelectedProjectId(initialProject.id);
  }, [initialProject.id]);

  const availableFeatures = useMemo(() => {
    const merged = new Set<string>([
      ...(Array.isArray(selectedProject.features) ? selectedProject.features : []),
      ...COMMON_AGENCY_FEATURES,
    ]);
    return Array.from(merged);
  }, [selectedProject]);

  const availableTechs = useMemo(() => {
    const merged = new Set<string>([
      ...(Array.isArray(selectedProject.tech_stack) ? selectedProject.tech_stack : []),
      ...COMMON_TECH_OPTIONS,
    ]);
    return Array.from(merged);
  }, [selectedProject]);

  const selectedSpecialist = useMemo(
    () => selectableSpecialists.find((s) => s.id === preferredSpecialistId) || null,
    [selectableSpecialists, preferredSpecialistId]
  );

  const toggleItem = (list: string[], value: string, setter: (next: string[]) => void) => {
    if (list.includes(value)) {
      setter(list.filter((i) => i !== value));
    } else {
      setter([...list, value]);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    setAttachmentFailed(false);
    const file = e.target.files?.[0] || null;
    e.target.value = '';
    if (!file) {
      setReferenceFile(null);
      return;
    }
    const sec = await inspectAttachmentFileClient(file);
    if (!sec.ok) {
      setErrorMsg(sec.error || 'Selected file type is not allowed.');
      setReferenceFile(null);
      return;
    }
    setReferenceFile(file);
  };

  const buildGuestPayload = (): GuestRequestInput => {
    const composedInstructions = [
      `Base Project: ${selectedProject.name} (${selectedProject.slug})`,
      `Customization Type: ${projectType}`,
      `Design Preference: ${designPreferences}`,
      preferredTechs.length > 0 ? `Preferred Technologies: ${preferredTechs.join(', ')}` : '',
      requiredModifications.trim() ? `Required Modifications: ${requiredModifications.trim()}` : '',
      additionalFunctionality.trim() ? `Additional Functionality: ${additionalFunctionality.trim()}` : '',
      additionalMessage.trim() ? `Notes: ${additionalMessage.trim()}` : '',
    ]
      .filter(Boolean)
      .join(' | ');

    return {
      fullName: clientName,
      email: clientEmail,
      phone: clientPhone,
      whatsappNumber: clientPhone,
      country: clientCountry.trim() || null,
      companyName: companyName.trim() || undefined,
      requestType: 'custom_project',
      contactPreference,
      serviceCategory: projectType,
      specialistId: selectedSpecialist?.id || null,
      specialistName: selectedSpecialist?.full_name || null,
      projectId: selectedProject.id,
      projectTitle: `Customize: ${selectedProject.name}`,
      projectDescription: requirementsNotes,
      budgetRange,
      preferredDeadline: expectedTimeline,
      requiredFeatures: desiredFeatures,
      referenceLinks: referenceUrl.trim() ? [referenceUrl.trim()] : [],
      additionalInstructions: composedInstructions,
      sourcePage: `/projects/${selectedProject.slug}`,
    };
  };

  const handleGoToStep2 = () => {
    setErrorMsg(null);
    if (!requirementsNotes.trim() || requirementsNotes.trim().length < 15) {
      setErrorMsg('Please describe your customization requirements (at least 15 characters).');
      return;
    }
    if (referenceUrl.trim() && !isSafeExternalHttpUrl(referenceUrl)) {
      setErrorMsg('Reference website URL must be a valid public https:// or http:// link.');
      return;
    }
    setStep(2);
  };

  const handleGoToStep3 = () => {
    setErrorMsg(null);
    const check = validateGuestSubmission(buildGuestPayload());
    if (!check.valid) {
      setErrorMsg(Object.values(check.errors)[0] || 'Please complete all required contact fields.');
      return;
    }
    setStep(3);
  };

  const handleSubmitFinal = async (skipAttachment = false) => {
    if (submittingRef.current || submitting) return;
    setErrorMsg(null);
    setAttachmentFailed(false);

    const payload = buildGuestPayload();
    const check = validateGuestSubmission(payload);
    if (!check.valid) {
      setErrorMsg(Object.values(check.errors)[0] || 'Please review required fields.');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const attachments: UploadedGuestAttachment[] = [];
      if (!skipAttachment && referenceFile) {
        setUploadStatusText(`Uploading private attachment: ${referenceFile.name}...`);
        const up = await uploadGuestReferenceAttachment(referenceFile);
        if (!up.ok) {
          setAttachmentFailed(true);
          setErrorMsg(
            `Private attachment upload failed: ${up.error || 'Could not upload reference file.'}`
          );
          setUploadStatusText(null);
          return;
        }
        attachments.push(up.attachment);
        setUploadStatusText(null);
      }

      const res = await submitGuestClientRequest(payload, attachments);
      if (!res.ok) {
        setErrorMsg(res.error || 'Unable to submit custom project request right now.');
        return;
      }

      setSubmittedResult(res);
    } catch {
      setErrorMsg('An unexpected error occurred while submitting. Please try again.');
    } finally {
      submittingRef.current = false;
      setUploadStatusText(null);
      setSubmitting(false);
    }
  };

  const handleCopyValue = (field: 'code' | 'secret', value: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedField(field);
    window.setTimeout(() => setCopiedField(null), 2000);
  };

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Customize ${selectedProject.name}`}
      data-testid="project-customization-modal"
      className="fixed inset-0 z-[90] bg-[#050814]/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-[24px] bg-[#050814] border border-[#164BFF]/60 text-white shadow-[0_32px_90px_rgba(8,15,32,0.92)]"
      >
        {/* Modal Header */}
        <div className="sticky top-0 z-10 bg-[#050814]/95 backdrop-blur-md border-b border-white/10 px-5 sm:px-8 py-5 flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-mono text-[#B7FF00]">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>GUEST CUSTOM PROJECT REQUEST · NO ACCOUNT REQUIRED</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white">
              Customize {selectedProject.name}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close customization dialog"
            className="w-10 h-10 rounded-xl bg-white/10 hover:bg-[#B7FF00] text-white hover:text-[#050814] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Indicator */}
        {!submittedResult && (
          <div className="px-5 sm:px-8 py-3.5 bg-[#050814]/60 border-b border-white/10 flex flex-wrap items-center gap-3 text-xs font-semibold">
            {[
              { num: 1 as const, label: '01. Scope & Features' },
              { num: 2 as const, label: '02. Contact Details (No Login)' },
              { num: 3 as const, label: '03. Summary & Submit' },
            ].map((s) => {
              const active = step === s.num;
              const done = step > s.num;
              return (
                <button
                  key={s.num}
                  type="button"
                  onClick={() => {
                    if (s.num < step) setStep(s.num);
                  }}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg transition-colors ${
                    active
                      ? 'bg-[#164BFF] text-white'
                      : done
                      ? 'bg-[#B7FF00]/15 text-[#B7FF00] cursor-pointer'
                      : 'text-white/50'
                  }`}
                >
                  {done && <Check className="w-3.5 h-3.5" />}
                  <span>{s.label}</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="p-5 sm:p-8 space-y-6">
          {errorMsg && (
            <div
              role="alert"
              className="p-4 rounded-xl bg-red-500/15 border border-red-400/40 text-xs sm:text-sm text-red-200 space-y-2.5"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-300" />
                <span>{errorMsg}</span>
              </div>
              {attachmentFailed && (
                <div className="flex flex-wrap items-center gap-2 pl-6">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleSubmitFinal(false)}
                    className="px-3 py-1.5 rounded-lg bg-[#B7FF00] text-[#050814] font-bold text-xs disabled:opacity-50 cursor-pointer"
                  >
                    Retry Attachment Upload
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setReferenceFile(null);
                      setAttachmentFailed(false);
                      void handleSubmitFinal(true);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/25 text-white font-semibold text-xs disabled:opacity-50 cursor-pointer"
                  >
                    Submit Without Attachment
                  </button>
                </div>
              )}
            </div>
          )}

          {/* CONFIRMATION VIEW */}
          {submittedResult ? (
            <div data-testid="customization-request-confirmed" className="space-y-6 py-2">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-[#B7FF00] text-[#050814] flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <span className="text-xs font-mono font-bold text-[#B7FF00]">
                    CUSTOM PROJECT REQUEST RECORDED
                  </span>
                  <h3 className="font-display text-2xl font-extrabold text-white">
                    Customization Request Submitted
                  </h3>
                  <p className="text-sm text-white/80 leading-relaxed">
                    Your request for <strong>{selectedProject.name}</strong> has been saved without
                    requiring an account. Save your Reference Code and one-time Tracking Secret
                    below to inspect status updates and formal quotations privately.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-[#050814] border border-[#164BFF]/60 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono text-white/60">REFERENCE CODE</span>
                    <button
                      type="button"
                      onClick={() => handleCopyValue('code', submittedResult.referenceCode)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#164BFF] hover:bg-[#0E35C4] text-white text-[11px] font-bold cursor-pointer"
                    >
                      <Copy className="w-3 h-3 text-[#B7FF00]" />
                      <span>{copiedField === 'code' ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <p
                    data-testid="custom-request-reference-code"
                    className="font-mono text-lg font-extrabold text-[#B7FF00]"
                  >
                    {submittedResult.referenceCode}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[#050814] border border-[#B7FF00]/50 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#B7FF00]">
                      <KeyRound className="w-3 h-3" />
                      <span>PRIVATE TRACKING SECRET (SAVE NOW)</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyValue('secret', submittedResult.trackingSecret)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#B7FF00]/20 hover:bg-[#B7FF00]/35 text-[#B7FF00] text-[11px] font-bold cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>{copiedField === 'secret' ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <p
                    data-testid="custom-request-tracking-secret"
                    className="font-mono text-sm sm:text-base font-bold text-white break-all"
                  >
                    {submittedResult.trackingSecret}
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="text-white/75">
                  Keep both codes safe — your Tracking Secret is shown once and is required to check
                  live status or download deliverables.
                </span>
                <span className="px-2.5 py-1 rounded-md bg-white/10 font-mono text-[11px] text-[#B7FF00]">
                  Status: {submittedResult.currentStatus}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs sm:text-sm font-semibold cursor-pointer"
                >
                  Back to Project
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigate(`/track?code=${encodeURIComponent(submittedResult.referenceCode)}`);
                  }}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#B7FF00] hover:bg-[#C8FF33] text-[#050814] text-xs sm:text-sm font-extrabold cursor-pointer"
                >
                  <ClipboardCheck className="w-4 h-4" />
                  <span>Track Request Status</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : step === 1 ? (
            /* STEP 1: CUSTOMIZATION SCOPE */
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="cust-project" className="block text-xs font-semibold text-white/80">
                    Selected Project *
                  </label>
                  <select
                    id="cust-project"
                    value={selectedProject.id}
                    onChange={(e) => setSelectedProjectId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#050814] border border-white/15 text-sm text-white focus:outline-none focus:border-[#164BFF]"
                  >
                    {selectableProjects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="cust-type" className="block text-xs font-semibold text-white/80">
                    Project Type *
                  </label>
                  <select
                    id="cust-type"
                    value={projectType}
                    onChange={(e) => setProjectType(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#050814] border border-white/15 text-sm text-white focus:outline-none focus:border-[#164BFF]"
                  >
                    {CUSTOMIZATION_PROJECT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Desired Features */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-white/80">
                  Desired Features (Select all that apply)
                </p>
                <div className="flex flex-wrap gap-2">
                  {availableFeatures.map((feat) => {
                    const active = desiredFeatures.includes(feat);
                    return (
                      <button
                        key={feat}
                        type="button"
                        onClick={() => toggleItem(desiredFeatures, feat, setDesiredFeatures)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#B7FF00] text-[#050814] border-[#B7FF00]'
                            : 'bg-[#050814] text-white/80 border-white/15 hover:border-[#164BFF]'
                        }`}
                      >
                        {active && <Check className="w-3.5 h-3.5" />}
                        <span>{feat}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Preferred Technologies */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-white/80">
                  Preferred Technologies
                </p>
                <div className="flex flex-wrap gap-2">
                  {availableTechs.map((tech) => {
                    const active = preferredTechs.includes(tech);
                    return (
                      <button
                        key={tech}
                        type="button"
                        onClick={() => toggleItem(preferredTechs, tech, setPreferredTechs)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#164BFF] text-white border-[#164BFF]'
                            : 'bg-[#050814] text-white/80 border-white/15 hover:border-[#164BFF]'
                        }`}
                      >
                        {active && <Check className="w-3.5 h-3.5 text-[#B7FF00]" />}
                        <span>{tech}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="cust-design" className="block text-xs font-semibold text-white/80">
                    Design Preferences
                  </label>
                  <select
                    id="cust-design"
                    value={designPreferences}
                    onChange={(e) => setDesignPreferences(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#050814] border border-white/15 text-sm text-white focus:outline-none focus:border-[#164BFF]"
                  >
                    {CUSTOMIZATION_DESIGN_PREFERENCES.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="cust-budget" className="block text-xs font-semibold text-white/80">
                    Budget Range *
                  </label>
                  <select
                    id="cust-budget"
                    value={budgetRange}
                    onChange={(e) => setBudgetRange(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#050814] border border-white/15 text-sm text-white focus:outline-none focus:border-[#164BFF]"
                  >
                    {CUSTOMIZATION_BUDGET_RANGES.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="cust-timeline" className="block text-xs font-semibold text-white/80">
                    Preferred Deadline *
                  </label>
                  <select
                    id="cust-timeline"
                    value={expectedTimeline}
                    onChange={(e) => setExpectedTimeline(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#050814] border border-white/15 text-sm text-white focus:outline-none focus:border-[#164BFF]"
                  >
                    {CUSTOMIZATION_TIMELINES.map((tl) => (
                      <option key={tl} value={tl}>
                        {tl}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="cust-add-func" className="block text-xs font-semibold text-white/80">
                    Additional Functionality (Optional)
                  </label>
                  <input
                    id="cust-add-func"
                    type="text"
                    value={additionalFunctionality}
                    onChange={(e) => setAdditionalFunctionality(e.target.value)}
                    placeholder="e.g., Stripe checkout, multi-tenant roles, PDF invoicing"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#050814] border border-white/15 text-sm text-white placeholder-white/40 focus:outline-none focus:border-[#164BFF]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="cust-ref-url" className="block text-xs font-semibold text-white/80">
                    Reference Website or Figma URL (Optional)
                  </label>
                  <input
                    id="cust-ref-url"
                    type="url"
                    value={referenceUrl}
                    onChange={(e) => setReferenceUrl(e.target.value)}
                    placeholder="https://example.com"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#050814] border border-white/15 text-sm text-white placeholder-white/40 focus:outline-none focus:border-[#164BFF]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="cust-mods" className="block text-xs font-semibold text-white/80">
                  Required Modifications (Optional)
                </label>
                <textarea
                  id="cust-mods"
                  rows={2}
                  value={requiredModifications}
                  onChange={(e) => setRequiredModifications(e.target.value)}
                  placeholder="Specify changes from the original project layout, modules, or workflows..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#050814] border border-white/15 text-sm text-white placeholder-white/40 focus:outline-none focus:border-[#164BFF]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="cust-reqs" className="block text-xs font-semibold text-white/80">
                  Project Description &amp; Requirements *
                </label>
                <textarea
                  id="cust-reqs"
                  rows={4}
                  required
                  value={requirementsNotes}
                  onChange={(e) => setRequirementsNotes(e.target.value)}
                  placeholder="Describe your business goals, target users, required customizations, and expected deliverables..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#050814] border border-white/15 text-sm text-white placeholder-white/40 focus:outline-none focus:border-[#164BFF]"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs sm:text-sm font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleGoToStep2}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#B7FF00] hover:bg-[#C8FF33] text-[#050814] text-xs sm:text-sm font-extrabold cursor-pointer"
                >
                  <span>Continue to Contact Details</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : step === 2 ? (
            /* STEP 2: GUEST CLIENT DETAILS & PRIVATE ATTACHMENT (NO LOGIN REQUIRED) */
            <div className="space-y-6">
              <div className="rounded-2xl bg-[#050814] border border-[#164BFF]/50 p-4 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-[#B7FF00] shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs">
                  <p className="font-bold text-white">
                    Direct Guest Submission — No Account or Password Required
                  </p>
                  <p className="text-white/75 leading-relaxed">
                    Submit your custom project request directly. You will receive a unique{' '}
                    <span className="font-mono text-[#B7FF00]">NTR-CUS-XXXXXX</span> Reference Code
                    and a private Tracking Secret immediately after submission.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="cust-client-name" className="block text-xs font-semibold text-white/80">
                    Full Name *
                  </label>
                  <input
                    id="cust-client-name"
                    type="text"
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#050814] border border-white/15 text-sm text-white placeholder-white/40 focus:outline-none focus:border-[#164BFF]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="cust-client-email" className="block text-xs font-semibold text-white/80">
                    Email Address *
                  </label>
                  <input
                    id="cust-client-email"
                    type="email"
                    required
                    value={clientEmail}
                    onChange={(e) => setClientEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#050814] border border-white/15 text-sm text-white placeholder-white/40 focus:outline-none focus:border-[#164BFF]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="cust-client-phone" className="block text-xs font-semibold text-white/80">
                    Phone / WhatsApp Number *
                  </label>
                  <input
                    id="cust-client-phone"
                    type="tel"
                    required
                    value={clientPhone}
                    onChange={(e) => setClientPhone(e.target.value)}
                    placeholder="+880 1XXX-XXXXXX or +1 ..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#050814] border border-white/15 text-sm text-white placeholder-white/40 focus:outline-none focus:border-[#164BFF]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="cust-contact-pref" className="block text-xs font-semibold text-white/80">
                    Contact Preference *
                  </label>
                  <select
                    id="cust-contact-pref"
                    value={contactPreference}
                    onChange={(e) => setContactPreference(e.target.value as ContactPreference)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#050814] border border-white/15 text-sm text-white focus:outline-none focus:border-[#164BFF]"
                  >
                    {CONTACT_PREFERENCES.map((pref) => (
                      <option key={pref} value={pref}>
                        {pref}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="cust-company" className="block text-xs font-semibold text-white/80">
                    Company / Brand (Optional)
                  </label>
                  <input
                    id="cust-company"
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Company or organization"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#050814] border border-white/15 text-sm text-white placeholder-white/40 focus:outline-none focus:border-[#164BFF]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="cust-country" className="block text-xs font-semibold text-white/80">
                    Country (Optional)
                  </label>
                  <input
                    id="cust-country"
                    type="text"
                    value={clientCountry}
                    onChange={(e) => setClientCountry(e.target.value)}
                    placeholder="e.g. United States, UK, Bangladesh"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#050814] border border-white/15 text-sm text-white placeholder-white/40 focus:outline-none focus:border-[#164BFF]"
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <label htmlFor="cust-specialist" className="block text-xs font-semibold text-white/80">
                    <span className="inline-flex items-center gap-1">
                      <User className="w-3.5 h-3.5 text-[#B7FF00]" />
                      <span>Preferred Specialist (Optional)</span>
                    </span>
                  </label>
                  <select
                    id="cust-specialist"
                    value={preferredSpecialistId}
                    onChange={(e) => setPreferredSpecialistId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#050814] border border-white/15 text-sm text-white focus:outline-none focus:border-[#164BFF]"
                  >
                    <option value="">Auto-Assign Best Specialist</option>
                    {selectableSpecialists.map((member) => (
                      <option key={member.id} value={member.id}>
                        {member.full_name} — {member.department}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="cust-extra-msg" className="block text-xs font-semibold text-white/80">
                  Additional Instructions (Optional)
                </label>
                <textarea
                  id="cust-extra-msg"
                  rows={2}
                  value={additionalMessage}
                  onChange={(e) => setAdditionalMessage(e.target.value)}
                  placeholder="Any scheduling preferences, NDA notes, or extra context..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#050814] border border-white/15 text-sm text-white placeholder-white/40 focus:outline-none focus:border-[#164BFF]"
                />
              </div>

              {/* Private Reference File Upload */}
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-white/80">
                  Reference File Upload (Optional · Private Storage · Max 10 MB)
                </span>
                <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#050814] border border-dashed border-[#164BFF]/60">
                  <label
                    htmlFor="cust-ref-file"
                    className="inline-flex items-center gap-2 text-xs font-semibold text-white/85 hover:text-[#B7FF00] cursor-pointer truncate"
                  >
                    <Paperclip className="w-4 h-4 text-[#B7FF00] shrink-0" />
                    <span className="truncate">
                      {referenceFile
                        ? `${referenceFile.name} (${(referenceFile.size / 1024).toFixed(0)} KB)`
                        : 'Upload PDF, ZIP, PNG, JPG, WEBP, or DOCX brief'}
                    </span>
                    <input
                      id="cust-ref-file"
                      type="file"
                      onChange={handleFileChange}
                      className="sr-only"
                    />
                  </label>
                  {referenceFile && (
                    <button
                      type="button"
                      onClick={() => setReferenceFile(null)}
                      className="text-xs text-red-300 hover:underline shrink-0 cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
                {uploadStatusText && (
                  <p className="text-xs font-mono text-[#B7FF00] pt-1">{uploadStatusText}</p>
                )}
              </div>

              <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs sm:text-sm font-semibold cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back to Scope</span>
                </button>
                <button
                  type="button"
                  onClick={handleGoToStep3}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#B7FF00] hover:bg-[#C8FF33] text-[#050814] text-xs sm:text-sm font-extrabold cursor-pointer"
                >
                  <span>Review Summary</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            /* STEP 3: CLEAR SUMMARY BEFORE SUBMISSION */
            <div className="space-y-6">
              <div className="rounded-2xl bg-[#050814] border border-white/12 p-5 sm:p-6 space-y-4">
                <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#B7FF00]">
                  <FileText className="w-4 h-4" />
                  <span>CUSTOMIZATION SUMMARY — VERIFY BEFORE SUBMITTING</span>
                </div>

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm">
                  <div>
                    <dt className="text-white/50 font-mono text-[11px]">Selected Project</dt>
                    <dd className="font-bold text-white mt-0.5">{selectedProject.name}</dd>
                  </div>
                  <div>
                    <dt className="text-white/50 font-mono text-[11px]">Project Type</dt>
                    <dd className="font-bold text-white mt-0.5">{projectType}</dd>
                  </div>
                  <div>
                    <dt className="text-white/50 font-mono text-[11px]">Budget Range</dt>
                    <dd className="font-bold text-[#B7FF00] mt-0.5">{budgetRange}</dd>
                  </div>
                  <div>
                    <dt className="text-white/50 font-mono text-[11px]">Preferred Deadline</dt>
                    <dd className="font-bold text-white mt-0.5">{expectedTimeline}</dd>
                  </div>
                  <div>
                    <dt className="text-white/50 font-mono text-[11px]">Preferred Specialist</dt>
                    <dd className="text-white/90 mt-0.5">
                      {selectedSpecialist ? selectedSpecialist.full_name : 'Auto-Assign Best Specialist'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-white/50 font-mono text-[11px]">Contact Method</dt>
                    <dd className="text-white/90 mt-0.5">
                      {clientName} · {contactPreference} ({clientPhone})
                    </dd>
                  </div>
                </dl>

                {desiredFeatures.length > 0 && (
                  <div className="pt-3 border-t border-white/10">
                    <p className="text-[11px] font-mono text-white/50 mb-1.5">Desired Features</p>
                    <p className="text-xs sm:text-sm text-white/90">{desiredFeatures.join(' · ')}</p>
                  </div>
                )}

                {preferredTechs.length > 0 && (
                  <div className="pt-3 border-t border-white/10">
                    <p className="text-[11px] font-mono text-white/50 mb-1.5">
                      Preferred Technologies
                    </p>
                    <p className="text-xs sm:text-sm text-white/90">{preferredTechs.join(' · ')}</p>
                  </div>
                )}

                <div className="pt-3 border-t border-white/10 space-y-2">
                  <p className="text-[11px] font-mono text-white/50">Requirements Description</p>
                  <p className="text-xs sm:text-sm text-white/85 whitespace-pre-wrap leading-relaxed">
                    {requirementsNotes}
                  </p>
                  {requiredModifications.trim() && (
                    <p className="text-xs text-white/75">
                      <strong>Modifications:</strong> {requiredModifications}
                    </p>
                  )}
                  {additionalFunctionality.trim() && (
                    <p className="text-xs text-white/75">
                      <strong>Additional Functionality:</strong> {additionalFunctionality}
                    </p>
                  )}
                  {referenceUrl.trim() && (
                    <p className="text-xs text-white/75">
                      <strong>Reference URL:</strong> {referenceUrl}
                    </p>
                  )}
                  {referenceFile && (
                    <p className="text-xs text-[#B7FF00]">
                      <strong>Private Attachment:</strong> {referenceFile.name}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs sm:text-sm font-semibold cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Edit Details</span>
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSubmitFinal()}
                  data-testid="submit-customization-request-btn"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#B7FF00] hover:bg-[#C8FF33] disabled:opacity-50 text-[#050814] text-xs sm:text-sm font-extrabold cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>{submitting ? 'Submitting Request...' : 'Submit Customization Request'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
