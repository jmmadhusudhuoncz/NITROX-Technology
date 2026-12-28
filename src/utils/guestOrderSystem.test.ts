import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REQUEST_WORKFLOW_STATUSES,
  PAYMENT_VERIFICATION_STATUSES,
  REQUEST_PRIORITY_LEVELS,
  COMMUNICATION_CHANNELS,
  generateReferenceCode,
  generateTrackingSecret,
  generateSaltHex,
  hashTrackingSecret,
  verifyTrackingSecretHash,
  isValidReferenceCodeFormat,
  isSafeExternalHttpUrl,
  validateAttachmentMetadata,
  validateGuestSubmission,
  validateRequestStatusTransition,
  validatePaymentEntryInput,
  computeSubmissionFingerprint,
  calculateQuotationTotals,
  calculatePaymentSummary,
  sanitizePublicTrackingResponse,
  isGuestRequestEligibleForReview,
} from './guestOrderSystem';

test('reference code and tracking secret generators produce valid CSPRNG tokens and prefixes', () => {
  const ord = generateReferenceCode('service_order');
  const bkg = generateReferenceCode('specialist_booking');
  const cus = generateReferenceCode('custom_project');

  assert.match(ord, /^NTR-ORD-[A-Z0-9]{6}$/);
  assert.match(bkg, /^NTR-BKG-[A-Z0-9]{6}$/);
  assert.match(cus, /^NTR-CUS-[A-Z0-9]{6}$/);
  assert.equal(isValidReferenceCodeFormat(ord), true);
  assert.equal(isValidReferenceCodeFormat('invalid-code'), false);

  const sec1 = generateTrackingSecret();
  const sec2 = generateTrackingSecret();
  assert.ok(sec1.startsWith('ntx_') && sec1.length >= 20);
  assert.notEqual(sec1, sec2);
});

test('tracking secret hashing uses per-secret salt and constant-time verification', async () => {
  const secret = generateTrackingSecret();
  const salt = generateSaltHex();
  const hash = await hashTrackingSecret(secret, salt);

  assert.equal(hash.length, 64);
  assert.equal(await verifyTrackingSecretHash(secret, salt, hash), true);
  assert.equal(await verifyTrackingSecretHash(`${secret}x`, salt, hash), false);
  assert.equal(await verifyTrackingSecretHash('', salt, hash), false);
});

test('guest submission validation enforces required contact fields and SSRF-safe URLs', () => {
  const invalid = validateGuestSubmission({
    fullName: 'A',
    email: 'not-valid',
    phone: '123',
    requestType: 'service_order',
    projectDescription: 'Too short',
    contactPreference: 'WhatsApp',
    referenceLinks: ['http://127.0.0.1:8080/admin'],
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.fullName);
  assert.ok(invalid.errors.email);
  assert.ok(invalid.errors.phone);
  assert.ok(invalid.errors.projectDescription);
  assert.ok(invalid.errors.referenceLinks);

  const valid = validateGuestSubmission({
    fullName: 'Tahmid Hasan',
    email: 'tahmid@company.io',
    phone: '+8801712345678',
    requestType: 'custom_project',
    projectDescription: 'Need a full-stack B2B analytics dashboard with multi-tenant permissions.',
    contactPreference: 'WhatsApp',
    specialistId: null,
    requiredFeatures: ['Role Permissions', 'CSV Export'],
    referenceLinks: ['https://example.com/brief'],
  });
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.errors, {});
  assert.equal(valid.sanitized.specialistId, null);

  assert.equal(isSafeExternalHttpUrl('https://nitrox.tech/docs'), true);
  assert.equal(isSafeExternalHttpUrl('http://169.254.169.254/latest/meta-data/'), false);
  assert.equal(isSafeExternalHttpUrl('javascript:alert(1)'), false);
});

test('attachment validator enforces 10MB max and safe file types', () => {
  assert.equal(
    validateAttachmentMetadata({
      fileName: 'project-brief.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1024 * 500,
    }).valid,
    true
  );
  assert.equal(
    validateAttachmentMetadata({
      fileName: 'payload.html',
      mimeType: 'text/html',
      sizeBytes: 1024,
    }).valid,
    false
  );
  assert.equal(
    validateAttachmentMetadata({
      fileName: 'huge.zip',
      mimeType: 'application/zip',
      sizeBytes: 12 * 1024 * 1024,
    }).valid,
    false
  );
});

