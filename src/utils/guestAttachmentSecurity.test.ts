import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_GUEST_ATTACHMENT_BYTES,
  validateAttachmentMetadata,
  sanitizePublicTrackingResponse,
  computeSubmissionFingerprint,
} from './guestOrderSystem';
import { verifyFileMagicBytes, sanitizeStoragePathSegment } from './securityHardening';
import {
  uploadGuestReferenceAttachment,
  submitGuestClientRequest,
  getAdminPrivateFileSignedUrl,
} from '../lib/guestOrderService';

function makeMockFile(name: string, mimeType: string, bytes: Uint8Array, overrideSize?: number): File {
  const safeBytes = new Uint8Array(bytes);
  const file = new File([safeBytes], name, { type: mimeType });
  if (typeof overrideSize === 'number') {
    Object.defineProperty(file, 'size', { value: overrideSize });
  }
  return file;
}

test('valid attachment signatures pass metadata and magic-byte verification', () => {
  const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
  const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
  const jpgBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  const webpBytes = new Uint8Array([
    0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
  ]);
  const docxBytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);
  const txtBytes = new TextEncoder().encode('Project scope brief: clean requirements list.');

  assert.equal(
    validateAttachmentMetadata({ fileName: 'brief.pdf', mimeType: 'application/pdf', sizeBytes: 1024 }).valid,
    true
  );
  assert.equal(verifyFileMagicBytes(pdfBytes, 'pdf').valid, true);
  assert.equal(verifyFileMagicBytes(pngBytes, 'png').valid, true);
  assert.equal(verifyFileMagicBytes(jpgBytes, 'jpg').valid, true);
  assert.equal(verifyFileMagicBytes(webpBytes, 'webp').valid, true);
  assert.equal(verifyFileMagicBytes(docxBytes, 'docx').valid, true);
  assert.equal(verifyFileMagicBytes(txtBytes, 'txt').valid, true);
});

test('blocked dangerous extensions and MIME types are rejected', () => {
  const blocked = [
    { fileName: 'page.html', mimeType: 'text/html' },
    { fileName: 'vector.svg', mimeType: 'image/svg+xml' },
    { fileName: 'app.exe', mimeType: 'application/x-msdownload' },
    { fileName: 'script.js', mimeType: 'application/javascript' },
    { fileName: 'shell.sh', mimeType: 'application/x-sh' },
  ];

  for (const item of blocked) {
    const res = validateAttachmentMetadata({
      fileName: item.fileName,
      mimeType: item.mimeType,
      sizeBytes: 512,
    });
    assert.equal(res.valid, false, `Expected ${item.fileName} to be rejected`);
  }
});

test('spoofed binary headers (EXE, ELF, HTML/SVG disguised as safe formats) are rejected', async () => {
  const mzExeBytes = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]);
  const elfBytes = new Uint8Array([0x7f, 0x45, 0x4c, 0x46, 0x02, 0x01]);
  const htmlScriptBytes = new TextEncoder().encode('<!doctype html><script>alert(1)</script>');
  const svgScriptBytes = new TextEncoder().encode('<svg onload="alert(1)"></svg>');

  assert.equal(verifyFileMagicBytes(mzExeBytes, 'pdf').valid, false);
  assert.equal(verifyFileMagicBytes(elfBytes, 'png').valid, false);
  assert.equal(verifyFileMagicBytes(htmlScriptBytes, 'png').valid, false);

  const spoofedPdf = makeMockFile('invoice.pdf', 'application/pdf', mzExeBytes);
  const pdfUploadRes = await uploadGuestReferenceAttachment(spoofedPdf);
  assert.equal(pdfUploadRes.ok, false);
  if (!pdfUploadRes.ok) {
    assert.equal(pdfUploadRes.code, 'validation');
  }

  const spoofedTxtHtml = makeMockFile('notes.txt', 'text/plain', htmlScriptBytes);
  const txtHtmlRes = await uploadGuestReferenceAttachment(spoofedTxtHtml);
  assert.equal(txtHtmlRes.ok, false);
  if (!txtHtmlRes.ok) {
    assert.equal(txtHtmlRes.code, 'validation');
  }

  const spoofedTxtSvg = makeMockFile('notes.txt', 'text/plain', svgScriptBytes);
  const txtSvgRes = await uploadGuestReferenceAttachment(spoofedTxtSvg);
  assert.equal(txtSvgRes.ok, false);
  if (!txtSvgRes.ok) {
    assert.equal(txtSvgRes.code, 'validation');
  }
});

