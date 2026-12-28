/**
 * Pure Domain Logic, Validation, Cryptography, Quotation/Payment Calculators,
 * and Public Tracking DTO Sanitization
 * for the NITROX Technology Guest Client Order, Booking & Custom Project System.
 */

export type GuestRequestType = 'service_order' | 'specialist_booking' | 'custom_project';

export const REQUEST_TYPE_LABELS: Record<GuestRequestType, string> = {
  service_order: 'Service Order',
  specialist_booking: 'Specialist Booking',
  custom_project: 'Custom Project Request',
};

export const REQUEST_PREFIXES: Record<GuestRequestType, string> = {
  service_order: 'NTR-ORD-',
  specialist_booking: 'NTR-BKG-',
  custom_project: 'NTR-CUS-',
};

export const REQUEST_WORKFLOW_STATUSES = [
  'New Request',
  'Under Review',
  'Contacted',
  'Quotation Preparing',
  'Quotation Sent',
  'Negotiation',
  'Approved',
  'In Progress',
  'On Hold',
  'Completed',
  'Cancelled',
  'Rejected',
] as const;

export type RequestWorkflowStatus = (typeof REQUEST_WORKFLOW_STATUSES)[number];

export const PAYMENT_VERIFICATION_STATUSES = [
  'Unpaid',
  'Advance Paid',
  'Partially Paid',
  'Fully Paid',
  'Refunded',
  'Disputed',
] as const;

export type PaymentVerificationStatus = (typeof PAYMENT_VERIFICATION_STATUSES)[number];

export const REQUEST_PRIORITY_LEVELS = ['Low', 'Medium', 'High', 'Urgent'] as const;
export type RequestPriorityLevel = (typeof REQUEST_PRIORITY_LEVELS)[number];

export const COMMUNICATION_CHANNELS = [
  'Email',
  'WhatsApp',
  'Phone',
  'Meeting',
  'Negotiation',
  'Follow-up',
  'Internal',
] as const;
export type CommunicationChannel = (typeof COMMUNICATION_CHANNELS)[number];

export const CONTACT_PREFERENCES = ['Email', 'WhatsApp', 'Phone Call'] as const;
export type ContactPreference = (typeof CONTACT_PREFERENCES)[number];

const SAFE_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 unambiguous chars
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const REFERENCE_CODE_REGEX = /^NTR-(ORD|BKG|CUS)-[A-Z0-9]{6,10}$/;

const ALLOWED_ATTACHMENT_EXTENSIONS = new Set([
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.txt',
  '.doc',
  '.docx',
  '.zip',
]);

const ALLOWED_ATTACHMENT_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/zip',
  'application/x-zip-compressed',
]);

export const MAX_GUEST_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB

function getRandomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
    return bytes;
  }
  throw new Error('Cryptographically secure random generator is unavailable.');
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function cleanPlainText(value: unknown, maxLength = 4000): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<\/?[^>]+(>|$)/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);
}

/**
 * Generates a cryptographically random reference code (`NTR-ORD-XXXXXX`, `NTR-BKG-XXXXXX`, `NTR-CUS-XXXXXX`).
 */
export function generateReferenceCode(requestType: GuestRequestType): string {
  const prefix = REQUEST_PREFIXES[requestType] || REQUEST_PREFIXES.service_order;
  const random = getRandomBytes(8);
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += SAFE_CODE_ALPHABET[random[i] % SAFE_CODE_ALPHABET.length];
  }
  return `${prefix}${suffix}`;
}

/**
 * Generates a high-entropy CSPRNG tracking secret returned once at submission time.
 */
export function generateTrackingSecret(): string {
  const bytes = getRandomBytes(18);
  let token = '';
  for (let i = 0; i < bytes.length; i++) {
    token += SAFE_CODE_ALPHABET[bytes[i] % SAFE_CODE_ALPHABET.length];
  }
  return `ntx_${token}`;
}

export function generateSaltHex(): string {
  return bytesToHex(getRandomBytes(16));
}

export async function hashTrackingSecret(secret: string, saltHex: string): Promise<string> {
  const normalized = secret.trim();
  const data = new TextEncoder().encode(`${saltHex}:${normalized}`);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
    return bytesToHex(new Uint8Array(digest));
  }
  throw new Error('WebCrypto SHA-256 digest is unavailable.');
}

