import type { BusinessCategory } from '../../types/index';
import {
  normalizeArabiziAndPhonetics,
  normalizeSearchText,
  stripArabicAlPrefix,
} from './searchNormalizer';

export interface ExpandedQueryTerm {
  term: string;
  weight: number; // 1.0 = original token, 0.72 = direct synonym, 0.56 = phonetic/Arabizi, 0.5 = category/intent
  isOriginal: boolean;
}

interface ConceptGroup {
  id: string;
  terms: string[];
  categories?: BusinessCategory[];
}

/**
 * Universal bidirectional AR / FR / EN / Algerian-phonetic concept groups.
 * Any token belonging to a concept expands to sibling terms in the other languages,
 * enabling Arabic UI <-> French/English queries and French/English UI <-> Arabic queries.
 */
const UNIVERSAL_CONCEPTS: ConceptGroup[] = [
  {
    id: 'customers',
    terms: [
      'client', 'clients', 'customer', 'customers', 'member', 'members',
      'adherent', 'adherents', 'abonne', 'abonnes', 'subscriber', 'subscribers',
      'patient', 'patients', 'student', 'students', 'eleve', 'eleves', 'etudiant',
      'renter', 'renters', 'locataire', 'locataires', 'buyer', 'acheteur',
      'عميل', 'العملاء', 'عملاء', 'زبون', 'زبائن', 'عضو', 'اعضاء', 'مشترك',
      'مريض', 'المرضى', 'تلميذ', 'طالب', 'مكتري', '3amil', 'zboun', 'klien',
    ],
  },
  {
    id: 'invoices_receipts',
    terms: [
      'invoice', 'invoices', 'facture', 'factures', 'bill', 'bills',
      'receipt', 'receipts', 'ticket', 'tickets', 'quittance', 'quittances',
      'bordereau', 'recu', 'note d honoraires', 'honoraire', 'decompte', 'dgp',
      'فاتوره', 'فواتير', 'وصل', 'ايصال', 'تذكره', 'كشف', 'fatura', 'factur', 'bls',
    ],
  },
  {
    id: 'quotes_proposals',
    terms: [
      'quote', 'quotes', 'quotation', 'devis', 'proforma', 'estimate',
      'estimation', 'proposal', 'proposals', 'proposition', 'offer', 'offre',
      'تسعيره', 'عرض سعر', 'عروض', 'مقايسه', 'تقدير', 'devi',
    ],
  },
  {
    id: 'payments_cash',
    terms: [
      'payment', 'payments', 'pay', 'paiement', 'paiements', 'reglement',
      'versement', 'encaissement', 'cash', 'especes', 'ccp', 'cib', 'dahabia',
      'baridimob', 'check', 'cheque', 'virement', 'transfer', 'deposit', 'acompte', 'caution',
      'دفع', 'مدفوعات', 'تسديد', 'تحصيل', 'دفعه', 'كاش', 'نقدا', 'نقدي', 'شيك',
      'بريدي موب', 'الذهبيه', 'تحويل', 'عربون', 'ضمان', 'khalas', 'versment',
    ],
  },
  {
    id: 'credit_debt',
    terms: [
      'credit', 'credits', 'debt', 'debts', 'creance', 'creances', 'impaye',
      'impayes', 'unpaid', 'overdue', 'retard', 'en retard', 'solde', 'balance',
      'avoir', 'wallet', 'portefeuille', 'echeance',
      'دين', 'ديون', 'مستحقات', 'غير مدفوع', 'متاخر', 'رصيد', 'كريدي', 'kredi', 'cridi',
    ],
  },
  {
    id: 'inventory_products',
    terms: [
      'stock', 'inventory', 'inventaire', 'product', 'products', 'produit',
      'produits', 'item', 'items', 'article', 'articles', 'sku', 'barcode',
      'code barres', 'catalog', 'catalogue', 'warehouse', 'depot', 'entrepot',
      'reorder', 'rupture', 'alerte stock', 'low stock', 'lot',
      'مخزون', 'جرد', 'سلعه', 'سلع', 'منتج', 'منتجات', 'بضاعه', 'باركود',
      'كتالوج', 'مستودع', 'مخزن', 'نقص المخزون', 'selaa', 'stck', 'makhzen',
    ],
  },
  {
    id: 'pos_register_sales',
    terms: [
      'pos', 'caisse', 'register', 'checkout', 'sale', 'sales', 'sell',
      'vente', 'ventes', 'vendre', 'boutique', 'shop', 'comptoir', 'tiroir',
      'z report', 'cloture', 'encaisser', 'panier',
      'بيع', 'مبيعات', 'كاشير', 'صندوق', 'متجر', 'محل', 'نقطه بيع', 'kaisse', '7anut', 'hanout',
    ],
  },
  {
    id: 'orders_delivery',
    terms: [
      'order', 'orders', 'commande', 'commandes', 'bon de commande', 'bc',
      'bon de livraison', 'bl', 'delivery', 'livraison', 'shipment', 'shipments',
      'expedition', 'dispatch', 'tracking', 'suivi',
      'طلب', 'طلبيه', 'طلبيات', 'توصيل', 'شحن', 'شحنه', 'تسليم', 'تتبع', 'komand',
    ],
  },
  {
    id: 'tasks_followups',
    terms: [
      'task', 'tasks', 'tache', 'taches', 'todo', 'checklist', 'routine',
      'follow up', 'followup', 'relance', 'relances', 'reminder', 'reminders',
      'rappel', 'rappels', 'action', 'urgent', 'overdue task',
      'مهمه', 'مهام', 'قائمه التحقق', 'متابعه', 'تذكير', 'تذكيرات', 'عاجل', 'mahama',
    ],
  },
  {
    id: 'staff_hr',
    terms: [
      'staff', 'team', 'equipe', 'employee', 'employees', 'employe', 'employes',
      'worker', 'workers', 'ouvrier', 'personnel', 'rh', 'hr', 'payroll', 'paie',
      'salary', 'salaire', 'commission', 'shift', 'role', 'coach', 'doctor', 'technician',
      'موظف', 'موظفين', 'فريق', 'طاقم', 'عامل', 'عمال', 'رواتب', 'اجور', 'عموله', 'kheddam',
    ],
  },
  {
    id: 'finance_accounting',
    terms: [
      'finance', 'financial', 'finances', 'accounting', 'comptabilite', 'compta',
      'ledger', 'grand livre', 'journal', 'treasury', 'tresorerie', 'expense',
      'expenses', 'depense', 'depenses', 'charge', 'charges', 'revenue', 'chiffre d affaires',
      'profit', 'margin', 'marge', 'tax', 'tva', 'scf', 'bilan',
      'ماليه', 'محاسبه', 'دفتر الاستاذ', 'خزينه', 'مصاريف', 'نفقات', 'ايرادات', 'ارباح', 'ضريبه',
    ],
  },
  {
    id: 'analytics_bi_dashboard',
    terms: [
      'dashboard', 'tableau de bord', 'overview', 'accueil', 'home',
      'analytics', 'analytique', 'bi', 'reports', 'rapports', 'stats',
      'statistics', 'statistiques', 'kpi', 'export', 'pdf', 'csv',
      'لوحه التحكم', 'الرئيسيه', 'احصائيات', 'تحليلات', 'تقارير', 'تصدير',
    ],
  },
  {
    id: 'calendar_schedule',
    terms: [
      'calendar', 'calendrier', 'schedule', 'scheduler', 'planning', 'agenda',
      'appointment', 'appointments', 'rdv', 'rendez vous', 'booking', 'bookings',
      'reservation', 'reservations', 'slot', 'creneau', 'session',
      'رزنامه', 'جدول', 'مواعيد', 'موعد', 'حجز', 'حجوزات', 'حصه', 'رنديفو', 'randivou',
    ],
  },
  {
    id: 'settings_security',
    terms: [
      'settings', 'parametres', 'preferences', 'config', 'configuration',
      'security', 'securite', 'rbac', 'permissions', 'roles', 'audit',
      'backup', 'sauvegarde', 'branch', 'succursale', 'profile', 'profil', 'website', 'site web',
      'اعدادات', 'تفضيلات', 'امان', 'حمايه', 'صلاحيات', 'ادوار', 'فرع', 'فروع', 'موقع الكتروني',
    ],
  },
  {
    id: 'suppliers',
    terms: [
      'supplier', 'suppliers', 'fournisseur', 'fournisseurs', 'vendor',
      'purchase', 'purchases', 'achat', 'achats', 'procurement', 'approvisionnement',
      'مورد', 'موردين', 'ممول', 'مشتريات', 'شراء', 'تزويد', 'fournisur',
    ],
  },
];