test('quotation calculator computes line items, percentage/fixed discounts, and rejects negative numbers', () => {
  const pct = calculateQuotationTotals({
    items: [
      { title: 'Frontend Architecture', quantity: 1, unitPrice: 1200 },
      { title: 'API & Database Setup', quantity: 2, unitPrice: 400 },
    ],
    discountType: 'percentage',
    discountValue: 10,
  });
  assert.equal(pct.valid, true);
  assert.equal(pct.subtotal, 2000);
  assert.equal(pct.discountAmount, 200);
  assert.equal(pct.totalAmount, 1800);

  const negative = calculateQuotationTotals({
    items: [{ title: 'Invalid Line', quantity: 1, unitPrice: -50 }],
  });
  assert.equal(negative.valid, false);
});

test('payment ledger calculator computes advance, partial, Fully Paid, Disputed, and validates proof', () => {
  const partialSummary = calculatePaymentSummary({
    agreedPrice: 2000,
    payments: [
      { amount: 500, kind: 'advance', verificationStatus: 'Advance Paid' },
      { amount: 500, kind: 'partial', verificationStatus: 'Partially Paid' },
    ],
  });
  assert.equal(partialSummary.advancePaid, 500);
  assert.equal(partialSummary.totalPaid, 1000);
  assert.equal(partialSummary.remainingBalance, 1000);
  assert.equal(partialSummary.recommendedStatus, 'Partially Paid');

  const fullSummary = calculatePaymentSummary({
    agreedPrice: 2000,
    payments: [
      { amount: 500, kind: 'advance', verificationStatus: 'Advance Paid' },
      { amount: 1500, kind: 'final', verificationStatus: 'Fully Paid' },
    ],
  });
  assert.equal(fullSummary.remainingBalance, 0);
  assert.equal(fullSummary.recommendedStatus, 'Fully Paid');

  const disputedSummary = calculatePaymentSummary({
    agreedPrice: 2000,
    payments: [{ amount: 500, kind: 'advance', verificationStatus: 'Disputed' }],
  });
  assert.equal(disputedSummary.totalPaid, 0);
  assert.equal(disputedSummary.recommendedStatus, 'Disputed');

  const missingProof = validatePaymentEntryInput({
    amount: 500,
    kind: 'advance',
    verificationStatus: 'Advance Paid',
    transactionReference: '',
    evidenceUrl: '',
  });
  assert.equal(missingProof.valid, false);

  const withEvidence = validatePaymentEntryInput({
    amount: 500,
    kind: 'advance',
    verificationStatus: 'Fully Paid',
    transactionReference: '',
    evidenceUrl: 'payment-evidence/req-1/receipt.png',
  });
  assert.equal(withEvidence.valid, true);
});

test('public tracking sanitizer strips private PII, internal notes, payments, and unpublished/withdrawn quotations', () => {
  const recordWithPrivateExtras = {
    id: 'req-123',
    reference_code: 'NTR-CUS-7K9M2P',
    request_type: 'custom_project' as const,
    project_title: 'Enterprise SaaS Build',
    service_category: 'Full-Stack Web Development',
    specialist_name: null,
    current_status: 'Quotation Sent' as const,
    created_at: '2026-12-17T00:00:00.000Z',
    updated_at: '2026-12-17T01:00:00.000Z',
    budget_range: '$2,500 - $5,000',
    preferred_deadline: '2027-01-15',
    client_email: 'private-client@example.com',
    client_phone: '+8801999999999',
    priority: 'Urgent',
    is_archived: false,
    internal_notes: [{ note: 'VIP margin sensitive' }],
    payments: [{ amount: 500 }],
    tracking_secret_hash: 'secret-hash',
    quotation: {
      id: 'q-1',
      subtotal: 3000,
      total_amount: 2800,
      is_published: false,
    },
  };

  const sanitized = sanitizePublicTrackingResponse(recordWithPrivateExtras);
  const serialized = JSON.stringify(sanitized);
  assert.equal(serialized.includes('private-client@example.com'), false);
  assert.equal(serialized.includes('+8801999999999'), false);
  assert.equal(serialized.includes('VIP margin sensitive'), false);
  assert.equal(serialized.includes('secret-hash'), false);
  assert.equal(sanitized.quotation, null); // Unpublished quotation must stay hidden
  assert.equal(sanitized.specialistName, 'Auto-Assigned Department Lead');

  const withdrawnView = sanitizePublicTrackingResponse({
    ...recordWithPrivateExtras,
    quotation: {
      id: 'q-2',
      subtotal: 3000,
      total_amount: 2800,
      is_published: true,
      is_withdrawn: true,
    },
  });
  assert.equal(withdrawnView.quotation, null); // Withdrawn quotation must stay hidden
});

