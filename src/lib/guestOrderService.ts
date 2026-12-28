import {
  supabase,
  supabaseConfig,
  supabaseAnonKey,
  isSupabaseConfigured,
} from './supabase';
import { verifyFileMagicBytes } from '../utils/securityHardening';
import {
  type GuestRequestInput,
  type GuestRequestType,
  type PublicTrackedRequestView,
  type QuotationLineItemInput,
  type RequestWorkflowStatus,
  type RequestPriorityLevel,
  type PaymentVerificationStatus,
  validateGuestSubmission,
  validateAttachmentMetadata,
  validateRequestStatusTransition,
  validatePaymentEntryInput,
  computeSubmissionFingerprint,
  sanitizePublicTrackingResponse,
  isGuestRequestEligibleForReview,
} from '../utils/guestOrderSystem';
import type {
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

export interface UploadedGuestAttachment {
  bucket: string;
  storagePath: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
}

export interface GuestSubmitSuccessResponse {
  ok: true;
  id: string;
  referenceCode: string;
  trackingSecret: string;
  requestType: GuestRequestType;
  currentStatus: RequestWorkflowStatus;
  emailNotificationStatus: 'sent' | 'not_configured' | 'failed';
  createdAt: string;
}

export interface GuestSubmitErrorResponse {
  ok: false;
  error: string;
  errors?: Record<string, string>;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Unable to read selected file.'));
    reader.readAsDataURL(file);
  });
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

async function readFileHeaderBytes(file: File, maxBytes = 512): Promise<Uint8Array> {
  const slice = typeof file.slice === 'function' ? file.slice(0, maxBytes) : file;
  const buf = await slice.arrayBuffer();
  return new Uint8Array(buf);
}

async function getAdminAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function getEdgeFunctionUrl(fnName: string): string | null {
  if (!isSupabaseConfigured || !supabaseConfig.urlValue || !supabaseAnonKey) return null;
  return `${supabaseConfig.urlValue.replace(/\/+$/, '')}/functions/v1/${fnName}`;
}

function getEdgeFunctionHeaders(): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    apikey: supabaseAnonKey,
    Authorization: `Bearer ${supabaseAnonKey}`,
  };
}

function isJsonResponse(res: Response): boolean {
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  return ct.includes('application/json') || ct.includes('+json');
}

async function uploadBinaryViaSignedToken(params: {
  storagePath: string;
  token: string;
  signedUrl?: string;
  file: File;
}): Promise<{ ok: boolean; error?: string }> {
  if (supabase && params.token) {
    const { error } = await supabase.storage
      .from('private-attachments')
      .uploadToSignedUrl(params.storagePath, params.token, params.file, {
        contentType: params.file.type || 'application/octet-stream',
        upsert: false,
      });
    if (!error) return { ok: true };
    return { ok: false, error: error.message || 'Signed storage upload failed.' };
  }

  if (params.signedUrl) {
    const putRes = await fetch(params.signedUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': params.file.type || 'application/octet-stream',
      },
      body: params.file,
    });
    if (putRes.ok) return { ok: true };
    return { ok: false, error: `Signed storage upload failed (${putRes.status}).` };
  }

  return { ok: false, error: 'Missing signed upload authorization token.' };
}

export async function inspectAttachmentFileClient(
  file: File
): Promise<
  | { ok: true; headerBytesBase64: string; mimeType: string }
  | { ok: false; error: string }
