import React, { useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Clock,
  Copy,
  Check,
  Download,
  Printer,
  ArrowRight,
  FileCode2,
  QrCode,
} from 'lucide-react';
import {
  buildVerificationUrl,
  downloadBlobFile,
  exportQrSvgMarkup,
  parseAtriumToken,
  renderCardOrLabelPngBlob,
  verifyAutoIdWithServer,
  type ParsedAutoIdToken,
} from '../../../utils/autoIdEngine';
import { IsoQrSvg, StandardBarcodeSvg } from './AutoIdSvg';
import { AtriumButton } from '../../ui/AtriumButton';
import { printActivePrintModal } from '../../../utils/printEngine';

export interface PublicVerifyScreenProps {
  rawToken: string;
  language?: 'fr' | 'en' | 'ar';
  isAuthenticated?: boolean;
  onContinueToApp: () => void;
  onOpenInWorkspace?: (parsed: ParsedAutoIdToken) => void;
}

const TOKEN_TYPE_LABELS: Record<
  string,
  { fr: string; en: string; ar: string }
> = {
  client: { fr: 'Badge Client / Adhérent', en: 'Client / Member Pass', ar: 'بطاقة عميل / عضو' },
  product: { fr: 'Référence Stock / Produit', en: 'Product / SKU Reference', ar: 'مرجع منتج / مخزون' },
  lot: { fr: 'Lot / Numéro de série', en: 'Batch / Serial Lot', ar: 'دفعة / رقم تسلسلي' },
  parcel: { fr: 'Bordereau Colis / AWB', en: 'Parcel / AWB Waybill', ar: 'بوليصة شحن / طرد' },
  rx: { fr: 'Ordonnance Médicale', en: 'Medical Prescription', ar: 'وصفة طبية' },
  cert: { fr: 'Certificat / Attestation', en: 'Official Certificate', ar: 'شهادة رسمية' },
  inv: { fr: 'Facture / Pièce Comptable', en: 'Invoice / Fiscal Document', ar: 'فاتورة / مستند مالي' },
  asset: { fr: 'Actif / Bien / Dossier', en: 'Asset / Property / Matter', ar: 'أصل / عقار / ملف' },
  staff: { fr: 'Badge Personnel / Staff', en: 'Staff Credential Badge', ar: 'بطاقة موظف' },
};

function maskEntityReference(raw?: string): string {
  if (!raw) return '—';
  const clean = raw.trim();
  if (clean.length <= 4) return '••••';
  if (clean.length <= 12) return `${clean.slice(0, 3)}···${clean.slice(-2)}`;
  return `${clean.slice(0, 6)}···${clean.slice(-4)}`;
}

