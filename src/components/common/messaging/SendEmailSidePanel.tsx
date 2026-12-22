import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  FileText,
  Loader2,
  Mail,
  QrCode,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import {
  selectCurrentBusinessConfigFromState,
  selectCurrentBusinessFromState,
  selectCurrentCrmMessageTemplatesFromState,
  selectCurrentUserFromState,
  shallowEqualObjects,
  useAtriumActions,
  useAtriumSelector,
} from '../../../services/store';
import type { CrmParty } from '../../../types/index';
import type { CardRenderInput } from '../../../lib/cards';
import { generateCardPrintPdfBlob } from '../../../lib/cards/cardExporter';
import {
  EMAIL_ERROR_MESSAGES,
  resolveEmailLanguage,
} from '../../../utils/emailErrorMessages';
import { resolveCrmText } from '../../../utils/crmPartyEngine';
import { AtriumButton } from '../../ui/AtriumButton';
import { ModalMorphProvider, notifyModalValidationError } from '@/atrium/core';
import { authenticatedFetch, parseJsonSafe } from '../../../lib/supabase/authenticatedFetch';

export interface EmailAvailabilityInfo {
  connected: boolean;
  needsAttention: boolean;
  status: 'not_connected' | 'connected' | 'needs_attention' | 'disconnected';
  sentTodayCount: number;
  dailyLimit: number;
  senderName: string;
  senderEmail: string;
}

export interface SendEmailSidePanelProps {
  isOpen: boolean;
  onClose: () => void;
  party?: CrmParty | null;
  recipientEmail?: string;
  recipientName?: string;
  businessId?: string;
  branchId?: string | null;
  initialSubject?: string;
  initialBody?: string;
  initialAmount?: string;
  initialDueDate?: string;
  cardToken?: string | null;
  cardCodeText?: string | null;
  cardRenderInputs?: { front: CardRenderInput; back: CardRenderInput } | null;
  onSavePartyEmail?: (email: string) => void;
  onSentSuccess?: () => void;
}

const MAX_PDF_ATTACHMENT_BYTES = 20 * 1024 * 1024;
const EMAIL_COOLDOWN_SECONDS = 60;

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to encode PDF attachment'));
    reader.readAsDataURL(blob);
  });
}

function replaceEmailPlaceholders(
  raw: string,
  vars: {
    client_name: string;
    amount: string;
    due_date: string;
    card_link: string;
    business_name: string;
  }
): string {
  return (raw || '')
    .replace(/\{\{\s*(client_name|name)\s*\}\}|\{\s*(client_name|name)\s*\}/gi, vars.client_name || '')
    .replace(/\{\{\s*amount\s*\}\}|\{\s*amount\s*\}/gi, vars.amount || '')
    .replace(/\{\{\s*due_date\s*\}\}|\{\s*due_date\s*\}/gi, vars.due_date || '')
    .replace(/\{\{\s*card_link\s*\}\}|\{\s*card_link\s*\}/gi, vars.card_link || '')
    .replace(/\{\{\s*business_name\s*\}\}|\{\s*business_name\s*\}/gi, vars.business_name || '');
}

