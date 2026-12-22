export type EmailUiLanguage = 'en' | 'fr' | 'ar';

export function resolveEmailLanguage(language?: string | null): EmailUiLanguage {
  if (language === 'ar') return 'ar';
  if (language === 'en') return 'en';
  return 'fr';
}

export const EMAIL_ERROR_MESSAGES: Record<string, Record<EmailUiLanguage, string>> = {
  wrong_key: {
    en: 'That API key was not accepted by Brevo. Check that you copied the full v3 key starting with xkeysib-.',
    fr: 'Cette clé API n’a pas été acceptée par Brevo. Vérifiez la clé complète commençant par xkeysib-.',
    ar: 'لم يقبل Brevo مفتاح API هذا. تأكد من نسخ المفتاح الكامل الذي يبدأ بـ xkeysib-.',
  },
  sender_not_verified: {
    en: 'Your sender email or domain is not verified in Brevo yet. Verify it in Brevo Senders, then try again.',
    fr: 'Votre adresse ou domaine d’expéditeur n’est pas encore vérifié dans Brevo. Vérifiez-le puis réessayez.',
    ar: 'بريد أو نطاق المُرسِل غير موثق في Brevo بعد. قم بتوثيقه ثم حاول مرة أخرى.',
  },
  daily_limit_reached: {
    en: 'Today’s Brevo sending quota (300/day) has been reached. Sending resumes automatically tomorrow.',
    fr: 'Le quota quotidien Brevo (300/jour) est atteint. Les envois reprendront demain.',
    ar: 'تم بلوغ الحد اليومي لإرسال Brevo (300/يوم). سيستأنف الإرسال تلقائياً غداً.',
  },
  key_revoked: {
    en: 'This API key was revoked or disabled in Brevo. Reconnect with a new key in Settings.',
    fr: 'Cette clé API a été révoquée dans Brevo. Reconnectez une nouvelle clé dans Paramètres.',
    ar: 'تم إلغاء هذا المفتاح في Brevo. أعد الربط بمفتاح جديد من الإعدادات.',
  },
  not_connected: {
    en: 'Email is not connected yet. Connect your Brevo account in Settings → Integrations.',
    fr: 'L’e-mail n’est pas encore connecté. Connectez votre compte Brevo dans Paramètres → Intégrations.',
    ar: 'البريد الإلكتروني غير متصل بعد. اربط حساب Brevo من الإعدادات → التكاملات.',
  },
  permission_denied: {
    en: 'Your current role does not have permission to send client emails.',
    fr: 'Votre rôle actuel ne dispose pas du droit d’envoi d’e-mails aux clients.',
    ar: 'دورك الحالي لا يملك صلاحية إرسال رسائل البريد الإلكتروني للعملاء.',
  },
  rate_limited: {
    en: 'Too many emails sent in a short time. Please wait a few seconds and try again.',
    fr: 'Trop d’e-mails envoyés en peu de temps. Patientez quelques secondes puis réessayez.',
    ar: 'تم إرسال عدد كبير من الرسائل في وقت قصير. انتظر قليلاً ثم حاول مرة أخرى.',
  },
  attachment_too_large: {
    en: 'The PDF card attachment exceeds the 20 MB Brevo size limit.',
    fr: 'La pièce jointe PDF dépasse la limite de 20 Mo imposée par Brevo.',
    ar: 'يتجاوز مرفق PDF الحد الأقصى المسموح به في Brevo (20 ميجابايت).',
  },
  invalid_input: {
    en: 'Check the recipient email address, subject, and message content.',
    fr: 'Vérifiez l’adresse e-mail du destinataire, l’objet et le contenu du message.',
    ar: 'تحقق من عنوان البريد الإلكتروني للمستلم والموضوع ومحتوى الرسالة.',
  },
  owner_required: {
    en: 'Only the business owner account can configure Brevo email settings.',
    fr: 'Seul le compte propriétaire peut configurer les paramètres e-mail Brevo.',
    ar: 'فقط حساب المالك يمكنه ضبط إعدادات البريد الإلكتروني Brevo.',
  },
  network_error: {
    en: 'Could not reach the email gateway right now. Check your connection and try again.',
    fr: 'Impossible de joindre la passerelle e-mail pour le moment. Vérifiez votre connexion et réessayez.',
    ar: 'تعذر الوصول إلى بوابة البريد الإلكتروني حالياً. تحقق من اتصالك وحاول مرة أخرى.',
  },
};
