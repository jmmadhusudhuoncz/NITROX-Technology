import type {
  CampaignCountdownParts,
  CampaignDiscountType,
  CampaignStatus,
  Project,
  PromotionalCampaign,
  Service,
} from '../types/database';
import { sanitizeImageSrc } from './svgSanitizer';

export type CampaignLifecycleState =
  | 'draft'
  | 'inactive'
  | 'scheduled'
  | 'active'
  | 'expired';

export interface CampaignDraftInput {
  id?: string;
  title: string;
  announcement_text: string;
  description?: string | null;
  discount_type: CampaignDiscountType;
  discount_value: number;
  currency?: string;
  applicable_service_ids?: string[];
  applicable_project_ids?: string[];
  banner_image_url?: string | null;
  start_date: string;
  end_date: string;
  status: CampaignStatus;
  is_active: boolean;
  display_order?: number;
}

export interface CampaignValidationResult {
  valid: boolean;
  errors: string[];
  normalized?: Omit<PromotionalCampaign, 'id' | 'created_at' | 'updated_at'>;
}

export interface SecureDiscountResult {
  valid: boolean;
  reason: string;
  campaignId: string | null;
  campaignTitle: string | null;
  discountType: CampaignDiscountType | null;
  discountValue: number;
  currency: string;
  originalAmount: number;
  discountAmount: number;
  finalAmount: number;
  savingsLabel: string;
}

export interface CampaignTargetResolution {
  detailsHref: string;
  orderHref: string;
  matchedServices: Service[];
  matchedProjects: Project[];
  scopeSummary: string;
}

export const MAX_PERCENTAGE_DISCOUNT = 95;

function toValidDateMs(iso: string | null | undefined): number {
  if (!iso || typeof iso !== 'string') return Number.NaN;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

function normalizeStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of raw) {
    const clean = String(item ?? '').trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      result.push(clean);
    }
  }
  return result;
}

function roundMoney(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.round(value * 100) / 100;
}

export function normalizeCampaignRow(
  raw: Record<string, unknown>
): PromotionalCampaign {
  const rawType = String(raw.discount_type || 'percentage').toLowerCase().trim();
  const discountType: CampaignDiscountType =
    rawType === 'fixed' ? 'fixed' : 'percentage';

  const rawValue = Number(raw.discount_value);
  const safeDiscountValue = Number.isFinite(rawValue) && rawValue > 0
    ? discountType === 'percentage'
      ? Math.min(MAX_PERCENTAGE_DISCOUNT, roundMoney(rawValue))
      : roundMoney(rawValue)
    : 0;

  const rawStatus = String(raw.status || 'draft').toLowerCase().trim();
  const status: CampaignStatus =
    rawStatus === 'published' || rawStatus === 'expired' ? rawStatus : 'draft';

  const rawBanner = typeof raw.banner_image_url === 'string' ? raw.banner_image_url.trim() : '';
  const safeBanner = rawBanner ? sanitizeImageSrc(rawBanner) : null;

  const displayOrderNum = Number(raw.display_order);
  const nowIso = new Date().toISOString();

  return {
    id: String(raw.id || ''),
    title: String(raw.title || '').trim(),
    announcement_text: String(raw.announcement_text || '').trim(),
    description:
      typeof raw.description === 'string' && raw.description.trim()
        ? raw.description.trim()
        : null,
    discount_type: discountType,
    discount_value: safeDiscountValue,
    currency: String(raw.currency || 'USD').trim().toUpperCase().slice(0, 6) || 'USD',
    applicable_service_ids: normalizeStringArray(raw.applicable_service_ids),
    applicable_project_ids: normalizeStringArray(raw.applicable_project_ids),
    banner_image_url: safeBanner,
    start_date: typeof raw.start_date === 'string' ? raw.start_date : nowIso,
    end_date: typeof raw.end_date === 'string' ? raw.end_date : nowIso,
    status,
    is_active: status === 'published' && raw.is_active === true,
    display_order: Number.isFinite(displayOrderNum) ? Math.trunc(displayOrderNum) : 0,
    created_by: typeof raw.created_by === 'string' ? raw.created_by : null,
    created_at: typeof raw.created_at === 'string' ? raw.created_at : nowIso,
    updated_at: typeof raw.updated_at === 'string' ? raw.updated_at : nowIso,
  };
}