/**
 * Category-specific vertical terminology maps (AR / FR / EN / domain slang).
 * Boosts relevance when user searches domain-specific jargon inside an active category.
 */
const CATEGORY_CONCEPTS: Partial<Record<BusinessCategory, ConceptGroup[]>> = {
  membership_session: [
    {
      id: 'gym_plans',
      terms: [
        'membership', 'plan', 'plans', 'formule', 'formules', 'abonnement',
        'abonnements', 'pass', 'mensuel', 'trimestriel', 'annuel', 'carnet',
        'freeze', 'gel', 'renouvellement', 'renewal', 'expiring', 'expire',
        'اشتراك', 'اشتراكات', 'باقه', 'صيغه', 'تجميد', 'تجديد', 'منتهي', 'abonma',
      ],
    },
    {
      id: 'gym_access',
      terms: [
        'checkin', 'check in', 'pointage', 'entree', 'acces', 'portique',
        'qr', 'nfc', 'badge', 'carte', 'kiosk', 'kiosque', 'locker', 'casier',
        'class', 'cours', 'seance', 'training', 'musculation', 'fitness', 'yoga', 'crossfit',
        'دخول', 'تسجيل دخول', 'بطاقه', 'خزانه', 'تمرين', 'نادي', 'لياقه', 'قاعه', 'salle', '9a3a',
      ],
    },
  ],
  appointment_service: [
    {
      id: 'salon_services',
      terms: [
        'service', 'services', 'prestation', 'prestations', 'coupe', 'haircut',
        'brushing', 'coloration', 'balayage', 'barber', 'barbier', 'soin', 'facial',
        'manucure', 'onglerie', 'epilation', 'laser', 'tattoo', 'bridal', 'mariee',
        'خدمه', 'خدمات', 'قص', 'صبغه', 'حلاقه', 'عنايه', 'تجميل', 'عروس', 'tahfifa',
      ],
    },
    {
      id: 'salon_floor',
      terms: [
        'hammam', 'spa', 'cabine', 'cabin', 'chair', 'fauteuil', 'poste',
        'stylist', 'coiffeur', 'coiffeuse', 'estheticienne', 'package', 'forfait',
        'gift card', 'carte cadeau', 'consent', 'consentement', 'allergie', 'formule couleur',
        'حمام', 'سبا', 'كرسي', 'مصفف', 'بطاقه هديه', 'باقه', 'موافقه', '7ammam',
      ],
    },
  ],
  pos_inventory: [
    {
      id: 'pos_fnb_retail',
      terms: [
        'table', 'tables', 'floor', 'plan de salle', 'kds', 'kitchen', 'cuisine',
        'serveur', 'waiter', 'plu', 'balance', 'weighted', 'poids', 'gramme', 'kilo',
        'variant', 'variante', 'taille', 'couleur', 'modifier', 'supplement',
        'credit client', 'opticien', 'optique', 'monture', 'verres', 'ord opticien',
        'طاوله', 'طاولات', 'مطبخ', 'نادل', 'ميزان', 'وزن', 'مقاس', 'لون', 'نظارات', 'بصريات',
      ],
    },
  ],
  trading_commercial: [
    {
      id: 'b2b_trading',
      terms: [
        'b2b', 'wholesale', 'gros', 'grossiste', 'demi gros', 'bl', 'bon de livraison',
        'bc', 'bon de commande', 'br', 'bon de retour', 'avoir', 'credit note',
        'nif', 'nis', 'rc', 'ai', 'registre commerce', 'lot', 'serie', 'serial',
        'marge', 'tva', 'timbre', 'entrepot', 'depot', 'transfert stock',
        'جمله', 'تاجر', 'وصل تسليم', 'امر شراء', 'مرتجع', 'سجل تجاري', 'رقم جبائي', 'مستودع',
      ],
    },
  ],
  medical_clinic: [
    {
      id: 'clinic_care',
      terms: [
        'clinic', 'clinique', 'cabinet medical', 'عياده', '3iyada', 'patient', 'patients',
        'dossier medical', 'consultation', 'consultations', 'medecin', 'docteur', 'doctor',
        'praticien', 'specialiste', 'ordonnance', 'prescription', 'medicament', 'posologie',
        'allergie', 'antecedents', 'chifa', 'cnas', 'casnos', 'nss', 'carte chifa', 'ngap',
        'bordereau', 'labo', 'laboratoire', 'analyse', 'nfs', 'glycemie', 'radio', 'echographie',
        'ecg', 'certificat', 'arret de travail', 'itt', 'aptitude', 'hospitalisation', 'salle d attente',
        'مريض', 'ملف طبي', 'فحص', 'استشاره', 'طبيب', 'دكتور', 'وصفه', 'دواء', 'تحاليل', 'مخبر',
        'بطاقه شفاء', 'شهاده طبيه', 'عطله مرضيه', 'اشعه', 'قاعه انتظار', 'tbib', 'ordnans',
      ],
    },
  ],
  auto_garage: [
    {
      id: 'garage_workshop',
      terms: [
        'vehicle', 'vehicule', 'voiture', 'car', 'auto', 'camion', 'moto',
        'plate', 'immatriculation', 'matricule', 'plaque', 'vin', 'chassis',
        'or', 'ordre de reparation', 'repair order', 'diagnostic', 'diag', 'obd',
        'vidange', 'frein', 'embrayage', 'distribution', 'pneu', 'pneumatique', 'parallelisme',
        'piece', 'pieces', 'rechange', 'spare part', 'oem', 'baie', 'pont', 'bay',
        'carrosserie', 'peinture', 'sinistre', 'assurance', 'expert', 'controle technique',
        'سياره', 'مركبه', 'ترقيم', 'لوحه', 'رقم هيكل', 'امر تصليح', 'ميكانيك', 'غيار زيت',
        'فرامل', 'عجلات', 'قطع غيار', 'فحص تقني', 'تامين', 'طلاء', 'كراج', 'karaj', 'mikanik',
      ],
    },
  ],
  real_estate: [
    {
      id: 're_agency',
      terms: [
        'property', 'propriete', 'bien', 'biens', 'appartement', 'f2', 'f3', 'f4',
        'villa', 'studio', 'duplex', 'local commercial', 'bureau', 'terrain', 'lot',
        'bail', 'baux', 'lease', 'loyer', 'quittance', 'caution', 'charges',
        'mandat', 'mandate', 'exclusif', 'vente', 'location', 'bon de visite', 'visite',
        'edl', 'etat des lieux', 'acquereur', 'prospect', 'notaire', 'compromis',
        'عقار', 'عقارات', 'شقه', 'فيلا', 'ارض', 'محل', 'عقد ايجار', 'كراء', 'وصل كراء',
        'وكاله', 'معاينه', 'زياره', 'مشتري', 'موثق', '3aqar', 'kra', 'dar',
      ],
    },
  ],
  manufacturing_production: [
    {
      id: 'mfg_factory',
      terms: [
        'bom', 'nomenclature', 'recette', 'formule', 'of', 'ordre de fabrication',
        'production order', 'fabrication', 'atelier', 'ligne', 'machine', 'workcenter',
        'raw material', 'matiere premiere', 'semi fini', 'produit fini', 'lot', 'batch',
        'qc', 'qualite', 'controle', 'ncr', 'non conformite', 'rebut', 'scrap',
        'maintenance', 'panne', 'preventif', 'coupe', 'cutting plan', 'yield', 'rendement',
        'تصنيع', 'انتاج', 'امر انتاج', 'قائمه المواد', 'ماده اوليه', 'منتج نهائي',
        'جوده', 'مراقبه', 'تالف', 'صيانه', 'اله', 'خط انتاج', 'masna3',
      ],
    },
  ],
  legal_accounting: [
    {
      id: 'legal_firm',
      terms: [
        'matter', 'dossier', 'affaire', 'case', 'client', 'partie', 'adversaire',
        'hearing', 'audience', 'tribunal', 'cour', 'juge', 'magistrat', 'jugement', 'arret',
        'deadline', 'delai', 'cpca', 'appel', 'cassation', 'prescription',
        'deed', 'acte', 'notarie', 'minute', 'repertoire', 'procuration', 'statuts', 'vente',
        'escrow', 'sequestre', 'carpa', 'trust', 'huissier', 'constat', 'signification',
        'honoraire', 'provision', 'timesheets', 'temps passe', 'arbitrage',
        'قضيه', 'ملف قضائي', 'محكمه', 'جلسه', 'حكم', 'استئناف', 'اجل قانوني',
        'عقد توثيقي', 'موثق', 'محضر قضائي', 'امانه', 'اتعاب', 'محاماه', 'mo7ami', '9adiya',
      ],
    },
  ],
  logistics_delivery: [
    {
      id: 'courier_ops',
      terms: [
        'parcel', 'colis', 'shipment', 'expedition', 'tracking', 'awb', 'etiquette',
        'manifest', 'manifeste', 'feuille de route', 'bag', 'sac', 'hub', 'tri',
        'courier', 'livreur', 'chauffeur', 'coursier', 'driver', 'vehicule',
        'cod', 'contre remboursement', 'remittance', 'versement', 'decharge',
        'wilaya', 'commune', 'stop desk', 'domicile', 'retour', 'echec', 'pod',
        'طرد', 'طرود', 'شحنه', 'تتبع', 'كيس', 'موزع', 'سائق', 'الدفع عند الاستلام',
        'مرتجع', 'ولايه', 'بلديه', 'توصيل', 'koli', 'tawsil',
      ],
    },
  ],
  construction_contractor: [
    {
      id: 'btp_site',
      terms: [
        'chantier', 'site', 'projet', 'marche', 'appel d offres', 'soumission', 'ods',
        'ordre de service', 'os', 'dgp', 'decompte', 'situation', 'attachement', 'metre',
        'bpu', 'dqe', 'boq', 'bordereau des prix', 'avenant', 'retenue de garantie',
        'beton', 'ferraillage', 'terrassement', 'coulage', 'sous traitant', 'engin',
        'grue', 'pelleteuse', 'hse', 'epi', 'incident', 'accident', 'chef chantier',
        'ورشه', 'مشروع', 'صفقه', 'مناقصه', 'كشف', 'وضعيه اشغال', 'خرسانه', 'معدات',
        'مقاول فرعي', 'امر بالخدمه', 'ملحق', 'سلامه', 'حادث', 'chantiy', 'bni',
      ],
    },
  ],
  agriculture_farming: [
    {
      id: 'agri_farm',
      terms: [
        'parcelle', 'parcel', 'plot', 'hectare', 'serre', 'verger', 'champ',
        'culture', 'crop', 'semis', 'plantation', 'recolte', 'harvest', 'rendement',
        'engrais', 'phytosanitaire', 'pesticide', 'traitement', 'irrigation', 'goutte a goutte',
        'elevage', 'cheptel', 'vache', 'bovin', 'ovin', 'lait', 'traite', 'velage',
        'pont bascule', 'weighbridge', 'pesee', 'tare', 'brut', 'net',
        'chambre froide', 'cold storage', 'calibre', 'caisse', 'campagne',
        'قطعه ارض', 'مزرعه', 'بستان', 'زراعه', 'بذور', 'حصاد', 'جني', 'سماد', 'سقي',
        'مواشي', 'ابفاد', 'ابقار', 'حليب', 'جسر الوزن', 'غرفه تبريد', 'فلاحه', 'fella7a',
      ],
    },
  ],
  rental_booking: [
    {
      id: 'rental_assets',
      terms: [
        'unit', 'unite', 'salle', 'hall', 'terrain', 'stade', 'studio', 'bureau', 'desk',
        'vehicule', 'voiture', 'materiel', 'gear', 'camera', 'sono', 'chapiteau',
        'booking', 'reservation', 'checkin', 'checkout', 'etat des lieux', 'kilometrage',
        'caution', 'deposit', 'garantie', 'assurance', 'controle technique', 'late fee',
        'tarif horaire', 'tarif journalier', 'week end', 'saison', 'pass coworking',
        'قاعه', 'ملعب', 'سياره كراء', 'معدات', 'مكتب مشترك', 'حجز', 'استلام', 'ارجاع',
        'ضمان', 'عربون', 'غرامه تاخير', 'عقد كراء', 'kra', 'hajez',
      ],
    },
  ],
  education_cohort: [
    {
      id: 'edu_academy',
      terms: [
        'course', 'cours', 'matiere', 'module', 'programme', 'cohort', 'cohorte', 'groupe',
        'classe', 'salle', 'instructeur', 'professeur', 'enseignant', 'moniteur',
        'student', 'eleve', 'etudiant', 'candidat', 'parent', 'tuteur', 'famille',
        'admission', 'inscription', 'scolarite', 'tranche', 'echeancier', 'bourse',
        'note', 'examen', 'devoir', 'moyenne', 'bulletin', 'releve', 'absence', 'presence',
        'auto ecole', 'permis', 'code', 'creneau', 'conduite', 'certificat', 'attestation',
        'دوره', 'درس', 'ماده', 'فوج', 'قسم', 'استاذ', 'مدرس', 'تلميذ', 'طالب', 'ولي',
        'تسجيل', 'اقساط', 'نقاط', 'امتحان', 'كشف نقاط', 'غياب', 'حضور', 'سياقه', 'رخصه', 'madrasa',
      ],
    },
  ],
  freelance_solo: [
    {
      id: 'freelance_work',
      terms: [
        'project', 'projet', 'mission', 'deliverable', 'livrable', 'jalon', 'milestone',
        'retainer', 'forfait', 'taux horaire', 'hourly rate', 'chrono', 'timer', 'pomodoro',
        'time log', 'feuille de temps', 'facturable', 'billable', 'proposal', 'proposition',
        'auto entrepreneur', 'cnac', 'casnos', 'ifu', 'plafond', 'contrat', 'nda',
        'traduction', 'assermente', 'sceau', 'photo', 'shooting', 'galerie', 'watermark',
        'مشروع', 'مهمه', 'تسليم', 'مؤقت', 'ساعات العمل', 'عرض عمل', 'مقاول ذاتي',
        'عقد', 'ترجمه', 'مترجم محلف', 'تصوير', 'استوديو', 'معرض صور', 'hoor',
      ],
    },
  ],
  project_milestone: [
    {
      id: 'agency_pm',
      terms: [
        'project', 'projet', 'campagne', 'activation', 'roadshow', 'street marketing',
        'kv', 'key visual', 'crea', 'studio', 'bat', 'bon a tirer', 'print', 'imprimerie',
        'impression', 'stand', 'kakemono', 'flyer', 'bache', 'habillage', 'colisage',
        'talent', 'animateur', 'hotesse', 'superviseur', 'mystery shopper', 'briefing',
        'mission', 'gms', 'supermarche', 'terrain', 'rollcall', 'pointage', 'ccp', 'ndf', 'frais',
        'حمله', 'مشروع', 'ترويج', 'تصميم', 'موافقه طباعه', 'مطبعه', 'معدات عرض',
        'منشط', 'مضيفه', 'مشرف', 'ميدان', 'مهمه ميدانيه', 'حضور', 'مصاريف', 'وكالة',
      ],
    },
  ],
};

