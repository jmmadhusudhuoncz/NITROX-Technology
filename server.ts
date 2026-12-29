import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });
dotenv.config();

import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import express, { type Request, type Response, type NextFunction } from 'express';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { GoogleGenAI } from '@google/genai';
import {
  type GuestRequestType,
  type RequestWorkflowStatus,
  type RequestPriorityLevel,
  type QuotationLineItemInput,
  type PaymentVerificationStatus,
  validateGuestSubmission,
  validateAttachmentMetadata,
  validateRequestStatusTransition,
  validatePaymentEntryInput,
  generateReferenceCode,
  generateTrackingSecret,
  generateSaltHex,
  hashTrackingSecret,
  verifyTrackingSecretHash,
  normalizeReferenceCode,
  isValidReferenceCodeFormat,
  computeSubmissionFingerprint,
  calculateQuotationTotals,
  sanitizePublicTrackingResponse,
  isGuestRequestEligibleForReview,
  cleanPlainText,
  MAX_GUEST_ATTACHMENT_BYTES,
} from './src/utils/guestOrderSystem';
import {
  buildNotificationDedupeKey,
  buildOfficialAdminNotificationEmail,
  shouldRetryEmailFailure,
  type AdminNotificationPayload,
  type NotificationDeliveryStatus,
  type NotificationEventType,
} from './src/utils/adminNotificationEmail';

function resolveServerPort(): number {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--port' && args[i + 1]) {
      const parsed = Number(args[i + 1]);
      if (Number.isInteger(parsed) && parsed > 0 && parsed <= 65535) {
        return parsed;
      }
    } else if (args[i].startsWith('--port=')) {
      const parsed = Number(args[i].slice('--port='.length));
      if (Number.isInteger(parsed) && parsed > 0 && parsed <= 65535) {
        return parsed;
      }
    }
  }
  const envPort = Number(process.env.PORT || 3000);
  return Number.isInteger(envPort) && envPort > 0 && envPort <= 65535 ? envPort : 3000;
}

const PORT = resolveServerPort();
const SUPABASE_URL = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').trim();
const SUPABASE_ANON_KEY = (
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  ''
).trim();
const SUPABASE_SERVICE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

const RESEND_API_KEY = (process.env.RESEND_API_KEY || '').trim();
const EMAIL_FROM_ADDRESS = (process.env.EMAIL_FROM_ADDRESS || '').trim();
const ADMIN_NOTIFICATION_EMAIL = (process.env.ADMIN_NOTIFICATION_EMAIL || '').trim();
const PUBLIC_SITE_URL = (process.env.PUBLIC_SITE_URL || process.env.APP_URL || '').trim();

const RAW_GEMINI_API_KEY = (process.env.GEMINI_API_KEY || '').trim();
const IS_GEMINI_VISUAL_CONFIGURED = Boolean(
  RAW_GEMINI_API_KEY && RAW_GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
);
const geminiVisualAi = IS_GEMINI_VISUAL_CONFIGURED
  ? new GoogleGenAI({
      apiKey: RAW_GEMINI_API_KEY,
      httpOptions: {
        timeout: 180_000,
        headers: { 'User-Agent': 'aistudio-build' },
      },
    })
  : null;

const ALLOWED_AI_VISUAL_MODELS = new Set([
  'gemini-nano-banana-3',
  'gemini-3.1-flash-lite-image',
  'gemini-3-pro-image',
]);

const ALLOWED_AI_ASPECT_RATIOS = new Set([
  '1:1',
  '2:3',
  '3:2',
  '3:4',
  '4:3',
  '4:5',
  '5:4',
  '9:16',
  '16:9',
  '21:9',
]);

const ALLOWED_OUTBOUND_HOSTS = new Set(['api.resend.com']);

function isSafeOutboundUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    return ALLOWED_OUTBOUND_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function getServiceSupabase(): SupabaseClient | null {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) return null;
  return createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function getAnonOrUserSupabase(accessToken?: string): SupabaseClient | null {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return null;
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : undefined,
  });
}

// ============================================================================
// Rate Limiter (Sliding Window)
// ============================================================================
const rateBuckets = new Map<string, number[]>();

function checkRateLimit(key: string, maxHits: number, windowMs: number): boolean {
  const now = Date.now();
  if (rateBuckets.size > 5000) {
    for (const [bucketKey, timestamps] of rateBuckets.entries()) {
      const stillValid = timestamps.filter((ts) => now - ts < windowMs);
      if (stillValid.length === 0) {
        rateBuckets.delete(bucketKey);
      } else {
        rateBuckets.set(bucketKey, stillValid);
      }
    }
  }
  const prev = rateBuckets.get(key) || [];
  const active = prev.filter((ts) => now - ts < windowMs);
  if (active.length >= maxHits) {
    rateBuckets.set(key, active);
    return false;
  }
  active.push(now);
  rateBuckets.set(key, active);
  return true;
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || '127.0.0.1';
}

// ============================================================================
// Magic-Byte File Verification
// ============================================================================
function verifyMagicBytes(buffer: Buffer, ext: string): boolean {
  if (buffer.length === 0) return false;
  // Block executables (MZ / ELF) regardless of extension
  if (
    (buffer.length >= 2 && buffer[0] === 0x4d && buffer[1] === 0x5a) ||
    (buffer.length >= 4 && buffer[0] === 0x7f && buffer[1] === 0x45 && buffer[2] === 0x4c && buffer[3] === 0x46)
  ) {
    return false;
  }
  if (buffer.length < 4) {
    if (ext !== '.txt') return false;
    return !buffer.includes(0x00);
  }
  if (ext === '.pdf') {
    return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (ext === '.png') {
    return (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }
  if (ext === '.jpg' || ext === '.jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (ext === '.webp') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (ext === '.zip' || ext === '.docx') {
    return buffer[0] === 0x50 && buffer[1] === 0x4b && (buffer[2] === 0x03 || buffer[2] === 0x05);
  }
  if (ext === '.doc') {
    return (
      buffer.length >= 8 &&
      buffer[0] === 0xd0 &&
      buffer[1] === 0xcf &&
      buffer[2] === 0x11 &&
      buffer[3] === 0xe0 &&
      buffer[4] === 0xa1 &&
      buffer[5] === 0xb1 &&
      buffer[6] === 0x1a &&
      buffer[7] === 0xe1
    );
  }
  if (ext === '.txt') {
    const head = buffer.subarray(0, Math.min(buffer.length, 512)).toString('utf8').trimStart().toLowerCase();
    return (
      !buffer.subarray(0, Math.min(buffer.length, 512)).includes(0x00) &&
      !head.startsWith('<!doctype html') &&
      !head.startsWith('<html') &&
      !head.startsWith('<script') &&
      !head.startsWith('<svg')
    );
  }
  return false;
}

// ============================================================================
// Dev Fallback Mirror Store (used ONLY when Supabase Migration 029 or Service Role
// is not yet provisioned locally so forms & tracking remain testable end-to-end)
// ============================================================================
interface LocalRequestRecord {
  id: string;
  reference_code: string;
  request_type: GuestRequestType;
  client_name: string;
  client_email: string;
  client_phone: string;
  client_whatsapp: string;
  client_country?: string | null;
  company_name?: string | null;
  contact_preference: 'Email' | 'WhatsApp' | 'Phone Call';
  service_id?: string | null;
  service_category?: string | null;
  specialist_id?: string | null;
  specialist_name?: string | null;
  project_id?: string | null;
  project_title?: string | null;
  project_description: string;
  budget_range?: string | null;
  preferred_deadline?: string | null;
  preferred_time_slot?: string | null;
  consultation_type?: string | null;
  delivery_estimate?: string | null;
  required_features: string[];
  reference_links: string[];
  additional_instructions?: string | null;
  submission_fingerprint?: string | null;
  current_status: RequestWorkflowStatus;
  priority: RequestPriorityLevel;
  is_archived: boolean;
  cancellation_reason?: string | null;
  rejection_reason?: string | null;
  secret_salt: string;
  secret_hash: string;
  created_at: string;
  updated_at: string;
  public_updates: Array<{
    id: string;
    title: string;
    message: string;
    status_at_time: string;
    created_at: string;
  }>;
  status_history: Array<{
    id: string;
    previous_status: string | null;
    new_status: RequestWorkflowStatus;
    changed_by_name: string;
    note?: string;
    created_at: string;
  }>;
  internal_notes: Array<{
    id: string;
    author_name: string;
    note: string;
    created_at: string;
  }>;
  communications: Array<{
    id: string;
    channel: string;
    direction: string;
    subject?: string | null;
    summary: string;
    follow_up_date?: string | null;
    delivery_status: string;
    logged_by_name?: string;
    created_at: string;
  }>;
  quotations: Array<{
    id: string;
    version: number;
    currency: string;
    subtotal: number;
    discount_type: 'fixed' | 'percentage' | 'none';
    discount_value: number;
    discount_amount: number;
    total_amount: number;
    delivery_estimate: string | null;
    valid_until: string | null;
    public_notes: string | null;
    is_published: boolean;
    is_withdrawn: boolean;
    withdrawn_at: string | null;
    published_at: string | null;
    client_decision: 'Pending' | 'Accepted' | 'Revision Requested';
    client_decision_notes: string | null;
    created_at: string;
    items: Array<{
      id: string;
      title: string;
      description: string | null;
      quantity: number;
      unit_price: number;
      line_total: number;
    }>;
  }>;
  payments: Array<{
    id: string;
    agreed_price: number;
    amount: number;
    currency: string;
    payment_kind: 'advance' | 'partial' | 'final' | 'refund';
    payment_method: string;
    payment_date: string;
    transaction_reference?: string | null;
    evidence_url?: string | null;
    verification_status: string;
    notes?: string | null;
    created_at: string;
  }>;
  assignments: Array<{
    id: string;
    request_id: string;
    team_member_id?: string | null;
    specialist_name: string;
    priority: RequestPriorityLevel;
    start_date?: string | null;
    deadline?: string | null;
    tasks: Array<{ id: string; title: string; completed: boolean }>;
    status: 'Assigned' | 'In Progress' | 'Review' | 'Completed' | 'Reassigned';
    notes?: string | null;
    created_at: string;
    updated_at: string;
  }>;
  files: Array<{
    id: string;
    file_kind: 'reference' | 'deliverable';
    storage_path: string;
    file_name: string;
    mime_type: string;
    file_size_bytes: number;
    is_published_to_client: boolean;
    created_at: string;
  }>;
  audit_logs: Array<{
    id: string;
    request_id: string;
    reference_code: string;
    actor_type: 'guest' | 'admin' | 'system';
    actor_label: string;
    action: string;
    details: Record<string, unknown>;
    created_at: string;
  }>;
}

const localRequestsStore = new Map<string, LocalRequestRecord>();

interface LocalNotificationLogRecord {
  id: string;
  dedupe_key: string;
  event_type: NotificationEventType;
  request_id?: string | null;
  enquiry_id?: string | null;
  reference_code?: string | null;
  recipient_email: string;
  subject: string;
  status: NotificationDeliveryStatus;
  attempt_count: number;
  provider: string;
  provider_message_id?: string | null;
  last_error?: string | null;
  payload_summary: Record<string, unknown>;
  last_attempt_at?: string | null;
  sent_at?: string | null;
  created_at: string;
  updated_at: string;
}

const localNotificationLogsStore = new Map<string, LocalNotificationLogRecord>();

async function sendResendMessageWithRetry(params: {
  recipientEmail: string;
  subject: string;
  html: string;
  text: string;
  maxAttempts?: number;
}): Promise<{
  ok: boolean;
  status: 'Sent' | 'Failed';
  messageId?: string;
  attempts: number;
  error?: string;
}> {
  if (!RESEND_API_KEY || !EMAIL_FROM_ADDRESS) {
    return {
      ok: false,
      status: 'Failed',
      attempts: 0,
      error: 'RESEND_API_KEY or EMAIL_FROM_ADDRESS is not configured on server.',
    };
  }
  const endpoint = 'https://api.resend.com/emails';
  if (!isSafeOutboundUrl(endpoint)) {
    return { ok: false, status: 'Failed', attempts: 0, error: 'Outbound host rejected.' };
  }

  const maxAttempts = Math.min(Math.max(params.maxAttempts ?? 2, 1), 3);
  let lastError = '';

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: EMAIL_FROM_ADDRESS,
          to: [params.recipientEmail],
          subject: params.subject,
          html: params.html,
          text: params.text,
        }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.id) {
        return {
          ok: true,
          status: 'Sent',
          messageId: String(json.id),
          attempts: attempt,
        };
      }
      lastError = json?.message || `Email provider HTTP ${res.status}`;
      if (!shouldRetryEmailFailure(res.status) || attempt >= maxAttempts) {
        return { ok: false, status: 'Failed', attempts: attempt, error: lastError };
      }
      await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Network error sending email';
      if (attempt >= maxAttempts) {
        return { ok: false, status: 'Failed', attempts: attempt, error: lastError };
      }
      await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
    }
  }

  return { ok: false, status: 'Failed', attempts: maxAttempts, error: lastError || 'Unknown send error' };
}