> {
  const metaCheck = validateAttachmentMetadata({
    fileName: file.name,
    mimeType: file.type,
    sizeBytes: file.size,
  });
  if (!metaCheck.valid) {
    return { ok: false, error: metaCheck.error || 'Invalid attachment file.' };
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const headerBytes = await readFileHeaderBytes(file, 512);
  const magic = verifyFileMagicBytes(headerBytes, ext);
  if (!magic.valid) {
    return {
      ok: false,
      error: magic.error || 'File contents do not match the declared file type.',
    };
  }
  if (ext === 'txt') {
    const headLower = new TextDecoder('utf-8', { fatal: false })
      .decode(headerBytes)
      .trimStart()
      .toLowerCase();
    if (
      headLower.startsWith('<!doctype html') ||
      headLower.startsWith('<html') ||
      headLower.startsWith('<script') ||
      headLower.startsWith('<svg')
    ) {
      return {
        ok: false,
        error: 'HTML/SVG scripts cannot be uploaded as text attachments.',
      };
    }
  }

  return {
    ok: true,
    headerBytesBase64: uint8ToBase64(headerBytes),
    mimeType: file.type || 'application/octet-stream',
  };
}

export async function uploadGuestReferenceAttachment(
  file: File
): Promise<
  | { ok: true; attachment: UploadedGuestAttachment }
  | { ok: false; error: string; code?: 'validation' | 'rate_limit' | 'unavailable' | 'upload_failed' }
> {
  const inspection = await inspectAttachmentFileClient(file);
  if (!inspection.ok) {
    return { ok: false, error: inspection.error, code: 'validation' };
  }

  const { headerBytesBase64, mimeType } = inspection;

  // 1) Preferred Architecture: Supabase Edge Function (`guest-upload-url`) -> Signed Upload URL -> Verify
  const edgeUrl = getEdgeFunctionUrl('guest-upload-url');
  if (edgeUrl) {
    try {
      const signRes = await fetch(edgeUrl, {
        method: 'POST',
        headers: getEdgeFunctionHeaders(),
        body: JSON.stringify({
          action: 'sign',
          fileName: file.name,
          mimeType,
          sizeBytes: file.size,
          headerBytesBase64,
        }),
      });

      if (signRes.status !== 404) {
        const signJson = await signRes.json().catch(() => null);
        if (signRes.status === 429) {
          return {
            ok: false,
            error: signJson?.error || 'Too many upload requests. Please wait a few minutes.',
            code: 'rate_limit',
          };
        }
        if (signRes.status === 400) {
          return {
            ok: false,
            error: signJson?.error || 'Attachment rejected by security validation.',
            code: 'validation',
          };
        }
        if (signRes.ok && signJson?.ok && signJson.storagePath && (signJson.token || signJson.signedUrl)) {
          const binaryRes = await uploadBinaryViaSignedToken({
            storagePath: signJson.storagePath,
            token: signJson.token,
            signedUrl: signJson.signedUrl,
            file,
          });
          if (!binaryRes.ok) {
            return {
              ok: false,
              error: binaryRes.error || 'Failed to upload file to private storage.',
              code: 'upload_failed',
            };
          }

          const verifyRes = await fetch(edgeUrl, {
            method: 'POST',
            headers: getEdgeFunctionHeaders(),
            body: JSON.stringify({
              action: 'verify',
              storagePath: signJson.storagePath,
              fileName: signJson.fileName || file.name,
              mimeType: signJson.mimeType || mimeType,
            }),
          });
          const verifyJson = await verifyRes.json().catch(() => null);
          if (!verifyRes.ok || !verifyJson?.ok) {
            return {
              ok: false,
              error: verifyJson?.error || 'Uploaded attachment could not be verified.',
              code: 'upload_failed',
            };
          }

          return {
            ok: true,
            attachment: {
              bucket: verifyJson.bucket || 'private-attachments',
              storagePath: verifyJson.storagePath,
              fileName: verifyJson.fileName || file.name,
              mimeType: verifyJson.mimeType || mimeType,
              fileSizeBytes: Number(verifyJson.fileSizeBytes || file.size),
            },
          };
        }
      }
    } catch {
      // Fall through to Express signed-upload route when Edge Function is unreachable
    }
  }

  // 2) Server-side Signed Upload URL via Express (`/api/guest/upload-url` -> `/api/guest/upload-verify`)
  try {
    const signRes = await fetch('/api/guest/upload-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: file.name,
        mimeType,
        sizeBytes: file.size,
        headerBytesBase64,
      }),
    });
    const signJson = isJsonResponse(signRes) ? await signRes.json().catch(() => null) : null;

    if (!isJsonResponse(signRes)) {
      return {
        ok: false,
        error:
          'Private attachment storage authorization is currently unavailable. Please retry or submit without the attachment.',
        code: 'unavailable',
      };
    }

    if (signRes.status === 429) {
      return {
        ok: false,
        error: signJson?.error || 'Too many upload requests. Please wait a few minutes.',
        code: 'rate_limit',
      };
    }
    if (signRes.status === 400) {
      return {
        ok: false,
        error: signJson?.error || 'Attachment rejected by security validation.',
        code: 'validation',
      };
    }

    if (signRes.ok && signJson?.ok && signJson.storagePath && (signJson.token || signJson.signedUrl)) {
      const binaryRes = await uploadBinaryViaSignedToken({
        storagePath: signJson.storagePath,
        token: signJson.token,
        signedUrl: signJson.signedUrl,
        file,
      });
      if (!binaryRes.ok) {
        return {
          ok: false,
          error: binaryRes.error || 'Failed to upload file via temporary signed URL.',
          code: 'upload_failed',
        };
      }

      const verifyRes = await fetch('/api/guest/upload-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storagePath: signJson.storagePath,
          fileName: signJson.fileName || file.name,
          mimeType: signJson.mimeType || mimeType,
        }),
      });
      const verifyJson = isJsonResponse(verifyRes) ? await verifyRes.json().catch(() => null) : null;
      if (!verifyRes.ok || !verifyJson?.ok) {
        return {
          ok: false,
          error: verifyJson?.error || 'Uploaded attachment verification failed.',
          code: 'upload_failed',
        };
      }

      return {
        ok: true,
        attachment: {
          bucket: verifyJson.bucket || 'private-attachments',
          storagePath: verifyJson.storagePath,
          fileName: verifyJson.fileName || file.name,
          mimeType: verifyJson.mimeType || mimeType,
          fileSizeBytes: Number(verifyJson.fileSizeBytes || file.size),
        },
      };
    }

    if (signRes.status === 404) {
      // Legacy Express endpoint fallback when server supports only /api/guest/upload
      const base64Data = await readFileAsBase64(file);
      const res = await fetch('/api/guest/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          mimeType,
          sizeBytes: file.size,
          base64Data,
        }),
      });
      const json = isJsonResponse(res) ? await res.json().catch(() => null) : null;
      if (res.ok && json?.ok) {
        return {
          ok: true,
          attachment: {
            bucket: json.bucket || 'private-attachments',
            storagePath: json.storagePath,
            fileName: json.fileName,
            mimeType: json.mimeType,
            fileSizeBytes: json.fileSizeBytes,
          },
        };
      }
      return {
        ok: false,
        error: json?.error || 'Private attachment upload failed.',
        code: res.status === 503 ? 'unavailable' : 'upload_failed',
      };
    }

    return {
      ok: false,
      error:
        signJson?.error ||
        'Private attachment storage authorization is currently unavailable. Please retry or submit without the attachment.',
      code: signRes.status === 503 ? 'unavailable' : 'upload_failed',
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Unable to reach attachment upload authorization service.',
      code: 'unavailable',
    };
  }
}

