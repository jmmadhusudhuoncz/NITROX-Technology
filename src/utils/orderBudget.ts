import type { ContactFormSettings, Service } from '../types/database';

export const CUSTOM_BUDGET_OPTION_LABEL = 'Custom Budget (Specify Target Amount)';

export const DEFAULT_PROJECT_SCOPE_OPTIONS: string[] = [
  'Starter / MVP Build (Single Core Flow)',
  'Core Production System (UI/UX + Backend)',
  'Full Multi-Department Agency Solution',
  'Ongoing Retainer & Optimization',
  'Custom Architecture Scope',
];

export interface BudgetClaritySummary {
  serviceStartingRate: string;
  serviceDeliveryEstimate: string;
  isCustomQuoteRequired: boolean;
  effectiveBudgetLabel: string;
  scopeLabel: string;
  timelineLabel: string;
  estimateDisclaimer: string;
}

export function resolveOrderScopeOptions(
  formSettings?: Partial<ContactFormSettings> | null
): string[] {
  const configured = formSettings?.scope_options;
  if (Array.isArray(configured) && configured.length > 0) {
    return configured.map((s) => s.trim()).filter(Boolean);
  }
  return DEFAULT_PROJECT_SCOPE_OPTIONS;
}

export function resolveOrderBudgetOptions(
  configuredBudgetOptions: string[]
): string[] {
  const base = configuredBudgetOptions.map((s) => s.trim()).filter(Boolean);
  if (!base.includes(CUSTOM_BUDGET_OPTION_LABEL)) {
    return [...base, CUSTOM_BUDGET_OPTION_LABEL];
  }
  return base;
}

export function formatEffectiveBudgetRange(
  selectedOption: string,
  customBudgetValue: string
): string {
  if (selectedOption === CUSTOM_BUDGET_OPTION_LABEL) {
    const clean = customBudgetValue.trim();
    return clean ? `Custom Target: ${clean}` : 'Custom Budget (To Be Discussed)';
  }
  return selectedOption || 'Custom Budget (To Be Discussed)';
}

export function buildBudgetClaritySummary(params: {
  selectedService?: Service | null;
  scopeLabel: string;
  selectedBudgetOption: string;
  customBudgetValue: string;
  timelineLabel: string;
  quotationRequested: boolean;
}): BudgetClaritySummary {
  const rawRate = (params.selectedService?.starting_price || '').trim();
  const serviceStartingRate = rawRate || 'Custom Quotation Upon Scoping';
  const serviceDeliveryEstimate =
    (params.selectedService?.delivery_estimate || '').trim() || 'Scoped After Review';

  const effectiveBudgetLabel = formatEffectiveBudgetRange(
    params.selectedBudgetOption,
    params.customBudgetValue
  );

  const isCustomQuoteRequired =
    params.quotationRequested ||
    !rawRate ||
    /custom|quote|request/i.test(rawRate) ||
    params.selectedBudgetOption === CUSTOM_BUDGET_OPTION_LABEL;

  const estimateDisclaimer =
    'Displayed starting rates and budget ranges are initial scoping estimates only. Your final itemized quotation and milestone schedule will be issued by a NITROX Technology Administrator inside your Client Portal after brief review.';

  return {
    serviceStartingRate,
    serviceDeliveryEstimate,
    isCustomQuoteRequired,
    effectiveBudgetLabel,
    scopeLabel: params.scopeLabel || DEFAULT_PROJECT_SCOPE_OPTIONS[0],
    timelineLabel: params.timelineLabel || 'Flexible Timeline',
    estimateDisclaimer,
  };
}
