import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const PRIVATE_ATTACHMENTS_BUCKET = 'private-attachments';
const MAX_GUEST_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB
const OFFICIAL_ADMIN_EMAIL = 'nitroxtechnologybd@gmail.com';
const DEFAULT_SITE_URL = 'https://nitrox.technology';

const ALLOWED_EXTENSION_MIMES: Record<string, string[]> = {
  pdf: ['application/pdf'],
  png: ['image/png'],
  jpg: ['image/jpeg'],
  jpeg: ['image/jpeg'],
  webp: ['image/webp'],
  txt: ['text/plain'],
  doc: ['application/msword'],
  docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  zip: ['application/zip', 'application/x-zip-compressed'],
};

const ipRateWindow = new Map<string, number[]>();

function buildCorsHeaders(origin: string | null): Record<string, string> {
  const allowedOrigin =
    origin && (origin.startsWith('https://') || origin.startsWith('http://localhost'))
      ? origin
      : '*';
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'X-Content-Type-Options': 'nosniff',
  };
}

function getAdminSupabaseClient() {
  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!url || !serviceKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.');
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/\//g, '&#x2F;');
}

function cleanText(value: unknown, maxLen = 4000): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<\/?[^>]+(>|$)/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

function extractClientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for') || '';
  const first = forwarded.split(',')[0]?.trim();
  return first || req.headers.get('x-real-ip')?.trim() || 'unknown';
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function checkMemoryRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  if (ipRateWindow.size > 2000) {
    for (const [k, list] of ipRateWindow.entries()) {
      const valid = list.filter((ts) => now - ts < windowMs);
      if (valid.length === 0) ipRateWindow.delete(k);
      else ipRateWindow.set(k, valid);
    }
  }
  const prev = (ipRateWindow.get(key) || []).filter((ts) => now - ts < windowMs);
  if (prev.length >= maxRequests) {
    ipRateWindow.set(key, prev);
    return false;
  }
  prev.push(now);
  ipRateWindow.set(key, prev);
  return true;
}

function isAllowedOutboundHost(urlString: string, expectedHosts: string[]): boolean {
  try {
    const parsed = new URL(urlString);
    if (parsed.protocol !== 'https:') return false;
    return expectedHosts.some((h) => parsed.hostname === h || parsed.hostname.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

function isSafePrivateStoragePath(storagePath: unknown): storagePath is string {
  if (typeof storagePath !== 'string') return false;
  const trimmed = storagePath.trim();
  return (
    trimmed.length > 0 &&
    trimmed.length <= 300 &&
    trimmed.startsWith('guest-requests/') &&
    !trimmed.startsWith('/') &&
    !trimmed.includes('..') &&
    !trimmed.includes('\\') &&
    !/[\u0000-\u001F\u007F]/.test(trimmed)
  );
}

function validateAttachmentMeta(input: {
  fileName: unknown;
  mimeType: unknown;
  sizeBytes: unknown;
}): { valid: boolean; safeName?: string; mimeType?: string; sizeBytes?: number; error?: string } {
  const rawName = String(input.fileName || '').trim();
  if (!rawName || rawName.includes('..') || rawName.includes('/') || rawName.includes('\\')) {
    return { valid: false, error: 'Invalid file name.' };
  }
  const safeName =
    rawName
      .replace(/[\u0000-\u001F\u007F]/g, '')
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 120) || 'attachment';
  const dotIdx = safeName.lastIndexOf('.');
  const ext = dotIdx >= 0 ? safeName.slice(dotIdx + 1).toLowerCase() : '';
  if (!ext || !(ext in ALLOWED_EXTENSION_MIMES)) {
    return { valid: false, error: `Unsupported file type ".${ext || 'unknown'}".` };
  }
  const normalizedMime = String(input.mimeType || '').trim().toLowerCase();
  const allowedMimes = ALLOWED_EXTENSION_MIMES[ext];
  if (normalizedMime && !allowedMimes.includes(normalizedMime)) {
    return { valid: false, error: 'Attachment MIME type does not match extension.' };
  }
  const sizeBytes = Number(input.sizeBytes);
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_GUEST_ATTACHMENT_BYTES) {
    return { valid: false, error: 'Attachment size must be between 1 byte and 10 MB.' };
  }
  return { valid: true, safeName, mimeType: normalizedMime || allowedMimes[0], sizeBytes: Math.round(sizeBytes) };
}

function resolveOfficialAdminEmail(): string {
  const envEmail = (Deno.env.get('ADMIN_NOTIFICATION_EMAIL') || '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(envEmail) ? envEmail : OFFICIAL_ADMIN_EMAIL;
}

function resolveSiteUrl(): string {
  const raw = (Deno.env.get('PUBLIC_SITE_URL') || Deno.env.get('SITE_URL') || '').trim();
  if (!raw) return DEFAULT_SITE_URL;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin.replace(/\/+$/, '');
    }
  } catch {
    // fallback
  }
  return DEFAULT_SITE_URL;
}

