import type { SupportedLanguage } from '../../../types/index';

export interface BoutiqueStrings {
  boutiqueTitle: string;
  tabCaisse: string;
  tabCatalogue: string;
  tabSuppliers: string;
  searchPlaceholder: string;
  scanTriggerLabel: string;
  filterBtn: string;
  allCategories: string;
  resetFilters: string;
  noItemsTitle: string;
  noItemsDesc: string;
  inStockFmt: (n: number) => string;
  lowStockFmt: (n: number) => string;
  outOfStock: string;
  serviceTag: string;
  inspectItem: string;
  ticketTitle: string;
  ticketNumberPrefix: string;
  clearCart: string;
  walkInTitle: string;
  walkInSub: string;
  changeCustomer: string;
  searchCustomerPlaceholder: string;
  selectCustomerTitle: string;
  emptyTicketTitle: string;
  emptyTicketDesc: string;
  discount10: string;
  freeItem: string;
  removeLine: string;
  subtotal: string;
  discounts: string;
  taxLabel: string;
  totalToPay: string;
  actionsTitle: string;
  ticketDiscountTitle: string;
  noDiscount: string;
  customDiscount: string;
  actDiscount: string;
  actFree: string;
  actHold: string;
  actRecall: string;
  actNote: string;
  actQuantity: string;
  actReturn: string;
  actPrint: string;
  pickLineFirst: string;
  busyTicketHoldFirst: string;
  ticketHeldToast: string;
  saleRecordedToast: string;
  paymentTitle: string;
  payCash: string;
  payCib: string;
  payOtherMethods: string;
  payTransfer: string;
  payWallet: string;
  payCredit: string;
  paySplit: string;
  receivedDzd: string;
  changeDue: string;
  exactAmount: string;
  cibPrompt: string;
  chargeCta: (formattedTotal: string) => string;
  sendToKitchenCta: string;
  drawerClosedWarning: string;
  openDrawerBtn: string;
  openingFloatPlaceholder: string;
  heldTicketsTitle: string;
  restoreTicket: string;
  discardTicket: string;
  noteModalTitle: string;
  notePlaceholder: string;
  saveNote: string;
  qtyModalTitle: string;
  applyQty: string;
  returnModalTitle: string;
  returnEmpty: string;
  returnReasonLabel: string;
  returnDefaultReason: string;
  confirmReturn: string;
  printModalTitle: string;
  printNow: string;
  close: string;
  readOnlyBanner: string;
  addArticle: string;
  adjustStock: string;
  editArticle: string;
  deleteArticle: string;
  reorderSectionTitle: string;
  generateReorderPos: string;
  newPurchaseOrder: string;
  newSupplier: string;
  receiveBr: string;
  suppliersTabTitle: string;
  poTabTitle: string;
  pinRequiredTitle: string;
  pinRequiredDesc: string;
  allStockStatuses: string;
  stockOkLabel: string;
  stockLowLabel: string;
  stockOutLabel: string;
  stockStatusFilter: string;
  categoryFilterLabel: string;
  branchFilterLabel: string;
  allBranches: string;
  clearSearch: string;
  resetAllFilters: string;
  emptyCatalogTitle: string;
  emptyCatalogDesc: string;
  emptyCustomersTitle: string;
  emptyCustomersDesc: string;
  emptyPoTitle: string;
  emptyPoDesc: string;
  emptySuppliersTitle: string;
  emptySuppliersDesc: string;
  emptyMovementsTitle: string;
  emptyMovementsDesc: string;
  emptyReturnsTitle: string;
}

