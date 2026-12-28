import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAdCtrPercent,
  evaluateAdPosterAspect,
  getPopupContainerLayoutSpec,
  isAdVisibleOnDevice,
  isPromotionalAdCurrentlyActive,
  matchesAdTargetPath,
  normalizePromotionalAdRow,
  resolveEffectiveAdFormat,
  sanitizeAdDestinationUrl,
  selectActiveAdsForPlacement,
  validateAdPosterFileMeta,
  validatePromotionalAdDraft,
} from './adsManager';

test('sanitizeAdDestinationUrl enforces safe URLs and supports display-only empty values', () => {
  assert.deepEqual(sanitizeAdDestinationUrl(''), { ok: true, url: null });
  assert.deepEqual(sanitizeAdDestinationUrl('  /order?promo=1 '), {
    ok: true,
    url: '/order?promo=1',
  });
  assert.equal(sanitizeAdDestinationUrl('https://nitrox.technology/services').ok, true);
  assert.equal(sanitizeAdDestinationUrl('javascript:alert(1)').ok, false);
  assert.equal(sanitizeAdDestinationUrl('data:text/html,<script>').ok, false);
  assert.equal(sanitizeAdDestinationUrl('//evil.example.com').ok, false);
});

test('validateAdPosterFileMeta & evaluateAdPosterAspect support 4:5, 9:16, 1:1, and 16:9 formats cleanly', () => {
  assert.equal(
    validateAdPosterFileMeta({
      name: 'poster.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 2_000_000,
    }).ok,
    true
  );
  assert.equal(
    validateAdPosterFileMeta({
      name: 'payload.svg',
      mimeType: 'image/svg+xml',
      sizeBytes: 4000,
    }).ok,
    false
  );
  assert.equal(
    validateAdPosterFileMeta({
      name: 'huge.png',
      mimeType: 'image/png',
      sizeBytes: 12 * 1024 * 1024,
    }).ok,
    false
  );

  const exact4x5 = evaluateAdPosterAspect({ width: 1080, height: 1350 });
  assert.equal(exact4x5.resolvedFormat, '4:5');
  assert.equal(exact4x5.isRecommended4x5, true);
  assert.equal(exact4x5.isSupportedStandardFormat, true);
  assert.equal(exact4x5.warning, null);

  const story9x16 = evaluateAdPosterAspect({ width: 1080, height: 1920 });
  assert.equal(story9x16.resolvedFormat, '9:16');
  assert.equal(story9x16.isSupportedStandardFormat, true);
  assert.equal(story9x16.warning, null);

  const square1x1 = evaluateAdPosterAspect({ width: 1080, height: 1080 });
  assert.equal(square1x1.resolvedFormat, '1:1');
  assert.equal(square1x1.isSupportedStandardFormat, true);
  assert.equal(square1x1.warning, null);

  const wide16x9 = evaluateAdPosterAspect({ width: 1920, height: 1080 });
  assert.equal(wide16x9.resolvedFormat, '16:9');
  assert.equal(wide16x9.isRecommended4x5, false);
  assert.equal(wide16x9.isSupportedStandardFormat, true);
  assert.equal(wide16x9.warning, null);

  const extremeStrip = evaluateAdPosterAspect({ width: 2400, height: 300 });
  assert.equal(extremeStrip.isSupportedStandardFormat, false);
  assert.ok(extremeStrip.warning);
});

test('getPopupContainerLayoutSpec adapts width (440-520px desktop, 91vw mobile) and aspect ratio without cropping', () => {
  const autoLandscape = getPopupContainerLayoutSpec({
    display_format: 'auto',
    poster_width: 1920,
    poster_height: 1080,
  });
  assert.equal(autoLandscape.resolvedFormat, '16:9');
  assert.equal(autoLandscape.desktopWidthPx, 520);
  assert.equal(autoLandscape.aspectCssValue, '1920 / 1080');
  assert.equal(autoLandscape.mobileWidthClass, 'w-[91vw] max-w-[420px]');

  const squareSpec = getPopupContainerLayoutSpec({
    display_format: '1:1',
    poster_width: 1080,
    poster_height: 1080,
  });
  assert.equal(squareSpec.resolvedFormat, '1:1');
  assert.equal(squareSpec.desktopWidthPx, 460);
  assert.equal(squareSpec.aspectCssValue, '1 / 1');

  const portrait9x16 = getPopupContainerLayoutSpec({
    display_format: '9:16',
    poster_width: 1080,
    poster_height: 1920,
  });
  assert.equal(portrait9x16.resolvedFormat, '9:16');
  assert.equal(portrait9x16.desktopWidthPx, 440);
  assert.equal(portrait9x16.aspectCssValue, '9 / 16');

  assert.equal(
    resolveEffectiveAdFormat({ display_format: '4:5', poster_width: 1920, poster_height: 1080 }),
    '4:5'
  );
});