export const PublicVerifyScreen: React.FC<PublicVerifyScreenProps> = ({
  rawToken,
  language = 'fr',
  isAuthenticated = false,
  onContinueToApp,
  onOpenInWorkspace,
}) => {
  const [serverResult, setServerResult] = useState<Awaited<
    ReturnType<typeof verifyAutoIdWithServer>
  > | null>(null);
  const [cardResolveResult, setCardResolveResult] = useState<{
    ok: boolean;
    valid: boolean;
    status?: string;
    reason?: string;
    card?: {
      displayName?: string;
      cardNumber?: string;
      templateKey?: string;
      status?: string;
      validUntil?: string | null;
    } | null;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  const parsed = useMemo(() => parseAtriumToken(rawToken), [rawToken]);
  const verifyUrl = useMemo(() => buildVerificationUrl(parsed.raw), [parsed.raw]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    if (parsed.format === 'atrium_card_short') {
      const publicToken = encodeURIComponent(parsed.raw.trim());
      fetch(`/api/cards/public/${publicToken}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      })
        .then(async (res) => {
          const data = await res.json().catch(() => null);
          if (!data || typeof data !== 'object') {
            return { ok: false, valid: false, status: res.status === 410 ? 'revoked' : 'not_found' };
          }
          const card = (data as any).card
            ? {
                displayName: (data as any).card.displayName,
                cardNumber: (data as any).card.cardNumberMasked || (data as any).card.cardNumber,
                templateKey: (data as any).card.templateKey,
                status: (data as any).status,
                validUntil: (data as any).card.validUntil ?? null,
              }
            : null;
          return {
            ok: Boolean((data as any).ok),
            valid: Boolean((data as any).valid),
            status: (data as any).status,
            reason: (data as any).message || (data as any).reason,
            card,
          };
        })
        .then((result) => {
          if (active) setCardResolveResult(result);
        })
        .catch((err) => {
          void err;
          if (active) setCardResolveResult({ ok: false, valid: false, status: 'not_found' });
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    } else {
      verifyAutoIdWithServer(parsed.raw)
        .then((res) => {
          if (active) setServerResult(res);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }
    return () => {
      active = false;
    };
  }, [parsed.format, parsed.raw]);

  const tokenType = serverResult?.payload?.t || parsed.tokenType || 'client';
  const typeMeta = TOKEN_TYPE_LABELS[tokenType] || TOKEN_TYPE_LABELS.client;
  const typeLabel =
    language === 'ar' ? typeMeta.ar : language === 'en' ? typeMeta.en : typeMeta.fr;

  const issuerName =
    cardResolveResult?.card?.displayName ||
    serverResult?.payload?.n ||
    parsed.issuerName ||
    (language === 'ar' ? 'مؤسسة موثقة عبر Atrium' : language === 'en' ? 'Atrium Verified Issuer' : 'Établissement certifié Atrium');

  const isCardRevoked = Boolean(
    parsed.format === 'atrium_card_short' &&
      cardResolveResult &&
      (cardResolveResult.status === 'revoked' || cardResolveResult.status === 'lost')
  );
  const isSignedValid =
    parsed.format === 'atrium_card_short'
      ? Boolean(cardResolveResult?.ok && cardResolveResult?.valid)
      : Boolean(serverResult?.ok && serverResult?.valid && !serverResult?.expired);
  const isExpired =
    parsed.format === 'atrium_card_short'
      ? cardResolveResult?.status === 'expired'
      : Boolean(serverResult?.expired);
  const isLegacyUnsigned =
    parsed.format !== 'atrium_v1_signed' && parsed.format !== 'atrium_card_short';

  const issuedDate = (serverResult?.payload?.iat || parsed.issuedAt)
    ? new Date((serverResult?.payload?.iat || parsed.issuedAt)! * 1000).toLocaleString(
        language === 'ar' ? 'ar-DZ' : language === 'en' ? 'en-US' : 'fr-FR'
      )
    : null;
  const expiresDate = (serverResult?.payload?.exp || parsed.expiresAt)
    ? new Date((serverResult?.payload?.exp || parsed.expiresAt)! * 1000).toLocaleString(
        language === 'ar' ? 'ar-DZ' : language === 'en' ? 'en-US' : 'fr-FR'
      )
    : null;

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard?.writeText(verifyUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard denial
    }
  };

  const handleDownloadPng = async () => {
    const blob = await renderCardOrLabelPngBlob({
      title: typeLabel,
      subtitle: issuerName,
      badgeText: isSignedValid ? 'VERIFIED' : isExpired ? 'EXPIRED' : parsed.format.toUpperCase(),
      metaLines: [
        `Ref: ${maskEntityReference(serverResult?.payload?.e || parsed.entityId)}`,
        issuedDate ? `Issued: ${issuedDate}` : `Format: ${parsed.format}`,
        expiresDate ? `Expires: ${expiresDate}` : '',
      ].filter(Boolean),
      qrValue: verifyUrl,
      barcodeValue: serverResult?.payload?.e || parsed.entityId || parsed.raw.slice(0, 24),
      footerText: 'ATRIUM CRYPTOGRAPHIC AUTO-ID VERIFICATION',
    });
    downloadBlobFile(blob, `atrium-verify-${tokenType}-${Date.now()}.png`);
  };

  const handleDownloadSvg = () => {
    const svg = exportQrSvgMarkup(verifyUrl, 'M', 360);
    downloadBlobFile(
      new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
      `atrium-verify-qr-${tokenType}.svg`
    );
  };

  const handlePrint = () => {
    printActivePrintModal({
      title: `Vérification ${tokenType.toUpperCase()}`,
      format: 'a4',
      language,
      direction: language === 'ar' ? 'rtl' : 'ltr',
    });
  };

  const isRtl = language === 'ar';

  return (
    <div
      data-print-modal="true"
      dir={isRtl ? 'rtl' : 'ltr'}
      className="min-h-dvh w-full bg-[var(--app)] text-[var(--ink)] flex items-center justify-center p-4 sm:p-8 print:bg-white print:p-0"
    >
      <div className="w-full max-w-[680px] rounded-2xl bg-[var(--card)] border border-[var(--line)] shadow-[0_20px_60px_rgba(23,19,15,0.12)] overflow-hidden print:shadow-none print:border-[var(--line)]">
        {/* Top verification status strip */}
        <div
          className={`px-6 py-4 border-b flex items-center justify-between gap-4 print:bg-white print:text-neutral-900 print:border-neutral-900 print:border-b-2 ${
            loading
              ? 'bg-[var(--panel)] border-[var(--line)]'
              : isSignedValid
              ? 'bg-[var(--ok-bg)] border-[var(--line)]'
              : isExpired
              ? 'bg-amber-500/12 border-amber-500/30'
              : isLegacyUnsigned
              ? 'bg-[var(--panel)] border-[var(--line)]'
              : 'bg-rose-500/12 border-rose-500/30'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            {loading ? (
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--muted)]"><QrCode size={20} strokeWidth={1.8} aria-hidden="true" className="animate-pulse shrink-0" /></span>
            ) : isSignedValid ? (
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
            ) : isExpired ? (
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--warn-fg)] dark:text-[var(--warn-fg)]"><Clock size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
            ) : (
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--atr-danger)]"><ShieldAlert size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
            )}
            <div className="min-w-0">
              <div className="text-[11px] font-mono uppercase tracking-[0.14em] text-[var(--muted)]">
                ATRIUM AUTO-ID VERIFICATION
              </div>
              <h1 className="text-lg font-bold tracking-tight truncate">
                {loading
                  ? language === 'ar'
                    ? 'جارٍ التحقق من التوقيع الرقمي...'
                    : language === 'en'
                    ? 'Verifying cryptographic signature...'
                    : 'Vérification cryptographique en cours...'
                  : isSignedValid
                  ? language === 'ar'
                    ? 'وثيقة / بطاقة موثقة وصالحة'
                    : language === 'en'
                    ? 'Authentic & Valid Signature'
                    : 'Signature authentique et valide'
                  : isExpired
                  ? language === 'ar'
                    ? 'انتهت صلاحية الرمز'
                    : language === 'en'
                    ? 'Token Expired'
                    : 'Jeton expiré'
                  : isLegacyUnsigned
                  ? language === 'ar'
                    ? 'معرف قياسي (غير موقع HMAC)'
                    : language === 'en'
                    ? 'Standard Identifier (Unsigned)'
                    : 'Identifiant standard (non signé HMAC)'
                  : isCardRevoked
                  ? language === 'ar'
                    ? 'بطاقة ملغاة أو مفقودة'
                    : language === 'en'
                    ? 'Card Revoked or Lost'
                    : 'Carte révoquée ou perdue'
                  : language === 'ar'
                    ? 'توقيع غير صالح أو معدل'
                    : language === 'en'
                    ? 'Invalid or Tampered Signature'
                    : 'Signature invalide ou altérée'}
              </h1>
            </div>
          </div>

          <span className="shrink-0 text-[11px] font-mono uppercase px-2.5 py-1 rounded-md border border-[var(--line)] bg-[var(--card)] text-[var(--ink)]">
            {parsed.format === 'atrium_v1_signed'
              ? 'HMAC-SHA256'
              : parsed.format === 'atrium_card_short'
              ? 'ATRIUM CARD'
              : parsed.format.toUpperCase()}
          </span>
        </div>

        {/* Main verification body — privacy safe, zero PHI/PII exposed */}
        <div className="p-6 grid grid-cols-1 sm:grid-cols-[1fr_196px] gap-6 items-start">
          <div className="space-y-4">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[var(--muted)] font-semibold">
                {language === 'ar' ? 'نوع المستند / البطاقة' : language === 'en' ? 'Credential Type' : 'Type de document / pass'}
              </div>
              <div className="text-xl font-bold text-[var(--ink)] mt-0.5">
                {typeLabel}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="rounded-xl border border-[var(--line)] p-3 bg-[var(--panel)]">
                <div className="text-[10px] uppercase tracking-wider text-[var(--muted)]">
                  {language === 'ar' ? 'الجهة المصدرة' : language === 'en' ? 'Issuer' : 'Émetteur'}
                </div>
                <div className="text-sm font-semibold mt-0.5 truncate">{issuerName}</div>
              </div>

              <div className="rounded-xl border border-[var(--line)] p-3 bg-[var(--panel)]">
                <div className="text-[10px] uppercase tracking-wider text-[var(--muted)]">
                  {language === 'ar' ? 'المرجع المختصر' : language === 'en' ? 'Reference' : 'Référence'}
                </div>
                <div className="text-sm font-mono font-semibold mt-0.5 tabular-nums truncate">
                  {maskEntityReference(serverResult?.payload?.e || parsed.entityId)}
                </div>
              </div>

              {issuedDate && (
                <div className="rounded-xl border border-[var(--line)] p-3 bg-[var(--panel)]">
                  <div className="text-[10px] uppercase tracking-wider text-[var(--muted)]">
                    {language === 'ar' ? 'تاريخ الإصدار' : language === 'en' ? 'Issued At' : 'Émis le'}
                  </div>
                  <div className="text-xs font-medium mt-0.5 tabular-nums">{issuedDate}</div>
                </div>
              )}

              {expiresDate && (
                <div className="rounded-xl border border-[var(--line)] p-3 bg-[var(--panel)]">
                  <div className="text-[10px] uppercase tracking-wider text-[var(--muted)]">
                    {language === 'ar' ? 'تاريخ الانتهاء' : language === 'en' ? 'Expires At' : 'Expire le'}
                  </div>
                  <div className="text-xs font-medium mt-0.5 tabular-nums">{expiresDate}</div>
                </div>
              )}
            </div>

            {parsed.scaleData && (
              <div className="rounded-xl border border-[var(--line)] p-3 text-xs font-mono">
                PLU #{parsed.scaleData.pluCode} ·{' '}
                {parsed.scaleData.mode === 'weight_kg'
                  ? `${parsed.scaleData.weightKg?.toFixed(3)} kg`
                  : `${((parsed.scaleData.priceCentimes || 0) / 100).toFixed(2)} DA`}
              </div>
            )}

            <div className="rounded-xl border border-[var(--line)] bg-white p-2.5 text-stone-800">
              <StandardBarcodeSvg
                value={maskEntityReference(serverResult?.payload?.e || parsed.entityId || parsed.raw.slice(0, 24))}
                height={34}
              />
            </div>

            <p className="text-[11px] text-[var(--muted)] leading-relaxed">
              {language === 'ar'
                ? 'لأسباب تتعلق بالخصوصية، لا تعرض صفحة التحقق العامة البيانات الطبية أو الشخصية الحساسة.'
                : language === 'en'
                ? 'For privacy protection, public verification displays cryptographic status without exposing private personal or clinical records.'
                : 'Par confidentialité, la vérification publique affiche l’authenticité sans exposer de données personnelles ou médicales privées.'}
            </p>
          </div>

          <div className="flex flex-col items-center gap-2 rounded-xl border border-[var(--line)] bg-white p-3">
            <IsoQrSvg value={verifyUrl} ariaLabel={typeLabel} className="w-40 h-40" />
            <span className="text-[10px] font-mono text-stone-600 text-center break-all line-clamp-2">
              {maskEntityReference(parsed.raw)}
            </span>
          </div>
        </div>

        {/* Action footer */}
        <div className="px-6 py-4 bg-[var(--panel)] border-t border-[var(--line)] flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="flex flex-wrap items-center gap-2">
            <AtriumButton
              variant="secondary"
              size="sm"
              onClick={handleCopyUrl}
              icon={copied ? <Check size={16} strokeWidth={2} aria-hidden="true" /> : <Copy size={16} strokeWidth={2} aria-hidden="true" />}
            >
              {copied
                ? language === 'ar' ? 'تم النسخ' : language === 'fr' ? 'Lien copié' : 'Link copied'
                : language === 'ar' ? 'نسخ الرابط' : language === 'fr' ? 'Copier le lien' : 'Copy link'}
            </AtriumButton>
            <AtriumButton
              variant="secondary"
              size="sm"
              onClick={handleDownloadPng}
              icon={<Download size={16} strokeWidth={2} aria-hidden="true" />}
            >
              PNG
            </AtriumButton>
            <AtriumButton
              variant="secondary"
              size="sm"
              onClick={handleDownloadSvg}
              icon={<FileCode2 size={16} strokeWidth={2} aria-hidden="true" />}
            >
              SVG
            </AtriumButton>
            <AtriumButton
              variant="secondary"
              size="sm"
              onClick={handlePrint}
              icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
            >
              {language === 'ar' ? 'طباعة' : language === 'fr' ? 'Imprimer' : 'Print'}
            </AtriumButton>
          </div>

          <div className="flex items-center gap-2">
            {isAuthenticated && onOpenInWorkspace && (
              <AtriumButton
                variant="secondary"
                size="sm"
                onClick={() => onOpenInWorkspace(parsed)}
                icon={<ArrowRight size={16} strokeWidth={2} aria-hidden="true" />}
              >
                {language === 'ar' ? 'فتح في مساحة العمل' : language === 'fr' ? 'Ouvrir dans l’espace' : 'Open in workspace'}
              </AtriumButton>
            )}
            <AtriumButton variant="primary" size="sm" onClick={onContinueToApp}>
              {isAuthenticated
                ? language === 'ar'
                  ? 'العودة إلى التطبيق'
                  : language === 'fr'
                  ? 'Retour à Atrium'
                  : 'Back to Atrium'
                : language === 'ar'
                ? 'الدخول إلى Atrium'
                : language === 'fr'
                ? 'Accéder à Atrium'
                : 'Open Atrium'}
            </AtriumButton>
          </div>
        </div>
      </div>
    </div>
  );
};
