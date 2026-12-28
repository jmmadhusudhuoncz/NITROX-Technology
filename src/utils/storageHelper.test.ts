import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WEBSITE_MEDIA_BUCKET,
  buildCandidateBucketList,
  normalizeBucketId,
  resolveWebsiteMediaUrl,
  extractStorageTarget,
  sanitizeStorageFileName,
  validateUploadFileSecurity,
} from './storageHelper';
import {
  normalizeRowFromLiveDb,
  buildAdaptivePayloads,
} from './schemaAdapter';

test('buildCandidateBucketList places website-media first and normalizes legacy non-existent bucket IDs', () => {
  const candidates = buildCandidateBucketList('website-media', false);
  assert.equal(candidates[0], WEBSITE_MEDIA_BUCKET);
  assert.ok(candidates.includes('public-assets'));
  assert.ok(candidates.includes('project-assets'));
  assert.ok(candidates.includes('design-library'));
  assert.ok(!candidates.includes('site-videos'));
  assert.ok(!candidates.includes('project-covers'));
  assert.ok(!candidates.includes('technology-icons'));
  assert.ok(!candidates.includes('certificates'));

  // Even when a legacy bucket ID is passed, it normalizes to website-media
  assert.equal(normalizeBucketId('site-videos', false), 'website-media');
  assert.equal(normalizeBucketId('project-covers', false), 'website-media');
  assert.equal(normalizeBucketId('technology-icons', false), 'website-media');
  assert.equal(normalizeBucketId('certificates', false), 'website-media');

  const legacyCandidates = buildCandidateBucketList('site-videos', false);
  assert.equal(legacyCandidates[0], 'website-media');

  const privateCandidates = buildCandidateBucketList('private-attachments', true);
  assert.equal(privateCandidates[0], 'private-attachments');
  assert.ok(privateCandidates.includes('enquiry-attachments'));
  assert.ok(!privateCandidates.includes('website-media'));
  assert.equal(normalizeBucketId('website-media', true), 'private-attachments');
});

test('resolveWebsiteMediaUrl rewrites legacy bucket URLs and resolves relative storage paths to website-media', () => {
  assert.equal(resolveWebsiteMediaUrl('/assets/projects/cover.jpg'), '/assets/projects/cover.jpg');
  assert.equal(
    resolveWebsiteMediaUrl(
      'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/site-videos/videos/intro.mp4'
    ),
    'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/website-media/videos/intro.mp4'
  );
  assert.equal(
    resolveWebsiteMediaUrl('projects/173000_cover.png'),
    'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/website-media/projects/173000_cover.png'
  );
  assert.equal(
    resolveWebsiteMediaUrl('website-media/team/madhu.png'),
    'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/website-media/team/madhu.png'
  );
});

test('extractStorageTarget extracts bucket and objectPath for deletion and replacement cleanup', () => {
  const fromUrl = extractStorageTarget(
    'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/website-media/projects/173000_demo.png'
  );
  assert.deepEqual(fromUrl, {
    bucket: 'website-media',
    objectPath: 'projects/173000_demo.png',
  });

  const fromLegacyPair = extractStorageTarget('project-covers', 'projects/173000_demo.png');
  assert.deepEqual(fromLegacyPair, {
    bucket: 'website-media',
    objectPath: 'projects/173000_demo.png',
  });

  assert.equal(extractStorageTarget('/assets/local.png'), null);
  assert.equal(extractStorageTarget('data:image/png;base64,AAAA'), null);
});

test('sanitizeStorageFileName strips unsafe characters from upload filenames', () => {
  assert.equal(
    sanitizeStorageFileName('My Project Cover (Final) #1.PNG'),
    'My_Project_Cover_Final_1.PNG'
  );
  assert.equal(sanitizeStorageFileName(''), 'asset');
});

test('normalizeRowFromLiveDb maps live Supabase columns to frontend fields across tables', () => {
  const rawService = normalizeRowFromLiveDb('services', {
    id: 'svc-1',
    title: 'Full-Stack Web Development',
    short_description: 'React & Supabase engineering',
    full_description: 'Detailed overview',
  });
  assert.equal(rawService.name, 'Full-Stack Web Development');
  assert.equal(rawService.detailed_description, 'Detailed overview');

  const rawNav = normalizeRowFromLiveDb('navigation_items', {
    id: 'nav-1',
    label: 'Projects',
    url: '/projects',
  });
  assert.equal(rawNav.href, '/projects');

  const rawTestimonial = normalizeRowFromLiveDb('testimonials', {
    id: 't-1',
    client_name: 'Alex Morgan',
    client_role: 'CTO',
    message: 'Outstanding engineering quality.',
  });
  assert.equal(rawTestimonial.author_name, 'Alex Morgan');
  assert.equal(rawTestimonial.author_role, 'CTO');
  assert.equal(rawTestimonial.quote, 'Outstanding engineering quality.');
});

test('buildAdaptivePayloads produces extended and live-DB-safe fallback payloads', () => {
  const servicePayloads = buildAdaptivePayloads('services', {
    name: '3D Game UI Design',
    slug: '3d-game-ui-design',
    tagline: 'Immersive HUDs',
    short_description: 'Short summary',
    detailed_description: 'Long overview',
    display_order: 2,
    is_published: true,
  });

  assert.ok(servicePayloads.extendedPayload);
  assert.ok(servicePayloads.liveCorePayload);
  assert.equal(servicePayloads.liveCorePayload.title, '3D Game UI Design');
  assert.equal(servicePayloads.liveCorePayload.full_description, 'Long overview');
});

test('validateUploadFileSecurity blocks dangerous script/executable files and path traversal, and isolates private buckets', () => {
  assert.equal(validateUploadFileSecurity('payload.html', 'text/html').valid, false);
  assert.equal(validateUploadFileSecurity('exploit.js', 'application/javascript').valid, false);
  assert.equal(validateUploadFileSecurity('shell.php', 'application/x-httpd-php').valid, false);
  assert.equal(validateUploadFileSecurity('malware.exe', 'application/x-msdownload').valid, false);
  assert.equal(validateUploadFileSecurity('disguised.png', 'text/html').valid, false);
  assert.equal(validateUploadFileSecurity('../escape.png', 'image/png').valid, false);
  assert.equal(validateUploadFileSecurity('/leading/slash.pdf', 'application/pdf').valid, false);
  assert.equal(validateUploadFileSecurity('nested\\win.png', 'image/png').valid, false);
  assert.equal(validateUploadFileSecurity('vector.svg', 'image/svg+xml', true).valid, false);

  assert.equal(validateUploadFileSecurity('project-cover.webp', 'image/webp').valid, true);
  assert.equal(validateUploadFileSecurity('formulax-release.apk', 'application/vnd.android.package-archive').valid, true);
  assert.equal(validateUploadFileSecurity('brief.pdf', 'application/pdf').valid, true);
  assert.equal(validateUploadFileSecurity('brief.pdf', 'application/pdf', true).valid, true);
  assert.equal(validateUploadFileSecurity('deliverables.zip', 'application/zip').valid, true);
});
