import type { BusinessCategory } from '../../types/index';
import { getComboSignature } from './keyFormatting';
import type { ShortcutCollision, ShortcutDef, ShortcutLocalizedText } from './types';

const L = (fr: string, en: string, ar: string): ShortcutLocalizedText => ({ fr, en, ar });

/** Global shell & search shortcuts active across every authenticated workspace. */
export const GLOBAL_SHORTCUTS: ShortcutDef[] = [
  {
    id: 'global.search',
    scope: 'global',
    category: 'global',
    allowedScreens: 'any',
    actionKind: 'shell',
    requiredAccess: 'none_ok',
    requiresNoInput: false,
    requiresNoOverlay: false,
    targetSelector: 'input[aria-controls="topbar-search-listbox"]',
    combos: [{ mod: true, key: 'k' }],
    label: L('Recherche globale', 'Global search', 'البحث الشامل'),
    description: L(
      'Ouvrir la recherche rapide pour accéder aux clients, documents ou écrans autorisés.',
      'Jump to any permitted client, document, or screen.',
      'الوصول السريع إلى العملاء أو المستندات أو الشاشات المسموح بها.'
    ),
    keywords: ['search', 'find', 'command', 'palette', 'recherche', 'chercher', 'بحث'],
  },
  {
    id: 'global.search_slash',
    scope: 'global',
    category: 'global',
    allowedScreens: 'any',
    actionKind: 'shell',
    requiredAccess: 'none_ok',
    requiresNoInput: true,
    requiresNoOverlay: true,
    targetSelector: 'input[aria-controls="topbar-search-listbox"]',
    combos: [{ key: '/' }],
    label: L('Focus recherche rapide', 'Quick search focus', 'التركيز على البحث السريع'),
    description: L(
      'Place le curseur dans la barre de recherche (hors saisie de texte).',
      'Focuses the top search bar when not typing in a field.',
      'يضع المؤشر في شريط البحث العلوي عند عدم الكتابة.'
    ),
    keywords: ['slash', 'search', 'recherche', 'بحث'],
  },
  {
    id: 'global.undo',
    scope: 'global',
    category: 'global',
    allowedScreens: 'any',
    actionKind: 'undo_redo',
    requiredAccess: 'full',
    requiresNoInput: true,
    requiresNoOverlay: true,
    combos: [{ mod: true, key: 'z' }],
    label: L('Annuler la dernière action', 'Undo latest action', 'التراجع عن آخر عملية'),
    description: L(
      'Annule la dernière opération réversible du site (réservé aux rôles avec écriture).',
      'Reverts the latest branch action (disabled on read-only views and auditor roles).',
      'يتراجع عن آخر عملية قابلة للتراجع في الفرع (معطل لوضع العرض فقط).'
    ),
    keywords: ['undo', 'revert', 'annuler', 'تراجع'],
  },
  {
    id: 'global.redo',
    scope: 'global',
    category: 'global',
    allowedScreens: 'any',
    actionKind: 'undo_redo',
    requiredAccess: 'full',
    requiresNoInput: true,
    requiresNoOverlay: true,
    combos: [{ mod: true, shift: true, key: 'z' }],
    label: L('Rétablir la dernière action', 'Redo latest action', 'إعادة آخر عملية'),
    description: L(
      'Rétablit la dernière opération annulée du site (réservé aux rôles avec écriture).',
      'Re-applies the latest undone branch action (disabled on read-only views and auditor roles).',
      'يعيد تنفيذ آخر عملية تم التراجع عنها (معطل لوضع العرض فقط).'
    ),
    keywords: ['redo', 'restore', 'rétablir', 'إعادة'],
  },
  {
    id: 'global.focus_mode',
    scope: 'global',
    category: 'global',
    allowedScreens: 'any',
    actionKind: 'shell',
    requiredAccess: 'none_ok',
    requiresNoInput: false,
    requiresNoOverlay: false,
    combos: [{ mod: true, shift: true, key: 'f' }],
    label: L('Mode concentration', 'Focus Mode', 'وضع التركيز'),
    description: L(
      'Masque ou réaffiche les barres latérales et supérieures pour un travail sans distraction.',
      'Toggles Focus Mode to hide sidebars and top chrome.',
      'يخفي أو يظهر الأشرطة الجانبية والعلوية للعمل دون تشتيت.'
    ),
    keywords: ['focus', 'zen', 'distraction', 'concentration', 'تركيز'],
  },
  {
    id: 'global.toggle_topbar',
    scope: 'global',
    category: 'global',
    allowedScreens: 'any',
    actionKind: 'shell',
    requiredAccess: 'none_ok',
    requiresNoInput: false,
    requiresNoOverlay: false,
    combos: [{ mod: true, key: '\\' }],
    label: L('Réduire / afficher la barre', 'Collapse / expand header', 'طي أو إظهار الشريط العلوي'),
    description: L(
      'Replie ou déploie la barre supérieure (hors Mode concentration).',
      'Collapses or restores the top navigation bar outside Focus Mode.',
      'يطوي أو يوسع الشريط العلوي خارج وضع التركيز.'
    ),
    keywords: ['header', 'topbar', 'collapse', 'barre', 'شريط'],
  },
  {
    id: 'global.escape',
    scope: 'global',
    category: 'global',
    allowedScreens: 'any',
    actionKind: 'shell',
    requiredAccess: 'none_ok',
    requiresNoInput: false,
    requiresNoOverlay: false,
    combos: [{ key: 'escape' }],
    label: L('Fermer / Quitter le mode', 'Close / Exit mode', 'إغلاق / الخروج من الوضع'),
    description: L(
      'Ferme la fenêtre active, le menu ou quitte le Mode concentration.',
      'Closes the active dialog, menu, popover, or exits Focus Mode.',
      'يغلق النافذة أو القائمة النشطة أو يخرج من وضع التركيز.'
    ),
    keywords: ['escape', 'esc', 'close', 'fermer', 'إغلاق'],
  },
  // Hint-only combobox navigation shortcuts
  {
    id: 'global.search_nav',
    scope: 'global',
    category: 'global',
    allowedScreens: 'any',
    actionKind: 'shell',
    requiredAccess: 'none_ok',
    requiresNoInput: false,
    requiresNoOverlay: false,
    hintOnly: true,
    combos: [{ key: 'arrowdown' }, { key: 'arrowup' }],
    label: L('Naviguer dans les résultats', 'Navigate search results', 'التنقل بين نتائج البحث'),
    description: L(
      'Déplace la sélection dans le menu déroulant de recherche globale.',
      'Moves selection through the global search results list.',
      'ينقل التحديد داخل قائمة نتائج البحث الشامل.'
    ),
    keywords: ['arrow', 'navigate', 'search', 'flèche', 'سهم', 'تنقل'],
  },
  {
    id: 'global.search_open',
    scope: 'global',
    category: 'global',
    allowedScreens: 'any',
    actionKind: 'shell',
    requiredAccess: 'none_ok',
    requiresNoInput: false,
    requiresNoOverlay: false,
    hintOnly: true,
    combos: [{ key: 'enter' }],
    label: L('Ouvrir le résultat sélectionné', 'Open selected result', 'فتح النتيجة المحددة'),
    description: L(
      'Ouvre la fiche ou l’écran sélectionné dans la recherche globale.',
      'Opens the highlighted record or screen in global search.',
      'يفتح السجل أو الشاشة المحددة في البحث الشامل.'
    ),
    keywords: ['enter', 'open', 'ouvrir', 'فتح'],
  },
  {
    id: 'global.search_action',
    scope: 'global',
    category: 'global',
    allowedScreens: 'any',
    actionKind: 'shell',
    requiredAccess: 'none_ok',
    requiresNoInput: false,
    requiresNoOverlay: false,
    hintOnly: true,
    combos: [{ shift: true, key: 'enter' }],
    label: L('Action rapide du résultat', 'Run result quick action', 'تنفيذ إجراء النتيجة السريع'),
    description: L(
      'Exécute l’action secondaire associée à la fiche trouvée.',
      'Triggers the trailing quick action on the selected search item.',
      'ينفذ الإجراء السريع المرتبط بالنتيجة المحددة.'
    ),
    keywords: ['shift', 'enter', 'action', 'إجراء'],
  },
];

