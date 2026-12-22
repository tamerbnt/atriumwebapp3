import type {
  Business,
  BusinessCategory,
  BusinessSiteRecord,
  SiteCatalogItem,
  SiteShowcaseItem,
} from '../../../types';
import { getCategoryBlueprint } from '../categoryBlueprints';

/**
 * QA & automated test fixtures ONLY (extracted verbatim from the 16 PDF mockups).
 * NEVER import this module as runtime defaults for new production businesses.
 */
export interface CategoryMockupFixture {
  category: BusinessCategory;
  brandName: string;
  heroTitleFr: string;
  heroSubtitleFr: string;
  navItemsFr: string[];
  ctaLabelFr: string;
  scheduleSlots?: Array<{ day: string; time: string; activity: string; coach?: string }>;
  plans?: Array<{ title: string; price: number; currency: string; perks: string[] }>;
  priceRows?: Array<{ title: string; meta: string; priceLabel: string; priceNumber: number }>;
  listings?: Array<{ title: string; meta: string; badge: string; price: number; currency: string; stock?: number }>;
  featureCards?: Array<{ title: string; desc: string; tag?: string }>;
  featureCardsSecondary?: Array<{ title: string; desc: string }>;
  steps?: Array<{ code: string; title: string; desc: string }>;
  milestones?: Array<{ code: string; title: string; desc: string }>;
  team?: Array<{ name: string; role: string }>;
  stats?: Array<{ num: number; suffix?: string; label: string }>;
  testimonials?: Array<{ quote: string; author: string }>;
  faqs?: Array<{ q: string; a: string }>;
  logoStrip?: string[];
  galleryLabels?: string[];
  hoursLines?: Array<{ day: string; value: string }>;
  addressFr?: string;
}

const DEFAULT_REVIEWS = [
  { quote: '“Un accueil chaleureux et un résultat à la hauteur.”', author: 'Sarah C.' },
  { quote: '“Rapide, clair, et tout se fait en ligne.”', author: 'Karim B.' },
  { quote: '“Je recommande sans hésiter à mon entourage.”', author: 'Amel D.' },
];