/**
 * Verb intent triggers that boost Quick Actions & workflows when present in query.
 */
const VERB_INTENTS: Record<'create' | 'sell' | 'pay' | 'print' | 'task', string[]> = {
  create: [
    'new', 'create', 'add', 'nouveau', 'nouvelle', 'creer', 'ajouter', 'ouvrir', 'open',
    'انشاء', 'اضافه', 'جديد', 'جديده', 'فتح', 'zid', 'dir',
  ],
  sell: [
    'sell', 'checkout', 'cart', 'vendre', 'encaisser', 'caisse', 'ticket', 'panier',
    'بيع', 'كاشير', 'محاسبه سريعه', 'تذكره',
  ],
  pay: [
    'pay', 'settle', 'collect', 'payer', 'encaisser', 'regler', 'verser', 'rembourser',
    'دفع', 'تسديد', 'تحصيل', 'تخليص', 'khalas',
  ],
  print: [
    'print', 'export', 'pdf', 'imprimer', 'exporter', 'telecharger', 'reçu',
    'طباعه', 'تصدير', 'طبع',
  ],
  task: [
    'task', 'todo', 'follow', 'remind', 'tache', 'relance', 'rappeler', 'checklist',
    'مهمه', 'متابعه', 'تذكير',
  ],
};