export function constantTimeEqual(a: string, b: string): boolean {
  const lenA = a.length;
  const lenB = b.length;
  const maxLen = Math.max(lenA, lenB);
  let diff = lenA ^ lenB;
  for (let i = 0; i < maxLen; i++) {
    const codeA = i < lenA ? a.charCodeAt(i) : 0;
    const codeB = i < lenB ? b.charCodeAt(i) : 0;
    diff |= codeA ^ codeB;
  }
  return diff === 0;
}

export async function verifyTrackingSecretHash(
  providedSecret: string,
  saltHex: string,
  expectedHashHex: string
): Promise<boolean> {
  if (!providedSecret || !saltHex || !expectedHashHex) return false;
  const computed = await hashTrackingSecret(providedSecret, saltHex);
  return constantTimeEqual(computed, expectedHashHex);
}

export function normalizeReferenceCode(raw: string | null | undefined): string {
  return (raw || '').trim().toUpperCase().replace(/\s+/g, '');
}

export function isValidReferenceCodeFormat(raw: string | null | undefined): boolean {
  return REFERENCE_CODE_REGEX.test(normalizeReferenceCode(raw));
}

export function isSafeExternalHttpUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return true;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal' ||
    host === '169.254.169.254'
  ) {
    return false;
  }

  // Block RFC1918 & link-local IPv4 ranges
  if (
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(host) ||
    /^127\./.test(host) ||
    /^169\.254\./.test(host)
  ) {
    return false;
  }

  return true;
}

export function validateAttachmentMetadata(input: {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}): { valid: boolean; error?: string } {
  const name = cleanPlainText(input.fileName, 180);
  if (!name || name.includes('..') || name.includes('/') || name.includes('\\')) {
    return { valid: false, error: 'Invalid file name.' };
  }
  const dotIdx = name.lastIndexOf('.');
  const ext = dotIdx >= 0 ? name.slice(dotIdx).toLowerCase() : '';
  if (!ALLOWED_ATTACHMENT_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      error: `Unsupported file extension "${ext || 'unknown'}". Allowed: PDF, PNG, JPG, WEBP, TXT, DOC, DOCX, ZIP.`,
    };
  }
  if (input.mimeType && !ALLOWED_ATTACHMENT_MIMES.has(input.mimeType.toLowerCase())) {
    return {
      valid: false,
      error: 'Unsupported file MIME type. Please upload an image, document, PDF, or ZIP archive.',
    };
  }
  if (!Number.isFinite(input.sizeBytes) || input.sizeBytes <= 0) {
    return { valid: false, error: 'Uploaded file appears to be empty.' };
  }
  if (input.sizeBytes > MAX_GUEST_ATTACHMENT_BYTES) {
    return { valid: false, error: 'File exceeds the 10 MB maximum attachment limit.' };
  }
  return { valid: true };
}

export interface GuestRequestInput {
  fullName: string;
  email: string;
  phone: string;
  requestType: GuestRequestType;
  projectDescription: string;
  contactPreference: ContactPreference;
  companyName?: string;
  country?: string | null;
  whatsappNumber?: string;
  serviceId?: string | null;
  serviceCategory?: string | null;
  specialistId?: string | null;
  specialistName?: string | null;
  projectId?: string | null;
  projectTitle?: string | null;
  budgetRange?: string | null;
  preferredDeadline?: string | null;
  preferredTimeSlot?: string | null;
  consultationType?: string | null;
  requiredFeatures?: string[];
  referenceLinks?: string[];
  additionalInstructions?: string | null;
  sourcePage?: string | null;
}

export interface GuestSubmissionValidationResult {
  valid: boolean;
  errors: Record<string, string>;
  sanitized: GuestRequestInput;
}

