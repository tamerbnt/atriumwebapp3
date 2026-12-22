import type { BusinessCategory, SupportedLanguage } from '../../types/index';
import { ALGERIAN_WILAYAS } from '../../utils/algerianWilayas';
import {
  CATEGORY_METADATA,
  findCategoryByBusinessSearch,
  FULL_16_VERTICAL_CATALOG,
  searchBusinessCatalog,
  type OnboardingTeamScale,
} from '../../utils/businessMapping';

export const DISCOVERY_STEP_COUNT = 7;
export const OBLIGATORY_STAGE_STEPS = [8, 9, 10, 11] as const;
export const MAX_ONBOARDING_STEP = 11;

export type OnboardingStageGroup =
  | 'auth'
  | 'discovery'
  | 'category'
  | 'profile'
  | 'forfait'
  | 'greeting';

export function getOnboardingStageGroup(step: number): OnboardingStageGroup {
  if (step <= 0) return 'auth';
  if (step <= DISCOVERY_STEP_COUNT) return 'discovery';
  if (step === 8) return 'category';
  if (step === 9) return 'profile';
  if (step === 10) return 'forfait';
  return 'greeting';
}

export function shouldTriggerStageCurtain(fromStep: number, toStep: number): boolean {
  return getOnboardingStageGroup(fromStep) !== getOnboardingStageGroup(toStep);
}

export interface OnboardingInitialDefaults {
  fullName: string;
  email: string;
  password: string;
  workspaceName: string;
  phone: string;
  branchAddress: string;
  wilayaCode: string;
}

const DEFAULT_WILAYA_CODE = String(
  ALGERIAN_WILAYAS.find((w) => w.code === 16)?.code ?? ALGERIAN_WILAYAS[0]?.code ?? 16
).padStart(2, '0');

export function getOnboardingInitialDefaults(): OnboardingInitialDefaults {
  return {
    fullName: '',
    email: '',
    password: '',
    workspaceName: '',
    phone: '',
    branchAddress: '',
    wilayaCode: DEFAULT_WILAYA_CODE,
  };
}

export interface CatalogSectorChip {
  id: BusinessCategory | 'all';
  labelFr: string;
  labelAr: string;
  labelEn: string;
}

export function buildCatalogSectors(totalCount = FULL_16_VERTICAL_CATALOG.length): CatalogSectorChip[] {
  return [
    {
      id: 'all',
      labelFr: `Tous (${totalCount})`,
      labelAr: `الكل (${totalCount})`,
      labelEn: `All (${totalCount})`,
    },
    { id: 'pos_inventory', labelFr: 'Commerce & POS', labelAr: 'تجارة ومطاعم', labelEn: 'Retail & POS' },
    { id: 'appointment_service', labelFr: 'Beauté & Salons', labelAr: 'صالونات وتجميل', labelEn: 'Salon & Beauty' },
    { id: 'medical_clinic', labelFr: 'Santé & Médical', labelAr: 'صحة وعيادات', labelEn: 'Medical Clinic' },
    { id: 'construction_contractor', labelFr: 'BTP & Travaux', labelAr: 'مقاولات وبناء', labelEn: 'Construction' },
    { id: 'freelance_solo', labelFr: 'Freelance & Studio', labelAr: 'مهن حرة واستشارات', labelEn: 'Freelance' },
    { id: 'membership_session', labelFr: 'Sport & Fitness', labelAr: 'رياضة ولياقة', labelEn: 'Fitness & Gym' },
    { id: 'auto_garage', labelFr: 'Garages Auto', labelAr: 'ميكانيك وسيارات', labelEn: 'Auto & Repair' },
    { id: 'trading_commercial', labelFr: 'Négoce & Gros', labelAr: 'تجارة جملة وتوزيع', labelEn: 'Wholesale & Trade' },
    { id: 'project_milestone', labelFr: 'Agences & Projets', labelAr: 'وكالات ومشاريع', labelEn: 'Agencies & Projects' },
    { id: 'education_cohort', labelFr: 'Éducation & Cours', labelAr: 'تعليم وتدريب', labelEn: 'Education' },
    { id: 'legal_accounting', labelFr: 'Droit & Comptabilité', labelAr: 'قانون ومحاسبة', labelEn: 'Legal & Accounting' },
    { id: 'real_estate', labelFr: 'Immobilier', labelAr: 'عقارات', labelEn: 'Real Estate' },
    { id: 'logistics_delivery', labelFr: 'Logistique & Colis', labelAr: 'لوجستيك وتوصيل', labelEn: 'Logistics' },
    { id: 'manufacturing_production', labelFr: 'Ateliers & Industrie', labelAr: 'صناعة وورشات', labelEn: 'Manufacturing' },
    { id: 'rental_booking', labelFr: 'Location & Salles', labelAr: 'تأجير وقاعات', labelEn: 'Rentals & Venues' },
    { id: 'agriculture_farming', labelFr: 'Agriculture & Élevage', labelAr: 'فلاحة وتربية مواشي', labelEn: 'Agri & Farming' },
  ];
}

