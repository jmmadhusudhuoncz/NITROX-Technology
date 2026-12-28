/**
 * Pure domain builders and HTML escaping helpers for Official NITROX Agency
 * Admin Notification Emails (nitroxtechnologybd@gmail.com).
 *
 * Security rules:
 * - Every untrusted client field is HTML-entity escaped before template assembly.
 * - Private attachments and signed download URLs are NEVER included in emails.
 * - Tracking secrets are NEVER sent to the admin notification inbox.
 */

export const OFFICIAL_ADMIN_NOTIFICATION_EMAIL = 'nitroxtechnologybd@gmail.com';
export const DEFAULT_PUBLIC_SITE_URL = 'https://nitrox.technology';

export type NotificationEventType =
  | 'service_order'
  | 'specialist_booking'
  | 'custom_project'
  | 'contact_enquiry';

export type NotificationDeliveryStatus = 'Pending' | 'Sent' | 'Failed' | 'Retrying';

export interface AdminNotificationPayload {
  eventType: NotificationEventType;
  referenceCode?: string | null;
  requestId?: string | null;
  enquiryId?: string | null;
  clientName: string;
  clientEmail: string;
  clientPhone?: string | null;
  companyName?: string | null;
  country?: string | null;
  contactPreference?: string | null;
  serviceOrSubject: string;
  specialistName?: string | null;
  budgetRange?: string | null;
  deadlineOrTimeline?: string | null;
  projectTitle?: string | null;
  projectDescription: string;
  submittedAtIso?: string;
  siteUrl?: string | null;
  attachmentCount?: number;
  attachmentNames?: string[];
}

export interface BuiltAdminNotificationEmail {
  recipientEmail: string;
  subject: string;
  html: string;
  text: string;
  adminPanelUrl: string;
  eventLabel: string;
  payloadSummary: Record<string, unknown>;
}

const EVENT_LABELS: Record<NotificationEventType, string> = {
  service_order: 'Service Order',
  specialist_booking: 'Specialist Booking',
  custom_project: 'Custom Project Request',
  contact_enquiry: 'Project / Contact Inquiry',
};

export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/\//g, '&#x2F;');
}

export function cleanNotificationText(value: unknown, maxLen = 2000): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function resolvePublicSiteUrl(rawSiteUrl?: string | null): string {
  const candidate = String(rawSiteUrl || '').trim();
  if (!candidate) return DEFAULT_PUBLIC_SITE_URL;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return `${parsed.origin}`.replace(/\/+$/, '');
    }
  } catch {
    // Fall back to canonical production domain
  }
  return DEFAULT_PUBLIC_SITE_URL;
}

export function resolveOfficialRecipientEmail(configuredEmail?: string | null): string {
  const trimmed = String(configuredEmail || '').trim().toLowerCase();
  if (trimmed && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) {
    return trimmed;
  }
  return OFFICIAL_ADMIN_NOTIFICATION_EMAIL;
}

export function buildNotificationDedupeKey(params: {
  eventType: NotificationEventType;
  referenceCode?: string | null;
  requestId?: string | null;
  enquiryId?: string | null;
  clientEmail?: string | null;
  summarySeed?: string | null;
}): string {
  const ref = String(params.referenceCode || '').trim().toUpperCase();
  if (ref) return `${params.eventType}:ref:${ref}`;
  const reqId = String(params.requestId || '').trim();
  if (reqId) return `${params.eventType}:req:${reqId}`;
  const enqId = String(params.enquiryId || '').trim();
  if (enqId) return `${params.eventType}:enq:${enqId}`;
  const email = String(params.clientEmail || 'guest').trim().toLowerCase();
  const seed = String(params.summarySeed || '').trim().slice(0, 64);
  return `${params.eventType}:fallback:${email}:${seed}`;
}

export function shouldRetryEmailFailure(httpStatus: number | null | undefined): boolean {
  if (httpStatus === null || httpStatus === undefined) return true; // network/timeout
  if (httpStatus === 408 || httpStatus === 429) return true;
  return httpStatus >= 500 && httpStatus <= 599;
}

