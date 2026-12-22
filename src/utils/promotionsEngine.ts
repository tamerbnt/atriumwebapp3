import type {
  BusinessCategory,
  CategoryPromotion,
  PromotionAppliesTo,
  PromotionDiscountType,
  PromotionRedemption,
  PromotionStatus,
  SupportedLanguage,
} from '../types/index';
import { isPromotionsFormuleEligibleCategory } from './settingsPolicyResolver';

export interface PromotionValidationInput {
  code?: string;
  name: string;
  discountType: PromotionDiscountType;
  discountValue: number;
  maxDiscountCapDzd?: number | null;
  minOrderAmountDzd: number;
  appliesTo: PromotionAppliesTo;
  targetIds?: string[];
  validFrom?: string | null;
  validTo?: string | null;
  happyHourStart?: string | null;
  happyHourEnd?: string | null;
  usageLimitTotal?: number | null;
  usageLimitPerCustomer?: number | null;
  autoApply: boolean;
}

export function getPromotionEffectiveStatus(
  promo: CategoryPromotion,
  now: Date = new Date()
): PromotionStatus {
  if (!promo.isActive) return 'paused';
  if (promo.usageLimitTotal != null && promo.usedCount >= promo.usageLimitTotal) {
    return 'exhausted';
  }
  const todayIso = now.toISOString().slice(0, 10);
  if (promo.validFrom && todayIso < promo.validFrom.slice(0, 10)) {
    return 'scheduled';
  }
  if (promo.validTo && todayIso > promo.validTo.slice(0, 10)) {
    return 'expired';
  }
  return 'active';
}

function isValidTimeHHMM(val?: string | null): boolean {
  if (!val) return true;
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(val.trim());
}

