import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ShoppingBag,
  FolderGit2,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  ArrowRight,
  Copy,
  FileText,
  Layers,
  Beaker,
  Calendar,
  Clock,
  Video,
  User,
  Info,
  ClipboardCheck,
  KeyRound,
  Paperclip,
  SlidersHorizontal,
} from 'lucide-react';
import { validateUploadFileSecurity } from '../utils/storageHelper';
import { useSite } from '../context/SiteContext';
import {
  inspectAttachmentFileClient,
  submitGuestClientRequest,
  uploadGuestReferenceAttachment,
  type UploadedGuestAttachment,
  type GuestSubmitSuccessResponse,
} from '../lib/guestOrderService';
import {
  CONTACT_PREFERENCES,
  type ContactPreference,
  type GuestRequestType,
} from '../utils/guestOrderSystem';
import {
  resolvePublicTeamDisplay,
  resolveTeamMemberAvatarUrl,
} from '../utils/agencyUpgrade';
import { OptimizedImage } from '../components/OptimizedImage';
import { SpecialistDirectorySection } from '../components/booking/SpecialistDirectorySection';
import { SpecialistProfileModal } from '../components/booking/SpecialistProfileModal';
import { BASELINE_CONTACT_FORM_SETTINGS } from '../data/baselineShowcase';
import {
  CUSTOM_BUDGET_OPTION_LABEL,
  resolveOrderScopeOptions,
  resolveOrderBudgetOptions,
  buildBudgetClaritySummary,
} from '../utils/orderBudget';
import {
  calculateSecureCampaignDiscount,
  filterActivePublishedCampaigns,
  formatDiscountBadgeLabel,
  parseStartingPriceAmount,
} from '../utils/promoCampaigns';
import {
  extractDynamicServiceCategories,
  getSpecialistRelevantProjects,
} from '../utils/specialistDirectory';
import type { TeamMember } from '../types/database';
import { useOnlineStatus } from '../hooks/usePWA';
import {
  requireOnlineForAction,
  sanitizeOfflineOrderDraft,
} from '../utils/pwaHelpers';
import { resolveWebsiteContent } from '../utils/websiteContentConfig';

interface OrderBookingPageProps {
  onNavigate: (path: string) => void;
  initialMode?: 'order' | 'book' | 'custom';
}

const SESSION_ORDERS_KEY = 'nitrox_session_client_orders_v1';
const OFFLINE_DRAFT_KEY = 'nitrox_offline_order_draft_v1';
const MAX_REFERENCE_FILE_BYTES = 10 * 1024 * 1024; // 10 MB per file

const CONSULTATION_TYPES = [
  'Architecture & Technical Discovery (45 min)',
  '3D / Game / UI-UX Creative Review (45 min)',
  'Digital Marketing & Brand Identity Strategy (30 min)',
  'Project Roadmap & Cybersecurity Audit (45 min)',
  'Full Project Scope & Quotation Consultation (60 min)',
];

const TIME_SLOTS = [
  '10:00 AM – 11:00 AM (UTC+6)',
  '02:00 PM – 03:00 PM (UTC+6)',
  '05:00 PM – 06:00 PM (UTC+6)',
  '08:00 PM – 09:00 PM (UTC+6 / EU & US Overlap)',
];

