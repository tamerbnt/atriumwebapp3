import type {
  BusinessCategory,
  BusinessCategoryConfig,
  BusinessProfileType,
  BusinessTaxRegime,
  DocumentNumberingDomain,
  DocumentNumberingSeries,
  DocumentResetCadence,
  FiscalCalendarConfig,
  FiscalProfile,
  PlatformPrintTemplate,
  PrintTemplateColumnKey,
  PrintTemplateDocType,
  PrintTemplateLegalIdKey,
  PrintTemplatePaperFormat,
  SupportedLanguage,
} from '../types/index';

export interface CategoryGovernanceBlueprint {
  category: BusinessCategory;
  labelEn: string;
  labelFr: string;
  labelAr: string;
  defaultProfileType: BusinessProfileType;
  defaultTaxRegime: BusinessTaxRegime;
  recommendedLegalIds: PrintTemplateLegalIdKey[];
  verticalSeries: Array<{
    docTypeKey: string;
    prefix: string;
    labelEn: string;
    labelFr: string;
    labelAr: string;
    resetCadence?: DocumentResetCadence;
  }>;
  verticalTemplates: Array<{
    docTypeKey: string;
    docType: PrintTemplateDocType;
    paperFormat: PrintTemplatePaperFormat;
    nameEn: string;
    nameFr: string;
    nameAr: string;
    showRetenueGarantie?: boolean;
  }>;
  attachmentEntities: Array<{
    entityType: string;
    labelEn: string;
    labelFr: string;
    labelAr: string;
  }>;
}