const FR: BoutiqueStrings = {
  boutiqueTitle: 'Boutique',
  tabCaisse: 'Caisse',
  tabCatalogue: 'Catalogue & Stock',
  tabSuppliers: 'Fournisseurs',
  searchPlaceholder: 'Nom, SKU ou code-barres',
  scanTriggerLabel: 'Scanner code-barres / QR',
  filterBtn: 'Filtres',
  allCategories: 'Toutes',
  resetFilters: 'Effacer la recherche',
  noItemsTitle: 'Aucun article trouvé',
  noItemsDesc: 'Essayez un autre nom ou un SKU, ou changez de catégorie.',
  inStockFmt: (n) => `${n} en stock`,
  lowStockFmt: (n) => `Faible · ${n}`,
  outOfStock: 'Rupture',
  serviceTag: 'Service',
  inspectItem: 'Inspecter la fiche',
  ticketTitle: 'Ticket',
  ticketNumberPrefix: 'N°',
  clearCart: 'Vider',
  walkInTitle: 'Passage libre',
  walkInSub: 'Client comptoir sans compte',
  changeCustomer: 'Changer',
  searchCustomerPlaceholder: 'Rechercher un client ou téléphone…',
  selectCustomerTitle: 'Associer un client au ticket',
  emptyTicketTitle: 'Le ticket est vide',
  emptyTicketDesc: 'Touchez un article pour l’ajouter, ou scannez son code-barres.',
  discount10: '−10 %',
  freeItem: 'Offert',
  removeLine: 'Retirer',
  subtotal: 'Sous-total',
  discounts: 'Remises',
  taxLabel: 'TVA incluse / estimée',
  totalToPay: 'Total à payer',
  actionsTitle: 'Actions',
  ticketDiscountTitle: 'Remise sur tout le ticket',
  noDiscount: 'Aucune',
  customDiscount: 'Autre %',
  actDiscount: 'Remise',
  actFree: 'Offert',
  actHold: 'En attente',
  actRecall: 'Rappeler',
  actNote: 'Note',
  actQuantity: 'Quantité',
  actReturn: 'Retour',
  actPrint: 'Imprimer',
  pickLineFirst: 'Sélectionnez d’abord une ligne du ticket',
  busyTicketHoldFirst: 'Mettez le ticket en cours en attente ou encaissez-le d’abord',
  ticketHeldToast: 'Ticket mis en attente',
  saleRecordedToast: 'Vente enregistrée',
  paymentTitle: 'Paiement',
  payCash: 'Espèces',
  payCib: 'CIB',
  payOtherMethods: 'Autres modes',
  payTransfer: 'BaridiMob / Virement',
  payWallet: 'Avoir client',
  payCredit: 'Crédit client',
  paySplit: 'Paiement mixte',
  receivedDzd: 'Reçu (DZD)',
  changeDue: 'À rendre',
  exactAmount: 'Exact',
  cibPrompt: 'Paiement par carte sur le terminal CIB, puis validez l’encaissement.',
  chargeCta: (total) => `Encaisser ${total} DZD`,
  sendToKitchenCta: 'Envoyer la commande',
  drawerClosedWarning: 'Tiroir-caisse fermé pour ce poste.',
  openDrawerBtn: 'Ouvrir caisse',
  openingFloatPlaceholder: 'Fond (DZD)',
  heldTicketsTitle: 'Tickets en attente',
  restoreTicket: 'Reprendre',
  discardTicket: 'Supprimer',
  noteModalTitle: 'Note du ticket',
  notePlaceholder: 'Instruction préparation, client ou remarque caisse…',
  saveNote: 'Enregistrer la note',
  qtyModalTitle: 'Quantité de la ligne',
  applyQty: 'Appliquer',
  returnModalTitle: 'Retour & Avoir client',
  returnEmpty: 'Aucune vente éligible à un retour sur cette branche.',
  returnReasonLabel: 'Motif du retour',
  returnDefaultReason: 'Retour client comptoir',
  confirmReturn: 'Valider le retour & réintégrer',
  printModalTitle: 'Aperçu ticket de caisse',
  printNow: 'Imprimer le ticket',
  close: 'Fermer',
  readOnlyBanner: 'Consultation seule · Rôle comptoir sans modification du catalogue',
  addArticle: 'Nouvel article',
  adjustStock: 'Ajuster stock',
  editArticle: 'Modifier',
  deleteArticle: 'Supprimer',
  reorderSectionTitle: 'Articles sous le seuil d’alerte',
  generateReorderPos: 'Générer bons de commande (PO)',
  newPurchaseOrder: 'Nouveau PO',
  newSupplier: 'Nouveau fournisseur',
  receiveBr: 'Réceptionner BR',
  suppliersTabTitle: 'Annuaire fournisseurs',
  poTabTitle: 'Commandes (PO) & Réceptions (BR)',
  pinRequiredTitle: 'Validation gérant requise',
  pinRequiredDesc: 'Saisissez le code PIN superviseur pour autoriser cette opération sensible.',
  allStockStatuses: 'Tous les états',
  stockOkLabel: 'En stock',
  stockLowLabel: 'Stock faible',
  stockOutLabel: 'Rupture',
  stockStatusFilter: 'Disponibilité stock',
  categoryFilterLabel: 'Catégorie',
  branchFilterLabel: 'Branche',
  allBranches: 'Toutes les branches',
  clearSearch: 'Effacer la recherche',
  resetAllFilters: 'Réinitialiser les filtres',
  emptyCatalogTitle: 'Aucun article dans le catalogue',
  emptyCatalogDesc: 'Ajoutez votre premier article ou prestation pour commencer à encaisser.',
  emptyCustomersTitle: 'Aucun client trouvé',
  emptyCustomersDesc: 'Vérifiez le nom ou le numéro, ou sélectionnez le passage libre.',
  emptyPoTitle: 'Aucun bon de commande',
  emptyPoDesc: 'Créez un bon de commande fournisseur pour réapprovisionner le stock.',
  emptySuppliersTitle: 'Aucun fournisseur enregistré',
  emptySuppliersDesc: 'Ajoutez votre premier fournisseur B2B pour gérer les achats.',
  emptyMovementsTitle: 'Aucun mouvement enregistré',
  emptyMovementsDesc: 'Les entrées, sorties et ajustements de stock apparaîtront ici.',
  emptyReturnsTitle: 'Aucun retour disponible',
};

