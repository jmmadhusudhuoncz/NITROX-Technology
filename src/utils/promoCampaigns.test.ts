import test from 'node:test';
import assert from 'node:assert/strict';
import {
  autoDeactivateExpiredCampaignsList,
  calculateSecureCampaignDiscount,
  computeCountdownParts,
  filterActivePublishedCampaigns,
  formatDiscountBadgeLabel,
  formatPromoMarqueeSegment,
  getCampaignLifecycleState,
  getPrimaryCountdownCampaign,
  normalizeCampaignRow,
  parseStartingPriceAmount,
  resolveCampaignTargetUrls,
  resolveOfferPricingDisplay,
  validateCampaignDraft,
} from './promoCampaigns';
import type { Project, PromotionalCampaign, Service } from '../types/database';

const NOW = Date.parse('2026-12-13T12:00:00.000Z');
const ONE_HOUR = 60 * 60 * 1000;
const ONE_DAY = 24 * ONE_HOUR;

function makeCampaign(overrides: Partial<PromotionalCampaign> = {}): PromotionalCampaign {
  return {
    id: 'camp-1',
    title: 'Q4 Launch Offer',
    announcement_text: 'Save 25% on Full-Stack Web & 3D Architecture Builds',
    description: 'Limited-time agency sprint discount.',
    discount_type: 'percentage',
    discount_value: 25,
    currency: 'USD',
    applicable_service_ids: ['srv-fullstack'],
    applicable_project_ids: [],
    banner_image_url: null,
    start_date: new Date(NOW - ONE_DAY).toISOString(),
    end_date: new Date(NOW + 2 * ONE_DAY + 3 * ONE_HOUR + 15 * 60 * 1000 + 42 * 1000).toISOString(),
    status: 'published',
    is_active: true,
    display_order: 1,
    created_at: new Date(NOW - 2 * ONE_DAY).toISOString(),
    updated_at: new Date(NOW - ONE_HOUR).toISOString(),
    ...overrides,
  };
}

test('computeCountdownParts accurately splits days, hours, minutes, seconds and stops on expiration', () => {
  const c = makeCampaign();
  const parts = computeCountdownParts(c.end_date, NOW);
  assert.equal(parts.isExpired, false);
  assert.equal(parts.days, 2);
  assert.equal(parts.hours, 3);
  assert.equal(parts.minutes, 15);
  assert.equal(parts.seconds, 42);

  const atExpiry = computeCountdownParts(c.end_date, Date.parse(c.end_date));
  assert.equal(atExpiry.isExpired, true);
  assert.equal(atExpiry.days, 0);
  assert.equal(atExpiry.hours, 0);
  assert.equal(atExpiry.minutes, 0);
  assert.equal(atExpiry.seconds, 0);
  assert.equal(atExpiry.totalMs, 0);
});

test('filterActivePublishedCampaigns excludes draft, inactive, future-scheduled, and expired offers', () => {
  const activeLate = makeCampaign({ id: 'a2', display_order: 2, end_date: new Date(NOW + 5 * ONE_DAY).toISOString() });
  const activeEarly = makeCampaign({ id: 'a1', display_order: 1, end_date: new Date(NOW + ONE_DAY).toISOString() });
  const expired = makeCampaign({ id: 'exp', end_date: new Date(NOW - 1000).toISOString() });
  const draft = makeCampaign({ id: 'drf', status: 'draft', is_active: false });
  const inactive = makeCampaign({ id: 'inact', status: 'published', is_active: false });
  const scheduled = makeCampaign({ id: 'sched', start_date: new Date(NOW + ONE_HOUR).toISOString() });

  const live = filterActivePublishedCampaigns(
    [activeLate, expired, draft, inactive, scheduled, activeEarly],
    NOW
  );
  assert.deepEqual(
    live.map((c) => c.id),
    ['a1', 'a2']
  );

  assert.equal(getCampaignLifecycleState(expired, NOW), 'expired');
  assert.equal(getCampaignLifecycleState(scheduled, NOW), 'scheduled');
  assert.equal(getCampaignLifecycleState(draft, NOW), 'draft');
  assert.equal(getCampaignLifecycleState(inactive, NOW), 'inactive');
  assert.equal(getPrimaryCountdownCampaign(live, NOW)?.id, 'a1');
});

