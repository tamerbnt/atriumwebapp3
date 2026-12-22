import { BusinessCategory, SupportedLanguage } from '../../../types/index';
import type { HomeColumnRatio } from './homeTypes';

export function l3(
  language: SupportedLanguage,
  fr: string,
  en: string,
  ar: string
): string {
  return language === 'ar' ? ar : language === 'fr' ? fr : en;
}

export function getTimeGreeting(language: SupportedLanguage, hour = new Date().getHours()): string {
  if (hour >= 5 && hour < 12) {
    return l3(language, 'Bonjour', 'Good morning', 'صباح الخير');
  }
  if (hour >= 12 && hour < 18) {
    return l3(language, 'Bon après-midi', 'Good afternoon', 'مساء الخير');
  }
  return l3(language, 'Bonsoir', 'Good evening', 'مساء النور');
}

export function extractFirstName(fullName?: string): string {
  if (!fullName) return '';
  const cleaned = fullName.trim();
  if (!cleaned) return '';
  return cleaned.split(/\s+/)[0] || cleaned;
}

export function formatHomeHeroDate(language: SupportedLanguage, date = new Date()): string {
  const locale = language === 'ar' ? 'ar-DZ' : language === 'fr' ? 'fr-FR' : 'en-US';
  try {
    const formatted = new Intl.DateTimeFormat(locale, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }).format(date);
    return language === 'ar' ? formatted : formatted.toUpperCase();
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export const CATEGORY_HOME_RATIO: Record<BusinessCategory, HomeColumnRatio> = {
  membership_session: '38_62',
  appointment_service: '42_58',
  pos_inventory: '40_60',
  project_milestone: '42_58',
  rental_booking: '40_60',
  education_cohort: '40_60',
  freelance_solo: '40_60',
  trading_commercial: '45_55',
  medical_clinic: '38_62',
  auto_garage: '40_60',
  real_estate: '42_58',
  manufacturing_production: '36_64',
  legal_accounting: '42_58',
  logistics_delivery: '44_56',
  construction_contractor: '44_56',
  agriculture_farming: '42_58',
};

export const getHomeStrings = (language: SupportedLanguage) => ({
  dashboardCta: l3(language, 'Analytique', 'Analytics', 'التحليلات'),
  quickActions: l3(language, 'Actions rapides', 'Quick actions', 'إجراءات سريعة'),
  viewAll: l3(language, 'Tout voir', 'View all', 'عرض الكل'),
  openModule: l3(language, 'Ouvrir', 'Open', 'فتح'),
  liveDirectoryPod: l3(language, 'Espaces directs', 'Direct spaces', 'المساحات المباشرة'),
  operationsPod: l3(language, 'Activité en direct', 'Live operations', 'النشاط المباشر'),
  todayPulse: l3(language, 'Aperçu du jour', 'Today snapshot', 'ملخص اليوم'),
  noItemsYet: l3(language, 'Aucun élément actif pour le moment.', 'No active items yet.', 'لا توجد عناصر نشطة حالياً.'),
  // Row 2: Operational Modules
  operationalModulesTitle: l3(language, 'Modules Opérationnels', 'Operational Modules', 'الوحدات التشغيلية'),
  // Row 3: Kinetic Live Daily Historique
  historiqueTitle: l3(language, 'Historique du Jour en Direct', 'Live Daily Historique', 'السجل اليومي المباشر'),
  historiqueSearchPlaceholder: l3(
    language,
    'Filtrer par nom, référence ou statut…',
    'Search by name, ref or status…',
    'ابحث بالاسم أو المرجع أو الحالة…'
  ),
  historiqueReset: l3(language, 'Réinitialiser', 'Reset', 'إعادة ضبط'),
  historiqueAllFilter: l3(language, 'Tout', 'All', 'الكل'),
  historiqueEventsCount: l3(language, 'événements', 'events', 'أحداث'),
  historiqueShowAll: l3(language, 'Afficher tout', 'Show all', 'عرض الكل'),
  historiqueShowLess: l3(language, 'Réduire', 'Show fewer', 'تقليص'),
  historiqueEmptyTitle: l3(
    language,
    'Aucune activité enregistrée pour ces critères.',
    'No recorded activity matches your filter.',
    'لا توجد عمليات مسجلة مطابقة للبحث.'
  ),
  historiqueNoEventsTitle: l3(
    language,
    'Aucune activité enregistrée aujourd’hui.',
    'No activity recorded today.',
    'لا توجد عمليات مسجلة اليوم.'
  ),
  historiqueEmptyCta: l3(language, 'Effacer les filtres', 'Clear filters', 'مسح الفلاتر'),
  // Row 4 / Hero Right: Executive Setup Progress & Celebration
  setupPodTitle: l3(language, 'Configuration de l’Espace', 'Workspace Configuration', 'إعداد مساحة العمل'),
  setupConfiguredBadge: l3(language, 'Configuré', 'Configured', 'مهيأ'),
  setupActionNeededBadge: l3(language, 'À configurer', 'Action needed', 'يحتاج إعداد'),
  setupBannerCompleteTitle: (completed = 5, total = 5) =>
    l3(
      language,
      `Espace prêt et configuré (${completed}/${total})`,
      `Workspace fully configured (${completed}/${total})`,
      `تم إعداد مساحة العمل بالكامل (${completed}/${total})`
    ),
  setupCelebrationHeadline: l3(
    language,
    'Espace Configuré',
    'Workspace Ready',
    'مساحتك جاهزة'
  ),
  setupCelebrationSubtitle: l3(
    language,
    'Tous les paramètres clés sont actifs et prêts.',
    'All essential settings are active and ready.',
    'جميع الإعدادات الأساسية مفعّلة وجاهزة للعمل.'
  ),
  setupCarouselAria: l3(
    language,
    'Assistant de configuration de l’espace',
    'Workspace setup showcase',
    'معرض خطوات إعداد مساحة العمل'
  ),
  setupPrevStep: l3(language, 'Préc.', 'Prev', 'السابق'),
  setupNextStep: l3(language, 'Suiv.', 'Next', 'التالي'),
  setupPrevStepAria: l3(language, 'Étape précédente', 'Previous setup step', 'الخطوة السابقة'),
  setupNextStepAria: l3(language, 'Étape suivante', 'Next setup step', 'الخطوة التالية'),
  setupSettingsAria: l3(
    language,
    'Ouvrir les paramètres de l’espace',
    'Open workspace settings',
    'فتح إعدادات مساحة العمل'
  ),
  setupEditInSettings: l3(language, 'Modifier dans Paramètres', 'Edit in Settings', 'تعديل في الإعدادات'),
  setupDismiss: l3(language, 'Masquer', 'Dismiss', 'إخفاء'),
});