export const CATEGORY_GOVERNANCE_BLUEPRINTS: Record<BusinessCategory, CategoryGovernanceBlueprint> = {
  membership_session: {
    category: 'membership_session',
    labelEn: 'Gym & Fitness',
    labelFr: 'Salle de Sport & Fitness',
    labelAr: 'قاعة رياضة ولياقة',
    defaultProfileType: 'entreprise',
    defaultTaxRegime: 'reel',
    recommendedLegalIds: ['rc', 'nif', 'nis', 'ai', 'license', 'ccp'],
    verticalSeries: [
      { docTypeKey: 'gym_adhesion', prefix: 'ADH', labelEn: 'Membership Contract', labelFr: "Contrat d'adhésion", labelAr: 'عقد انخراط' },
      { docTypeKey: 'gym_card', prefix: 'MEM', labelEn: 'Member Badge / Card', labelFr: 'Badge / Carte membre', labelAr: 'بطاقة عضو' },
      { docTypeKey: 'gym_session', prefix: 'SES', labelEn: 'Coaching Session Slip', labelFr: 'Bon de séance coaching', labelAr: 'وصل حصة تدريب' },
    ],
    verticalTemplates: [
      { docTypeKey: 'gym_adhesion', docType: 'service_attestation', paperFormat: 'a4', nameEn: 'Membership Contract & Waiver', nameFr: "Contrat d'adhésion & Règlement", nameAr: 'عقد الانخراط والالتزام' },
    ],
    attachmentEntities: [
      { entityType: 'member', labelEn: 'Member File / Medical Cert', labelFr: 'Dossier adhérent / Certificat médical', labelAr: 'ملف المنخرط / شهادة طبية' },
    ],
  },
  appointment_service: {
    category: 'appointment_service',
    labelEn: 'Salon & Beauty',
    labelFr: 'Salon de Coiffure & Esthétique',
    labelAr: 'صالون حلاقة وتجميل',
    defaultProfileType: 'auto_entrepreneur',
    defaultTaxRegime: 'ifu',
    recommendedLegalIds: ['ifu', 'nin', 'license', 'rc', 'ccp'],
    verticalSeries: [
      { docTypeKey: 'salon_rdv', prefix: 'RDV', labelEn: 'Appointment Slip', labelFr: 'Bon de rendez-vous', labelAr: 'وصل موعد' },
      { docTypeKey: 'salon_cure', prefix: 'CUR', labelEn: 'Care Package / Cure', labelFr: 'Forfait / Cure soin', labelAr: 'باقة عناية' },
    ],
    verticalTemplates: [
      { docTypeKey: 'salon_consent', docType: 'service_attestation', paperFormat: 'a4', nameEn: 'Client Care Consent Sheet', nameFr: 'Fiche consentement & protocole soin', nameAr: 'استمارة موافقة العناية' },
    ],
    attachmentEntities: [
      { entityType: 'appointment', labelEn: 'Consent & Before/After Photos', labelFr: 'Consentement & Photos avant/après', labelAr: 'استمارة الموافقة وصور العناية' },
    ],
  },
  pos_inventory: {
    category: 'pos_inventory',
    labelEn: 'POS & Retail',
    labelFr: 'Boutique & Point de Vente',
    labelAr: 'متجر ونقطة بيع',
    defaultProfileType: 'entreprise',
    defaultTaxRegime: 'reel',
    recommendedLegalIds: ['rc', 'nif', 'nis', 'ai', 'capital', 'rib'],
    verticalSeries: [
      { docTypeKey: 'pos_ticket', prefix: 'TK', labelEn: 'POS Receipt Ticket', labelFr: 'Ticket de caisse', labelAr: 'تذكرة صندوق', resetCadence: 'monthly' },
      { docTypeKey: 'pos_z_report', prefix: 'ZR', labelEn: 'Z-Report Closure', labelFr: 'Clôture Z Caisse', labelAr: 'تقرير إغلاق الصندوق Z' },
      { docTypeKey: 'pos_optical', prefix: 'OPT', labelEn: 'Optical / Order Slip', labelFr: 'Carnet optique / Commande', labelAr: 'طلبية نظارات / تجهيز' },
    ],
    verticalTemplates: [
      { docTypeKey: 'pos_ticket', docType: 'receipt', paperFormat: '80mm', nameEn: '80mm Thermal POS Ticket', nameFr: 'Ticket thermique 80mm', nameAr: 'وصل حراري 80 مم' },
    ],
    attachmentEntities: [
      { entityType: 'pos_sale', labelEn: 'Receipt / Prescription / Transfer Proof', labelFr: 'Justificatif caisse / Ordonnance optique', labelAr: 'مستند البيع / وصفة طبية' },
    ],
  },
  project_milestone: {
    category: 'project_milestone',
    labelEn: 'Projects & Agency',
    labelFr: 'Agence & Projets',
    labelAr: 'وكالة ومشاريع',
    defaultProfileType: 'entreprise',
    defaultTaxRegime: 'reel',
    recommendedLegalIds: ['rc', 'nif', 'nis', 'ai', 'capital', 'rib'],
    verticalSeries: [
      { docTypeKey: 'pm_project', prefix: 'PRJ', labelEn: 'Project Charter', labelFr: 'Dossier projet', labelAr: 'ملف مشروع' },
      { docTypeKey: 'pm_bat', prefix: 'BAT', labelEn: 'BAT / Deliverable Sign-off', labelFr: 'Bon à tirer / PV Recette', labelAr: 'إشعار تسليم واعتماد' },
      { docTypeKey: 'pm_ndf', prefix: 'NDF', labelEn: 'Expense Claim', labelFr: 'Note de frais mission', labelAr: 'مذكرة مصاريف مهمة' },
      { docTypeKey: 'pm_payroll_batch', prefix: 'PAY', labelEn: 'Field Payroll Batch', labelFr: 'Lot de paie terrain', labelAr: 'دفعة رواتب ميدانية' },
    ],
    verticalTemplates: [
      { docTypeKey: 'pm_bat', docType: 'service_attestation', paperFormat: 'a4', nameEn: 'Deliverable Acceptance (PV / BAT)', nameFr: 'PV de recette & Bon à tirer', nameAr: 'محضر استلام واعتماد' },
      { docTypeKey: 'pm_ndf', docType: 'receipt', paperFormat: 'a4', nameEn: 'Mission Expense & CCP Slip', nameFr: 'Note de frais & Bordereau CCP', nameAr: 'مذكرة مصاريف ووصل CCP' },
    ],
    attachmentEntities: [
      { entityType: 'pm_project', labelEn: 'BAT Deliverable / Brief / Signed PV', labelFr: 'Livrable BAT / Cahier des charges', labelAr: 'ملفات التسليم والعقد' },
    ],
  },
  rental_booking: {
    category: 'rental_booking',
    labelEn: 'Rentals & Venues',
    labelFr: 'Location & Espaces',
    labelAr: 'كراء وتأجير الفضاءات',
    defaultProfileType: 'entreprise',
    defaultTaxRegime: 'reel',
    recommendedLegalIds: ['rc', 'nif', 'nis', 'ai', 'license', 'rib'],
    verticalSeries: [
      { docTypeKey: 'rental_contract', prefix: 'LOC', labelEn: 'Rental Contract', labelFr: 'Contrat de location', labelAr: 'عقد كراء' },
      { docTypeKey: 'rental_inspection', prefix: 'EDL', labelEn: 'Condition Inspection', labelFr: 'État des lieux', labelAr: 'معاينة الحالة' },
      { docTypeKey: 'rental_deposit', prefix: 'CAU', labelEn: 'Security Deposit Voucher', labelFr: 'Reçu de caution', labelAr: 'وصل ضمان' },
    ],
    verticalTemplates: [
      { docTypeKey: 'rental_contract', docType: 'service_attestation', paperFormat: 'a4', nameEn: 'Rental Agreement & Inventory', nameFr: 'Contrat de location & État des lieux', nameAr: 'عقد الكراء وجرد الحالة' },
      { docTypeKey: 'rental_deposit', docType: 'receipt', paperFormat: 'a4', nameEn: 'Security Deposit Voucher', nameFr: 'Reçu de caution', nameAr: 'وصل ضمان' },
    ],
    attachmentEntities: [
      { entityType: 'rental_booking', labelEn: 'Renter ID / Signed Contract / Photos', labelFr: 'Pièce ID / Contrat signé / Photos', labelAr: 'بطاقة الهوية / العقد / صور المعاينة' },
    ],
  },
  education_cohort: {
    category: 'education_cohort',
    labelEn: 'Education & Training',
    labelFr: 'École & Formation',
    labelAr: 'مدرسة ومعهد تكوين',
    defaultProfileType: 'entreprise',
    defaultTaxRegime: 'exonere',
    recommendedLegalIds: ['rc', 'nif', 'ai', 'license', 'ccp', 'rib'],
    verticalSeries: [
      { docTypeKey: 'edu_enroll', prefix: 'INS', labelEn: 'Student Enrollment', labelFr: "Dossier d'inscription", labelAr: 'ملف تسجيل' },
      { docTypeKey: 'edu_cert', prefix: 'CERT', labelEn: 'Training Certificate', labelFr: 'Attestation / Certificat', labelAr: 'شهادة تكوين' },
      { docTypeKey: 'edu_tuition', prefix: 'SCO', labelEn: 'Tuition Payment Receipt', labelFr: 'Reçu frais de scolarité', labelAr: 'وصل دفع الرسوم' },
    ],
    verticalTemplates: [
      { docTypeKey: 'edu_cert', docType: 'service_attestation', paperFormat: 'a4', nameEn: 'Official Training Certificate', nameFr: 'Attestation officielle de formation', nameAr: 'شهادة تكوين رسمية' },
      { docTypeKey: 'edu_enroll', docType: 'service_attestation', paperFormat: 'a4', nameEn: 'Student Enrollment Dossier', nameFr: "Attestation d'inscription scolaire", nameAr: 'وثيقة تسجيل الطالب' },
      { docTypeKey: 'edu_tuition', docType: 'receipt', paperFormat: 'a4', nameEn: 'Tuition Payment Receipt', nameFr: 'Reçu frais de scolarité', nameAr: 'وصل دفع الرسوم الدراسية' },
    ],
    attachmentEntities: [
      { entityType: 'edu_student', labelEn: 'Student ID / Diploma / Convention', labelFr: 'Dossier étudiant / Diplôme / Convention', labelAr: 'ملف الطالب / الشهادة / الاتفاقية' },
    ],
  },
  freelance_solo: {
    category: 'freelance_solo',
    labelEn: 'Freelance & Solo',
    labelFr: 'Freelance & Indépendant',
    labelAr: 'عمل حر ومستقل',
    defaultProfileType: 'auto_entrepreneur',
    defaultTaxRegime: 'ifu',
    recommendedLegalIds: ['ifu', 'nin', 'license', 'ccp', 'rib'],
    verticalSeries: [
      { docTypeKey: 'free_proposal', prefix: 'PROP', labelEn: 'Commercial Proposal', labelFr: 'Proposition commerciale', labelAr: 'عرض تجاري' },
      { docTypeKey: 'free_contract', prefix: 'CTR', labelEn: 'Service Contract', labelFr: 'Contrat de prestation', labelAr: 'عقد خدمات' },
      { docTypeKey: 'free_fee_note', prefix: 'HON', labelEn: 'Fee Note / Invoice', labelFr: "Note d'honoraires", labelAr: 'مذكرة أتعاب' },
    ],
    verticalTemplates: [
      { docTypeKey: 'free_fee_note', docType: 'invoice', paperFormat: 'a4', nameEn: 'Freelance Fee Note (IFU Ready)', nameFr: "Note d'honoraires (Régime IFU)", nameAr: 'مذكرة أتعاب (النظام الجزافي)' },
    ],
    attachmentEntities: [
      { entityType: 'freelance_project', labelEn: 'Signed Contract / Brief / Wire Proof', labelFr: 'Contrat signé / Cahier des charges', labelAr: 'العقد الموقع / وصل التحويل' },
    ],
  },
  trading_commercial: {
    category: 'trading_commercial',
    labelEn: 'Trading & Wholesale',
    labelFr: 'Négoce & Distribution Gros',
    labelAr: 'تجارة الجملة والتوزيع',
    defaultProfileType: 'entreprise',
    defaultTaxRegime: 'reel',
    recommendedLegalIds: ['rc', 'nif', 'nis', 'ai', 'capital', 'immatriculation', 'rib'],
    verticalSeries: [
      { docTypeKey: 'trading_proforma', prefix: 'PF', labelEn: 'Proforma Invoice', labelFr: 'Facture proforma', labelAr: 'فاتورة شكلية' },
      { docTypeKey: 'trading_bl_gros', prefix: 'BLG', labelEn: 'Wholesale Dispatch Note', labelFr: 'Bon de livraison gros', labelAr: 'وصل تسليم بالجملة' },
      { docTypeKey: 'delivery_round', prefix: 'TRN', labelEn: 'Delivery Round Manifest', labelFr: 'Tournée de livraison', labelAr: 'جولة توصيل' },
    ],
    verticalTemplates: [
      { docTypeKey: 'trading_proforma', docType: 'quote', paperFormat: 'a4', nameEn: 'B2B Proforma Invoice', nameFr: 'Facture Proforma B2B', nameAr: 'فاتورة شكلية للمعاملات' },
    ],
    attachmentEntities: [
      { entityType: 'commercial_doc', labelEn: 'Signed BL / Customs / Supplier Scan', labelFr: 'BL émargé / Douane / Facture fournisseur', labelAr: 'وصل استلام موقع / وثائق الجمارك' },
    ],
  },
  medical_clinic: {
    category: 'medical_clinic',
    labelEn: 'Medical Clinic',
    labelFr: 'Cabinet Médical & Santé',
    labelAr: 'عيادة طبية وصحية',
    defaultProfileType: 'profession_liberale',
    defaultTaxRegime: 'exonere',
    recommendedLegalIds: ['license', 'nif', 'ai', 'nin', 'ccp'],
    verticalSeries: [
      { docTypeKey: 'med_patient', prefix: 'PAT', labelEn: 'Patient Record', labelFr: 'Dossier patient', labelAr: 'ملف مريض' },
      { docTypeKey: 'med_consult', prefix: 'CONS', labelEn: 'Medical Consultation', labelFr: 'Consultation médicale', labelAr: 'فحص طبي' },
      { docTypeKey: 'med_ordonnance', prefix: 'ORD', labelEn: 'Prescription (Ordonnance)', labelFr: 'Ordonnance médicale', labelAr: 'وصفة طبية' },
      { docTypeKey: 'med_certificat', prefix: 'CMED', labelEn: 'Medical Certificate', labelFr: 'Certificat médical', labelAr: 'شهادة طبية' },
    ],
    verticalTemplates: [
      { docTypeKey: 'med_ordonnance', docType: 'vertical_doc', paperFormat: 'a5', nameEn: 'Clinic Ordonnance Header', nameFr: 'Ordonnance médicale cabinet', nameAr: 'نموذج وصفة طبية' },
      { docTypeKey: 'med_certificat', docType: 'service_attestation', paperFormat: 'a4', nameEn: 'Medical Certificate', nameFr: 'Certificat médical officiel', nameAr: 'نموذج شهادة طبية' },
      { docTypeKey: 'med_consult', docType: 'receipt', paperFormat: 'a4', nameEn: 'Medical Consultation Slip', nameFr: 'Fiche & reçu de consultation', nameAr: 'وصل الفحص الطبي' },
    ],
    attachmentEntities: [
      { entityType: 'medical_patient', labelEn: 'Lab Results / Imaging / Referral', labelFr: 'Analyses labo / Imagerie / Compte-rendu', labelAr: 'نتائج التحاليل والأشعة' },
    ],
  },
  auto_garage: {
    category: 'auto_garage',
    labelEn: 'Auto Garage',
    labelFr: 'Garage Automobile & Flottes',
    labelAr: 'ورشة ميكانيك وسيارات',
    defaultProfileType: 'entreprise',
    defaultTaxRegime: 'reel',
    recommendedLegalIds: ['rc', 'nif', 'nis', 'ai', 'license', 'rib'],
    verticalSeries: [
      { docTypeKey: 'gar_or', prefix: 'OR', labelEn: 'Repair Order (OR)', labelFr: 'Ordre de réparation (OR)', labelAr: 'أمر إصلاح' },
      { docTypeKey: 'gar_devis', prefix: 'DVS', labelEn: 'Insurance / Repair Quote', labelFr: 'Devis sinistre / réparation', labelAr: 'كشف تقديري للأضرار' },
      { docTypeKey: 'gar_po', prefix: 'BC-GAR', labelEn: 'Parts Purchase Order', labelFr: 'Commande pièces atelier', labelAr: 'طلبية قطع غيار' },
    ],
    verticalTemplates: [
      { docTypeKey: 'gar_or', docType: 'vertical_doc', paperFormat: 'a4', nameEn: 'Workshop Repair Order (OR)', nameFr: 'Ordre de réparation atelier', nameAr: 'ورقة أمر الإصلاح' },
    ],
    attachmentEntities: [
      { entityType: 'garage_order', labelEn: 'Registration Card / Damage Photos', labelFr: 'Carte grise / Constat / Photos sinistre', labelAr: 'البطاقة الرمادية وصور السيارة' },
    ],
  },
  real_estate: {
    category: 'real_estate',
    labelEn: 'Real Estate Agency',
    labelFr: 'Agence Immobilière',
    labelAr: 'وكالة عقارية',
    defaultProfileType: 'profession_liberale',
    defaultTaxRegime: 'reel',
    recommendedLegalIds: ['rc', 'nif', 'ai', 'license', 'ccp', 'rib'],
    verticalSeries: [
      { docTypeKey: 're_mandat', prefix: 'MND', labelEn: 'Brokerage Mandate', labelFr: 'Mandat immobilier', labelAr: 'تفويض عقاري' },
      { docTypeKey: 're_bail', prefix: 'BAIL', labelEn: 'Lease Contract', labelFr: 'Contrat de bail', labelAr: 'عقد إيجار' },
      { docTypeKey: 're_quittance', prefix: 'QTC', labelEn: 'Rent Receipt (Quittance)', labelFr: 'Quittance de loyer', labelAr: 'وصل إيجار' },
      { docTypeKey: 're_visite', prefix: 'BV', labelEn: 'Visit Voucher (Bon de visite)', labelFr: 'Bon de visite', labelAr: 'وصل زيارة عقار' },
    ],
    verticalTemplates: [
      { docTypeKey: 're_quittance', docType: 'receipt', paperFormat: 'a4', nameEn: 'Official Rent Quittance', nameFr: 'Quittance de loyer officielle', nameAr: 'وصل إيجار رسمي' },
      { docTypeKey: 're_mandat', docType: 'service_attestation', paperFormat: 'a4', nameEn: 'Agency Brokerage Mandate', nameFr: 'Mandat de vente / gestion', nameAr: 'تفويض وساطة عقارية' },
    ],
    attachmentEntities: [
      { entityType: 'real_estate_property', labelEn: 'Title Deed / Lease / Tenant ID', labelFr: 'Livret foncier / Bail signé / Dossier locataire', labelAr: 'عقد الملكية / الإيجار / ملف المستأجر' },
    ],
  },
  manufacturing_production: {
    category: 'manufacturing_production',
    labelEn: 'Manufacturing & Production',
    labelFr: 'Atelier & Production Industrielle',
    labelAr: 'تصنيع وإنتاج صناعي',
    defaultProfileType: 'entreprise',
    defaultTaxRegime: 'reel',
    recommendedLegalIds: ['rc', 'nif', 'nis', 'ai', 'capital', 'immatriculation', 'rib'],
    verticalSeries: [
      { docTypeKey: 'mfg_of', prefix: 'OF', labelEn: 'Manufacturing Order', labelFr: 'Ordre de fabrication (OF)', labelAr: 'أمر تصنيع' },
      { docTypeKey: 'mfg_lot', prefix: 'LOT', labelEn: 'Production Batch Lot', labelFr: 'Lot de traçabilité', labelAr: 'دفعة إنتاج' },
      { docTypeKey: 'mfg_bsm', prefix: 'BSM', labelEn: 'Material Issue Voucher', labelFr: 'Bon de sortie matière', labelAr: 'وصل إخراج مواد أولية' },
      { docTypeKey: 'mfg_qc', prefix: 'QC', labelEn: 'QC Inspection Report', labelFr: 'Fiche contrôle qualité (QC)', labelAr: 'تقرير مراقبة الجودة' },
    ],
    verticalTemplates: [
      { docTypeKey: 'mfg_of', docType: 'vertical_doc', paperFormat: 'a4', nameEn: 'Workshop Production Sheet', nameFr: 'Fiche de fabrication atelier', nameAr: 'بطاقة تصنيع الورشة' },
      { docTypeKey: 'mfg_qc', docType: 'service_attestation', paperFormat: 'a4', nameEn: 'QC Inspection Certificate', nameFr: 'Fiche contrôle qualité (QC)', nameAr: 'شهادة مراقبة الجودة' },
    ],
    attachmentEntities: [
      { entityType: 'mfg_order', labelEn: 'BOM Spec / Material Cert / QC Photo', labelFr: 'Fiche technique / Certificat matière / Photos NC', labelAr: 'البطاقة التقنية وشهادة المطابقة' },
    ],
  },
  legal_accounting: {
    category: 'legal_accounting',
    labelEn: 'Legal & Accounting',
    labelFr: 'Cabinet Juridique, Notaire & Comptable',
    labelAr: 'مكتب محاماة وتوثيق ومحاسبة',
    defaultProfileType: 'profession_liberale',
    defaultTaxRegime: 'reel',
    recommendedLegalIds: ['license', 'nif', 'ai', 'nin', 'ccp', 'rib'],
    verticalSeries: [
      { docTypeKey: 'legal_matter', prefix: 'DOS', labelEn: 'Legal Matter / Case', labelFr: 'Dossier / Affaire', labelAr: 'ملف قضية' },
      { docTypeKey: 'legal_deed', prefix: 'ACT', labelEn: 'Notarized Deed / Minute', labelFr: 'Acte notarié / Minute', labelAr: 'عقد توثيقي' },
      { docTypeKey: 'legal_escrow', prefix: 'SEQ', labelEn: 'Escrow / CARPA Receipt', labelFr: 'Reçu séquestre / CARPA', labelAr: 'وصل أمانة / حجز' },
    ],
    verticalTemplates: [
      { docTypeKey: 'legal_escrow', docType: 'receipt', paperFormat: 'a4', nameEn: 'Escrow & Fee Receipt', nameFr: 'Reçu séquestre & honoraires', nameAr: 'وصل أتعاب وأمانات' },
      { docTypeKey: 'legal_deed', docType: 'vertical_doc', paperFormat: 'a4', nameEn: 'Notarized Deed / Matter Sheet', nameFr: 'Acte notarié / Fiche dossier', nameAr: 'عقد توثيقي / بطاقة ملف' },
    ],
    attachmentEntities: [
      { entityType: 'legal_matter', labelEn: 'Pleadings / Deeds / Court Orders', labelFr: 'Pièces procédure / Actes / Jugements', labelAr: 'مذكرات وعقود وأحكام قضائية' },
    ],
  },
  logistics_delivery: {
    category: 'logistics_delivery',
    labelEn: 'Logistics & Delivery',
    labelFr: 'Logistique, Livraison & Fret',
    labelAr: 'لوجستيك ونقل وتوصيل',
    defaultProfileType: 'entreprise',
    defaultTaxRegime: 'reel',
    recommendedLegalIds: ['rc', 'nif', 'nis', 'ai', 'license', 'rib'],
    verticalSeries: [
      { docTypeKey: 'log_parcel', prefix: 'ATR', labelEn: 'Waybill / Parcel AWB', labelFr: 'Bordereau colis (AWB)', labelAr: 'بوليصة شحن طرد' },
      { docTypeKey: 'log_manifest', prefix: 'MAN', labelEn: 'Route Transport Manifest', labelFr: 'Manifeste de transport', labelAr: 'كشف رحلة التوصيل' },
      { docTypeKey: 'log_discharge', prefix: 'DCH', labelEn: 'Courier Cash Discharge', labelFr: 'Décharge espèces livreur', labelAr: 'إبراء ذمة موزع' },
      { docTypeKey: 'log_cod', prefix: 'COD', labelEn: 'COD Remittance Batch', labelFr: 'Bordereau virement COD', labelAr: 'كشف تحويل مستحقات COD' },
      { docTypeKey: 'log_bag', prefix: 'SAC', labelEn: 'Hub Bag Seal', labelFr: 'Sac de tri hub', labelAr: 'كيس فرز الشحنات' },
      { docTypeKey: 'log_driver_pay', prefix: 'LPAY', labelEn: 'Driver Payout Slip', labelFr: 'Bordereau paie chauffeur', labelAr: 'كشف مستحقات السائق' },
      { docTypeKey: 'log_waybill', prefix: 'FRT', labelEn: 'Freight Waybill', labelFr: 'Lettre de voiture fret', labelAr: 'بوليصة شحن البضائع' },
      { docTypeKey: 'log_customs', prefix: 'D10', labelEn: 'Customs D10 Dossier', labelFr: 'Dossier douane D10', labelAr: 'ملف جمركي D10' },
      { docTypeKey: 'log_towing', prefix: 'TOW', labelEn: 'Towing Dispatch', labelFr: 'Intervention dépannage', labelAr: 'تدخل القطر' },
    ],
    verticalTemplates: [
      { docTypeKey: 'log_manifest', docType: 'delivery_note', paperFormat: 'a4', nameEn: 'Carrier Route Manifest', nameFr: 'Manifeste routier transport', nameAr: 'بيان حمولة ونقل' },
      { docTypeKey: 'log_parcel', docType: 'vertical_doc', paperFormat: 'label', nameEn: 'Thermal Parcel Waybill 100x150', nameFr: 'Étiquette colis 100x150', nameAr: 'ملصق شحن 100×150' },
      { docTypeKey: 'log_cod', docType: 'receipt', paperFormat: 'a4', nameEn: 'COD Remittance Statement', nameFr: 'Bordereau virement COD', nameAr: 'كشف تحويل مستحقات COD' },
    ],
    attachmentEntities: [
      { entityType: 'logistics_shipment', labelEn: 'POD Photo / SFP01 / Signed Manifest', labelFr: 'Preuve livraison (POD) / SFP01 / Manifeste', labelAr: 'إثبات التسليم وكشف البريد' },
    ],
  },
  construction_contractor: {
    category: 'construction_contractor',
    labelEn: 'Construction & BTP',
    labelFr: 'Entreprise BTP & Chantiers',
    labelAr: 'مقاولات وبناء وأشغال عمومية',
    defaultProfileType: 'entreprise',
    defaultTaxRegime: 'reel',
    recommendedLegalIds: ['rc', 'nif', 'nis', 'ai', 'capital', 'license', 'rib'],
    verticalSeries: [
      { docTypeKey: 'btp_project', prefix: 'CH', labelEn: 'Construction Site', labelFr: 'Dossier chantier', labelAr: 'ملف ورشة بناء' },
      { docTypeKey: 'btp_dgp', prefix: 'DGP', labelEn: 'Progress Billing (Décompte)', labelFr: 'Décompte provisoire (DGP)', labelAr: 'كشف أشغال مرحلي' },
      { docTypeKey: 'btp_ods', prefix: 'ODS', labelEn: 'Service Order (ODS)', labelFr: 'Ordre de service (ODS)', labelAr: 'أمر بالخدمة' },
      { docTypeKey: 'btp_att', prefix: 'ATT', labelEn: 'Site Measurement Sheet', labelFr: 'Attachement contradictoire', labelAr: 'كشف قياس حضوري' },
      { docTypeKey: 'btp_tender', prefix: 'AO', labelEn: 'Tender Submission (AO)', labelFr: "Soumission Appel d'Offres", labelAr: 'ملف مناقصة' },
      { docTypeKey: 'btp_quick_quote', prefix: 'DEV', labelEn: 'Quick Site Quote', labelFr: 'Devis estimatif chantier', labelAr: 'عرض سعر ورشة' },
      { docTypeKey: 'btp_avenant', prefix: 'AVN', labelEn: 'Contract Amendment', labelFr: 'Avenant marché BTP', labelAr: 'ملحق عقد الأشغال' },
      { docTypeKey: 'btp_guarantee', prefix: 'CAUT', labelEn: 'Bank Guarantee Slip', labelFr: 'Caution bancaire marché', labelAr: 'كفالة بنكية' },
      { docTypeKey: 'btp_req', prefix: 'BSM', labelEn: 'Site Material Requisition', labelFr: 'Bon sortie matériaux chantier', labelAr: 'طلب مواد ورشة' },
      { docTypeKey: 'btp_sub_stmt', prefix: 'SST', labelEn: 'Subcontractor Statement', labelFr: 'Situation sous-traitant', labelAr: 'كشف مقاول فرعي' },
    ],
    verticalTemplates: [
      { docTypeKey: 'btp_dgp', docType: 'invoice', paperFormat: 'a4', nameEn: 'BTP Situation / Décompte (DGP)', nameFr: 'Situation de travaux & Décompte DGP', nameAr: 'وضعية الأشغال وكشف الحساب', showRetenueGarantie: true },
      { docTypeKey: 'btp_ods', docType: 'service_attestation', paperFormat: 'a4', nameEn: 'Service Order (ODS)', nameFr: 'Ordre de service chantier (ODS)', nameAr: 'أمر بالخدمة (ODS)' },
    ],
    attachmentEntities: [
      { entityType: 'btp_project', labelEn: 'Blueprints / Signed Attachements / CACOBATPH', labelFr: 'Plans DQE / Attachements / Dossier CACOBATPH', labelAr: 'المخططات وكشوف القياس وملف كاكوبات' },
    ],
  },
  agriculture_farming: {
    category: 'agriculture_farming',
    labelEn: 'Agriculture & Farming',
    labelFr: 'Exploitation Agricole & Élevage',
    labelAr: 'مستثمرة فلاحية وتربية المواشي',
    defaultProfileType: 'exploitation_agricole',
    defaultTaxRegime: 'exonere',
    recommendedLegalIds: ['license', 'ifu', 'nin', 'ccp'],
    verticalSeries: [
      { docTypeKey: 'agri_cycle', prefix: 'CYC', labelEn: 'Crop Cycle', labelFr: 'Cycle cultural', labelAr: 'موسم فلاحي' },
      { docTypeKey: 'agri_weigh', prefix: 'PES', labelEn: 'Weighbridge Ticket', labelFr: 'Bon de pesée pont-bascule', labelAr: 'وصل وزن الميزان' },
      { docTypeKey: 'agri_onil', prefix: 'ONIL', labelEn: 'ONIL Dairy Bordereau', labelFr: 'Bordereau collecte lait ONIL', labelAr: 'كشف جمع الحليب ONIL' },
      { docTypeKey: 'agri_trt', prefix: 'TRT', labelEn: 'Treatment Log', labelFr: 'Fiche traitement phyto/véto', labelAr: 'سجل المعالجة الفلاحية' },
      { docTypeKey: 'agri_irrigation', prefix: 'IRR', labelEn: 'Irrigation Schedule', labelFr: 'Tour d’eau / Irrigation', labelAr: 'جدول السقي والري' },
    ],
    verticalTemplates: [
      { docTypeKey: 'agri_onil', docType: 'vertical_doc', paperFormat: 'a4', nameEn: 'ONIL Milk Collection Slip', nameFr: 'Bordereau collecte laitière ONIL', nameAr: 'كشف تسليم الحليب ONIL' },
      { docTypeKey: 'agri_weigh', docType: 'receipt', paperFormat: 'a4', nameEn: 'Weighbridge Harvest Ticket', nameFr: 'Ticket pont-bascule récolte', nameAr: 'وصل وزن المحصول' },
    ],
    attachmentEntities: [
      { entityType: 'agri_parcel', labelEn: 'Fellah Card / ANRH Permit / Weigh Slip', labelFr: 'Carte Fellah / Concession ANRH / Analyses sol', labelAr: 'بطاقة الفلاح ورخصة ANRH والتحاليل' },
    ],
  },
};

