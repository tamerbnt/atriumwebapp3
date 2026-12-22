import type {
  BusinessCategory,
  CrmParty,
  RewardEventItemSnapshot,
  RewardEventRecord,
  RewardGrantKind,
  RewardLedgerCurrencyKind,
  RewardLedgerEntry,
  RewardProgram,
  RewardReplaySimulationResult,
  RewardRule,
  RewardRuleSpec,
  RewardsPolicyConfig,
  RewardTier,
  RewardTriggerType,
  RewardWallet,
  SupportedLanguage,
} from '../types/index';
import { centimesToDzd, dzdToCentimes, multiplyCentimes } from './money';

export const REGULATED_REWARD_CATEGORIES: ReadonlySet<BusinessCategory> = new Set([
  'medical_clinic',
  'legal_accounting',
]);

export function isRegulatedRewardCategory(category: BusinessCategory): boolean {
  return REGULATED_REWARD_CATEGORIES.has(category);
}

export function getDefaultRewardsPolicy(
  businessId: string,
  category: BusinessCategory,
  accountId?: string
): RewardsPolicyConfig {
  const isRegulated = isRegulatedRewardCategory(category);
  const defaultCurrencyMode =
    category === 'appointment_service' || category === 'pos_inventory'
      ? 'points'
      : category === 'auto_garage'
      ? 'stamps'
      : 'credit_centimes';

  return {
    accountId,
    businessId,
    isEnabled: !isRegulated,
    walletScope: 'business',
    crossBranchRedeem: true,
    crossBranchSettlement: 'issuing_branch',
    qrPublicVisibility: 'points_stamps_only',
    sharedPhonePolicy: 'per_person_wallet',
    mergeBalancePolicy: 'auto_sum_with_threshold',
    offlineRedemptionMode: 'online_only',
    offlineWalletCapCentimes: 200000, // 2,000 DZD
    defaultCurrencyMode,
    pointUnitValueCentimes: 1000, // 10 DZD per point (matches legacy Salon ratio)
    manualGrantPinRequired: true,
    manualGrantApprovalThresholdCentimes: 200000, // 2,000 DZD requires dual approval
    staffDailyGrantCapCentimes: 1000000, // 10,000 DZD per staff/day
    expiryNoticeDays: 14,
    blockSilentExpiry: true,
    notificationChannels: {
      receipt: true,
      qr: true,
      whatsapp: false,
      email: false,
    },
    taxDiscountMode: 'pre_tax_discount',
    scfLiabilityAccount: '419800',
    scfExpenseAccount: '709000',
    scfBreakageAccount: '758000',
    excludeChifaThirdParty: true,
    excludeCarpaEscrow: true,
    excludeRentalDeposits: true,
    excludeCodPrincipal: true,
    regulatedVerticalUnlocked: false,
  };
}

export function isRewardsActiveForBusiness(
  category: BusinessCategory,
  policy?: RewardsPolicyConfig | null
): boolean {
  if (!policy || !policy.isEnabled) return false;
  if (isRegulatedRewardCategory(category) && !policy.regulatedVerticalUnlocked) {
    return false;
  }
  return true;
}

export interface RewardRecipeTemplate {
  key: string;
  category: BusinessCategory;
  nameEn: string;
  nameFr: string;
  nameAr: string;
  descriptionEn: string;
  descriptionFr: string;
  descriptionAr: string;
  triggerType: RewardTriggerType;
  ruleSpec: RewardRuleSpec;
  requiresComplianceUnlock?: boolean;
}