/** Navigation shortcuts — strictly bound to the active category & role permissions. */
export const NAVIGATION_SHORTCUTS: ShortcutDef[] = [
  {
    id: 'nav.home',
    scope: 'navigation',
    category: 'global',
    allowedScreens: 'any',
    actionKind: 'navigate',
    requiredAccess: 'none_ok',
    requiresNoInput: true,
    requiresNoOverlay: true,
    combos: [{ alt: true, key: 'h' }],
    label: L('Accueil du rôle', 'Go to role home', 'العودة إلى الرئيسية'),
    description: L(
      'Ouvre l’écran d’accueil autorisé de votre rôle dans la catégorie active uniquement.',
      'Navigates strictly to your role’s permitted landing screen in the active category.',
      'يفتح الشاشة الرئيسية المسموح بها لدورك ضمن الفئة النشطة فقط.'
    ),
    keywords: ['home', 'dashboard', 'accueil', 'رئيسية'],
  },
  {
    id: 'nav.settings',
    scope: 'navigation',
    category: 'global',
    allowedScreens: 'any',
    targetScreen: 'settings',
    actionKind: 'navigate',
    requiredAccess: 'view',
    requiresNoInput: false,
    requiresNoOverlay: true,
    combos: [{ mod: true, key: ',' }],
    label: L('Ouvrir les paramètres', 'Open Settings', 'فتح الإعدادات'),
    description: L(
      'Accède à l’écran Paramètres et Guide (selon vos droits d’accès).',
      'Opens Workspace Settings when permitted for your role.',
      'يفتح شاشة الإعدادات والدليل حسب صلاحيات دورك.'
    ),
    keywords: ['settings', 'preferences', 'paramètres', 'إعدادات'],
  },
];