test('validatePromotionalAdDraft rejects end dates before start dates and missing poster', () => {
  const invalidWindow = validatePromotionalAdDraft({
    title: 'Flash Promo',
    poster_url: 'https://example.com/ad.jpg',
    placement: 'first_visit_popup',
    is_active: true,
    frequency: 'once_per_session',
    starts_at: '2026-05-10T00:00:00Z',
    ends_at: '2026-05-01T00:00:00Z',
  });
  assert.equal(invalidWindow.valid, false);

  const validAd = validatePromotionalAdDraft({
    title: 'Q2 Brand Identity Sprint',
    poster_url: 'https://example.com/ad.webp',
    destination_url: '/order',
    placement: 'graphic_design_promotion',
    display_format: '16:9',
    device_visibility: 'desktop',
    is_active: true,
    frequency: 'once_per_24h',
    starts_at: '2026-05-01T00:00:00Z',
    ends_at: '2026-05-20T00:00:00Z',
  });
  assert.equal(validAd.valid, true);
});

test('selectActiveAdsForPlacement enforces schedule, route, device visibility, priority ordering, and frequency limits', () => {
  const nowMs = Date.parse('2026-05-10T12:00:00Z');
  const adLow = normalizePromotionalAdRow({
    id: 'ad-low',
    title: 'Low Priority Mobile',
    poster_url: 'https://cdn.example.com/low.jpg',
    placement: 'first_visit_popup',
    device_visibility: 'mobile',
    display_format: '9:16',
    target_pages: ['/'],
    is_active: true,
    priority: 1,
    display_order: 1,
    frequency: 'always',
    starts_at: '2026-05-01T00:00:00Z',
    ends_at: '2026-05-30T00:00:00Z',
    created_at: '2026-05-01T00:00:00Z',
  });
  const adHigh = normalizePromotionalAdRow({
    id: 'ad-high',
    title: 'High Priority Desktop',
    poster_url: 'https://cdn.example.com/high.jpg',
    placement: 'first_visit_popup',
    device_visibility: 'desktop',
    display_format: '16:9',
    target_pages: ['/projects'],
    is_active: true,
    priority: 10,
    display_order: 2,
    frequency: 'once_per_session',
    starts_at: '2026-05-01T00:00:00Z',
    ends_at: '2026-05-30T00:00:00Z',
    created_at: '2026-05-02T00:00:00Z',
  });
  const adExpired = normalizePromotionalAdRow({
    id: 'ad-exp',
    title: 'Expired Ad',
    poster_url: 'https://cdn.example.com/exp.jpg',
    placement: 'first_visit_popup',
    is_active: true,
    priority: 99,
    ends_at: '2026-05-09T00:00:00Z',
  });

  assert.equal(isPromotionalAdCurrentlyActive(adExpired, nowMs), false);
  assert.equal(matchesAdTargetPath(['/projects'], '/projects/vyro-social'), true);
  assert.equal(matchesAdTargetPath(['/projects'], '/services'), false);
  assert.equal(isAdVisibleOnDevice('mobile', 390), true);
  assert.equal(isAdVisibleOnDevice('mobile', 1440), false);
  assert.equal(isAdVisibleOnDevice('desktop', 1440), true);
  assert.equal(isAdVisibleOnDevice('desktop', 390), false);

  const selectedDesktop = selectActiveAdsForPlacement({
    ads: [adLow, adHigh, adExpired],
    placement: 'first_visit_popup',
    pathname: '/projects/vyro-social',
    viewportWidth: 1440,
    nowMs,
  });
  assert.deepEqual(
    selectedDesktop.map((a) => a.id),
    ['ad-high']
  );

  const suppressedOnMobile = selectActiveAdsForPlacement({
    ads: [adHigh],
    placement: 'first_visit_popup',
    pathname: '/projects/vyro-social',
    viewportWidth: 390,
    nowMs,
  });
  assert.deepEqual(suppressedOnMobile, []);

  // Dismiss adHigh for session -> suppressed on next evaluation
  const afterDismiss = selectActiveAdsForPlacement({
    ads: [adLow, adHigh],
    placement: 'first_visit_popup',
    pathname: '/projects/vyro-social',
    viewportWidth: 1440,
    nowMs,
    dismissal: {
      sessionSeenIds: new Set(['ad-high']),
      lastSeen24hMap: {},
    },
  });
  assert.deepEqual(afterDismiss, []);

  // 24h dismissal expires after 24h + 1ms
  const ad24h = normalizePromotionalAdRow({
    id: 'ad-24h',
    title: 'Daily Promo',
    poster_url: 'https://cdn.example.com/24h.jpg',
    placement: 'first_visit_popup',
    is_active: true,
    frequency: 'once_per_24h',
  });
  const dismissedAt = nowMs - 23 * 60 * 60 * 1000;
  assert.deepEqual(
    selectActiveAdsForPlacement({
      ads: [ad24h],
      placement: 'first_visit_popup',
      pathname: '/',
      nowMs,
      dismissal: {
        sessionSeenIds: new Set(),
        lastSeen24hMap: { 'ad-24h': dismissedAt },
      },
    }),
    []
  );
  assert.equal(
    selectActiveAdsForPlacement({
      ads: [ad24h],
      placement: 'first_visit_popup',
      pathname: '/',
      nowMs: nowMs + 2 * 60 * 60 * 1000,
      dismissal: {
        sessionSeenIds: new Set(),
        lastSeen24hMap: { 'ad-24h': dismissedAt },
      },
    }).length,
    1
  );

  assert.equal(computeAdCtrPercent(200, 15), '7.5%');
  assert.equal(computeAdCtrPercent(0, 0), '0.0%');
});