export const REWARD_RECIPE_TEMPLATES: readonly RewardRecipeTemplate[] = [
  {
    key: 'pos_stamp_10th_free',
    category: 'pos_inventory',
    nameEn: '10th Visit / Coffee Stamp Card',
    nameFr: 'Carte Tampon 10e Passage Offert',
    nameAr: 'بطاقة الأختام: الزيارة 10 مجانية',
    descriptionEn: 'Award 1 stamp per paid sale over 300 DZD; 10 stamps unlock a free reward voucher.',
    descriptionFr: 'Attribue 1 tampon par vente payée dès 300 DA ; 10 tampons débloquent un bon offert.',
    descriptionAr: 'منح ختم واحد لكل عملية شراء مدفوعة فوق 300 دج؛ 10 أختام تمنح قسيمة مجانية.',
    triggerType: 'sale_paid',
    ruleSpec: {
      conditions: { minAmountCentimes: 30000 },
      grant: { kind: 'stamps', mode: 'fixed', value: 1, unitValueCentimes: 3500 },
      limits: { maxGrantsPerCustomerPeriod: 2, customerCapPeriodDays: 1, expiryDays: 180 },
    },
  },
  {
    key: 'pos_points_cashback',
    category: 'pos_inventory',
    nameEn: 'Retail Points (1 pt / 1,000 DZD)',
    nameFr: 'Points Fidélité (1 pt / 1 000 DA)',
    nameAr: 'نقاط الولاء (نقطة لكل 1000 دج)',
    descriptionEn: 'Earn 1 point (worth 10 DZD) per 1,000 DZD spent on settled sales.',
    descriptionFr: 'Gagnez 1 point (valeur 10 DA) par tranche de 1 000 DA réglée.',
    descriptionAr: 'اكسب نقطة واحدة (بقيمة 10 دج) عن كل 1000 دج مدفوعة.',
    triggerType: 'sale_paid',
    ruleSpec: {
      conditions: { minAmountCentimes: 100000 },
      grant: { kind: 'points', mode: 'per_1000_dzd', value: 1, unitValueCentimes: 1000 },
      limits: { expiryDays: 365 },
    },
  },
  {
    key: 'salon_rebook_points',
    category: 'appointment_service',
    nameEn: 'Salon Visit & Rebooking Bonus',
    nameFr: 'Points Visite & Fidélité Salon',
    nameAr: 'نقاط زيارة الصالون وإعادة الحجز',
    descriptionEn: 'Award 1 point per 1,000 DZD on completed appointments (1 pt = 10 DZD).',
    descriptionFr: 'Attribue 1 point par 1 000 DA sur chaque prestation clôturée (1 pt = 10 DA).',
    descriptionAr: 'منح نقطة لكل 1000 دج عند إتمام الموعد (نقطة = 10 دج).',
    triggerType: 'appointment_completed',
    ruleSpec: {
      conditions: { minAmountCentimes: 50000 },
      grant: { kind: 'points', mode: 'per_1000_dzd', value: 1, unitValueCentimes: 1000 },
      limits: { expiryDays: 365 },
    },
  },
  {
    key: 'gym_attendance_streak',
    category: 'membership_session',
    nameEn: '12-Visit Attendance Streak (+5 Days)',
    nameFr: 'Série 12 Séances (+5 Jours Offerts)',
    nameAr: 'سلسلة 12 حصة (+5 أيام إضافية)',
    descriptionEn: 'Award +5 extra membership days when a member hits 12 check-ins within 30 days.',
    descriptionFr: 'Offre +5 jours d’abonnement lorsqu’un membre atteint 12 pointages en 30 jours.',
    descriptionAr: 'منح 5 أيام اشتراك إضافية عند تسجيل 12 دخولاً خلال 30 يوماً.',
    triggerType: 'streak_reached',
    ruleSpec: {
      conditions: { streakTargetCount: 12, periodDays: 30 },
      grant: { kind: 'extra_membership_days', mode: 'fixed', value: 5, unitValueCentimes: 10000 },
      limits: { maxGrantsPerCustomerPeriod: 1, customerCapPeriodDays: 30 },
    },
  },
  {
    key: 'gym_early_renewal',
    category: 'membership_session',
    nameEn: 'Renewal Bonus Credit (5%)',
    nameFr: 'Bonus Renouvellement (5% Avoir)',
    nameAr: 'مكافأة تجديد الاشتراك (5%)',
    descriptionEn: 'Give 5% reward credit on settled membership renewals.',
    descriptionFr: 'Offre 5% de crédit récompense sur tout renouvellement réglé.',
    descriptionAr: 'منح رصيد مكافأة بنسبة 5% عند تجديد الاشتراك المدفوع.',
    triggerType: 'membership_renewed',
    ruleSpec: {
      conditions: { minAmountCentimes: 200000 },
      grant: { kind: 'credit_centimes', mode: 'percent_of_spend', value: 5, unitValueCentimes: 1 },
      limits: { expiryDays: 180 },
    },
  },
  {
    key: 'project_milestone_rebate',
    category: 'project_milestone',
    nameEn: 'On-Time Milestone Retainer Credit',
    nameFr: 'Remise Acompte Jalon Réglé à Temps',
    nameAr: 'خصم تحفيزي لدفع المراحل في الوقت المحدد',
    descriptionEn: 'Grant 2% credit toward the next milestone invoice when paid on time.',
    descriptionFr: 'Attribue 2% de crédit sur la prochaine facture si le jalon est réglé à échéance.',
    descriptionAr: 'منح رصيد 2% للفاتورة القادمة عند الدفع قبل تاريخ الاستحقاق.',
    triggerType: 'milestone_approved',
    ruleSpec: {
      conditions: { minAmountCentimes: 1000000 },
      grant: { kind: 'credit_centimes', mode: 'percent_of_spend', value: 2, unitValueCentimes: 1 },
      limits: { expiryDays: 365 },
    },
  },
  {
    key: 'rental_repeat_credit',
    category: 'rental_booking',
    nameEn: 'Repeat Renter Credit (Excl. Deposit)',
    nameFr: 'Crédit Locataire Fidèle (Hors Caution)',
    nameAr: 'رصيد المستأجر المتكرر (باستثناء الضمان)',
    descriptionEn: 'Award 3% reward credit on settled rental charges (security deposit excluded).',
    descriptionFr: 'Offre 3% de crédit récompense sur la location réglée (caution exclue).',
    descriptionAr: 'منح رصيد 3% على مبالغ الإيجار المدفوعة مع استبعاد مبلغ الضمان.',
    triggerType: 'rental_settled',
    ruleSpec: {
      conditions: { minAmountCentimes: 500000 },
      grant: { kind: 'credit_centimes', mode: 'percent_of_spend', value: 3, unitValueCentimes: 1 },
      limits: { expiryDays: 365 },
    },
  },
  {
    key: 'edu_tuition_ontime',
    category: 'education_cohort',
    nameEn: 'Family Tuition On-Time Credit',
    nameFr: 'Bonus Scolarité Réglée à Temps',
    nameAr: 'مكافأة دفع رسوم التكوين في الوقت المحدد',
    descriptionEn: 'Award 500 DZD credit toward next module when tuition is paid on schedule.',
    descriptionFr: 'Accorde 500 DA de crédit pour le prochain module en cas de paiement ponctuel.',
    descriptionAr: 'منح رصيد 500 دج للدورة القادمة عند دفع الأقساط في موعدها.',
    triggerType: 'tuition_paid',
    ruleSpec: {
      conditions: { minAmountCentimes: 400000 },
      grant: { kind: 'credit_centimes', mode: 'fixed', value: 50000, unitValueCentimes: 1 },
      limits: { maxGrantsPerCustomerPeriod: 1, customerCapPeriodDays: 30, expiryDays: 365 },
    },
  },
  {
    key: 'freelance_invoice_ontime',
    category: 'freelance_solo',
    nameEn: 'On-Time Invoice & Referral Voucher',
    nameFr: 'Bon Facture Ponctuelle & Parrainage',
    nameAr: 'قسيمة الفاتورة المنتظمة والإحالة',
    descriptionEn: 'Issue 3% credit when a client settles their invoice on time.',
    descriptionFr: 'Accorde 3% de crédit lorsqu’un client règle sa facture avant échéance.',
    descriptionAr: 'منح رصيد 3% عند تسوية العميل للفاتورة قبل الأجل المحدد.',
    triggerType: 'invoice_paid_on_time',
    ruleSpec: {
      conditions: { minAmountCentimes: 500000 },
      grant: { kind: 'credit_centimes', mode: 'percent_of_spend', value: 3, unitValueCentimes: 1 },
      limits: { expiryDays: 365 },
    },
  },
  {
    key: 'trading_b2b_rebate',
    category: 'trading_commercial',
    nameEn: 'B2B Settled Volume Rebate (Ristourne)',
    nameFr: 'Ristourne Volume B2B (Factures Réglées)',
    nameAr: 'خصم الحجم التجاري للفواتير المسددة',
    descriptionEn: 'Award 1.5% rebate credit on settled invoices over 100,000 DZD (net of credit notes).',
    descriptionFr: 'Attribue 1,5% de ristourne sur factures réglées dès 100 000 DA (net d’avoirs).',
    descriptionAr: 'منح خصم 1.5% على الفواتير المدفوعة فوق 100,000 دج.',
    triggerType: 'invoice_paid_on_time',
    ruleSpec: {
      conditions: { minAmountCentimes: 10000000 },
      grant: { kind: 'credit_centimes', mode: 'percent_of_spend', value: 1.5, unitValueCentimes: 1 },
      limits: { expiryDays: 365 },
    },
  },
  {
    key: 'garage_service_stamps',
    category: 'auto_garage',
    nameEn: '4th Maintenance Visit Stamp Card',
    nameFr: 'Carte Entretien Auto (4e Vidange)',
    nameAr: 'بطاقة صيانة السيارات (الزيارة الرابعة)',
    descriptionEn: 'Collect 1 stamp per settled repair order; redeem for labor discount.',
    descriptionFr: 'Cumulez 1 tampon par ordre de réparation clôturé et réglé.',
    descriptionAr: 'اجمع ختماً عن كل أمر إصلاح مدفوع للحصول على تخفيض اليد العاملة.',
    triggerType: 'repair_order_settled',
    ruleSpec: {
      conditions: { minAmountCentimes: 300000 },
      grant: { kind: 'stamps', mode: 'fixed', value: 1, unitValueCentimes: 50000 },
      limits: { expiryDays: 540 },
    },
  },
  {
    key: 'realestate_rent_streak',
    category: 'real_estate',
    nameEn: 'On-Time Rent Quittance Credit',
    nameFr: 'Crédit Loyers Ponctuels',
    nameAr: 'رصيد الالتزام بدفع الإيجار في موعده',
    descriptionEn: 'Reward 1,000 DZD service credit on settled rent receipts.',
    descriptionFr: 'Accorde 1 000 DA de crédit services sur les quittances réglées à échéance.',
    descriptionAr: 'منح رصيد 1000 دج عن وصل الإيجار المدفوع في موعده.',
    triggerType: 'lease_rent_paid',
    ruleSpec: {
      conditions: { minAmountCentimes: 2000000 },
      grant: { kind: 'credit_centimes', mode: 'fixed', value: 100000, unitValueCentimes: 1 },
      limits: { maxGrantsPerCustomerPeriod: 1, customerCapPeriodDays: 28, expiryDays: 365 },
    },
  },
  {
    key: 'mfg_lot_rebate',
    category: 'manufacturing_production',
    nameEn: 'B2B Production Order Rebate',
    nameFr: 'Ristourne Commande Fabrication',
    nameAr: 'مكافأة طلبات التصنيع المكتملة',
    descriptionEn: 'Award 1% credit on delivered & settled manufacturing orders over 150,000 DZD.',
    descriptionFr: 'Attribue 1% de crédit sur les ordres livrés et réglés dès 150 000 DA.',
    descriptionAr: 'منح رصيد 1% على طلبات التصنيع المسلمة والمدفوعة فوق 150,000 دج.',
    triggerType: 'production_order_delivered',
    ruleSpec: {
      conditions: { minAmountCentimes: 15000000 },
      grant: { kind: 'credit_centimes', mode: 'percent_of_spend', value: 1, unitValueCentimes: 1 },
      limits: { expiryDays: 365 },
    },
  },
  {
    key: 'logistics_merchant_tier',
    category: 'logistics_delivery',
    nameEn: 'Merchant Parcel Volume Tier (Excl. COD)',
    nameFr: 'Palier Expéditeur (Hors Principal COD)',
    nameAr: 'مستوى حجم شحنات التاجر (باستثناء التحصيل)',
    descriptionEn: 'Earn 1 point per 1,000 DZD in settled delivery fees (merchant COD principal excluded).',
    descriptionFr: '1 point par 1 000 DA de frais de livraison facturés (principal COD exclu).',
    descriptionAr: 'نقطة عن كل 1000 دج من رسوم التوصيل المسددة مع استبعاد مبلغ التحصيل.',
    triggerType: 'shipment_settled_tier',
    ruleSpec: {
      conditions: { minAmountCentimes: 100000 },
      grant: { kind: 'points', mode: 'per_1000_dzd', value: 1, unitValueCentimes: 1000 },
      limits: { expiryDays: 365 },
    },
  },
  {
    key: 'contractor_decompte_rebate',
    category: 'construction_contractor',
    nameEn: 'Settled Décompte Loyalty Credit',
    nameFr: 'Avoir Fidélité Situation BTP Réglée',
    nameAr: 'رصيد الوفاء لكشوف الأشغال المسددة',
    descriptionEn: 'Award 0.5% credit on settled BTP décomptes over 500,000 DZD.',
    descriptionFr: 'Attribue 0,5% de crédit sur les situations BTP réglées dès 500 000 DA.',
    descriptionAr: 'منح 0.5% رصيد على وضعيات الأشغال المدفوعة فوق 500,000 دج.',
    triggerType: 'btp_decompte_settled',
    ruleSpec: {
      conditions: { minAmountCentimes: 50000000 },
      grant: { kind: 'credit_centimes', mode: 'percent_of_spend', value: 0.5, unitValueCentimes: 1 },
      limits: { expiryDays: 365 },
    },
  },
  {
    key: 'agri_wholesale_tonnage',
    category: 'agriculture_farming',
    nameEn: 'Wholesale Harvest Buyer Credit',
    nameFr: 'Ristourne Acheteur Gros Récolte',
    nameAr: 'مكافأة مشتري الجملة للمحاصيل',
    descriptionEn: 'Award 1% credit on settled wholesale weighbridge & harvest invoices.',
    descriptionFr: 'Attribue 1% de crédit sur les ventes gros et pesées réglées.',
    descriptionAr: 'منح 1% رصيد على فواتير الجملة والميزان المسددة.',
    triggerType: 'agri_wholesale_settled',
    ruleSpec: {
      conditions: { minAmountCentimes: 10000000 },
      grant: { kind: 'credit_centimes', mode: 'percent_of_spend', value: 1, unitValueCentimes: 1 },
      limits: { expiryDays: 365 },
    },
  },
  {
    key: 'medical_regulated_template',
    category: 'medical_clinic',
    nameEn: 'Preventive Checkup Recall (Compliance-Locked)',
    nameFr: 'Rappel Bilan Préventif (Verrouillé Déontologie)',
    nameAr: 'تذكير الفحص الوقائي (مقفل أخلاقياً)',
    descriptionEn: 'Disabled by default pending medical board (CNOM) adviser attestation.',
    descriptionFr: 'Désactivé par défaut jusqu’à attestation écrite de votre conseiller CNOM.',
    descriptionAr: 'معطل افتراضياً حتى تأكيد المستشار القانوني ومجلس الأخلاقيات.',
    triggerType: 'appointment_completed',
    requiresComplianceUnlock: true,
    ruleSpec: {
      conditions: { minAmountCentimes: 0 },
      grant: { kind: 'voucher', mode: 'fixed', value: 0, unitValueCentimes: 0, voucherExpiryDays: 90 },
      limits: { maxGrantsPerCustomerPeriod: 1, customerCapPeriodDays: 365 },
    },
  },
  {
    key: 'legal_regulated_template',
    category: 'legal_accounting',
    nameEn: 'Retainer Administrative Credit (Compliance-Locked)',
    nameFr: 'Remise Administrative (Verrouillé Barreau/Notariat)',
    nameAr: 'تخفيض إداري (مقفل مهنياً)',
    descriptionEn: 'Disabled by default pending Bar / Chamber / Order compliance attestation.',
    descriptionFr: 'Désactivé par défaut jusqu’à attestation de conformité Barreau / Chambre.',
    descriptionAr: 'معطل افتراضياً حتى موافقة المستشار المهني أو النقابة.',
    triggerType: 'invoice_paid_on_time',
    requiresComplianceUnlock: true,
    ruleSpec: {
      conditions: { minAmountCentimes: 0 },
      grant: { kind: 'credit_centimes', mode: 'fixed', value: 0, unitValueCentimes: 1 },
      limits: { maxGrantsPerCustomerPeriod: 1, customerCapPeriodDays: 365 },
    },
  },
];

