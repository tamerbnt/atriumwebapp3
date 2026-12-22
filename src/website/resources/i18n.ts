import type { WebsiteLanguage } from '../../types';

export interface WebsiteUiStrings {
  // Navigation & Actions
  nav: string;
  contact: string;
  followUs: string;
  emailLabel: string;
  phoneLabel: string;
  addressLabel: string;
  choose: string;
  bookNow: string;
  requestQuote: string;
  searchPlaceholder: string;
  filterAll: string;
  showMore: string;
  showingCount: string;
  previous: string;
  next: string;
  emptySection: string;
  close: string;
  cancel: string;
  confirm: string;
  undo: string;
  send: string;
  sending: string;
  sentDone: string;

  // Cart & Quick order
  cartTitle: string;
  cartEmpty: string;
  addToCart: string;
  subtotal: string;
  deliveryFee: string;
  total: string;
  checkout: string;
  wilayaLabel: string;
  communeLabel: string;
  fullNameLabel: string;
  phoneInputLabel: string;
  emailInputLabel: string;
  notesLabel: string;
  voucherCodeLabel: string;
  verifyVoucher: string;
  voucherValid: string;
  voucherInvalid: string;
  codNote: string;
  freeDelivery: string;

  // Form steps & booking
  stepService: string;
  stepStaff: string;
  stepDate: string;
  stepTime: string;
  selectService: string;
  anyStaff: string;
  requiredFieldsError: string;
  submissionSuccessTitle: string;
  submissionSuccessBody: string;
  submissionReference: string;

  // Tracker & Calendar
  trackingInputLabel: string;
  trackButton: string;
  trackNotFound: string;
  trackResultStatus: string;
  trackStatuses: readonly [string, string, string, string];
  checkAvailability: string;
  fromDate: string;
  toDate: string;
  categoryLabel: string;
  availableDaysNote: string;

  // Map & Visit
  hoursTitle: string;
  directionsCta: string;
  mapFallbackNote: string;
  branchSwitcher: string;
  closedDay: string;

  // Footer
  poweredByAtrium: string;
  allRightsReserved: string;

  // Studio Design Modular Controls
  studioModulesTitle: string;
  studioModulesHint: string;
  studioLockedAnchor: string;
  studioMoveUp: string;
  studioMoveDown: string;
  studioBackgroundTitle: string;
  studioContrastPass: string;
  studioContrastAdjusted: string;
  studioModuleBgInherit: string;
  studioModuleBgLight: string;
  studioModuleBgAlt: string;
  studioModuleBgDark: string;
  studioModuleBgTint: string;
  studioModuleBgHairline: string;
  studioHeroArtModeSvg: string;
  studioHeroArtModePhoto: string;
  studioHeroArtModeCustomSvg: string;
  studioHeroSeedLabel: string;
  studioHeroMotifLabel: string;
  studioHeroResetArt: string;
  studioHeroUploadPhoto: string;
  studioLocationSearch: string;
  studioLocationCoords: string;
  studioStaffAvatarsTitle: string;
  studioUploadAvatar: string;
  studioRemoveAvatar: string;
  studioVariantRestaurant: string;
  studioVariantOnRequest: string;
  studioShowByAtrium: string;

  // Global background labels
  ws_bg_warm_paper: string;
  ws_bg_crisp_white: string;
  ws_bg_mineral_sand: string;
  ws_bg_charcoal_night: string;
  ws_bg_slate_technical: string;
  ws_bg_radial_glow: string;
  ws_bg_architectural_grid: string;
  ws_bg_gradient_wash: string;
  ws_bg_wireframe_qa: string;

  // Plan billing, sorting, empty editor CTA, focal point & steps
  monthlyLabel: string;
  yearlyLabel: string;
  yearlySaveLabel: string;
  sortFeatured: string;
  sortPriceAsc: string;
  sortPriceDesc: string;
  addFirstItem: string;
  heroFocalPointLabel: string;
  branchLabel: string;
  bookingStepLabel: string;

  // Quick-view item modal & redesigned Studio labels
  viewDetails: string;
  availableNow: string;
  unavailableNow: string;
  quantityLabel: string;
  volumeTiersTitle: string;
  bookWithSpecialist: string;
  selectAndContinue: string;
  studioExpandPreview: string;
  studioCollapsePreview: string;
  studioDensityLabel: string;
  studioDensityComfortable: string;
  studioDensityCompact: string;
  studioAddMember: string;
  studioSubTabBrand: string;
  studioSubTabTheme: string;
  studioSubTabModules: string;
  studioSubTabContent: string;
  studioContactLinksTitle: string;
  emptySectionHint: string;
  fillSectionSample: string;
  fillEmptySections: string;
  hiddenSectionsNotice: string;