// Precomputed lookup index: normalized term -> Set<conceptId>
type LookupIndex = Map<string, Set<string>>;
const conceptTermsById = new Map<string, string[]>();
const universalLookup: LookupIndex = new Map();
const categoryLookups = new Map<BusinessCategory, LookupIndex>();
const categoryTermsById = new Map<string, string[]>();
const verbIntentLookup = new Map<string, keyof typeof VERB_INTENTS>();

function registerConceptGroup(
  group: ConceptGroup,
  lookup: LookupIndex,
  bucket: Map<string, string[]>,
  prefix: string
) {
  const key = `${prefix}:${group.id}`;
  const normalizedTerms: string[] = [];
  for (const raw of group.terms) {
    const norm = normalizeSearchText(raw);
    if (!norm) continue;
    if (!normalizedTerms.includes(norm)) normalizedTerms.push(norm);

    const variants = [norm, stripArabicAlPrefix(norm)];
    for (const part of norm.split(' ')) {
      if (part.length >= 3) variants.push(part, stripArabicAlPrefix(part));
    }
    for (const v of variants) {
      if (!v || v.length < 2) continue;
      let set = lookup.get(v);
      if (!set) {
        set = new Set();
        lookup.set(v, set);
      }
      set.add(key);
    }
  }
  bucket.set(key, normalizedTerms);
}

