import type {
  BusinessCategory,
  BusinessSiteRecord,
  SiteDraftContent,
  SiteModuleConfig,
  SiteSectionKind,
  SiteTeamMemberRecord,
  WebsiteLanguage,
} from '../../types';
import { hasCollectionSectionContent } from '../sections/types';
import { resolveOrderedModules } from './categoryBlueprints';

export interface StarterPlanItem {
  id: string;
  title: string;
  price: number;
  yearlyPrice?: number;
  currency: string;
  perks: string[];
  highlighted?: boolean;
}

export interface StarterFeatureCard {
  id: string;
  title: string;
  desc: string;
  tag?: string;
}

export interface StarterScheduleSlot {
  day: string;
  time: string;
  activity: string;
  coach?: string;
}

export interface StarterStepItem {
  code: string;
  title: string;
  desc: string;
}

export interface StarterMilestoneItem {
  code: string;
  title: string;
  desc: string;
}

export interface StarterStatItem {
  num: number;
  suffix?: string;
  label: string;
}

export interface StarterTestimonialItem {
  quote: string;
  author: string;
}

export interface StarterFaqItem {
  q: string;
  a: string;
}

export interface StarterPriceRowItem {
  id: string;
  title: string;
  meta?: string;
  priceNumber: number;
  currency: string;
}

export interface CategoryStarterBundle {
  plans: StarterPlanItem[];
  featureCards: StarterFeatureCard[];
  featureCardsSecondary: StarterFeatureCard[];
  scheduleSlots: StarterScheduleSlot[];
  steps: StarterStepItem[];
  milestones: StarterMilestoneItem[];
  stats: StarterStatItem[];
  testimonials: StarterTestimonialItem[];
  faqs: StarterFaqItem[];
  priceRows: StarterPriceRowItem[];
  logoStrip: string[];
  galleryLabels: string[];
  teamMembers: SiteTeamMemberRecord[];
}

interface LocalizedCategorySeed {
  cards: Array<{ title: string; desc: string; tag: string }>;
  cards2: Array<{ title: string; desc: string; tag: string }>;
  plans: Array<{ title: string; price: number; perks: string[]; highlighted?: boolean }>;
  schedule: Array<{ day: string; time: string; activity: string; coach?: string }>;
  steps: Array<{ code: string; title: string; desc: string }>;
  milestones: Array<{ code: string; title: string; desc: string }>;
  stats: Array<{ num: number; suffix?: string; label: string }>;
  testimonials: Array<{ quote: string; author: string }>;
  faqs: Array<{ q: string; a: string }>;
  priceRows: Array<{ title: string; meta: string; priceNumber: number }>;
  logoStrip: string[];
  galleryLabels: string[];
  team: Array<{ name: string; roleFr: string; roleAr: string; roleEn: string }>;
}

const DEFAULT_TEAM: Array<{ name: string; roleFr: string; roleAr: string; roleEn: string }> = [
  { name: 'Karim Benali', roleFr: 'Responsable Opérations', roleAr: 'مدير العمليات', roleEn: 'Operations Lead' },
  { name: 'Sarra Mansouri', roleFr: 'Conseillère Clientèle', roleAr: 'مستشارة الزبائن', roleEn: 'Client Advisor' },
  { name: 'Yacine Khelifi', roleFr: 'Spécialiste Technique', roleAr: 'أخصائي تقني', roleEn: 'Technical Specialist' },
];