test('autoDeactivateExpiredCampaignsList marks expired active rows as expired + inactive', () => {
  const active = makeCampaign({ id: 'still-live' });
  const justExpired = makeCampaign({
    id: 'just-expired',
    end_date: new Date(NOW - 500).toISOString(),
    status: 'published',
    is_active: true,
  });

  const { updated, expiredIds } = autoDeactivateExpiredCampaignsList(
    [active, justExpired],
    NOW
  );
  assert.deepEqual(expiredIds, ['just-expired']);
  const expiredRow = updated.find((c) => c.id === 'just-expired');
  assert.equal(expiredRow?.status, 'expired');
  assert.equal(expiredRow?.is_active, false);
  assert.equal(updated.find((c) => c.id === 'still-live')?.is_active, true);
});

test('calculateSecureCampaignDiscount validates active window, target scope, percentage & fixed caps', () => {
  const pctOffer = makeCampaign({
    id: 'pct-20',
    discount_type: 'percentage',
    discount_value: 20,
    applicable_service_ids: ['srv-fullstack'],
  });

  const okPct = calculateSecureCampaignDiscount({
    campaign: pctOffer,
    baseAmount: 1500,
    serviceId: 'srv-fullstack',
    serverNowMs: NOW,
  });
  assert.equal(okPct.valid, true);
  assert.equal(okPct.discountAmount, 300);
  assert.equal(okPct.finalAmount, 1200);
  assert.equal(okPct.savingsLabel, '20% OFF');

  // Wrong service must be rejected
  const wrongService = calculateSecureCampaignDiscount({
    campaign: pctOffer,
    baseAmount: 1500,
    serviceId: 'srv-seo',
    serverNowMs: NOW,
  });
  assert.equal(wrongService.valid, false);
  assert.equal(wrongService.discountAmount, 0);
  assert.equal(wrongService.finalAmount, 1500);

  // Fixed discount must never exceed baseAmount (finalAmount clamped >= 0)
  const fixedOffer = makeCampaign({
    id: 'fix-500',
    discount_type: 'fixed',
    discount_value: 500,
    applicable_service_ids: [],
    applicable_project_ids: [],
  });
  const cappedFixed = calculateSecureCampaignDiscount({
    campaign: fixedOffer,
    baseAmount: 350,
    serverNowMs: NOW,
  });
  assert.equal(cappedFixed.valid, true);
  assert.equal(cappedFixed.discountAmount, 350);
  assert.equal(cappedFixed.finalAmount, 0);
  assert.equal(formatDiscountBadgeLabel(fixedOffer), '$500 OFF');

  // Expired offer must NEVER produce a discount
  const expiredOffer = makeCampaign({
    end_date: new Date(NOW - 1000).toISOString(),
  });
  const rejectedExpired = calculateSecureCampaignDiscount({
    campaign: expiredOffer,
    baseAmount: 1000,
    serviceId: 'srv-fullstack',
    serverNowMs: NOW,
  });
  assert.equal(rejectedExpired.valid, false);
  assert.equal(rejectedExpired.discountAmount, 0);
  assert.equal(rejectedExpired.finalAmount, 1000);
});

test('validateCampaignDraft rejects invalid date ranges, >95% discounts, unsafe banner URLs, and activating expired offers', () => {
  const badWindow = validateCampaignDraft(
    {
      title: 'Bad Dates',
      announcement_text: 'Discount text here',
      discount_type: 'percentage',
      discount_value: 15,
      start_date: new Date(NOW + ONE_DAY).toISOString(),
      end_date: new Date(NOW).toISOString(),
      status: 'published',
      is_active: true,
    },
    NOW
  );
  assert.equal(badWindow.valid, false);

  const tooHighPct = validateCampaignDraft(
    {
      title: 'Over 95',
      announcement_text: 'Invalid percentage discount',
      discount_type: 'percentage',
      discount_value: 110,
      start_date: new Date(NOW).toISOString(),
      end_date: new Date(NOW + ONE_DAY).toISOString(),
      status: 'published',
      is_active: true,
    },
    NOW
  );
  assert.equal(tooHighPct.valid, false);

  const unsafeBanner = validateCampaignDraft(
    {
      title: 'XSS Attempt',
      announcement_text: 'Should reject javascript URL',
      discount_type: 'fixed',
      discount_value: 50,
      banner_image_url: 'javascript:alert(1)',
      start_date: new Date(NOW).toISOString(),
      end_date: new Date(NOW + ONE_DAY).toISOString(),
      status: 'published',
      is_active: true,
    },
    NOW
  );
  assert.equal(unsafeBanner.valid, false);

  const good = validateCampaignDraft(
    {
      title: 'Winter Agency Sprint',
      announcement_text: '20% off Full-Stack Development builds this week',
      discount_type: 'percentage',
      discount_value: 20,
      start_date: new Date(NOW).toISOString(),
      end_date: new Date(NOW + 3 * ONE_DAY).toISOString(),
      status: 'published',
      is_active: true,
    },
    NOW
  );
  assert.equal(good.valid, true);
  assert.equal(good.normalized?.is_active, true);
});