export function OrderBookingPage({
  onNavigate,
  initialMode,
}: OrderBookingPageProps) {
  const {
    services,
    solutions,
    projects,
    demoProjects,
    teamMembers,
    sectionMedia,
    settings,
    promotionalCampaigns,
    serverClockOffsetMs,
    initialLoading,
    dataError,
    refreshBundle,
  } = useSite();
  const isOnline = useOnlineStatus();

  const { publishedMembers } = useMemo(
    () => resolvePublicTeamDisplay(teamMembers),
    [teamMembers]
  );

  const bookingFormRef = useRef<HTMLDivElement | null>(null);

  // Active Mode: 'order' (Order a Service), 'book' (Book a Specialist), or 'custom' (Custom Project Request)
  const [activeMode, setActiveMode] = useState<'order' | 'book' | 'custom'>(() => {
    if (initialMode) return initialMode;
    if (typeof window !== 'undefined') {
      const p = window.location.pathname.toLowerCase();
      const q = new URLSearchParams(window.location.search).get('mode');
      if (p === '/custom-project' || q === 'custom') return 'custom';
      if (p === '/book' || q === 'book') return 'book';
    }
    return 'order';
  });

  useEffect(() => {
    if (initialMode) {
      setActiveMode(initialMode);
    }
  }, [initialMode]);

  useEffect(() => {
    const syncFromUrl = () => {
      if (typeof window === 'undefined') return;
      const p = window.location.pathname.toLowerCase();
      const q = new URLSearchParams(window.location.search).get('mode');
      if (p === '/custom-project' || q === 'custom') {
        setActiveMode('custom');
      } else if (p === '/book' || q === 'book') {
        setActiveMode('book');
      } else if (q === 'order' || p === '/order') {
        setActiveMode('order');
      }
    };
    window.addEventListener('popstate', syncFromUrl);
    return () => window.removeEventListener('popstate', syncFromUrl);
  }, []);

  const scopeOptions = useMemo(
    () => resolveOrderScopeOptions(settings.contact_form_settings),
    [settings.contact_form_settings]
  );

  const budgetRanges = useMemo(() => {
    const custom = settings.contact_form_settings?.budget_options;
    const configured =
      custom && custom.length > 0
        ? custom
        : BASELINE_CONTACT_FORM_SETTINGS.budget_options;
    return resolveOrderBudgetOptions(configured);
  }, [settings.contact_form_settings]);

  const timelineRanges = useMemo(() => {
    const custom = settings.contact_form_settings?.timeline_options;
    return custom && custom.length > 0
      ? custom
      : BASELINE_CONTACT_FORM_SETTINGS.timeline_options;
  }, [settings.contact_form_settings]);

  const publishedServices = useMemo(
    () =>
      services
        .filter((s) => s.is_published)
        .sort((a, b) => a.display_order - b.display_order),
    [services]
  );

  const dynamicServiceCategories = useMemo(
    () => extractDynamicServiceCategories(publishedServices),
    [publishedServices]
  );

  const publishedProjects = useMemo(
    () => projects.filter((p) => p.is_published),
    [projects]
  );

  const publishedDemos = useMemo(
    () => demoProjects.filter((d) => d.is_published),
    [demoProjects]
  );

  // Order a Service state
  const [selectedServiceCategory, setSelectedServiceCategory] =
    useState<string>('All Categories');
  const [selectedServiceName, setSelectedServiceName] = useState<string>('');
  const [referenceMode, setReferenceMode] = useState<'none' | 'similar' | 'demo'>('none');
  const [selectedSimilarSlug, setSelectedSimilarSlug] = useState<string>('');
  const [selectedDemoSlug, setSelectedDemoSlug] = useState<string>('');
  const [selectedSpecialistKey, setSelectedSpecialistKey] = useState<string>('auto');
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('campaign') || '';
  });

  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientCountry, setClientCountry] = useState('');
  const [contactPreference, setContactPreference] = useState<ContactPreference>('Email');
  const [companyName, setCompanyName] = useState('');
  const [projectTitle, setProjectTitle] = useState('');
  const [projectDetails, setProjectDetails] = useState('');
  const [requiredFeaturesText, setRequiredFeaturesText] = useState('');
  const [scopeLabel, setScopeLabel] = useState(scopeOptions[0]);
  const [budgetRange, setBudgetRange] = useState(budgetRanges[1] || budgetRanges[0]);
  const [customBudgetText, setCustomBudgetText] = useState('');
  const [deadlineLabel, setDeadlineLabel] = useState(timelineRanges[1] || timelineRanges[0]);
  const [additionalRequirements, setAdditionalRequirements] = useState('');
  const [quotationRequested, setQuotationRequested] = useState(true);
  const [referenceFiles, setReferenceFiles] = useState<File[]>([]);

  // Book a Specialist state (Specialist strictly optional; defaults to first published or Auto-Assign)
  const [bookingSpecialistId, setBookingSpecialistId] = useState<string>(
    () => publishedMembers[0]?.id || 'auto'
  );
  const [profileModalMember, setProfileModalMember] = useState<TeamMember | null>(null);

  const todayIso = useMemo(() => new Date().toISOString().split('T')[0], []);
  const [bookingDate, setBookingDate] = useState<string>(() => {
    const tomorrow = new Date(Date.now() + 86400000);
    return tomorrow.toISOString().split('T')[0];
  });
  const [bookingTimeSlot, setBookingTimeSlot] = useState<string>(TIME_SLOTS[1]);
  const [consultationType, setConsultationType] = useState<string>(CONSULTATION_TYPES[0]);
  const [bookingSummary, setBookingSummary] = useState<string>('');

  const [submitting, setSubmitting] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState<string | null>(null);
  const orderSubmittingRef = useRef(false);
  const uploadedAttachmentsCacheRef = useRef<Map<string, UploadedGuestAttachment>>(new Map());
  const [reviewStepOpen, setReviewStepOpen] = useState(false);
  const [lastSubmitSignature, setLastSubmitSignature] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [attachmentFailureInfo, setAttachmentFailureInfo] = useState<{
    failedFileName: string;
    message: string;
  } | null>(null);

  const [createdRequest, setCreatedRequest] = useState<
    (GuestSubmitSuccessResponse & {
      title: string;
      serviceLabel: string;
      specialistLabel: string;
    }) | null
  >(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);

  const filteredCategoryServices = useMemo(() => {
    if (selectedServiceCategory === 'All Categories') return publishedServices;
    const subset = publishedServices.filter(
      (s) => s.category_label === selectedServiceCategory
    );
    return subset.length > 0 ? subset : publishedServices;
  }, [publishedServices, selectedServiceCategory]);

  // Pre-fill from URL parameters
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const modeParam = params.get('mode');
    const srvParam = params.get('service');
    const projParam = params.get('project');
    const demoParam = params.get('demo');
    const specParam = params.get('specialist');
    const featuresParam = params.get('features');
    const addonsParam = params.get('addons');
    const notesParam = params.get('notes');
    const campaignParam = params.get('campaign');

    if (campaignParam) {
      setSelectedCampaignId(campaignParam);
    }

    if (modeParam === 'book' || window.location.pathname.toLowerCase() === '/book') {
      setActiveMode('book');
    } else if (modeParam === 'order') {
      setActiveMode('order');
    }

    if (srvParam) {
      const matchedService = publishedServices.find(
        (s) =>
          s.slug.toLowerCase() === srvParam.toLowerCase() ||
          s.name.toLowerCase() === srvParam.toLowerCase()
      );
      setSelectedServiceName(matchedService ? matchedService.name : srvParam);
    } else if (publishedServices.length > 0 && !selectedServiceName) {
      setSelectedServiceName(publishedServices[0].name);
    }

    if (projParam) {
      setReferenceMode('similar');
      setSelectedSimilarSlug(projParam);
    } else if (demoParam) {
      setReferenceMode('demo');
      setSelectedDemoSlug(demoParam);
    }

    if (featuresParam || addonsParam || notesParam) {
      const customLines: string[] = [];
      if (featuresParam) customLines.push(`Required Features: ${featuresParam}`);
      if (addonsParam) customLines.push(`Selected Add-Ons: ${addonsParam}`);
      if (notesParam) customLines.push(`Custom Requirements: ${notesParam}`);
      setProjectDetails((prev) => (prev ? prev : customLines.join('\n')));
    }

    if (specParam) {
      const match = publishedMembers.find(
        (m) =>
          m.id === specParam ||
          m.specialist_slug?.toLowerCase() === specParam.toLowerCase() ||
          m.full_name.toLowerCase().includes(specParam.toLowerCase())
      );
      if (match) {
        setSelectedSpecialistKey(match.id);
        setBookingSpecialistId(match.id);
      }
    }
  }, [publishedServices, publishedMembers, selectedServiceName]);

  const selectedServiceRecord = useMemo(
    () =>
      publishedServices.find(
        (s) => s.name.toLowerCase() === selectedServiceName.toLowerCase()
      ) || null,
    [publishedServices, selectedServiceName]
  );

  const budgetClarity = useMemo(
    () =>
      buildBudgetClaritySummary({
        selectedService: selectedServiceRecord,
        scopeLabel,
        selectedBudgetOption: budgetRange,
        customBudgetValue: customBudgetText,
        timelineLabel: deadlineLabel,
        quotationRequested,
      }),
    [
      selectedServiceRecord,
      scopeLabel,
      budgetRange,
      customBudgetText,
      deadlineLabel,
      quotationRequested,
    ]
  );

  const activeSpecialist = useMemo(() => {
    if (activeMode === 'book') {
      return (
        publishedMembers.find((m) => m.id === bookingSpecialistId) ||
        publishedMembers[0] ||
        null
      );
    }
    if (selectedSpecialistKey === 'auto') return null;
    return publishedMembers.find((m) => m.id === selectedSpecialistKey) || null;
  }, [activeMode, bookingSpecialistId, publishedMembers, selectedSpecialistKey]);

  const activeSpecialistProjects = useMemo(
    () =>
      activeSpecialist
        ? getSpecialistRelevantProjects(activeSpecialist, publishedProjects)
        : [],
    [activeSpecialist, publishedProjects]
  );

  const selectedSimilarProject = useMemo(
    () => publishedProjects.find((p) => p.slug === selectedSimilarSlug) || null,
    [publishedProjects, selectedSimilarSlug]
  );

  const selectedDemoProject = useMemo(
    () =>
      publishedDemos.find(
        (d) => d.slug === selectedDemoSlug || d.title === selectedDemoSlug
      ) || null,
    [publishedDemos, selectedDemoSlug]
  );

  const liveActiveCampaigns = useMemo(
    () =>
      filterActivePublishedCampaigns(
        promotionalCampaigns,
        Date.now() + serverClockOffsetMs
      ),
    [promotionalCampaigns, serverClockOffsetMs]
  );

  const activeSelectedCampaign = useMemo(() => {
    if (!selectedCampaignId) return null;
    return liveActiveCampaigns.find((c) => c.id === selectedCampaignId) || null;
  }, [liveActiveCampaigns, selectedCampaignId]);

  const parsedStartingPrice = useMemo(
    () => parseStartingPriceAmount(selectedServiceRecord?.starting_price),
    [selectedServiceRecord]
  );

  const appliedCampaignDiscount = useMemo(() => {
    if (!activeSelectedCampaign) return null;
    return calculateSecureCampaignDiscount({
      campaign: activeSelectedCampaign,
      baseAmount: parsedStartingPrice ?? 100,
      serviceId: selectedServiceRecord?.id || null,
      serviceSlug: selectedServiceRecord?.slug || null,
      serviceName: selectedServiceRecord?.name || selectedServiceName || null,
      projectId: selectedSimilarProject?.id || selectedDemoProject?.id || null,
      projectSlug: selectedSimilarProject?.slug || selectedDemoProject?.slug || null,
      projectTitle: selectedSimilarProject?.name || selectedDemoProject?.title || null,
      serverNowMs: Date.now() + serverClockOffsetMs,
    });
  }, [
    activeSelectedCampaign,
    parsedStartingPrice,
    selectedServiceRecord,
    selectedServiceName,
    selectedSimilarProject,
    selectedDemoProject,
    serverClockOffsetMs,
  ]);

  const scrollToBookingForm = () => {
    if (typeof window === 'undefined' || !bookingFormRef.current) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    bookingFormRef.current.scrollIntoView({
      behavior: reduced ? 'auto' : 'smooth',
      block: 'start',
    });
  };

  const handleSelectSpecialistForBooking = (member: TeamMember) => {
    setBookingSpecialistId(member.id);
    setActiveMode('book');
    setErrorMsg(null);
    window.setTimeout(scrollToBookingForm, 40);
  };

  const handleOrderWithSpecialist = (member: TeamMember) => {
    setSelectedSpecialistKey(member.id);
    setActiveMode('order');
    setErrorMsg(null);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    setAttachmentFailureInfo(null);
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const acceptedFiles: File[] = [];
    for (const f of files) {
      const secCheck = validateUploadFileSecurity(f.name, f.type, true);
      if (!secCheck.valid) {
        setErrorMsg(
          secCheck.error || `File "${f.name}" is not a permitted attachment type.`
        );
        return;
      }
      if (f.size > MAX_REFERENCE_FILE_BYTES) {
        setErrorMsg(
          `File "${f.name}" exceeds the 10 MB maximum upload limit. Please attach files under 10 MB.`
        );
        return;
      }
      const deepCheck = await inspectAttachmentFileClient(f);
      if (!deepCheck.ok) {
        setErrorMsg(`File "${f.name}" rejected: ${deepCheck.error}`);
        return;
      }
      acceptedFiles.push(f);
    }

    if (acceptedFiles.length > 0) {
      setReferenceFiles((prev) => [...prev, ...acceptedFiles].slice(0, 4));
    }
  };

  const removeFileAt = (idx: number) => {
    setAttachmentFailureInfo(null);
    setReferenceFiles((prev) => {
      const removed = prev[idx];
      if (removed) {
        uploadedAttachmentsCacheRef.current.delete(
          `${removed.name}:${removed.size}:${removed.lastModified}`
        );
      }
      return prev.filter((_, i) => i !== idx);
    });
  };

  const handleOpenOrderReview = () => {
    setErrorMsg(null);
    if (
      !clientName.trim() ||
      !clientEmail.trim() ||
      !clientPhone.trim() ||
      !projectDetails.trim()
    ) {
      setErrorMsg(
        'Please complete Full Name, Email Address, Phone / WhatsApp, and Project Description before reviewing.'
      );
      return;
    }
    setReviewStepOpen(true);
  };

  const executeOrderSubmission = async (skipAttachments = false) => {
    setErrorMsg(null);
    setAttachmentFailureInfo(null);

    const onlineCheck = requireOnlineForAction(isOnline, 'submit your service order');
    if (!onlineCheck.allowed) {
      try {
        localStorage.setItem(
          OFFLINE_DRAFT_KEY,
          JSON.stringify(
            sanitizeOfflineOrderDraft({
              clientName,
              clientEmail,
              clientPhone,
              clientCountry,
              companyName,
              projectTitle,
              projectDetails,
              selectedServiceName,
            })
          )
        );
      } catch {
        // Ignore storage quota errors
      }
      setErrorMsg(onlineCheck.message);
      return;
    }

    if (
      !clientName.trim() ||
      !clientEmail.trim() ||
      !clientPhone.trim() ||
      projectDetails.trim().length < 15
    ) {
      setErrorMsg(
        'Please complete Full Name, valid Email Address, Phone / WhatsApp Number, and Project Description (min 15 characters).'
      );
      return;
    }

    const reqType: GuestRequestType = activeMode === 'custom' ? 'custom_project' : 'service_order';
    const signature = `${reqType}:${clientEmail.trim().toLowerCase()}:${selectedServiceName}:${projectTitle.trim()}`;
    if (orderSubmittingRef.current || submitting || signature === lastSubmitSignature) {
      return;
    }

    orderSubmittingRef.current = true;
    setSubmitting(true);

    try {
      const uploadedRefs: UploadedGuestAttachment[] = [];
      if (!skipAttachments && referenceFiles.length > 0) {
        for (let idx = 0; idx < referenceFiles.length; idx += 1) {
          const file = referenceFiles[idx];
          const cacheKey = `${file.name}:${file.size}:${file.lastModified}`;
          const cached = uploadedAttachmentsCacheRef.current.get(cacheKey);
          if (cached) {
            uploadedRefs.push(cached);
            continue;
          }
          setUploadProgressText(
            `Uploading attachment ${idx + 1} of ${referenceFiles.length}: ${file.name}...`
          );
          const up = await uploadGuestReferenceAttachment(file);
          if (!up.ok) {
            setAttachmentFailureInfo({
              failedFileName: file.name,
              message: up.error,
            });
            setErrorMsg(
              `Private attachment upload failed for "${file.name}": ${up.error}`
            );
            setUploadProgressText(null);
            orderSubmittingRef.current = false;
            setSubmitting(false);
            return;
          }
          uploadedAttachmentsCacheRef.current.set(cacheKey, up.attachment);
          uploadedRefs.push(up.attachment);
        }
        setUploadProgressText(null);
      }

      const parsedFeatures = requiredFeaturesText
        .split(/[\n,]/)
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await submitGuestClientRequest(
        {
          fullName: clientName.trim(),
          email: clientEmail.trim(),
          phone: clientPhone.trim(),
          whatsappNumber: clientPhone.trim(),
          country: clientCountry.trim() || null,
          requestType: reqType,
          projectDescription: projectDetails.trim(),
          contactPreference,
          companyName: companyName.trim() || undefined,
          serviceId: selectedServiceRecord?.id || null,
          serviceCategory:
            activeMode === 'custom'
              ? selectedServiceName || 'Custom Project Engineering'
              : selectedServiceName || 'Custom Agency Engagement',
          specialistId: activeSpecialist?.id || null,
          specialistName: activeSpecialist?.full_name || 'Auto-Assign Best Specialist',
          projectId:
            referenceMode === 'similar'
              ? selectedSimilarProject?.id || null
              : referenceMode === 'demo'
                ? selectedDemoProject?.id || null
                : null,
          projectTitle:
            projectTitle.trim() ||
            selectedServiceName ||
            (activeMode === 'custom' ? 'Custom NITROX Project' : 'Service Order'),
          budgetRange: budgetClarity.effectiveBudgetLabel,
          preferredDeadline: deadlineLabel,
          requiredFeatures: parsedFeatures,
          additionalInstructions: additionalRequirements.trim() || null,
          sourcePage: window.location.pathname || '/order',
        },
        uploadedRefs
      );

      if (!res.ok) {
        setErrorMsg(res.error);
        return;
      }

      setLastSubmitSignature(signature);
      setReviewStepOpen(false);
      setAttachmentFailureInfo(null);
      setCreatedRequest({
        ...res,
        title: projectTitle.trim() || selectedServiceName || 'Custom Project',
        serviceLabel: selectedServiceName || 'Custom Agency Engagement',
        specialistLabel: activeSpecialist?.full_name || 'Auto-Assigned Department Specialist',
      });
    } finally {
      orderSubmittingRef.current = false;
      setUploadProgressText(null);
      setSubmitting(false);
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeOrderSubmission(false);
  };

  const handleSubmitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const onlineCheck = requireOnlineForAction(isOnline, 'book a specialist consultation');
    if (!onlineCheck.allowed) {
      setErrorMsg(onlineCheck.message);
      return;
    }

    if (
      !clientName.trim() ||
      !clientEmail.trim() ||
      !clientPhone.trim() ||
      bookingSummary.trim().length < 15
    ) {
      setErrorMsg(
        'Please complete Full Name, Email Address, Phone / WhatsApp Number, and Requirements / Agenda (min 15 characters).'
      );
      return;
    }

    const chosenSpec =
      bookingSpecialistId === 'auto'
        ? null
        : publishedMembers.find((m) => m.id === bookingSpecialistId) || null;

    const signature = `book:${clientEmail.trim().toLowerCase()}:${chosenSpec?.id || 'auto'}:${bookingDate}:${bookingTimeSlot}`;
    if (submitting || signature === lastSubmitSignature) {
      return;
    }

    setSubmitting(true);

    const res = await submitGuestClientRequest({
      fullName: clientName.trim(),
      email: clientEmail.trim(),
      phone: clientPhone.trim(),
      whatsappNumber: clientPhone.trim(),
      country: clientCountry.trim() || null,
      requestType: 'specialist_booking',
      projectDescription: bookingSummary.trim(),
      contactPreference,
      companyName: companyName.trim() || undefined,
      serviceCategory: chosenSpec?.department || 'Specialist Consultation',
      specialistId: chosenSpec?.id || null,
      specialistName: chosenSpec?.full_name || 'Auto-Assign Best Specialist',
      projectTitle: `${consultationType} — ${chosenSpec?.full_name || 'NITROX Specialist'}`,
      budgetRange: budgetRange || 'To Be Discussed',
      preferredDeadline: bookingDate,
      preferredTimeSlot: bookingTimeSlot,
      consultationType,
      sourcePage: window.location.pathname || '/book',
    });

    setSubmitting(false);

    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }

    setLastSubmitSignature(signature);
    setCreatedRequest({
      ...res,
      title: `${consultationType} (${bookingDate})`,
      serviceLabel: chosenSpec?.department || '1-on-1 Consultation',
      specialistLabel: chosenSpec?.full_name || 'Auto-Assigned Department Specialist',
    });
  };

  const fieldInputClass =
    'w-full px-3.5 py-2.5 rounded-xl bg-[#FFFFFF] border border-[#050814]/14 text-sm text-[#050814] placeholder-[#94A3B8] focus:outline-none focus:border-[#164BFF] focus:ring-2 focus:ring-[#164BFF]/12 transition-colors';

  const fieldLabelClass = 'block text-xs font-semibold text-[#334155] mb-1.5';

  const activeSpecialistAvatar = activeSpecialist
    ? resolveTeamMemberAvatarUrl(activeSpecialist, sectionMedia)
    : null;

  const orderContent = resolveWebsiteContent(settings);

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#050814] pb-16">
      {/* Clean Deep Navy Header Band */}
      <section className="bg-[#050814] text-white border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-9 sm:py-12 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
            <div className="space-y-2.5 max-w-2xl">
              <p className="text-xs font-medium text-[#B7FF00]">
                NITROX Technology · No Account Required
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white leading-tight text-balance">
                {orderContent.order_page_title}
              </h1>
              <p className="text-sm sm:text-base text-white/75 leading-relaxed">
                {orderContent.order_page_subtitle}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('/track')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/8 hover:bg-white/14 border border-white/15 text-xs sm:text-sm font-semibold text-white transition-colors self-start lg:self-end whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ClipboardCheck className="w-4 h-4 text-[#B7FF00]" />
              <span>Track Existing Request</span>
            </button>
          </div>

          {/* Primary Three-Option Mode Switcher */}
          <div
            role="tablist"
            aria-label="Booking workflow mode"
            className="grid grid-cols-1 md:grid-cols-3 gap-3 max-w-5xl"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeMode === 'order'}
              data-testid="tab-order-service"
              onClick={() => {
                setActiveMode('order');
                setCreatedRequest(null);
                setErrorMsg(null);
              }}
              className={`p-4 rounded-xl border text-left transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                activeMode === 'order'
                  ? 'bg-[#FFFFFF] text-[#050814] border-[#FFFFFF]'
                  : 'bg-white/[0.04] text-white border-white/15 hover:border-[#B7FF00]/60'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                    activeMode === 'order'
                      ? 'bg-[#164BFF] text-white'
                      : 'bg-white/10 text-[#B7FF00]'
                  }`}
                >
                  <ShoppingBag className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="font-display text-sm sm:text-base font-bold truncate">
                    1. Order a Service
                  </p>
                  <p
                    className={`text-xs truncate ${
                      activeMode === 'order' ? 'text-[#475569]' : 'text-white/65'
                    }`}
                  >
                    Standard service scope &amp; quote
                  </p>
                </div>
              </div>
              <ArrowRight
                className={`w-4 h-4 shrink-0 ${
                  activeMode === 'order' ? 'text-[#164BFF]' : 'text-white/50'
                }`}
              />
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeMode === 'book'}
              data-testid="tab-book-specialist"
              onClick={() => {
                setActiveMode('book');
                setCreatedRequest(null);
                setErrorMsg(null);
              }}
              className={`p-4 rounded-xl border text-left transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                activeMode === 'book'
                  ? 'bg-[#FFFFFF] text-[#050814] border-[#FFFFFF]'
                  : 'bg-white/[0.04] text-white border-white/15 hover:border-[#B7FF00]/60'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                    activeMode === 'book'
                      ? 'bg-[#164BFF] text-white'
                      : 'bg-white/10 text-[#B7FF00]'
                  }`}
                >
                  <Calendar className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="font-display text-sm sm:text-base font-bold truncate">
                    2. Book a Specialist
                  </p>
                  <p
                    className={`text-xs truncate ${
                      activeMode === 'book' ? 'text-[#475569]' : 'text-white/65'
                    }`}
                  >
                    1-on-1 discovery &amp; advisory
                  </p>
                </div>
              </div>
              <ArrowRight
                className={`w-4 h-4 shrink-0 ${
                  activeMode === 'book' ? 'text-[#164BFF]' : 'text-white/50'
                }`}
              />
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeMode === 'custom'}
              data-testid="tab-custom-project"
              onClick={() => {
                setActiveMode('custom');
                setCreatedRequest(null);
                setErrorMsg(null);
              }}
              className={`p-4 rounded-xl border text-left transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                activeMode === 'custom'
                  ? 'bg-[#FFFFFF] text-[#050814] border-[#FFFFFF]'
                  : 'bg-white/[0.04] text-white border-white/15 hover:border-[#B7FF00]/60'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                    activeMode === 'custom'
                      ? 'bg-[#164BFF] text-white'
                      : 'bg-white/10 text-[#B7FF00]'
                  }`}
                >
                  <SlidersHorizontal className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="font-display text-sm sm:text-base font-bold truncate">
                    3. Custom Project
                  </p>
                  <p
                    className={`text-xs truncate ${
                      activeMode === 'custom' ? 'text-[#475569]' : 'text-white/65'
                    }`}
                  >
                    Tailored build &amp; custom features
                  </p>
                </div>
              </div>
              <ArrowRight
                className={`w-4 h-4 shrink-0 ${
                  activeMode === 'custom' ? 'text-[#164BFF]' : 'text-white/50'
                }`}
              />
            </button>
          </div>
        </div>
      </section>

      {/* Main Workspace */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-10">
        {createdRequest ? (
          /* Unified Guest Request Confirmation Card with Reference Code & One-Time Tracking Secret */
          <div
            data-testid="order-confirmation-card"
            className="bg-[#FFFFFF] border border-[#050814]/12 rounded-2xl p-6 sm:p-9 max-w-2xl mx-auto shadow-sm space-y-6"
          >
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-[#B7FF00] text-[#050814] flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[#164BFF]">
                  {createdRequest.requestType === 'specialist_booking'
                    ? 'Specialist Booking Confirmed'
                    : createdRequest.requestType === 'custom_project'
                      ? 'Custom Project Request Received'
                      : 'Service Order Received'}
                </p>
                <h2 className="font-display text-2xl font-bold text-[#050814]">
                  Save Your Reference Code &amp; Tracking Secret
                </h2>
                <p className="text-sm text-[#475569]">
                  {createdRequest.emailNotificationStatus === 'sent'
                    ? 'We also sent a confirmation email with your credentials. Keep your Tracking Secret private—for security it is displayed once here.'
                    : 'Keep both your Reference Code and private Tracking Secret safe now. You will need both to check status, quotations, and deliverables without creating an account.'}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="p-4 rounded-xl bg-[#050814] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-white/65">Reference Code</p>
                  <p
                    data-testid="generated-order-code"
                    className="font-mono text-xl sm:text-2xl font-bold text-[#B7FF00] tracking-wider tabular-nums mt-0.5"
                  >
                    {createdRequest.referenceCode}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(createdRequest.referenceCode);
                    setCopiedCode(true);
                    setTimeout(() => setCopiedCode(false), 2000);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 text-[#B7FF00]" />
                  <span>{copiedCode ? 'Copied Code' : 'Copy Code'}</span>
                </button>
              </div>

              <div className="p-4 rounded-xl bg-[#EEF3FD] border border-[#164BFF]/30 text-[#050814] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-[#164BFF]" />
                    <p className="text-xs font-semibold text-[#164BFF]">
                      Private Tracking Secret (Shown Once — Store Safely)
                    </p>
                  </div>
                  <p
                    data-testid="generated-tracking-secret"
                    className="font-mono text-base sm:text-lg font-bold text-[#050814] tracking-wide mt-0.5 select-all"
                  >
                    {createdRequest.trackingSecret}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(createdRequest.trackingSecret);
                    setCopiedSecret(true);
                    setTimeout(() => setCopiedSecret(false), 2000);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#164BFF] hover:bg-[#0E35C4] text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 text-[#B7FF00]" />
                  <span>{copiedSecret ? 'Copied Secret' : 'Copy Secret'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#050814]/8">
                <p className="text-[#64748B]">Project / Session</p>
                <p className="font-semibold text-[#050814] mt-0.5">{createdRequest.title}</p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#050814]/8">
                <p className="text-[#64748B]">Assigned Specialist</p>
                <p className="font-semibold text-[#164BFF] mt-0.5">
                  {createdRequest.specialistLabel}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#050814]/8">
                <p className="text-[#64748B]">Current Status</p>
                <p className="font-semibold text-[#050814] mt-0.5">
                  {createdRequest.currentStatus}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() =>
                  onNavigate(
                    `/track?code=${encodeURIComponent(createdRequest.referenceCode)}`
                  )
                }
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#B7FF00] hover:bg-[#c5ff33] text-[#050814] text-sm font-bold transition-colors cursor-pointer"
              >
                <span>Track Request Status</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setCreatedRequest(null)}
                className="px-4 py-2.5 rounded-xl border border-[#050814]/15 bg-white hover:bg-[#F7F9FC] text-xs font-semibold text-[#050814] cursor-pointer"
              >
                Submit Another Request
              </button>
            </div>
          </div>
        ) : activeMode === 'order' || activeMode === 'custom' ? (
          /* ================================================================
             OPTION A & C: ORDER A SERVICE / CUSTOM PROJECT REQUEST
             ================================================================ */
          <form
            onSubmit={handleSubmitOrder}
            className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start"
          >
            {/* Left 8 Columns: Streamlined Service Order Form */}
            <div className="lg:col-span-8 bg-[#FFFFFF] border border-[#050814]/10 rounded-2xl shadow-xs divide-y divide-[#050814]/10">
              {/* 1. Service Selection */}
              <div className="p-6 sm:p-7 space-y-5">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-[#164BFF]">01. Service</p>
                  <h2 className="font-display text-xl font-bold text-[#050814]">
                    Select Service &amp; Project Scope
                  </h2>
                </div>

                {/* Dynamic Service Category Filter */}
                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-[#334155]">
                    Service Category
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {dynamicServiceCategories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          setSelectedServiceCategory(cat);
                          const matching =
                            cat === 'All Categories'
                              ? publishedServices
                              : publishedServices.filter(
                                  (s) => s.category_label === cat
                                );
                          if (matching.length > 0) {
                            setSelectedServiceName(matching[0].name);
                          }
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          selectedServiceCategory === cat
                            ? 'bg-[#164BFF] text-white'
                            : 'bg-[#F7F9FC] text-[#475569] hover:text-[#050814] hover:bg-[#EDF2FA]'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Specific Service & Preferred Specialist */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="order-service-select" className={fieldLabelClass}>
                      Service or Solution Package *
                    </label>
                    <select
                      id="order-service-select"
                      value={selectedServiceName}
                      onChange={(e) => setSelectedServiceName(e.target.value)}
                      className={fieldInputClass}
                    >
                      <optgroup label="Agency Services">
                        {filteredCategoryServices.map((s) => (
                          <option key={s.id} value={s.name}>
                            {s.name} ({s.starting_price || 'Request a Quote'})
                          </option>
                        ))}
                      </optgroup>
                      {solutions && solutions.length > 0 && (
                        <optgroup label="Turnkey Business Solutions">
                          {solutions.map((sol) => (
                            <option key={sol.id} value={sol.title}>
                              {sol.title} ({sol.department})
                            </option>
                          ))}
                        </optgroup>
                      )}
                      <option value="Custom Multi-Department Enterprise Project">
                        Custom Multi-Department Enterprise Project
                      </option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="order-specialist-select" className={fieldLabelClass}>
                      Preferred Specialist (Optional)
                    </label>
                    <select
                      id="order-specialist-select"
                      value={selectedSpecialistKey}
                      onChange={(e) => setSelectedSpecialistKey(e.target.value)}
                      className={fieldInputClass}
                    >
                      <option value="auto">
                        Auto-Assign Best Specialist (Recommended)
                      </option>
                      {publishedMembers.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.full_name} — {m.department}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Optional Reference Architecture */}
                <div className="space-y-2.5 pt-1">
                  <span className="block text-xs font-semibold text-[#334155]">
                    Project Starting Point
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {[
                      { id: 'none', label: 'New Custom Build', icon: FileText },
                      { id: 'similar', label: 'Similar Agency Project', icon: Layers },
                      { id: 'demo', label: 'Concept Demo Reference', icon: Beaker },
                    ].map((opt) => {
                      const OptIcon = opt.icon;
                      const active = referenceMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setReferenceMode(opt.id as typeof referenceMode)
                          }
                          className={`p-3 rounded-xl border text-left transition-colors flex items-center gap-2.5 cursor-pointer ${
                            active
                              ? 'bg-[#EEF3FD] border-[#164BFF] text-[#050814]'
                              : 'bg-[#F7F9FC] border-[#050814]/10 text-[#475569] hover:border-[#164BFF]/40'
                          }`}
                        >
                          <OptIcon
                            className={`w-4 h-4 shrink-0 ${
                              active ? 'text-[#164BFF]' : 'text-[#64748B]'
                            }`}
                          />
                          <span className="text-xs font-semibold">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {referenceMode === 'similar' && (
                    <div className="pt-1">
                      <label htmlFor="order-similar-project" className={fieldLabelClass}>
                        Select Similar Agency Project
                      </label>
                      <select
                        id="order-similar-project"
                        value={selectedSimilarSlug}
                        onChange={(e) => setSelectedSimilarSlug(e.target.value)}
                        className={fieldInputClass}
                      >
                        <option value="">-- Choose an Agency Project --</option>
                        {publishedProjects.map((p) => (
                          <option key={p.id} value={p.slug}>
                            {p.name} — {p.category_name || 'Project'}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {referenceMode === 'demo' && (
                    <div className="pt-1">
                      <label htmlFor="order-demo-project" className={fieldLabelClass}>
                        Select Concept Demo Reference
                      </label>
                      <select
                        id="order-demo-project"
                        value={selectedDemoSlug}
                        onChange={(e) => setSelectedDemoSlug(e.target.value)}
                        className={fieldInputClass}
                      >
                        <option value="">-- Choose a Concept Demo --</option>
                        {publishedDemos.map((d) => (
                          <option key={d.id} value={d.slug}>
                            {d.title} ({d.category})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </div>

              {/* 2. Project Description & Files */}
              <div className="p-6 sm:p-7 space-y-4">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-[#164BFF]">
                    02. Project Brief
                  </p>
                  <h2 className="font-display text-xl font-bold text-[#050814]">
                    Description, Requirements &amp; Reference Files
                  </h2>
                </div>

                <div>
                  <label htmlFor="order-project-title" className={fieldLabelClass}>
                    Project Title *
                  </label>
                  <input
                    id="order-project-title"
                    type="text"
                    required
                    value={projectTitle}
                    onChange={(e) => setProjectTitle(e.target.value)}
                    placeholder="e.g. Company Web Platform Redesign & Admin CMS"
                    className={fieldInputClass}
                  />
                </div>

                <div>
                  <label htmlFor="order-project-details" className={fieldLabelClass}>
                    Project Description &amp; Goals *
                  </label>
                  <textarea
                    id="order-project-details"
                    rows={4}
                    required
                    value={projectDetails}
                    onChange={(e) => setProjectDetails(e.target.value)}
                    placeholder="Outline your key features, target users, design direction, or technical requirements..."
                    className={fieldInputClass}
                  />
                </div>

                <div>
                  <label htmlFor="order-required-features" className={fieldLabelClass}>
                    Required Features (Optional, comma or line separated)
                  </label>
                  <input
                    id="order-required-features"
                    type="text"
                    value={requiredFeaturesText}
                    onChange={(e) => setRequiredFeaturesText(e.target.value)}
                    placeholder="e.g. Role Permissions, Payment Integration, Multi-language UI"
                    className={fieldInputClass}
                  />
                </div>

                <div>
                  <label
                    htmlFor="order-additional-requirements"
                    className={fieldLabelClass}
                  >
                    Additional Instructions or Notes (Optional)
                  </label>
                  <textarea
                    id="order-additional-requirements"
                    rows={2}
                    value={additionalRequirements}
                    onChange={(e) => setAdditionalRequirements(e.target.value)}
                    placeholder="Optional integrations, hosting notes, or milestone preferences..."
                    className={fieldInputClass}
                  />
                </div>

                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-[#334155]">
                    Reference Files (Optional · Up to 4 files, max 10 MB each)
                  </span>
                  <label className="flex items-center justify-between px-4 py-3 rounded-xl bg-[#F7F9FC] border border-dashed border-[#050814]/20 hover:border-[#164BFF] text-xs text-[#475569] transition-colors cursor-pointer">
                    <span className="flex items-center gap-2">
                      <Paperclip className="w-4 h-4 text-[#164BFF]" />
                      <span>Attach PDF, DOCX, ZIP, or image wireframes</span>
                    </span>
                    <span className="font-semibold text-[#164BFF]">Browse</span>
                    <input
                      type="file"
                      multiple
                      accept=".pdf,.doc,.docx,.txt,.zip,.png,.jpg,.jpeg,.webp"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>

                  {referenceFiles.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {referenceFiles.map((file, idx) => (
                        <span
                          key={`${file.name}-${idx}`}
                          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#F7F9FC] border border-[#050814]/12 text-xs text-[#050814]"
                        >
                          <span className="truncate max-w-[200px]">{file.name}</span>
                          <button
                            type="button"
                            onClick={() => removeFileAt(idx)}
                            className="text-[#64748B] hover:text-red-600 font-bold cursor-pointer"
                            aria-label={`Remove ${file.name}`}
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                  {uploadProgressText && (
                    <p
                      data-testid="order-upload-progress"
                      className="text-xs font-medium text-[#164BFF] bg-[#EEF3FD] border border-[#164BFF]/25 rounded-lg px-3 py-2"
                    >
                      {uploadProgressText}
                    </p>
                  )}
                </div>
              </div>

              {/* 3. Budget, Timeline & Quote Request */}
              <div className="p-6 sm:p-7 space-y-5">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-[#164BFF]">
                    03. Budget &amp; Timeline
                  </p>
                  <h2 className="font-display text-xl font-bold text-[#050814]">
                    Scope, Budget &amp; Quotation Preference
                  </h2>
                </div>

                <div
                  data-testid="service-pricing-clarity"
                  className="p-4 rounded-xl bg-[#F7F9FC] border border-[#050814]/10 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs"
                >
                  <div>
                    <span className="block text-[#64748B]">Service Starting Guidance</span>
                    <span className="font-display text-base font-bold text-[#050814] mt-0.5 block">
                      {budgetClarity.serviceStartingRate}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[#64748B]">Typical Delivery Window</span>
                    <span className="font-semibold text-[#050814] mt-0.5 block">
                      {budgetClarity.serviceDeliveryEstimate}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="order-scope" className={fieldLabelClass}>
                      Project Scope Tier
                    </label>
                    <select
                      id="order-scope"
                      value={scopeLabel}
                      onChange={(e) => setScopeLabel(e.target.value)}
                      className={fieldInputClass}
                    >
                      {scopeOptions.map((sc) => (
                        <option key={sc} value={sc}>
                          {sc}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="order-budget" className={fieldLabelClass}>
                      Estimated Budget
                    </label>
                    <select
                      id="order-budget"
                      value={budgetRange}
                      onChange={(e) => setBudgetRange(e.target.value)}
                      className={fieldInputClass}
                    >
                      {budgetRanges.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="order-deadline" className={fieldLabelClass}>
                      Target Timeline
                    </label>
                    <select
                      id="order-deadline"
                      value={deadlineLabel}
                      onChange={(e) => setDeadlineLabel(e.target.value)}
                      className={fieldInputClass}
                    >
                      {timelineRanges.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {budgetRange === CUSTOM_BUDGET_OPTION_LABEL && (
                  <div>
                    <label htmlFor="order-custom-budget" className={fieldLabelClass}>
                      Specify Custom Target Budget
                    </label>
                    <input
                      id="order-custom-budget"
                      data-testid="order-custom-budget-input"
                      type="text"
                      value={customBudgetText}
                      onChange={(e) => setCustomBudgetText(e.target.value)}
                      placeholder="e.g. $1,200 USD or Milestone-Based Split"
                      className={fieldInputClass}
                    />
                  </div>
                )}

                <label className="flex items-start gap-2.5 cursor-pointer text-xs text-[#050814] bg-[#EEF3FD]/70 border border-[#164BFF]/20 p-3.5 rounded-xl">
                  <input
                    type="checkbox"
                    checked={quotationRequested}
                    onChange={(e) => setQuotationRequested(e.target.checked)}
                    className="mt-0.5 accent-[#164BFF]"
                  />
                  <span className="leading-relaxed">
                    <strong>Request a Formal Agency Quotation:</strong> Prepare an itemized scope, fixed cost breakdown, and milestone schedule accessible in your Request Tracker.
                  </span>
                </label>

                <p
                  data-testid="budget-estimate-notice"
                  className="text-xs text-[#64748B] leading-relaxed"
                >
                  {budgetClarity.estimateDisclaimer}
                </p>
              </div>

              {/* 4. Contact Information & Submit */}
              <div className="p-6 sm:p-7 space-y-5">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-[#164BFF]">
                    04. Contact &amp; Confirmation
                  </p>
                  <h2 className="font-display text-xl font-bold text-[#050814]">
                    Your Contact Information
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="order-client-name" className={fieldLabelClass}>
                      Full Name *
                    </label>
                    <input
                      id="order-client-name"
                      type="text"
                      required
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      placeholder="Your full name"
                      className={fieldInputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="order-client-email" className={fieldLabelClass}>
                      Email Address *
                    </label>
                    <input
                      id="order-client-email"
                      type="email"
                      required
                      value={clientEmail}
                      onChange={(e) => setClientEmail(e.target.value)}
                      placeholder="you@company.com"
                      className={fieldInputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="order-client-phone" className={fieldLabelClass}>
                      Phone / WhatsApp Number *
                    </label>
                    <input
                      id="order-client-phone"
                      type="tel"
                      required
                      value={clientPhone}
                      onChange={(e) => setClientPhone(e.target.value)}
                      placeholder="+8801XXXXXXXXX"
                      className={fieldInputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="order-contact-preference" className={fieldLabelClass}>
                      Preferred Contact Method *
                    </label>
                    <select
                      id="order-contact-preference"
                      value={contactPreference}
                      onChange={(e) => setContactPreference(e.target.value as ContactPreference)}
                      className={fieldInputClass}
                    >
                      {CONTACT_PREFERENCES.map((pref) => (
                        <option key={pref} value={pref}>
                          {pref}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="order-country" className={fieldLabelClass}>
                      Country (Optional)
                    </label>
                    <input
                      id="order-country"
                      type="text"
                      value={clientCountry}
                      onChange={(e) => setClientCountry(e.target.value)}
                      placeholder="e.g. United States, UK, Bangladesh"
                      className={fieldInputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="order-company-name" className={fieldLabelClass}>
                      Company or Organization (Optional)
                    </label>
                    <input
                      id="order-company-name"
                      type="text"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="Company name"
                      className={fieldInputClass}
                    />
                  </div>
                </div>

                {errorMsg && (
                  <div
                    role="alert"
                    data-testid="order-error-alert"
                    className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 space-y-2.5"
                  >
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{errorMsg}</span>
                    </div>
                    {attachmentFailureInfo && (
                      <div className="flex flex-wrap items-center gap-2 pl-6">
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void executeOrderSubmission(false)}
                          className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold text-xs disabled:opacity-50 cursor-pointer"
                        >
                          Retry Attachment Upload
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          data-testid="submit-order-without-attachment-btn"
                          onClick={() => {
                            uploadedAttachmentsCacheRef.current.clear();
                            setReferenceFiles([]);
                            setAttachmentFailureInfo(null);
                            void executeOrderSubmission(true);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-white border border-red-300 hover:bg-red-100 text-red-800 font-semibold text-xs disabled:opacity-50 cursor-pointer"
                        >
                          Submit Order Without Attachments
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {reviewStepOpen ? (
                  <div
                    data-testid="order-review-modal"
                    className="p-5 rounded-xl bg-[#F7F9FC] border border-[#164BFF] space-y-4"
                  >
                    <div className="flex items-center justify-between border-b border-[#050814]/10 pb-3">
                      <div>
                        <p className="text-xs font-semibold text-[#164BFF]">
                          Final Review
                        </p>
                        <h3 className="font-display text-lg font-bold text-[#050814]">
                          Confirm Service Order Details
                        </h3>
                      </div>
                      <CheckCircle2 className="w-5 h-5 text-[#164BFF]" />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="p-3 rounded-lg bg-white border border-[#050814]/8">
                        <p className="text-[#64748B]">Service</p>
                        <p className="font-semibold text-[#050814] mt-0.5">
                          {selectedServiceName || 'Custom Agency Engagement'}
                        </p>
                      </div>
                      <div className="p-3 rounded-lg bg-white border border-[#050814]/8">
                        <p className="text-[#64748B]">Preferred Specialist</p>
                        <p className="font-semibold text-[#164BFF] mt-0.5">
                          {activeSpecialist
                            ? `${activeSpecialist.full_name} (${activeSpecialist.department})`
                            : 'Auto-Assign Department Specialist'}
                        </p>
                      </div>
                      <div className="p-3 rounded-lg bg-white border border-[#050814]/8">
                        <p className="text-[#64748B]">Contact</p>
                        <p className="font-semibold text-[#050814] mt-0.5">
                          {clientName} ({clientEmail})
                        </p>
                      </div>
                      <div className="p-3 rounded-lg bg-white border border-[#050814]/8">
                        <p className="text-[#64748B]">Scope, Budget &amp; Timeline</p>
                        <p className="font-semibold text-[#050814] mt-0.5">
                          {budgetClarity.effectiveBudgetLabel} · {deadlineLabel}
                        </p>
                      </div>
                      <div className="sm:col-span-2 p-3 rounded-lg bg-white border border-[#050814]/8">
                        <p className="text-[#64748B]">Project Title &amp; Summary</p>
                        <p className="font-semibold text-[#050814] mt-0.5">
                          {projectTitle}
                        </p>
                        <p className="text-[#475569] mt-1 whitespace-pre-line">
                          {projectDetails}
                        </p>
                        {referenceFiles.length > 0 && (
                          <p className="text-[11px] font-medium text-[#164BFF] mt-2">
                            Attachments ({referenceFiles.length}):{' '}
                            {referenceFiles.map((f) => f.name).join(', ')}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => setReviewStepOpen(false)}
                        className="px-4 py-2.5 rounded-xl border border-[#050814]/15 bg-white hover:bg-[#F7F9FC] text-xs font-semibold text-[#050814] cursor-pointer"
                      >
                        Edit Details
                      </button>
                      <button
                        type="submit"
                        data-testid="confirm-submit-order-btn"
                        disabled={submitting}
                        className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#B7FF00] hover:bg-[#c5ff33] text-[#050814] text-sm font-bold transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        <ShoppingBag className="w-4 h-4" />
                        <span>
                          {submitting ? 'Submitting...' : 'Confirm & Submit Request'}
                        </span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="pt-2 flex flex-wrap items-center justify-between gap-4">
                      <span className="inline-flex items-center gap-1.5 text-xs text-[#475569]">
                        <ShieldCheck className="w-4 h-4 text-[#164BFF]" />
                        <span>Instant Reference Code &amp; Tracking Secret — No Account Needed</span>
                      </span>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          data-testid="review-order-btn"
                          onClick={handleOpenOrderReview}
                          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#050814]/15 bg-white hover:border-[#164BFF] text-xs sm:text-sm font-semibold text-[#050814] transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <FileText className="w-4 h-4 text-[#164BFF]" />
                          <span>Review Summary</span>
                        </button>
                        <button
                          type="submit"
                          data-testid="submit-guest-order-btn"
                          disabled={submitting}
                          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#B7FF00] hover:bg-[#c5ff33] text-[#050814] text-xs sm:text-sm font-bold transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                        >
                          <ShoppingBag className="w-4 h-4" />
                          <span>
                            {submitting
                              ? 'Submitting...'
                              : activeMode === 'custom'
                                ? 'Submit Custom Project'
                                : 'Submit Service Order'}
                          </span>
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Right 4 Columns: Clean Sticky Live Order Summary & Optional Specialist Preview */}
            <aside className="lg:col-span-4 lg:sticky lg:top-24 space-y-5">
              <div className="bg-[#FFFFFF] border border-[#050814]/10 rounded-2xl p-6 shadow-xs space-y-4">
                <div className="pb-3 border-b border-[#050814]/10">
                  <p className="text-xs font-semibold text-[#164BFF]">Order Summary</p>
                  <h3 className="font-display text-lg font-bold text-[#050814]">
                    Live Configuration
                  </h3>
                </div>

                <dl className="space-y-2.5 text-xs">
                  <div className="flex justify-between gap-3">
                    <dt className="text-[#64748B]">Service</dt>
                    <dd className="font-semibold text-[#050814] text-right">
                      {selectedServiceName || 'Not selected'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-[#64748B]">Specialist</dt>
                    <dd className="font-semibold text-[#164BFF] text-right">
                      {activeSpecialist
                        ? activeSpecialist.full_name
                        : 'Auto-Assign Best Specialist'}
                    </dd>
                  </div>
                  {selectedSimilarProject && referenceMode === 'similar' && (
                    <div className="flex justify-between gap-3">
                      <dt className="text-[#64748B]">Reference Project</dt>
                      <dd className="font-semibold text-[#050814] text-right">
                        {selectedSimilarProject.name}
                      </dd>
                    </div>
                  )}
                  {selectedDemoProject && referenceMode === 'demo' && (
                    <div className="flex justify-between gap-3">
                      <dt className="text-[#64748B]">Concept Demo</dt>
                      <dd className="font-semibold text-[#050814] text-right">
                        {selectedDemoProject.title}
                      </dd>
                    </div>
                  )}
                  <div className="flex justify-between gap-3">
                    <dt className="text-[#64748B]">Starting Guidance</dt>
                    <dd className="font-semibold text-[#050814] text-right tabular-nums">
                      {budgetClarity.serviceStartingRate}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-[#64748B]">Scope Tier</dt>
                    <dd className="font-semibold text-[#050814] text-right">
                      {budgetClarity.scopeLabel}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-[#64748B]">Budget</dt>
                    <dd className="font-semibold text-[#050814] text-right">
                      {budgetClarity.effectiveBudgetLabel}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-[#64748B]">Timeline</dt>
                    <dd className="font-semibold text-[#050814] text-right">
                      {deadlineLabel}
                    </dd>
                  </div>
                </dl>

                {liveActiveCampaigns.length > 0 && (
                  <div
                    data-testid="order-promo-discount-box"
                    className="pt-3 border-t border-[#050814]/10 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="order-promo-select"
                        className="text-xs font-semibold text-[#050814]"
                      >
                        Active Promotion
                      </label>
                      <select
                        id="order-promo-select"
                        aria-label="Select active promotional offer"
                        value={selectedCampaignId}
                        onChange={(e) => setSelectedCampaignId(e.target.value)}
                        className="max-w-[180px] rounded-lg bg-[#F7F9FC] border border-[#050814]/15 px-2.5 py-1.5 text-xs text-[#050814] focus:outline-none focus:border-[#164BFF]"
                      >
                        <option value="">None</option>
                        {liveActiveCampaigns.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.title} ({formatDiscountBadgeLabel(c)})
                          </option>
                        ))}
                      </select>
                    </div>

                    {appliedCampaignDiscount?.valid && activeSelectedCampaign ? (
                      <div className="rounded-xl bg-[#050814] text-white p-3 space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold truncate">
                            {activeSelectedCampaign.title}
                          </span>
                          <span className="font-mono font-bold text-[#B7FF00] shrink-0">
                            {appliedCampaignDiscount.savingsLabel}
                          </span>
                        </div>
                        {parsedStartingPrice !== null && (
                          <div className="flex items-center justify-between gap-2 text-white/75 font-mono tabular-nums text-[11px]">
                            <span>
                              Est. $
                              {appliedCampaignDiscount.originalAmount.toLocaleString(
                                'en-US'
                              )}
                            </span>
                            <span className="text-[#B7FF00] font-bold">
                              After Offer: $
                              {appliedCampaignDiscount.finalAmount.toLocaleString(
                                'en-US'
                              )}
                            </span>
                          </div>
                        )}
                      </div>
                    ) : selectedCampaignId ? (
                      <p className="text-[11px] text-[#64748B]">
                        {appliedCampaignDiscount?.reason ||
                          'Selected promotion is expired or does not apply to this service.'}
                      </p>
                    ) : null}
                  </div>
                )}

                <p className="pt-3 border-t border-[#050814]/10 text-[11px] text-[#64748B] leading-relaxed">
                  Estimates provide initial scoping guidance. Final itemized quotations are published to your Request Tracker after brief review.
                </p>
              </div>

              {/* Preferred Specialist Preview */}
              <div
                data-testid="specialist-preview-panel"
                className="bg-[#FFFFFF] border border-[#050814]/10 rounded-2xl p-6 shadow-xs space-y-4"
              >
                {activeSpecialist ? (
                  <>
                    <div className="flex items-center gap-3.5">
                      <div className="w-14 h-14 rounded-xl bg-[#050814] overflow-hidden shrink-0 flex items-center justify-center">
                        {activeSpecialistAvatar ? (
                          <OptimizedImage
                            src={activeSpecialistAvatar}
                            alt={activeSpecialist.full_name}
                            preferSmall
                            sizes="56px"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover object-top"
                          />
                        ) : (
                          <span className="font-display font-bold text-white text-sm">
                            {activeSpecialist.full_name.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#164BFF] truncate">
                          {activeSpecialist.department}
                        </p>
                        <h4 className="font-display text-base font-bold text-[#050814] truncate">
                          {activeSpecialist.full_name}
                        </h4>
                        {activeSpecialist.role_title && (
                          <p className="text-xs text-[#64748B] truncate">
                            {activeSpecialist.role_title}
                          </p>
                        )}
                      </div>
                    </div>

                    {activeSpecialist.bio && (
                      <p className="text-xs text-[#475569] leading-relaxed line-clamp-3">
                        {activeSpecialist.bio}
                      </p>
                    )}

                    {activeSpecialist.skills && activeSpecialist.skills.length > 0 && (
                      <p className="text-xs text-[#334155] leading-relaxed">
                        <span className="font-semibold text-[#050814]">Skills: </span>
                        {activeSpecialist.skills.slice(0, 5).join(' · ')}
                      </p>
                    )}

                    <button
                      type="button"
                      onClick={() => setProfileModalMember(activeSpecialist)}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#050814]/12 bg-[#F7F9FC] hover:border-[#164BFF] text-xs font-semibold text-[#050814] transition-colors cursor-pointer"
                    >
                      <User className="w-3.5 h-3.5 text-[#164BFF]" />
                      <span>View Full Profile</span>
                    </button>
                  </>
                ) : (
                  <div className="space-y-3">
                    <h4 className="font-display text-base font-bold text-[#050814]">
                      Automatic Department Routing
                    </h4>
                    <p className="text-xs text-[#475569] leading-relaxed">
                      Leave specialist selection on Auto-Assign to route your project to the best-fit specialist for your service, or browse the Specialist Directory to pick someone specific.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveMode('book')}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#164BFF] hover:underline cursor-pointer"
                    >
                      <span>
                        Browse Specialist Directory
                        {initialLoading ? '' : ` (${publishedMembers.length})`}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </aside>
          </form>
        ) : (
          /* ================================================================
             OPTION B: DYNAMIC SPECIALIST DIRECTORY & CONSULTATION BOOKING
             ================================================================ */
          <div className="space-y-8">
            {/* 1. Unlimited Dynamic Specialist Directory */}
            <SpecialistDirectorySection
              members={publishedMembers}
              sectionMedia={sectionMedia}
              selectedSpecialistId={bookingSpecialistId}
              onSelectForBooking={handleSelectSpecialistForBooking}
              onInspectProfile={(member) => setProfileModalMember(member)}
              isLoading={initialLoading}
              error={dataError}
              onRetry={() => void refreshBundle()}
            />

            {/* 2. Consultation Booking Request Section */}
            <div ref={bookingFormRef} className="scroll-mt-24">
              <form
                onSubmit={handleSubmitBooking}
                className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start"
              >
                {/* Left 7 Columns: Consultation Request Form */}
                <div className="lg:col-span-7 bg-[#FFFFFF] border border-[#050814]/10 rounded-2xl p-6 sm:p-7 shadow-xs space-y-6">
                  <div className="pb-4 border-b border-[#050814]/10 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-[#164BFF]">
                        Consultation Booking Request
                      </p>
                      <h2 className="font-display text-xl font-bold text-[#050814]">
                        {activeSpecialist
                          ? `Book a Session with ${activeSpecialist.full_name}`
                          : 'Schedule a Specialist Consultation'}
                      </h2>
                    </div>
                    {activeSpecialist && (
                      <button
                        type="button"
                        onClick={() => setProfileModalMember(activeSpecialist)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#050814]/12 bg-[#F7F9FC] hover:border-[#164BFF] text-xs font-semibold text-[#050814] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <User className="w-3.5 h-3.5 text-[#164BFF]" />
                        <span>View Profile</span>
                      </button>
                    )}
                  </div>

                  {/* Direct Specialist Selector (Synced with Directory) */}
                  <div>
                    <label htmlFor="book-specialist-select" className={fieldLabelClass}>
                      Selected Specialist *
                    </label>
                    <select
                      id="book-specialist-select"
                      value={bookingSpecialistId}
                      onChange={(e) => setBookingSpecialistId(e.target.value)}
                      className={fieldInputClass}
                    >
                      <option value="auto">
                        Auto-Assign Best Department Specialist (Optional)
                      </option>
                      {publishedMembers.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.full_name} — {m.department}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Preferred Date & Time Window */}
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="book-date" className={fieldLabelClass}>
                          Preferred Consultation Date *
                        </label>
                        <div className="relative">
                          <Calendar className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none" />
                          <input
                            id="book-date"
                            type="date"
                            required
                            min={todayIso}
                            value={bookingDate}
                            onChange={(e) => setBookingDate(e.target.value)}
                            className={`${fieldInputClass} pl-10 tabular-nums`}
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="book-time" className={fieldLabelClass}>
                          Preferred Time Window *
                        </label>
                        <div className="relative">
                          <Clock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none" />
                          <select
                            id="book-time"
                            value={bookingTimeSlot}
                            onChange={(e) => setBookingTimeSlot(e.target.value)}
                            className={`${fieldInputClass} pl-10`}
                          >
                            {TIME_SLOTS.map((slot) => (
                              <option key={slot} value={slot}>
                                {slot}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>

                    <p className="flex items-start gap-2 text-xs text-[#475569] bg-[#F7F9FC] border border-[#050814]/8 rounded-xl px-3.5 py-2.5">
                      <Info className="w-4 h-4 text-[#164BFF] shrink-0 mt-0.5" />
                      <span>
                        Submitted date and time windows are requested preferences. Track confirmation status anytime using your Reference Code and Tracking Secret.
                      </span>
                    </p>
                  </div>

                  <div>
                    <label htmlFor="book-consultation-type" className={fieldLabelClass}>
                      Consultation Topic &amp; Format *
                    </label>
                    <div className="relative">
                      <Video className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none" />
                      <select
                        id="book-consultation-type"
                        value={consultationType}
                        onChange={(e) => setConsultationType(e.target.value)}
                        className={`${fieldInputClass} pl-10`}
                      >
                        {CONSULTATION_TYPES.map((ct) => (
                          <option key={ct} value={ct}>
                            {ct}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="book-summary" className={fieldLabelClass}>
                      Requirements &amp; Discussion Agenda *
                    </label>
                    <textarea
                      id="book-summary"
                      rows={4}
                      required
                      value={bookingSummary}
                      onChange={(e) => setBookingSummary(e.target.value)}
                      placeholder="Describe what you want to discuss, your project goals, or specific technical/creative questions..."
                      className={fieldInputClass}
                    />
                  </div>

                  {/* Contact Details */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#050814]/8">
                    <div>
                      <label htmlFor="book-client-name" className={fieldLabelClass}>
                        Full Name *
                      </label>
                      <input
                        id="book-client-name"
                        type="text"
                        required
                        value={clientName}
                        onChange={(e) => setClientName(e.target.value)}
                        placeholder="Your full name"
                        className={fieldInputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="book-client-email" className={fieldLabelClass}>
                        Email Address *
                      </label>
                      <input
                        id="book-client-email"
                        type="email"
                        required
                        value={clientEmail}
                        onChange={(e) => setClientEmail(e.target.value)}
                        placeholder="you@company.com"
                        className={fieldInputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="book-client-phone" className={fieldLabelClass}>
                        Phone / WhatsApp Number *
                      </label>
                      <input
                        id="book-client-phone"
                        type="tel"
                        required
                        value={clientPhone}
                        onChange={(e) => setClientPhone(e.target.value)}
                        placeholder="+8801XXXXXXXXX"
                        className={fieldInputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="book-contact-preference" className={fieldLabelClass}>
                        Preferred Contact Method *
                      </label>
                      <select
                        id="book-contact-preference"
                        value={contactPreference}
                        onChange={(e) => setContactPreference(e.target.value as ContactPreference)}
                        className={fieldInputClass}
                      >
                        {CONTACT_PREFERENCES.map((pref) => (
                          <option key={pref} value={pref}>
                            {pref}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="book-country" className={fieldLabelClass}>
                        Country (Optional)
                      </label>
                      <input
                        id="book-country"
                        type="text"
                        value={clientCountry}
                        onChange={(e) => setClientCountry(e.target.value)}
                        placeholder="e.g. United States, UK, Bangladesh"
                        className={fieldInputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="book-company" className={fieldLabelClass}>
                        Company or Organization (Optional)
                      </label>
                      <input
                        id="book-company"
                        type="text"
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        placeholder="Company name"
                        className={fieldInputClass}
                      />
                    </div>
                  </div>

                  {errorMsg && (
                    <div
                      role="alert"
                      className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  <div className="pt-2 flex flex-wrap items-center justify-between gap-4">
                    <span className="inline-flex items-center gap-1.5 text-xs text-[#475569]">
                      <ShieldCheck className="w-4 h-4 text-[#164BFF]" />
                      <span>Instant Booking Reference &amp; Tracking Secret — No Account Needed</span>
                    </span>
                    <button
                      type="submit"
                      data-testid="submit-guest-booking-btn"
                      disabled={submitting}
                      className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#B7FF00] hover:bg-[#c5ff33] text-[#050814] text-sm font-bold transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                    >
                      <Calendar className="w-4 h-4" />
                      <span>
                        {submitting ? 'Submitting...' : 'Submit Booking Request'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Right 5 Columns: Selected Specialist Profile Summary */}
                <aside className="lg:col-span-5 lg:sticky lg:top-24 space-y-5">
                  {activeSpecialist && (
                    <div
                      data-testid="booking-specialist-profile"
                      className="bg-[#FFFFFF] border border-[#050814]/10 rounded-2xl p-6 shadow-xs space-y-5"
                    >
                      <div className="flex items-start gap-4 pb-4 border-b border-[#050814]/10">
                        <div className="w-16 h-16 rounded-xl bg-[#050814] overflow-hidden shrink-0 flex items-center justify-center">
                          {activeSpecialistAvatar ? (
                            <OptimizedImage
                              src={activeSpecialistAvatar}
                              alt={activeSpecialist.full_name}
                              preferSmall
                              sizes="64px"
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover object-top"
                            />
                          ) : (
                            <span className="font-display font-bold text-white text-base">
                              {activeSpecialist.full_name.slice(0, 2).toUpperCase()}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 space-y-0.5">
                          {activeSpecialist.department && (
                            <p className="text-xs font-semibold text-[#164BFF] truncate">
                              {activeSpecialist.department}
                            </p>
                          )}
                          <h3 className="font-display text-lg font-bold text-[#050814] truncate">
                            {activeSpecialist.full_name}
                          </h3>
                          {activeSpecialist.role_title && (
                            <p className="text-xs text-[#64748B] truncate">
                              {activeSpecialist.role_title}
                            </p>
                          )}
                        </div>
                      </div>

                      {activeSpecialist.bio && (
                        <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                          {activeSpecialist.bio}
                        </p>
                      )}

                      {activeSpecialist.skills && activeSpecialist.skills.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-xs font-semibold text-[#64748B]">
                            Verified Skills
                          </p>
                          <p className="text-xs text-[#050814] leading-relaxed">
                            {activeSpecialist.skills.join(' · ')}
                          </p>
                        </div>
                      )}

                      {activeSpecialistProjects.length > 0 && (
                        <div className="space-y-2 pt-2 border-t border-[#050814]/8">
                          <p className="text-xs font-semibold text-[#64748B]">
                            Relevant Projects
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {activeSpecialistProjects.map((proj) => (
                              <button
                                key={proj.id}
                                type="button"
                                onClick={() => onNavigate(`/projects/${proj.slug}`)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F7F9FC] hover:bg-[#EEF3FD] border border-[#050814]/10 hover:border-[#164BFF] text-xs font-medium text-[#050814] transition-colors cursor-pointer"
                              >
                                <FolderGit2 className="w-3.5 h-3.5 text-[#164BFF]" />
                                <span>{proj.name}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <dl className="pt-3 border-t border-[#050814]/10 space-y-2 text-xs">
                        <div className="flex justify-between gap-2">
                          <dt className="text-[#64748B]">Requested Date</dt>
                          <dd className="font-semibold text-[#050814] tabular-nums">
                            {bookingDate}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-[#64748B]">Preferred Window</dt>
                          <dd className="font-semibold text-[#050814] text-right">
                            {bookingTimeSlot}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-[#64748B]">Format</dt>
                          <dd className="font-semibold text-[#050814] text-right">
                            {consultationType}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  )}
                </aside>
              </form>
            </div>
          </div>
        )}
      </div>

      {/* Individual Specialist Profile Modal */}
      <SpecialistProfileModal
        member={profileModalMember}
        sectionMedia={sectionMedia}
        publishedProjects={publishedProjects}
        onClose={() => setProfileModalMember(null)}
        onBookSpecialist={handleSelectSpecialistForBooking}
        onOrderWithSpecialist={handleOrderWithSpecialist}
        onNavigate={onNavigate}
      />
    </div>
  );
}
