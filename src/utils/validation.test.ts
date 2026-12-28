import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeText,
  validateEmail,
  generateSlug,
  isValidSlug,
  validateEnquiryInput,
  isHoneypotTriggered,
  isOrderEligibleForReview,
} from './validation';

test('sanitizeText strips script tags and HTML', () => {
  const dirty = '  <script>alert("xss")</script><b>Hello NITROX</b>  ';
  assert.equal(sanitizeText(dirty), 'Hello NITROX');
});

test('validateEmail accepts valid emails and rejects malformed ones', () => {
  assert.equal(validateEmail('client@nitrox.tech'), true);
  assert.equal(validateEmail('bad-email@'), false);
  assert.equal(validateEmail('no-domain@x'), false);
});

test('generateSlug normalizes strings into URL-safe slugs', () => {
  assert.equal(generateSlug('NITROX Technologies: Enterprise AI & Web!'), 'nitrox-technologies-enterprise-ai-web');
  assert.equal(isValidSlug('nitrox-technologies-enterprise-ai-web'), true);
  assert.equal(isValidSlug('Invalid Slug!'), false);
});

test('validateEnquiryInput validates required fields, phone, and privacy consent', () => {
  const invalid = validateEnquiryInput(
    {
      name: 'A',
      email: 'not-an-email',
      phone: 'abc',
      message: 'short',
      privacy_consent: false,
    },
    { requirePrivacyConsent: true }
  );
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.name);
  assert.ok(invalid.errors.email);
  assert.ok(invalid.errors.phone);
  assert.ok(invalid.errors.message);
  assert.ok(invalid.errors.privacy_consent);

  const valid = validateEnquiryInput(
    {
      name: 'JM Madhu Sudhuon CZ',
      email: 'founder@nitrox.tech',
      phone: '+880 1700-000000',
      message: 'We need a full-stack Supabase web application and custom UI/UX.',
      privacy_consent: true,
    },
    { requirePrivacyConsent: true }
  );
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.errors, {});
});

test('isHoneypotTriggered detects bot-populated hidden trap fields cleanly', () => {
  assert.equal(isHoneypotTriggered(''), false);
  assert.equal(isHoneypotTriggered('   '), false);
  assert.equal(isHoneypotTriggered(null), false);
  assert.equal(isHoneypotTriggered('https://spam-bot.example'), true);
});

test('isOrderEligibleForReview enforces authenticated ownership and Completed order status', () => {
  const clientUser = { id: 'user-123', email: 'client@company.com' };
  const completedOwn = {
    order_code: 'NTX-2026-1001',
    client_user_id: 'user-123',
    client_email: 'client@company.com',
    status: 'completed',
    order_status: 'Completed',
  };
  const pendingOwn = {
    order_code: 'NTX-2026-1002',
    client_user_id: 'user-123',
    client_email: 'client@company.com',
    status: 'in_progress',
    order_status: 'In Progress',
  };
  const completedOther = {
    order_code: 'NTX-2026-1003',
    client_user_id: 'user-999',
    client_email: 'other@company.com',
    status: 'completed',
    order_status: 'Completed',
  };

  assert.equal(isOrderEligibleForReview(completedOwn, null), false);
  assert.equal(isOrderEligibleForReview(pendingOwn, clientUser), false);
  assert.equal(isOrderEligibleForReview(completedOther, clientUser), false);
  assert.equal(isOrderEligibleForReview(completedOwn, clientUser, 'NTX-2026-9999'), false);
  assert.equal(isOrderEligibleForReview(completedOwn, clientUser, 'ntx-2026-1001'), true);
});
