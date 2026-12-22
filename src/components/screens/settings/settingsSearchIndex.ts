import type { BusinessCategory, BusinessSize, SettingsTabId } from '../../../types/index';
import {
  isPromotionsFormuleEligibleCategory,
  isRolesAccessRelevant,
  isSecurityPinLockoutRelevant,
} from '../../../utils/settingsPolicyResolver';

export interface SettingsSearchEntry {
  id: string;
  tab: SettingsTabId;
  subTab?: string;
  focusSection: string;
  titleEn: string;
  titleFr: string;
  titleAr: string;
  tabLabelEn: string;
  tabLabelFr: string;
  tabLabelAr: string;
  summaryEn: string;
  summaryFr: string;
  summaryAr: string;
  keywords: string[];
}

export const SETTINGS_SEARCH_ENTRIES: SettingsSearchEntry[] = [
  // ── Profile ──
  {
    id: 'profile_identity',
    tab: 'profile',
    focusSection: 'profile_identity',
    titleEn: 'My Profile, Name, Email & Phone',
    titleFr: 'Mon Profil, Nom, E-mail & Téléphone',
    titleAr: 'ملفي الشخصي والاسم والبريد والهاتف',
    tabLabelEn: 'My Profile',
    tabLabelFr: 'Mon Profil',
    tabLabelAr: 'ملفي الشخصي',
    summaryEn: 'Update your display name, phone number, and contact email',
    summaryFr: 'Mettre à jour votre nom, téléphone et adresse e-mail',
    summaryAr: 'تحديث الاسم ورقم الهاتف والبريد الإلكتروني',
    keywords: ['profile', 'profil', 'name', 'nom', 'phone', 'telephone', 'email', 'identity', 'identite', 'ملف', 'حساب', 'هاتف', 'اسم'],
  },
  {
    id: 'profile_avatar',
    tab: 'profile',
    focusSection: 'profile_avatar',
    titleEn: 'Custom Avatar Emblem & Palette',
    titleFr: 'Emblème d’avatar & Couleur',
    titleAr: 'الرمز الشخصي ولوحة الألوان',
    tabLabelEn: 'My Profile',
    tabLabelFr: 'Mon Profil',
    tabLabelAr: 'ملفي الشخصي',
    summaryEn: 'Choose a geometric emblem avatar and colorway',
    summaryFr: 'Choisir un emblème géométrique et une couleur',
    summaryAr: 'اختيار رمز هندسي ولون مخصص للأفاتار',
    keywords: ['avatar', 'emblem', 'icon', 'badge', 'color', 'couleur', 'photo', 'صورة', 'أفاتار', 'رمز'],
  },
  {
    id: 'profile_role_permissions',
    tab: 'profile',
    focusSection: 'profile_role_permissions',
    titleEn: 'My Role, Branch & Permissions (Read-Only)',
    titleFr: 'Mon Rôle, Site & Permissions (Lecture seule)',
    titleAr: 'دوري والفرع والصلاحيات (للعرض فقط)',
    tabLabelEn: 'My Profile',
    tabLabelFr: 'Mon Profil',
    tabLabelAr: 'ملفي الشخصي',
    summaryEn: 'Inspect your assigned role, branch scope, and screen permissions',
    summaryFr: 'Consulter votre rôle, site assigné et accès aux écrans',
    summaryAr: 'عرض الدور الوظيفي والفرع وصلاحيات الشاشات',
    keywords: ['role', 'permissions', 'access', 'droits', 'branch', 'scope', 'صلاحيات', 'دور', 'فرع'],
  },

  // ── Preferences ──
  {
    id: 'pref_language',
    tab: 'preferences',
    focusSection: 'pref_language',
    titleEn: 'Display Language & Direction',
    titleFr: 'Langue d’affichage & Direction',
    titleAr: 'لغة العرض والاتجاه',
    tabLabelEn: 'Preferences',
    tabLabelFr: 'Préférences',
    tabLabelAr: 'التفضيلات',
    summaryEn: 'English, Français, العربية (RTL)',
    summaryFr: 'Français, English, العربية (RTL)',
    summaryAr: 'العربية (يمين إلى يسار)، الفرنسية، الإنجليزية',
    keywords: ['language', 'langue', 'arabic', 'french', 'english', 'rtl', 'ltr', 'locale', 'لغة', 'عربي', 'فرنسية', 'إنجليزية'],
  },
  {
    id: 'pref_theme',
    tab: 'preferences',
    focusSection: 'pref_theme',
    titleEn: 'Theme, Dark Mode & Color Palette',
    titleFr: 'Thème, Mode sombre & Palette',
    titleAr: 'المظهر والوضع الداكن والألوان',
    tabLabelEn: 'Preferences',
    tabLabelFr: 'Préférences',
    tabLabelAr: 'التفضيلات',
    summaryEn: 'Light / Dark / System and accent color swatches',
    summaryFr: 'Clair / Sombre / Système et couleurs d’accent',
    summaryAr: 'فاتح / داكن / تلقائي ولوحات الألوان',
    keywords: ['theme', 'dark mode', 'light mode', 'color', 'palette', 'accent', 'emerald', 'terracotta', 'indigo', 'cobalt', 'orchid', 'dune', 'mocha', 'signal', 'glacier', 'ruby', 'mesh', 'spectrum', 'aurora', 'sunrise', 'cotton', 'mist', 'peach', 'sombre', 'clair', 'couleur', 'مظهر', 'داكن', 'فاتح', 'ألوان'],
  },
  {
    id: 'pref_layout',
    tab: 'preferences',
    focusSection: 'pref_layout',
    titleEn: 'Layout, Sidebar & Typography Scale',
    titleFr: 'Disposition, Barre latérale & Taille du texte',
    titleAr: 'التخطيط والقائمة وحجم الخط',
    tabLabelEn: 'Preferences',
    tabLabelFr: 'Préférences',
    tabLabelAr: 'التفضيلات',
    summaryEn: 'Compact/Default density, collapsed rail, font size, tooltips',
    summaryFr: 'Densité, barre latérale compacte, taille de police, infobulles',
    summaryAr: 'كثافة العرض، الشريط الجانبي، حجم الخط، التلميحات',
    keywords: ['layout', 'density', 'compact', 'sidebar', 'font', 'text size', 'scale', 'typography', 'navigation', 'tooltip', 'tooltips', 'infobulle', 'densité', 'police', 'خط', 'تخطيط', 'كثافة', 'تلميحات'],
  },
  {
    id: 'pref_tooltips',
    tab: 'preferences',
    focusSection: 'pref_layout',
    titleEn: 'Tooltips & Hover Hints',
    titleFr: 'Infobulles & Aides au survol',
    titleAr: 'التلميحات وتلميحات التمرير',
    tabLabelEn: 'Preferences',
    tabLabelFr: 'Préférences',
    tabLabelAr: 'التفضيلات',
    summaryEn: 'Show or completely hide hover tooltips and shortcut hints',
    summaryFr: 'Afficher ou masquer les infobulles et raccourcis au survol',
    summaryAr: 'إظهار أو إخفاء التلميحات وتلميحات الاختصارات عند التمرير',
    keywords: ['tooltip', 'tooltips', 'hint', 'hints', 'hover', 'disable tooltips', 'hide tooltips', 'infobulle', 'infobulles', 'survol', 'تلميح', 'تلميحات', 'اخفاء'],
  },
  {
    id: 'pref_motion_audio',
    tab: 'preferences',
    focusSection: 'pref_motion_audio',
    titleEn: 'Motion, Animations & Sound Effects',
    titleFr: 'Animations & Retours sonores',
    titleAr: 'الحركة والأصوات والتنبيهات',
    tabLabelEn: 'Preferences',
    tabLabelFr: 'Préférences',
    tabLabelAr: 'التفضيلات',
    summaryEn: 'Full / Balanced / Instant motion, UI sound mute & volume',
    summaryFr: 'Animations (Complet / Équilibré / Instantané), volume & sourdine',
    summaryAr: 'مستوى الحركة، كتم الصوت ومستوى الصوت',
    keywords: ['animation', 'motion', 'instant', 'sound', 'audio', 'volume', 'mute', 'beep', 'sons', 'mouvement', 'حركة', 'صوت', 'كتم'],
  },

  // ── My Organization / Business & Fiscal ──
  {
    id: 'biz_identity',
    tab: 'business_fiscal',
    subTab: 'profile_ids',
    focusSection: 'biz_identity',
    titleEn: 'Organization Identity, Logo & Business Size',
    titleFr: 'Identité, Logo & Taille de l’entreprise',
    titleAr: 'هوية المنشأة والشعار وحجم الفريق',
    tabLabelEn: 'My Organization',
    tabLabelFr: 'Mon Entreprise',
    tabLabelAr: 'منشأتي',
    summaryEn: 'Legal name, display name, logo, document accent, team scale',
    summaryFr: 'Raison sociale, logo, couleur document, taille équipe',
    summaryAr: 'الاسم القانوني، الشعار، لون المستندات، حجم الفريق',
    keywords: ['company', 'business', 'logo', 'monogram', 'address', 'phone', 'email', 'size', 'solo', 'small', 'large', 'identité', 'entreprise', 'logo', 'taille', 'منشأة', 'شعار', 'حجم'],
  },
  {
    id: 'biz_cards',
    tab: 'business_fiscal',
    subTab: 'profile_ids',
    focusSection: 'card_branding',
    titleEn: 'Client Card Studio (80 Templates)',
    titleFr: 'Studio Cartes Clients (80 modèles)',
    titleAr: 'استوديو بطاقات العملاء (80 قالباً)',
    tabLabelEn: 'My Organization',
    tabLabelFr: 'Mon Entreprise',
    tabLabelAr: 'منشأتي',
    summaryEn: 'Default PVC/NFC member card template, QR & card brand color',
    summaryFr: 'Modèle de carte par défaut, couleur, QR et verso',
    summaryAr: 'قالب البطاقة الافتراضي والألوان ورمز QR',
    keywords: ['card', 'member card', 'pvc', 'nfc', 'cr80', 'qr', 'carte', 'adhérent', 'بطاقة', 'نادي'],
  },
  {
    id: 'biz_fiscal',
    tab: 'business_fiscal',
    subTab: 'profile_ids',
    focusSection: 'fiscal_profile',
    titleEn: 'Tax Regime, Currency & Legal Identifiers',
    titleFr: 'Régime fiscal, Devise & Identifiants légaux',
    titleAr: 'النظام الضريبي والعملة والمعرفات القانونية',
    tabLabelEn: 'My Organization',
    tabLabelFr: 'Mon Entreprise',
    tabLabelAr: 'منشأتي',
    summaryEn: 'Real / IFU, TVA rate, Timbre Fiscal, RC, NIF, NIS, AI, RIB, CCP',
    summaryFr: 'Réel / IFU, TVA, Timbre fiscal, RC, NIF, NIS, AI, RIB, CCP',
    summaryAr: 'النظام الحقيقي / IFU، TVA، الطابع، السجل التجاري، NIF، RIB',
    keywords: ['tax', 'tva', 'ifu', 'timbre', 'rc', 'nif', 'nis', 'ai', 'ccp', 'rib', 'currency', 'dzd', 'eur', 'usd', 'footer', 'fiscal', 'impôt', 'ضريبة', 'طابع', 'عملة', 'سجل'],
  },
  {
    id: 'biz_fiscal_calendar',
    tab: 'business_fiscal',
    subTab: 'fiscal_closure',
    focusSection: 'fiscal_calendar',
    titleEn: 'Fiscal Year Calendar & Period Closure',
    titleFr: 'Exercice comptable & Clôture de période',
    titleAr: 'السنة المالية وإغلاق الفترات',
    tabLabelEn: 'My Organization',
    tabLabelFr: 'Mon Entreprise',
    tabLabelAr: 'منشأتي',
    summaryEn: 'Start month, soft-close alerts, future date guard, definitive seal',
    summaryFr: 'Début d’exercice, clôture souple, scellement définitif',
    summaryAr: 'بداية السنة المالية، الإغلاق المؤقت، الختم النهائي',
    keywords: ['fiscal year', 'closure', 'close', 'seal', 'cutoff', 'exercice', 'clôture', 'sceller', 'سنة مالية', 'إغلاق'],
  },
  {
    id: 'biz_numbering',
    tab: 'business_fiscal',
    subTab: 'numbering',
    focusSection: 'doc_numbering',
    titleEn: 'Document Numbering & Sequence Patterns',
    titleFr: 'Numérotation des documents & Séries',
    titleAr: 'ترقيم المستندات والتسلسل',
    tabLabelEn: 'My Organization',
    tabLabelFr: 'Mon Entreprise',
    tabLabelAr: 'منشأتي',
    summaryEn: 'Prefix, {year}/{number} format & annual reset cadence',
    summaryFr: 'Préfixes factures/devis/BL et réinitialisation',
    summaryAr: 'بادئة الفواتير والعروض وصيغة الترقيم',
    keywords: ['numbering', 'invoice number', 'sequence', 'prefix', 'numérotation', 'préfixe', 'série', 'ترقيم', 'تسلسل'],
  },
  {
    id: 'biz_templates',
    tab: 'business_fiscal',
    subTab: 'templates',
    focusSection: 'doc_templates',
    titleEn: 'Print & Document Templates Studio',
    titleFr: 'Modèles d’impression & Documents',
    titleAr: 'نماذج الطباعة والمستندات',
    tabLabelEn: 'My Organization',
    tabLabelFr: 'Mon Entreprise',
    tabLabelAr: 'منشأتي',
    summaryEn: 'Customize A4, 80mm thermal receipt, stamp, QR & columns',
    summaryFr: 'Personnaliser A4, ticket 80mm, cachet, QR et colonnes',
    summaryAr: 'تخصيص A4، الوصل الحراري، الختم ورمز QR',
    keywords: ['print', 'template', 'invoice template', '80mm', 'a4', 'stamp', 'watermark', 'impression', 'modèle', 'طباعة', 'قالب'],
  },
  {
    id: 'biz_attachments',
    tab: 'business_fiscal',
    subTab: 'attachments',
    focusSection: 'org_attachments',
    titleEn: 'Document Attachments & Legal Hold Vault',
    titleFr: 'Pièces jointes & Coffre-fort justificatifs',
    titleAr: 'خزينة المرفقات والحفظ القانوني',
    tabLabelEn: 'My Organization',
    tabLabelFr: 'Mon Entreprise',
    tabLabelAr: 'منشأتي',
    summaryEn: 'Upload deeds/invoices, signed URLs & legal hold lock',
    summaryFr: 'Archive justificatifs, liens signés et gel légal',
    summaryAr: 'أرشفة الوثائق والروابط الموقعة والحفظ القانوني',
    keywords: ['attachment', 'vault', 'pdf', 'legal hold', 'pièce jointe', 'archive', 'مرفقات', 'أرشيف'],
  },
  {
    id: 'biz_category_rules',
    tab: 'business_fiscal',
    subTab: 'category_rules',
    focusSection: 'category_rules',
    titleEn: 'Sector Operational Rules & Thresholds',
    titleFr: 'Paramètres métier & Seuils opérationnels',
    titleAr: 'قواعد النشاط والحدود التشغيلية',
    tabLabelEn: 'My Organization',
    tabLabelFr: 'Mon Entreprise',
    tabLabelAr: 'منشأتي',
    summaryEn: 'Vertical-specific thresholds, thermal receipt header, PIN guardrails',
    summaryFr: 'Seuils sectoriels, entête ticket, seuils caisse/stock',
    summaryAr: 'إعدادات النشاط، ترويسة الوصل، حدود المخزون والصندوق',
    keywords: ['operational', 'rules', 'threshold', 'cash float', 'low stock', 'negative stock', 'commission', 'slot', 'chifa', 'règles', 'métier', 'قواعد', 'تشغيل'],
  },

  // ── Plans, Promotions & Rewards ──
  {
    id: 'formules_plans',
    tab: 'formules',
    focusSection: 'formules_plans',
    titleEn: 'Plans, Pricing & Loyalty Programs',
    titleFr: 'Formules, Tarifs & Programmes de fidélité',
    titleAr: 'الاشتراكات والأسعار وبرامج الولاء',
    tabLabelEn: 'Plans & Rewards',
    tabLabelFr: 'Formules & Fidélité',
    tabLabelAr: 'الخطط والمكافآت',
    summaryEn: 'Manage active plans, pricing tiers and rewards rules',
    summaryFr: 'Gérer les formules, tarifs et règles de fidélité',
    summaryAr: 'إدارة الخطط والأسعار ونظام النقاط والمكافآت',
    keywords: ['plan', 'formule', 'subscription', 'pricing', 'rewards', 'loyalty', 'points', 'voucher', 'fidélité', 'abonnement', 'اشتراك', 'ولاء', 'نقاط'],
  },
  {
    id: 'formules_promotions',
    tab: 'formules',
    focusSection: 'promotions_discounts',
    titleEn: 'Promotions, Promo Codes & Discounts',
    titleFr: 'Promotions, Codes promo & Remises',
    titleAr: 'العروض والرموز الترويجية والخصومات',
    tabLabelEn: 'Formules & Pricing',
    tabLabelFr: 'Formules & Tarifs',
    tabLabelAr: 'الصيغ والأسعار',
    summaryEn: 'Auto-apply campaigns, promo codes, happy-hour schedules & discount simulator',
    summaryFr: 'Campagnes automatiques, codes promo, happy-hour et simulateur de remise HT/TVA',
    summaryAr: 'العروض التلقائية، الرموز الترويجية، ساعات التخفيض ومحاكاة الخصم',
    keywords: ['promo', 'promotion', 'discount', 'remise', 'coupon', 'code promo', 'happy hour', 'solde', 'reduction', 'خصم', 'تخفيض', 'عرض'],
  },
  {
    id: 'formules_garage_tariffs',
    tab: 'formules',
    focusSection: 'garage_tariffs',
    titleEn: 'Flat-Rate Labor & Detailing Packages',
    titleFr: 'Barèmes Main-d’Œuvre & Forfaits Detailing',
    titleAr: 'تسعيرة اليد العاملة وباقات التلميع',
    tabLabelEn: 'Formules & Pricing',
    tabLabelFr: 'Formules & Tarifs',
    tabLabelAr: 'الصيغ والأسعار',
    summaryEn: 'Standard workshop flat-rate operations and detailing wash packages',
    summaryFr: 'Barèmes temps forfaitaires et forfaits lavage & detailing',
    summaryAr: 'جدول ساعات العمل المحددة وباقات الغسيل والتلميع',
    keywords: ['flat rate', 'labor', 'detailing', 'garage', 'barème', 'forfait', 'main oeuvre', 'تلميع', 'يد عاملة'],
  },
  {
    id: 'formules_medical_ngap_acts',
    tab: 'formules',
    focusSection: 'medical_ngap_acts',
    titleEn: 'NGAP / Chifa Acts & Tariffs',
    titleFr: 'Actes NGAP & Tarifs Conventionnés',
    titleAr: 'تعريفات NGAP والشفاء',
    tabLabelEn: 'Formules & Pricing',
    tabLabelFr: 'Formules & Tarifs',
    tabLabelAr: 'الصيغ والأسعار',
    summaryEn: 'Convention consultation fees, CNAS coverage and NGAP codes',
    summaryFr: 'Tarifs actes NGAP, remboursement CNAS et ticket modérateur',
    summaryAr: 'تعريفات الأعمال الطبية وتغطية بطاقة الشفاء',
    keywords: ['ngap', 'chifa', 'cnas', 'medical', 'act', 'acte', 'tarif', 'الشفاء', 'أعمال طبية'],
  },

  // ── Reminders Engine ──
  {
    id: 'rem_quiet',
    tab: 'reminders',
    focusSection: 'reminder_quiet_hours',
    titleEn: 'Reminder Quiet Hours & Auto-Scan Controls',
    titleFr: 'Heures calmes & Analyse des rappels',
    titleAr: 'ساعات الهدوء وفحص التذكيرات',
    tabLabelEn: 'Reminders & Alerts',
    tabLabelFr: 'Rappels & Alertes',
    tabLabelAr: 'التذكيرات والتنبيهات',
    summaryEn: 'Quiet schedule, timezone, session auto-scan & live gateway flush',
    summaryFr: 'Plage silencieuse, fuseau horaire, scan auto & passerelle CRM',
    summaryAr: 'جدول ساعات الهدوء، الفحص التلقائي وبوابة الإرسال',
    keywords: ['quiet hours', 'reminder', 'schedule', 'scan', 'flush', 'heures calmes', 'rappel', 'تذكير', 'هدوء'],
  },
  {
    id: 'rem_rules',
    tab: 'reminders',
    focusSection: 'reminder_rules',
    titleEn: 'Automated Reminder Event Rules',
    titleFr: 'Règles de déclenchement des rappels',
    titleAr: 'قواعد التنبيه التلقائي',
    tabLabelEn: 'Reminders & Alerts',
    tabLabelFr: 'Rappels & Alertes',
    tabLabelAr: 'التذكيرات والتنبيهات',
    summaryEn: 'Sector-adapted rules, lead days, WhatsApp / Email / In-App channels',
    summaryFr: 'Règles adaptées au secteur, préavis, canaux WhatsApp/Email',
    summaryAr: 'قواعد مخصصة للنشاط، المهلة بالأيام، قنوات واتساب والبريد',
    keywords: ['trigger', 'whatsapp', 'email', 'lead days', 'channels', 'déclencheur', 'قواعد', 'واتساب'],
  },

  // ── Roles & Access + Security ──
  {
    id: 'roles_access_screens',
    tab: 'roles_access',
    focusSection: 'roles_access',
    titleEn: 'Roles & Screen Access',
    titleFr: 'Rôles & Accès Écrans',
    titleAr: 'الأدوار وصلاحيات الشاشات',
    tabLabelEn: 'Roles & Access',
    tabLabelFr: 'Rôles & Accès',
    tabLabelAr: 'الأدوار والصلاحيات',
    summaryEn: 'Set Can Access, View Only, or Cannot Access per role and screen (including Other)',
    summaryFr: 'Définir Accès complet, Lecture seule ou Aucun accès par rôle et écran (y compris Autre)',
    summaryAr: 'تحديد الوصول الكامل أو للعرض فقط أو بدون وصول لكل دور وشاشة (بما في ذلك أخرى)',
    keywords: ['role', 'permission', 'access', 'other', 'view only', 'rôle', 'droits', 'autre', 'lecture seule', 'صلاحيات', 'أدوار', 'أخرى'],
  },
  {
    id: 'sec_auth',
    tab: 'security_rbac',
    focusSection: 'sec_auth_policy',
    titleEn: 'Owner 2FA (TOTP) & Session Security',
    titleFr: 'Double authentification 2FA & Sécurité session',
    titleAr: 'المصادقة الثنائية وأمان الجلسة',
    tabLabelEn: 'Security & 2FA',
    tabLabelFr: 'Sécurité & 2FA',
    tabLabelAr: 'الأمان والمصادقة',
    summaryEn: 'Enroll TOTP authenticator, recovery codes & idle session lock',
    summaryFr: 'Configurer 2FA, codes de secours et verrouillage d’inactivité',
    summaryAr: 'تفعيل رمز المصادقة الثنائية، رموز الاسترداد وقفل الجلسة',
    keywords: ['2fa', 'totp', 'password', 'authenticator', 'idle', 'session', 'verrouillage', 'مصادقة', 'جلسة'],
  },
  {
    id: 'sec_pin',
    tab: 'security_rbac',
    focusSection: 'sec_pin_lockout',
    titleEn: 'Staff PIN Lockout Policy',
    titleFr: 'Politique de verrouillage PIN équipe',
    titleAr: 'سياسة قفل الرمز السري للفريق',
    tabLabelEn: 'Security & 2FA',
    tabLabelFr: 'Sécurité & 2FA',
    tabLabelAr: 'الأمان والمصادقة',
    summaryEn: 'Max failed PIN attempts & lockout duration enforced server-side',
    summaryFr: 'Nombre max d’essais PIN et durée de blocage côté serveur',
    summaryAr: 'الحد الأقصى لمحاولات الرمز السري ومدة القفل على الخادم',
    keywords: ['pin', 'lockout', 'staff', 'attempts', 'verrouillage', 'tentatives', 'رمز سري', 'حظر'],
  },

  // ── Branches & Devices ──
  {
    id: 'dev_hardware',
    tab: 'branches_devices',
    focusSection: 'hardware_autoid',
    titleEn: 'Barcode, QR & NFC Scanners',
    titleFr: 'Lecteurs Code-barres, QR & NFC',
    titleAr: 'أجهزة المسح (QR / الباركود / NFC)',
    tabLabelEn: 'Branches & Hardware',
    tabLabelFr: 'Agences & Matériel',
    tabLabelAr: 'الفروع والأجهزة',
    summaryEn: 'USB HID wedge, WebNFC & print sizes',
    summaryFr: 'Douchette USB, WebNFC et formats d’étiquettes',
    summaryAr: 'إعداد قارئ USB وNFC ومقاسات الطباعة',
    keywords: ['scanner', 'barcode', 'qr', 'nfc', 'usb', 'printer', 'label', 'douchette', 'imprimante', 'قارئ', 'باركود', 'طابعة'],
  },
  {
    id: 'integrations_brevo_email',
    tab: 'integrations',
    focusSection: 'brevo_email',
    titleEn: 'Email Integration with Brevo (300/day free)',
    titleFr: 'Intégration E-mail Brevo (300/jour gratuits)',
    titleAr: 'ربط البريد الإلكتروني عبر Brevo',
    tabLabelEn: 'Integrations',
    tabLabelFr: 'Intégrations',
    tabLabelAr: 'التكاملات',
    summaryEn: 'Connect your Brevo API key (encrypted), verify sender, test email & quota',
    summaryFr: 'Connecter votre clé API Brevo (chiffrée), expéditeur, test & quota',
    summaryAr: 'ربط مفتاح Brevo المشفر، توثيق المرسل، البريد التجريبي والحد اليومي',
    keywords: ['email', 'brevo', 'smtp', 'api key', 'sender', 'mail', 'e-mail', 'بريد', 'توثيق'],
  },
  {
    id: 'messaging_whatsapp_templates',
    tab: 'messaging',
    focusSection: 'whatsapp_templates',
    titleEn: 'Click-to-WhatsApp Templates & Preview',
    titleFr: 'Modèles Click-to-WhatsApp & Aperçu',
    titleAr: 'قوالب النقر إلى واتساب والمعاينة',
    tabLabelEn: 'Messaging',
    tabLabelFr: 'Messagerie',
    tabLabelAr: 'المراسلة',
    summaryEn: 'Starter templates, placeholders ({client_name}, {amount}, {due_date}, {card_link}) & popover toggle',
    summaryFr: 'Modèles prêts, variables ({client_name}, {amount}, {due_date}, {card_link}) & aperçu rapide',
    summaryAr: 'قوالب جاهزة ومتغيرات الرسائل ومعاينة فقاعة واتساب',
    keywords: ['whatsapp', 'messaging', 'template', 'wa.me', 'message', 'واتساب', 'قالب', 'رسالة'],
  },
  {
    id: 'dev_branches',
    tab: 'branches_devices',
    focusSection: 'branches_list',
    titleEn: 'Branches, Depots & Connected Terminals',
    titleFr: 'Agences, Dépôts & Terminaux connectés',
    titleAr: 'الفروع والمستودعات والأجهزة المتصلة',
    tabLabelEn: 'Branches & Hardware',
    tabLabelFr: 'Agences & Matériel',
    tabLabelAr: 'الفروع والأجهزة',
    summaryEn: 'Create branches/depots, inspect POS terminals & printers',
    summaryFr: 'Créer des agences/dépôts, voir les caisses et imprimantes',
    summaryAr: 'إدارة الفروع والمستودعات ونقاط البيع المتصلة',
    keywords: ['branch', 'depot', 'warehouse', 'terminal', 'pos', 'printer', 'agence', 'dépôt', 'caisse', 'فرع', 'مستودع', 'جهاز'],
  },

  // ── Plan & Limitations ──
  {
    id: 'lic_status',
    tab: 'license',
    focusSection: 'license_status',
    titleEn: 'Current Plan, Time Remaining & Quotas',
    titleFr: 'Forfait actuel, durée restante & limites',
    titleAr: 'الباقة الحالية والوقت المتبقي والحدود',
    tabLabelEn: 'Plan',
    tabLabelFr: 'Forfait',
    tabLabelAr: 'الباقة',
    summaryEn: 'View active plan, days remaining, branches used, staff/device limits & license key',
    summaryFr: 'Voir le forfait actif, jours restants, succursales utilisées, limites et clé',
    summaryAr: 'عرض الباقة الحالية والمدة المتبقية والفروع المستخدمة وحدود المستخدمين والأجهزة',
    keywords: ['plan', 'quota', 'limits', 'branches', 'remaining', 'expiration', 'license', 'billing', 'voucher', 'activation', 'subscription', 'forfait', 'limites', 'licence', 'abonnement', 'الباقة', 'الحدود', 'الفروع', 'المدة', 'رخصة', 'اشتراك'],
  },

  // ── Cloud & Backup ──
  {
    id: 'cld_sync',
    tab: 'cloud_backup',
    focusSection: 'cloud_sync',
    titleEn: 'Cloud Sync & Offline Queue',
    titleFr: 'Synchronisation Cloud & File hors ligne',
    titleAr: 'المزامنة السحابية والعمل دون اتصال',
    tabLabelEn: 'Cloud & Backup',
    tabLabelFr: 'Cloud & Sauvegarde',
    tabLabelAr: 'السحابة والنسخ',
    summaryEn: 'Supabase multi-device sync status & manual sync trigger',
    summaryFr: 'Statut synchronisation cloud et file de mutations locale',
    summaryAr: 'حالة المزامنة السحابية وطابور التغييرات المحلية',
    keywords: ['cloud', 'sync', 'supabase', 'offline', 'queue', 'synchronisation', 'سحابة', 'مزامنة'],
  },
  {
    id: 'cld_backup',
    tab: 'cloud_backup',
    focusSection: 'local_backup',
    titleEn: 'JSON Backup Export & Encrypted Restore',
    titleFr: 'Sauvegarde JSON & Restauration chiffrée',
    titleAr: 'النسخ الاحتياطي المشفر واستعادة البيانات JSON',
    tabLabelEn: 'Cloud & Backup',
    tabLabelFr: 'Cloud & Sauvegarde',
    tabLabelAr: 'السحابة والنسخ',
    summaryEn: 'Download plain or AES-256 passphrase-protected JSON snapshot or restore from file',
    summaryFr: 'Exporter en JSON ou archive protégée par mot de passe AES-256',
    summaryAr: 'تنزيل نسخة احتياطية JSON أو محمية بكلمة مرور AES-256',
    keywords: ['backup', 'restore', 'export', 'json', 'encrypt', 'passphrase', 'import backup', 'sauvegarde', 'restaurer', 'نسخ احتياطي', 'استعادة'],
  },

  // ── User Guide ──
  {
    id: 'guide_docs',
    tab: 'guide',
    focusSection: 'guide_docs',
    titleEn: 'User Manual & Interactive Setup Wizard',
    titleFr: 'Manuel d’utilisation & Assistant de configuration',
    titleAr: 'دليل الاستخدام ومعالج الإعداد التفاعلي',
    tabLabelEn: 'User Guide',
    tabLabelFr: 'Guide & Docs',
    tabLabelAr: 'دليل الاستخدام',
    summaryEn: 'Feature documentation, vertical workflows & guided tour',
    summaryFr: 'Documentation complète et relance de l’assistant',
    summaryAr: 'شرح الميزات ومسارات العمل وإعادة جولة الإعداد',
    keywords: ['guide', 'help', 'manual', 'docs', 'wizard', 'tour', 'aide', 'manuel', 'دليل', 'مساعدة'],
  },
  {
    id: 'guide_shortcuts',
    tab: 'guide',
    focusSection: 'guide_shortcuts',
    titleEn: 'Shortcuts & Keyboard Reference',
    titleFr: 'Raccourcis & Clavier',
    titleAr: 'اختصارات لوحة المفاتيح',
    tabLabelEn: 'User Guide',
    tabLabelFr: 'Guide & Docs',
    tabLabelAr: 'دليل الاستخدام',
    summaryEn: 'Searchable keyboard shortcuts scoped to your active category and role permissions',
    summaryFr: 'Raccourcis clavier filtrés selon votre catégorie et vos droits d’accès',
    summaryAr: 'اختصارات لوحة المفاتيح المخصصة لفئتك وصلاحيات دورك',
    keywords: [
      'shortcut',
      'shortcuts',
      'keyboard',
      'hotkey',
      'hotkeys',
      'keycap',
      'ctrl',
      'cmd',
      'raccourci',
      'raccourcis',
      'clavier',
      'اختصار',
      'اختصارات',
      'لوحة المفاتيح',
    ],
  },

  // ── Modules & Captures ──
  {
    id: 'modules_cross_app',
    tab: 'modules',
    focusSection: 'cross_app_modules',
    titleEn: 'Cross-App Modules (Tasks, Website, BI, Stock, History)',
    titleFr: 'Modules Transverses (Tâches, Site Web, BI, Stock)',
    titleAr: 'الوحدات المشتركة (المهام، الموقع، التقارير، المخزون)',
    tabLabelEn: 'Modules & Captures',
    tabLabelFr: 'Modules & Captures',
    tabLabelAr: 'الوحدات والالتقاط',
    summaryEn: 'Enable or hide optional workspace modules across navigation',
    summaryFr: 'Activer ou masquer les modules transverses du workspace',
    summaryAr: 'تفعيل أو إخفاء الوحدات الاختيارية في مساحة العمل',
    keywords: ['modules', 'tasks', 'website', 'bi', 'history', 'stock', 'scf', 'wms', 'وحدات', 'مخزون', 'موقع'],
  },
  {
    id: 'modules_captures',
    tab: 'modules',
    focusSection: 'capture_channels',
    titleEn: 'Capture Channels, CR80 Cards & Print Formats',
    titleFr: 'Capture Matérielle, Cartes CR80 & Impressions',
    titleAr: 'قنوات المسح والبطاقات ومقاسات الطباعة',
    tabLabelEn: 'Modules & Captures',
    tabLabelFr: 'Modules & Captures',
    tabLabelAr: 'الوحدات والالتقاط',
    summaryEn: 'Camera QR, USB HID, WebNFC, 80mm thermal, barcode & AWB labels',
    summaryFr: 'Caméra QR, douchette HID, WebNFC, ticket 80mm, étiquettes & AWB',
    summaryAr: 'الكاميرا، USB HID، NFC، طابعة 80mm وبطاقات CR80',
    keywords: ['capture', 'scanner', 'hid', 'nfc', 'cr80', '80mm', 'awb', 'barcode', 'طباعة', 'بطاقة'],
  },
];

