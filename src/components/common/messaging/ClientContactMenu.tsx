import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Mail,
  MessageCircle,
  Phone,
} from 'lucide-react';
import type { CrmParty } from '../../../types/index';
import { useAtriumActions, useAtriumSelector } from '../../../services/store';
import { normalizePhoneNumber } from '../../../utils/phoneNumber';

export const WhatsAppReadyBadge: React.FC<{
  phone?: string | null;
  language?: 'en' | 'fr' | 'ar';
}> = ({ phone, language = 'en' }) => {
  const norm = useMemo(() => normalizePhoneNumber(phone, 'DZ'), [phone]);
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);

  if (!phone || !phone.trim()) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--panel)] border border-[var(--line)] text-xs text-[var(--muted)]">
        <AlertTriangle size={14} aria-hidden="true" />
        <span>{L('No phone', 'Sans téléphone', 'بدون هاتف')}</span>
      </span>
    );
  }

  if (!norm.whatsappReady) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/12 text-amber-800 dark:text-amber-300 text-xs font-medium">
        <AlertTriangle size={14} aria-hidden="true" />
        <span>{L('Check format', 'Vérifier format', 'تحقق من الصيغة')}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 text-xs font-semibold">
      <CheckCircle2 size={14} aria-hidden="true" />
      <span>{L('WhatsApp-ready', 'Prêt WhatsApp', 'جاهز لواتساب')}</span>
    </span>
  );
};

export const ContactConsentCheckbox: React.FC<{
  party: CrmParty;
  language?: 'en' | 'fr' | 'ar';
}> = ({ party, language = 'en' }) => {
  const { upsertCrmParty } = useAtriumActions();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);

  const bothChecked = Boolean(party.consentWhatsapp && party.consentEmail && !party.optOutAll);

  return (
    <label className="flex items-center gap-2.5 min-h-[44px] px-3 py-2 rounded-xl bg-[var(--card)] border border-[var(--line)] cursor-pointer text-xs font-medium text-[var(--ink)]">
      <input
        type="checkbox"
        checked={bothChecked}
        disabled={party.optOutAll}
        onChange={(e) => {
          const checked = e.target.checked;
          upsertCrmParty({
            id: party.id,
            displayName: party.displayName,
            consentWhatsapp: checked,
            consentEmail: checked,
          });
        }}
        className="w-4 h-4 accent-[var(--pri)] shrink-0"
      />
      <span>
        {L(
          'OK to contact by WhatsApp/email',
          'Accord pour contact par WhatsApp/e-mail',
          'موافق على التواصل عبر واتساب / البريد'
        )}
      </span>
    </label>
  );
};

export interface ClientContactMenuProps {
  party?: CrmParty | null;
  phone?: string | null;
  email?: string | null;
  onSelectEmail: () => void;
  onSelectWhatsApp: () => void;
  compact?: boolean;
}

export const ClientContactMenu: React.FC<ClientContactMenuProps> = ({
  party,
  phone,
  email,
  onSelectEmail,
  onSelectWhatsApp,
  compact = false,
}) => {
  const language = useAtriumSelector((s) => s.language);
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = useCallback(
    (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr),
    [isAr, isEn]
  );

  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const effectivePhone = party?.phoneRaw || party?.phoneE164 || phone || '';
  const effectiveEmail = party?.email || email || '';
  const phoneNorm = useMemo(() => normalizePhoneNumber(effectivePhone, 'DZ'), [effectivePhone]);

  const optedOut = Boolean(party?.optOutAll);
  const emailDisabled = optedOut || !effectiveEmail.trim();
  const waDisabled = optedOut || !phoneNorm.valid || !phoneNorm.waDigits;
  const callDisabled = !effectivePhone.trim();

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((v) => !v)}
        className={`min-h-[44px] ${
          compact ? 'px-3 text-xs' : 'px-4 text-sm'
        } rounded-xl bg-[var(--panel)] border border-[var(--line)] text-[var(--ink)] font-semibold inline-flex items-center gap-2 hover:bg-[var(--hover)] focus-visible:outline-2 focus-visible:outline-[var(--pri)] cursor-pointer`}
      >
        <Phone size={16} aria-hidden="true" className="text-[var(--pri)] shrink-0" />
        <span>{L('Contact', 'Contacter', 'تواصل')}</span>
        <ChevronDown size={15} aria-hidden="true" className="shrink-0 opacity-75" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute z-40 mt-1.5 end-0 min-w-[240px] rounded-2xl border border-[var(--line)] bg-[var(--atr-pop)] shadow-xl p-1.5 space-y-1"
        >
          {/* Email */}
          <button
            type="button"
            role="menuitem"
            disabled={emailDisabled}
            onClick={() => {
              setOpen(false);
              onSelectEmail();
            }}
            className="w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-start text-xs font-semibold hover:bg-[var(--hover)] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Mail size={16} aria-hidden="true" className="text-[var(--pri)] shrink-0" />
              <span>{L('Email', 'E-mail', 'البريد الإلكتروني')}</span>
            </span>
            <span className="text-[11px] font-normal text-[var(--muted)] truncate max-w-[120px]">
              {optedOut
                ? L('Opted out', 'Opt-out', 'محظور')
                : effectiveEmail || L('No email', 'Sans e-mail', 'لا يوجد بريد')}
            </span>
          </button>

          {/* WhatsApp */}
          <button
            type="button"
            role="menuitem"
            disabled={waDisabled}
            onClick={() => {
              setOpen(false);
              onSelectWhatsApp();
            }}
            className="w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-start text-xs font-semibold hover:bg-[var(--hover)] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <MessageCircle size={16} aria-hidden="true" className="text-emerald-600 shrink-0" />
              <span>WhatsApp</span>
            </span>
            <span className="text-[11px] font-normal text-[var(--muted)] truncate max-w-[120px]">
              {optedOut
                ? L('Opted out', 'Opt-out', 'محظور')
                : phoneNorm.valid
                ? L('Open in WhatsApp', 'Ouvrir WhatsApp', 'فتح واتساب')
                : effectivePhone
                ? L('Invalid number', 'Numéro invalide', 'رقم غير صالح')
                : L('No phone', 'Sans tél.', 'بدون هاتف')}
            </span>
          </button>

          {/* Call */}
          {callDisabled ? (
            <button
              type="button"
              role="menuitem"
              disabled
              className="w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-start text-xs font-semibold opacity-45 cursor-not-allowed"
            >
              <span className="inline-flex items-center gap-2">
                <Phone size={16} aria-hidden="true" />
                <span>{L('Call', 'Appeler', 'اتصال')}</span>
              </span>
              <span className="text-[11px] font-normal text-[var(--muted)]">
                {L('No phone', 'Sans tél.', 'بدون هاتف')}
              </span>
            </button>
          ) : (
            <a
              role="menuitem"
              href={`tel:${effectivePhone}`}
              onClick={() => setOpen(false)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-start text-xs font-semibold text-[var(--ink)] hover:bg-[var(--hover)]"
            >
              <span className="inline-flex items-center gap-2">
                <Phone size={16} aria-hidden="true" className="shrink-0" />
                <span>{L('Call', 'Appeler', 'اتصال')}</span>
              </span>
              <span className="text-[11px] font-normal text-[var(--muted)] tabular-nums truncate max-w-[120px]">
                {phoneNorm.formatted || effectivePhone}
              </span>
            </a>
          )}
        </div>
      )}
    </div>
  );
};