  // Modals (#m-form, #m-ok, #m-del) & category single-screen form fields
  modalConfirmTitle: string;
  modalLater: string;
  modalConfirmSubmit: string;
  modalCheckoutTitle: string;
  modalRentalTitle: string;
  modalCohortTitle: string;
  modalQuoteTitle: string;
  cancelModalTitle: string;
  cancelModalBody: string;
  cancelModalKeep: string;
  cancelModalConfirm: string;
  cancelToastRemoved: string;
  cancelToastRestored: string;
  doneLabel: string;
  addToCalendarLabel: string;
  plateNumberLabel: string;
  projectTypeLabel: string;
  budgetEstimateLabel: string;
  desiredTimelineLabel: string;
  companyLabel: string;
  desiredProductsLabel: string;
  estimatedQtyLabel: string;
  legalDomainLabel: string;
  situationLabel: string;
  propertyAddressLabel: string;
  propertyTypeLabel: string;
  propertyAreaLabel: string;
  propertyCityLabel: string;
  maxBudgetLabel: string;
  roomsLabel: string;
  blueprintRefLabel: string;
  workTypeLabel: string;
  siteAddressLabel: string;
  searchPropertiesCta: string;
  verifyAvailabilityBtn: string;
  fulfillmentLabel: string;
  pickupOption: string;
  deliveryOption: string;
}

