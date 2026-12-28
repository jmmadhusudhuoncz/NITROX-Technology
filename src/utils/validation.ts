/**
 * Pure validation and sanitization utilities for NITROX Technologies forms and CMS inputs.
 */

export interface EnquiryPayloadInput {
  name: string;
  email: string;
  phone?: string;
  country?: string;
  company?: string;
  subject?: string;
  service_interest?: string;
  project_type?: string;
  budget_range?: string;
  project_timeline?: string;
  message: string;
  attachment_url?: string;
  attachment_name?: string;
  privacy_consent?: boolean;
}

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function sanitizeText(input: string | undefined | null, maxLength = 2000): string {
  if (!input) return '';
  return input
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<\/?[^>]+(>|$)/g, '')
    .trim()
    .slice(0, maxLength);
}

export function validateEmail(email: string): boolean {
  return EMAIL_REGEX.test(email.trim());
}

export function generateSlug(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function isValidSlug(slug: string): boolean {
  return SLUG_REGEX.test(slug);
}

export function validateEnquiryInput(
  input: EnquiryPayloadInput,
  options?: { requirePrivacyConsent?: boolean }
): ValidationResult {
  const errors: Record<string, string> = {};

  const name = sanitizeText(input.name, 120);
  const email = (input.email || '').trim();
  const message = sanitizeText(input.message, 4000);

  if (!name || name.length < 2) {
    errors.name = 'Please enter your full name (at least 2 characters).';
  }

  if (!email || !validateEmail(email)) {
    errors.email = 'Please enter a valid business or personal email address.';
  }

  if (!message || message.length < 10) {
    errors.message = 'Please provide project details (at least 10 characters).';
  }

  if (input.phone && input.phone.trim().length > 0) {
    const cleanedPhone = input.phone.replace(/[\s()-]/g, '');
    if (!/^\+?[0-9]{7,16}$/.test(cleanedPhone)) {
      errors.phone = 'Please enter a valid phone number (7–16 digits).';
    }
  }

  if (options?.requirePrivacyConsent && !input.privacy_consent) {
    errors.privacy_consent = 'Please accept the privacy consent to submit your enquiry.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function isHoneypotTriggered(honeypotValue: string | undefined | null): boolean {
  return Boolean(honeypotValue && honeypotValue.trim().length > 0);
}

export function isOrderEligibleForReview(
  order: {
    order_code?: string | null;
    status?: string | null;
    order_status?: string | null;
    client_user_id?: string | null;
    client_email?: string | null;
  },
  user: { id?: string | null; email?: string | null } | null | undefined,
  targetOrderCode?: string | null
): boolean {
  if (!user || (!user.id && !user.email)) return false;

  const st = (order.status || '').trim().toLowerCase();
  const ost = (order.order_status || '').trim().toLowerCase();
  if (st !== 'completed' && ost !== 'completed') return false;

  const ownerMatch =
    Boolean(user.id && order.client_user_id && order.client_user_id === user.id) ||
    Boolean(
      user.email &&
        order.client_email &&
        order.client_email.trim().toLowerCase() === user.email.trim().toLowerCase()
    );
  if (!ownerMatch) return false;

  if (targetOrderCode && targetOrderCode.trim()) {
    return (order.order_code || '').trim().toUpperCase() === targetOrderCode.trim().toUpperCase();
  }
  return true;
}