test('workflow statuses, transition reasons, priority levels, and review eligibility match production rules', () => {
  assert.equal(REQUEST_WORKFLOW_STATUSES.length, 12);
  assert.deepEqual([...PAYMENT_VERIFICATION_STATUSES], [
    'Unpaid',
    'Advance Paid',
    'Partially Paid',
    'Fully Paid',
    'Refunded',
    'Disputed',
  ]);
  assert.deepEqual([...REQUEST_PRIORITY_LEVELS], ['Low', 'Medium', 'High', 'Urgent']);
  assert.ok(COMMUNICATION_CHANNELS.includes('Meeting'));
  assert.ok(COMMUNICATION_CHANNELS.includes('Negotiation'));
  assert.ok(COMMUNICATION_CHANNELS.includes('Follow-up'));

  assert.equal(
    validateRequestStatusTransition({
      previousStatus: 'Under Review',
      nextStatus: 'Cancelled',
      reason: 'no',
    }).valid,
    false
  );
  assert.equal(
    validateRequestStatusTransition({
      previousStatus: 'Under Review',
      nextStatus: 'Rejected',
      reason: 'Project scope falls outside supported compliance boundary.',
    }).valid,
    true
  );

  assert.equal(isGuestRequestEligibleForReview('Completed', 'NTR-ORD-4X8P9Q'), true);
  assert.equal(isGuestRequestEligibleForReview(' completed ', 'NTR-ORD-4X8P9Q'), true);
  assert.equal(isGuestRequestEligibleForReview('In Progress', 'NTR-ORD-4X8P9Q'), false);
  assert.equal(isGuestRequestEligibleForReview('Completed', 'INVALID-REF'), false);
  assert.ok(
    computeSubmissionFingerprint({
      email: 'Test@Example.com',
      requestType: 'service_order',
      projectDescription: 'Build landing page',
    }).includes('test@example.com::service_order')
  );
});

test('public tracking sanitizer preserves Edge Function deliverable signed_url as camelCase signedUrl and hides internal paths', () => {
  const tracked = sanitizePublicTrackingResponse({
    id: 'req-edge-1',
    reference_code: 'NTR-ORD-9A2B3C',
    request_type: 'service_order',
    project_title: 'Brand Launch Site',
    current_status: 'Completed',
    created_at: '2026-12-20T00:00:00.000Z',
    updated_at: '2026-12-21T00:00:00.000Z',
    deliverables: [
      {
        id: 'file-1',
        file_name: 'final-handover.zip',
        file_size_bytes: 204800,
        mime_type: 'application/zip',
        signed_url: 'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/sign/private-attachments/deliverables/file-1?token=abc',
        created_at: '2026-12-21T00:00:00.000Z',
      },
      {
        id: 'file-2',
        file_name: 'release-notes.pdf',
        file_size_bytes: 10240,
        mime_type: 'application/pdf',
        signed_url: null,
        created_at: '2026-12-21T00:00:00.000Z',
      },
    ],
  });

  assert.equal(tracked.deliverables.length, 2);
  assert.equal(tracked.deliverables[0].fileName, 'final-handover.zip');
  assert.equal(
    tracked.deliverables[0].signedUrl,
    'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/sign/private-attachments/deliverables/file-1?token=abc'
  );
  assert.equal(tracked.deliverables[1].signedUrl, null);
  assert.equal(JSON.stringify(tracked).includes('storage_path'), false);
});