export async function submitGuestClientRequest(
  input: GuestRequestInput,
  attachments: UploadedGuestAttachment[] = []
): Promise<GuestSubmitSuccessResponse | GuestSubmitErrorResponse> {
  const check = validateGuestSubmission(input);
  if (!check.valid) {
    return {
      ok: false,
      error: Object.values(check.errors)[0] || 'Please check the required form fields.',
      errors: check.errors,
    };
  }

  const s = check.sanitized;
  const fingerprint = computeSubmissionFingerprint({
    email: s.email,
    requestType: s.requestType,
    projectTitle: s.projectTitle,
    projectDescription: s.projectDescription,
  });

  // 1) Try Express /api/guest/submit
  try {
    const res = await fetch('/api/guest/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...s,
        attachments,
      }),
    });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.ok) {
      return json as GuestSubmitSuccessResponse;
    }
    if (res.status >= 400 && res.status < 500 && res.status !== 404 && json?.error) {
      return { ok: false, error: json.error, errors: json.errors };
    }
  } catch {
    // Fall through to Supabase Edge Function / RPC if Express /api is unavailable
  }

  // 2) Try Supabase Edge Function `guest-submit-request` (supports attachments & email confirmations)
  const submitEdgeUrl = getEdgeFunctionUrl('guest-submit-request');
  if (submitEdgeUrl) {
    try {
      const edgeRes = await fetch(submitEdgeUrl, {
        method: 'POST',
        headers: getEdgeFunctionHeaders(),
        body: JSON.stringify({
          request_type: s.requestType,
          client_name: s.fullName,
          client_email: s.email,
          client_phone: s.phone,
          client_whatsapp: s.whatsappNumber || s.phone,
          client_country: s.country || null,
          company_name: s.companyName || null,
          contact_preference: s.contactPreference,
          service_id: s.serviceId || null,
          service_category: s.serviceCategory || null,
          specialist_id: s.specialistId || null,
          specialist_name: s.specialistName || null,
          project_id: s.projectId || null,
          project_title: s.projectTitle || s.serviceCategory || null,
          project_description: s.projectDescription,
          budget_range: s.budgetRange || null,
          preferred_deadline: s.preferredDeadline || null,
          preferred_time_slot: s.preferredTimeSlot || null,
          consultation_type: s.consultationType || null,
          required_features: s.requiredFeatures || [],
          reference_links: s.referenceLinks || [],
          additional_instructions: [
            s.country ? `Country: ${s.country}` : '',
            s.additionalInstructions || '',
          ]
            .filter(Boolean)
            .join(' | ') || null,
          submission_fingerprint: fingerprint,
          source_page: s.sourcePage || '/order',
          attachments,
        }),
      });
      const edgeJson = await edgeRes.json().catch(() => null);
      if (edgeRes.ok && edgeJson?.ok && (edgeJson.referenceCode || edgeJson.reference_code)) {
        return {
          ok: true,
          id: edgeJson.id,
          referenceCode: edgeJson.referenceCode || edgeJson.reference_code,
          trackingSecret: edgeJson.trackingSecret || edgeJson.tracking_secret,
          requestType: s.requestType,
          currentStatus: 'New Request',
          emailNotificationStatus:
            edgeJson.emailNotificationStatus || edgeJson.email_notification_status || 'not_configured',
          createdAt: edgeJson.createdAt || edgeJson.created_at || new Date().toISOString(),
        };
      }
      if (edgeRes.status !== 404 && edgeRes.status >= 400 && edgeRes.status < 500 && edgeJson?.error) {
        return { ok: false, error: edgeJson.error };
      }
    } catch {
      // Fall through to direct Supabase RPC
    }
  }

  // 3) Direct Supabase RPC (Migration 032 links attachments atomically inside guest_submit_client_request)
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('guest_submit_client_request', {
      p_payload: {
        request_type: s.requestType,
        client_name: s.fullName,
        client_email: s.email,
        client_phone: s.phone,
        client_whatsapp: s.whatsappNumber || s.phone,
        client_country: s.country || null,
        company_name: s.companyName || null,
        contact_preference: s.contactPreference,
        service_id: s.serviceId || null,
        service_category: s.serviceCategory || null,
        specialist_id: s.specialistId || null,
        specialist_name: s.specialistName || null,
        project_id: s.projectId || null,
        project_title: s.projectTitle || s.serviceCategory || null,
        project_description: s.projectDescription,
        budget_range: s.budgetRange || null,
        preferred_deadline: s.preferredDeadline || null,
        preferred_time_slot: s.preferredTimeSlot || null,
        consultation_type: s.consultationType || null,
        required_features: s.requiredFeatures || [],
        reference_links: s.referenceLinks || [],
        additional_instructions: [
          s.country ? `Country: ${s.country}` : '',
          s.additionalInstructions || '',
        ]
          .filter(Boolean)
          .join(' | ') || null,
        submission_fingerprint: fingerprint,
        source_page: s.sourcePage || '/order',
        attachments: attachments.map((att) => ({
          storage_path: att.storagePath,
          file_name: att.fileName,
          mime_type: att.mimeType,
          file_size_bytes: att.fileSizeBytes,
        })),
      },
    });
    if (error || !data?.reference_code) {
      return {
        ok: false,
        error: error?.message || 'Unable to submit request right now. Please try again.',
      };
    }
    if (attachments.length > 0 && typeof data.attachments_linked !== 'number') {
      return {
        ok: false,
        error:
          'Your database schema requires Migration 032 to link attachments with orders. Please retry without attachment or deploy Migration 032.',
      };
    }
    return {
      ok: true,
      id: data.id,
      referenceCode: data.reference_code,
      trackingSecret: data.tracking_secret,
      requestType: s.requestType,
      currentStatus: 'New Request',
      emailNotificationStatus: 'not_configured',
      createdAt: data.created_at || new Date().toISOString(),
    };
  }

  return { ok: false, error: 'Submission service is currently unavailable. Please try again.' };
}

export async function trackGuestRequest(
  referenceCode: string,
  trackingSecret: string
): Promise<{ ok: true; request: PublicTrackedRequestView } | { ok: false; error: string }> {
  const cleanCode = referenceCode.trim().toUpperCase();
  const cleanSecret = trackingSecret.trim();

  if (!cleanCode || !cleanSecret) {
    return {
      ok: false,
      error: 'Please enter both your Reference Code and private Tracking Secret.',
    };
  }

  // 1) Try Express /api/guest/track (only trust JSON responses; static SPA hosts return 200 HTML)
  try {
    const res = await fetch('/api/guest/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ referenceCode: cleanCode, trackingSecret: cleanSecret }),
    });
    if (isJsonResponse(res)) {
      const json = await res.json().catch(() => null);
      if (res.ok && json?.matched && json.request) {
        return { ok: true, request: json.request as PublicTrackedRequestView };
      }
      if (res.status === 404 && json?.matched === false) {
        return {
          ok: false,
          error:
            json?.error ||
            'No matching request found for those credentials. Verify both Reference Code and Tracking Secret.',
        };
      }
      if (res.status === 429 && json?.error) {
        return { ok: false, error: json.error };
      }
    }
  } catch {
    // Fall through to Supabase Edge Function when Express /api is unavailable
  }

  // 2) Try Supabase Edge Function `guest-track-request` (mints signed deliverable URLs & strips storage_path)
  const trackEdgeUrl = getEdgeFunctionUrl('guest-track-request');
  if (trackEdgeUrl) {
    try {
      const edgeRes = await fetch(trackEdgeUrl, {
        method: 'POST',
        headers: getEdgeFunctionHeaders(),
        body: JSON.stringify({
          reference_code: cleanCode,
          tracking_secret: cleanSecret,
          action: 'lookup',
        }),
      });
      if (isJsonResponse(edgeRes)) {
        const edgeJson = await edgeRes.json().catch(() => null);
        if (edgeRes.ok && edgeJson?.matched && edgeJson.request) {
          return { ok: true, request: sanitizePublicTrackingResponse(edgeJson.request) };
        }
        if (edgeRes.status === 429) {
          return {
            ok: false,
            error: edgeJson?.error || 'Too many tracking requests. Please wait a few minutes.',
          };
        }
        if (edgeRes.status === 404 && edgeJson?.matched === false) {
          return {
            ok: false,
            error:
              edgeJson?.error ||
              'No matching request found for those credentials. Verify both Reference Code and Tracking Secret.',
          };
        }
      }
    } catch {
      // Fall through to direct Supabase RPC
    }
  }

  // 3) Fallback to direct Supabase RPC `guest_lookup_request_status`
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('guest_lookup_request_status', {
      p_reference_code: cleanCode,
      p_tracking_secret: cleanSecret,
    });
    if (!error && data?.matched && data.request) {
      return { ok: true, request: sanitizePublicTrackingResponse(data.request) };
    }
  }

  return {
    ok: false,
    error: 'No matching request found for those credentials. Verify both Reference Code and Tracking Secret.',
  };
}