async function dispatchOfficialAdminAlert(params: {
  adminClient: ReturnType<typeof getAdminSupabaseClient>;
  requestId: string;
  referenceCode: string;
  requestType: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  clientCountry: string;
  companyName: string;
  contactPreference: string;
  serviceCategory: string;
  projectTitle: string;
  projectDescription: string;
  budgetRange: string;
  preferredDeadline: string;
  specialistName: string;
  attachmentNames: string[];
  createdAt: string;
}): Promise<void> {
  const recipient = resolveOfficialAdminEmail();
  const dedupeKey = `${params.requestType}:ref:${params.referenceCode}`;
  const adminPanelUrl = `${resolveSiteUrl()}/admin`;
  const eventLabel =
    params.requestType === 'specialist_booking'
      ? 'Specialist Booking'
      : params.requestType === 'custom_project'
        ? 'Custom Project Request'
        : 'Service Order';

  const subject = `[NITROX] New ${eventLabel} — ${params.referenceCode} (${params.clientName})`;
  const rows: Array<[string, string]> = [
    ['Request Type', eventLabel],
    ['Reference Code', params.referenceCode],
    ['Client Name', params.clientName],
    ['Email', params.clientEmail],
    ['Phone / WhatsApp', params.clientPhone],
  ];
  if (params.clientCountry) rows.push(['Country', params.clientCountry]);
  if (params.companyName) rows.push(['Company', params.companyName]);
  rows.push(
    ['Preferred Contact', params.contactPreference || 'Email'],
    ['Service / Category', params.serviceCategory || 'General Agency Service'],
    ['Budget', params.budgetRange || 'Flexible / To Be Quoted'],
    ['Timeline / Deadline', params.preferredDeadline || 'Flexible']
  );
  if (params.specialistName) rows.push(['Preferred Specialist', params.specialistName]);
  rows.push(['Submitted (UTC)', params.createdAt]);

  const rowsHtml = rows
    .map(
      ([k, v]) =>
        `<tr><td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#475569;font-size:13px;font-weight:600;width:170px;">${escapeHtml(
          k
        )}</td><td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#080f20;font-size:13px;">${escapeHtml(
          v
        )}</td></tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:24px;background:#f7f9fc;font-family:system-ui,-apple-system,sans-serif;color:#080f20;">
  <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
    <div style="background:#080f20;padding:20px 24px;border-bottom:3px solid #b7ff00;">
      <p style="margin:0;color:#b7ff00;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;">NITROX Technology · Official Agency Alert</p>
      <h1 style="margin:6px 0 0;color:#ffffff;font-size:20px;">New ${escapeHtml(eventLabel)} Received</h1>
    </div>
    <div style="padding:24px;">
      <p style="margin:0 0 14px;font-size:14px;color:#334155;">Project: <strong>${escapeHtml(
        params.projectTitle || params.serviceCategory || eventLabel
      )}</strong></p>
      <table style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;"><tbody>${rowsHtml}</tbody></table>
      <div style="margin-top:16px;padding:14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
        <p style="margin:0 0 6px;font-size:12px;font-weight:700;color:#164bff;text-transform:uppercase;">Requirements</p>
        <p style="margin:0;font-size:13px;line-height:1.6;white-space:pre-line;">${escapeHtml(
          params.projectDescription
        )}</p>
      </div>
      ${
        params.attachmentNames.length > 0
          ? `<p style="margin:14px 0 0;padding:10px 12px;background:#eef3fd;border-radius:8px;font-size:12px;color:#080f20;"><strong>Private Attachments (${
              params.attachmentNames.length
            }):</strong> ${escapeHtml(
              params.attachmentNames.join(', ')
            )} — kept in private storage; inspect securely inside NITROX Admin Panel.</p>`
          : ''
      }
      <div style="margin-top:20px;">
        <a href="${escapeHtml(adminPanelUrl)}" style="display:inline-block;padding:11px 20px;background:#164bff;color:#ffffff;text-decoration:none;border-radius:8px;font-size:13px;font-weight:700;">Open NITROX Admin Panel</a>
      </div>
    </div>
  </div>
</body>
</html>`;

  const text = [
    `NITROX TECHNOLOGY — NEW ${eventLabel.toUpperCase()}`,
    ...rows.map(([k, v]) => `${k}: ${v}`),
    '',
    'Requirements:',
    params.projectDescription,
    params.attachmentNames.length > 0
      ? `\nPrivate Attachments (${params.attachmentNames.length}): ${params.attachmentNames.join(', ')}`
      : '',
    '',
    `Admin Panel: ${adminPanelUrl}`,
  ]
    .filter(Boolean)
    .join('\n');

  let logId: string | null = null;
  try {
    const { data: existing } = await params.adminClient
      .from('notification_delivery_logs')
      .select('id, status')
      .eq('dedupe_key', dedupeKey)
      .maybeSingle();

    if (existing?.status === 'Sent') {
      return;
    }

    const { data: upserted } = await params.adminClient
      .from('notification_delivery_logs')
      .upsert(
        {
          dedupe_key: dedupeKey,
          event_type: params.requestType,
          request_id: params.requestId,
          reference_code: params.referenceCode,
          recipient_email: recipient,
          subject,
          status: 'Pending',
          payload_summary: {
            clientName: params.clientName,
            clientEmail: params.clientEmail,
            country: params.clientCountry || null,
            serviceCategory: params.serviceCategory,
            budgetRange: params.budgetRange,
            attachmentCount: params.attachmentNames.length,
            adminPanelUrl,
            htmlBody: html,
            textBody: text,
          },
        },
        { onConflict: 'dedupe_key' }
      )
      .select('id')
      .maybeSingle();

    logId = upserted?.id || existing?.id || null;
  } catch {
    // Non-blocking: table notification_delivery_logs may not exist before Migration 033
  }

  const resendKey = (Deno.env.get('RESEND_API_KEY') || '').trim();
  const emailFrom = (Deno.env.get('EMAIL_FROM_ADDRESS') || '').trim();
  if (!resendKey || !emailFrom) {
    if (logId) {
      await params.adminClient
        .from('notification_delivery_logs')
        .update({
          status: 'Failed',
          last_error: 'RESEND_API_KEY or EMAIL_FROM_ADDRESS not configured on Edge Function.',
          last_attempt_at: new Date().toISOString(),
        })
        .eq('id', logId);
    }
    return;
  }

  const resendEndpoint = 'https://api.resend.com/emails';
  if (!isAllowedOutboundHost(resendEndpoint, ['api.resend.com'])) return;

  let attempts = 0;
  let lastErr = '';
  let messageId: string | null = null;
  let sent = false;

  for (let i = 1; i <= 2; i += 1) {
    attempts = i;
    try {
      const emailRes = await fetch(resendEndpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: emailFrom,
          to: [recipient],
          subject,
          html,
          text,
        }),
      });
      const json = await emailRes.json().catch(() => null);
      if (emailRes.ok && json?.id) {
        sent = true;
        messageId = String(json.id);
        break;
      }
      lastErr = json?.message || `Email provider HTTP ${emailRes.status}`;
      const isTransient = emailRes.status === 408 || emailRes.status === 429 || emailRes.status >= 500;
      if (!isTransient) break;
      await new Promise((r) => setTimeout(r, 400));
    } catch (err) {
      lastErr = err instanceof Error ? err.message : 'Network error sending admin notification';
      if (i < 2) await new Promise((r) => setTimeout(r, 400));
    }
  }

  if (logId) {
    const nowIso = new Date().toISOString();
    await params.adminClient
      .from('notification_delivery_logs')
      .update({
        status: sent ? 'Sent' : 'Failed',
        attempt_count: attempts,
        provider_message_id: messageId,
        last_error: sent ? null : lastErr || 'Email dispatch failed',
        last_attempt_at: nowIso,
        sent_at: sent ? nowIso : null,
      })
      .eq('id', logId);
  }
}