export function validateGuestSubmission(input: GuestRequestInput): GuestSubmissionValidationResult {
  const errors: Record<string, string> = {};

  const fullName = cleanPlainText(input.fullName, 120);
  const email = (input.email || '').trim().toLowerCase().slice(0, 180);
  const phone = cleanPlainText(input.phone, 40);
  const projectDescription = cleanPlainText(input.projectDescription, 5000);
  const requestType: GuestRequestType =
    input.requestType === 'specialist_booking' || input.requestType === 'custom_project'
      ? input.requestType
      : 'service_order';

  const contactPreference: ContactPreference = CONTACT_PREFERENCES.includes(input.contactPreference)
    ? input.contactPreference
    : 'Email';

  if (fullName.length < 2) {
    errors.fullName = 'Please enter your full name (at least 2 characters).';
  }
  if (!EMAIL_REGEX.test(email)) {
    errors.email = 'Please enter a valid email address.';
  }

  const cleanedDigits = phone.replace(/[\s().-]/g, '');
  if (!/^\+?[0-9]{7,16}$/.test(cleanedDigits)) {
    errors.phone = 'Please enter a valid Phone / WhatsApp number (7–16 digits).';
  }

  if (!['service_order', 'specialist_booking', 'custom_project'].includes(input.requestType)) {
    errors.requestType = 'Please select a valid request type.';
  }

  if (projectDescription.length < 15) {
    errors.projectDescription = 'Please describe your project requirements (at least 15 characters).';
  }

  if (!CONTACT_PREFERENCES.includes(input.contactPreference)) {
    errors.contactPreference = 'Please choose your preferred contact method.';
  }

  const cleanLinks = (input.referenceLinks || [])
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 10);

  for (const link of cleanLinks) {
    if (!isSafeExternalHttpUrl(link)) {
      errors.referenceLinks = `Invalid or unsafe reference URL: ${link}`;
      break;
    }
  }

  const cleanFeatures = (input.requiredFeatures || [])
    .map((f) => cleanPlainText(f, 120))
    .filter(Boolean)
    .slice(0, 25);

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    sanitized: {
      fullName,
      email,
      phone,
      requestType,
      projectDescription,
      contactPreference,
      companyName: cleanPlainText(input.companyName, 140) || undefined,
      country: cleanPlainText(input.country, 100) || null,
      whatsappNumber: cleanPlainText(input.whatsappNumber, 40) || phone,
      serviceId: input.serviceId || null,
      serviceCategory: cleanPlainText(input.serviceCategory, 140) || null,
      specialistId: input.specialistId || null,
      specialistName: cleanPlainText(input.specialistName, 140) || null,
      projectId: input.projectId || null,
      projectTitle: cleanPlainText(input.projectTitle, 200) || null,
      budgetRange: cleanPlainText(input.budgetRange, 100) || null,
      preferredDeadline: cleanPlainText(input.preferredDeadline, 80) || null,
      preferredTimeSlot: cleanPlainText(input.preferredTimeSlot, 80) || null,
      consultationType: cleanPlainText(input.consultationType, 120) || null,
      requiredFeatures: cleanFeatures,
      referenceLinks: cleanLinks,
      additionalInstructions: cleanPlainText(input.additionalInstructions, 2000) || null,
      sourcePage: cleanPlainText(input.sourcePage, 120) || '/order',
    },
  };
}

export function computeSubmissionFingerprint(input: {
  email: string;
  requestType: GuestRequestType;
  projectTitle?: string | null;
  projectDescription: string;
}): string {
  const e = input.email.trim().toLowerCase();
  const t = input.requestType;
  const title = (input.projectTitle || '').trim().toLowerCase().slice(0, 60);
  const desc = input.projectDescription.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 120);
  return `${e}::${t}::${title}::${desc}`;
}

export interface QuotationLineItemInput {
  id?: string;
  title: string;
  description?: string;
  quantity: number;
  unitPrice: number;
}

export interface QuotationCalculationResult {
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  valid: boolean;
  error?: string;
  items: Array<QuotationLineItemInput & { lineTotal: number }>;
}

