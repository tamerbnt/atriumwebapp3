import { LOCAL_STORAGE_REGISTRY, type LocalStorageKeyEntry } from './localStorageRegistry';
import type { BusinessSiteRecord, WebsiteLanguage } from '../types';

export const CONSENT_POLICY_VERSION = 'v1';

export interface PolicySection {
  id: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface StorageDisclosureGroup {
  scope: LocalStorageKeyEntry['scope'];
  title: string;
  description: string;
  keys: Array<{ key: string; notes: string }>;
}

export interface FormConsentStrings {
  checkboxPrefix: string;
  privacyLinkLabel: string;
  checkboxSuffix: string;
  errorRequired: string;
  privacyNavLabel: string;
  termsNavLabel: string;
  loadMapCta: string;
  loadMapHint: string;
  backToSite: string;
  skipToContent: string;
  noTrackingCookiesTitle: string;
  noTrackingCookiesBody: string;
}

export function getFormConsentStrings(lang: WebsiteLanguage): FormConsentStrings {
  if (lang === 'ar') {
    return {
      checkboxPrefix: 'أوافق على استعمال بيانات الاتصال الخاصة بي لمعالجة هذا الطلب وفق ',
      privacyLinkLabel: 'سياسة الخصوصية والتخزين',
      checkboxSuffix: '.',
      errorRequired: 'يرجى تأكيد الموافقة على معالجة بيانات الاتصال قبل الإرسال.',
      privacyNavLabel: 'الخصوصية والتخزين',
      termsNavLabel: 'الشروط وسياسة الإلغاء',
      loadMapCta: 'عرض الخريطة التفاعلية',
      loadMapHint: 'يؤدي تحميل الخريطة إلى الاتصال بخدمة Google Maps.',
      backToSite: 'العودة إلى الموقع',
      skipToContent: 'الانتقال إلى المحتوى الرئيسي',
      noTrackingCookiesTitle: 'ملفات تعريف الارتباط والتخزين المحلي',
      noTrackingCookiesBody:
        'لا يضبط هذا الموقع ملفات تعريف ارتباط إعلانية أو تتبّع من جهات خارجية. يُستعمل التخزين المحلي الضروري فقط لتفضيلات اللغة والمظهر واستمرارية الواجهة.',
    };
  }
  if (lang === 'en') {
    return {
      checkboxPrefix: 'I agree that my contact details may be used to process this request under the ',
      privacyLinkLabel: 'Privacy & Storage Notice',
      checkboxSuffix: '.',
      errorRequired: 'Please confirm your consent before submitting your request.',
      privacyNavLabel: 'Privacy & Storage',
      termsNavLabel: 'Terms & Cancellations',
      loadMapCta: 'Load interactive map',
      loadMapHint: 'Loading this map connects directly to Google Maps.',
      backToSite: 'Back to site',
      skipToContent: 'Skip to main content',
      noTrackingCookiesTitle: 'Cookies & Local Storage',
      noTrackingCookiesBody:
        'This site does not set advertising or third-party tracking cookies. Strictly necessary browser storage is used only for language, theme, and interface continuity.',
    };
  }
  return {
    checkboxPrefix:
      'J’accepte que mes coordonnées soient utilisées pour traiter cette demande selon la ',
    privacyLinkLabel: 'notice de confidentialité et de stockage',
    checkboxSuffix: '.',
    errorRequired: 'Veuillez confirmer votre consentement avant d’envoyer votre demande.',
    privacyNavLabel: 'Confidentialité & stockage',
    termsNavLabel: 'Conditions & annulations',
    loadMapCta: 'Afficher la carte interactive',
    loadMapHint: 'Le chargement de la carte se connecte à Google Maps.',
    backToSite: 'Retour au site',
    skipToContent: 'Aller au contenu principal',
    noTrackingCookiesTitle: 'Cookies et stockage local',
    noTrackingCookiesBody:
      'Ce site ne dépose aucun cookie publicitaire ni de suivi tiers. Seul le stockage local strictement nécessaire est utilisé pour la langue, le thème et la continuité de l’interface.',
  };
}

/**
 * Extracts only non-empty tenant legal/fiscal identifiers if configured on site settings.
 * Never invents placeholder registration numbers.
 */
export function extractConfiguredTenantLegalIds(
  settings: BusinessSiteRecord['settings'] | Record<string, unknown> | undefined
): Array<{ label: string; value: string }> {
  if (!settings || typeof settings !== 'object') return [];
  const rec = settings as Record<string, unknown>;
  const candidates: Array<[string, string[]]> = [
    ['RC', ['rc', 'rcNumber', 'registreCommerce']],
    ['NIF', ['nif', 'taxId']],
    ['NIS', ['nis']],
    ['AI', ['ai', 'articleImposition']],
  ];
  const out: Array<{ label: string; value: string }> = [];
  for (const [label, keys] of candidates) {
    for (const key of keys) {
      const val = rec[key];
      if (typeof val === 'string' && val.trim().length > 0) {
        out.push({ label, value: val.trim() });
        break;
      }
    }
  }
  return out;
}

/**
 * Generates an honest, runtime-derived browser storage disclosure directly from
 * LOCAL_STORAGE_REGISTRY (strictly necessary storage only).
 */
export function buildLocalStorageDisclosure(lang: WebsiteLanguage): StorageDisclosureGroup[] {
  const meta: Record<
    LocalStorageKeyEntry['scope'],
    { title: Record<WebsiteLanguage, string>; desc: Record<WebsiteLanguage, string> }
  > = {
    ui_preference: {
      title: {
        fr: 'Préférences d’interface',
        en: 'Interface preferences',
        ar: 'تفضيلات الواجهة',
      },
      desc: {
        fr: 'Mémorise vos choix locaux d’affichage (langue, thème, densité).',
        en: 'Remembers your local display preferences (language, theme, density).',
        ar: 'تحفظ تفضيلات العرض المحلية (اللغة، المظهر، الكثافة).',
      },
    },
    offline_sync: {
      title: {
        fr: 'Continuité hors ligne',
        en: 'Offline continuity',
        ar: 'الاستمرارية دون اتصال',
      },
      desc: {
        fr: 'Protège les opérations en attente de synchronisation lorsque la connexion est instable.',
        en: 'Protects pending sync operations when connectivity is intermittent.',
        ar: 'تحمي العمليات بانتظار المزامنة عند ضعف الاتصال.',
      },
    },
    auth_onboarding: {
      title: {
        fr: 'Session et configuration initiale',
        en: 'Session & initial setup',
        ar: 'الجلسة والإعداد الأولي',
      },
      desc: {
        fr: 'État technique requis pour finaliser la configuration et éviter la répétition des écrans d’accueil.',
        en: 'Technical state needed to complete setup without repeating onboarding.',
        ar: 'حالة تقنية لازمة لإتمام الإعداد الأولي دون تكراره.',
      },
    },
    vertical_cache: {
      title: {
        fr: 'Cache local métier',
        en: 'Local workspace cache',
        ar: 'ذاكرة مؤقتة محلية للبيانات',
      },
      desc: {
        fr: 'Accélère le chargement des vues fréquemment consultées sur votre appareil.',
        en: 'Speeds up loading frequently visited screens on your device.',
        ar: 'تسرّع تحميل الشاشات المتكررة على جهازك.',
      },
    },
    legacy_migration: {
      title: {
        fr: 'Migration technique',
        en: 'Technical migration cache',
        ar: 'توافق وترحيل تقني',
      },
      desc: {
        fr: 'Clés locales utilisées uniquement pour conserver la compatibilité lors des mises à jour.',
        en: 'Local keys kept solely for backward compatibility across updates.',
        ar: 'مفاتيح محلية تُحفظ فقط لضمان التوافق عند التحديثات.',
      },
    },
  };

  const scopes: LocalStorageKeyEntry['scope'][] = [
    'ui_preference',
    'offline_sync',
    'auth_onboarding',
    'vertical_cache',
    'legacy_migration',
  ];

  return scopes
    .map((scope) => {
      const entries = LOCAL_STORAGE_REGISTRY.filter((entry) => entry.scope === scope);
      if (entries.length === 0) return null;
      return {
        scope,
        title: meta[scope].title[lang],
        description: meta[scope].desc[lang],
        keys: entries.map((e) => ({ key: e.key, notes: e.notes })),
      };
    })
    .filter((g): g is StorageDisclosureGroup => Boolean(g));
}

export function buildTenantPrivacyPolicySections(params: {
  site: BusinessSiteRecord;
  businessName: string;
  lang: WebsiteLanguage;
}): PolicySection[] {
  const { site, businessName, lang } = params;
  const s = site.settings || ({} as BusinessSiteRecord['settings']);
  const cs = getFormConsentStrings(lang);
  const address = lang === 'ar' ? s.addressAr || s.addressFr : s.addressFr || s.addressAr;
  const legalIds = extractConfiguredTenantLegalIds(s);

  const contactLines: string[] = [];
  if (s.phone) contactLines.push(`${lang === 'ar' ? 'الهاتف' : lang === 'en' ? 'Phone' : 'Téléphone'} : ${s.phone}`);
  if (s.email) contactLines.push(`${lang === 'ar' ? 'البريد الإلكتروني' : 'Email'} : ${s.email}`);
  if (address) contactLines.push(`${lang === 'ar' ? 'العنوان' : lang === 'en' ? 'Address' : 'Adresse'} : ${address}`);
  for (const idItem of legalIds) {
    contactLines.push(`${idItem.label} : ${idItem.value}`);
  }

  const hasMapModule = (site.draftContent?.modules || []).some(
    (m) => m.enabled && (m.kind === 'visit' || m.variant === 'zones_3')
  );
  const hasWhatsapp = Boolean(site.draftContent?.allowWhatsappDirect && s.whatsapp);

  if (lang === 'ar') {
    const sections: PolicySection[] = [
      {
        id: 'controller',
        heading: 'الجهة المسؤولة عن هذه الصفحة',
        paragraphs: [
          `تُدار هذه الصفحة العامة من طرف «${businessName}». تُجمع المعلومات التي ترسلها عبر النماذج فقط من أجل الرد على طلبك أو معالجة حجزك أو طلبيتك.`,
        ],
        bullets: contactLines.length > 0 ? contactLines : undefined,
      },
      {
        id: 'data-collected',
        heading: 'البيانات التي نجمعها عبر النماذج',
        paragraphs: [
          'عند إرسال نموذج على هذا الموقع، قد نطلب منك الاسم ورقم الهاتف والبريد الإلكتروني وتفاصيل الطلب أو الموعد المختار. لا يُرسل النموذج دون تأكيد موافقتك الصريحة.',
        ],
      },
    ];
    if (hasMapModule || hasWhatsapp) {
      const thirdParty: string[] = [];
      if (hasMapModule) {
        thirdParty.push('خرائط Google Maps لا تُحمَّل تلقائياً؛ لا يتم الاتصال بخوادم Google إلا بعد نقرك على «عرض الخريطة التفاعلية».');
      }
      if (hasWhatsapp) {
        thirdParty.push('روابط WhatsApp (wa.me) هي روابط خارجية اختيارية تفتح التطبيق فقط عند النقر عليها.');
      }
      sections.push({
        id: 'third-parties',
        heading: 'الخدمات الخارجية الاختيارية',
        paragraphs: ['لا يعتمد هذا الموقع على أدوات تتبّع إعلانية مخفية.'],
        bullets: thirdParty,
      });
    }
    sections.push({
      id: 'storage',
      heading: cs.noTrackingCookiesTitle,
      paragraphs: [cs.noTrackingCookiesBody],
    });
    if (s.email || s.phone) {
      sections.push({
        id: 'rights',
        heading: 'طلب التعديل أو الحذف',
        paragraphs: [
          `يمكنك طلب الاطلاع على بيانات اتصالك أو تصحيحها أو حذفها بالتواصل مباشرة مع «${businessName}» عبر وسائل الاتصال المذكورة أعلاه.`,
        ],
      });
    }
    return sections;
  }

  if (lang === 'en') {
    const sections: PolicySection[] = [
      {
        id: 'controller',
        heading: 'Who operates this page',
        paragraphs: [
          `This public storefront is operated by ${businessName}. Details submitted through forms are used strictly to respond to your inquiry, booking, or order request.`,
        ],
        bullets: contactLines.length > 0 ? contactLines : undefined,
      },
      {
        id: 'data-collected',
        heading: 'Information submitted via forms',
        paragraphs: [
          'When you submit a form on this page, we collect only the contact details and request information you enter (such as name, phone, optional email, and selected service or delivery details). Forms require your explicit consent before submission.',
        ],
      },
    ];
    if (hasMapModule || hasWhatsapp) {
      const thirdParty: string[] = [];
      if (hasMapModule) {
        thirdParty.push('Google Maps embeds are click-to-load only; no request is sent to Google until you click "Load interactive map".');
      }
      if (hasWhatsapp) {
        thirdParty.push('WhatsApp links (wa.me) are plain outbound links and only open if you choose to click them.');
      }
      sections.push({
        id: 'third-parties',
        heading: 'Optional third-party services',
        paragraphs: ['This storefront does not run hidden advertising or analytics trackers.'],
        bullets: thirdParty,
      });
    }
    sections.push({
      id: 'storage',
      heading: cs.noTrackingCookiesTitle,
      paragraphs: [cs.noTrackingCookiesBody],
    });
    if (s.email || s.phone) {
      sections.push({
        id: 'rights',
        heading: 'Access, correction, and deletion',
        paragraphs: [
          `To update or remove contact details you submitted, contact ${businessName} directly using the details listed above.`,
        ],
      });
    }
    return sections;
  }

  const sections: PolicySection[] = [
    {
      id: 'controller',
      heading: 'Responsable de cette page',
      paragraphs: [
        `Cette vitrine publique est exploitée par ${businessName}. Les coordonnées transmises via les formulaires servent uniquement à traiter votre demande, réservation ou commande.`,
      ],
      bullets: contactLines.length > 0 ? contactLines : undefined,
    },
    {
      id: 'data-collected',
      heading: 'Données transmises par formulaire',
      paragraphs: [
        'Lorsque vous envoyez un formulaire, seules les informations que vous saisissez sont collectées (nom, téléphone, email facultatif, prestation ou livraison souhaitée). L’envoi exige votre consentement explicite.',
      ],
    },
  ];
  if (hasMapModule || hasWhatsapp) {
    const thirdParty: string[] = [];
    if (hasMapModule) {
      thirdParty.push('La carte Google Maps est chargée uniquement à la demande : aucune requête n’est envoyée à Google avant un clic sur « Afficher la carte interactive ».');
    }
    if (hasWhatsapp) {
      thirdParty.push('Les liens WhatsApp (wa.me) sont de simples liens sortants ouverts uniquement si vous cliquez dessus.');
    }
    sections.push({
      id: 'third-parties',
      heading: 'Services tiers facultatifs',
      paragraphs: ['Cette vitrine n’intègre aucun traceur publicitaire ni outil d’analyse comportementale caché.'],
      bullets: thirdParty,
    });
  }
  sections.push({
    id: 'storage',
    heading: cs.noTrackingCookiesTitle,
    paragraphs: [cs.noTrackingCookiesBody],
  });
  if (s.email || s.phone) {
    sections.push({
      id: 'rights',
      heading: 'Accès, rectification et suppression',
      paragraphs: [
        `Pour consulter, corriger ou supprimer les coordonnées transmises, contactez directement ${businessName} via les coordonnées affichées ci-dessus.`,
      ],
    });
  }
  return sections;
}

export function buildTenantTermsSections(params: {
  site: BusinessSiteRecord;
  businessName: string;
  lang: WebsiteLanguage;
}): PolicySection[] {
  const { site, businessName, lang } = params;
  const s = site.settings || ({} as BusinessSiteRecord['settings']);
  const customSettings = s as unknown as Record<string, unknown>;
  const customCancellation =
    lang === 'ar'
      ? (customSettings.cancellationPolicyAr as string | undefined) ||
        (customSettings.cancellationPolicyFr as string | undefined)
      : (customSettings.cancellationPolicyFr as string | undefined) ||
        (customSettings.cancellationPolicyEn as string | undefined);

  const contactBits: string[] = [];
  if (s.phone) contactBits.push(s.phone);
  if (s.email) contactBits.push(s.email);
  const contactLine = contactBits.join(' · ');

  if (lang === 'ar') {
    const out: PolicySection[] = [
      {
        id: 'requests',
        heading: 'الطلبات والحجوزات عبر الموقع',
        paragraphs: [
          `تُعدّ الطلبات والحجوزات المرسلة عبر موقع «${businessName}» طلبات مبدئية تخضع للتأكيد المباشر من طرف المنشأة. لا يتم أي خصم إلكتروني تلقائي ولا يُحجز المخزون بشكل نهائي قبل التأكيد.`,
        ],
      },
      {
        id: 'cancellations',
        heading: 'الإلغاء والتعديل والاسترجاع',
        paragraphs: [
          customCancellation && customCancellation.trim()
            ? customCancellation.trim()
            : `لتعديل أو إلغاء طلب أو موعد، يرجى التواصل مباشرة مع «${businessName}»${contactLine ? ` (${contactLine})` : ''} قبل التنفيذ أو التسليم.`,
        ],
      },
    ];
    return out;
  }

  if (lang === 'en') {
    return [
      {
        id: 'requests',
        heading: 'Online requests and bookings',
        paragraphs: [
          `Orders, bookings, and quote inquiries sent through ${businessName}'s page are requests subject to direct confirmation by the business. Submitting a form does not charge a card or finalize stock deduction automatically.`,
        ],
      },
      {
        id: 'cancellations',
        heading: 'Cancellations, changes, and returns',
        paragraphs: [
          customCancellation && customCancellation.trim()
            ? customCancellation.trim()
            : `To change or cancel an inquiry, booking, or order, please contact ${businessName} directly${contactLine ? ` (${contactLine})` : ''} before fulfillment or delivery.`,
        ],
      },
    ];
  }

  return [
    {
      id: 'requests',
      heading: 'Demandes et réservations en ligne',
      paragraphs: [
        `Les commandes, réservations et demandes de devis envoyées via la page de ${businessName} sont soumises à confirmation directe par l’établissement. L’envoi d’un formulaire ne déclenche aucun paiement automatique ni déstockage immédiat.`,
      ],
    },
    {
      id: 'cancellations',
      heading: 'Annulations, modifications et retours',
      paragraphs: [
        customCancellation && customCancellation.trim()
          ? customCancellation.trim()
          : `Pour modifier ou annuler une demande, réservation ou commande, contactez directement ${businessName}${contactLine ? ` (${contactLine})` : ''} avant la prestation ou la livraison.`,
      ],
    },
  ];
}