/** Universal collection & screen toolbar shortcuts (scoped to active mounted workspace). */
export const TOOLBAR_SHORTCUTS: ShortcutDef[] = [
  {
    id: 'toolbar.primary_action',
    scope: 'toolbar',
    category: 'global',
    allowedScreens: 'any',
    actionKind: 'mutate',
    requiredAccess: 'full',
    requiresNoInput: true,
    requiresNoOverlay: true,
    targetSelector: '[data-guide-target="header-primary-action"], button[data-screen-primary-action="true"]',
    combos: [{ key: 'n' }],
    label: L('Action principale', 'Primary screen action', 'الإجراء الرئيسي للشاشة'),
    description: L(
      'Lance le bouton principal de création ou d’ouverture de l’écran actif (accès complet requis).',
      'Triggers the active screen’s main create or open button (requires full access).',
      'ينفذ الزر الرئيسي للإنشاء أو الفتح في الشاشة النشطة (يتطلب صلاحية كاملة).'
    ),
    keywords: ['new', 'add', 'create', 'primary', 'nouveau', 'ajouter', 'جديد', 'إضافة'],
  },
  {
    id: 'toolbar.local_search',
    scope: 'toolbar',
    category: 'global',
    allowedScreens: 'any',
    actionKind: 'read',
    requiredAccess: 'view',
    requiresNoInput: true,
    requiresNoOverlay: true,
    targetSelector: '[data-guide-target="toolbar-search"] input, [data-guide-target="toolbar-search"] button',
    combos: [{ key: 'f' }],
    label: L('Filtrer / rechercher dans la liste', 'Search current list', 'البحث داخل القائمة'),
    description: L(
      'Ouvre et place le curseur dans la recherche locale du tableau actif.',
      'Opens and focuses the active collection’s local search field.',
      'يفتح ويركز على حقل البحث المحلي في القائمة الحالية.'
    ),
    keywords: ['filter', 'search', 'list', 'liste', 'بحث', 'تصفية'],
  },
  {
    id: 'toolbar.advanced_filters',
    scope: 'toolbar',
    category: 'global',
    allowedScreens: 'any',
    actionKind: 'read',
    requiredAccess: 'view',
    requiresNoInput: true,
    requiresNoOverlay: true,
    targetSelector: 'button[data-filter-trigger="true"]',
    combos: [{ shift: true, key: 'f' }],
    label: L('Filtres avancés', 'Advanced filters', 'المرشحات المتقدمة'),
    description: L(
      'Ouvre le panneau de filtrage avancé de la vue active.',
      'Opens the advanced filter panel for the active list.',
      'يفتح لوحة المرشحات المتقدمة للقائمة الحالية.'
    ),
    keywords: ['filters', 'advanced', 'filtres', 'مرشحات'],
  },
  {
    id: 'toolbar.cycle_view',
    scope: 'toolbar',
    category: 'global',
    allowedScreens: 'any',
    actionKind: 'read',
    requiredAccess: 'view',
    requiresNoInput: true,
    requiresNoOverlay: true,
    targetSelector: '[data-guide-target="toolbar-views"] [role="radio"]',
    combos: [{ key: 'v' }],
    label: L('Changer de vue', 'Cycle view mode', 'تبديل طريقة العرض'),
    description: L(
      'Bascule entre Liste, Grille et Calendrier selon les vues disponibles.',
      'Cycles through List, Grid, and Calendar views when available.',
      'يبدّل بين عرض القائمة والشبكة والتقويم عند توفرها.'
    ),
    keywords: ['view', 'grid', 'list', 'calendar', 'vue', 'grille', 'عرض'],
  },
  {
    id: 'toolbar.export',
    scope: 'toolbar',
    category: 'global',
    allowedScreens: 'any',
    actionKind: 'export',
    requiredAccess: 'view',
    requiresNoInput: true,
    requiresNoOverlay: true,
    targetSelector: '[data-guide-target="toolbar-export"] button',
    combos: [{ key: 'e' }],
    label: L('Exporter les données', 'Export visible data', 'تصدير البيانات'),
    description: L(
      'Déclenche l’export de la liste active si autorisé par votre rôle.',
      'Triggers export for the active view when permitted for your role.',
      'ينفذ تصدير القائمة النشطة عند السماح بذلك لدورك.'
    ),
    keywords: ['export', 'csv', 'download', 'exporter', 'تصدير'],
  },
  {
    id: 'toolbar.expand_pod',
    scope: 'toolbar',
    category: 'global',
    allowedScreens: 'any',
    actionKind: 'read',
    requiredAccess: 'view',
    requiresNoInput: true,
    requiresNoOverlay: true,
    targetSelector: '[data-action="toggle-expand-pod"]',
    combos: [{ key: 'x' }],
    label: L('Agrandir / restaurer la liste', 'Expand / restore list', 'توسيع أو استعادة القائمة'),
    description: L(
      'Masque ou réaffiche les cartes d’indicateurs au-dessus du tableau.',
      'Collapses or restores the upper KPI summary pods above the list.',
      'يخفي أو يظهر بطاقات المؤشرات العلوية فوق الجدول.'
    ),
    keywords: ['expand', 'collapse', 'pod', 'agrandir', 'توسيع'],
  },
  {
    id: 'toolbar.reset_filters',
    scope: 'toolbar',
    category: 'global',
    allowedScreens: 'any',
    actionKind: 'read',
    requiredAccess: 'view',
    requiresNoInput: true,
    requiresNoOverlay: true,
    targetSelector: '[data-action="reset-filters"]',
    combos: [{ alt: true, key: 'r' }],
    label: L('Réinitialiser les filtres', 'Reset filters', 'إعادة تعيين المرشحات'),
    description: L(
      'Efface la recherche locale et tous les filtres actifs de la liste.',
      'Clears local search and every active filter on the current list.',
      'يمسح البحث المحلي وجميع المرشحات النشطة في القائمة.'
    ),
    keywords: ['reset', 'clear', 'réinitialiser', 'إعادة تعيين'],
  },
  {
    id: 'toolbar.print',
    scope: 'toolbar',
    category: 'global',
    allowedScreens: 'any',
    actionKind: 'read',
    requiredAccess: 'view',
    requiresNoInput: true,
    requiresNoOverlay: true,
    targetSelector: '[data-action="print-list"]',
    combos: [{ alt: true, key: 'p' }],
    label: L('Imprimer la vue', 'Print current view', 'طباعة العرض الحالي'),
    description: L(
      'Lance l’impression propre de la liste active sans conflit avec Ctrl+P.',
      'Prints the active collection view without overriding browser Ctrl+P.',
      'يطبع القائمة الحالية دون تعارض مع اختصار المتصفح.'
    ),
    keywords: ['print', 'imprimer', 'طباعة'],
  },
];