export async function respondToGuestQuotation(params: {
  referenceCode: string;
  trackingSecret: string;
  decision: 'Accepted' | 'Revision Requested';
  notes?: string;
}): Promise<{ ok: boolean; error?: string; new_status?: RequestWorkflowStatus }> {
  const cleanCode = params.referenceCode.trim().toUpperCase();
  const cleanSecret = params.trackingSecret.trim();

  // 1) Try Express /api/guest/quotation-decision
  try {
    const res = await fetch('/api/guest/quotation-decision', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (isJsonResponse(res)) {
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok) {
        return { ok: true, new_status: json.new_status };
      }
      if (res.status >= 400 && res.status < 500 && res.status !== 404 && json?.error) {
        return { ok: false, error: json.error };
      }
    }
  } catch {
    // Fall through to Supabase Edge Function
  }

  // 2) Try Supabase Edge Function `guest-track-request` (`quotation_decision`)
  const trackEdgeUrl = getEdgeFunctionUrl('guest-track-request');
  if (trackEdgeUrl) {
    try {
      const edgeRes = await fetch(trackEdgeUrl, {
        method: 'POST',
        headers: getEdgeFunctionHeaders(),
        body: JSON.stringify({
          reference_code: cleanCode,
          tracking_secret: cleanSecret,
          action: 'quotation_decision',
          decision: params.decision,
          notes: params.notes || null,
        }),
      });
      if (isJsonResponse(edgeRes)) {
        const edgeJson = await edgeRes.json().catch(() => null);
        if (edgeRes.ok && edgeJson?.ok) {
          return { ok: true, new_status: edgeJson.new_status };
        }
        if (edgeRes.status !== 404 && edgeJson?.error) {
          return { ok: false, error: edgeJson.error };
        }
      }
    } catch {
      // Fall through to direct Supabase RPC
    }
  }

  // 3) Fallback to direct Supabase RPC `guest_respond_to_quotation`
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('guest_respond_to_quotation', {
      p_reference_code: cleanCode,
      p_tracking_secret: cleanSecret,
      p_decision: params.decision,
      p_notes: params.notes || null,
    });
    if (!error && data?.ok) return { ok: true, new_status: data.new_status };
    return { ok: false, error: data?.error || error?.message || 'Unable to verify request.' };
  }

  return { ok: false, error: 'Could not update your quotation decision right now.' };
}

export async function verifyGuestReviewEligibility(
  referenceCode: string,
  trackingSecret: string
): Promise<{ eligible: boolean; reference_code?: string; reason?: string }> {
  const cleanCode = referenceCode.trim().toUpperCase();
  const cleanSecret = trackingSecret.trim();

  // 1) Try Express /api/guest/verify-review
  try {
    const res = await fetch('/api/guest/verify-review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        referenceCode: cleanCode,
        trackingSecret: cleanSecret,
      }),
    });
    if (isJsonResponse(res)) {
      const json = await res.json().catch(() => null);
      if (res.status !== 404 && res.status !== 503 && json) {
        return {
          eligible: Boolean(json?.eligible),
          reference_code: json?.reference_code,
          reason: json?.reason,
        };
      }
    }
  } catch {
    // Fall through to direct Supabase RPC & Edge Function
  }

  // 2) Fallback to direct Supabase RPC `guest_verify_review_eligibility`
  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase.rpc('guest_verify_review_eligibility', {
        p_reference_code: cleanCode,
        p_tracking_secret: cleanSecret,
      });
      if (!error && data) {
        return {
          eligible: Boolean(data.eligible),
          reference_code: data.reference_code || cleanCode,
          reason: data.reason,
        };
      }
    } catch {
      // Fall through to Edge Function status lookup
    }
  }

  // 3) Fallback to `guest-track-request` Edge Function lookup
  const trackEdgeUrl = getEdgeFunctionUrl('guest-track-request');
  if (trackEdgeUrl) {
    try {
      const edgeRes = await fetch(trackEdgeUrl, {
        method: 'POST',
        headers: getEdgeFunctionHeaders(),
        body: JSON.stringify({
          reference_code: cleanCode,
          tracking_secret: cleanSecret,
          action: 'lookup',
        }),
      });
      if (isJsonResponse(edgeRes)) {
        const edgeJson = await edgeRes.json().catch(() => null);
        if (edgeRes.ok && edgeJson?.matched && edgeJson.request) {
          const eligible = isGuestRequestEligibleForReview(
            edgeJson.request.current_status,
            edgeJson.request.reference_code || cleanCode
          );
          return {
            eligible,
            reference_code: edgeJson.request.reference_code || cleanCode,
            reason: eligible
              ? undefined
              : 'Verified client reviews are unlocked once your project status reaches Completed.',
          };
        }
        if (edgeRes.status === 404 && edgeJson?.matched === false) {
          return {
            eligible: false,
            reason: 'Reference Code and Tracking Secret did not match any NITROX request.',
          };
        }
      }
    } catch {
      // Fall through to unavailability error
    }
  }

  return {
    eligible: false,
    reason: 'Could not verify request completion status right now.',
  };
}

// ============================================================================
// ADMIN MANAGEMENT APIs (Authenticated NITROX Admins Only)
// ============================================================================

export async function fetchAdminClientRequests(): Promise<ClientRequestRecord[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('client_requests')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(500);

    if (!error && Array.isArray(data) && data.length > 0) {
      return data as ClientRequestRecord[];
    }
  }

  try {
    const headers = await getAdminAuthHeaders();
    if (!headers.Authorization) return [];
    const res = await fetch('/api/admin/requests', { headers });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.ok && Array.isArray(json.requests)) {
      return json.requests as ClientRequestRecord[];
    }
  } catch {
    // Ignore fallback errors
  }

  return [];
}