export interface CoreSeriesBlueprint {
  docTypeKey: string;
  domain: DocumentNumberingDomain;
  prefix: string;
  labelEn: string;
  labelFr: string;
  labelAr: string;
  resetCadence: DocumentResetCadence;
}

// 28 Core Commercial, Purchasing, Treasury, Stock & Expense Series
export const CORE_NUMBERING_SERIES_BLUEPRINTS: CoreSeriesBlueprint[] = [
  // Sales (6)
  { docTypeKey: 'devis', domain: 'sales', prefix: 'D', labelEn: 'Quote (Devis)', labelFr: 'Devis', labelAr: 'عرض سعر', resetCadence: 'annual' },
  { docTypeKey: 'facture', domain: 'sales', prefix: 'F', labelEn: 'Sales Invoice', labelFr: 'Facture', labelAr: 'فاتورة بيع', resetCadence: 'annual' },
  { docTypeKey: 'bl', domain: 'sales', prefix: 'BL', labelEn: 'Delivery Note', labelFr: 'Bon de livraison', labelAr: 'وصل تسليم', resetCadence: 'annual' },
  { docTypeKey: 'avoir', domain: 'sales', prefix: 'A', labelEn: 'Credit Note', labelFr: "Facture d'avoir", labelAr: 'إشعار دائن', resetCadence: 'annual' },
  { docTypeKey: 'retour', domain: 'sales', prefix: 'BR', labelEn: 'Sales Return Note', labelFr: 'Bon de retour', labelAr: 'وصل إرجاع', resetCadence: 'annual' },
  { docTypeKey: 'attestation_service', domain: 'sales', prefix: 'AT', labelEn: 'Service Attestation', labelFr: 'Attestation de service', labelAr: 'شهادة أداء خدمة', resetCadence: 'annual' },
  // Purchases (6)
  { docTypeKey: 'demande_achat', domain: 'purchases', prefix: 'DA', labelEn: 'Purchase Requisition', labelFr: "Demande d'achat", labelAr: 'طلب شراء داخلي', resetCadence: 'annual' },
  { docTypeKey: 'commande', domain: 'purchases', prefix: 'BC', labelEn: 'Purchase Order', labelFr: 'Bon de commande', labelAr: 'طلبية شراء', resetCadence: 'annual' },
  { docTypeKey: 'reception', domain: 'purchases', prefix: 'REC', labelEn: 'Goods Receipt', labelFr: 'Bon de réception', labelAr: 'وصل استلام', resetCadence: 'annual' },
  { docTypeKey: 'facture_fournisseur', domain: 'purchases', prefix: 'VI', labelEn: 'Supplier Invoice', labelFr: 'Facture fournisseur', labelAr: 'فاتورة مورد', resetCadence: 'annual' },
  { docTypeKey: 'retour_fournisseur', domain: 'purchases', prefix: 'RS', labelEn: 'Supplier Return', labelFr: 'Retour fournisseur', labelAr: 'إرجاع للمورد', resetCadence: 'annual' },
  { docTypeKey: 'avoir_fournisseur', domain: 'purchases', prefix: 'CR', labelEn: 'Supplier Credit Note', labelFr: 'Avoir fournisseur', labelAr: 'إشعار دائن مورد', resetCadence: 'annual' },
  // Treasury (12)
  { docTypeKey: 'compte_bancaire', domain: 'treasury', prefix: 'BA', labelEn: 'Bank Account Ref', labelFr: 'Compte bancaire', labelAr: 'حساب بنكي', resetCadence: 'annual' },
  { docTypeKey: 'plan_comptable', domain: 'treasury', prefix: 'COA', labelEn: 'Chart Account Ref', labelFr: 'Plan comptable', labelAr: 'حساب محاسبي', resetCadence: 'annual' },
  { docTypeKey: 'chequier', domain: 'treasury', prefix: 'CB', labelEn: 'Chequebook', labelFr: 'Chéquier', labelAr: 'دفتر شيكات', resetCadence: 'annual' },
  { docTypeKey: 'cheque_recu', domain: 'treasury', prefix: 'INCCHQ', labelEn: 'Incoming Cheque', labelFr: 'Chèque reçu', labelAr: 'شيك مستلم', resetCadence: 'annual' },
  { docTypeKey: 'cheque_emis', domain: 'treasury', prefix: 'ISSCHQ', labelEn: 'Issued Cheque', labelFr: 'Chèque émis', labelAr: 'شيك صادر', resetCadence: 'annual' },
  { docTypeKey: 'virement_recu', domain: 'treasury', prefix: 'IWT', labelEn: 'Incoming Wire Transfer', labelFr: 'Virement reçu', labelAr: 'تحويل بنكي وارد', resetCadence: 'annual' },
  { docTypeKey: 'virement_emis', domain: 'treasury', prefix: 'OWT', labelEn: 'Outgoing Wire Transfer', labelFr: 'Virement émis', labelAr: 'تحويل بنكي صادر', resetCadence: 'annual' },
  { docTypeKey: 'virement_interne', domain: 'treasury', prefix: 'TR', labelEn: 'Internal Transfer', labelFr: 'Virement interne', labelAr: 'تحويل داخلي', resetCadence: 'annual' },
  { docTypeKey: 'operation_tresorerie', domain: 'treasury', prefix: 'TXN', labelEn: 'Treasury Operation', labelFr: 'Opération de trésorerie', labelAr: 'عملية خزينة', resetCadence: 'annual' },
  { docTypeKey: 'caisse', domain: 'treasury', prefix: 'CAI', labelEn: 'Cash Register Slip', labelFr: 'Pièce de caisse', labelAr: 'وصل صندوق', resetCadence: 'annual' },
  { docTypeKey: 'reglement_client', domain: 'treasury', prefix: 'RC', labelEn: 'Customer Receipt', labelFr: 'Règlement client', labelAr: 'تحصيل زبون', resetCadence: 'annual' },
  { docTypeKey: 'reglement_fournisseur', domain: 'treasury', prefix: 'RF', labelEn: 'Supplier Payment', labelFr: 'Règlement fournisseur', labelAr: 'تسديد مورد', resetCadence: 'annual' },
  // Stock (3)
  { docTypeKey: 'mouvement_stock', domain: 'stock', prefix: 'SM', labelEn: 'Stock Movement', labelFr: 'Mouvement de stock', labelAr: 'حركة مخزون', resetCadence: 'annual' },
  { docTypeKey: 'transfert_stock', domain: 'stock', prefix: 'STR', labelEn: 'Stock Transfer', labelFr: 'Transfert de stock', labelAr: 'تحويل مخزون', resetCadence: 'annual' },
  { docTypeKey: 'inventaire', domain: 'stock', prefix: 'IC', labelEn: 'Inventory Count', labelFr: 'Inventaire', labelAr: 'جرد المخزون', resetCadence: 'annual' },
  // Expenses (1)
  { docTypeKey: 'depense', domain: 'expenses', prefix: 'DEP', labelEn: 'Expense Voucher', labelFr: 'Dépense', labelAr: 'سند مصروف', resetCadence: 'annual' },
];