test('empty and oversized (> 10 MB) attachments are rejected before network calls', async () => {
  const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
  const emptyFile = makeMockFile('empty.pdf', 'application/pdf', new Uint8Array(0), 0);
  const emptyRes = await uploadGuestReferenceAttachment(emptyFile);
  assert.equal(emptyRes.ok, false);
  if (!emptyRes.ok) assert.equal(emptyRes.code, 'validation');

  const hugeFile = makeMockFile(
    'oversized.pdf',
    'application/pdf',
    pdfBytes,
    MAX_GUEST_ATTACHMENT_BYTES + 1024
  );
  const hugeRes = await uploadGuestReferenceAttachment(hugeFile);
  assert.equal(hugeRes.ok, false);
  if (!hugeRes.ok) assert.equal(hugeRes.code, 'validation');
});

test('path traversal filenames and private storage paths are blocked', async () => {
  assert.equal(
    validateAttachmentMetadata({
      fileName: '../../etc/passwd.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1024,
    }).valid,
    false
  );
  assert.equal(
    validateAttachmentMetadata({
      fileName: 'folder\\evil.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1024,
    }).valid,
    false
  );
  assert.equal(sanitizeStoragePathSegment('../../secret\\file?.pdf').includes('..'), false);

  const traversalSignRes = await getAdminPrivateFileSignedUrl('../private-secrets/key.pdf');
  assert.equal(traversalSignRes.ok, false);

  const rootSlashSignRes = await getAdminPrivateFileSignedUrl('/etc/passwd');
  assert.equal(rootSlashSignRes.ok, false);
});