const CATEGORY_SEEDS: Record<BusinessCategory, Record<WebsiteLanguage, LocalizedCategorySeed>> = {
  membership_session: {
    fr: {
      cards: [
        { title: 'Plateau Musculation Pro', desc: 'Machines guidées, charges libres calibrées et zones fonctionnelles.', tag: 'Accès libre' },
        { title: 'Coaching & Suivi', desc: 'Bilan corporel mensuel et programme personnalisé avec votre coach.', tag: 'Inclus' },
        { title: 'Cours Collectifs HIIT & Mobilité', desc: 'Séances encadrées en petits groupes du matin au soir.', tag: 'Planning' },
      ],
      cards2: [
        { title: 'Vestiaires & Casiers', desc: 'Espaces individuels sécurisés et douches chaudes.', tag: 'Confort' },
        { title: 'Zone Récupération', desc: 'Espace étirements et hydratation en accès continu.', tag: 'Bien-être' },
        { title: 'Suivi Performance', desc: 'Évaluation régulière de vos charges et endurance.', tag: 'Résultats' },
      ],
      plans: [
        { title: 'Essentiel', price: 4500, perks: ['Accès plateau 07h–22h', 'Vestiaires & casiers inclus', 'Sans engagement'] },
        { title: 'Performance', price: 7500, highlighted: true, perks: ['Accès illimité 7j/7', 'Cours collectifs inclus', 'Bilan coach mensuel'] },
        { title: 'Coaching Privé', price: 14000, perks: ['Tout Performance inclus', '4 séances personnalisées', 'Plan nutrition adapté'] },
      ],
      schedule: [
        { day: 'SAM', time: '09:30', activity: 'Mobilité & Gainage', coach: 'Coach Amine' },
        { day: 'DIM', time: '18:00', activity: 'Cross-Training HIIT', coach: 'Coach Lina' },
        { day: 'MAR', time: '19:00', activity: 'Force & Conditionnement', coach: 'Coach Amine' },
        { day: 'JEU', time: '18:30', activity: 'Cardio Boxing', coach: 'Coach Karim' },
      ],
      steps: [
        { code: '01', title: 'Séance d’essai', desc: 'Découvrez les équipements et échangez avec un coach.' },
        { code: '02', title: 'Choix de formule', desc: 'Activez votre badge membre en moins de 5 minutes.' },
        { code: '03', title: 'Progression suivie', desc: 'Réservez vos créneaux et suivez votre évolution.' },
      ],
      milestones: [
        { code: 'S1', title: 'Bilan initial', desc: 'Évaluation de forme et définition de vos objectifs.' },
        { code: 'S4', title: 'Premier point coach', desc: 'Ajustement des charges et du rythme d’entraînement.' },
        { code: 'S12', title: 'Transformation mesurée', desc: 'Comparatif complet et nouveau cycle personnalisé.' },
      ],
      stats: [
        { num: 450, suffix: '+', label: 'Membres actifs' },
        { num: 28, suffix: '', label: 'Cours par semaine' },
        { num: 6, suffix: '', label: 'Coachs certifiés' },
        { num: 98, suffix: '%', label: 'Satisfaction adhérents' },
      ],
      testimonials: [
        { quote: 'Matériel impeccable, ambiance sérieuse et coachs toujours disponibles pour corriger la posture.', author: 'Mehdi B.' },
        { quote: 'Les cours collectifs du soir sont super motivants et le planning est respecté à la minute.', author: 'Ines K.' },
        { quote: 'Inscription rapide et suivi clair dès la première semaine.', author: 'Sofiane R.' },
      ],
      faqs: [
        { q: 'Proposez-vous une séance d’essai avant l’abonnement ?', a: 'Oui, réservez directement votre séance découverte depuis le formulaire de contact.' },
        { q: 'Quels sont les horaires d’ouverture ?', a: 'Le club est ouvert de 07h00 à 22h00 avec créneaux dédiés.' },
        { q: 'Puis-je suspendre ou adapter ma formule ?', a: 'Oui, nos formules mensuelles sont flexibles sans frais cachés.' },
      ],
      priceRows: [
        { title: 'Séance à l’unité', meta: 'Accès journée complète', priceNumber: 800 },
        { title: 'Carnet 10 séances', meta: 'Valable 3 mois', priceNumber: 6500 },
        { title: 'Bilan Coaching Individuel', meta: '60 min avec coach certifié', priceNumber: 2500 },
      ],
      logoStrip: ['FÉDÉRATION SPORTIVE', 'COACHING CERTIFIÉ', 'SALLES ÉQUIPÉES', 'ZONES HIIT', 'SUIVI MEMBRES'],
      galleryLabels: ['Espace Musculation', 'Zone Cross-Training', 'Studio Collectif', 'Espace Cardio', 'Vestiaires Premium'],
      team: [
        { name: 'Amine Hadj', roleFr: 'Head Coach · Préparation Physique', roleAr: 'المدرب الرئيسي · التحضير البدني', roleEn: 'Head Coach · Strength & Conditioning' },
        { name: 'Lina Ferhat', roleFr: 'Coach Mobilité & HIIT', roleAr: 'مدربة اللياقة والمرونة', roleEn: 'Mobility & HIIT Coach' },
        { name: 'Karim Zidane', roleFr: 'Coach Force & Cardio', roleAr: 'مدرب القوة والكارديو', roleEn: 'Strength & Cardio Coach' },
      ],
    },
    en: {
      cards: [
        { title: 'Pro Strength Floor', desc: 'Calibrated free weights, guided machines, and functional turf.', tag: 'Open access' },
        { title: 'Personal Coaching', desc: 'Monthly check-ins and tailored programming with our team.', tag: 'Included' },
        { title: 'Group HIIT & Mobility', desc: 'Small-group classes running from morning to evening.', tag: 'Schedule' },
      ],
      cards2: [
        { title: 'Private Lockers', desc: 'Secure changing rooms and warm showers available daily.', tag: 'Comfort' },
        { title: 'Recovery Zone', desc: 'Dedicated stretching mats and hydration lounge.', tag: 'Wellness' },
        { title: 'Progress Tracking', desc: 'Regular checkpoints on strength and conditioning goals.', tag: 'Results' },
      ],
      plans: [
        { title: 'Essential', price: 4500, perks: ['Gym floor 07:00–22:00', 'Lockers & showers included', 'No lock-in'] },
        { title: 'Performance', price: 7500, highlighted: true, perks: ['Unlimited 7/7 access', 'All group classes included', 'Monthly coach review'] },
        { title: 'Private Coaching', price: 14000, perks: ['Full Performance access', '4 1-on-1 coaching sessions', 'Custom nutrition guide'] },
      ],
      schedule: [
        { day: 'SAT', time: '09:30', activity: 'Mobility & Core', coach: 'Coach Amine' },
        { day: 'SUN', time: '18:00', activity: 'HIIT Conditioning', coach: 'Coach Lina' },
        { day: 'TUE', time: '19:00', activity: 'Strength Circuit', coach: 'Coach Amine' },
        { day: 'THU', time: '18:30', activity: 'Cardio Boxing', coach: 'Coach Karim' },
      ],
      steps: [
        { code: '01', title: 'Book a Trial', desc: 'Tour the facility and meet your trainer.' },
        { code: '02', title: 'Pick a Plan', desc: 'Activate your member pass in under five minutes.' },
        { code: '03', title: 'Train Consistently', desc: 'Join sessions and track steady weekly gains.' },
      ],
      milestones: [
        { code: 'W1', title: 'Baseline Assessment', desc: 'Goal setting and movement screening.' },
        { code: 'W4', title: 'Coach Review', desc: 'Load progression and technique tuning.' },
        { code: 'W12', title: 'Measured Results', desc: 'Full benchmark comparison and next training block.' },
      ],
      stats: [
        { num: 450, suffix: '+', label: 'Active members' },
        { num: 28, suffix: '', label: 'Weekly classes' },
        { num: 6, suffix: '', label: 'Certified coaches' },
        { num: 98, suffix: '%', label: 'Member satisfaction' },
      ],
      testimonials: [
        { quote: 'Clean equipment, focused atmosphere, and attentive coaches on the floor.', author: 'Mehdi B.' },
        { quote: 'Evening group sessions keep me accountable every single week.', author: 'Ines K.' },
        { quote: 'Fast onboarding and clear progression right from day one.', author: 'Sofiane R.' },
      ],
      faqs: [
        { q: 'Can I book a free trial session first?', a: 'Yes, send a quick request in the form below to reserve your trial slot.' },
        { q: 'What are your opening hours?', a: 'We are open daily from 07:00 to 22:00 with coached sessions.' },
        { q: 'Are monthly memberships flexible?', a: 'Yes, you can upgrade or pause your membership at the end of each cycle.' },
      ],
      priceRows: [
        { title: 'Single Day Pass', meta: 'Full facility access', priceNumber: 800 },
        { title: '10-Session Pack', meta: 'Valid for 3 months', priceNumber: 6500 },
        { title: '1-on-1 Coaching Session', meta: '60 min with certified coach', priceNumber: 2500 },
      ],
      logoStrip: ['CERTIFIED COACHES', 'OLYMPIC RACKS', 'SMALL GROUP HIIT', 'RECOVERY LOUNGE', 'MEMBER PORTAL'],
      galleryLabels: ['Strength Floor', 'Functional Turf', 'Group Studio', 'Cardio Line', 'Locker Suites'],
      team: [
        { name: 'Amine Hadj', roleFr: 'Head Coach · Préparation Physique', roleAr: 'المدرب الرئيسي · التحضير البدني', roleEn: 'Head Coach · Strength & Conditioning' },
        { name: 'Lina Ferhat', roleFr: 'Coach Mobilité & HIIT', roleAr: 'مدربة اللياقة والمرونة', roleEn: 'Mobility & HIIT Coach' },
        { name: 'Karim Zidane', roleFr: 'Coach Force & Cardio', roleAr: 'مدرب القوة والكارديو', roleEn: 'Strength & Cardio Coach' },
      ],
    },
    ar: {
      cards: [
        { title: 'قاعة الحديد الاحترافية', desc: 'أجهزة حديثة وأوزان حرة معايرة ومساحات للتدريب الوظيفي.', tag: 'دخول حر' },
        { title: 'مرافقة وتدريب شخصي', desc: 'تقييم دوري وبرنامج تدريبي مخصص بإشراف مدربينا.', tag: 'مشمول' },
        { title: 'حصص جماعية HIIT ولياقة', desc: 'حصص مؤطرة في مجموعات صغيرة صباحاً ومساءً.', tag: 'الجدول' },
      ],
      cards2: [
        { title: 'خزائن وغرف تبديل', desc: 'مساحات نظيفة وآمنة مع حمامات دافئة يومياً.', tag: 'راحة' },
        { title: 'منطقة الاستشفاء', desc: 'فضاء للإطالة والاسترخاء بعد التمرين.', tag: 'عافية' },
        { title: 'متابعة التطور', desc: 'قياس مستمر للأداء البدني وتحقيق الأهداف.', tag: 'نتائج' },
      ],
      plans: [
        { title: 'الأساسية', price: 4500, perks: ['دخول من 07:00 إلى 22:00', 'خزائن وغرف تبديل', 'بدون التزام'] },
        { title: 'الأداء العالي', price: 7500, highlighted: true, perks: ['دخول مفتوح طوال الأسبوع', 'الحصص الجماعية مشمولة', 'متابعة شهرية مع المدرب'] },
        { title: 'التدريب الخاص', price: 14000, perks: ['كل مزايا الأداء العالي', '4 حصص تدريب فردي', 'برنامج غذائي مخصص'] },
      ],
      schedule: [
        { day: 'السبت', time: '09:30', activity: 'المرونة وتقوية الجذع', coach: 'الكابتن أمين' },
        { day: 'الأحد', time: '18:00', activity: 'تدريب HIIT عالي الشدة', coach: 'الكابتن لينا' },
        { day: 'الثلاثاء', time: '19:00', activity: 'القوة والتحمل', coach: 'الكابتن أمين' },
        { day: 'الخميس', time: '18:30', activity: 'ملاكمة ولياقة', coach: 'الكابتن كريم' },
      ],
      steps: [
        { code: '01', title: 'حصة تجريبية', desc: 'اكتشف القاعة والتقِ بالمدربين قبل التسجيل.' },
        { code: '02', title: 'اختر باقتك', desc: 'فعّل بطاقة العضوية في أقل من 5 دقائق.' },
        { code: '03', title: 'تدرّب بانتظام', desc: 'احجز حصصك وتابع تقدمك أسبوعاً بعد أسبوع.' },
      ],
      milestones: [
        { code: 'أ1', title: 'التقييم الأولي', desc: 'تحديد مستوى اللياقة والأهداف الشخصية.' },
        { code: 'أ4', title: 'مراجعة الشهر الأول', desc: 'تحديث الأوزان وخطة التمرين.' },
        { code: 'أ12', title: 'نتائج ملموسة', desc: 'قياس التقدم والانتقال لمرحلة جديدة.' },
      ],
      stats: [
        { num: 450, suffix: '+', label: 'عضو نشط' },
        { num: 28, suffix: '', label: 'حصة أسبوعياً' },
        { num: 6, suffix: '', label: 'مدربين معتمدين' },
        { num: 98, suffix: '%', label: 'نسبة رضا الأعضاء' },
      ],
      testimonials: [
        { quote: 'أجهزة ممتازة وأجواء احترافية مع متابعة دقيقة من المدربين.', author: 'مهدي ب.' },
        { quote: 'الحصص المسائية تحفزني على الاستمرار كل أسبوع.', author: 'إيناس ك.' },
        { quote: 'تسجيل سلس وتنظيم رائع منذ اليوم الأول.', author: 'سفيان ر.' },
      ],
      faqs: [
        { q: 'هل توجد حصة تجريبية قبل الاشتراك؟', a: 'نعم، يمكنك حجز حصة تجريبية مباشرة عبر نموذج التسجيل.' },
        { q: 'ما هي أوقات العمل؟', a: 'النادي مفتوح يومياً من الساعة 07:00 صباحاً إلى 22:00 ليلاً.' },
        { q: 'هل الاشتراكات مرنة؟', a: 'نعم، يمكنك تغيير الباقة أو تجديدها بكل مرونة.' },
      ],
      priceRows: [
        { title: 'حصة يوم واحد', meta: 'دخول كامل للقاعة', priceNumber: 800 },
        { title: 'بطاقة 10 حصص', meta: 'صالحة لمدة 3 أشهر', priceNumber: 6500 },
        { title: 'حصة تدريب فردي', meta: '60 دقيقة مع مدرب معتمد', priceNumber: 2500 },
      ],
      logoStrip: ['مدربون معتمدون', 'تجهيزات حديثة', 'حصص HIIT', 'مساحة استشفاء', 'متابعة رقمية'],
      galleryLabels: ['قاعة الأوزان', 'منطقة الكروس', 'استوديو الحصص', 'أجهزة الكارديو', 'غرف التبديل'],
      team: [
        { name: 'Amine Hadj', roleFr: 'Head Coach · Préparation Physique', roleAr: 'المدرب الرئيسي · التحضير البدني', roleEn: 'Head Coach · Strength & Conditioning' },
        { name: 'Lina Ferhat', roleFr: 'Coach Mobilité & HIIT', roleAr: 'مدربة اللياقة والمرونة', roleEn: 'Mobility & HIIT Coach' },
        { name: 'Karim Zidane', roleFr: 'Coach Force & Cardio', roleAr: 'مدرب القوة والكارديو', roleEn: 'Strength & Cardio Coach' },
      ],
    },
  },
  appointment_service: {
    fr: {
      cards: [
        { title: 'Soins Sur Mesure', desc: 'Prestations réalisées par des praticiens qualifiés avec protocoles précis.', tag: 'Expertise' },
        { title: 'Réservation Rapide', desc: 'Choisissez votre horaire et votre spécialiste en ligne.', tag: '24/7' },
        { title: 'Produits Certifiés', desc: 'Gamme professionnelle sélectionnée pour des résultats durables.', tag: 'Qualité' },
      ],
      cards2: [
        { title: 'Hygiène Strictement Contrôlée', desc: 'Matériel stérilisé avant chaque rendez-vous.', tag: 'Normes' },
        { title: 'Accueil Sans Attente', desc: 'Rappels automatiques et ponctualité garantie.', tag: 'Confort' },
        { title: 'Conseil Personnalisé', desc: 'Recommandations d’entretien adaptées après chaque visite.', tag: 'Suivi' },
      ],
      plans: [
        { title: 'Rituel Essentiel', price: 3500, perks: ['Diagnostic rapide', 'Soin signature 45 min', 'Conseils personnalisés'] },
        { title: 'Forfait Éclat (4 visites)', price: 12000, highlighted: true, perks: ['4 séances planifiées', 'Priorité créneaux weekend', '-15% sur les soins additionnels'] },
        { title: 'Privatisation & Événement', price: 24000, perks: ['Équipe dédiée', 'Accueil VIP', 'Programme complet sur mesure'] },
      ],
      schedule: [
        { day: 'SAM', time: '10:00', activity: 'Soins Visage & Diagnostic', coach: 'Sarah M.' },
        { day: 'LUN', time: '14:00', activity: 'Coiffure & Brushing', coach: 'Nabil H.' },
        { day: 'MER', time: '11:30', activity: 'Manucure & Onglerie', coach: 'Yasmine D.' },
        { day: 'JEU', time: '16:00', activity: 'Relaxation & Massage', coach: 'Sarah M.' },
      ],
      steps: [
        { code: '01', title: 'Sélectionnez le soin', desc: 'Parcourez nos prestations et tarifs transparents.' },
        { code: '02', title: 'Choisissez l’horaire', desc: 'Indiquez le créneau et le praticien souhaité.' },
        { code: '03', title: 'Profitez sur place', desc: 'Confirmation immédiate et accueil personnalisé.' },
      ],
      milestones: [
        { code: '01', title: 'Diagnostic initial', desc: 'Analyse de vos besoins en début de séance.' },
        { code: '02', title: 'Soin expert', desc: 'Application des protocoles et produits adaptés.' },
        { code: '03', title: 'Suivi beauté', desc: 'Routine conseillée et rappel du prochain rendez-vous.' },
      ],
      stats: [
        { num: 1200, suffix: '+', label: 'Rendez-vous réalisés' },
        { num: 96, suffix: '%', label: 'Clients fidèles' },
        { num: 5, suffix: '', label: 'Spécialistes diplômés' },
        { num: 15, suffix: 'min', label: 'Attente maximale' },
      ],
      testimonials: [
        { quote: 'Accueil chaleureux, hygiène irréprochable et résultat au-dessus de mes attentes.', author: 'Nour E.' },
        { quote: 'La prise de rendez-vous en ligne est tellement pratique, zéro attente en arrivant.', author: 'Amel T.' },
        { quote: 'Conseils précieux et équipe vraiment à l’écoute.', author: 'Sonia B.' },
      ],
      faqs: [
        { q: 'Comment modifier ou annuler un rendez-vous ?', a: 'Prévenez-nous par téléphone ou WhatsApp au moins 4 heures avant le créneau.' },
        { q: 'Puis-je choisir mon praticien ?', a: 'Oui, sélectionnez votre spécialiste préféré directement dans le formulaire.' },
        { q: 'Utilisez-vous des produits adaptés aux peaux sensibles ?', a: 'Oui, nous réalisons un diagnostic rapide avant chaque protocole.' },
      ],
      priceRows: [
        { title: 'Consultation & Diagnostic', meta: '20 min · Offert avec tout soin', priceNumber: 1200 },
        { title: 'Soin Complet Signature', meta: '60 min · Produits professionnels', priceNumber: 4500 },
        { title: 'Forfait Entretien Mensuel', meta: '2 rendez-vous / mois', priceNumber: 7900 },
      ],
      logoStrip: ['SOINS CERTIFIÉS', 'HYGIÈNE STÉRILE', 'PRATICIENS DIPLÔMÉS', 'RÉSERVATION EN LIGNE', 'ACCUEIL VIP'],
      galleryLabels: ['Espace Accueil', 'Cabine Soins', 'Postes Coiffure', 'Onglerie Design', 'Gamme Professionnelle'],
      team: [
        { name: 'Sarah Mansour', roleFr: 'Esthéticienne Principale', roleAr: 'أخصائية التجميل الرئيسية', roleEn: 'Lead Aesthetician' },
        { name: 'Nabil Haddad', roleFr: 'Coiffeur Styliste', roleAr: 'مصفف الشعر', roleEn: 'Senior Hair Stylist' },
        { name: 'Yasmine Djelloul', roleFr: 'Spécialiste Soins & Onglerie', roleAr: 'أخصائية العناية والأظافر', roleEn: 'Nail & Care Specialist' },
      ],
    },
    en: {
      cards: [
        { title: 'Tailored Treatments', desc: 'Delivered by certified specialists using proven protocols.', tag: 'Expertise' },
        { title: 'Instant Booking', desc: 'Pick your preferred slot and practitioner online.', tag: '24/7' },
        { title: 'Clinical-Grade Care', desc: 'Trusted formulas chosen for lasting visible results.', tag: 'Quality' },
      ],
      cards2: [
        { title: 'Sanitized Equipment', desc: 'Sterilized tools and fresh linens for every guest.', tag: 'Hygiene' },
        { title: 'Zero Wait Time', desc: 'Respectful scheduling with punctual reminders.', tag: 'Comfort' },
        { title: 'Aftercare Advice', desc: 'Simple home-care guidance tailored to you.', tag: 'Follow-up' },
      ],
      plans: [
        { title: 'Essential Ritual', price: 3500, perks: ['Quick consultation', '45 min signature session', 'Personalized aftercare'] },
        { title: 'Glow Pass (4 visits)', price: 12000, highlighted: true, perks: ['4 scheduled sessions', 'Priority weekend slots', '15% off add-ons'] },
        { title: 'VIP Private Suite', price: 24000, perks: ['Dedicated team', 'Private lounge', 'Full bespoke package'] },
      ],
      schedule: [
        { day: 'SAT', time: '10:00', activity: 'Facial & Skin Consultation', coach: 'Sarah M.' },
        { day: 'MON', time: '14:00', activity: 'Styling & Blowout', coach: 'Nabil H.' },
        { day: 'WED', time: '11:30', activity: 'Manicure & Nail Care', coach: 'Yasmine D.' },
        { day: 'THU', time: '16:00', activity: 'Relaxation Massage', coach: 'Sarah M.' },
      ],
      steps: [
        { code: '01', title: 'Pick Your Service', desc: 'Browse clear pricing and treatment durations.' },
        { code: '02', title: 'Choose Date & Pro', desc: 'Select a convenient slot and specialist.' },
        { code: '03', title: 'Arrive & Unwind', desc: 'Quick confirmation and calm in-studio welcome.' },
      ],
      milestones: [
        { code: '01', title: 'Intake Check', desc: 'Tailoring the session to your preferences.' },
        { code: '02', title: 'Precision Care', desc: 'Step-by-step execution with gentle techniques.' },
        { code: '03', title: 'Next Visit Plan', desc: 'Clear recommendations to maintain results.' },
      ],
      stats: [
        { num: 1200, suffix: '+', label: 'Completed visits' },
        { num: 96, suffix: '%', label: 'Returning guests' },
        { num: 5, suffix: '', label: 'Certified specialists' },
        { num: 15, suffix: 'min', label: 'Max wait time' },
      ],
      testimonials: [
        { quote: 'Spotless studio, warm hospitality, and consistent results every single visit.', author: 'Nour E.' },
        { quote: 'Online booking is effortless and appointments always start on time.', author: 'Amel T.' },
        { quote: 'Thoughtful recommendations without any pressure.', author: 'Sonia B.' },
      ],
      faqs: [
        { q: 'How can I reschedule an appointment?', a: 'Message or call us at least 4 hours ahead to move your slot.' },
        { q: 'Can I request a specific specialist?', a: 'Yes, choose your preferred practitioner directly in the booking form.' },
        { q: 'Are treatments safe for sensitive skin?', a: 'We perform a brief check before every treatment and adjust formulas accordingly.' },
      ],
      priceRows: [
        { title: 'Consultation & Assessment', meta: '20 min · Credited toward care', priceNumber: 1200 },
        { title: 'Full Signature Session', meta: '60 min · Complete treatment', priceNumber: 4500 },
        { title: 'Monthly Care Pass', meta: '2 visits / month', priceNumber: 7900 },
      ],
      logoStrip: ['CERTIFIED CARE', 'STERILE HYGIENE', 'ONLINE BOOKING', 'EXPERT TEAM', 'VIP HOSPITALITY'],
      galleryLabels: ['Reception Lounge', 'Treatment Suite', 'Styling Stations', 'Nail Studio', 'Care Collection'],
      team: [
        { name: 'Sarah Mansour', roleFr: 'Esthéticienne Principale', roleAr: 'أخصائية التجميل الرئيسية', roleEn: 'Lead Aesthetician' },
        { name: 'Nabil Haddad', roleFr: 'Coiffeur Styliste', roleAr: 'مصفف الشعر', roleEn: 'Senior Hair Stylist' },
        { name: 'Yasmine Djelloul', roleFr: 'Spécialiste Soins & Onglerie', roleAr: 'أخصائية العناية والأظافر', roleEn: 'Nail & Care Specialist' },
      ],
    },
    ar: {
      cards: [
        { title: 'جلسات عناية مخصصة', desc: 'خدمات بإشراف أخصائيين معتمدين وبروتوكولات دقيقة.', tag: 'خبرة' },
        { title: 'حجز فوري أونلاين', desc: 'اختر الموعد والأخصائي المناسب لك بكل سهولة.', tag: '24/7' },
        { title: 'منتجات عالية الجودة', desc: 'تركيبات احترافية لنتائج واضحة وآمنة.', tag: 'جودة' },
      ],
      cards2: [
        { title: 'تعقيم ونظافة صارمة', desc: 'أدوات معقمة قبل كل موعد لضمان سلامتكم.', tag: 'أمان' },
        { title: 'استقبال دون انتظار', desc: 'التزام تام بالمواعيد وتنبيهات مسبقة.', tag: 'راحة' },
        { title: 'استشارة ومتابعة', desc: 'نصائح مخصصة للعناية بعد كل زيارة.', tag: 'متابعة' },
      ],
      plans: [
        { title: 'الباقة الأساسية', price: 3500, perks: ['تشخيص سريع', 'جلسة متكاملة 45 دقيقة', 'نصائح مخصصة'] },
        { title: 'باقة الإشراقة (4 زيارات)', price: 12000, highlighted: true, perks: ['4 مواعيد مبرمجة', 'أولوية عطلة نهاية الأسبوع', 'خصم 15% على الإضافات'] },
        { title: 'الجناح الخاص VIP', price: 24000, perks: ['فريق مخصص بالكامل', 'استقبال خاص', 'برنامج متكامل حسب الطلب'] },
      ],
      schedule: [
        { day: 'السبت', time: '10:00', activity: 'العناية بالبشرة والتشخيص', coach: 'سارة م.' },
        { day: 'الإثنين', time: '14:00', activity: 'تصفيف وعناية بالشعر', coach: 'نبيل ح.' },
        { day: 'الأربعاء', time: '11:30', activity: 'العناية بالأظافر واليدين', coach: 'ياسمين ج.' },
        { day: 'الخميس', time: '16:00', activity: 'تدليك واسترخاء', coach: 'سارة م.' },
      ],
      steps: [
        { code: '01', title: 'اختر الخدمة', desc: 'اطلع على الباقات والأسعار بكل وضوح.' },
        { code: '02', title: 'حدد الموعد', desc: 'اختر الوقت والأخصائي المفضل لديك.' },
        { code: '03', title: 'استمتع بالخدمة', desc: 'تأكيد فوري واستقبال مريح في المركز.' },
      ],
      milestones: [
        { code: '01', title: 'فحص أولي', desc: 'تحديد الاحتياجات قبل بدء الجلسة.' },
        { code: '02', title: 'تطبيق دقيق', desc: 'تنفيذ العناية بأحدث الأساليب الآمنة.' },
        { code: '03', title: 'خطة المتابعة', desc: 'توصيات بسيطة للحفاظ على النتيجة.' },
      ],
      stats: [
        { num: 1200, suffix: '+', label: 'موعد منجز' },
        { num: 96, suffix: '%', label: 'نسبة عودة العملاء' },
        { num: 5, suffix: '', label: 'أخصائيين معتمدين' },
        { num: 15, suffix: 'د', label: 'أقصى مدة انتظار' },
      ],
      testimonials: [
        { quote: 'نظافة ممتازة واستقبال راقٍ ونتائج تفوق التوقعات في كل زيارة.', author: 'نور إ.' },
        { quote: 'الحجز عبر الموقع سريع والمواعيد دقيقة جداً.', author: 'آمال ت.' },
        { quote: 'نصائح صادقة واهتمام حقيقي براحة الزبون.', author: 'صونيا ب.' },
      ],
      faqs: [
        { q: 'كيف يمكنني تعديل موعدي؟', a: 'يرجى التواصل معنا عبر الهاتف أو واتساب قبل الموعد بـ 4 ساعات على الأقل.' },
        { q: 'هل يمكنني اختيار الأخصائي؟', a: 'نعم، يمكنك تحديد الأخصائي مباشرة من نموذج الحجز.' },
        { q: 'هل الخدمات مناسبة للبشرة الحساسة؟', a: 'نجري فحصاً أولياً ونستخدم منتجات لطيفة ومعتمدة.' },
      ],
      priceRows: [
        { title: 'استشارة وتشخيص', meta: '20 دقيقة · مجانية مع أي جلسة', priceNumber: 1200 },
        { title: 'جلسة عناية متكاملة', meta: '60 دقيقة · منتجات احترافية', priceNumber: 4500 },
        { title: 'اشتراك شهري للعناية', meta: 'زيارتان شهرياً', priceNumber: 7900 },
      ],
      logoStrip: ['عناية معتمدة', 'تعقيم شامل', 'حجز إلكتروني', 'فريق خبير', 'خدمة راقية'],
      galleryLabels: ['قاعة الاستقبال', 'غرفة العناية', 'ركن التصفيف', 'ركن الأظافر', 'مجموعة المنتجات'],
      team: [
        { name: 'Sarah Mansour', roleFr: 'Esthéticienne Principale', roleAr: 'أخصائية التجميل الرئيسية', roleEn: 'Lead Aesthetician' },
        { name: 'Nabil Haddad', roleFr: 'Coiffeur Styliste', roleAr: 'مصفف الشعر', roleEn: 'Senior Hair Stylist' },
        { name: 'Yasmine Djelloul', roleFr: 'Spécialiste Soins & Onglerie', roleAr: 'أخصائية العناية والأظافر', roleEn: 'Nail & Care Specialist' },
      ],
    },
  },
  pos_inventory: {
    fr: {
      cards: [
        { title: 'Commande Express & Retrait', desc: 'Commandez en ligne pour retrait au comptoir ou livraison rapide.', tag: 'En stock' },
        { title: 'Sélection Fraîcheur & Qualité', desc: 'Articles préparés et contrôlés avant chaque expédition.', tag: 'Vérifié' },
        { title: 'Paiement à la Livraison', desc: 'Réglez en espèces ou à réception dans toute votre wilaya.', tag: 'Flexible' },
      ],
      cards2: [
        { title: 'Emballage Soigné', desc: 'Conditionnement protégé adapté à chaque produit.', tag: 'Sécurisé' },
        { title: 'Tarifs Transparents', desc: 'Frais de livraison calculés automatiquement selon votre wilaya.', tag: 'Clair' },
        { title: 'Suivi Temps Réel', desc: 'Retrouvez l’état de votre commande avec votre code référence.', tag: 'Suivi' },
      ],
      plans: [
        { title: 'Pack Découverte', price: 2900, perks: ['Assortiment sélection du chef / boutique', 'Prêt en 30 min', 'Idéal première commande'] },
        { title: 'Pack Famille / Duo', price: 5400, highlighted: true, perks: ['Formats généreux', 'Livraison locale prioritaire', 'Meilleur rapport qualité/prix'] },
        { title: 'Formule Réception & Bureau', price: 11500, perks: ['Préparation sur commande', 'Facturation simplifiée', 'Créneau livraison au choix'] },
      ],
      schedule: [
        { day: 'SAM–JEU', time: '09:00–13:00', activity: 'Préparation & Retrait Matin' },
        { day: 'SAM–JEU', time: '14:00–20:00', activity: 'Tournées Livraison Locale' },
        { day: 'VEN', time: '16:00–21:00', activity: 'Service Soirée & Click & Collect' },
      ],
      steps: [
        { code: '01', title: 'Ajoutez au panier', desc: 'Sélectionnez vos articles disponibles en stock direct.' },
        { code: '02', title: 'Indiquez la wilaya', desc: 'Choisissez livraison à domicile ou retrait boutique.' },
        { code: '03', title: 'Recevez votre référence', desc: 'Suivez la préparation et réglez à la livraison.' },
      ],
      milestones: [
        { code: '01', title: 'Validation instantanée', desc: 'Votre panier est transmis au comptoir.' },
        { code: '02', title: 'Préparation contrôlée', desc: 'Vérification quantité et fraîcheur.' },
        { code: '03', title: 'Remise ou livraison', desc: 'Paiement simple à la réception.' },
      ],
      stats: [
        { num: 2400, suffix: '+', label: 'Commandes livrées' },
        { num: 45, suffix: 'min', label: 'Préparation moyenne' },
        { num: 58, suffix: '', label: 'Wilayas desservies' },
        { num: 99, suffix: '%', label: 'Commandes conformes' },
      ],
      testimonials: [
        { quote: 'Commande passée en deux minutes, reçue le jour même bien emballée.', author: 'Walid M.' },
        { quote: 'Prix identiques à la boutique et suivi très pratique.', author: 'Kenza A.' },
        { quote: 'Qualité constante à chaque commande.', author: 'Farid H.' },
      ],
      faqs: [
        { q: 'Quels modes de paiement acceptez-vous ?', a: 'Paiement à la livraison (COD) ou directement au retrait en boutique.' },
        { q: 'Comment connaître les frais de livraison ?', a: 'Sélectionnez votre wilaya au panier pour afficher le tarif exact.' },
        { q: 'Puis-je retirer ma commande sur place ?', a: 'Oui, cochez l’option retrait comptoir sans frais supplémentaires.' },
      ],
      priceRows: [
        { title: 'Retrait Comptoir (Click & Collect)', meta: 'Prêt sous 20 à 30 min', priceNumber: 0 },
        { title: 'Livraison Locale Express', meta: 'Dans la même wilaya', priceNumber: 400 },
        { title: 'Expédition Inter-Wilayas', meta: 'Colis suivi 24–72h', priceNumber: 750 },
      ],
      logoStrip: ['STOCK EN DIRECT', 'PAIEMENT LIVRAISON', 'RETRAIT COMPTOIR', 'QUALITÉ CONTRÔLÉE', 'SUIVI COMMANDE'],
      galleryLabels: ['Vitrine Principale', 'Sélection du Jour', 'Comptoir Accueil', 'Préparation Colis', 'Nouveautés'],
      team: DEFAULT_TEAM,
    },
    en: {
      cards: [
        { title: 'Fast Order & Pickup', desc: 'Order online for quick counter pickup or local courier.', tag: 'In stock' },
        { title: 'Curated Quality', desc: 'Checked and packed fresh before every dispatch.', tag: 'Verified' },
        { title: 'Cash on Delivery', desc: 'Pay on receipt or at the counter with zero friction.', tag: 'Flexible' },
      ],
      cards2: [
        { title: 'Protected Packaging', desc: 'Carefully packed to preserve every item.', tag: 'Secure' },
        { title: 'Transparent Fees', desc: 'Delivery fees calculated automatically by wilaya.', tag: 'Clear' },
        { title: 'Order Tracking', desc: 'Check live order progress using your reference code.', tag: 'Tracked' },
      ],
      plans: [
        { title: 'Starter Bundle', price: 2900, perks: ['Curated essentials', 'Ready in 30 min', 'Great first try'] },
        { title: 'Family Pack', price: 5400, highlighted: true, perks: ['Generous portions', 'Priority local dispatch', 'Best value bundle'] },
        { title: 'Office & Event Box', price: 11500, perks: ['Prepared to order', 'Easy invoicing', 'Scheduled delivery slot'] },
      ],
      schedule: [
        { day: 'SAT–THU', time: '09:00–13:00', activity: 'Morning Counter Pickup' },
        { day: 'SAT–THU', time: '14:00–20:00', activity: 'Local Delivery Rounds' },
        { day: 'FRI', time: '16:00–21:00', activity: 'Evening Pickup Service' },
      ],
      steps: [
        { code: '01', title: 'Add to Cart', desc: 'Pick available items synced straight from inventory.' },
        { code: '02', title: 'Select Wilaya', desc: 'Choose doorstep delivery or in-store pickup.' },
        { code: '03', title: 'Pay on Receipt', desc: 'Track your reference code until handover.' },
      ],
      milestones: [
        { code: '01', title: 'Instant Order Log', desc: 'Sent directly to our counter team.' },
        { code: '02', title: 'Quality Pack', desc: 'Verified items and secure wrapping.' },
        { code: '03', title: 'Handover', desc: 'Smooth delivery or counter collection.' },
      ],
      stats: [
        { num: 2400, suffix: '+', label: 'Orders fulfilled' },
        { num: 45, suffix: 'min', label: 'Avg prep time' },
        { num: 58, suffix: '', label: 'Wilayas covered' },
        { num: 99, suffix: '%', label: 'Order accuracy' },
      ],
      testimonials: [
        { quote: 'Ordered in two minutes and delivered well packed the very same day.', author: 'Walid M.' },
        { quote: 'Exact same prices as in-store plus handy reference tracking.', author: 'Kenza A.' },
        { quote: 'Reliable quality every time we order.', author: 'Farid H.' },
      ],
      faqs: [
        { q: 'What payment methods are accepted?', a: 'Cash on delivery or payment in person at counter pickup.' },
        { q: 'How are delivery fees calculated?', a: 'Select your wilaya in the checkout form to view the exact fee.' },
        { q: 'Can I pick up my order myself?', a: 'Yes, select counter pickup for zero delivery charge.' },
      ],
      priceRows: [
        { title: 'Counter Pickup', meta: 'Ready in 20–30 min', priceNumber: 0 },
        { title: 'Local Courier', meta: 'Same-wilaya delivery', priceNumber: 400 },
        { title: 'National Dispatch', meta: '24–72h tracked courier', priceNumber: 750 },
      ],
      logoStrip: ['LIVE STOCK', 'CASH ON DELIVERY', 'COUNTER PICKUP', 'QUALITY PACKED', 'TRACKED ORDERS'],
      galleryLabels: ['Main Showcase', 'Daily Selection', 'Service Counter', 'Dispatch Prep', 'New Arrivals'],
      team: DEFAULT_TEAM,
    },
    ar: {
      cards: [
        { title: 'طلب سريع واستلام فوري', desc: 'اطلب أونلاين للاستلام من المحل أو التوصيل السريع.', tag: 'متوفر' },
        { title: 'جودة مضمونة', desc: 'مراجعة وتغليف كل طلب بعناية قبل التسليم.', tag: 'مفحوص' },
        { title: 'الدفع عند الاستلام', desc: 'ادفع نقداً عند التوصيل أو في نقطة البيع.', tag: 'مرن' },
      ],
      cards2: [
        { title: 'تغليف محكم', desc: 'حماية كاملة للمنتجات أثناء النقل.', tag: 'آمن' },
        { title: 'أسعار شفافة', desc: 'احتساب تلقائي لتكلفة التوصيل حسب الولاية.', tag: 'واضح' },
        { title: 'تتبع مباشر', desc: 'راقب حالة طلبك باستخدام رقم المرجع.', tag: 'متابعة' },
      ],
      plans: [
        { title: 'باقة الاكتشاف', price: 2900, perks: ['تشكيلة مختارة', 'جاهزة خلال 30 دقيقة', 'مناسبة للتجربة الأولى'] },
        { title: 'الباقة العائلية', price: 5400, highlighted: true, perks: ['كمية أوفر', 'أولوية التوصيل المحلي', 'أفضل قيمة مقابل السعر'] },
        { title: 'باقة المناسبات والشركات', price: 11500, perks: ['تحضير حسب الطلب', 'فوترة مبسطة', 'تحديد وقت التسليم'] },
      ],
      schedule: [
        { day: 'السبت–الخميس', time: '09:00–13:00', activity: 'تحضير واستلام صباحي' },
        { day: 'السبت–الخميس', time: '14:00–20:00', activity: 'توصيل محلي سريع' },
        { day: 'الجمعة', time: '16:00–21:00', activity: 'خدمة مسائية واستلام' },
      ],
      steps: [
        { code: '01', title: 'أضف للسلة', desc: 'اختر المنتجات المتوفرة مباشرة في المخزون.' },
        { code: '02', title: 'حدد الولاية', desc: 'اختر التوصيل للمنزل أو الاستلام من المحل.' },
        { code: '03', title: 'استلم وادفع', desc: 'تابع رمز طلبك وادفع عند التسليم.' },
      ],
      milestones: [
        { code: '01', title: 'استلام فوري', desc: 'يصل طلبك مباشرة إلى نقطة التحضير.' },
        { code: '02', title: 'تجهيز ومراقبة', desc: 'تأكيد الكمية والجودة قبل الإرسال.' },
        { code: '03', title: 'تسليم سلس', desc: 'استلام مريح في الوقت المحدد.' },
      ],
      stats: [
        { num: 2400, suffix: '+', label: 'طلب تم تسليمه' },
        { num: 45, suffix: 'د', label: 'متوسط التجهيز' },
        { num: 58, suffix: '', label: 'ولاية مغطاة' },
        { num: 99, suffix: '%', label: 'دقة الطلبات' },
      ],
      testimonials: [
        { quote: 'طلب سهل وسريع والتوصيل وصل في نفس اليوم بتغليف ممتاز.', author: 'وليد م.' },
        { quote: 'الأسعار مطابقة للمحل وتتبع الطلب عملي جداً.', author: 'كنزة أ.' },
        { quote: 'نفس الجودة العالية في كل مرة نطلب فيها.', author: 'فريد ح.' },
      ],
      faqs: [
        { q: 'ما هي طرق الدفع المتاحة؟', a: 'الدفع عند الاستلام أو مباشرة في نقطة البيع.' },
        { q: 'كيف أعرف سعر التوصيل؟', a: 'اختر ولايتك في السلة ليظهر السعر تلقائياً.' },
        { q: 'هل يمكنني الاستلام بنفسي؟', a: 'نعم، اختر الاستلام من المحل دون أي رسوم إضافية.' },
      ],
      priceRows: [
        { title: 'استلام من المحل', meta: 'جاهز خلال 20–30 دقيقة', priceNumber: 0 },
        { title: 'توصيل محلي سريع', meta: 'داخل نفس الولاية', priceNumber: 400 },
        { title: 'شحن بين الولايات', meta: 'توصيل متتبع 24–72 ساعة', priceNumber: 750 },
      ],
      logoStrip: ['مخزون مباشر', 'الدفع عند الاستلام', 'استلام فوري', 'تغليف آمن', 'تتبع الطلبات'],
      galleryLabels: ['الواجهة الرئيسية', 'تشكيلة اليوم', 'نقطة التسليم', 'تحضير الطرود', 'وصول حديث'],
      team: DEFAULT_TEAM,
    },
  },
  project_milestone: {
    fr: {
      cards: [
        { title: 'Direction Artistique & KV', desc: 'Conception visuelle, chartes et supports prêts à produire.', tag: 'Création' },
        { title: 'Activation Terrain & Événements', desc: 'Déploiement d’équipes formées sur vos points de vente et salons.', tag: 'Terrain' },
        { title: 'Suivi Jalons & Reporting', desc: 'Livrables validés étape par étape avec bilans photos et chiffres.', tag: 'Pilotage' },
      ],
      cards2: [
        { title: 'Impression & PLV', desc: 'Bâches, kakémonos, stands et habillage complet.', tag: 'Production' },
        { title: 'Couverture Multi-Wilayas', desc: 'Réseau d’animateurs vérifiés sur tout le territoire.', tag: 'Réseau' },
        { title: 'Budget Maîtrisé', desc: 'Devis détaillé par livrable et jalon contractuel.', tag: 'Transparence' },
      ],
      plans: [
        { title: 'Pack Cadrage & Concept', price: 65000, perks: ['Brief & direction artistique', 'Maquette KV validée', 'Planning de déploiement'] },
        { title: 'Campagne Clé en Main', price: 185000, highlighted: true, perks: ['Créa + Production supports', 'Équipe terrain dédiée', 'Reporting hebdomadaire'] },
        { title: 'Programme Multi-Villes', price: 420000, perks: ['Activation nationale', 'Chef de projet dédié', 'Tableau de bord KPI temps réel'] },
      ],
      schedule: [
        { day: 'J+1', time: '09:00', activity: 'Brief & Cadrage Projet', coach: 'Chef de projet' },
        { day: 'J+4', time: '14:00', activity: 'Validation KV & Supports', coach: 'Directeur Créa' },
        { day: 'J+7', time: '10:00', activity: 'Lancement Déploiement Terrain', coach: 'Superviseur' },
      ],
      steps: [
        { code: '01', title: 'Cahier des charges', desc: 'Alignement sur vos objectifs, délais et zones cibles.' },
        { code: '02', title: 'Création & Validation', desc: 'Livraison des visuels, prototypes et planning.' },
        { code: '03', title: 'Exécution & Bilan', desc: 'Déploiement terrain contrôlé et rapport final.' },
      ],
      milestones: [
        { code: 'M1', title: 'Brief & Concept Validé', desc: 'Cadrage complet, budget et rétroplanning signés.' },
        { code: 'M2', title: 'Production & BAT', desc: 'Impression, matériel PLV et briefing équipes.' },
        { code: 'M3', title: 'Terrain Live & Clôture', desc: 'Exécution contrôlée avec preuves photos et KPI.' },
      ],
      stats: [
        { num: 140, suffix: '+', label: 'Campagnes livrées' },
        { num: 32, suffix: '', label: 'Wilayas activées' },
        { num: 97, suffix: '%', label: 'Délais respectés' },
        { num: 48, suffix: 'h', label: 'Réponse devis' },
      ],
      testimonials: [
        { quote: 'Exécution rigoureuse du brief créa jusqu’au reporting final sur 12 points de vente.', author: 'Direction Marketing · Alger' },
        { quote: 'Réactivité exemplaire sur nos impressions urgentes et stands salons.', author: 'Responsable Événements' },
        { quote: 'Transparence totale à chaque jalon du projet.', author: 'Fondateur PME' },
      ],
      faqs: [
        { q: 'En combien de temps recevons-nous un devis ?', a: 'Nous transmettons une proposition chiffrée détaillée sous 24 à 48h ouvrées.' },
        { q: 'Couvrez-vous les déploiements hors Alger ?', a: 'Oui, notre réseau terrain intervient sur l’ensemble des grandes wilayas.' },
        { q: 'Comment rejoindre votre vivier de talents ?', a: 'Utilisez le formulaire de contact pour soumettre votre profil d’animateur ou créatif.' },
      ],
      priceRows: [
        { title: 'Cadrage & Identité Campagne', meta: 'Concept + déclinaisons clés', priceNumber: 65000 },
        { title: 'Production Stand & PLV', meta: 'Fabrication & logistique', priceNumber: 95000 },
        { title: 'Journée Activation Terrain', meta: 'Équipe encadrée + reporting', priceNumber: 28000 },
      ],
      logoStrip: ['DIRECTION CRÉA', 'IMPRESSION & PLV', 'ACTIVATION TERRAIN', 'PILOTAGE JALONS', 'REPORTING KPI'],
      galleryLabels: ['Key Visual Campagne', 'Stand Événementiel', 'Activation Point de Vente', 'Supports Imprimés', 'Équipe Terrain'],
      team: DEFAULT_TEAM,
    },
    en: {
      cards: [
        { title: 'Creative & Key Visuals', desc: 'Concept art, layouts, and print-ready campaign kits.', tag: 'Design' },
        { title: 'Field Activations', desc: 'Trained brand teams deployed across retail and trade shows.', tag: 'On-site' },
        { title: 'Milestone Tracking', desc: 'Structured delivery gates with clear photo and KPI proof.', tag: 'Delivery' },
      ],
      cards2: [
        { title: 'Print & POS Displays', desc: 'Banners, booths, and branded display materials.', tag: 'Production' },
        { title: 'Multi-Wilaya Reach', desc: 'Vetted field supervisors ready nationwide.', tag: 'Network' },
        { title: 'Scoped Budgets', desc: 'Clear itemized quotes per milestone.', tag: 'Clarity' },
      ],
      plans: [
        { title: 'Discovery & Concept', price: 65000, perks: ['Creative brief & direction', 'Approved KV toolkit', 'Rollout roadmap'] },
        { title: 'Turnkey Campaign', price: 185000, highlighted: true, perks: ['Design + Print production', 'Trained field crew', 'Weekly KPI reporting'] },
        { title: 'National Program', price: 420000, perks: ['Multi-city rollout', 'Dedicated account lead', 'Live executive dashboard'] },
      ],
      schedule: [
        { day: 'D+1', time: '09:00', activity: 'Project Kickoff & Brief', coach: 'Project Lead' },
        { day: 'D+4', time: '14:00', activity: 'KV & Print Proofing', coach: 'Creative Lead' },
        { day: 'D+7', time: '10:00', activity: 'Live Field Rollout', coach: 'Field Supervisor' },
      ],
      steps: [
        { code: '01', title: 'Scope & Brief', desc: 'Align goals, budget, locations, and dates.' },
        { code: '02', title: 'Create & Approve', desc: 'Deliver key visuals and production proofs.' },
        { code: '03', title: 'Deploy & Report', desc: 'Execute on-site and share verified wrap-up metrics.' },
      ],
      milestones: [
        { code: 'M1', title: 'Brief Sign-off', desc: 'Confirmed scope, budget, and schedule.' },
        { code: 'M2', title: 'Print & Kit Ready', desc: 'Materials produced and crew briefed.' },
        { code: 'M3', title: 'Field Live & Wrap', desc: 'Supervised execution with photo & KPI logs.' },
      ],
      stats: [
        { num: 140, suffix: '+', label: 'Projects shipped' },
        { num: 32, suffix: '', label: 'Cities covered' },
        { num: 97, suffix: '%', label: 'On-time milestones' },
        { num: 48, suffix: 'h', label: 'Quote turnaround' },
      ],
      testimonials: [
        { quote: 'Seamless execution from creative concept to retail rollout across 12 locations.', author: 'Marketing Director' },
        { quote: 'Fast turnaround on exhibition booths and sharp reporting.', author: 'Events Manager' },
        { quote: 'Complete visibility at every project milestone.', author: 'Founder, Retail Brand' },
      ],
      faqs: [
        { q: 'How quickly can we get a project quote?', a: 'We prepare a structured milestone quote within 24–48 business hours.' },
        { q: 'Do you handle nationwide deployments?', a: 'Yes, our field network covers major cities across the country.' },
        { q: 'How can field talents apply?', a: 'Submit your profile via the contact form to join our vetted roster.' },
      ],
      priceRows: [
        { title: 'Campaign Concept & KV', meta: 'Master artwork + adaptations', priceNumber: 65000 },
        { title: 'Booth & POS Fabrication', meta: 'Production + setup', priceNumber: 95000 },
        { title: 'Field Activation Day', meta: 'Supervised team + KPI report', priceNumber: 28000 },
      ],
      logoStrip: ['CREATIVE STUDIO', 'PRINT & POS', 'FIELD ACTIVATION', 'MILESTONE QA', 'KPI REPORTING'],
      galleryLabels: ['Key Visual Kit', 'Exhibition Booth', 'Retail Activation', 'Print Collateral', 'Field Team'],
      team: DEFAULT_TEAM,
    },
    ar: {
      cards: [
        { title: 'الإدارة الإبداعية والتصميم', desc: 'تصميم الهوية البصرية وملفات الحملات الجاهزة للطباعة.', tag: 'إبداع' },
        { title: 'التنشيط الميداني والفعاليات', desc: 'فرق ميدانية مؤهلة في نقاط البيع والمعارض.', tag: 'ميداني' },
        { title: 'متابعة المراحل والتقارير', desc: 'تسليم مرحلي موثق بالصور والأرقام.', tag: 'إشراف' },
      ],
      cards2: [
        { title: 'الطباعة ومنصات العرض', desc: 'تجهيز الأجنحة واللافتات ومواد العرض.', tag: 'إنتاج' },
        { title: 'تغطية وطنية شاملة', desc: 'شبكة منشطين ومشرفين عبر مختلف الولايات.', tag: 'شبكة' },
        { title: 'ميزانية مضبوطة', desc: 'عروض أسعار مفصلة لكل مرحلة وتسليم.', tag: 'وضوح' },
      ],
      plans: [
        { title: 'باقة التأطير والتصور', price: 65000, perks: ['دراسة المشروع والتصميم الأولي', 'اعتماد الهوية البصرية', 'جدول التنفيذ'] },
        { title: 'حملة متكاملة', price: 185000, highlighted: true, perks: ['تصميم + طباعة التجهيزات', 'فريق ميداني مخصص', 'تقارير أسبوعية'] },
        { title: 'برنامج متعدد الولايات', price: 420000, perks: ['تغطية وطنية', 'مدير مشروع متفرغ', 'لوحة متابعة فورية'] },
      ],
      schedule: [
        { day: 'ي+1', time: '09:00', activity: 'إطلاق المشروع ومراجعة المتطلبات', coach: 'مدير المشروع' },
        { day: 'ي+4', time: '14:00', activity: 'اعتماد التصاميم والمطبوعات', coach: 'المدير الإبداعي' },
        { day: 'ي+7', time: '10:00', activity: 'بدء التنفيذ الميداني', coach: 'المشرف الميداني' },
      ],
      steps: [
        { code: '01', title: 'تحديد النطاق', desc: 'مراجعة الأهداف والجدول الزمني ونقاط التنفيذ.' },
        { code: '02', title: 'التصميم والاعتماد', desc: 'تقديم النماذج والمواد الإبداعية للموافقة.' },
        { code: '03', title: 'التنفيذ والتقرير', desc: 'إدارة الميدان وتسليم التقرير النهائي.' },
      ],
      milestones: [
        { code: 'م1', title: 'اعتماد خطة العمل', desc: 'تثبيت الميزانية والجدول الزمني.' },
        { code: 'م2', title: 'الإنتاج والتجهيز', desc: 'طباعة المواد وتدريب الفريق الميداني.' },
        { code: 'م3', title: 'التنفيذ والإغلاق', desc: 'تقارير موثقة ونتائج نهائية.' },
      ],
      stats: [
        { num: 140, suffix: '+', label: 'حملة منفذة' },
        { num: 32, suffix: '', label: 'ولاية مغطاة' },
        { num: 97, suffix: '%', label: 'التزام بالمواعيد' },
        { num: 48, suffix: 'سا', label: 'إعداد العرض' },
      ],
      testimonials: [
        { quote: 'تنفيذ منظم من الفكرة الأولى حتى التقرير النهائي عبر 12 نقطة بيع.', author: 'إدارة التسويق' },
        { quote: 'سرعة استجابة رائعة في تجهيز الأجنحة والمطبوعات.', author: 'مسؤول الفعاليات' },
        { quote: 'شفافية واضحة في كل مرحلة من مراحل المشروع.', author: 'مؤسس شركة' },
      ],
      faqs: [
        { q: 'كم يستغرق إعداد عرض السعر؟', a: 'نرسل عرضاً مفصلاً حسب المراحل خلال 24 إلى 48 ساعة عمل.' },
        { q: 'هل تغطون جميع الولايات؟', a: 'نعم، فرقنا الميدانية تغطي أهم الولايات والمدن الكبرى.' },
        { q: 'كيف يمكن للمنشطين التسجيل معكم؟', a: 'عبر نموذج التواصل المخصص لاستقبال الكفاءات الميدانية.' },
      ],
      priceRows: [
        { title: 'تصور الحملة والهوية', meta: 'التصميم الرئيسي والتطبيقات', priceNumber: 65000 },
        { title: 'تصنيع الأجنحة ومنصات العرض', meta: 'إنتاج + تركيب', priceNumber: 95000 },
        { title: 'يوم تنشيط ميداني', meta: 'فريق مؤطر + تقرير أداء', priceNumber: 28000 },
      ],
      logoStrip: ['استوديو إبداعي', 'طباعة وتجهيز', 'تنشيط ميداني', 'متابعة المراحل', 'تقارير الأداء'],
      galleryLabels: ['الهوية البصرية', 'جناح معرض', 'تنشيط نقاط البيع', 'المطبوعات', 'الفريق الميداني'],
      team: DEFAULT_TEAM,
    },
  },
  rental_booking: {
    fr: {
      cards: [
        { title: 'Disponibilité Vérifiée', desc: 'Consultez les jours ouverts et bloquez vos dates sans double réservation.', tag: 'Calendrier' },
        { title: 'Parc Entretenu & Contrôlé', desc: 'Chaque unité est inspectée et préparée avant votre arrivée.', tag: 'Prêt' },
        { title: 'Tarifs Dégressifs Durée', desc: 'Remises automatiques sur les locations semaine et longue durée.', tag: 'Avantageux' },
      ],
      cards2: [
        { title: 'Remise & Restitution Rapide', desc: 'État des lieux clair sur fiche dès la prise en charge.', tag: 'Simple' },
        { title: 'Assistance Dédiée', desc: 'Équipe joignable pendant toute la durée de votre réservation.', tag: 'Support' },
        { title: 'Options Sur Demande', desc: 'Équipements complémentaires ou livraison sur site.', tag: 'Flexible' },
      ],
      plans: [
        { title: 'Forfait Journée', price: 6500, perks: ['Prise en charge matin', 'État des lieux inclus', 'Annulation souple 24h'] },
        { title: 'Forfait Week-End (3j)', price: 17500, highlighted: true, perks: ['Tarif réduit week-end', 'Priorité disponibilité', 'Assistance continue'] },
        { title: 'Location Semaine / Pro', price: 38000, perks: ['Jusqu’à -20% sur le tarif jour', 'Options incluses', 'Facturation entreprise'] },
      ],
      schedule: [
        { day: 'SAM–JEU', time: '08:30–12:00', activity: 'Départs & Prises en Charge' },
        { day: 'SAM–JEU', time: '14:00–18:30', activity: 'Retours & Inspections' },
      ],
      steps: [
        { code: '01', title: 'Vérifiez vos dates', desc: 'Cliquez sur les jours disponibles dans le calendrier.' },
        { code: '02', title: 'Sélectionnez l’unité', desc: 'Choisissez le bien ou l’équipement adapté.' },
        { code: '03', title: 'Confirmez la réservation', desc: 'Réception immédiate de votre référence de dossier.' },
      ],
      milestones: [
        { code: '01', title: 'Blocage des dates', desc: 'Pré-réservation instantanée de votre créneau.' },
        { code: '02', title: 'Préparation unité', desc: 'Contrôle technique et nettoyage avant remise.' },
        { code: '03', title: 'Remise des clés', desc: 'Accueil rapide et prise en main.' },
      ],
      stats: [
        { num: 850, suffix: '+', label: 'Locations honorées' },
        { num: 100, suffix: '%', label: 'Unités inspectées' },
        { num: 15, suffix: 'min', label: 'Check-in moyen' },
        { num: 4.9, suffix: '/5', label: 'Note locataires' },
      ],
      testimonials: [
        { quote: 'Calendrier à jour et matériel prêt à l’heure convenue, aucune surprise.', author: 'Riad S.' },
        { quote: 'Check-in très rapide et équipe arrangeante pour prolonger d’une journée.', author: 'Salim G.' },
        { quote: 'Propreté et état irréprochables.', author: 'Meriem L.' },
      ],
      faqs: [
        { q: 'Comment vérifier qu’une date est libre ?', a: 'Les jours disponibles sont affichés en vert dans le calendrier ci-dessous.' },
        { q: 'Quelles pièces faut-il le jour de la remise ?', a: 'Une pièce d’identité valide et la référence de votre réservation.' },
        { q: 'Proposez-vous des tarifs mensuels ?', a: 'Oui, contactez-nous via le formulaire pour un devis longue durée.' },
      ],
      priceRows: [
        { title: 'Option Livraison / Reprise sur site', meta: 'Selon zone géographique', priceNumber: 2500 },
        { title: 'Extension Horaires Soirée', meta: 'Restitution tardive', priceNumber: 1500 },
        { title: 'Pack Équipement Complémentaire', meta: 'Par réservation', priceNumber: 2000 },
      ],
      logoStrip: ['CALENDRIER TEMPS RÉEL', 'PARC CONTRÔLÉ', 'TARIFS SEMAINE', 'CHECK-IN RAPIDE', 'ASSISTANCE 7/7'],
      galleryLabels: ['Vue d’ensemble', 'Espace Intérieur', 'Équipements Inclus', 'Détails Qualité', 'Zone Accès'],
      team: DEFAULT_TEAM,
    },
    en: {
      cards: [
        { title: 'Verified Availability', desc: 'See open dates live with zero double-booking.', tag: 'Calendar' },
        { title: 'Inspected Fleet & Spaces', desc: 'Cleaned and safety-checked before every handover.', tag: 'Ready' },
        { title: 'Multi-Day Savings', desc: 'Automatic discounts on weekend and weekly bookings.', tag: 'Value' },
      ],
      cards2: [
        { title: 'Fast Handover', desc: 'Clear digital condition check at pickup and return.', tag: 'Simple' },
        { title: 'Dedicated Support', desc: 'Direct assistance throughout your rental window.', tag: 'Care' },
        { title: 'Flexible Add-ons', desc: 'Extra gear or on-site delivery available.', tag: 'Options' },
      ],
      plans: [
        { title: 'Day Rate', price: 6500, perks: ['Morning pickup', 'Standard inspection included', '24h flexible change'] },
        { title: 'Weekend Pass (3d)', price: 17500, highlighted: true, perks: ['Discounted weekend rate', 'Priority availability', 'Full support'] },
        { title: 'Weekly / Pro Rate', price: 38000, perks: ['Up to 20% off daily rate', 'Add-on bundle ready', 'Business invoicing'] },
      ],
      schedule: [
        { day: 'SAT–THU', time: '08:30–12:00', activity: 'Pickups & Check-ins' },
        { day: 'SAT–THU', time: '14:00–18:30', activity: 'Returns & Inspections' },
      ],
      steps: [
        { code: '01', title: 'Pick Your Dates', desc: 'Tap green available days on the calendar.' },
        { code: '02', title: 'Select Unit', desc: 'Choose the asset or space that fits your needs.' },
        { code: '03', title: 'Confirm Slot', desc: 'Receive your booking code right away.' },
      ],
      milestones: [
        { code: '01', title: 'Date Lock', desc: 'Instant hold on your chosen dates.' },
        { code: '02', title: 'Pre-Check', desc: 'Prep and inspection ahead of arrival.' },
        { code: '03', title: 'Key Handover', desc: 'Smooth check-in in minutes.' },
      ],
      stats: [
        { num: 850, suffix: '+', label: 'Bookings completed' },
        { num: 100, suffix: '%', label: 'Pre-checked units' },
        { num: 15, suffix: 'min', label: 'Avg check-in' },
        { num: 4.9, suffix: '/5', label: 'Guest rating' },
      ],
      testimonials: [
        { quote: 'Accurate availability calendar and unit ready right on schedule.', author: 'Riad S.' },
        { quote: 'Quick check-in and seamless one-day extension.', author: 'Salim G.' },
        { quote: 'Clean, reliable, and transparently priced.', author: 'Meriem L.' },
      ],
      faqs: [
        { q: 'How do I check open dates?', a: 'Available days appear in green on the interactive calendar below.' },
        { q: 'What ID is needed at pickup?', a: 'A valid ID card and your booking reference code.' },
        { q: 'Do you offer monthly rentals?', a: 'Yes, reach out via the booking form for custom long-term pricing.' },
      ],
      priceRows: [
        { title: 'On-Site Delivery / Pickup', meta: 'Depending on distance', priceNumber: 2500 },
        { title: 'Late Return Extension', meta: 'Evening drop-off', priceNumber: 1500 },
        { title: 'Accessory Kit', meta: 'Per booking', priceNumber: 2000 },
      ],
      logoStrip: ['LIVE CALENDAR', 'INSPECTED UNITS', 'WEEKLY RATES', 'FAST CHECK-IN', '7/7 SUPPORT'],
      galleryLabels: ['Overview', 'Interior View', 'Included Gear', 'Finish Details', 'Access Point'],
      team: DEFAULT_TEAM,
    },
    ar: {
      cards: [
        { title: 'توفر محدث ومؤكد', desc: 'اطلع على الأيام المتاحة واحجز مواعيدك بدون تعارض.', tag: 'تقويم' },
        { title: 'تجهيز وفحص دوري', desc: 'تتم معاينة وتنظيف كل وحدة قبل تسليمها.', tag: 'جاهز' },
        { title: 'أسعار مخفضة للمدد الطويلة', desc: 'تخفيضات تلقائية لحجوزات نهاية الأسبوع والأسبوع.', tag: 'توفير' },
      ],
      cards2: [
        { title: 'استلام وتسليم سريع', desc: 'معاينة واضحة عند الاستلام والإرجاع.', tag: 'سلس' },
        { title: 'مرافقة متواصلة', desc: 'فريق دعم متاح طوال فترة الإيجار.', tag: 'دعم' },
        { title: 'إضافات مرنة', desc: 'تجهيزات إضافية أو توصيل للموقع عند الطلب.', tag: 'مرونة' },
      ],
      plans: [
        { title: 'تعرفة اليوم الواحد', price: 6500, perks: ['استلام صباحي', 'فحص حالة مشمول', 'تعديل مرن قبل 24 ساعة'] },
        { title: 'عرض نهاية الأسبوع (3 أيام)', price: 17500, highlighted: true, perks: ['سعر مخفض', 'أولوية الحجز', 'دعم مستمر'] },
        { title: 'عرض الأسبوع / الشركات', price: 38000, perks: ['خصم يصل إلى 20%', 'خيارات مدمجة', 'فوترة للمؤسسات'] },
      ],
      schedule: [
        { day: 'السبت–الخميس', time: '08:30–12:00', activity: 'مواعيد التسليم والانطلاق' },
        { day: 'السبت–الخميس', time: '14:00–18:30', activity: 'الاسترجاع والمعاينة' },
      ],
      steps: [
        { code: '01', title: 'تحقق من التواريخ', desc: 'اضغط على الأيام الخضراء في التقويم.' },
        { code: '02', title: 'اختر الوحدة', desc: 'حدد المركبة أو القاعة أو المعدات المناسبة.' },
        { code: '03', title: 'أكّد الحجز', desc: 'احصل على رقم مرجعك فوراً.' },
      ],
      milestones: [
        { code: '01', title: 'حجز الموعد', desc: 'تثبيت فوري للتواريخ المختارة.' },
        { code: '02', title: 'التحضير والفحص', desc: 'تنظيف وفحص تقني قبل التسليم.' },
        { code: '03', title: 'التسليم الميداني', desc: 'استلام سريع وبسيط.' },
      ],
      stats: [
        { num: 850, suffix: '+', label: 'حجز مكتمل' },
        { num: 100, suffix: '%', label: 'وحدات مفحوصة' },
        { num: 15, suffix: 'د', label: 'متوسط الاستلام' },
        { num: 4.9, suffix: '/5', label: 'تقييم المستأجرين' },
      ],
      testimonials: [
        { quote: 'تقويم دقيق والوحدة كانت جاهزة تماماً في الموعد المحدد.', author: 'رياض س.' },
        { quote: 'إجراءات استلام سريعة ومرونة كبيرة عند تمديد المدة.', author: 'سليم ق.' },
        { quote: 'نظافة ممتازة ووضوح في الأسعار.', author: 'مريم ل.' },
      ],
      faqs: [
        { q: 'كيف أعرف الأيام المتاحة؟', a: 'الأيام المتاحة تظهر باللون الأخضر في تقويم التوفر.' },
        { q: 'ما الوثائق المطلوبة عند الاستلام؟', a: 'بطاقة هوية سارية ورقم مرجع الحجز.' },
        { q: 'هل توفرون عقوداً شهرية؟', a: 'نعم، أرسل طلباً عبر النموذج للحصول على عرض طويل المدة.' },
      ],
      priceRows: [
        { title: 'خدمة التوصيل والاسترجاع', meta: 'حسب المنطقة', priceNumber: 2500 },
        { title: 'تمديد الإرجاع المسائي', meta: 'تسليم متأخر', priceNumber: 1500 },
        { title: 'حقيبة التجهيزات الإضافية', meta: 'لكل حجز', priceNumber: 2000 },
      ],
      logoStrip: ['تقويم مباشر', 'فحص دوري', 'تعرفة أسبوعية', 'استلام سريع', 'دعم متواصل'],
      galleryLabels: ['نظرة عامة', 'المساحة الداخلية', 'التجهيزات المرفقة', 'تفاصيل الجودة', 'نقطة الوصول'],
      team: DEFAULT_TEAM,
    },
  },
  education_cohort: {
    fr: {
      cards: [
        { title: 'Cohortes en Petits Groupes', desc: 'Places limitées pour garantir un accompagnement individuel de chaque apprenant.', tag: 'Pédagogie' },
        { title: 'Pratique & Projets Réels', desc: 'Ateliers appliqués, études de cas et évaluations continues.', tag: 'Terrain' },
        { title: 'Attestation de Formation', desc: 'Certificat de fin de parcours remis après validation des acquis.', tag: 'Certifiant' },
      ],
      cards2: [
        { title: 'Supports & Exercices Inclus', desc: 'Fiches de révision et ressources accessibles pendant tout le cycle.', tag: 'Inclus' },
        { title: 'Horaires Adaptés', desc: 'Sessions en journée, soir ou week-end pour étudiants et actifs.', tag: 'Souple' },
        { title: 'Suivi Admissions', desc: 'Entretien d’orientation gratuit pour choisir le bon niveau.', tag: 'Conseil' },
      ],
      plans: [
        { title: 'Atelier Intensif', price: 12000, perks: ['12 heures pratiques', 'Support de cours inclus', 'Groupe réduit'] },
        { title: 'Parcours Certifiant', price: 32000, highlighted: true, perks: ['6 semaines encadrées', 'Projet final évalué', 'Attestation officielle'] },
        { title: 'Formation Entreprise', price: 75000, perks: ['Programme sur mesure', 'Suivi des acquis', 'Facturation dédiée'] },
      ],
      schedule: [
        { day: 'SAM', time: '09:30', activity: 'Module Pratique · Niveau 1', coach: 'Prof. Benmansour' },
        { day: 'MAR', time: '18:00', activity: 'Atelier Soirée & Coaching', coach: 'Prof. Zerrouki' },
        { day: 'JEU', time: '17:30', activity: 'Préparation Certification', coach: 'Prof. Benmansour' },
      ],
      steps: [
        { code: '01', title: 'Dépôt de candidature', desc: 'Choisissez la formation et laissez vos coordonnées.' },
        { code: '02', title: 'Test ou orientation', desc: 'Échange rapide pour confirmer la cohorte adaptée.' },
        { code: '03', title: 'Intégration & Suivi', desc: 'Accès aux séances, supports et évaluations.' },
      ],
      milestones: [
        { code: 'S1', title: 'Fondamentaux', desc: 'Prise en main des bases et premiers exercices.' },
        { code: 'S3', title: 'Cas Pratiques', desc: 'Mises en situation encadrées par les formateurs.' },
        { code: 'S6', title: 'Évaluation & Diplôme', desc: 'Soutenance finale et remise d’attestation.' },
      ],
      stats: [
        { num: 680, suffix: '+', label: 'Apprenants formés' },
        { num: 12, suffix: '', label: 'Max par groupe' },
        { num: 94, suffix: '%', label: 'Taux de réussite' },
        { num: 8, suffix: '', label: 'Formateurs experts' },
      ],
      testimonials: [
        { quote: 'Pédagogie très concrète, j’ai pu appliquer les notions dès la deuxième semaine.', author: 'Chaima B.' },
        { quote: 'Petits groupes et formateurs vraiment patients et disponibles.', author: 'Oussama K.' },
        { quote: 'Organisation sérieuse du dossier d’admission jusqu’au certificat.', author: 'Lynda M.' },
      ],
      faqs: [
        { q: 'Faut-il un prérequis pour s’inscrire ?', a: 'Un rapide bilan de niveau permet de vous orienter vers le groupe le plus adapté.' },
        { q: 'Délivrez-vous une attestation en fin de cycle ?', a: 'Oui, chaque stagiaire reçoit son attestation après validation.' },
        { q: 'Le paiement peut-il être échelonné ?', a: 'Oui, nos parcours longs proposent un règlement en deux ou trois tranches.' },
      ],
      priceRows: [
        { title: 'Frais de dossier & Test niveau', meta: 'Déduit lors de l’inscription', priceNumber: 1500 },
        { title: 'Séance Rattrapage Individuelle', meta: '1h avec formateur', priceNumber: 3000 },
        { title: 'Kit Manuel & Support Imprimé', meta: 'Remis en début de session', priceNumber: 2000 },
      ],
      logoStrip: ['PETITS GROUPES', 'ATTESTATION INCLUSE', 'PROJETS PRATIQUES', 'HORAIRES FLEXIBLES', 'SUIVI PÉDAGOGIQUE'],
      galleryLabels: ['Salle de Formation', 'Atelier Pratique', 'Travaux en Groupe', 'Remise d’Attestations', 'Espace Ressources'],
      team: [
        { name: 'Prof. Adel Benmansour', roleFr: 'Directeur Pédagogique', roleAr: 'المدير البيداغوجي', roleEn: 'Academic Director' },
        { name: 'Nesrine Zerrouki', roleFr: 'Formatrice Principale', roleAr: 'مكونة رئيسية', roleEn: 'Lead Instructor' },
        { name: 'Tarek Belkacem', roleFr: 'Coach Projets & Évaluations', roleAr: 'مشرف المشاريع والتقييم', roleEn: 'Projects & Assessment Coach' },
      ],
    },
    en: {
      cards: [
        { title: 'Small Cohort Sizes', desc: 'Capped seats so every student receives direct feedback.', tag: 'Focused' },
        { title: 'Hands-On Projects', desc: 'Applied workshops, live labs, and graded checkpoints.', tag: 'Practical' },
        { title: 'Verified Certificate', desc: 'Official completion certificate awarded upon assessment.', tag: 'Certified' },
      ],
      cards2: [
        { title: 'Coursework Included', desc: 'Study guides and practice exercises included.', tag: 'Included' },
        { title: 'Flexible Tracks', desc: 'Daytime, evening, and weekend cohorts available.', tag: 'Flexible' },
        { title: 'Admissions Guidance', desc: 'Brief placement call to pick the right track.', tag: 'Support' },
      ],
      plans: [
        { title: 'Intensive Workshop', price: 12000, perks: ['12 practical hours', 'Study materials included', 'Small cohort'] },
        { title: 'Certified Track', price: 32000, highlighted: true, perks: ['6 guided weeks', 'Evaluated capstone', 'Official certificate'] },
        { title: 'Corporate Cohort', price: 75000, perks: ['Tailored syllabus', 'Progress reports', 'Team invoicing'] },
      ],
      schedule: [
        { day: 'SAT', time: '09:30', activity: 'Hands-On Module · Level 1', coach: 'Prof. Benmansour' },
        { day: 'TUE', time: '18:00', activity: 'Evening Lab & Coaching', coach: 'Prof. Zerrouki' },
        { day: 'THU', time: '17:30', activity: 'Certification Prep', coach: 'Prof. Benmansour' },
      ],
      steps: [
        { code: '01', title: 'Submit Application', desc: 'Choose a program and share your contact info.' },
        { code: '02', title: 'Quick Placement', desc: 'Confirm the best cohort schedule for your level.' },
        { code: '03', title: 'Start Learning', desc: 'Join sessions, practice weekly, and earn certification.' },
      ],
      milestones: [
        { code: 'W1', title: 'Foundations', desc: 'Core concepts and guided starter labs.' },
        { code: 'W3', title: 'Applied Practice', desc: 'Real scenarios supervised by instructors.' },
        { code: 'W6', title: 'Final Review', desc: 'Project presentation and certificate award.' },
      ],
      stats: [
        { num: 680, suffix: '+', label: 'Graduates trained' },
        { num: 12, suffix: '', label: 'Max per cohort' },
        { num: 94, suffix: '%', label: 'Completion rate' },
        { num: 8, suffix: '', label: 'Expert instructors' },
      ],
      testimonials: [
        { quote: 'Very practical curriculum—I applied the skills in my job by week two.', author: 'Chaima B.' },
        { quote: 'Small groups and attentive instructors who answer every question.', author: 'Oussama K.' },
        { quote: 'Smooth admissions process right through final certification.', author: 'Lynda M.' },
      ],
      faqs: [
        { q: 'Are prerequisites required?', a: 'We run a brief placement check so you join the cohort best suited to you.' },
        { q: 'Do graduates receive a certificate?', a: 'Yes, an official certificate is issued upon completing assessments.' },
        { q: 'Are installment plans available?', a: 'Yes, multi-week tracks offer split payment options.' },
      ],
      priceRows: [
        { title: 'Registration & Placement', meta: 'Credited toward tuition', priceNumber: 1500 },
        { title: '1-on-1 Catch-up Session', meta: '60 min with instructor', priceNumber: 3000 },
        { title: 'Printed Course Kit', meta: 'Provided at orientation', priceNumber: 2000 },
      ],
      logoStrip: ['SMALL COHORTS', 'CERTIFIED TRACKS', 'HANDS-ON LABS', 'FLEXIBLE HOURS', 'CAREER SUPPORT'],
      galleryLabels: ['Lecture Studio', 'Workshop Lab', 'Group Session', 'Certificate Day', 'Resource Library'],
      team: [
        { name: 'Prof. Adel Benmansour', roleFr: 'Directeur Pédagogique', roleAr: 'المدير البيداغوجي', roleEn: 'Academic Director' },
        { name: 'Nesrine Zerrouki', roleFr: 'Formatrice Principale', roleAr: 'مكونة رئيسية', roleEn: 'Lead Instructor' },
        { name: 'Tarek Belkacem', roleFr: 'Coach Projets & Évaluations', roleAr: 'مشرف المشاريع والتقييم', roleEn: 'Projects & Assessment Coach' },
      ],
    },
    ar: {
      cards: [
        { title: 'أفواج محدودة العدد', desc: 'عدد مقاعد مضبوط لضمان متابعة فردية لكل متكون.', tag: 'بيداغوجيا' },
        { title: 'تطبيق ومشاريع حقيقية', desc: 'ورشات عملية ودراسات حالة وتقييم مستمر.', tag: 'تطبيقي' },
        { title: 'شهادة نهاية التكوين', desc: 'شهادة معتمدة تُسلم بعد اجتياز التقييم.', tag: 'معتمد' },
      ],
      cards2: [
        { title: 'المناهج والتمارين مشمولة', desc: 'مذكرات ومراجع متاحة طوال الدورة.', tag: 'مشمول' },
        { title: 'توقيت مرن', desc: 'حصص صباحية أو مسائية أو نهاية الأسبوع.', tag: 'مرن' },
        { title: 'مرافقة التسجيل', desc: 'مقابلة توجيهية لاختيار المستوى المناسب.', tag: 'إرشاد' },
      ],
      plans: [
        { title: 'ورشة مكثفة', price: 12000, perks: ['12 ساعة تطبيقية', 'مواد تدريبية مشمولة', 'فوج مصغر'] },
        { title: 'مسار تكويني متوج بشهادة', price: 32000, highlighted: true, perks: ['6 أسابيع مؤطرة', 'مشروع تخرج مقيّم', 'شهادة رسمية'] },
        { title: 'تكوين للمؤسسات', price: 75000, perks: ['برنامج مخصص', 'تقارير متابعة', 'فوترة للشركات'] },
      ],
      schedule: [
        { day: 'السبت', time: '09:30', activity: 'وحدة تطبيقية · المستوى 1', coach: 'الأستاذ بن منصور' },
        { day: 'الثلاثاء', time: '18:00', activity: 'ورشة مسائية وتأطير', coach: 'الأستاذة زروقي' },
        { day: 'الخميس', time: '17:30', activity: 'تحضير الشهادة النهائية', coach: 'الأستاذ بن منصور' },
      ],
      steps: [
        { code: '01', title: 'تقديم الطلب', desc: 'اختر التكوين وسجل بياناتك في النموذج.' },
        { code: '02', title: 'توجيه المستوى', desc: 'تواصل سريع لتحديد الفوج المناسب لك.' },
        { code: '03', title: 'بدء الدراسة', desc: 'حضور الحصص والورشات حتى نيل الشهادة.' },
      ],
      milestones: [
        { code: 'أ1', title: 'الأساسيات', desc: 'اكتساب المفاهيم الأولى والتمارين الموجهة.' },
        { code: 'أ3', title: 'المشاريع التطبيقية', desc: 'تطبيق عملي بإشراف الأساتذة.' },
        { code: 'أ6', title: 'التقييم والشهادة', desc: 'عرض المشروع وتسليم الشهادة.' },
      ],
      stats: [
        { num: 680, suffix: '+', label: 'متخرج' },
        { num: 12, suffix: '', label: 'الحد الأقصى للفوج' },
        { num: 94, suffix: '%', label: 'نسبة النجاح' },
        { num: 8, suffix: '', label: 'مكونين خبراء' },
      ],
      testimonials: [
        { quote: 'تكوين عملي جداً ساعدني على تطبيق المهارات مباشرة في عملي.', author: 'شيماء ب.' },
        { quote: 'أفواج صغيرة وأساتذة صبورون يجيبون على كل استفسار.', author: 'أسامة ك.' },
        { quote: 'تنظيم محكم من مرحلة التسجيل إلى استلام الشهادة.', author: 'ليندة م.' },
      ],
      faqs: [
        { q: 'هل يشترط مستوى مسبق للتسجيل؟', a: 'نجري تقييماً سريعاً لتوجيهك إلى الفوج المناسب لمستواك.' },
        { q: 'هل أتحصل على شهادة في النهاية؟', a: 'نعم، تُمنح شهادة تكوين عند إتمام التقييم.' },
        { q: 'هل الدفع بالتقسيط متاح؟', a: 'نعم، في المسارات الطويلة يمكن تقسيم الرسوم على دفعتين أو ثلاث.' },
      ],
      priceRows: [
        { title: 'رسوم الملف وتحديد المستوى', meta: 'تُخصم عند التسجيل النهائي', priceNumber: 1500 },
        { title: 'حصة استدراك فردية', meta: 'ساعة واحدة مع المكون', priceNumber: 3000 },
        { title: 'حقيبة المراجع المطبوعة', meta: 'تُسلم عند الانطلاق', priceNumber: 2000 },
      ],
      logoStrip: ['أفواج مصغرة', 'شهادات معتمدة', 'ورشات تطبيقية', 'توقيت مرن', 'متابعة بيداغوجية'],
      galleryLabels: ['قاعة الدروس', 'ورشة التطبيق', 'عمل المجموعات', 'حفل التخرج', 'مكتبة الموارد'],
      team: [
        { name: 'Prof. Adel Benmansour', roleFr: 'Directeur Pédagogique', roleAr: 'المدير البيداغوجي', roleEn: 'Academic Director' },
        { name: 'Nesrine Zerrouki', roleFr: 'Formatrice Principale', roleAr: 'مكونة رئيسية', roleEn: 'Lead Instructor' },
        { name: 'Tarek Belkacem', roleFr: 'Coach Projets & Évaluations', roleAr: 'مشرف المشاريع والتقييم', roleEn: 'Projects & Assessment Coach' },
      ],
    },
  },
  freelance_solo: {
    fr: {
      cards: [
        { title: 'Accompagnement Direct', desc: 'Un seul interlocuteur expert du cadrage jusqu’à la livraison finale.', tag: '1-à-1' },
        { title: 'Livrables Clés en Main', desc: 'Sources propres, documentation et révisions incluses.', tag: 'Qualité' },
        { title: 'Délais Engagés', desc: 'Jalons hebdomadaires clairs et respect du calendrier.', tag: 'Fiable' },
      ],
      cards2: [
        { title: 'Audit Initial Rapide', desc: 'Diagnostic gratuit de 20 min pour cerner votre besoin.', tag: 'Offert' },
        { title: 'Tarif Forfaitaire ou Régie', desc: 'Facturation claire au livrable ou à l’abonnement mensuel.', tag: 'Souple' },
        { title: 'Support Post-Livraison', desc: 'Assistance et ajustements inclus après mise en ligne.', tag: 'Garantie' },
      ],
      plans: [
        { title: 'Sprint Express', price: 25000, perks: ['Cadrage 1h', '1 livrable ciblé sous 5 jours', '2 tours de retouches'] },
        { title: 'Mission Complète', price: 75000, highlighted: true, perks: ['Conception + réalisation', 'Suivi hebdomadaire', 'Support 30 jours post-livraison'] },
        { title: 'Retainer Mensuel', price: 110000, perks: ['Disponibilité prioritaire', 'Mises à jour continues', 'Points mensuels'] },
      ],
      schedule: [
        { day: 'SAM–MAR', time: '09:30–12:30', activity: 'Appels Découverte & Cadrage' },
        { day: 'MER–JEU', time: '14:00–17:00', activity: 'Revues Livrables Clients' },
      ],
      steps: [
        { code: '01', title: 'Partagez votre brief', desc: 'Expliquez votre objectif et vos délais souhaités.' },
        { code: '02', title: 'Proposition sous 24h', desc: 'Périmètre précis, livrables et planning validés.' },
        { code: '03', title: 'Réalisation & Livraison', desc: 'Points réguliers jusqu’à validation finale.' },
      ],
      milestones: [
        { code: '01', title: 'Cadrage & Audit', desc: 'Compréhension du besoin et feuille de route.' },
        { code: '02', title: 'Production itérative', desc: 'Premiers prototypes livrés rapidement.' },
        { code: '03', title: 'Validation & Handover', desc: 'Livraison propre et prise en main.' },
      ],
      stats: [
        { num: 64, suffix: '+', label: 'Missions livrées' },
        { num: 98, suffix: '%', label: 'Clients satisfaits' },
        { num: 24, suffix: 'h', label: 'Délai réponse' },
        { num: 5, suffix: 'ans', label: 'Expérience terrain' },
      ],
      testimonials: [
        { quote: 'Communication fluide, livrable impeccable et respect total des délais.', author: 'Nassim K.' },
        { quote: 'A su transformer un besoin flou en solution concrète en moins de deux semaines.', author: 'Amira Z.' },
        { quote: 'Partenaire de confiance sur nos projets récurrents.', author: 'Hichem D.' },
      ],
      faqs: [
        { q: 'Comment démarrer une collaboration ?', a: 'Envoyez quelques lignes sur votre projet via le formulaire pour fixer un appel.' },
        { q: 'Travaillez-vous au forfait ou au tarif journalier ?', a: 'Les deux formules sont possibles selon la visibilité de votre périmètre.' },
        { q: 'Les retouches sont-elles comprises ?', a: 'Oui, chaque forfait intègre au moins deux cycles d’ajustements.' },
      ],
      priceRows: [
        { title: 'Consultation Stratégique (1h)', meta: 'Diagnostic et recommandations', priceNumber: 6000 },
        { title: 'Journée d’Expertise Dédiée', meta: 'Production / Conseil', priceNumber: 18000 },
        { title: 'Pack Maintenance Mensuelle', meta: 'Mises à jour & support prioritaire', priceNumber: 22000 },
      ],
      logoStrip: ['INTERLOCUTEUR UNIQUE', 'LIVRAISON CLÉ EN MAIN', 'DÉLAIS RESPECTÉS', 'FACTURATION CLAIRE', 'SUPPORT CONTINU'],
      galleryLabels: ['Étude de Cas 01', 'Système Livré', 'Atelier Conception', 'Interface Finale', 'Documentation'],
      team: DEFAULT_TEAM.slice(0, 1),
    },
    en: {
      cards: [
        { title: 'Direct 1-on-1 Partner', desc: 'Single senior specialist from scoping through final launch.', tag: 'Direct' },
        { title: 'Production-Ready Output', desc: 'Clean files, documentation, and revisions included.', tag: 'Quality' },
        { title: 'Predictable Milestones', desc: 'Weekly check-ins and reliable turnaround.', tag: 'On-time' },
      ],
      cards2: [
        { title: '20-Min Discovery Call', desc: 'Complimentary scoping chat to align priorities.', tag: 'Free' },
        { title: 'Fixed or Retainer Pricing', desc: 'Pick per-project pricing or ongoing monthly support.', tag: 'Flexible' },
        { title: 'Post-Launch Support', desc: 'Follow-up fixes included after handover.', tag: 'Included' },
      ],
      plans: [
        { title: 'Express Sprint', price: 25000, perks: ['1h scoping call', 'Focused deliverable in 5 days', '2 revision rounds'] },
        { title: 'Full Engagement', price: 75000, highlighted: true, perks: ['End-to-end delivery', 'Weekly demos', '30-day launch support'] },
        { title: 'Monthly Retainer', price: 110000, perks: ['Priority bandwidth', 'Continuous updates', 'Monthly review'] },
      ],
      schedule: [
        { day: 'SAT–TUE', time: '09:30–12:30', activity: 'Discovery & Scoping Calls' },
        { day: 'WED–THU', time: '14:00–17:00', activity: 'Deliverable Reviews' },
      ],
      steps: [
        { code: '01', title: 'Share Your Brief', desc: 'Outline your goal, timeline, and priorities.' },
        { code: '02', title: '24h Proposal', desc: 'Receive a clear scope, price, and schedule.' },
        { code: '03', title: 'Build & Ship', desc: 'Iterative reviews through clean final sign-off.' },
      ],
      milestones: [
        { code: '01', title: 'Discovery', desc: 'Align goals and technical roadmap.' },
        { code: '02', title: 'Draft Delivery', desc: 'Hands-on prototypes for early feedback.' },
        { code: '03', title: 'Final Handover', desc: 'Polished output with full documentation.' },
      ],
      stats: [
        { num: 64, suffix: '+', label: 'Projects shipped' },
        { num: 98, suffix: '%', label: 'Client satisfaction' },
        { num: 24, suffix: 'h', label: 'Response SLA' },
        { num: 5, suffix: 'yrs', label: 'Field experience' },
      ],
      testimonials: [
        { quote: 'Clear communication, sharp execution, and zero missed deadlines.', author: 'Nassim K.' },
        { quote: 'Turned an open idea into a shipped product in under two weeks.', author: 'Amira Z.' },
        { quote: 'Trusted go-to partner for our recurring releases.', author: 'Hichem D.' },
      ],
      faqs: [
        { q: 'How do we kick off a project?', a: 'Send a short summary in the form below to schedule a discovery call.' },
        { q: 'Fixed scope or day rate?', a: 'Both are available depending on how defined your deliverables are.' },
        { q: 'Are revisions included?', a: 'Yes, every engagement includes at least two structured revision rounds.' },
      ],
      priceRows: [
        { title: 'Strategy Session (1h)', meta: 'Audit & action plan', priceNumber: 6000 },
        { title: 'Dedicated Consulting Day', meta: 'Hands-on delivery', priceNumber: 18000 },
        { title: 'Monthly Support Plan', meta: 'Priority fixes & updates', priceNumber: 22000 },
      ],
      logoStrip: ['DIRECT EXPERT', 'CLEAN DELIVERY', 'ON-TIME MILESTONES', 'CLEAR PRICING', 'POST-LAUNCH CARE'],
      galleryLabels: ['Case Study 01', 'Shipped System', 'Design Sprint', 'Final Output', 'Handover Docs'],
      team: DEFAULT_TEAM.slice(0, 1),
    },
    ar: {
      cards: [
        { title: 'تواصل مباشر مع الخبير', desc: 'شريك واحد يتابع مشروعك من الدراسة إلى التسليم النهائي.', tag: 'مباشر' },
        { title: 'نتائج جاهزة للاستخدام', desc: 'تسليم منظم مع التوثيق والتعديلات المشمولة.', tag: 'جودة' },
        { title: 'التزام بالمواعيد', desc: 'مراحل أسبوعية واضحة وتسليم في الوقت المحدد.', tag: 'موثوق' },
      ],
      cards2: [
        { title: 'مكالمة استكشافية مجانية', desc: '20 دقيقة لفهم احتياجاتك وتحديد الأولويات.', tag: 'مجانية' },
        { title: 'باقات أو تعاقد شهري', desc: 'تسعير واضح حسب المشروع أو باشتراك دوري.', tag: 'مرن' },
        { title: 'دعم ما بعد التسليم', desc: 'متابعة وضبط إضافي بعد إطلاق المشروع.', tag: 'ضمان' },
      ],
      plans: [
        { title: 'سبرينت سريع', price: 25000, perks: ['جلسة تأطير لمدة ساعة', 'تسليم مركز خلال 5 أيام', 'جولتا تعديلات'] },
        { title: 'مهمة متكاملة', price: 75000, highlighted: true, perks: ['تنفيذ شامل من البداية للنهاية', 'متابعة أسبوعية', 'دعم 30 يوماً بعد التسليم'] },
        { title: 'مرافقة شهرية', price: 110000, perks: ['أولوية التنفيذ', 'تحديثات مستمرة', 'مراجعة شهرية'] },
      ],
      schedule: [
        { day: 'السبت–الثلاثاء', time: '09:30–12:30', activity: 'مكالمات الاستكشاف والتأطير' },
        { day: 'الأربعاء–الخميس', time: '14:00–17:00', activity: 'مراجعة المخرجات مع العملاء' },
      ],
      steps: [
        { code: '01', title: 'شارك فكرتك', desc: 'لخص هدفك والجدول الزمني المطلوب.' },
        { code: '02', title: 'عرض خلال 24 ساعة', desc: 'نطاق عمل واضح وتكلفة محددة.' },
        { code: '03', title: 'التنفيذ والتسليم', desc: 'مراجعات دورية حتى الاعتماد النهائي.' },
      ],
      milestones: [
        { code: '01', title: 'الفهم والتخطيط', desc: 'تحديد المتطلبات وخارطة الطريق.' },
        { code: '02', title: 'الإنتاج التدريجي', desc: 'عرض نماذج أولية للمراجعة المبكرة.' },
        { code: '03', title: 'التسليم النهائي', desc: 'مخرجات نهائية مع الشرح والتوثيق.' },
      ],
      stats: [
        { num: 64, suffix: '+', label: 'مشروع منجز' },
        { num: 98, suffix: '%', label: 'رضا العملاء' },
        { num: 24, suffix: 'سا', label: 'سرعة الرد' },
        { num: 5, suffix: 'سنوات', label: 'خبرة عملية' },
      ],
      testimonials: [
        { quote: 'تواصل سلس وتنفيذ متقن مع التزام كامل بالآجال.', author: 'نسيم ك.' },
        { quote: 'حوّل الفكرة إلى منتج عملي متكامل في أقل من أسبوعين.', author: 'أميرة ز.' },
        { quote: 'شريك موثوق في مشاريعنا المتكررة.', author: 'هشام د.' },
      ],
      faqs: [
        { q: 'كيف نبدأ العمل معاً؟', a: 'أرسل نبذة قصيرة عبر النموذج لحجز مكالمة سريعة.' },
        { q: 'هل التسعير بالمشروع أم باليوم؟', a: 'نوفر الخيارين حسب وضوح نطاق المشروع.' },
        { q: 'هل التعديلات مشمولة؟', a: 'نعم، تتضمن كل باقة جولتين من التعديلات على الأقل.' },
      ],
      priceRows: [
        { title: 'جلسة استشارية (ساعة)', meta: 'تدقيق وخطة عمل', priceNumber: 6000 },
        { title: 'يوم عمل مخصص', meta: 'تنفيذ واستشارة', priceNumber: 18000 },
        { title: 'باقة الصيانة الشهرية', meta: 'تحديثات ودعم أولوي', priceNumber: 22000 },
      ],
      logoStrip: ['خبير مباشر', 'تسليم متكامل', 'التزام بالموعد', 'أسعار واضحة', 'دعم مستمر'],
      galleryLabels: ['دراسة حالة 01', 'نظام منجز', 'ورشة تصميم', 'الواجهة النهائية', 'ملف التوثيق'],
      team: DEFAULT_TEAM.slice(0, 1),
    },
  },
  trading_commercial: {
    fr: {
      cards: [
        { title: 'Approvisionnement Gros & Semi-Gros', desc: 'Disponibilité continue et tarifs dégressifs dès 10 unités.', tag: 'B2B' },
        { title: 'Facturation & Conformité', desc: 'Factures proforma, bons de livraison et dossiers administratifs complets.', tag: 'Pro' },
        { title: 'Expédition Multi-Wilayas', desc: 'Préparation palette ou colis avec suivi logistique dédié.', tag: 'Logistique' },
      ],
      cards2: [
        { title: 'Stock Tampon Sécurisé', desc: 'Réassort rapide pour éviter toute rupture sur vos rayons.', tag: 'Stock' },
        { title: 'Conditions Partenaires', desc: 'Remises volume et accompagnement commercial dédié.', tag: 'Partenaire' },
        { title: 'Contrôle Lots & Qualité', desc: 'Vérification stricte des références avant expédition.', tag: 'Qualité' },
      ],
      plans: [
        { title: 'Palier 10–49 unités', price: 0, perks: ['Tarif revendeur -10%', 'Préparation sous 24h', 'Proforma immédiate'] },
        { title: 'Palier 50–199 unités', price: 0, highlighted: true, perks: ['Tarif grossiste -18%', 'Priorité d’allocation stock', 'Livraison franco dès seuil'] },
        { title: 'Contrat Distributeur 200+', price: 0, perks: ['Conditions cadre sur mesure', 'Gestionnaire de compte', 'Planning réassort fixe'] },
      ],
      schedule: [
        { day: 'SAM–JEU', time: '08:00–12:00', activity: 'Enlèvements Dépôt & Grossistes' },
        { day: 'SAM–JEU', time: '13:30–17:00', activity: 'Expéditions Inter-Wilayas' },
      ],
      steps: [
        { code: '01', title: 'Sélection des références', desc: 'Consultez les fiches techniques et paliers de quantités.' },
        { code: '02', title: 'Demande de proforma', desc: 'Indiquez vos volumes et votre wilaya de livraison.' },
        { code: '03', title: 'Expédition & Facture', desc: 'Validation rapide et départ sous 24 à 48h.' },
      ],
      milestones: [
        { code: '01', title: 'Réception RFQ', desc: 'Chiffrage proforma sous quelques heures.' },
        { code: '02', title: 'Préparation Lots', desc: 'Colisage, étiquetage et bon de livraison.' },
        { code: '03', title: 'Réception Entrepôt', desc: 'Livraison conforme avec facturation complète.' },
      ],
      stats: [
        { num: 320, suffix: '+', label: 'Clients B2B actifs' },
        { num: 48, suffix: '', label: 'Wilayas livrées' },
        { num: 24, suffix: 'h', label: 'Préparation commande' },
        { num: 99, suffix: '%', label: 'Taux de disponibilité' },
      ],
      testimonials: [
        { quote: 'Proformas rapides, stock réel et palettes livrées sans casse ni retard.', author: 'Gérant Distribution · Sétif' },
        { quote: 'Conditions volume transparentes qui nous permettent de planifier nos marges.', author: 'Acheteur · Oran' },
        { quote: 'Service commercial réactif même sur les commandes urgentes.', author: 'Responsable Appro · Alger' },
      ],
      faqs: [
        { q: 'Quel est le minimum de commande B2B ?', a: 'Les paliers démarrent à partir de 10 unités ou selon colisage catalogue.' },
        { q: 'Établissez-vous des factures proforma ?', a: 'Oui, chaque demande de devis génère une proforma détaillée.' },
        { q: 'Livrez-vous partout en Algérie ?', a: 'Oui, par transporteur dédié ou remise à votre transporteur habituel.' },
      ],
      priceRows: [
        { title: 'Palier Revendeur (10–49 u)', meta: 'Remise -10% · Proforma incluse', priceNumber: 4500 },
        { title: 'Palier Grossiste (50–199 u)', meta: 'Remise -18% · Priorité stock', priceNumber: 3900 },
        { title: 'Palier Distributeur (200+ u)', meta: 'Remise -25% · Franco selon zone', priceNumber: 3400 },
      ],
      logoStrip: ['FACTURATION PRO', 'TARIFS DÉGRESSIFS', 'STOCK DISPONIBLE', 'EXPÉDITION PALETTE', 'RÉSEAU B2B'],
      galleryLabels: ['Entrepôt Central', 'Palettes Prêtes', 'Contrôle Qualité', 'Showroom B2B', 'Quai Expédition'],
      team: DEFAULT_TEAM,
    },
    en: {
      cards: [
        { title: 'Wholesale Supply', desc: 'Consistent inventory with tiered volume breaks from 10+ units.', tag: 'B2B' },
        { title: 'Proforma & Invoicing', desc: 'Compliant commercial invoices and delivery notes on every order.', tag: 'Compliant' },
        { title: 'Nationwide Freight', desc: 'Palletized or carton dispatch across all wilayas.', tag: 'Logistics' },
      ],
      cards2: [
        { title: 'Safety Buffer Stock', desc: 'Fast replenishment so your shelves stay stocked.', tag: 'Inventory' },
        { title: 'Trade Account Terms', desc: 'Dedicated rep and repeat-volume discounts.', tag: 'Partners' },
        { title: 'Batch QC', desc: 'Every lot verified prior to dock dispatch.', tag: 'Quality' },
      ],
      plans: [
        { title: 'Reseller Tier (10–49)', price: 0, perks: ['10% volume discount', '24h dispatch prep', 'Instant proforma'] },
        { title: 'Wholesaler Tier (50–199)', price: 0, highlighted: true, perks: ['18% wholesale discount', 'Priority stock hold', 'Freight subsidy eligible'] },
        { title: 'Distributor Contract (200+)', price: 0, perks: ['Bespoke contract pricing', 'Dedicated account lead', 'Scheduled replenishment'] },
      ],
      schedule: [
        { day: 'SAT–THU', time: '08:00–12:00', activity: 'Warehouse Pickup Window' },
        { day: 'SAT–THU', time: '13:30–17:00', activity: 'Inter-Wilaya Carrier Dispatch' },
      ],
      steps: [
        { code: '01', title: 'Select SKUs', desc: 'Review specs and volume price breaks.' },
        { code: '02', title: 'Request Proforma', desc: 'Submit quantities and destination wilaya.' },
        { code: '03', title: 'Ship & Invoice', desc: 'Fast dispatch within 24–48 hours.' },
      ],
      milestones: [
        { code: '01', title: 'RFQ Received', desc: 'Proforma issued within hours.' },
        { code: '02', title: 'Picking & Packing', desc: 'Labeled cartons and delivery manifest.' },
        { code: '03', title: 'Delivered', desc: 'Verified arrival with full tax invoice.' },
      ],
      stats: [
        { num: 320, suffix: '+', label: 'Active trade accounts' },
        { num: 48, suffix: '', label: 'Wilayas served' },
        { num: 24, suffix: 'h', label: 'Order prep SLA' },
        { num: 99, suffix: '%', label: 'Fill rate' },
      ],
      testimonials: [
        { quote: 'Fast proforma quotes, accurate stock counts, and pallets arriving on time.', author: 'Distribution Manager · Setif' },
        { quote: 'Clear volume tiers make margin planning effortless.', author: 'Procurement Lead · Oran' },
        { quote: 'Responsive sales desk even on urgent restocks.', author: 'Supply Manager · Algiers' },
      ],
      faqs: [
        { q: 'What is the minimum wholesale order?', a: 'Volume tiers start at 10 units or standard master carton.' },
        { q: 'Do you issue official proforma invoices?', a: 'Yes, every quote request receives an itemized proforma invoice.' },
        { q: 'Do you ship nationwide?', a: 'Yes, via partner freight carriers or your nominated transporter.' },
      ],
      priceRows: [
        { title: 'Reseller Tier (10–49 u)', meta: '10% off · Proforma included', priceNumber: 4500 },
        { title: 'Wholesaler Tier (50–199 u)', meta: '18% off · Priority stock', priceNumber: 3900 },
        { title: 'Distributor Tier (200+ u)', meta: '25% off · Volume freight', priceNumber: 3400 },
      ],
      logoStrip: ['TAX INVOICING', 'VOLUME TIERS', 'READY INVENTORY', 'PALLET DISPATCH', 'B2B NETWORK'],
      galleryLabels: ['Main Warehouse', 'Ready Pallets', 'QC Inspection', 'B2B Showroom', 'Loading Bay'],
      team: DEFAULT_TEAM,
    },
    ar: {
      cards: [
        { title: 'توريد الجملة ونصف الجملة', desc: 'مخزون متواصل وأسعار تفضيلية ابتداءً من 10 وحدات.', tag: 'B2B' },
        { title: 'فوترة نظامية ووثائق كاملة', desc: 'فواتير أولية ووصولات تسليم مطابقة للمعايير.', tag: 'احترافي' },
        { title: 'شحن لمختلف الولايات', desc: 'تجهيز الطرود والمنصات مع متابعة التوصيل.', tag: 'لوجستيك' },
      ],
      cards2: [
        { title: 'مخزون أمان متوفر', desc: 'تزويد سريع لتفادي أي انقطاع في السلع.', tag: 'مخزون' },
        { title: 'شروط مخصصة للشركاء', desc: 'خصومات الكمية ومرافقة تجارية خاصة.', tag: 'شراكة' },
        { title: 'مراقبة الدفعات والجودة', desc: 'فحص كل طلبية قبل الشحن.', tag: 'جودة' },
      ],
      plans: [
        { title: 'فئة الموزع الفرعي (10–49)', price: 0, perks: ['خصم 10% على السعر', 'تجهيز خلال 24 ساعة', 'فاتورة أولية فورية'] },
        { title: 'فئة الجملة (50–199)', price: 0, highlighted: true, perks: ['خصم 18% للجملة', 'أولوية حجز المخزون', 'تسهيلات في الشحن'] },
        { title: 'عقد التوزيع (200+)', price: 0, perks: ['شروط تعاقد خاصة', 'مدير حساب مخصص', 'جدولة تزويد ثابتة'] },
      ],
      schedule: [
        { day: 'السبت–الخميس', time: '08:00–12:00', activity: 'استلام تجار الجملة من المستودع' },
        { day: 'السبت–الخميس', time: '13:30–17:00', activity: 'شحن الطلبيات بين الولايات' },
      ],
      steps: [
        { code: '01', title: 'اختيار المراجع', desc: 'تصفح المواصفات وشرائح الأسعار حسب الكمية.' },
        { code: '02', title: 'طلب فاتورة أولية', desc: 'حدد الكميات وولاية التسليم.' },
        { code: '03', title: 'الشحن والفوترة', desc: 'تجهيز وانطلاق خلال 24 إلى 48 ساعة.' },
      ],
      milestones: [
        { code: '01', title: 'استلام الطلب', desc: 'إصدار الفاتورة الأولية خلال ساعات.' },
        { code: '02', title: 'التجهيز والتغليف', desc: 'تحضير الطرود ووصل التسليم.' },
        { code: '03', title: 'الوصول للمستودع', desc: 'تسليم مطابق مع الفاتورة النهائية.' },
      ],
      stats: [
        { num: 320, suffix: '+', label: 'شريك تجاري نشط' },
        { num: 48, suffix: '', label: 'ولاية مغطاة' },
        { num: 24, suffix: 'سا', label: 'تجهيز الطلبية' },
        { num: 99, suffix: '%', label: 'توفر المخزون' },
      ],
      testimonials: [
        { quote: 'فواتير سريعة ومخزون حقيقي وشحن يصل دون تأخير.', author: 'مسير توزيع · سطيف' },
        { quote: 'وضوح أسعار الكميات يساعدنا في ضبط هوامش الربح.', author: 'مسؤول مشتريات · وهران' },
        { quote: 'فريق تجاري متجاوب حتى في الطلبيات المستعجلة.', author: 'مدير تموين · الجزائر' },
      ],
      faqs: [
        { q: 'ما هو الحد الأدنى لطلب الجملة؟', a: 'تبدأ الأسعار التفاضلية من 10 وحدات أو طرد قياسي.' },
        { q: 'هل تصدرون فواتير أولية؟', a: 'نعم، كل طلب عرض سعر يحصل على فاتورة أولية مفصلة.' },
        { q: 'هل تشحنون لجميع الولايات؟', a: 'نعم، عبر شركات النقل المتعاقدة أو الناقل المفضل لديكم.' },
      ],
      priceRows: [
        { title: 'شريحة نصف الجملة (10–49)', meta: 'خصم 10% · فاتورة أولية مشمولة', priceNumber: 4500 },
        { title: 'شريحة الجملة (50–199)', meta: 'خصم 18% · أولوية المخزون', priceNumber: 3900 },
        { title: 'شريحة الموزع (200+)', meta: 'خصم 25% · شحن تفاضلي', priceNumber: 3400 },
      ],
      logoStrip: ['فوترة نظامية', 'أسعار الكميات', 'مخزون متوفر', 'شحن المنصات', 'شبكة B2B'],
      galleryLabels: ['المستودع الرئيسي', 'منصات جاهزة', 'مراقبة الجودة', 'صالة العرض المهنية', 'رصيف الشحن'],
      team: DEFAULT_TEAM,
    },
  },
  medical_clinic: {
    fr: {
      cards: [
        { title: 'Consultations Spécialisées', desc: 'Prise en charge médicale attentive avec dossier suivi.', tag: 'Soins' },
        { title: 'Plateau Technique Moderne', desc: 'Équipements de diagnostic précis sur place pour gagner du temps.', tag: 'Diagnostic' },
        { title: 'Parcours PatientFluide', desc: 'Rendez-vous planifiés pour limiter l’attente en cabinet.', tag: 'Accueil' },
      ],
      cards2: [
        { title: 'Préparer Votre Visite', desc: 'Apportez vos anciens bilans, ordonnances et pièce d’identité.', tag: 'Conseil' },
        { title: 'Protocoles d’Hygiène', desc: 'Stérilisation rigoureuse des salles et instruments.', tag: 'Sécurité' },
        { title: 'Suivi Post-Consultation', desc: 'Compte rendu clair et coordination des contrôles.', tag: 'Suivi' },
      ],
      plans: [
        { title: 'Consultation Standard', price: 2500, perks: ['Examen clinique complet', 'Ordonnance & recommandations', 'Créneau planifié'] },
        { title: 'Bilan Complet & Imagerie', price: 6500, highlighted: true, perks: ['Consultation + examens sur place', 'Compte rendu le jour même', 'Suivi de contrôle inclus'] },
        { title: 'Suivi Périodique', price: 11000, perks: ['3 visites programmées', 'Priorité créneaux', 'Coordination dossier médical'] },
      ],
      schedule: [
        { day: 'SAM–JEU', time: '08:30–12:30', activity: 'Consultations Matin', coach: 'Dr. Benali' },
        { day: 'SAM–MER', time: '14:00–17:30', activity: 'Examens & Contrôles', coach: 'Dr. Boudiaf' },
      ],
      steps: [
        { code: '01', title: 'Demande de rendez-vous', desc: 'Indiquez le motif et vos disponibilités.' },
        { code: '02', title: 'Confirmation secrétariat', desc: 'Validation rapide de l’horaire et consignes.' },
        { code: '03', title: 'Consultation au cabinet', desc: 'Prise en charge ponctuelle et suivi personnalisé.' },
      ],
      milestones: [
        { code: '01', title: 'Accueil & Anamnèse', desc: 'Ouverture et mise à jour du dossier patient.' },
        { code: '02', title: 'Examen & Diagnostic', desc: 'Évaluation clinique claire et expliquée.' },
        { code: '03', title: 'Plan de Suivi', desc: 'Traitement adapté et date de prochain contrôle.' },
      ],
      stats: [
        { num: 4500, suffix: '+', label: 'Patients suivis' },
        { num: 15, suffix: 'ans', label: 'Expérience clinique' },
        { num: 4, suffix: '', label: 'Praticiens spécialistes' },
        { num: 15, suffix: 'min', label: 'Délai accueil moyen' },
      ],
      testimonials: [
        { quote: 'Écoute attentive, explications claires et cabinet d’une propreté exemplaire.', author: 'Hakim B.' },
        { quote: 'Rendez-vous respecté à l’heure et bilan remis immédiatement.', author: 'Meriem K.' },
        { quote: 'Secrétariat accueillant et prise en charge rassurante.', author: 'Djamila S.' },
      ],
      faqs: [
        { q: 'Faut-il prendre rendez-vous avant de venir ?', a: 'Oui, la prise de rendez-vous en ligne ou par téléphone garantit votre passage sans longue attente.' },
        { q: 'Quels documents apporter le jour de la consultation ?', a: 'Vos derniers bilans médicaux, ordonnances en cours et pièce d’identité.' },
        { q: 'Assurez-vous les urgences rapides ?', a: 'Appelez directement le secrétariat pour vérifier les créneaux prioritaires du jour.' },
      ],
      priceRows: [
        { title: 'Consultation Spécialiste', meta: '30 min · Examen clinique', priceNumber: 2500 },
        { title: 'Visite de Contrôle', meta: 'Suivi sous 15 jours', priceNumber: 1500 },
        { title: 'Bilan Diagnostique Complet', meta: 'Consultation + examens ciblés', priceNumber: 6000 },
      ],
      logoStrip: ['CABINET MÉDICAL', 'DIAGNOSTIC SUR PLACE', 'STÉRILISATION CERTIFIÉE', 'RDV EN LIGNE', 'SUIVI PATIENT'],
      galleryLabels: ['Accueil Patients', 'Salle Consultation', 'Plateau Diagnostic', 'Espace Stérilisation', 'Salle d’Attente'],
      team: [
        { name: 'Dr. Farid Benali', roleFr: 'Médecin Chef · Spécialiste', roleAr: 'الطبيب الرئيسي · أخصائي', roleEn: 'Lead Physician' },
        { name: 'Dr. Nadia Boudiaf', roleFr: 'Praticienne Diagnostic & Suivi', roleAr: 'طبيبة الفحص والمتابعة', roleEn: 'Diagnostic Specialist' },
        { name: 'Imene Taleb', roleFr: 'Coordinatrice Accueil Patient', roleAr: 'منسقة استقبال المرضى', roleEn: 'Patient Coordinator' },
      ],
    },
    en: {
      cards: [
        { title: 'Specialist Consultations', desc: 'Attentive clinical care backed by structured patient records.', tag: 'Care' },
        { title: 'On-Site Diagnostics', desc: 'Accurate equipment on site so results arrive promptly.', tag: 'Diagnostics' },
        { title: 'Calm Patient Flow', desc: 'Scheduled appointments designed to minimize waiting.', tag: 'Scheduling' },
      ],
      cards2: [
        { title: 'Prepare Your Visit', desc: 'Bring prior lab results, prescriptions, and ID.', tag: 'Guide' },
        { title: 'Clinical Hygiene', desc: 'Strict sterilization protocols across all exam rooms.', tag: 'Safety' },
        { title: 'Follow-up Care', desc: 'Clear written summaries and coordinated check-ins.', tag: 'Continuity' },
      ],
      plans: [
        { title: 'Standard Consultation', price: 2500, perks: ['Full clinical exam', 'Prescription & guidance', 'Reserved slot'] },
        { title: 'Full Diagnostic Checkup', price: 6500, highlighted: true, perks: ['Consult + on-site screening', 'Same-day report', 'Follow-up included'] },
        { title: 'Care Continuity Plan', price: 11000, perks: ['3 scheduled visits', 'Priority booking', 'Record coordination'] },
      ],
      schedule: [
        { day: 'SAT–THU', time: '08:30–12:30', activity: 'Morning Consultations', coach: 'Dr. Benali' },
        { day: 'SAT–WED', time: '14:00–17:30', activity: 'Diagnostics & Follow-ups', coach: 'Dr. Boudiaf' },
      ],
      steps: [
        { code: '01', title: 'Request a Slot', desc: 'Share your reason for visit and preferred window.' },
        { code: '02', title: 'Desk Confirmation', desc: 'Quick confirmation and pre-visit prep notes.' },
        { code: '03', title: 'In-Clinic Visit', desc: 'Punctual care and clear next steps.' },
      ],
      milestones: [
        { code: '01', title: 'Intake & History', desc: 'Updating records calmly at reception.' },
        { code: '02', title: 'Exam & Explanation', desc: 'Clear findings explained in plain language.' },
        { code: '03', title: 'Recovery Plan', desc: 'Tailored treatment and checkup schedule.' },
      ],
      stats: [
        { num: 4500, suffix: '+', label: 'Patients cared for' },
        { num: 15, suffix: 'yrs', label: 'Clinical practice' },
        { num: 4, suffix: '', label: 'Specialists' },
        { num: 15, suffix: 'min', label: 'Avg wait time' },
      ],
      testimonials: [
        { quote: 'Attentive listening, clear explanations, and spotless exam rooms.', author: 'Hakim B.' },
        { quote: 'Seen right on time and received my diagnostic summary same day.', author: 'Meriem K.' },
        { quote: 'Kind front desk and reassuring care throughout.', author: 'Djamila S.' },
      ],
      faqs: [
        { q: 'Do I need to book in advance?', a: 'Yes, online or phone booking keeps waiting times short.' },
        { q: 'What should I bring to my visit?', a: 'Bring recent test results, current prescriptions, and a photo ID.' },
        { q: 'Can urgent cases be seen same day?', a: 'Call reception directly for priority triage slots.' },
      ],
      priceRows: [
        { title: 'Specialist Consultation', meta: '30 min · Clinical exam', priceNumber: 2500 },
        { title: 'Follow-up Check', meta: 'Within 15 days', priceNumber: 1500 },
        { title: 'Complete Screening', meta: 'Consult + targeted tests', priceNumber: 6000 },
      ],
      logoStrip: ['SPECIALIST CLINIC', 'ON-SITE IMAGING', 'STERILE CARE', 'ONLINE BOOKING', 'PATIENT RECORDS'],
      galleryLabels: ['Patient Reception', 'Exam Suite', 'Diagnostics Room', 'Sterilization Area', 'Waiting Lounge'],
      team: [
        { name: 'Dr. Farid Benali', roleFr: 'Médecin Chef · Spécialiste', roleAr: 'الطبيب الرئيسي · أخصائي', roleEn: 'Lead Physician' },
        { name: 'Dr. Nadia Boudiaf', roleFr: 'Praticienne Diagnostic & Suivi', roleAr: 'طبيبة الفحص والمتابعة', roleEn: 'Diagnostic Specialist' },
        { name: 'Imene Taleb', roleFr: 'Coordinatrice Accueil Patient', roleAr: 'منسقة استقبال المرضى', roleEn: 'Patient Coordinator' },
      ],
    },
    ar: {
      cards: [
        { title: 'استشارات طبية متخصصة', desc: 'رعاية دقيقة مع ملف طبي منتظم لكل مريض.', tag: 'رعاية' },
        { title: 'تجهيزات تشخيص حديثة', desc: 'فحوصات مخبرية وتصوير في نفس العيادة لتوفير الوقت.', tag: 'تشخيص' },
        { title: 'تنظيم مريح للمواعيد', desc: 'حجز مسبق يقلل من مدة الانتظار داخل العيادة.', tag: 'استقبال' },
      ],
      cards2: [
        { title: 'تحضير زيارتكم', desc: 'يُرجى إحضار التحاليل السابقة والوصفات وبطاقة الهوية.', tag: 'توجيه' },
        { title: 'تعقيم ومعايير سلامة', desc: 'تنظيف وتعقيم صارم لقاعات الفحص والأدوات.', tag: 'أمان' },
        { title: 'متابعة ما بعد الفحص', desc: 'تقرير طبي واضح وبرمجة مواعيد المراقبة.', tag: 'متابعة' },
      ],
      plans: [
        { title: 'استشارة طبية عامة/متخصصة', price: 2500, perks: ['فحص سريري كامل', 'وصفة وتوجيهات علاجية', 'موعد مضبوط'] },
        { title: 'فحص شامل وتشخيص', price: 6500, highlighted: true, perks: ['استشارة + فحوصات بالمكان', 'النتائج في نفس اليوم', 'زيارة مراقبة مشمولة'] },
        { title: 'باقة المتابعة الدورية', price: 11000, perks: ['3 مواعيد مبرمجة', 'أولوية الحجز', 'تنسيق الملف الطبي'] },
      ],
      schedule: [
        { day: 'السبت–الخميس', time: '08:30–12:30', activity: 'الفحوصات الصباحية', coach: 'د. بن علي' },
        { day: 'السبت–الأربعاء', time: '14:00–17:30', activity: 'التشخيص والمراقبة', coach: 'د. بوضياف' },
      ],
      steps: [
        { code: '01', title: 'طلب الموعد', desc: 'حدد سبب الزيارة والأوقات المناسبة لك.' },
        { code: '02', title: 'تأكيد الاستقبال', desc: 'مراجعة سريعة وإرسال إرشادات التحضير.' },
        { code: '03', title: 'الفحص في العيادة', desc: 'استقبال منظم ومتابعة طبية دقيقة.' },
      ],
      milestones: [
        { code: '01', title: 'الاستقبال والملف', desc: 'تحديث التاريخ الطبي بهدوء.' },
        { code: '02', title: 'الفحص والتشخيص', desc: 'شرح واضح للنتائج وخيارات العلاج.' },
        { code: '03', title: 'خطة المتابعة', desc: 'برنامج علاجي وموعد المراقبة.' },
      ],
      stats: [
        { num: 4500, suffix: '+', label: 'مريض تمت متابعته' },
        { num: 15, suffix: 'سنة', label: 'خبرة طبية' },
        { num: 4, suffix: '', label: 'أطباء مختصين' },
        { num: 15, suffix: 'د', label: 'متوسط الانتظار' },
      ],
      testimonials: [
        { quote: 'حسن استماع وشرح واضح للوضع الصحي مع نظافة ممتازة للعيادة.', author: 'حكيم ب.' },
        { quote: 'احترموا موعدي بدقة وتسلمت نتائج الفحص في نفس اليوم.', author: 'مريم ك.' },
        { quote: 'استقبال لطيف واهتمام مطمئن طوال الزيارة.', author: 'جميلة س.' },
      ],
      faqs: [
        { q: 'هل يلزم حجز موعد مسبق؟', a: 'نعم، الحجز عبر الموقع أو الهاتف يضمن استقبالكم دون انتظار طويل.' },
        { q: 'ماذا أحضر معي يوم الفحص؟', a: 'التحاليل أو الصور الطبية السابقة والوصفات الحالية وبطاقة الهوية.' },
        { q: 'هل تستقبلون الحالات المستعجلة؟', a: 'اتصلوا بالاستقبال مباشرة للتحقق من المواعيد الأولوية المتاحة.' },
      ],
      priceRows: [
        { title: 'استشارة مختص', meta: '30 دقيقة · فحص سريري', priceNumber: 2500 },
        { title: 'زيارة مراقبة', meta: 'خلال 15 يوماً', priceNumber: 1500 },
        { title: 'فحص تشخيصي متكامل', meta: 'استشارة + فحوصات موجهة', priceNumber: 6000 },
      ],
      logoStrip: ['عيادة مختصة', 'تشخيص فوري', 'تعقيم معتمد', 'حجز إلكتروني', 'ملف طبي'],
      galleryLabels: ['استقبال المرضى', 'قاعة الفحص', 'وحدة التشخيص', 'قسم التعقيم', 'قاعة الانتظار'],
      team: [
        { name: 'Dr. Farid Benali', roleFr: 'Médecin Chef · Spécialiste', roleAr: 'الطبيب الرئيسي · أخصائي', roleEn: 'Lead Physician' },
        { name: 'Dr. Nadia Boudiaf', roleFr: 'Praticienne Diagnostic & Suivi', roleAr: 'طبيبة الفحص والمتابعة', roleEn: 'Diagnostic Specialist' },
        { name: 'Imene Taleb', roleFr: 'Coordinatrice Accueil Patient', roleAr: 'منسقة استقبال المرضى', roleEn: 'Patient Coordinator' },
      ],
    },
  },
  auto_garage: {
    fr: {
      cards: [
        { title: 'Diagnostic Électronique Valise', desc: 'Lecture calculateurs, défauts moteur et contrôle capteurs multi-marques.', tag: 'Diagnostic' },
        { title: 'Entretien & Vidange Express', desc: 'Huiles homologuées, filtres OEM et contrôle 25 points.', tag: 'Atelier' },
        { title: 'Freinage, Train & Climatisation', desc: 'Intervention sécurisée avec devis validé avant travaux.', tag: 'Garanti' },
      ],
      cards2: [
        { title: 'Pièces Certifiées', desc: 'Traçabilité pièces d’origine ou équivalence garantie.', tag: 'Origine' },
        { title: 'Devis Transparent', desc: 'Aucun supplément facturé sans votre accord préalable.', tag: 'Clair' },
        { title: 'Suivi Carnet Véhicule', desc: 'Historique kilométrage et prochaines échéances conservé.', tag: 'Suivi' },
      ],
      plans: [
        { title: 'Révision Vidange', price: 5500, perks: ['Vidange huile synthétique', 'Remplacement filtre huile', 'Contrôle 15 points sécurité'] },
        { title: 'Entretien Complet', price: 12500, highlighted: true, perks: ['Vidange + 4 filtres', 'Diagnostic valise offert', 'Contrôle freins & batterie'] },
        { title: 'Forfait Flotte Pro', price: 32000, perks: ['Priorité pont élévateur', 'Facturation mensuelle', 'Suivi parc multi-véhicules'] },
      ],
      schedule: [
        { day: 'SAM–JEU', time: '08:30–12:30', activity: 'Réception & Vidanges Express' },
        { day: 'SAM–JEU', time: '13:30–17:30', activity: 'Mécanique & Diagnostics Complexes' },
      ],
      steps: [
        { code: '01', title: 'Prise de RDV', desc: 'Indiquez votre véhicule, kilométrage et besoin.' },
        { code: '02', title: 'Contrôle & Devis', desc: 'Inspection sur pont et validation claire avant réparation.' },
        { code: '03', title: 'Restitution testée', desc: 'Essai routier, garantie pièces et fiche d’entretien.' },
      ],
      milestones: [
        { code: '01', title: 'Accueil Véhicule', desc: 'Relevé kilométrique et tour visuel.' },
        { code: '02', title: 'Intervention Atelier', desc: 'Mécaniciens qualifiés et outillage calibré.' },
        { code: '03', title: 'Contrôle Final', desc: 'Vérification sécurité avant remise des clés.' },
      ],
      stats: [
        { num: 3200, suffix: '+', label: 'Véhicules entretenus' },
        { num: 4, suffix: '', label: 'Ponts atelier actifs' },
        { num: 100, suffix: '%', label: 'Devis validés avant travaux' },
        { num: 6, suffix: 'mois', label: 'Garantie main-d’œuvre' },
      ],
      testimonials: [
        { quote: 'Panne trouvée rapidement à la valise et tarif respecté à la lettre.', author: 'Mourad T.' },
        { quote: 'Atelier propre, pièces montrées après démontage et délai tenu.', author: 'Khaled B.' },
        { quote: 'Nous confions nos 5 utilitaires pour les révisions régulières.', author: 'Gérant Logistique' },
      ],
      faqs: [
        { q: 'Faites-vous un devis avant de commencer ?', a: 'Oui, chaque intervention est chiffrée et validée avec vous avant montage.' },
        { q: 'Travaillez-vous sur rendez-vous sans attente ?', a: 'Oui, réservez votre créneau ci-dessous pour bloquer un pont dès votre arrivée.' },
        { q: 'Prenez-vous en charge les flottes d’entreprise ?', a: 'Oui, avec contrat d’entretien et facturation périodique.' },
      ],
      priceRows: [
        { title: 'Diagnostic Valise Multi-Marques', meta: 'Rapport défauts imprimé', priceNumber: 2000 },
        { title: 'Recharge Climatisation', meta: 'Contrôle fuites + gaz', priceNumber: 4500 },
        { title: 'Changement Plaquettes Avant', meta: 'Montage + purge contrôle', priceNumber: 3500 },
      ],
      logoStrip: ['DIAGNOSTIC VALISE', 'PIÈCES CERTIFIÉES', 'ENTRETIEN FLOTTES', 'DEVIS TRANSPARENT', 'GARANTIE ATELIER'],
      galleryLabels: ['Baie Atelier', 'Banc Diagnostic', 'Espace Vidange', 'Stock Pièces', 'Réception Clients'],
      team: [
        { name: 'Hakim Meziani', roleFr: 'Chef d’Atelier Mécanique', roleAr: 'رئيس ورشة الميكانيك', roleEn: 'Master Mechanic' },
        { name: 'Youcef Rahmani', roleFr: 'Électricien & Diagnostic Auto', roleAr: 'أخصائي كهرباء وتشخيص السيارات', roleEn: 'Auto Diagnostics Tech' },
        { name: 'Samir Ouali', roleFr: 'Conseiller Réception Atelier', roleAr: 'مستشار استقبال الزبائن', roleEn: 'Service Advisor' },
      ],
    },
    en: {
      cards: [
        { title: 'OBD & ECU Diagnostics', desc: 'Multi-brand fault scanning and sensor inspection.', tag: 'Diagnostics' },
        { title: 'Express Oil & Service', desc: 'Manufacturer-spec fluids, OEM filters, 25-point check.', tag: 'Service' },
        { title: 'Brakes, Suspension & A/C', desc: 'Safety-critical repairs with clear prior approval.', tag: 'Guaranteed' },
      ],
      cards2: [
        { title: 'Certified Parts', desc: 'Traceable OEM or verified equivalent parts.', tag: 'Quality' },
        { title: 'No-Surprise Quotes', desc: 'Written approval required before any extra work.', tag: 'Transparent' },
        { title: 'Digital Service Log', desc: 'Mileage history and upcoming service reminders.', tag: 'Tracked' },
      ],
      plans: [
        { title: 'Oil & Safety Service', price: 5500, perks: ['Synthetic oil change', 'Oil filter swap', '15-point safety check'] },
        { title: 'Full Periodic Maintenance', price: 12500, highlighted: true, perks: ['Oil + all 4 filters', 'Free ECU scan', 'Brakes & battery test'] },
        { title: 'Fleet Care Plan', price: 32000, perks: ['Priority lift access', 'Monthly billing', 'Multi-vehicle tracking'] },
      ],
      schedule: [
        { day: 'SAT–THU', time: '08:30–12:30', activity: 'Check-ins & Express Lube' },
        { day: 'SAT–THU', time: '13:30–17:30', activity: 'Mechanical & Diagnostics' },
      ],
      steps: [
        { code: '01', title: 'Book a Bay', desc: 'Share vehicle model, mileage, and symptoms.' },
        { code: '02', title: 'Inspect & Quote', desc: 'Upfront estimate before any wrench turns.' },
        { code: '03', title: 'Road-Tested Handover', desc: 'Quality check and updated service record.' },
      ],
      milestones: [
        { code: '01', title: 'Intake Walkaround', desc: 'Mileage log and visual inspection.' },
        { code: '02', title: 'Precision Repair', desc: 'Calibrated tools and verified parts.' },
        { code: '03', title: 'Final Sign-off', desc: 'Safety check before key handover.' },
      ],
      stats: [
        { num: 3200, suffix: '+', label: 'Vehicles serviced' },
        { num: 4, suffix: '', label: 'Active service lifts' },
        { num: 100, suffix: '%', label: 'Pre-approved quotes' },
        { num: 6, suffix: 'mo', label: 'Labor warranty' },
      ],
      testimonials: [
        { quote: 'Diagnosed the sensor fault quickly and honored the exact quote.', author: 'Mourad T.' },
        { quote: 'Clean bays, old parts shown at pickup, and ready on time.', author: 'Khaled B.' },
        { quote: 'They maintain all five of our company vans.', author: 'Fleet Manager' },
      ],
      faqs: [
        { q: 'Do you provide quotes before work starts?', a: 'Yes, we confirm pricing with you before replacing any parts.' },
        { q: 'Can I reserve a lift in advance?', a: 'Yes, pick your preferred day in the form below to avoid waiting.' },
        { q: 'Do you service commercial fleets?', a: 'Yes, with priority bays and consolidated monthly invoicing.' },
      ],
      priceRows: [
        { title: 'Full ECU Diagnostic Scan', meta: 'Printed fault report', priceNumber: 2000 },
        { title: 'A/C Recharge & Leak Check', meta: 'Full refrigerant service', priceNumber: 4500 },
        { title: 'Front Brake Pad Swap', meta: 'Install + safety test', priceNumber: 3500 },
      ],
      logoStrip: ['ECU DIAGNOSTICS', 'CERTIFIED PARTS', 'FLEET SERVICE', 'CLEAR QUOTES', 'WORKSHOP WARRANTY'],
      galleryLabels: ['Main Service Bays', 'Diagnostic Bench', 'Express Oil Bay', 'Parts Stock', 'Client Reception'],
      team: [
        { name: 'Hakim Meziani', roleFr: 'Chef d’Atelier Mécanique', roleAr: 'رئيس ورشة الميكانيك', roleEn: 'Master Mechanic' },
        { name: 'Youcef Rahmani', roleFr: 'Électricien & Diagnostic Auto', roleAr: 'أخصائي كهرباء وتشخيص السيارات', roleEn: 'Auto Diagnostics Tech' },
        { name: 'Samir Ouali', roleFr: 'Conseiller Réception Atelier', roleAr: 'مستشار استقبال الزبائن', roleEn: 'Service Advisor' },
      ],
    },
    ar: {
      cards: [
        { title: 'فحص وتشخيص بالسكانير', desc: 'كشف أعطال المحرك والحساسات لمختلف العلامات.', tag: 'تشخيص' },
        { title: 'تغيير الزيت والصيانة السريعة', desc: 'زيوت معتمدة ومصافي أصلية مع فحص 25 نقطة.', tag: 'ورشة' },
        { title: 'المكابح، التعليق والتكييف', desc: 'تدخل مضمون مع تسعيرة موافق عليها مسبقاً.', tag: 'ضمان' },
      ],
      cards2: [
        { title: 'قطع غيار معتمدة', desc: 'قطع أصلية أو بدائل موثوقة ومضمونة.', tag: 'أصلية' },
        { title: 'تسعيرة واضحة', desc: 'لا توجد أي تكاليف إضافية دون موافقتكم.', tag: 'شفافية' },
        { title: 'دفتر متابعة المركبة', desc: 'حفظ سجل الصيانة والعداد للمواعيد القادمة.', tag: 'متابعة' },
      ],
      plans: [
        { title: 'صيانة تغيير الزيت', price: 5500, perks: ['زيت اصطناعي عالي الجودة', 'تبديل مصفاة الزيت', 'فحص 15 نقطة أمان'] },
        { title: 'الصيانة الدورية الكاملة', price: 12500, highlighted: true, perks: ['الزيت + 4 مصافي', 'فحص سكانير مجاني', 'مراقبة المكابح والبطارية'] },
        { title: 'عقد أسطول الشركات', price: 32000, perks: ['أولوية الرافعات', 'فوترة شهرية', 'متابعة جميع المركبات'] },
      ],
      schedule: [
        { day: 'السبت–الخميس', time: '08:30–12:30', activity: 'الاستقبال والصيانة السريعة' },
        { day: 'السبت–الخميس', time: '13:30–17:30', activity: 'الميكانيك والتشخيص المعقد' },
      ],
      steps: [
        { code: '01', title: 'حجز الموعد', desc: 'أدخل نوع السيارة والعداد ووصف العطل.' },
        { code: '02', title: 'الفحص والتسعيرة', desc: 'تقييم مبدئي وموافقة واضحة قبل البدء.' },
        { code: '03', title: 'التجربة والتسليم', desc: 'فحص أمان وتحديث سجل الصيانة.' },
      ],
      milestones: [
        { code: '01', title: 'استلام السيارة', desc: 'تسجيل العداد والفحص البصري.' },
        { code: '02', title: 'أشغال الورشة', desc: 'تنفيذ دقيق بأحدث المعدات.' },
        { code: '03', title: 'المراقبة النهائية', desc: 'تأكيد الجاهزية قبل تسليم المفاتيح.' },
      ],
      stats: [
        { num: 3200, suffix: '+', label: 'سيارة تمت صيانتها' },
        { num: 4, suffix: '', label: 'رافعات صيانة نشطة' },
        { num: 100, suffix: '%', label: 'موافقة قبل العمل' },
        { num: 6, suffix: 'أشهر', label: 'ضمان اليد العاملة' },
      ],
      testimonials: [
        { quote: 'حددوا العطل بسرعة عبر السكانير والتزموا بنفس التسعيرة المتفق عليها.', author: 'مراد ت.' },
        { quote: 'ورشة منظمة ونظيفة والتسليم تم في الوقت المتفق عليه.', author: 'خالد ب.' },
        { quote: 'نتابع لديهم صيانة جميع شاحناتنا بانتظام.', author: 'مسير أسطول' },
      ],
      faqs: [
        { q: 'هل تقدمون تسعيرة قبل البدء في الإصلاح؟', a: 'نعم، لا نباشر أي عمل قبل موافقتكم على التكلفة.' },
        { q: 'هل يمكن الحجز لتفادي الانتظار؟', a: 'نعم، احجز موعدك من النموذج لتخصيص رافعة فور وصولك.' },
        { q: 'هل تتعاملون مع أساطيل الشركات؟', a: 'نعم، بعقود صيانة وفوترة دورية.' },
      ],
      priceRows: [
        { title: 'فحص شامل بالسكانير', meta: 'تقرير أعطال مطبوع', priceNumber: 2000 },
        { title: 'شحن وتفقد المكيف', meta: 'كشف التسربات + الغاز', priceNumber: 4500 },
        { title: 'تبديل صفائح المكابح الأمامية', meta: 'تركيب ومراقبة', priceNumber: 3500 },
      ],
      logoStrip: ['تشخيص سكانير', 'قطع غيار مضمونة', 'صيانة الأساطيل', 'أسعار شفافة', 'ضمان الورشة'],
      galleryLabels: ['أروقة الورشة', 'منصة التشخيص', 'ركن الزيوت', 'مخزن القطع', 'استقبال الزبائن'],
      team: [
        { name: 'Hakim Meziani', roleFr: 'Chef d’Atelier Mécanique', roleAr: 'رئيس ورشة الميكانيك', roleEn: 'Master Mechanic' },
        { name: 'Youcef Rahmani', roleFr: 'Électricien & Diagnostic Auto', roleAr: 'أخصائي كهرباء وتشخيص السيارات', roleEn: 'Auto Diagnostics Tech' },
        { name: 'Samir Ouali', roleFr: 'Conseiller Réception Atelier', roleAr: 'مستشار استقبال الزبائن', roleEn: 'Service Advisor' },
      ],
    },
  },
  real_estate: {
    fr: {
      cards: [
        { title: 'Biens Vérifiés & Actes Clairs', desc: 'Chaque dossier juridique est contrôlé avant mise en commercialisation.', tag: 'Vérifié' },
        { title: 'Visites Accompagnées', desc: 'Créneaux flexibles avec conseiller connaissant parfaitement le quartier.', tag: 'Visite' },
        { title: 'Estimation & Conseil', desc: 'Évaluation objective alignée sur les transactions récentes du secteur.', tag: 'Expertise' },
      ],
      cards2: [
        { title: 'Accompagnement Notarial', desc: 'Suivi du compromis jusqu’à la signature définitive.', tag: 'Juridique' },
        { title: 'Recherche Sur Mesure', desc: 'Alertes prioritaires dès l’entrée d’un bien correspondant.', tag: 'Mandat' },
        { title: 'Gestion Locative', desc: 'Sélection des locataires, baux et états des lieux complets.', tag: 'Gestion' },
      ],
      plans: [
        { title: 'Estimation & Mise en Vente', price: 0, perks: ['Évaluation complète du bien', 'Reportage photo soigné', 'Diffusion ciblée acheteurs qualifiés'] },
        { title: 'Mandat Exclusif Sérénité', price: 0, highlighted: true, perks: ['Visites qualifiées filtrées', 'Compte rendu hebdomadaire', 'Suivi notaire inclus'] },
        { title: 'Gestion Locative Clé en Main', price: 0, perks: ['Recherche locataire solvable', 'Rédaction bail & état des lieux', 'Suivi loyers & maintenance'] },
      ],
      schedule: [
        { day: 'SAM–JEU', time: '09:30–12:30', activity: 'Visites Biens Résidentiels' },
        { day: 'SAM–MER', time: '14:30–18:00', activity: 'Visites Locaux & Bureaux' },
      ],
      steps: [
        { code: '01', title: 'Décrivez votre recherche', desc: 'Quartier, surface, budget et type de bien souhaité.' },
        { code: '02', title: 'Visites ciblées', desc: 'Sélection qualifiée avec fiches techniques complètes.' },
        { code: '03', title: 'Offre & Signature', desc: 'Négociation transparente et accompagnement notaire.' },
      ],
      milestones: [
        { code: '01', title: 'Préqualification', desc: 'Ciblage précis selon vos critères et financement.' },
        { code: '02', title: 'Visites & Dossier', desc: 'Vérification des actes et plans sur place.' },
        { code: '03', title: 'Acte Final', desc: 'Remise des clés en toute sérénité.' },
      ],
      stats: [
        { num: 210, suffix: '+', label: 'Transactions conclues' },
        { num: 95, suffix: '%', label: 'Biens sous acte vérifié' },
        { num: 48, suffix: 'h', label: 'Organisation visite' },
        { num: 12, suffix: 'ans', label: 'Connaissance marché' },
      ],
      testimonials: [
        { quote: 'Accompagnement très professionnel jusqu’à la signature chez le notaire.', author: 'Karim & Leila M.' },
        { quote: 'Visites ciblées sans perte de temps, nous avons trouvé notre local en deux semaines.', author: 'Sarl Horizon' },
        { quote: 'Transparence totale sur les papiers et frais d’agence.', author: 'Sami B.' },
      ],
      faqs: [
        { q: 'Comment planifier une visite ?', a: 'Sélectionnez le bien ou indiquez vos critères dans le formulaire de contact.' },
        { q: 'Vérifiez-vous la situation juridique des biens ?', a: 'Oui, chaque bien proposé dispose d’un dossier foncier contrôlé.' },
        { q: 'Proposez-vous des estimations gratuites ?', a: 'Oui, prenez rendez-vous pour évaluer votre bien au prix réel du marché.' },
      ],
      priceRows: [
        { title: 'Estimation Immobilière sur place', meta: 'Avis de valeur argumenté', priceNumber: 0 },
        { title: 'Gestion Locative Annuelle', meta: 'Suivi bail & quittances', priceNumber: 0 },
        { title: 'Visite & Constitution Dossier', meta: 'Accompagnement acheteur', priceNumber: 0 },
      ],
      logoStrip: ['ACTES VÉRIFIÉS', 'VISITES SUR RDV', 'GESTION LOCATIVE', 'ESTIMATION MARCHÉ', 'SUIVI NOTARIAL'],
      galleryLabels: ['Résidence Moderne', 'Séjour Lumineux', 'Bureaux Équipés', 'Terrasse Vue Dégagée', 'Hall Accueil'],
      team: [
        { name: 'Riad Mansouri', roleFr: 'Directeur d’Agence Immobilière', roleAr: 'مدير الوكالة العقارية', roleEn: 'Agency Director' },
        { name: 'Kenza Oukil', roleFr: 'Conseillère Transactions', roleAr: 'مستشارة البيع والشراء', roleEn: 'Sales Advisor' },
        { name: 'Yanis Cherif', roleFr: 'Chargé Gestion Locative', roleAr: 'مسؤول التسيير الإيجاري', roleEn: 'Leasing Specialist' },
      ],
    },
    en: {
      cards: [
        { title: 'Verified Title Deeds', desc: 'Legal paperwork reviewed before every listing goes live.', tag: 'Verified' },
        { title: 'Guided Property Tours', desc: 'Flexible viewings with neighborhood specialists.', tag: 'Viewings' },
        { title: 'Market Valuation', desc: 'Objective pricing grounded in recent local sales.', tag: 'Advisory' },
      ],
      cards2: [
        { title: 'Notary Coordination', desc: 'Guided support from offer through final deed.', tag: 'Legal' },
        { title: 'Bespoke Sourcing', desc: 'Priority alerts when matching properties enter market.', tag: 'Search' },
        { title: 'Property Management', desc: 'Tenant screening, leases, and ongoing upkeep.', tag: 'Management' },
      ],
      plans: [
        { title: 'Valuation & Listing', price: 0, perks: ['On-site property appraisal', 'Clean photo showcase', 'Targeted buyer outreach'] },
        { title: 'Exclusive Mandate', price: 0, highlighted: true, perks: ['Pre-qualified viewings', 'Weekly progress updates', 'Notary coordination'] },
        { title: 'Turnkey Leasing', price: 0, perks: ['Tenant vetting', 'Lease & move-in inspection', 'Rent tracking'] },
      ],
      schedule: [
        { day: 'SAT–THU', time: '09:30–12:30', activity: 'Residential Viewings' },
        { day: 'SAT–WED', time: '14:30–18:00', activity: 'Commercial & Office Tours' },
      ],
      steps: [
        { code: '01', title: 'Share Criteria', desc: 'Neighborhood, size, budget, and timeline.' },
        { code: '02', title: 'Curated Tours', desc: 'Visit matching units with full property sheets.' },
        { code: '03', title: 'Offer & Closing', desc: 'Smooth negotiation through final notary signing.' },
      ],
      milestones: [
        { code: '01', title: 'Shortlist', desc: 'Targeted options aligned with your criteria.' },
        { code: '02', title: 'Due Diligence', desc: 'Document checks and floorplan review.' },
        { code: '03', title: 'Key Handover', desc: 'Closing day handled calmly.' },
      ],
      stats: [
        { num: 210, suffix: '+', label: 'Deals closed' },
        { num: 95, suffix: '%', label: 'Verified deeds' },
        { num: 48, suffix: 'h', label: 'Tour scheduling' },
        { num: 12, suffix: 'yrs', label: 'Local expertise' },
      ],
      testimonials: [
        { quote: 'Professional guidance every step of the way to the notary desk.', author: 'Karim & Leila M.' },
        { quote: 'Zero wasted viewings—we secured our office space within two weeks.', author: 'Horizon LLC' },
        { quote: 'Transparent paperwork and clear agency terms.', author: 'Sami B.' },
      ],
      faqs: [
        { q: 'How do I book a property tour?', a: 'Choose a listing or submit your search criteria in the form below.' },
        { q: 'Are title deeds checked ahead of time?', a: 'Yes, every listing undergoes document verification.' },
        { q: 'Do you offer property appraisals?', a: 'Yes, contact us to schedule an on-site market valuation.' },
      ],
      priceRows: [
        { title: 'On-Site Market Appraisal', meta: 'Comparative valuation memo', priceNumber: 0 },
        { title: 'Annual Lease Management', meta: 'Contracts & rent tracking', priceNumber: 0 },
        { title: 'Buyer Advisory Mandate', meta: 'Sourcing & closing support', priceNumber: 0 },
      ],
      logoStrip: ['VERIFIED DEEDS', 'PRIVATE TOURS', 'LEASE MANAGEMENT', 'MARKET APPRAISAL', 'NOTARY SUPPORT'],
      galleryLabels: ['Modern Residence', 'Bright Living Room', 'Office Floor', 'Open Terrace', 'Building Lobby'],
      team: [
        { name: 'Riad Mansouri', roleFr: 'Directeur d’Agence Immobilière', roleAr: 'مدير الوكالة العقارية', roleEn: 'Agency Director' },
        { name: 'Kenza Oukil', roleFr: 'Conseillère Transactions', roleAr: 'مستشارة البيع والشراء', roleEn: 'Sales Advisor' },
        { name: 'Yanis Cherif', roleFr: 'Chargé Gestion Locative', roleAr: 'مسؤول التسيير الإيجاري', roleEn: 'Leasing Specialist' },
      ],
    },
    ar: {
      cards: [
        { title: 'عقارات بوثائق قانونية مدققة', desc: 'مراجعة شاملة للعقود والوثائق قبل العرض.', tag: 'موثوق' },
        { title: 'زيارات ميدانية مرافقة', desc: 'مواعيد مرنة مع مستشارين مطلعين على المنطقة.', tag: 'زيارة' },
        { title: 'تقييم واستشارة عقارية', desc: 'تقدير موضوعي يتماشى مع أسعار السوق الفعلية.', tag: 'خبرة' },
      ],
      cards2: [
        { title: 'مرافقة لدى الموثق', desc: 'متابعة من الوعد بالبيع حتى توقيع العقد النهائي.', tag: 'قانوني' },
        { title: 'بحث مخصص حسب الطلب', desc: 'إشعارات أولوية فور توفر عقار يطابق معاييرك.', tag: 'تفويض' },
        { title: 'تسيير الإيجارات', desc: 'اختيار المستأجرين، تحرير العقود ومتابعة التحصيل.', tag: 'تسيير' },
      ],
      plans: [
        { title: 'تقييم وعرض العقار', price: 0, perks: ['معاينة وتقدير السعر', 'تصوير احترافي', 'عرض على مشترين جادين'] },
        { title: 'تفويض حصري متكامل', price: 0, highlighted: true, perks: ['فرز الزوار الجادين', 'تقرير متابعة أسبوعي', 'مرافقة الإجراءات التوثيقية'] },
        { title: 'تسيير عقاري شامل', price: 0, perks: ['انتقاء المستأجر', 'عقد إيجار ومعاينة', 'متابعة شهرية'] },
      ],
      schedule: [
        { day: 'السبت–الخميس', time: '09:30–12:30', activity: 'زيارات العقارات السكنية' },
        { day: 'السبت–الأربعاء', time: '14:30–18:00', activity: 'زيارات المحلات والمكاتب' },
      ],
      steps: [
        { code: '01', title: 'حدد معاييرك', desc: 'الحي، المساحة، الميزانية ونوع العقار.' },
        { code: '02', title: 'معاينة مختارة', desc: 'زيارات منظمة مع ملف تقني واضح.' },
        { code: '03', title: 'العرض والتوقيع', desc: 'تفاوض شفاف ومرافقة حتى التسليم.' },
      ],
      milestones: [
        { code: '01', title: 'الفرز والاختيار', desc: 'ترشيح أفضل العقارات المطابقة.' },
        { code: '02', title: 'تدقيق الوثائق', desc: 'مراجعة العقود والمخططات.' },
        { code: '03', title: 'التوقيع النهائي', desc: 'تسليم المفاتيح بكل أمان.' },
      ],
      stats: [
        { num: 210, suffix: '+', label: 'صفقة منجزة' },
        { num: 95, suffix: '%', label: 'عقود مدققة' },
        { num: 48, suffix: 'سا', label: 'برمجة الزيارة' },
        { num: 12, suffix: 'سنة', label: 'خبرة في السوق' },
      ],
      testimonials: [
        { quote: 'مرافقة احترافية دقيقة حتى يوم التوقيع عند الموثق.', author: 'كريم وليلى م.' },
        { quote: 'زيارات مركزة دون إضاعة للوقت ووجدنا مكتبنا خلال أسبوعين.', author: 'شركة أفق' },
        { quote: 'شفافية كاملة في الوثائق والعمولات.', author: 'سامي ب.' },
      ],
      faqs: [
        { q: 'كيف أحجز زيارة لعقار؟', a: 'اختر العقار أو أرسل متطلباتك في نموذج التواصل بالأسفل.' },
        { q: 'هل تتحققون من وثائق الملكية؟', a: 'نعم، كل عقار معروض يخضع لمراجعة قانونية قبل النشر.' },
        { q: 'هل تقدمون خدمة تقييم العقارات؟', a: 'نعم، احجز موعداً لتقدير القيمة السوقية لعقارك.' },
      ],
      priceRows: [
        { title: 'معاينة وتقييم عقاري', meta: 'تقدير القيمة السوقية', priceNumber: 0 },
        { title: 'التسيير الإيجاري السنوي', meta: 'متابعة العقود والوصولات', priceNumber: 0 },
        { title: 'مرافقة البحث والشراء', meta: 'فرز العروض والتفاوض', priceNumber: 0 },
      ],
      logoStrip: ['عقود مدققة', 'زيارات بموعد', 'تسيير إيجاري', 'تقييم سوقي', 'مرافقة موثقة'],
      galleryLabels: ['إقامة حديثة', 'صالون مشمس', 'مكاتب مجهزة', 'شرفة واسعة', 'مدخل البناية'],
      team: [
        { name: 'Riad Mansouri', roleFr: 'Directeur d’Agence Immobilière', roleAr: 'مدير الوكالة العقارية', roleEn: 'Agency Director' },
        { name: 'Kenza Oukil', roleFr: 'Conseillère Transactions', roleAr: 'مستشارة البيع والشراء', roleEn: 'Sales Advisor' },
        { name: 'Yanis Cherif', roleFr: 'Chargé Gestion Locative', roleAr: 'مسؤول التسيير الإيجاري', roleEn: 'Leasing Specialist' },
      ],
    },
  },
  manufacturing_production: {
    fr: {
      cards: [
        { title: 'Fabrication Série & Sur Mesure', desc: 'Production atelier selon plans, tolérances et cahier des charges.', tag: 'Atelier' },
        { title: 'Traçabilité Lots & Matières', desc: 'Suivi précis des matières premières, BOM et contrôle final.', tag: 'Qualité' },
        { title: 'Capacité Industrielle Agile', desc: 'Petites séries prototypes ou cadences régulières B2B.', tag: 'B2B' },
      ],
      cards2: [
        { title: 'Contrôle Dimensionnel', desc: 'Vérification à chaque étape avant conditionnement.', tag: 'Normes' },
        { title: 'Délais Planifiés', desc: 'Ordonnancement atelier et dates d’expédition tenues.', tag: 'Fiable' },
        { title: 'Conditionnement Adapté', desc: 'Palettisation, caisses ou colisage sécurisé.', tag: 'Logistique' },
      ],
      plans: [
        { title: 'Prototype & Pré-Série', price: 0, perks: ['Validation gabarit / échantillon', 'Ajustements techniques', 'Devis série rapide'] },
        { title: 'Production Série Standard', price: 0, highlighted: true, perks: ['Ordonnancement prioritaire', 'Contrôle lot systématique', 'Bon de livraison & facture'] },
        { title: 'Contrat Cadre Annuel', price: 0, perks: ['Stock tampon dédié', 'Tarifs matières négociés', 'Cadences mensuelles garanties'] },
      ],
      schedule: [
        { day: 'SAM–JEU', time: '08:00–16:30', activity: 'Ligne de Production & Assemblage' },
        { day: 'SAM–MER', time: '14:00–17:00', activity: 'Réception Cahiers des Charges & Enlèvements' },
      ],
      steps: [
        { code: '01', title: 'Transmission du plan', desc: 'Partagez quantités, matériaux et spécifications.' },
        { code: '02', title: 'Chiffrage & Échantillon', desc: 'Devis détaillé et validation prototype si requis.' },
        { code: '03', title: 'Fabrication & Livraison', desc: 'Production contrôlée et expédition planifiée.' },
      ],
      milestones: [
        { code: '01', title: 'Revue Technique', desc: 'Validation nomenclature et matières.' },
        { code: '02', title: 'Lancement Atelier', desc: 'Usinage / assemblage et contrôle en ligne.' },
        { code: '03', title: 'Contrôle & Expédition', desc: 'Certificat de conformité lot et livraison.' },
      ],
      stats: [
        { num: 180, suffix: '+', label: 'Séries produites / an' },
        { num: 99, suffix: '%', label: 'Conformité lots' },
        { num: 15, suffix: 'ans', label: 'Savoir-faire atelier' },
        { num: 48, suffix: 'h', label: 'Réponse devis' },
      ],
      testimonials: [
        { quote: 'Respect strict des cotes et régularité sur toutes nos commandes récurrentes.', author: 'Directeur Achats · Industrie' },
        { quote: 'Prototype validé en 5 jours, production série sans défaut.', author: 'Ingénieur Produit' },
        { quote: 'Communication transparente sur les délais d’approvisionnement.', author: 'Responsable Chantier' },
      ],
      faqs: [
        { q: 'Acceptez-vous les petites séries ou prototypes ?', a: 'Oui, nous réalisons aussi bien des pré-séries que des commandes industrielles.' },
        { q: 'Quels fichiers joindre pour un devis ?', a: 'Indiquez vos dimensions, matériaux, quantités et délais souhaités dans le formulaire.' },
        { q: 'Assurez-vous la livraison sur chantier ou entrepôt ?', a: 'Oui, enlèvement atelier ou transport organisé selon le volume.' },
      ],
      priceRows: [
        { title: 'Étude Technique & Prototype', meta: 'Échantillon + fiche fabrication', priceNumber: 15000 },
        { title: 'Série Standard (sur devis)', meta: 'Tarif dégressif par lot', priceNumber: 0 },
        { title: 'Finition & Conditionnement Pro', meta: 'Palettisation / protection', priceNumber: 0 },
      ],
      logoStrip: ['FABRICATION LOCALE', 'CONTRÔLE QUALITÉ', 'TRAÇABILITÉ LOTS', 'PROTOTYPE & SÉRIE', 'LIVRAISON PRO'],
      galleryLabels: ['Atelier Principal', 'Contrôle Qualité', 'Pièces Finies', 'Stock Matières', 'Expédition Lots'],
      team: DEFAULT_TEAM,
    },
    en: {
      cards: [
        { title: 'Custom & Batch Production', desc: 'Workshop fabrication aligned with your technical drawings.', tag: 'Workshop' },
        { title: 'Batch & BOM Traceability', desc: 'Material tracking and quality checks at each stage.', tag: 'Quality' },
        { title: 'Agile B2B Capacity', desc: 'From initial prototypes to recurring production runs.', tag: 'B2B' },
      ],
      cards2: [
        { title: 'Dimensional QC', desc: 'Inspections prior to final packaging.', tag: 'Standards' },
        { title: 'Scheduled Lead Times', desc: 'Disciplined shop-floor scheduling.', tag: 'Reliable' },
        { title: 'Secure Packing', desc: 'Palletized or crated for safe transit.', tag: 'Logistics' },
      ],
      plans: [
        { title: 'Prototype & Pilot', price: 0, perks: ['Sample validation', 'Spec refinement', 'Fast batch quote'] },
        { title: 'Standard Production', price: 0, highlighted: true, perks: ['Priority shop scheduling', 'Lot QC sign-off', 'Delivery note & invoice'] },
        { title: 'Annual Supply Contract', price: 0, perks: ['Dedicated buffer stock', 'Locked raw-material pricing', 'Monthly run guarantee'] },
      ],
      schedule: [
        { day: 'SAT–THU', time: '08:00–16:30', activity: 'Production Floor & Assembly' },
        { day: 'SAT–WED', time: '14:00–17:00', activity: 'Spec Intake & Dock Pickups' },
      ],
      steps: [
        { code: '01', title: 'Send Specs', desc: 'Share dimensions, materials, quantities, and target date.' },
        { code: '02', title: 'Quote & Sample', desc: 'Itemized pricing and pilot sign-off if needed.' },
        { code: '03', title: 'Manufacture & Ship', desc: 'Inspected batch delivery on schedule.' },
      ],
      milestones: [
        { code: '01', title: 'Technical Review', desc: 'BOM and raw material lock.' },
        { code: '02', title: 'Shop Execution', desc: 'Fabrication with inline QC checks.' },
        { code: '03', title: 'Final Dispatch', desc: 'Conformity sign-off and carrier handover.' },
      ],
      stats: [
        { num: 180, suffix: '+', label: 'Runs completed / yr' },
        { num: 99, suffix: '%', label: 'Lot pass rate' },
        { num: 15, suffix: 'yrs', label: 'Workshop craft' },
        { num: 48, suffix: 'h', label: 'Quote turnaround' },
      ],
      testimonials: [
        { quote: 'Tight tolerances and repeatable consistency across all recurring batches.', author: 'Procurement Lead' },
        { quote: 'Pilot sample approved in five days, full batch shipped cleanly.', author: 'Product Engineer' },
        { quote: 'Clear visibility on raw material lead times.', author: 'Site Manager' },
      ],
      faqs: [
        { q: 'Do you take pilot or small-batch runs?', a: 'Yes, we support both prototypes and recurring production batches.' },
        { q: 'What details help speed up quoting?', a: 'Share dimensions, material specs, volume, and delivery target.' },
        { q: 'Do you deliver to warehouses or sites?', a: 'Yes, factory pickup or coordinated freight is available.' },
      ],
      priceRows: [
        { title: 'Technical Setup & Pilot Sample', meta: 'First-article inspection', priceNumber: 15000 },
        { title: 'Batch Production (Custom)', meta: 'Tiered per lot size', priceNumber: 0 },
        { title: 'Export / Site Crating', meta: 'Protected pallet packing', priceNumber: 0 },
      ],
      logoStrip: ['IN-HOUSE WORKSHOP', 'QUALITY CONTROL', 'LOT TRACEABILITY', 'PILOT TO SCALE', 'B2B DISPATCH'],
      galleryLabels: ['Workshop Floor', 'QC Station', 'Finished Batch', 'Material Yard', 'Packing Bay'],
      team: DEFAULT_TEAM,
    },
    ar: {
      cards: [
        { title: 'تصنيع حسب الطلب وبالسلسلة', desc: 'إنتاج ورشة مطابق للمخططات والمواصفات التقنية.', tag: 'ورشة' },
        { title: 'تتبع المواد والدفعات', desc: 'رقابة جودة دقيقة من المادة الأولية إلى المنتج النهائي.', tag: 'جودة' },
        { title: 'مرونة إنتاج B2B', desc: 'من النماذج الأولية إلى الطلبيات الصناعية المتكررة.', tag: 'صناعي' },
      ],
      cards2: [
        { title: 'فحص الأبعاد والمطابقة', desc: 'مراقبة تقنية قبل التغليف والشحن.', tag: 'معايير' },
        { title: 'احترام آجال التسليم', desc: 'تخطيط منظم لجدول الورشة.', tag: 'التزام' },
        { title: 'تغليف صناعي آمن', desc: 'صناديق ومنصات تحمي القطع أثناء النقل.', tag: 'لوجستيك' },
      ],
      plans: [
        { title: 'نموذج أولي وسلسلة تجريبية', price: 0, perks: ['إنجاز عينة أولية', 'تعديلات تقنية', 'عرض سعر سريع للإنتاج'] },
        { title: 'إنتاج قياسي متكامل', price: 0, highlighted: true, perks: ['أولوية في خط الإنتاج', 'فحص جودة كل دفعة', 'وصل تسليم وفاتورة'] },
        { title: 'عقد توريد سنوي', price: 0, perks: ['مخزون احتياطي مخصص', 'تثبيت أسعار المواد', 'جدول تسليم شهري'] },
      ],
      schedule: [
        { day: 'السبت–الخميس', time: '08:00–16:30', activity: 'خط الإنتاج والتجميع' },
        { day: 'السبت–الأربعاء', time: '14:00–17:00', activity: 'استلام المواصفات وتسليم الدفعات' },
      ],
      steps: [
        { code: '01', title: 'إرسال المواصفات', desc: 'الأبعاد والمواد والكميات المطلوبة.' },
        { code: '02', title: 'التسعير والعينة', desc: 'عرض مفصل واعتماد النموذج الأولي.' },
        { code: '03', title: 'التصنيع والتسليم', desc: 'إنتاج مراقب وشحن في الموعد.' },
      ],
      milestones: [
        { code: '01', title: 'الدراسة التقنية', desc: 'تحديد المواد وقائمة المكونات.' },
        { code: '02', title: 'التنفيذ بالورشة', desc: 'تصنيع وفحص مرحلي مستمر.' },
        { code: '03', title: 'المطابقة والشحن', desc: 'تسليم الدفعة مع شهادة الجودة.' },
      ],
      stats: [
        { num: 180, suffix: '+', label: 'دفعة منتجة سنوياً' },
        { num: 99, suffix: '%', label: 'مطابقة الجودة' },
        { num: 15, suffix: 'سنة', label: 'خبرة صناعية' },
        { num: 48, suffix: 'سا', label: 'إعداد العرض' },
      ],
      testimonials: [
        { quote: 'دقة عالية في القياسات واستقرار في الجودة في كل طلبية.', author: 'مدير المشتريات' },
        { quote: 'اعتماد العينة تم خلال 5 أيام والإنتاج وصل دون عيوب.', author: 'مهندس إنتاج' },
        { quote: 'وضوح في المواعيد والتزام تام.', author: 'مسؤول مشروع' },
      ],
      faqs: [
        { q: 'هل تنفذون كميات صغيرة أو عينات أولية؟', a: 'نعم، ننجز النماذج الأولية والدفعات الصناعية الكبيرة على حد سواء.' },
        { q: 'ما المعلومات اللازمة لطلب عرض سعر؟', a: 'المقاسات، نوع المادة، الكمية والآجال المطلوبة.' },
        { q: 'هل التوصيل متاح للمستودع أو الورشة؟', a: 'نعم، استلام مباشر أو شحن عبر ناقل متعاقد.' },
      ],
      priceRows: [
        { title: 'دراسة تقنية ونموذج أولي', meta: 'عينة أولية + ملف تصنيع', priceNumber: 15000 },
        { title: 'إنتاج بالسلسلة (حسب الطلب)', meta: 'تسعير تفاضلي حسب الكمية', priceNumber: 0 },
        { title: 'تغليف ومنصات الشحن', meta: 'حماية كاملة للنقل', priceNumber: 0 },
      ],
      logoStrip: ['تصنيع محلي', 'مراقبة الجودة', 'تتبع الدفعات', 'عينات وإنتاج', 'تسليم مهني'],
      galleryLabels: ['أرضية الورشة', 'محطة الفحص', 'منتجات نهائية', 'مخزن المواد', 'منطقة الشحن'],
      team: DEFAULT_TEAM,
    },
  },
  legal_accounting: {
    fr: {
      cards: [
        { title: 'Conseil & Rédaction d’Actes', desc: 'Contrats, statuts, conventions et avis juridiques sécurisés.', tag: 'Juridique' },
        { title: 'Comptabilité & Fiscalité SCF', desc: 'Tenue comptable, liasses fiscales, bilans et déclarations G50.', tag: 'Expertise' },
        { title: 'Confidentialité & Rigueur', desc: 'Traitement strictement confidentiel de chaque dossier client.', tag: 'Déontologie' },
      ],
      cards2: [
        { title: 'Création d’Entreprise', desc: 'Accompagnement complet statuts, registre et immatriculation.', tag: 'Création' },
        { title: 'Audit & Commissariat', desc: 'Vérification des comptes et conformité réglementaire.', tag: 'Audit' },
        { title: 'Suivi Contentieux & Délais', desc: 'Calendrier des échéances et représentation rigoureuse.', tag: 'Suivi' },
      ],
      plans: [
        { title: 'Consultation Cabinet', price: 5000, perks: ['Entretien confidentiel 45 min', 'Analyse pièces fournies', 'Orientation stratégique'] },
        { title: 'Forfait Conformité PME', price: 28000, highlighted: true, perks: ['Tenue comptable mensuelle', 'Déclarations fiscales G50', 'Conseil permanent dirigeant'] },
        { title: 'Pack Constitution Société', price: 45000, perks: ['Rédaction statuts & actes', 'Formalités administratives', 'Démarrage fiscal encadré'] },
      ],
      schedule: [
        { day: 'SAM–JEU', time: '09:00–12:30', activity: 'Consultations sur Rendez-vous', coach: 'Maître / Expert' },
        { day: 'DIM–JEU', time: '14:00–17:00', activity: 'Signature Actes & Dépôt Pièces', coach: 'Premier Clerc' },
      ],
      steps: [
        { code: '01', title: 'Prise de rendez-vous', desc: 'Précisez la nature de votre dossier (juridique, fiscal, création).' },
        { code: '02', title: 'Analyse des pièces', desc: 'Étude confidentielle et proposition de convention claire.' },
        { code: '03', title: 'Exécution & Suivi', desc: 'Accomplissement des actes et compte rendu régulier.' },
      ],
      milestones: [
        { code: '01', title: 'Ouverture Dossier', desc: 'Inventaire des pièces et lettre de mission.' },
        { code: '02', title: 'Instruction / Tenue', desc: 'Rédaction, déclarations ou diligences légales.' },
        { code: '03', title: 'Clôture & Archivage', desc: 'Remise des actes enregistrés ou états certifiés.' },
      ],
      stats: [
        { num: 400, suffix: '+', label: 'Dossiers traités / an' },
        { num: 14, suffix: 'ans', label: 'Pratique cabinet' },
        { num: 100, suffix: '%', label: 'Secret professionnel' },
        { num: 24, suffix: 'h', label: 'Accusé réception' },
      ],
      testimonials: [
        { quote: 'Rigueur comptable et réactivité précieuse avant chaque clôture fiscale.', author: 'Dirigeant SARL · Alger' },
        { quote: 'Rédaction claire de nos contrats commerciaux avec suivi irréprochable.', author: 'Fondatrice Startup' },
        { quote: 'Équipe discrète, ponctuelle et pédagogie sur nos obligations.', author: 'Gérant PME' },
      ],
      faqs: [
        { q: 'Comment préparer le premier rendez-vous ?', a: 'Apportez vos statuts, derniers bilans ou pièces contractuelles concernées.' },
        { q: 'Établissez-vous une convention d’honoraires ?', a: 'Oui, chaque mission fait l’objet d’une lettre de mission ou convention transparente.' },
        { q: 'Prenez-vous des rendez-vous en visioconférence ?', a: 'Oui, sur demande préalable pour les clients hors wilaya.' },
      ],
      priceRows: [
        { title: 'Consultation Juridique ou Fiscale', meta: '45 min au cabinet', priceNumber: 5000 },
        { title: 'Rédaction Contrat Commercial', meta: 'Sur mesure selon clauses', priceNumber: 18000 },
        { title: 'Bilan Annuel & Liasse Fiscale', meta: 'Selon volume écritures', priceNumber: 0 },
      ],
      logoStrip: ['SECRET PROFESSIONNEL', 'CONFORMITÉ SCF', 'ACTES SÉCURISÉS', 'AUDIT & CONSEIL', 'ÉCHÉANCES RESPECTÉES'],
      galleryLabels: ['Bureau Direction', 'Salle Réunion', 'Archives Sécurisées', 'Accueil Dossiers', 'Bibliothèque Droit'],
      team: [
        { name: 'Maître Karim Mansouri', roleFr: 'Associé · Conseil & Actes', roleAr: 'شريك رئيسي · استشارات وعقود', roleEn: 'Managing Partner' },
        { name: 'Amel Khelil', roleFr: 'Expert-Comptable & Audit', roleAr: 'خبيرة محاسبة وتدقيق', roleEn: 'CPA & Audit Lead' },
        { name: 'Nabil Saidi', roleFr: 'Secrétariat & Formalités', roleAr: 'أمانة عامة وإجراءات', roleEn: 'Clerk & Filings' },
      ],
    },
    en: {
      cards: [
        { title: 'Legal & Contract Advisory', desc: 'Corporate bylaws, commercial contracts, and compliance reviews.', tag: 'Legal' },
        { title: 'Accounting & Tax Filing', desc: 'Monthly bookkeeping, financial statements, and tax filings.', tag: 'Finance' },
        { title: 'Strict Confidentiality', desc: 'Disciplined handling of sensitive corporate records.', tag: 'Ethics' },
      ],
      cards2: [
        { title: 'Company Formation', desc: 'End-to-end setup from articles to tax registration.', tag: 'Incorporation' },
        { title: 'Audit & Assurance', desc: 'Independent financial verification and controls.', tag: 'Audit' },
        { title: 'Deadline Tracking', desc: 'Zero missed statutory filings or court dates.', tag: 'Reliability' },
      ],
      plans: [
        { title: 'Advisory Consultation', price: 5000, perks: ['45 min confidential session', 'Document check', 'Clear action memo'] },
        { title: 'SME Compliance Retainer', price: 28000, highlighted: true, perks: ['Monthly bookkeeping', 'Recurring tax filings', 'Direct partner access'] },
        { title: 'Company Incorporation', price: 45000, perks: ['Bylaws & deeds drafted', 'Registry filings', 'Initial tax setup'] },
      ],
      schedule: [
        { day: 'SAT–THU', time: '09:00–12:30', activity: 'Client Consultations by Appt', coach: 'Partner / CPA' },
        { day: 'SUN–THU', time: '14:00–17:00', activity: 'Deed Signings & Document Drop-off', coach: 'Senior Clerk' },
      ],
      steps: [
        { code: '01', title: 'Book Consultation', desc: 'Specify legal, tax, or incorporation need.' },
        { code: '02', title: 'File Review', desc: 'Confidential review and clear engagement letter.' },
        { code: '03', title: 'Execution & Filings', desc: 'Timely drafting, filings, and reporting.' },
      ],
      milestones: [
        { code: '01', title: 'Engagement', desc: 'Document checklist and fee agreement.' },
        { code: '02', title: 'Preparation', desc: 'Drafting deeds or reconciling ledgers.' },
        { code: '03', title: 'Sign-off', desc: 'Registered deeds or certified statements.' },
      ],
      stats: [
        { num: 400, suffix: '+', label: 'Files managed / yr' },
        { num: 14, suffix: 'yrs', label: 'Practice history' },
        { num: 100, suffix: '%', label: 'Confidentiality' },
        { num: 24, suffix: 'h', label: 'Intake response' },
      ],
      testimonials: [
        { quote: 'Dependable accounting precision ahead of every annual tax close.', author: 'Managing Director' },
        { quote: 'Clear contract drafting and seamless company registration.', author: 'Startup Founder' },
        { quote: 'Discreet, punctual, and thorough on regulatory matters.', author: 'SME Owner' },
      ],
      faqs: [
        { q: 'What should I bring to the initial meeting?', a: 'Bylaws, latest financial statements, or contracts under review.' },
        { q: 'Do you provide a clear fee agreement upfront?', a: 'Yes, every engagement begins with a written scope and fee letter.' },
        { q: 'Are remote video consultations supported?', a: 'Yes, by appointment for out-of-wilaya clients.' },
      ],
      priceRows: [
        { title: 'Legal / Tax Consultation', meta: '45 min in-office', priceNumber: 5000 },
        { title: 'Commercial Contract Drafting', meta: 'Tailored terms', priceNumber: 18000 },
        { title: 'Annual Financial Statements', meta: 'Scoped by transaction volume', priceNumber: 0 },
      ],
      logoStrip: ['CONFIDENTIALITY', 'STATUTORY FILINGS', 'VERIFIED DEEDS', 'AUDIT & TAX', 'ON-TIME COMPLIANCE'],
      galleryLabels: ['Partner Office', 'Boardroom', 'Secure Archive', 'Client Reception', 'Law Library'],
      team: [
        { name: 'Maître Karim Mansouri', roleFr: 'Associé · Conseil & Actes', roleAr: 'شريك رئيسي · استشارات وعقود', roleEn: 'Managing Partner' },
        { name: 'Amel Khelil', roleFr: 'Expert-Comptable & Audit', roleAr: 'خبيرة محاسبة وتدقيق', roleEn: 'CPA & Audit Lead' },
        { name: 'Nabil Saidi', roleFr: 'Secrétariat & Formalités', roleAr: 'أمانة عامة وإجراءات', roleEn: 'Clerk & Filings' },
      ],
    },
    ar: {
      cards: [
        { title: 'استشارات وصياغة العقود', desc: 'العقود التجارية، القوانين الأساسية والمرافقة القانونية.', tag: 'قانوني' },
        { title: 'المحاسبة والجباية SCF', desc: 'مسك الدفاتر، الحصائل السنوية والتصريحات الجبائية.', tag: 'محاسبة' },
        { title: 'السرية المهنية والدقة', desc: 'معالجة صارمة ومؤتمنة لجميع ملفات المؤسسات والأفراد.', tag: 'أمانة' },
      ],
      cards2: [
        { title: 'تأسيس الشركات', desc: 'مرافقة كاملة من العقود التأسيسية حتى السجل التجاري.', tag: 'تأسيس' },
        { title: 'التدقيق ومراقبة الحسابات', desc: 'فحص مستقل ومطابقة قانونية وجبائية.', tag: 'تدقيق' },
        { title: 'متابعة الآجال والملفات', desc: 'تقويم منظم للتصريحات والالتزامات القانونية.', tag: 'التزام' },
      ],
      plans: [
        { title: 'استشارة في المكتب', price: 5000, perks: ['جلسة سرية 45 دقيقة', 'دراسة الوثائق المرفقة', 'توجيه عملي واضح'] },
        { title: 'باقة مرافقة المؤسسات', price: 28000, highlighted: true, perks: ['محاسبة شهرية منتظمة', 'التصريحات الجبائية G50', 'استشارة مستمرة للمسير'] },
        { title: 'باقة تأسيس شركة', price: 45000, perks: ['صياغة القانون الأساسي', 'إيداع الإجراءات الإدارية', 'البدء الجبائي السليم'] },
      ],
      schedule: [
        { day: 'السبت–الخميس', time: '09:00–12:30', activity: 'استشارات بموعد مسبق', coach: 'المستشار / الخبير' },
        { day: 'الأحد–الخميس', time: '14:00–17:00', activity: 'توقيع العقود وإيداع الملفات', coach: 'الأمانة العامة' },
      ],
      steps: [
        { code: '01', title: 'حجز الموعد', desc: 'حدد موضوع الملف (قانوني، جبائي، تأسيس).' },
        { code: '02', title: 'دراسة الوثائق', desc: 'مراجعة سرية وتحديد اتفاقية الأتعاب بوضوح.' },
        { code: '03', title: 'التنفيذ والمتابعة', desc: 'إنجاز العقود والتصريحات مع تقارير دورية.' },
      ],
      milestones: [
        { code: '01', title: 'فتح الملف', desc: 'جرد الوثائق واتفاقية المهمة.' },
        { code: '02', title: 'المعالجة والإعداد', desc: 'تحرير العقود أو ضبط القيود المحاسبية.' },
        { code: '03', title: 'الإقفال والتسليم', desc: 'تسليم العقود المسجلة أو الحصائل المصدقة.' },
      ],
      stats: [
        { num: 400, suffix: '+', label: 'ملف معالج سنوياً' },
        { num: 14, suffix: 'سنة', label: 'خبرة المكتب' },
        { num: 100, suffix: '%', label: 'سرية مهنية' },
        { num: 24, suffix: 'سا', label: 'تأكيد الاستلام' },
      ],
      testimonials: [
        { quote: 'دقة محاسبية عالية وسرعة استجابة قبل كل إقفال جبائي.', author: 'مسير شركة · الجزائر' },
        { quote: 'صياغة واضحة لعقودنا التجارية ومرافقة سلسة في التأسيس.', author: 'مؤسسة ناشئة' },
        { quote: 'فريق جاد ومنضبط في المواعيد والالتزامات.', author: 'صاحب مؤسسة' },
      ],
      faqs: [
        { q: 'ما الوثائق المطلوبة لأول زيارة؟', a: 'القانون الأساسي، آخر الحصائل المالية أو العقود محل الاستشارة.' },
        { q: 'هل يتم تحديد الأتعاب مسبقاً؟', a: 'نعم، تسبق كل مهمة رسالة تكليف واتفاقية أتعاب واضحة.' },
        { q: 'هل تتوفر استشارات عن بعد؟', a: 'نعم، بموعد مسبق للعملاء خارج الولاية.' },
      ],
      priceRows: [
        { title: 'استشارة قانونية أو جبائية', meta: '45 دقيقة في المكتب', priceNumber: 5000 },
        { title: 'تحرير عقد تجاري', meta: 'صياغة مخصصة حسب البنود', priceNumber: 18000 },
        { title: 'الحصيلة السنوية والتصريح', meta: 'حسب حجم المعاملات', priceNumber: 0 },
      ],
      logoStrip: ['السرية المهنية', 'مطابقة SCF', 'عقود آمنة', 'تدقيق وجباية', 'احترام الآجال'],
      galleryLabels: ['مكتب الإدارة', 'قاعة الاجتماعات', 'الأرشيف المؤمن', 'استقبال الملفات', 'المكتبة القانونية'],
      team: [
        { name: 'Maître Karim Mansouri', roleFr: 'Associé · Conseil & Actes', roleAr: 'شريك رئيسي · استشارات وعقود', roleEn: 'Managing Partner' },
        { name: 'Amel Khelil', roleFr: 'Expert-Comptable & Audit', roleAr: 'خبيرة محاسبة وتدقيق', roleEn: 'CPA & Audit Lead' },
        { name: 'Nabil Saidi', roleFr: 'Secrétariat & Formalités', roleAr: 'أمانة عامة وإجراءات', roleEn: 'Clerk & Filings' },
      ],
    },
  },
  logistics_delivery: {
    fr: {
      cards: [
        { title: 'Ramassage Quotidien', desc: 'Collecte à votre boutique ou entrepôt aux créneaux programmés.', tag: 'Pickup' },
        { title: 'Stop-Desk & Domicile', desc: 'Réseau de points relais et livraison finale à la porte.', tag: 'National' },
        { title: 'Encaissement COD & Virement', desc: 'Suivi clair des retours fonds et règlements périodiques.', tag: 'COD' },
      ],
      cards2: [
        { title: 'Zone Alger & Centre', desc: 'Livraison J / J+1 avec tournées matin et après-midi.', tag: '24h' },
        { title: 'Nord & Hauts-Plateaux', desc: 'Acheminement quotidien inter-hubs sous 24 à 48h.', tag: '24–48h' },
        { title: 'Sud & Grand Sud', desc: 'Liaisons régulières sécurisées vers hubs wilayas.', tag: '48–72h' },
      ],
      plans: [
        { title: 'Expédition Ponctuelle', price: 650, perks: ['Suivi code colis inclus', 'Notification destinataire', 'Dépôt agence ou enlèvement'] },
        { title: 'Compte E-Commerce Pro', price: 450, highlighted: true, perks: ['Ramassage gratuit dès 5 colis', 'Tarif Stop-Desk réduit', 'Versement COD bi-hebdomadaire'] },
        { title: 'Flux Volume / Entreprise', price: 380, perks: ['Enlèvement quotidien fixe', 'Gestionnaire hub dédié', 'Facturation consolidée'] },
      ],
      schedule: [
        { day: 'SAM–JEU', time: '08:30–13:00', activity: 'Dépôts Guichet & Tri Départ' },
        { day: 'SAM–JEU', time: '14:00–18:30', activity: 'Tournées Livraison & Ramassages' },
      ],
      steps: [
        { code: '01', title: 'Créez ou déposez le colis', desc: 'Étiquette avec référence suivi unique générée.' },
        { code: '02', title: 'Acheminement Hub', desc: 'Scan à chaque étape : enlevé, dépôt, en route.' },
        { code: '03', title: 'Livraison & Reversement', desc: 'Remise contre code ou règlement COD tracé.' },
      ],
      milestones: [
        { code: '01', title: 'Enlèvement Scanné', desc: 'Prise en charge immédiate avec numéro de suivi.' },
        { code: '02', title: 'Transit Inter-Wilayas', desc: 'Tri automatisé vers l’agence de destination.' },
        { code: '03', title: 'Livraison Confirmée', desc: 'Statut clôturé et solde COD crédité.' },
      ],
      stats: [
        { num: 58, suffix: '', label: 'Wilayas connectées' },
        { num: 94, suffix: '%', label: 'Livré dès 1re présentation' },
        { num: 48, suffix: 'h', label: 'Cycle versement COD' },
        { num: 15000, suffix: '+', label: 'Colis traités / mois' },
      ],
      testimonials: [
        { quote: 'Ramassage ponctuel et versements COD réguliers sans aucune erreur de compte.', author: 'Boutique Mode · Alger' },
        { quote: 'Nos clients apprécient de pouvoir suivre leur colis directement en ligne.', author: 'E-Shop Cosmétiques' },
        { quote: 'Stop-Desks pratiques dans toutes les grandes wilayas.', author: 'Distributeur Tech' },
      ],
      faqs: [
        { q: 'Comment suivre mon colis ?', a: 'Saisissez votre numéro de suivi dans l’outil tracker sur cette page.' },
        { q: 'Quand sont reversés les montants COD ?', a: 'Les virements sont effectués deux fois par semaine avec bordereau détaillé.' },
        { q: 'Quelle différence entre Stop-Desk et Domicile ?', a: 'Le retrait en agence Stop-Desk coûte moins cher et reste disponible toute la journée.' },
      ],
      priceRows: [
        { title: 'Livraison Alger & Centre', meta: 'Domicile 24h · Stop-Desk disponible', priceNumber: 400 },
        { title: 'Livraison Grandes Wilayas Nord', meta: '24–48h · Suivi en ligne', priceNumber: 600 },
        { title: 'Livraison Sud & Grand Sud', meta: '48–72h · Hub wilaya ou domicile', priceNumber: 950 },
      ],
      logoStrip: ['RÉSEAU NATIONAL', 'STOP-DESK PRO', 'SUIVI EN DIRECT', 'COD RAPIDE', 'RAMASSAGE QUOTIDIEN'],
      galleryLabels: ['Hub Tri Central', 'Agence Stop-Desk', 'Flotte Camionnettes', 'Quai Chargement', 'Scanner Expédition'],
      team: DEFAULT_TEAM,
    },
    en: {
      cards: [
        { title: 'Daily Merchant Pickup', desc: 'Scheduled parcel collection straight from your store or warehouse.', tag: 'Pickup' },
        { title: 'Stop-Desk & Doorstep', desc: 'Pickup counters and home delivery across all wilayas.', tag: 'National' },
        { title: 'Transparent COD Payouts', desc: 'Clear ledger reconciliation and timely transfers.', tag: 'COD' },
      ],
      cards2: [
        { title: 'Algiers & Center Zone', desc: 'Same-day / next-day local dispatch rounds.', tag: '24h' },
        { title: 'North & Highlands', desc: 'Daily linehaul shuttles within 24–48 hours.', tag: '24–48h' },
        { title: 'South Network', desc: 'Reliable trunk routes to southern hubs.', tag: '48–72h' },
      ],
      plans: [
        { title: 'Single Parcel', price: 650, perks: ['Live tracking code', 'Recipient alert link', 'Counter drop-off'] },
        { title: 'E-Commerce Account', price: 450, highlighted: true, perks: ['Free pickup from 5 parcels', 'Discounted Stop-Desk rates', 'Bi-weekly COD payouts'] },
        { title: 'Enterprise Volume', price: 380, perks: ['Daily fixed van pickup', 'Dedicated hub rep', 'Consolidated billing'] },
      ],
      schedule: [
        { day: 'SAT–THU', time: '08:30–13:00', activity: 'Stop-Desk Drop-offs & Sorting' },
        { day: 'SAT–THU', time: '14:00–18:30', activity: 'Doorstep Rounds & Pickups' },
      ],
      steps: [
        { code: '01', title: 'Book or Drop Off', desc: 'Generate a tracked waybill code.' },
        { code: '02', title: 'Hub Transit', desc: 'Scanned at pickup, hub sort, and out-for-delivery.' },
        { code: '03', title: 'Delivered & Settled', desc: 'Proof of delivery and tracked COD settlement.' },
      ],
      milestones: [
        { code: '01', title: 'Picked Up', desc: 'Barcode scanned at merchant door.' },
        { code: '02', title: 'In Transit', desc: 'Dispatched to destination wilaya hub.' },
        { code: '03', title: 'Delivered', desc: 'Handover complete and COD credited.' },
      ],
      stats: [
        { num: 58, suffix: '', label: 'Wilayas covered' },
        { num: 94, suffix: '%', label: 'First-attempt delivery' },
        { num: 48, suffix: 'h', label: 'COD payout cycle' },
        { num: 15000, suffix: '+', label: 'Parcels / month' },
      ],
      testimonials: [
        { quote: 'Punctual pickups and clean COD statements with zero discrepancies.', author: 'Fashion Store · Algiers' },
        { quote: 'Customers love checking live parcel status directly on the site.', author: 'Beauty E-Shop' },
        { quote: 'Convenient Stop-Desk counters in every major city.', author: 'Tech Distributor' },
      ],
      faqs: [
        { q: 'How do I track a parcel?', a: 'Enter your tracking reference in the parcel tracker section on this page.' },
        { q: 'How often are COD funds settled?', a: 'Payouts run twice weekly accompanied by a detailed manifest.' },
        { q: 'Stop-Desk vs Home delivery?', a: 'Stop-Desk agency pickup is lower cost and open all day.' },
      ],
      priceRows: [
        { title: 'Algiers & Center Zone', meta: '24h Doorstep · Stop-Desk ready', priceNumber: 400 },
        { title: 'Northern Wilayas', meta: '24–48h · Online tracking', priceNumber: 600 },
        { title: 'Southern Routes', meta: '48–72h · Hub or home delivery', priceNumber: 950 },
      ],
      logoStrip: ['NATIONWIDE COVERAGE', 'STOP-DESK NETWORK', 'LIVE TRACKING', 'FAST COD PAYOUTS', 'DAILY PICKUP'],
      galleryLabels: ['Central Sort Hub', 'Stop-Desk Agency', 'Courier Fleet', 'Loading Dock', 'Scan Station'],
      team: DEFAULT_TEAM,
    },
    ar: {
      cards: [
        { title: 'استلام يومي من التاجر', desc: 'تجميع الطرود من محلك أو مستودعك وفق مواعيد مضبوطة.', tag: 'استلام' },
        { title: 'نقاط توقف وتوصيل للمنزل', desc: 'مكاتب استلام وتوصيل لباب الزبون عبر كافة الولايات.', tag: 'وطني' },
        { title: 'تحصيل وتسوية الدفع عند الاستلام', desc: 'متابعة واضحة للأرصدة وتحويلات منتظمة.', tag: 'COD' },
      ],
      cards2: [
        { title: 'الجزائر والوسط', desc: 'توصيل في نفس اليوم أو خلال 24 ساعة.', tag: '24 سا' },
        { title: 'الشمال والهضاب العليا', desc: 'رحلات يومية بين المراكز خلال 24–48 ساعة.', tag: '24–48 سا' },
        { title: 'الجنوب والجنوب الكبير', desc: 'خطوط منتظمة نحو مكاتب الولايات.', tag: '48–72 سا' },
      ],
      plans: [
        { title: 'إرسال فردي', price: 650, perks: ['رمز تتبع مباشر', 'تنبيه للمستلم', 'إيداع في المكتب'] },
        { title: 'حساب المتاجر الإلكترونية', price: 450, highlighted: true, perks: ['تجميع مجاني من 5 طرود', 'تعرفة مخفضة لنقاط التوقف', 'تحويل COD مرتين أسبوعياً'] },
        { title: 'حساب الشركات والكميات', price: 380, perks: ['مرور يومي ثابت', 'مشرف مركز مخصص', 'فوترة مجمعة'] },
      ],
      schedule: [
        { day: 'السبت–الخميس', time: '08:30–13:00', activity: 'استلام المكاتب والفرز' },
        { day: 'السبت–الخميس', time: '14:00–18:30', activity: 'جولات التوصيل والتجميع' },
      ],
      steps: [
        { code: '01', title: 'إنشاء أو إيداع الطرد', desc: 'توليد ملصق برقم تتبع فريد.' },
        { code: '02', title: 'النقل والفرز', desc: 'مسح ضوئي في كل محطة حتى الوصول.' },
        { code: '03', title: 'التسليم والتحصيل', desc: 'تأكيد التسليم وتسوية مبلغ التحصيل.' },
      ],
      milestones: [
        { code: '01', title: 'تم الاستلام', desc: 'مسح الرمز عند المرسل.' },
        { code: '02', title: 'في الطريق', desc: 'نقل نحو مركز الولاية المستلمة.' },
        { code: '03', title: 'تم التسليم', desc: 'تأكيد الاستلام وتقييد الرصيد.' },
      ],
      stats: [
        { num: 58, suffix: '', label: 'ولاية مرتبطة' },
        { num: 94, suffix: '%', label: 'نجاح التسليم من أول محاولة' },
        { num: 48, suffix: 'سا', label: 'وتيرة تسوية COD' },
        { num: 15000, suffix: '+', label: 'طرد شهرياً' },
      ],
      testimonials: [
        { quote: 'التزام بمواعيد الجمع وتحويلات مالية دقيقة بدون أي أخطاء.', author: 'متجر أزياء · الجزائر' },
        { quote: 'زبائننا يتابعون طرودهم بسهولة عبر أداة التتبع في الموقع.', author: 'متجر تجميل' },
        { quote: 'مكاتب استلام مريحة في جميع المدن الكبرى.', author: 'موزع إلكترونيات' },
      ],
      faqs: [
        { q: 'كيف أتتبع طردي؟', a: 'أدخل رقم التتبع في خانة التتبع المباشر داخل هذه الصفحة.' },
        { q: 'متى يتم تحويل مبالغ COD؟', a: 'تُحوّل المستحقات مرتين في الأسبوع مع كشف تفصيلي.' },
        { q: 'ما الفرق بين المكتب والمنزل؟', a: 'الاستلام من مكتب Stop-Desk أقل تكلفة ومتاح طوال اليوم.' },
      ],
      priceRows: [
        { title: 'الجزائر والوسط', meta: '24 ساعة للمنزل · متاح بالمكتب', priceNumber: 400 },
        { title: 'ولايات الشمال', meta: '24–48 ساعة · تتبع إلكتروني', priceNumber: 600 },
        { title: 'ولايات الجنوب', meta: '48–72 ساعة · مكتب أو منزل', priceNumber: 950 },
      ],
      logoStrip: ['تغطية وطنية', 'مكاتب استلام', 'تتبع مباشر', 'تحويل سريع', 'تجميع يومي'],
      galleryLabels: ['مركز الفرز الرئيسي', 'مكتب الاستلام', 'أسطول التوصيل', 'رصيف التحميل', 'محطة المسح'],
      team: DEFAULT_TEAM,
    },
  },
  construction_contractor: {
    fr: {
      cards: [
        { title: 'Gros Œuvre & Rénovation', desc: 'Terrassement, maçonnerie, charpente et réhabilitation complète.', tag: 'BTP' },
        { title: 'Second Œuvre & Finitions', desc: 'Électricité, plomberie, revêtements et menuiserie clé en main.', tag: 'Finitions' },
        { title: 'Pilotage & Situations de Travaux', desc: 'Devis quantitatif détaillé, planning par phases et réception contrôlée.', tag: 'Maîtrise' },
      ],
      cards2: [
        { title: 'Visite Technique Sur Site', desc: 'Métré sur place et chiffrage précis avant démarrage.', tag: 'Métré' },
        { title: 'Respect Normes & Sécurité', desc: 'Équipes équipées EPI et matériaux conformes.', tag: 'Sécurité' },
        { title: 'Garantie Travaux', desc: 'Procès-verbal de réception et SAV réactif.', tag: 'Garantie' },
      ],
      plans: [
        { title: 'Visite & Métré Chantier', price: 0, perks: ['Relevé technique sur site', 'Bordereau quantitatif', 'Planning estimatif'] },
        { title: 'Rénovation Clé en Main', price: 0, highlighted: true, perks: ['Tous corps d’état coordonnés', 'Situations avancement transparentes', 'Réception finale garantie'] },
        { title: 'Contrat Chantier Pro / B2B', price: 0, perks: ['Équipes dédiées multi-lots', 'Suivi conducteur de travaux', 'Attachements mensuels certifiés'] },
      ],
      schedule: [
        { day: 'SAM–JEU', time: '08:00–17:00', activity: 'Exécution Chantiers & Conduite Travaux' },
        { day: 'DIM–MER', time: '09:30–16:00', activity: 'Visites Techniques & Métrés' },
      ],
      steps: [
        { code: '01', title: 'Demande de visite', desc: 'Précisez localisation, surface et nature des travaux.' },
        { code: '02', title: 'Métré & Devis BTP', desc: 'Chiffrage poste par poste et planning prévisionnel.' },
        { code: '03', title: 'Exécution & Réception', desc: 'Avancement suivi par jalons jusqu’au PV final.' },
      ],
      milestones: [
        { code: 'P1', title: 'Installation & Gros Œuvre', desc: 'Préparation chantier, fondations et structures.' },
        { code: 'P2', title: 'Corps d’État Techniques', desc: 'Réseaux, menuiseries et isolation.' },
        { code: 'P3', title: 'Finitions & Réception', desc: 'Levée des réserves et remise des clés.' },
      ],
      stats: [
        { num: 95, suffix: '+', label: 'Chantiers livrés' },
        { num: 18, suffix: 'ans', label: 'Expérience terrain BTP' },
        { num: 100, suffix: '%', label: 'Devis détaillés par lot' },
        { num: 12, suffix: 'mois', label: 'Garantie parachèvement' },
      ],
      testimonials: [
        { quote: 'Planning respecté, chantier propre et attachements clairs à chaque situation.', author: 'Promoteur · Blida' },
        { quote: 'Rénovation complète de nos bureaux livrée dans les délais sans surcoût.', author: 'Direction Générale' },
        { quote: 'Conducteur de travaux très rigoureux sur les finitions.', author: 'Maître d’Ouvrage' },
      ],
      faqs: [
        { q: 'Réalisez-vous une visite avant devis ?', a: 'Oui, un technicien se déplace pour effectuer le métré avant le chiffrage final.' },
        { q: 'Comment s’effectuent les paiements chantier ?', a: 'Par acompte de démarrage puis situations d’avancement validées sur site.' },
        { q: 'Intervenez-vous pour particuliers et entreprises ?', a: 'Oui, villas, commerces, entrepôts et aménagements de bureaux.' },
      ],
      priceRows: [
        { title: 'Visite Technique & Métré', meta: 'Déduit si travaux confirmés', priceNumber: 5000 },
        { title: 'Lot Rénovation / Aménagement', meta: 'Chiffrage au m² après métré', priceNumber: 0 },
        { title: 'Lot Gros Œuvre & Structure', meta: 'Selon plans ingénieur', priceNumber: 0 },
      ],
      logoStrip: ['TOUS CORPS D’ÉTAT', 'MÉTRÉ PRÉCIS', 'SITUATIONS TRAVAUX', 'SÉCURITÉ CHANTIER', 'RÉCEPTION CONTRÔLÉE'],
      galleryLabels: ['Chantier Gros Œuvre', 'Façade Terminée', 'Aménagement Bureau', 'Finitions Intérieures', 'Équipe Technique'],
      team: [
        { name: 'Ing. Sofiane Khelifa', roleFr: 'Conducteur de Travaux Principal', roleAr: 'مهندس مشرف رئيسي للأشغال', roleEn: 'Lead Site Engineer' },
        { name: 'Rachid Bensaid', roleFr: 'Chef de Chantier Gros Œuvre', roleAr: 'رئيس ورشة البناء', roleEn: 'Site Foreman' },
        { name: 'Amel Brahimi', roleFr: 'Métreur & Chiffrage BTP', roleAr: 'مكلفة بالقياس والدراسة', roleEn: 'Quantity Surveyor' },
      ],
    },
    en: {
      cards: [
        { title: 'Structural & Civil Works', desc: 'Foundations, masonry, concrete framing, and full builds.', tag: 'Build' },
        { title: 'MEP & Interior Fit-Out', desc: 'Electrical, plumbing, tiling, and turnkey finishes.', tag: 'Fit-out' },
        { title: 'Milestone Progress Billing', desc: 'Clear itemized BOQ, schedule tracking, and sign-off.', tag: 'Control' },
      ],
      cards2: [
        { title: 'On-Site Survey', desc: 'Accurate site measurements before quoting.', tag: 'Survey' },
        { title: 'Safety & Compliance', desc: 'PPE-equipped crews and certified building materials.', tag: 'Safety' },
        { title: 'Completion Warranty', desc: 'Formal punch-list closeout and warranty support.', tag: 'Warranty' },
      ],
      plans: [
        { title: 'Site Survey & BOQ', price: 0, perks: ['On-site measurement', 'Itemized bill of quantities', 'Estimated schedule'] },
        { title: 'Turnkey Renovation', price: 0, highlighted: true, perks: ['All trades coordinated', 'Progress billing transparency', 'Warranted handover'] },
        { title: 'Commercial Build Contract', price: 0, perks: ['Dedicated multi-trade crew', 'Site engineer oversight', 'Monthly certified statements'] },
      ],
      schedule: [
        { day: 'SAT–THU', time: '08:00–17:00', activity: 'Active Site Operations' },
        { day: 'SUN–WED', time: '09:30–16:00', activity: 'Site Surveys & Inspections' },
      ],
      steps: [
        { code: '01', title: 'Request Site Visit', desc: 'Share location, area, and scope of works.' },
        { code: '02', title: 'Measure & Quote', desc: 'Trade-by-trade estimate and timeline.' },
        { code: '03', title: 'Build & Handover', desc: 'Milestone tracking through final sign-off.' },
      ],
      milestones: [
        { code: 'P1', title: 'Site Prep & Structure', desc: 'Mobilization, excavation, and framing.' },
        { code: 'P2', title: 'MEP & Envelope', desc: 'Utilities, glazing, and insulation.' },
        { code: 'P3', title: 'Finishes & Handover', desc: 'Snagging cleared and keys delivered.' },
      ],
      stats: [
        { num: 95, suffix: '+', label: 'Projects delivered' },
        { num: 18, suffix: 'yrs', label: 'Field experience' },
        { num: 100, suffix: '%', label: 'Itemized quotes' },
        { num: 12, suffix: 'mo', label: 'Defects warranty' },
      ],
      testimonials: [
        { quote: 'Hit every milestone on schedule with clear progress billing.', author: 'Developer · Blida' },
        { quote: 'Full office buildout delivered on time and on budget.', author: 'Managing Director' },
        { quote: 'Strong attention to detail in the finishing phase.', author: 'Property Owner' },
      ],
      faqs: [
        { q: 'Do you inspect the site before quoting?', a: 'Yes, an engineer visits for accurate measurements before issuing a final quote.' },
        { q: 'How is billing structured?', a: 'Deposit at mobilization followed by verified site progress milestones.' },
        { q: 'Residential and commercial?', a: 'Yes, we build villas, retail fit-outs, warehouses, and offices.' },
      ],
      priceRows: [
        { title: 'Site Survey & Quantity Take-off', meta: 'Credited on contract award', priceNumber: 5000 },
        { title: 'Interior Fit-Out Package', meta: 'Quoted per sqm after survey', priceNumber: 0 },
        { title: 'Structural Package', meta: 'Per engineering plans', priceNumber: 0 },
      ],
      logoStrip: ['ALL TRADES', 'SITE SURVEYS', 'PROGRESS BILLING', 'SITE SAFETY', 'VERIFIED HANDOVER'],
      galleryLabels: ['Structural Frame', 'Completed Facade', 'Office Fit-Out', 'Interior Finishes', 'Site Crew'],
      team: [
        { name: 'Ing. Sofiane Khelifa', roleFr: 'Conducteur de Travaux Principal', roleAr: 'مهندس مشرف رئيسي للأشغال', roleEn: 'Lead Site Engineer' },
        { name: 'Rachid Bensaid', roleFr: 'Chef de Chantier Gros Œuvre', roleAr: 'رئيس ورشة البناء', roleEn: 'Site Foreman' },
        { name: 'Amel Brahimi', roleFr: 'Métreur & Chiffrage BTP', roleAr: 'مكلفة بالقياس والدراسة', roleEn: 'Quantity Surveyor' },
      ],
    },
    ar: {
      cards: [
        { title: 'الأشغال الكبرى والترميم', desc: 'أشغال الحفر، الخرسانة، البناء وإعادة التأهيل الشامل.', tag: 'بناء' },
        { title: 'الأشغال الثانوية والتشطيب', desc: 'الكهرباء، الترصيص، التبليط والنجارة بمستوى عالٍ.', tag: 'تشطيب' },
        { title: 'تسيير الورشات والوضعيات', desc: 'كشف كمي مفصل، جدولة المراحل واستلام مضبوط.', tag: 'إشراف' },
      ],
      cards2: [
        { title: 'معاينة تقنية في الميدان', desc: 'رفع المقاسات وتقدير دقيق قبل انطلاق الأشغال.', tag: 'قياس' },
        { title: 'معايير السلامة والأمان', desc: 'فرق مجهزة بمعدات الحماية ومواد مطابقة.', tag: 'سلامة' },
        { title: 'ضمان الأشغال', desc: 'محضر استلام نهائي ومتابعة ما بعد التسليم.', tag: 'ضمان' },
      ],
      plans: [
        { title: 'معاينة وقياس الورشة', price: 0, perks: ['زيارة ميدانية للموقع', 'جدول الكميات والمواصفات', 'تقدير المدة الزمنية'] },
        { title: 'ترميم وتهيئة تسليم مفتاح', price: 0, highlighted: true, perks: ['تنسيق جميع الحرفيين', 'وضعيات تقدم شفافة', 'ضمان التسليم النهائي'] },
        { title: 'عقد مشاريع الشركات', price: 0, perks: ['فرق متفرغة لعدة حصص', 'مهندس مشرف دائم', 'كشوفات شهرية موثقة'] },
      ],
      schedule: [
        { day: 'السبت–الخميس', time: '08:00–17:00', activity: 'تنفيذ الأشغال والمتابعة الميدانية' },
        { day: 'الأحد–الأربعاء', time: '09:30–16:00', activity: 'المعاينات التقنية ورفع المقاسات' },
      ],
      steps: [
        { code: '01', title: 'طلب معاينة', desc: 'حدد الموقع والمساحة وطبيعة الأشغال.' },
        { code: '02', title: 'القياس والتسعير', desc: 'كشف مفصل لكل حصة وجدول زمني.' },
        { code: '03', title: 'التنفيذ والاستلام', desc: 'متابعة حسب المراحل حتى محضر التسليم.' },
      ],
      milestones: [
        { code: 'م1', title: 'التهيئة والهيكل', desc: 'تجهيز الورشة والأساسات والبناء.' },
        { code: 'م2', title: 'الشبكات والتجهيز', desc: 'الكهرباء، المياه، العزل والأبواب.' },
        { code: 'م3', title: 'التشطيب والاستلام', desc: 'مراجعة التفاصيل وتسليم المفاتيح.' },
      ],
      stats: [
        { num: 95, suffix: '+', label: 'ورشة منجزة' },
        { num: 18, suffix: 'سنة', label: 'خبرة في الميدان' },
        { num: 100, suffix: '%', label: 'كشوفات مفصلة' },
        { num: 12, suffix: 'شهراً', label: 'ضمان الإنجاز' },
      ],
      testimonials: [
        { quote: 'التزام بالجدول الزمني ونظافة الورشة مع وضعيات مالية واضحة.', author: 'مرقي عقاري · البليدة' },
        { quote: 'تهيئة كاملة لمكاتبنا في الآجال المحددة دون أي تجاوز للميزانية.', author: 'المديرية العامة' },
        { quote: 'دقة متناهية في أعمال التشطيب النهائية.', author: 'صاحب مشروع' },
      ],
      faqs: [
        { q: 'هل تقومون بزيارة الموقع قبل تقديم العرض؟', a: 'نعم، يتنقل مهندس لرفع المقاسات قبل إعداد الكشف النهائي.' },
        { q: 'كيف تتم الدفعات أثناء المشروع؟', a: 'تسبيق انطلاق ثم دفعات وفق وضعيات التقدم المعتمدة في الموقع.' },
        { q: 'هل تعملون للأفراد والمؤسسات؟', a: 'نعم، الفيلات، المحلات، المستودعات والمكاتب.' },
      ],
      priceRows: [
        { title: 'معاينة تقنية ورفع مقاسات', meta: 'تُخصم عند إبرام العقد', priceNumber: 5000 },
        { title: 'حصة التهيئة والتشطيب', meta: 'تسعير بالمتر المربع بعد المعاينة', priceNumber: 0 },
        { title: 'حصة الأشغال الكبرى', meta: 'حسب مخططات المهندس', priceNumber: 0 },
      ],
      logoStrip: ['جميع الحرف', 'معاينة دقيقة', 'وضعيات مرحلية', 'سلامة الورشة', 'تسليم مضمون'],
      galleryLabels: ['الأشغال الكبرى', 'واجهة منجزة', 'تهيئة مكاتب', 'تشطيبات داخلية', 'فريق الورشة'],
      team: [
        { name: 'Ing. Sofiane Khelifa', roleFr: 'Conducteur de Travaux Principal', roleAr: 'مهندس مشرف رئيسي للأشغال', roleEn: 'Lead Site Engineer' },
        { name: 'Rachid Bensaid', roleFr: 'Chef de Chantier Gros Œuvre', roleAr: 'رئيس ورشة البناء', roleEn: 'Site Foreman' },
        { name: 'Amel Brahimi', roleFr: 'Métreur & Chiffrage BTP', roleAr: 'مكلفة بالقياس والدراسة', roleEn: 'Quantity Surveyor' },
      ],
    },
  },
  agriculture_farming: {
    fr: {
      cards: [
        { title: 'Production Locale & Récoltes Directes', desc: 'Lots frais issus de nos parcelles, calibrés et triés à la ferme.', tag: 'Direct Ferme' },
        { title: 'Traçabilité Parcelles & Lots', desc: 'Suivi rigoureux des traitements, dates de récolte et conservation.', tag: 'Traçabilité' },
        { title: 'Approvisionnement Marchés & Pro', desc: 'Conditionnement en caisses, sacs ou palettes pour grossistes et primeurs.', tag: 'Gros' },
      ],
      cards2: [
        { title: 'Chaîne Courte Maîtrisée', desc: 'Réduction des intermédiaires entre exploitation et point de vente.', tag: 'Fraîcheur' },
        { title: 'Contrôle Qualité Récolte', desc: 'Calibrage homogène et stockage tempéré avant départ.', tag: 'Qualité' },
        { title: 'Contrats Saisonniers', desc: 'Réservation de volumes hebdomadaires durant toute la campagne.', tag: 'Régulier' },
      ],
      plans: [
        { title: 'Lot Découverte / Enlèvement', price: 4500, perks: ['Récolte du jour', 'Enlèvement direct domaine', 'Calibrage standard'] },
        { title: 'Approvisionnement Hebdo Pro', price: 24000, highlighted: true, perks: ['Livraison hebdomadaire planifiée', 'Priorité récolte maturité optimale', 'Facturation agricole claire'] },
        { title: 'Contrat Campagne Grossiste', price: 85000, perks: ['Allocation tonnage réservé', 'Palettes ou palox dédiés', 'Tarif campagne garanti'] },
      ],
      schedule: [
        { day: 'SAM–JEU', time: '06:30–11:30', activity: 'Récolte & Enlèvement Frais' },
        { day: 'SAM–MER', time: '14:00–17:00', activity: 'Expéditions Grossistes & Commandes' },
      ],
      steps: [
        { code: '01', title: 'Consultez les lots', desc: 'Vérifiez les variétés disponibles en saison.' },
        { code: '02', title: 'Réservez vos quantités', desc: 'Caisses, quintaux ou tonnage souhaité.' },
        { code: '03', title: 'Enlèvement ou Expédition', desc: 'Départ rapide depuis l’exploitation.' },
      ],
      milestones: [
        { code: '01', title: 'Récolte Matinale', desc: 'Cueillette au point optimal de maturité.' },
        { code: '02', title: 'Tri & Calibrage', desc: 'Conditionnement propre par catégorie.' },
        { code: '03', title: 'Livraison Directe', desc: 'Acheminement rapide vers vos étals.' },
      ],
      stats: [
        { num: 65, suffix: 'ha', label: 'Surface exploitée' },
        { num: 100, suffix: '%', label: 'Origine domaine' },
        { num: 24, suffix: 'h', label: 'Délai récolte–départ' },
        { num: 80, suffix: '+', label: 'Clients pros réguliers' },
      ],
      testimonials: [
        { quote: 'Calibrage régulier et fraîcheur incomparable dès l’ouverture du camion.', author: 'Grossiste Primeurs · Alger' },
        { quote: 'Ponctualité sur les enlèvements matinaux toute la saison.', author: 'Gérant Superette' },
        { quote: 'Qualité constante d’une semaine à l’autre.', author: 'Restaurateur' },
      ],
      faqs: [
        { q: 'Peut-on enlever directement à la ferme ?', a: 'Oui, sur créneau réservé le matin pour garantir la fraîcheur du lot.' },
        { q: 'Proposez-vous des contrats de campagne pour grossistes ?', a: 'Oui, contactez-nous pour bloquer un volume hebdomadaire.' },
        { q: 'Comment sont conditionnés les produits ?', a: 'En cagettes, sacs ou palettes filmées selon le type de récolte.' },
      ],
      priceRows: [
        { title: 'Caisse / Colis Standard', meta: 'Calibre 1 · Récolte du jour', priceNumber: 2800 },
        { title: 'Lot Semi-Gros (10+ colis)', meta: 'Tarif exploitation direct', priceNumber: 2400 },
        { title: 'Palette Complète Campagne', meta: 'Sur réservation hebdomadaire', priceNumber: 0 },
      ],
      logoStrip: ['DIRECT EXPLOITATION', 'CALIBRAGE SOIGNÉ', 'TRAÇABILITÉ LOTS', 'CONTRATS GROS', 'FRAÎCHEUR MATINALE'],
      galleryLabels: ['Parcelles Cultivées', 'Récolte du Jour', 'Tri & Calibrage', 'Conditionnement Caisses', 'Chargement Frais'],
      team: DEFAULT_TEAM,
    },
    en: {
      cards: [
        { title: 'Farm-Direct Harvests', desc: 'Fresh lots picked, graded, and packed straight on the estate.', tag: 'Farm Direct' },
        { title: 'Plot & Batch Traceability', desc: 'Tracked harvest dates and cold-room handling.', tag: 'Traceable' },
        { title: 'Wholesale & Market Supply', desc: 'Crates, sacks, or full pallets for grocers and distributors.', tag: 'Wholesale' },
      ],
      cards2: [
        { title: 'Short Supply Chain', desc: 'Fewer handoffs between harvest and shelf.', tag: 'Fresh' },
        { title: 'Consistent Grading', desc: 'Uniform sizing and clean packing before dispatch.', tag: 'Quality' },
        { title: 'Seasonal Contracts', desc: 'Reserved weekly allocations throughout the harvest window.', tag: 'Reliable' },
      ],
      plans: [
        { title: 'Estate Pickup Lot', price: 4500, perks: ['Morning harvest', 'Direct farm collection', 'Grade-1 sorting'] },
        { title: 'Weekly Pro Supply', price: 24000, highlighted: true, perks: ['Scheduled weekly drop', 'Peak ripeness priority', 'Clean invoicing'] },
        { title: 'Seasonal Wholesale Contract', price: 85000, perks: ['Reserved weekly tonnage', 'Palletized dispatch', 'Locked campaign pricing'] },
      ],
      schedule: [
        { day: 'SAT–THU', time: '06:30–11:30', activity: 'Morning Harvest & Farm Pickups' },
        { day: 'SAT–WED', time: '14:00–17:00', activity: 'Wholesale Order Dispatch' },
      ],
      steps: [
        { code: '01', title: 'Check Harvest Lots', desc: 'View seasonal crops and grades available.' },
        { code: '02', title: 'Reserve Volume', desc: 'Select crates, weight, or weekly allocation.' },
        { code: '03', title: 'Pickup or Dispatch', desc: 'Fast turnaround straight from the farm.' },
      ],
      milestones: [
        { code: '01', title: 'Morning Pick', desc: 'Harvested at peak freshness.' },
        { code: '02', title: 'Sort & Grade', desc: 'Clean sorting by size and quality.' },
        { code: '03', title: 'Direct Dispatch', desc: 'Shipped within 24 hours of harvest.' },
      ],
      stats: [
        { num: 65, suffix: 'ha', label: 'Cultivated land' },
        { num: 100, suffix: '%', label: 'Estate grown' },
        { num: 24, suffix: 'h', label: 'Harvest to dispatch' },
        { num: 80, suffix: '+', label: 'Trade buyers' },
      ],
      testimonials: [
        { quote: 'Consistent grading and crisp freshness every single delivery.', author: 'Produce Wholesaler' },
        { quote: 'Reliable morning pickups all season long.', author: 'Market Manager' },
        { quote: 'Top quality week after week.', author: 'Restaurant Chef' },
      ],
      faqs: [
        { q: 'Can buyers collect directly at the farm?', a: 'Yes, morning pickup slots can be reserved for peak freshness.' },
        { q: 'Do you offer seasonal wholesale allocations?', a: 'Yes, contact us to lock weekly supply for the season.' },
        { q: 'How are harvests packed?', a: 'In ventilated crates, sacks, or wrapped pallets.' },
      ],
      priceRows: [
        { title: 'Standard Grade-1 Crate', meta: 'Fresh morning harvest', priceNumber: 2800 },
        { title: 'Semi-Wholesale (10+ crates)', meta: 'Direct farm gate rate', priceNumber: 2400 },
        { title: 'Full Seasonal Pallet', meta: 'Weekly scheduled supply', priceNumber: 0 },
      ],
      logoStrip: ['FARM DIRECT', 'GRADE-1 SORTING', 'BATCH TRACEABILITY', 'WHOLESALE CONTRACTS', '24H FRESHNESS'],
      galleryLabels: ['Cultivated Plots', 'Daily Harvest', 'Grading Line', 'Packed Crates', 'Loading Dispatch'],
      team: DEFAULT_TEAM,
    },
    ar: {
      cards: [
        { title: 'إنتاج محلي مباشر من المزرعة', desc: 'محاصيل طازجة تُفرز وتُعبأ مباشرة في المستثمرة.', tag: 'مباشر' },
        { title: 'تتبع الحقول والدفعات', desc: 'متابعة دقيقة لتواريخ الجني والتخزين المبرد.', tag: 'تتبع' },
        { title: 'توريد للأسواق وتجار الجملة', desc: 'صناديق، أكياس أو منصات كاملة للموزعين.', tag: 'جملة' },
      ],
      cards2: [
        { title: 'سلسلة توريد قصيرة', desc: 'من الحقل مباشرة إلى نقطة البيع بأعلى نضارة.', tag: 'طزاجة' },
        { title: 'فرز وتدريج متجانس', desc: 'مراقبة الحجم والجودة قبل الشحن.', tag: 'جودة' },
        { title: 'عقود موسمية', desc: 'تخصيص كميات أسبوعية ثابتة طوال الموسم.', tag: 'انتظام' },
      ],
      plans: [
        { title: 'دفعة استلام من المزرعة', price: 4500, perks: ['جني صباحي طازج', 'استلام مباشر من الضيعة', 'فرز صنف أول'] },
        { title: 'تموين أسبوعي للمحترفين', price: 24000, highlighted: true, perks: ['تسليم أسبوعي مبرمج', 'أولوية أفضل المحاصيل', 'فوترة واضحة'] },
        { title: 'عقد موسمي لتجار الجملة', price: 85000, perks: ['حصة أسبوعية محجوزة', 'تجهيز على منصات', 'سعر موسمي مضمون'] },
      ],
      schedule: [
        { day: 'السبت–الخميس', time: '06:30–11:30', activity: 'الجني والاستلام الصباحي' },
        { day: 'السبت–الأربعاء', time: '14:00–17:00', activity: 'شحن طلبيات الجملة' },
      ],
      steps: [
        { code: '01', title: 'اطلع على المحاصيل', desc: 'تصفح الأصناف المتوفرة في الموسم.' },
        { code: '02', title: 'احجز الكمية', desc: 'حدد الصناديق أو الأوزان المطلوبة.' },
        { code: '03', title: 'استلام أو شحن', desc: 'تسليم سريع مباشرة من المستثمرة.' },
      ],
      milestones: [
        { code: '01', title: 'الجني الصباحي', desc: 'قطف في أفضل مرحلة نضج.' },
        { code: '02', title: 'الفرز والتدريج', desc: 'تعبئة نظيفة حسب الصنف والحجم.' },
        { code: '03', title: 'التسليم المباشر', desc: 'نقل سريع خلال 24 ساعة من القطف.' },
      ],
      stats: [
        { num: 65, suffix: 'هـ', label: 'مساحة مستغلة' },
        { num: 100, suffix: '%', label: 'إنتاج الضيعة' },
        { num: 24, suffix: 'سا', label: 'من الجني للتوزيع' },
        { num: 80, suffix: '+', label: 'زبون مهني منتظم' },
      ],
      testimonials: [
        { quote: 'فرز متجانس وطزاجة ممتازة عند استلام كل شحنة.', author: 'تاجر جملة · الجزائر' },
        { quote: 'التزام تام بمواعيد التحميل الصباحية طوال الموسم.', author: 'مسير سوبيرات' },
        { quote: 'نفس الجودة العالية أسبوعاً بعد أسبوع.', author: 'صاحب مطعم' },
      ],
      faqs: [
        { q: 'هل يمكن الاستلام مباشرة من المستثمرة؟', a: 'نعم، في المواعيد الصباحية المحجوزة لضمان أعلى جودة.' },
        { q: 'هل توفرون عقود توريد موسمية؟', a: 'نعم، تواصلوا معنا لحجز حصة أسبوعية ثابتة.' },
        { q: 'كيف يتم التغليف؟', a: 'في صناديق مهواة أو أكياس أو منصات حسب نوع المحصول.' },
      ],
      priceRows: [
        { title: 'صندوق قياسي صنف أول', meta: 'جني صباحي طازج', priceNumber: 2800 },
        { title: 'نصف جملة (10+ صناديق)', meta: 'سعر الضيعة المباشر', priceNumber: 2400 },
        { title: 'منصة موسمية كاملة', meta: 'تموين أسبوعي مبرمج', priceNumber: 0 },
      ],
      logoStrip: ['مباشر من المزرعة', 'فرز متقن', 'تتبع الدفعات', 'عقود جملة', 'طزاجة 24 ساعة'],
      galleryLabels: ['الحقول المزروعة', 'محصول اليوم', 'خط الفرز', 'تعبئة الصناديق', 'تحميل الطلبيات'],
      team: DEFAULT_TEAM,
    },
  },
};