function normalizeSearchToken(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function searchSettingsEntries(
  query: string,
  allowedTabs: Set<SettingsTabId>,
  language: 'en' | 'fr' | 'ar',
  limit = 10,
  context?: {
    category?: BusinessCategory;
    businessSize?: BusinessSize;
    supportsClientCardStudio?: boolean;
  }
): SettingsSearchEntry[] {
  const q = normalizeSearchToken(query);
  const pool = SETTINGS_SEARCH_ENTRIES.filter((entry) => {
    if (!allowedTabs.has(entry.tab)) return false;
    if (
      entry.id === 'sec_pin' &&
      context?.category &&
      !isSecurityPinLockoutRelevant(context.category, context.businessSize)
    ) {
      return false;
    }
    if (
      entry.id === 'biz_cards' &&
      context?.supportsClientCardStudio === false
    ) {
      return false;
    }
    if (
      entry.id === 'roles_access_screens' &&
      context?.category &&
      !isRolesAccessRelevant(context.category, context.businessSize)
    ) {
      return false;
    }
    if (
      entry.id === 'formules_garage_tariffs' &&
      context?.category &&
      context.category !== 'auto_garage'
    ) {
      return false;
    }
    if (
      entry.id === 'formules_medical_ngap_acts' &&
      context?.category &&
      context.category !== 'medical_clinic'
    ) {
      return false;
    }
    if (
      entry.id === 'formules_promotions' &&
      context?.category &&
      !isPromotionsFormuleEligibleCategory(context.category)
    ) {
      return false;
    }
    return true;
  });
  if (!q) {
    return pool.slice(0, limit);
  }

  const terms = q.split(/\s+/).filter(Boolean);
  const scored: Array<{ entry: SettingsSearchEntry; score: number }> = [];

  for (const entry of pool) {
    const titlePrimary = normalizeSearchToken(
      language === 'ar' ? entry.titleAr : language === 'fr' ? entry.titleFr : entry.titleEn
    );
    const allTitles = normalizeSearchToken(
      `${entry.titleEn} ${entry.titleFr} ${entry.titleAr}`
    );
    const allTabs = normalizeSearchToken(
      `${entry.tabLabelEn} ${entry.tabLabelFr} ${entry.tabLabelAr}`
    );
    const allSummaries = normalizeSearchToken(
      `${entry.summaryEn} ${entry.summaryFr} ${entry.summaryAr}`
    );
    const allKeywords = normalizeSearchToken(entry.keywords.join(' '));
    const haystack = `${allTitles} ${allTabs} ${allSummaries} ${allKeywords}`;

    if (!terms.every((term) => haystack.includes(term))) {
      continue;
    }

    let score = 0;
    if (titlePrimary.startsWith(q)) score += 120;
    else if (titlePrimary.includes(q)) score += 85;
    if (allTitles.includes(q)) score += 50;
    if (allKeywords.includes(q)) score += 40;
    if (allTabs.includes(q)) score += 25;
    if (allSummaries.includes(q)) score += 15;

    for (const term of terms) {
      if (titlePrimary.includes(term)) score += 20;
      else if (allKeywords.includes(term)) score += 12;
      else score += 5;
    }

    scored.push({ entry, score });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.entry);
}