const FR_STRINGS: WebsiteUiStrings = {
  nav: 'NAVIGATION',
  contact: 'CONTACT',
  followUs: 'SUIVEZ-NOUS',
  emailLabel: 'Email',
  phoneLabel: 'Téléphone',
  addressLabel: 'Adresse',
  choose: 'Choisir',
  bookNow: 'Réserver maintenant',
  requestQuote: 'Demander un devis',
  searchPlaceholder: 'Rechercher...',
  filterAll: 'Tous',
  showMore: 'Afficher plus',
  showingCount: 'Affichés',
  previous: 'Précédent',
  next: 'Suivant',
  emptySection: 'Aucun élément publié dans cette section pour le moment.',
  close: 'Fermer',
  cancel: 'Annuler',
  confirm: 'Confirmer',
  undo: 'Annuler l’action',
  send: 'Envoyer la demande',
  sending: 'Envoi...',
  sentDone: 'Envoyé',

  cartTitle: 'Votre panier',
  cartEmpty: 'Votre panier est vide.',
  addToCart: 'Ajouter',
  subtotal: 'Sous-total',
  deliveryFee: 'Livraison',
  total: 'Total',
  checkout: 'Valider la commande',
  wilayaLabel: 'Wilaya',
  communeLabel: 'Commune / Adresse',
  fullNameLabel: 'Nom complet',
  phoneInputLabel: 'Téléphone',
  emailInputLabel: 'Email (optionnel)',
  notesLabel: 'Précisions / Besoin',
  voucherCodeLabel: 'Code bon / promo',
  verifyVoucher: 'Vérifier',
  voucherValid: 'Bon valide',
  voucherInvalid: 'Bon introuvable ou expiré',
  codNote: 'Paiement à la livraison ou sur place.',
  freeDelivery: 'Gratuite',

  stepService: 'Prestation',
  stepStaff: 'Praticien / Équipe',
  stepDate: 'Date',
  stepTime: 'Heure',
  selectService: 'Sélectionnez une prestation',
  anyStaff: 'Premier disponible',
  requiredFieldsError: 'Veuillez remplir les champs obligatoires.',
  submissionSuccessTitle: 'Demande enregistrée',
  submissionSuccessBody: 'Nous avons bien reçu votre demande et vous recontacterons rapidement.',
  submissionReference: 'Référence',

  trackingInputLabel: 'Entrez votre numéro de suivi',
  trackButton: 'Suivre',
  trackNotFound: 'Aucun colis trouvé pour ce numéro.',
  trackResultStatus: 'Statut actuel',
  trackStatuses: ['ENLEVÉ', 'AU DÉPÔT', 'EN ROUTE', 'LIVRÉ'],
  checkAvailability: 'Vérifier les disponibilités',
  fromDate: 'Du',
  toDate: 'Au',
  categoryLabel: 'Catégorie',
  availableDaysNote: 'Jours disponibles · Cliquez pour présélectionner · Hachures indisponibles',

  hoursTitle: 'Horaires & Accès',
  directionsCta: 'Ouvrir l’itinéraire Google Maps',
  mapFallbackNote: 'Carte interactive disponible avec coordonnées enregistrées.',
  branchSwitcher: 'Choisir un site / agence',
  closedDay: 'Fermé',

  poweredByAtrium: 'PROPULSÉ PAR',
  allRightsReserved: 'Tous droits réservés',

  studioModulesTitle: 'Architecture modulaire de la page',
  studioModulesHint: 'Activez, réordonnez, personnalisez chaque module et son arrière-plan.',
  studioLockedAnchor: 'Ancrage structurel verrouillé',
  studioMoveUp: 'Monter',
  studioMoveDown: 'Descendre',
  studioBackgroundTitle: 'Traitement d’arrière-plan',
  studioContrastPass: 'Contraste WCAG AA conforme',
  studioContrastAdjusted: 'Encre ajustée automatiquement pour la lisibilité AA',
  studioModuleBgInherit: 'Hériter du thème global',
  studioModuleBgLight: 'Surface claire (#FFFFFF)',
  studioModuleBgAlt: 'Surface sable alternée',
  studioModuleBgDark: 'Surface sombre (#0E0B0A)',
  studioModuleBgTint: 'Teinte d’accent légère',
  studioModuleBgHairline: 'Cadre filaire contrasté',
  studioHeroArtModeSvg: 'Illustration vectorielle Atrium (prévisualisation)',
  studioHeroArtModePhoto: 'Photo sur mesure',
  studioHeroArtModeCustomSvg: 'SVG personnalisé',
  studioHeroSeedLabel: 'Graine / Variation',
  studioHeroMotifLabel: 'Motif de texture',
  studioHeroResetArt: 'Réinitialiser l’illustration',
  studioHeroUploadPhoto: 'Téléverser une photo Hero (>= 800 px)',
  studioLocationSearch: 'Rechercher une adresse (Google Maps)',
  studioLocationCoords: 'Coordonnées GPS vérifiées',
  studioStaffAvatarsTitle: 'Équipe & portraits synchronisés',
  studioUploadAvatar: 'Photo',
  studioRemoveAvatar: 'Retirer',
  studioVariantRestaurant: 'Variante Menu Restaurant',
  studioVariantOnRequest: 'Variante Prix sur devis (B2B)',
  studioShowByAtrium: 'Signature « by Atrium » en pied de page',

  ws_bg_warm_paper: 'Crème (#FBF8F5)',
  ws_bg_crisp_white: 'Blanc pur (#FFFFFF)',
  ws_bg_mineral_sand: 'Sable minéral (#F4EDE5)',
  ws_bg_charcoal_night: 'Obsidienne (#0E0B0A)',
  ws_bg_slate_technical: 'Minéral ardoise (#11161A)',
  ws_bg_radial_glow: 'Halo radial',
  ws_bg_architectural_grid: 'Grille architecturale',
  ws_bg_gradient_wash: 'Dégradé doux',
  ws_bg_wireframe_qa: 'Filaire QA contrasté',

  monthlyLabel: 'Mensuel',
  yearlyLabel: 'Annuel',
  yearlySaveLabel: '-20%',
  sortFeatured: 'En vedette',
  sortPriceAsc: 'Prix croissant',
  sortPriceDesc: 'Prix décroissant',
  addFirstItem: 'Ajouter le premier élément',
  heroFocalPointLabel: 'Point focal de recadrage',
  branchLabel: 'Agence / Site',
  bookingStepLabel: 'Étape',
  viewDetails: 'Voir détails',
  availableNow: 'Disponible',
  unavailableNow: 'Indisponible',
  quantityLabel: 'Quantité',
  volumeTiersTitle: 'Tarifs dégressifs B2B',
  bookWithSpecialist: 'Réserver avec ce spécialiste',
  selectAndContinue: 'Choisir et continuer',
  studioExpandPreview: 'Agrandir',
  studioCollapsePreview: 'Réduire',
  studioDensityLabel: 'Densité',
  studioDensityComfortable: 'Confortable',
  studioDensityCompact: 'Compacte',
  studioAddMember: 'Ajouter',
  studioSubTabBrand: 'Marque & Textes',
  studioSubTabTheme: 'Thème & Hero',
  studioSubTabModules: 'Sections & Nav',
  studioSubTabContent: 'Lieux, Équipe & Contenu',
  studioContactLinksTitle: 'Coordonnées & réseaux sociaux',
  emptySectionHint: 'Cette section vide est masquée sur le site public tant qu’elle ne contient aucun élément.',
  fillSectionSample: 'Pré-remplir avec des exemples',
  fillEmptySections: 'Pré-remplir les sections vides',
  hiddenSectionsNotice: 'sections vides masquées sur le site public',

  modalConfirmTitle: 'Réserver un créneau',
  modalLater: 'Plus tard',
  modalConfirmSubmit: 'Confirmer',
  modalCheckoutTitle: 'Finaliser la commande',
  modalRentalTitle: 'Réserver ce matériel',
  modalCohortTitle: 'Rejoindre une promotion',
  modalQuoteTitle: 'Demander un devis',
  cancelModalTitle: 'Annuler la demande ?',
  cancelModalBody: 'Le créneau ou la sélection sera libéré. Vous pourrez réserver à nouveau.',
  cancelModalKeep: 'Garder',
  cancelModalConfirm: 'Annuler le rendez-vous',
  cancelToastRemoved: 'Rendez-vous annulé',
  cancelToastRestored: 'Rendez-vous conservé',
  doneLabel: 'Terminé',
  addToCalendarLabel: 'Ajouter au calendrier',
  plateNumberLabel: 'Immatriculation',
  projectTypeLabel: 'Type de projet',
  budgetEstimateLabel: 'Budget estimé',
  desiredTimelineLabel: 'Délai souhaité',
  companyLabel: 'Entreprise',
  desiredProductsLabel: 'Produits souhaités',
  estimatedQtyLabel: 'Quantités estimées',
  legalDomainLabel: 'Domaine',
  situationLabel: 'Votre situation',
  propertyAddressLabel: 'Adresse du bien',
  propertyTypeLabel: 'Type de bien',
  propertyAreaLabel: 'Surface (m²)',
  propertyCityLabel: 'Quartier ou ville',
  maxBudgetLabel: 'Budget max',
  roomsLabel: 'Pièces',
  blueprintRefLabel: 'Référence ou plan',
  workTypeLabel: 'Type de travaux',
  siteAddressLabel: 'Adresse du chantier',
  searchPropertiesCta: 'Rechercher les biens',
  verifyAvailabilityBtn: 'Vérifier',
  fulfillmentLabel: 'Mode de retrait',
  pickupOption: 'Retrait sur place',
  deliveryOption: 'Livraison',
};

