import type { SupportedLanguage } from '../../types/index';
import type { GuideTourStepDef } from '../guideTypes';

export const SHARED_TOUR_STEPS: GuideTourStepDef[] = [
  {
    id: 'welcome',
    emblemKey: 'welcome',
    targetSelector: null,
    side: null,
    label: {
      fr: 'Étape 1 / 33',
      en: 'Step 1 / 33',
      ar: 'الخطوة 1 / 33',
    },
    title: {
      fr: 'Bienvenue chez Atrium',
      en: 'Welcome to Atrium',
      ar: 'مرحباً بكم في أتريوم',
    },
    body: {
      fr: 'Prenez quelques minutes pour parcourir vos vrais outils : navigation, barres d’outils, site web, rapports et réglages métier. Vous pouvez passer ou relancer cette visite à tout moment.',
      en: 'Take a few minutes to walk through your real tools: navigation, screen toolbars, Website Studio, reports, and business settings. You can skip or replay this tour anytime.',
      ar: 'خذوا بضع دقائق للتعرف على أدواتكم الحقيقية: التنقل، أشرطة الأدوات، الموقع الإلكتروني، التقارير وإعدادات النشاط. يمكنكم تخطي الجولة أو إعادتها في أي وقت.',
    },
    cta: {
      fr: 'Commencer',
      en: 'Start',
      ar: 'ابدأ',
    },
  },
  {
    id: 'menu',
    emblemKey: 'menu',
    targetSelector: '[data-guide-target="sidebar-rail"]',
    side: 'r',
    label: {
      fr: 'Étape 2 / 33',
      en: 'Step 2 / 33',
      ar: 'الخطوة 2 / 33',
    },
    title: {
      fr: 'Tout votre espace vit ici',
      en: 'Every workspace module lives here',
      ar: 'كل أقسام نشاطكم هنا',
    },
    body: {
      fr: 'Chaque écran de votre activité s’ouvre depuis ce menu latéral. Les points orange signalent les modules où une première mission vous attend.',
      en: 'Each screen of your activity opens from this side rail. Orange dots mark the modules where a quick first mission awaits.',
      ar: 'تفتح كل شاشة من شاشات نشاطكم عبر هذه القائمة الجانبية. النقاط البرتقالية تحدد الأقسام التي تنتظركم فيها مهمة أولى.',
    },
    cta: {
      fr: 'Suivant',
      en: 'Next',
      ar: 'التالي',
    },
  },
  {
    id: 'sidebar_pin',
    emblemKey: 'sidebar_pin',
    targetSelector: '[data-guide-target="sidebar-pin-toggle"]',
    fallbackSelector: '[data-guide-target="sidebar-rail"]',
    side: 'r',
    label: {
      fr: 'Étape 3 / 33',
      en: 'Step 3 / 33',
      ar: 'الخطوة 3 / 33',
    },
    title: {
      fr: 'Épinglez ou repliez la barre',
      en: 'Pin or collapse the sidebar',
      ar: 'تثبيت أو طي القائمة الجانبية',
    },
    body: {
      fr: 'Sur ordinateur, passez le curseur sur le rail pour l’ouvrir au survol, ou cliquez ce bouton rond pour garder le menu fixé ouvert ou compact.',
      en: 'Hover the rail for quick peek access, or click this round edge handle anytime to pin the sidebar open or fold it back into icons.',
      ar: 'مرروا المؤشر لفتح القائمة مؤقتاً، أو اضغطوا على هذا الزر الدائري لتثبيت الشريط مفتوحاً أو طيه ليبقى مدمجاً.',
    },
    cta: {
      fr: 'Suivant',
      en: 'Next',
      ar: 'التالي',
    },
  },
  {
    id: 'switcher',
    emblemKey: 'switcher',
    targetSelector: '[data-guide-target="sidebar-switcher"]',
    fallbackSelector: '[data-guide-target="sidebar-rail"]',
    side: 'r',
    label: {
      fr: 'Étape 4 / 33',
      en: 'Step 4 / 33',
      ar: 'الخطوة 4 / 33',
    },
    title: {
      fr: 'Changez de site facilement',
      en: 'Switch business or branch quickly',
      ar: 'بدلوا المنشأة والفرع بسهولة',
    },
    body: {
      fr: 'Passez d’une entreprise ou d’une succursale à une autre en un geste. Chaque contexte garde ses propres données et ses réglages.',
      en: 'Move between businesses or branches from this footer switcher. Each workspace keeps its own data, stock, and team setup.',
      ar: 'انتقلوا بين منشآتكم أو فروعكم بنقرة واحدة من هذا الزر. كل مساحة تحتفظ ببياناتها وفريقها وإعداداتها الخاصة.',
    },
    cta: {
      fr: 'Suivant',
      en: 'Next',
      ar: 'التالي',
    },
  },
  {
    id: 'search',
    emblemKey: 'search',
    targetSelector: '[data-guide-target="topbar-search"]',
    fallbackSelector: '[data-guide-target="topbar-root"]',
    side: 'b',
    label: {
      fr: 'Étape 5 / 33',
      en: 'Step 5 / 33',
      ar: 'الخطوة 5 / 33',
    },
    title: {
      fr: 'Cherchez sans changer d’écran',
      en: 'Find any record instantly',
      ar: 'ابحثوا عن أي سجل فوراً',
    },
    body: {
      fr: 'Tapez un nom, un code ou une facture pour ouvrir la fiche voulue. La palette de commandes reste accessible à tout moment via Ctrl+K ou ⌘K.',
      en: 'Type any name, reference, or screen to jump straight to it. Quick commands and shortcuts remain available via Ctrl+K or ⌘K.',
      ar: 'اكتبوا أي اسم أو مرجع أو شاشة للوصول المباشر. تبقى الأوامر السريعة متاحة دائماً عبر Ctrl+K أو ⌘K.',
    },
    cta: {
      fr: 'Suivant',
      en: 'Next',
      ar: 'التالي',
    },
  },
  {
    id: 'tools',
    emblemKey: 'tools',
    targetSelector: '[data-guide-target="topbar-tools"]',
    fallbackSelector: '[data-guide-target="topbar-root"]',
    side: 'bl',
    label: {
      fr: 'Étape 6 / 33',
      en: 'Step 6 / 33',
      ar: 'الخطوة 6 / 33',
    },
    title: {
      fr: 'Scannez, planifiez, restez alerté',
      en: 'Scan, track tasks, stay notified',
      ar: 'امسحوا وتابعوا المهام والتنبيهات',
    },
    body: {
      fr: 'Le scanner universel, vos tâches rapides, les alertes et le menu opérateur restent groupés en haut à droite sur chaque page.',
      en: 'The universal scanner, quick tasks, notifications, and operator menu stay grouped here across every screen in the workspace.',
      ar: 'يبقى الماسح الشامل والمهام السريعة والتنبيهات وقائمة المستخدم متاحة في هذا الشريط عبر كل الصفحات.',
    },
    cta: {
      fr: 'Suivant',
      en: 'Next',
      ar: 'التالي',
    },
  },
  {
    id: 'home_actions',
    emblemKey: 'home_actions',
    targetSelector: '[data-guide-target="home-setup-pod"], [data-guide-target="home-actions"]',
    fallbackSelector: '[data-guide-target="topbar-root"]',
    side: 'auto',
    ensureScreen: 'home',
    label: {
      fr: 'Étape 7 / 33',
      en: 'Step 7 / 33',
      ar: 'الخطوة 7 / 33',
    },
    title: {
      fr: 'Agissez dès l’accueil',
      en: 'Act directly from Home',
      ar: 'باشروا العمل من الرئيسية',
    },
    body: {
      fr: 'Votre accueil regroupe les actions rapides et la progression de configuration. Suivez les étapes clés pour préparer votre espace.',
      en: 'Your home hall gathers quick actions and setup progress. Follow the checklist steps to configure your workspace cleanly.',
      ar: 'تجمع الرئيسية الإجراءات السريعة وقائمة التهيئة الأساسية. اتبعوا الخطوات لإعداد مساحة عملكم بوضوح.',
    },
    cta: {
      fr: 'Suivant',
      en: 'Next',
      ar: 'التالي',
    },
  },
  {
    id: 'toolbar_search_status',
    emblemKey: 'search',
    targetSelector: '[data-guide-target="toolbar-search"], [data-guide-target="toolbar-status"]',
    fallbackSelector: '[data-guide-target="toolbar-root"]',
    side: 'b',
    ensureToolbarScreen: true,
    label: {
      fr: 'Étape 8 / 33',
      en: 'Step 8 / 33',
      ar: 'الخطوة 8 / 33',
    },
    title: {
      fr: 'Recherche locale & filtres rapides',
      en: 'In-list search & quick status filters',
      ar: 'البحث المحلي والفلاتر السريعة',
    },
    body: {
      fr: 'Chaque écran de liste propose une loupe dépliable pour filtrer en direct par nom, numéro ou téléphone, juste à côté des onglets de statut rapides.',
      en: 'Every list screen includes an expanding search bar for instant filtering by name, code, or phone, paired with one-click status tabs.',
      ar: 'تتضمن كل شاشة قائمة أداة بحث قابلة للتوسيع للتصفية الفورية حسب الاسم أو الرمز أو الهاتف، إلى جانب أزرار الحالة السريعة.',
    },
    cta: {
      fr: 'Suivant',
      en: 'Next',
      ar: 'التالي',
    },
  },
  {
    id: 'toolbar_filters',
    emblemKey: 'tools',
    targetSelector: '[data-guide-target="toolbar-filters"]',
    fallbackSelector: '[data-guide-target="toolbar-root"]',
    side: 'b',
    ensureToolbarScreen: true,
    label: {
      fr: 'Étape 9 / 33',
      en: 'Step 9 / 33',
      ar: 'الخطوة 9 / 33',
    },
    title: {
      fr: 'Filtres avancés multi-critères',
      en: 'Advanced multi-criteria filters',
      ar: 'مرشحات متقدمة متعددة المعايير',
    },
    body: {
      fr: 'Ce bouton ouvre les critères combinés (dates, statuts, catégories, soldes). Chaque filtre actif s’affiche en pastille retirable sous la barre.',
      en: 'This icon opens combined filters (dates, statuses, categories, balances). Active filters appear as removable chips right below the toolbar.',
      ar: 'يفتح هذا الزر مرشحات متقدمة مجمعة (التواريخ، الحالات، الفئات، الأرصدة). تظهر المرشحات النشطة كوسوم قابلة للإزالة أسفل الشريط.',
    },
    cta: {
      fr: 'Suivant',
      en: 'Next',
      ar: 'التالي',
    },
  },
  {
    id: 'toolbar_views_export',
    emblemKey: 'home_actions',
    targetSelector: '[data-guide-target="toolbar-export"], [data-guide-target="toolbar-views"]',
    fallbackSelector: '[data-guide-target="toolbar-root"]',
    side: 'bl',
    ensureToolbarScreen: true,
    label: {
      fr: 'Étape 10 / 33',
      en: 'Step 10 / 33',
      ar: 'الخطوة 10 / 33',
    },
    title: {
      fr: 'Vues Liste/Grille & Export CSV',
      en: 'List/Grid views & CSV export',
      ar: 'عرض القائمة/الشبكة وتصدير CSV',
    },
    body: {
      fr: 'Basculez entre vue liste, grille ou calendrier selon votre besoin, et exportez la sélection filtrée en CSV propre via le bouton d’export.',
      en: 'Switch between list, grid, or calendar views anytime, and download your currently filtered rows as a clean CSV using the export button.',
      ar: 'بدلوا بين عرض القائمة والشبكة والتقويم حسب الحاجة، وصدّروا النتائج المصفاة بصيغة CSV عبر زر التصدير.',
    },
    cta: {
      fr: 'Suivant',
      en: 'Next',
      ar: 'التالي',
    },
  },
  {
    id: 'toolbar_menu',
    emblemKey: 'settings_focus_mode',
    targetSelector: '[data-guide-target="toolbar-menu"]',
    fallbackSelector: '[data-guide-target="toolbar-root"]',
    side: 'bl',
    ensureToolbarScreen: true,
    label: {
      fr: 'Étape 11 / 33',
      en: 'Step 11 / 33',
      ar: 'الخطوة 11 / 33',
    },
    title: {
      fr: 'Vue compacte, agrandir & imprimer',
      en: 'Compact view, expand & print menu',
      ar: 'العرض المكثف والتوسيع والطباعة',
    },
    body: {
      fr: 'Ce menu regroupe l’agrandissement de la liste, l’impression, la densité des lignes (compacte, standard ou confortable) et la réinitialisation des filtres.',
      en: 'This menu groups Expand List, Print List, row density (Compact, Default, or Comfortable), and one-click Reset Filters.',
      ar: 'يجمع هذا الزر توسيع القائمة والطباعة وكثافة الصفوف (مكثفة، قياسية، مريحة) وإعادة تعيين كافة الفلاتر.',
    },
    cta: {
      fr: 'Suivant',
      en: 'Next',
      ar: 'التالي',
    },
  },
  {
    id: 'website_overview',
    emblemKey: 'website',
    targetSelector: '[data-guide-target="website-overview"], [data-guide-target="website-tabs"]',
    fallbackSelector: '[data-guide-nav="website"]',
    side: 'auto',
    ensureScreen: 'website',
    ensureWebsiteTab: 'overview',
    label: {
      fr: 'Étape 12 / 33',
      en: 'Step 12 / 33',
      ar: 'الخطوة 12 / 33',
    },
    title: {
      fr: 'Site web : aperçu & lien public',
      en: 'Website Studio: preview & public link',
      ar: 'الموقع الإلكتروني: المعاينة والرابط',
    },
    body: {
      fr: 'Prévisualisez votre vitrine en direct, partagez votre lien public ou votre QR code, et publiez vos modifications depuis cet écran.',
      en: 'Preview your live storefront, copy your public link or QR code, and publish draft updates straight from this overview.',
      ar: 'عاينوا موقعكم مباشرة وشاركوا الرابط العام أو رمز QR وانشروا التعديلات من هذه الواجهة.',
    },
    cta: {
      fr: 'Suivant',
      en: 'Next',
      ar: 'التالي',
    },
  },
  {
    id: 'website_design',
    emblemKey: 'settings_language_theme',
    targetSelector: '[data-guide-target="website-design"], [data-guide-target="website-tabs"]',
    fallbackSelector: '[data-guide-nav="website"]',
    side: 'auto',
    ensureScreen: 'website',
    ensureWebsiteTab: 'design',
    label: {
      fr: 'Étape 13 / 33',
      en: 'Step 13 / 33',
      ar: 'الخطوة 13 / 33',
    },
    title: {
      fr: 'Site web : design & contenu FR/AR',
      en: 'Website Studio: design & FR/AR copy',
      ar: 'الموقع الإلكتروني: التصميم والمحتوى',
    },
    body: {
      fr: 'Personnalisez les couleurs, la bannière, les textes en français et arabe RTL, ainsi que l’aperçu côte à côte avant publication.',
      en: 'Customize colors, hero media, bilingual French and RTL Arabic text, and verify live side-by-side rendering before publishing.',
      ar: 'خصصوا الألوان والصورة الرئيسية والنصوص بالفرنسية والعربية مع المعاينة المباشرة قبل النشر.',
    },
    cta: {
      fr: 'Suivant',
      en: 'Next',
      ar: 'التالي',
    },
  },
  {
    id: 'website_catalog',
    emblemKey: 'menu',
    targetSelector: '[data-guide-target="website-catalog"], [data-guide-target="website-tabs"]',
    fallbackSelector: '[data-guide-nav="website"]',
    side: 'auto',
    ensureScreen: 'website',
    ensureWebsiteTab: 'catalog',
    label: {
      fr: 'Étape 14 / 33',
      en: 'Step 14 / 33',
      ar: 'الخطوة 14 / 33',
    },
    title: {
      fr: 'Site web : catalogue synchronisé',
      en: 'Website Studio: synced catalog',
      ar: 'الموقع الإلكتروني: الكتالوج المتزامن',
    },
    body: {
      fr: 'Choisissez quels produits, formules, services ou cours s’affichent en ligne et gérez leur visibilité et leurs photos.',
      en: 'Choose which products, plans, services, or courses appear online and manage visibility and showcase photography.',
      ar: 'حددوا المنتجات أو الباقات أو الخدمات أو الدورات الظاهرة على الإنترنت وتحكموا في صورها وظهورها.',
    },
    cta: {
      fr: 'Suivant',
      en: 'Next',
      ar: 'التالي',
    },
  },
  {
    id: 'website_inbox',
    emblemKey: 'settings_notifications',
    targetSelector: '[data-guide-target="website-inbox"], [data-guide-target="website-tabs"]',
    fallbackSelector: '[data-guide-nav="website"]',
    side: 'auto',
    ensureScreen: 'website',
    ensureWebsiteTab: 'inbox',
    label: {
      fr: 'Étape 15 / 33',
      en: 'Step 15 / 33',
      ar: 'الخطوة 15 / 33',
    },
    title: {
      fr: 'Site web : boîte demandes & commandes',
      en: 'Website Studio: requests & orders inbox',
      ar: 'الموقع الإلكتروني: صندوق الطلبات',
    },
    body: {
      fr: 'Traitez ici chaque commande, inscription ou prise de contact arrivée depuis votre site, avec les mêmes outils de recherche, filtre et export.',
      en: 'Process every order, signup, or inquiry submitted from your public site using the same search, filter, and export toolbar.',
      ar: 'عالجوا كل طلب أو تسجيل أو استفسار يصل من موقعكم باستخدام نفس أدوات البحث والفلترة والتصدير.',
    },
    cta: {
      fr: 'Suivant',
      en: 'Next',
      ar: 'التالي',
    },
  },
  {
    id: 'website_analytics',
    emblemKey: 'done',
    targetSelector: '[data-guide-target="website-analytics"], [data-guide-target="website-tabs"]',
    fallbackSelector: '[data-guide-nav="website"]',
    side: 'auto',
    ensureScreen: 'website',
    ensureWebsiteTab: 'analytics',
    label: {
      fr: 'Étape 16 / 33',
      en: 'Step 16 / 33',
      ar: 'الخطوة 16 / 33',
    },
    title: {
      fr: 'Site web : statistiques de visite',
      en: 'Website Studio: visit analytics',
      ar: 'الموقع الإلكتروني: إحصائيات الزيارات',
    },
    body: {
      fr: 'Suivez les visites, les clics et la conversion de votre vitrine afin d’ajuster vos offres les plus demandées.',
      en: 'Track visits, engagement, and conversion trends to focus on the offerings your visitors request most.',
      ar: 'تابعوا الزيارات والتفاعل ومعدلات التحويل لتحسين العروض الأكثر طلباً.',
    },
    cta: {
      fr: 'Suivant',
      en: 'Next',
      ar: 'التالي',
    },
  },
  {
    id: 'workspace_overview',
    emblemKey: 'switcher',
    targetSelector: '[data-guide-target="workspace-tabs"]',
    fallbackSelector: '[data-guide-nav="bi_reports"]',
    side: 'b',
    ensureScreen: 'bi_reports',
    ensureWorkspaceTab: 'overview',
    label: {
      fr: 'Étape 17 / 33',
      en: 'Step 17 / 33',
      ar: 'الخطوة 17 / 33',
    },
    title: {
      fr: 'Espace Rapports & Pilotage',
      en: 'Workspace Reports & Analytics',
      ar: 'مساحة التقارير والقيادة',
    },
    body: {
      fr: 'Naviguez entre la vue globale, les succursales, les ventes, la finance, le stock et l’équipe pour suivre tout votre portefeuille en un seul endroit.',
      en: 'Switch across overview, branches, sales, finance, stock, and team tabs to monitor your full operation from one reporting hub.',
      ar: 'تنقلوا بين النظرة الشاملة والفروع والمبيعات والمالية والمخزون والفريق لمتابعة كامل النشاط من مكان واحد.',
    },
    cta: {
      fr: 'Suivant',
      en: 'Next',
      ar: 'التالي',
    },
  },
  {
    id: 'workspace_filters_export',
    emblemKey: 'tools',
    targetSelector: '[data-guide-target="workspace-filters"], [data-guide-target="workspace-export"]',
    fallbackSelector: '[data-guide-target="workspace-tabs"]',
    side: 'b',
    ensureScreen: 'bi_reports',
    ensureWorkspaceTab: 'overview',
    label: {
      fr: 'Étape 18 / 33',
      en: 'Step 18 / 33',
      ar: 'الخطوة 18 / 33',
    },
    title: {
      fr: 'Période, portée & export A4 / CSV',
      en: 'Period scope & A4 / CSV export',
      ar: 'الفترة الزمنية والتصدير A4 و CSV',
    },
    body: {
      fr: 'Affinez la période et la succursale analysée avec ces filtres, puis exportez les données en CSV ou générez un rapport imprimable A4 en haut à droite.',
      en: 'Narrow the reporting period and branch scope with these controls, then export CSV data or generate a printable A4 snapshot from the top bar.',
      ar: 'اضبطوا الفترة الزمنية ونطاق الفرع من هنا، ثم صدّروا البيانات بصيغة CSV أو أنشئوا تقريراً جاهزاً للطباعة A4.',
    },
    cta: {
      fr: 'Suivant',
      en: 'Next',
      ar: 'التالي',
    },
  },
  {
    id: 'settings_language_theme',
    emblemKey: 'settings_language_theme',
    targetSelector: '[data-guide-target="settings-lang-theme"]',
    fallbackSelector: '[data-guide-target="settings-tabs"]',
    side: 'auto',
    ensureScreen: 'settings',
    ensureSettingsTab: 'preferences',
    label: {
      fr: 'Étape 19 / 33',
      en: 'Step 19 / 33',
      ar: 'الخطوة 19 / 33',
    },
    title: {
      fr: 'Langue, RTL et thème visuel',
      en: 'Language, RTL & display theme',
      ar: 'اللغة والاتجاه والمظهر البصري',
    },
    body: {
      fr: 'Choisissez le français, l’anglais ou l’arabe avec bascule RTL native, et passez entre mode clair et mode sombre pour votre confort.',
      en: 'Switch between English, French, and native right-to-left Arabic, and toggle crisp Light or Dark surfaces right from your personal preferences.',
      ar: 'اختاروا الفرنسية أو الإنجليزية أو العربية بدعم أصيل من اليمين إلى اليسار، وبدلوا بين المظهر النهاري والداكن بضغطة واحدة.',
    },
    cta: {
      fr: 'Suivant',
      en: 'Next',
      ar: 'التالي',
    },
  },
  {
    id: 'settings_focus_mode',
    emblemKey: 'settings_focus_mode',
    targetSelector: '[data-guide-target="settings-focus-layout"]',
    fallbackSelector: '[data-guide-target="settings-tabs"]',
    side: 'auto',
    ensureScreen: 'settings',
    ensureSettingsTab: 'preferences',
    label: {
      fr: 'Étape 20 / 33',
      en: 'Step 20 / 33',
      ar: 'الخطوة 20 / 33',
    },
    title: {
      fr: 'Mode Focus & densité des écrans',
      en: 'Focus mode & screen density',
      ar: 'وضع التركيز وكثافة العرض',
    },
    body: {
      fr: 'Activez le Mode Focus ou le masquage de barre pour libérer tout l’écran sur vos listes, et ajustez la densité Compact, Standard ou Confortable.',
      en: 'Turn on Focus Mode to hide chrome for distraction-free lists, and choose Compact, Standard, or Comfortable row density to fit your monitor.',
      ar: 'فعّلوا وضع التركيز لإخفاء الأشرطة وتوسيع مساحة العمل، واضبطوا كثافة الجداول بين المكثف والقياسي والمريح.',
    },
    cta: {
      fr: 'Suivant',
      en: 'Next',
      ar: 'التالي',
    },
  },
  {
    id: 'settings_motion_sound',
    emblemKey: 'settings_motion',
    targetSelector: '[data-guide-target="settings-motion-sound"], [data-testid="settings-motion-card"]',
    fallbackSelector: '[data-guide-target="settings-tabs"]',
    side: 'auto',
    ensureScreen: 'settings',
    ensureSettingsTab: 'preferences',
    label: {
      fr: 'Étape 21 / 33',
      en: 'Step 21 / 33',
      ar: 'الخطوة 21 / 33',
    },
    title: {
      fr: 'Animations réduites & retours sonores',
      en: 'Reduced motion & audio feedback',
      ar: 'تقليل الحركة والأصوات التفاعلية',
    },
    body: {
      fr: 'Choisissez entre mouvement complet, léger ou instantané, coupez le son ou ajustez le volume. Vos préférences personnelles s’appliquent sans relancer.',
      en: 'Pick Full, Lite, or Instant animations, mute cues, or tune volume sliders here. Personal comfort applies immediately without reloading.',
      ar: 'اختروا بين الحركة الكاملة أو الخفيفة أو الفورية، وتحكموا في كتم الصوت ومستواه. تُطبق تفضيلاتكم فوراً دون إعادة تحميل.',
    },
    cta: {
      fr: 'Suivant',
      en: 'Next',
      ar: 'التالي',
    },
  },
  {
    id: 'settings_notifications',
    emblemKey: 'settings_notifications',
    targetSelector: '[data-guide-target="settings-reminders"]',
    fallbackSelector: '[data-guide-target="settings-tabs"]',
    side: 'auto',
    ensureScreen: 'settings',
    ensureSettingsTab: 'reminders',
    label: {
      fr: 'Étape 22 / 33',
      en: 'Step 22 / 33',
      ar: 'الخطوة 22 / 33',
    },
    title: {
      fr: 'Rappels automatiques & alertes',
      en: 'Automated reminders & alerts',
      ar: 'التذكيرات التلقائية والتنبيهات',
    },
    body: {
      fr: 'Configurez vos heures calmes, vos règles de relance par catégorie et le journal des envois WhatsApp ou e-mail dans cet onglet Rappels.',
      en: 'Configure quiet hours, category-specific follow-up rules, and delivery logs for WhatsApp or email directly inside this Reminders tab.',
      ar: 'اضبطوا ساعات الهدوء وقواعد التذكير الخاصة بنشاطكم وسجل الإرسال عبر واتساب أو البريد من هذا التبويب.',
    },
    cta: {
      fr: 'Suivant',
      en: 'Next',
      ar: 'التالي',
    },
  },
  {
    id: 'settings_business_fiscal',
    emblemKey: 'settings',
    targetSelector: '[data-guide-target="settings-business-subtabs"], [data-guide-target="settings-business-fiscal"]',
    fallbackSelector: '[data-guide-target="settings-tabs"]',
    side: 'b',
    ensureScreen: 'settings',
    ensureSettingsTab: 'business_fiscal',
    ensureBusinessSubTab: 'profile_ids',
    label: {
      fr: 'Étape 23 / 33',
      en: 'Step 23 / 33',
      ar: 'الخطوة 23 / 33',
    },
    title: {
      fr: 'Mon entreprise & fiscalité',
      en: 'Organization profile & fiscal setup',
      ar: 'ملف المنشأة والإعداد الضريبي',
    },
    body: {
      fr: 'Renseignez RC, NIF, logo et devise, verrouillez vos exercices comptables, et personnalisez la numérotation, les modèles d’impression et les pièces jointes.',
      en: 'Set legal IDs, logo, currency, fiscal closure locks, document numbering, print templates, and attachments across these six sub-tabs.',
      ar: 'أدخلوا السجل التجاري والرقم الجبائي والشعار والعملة واضبطوا السنة المالية والترقيم ونماذج الطباعة والمرفقات.',
    },
    cta: {
      fr: 'Suivant',
      en: 'Next',
      ar: 'التالي',
    },
  },
  {
    id: 'settings_category_rules',
    emblemKey: 'settings',
    targetSelector: '[data-guide-target="settings-category-rules"]',
    fallbackSelector: '[data-guide-target="settings-business-subtabs"]',
    side: 'auto',
    ensureScreen: 'settings',
    ensureSettingsTab: 'business_fiscal',
    ensureBusinessSubTab: 'category_rules',
    label: {
      fr: 'Étape 24 / 33',
      en: 'Step 24 / 33',
      ar: 'الخطوة 24 / 33',
    },
    title: {
      fr: 'Paramètres métier de votre secteur',
      en: 'Sector operational parameters',
      ar: 'قواعد ومعايير نشاطكم',
    },
    body: {
      fr: 'Cet onglet adapte Atrium à votre catégorie : seuils d’alerte, délais, unités de référence et catalogues métier utilisés par tous vos formulaires.',
      en: 'This section adapts Atrium to your exact business category: alert thresholds, lead times, reference units, and lookup catalogs used across forms.',
      ar: 'يُكيّف هذا القسم أتريوم مع نشاطكم: عتبات التنبيه، الآجال، الوحدات المرجعية والقوائم المستخدمة في نماذجكم.',
    },
    cta: {
      fr: 'Suivant',
      en: 'Next',
      ar: 'التالي',
    },
  },
  {
    id: 'settings_formules',
    emblemKey: 'settings',
    targetSelector: '[data-guide-target="settings-formules"]',
    fallbackSelector: '[data-guide-target="settings-tabs"]',
    side: 'auto',
    ensureScreen: 'settings',
    ensureSettingsTab: 'formules',
    label: {
      fr: 'Étape 25 / 33',
      en: 'Step 25 / 33',
      ar: 'الخطوة 25 / 33',
    },
    title: {
      fr: 'Formules, tarifs & fidélité',
      en: 'Formules, pricing & loyalty',
      ar: 'الصيغ والباقات والولاء',
    },
    body: {
      fr: 'Créez et mettez à jour vos formules, abonnements ou grilles tarifaires, et pilotez vos récompenses de fidélité selon votre catégorie.',
      en: 'Create and adjust your commercial plans, packages, or rate cards, and manage loyalty rewards when available for your sector.',
      ar: 'أنشئوا وعدّلوا الصيغ والباقات والتسعيرات الخاصة بكم، وأديروا برنامج الولاء والمكافآت المتاح لنشاطكم.',
    },
    cta: {
      fr: 'Suivant',
      en: 'Next',
      ar: 'التالي',
    },
  },
  {
    id: 'settings_brevo',
    emblemKey: 'settings_notifications',
    targetSelector: '[data-guide-target="settings-brevo"]',
    fallbackSelector: '[data-guide-target="settings-tabs"]',
    side: 'auto',
    ensureScreen: 'settings',
    ensureSettingsTab: 'integrations',
    label: {
      fr: 'Étape 26 / 33',
      en: 'Step 26 / 33',
      ar: 'الخطوة 26 / 33',
    },
    title: {
      fr: 'Intégration e-mail Brevo',
      en: 'Brevo email integration',
      ar: 'ربط البريد عبر Brevo',
    },
    body: {
      fr: 'Réservé au propriétaire : connectez votre clé Brevo, vérifiez l’expéditeur et envoyez un test pour activer vos factures et rappels par e-mail.',
      en: 'Owner-only: connect your Brevo sender account, verify sender status, and run a test send to power email invoices and reminders.',
      ar: 'خاص بالمالك: اربطوا حساب Brevo وتحققوا من المرسل وأجروا اختبار إرسال لتفعيل الفواتير والتذكيرات عبر البريد.',
    },
    cta: {
      fr: 'Suivant',
      en: 'Next',
      ar: 'التالي',
    },
  },
  {
    id: 'settings_modules',
    emblemKey: 'menu',
    targetSelector: '[data-guide-target="settings-modules"]',
    fallbackSelector: '[data-guide-target="settings-tabs"]',
    side: 'auto',
    ensureScreen: 'settings',
    ensureSettingsTab: 'modules',
    label: {
      fr: 'Étape 27 / 33',
      en: 'Step 27 / 33',
      ar: 'الخطوة 27 / 33',
    },
    title: {
      fr: 'Modules & packs de votre activité',
      en: 'Modules & sector packs',
      ar: 'الوحدات وحزم النشاط',
    },
    body: {
      fr: 'Visualisez les écrans, périphériques et options propres à votre secteur et ajustez ce qui reste affiché dans votre espace.',
      en: 'Review the screens, peripherals, and options tailored to your sector and manage which modules stay active in your workspace.',
      ar: 'اطلعوا على الشاشات والملحقات والخيارات المخصصة لقطاعكم وأديروا الوحدات المفعلة في مساحتكم.',
    },
    cta: {
      fr: 'Suivant',
      en: 'Next',
      ar: 'التالي',
    },
  },
  {
    id: 'settings_roles_access',
    emblemKey: 'switcher',
    targetSelector: '[data-guide-target="settings-roles-access"]',
    fallbackSelector: '[data-guide-target="settings-tabs"]',
    side: 'auto',
    ensureScreen: 'settings',
    ensureSettingsTab: 'roles_access',
    label: {
      fr: 'Étape 28 / 33',
      en: 'Step 28 / 33',
      ar: 'الخطوة 28 / 33',
    },
    title: {
      fr: 'Rôles & accès par écran',
      en: 'Roles & screen access control',
      ar: 'الأدوار وصلاحيات الشاشات',
    },
    body: {
      fr: 'Définissez précisément qui peut voir, modifier ou administrer chaque écran afin de sécuriser vos opérations d’équipe.',
      en: 'Control precisely which roles can view, edit, or manage each screen to keep daily team operations clean and secure.',
      ar: 'حددوا بدقة صلاحية كل دور في العرض أو التعديل أو الإدارة لكل شاشة لضمان عمل آمن ومنظم.',
    },
    cta: {
      fr: 'Suivant',
      en: 'Next',
      ar: 'التالي',
    },
  },
  {
    id: 'settings_messaging',
    emblemKey: 'settings_notifications',
    targetSelector: '[data-guide-target="settings-messaging"]',
    fallbackSelector: '[data-guide-target="settings-tabs"]',
    side: 'auto',
    ensureScreen: 'settings',
    ensureSettingsTab: 'messaging',
    label: {
      fr: 'Étape 29 / 33',
      en: 'Step 29 / 33',
      ar: 'الخطوة 29 / 33',
    },
    title: {
      fr: 'Messagerie & modèles WhatsApp',
      en: 'WhatsApp messaging & templates',
      ar: 'المراسلة وقوالب واتساب',
    },
    body: {
      fr: 'Préparez vos messages types (confirmation, relance, livraison) pour contacter vos clients en un clic depuis les fiches.',
      en: 'Maintain reusable templates for confirmations, follow-ups, and notices so teams reach clients in one click from any record.',
      ar: 'أعدوا قوالب رسائل جاهزة للتأكيد والتذكير والإشعارات للتواصل مع عملائكم بنقرة واحدة.',
    },
    cta: {
      fr: 'Suivant',
      en: 'Next',
      ar: 'التالي',
    },
  },
  {
    id: 'settings_branches_devices',
    emblemKey: 'sidebar_pin',
    targetSelector: '[data-guide-target="settings-branches-devices"]',
    fallbackSelector: '[data-guide-target="settings-tabs"]',
    side: 'auto',
    ensureScreen: 'settings',
    ensureSettingsTab: 'branches_devices',
    label: {
      fr: 'Étape 30 / 33',
      en: 'Step 30 / 33',
      ar: 'الخطوة 30 / 33',
    },
    title: {
      fr: 'Sites, terminaux & périphériques',
      en: 'Branches, terminals & hardware',
      ar: 'الفروع والأجهزة والملحقات',
    },
    body: {
      fr: 'Ajoutez vos succursales, enregistrez vos postes autorisés et vérifiez vos lecteurs codes-barres ou imprimantes thermiques.',
      en: 'Add branches, manage authorized workstations, and verify barcode scanners or receipt printers from one place.',
      ar: 'أضيفوا فروعكم وأديروا الأجهزة المصرح بها وتحققوا من قارئ الباركود وطابعات الإيصالات من مكان واحد.',
    },
    cta: {
      fr: 'Suivant',
      en: 'Next',
      ar: 'التالي',
    },
  },
  {
    id: 'settings_cloud_backup',
    emblemKey: 'settings',
    targetSelector: '[data-guide-target="settings-cloud-backup"]',
    fallbackSelector: '[data-guide-target="settings-tabs"]',
    side: 'auto',
    ensureScreen: 'settings',
    ensureSettingsTab: 'cloud_backup',
    label: {
      fr: 'Étape 31 / 33',
      en: 'Step 31 / 33',
      ar: 'الخطوة 31 / 33',
    },
    title: {
      fr: 'Cloud & sauvegardes locales',
      en: 'Cloud sync & local backups',
      ar: 'المزامنة السحابية والنسخ الاحتياطي',
    },
    body: {
      fr: 'Contrôlez la synchronisation cloud et exportez ou restaurez des sauvegardes complètes de vos données en cas de besoin.',
      en: 'Check cloud sync health and export or restore full local backups anytime to safeguard your workspace records.',
      ar: 'راقبوا حالة المزامنة السحابية وصدّروا أو استعيدوا نسخاً احتياطية كاملة لبياناتكم عند الحاجة.',
    },
    cta: {
      fr: 'Suivant',
      en: 'Next',
      ar: 'التالي',
    },
  },
  {
    id: 'settings_guide_docs',
    emblemKey: 'welcome',
    targetSelector: '[data-guide-target="settings-guide-docs"]',
    fallbackSelector: '[data-guide-target="settings-tabs"]',
    side: 'auto',
    ensureScreen: 'settings',
    ensureSettingsTab: 'guide',
    label: {
      fr: 'Étape 32 / 33',
      en: 'Step 32 / 33',
      ar: 'الخطوة 32 / 33',
    },
    title: {
      fr: 'Guide & Docs toujours disponible',
      en: 'Guide & Docs always here',
      ar: 'الدليل والوثائق متاح دائماً',
    },
    body: {
      fr: 'Relancez cette visite complète, activez ou masquez les pastilles orange de la barre latérale, et accédez à n’importe quelle étape ou mission depuis cet onglet.',
      en: 'Replay this full walkthrough, toggle sidebar orange mission dots, and launch any individual step or category mission anytime here.',
      ar: 'أعيدوا تشغيل هذه الجولة الكاملة وتحكموا في نقاط المهام البرتقالية وابدأوا أي خطوة أو مهمة من هذا التبويب.',
    },
    cta: {
      fr: 'Suivant',
      en: 'Next',
      ar: 'التالي',
    },
  },
  {
    id: 'done',
    emblemKey: 'done',
    targetSelector: null,
    side: null,
    label: {
      fr: 'Étape 33 / 33',
      en: 'Step 33 / 33',
      ar: 'الخطوة 33 / 33',
    },
    title: {
      fr: 'Votre espace est prêt',
      en: 'Your workspace is ready',
      ar: 'مساحة عملكم جاهزة',
    },
    body: {
      fr: 'Vous connaissez la navigation, les outils d’écran, le site web, les rapports et vos configurations métier. Ouvrez les modules marqués d’un point orange pour agir.',
      en: 'You now know navigation, screen toolbars, Website Studio, reports, and business configuration. Open any module with an orange dot to run its first mission.',
      ar: 'تعرفون الآن التنقل وأدوات الشاشة والموقع الإلكتروني والتقارير وإعدادات نشاطكم. افتحوا أي قسم يحمل نقطة برتقالية لإنجاز مهمته الأولى.',
    },
    cta: {
      fr: 'Explorer à mon rythme',
      en: 'Explore at my pace',
      ar: 'استكشف بحرية',
    },
  },
];