export function getRecipesForCategory(category: BusinessCategory): RewardRecipeTemplate[] {
  const direct = REWARD_RECIPE_TEMPLATES.filter((r) => r.category === category);
  return direct.length > 0 ? direct : REWARD_RECIPE_TEMPLATES.slice(0, 2);
}

const TRIGGER_LABELS: Record<RewardTriggerType, { en: string; fr: string; ar: string }> = {
  sale_paid: { en: 'a POS sale is paid', fr: 'une vente caisse est réglée', ar: 'يتم دفع مبيعة في الصندوق' },
  appointment_completed: { en: 'an appointment is completed', fr: 'un rendez-vous est terminé', ar: 'يتم إتمام موعد' },
  checkin_recorded: { en: 'a check-in is recorded', fr: 'un passage est enregistré', ar: 'يتم تسجيل حضور' },
  class_attended: { en: 'a class is attended', fr: 'un cours est suivi', ar: 'يتم حضور حصة' },
  membership_renewed: { en: 'a membership is renewed', fr: 'un abonnement est renouvelé', ar: 'يتم تجديد اشتراك' },
  invoice_paid_on_time: { en: 'an invoice is paid on time', fr: 'une facture est payée à temps', ar: 'يتم دفع فاتورة في موعدها' },
  milestone_approved: { en: 'a project milestone is settled', fr: 'un jalon projet est réglé', ar: 'يتم تسديد مرحلة مشروع' },
  rental_settled: { en: 'a rental booking is settled', fr: 'une location est réglée', ar: 'يتم تسوية حجز إيجار' },
  tuition_paid: { en: 'tuition is paid', fr: 'les frais de formation sont payés', ar: 'يتم دفع رسوم التكوين' },
  repair_order_settled: { en: 'a repair order is settled', fr: 'un ordre de réparation est réglé', ar: 'يتم تسوية أمر إصلاح' },
  lease_rent_paid: { en: 'rent is paid on time', fr: 'un loyer est réglé à échéance', ar: 'يتم دفع الإيجار في وقته' },
  shipment_settled_tier: { en: 'shipments are settled', fr: 'des expéditions sont réglées', ar: 'يتم تسوية شحنات' },
  production_order_delivered: { en: 'a production order is delivered', fr: 'un ordre de fabrication est livré', ar: 'يتم تسليم طلب تصنيع' },
  btp_decompte_settled: { en: 'a BTP décompte is settled', fr: 'une situation BTP est réglée', ar: 'يتم تسديد كشف أشغال' },
  agri_wholesale_settled: { en: 'a harvest sale is settled', fr: 'une vente récolte est réglée', ar: 'يتم تسديد مبيعة محصول' },
  website_order_settled: { en: 'a website order is settled', fr: 'une commande site web est réglée', ar: 'يتم تأكيد ودفع طلب الموقع' },
  referral_converted: { en: 'a referral converts on first payment', fr: 'un parrainage est réglé', ar: 'يُكمل المُحال أول دفعة' },
  birthday: { en: 'it is the customer’s birthday', fr: 'c’est l’anniversaire du client', ar: 'يكون عيد ميلاد العميل' },
  anniversary: { en: 'it is the customer’s anniversary', fr: 'c’est la date anniversaire', ar: 'تحل ذكرى اشتراك العميل' },
  streak_reached: { en: 'an attendance streak is reached', fr: 'un objectif de série est atteint', ar: 'يتحقق هدف سلسلة الحضور' },
  review_submitted: { en: 'a verified review is recorded', fr: 'un avis vérifié est enregistré', ar: 'يتم تسجيل تقييم مؤكد' },
  manual_staff_grant: { en: 'staff grants a manual award', fr: 'le personnel attribue un bonus', ar: 'يمنح الموظف مكافأة يدوية' },
};