export async function fetchAdminRequestDetails(requestId: string): Promise<{
  history: RequestStatusHistoryEntry[];
  publicUpdates: RequestPublicUpdateEntry[];
  internalNotes: RequestInternalNoteEntry[];
  communications: RequestCommunicationEntry[];
  quotations: RequestQuotationEntry[];
  payments: RequestPaymentEntry[];
  assignments: RequestAssignmentEntry[];
  files: RequestFileEntry[];
  auditLogs: RequestAuditLogEntry[];
}> {
  const emptyResult = {
    history: [] as RequestStatusHistoryEntry[],
    publicUpdates: [] as RequestPublicUpdateEntry[],
    internalNotes: [] as RequestInternalNoteEntry[],
    communications: [] as RequestCommunicationEntry[],
    quotations: [] as RequestQuotationEntry[],
    payments: [] as RequestPaymentEntry[],
    assignments: [] as RequestAssignmentEntry[],
    files: [] as RequestFileEntry[],
    auditLogs: [] as RequestAuditLogEntry[],
  };

  if (!requestId) return emptyResult;

  if (isSupabaseConfigured && supabase) {
    const [histRes, updRes, noteRes, commRes, quoteRes, payRes, assignRes, fileRes, auditRes] =
      await Promise.all([
        supabase
          .from('request_status_history')
          .select('*')
          .eq('request_id', requestId)
          .order('created_at', { ascending: false }),
        supabase
          .from('request_public_updates')
          .select('*')
          .eq('request_id', requestId)
          .order('created_at', { ascending: false }),
        supabase
          .from('request_internal_notes')
          .select('*')
          .eq('request_id', requestId)
          .order('created_at', { ascending: false }),
        supabase
          .from('request_communications')
          .select('*')
          .eq('request_id', requestId)
          .order('created_at', { ascending: false }),
        supabase
          .from('request_quotations')
          .select('*, items:request_quotation_items(*)')
          .eq('request_id', requestId)
          .order('version', { ascending: false }),
        supabase
          .from('request_payments')
          .select('*')
          .eq('request_id', requestId)
          .order('created_at', { ascending: false }),
        supabase
          .from('request_assignments')
          .select('*')
          .eq('request_id', requestId)
          .order('created_at', { ascending: false }),
        supabase
          .from('request_files')
          .select('*')
          .eq('request_id', requestId)
          .order('created_at', { ascending: false }),
        supabase
          .from('request_audit_logs')
          .select('*')
          .eq('request_id', requestId)
          .order('created_at', { ascending: false })
          .limit(50),
      ]);

    if (!histRes.error) {
      return {
        history: (histRes.data || []) as RequestStatusHistoryEntry[],
        publicUpdates: (updRes.data || []) as RequestPublicUpdateEntry[],
        internalNotes: (noteRes.data || []) as RequestInternalNoteEntry[],
        communications: (commRes.data || []) as RequestCommunicationEntry[],
        quotations: (quoteRes.data || []) as RequestQuotationEntry[],
        payments: (payRes.data || []) as RequestPaymentEntry[],
        assignments: (assignRes.data || []) as RequestAssignmentEntry[],
        files: (fileRes.data || []) as RequestFileEntry[],
        auditLogs: (auditRes.data || []) as RequestAuditLogEntry[],
      };
    }
  }

  try {
    const headers = await getAdminAuthHeaders();
    if (!headers.Authorization) return emptyResult;
    const res = await fetch(`/api/admin/requests/${encodeURIComponent(requestId)}`, { headers });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.ok) {
      return {
        history: (json.history || []) as RequestStatusHistoryEntry[],
        publicUpdates: (json.publicUpdates || []) as RequestPublicUpdateEntry[],
        internalNotes: (json.internalNotes || []) as RequestInternalNoteEntry[],
        communications: (json.communications || []) as RequestCommunicationEntry[],
        quotations: (json.quotations || []) as RequestQuotationEntry[],
        payments: (json.payments || []) as RequestPaymentEntry[],
        assignments: (json.assignments || []) as RequestAssignmentEntry[],
        files: (json.files || []) as RequestFileEntry[],
        auditLogs: (json.auditLogs || []) as RequestAuditLogEntry[],
      };
    }
  } catch {
    // Ignore fallback errors
  }

  return emptyResult;
}

