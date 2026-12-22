import type { BusinessCategory } from '../../types/index';
import type { CategoryGuidePack } from '../guideTypes';
import { normalizeBusinessCategory } from '../../utils/staffRules';

const packCache = new Map<BusinessCategory, CategoryGuidePack>();

export const ALL_16_GUIDE_CATEGORIES: BusinessCategory[] = [
  'membership_session',
  'appointment_service',
  'pos_inventory',
  'project_milestone',
  'rental_booking',
  'education_cohort',
  'freelance_solo',
  'trading_commercial',
  'medical_clinic',
  'auto_garage',
  'real_estate',
  'manufacturing_production',
  'legal_accounting',
  'logistics_delivery',
  'construction_contractor',
  'agriculture_farming',
];

const GROUP_A_KEYS = new Set<BusinessCategory>([
  'membership_session',
  'appointment_service',
  'pos_inventory',
  'project_milestone',
  'rental_booking',
  'education_cohort',
  'freelance_solo',
  'trading_commercial',
]);

export function getCachedCategoryGuidePack(
  category: BusinessCategory | string
): CategoryGuidePack | null {
  const canonical = normalizeBusinessCategory(category) as BusinessCategory;
  return packCache.get(canonical) ?? null;
}

export async function loadCategoryGuidePack(
  category: BusinessCategory | string
): Promise<CategoryGuidePack> {
  const canonical = normalizeBusinessCategory(category) as BusinessCategory;
  const cached = packCache.get(canonical);
  if (cached) return cached;

  if (GROUP_A_KEYS.has(canonical)) {
    const mod = await import('./packsA');
    const entries = Object.values(mod.CATEGORY_PACKS_GROUP_A) as CategoryGuidePack[];
    entries.forEach((p) => packCache.set(p.category, p));
    const matched = packCache.get(canonical);
    if (matched) return matched;
  } else {
    const mod = await import('./packsB');
    const entries = Object.values(mod.CATEGORY_PACKS_GROUP_B) as CategoryGuidePack[];
    entries.forEach((p) => packCache.set(p.category, p));
    const matched = packCache.get(canonical);
    if (matched) return matched;
  }

  // Defensive fallback to membership_session pack if unknown alias appears
  const modA = await import('./packsA');
  const fallback = modA.CATEGORY_PACKS_GROUP_A.membership_session!;
  packCache.set(fallback.category, fallback);
  return fallback;
}

export async function loadAllCategoryGuidePacks(): Promise<CategoryGuidePack[]> {
  const [modA, modB] = await Promise.all([import('./packsA'), import('./packsB')]);
  const all = [
    ...(Object.values(modA.CATEGORY_PACKS_GROUP_A) as CategoryGuidePack[]),
    ...(Object.values(modB.CATEGORY_PACKS_GROUP_B) as CategoryGuidePack[]),
  ];
  all.forEach((p) => packCache.set(p.category, p));
  return all;
}