export const FILLABLE_CUSTOM_SECTION_KINDS: ReadonlySet<SiteSectionKind> = new Set([
  'feature_cards',
  'plans',
  'schedule',
  'steps',
  'milestones',
  'stats',
  'testimonials',
  'team',
  'price_list',
  'faq',
  'gallery',
  'logo_strip',
]);

export function isCustomSectionStarterFillable(kind: SiteSectionKind): boolean {
  return FILLABLE_CUSTOM_SECTION_KINDS.has(kind);
}

export function getStarterContentForCategory(
  category: BusinessCategory,
  lang: WebsiteLanguage = 'fr'
): CategoryStarterBundle {
  const catSeeds = CATEGORY_SEEDS[category] || CATEGORY_SEEDS.membership_session;
  const seed = catSeeds[lang] || catSeeds.fr;
  return {
    plans: seed.plans.map((p, idx) => ({
      id: `starter-plan-${idx + 1}`,
      title: p.title,
      price: p.price,
      yearlyPrice: p.price > 0 ? Math.round(p.price * 0.8) : undefined,
      currency: 'DZD',
      perks: p.perks,
      highlighted: p.highlighted,
    })),
    featureCards: seed.cards.map((c, idx) => ({
      id: `starter-card-${idx + 1}`,
      title: c.title,
      desc: c.desc,
      tag: c.tag,
    })),
    featureCardsSecondary: seed.cards2.map((c, idx) => ({
      id: `starter-card2-${idx + 1}`,
      title: c.title,
      desc: c.desc,
      tag: c.tag,
    })),
    scheduleSlots: seed.schedule.map((slot) => ({ ...slot })),
    steps: seed.steps.map((s) => ({ ...s })),
    milestones: seed.milestones.map((m) => ({ ...m })),
    stats: seed.stats.map((s) => ({ ...s })),
    testimonials: seed.testimonials.map((t) => ({ ...t })),
    faqs: seed.faqs.map((f) => ({ ...f })),
    priceRows: seed.priceRows.map((r, idx) => ({
      id: `starter-row-${idx + 1}`,
      title: r.title,
      meta: r.meta,
      priceNumber: r.priceNumber,
      currency: 'DZD',
    })),
    logoStrip: [...seed.logoStrip],
    galleryLabels: [...seed.galleryLabels],
    teamMembers: seed.team.map((t, idx) => ({
      id: `starter-team-${idx + 1}`,
      name: t.name,
      roleFr: t.roleFr,
      roleAr: t.roleAr,
      roleEn: t.roleEn,
      isVisible: true,
    })),
  };
}