export async function updateAdminRequestStatusAndFields(params: {
  requestId: string;
  previousStatus: RequestWorkflowStatus;
  newStatus: RequestWorkflowStatus;
  priority?: RequestPriorityLevel;
  isArchived?: boolean;
  specialistName?: string | null;
  deliveryEstimate?: string | null;
  adminNote?: string;
  changedByName?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const transition = validateRequestStatusTransition({
    previousStatus: params.previousStatus,
    nextStatus: params.newStatus,
    reason: params.adminNote,
  });
  if (!transition.valid) {
    return { ok: false, error: transition.error };
  }

  if (!isSupabaseConfigured || !supabase) return { ok: false, error: 'Supabase not configured.' };

  const { data: userRes } = await supabase.auth.getUser();
  const changedBy = params.changedByName || userRes.user?.email || 'NITROX Admin';

  const patchPayload: Record<string, unknown> = {
    current_status: params.newStatus,
    specialist_name: params.specialistName ?? null,
    delivery_estimate: params.deliveryEstimate ?? null,
    reason: transition.cleanReason,
    changed_by_name: changedBy,
  };
  if (params.priority) patchPayload.priority = params.priority;
  if (typeof params.isArchived === 'boolean') patchPayload.is_archived = params.isArchived;

  const { data: rpcData, error: rpcError } = await supabase.rpc('admin_update_client_request', {
    p_request_id: params.requestId,
    p_patch: patchPayload,
  });

  if (!rpcError && rpcData?.ok) {
    return { ok: true };
  }

  if (rpcError && !rpcError.message?.includes('Could not find the function')) {
    return { ok: false, error: rpcError.message };
  }

  const updateFields: Record<string, unknown> = {
    current_status: params.newStatus,
    specialist_name: params.specialistName ?? null,
    delivery_estimate: params.deliveryEstimate ?? null,
  };
  if (params.priority) updateFields.priority = params.priority;
  if (typeof params.isArchived === 'boolean') updateFields.is_archived = params.isArchived;
  if (params.newStatus === 'Cancelled') updateFields.cancellation_reason = transition.cleanReason;
  if (params.newStatus === 'Rejected') updateFields.rejection_reason = transition.cleanReason;

  const { error } = await supabase
    .from('client_requests')
    .update(updateFields)
    .eq('id', params.requestId);

  if (error) return { ok: false, error: error.message };

  if (params.previousStatus !== params.newStatus) {
    await supabase.from('request_status_history').insert({
      request_id: params.requestId,
      previous_status: params.previousStatus,
      new_status: params.newStatus,
      changed_by_admin_id: userRes.user?.id || null,
      changed_by_name: changedBy,
      note:
        transition.cleanReason ||
        `Status changed from ${params.previousStatus} to ${params.newStatus}.`,
    });
  }

  return { ok: true };
}

export async function updateAdminRequestDetails(params: {
  requestId: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  clientWhatsapp?: string | null;
  companyName?: string | null;
  projectTitle?: string | null;
  projectDescription: string;
  budgetRange?: string | null;
  preferredDeadline?: string | null;
  deliveryEstimate?: string | null;
}): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { ok: false, error: 'Supabase not configured.' };

  const patchPayload = {
    client_name: params.clientName.trim(),
    client_email: params.clientEmail.trim().toLowerCase(),
    client_phone: params.clientPhone.trim(),
    client_whatsapp: params.clientWhatsapp?.trim() || params.clientPhone.trim(),
    company_name: params.companyName?.trim() || null,
    project_title: params.projectTitle?.trim() || null,
    project_description: params.projectDescription.trim(),
    budget_range: params.budgetRange?.trim() || null,
    preferred_deadline: params.preferredDeadline?.trim() || null,
    delivery_estimate: params.deliveryEstimate?.trim() || null,
  };

  const { data: rpcData, error: rpcError } = await supabase.rpc('admin_update_client_request', {
    p_request_id: params.requestId,
    p_patch: patchPayload,
  });

  if (!rpcError && rpcData?.ok) return { ok: true };
  if (rpcError && !rpcError.message?.includes('Could not find the function')) {
    return { ok: false, error: rpcError.message };
  }

  const { error } = await supabase
    .from('client_requests')
    .update(patchPayload)
    .eq('id', params.requestId);

  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function saveAdminRequestAssignment(params: {
  id?: string;
  requestId: string;
  teamMemberId?: string | null;
  specialistName: string;
  priority: RequestPriorityLevel;
  startDate?: string | null;
  deadline?: string | null;
  tasks: RequestAssignmentTaskItem[];
  status: 'Assigned' | 'In Progress' | 'Review' | 'Completed' | 'Reassigned';
  notes?: string | null;
}): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { ok: false, error: 'Supabase not configured.' };
  const { data: userRes } = await supabase.auth.getUser();

  const payload = {
    request_id: params.requestId,
    team_member_id: params.teamMemberId || null,
    specialist_name: params.specialistName.trim(),
    assigned_by_admin_id: userRes.user?.id || null,
    priority: params.priority,
    start_date: params.startDate || null,
    deadline: params.deadline || null,
    tasks: params.tasks || [],
    status: params.status,
    notes: params.notes?.trim() || null,
  };

  if (params.id) {
    const { error } = await supabase
      .from('request_assignments')
      .update(payload)
      .eq('id', params.id);
    if (error) return { ok: false, error: error.message };
  } else {
    const { error } = await supabase.from('request_assignments').insert(payload);
    if (error) return { ok: false, error: error.message };
  }

  await supabase
    .from('client_requests')
    .update({ specialist_name: params.specialistName.trim() })
    .eq('id', params.requestId);

  return { ok: true };
}