test('resolveCampaignTargetUrls routes offers to their matching service or project and parses starting prices', () => {
  const mockServices = [
    { id: 'srv-1', slug: 'full-stack-development', name: 'Full-Stack Development' } as Service,
  ];
  const mockProjects = [
    { id: 'prj-1', slug: 'vyro-sports', name: 'VYRO Sports' } as Project,
  ];

  const srvOffer = makeCampaign({ id: 'c-srv', applicable_service_ids: ['srv-1'], applicable_project_ids: [] });
  const srvTargets = resolveCampaignTargetUrls(srvOffer, mockServices, mockProjects);
  assert.equal(srvTargets.detailsHref, '/services/full-stack-development');
  assert.equal(srvTargets.orderHref, '/order?campaign=c-srv&service=full-stack-development');

  const prjOffer = makeCampaign({ id: 'c-prj', applicable_service_ids: [], applicable_project_ids: ['prj-1'] });
  const prjTargets = resolveCampaignTargetUrls(prjOffer, mockServices, mockProjects);
  assert.equal(prjTargets.detailsHref, '/projects/vyro-sports');
  assert.equal(prjTargets.orderHref, '/order?campaign=c-prj&project=vyro-sports');

  assert.equal(parseStartingPriceAmount('Starting at $1,250'), 1250);
  assert.equal(parseStartingPriceAmount('Custom Quotation'), null);

  const normalized = normalizeCampaignRow({
    id: 'row-1',
    title: 'Test',
    announcement_text: 'Test deal',
    discount_type: 'percentage',
    discount_value: 99,
    status: 'published',
    is_active: true,
  });
  assert.equal(normalized.discount_value, 95);
});

test('resolveOfferPricingDisplay computes exact original vs discounted prices and handles custom quotes cleanly', () => {
  const pctCampaign = makeCampaign({
    id: 'c-pct',
    discount_type: 'percentage',
    discount_value: 25,
    applicable_service_ids: ['srv-priced'],
    announcement_text: '🔥 FLASH SALE — UP TO 25% OFF — Full-Stack Web Engineering',
  });
  const pricedServices = [
    {
      id: 'srv-priced',
      slug: 'full-stack-development',
      name: 'Full-Stack Development',
      starting_price: 'Starting at $1,200',
    } as Service,
  ];

  const numeric = resolveOfferPricingDisplay(pctCampaign, pricedServices, NOW);
  assert.equal(numeric.hasNumericPrice, true);
  assert.equal(numeric.originalPriceLabel, '$1,200');
  assert.equal(numeric.discountedPriceLabel, '$900');
  assert.equal(numeric.savingsNote, 'Save $300');

  const fixedCampaign = makeCampaign({
    id: 'c-fix',
    discount_type: 'fixed',
    discount_value: 350,
    applicable_service_ids: ['srv-quote'],
  });
  const quoteServices = [
    {
      id: 'srv-quote',
      slug: 'ui-ux-design',
      name: 'UI/UX Design',
      starting_price: 'Custom Quotation Request',
    } as Service,
  ];
  const custom = resolveOfferPricingDisplay(fixedCampaign, quoteServices, NOW);
  assert.equal(custom.hasNumericPrice, false);
  assert.equal(custom.originalPriceLabel, 'Custom Quotation Request');
  assert.equal(custom.discountedPriceLabel, 'Quote less $350 OFF');

  const segment = formatPromoMarqueeSegment(pctCampaign);
  assert.equal(segment.badgeLabel, 'FLASH SALE');
  assert.equal(segment.discountLabel, '25% OFF');
  assert.equal(segment.announcementCopy, 'UP TO 25% OFF — Full-Stack Web Engineering');
});

