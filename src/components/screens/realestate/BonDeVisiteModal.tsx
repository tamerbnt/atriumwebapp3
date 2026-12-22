import React, { useState, useRef, useEffect } from 'react';
import { X, MapPin, CheckCircle, RotateCcw, Shield, Download, FileCode2, Share2, Printer, ChevronDown } from 'lucide-react';
import { formatDisclosureSummary } from '../../../utils/modalDisclosure';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { RealEstateProperty, BonDeVisiteRecord, VisitGpsStatus } from '../../../types';
import { KineticModalShell } from '../../ui/kinetic';
import { printActivePrintModal } from '../../../utils/printEngine';
import {
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBusinessFromState,
  selectCurrentBranchFromState,
  showToast,
} from '../../../services/store';
import { t } from '../../../utils/i18n';
import { formatMoney } from '../../../utils/rules';
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import { formatVisitGpsLabel, normalizeVisitGpsState } from '../../../utils/realEstateDepth';
import { IsoQrSvg, StandardBarcodeSvg } from '../../common/autoid/AutoIdSvg';
import { ShareArtifactModal } from '../../modals/ShareArtifactModal';
import {
  buildVerificationUrl,
  downloadBlobFile,
  exportCompositeCardSvgMarkup,
  renderCardOrLabelPngBlob,
  signAutoIdWithServer,
} from '../../../utils/autoIdEngine';

interface BonDeVisiteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (visit: BonDeVisiteRecord) => void;
  properties: RealEstateProperty[];
  selectedProperty?: RealEstateProperty | null;
}

