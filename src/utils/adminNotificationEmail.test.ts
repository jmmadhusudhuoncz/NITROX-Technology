import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OFFICIAL_ADMIN_NOTIFICATION_EMAIL,
  DEFAULT_PUBLIC_SITE_URL,
  escapeHtml,
  resolvePublicSiteUrl,
  resolveOfficialRecipientEmail,
  buildNotificationDedupeKey,
  shouldRetryEmailFailure,
  buildOfficialAdminNotificationEmail,
} from './adminNotificationEmail';

test('escapeHtml neutralizes HTML injection tags, quotes, and slashes', () => {
  const escaped = escapeHtml('<script>alert("xss")</script> & \'test\' /img');
  assert.equal(escaped.includes('<script>'), false);
  assert.equal(escaped.includes('</script>'), false);
  assert.ok(escaped.includes('&lt;script&gt;'));
  assert.ok(escaped.includes('&quot;xss&quot;'));
  assert.ok(escaped.includes('&#39;test&#39;'));
  assert.ok(escaped.includes('&#x2F;img'));
});

test('resolveOfficialRecipientEmail defaults strictly to nitroxtechnologybd@gmail.com', () => {
  assert.equal(resolveOfficialRecipientEmail(undefined), OFFICIAL_ADMIN_NOTIFICATION_EMAIL);
  assert.equal(resolveOfficialRecipientEmail('invalid-email'), OFFICIAL_ADMIN_NOTIFICATION_EMAIL);
  assert.equal(
    resolveOfficialRecipientEmail('nitroxtechnologybd@gmail.com'),
    'nitroxtechnologybd@gmail.com'
  );
});

test('resolvePublicSiteUrl validates protocol and falls back safely', () => {
  assert.equal(resolvePublicSiteUrl(undefined), DEFAULT_PUBLIC_SITE_URL);
  assert.equal(resolvePublicSiteUrl('javascript:alert(1)'), DEFAULT_PUBLIC_SITE_URL);
  assert.equal(resolvePublicSiteUrl('https://nitrox.technology/order'), 'https://nitrox.technology');
});

test('buildOfficialAdminNotificationEmail formats order email cleanly with HTML escaping, Country, Admin link, and no raw attachments', () => {
  const built = buildOfficialAdminNotificationEmail({
    eventType: 'service_order',
    referenceCode: 'NTR-ORD-882110',
    requestId: 'req-123',
    clientName: 'Alice <img src=x onerror=alert(1)>',
    clientEmail: 'alice@example.com',
    clientPhone: '+8801711000000',
    country: 'Bangladesh',
    companyName: 'Acme & Co',
    contactPreference: 'WhatsApp',
    serviceOrSubject: 'Full-Stack Web Platform',
    specialistName: 'Mr. Madhu Sudhuon Barman',
    budgetRange: '$1,500 - $3,000',
    deadlineOrTimeline: '4 Weeks',
    projectTitle: 'E-Commerce Architecture',
    projectDescription: 'Need <script>bad()</script> e-commerce store with CMS.',
    submittedAtIso: '2026-12-23T08:00:00.000Z',
    siteUrl: 'https://nitrox.technology',
    attachmentCount: 2,
    attachmentNames: ['wireframe.pdf', 'spec<script>.docx'],
  });

  assert.equal(built.recipientEmail, 'nitroxtechnologybd@gmail.com');
  assert.ok(built.subject.includes('NTR-ORD-882110'));
  assert.equal(built.html.includes('<script>'), false);
  assert.equal(built.html.includes('<img src=x'), false);
  assert.ok(built.html.includes('Bangladesh'));
  assert.ok(built.html.includes('2026-12-23T08:00:00.000Z'));
  assert.ok(built.html.includes('https://nitrox.technology/admin'));
  assert.ok(built.html.includes('Private Attachments Logged:'));
  assert.equal(built.html.includes('ntx_'), false);
  assert.ok(built.text.includes('Country: Bangladesh'));
  assert.ok(built.text.includes('Admin Panel: https://nitrox.technology/admin'));
});

test('buildNotificationDedupeKey creates stable deduplication identifiers across submissions', () => {
  const k1 = buildNotificationDedupeKey({
    eventType: 'service_order',
    referenceCode: 'ntr-ord-100200',
  });
  const k2 = buildNotificationDedupeKey({
    eventType: 'service_order',
    referenceCode: 'NTR-ORD-100200',
  });
  assert.equal(k1, 'service_order:ref:NTR-ORD-100200');
  assert.equal(k1, k2);

  const enqKey = buildNotificationDedupeKey({
    eventType: 'contact_enquiry',
    enquiryId: 'enq-999',
  });
  assert.equal(enqKey, 'contact_enquiry:enq:enq-999');
});

test('shouldRetryEmailFailure retries only network timeouts, 408, 429, and 5xx errors', () => {
  assert.equal(shouldRetryEmailFailure(null), true);
  assert.equal(shouldRetryEmailFailure(408), true);
  assert.equal(shouldRetryEmailFailure(429), true);
  assert.equal(shouldRetryEmailFailure(500), true);
  assert.equal(shouldRetryEmailFailure(503), true);
  assert.equal(shouldRetryEmailFailure(400), false);
  assert.equal(shouldRetryEmailFailure(401), false);
  assert.equal(shouldRetryEmailFailure(422), false);
});
