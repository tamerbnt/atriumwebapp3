import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Mail,
  MessageCircle,
  Monitor,
  Pencil,
  Share2,
} from 'lucide-react';
import {
  selectCurrentBusinessConfigFromState,
  selectCurrentBusinessFromState,
  selectCurrentCrmMessageTemplatesFromState,
  shallowEqualObjects,
  useAtriumActions,
  useAtriumSelector,
} from '../../../services/store';
import type { CrmParty } from '../../../types/index';
import {
  buildWhatsAppMeUrl,
  getPhoneFormatHint,
  normalizePhoneNumber,
} from '../../../utils/phoneNumber';
import { resolveCrmText } from '../../../utils/crmPartyEngine';

export interface ClickToWhatsAppButtonProps {
  party?: CrmParty | null;
  phone?: string | null;
  recipientName?: string;
  defaultMessage?: string;
  mode?: 'message' | 'card_share';
  cardUrl?: string;
  cardPngBlobFactory?: () => Promise<Blob>;
  cardFilename?: string;
  compact?: boolean;
  onSavePhone?: (rawPhone: string) => void;
  onOpenEmailFallback?: () => void;
  onOpened?: (waUrl: string) => void;
  onMarkedSent?: () => void;
}

function isLikelyMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
}

export const ClickToWhatsAppButton: React.FC<ClickToWhatsAppButtonProps> = ({
  party,
  phone,
  recipientName,
  defaultMessage = '',
  mode = 'message',
  cardUrl,
  cardPngBlobFactory,
  cardFilename = 'client-card.png',
  compact = false,
  onSavePhone,
  onOpenEmailFallback,
  onOpened,
  onMarkedSent,
}) => {
  const {
    language,
    currentBusiness,
    currentBusinessConfig,
    templates,
  } = useAtriumSelector(
    (s) => ({
      language: s.language,
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      templates: selectCurrentCrmMessageTemplatesFromState(s),
    }),
    shallowEqualObjects
  );

  const {
    logCrmCommunicationEvent,
    trackFunnelEventClient,
    upsertCrmParty,
    openSettingsTab,
    showToast,
  } = useAtriumActions();

  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = useCallback(
    (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr),
    [isAr, isEn]
  );

  const effectivePhone = party?.phoneRaw || party?.phoneE164 || phone || '';
  const phoneNorm = useMemo(() => normalizePhoneNumber(effectivePhone, 'DZ'), [effectivePhone]);

  const [editingPhone, setEditingPhone] = useState(false);
  const [phoneDraft, setPhoneDraft] = useState(effectivePhone);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [selectedTplId, setSelectedTplId] = useState('');
  const [messageDraft, setMessageDraft] = useState(defaultMessage);
  const [consentAck, setConsentAck] = useState(false);
  const [popupBlockedUrl, setPopupBlockedUrl] = useState<string | null>(null);
  const [notOnWaOpen, setNotOnWaOpen] = useState(false);
  const [awaitingReturn, setAwaitingReturn] = useState(false);
  const [awaitingConfirm, setAwaitingConfirm] = useState(false);
  const [pendingBody, setPendingBody] = useState('');

  const leftAppRef = useRef(false);

  const quickPreviewEnabled =
    currentBusinessConfig.categorySettings?.whatsappMessaging?.quickPreviewPopover !== false;

  const waTemplates = useMemo(
    () => templates.filter((t) => !t.deletedAt && t.channel === 'whatsapp'),
    [templates]
  );

  useEffect(() => {
    setPhoneDraft(effectivePhone);
  }, [effectivePhone]);

  useEffect(() => {
    if (defaultMessage) {
      setMessageDraft(defaultMessage);
    } else if (mode === 'card_share' && cardUrl) {
      const name = party?.displayName || recipientName || '';
      setMessageDraft(
        L(
          `Hello ${name}, here is your digital card: ${cardUrl}`,
          `Bonjour ${name}, voici votre carte digitale : ${cardUrl}`,
          `مرحباً ${name}، إليك بطاقتك الرقمية: ${cardUrl}`
        )
      );
    } else if (waTemplates[0] && !messageDraft) {
      const langKey: 'en' | 'fr' | 'ar' = isAr ? 'ar' : isEn ? 'en' : 'fr';
      const raw = resolveCrmText(waTemplates[0], langKey);
      setMessageDraft(
        raw
          .replace(/\{\{\s*(client_name|name)\s*\}\}|\{\s*(client_name|name)\s*\}/gi, party?.displayName || recipientName || '')
          .replace(/\{\{\s*card_link\s*\}\}|\{\s*card_link\s*\}/gi, cardUrl || '')
          .replace(/\{\{\s*business_name\s*\}\}|\{\s*business_name\s*\}/gi, currentBusiness?.name || '')
      );
    }
  }, [defaultMessage, mode, cardUrl, party?.id, recipientName]);

  // Detect user leaving and returning from WhatsApp tab/app to show "Did you send it?"
  useEffect(() => {
    if (!awaitingReturn) return;
    leftAppRef.current = false;
    let fallbackTimer: number | null = window.setTimeout(() => {
      // OS app-protocol handoffs may not trigger tab blur; reveal prompt if user stayed in page
      if (!leftAppRef.current) {
        setAwaitingConfirm(true);
        setAwaitingReturn(false);
      }
    }, 2500);

    const handleLeave = () => {
      if (document.visibilityState === 'hidden' || !document.hasFocus()) {
        leftAppRef.current = true;
        if (fallbackTimer !== null) {
          window.clearTimeout(fallbackTimer);
          fallbackTimer = null;
        }
      }
    };
    const handleReturn = () => {
      if (leftAppRef.current && (document.visibilityState === 'visible' || document.hasFocus())) {
        setAwaitingConfirm(true);
        setAwaitingReturn(false);
      }
    };
    window.addEventListener('blur', handleLeave);
    window.addEventListener('focus', handleReturn);
    document.addEventListener('visibilitychange', handleLeave);
    document.addEventListener('visibilitychange', handleReturn);
    return () => {
      if (fallbackTimer !== null) window.clearTimeout(fallbackTimer);
      window.removeEventListener('blur', handleLeave);
      window.removeEventListener('focus', handleReturn);
      document.removeEventListener('visibilitychange', handleLeave);
      document.removeEventListener('visibilitychange', handleReturn);
    };
  }, [awaitingReturn]);

  const canTryMobileFileShare = useMemo(() => {
    if (mode !== 'card_share' || !cardPngBlobFactory || !isLikelyMobileDevice()) return false;
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return false;
    return true;
  }, [mode, cardPngBlobFactory]);

  const hasConsentIssue = Boolean(party && (party.optOutAll || !party.consentWhatsapp));
  const blockedByOptOut = Boolean(party?.optOutAll);

  const waUrl = useMemo(() => {
    const targetDigits = phoneNorm.waDigits || effectivePhone.replace(/\D/g, '');
    const msg =
      mode === 'card_share' && cardUrl && !messageDraft.includes(cardUrl)
        ? `${messageDraft ? messageDraft + '\n' : ''}${cardUrl}`
        : messageDraft;
    return buildWhatsAppMeUrl(targetDigits, msg);
  }, [phoneNorm.waDigits, effectivePhone, mode, cardUrl, messageDraft]);

  const triggerMarkSent = (sent: boolean) => {
    setAwaitingConfirm(false);
    if (!sent) return;
    if (party) {
      logCrmCommunicationEvent({
        partyId: party.id,
        channel: 'whatsapp',
        status: 'sent',
        recipientAddress: phoneNorm.waDigits || effectivePhone,
        body: pendingBody || messageDraft,
        templateId: selectedTplId || undefined,
        providerName: 'click_to_whatsapp',
      });
    }
    void trackFunnelEventClient('first_whatsapp_marked_sent', {
      businessId: currentBusiness?.id,
      partyId: party?.id,
    });
    showToast({
      type: 'success',
      title: L('WhatsApp sent logged', 'Envoi WhatsApp enregistré', 'تم تسجيل الإرسال في واتساب'),
      message: party?.displayName || recipientName || '',
    });
    onMarkedSent?.();
  };

  const launchWhatsApp = async () => {
    if (blockedByOptOut) return;
    if (hasConsentIssue && !consentAck) {
      setPopoverOpen(true);
      return;
    }

    // Mobile Web Share API card PNG share
    if (canTryMobileFileShare && cardPngBlobFactory && typeof File !== 'undefined') {
      try {
        const blob = await cardPngBlobFactory();
        const file = new File([blob], cardFilename, { type: 'image/png' });
        const navAny = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
        if (typeof navAny.canShare === 'function' && navAny.canShare({ files: [file] })) {
          await navigator.share({
            title: party?.displayName || recipientName || 'Card',
            text: messageDraft,
            files: [file],
          });
          if (party) {
            logCrmCommunicationEvent({
              partyId: party.id,
              channel: 'whatsapp',
              status: 'opened',
              recipientAddress: phoneNorm.waDigits || effectivePhone,
              body: messageDraft,
              templateId: selectedTplId || undefined,
              providerName: 'click_to_whatsapp',
            });
          }
          setPendingBody(messageDraft);
          setAwaitingConfirm(true);
          void trackFunnelEventClient('first_whatsapp_opened', {
            mode: 'web_share_png',
            partyId: party?.id,
          });
          return;
        }
      } catch {
        // Fall through to wa.me link
      }
    }

    if (!waUrl) return;
    setPopupBlockedUrl(null);
    const opened = window.open(waUrl, '_blank', 'noopener,noreferrer');
    if (!opened) {
      setPopupBlockedUrl(waUrl);
    }
    if (party) {
      logCrmCommunicationEvent({
        partyId: party.id,
        channel: 'whatsapp',
        status: 'opened',
        recipientAddress: phoneNorm.waDigits || effectivePhone,
        body: messageDraft,
        templateId: selectedTplId || undefined,
        providerName: 'click_to_whatsapp',
      });
    }
    setPendingBody(messageDraft);
    setAwaitingConfirm(false);
    setAwaitingReturn(true);
    setPopoverOpen(false);
    void trackFunnelEventClient('first_whatsapp_opened', {
      mode,
      partyId: party?.id,
    });
    onOpened?.(waUrl);
  };

  const handleSaveInlinePhone = (e: React.FormEvent) => {
    e.preventDefault();
    const norm = normalizePhoneNumber(phoneDraft, 'DZ');
    if (party) {
      upsertCrmParty({
        id: party.id,
        displayName: party.displayName,
        phoneRaw: phoneDraft.trim(),
        phoneE164: norm.e164 || undefined,
        phoneWaDigits: norm.waDigits || undefined,
      });
    }
    onSavePhone?.(phoneDraft.trim());
    setEditingPhone(false);
  };

  const handlePrimaryClick = () => {
    if (!phoneNorm.valid || !phoneNorm.waDigits) {
      setEditingPhone(true);
      return;
    }
    if (quickPreviewEnabled && !popoverOpen) {
      setPopoverOpen(true);
      return;
    }
    void launchWhatsApp();
  };

  const primaryLabel =
    mode === 'card_share'
      ? canTryMobileFileShare
        ? L('Share card', 'Partager la carte', 'مشاركة البطاقة')
        : L('Open in WhatsApp with link', 'Ouvrir dans WhatsApp avec lien', 'فتح في واتساب مع الرابط')
      : L('Open in WhatsApp', 'Ouvrir dans WhatsApp', 'فتح في واتساب');

  const isDisabled = !phoneNorm.valid || !phoneNorm.waDigits || blockedByOptOut;

  return (
    <div className="relative inline-flex flex-col gap-2 max-w-full">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={isDisabled}
          onClick={handlePrimaryClick}
          className={`min-h-[44px] ${
            compact ? 'px-3 text-xs' : 'px-4 text-sm'
          } rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 cursor-pointer`}
        >
          {mode === 'card_share' && canTryMobileFileShare ? (
            <Share2 size={18} aria-hidden="true" className="shrink-0" />
          ) : (
            <MessageCircle size={18} aria-hidden="true" className="shrink-0" />
          )}
          <span>{primaryLabel}</span>
          <ExternalLink size={14} aria-hidden="true" className="shrink-0 opacity-85" />
        </button>

        {!phoneNorm.valid && (
          <button
            type="button"
            onClick={() => setEditingPhone((v) => !v)}
            className="min-h-[44px] px-3 rounded-xl bg-[var(--panel)] border border-[var(--line)] text-xs font-semibold text-[var(--ink)] inline-flex items-center gap-1.5 hover:bg-[var(--hover)] cursor-pointer"
          >
            <Pencil size={14} aria-hidden="true" />
            <span>
              {effectivePhone
                ? L('Fix phone number', 'Corriger numéro', 'تصحيح الرقم')
                : L('Add phone number', 'Ajouter téléphone', 'إضافة هاتف')}
            </span>
          </button>
        )}
      </div>

      {/* Missing or invalid phone edge states */}
      {!phoneNorm.valid && (
        <div className="text-xs text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
          <AlertTriangle size={15} aria-hidden="true" className="shrink-0" />
          <span>
            {effectivePhone
              ? getPhoneFormatHint(language as 'en' | 'fr' | 'ar')
              : L(
                  'No phone number on file — add a mobile number to open WhatsApp.',
                  'Aucun téléphone enregistré — ajoutez un mobile pour ouvrir WhatsApp.',
                  'لا يوجد رقم هاتف — أضف رقماً لفتح واتساب.'
                )}
          </span>
        </div>
      )}

      {editingPhone && (
        <form
          onSubmit={handleSaveInlinePhone}
          className="p-3 rounded-xl bg-[var(--panel)] border border-[var(--line)] flex flex-wrap items-center gap-2"
        >
          <input
            type="tel"
            value={phoneDraft}
            onChange={(e) => setPhoneDraft(e.target.value)}
            placeholder="0555 12 34 56"
            className="flex-1 min-w-[160px] min-h-[44px] px-3 rounded-xl border border-[var(--line)] bg-[var(--card)] text-sm text-[var(--ink)]"
          />
          <button
            type="submit"
            className="min-h-[44px] px-4 rounded-xl bg-[var(--pri)] text-[var(--on-pri)] text-xs font-semibold cursor-pointer"
          >
            {L('Save', 'Enregistrer', 'حفظ')}
          </button>
        </form>
      )}

      {/* Optional Quick Preview Popover */}
      {popoverOpen && phoneNorm.valid && (
        <div
          role="dialog"
          aria-label={L('WhatsApp message preview', 'Aperçu WhatsApp', 'معاينة رسالة واتساب')}
          className="p-3.5 rounded-2xl border border-[var(--line)] bg-[var(--atr-pop)] shadow-xl space-y-2.5 w-full min-w-[280px] max-w-[380px] z-30"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 size={15} aria-hidden="true" />
              {L('WhatsApp-ready', 'Prêt pour WhatsApp', 'جاهز لواتساب')} · +{phoneNorm.waDigits}
            </span>
            <button
              type="button"
              onClick={() => {
                setPopoverOpen(false);
                openSettingsTab('messaging', 'whatsapp_templates');
              }}
              className="text-xs font-semibold text-[var(--pri)] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <Pencil size={13} aria-hidden="true" />
              <span>{L('Edit templates', 'Modifier modèles', 'تعديل القوالب')}</span>
            </button>
          </div>

          {hasConsentIssue && (
            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/35 text-xs space-y-1.5">
              <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
                <AlertTriangle size={15} aria-hidden="true" className="shrink-0" />
                <span>
                  {L(
                    'Client has not ticked WhatsApp/email consent.',
                    'Le client n’a pas validé son accord de contact.',
                    'لم يوافق العميل على التواصل بعد.'
                  )}
                </span>
              </div>
              {!blockedByOptOut && (
                <label className="inline-flex items-center gap-2 cursor-pointer text-[var(--ink)]">
                  <input
                    type="checkbox"
                    checked={consentAck}
                    onChange={(e) => setConsentAck(e.target.checked)}
                    className="w-4 h-4 accent-emerald-600"
                  />
                  <span>{L('Proceed anyway', 'Continuer quand même', 'المتابعة على أي حال')}</span>
                </label>
              )}
            </div>
          )}

          {waTemplates.length > 0 && (
            <select
              value={selectedTplId}
              onChange={(e) => {
                setSelectedTplId(e.target.value);
                const tpl = waTemplates.find((t) => t.id === e.target.value);
                if (tpl) {
                  const langKey: 'en' | 'fr' | 'ar' = isAr ? 'ar' : isEn ? 'en' : 'fr';
                  setMessageDraft(
                    resolveCrmText(tpl, langKey)
                      .replace(/\{\{\s*(client_name|name)\s*\}\}|\{\s*(client_name|name)\s*\}/gi, party?.displayName || recipientName || '')
                      .replace(/\{\{\s*card_link\s*\}\}|\{\s*card_link\s*\}/gi, cardUrl || '')
                      .replace(/\{\{\s*business_name\s*\}\}|\{\s*business_name\s*\}/gi, currentBusiness?.name || '')
                  );
                }
              }}
              aria-label={L('Choose WhatsApp template', 'Choisir un modèle WhatsApp', 'اختر قالب واتساب')}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--line)] bg-[var(--card)] text-xs text-[var(--ink)]"
            >
              <option value="">{L('Current message', 'Message actuel', 'الرسالة الحالية')}</option>
              {waTemplates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          )}

          <textarea
            rows={3}
            value={messageDraft}
            onChange={(e) => setMessageDraft(e.target.value)}
            dir={isAr ? 'rtl' : 'ltr'}
            className="w-full p-2.5 rounded-xl border border-[var(--line)] bg-[var(--card)] text-xs text-[var(--ink)]"
          />

          <div className="flex items-center justify-between text-[11px] text-[var(--muted)]">
            <span>{messageDraft.length} chars</span>
            <button
              type="button"
              onClick={() => setNotOnWaOpen((v) => !v)}
              className="underline hover:text-[var(--ink)] cursor-pointer"
            >
              {L('Not on WhatsApp?', 'Pas sur WhatsApp ?', 'غير مسجل في واتساب؟')}
            </button>
          </div>

          {!isLikelyMobileDevice() && (
            <div className="text-[11px] text-[var(--muted)] flex items-center gap-1.5">
              <Monitor size={14} aria-hidden="true" className="shrink-0" />
              <span>
                {L(
                  'Desktop opens WhatsApp Web in a new tab (link your phone once if prompted).',
                  'Sur ordinateur, WhatsApp Web s’ouvre dans un onglet (liez votre téléphone la première fois).',
                  'على الكمبيوتر يفتح واتساب ويب في علامة تبويب جديدة.'
                )}
              </span>
            </div>
          )}

          {notOnWaOpen && (
            <div className="p-2.5 rounded-xl bg-[var(--panel)] border border-[var(--line)] text-xs space-y-2">
              <p className="text-[var(--muted)]">
                {L(
                  'If this client does not use WhatsApp, send an email instead.',
                  'Si ce client n’utilise pas WhatsApp, envoyez-lui un e-mail.',
                  'إذا لم يكن العميل يستخدم واتساب، يمكنك مراسلته بالبريد الإلكتروني.'
                )}
              </p>
              {onOpenEmailFallback && (
                <button
                  type="button"
                  onClick={() => {
                    setPopoverOpen(false);
                    onOpenEmailFallback();
                  }}
                  className="min-h-[44px] w-full px-3 rounded-xl bg-[var(--card)] border border-[var(--line)] font-semibold inline-flex items-center justify-center gap-2 hover:bg-[var(--hover)] cursor-pointer"
                >
                  <Mail size={16} aria-hidden="true" />
                  <span>{L('Switch to Email', 'Envoyer par e-mail', 'التحويل إلى البريد الإلكتروني')}</span>
                </button>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setPopoverOpen(false)}
              className="min-h-[44px] px-3 rounded-xl bg-[var(--panel)] text-xs font-semibold text-[var(--ink)] cursor-pointer"
            >
              {L('Cancel', 'Annuler', 'إلغاء')}
            </button>
            <button
              type="button"
              disabled={hasConsentIssue && !consentAck}
              onClick={() => void launchWhatsApp()}
              className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <MessageCircle size={16} aria-hidden="true" />
              <span>{primaryLabel}</span>
            </button>
          </div>
        </div>
      )}

      {/* Pop-up blocked visible fallback link */}
      {popupBlockedUrl && (
        <div
          aria-live="polite"
          className="p-3 rounded-xl border border-amber-500/40 bg-amber-500/10 text-xs space-y-1.5"
        >
          <div className="font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
            <AlertTriangle size={15} aria-hidden="true" />
            <span>
              {L(
                'Pop-up was blocked. Use this direct link:',
                'Fenêtre bloquée par le navigateur. Utilisez ce lien direct :',
                'تم حظر النافذة المنبثقة. استخدم الرابط المباشر:'
              )}
            </span>
          </div>
          <a
            href={popupBlockedUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              setAwaitingConfirm(false);
              setAwaitingReturn(true);
            }}
            className="min-h-[44px] px-3 rounded-xl bg-emerald-600 text-white font-semibold inline-flex items-center gap-2"
          >
            <ExternalLink size={15} aria-hidden="true" />
            <span>{L('Open WhatsApp link', 'Ouvrir le lien WhatsApp', 'فتح رابط واتساب')}</span>
          </a>
        </div>
      )}

      {/* Return confirmation banner: "Did you send it?" */}
      {awaitingConfirm && (
        <div
          aria-live="polite"
          role="status"
          className="p-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 space-y-2 text-xs"
        >
          <div className="font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
            <MessageCircle size={16} aria-hidden="true" />
            <span>{L('Did you send it?', 'L’avez-vous envoyé ?', 'هل قمت بإرسالها؟')}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => triggerMarkSent(true)}
              className="min-h-[44px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 size={15} aria-hidden="true" />
              <span>{L('Yes, sent', 'Oui, envoyé', 'نعم، تم الإرسال')}</span>
            </button>
            <button
              type="button"
              onClick={() => triggerMarkSent(false)}
              className="min-h-[44px] px-3.5 rounded-xl bg-[var(--card)] border border-[var(--line)] text-[var(--ink)] font-semibold cursor-pointer"
            >
              {L('Not yet', 'Pas encore', 'ليس بعد')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