export async function deleteAdminRequestAssignment(
  assignmentId: string
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { ok: false, error: 'Supabase not configured.' };
  const { error } = await supabase.from('request_assignments').delete().eq('id', assignmentId);
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function publishAdminRequestUpdate(params: {
  requestId: string;
  title: string;
  message: string;
  statusAtTime: RequestWorkflowStatus;
}): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { ok: false, error: 'Supabase not configured.' };
  const { data: userRes } = await supabase.auth.getUser();
  const { error } = await supabase.from('request_public_updates').insert({
    request_id: params.requestId,
    title: params.title.trim(),
    message: params.message.trim(),
    status_at_time: params.statusAtTime,
    published_by_admin_id: userRes.user?.id || null,
    published_by_name: userRes.user?.email || 'NITROX Admin',
  });
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function addAdminInternalNote(params: {
  requestId: string;
  note: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { ok: false, error: 'Supabase not configured.' };
  const { data: userRes } = await supabase.auth.getUser();
  const { error } = await supabase.from('request_internal_notes').insert({
    request_id: params.requestId,
    author_admin_id: userRes.user?.id || null,
    author_name: userRes.user?.email || 'NITROX Admin',
    note: params.note.trim(),
  });
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function logAdminCommunication(params: {
  requestId: string;
  channel: RequestCommunicationEntry['channel'];
  direction?: 'outbound' | 'inbound';
  subject?: string;
  summary: string;
  followUpDate?: string | null;
  deliveryStatus?: 'logged' | 'sent' | 'failed' | 'not_configured';
}): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { ok: false, error: 'Supabase not configured.' };
  const { data: userRes } = await supabase.auth.getUser();
  const { error } = await supabase.from('request_communications').insert({
    request_id: params.requestId,
    channel: params.channel,
    direction: params.direction || 'outbound',
    subject: params.subject || null,
    summary: params.summary.trim(),
    follow_up_date: params.followUpDate || null,
    delivery_status: params.deliveryStatus || 'logged',
    logged_by_admin_id: userRes.user?.id || null,
    logged_by_name: userRes.user?.email || 'NITROX Admin',
  });
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function saveAdminServerQuotation(params: {
  requestId: string;
  quotationId?: string | null;
  currency: string;
  discountType: 'none' | 'fixed' | 'percentage';
  discountValue: number;
  deliveryEstimate: string;
  validUntil: string | null;
  publicNotes: string;
  publish: boolean;
  items: QuotationLineItemInput[];
}): Promise<{ ok: boolean; error?: string; totalAmount?: number; quotationId?: string }> {
  if (!isSupabaseConfigured || !supabase) return { ok: false, error: 'Supabase not configured.' };

  const { data, error } = await supabase.rpc('admin_save_server_quotation', {
    p_request_id: params.requestId,
    p_currency: params.currency,
    p_discount_type: params.discountType,
    p_discount_value: params.discountValue,
    p_delivery_estimate: params.deliveryEstimate,
    p_valid_until: params.validUntil || null,
    p_public_notes: params.publicNotes,
    p_publish: params.publish,
    p_items: params.items.map((it) => ({
      title: it.title,
      description: it.description || '',
      quantity: it.quantity,
      unit_price: it.unitPrice,
    })),
    p_quotation_id: params.quotationId || null,
  });

  if (error || !data?.ok) {
    return { ok: false, error: error?.message || 'Unable to save quotation.' };
  }
  return {
    ok: true,
    quotationId: data.quotation_id,
    totalAmount: Number(data.total_amount || 0),
  };
}

export async function withdrawAdminQuotation(
  quotationId: string
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { ok: false, error: 'Supabase not configured.' };
  const { data, error } = await supabase.rpc('admin_withdraw_quotation', {
    p_quotation_id: quotationId,
  });
  if (!error && data?.ok) return { ok: true };
  if (error && !error.message?.includes('Could not find the function')) {
    return { ok: false, error: error.message };
  }
  const { error: upErr } = await supabase
    .from('request_quotations')
    .update({
      is_published: false,
      is_withdrawn: true,
      withdrawn_at: new Date().toISOString(),
    })
    .eq('id', quotationId);
  return upErr ? { ok: false, error: upErr.message } : { ok: true };
}

export async function uploadAdminPaymentEvidence(params: {
  requestId: string;
  file: File;
}): Promise<{ ok: true; storagePath: string } | { ok: false; error: string }> {
  if (!isSupabaseConfigured || !supabase) return { ok: false, error: 'Supabase not configured.' };
  const metaCheck = validateAttachmentMetadata({
    fileName: params.file.name,
    mimeType: params.file.type,
    sizeBytes: params.file.size,
  });
  if (!metaCheck.valid) return { ok: false, error: metaCheck.error || 'Invalid evidence file.' };

  const cleanName = params.file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `payment-evidence/${params.requestId}/${Date.now()}-${cleanName}`;

  const { error } = await supabase.storage
    .from('private-attachments')
    .upload(storagePath, params.file, { contentType: params.file.type || 'application/octet-stream' });

  if (error) return { ok: false, error: error.message };
  return { ok: true, storagePath };
}

export async function recordAdminPaymentEntry(params: {
  requestId: string;
  agreedPrice: number;
  amount: number;
  currency: string;
  paymentKind: 'advance' | 'partial' | 'final' | 'refund';
  paymentMethod: string;
  paymentDate: string;
  transactionReference: string;
  evidenceUrl?: string;
  verificationStatus: PaymentVerificationStatus;
  notes?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const check = validatePaymentEntryInput({
    amount: params.amount,
    kind: params.paymentKind,
    verificationStatus: params.verificationStatus,
    transactionReference: params.transactionReference,
    evidenceUrl: params.evidenceUrl,
  });
  if (!check.valid) return { ok: false, error: check.error };

  if (!isSupabaseConfigured || !supabase) return { ok: false, error: 'Supabase not configured.' };
  const { data: userRes } = await supabase.auth.getUser();
  const { error } = await supabase.from('request_payments').insert({
    request_id: params.requestId,
    agreed_price: params.agreedPrice,
    amount: params.amount,
    currency: params.currency,
    payment_kind: params.paymentKind,
    payment_method: params.paymentMethod,
    payment_date: params.paymentDate,
    transaction_reference: params.transactionReference.trim() || null,
    evidence_url: params.evidenceUrl?.trim() || null,
    verification_status: params.verificationStatus,
    notes: params.notes?.trim() || null,
    recorded_by_admin_id: userRes.user?.id || null,
  });
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function uploadAdminDeliverableFile(params: {
  requestId: string;
  file: File;
  publishToClient: boolean;
}): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { ok: false, error: 'Supabase not configured.' };

  const metaCheck = validateAttachmentMetadata({
    fileName: params.file.name,
    mimeType: params.file.type,
    sizeBytes: params.file.size,
  });
  if (!metaCheck.valid) return { ok: false, error: metaCheck.error };

  const cleanName = params.file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `deliverables/${params.requestId}/${Date.now()}-${cleanName}`;

  const { error: upErr } = await supabase.storage
    .from('private-attachments')
    .upload(storagePath, params.file, { contentType: params.file.type || 'application/octet-stream' });
  if (upErr) return { ok: false, error: upErr.message };

  const { data: userRes } = await supabase.auth.getUser();
  const { error: dbErr } = await supabase.from('request_files').insert({
    request_id: params.requestId,
    file_kind: 'deliverable',
    bucket_name: 'private-attachments',
    storage_path: storagePath,
    file_name: cleanName,
    mime_type: params.file.type || 'application/octet-stream',
    file_size_bytes: params.file.size,
    is_published_to_client: params.publishToClient,
    uploaded_by_admin_id: userRes.user?.id || null,
  });

  return dbErr ? { ok: false, error: dbErr.message } : { ok: true };
}

export async function toggleAdminFilePublishState(
  fileId: string,
  publishToClient: boolean
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { ok: false, error: 'Supabase not configured.' };
  const { error } = await supabase
    .from('request_files')
    .update({ is_published_to_client: publishToClient })
    .eq('id', fileId);
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function deleteAdminRequestFile(
  fileId: string,
  storagePath: string
): Promise<{ ok: boolean; error?: string }> {
  const cleanFileId = String(fileId || '').trim();
  const cleanPath = String(storagePath || '').trim();

  // 1) Try authorized Express endpoint
  try {
    const headers = await getAdminAuthHeaders();
    if (headers.Authorization) {
      const res = await fetch('/api/admin/requests/delete-file', {
        method: 'POST',
        headers,
        body: JSON.stringify({ fileId: cleanFileId, storagePath: cleanPath }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok) return { ok: true };
      if (res.status !== 404 && json?.error) {
        return { ok: false, error: json.error };
      }
    }
  } catch {
    // Fall through to Edge Function
  }

  // 2) Try Supabase Edge Function admin-request-ops
  const adminOpsUrl = getEdgeFunctionUrl('admin-request-ops');
  if (adminOpsUrl && supabase) {
    try {
      const headers = await getAdminAuthHeaders();
      if (headers.Authorization) {
        const edgeRes = await fetch(adminOpsUrl, {
          method: 'POST',
          headers: { ...headers, apikey: supabaseAnonKey },
          body: JSON.stringify({
            action: 'delete_file',
            file_id: cleanFileId,
            storage_path: cleanPath,
          }),
        });
        const edgeJson = await edgeRes.json().catch(() => null);
        if (edgeRes.ok && edgeJson?.ok) return { ok: true };
        if (edgeRes.status !== 404 && edgeJson?.error) {
          return { ok: false, error: edgeJson.error };
        }
      }
    } catch {
      // Fall through to authenticated Supabase admin RLS deletion
    }
  }

  if (!isSupabaseConfigured || !supabase) return { ok: false, error: 'Supabase not configured.' };
  if (cleanPath) {
    const { error: rmErr } = await supabase.storage.from('private-attachments').remove([cleanPath]);
    if (rmErr && !rmErr.message?.toLowerCase().includes('not found')) {
      return { ok: false, error: rmErr.message };
    }
  }
  if (cleanFileId) {
    const { error } = await supabase.from('request_files').delete().eq('id', cleanFileId);
    if (error) return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function getAdminPrivateFileSignedUrl(
  storagePath: string
): Promise<{ ok: boolean; signedUrl?: string; error?: string }> {
  const cleanPath = String(storagePath || '').trim();
  if (!cleanPath || cleanPath.includes('..') || cleanPath.includes('\\') || cleanPath.startsWith('/')) {
    return { ok: false, error: 'Invalid private attachment path.' };
  }

  try {
    const headers = await getAdminAuthHeaders();
    const res = await fetch('/api/admin/requests/signed-file-url', {
      method: 'POST',
      headers,
      body: JSON.stringify({ storagePath: cleanPath }),
    });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.ok && json.signedUrl) {
      return { ok: true, signedUrl: json.signedUrl };
    }
  } catch {
    // Fallback to Edge Function or client authenticated Supabase signed URL when admin session is active
  }

  const adminOpsUrl = getEdgeFunctionUrl('admin-request-ops');
  if (adminOpsUrl && supabase) {
    try {
      const headers = await getAdminAuthHeaders();
      if (headers.Authorization) {
        const edgeRes = await fetch(adminOpsUrl, {
          method: 'POST',
          headers: { ...headers, apikey: supabaseAnonKey },
          body: JSON.stringify({ action: 'signed_url', storage_path: cleanPath }),
        });
        const edgeJson = await edgeRes.json().catch(() => null);
        if (edgeRes.ok && edgeJson?.ok && edgeJson.signedUrl) {
          return { ok: true, signedUrl: edgeJson.signedUrl };
        }
      }
    } catch {
      // Fall through to client Supabase Storage signed URL
    }
  }

  if (supabase) {
    const { data, error } = await supabase.storage
      .from('private-attachments')
      .createSignedUrl(cleanPath, 900);
    if (!error && data?.signedUrl) return { ok: true, signedUrl: data.signedUrl };
    return { ok: false, error: error?.message || 'Unable to create signed URL.' };
  }
  return { ok: false, error: 'Unable to sign file URL.' };
}

export async function reissueAdminTrackingSecret(
  requestId: string
): Promise<{ ok: boolean; trackingSecret?: string; referenceCode?: string; error?: string }> {
  try {
    const headers = await getAdminAuthHeaders();
    const res = await fetch('/api/admin/requests/reissue-secret', {
      method: 'POST',
      headers,
      body: JSON.stringify({ requestId }),
    });
    const json = await res.json();
    if (res.ok && json?.ok && json.tracking_secret) {
      return {
        ok: true,
        trackingSecret: json.tracking_secret,
        referenceCode: json.reference_code,
      };
    }
  } catch {
    // Fallback directly to RPC via admin browser session
  }

  if (supabase) {
    const { data, error } = await supabase.rpc('admin_regenerate_tracking_secret', {
      p_request_id: requestId,
    });
    if (!error && data?.ok) {
      return {
        ok: true,
        trackingSecret: data.tracking_secret,
        referenceCode: data.reference_code,
      };
    }
    return { ok: false, error: error?.message || 'Could not regenerate tracking secret.' };
  }

  return { ok: false, error: 'Admin connection unavailable.' };
}

export async function fetchAdminNotificationLogs(
  requestId?: string
): Promise<{ ok: boolean; logs: NotificationDeliveryLog[]; error?: string }> {
  try {
    const headers = await getAdminAuthHeaders();
    if (headers.Authorization) {
      const qs = requestId ? `?requestId=${encodeURIComponent(requestId)}` : '';
      const res = await fetch(`/api/admin/notifications${qs}`, { headers });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok && Array.isArray(json.logs)) {
        return { ok: true, logs: json.logs as NotificationDeliveryLog[] };
      }
    }
  } catch {
    // Fall through to Edge Function / Supabase query
  }

  const adminOpsUrl = getEdgeFunctionUrl('admin-request-ops');
  if (adminOpsUrl && supabase) {
    try {
      const headers = await getAdminAuthHeaders();
      if (headers.Authorization) {
        const edgeRes = await fetch(adminOpsUrl, {
          method: 'POST',
          headers: { ...headers, apikey: supabaseAnonKey },
          body: JSON.stringify({
            action: 'list_notification_logs',
            request_id: requestId || undefined,
          }),
        });
        const edgeJson = await edgeRes.json().catch(() => null);
        if (edgeRes.ok && edgeJson?.ok && Array.isArray(edgeJson.logs)) {
          return { ok: true, logs: edgeJson.logs as NotificationDeliveryLog[] };
        }
      }
    } catch {
      // Fall through to direct Supabase read
    }
  }

  if (isSupabaseConfigured && supabase) {
    let q = supabase
      .from('notification_delivery_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    if (requestId) q = q.eq('request_id', requestId);
    const { data, error } = await q;
    if (!error && Array.isArray(data)) {
      return { ok: true, logs: data as NotificationDeliveryLog[] };
    }
  }

  return { ok: false, logs: [], error: 'Notification delivery logs unavailable.' };
}

export async function retryAdminNotificationLog(
  logId: string
): Promise<{ ok: boolean; log?: NotificationDeliveryLog; error?: string }> {
  const cleanId = String(logId || '').trim();
  if (!cleanId) return { ok: false, error: 'Notification log ID is required.' };

  try {
    const headers = await getAdminAuthHeaders();
    if (headers.Authorization) {
      const res = await fetch('/api/admin/notifications/retry', {
        method: 'POST',
        headers,
        body: JSON.stringify({ logId: cleanId }),
      });
      const json = await res.json().catch(() => null);
      if (res.status !== 404 && json) {
        return {
          ok: Boolean(res.ok && json.ok),
          log: json.log as NotificationDeliveryLog | undefined,
          error: json.error,
        };
      }
    }
  } catch {
    // Fall through to Edge Function
  }

  const adminOpsUrl = getEdgeFunctionUrl('admin-request-ops');
  if (adminOpsUrl && supabase) {
    try {
      const headers = await getAdminAuthHeaders();
      if (headers.Authorization) {
        const edgeRes = await fetch(adminOpsUrl, {
          method: 'POST',
          headers: { ...headers, apikey: supabaseAnonKey },
          body: JSON.stringify({ action: 'retry_notification', log_id: cleanId }),
        });
        const edgeJson = await edgeRes.json().catch(() => null);
        if (edgeJson) {
          return {
            ok: Boolean(edgeRes.ok && edgeJson.ok),
            log: edgeJson.log as NotificationDeliveryLog | undefined,
            error: edgeJson.error,
          };
        }
      }
    } catch {
      // Ignore error and report cleanly
    }
  }

  return { ok: false, error: 'Unable to reach notification retry service.' };
}