test('uploadGuestReferenceAttachment uses signed upload flow without direct anon bucket upload', async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string }> = [];
  const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0x0a]);
  const validPdf = makeMockFile('architecture-brief.pdf', 'application/pdf', pdfBytes);

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    const method = (init?.method || 'GET').toUpperCase();
    calls.push({ url, method });

    if (url.endsWith('/api/guest/upload-url')) {
      return new Response(
        JSON.stringify({
          ok: true,
          bucket: 'private-attachments',
          storagePath: 'guest-requests/2026-12-22/uuid-architecture-brief.pdf',
          signedUrl: 'https://storage.example.test/signed-put',
          fileName: 'architecture-brief.pdf',
          mimeType: 'application/pdf',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url === 'https://storage.example.test/signed-put') {
      assert.equal(method, 'PUT');
      return new Response('', { status: 200 });
    }
    if (url.endsWith('/api/guest/upload-verify')) {
      return new Response(
        JSON.stringify({
          ok: true,
          bucket: 'private-attachments',
          storagePath: 'guest-requests/2026-12-22/uuid-architecture-brief.pdf',
          fileName: 'architecture-brief.pdf',
          mimeType: 'application/pdf',
          fileSizeBytes: pdfBytes.length,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(JSON.stringify({ ok: false }), { status: 404 });
  }) as typeof fetch;

  try {
    const res = await uploadGuestReferenceAttachment(validPdf);
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.attachment.bucket, 'private-attachments');
      assert.ok(res.attachment.storagePath.startsWith('guest-requests/'));
      assert.equal(res.attachment.fileSizeBytes, pdfBytes.length);
    }
    assert.equal(calls.some((c) => c.url.endsWith('/api/guest/upload-url')), true);
    assert.equal(calls.some((c) => c.url === 'https://storage.example.test/signed-put'), true);
    assert.equal(calls.some((c) => c.url.endsWith('/api/guest/upload-verify')), true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('uploadGuestReferenceAttachment surfaces rate limits and verification failures cleanly', async () => {
  const originalFetch = globalThis.fetch;
  const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
  const validPdf = makeMockFile('scope.pdf', 'application/pdf', pdfBytes);

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input.toString();
    if (url.endsWith('/api/guest/upload-url')) {
      return new Response(
        JSON.stringify({ ok: false, error: 'Too many upload requests. Please wait.' }),
        { status: 429, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(JSON.stringify({ ok: false }), { status: 404 });
  }) as typeof fetch;

  try {
    const rlRes = await uploadGuestReferenceAttachment(validPdf);
    assert.equal(rlRes.ok, false);
    if (!rlRes.ok) {
      assert.equal(rlRes.code, 'rate_limit');
    }
  } finally {
    globalThis.fetch = originalFetch;
  }

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input.toString();
    if (url.endsWith('/api/guest/upload-url')) {
      return new Response(
        JSON.stringify({
          ok: true,
          bucket: 'private-attachments',
          storagePath: 'guest-requests/2026-12-22/uuid-scope.pdf',
          signedUrl: 'https://storage.example.test/signed-put',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url === 'https://storage.example.test/signed-put') {
      return new Response('', { status: 200 });
    }
    if (url.endsWith('/api/guest/upload-verify')) {
      return new Response(
        JSON.stringify({ ok: false, error: 'Uploaded binary rejected during verification.' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(JSON.stringify({ ok: false }), { status: 404 });
  }) as typeof fetch;

  try {
    const verifyFailRes = await uploadGuestReferenceAttachment(validPdf);
    assert.equal(verifyFailRes.ok, false);
    if (!verifyFailRes.ok) {
      assert.equal(verifyFailRes.code, 'upload_failed');
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('uploadGuestReferenceAttachment + submitGuestClientRequest handle multiple permitted files (PDF, JPG, PNG) and attachment-free orders', async () => {
  const originalFetch = globalThis.fetch;
  const capturedPayloads: Array<{ attachments?: Array<{ storagePath: string; fileName: string }> }> = [];
  let signedCount = 0;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    if (url.endsWith('/api/guest/upload-url')) {
      signedCount += 1;
      const body = JSON.parse(String(init?.body || '{}')) as { fileName: string; mimeType: string };
      return new Response(
        JSON.stringify({
          ok: true,
          bucket: 'private-attachments',
          storagePath: `guest-requests/2026-12-22/uuid-${signedCount}-${body.fileName}`,
          signedUrl: `https://storage.example.test/signed-put-${signedCount}`,
          fileName: body.fileName,
          mimeType: body.mimeType,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url.startsWith('https://storage.example.test/signed-put-')) {
      return new Response('', { status: 200 });
    }
    if (url.endsWith('/api/guest/upload-verify')) {
      const body = JSON.parse(String(init?.body || '{}')) as {
        storagePath: string;
        fileName: string;
        mimeType: string;
      };
      return new Response(
        JSON.stringify({
          ok: true,
          bucket: 'private-attachments',
          storagePath: body.storagePath,
          fileName: body.fileName,
          mimeType: body.mimeType,
          fileSizeBytes: 1024,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url.endsWith('/api/guest/submit')) {
      capturedPayloads.push(
        JSON.parse(String(init?.body || '{}')) as {
          attachments?: Array<{ storagePath: string; fileName: string }>;
        }
      );
      return new Response(
        JSON.stringify({
          ok: true,
          id: 'req-001',
          referenceCode: 'NTR-ORD-ABC123',
          trackingSecret: 'ntx_SECRETTOKEN12345678',
          requestType: 'service_order',
          currentStatus: 'New Request',
          emailNotificationStatus: 'not_configured',
          createdAt: '2026-12-22T10:00:00.000Z',
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(JSON.stringify({ ok: false }), { status: 404 });
  }) as typeof fetch;

  try {
    const pdfFile = makeMockFile(
      'brief.pdf',
      'application/pdf',
      new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37])
    );
    const pngFile = makeMockFile(
      'wireframe.png',
      'image/png',
      new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])
    );
    const jpgFile = makeMockFile(
      'mockup.jpg',
      'image/jpeg',
      new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])
    );

    const uploadedList = [];
    for (const f of [pdfFile, pngFile, jpgFile]) {
      const up = await uploadGuestReferenceAttachment(f);
      assert.equal(up.ok, true);
      if (up.ok) uploadedList.push(up.attachment);
    }
    assert.equal(uploadedList.length, 3);

    const withAttachments = await submitGuestClientRequest(
      {
        fullName: 'Nadia Rahman',
        email: 'nadia@client.org',
        phone: '+8801711223344',
        requestType: 'service_order',
        projectDescription: 'Build a custom analytics portal with secure document vault.',
        contactPreference: 'Email',
      },
      uploadedList
    );

    assert.equal(withAttachments.ok, true);
    if (withAttachments.ok) {
      assert.equal(withAttachments.referenceCode, 'NTR-ORD-ABC123');
    }
    assert.equal(Array.isArray(capturedPayloads[0]?.attachments), true);
    assert.equal(capturedPayloads[0]?.attachments?.length, 3);

    const withoutAttachment = await submitGuestClientRequest({
      fullName: 'Nadia Rahman',
      email: 'nadia@client.org',
      phone: '+8801711223344',
      requestType: 'service_order',
      projectDescription: 'Build a custom analytics portal without an optional attachment.',
      contactPreference: 'Email',
    });
    assert.equal(withoutAttachment.ok, true);
    assert.equal(capturedPayloads[1]?.attachments?.length, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('public tracking sanitizer hides unpublished deliverables and internal data while fingerprint normalizes duplicates', () => {
  const fp1 = computeSubmissionFingerprint({
    email: ' Client@Example.COM ',
    requestType: 'service_order',
    projectTitle: 'Web Portal',
    projectDescription: 'Build portal with role security',
  });
  const fp2 = computeSubmissionFingerprint({
    email: 'client@example.com',
    requestType: 'service_order',
    projectTitle: 'Web Portal',
    projectDescription: 'Build   portal with role security',
  });
  assert.equal(fp1, fp2);

  const extraRecord = {
    id: 'req-99',
    reference_code: 'NTR-ORD-998877',
    request_type: 'service_order' as const,
    project_title: 'Secure Web App',
    service_category: 'Web Development',
    specialist_name: null,
    current_status: 'Under Review' as const,
    created_at: '2026-12-22T00:00:00.000Z',
    updated_at: '2026-12-22T01:00:00.000Z',
    tracking_secret_hash: 'hidden_hash',
    tracking_secret_salt: 'hidden_salt',
    internal_notes: [{ note: 'Internal margin details' }],
    files: [
      {
        id: 'f-1',
        file_name: 'client-brief.pdf',
        file_kind: 'client_attachment',
        is_published_to_client: false,
      },
    ],
    deliverables: [
      {
        id: 'f-2',
        file_name: 'wireframe-v1.pdf',
        file_size_bytes: 4096,
        mime_type: 'application/pdf',
        signed_url: 'https://storage.example.test/wireframe',
        created_at: '2026-12-22T01:00:00.000Z',
      },
    ],
  };

  const sanitized = sanitizePublicTrackingResponse(extraRecord);

  const serialized = JSON.stringify(sanitized);
  assert.equal(serialized.includes('hidden_hash'), false);
  assert.equal(serialized.includes('hidden_salt'), false);
  assert.equal(serialized.includes('Internal margin details'), false);
  assert.equal(serialized.includes('client-brief.pdf'), false);
  assert.equal(sanitized.deliverables.length, 1);
  assert.equal(sanitized.deliverables[0]?.fileName, 'wireframe-v1.pdf');
});