export function buildOfficialAdminNotificationEmail(
  input: AdminNotificationPayload,
  overrideRecipient?: string | null
): BuiltAdminNotificationEmail {
  const recipientEmail = resolveOfficialRecipientEmail(overrideRecipient);
  const siteOrigin = resolvePublicSiteUrl(input.siteUrl);
  const adminPanelUrl = `${siteOrigin}/admin`;
  const eventLabel = EVENT_LABELS[input.eventType] || 'Client Request';

  const safeRef = cleanNotificationText(input.referenceCode || '', 60) || 'DIRECT-INQUIRY';
  const safeName = cleanNotificationText(input.clientName || 'Guest Client', 120) || 'Guest Client';
  const safeEmail = cleanNotificationText(input.clientEmail || '', 180);
  const safePhone = cleanNotificationText(input.clientPhone || '', 60) || 'Not provided';
  const safeCompany = cleanNotificationText(input.companyName || '', 140);
  const safeCountry = cleanNotificationText(input.country || '', 100);
  const safeContactPref = cleanNotificationText(input.contactPreference || '', 40) || 'Email';
  const safeService = cleanNotificationText(input.serviceOrSubject || 'General Agency Service', 180);
  const safeSpecialist = cleanNotificationText(input.specialistName || '', 140);
  const safeBudget = cleanNotificationText(input.budgetRange || '', 120) || 'Flexible / To Be Quoted';
  const safeDeadline = cleanNotificationText(input.deadlineOrTimeline || '', 120) || 'Flexible';
  const safeTitle = cleanNotificationText(input.projectTitle || safeService, 200);
  const safeDesc = cleanNotificationText(input.projectDescription || '', 3000);
  const submittedAtIso = cleanNotificationText(input.submittedAtIso || '', 64) || new Date().toISOString();

  const attachmentNames = (input.attachmentNames || [])
    .map((n) => cleanNotificationText(n, 160))
    .filter(Boolean)
    .slice(0, 10);
  const attachmentCount = Math.max(
    Number.isFinite(input.attachmentCount) ? Number(input.attachmentCount) : 0,
    attachmentNames.length
  );

  const subject = `[NITROX] New ${eventLabel} — ${safeRef} (${safeName})`;

  const detailRows: Array<[string, string]> = [
    ['Request Type', eventLabel],
    ['Reference Code', safeRef],
    ['Client Name', safeName],
    ['Client Email', safeEmail],
    ['Phone / WhatsApp', safePhone],
  ];
  if (safeCountry) detailRows.push(['Country', safeCountry]);
  if (safeCompany) detailRows.push(['Company', safeCompany]);
  detailRows.push(
    ['Preferred Contact', safeContactPref],
    ['Service / Subject', safeService],
    ['Budget', safeBudget],
    ['Timeline / Deadline', safeDeadline]
  );
  if (safeSpecialist) detailRows.push(['Preferred Specialist', safeSpecialist]);
  detailRows.push(['Submitted (UTC)', submittedAtIso]);

  const rowsHtml = detailRows
    .map(
      ([label, val]) => `
        <tr>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#475569;font-size:13px;font-weight:600;width:170px;vertical-align:top;">${escapeHtml(label)}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#080f20;font-size:13px;vertical-align:top;">${escapeHtml(val)}</td>
        </tr>`
    )
    .join('');

  const attachmentHtml =
    attachmentCount > 0
      ? `<div style="margin-top:16px;padding:12px 14px;background:#eef3fd;border:1px solid #c7d7fe;border-radius:8px;color:#080f20;font-size:13px;">
          <strong>Private Attachments Logged:</strong> ${attachmentCount} file(s)${
            attachmentNames.length > 0 ? ` (${escapeHtml(attachmentNames.join(', '))})` : ''
          }.<br />
          <span style="color:#475569;font-size:12px;">For client privacy, files are stored exclusively in private Supabase storage and are not attached to emails. Review them inside the NITROX Admin Panel.</span>
        </div>`
      : '';

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:24px;background:#f7f9fc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#080f20;">
  <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
    <div style="background:#080f20;padding:20px 24px;border-bottom:3px solid #b7ff00;">
      <p style="margin:0;color:#b7ff00;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;">NITROX Technology · Official Agency Alert</p>
      <h1 style="margin:6px 0 0;color:#ffffff;font-size:20px;line-height:1.3;">New ${escapeHtml(eventLabel)} Received</h1>
    </div>
    <div style="padding:24px;">
      <p style="margin:0 0 16px;font-size:14px;color:#334155;">
        A new client submission has been recorded on NITROX Technology under <strong>${escapeHtml(safeTitle)}</strong>.
      </p>
      <table style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;border-radius:8px;">
        <tbody>${rowsHtml}</tbody>
      </table>
      <div style="margin-top:18px;padding:14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
        <p style="margin:0 0 6px;font-size:12px;font-weight:700;color:#164bff;text-transform:uppercase;">Project Requirements / Message</p>
        <p style="margin:0;font-size:13px;line-height:1.6;color:#080f20;white-space:pre-line;">${escapeHtml(safeDesc)}</p>
      </div>
      ${attachmentHtml}
      <div style="margin-top:22px;">
        <a href="${adminPanelUrl.replace(/["'<>]/g, '')}" style="display:inline-block;padding:11px 20px;background:#164bff;color:#ffffff;text-decoration:none;border-radius:8px;font-size:13px;font-weight:700;">Open NITROX Admin Panel</a>
      </div>
    </div>
  </div>
</body>
</html>`;

  const textLines = [
    `NITROX TECHNOLOGY — NEW ${eventLabel.toUpperCase()}`,
    `Reference Code: ${safeRef}`,
    `Title / Subject: ${safeTitle}`,
    ...detailRows.map(([k, v]) => `${k}: ${v}`),
    '',
    'Requirements / Message:',
    safeDesc,
    attachmentCount > 0
      ? `\nPrivate Attachments Logged: ${attachmentCount} file(s)${
          attachmentNames.length > 0 ? ` (${attachmentNames.join(', ')})` : ''
        } — inspect securely inside NITROX Admin Panel.`
      : '',
    '',
    `Admin Panel: ${adminPanelUrl}`,
  ].filter((line) => line !== '');

  return {
    recipientEmail,
    subject,
    html,
    text: textLines.join('\n'),
    adminPanelUrl,
    eventLabel,
    payloadSummary: {
      eventType: input.eventType,
      referenceCode: safeRef,
      clientName: safeName,
      clientEmail: safeEmail,
      country: safeCountry || null,
      serviceOrSubject: safeService,
      budgetRange: safeBudget,
      deadlineOrTimeline: safeDeadline,
      attachmentCount,
      submittedAtIso,
      adminPanelUrl,
    },
  };
}
