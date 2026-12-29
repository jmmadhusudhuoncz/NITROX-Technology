import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  ShoppingBag,
  FileText,
  MessageSquare,
  Upload,
  Save,
  CheckCircle2,
  AlertCircle,
  Send,
  RefreshCw,
  Calendar,
  Download,
  Search,
  KeyRound,
  Copy,
  DollarSign,
  Lock,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  Mail,
  PhoneCall,
  History,
  ShieldCheck,
  Archive,
  Edit3,
  Users,
  Ban,
  CheckSquare,
  Square,
  X,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import {
  fetchAllServiceOrdersAdmin,
  updateServiceOrderPatch,
  fetchOrderMessages,
  sendOrderMessage,
  fetchOrderDeliverables,
  createOrderDeliverable,
  fetchAllSpecialistBookingsAdmin,
  updateSpecialistBookingPatch,
} from '../lib/cmsService';
import {
  fetchAdminClientRequests,
  fetchAdminRequestDetails,
  fetchAdminNotificationLogs,
  retryAdminNotificationLog,
  updateAdminRequestStatusAndFields,
  updateAdminRequestDetails,
  saveAdminRequestAssignment,
  deleteAdminRequestAssignment,
  publishAdminRequestUpdate,
  addAdminInternalNote,
  logAdminCommunication,
  saveAdminServerQuotation,
  withdrawAdminQuotation,
  uploadAdminPaymentEvidence,
  recordAdminPaymentEntry,
  uploadAdminDeliverableFile,
  toggleAdminFilePublishState,
  deleteAdminRequestFile,
  getAdminPrivateFileSignedUrl,
  reissueAdminTrackingSecret,
} from '../lib/guestOrderService';
import {
  COMMUNICATION_CHANNELS,
  PAYMENT_VERIFICATION_STATUSES,
  REQUEST_PRIORITY_LEVELS,
  REQUEST_TYPE_LABELS,
  REQUEST_WORKFLOW_STATUSES,
  calculatePaymentSummary,
  calculateQuotationTotals,
  validatePaymentEntryInput,
  validateRequestStatusTransition,
  type CommunicationChannel,
  type GuestRequestType,
  type PaymentVerificationStatus,
  type QuotationLineItemInput,
  type RequestPriorityLevel,
  type RequestWorkflowStatus,
} from '../utils/guestOrderSystem';
import type {
  ServiceOrder,
  SpecialistBooking,
  SpecialistBookingStatus,
  OrderMessage,
  OrderDeliverable,
  OrderStatus,
  QuotationStatus,
  ProjectAttachment,
  ClientRequestRecord,
  RequestAssignmentEntry,
  RequestAssignmentTaskItem,
  RequestAuditLogEntry,
  RequestStatusHistoryEntry,
  RequestPublicUpdateEntry,
  RequestInternalNoteEntry,
  RequestCommunicationEntry,
  RequestQuotationEntry,
  RequestPaymentEntry,
  RequestFileEntry,
  NotificationDeliveryLog,
} from '../types/database';
import {
  CANONICAL_ORDER_STATUS_STEPS,
  normalizeDisplayOrderStatus,
} from '../utils/agencyUpgrade';
import {
  AdminSplitWorkbenchSkeleton,
  SectionPendingPlaceholder,
  SkeletonBlock,
} from '../components/NitroxSkeletons';
import { useDelayedSkeleton } from '../hooks/useDelayedSkeleton';
import { triggerVerifiedDownload } from '../utils/downloadHelper';
import {
  WEBSITE_MEDIA_BUCKET,
  uploadMediaWithFallback,
} from '../utils/storageHelper';

type ManagerMainTab = 'requests' | 'legacy_orders' | 'legacy_bookings';
type RequestDetailTab = 'overview' | 'assignments' | 'updates' | 'quotation' | 'payments' | 'files';
type SortOrderOption = 'newest' | 'oldest' | 'priority' | 'status';

const PRIORITY_RANK: Record<RequestPriorityLevel, number> = {
  Urgent: 4,
  High: 3,
  Medium: 2,
  Low: 1,
};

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