export function renderRulePlainSentence(
  rule: Pick<RewardRule, 'triggerType' | 'ruleSpec' | 'limitsSpec'>,
  lang: SupportedLanguage
): string {
  const tLabel = TRIGGER_LABELS[rule.triggerType]?.[lang] || rule.triggerType;
  const { conditions, grant, limits } = rule.ruleSpec;
  const minDzd = conditions.minAmountCentimes ? centimesToDzd(conditions.minAmountCentimes) : 0;

  let grantText = '';
  if (grant.kind === 'points') {
    grantText =
      grant.mode === 'per_1000_dzd'
        ? lang === 'ar'
          ? `${grant.value} نقطة لكل 1000 دج`
          : lang === 'fr'
          ? `${grant.value} pt / 1 000 DA`
          : `${grant.value} pt per 1,000 DZD`
        : lang === 'ar'
        ? `${grant.value} نقطة`
        : `${grant.value} pts`;
  } else if (grant.kind === 'stamps') {
    grantText = lang === 'ar' ? `${grant.value} ختم` : lang === 'fr' ? `${grant.value} tampon(s)` : `${grant.value} stamp(s)`;
  } else if (grant.kind === 'credit_centimes') {
    grantText =
      grant.mode === 'percent_of_spend'
        ? lang === 'ar'
          ? `رصيد ${grant.value}%`
          : `${grant.value}% credit`
        : `${centimesToDzd(grant.value).toLocaleString('en-US')} DZD`;
  } else if (grant.kind === 'extra_membership_days' || grant.kind === 'bonus_freeze_days') {
    grantText = lang === 'ar' ? `+${grant.value} أيام` : lang === 'fr' ? `+${grant.value} jours` : `+${grant.value} days`;
  } else if (grant.kind === 'discount_percent') {
    grantText = `-${grant.value}%`;
  } else if (grant.kind === 'discount_fixed_centimes') {
    grantText = `-${centimesToDzd(grant.value)} DZD`;
  } else {
    grantText = grant.targetItemLabel || grant.kind.replace(/_/g, ' ');
  }

  const effectiveLimits = limits || rule.limitsSpec || {};
  const capPart =
    effectiveLimits.maxGrantsPerCustomerPeriod && effectiveLimits.customerCapPeriodDays
      ? lang === 'ar'
        ? `بحد أقصى ${effectiveLimits.maxGrantsPerCustomerPeriod} كل ${effectiveLimits.customerCapPeriodDays} يوم`
        : lang === 'fr'
        ? `max ${effectiveLimits.maxGrantsPerCustomerPeriod} / ${effectiveLimits.customerCapPeriodDays}j`
        : `at most ${effectiveLimits.maxGrantsPerCustomerPeriod} per ${effectiveLimits.customerCapPeriodDays}d`
      : effectiveLimits.expiryDays
      ? lang === 'ar'
        ? `صالح ${effectiveLimits.expiryDays} يوم`
        : lang === 'fr'
        ? `valable ${effectiveLimits.expiryDays}j`
        : `expires in ${effectiveLimits.expiryDays}d`
      : '';

  const condPart =
    minDzd > 0
      ? lang === 'ar'
        ? `بمبلغ لا يقل عن ${minDzd.toLocaleString('en-US')} دج`
        : lang === 'fr'
        ? `dès ${minDzd.toLocaleString('en-US')} DA`
        : `over ${minDzd.toLocaleString('en-US')} DZD`
      : conditions.streakTargetCount
      ? lang === 'ar'
        ? `عند بلوغ ${conditions.streakTargetCount} مرة`
        : lang === 'fr'
        ? `dès ${conditions.streakTargetCount} passages`
        : `at ${conditions.streakTargetCount} visits`
      : '';

  if (lang === 'ar') {
    return `عندما ${tLabel}${condPart ? ` ${condPart}` : ''}، امنح ${grantText}${capPart ? ` (${capPart})` : ''}.`;
  }
  if (lang === 'fr') {
    return `Lorsque ${tLabel}${condPart ? ` (${condPart})` : ''}, attribuer ${grantText}${capPart ? ` · ${capPart}` : ''}.`;
  }
  return `When ${tLabel}${condPart ? ` (${condPart})` : ''}, give ${grantText}${capPart ? ` · ${capPart}` : ''}.`;
}