function getFeatureCustomKey(module?: SiteModuleConfig): 'featureCards' | 'featureCardsSecondary' {
  if (!module) return 'featureCards';
  if (
    module.id === 'feature_cards_2' ||
    module.variant === 'secondary' ||
    module.variant === 'patient_info_3' ||
    module.variant === 'zones_3'
  ) {
    return 'featureCardsSecondary';
  }
  return 'featureCards';
}

export function populateSectionStarterData(
  site: BusinessSiteRecord,
  sectionKind: SiteSectionKind,
  moduleId?: string,
  lang?: WebsiteLanguage
): { draftContent: Partial<SiteDraftContent>; filledCount: number } {
  const effectiveLang: WebsiteLanguage = lang || site.defaultLang || 'fr';
  const bundle = getStarterContentForCategory(site.context, effectiveLang);
  const existingCustom = { ...((site.draftContent.customSectionsData || {}) as Record<string, unknown>) };
  const resolvedModules = resolveOrderedModules(site.context, site.draftContent.modules, {
    showHoursSection: site.draftContent.showHoursSection,
    showShowcaseSection: site.draftContent.showShowcaseSection,
  });
  const targetMod = resolvedModules.find((m) => (moduleId ? m.id === moduleId : m.kind === sectionKind));

  switch (sectionKind) {
    case 'feature_cards': {
      const key = getFeatureCustomKey(targetMod);
      const val = key === 'featureCardsSecondary' ? bundle.featureCardsSecondary : bundle.featureCards;
      return {
        draftContent: { customSectionsData: { ...existingCustom, [key]: val } },
        filledCount: val.length,
      };
    }
    case 'plans':
      return {
        draftContent: { customSectionsData: { ...existingCustom, plans: bundle.plans } },
        filledCount: bundle.plans.length,
      };
    case 'schedule':
      return {
        draftContent: { customSectionsData: { ...existingCustom, scheduleSlots: bundle.scheduleSlots } },
        filledCount: bundle.scheduleSlots.length,
      };
    case 'steps':
      return {
        draftContent: { customSectionsData: { ...existingCustom, steps: bundle.steps } },
        filledCount: bundle.steps.length,
      };
    case 'milestones':
      return {
        draftContent: { customSectionsData: { ...existingCustom, milestones: bundle.milestones } },
        filledCount: bundle.milestones.length,
      };
    case 'stats':
      return {
        draftContent: { customSectionsData: { ...existingCustom, stats: bundle.stats } },
        filledCount: bundle.stats.length,
      };
    case 'testimonials':
      return {
        draftContent: { customSectionsData: { ...existingCustom, testimonials: bundle.testimonials } },
        filledCount: bundle.testimonials.length,
      };
    case 'faq':
      return {
        draftContent: { customSectionsData: { ...existingCustom, faqs: bundle.faqs } },
        filledCount: bundle.faqs.length,
      };
    case 'price_list':
      return {
        draftContent: { customSectionsData: { ...existingCustom, priceRows: bundle.priceRows } },
        filledCount: bundle.priceRows.length,
      };
    case 'gallery':
      return {
        draftContent: { customSectionsData: { ...existingCustom, galleryLabels: bundle.galleryLabels } },
        filledCount: bundle.galleryLabels.length,
      };
    case 'logo_strip':
      return {
        draftContent: { customSectionsData: { ...existingCustom, logoStrip: bundle.logoStrip } },
        filledCount: bundle.logoStrip.length,
      };
    case 'team':
      return {
        draftContent: { teamMembers: bundle.teamMembers },
        filledCount: bundle.teamMembers.length,
      };
    default:
      return { draftContent: {}, filledCount: 0 };
  }
}

