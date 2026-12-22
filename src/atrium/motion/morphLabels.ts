/**
 * Contextual past-tense confirmation label resolver for modal morph buttons.
 *
 * Automatically maps common action verbs in EN, FR, and AR across all 16 business
 * verticals to crisp, natural confirmation words ("Created", "Confirmed", "Checked",
 * "Saved", "Sent", "Deleted", etc.) once the green checkmark expands back out.
 */

export type MorphLocale = 'en' | 'fr' | 'ar';

function detectLocale(sampleText: string): MorphLocale {
  if (/[\u0600-\u06FF]/.test(sampleText)) return 'ar';

  if (typeof document !== 'undefined') {
    const lang = (document.documentElement.lang || '').toLowerCase();
    if (lang.startsWith('ar')) return 'ar';
    if (lang.startsWith('fr')) return 'fr';
    if (lang.startsWith('en')) return 'en';
    if (document.documentElement.dir === 'rtl') return 'ar';
  }

  // Fallback heuristic based on French accents / keywords
  if (/[éèêàçîôûù]/i.test(sampleText)) return 'fr';
  return 'en';
}

function normalizeForMatch(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

interface LabelRule {
  pattern: RegExp;
  en: string;
  fr: string;
  ar: string;
}

const CONFIRM_LABEL_RULES: ReadonlyArray<LabelRule> = [
  // Delete / Remove / Purge
  {
    pattern: /\b(delete|remove|erase|purge|supprimer|effacer|retirer)\b|حذف|مسح|إزالة|ازالة/,
    en: 'Deleted',
    fr: 'Supprimé',
    ar: 'تم الحذف',
  },
  // Archive
  {
    pattern: /\b(archive|archiver)\b|أرشفة|ارشفة/,
    en: 'Archived',
    fr: 'Archivé',
    ar: 'تمت الأرشفة',
  },
  // Cancel / Void / Abort
  {
    pattern: /\b(cancel|void|abort|annuler|revoquer|abandonner)\b|إلغاء|الغاء/,
    en: 'Cancelled',
    fr: 'Annulé',
    ar: 'تم الإلغاء',
  },
  // Reject / Decline / Refuse
  {
    pattern: /\b(reject|decline|refuse|refuser|rejeter|decliner)\b|رفض/,
    en: 'Rejected',
    fr: 'Rejeté',
    ar: 'تم الرفض',
  },
  // Restore / Recover / Unarchive
  {
    pattern: /\b(restore|recover|restaurer|recuperer|desarchiver)\b|استعادة|استرجاع/,
    en: 'Restored',
    fr: 'Restauré',
    ar: 'تمت الاستعادة',
  },
  // Reset / Clear
  {
    pattern: /\b(reset|reinitialiser|vider)\b|إعادة ضبط|اعادة ضبط|تصفير/,
    en: 'Reset',
    fr: 'Réinitialisé',
    ar: 'تمت الإعادة',
  },
  // Check / Verify / Validate / Audit / Inspect / Roll call / Attendance / Scan
  {
    pattern: /\b(check|check-?in|check-?out|verify|mark|audit|scan|pointer|pointage|emarger|verifier|controler|presence|appel)\b|تحقق|فحص|مراجعة|تسجيل حضور|حضور|تأشير|تاشير/,
    en: 'Checked',
    fr: 'Vérifié',
    ar: 'تم التحقق',
  },
  // Validate (French "Valider" commonly means confirm/check)
  {
    pattern: /\b(validate|valider)\b|اعتماد|مصادقة/,
    en: 'Validated',
    fr: 'Validé',
    ar: 'تم التحقق',
  },
  // Pay / Settle / Checkout / Collect / Encaisser
  {
    pattern: /\b(pay|settle|checkout|collect|charge|payer|encaisser|regler|reglement|solder)\b|دفع|تسديد|تحصيل|قبض/,
    en: 'Paid',
    fr: 'Payé',
    ar: 'تم الدفع',
  },
  // Send / Submit / Dispatch / Deliver / Share / Invite
  {
    pattern: /\b(send|email|mail|dispatch|deliver|share|invite|envoyer|expedier|transmettre|partager|inviter|diffuser)\b|إرسال|ارسال|مشاركة|دعوة/,
    en: 'Sent',
    fr: 'Envoyé',
    ar: 'تم الإرسال',
  },
  // Export / Download
  {
    pattern: /\b(export|download|exporter|telecharger)\b|تصدير|تحميل|تنزيل/,
    en: 'Exported',
    fr: 'Exporté',
    ar: 'تم التصدير',
  },
  // Print
  {
    pattern: /\b(print|imprimer)\b|طباعة/,
    en: 'Printed',
    fr: 'Imprimé',
    ar: 'تمت الطباعة',
  },
  // Publish / Launch / Activate / Enable
  {
    pattern: /\b(publish|launch|deploy|activate|enable|publier|lancer|deployer|activer)\b|نشر|إطلاق|اطلاق|تفعيل/,
    en: 'Published',
    fr: 'Publié',
    ar: 'تم النشر',
  },
  // Approve / Authorize / Sign / Accept
  {
    pattern: /\b(approve|authorize|accept|sign|approuver|autoriser|accepter|signer)\b|موافقة|قبول|توقيع|تفويض/,
    en: 'Approved',
    fr: 'Approuvé',
    ar: 'تمت الموافقة',
  },
  // Close / Finalize / Complete / Finish / Lock
  {
    pattern: /\b(close|finalize|complete|finish|lock|cloturer|finaliser|terminer|verrouiller|fermer et)\b|إغلاق|اغلاق|إنهاء|انهاء|إقفال|اقفال|قفل/,
    en: 'Closed',
    fr: 'Clôturé',
    ar: 'تم الإغلاق',
  },
  // Confirm / Submit / Continue / Proceed / Ok / Done / Yes
  {
    pattern: /\b(confirm|confirmer|proceed|poursuivre|continuer|continue|submit|soumettre|ok|yes|oui)\b|تأكيد|تاكيد|متابعة|موافق|نعم/,
    en: 'Confirmed',
    fr: 'Confirmé',
    ar: 'تم التأكيد',
  },
  // Schedule / Book / Reserve
  {
    pattern: /\b(schedule|book|reserve|planifier|reserver|programmer)\b|جدولة|حجز|برمجة/,
    en: 'Scheduled',
    fr: 'Planifié',
    ar: 'تمت الجدولة',
  },
  // Renew / Extend
  {
    pattern: /\b(renew|extend|renouveler|prolonger)\b|تجديد|تمديد/,
    en: 'Renewed',
    fr: 'Renouvelé',
    ar: 'تم التجديد',
  },
  // Assign / Link / Attach / Transfer / Switch
  {
    pattern: /\b(assign|link|attach|transfer|switch|affecter|assigner|transferer|basculer|lier)\b|تعيين|إسناد|اسناد|تحويل|تبديل|ربط/,
    en: 'Applied',
    fr: 'Appliqué',
    ar: 'تم التطبيق',
  },
  // Apply
  {
    pattern: /\b(apply|appliquer)\b|تطبيق/,
    en: 'Applied',
    fr: 'Appliqué',
    ar: 'تم التطبيق',
  },
  // Create / Add / New / Register / Enroll / Issue / Generate / Duplicate / Open
  {
    pattern: /\b(create|add|new|register|enroll|issue|generate|duplicate|creer|ajouter|nouveau|nouvelle|inscrire|enregistrer un|enregistrer une|generer|emettre|dupliquer)\b|إنشاء|انشاء|إضافة|اضافة|جديد|تسجيل|إصدار|اصدار|توليد|نسخ/,
    en: 'Created',
    fr: 'Créé',
    ar: 'تم الإنشاء',
  },
  // Update / Edit / Modify / Change / Rename
  {
    pattern: /\b(update|edit|modify|change|rename|mettre a jour|modifier|changer|renommer|actualiser)\b|تحديث|تعديل|تغيير|إعادة تسمية/,
    en: 'Updated',
    fr: 'Mis à jour',
    ar: 'تم التحديث',
  },
  // Save / Record / Store / Keep
  {
    pattern: /\b(save|record|store|keep|enregistrer|sauvegarder|consigner|conserver)\b|حفظ|تخزين|تثبيت/,
    en: 'Saved',
    fr: 'Enregistré',
    ar: 'تم الحفظ',
  },
];

const DEFAULT_LABELS: Record<MorphLocale, string> = {
  en: 'Confirmed',
  fr: 'Confirmé',
  ar: 'تم التأكيد',
};

/**
 * Resolves a concise past-tense confirmation label ("Created", "Confirmed", "Checked", etc.)
 * based on the button's visible action label and active UI locale.
 */
export function resolveMorphSuccessLabel(
  rawLabel: string | null | undefined,
  explicitLocale?: MorphLocale,
): string {
  const cleaned = (rawLabel || '').trim();
  const locale = explicitLocale ?? detectLocale(cleaned);
  if (!cleaned) return DEFAULT_LABELS[locale];

  const normalized = normalizeForMatch(cleaned);
  for (let i = 0; i < CONFIRM_LABEL_RULES.length; i++) {
    const rule = CONFIRM_LABEL_RULES[i];
    if (rule.pattern.test(normalized) || rule.pattern.test(cleaned)) {
      return rule[locale];
    }
  }
  return DEFAULT_LABELS[locale];
}