export function extractGreetingFirstName(fullName?: string | null): string {
  const trimmed = (fullName || '').trim();
  if (!trimmed) return '';
  return trimmed.split(/\s+/)[0] || '';
}

export interface StageGreetingCopy {
  eyebrow: string;
  title: string;
  subtext: string;
}

export function getStage08Greeting(params: {
  fullName?: string;
  recommendedCategoryTitle: string;
  language: SupportedLanguage;
}): StageGreetingCopy {
  const firstName = extractGreetingFirstName(params.fullName);
  const commaName = firstName ? `, ${firstName}` : '';
  const arName = firstName ? ` يا ${firstName}` : '';

  if (params.language === 'ar') {
    return {
      eyebrow: '✨ المرحلة الإلزامية 1 · اختيار القطاع',
      title: `انطلاقة موفقة${arName}! أي عالم أعمال يناسبك؟`,
      subtext: '',
    };
  }
  if (params.language === 'fr') {
    return {
      eyebrow: '✨ Étape requise 1 · Secteur d’activité',
      title: `Super rythme${commaName} ! Quel univers vous correspond ?`,
      subtext: '',
    };
  }
  return {
    eyebrow: '✨ Required Setup 1 · Industry Vertical',
    title: `Great pace${commaName}! Which business world fits you best?`,
    subtext: '',
  };
}

export function getStage09Greeting(params: {
  fullName?: string;
  categoryTitle: string;
  language: SupportedLanguage;
}): StageGreetingCopy {
  const firstName = extractGreetingFirstName(params.fullName);
  const commaName = firstName ? `, ${firstName}` : '';
  const arName = firstName ? ` يا ${firstName}` : '';

  if (params.language === 'ar') {
    return {
      eyebrow: '🏢 المرحلة الإلزامية 2 · هوية المؤسسة',
      title: `اقتربنا من الجاهزية${arName}! لنضبط قطاع ${params.categoryTitle}`,
      subtext: '',
    };
  }
  if (params.language === 'fr') {
    return {
      eyebrow: '🏢 Étape requise 2 · Identité & Équipe',
      title: `Presque prêt${commaName} ! Configurons ${params.categoryTitle}`,
      subtext: '',
    };
  }
  return {
    eyebrow: '🏢 Required Setup 2 · Business Identity',
    title: `Almost ready${commaName}! Let’s tailor ${params.categoryTitle}`,
    subtext: '',
  };
}

