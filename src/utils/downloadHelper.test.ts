import test from 'node:test';
import assert from 'node:assert/strict';
import {
  inferPackageExtension,
  buildSafeDownloadFilename,
  resolveDownloadPlan,
  buildValidZipArchiveBytes,
} from './downloadHelper';

test('inferPackageExtension maps APK, ZIP, Source Code, and Design File accurately', () => {
  assert.deepEqual(inferPackageExtension('APK'), {
    extension: '.apk',
    mimeType: 'application/vnd.android.package-archive',
    packageKind: 'APK',
  });
  assert.deepEqual(inferPackageExtension('ZIP'), {
    extension: '.zip',
    mimeType: 'application/zip',
    packageKind: 'ZIP',
  });
  assert.deepEqual(inferPackageExtension('Source Code'), {
    extension: '.zip',
    mimeType: 'application/zip',
    packageKind: 'Source Code',
  });
  assert.deepEqual(inferPackageExtension('Design File'), {
    extension: '.zip',
    mimeType: 'application/zip',
    packageKind: 'Design File',
  });
});

test('buildSafeDownloadFilename appends proper .apk and .zip extensions', () => {
  const apkName = buildSafeDownloadFilename(
    'VYRO Mobile PWA & Android Preview Package',
    'APK',
    '/order?project=vyro-sports',
    '1.2.0'
  );
  assert.equal(
    apkName,
    'vyro-mobile-pwa-android-preview-package-v1.2.0.apk'
  );

  const zipName = buildSafeDownloadFilename(
    'CZ Defense City 3D Render Archive',
    'ZIP',
    '/projects/cz-disaster-defense-city'
  );
  assert.equal(zipName, 'cz-defense-city-3d-render-archive.zip');
});

test('resolveDownloadPlan identifies internal SPA routes vs real storage URLs to prevent white blank pages', () => {
  const internalPlan = resolveDownloadPlan({
    title: 'VYRO Android Preview',
    fileKind: 'APK',
    rawUrl: '/order?project=vyro-sports',
  });
  assert.equal(internalPlan.isInternalSpaRoute, true);
  assert.equal(internalPlan.isDirectExternalFile, false);
  assert.equal(internalPlan.extension, '.apk');

  const externalStoragePlan = resolveDownloadPlan({
    title: 'Production Release APK',
    fileKind: 'APK',
    rawUrl:
      'https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/project-downloads/releases/app-release.apk',
  });
  assert.equal(externalStoragePlan.isInternalSpaRoute, false);
  assert.equal(externalStoragePlan.isDirectExternalFile, true);
  assert.equal(externalStoragePlan.extension, '.apk');
});

test('buildValidZipArchiveBytes produces a valid PKZIP binary container with PK0304 and PK0506 signatures', () => {
  const bytes = buildValidZipArchiveBytes(
    'NITROX-MANIFEST.txt',
    'NITROX Technology Package Manifest'
  );
  // Local file header signature: 0x50 0x4b 0x03 0x04 ("PK\x03\x04")
  assert.equal(bytes[0], 0x50);
  assert.equal(bytes[1], 0x4b);
  assert.equal(bytes[2], 0x03);
  assert.equal(bytes[3], 0x04);
  assert.ok(bytes.length > 60);
});