export function validateCategoryPromotion(
  input: PromotionValidationInput,
  existingPromotions: CategoryPromotion[],
  editingId: string | null,
  language: SupportedLanguage = 'fr'
): Record<string, string> {
  const L = (en: string, fr: string, ar: string) =>
    language === 'ar' ? ar : language === 'fr' ? fr : en;
  const errors: Record<string, string> = {};

  if (!input.name || input.name.trim().length < 2) {
    errors.name = L(
      'Promotion name must be at least 2 characters.',
      'Le nom de la promotion doit contenir au moins 2 caractères.',
      'يجب أن يتكون اسم العرض من حرفين على الأقل.'
    );
  }

  const normalizedCode = (input.code || '').trim().toUpperCase();
  if (!input.autoApply && !normalizedCode) {
    errors.code = L(
      'Promo code is required when auto-apply is disabled.',
      'Un code promo est requis si l’application automatique est désactivée.',
      'رمز العرض مطلوب عند تعطيل التطبيق التلقائي.'
    );
  } else if (normalizedCode) {
    if (!/^[A-Z0-9_-]{2,24}$/.test(normalizedCode)) {
      errors.code = L(
        'Promo code must be 2–24 alphanumeric characters (- or _ allowed).',
        'Le code promo doit contenir 2 à 24 caractères alphanumériques (- ou _ autorisés).',
        'يجب أن يكون رمز العرض من 2 إلى 24 حرفًا أو رقمًا.'
      );
    } else {
      const duplicate = existingPromotions.some(
        (p) => p.id !== editingId && (p.code || '').trim().toUpperCase() === normalizedCode
      );
      if (duplicate) {
        errors.code = L(
          'This promo code already exists for this business.',
          'Ce code promo existe déjà pour cette entreprise.',
          'رمز العرض هذا مستخدم بالفعل لهذه المؤسسة.'
        );
      }
    }
  }

  const val = Number(input.discountValue);
  if (!Number.isFinite(val) || val <= 0) {
    errors.discountValue = L(
      'Discount value must be greater than zero.',
      'La valeur de remise doit être supérieure à zéro.',
      'يجب أن تكون قيمة الخصم أكبر من الصفر.'
    );
  } else if (input.discountType === 'percent' && val > 100) {
    errors.discountValue = L(
      'Percentage discount cannot exceed 100%.',
      'La remise en pourcentage ne peut pas dépasser 100%.',
      'لا يمكن أن تتجاوز نسبة الخصم 100%.'
    );
  }

  if (input.minOrderAmountDzd < 0 || !Number.isFinite(Number(input.minOrderAmountDzd))) {
    errors.minOrderAmountDzd = L(
      'Minimum order cannot be negative.',
      'Le montant minimum ne peut pas être négatif.',
      'الحد الأدنى للطلب لا يمكن أن يكون سالبًا.'
    );
  }

  if (
    input.maxDiscountCapDzd != null &&
    (Number(input.maxDiscountCapDzd) < 0 || !Number.isFinite(Number(input.maxDiscountCapDzd)))
  ) {
    errors.maxDiscountCapDzd = L(
      'Max discount cap cannot be negative.',
      'Le plafond de remise ne peut pas être négatif.',
      'الحد الأقصى للخصم لا يمكن أن يكون سالبًا.'
    );
  }

  if (input.validFrom && input.validTo && input.validTo < input.validFrom) {
    errors.validTo = L(
      'End date cannot be earlier than start date.',
      'La date de fin ne peut pas précéder la date de début.',
      'تاريخ الانتهاء لا يمكن أن يسبق تاريخ البدء.'
    );
  }

  if (!isValidTimeHHMM(input.happyHourStart) || !isValidTimeHHMM(input.happyHourEnd)) {
    errors.happyHourStart = L(
      'Happy-hour times must follow HH:MM format.',
      'Les horaires Happy Hour doivent être au format HH:MM.',
      'يجب أن يكون وقت العرض بصيغة HH:MM.'
    );
  } else if (
    (input.happyHourStart && !input.happyHourEnd) ||
    (!input.happyHourStart && input.happyHourEnd)
  ) {
    errors.happyHourStart = L(
      'Specify both start and end hours for the time window.',
      'Indiquez l’heure de début et l’heure de fin pour la plage horaire.',
      'يرجى تحديد وقت البداية والنهاية للفترة الزمنية.'
    );
  } else if (
    input.happyHourStart &&
    input.happyHourEnd &&
    input.happyHourEnd <= input.happyHourStart
  ) {
    errors.happyHourStart = L(
      'Happy-hour end time must be after start time.',
      'L’heure de fin doit être postérieure à l’heure de début.',
      'يجب أن يكون وقت الانتهاء بعد وقت البداية.'
    );
  }

  if (
    input.usageLimitTotal != null &&
    (!Number.isFinite(Number(input.usageLimitTotal)) || Number(input.usageLimitTotal) < 1)
  ) {
    errors.usageLimitTotal = L(
      'Total usage limit must be at least 1.',
      'La limite totale d’utilisation doit être au moins 1.',
      'يجب أن يكون الحد الإجمالي للاستخدام 1 على الأقل.'
    );
  }

  if (
    input.usageLimitPerCustomer != null &&
    (!Number.isFinite(Number(input.usageLimitPerCustomer)) ||
      Number(input.usageLimitPerCustomer) < 1)
  ) {
    errors.usageLimitPerCustomer = L(
      'Per-customer limit must be at least 1.',
      'La limite par client doit être au moins 1.',
      'يجب أن يكون الحد لكل عميل 1 على الأقل.'
    );
  }

  if (
    input.appliesTo !== 'all' &&
    (!Array.isArray(input.targetIds) || input.targetIds.length === 0)
  ) {
    errors.targetIds = L(
      'Select at least one target item or formule when targeting is restricted.',
      'Sélectionnez au moins un élément cible ou passez sur "Tout le catalogue".',
      'حدد عنصرًا واحدًا على الأقل أو اختر تطبيق العرض على الكل.'
    );
  }

  return errors;
}