async function dispatchOfficialAdminNotification(
  payload: AdminNotificationPayload
): Promise<LocalNotificationLogRecord> {
  const built = buildOfficialAdminNotificationEmail(
    {
      ...payload,
      siteUrl: payload.siteUrl || PUBLIC_SITE_URL,
    },
    ADMIN_NOTIFICATION_EMAIL
  );
  const dedupeKey = buildNotificationDedupeKey({
    eventType: payload.eventType,
    referenceCode: payload.referenceCode,
    requestId: payload.requestId,
    enquiryId: payload.enquiryId,
    clientEmail: payload.clientEmail,
    summarySeed: `${payload.serviceOrSubject}:${payload.projectDescription.slice(0, 40)}`,
  });

  const nowIso = new Date().toISOString();
  const serviceDb = getServiceSupabase();

  // Check duplicate prevention in Supabase or local store
  if (serviceDb) {
    try {
      const { data: existing } = await serviceDb
        .from('notification_delivery_logs')
        .select('*')
        .eq('dedupe_key', dedupeKey)
        .maybeSingle();
      if (existing?.status === 'Sent') {
        return existing as LocalNotificationLogRecord;
      }
    } catch {
      // Fall back safely if table does not exist yet remotely
    }
  }

  const localExisting = localNotificationLogsStore.get(dedupeKey);
  if (localExisting?.status === 'Sent') {
    return localExisting;
  }

  const summaryWithBody: Record<string, unknown> = {
    ...built.payloadSummary,
    htmlBody: built.html,
    textBody: built.text,
  };

  let logRecord: LocalNotificationLogRecord = localExisting || {
    id: crypto.randomUUID(),
    dedupe_key: dedupeKey,
    event_type: payload.eventType,
    request_id: payload.requestId || null,
    enquiry_id: payload.enquiryId || null,
    reference_code: payload.referenceCode || null,
    recipient_email: built.recipientEmail,
    subject: built.subject,
    status: 'Pending',
    attempt_count: 0,
    provider: 'resend',
    provider_message_id: null,
    last_error: null,
    payload_summary: summaryWithBody,
    last_attempt_at: null,
    sent_at: null,
    created_at: nowIso,
    updated_at: nowIso,
  };
  localNotificationLogsStore.set(dedupeKey, logRecord);

  if (serviceDb) {
    try {
      const { data: dbRow } = await serviceDb
        .from('notification_delivery_logs')
        .upsert(
          {
            dedupe_key: dedupeKey,
            event_type: payload.eventType,
            request_id: payload.requestId || null,
            enquiry_id: payload.enquiryId || null,
            reference_code: payload.referenceCode || null,
            recipient_email: built.recipientEmail,
            subject: built.subject,
            status: 'Pending',
            payload_summary: summaryWithBody,
          },
          { onConflict: 'dedupe_key' }
        )
        .select('*')
        .maybeSingle();
      if (dbRow?.id) {
        logRecord = dbRow as LocalNotificationLogRecord;
        localNotificationLogsStore.set(dedupeKey, logRecord);
      }
    } catch {
      // Migration 033 might not be deployed yet remotely
    }
  }

  const sendResult = await sendResendMessageWithRetry({
    recipientEmail: built.recipientEmail,
    subject: built.subject,
    html: built.html,
    text: built.text,
    maxAttempts: 2,
  });

  const finishIso = new Date().toISOString();
  logRecord = {
    ...logRecord,
    status: sendResult.status,
    attempt_count: Number(logRecord.attempt_count || 0) + sendResult.attempts,
    provider_message_id: sendResult.messageId || null,
    last_error: sendResult.error || null,
    last_attempt_at: finishIso,
    sent_at: sendResult.ok ? finishIso : null,
    updated_at: finishIso,
  };
  localNotificationLogsStore.set(dedupeKey, logRecord);

  if (serviceDb) {
    try {
      await serviceDb
        .from('notification_delivery_logs')
        .update({
          status: logRecord.status,
          attempt_count: logRecord.attempt_count,
          provider_message_id: logRecord.provider_message_id,
          last_error: logRecord.last_error,
          last_attempt_at: logRecord.last_attempt_at,
          sent_at: logRecord.sent_at,
        })
        .eq('dedupe_key', dedupeKey);
    } catch {
      // Ignore if table not provisioned remotely yet
    }
  }

  return logRecord;
}

function findLocalRequestById(requestId: string): LocalRequestRecord | null {
  for (const rec of localRequestsStore.values()) {
    if (rec.id === requestId) return rec;
  }
  return null;
}

async function sendOptionalGuestConfirmationEmail(params: {
  toEmail: string;
  clientName: string;
  referenceCode: string;
  trackingSecret: string;
  requestTypeLabel: string;
}): Promise<'sent' | 'not_configured' | 'failed'> {
  if (!RESEND_API_KEY || !EMAIL_FROM_ADDRESS) return 'not_configured';
  const endpoint = 'https://api.resend.com/emails';
  if (!isSafeOutboundUrl(endpoint)) return 'failed';
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: EMAIL_FROM_ADDRESS,
        to: [params.toEmail],
        subject: `NITROX Request Confirmation — ${params.referenceCode}`,
        text: `Hello ${params.clientName},\n\nThank you for contacting NITROX Technology.\nRequest Type: ${params.requestTypeLabel}\nReference Code: ${params.referenceCode}\nTracking Secret: ${params.trackingSecret}\n\nKeep both your Reference Code and Tracking Secret safe. You can check status updates, published quotations, and deliverables anytime on our Track Request page.\n`,
      }),
    });
    return res.ok ? 'sent' : 'failed';
  } catch {
    return 'failed';
  }
}

async function requireAdminMiddleware(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) {
    res.status(401).json({ ok: false, error: 'Admin authentication bearer token required.' });
    return;
  }

  const serviceDb = getServiceSupabase();
  const userDb = getAnonOrUserSupabase(token);
  const clientToUse = serviceDb || userDb;

  if (!clientToUse) {
    res.status(503).json({ ok: false, error: 'Supabase configuration missing on server.' });
    return;
  }

  try {
    const { data: userRes, error: authErr } = await clientToUse.auth.getUser(token);
    if (authErr || !userRes?.user) {
      res.status(401).json({ ok: false, error: 'Invalid or expired admin session token.' });
      return;
    }

    const { data: roleRow } = await clientToUse
      .from('agency_admin_roles')
      .select('role, is_active')
      .eq('user_id', userRes.user.id)
      .eq('is_active', true)
      .maybeSingle();

    if (!roleRow) {
      res.status(403).json({ ok: false, error: 'Access denied: active NITROX admin role required.' });
      return;
    }

    (req as Request & { adminUser?: { id: string; email?: string; role: string } }).adminUser = {
      id: userRes.user.id,
      email: userRes.user.email,
      role: roleRow.role,
    };
    next();
  } catch {
    res.status(500).json({ ok: false, error: 'Unable to verify admin credentials.' });
  }
}