export function createDefaultFiscalCalendar(): FiscalCalendarConfig {
  return {
    fiscalStartMonth: 1,
    fiscalStartDay: 1,
    fiscalYearNaming: 'opening_year',
    softClosedUntil: undefined,
    hardClosedUntil: undefined,
    maxFutureDays: 365,
  };
}

export function getCategoryGovernanceBlueprint(category: BusinessCategory): CategoryGovernanceBlueprint {
  return CATEGORY_GOVERNANCE_BLUEPRINTS[category] || CATEGORY_GOVERNANCE_BLUEPRINTS.pos_inventory;
}

export function isTaxRegimeIfu(fiscalProfile?: FiscalProfile | null): boolean {
  return fiscalProfile?.taxRegime === 'ifu';
}

export function isTaxRegimeExonere(fiscalProfile?: FiscalProfile | null): boolean {
  return fiscalProfile?.taxRegime === 'exonere';
}

export function resolveEffectiveTaxRate(
  requestedRate: number,
  fiscalProfile?: FiscalProfile | null
): number {
  if (isTaxRegimeIfu(fiscalProfile) || isTaxRegimeExonere(fiscalProfile)) {
    return 0;
  }
  return Number.isFinite(requestedRate) ? requestedRate : 19;
}

export function computeFiscalYearForDate(
  dateIso: string,
  fiscalCalendar?: FiscalCalendarConfig | null
): number {
  const safeIso = /^\d{4}-\d{2}-\d{2}/.test(dateIso)
    ? dateIso.slice(0, 10)
    : new Date().toISOString().slice(0, 10);
  const year = Number(safeIso.slice(0, 4)) || new Date().getFullYear();
  const month = Number(safeIso.slice(5, 7)) || 1;
  const day = Number(safeIso.slice(8, 10)) || 1;
  const startMonth = Math.min(12, Math.max(1, fiscalCalendar?.fiscalStartMonth ?? 1));
  const startDay = Math.min(31, Math.max(1, fiscalCalendar?.fiscalStartDay ?? 1));
  if (startMonth === 1 && startDay === 1) {
    return year;
  }
  const onOrAfterStart = month > startMonth || (month === startMonth && day >= startDay);
  const openingYear = onOrAfterStart ? year : year - 1;
  return fiscalCalendar?.fiscalYearNaming === 'closing_year' ? openingYear + 1 : openingYear;
}