export function computeSinglePromotionDiscountDzd(
  promo: CategoryPromotion,
  subtotalHtDzd: number
): number {
  const safeSubtotal = Math.max(0, Number(subtotalHtDzd) || 0);
  if (safeSubtotal <= 0) return 0;

  let raw = 0;
  if (promo.discountType === 'percent') {
    raw = Math.round(safeSubtotal * (Math.min(100, Math.max(0, promo.discountValue)) / 100));
    if (promo.maxDiscountCapDzd != null && promo.maxDiscountCapDzd > 0) {
      raw = Math.min(raw, promo.maxDiscountCapDzd);
    }
  } else {
    raw = Math.round(Math.max(0, promo.discountValue));
  }
  return Math.max(0, Math.min(safeSubtotal, raw));
}

function isWithinSchedule(promo: CategoryPromotion, now: Date): boolean {
  const todayIso = now.toISOString().slice(0, 10);
  if (promo.validFrom && todayIso < promo.validFrom.slice(0, 10)) return false;
  if (promo.validTo && todayIso > promo.validTo.slice(0, 10)) return false;

  if (Array.isArray(promo.activeDaysOfWeek) && promo.activeDaysOfWeek.length > 0) {
    const day = now.getDay();
    if (!promo.activeDaysOfWeek.includes(day)) return false;
  }

  if (promo.happyHourStart && promo.happyHourEnd) {
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    if (hhmm < promo.happyHourStart || hhmm > promo.happyHourEnd) return false;
  }

  return true;
}

function matchesTargetScope(
  promo: CategoryPromotion,
  itemIds: string[] = [],
  formuleIds: string[] = []
): boolean {
  if (promo.appliesTo === 'all') return true;
  const targets = new Set(promo.targetIds || []);
  if (targets.size === 0) return true;
  if (promo.appliesTo === 'specific_formules') {
    return formuleIds.some((id) => targets.has(id));
  }
  return itemIds.some((id) => targets.has(id)) || formuleIds.some((id) => targets.has(id));
}

function checkPromotionEligibility(params: {
  promo: CategoryPromotion;
  redemptions: PromotionRedemption[];
  branchId?: string | null;
  partyId?: string | null;
  customerName?: string | null;
  subtotalHtDzd: number;
  itemIds?: string[];
  formuleIds?: string[];
  now: Date;
  language: SupportedLanguage;
}): { ok: true } | { ok: false; reason: string } {
  const {
    promo,
    redemptions,
    branchId,
    partyId,
    customerName,
    subtotalHtDzd,
    itemIds,
    formuleIds,
    now,
    language,
  } = params;
  const L = (en: string, fr: string, ar: string) =>
    language === 'ar' ? ar : language === 'fr' ? fr : en;

  if (!promo.isActive) {
    return { ok: false, reason: L('Promotion is paused.', 'Promotion en pause.', 'العرض متوقف مؤقتًا.') };
  }

  if (promo.branchId && branchId && promo.branchId !== branchId) {
    return {
      ok: false,
      reason: L('Not valid for this branch.', 'Non valide pour cette succursale.', 'غير صالح لهذا الفرع.'),
    };
  }

  if (!isWithinSchedule(promo, now)) {
    return {
      ok: false,
      reason: L(
        'Promotion is outside its active schedule.',
        'Promotion hors période ou plage horaire active.',
        'العرض خارج الفترة أو التوقيت المحدد.'
      ),
    };
  }

  if (promo.usageLimitTotal != null && promo.usedCount >= promo.usageLimitTotal) {
    return {
      ok: false,
      reason: L('Usage quota reached.', 'Quota d’utilisation atteint.', 'تم بلوغ الحد الأقصى للاستخدام.'),
    };
  }

  if (promo.usageLimitPerCustomer != null && (partyId || customerName)) {
    const normalizedCustomer = (customerName || '').trim().toLowerCase();
    const customerUses = redemptions.filter((r) => {
      if (r.promotionId !== promo.id) return false;
      if (partyId && r.partyId) return r.partyId === partyId;
      if (normalizedCustomer && r.customerName) {
        return r.customerName.trim().toLowerCase() === normalizedCustomer;
      }
      return false;
    }).length;
    if (customerUses >= promo.usageLimitPerCustomer) {
      return {
        ok: false,
        reason: L(
          'Customer limit reached for this promotion.',
          'Limite par client atteinte pour cette offre.',
          'بلغ العميل الحد المسموح به لهذا العرض.'
        ),
      };
    }
  }

  if (subtotalHtDzd < (promo.minOrderAmountDzd || 0)) {
    return {
      ok: false,
      reason: L(
        `Minimum order of ${promo.minOrderAmountDzd.toLocaleString()} required.`,
        `Minimum de commande de ${promo.minOrderAmountDzd.toLocaleString()} requis.`,
        `الحد الأدنى للطلب ${promo.minOrderAmountDzd.toLocaleString()} مطلوب.`
      ),
    };
  }

  if (!matchesTargetScope(promo, itemIds, formuleIds)) {
    return {
      ok: false,
      reason: L(
        'Does not apply to selected items or formule.',
        'Ne s’applique pas aux articles/formules sélectionnés.',
        'لا ينطبق على العناصر أو الصيغة المختارة.'
      ),
    };
  }

  return { ok: true };
}

