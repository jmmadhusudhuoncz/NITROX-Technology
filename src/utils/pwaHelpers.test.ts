import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isProtectedOrAdminPath,
  requireOnlineForAction,
  sanitizeOfflineOrderDraft,
  shouldServiceWorkerBypassUrl,
} from './pwaHelpers';

test('shouldServiceWorkerBypassUrl strictly isolates admin, API, signed URLs, and private-attachments', () => {
  assert.equal(shouldServiceWorkerBypassUrl('/admin', 'GET'), true);
  assert.equal(shouldServiceWorkerBypassUrl('/studio/orders_manager', 'GET'), true);
  assert.equal(shouldServiceWorkerBypassUrl('/api/admin/login', 'POST'), true);
  assert.equal(
    shouldServiceWorkerBypassUrl(
      'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/sign/private-attachments/abc.pdf',
      'GET'
    ),
    true
  );
  assert.equal(
    shouldServiceWorkerBypassUrl(
      'https://yoazcgwmbxsswtsyuhug.supabase.co/functions/v1/guest-upload-url',
      'GET'
    ),
    true
  );
  assert.equal(
    shouldServiceWorkerBypassUrl('https://nitrox.technology/assets/main-abc123.js', 'GET'),
    false
  );
  assert.equal(
    shouldServiceWorkerBypassUrl('https://nitrox.technology/projects/vyro-social', 'GET'),
    false
  );
});

test('isProtectedOrAdminPath & requireOnlineForAction guard sensitive flows', () => {
  assert.equal(isProtectedOrAdminPath('/admin/super-admin'), true);
  assert.equal(isProtectedOrAdminPath('/studio'), true);
  assert.equal(isProtectedOrAdminPath('/projects/vyro-social'), false);

  const offlineRes = requireOnlineForAction(false, 'submit your service order');
  assert.equal(offlineRes.allowed, false);

  const onlineRes = requireOnlineForAction(true, 'submit your service order');
  assert.equal(onlineRes.allowed, true);
});

test('sanitizeOfflineOrderDraft strips unsafe fields and files cleanly', () => {
  const draft = sanitizeOfflineOrderDraft({
    clientName: 'Rockey Dev',
    clientEmail: 'rockey@example.com',
    trackingSecret: 'SECRET-DO-NOT-STORE',
    adminToken: 'JWT-DO-NOT-STORE',
    referenceFiles: [{ name: 'secret.pdf' }],
    projectDetails: 'Build a custom WebGL dashboard.',
  });

  assert.equal(draft.clientName, 'Rockey Dev');
  assert.equal('trackingSecret' in draft, false);
  assert.equal('adminToken' in draft, false);
  assert.equal('referenceFiles' in draft, false);
});