const EN_STRINGS: WebsiteUiStrings = {
  nav: 'NAVIGATION',
  contact: 'CONTACT',
  followUs: 'FOLLOW US',
  emailLabel: 'Email',
  phoneLabel: 'Phone',
  addressLabel: 'Address',
  choose: 'Select',
  bookNow: 'Book now',
  requestQuote: 'Request a quote',
  searchPlaceholder: 'Search...',
  filterAll: 'All',
  showMore: 'Show more',
  showingCount: 'Showing',
  previous: 'Previous',
  next: 'Next',
  emptySection: 'No items published in this section yet.',
  close: 'Close',
  cancel: 'Cancel',
  confirm: 'Confirm',
  undo: 'Undo action',
  send: 'Submit request',
  sending: 'Sending...',
  sentDone: 'Sent',

  cartTitle: 'Your cart',
  cartEmpty: 'Your cart is empty.',
  addToCart: 'Add',
  subtotal: 'Subtotal',
  deliveryFee: 'Delivery',
  total: 'Total',
  checkout: 'Confirm order',
  wilayaLabel: 'Wilaya',
  communeLabel: 'City / Address',
  fullNameLabel: 'Full name',
  phoneInputLabel: 'Phone number',
  emailInputLabel: 'Email (optional)',
  notesLabel: 'Details / Request',
  voucherCodeLabel: 'Voucher / Promo code',
  verifyVoucher: 'Verify',
  voucherValid: 'Valid voucher',
  voucherInvalid: 'Voucher not found or expired',
  codNote: 'Pay cash on delivery or at pickup.',
  freeDelivery: 'Free',

  stepService: 'Service',
  stepStaff: 'Specialist',
  stepDate: 'Date',
  stepTime: 'Time',
  selectService: 'Choose a service',
  anyStaff: 'First available',
  requiredFieldsError: 'Please complete the required fields.',
  submissionSuccessTitle: 'Request received',
  submissionSuccessBody: 'Your request has been logged and our team will contact you shortly.',
  submissionReference: 'Reference',

  trackingInputLabel: 'Enter your tracking number',
  trackButton: 'Track',
  trackNotFound: 'No parcel found for this tracking number.',
  trackResultStatus: 'Current status',
  trackStatuses: ['PICKED UP', 'AT DEPOT', 'IN TRANSIT', 'DELIVERED'],
  checkAvailability: 'Check availability',
  fromDate: 'From',
  toDate: 'To',
  categoryLabel: 'Category',
  availableDaysNote: 'Available dates · Click a day to select dates · Hatched dates unavailable',

  hoursTitle: 'Hours & Location',
  directionsCta: 'Open Google Maps directions',
  mapFallbackNote: 'Interactive map active once coordinates are set.',
  branchSwitcher: 'Select branch / location',
  closedDay: 'Closed',

  poweredByAtrium: 'POWERED BY',
  allRightsReserved: 'All rights reserved',

  studioModulesTitle: 'Modular page sections',
  studioModulesHint: 'Enable, reorder, edit content and configure backgrounds for every module.',
  studioLockedAnchor: 'Structural anchor locked',
  studioMoveUp: 'Move up',
  studioMoveDown: 'Move down',
  studioBackgroundTitle: 'Background treatment',
  studioContrastPass: 'WCAG AA contrast compliant',
  studioContrastAdjusted: 'Ink auto-adjusted for AA legibility',
  studioModuleBgInherit: 'Inherit global theme',
  studioModuleBgLight: 'Crisp light (#FFFFFF)',
  studioModuleBgAlt: 'Alternate sand surface',
  studioModuleBgDark: 'Deep dark (#0E0B0A)',
  studioModuleBgTint: 'Soft accent tint',
  studioModuleBgHairline: 'High-contrast hairline box',
  studioHeroArtModeSvg: 'Atrium SVG artwork (preview)',
  studioHeroArtModePhoto: 'Custom hero photo',
  studioHeroArtModeCustomSvg: 'Custom SVG markup',
  studioHeroSeedLabel: 'Seed / Variation',
  studioHeroMotifLabel: 'Texture motif',
  studioHeroResetArt: 'Reset generated artwork',
  studioHeroUploadPhoto: 'Upload Hero photo (>= 800 px)',
  studioLocationSearch: 'Search address (Google Maps)',
  studioLocationCoords: 'Verified GPS coordinates',
  studioStaffAvatarsTitle: 'Synced team & portraits',
  studioUploadAvatar: 'Photo',
  studioRemoveAvatar: 'Remove',
  studioVariantRestaurant: 'Restaurant Menu variant',
  studioVariantOnRequest: 'B2B Price-on-Request variant',
  studioShowByAtrium: 'Large "by Atrium" footer signature',

  ws_bg_warm_paper: 'Cream (#FBF8F5)',
  ws_bg_crisp_white: 'White (#FFFFFF)',
  ws_bg_mineral_sand: 'Sand (#F4EDE5)',
  ws_bg_charcoal_night: 'Obsidian (#0E0B0A)',
  ws_bg_slate_technical: 'Mineral (#11161A)',
  ws_bg_radial_glow: 'Radial Glow',
  ws_bg_architectural_grid: 'Architectural Grid',
  ws_bg_gradient_wash: 'Gradient Wash',
  ws_bg_wireframe_qa: 'Wireframe QA Contrast',

  monthlyLabel: 'Monthly',
  yearlyLabel: 'Yearly',
  yearlySaveLabel: '-20%',
  sortFeatured: 'Featured',
  sortPriceAsc: 'Price: Low to High',
  sortPriceDesc: 'Price: High to Low',
  addFirstItem: 'Add first item',
  heroFocalPointLabel: 'Focal point crop',
  branchLabel: 'Branch / Location',
  bookingStepLabel: 'Step',
  viewDetails: 'View details',
  availableNow: 'Available',
  unavailableNow: 'Unavailable',
  quantityLabel: 'Quantity',
  volumeTiersTitle: 'B2B Volume Pricing',
  bookWithSpecialist: 'Book with this specialist',
  selectAndContinue: 'Select & continue',
  studioExpandPreview: 'Expand',
  studioCollapsePreview: 'Collapse',
  studioDensityLabel: 'Density',
  studioDensityComfortable: 'Comfortable',
  studioDensityCompact: 'Compact',
  studioAddMember: 'Add',
  studioSubTabBrand: 'Brand & Copy',
  studioSubTabTheme: 'Theme & Hero',
  studioSubTabModules: 'Sections & Nav',
  studioSubTabContent: 'Locations & Content',
  studioContactLinksTitle: 'Contact & social links',
  emptySectionHint: 'Empty sections remain hidden on your live public site until items are added.',
  fillSectionSample: 'Pre-fill with samples',
  fillEmptySections: 'Pre-fill empty sections',
  hiddenSectionsNotice: 'empty sections hidden on live site',

  modalConfirmTitle: 'Book a slot',
  modalLater: 'Later',
  modalConfirmSubmit: 'Confirm',
  modalCheckoutTitle: 'Complete your order',
  modalRentalTitle: 'Book this item',
  modalCohortTitle: 'Join a cohort',
  modalQuoteTitle: 'Request a quote',
  cancelModalTitle: 'Cancel booking?',
  cancelModalBody: 'Your slot will be released for another customer. You can book again anytime.',
  cancelModalKeep: 'Keep it',
  cancelModalConfirm: 'Cancel booking',
  cancelToastRemoved: 'Booking cancelled',
  cancelToastRestored: 'Booking kept',
  doneLabel: 'Done',
  addToCalendarLabel: 'Add to calendar',
  plateNumberLabel: 'Plate number',
  projectTypeLabel: 'Project type',
  budgetEstimateLabel: 'Estimated budget',
  desiredTimelineLabel: 'Desired timeline',
  companyLabel: 'Company',
  desiredProductsLabel: 'Desired products',
  estimatedQtyLabel: 'Estimated quantities',
  legalDomainLabel: 'Practice area',
  situationLabel: 'Your situation',
  propertyAddressLabel: 'Property address',
  propertyTypeLabel: 'Property type',
  propertyAreaLabel: 'Area (m²)',
  propertyCityLabel: 'District or city',
  maxBudgetLabel: 'Max budget',
  roomsLabel: 'Rooms',
  blueprintRefLabel: 'Reference or blueprint',
  workTypeLabel: 'Type of work',
  siteAddressLabel: 'Site address',
  searchPropertiesCta: 'Search properties',
  verifyAvailabilityBtn: 'Check',
  fulfillmentLabel: 'Fulfillment',
  pickupOption: 'Pickup in store',
  deliveryOption: 'Delivery',
};