export function validateCampaignDraft(
  input: CampaignDraftInput,
  serverNowMs = Date.now()
): CampaignValidationResult {
  const errors: string[] = [];

  const title = (input.title || '').trim();
  if (title.length < 2 || title.length > 140) {
    errors.push('Campaign title must be between 2 and 140 characters.');
  }

  const announcementText = (input.announcement_text || '').trim();
  if (announcementText.length < 4 || announcementText.length > 280) {
    errors.push('Announcement text must be between 4 and 280 characters.');
  }

  const discountType: CampaignDiscountType =
    input.discount_type === 'fixed' ? 'fixed' : 'percentage';

  const discountValue = Number(input.discount_value);
  if (!Number.isFinite(discountValue) || discountValue <= 0) {
    errors.push('Discount value must be greater than 0.');
  } else if (discountType === 'percentage' && discountValue > MAX_PERCENTAGE_DISCOUNT) {
    errors.push(`Percentage discount cannot exceed ${MAX_PERCENTAGE_DISCOUNT}%.`);
  }

  const startMs = toValidDateMs(input.start_date);
  const endMs = toValidDateMs(input.end_date);
  if (!Number.isFinite(startMs)) {
    errors.push('Please provide a valid campaign start date and time.');
  }
  if (!Number.isFinite(endMs)) {
    errors.push('Please provide a valid campaign end date and time.');
  }
  if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs <= startMs) {
    errors.push('Campaign end date must be later than the start date.');
  }

  const rawBanner = (input.banner_image_url || '').trim();
  let safeBanner: string | null = null;
  if (rawBanner) {
    safeBanner = sanitizeImageSrc(rawBanner);
    if (!safeBanner) {
      errors.push('Banner image URL must be a safe HTTPS or local asset path.');
    }
  }

  const isAlreadyExpired = Number.isFinite(endMs) && endMs <= serverNowMs;
  if (isAlreadyExpired && input.is_active && input.status === 'published') {
    errors.push('Cannot activate an already-expired campaign. Extend the end date first.');
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const resolvedStatus: CampaignStatus = isAlreadyExpired
    ? 'expired'
    : input.status === 'published'
    ? 'published'
    : input.status === 'expired'
    ? 'expired'
    : 'draft';

  const resolvedIsActive = resolvedStatus === 'published' && input.is_active === true;

  return {
    valid: true,
    errors: [],
    normalized: {
      title,
      announcement_text: announcementText,
      description: (input.description || '').trim() || null,
      discount_type: discountType,
      discount_value: roundMoney(discountValue),
      currency: (input.currency || 'USD').trim().toUpperCase().slice(0, 6) || 'USD',
      applicable_service_ids: normalizeStringArray(input.applicable_service_ids),
      applicable_project_ids: normalizeStringArray(input.applicable_project_ids),
      banner_image_url: safeBanner,
      start_date: new Date(startMs).toISOString(),
      end_date: new Date(endMs).toISOString(),
      status: resolvedStatus,
      is_active: resolvedIsActive,
      display_order: Number.isFinite(Number(input.display_order))
        ? Math.trunc(Number(input.display_order))
        : 0,
    },
  };
}

export function getCampaignLifecycleState(
  campaign: PromotionalCampaign,
  serverNowMs: number
): CampaignLifecycleState {
  const startMs = toValidDateMs(campaign.start_date);
  const endMs = toValidDateMs(campaign.end_date);

  if (
    campaign.status === 'expired' ||
    !Number.isFinite(endMs) ||
    serverNowMs >= endMs
  ) {
    return 'expired';
  }
  if (campaign.status === 'draft') {
    return 'draft';
  }
  if (!campaign.is_active) {
    return 'inactive';
  }
  if (!Number.isFinite(startMs) || serverNowMs < startMs) {
    return 'scheduled';
  }
  return 'active';
}

export function isCampaignCurrentlyActive(
  campaign: PromotionalCampaign,
  serverNowMs: number
): boolean {
  return (
    campaign.discount_value > 0 &&
    getCampaignLifecycleState(campaign, serverNowMs) === 'active'
  );
}

export function filterActivePublishedCampaigns(
  campaigns: PromotionalCampaign[],
  serverNowMs: number
): PromotionalCampaign[] {
  return campaigns
    .filter((c) => isCampaignCurrentlyActive(c, serverNowMs))
    .sort((a, b) => {
      if (a.display_order !== b.display_order) {
        return a.display_order - b.display_order;
      }
      return toValidDateMs(a.end_date) - toValidDateMs(b.end_date);
    });
}