const EN: BoutiqueStrings = {
  boutiqueTitle: 'Shop',
  tabCaisse: 'Register',
  tabCatalogue: 'Catalog & Stock',
  tabSuppliers: 'Suppliers',
  searchPlaceholder: 'Name, SKU, or barcode',
  scanTriggerLabel: 'Scan barcode / QR',
  filterBtn: 'Filters',
  allCategories: 'All',
  resetFilters: 'Clear search',
  noItemsTitle: 'No items found',
  noItemsDesc: 'Try another name or SKU, or change category filters.',
  inStockFmt: (n) => `${n} in stock`,
  lowStockFmt: (n) => `Low · ${n}`,
  outOfStock: 'Out of stock',
  serviceTag: 'Service',
  inspectItem: 'Inspect item',
  ticketTitle: 'Ticket',
  ticketNumberPrefix: '#',
  clearCart: 'Clear',
  walkInTitle: 'Walk-in customer',
  walkInSub: 'Counter guest without profile',
  changeCustomer: 'Change',
  searchCustomerPlaceholder: 'Search customer name or phone…',
  selectCustomerTitle: 'Bind customer to ticket',
  emptyTicketTitle: 'Ticket is empty',
  emptyTicketDesc: 'Tap an item to add it, or scan its barcode.',
  discount10: '−10 %',
  freeItem: 'Comp',
  removeLine: 'Remove',
  subtotal: 'Subtotal',
  discounts: 'Discounts',
  taxLabel: 'Estimated VAT',
  totalToPay: 'Total due',
  actionsTitle: 'Actions',
  ticketDiscountTitle: 'Whole-ticket discount',
  noDiscount: 'None',
  customDiscount: 'Custom %',
  actDiscount: 'Discount',
  actFree: 'Comp line',
  actHold: 'Hold',
  actRecall: 'Recall',
  actNote: 'Note',
  actQuantity: 'Quantity',
  actReturn: 'Return',
  actPrint: 'Print',
  pickLineFirst: 'Select a ticket line first',
  busyTicketHoldFirst: 'Hold or complete the current ticket first',
  ticketHeldToast: 'Ticket placed on hold',
  saleRecordedToast: 'Sale recorded',
  paymentTitle: 'Payment',
  payCash: 'Cash',
  payCib: 'CIB Card',
  payOtherMethods: 'More methods',
  payTransfer: 'BaridiMob / Transfer',
  payWallet: 'Wallet Credit',
  payCredit: 'Customer Credit',
  paySplit: 'Split Payment',
  receivedDzd: 'Tendered (DZD)',
  changeDue: 'Change due',
  exactAmount: 'Exact',
  cibPrompt: 'Charge card on the CIB terminal, then confirm checkout.',
  chargeCta: (total) => `Charge ${total} DZD`,
  sendToKitchenCta: 'Send order',
  drawerClosedWarning: 'Cash drawer session is closed.',
  openDrawerBtn: 'Open drawer',
  openingFloatPlaceholder: 'Float (DZD)',
  heldTicketsTitle: 'Held tickets',
  restoreTicket: 'Resume',
  discardTicket: 'Delete',
  noteModalTitle: 'Ticket note',
  notePlaceholder: 'Preparation instruction, customer note, or receipt comment…',
  saveNote: 'Save note',
  qtyModalTitle: 'Line quantity',
  applyQty: 'Apply',
  returnModalTitle: 'Return & Credit Note',
  returnEmpty: 'No recent completed sales eligible for return.',
  returnReasonLabel: 'Return reason',
  returnDefaultReason: 'Counter customer return',
  confirmReturn: 'Process return & restock',
  printModalTitle: 'Receipt preview',
  printNow: 'Print receipt',
  close: 'Close',
  readOnlyBanner: 'Read-only lookup · Counter role cannot edit catalog',
  addArticle: 'New item',
  adjustStock: 'Adjust stock',
  editArticle: 'Edit',
  deleteArticle: 'Delete',
  reorderSectionTitle: 'Items below reorder level',
  generateReorderPos: 'Generate Purchase Orders (PO)',
  newPurchaseOrder: 'New PO',
  newSupplier: 'New supplier',
  receiveBr: 'Receive GRN (BR)',
  suppliersTabTitle: 'Suppliers directory',
  poTabTitle: 'Purchase Orders (PO) & Receipts (BR)',
  pinRequiredTitle: 'Manager PIN required',
  pinRequiredDesc: 'Enter supervisor PIN to authorize this restricted register action.',
  allStockStatuses: 'All statuses',
  stockOkLabel: 'In stock',
  stockLowLabel: 'Low stock',
  stockOutLabel: 'Out of stock',
  stockStatusFilter: 'Stock status',
  categoryFilterLabel: 'Category',
  branchFilterLabel: 'Branch',
  allBranches: 'All branches',
  clearSearch: 'Clear search',
  resetAllFilters: 'Reset filters',
  emptyCatalogTitle: 'No catalog items yet',
  emptyCatalogDesc: 'Add your first product or service to start ringing up sales.',
  emptyCustomersTitle: 'No matching customers',
  emptyCustomersDesc: 'Check the name or phone number, or use walk-in checkout.',
  emptyPoTitle: 'No purchase orders yet',
  emptyPoDesc: 'Create your first supplier purchase order to restock inventory.',
  emptySuppliersTitle: 'No suppliers yet',
  emptySuppliersDesc: 'Add your first B2B supplier to manage purchasing and GRNs.',
  emptyMovementsTitle: 'No stock movements logged',
  emptyMovementsDesc: 'Sales, receipts, and manual stock adjustments will appear here.',
  emptyReturnsTitle: 'No eligible returns',
};