export function computeSeriesPeriodKey(
  resetCadence: DocumentResetCadence,
  docDate: string,
  fiscalCalendar?: FiscalCalendarConfig | null
): string {
  const safeIso = /^\d{4}-\d{2}-\d{2}/.test(docDate)
    ? docDate.slice(0, 10)
    : new Date().toISOString().slice(0, 10);
  if (resetCadence === 'never') return 'ALL';
  if (resetCadence === 'monthly') return safeIso.slice(0, 7);
  if (resetCadence === 'fiscal_year') {
    return `FY-${computeFiscalYearForDate(safeIso, fiscalCalendar)}`;
  }
  return safeIso.slice(0, 4);
}

export function formatDocumentNumberPattern(params: {
  pattern: string;
  prefix: string;
  digits: number;
  seqNumber: number;
  docDate?: string;
  branchCode?: string;
  fiscalCalendar?: FiscalCalendarConfig | null;
}): string {
  const safeIso =
    params.docDate && /^\d{4}-\d{2}-\d{2}/.test(params.docDate)
      ? params.docDate.slice(0, 10)
      : new Date().toISOString().slice(0, 10);
  const yearFull = String(computeFiscalYearForDate(safeIso, params.fiscalCalendar));
  const yearShort = yearFull.slice(-2);
  const month = safeIso.slice(5, 7);
  const day = safeIso.slice(8, 10);
  const branch = (params.branchCode || 'HQ').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 6) || 'HQ';
  const defaultDigits = Math.min(8, Math.max(2, Math.floor(params.digits || 5)));
  const cleanPrefix = (params.prefix || 'DOC').trim().toUpperCase();
  const seqVal = Math.max(1, Math.floor(params.seqNumber || 1));

  let rendered = (params.pattern || '{prefix}-{year}-{number:5}')
    .replace(/\{prefix\}/gi, cleanPrefix)
    .replace(/\{year\}/gi, yearFull)
    .replace(/\{yy\}/gi, yearShort)
    .replace(/\{month\}/gi, month)
    .replace(/\{day\}/gi, day)
    .replace(/\{branch\}/gi, branch);

  rendered = rendered.replace(/\{number(?::(\d+))?\}/gi, (_match, widthStr) => {
    const width = widthStr ? Math.min(8, Math.max(2, Number(widthStr))) : defaultDigits;
    return String(seqVal).padStart(width, '0');
  });

  if (!rendered.includes(String(seqVal).padStart(defaultDigits, '0')) && !/\{number/i.test(params.pattern || '')) {
    rendered = `${rendered}-${String(seqVal).padStart(defaultDigits, '0')}`;
  }
  return rendered;
}