export function getPrimaryCountdownCampaign(
  activeCampaigns: PromotionalCampaign[],
  serverNowMs: number
): PromotionalCampaign | null {
  const live = filterActivePublishedCampaigns(activeCampaigns, serverNowMs);
  if (live.length === 0) return null;
  return [...live].sort(
    (a, b) => toValidDateMs(a.end_date) - toValidDateMs(b.end_date)
  )[0];
}

export function computeCountdownParts(
  endDateIso: string,
  serverNowMs: number
): CampaignCountdownParts {
  const endMs = toValidDateMs(endDateIso);
  if (!Number.isFinite(endMs)) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, totalMs: 0, isExpired: true };
  }
  const diff = endMs - serverNowMs;
  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, totalMs: 0, isExpired: true };
  }

  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return {
    days,
    hours,
    minutes,
    seconds,
    totalMs: diff,
    isExpired: false,
  };
}

export function autoDeactivateExpiredCampaignsList(
  campaigns: PromotionalCampaign[],
  serverNowMs: number
): { updated: PromotionalCampaign[]; expiredIds: string[] } {
  const expiredIds: string[] = [];
  const updated = campaigns.map((campaign) => {
    const endMs = toValidDateMs(campaign.end_date);
    if (
      Number.isFinite(endMs) &&
      serverNowMs >= endMs &&
      (campaign.is_active || campaign.status !== 'expired')
    ) {
      expiredIds.push(campaign.id);
      return {
        ...campaign,
        status: 'expired' as const,
        is_active: false,
        updated_at: new Date(serverNowMs).toISOString(),
      };
    }
    return campaign;
  });
  return { updated, expiredIds };
}

export function formatDiscountBadgeLabel(campaign: Pick<PromotionalCampaign, 'discount_type' | 'discount_value' | 'currency'>): string {
  const val = roundMoney(campaign.discount_value);
  if (campaign.discount_type === 'percentage') {
    const formatted = Number.isInteger(val) ? String(val) : val.toFixed(1);
    return `${formatted}% OFF`;
  }
  const symbol = campaign.currency === 'USD' ? '$' : `${campaign.currency} `;
  const formatted = Number.isInteger(val) ? val.toLocaleString('en-US') : val.toFixed(2);
  return `${symbol}${formatted} OFF`;
}

export function parseStartingPriceAmount(
  startingPrice: string | null | undefined
): number | null {
  if (!startingPrice || typeof startingPrice !== 'string') return null;
  if (/custom|quote|request|tbd/i.test(startingPrice) && !/\d/.test(startingPrice)) {
    return null;
  }
  const match = startingPrice.replace(/,/g, '').match(/(\d+(?:\.\d{1,2})?)/);
  if (!match) return null;
  const amount = Number(match[1]);
  return Number.isFinite(amount) && amount > 0 ? roundMoney(amount) : null;
}

export function doesCampaignApplyToTarget(
  campaign: PromotionalCampaign,
  target: {
    serviceId?: string | null;
    serviceSlug?: string | null;
    serviceName?: string | null;
    projectId?: string | null;
    projectSlug?: string | null;
    projectTitle?: string | null;
  }
): boolean {
  const hasServiceScope = campaign.applicable_service_ids.length > 0;
  const hasProjectScope = campaign.applicable_project_ids.length > 0;

  // No specific restrictions => agency-wide promotional offer
  if (!hasServiceScope && !hasProjectScope) {
    return true;
  }

  const serviceTokens = [target.serviceId, target.serviceSlug, target.serviceName]
    .filter((v): v is string => Boolean(v && v.trim()))
    .map((v) => v.trim().toLowerCase());

  const projectTokens = [target.projectId, target.projectSlug, target.projectTitle]
    .filter((v): v is string => Boolean(v && v.trim()))
    .map((v) => v.trim().toLowerCase());

  const serviceMatch =
    hasServiceScope &&
    campaign.applicable_service_ids.some((id) =>
      serviceTokens.includes(id.trim().toLowerCase())
    );

  const projectMatch =
    hasProjectScope &&
    campaign.applicable_project_ids.some((id) =>
      projectTokens.includes(id.trim().toLowerCase())
    );

  return serviceMatch || projectMatch;
}

/**
 * Authoritative client-mirror calculation used for display and validation.
 * NEVER accepts client-submitted discount values — derives strictly from the
 * persisted campaign record validated against server time.
 */
