import { parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js';

export interface NormalizedPhoneResult {
  valid: boolean;
  whatsappReady: boolean;
  e164: string | null;
  waDigits: string | null;
  local: string | null;
  formatted: string;
  country: string | null;
  countryCallingCode: string | null;
  operator: 'Mobilis' | 'Djezzy' | 'Ooredoo' | 'Fixe' | 'International' | 'Unknown';
  reason?: 'empty' | 'invalid_format' | 'too_short';
}

function resolveDzLocalDetails(raw: string): {
  valid: boolean;
  operator: 'Mobilis' | 'Djezzy' | 'Ooredoo' | 'Fixe' | 'Unknown';
  local10: string;
  formatted: string;
} {
  const cleaned = raw.replace(/[\s\-_.()]/g, '');
  let normalized = cleaned;
  if (normalized.startsWith('+213')) {
    normalized = '0' + normalized.slice(4);
  } else if (normalized.startsWith('00213')) {
    normalized = '0' + normalized.slice(5);
  } else if (normalized.startsWith('213') && normalized.length >= 11) {
    normalized = '0' + normalized.slice(3);
  }

  if (normalized.length === 10 && /^0[2-7]\d{8}$/.test(normalized)) {
    const operator: 'Mobilis' | 'Djezzy' | 'Ooredoo' | 'Fixe' | 'Unknown' =
      normalized.startsWith('06')
        ? 'Mobilis'
        : normalized.startsWith('07')
        ? 'Djezzy'
        : normalized.startsWith('05')
        ? 'Ooredoo'
        : normalized.startsWith('02') || normalized.startsWith('03') || normalized.startsWith('04')
        ? 'Fixe'
        : 'Unknown';
    const formatted = `${normalized.slice(0, 4)} ${normalized.slice(4, 6)} ${normalized.slice(6, 8)} ${normalized.slice(8, 10)}`;
    return { valid: true, operator, local10: normalized, formatted };
  }
  return { valid: false, operator: 'Unknown', local10: normalized, formatted: raw };
}

/**
 * Normalizes a phone number using `libphonenumber-js` (defaulting to `'DZ'`).
 * - Accepts Algerian local formats (`05`, `06`, `07`, `02/03/04`), `213...`, `00213...`, `+213...`
 * - Accepts any valid international number (`+33...`, `0033...`, `+216...`, etc.)
 * - Produces WhatsApp-ready digits-only format (`213555123456`, no `+` or spaces).
 */
export function normalizePhoneNumber(
  rawInput?: string | null,
  defaultCountry: CountryCode = 'DZ'
): NormalizedPhoneResult {
  const raw = String(rawInput || '').trim();
  if (!raw) {
    return {
      valid: false,
      whatsappReady: false,
      e164: null,
      waDigits: null,
      local: null,
      formatted: '',
      country: null,
      countryCallingCode: null,
      operator: 'Unknown',
      reason: 'empty',
    };
  }

  // Convert leading 00 international dialing prefix to + for libphonenumber-js
  let candidate = raw.replace(/[^\d+]/g, '');
  if (candidate.startsWith('00')) {
    candidate = '+' + candidate.slice(2);
  }
  // If user pasted 213555123456 without +, prepend +
  if (/^213\d{9}$/.test(candidate)) {
    candidate = '+' + candidate;
  }

  const dzCheck = resolveDzLocalDetails(raw);
  const parsed = parsePhoneNumberFromString(candidate, defaultCountry);

  if (parsed && parsed.isValid()) {
    const e164 = parsed.number;
    const waDigits = e164.replace(/^\+/, '');
    const national = parsed.nationalNumber;
    const localFormatted =
      parsed.country === 'DZ' && dzCheck.valid ? dzCheck.formatted : parsed.formatInternational();

    let operator: NormalizedPhoneResult['operator'] = 'International';
    if (parsed.country === 'DZ') {
      operator = dzCheck.valid
        ? dzCheck.operator
        : national.startsWith('5')
        ? 'Ooredoo'
        : national.startsWith('6')
        ? 'Mobilis'
        : national.startsWith('7')
        ? 'Djezzy'
        : 'Fixe';
    }

    const isDzFixe = parsed.country === 'DZ' && operator === 'Fixe';
    return {
      valid: true,
      whatsappReady: waDigits.length >= 8 && !isDzFixe,
      e164,
      waDigits,
      local: parsed.country === 'DZ' ? `0${national}` : national,
      formatted: localFormatted,
      country: parsed.country || null,
      countryCallingCode: parsed.countryCallingCode || null,
      operator,
    };
  }

  if (dzCheck.valid) {
    const e164 = dzCheck.local10.startsWith('0')
      ? `+213${dzCheck.local10.slice(1)}`
      : `+213${dzCheck.local10}`;
    const waDigits = e164.replace(/^\+/, '');
    return {
      valid: true,
      whatsappReady: dzCheck.operator !== 'Fixe',
      e164,
      waDigits,
      local: dzCheck.local10,
      formatted: dzCheck.formatted,
      country: 'DZ',
      countryCallingCode: '213',
      operator: dzCheck.operator,
    };
  }

  const digitsOnly = raw.replace(/\D/g, '');
  return {
    valid: false,
    whatsappReady: false,
    e164: null,
    waDigits: null,
    local: null,
    formatted: raw,
    country: null,
    countryCallingCode: null,
    operator: 'Unknown',
    reason: digitsOnly.length > 0 && digitsOnly.length < 8 ? 'too_short' : 'invalid_format',
  };
}

/**
 * Builds an honest manual Click-to-WhatsApp URL (`https://wa.me/<digits>?text=...`).
 */
export function buildWhatsAppMeUrl(phoneOrDigits: string, message?: string): string | null {
  const normalized = normalizePhoneNumber(phoneOrDigits);
  const digits = normalized.waDigits || String(phoneOrDigits || '').replace(/\D/g, '');
  if (!digits || digits.length < 8) return null;
  const text = typeof message === 'string' && message.trim() ? `?text=${encodeURIComponent(message)}` : '';
  return `https://wa.me/${digits}${text}`;
}

export function getPhoneFormatHint(language: 'en' | 'fr' | 'ar'): string {
  if (language === 'ar') {
    return 'أدخل رقماً دولياً صحيحاً مثل 0555 12 34 56 أو ‎+213 555 12 34 56';
  }
  if (language === 'fr') {
    return 'Saisissez un numéro valide (ex. 0555 12 34 56 ou +213 555 12 34 56)';
  }
  return 'Enter a valid number (e.g. 0555 12 34 56 or +213 555 12 34 56)';
}