function requireSuperAdminMiddleware(req: Request, res: Response, next: NextFunction) {
  void requireAdminMiddleware(req, res, () => {
    const adminUser = (req as Request & { adminUser?: { id: string; email?: string; role: string } }).adminUser;
    if (!adminUser || adminUser.role !== 'super_admin') {
      res.status(403).json({
        ok: false,
        error: 'Super Admin access is required for AI Visual Asset Studio.',
      });
      return;
    }
    next();
  });
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Baseline Security Headers (iframe-compatible)
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('X-DNS-Prefetch-Control', 'off');

    const reqPath = (req.path || '/').toLowerCase();
    if (
      reqPath.startsWith('/admin') ||
      reqPath.startsWith('/studio') ||
      reqPath.startsWith('/track') ||
      reqPath.startsWith('/portal') ||
      reqPath.startsWith('/client') ||
      reqPath.startsWith('/dashboard') ||
      reqPath.startsWith('/auth') ||
      reqPath.startsWith('/api')
    ) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
      res.setHeader('Cache-Control', 'no-store, max-age=0');
      res.setHeader('Pragma', 'no-cache');
    }
    next();
  });

  // Upload and AI image-edit endpoints get expanded JSON limits; all other routes 1mb
  app.use('/api/guest/upload', express.json({ limit: '15mb' }));
  app.use('/api/admin/ai/generate-visual', express.json({ limit: '12mb' }));
  app.use('/api', express.json({ limit: '1mb' }));

  // =========================================================================
  // PUBLIC GUEST ROUTES (NO ACCOUNT / LOGIN REQUIRED)
  // =========================================================================

  app.post('/api/guest/upload-url', async (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`upload-url:${ip}`, 15, 5 * 60 * 1000)) {
      res.status(429).json({ ok: false, error: 'Too many upload requests. Please wait a few minutes.' });
      return;
    }

    try {
      const { fileName, mimeType, sizeBytes, headerBytesBase64 } = req.body || {};
      const check = validateAttachmentMetadata({
        fileName: String(fileName || ''),
        mimeType: String(mimeType || ''),
        sizeBytes: Number(sizeBytes || 0),
      });
      if (!check.valid) {
        res.status(400).json({ ok: false, error: check.error });
        return;
      }

      if (typeof headerBytesBase64 !== 'string' || !headerBytesBase64.trim()) {
        res.status(400).json({ ok: false, error: 'Missing file header signature for security verification.' });
        return;
      }

      const rawHeader = headerBytesBase64.includes(',') ? headerBytesBase64.split(',')[1] : headerBytesBase64;
      const headerBuf = Buffer.from(rawHeader, 'base64');
      const cleanName = path.basename(String(fileName || 'file')).replace(/[^a-zA-Z0-9._-]/g, '_');
      const ext = path.extname(cleanName).toLowerCase();

      if (!verifyMagicBytes(headerBuf, ext)) {
        res.status(400).json({
          ok: false,
          error:
            'File content signature does not match its extension. Please upload an authentic document or image.',
        });
        return;
      }

      const serviceDb = getServiceSupabase();
      if (!serviceDb) {
        res.status(503).json({
          ok: false,
          error: 'Private attachment storage authorization is not configured on this server.',
        });
        return;
      }

      const objectPath = `guest-requests/${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}-${cleanName}`;
      const { data, error } = await serviceDb.storage
        .from('private-attachments')
        .createSignedUploadUrl(objectPath);

      if (error || !data?.signedUrl || !data?.token) {
        const msg = String(error?.message || '').toLowerCase();
        console.warn('[api/guest/upload-url] createSignedUploadUrl error:', error?.message || 'missing url/token');
        const isConfigOrRls =
          msg.includes('row-level security') ||
          msg.includes('signature') ||
          msg.includes('jwt') ||
          msg.includes('unauthorized') ||
          msg.includes('bucket');
        res.status(isConfigOrRls ? 503 : 502).json({
          ok: false,
          error: isConfigOrRls
            ? 'Private attachment storage requires server configuration or Migration 032 + Edge Function `guest-upload-url` deployment.'
            : 'Unable to issue signed upload authorization right now. Please try again.',
        });
        return;
      }

      res.status(200).json({
        ok: true,
        bucket: 'private-attachments',
        storagePath: objectPath,
        signedUrl: data.signedUrl,
        token: data.token,
        fileName: cleanName,
        mimeType: String(mimeType || 'application/octet-stream'),
        fileSizeBytes: Number(sizeBytes),
        expiresInSeconds: 120,
      });
    } catch {
      res.status(500).json({ ok: false, error: 'Unable to authorize attachment upload right now.' });
    }
  });

  app.post('/api/guest/upload-verify', async (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`upload-verify:${ip}`, 25, 5 * 60 * 1000)) {
      res.status(429).json({ ok: false, error: 'Too many verification attempts. Please wait a few minutes.' });
      return;
    }

    try {
      const storagePath = String(req.body?.storagePath || '').trim();
      const rawFileName = String(req.body?.fileName || storagePath.split('/').pop() || '');
      const mimeType = String(req.body?.mimeType || 'application/octet-stream');

      if (
        !storagePath.startsWith('guest-requests/') ||
        storagePath.includes('..') ||
        storagePath.includes('\\') ||
        storagePath.includes('\0')
      ) {
        res.status(400).json({ ok: false, error: 'Invalid private storage path.' });
        return;
      }

      const metaCheck = validateAttachmentMetadata({
        fileName: rawFileName,
        mimeType,
        sizeBytes: 1,
      });
      if (!metaCheck.valid) {
        res.status(400).json({ ok: false, error: metaCheck.error });
        return;
      }

      const serviceDb = getServiceSupabase();
      if (!serviceDb) {
        res.status(503).json({ ok: false, error: 'Private attachment storage is not configured on this server.' });
        return;
      }

      const { data: blob, error: dlErr } = await serviceDb.storage
        .from('private-attachments')
        .download(storagePath);

      if (dlErr || !blob) {
        res.status(400).json({ ok: false, error: 'Uploaded file could not be verified in private storage.' });
        return;
      }

      const buf = Buffer.from(await blob.arrayBuffer());
      const cleanName = path.basename(rawFileName).replace(/[^a-zA-Z0-9._-]/g, '_');
      const ext = path.extname(cleanName).toLowerCase();

      if (buf.length <= 0 || buf.length > MAX_GUEST_ATTACHMENT_BYTES || !verifyMagicBytes(buf, ext)) {
        await serviceDb.storage.from('private-attachments').remove([storagePath]);
        res.status(400).json({
          ok: false,
          error: 'Uploaded attachment failed size or content-signature verification and was removed.',
        });
        return;
      }

      res.status(200).json({
        ok: true,
        verified: true,
        bucket: 'private-attachments',
        storagePath,
        fileName: cleanName,
        mimeType,
        fileSizeBytes: buf.length,
      });
    } catch {
      res.status(500).json({ ok: false, error: 'Unable to verify uploaded attachment.' });
    }
  });

  app.post('/api/guest/upload', async (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`upload:${ip}`, 15, 5 * 60 * 1000)) {
      res.status(429).json({ ok: false, error: 'Too many uploads. Please wait a few minutes.' });
      return;
    }

    try {
      const { fileName, mimeType, sizeBytes, base64Data } = req.body || {};
      const check = validateAttachmentMetadata({
        fileName: String(fileName || ''),
        mimeType: String(mimeType || ''),
        sizeBytes: Number(sizeBytes || 0),
      });
      if (!check.valid) {
        res.status(400).json({ ok: false, error: check.error });
        return;
      }
      if (typeof base64Data !== 'string' || !base64Data.length) {
        res.status(400).json({ ok: false, error: 'Missing attachment content.' });
        return;
      }

      const rawBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
      const buf = Buffer.from(rawBase64, 'base64');
      if (buf.length === 0 || buf.length > MAX_GUEST_ATTACHMENT_BYTES) {
        res.status(400).json({ ok: false, error: 'Decoded file size is invalid or exceeds 10 MB.' });
        return;
      }

      const cleanName = path.basename(String(fileName || 'file')).replace(/[^a-zA-Z0-9._-]/g, '_');
      const ext = path.extname(cleanName).toLowerCase();
      if (!verifyMagicBytes(buf, ext)) {
        res.status(400).json({
          ok: false,
          error:
            'File content signature does not match its extension. Please upload an authentic document or image.',
        });
        return;
      }

      const objectPath = `guest-requests/${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}-${cleanName}`;
      const serviceDb = getServiceSupabase();

      if (!serviceDb) {
        res.status(503).json({
          ok: false,
          error: 'Attachment storage service is not configured on the server.',
        });
        return;
      }

      const { error: upErr } = await serviceDb.storage
        .from('private-attachments')
        .upload(objectPath, buf, {
          contentType: String(mimeType || 'application/octet-stream'),
          upsert: false,
        });
      if (upErr) {
        console.warn('[api/guest/upload] storage upload error:', upErr.message);
        const msg = String(upErr.message || '').toLowerCase();
        const isConfigOrRls =
          msg.includes('row-level security') ||
          msg.includes('signature') ||
          msg.includes('jwt') ||
          msg.includes('unauthorized') ||
          msg.includes('bucket');
        res.status(isConfigOrRls ? 503 : 502).json({
          ok: false,
          error: isConfigOrRls
            ? 'Private attachment storage requires server configuration or Edge Function `guest-upload-url` deployment.'
            : 'Failed to store attachment safely. Please try again.',
        });
        return;
      }

      res.status(200).json({
        ok: true,
        bucket: 'private-attachments',
        storagePath: objectPath,
        fileName: cleanName,
        mimeType: String(mimeType || 'application/octet-stream'),
        fileSizeBytes: buf.length,
      });
    } catch {
      res.status(500).json({
        ok: false,
        error: 'Attachment upload failed. Please verify the file format and try again.',
      });
    }
  });

  app.post('/api/guest/submit', async (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`submit:${ip}`, 10, 5 * 60 * 1000)) {
      res.status(429).json({
        ok: false,
        error: 'Too many submissions in a short window. Please wait a couple of minutes.',
      });
      return;
    }

    try {
      const validation = validateGuestSubmission(req.body || {});
      if (!validation.valid) {
        res.status(400).json({
          ok: false,
          error: Object.values(validation.errors)[0] || 'Invalid submission fields.',
          errors: validation.errors,
        });
        return;
      }

      const clean = validation.sanitized;
      const fingerprint = computeSubmissionFingerprint({
        email: clean.email,
        requestType: clean.requestType,
        projectTitle: clean.projectTitle,
        projectDescription: clean.projectDescription,
      });

      const rawAttachments: Array<{
        storagePath?: string;
        fileName?: string;
        mimeType?: string;
        fileSizeBytes?: number;
      }> = Array.isArray(req.body?.attachments) ? req.body.attachments.slice(0, 5) : [];
      const sanitizedAttachments = rawAttachments
        .map((att) => {
          const storagePath = String(att?.storagePath || '').trim();
          if (!storagePath.startsWith('guest-requests/') || storagePath.includes('..')) return null;
          const fileName = path
            .basename(String(att?.fileName || 'attachment'))
            .replace(/[^a-zA-Z0-9._-]/g, '_');
          const mimeType = String(att?.mimeType || 'application/octet-stream').slice(0, 120);
          const fileSizeBytes = Number(att?.fileSizeBytes || 0);
          const metaCheck = validateAttachmentMetadata({
            fileName,
            mimeType,
            sizeBytes: fileSizeBytes,
          });
          if (!metaCheck.valid) return null;
          return { storagePath, fileName, mimeType, fileSizeBytes };
        })
        .filter(
          (
            item: { storagePath: string; fileName: string; mimeType: string; fileSizeBytes: number } | null
          ): item is { storagePath: string; fileName: string; mimeType: string; fileSizeBytes: number } =>
            Boolean(item)
        );

      // 1) Prefer Supabase Migration 029 RPC when provisioned
      const serviceDb = getServiceSupabase();
      const anonDb = getAnonOrUserSupabase();
      const dbForRpc = serviceDb || anonDb;

      if (dbForRpc) {
        const rpcPayload = {
          request_type: clean.requestType,
          client_name: clean.fullName,
          client_email: clean.email,
          client_phone: clean.phone,
          client_whatsapp: clean.whatsappNumber || clean.phone,
          client_country: clean.country || null,
          company_name: clean.companyName || null,
          contact_preference: clean.contactPreference,
          service_id: clean.serviceId || null,
          service_category: clean.serviceCategory || null,
          specialist_id: clean.specialistId || null,
          specialist_name: clean.specialistName || null,
          project_id: clean.projectId || null,
          project_title: clean.projectTitle || clean.serviceCategory || null,
          project_description: clean.projectDescription,
          budget_range: clean.budgetRange || null,
          preferred_deadline: clean.preferredDeadline || null,
          preferred_time_slot: clean.preferredTimeSlot || null,
          consultation_type: clean.consultationType || null,
          required_features: clean.requiredFeatures || [],
          reference_links: clean.referenceLinks || [],
          additional_instructions:
            [
              clean.country ? `Country: ${clean.country}` : '',
              clean.additionalInstructions || '',
            ]
              .filter(Boolean)
              .join(' | ') || null,
          submission_fingerprint: fingerprint,
          source_page: clean.sourcePage || '/order',
          attachments: sanitizedAttachments.map((att) => ({
            storage_path: att.storagePath,
            file_name: att.fileName,
            mime_type: att.mimeType,
            file_size_bytes: att.fileSizeBytes,
          })),
        };

        const { data: rpcResult, error: rpcErr } = await dbForRpc.rpc('guest_submit_client_request', {
          p_payload: rpcPayload,
        });

        if (rpcErr && rpcErr.message?.toLowerCase().includes('duplicate submission')) {
          res.status(409).json({
            ok: false,
            error: rpcErr.message,
          });
          return;
        }

        if (!rpcErr && rpcResult?.reference_code) {
          const nowIso = new Date().toISOString();
          if (serviceDb && sanitizedAttachments.length > 0 && typeof rpcResult.attachments_linked !== 'number') {
            const { error: filesErr } = await serviceDb.from('request_files').insert(
              sanitizedAttachments.map(
                (att: {
                  storagePath: string;
                  fileName: string;
                  mimeType: string;
                  fileSizeBytes: number;
                }) => ({
                  request_id: rpcResult.id,
                  file_kind: 'reference' as const,
                  bucket_name: 'private-attachments' as const,
                  storage_path: att.storagePath,
                  file_name: att.fileName,
                  mime_type: att.mimeType,
                  file_size_bytes: att.fileSizeBytes,
                  is_published_to_client: false,
                })
              )
            );
            if (filesErr) {
              await serviceDb.from('client_requests').delete().eq('id', rpcResult.id);
              res.status(502).json({
                ok: false,
                error: 'Your request record could not link the uploaded attachments. Please try again.',
              });
              return;
            }
          }

          const emailStatus = await sendOptionalGuestConfirmationEmail({
            toEmail: clean.email,
            clientName: clean.fullName,
            referenceCode: rpcResult.reference_code,
            trackingSecret: rpcResult.tracking_secret,
            requestTypeLabel:
              clean.requestType === 'specialist_booking'
                ? 'Specialist Booking'
                : clean.requestType === 'custom_project'
                  ? 'Custom Project Request'
                  : 'Service Order',
          });

          void dispatchOfficialAdminNotification({
            eventType: clean.requestType,
            requestId: String(rpcResult.id),
            referenceCode: String(rpcResult.reference_code),
            clientName: clean.fullName,
            clientEmail: clean.email,
            clientPhone: clean.phone,
            country: clean.country,
            companyName: clean.companyName,
            contactPreference: clean.contactPreference,
            serviceOrSubject: clean.serviceCategory || clean.projectTitle || 'Agency Service',
            specialistName: clean.specialistName,
            budgetRange: clean.budgetRange,
            deadlineOrTimeline: clean.preferredDeadline,
            projectTitle: clean.projectTitle,
            projectDescription: clean.projectDescription,
            submittedAtIso: rpcResult.created_at || nowIso,
            attachmentCount: sanitizedAttachments.length,
            attachmentNames: sanitizedAttachments.map((a) => a.fileName),
          }).catch(() => {});

          res.status(200).json({
            ok: true,
            id: rpcResult.id,
            referenceCode: rpcResult.reference_code,
            trackingSecret: rpcResult.tracking_secret,
            requestType: clean.requestType,
            currentStatus: 'New Request',
            emailNotificationStatus: emailStatus,
            createdAt: rpcResult.created_at || nowIso,
          });
          return;
        }
      }

      // 2) Fallback in-memory durable store when DB migration 029 is not yet applied
      for (const existing of localRequestsStore.values()) {
        if (
          existing.submission_fingerprint === fingerprint &&
          Date.now() - new Date(existing.created_at).getTime() < 120_000
        ) {
          res.status(409).json({
            ok: false,
            error: 'Duplicate submission detected. Please wait a moment or check your confirmation reference.',
          });
          return;
        }
      }

      let refCode = generateReferenceCode(clean.requestType);
      while (localRequestsStore.has(refCode)) {
        refCode = generateReferenceCode(clean.requestType);
      }
      const trackingSecret = generateTrackingSecret();
      const salt = generateSaltHex();
      const hash = await hashTrackingSecret(trackingSecret, salt);
      const nowIso = new Date().toISOString();
      const id = crypto.randomUUID();

      const emailStatus = await sendOptionalGuestConfirmationEmail({
        toEmail: clean.email,
        clientName: clean.fullName,
        referenceCode: refCode,
        trackingSecret,
        requestTypeLabel:
          clean.requestType === 'specialist_booking'
            ? 'Specialist Booking'
            : clean.requestType === 'custom_project'
              ? 'Custom Project Request'
              : 'Service Order',
      });

      const record: LocalRequestRecord = {
        id,
        reference_code: refCode,
        request_type: clean.requestType,
        client_name: clean.fullName,
        client_email: clean.email,
        client_phone: clean.phone,
        client_whatsapp: clean.whatsappNumber || clean.phone,
        client_country: clean.country || null,
        company_name: clean.companyName || null,
        contact_preference: clean.contactPreference,
        service_id: clean.serviceId || null,
        service_category: clean.serviceCategory || null,
        specialist_id: clean.specialistId || null,
        specialist_name: clean.specialistName || null,
        project_id: clean.projectId || null,
        project_title: clean.projectTitle || clean.serviceCategory || null,
        project_description: clean.projectDescription,
        budget_range: clean.budgetRange || null,
        preferred_deadline: clean.preferredDeadline || null,
        preferred_time_slot: clean.preferredTimeSlot || null,
        consultation_type: clean.consultationType || null,
        delivery_estimate: clean.preferredDeadline || null,
        required_features: clean.requiredFeatures || [],
        reference_links: clean.referenceLinks || [],
        additional_instructions:
          [
            clean.country ? `Country: ${clean.country}` : '',
            clean.additionalInstructions || '',
          ]
            .filter(Boolean)
            .join(' | ') || null,
        submission_fingerprint: fingerprint,
        current_status: 'New Request',
        priority: 'Medium',
        is_archived: false,
        cancellation_reason: null,
        rejection_reason: null,
        secret_salt: salt,
        secret_hash: hash,
        created_at: nowIso,
        updated_at: nowIso,
        public_updates: [
          {
            id: crypto.randomUUID(),
            title: 'Request Received',
            message: 'Your request has been logged with NITROX Technology and queued for team review.',
            status_at_time: 'New Request',
            created_at: nowIso,
          },
        ],
        status_history: [
          {
            id: crypto.randomUUID(),
            previous_status: null,
            new_status: 'New Request',
            changed_by_name: 'Guest Submission',
            note: 'Request created and reference code issued.',
            created_at: nowIso,
          },
        ],
        internal_notes: [],
        communications: [],
        quotations: [],
        payments: [],
        assignments: [],
        files: sanitizedAttachments.map(
          (att: {
            storagePath: string;
            fileName: string;
            mimeType: string;
            fileSizeBytes: number;
          }) => ({
            id: crypto.randomUUID(),
            file_kind: 'reference' as const,
            storage_path: att.storagePath,
            file_name: att.fileName,
            mime_type: att.mimeType,
            file_size_bytes: att.fileSizeBytes,
            is_published_to_client: false,
            created_at: nowIso,
          })
        ),
        audit_logs: [
          {
            id: crypto.randomUUID(),
            request_id: id,
            reference_code: refCode,
            actor_type: 'guest',
            actor_label: 'Guest Client',
            action: 'request_created',
            details: { request_type: clean.requestType },
            created_at: nowIso,
          },
        ],
      };

      localRequestsStore.set(refCode, record);

      void dispatchOfficialAdminNotification({
        eventType: clean.requestType,
        requestId: id,
        referenceCode: refCode,
        clientName: clean.fullName,
        clientEmail: clean.email,
        clientPhone: clean.phone,
        country: clean.country,
        companyName: clean.companyName,
        contactPreference: clean.contactPreference,
        serviceOrSubject: clean.serviceCategory || clean.projectTitle || 'Agency Service',
        specialistName: clean.specialistName,
        budgetRange: clean.budgetRange,
        deadlineOrTimeline: clean.preferredDeadline,
        projectTitle: clean.projectTitle,
        projectDescription: clean.projectDescription,
        submittedAtIso: nowIso,
        attachmentCount: sanitizedAttachments.length,
        attachmentNames: sanitizedAttachments.map((a) => a.fileName),
      }).catch(() => {});

      res.status(200).json({
        ok: true,
        id,
        referenceCode: refCode,
        trackingSecret,
        requestType: clean.requestType,
        currentStatus: 'New Request',
        emailNotificationStatus: emailStatus,
        createdAt: nowIso,
      });
    } catch {
      res.status(500).json({
        ok: false,
        error: 'Unable to submit request right now. Please try again.',
      });
    }
  });

  app.post('/api/guest/track', async (req: Request, res: Response) => {
    const ip = getClientIp(req);
    const refCode = normalizeReferenceCode(req.body?.referenceCode || req.body?.reference_code);
    const secret = String(req.body?.trackingSecret || req.body?.tracking_secret || '').trim();

    if (!checkRateLimit(`track:${ip}:${refCode}`, 15, 5 * 60 * 1000)) {
      res.status(429).json({
        ok: false,
        matched: false,
        error: 'Too many tracking verification attempts. Please wait a few minutes and try again.',
      });
      return;
    }

    if (!isValidReferenceCodeFormat(refCode) || secret.length < 10) {
      res.status(404).json({
        ok: false,
        matched: false,
        error: 'No matching request found for those credentials. Check both Reference Code and Tracking Secret.',
      });
      return;
    }

    const serviceDb = getServiceSupabase();
    const anonDb = getAnonOrUserSupabase();
    const dbForRpc = serviceDb || anonDb;

    if (dbForRpc) {
      const { data, error } = await dbForRpc.rpc('guest_lookup_request_status', {
        p_reference_code: refCode,
        p_tracking_secret: secret,
      });

      if (!error && data?.matched && data.request) {
        if (serviceDb && Array.isArray(data.request.deliverables)) {
          for (const d of data.request.deliverables) {
            if (d.storage_path) {
              const { data: signed } = await serviceDb.storage
                .from('private-attachments')
                .createSignedUrl(d.storage_path, 3600);
              d.signed_url = signed?.signedUrl || null;
              delete d.storage_path;
            }
          }
        }
        res.status(200).json({
          ok: true,
          matched: true,
          request: sanitizePublicTrackingResponse(data.request),
        });
        return;
      }
    }

    // Check server local fallback store if DB didn't hold it
    const localRec = localRequestsStore.get(refCode);
    if (localRec) {
      const match = await verifyTrackingSecretHash(secret, localRec.secret_salt, localRec.secret_hash);
      if (match) {
        const activeQuotation =
          localRec.quotations.find((q) => q.is_published && !q.is_withdrawn) || null;
        res.status(200).json({
          ok: true,
          matched: true,
          request: sanitizePublicTrackingResponse({
            ...localRec,
            quotation: activeQuotation,
            deliverables: localRec.files.filter((f) => f.file_kind === 'deliverable' && f.is_published_to_client),
          }),
        });
        return;
      }
    }

    res.status(404).json({
      ok: false,
      matched: false,
      error: 'No matching request found for those credentials. Check both Reference Code and Tracking Secret.',
    });
  });

  app.post('/api/guest/quotation-decision', async (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`qdec:${ip}`, 15, 5 * 60 * 1000)) {
      res.status(429).json({ ok: false, error: 'Rate limit exceeded. Please wait a moment.' });
      return;
    }

    const refCode = normalizeReferenceCode(req.body?.referenceCode);
    const secret = String(req.body?.trackingSecret || '').trim();
    const decision = req.body?.decision === 'Accepted' ? 'Accepted' : 'Revision Requested';
    const notes = cleanPlainText(req.body?.notes || '', 1500);

    const dbForRpc = getServiceSupabase() || getAnonOrUserSupabase();
    if (dbForRpc) {
      const { data, error } = await dbForRpc.rpc('guest_respond_to_quotation', {
        p_reference_code: refCode,
        p_tracking_secret: secret,
        p_decision: decision,
        p_notes: notes,
      });
      if (!error && data?.ok) {
        res.status(200).json(data);
        return;
      }
    }

    const localRec = localRequestsStore.get(refCode);
    if (localRec && (await verifyTrackingSecretHash(secret, localRec.secret_salt, localRec.secret_hash))) {
      const activeQuote = localRec.quotations.find((q) => q.is_published && !q.is_withdrawn);
      if (!activeQuote) {
        res.status(400).json({ ok: false, error: 'No active published quotation available.' });
        return;
      }
      activeQuote.client_decision = decision;
      activeQuote.client_decision_notes = notes || null;
      const nextStatus: RequestWorkflowStatus = decision === 'Accepted' ? 'Approved' : 'Negotiation';
      const nowIso = new Date().toISOString();
      localRec.status_history.push({
        id: crypto.randomUUID(),
        previous_status: localRec.current_status,
        new_status: nextStatus,
        changed_by_name: 'Client Decision',
        note: notes || `Client marked quotation as ${decision}.`,
        created_at: nowIso,
      });
      localRec.current_status = nextStatus;
      localRec.updated_at = nowIso;
      localRec.audit_logs.unshift({
        id: crypto.randomUUID(),
        request_id: localRec.id,
        reference_code: localRec.reference_code,
        actor_type: 'guest',
        actor_label: 'Guest Client',
        action: 'quotation_decision',
        details: { decision, new_status: nextStatus },
        created_at: nowIso,
      });
      res.status(200).json({ ok: true, decision, new_status: nextStatus });
      return;
    }

    res.status(403).json({ ok: false, error: 'Unable to verify reference code and tracking secret.' });
  });

  app.post('/api/guest/verify-review', async (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`vrev:${ip}`, 20, 5 * 60 * 1000)) {
      res.status(429).json({
        eligible: false,
        reason: 'Too many review verification attempts. Please wait a few minutes and try again.',
      });
      return;
    }

    const refCode = normalizeReferenceCode(req.body?.referenceCode);
    const secret = String(req.body?.trackingSecret || '').trim();

    const dbForRpc = getServiceSupabase() || getAnonOrUserSupabase();
    if (dbForRpc) {
      const { data, error } = await dbForRpc.rpc('guest_verify_review_eligibility', {
        p_reference_code: refCode,
        p_tracking_secret: secret,
      });
      if (!error && data) {
        res.status(200).json(data);
        return;
      }
    }

    const localRec = localRequestsStore.get(refCode);
    if (localRec && (await verifyTrackingSecretHash(secret, localRec.secret_salt, localRec.secret_hash))) {
      const eligible = isGuestRequestEligibleForReview(localRec.current_status, localRec.reference_code);
      res.status(200).json({
        eligible,
        reference_code: localRec.reference_code,
        reason: eligible
          ? undefined
          : 'Verified project reviews unlock once your project reaches Completed status.',
      });
      return;
    }

    res.status(404).json({
      eligible: false,
      reason: 'Reference code and tracking secret could not be verified.',
    });
  });

  // Public Contact / Project Inquiry Official Notification Trigger (Non-Blocking & Rate-Limited)
  app.post('/api/guest/notify-enquiry', async (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`notify_enq:${ip}`, 8, 10 * 60 * 1000)) {
      res.status(429).json({ ok: false, error: 'Too many notification requests.' });
      return;
    }

    const clientName = cleanPlainText(req.body?.clientName || '', 120);
    const clientEmail = String(req.body?.clientEmail || '').trim().toLowerCase().slice(0, 180);
    const projectDescription = cleanPlainText(req.body?.projectDescription || '', 3000);
    const serviceOrSubject = cleanPlainText(req.body?.serviceOrSubject || 'Agency Project Inquiry', 180);

    if (!clientName || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clientEmail) || projectDescription.length < 10) {
      res.status(400).json({ ok: false, error: 'Valid enquiry details are required.' });
      return;
    }

    const logEntry = await dispatchOfficialAdminNotification({
      eventType: 'contact_enquiry',
      clientName,
      clientEmail,
      clientPhone: cleanPlainText(req.body?.clientPhone || '', 40) || null,
      country: cleanPlainText(req.body?.country || '', 100) || null,
      companyName: cleanPlainText(req.body?.companyName || '', 140) || null,
      serviceOrSubject,
      budgetRange: cleanPlainText(req.body?.budgetRange || '', 120) || null,
      deadlineOrTimeline: cleanPlainText(req.body?.deadlineOrTimeline || '', 120) || null,
      projectDescription,
      submittedAtIso: new Date().toISOString(),
    });

    res.status(200).json({
      ok: true,
      status: logEntry.status,
      recipientEmail: logEntry.recipient_email,
    });
  });

  // =========================================================================
  // ADMIN-ONLY ROUTES (STRICT BEARER TOKEN + ADMIN RBAC VERIFICATION)
  // =========================================================================

  app.get('/api/admin/requests', requireAdminMiddleware, async (req: Request, res: Response) => {
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    const db = getServiceSupabase() || getAnonOrUserSupabase(token);
    if (db) {
      const { data, error } = await db
        .from('client_requests')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(500);
      if (!error && Array.isArray(data)) {
        res.status(200).json({ ok: true, requests: data });
        return;
      }
    }

    const fallbackList = Array.from(localRequestsStore.values())
      .map((rec) => {
        const { secret_salt: _s, secret_hash: _h, ...safeRec } = rec;
        return safeRec;
      })
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    res.status(200).json({ ok: true, requests: fallbackList });
  });

  app.get('/api/admin/requests/:id', requireAdminMiddleware, async (req: Request, res: Response) => {
    const requestId = String(req.params.id || '').trim();
    if (!requestId) {
      res.status(400).json({ ok: false, error: 'Request ID is required.' });
      return;
    }
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    const db = getServiceSupabase() || getAnonOrUserSupabase(token);
    if (db) {
      const [histRes, updRes, noteRes, commRes, quoteRes, payRes, assignRes, fileRes, auditRes] =
        await Promise.all([
          db.from('request_status_history').select('*').eq('request_id', requestId).order('created_at', { ascending: false }),
          db.from('request_public_updates').select('*').eq('request_id', requestId).order('created_at', { ascending: false }),
          db.from('request_internal_notes').select('*').eq('request_id', requestId).order('created_at', { ascending: false }),
          db.from('request_communications').select('*').eq('request_id', requestId).order('created_at', { ascending: false }),
          db.from('request_quotations').select('*, items:request_quotation_items(*)').eq('request_id', requestId).order('version', { ascending: false }),
          db.from('request_payments').select('*').eq('request_id', requestId).order('created_at', { ascending: false }),
          db.from('request_assignments').select('*').eq('request_id', requestId).order('created_at', { ascending: false }),
          db.from('request_files').select('*').eq('request_id', requestId).order('created_at', { ascending: false }),
          db.from('request_audit_logs').select('*').eq('request_id', requestId).order('created_at', { ascending: false }).limit(50),
        ]);
      if (!histRes.error) {
        res.status(200).json({
          ok: true,
          history: histRes.data || [],
          publicUpdates: updRes.data || [],
          internalNotes: noteRes.data || [],
          communications: commRes.data || [],
          quotations: quoteRes.data || [],
          payments: payRes.data || [],
          assignments: assignRes.data || [],
          files: fileRes.data || [],
          auditLogs: auditRes.data || [],
        });
        return;
      }
    }

    const localRec = findLocalRequestById(requestId);
    if (localRec) {
      res.status(200).json({
        ok: true,
        history: localRec.status_history,
        publicUpdates: localRec.public_updates,
        internalNotes: localRec.internal_notes,
        communications: localRec.communications,
        quotations: localRec.quotations,
        payments: localRec.payments,
        assignments: localRec.assignments,
        files: localRec.files,
        auditLogs: localRec.audit_logs,
      });
      return;
    }

    res.status(404).json({ ok: false, error: 'Request not found.' });
  });

  app.post('/api/admin/requests/update', requireAdminMiddleware, async (req: Request, res: Response) => {
    const adminUser = (req as Request & { adminUser?: { id: string; email?: string } }).adminUser;
    const requestId = String(req.body?.requestId || '').trim();
    const patch = (req.body?.patch || {}) as Record<string, unknown>;
    if (!requestId) {
      res.status(400).json({ ok: false, error: 'Request ID is required.' });
      return;
    }

    const previousStatus = String(patch.previous_status || 'New Request') as RequestWorkflowStatus;
    const nextStatus = String(patch.current_status || previousStatus) as RequestWorkflowStatus;
    const transCheck = validateRequestStatusTransition({
      previousStatus,
      nextStatus,
      reason: typeof patch.reason === 'string' ? patch.reason : typeof patch.admin_note === 'string' ? patch.admin_note : '',
    });
    if (!transCheck.valid) {
      res.status(400).json({ ok: false, error: transCheck.error });
      return;
    }

    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    const db = getServiceSupabase() || getAnonOrUserSupabase(token);
    if (db) {
      const { data, error } = await db.rpc('admin_update_client_request', {
        p_request_id: requestId,
        p_patch: {
          ...patch,
          reason: transCheck.cleanReason,
          changed_by_name: adminUser?.email || 'NITROX Admin',
        },
      });
      if (!error && data?.ok) {
        res.status(200).json(data);
        return;
      }
      if (error && !error.message?.includes('Could not find the function')) {
        res.status(400).json({ ok: false, error: error.message });
        return;
      }
    }

    const localRec = findLocalRequestById(requestId);
    if (localRec) {
      const nowIso = new Date().toISOString();
      if (typeof patch.client_name === 'string' && patch.client_name.trim()) {
        localRec.client_name = cleanPlainText(patch.client_name, 120);
      }
      if (typeof patch.client_email === 'string' && patch.client_email.trim()) {
        localRec.client_email = patch.client_email.trim().toLowerCase().slice(0, 180);
      }
      if (typeof patch.client_phone === 'string' && patch.client_phone.trim()) {
        localRec.client_phone = cleanPlainText(patch.client_phone, 40);
      }
      if ('client_whatsapp' in patch) {
        localRec.client_whatsapp = cleanPlainText(patch.client_whatsapp, 40) || localRec.client_phone;
      }
      if ('company_name' in patch) {
        localRec.company_name = cleanPlainText(patch.company_name, 140) || null;
      }
      if ('project_title' in patch) {
        localRec.project_title = cleanPlainText(patch.project_title, 200) || null;
      }
      if (typeof patch.project_description === 'string' && patch.project_description.trim()) {
        localRec.project_description = cleanPlainText(patch.project_description, 5000);
      }
      if ('budget_range' in patch) {
        localRec.budget_range = cleanPlainText(patch.budget_range, 100) || null;
      }
      if ('preferred_deadline' in patch) {
        localRec.preferred_deadline = cleanPlainText(patch.preferred_deadline, 80) || null;
      }
      if ('specialist_name' in patch) {
        localRec.specialist_name = cleanPlainText(patch.specialist_name, 140) || null;
      }
      if ('delivery_estimate' in patch) {
        localRec.delivery_estimate = cleanPlainText(patch.delivery_estimate, 120) || null;
      }
      if (typeof patch.priority === 'string') {
        localRec.priority = patch.priority as RequestPriorityLevel;
      }
      if (typeof patch.is_archived === 'boolean') {
        localRec.is_archived = patch.is_archived;
      }
      if (nextStatus === 'Cancelled') localRec.cancellation_reason = transCheck.cleanReason;
      if (nextStatus === 'Rejected') localRec.rejection_reason = transCheck.cleanReason;
      if (nextStatus !== localRec.current_status) {
        localRec.status_history.unshift({
          id: crypto.randomUUID(),
          previous_status: localRec.current_status,
          new_status: nextStatus,
          changed_by_name: adminUser?.email || 'NITROX Admin',
          note: transCheck.cleanReason || `Status changed to ${nextStatus}.`,
          created_at: nowIso,
        });
      }
      localRec.current_status = nextStatus;
      localRec.updated_at = nowIso;
      localRec.audit_logs.unshift({
        id: crypto.randomUUID(),
        request_id: localRec.id,
        reference_code: localRec.reference_code,
        actor_type: 'admin',
        actor_label: adminUser?.email || 'Admin',
        action: 'request_updated',
        details: { new_status: nextStatus, priority: localRec.priority },
        created_at: nowIso,
      });
      res.status(200).json({ ok: true, id: localRec.id, current_status: localRec.current_status });
      return;
    }

    res.status(404).json({ ok: false, error: 'Request not found.' });
  });

  app.post('/api/admin/requests/assignments', requireAdminMiddleware, async (req: Request, res: Response) => {
    const adminUser = (req as Request & { adminUser?: { id: string; email?: string } }).adminUser;
    const {
      id: assignmentId,
      requestId,
      teamMemberId,
      specialistName,
      priority = 'Medium',
      startDate = null,
      deadline = null,
      tasks = [],
      status = 'Assigned',
      notes = '',
    } = req.body || {};

    if (!requestId || !specialistName) {
      res.status(400).json({ ok: false, error: 'Request ID and specialist name are required.' });
      return;
    }

    const cleanTasks = Array.isArray(tasks)
      ? tasks.slice(0, 30).map((t: { id?: string; title?: string; completed?: boolean }) => ({
          id: String(t.id || crypto.randomUUID()),
          title: cleanPlainText(t.title || '', 180),
          completed: Boolean(t.completed),
        }))
      : [];

    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    const db = getServiceSupabase() || getAnonOrUserSupabase(token);
    if (db) {
      if (assignmentId) {
        const { data, error } = await db
          .from('request_assignments')
          .update({
            team_member_id: teamMemberId || null,
            specialist_name: cleanPlainText(specialistName, 140),
            priority,
            start_date: startDate || null,
            deadline: deadline || null,
            tasks: cleanTasks,
            status,
            notes: cleanPlainText(notes, 1000) || null,
          })
          .eq('id', assignmentId)
          .select()
          .single();
        if (!error && data) {
          res.status(200).json({ ok: true, assignment: data });
          return;
        }
      } else {
        const { data, error } = await db
          .from('request_assignments')
          .insert({
            request_id: requestId,
            team_member_id: teamMemberId || null,
            specialist_name: cleanPlainText(specialistName, 140),
            assigned_by_admin_id: adminUser?.id || null,
            priority,
            start_date: startDate || null,
            deadline: deadline || null,
            tasks: cleanTasks,
            status,
            notes: cleanPlainText(notes, 1000) || null,
          })
          .select()
          .single();
        if (!error && data) {
          res.status(200).json({ ok: true, assignment: data });
          return;
        }
      }
    }

    const localRec = findLocalRequestById(String(requestId));
    if (localRec) {
      const nowIso = new Date().toISOString();
      const idx = assignmentId ? localRec.assignments.findIndex((a) => a.id === assignmentId) : -1;
      const entry = {
        id: idx >= 0 ? localRec.assignments[idx].id : crypto.randomUUID(),
        request_id: localRec.id,
        team_member_id: teamMemberId || null,
        specialist_name: cleanPlainText(specialistName, 140),
        priority: priority as RequestPriorityLevel,
        start_date: startDate || null,
        deadline: deadline || null,
        tasks: cleanTasks,
        status,
        notes: cleanPlainText(notes, 1000) || null,
        created_at: idx >= 0 ? localRec.assignments[idx].created_at : nowIso,
        updated_at: nowIso,
      };
      if (idx >= 0) localRec.assignments[idx] = entry;
      else localRec.assignments.unshift(entry);
      localRec.specialist_name = entry.specialist_name;
      res.status(200).json({ ok: true, assignment: entry });
      return;
    }

    res.status(400).json({ ok: false, error: 'Could not save assignment.' });
  });

  app.post('/api/admin/requests/quotation', requireAdminMiddleware, async (req: Request, res: Response) => {
    const {
      requestId,
      quotationId,
      currency = 'USD',
      discountType = 'none',
      discountValue = 0,
      deliveryEstimate = '',
      validUntil = null,
      publicNotes = '',
      publish = false,
      items = [],
    } = req.body || {};

    const calc = calculateQuotationTotals({
      items: items as QuotationLineItemInput[],
      discountType,
      discountValue: Number(discountValue || 0),
    });
    if (!calc.valid) {
      res.status(400).json({ ok: false, error: calc.error });
      return;
    }

    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    const db = getServiceSupabase() || getAnonOrUserSupabase(token);
    if (db) {
      const { data, error } = await db.rpc('admin_save_server_quotation', {
        p_request_id: requestId,
        p_currency: currency,
        p_discount_type: discountType,
        p_discount_value: Number(discountValue || 0),
        p_delivery_estimate: deliveryEstimate,
        p_valid_until: validUntil || null,
        p_public_notes: publicNotes,
        p_publish: Boolean(publish),
        p_items: calc.items.map((it) => ({
          title: it.title,
          description: it.description || '',
          quantity: it.quantity,
          unit_price: it.unitPrice,
        })),
        p_quotation_id: quotationId || null,
      });
      if (!error && data?.ok) {
        res.status(200).json(data);
        return;
      }
      if (error && !error.message?.includes('Could not find the function')) {
        res.status(400).json({ ok: false, error: error.message });
        return;
      }
    }

    const localRec = findLocalRequestById(String(requestId));
    if (localRec) {
      const nowIso = new Date().toISOString();
      if (publish) {
        localRec.quotations.forEach((q) => {
          q.is_published = false;
        });
      }
      const draftIdx = quotationId
        ? localRec.quotations.findIndex((q) => q.id === quotationId && !q.is_published && !q.is_withdrawn)
        : -1;
      const mappedItems = calc.items.map((it) => ({
        id: it.id || crypto.randomUUID(),
        title: it.title,
        description: it.description || null,
        quantity: it.quantity,
        unit_price: it.unitPrice,
        line_total: it.lineTotal,
      }));
      let savedId = '';
      if (draftIdx >= 0) {
        const q = localRec.quotations[draftIdx];
        q.currency = currency;
        q.subtotal = calc.subtotal;
        q.discount_type = discountType;
        q.discount_value = Number(discountValue || 0);
        q.discount_amount = calc.discountAmount;
        q.total_amount = calc.totalAmount;
        q.delivery_estimate = deliveryEstimate || null;
        q.valid_until = validUntil || null;
        q.public_notes = publicNotes || null;
        q.is_published = Boolean(publish);
        q.published_at = publish ? nowIso : null;
        q.items = mappedItems;
        savedId = q.id;
      } else {
        savedId = crypto.randomUUID();
        const nextVersion = localRec.quotations.reduce((m, q) => Math.max(m, q.version), 0) + 1;
        localRec.quotations.unshift({
          id: savedId,
          version: nextVersion,
          currency,
          subtotal: calc.subtotal,
          discount_type: discountType,
          discount_value: Number(discountValue || 0),
          discount_amount: calc.discountAmount,
          total_amount: calc.totalAmount,
          delivery_estimate: deliveryEstimate || null,
          valid_until: validUntil || null,
          public_notes: publicNotes || null,
          is_published: Boolean(publish),
          is_withdrawn: false,
          withdrawn_at: null,
          published_at: publish ? nowIso : null,
          client_decision: 'Pending',
          client_decision_notes: null,
          created_at: nowIso,
          items: mappedItems,
        });
      }
      if (publish && ['New Request', 'Under Review', 'Contacted', 'Quotation Preparing'].includes(localRec.current_status)) {
        localRec.current_status = 'Quotation Sent';
      }
      res.status(200).json({ ok: true, quotation_id: savedId, total_amount: calc.totalAmount });
      return;
    }

    res.status(400).json({ ok: false, error: 'Unable to save quotation.' });
  });

  app.post('/api/admin/requests/quotation/withdraw', requireAdminMiddleware, async (req: Request, res: Response) => {
    const quotationId = String(req.body?.quotationId || '').trim();
    if (!quotationId) {
      res.status(400).json({ ok: false, error: 'Quotation ID required.' });
      return;
    }
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    const db = getServiceSupabase() || getAnonOrUserSupabase(token);
    if (db) {
      const { data, error } = await db.rpc('admin_withdraw_quotation', {
        p_quotation_id: quotationId,
      });
      if (!error && data?.ok) {
        res.status(200).json(data);
        return;
      }
    }

    for (const rec of localRequestsStore.values()) {
      const q = rec.quotations.find((item) => item.id === quotationId);
      if (q) {
        q.is_published = false;
        q.is_withdrawn = true;
        q.withdrawn_at = new Date().toISOString();
        res.status(200).json({ ok: true, quotation_id: quotationId });
        return;
      }
    }

    res.status(404).json({ ok: false, error: 'Quotation not found.' });
  });

  app.post('/api/admin/requests/payment', requireAdminMiddleware, async (req: Request, res: Response) => {
    const {
      requestId,
      agreedPrice = 0,
      amount,
      currency = 'USD',
      paymentKind = 'advance',
      paymentMethod = 'Bank Transfer',
      paymentDate,
      transactionReference = '',
      evidenceUrl = '',
      verificationStatus = 'Advance Paid',
      notes = '',
    } = req.body || {};

    const check = validatePaymentEntryInput({
      amount: Number(amount),
      kind: paymentKind,
      verificationStatus: verificationStatus as PaymentVerificationStatus,
      transactionReference,
      evidenceUrl,
    });
    if (!check.valid) {
      res.status(400).json({ ok: false, error: check.error });
      return;
    }

    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    const adminUser = (req as Request & { adminUser?: { id: string; email?: string } }).adminUser;
    const db = getServiceSupabase() || getAnonOrUserSupabase(token);
    if (db) {
      const { error } = await db.from('request_payments').insert({
        request_id: requestId,
        agreed_price: Number(agreedPrice) || 0,
        amount: Number(amount),
        currency,
        payment_kind: paymentKind,
        payment_method: cleanPlainText(paymentMethod, 80) || 'Bank Transfer',
        payment_date: paymentDate || new Date().toISOString().slice(0, 10),
        transaction_reference: cleanPlainText(transactionReference, 160) || null,
        evidence_url: cleanPlainText(evidenceUrl, 500) || null,
        verification_status: verificationStatus,
        notes: cleanPlainText(notes, 500) || null,
        recorded_by_admin_id: adminUser?.id || null,
      });
      if (!error) {
        res.status(200).json({ ok: true });
        return;
      }
      if (!error.message?.includes('Could not find')) {
        res.status(400).json({ ok: false, error: error.message });
        return;
      }
    }

    const localRec = findLocalRequestById(String(requestId));
    if (localRec) {
      localRec.payments.unshift({
        id: crypto.randomUUID(),
        agreed_price: Number(agreedPrice) || 0,
        amount: Number(amount),
        currency,
        payment_kind: paymentKind,
        payment_method: cleanPlainText(paymentMethod, 80) || 'Bank Transfer',
        payment_date: paymentDate || new Date().toISOString().slice(0, 10),
        transaction_reference: cleanPlainText(transactionReference, 160) || null,
        evidence_url: cleanPlainText(evidenceUrl, 500) || null,
        verification_status: verificationStatus,
        notes: cleanPlainText(notes, 500) || null,
        created_at: new Date().toISOString(),
      });
      res.status(200).json({ ok: true });
      return;
    }

    res.status(400).json({ ok: false, error: 'Unable to record payment entry.' });
  });

  app.post('/api/admin/requests/reissue-secret', requireAdminMiddleware, async (req: Request, res: Response) => {
    const requestId = String(req.body?.requestId || '').trim();
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    const userDb = getServiceSupabase() || getAnonOrUserSupabase(token);
    if (userDb && requestId) {
      const { data, error } = await userDb.rpc('admin_regenerate_tracking_secret', {
        p_request_id: requestId,
      });
      if (!error && data?.ok) {
        res.status(200).json(data);
        return;
      }
    }

    const localRec = findLocalRequestById(requestId);
    if (localRec) {
      const secret = generateTrackingSecret();
      const salt = generateSaltHex();
      const hash = await hashTrackingSecret(secret, salt);
      localRec.secret_salt = salt;
      localRec.secret_hash = hash;
      res.status(200).json({
        ok: true,
        reference_code: localRec.reference_code,
        tracking_secret: secret,
      });
      return;
    }

    res.status(400).json({ ok: false, error: 'Missing request ID or database connection.' });
  });

  app.post('/api/admin/requests/signed-file-url', requireAdminMiddleware, async (req: Request, res: Response) => {
    const storagePath = String(req.body?.storagePath || '').trim();
    const serviceDb = getServiceSupabase();
    const isValidPrefix =
      storagePath.startsWith('guest-requests/') ||
      storagePath.startsWith('request-deliverables/') ||
      storagePath.startsWith('deliverables/') ||
      storagePath.startsWith('enquiries/') ||
      storagePath.startsWith('orders/') ||
      storagePath.startsWith('customizations/') ||
      storagePath.startsWith('payment-evidence/');
    if (
      !serviceDb ||
      !storagePath ||
      storagePath.startsWith('/') ||
      storagePath.includes('..') ||
      storagePath.includes('\\') ||
      storagePath.includes('\0') ||
      !isValidPrefix
    ) {
      res.status(400).json({ ok: false, error: 'Invalid storage path or server configuration.' });
      return;
    }
    const { data, error } = await serviceDb.storage
      .from('private-attachments')
      .createSignedUrl(storagePath, 900);
    if (error || !data?.signedUrl) {
      res.status(400).json({ ok: false, error: 'Unable to generate signed URL.' });
      return;
    }
    res.status(200).json({ ok: true, signedUrl: data.signedUrl });
  });

  app.post('/api/admin/requests/delete-file', requireAdminMiddleware, async (req: Request, res: Response) => {
    const adminUser = (req as Request & { adminUser?: { id: string; email?: string } }).adminUser;
    const fileId = String(req.body?.fileId || '').trim();
    const storagePath = String(req.body?.storagePath || '').trim();
    const isValidPrefix =
      !storagePath ||
      storagePath.startsWith('guest-requests/') ||
      storagePath.startsWith('request-deliverables/') ||
      storagePath.startsWith('deliverables/') ||
      storagePath.startsWith('enquiries/') ||
      storagePath.startsWith('orders/') ||
      storagePath.startsWith('customizations/') ||
      storagePath.startsWith('payment-evidence/');
    if (
      (storagePath &&
        (storagePath.startsWith('/') ||
          storagePath.includes('..') ||
          storagePath.includes('\\') ||
          storagePath.includes('\0'))) ||
      !isValidPrefix
    ) {
      res.status(400).json({ ok: false, error: 'Invalid storage path.' });
      return;
    }

    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    const serviceDb = getServiceSupabase();
    const db = serviceDb || getAnonOrUserSupabase(token);

    if (db) {
      if (storagePath) {
        const { error: rmErr } = await db.storage.from('private-attachments').remove([storagePath]);
        if (rmErr && !rmErr.message?.toLowerCase().includes('not found')) {
          res.status(400).json({ ok: false, error: rmErr.message });
          return;
        }
      }
      if (fileId && /^[0-9a-f-]{36}$/i.test(fileId)) {
        const { data: deletedRow, error: delErr } = await db
          .from('request_files')
          .delete()
          .eq('id', fileId)
          .select('request_id, file_name')
          .maybeSingle();
        if (!delErr) {
          if (deletedRow?.request_id && serviceDb) {
            await serviceDb.from('request_audit_logs').insert({
              request_id: deletedRow.request_id,
              actor_type: 'admin',
              actor_id: adminUser?.id || null,
              actor_label: adminUser?.email || 'Admin',
              action: 'file_deleted',
              details: { file_id: fileId, file_name: deletedRow.file_name, storage_path: storagePath || null },
            });
          }
          res.status(200).json({ ok: true });
          return;
        }
      }
    }

    for (const rec of localRequestsStore.values()) {
      const prevLen = rec.files.length;
      rec.files = rec.files.filter((f) => f.id !== fileId && (!storagePath || f.storage_path !== storagePath));
      if (rec.files.length !== prevLen) {
        rec.audit_logs.unshift({
          id: crypto.randomUUID(),
          request_id: rec.id,
          reference_code: rec.reference_code,
          actor_type: 'admin',
          actor_label: adminUser?.email || 'Admin',
          action: 'file_deleted',
          details: { file_id: fileId, storage_path: storagePath || null },
          created_at: new Date().toISOString(),
        });
        res.status(200).json({ ok: true });
        return;
      }
    }

    res.status(200).json({ ok: true });
  });

  app.get('/api/admin/notifications', requireAdminMiddleware, async (req: Request, res: Response) => {
    const requestId = String(req.query?.requestId || '').trim();
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    const db = getServiceSupabase() || getAnonOrUserSupabase(token);
    const merged = new Map<string, LocalNotificationLogRecord>();

    if (db) {
      let q = db
        .from('notification_delivery_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);
      if (requestId) q = q.eq('request_id', requestId);
      const { data, error } = await q;
      if (!error && Array.isArray(data)) {
        for (const row of data as LocalNotificationLogRecord[]) {
          merged.set(row.dedupe_key || row.id, row);
        }
      }
    }

    for (const item of localNotificationLogsStore.values()) {
      if (requestId && item.request_id !== requestId) continue;
      if (!merged.has(item.dedupe_key)) {
        merged.set(item.dedupe_key, item);
      }
    }

    const logs = Array.from(merged.values()).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
    res.status(200).json({ ok: true, logs });
  });

  app.post('/api/admin/notifications/retry', requireAdminMiddleware, async (req: Request, res: Response) => {
    const logId = String(req.body?.logId || '').trim();
    if (!logId) {
      res.status(400).json({ ok: false, error: 'Notification log ID is required.' });
      return;
    }

    const serviceDb = getServiceSupabase();
    let target: LocalNotificationLogRecord | null = null;
    for (const item of localNotificationLogsStore.values()) {
      if (item.id === logId) {
        target = item;
        break;
      }
    }

    if (!target && serviceDb) {
      const { data } = await serviceDb
        .from('notification_delivery_logs')
        .select('*')
        .eq('id', logId)
        .maybeSingle();
      if (data) target = data as LocalNotificationLogRecord;
    }

    if (!target) {
      res.status(404).json({ ok: false, error: 'Notification log record not found.' });
      return;
    }

    if (target.status === 'Sent') {
      res.status(200).json({ ok: true, log: target });
      return;
    }

    const summary = (target.payload_summary || {}) as Record<string, unknown>;
    const html = typeof summary.htmlBody === 'string' ? summary.htmlBody : `<p>${target.subject}</p>`;
    const text = typeof summary.textBody === 'string' ? summary.textBody : target.subject;

    target.status = 'Retrying';
    target.last_attempt_at = new Date().toISOString();
    localNotificationLogsStore.set(target.dedupe_key, target);

    const retryRes = await sendResendMessageWithRetry({
      recipientEmail: target.recipient_email,
      subject: target.subject,
      html,
      text,
      maxAttempts: 1,
    });

    const nowIso = new Date().toISOString();
    target = {
      ...target,
      status: retryRes.status,
      attempt_count: Number(target.attempt_count || 0) + Math.max(retryRes.attempts, 1),
      provider_message_id: retryRes.messageId || null,
      last_error: retryRes.error || null,
      last_attempt_at: nowIso,
      sent_at: retryRes.ok ? nowIso : null,
      updated_at: nowIso,
    };
    localNotificationLogsStore.set(target.dedupe_key, target);

    if (serviceDb) {
      try {
        await serviceDb
          .from('notification_delivery_logs')
          .update({
            status: target.status,
            attempt_count: target.attempt_count,
            provider_message_id: target.provider_message_id,
            last_error: target.last_error,
            last_attempt_at: target.last_attempt_at,
            sent_at: target.sent_at,
          })
          .eq('dedupe_key', target.dedupe_key);
      } catch {
        // Ignore if table not yet deployed remotely
      }
    }

    res.status(retryRes.ok ? 200 : 502).json({
      ok: retryRes.ok,
      log: target,
      error: retryRes.error,
    });
  });

  app.post('/api/admin/requests/calculate-quotation', requireAdminMiddleware, async (req: Request, res: Response) => {
    const { items, discountType, discountValue } = req.body || {};
    const calc = calculateQuotationTotals({
      items: (items || []) as QuotationLineItemInput[],
      discountType: discountType || 'none',
      discountValue: Number(discountValue || 0),
    });
    if (!calc.valid) {
      res.status(400).json({ ok: false, error: calc.error });
      return;
    }
    res.status(200).json({ ok: true, ...calc });
  });

  // =========================================================================
  // SUPER ADMIN AI VISUAL STUDIO ROUTES (SERVER-SIDE ONLY)
  // =========================================================================
  app.get('/api/admin/ai/status', requireSuperAdminMiddleware, (_req: Request, res: Response) => {
    res.status(200).json({
      ok: true,
      configured: IS_GEMINI_VISUAL_CONFIGURED && Boolean(geminiVisualAi),
      models: Array.from(ALLOWED_AI_VISUAL_MODELS),
      aspectRatios: Array.from(ALLOWED_AI_ASPECT_RATIOS),
    });
  });

  app.post('/api/admin/ai/generate-visual', requireSuperAdminMiddleware, async (req: Request, res: Response) => {
    const adminUser = (req as Request & { adminUser?: { id: string; email?: string; role: string } }).adminUser;
    const rateKey = `ai_visual:${adminUser?.id || getClientIp(req)}`;
    if (!checkRateLimit(rateKey, 12, 60_000)) {
      res.status(429).json({
        ok: false,
        errorCode: 'RATE_LIMITED',
        manualUploadRecommended: true,
        error: 'Rate limit reached (12 visuals/minute). Please wait briefly or upload an asset manually.',
      });
      return;
    }

    if (!geminiVisualAi || !IS_GEMINI_VISUAL_CONFIGURED) {
      res.status(503).json({
        ok: false,
        errorCode: 'GEMINI_NOT_CONFIGURED',
        manualUploadRecommended: true,
        error:
          'AI visual generation is inactive because GEMINI_API_KEY is not configured on the server. Use Manual Upload below or configure a paid Gemini key in server environment settings.',
      });
      return;
    }

    const body = (req.body || {}) as {
      model?: unknown;
      prompt?: unknown;
      aspectRatio?: unknown;
      imageSize?: unknown;
      sourceImage?: { mimeType?: unknown; base64Data?: unknown } | null;
    };

    const requestedModel =
      typeof body.model === 'string' && ALLOWED_AI_VISUAL_MODELS.has(body.model.trim())
        ? body.model.trim()
        : 'gemini-nano-banana-3';

    const promptText =
      typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 2000) : '';
    if (promptText.length < 10) {
      res.status(400).json({
        ok: false,
        errorCode: 'INVALID_PROMPT',
        error: 'Please enter a descriptive visual prompt (at least 10 characters).',
      });
      return;
    }

    const aspectRatio =
      typeof body.aspectRatio === 'string' && ALLOWED_AI_ASPECT_RATIOS.has(body.aspectRatio.trim())
        ? body.aspectRatio.trim()
        : '16:9';

    const imageSize =
      (requestedModel === 'gemini-nano-banana-3' || requestedModel === 'gemini-3-pro-image') &&
      typeof body.imageSize === 'string' &&
      (body.imageSize === '1K' || body.imageSize === '2K')
        ? body.imageSize
        : undefined;

    let interactionInput:
      | string
      | Array<
          | { type: 'image'; data: string; mime_type: string }
          | { type: 'text'; text: string }
        > = promptText;

    if (body.sourceImage && typeof body.sourceImage === 'object') {
      const mimeType =
        typeof body.sourceImage.mimeType === 'string' ? body.sourceImage.mimeType.trim().toLowerCase() : '';
      const rawBase64 =
        typeof body.sourceImage.base64Data === 'string'
          ? body.sourceImage.base64Data.replace(/^data:[^;]+;base64,/, '').trim()
          : '';
      const allowedMimes = new Set(['image/png', 'image/jpeg', 'image/webp']);
      if (!allowedMimes.has(mimeType) || !rawBase64 || rawBase64.length > 10_500_000) {
        res.status(400).json({
          ok: false,
          errorCode: 'INVALID_SOURCE_IMAGE',
          error: 'Source image for editing must be PNG, JPEG, or WebP under 8 MB.',
        });
        return;
      }
      interactionInput = [
        { type: 'image', data: rawBase64, mime_type: mimeType },
        { type: 'text', text: promptText },
      ];
    }

    try {
      const responseFormat: {
        type: 'image';
        aspect_ratio: string;
        image_size?: string;
      } = {
        type: 'image',
        aspect_ratio: aspectRatio,
      };
      if (imageSize) {
        responseFormat.image_size = imageSize;
      }

      const interaction = await geminiVisualAi.interactions.create({
        model: requestedModel,
        input: interactionInput,
        response_format: responseFormat as unknown as { type: 'image' },
        store: false,
      });

      const directImg = (
        interaction as {
          output_image?: { data?: string; mime_type?: string };
          steps?: Array<{
            type?: string;
            content?: Array<{ type?: string; data?: string; mime_type?: string }>;
          }>;
        }
      ).output_image;

      let generatedData = directImg?.data || '';
      let generatedMime = directImg?.mime_type || 'image/png';

      if (!generatedData && Array.isArray((interaction as { steps?: unknown[] }).steps)) {
        const steps = (
          interaction as {
            steps?: Array<{
              type?: string;
              content?: Array<{ type?: string; data?: string; mime_type?: string }>;
            }>;
          }
        ).steps!;
        for (const step of steps) {
          if (step.type === 'model_output') {
            for (const block of step.content || []) {
              if (block.type === 'image' && block.data) {
                generatedData = block.data;
                generatedMime = block.mime_type || 'image/png';
                break;
              }
            }
          }
          if (generatedData) break;
        }
      }

      if (!generatedData) {
        res.status(502).json({
          ok: false,
          errorCode: 'EMPTY_GENERATION_OUTPUT',
          manualUploadRecommended: true,
          error:
            'The AI model completed without returning image bytes. Try adjusting the prompt or upload a visual manually.',
        });
        return;
      }

      res.status(200).json({
        ok: true,
        modelUsed: requestedModel,
        aspectRatio,
        mimeType: generatedMime,
        base64Data: generatedData,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI visual generation failed.';
      const lower = msg.toLowerCase();
      const isQuota =
        lower.includes('429') || lower.includes('quota') || lower.includes('resource_exhausted');
      const isPermission =
        lower.includes('401') ||
        lower.includes('403') ||
        lower.includes('permission') ||
        lower.includes('api key') ||
        lower.includes('billing');

      res.status(isQuota ? 429 : isPermission ? 402 : 502).json({
        ok: false,
        errorCode: isQuota
          ? 'QUOTA_EXCEEDED'
          : isPermission
          ? 'PAID_KEY_OR_PERMISSION_REQUIRED'
          : 'AI_GENERATION_FAILED',
        manualUploadRecommended: true,
        error: isQuota
          ? 'AI image generation quota reached. Use Manual Upload or retry later.'
          : isPermission
          ? 'Paid Gemini API access is required for this model on your key. You can upload an image manually or configure a paid key.'
          : 'AI visual generation could not complete right now. Use Manual Upload below.',
      });
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ ok: false, error: 'API endpoint not found.' });
  });

  // =========================================================================
  // VITE MIDDLEWARE (DEV) OR STATIC DIST SERVING (PROD)
  // =========================================================================
  const httpServer = http.createServer(app);
  httpServer.on('clientError', (err: NodeJS.ErrnoException, socket) => {
    if (err?.code === 'ECONNRESET' || !socket.writable) {
      return;
    }
    socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
  });

  let viteDevServer: { close: () => Promise<void> } | null = null;

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: {
          server: httpServer,
          path: '/__vite_hmr',
        },
      },
      appType: 'spa',
    });
    viteDevServer = vite;
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.get('/sw.js', (_req, res, next) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Service-Worker-Allowed', '/');
      next();
    });
    app.get('/manifest.webmanifest', (_req, res, next) => {
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
      next();
    });
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  let isShuttingDown = false;
  const shutdownGracefully = async (signal: string) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    console.log(`Received ${signal}; closing NITROX server...`);
    const forceExitTimer = setTimeout(() => {
      process.exit(0);
    }, 4000);
    forceExitTimer.unref();
    try {
      if (viteDevServer) {
        await viteDevServer.close();
      }
      await new Promise<void>((resolve) => {
        httpServer.close(() => resolve());
      });
    } catch (err) {
      console.error('Error during server shutdown:', err);
    } finally {
      clearTimeout(forceExitTimer);
      process.exit(0);
    }
  };

  process.once('SIGINT', () => void shutdownGracefully('SIGINT'));
  process.once('SIGTERM', () => void shutdownGracefully('SIGTERM'));

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`NITROX server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal NITROX server startup error:', err);
  process.exit(1);
});
