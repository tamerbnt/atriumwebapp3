import React, { useEffect, useState } from 'react';
import {
  Copy,
  Check,
  Printer,
  Share2,
  X,
  MessageSquare,
  Download,
  FileCode2,
  Mail,
  Link2,
} from 'lucide-react';
import { AtriumButton } from '../ui/AtriumButton';
import { IsoQrSvg } from '../common/autoid/AutoIdSvg';
import { downloadBlobFile } from '../../utils/autoIdEngine';
import { normalizePhoneNumber } from '../../utils/phoneNumber';
import { SendEmailSidePanel } from '../common/messaging/SendEmailSidePanel';
import { useAtriumActions, useAtriumSelector } from '../../services/store';

export interface ShareArtifactModalProps {
  isOpen: boolean;
  onClose: () => void;
  language?: 'fr' | 'en' | 'ar';
  title: string;
  subtitle?: string;
  shareText: string;
  verifyUrl?: string;
  qrValue?: string;
  cardToken?: string | null;
  cardCodeText?: string | null;
  pngBlobFactory?: () => Promise<Blob>;
  svgMarkup?: string;
  filenameBase?: string;
  recipientPhone?: string;
  recipientEmail?: string;
  partyId?: string | null;
  onOpenPrintPdf?: () => void;
}