const AR_STRINGS: WebsiteUiStrings = {
  nav: 'التصفح',
  contact: 'اتصل بنا',
  followUs: 'تابعنا',
  emailLabel: 'البريد الإلكتروني',
  phoneLabel: 'الهاتف',
  addressLabel: 'العنوان',
  choose: 'اختر',
  bookNow: 'احجز الآن',
  requestQuote: 'اطلب عرض سعر',
  searchPlaceholder: 'بحث...',
  filterAll: 'الكل',
  showMore: 'عرض المزيد',
  showingCount: 'المعروض',
  previous: 'السابق',
  next: 'التالي',
  emptySection: 'لا توجد عناصر منشورة في هذا القسم حالياً.',
  close: 'إغلاق',
  cancel: 'إلغاء',
  confirm: 'تأكيد',
  undo: 'تراجع',
  send: 'إرسال الطلب',
  sending: 'جاري الإرسال...',
  sentDone: 'تم الإرسال',

  cartTitle: 'سلة الطلبات',
  cartEmpty: 'سلتك فارغة.',
  addToCart: 'أضف',
  subtotal: 'المجموع الفرعي',
  deliveryFee: 'التوصيل',
  total: 'المجموع الإجمالي',
  checkout: 'تأكيد الطلب',
  wilayaLabel: 'الولاية',
  communeLabel: 'البلدية / العنوان',
  fullNameLabel: 'الاسم الكامل',
  phoneInputLabel: 'رقم الهاتف',
  emailInputLabel: 'البريد الإلكتروني (اختياري)',
  notesLabel: 'التفاصيل / الملاحظات',
  voucherCodeLabel: 'رمز القسيمة',
  verifyVoucher: 'تحقق',
  voucherValid: 'قسيمة صالحة',
  voucherInvalid: 'قسيمة غير صالحة أو منتهية',
  codNote: 'الدفع نقداً عند الاستلام أو في المحل.',
  freeDelivery: 'مجاني',

  stepService: 'الخدمة',
  stepStaff: 'الأخصائي / الفريق',
  stepDate: 'التاريخ',
  stepTime: 'الوقت',
  selectService: 'اختر خدمة',
  anyStaff: 'أول متاح',
  requiredFieldsError: 'يرجى ملء الحقول المطلوبة.',
  submissionSuccessTitle: 'تم تسجيل الطلب',
  submissionSuccessBody: 'استلمنا طلبكم بنجاح وسنتواصل معكم في أقرب وقت.',
  submissionReference: 'المرجع',

  trackingInputLabel: 'أدخل رقم التتبع',
  trackButton: 'تتبع',
  trackNotFound: 'لم يتم العثور على شحنة بهذا الرقم.',
  trackResultStatus: 'الحالة الحالية',
  trackStatuses: ['تم الاستلام', 'في المستودع', 'في الطريق', 'تم التسليم'],
  checkAvailability: 'تحقق من التوفر',
  fromDate: 'من',
  toDate: 'إلى',
  categoryLabel: 'الفئة',
  availableDaysNote: 'الأيام المتاحة · انقر لاختيار الفترة · المظلل غير متاح',

  hoursTitle: 'أوقات العمل والموقع',
  directionsCta: 'فتح الاتجاهات في خرائط جوجل',
  mapFallbackNote: 'تعمل الخريطة التفاعلية عند تحديد الإحداثيات.',
  branchSwitcher: 'اختر الفرع',
  closedDay: 'مغلق',

  poweredByAtrium: 'بدعم من',
  allRightsReserved: 'جميع الحقوق محفوظة',

  studioModulesTitle: 'الوحدات التفاعلية للصفحة',
  studioModulesHint: 'فعّل أو عطّل أو أعد ترتيب كل وحدة مع تعديل المحتوى والخلفية.',
  studioLockedAnchor: 'قسم أساسي مقفل',
  studioMoveUp: 'أعلى',
  studioMoveDown: 'أسفل',
  studioBackgroundTitle: 'معالجة الخلفية',
  studioContrastPass: 'تباين WCAG AA مطابق',
  studioContrastAdjusted: 'تم ضبط لون النص تلقائياً للوضوح',
  studioModuleBgInherit: 'اتّباع المظهر العام',
  studioModuleBgLight: 'خلفية فاتحة (#FFFFFF)',
  studioModuleBgAlt: 'خلفية رملية بديلة',
  studioModuleBgDark: 'خلفية داكنة (#0E0B0A)',
  studioModuleBgTint: 'مسحة لونية خفيفة',
  studioModuleBgHairline: 'إطار متباين واضح',
  studioHeroArtModeSvg: 'رسم Atrium التوضيحي (معاينة)',
  studioHeroArtModePhoto: 'صورة مخصصة',
  studioHeroArtModeCustomSvg: 'رسم SVG مخصص',
  studioHeroSeedLabel: 'البذرة / التنوع',
  studioHeroMotifLabel: 'نمط النسيج',
  studioHeroResetArt: 'استعادة الرسم التوليدي',
  studioHeroUploadPhoto: 'رفع صورة الغلاف (>= 800 بكسل)',
  studioLocationSearch: 'البحث عن العنوان (خرائط جوجل)',
  studioLocationCoords: 'إحداثيات GPS مؤكدة',
  studioStaffAvatarsTitle: 'الفريق والصور المتزامنة',
  studioUploadAvatar: 'صورة',
  studioRemoveAvatar: 'حذف',
  studioVariantRestaurant: 'نسخة قائمة المطعم',
  studioVariantOnRequest: 'نسخة السعر عند الطلب',
  studioShowByAtrium: 'شعار "by Atrium" الكبير في التذييل',

  ws_bg_warm_paper: 'كريمي دافئ (#FBF8F5)',
  ws_bg_crisp_white: 'أبيض ناصع (#FFFFFF)',
  ws_bg_mineral_sand: 'رملي معدني (#F4EDE5)',
  ws_bg_charcoal_night: 'أوبسيديان داكن (#0E0B0A)',
  ws_bg_slate_technical: 'معدني أردوازي (#11161A)',
  ws_bg_radial_glow: 'توهج شعاعي',
  ws_bg_architectural_grid: 'شبكة معمارية',
  ws_bg_gradient_wash: 'تدرج لوني ناعم',
  ws_bg_wireframe_qa: 'إطار تباين للمراجعة',

  monthlyLabel: 'شهري',
  yearlyLabel: 'سنوي',
  yearlySaveLabel: '-20%',
  sortFeatured: 'المميزة',
  sortPriceAsc: 'السعر: من الأقل للأعلى',
  sortPriceDesc: 'السعر: من الأعلى للأقل',
  addFirstItem: 'أضف العنصر الأول',
  heroFocalPointLabel: 'نقطة التركيز للقص',
  branchLabel: 'الفرع / الموقع',
  bookingStepLabel: 'الخطوة',
  viewDetails: 'عرض التفاصيل',
  availableNow: 'متوفر',
  unavailableNow: 'غير متوفر',
  quantityLabel: 'الكمية',
  volumeTiersTitle: 'أسعار الجملة B2B',
  bookWithSpecialist: 'احجز مع هذا المختص',
  selectAndContinue: 'اختر وتابع',
  studioExpandPreview: 'توسيع',
  studioCollapsePreview: 'تصغير',
  studioDensityLabel: 'الكثافة',
  studioDensityComfortable: 'مريحة',
  studioDensityCompact: 'مضغوطة',
  studioAddMember: 'إضافة',
  studioSubTabBrand: 'العلامة والنصوص',
  studioSubTabTheme: 'المظهر والواجهة',
  studioSubTabModules: 'الأقسام والتنقل',
  studioSubTabContent: 'الفروع والمحتوى',
  studioContactLinksTitle: 'بيانات الاتصال والشبكات',
  emptySectionHint: 'تبقى الأقسام الفارغة مخفية في الموقع العام حتى إضافة عناصر أو أمثلة.',
  fillSectionSample: 'ملء بأمثلة جاهزة',
  fillEmptySections: 'ملء الأقسام الفارغة',
  hiddenSectionsNotice: 'أقسام فارغة مخفية في الموقع العام',

  modalConfirmTitle: 'حجز موعد',
  modalLater: 'لاحقاً',
  modalConfirmSubmit: 'تأكيد',
  modalCheckoutTitle: 'إتمام الطلب',
  modalRentalTitle: 'حجز هذا العنصر',
  modalCohortTitle: 'التسجيل في الدورة',
  modalQuoteTitle: 'طلب عرض سعر',
  cancelModalTitle: 'إلغاء الحجز؟',
  cancelModalBody: 'سيتم تحرير الموعد لعميل آخر، ويمكنك الحجز مجدداً في أي وقت.',
  cancelModalKeep: 'الإبقاء على الموعد',
  cancelModalConfirm: 'تأكيد الإلغاء',
  cancelToastRemoved: 'تم إلغاء الحجز',
  cancelToastRestored: 'تم الاحتفاظ بالحجز',
  doneLabel: 'تم',
  addToCalendarLabel: 'إضافة إلى التقويم',
  plateNumberLabel: 'رقم التسجيل',
  projectTypeLabel: 'نوع المشروع',
  budgetEstimateLabel: 'الميزانية التقديرية',
  desiredTimelineLabel: 'المدة المطلوبة',
  companyLabel: 'الشركة',
  desiredProductsLabel: 'المنتجات المطلوبة',
  estimatedQtyLabel: 'الكميات التقديرية',
  legalDomainLabel: 'المجال',
  situationLabel: 'وضعيتكم',
  propertyAddressLabel: 'عنوان العقار',
  propertyTypeLabel: 'نوع العقار',
  propertyAreaLabel: 'المساحة (م²)',
  propertyCityLabel: 'الحي أو المدينة',
  maxBudgetLabel: 'الميزانية القصوى',
  roomsLabel: 'عدد الغرف',
  blueprintRefLabel: 'المرجع أو المخطط',
  workTypeLabel: 'نوع الأشغال',
  siteAddressLabel: 'عنوان الورشة',
  searchPropertiesCta: 'البحث عن العقارات',
  verifyAvailabilityBtn: 'تحقق',
  fulfillmentLabel: 'طريقة الاستلام',
  pickupOption: 'استلام من المحل',
  deliveryOption: 'توصيل',
};