export function calculateSecureCampaignDiscount(params: {
  campaign: PromotionalCampaign | null | undefined;
  baseAmount: number;
  serviceId?: string | null;
  serviceSlug?: string | null;
  serviceName?: string | null;
  projectId?: string | null;
  projectSlug?: string | null;
  projectTitle?: string | null;
  serverNowMs: number;
}): SecureDiscountResult {
  const safeBase = roundMoney(params.baseAmount);
  const campaign = params.campaign;

  if (!campaign) {
    return {
      valid: false,
      reason: 'No promotional campaign selected.',
      campaignId: null,
      campaignTitle: null,
      discountType: null,
      discountValue: 0,
      currency: 'USD',
      originalAmount: safeBase,
      discountAmount: 0,
      finalAmount: safeBase,
      savingsLabel: '',
    };
  }

  const lifecycle = getCampaignLifecycleState(campaign, params.serverNowMs);
  if (lifecycle !== 'active') {
    const reasonMap: Record<CampaignLifecycleState, string> = {
      expired: 'This promotional campaign has expired.',
      scheduled: 'This promotional campaign has not started yet.',
      draft: 'This promotional campaign is not published.',
      inactive: 'This promotional campaign is currently inactive.',
      active: 'Active',
    };
    return {
      valid: false,
      reason: reasonMap[lifecycle],
      campaignId: campaign.id,
      campaignTitle: campaign.title,
      discountType: campaign.discount_type,
      discountValue: campaign.discount_value,
      currency: campaign.currency,
      originalAmount: safeBase,
      discountAmount: 0,
      finalAmount: safeBase,
      savingsLabel: '',
    };
  }

  const matchesTarget = doesCampaignApplyToTarget(campaign, params);
  if (!matchesTarget) {
    return {
      valid: false,
      reason: 'This discount does not apply to the selected service or project.',
      campaignId: campaign.id,
      campaignTitle: campaign.title,
      discountType: campaign.discount_type,
      discountValue: campaign.discount_value,
      currency: campaign.currency,
      originalAmount: safeBase,
      discountAmount: 0,
      finalAmount: safeBase,
      savingsLabel: '',
    };
  }

  let discountAmount = 0;
  if (campaign.discount_type === 'percentage') {
    const clampedPct = Math.min(MAX_PERCENTAGE_DISCOUNT, Math.max(0, campaign.discount_value));
    discountAmount = roundMoney(safeBase * (clampedPct / 100));
  } else {
    discountAmount = Math.min(safeBase, roundMoney(Math.max(0, campaign.discount_value)));
  }

  const finalAmount = roundMoney(Math.max(0, safeBase - discountAmount));

  return {
    valid: true,
    reason: 'Verified active campaign discount',
    campaignId: campaign.id,
    campaignTitle: campaign.title,
    discountType: campaign.discount_type,
    discountValue: campaign.discount_value,
    currency: campaign.currency,
    originalAmount: safeBase,
    discountAmount,
    finalAmount,
    savingsLabel: formatDiscountBadgeLabel(campaign),
  };
}

export function resolveCampaignTargetUrls(
  campaign: PromotionalCampaign,
  services: Service[],
  projects: Project[]
): CampaignTargetResolution {
  const matchedServices = services.filter((srv) =>
    campaign.applicable_service_ids.some(
      (token) =>
        token.toLowerCase() === srv.id.toLowerCase() ||
        token.toLowerCase() === srv.slug.toLowerCase() ||
        token.toLowerCase() === srv.name.toLowerCase()
    )
  );

  const matchedProjects = projects.filter((proj) =>
    campaign.applicable_project_ids.some(
      (token) =>
        token.toLowerCase() === proj.id.toLowerCase() ||
        token.toLowerCase() === proj.slug.toLowerCase() ||
        token.toLowerCase() === proj.name.toLowerCase()
    )
  );

  const primaryService = matchedServices[0] || null;
  const primaryProject = matchedProjects[0] || null;

  const detailsHref = primaryService
    ? `/services/${primaryService.slug}`
    : primaryProject
    ? `/projects/${primaryProject.slug}`
    : '/services';

  const orderParams = new URLSearchParams();
  orderParams.set('campaign', campaign.id);
  if (primaryService) {
    orderParams.set('service', primaryService.slug);
  } else if (primaryProject) {
    orderParams.set('project', primaryProject.slug);
  }

  const orderHref = `/order?${orderParams.toString()}`;

  const scopeParts: string[] = [];
  if (matchedServices.length > 0) {
    scopeParts.push(
      matchedServices
        .slice(0, 3)
        .map((s) => s.name)
        .join(', ') + (matchedServices.length > 3 ? ` +${matchedServices.length - 3} more` : '')
    );
  }
  if (matchedProjects.length > 0) {
    scopeParts.push(
      matchedProjects
        .slice(0, 2)
        .map((p) => p.name)
        .join(', ') + (matchedProjects.length > 2 ? ` +${matchedProjects.length - 2} more` : '')
    );
  }

  return {
    detailsHref,
    orderHref,
    matchedServices,
    matchedProjects,
    scopeSummary:
      scopeParts.length > 0
        ? scopeParts.join(' · ')
        : 'All NITROX Agency Services & Custom Projects',
  };
}