export const ShareArtifactModal: React.FC<ShareArtifactModalProps> = ({
  isOpen,
  onClose,
  language = 'fr',
  title,
  subtitle,
  shareText,
  verifyUrl,
  qrValue,
  cardToken,
  cardCodeText,
  pngBlobFactory,
  svgMarkup,
  filenameBase = 'atrium-pass',
  recipientPhone,
  recipientEmail,
  partyId,
  onOpenPrintPdf,
}) => {
  const currentBusinessId = useAtriumSelector((s) => s.currentBusinessId);
  const { logCrmCommunicationEvent, trackFunnelEventClient, showToast } = useAtriumActions();

  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [exportingPng, setExportingPng] = useState(false);
  const [emailPanelOpen, setEmailPanelOpen] = useState(false);
  const [waConfirmPending, setWaConfirmPending] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setEmailPanelOpen(false);
      return;
    }
    setCopied(false);
    setCopiedLink(false);
    setShareNote(null);
    setExportingPng(false);
    setEmailPanelOpen(false);
    setWaConfirmPending(false);
  }, [isOpen]);

  if (!isOpen) return null;

  const isRtl = language === 'ar';
  const isEn = language === 'en';
  const L = (en: string, fr: string, ar: string) => (isRtl ? ar : isEn ? en : fr);
  const combinedShareText = verifyUrl && !shareText.includes(verifyUrl)
    ? `${shareText}\n\n${language === 'ar' ? 'رابط التحقق:' : language === 'fr' ? 'Lien de vérification :' : 'Verification link:'} ${verifyUrl}`
    : shareText;

  const normPhone = normalizePhoneNumber(recipientPhone, 'DZ');
  const cleanWaPhone = normPhone.waDigits || (recipientPhone || '').replace(/[^\d]/g, '');
  const whatsappHref = cleanWaPhone
    ? `https://wa.me/${cleanWaPhone}?text=${encodeURIComponent(combinedShareText)}`
    : `https://wa.me/?text=${encodeURIComponent(combinedShareText)}`;
  const isMobile =
    typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
  const resolvedCardToken =
    cardToken || (verifyUrl && verifyUrl.includes('/c/') ? verifyUrl.split('/c/')[1]?.split(/[?#]/)[0] : null);

  const handleCopy = async () => {
    try {
      await navigator.clipboard?.writeText(combinedShareText);
      setCopied(true);
      setShareNote(null);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setShareNote(
        language === 'ar'
          ? 'تعذر النسخ التلقائي — يرجى تحديد النص ونسخه يدوياً.'
          : language === 'fr'
          ? 'Copie automatique impossible — sélectionnez le texte ci-dessus manuellement.'
          : 'Clipboard access denied — select and copy the summary manually.'
      );
    }
  };

  const handleCopyLink = async () => {
    if (!verifyUrl) return;
    try {
      await navigator.clipboard?.writeText(verifyUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setShareNote(verifyUrl);
    }
  };

  const handleDownloadPng = async () => {
    if (!pngBlobFactory) return;
    setExportingPng(true);
    try {
      const blob = await pngBlobFactory();
      downloadBlobFile(blob, `${filenameBase}.png`);
    } catch {
      setShareNote(
        language === 'ar'
          ? 'تعذر تصدير صورة PNG حالياً.'
          : language === 'fr'
          ? "Impossible d'exporter l'image PNG."
          : 'Unable to export PNG image.'
      );
    } finally {
      setExportingPng(false);
    }
  };

  const handleDownloadSvg = () => {
    if (!svgMarkup) return;
    downloadBlobFile(
      new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' }),
      `${filenameBase}.svg`
    );
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        if (pngBlobFactory && typeof File !== 'undefined') {
          const blob = await pngBlobFactory();
          const file = new File([blob], `${filenameBase}.png`, { type: 'image/png' });
          const navAny = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
          if (!navAny.canShare || navAny.canShare({ files: [file] })) {
            await navigator.share({
              title,
              text: combinedShareText,
              url: verifyUrl,
              files: [file],
            });
            return;
          }
        }
        await navigator.share({ title, text: combinedShareText, url: verifyUrl });
        return;
      } catch {
        // User cancelled or file-share unsupported in iframe
      }
    }
    await handleCopy();
    setShareNote(
      language === 'ar'
        ? 'تم نسخ الملخص للحافظة للمشاركة.'
        : language === 'fr'
        ? 'Résumé copié dans le presse-papiers pour partage.'
        : 'Summary copied to clipboard for sharing.'
    );
  };

  const displayQr = qrValue || verifyUrl;

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center bg-black/62 p-4"
      dir={isRtl ? 'rtl' : 'ltr'}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        data-sq="panel"
        data-sq-border="solid"
        className="w-full max-w-[580px] max-h-[90dvh] bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] shadow-2xl overflow-hidden flex flex-col"
      >
        {/* Pinned Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-[var(--modal-pad,24px)] py-[var(--s4,16px)] border-b border-[var(--atr-divider)]">
          <div className="min-w-0">
            <h2 className="t-dialog text-[var(--ink)] truncate m-0">{title}</h2>
            {subtitle && (
              <p className="t-small text-[var(--muted)] truncate mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={language === 'ar' ? 'إغلاق' : language === 'fr' ? 'Fermer' : 'Close'}
            className="w-[var(--btn-sm-h,32px)] h-[var(--btn-sm-h,32px)] rounded-full flex items-center justify-center text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--ink)] cursor-pointer shrink-0"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="min-h-0 flex-1 overflow-y-auto p-[var(--modal-pad,24px)] flex flex-col gap-[var(--s4,16px)]">
          {/* Artifact Preview & QR */}
          <div className={displayQr ? 'grid grid-cols-1 sm:grid-cols-[1fr_132px] gap-[var(--s3,12px)] items-start' : ''}>
            <div data-sq="card" className="bg-[var(--pod)] border border-[var(--atr-line)] p-[var(--s4,16px)] max-h-52 overflow-y-auto">
              <pre
                className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[var(--ink)] m-0 break-all"
                dir={isRtl ? 'rtl' : 'ltr'}
              >
                {combinedShareText}
              </pre>
            </div>
            {displayQr && (
              <div className="flex flex-col items-center justify-center rounded-xl border border-[var(--atr-line)] bg-white p-2.5 shrink-0">
                <IsoQrSvg value={displayQr} className="w-28 h-28" />
                <span className="text-[10px] font-mono text-stone-600 mt-1">AUTO-ID QR</span>
              </div>
            )}
          </div>

          {shareNote && (
            <p className="text-xs text-[var(--ok-fg)]">{shareNote}</p>
          )}

          {/* Secondary File & Link Utilities */}
          <div className="pt-[var(--s3,12px)] border-t border-[var(--atr-divider)] flex flex-wrap items-center gap-[var(--s2,8px)]">
            <AtriumButton
              variant="secondary"
              size="sm"
              onClick={handleCopy}
              icon={copied ? <Check size={15} strokeWidth={2} aria-hidden="true" /> : <Copy size={15} strokeWidth={2} aria-hidden="true" />}
            >
              {copied
                ? language === 'ar' ? 'تم النسخ' : language === 'fr' ? 'Copié' : 'Copied'
                : language === 'ar' ? 'نسخ' : language === 'fr' ? 'Copier' : 'Copy'}
            </AtriumButton>
            {verifyUrl && (
              <AtriumButton
                variant="secondary"
                size="sm"
                onClick={handleCopyLink}
                icon={copiedLink ? <Check size={15} strokeWidth={2} aria-hidden="true" /> : <Link2 size={15} strokeWidth={2} aria-hidden="true" />}
              >
                {copiedLink
                  ? language === 'ar' ? 'تم نسخ الرابط' : language === 'fr' ? 'Lien copié' : 'Link copied'
                  : language === 'ar' ? 'رابط التحقق' : language === 'fr' ? 'Lien vérif.' : 'Verify link'}
              </AtriumButton>
            )}
            {pngBlobFactory && (
              <AtriumButton
                variant="secondary"
                size="sm"
                disabled={exportingPng}
                onClick={() => void handleDownloadPng()}
                icon={<Download size={15} strokeWidth={2} aria-hidden="true" />}
              >
                PNG
              </AtriumButton>
            )}
            {svgMarkup && (
              <AtriumButton
                variant="secondary"
                size="sm"
                onClick={handleDownloadSvg}
                icon={<FileCode2 size={15} strokeWidth={2} aria-hidden="true" />}
              >
                SVG
              </AtriumButton>
            )}
            <AtriumButton
              variant="secondary"
              size="sm"
              onClick={handleNativeShare}
              icon={<Share2 size={15} strokeWidth={2} aria-hidden="true" />}
            >
              {isMobile && pngBlobFactory
                ? L('Share card', 'Partager la carte', 'مشاركة البطاقة')
                : L('Share', 'Partager', 'مشاركة')}
            </AtriumButton>
          </div>

          {waConfirmPending && (
            <div
              aria-live="polite"
              className="p-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                {L('Did you send it?', 'L’avez-vous envoyé ?', 'هل قمت بإرسالها؟')}
              </span>
              <div className="flex items-center gap-2">
                <AtriumButton
                  type="button"
                  variant="success"
                  size="sm"
                  morph="stay"
                  onClick={() => {
                    setWaConfirmPending(false);
                    if (partyId) {
                      logCrmCommunicationEvent({
                        partyId,
                        channel: 'whatsapp',
                        status: 'sent',
                        recipientAddress: cleanWaPhone || 'whatsapp',
                        body: combinedShareText,
                        providerName: 'click_to_whatsapp',
                      });
                    }
                    void trackFunnelEventClient('first_whatsapp_marked_sent', { source: 'share_modal' });
                    showToast({
                      type: 'success',
                      title: L('WhatsApp sent', 'WhatsApp envoyé', 'تم إرسال واتساب'),
                      message: title,
                    });
                  }}
                >
                  {L('Yes, sent', 'Oui, envoyé', 'نعم، تم الإرسال')}
                </AtriumButton>
                <button
                  type="button"
                  onClick={() => setWaConfirmPending(false)}
                  className="min-h-[38px] px-3 rounded-xl bg-[var(--card)] border border-[var(--line)] font-semibold cursor-pointer"
                >
                  {L('Not yet', 'Pas encore', 'ليس بعد')}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Pinned Distribution Footer */}
        <div className="shrink-0 px-[var(--modal-pad,24px)] py-[var(--s4,16px)] border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex flex-wrap items-center justify-between gap-[var(--s2,8px)]">
          <div className="flex flex-wrap items-center gap-[var(--s2,8px)]">
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                setWaConfirmPending(true);
                void trackFunnelEventClient('first_whatsapp_opened', { source: 'share_modal' });
              }}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors"
            >
              <MessageSquare size={16} strokeWidth={1.8} aria-hidden="true" />
              <span>
                {verifyUrl
                  ? L('WhatsApp with link', 'WhatsApp avec lien', 'واتساب مع الرابط')
                  : L('WhatsApp', 'WhatsApp', 'واتساب')}
              </span>
            </a>
            <button
              type="button"
              onClick={() => setEmailPanelOpen(true)}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-[var(--chip)] text-[var(--ink)] text-xs font-semibold hover:bg-[var(--hover)] transition-colors cursor-pointer"
            >
              <Mail size={16} strokeWidth={1.8} aria-hidden="true" />
              <span>{L('Send email', 'Envoyer e-mail', 'إرسال بريد')}</span>
            </button>
          </div>

          {onOpenPrintPdf && (
            <AtriumButton
              variant="primary"
              size="md"
              morph="stay"
              onClick={() => {
                onClose();
                onOpenPrintPdf();
              }}
              icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
            >
              {language === 'ar'
                ? 'نسخة للطباعة / PDF'
                : language === 'fr'
                ? 'PDF / Imprimer'
                : 'PDF / Print'}
            </AtriumButton>
          )}
        </div>
      </div>

      <SendEmailSidePanel
        isOpen={emailPanelOpen}
        onClose={() => setEmailPanelOpen(false)}
        recipientEmail={recipientEmail}
        recipientName={subtitle || title}
        businessId={currentBusinessId}
        initialSubject={title}
        initialBody={combinedShareText}
        cardToken={resolvedCardToken}
        cardCodeText={cardCodeText || null}
      />
    </div>
  );
};