export function buildDefaultNumberingSeriesForBusiness(params: {
  businessId: string;
  category: BusinessCategory;
  existing?: DocumentNumberingSeries[];
}): DocumentNumberingSeries[] {
  const nowIso = new Date().toISOString();
  const blueprint = getCategoryGovernanceBlueprint(params.category);
  const existingMap = new Map<string, DocumentNumberingSeries>();
  for (const s of params.existing || []) {
    if (s.businessId === params.businessId) {
      existingMap.set(s.docTypeKey, s);
    }
  }

  const out: DocumentNumberingSeries[] = [];
  for (const core of CORE_NUMBERING_SERIES_BLUEPRINTS) {
    const prev = existingMap.get(core.docTypeKey);
    out.push(
      prev || {
        id: `nser_${params.businessId}_${core.docTypeKey}`,
        businessId: params.businessId,
        docTypeKey: core.docTypeKey,
        domain: core.domain,
        categoryScope: 'all',
        labelEn: core.labelEn,
        labelFr: core.labelFr,
        labelAr: core.labelAr,
        pattern: '{prefix}-{year}-{number:5}',
        prefix: core.prefix,
        digits: 5,
        nextNumber: 1,
        resetCadence: core.resetCadence,
        usedCount: 0,
        updatedAt: nowIso,
      }
    );
  }

  for (const v of blueprint.verticalSeries) {
    const prev = existingMap.get(v.docTypeKey);
    out.push(
      prev || {
        id: `nser_${params.businessId}_${v.docTypeKey}`,
        businessId: params.businessId,
        docTypeKey: v.docTypeKey,
        domain: 'vertical',
        categoryScope: params.category,
        labelEn: v.labelEn,
        labelFr: v.labelFr,
        labelAr: v.labelAr,
        pattern: '{prefix}-{year}-{number:5}',
        prefix: v.prefix,
        digits: 5,
        nextNumber: 1,
        resetCadence: v.resetCadence || 'annual',
        usedCount: 0,
        updatedAt: nowIso,
      }
    );
  }

  // Keep any user-preserved custom series that aren't in the default blueprint
  const includedKeys = new Set(out.map((o) => o.docTypeKey));
  for (const s of params.existing || []) {
    if (s.businessId === params.businessId && !includedKeys.has(s.docTypeKey)) {
      out.push(s);
    }
  }
  return out;
}

export function resolveNextSeriesPreview(
  series: DocumentNumberingSeries,
  docDate?: string,
  branchCode?: string,
  fiscalCalendar?: FiscalCalendarConfig | null
): string {
  const safeDate = docDate || new Date().toISOString().slice(0, 10);
  const periodKey = computeSeriesPeriodKey(series.resetCadence, safeDate, fiscalCalendar);
  const effectiveNext =
    series.resetCadence !== 'never' &&
    series.lastPeriodKey &&
    series.lastPeriodKey !== periodKey
      ? 1
      : series.nextNumber;
  return formatDocumentNumberPattern({
    pattern: series.pattern,
    prefix: series.prefix,
    digits: series.digits,
    seqNumber: effectiveNext,
    docDate: safeDate,
    branchCode,
    fiscalCalendar,
  });
}

export function allocateSeriesNumber(
  seriesList: DocumentNumberingSeries[],
  docTypeKey: string,
  options?: {
    businessId?: string;
    docDate?: string;
    branchCode?: string;
    fiscalCalendar?: FiscalCalendarConfig | null;
    fallbackPrefix?: string;
  }
): {
  formattedNumber: string;
  seqNumber: number;
  periodKey: string;
  updatedSeriesList: DocumentNumberingSeries[];
} {
  const safeDate = options?.docDate || new Date().toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();
  const idx = seriesList.findIndex((s) => s.docTypeKey === docTypeKey);
  if (idx === -1) {
    const prefix = (options?.fallbackPrefix || docTypeKey.slice(0, 4) || 'DOC').toUpperCase();
    const periodKey = computeSeriesPeriodKey('annual', safeDate, options?.fiscalCalendar);
    const formattedNumber = formatDocumentNumberPattern({
      pattern: '{prefix}-{year}-{number:5}',
      prefix,
      digits: 5,
      seqNumber: 1,
      docDate: safeDate,
      branchCode: options?.branchCode,
      fiscalCalendar: options?.fiscalCalendar,
    });
    const createdSeries: DocumentNumberingSeries = {
      id: `nser_${options?.businessId || 'default'}_${docTypeKey}`,
      businessId: options?.businessId || 'default',
      docTypeKey,
      domain: 'vertical',
      categoryScope: 'all',
      labelEn: docTypeKey,
      labelFr: docTypeKey,
      labelAr: docTypeKey,
      pattern: '{prefix}-{year}-{number:5}',
      prefix,
      digits: 5,
      nextNumber: 2,
      resetCadence: 'annual',
      lastPeriodKey: periodKey,
      usedCount: 1,
      updatedAt: nowIso,
    };
    return {
      formattedNumber,
      seqNumber: 1,
      periodKey,
      updatedSeriesList: [...seriesList, createdSeries],
    };
  }

  const target = seriesList[idx];
  const periodKey = computeSeriesPeriodKey(target.resetCadence, safeDate, options?.fiscalCalendar);
  const shouldReset =
    target.resetCadence !== 'never' &&
    Boolean(target.lastPeriodKey) &&
    target.lastPeriodKey !== periodKey;
  const seqNumber = shouldReset ? 1 : Math.max(1, target.nextNumber || 1);
  const formattedNumber = formatDocumentNumberPattern({
    pattern: target.pattern,
    prefix: target.prefix,
    digits: target.digits,
    seqNumber,
    docDate: safeDate,
    branchCode: options?.branchCode,
    fiscalCalendar: options?.fiscalCalendar,
  });

  const updated: DocumentNumberingSeries = {
    ...target,
    nextNumber: seqNumber + 1,
    lastPeriodKey: periodKey,
    usedCount: (target.usedCount || 0) + 1,
    lastIssuedAt: nowIso,
    updatedAt: nowIso,
  };
  const updatedSeriesList = [...seriesList];
  updatedSeriesList[idx] = updated;

  return {
    formattedNumber,
    seqNumber,
    periodKey,
    updatedSeriesList,
  };
}