/**
 * Strictly isolated per-category namespaces (all 16 canonical Atrium categories).
 * Keys NEVER bleed across categories: lookup happens strictly on CATEGORY_SHORTCUTS[activeCategory].
 */
export const CATEGORY_SHORTCUTS: Record<BusinessCategory, ShortcutDef[]> = {
  membership_session: [
    {
      id: 'cat.membership.kiosk',
      scope: 'category',
      category: 'membership_session',
      allowedScreens: 'any',
      targetScreen: 'kiosk',
      actionKind: 'navigate',
      requiredAccess: 'view',
      requiresNoInput: true,
      requiresNoOverlay: true,
      combos: [{ alt: true, key: 'k' }],
      label: L('Kiosque d’accueil', 'Front-desk check-in kiosk', 'كشك استقبال الأعضاء'),
      description: L(
        'Ouvre le kiosque de pointage QR/NFC des adhérents.',
        'Opens the membership QR/NFC check-in kiosk.',
        'يفتح كشك تسجيل دخول الأعضاء عبر QR/NFC.'
      ),
      keywords: ['kiosk', 'checkin', 'qr', 'nfc', 'gym', 'accueil', 'كشك', 'دخول'],
    },
    {
      id: 'cat.membership.new_member',
      scope: 'category',
      category: 'membership_session',
      allowedScreens: ['members'],
      dataActions: ['add-member', 'add-session', 'open-shop', 'finance-reminders'],
      actionKind: 'mutate',
      requiredAccess: 'full',
      requiresNoInput: true,
      requiresNoOverlay: true,
      targetSelector: 'button[data-action="add-member"]',
      hintOnly: true,
      combos: [{ key: 'n' }],
      label: L('Nouvel adhérent', 'Add member', 'إضافة عضو جديد'),
      description: L(
        'Crée une fiche adhérent dans l’écran Membres.',
        'Creates a new member record on the Members screen.',
        'ينشئ ملف عضو جديد في شاشة الأعضاء.'
      ),
      keywords: ['member', 'adhérent', 'abonnement', 'عضو'],
    },
    {
      id: 'cat.membership.quick_action',
      scope: 'category',
      category: 'membership_session',
      allowedScreens: ['dashboard', 'members', 'scheduler', 'history'],
      targetSelector: 'button[data-action="finance-reminders"], button[data-action="open-shop"], button[data-action="add-session"]',
      dataActions: ['finance-reminders', 'open-shop', 'add-session'],
      actionKind: 'mutate',
      requiredAccess: 'full',
      requiresNoInput: true,
      requiresNoOverlay: true,
      combos: [{ alt: true, key: 't' }],
      label: L('Action rapide club', 'Quick club action', 'إجراء سريع للنادي'),
      description: L(
        'Déclenche l’action secondaire active (rappels, boutique ou séance).',
        'Runs the active club screen’s secondary action (reminders, shop, or session).',
        'ينفذ الإجراء الثانوي النشط (التذكيرات أو المتجر أو الحصة).'
      ),
      keywords: ['reminders', 'shop', 'session', 'rappels', 'séance', 'حصة'],
    },
  ],

  appointment_service: [
    {
      id: 'cat.appointment.kiosk',
      scope: 'category',
      category: 'appointment_service',
      allowedScreens: 'any',
      targetScreen: 'scheduler',
      targetSelector: 'button[data-action="quick-chair"], button[data-action="book-appointment"]',
      dataActions: ['quick-chair', 'book-appointment'],
      actionKind: 'navigate',
      requiredAccess: 'view',
      requiresNoInput: true,
      requiresNoOverlay: true,
      combos: [{ alt: true, key: 'k' }],
      label: L('Kiosque fauteuil rapide', 'Quick-chair kiosk', 'كشك الاستقبال السريع'),
      description: L(
        'Ouvre le planning ou le kiosque fauteuil rapide du salon.',
        'Opens the appointment schedule or quick-chair kiosk.',
        'يفتح جدول المواعيد أو كشك الكرسي السريع.'
      ),
      keywords: ['kiosk', 'chair', 'salon', 'rdv', 'fauteuil', 'موعد'],
    },
    {
      id: 'cat.appointment.hammam',
      scope: 'category',
      category: 'appointment_service',
      allowedScreens: ['scheduler', 'members'],
      targetSelector: 'button[data-action="add-hammam-session"], button[data-action="finance-entry"]',
      dataActions: ['add-hammam-session', 'finance-entry'],
      actionKind: 'mutate',
      requiredAccess: 'full',
      requiresNoInput: true,
      requiresNoOverlay: true,
      combos: [{ alt: true, key: 't' }],
      label: L('Séance / caisse rapide', 'Quick session / cash entry', 'جلسة أو قيد مالي سريع'),
      description: L(
        'Crée une séance hammam ou une écriture rapide de caisse.',
        'Opens a hammam session or quick finance entry.',
        'ينشئ جلسة أو قيداً مالياً سريعاً.'
      ),
      keywords: ['hammam', 'session', 'caisse', 'séance', 'جلسة'],
    },
  ],

  pos_inventory: [
    {
      id: 'cat.pos.register',
      scope: 'category',
      category: 'pos_inventory',
      allowedScreens: 'any',
      targetScreen: 'shop',
      targetSelector: 'button[data-action="pos-open-register"]',
      dataActions: ['pos-open-register'],
      actionKind: 'navigate',
      requiredAccess: 'view',
      requiresNoInput: true,
      requiresNoOverlay: true,
      combos: [{ alt: true, key: 'k' }],
      label: L('Ouvrir la caisse', 'Open checkout register', 'فتح الصندوق'),
      description: L(
        'Accède directement à la caisse tactile point de vente.',
        'Opens the POS checkout register screen.',
        'يفتح شاشة صندوق البيع السريع.'
      ),
      keywords: ['pos', 'register', 'checkout', 'caisse', 'vente', 'صندوق', 'بيع'],
    },
    {
      id: 'cat.pos.finance_entry',
      scope: 'category',
      category: 'pos_inventory',
      allowedScreens: ['shop', 'registrations'],
      targetSelector: 'button[data-action="finance-entry"]',
      dataActions: ['finance-entry'],
      actionKind: 'mutate',
      requiredAccess: 'full',
      requireFinanceTab: true,
      requiresNoInput: true,
      requiresNoOverlay: true,
      combos: [{ alt: true, key: 't' }],
      label: L('Écriture de caisse', 'POS finance entry', 'قيد مالي للصندوق'),
      description: L(
        'Enregistre une opération de caisse (réservé aux rôles finance POS).',
        'Logs a cash register entry (POS finance roles only).',
        'يسجل عملية مالية في الصندوق (لأدوار المالية فقط).'
      ),
      keywords: ['finance', 'cash', 'caisse', 'مالي'],
    },
  ],

  project_milestone: [
    {
      id: 'cat.pm.payroll',
      scope: 'category',
      category: 'project_milestone',
      allowedScreens: 'any',
      targetScreen: 'pm_compta_payroll',
      actionKind: 'navigate',
      requiredAccess: 'view',
      requireFinanceTab: true,
      requiresNoInput: true,
      requiresNoOverlay: true,
      combos: [{ alt: true, key: 'f' }],
      label: L('Paie & CCP', 'Payroll & CCP', 'الأجور وCCP'),
      description: L(
        'Ouvre le module Paie & virements CCP (rôles comptables autorisés).',
        'Opens Payroll & CCP disbursements for authorized finance roles.',
        'يفتح وحدة الأجور وتحويلات CCP للمحاسبين المصرح لهم.'
      ),
      keywords: ['payroll', 'ccp', 'compta', 'paie', 'أجور'],
    },
    {
      id: 'cat.pm.quick_action',
      scope: 'category',
      category: 'project_milestone',
      allowedScreens: ['pm_cp_projects', 'pm_sup_missions', 'pm_compta_payroll'],
      targetSelector:
        'button[data-action="open-print-cart"], button[data-action="open-rollcall"], button[data-action="generate-all-ccp"], button[data-action="pm-log-time"]',
      dataActions: ['open-print-cart', 'open-rollcall', 'generate-all-ccp', 'pm-log-time'],
      actionKind: 'mutate',
      requiredAccess: 'full',
      requiresNoInput: true,
      requiresNoOverlay: true,
      combos: [{ alt: true, key: 't' }],
      label: L('Action rapide projet', 'Quick project action', 'إجراء سريع للمشروع'),
      description: L(
        'Ouvre le panier print, pointage ou lot CCP selon votre écran projet.',
        'Triggers print cart, roll-call, time log, or CCP batch for the active project role screen.',
        'ينفذ الإجراء الثانوي النشط حسب دورك في المشروع.'
      ),
      keywords: ['print', 'rollcall', 'ccp', 'time', 'projet', 'مشروع'],
    },
  ],

  rental_booking: [
    {
      id: 'cat.rental.timeline',
      scope: 'category',
      category: 'rental_booking',
      allowedScreens: ['scheduler', 'registrations'],
      targetSelector: 'button[data-action="new-timeline-booking"], button[data-action="new-venue-booking"]',
      dataActions: ['new-timeline-booking', 'new-venue-booking'],
      actionKind: 'mutate',
      requiredAccess: 'full',
      requiresNoInput: true,
      requiresNoOverlay: true,
      combos: [{ alt: true, key: 't' }],
      label: L('Réservation sur planning', 'New timeline booking', 'حجز جديد على الجدول'),
      description: L(
        'Crée une nouvelle réservation directement sur la timeline des espaces/véhicules.',
        'Creates a booking directly from the venue/fleet timeline.',
        'ينشئ حجزاً جديداً مباشرة على الجدول الزمني.'
      ),
      keywords: ['booking', 'timeline', 'venue', 'location', 'réservation', 'حجز'],
    },
  ],

  education_cohort: [
    {
      id: 'cat.edu.kiosk',
      scope: 'category',
      category: 'education_cohort',
      allowedScreens: 'any',
      targetScreen: 'scheduler',
      targetSelector: 'button[data-action="edu-session"], button[data-action="edu-driving-log"]',
      dataActions: ['edu-session', 'edu-driving-log'],
      actionKind: 'navigate',
      requiredAccess: 'view',
      requiresNoInput: true,
      requiresNoOverlay: true,
      combos: [{ alt: true, key: 'k' }],
      label: L('Appel / kiosque de présence', 'Roll-call attendance kiosk', 'كشك الحضور والغياب'),
      description: L(
        'Ouvre la feuille d’appel et le planning des cohortes.',
        'Opens the cohort roll-call attendance schedule.',
        'يفتح جدول الحضور والغياب للأفواج.'
      ),
      keywords: ['attendance', 'rollcall', 'cohort', 'appel', 'présence', 'حضور'],
    },
    {
      id: 'cat.edu.quick_log',
      scope: 'category',
      category: 'education_cohort',
      allowedScreens: ['scheduler', 'members'],
      targetSelector: 'button[data-action="edu-driving-log"], button[data-action="edu-k12-service"]',
      dataActions: ['edu-driving-log', 'edu-k12-service'],
      actionKind: 'mutate',
      requiredAccess: 'full',
      requiresNoInput: true,
      requiresNoOverlay: true,
      combos: [{ alt: true, key: 't' }],
      label: L('Saisie conduite / service', 'Driving log / school service', 'سجل القيادة أو الخدمة'),
      description: L(
        'Enregistre un carnet de conduite ou un service scolaire actif.',
        'Logs a driving hour entry or K12 service record.',
        'يسجل حصة قيادة أو خدمة مدرسية.'
      ),
      keywords: ['driving', 'student', 'service', 'conduite', 'طالب'],
    },
  ],

  freelance_solo: [
    {
      id: 'cat.freelance.time',
      scope: 'category',
      category: 'freelance_solo',
      allowedScreens: ['scheduler', 'members', 'shop'],
      targetSelector: 'button[data-action="add-manual-time"], button[data-action="add-freelance-expense"]',
      dataActions: ['add-manual-time', 'add-freelance-expense'],
      actionKind: 'mutate',
      requiredAccess: 'full',
      requiresNoInput: true,
      requiresNoOverlay: true,
      combos: [{ alt: true, key: 't' }],
      label: L('Saisie de temps / dépense', 'Log time / expense', 'تسجيل وقت أو مصروف'),
      description: L(
        'Ajoute une entrée de temps manuelle ou une dépense freelance.',
        'Adds a manual time entry or freelance expense.',
        'يضيف سجل وقت يدوي أو مصروف عمل حر.'
      ),
      keywords: ['time', 'expense', 'timer', 'temps', 'dépense', 'وقت'],
    },
  ],

  trading_commercial: [
    {
      id: 'cat.trading.round',
      scope: 'category',
      category: 'trading_commercial',
      allowedScreens: ['trading_sales', 'trading_inventory'],
      targetSelector: 'button[data-action="trading-round"], button[data-action="trading-transfer"]',
      dataActions: ['trading-round', 'trading-transfer'],
      actionKind: 'mutate',
      requiredAccess: 'full',
      requiresNoInput: true,
      requiresNoOverlay: true,
      combos: [{ alt: true, key: 't' }],
      label: L('Tournée / transfert stock', 'Delivery round / stock transfer', 'جولة توزيع أو تحويل مخزون'),
      description: L(
        'Ouvre une nouvelle tournée commerciale ou un transfert inter-dépôts.',
        'Starts a sales delivery round or inter-depot stock transfer.',
        'يفتح جولة مبيعات أو تحويل مخزون بين المستودعات.'
      ),
      keywords: ['round', 'transfer', 'stock', 'tournée', 'transfert', 'تحويل'],
    },
  ],

  medical_clinic: [
    {
      id: 'cat.medical.cash_bordereau',
      scope: 'category',
      category: 'medical_clinic',
      allowedScreens: ['scheduler', 'shop', 'registrations'],
      targetSelector:
        'button[data-action="med-transmit-bordereau"], button[data-action="med-close-cash"], button[data-action="med-new-consumable"]',
      dataActions: ['med-transmit-bordereau', 'med-close-cash', 'med-new-consumable'],
      actionKind: 'mutate',
      requiredAccess: 'full',
      requireFinanceTab: true,
      requiresNoInput: true,
      requiresNoOverlay: true,
      combos: [{ alt: true, key: 't' }],
      label: L('Bordereau / clôture caisse', 'Transmit bordereau / close cash', 'إرسال حافظة أو إغلاق الصندوق'),
      description: L(
        'Exécute l’action de facturation médicale autorisée (bordereau ou clôture caisse).',
        'Runs the permitted medical billing action (bordereau or cash close).',
        'ينفذ إجراء الفوترة الطبية المصرح به.'
      ),
      keywords: ['bordereau', 'cash', 'cnas', 'billing', 'caisse', 'فوترة', 'صندوق'],
    },
  ],

  auto_garage: [
    {
      id: 'cat.garage.tire_fleet',
      scope: 'category',
      category: 'auto_garage',
      allowedScreens: ['members', 'clients', 'shop', 'scheduler'],
      targetSelector: 'button[data-action="garage-tire"], button[data-action="garage-new-fleet"]',
      dataActions: ['garage-tire', 'garage-new-fleet'],
      actionKind: 'mutate',
      requiredAccess: 'full',
      requiresNoInput: true,
      requiresNoOverlay: true,
      combos: [{ alt: true, key: 't' }],
      label: L('Pneu / compte flotte', 'Tire entry / fleet account', 'إطارات أو حساب أسطول'),
      description: L(
        'Ajoute une fiche gardiennage pneus ou un compte flotte entreprise.',
        'Opens tire storage entry or fleet client account creation.',
        'يفتح سجل إطارات أو إنشاء حساب أسطول.'
      ),
      keywords: ['tire', 'fleet', 'garage', 'pneu', 'flotte', 'إطارات', 'أسطول'],
    },
  ],

  real_estate: [
    {
      id: 'cat.re.notary_visit',
      scope: 'category',
      category: 'real_estate',
      allowedScreens: ['realestate_mandates', 'scheduler', 'registrations'],
      targetSelector: 'button[data-action="re-notary"], button[data-action="re-new-visit"]',
      dataActions: ['re-notary', 're-new-visit'],
      actionKind: 'mutate',
      requiredAccess: 'full',
      requiresNoInput: true,
      requiresNoOverlay: true,
      combos: [{ alt: true, key: 't' }],
      label: L('Simulateur notaire / visite', 'Notary simulator / visit', 'محاكي الموثق أو زيارة'),
      description: L(
        'Ouvre le simulateur de frais de notaire ou un bon de visite.',
        'Opens the notary fee simulator or creates a visit slip.',
        'يفتح محاكي رسوم الموثق أو وصل زيارة عقارية.'
      ),
      keywords: ['notary', 'visit', 'notaire', 'visite', 'موثق', 'زيارة'],
    },
  ],

  manufacturing_production: [
    {
      id: 'cat.mfg.andon_voucher',
      scope: 'category',
      category: 'manufacturing_production',
      allowedScreens: ['scheduler', 'registrations', 'shop'],
      targetSelector: 'button[data-action="andon-alert"], button[data-action="mfg-new-voucher"]',
      dataActions: ['andon-alert', 'mfg-new-voucher'],
      actionKind: 'mutate',
      requiredAccess: 'full',
      requiresNoInput: true,
      requiresNoOverlay: true,
      combos: [{ alt: true, key: 't' }],
      label: L('Alerte Andon / bon matière', 'Andon alert / material voucher', 'تنبيه أندون أو وصل مواد'),
      description: L(
        'Déclenche une alerte poste Andon ou émet un bon de sortie matière.',
        'Raises a workstation Andon alert or issues a material voucher.',
        'يرسل تنبيه أندون أو يصدر وصل صرف مواد.'
      ),
      keywords: ['andon', 'voucher', 'material', 'atelier', 'bon', 'تنبيه', 'مواد'],
    },
  ],

  legal_accounting: [
    {
      id: 'cat.legal.trust_fee',
      scope: 'category',
      category: 'legal_accounting',
      allowedScreens: ['registrations', 'members', 'clients'],
      targetSelector: 'button[data-action="legal-fee"]',
      dataActions: ['legal-fee'],
      actionKind: 'mutate',
      requiredAccess: 'full',
      requireFinanceTab: true,
      requiresNoInput: true,
      requiresNoOverlay: true,
      combos: [{ alt: true, key: 't' }],
      label: L('Provision / honoraires', 'Retainer / legal fee', 'أتعاب أو أمانة'),
      description: L(
        'Enregistre un mouvement d’honoraires ou de compte séquestre (rôles finance).',
        'Records a fee or trust ledger movement (authorized finance roles).',
        'يسجل حركة أتعاب أو حساب أمانات (للأدوار المالية).'
      ),
      keywords: ['fee', 'trust', 'honoraires', 'séquestre', 'أتعاب'],
    },
  ],

  logistics_delivery: [
    {
      id: 'cat.logistics.scanner',
      scope: 'category',
      category: 'logistics_delivery',
      allowedScreens: 'any',
      targetScreen: 'scheduler',
      targetSelector: 'button[data-action="open-sfp01-modal"], button[data-action="add-manifest"]',
      dataActions: ['open-sfp01-modal', 'add-manifest'],
      actionKind: 'navigate',
      requiredAccess: 'view',
      requiresNoInput: true,
      requiresNoOverlay: true,
      combos: [{ alt: true, key: 'k' }],
      label: L('Scanner colis / manifeste', 'Parcel scanner / manifest', 'ماسح الطرود أو البيان'),
      description: L(
        'Ouvre le flux manifeste ou bordereau COD SFP-01 de livraison.',
        'Opens the logistics scanner, manifest, or COD SFP-01 flow.',
        'يفتح ماسح الطرود أو كشف الشحن والتوصيل.'
      ),
      keywords: ['scanner', 'barcode', 'manifest', 'cod', 'colis', 'طرد', 'ماسح'],
    },
  ],

  construction_contractor: [
    {
      id: 'cat.contractor.hse_quote',
      scope: 'category',
      category: 'construction_contractor',
      allowedScreens: ['members', 'scheduler', 'clients', 'shop'],
      targetSelector:
        'button[data-action="add-hse-incident"], button[data-action="add-quick-quote"], button[data-action="add-material-req"]',
      dataActions: ['add-hse-incident', 'add-quick-quote', 'add-material-req'],
      actionKind: 'mutate',
      requiredAccess: 'full',
      requiresNoInput: true,
      requiresNoOverlay: true,
      combos: [{ alt: true, key: 't' }],
      label: L('HSE / devis rapide chantier', 'HSE incident / quick quote', 'حادث سلامة أو عرض سعر سريع'),
      description: L(
        'Déclare un incident HSE, une demande matière ou un devis rapide.',
        'Logs an HSE incident, material requisition, or quick site quote.',
        'يسجل حادث سلامة أو طلب مواد أو عرض سعر سريع.'
      ),
      keywords: ['hse', 'quote', 'chantier', 'devis', 'سلامة', 'عرض'],
    },
  ],

  agriculture_farming: [
    {
      id: 'cat.agri.irrigation_milking',
      scope: 'category',
      category: 'agriculture_farming',
      allowedScreens: ['members', 'scheduler', 'shop', 'registrations'],
      targetSelector:
        'button[data-action="log-irrigation"], button[data-action="add-milking"], button[data-action="add-health-event"]',
      dataActions: ['log-irrigation', 'add-milking', 'add-health-event'],
      actionKind: 'mutate',
      requiredAccess: 'full',
      requiresNoInput: true,
      requiresNoOverlay: true,
      combos: [{ alt: true, key: 't' }],
      label: L('Irrigation / traite / santé', 'Log irrigation / milking', 'تسجيل الري أو الحلب'),
      description: L(
        'Consigne un arrosage parcelle, une traite ou un soin vétérinaire.',
        'Logs parcel irrigation, milking session, or herd health event.',
        'يسجل جلسة ري أو حلب أو رعاية بيطرية.'
      ),
      keywords: ['irrigation', 'milking', 'farm', 'arrosage', 'traite', 'ري', 'حلب'],
    },
  ],
};