export function getStage10Greeting(params: {
  fullName?: string;
  workspaceName?: string;
  categoryTitle: string;
  language: SupportedLanguage;
}): StageGreetingCopy {
  const firstName = extractGreetingFirstName(params.fullName);
  const commaName = firstName ? `, ${firstName}` : '';
  const arName = firstName ? ` يا ${firstName}` : '';

  if (params.language === 'ar') {
    return {
      eyebrow: '💎 المرحلة الإلزامية 3 · اختيار الباقة',
      title: `اختر باقتك المناسبة${arName}`,
      subtext: '',
    };
  }
  if (params.language === 'fr') {
    return {
      eyebrow: '💎 Étape requise 3 · Votre forfait',
      title: `Choisissez votre forfait${commaName}`,
      subtext: '',
    };
  }
  return {
    eyebrow: '💎 Required Setup 3 · Your Plan',
    title: `Choose your plan${commaName}`,
    subtext: '',
  };
}

export function getStage11Greeting(params: {
  fullName?: string;
  workspaceName?: string;
  categoryTitle: string;
  language: SupportedLanguage;
}): StageGreetingCopy {
  const firstName = extractGreetingFirstName(params.fullName);
  const commaName = firstName ? `, ${firstName}` : '';
  const arName = firstName ? ` يا ${firstName}` : '';
  const biz = (params.workspaceName || '').trim();

  if (params.language === 'ar') {
    return {
      eyebrow: '🚀 جاهز للانطلاق',
      title: biz
        ? `أهلاً بك${arName}! مساحة «${biz}» جاهزة بالكامل`
        : `أهلاً بك${arName}! مساحتك في قطاع ${params.categoryTitle} جاهزة`,
      subtext: '',
    };
  }
  if (params.language === 'fr') {
    return {
      eyebrow: '🚀 Prêt au décollage',
      title: biz
        ? `Bienvenue${commaName} ! « ${biz} » est prêt`
        : `Bienvenue${commaName} ! Votre espace ${params.categoryTitle} est prêt`,
      subtext: '',
    };
  }
  return {
    eyebrow: '🚀 Ready for Launch',
    title: biz
      ? `Welcome aboard${commaName}! ${biz} is ready`
      : `Welcome aboard${commaName}! Your ${params.categoryTitle} space is ready`,
    subtext: '',
  };
}

export interface OnboardingInferenceInputs {
  selectedTradeCategory?: BusinessCategory | null;
  dailyWorkflow?: string | null;
  primaryFrustration?: string | null;
  selectedGoalId?: string | null;
  teamScale?: OnboardingTeamScale | null;
  settlementStyle?: string | null;
  catalogSearchQuery?: string;
}

export interface OnboardingVerticalInferenceResult {
  recommendedCategory: BusinessCategory;
  hasSignal: boolean;
  confidencePercent: number;
  scores: Record<BusinessCategory, number>;
}

export const ALL_16_ONBOARDING_CATEGORIES = Object.keys(CATEGORY_METADATA) as BusinessCategory[];