export const CATEGORY_TEST_FIXTURES: Record<BusinessCategory, CategoryMockupFixture> = {
  membership_session: {
    category: 'membership_session',
    brandName: 'STUDIO ÉLAN',
    heroTitleFr: 'BOUGEZ ENSEMBLE, À VOTRE RYTHME',
    heroSubtitleFr: 'Réservez vos séances, suivez votre abonnement et retrouvez votre coach, depuis un seul espace.',
    navItemsFr: ['Séances', 'Abonnements', 'Coachs', 'Tarifs', 'Contact'],
    ctaLabelFr: 'Voir les abonnements',
    scheduleSlots: [
      { day: 'LUN', time: '07:00', activity: 'Yoga' },
      { day: 'MAR', time: '12:30', activity: 'Renfo' },
      { day: 'MER', time: '07:00', activity: 'Yoga' },
      { day: 'JEU', time: '12:30', activity: 'Renfo' },
      { day: 'VEN', time: '07:00', activity: 'Yoga' },
      { day: 'SAM', time: '07:00', activity: 'Cardio' },
      { day: 'LUN', time: '18:30', activity: 'Cardio' },
      { day: 'MAR', time: '18:30', activity: 'Yoga' },
      { day: 'MER', time: '18:30', activity: 'Cardio' },
      { day: 'JEU', time: '18:30', activity: 'Pilates' },
      { day: 'VEN', time: '18:30', activity: 'Renfo' },
      { day: 'MAR', time: '20:00', activity: 'Pilates' },
      { day: 'JEU', time: '20:00', activity: 'Cardio' },
      { day: 'SAM', time: '20:00', activity: 'Yoga' },
    ],
    plans: [
      { title: 'DÉCOUVERTE', price: 19, currency: 'EUR', perks: ['4 séances', '1 coach'] },
      { title: 'RÉGULIER', price: 49, currency: 'EUR', perks: ['12 séances', 'Tous les coachs', 'Annulation en ligne'] },
      { title: 'ILLIMITÉ', price: 79, currency: 'EUR', perks: ['Séances illimitées', '2 invités par mois'] },
    ],
    team: [
      { name: 'LINA R.', role: 'Yoga et Pilates' },
      { name: 'YANIS T.', role: 'Renforcement' },
      { name: 'SOFIAN K.', role: 'Cardio' },
      { name: 'OMAR H.', role: 'Remise en forme' },
    ],
    stats: [
      { num: 42, label: 'séances par semaine' },
      { num: 4, label: 'coachs diplômés' },
      { num: 98, suffix: '%', label: 'de membres satisfaits' },
      { num: 7, suffix: ' j/7', label: 'réservation en ligne' },
    ],
    testimonials: DEFAULT_REVIEWS,
    faqs: [
      { q: 'Puis-je annuler une séance ?', a: 'Oui, jusqu’à 2 heures avant depuis votre espace membre.' },
      { q: 'Y a-t-il une séance d’essai ?', a: 'Oui, la première séance découverte est offerte sur réservation.' },
      { q: 'Comment suspendre mon abonnement ?', a: 'Depuis votre compte ou directement à l’accueil 48h à l’avance.' },
      { q: 'Puis-je venir avec un ami ?', a: 'La formule Illimitée inclut 2 invitations offertes chaque mois.' },
    ],
  },

  appointment_service: {
    category: 'appointment_service',
    brandName: 'MAISON LUMI',
    heroTitleFr: 'PRENEZ RENDEZ-VOUS EN 30 SECONDES',
    heroSubtitleFr: 'Choisissez votre soin, votre créneau et votre praticien. Confirmation immédiate par message.',
    navItemsFr: ['Services', 'Équipe', 'Galerie', 'Avis', 'Rendez-vous'],
    ctaLabelFr: 'Prendre rendez-vous',
    priceRows: [
      { title: 'COUPE ET COIFFAGE', meta: '45 min', priceLabel: '35 €', priceNumber: 35 },
      { title: 'COLORATION', meta: '1h30', priceLabel: '70 €', priceNumber: 70 },
      { title: 'SOIN DU VISAGE', meta: '1h', priceLabel: '55 €', priceNumber: 55 },
      { title: 'MANUCURE', meta: '45 min', priceLabel: '30 €', priceNumber: 30 },
      { title: 'MASSAGE RELAXANT', meta: '1h', priceLabel: '60 €', priceNumber: 60 },
      { title: 'BRUSHING', meta: '30 min', priceLabel: '25 €', priceNumber: 25 },
    ],
    team: [
      { name: 'NORA', role: 'Coloriste' },
      { name: 'SAMIR', role: 'Coiffeur' },
      { name: 'INÈS', role: 'Esthéticienne' },
      { name: 'WALID', role: 'Barbier' },
    ],
    galleryLabels: ['Balayage', 'Coupe courte', 'Soin visage', 'Manucure', 'Mariage'],
    testimonials: DEFAULT_REVIEWS,
    addressFr: '12 rue des Jardins, centre-ville',
    hoursLines: [
      { day: 'Lun à Ven', value: '9h–19h' },
      { day: 'Samedi', value: '9h–18h' },
      { day: 'Dimanche', value: 'Fermé' },
    ],
  },

  pos_inventory: {
    category: 'pos_inventory',
    brandName: 'MAISON ATLAS',
    heroTitleFr: 'TOUT LE MAGASIN, EN LIGNE ET EN STOCK',
    heroSubtitleFr: 'Parcourez les nouveautés, vérifiez la disponibilité en magasin et retirez votre commande en une heure.',
    navItemsFr: ['Nouveautés', 'Catégories', 'Promotions', 'Magasin', 'Contact'],
    ctaLabelFr: 'Voir la boutique',
    featureCards: [
      { title: 'FEMME', desc: 'Vêtements et accessoires' },
      { title: 'HOMME', desc: 'Basiques et tendances' },
      { title: 'MAISON', desc: 'Déco et linge' },
      { title: 'CADEAUX', desc: 'Idées pour toutes occasions' },
    ],
    listings: [
      { title: 'VESTE EN LIN', meta: 'Beige · 5 tailles', badge: 'En stock', price: 49, currency: 'EUR', stock: 12 },
      { title: 'SAC CABAS', meta: 'Cuir végétal', badge: 'En stock', price: 39, currency: 'EUR', stock: 8 },
      { title: 'PLAID TISSÉ', meta: 'Coton · 130×170', badge: 'Dernières pièces', price: 29, currency: 'EUR', stock: 2 },
      { title: 'LAMPE CÉRAMIQUE', meta: 'Blanc mat', badge: 'En stock', price: 45, currency: 'EUR', stock: 15 },
    ],
    steps: [
      { code: '01', title: 'CHOISISSEZ', desc: 'Ajoutez vos articles au panier.' },
      { code: '02', title: 'PAYEZ', desc: 'En ligne ou au retrait.' },
      { code: '03', title: 'RECEVEZ L’ALERTE', desc: 'Votre commande est prête en 1h.' },
      { code: '04', title: 'RÉCUPÉREZ', desc: 'Présentez votre code en caisse.' },
    ],
    stats: [
      { num: 2400, label: 'références en stock' },
      { num: 1, suffix: ' h', label: 'délai de retrait' },
      { num: 30, suffix: ' j', label: 'pour échanger' },
      { num: 4.8, suffix: '/5', label: 'note clients' },
    ],
    testimonials: DEFAULT_REVIEWS,
    addressFr: '48 avenue de la Liberté, centre commercial',
    hoursLines: [
      { day: 'Lun à Sam', value: '10h–20h' },
      { day: 'Dimanche', value: '11h–18h' },
      { day: 'Retrait', value: 'Jusqu’à 19h30' },
    ],
  },

  project_milestone: {
    category: 'project_milestone',
    brandName: 'ATELIER PIVOT',
    heroTitleFr: 'DU BRIEF À LA LIVRAISON, ÉTAPE PAR ÉTAPE',
    heroSubtitleFr: 'Suivez chaque jalon de votre projet, validez au fil de l’eau et gardez toujours la main sur le calendrier.',
    navItemsFr: ['Services', 'Projets', 'Méthode', 'Équipe', 'Contact'],
    ctaLabelFr: 'Démarrer un projet',
    featureCards: [
      { title: 'IDENTITÉ VISUELLE', desc: 'Logo, charte et supports.' },
      { title: 'SITE ET APPLICATION', desc: 'Conception et développement.' },
      { title: 'CONTENU', desc: 'Photo, vidéo et rédaction.' },
    ],
    milestones: [
      { code: '01', title: 'BRIEF', desc: 'Cadrage et objectifs' },
      { code: '02', title: 'CONCEPT', desc: 'Pistes et validation' },
      { code: '03', title: 'PRODUCTION', desc: 'Création et itérations' },
      { code: '04', title: 'RECETTE', desc: 'Tests et corrections' },
      { code: '05', title: 'LIVRAISON', desc: 'Mise en ligne' },
    ],
    galleryLabels: ['Marque café', 'Site coopérative', 'Application livraison', 'Packaging', 'Campagne'],
    team: [
      { name: 'LAMIA', role: 'Direction de projet' },
      { name: 'RAYAN', role: 'Design' },
      { name: 'INÈS', role: 'Développement' },
      { name: 'MALIK', role: 'Contenu' },
    ],
    testimonials: DEFAULT_REVIEWS,
  },

  rental_booking: {
    category: 'rental_booking',
    brandName: 'LOCAPLUS',
    heroTitleFr: 'RÉSERVEZ EN QUELQUES CLICS, RÉCUPÉREZ EN QUELQUES MINUTES',
    heroSubtitleFr: 'Vérifiez les disponibilités en direct, choisissez vos dates et payez un acompte pour bloquer votre réservation.',
    navItemsFr: ['Catalogue', 'Disponibilités', 'Tarifs', 'Conditions', 'Contact'],
    ctaLabelFr: 'Vérifier les dates',
    listings: [
      { title: 'CITADINE 5 PLACES', meta: 'Climatisée · manuelle', badge: 'Libre', price: 35, currency: 'EUR' },
      { title: 'UTILITAIRE 12 M³', meta: 'Diesel · 3 places', badge: 'Libre', price: 60, currency: 'EUR' },
      { title: 'PERCEUSE PRO', meta: 'Kit complet', badge: 'Libre', price: 12, currency: 'EUR' },
      { title: 'TENTE 6 PERSONNES', meta: 'Montage rapide', badge: 'Dernière', price: 18, currency: 'EUR' },
    ],
    steps: [
      { code: '01', title: 'CHOISISSEZ', desc: 'Dates et article.' },
      { code: '02', title: 'RÉSERVEZ', desc: 'Acompte en ligne.' },
      { code: '03', title: 'RÉCUPÉREZ', desc: 'Présentez votre code.' },
      { code: '04', title: 'RENDEZ', desc: 'Contrôle et caution restituée.' },
    ],
    featureCards: [
      { title: 'ASSURANCE DE BASE', desc: 'Dommages couverts selon contrat.' },
      { title: 'ASSISTANCE', desc: 'Un numéro unique, 7j/7.' },
      { title: 'ANNULATION', desc: 'Gratuite jusqu’à 48h avant.' },
    ],
    faqs: [
      { q: 'Quelle caution est demandée ?', a: 'Elle dépend de la catégorie et est affichée avant paiement.' },
      { q: 'Où récupérer l’article ?', a: 'À notre dépôt (Zone d’activités, entrée B) aux horaires indiqués.' },
      { q: 'Puis-je modifier mes dates ?', a: 'Oui, sans frais jusqu’à 48 heures avant le retrait.' },
      { q: 'Quels documents fournir ?', a: 'Pièce d’identité et justificatif de domicile ou permis.' },
    ],
    addressFr: 'Zone d’activités, entrée B',
    hoursLines: [
      { day: 'Lun à Ven', value: '8h–18h' },
      { day: 'Samedi', value: '9h–13h' },
      { day: 'Retours', value: 'Jusqu’à 18h30' },
    ],
  },

  education_cohort: {
    category: 'education_cohort',
    brandName: 'ACADÉMIE CAP',
    heroTitleFr: 'APPRENEZ EN GROUPE, AVANCEZ ENSEMBLE',
    heroSubtitleFr: 'Des promotions à effectif limité, un programme semaine par semaine et des formateurs qui suivent chacun de vos progrès.',
    navItemsFr: ['Formations', 'Sessions', 'Programme', 'Formateurs', 'Inscription'],
    ctaLabelFr: 'Voir les sessions',
    listings: [
      { title: 'DESIGN NUMÉRIQUE', meta: 'Début 12 janv. · 8 semaines', badge: '6 places', price: 690, currency: 'EUR', stock: 6 },
      { title: 'COMPTABILITÉ PRATIQUE', meta: 'Début 19 janv. · 6 semaines', badge: '12 places', price: 520, currency: 'EUR', stock: 12 },
      { title: 'MARKETING LOCAL', meta: 'Début 2 févr. · 5 semaines', badge: 'Complet', price: 450, currency: 'EUR', stock: 0 },
      { title: 'ANGLAIS PRO', meta: 'Début 9 févr. · 10 semaines', badge: '9 places', price: 380, currency: 'EUR', stock: 9 },
    ],
    milestones: [
      { code: 'SEM. 1–2', title: 'Bases et outils', desc: 'Prise en main et méthode' },
      { code: 'SEM. 3–4', title: 'Pratique en groupe', desc: 'Ateliers guidés' },
      { code: 'SEM. 5–6', title: 'Projet fil rouge', desc: 'Cas réel accompagné' },
      { code: 'SEM. 7', title: 'Soutenance', desc: 'Présentation devant jury' },
      { code: 'SEM. 8', title: 'Certification', desc: 'Remise du certificat' },
    ],
    team: [
      { name: 'DR SANA M.', role: 'Responsable pédagogique' },
      { name: 'ADEL N.', role: 'Design' },
      { name: 'MERIEM L.', role: 'Gestion' },
      { name: 'JOHN P.', role: 'Langues' },
    ],
    stats: [
      { num: 92, suffix: '%', label: 'terminent la session' },
      { num: 4.7, suffix: '/5', label: 'satisfaction' },
      { num: 20, label: 'places par promotion' },
      { num: 6, label: 'mois pour trouver un poste' },
    ],
    testimonials: DEFAULT_REVIEWS,
    faqs: [
      { q: 'Faut-il un niveau minimum ?', a: 'Non, chaque programme indique ses prérequis.' },
      { q: 'Les cours sont-ils enregistrés ?', a: 'Oui, les replays restent accessibles 6 mois.' },
      { q: 'Puis-je payer en plusieurs fois ?', a: 'Oui, jusqu’à 3 mensualités sans frais.' },
      { q: 'Délivrez-vous un certificat ?', a: 'Oui, après validation du projet fil rouge.' },
    ],
  },

  freelance_solo: {
    category: 'freelance_solo',
    brandName: 'NADIA BENALI',
    heroTitleFr: 'JE CONÇOIS DES IDENTITÉS QUI SE REMARQUENT',
    heroSubtitleFr: 'Branding, sites et supports imprimés pour les petites entreprises qui veulent une image claire et durable.',
    navItemsFr: ['Services', 'Travaux', 'Méthode', 'Tarifs', 'Contact'],
    ctaLabelFr: 'Parlons de votre projet',
    featureCards: [
      { title: 'IDENTITÉ DE MARQUE', desc: 'Logo, couleurs, typographie.' },
      { title: 'SITE VITRINE', desc: 'Conçu pour être rapide et clair.' },
      { title: 'SUPPORTS', desc: 'Cartes, affiches, réseaux sociaux.' },
    ],
    galleryLabels: ['Café Coka', 'Boulangerie Nour', 'Coopérative Atlas', 'Studio Yoga', 'Épicerie fine'],
    steps: [
      { code: '01', title: 'ÉCOUTE', desc: 'Un appel pour comprendre vos besoins.' },
      { code: '02', title: 'PISTES', desc: 'Trois directions à comparer.' },
      { code: '03', title: 'AFFINAGE', desc: 'Ajustements jusqu’à validation.' },
      { code: '04', title: 'LIVRAISON', desc: 'Fichiers et guide d’utilisation.' },
    ],
    testimonials: DEFAULT_REVIEWS,
    plans: [
      { title: 'ESSENTIEL', price: 450, currency: 'EUR', perks: ['Logo', '2 variantes'] },
      { title: 'COMPLET', price: 1200, currency: 'EUR', perks: ['Identité complète', 'Charte', 'Supports de base'] },
      { title: 'SUR MESURE', price: 0, currency: 'EUR', perks: ['Projet à définir', 'Accompagnement'] },
    ],
  },

  trading_commercial: {
    category: 'trading_commercial',
    brandName: 'COMPTOIR SAHEL',
    heroTitleFr: 'VOS APPROVISIONNEMENTS, AU BON PRIX, AU BON MOMENT',
    heroSubtitleFr: 'Une gamme claire, des tarifs par volume affichés et des devis en moins d’une journée pour les professionnels.',
    navItemsFr: ['Gammes', 'Tarifs pro', 'Livraison', 'Partenaires', 'Contact'],
    ctaLabelFr: 'Demander un devis',
    featureCards: [
      { title: 'ALIMENTAIRE', desc: 'Épicerie, conserves, huiles.' },
      { title: 'EMBALLAGE', desc: 'Cartons, sacs, films.' },
      { title: 'ENTRETIEN', desc: 'Produits professionnels.' },
      { title: 'ÉQUIPEMENT', desc: 'Petit matériel de restauration.' },
    ],
    priceRows: [
      { title: 'DE 1 À 49 UNITÉS', meta: 'Prix catalogue', priceLabel: '100 %', priceNumber: 100 },
      { title: 'DE 50 À 199 UNITÉS', meta: 'Remise volume', priceLabel: '−8 %', priceNumber: 92 },
      { title: 'DE 200 À 499 UNITÉS', meta: 'Remise négoce', priceLabel: '−14 %', priceNumber: 86 },
      { title: '500 UNITÉS ET PLUS', meta: 'Sur devis', priceLabel: '−18 %', priceNumber: 82 },
    ],
    logoStrip: ['HÔTEL PALMIER', 'RESTO OASIS', 'ÉPICERIE NOUR', 'TRAITEUR SIDI', 'CANTINE ATLAS'],
    steps: [
      { code: '01', title: 'DEMANDEZ', desc: 'Liste ou catalogue.' },
      { code: '02', title: 'RECEVEZ', desc: 'Devis sous 24h.' },
      { code: '03', title: 'VALIDEZ', desc: 'Commande confirmée.' },
      { code: '04', title: 'LIVRAISON', desc: 'Créneau choisi ensemble.' },
    ],
    stats: [
      { num: 850, label: 'clients professionnels' },
      { num: 24, suffix: ' h', label: 'délai de devis' },
      { num: 3000, label: 'références' },
      { num: 98, suffix: '%', label: 'livraisons à l’heure' },
    ],
  },

  medical_clinic: {
    category: 'medical_clinic',
    brandName: 'CLINIQUE HORIZON',
    heroTitleFr: 'DES SOINS DE PROXIMITÉ, SUR RENDEZ-VOUS',
    heroSubtitleFr: 'Prenez rendez-vous avec le bon médecin, préparez votre visite et retrouvez vos informations en toute sécurité.',
    navItemsFr: ['Spécialités', 'Médecins', 'Rendez-vous', 'Patients', 'Contact'],
    ctaLabelFr: 'Prendre rendez-vous',
    featureCards: [
      { title: 'MÉDECINE GÉNÉRALE', desc: 'Suivi et prévention.' },
      { title: 'PÉDIATRIE', desc: 'Soins des enfants.' },
      { title: 'GYNÉCOLOGIE', desc: 'Suivi et conseils.' },
      { title: 'CARDIOLOGIE', desc: 'Bilans et dépistage.' },
    ],
    featureCardsSecondary: [
      { title: 'DOCUMENTS', desc: 'Carte d’identité et ordonnances.' },
      { title: 'ASSURANCES', desc: 'Mutuelles acceptées affichées.' },
      { title: 'RÉSULTATS', desc: 'Accès sécurisé en ligne.' },
    ],
    team: [
      { name: 'DR AMINE S.', role: 'Médecine générale' },
      { name: 'DR LEILA F.', role: 'Pédiatrie' },
      { name: 'DR KARIM Z.', role: 'Cardiologie' },
      { name: 'DR YASMINE B.', role: 'Gynécologie' },
    ],
    addressFr: 'En cas d’urgence vitale, appelez les secours.',
    hoursLines: [
      { day: 'Lun à Ven', value: '8h–19h' },
      { day: 'Samedi', value: '8h–14h' },
      { day: 'Urgences', value: 'Orientation 24h/24' },
    ],
    faqs: [
      { q: 'Comment annuler un rendez-vous ?', a: 'Depuis votre confirmation, jusqu’à 4h avant.' },
      { q: 'Faut-il une ordonnance ?', a: 'Non pour la médecine générale, recommandée pour les spécialistes.' },
      { q: 'Ces données sont-elles protégées ?', a: 'Oui, dossier médical hébergé sur infrastructure sécurisée.' },
      { q: 'Acceptez-vous les nouveaux patients ?', a: 'Oui, directement via le calendrier en ligne.' },
    ],
  },

  legal_accounting: {
    category: 'legal_accounting',
    brandName: 'CABINET RIVIÈRE',
    heroTitleFr: 'DES CONSEILS CLAIRS POUR DES DÉCISIONS SÛRES',
    heroSubtitleFr: 'Création d’entreprise, comptabilité, fiscalité et contentieux : un interlocuteur unique et des honoraires annoncés.',
    navItemsFr: ['Domaines', 'Équipe', 'Méthode', 'Honoraires', 'Contact'],
    ctaLabelFr: 'Première consultation',
    featureCards: [
      { title: 'CRÉATION D’ENTREPRISE', desc: 'Statuts et formalités.' },
      { title: 'COMPTABILITÉ', desc: 'Tenue, bilans, déclarations.' },
      { title: 'FISCALITÉ', desc: 'Optimisation et contrôle.' },
      { title: 'DROIT COMMERCIAL', desc: 'Contrats et litiges.' },
    ],
    steps: [
      { code: '01', title: 'ÉCOUTE', desc: 'Un premier échange confidentiel.' },
      { code: '02', title: 'ANALYSE', desc: 'Diagnostic et options claires.' },
      { code: '03', title: 'PROPOSITION', desc: 'Honoraires annoncés.' },
      { code: '04', title: 'SUIVI', desc: 'Point régulier et rapport.' },
    ],
    team: [
      { name: 'ME RIVIÈRE', role: 'Droit des affaires' },
      { name: 'MME HADDAD', role: 'Expert-comptable' },
      { name: 'M. BENALI', role: 'Fiscaliste' },
      { name: 'MME SAÏDI', role: 'Juriste' },
    ],
    stats: [
      { num: 20, label: 'ans d’expérience' },
      { num: 1200, label: 'dossiers traités' },
      { num: 48, suffix: ' h', label: 'délai de réponse' },
      { num: 4, label: 'domaines couverts' },
    ],
    faqs: [
      { q: 'Comment sont calculés vos honoraires ?', a: 'Au forfait ou au temps passé, annoncés par écrit.' },
      { q: 'Intervenez-vous pour les particuliers ?', a: 'Oui, sur les dossiers fiscaux et patrimoniaux.' },
      { q: 'Ces informations restent-elles confidentielles ?', a: 'Strictement couvertes par le secret professionnel.' },
      { q: 'Peut-on se voir à distance ?', a: 'Oui, en visioconférence sur rendez-vous.' },
    ],
  },

  auto_garage: {
    category: 'auto_garage',
    brandName: 'GARAGE MERIDIAN',
    heroTitleFr: 'VOTRE VOITURE ENTRE EN BONNES MAINS',
    heroSubtitleFr: 'Devis clair avant travaux, suivi de l’intervention et véhicules d’occasion contrôlés. Prenez rendez-vous en ligne.',
    navItemsFr: ['Services', 'Atelier', 'Véhicules', 'Avis', 'Contact'],
    ctaLabelFr: 'Rendez-vous atelier',
    priceRows: [
      { title: 'VIDANGE ET FILTRES', meta: 'Huile et filtres inclus', priceLabel: 'à partir de 69 €', priceNumber: 69 },
      { title: 'FREINAGE', meta: 'Plaquettes et disques', priceLabel: 'à partir de 120 €', priceNumber: 120 },
      { title: 'PNEUS', meta: 'Montage et équilibrage', priceLabel: 'à partir de 25 €', priceNumber: 25 },
      { title: 'DIAGNOSTIC', meta: 'Lecture électronique', priceLabel: '39 €', priceNumber: 39 },
      { title: 'CLIMATISATION', meta: 'Recharge et contrôle', priceLabel: 'à partir de 79 €', priceNumber: 79 },
      { title: 'CONTRÔLE AVANT ACHAT', meta: 'Rapport détaillé', priceLabel: '59 €', priceNumber: 59 },
    ],
    listings: [
      { title: 'CITADINE 2019', meta: '62 000 km · essence', badge: 'Contrôlée', price: 9800, currency: 'EUR' },
      { title: 'BERLINE 2018', meta: '88 000 km · diesel', badge: 'Contrôlée', price: 12400, currency: 'EUR' },
      { title: 'SUV 2020', meta: '41 000 km · hybride', badge: 'Nouveau', price: 18900, currency: 'EUR' },
      { title: 'UTILITAIRE 2017', meta: '110 000 km · diesel', badge: 'Contrôlé', price: 11200, currency: 'EUR' },
    ],
    stats: [
      { num: 15, label: 'ans d’expérience' },
      { num: 6000, label: 'véhicules entretenus' },
      { num: 12, suffix: ' mois', label: 'garantie pièces' },
      { num: 4.8, suffix: '/5', label: 'avis clients' },
    ],
    testimonials: DEFAULT_REVIEWS,
    addressFr: 'Route nationale, zone d’activités',
    hoursLines: [
      { day: 'Lun à Ven', value: '8h–18h' },
      { day: 'Samedi', value: '8h–13h' },
      { day: 'Dimanche', value: 'Fermé' },
    ],
  },

  real_estate: {
    category: 'real_estate',
    brandName: 'IMMO CÈDRE',
    heroTitleFr: 'TROUVEZ LE BIEN QUI VOUS RESSEMBLE',
    heroSubtitleFr: 'Recherchez par quartier, budget et nombre de pièces. Visitez avec un agent qui connaît vraiment le secteur.',
    navItemsFr: ['Acheter', 'Louer', 'Vendre', 'Agents', 'Contact'],
    ctaLabelFr: 'Voir les biens',
    listings: [
      { title: 'APPARTEMENT F3', meta: '78 m² · centre-ville', badge: 'Vente', price: 185000, currency: 'EUR' },
      { title: 'VILLA 5 PIÈCES', meta: '240 m² · jardin', badge: 'Vente', price: 420000, currency: 'EUR' },
      { title: 'STUDIO MEUBLÉ', meta: '28 m² · proche tram', badge: 'Location', price: 450, currency: 'EUR' },
      { title: 'LOCAL COMMERCIAL', meta: '65 m² · rue passante', badge: 'Location', price: 900, currency: 'EUR' },
    ],
    featureCards: [
      { title: 'CENTRE-VILLE', desc: 'Commerces et transports.' },
      { title: 'LES JARDINS', desc: 'Calme et familial.' },
      { title: 'PORT', desc: 'Vue et animation.' },
    ],
    team: [
      { name: 'HANA M.', role: 'Ventes' },
      { name: 'RACHID L.', role: 'Locations' },
      { name: 'SOUAD T.', role: 'Estimations' },
      { name: 'IDIR N.', role: 'Gestion' },
    ],
    testimonials: DEFAULT_REVIEWS,
  },

  manufacturing_production: {
    category: 'manufacturing_production',
    brandName: 'FORGES ATLAS',
    heroTitleFr: 'PRODUCTION FIABLE, DÉLAIS TENUS',
    heroSubtitleFr: 'Fabrication en série ou sur plan, contrôle qualité à chaque étape et suivi de commande en ligne.',
    navItemsFr: ['Capacités', 'Produits', 'Qualité', 'Références', 'Contact'],
    ctaLabelFr: 'Demander un devis',
    featureCards: [
      { title: 'DÉCOUPE', desc: 'Tôlerie et usinage.' },
      { title: 'ASSEMBLAGE', desc: 'Soudure et montage.' },
      { title: 'FINITION', desc: 'Peinture et traitement.' },
      { title: 'CONTRÔLE', desc: 'Mesures et essais.' },
    ],
    galleryLabels: ['Ligne d’assemblage', 'Découpe laser', 'Finition', 'Contrôle qualité', 'Expédition'],
    steps: [
      { code: '01', title: 'PLAN', desc: 'Étude du cahier des charges.' },
      { code: '02', title: 'PROTOTYPE', desc: 'Validation du premier modèle.' },
      { code: '03', title: 'SÉRIE', desc: 'Production planifiée.' },
      { code: '04', title: 'LIVRAISON', desc: 'Contrôle et expédition.' },
    ],
    stats: [
      { num: 99, suffix: '%', label: 'conformité en sortie' },
      { num: 12, label: 'machines de production' },
      { num: 48, suffix: ' h', label: 'délai de prototype' },
      { num: 25, label: 'ans d’expérience' },
    ],
    logoStrip: ['GROUPE NORD', 'AGRO SUD', 'BÂTIPRO', 'MEUBLES ATLAS', 'TRANSPORT EST'],
  },

  logistics_delivery: {
    category: 'logistics_delivery',
    brandName: 'RAPIDO EXPRESS',
    heroTitleFr: 'CHAQUE COLIS, SUIVI DE A À Z',
    heroSubtitleFr: 'Enlèvement, transport et livraison avec un suivi en direct et une preuve de remise pour chaque envoi.',
    navItemsFr: ['Services', 'Suivi', 'Zones', 'Tarifs', 'Contact'],
    ctaLabelFr: 'Suivre un colis',
    featureCards: [
      { title: 'EXPRESS', desc: 'Livraison le jour même.' },
      { title: 'STANDARD', desc: 'Livraison en 24 à 48h.' },
      { title: 'PALETTES', desc: 'Transport de charges lourdes.' },
    ],
    featureCardsSecondary: [
      { title: 'CENTRE', desc: 'Livraison en 2h.' },
      { title: 'PÉRIPHÉRIE', desc: 'Livraison en 24h.' },
      { title: 'NATIONAL', desc: 'Livraison en 48 à 72h.' },
    ],
    plans: [
      { title: 'COLIS LÉGER', price: 5, currency: 'EUR', perks: ['Preuve de remise', 'Suivi inclus'] },
      { title: 'COLIS STANDARD', price: 9, currency: 'EUR', perks: ['Enlèvement gratuit', 'Suivi inclus', 'Assurance de base'] },
      { title: 'PALETTE', price: 0, currency: 'EUR', perks: ['Livraison datée', 'Chargement'] },
    ],
    stats: [
      { num: 98, suffix: '%', label: 'livrés à l’heure' },
      { num: 45, label: 'véhicules' },
      { num: 12000, label: 'colis par mois' },
      { num: 24, suffix: '/7', label: 'suivi en ligne' },
    ],
    faqs: [
      { q: 'Où trouver mon numéro de suivi ?', a: 'Il est envoyé par message dès l’enlèvement.' },
      { q: 'Livrez-vous le week-end ?', a: 'Oui, le samedi matin dans toute la zone centre.' },
      { q: 'Que faire si je suis absent ?', a: 'Reprogrammez votre créneau directement via le lien reçu.' },
      { q: 'Comment assurer un colis ?', a: 'L’assurance de base est incluse et extensible à la valeur déclarée.' },
    ],
  },

  construction_contractor: {
    category: 'construction_contractor',
    brandName: 'BÂTISSEURS DU NORD',
    heroTitleFr: 'CONSTRUIRE, RÉNOVER, LIVRER À LA DATE PROMISE',
    heroSubtitleFr: 'Gros œuvre, finitions et rénovation : un planning de chantier partagé et un devis détaillé poste par poste.',
    navItemsFr: ['Métiers', 'Chantiers', 'Étapes', 'Garanties', 'Contact'],
    ctaLabelFr: 'Estimation gratuite',
    featureCards: [
      { title: 'GROS ŒUVRE', desc: 'Fondations, murs, dalles.' },
      { title: 'RÉNOVATION', desc: 'Intérieur et extérieur.' },
      { title: 'FINITIONS', desc: 'Peinture, sols, menuiserie.' },
    ],
    galleryLabels: ['Villa familiale', 'Rénovation appartement', 'Local commercial', 'Extension', 'Façade'],
    milestones: [
      { code: '01', title: 'VISITE', desc: 'Relevés et conseils' },
      { code: '02', title: 'DEVIS', desc: 'Poste par poste' },
      { code: '03', title: 'CHANTIER', desc: 'Suivi hebdomadaire' },
      { code: '04', title: 'RÉCEPTION', desc: 'Contrôle final' },
      { code: '05', title: 'GARANTIE', desc: 'Suivi après livraison' },
    ],
    stats: [
      { num: 10, suffix: ' ans', label: 'garantie décennale' },
      { num: 180, label: 'chantiers livrés' },
      { num: 1, suffix: ' / sem', label: 'point d’avancement' },
      { num: 100, suffix: '%', label: 'devis détaillés' },
    ],
    testimonials: DEFAULT_REVIEWS,
  },

  agriculture_farming: {
    category: 'agriculture_farming',
    brandName: 'FERME DES OLIVIERS',
    heroTitleFr: 'DU CHAMP À VOTRE TABLE',
    heroSubtitleFr: 'Fruits, légumes et huiles cultivés ici, récoltés à la demande. Commandez un panier et récupérez-le à la ferme ou en point relais.',
    navItemsFr: ['Produits', 'Paniers', 'Ferme', 'Retrait', 'Contact'],
    ctaLabelFr: 'Commander un panier',
    listings: [
      { title: 'TOMATES ANCIENNES', meta: 'Le kilo', badge: 'Récolte du jour', price: 3.5, currency: 'EUR' },
      { title: 'HUILE D’OLIVE', meta: 'Bouteille 1L', badge: 'Pressée ici', price: 9, currency: 'EUR' },
      { title: 'MIEL DE MONTAGNE', meta: 'Pot 500g', badge: 'Local', price: 7, currency: 'EUR' },
      { title: 'ORANGES', meta: 'Le kilo', badge: 'De saison', price: 2, currency: 'EUR' },
    ],
    plans: [
      { title: 'PETIT PANIER', price: 15, currency: 'EUR', perks: ['5 légumes', '1 fruit'] },
      { title: 'PANIER FAMILLE', price: 28, currency: 'EUR', perks: ['8 légumes', '3 fruits', 'Œufs'] },
      { title: 'PANIER GOURMAND', price: 40, currency: 'EUR', perks: ['Légumes et fruits', 'Huile ou miel', 'Œufs'] },
    ],
    steps: [
      { code: '01', title: 'CHOISISSEZ', desc: 'Votre panier ou vos produits.' },
      { code: '02', title: 'RÉSERVEZ', desc: 'Jusqu’au mardi soir.' },
      { code: '03', title: 'RÉCOLTONS', desc: 'Le jour du retrait.' },
      { code: '04', title: 'RÉCUPÉREZ', desc: 'À la ferme ou en relais.' },
    ],
    featureCards: [
      { title: 'CULTURE RAISONNÉE', desc: 'Peu d’intrants, beaucoup d’attention.' },
      { title: 'EAU ÉCONOMISÉE', desc: 'Irrigation goutte à goutte.' },
      { title: 'CIRCUIT COURT', desc: 'Du champ à la table en 24h.' },
    ],
    addressFr: 'Chemin des Oliviers, à 10 minutes du centre',
    hoursLines: [
      { day: 'Mercredi', value: '14h–18h' },
      { day: 'Samedi', value: '9h–13h' },
      { day: 'Visites', value: 'Sur réservation' },
    ],
    testimonials: DEFAULT_REVIEWS,
  },
};