/** Shared module shortcuts (only evaluated when that exact module screen is mounted and permitted). */
export const SHARED_MODULE_SHORTCUTS: ShortcutDef[] = [
  {
    id: 'mod.tasks.routines',
    scope: 'shared_module',
    category: 'global',
    sharedModule: 'tasks',
    allowedScreens: ['tasks'],
    targetSelector: 'button[data-action="configure-routines"]',
    dataActions: ['configure-routines'],
    actionKind: 'mutate',
    requiredAccess: 'full',
    requiresNoInput: true,
    requiresNoOverlay: true,
    combos: [{ alt: true, key: 't' }],
    label: L('Configurer les routines', 'Configure routines', 'إعداد الروتينات'),
    description: L(
      'Ouvre la configuration des tâches récurrentes.',
      'Opens recurring routine configuration inside Tasks.',
      'يفتح إعدادات المهام المتكررة في شاشة المهام.'
    ),
    keywords: ['routine', 'recurring', 'tasks', 'tâches', 'روتين', 'مهام'],
  },
  {
    id: 'mod.website.publish',
    scope: 'shared_module',
    category: 'global',
    sharedModule: 'website',
    allowedScreens: ['website'],
    targetSelector: 'button[data-action="publish-site"]',
    dataActions: ['publish-site'],
    actionKind: 'mutate',
    requiredAccess: 'full',
    requiresNoInput: true,
    requiresNoOverlay: true,
    combos: [{ alt: true, key: 't' }],
    label: L('Publier la vitrine', 'Publish website', 'نشر الموقع الإلكتروني'),
    description: L(
      'Publie les modifications de votre site public (rôle éditeur autorisé).',
      'Publishes changes to your public site (blocked for inbox-only or read-only roles).',
      'ينشر التعديلات على الموقع العام (محظور للأدوار للقراءة فقط).'
    ),
    keywords: ['publish', 'website', 'site', 'publier', 'نشر', 'موقع'],
  },
];