function roundCurrency(num: number): number {
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

export function calculateQuotationTotals(input: {
  items: QuotationLineItemInput[];
  discountType?: 'fixed' | 'percentage' | 'none';
  discountValue?: number;
}): QuotationCalculationResult {
  if (!Array.isArray(input.items) || input.items.length === 0) {
    return {
      subtotal: 0,
      discountAmount: 0,
      totalAmount: 0,
      valid: false,
      error: 'Quotation must include at least one itemized service or milestone line.',
      items: [],
    };
  }

  let subtotal = 0;
  const normalizedItems: Array<QuotationLineItemInput & { lineTotal: number }> = [];

  for (const item of input.items) {
    const title = cleanPlainText(item.title, 180);
    const qty = Number(item.quantity);
    const price = Number(item.unitPrice);
    if (!title) {
      return {
        subtotal: 0,
        discountAmount: 0,
        totalAmount: 0,
        valid: false,
        error: 'Each quotation item must have a title.',
        items: [],
      };
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      return {
        subtotal: 0,
        discountAmount: 0,
        totalAmount: 0,
        valid: false,
        error: `Quantity for "${title}" must be greater than zero.`,
        items: [],
      };
    }
    if (!Number.isFinite(price) || price < 0) {
      return {
        subtotal: 0,
        discountAmount: 0,
        totalAmount: 0,
        valid: false,
        error: `Unit price for "${title}" cannot be negative.`,
        items: [],
      };
    }
    const lineTotal = roundCurrency(qty * price);
    subtotal = roundCurrency(subtotal + lineTotal);
    normalizedItems.push({
      id: item.id,
      title,
      description: cleanPlainText(item.description, 400),
      quantity: qty,
      unitPrice: roundCurrency(price),
      lineTotal,
    });
  }

  const rawDiscount = Number(input.discountValue || 0);
  if (!Number.isFinite(rawDiscount) || rawDiscount < 0) {
    return {
      subtotal,
      discountAmount: 0,
      totalAmount: subtotal,
      valid: false,
      error: 'Discount cannot be negative.',
      items: normalizedItems,
    };
  }

  let discountAmount = 0;
  if (input.discountType === 'percentage') {
    if (rawDiscount > 100) {
      return {
        subtotal,
        discountAmount: 0,
        totalAmount: subtotal,
        valid: false,
        error: 'Percentage discount cannot exceed 100%.',
        items: normalizedItems,
      };
    }
    discountAmount = roundCurrency((subtotal * rawDiscount) / 100);
  } else if (input.discountType === 'fixed') {
    discountAmount = roundCurrency(Math.min(subtotal, rawDiscount));
  }

  const totalAmount = roundCurrency(Math.max(0, subtotal - discountAmount));
  return {
    subtotal,
    discountAmount,
    totalAmount,
    valid: true,
    items: normalizedItems,
  };
}

export function validateRequestStatusTransition(input: {
  previousStatus: RequestWorkflowStatus;
  nextStatus: RequestWorkflowStatus;
  reason?: string | null;
}): { valid: boolean; error?: string; cleanReason: string } {
  const cleanReason = cleanPlainText(input.reason, 1000);
  if (input.nextStatus === 'Cancelled' || input.nextStatus === 'Rejected') {
    if (cleanReason.length < 5) {
      return {
        valid: false,
        cleanReason,
        error: `A clear ${input.nextStatus.toLowerCase()} reason (at least 5 characters) is required.`,
      };
    }
  }
  return { valid: true, cleanReason };
}

export interface PaymentEntryInput {
  amount: number;
  kind: 'advance' | 'partial' | 'final' | 'refund';
  verificationStatus: PaymentVerificationStatus | 'Paid' | 'Pending Verification';
  transactionReference?: string | null;
  evidenceUrl?: string | null;
}

export function validatePaymentEntryInput(input: PaymentEntryInput): {
  valid: boolean;
  error?: string;
} {
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { valid: false, error: 'Payment amount must be greater than zero.' };
  }

  const ref = cleanPlainText(input.transactionReference, 160);
  const ev = cleanPlainText(input.evidenceUrl, 500);

  if (
    ev &&
    !ev.startsWith('private-attachments/') &&
    !ev.startsWith('payment-evidence/') &&
    !isSafeExternalHttpUrl(ev)
  ) {
    return { valid: false, error: 'Payment evidence reference must be a valid storage path or HTTPS URL.' };
  }

  if (
    input.verificationStatus === 'Advance Paid' ||
    input.verificationStatus === 'Partially Paid' ||
    input.verificationStatus === 'Fully Paid'
  ) {
    if (!ref && !ev) {
      return {
        valid: false,
        error:
          'A Transaction Reference ID or uploaded payment evidence is required for verified paid statuses.',
      };
    }
  }

  return { valid: true };
}

export interface PaymentLedgerSummary {
  agreedPrice: number;
  advancePaid: number;
  totalPaid: number;
  totalRefunded: number;
  remainingBalance: number;
  recommendedStatus: PaymentVerificationStatus;
}