export const WEBSITE_I18N: Record<WebsiteLanguage, WebsiteUiStrings> = {
  fr: FR_STRINGS,
  en: EN_STRINGS,
  ar: AR_STRINGS,
};

export function getWebsiteStrings(lang: WebsiteLanguage): WebsiteUiStrings {
  return WEBSITE_I18N[lang] || FR_STRINGS;
}

export function formatMoney(
  amount: number,
  currency: string,
  lang: WebsiteLanguage
): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const code = currency && currency.trim().length > 0 ? currency.trim() : 'DZD';
  const locale = lang === 'ar' ? 'ar-DZ' : lang === 'en' ? 'en-US' : 'fr-FR';
  try {
    if (code === 'EUR' || code === '€') {
      return new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: 'EUR',
        maximumFractionDigits: safeAmount % 1 === 0 ? 0 : 2,
      }).format(safeAmount);
    }
    const formatted = new Intl.NumberFormat(locale, {
      maximumFractionDigits: safeAmount % 1 === 0 ? 0 : 2,
    }).format(safeAmount);
    return `${formatted} ${code}`;
  } catch {
    return `${safeAmount} ${code}`;
  }
}

export function formatShortDate(iso: string | Date, lang: WebsiteLanguage): string {
  const date = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(date.getTime())) return String(iso);
  const locale = lang === 'ar' ? 'ar-DZ' : lang === 'en' ? 'en-US' : 'fr-FR';
  try {
    return new Intl.DateTimeFormat(locale, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}
