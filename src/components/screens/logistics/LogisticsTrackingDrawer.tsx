import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Copy, CheckCircle2, MessageSquare, Share2, X, MapPin, Clock, Download, FileCode2 } from 'lucide-react';
import { LogisticsParcelEvent, LogisticsShipment } from '../../../types';
import { buildPublicTrackingTimeline } from '../../../utils/logisticsDepth';
import { AtriumButton } from '../../ui/AtriumButton';
import { showToast } from '../../../services/store';
import { formatMoney } from '../../../utils/rules';
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import { IsoQrSvg, StandardBarcodeSvg } from '../../common/autoid/AutoIdSvg';
import { ShareArtifactModal } from '../../modals/ShareArtifactModal';
import {
  buildVerificationUrl,
  downloadBlobFile,
  exportCompositeCardSvgMarkup,
  renderCardOrLabelPngBlob,
  signAutoIdWithServer,
} from '../../../utils/autoIdEngine';

interface LogisticsTrackingDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  shipment: LogisticsShipment | null;
  events: LogisticsParcelEvent[];
  language: string;
  onLogNotification: (params: {
    parcelId: string;
    trackingCode: string;
    channel: 'whatsapp' | 'email';
    recipientPhone: string;
    notes: string;
  }) => void;
}

export const LogisticsTrackingDrawer: React.FC<LogisticsTrackingDrawerProps> = ({
  isOpen,
  onClose,
  shipment,
  events,
  language,
  onLogNotification,
}) => {
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const businessCurrency = useBusinessCurrency();
  const [channel, setChannel] = useState<'whatsapp' | 'email'>('whatsapp');
  const [customMessage, setCustomMessage] = useState('');
  const [copied, setCopied] = useState(false);
  const [signedToken, setSignedToken] = useState('');
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!isOpen || !shipment) {
      setSignedToken('');
      return;
    }
    const fallback = `ATRIUM:PKT:${shipment.trackingCode}`;
    setSignedToken(fallback);
    void signAutoIdWithServer({
      tokenType: 'parcel',
      businessId: shipment.businessId || 'atrium',
      entityId: shipment.id,
      subjectId: shipment.trackingCode,
    }).then((res) => {
      if (!cancelled && res.ok && res.token) {
        setSignedToken(res.token);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, shipment?.id, shipment?.trackingCode, shipment?.businessId]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !shipment) return null;

  const shipmentEvents = events.filter(
    (e) => e.parcelId === shipment.id || e.trackingCode === shipment.trackingCode
  );
  const { shareCode, steps } = buildPublicTrackingTimeline(
    shipment,
    shipmentEvents.map((e) => ({
      status: e.status,
      location: e.location,
      notes: e.notes,
      occurredAt: e.occurredAt,
    }))
  );

  const shareUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/?track=${encodeURIComponent(shareCode)}`;
  const verifyUrl = buildVerificationUrl(signedToken || `ATRIUM:PKT:${shipment.trackingCode}`);
  const buildCardParams = () => ({
    title: `${shipment.trackingCode} · ${shipment.recipientName}`,
    subtitle: `${shipment.destinationWilaya} (${shipment.deliveryMode})`,
    badgeText: shipment.status,
    metaLines: [
      `Share Code: ${shareCode}`,
      `Destinataire: ${shipment.recipientName}`,
      `COD: ${formatMoney(shipment.codAmountDzd, businessCurrency)}`,
      `Tracking: ${shareUrl}`,
    ],
    qrValue: verifyUrl,
    barcodeValue: shipment.trackingCode,
    barcodeFormat: 'code128' as const,
    footerText: verifyUrl,
  });
  const handleDownloadPng = async () => {
    const blob = await renderCardOrLabelPngBlob(buildCardParams());
    downloadBlobFile(blob, `awb-${shipment.trackingCode}.png`);
  };
  const handleDownloadSvg = () => {
    const svg = exportCompositeCardSvgMarkup(buildCardParams());
    downloadBlobFile(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `awb-${shipment.trackingCode}.svg`);
  };
  const defaultMsg = isAr
    ? `تتبع طردك ${shipment.trackingCode} (${shareCode}): ${shipment.status} — ${shipment.destinationWilaya}`
    : isEn
    ? `Track your parcel ${shipment.trackingCode} (${shareCode}): ${shipment.status} — ${shipment.destinationWilaya}`
    : `Suivi colis ${shipment.trackingCode} (${shareCode}) : ${shipment.status} — ${shipment.destinationWilaya}`;

  const handleCopyShareLink = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      }
      setCopied(true);
      showToast(
        isAr
          ? `تم نسخ رابط التتبع ${shareCode}`
          : isEn
          ? `Tracking link ${shareCode} copied`
          : `Lien de tracking ${shareCode} copié`,
        'success'
      );
      setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast(shareUrl, 'info');
    }
  };

  const handleSendNotice = (e: React.FormEvent) => {
    e.preventDefault();
    const notes = (customMessage || defaultMsg).trim();
    onLogNotification({
      parcelId: shipment.id,
      trackingCode: shipment.trackingCode,
      channel,
      recipientPhone: shipment.recipientPhone,
      notes,
    });
    setCustomMessage('');
    showToast(
      isAr
        ? `تم تسجيل إشعار ${channel.toUpperCase()} للمستلم ${shipment.recipientName}`
        : isEn
        ? `${channel.toUpperCase()} notification logged for ${shipment.recipientName}`
        : `Avis ${channel.toUpperCase()} enregistré pour ${shipment.recipientName}`,
      'success'
    );
  };

  const drawerContent = (
    <div
      className="fixed inset-0 z-[120] bg-black/60 flex items-center justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={isAr ? 'تتبع وإشعارات الطرد' : isEn ? 'Parcel Tracking & Notice' : 'Tracking & Avis Destinataire'}
      dir={isAr ? 'rtl' : 'ltr'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-[var(--card)] text-[var(--ink)] border-s border-[var(--atr-divider)] w-full max-w-lg h-full flex flex-col shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Share2 size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
            <div className="min-w-0">
              <h2 className="t-card font-semibold text-[var(--ink)] truncate">
                {shipment.trackingCode} · {shareCode}
              </h2>
              <p className="t-cap text-[var(--muted)] truncate">
                {shipment.recipientName} ({shipment.recipientPhone}) · {shipment.destinationWilaya}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق' : isEn ? 'Close' : 'Fermer'}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer shrink-0"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5 space-y-5">
          <div
            data-sq="card"
            className="p-4 bg-[var(--pod)] border border-[var(--atr-divider)] rounded-[var(--rad-card)] space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="t-cap font-semibold text-[var(--atr-ink-2)]">
                {isAr ? 'رابط التتبع وبطاقة AWB' : isEn ? 'Tracking Link & Auto-ID' : 'Lien Tracking & Passe AWB'}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <AtriumButton variant="secondary" size="xs" onClick={handleCopyShareLink}>
                  {copied ? <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" /> : <Copy size={16} strokeWidth={2} aria-hidden="true" />}
                  <span>{copied ? (isAr ? 'تم النسخ' : 'Copié') : isAr ? 'نسخ' : isEn ? 'Copy' : 'Copier'}</span>
                </AtriumButton>
                <AtriumButton variant="secondary" size="xs" onClick={() => void handleDownloadPng()} icon={<Download size={16} strokeWidth={2} aria-hidden="true" />}>
                  PNG
                </AtriumButton>
                <AtriumButton variant="secondary" size="xs" onClick={handleDownloadSvg} icon={<FileCode2 size={16} strokeWidth={2} aria-hidden="true" />}>
                  SVG
                </AtriumButton>
                <AtriumButton variant="primary" size="xs" onClick={() => setShareOpen(true)} icon={<Share2 size={16} strokeWidth={2} aria-hidden="true" />}>
                  {isAr ? 'مشاركة' : isEn ? 'Share' : 'Partager'}
                </AtriumButton>
              </div>
            </div>
            <div className="flex items-center gap-3 bg-[var(--card)] p-3 rounded-[var(--rad-ctl)] border border-black/10">
              <div className="p-1 rounded bg-white border border-black/10 shrink-0">
                <IsoQrSvg value={verifyUrl} sizePx={78} className="w-[78px] h-[78px]" />
              </div>
              <div className="flex-1 min-w-0 space-y-1.5">
                <StandardBarcodeSvg value={shipment.trackingCode} format="code128" height={30} className="w-full h-8" />
                <div className="text-[11px] font-mono break-all text-[var(--atr-ink-2)]/70">
                  {shareUrl}
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="t-label font-semibold text-[var(--ink)]">
              {isAr ? 'مسار الشحنة الزمني' : isEn ? 'Parcel Journey Milestones' : 'Chronologie d’Acheminement'}
            </h3>
            <div className="space-y-2">
              {steps.map((step, i) => (
                <div
                  key={`${step.code}_${i}`}
                  className={`p-3 rounded-[var(--rad-ctl)] border flex items-start justify-between gap-3 ${
                    step.isCurrent
                      ? 'border-[var(--pri)] bg-[var(--atr-hl)]'
                      : step.completed
                      ? 'border-[var(--ok-fg)]/30 bg-[var(--ok-bg)]'
                      : 'border-[var(--atr-divider)] opacity-60'
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className="t-small font-semibold text-[var(--ink)]">
                      {isAr ? step.titleAr : isEn ? step.titleEn : step.titleFr}
                    </div>
                    <div className="t-cap text-[var(--muted)] flex items-center gap-1.5">
                      <MapPin size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
                      <span>{step.location}</span>
                    </div>
                    {step.notes && (
                      <div className="t-cap text-[var(--brand-text)]">
                        {step.notes}
                      </div>
                    )}
                  </div>
                  <div className="text-[11px] font-mono text-[var(--muted)] flex items-center gap-1 shrink-0">
                    <Clock size={20} strokeWidth={1.8} aria-hidden="true" />
                    <span>{step.timestamp ? step.timestamp.slice(0, 16).replace('T', ' ') : '—'}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <form onSubmit={handleSendNotice} className="space-y-3 border-t border-[var(--atr-divider)] pt-4">
            <h3 className="t-label font-semibold text-[var(--ink)] flex items-center gap-2">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><MessageSquare size={20} strokeWidth={1.8} aria-hidden="true" /></span>
              <span>
                {isAr ? 'إرسال إشعار للمستلم (WhatsApp / Email)' : isEn ? 'Send Recipient Notification' : 'Notifier le Destinataire (WhatsApp / Email)'}
              </span>
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="t-cap text-[var(--atr-ink-2)]/70">
                  {isAr ? 'القناة' : isEn ? 'Channel' : 'Canal'}
                </span>
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as 'whatsapp' | 'email')}
                  className="mt-1 w-full rounded-[var(--rad-ctl)] border border-[var(--atr-divider)] bg-[var(--panel)] text-[var(--ink)] px-3 py-2 t-small"
                >
                  <option value="whatsapp">WhatsApp ({shipment.recipientPhone})</option>
                  <option value="email">Email ({shipment.recipientName})</option>
                </select>
              </label>
              <div className="flex flex-col justify-end">
                <span className="t-cap text-[var(--muted)]">
                  {isAr ? 'العميل:' : isEn ? 'Merchant:' : 'Marchand :'} {shipment.merchantName}
                </span>
              </div>
            </div>
            <label className="block">
              <span className="t-cap text-[var(--atr-ink-2)]/70">
                {isAr ? 'نص الرسالة' : isEn ? 'Message Text' : 'Texte du message'}
              </span>
              <textarea
                rows={2}
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                placeholder={defaultMsg}
                className="mt-1 w-full rounded-[var(--rad-ctl)] border border-[var(--atr-divider)] bg-[var(--panel)] text-[var(--ink)] px-3 py-2 t-small"
              />
            </label>
            <AtriumButton type="submit" variant="primary" size="md" morph="stay" className="w-full justify-center">
              <MessageSquare size={16} strokeWidth={2} aria-hidden="true" />
              <span>
                {isAr ? 'إرسال وتسجيل الإشعار' : isEn ? 'Send & Log Notification' : 'Envoyer & Journaliser l’Avis'}
              </span>
            </AtriumButton>
          </form>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {typeof document !== 'undefined' ? createPortal(drawerContent, document.body) : drawerContent}
      <ShareArtifactModal
        isOpen={shareOpen}
        onClose={() => setShareOpen(false)}
        language={language as 'fr' | 'en' | 'ar'}
        title={`${shipment.trackingCode} · ${shipment.recipientName}`}
        subtitle={`${shipment.destinationWilaya} · ${shipment.status}`}
        shareText={`${defaultMsg}\n${shareUrl}`}
        verifyUrl={verifyUrl}
        qrValue={verifyUrl}
        pngBlobFactory={() => renderCardOrLabelPngBlob(buildCardParams())}
        svgMarkup={exportCompositeCardSvgMarkup(buildCardParams())}
        filenameBase={`awb-${shipment.trackingCode}`}
        recipientPhone={shipment.recipientPhone}
      />
    </>
  );
};