export const SendEmailSidePanel: React.FC<SendEmailSidePanelProps> = ({
  isOpen,
  onClose,
  party,
  recipientEmail,
  recipientName,
  businessId,
  branchId,
  initialSubject,
  initialBody,
  initialAmount = '',
  initialDueDate = '',
  cardToken,
  cardCodeText,
  cardRenderInputs,
  onSavePartyEmail,
  onSentSuccess,
}) => {
  const {
    language,
    currentBusiness,
    currentBranchId,
    currentUser,
    templates,
  } = useAtriumSelector(
    (s) => ({
      language: s.language,
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBranchId: s.currentBranchId,
      currentUser: selectCurrentUserFromState(s),
      templates: selectCurrentCrmMessageTemplatesFromState(s),
      config: selectCurrentBusinessConfigFromState(s),
    }),
    shallowEqualObjects
  );

  const {
    getApiAuthHeaders,
    logCrmCommunicationEvent,
    trackFunnelEventClient,
    isCurrentSessionOwner,
    canCurrentUserSendEmail,
    openSettingsTab,
    upsertCrmParty,
    showToast,
  } = useAtriumActions();

  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = useCallback(
    (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr),
    [isAr, isEn]
  );

  const targetBusinessId = businessId || currentBusiness?.id || 'default';
  const targetBranchId = branchId !== undefined ? branchId : currentBranchId || null;
  const resolvedName = party?.displayName || recipientName || L('Client', 'Client', 'العميل');
  const resolvedInitialEmail = party?.email || recipientEmail || '';
  const cardLinkUrl = useMemo(() => {
    if (!cardToken) return '';
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : '';
    return `${origin}/c/${encodeURIComponent(cardToken)}`;
  }, [cardToken]);

  const [availability, setAvailability] = useState<EmailAvailabilityInfo | null>(null);
  const [loadingAvailability, setLoadingAvailability] = useState(false);

  const [toEmail, setToEmail] = useState(resolvedInitialEmail);
  const [subject, setSubject] = useState(initialSubject || '');
  const [bodyText, setBodyText] = useState(initialBody || '');
  const [amountVar, setAmountVar] = useState(initialAmount);
  const [dueDateVar, setDueDateVar] = useState(initialDueDate);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [includeCardShare, setIncludeCardShare] = useState(Boolean(cardToken));
  const [attachCardPdf, setAttachCardPdf] = useState(Boolean(cardToken && cardRenderInputs));
  const [consentOverrideAck, setConsentOverrideAck] = useState(false);

  const [sending, setSending] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    tone: 'success' | 'error';
    text: string;
    canRetry?: boolean;
  } | null>(null);
  const [cooldownSec, setCooldownSec] = useState(0);

  const editorRef = useRef<HTMLTextAreaElement | null>(null);
  const isOwner = isCurrentSessionOwner();
  const canSendByRbac = canCurrentUserSendEmail();

  const emailTemplates = useMemo(
    () =>
      templates.filter(
        (tpl) => !tpl.deletedAt && (tpl.channel === 'email' || tpl.channel === 'whatsapp')
      ),
    [templates]
  );

  // Refresh form values when opening for a new subject
  useEffect(() => {
    if (!isOpen) return;
    setToEmail(party?.email || recipientEmail || '');
    setSubject(
      initialSubject ||
        L(
          `Message from ${currentBusiness?.name || 'our team'}`,
          `Message de ${currentBusiness?.name || 'notre équipe'}`,
          `رسالة من ${currentBusiness?.name || 'فريقنا'}`
        )
    );
    setBodyText(
      initialBody ||
        L(
          `Hello {client_name},\n\nThank you for your trust.`,
          `Bonjour {client_name},\n\nMerci pour votre confiance.`,
          `مرحباً {client_name}،\n\nشكراً لثقتكم بنا.`
        )
    );
    setAmountVar(initialAmount);
    setDueDateVar(initialDueDate);
    setIncludeCardShare(Boolean(cardToken));
    setAttachCardPdf(Boolean(cardToken && cardRenderInputs));
    setConsentOverrideAck(false);
    setStatusMessage(null);
  }, [
    isOpen,
    party?.id,
    party?.email,
    recipientEmail,
    initialSubject,
    initialBody,
    initialAmount,
    initialDueDate,
    cardToken,
  ]);

  // Fetch safe connection availability
  const loadAvailability = useCallback(async () => {
    setLoadingAvailability(true);
    try {
      const headers = await getApiAuthHeaders();
      const qs = new URLSearchParams({ businessId: targetBusinessId });
      if (targetBranchId) qs.set('branchId', targetBranchId);
      const res = await authenticatedFetch(`/api/email/availability?${qs.toString()}`, { headers });
      const data = (await parseJsonSafe<any>(res)).data;
      if (res.ok && data) {
        setAvailability({
          connected: Boolean(data.connected),
          needsAttention: Boolean(data.needsAttention),
          status: data.status || 'not_connected',
          sentTodayCount: Number(data.sentTodayCount || 0),
          dailyLimit: Number(data.dailyLimit || 300),
          senderName: String(data.senderName || ''),
          senderEmail: String(data.senderEmail || ''),
        });
      }
    } catch {
      // Leave null to show gentle offline/unknown state without exposing errors
    } finally {
      setLoadingAvailability(false);
    }
  }, [getApiAuthHeaders, targetBusinessId, targetBranchId]);

  useEffect(() => {
    if (!isOpen) return;
    void loadAvailability();
  }, [isOpen, loadAvailability]);

  // Cooldown timer for resend button
  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = window.setTimeout(() => setCooldownSec((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldownSec]);

  // Esc key closes panel
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const placeholderVars = useMemo(
    () => ({
      client_name: resolvedName,
      amount: amountVar || '—',
      due_date: dueDateVar || '—',
      card_link: cardLinkUrl || '',
      business_name: currentBusiness?.name || 'Atrium',
    }),
    [resolvedName, amountVar, dueDateVar, cardLinkUrl, currentBusiness?.name]
  );

  const renderedSubject = useMemo(
    () => replaceEmailPlaceholders(subject, placeholderVars),
    [subject, placeholderVars]
  );

  const renderedBody = useMemo(
    () => replaceEmailPlaceholders(bodyText, placeholderVars),
    [bodyText, placeholderVars]
  );

  const handleTemplateSelect = (tplId: string) => {
    setSelectedTemplateId(tplId);
    const found = emailTemplates.find((t) => t.id === tplId);
    if (!found) return;
    const langKey: 'en' | 'fr' | 'ar' = isAr ? 'ar' : isEn ? 'en' : 'fr';
    const nextBody = resolveCrmText(found, langKey);
    const nextSubject =
      (langKey === 'ar'
        ? found.subjectAr
        : langKey === 'en'
        ? found.subjectEn
        : found.subjectFr) ||
      found.name ||
      subject;
    setSubject(nextSubject);
    setBodyText(nextBody);
  };

  const insertPlaceholder = (token: string) => {
    const el = editorRef.current;
    if (!el) {
      setBodyText((prev) => `${prev}${prev.endsWith(' ') || !prev ? '' : ' '}${token}`);
      return;
    }
    const start = el.selectionStart ?? bodyText.length;
    const end = el.selectionEnd ?? bodyText.length;
    const next = `${bodyText.slice(0, start)}${token}${bodyText.slice(end)}`;
    setBodyText(next);
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const hasConsentIssue = Boolean(
    party && (party.optOutAll || !party.consentEmail)
  );
  const blockedByOptOut = Boolean(party?.optOutAll);
  const unconsentedNeedsAck = Boolean(party && !party.optOutAll && !party.consentEmail && !consentOverrideAck);

  const handleDispatchEmail = async (opts: { isTestToSelf: boolean }) => {
    const targetEmail = opts.isTestToSelf
      ? currentUser?.email || availability?.senderEmail || toEmail.trim()
      : toEmail.trim();

    if (!targetEmail || !targetEmail.includes('@')) {
      setStatusMessage({
        tone: 'error',
        text: L(
          'Enter a valid recipient email address.',
          'Saisissez une adresse e-mail valide.',
          'أدخل بريداً إلكترونياً صحيحاً.'
        ),
      });
      return;
    }

    if (!opts.isTestToSelf && party && !party.email && targetEmail) {
      upsertCrmParty({
        id: party.id,
        displayName: party.displayName,
        email: targetEmail,
      });
      onSavePartyEmail?.(targetEmail);
    }

    if (opts.isTestToSelf) setSendingTest(true);
    else setSending(true);
    setStatusMessage(null);

    try {
      let cardPdfBase64: string | null = null;
      let cardPdfFilename: string | null = null;

      if (includeCardShare && attachCardPdf && cardRenderInputs) {
        const pdfBlob = await generateCardPrintPdfBlob(
          cardRenderInputs.front,
          cardRenderInputs.back,
          { dpi: 300, withBleed: false }
        );
        if (pdfBlob.size > MAX_PDF_ATTACHMENT_BYTES) {
          setStatusMessage({
            tone: 'error',
            text: EMAIL_ERROR_MESSAGES.attachment_too_large[resolveEmailLanguage(language)],
          });
          return;
        }
        cardPdfBase64 = await blobToBase64(pdfBlob);
        cardPdfFilename = `card-${(cardCodeText || 'pass').replace(/[^a-zA-Z0-9_-]/g, '')}.pdf`;
      }

      const headers = await getApiAuthHeaders();
      const res = await authenticatedFetch('/api/email/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...headers,
        },
        body: JSON.stringify({
          businessId: targetBusinessId,
          branchId: targetBranchId,
          partyId: party?.id || null,
          templateKey:
            emailTemplates.find((t) => t.id === selectedTemplateId)?.code ||
            selectedTemplateId ||
            null,
          businessName: currentBusiness?.name || 'Atrium',
          toEmail: targetEmail,
          toName: opts.isTestToSelf ? currentUser?.fullName || availability?.senderName || 'Test' : resolvedName,
          subject: renderedSubject || L('Notification', 'Notification', 'إشعار'),
          bodyText: renderedBody,
          isTestToSelf: opts.isTestToSelf,
          isAutomatedReminder: false,
          cardToken: includeCardShare && cardToken ? cardToken : null,
          cardCodeText: includeCardShare && cardCodeText ? cardCodeText : null,
          cardPdfBase64,
          cardPdfFilename,
          locale: isAr ? 'ar' : isEn ? 'en' : 'fr',
        }),
      });

      const data = (await parseJsonSafe<any>(res)).data;
      if (res.ok && data?.ok) {
        if (!opts.isTestToSelf && party) {
          logCrmCommunicationEvent({
            partyId: party.id,
            channel: 'email',
            status: 'sent',
            recipientAddress: targetEmail,
            subject: renderedSubject,
            body: renderedBody,
            templateId: selectedTemplateId || undefined,
            providerName: 'brevo',
            providerMessageId: data.providerMessageId,
          });
        }
        void trackFunnelEventClient('first_email_sent', {
          businessId: targetBusinessId,
          isTestToSelf: opts.isTestToSelf,
        });
        setCooldownSec(EMAIL_COOLDOWN_SECONDS);
        setStatusMessage({
          tone: 'success',
          text: opts.isTestToSelf
            ? L(
                `Test email sent to ${targetEmail}`,
                `E-mail test envoyé à ${targetEmail}`,
                `تم إرسال البريد التجريبي إلى ${targetEmail}`
              )
            : L(
                `Email sent to ${targetEmail}`,
                `E-mail envoyé à ${targetEmail}`,
                `تم إرسال البريد إلى ${targetEmail}`
              ),
        });
        void loadAvailability();
        if (!opts.isTestToSelf) onSentSuccess?.();
        showToast({
          type: 'success',
          title: L('Email sent', 'E-mail envoyé', 'تم إرسال البريد'),
          message: targetEmail,
        });
      } else {
        if (res.status === 429 && typeof data?.retryAfterSec === 'number' && data.retryAfterSec > 0) {
          setCooldownSec(Math.ceil(data.retryAfterSec));
        }
        const errCode = (data?.errorCode || 'network_error') as keyof typeof EMAIL_ERROR_MESSAGES;
        const langKey = resolveEmailLanguage(language);
        const friendly =
          EMAIL_ERROR_MESSAGES[errCode]?.[langKey] ||
          EMAIL_ERROR_MESSAGES.network_error[langKey];

        if (!opts.isTestToSelf && party) {
          logCrmCommunicationEvent({
            partyId: party.id,
            channel: 'email',
            status: 'failed',
            recipientAddress: targetEmail,
            subject: renderedSubject,
            body: renderedBody,
            templateId: selectedTemplateId || undefined,
            providerName: 'brevo',
            errorCode: String(errCode),
            errorMessage: friendly,
          });
        }
        notifyModalValidationError();
        setStatusMessage({
          tone: 'error',
          text: friendly,
          canRetry: true,
        });
      }
    } catch {
      notifyModalValidationError();
      const langKey = resolveEmailLanguage(language);
      const friendly = EMAIL_ERROR_MESSAGES.network_error[langKey];
      setStatusMessage({
        tone: 'error',
        text: friendly,
        canRetry: true,
      });
    } finally {
      setSending(false);
      setSendingTest(false);
    }
  };

  const panelRef = useRef<HTMLDivElement | null>(null);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[140] flex justify-end bg-black/58"
      dir={isAr ? 'rtl' : 'ltr'}
      role="dialog"
      aria-modal="true"
      aria-label={L('Send email', 'Envoyer un e-mail', 'إرسال بريد إلكتروني')}
    >
      <div
        ref={panelRef}
        className="w-full max-w-[560px] h-full bg-[var(--atr-pop)] text-[var(--ink)] border-s border-[var(--line)] shadow-2xl flex flex-col overflow-hidden"
      >
        <ModalMorphProvider isOpen={isOpen} dialogRef={panelRef} onReleaseCloseHold={() => {}}>
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 bg-[var(--hero)] text-[var(--hero-t)] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Mail size={20} strokeWidth={2} aria-hidden="true" className="shrink-0 text-[var(--pri)]" />
            <div className="min-w-0">
              <h2 className="t-label font-semibold truncate">
                {L('Send email', 'Envoyer un e-mail', 'إرسال بريد إلكتروني')}
              </h2>
              <p className="text-xs text-[var(--hero-m)] truncate">{resolvedName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={L('Close', 'Fermer', 'إغلاق')}
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[var(--hero-t)]/80 hover:text-[var(--hero-t)] hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[var(--pri)] cursor-pointer"
          >
            <X size={20} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {loadingAvailability ? (
            <div className="flex items-center gap-2 p-4 rounded-xl bg-[var(--panel)] text-sm text-[var(--muted)]">
              <Loader2 size={18} className="animate-spin shrink-0" aria-hidden="true" />
              <span>{L('Checking email connection…', 'Vérification de la connexion e-mail…', 'جاري التحقق من اتصال البريد…')}</span>
            </div>
          ) : !canSendByRbac ? (
            <div className="p-4 rounded-xl border border-amber-500/40 bg-amber-500/10 space-y-2">
              <div className="flex items-center gap-2 font-semibold text-sm text-amber-800 dark:text-amber-300">
                <ShieldAlert size={20} aria-hidden="true" className="shrink-0" />
                <span>{L('Email sending restricted', 'Envoi d’e-mail restreint', 'إرسال البريد مقيد')}</span>
              </div>
              <p className="text-xs text-[var(--muted)]">
                {L(
                  'Your current role does not have permission to send client emails. Ask the business owner to enable "Send client emails" in Settings → Roles & Access.',
                  'Votre rôle actuel ne dispose pas du droit d’envoi d’e-mails. Demandez au propriétaire de l’activer dans Paramètres → Rôles & Accès.',
                  'دورك الحالي لا يملك صلاحية إرسال رسائل البريد الإلكتروني للعملاء.'
                )}
              </p>
            </div>
          ) : availability && !availability.connected ? (
            <div className="p-4 rounded-xl border border-amber-500/40 bg-amber-500/10 space-y-3">
              <div className="flex items-center gap-2 font-semibold text-sm text-amber-800 dark:text-amber-300">
                <AlertTriangle size={20} aria-hidden="true" className="shrink-0" />
                <span>
                  {availability.needsAttention
                    ? L('Reconnect your email to send this', 'Reconnectez votre e-mail pour envoyer', 'أعد ربط بريدك الإلكتروني للإرسال')
                    : isOwner
                    ? L('Connect your email to send this', 'Connectez votre e-mail pour envoyer ceci', 'اربط بريدك الإلكتروني لإرسال هذه الرسالة')
                    : L('Email is not connected', 'E-mail non connecté', 'البريد غير متصل')}
                </span>
              </div>
              <p className="text-xs text-[var(--muted)]">
                {isOwner
                  ? L(
                      'Connect your free Brevo account (up to 300 emails/day from your own address) to send emails directly to clients.',
                      'Connectez votre compte Brevo gratuit (jusqu’à 300 e-mails/jour depuis votre propre adresse) pour écrire directement aux clients.',
                      'اربط حساب Brevo المجاني (حتى 300 رسالة يومياً من عنوانك) لمراسلة العملاء مباشرة.'
                    )
                  : L(
                      'Ask the owner to connect email in Settings → Integrations → Email.',
                      'Demandez au propriétaire de connecter l’e-mail dans Paramètres → Intégrations → E-mail.',
                      'اطلب من المالك ربط البريد الإلكتروني من الإعدادات → التكاملات.'
                    )}
              </p>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    openSettingsTab('integrations', 'brevo_email');
                  }}
                  className="min-h-[44px] px-4 rounded-xl bg-[var(--pri)] text-[var(--on-pri)] font-semibold text-sm inline-flex items-center gap-2 hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pri)] cursor-pointer"
                >
                  <Mail size={18} aria-hidden="true" />
                  <span>{L('Connect now', 'Connecter maintenant', 'ربط الآن')}</span>
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Sender & Quota Badge */}
              {availability && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--panel)] border border-[var(--line)] text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ok-fg)]">
                    <CheckCircle2 size={16} aria-hidden="true" />
                    {availability.senderName} &lt;{availability.senderEmail}&gt;
                  </span>
                  <span className="tabular-nums text-[var(--muted)] font-semibold">
                    {L(
                      `Sent today: ${availability.sentTodayCount} / ${availability.dailyLimit}`,
                      `Envoyés aujourd’hui : ${availability.sentTodayCount} / ${availability.dailyLimit}`,
                      `المرسل اليوم: ${availability.sentTodayCount} / ${availability.dailyLimit}`
                    )}
                  </span>
                </div>
              )}

              {/* Consent Warning */}
              {hasConsentIssue && (
                <div
                  role="alert"
                  className="p-3 rounded-xl border border-amber-500/40 bg-amber-500/10 space-y-2 text-xs"
                >
                  <div className="flex items-center gap-2 font-semibold text-amber-800 dark:text-amber-300">
                    <AlertTriangle size={18} aria-hidden="true" className="shrink-0" />
                    <span>
                      {blockedByOptOut
                        ? L(
                            'Client opted out of marketing communications.',
                            'Ce client a activé le blocage Opt-out.',
                            'قام هذا العميل بإيقاف استقبال الرسائل.'
                          )
                        : L(
                            'Client has not ticked "OK to contact by WhatsApp/email".',
                            'Le client n’a pas encore donné son accord WhatsApp / E-mail.',
                            'لم يوافق العميل بعد على التواصل عبر واتساب / البريد.'
                          )}
                    </span>
                  </div>
                  {!blockedByOptOut && (
                    <label className="inline-flex items-center gap-2 cursor-pointer text-[var(--ink)] font-medium">
                      <input
                        type="checkbox"
                        checked={consentOverrideAck}
                        onChange={(e) => setConsentOverrideAck(e.target.checked)}
                        className="w-4 h-4 accent-[var(--pri)]"
                      />
                      <span>
                        {L(
                          'Confirm transactional / requested message anyway',
                          'Confirmer l’envoi transactionnel / demandé',
                          'تأكيد إرسال رسالة إجرائية أو مطلوبة'
                        )}
                      </span>
                    </label>
                  )}
                </div>
              )}

              {/* To field */}
              <div className="space-y-1">
                <label htmlFor="send-email-to" className="block text-xs font-semibold text-[var(--muted)]">
                  {L('To', 'Destinataire', 'إلى')}
                </label>
                <input
                  id="send-email-to"
                  type="email"
                  value={toEmail}
                  onChange={(e) => setToEmail(e.target.value)}
                  placeholder="client@entreprise.dz"
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--line)] bg-[var(--card)] text-sm text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-[var(--pri)]"
                />
              </div>

              {/* Template picker */}
              {emailTemplates.length > 0 && (
                <div className="space-y-1">
                  <label htmlFor="send-email-tpl" className="block text-xs font-semibold text-[var(--muted)]">
                    {L('Template', 'Modèle', 'القالب')}
                  </label>
                  <select
                    id="send-email-tpl"
                    value={selectedTemplateId}
                    onChange={(e) => handleTemplateSelect(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--line)] bg-[var(--card)] text-sm text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-[var(--pri)]"
                  >
                    <option value="">{L('Custom message', 'Message personnalisé', 'رسالة مخصصة')}</option>
                    {emailTemplates.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Subject */}
              <div className="space-y-1">
                <label htmlFor="send-email-subject" className="block text-xs font-semibold text-[var(--muted)]">
                  {L('Subject', 'Objet', 'الموضوع')}
                </label>
                <input
                  id="send-email-subject"
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--line)] bg-[var(--card)] text-sm text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-[var(--pri)]"
                />
              </div>

              {/* Placeholder chips & variables */}
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label htmlFor="send-email-amount" className="block text-[11px] font-medium text-[var(--muted)]">
                    {'{amount}'}
                  </label>
                  <input
                    id="send-email-amount"
                    type="text"
                    value={amountVar}
                    onChange={(e) => setAmountVar(e.target.value)}
                    placeholder="12 500 DA"
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--line)] bg-[var(--card)] text-xs text-[var(--ink)]"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="send-email-due" className="block text-[11px] font-medium text-[var(--muted)]">
                    {'{due_date}'}
                  </label>
                  <input
                    id="send-email-due"
                    type="text"
                    value={dueDateVar}
                    onChange={(e) => setDueDateVar(e.target.value)}
                    placeholder="2026-12-31"
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--line)] bg-[var(--card)] text-xs text-[var(--ink)]"
                  />
                </div>
              </div>

              {/* Message editor */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <label htmlFor="send-email-body" className="text-xs font-semibold text-[var(--muted)]">
                    {L('Message', 'Message', 'نص الرسالة')}
                  </label>
                  <div className="flex flex-wrap gap-1">
                    {(['{client_name}', '{amount}', '{due_date}', '{card_link}'] as const).map(
                      (ph) => (
                        <button
                          key={ph}
                          type="button"
                          onClick={() => insertPlaceholder(ph)}
                          className="min-h-[32px] px-2 rounded-lg bg-[var(--panel)] border border-[var(--line)] text-[11px] font-mono text-[var(--ink)] hover:bg-[var(--hover)] focus-visible:outline-2 focus-visible:outline-[var(--pri)] cursor-pointer"
                        >
                          +{ph}
                        </button>
                      )
                    )}
                  </div>
                </div>
                <textarea
                  ref={editorRef}
                  id="send-email-body"
                  rows={5}
                  value={bodyText}
                  onChange={(e) => setBodyText(e.target.value)}
                  className="w-full p-3 rounded-xl border border-[var(--line)] bg-[var(--card)] text-sm text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-[var(--pri)]"
                />
              </div>

              {/* Optional QR Card + PDF Share */}
              {cardToken && (
                <div className="p-3 rounded-xl border border-[var(--line)] bg-[var(--panel)] space-y-2">
                  <label className="flex items-center justify-between gap-2 cursor-pointer text-xs font-semibold">
                    <span className="inline-flex items-center gap-2">
                      <QrCode size={18} aria-hidden="true" className="text-[var(--pri)] shrink-0" />
                      <span>
                        {L(
                          'Include hosted QR card & "Open your card" link',
                          'Inclure la carte QR hébergée & lien « Ouvrir ma carte »',
                          'تضمين بطاقة QR ورابط «فتح البطاقة»'
                        )}
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      checked={includeCardShare}
                      onChange={(e) => setIncludeCardShare(e.target.checked)}
                      className="w-4 h-4 accent-[var(--pri)]"
                    />
                  </label>
                  {includeCardShare && cardRenderInputs && (
                    <label className="flex items-center justify-between gap-2 cursor-pointer text-xs text-[var(--muted)] pt-1 border-t border-[var(--line)]">
                      <span className="inline-flex items-center gap-2">
                        <FileText size={16} aria-hidden="true" className="shrink-0" />
                        <span>
                          {L(
                            'Attach printable CR80 card PDF (under 20 MB)',
                            'Joindre la carte PDF imprimable (< 20 Mo)',
                            'إرفاق بطاقة PDF للطباعة (أقل من 20 ميجابايت)'
                          )}
                        </span>
                      </span>
                      <input
                        type="checkbox"
                        checked={attachCardPdf}
                        onChange={(e) => setAttachCardPdf(e.target.checked)}
                        className="w-4 h-4 accent-[var(--pri)]"
                      />
                    </label>
                  )}
                </div>
              )}

              {/* Live Preview */}
              <div className="p-3.5 rounded-xl border border-[var(--line)] bg-[var(--panel)] space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
                  <Sparkles size={14} aria-hidden="true" />
                  <span>{L('Live email preview', 'Aperçu en direct', 'معاينة حية للبريد')}</span>
                </div>
                <div className="text-xs font-semibold text-[var(--ink)]">
                  {renderedSubject || '—'}
                </div>
                <div className="text-xs text-[var(--ink)] whitespace-pre-wrap leading-relaxed bg-[var(--card)] p-3 rounded-lg border border-[var(--line)]">
                  {renderedBody}
                  {includeCardShare && cardToken && (
                    <div className="mt-3 pt-3 border-t border-[var(--line)] flex flex-col items-center gap-1.5 text-center">
                      <div className="p-2 bg-white rounded-lg border border-stone-200 inline-block">
                        <img
                          src={`/c/${encodeURIComponent(cardToken)}/qr.png`}
                          width={112}
                          height={112}
                          alt={L('Client QR pass', 'QR carte client', 'رمز QR للبطاقة')}
                          className="w-28 h-28 object-contain"
                        />
                      </div>
                      {cardCodeText && (
                        <div className="text-[11px] font-mono text-[var(--muted)]">
                          {cardCodeText}
                        </div>
                      )}
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-stone-900 text-white text-[11px] font-semibold">
                        <CreditCard size={13} aria-hidden="true" />
                        {L('Open your card', 'Ouvrir votre carte', 'افتح بطاقتك')}
                        <ExternalLink size={11} aria-hidden="true" />
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {/* Status Message (aria-live) */}
          <div aria-live="polite">
            {statusMessage && (
              <div
                className={`p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                  statusMessage.tone === 'success'
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                    : 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                }`}
              >
                <span className="inline-flex items-center gap-2 font-medium">
                  {statusMessage.tone === 'success' ? (
                    <CheckCircle2 size={18} aria-hidden="true" className="shrink-0" />
                  ) : (
                    <AlertTriangle size={18} aria-hidden="true" className="shrink-0" />
                  )}
                  <span>{statusMessage.text}</span>
                </span>
                {statusMessage.canRetry && (
                  <button
                    type="button"
                    disabled={sending || cooldownSec > 0}
                    onClick={() => void handleDispatchEmail({ isTestToSelf: false })}
                    className="min-h-[44px] px-3 rounded-lg bg-[var(--card)] border border-[var(--line)] text-[var(--ink)] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw size={15} aria-hidden="true" />
                    <span>{L('Retry', 'Réessayer', 'إعادة المحاولة')}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        {canSendByRbac && availability?.connected && (
          <div className="px-4 sm:px-5 py-3.5 border-t border-[var(--line)] bg-[var(--panel)] flex flex-wrap items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              disabled={sendingTest || sending}
              onClick={() => void handleDispatchEmail({ isTestToSelf: true })}
              className="min-h-[44px] px-3.5 rounded-xl bg-[var(--card)] border border-[var(--line)] text-[var(--ink)] text-xs font-semibold inline-flex items-center gap-2 hover:bg-[var(--hover)] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[var(--pri)] cursor-pointer"
            >
              {sendingTest ? (
                <Loader2 size={16} className="animate-spin" aria-hidden="true" />
              ) : (
                <Mail size={16} aria-hidden="true" />
              )}
              <span>{L('Send test to me', 'M’envoyer un test', 'إرسال تجربة لي')}</span>
            </button>

            <AtriumButton
              type="button"
              variant="primary"
              size="md"
              morph="stay"
              loading={sending}
              disabled={sending || sendingTest || cooldownSec > 0 || blockedByOptOut || unconsentedNeedsAck}
              onClick={() => void handleDispatchEmail({ isTestToSelf: false })}
              icon={<Send size={16} aria-hidden="true" />}
              className="px-5"
            >
              {cooldownSec > 0
                ? L(`Wait ${cooldownSec}s`, `Patientez ${cooldownSec}s`, `انتظر ${cooldownSec}ث`)
                : L('Send now', 'Envoyer maintenant', 'إرسال الآن')}
            </AtriumButton>
          </div>
        )}
        </ModalMorphProvider>
      </div>
    </div>
  );
};