export interface EvaluatedRuleGrant {
  ruleId: string;
  programId: string;
  ruleVersion: number;
  currencyKind: RewardLedgerCurrencyKind;
  units: number;
  centimes: number;
  unitValueCentimes: number;
  liabilityCentimes: number;
  expiresAt?: string;
}

export function computeSingleRuleGrant(params: {
  rule: RewardRule;
  netEligibleCentimes: number;
  tierMultiplier?: number;
  nowIso?: string;
}): EvaluatedRuleGrant | null {
  const { rule, netEligibleCentimes, tierMultiplier = 1, nowIso = new Date().toISOString() } = params;
  const { grant, limits } = rule.ruleSpec;
  let units = 0;
  let centimes = 0;

  if (grant.kind === 'points' || grant.kind === 'stamps' || grant.kind === 'extra_membership_days' || grant.kind === 'bonus_freeze_days') {
    if (grant.mode === 'per_1000_dzd') {
      const blocks = Math.floor(Math.max(0, netEligibleCentimes) / 100000);
      units = Math.floor(blocks * grant.value * (grant.kind === 'points' ? tierMultiplier : 1));
    } else {
      units = Math.floor(grant.value * (grant.kind === 'points' ? tierMultiplier : 1));
    }
    if (units <= 0) return null;
  } else if (grant.kind === 'credit_centimes') {
    if (grant.mode === 'percent_of_spend') {
      centimes = multiplyCentimes(Math.max(0, netEligibleCentimes), grant.value / 100);
    } else {
      centimes = Math.max(0, Math.round(grant.value));
    }
    if (centimes <= 0) return null;
  } else {
    units = Math.max(1, Math.round(grant.value || 1));
  }

  const currencyKind: RewardLedgerCurrencyKind =
    grant.kind === 'points'
      ? 'points'
      : grant.kind === 'stamps'
      ? 'stamps'
      : grant.kind === 'credit_centimes'
      ? 'reward_credit'
      : grant.kind === 'extra_membership_days' || grant.kind === 'bonus_freeze_days'
      ? 'days'
      : 'gift';

  const liabilityCentimes =
    currencyKind === 'reward_credit'
      ? centimes
      : Math.max(0, units * Math.max(0, Math.round(grant.unitValueCentimes || 0)));

  const expDays = limits.expiryDays ?? rule.limitsSpec.expiryDays;
  const expiresAt =
    expDays && expDays > 0
      ? new Date(new Date(nowIso).getTime() + expDays * 86_400_000).toISOString()
      : undefined;

  return {
    ruleId: rule.id,
    programId: rule.programId,
    ruleVersion: rule.ruleVersion,
    currencyKind,
    units,
    centimes,
    unitValueCentimes: grant.kind === 'credit_centimes' ? 1 : Math.max(0, Math.round(grant.unitValueCentimes || 0)),
    liabilityCentimes,
    expiresAt,
  };
}