const AR: BoutiqueStrings = {
  boutiqueTitle: 'المتجر',
  tabCaisse: 'الصندوق',
  tabCatalogue: 'الكتالوج والمخزون',
  tabSuppliers: 'الموردون',
  searchPlaceholder: 'الاسم أو SKU أو الباركود',
  scanTriggerLabel: 'مسح الباركود / QR',
  filterBtn: 'تصفية',
  allCategories: 'الكل',
  resetFilters: 'مسح البحث',
  noItemsTitle: 'لم يتم العثور على أي صنف',
  noItemsDesc: 'جرّب اسماً أو رمزاً آخر، أو غيّر التصنيف.',
  inStockFmt: (n) => `متوفر · ${n}`,
  lowStockFmt: (n) => `منخفض · ${n}`,
  outOfStock: 'نفد',
  serviceTag: 'خدمة',
  inspectItem: 'عرض البطاقة',
  ticketTitle: 'الوصل',
  ticketNumberPrefix: 'رقم',
  clearCart: 'إفراغ',
  walkInTitle: 'زبون عابر',
  walkInSub: 'بيع مباشر دون حساب',
  changeCustomer: 'تغيير',
  searchCustomerPlaceholder: 'ابحث عن زبون أو رقم هاتف…',
  selectCustomerTitle: 'ربط زبون بالوصل',
  emptyTicketTitle: 'الوصل فارغ',
  emptyTicketDesc: 'المس أي صنف لإضافته أو امسح الباركود.',
  discount10: '−10 ٪',
  freeItem: 'مجاني',
  removeLine: 'حذف',
  subtotal: 'المجموع الفرعي',
  discounts: 'التخفيضات',
  taxLabel: 'الضريبة التقديرية',
  totalToPay: 'المستحق للدفع',
  actionsTitle: 'إجراءات',
  ticketDiscountTitle: 'تخفيض على كامل الوصل',
  noDiscount: 'بلا',
  customDiscount: 'نسبة أخرى',
  actDiscount: 'تخفيض',
  actFree: 'مجاني',
  actHold: 'تعليق',
  actRecall: 'استدعاء',
  actNote: 'ملاحظة',
  actQuantity: 'الكمية',
  actReturn: 'استرجاع',
  actPrint: 'طباعة',
  pickLineFirst: 'اختر سطراً من الوصل أولاً',
  busyTicketHoldFirst: 'علّق الوصل الحالي أو أتمم دفعه أولاً',
  ticketHeldToast: 'تم تعليق الوصل',
  saleRecordedToast: 'تم تسجيل البيع',
  paymentTitle: 'الدفع',
  payCash: 'نقداً',
  payCib: 'بطاقة CIB',
  payOtherMethods: 'طرق أخرى',
  payTransfer: 'بريدي موب / تحويل',
  payWallet: 'رصيد الزبون',
  payCredit: 'آجل للزبون',
  paySplit: 'دفع مقسّم',
  receivedDzd: 'المبلغ المستلم (د.ج)',
  changeDue: 'الباقي للزبون',
  exactAmount: 'المبلغ بالضبط',
  cibPrompt: 'أجرِ الدفع عبر جهاز CIB ثم أكّد التحصيل.',
  chargeCta: (total) => `تحصيل ${total} د.ج`,
  sendToKitchenCta: 'إرسال الطلب',
  drawerClosedWarning: 'درج الصندوق مغلق حالياً.',
  openDrawerBtn: 'فتح الصندوق',
  openingFloatPlaceholder: 'الرصيد الافتتاحي',
  heldTicketsTitle: 'الوصولات المعلّقة',
  restoreTicket: 'استئناف',
  discardTicket: 'حذف',
  noteModalTitle: 'ملاحظة الوصل',
  notePlaceholder: 'ملاحظة التحضير أو تعليق يظهر على الوصل…',
  saveNote: 'حفظ الملاحظة',
  qtyModalTitle: 'تعديل الكمية',
  applyQty: 'تطبيق',
  returnModalTitle: 'الاسترجاع والإشعار الدائن',
  returnEmpty: 'لا توجد مبيعات مكتملة مؤهلة للاسترجاع.',
  returnReasonLabel: 'سبب الاسترجاع',
  returnDefaultReason: 'استرجاع من الزبون بالصندوق',
  confirmReturn: 'تأكيد الاسترجاع وإعادة للمخزون',
  printModalTitle: 'معاينة وصل البيع',
  printNow: 'طباعة الوصل',
  close: 'إغلاق',
  readOnlyBanner: 'للقراءة فقط · دور الكاشير لا يعدّل الكتالوج',
  addArticle: 'صنف جديد',
  adjustStock: 'تعديل المخزون',
  editArticle: 'تعديل',
  deleteArticle: 'حذف',
  reorderSectionTitle: 'أصناف بلغت حد التنبيه',
  generateReorderPos: 'إنشاء أوامر شراء (PO)',
  newPurchaseOrder: 'أمر شراء جديد',
  newSupplier: 'مورد جديد',
  receiveBr: 'استلام البضاعة BR',
  suppliersTabTitle: 'دليل الموردين',
  poTabTitle: 'أوامر الشراء والاستلام',
  pinRequiredTitle: 'مطلوب رمز المدير',
  pinRequiredDesc: 'أدخل رمز المشرف للموافقة على هذه العملية الحساسة.',
  allStockStatuses: 'كل الحالات',
  stockOkLabel: 'متوفر',
  stockLowLabel: 'منخفض',
  stockOutLabel: 'نفد',
  stockStatusFilter: 'حالة المخزون',
  categoryFilterLabel: 'التصنيف',
  branchFilterLabel: 'الفرع',
  allBranches: 'كل الفروع',
  clearSearch: 'مسح البحث',
  resetAllFilters: 'إعادة ضبط المرشحات',
  emptyCatalogTitle: 'لا توجد أصناف في الكتالوج',
  emptyCatalogDesc: 'أضف أول منتج أو خدمة للبدء في تسجيل المبيعات.',
  emptyCustomersTitle: 'لم يتم العثور على زبائن',
  emptyCustomersDesc: 'تحقق من الاسم أو الرقم، أو اختر البيع العابر.',
  emptyPoTitle: 'لا توجد أوامر شراء بعد',
  emptyPoDesc: 'أنشئ أول أمر شراء من المورد لتزويد المخزون.',
  emptySuppliersTitle: 'لا يوجد موردون مسجلون',
  emptySuppliersDesc: 'أضف أول مورد لإدارة الطلبيات واستلام البضائع.',
  emptyMovementsTitle: 'لا توجد حركات مخزون',
  emptyMovementsDesc: 'ستظهر هنا حركات البيع والاستلام والتعديلات اليدوية.',
  emptyReturnsTitle: 'لا توجد مبيعات للاسترجاع',
};

export function getBoutiqueStrings(
  language: SupportedLanguage,
  currency = 'DZD'
): BoutiqueStrings {
  const cur = currency || 'DZD';
  const arCur = cur === 'DZD' ? 'د.ج' : cur;
  if (language === 'ar') {
    return {
      ...AR,
      receivedDzd: `المبلغ المستلم (${arCur})`,
      chargeCta: (total) => `تحصيل ${total} ${arCur}`,
    };
  }
  if (language === 'en') {
    return {
      ...EN,
      receivedDzd: `Tendered (${cur})`,
      chargeCta: (total) => `Charge ${total} ${cur}`,
      openingFloatPlaceholder: `Float (${cur})`,
    };
  }
  return {
    ...FR,
    receivedDzd: `Reçu (${cur})`,
    chargeCta: (total) => `Encaisser ${total} ${cur}`,
    openingFloatPlaceholder: `Fond (${cur})`,
  };
}