Deno.serve(async (req) => {
  const headers = { ...buildCorsHeaders(req.headers.get('origin')), 'Content-Type': 'application/json' };
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, error: 'Method not allowed' }), { status: 405, headers });
  }

  try {
    const ipHash = await sha256Hex(extractClientIp(req));
    if (!checkMemoryRateLimit(`guest_submit:${ipHash}`, 10, 5 * 60 * 1000)) {
      return new Response(
        JSON.stringify({ ok: false, error: 'Too many submissions in a short window. Please wait a couple of minutes.' }),
        { status: 429, headers }
      );
    }

    const body = await req.json();
    const adminClient = getAdminSupabaseClient();

    const rawAttachments = Array.isArray(body?.attachments) ? body.attachments.slice(0, 5) : [];
    const verifiedAttachments: Array<{
      storage_path: string;
      file_name: string;
      mime_type: string;
      file_size_bytes: number;
    }> = [];

    for (const rawAtt of rawAttachments) {
      const storagePath = String(rawAtt?.storagePath || rawAtt?.storage_path || '').trim();
      if (!isSafePrivateStoragePath(storagePath)) {
        return new Response(
          JSON.stringify({ ok: false, error: 'Invalid private attachment storage path.' }),
          { status: 400, headers }
        );
      }
      const meta = validateAttachmentMeta({
        fileName: rawAtt?.fileName || rawAtt?.file_name || storagePath.split('/').pop(),
        mimeType: rawAtt?.mimeType || rawAtt?.mime_type || '',
        sizeBytes: rawAtt?.fileSizeBytes || rawAtt?.file_size_bytes || 0,
      });
      if (!meta.valid || !meta.safeName || !meta.mimeType || !meta.sizeBytes) {
        return new Response(
          JSON.stringify({ ok: false, error: meta.error || 'Invalid attachment metadata.' }),
          { status: 400, headers }
        );
      }

      const folder = storagePath.slice(0, storagePath.lastIndexOf('/'));
      const objName = storagePath.slice(storagePath.lastIndexOf('/') + 1);
      const { data: listRows, error: listErr } = await adminClient.storage
        .from(PRIVATE_ATTACHMENTS_BUCKET)
        .list(folder, { limit: 10, search: objName });

      const foundObj = Array.isArray(listRows) && listRows.some((item) => item.name === objName);
      if (listErr || !foundObj) {
        return new Response(
          JSON.stringify({
            ok: false,
            error: `Uploaded attachment "${meta.safeName}" was not found in private storage. Broken attachment references are blocked.`,
          }),
          { status: 400, headers }
        );
      }

      verifiedAttachments.push({
        storage_path: storagePath,
        file_name: meta.safeName,
        mime_type: meta.mimeType,
        file_size_bytes: meta.sizeBytes,
      });
    }

    const clientCountry = cleanText(body.client_country || body.country || '', 100);
    const payload = {
      request_type: cleanText(body.request_type || body.requestType || 'service_order', 40),
      client_name: cleanText(body.client_name || body.fullName, 120),
      client_email: cleanText(body.client_email || body.email, 180).toLowerCase(),
      client_phone: cleanText(body.client_phone || body.phone, 40),
      client_whatsapp: cleanText(body.client_whatsapp || body.whatsappNumber || body.client_phone || body.phone, 40),
      client_country: clientCountry,
      company_name: cleanText(body.company_name || body.companyName, 140),
      contact_preference: cleanText(body.contact_preference || body.contactPreference || 'Email', 30),
      service_id: body.service_id || body.serviceId || null,
      service_category: cleanText(body.service_category || body.serviceCategory, 140),
      specialist_id: body.specialist_id || body.specialistId || null,
      specialist_name: cleanText(body.specialist_name || body.specialistName, 140),
      project_id: body.project_id || body.projectId || null,
      project_title: cleanText(body.project_title || body.projectTitle, 200),
      project_description: cleanText(body.project_description || body.projectDescription, 5000),
      budget_range: cleanText(body.budget_range || body.budgetRange, 100),
      preferred_deadline: cleanText(body.preferred_deadline || body.preferredDeadline, 80),
      preferred_time_slot: cleanText(body.preferred_time_slot || body.preferredTimeSlot, 80),
      consultation_type: cleanText(body.consultation_type || body.consultationType, 120),
      required_features: Array.isArray(body.required_features)
        ? body.required_features.slice(0, 25)
        : Array.isArray(body.requiredFeatures)
          ? body.requiredFeatures.slice(0, 25)
          : [],
      reference_links: Array.isArray(body.reference_links)
        ? body.reference_links.slice(0, 10)
        : Array.isArray(body.referenceLinks)
          ? body.referenceLinks.slice(0, 10)
          : [],
      additional_instructions: cleanText(body.additional_instructions || body.additionalInstructions, 2000),
      submission_fingerprint: cleanText(body.submission_fingerprint, 300),
      source_page: cleanText(body.source_page || body.sourcePage || '/order', 120),
      attachments: verifiedAttachments,
    };

    const { data: result, error } = await adminClient.rpc('guest_submit_client_request', {
      p_payload: payload,
    });
    if (error || !result?.id) {
      return new Response(
        JSON.stringify({ ok: false, error: error?.message || 'Unable to save request.' }),
        { status: 400, headers }
      );
    }

    if (verifiedAttachments.length > 0 && typeof result.attachments_linked !== 'number') {
      const { error: fileErr } = await adminClient.from('request_files').insert(
        verifiedAttachments.map((att) => ({
          request_id: result.id,
          file_kind: 'reference',
          bucket_name: PRIVATE_ATTACHMENTS_BUCKET,
          storage_path: att.storage_path,
          file_name: att.file_name,
          mime_type: att.mime_type,
          file_size_bytes: att.file_size_bytes,
          is_published_to_client: false,
        }))
      );
      if (fileErr) {
        await adminClient.from('client_requests').delete().eq('id', result.id);
        return new Response(
          JSON.stringify({
            ok: false,
            error: 'Could not link attachments to your request record. Please try again.',
          }),
          { status: 502, headers }
        );
      }
    }

    let emailNotificationStatus: 'sent' | 'not_configured' | 'failed' = 'not_configured';
    const resendKey = Deno.env.get('RESEND_API_KEY') || '';
    const emailFrom = Deno.env.get('EMAIL_FROM_ADDRESS') || '';
    if (resendKey && emailFrom && payload.client_email) {
      const resendEndpoint = 'https://api.resend.com/emails';
      if (isAllowedOutboundHost(resendEndpoint, ['api.resend.com'])) {
        try {
          const emailRes = await fetch(resendEndpoint, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${resendKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from: emailFrom,
              to: [payload.client_email],
              subject: `NITROX Request Confirmed — ${result.reference_code}`,
              text: `Hello ${payload.client_name},\n\nYour NITROX Technology request (${result.reference_code}) has been received.\nReference Code: ${result.reference_code}\nTracking Secret (save safely): ${result.tracking_secret}\n\nTrack your request anytime on our website using both your Reference Code and Tracking Secret.`,
            }),
          });
          emailNotificationStatus = emailRes.ok ? 'sent' : 'failed';
        } catch {
          emailNotificationStatus = 'failed';
        }
      }
    }

    // Dispatch official Gmail notification to nitroxtechnologybd@gmail.com (non-blocking for client submission)
    await dispatchOfficialAdminAlert({
      adminClient,
      requestId: String(result.id),
      referenceCode: String(result.reference_code),
      requestType: payload.request_type,
      clientName: payload.client_name,
      clientEmail: payload.client_email,
      clientPhone: payload.client_phone,
      clientCountry,
      companyName: payload.company_name,
      contactPreference: payload.contact_preference,
      serviceCategory: payload.service_category,
      projectTitle: payload.project_title,
      projectDescription: payload.project_description,
      budgetRange: payload.budget_range,
      preferredDeadline: payload.preferred_deadline,
      specialistName: payload.specialist_name,
      attachmentNames: verifiedAttachments.map((a) => a.file_name),
      createdAt: String(result.created_at || new Date().toISOString()),
    }).catch(() => {});

    return new Response(
      JSON.stringify({
        ok: true,
        id: result.id,
        referenceCode: result.reference_code,
        trackingSecret: result.tracking_secret,
        reference_code: result.reference_code,
        tracking_secret: result.tracking_secret,
        requestType: result.request_type || payload.request_type,
        currentStatus: result.current_status || 'New Request',
        emailNotificationStatus,
        createdAt: result.created_at,
      }),
      { status: 200, headers }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: err instanceof Error ? err.message : 'Submission error' }),
      { status: 400, headers }
    );
  }
});
