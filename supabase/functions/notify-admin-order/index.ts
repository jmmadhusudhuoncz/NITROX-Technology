import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const OFFICIAL_ADMIN_EMAIL = 'nitroxtechnologybd@gmail.com';
const DEFAULT_SITE_URL = 'https://nitrox.technology';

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

function cleanText(value: unknown, maxLen = 2000): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

function extractClientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for') || '';
  return forwarded.split(',')[0]?.trim() || req.headers.get('x-real-ip')?.trim() || 'unknown';
}

function checkRateLimit(key: string, maxHits: number, windowMs: number): boolean {
  const now = Date.now();
  if (ipRateWindow.size > 2000) {
    for (const [k, list] of ipRateWindow.entries()) {
      const valid = list.filter((ts) => now - ts < windowMs);
      if (valid.length === 0) ipRateWindow.delete(k);
      else ipRateWindow.set(k, valid);
    }
  }
  const list = (ipRateWindow.get(key) || []).filter((ts) => now - ts < windowMs);
  if (list.length >= maxHits) {
    ipRateWindow.set(key, list);
    return false;
  }
  list.push(now);
  ipRateWindow.set(key, list);
  return true;
}

function resolveRecipient(): string {
  const configured = (Deno.env.get('ADMIN_NOTIFICATION_EMAIL') || '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(configured) ? configured : OFFICIAL_ADMIN_EMAIL;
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
    // ignore invalid URL
  }
  return DEFAULT_SITE_URL;
}