export interface AppliedPromotionBreakdown {
  promotion: CategoryPromotion;
  discountDzd: number;
  mode: 'auto' | 'manual_code';
}

export interface PromotionEvaluationResult {
  eligibleCategory: boolean;
  appliedPromotions: AppliedPromotionBreakdown[];
  totalDiscountHtDzd: number;
  netSubtotalHtDzd: number;
  originalTvaDzd: number;
  netTvaDzd: number;
  tvaSavedDzd: number;
  netPayableTtcDzd: number;
  manualCodeError: string | null;
  matchedManualCode: string | null;
}

export function evaluateApplicablePromotions(params: {
  promotions: CategoryPromotion[];
  redemptions?: PromotionRedemption[];
  category: BusinessCategory;
  branchId?: string | null;
  partyId?: string | null;
  customerName?: string | null;
  subtotalHtDzd: number;
  tvaRate?: number;
  itemIds?: string[];
  formuleIds?: string[];
  manualCode?: string | null;
  language?: SupportedLanguage;
  now?: Date;
}): PromotionEvaluationResult {
  const {
    promotions,
    redemptions = [],
    category,
    branchId,
    partyId,
    customerName,
    subtotalHtDzd,
    tvaRate = 19,
    itemIds = [],
    formuleIds = [],
    manualCode,
    language = 'fr',
    now = new Date(),
  } = params;

  const safeSubtotal = Math.max(0, Math.round(Number(subtotalHtDzd) || 0));
  const safeTva = Math.max(0, Number(tvaRate) || 0);
  const originalTvaDzd = Math.round(safeSubtotal * (safeTva / 100));

  if (!isPromotionsFormuleEligibleCategory(category)) {
    return {
      eligibleCategory: false,
      appliedPromotions: [],
      totalDiscountHtDzd: 0,
      netSubtotalHtDzd: safeSubtotal,
      originalTvaDzd,
      netTvaDzd: originalTvaDzd,
      tvaSavedDzd: 0,
      netPayableTtcDzd: safeSubtotal + originalTvaDzd,
      manualCodeError: null,
      matchedManualCode: null,
    };
  }

  const L = (en: string, fr: string, ar: string) =>
    language === 'ar' ? ar : language === 'fr' ? fr : en;

  const normalizedManualCode = (manualCode || '').trim().toUpperCase();
  let manualCodeError: string | null = null;
  let manualEntry: AppliedPromotionBreakdown | null = null;

  if (normalizedManualCode) {
    const foundByCode = promotions.find(
      (p) => (p.code || '').trim().toUpperCase() === normalizedManualCode
    );
    if (!foundByCode) {
      manualCodeError = L('Unknown promo code.', 'Code promo introuvable.', 'رمز العرض غير موجود.');
    } else {
      const check = checkPromotionEligibility({
        promo: foundByCode,
        redemptions,
        branchId,
        partyId,
        customerName,
        subtotalHtDzd: safeSubtotal,
        itemIds,
        formuleIds,
        now,
        language,
      });
      if (!check.ok) {
        manualCodeError = check.reason;
      } else {
        const d = computeSinglePromotionDiscountDzd(foundByCode, safeSubtotal);
        if (d > 0) {
          manualEntry = { promotion: foundByCode, discountDzd: d, mode: 'manual_code' };
        }
      }
    }
  }

  const eligibleAutoPromos = promotions
    .filter((p) => p.autoApply && (!manualEntry || p.id !== manualEntry.promotion.id))
    .filter((p) =>
      checkPromotionEligibility({
        promo: p,
        redemptions,
        branchId,
        partyId,
        customerName,
        subtotalHtDzd: safeSubtotal,
        itemIds,
        formuleIds,
        now,
        language,
      }).ok
    )
    .map((p) => ({
      promotion: p,
      discountDzd: computeSinglePromotionDiscountDzd(p, safeSubtotal),
      mode: 'auto' as const,
    }))
    .filter((x) => x.discountDzd > 0);

  const selected: AppliedPromotionBreakdown[] = [];

  if (manualEntry && !manualEntry.promotion.stackable) {
    selected.push(manualEntry);
  } else {
    if (manualEntry) {
      selected.push(manualEntry);
    }
    const stackableAutos = eligibleAutoPromos.filter((x) => x.promotion.stackable);
    const exclusiveAutos = eligibleAutoPromos
      .filter((x) => !x.promotion.stackable)
      .sort((a, b) => b.discountDzd - a.discountDzd);

    const stackableAutoSum = stackableAutos.reduce((sum, x) => sum + x.discountDzd, 0);
    const bestExclusive = exclusiveAutos[0];

    if (manualEntry) {
      // Manual code is stackable here: combine only with stackable auto offers
      selected.push(...stackableAutos);
    } else if (bestExclusive && bestExclusive.discountDzd >= stackableAutoSum) {
      selected.push(bestExclusive);
    } else {
      selected.push(...stackableAutos);
    }
  }

  // Clamp sequential total discount to subtotalHtDzd cleanly
  let remainingHt = safeSubtotal;
  const clampedBreakdown: AppliedPromotionBreakdown[] = [];
  for (const item of selected) {
    if (remainingHt <= 0) break;
    const rawOnRemaining =
      item.promotion.discountType === 'percent'
        ? computeSinglePromotionDiscountDzd(item.promotion, remainingHt)
        : Math.min(remainingHt, item.discountDzd);
    const applied = Math.max(0, Math.min(remainingHt, rawOnRemaining));
    if (applied > 0) {
      clampedBreakdown.push({ ...item, discountDzd: applied });
      remainingHt -= applied;
    }
  }

  const totalDiscountHtDzd = Math.min(
    safeSubtotal,
    clampedBreakdown.reduce((sum, x) => sum + x.discountDzd, 0)
  );
  const netSubtotalHtDzd = Math.max(0, safeSubtotal - totalDiscountHtDzd);
  const netTvaDzd = Math.round(netSubtotalHtDzd * (safeTva / 100));
  const tvaSavedDzd = Math.max(0, originalTvaDzd - netTvaDzd);
  const netPayableTtcDzd = netSubtotalHtDzd + netTvaDzd;

  return {
    eligibleCategory: true,
    appliedPromotions: clampedBreakdown,
    totalDiscountHtDzd,
    netSubtotalHtDzd,
    originalTvaDzd,
    netTvaDzd,
    tvaSavedDzd,
    netPayableTtcDzd,
    manualCodeError,
    matchedManualCode: manualEntry ? manualEntry.promotion.code || normalizedManualCode : null,
  };
}