export interface GuideUiStrings {
  endLabel: string;
  endTitle: string;
  endBody: string;
  endCta: string;
  missionLabelPrefix: string;
  secondarySkipAction: string;
  skipTour: string;
  skipMission: string;
  fallbackActionLabel: string;
  waitingTargetLabel: string;
  targetFallbackNotice: string;
  settingsTabTitle: string;
  settingsSubtitle: string;
  replayTourBtn: string;
  dotsToggleLabel: string;
  dotsToggleDesc: string;
  missionsHeading: string;
  missionsProgress: string;
  missionStartAction: string;
  missionDoneBadge: string;
  docsHeading: string;
  docsComingSoonBadge: string;
  devToolsHeading: string;
  devReplayAll: string;
  devCompleteAll: string;
}

export function getGuideUiStrings(lang: SupportedLanguage): GuideUiStrings {
  if (lang === 'ar') {
    return {
      endLabel: 'مكتمل',
      endTitle: 'أتريوم بين أيديكم',
      endBody: 'أنجزتم المهمة الأولى في كل قسم متاح لدوركم. يمكنكم إعادة فتح الدليل أو متابعة التوثيق في أي وقت من الإعدادات.',
      endCta: 'إغلاق',
      missionLabelPrefix: 'مهمة',
      secondarySkipAction: 'التالي دون نقر',
      skipTour: 'تخطي',
      skipMission: 'لاحقاً',
      fallbackActionLabel: 'الإجراء الرئيسي',
      waitingTargetLabel: 'جاري تحميل العنصر، يُرجى الانتظار قليلاً…',
      targetFallbackNotice: 'هذا العنصر غير ظاهر حالياً في العرض الحالي. يمكنكم المتابعة أو إعادة فتحه من القائمة.',
      settingsTabTitle: 'الدليل والوثائق',
      settingsSubtitle: 'أعيدوا جولة البداية، تحكموا في نقاط المهام الجانبية، واستعرضوا مركز التوثيق.',
      replayTourBtn: 'إعادة جولة البداية',
      dotsToggleLabel: 'نقاط المهام البرتقالية في القائمة',
      dotsToggleDesc: 'إظهار نقطة برتقالية صغيرة بجانب الأقسام التي لم تكتمل مهمتها الأولى بعد.',
      missionsHeading: 'مهام التمكين الأولى',
      missionsProgress: 'المهام المنجزة',
      missionStartAction: 'ابدأ المهمة',
      missionDoneBadge: 'منجزة',
      docsHeading: 'مركز التوثيق القادم',
      docsComingSoonBadge: 'قريباً',
      devToolsHeading: 'أدوات المطور — معاينة الفئات الست عشرة',
      devReplayAll: 'إعادة ضبط وإطلاق الجولة',
      devCompleteAll: 'عرض شاشة النهاية',
    };
  }
  if (lang === 'en') {
    return {
      endLabel: 'Completed',
      endTitle: 'Atrium is yours',
      endBody: 'Every module unlocked for your role has its first mission complete. Reopen this guide or browse upcoming docs anytime from Settings.',
      endCta: 'Close',
      missionLabelPrefix: 'Mission',
      secondarySkipAction: 'Next without clicking',
      skipTour: 'Skip',
      skipMission: 'Later',
      fallbackActionLabel: 'Primary action',
      waitingTargetLabel: 'Loading element on a slow connection…',
      targetFallbackNotice: 'This element is not visible in the current view yet. You can continue cleanly or revisit it anytime.',
      settingsTabTitle: 'Guide & Docs',
      settingsSubtitle: 'Replay the first-run walkthrough, manage sidebar mission dots, and preview future documentation.',
      replayTourBtn: 'Replay first-run tour',
      dotsToggleLabel: 'Orange mission dots in sidebar',
      dotsToggleDesc: 'Show a subtle orange marker next to modules whose first hands-on mission is still pending.',
      missionsHeading: 'First-action missions',
      missionsProgress: 'Completed',
      missionStartAction: 'Launch mission',
      missionDoneBadge: 'Done',
      docsHeading: 'Upcoming documentation hub',
      docsComingSoonBadge: 'Coming soon',
      devToolsHeading: 'Developer tools — 16-category inspector',
      devReplayAll: 'Reset & replay tour',
      devCompleteAll: 'Preview finale',
    };
  }
  return {
    endLabel: 'Terminé',
    endTitle: 'Atrium est à vous',
    endBody: 'Chaque module ouvert pour votre rôle a livré sa première mission. Vous pouvez rouvrir ce guide ou consulter la documentation depuis les paramètres.',
    endCta: 'Fermer',
    missionLabelPrefix: 'Mission',
    secondarySkipAction: 'Suivant sans cliquer',
    skipTour: 'Passer',
    skipMission: 'Plus tard',
    fallbackActionLabel: 'Action principale',
    waitingTargetLabel: 'Chargement de l’élément en cours (connexion lente)…',
    targetFallbackNotice: 'Cet élément n’est pas affiché dans la vue actuelle. Vous pouvez poursuivre ou y revenir plus tard.',
    settingsTabTitle: 'Guide & Docs',
    settingsSubtitle: 'Relancez la visite de prise en main, réglez les pastilles orange et accédez à la future documentation.',
    replayTourBtn: 'Revoir la visite guidée',
    dotsToggleLabel: 'Pastilles orange dans la barre',
    dotsToggleDesc: 'Affiche un point orange discret à côté des modules dont la première mission reste à faire.',
    missionsHeading: 'Premières missions par module',
    missionsProgress: 'Accomplies',
    missionStartAction: 'Lancer',
    missionDoneBadge: 'Fait',
    docsHeading: 'Centre de documentation',
    docsComingSoonBadge: 'Bientôt disponible',
    devToolsHeading: 'Outils développeur — inspecteur 16 catégories',
    devReplayAll: 'Réinitialiser et revoir la visite',
    devCompleteAll: 'Voir la fin (démo)',
  };
}