function matchesTimeWindow(occurredAtIso: string, daysOfWeek?: number[], startHhMm?: string, endHhMm?: string): boolean {
  const dt = new Date(occurredAtIso);
  if (Number.isNaN(dt.getTime())) return true;
  if (daysOfWeek && daysOfWeek.length > 0 && !daysOfWeek.includes(dt.getDay())) {
    return false;
  }
  if (startHhMm && endHhMm) {
    const hhmm = `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
    if (hhmm < startHhMm || hhmm > endHhMm) return false;
  }
  return true;
}

export function evaluateRewardRulesForEvent(params: {
  category: BusinessCategory;
  policy?: RewardsPolicyConfig | null;
  programs: RewardProgram[];
  rules: RewardRule[];
  event: Pick<
    RewardEventRecord,
    'eventType' | 'branchId' | 'partyId' | 'amountCentimes' | 'excludedCentimes' | 'items' | 'occurredAt'
  >;
  party?: CrmParty | null;
  tier?: RewardTier | null;
  priorPartyLedger?: RewardLedgerEntry[];
}): EvaluatedRuleGrant[] {
  const { category, policy, programs, rules, event, party, tier, priorPartyLedger = [] } = params;

  if (!isRewardsActiveForBusiness(category, policy)) return [];
  if (!event.partyId) return [];

  const eligibleCentimes = Math.max(0, event.amountCentimes - Math.max(0, event.excludedCentimes || 0));
  const programsById = new Map(programs.map((p) => [p.id, p]));
  const eventMs = new Date(event.occurredAt).getTime();

  const sortedRules = [...rules]
    .filter((r) => r.isActive && !r.deletedAt && r.triggerType === event.eventType)
    .sort((a, b) => a.priority - b.priority);

  const candidateGrants: Array<EvaluatedRuleGrant & { stackingMode: RewardRule['stackingMode'] }> = [];

  for (const rule of sortedRules) {
    const program = programsById.get(rule.programId);
    if (!program || program.deletedAt || program.status !== 'active' || program.killSwitchActive) {
      continue;
    }
    if (program.activeFrom && event.occurredAt < program.activeFrom) continue;
    if (program.activeTo && event.occurredAt > program.activeTo) continue;
    if (
      program.autoPauseOnBudget &&
      program.budgetCapCentimes != null &&
      program.spentCentimes >= program.budgetCapCentimes
    ) {
      continue;
    }
    if (program.scope === 'branch' && program.branchId && event.branchId && program.branchId !== event.branchId) {
      continue;
    }
    if (program.audienceFilter.rfmTiers && program.audienceFilter.rfmTiers.length > 0 && party?.rfmTier) {
      if (!program.audienceFilter.rfmTiers.includes(party.rfmTier)) continue;
    }

    const cond = rule.ruleSpec.conditions;
    if (cond.minAmountCentimes != null && eligibleCentimes < cond.minAmountCentimes) continue;
    if (cond.maxAmountCentimes != null && eligibleCentimes > cond.maxAmountCentimes) continue;
    if (cond.branchWhitelistIds && cond.branchWhitelistIds.length > 0 && event.branchId) {
      if (!cond.branchWhitelistIds.includes(event.branchId)) continue;
    }
    if (cond.requiredTierId && tier?.id !== cond.requiredTierId) continue;
    if (!matchesTimeWindow(event.occurredAt, cond.daysOfWeek, cond.happyHourStart, cond.happyHourEnd)) {
      continue;
    }

    let ruleEligibleCentimes = eligibleCentimes;
    if (cond.requiredFormuleIds && cond.requiredFormuleIds.length > 0) {
      const matchedItems = event.items.filter(
        (it: RewardEventItemSnapshot) =>
          (it.formuleId && cond.requiredFormuleIds!.includes(it.formuleId)) ||
          (it.itemId && cond.requiredFormuleIds!.includes(it.itemId))
      );
      if (matchedItems.length === 0) continue;
      ruleEligibleCentimes = matchedItems.reduce((s, it) => s + it.amountCentimes, 0);
    }
    if (cond.excludedItemIds && cond.excludedItemIds.length > 0) {
      const excl = event.items
        .filter((it) => it.itemId && cond.excludedItemIds!.includes(it.itemId))
        .reduce((s, it) => s + it.amountCentimes, 0);
      ruleEligibleCentimes = Math.max(0, ruleEligibleCentimes - excl);
    }

    const limits = rule.ruleSpec.limits || rule.limitsSpec || {};
    if (limits.maxGrantsPerCustomerPeriod && limits.customerCapPeriodDays) {
      const cutoff = eventMs - limits.customerCapPeriodDays * 86_400_000;
      const priorCount = priorPartyLedger.filter(
        (l) => l.ruleId === rule.id && new Date(l.createdAt).getTime() >= cutoff
      ).length;
      if (priorCount >= limits.maxGrantsPerCustomerPeriod) continue;
    }

    const evaluated = computeSingleRuleGrant({
      rule,
      netEligibleCentimes: ruleEligibleCentimes,
      tierMultiplier: tier?.pointsMultiplier ?? 1,
      nowIso: event.occurredAt,
    });
    if (!evaluated) continue;

    if (
      program.autoPauseOnBudget &&
      program.budgetCapCentimes != null &&
      program.spentCentimes + evaluated.liabilityCentimes > program.budgetCapCentimes
    ) {
      continue;
    }

    candidateGrants.push({ ...evaluated, stackingMode: rule.stackingMode });
    if (rule.stackingMode === 'exclusive') break;
  }

  if (candidateGrants.length === 0) return [];
  const exclusiveHit = candidateGrants.find((g) => g.stackingMode === 'exclusive');
  if (exclusiveHit) return [exclusiveHit];

  const highestOnly = candidateGrants.filter((g) => g.stackingMode === 'highest_only');
  if (highestOnly.length > 0 && highestOnly.length === candidateGrants.length) {
    const best = [...highestOnly].sort((a, b) => b.liabilityCentimes - a.liabilityCentimes)[0];
    return best ? [best] : [];
  }

  return candidateGrants;
}

export function simulateRewardRuleReplay(params: {
  category: BusinessCategory;
  policy?: RewardsPolicyConfig | null;
  programs: RewardProgram[];
  rules: RewardRule[];
  historicalEvents: RewardEventRecord[];
  partiesById: Map<string, CrmParty>;
  windowDays?: number;
  referenceNowIso?: string;
}): RewardReplaySimulationResult {
  const windowDays = params.windowDays ?? 90;
  const nowMs = new Date(params.referenceNowIso || new Date().toISOString()).getTime();
  const minMs = nowMs - windowDays * 86_400_000;

  const recentEvents = params.historicalEvents.filter((ev) => {
    const t = new Date(ev.occurredAt).getTime();
    return Number.isFinite(t) && t >= minMs && t <= nowMs;
  });

  const matchedPartyIds = new Set<string>();
  let matchedEventsCount = 0;
  let projectedPoints = 0;
  let projectedStamps = 0;
  let projectedCreditCentimes = 0;
  let projectedLiabilityCentimes = 0;

  const simulatedPrograms = params.programs.map((p) => ({ ...p, spentCentimes: 0 }));

  for (const ev of recentEvents) {
    const party = ev.partyId ? params.partiesById.get(ev.partyId) || null : null;
    const grants = evaluateRewardRulesForEvent({
      category: params.category,
      policy: params.policy,
      programs: simulatedPrograms,
      rules: params.rules,
      event: ev,
      party,
    });
    if (grants.length > 0 && ev.partyId) {
      matchedEventsCount += 1;
      matchedPartyIds.add(ev.partyId);
      for (const g of grants) {
        if (g.currencyKind === 'points') projectedPoints += g.units;
        if (g.currencyKind === 'stamps') projectedStamps += g.units;
        if (g.currencyKind === 'reward_credit') projectedCreditCentimes += g.centimes;
        projectedLiabilityCentimes += g.liabilityCentimes;
      }
    }
  }

  const budgetCapCentimes = params.programs.reduce((sum, p) => {
    if (p.status === 'active' && p.budgetCapCentimes != null) return sum + p.budgetCapCentimes;
    return sum;
  }, 0);

  return {
    windowDays,
    evaluatedEventsCount: recentEvents.length,
    matchedEventsCount,
    uniqueCustomersRewarded: matchedPartyIds.size,
    projectedPoints,
    projectedStamps,
    projectedCreditCentimes,
    projectedLiabilityCentimes,
    budgetCapCentimes: budgetCapCentimes > 0 ? budgetCapCentimes : undefined,
    wouldExceedBudget: budgetCapCentimes > 0 && projectedLiabilityCentimes > budgetCapCentimes,
  };
}

export function computeWalletAvailableBalances(wallet?: RewardWallet | null) {
  if (!wallet) {
    return {
      availableAvoirCentimes: 0,
      availableCreditCentimes: 0,
      availablePoints: 0,
      totalSpendableCentimes: 0,
      stampsCount: 0,
    };
  }
  const availableAvoirCentimes = Math.max(0, wallet.prepaidAvoirCentimes - wallet.reservedAvoirCentimes);
  const availableCreditCentimes = Math.max(0, wallet.rewardCreditCentimes - wallet.reservedCreditCentimes);
  const availablePoints = Math.max(0, wallet.pointsBalance - wallet.reservedPoints);
  const stampsCount = Object.values(wallet.stampsByProgram || {}).reduce((s, v) => s + Number(v || 0), 0);
  return {
    availableAvoirCentimes,
    availableCreditCentimes,
    availablePoints,
    totalSpendableCentimes: availableAvoirCentimes + availableCreditCentimes,
    stampsCount,
  };
}

export function computeOutstandingLiabilityCentimes(ledger: RewardLedgerEntry[]): number {
  let total = 0;
  for (const row of ledger) {
    if (row.currencyKind === 'reward_credit' && row.entryType !== 'expire' && row.entryType !== 'reverse') {
      total += row.centimesDelta;
    } else if (row.remainingUnits > 0 && row.unitValueCentimes > 0) {
      total += row.remainingUnits * row.unitValueCentimes;
    }
  }
  return Math.max(0, total);
}

export function canExpireLedgerLot(
  entry: Pick<RewardLedgerEntry, 'remainingUnits' | 'expiresAt' | 'notificationSentAt'>,
  policy: Pick<RewardsPolicyConfig, 'blockSilentExpiry' | 'expiryNoticeDays'>,
  nowIso = new Date().toISOString()
): boolean {
  if (entry.remainingUnits <= 0 || !entry.expiresAt) return false;
  if (entry.expiresAt > nowIso) return false;
  if (policy.blockSilentExpiry && !entry.notificationSentAt) return false;
  if (policy.blockSilentExpiry && entry.notificationSentAt) {
    const noticeAgeDays =
      (new Date(nowIso).getTime() - new Date(entry.notificationSentAt).getTime()) / 86_400_000;
    if (noticeAgeDays < Math.min(1, policy.expiryNoticeDays)) return false;
  }
  return true;
}

/**
 * Computes POS/Checkout ticket totals with accurate TVA handling after BOTH line
 * discounts AND ticket-level / pre-tax reward discounts (fixing the BoutiqueWorkspace
 * bug where taxSum ignored ticketDiscountPct).
 */
export function computeTicketTotalsWithRewards(params: {
  lines: Array<{
    grossDzd: number;
    lineDiscountDzd: number;
    taxRatePercent: number;
  }>;
  ticketDiscountPct: number;
  rewardDiscountDzd: number;
  taxDiscountMode: RewardsPolicyConfig['taxDiscountMode'];
}): {
  grossSubtotalDzd: number;
  lineDiscountsDzd: number;
  ticketDiscountDzd: number;
  rewardDiscountDzd: number;
  taxAmountDzd: number;
  totalToPayDzd: number;
} {
  const grossSubtotalDzd = params.lines.reduce((s, l) => s + Math.max(0, l.grossDzd), 0);
  const lineDiscountsDzd = params.lines.reduce((s, l) => s + Math.max(0, l.lineDiscountDzd), 0);
  const netAfterLinesDzd = Math.max(0, grossSubtotalDzd - lineDiscountsDzd);

  const ticketDiscountDzd = Math.round((netAfterLinesDzd * Math.max(0, params.ticketDiscountPct)) / 100);
  const preTaxRewardDiscountDzd =
    params.taxDiscountMode === 'pre_tax_discount'
      ? Math.min(Math.max(0, netAfterLinesDzd - ticketDiscountDzd), Math.max(0, params.rewardDiscountDzd))
      : 0;

  const netBeforeTenderDzd = Math.max(0, netAfterLinesDzd - ticketDiscountDzd - preTaxRewardDiscountDzd);

  let taxCentimes = 0;
  if (netAfterLinesDzd > 0 && netBeforeTenderDzd > 0) {
    const scaleFactor = netBeforeTenderDzd / netAfterLinesDzd;
    for (const l of params.lines) {
      const lineNet = Math.max(0, l.grossDzd - l.lineDiscountDzd);
      if (l.taxRatePercent > 0 && lineNet > 0) {
        const adjustedLineCentimes = dzdToCentimes(lineNet * scaleFactor);
        taxCentimes += Math.round((adjustedLineCentimes * l.taxRatePercent) / (100 + l.taxRatePercent));
      }
    }
  }

  const postTaxRewardCreditDzd =
    params.taxDiscountMode === 'post_tax_tender'
      ? Math.min(netBeforeTenderDzd, Math.max(0, params.rewardDiscountDzd))
      : 0;

  return {
    grossSubtotalDzd,
    lineDiscountsDzd,
    ticketDiscountDzd,
    rewardDiscountDzd: preTaxRewardDiscountDzd + postTaxRewardCreditDzd,
    taxAmountDzd: centimesToDzd(taxCentimes),
    totalToPayDzd: Math.max(0, netBeforeTenderDzd - postTaxRewardCreditDzd),
  };
}

export interface RewardScfPostingLine {
  accountCode: string;
  label: string;
  debitCentimes: number;
  creditCentimes: number;
}

export function buildRewardScfPostingDraft(params: {
  kind: 'grant' | 'redeem' | 'breakage';
  amountCentimes: number;
  policy: Pick<RewardsPolicyConfig, 'scfLiabilityAccount' | 'scfExpenseAccount' | 'scfBreakageAccount'>;
  reference: string;
}): RewardScfPostingLine[] {
  const amt = Math.max(0, Math.round(params.amountCentimes));
  if (amt === 0) return [];
  if (params.kind === 'grant') {
    return [
      {
        accountCode: params.policy.scfExpenseAccount || '709000',
        label: `Dotation fidélité · ${params.reference}`,
        debitCentimes: amt,
        creditCentimes: 0,
      },
      {
        accountCode: params.policy.scfLiabilityAccount || '419800',
        label: `Engagement fidélité à accorder · ${params.reference}`,
        debitCentimes: 0,
        creditCentimes: amt,
      },
    ];
  }
  if (params.kind === 'redeem') {
    return [
      {
        accountCode: params.policy.scfLiabilityAccount || '419800',
        label: `Utilisation fidélité · ${params.reference}`,
        debitCentimes: amt,
        creditCentimes: 0,
      },
      {
        accountCode: params.policy.scfExpenseAccount || '709000',
        label: `Reprise engagement utilisé · ${params.reference}`,
        debitCentimes: 0,
        creditCentimes: amt,
      },
    ];
  }
  return [
    {
      accountCode: params.policy.scfLiabilityAccount || '419800',
      label: `Extinction points expirés · ${params.reference}`,
      debitCentimes: amt,
      creditCentimes: 0,
    },
    {
      accountCode: params.policy.scfBreakageAccount || '758000',
      label: `Produit points non utilisés · ${params.reference}`,
      debitCentimes: 0,
      creditCentimes: amt,
    },
  ];
}