export function calculatePaymentSummary(input: {
  agreedPrice: number;
  payments: PaymentEntryInput[];
}): PaymentLedgerSummary {
  const agreedPrice = roundCurrency(Math.max(0, Number(input.agreedPrice || 0)));
  let advancePaid = 0;
  let collected = 0;
  let refunded = 0;
  let hasDisputed = false;

  for (const p of input.payments || []) {
    const amt = roundCurrency(Math.max(0, Number(p.amount || 0)));
    if (p.verificationStatus === 'Disputed' || p.verificationStatus === 'Pending Verification') {
      if (p.verificationStatus === 'Disputed') hasDisputed = true;
      continue;
    }
    if (p.kind === 'refund' || p.verificationStatus === 'Refunded') {
      refunded = roundCurrency(refunded + amt);
      continue;
    }
    collected = roundCurrency(collected + amt);
    if (p.kind === 'advance') {
      advancePaid = roundCurrency(advancePaid + amt);
    }
  }

  const netPaid = roundCurrency(Math.max(0, collected - refunded));
  const remainingBalance = roundCurrency(Math.max(0, agreedPrice - netPaid));

  let recommendedStatus: PaymentVerificationStatus = 'Unpaid';
  if (hasDisputed && netPaid === 0) {
    recommendedStatus = 'Disputed';
  } else if (refunded > 0 && netPaid === 0) {
    recommendedStatus = 'Refunded';
  } else if (agreedPrice > 0 && netPaid >= agreedPrice) {
    recommendedStatus = 'Fully Paid';
  } else if (netPaid > 0 && advancePaid === netPaid) {
    recommendedStatus = 'Advance Paid';
  } else if (netPaid > 0) {
    recommendedStatus = 'Partially Paid';
  }

  return {
    agreedPrice,
    advancePaid,
    totalPaid: netPaid,
    totalRefunded: refunded,
    remainingBalance,
    recommendedStatus,
  };
}