export const BonDeVisiteModal: React.FC<BonDeVisiteModalProps> = ({ isOpen, onClose, onSave, properties, selectedProperty }) => {
  const { account, currentBusiness, currentBranch, currentUser, language } = useAtriumSelector(
    (s) => ({
      account: s.account,
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      currentUser: s.currentUser,
      language: s.language,
    }),
    shallowEqualObjects
  );
  const businessCurrency = useBusinessCurrency();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const activeProp = selectedProperty || properties[0];

  const [clientFullName, setClientFullName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientNationalId, setClientNationalId] = useState('');
  const [negotiatorName, setNegotiatorName] = useState(currentUser?.fullName || '');
  const [clientImpression, setClientImpression] = useState<'Interested' | 'NeedsNegotiation' | 'OfferSubmitted' | 'PriceTooHigh' | 'Unfavorable'>('Interested');
  const [counterOfferDzd, setCounterOfferDzd] = useState(activeProp ? Math.round(activeProp.priceDzd * 0.95) : 0);
  const [feedbackNotes, setFeedbackNotes] = useState('');
  const [gpsStatus, setGpsStatus] = useState<VisitGpsStatus>('unavailable');
  const [gpsLatitude, setGpsLatitude] = useState<number | undefined>(undefined);
  const [gpsLongitude, setGpsLongitude] = useState<number | undefined>(undefined);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | undefined>(undefined);
  const [isGpsLoading, setIsGpsLoading] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasSignature, setHasSignature] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [signedVisitToken, setSignedVisitToken] = useState('');
  const [showVisitFeedback, setShowVisitFeedback] = useState(false);

  const handleCaptureGps = () => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      const state = normalizeVisitGpsState({});
      setGpsStatus(state.gpsStatus);
      setGpsLatitude(undefined);
      setGpsLongitude(undefined);
      setGpsAccuracy(undefined);
      return;
    }

    setIsGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = normalizeVisitGpsState({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracyMeters: pos.coords.accuracy,
        });
        setGpsStatus(next.gpsStatus);
        setGpsLatitude(next.gpsLatitude);
        setGpsLongitude(next.gpsLongitude);
        setGpsAccuracy(next.gpsAccuracyMeters);
        setIsGpsLoading(false);
      },
      (err) => {
        const next = normalizeVisitGpsState({ errorCode: err?.code ?? 2 });
        setGpsStatus(next.gpsStatus);
        setGpsLatitude(undefined);
        setGpsLongitude(undefined);
        setGpsAccuracy(undefined);
        setIsGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  useEffect(() => {
    if (isOpen) {
      setCounterOfferDzd(activeProp ? Math.round(activeProp.priceDzd * 0.95) : 0);
      setNegotiatorName(currentUser?.fullName || '');
      handleCaptureGps();
      let cancelled = false;
      void signAutoIdWithServer({
        tokenType: 'cert',
        businessId: activeProp?.businessId || currentBusiness?.id || 'default',
        entityId: activeProp?.id || 'prop',
        subjectId: clientNationalId.trim() || 'visit',
        issuerName: currentBusiness?.name || 'ATRIUM IMMOBILIER',
      }).then((res) => {
        if (!cancelled && res.ok && res.token) {
          setSignedVisitToken(res.token);
        }
      });
      return () => {
        cancelled = true;
      };
    } else {
      setSignedVisitToken('');
    }
  }, [isOpen, activeProp?.id, activeProp?.businessId, currentBusiness?.id, currentBusiness?.name, currentUser?.fullName]);

  const getCanvasPoint = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width > 0 ? canvas.width / rect.width : 1;
    const scaleY = rect.height > 0 ? canvas.height / rect.height : 1;
    const clientX = 'touches' in e && e.touches.length > 0 ? e.touches[0].clientX : (e as React.MouseEvent<HTMLCanvasElement>).clientX;
    const clientY = 'touches' in e && e.touches.length > 0 ? e.touches[0].clientY : (e as React.MouseEvent<HTMLCanvasElement>).clientY;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  };

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if ('touches' in e) e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    setIsDrawing(true);
    setHasSignature(true);
    const { x, y } = getCanvasPoint(e);
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = typeof document !== 'undefined' && document.documentElement.classList.contains('dark') ? '#FAFAFA' : '#18181B';
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if ('touches' in e) e.preventDefault();
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCanvasPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    setIsDrawing(false);
  };

  const clearSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasSignature(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const activeAccountId = (activeProp?.accountId || currentBranch?.accountId || account?.id || '').trim();
    const activeBranchId = (activeProp?.branchId || currentBranch?.id || '').trim();
    if (!activeAccountId || !activeBranchId) {
      showToast({
        type: 'error',
        title: t('tenant_context_missing_title', language),
        message: t('tenant_context_missing_msg', language),
      });
      return;
    }

    if (!canvasRef.current || !hasSignature) {
      showToast({
        type: 'error',
        title: isAr ? 'التوقيع مطلوب' : isEn ? 'Signature Required' : 'Signature Acquereur Requise',
        message: isAr ? 'يرجى التوقيع على اللوحة قبل اعتماد وصل الزيارة.' : isEn ? 'Please sign on the touch pad before certifying the visit slip.' : 'Veuillez recueillir la signature manuscrite sur la zone dédiée avant validation.',
      });
      return;
    }

    const signatureSvgData = canvasRef.current.toDataURL('image/png');
    const nowIso = new Date().toISOString();
    onSave({
      id: `vis_${Date.now()}`,
      accountId: activeAccountId,
      businessId: activeProp?.businessId || currentBusiness?.id || '',
      branchId: activeBranchId,
      staffId: activeProp?.staffId || currentUser?.id || '',
      negotiatorName,
      propertyId: activeProp?.id || '',
      propertyTitle: activeProp?.title || 'Bien Immobilier',
      propertyAddress: activeProp?.address || '',
      clientFullName: clientFullName.trim(),
      clientPhone: clientPhone.trim(),
      clientNationalId: clientNationalId.trim(),
      visitTimestamp: nowIso,
      gpsStatus,
      gpsLatitude,
      gpsLongitude,
      gpsAccuracyMeters: gpsAccuracy,
      signatureSvgData,
      signedOffline: false,
      clientImpression,
      counterOfferDzd: Number(counterOfferDzd) || undefined,
      clientFeedbackNotes: feedbackNotes.trim(),
      whatsappConfirmationSent: true,
      createdAt: nowIso,
    });
    clearSignature();
    onClose();
  };

  const gpsText = formatVisitGpsLabel({ gpsStatus, gpsLatitude, gpsLongitude }, language);
  const visitToken = signedVisitToken || `ATRIUM:CERT:VISITE:${activeProp?.id || 'prop'}:${clientNationalId.trim() || 'guest'}`;
  const visitVerifyUrl = buildVerificationUrl(visitToken);
  const buildVisitCardParams = () => ({
    title: activeProp?.title || 'Bon de Visite Certifié',
    subtitle: currentBusiness?.name || 'ATRIUM IMMOBILIER',
    badgeText: formatMoney(activeProp?.priceDzd || 0, businessCurrency),
    metaLines: [
      `Bien: ${activeProp?.address || '—'} (${activeProp?.cityWilaya || '—'})`,
      `Acquéreur: ${clientFullName.trim() || 'Candidat Visiteur'}`,
      `Négociateur: ${negotiatorName || 'Agent'}`,
      `GPS: ${gpsText}`,
    ],
    qrValue: visitVerifyUrl,
    barcodeValue: activeProp?.id || 'VISITE-IMMOB',
    barcodeFormat: 'code128' as const,
    footerText: visitVerifyUrl,
  });

  return (
    <>
    <KineticModalShell
      isOpen={isOpen}
      onClose={onClose}
      isPrintModal={true}
      maxWidthClass="max-w-2xl"
      scrimClassName="bg-black/60"
      ariaLabel="Bon de Visite Numérique Certifié"
    >
      <div dir={isAr ? 'rtl' : 'ltr'} data-sq="panel" data-sq-border="solid" className="printable-document relative w-full max-h-[92dvh] overflow-hidden flex flex-col print:max-h-none print:overflow-visible bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] text-[var(--ink)]">
        <div className="shrink-0 flex items-center justify-between px-6 md:px-8 py-4 border-b border-[var(--atr-divider)] print:hidden">
          <div className="flex items-center gap-3">
            <div data-sq="tile" data-sq-border="none" className="w-10 h-10 bg-[var(--pri)]/15 text-[var(--brand-text)] flex items-center justify-center font-semibold"><Shield size={20} strokeWidth={1.8} aria-hidden="true" /></div>
            <div>
              <h2 className="t-dialog font-semibold">{isAr ? 'وصل زيارة رقمي موثق' : isEn ? 'Certified Digital Viewing Slip' : 'Bon de Visite Numérique Certifié'}</h2>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer" data-sq="ctl-sm" data-sq-border="none" className="print:hidden p-2 text-[var(--atr-ink-2)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer"><X size={16} strokeWidth={2} aria-hidden="true" /></button>
        </div>

        <form id="bon-de-visite-form" onSubmit={handleSubmit} className="min-h-0 flex-1 overflow-y-auto print:overflow-visible px-6 md:px-8 py-5 space-y-5">
          <div data-sq="card" data-sq-border="none" className="p-4 bg-[var(--pod)] space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="t-small text-[var(--atr-ink-2)] font-semibold">{isAr ? 'العقار المزار' : isEn ? 'Visited Property' : 'Bien Visité'}</div>
                <div className="t-label font-semibold text-[var(--ink)] truncate max-w-md">{activeProp?.title}</div>
                <div className="t-cap text-[var(--atr-ink-2)]">
                  {activeProp?.address} ({activeProp?.cityWilaya})
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <div className="text-end">
                  <div className="t-cap text-[var(--atr-ink-2)]">{isAr ? 'السعر المعلن' : isEn ? 'Asking Price' : 'Prix Annoncé'}</div>
                  <div className="t-label font-semibold tabular-nums text-[var(--brand-text)]">
                    {formatMoney(activeProp?.priceDzd || 0, businessCurrency)}
                  </div>
                </div>
                <div className="p-1 rounded-lg bg-white border border-black/10">
                  <IsoQrSvg
                    value={visitVerifyUrl}
                    sizePx={56}
                    className="w-14 h-14"
                  />
                </div>
              </div>
            </div>
            <div className="bg-white px-2.5 py-1.5 rounded-lg border border-black/10">
              <StandardBarcodeSvg
                value={activeProp?.id || 'VISITE-IMMOB'}
                format="code128"
                height={24}
                className="w-full h-6"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 print:hidden">
            <LabelInput label={isAr ? 'اسم ولقب المشتري' : isEn ? 'Buyer Full Name' : "Nom & Prénom de l'Acquéreur"} value={clientFullName} onChange={setClientFullName} placeholder="Ex: Sofiane Medjahed" required />
            <LabelInput label={isAr ? 'رقم الهاتف' : isEn ? 'Mobile Phone' : 'Téléphone Portable'} value={clientPhone} onChange={setClientPhone} placeholder="Ex: 0550 49 11 22" required />
            <LabelInput label={isAr ? 'رقم بطاقة التعريف الوطنية (اختياري)' : isEn ? 'National ID (optional)' : 'N° CNI (Optionnel)'} value={clientNationalId} onChange={setClientNationalId} placeholder="Ex: 109823487192837461" />
          </div>
          <div className="hidden print:block border-y border-neutral-300 py-2.5 text-xs space-y-1 text-neutral-900">
            <p><strong>{isAr ? 'المشتري:' : isEn ? 'Buyer:' : 'Acquéreur :'}</strong> {clientFullName || '—'}</p>
            <p><strong>{isAr ? 'الهاتف:' : isEn ? 'Phone:' : 'Téléphone :'}</strong> {clientPhone || '—'}{clientNationalId ? ` · CNI: ${clientNationalId}` : ''}</p>
          </div>

          <div data-sq="card" data-sq-border="none" className="p-3 bg-[var(--atr-hl)] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><MapPin size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
              <div className="t-cap">
                <span className="font-semibold text-[var(--ink)]">{isAr ? 'تحديد الموقع GPS:' : isEn ? 'Visit Geolocation:' : "Géolocalisation d'Intervention:"}</span>{' '}
                {isGpsLoading ? (
                  <span className="text-[var(--brand-text)] animate-pulse">
                    {isAr ? 'جاري التقاط إشارة GPS...' : isEn ? 'Acquiring GPS signal...' : 'Recherche signal satellite GPS...'}
                  </span>
                ) : gpsStatus === 'captured' ? (
                  <span className="tabular-nums text-emerald-700 dark:text-emerald-400 font-medium">
                    {gpsText}{typeof gpsAccuracy === 'number' ? ` (±${gpsAccuracy}m)` : ''}
                  </span>
                ) : (
                  <span className="text-amber-700 dark:text-amber-400 font-medium">{gpsText}</span>
                )}
              </div>
            </div>
            <button type="button" onClick={handleCaptureGps} className="print:hidden t-small text-[var(--brand-text)] hover:underline font-semibold cursor-pointer shrink-0">
              {isAr ? 'تحديث GPS' : isEn ? 'Refresh GPS' : 'Actualiser GPS'}
            </button>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between t-cap">
              <span className="font-semibold text-[var(--ink)]">{isAr ? 'التوقيع الإلكتروني للزائر' : isEn ? 'Visitor Touch Signature' : "Signature Tactile de l'Acquéreur (Sur l'écran)"}</span>
              <button type="button" onClick={clearSignature} className="print:hidden flex items-center gap-1 text-[var(--atr-ink-2)] hover:text-[var(--brand-text)] transition-colors cursor-pointer">
                <RotateCcw size={16} strokeWidth={2} aria-hidden="true" />
                <span>{isAr ? 'مسح' : isEn ? 'Clear' : 'Effacer'}</span>
              </button>
            </div>
            <div data-sq="card" data-sq-border="dashed" data-sq-stroke-w="2" className="relative bg-[var(--card)] overflow-hidden">
              <canvas
                ref={canvasRef}
                data-testid="bon-de-visite-signature-canvas"
                width={560}
                height={140}
                className="w-full h-[140px] touch-none cursor-crosshair"
                onMouseDown={startDrawing}
                onMouseMove={draw}
                onMouseUp={stopDrawing}
                onMouseLeave={stopDrawing}
                onTouchStart={startDrawing}
                onTouchMove={draw}
                onTouchEnd={stopDrawing}
              />
              {!hasSignature && (
                <div className="absolute inset-0 pointer-events-none flex items-center justify-center t-cap text-[var(--muted)]">
                  {isAr ? 'وقّع بالأصبع أو القلم هنا' : isEn ? 'Sign with mouse, finger, or stylus here' : 'Signez avec le doigt ou le stylet ici'}
                </div>
              )}
            </div>
            <p className="t-cap text-[var(--atr-ink-2)] leading-relaxed">
              * En signant, le client reconnaît avoir visité le bien par l&apos;entremise de l&apos;agence et s&apos;interdit de traiter directement avec le vendeur pendant 12 mois.
            </p>
          </div>

          <div className="pt-[var(--s3,12px)] border-t border-[var(--atr-divider)] flex flex-col gap-3">
            <button
              type="button"
              aria-expanded={showVisitFeedback}
              onClick={() => setShowVisitFeedback((v) => !v)}
              className="print:hidden flex items-center justify-between gap-2 w-full text-start cursor-pointer group"
            >
              <div className="flex flex-col min-w-0">
                <span className="t-cap uppercase tracking-wide text-[var(--ink)] font-semibold group-hover:text-[var(--brand-text)] transition-colors">
                  {isAr ? 'انطباع الزيارة والعرض المقترح والملاحظات' : isEn ? 'Visit Impression, Offer & Notes' : 'Impression, Proposition & Notes'}
                </span>
                {!showVisitFeedback && (
                  <span className="t-cap text-[var(--muted)] truncate">
                    {formatDisclosureSummary(
                      [
                        clientImpression,
                        counterOfferDzd > 0 ? formatMoney(counterOfferDzd, businessCurrency) : null,
                        feedbackNotes || null,
                      ],
                      isAr ? 'تقييم الزائر والعرض المالي' : 'Évaluation acquéreur & contre-offre'
                    )}
                  </span>
                )}
              </div>
              <ChevronDown
                size={16}
                strokeWidth={2}
                aria-hidden="true"
                className={`shrink-0 text-[var(--muted)] transition-transform ${showVisitFeedback ? 'rotate-180' : ''}`}
              />
            </button>

            {showVisitFeedback && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <LabelSelect
                    label={isAr ? 'انطباع الزيارة' : isEn ? 'Visit Impression' : 'Impression de Visite'}
                    value={clientImpression}
                    onChange={(val) => setClientImpression(val as 'Interested' | 'NeedsNegotiation' | 'OfferSubmitted' | 'PriceTooHigh' | 'Unfavorable')}
                    options={[
                      { value: 'Interested', label: 'Très Intéressé (Candidat Solide)' },
                      { value: 'NeedsNegotiation', label: 'Intéressé sous réserve de négociation' },
                      { value: 'OfferSubmitted', label: 'Offre Ferme Soumise' },
                      { value: 'PriceTooHigh', label: 'Prix jugé trop élevé' },
                      { value: 'Unfavorable', label: 'Défavorable (Ne correspond pas)' },
                    ]}
                  />
                  <LabelInput type="number" label={isAr ? `العرض المالي المقترح (${businessCurrency})` : isEn ? `Client Counter-Offer (${businessCurrency})` : `Proposition de Prix Client (${businessCurrency})`} value={counterOfferDzd} onChange={(v) => setCounterOfferDzd(Number(v))} />
                </div>
                <LabelInput label={isAr ? 'ملاحظات الزيارة' : isEn ? 'Visit Notes' : 'Notes de Visite & Remarques du Négociateur'} value={feedbackNotes} onChange={setFeedbackNotes} placeholder="Ex: Travaux peinture à prévoir, visite seconde fois..." />
              </div>
            )}
          </div>
        </form>

        <div className="shrink-0 px-6 md:px-8 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="flex items-center gap-1.5 flex-wrap">
            <AtriumButton
              type="button"
              variant="secondary"
              size="xs"
              icon={<Download size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={() => void renderCardOrLabelPngBlob(buildVisitCardParams()).then((b) => downloadBlobFile(b, `bon-visite-${activeProp?.id || 'prop'}.png`))}
            >
              PNG
            </AtriumButton>
            <AtriumButton
              type="button"
              variant="secondary"
              size="xs"
              icon={<FileCode2 size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={() => downloadBlobFile(new Blob([exportCompositeCardSvgMarkup(buildVisitCardParams())], { type: 'image/svg+xml;charset=utf-8' }), `bon-visite-${activeProp?.id || 'prop'}.svg`)}
            >
              SVG
            </AtriumButton>
            <AtriumButton
              type="button"
              variant="secondary"
              size="xs"
              icon={<Share2 size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={() => setShareOpen(true)}
            >
              {isAr ? 'مشاركة' : isEn ? 'Share' : 'Partager'}
            </AtriumButton>
            <AtriumButton
              type="button"
              variant="secondary"
              size="xs"
              icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={() =>
                printActivePrintModal({
                  title: `Bon de Visite — ${activeProp?.title || 'Bien Immobilier'}`,
                  format: 'a4',
                  language: language as 'fr' | 'en' | 'ar',
                  direction: isAr ? 'rtl' : 'ltr',
                })
              }
            >
              {isAr ? 'طباعة' : isEn ? 'Print' : 'Imprimer'}
            </AtriumButton>
          </div>
          <div className="flex items-center gap-2 ms-auto">
            <AtriumButton variant="secondary" onClick={onClose} type="button">{isAr ? 'إلغاء' : isEn ? 'Cancel' : 'Annuler'}</AtriumButton>
            <AtriumButton variant="primary" form="bon-de-visite-form" icon={<CheckCircle size={16} strokeWidth={2} aria-hidden="true" />} type="submit">{isAr ? 'اعتماد وصل الزيارة' : isEn ? 'Certify Visit Slip' : 'Certifier le Bon de Visite'}</AtriumButton>
          </div>
        </div>
      </div>
    </KineticModalShell>
    <ShareArtifactModal
      isOpen={shareOpen}
      onClose={() => setShareOpen(false)}
      language={language as 'fr' | 'en' | 'ar'}
      title={`Bon de Visite · ${activeProp?.title || 'Bien Immobilier'}`}
      subtitle={`${clientFullName || 'Acquéreur'} · ${activeProp?.cityWilaya || ''}`}
      shareText={`Atrium Immobilier — Bon de Visite Certifié\nBien: ${activeProp?.title || ''}\nAdresse: ${activeProp?.address || ''} (${activeProp?.cityWilaya || ''})\nAcquéreur: ${clientFullName || '—'}\nGPS: ${gpsText}`}
      verifyUrl={visitVerifyUrl}
      qrValue={visitVerifyUrl}
      pngBlobFactory={() => renderCardOrLabelPngBlob(buildVisitCardParams())}
      svgMarkup={exportCompositeCardSvgMarkup(buildVisitCardParams())}
      filenameBase={`bon-visite-${activeProp?.id || 'prop'}`}
      recipientPhone={clientPhone}
    />
    </>
  );
};