export function AdminOrdersManager({
  initialSection = 'orders',
}: {
  initialSection?: 'orders' | 'quotations' | 'deliverables' | 'bookings';
} = {}) {
  const { teamMembers } = useSite();

  const [mainTab, setMainTab] = useState<ManagerMainTab>('requests');
  const [detailTab, setDetailTab] = useState<RequestDetailTab>(
    initialSection === 'quotations'
      ? 'quotation'
      : initialSection === 'deliverables'
      ? 'files'
      : 'overview'
  );

  const [loading, setLoading] = useState(true);
  const showListSkeleton = useDelayedSkeleton(loading, 160);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // Unified Guest Requests State + Filters + Sort
  const [requests, setRequests] = useState<ClientRequestRecord[]>([]);
  const [selectedRequestId, setSelectedRequestId] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<'all' | GuestRequestType>(
    initialSection === 'bookings' ? 'specialist_booking' : 'all'
  );

  useEffect(() => {
    if (initialSection === 'quotations') {
      setMainTab('requests');
      setDetailTab('quotation');
      setTypeFilter('all');
    } else if (initialSection === 'deliverables') {
      setMainTab('requests');
      setDetailTab('files');
      setTypeFilter('all');
    } else if (initialSection === 'bookings') {
      setMainTab('requests');
      setDetailTab('overview');
      setTypeFilter('specialist_booking');
    } else {
      setMainTab('requests');
      setDetailTab('overview');
      setTypeFilter('all');
    }
  }, [initialSection]);
  const [statusFilter, setStatusFilter] = useState<'all' | RequestWorkflowStatus>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | RequestPriorityLevel>('all');
  const [archiveFilter, setArchiveFilter] = useState<'active' | 'archived' | 'all'>('active');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState<SortOrderOption>('newest');
  const [searchQuery, setSearchQuery] = useState('');
  const [requestsPage, setRequestsPage] = useState(1);

  // Selected Request Detail State
  const [detailsLoading, setDetailsLoading] = useState(false);
  const showDetailsSkeleton = useDelayedSkeleton(detailsLoading, 160);
  const [history, setHistory] = useState<RequestStatusHistoryEntry[]>([]);
  const [auditLogs, setAuditLogs] = useState<RequestAuditLogEntry[]>([]);
  const [publicUpdates, setPublicUpdates] = useState<RequestPublicUpdateEntry[]>([]);
  const [internalNotes, setInternalNotes] = useState<RequestInternalNoteEntry[]>([]);
  const [communications, setCommunications] = useState<RequestCommunicationEntry[]>([]);
  const [quotations, setQuotations] = useState<RequestQuotationEntry[]>([]);
  const [payments, setPayments] = useState<RequestPaymentEntry[]>([]);
  const [assignments, setAssignments] = useState<RequestAssignmentEntry[]>([]);
  const [files, setFiles] = useState<RequestFileEntry[]>([]);

  // Inline Edit Client / Scope Details State
  const [editingScope, setEditingScope] = useState(false);
  const [scopeClientName, setScopeClientName] = useState('');
  const [scopeClientEmail, setScopeClientEmail] = useState('');
  const [scopeClientPhone, setScopeClientPhone] = useState('');
  const [scopeClientWhatsapp, setScopeClientWhatsapp] = useState('');
  const [scopeCompanyName, setScopeCompanyName] = useState('');
  const [scopeProjectTitle, setScopeProjectTitle] = useState('');
  const [scopeDescription, setScopeDescription] = useState('');
  const [scopeBudgetRange, setScopeBudgetRange] = useState('');
  const [scopePreferredDeadline, setScopePreferredDeadline] = useState('');
  const [savingScope, setSavingScope] = useState(false);

  // Status, Priority & Quick Assignment Form
  const [editStatus, setEditStatus] = useState<RequestWorkflowStatus>('New Request');
  const [editPriority, setEditPriority] = useState<RequestPriorityLevel>('Medium');
  const [editSpecialist, setEditSpecialist] = useState('');
  const [editDeliveryEstimate, setEditDeliveryEstimate] = useState('');
  const [statusChangeNote, setStatusChangeNote] = useState('');
  const [savingStatus, setSavingStatus] = useState(false);

  // Team Assignment Builder State (request_assignments)
  const [editingAssignmentId, setEditingAssignmentId] = useState<string>('');
  const [assignMemberId, setAssignMemberId] = useState<string>('');
  const [assignSpecialistName, setAssignSpecialistName] = useState<string>('');
  const [assignPriority, setAssignPriority] = useState<RequestPriorityLevel>('Medium');
  const [assignStartDate, setAssignStartDate] = useState<string>('');
  const [assignDeadline, setAssignDeadline] = useState<string>('');
  const [assignStatus, setAssignStatus] = useState<
    'Assigned' | 'In Progress' | 'Review' | 'Completed' | 'Reassigned'
  >('Assigned');
  const [assignNotes, setAssignNotes] = useState<string>('');
  const [assignTasks, setAssignTasks] = useState<RequestAssignmentTaskItem[]>([]);
  const [newTaskTitle, setNewTaskTitle] = useState<string>('');
  const [savingAssignment, setSavingAssignment] = useState(false);

  // Public Update & Internal Note Forms
  const [publicUpdateTitle, setPublicUpdateTitle] = useState('');
  const [publicUpdateMsg, setPublicUpdateMsg] = useState('');
  const [internalNoteText, setInternalNoteText] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  // Authoritative Quotation Builder State
  const [activeDraftQuotationId, setActiveDraftQuotationId] = useState<string | null>(null);
  const [quoteCurrency, setQuoteCurrency] = useState('USD');
  const [quoteDiscountType, setQuoteDiscountType] = useState<'none' | 'fixed' | 'percentage'>('none');
  const [quoteDiscountValue, setQuoteDiscountValue] = useState<number>(0);
  const [quoteDeliveryEstimate, setQuoteDeliveryEstimate] = useState('');
  const [quoteValidUntil, setQuoteValidUntil] = useState('');
  const [quotePublicNotes, setQuotePublicNotes] = useState('');
  const [quoteItems, setQuoteItems] = useState<QuotationLineItemInput[]>([
    { title: 'Core Implementation & Delivery', description: '', quantity: 1, unitPrice: 500 },
  ]);
  const [savingQuotation, setSavingQuotation] = useState(false);

  // Communication Logger State
  const [commChannel, setCommChannel] = useState<CommunicationChannel>('Email');
  const [commDirection, setCommDirection] = useState<'outbound' | 'inbound'>('outbound');
  const [commSubject, setCommSubject] = useState('');
  const [commSummary, setCommSummary] = useState('');
  const [commFollowUpDate, setCommFollowUpDate] = useState('');
  const [savingComm, setSavingComm] = useState(false);

  // Payment Ledger State
  const [payAgreedPrice, setPayAgreedPrice] = useState<number>(0);
  const [payAmount, setPayAmount] = useState<number>(0);
  const [payCurrency, setPayCurrency] = useState('USD');
  const [payKind, setPayKind] = useState<'advance' | 'partial' | 'final' | 'refund'>('advance');
  const [payMethod, setPayMethod] = useState('Bank Transfer');
  const [payDate, setPayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payReference, setPayReference] = useState('');
  const [payEvidenceUrl, setPayEvidenceUrl] = useState('');
  const [uploadingPayEvidence, setUploadingPayEvidence] = useState(false);
  const [payVerifStatus, setPayVerifStatus] = useState<PaymentVerificationStatus>('Advance Paid');
  const [payNotes, setPayNotes] = useState('');
  const [savingPayment, setSavingPayment] = useState(false);

  // Files & Secret Re-issue State
  const [uploadingReqFile, setUploadingReqFile] = useState(false);
  const [publishFileToClient, setPublishFileToClient] = useState(true);
  const [reissuedSecret, setReissuedSecret] = useState<{ code: string; secret: string } | null>(null);
  const [reissuingSecret, setReissuingSecret] = useState(false);
  const [filePreviewUrls, setFilePreviewUrls] = useState<Record<string, string>>({});
  const [confirmDeleteFileId, setConfirmDeleteFileId] = useState<string | null>(null);
  const [deletingFileId, setDeletingFileId] = useState<string | null>(null);
  const [previewModalFile, setPreviewModalFile] = useState<{
    file: RequestFileEntry;
    url: string;
  } | null>(null);
  const [requestNotificationLogs, setRequestNotificationLogs] = useState<NotificationDeliveryLog[]>([]);
  const [retryingNotifId, setRetryingNotifId] = useState<string | null>(null);

  // Legacy Service Orders & Specialist Bookings State (Backward Compatibility)
  const [legacyOrders, setLegacyOrders] = useState<ServiceOrder[]>([]);
  const [legacyBookings, setLegacyBookings] = useState<SpecialistBooking[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState<string>('');
  const [selectedBookingId, setSelectedBookingId] = useState<string>('');
  const [orderStatus, setOrderStatus] = useState<OrderStatus>('Pending');
  const [progressPercent, setProgressPercent] = useState<number>(15);
  const [quotationStatus, setQuotationStatus] = useState<QuotationStatus>('pending');
  const [quotationAmount, setQuotationAmount] = useState<string>('');
  const [quotationNotes, setQuotationNotes] = useState<string>('');
  const [assignedSpecialistName, setAssignedSpecialistName] = useState<string>('');
  const [savingOrder, setSavingOrder] = useState(false);
  const [bookingStatus, setBookingStatus] = useState<SpecialistBookingStatus>('Pending');
  const [bookingAdminNotes, setBookingAdminNotes] = useState<string>('');
  const [savingBooking, setSavingBooking] = useState(false);
  const [legacyMessages, setLegacyMessages] = useState<OrderMessage[]>([]);
  const [replyText, setReplyText] = useState('');
  const [legacyDeliverables, setLegacyDeliverables] = useState<OrderDeliverable[]>([]);
  const [delivTitle, setDelivTitle] = useState('');
  const [delivKind, setDelivKind] = useState<ProjectAttachment['kind']>('ZIP');
  const [delivUrl, setDelivUrl] = useState('');
  const [delivSize, setDelivSize] = useState('');
  const [delivVersion, setDelivVersion] = useState('1.0.0');
  const [uploadingDeliv, setUploadingDeliv] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [guestReqList, orderList, bookingList] = await Promise.all([
        fetchAdminClientRequests(),
        fetchAllServiceOrdersAdmin(),
        fetchAllSpecialistBookingsAdmin(),
      ]);
      setRequests(guestReqList);
      setLegacyOrders(orderList);
      setLegacyBookings(bookingList);

      if (guestReqList.length > 0) {
        setSelectedRequestId((prev) =>
          prev && guestReqList.some((r) => r.id === prev) ? prev : guestReqList[0].id
        );
      }
      if (orderList.length > 0) {
        setSelectedOrderId((prev) => prev || orderList[0].id);
      }
      if (bookingList.length > 0) {
        setSelectedBookingId((prev) => prev || bookingList[0].id);
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        msg:
          err instanceof Error
            ? `Failed to load requests: ${err.message}`
            : 'Unable to load requests from database.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = requests.filter((r) => {
      const isArch = Boolean(r.is_archived);
      if (archiveFilter === 'active' && isArch) return false;
      if (archiveFilter === 'archived' && !isArch) return false;
      if (typeFilter !== 'all' && r.request_type !== typeFilter) return false;
      if (statusFilter !== 'all' && r.current_status !== statusFilter) return false;
      if (priorityFilter !== 'all' && (r.priority || 'Medium') !== priorityFilter) return false;
      if (dateFrom) {
        const createdDay = r.created_at.slice(0, 10);
        if (createdDay < dateFrom) return false;
      }
      if (dateTo) {
        const createdDay = r.created_at.slice(0, 10);
        if (createdDay > dateTo) return false;
      }
      if (q) {
        const hay = [
          r.reference_code,
          r.client_name,
          r.client_email,
          r.client_phone,
          r.client_whatsapp,
          r.company_name,
          r.project_title,
          r.service_category,
          r.specialist_name,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return filtered.sort((a, b) => {
      if (sortBy === 'oldest') {
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      }
      if (sortBy === 'priority') {
        const rankA = PRIORITY_RANK[(a.priority || 'Medium') as RequestPriorityLevel] || 2;
        const rankB = PRIORITY_RANK[(b.priority || 'Medium') as RequestPriorityLevel] || 2;
        if (rankB !== rankA) return rankB - rankA;
      }
      if (sortBy === 'status') {
        const cmp = a.current_status.localeCompare(b.current_status);
        if (cmp !== 0) return cmp;
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }, [
    requests,
    archiveFilter,
    typeFilter,
    statusFilter,
    priorityFilter,
    dateFrom,
    dateTo,
    sortBy,
    searchQuery,
  ]);

  const PAGE_SIZE = 20;
  const totalReqPages = Math.max(1, Math.ceil(filteredRequests.length / PAGE_SIZE));
  const safeReqPage = Math.min(requestsPage, totalReqPages);
  const paginatedRequests = useMemo(
    () =>
      filteredRequests.slice(
        (safeReqPage - 1) * PAGE_SIZE,
        safeReqPage * PAGE_SIZE
      ),
    [filteredRequests, safeReqPage]
  );

  const activeRequest = useMemo(
    () =>
      filteredRequests.find((r) => r.id === selectedRequestId) ||
      requests.find((r) => r.id === selectedRequestId) ||
      filteredRequests[0] ||
      null,
    [filteredRequests, requests, selectedRequestId]
  );

  const loadSelectedRequestDetails = useCallback(async (req: ClientRequestRecord | null) => {
    if (!req) {
      setHistory([]);
      setAuditLogs([]);
      setPublicUpdates([]);
      setInternalNotes([]);
      setCommunications([]);
      setQuotations([]);
      setPayments([]);
      setAssignments([]);
      setFiles([]);
      setFilePreviewUrls({});
      setConfirmDeleteFileId(null);
      setRequestNotificationLogs([]);
      return;
    }

    setDetailsLoading(true);
    setReissuedSecret(null);
    setConfirmDeleteFileId(null);
    setFilePreviewUrls({});
    setEditingScope(false);
    setScopeClientName(req.client_name);
    setScopeClientEmail(req.client_email);
    setScopeClientPhone(req.client_phone);
    setScopeClientWhatsapp(req.client_whatsapp || req.client_phone);
    setScopeCompanyName(req.company_name || '');
    setScopeProjectTitle(req.project_title || '');
    setScopeDescription(req.project_description);
    setScopeBudgetRange(req.budget_range || '');
    setScopePreferredDeadline(req.preferred_deadline || '');

    setEditStatus(req.current_status);
    setEditPriority((req.priority || 'Medium') as RequestPriorityLevel);
    setEditSpecialist(req.specialist_name || '');
    setEditDeliveryEstimate(req.delivery_estimate || req.preferred_deadline || '');
    setStatusChangeNote('');

    setEditingAssignmentId('');
    setAssignMemberId(req.specialist_id || '');
    setAssignSpecialistName(req.specialist_name || '');
    setAssignPriority((req.priority || 'Medium') as RequestPriorityLevel);
    setAssignStartDate('');
    setAssignDeadline(req.preferred_deadline || '');
    setAssignStatus('Assigned');
    setAssignNotes('');
    setAssignTasks([]);

    const [details, notifRes] = await Promise.all([
      fetchAdminRequestDetails(req.id),
      fetchAdminNotificationLogs(req.id),
    ]);
    setHistory(details.history);
    setAuditLogs(details.auditLogs);
    setPublicUpdates(details.publicUpdates);
    setInternalNotes(details.internalNotes);
    setCommunications(details.communications);
    setQuotations(details.quotations);
    setPayments(details.payments);
    setAssignments(details.assignments);
    setFiles(details.files);
    setRequestNotificationLogs(notifRes.logs || []);

    const imageFiles = (details.files || []).filter(
      (f) =>
        /^image\/(png|jpe?g|webp)$/i.test(f.mime_type || '') ||
        /\.(png|jpe?g|webp)$/i.test(f.file_name || '')
    );
    if (imageFiles.length > 0) {
      void Promise.all(
        imageFiles.map(async (f) => {
          const signed = await getAdminPrivateFileSignedUrl(f.storage_path);
          return signed.ok && signed.signedUrl ? { id: f.id, url: signed.signedUrl } : null;
        })
      ).then((resolved) => {
        const nextMap: Record<string, string> = {};
        for (const item of resolved) {
          if (item) nextMap[item.id] = item.url;
        }
        setFilePreviewUrls(nextMap);
      });
    }

    const latestQuote = details.quotations[0];
    if (latestQuote) {
      setActiveDraftQuotationId(
        !latestQuote.is_published && !latestQuote.is_withdrawn ? latestQuote.id : null
      );
      setQuoteCurrency(latestQuote.currency || 'USD');
      setQuoteDiscountType(latestQuote.discount_type || 'none');
      setQuoteDiscountValue(Number(latestQuote.discount_value || 0));
      setQuoteDeliveryEstimate(latestQuote.delivery_estimate || req.delivery_estimate || '');
      setQuoteValidUntil(latestQuote.valid_until || '');
      setQuotePublicNotes(latestQuote.public_notes || '');
      if (latestQuote.items && latestQuote.items.length > 0) {
        setQuoteItems(
          latestQuote.items.map((it) => ({
            id: it.id,
            title: it.title,
            description: it.description || '',
            quantity: Number(it.quantity),
            unitPrice: Number(it.unit_price),
          }))
        );
      }
      setPayAgreedPrice(Number(latestQuote.total_amount || 0));
      setPayCurrency(latestQuote.currency || 'USD');
    } else {
      setActiveDraftQuotationId(null);
      setQuoteCurrency('USD');
      setQuoteDiscountType('none');
      setQuoteDiscountValue(0);
      setQuoteDeliveryEstimate(req.delivery_estimate || req.preferred_deadline || '');
      setQuoteValidUntil('');
      setQuotePublicNotes('');
      setQuoteItems([
        {
          title: req.project_title || req.service_category || 'Project Implementation',
          description: '',
          quantity: 1,
          unitPrice: 500,
        },
      ]);
      const latestPayment = details.payments[0];
      setPayAgreedPrice(latestPayment ? Number(latestPayment.agreed_price || 0) : 0);
    }

    setDetailsLoading(false);
  }, []);

  useEffect(() => {
    void loadSelectedRequestDetails(activeRequest);
  }, [activeRequest, loadSelectedRequestDetails]);

  const quotationPreview = useMemo(
    () =>
      calculateQuotationTotals({
        items: quoteItems,
        discountType: quoteDiscountType,
        discountValue: quoteDiscountValue,
      }),
    [quoteItems, quoteDiscountType, quoteDiscountValue]
  );

  const paymentSummary = useMemo(
    () =>
      calculatePaymentSummary({
        agreedPrice: payAgreedPrice,
        payments: payments.map((p) => ({
          amount: Number(p.amount),
          kind: p.payment_kind,
          verificationStatus: p.verification_status as PaymentVerificationStatus,
        })),
      }),
    [payAgreedPrice, payments]
  );

  const requiresTransitionReason = editStatus === 'Cancelled' || editStatus === 'Rejected';

  const handleSaveStatusAndFields = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRequest) return;
    const transitionCheck = validateRequestStatusTransition({
      previousStatus: activeRequest.current_status,
      nextStatus: editStatus,
      reason: statusChangeNote,
    });
    if (!transitionCheck.valid) {
      setFeedback({ type: 'err', msg: transitionCheck.error || 'Reason required.' });
      return;
    }

    setSavingStatus(true);
    setFeedback(null);

    const res = await updateAdminRequestStatusAndFields({
      requestId: activeRequest.id,
      previousStatus: activeRequest.current_status,
      newStatus: editStatus,
      priority: editPriority,
      specialistName: editSpecialist.trim() || null,
      deliveryEstimate: editDeliveryEstimate.trim() || null,
      adminNote: statusChangeNote.trim() || undefined,
    });
    setSavingStatus(false);

    if (!res.ok) {
      setFeedback({ type: 'err', msg: res.error || 'Could not update request status.' });
      return;
    }

    await loadAll();
    setFeedback({
      type: 'ok',
      msg: `Updated ${activeRequest.reference_code} to "${editStatus}" (Priority: ${editPriority}).`,
    });
  };

  const handleToggleArchiveRequest = async () => {
    if (!activeRequest) return;
    const nextArchiveState = !Boolean(activeRequest.is_archived);
    setSavingStatus(true);
    const res = await updateAdminRequestStatusAndFields({
      requestId: activeRequest.id,
      previousStatus: activeRequest.current_status,
      newStatus: activeRequest.current_status,
      isArchived: nextArchiveState,
      adminNote: nextArchiveState ? 'Archived by admin.' : 'Restored from archive by admin.',
    });
    setSavingStatus(false);
    if (!res.ok) {
      setFeedback({ type: 'err', msg: res.error || 'Could not update archive status.' });
      return;
    }
    await loadAll();
    setFeedback({
      type: 'ok',
      msg: nextArchiveState
        ? `${activeRequest.reference_code} moved to archive.`
        : `${activeRequest.reference_code} restored to active queue.`,
    });
  };

  const handleSaveScopeDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRequest) return;
    setSavingScope(true);
    setFeedback(null);
    const res = await updateAdminRequestDetails({
      requestId: activeRequest.id,
      clientName: scopeClientName,
      clientEmail: scopeClientEmail,
      clientPhone: scopeClientPhone,
      clientWhatsapp: scopeClientWhatsapp,
      companyName: scopeCompanyName,
      projectTitle: scopeProjectTitle,
      projectDescription: scopeDescription,
      budgetRange: scopeBudgetRange,
      preferredDeadline: scopePreferredDeadline,
      deliveryEstimate: editDeliveryEstimate,
    });
    setSavingScope(false);
    if (!res.ok) {
      setFeedback({ type: 'err', msg: res.error || 'Could not update request details.' });
      return;
    }
    setEditingScope(false);
    await loadAll();
    setFeedback({
      type: 'ok',
      msg: `Client & project scope details updated for ${activeRequest.reference_code}.`,
    });
  };

  const handleSaveAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRequest || !assignSpecialistName.trim()) {
      setFeedback({ type: 'err', msg: 'Select or enter a team specialist name.' });
      return;
    }
    setSavingAssignment(true);
    const res = await saveAdminRequestAssignment({
      id: editingAssignmentId || undefined,
      requestId: activeRequest.id,
      teamMemberId: assignMemberId || null,
      specialistName: assignSpecialistName.trim(),
      priority: assignPriority,
      startDate: assignStartDate || null,
      deadline: assignDeadline || null,
      tasks: assignTasks,
      status: assignStatus,
      notes: assignNotes,
    });
    setSavingAssignment(false);
    if (!res.ok) {
      setFeedback({ type: 'err', msg: res.error || 'Could not save specialist assignment.' });
      return;
    }
    setEditingAssignmentId('');
    setNewTaskTitle('');
    await loadAll();
    await loadSelectedRequestDetails(activeRequest);
    setFeedback({
      type: 'ok',
      msg: `Assigned ${assignSpecialistName.trim()} to ${activeRequest.reference_code}.`,
    });
  };

  const handleToggleAssignmentTask = async (
    assignment: RequestAssignmentEntry,
    taskId: string
  ) => {
    const nextTasks = (assignment.tasks || []).map((t) =>
      t.id === taskId ? { ...t, completed: !t.completed } : t
    );
    const res = await saveAdminRequestAssignment({
      id: assignment.id,
      requestId: assignment.request_id,
      teamMemberId: assignment.team_member_id,
      specialistName: assignment.specialist_name,
      priority: assignment.priority,
      startDate: assignment.start_date,
      deadline: assignment.deadline,
      tasks: nextTasks,
      status: assignment.status,
      notes: assignment.notes,
    });
    if (res.ok && activeRequest) {
      await loadSelectedRequestDetails(activeRequest);
    }
  };

  const handleDeleteAssignment = async (assignmentId: string) => {
    if (!activeRequest) return;
    const res = await deleteAdminRequestAssignment(assignmentId);
    if (!res.ok) {
      setFeedback({ type: 'err', msg: res.error || 'Could not remove assignment.' });
      return;
    }
    await loadSelectedRequestDetails(activeRequest);
    setFeedback({ type: 'ok', msg: 'Assignment removed.' });
  };

  const handlePublishPublicUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRequest || !publicUpdateTitle.trim() || !publicUpdateMsg.trim()) return;
    setSavingNote(true);
    const res = await publishAdminRequestUpdate({
      requestId: activeRequest.id,
      title: publicUpdateTitle,
      message: publicUpdateMsg,
      statusAtTime: activeRequest.current_status,
    });
    setSavingNote(false);
    if (!res.ok) {
      setFeedback({ type: 'err', msg: res.error || 'Could not publish public update.' });
      return;
    }
    setPublicUpdateTitle('');
    setPublicUpdateMsg('');
    await loadSelectedRequestDetails(activeRequest);
    setFeedback({
      type: 'ok',
      msg: `Published progress update for ${activeRequest.reference_code} on public tracking.`,
    });
  };

  const handleAddInternalNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRequest || !internalNoteText.trim()) return;
    setSavingNote(true);
    const res = await addAdminInternalNote({
      requestId: activeRequest.id,
      note: internalNoteText,
    });
    setSavingNote(false);
    if (!res.ok) {
      setFeedback({ type: 'err', msg: res.error || 'Could not save internal note.' });
      return;
    }
    setInternalNoteText('');
    await loadSelectedRequestDetails(activeRequest);
    setFeedback({ type: 'ok', msg: 'Private internal note saved (never visible publicly).' });
  };

  const handleSaveQuotation = async (publish: boolean, asNewVersion = false) => {
    if (!activeRequest) return;
    if (!quotationPreview.valid) {
      setFeedback({
        type: 'err',
        msg: quotationPreview.error || 'Fix quotation items before saving.',
      });
      return;
    }
    setSavingQuotation(true);
    setFeedback(null);

    const res = await saveAdminServerQuotation({
      requestId: activeRequest.id,
      quotationId: asNewVersion ? null : activeDraftQuotationId,
      currency: quoteCurrency,
      discountType: quoteDiscountType,
      discountValue: Number(quoteDiscountValue) || 0,
      deliveryEstimate: quoteDeliveryEstimate.trim(),
      validUntil: quoteValidUntil || null,
      publicNotes: quotePublicNotes.trim(),
      publish,
      items: quoteItems,
    });
    setSavingQuotation(false);

    if (!res.ok) {
      setFeedback({ type: 'err', msg: res.error || 'Could not save quotation.' });
      return;
    }

    await loadAll();
    await loadSelectedRequestDetails(activeRequest);
    setFeedback({
      type: 'ok',
      msg: publish
        ? `Published quotation (${formatMoney(res.totalAmount || quotationPreview.totalAmount, quoteCurrency)}) for ${activeRequest.reference_code}.`
        : `Saved draft quotation (${formatMoney(res.totalAmount || quotationPreview.totalAmount, quoteCurrency)}).`,
    });
  };

  const handleWithdrawQuotation = async (quotationId: string) => {
    if (!activeRequest) return;
    setSavingQuotation(true);
    const res = await withdrawAdminQuotation(quotationId);
    setSavingQuotation(false);
    if (!res.ok) {
      setFeedback({ type: 'err', msg: res.error || 'Could not withdraw quotation.' });
      return;
    }
    await loadSelectedRequestDetails(activeRequest);
    setFeedback({
      type: 'ok',
      msg: `Withdrew published quotation for ${activeRequest.reference_code}. It is now hidden from /track.`,
    });
  };

  const handleLogCommunication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRequest || !commSummary.trim()) return;
    setSavingComm(true);
    const res = await logAdminCommunication({
      requestId: activeRequest.id,
      channel: commChannel,
      direction: commDirection,
      subject: commSubject.trim() || undefined,
      summary: commSummary.trim(),
      followUpDate: commFollowUpDate || null,
      deliveryStatus: 'logged',
    });
    setSavingComm(false);
    if (!res.ok) {
      setFeedback({ type: 'err', msg: res.error || 'Could not log communication.' });
      return;
    }
    setCommSubject('');
    setCommSummary('');
    setCommFollowUpDate('');
    await loadSelectedRequestDetails(activeRequest);
    setFeedback({ type: 'ok', msg: 'Private communication entry recorded in audit log.' });
  };

  const handleUploadPayEvidenceFile = async (file: File | null) => {
    if (!activeRequest || !file) return;
    setUploadingPayEvidence(true);
    const res = await uploadAdminPaymentEvidence({
      requestId: activeRequest.id,
      file,
    });
    setUploadingPayEvidence(false);
    if (!res.ok) {
      setFeedback({ type: 'err', msg: res.error });
      return;
    }
    setPayEvidenceUrl(res.storagePath);
    setFeedback({ type: 'ok', msg: `Uploaded payment evidence "${file.name}" to private storage.` });
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRequest) return;
    const check = validatePaymentEntryInput({
      amount: Number(payAmount),
      kind: payKind,
      verificationStatus: payVerifStatus,
      transactionReference: payReference,
      evidenceUrl: payEvidenceUrl,
    });
    if (!check.valid) {
      setFeedback({ type: 'err', msg: check.error || 'Invalid payment entry.' });
      return;
    }

    setSavingPayment(true);
    const res = await recordAdminPaymentEntry({
      requestId: activeRequest.id,
      agreedPrice: Number(payAgreedPrice) || 0,
      amount: Number(payAmount),
      currency: payCurrency,
      paymentKind: payKind,
      paymentMethod: payMethod.trim() || 'Bank Transfer',
      paymentDate: payDate,
      transactionReference: payReference.trim(),
      evidenceUrl: payEvidenceUrl.trim(),
      verificationStatus: payVerifStatus,
      notes: payNotes.trim() || undefined,
    });
    setSavingPayment(false);
    if (!res.ok) {
      setFeedback({ type: 'err', msg: res.error || 'Could not record payment entry.' });
      return;
    }
    setPayAmount(0);
    setPayReference('');
    setPayEvidenceUrl('');
    setPayNotes('');
    await loadSelectedRequestDetails(activeRequest);
    setFeedback({
      type: 'ok',
      msg: `Payment entry (${payKind}) recorded for ${activeRequest.reference_code}.`,
    });
  };

  const handleUploadDeliverableToRequest = async (file: File | null) => {
    if (!activeRequest || !file) return;
    setUploadingReqFile(true);
    const res = await uploadAdminDeliverableFile({
      requestId: activeRequest.id,
      file,
      publishToClient: publishFileToClient,
    });
    setUploadingReqFile(false);
    if (!res.ok) {
      setFeedback({ type: 'err', msg: res.error || 'File upload failed.' });
      return;
    }
    await loadSelectedRequestDetails(activeRequest);
    setFeedback({
      type: 'ok',
      msg: `Uploaded deliverable "${file.name}" to private storage.`,
    });
  };

  const handleDownloadPrivateFile = async (file: { storage_path: string; file_name: string; mime_type: string }) => {
    const res = await getAdminPrivateFileSignedUrl(file.storage_path);
    if (!res.ok || !res.signedUrl) {
      setFeedback({ type: 'err', msg: res.error || 'Unable to generate signed download URL.' });
      return;
    }
    const dl = await triggerVerifiedDownload({
      title: file.file_name,
      fileKind: file.mime_type,
      rawUrl: res.signedUrl,
    });
    setFeedback({ type: 'ok', msg: dl.message });
  };

  const handleOpenImagePreview = async (file: RequestFileEntry) => {
    const existing = filePreviewUrls[file.id];
    if (existing) {
      setPreviewModalFile({ file, url: existing });
      return;
    }
    const signed = await getAdminPrivateFileSignedUrl(file.storage_path);
    if (!signed.ok || !signed.signedUrl) {
      setFeedback({ type: 'err', msg: signed.error || 'Unable to load preview URL.' });
      return;
    }
    setFilePreviewUrls((prev) => ({ ...prev, [file.id]: signed.signedUrl! }));
    setPreviewModalFile({ file, url: signed.signedUrl });
  };

  const handleDeletePrivateFile = async (file: RequestFileEntry) => {
    setDeletingFileId(file.id);
    const res = await deleteAdminRequestFile(file.id, file.storage_path);
    setDeletingFileId(null);
    setConfirmDeleteFileId(null);
    if (!res.ok) {
      setFeedback({ type: 'err', msg: res.error || 'Unable to delete attachment.' });
      return;
    }
    setFeedback({ type: 'ok', msg: `Deleted "${file.file_name}" from private storage.` });
    if (activeRequest) {
      await loadSelectedRequestDetails(activeRequest);
    }
  };

  const handleRetryNotification = async (logId: string) => {
    setRetryingNotifId(logId);
    const res = await retryAdminNotificationLog(logId);
    setRetryingNotifId(null);
    if (!res.ok) {
      setFeedback({ type: 'err', msg: res.error || 'Failed to resend admin notification.' });
    } else {
      setFeedback({
        type: 'ok',
        msg: 'Official admin notification email dispatched to nitroxtechnologybd@gmail.com.',
      });
    }
    if (activeRequest) {
      const notifRes = await fetchAdminNotificationLogs(activeRequest.id);
      setRequestNotificationLogs(notifRes.logs || []);
    }
  };

  const handleReissueSecret = async () => {
    if (!activeRequest) return;
    setReissuingSecret(true);
    setFeedback(null);
    const res = await reissueAdminTrackingSecret(activeRequest.id);
    setReissuingSecret(false);
    if (!res.ok || !res.trackingSecret) {
      setFeedback({ type: 'err', msg: res.error || 'Unable to regenerate tracking secret.' });
      return;
    }
    setReissuedSecret({
      code: res.referenceCode || activeRequest.reference_code,
      secret: res.trackingSecret,
    });
    setFeedback({
      type: 'ok',
      msg: `New one-time Tracking Secret generated for ${activeRequest.reference_code}. Share securely with the verified client.`,
    });
  };

  // Legacy Handlers
  const activeLegacyOrder =
    legacyOrders.find((o) => o.id === selectedOrderId) || legacyOrders[0] || null;
  const activeLegacyBooking =
    legacyBookings.find((b) => b.id === selectedBookingId) || legacyBookings[0] || null;

  useEffect(() => {
    if (!activeLegacyOrder) return;
    setOrderStatus(normalizeDisplayOrderStatus(activeLegacyOrder.order_status || activeLegacyOrder.status));
    setProgressPercent(activeLegacyOrder.progress_percent || 0);
    setQuotationStatus(activeLegacyOrder.quotation_status);
    setQuotationAmount(activeLegacyOrder.quotation_amount || '');
    setQuotationNotes(activeLegacyOrder.quotation_notes || '');
    setAssignedSpecialistName(activeLegacyOrder.preferred_specialist_name || '');
    void fetchOrderMessages(activeLegacyOrder.id).then(setLegacyMessages);
    void fetchOrderDeliverables(activeLegacyOrder.id).then(setLegacyDeliverables);
  }, [activeLegacyOrder]);

  useEffect(() => {
    if (!activeLegacyBooking) return;
    setBookingStatus(activeLegacyBooking.status || 'Pending');
    setBookingAdminNotes(activeLegacyBooking.admin_notes || '');
  }, [activeLegacyBooking]);

  const handleSaveLegacyOrderUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLegacyOrder) return;
    setSavingOrder(true);
    const res = await updateServiceOrderPatch(activeLegacyOrder.id, {
      order_status: orderStatus,
      progress_percent: Number(progressPercent) || 0,
      quotation_status: quotationStatus,
      quotation_amount: quotationAmount.trim() || null,
      quotation_notes: quotationNotes.trim() || null,
      preferred_specialist_name: assignedSpecialistName.trim() || null,
    });
    setSavingOrder(false);
    if (!res.success) {
      setFeedback({ type: 'err', msg: res.error || 'Failed to update legacy order.' });
      return;
    }
    await loadAll();
    setFeedback({ type: 'ok', msg: `Legacy order ${activeLegacyOrder.order_code} updated.` });
  };

  const handleSaveLegacyBookingUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLegacyBooking) return;
    setSavingBooking(true);
    const res = await updateSpecialistBookingPatch(activeLegacyBooking.id, {
      status: bookingStatus,
      admin_notes: bookingAdminNotes.trim() || null,
    });
    setSavingBooking(false);
    if (!res.success) {
      setFeedback({ type: 'err', msg: res.error || 'Failed to update legacy booking.' });
      return;
    }
    await loadAll();
    setFeedback({ type: 'ok', msg: `Legacy booking ${activeLegacyBooking.booking_code} updated.` });
  };

  const handleSendLegacyReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLegacyOrder || !replyText.trim()) return;
    const res = await sendOrderMessage({
      order_id: activeLegacyOrder.id,
      sender_role: 'admin',
      sender_name: `${assignedSpecialistName || 'NITROX Admin'} (Agency Desk)`,
      message: replyText.trim(),
    });
    if (res.success) {
      setReplyText('');
      const nextMsgs = await fetchOrderMessages(activeLegacyOrder.id);
      setLegacyMessages(nextMsgs);
    }
  };

  const handleUploadLegacyDeliverable = async (file: File | null) => {
    if (!file) return;
    setUploadingDeliv(true);
    const upRes = await uploadMediaWithFallback(file, {
      preferredBucket: WEBSITE_MEDIA_BUCKET,
      folder: 'deliverables',
      maxSizeMb: 100,
    });
    setUploadingDeliv(false);
    if (!upRes.success || !upRes.publicUrl) {
      setFeedback({ type: 'err', msg: upRes.error || 'Deliverable upload failed.' });
      return;
    }
    setDelivUrl(upRes.publicUrl);
    setDelivSize(
      file.size >= 1024 * 1024
        ? `${(file.size / (1024 * 1024)).toFixed(2)} MB`
        : `${(file.size / 1024).toFixed(1)} KB`
    );
    if (!delivTitle.trim()) setDelivTitle(file.name);
  };

  const handlePublishLegacyDeliverable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLegacyOrder || !delivTitle.trim() || !delivUrl.trim()) return;
    const res = await createOrderDeliverable({
      order_id: activeLegacyOrder.id,
      title: delivTitle.trim(),
      file_kind: delivKind,
      file_url: delivUrl.trim(),
      file_size_label: delivSize.trim() || undefined,
      version_label: delivVersion.trim() || '1.0.0',
      uploaded_by_name: assignedSpecialistName || 'NITROX Admin',
    });
    if (res.success) {
      setDelivTitle('');
      setDelivUrl('');
      setDelivSize('');
      setLegacyDeliverables(await fetchOrderDeliverables(activeLegacyOrder.id));
      setFeedback({ type: 'ok', msg: 'Legacy deliverable published.' });
    }
  };

  return (
    <div className="max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white flex items-center gap-2.5">
            <ShoppingBag className="w-6 h-6 text-[#B7FF00]" />
            <span>
              {initialSection === 'quotations'
                ? 'Quotations & Project Pricing Manager'
                : initialSection === 'deliverables'
                ? 'Client Deliverables & Release Files Manager'
                : 'Client Orders, Bookings & Custom Project Requests'}
            </span>
          </h1>
          <p className="text-xs text-[#7C8794] mt-1">
            Manage guest Service Orders (NTR-ORD), Specialist Bookings (NTR-BKG), Custom Project
            Requests (NTR-CUS), team assignments, authoritative quotations, payment ledger, and
            private deliverables in Supabase.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-mono text-white inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5 text-[#B7FF00]" />
          <span>Refresh Data</span>
        </button>
      </div>

      {/* Top Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 pb-3">
        <button
          type="button"
          onClick={() => setMainTab('requests')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-mono font-bold transition-colors cursor-pointer ${
            mainTab === 'requests'
              ? 'bg-[#B7FF00] text-[#080D12]'
              : 'bg-[#111820] text-[#B8C2CC] hover:text-white'
          }`}
        >
          <ShoppingBag className="w-3.5 h-3.5" />
          <span>Client Requests ({requests.length})</span>
        </button>
        {legacyOrders.length > 0 && (
          <button
            type="button"
            onClick={() => setMainTab('legacy_orders')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-mono font-bold transition-colors cursor-pointer ${
              mainTab === 'legacy_orders'
                ? 'bg-[#B7FF00] text-[#080D12]'
                : 'bg-[#111820] text-[#B8C2CC] hover:text-white'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Legacy Orders ({legacyOrders.length})</span>
          </button>
        )}
        {legacyBookings.length > 0 && (
          <button
            type="button"
            onClick={() => setMainTab('legacy_bookings')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-mono font-bold transition-colors cursor-pointer ${
              mainTab === 'legacy_bookings'
                ? 'bg-[#B7FF00] text-[#080D12]'
                : 'bg-[#111820] text-[#B8C2CC] hover:text-white'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Legacy Bookings ({legacyBookings.length})</span>
          </button>
        )}
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-xl flex items-center gap-2.5 text-xs ${
            feedback.type === 'ok'
              ? 'bg-[#22C55E]/10 border border-[#22C55E]/30 text-[#22C55E]'
              : 'bg-[#EF4444]/10 border border-[#EF4444]/30 text-[#EF4444]'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.msg}</span>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 1: UNIFIED GUEST CLIENT REQUESTS COMMAND CENTER                  */}
      {/* ===================================================================== */}
      {mainTab === 'requests' ? (
        loading ? (
          showListSkeleton ? (
            <AdminSplitWorkbenchSkeleton testId="nitrox-skeleton-admin-orders" />
          ) : (
            <SectionPendingPlaceholder minHeightClass="min-h-[320px]" />
          )
        ) : (
          <div className="space-y-4">
            {/* Search, Filter & Sort Strip */}
            <div className="bg-[#111820] border border-white/10 rounded-2xl p-4 space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: 'All Types' },
                      { id: 'service_order', label: 'Service Orders' },
                      { id: 'specialist_booking', label: 'Specialist Bookings' },
                      { id: 'custom_project', label: 'Custom Projects' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setTypeFilter(t.id);
                        setRequestsPage(1);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold cursor-pointer ${
                        typeFilter === t.id
                          ? 'bg-[#B7FF00] text-[#080D12]'
                          : 'bg-[#080D12] text-[#B8C2CC] hover:text-white border border-white/10'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div className="relative flex-1 lg:max-w-xs">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#B7FF00]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setRequestsPage(1);
                    }}
                    placeholder="Search NTR-code, client, email, phone..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#080D12] border border-white/15 text-xs text-white placeholder-[#7C8794]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                <select
                  aria-label="Filter by workflow status"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value as 'all' | RequestWorkflowStatus);
                    setRequestsPage(1);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-[#080D12] border border-white/15 text-xs text-white"
                >
                  <option value="all">All Statuses</option>
                  {REQUEST_WORKFLOW_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by priority"
                  value={priorityFilter}
                  onChange={(e) => {
                    setPriorityFilter(e.target.value as 'all' | RequestPriorityLevel);
                    setRequestsPage(1);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-[#080D12] border border-white/15 text-xs text-white"
                >
                  <option value="all">All Priorities</option>
                  {REQUEST_PRIORITY_LEVELS.map((p) => (
                    <option key={p} value={p}>
                      Priority: {p}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by archive status"
                  value={archiveFilter}
                  onChange={(e) => {
                    setArchiveFilter(e.target.value as 'active' | 'archived' | 'all');
                    setRequestsPage(1);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-[#080D12] border border-white/15 text-xs text-white"
                >
                  <option value="active">Active Queue</option>
                  <option value="archived">Archived Only</option>
                  <option value="all">Active + Archived</option>
                </select>

                <select
                  aria-label="Sort requests"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOrderOption)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#080D12] border border-white/15 text-xs text-white"
                >
                  <option value="newest">Sort: Newest First</option>
                  <option value="oldest">Sort: Oldest First</option>
                  <option value="priority">Sort: Highest Priority</option>
                  <option value="status">Sort: Workflow Status</option>
                </select>

                <div className="flex items-center gap-1.5 text-xs text-[#9AA7B4]">
                  <span>From</span>
                  <input
                    type="date"
                    aria-label="Filter from date"
                    value={dateFrom}
                    onChange={(e) => {
                      setDateFrom(e.target.value);
                      setRequestsPage(1);
                    }}
                    className="px-2 py-1 rounded-lg bg-[#080D12] border border-white/15 text-xs text-white"
                  />
                  <span>To</span>
                  <input
                    type="date"
                    aria-label="Filter to date"
                    value={dateTo}
                    onChange={(e) => {
                      setDateTo(e.target.value);
                      setRequestsPage(1);
                    }}
                    className="px-2 py-1 rounded-lg bg-[#080D12] border border-white/15 text-xs text-white"
                  />
                </div>
              </div>
            </div>

            {filteredRequests.length === 0 ? (
              <div className="p-8 bg-[#111820] border border-white/10 rounded-2xl text-center space-y-2">
                <p className="text-sm font-bold text-white">No Matching Client Requests</p>
                <p className="text-xs text-[#7C8794]">
                  Guest requests submitted on <code className="text-[#B7FF00]">/order</code> or
                  project customization modals appear here once Migration 029 is applied in Supabase.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Left 4 cols: Paginated Request List */}
                <div className="lg:col-span-4 bg-[#111820] border border-white/10 rounded-2xl p-4 space-y-2.5">
                  <p className="text-xs font-mono font-bold uppercase text-[#B7FF00]">
                    Requests ({filteredRequests.length})
                  </p>
                  {paginatedRequests.map((req) => {
                    const active = activeRequest?.id === req.id;
                    const prio = (req.priority || 'Medium') as RequestPriorityLevel;
                    return (
                      <button
                        key={req.id}
                        type="button"
                        onClick={() => setSelectedRequestId(req.id)}
                        className={`w-full p-3.5 rounded-xl border text-left transition-colors space-y-1.5 cursor-pointer ${
                          active
                            ? 'bg-[#B7FF00]/20 border-[#B7FF00] text-white'
                            : 'bg-[#080D12] border-white/10 text-[#B8C2CC] hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                          <span className="font-bold text-[#B7FF00]">{req.reference_code}</span>
                          <div className="flex items-center gap-1">
                            {req.is_archived && (
                              <span className="px-1.5 py-0.5 rounded bg-white/10 text-[9px] text-white/70 uppercase">
                                Archived
                              </span>
                            )}
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] uppercase ${
                                prio === 'Urgent'
                                  ? 'bg-red-500/20 text-red-300'
                                  : prio === 'High'
                                  ? 'bg-amber-500/20 text-amber-300'
                                  : prio === 'Low'
                                  ? 'bg-slate-500/20 text-slate-300'
                                  : 'bg-white/10 text-white/70'
                              }`}
                            >
                              {prio}
                            </span>
                          </div>
                        </div>
                        <p className="font-display text-sm font-bold text-white truncate">
                          {req.project_title || req.service_category || REQUEST_TYPE_LABELS[req.request_type]}
                        </p>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[#7C8794]">
                          <span className="truncate">
                            {req.client_name} · {req.client_phone}
                          </span>
                          <span className="text-white/80 font-mono shrink-0">{req.current_status}</span>
                        </div>
                      </button>
                    );
                  })}

                  {filteredRequests.length > PAGE_SIZE && (
                    <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[11px] text-[#B8C2CC]">
                      <button
                        type="button"
                        disabled={safeReqPage <= 1}
                        onClick={() => setRequestsPage((p) => Math.max(1, p - 1))}
                        className="px-2.5 py-1 rounded border border-white/15 bg-[#080D12] disabled:opacity-40"
                      >
                        Prev
                      </button>
                      <span className="font-mono">
                        {safeReqPage} / {totalReqPages}
                      </span>
                      <button
                        type="button"
                        disabled={safeReqPage >= totalReqPages}
                        onClick={() => setRequestsPage((p) => Math.min(totalReqPages, p + 1))}
                        className="px-2.5 py-1 rounded border border-white/15 bg-[#080D12] disabled:opacity-40"
                      >
                        Next
                      </button>
                    </div>
                  )}
                </div>

                {/* Right 8 cols: Active Request Detail & Controls */}
                {activeRequest && (
                  <div className="lg:col-span-8 space-y-5">
                    {/* Request Header & Detail Section Tabs */}
                    <div className="bg-[#111820] border border-white/10 rounded-2xl p-5 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                            <span className="font-bold text-[#B7FF00]">
                              {activeRequest.reference_code}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-white/10 text-white">
                              {REQUEST_TYPE_LABELS[activeRequest.request_type]}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-[#B7FF00]/20 text-[#B7FF00]">
                              {activeRequest.current_status}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-[#164BFF]/30 text-[#B8C2CC]">
                              {activeRequest.priority || 'Medium'} Priority
                            </span>
                            {activeRequest.is_archived && (
                              <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300">
                                Archived
                              </span>
                            )}
                          </div>
                          <h2 className="font-display text-lg font-bold text-white mt-1">
                            {activeRequest.project_title ||
                              activeRequest.service_category ||
                              'Client Request'}
                          </h2>
                          <p className="text-xs text-[#9AA7B4]">
                            Submitted {new Date(activeRequest.created_at).toLocaleString()} · Contact via{' '}
                            <strong className="text-white">{activeRequest.contact_preference}</strong>
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <a
                            href={`mailto:${encodeURIComponent(activeRequest.client_email)}?subject=${encodeURIComponent(`NITROX Update — ${activeRequest.reference_code}`)}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#080D12] border border-white/15 hover:border-[#B7FF00] text-xs font-semibold text-white"
                          >
                            <Mail className="w-3.5 h-3.5 text-[#B7FF00]" />
                            <span>Email</span>
                          </a>
                          <a
                            href={`https://wa.me/${(activeRequest.client_whatsapp || activeRequest.client_phone).replace(/[^0-9]/g, '')}?text=${encodeURIComponent(`Hello ${activeRequest.client_name}, regarding your NITROX request ${activeRequest.reference_code}:`)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#080D12] border border-white/15 hover:border-[#B7FF00] text-xs font-semibold text-white"
                          >
                            <PhoneCall className="w-3.5 h-3.5 text-[#B7FF00]" />
                            <span>WhatsApp</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => void handleToggleArchiveRequest()}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#080D12] border border-white/15 hover:border-amber-400 text-xs font-semibold text-white cursor-pointer"
                          >
                            <Archive className="w-3.5 h-3.5 text-amber-300" />
                            <span>{activeRequest.is_archived ? 'Unarchive' : 'Archive'}</span>
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {(
                          [
                            { id: 'overview', label: 'Overview & Status' },
                            { id: 'assignments', label: `Assignments (${assignments.length})` },
                            { id: 'updates', label: `Updates & Notes (${publicUpdates.length}/${internalNotes.length})` },
                            { id: 'quotation', label: `Quotation Builder (${quotations.length})` },
                            { id: 'payments', label: `Comms & Payments (${payments.length})` },
                            { id: 'files', label: `Files & Secret (${files.length})` },
                          ] as const
                        ).map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setDetailTab(tab.id)}
                            className={`px-3.5 py-1.5 rounded-lg text-xs font-mono font-bold cursor-pointer ${
                              detailTab === tab.id
                                ? 'bg-[#B7FF00] text-[#080D12]'
                                : 'bg-[#080D12] text-[#B8C2CC] hover:text-white border border-white/10'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {detailsLoading ? (
                      showDetailsSkeleton ? (
                        <div
                          data-testid="nitrox-skeleton-admin-order-details"
                          className="bg-[#080E22] border border-[#164BFF]/25 rounded-2xl p-6 space-y-4"
                        >
                          <div className="flex items-center justify-between border-b border-white/10 pb-3">
                            <SkeletonBlock className="h-5 w-44 rounded-md" accent="lime" />
                            <SkeletonBlock className="h-8 w-28 rounded-lg" />
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <SkeletonBlock className="h-16 rounded-xl" />
                            <SkeletonBlock className="h-16 rounded-xl" />
                            <SkeletonBlock className="h-16 rounded-xl" />
                            <SkeletonBlock className="h-16 rounded-xl" />
                          </div>
                          <SkeletonBlock className="h-28 rounded-xl" accent="none" />
                        </div>
                      ) : (
                        <SectionPendingPlaceholder minHeightClass="min-h-[220px]" />
                      )
                    ) : detailTab === 'overview' ? (
                      <div className="space-y-5">
                        {/* Client & Scope Summary (+ Inline Edit Toggle) */}
                        <div className="bg-[#111820] border border-white/10 rounded-2xl p-6 space-y-4 text-xs">
                          <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                            <span className="font-display text-sm font-bold text-white">
                              Client &amp; Project Scope
                            </span>
                            <button
                              type="button"
                              onClick={() => setEditingScope((v) => !v)}
                              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#080D12] border border-white/15 hover:border-[#B7FF00] text-xs text-[#B7FF00] cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>{editingScope ? 'Cancel Edit' : 'Edit Client / Scope'}</span>
                            </button>
                          </div>

                          {editingScope ? (
                            <form onSubmit={handleSaveScopeDetails} className="space-y-3">
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                  <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                                    Client Name *
                                  </label>
                                  <input
                                    type="text"
                                    required
                                    value={scopeClientName}
                                    onChange={(e) => setScopeClientName(e.target.value)}
                                    className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                                    Client Email *
                                  </label>
                                  <input
                                    type="email"
                                    required
                                    value={scopeClientEmail}
                                    onChange={(e) => setScopeClientEmail(e.target.value)}
                                    className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                                    Phone *
                                  </label>
                                  <input
                                    type="text"
                                    required
                                    value={scopeClientPhone}
                                    onChange={(e) => setScopeClientPhone(e.target.value)}
                                    className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                                    WhatsApp Number
                                  </label>
                                  <input
                                    type="text"
                                    value={scopeClientWhatsapp}
                                    onChange={(e) => setScopeClientWhatsapp(e.target.value)}
                                    className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                                    Company Name
                                  </label>
                                  <input
                                    type="text"
                                    value={scopeCompanyName}
                                    onChange={(e) => setScopeCompanyName(e.target.value)}
                                    className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                                    Project Title
                                  </label>
                                  <input
                                    type="text"
                                    value={scopeProjectTitle}
                                    onChange={(e) => setScopeProjectTitle(e.target.value)}
                                    className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                                    Budget Range
                                  </label>
                                  <input
                                    type="text"
                                    value={scopeBudgetRange}
                                    onChange={(e) => setScopeBudgetRange(e.target.value)}
                                    className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                                    Preferred Deadline
                                  </label>
                                  <input
                                    type="text"
                                    value={scopePreferredDeadline}
                                    onChange={(e) => setScopePreferredDeadline(e.target.value)}
                                    className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                                  />
                                </div>
                              </div>
                              <div>
                                <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                                  Project Description *
                                </label>
                                <textarea
                                  rows={4}
                                  required
                                  value={scopeDescription}
                                  onChange={(e) => setScopeDescription(e.target.value)}
                                  className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                                />
                              </div>
                              <div className="flex justify-end gap-2">
                                <button
                                  type="submit"
                                  disabled={savingScope}
                                  className="px-4 py-2 rounded-lg bg-[#B7FF00] text-[#080D12] font-bold text-xs cursor-pointer"
                                >
                                  {savingScope ? 'Saving...' : 'Save Scope Details'}
                                </button>
                              </div>
                            </form>
                          ) : (
                            <>
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 bg-[#080D12] p-4 rounded-xl border border-white/10">
                                <div>
                                  <p className="text-[#7C8794] font-mono">Client Name</p>
                                  <p className="font-bold text-white">{activeRequest.client_name}</p>
                                  {activeRequest.company_name && (
                                    <p className="text-[#9AA7B4]">{activeRequest.company_name}</p>
                                  )}
                                  {activeRequest.client_country && (
                                    <p className="text-[#B7FF00] font-mono text-[11px] mt-0.5">
                                      Country: {activeRequest.client_country}
                                    </p>
                                  )}
                                </div>
                                <div>
                                  <p className="text-[#7C8794] font-mono">Email</p>
                                  <p className="font-mono text-[#B7FF00] break-all">
                                    {activeRequest.client_email}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-[#7C8794] font-mono">Phone / WhatsApp</p>
                                  <p className="font-mono text-white">
                                    {activeRequest.client_phone}
                                    {activeRequest.client_whatsapp &&
                                    activeRequest.client_whatsapp !== activeRequest.client_phone
                                      ? ` / WA: ${activeRequest.client_whatsapp}`
                                      : ''}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-[#7C8794] font-mono">Service / Category</p>
                                  <p className="text-white">
                                    {activeRequest.service_category || 'General'}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-[#7C8794] font-mono">Budget Range</p>
                                  <p className="text-white">
                                    {activeRequest.budget_range || 'To Be Quoted'}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-[#7C8794] font-mono">Deadline / Time Slot</p>
                                  <p className="text-white">
                                    {activeRequest.preferred_deadline || 'Flexible'}
                                    {activeRequest.preferred_time_slot
                                      ? ` · ${activeRequest.preferred_time_slot}`
                                      : ''}
                                  </p>
                                </div>
                              </div>

                              {/* Official Admin Gmail Notification Status */}
                              <div className="p-3.5 rounded-xl bg-[#080D12] border border-white/10 flex flex-wrap items-center justify-between gap-3">
                                <div className="space-y-0.5 min-w-0">
                                  <p className="text-[10px] font-mono uppercase text-[#7C8794]">
                                    Official Admin Email Alert (nitroxtechnologybd@gmail.com)
                                  </p>
                                  {requestNotificationLogs.length === 0 ? (
                                    <p className="text-xs text-[#9AA7B4]">
                                      No delivery log recorded for this request yet.
                                    </p>
                                  ) : (
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span
                                        className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${
                                          requestNotificationLogs[0].status === 'Sent'
                                            ? 'bg-[#B7FF00]/20 text-[#B7FF00]'
                                            : requestNotificationLogs[0].status === 'Failed'
                                            ? 'bg-red-500/20 text-red-300'
                                            : 'bg-amber-500/20 text-amber-300'
                                        }`}
                                      >
                                        {requestNotificationLogs[0].status}
                                      </span>
                                      <span className="text-[11px] font-mono text-[#B8C2CC]">
                                        Attempts: {requestNotificationLogs[0].attempt_count} ·{' '}
                                        {new Date(
                                          requestNotificationLogs[0].sent_at ||
                                            requestNotificationLogs[0].created_at
                                        ).toLocaleString()}
                                      </span>
                                      {requestNotificationLogs[0].last_error && (
                                        <span className="text-[11px] text-red-300 truncate max-w-md">
                                          · {requestNotificationLogs[0].last_error}
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </div>
                                {requestNotificationLogs[0] &&
                                  requestNotificationLogs[0].status !== 'Sent' && (
                                    <button
                                      type="button"
                                      disabled={retryingNotifId === requestNotificationLogs[0].id}
                                      onClick={() =>
                                        void handleRetryNotification(requestNotificationLogs[0].id)
                                      }
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#164BFF] hover:bg-[#0E35C4] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                                    >
                                      <RefreshCw className="w-3.5 h-3.5" />
                                      <span>
                                        {retryingNotifId === requestNotificationLogs[0].id
                                          ? 'Retrying...'
                                          : 'Retry Send'}
                                      </span>
                                    </button>
                                  )}
                              </div>

                              {(activeRequest.cancellation_reason || activeRequest.rejection_reason) && (
                                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-200">
                                  <p className="font-mono text-[10px] uppercase text-red-300">
                                    {activeRequest.cancellation_reason
                                      ? 'Cancellation Reason'
                                      : 'Rejection Reason'}
                                  </p>
                                  <p className="mt-0.5">
                                    {activeRequest.cancellation_reason ||
                                      activeRequest.rejection_reason}
                                  </p>
                                </div>
                              )}

                              <div className="space-y-2">
                                <p className="text-[#7C8794] font-mono">Project Description</p>
                                <p className="text-white/90 whitespace-pre-wrap leading-relaxed bg-[#080D12] p-4 rounded-xl border border-white/10">
                                  {activeRequest.project_description}
                                </p>
                              </div>

                              {activeRequest.required_features &&
                                activeRequest.required_features.length > 0 && (
                                  <div>
                                    <p className="text-[#7C8794] font-mono mb-1.5">
                                      Requested Features / Modules
                                    </p>
                                    <div className="flex flex-wrap gap-1.5">
                                      {activeRequest.required_features.map((f) => (
                                        <span
                                          key={f}
                                          className="px-2.5 py-1 rounded bg-[#080D12] border border-white/15 text-white"
                                        >
                                          {f}
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                )}

                              {activeRequest.reference_links &&
                                activeRequest.reference_links.length > 0 && (
                                  <div>
                                    <p className="text-[#7C8794] font-mono mb-1">Reference Links</p>
                                    <div className="flex flex-wrap gap-2">
                                      {activeRequest.reference_links.map((url) => (
                                        <a
                                          key={url}
                                          href={url}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="text-[#B7FF00] underline break-all"
                                        >
                                          {url}
                                        </a>
                                      ))}
                                    </div>
                                  </div>
                                )}

                              {activeRequest.additional_instructions && (
                                <div>
                                  <p className="text-[#7C8794] font-mono">Additional Context</p>
                                  <p className="text-white/80 mt-0.5">
                                    {activeRequest.additional_instructions}
                                  </p>
                                </div>
                              )}
                            </>
                          )}
                        </div>

                        {/* Status Workflow Control */}
                        <form
                          onSubmit={handleSaveStatusAndFields}
                          className="bg-[#111820] border border-white/10 rounded-2xl p-6 space-y-4"
                        >
                          <div className="flex items-center gap-2 border-b border-white/10 pb-3">
                            <ShieldCheck className="w-4 h-4 text-[#B7FF00]" />
                            <h3 className="font-display text-base font-bold text-white">
                              12-Stage Workflow, Priority &amp; Specialist Assignment
                            </h3>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                            <div>
                              <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                                Current Status
                              </label>
                              <select
                                value={editStatus}
                                onChange={(e) =>
                                  setEditStatus(e.target.value as RequestWorkflowStatus)
                                }
                                className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                              >
                                {REQUEST_WORKFLOW_STATUSES.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                                Priority Level
                              </label>
                              <select
                                value={editPriority}
                                onChange={(e) =>
                                  setEditPriority(e.target.value as RequestPriorityLevel)
                                }
                                className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                              >
                                {REQUEST_PRIORITY_LEVELS.map((p) => (
                                  <option key={p} value={p}>
                                    {p}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                                Lead Specialist
                              </label>
                              <input
                                type="text"
                                list="nitrox-team-member-names"
                                value={editSpecialist}
                                onChange={(e) => setEditSpecialist(e.target.value)}
                                placeholder="Select or type specialist..."
                                className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                              />
                              <datalist id="nitrox-team-member-names">
                                {teamMembers.map((m) => (
                                  <option key={m.id} value={m.full_name}>
                                    {m.full_name} ({m.department || m.role_title})
                                  </option>
                                ))}
                              </datalist>
                            </div>
                            <div>
                              <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                                Delivery Estimate
                              </label>
                              <input
                                type="text"
                                value={editDeliveryEstimate}
                                onChange={(e) => setEditDeliveryEstimate(e.target.value)}
                                placeholder="e.g. 2–3 Weeks"
                                className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                              {requiresTransitionReason ? (
                                <span className="text-red-300 font-bold">
                                  Mandatory {editStatus} Reason (min 5 chars) *
                                </span>
                              ) : (
                                'Audit Reason / Note (Optional)'
                              )}
                            </label>
                            <input
                              type="text"
                              required={requiresTransitionReason}
                              value={statusChangeNote}
                              onChange={(e) => setStatusChangeNote(e.target.value)}
                              placeholder={
                                requiresTransitionReason
                                  ? `Explain why this request is marked ${editStatus}...`
                                  : 'Reason for status or priority update...'
                              }
                              className={`w-full px-3 py-2 bg-[#080D12] border rounded-lg text-xs text-white ${
                                requiresTransitionReason ? 'border-red-500/60' : 'border-white/15'
                              }`}
                            />
                          </div>

                          <div className="flex justify-end">
                            <button
                              type="submit"
                              disabled={savingStatus}
                              className="px-5 py-2 rounded-lg bg-[#B7FF00] hover:bg-[#C8FF33] text-[#080D12] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Save className="w-3.5 h-3.5" />
                              <span>{savingStatus ? 'Saving...' : 'Save Status & Assignment'}</span>
                            </button>
                          </div>
                        </form>

                        {/* Status History + Security Audit Trail */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                          <div className="bg-[#111820] border border-white/10 rounded-2xl p-6 space-y-3">
                            <div className="flex items-center gap-2">
                              <History className="w-4 h-4 text-[#B7FF00]" />
                              <h3 className="font-display text-sm font-bold text-white">
                                Status History ({history.length})
                              </h3>
                            </div>
                            {history.length === 0 ? (
                              <p className="text-xs text-[#7C8794]">No status transitions logged yet.</p>
                            ) : (
                              <div className="space-y-2 text-xs max-h-60 overflow-y-auto">
                                {history.map((h) => (
                                  <div
                                    key={h.id}
                                    className="p-3 rounded-xl bg-[#080D12] border border-white/10 space-y-1"
                                  >
                                    <div className="flex justify-between gap-2">
                                      <span className="font-mono text-[#B7FF00]">
                                        {h.previous_status ? `${h.previous_status} → ` : ''}
                                        {h.new_status}
                                      </span>
                                      <span className="text-[10px] font-mono text-[#7C8794]">
                                        {new Date(h.created_at).toLocaleString()}
                                      </span>
                                    </div>
                                    {h.note && <p className="text-white/80">{h.note}</p>}
                                    <p className="text-[10px] font-mono text-[#7C8794]">
                                      By {h.changed_by_name}
                                    </p>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="bg-[#111820] border border-white/10 rounded-2xl p-6 space-y-3">
                            <div className="flex items-center gap-2">
                              <ShieldCheck className="w-4 h-4 text-[#B7FF00]" />
                              <h3 className="font-display text-sm font-bold text-white">
                                Audit Logs ({auditLogs.length})
                              </h3>
                            </div>
                            {auditLogs.length === 0 ? (
                              <p className="text-xs text-[#7C8794]">No audit records logged yet.</p>
                            ) : (
                              <div className="space-y-2 text-xs max-h-60 overflow-y-auto">
                                {auditLogs.map((a) => (
                                  <div
                                    key={a.id}
                                    className="p-3 rounded-xl bg-[#080D12] border border-white/10 space-y-1"
                                  >
                                    <div className="flex justify-between gap-2 font-mono text-[10px]">
                                      <span className="text-[#B7FF00] uppercase">
                                        {a.actor_type}: {a.action}
                                      </span>
                                      <span className="text-[#7C8794]">
                                        {new Date(a.created_at).toLocaleString()}
                                      </span>
                                    </div>
                                    {a.actor_label && (
                                      <p className="text-white/80">Actor: {a.actor_label}</p>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    ) : detailTab === 'assignments' ? (
                      /* Dynamic Team Assignment, Deadlines & Task Checklists */
                      <div className="space-y-5">
                        <form
                          onSubmit={handleSaveAssignment}
                          className="bg-[#111820] border border-white/10 rounded-2xl p-6 space-y-4"
                        >
                          <div className="flex items-center justify-between border-b border-white/10 pb-3">
                            <div className="flex items-center gap-2">
                              <Users className="w-4 h-4 text-[#B7FF00]" />
                              <h3 className="font-display text-base font-bold text-white">
                                {editingAssignmentId
                                  ? 'Update Specialist Assignment & Tasks'
                                  : 'Assign Team Specialist, Dates & Task Checklist'}
                              </h3>
                            </div>
                            {editingAssignmentId && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingAssignmentId('');
                                  setAssignTasks([]);
                                  setAssignNotes('');
                                }}
                                className="text-xs font-mono text-[#9AA7B4] hover:text-white cursor-pointer"
                              >
                                Cancel Edit
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                                Select Team Specialist *
                              </label>
                              <select
                                value={assignMemberId}
                                onChange={(e) => {
                                  const id = e.target.value;
                                  setAssignMemberId(id);
                                  const found = teamMembers.find((m) => m.id === id);
                                  if (found) setAssignSpecialistName(found.full_name);
                                }}
                                className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                              >
                                <option value="">-- Choose Published Member --</option>
                                {teamMembers.map((m) => (
                                  <option key={m.id} value={m.id}>
                                    {m.full_name} — {m.department || m.role_title}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                                Assigned Name (Confirmed) *
                              </label>
                              <input
                                type="text"
                                required
                                value={assignSpecialistName}
                                onChange={(e) => setAssignSpecialistName(e.target.value)}
                                placeholder="e.g. Mr. Madhu sudhuon"
                                className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                                Assignment Status
                              </label>
                              <select
                                value={assignStatus}
                                onChange={(e) =>
                                  setAssignStatus(
                                    e.target.value as
                                      | 'Assigned'
                                      | 'In Progress'
                                      | 'Review'
                                      | 'Completed'
                                      | 'Reassigned'
                                  )
                                }
                                className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                              >
                                <option value="Assigned">Assigned</option>
                                <option value="In Progress">In Progress</option>
                                <option value="Review">Review</option>
                                <option value="Completed">Completed</option>
                                <option value="Reassigned">Reassigned</option>
                              </select>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                                Task Priority
                              </label>
                              <select
                                value={assignPriority}
                                onChange={(e) =>
                                  setAssignPriority(e.target.value as RequestPriorityLevel)
                                }
                                className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                              >
                                {REQUEST_PRIORITY_LEVELS.map((p) => (
                                  <option key={p} value={p}>
                                    {p}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                                Start Date
                              </label>
                              <input
                                type="date"
                                value={assignStartDate}
                                onChange={(e) => setAssignStartDate(e.target.value)}
                                className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                                Target Deadline
                              </label>
                              <input
                                type="date"
                                value={assignDeadline}
                                onChange={(e) => setAssignDeadline(e.target.value)}
                                className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                              />
                            </div>
                          </div>

                          {/* Task Checklist Builder */}
                          <div className="space-y-2">
                            <label className="block text-[11px] font-mono text-[#B8C2CC]">
                              Deliverable Task Checklist ({assignTasks.length})
                            </label>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={newTaskTitle}
                                onChange={(e) => setNewTaskTitle(e.target.value)}
                                placeholder="Add milestone or task (e.g. Database schema & RLS verification)"
                                className="flex-1 px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  if (!newTaskTitle.trim()) return;
                                  setAssignTasks((prev) => [
                                    ...prev,
                                    {
                                      id: `${Date.now()}-${prev.length}`,
                                      title: newTaskTitle.trim(),
                                      completed: false,
                                    },
                                  ]);
                                  setNewTaskTitle('');
                                }}
                                className="px-3.5 py-2 rounded-lg bg-[#080D12] border border-white/20 text-[#B7FF00] text-xs font-bold cursor-pointer"
                              >
                                + Add Task
                              </button>
                            </div>
                            {assignTasks.length > 0 && (
                              <div className="space-y-1.5 pt-1">
                                {assignTasks.map((t) => (
                                  <div
                                    key={t.id}
                                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#080D12] border border-white/10 text-xs"
                                  >
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setAssignTasks((prev) =>
                                          prev.map((x) =>
                                            x.id === t.id ? { ...x, completed: !x.completed } : x
                                          )
                                        )
                                      }
                                      className="flex items-center gap-2 text-left text-white cursor-pointer"
                                    >
                                      {t.completed ? (
                                        <CheckSquare className="w-3.5 h-3.5 text-[#B7FF00]" />
                                      ) : (
                                        <Square className="w-3.5 h-3.5 text-[#7C8794]" />
                                      )}
                                      <span className={t.completed ? 'line-through text-[#7C8794]' : ''}>
                                        {t.title}
                                      </span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setAssignTasks((prev) => prev.filter((x) => x.id !== t.id))
                                      }
                                      className="text-red-400 hover:text-red-300 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          <textarea
                            rows={2}
                            value={assignNotes}
                            onChange={(e) => setAssignNotes(e.target.value)}
                            placeholder="Internal assignment instructions or handoff notes..."
                            className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                          />

                          <div className="flex justify-end">
                            <button
                              type="submit"
                              disabled={savingAssignment}
                              className="px-5 py-2 rounded-lg bg-[#B7FF00] hover:bg-[#C8FF33] text-[#080D12] font-bold text-xs cursor-pointer"
                            >
                              {savingAssignment
                                ? 'Saving...'
                                : editingAssignmentId
                                ? 'Update Assignment'
                                : 'Save Assignment'}
                            </button>
                          </div>
                        </form>

                        {/* Existing Assignments List */}
                        <div className="bg-[#111820] border border-white/10 rounded-2xl p-6 space-y-3">
                          <h3 className="font-display text-sm font-bold text-white">
                            Active &amp; Historical Assignments ({assignments.length})
                          </h3>
                          {assignments.length === 0 ? (
                            <p className="text-xs text-[#7C8794]">
                              No structured team assignments created for this request yet.
                            </p>
                          ) : (
                            <div className="space-y-3">
                              {assignments.map((a) => (
                                <div
                                  key={a.id}
                                  className="p-4 rounded-xl bg-[#080D12] border border-white/10 space-y-2.5 text-xs"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                      <span className="font-bold text-white text-sm">
                                        {a.specialist_name}
                                      </span>
                                      <span className="px-2 py-0.5 rounded bg-[#B7FF00]/20 text-[#B7FF00] font-mono text-[10px]">
                                        {a.status}
                                      </span>
                                      <span className="px-2 py-0.5 rounded bg-white/10 text-white/80 font-mono text-[10px]">
                                        {a.priority}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingAssignmentId(a.id);
                                          setAssignMemberId(a.team_member_id || '');
                                          setAssignSpecialistName(a.specialist_name);
                                          setAssignPriority(a.priority);
                                          setAssignStartDate(a.start_date || '');
                                          setAssignDeadline(a.deadline || '');
                                          setAssignStatus(a.status);
                                          setAssignNotes(a.notes || '');
                                          setAssignTasks(a.tasks || []);
                                        }}
                                        className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/15 text-white cursor-pointer"
                                      >
                                        Edit / Reassign
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => void handleDeleteAssignment(a.id)}
                                        className="p-1.5 rounded bg-red-500/15 hover:bg-red-500/30 text-red-400 cursor-pointer"
                                        title="Remove assignment"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>

                                  {(a.start_date || a.deadline) && (
                                    <p className="font-mono text-[11px] text-[#9AA7B4]">
                                      {a.start_date ? `Start: ${a.start_date}` : ''}{' '}
                                      {a.deadline ? `· Deadline: ${a.deadline}` : ''}
                                    </p>
                                  )}

                                  {a.notes && <p className="text-white/80">{a.notes}</p>}

                                  {a.tasks && a.tasks.length > 0 && (
                                    <div className="space-y-1 pt-1 border-t border-white/10">
                                      {a.tasks.map((t) => (
                                        <button
                                          key={t.id}
                                          type="button"
                                          onClick={() => void handleToggleAssignmentTask(a, t.id)}
                                          className="flex items-center gap-2 text-left text-white/90 hover:text-white cursor-pointer"
                                        >
                                          {t.completed ? (
                                            <CheckSquare className="w-3.5 h-3.5 text-[#B7FF00]" />
                                          ) : (
                                            <Square className="w-3.5 h-3.5 text-[#7C8794]" />
                                          )}
                                          <span
                                            className={
                                              t.completed ? 'line-through text-[#7C8794]' : ''
                                            }
                                          >
                                            {t.title}
                                          </span>
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    ) : detailTab === 'updates' ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        {/* Public Tracking Updates */}
                        <div className="bg-[#111820] border border-white/10 rounded-2xl p-6 space-y-4">
                          <div className="border-b border-white/10 pb-2.5">
                            <h3 className="font-display text-base font-bold text-white">
                              Public Updates (Visible on /track)
                            </h3>
                            <p className="text-[11px] text-[#7C8794]">
                              Client sees these milestones only after unlocking with Reference Code
                              and Tracking Secret.
                            </p>
                          </div>

                          <form onSubmit={handlePublishPublicUpdate} className="space-y-3">
                            <input
                              type="text"
                              required
                              value={publicUpdateTitle}
                              onChange={(e) => setPublicUpdateTitle(e.target.value)}
                              placeholder="Update title (e.g. Architecture Review Complete)"
                              className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                            />
                            <textarea
                              rows={3}
                              required
                              value={publicUpdateMsg}
                              onChange={(e) => setPublicUpdateMsg(e.target.value)}
                              placeholder="Write client-facing progress milestone..."
                              className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                            />
                            <button
                              type="submit"
                              disabled={savingNote}
                              className="px-4 py-2 rounded-lg bg-[#B7FF00] text-[#080D12] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>Publish Public Update</span>
                            </button>
                          </form>

                          <div className="space-y-2 max-h-64 overflow-y-auto pt-2">
                            {publicUpdates.map((u) => (
                              <div
                                key={u.id}
                                className="p-3 rounded-xl bg-[#080D12] border border-white/10 text-xs space-y-1"
                              >
                                <div className="flex justify-between font-bold text-[#B7FF00]">
                                  <span>{u.title}</span>
                                  <span className="text-[10px] font-mono text-[#7C8794]">
                                    {new Date(u.created_at).toLocaleDateString()}
                                  </span>
                                </div>
                                <p className="text-white/90">{u.message}</p>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Private Internal Notes */}
                        <div className="bg-[#111820] border border-white/10 rounded-2xl p-6 space-y-4">
                          <div className="border-b border-white/10 pb-2.5 flex items-center justify-between">
                            <div>
                              <h3 className="font-display text-base font-bold text-white flex items-center gap-1.5">
                                <Lock className="w-4 h-4 text-[#B7FF00]" />
                                <span>Private Internal Admin Notes</span>
                              </h3>
                              <p className="text-[11px] text-[#7C8794]">
                                Strictly hidden from public tracking and client pages.
                              </p>
                            </div>
                          </div>

                          <form onSubmit={handleAddInternalNote} className="space-y-3">
                            <textarea
                              rows={4}
                              required
                              value={internalNoteText}
                              onChange={(e) => setInternalNoteText(e.target.value)}
                              placeholder="Internal pricing review, risk notes, specialist coordination..."
                              className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                            />
                            <button
                              type="submit"
                              disabled={savingNote}
                              className="px-4 py-2 rounded-lg bg-[#164BFF] hover:bg-[#0E35C4] text-white font-bold text-xs cursor-pointer"
                            >
                              Save Private Note
                            </button>
                          </form>

                          <div className="space-y-2 max-h-64 overflow-y-auto pt-2">
                            {internalNotes.map((n) => (
                              <div
                                key={n.id}
                                className="p-3 rounded-xl bg-[#080D12] border border-white/10 text-xs space-y-1"
                              >
                                <div className="flex justify-between font-mono text-[10px] text-[#B7FF00]">
                                  <span>{n.author_name}</span>
                                  <span>{new Date(n.created_at).toLocaleString()}</span>
                                </div>
                                <p className="text-white/90">{n.note}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    ) : detailTab === 'quotation' ? (
                      <div className="bg-[#111820] border border-white/10 rounded-2xl p-6 space-y-5">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                          <div>
                            <h3 className="font-display text-base font-bold text-white">
                              Authoritative Quotation Builder
                            </h3>
                            <p className="text-[11px] text-[#7C8794]">
                              Server computes totals atomically in Supabase. Update active drafts,
                              publish to /track, or withdraw published quotes.
                            </p>
                          </div>
                          {quotations[0] && (
                            <span className="px-2.5 py-1 rounded bg-[#080D12] border border-white/15 text-xs font-mono text-[#B7FF00]">
                              Latest v{quotations[0].version} ·{' '}
                              {quotations[0].is_withdrawn
                                ? 'Withdrawn'
                                : quotations[0].is_published
                                ? 'Published'
                                : 'Draft'}{' '}
                              · Client: {quotations[0].client_decision}
                            </span>
                          )}
                        </div>

                        {/* Line Items */}
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-mono font-bold text-[#B8C2CC]">
                              Itemized Milestones / Services
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setQuoteItems((prev) => [
                                  ...prev,
                                  { title: '', description: '', quantity: 1, unitPrice: 0 },
                                ])
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#080D12] border border-white/15 text-xs font-bold text-[#B7FF00] cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add Line Item</span>
                            </button>
                          </div>

                          {quoteItems.map((item, idx) => (
                            <div
                              key={idx}
                              className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 rounded-xl bg-[#080D12] border border-white/10 items-center"
                            >
                              <input
                                type="text"
                                placeholder="Item title *"
                                value={item.title}
                                onChange={(e) =>
                                  setQuoteItems((prev) =>
                                    prev.map((row, i) =>
                                      i === idx ? { ...row, title: e.target.value } : row
                                    )
                                  )
                                }
                                className="sm:col-span-4 px-2.5 py-1.5 rounded bg-[#111820] border border-white/15 text-xs text-white"
                              />
                              <input
                                type="text"
                                placeholder="Scope description"
                                value={item.description || ''}
                                onChange={(e) =>
                                  setQuoteItems((prev) =>
                                    prev.map((row, i) =>
                                      i === idx ? { ...row, description: e.target.value } : row
                                    )
                                  )
                                }
                                className="sm:col-span-4 px-2.5 py-1.5 rounded bg-[#111820] border border-white/15 text-xs text-white"
                              />
                              <input
                                type="number"
                                min={1}
                                step="1"
                                placeholder="Qty"
                                value={item.quantity}
                                onChange={(e) =>
                                  setQuoteItems((prev) =>
                                    prev.map((row, i) =>
                                      i === idx ? { ...row, quantity: Number(e.target.value) } : row
                                    )
                                  )
                                }
                                className="sm:col-span-1 px-2 py-1.5 rounded bg-[#111820] border border-white/15 text-xs text-white font-mono"
                              />
                              <input
                                type="number"
                                min={0}
                                step="0.01"
                                placeholder="Price"
                                value={item.unitPrice}
                                onChange={(e) =>
                                  setQuoteItems((prev) =>
                                    prev.map((row, i) =>
                                      i === idx ? { ...row, unitPrice: Number(e.target.value) } : row
                                    )
                                  )
                                }
                                className="sm:col-span-2 px-2.5 py-1.5 rounded bg-[#111820] border border-white/15 text-xs text-white font-mono"
                              />
                              <button
                                type="button"
                                disabled={quoteItems.length <= 1}
                                onClick={() =>
                                  setQuoteItems((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="sm:col-span-1 p-1.5 rounded bg-red-500/10 hover:bg-red-500/20 text-red-400 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                                title="Remove line item"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                          <div>
                            <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                              Currency
                            </label>
                            <select
                              value={quoteCurrency}
                              onChange={(e) => setQuoteCurrency(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg bg-[#080D12] border border-white/15 text-xs text-white"
                            >
                              <option value="USD">USD ($)</option>
                              <option value="BDT">BDT (৳)</option>
                              <option value="EUR">EUR (€)</option>
                              <option value="GBP">GBP (£)</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                              Discount Type
                            </label>
                            <select
                              value={quoteDiscountType}
                              onChange={(e) =>
                                setQuoteDiscountType(
                                  e.target.value as 'none' | 'fixed' | 'percentage'
                                )
                              }
                              className="w-full px-3 py-2 rounded-lg bg-[#080D12] border border-white/15 text-xs text-white"
                            >
                              <option value="none">No Discount</option>
                              <option value="fixed">Fixed Amount</option>
                              <option value="percentage">Percentage (%)</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                              Discount Value
                            </label>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={quoteDiscountValue}
                              onChange={(e) => setQuoteDiscountValue(Number(e.target.value))}
                              className="w-full px-3 py-2 rounded-lg bg-[#080D12] border border-white/15 text-xs text-white font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                              Valid Until
                            </label>
                            <input
                              type="date"
                              value={quoteValidUntil}
                              onChange={(e) => setQuoteValidUntil(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg bg-[#080D12] border border-white/15 text-xs text-white"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                              Delivery Estimate
                            </label>
                            <input
                              type="text"
                              value={quoteDeliveryEstimate}
                              onChange={(e) => setQuoteDeliveryEstimate(e.target.value)}
                              placeholder="e.g. 14 Business Days"
                              className="w-full px-3 py-2 rounded-lg bg-[#080D12] border border-white/15 text-xs text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                              Client-Visible Payment Terms &amp; Notes
                            </label>
                            <input
                              type="text"
                              value={quotePublicNotes}
                              onChange={(e) => setQuotePublicNotes(e.target.value)}
                              placeholder="e.g. 50% advance, 50% on final delivery"
                              className="w-full px-3 py-2 rounded-lg bg-[#080D12] border border-white/15 text-xs text-white"
                            />
                          </div>
                        </div>

                        {/* Preview Totals & Actions */}
                        <div className="p-4 rounded-xl bg-[#080D12] border border-white/10 flex flex-wrap items-center justify-between gap-4 text-xs">
                          <div className="space-x-4 font-mono">
                            <span className="text-[#9AA7B4]">
                              Subtotal: {formatMoney(quotationPreview.subtotal, quoteCurrency)}
                            </span>
                            <span className="text-[#B7FF00]">
                              Discount: -{formatMoney(quotationPreview.discountAmount, quoteCurrency)}
                            </span>
                            <span className="text-base font-extrabold text-[#B7FF00]">
                              Total: {formatMoney(quotationPreview.totalAmount, quoteCurrency)}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={savingQuotation}
                              onClick={() => void handleSaveQuotation(false, false)}
                              className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-white font-bold text-xs cursor-pointer"
                            >
                              {activeDraftQuotationId ? 'Update Current Draft' : 'Save Draft'}
                            </button>
                            {activeDraftQuotationId && (
                              <button
                                type="button"
                                disabled={savingQuotation}
                                onClick={() => void handleSaveQuotation(false, true)}
                                className="px-3.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-[#B8C2CC] font-bold text-xs cursor-pointer"
                              >
                                Save as New Version
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={savingQuotation}
                              onClick={() => void handleSaveQuotation(true, false)}
                              className="px-5 py-2 rounded-lg bg-[#B7FF00] hover:bg-[#C8FF33] text-[#080D12] font-bold text-xs cursor-pointer"
                            >
                              {savingQuotation ? 'Saving...' : 'Publish Quotation to Client'}
                            </button>
                          </div>
                        </div>

                        {/* Quotation Version History & Withdraw Control */}
                        {quotations.length > 0 && (
                          <div className="space-y-2 pt-2 border-t border-white/10">
                            <p className="text-xs font-mono font-bold text-[#B8C2CC]">
                              Quotation Version History ({quotations.length})
                            </p>
                            {quotations.map((q) => (
                              <div
                                key={q.id}
                                className="p-3 rounded-xl bg-[#080D12] border border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs"
                              >
                                <div>
                                  <span className="font-mono font-bold text-white">
                                    v{q.version} · {formatMoney(Number(q.total_amount), q.currency)}
                                  </span>
                                  <span className="ml-2 font-mono text-[11px] text-[#9AA7B4]">
                                    {q.is_withdrawn
                                      ? 'Withdrawn'
                                      : q.is_published
                                      ? 'Published on /track'
                                      : 'Draft'}{' '}
                                    · Client: {q.client_decision}
                                  </span>
                                  {q.client_decision_notes && (
                                    <p className="text-[#B7FF00] mt-0.5">
                                      Client note: {q.client_decision_notes}
                                    </p>
                                  )}
                                </div>
                                {q.is_published && !q.is_withdrawn && (
                                  <button
                                    type="button"
                                    disabled={savingQuotation}
                                    onClick={() => void handleWithdrawQuotation(q.id)}
                                    className="px-3 py-1 rounded-lg bg-red-500/15 hover:bg-red-500/30 border border-red-500/30 text-red-300 font-bold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Ban className="w-3 h-3" />
                                    <span>Withdraw Quotation</span>
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : detailTab === 'payments' ? (
                      <div className="space-y-5">
                        {/* Payment Ledger */}
                        <div className="bg-[#111820] border border-white/10 rounded-2xl p-6 space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                            <div className="flex items-center gap-2">
                              <DollarSign className="w-4 h-4 text-[#B7FF00]" />
                              <h3 className="font-display text-base font-bold text-white">
                                Private Payment Ledger
                              </h3>
                            </div>
                            <span className="px-2.5 py-1 rounded bg-[#080D12] border border-white/15 text-xs font-mono text-[#B7FF00]">
                              Status: {paymentSummary.recommendedStatus}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                            <div className="p-3 rounded-xl bg-[#080D12] border border-white/10">
                              <p className="text-[#7C8794] font-mono text-[10px]">Agreed Price</p>
                              <p className="font-mono font-bold text-white text-sm mt-0.5">
                                {formatMoney(paymentSummary.agreedPrice, payCurrency)}
                              </p>
                            </div>
                            <div className="p-3 rounded-xl bg-[#080D12] border border-white/10">
                              <p className="text-[#7C8794] font-mono text-[10px]">Advance Paid</p>
                              <p className="font-mono font-bold text-[#B7FF00] text-sm mt-0.5">
                                {formatMoney(paymentSummary.advancePaid, payCurrency)}
                              </p>
                            </div>
                            <div className="p-3 rounded-xl bg-[#080D12] border border-white/10">
                              <p className="text-[#7C8794] font-mono text-[10px]">Total Paid (Net)</p>
                              <p className="font-mono font-bold text-[#B7FF00] text-sm mt-0.5">
                                {formatMoney(paymentSummary.totalPaid, payCurrency)}
                              </p>
                            </div>
                            <div className="p-3 rounded-xl bg-[#080D12] border border-white/10">
                              <p className="text-[#7C8794] font-mono text-[10px]">Remaining Balance</p>
                              <p className="font-mono font-bold text-amber-300 text-sm mt-0.5">
                                {formatMoney(paymentSummary.remainingBalance, payCurrency)}
                              </p>
                            </div>
                          </div>

                          <form onSubmit={handleRecordPayment} className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2">
                            <div>
                              <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                                Agreed Price
                              </label>
                              <input
                                type="number"
                                min={0}
                                step="0.01"
                                value={payAgreedPrice}
                                onChange={(e) => setPayAgreedPrice(Number(e.target.value))}
                                className="w-full px-3 py-2 rounded-lg bg-[#080D12] border border-white/15 text-xs text-white font-mono"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                                Payment Amount *
                              </label>
                              <input
                                type="number"
                                min={0.01}
                                step="0.01"
                                required
                                value={payAmount || ''}
                                onChange={(e) => setPayAmount(Number(e.target.value))}
                                className="w-full px-3 py-2 rounded-lg bg-[#080D12] border border-white/15 text-xs text-white font-mono"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                                Kind
                              </label>
                              <select
                                value={payKind}
                                onChange={(e) =>
                                  setPayKind(
                                    e.target.value as 'advance' | 'partial' | 'final' | 'refund'
                                  )
                                }
                                className="w-full px-3 py-2 rounded-lg bg-[#080D12] border border-white/15 text-xs text-white"
                              >
                                <option value="advance">Advance</option>
                                <option value="partial">Partial</option>
                                <option value="final">Final</option>
                                <option value="refund">Refund</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                                Verification Status
                              </label>
                              <select
                                value={payVerifStatus}
                                onChange={(e) =>
                                  setPayVerifStatus(e.target.value as PaymentVerificationStatus)
                                }
                                className="w-full px-3 py-2 rounded-lg bg-[#080D12] border border-white/15 text-xs text-white"
                              >
                                {PAYMENT_VERIFICATION_STATUSES.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <input
                              type="text"
                              value={payMethod}
                              onChange={(e) => setPayMethod(e.target.value)}
                              placeholder="Method (Bank / bKash / Card)"
                              className="px-3 py-2 rounded-lg bg-[#080D12] border border-white/15 text-xs text-white"
                            />
                            <input
                              type="date"
                              value={payDate}
                              onChange={(e) => setPayDate(e.target.value)}
                              className="px-3 py-2 rounded-lg bg-[#080D12] border border-white/15 text-xs text-white"
                            />
                            <input
                              type="text"
                              value={payReference}
                              onChange={(e) => setPayReference(e.target.value)}
                              placeholder="Transaction Ref / Invoice #"
                              className="px-3 py-2 rounded-lg bg-[#080D12] border border-white/15 text-xs text-white"
                            />
                            <label className="px-3 py-2 rounded-lg bg-[#080D12] border border-dashed border-white/25 hover:border-[#B7FF00] text-xs text-[#B8C2CC] inline-flex items-center justify-center gap-1.5 cursor-pointer">
                              <Upload className="w-3.5 h-3.5 text-[#B7FF00]" />
                              <span>
                                {uploadingPayEvidence
                                  ? 'Uploading...'
                                  : payEvidenceUrl
                                  ? 'Evidence Ready'
                                  : 'Upload Receipt'}
                              </span>
                              <input
                                type="file"
                                className="hidden"
                                onChange={(e) =>
                                  void handleUploadPayEvidenceFile(e.target.files?.[0] || null)
                                }
                              />
                            </label>

                            <input
                              type="text"
                              value={payEvidenceUrl}
                              onChange={(e) => setPayEvidenceUrl(e.target.value)}
                              placeholder="Evidence storage path or HTTPS receipt URL (required if no Ref #)"
                              className="sm:col-span-2 px-3 py-2 rounded-lg bg-[#080D12] border border-white/15 text-xs text-white"
                            />
                            <input
                              type="text"
                              value={payNotes}
                              onChange={(e) => setPayNotes(e.target.value)}
                              placeholder="Payment audit notes (optional)"
                              className="px-3 py-2 rounded-lg bg-[#080D12] border border-white/15 text-xs text-white"
                            />
                            <button
                              type="submit"
                              disabled={savingPayment}
                              className="px-4 py-2 rounded-lg bg-[#B7FF00] hover:bg-[#C8FF33] text-[#080D12] font-bold text-xs cursor-pointer"
                            >
                              {savingPayment ? 'Recording...' : 'Record Payment'}
                            </button>
                          </form>

                          {payments.length > 0 && (
                            <div className="space-y-2 pt-2 border-t border-white/10">
                              {payments.map((p) => (
                                <div
                                  key={p.id}
                                  className="p-3 rounded-xl bg-[#080D12] border border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs"
                                >
                                  <div>
                                    <span className="font-mono font-bold text-[#B7FF00]">
                                      {formatMoney(Number(p.amount), p.currency)} ({p.payment_kind})
                                    </span>
                                    <span className="text-[#9AA7B4] ml-2">
                                      {p.payment_method} · {p.payment_date}
                                      {p.transaction_reference ? ` · Ref: ${p.transaction_reference}` : ''}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    {p.evidence_url && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleDownloadPrivateFile({
                                            storage_path: p.evidence_url || '',
                                            file_name: `payment-${p.id}.receipt`,
                                            mime_type: 'application/octet-stream',
                                          })
                                        }
                                        className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[#B7FF00] font-mono text-[10px] cursor-pointer"
                                      >
                                        View Evidence
                                      </button>
                                    )}
                                    <span className="px-2 py-0.5 rounded bg-white/10 font-mono text-[11px] text-white">
                                      {p.verification_status}
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Communication Audit Logger */}
                        <div className="bg-[#111820] border border-white/10 rounded-2xl p-6 space-y-4">
                          <div className="flex items-center gap-2 border-b border-white/10 pb-3">
                            <MessageSquare className="w-4 h-4 text-[#B7FF00]" />
                            <h3 className="font-display text-base font-bold text-white">
                              Client Communication Logs ({communications.length})
                            </h3>
                          </div>

                          <form onSubmit={handleLogCommunication} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                            <select
                              value={commChannel}
                              onChange={(e) =>
                                setCommChannel(e.target.value as CommunicationChannel)
                              }
                              className="px-3 py-2 rounded-lg bg-[#080D12] border border-white/15 text-xs text-white"
                            >
                              {COMMUNICATION_CHANNELS.map((ch) => (
                                <option key={ch} value={ch}>
                                  {ch}
                                </option>
                              ))}
                            </select>
                            <select
                              value={commDirection}
                              onChange={(e) =>
                                setCommDirection(e.target.value as 'outbound' | 'inbound')
                              }
                              className="px-3 py-2 rounded-lg bg-[#080D12] border border-white/15 text-xs text-white"
                            >
                              <option value="outbound">Outbound</option>
                              <option value="inbound">Inbound</option>
                            </select>
                            <input
                              type="text"
                              value={commSubject}
                              onChange={(e) => setCommSubject(e.target.value)}
                              placeholder="Subject / Topic (optional)"
                              className="px-3 py-2 rounded-lg bg-[#080D12] border border-white/15 text-xs text-white"
                            />
                            <input
                              type="date"
                              aria-label="Follow-up date"
                              title="Optional follow-up reminder date"
                              value={commFollowUpDate}
                              onChange={(e) => setCommFollowUpDate(e.target.value)}
                              className="px-3 py-2 rounded-lg bg-[#080D12] border border-white/15 text-xs text-white"
                            />
                            <input
                              type="text"
                              required
                              value={commSummary}
                              onChange={(e) => setCommSummary(e.target.value)}
                              placeholder="Summary of call, meeting, negotiation, or WhatsApp chat..."
                              className="sm:col-span-3 px-3 py-2 rounded-lg bg-[#080D12] border border-white/15 text-xs text-white"
                            />
                            <button
                              type="submit"
                              disabled={savingComm}
                              className="px-4 py-2 rounded-lg bg-[#164BFF] hover:bg-[#0E35C4] text-white font-bold text-xs cursor-pointer"
                            >
                              {savingComm ? 'Logging...' : 'Log Communication'}
                            </button>
                          </form>

                          {communications.length > 0 && (
                            <div className="space-y-2 max-h-60 overflow-y-auto pt-2 border-t border-white/10">
                              {communications.map((c) => (
                                <div
                                  key={c.id}
                                  className="p-3 rounded-xl bg-[#080D12] border border-white/10 text-xs space-y-1"
                                >
                                  <div className="flex justify-between font-mono text-[10px] text-[#B7FF00]">
                                    <span>
                                      {c.channel} ({c.direction}) · {c.delivery_status} · by{' '}
                                      {c.logged_by_name}
                                      {c.follow_up_date ? ` · Follow-up: ${c.follow_up_date}` : ''}
                                    </span>
                                    <span>{new Date(c.created_at).toLocaleString()}</span>
                                  </div>
                                  {c.subject && <p className="font-bold text-white">{c.subject}</p>}
                                  <p className="text-white/85">{c.summary}</p>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      /* Files, Deliverables & Tracking Secret Re-Issue */
                      <div className="space-y-5">
                        {/* Deliverables Upload & Private Attachments */}
                        <div className="bg-[#111820] border border-white/10 rounded-2xl p-6 space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                            <div>
                              <h3 className="font-display text-base font-bold text-white">
                                Private Attachments &amp; Client Deliverables ({files.length})
                              </h3>
                              <p className="text-[11px] text-[#7C8794]">
                                All files are stored in Supabase private storage and accessed via
                                short-lived signed URLs.
                              </p>
                            </div>
                            <label className="inline-flex items-center gap-2 text-xs text-white/80 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={publishFileToClient}
                                onChange={(e) => setPublishFileToClient(e.target.checked)}
                              />
                              <span>Publish uploaded deliverables to /track</span>
                            </label>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-[#080D12] border border-dashed border-white/20">
                            <span className="text-xs text-[#B8C2CC]">
                              Upload Deliverable Package (PDF, ZIP, PNG, JPG, WEBP, DOC, DOCX · Max
                              10 MB)
                            </span>
                            <label className="px-4 py-2 rounded-lg bg-[#B7FF00] hover:bg-[#C8FF33] text-[#080D12] text-xs font-bold cursor-pointer inline-flex items-center gap-1.5">
                              <Upload className="w-3.5 h-3.5" />
                              <span>{uploadingReqFile ? 'Uploading...' : 'Upload Deliverable'}</span>
                              <input
                                type="file"
                                className="hidden"
                                onChange={(e) =>
                                  void handleUploadDeliverableToRequest(e.target.files?.[0] || null)
                                }
                              />
                            </label>
                          </div>

                          {files.length === 0 ? (
                            <p className="text-xs text-[#7C8794] py-2">
                              No reference attachments or deliverables uploaded for this request yet.
                            </p>
                          ) : (
                            <div className="space-y-3">
                              {files.map((f) => {
                                const isImageFile =
                                  /^image\/(png|jpe?g|webp)$/i.test(f.mime_type || '') ||
                                  /\.(png|jpe?g|webp)$/i.test(f.file_name || '');
                                const thumbUrl = filePreviewUrls[f.id];
                                const isConfirmingDelete = confirmDeleteFileId === f.id;

                                return (
                                  <div
                                    key={f.id}
                                    className="p-3.5 rounded-xl bg-[#080D12] border border-white/10 space-y-2.5 text-xs"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                      <div className="flex items-center gap-3 min-w-0">
                                        {isImageFile && thumbUrl ? (
                                          <button
                                            type="button"
                                            onClick={() => void handleOpenImagePreview(f)}
                                            className="w-12 h-12 rounded-lg overflow-hidden border border-white/15 bg-black/40 shrink-0 cursor-pointer"
                                            title="Click to enlarge preview"
                                          >
                                            <img
                                              src={thumbUrl}
                                              alt={f.file_name}
                                              className="w-full h-full object-cover"
                                            />
                                          </button>
                                        ) : null}
                                        <div className="min-w-0">
                                          <div className="flex flex-wrap items-center gap-2">
                                            <span className="px-2 py-0.5 rounded bg-white/10 font-mono text-[10px] uppercase text-[#B7FF00]">
                                              {f.file_kind}
                                            </span>
                                            <span className="px-2 py-0.5 rounded bg-[#164BFF]/25 font-mono text-[10px] text-[#B7FF00]">
                                              {f.mime_type || 'application/octet-stream'}
                                            </span>
                                            <span className="font-bold text-white truncate">
                                              {f.file_name}
                                            </span>
                                          </div>
                                          <p className="text-[11px] text-[#7C8794] font-mono mt-0.5">
                                            {(f.file_size_bytes / 1024).toFixed(0)} KB · Ref:{' '}
                                            {activeRequest.reference_code} · Uploaded{' '}
                                            {new Date(f.created_at).toLocaleString()} ·{' '}
                                            {f.is_published_to_client
                                              ? 'Published to Client Tracker'
                                              : 'Verified Private Storage'}
                                          </p>
                                        </div>
                                      </div>

                                      <div className="flex flex-wrap items-center gap-2">
                                        {isImageFile && (
                                          <button
                                            type="button"
                                            onClick={() => void handleOpenImagePreview(f)}
                                            className="px-2.5 py-1.5 rounded-lg bg-[#164BFF]/25 hover:bg-[#164BFF] text-[#B8C2CC] hover:text-white inline-flex items-center gap-1 cursor-pointer"
                                          >
                                            <Eye className="w-3.5 h-3.5" />
                                            <span>Preview</span>
                                          </button>
                                        )}
                                        {f.file_kind === 'deliverable' && (
                                          <button
                                            type="button"
                                            onClick={async () => {
                                              const r = await toggleAdminFilePublishState(
                                                f.id,
                                                !f.is_published_to_client
                                              );
                                              if (r.ok) await loadSelectedRequestDetails(activeRequest);
                                            }}
                                            className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white inline-flex items-center gap-1 cursor-pointer"
                                          >
                                            {f.is_published_to_client ? (
                                              <>
                                                <EyeOff className="w-3.5 h-3.5" />
                                                <span>Unpublish</span>
                                              </>
                                            ) : (
                                              <>
                                                <Eye className="w-3.5 h-3.5 text-[#B7FF00]" />
                                                <span>Publish</span>
                                              </>
                                            )}
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => void handleDownloadPrivateFile(f)}
                                          className="px-3 py-1.5 rounded-lg bg-[#B7FF00]/20 hover:bg-[#B7FF00] text-[#B7FF00] hover:text-[#080D12] font-bold inline-flex items-center gap-1 cursor-pointer"
                                        >
                                          <Download className="w-3.5 h-3.5" />
                                          <span>Download</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setConfirmDeleteFileId(isConfirmingDelete ? null : f.id)
                                          }
                                          className="p-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/30 text-red-400 cursor-pointer"
                                          title="Delete file"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </div>

                                    {isConfirmingDelete && (
                                      <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 flex flex-wrap items-center justify-between gap-2 text-[11px] text-red-200">
                                        <span>
                                          Permanently remove "{f.file_name}" from private storage and database?
                                        </span>
                                        <div className="flex items-center gap-2">
                                          <button
                                            type="button"
                                            onClick={() => setConfirmDeleteFileId(null)}
                                            className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                                          >
                                            Cancel
                                          </button>
                                          <button
                                            type="button"
                                            disabled={deletingFileId === f.id}
                                            onClick={() => void handleDeletePrivateFile(f)}
                                            className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-700 text-white font-bold disabled:opacity-50 cursor-pointer"
                                          >
                                            {deletingFileId === f.id ? 'Deleting...' : 'Confirm Delete'}
                                          </button>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* Tracking Secret Re-issuance */}
                        <div className="bg-[#111820] border border-[#164BFF]/40 rounded-2xl p-6 space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                                <KeyRound className="w-4 h-4 text-[#B7FF00]" />
                                <span>Client Tracking Secret Management</span>
                              </h3>
                              <p className="text-xs text-[#9AA7B4] mt-0.5">
                                Tracking secrets are stored one-way hashed (SHA-256 + salt). If a
                                verified client loses their secret, generate a new replacement one
                                here (invalidates previous secret).
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={reissuingSecret}
                              onClick={() => void handleReissueSecret()}
                              className="px-4 py-2 rounded-xl bg-[#164BFF] hover:bg-[#0E35C4] text-white text-xs font-bold cursor-pointer"
                            >
                              {reissuingSecret
                                ? 'Generating...'
                                : 'Regenerate Tracking Secret'}
                            </button>
                          </div>

                          {reissuedSecret && (
                            <div className="p-4 rounded-xl bg-[#080D12] border border-[#B7FF00]/50 flex flex-wrap items-center justify-between gap-3 text-xs">
                              <div>
                                <p className="text-[#B7FF00] font-mono text-[10px]">
                                  NEW ONE-TIME SECRET FOR {reissuedSecret.code}
                                </p>
                                <p className="font-mono text-sm font-bold text-white mt-0.5">
                                  {reissuedSecret.secret}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard
                                    ?.writeText(reissuedSecret.secret)
                                    .catch(() => {});
                                  setFeedback({
                                    type: 'ok',
                                    msg: 'Copied replacement Tracking Secret to clipboard.',
                                  });
                                }}
                                className="px-3 py-1.5 rounded-lg bg-[#B7FF00] text-[#080D12] font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy Secret</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )
      ) : mainTab === 'legacy_bookings' ? (
        /* =================================================================== */
        /* TAB 2: LEGACY SPECIALIST BOOKINGS                                   */
        /* =================================================================== */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 bg-[#111820] border border-white/10 rounded-2xl p-4 space-y-2.5">
            <p className="text-xs font-mono font-bold uppercase text-[#B7FF00]">
              Legacy Specialist Bookings ({legacyBookings.length})
            </p>
            {legacyBookings.map((bk) => (
              <button
                key={bk.id}
                type="button"
                onClick={() => setSelectedBookingId(bk.id)}
                className={`w-full p-3.5 rounded-xl border text-left space-y-1 cursor-pointer ${
                  activeLegacyBooking?.id === bk.id
                    ? 'bg-[#B7FF00]/20 border-[#B7FF00] text-white'
                    : 'bg-[#080D12] border-white/10 text-[#B8C2CC]'
                }`}
              >
                <div className="flex justify-between text-xs font-mono">
                  <span className="font-bold text-[#B7FF00]">{bk.booking_code}</span>
                  <span>{bk.status}</span>
                </div>
                <p className="font-bold text-white text-sm truncate">{bk.specialist_name}</p>
                <p className="text-[11px] text-[#7C8794] truncate">
                  {bk.client_name} · {bk.preferred_date}
                </p>
              </button>
            ))}
          </div>

          {activeLegacyBooking && (
            <form
              onSubmit={handleSaveLegacyBookingUpdate}
              className="lg:col-span-8 bg-[#111820] border border-white/10 rounded-2xl p-6 space-y-4"
            >
              <h2 className="font-display text-lg font-bold text-white">
                {activeLegacyBooking.booking_code} · {activeLegacyBooking.consultation_type}
              </h2>
              <p className="text-xs text-[#9AA7B4]">
                {activeLegacyBooking.client_name} ({activeLegacyBooking.client_email}) —{' '}
                {activeLegacyBooking.project_summary}
              </p>
              <select
                value={bookingStatus}
                onChange={(e) => setBookingStatus(e.target.value as SpecialistBookingStatus)}
                className="w-full sm:w-64 px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
              >
                <option value="Pending">Pending</option>
                <option value="Confirmed">Confirmed</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
              <textarea
                rows={3}
                value={bookingAdminNotes}
                onChange={(e) => setBookingAdminNotes(e.target.value)}
                placeholder="Notes / meeting link..."
                className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
              />
              <button
                type="submit"
                disabled={savingBooking}
                className="px-5 py-2 rounded-lg bg-[#B7FF00] text-[#080D12] font-bold text-xs cursor-pointer"
              >
                {savingBooking ? 'Saving...' : 'Save Legacy Booking'}
              </button>
            </form>
          )}
        </div>
      ) : (
        /* =================================================================== */
        /* TAB 3: LEGACY SERVICE ORDERS                                        */
        /* =================================================================== */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 bg-[#111820] border border-white/10 rounded-2xl p-4 space-y-2.5">
            <p className="text-xs font-mono font-bold uppercase text-[#B7FF00]">
              Legacy Orders ({legacyOrders.length})
            </p>
            {legacyOrders.map((ord) => (
              <button
                key={ord.id}
                type="button"
                onClick={() => setSelectedOrderId(ord.id)}
                className={`w-full p-3.5 rounded-xl border text-left space-y-1 cursor-pointer ${
                  activeLegacyOrder?.id === ord.id
                    ? 'bg-[#B7FF00]/20 border-[#B7FF00] text-white'
                    : 'bg-[#080D12] border-white/10 text-[#B8C2CC]'
                }`}
              >
                <div className="flex justify-between text-xs font-mono">
                  <span className="font-bold text-[#B7FF00]">{ord.order_code}</span>
                  <span>{normalizeDisplayOrderStatus(ord.order_status || ord.status)}</span>
                </div>
                <p className="font-bold text-white text-sm truncate">{ord.project_title}</p>
                <p className="text-[11px] text-[#7C8794] truncate">
                  {ord.client_name} · {ord.client_email}
                </p>
              </button>
            ))}
          </div>

          {activeLegacyOrder && (
            <div className="lg:col-span-8 space-y-5">
              <form
                onSubmit={handleSaveLegacyOrderUpdate}
                className="bg-[#111820] border border-white/10 rounded-2xl p-6 space-y-4"
              >
                <h2 className="font-display text-lg font-bold text-white">
                  {activeLegacyOrder.order_code} · {activeLegacyOrder.project_title}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <select
                    value={orderStatus}
                    onChange={(e) => setOrderStatus(e.target.value as OrderStatus)}
                    className="px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                  >
                    {CANONICAL_ORDER_STATUS_STEPS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={progressPercent}
                    onChange={(e) => setProgressPercent(Number(e.target.value))}
                    className="px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                  />
                  <input
                    type="text"
                    value={assignedSpecialistName}
                    onChange={(e) => setAssignedSpecialistName(e.target.value)}
                    placeholder="Assigned Specialist"
                    className="px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <select
                    value={quotationStatus}
                    onChange={(e) => setQuotationStatus(e.target.value as QuotationStatus)}
                    className="px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                  >
                    <option value="pending">Pending</option>
                    <option value="sent">Sent to Client</option>
                    <option value="accepted">Accepted</option>
                    <option value="revision_requested">Revision Requested</option>
                  </select>
                  <input
                    type="text"
                    value={quotationAmount}
                    onChange={(e) => setQuotationAmount(e.target.value)}
                    placeholder="Quoted Amount"
                    className="px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                  />
                </div>
                <textarea
                  rows={2}
                  value={quotationNotes}
                  onChange={(e) => setQuotationNotes(e.target.value)}
                  placeholder="Quotation Notes..."
                  className="w-full px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                />
                <button
                  type="submit"
                  disabled={savingOrder}
                  className="px-5 py-2 rounded-lg bg-[#B7FF00] text-[#080D12] font-bold text-xs cursor-pointer"
                >
                  {savingOrder ? 'Saving...' : 'Save Legacy Order'}
                </button>
              </form>

              <form
                onSubmit={handlePublishLegacyDeliverable}
                className="bg-[#111820] border border-white/10 rounded-2xl p-6 space-y-3"
              >
                <h3 className="font-display text-sm font-bold text-white">
                  Legacy Deliverables ({legacyDeliverables.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={delivTitle}
                    onChange={(e) => setDelivTitle(e.target.value)}
                    placeholder="Title"
                    className="px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                  />
                  <select
                    value={delivKind}
                    onChange={(e) => setDelivKind(e.target.value as ProjectAttachment['kind'])}
                    className="px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                  >
                    <option value="ZIP">ZIP Package</option>
                    <option value="APK">Android APK</option>
                    <option value="Source Code">Source Code Archive</option>
                    <option value="Design File">Design File</option>
                    <option value="Video">Video</option>
                  </select>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={delivUrl}
                      onChange={(e) => setDelivUrl(e.target.value)}
                      placeholder="Download URL"
                      className="flex-1 px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                    />
                    <label className="px-3 py-2 rounded-lg bg-[#17202B] text-white text-xs font-bold cursor-pointer">
                      {uploadingDeliv ? '...' : 'Upload'}
                      <input
                        type="file"
                        className="hidden"
                        onChange={(e) =>
                          void handleUploadLegacyDeliverable(e.target.files?.[0] || null)
                        }
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={delivSize}
                      onChange={(e) => setDelivSize(e.target.value)}
                      placeholder="Size"
                      className="px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                    />
                    <input
                      type="text"
                      value={delivVersion}
                      onChange={(e) => setDelivVersion(e.target.value)}
                      placeholder="Version"
                      className="px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#B7FF00] text-[#080D12] font-bold text-xs cursor-pointer"
                >
                  Publish Deliverable
                </button>
              </form>

              <div className="bg-[#111820] border border-white/10 rounded-2xl p-6 space-y-3">
                <h3 className="font-display text-sm font-bold text-white">
                  Legacy Message Thread ({legacyMessages.length})
                </h3>
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {legacyMessages.map((m) => (
                    <div key={m.id} className="p-2.5 rounded-lg bg-[#080D12] text-xs text-white">
                      <span className="font-mono text-[#B7FF00]">{m.sender_name}: </span>
                      {m.message}
                    </div>
                  ))}
                </div>
                <form onSubmit={handleSendLegacyReply} className="flex gap-2">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Reply..."
                    className="flex-1 px-3 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-[#B7FF00] text-[#080D12] font-bold text-xs"
                  >
                    Reply
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {previewModalFile && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${previewModalFile.file.file_name}`}
          onClick={() => setPreviewModalFile(null)}
          className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-3xl w-full bg-[#111820] border border-white/15 rounded-2xl overflow-hidden shadow-2xl"
          >
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate">
                  {previewModalFile.file.file_name}
                </p>
                <p className="text-[11px] font-mono text-[#9AA7B4]">
                  {previewModalFile.file.mime_type} ·{' '}
                  {(previewModalFile.file.file_size_bytes / 1024).toFixed(0)} KB
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleDownloadPrivateFile(previewModalFile.file)}
                  className="px-3 py-1.5 rounded-lg bg-[#B7FF00] text-[#080D12] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewModalFile(null)}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  aria-label="Close preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-4 bg-[#080D12] flex items-center justify-center max-h-[75vh] overflow-auto">
              <img
                src={previewModalFile.url}
                alt={previewModalFile.file.file_name}
                className="max-w-full max-h-[68vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