/** Returns all definitions scoped exclusively to one active category (never includes other categories). */
export function getRegistryForCategory(category: BusinessCategory): ShortcutDef[] {
  return [
    ...GLOBAL_SHORTCUTS,
    ...NAVIGATION_SHORTCUTS,
    ...TOOLBAR_SHORTCUTS,
    ...(CATEGORY_SHORTCUTS[category] || []),
    ...SHARED_MODULE_SHORTCUTS,
  ];
}

/** Validates zero duplicate key-combo collisions within every (category, scope) namespace. */
export function findShortcutCollisions(): ShortcutCollision[] {
  const collisions: ShortcutCollision[] = [];
  const categories = Object.keys(CATEGORY_SHORTCUTS) as BusinessCategory[];

  for (const cat of categories) {
    const seen = new Map<string, string>();
    const activeDefs = getRegistryForCategory(cat).filter((d) => !d.hintOnly);

    for (const def of activeDefs) {
      // Shared module bindings only fire on their specific screen so scope them separately.
      const ns = def.sharedModule ? `${cat}:${def.sharedModule}` : cat;
      for (const combo of def.combos) {
        const sig = getComboSignature(combo);
        const key = `${ns}::${sig}`;
        const existing = seen.get(key);
        if (existing) {
          collisions.push({
            namespace: ns,
            signature: sig,
            firstId: existing,
            secondId: def.id,
          });
        } else {
          seen.set(key, def.id);
        }
      }
    }
  }

  return collisions;
}