export interface FiscalDatePolicyEvaluation {
  severity: 'ok' | 'soft_closed' | 'hard_closed' | 'future_limit';
  code:
    | 'OK'
    | 'HARD_CLOSED_WARNING'
    | 'SOFT_CLOSED_WARNING'
    | 'FUTURE_DATE_WARNING'
    | 'STRICT_CLOSURE_BLOCKED';
  blocked: boolean;
  dateIso: string;
  periodKey: string;
  message: string;
}

export function evaluateFiscalDatePolicy(
  dateIso: string | undefined | null,
  config?: Pick<BusinessCategoryConfig, 'fiscalCalendar' | 'accountingPeriodClosedMonths'> | null,
  language: SupportedLanguage = 'fr',
  referenceTodayIso?: string
): FiscalDatePolicyEvaluation {
  const safeDate =
    dateIso && /^\d{4}-\d{2}-\d{2}/.test(dateIso)
      ? dateIso.slice(0, 10)
      : new Date().toISOString().slice(0, 10);
  const periodKey = safeDate.slice(0, 7);
  const cal = config?.fiscalCalendar;
  const isStrictMode = cal?.closureMode === 'strict';
  const isAr = language === 'ar';
  const isFr = language === 'fr';

  if (cal?.hardClosedUntil && safeDate <= cal.hardClosedUntil) {
    return {
      severity: 'hard_closed',
      code: 'STRICT_CLOSURE_BLOCKED',
      blocked: true,
      dateIso: safeDate,
      periodKey,
      message: isAr
        ? `فترة مقفلة نهائياً (حتى ${cal.hardClosedUntil}): لا يمكن حفظ عمليات بتاريخ ${safeDate}.`
        : isFr
        ? `Période définitivement clôturée (jusqu'au ${cal.hardClosedUntil}) : enregistrement bloqué pour la date ${safeDate}.`
        : `Definitively closed period (through ${cal.hardClosedUntil}): saving dated ${safeDate} is blocked.`,
    };
  }

  const closedMonths = config?.accountingPeriodClosedMonths || [];
  if ((cal?.softClosedUntil && safeDate <= cal.softClosedUntil) || closedMonths.includes(periodKey)) {
    const cutoffLabel = cal?.softClosedUntil && safeDate <= cal.softClosedUntil ? cal.softClosedUntil : periodKey;
    return {
      severity: 'soft_closed',
      code: isStrictMode ? 'STRICT_CLOSURE_BLOCKED' : 'SOFT_CLOSED_WARNING',
      blocked: isStrictMode,
      dateIso: safeDate,
      periodKey,
      message: isStrictMode
        ? isAr
          ? `وضع الإقفال الصارم نشط (${cutoffLabel}): تم حظر الحفظ بتاريخ ${safeDate}.`
          : isFr
          ? `Clôture stricte active (${cutoffLabel}) : saisie bloquée pour le ${safeDate}.`
          : `Strict closure mode active (${cutoffLabel}): posting on ${safeDate} is blocked.`
        : isAr
        ? `تنبيه الفترة: التاريخ (${safeDate}) يقع ضمن فترة مغلقة (${cutoffLabel}). يمكنك المتابعة مع تسجيل إشعار.`
        : isFr
        ? `Période clôturée (${cutoffLabel}) : ce document daté du ${safeDate} générera un avertissement non bloquant.`
        : `Closed period (${cutoffLabel}): saving a document dated ${safeDate} is permitted with a non-blocking warning.`,
    };
  }

  if (cal?.maxFutureDays != null && Number.isFinite(cal.maxFutureDays)) {
    const todayIso =
      referenceTodayIso && /^\d{4}-\d{2}-\d{2}/.test(referenceTodayIso)
        ? referenceTodayIso.slice(0, 10)
        : new Date().toISOString().slice(0, 10);
    const todayMs = Date.parse(`${todayIso}T00:00:00Z`);
    const targetMs = Date.parse(`${safeDate}T00:00:00Z`);
    const diffDays = Math.round((targetMs - todayMs) / 86_400_000);
    if (diffDays > cal.maxFutureDays) {
      return {
        severity: 'future_limit',
        code: isStrictMode ? 'STRICT_CLOSURE_BLOCKED' : 'FUTURE_DATE_WARNING',
        blocked: isStrictMode,
        dateIso: safeDate,
        periodKey,
        message: isAr
          ? `تاريخ مستقبلي بعيد: يتجاوز الحد المسموح (${cal.maxFutureDays} يوماً للأمام).`
          : isFr
          ? `Date future hors limite : dépasse l'horizon autorisé de ${cal.maxFutureDays} jours à l'avance.`
          : `Future date notice: exceeds the configured ${cal.maxFutureDays}-day forward date horizon.`,
      };
    }
  }

  return {
    severity: 'ok',
    code: 'OK',
    blocked: false,
    dateIso: safeDate,
    periodKey,
    message: '',
  };
}

export interface CoreTemplateCatalogEntry {
  docTypeKey: string;
  docType: PrintTemplateDocType;
  paperFormat: PrintTemplatePaperFormat;
  nameEn: string;
  nameFr: string;
  nameAr: string;
}

export const CORE_DOCUMENT_TEMPLATE_CATALOG: CoreTemplateCatalogEntry[] = [
  { docTypeKey: 'facture', docType: 'invoice', paperFormat: 'a4', nameEn: 'Standard Invoice', nameFr: 'Facture standard', nameAr: 'فاتورة قياسية' },
  { docTypeKey: 'devis', docType: 'quote', paperFormat: 'a4', nameEn: 'Quote / Estimate', nameFr: 'Devis', nameAr: 'عرض سعر' },
  { docTypeKey: 'bl', docType: 'delivery_note', paperFormat: 'a4', nameEn: 'Delivery Note (BL)', nameFr: 'Bon de livraison', nameAr: 'وصل تسليم' },
  { docTypeKey: 'retour', docType: 'return_note', paperFormat: 'a4', nameEn: 'Return Note', nameFr: 'Bon de retour', nameAr: 'وصل إرجاع' },
  { docTypeKey: 'avoir', docType: 'credit_note', paperFormat: 'a4', nameEn: 'Credit Note (Avoir)', nameFr: 'Avoir', nameAr: 'إشعار دائن' },
  { docTypeKey: 'attestation_service', docType: 'service_attestation', paperFormat: 'a4', nameEn: 'Service Attestation', nameFr: 'Attestation de service', nameAr: 'شهادة أداء خدمة' },
  { docTypeKey: 'commande', docType: 'purchase_order', paperFormat: 'a4', nameEn: 'Purchase Order', nameFr: 'Bon de commande', nameAr: 'طلبية شراء' },
  { docTypeKey: 'facture_fournisseur', docType: 'supplier_invoice', paperFormat: 'a4', nameEn: 'Supplier Invoice', nameFr: 'Facture fournisseur', nameAr: 'فاتورة مورد' },
  { docTypeKey: 'retour_fournisseur', docType: 'supplier_return', paperFormat: 'a4', nameEn: 'Supplier Return', nameFr: 'Retour fournisseur', nameAr: 'إرجاع للمورد' },
  { docTypeKey: 'avoir_fournisseur', docType: 'supplier_credit', paperFormat: 'a4', nameEn: 'Supplier Credit Note', nameFr: 'Avoir fournisseur', nameAr: 'إشعار دائن مورد' },
  { docTypeKey: 'reception', docType: 'receipt_voucher', paperFormat: 'a4', nameEn: 'Goods Receipt', nameFr: 'Bon de réception', nameAr: 'وصل استلام' },
  { docTypeKey: 'depense', docType: 'expense', paperFormat: 'a4', nameEn: 'Expense Voucher', nameFr: 'Dépense', nameAr: 'سند مصروف' },
  { docTypeKey: 'receipt', docType: 'receipt', paperFormat: '80mm', nameEn: 'Payment Receipt / 80mm', nameFr: 'Reçu / Ticket 80mm', nameAr: 'وصل دفع / تذكرة' },
  { docTypeKey: 'payslip', docType: 'payslip', paperFormat: 'a4', nameEn: 'Payroll Payslip', nameFr: 'Bulletin de paie', nameAr: 'كشف راتب' },
];