export function countEmptyFillableSections(site: BusinessSiteRecord): number {
  const modules = resolveOrderedModules(site.context, site.draftContent.modules, {
    showHoursSection: site.draftContent.showHoursSection,
    showShowcaseSection: site.draftContent.showShowcaseSection,
  });
  return modules.filter(
    (m) =>
      m.enabled &&
      isCustomSectionStarterFillable(m.kind) &&
      !hasCollectionSectionContent(m, site)
  ).length;
}

export function populateAllEmptyCustomSections(
  site: BusinessSiteRecord,
  lang?: WebsiteLanguage
): { draftContent: Partial<SiteDraftContent>; filledSections: SiteSectionKind[] } {
  const effectiveLang: WebsiteLanguage = lang || site.defaultLang || 'fr';
  const bundle = getStarterContentForCategory(site.context, effectiveLang);
  const nextCustom: Record<string, unknown> = {
    ...((site.draftContent.customSectionsData || {}) as Record<string, unknown>),
  };
  let nextTeamMembers = site.draftContent.teamMembers;
  const filledSections: SiteSectionKind[] = [];

  const modules = resolveOrderedModules(site.context, site.draftContent.modules, {
    showHoursSection: site.draftContent.showHoursSection,
    showShowcaseSection: site.draftContent.showShowcaseSection,
  });

  for (const mod of modules) {
    if (!mod.enabled || !isCustomSectionStarterFillable(mod.kind)) continue;
    if (hasCollectionSectionContent(mod, site)) continue;

    switch (mod.kind) {
      case 'feature_cards': {
        const key = getFeatureCustomKey(mod);
        nextCustom[key] =
          key === 'featureCardsSecondary' ? bundle.featureCardsSecondary : bundle.featureCards;
        filledSections.push(mod.kind);
        break;
      }
      case 'plans':
        nextCustom.plans = bundle.plans;
        filledSections.push(mod.kind);
        break;
      case 'schedule':
        nextCustom.scheduleSlots = bundle.scheduleSlots;
        filledSections.push(mod.kind);
        break;
      case 'steps':
        nextCustom.steps = bundle.steps;
        filledSections.push(mod.kind);
        break;
      case 'milestones':
        nextCustom.milestones = bundle.milestones;
        filledSections.push(mod.kind);
        break;
      case 'stats':
        nextCustom.stats = bundle.stats;
        filledSections.push(mod.kind);
        break;
      case 'testimonials':
        nextCustom.testimonials = bundle.testimonials;
        filledSections.push(mod.kind);
        break;
      case 'faq':
        nextCustom.faqs = bundle.faqs;
        filledSections.push(mod.kind);
        break;
      case 'price_list':
        nextCustom.priceRows = bundle.priceRows;
        filledSections.push(mod.kind);
        break;
      case 'gallery':
        nextCustom.galleryLabels = bundle.galleryLabels;
        filledSections.push(mod.kind);
        break;
      case 'logo_strip':
        nextCustom.logoStrip = bundle.logoStrip;
        filledSections.push(mod.kind);
        break;
      case 'team':
        if (!Array.isArray(nextTeamMembers) || nextTeamMembers.length === 0) {
          nextTeamMembers = bundle.teamMembers;
          filledSections.push(mod.kind);
        }
        break;
      default:
        break;
    }
  }

  const draftContent: Partial<SiteDraftContent> = {
    customSectionsData: nextCustom,
  };
  if (nextTeamMembers !== site.draftContent.teamMembers) {
    draftContent.teamMembers = nextTeamMembers;
  }

  return { draftContent, filledSections };
}