export interface PublicTrackedQuotation {
  id: string;
  version: number;
  currency: string;
  subtotal: number;
  discountType: 'fixed' | 'percentage' | 'none';
  discountValue: number;
  discountAmount: number;
  totalAmount: number;
  deliveryEstimate: string | null;
  validUntil: string | null;
  notes: string | null;
  clientDecision: 'Pending' | 'Accepted' | 'Revision Requested';
  clientDecisionNotes: string | null;
  publishedAt: string | null;
  items: Array<{
    id: string;
    title: string;
    description: string | null;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
}

export interface PublicTrackedRequestView {
  id: string;
  referenceCode: string;
  requestType: GuestRequestType;
  requestTypeLabel: string;
  projectTitle: string;
  serviceName: string | null;
  specialistName: string | null;
  currentStatus: RequestWorkflowStatus;
  submissionDate: string;
  lastUpdated: string;
  budgetRange: string | null;
  preferredDeadline: string | null;
  deliveryEstimate: string | null;
  requiredFeatures: string[];
  publicUpdates: Array<{
    id: string;
    title: string;
    message: string;
    statusAtTime: string | null;
    createdAt: string;
  }>;
  statusHistory: Array<{
    status: RequestWorkflowStatus;
    changedAt: string;
  }>;
  quotation: PublicTrackedQuotation | null;
  deliverables: Array<{
    id: string;
    fileName: string;
    fileSizeBytes: number;
    mimeType: string;
    signedUrl: string | null;
    uploadedAt: string;
  }>;
}

/**
 * Strips ALL private contact details (email, phone, WhatsApp), internal admin notes,
 * communication logs, payment records, and secret hashes before returning public tracking data.
 */
export function sanitizePublicTrackingResponse(raw: {
  id: string;
  reference_code: string;
  request_type: GuestRequestType;
  project_title?: string | null;
  service_category?: string | null;
  specialist_name?: string | null;
  current_status: RequestWorkflowStatus;
  created_at: string;
  updated_at: string;
  budget_range?: string | null;
  preferred_deadline?: string | null;
  delivery_estimate?: string | null;
  required_features?: string[];
  public_updates?: Array<{
    id: string;
    title: string;
    message: string;
    status_at_time?: string | null;
    created_at: string;
  }>;
  status_history?: Array<{
    new_status: RequestWorkflowStatus;
    created_at: string;
  }>;
  quotation?: {
    id: string;
    version?: number;
    currency?: string;
    subtotal: number;
    discount_type?: 'fixed' | 'percentage' | 'none';
    discount_value?: number;
    discount_amount?: number;
    total_amount: number;
    delivery_estimate?: string | null;
    valid_until?: string | null;
    public_notes?: string | null;
    is_published?: boolean;
    is_withdrawn?: boolean;
    client_decision?: 'Pending' | 'Accepted' | 'Revision Requested';
    client_decision_notes?: string | null;
    published_at?: string | null;
    items?: Array<{
      id: string;
      title: string;
      description?: string | null;
      quantity: number;
      unit_price: number;
      line_total: number;
    }>;
  } | null;
  deliverables?: Array<{
    id: string;
    file_name: string;
    file_size_bytes: number;
    mime_type: string;
    signed_url?: string | null;
    created_at: string;
  }>;
}): PublicTrackedRequestView {
  const publishedQuotation =
    raw.quotation && raw.quotation.is_published && !raw.quotation.is_withdrawn
      ? {
          id: raw.quotation.id,
          version: raw.quotation.version || 1,
          currency: raw.quotation.currency || 'USD',
          subtotal: Number(raw.quotation.subtotal || 0),
          discountType: raw.quotation.discount_type || 'none',
          discountValue: Number(raw.quotation.discount_value || 0),
          discountAmount: Number(raw.quotation.discount_amount || 0),
          totalAmount: Number(raw.quotation.total_amount || 0),
          deliveryEstimate: raw.quotation.delivery_estimate || raw.delivery_estimate || null,
          validUntil: raw.quotation.valid_until || null,
          notes: raw.quotation.public_notes || null,
          clientDecision: raw.quotation.client_decision || 'Pending',
          clientDecisionNotes: raw.quotation.client_decision_notes || null,
          publishedAt: raw.quotation.published_at || null,
          items: (raw.quotation.items || []).map((it) => ({
            id: it.id,
            title: it.title,
            description: it.description || null,
            quantity: Number(it.quantity),
            unitPrice: Number(it.unit_price),
            lineTotal: Number(it.line_total),
          })),
        }
      : null;

  return {
    id: raw.id,
    referenceCode: raw.reference_code,
    requestType: raw.request_type,
    requestTypeLabel: REQUEST_TYPE_LABELS[raw.request_type] || 'Service Order',
    projectTitle:
      raw.project_title ||
      raw.service_category ||
      REQUEST_TYPE_LABELS[raw.request_type] ||
      'NITROX Project',
    serviceName: raw.service_category || null,
    specialistName: raw.specialist_name || 'Auto-Assigned Department Lead',
    currentStatus: raw.current_status,
    submissionDate: raw.created_at,
    lastUpdated: raw.updated_at,
    budgetRange: raw.budget_range || null,
    preferredDeadline: raw.preferred_deadline || null,
    deliveryEstimate:
      publishedQuotation?.deliveryEstimate || raw.delivery_estimate || raw.preferred_deadline || null,
    requiredFeatures: Array.isArray(raw.required_features) ? raw.required_features : [],
    publicUpdates: (raw.public_updates || []).map((u) => ({
      id: u.id,
      title: u.title,
      message: u.message,
      statusAtTime: u.status_at_time || null,
      createdAt: u.created_at,
    })),
    statusHistory: (raw.status_history || []).map((h) => ({
      status: h.new_status,
      changedAt: h.created_at,
    })),
    quotation: publishedQuotation,
    deliverables: (raw.deliverables || []).map((d) => ({
      id: d.id,
      fileName: d.file_name,
      fileSizeBytes: Number(d.file_size_bytes || 0),
      mimeType: d.mime_type || 'application/octet-stream',
      signedUrl: d.signed_url || null,
      uploadedAt: d.created_at,
    })),
  };
}

export function isGuestRequestEligibleForReview(
  currentStatus: string | null | undefined,
  referenceCode: string | null | undefined
): boolean {
  if (!isValidReferenceCodeFormat(referenceCode)) return false;
  return (currentStatus || '').trim().toLowerCase() === 'completed';
}