async function sendViaResendWithRetry(params: {
  recipient: string;
  subject: string;
  html: string;
  text: string;
  maxAttempts?: number;
}): Promise<{ ok: boolean; status: 'Sent' | 'Failed'; messageId?: string; attempts: number; error?: string }> {
  const resendKey = (Deno.env.get('RESEND_API_KEY') || '').trim();
  const emailFrom = (Deno.env.get('EMAIL_FROM_ADDRESS') || '').trim();

  if (!resendKey || !emailFrom) {
    return {
      ok: false,
      status: 'Failed',
      attempts: 0,
      error: 'Email service secrets (RESEND_API_KEY / EMAIL_FROM_ADDRESS) are not configured on Edge Function.',
    };
  }

  const maxAttempts = Math.min(Math.max(params.maxAttempts ?? 2, 1), 3);
  let lastError = '';

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: emailFrom,
          to: [params.recipient],
          subject: params.subject,
          html: params.html,
          text: params.text,
        }),
      });

      const resBody = await res.json().catch(() => null);
      if (res.ok && resBody?.id) {
        return {
          ok: true,
          status: 'Sent',
          messageId: String(resBody.id),
          attempts: attempt,
        };
      }

      lastError = resBody?.message || `Email provider HTTP ${res.status}`;
      const isTransient = res.status === 408 || res.status === 429 || res.status >= 500;
      if (!isTransient || attempt >= maxAttempts) {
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

Deno.serve(async (req) => {
  const headers = { ...buildCorsHeaders(req.headers.get('origin')), 'Content-Type': 'application/json' };
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, error: 'Method not allowed' }), { status: 405, headers });
  }

  try {
    const ip = extractClientIp(req);
    if (!checkRateLimit(`notify_admin:${ip}`, 8, 10 * 60 * 1000)) {
      return new Response(
        JSON.stringify({ ok: false, error: 'Rate limit exceeded for notification dispatch.' }),
        { status: 429, headers }
      );
    }

    const body = await req.json();
    const adminClient = getAdminSupabaseClient();

    const rawEventType = cleanText(body?.eventType || body?.event_type || 'contact_enquiry', 40);
    const eventType = ['service_order', 'specialist_booking', 'custom_project', 'contact_enquiry'].includes(rawEventType)
      ? rawEventType
      : 'contact_enquiry';

    const clientEmail = cleanText(body?.clientEmail || body?.client_email || body?.email, 180).toLowerCase();
    const referenceCode = cleanText(body?.referenceCode || body?.reference_code || '', 60);
    const enquiryId = cleanText(body?.enquiryId || body?.enquiry_id || '', 64);

    if (!clientEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clientEmail)) {
      return new Response(JSON.stringify({ ok: false, error: 'Valid client email is required.' }), {
        status: 400,
        headers,
      });
    }

    // Security guard: verify an authentic DB row exists before dispatching email so this cannot act as an open relay
    let verifiedEnquiry: Record<string, unknown> | null = null;
    let verifiedRequest: Record<string, unknown> | null = null;

    if (eventType === 'contact_enquiry') {
      const cutoffIso = new Date(Date.now() - 15 * 60 * 1000).toISOString();
      const q = enquiryId
        ? adminClient.from('contact_enquiries').select('*').eq('id', enquiryId).maybeSingle()
        : adminClient
            .from('contact_enquiries')
            .select('*')
            .eq('email', clientEmail)
            .gte('created_at', cutoffIso)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();

      const { data } = await q;
      if (!data) {
        return new Response(
          JSON.stringify({ ok: false, error: 'Matching contact enquiry record was not found.' }),
          { status: 404, headers }
        );
      }
      verifiedEnquiry = data as Record<string, unknown>;
    } else if (referenceCode) {
      const { data } = await adminClient
        .from('client_requests')
        .select('*')
        .eq('reference_code', referenceCode.toUpperCase())
        .maybeSingle();
      if (!data) {
        return new Response(
          JSON.stringify({ ok: false, error: 'Matching client request record was not found.' }),
          { status: 404, headers }
        );
      }
      verifiedRequest = data as Record<string, unknown>;
    } else {
      return new Response(
        JSON.stringify({ ok: false, error: 'Verified enquiry or reference code is required.' }),
        { status: 400, headers }
      );
    }

    const dbId = String((verifiedEnquiry?.id || verifiedRequest?.id || '') as string);
    const refLabel = String(
      (verifiedRequest?.reference_code || (dbId ? `NTX-INQ-${dbId.slice(0, 6).toUpperCase()}` : 'DIRECT-INQUIRY'))
    );
    const dedupeKey = verifiedRequest
      ? `${eventType}:ref:${refLabel}`
      : `contact_enquiry:enq:${dbId}`;

    // Check duplicate prevention in notification_delivery_logs
    const { data: existingLog } = await adminClient
      .from('notification_delivery_logs')
      .select('id, status, provider_message_id')
      .eq('dedupe_key', dedupeKey)
      .maybeSingle();

    if (existingLog && existingLog.status === 'Sent') {
      return new Response(
        JSON.stringify({
          ok: true,
          deduplicated: true,
          status: 'Sent',
          recipientEmail: resolveRecipient(),
          messageId: existingLog.provider_message_id || null,
        }),
        { status: 200, headers }
      );
    }

    const recipient = resolveRecipient();
    const adminPanelUrl = `${resolveSiteUrl()}/admin`;

    const clientName = cleanText(
      verifiedRequest?.client_name || verifiedEnquiry?.name || body?.clientName || 'Guest Client',
      120
    );
    const phone = cleanText(
      verifiedRequest?.client_phone || verifiedEnquiry?.phone || body?.clientPhone || 'Not provided',
      60
    );
    const country = cleanText(
      verifiedRequest?.client_country || verifiedEnquiry?.country || body?.country || '',
      100
    );
    const serviceOrSubject = cleanText(
      verifiedRequest?.service_category || verifiedEnquiry?.service_interest || verifiedEnquiry?.subject || 'General Agency Inquiry',
      180
    );
    const budget = cleanText(
      verifiedRequest?.budget_range || verifiedEnquiry?.budget_range || body?.budgetRange || 'Flexible',
      120
    );
    const timeline = cleanText(
      verifiedRequest?.preferred_deadline || verifiedEnquiry?.project_timeline || body?.deadlineOrTimeline || 'Flexible',
      120
    );
    const description = cleanText(
      verifiedRequest?.project_description || verifiedEnquiry?.message || body?.projectDescription || '',
      3000
    );
    const createdIso = String(
      verifiedRequest?.created_at || verifiedEnquiry?.created_at || new Date().toISOString()
    );
    const hasAttachment = Boolean(verifiedEnquiry?.attachment_url);
    const attachmentName = cleanText(verifiedEnquiry?.attachment_name || '', 160);

    const eventTitle =
      eventType === 'service_order'
        ? 'Service Order'
        : eventType === 'specialist_booking'
          ? 'Specialist Booking'
          : eventType === 'custom_project'
            ? 'Custom Project Request'
            : 'Project Inquiry';
    const subject = `[NITROX] New ${eventTitle} — ${refLabel} (${clientName})`;

    const rows: Array<[string, string]> = [
      ['Request Type', eventTitle],
      ['Reference', refLabel],
      ['Client Name', clientName],
      ['Email', clientEmail],
      ['Phone / WhatsApp', phone || 'Not provided'],
    ];
    if (country) rows.push(['Country', country]);
    rows.push(
      ['Service / Subject', serviceOrSubject],
      ['Budget', budget],
      ['Timeline / Deadline', timeline],
      ['Submitted (UTC)', createdIso]
    );

    const rowsHtml = rows
      .map(
        ([k, v]) =>
          `<tr><td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#475569;font-size:13px;font-weight:600;width:165px;">${escapeHtml(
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
      <h1 style="margin:6px 0 0;color:#ffffff;font-size:20px;">New ${escapeHtml(eventTitle)} Received</h1>
    </div>
    <div style="padding:24px;">
      <table style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;"><tbody>${rowsHtml}</tbody></table>
      <div style="margin-top:16px;padding:14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
        <p style="margin:0 0 6px;font-size:12px;font-weight:700;color:#164bff;text-transform:uppercase;">Requirements / Message</p>
        <p style="margin:0;font-size:13px;line-height:1.6;white-space:pre-line;">${escapeHtml(description)}</p>
      </div>
      ${
        hasAttachment
          ? `<p style="margin:14px 0 0;padding:10px 12px;background:#eef3fd;border-radius:8px;font-size:12px;color:#080f20;"><strong>Private Attachment:</strong> ${escapeHtml(
              attachmentName || 'Uploaded to private-attachments bucket'
            )} (review inside Admin Panel).</p>`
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
      `NITROX TECHNOLOGY — NEW ${eventTitle.toUpperCase()}`,
      ...rows.map(([k, v]) => `${k}: ${v}`),
      '',
      'Requirements / Message:',
      description,
      '',
      `Admin Panel: ${adminPanelUrl}`,
    ].join('\n');

    const { data: logRow } = await adminClient
      .from('notification_delivery_logs')
      .upsert(
        {
          dedupe_key: dedupeKey,
          event_type: eventType,
          request_id: verifiedRequest ? dbId : null,
          enquiry_id: verifiedEnquiry ? dbId : null,
          reference_code: refLabel,
          recipient_email: recipient,
          subject,
          status: 'Pending',
          payload_summary: {
            clientName,
            clientEmail,
            country: country || null,
            serviceOrSubject,
            budget,
            timeline,
            adminPanelUrl,
            htmlBody: html,
            textBody: text,
          },
        },
        { onConflict: 'dedupe_key' }
      )
      .select('id, attempt_count')
      .maybeSingle();

    const sendRes = await sendViaResendWithRetry({ recipient, subject, html, text, maxAttempts: 2 });
    const nowIso = new Date().toISOString();

    if (logRow?.id) {
      await adminClient
        .from('notification_delivery_logs')
        .update({
          status: sendRes.status,
          attempt_count: Number(logRow.attempt_count || 0) + sendRes.attempts,
          provider_message_id: sendRes.messageId || null,
          last_error: sendRes.error || null,
          last_attempt_at: nowIso,
          sent_at: sendRes.ok ? nowIso : null,
        })
        .eq('id', logRow.id);
    }

    return new Response(
      JSON.stringify({
        ok: true,
        status: sendRes.status,
        recipientEmail: recipient,
        messageId: sendRes.messageId || null,
        error: sendRes.error || null,
      }),
      { status: 200, headers }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: err instanceof Error ? err.message : 'Notification error' }),
      { status: 500, headers }
    );
  }
});