export const ALL_PRINT_COLUMNS: PrintTemplateColumnKey[] = [
  'code',
  'unit',
  'quantity',
  'unitPriceHt',
  'discount',
  'tva',
  'lineTotal',
];

export function buildPlatformDefaultTemplates(params: {
  accountId: string;
  businessId: string;
  category: BusinessCategory;
  fiscalProfile?: FiscalProfile | null;
  accentColor?: string;
  language?: SupportedLanguage;
}): PlatformPrintTemplate[] {
  const nowIso = new Date().toISOString();
  const blueprint = getCategoryGovernanceBlueprint(params.category);
  const lang = params.language || 'fr';
  const accent = params.accentColor || '#E8643F';
  const ifuActive = isTaxRegimeIfu(params.fiscalProfile);
  const defaultCols: PrintTemplateColumnKey[] = ifuActive
    ? ['code', 'unit', 'quantity', 'unitPriceHt', 'discount', 'lineTotal']
    : ALL_PRINT_COLUMNS;

  const core: PlatformPrintTemplate[] = CORE_DOCUMENT_TEMPLATE_CATALOG.map((entry) => ({
    id: `tpl_platform_${params.businessId}_${entry.docTypeKey}`,
    accountId: params.accountId,
    businessId: params.businessId,
    docType: entry.docType,
    docTypeKey: entry.docTypeKey,
    name:
      lang === 'ar'
        ? `${entry.nameAr} (نموذج المنصة)`
        : lang === 'en'
        ? `${entry.nameEn} (Platform Default)`
        : `${entry.nameFr} (Modèle plateforme)`,
    categoryScope: 'all',
    paperFormat: entry.paperFormat,
    isPlatformDefault: true,
    isDefault: true,
    headerNote: '',
    footerNote:
      ifuActive
        ? lang === 'ar'
          ? 'خاضع للضريبة الجزافية الوحيدة (IFU) — بدون رسم على القيمة المضافة.'
          : 'Régime forfaitaire (IFU) — TVA non applicable (Art. 282 sexies CIDTA).'
        : '',
    accentColor: accent,
    showQr: true,
    showStamp: true,
    showSignature: true,
    rtlMirrorLayout: true,
    showLogo: true,
    showCompanyAddress: true,
    showClientFiscalIds: true,
    showTimbreFiscal: true,
    showRetenueGarantie: params.category === 'construction_contractor',
    showAmountInWords: true,
    respectIfuZeroTva: true,
    visibleLegalIds: blueprint.recommendedLegalIds,
    visibleColumns: defaultCols,
    watermarkText: '',
    signatureLeftLabel: lang === 'ar' ? 'العميل / المستلم' : lang === 'en' ? 'Client Acceptance' : 'Bon pour accord / Visa Client',
    signatureRightLabel: lang === 'ar' ? 'الختم والتوقيع' : lang === 'en' ? 'Stamp & Signature' : 'Cachet & Signature',
    version: 1,
    createdAt: nowIso,
    updatedAt: nowIso,
  }));

  const vertical: PlatformPrintTemplate[] = blueprint.verticalTemplates.map((entry) => ({
    id: `tpl_platform_${params.businessId}_${entry.docTypeKey}`,
    accountId: params.accountId,
    businessId: params.businessId,
    docType: entry.docType,
    docTypeKey: entry.docTypeKey,
    name:
      lang === 'ar'
        ? `${entry.nameAr} (نموذج المنصة)`
        : lang === 'en'
        ? `${entry.nameEn} (Platform Default)`
        : `${entry.nameFr} (Modèle plateforme)`,
    categoryScope: params.category,
    paperFormat: entry.paperFormat,
    isPlatformDefault: true,
    isDefault: true,
    headerNote: '',
    footerNote: '',
    accentColor: accent,
    showQr: true,
    showStamp: true,
    showSignature: true,
    rtlMirrorLayout: true,
    showLogo: true,
    showCompanyAddress: true,
    showClientFiscalIds: true,
    showTimbreFiscal: true,
    showRetenueGarantie: Boolean(entry.showRetenueGarantie),
    showAmountInWords: true,
    respectIfuZeroTva: true,
    visibleLegalIds: blueprint.recommendedLegalIds,
    visibleColumns: defaultCols,
    watermarkText: '',
    signatureLeftLabel: lang === 'ar' ? 'إمضاء المعني' : lang === 'en' ? 'Recipient Signature' : 'Signature destinataire',
    signatureRightLabel: lang === 'ar' ? 'الختم والتوقيع' : lang === 'en' ? 'Stamp & Signature' : 'Cachet & Signature',
    version: 1,
    createdAt: nowIso,
    updatedAt: nowIso,
  }));

  return [...core, ...vertical];
}

export function resolveEffectivePrintTemplate(params: {
  docTypeKey: string;
  docType?: PrintTemplateDocType;
  templates: PlatformPrintTemplate[];
  defaultTemplateIds?: Record<string, string>;
  accountId: string;
  businessId: string;
  category: BusinessCategory;
  fiscalProfile?: FiscalProfile | null;
  accentColor?: string;
  language?: SupportedLanguage;
}): PlatformPrintTemplate {
  const activeList = (params.templates || []).filter(
    (t) => t.businessId === params.businessId && !t.deletedAt
  );
  const explicitDefaultId = params.defaultTemplateIds?.[params.docTypeKey];
  if (explicitDefaultId) {
    const matched = activeList.find((t) => t.id === explicitDefaultId);
    if (matched) return matched;
  }
  const byKeyDefault = activeList.find(
    (t) => t.docTypeKey === params.docTypeKey && t.isDefault && !t.isPlatformDefault
  );
  if (byKeyDefault) return byKeyDefault;

  const byKeyCustom = activeList.find(
    (t) => t.docTypeKey === params.docTypeKey && !t.isPlatformDefault
  );
  if (byKeyCustom) return byKeyCustom;

  if (params.docType) {
    const byDocType = activeList.find((t) => t.docType === params.docType && !t.isPlatformDefault);
    if (byDocType) return byDocType;
  }

  const defaults = buildPlatformDefaultTemplates({
    accountId: params.accountId,
    businessId: params.businessId,
    category: params.category,
    fiscalProfile: params.fiscalProfile,
    accentColor: params.accentColor,
    language: params.language,
  });

  return (
    defaults.find((d) => d.docTypeKey === params.docTypeKey) ||
    defaults.find((d) => d.docType === params.docType) ||
    defaults[0]
  );
}

export function formatLegalIdsSummaryLines(
  fiscalProfile: FiscalProfile | undefined | null,
  visibleLegalIds: PrintTemplateLegalIdKey[] | undefined,
  category: BusinessCategory,
  language: SupportedLanguage = 'fr'
): Array<{ key: PrintTemplateLegalIdKey; label: string; value: string }> {
  if (!fiscalProfile) return [];
  const keys = visibleLegalIds && visibleLegalIds.length > 0
    ? visibleLegalIds
    : getCategoryGovernanceBlueprint(category).recommendedLegalIds;

  const licenseLabel =
    category === 'medical_clinic'
      ? 'CNOM'
      : category === 'legal_accounting'
      ? 'Ordre'
      : category === 'construction_contractor'
      ? 'CACOBATPH'
      : category === 'agriculture_farming'
      ? 'Fellah/ANRH'
      : language === 'ar'
      ? 'اعتماد'
      : 'Agrément';

  const lookup: Record<PrintTemplateLegalIdKey, { label: string; value?: string }> = {
    rc: { label: 'RC', value: fiscalProfile.rc },
    nif: { label: 'NIF', value: fiscalProfile.nif },
    nis: { label: 'NIS', value: fiscalProfile.nis },
    ai: { label: 'AI', value: fiscalProfile.ai },
    ifu: { label: 'IFU', value: fiscalProfile.ifu },
    capital: { label: language === 'ar' ? 'رأس المال' : 'Capital', value: fiscalProfile.capitalSocial },
    immatriculation: { label: language === 'ar' ? 'رقم التسجيل' : 'Immatr.', value: fiscalProfile.immatriculationNumber },
    nin: { label: 'NIN', value: fiscalProfile.nin },
    license: { label: licenseLabel, value: fiscalProfile.licenseNumber },
    ccp: { label: 'CCP', value: fiscalProfile.ccp },
    rib: { label: 'RIB', value: fiscalProfile.rib },
  };

  const out: Array<{ key: PrintTemplateLegalIdKey; label: string; value: string }> = [];
  for (const k of keys) {
    const entry = lookup[k];
    if (entry?.value && entry.value.trim()) {
      out.push({ key: k, label: entry.label, value: entry.value.trim() });
    }
  }
  return out;
}