/**
 * Helper for tests & Storybook: hydrates a `Business` + `BusinessSiteRecord`
 * from a category mockup fixture so quantitative structure/text checks can compare
 * rendered DOM text verbatim against PDF mockup expectations.
 */
export function buildSiteRecordFromFixture(category: BusinessCategory): {
  business: Business;
  site: BusinessSiteRecord;
} {
  const f = CATEGORY_TEST_FIXTURES[category];
  const bp = getCategoryBlueprint(category);
  const now = '2026-12-08T10:00:00.000Z';

  const catalogItems: SiteCatalogItem[] = [];
  let sortIdx = 0;

  for (const plan of f.plans || []) {
    catalogItems.push({
      id: `cat_plan_${sortIdx}`,
      siteId: `site_${category}`,
      businessId: `biz_${category}`,
      sourceTable: 'membership_plans',
      sourceId: `plan_${sortIdx}`,
      itemKind: 'plan',
      titleFr: plan.title,
      titleAr: plan.title,
      descFr: plan.perks.join(' · '),
      descAr: plan.perks.join(' · '),
      priceCentimes: Math.round(plan.price * 100),
      priceOnRequest: plan.price === 0,
      currency: plan.currency,
      stockQty: null,
      available: true,
      isVisible: true,
      badgeFr: plan.perks[0],
      sortOrder: sortIdx++,
      updatedAt: now,
    });
  }

  for (const row of f.priceRows || []) {
    catalogItems.push({
      id: `cat_row_${sortIdx}`,
      siteId: `site_${category}`,
      businessId: `biz_${category}`,
      sourceTable: 'services',
      sourceId: `svc_${sortIdx}`,
      itemKind: category === 'auto_garage' ? 'vehicle_service' : 'service',
      titleFr: row.title,
      titleAr: row.title,
      descFr: row.meta,
      descAr: row.meta,
      priceCentimes: Math.round(row.priceNumber * 100),
      priceOnRequest: false,
      currency: 'EUR',
      stockQty: null,
      available: true,
      isVisible: true,
      badgeFr: row.priceLabel,
      sortOrder: sortIdx++,
      updatedAt: now,
    });
  }

  for (const lst of f.listings || []) {
    catalogItems.push({
      id: `cat_lst_${sortIdx}`,
      siteId: `site_${category}`,
      businessId: `biz_${category}`,
      sourceTable: 'products',
      sourceId: `prd_${sortIdx}`,
      itemKind:
        category === 'education_cohort'
          ? 'course'
          : category === 'real_estate'
          ? 'property'
          : category === 'rental_booking'
          ? 'room'
          : 'product',
      titleFr: lst.title,
      titleAr: lst.title,
      descFr: lst.meta,
      descAr: lst.meta,
      priceCentimes: Math.round(lst.price * 100),
      priceOnRequest: false,
      currency: lst.currency,
      stockQty: lst.stock ?? 5,
      available: (lst.stock ?? 5) > 0,
      isVisible: true,
      badgeFr: lst.badge,
      sortOrder: sortIdx++,
      updatedAt: now,
    });
  }

  const showcaseItems: SiteShowcaseItem[] = (f.galleryLabels || []).map((lbl, idx) => ({
    id: `show_${category}_${idx}`,
    siteId: `site_${category}`,
    businessId: `biz_${category}`,
    titleFr: lbl,
    titleAr: lbl,
    descFr: f.brandName,
    descAr: f.brandName,
    photoUrl: '',
    tag: lbl,
    isVisible: true,
    sortOrder: idx,
    createdAt: now,
  }));

  const business: Business = {
    id: `biz_${category}`,
    accountId: 'acc_fixture',
    name: f.brandName,
    displayName: f.brandName,
    category,
    phone: '+213 21 00 00 00',
    email: `contact@${category}.example`,
    address: f.addressFr || 'Alger Centre',
    defaultCurrency: 'EUR',
    isActive: true,
    createdAt: now,
    updatedAt: now,
  } as Business;

  const site: BusinessSiteRecord = {
    id: `site_${category}`,
    accountId: 'acc_fixture',
    businessId: `biz_${category}`,
    context: category,
    slug: category.replace(/_/g, '-'),
    slugHistory: [],
    status: 'published',
    templateKey: category,
    defaultLang: 'fr',
    draftUpdatedAt: now,
    updatedAt: now,
    draftContent: {
      heroTitleFr: f.heroTitleFr,
      heroTitleAr: f.heroTitleFr,
      heroTitleEn: f.heroTitleFr,
      heroSubtitleFr: f.heroSubtitleFr,
      heroSubtitleAr: f.heroSubtitleFr,
      heroSubtitleEn: f.heroSubtitleFr,
      aboutFr: f.heroSubtitleFr,
      aboutAr: f.heroSubtitleFr,
      ctaLabelFr: f.ctaLabelFr,
      ctaLabelAr: f.ctaLabelFr,
      ctaLabelEn: f.ctaLabelFr,
      accentHex: bp.accentHex,
      fontPreset: 'editorial',
      showPrices: true,
      allowWhatsappDirect: true,
      showHoursSection: bp.hasVisitMapByDefault,
      showShowcaseSection: showcaseItems.length > 0,
      backgroundTreatment: bp.defaultBackground,
      heroVisualMode: 'generated_svg',
      heroIllustrationConfig: {
        motif: bp.defaultMotif,
        seed: 1,
        hueShift: 0,
      },
      modules: bp.defaultModules.map((m) => ({ ...m })),
      teamMembers: (f.team || []).map((t, i) => ({
        id: `tm_${category}_${i}`,
        name: t.name,
        roleFr: t.role,
        roleAr: t.role,
        roleEn: t.role,
        isVisible: true,
      })),
      locations: bp.hasVisitMapByDefault
        ? [
            {
              id: `loc_${category}_0`,
              labelFr: f.brandName,
              addressFr: f.addressFr || 'Alger Centre',
              lat: 36.7538,
              lng: 3.0588,
              isPrimary: true,
            },
          ]
        : [],
      showByAtriumBadge: true,
      customSectionsData: {
        scheduleSlots: f.scheduleSlots,
        featureCards: f.featureCards,
        featureCardsSecondary: f.featureCardsSecondary,
        steps: f.steps,
        milestones: f.milestones,
        stats: f.stats,
        testimonials: f.testimonials,
        faqs: f.faqs,
        logoStrip: f.logoStrip,
        navItemsFr: f.navItemsFr,
      },
    },
    settings: {
      siteId: `site_${category}`,
      businessId: `biz_${category}`,
      languages: ['fr', 'ar', 'en'],
      phone: '+213 21 00 00 00',
      email: `contact@${category}.example`,
      addressFr: f.addressFr || 'Alger Centre',
      wilayaCode: 16,
      paymentOptions: { cod: true, pickupCash: true, ccpBaridimobInfo: false },
      shippingOptions: { pickup: true, localDelivery: true, wilayaCourier: true },
      wilayaDeliveryFees: { '16': 40000, '31': 60000 },
      hours: Object.fromEntries(
        (f.hoursLines || []).map((h, i) => [
          `slot_${i}_${h.day}`,
          { open: h.value, close: '', closed: h.value.toLowerCase().includes('ferm') },
        ])
      ),
      afterSubmitMessageFr: 'Merci ! Votre demande est enregistrée.',
      afterSubmitMessageAr: 'شكراً لكم! تم تسجيل طلبكم بنجاح.',
    },
    catalogItems,
    showcaseItems,
    versions: [],
    analytics: {
      views: 0,
      shares: 0,
      submissions: 0,
      whatsappClicks: 0,
      callClicks: 0,
      utmSources: {},
    },
  };

  return { business, site };
}