export function scoreOnboardingVerticalRecommendation(
  inputs: OnboardingInferenceInputs
): OnboardingVerticalInferenceResult {
  const scores = ALL_16_ONBOARDING_CATEGORIES.reduce((acc, cat) => {
    acc[cat] = 0;
    return acc;
  }, {} as Record<BusinessCategory, number>);

  const addScore = (cat: BusinessCategory, points: number) => {
    if (scores[cat] !== undefined) {
      scores[cat] += points;
    }
  };

  let signalCount = 0;

  // 1. Direct exact trade chosen in Step 6 (highest authority)
  if (inputs.selectedTradeCategory && scores[inputs.selectedTradeCategory] !== undefined) {
    addScore(inputs.selectedTradeCategory, 100);
    signalCount++;
  }

  // 2. Catalog search query intent (Step 6 search box)
  const query = (inputs.catalogSearchQuery || '').trim();
  if (query.length >= 2) {
    signalCount++;
    const matchedTrades = searchBusinessCatalog(query);
    const seenSearchCats = new Set<BusinessCategory>();
    for (const trade of matchedTrades) {
      if (!seenSearchCats.has(trade.category)) {
        seenSearchCats.add(trade.category);
        addScore(trade.category, seenSearchCats.size === 1 ? 34 : 18);
        if (seenSearchCats.size >= 3) break;
      }
    }

    // Token-level catalog scan ensures multi-word queries accurately resolve all 16 verticals
    const normalizedTokens = query
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .split(/[\s,.;:/-]+/)
      .filter((tok) => tok.length >= 4);

    if (normalizedTokens.length > 0) {
      const tokenHitsByCat = new Map<BusinessCategory, number>();
      for (const tok of normalizedTokens) {
        for (const trade of FULL_16_VERTICAL_CATALOG) {
          const hay = `${trade.name.fr} ${trade.name.en} ${trade.name.ar} ${trade.keywords.join(' ')}`
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');
          if (hay.includes(tok)) {
            tokenHitsByCat.set(trade.category, (tokenHitsByCat.get(trade.category) ?? 0) + 1);
          }
        }
      }
      const topTokenCats = Array.from(tokenHitsByCat.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3);
      topTokenCats.forEach(([cat, hits], idx) => {
        const bonus = idx === 0 ? Math.min(48, 18 + hits * 4) : Math.min(26, 8 + hits * 2);
        addScore(cat, bonus);
      });
    }

    const directMatch = findCategoryByBusinessSearch(query);
    if (directMatch && scores[directMatch.category] !== undefined) {
      addScore(directMatch.category, 20);
    }
  }

  // 3. Daily customer & operational workflow (Step 3)
  if (inputs.dailyWorkflow) {
    signalCount++;
    switch (inputs.dailyWorkflow) {
      case 'walkin_pos':
        addScore('pos_inventory', 32);
        addScore('auto_garage', 12);
        addScore('agriculture_farming', 8);
        break;
      case 'appointment_schedule':
        addScore('appointment_service', 30);
        addScore('rental_booking', 22);
        addScore('real_estate', 18);
        addScore('auto_garage', 16);
        addScore('legal_accounting', 16);
        break;
      case 'membership_turnstile':
        addScore('membership_session', 32);
        addScore('education_cohort', 24);
        addScore('rental_booking', 10);
        break;
      case 'project_deliverables':
        addScore('project_milestone', 30);
        addScore('freelance_solo', 28);
        addScore('construction_contractor', 24);
        addScore('legal_accounting', 20);
        addScore('manufacturing_production', 18);
        break;
      case 'patient_queue':
        addScore('medical_clinic', 36);
        addScore('appointment_service', 12);
        break;
      case 'wholesale_dispatch':
        addScore('trading_commercial', 32);
        addScore('logistics_delivery', 28);
        addScore('manufacturing_production', 20);
        addScore('agriculture_farming', 18);
        break;
    }
  }

  // 4. Primary operational frustration (Step 1)
  if (inputs.primaryFrustration) {
    signalCount++;
    switch (inputs.primaryFrustration) {
      case 'scheduling':
        addScore('appointment_service', 20);
        addScore('rental_booking', 18);
        addScore('education_cohort', 14);
        addScore('real_estate', 12);
        break;
      case 'inventory':
        addScore('pos_inventory', 20);
        addScore('manufacturing_production', 20);
        addScore('trading_commercial', 18);
        addScore('auto_garage', 16);
        addScore('agriculture_farming', 14);
        break;
      case 'billing_creep':
        addScore('project_milestone', 22);
        addScore('freelance_solo', 20);
        addScore('construction_contractor', 18);
        addScore('legal_accounting', 16);
        break;
      case 'postal_payments':
        addScore('education_cohort', 18);
        addScore('real_estate', 18);
        addScore('logistics_delivery', 16);
        addScore('membership_session', 14);
        break;
      case 'paper_records':
        addScore('medical_clinic', 24);
        addScore('legal_accounting', 20);
        addScore('auto_garage', 14);
        addScore('education_cohort', 12);
        break;
      case 'commercial_invoicing':
        addScore('trading_commercial', 22);
        addScore('construction_contractor', 20);
        addScore('manufacturing_production', 18);
        addScore('logistics_delivery', 16);
        addScore('real_estate', 14);
        break;
    }
  }

  // 5. Primary settlement & billing style (Step 5)
  if (inputs.settlementStyle) {
    signalCount++;
    switch (inputs.settlementStyle) {
      case 'pos_cash':
        addScore('pos_inventory', 18);
        addScore('appointment_service', 14);
        addScore('auto_garage', 12);
        addScore('agriculture_farming', 10);
        break;
      case 'b2b_tva':
        addScore('trading_commercial', 18);
        addScore('construction_contractor', 18);
        addScore('manufacturing_production', 16);
        addScore('legal_accounting', 16);
        addScore('logistics_delivery', 14);
        addScore('project_milestone', 12);
        break;
      case 'ccp_postal':
        addScore('education_cohort', 18);
        addScore('logistics_delivery', 16);
        addScore('real_estate', 14);
        addScore('membership_session', 12);
        break;
      case 'recurring_retainer':
        addScore('membership_session', 18);
        addScore('rental_booking', 18);
        addScore('real_estate', 16);
        addScore('freelance_solo', 14);
        addScore('education_cohort', 12);
        break;
    }
  }

  // 6. Business size & team scale (Step 4)
  if (inputs.teamScale) {
    signalCount++;
    switch (inputs.teamScale) {
      case 'solo':
        addScore('freelance_solo', 24);
        addScore('legal_accounting', 10);
        addScore('appointment_service', 8);
        addScore('real_estate', 8);
        break;
      case 'small':
        addScore('medical_clinic', 10);
        addScore('auto_garage', 10);
        addScore('appointment_service', 8);
        addScore('pos_inventory', 8);
        addScore('rental_booking', 8);
        break;
      case 'mid':
        addScore('education_cohort', 10);
        addScore('membership_session', 10);
        addScore('project_milestone', 10);
        addScore('trading_commercial', 10);
        addScore('logistics_delivery', 10);
        break;
      case 'large':
        addScore('construction_contractor', 16);
        addScore('manufacturing_production', 16);
        addScore('trading_commercial', 14);
        addScore('logistics_delivery', 14);
        addScore('agriculture_farming', 12);
        break;
    }
  }

  // 7. Strategic goal tie-breaker (Step 2)
  if (inputs.selectedGoalId) {
    signalCount++;
    switch (inputs.selectedGoalId) {
      case 'goal_structure_processes':
        addScore('manufacturing_production', 10);
        addScore('construction_contractor', 10);
        addScore('legal_accounting', 10);
        addScore('medical_clinic', 8);
        addScore('project_milestone', 8);
        break;
      case 'goal_connect_team':
        addScore('project_milestone', 10);
        addScore('logistics_delivery', 10);
        addScore('construction_contractor', 8);
        addScore('auto_garage', 8);
        addScore('real_estate', 8);
        break;
      case 'goal_secure_cashflow':
        addScore('pos_inventory', 10);
        addScore('trading_commercial', 10);
        addScore('education_cohort', 8);
        addScore('rental_booking', 8);
        addScore('agriculture_farming', 8);
        break;
      case 'goal_client_retention':
        addScore('membership_session', 10);
        addScore('appointment_service', 10);
        addScore('freelance_solo', 8);
        addScore('real_estate', 8);
        break;
    }
  }

  const ranked = ALL_16_ONBOARDING_CATEGORIES.map((category) => ({
    category,
    score: scores[category],
  })).sort((a, b) => b.score - a.score);

  const best = ranked[0];
  const second = ranked[1];
  const hasSignal = signalCount > 0 && best.score > 0;
  const recommendedCategory: BusinessCategory = hasSignal ? best.category : 'project_milestone';

  const margin = Math.max(0, best.score - (second?.score ?? 0));
  const confidencePercent = !hasSignal
    ? 0
    : Math.min(99, Math.max(62, Math.round(64 + Math.min(margin, 50) * 0.65)));

  return {
    recommendedCategory,
    hasSignal,
    confidencePercent,
    scores,
  };
}