// Build dictionaries once at module initialization (fast ~1ms)
for (const group of UNIVERSAL_CONCEPTS) {
  registerConceptGroup(group, universalLookup, conceptTermsById, 'univ');
}
for (const [cat, groups] of Object.entries(CATEGORY_CONCEPTS) as Array<[BusinessCategory, ConceptGroup[]]>) {
  const catMap: LookupIndex = new Map();
  for (const group of groups) {
    registerConceptGroup(group, catMap, categoryTermsById, `cat_${cat}`);
  }
  categoryLookups.set(cat, catMap);
}
for (const [intent, words] of Object.entries(VERB_INTENTS) as Array<[keyof typeof VERB_INTENTS, string[]]>) {
  for (const w of words) {
    const norm = normalizeSearchText(w);
    if (norm) verbIntentLookup.set(norm, intent);
  }
}

/**
 * Expand a user's normalized query tokens into multilingual AR/FR/EN synonyms,
 * Algerian Arabizi/phonetic forms, and domain-specific terms for the active BusinessCategory.
 * Bounded so query expansion remains O(tokens * ~14) and ultra-fast on 10k+ datasets.
 */
export function expandSearchTokens(
  tokens: string[],
  category: BusinessCategory
): {
  expandedTerms: ExpandedQueryTerm[];
  detectedIntents: Set<keyof typeof VERB_INTENTS>;
} {
  const termMap = new Map<string, ExpandedQueryTerm>();
  const detectedIntents = new Set<keyof typeof VERB_INTENTS>();

  const addTerm = (term: string, weight: number, isOriginal: boolean) => {
    const clean = term.trim();
    if (!clean) return;
    const existing = termMap.get(clean);
    if (!existing || weight > existing.weight) {
      termMap.set(clean, { term: clean, weight, isOriginal: isOriginal || Boolean(existing?.isOriginal) });
    }
  };

  const catLookup = categoryLookups.get(category);

  for (const rawTok of tokens) {
    const tok = normalizeSearchText(rawTok);
    if (!tok) continue;
    addTerm(tok, 1.0, true);

    const stripped = stripArabicAlPrefix(tok);
    if (stripped !== tok) {
      addTerm(stripped, 0.96, true);
    }

    const intentHit = verbIntentLookup.get(tok) || verbIntentLookup.get(stripped);
    if (intentHit) {
      detectedIntents.add(intentHit);
    }

    // Phonetic / Arabizi variants
    const phonetics = normalizeArabiziAndPhonetics(tok);
    for (const p of phonetics) {
      addTerm(p, 0.65, false);
    }

    // Check category-specific domain dictionary first (higher contextual weight)
    if (catLookup) {
      const hitKeys = new Set<string>();
      for (const candidate of [tok, stripped, ...phonetics]) {
        const direct = catLookup.get(candidate);
        if (direct) direct.forEach((k) => hitKeys.add(k));
        // Prefix match on dictionary keys when token len >= 3 (e.g. "ordonn" -> "ordonnance")
        if (candidate.length >= 3) {
          for (const [dictKey, keys] of catLookup.entries()) {
            if (dictKey.startsWith(candidate) && dictKey.length - candidate.length <= 5) {
              keys.forEach((k) => hitKeys.add(k));
            }
          }
        }
      }
      let addedFromCat = 0;
      for (const key of hitKeys) {
        const siblings = categoryTermsById.get(key);
        if (!siblings) continue;
        for (const sib of siblings) {
          addTerm(sib, 0.74, false);
          addedFromCat++;
          if (addedFromCat >= 56) break;
        }
      }
    }

    // Check universal AR/FR/EN concept dictionary
    const univHits = new Set<string>();
    for (const candidate of [tok, stripped, ...phonetics]) {
      const direct = universalLookup.get(candidate);
      if (direct) direct.forEach((k) => univHits.add(k));
      if (candidate.length >= 3) {
        for (const [dictKey, keys] of universalLookup.entries()) {
          if (dictKey.startsWith(candidate) && dictKey.length - candidate.length <= 5) {
            keys.forEach((k) => univHits.add(k));
          }
        }
      }
    }

    let addedFromUniv = 0;
    for (const key of univHits) {
      const siblings = conceptTermsById.get(key);
      if (!siblings) continue;
      for (const sib of siblings) {
        addTerm(sib, 0.68, false);
        addedFromUniv++;
        if (addedFromUniv >= 56) break;
      }
    }
  }

  return {
    expandedTerms: Array.from(termMap.values()),
    detectedIntents,
  };
}