export function formatCampaignExpirationLabel(endDateIso: string): string {
  const ms = toValidDateMs(endDateIso);
  if (!Number.isFinite(ms)) return 'Invalid date';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(new Date(ms));
}

export interface OfferPricingDisplay {
  hasNumericPrice: boolean;
  originalPriceLabel: string;
  discountedPriceLabel: string;
  savingsNote: string;
  originalAmount: number | null;
  discountedAmount: number | null;
}

function formatMoneyAmount(amount: number, currency: string): string {
  const symbol = currency === 'USD' ? '$' : `${currency} `;
  const formatted = Number.isInteger(amount)
    ? amount.toLocaleString('en-US')
    : amount.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
  return `${symbol}${formatted}`;
}

/**
 * Computes honest Original Price vs Discounted Price for a deal card using
 * authoritative matched service starting_price when numeric, without ever
 * fabricating fake base prices for custom-quotation services.
 */
export function resolveOfferPricingDisplay(
  campaign: PromotionalCampaign,
  matchedServices: Service[],
  serverNowMs: number
): OfferPricingDisplay {
  const currency = (campaign.currency || 'USD').toUpperCase();
  const badge = formatDiscountBadgeLabel(campaign);

  const serviceWithNumericPrice = matchedServices.find(
    (srv) => parseStartingPriceAmount(srv.starting_price) !== null
  );
  const parsedBase = serviceWithNumericPrice
    ? parseStartingPriceAmount(serviceWithNumericPrice.starting_price)
    : null;

  if (parsedBase !== null && parsedBase > 0 && serviceWithNumericPrice) {
    const calc = calculateSecureCampaignDiscount({
      campaign,
      baseAmount: parsedBase,
      serviceId: serviceWithNumericPrice.id,
      serviceSlug: serviceWithNumericPrice.slug,
      serviceName: serviceWithNumericPrice.name,
      serverNowMs,
    });
    const discountedAmount = calc.valid ? calc.finalAmount : parsedBase;
    const savedAmount = calc.valid ? calc.discountAmount : 0;

    return {
      hasNumericPrice: true,
      originalPriceLabel: formatMoneyAmount(parsedBase, currency),
      discountedPriceLabel: formatMoneyAmount(discountedAmount, currency),
      savingsNote:
        savedAmount > 0
          ? `Save ${formatMoneyAmount(savedAmount, currency)}`
          : badge,
      originalAmount: parsedBase,
      discountedAmount,
    };
  }

  const rawPriceLabel =
    matchedServices[0]?.starting_price?.trim() || 'Custom Quotation';
  return {
    hasNumericPrice: false,
    originalPriceLabel: rawPriceLabel,
    discountedPriceLabel: `Quote less ${badge}`,
    savingsNote: 'Calculated server-side on order quote',
    originalAmount: null,
    discountedAmount: null,
  };
}

/**
 * Cleans redundant leading fire emoji / "FLASH SALE" prefix so the sticky
 * marquee renders a consistent Fire Red FLASH SALE badge alongside Gold Yellow
 * discount value and Pure White announcement copy.
 */
export function formatPromoMarqueeSegment(campaign: PromotionalCampaign): {
  badgeLabel: string;
  discountLabel: string;
  announcementCopy: string;
} {
  const raw = (campaign.announcement_text || campaign.title || '').trim();
  const stripped = raw
    .replace(/^🔥\s*/u, '')
    .replace(/^flash\s+sale\s*[—–\-:|·•]*\s*/i, '')
    .trim();

  return {
    badgeLabel: 'FLASH SALE',
    discountLabel: formatDiscountBadgeLabel(campaign),
    announcementCopy: stripped || campaign.title,
  };
}

