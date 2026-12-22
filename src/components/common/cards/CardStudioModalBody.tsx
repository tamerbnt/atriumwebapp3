import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { printActivePrintModal } from '../../../utils/printEngine';
import {
  AlertTriangle,
  Ban,
  Check,
  ChevronDown,
  Copy,
  CreditCard,
  Download,
  FileCode2,
  FileText,
  FolderArchive,
  ImagePlus,
  Layers,
  Mail,
  Nfc,
  Palette,
  Printer,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  Share2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '@/atrium/core';
import { LabelInput } from '../../ui/LabelInput';
import { LiveSwitch } from '../../ui/live/LiveSwitch';
import {
  ARTBOARD_BRAND_SWATCHES,
  CARD_TEMPLATE_REGISTRY,
  DEFAULT_ATRIUM_BRAND_HEX,
  buildCardShortUrl,
  getCardTemplateByKey,
  getSuggestedTemplateForVertical,
  normalizeCardNumber,
  normalizeHex,
  processUploadedLogoFile,
  resolveBrandColorForTemplate,
  type CardLocale,
  type CardLogoStyle,
  type CardRecord,
  type CardRenderInput,
  type CardSeries,
  type CardTypographyPreset,
} from '../../../lib/cards';
import {
  buildStandaloneCardSvgDocument,
  exportBatchCardsZipWithManifest,
  generateCardPrintPdfBlob,
  renderCardPrintPngBlob,
  renderFoilSpotMaskPngBlob,
  type BatchCardExportItem,
  type PrintDpi,
} from '../../../lib/cards/cardExporter';
import {
  generateCardBarcodeSvg,
  generateCardQrSvg,
} from '../../../lib/cards/identifiers';
import {
  downloadBlobFile,
  buildVerificationUrl,
} from '../../../utils/autoIdEngine';
import {
  getAutoIdHardwareProfile,
  isWebNfcSupported,
  startWebNfcSession,
  writeWebNfcTag,
  type ParsedNdefRecord,
} from '../../../services/scanBus';
import {
  selectCurrentBusinessConfigFromState,
  selectCurrentBusinessFromState,
  selectCurrentCardBrandingFromState,
  selectCurrentClientCardEventsFromState,
  selectCurrentClientCardsFromState,
  shallowEqualObjects,
  useAtriumActions,
  useAtriumSelector,
} from '../../../services/store';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import type { CrmCredential, CrmCredentialType } from '../../../types/index';
import type { ClientSmartPassSubject } from '../autoid/ClientSmartPassModal';
import { ShareArtifactModal } from '../../modals/ShareArtifactModal';
import { CardCanvasPreview, type CardCanvasPreviewHandle } from './CardCanvasPreview';
import { SendEmailSidePanel } from '../messaging/SendEmailSidePanel';
import { ClickToWhatsAppButton } from '../messaging/ClickToWhatsAppButton';
import { deleteSiteAssetByUrl, uploadSanitizedLogoToSiteAssets } from '../../../utils/logoStorageHelper';
import { formatDisclosureSummary } from '../../../utils/modalDisclosure';

export interface CardStudioModalBodyProps {
  subject: ClientSmartPassSubject;
  subjects?: ClientSmartPassSubject[];
  locale: 'en' | 'fr' | 'ar';
  credentials?: CrmCredential[];
  onBindCredential?: (params: {
    type: CrmCredentialType;
    value: string;
    label?: string;
  }) => Promise<void> | void;
  onRevokeCredential?: (credentialIdOrType: string) => Promise<void> | void;
  showToast: (msg: string) => void;
  onClose: () => void;
}

type StudioTab = 'studio' | 'templates' | 'hardware';

function resolveDefaultLayout(): 'cr80' | 'thermal80' | 'a4_8up' {
  const hw = getAutoIdHardwareProfile();
  if (hw.defaultLabelSize === '80mm') return 'thermal80';
  if (hw.defaultLabelSize === 'a4_24up') return 'a4_8up';
  return 'cr80';
}

export const CardStudioModalBody: React.FC<CardStudioModalBodyProps> = ({
  subject,
  subjects,
  locale,
  credentials = [],
  onBindCredential,
  onRevokeCredential,
  showToast,
  onClose,
}) => {
  const { currentBusiness, currentBusinessConfig, activeMembershipRole, branding, clientCards, clientCardEvents } = useAtriumSelector(
    (s) => ({
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      activeMembershipRole: s.activeMembershipRole,
      branding: selectCurrentCardBrandingFromState(s),
      clientCards: selectCurrentClientCardsFromState(s),
      clientCardEvents: selectCurrentClientCardEventsFromState(s),
    }),
    shallowEqualObjects
  );
  const studioCapabilities = useMemo(
    () =>
      resolveCategoryCapabilities(
        subject.vertical || currentBusiness?.category || 'membership_session',
        activeMembershipRole || 'owner',
        currentBusinessConfig
      ),
    [subject.vertical, currentBusiness?.category, activeMembershipRole, currentBusinessConfig]
  );
  const allowedBatchFormats = useMemo<Array<'cr80' | 'thermal80' | 'a4_8up'>>(() => {
    const out: Array<'cr80' | 'thermal80' | 'a4_8up'> = [];
    if (studioCapabilities.channels.clientCardCr80) out.push('cr80');
    if (studioCapabilities.channels.thermal80mm) out.push('thermal80');
    if (studioCapabilities.channels.a4Doc) out.push('a4_8up');
    return out.length > 0 ? out : ['a4_8up'];
  }, [
    studioCapabilities.channels.clientCardCr80,
    studioCapabilities.channels.thermal80mm,
    studioCapabilities.channels.a4Doc,
  ]);

  const {
    issueClientCard,
    updateClientCard,
    revokeClientCard,
    reissueClientCard,
    recordClientCardEvent,
    updateBusinessCardBranding,
  } = useAtriumActions();

  const isAr = locale === 'ar';
  const isEn = locale === 'en';
  const L = useCallback(
    (en: string, fr: string, ar: string) =>
      locale === 'ar' ? ar : locale === 'en' ? en : fr,
    [locale]
  );

  const isBatchMode = Boolean(subjects && subjects.length > 1);
  const [activeTab, setActiveTab] = useState<StudioTab>('studio');
  const [printLayout, setPrintLayout] = useState<'cr80' | 'thermal80' | 'a4_8up'>(() =>
    subjects && subjects.length > 1 ? 'a4_8up' : resolveDefaultLayout()
  );
  const [cardSide, setCardSide] = useState<'front' | 'back' | 'both'>('both');
  const [exportDpi, setExportDpi] = useState<PrintDpi>(300);
  const [withBleed, setWithBleed] = useState(true);
  const [showGuides, setShowGuides] = useState(false);
  const [rtlPreview, setRtlPreview] = useState(isAr);
  const [includeFoilMask, setIncludeFoilMask] = useState(false); // strictly OFF by default
  const [showPrintSpecs, setShowPrintSpecs] = useState(false);
  const [showCardSharing, setShowCardSharing] = useState(false);

  // Active CardRecord for single subject
  const matchingSubjectCards = useMemo(
    () => clientCards.filter((c) => c.clientId === subject.id),
    [clientCards, subject.id]
  );
  const activeCard: CardRecord | null = useMemo(
    () => matchingSubjectCards.find((c) => c.status === 'active') || matchingSubjectCards[0] || null,
    [matchingSubjectCards]
  );

  const suggestedTpl = useMemo(
    () => getSuggestedTemplateForVertical(subject.vertical || currentBusiness?.category || 'membership_session'),
    [subject.vertical, currentBusiness?.category]
  );

  // Draft customization state seeded from issued card -> business branding -> vertical default
  const [templateKey, setTemplateKey] = useState<string>(
    () => activeCard?.templateKey || branding.defaultTemplateKey || suggestedTpl.key
  );
  const [seriesTab, setSeriesTab] = useState<CardSeries>(
    () => getCardTemplateByKey(activeCard?.templateKey || branding.defaultTemplateKey || suggestedTpl.key).series
  );
  const [brandHex, setBrandHex] = useState<string>(
    () => activeCard?.brandHex || branding.brandHex || DEFAULT_ATRIUM_BRAND_HEX
  );
  const [hexInput, setHexInput] = useState<string>(
    () => activeCard?.brandHex || branding.brandHex || DEFAULT_ATRIUM_BRAND_HEX
  );
  const [displayName, setDisplayName] = useState<string>(
    () => activeCard?.displayName || subject.branchName || branding.displayName
  );
  const [kindLabel, setKindLabel] = useState<string>(
    () => activeCard?.kindLabel || subject.roleLabel || getCardTemplateByKey(branding.defaultTemplateKey).defaultSampleKind
  );
  const [validUntil, setValidUntil] = useState<string>(
    () => activeCard?.validUntil || subject.validUntil || ''
  );
  const [logoUrl, setLogoUrl] = useState<string>(
    () => activeCard?.logoUrl ?? branding.logoUrl ?? ''
  );
  const [logoHasTransparency, setLogoHasTransparency] = useState<boolean>(
    () => Boolean(activeCard?.logoHasTransparency ?? branding.logoHasTransparency)
  );
  const [logoEngraved, setLogoEngraved] = useState<boolean>(
    () => Boolean(activeCard?.logoEngraved ?? branding.logoEngraved)
  );
  const [baseLogoStyle, setBaseLogoStyle] = useState<CardLogoStyle>(
    () => activeCard?.baseLogoStyle || branding.baseLogoStyle || 'square_mono'
  );
  const [baseTypography, setBaseTypography] = useState<CardTypographyPreset>(
    () => activeCard?.baseTypography || branding.baseTypography || 'atrium'
  );
  const [baseUppercase, setBaseUppercase] = useState<boolean>(
    () => (activeCard?.baseUppercase ?? branding.baseUppercase) !== false
  );
  const [logoError, setLogoError] = useState<string | null>(null);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);

  // Sync draft when activeCard changes across clients
  const syncedCardRef = useRef<string>(`${subject.id}:${activeCard?.id || 'draft'}`);
  useEffect(() => {
    const sig = `${subject.id}:${activeCard?.id || 'draft'}`;
    if (syncedCardRef.current === sig) return;
    syncedCardRef.current = sig;
    const nextTpl = activeCard?.templateKey || branding.defaultTemplateKey || suggestedTpl.key;
    setTemplateKey(nextTpl);
    setSeriesTab(getCardTemplateByKey(nextTpl).series);
    const nextHex = activeCard?.brandHex || branding.brandHex || DEFAULT_ATRIUM_BRAND_HEX;
    setBrandHex(nextHex);
    setHexInput(nextHex);
    setDisplayName(activeCard?.displayName || subject.branchName || branding.displayName);
    setKindLabel(activeCard?.kindLabel || subject.roleLabel || getCardTemplateByKey(nextTpl).defaultSampleKind);
    setValidUntil(activeCard?.validUntil || subject.validUntil || '');
    setLogoUrl(activeCard?.logoUrl ?? branding.logoUrl ?? '');
    setLogoHasTransparency(Boolean(activeCard?.logoHasTransparency ?? branding.logoHasTransparency));
    setLogoEngraved(Boolean(activeCard?.logoEngraved ?? branding.logoEngraved));
    setBaseLogoStyle(activeCard?.baseLogoStyle || branding.baseLogoStyle || 'square_mono');
    setBaseTypography(activeCard?.baseTypography || branding.baseTypography || 'atrium');
    setBaseUppercase((activeCard?.baseUppercase ?? branding.baseUppercase) !== false);
    setIncludeFoilMask(false);
  }, [activeCard, branding, subject, suggestedTpl.key]);

  useEffect(() => {
    if (subjects && subjects.length > 1) {
      setPrintLayout(
        allowedBatchFormats.includes('a4_8up') ? 'a4_8up' : allowedBatchFormats[0]
      );
    }
  }, [subjects, allowedBatchFormats]);

  useEffect(() => {
    if (activeTab === 'hardware' && !studioCapabilities.channels.webNfc) {
      setActiveTab('studio');
    }
  }, [activeTab, studioCapabilities.channels.webNfc]);

  useEffect(() => {
    if (isBatchMode && !allowedBatchFormats.includes(printLayout)) {
      setPrintLayout(allowedBatchFormats[0]);
    }
  }, [isBatchMode, allowedBatchFormats, printLayout]);

  const activeTemplate = useMemo(() => getCardTemplateByKey(templateKey), [templateKey]);
  const contrastEval = useMemo(
    () => resolveBrandColorForTemplate(brandHex, activeTemplate),
    [brandHex, activeTemplate]
  );

  useEffect(() => {
    if (!activeTemplate.supportsFoil && includeFoilMask) {
      setIncludeFoilMask(false);
    }
  }, [activeTemplate.supportsFoil, includeFoilMask]);

  const frontPreviewRef = useRef<CardCanvasPreviewHandle>(null);
  const backPreviewRef = useRef<CardCanvasPreviewHandle>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const activeCardNumber = useMemo(
    () =>
      activeCard?.cardNumber ||
      normalizeCardNumber(
        subject.barcodeValue || subject.codeNumber,
        `${currentBusiness?.id || ''}:${subject.id}`
      ),
    [activeCard?.cardNumber, subject.barcodeValue, subject.codeNumber, subject.id, currentBusiness?.id]
  );

  const activeNfc = useMemo(() => {
    const cred = credentials.find((c) => c.credentialType === 'nfc_uid' && c.status === 'active');
    return activeCard?.nfcUid || cred?.credentialValue || subject.nfcUid || '';
  }, [activeCard?.nfcUid, credentials, subject.nfcUid]);

  const [nfcInput, setNfcInput] = useState(activeNfc || '');
  useEffect(() => {
    setNfcInput(activeNfc || '');
  }, [activeNfc]);

  const activeQrPayload = useMemo(() => {
    if (activeCard?.qrShortUrl) return activeCard.qrShortUrl;
    if (subject.qrToken && !subject.qrToken.includes(':')) {
      return buildCardShortUrl(subject.qrToken);
    }
    if (subject.qrToken) return buildVerificationUrl(subject.qrToken);
    return buildCardShortUrl(
      subject.id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12).toUpperCase() || 'PREVIEW'
    );
  }, [activeCard?.qrShortUrl, subject.qrToken, subject.id]);

  const cardEvents = useMemo(
    () =>
      activeCard
        ? clientCardEvents.filter((ev) => ev.cardId === activeCard.id).slice(0, 8)
        : [],
    [activeCard, clientCardEvents]
  );

  const effectiveLocale: CardLocale =
    rtlPreview || (activeTemplate.series === 0 && baseTypography === 'arabic_rtl')
      ? 'ar'
      : locale;

  const buildRenderInput = useCallback(
    (side: 'front' | 'back'): CardRenderInput => {
      const qrSvg = side === 'front' ? generateCardQrSvg(activeQrPayload) : '';
      const barcodeSvg = side === 'back' ? generateCardBarcodeSvg(activeCardNumber) : undefined;
      return {
        templateKey: activeTemplate.key,
        side,
        brandHex: contrastEval.brandHex,
        brandEffectiveHex: contrastEval.brandEffectiveHex,
        logo: logoUrl
          ? {
              url: logoUrl,
              hasTransparency: logoHasTransparency,
              engraved: logoEngraved,
            }
          : null,
        businessName: displayName,
        clientName: subject.fullName,
        clientNumber: activeCardNumber,
        kindLabel,
        validUntil: validUntil || undefined,
        returnAddress: branding.returnAddress,
        returnPhone: branding.returnPhone,
        qrSvg,
        barcodeSvg,
        nfc: { fitted: Boolean(activeCard?.nfcFitted ?? (activeNfc || true)) },
        locale: effectiveLocale,
        baseLogoStyle,
        baseTypography,
        baseUppercase,
      };
    },
    [
      activeQrPayload,
      activeCardNumber,
      activeTemplate.key,
      contrastEval.brandHex,
      contrastEval.brandEffectiveHex,
      logoUrl,
      logoHasTransparency,
      logoEngraved,
      displayName,
      subject.fullName,
      kindLabel,
      validUntil,
      branding.returnAddress,
      branding.returnPhone,
      activeCard?.nfcFitted,
      activeNfc,
      effectiveLocale,
      baseLogoStyle,
      baseTypography,
      baseUppercase,
    ]
  );

  // Scrubber & state commit handlers
  const handleScrubColor = (rawHex: string) => {
    const clean = normalizeHex(rawHex, brandHex);
    frontPreviewRef.current?.scrubBrandColor(clean);
    backPreviewRef.current?.scrubBrandColor(clean);
    setHexInput(clean);
  };

  const handleCommitColor = (rawHex: string) => {
    const clean = normalizeHex(rawHex, brandHex);
    setBrandHex(clean);
    setHexInput(clean);
  };

  const handleLogoPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLogoError(null);
    setIsUploadingLogo(true);
    try {
      const res = await processUploadedLogoFile(file);
      if (!res.ok || !res.dataUrl) {
        setLogoError(res.error || L('Invalid logo file.', 'Logo invalide.', 'ملف الشعار غير صالح.'));
      } else {
        const resolvedUrl = await uploadSanitizedLogoToSiteAssets({
          processed: res,
          accountId: currentBusiness?.accountId || '',
          businessId: currentBusiness?.id || '',
          previousLogoUrl: logoUrl,
          prefix: 'card_logo',
        });
        setLogoUrl(resolvedUrl);
        setLogoHasTransparency(Boolean(res.hasTransparency));
        showToast(L('Logo applied to card', 'Logo appliqué à la carte', 'تم تطبيق الشعار'));
      }
    } finally {
      setIsUploadingLogo(false);
    }
  };

  const [isIssuing, setIsIssuing] = useState(false);
  const handleIssueOrUpdateCard = async () => {
    setIsIssuing(true);
    try {
      if (!activeCard) {
        const created = await issueClientCard({
          clientId: subject.id,
          clientName: subject.fullName,
          vertical: subject.vertical || currentBusiness?.category || 'membership_session',
          templateKey: activeTemplate.key,
          brandHex: contrastEval.brandHex,
          logoUrl: logoUrl || null,
          logoHasTransparency,
          logoEngraved,
          displayName,
          kindLabel,
          cardNumber: activeCardNumber,
          nfcUid: activeNfc || null,
          nfcFitted: Boolean(activeNfc || true),
          validUntil: validUntil || null,
          baseLogoStyle,
          baseTypography,
          baseUppercase,
        });
        if (onBindCredential && created.qrShortUrl) {
          await onBindCredential({
            type: 'qr',
            value: created.qrShortUrl,
            label: `${subject.fullName} Card`,
          });
        }
        showToast(
          `${L('Card issued', 'Carte émise', 'تم إصدار البطاقة')} · #${created.cardNumber}`
        );
      } else {
        updateClientCard(activeCard.id, {
          templateKey: activeTemplate.key,
          brandHex: contrastEval.brandHex,
          logoUrl: logoUrl || null,
          logoHasTransparency,
          logoEngraved,
          displayName,
          kindLabel,
          validUntil: validUntil || null,
          baseLogoStyle,
          baseTypography,
          baseUppercase,
        });
        showToast(L('Card design updated', 'Carte mise à jour', 'تم تحديث البطاقة'));
      }
    } finally {
      setIsIssuing(false);
    }
  };

  const handleSaveBusinessDefault = () => {
    updateBusinessCardBranding({
      defaultTemplateKey: activeTemplate.key,
      brandHex: contrastEval.brandHex,
      displayName: displayName.trim().slice(0, 40) || branding.displayName,
      logoUrl: logoUrl || undefined,
      logoHasTransparency,
      logoEngraved,
      baseLogoStyle,
      baseTypography,
      baseUppercase,
      proofAcknowledgedAt: new Date().toISOString(),
    });
    showToast(
      L(
        'Saved as default business card design',
        'Enregistré comme modèle par défaut de l’entreprise',
        'تم الحفظ كتصميم افتراضي للمؤسسة'
      )
    );
  };

  const handleRevokeCard = async () => {
    if (activeCard) {
      await revokeClientCard(activeCard.id, 'lost_or_manual_revoke');
    }
    if (onRevokeCredential) {
      const targetCred = credentials.find((c) => c.status === 'active');
      if (targetCred) {
        await onRevokeCredential(targetCred.id);
      }
    }
    showToast(L('Card revoked immediately', 'Carte révoquée immédiatement', 'تم إلغاء البطاقة فوراً'));
  };

  const handleReissueCard = async () => {
    if (!activeCard) return;
    const rotated = await reissueClientCard(activeCard.id);
    if (rotated?.qrShortUrl && onBindCredential) {
      await onBindCredential({
        type: 'qr',
        value: rotated.qrShortUrl,
        label: `${subject.fullName} Card (R${rotated.rotation})`,
      });
    }
    showToast(
      `${L('Card reissued · Old QR invalidated', 'Carte réémise · Ancien QR invalidé', 'تمت إعادة الإصدار وإبطال الرمز السابق')}`
    );
  };

  // Exports
  const [isExporting, setIsExporting] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ done: number; total: number } | null>(null);
  const batchAbortRef = useRef<AbortController | null>(null);
  const [copied, setCopied] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [emailPanelOpen, setEmailPanelOpen] = useState(false);

  const extractedCardToken = useMemo(() => {
    if (activeQrPayload.includes('/c/')) {
      return activeQrPayload.split('/c/')[1]?.split(/[?#]/)[0] || null;
    }
    return subject.qrToken && !subject.qrToken.includes(':') ? subject.qrToken : null;
  }, [activeQrPayload, subject.qrToken]);

  const handleCopyShortUrl = () => {
    try {
      void navigator.clipboard?.writeText(activeQrPayload);
    } catch (err) {
      void err;
    }
    setCopied(true);
    showToast(`${L('Card URL copied', 'Lien copié', 'تم نسخ الرابط')}: ${activeQrPayload}`);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadPng = async (side: 'front' | 'back') => {
    setIsExporting(true);
    try {
      const blob = await renderCardPrintPngBlob(buildRenderInput(side), exportDpi, withBleed);
      downloadBlobFile(blob, `atrium-card-${activeCardNumber}-${side}-${exportDpi}dpi.png`);
      if (activeCard) {
        recordClientCardEvent(activeCard.id, 'printed', { format: 'png', side, dpi: exportDpi });
      }
      showToast(
        `${L('Print PNG exported', 'PNG imprimable exporté', 'تم تصدير PNG')} (${exportDpi} dpi)`
      );
    } catch {
      showToast(L('PNG export failed', 'Échec export PNG', 'فشل تصدير PNG'));
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadPdf = async () => {
    setIsExporting(true);
    try {
      const blob = await generateCardPrintPdfBlob(
        buildRenderInput('front'),
        buildRenderInput('back'),
        { dpi: exportDpi, withBleed }
      );
      downloadBlobFile(blob, `atrium-card-${activeCardNumber}-cr80-print.pdf`);
      if (activeCard) {
        recordClientCardEvent(activeCard.id, 'printed', {
          format: 'pdf',
          dpi: exportDpi,
          withBleed,
        });
      }
      showToast(L('CR80 Print PDF downloaded', 'PDF CR80 téléchargé', 'تم تحميل ملف PDF'));
    } catch {
      showToast(L('PDF export failed', 'Échec export PDF', 'فشل تصدير PDF'));
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadSvg = (side: 'front' | 'back') => {
    const svg = buildStandaloneCardSvgDocument(buildRenderInput(side), { withBleed });
    downloadBlobFile(
      new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
      `atrium-card-${activeCardNumber}-${side}.svg`
    );
    showToast(L('Card SVG exported', 'Carte SVG exportée', 'تم تصدير SVG'));
  };

  const handleDownloadFoilMask = async () => {
    if (!activeTemplate.supportsFoil) return;
    setIsExporting(true);
    try {
      const blob = await renderFoilSpotMaskPngBlob(buildRenderInput('front'), exportDpi);
      downloadBlobFile(blob, `atrium-card-${activeCardNumber}-foil-mask-${exportDpi}dpi.png`);
      showToast(L('Foil separation mask exported', 'Masque dorure exporté', 'تم تصدير قناع الفويل'));
    } catch {
      showToast(L('Foil mask export failed', 'Échec export masque dorure', 'فشل تصدير قناع الفويل'));
    } finally {
      setIsExporting(false);
    }
  };

  const handleBatchZipExport = async () => {
    const targetList = subjects && subjects.length > 0 ? subjects : [subject];
    const abort = new AbortController();
    batchAbortRef.current = abort;
    setIsExporting(true);
    setBatchProgress({ done: 0, total: targetList.length });
    try {
      const items: BatchCardExportItem[] = targetList.map((item) => {
        const matched = clientCards.find((c) => c.clientId === item.id && c.status === 'active')
          || clientCards.find((c) => c.clientId === item.id);
        const tplKey = matched?.templateKey || activeTemplate.key;
        const tpl = getCardTemplateByKey(tplKey);
        const cardNum =
          matched?.cardNumber ||
          normalizeCardNumber(item.barcodeValue || item.codeNumber, `${currentBusiness?.id || ''}:${item.id}`);
        const hex = matched?.brandHex || contrastEval.brandHex;
        const ce = resolveBrandColorForTemplate(hex, tpl);
        const qr =
          matched?.qrShortUrl ||
          (item.qrToken ? buildVerificationUrl(item.qrToken) : buildCardShortUrl(cardNum));
        const bName = matched?.displayName || displayName;
        const kLabel = matched?.kindLabel || item.roleLabel || tpl.defaultSampleKind;
        const logoObj =
          (matched?.logoUrl ?? logoUrl)
            ? {
                url: (matched?.logoUrl ?? logoUrl) as string,
                hasTransparency: matched?.logoHasTransparency ?? logoHasTransparency,
                engraved: matched?.logoEngraved ?? logoEngraved,
              }
            : null;
        return {
          cardId: matched?.id || item.id,
          clientId: item.id,
          clientName: item.fullName,
          cardNumber: cardNum,
          templateKey: tpl.key,
          brandHex: ce.brandHex,
          brandEffectiveHex: ce.brandEffectiveHex,
          nfcUid: matched?.nfcUid || item.nfcUid || undefined,
          frontInput: {
            templateKey: tpl.key,
            side: 'front',
            brandHex: ce.brandHex,
            brandEffectiveHex: ce.brandEffectiveHex,
            logo: logoObj,
            businessName: bName,
            clientName: item.fullName,
            clientNumber: cardNum,
            kindLabel: kLabel,
            validUntil: matched?.validUntil || item.validUntil || undefined,
            returnAddress: branding.returnAddress,
            returnPhone: branding.returnPhone,
            qrSvg: generateCardQrSvg(qr),
            nfc: { fitted: Boolean(matched?.nfcFitted ?? true) },
            locale: effectiveLocale,
            baseLogoStyle: matched?.baseLogoStyle ?? baseLogoStyle,
            baseTypography: matched?.baseTypography ?? baseTypography,
            baseUppercase: matched?.baseUppercase ?? baseUppercase,
          },
          backInput: {
            templateKey: tpl.key,
            side: 'back',
            brandHex: ce.brandHex,
            brandEffectiveHex: ce.brandEffectiveHex,
            logo: logoObj,
            businessName: bName,
            clientName: item.fullName,
            clientNumber: cardNum,
            kindLabel: kLabel,
            validUntil: matched?.validUntil || item.validUntil || undefined,
            returnAddress: branding.returnAddress,
            returnPhone: branding.returnPhone,
            qrSvg: '',
            barcodeSvg: generateCardBarcodeSvg(cardNum),
            nfc: { fitted: Boolean(matched?.nfcFitted ?? true) },
            locale: effectiveLocale,
            baseLogoStyle: matched?.baseLogoStyle ?? baseLogoStyle,
            baseTypography: matched?.baseTypography ?? baseTypography,
            baseUppercase: matched?.baseUppercase ?? baseUppercase,
          },
        };
      });

      const zipBlob = await exportBatchCardsZipWithManifest(items, {
        dpi: exportDpi,
        withBleed,
        includeFoilMask: includeFoilMask && activeTemplate.supportsFoil,
        signal: abort.signal,
        onProgress: (done, total) => setBatchProgress({ done, total }),
      });
      downloadBlobFile(zipBlob, `atrium-cards-batch-${items.length}-${exportDpi}dpi.zip`);
      showToast(
        `${L('Batch ZIP & manifest CSV downloaded', 'Archive ZIP + manifest.csv téléchargés', 'تم تحميل ملف ZIP و manifest.csv')}`
      );
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        showToast(L('Batch export cancelled', 'Export lot annulé', 'تم إلغاء التصدير'));
      } else {
        showToast(L('Batch export failed', 'Échec export lot', 'فشل التصدير'));
      }
    } finally {
      setIsExporting(false);
      setBatchProgress(null);
      batchAbortRef.current = null;
    }
  };

  // Hardware / NFC Enrollment
  const [nfcListening, setNfcListening] = useState(false);
  const [nfcWriting, setNfcWriting] = useState(false);
  const [inspectedNdef, setInspectedNdef] = useState<{
    uid: string;
    records: ParsedNdefRecord[];
  } | null>(null);

  const handleBindNfcManual = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = nfcInput.trim().toUpperCase();
    if (!clean) return;
    if (activeCard) {
      updateClientCard(activeCard.id, { nfcUid: clean, nfcFitted: true });
    }
    if (onBindCredential) {
      await onBindCredential({
        type: 'nfc_uid',
        value: clean,
        label: `${subject.fullName} NFC`,
      });
    }
    showToast(`${L('NFC UID bound', 'UID NFC lié', 'تم ربط معرّف NFC')}: ${clean}`);
  };

  const handleTapNfcBind = async () => {
    setNfcListening(true);
    const stop = await startWebNfcSession({
      onTagRead: async ({ uid, ndefRecords }) => {
        setNfcListening(false);
        setInspectedNdef({ uid, records: ndefRecords });
        setNfcInput(uid);
        stop();
        if (activeCard) {
          updateClientCard(activeCard.id, { nfcUid: uid, nfcFitted: true });
        }
        await onBindCredential?.({
          type: 'nfc_uid',
          value: uid,
          label: `${subject.fullName} NFC`,
        });
        showToast(`${L('NFC UID bound', 'UID NFC lié', 'تم ربط بطاقة NFC')}: ${uid}`);
      },
      onError: (msg) => {
        setNfcListening(false);
        showToast(msg);
      },
    });
  };

  const handleWriteNfc = async () => {
    setNfcWriting(true);
    const res = await writeWebNfcTag({
      token: activeQrPayload,
      url: activeQrPayload,
    });
    setNfcWriting(false);
    if (res.ok) {
      if (activeCard) {
        updateClientCard(activeCard.id, {
          nfcFitted: true,
          nfcNdefWrittenAt: new Date().toISOString(),
        });
      }
      showToast(
        L(
          'Card short URL written to NFC tag & recorded',
          'Lien carte écrit sur tag NFC et enregistré',
          'تمت كتابة رابط البطاقة على NFC وتسجيله'
        )
      );
    } else {
      showToast(res.error || L('NFC write failed', 'Échec écriture NFC', 'فشلت الكتابة على NFC'));
    }
  };

  const visibleTemplates = useMemo(
    () => CARD_TEMPLATE_REGISTRY.filter((t) => t.series === seriesTab),
    [seriesTab]
  );

  const renderedBatchSubjects = useMemo(() => {
    if (subjects && subjects.length > 0) return subjects;
    const count = printLayout === 'a4_8up' ? 8 : 1;
    return Array.from({ length: count }, () => subject);
  }, [subjects, printLayout, subject]);

  const printFormatClass =
    printLayout === 'cr80'
      ? 'print-format-cr80'
      : printLayout === 'thermal80'
      ? 'print-format-80mm'
      : 'print-format-a4';

  return (
    <>
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        data-sq="panel"
        data-sq-border="solid"
        className={`bg-[var(--atr-pop)] text-[var(--ink)] w-full flex flex-col max-h-[92dvh] overflow-hidden print:max-h-none print:border-none ${printFormatClass}`}
      >
        {/* Top Studio Bar */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 bg-[var(--hero)] text-[var(--hero-t)] shrink-0 print:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--pri)]"><CreditCard size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
            <div className="min-w-0">
              <h3 className="t-small font-semibold truncate">
                {isBatchMode
                  ? `${L('Batch Print Studio', 'Impression en lot', 'طباعة مجموعة بطاقات')} (${renderedBatchSubjects.length})`
                  : `${subject.fullName} · ${isAr ? activeTemplate.nameAr : isEn ? activeTemplate.name : activeTemplate.nameFr}`}
              </h3>
              <div className="text-[11px] font-mono text-[var(--hero-m)] truncate">
                #{activeCardNumber} · {activeCard ? activeCard.status.toUpperCase() : 'DRAFT'}
                {activeCard?.nfcNdefWrittenAt ? ' · NDEF WRITTEN' : ''}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={L('Close', 'Fermer', 'إغلاق')}
            className="p-2 rounded-full text-[var(--hero-t)]/75 hover:text-[var(--hero-t)] hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        {/* Studio Navigation & Collapsible Print Specs */}
        <div className="px-5 py-2.5 border-b border-[var(--atr-divider)] bg-[var(--panel)] shrink-0 print:hidden space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {!isBatchMode ? (
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: 'studio' as const, label: L('Design & Issue', 'Édition & Émission', 'التصميم والإصدار') },
                    { id: 'templates' as const, label: L('80 Templates', '80 Modèles', '80 قالباً') },
                    ...(studioCapabilities.channels.webNfc
                      ? [{ id: 'hardware' as const, label: 'NFC' }]
                      : []),
                  ]
                ).map((t) => (
                  <Button
                    key={t.id}
                    type="button"
                    tone={activeTab === t.id ? 'accent' : 'soft'}
                    size={30}
                    onClick={() => setActiveTab(t.id)}
                  >
                    {t.id === 'templates' && <Layers size={16} strokeWidth={2} aria-hidden="true" className="mr-1" />}
                    {t.id === 'hardware' && <Nfc size={16} strokeWidth={2} aria-hidden="true" className="mr-1" />}
                    {t.label}
                  </Button>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                {allowedBatchFormats.map((fmt) => (
                  <Button
                    key={fmt}
                    type="button"
                    tone={printLayout === fmt ? 'accent' : 'soft'}
                    size={30}
                    onClick={() => setPrintLayout(fmt)}
                  >
                    {fmt === 'cr80'
                      ? 'CR80'
                      : fmt === 'thermal80'
                      ? '80mm'
                      : L('A4 8-Up', 'Planche A4', 'ورقة A4')}
                  </Button>
                ))}
              </div>
            )}

            <button
              type="button"
              aria-expanded={showPrintSpecs}
              onClick={() => setShowPrintSpecs((p) => !p)}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[var(--r-ctl,10px)] bg-[var(--card)] border border-[var(--atr-divider)] t-cap text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
            >
              <span className="font-semibold">{L('Print Specs', 'Spécifications', 'مواصفات الطباعة')}</span>
              {!showPrintSpecs && (
                <span className="text-[var(--muted)] tabular-nums">
                  {formatDisclosureSummary([
                    `${exportDpi} dpi`,
                    withBleed ? L('3mm Bleed', 'Fond perdu 3mm', 'هامش 3 مم') : '',
                    includeFoilMask && activeTemplate.supportsFoil ? L('Foil', 'Dorure', 'ذهبي') : '',
                  ])}
                </span>
              )}
              <ChevronDown
                size={14}
                strokeWidth={2}
                aria-hidden="true"
                className={`text-[var(--muted)] transition-transform ${showPrintSpecs ? 'rotate-180' : ''}`}
              />
            </button>
          </div>

          {showPrintSpecs && (
            <div className="pt-2 border-t border-[var(--atr-divider)] flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-1.5">
                {([300, 600] as const).map((d) => (
                  <Button
                    key={d}
                    type="button"
                    tone={exportDpi === d ? 'accent' : 'soft'}
                    size={28}
                    onClick={() => setExportDpi(d)}
                  >
                    {d} dpi
                  </Button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-[var(--ink)]">
                  <LiveSwitch
                    checked={withBleed}
                    aria-label="Bleed 3mm"
                    onCheckedChange={setWithBleed}
                  />
                  <span>{L('3mm Bleed', 'Fond perdu 3mm', 'هامش 3 مم')}</span>
                </label>

                {activeTemplate.supportsFoil && (
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-amber-800 dark:text-amber-300">
                    <LiveSwitch
                      checked={includeFoilMask}
                      aria-label="Metallic foil mask"
                      onCheckedChange={setIncludeFoilMask}
                    />
                    <span>{L('Foil Mask', 'Masque dorure', 'قناع معدني')}</span>
                  </label>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Progress Bar when generating Batch ZIP */}
        {batchProgress && (
          <div className="px-5 py-2 bg-amber-50 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-800 flex items-center justify-between gap-3 text-xs print:hidden">
            <span className="font-medium text-amber-900 dark:text-amber-200">
              {L('Rendering print files & ZIP...', 'Rendu des cartes & archive ZIP...', 'جارٍ تجهيز الملفات...')}{' '}
              {batchProgress.done}/{batchProgress.total}
            </span>
            <Button
              type="button"
              tone="soft"
              size={28}
              onClick={() => batchAbortRef.current?.abort()}
            >
              {L('Cancel', 'Annuler', 'إلغاء')}
            </Button>
          </div>
        )}

        {/* Foil Warning (strictly visible only if user enables metallic foil mask) */}
        {includeFoilMask && activeTemplate.supportsFoil && (
          <div className="mx-5 mt-3 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 px-3.5 py-2 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2 print:hidden">
            <div className="flex items-center gap-2">
              <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
              <span>
                {L(
                  'Conductive metallic foil blocks NFC signals if placed over the antenna. Our spot mask keeps the QR and NFC antenna zones clear; confirm placement with your card printer.',
                  'La dorure métallique conductrice perturbe l’antenne NFC si elle la recouvre. Le masque libère les zones QR et NFC ; validez avec votre imprimeur.',
                  'الرقائق المعدنية قد تعيق إشارة NFC. قناع الفويل يترك مناطق QR و NFC فارغة؛ تأكد مع المطبعة.'
                )}
              </span>
            </div>
            {!isBatchMode && (
              <Button
                type="button"
                tone="soft"
                size={28}
                disabled={isExporting}
                onClick={() => void handleDownloadFoilMask()}
              >
                {L('Export Foil Mask PNG', 'Exporter Masque PNG', 'تصدير قناع PNG')}
              </Button>
            )}
          </div>
        )}

        {/* Main Scrollable Content */}
        <div className="overflow-y-auto flex-1 p-5 space-y-5 print:p-0 print:overflow-visible">
          {isBatchMode ? (
            <div
              className={
                printLayout === 'a4_8up'
                  ? 'grid grid-cols-1 md:grid-cols-2 gap-4'
                  : 'space-y-4 max-w-[340px] mx-auto'
              }
            >
              {renderedBatchSubjects.map((item, idx) => {
                const matched = clientCards.find((c) => c.clientId === item.id && c.status === 'active')
                  || clientCards.find((c) => c.clientId === item.id);
                const tpl = getCardTemplateByKey(matched?.templateKey || activeTemplate.key);
                const cardNum =
                  matched?.cardNumber ||
                  normalizeCardNumber(item.barcodeValue || item.codeNumber, `${currentBusiness?.id || ''}:${item.id}`);
                const qr =
                  matched?.qrShortUrl ||
                  (item.qrToken ? buildVerificationUrl(item.qrToken) : buildCardShortUrl(cardNum));
                return (
                  <div
                    key={`${item.id}_${idx}`}
                    className="p-3 rounded-xl border border-[var(--line)] bg-[var(--panel)] flex flex-col gap-3 items-center break-inside-avoid"
                  >
                    <CardCanvasPreview
                      templateKey={tpl.key}
                      side="front"
                      brandHex={matched?.brandHex || contrastEval.brandHex}
                      logoUrl={matched?.logoUrl ?? logoUrl}
                      logoHasTransparency={matched?.logoHasTransparency ?? logoHasTransparency}
                      logoEngraved={matched?.logoEngraved ?? logoEngraved}
                      businessName={matched?.displayName || displayName}
                      clientName={item.fullName}
                      cardNumber={cardNum}
                      kindLabel={matched?.kindLabel || item.roleLabel || tpl.defaultSampleKind}
                      returnAddress={branding.returnAddress}
                      returnPhone={branding.returnPhone}
                      validUntil={matched?.validUntil || item.validUntil}
                      qrPayload={qr}
                      nfcFitted={Boolean(matched?.nfcFitted ?? true)}
                      locale={effectiveLocale}
                      baseLogoStyle={matched?.baseLogoStyle ?? baseLogoStyle}
                      baseTypography={matched?.baseTypography ?? baseTypography}
                      baseUppercase={matched?.baseUppercase ?? baseUppercase}
                      widthPx={268}
                      lazy={true}
                      instanceId={`batch_${idx}_f`}
                    />
                    <CardCanvasPreview
                      templateKey={tpl.key}
                      side="back"
                      brandHex={matched?.brandHex || contrastEval.brandHex}
                      logoUrl={matched?.logoUrl ?? logoUrl}
                      logoHasTransparency={matched?.logoHasTransparency ?? logoHasTransparency}
                      logoEngraved={matched?.logoEngraved ?? logoEngraved}
                      businessName={matched?.displayName || displayName}
                      clientName={item.fullName}
                      cardNumber={cardNum}
                      kindLabel={matched?.kindLabel || item.roleLabel || tpl.defaultSampleKind}
                      returnAddress={branding.returnAddress}
                      returnPhone={branding.returnPhone}
                      validUntil={matched?.validUntil || item.validUntil}
                      qrPayload={qr}
                      nfcFitted={Boolean(matched?.nfcFitted ?? true)}
                      locale={effectiveLocale}
                      baseLogoStyle={matched?.baseLogoStyle ?? baseLogoStyle}
                      baseTypography={matched?.baseTypography ?? baseTypography}
                      baseUppercase={matched?.baseUppercase ?? baseUppercase}
                      widthPx={268}
                      lazy={true}
                      instanceId={`batch_${idx}_b`}
                    />
                  </div>
                );
              })}
            </div>
          ) : activeTab === 'templates' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 0 as CardSeries, label: L('0 · Base Cards (16)', '0 · Cartes de base (16)', '0 · الأساسية (16)') },
                      { id: 1 as CardSeries, label: L('Series 1 · Historical (16)', 'Série 1 · Historique (16)', 'السلسلة 1 (16)') },
                      { id: 2 as CardSeries, label: L('Series 2 · World & Pop (16)', 'Série 2 · Universel (16)', 'السلسلة 2 (16)') },
                      { id: 3 as CardSeries, label: L('Series 3 · Crafts (16)', 'Série 3 · Techniques (16)', 'السلسلة 3 (16)') },
                      { id: 4 as CardSeries, label: L('Series 4 · Heritage (16)', 'Série 4 · Patrimoines (16)', 'السلسلة 4 (16)') },
                    ]
                  ).map((tab) => (
                    <Button
                      key={tab.id}
                      type="button"
                      tone={seriesTab === tab.id ? 'accent' : 'soft'}
                      size={32}
                      onClick={() => setSeriesTab(tab.id)}
                    >
                      {tab.label}
                    </Button>
                  ))}
                </div>
                <span className="text-xs text-[var(--muted)]">
                  {L('Suggested for your vertical:', 'Suggéré pour votre secteur :', 'مقترح لنشاطك:')}{' '}
                  <strong>{isAr ? suggestedTpl.nameAr : isEn ? suggestedTpl.name : suggestedTpl.nameFr}</strong>
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {visibleTemplates.map((tpl) => {
                  const selected = tpl.key === activeTemplate.key;
                  const isSuggested = tpl.key === suggestedTpl.key;
                  return (
                    <button
                      key={tpl.key}
                      type="button"
                      onClick={() => {
                        setTemplateKey(tpl.key);
                        setActiveTab('studio');
                      }}
                      className={`group rounded-2xl p-3 border text-left transition flex flex-col gap-2 cursor-pointer ${
                        selected
                          ? 'border-[var(--pri)] bg-[var(--atr-hl)] ring-2 ring-[var(--pri)]/30'
                          : 'border-[var(--line)] bg-[var(--card)] hover:border-[var(--muted)]'
                      }`}
                    >
                      <div className="flex justify-center overflow-hidden rounded-[11px]">
                        <CardCanvasPreview
                          templateKey={tpl.key}
                          side="front"
                          brandHex={brandHex}
                          logoUrl={logoUrl || undefined}
                          logoHasTransparency={logoHasTransparency}
                          logoEngraved={logoEngraved}
                          businessName={displayName}
                          clientName={subject.fullName}
                          cardNumber={activeCardNumber}
                          kindLabel={kindLabel}
                          qrPayload={activeQrPayload}
                          nfcFitted={true}
                          locale={effectiveLocale}
                          baseLogoStyle={baseLogoStyle}
                          baseTypography={baseTypography}
                          baseUppercase={baseUppercase}
                          widthPx={228}
                          lazy={true}
                          instanceId={`tpl_grid_${tpl.key}`}
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2 w-full">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--ink)] truncate">
                            {isAr ? tpl.nameAr : isEn ? tpl.name : tpl.nameFr}
                          </div>
                          <div className="text-[10px] text-[var(--muted)] truncate">
                            {tpl.era} · {tpl.material}
                          </div>
                        </div>
                        {isSuggested && (
                          <span className="px-1.5 py-0.5 rounded bg-[var(--tip-bg)] text-[var(--tip-fg)] text-[10px] font-semibold inline-flex items-center gap-0.5 shrink-0">
                            <Sparkles size={16} strokeWidth={2} aria-hidden="true" />
                            {L('Suggested', 'Suggéré', 'مقترح')}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : activeTab === 'hardware' ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-[var(--line)] p-4 bg-[var(--panel)] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)] dark:text-[var(--brand-on-dark)]"><Nfc size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                    <span className="t-small font-semibold">
                      {L('NFC Tag Binding & NDEF Encoding', 'Association NFC & Écriture NDEF', 'ربط NFC وكتابة NDEF')}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button type="button" tone="soft" size={30} onClick={handleCopyShortUrl}>
                      {copied ? <Check size={16} strokeWidth={2} aria-hidden="true" className="mr-1" /> : <Copy size={16} strokeWidth={2} aria-hidden="true" className="mr-1" />}
                      {L('Copy Short URL', 'Copier lien court', 'نسخ الرابط')}
                    </Button>
                    <Button
                      type="button"
                      tone="soft"
                      size={30}
                      disabled={!isWebNfcSupported() || nfcListening}
                      onClick={() => void handleTapNfcBind()}
                    >
                      <Nfc size={16} strokeWidth={2} aria-hidden="true" className="mr-1" />
                      {nfcListening
                        ? L('Hold NFC Tag...', 'Approchez le tag...', 'قرّب البطاقة...')
                        : L('Tap NFC to Bind', 'Lier par NFC', 'ربط عبر NFC')}
                    </Button>
                    <Button
                      type="button"
                      tone="soft"
                      size={30}
                      disabled={!isWebNfcSupported() || nfcWriting}
                      onClick={() => void handleWriteNfc()}
                    >
                      <Nfc size={16} strokeWidth={2} aria-hidden="true" className="mr-1" />
                      {nfcWriting
                        ? L('Writing NFC...', 'Écriture...', 'جارٍ الكتابة...')
                        : L('Write URL to NFC', 'Écrire URL NFC', 'كتابة الرابط NFC')}
                    </Button>
                  </div>
                </div>

                {activeCard?.nfcNdefWrittenAt && (
                  <div className="text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                    {L('NDEF tag written at:', 'Mémoire NDEF encodée le :', 'تمت كتابة NDEF في:')}{' '}
                    {new Date(activeCard.nfcNdefWrittenAt).toLocaleString()}
                  </div>
                )}

                {inspectedNdef && (
                  <div className="rounded-lg border border-[var(--line)] bg-[var(--card)] p-3 text-xs space-y-1">
                    <div className="font-semibold">
                      UID {inspectedNdef.uid}
                    </div>
                    {inspectedNdef.records.length === 0 ? (
                      <div className="text-[var(--muted)]">
                        {L('Blank NDEF tag — ready to write', 'Tag NDEF vierge — prêt à encoder', 'بطاقة فارغة جاهزة')}
                      </div>
                    ) : (
                      inspectedNdef.records.map((rec, i) => (
                        <div key={i} className="font-mono text-[11px] truncate">
                          [{rec.recordType.toUpperCase()}] {rec.data}
                        </div>
                      ))
                    )}
                  </div>
                )}

                <form onSubmit={(e) => void handleBindNfcManual(e)} className="flex flex-wrap items-end gap-2">
                  <div className="flex-1 min-w-[220px]">
                    <LabelInput
                      field="nfcUidBind"
                      label={L(
                        'NFC UID (HEX)',
                        'UID NFC (HEX)',
                        'معرّف NFC'
                      )}
                      value={nfcInput}
                      onChange={setNfcInput}
                      placeholder="04A1B2C3D4"
                    />
                  </div>
                  <Button type="submit" tone="accent" size={36}>
                    {L('Bind UID', 'Associer UID', 'ربط المعرّف')}
                  </Button>
                </form>
              </div>

              {/* Card Audit Events */}
              {cardEvents.length > 0 && (
                <div className="rounded-xl border border-[var(--line)] p-4 space-y-2">
                  <div className="t-small font-semibold">
                    {L('Card Lifecycle & Scan Audit', 'Historique d’émission et de scan', 'سجل أحداث البطاقة')}
                  </div>
                  <div className="space-y-1 text-xs">
                    {cardEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className="flex items-center justify-between py-1 border-b border-[var(--line)] last:border-b-0"
                      >
                        <span className="font-mono font-semibold uppercase">{ev.type}</span>
                        <span className="text-[var(--muted)] tabular-nums">
                          {new Date(ev.at).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Studio Main View: Live Front & Back + Customization + Lifecycle */
            <div className="grid grid-cols-1 lg:grid-cols-[1.08fr_0.92fr] gap-5 items-start">
              {/* Left: Live Front & Back Preview Stage */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
                  <div className="flex items-center gap-1.5">
                    {(['both', 'front', 'back'] as const).map((side) => (
                      <Button
                        key={side}
                        type="button"
                        tone={cardSide === side ? 'accent' : 'soft'}
                        size={28}
                        onClick={() => setCardSide(side)}
                      >
                        {side === 'both'
                          ? L('Front + Back', 'Recto + Verso', 'الوجهان')
                          : side === 'front'
                          ? L('Front', 'Recto', 'الأمام')
                          : L('Back', 'Verso', 'الخلف')}
                      </Button>
                    ))}
                  </div>

                  <div className="flex items-center gap-3 text-xs">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <LiveSwitch
                        checked={showGuides}
                        aria-label="Safe zone guides"
                        onCheckedChange={setShowGuides}
                      />
                      <span>{L('Guides', 'Repères', 'إرشادات')}</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <LiveSwitch
                        checked={rtlPreview}
                        aria-label="Arabic RTL preview"
                        onCheckedChange={setRtlPreview}
                      />
                      <span>RTL</span>
                    </label>
                  </div>
                </div>

                <div className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-4 flex flex-col items-center gap-4 print:border-none print:bg-white print:p-0">
                  {(cardSide === 'front' || cardSide === 'both') && (
                    <div className="flex flex-col items-center gap-1">
                      <CardCanvasPreview
                        ref={frontPreviewRef}
                        templateKey={activeTemplate.key}
                        side="front"
                        brandHex={brandHex}
                        logoUrl={logoUrl || undefined}
                        logoHasTransparency={logoHasTransparency}
                        logoEngraved={logoEngraved}
                        businessName={displayName}
                        clientName={subject.fullName}
                        cardNumber={activeCardNumber}
                        kindLabel={kindLabel}
                        returnAddress={branding.returnAddress}
                        returnPhone={branding.returnPhone}
                        validUntil={validUntil || undefined}
                        qrPayload={activeQrPayload}
                        nfcFitted={Boolean(activeCard?.nfcFitted ?? true)}
                        locale={effectiveLocale}
                        baseLogoStyle={baseLogoStyle}
                        baseTypography={baseTypography}
                        baseUppercase={baseUppercase}
                        showGuides={showGuides}
                        showBleed={withBleed}
                        widthPx={332}
                        lazy={false}
                        instanceId={`studio_f_${subject.id}`}
                      />
                      <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--muted)] print:hidden">
                        {L('Front · 85.6 × 54 mm (CR80)', 'Recto · 85,6 × 54 mm', 'الأمام')}
                      </span>
                    </div>
                  )}

                  {(cardSide === 'back' || cardSide === 'both') && (
                    <div className="flex flex-col items-center gap-1">
                      <CardCanvasPreview
                        ref={backPreviewRef}
                        templateKey={activeTemplate.key}
                        side="back"
                        brandHex={brandHex}
                        logoUrl={logoUrl || undefined}
                        logoHasTransparency={logoHasTransparency}
                        logoEngraved={logoEngraved}
                        businessName={displayName}
                        clientName={subject.fullName}
                        cardNumber={activeCardNumber}
                        kindLabel={kindLabel}
                        returnAddress={branding.returnAddress}
                        returnPhone={branding.returnPhone}
                        validUntil={validUntil || undefined}
                        qrPayload={activeQrPayload}
                        nfcFitted={Boolean(activeCard?.nfcFitted ?? true)}
                        locale={effectiveLocale}
                        baseLogoStyle={baseLogoStyle}
                        baseTypography={baseTypography}
                        baseUppercase={baseUppercase}
                        showGuides={showGuides}
                        showBleed={withBleed}
                        widthPx={332}
                        lazy={false}
                        instanceId={`studio_b_${subject.id}`}
                      />
                      <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--muted)] print:hidden">
                        {L('Back · Code 128C (12 digits)', 'Verso · Code 128C (12 chiffres)', 'الخلف')}
                      </span>
                    </div>
                  )}

                  <div className="text-[11px] text-[var(--muted)] text-center print:hidden">
                    {L(
                      'On-screen preview uses sRGB; physical CMYK PVC printing may shift slightly — order a proof card.',
                      'L’aperçu écran est en sRGB ; l’impression PVC CMJN peut légèrement varier — commandez un bon à tirer.',
                      'المعاينة على الشاشة sRGB وقد تختلف قليلاً عند الطباعة CMYK.'
                    )}
                  </div>
                </div>
              </div>

              {/* Right: Template Switcher, Live Brand Color, Logo, Text & Card Lifecycle */}
              <div className="space-y-4 print:hidden">
                <div className="rounded-xl border border-[var(--line)] p-3.5 space-y-3 bg-[var(--card)]">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] uppercase tracking-wider text-[var(--muted)] font-semibold">
                        {L('Active Template', 'Modèle actif', 'القالب النشط')}
                      </div>
                      <div className="text-sm font-semibold text-[var(--ink)] truncate">
                        {isAr ? activeTemplate.nameAr : isEn ? activeTemplate.name : activeTemplate.nameFr}
                      </div>
                    </div>
                    <Button type="button" tone="soft" size={30} onClick={() => setActiveTab('templates')}>
                      <Layers size={16} strokeWidth={2} aria-hidden="true" className="mr-1" />
                      {L('Browse 80', 'Choisir (80)', 'تصفح 80')}
                    </Button>
                  </div>

                  {activeTemplate.series === 0 && (
                    <div className="pt-2 border-t border-[var(--line)] space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold">
                          {L('Base Card Styling', 'Options Carte de Base', 'تنسيق البطاقة الأساسية')}
                        </span>
                        <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                          <LiveSwitch
                            checked={baseUppercase}
                            aria-label="Uppercase titles"
                            onCheckedChange={setBaseUppercase}
                          />
                          <span>{L('Uppercase', 'Majuscules', 'أحرف كبيرة')}</span>
                        </label>
                      </div>

                      <div className="flex flex-wrap gap-1">
                        {(
                          [
                            { id: 'square_mono' as CardLogoStyle, label: L('Square 1c', 'Carré 1c', 'مربع 1') },
                            { id: 'round_color' as CardLogoStyle, label: L('Round', 'Rond', 'دائري') },
                            { id: 'wide_mono' as CardLogoStyle, label: L('Wide 1c', 'Large 1c', 'عريض 1') },
                            { id: 'tall_color' as CardLogoStyle, label: L('Tall', 'Haut', 'طويل') },
                            { id: 'wide_color' as CardLogoStyle, label: L('Wide', 'Large', 'عريض') },
                            { id: 'none' as CardLogoStyle, label: L('No logo', 'Aucun', 'بدون') },
                          ]
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setBaseLogoStyle(opt.id)}
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold border cursor-pointer ${
                              baseLogoStyle === opt.id
                                ? 'border-[var(--pri)] bg-[var(--atr-hl)] text-[var(--ink)]'
                                : 'border-[var(--line)] bg-[var(--panel)] text-[var(--muted)]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      <div className="flex flex-wrap gap-1">
                        {(
                          [
                            { id: 'atrium' as CardTypographyPreset, label: 'Atrium' },
                            { id: 'serif' as CardTypographyPreset, label: 'Serif' },
                            { id: 'geometric' as CardTypographyPreset, label: L('Geometric', 'Géom.', 'هندسي') },
                            { id: 'slab' as CardTypographyPreset, label: 'Slab' },
                            { id: 'arabic_rtl' as CardTypographyPreset, label: 'Cairo RTL' },
                          ]
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setBaseTypography(opt.id)}
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold border cursor-pointer ${
                              baseTypography === opt.id
                                ? 'border-[var(--pri)] bg-[var(--atr-hl)] text-[var(--ink)]'
                                : 'border-[var(--line)] bg-[var(--panel)] text-[var(--muted)]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Color Swatches + Scrubber + WCAG Readability */}
                  <div className="space-y-2 pt-2 border-t border-[var(--line)]">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold inline-flex items-center gap-1.5">
                        <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)] dark:text-[var(--brand-on-dark)]"><Palette size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                        {L('Brand Color', 'Couleur de marque', 'لون العلامة')}
                      </span>
                      <span
                        className="px-2 py-0.5 rounded text-[10px] font-semibold"
                        style={{
                          backgroundColor: contrastEval.brandEffectiveHex,
                          color: contrastEval.textOnBrandHex,
                        }}
                      >
                        {L('Text on color', 'Texte sur la couleur', 'النص على اللون')} · {contrastEval.onBrandGrade}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {ARTBOARD_BRAND_SWATCHES.map((sw) => {
                        const active = brandHex.toUpperCase() === sw.hex.toUpperCase();
                        return (
                          <button
                            key={sw.hex}
                            type="button"
                            title={isFr(locale) ? sw.nameFr : sw.name}
                            onClick={() => handleCommitColor(sw.hex)}
                            className={`w-6 h-6 rounded-full border-2 cursor-pointer transition-transform ${
                              active ? 'scale-110 border-[var(--ink)]' : 'border-transparent'
                            }`}
                            style={{ backgroundColor: sw.hex }}
                          />
                        );
                      })}
                      {(branding.savedPalettes || []).map((pal) => (
                        <button
                          key={pal.id}
                          type="button"
                          title={pal.name}
                          onClick={() => handleCommitColor(pal.hex)}
                          className="w-6 h-6 rounded-md border border-[var(--line)] cursor-pointer"
                          style={{ backgroundColor: pal.hex }}
                        />
                      ))}

                      <input
                        type="color"
                        aria-label={L('Pick brand hex color', 'Sélecteur de couleur', 'منتقي الألوان')}
                        value={normalizeHex(hexInput, DEFAULT_ATRIUM_BRAND_HEX)}
                        onInput={(e) => handleScrubColor((e.target as HTMLInputElement).value)}
                        onChange={(e) => handleCommitColor(e.target.value)}
                        className="w-8 h-6 p-0 border border-[var(--line)] rounded cursor-pointer bg-transparent"
                      />
                      <input
                        type="text"
                        value={hexInput}
                        onChange={(e) => setHexInput(e.target.value)}
                        onBlur={() => handleCommitColor(hexInput)}
                        maxLength={7}
                        className="w-20 px-2 py-1 text-xs font-mono rounded border border-[var(--line)] bg-[var(--panel)] text-[var(--ink)]"
                      />
                      <Button
                        type="button"
                        tone="soft"
                        size={28}
                        onClick={() => handleCommitColor(DEFAULT_ATRIUM_BRAND_HEX)}
                      >
                        <RotateCcw size={16} strokeWidth={2} aria-hidden="true" />
                      </Button>
                    </div>

                    {contrastEval.wasAdjusted && (
                      <div className="text-[11px] text-amber-700 dark:text-amber-300">
                        {L(
                          'Color lightness adjusted for card readability',
                          'Couleur ajustée pour la lisibilité',
                          'تم تعديل سطوع اللون لضمان وضوح القراءة'
                        )}{' '}
                        ({contrastEval.brandHex} → {contrastEval.brandEffectiveHex})
                      </div>
                    )}
                  </div>

                  {/* Business Display Name, Kind Label & Valid Until */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-[var(--line)]">
                    <LabelInput
                      field="studioBizName"
                      label={L('Business Name (max 40)', 'Nom enseigne (max 40)', 'اسم المؤسسة')}
                      value={displayName}
                      onChange={(v) => setDisplayName(v.slice(0, 40))}
                    />
                    <LabelInput
                      field="studioKindLabel"
                      label={L('Card Kind Label', 'Mention carte', 'تصنيف البطاقة')}
                      value={kindLabel}
                      onChange={(v) => setKindLabel(v.slice(0, 28))}
                    />
                    <LabelInput
                      field="studioValidUntil"
                      label={L('Valid Until (optional)', 'Valide jusqu’au', 'صالح حتى')}
                      value={validUntil}
                      onChange={setValidUntil}
                      placeholder="12/2027"
                    />
                    <div className="flex items-end gap-1.5">
                      <input
                        ref={logoInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                        className="hidden"
                        onChange={(e) => void handleLogoPicked(e)}
                      />
                      <Button
                        type="button"
                        tone="soft"
                        size={36}
                        disabled={isUploadingLogo}
                        onClick={() => logoInputRef.current?.click()}
                      >
                        <ImagePlus size={16} strokeWidth={2} aria-hidden="true" className="mr-1" />
                        {logoUrl ? L('Replace Logo', 'Changer Logo', 'تغيير الشعار') : L('Upload Logo', 'Logo', 'شعار')}
                      </Button>
                      {logoUrl && (
                        <Button
                          type="button"
                          tone="soft"
                          size={36}
                          onClick={() => {
                            void deleteSiteAssetByUrl(logoUrl);
                            setLogoUrl('');
                            setLogoHasTransparency(false);
                          }}
                        >
                          <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                        </Button>
                      )}
                    </div>
                  </div>

                  {logoUrl && (
                    <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                      <LiveSwitch
                        checked={logoEngraved}
                        aria-label="Engraved monochrome logo"
                        onCheckedChange={setLogoEngraved}
                      />
                      <span>
                        {L(
                          'Engraved monochrome logo',
                          'Logo gravé monochrome',
                          'شعار محفور أحادي اللون'
                        )}
                      </span>
                    </label>
                  )}

                  {logoError && (
                    <div className="text-xs text-rose-600 dark:text-rose-400">{logoError}</div>
                  )}
                </div>

                {/* Card Issuance & Lifecycle Controls */}
                <div className="rounded-xl border border-[var(--line)] p-3.5 space-y-2.5 bg-[var(--panel)]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-mono">
                      <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)] dark:text-[var(--brand-on-dark)]"><QrCode size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                      <span className="truncate max-w-[230px]">{activeQrPayload}</span>
                    </div>
                    <Button type="button" tone="soft" size={28} onClick={handleCopyShortUrl}>
                      {copied ? <Check size={16} strokeWidth={2} aria-hidden="true" className="mr-1" /> : <Copy size={16} strokeWidth={2} aria-hidden="true" className="mr-1" />}
                      {L('Copy', 'Copier', 'نسخ')}
                    </Button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      tone="accent"
                      size={36}
                      disabled={isIssuing}
                      onClick={() => void handleIssueOrUpdateCard()}
                    >
                      <Save size={16} strokeWidth={2} aria-hidden="true" className="mr-1.5" />
                      {activeCard
                        ? L('Save Card Changes', 'Mettre à jour la carte', 'حفظ التعديلات')
                        : L('Issue Branded Card', 'Émettre carte client', 'إصدار البطاقة')}
                    </Button>
                    {activeCard && activeCard.status === 'revoked' && (
                      <Button
                        type="button"
                        tone="accent"
                        size={34}
                        onClick={() => void handleReissueCard()}
                      >
                        <RefreshCw size={16} strokeWidth={2} aria-hidden="true" className="mr-1" />
                        {L('Reissue Active Card', 'Réémettre carte active', 'إعادة تفعيل وإصدار')}
                      </Button>
                    )}
                  </div>

                  {/* Progressive Disclosure for Sharing & Secondary Lifecycle */}
                  <div className="pt-2 border-t border-[var(--atr-divider)]">
                    <button
                      type="button"
                      aria-expanded={showCardSharing}
                      onClick={() => setShowCardSharing((p) => !p)}
                      className="w-full flex items-center justify-between gap-2 text-start py-1 cursor-pointer group"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--ink)] group-hover:text-[var(--brand-text)] transition-colors">
                          {L('Share & Card Lifecycle', 'Partage & Cycle de vie', 'المشاركة وإدارة البطاقة')}
                        </div>
                        {!showCardSharing && (
                          <div className="text-[11px] text-[var(--muted)] truncate">
                            {formatDisclosureSummary([
                              L('Email & WhatsApp', 'E-mail & WhatsApp', 'بريد وواتساب'),
                              activeCard ? L('Reissue / Revoke', 'Réémettre / Révoquer', 'إعادة إصدار / إلغاء') : L('Business default', 'Par défaut', 'افتراضي'),
                            ])}
                          </div>
                        )}
                      </div>
                      <ChevronDown
                        size={14}
                        strokeWidth={2}
                        aria-hidden="true"
                        className={`shrink-0 text-[var(--muted)] transition-transform ${showCardSharing ? 'rotate-180' : ''}`}
                      />
                    </button>

                    {showCardSharing && (
                      <div className="pt-2.5 space-y-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Button type="button" tone="soft" size={34} onClick={handleSaveBusinessDefault}>
                            {L('Set Business Default', 'Définir par défaut', 'حفظ كافتراضي')}
                          </Button>

                          {activeCard && activeCard.status === 'active' && (
                            <>
                              <Button
                                type="button"
                                tone="soft"
                                size={34}
                                onClick={() => void handleReissueCard()}
                              >
                                <RefreshCw size={16} strokeWidth={2} aria-hidden="true" className="mr-1" />
                                {L('Reissue (New QR)', 'Réémettre (Nouveau QR)', 'إعادة إصدار')}
                              </Button>
                              <Button
                                type="button"
                                tone="soft"
                                size={34}
                                onClick={() => void handleRevokeCard()}
                              >
                                <Ban size={16} strokeWidth={2} aria-hidden="true" className="mr-1" />
                                {L('Revoke', 'Révoquer', 'إلغاء')}
                              </Button>
                            </>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEmailPanelOpen(true)}
                            className="min-h-[40px] px-3.5 rounded-xl bg-[var(--card)] border border-[var(--line)] text-xs font-semibold text-[var(--ink)] inline-flex items-center gap-1.5 hover:bg-[var(--hover)] focus-visible:outline-2 focus-visible:outline-[var(--pri)] cursor-pointer"
                          >
                            <Mail size={16} aria-hidden="true" className="text-[var(--pri)] shrink-0" />
                            <span>{L('Send email', 'Envoyer e-mail', 'إرسال بريد')}</span>
                          </button>
                          <ClickToWhatsAppButton
                            compact
                            mode="card_share"
                            phone={subject.phone}
                            recipientName={subject.fullName}
                            cardUrl={activeQrPayload}
                            cardPngBlobFactory={() => renderCardPrintPngBlob(buildRenderInput('front'), 300, false)}
                            cardFilename={`atrium-card-${activeCardNumber}.png`}
                            onOpenEmailFallback={() => setEmailPanelOpen(true)}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Pinned Footer Bar: Secondary Exports on Start, Single Primary Print CTA on End */}
        <div className="px-5 py-3 border-t border-[var(--atr-divider)] bg-[var(--panel)] flex flex-wrap items-center justify-between gap-2 shrink-0 print:hidden">
          <div className="flex flex-wrap items-center gap-1.5">
            {!isBatchMode && (
              <>
                <Button
                  type="button"
                  tone="soft"
                  size={34}
                  disabled={isExporting}
                  onClick={() => void handleDownloadPng('front')}
                >
                  <Download size={16} strokeWidth={2} aria-hidden="true" className="mr-1" />
                  PNG ({exportDpi})
                </Button>
                <Button
                  type="button"
                  tone="soft"
                  size={34}
                  disabled={isExporting}
                  onClick={() => void handleDownloadPdf()}
                >
                  <FileText size={16} strokeWidth={2} aria-hidden="true" className="mr-1" />
                  PDF CR80
                </Button>
                <Button
                  type="button"
                  tone="soft"
                  size={34}
                  onClick={() => handleDownloadSvg(cardSide === 'back' ? 'back' : 'front')}
                >
                  <FileCode2 size={16} strokeWidth={2} aria-hidden="true" className="mr-1" />
                  SVG
                </Button>
                <Button type="button" tone="soft" size={34} onClick={() => setShareOpen(true)}>
                  <Share2 size={16} strokeWidth={2} aria-hidden="true" className="mr-1" />
                  {L('Share', 'Partager', 'مشاركة')}
                </Button>
              </>
            )}

            <Button
              type="button"
              tone="soft"
              size={34}
              disabled={isExporting}
              onClick={() => void handleBatchZipExport()}
            >
              <FolderArchive size={16} strokeWidth={2} aria-hidden="true" className="mr-1" />
              {isBatchMode ? L('Batch ZIP + CSV', 'ZIP + CSV Lot', 'ملف ZIP + CSV') : 'ZIP + CSV'}
            </Button>
          </div>

          <div className="flex items-center gap-2">
            <Button type="button" tone="soft" size={36} onClick={onClose}>
              {L('Close', 'Fermer', 'إغلاق')}
            </Button>
            <Button
              type="button"
              tone="accent"
              size={36}
              onClick={() =>
                printActivePrintModal({
                  title: L('Smart Pass Card', 'Carte Smart Pass', 'بطاقة ذكية'),
                  format: 'cr80',
                })
              }
            >
              <Printer size={16} strokeWidth={2} aria-hidden="true" className="mr-1.5" />
              {L('Print Card', 'Imprimer', 'طباعة')}
            </Button>
          </div>
        </div>
      </div>

      <ShareArtifactModal
        isOpen={shareOpen}
        onClose={() => setShareOpen(false)}
        language={locale}
        title={`${subject.fullName} · ${displayName}`}
        subtitle={kindLabel}
        shareText={`${subject.fullName} (${kindLabel})\nCard #${activeCardNumber}\n${activeQrPayload}`}
        verifyUrl={activeQrPayload}
        qrValue={activeQrPayload}
        cardToken={extractedCardToken}
        cardCodeText={activeCardNumber}
        pngBlobFactory={() => renderCardPrintPngBlob(buildRenderInput('front'), 300, false)}
        svgMarkup={buildStandaloneCardSvgDocument(buildRenderInput('front'), { withBleed: false })}
        filenameBase={`atrium-card-${activeCardNumber}`}
        recipientPhone={subject.phone}
        recipientEmail={subject.email}
      />

      <SendEmailSidePanel
        isOpen={emailPanelOpen}
        onClose={() => setEmailPanelOpen(false)}
        recipientEmail={subject.email}
        recipientName={subject.fullName}
        businessId={subject.businessId || currentBusiness?.id}
        initialSubject={`${L('Your digital card', 'Votre carte digitale', 'بطاقتك الرقمية')} · ${displayName}`}
        initialBody={L(
          `Hello {client_name},\n\nHere is your digital membership/client card (#${activeCardNumber}).\nYou can open it anytime at: {card_link}`,
          `Bonjour {client_name},\n\nVoici votre carte digitale (#${activeCardNumber}).\nOuvrez-la à tout moment ici : {card_link}`,
          `مرحباً {client_name}،\n\nإليك بطاقتك الرقمية (#${activeCardNumber}).\nيمكنك فتحها في أي وقت عبر: {card_link}`
        )}
        cardToken={extractedCardToken}
        cardCodeText={activeCardNumber}
        cardRenderInputs={{
          front: buildRenderInput('front'),
          back: buildRenderInput('back'),
        }}
      />
    </>
  );
};

function isFr(locale: 'en' | 'fr' | 'ar'): boolean {
  return locale === 'fr';
}
