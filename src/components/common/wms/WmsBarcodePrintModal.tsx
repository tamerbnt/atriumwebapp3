import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Barcode, ChevronDown, Download, FileCode2, Printer, QrCode, Share2, X } from 'lucide-react';
import { useTranslation } from '../../../utils/useTranslation';
import { formatCentimesDzd } from '../../../utils/wmsEngine';
import { KineticModalShell } from '../../ui/kinetic';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';
import { IsoQrSvg, StandardBarcodeSvg } from '../autoid/AutoIdSvg';
import {
  buildVerificationUrl,
  downloadBlobFile,
  exportCompositeCardSvgMarkup,
  renderCardOrLabelPngBlob,
  type AutoBarcodeFormat,
} from '../../../utils/autoIdEngine';
import { getAutoIdHardwareProfile } from '../../../services/scanBus';
import { ShareArtifactModal } from '../../modals/ShareArtifactModal';
import { useResolvedPrintTemplate } from '../../../hooks/useOrganizationGovernance';
import { formatDisclosureSummary } from '../../../utils/modalDisclosure';
import { printActivePrintModal } from '../../../utils/printEngine';

export interface BarcodeLabelTarget {
  code: string;
  productName: string;
  sku?: string;
  lotNumber?: string;
  expiryDate?: string;
  serialNumber?: string;
  unitCostCentimes?: number;
  priceDzd?: number;
  subtitle?: string;
  tokenType?: 'product' | 'lot' | 'parcel' | 'asset' | 'inv' | 'rx' | 'cert' | 'staff' | 'client';
  verifyToken?: string;
}

interface WmsBarcodePrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  target?: BarcodeLabelTarget | null;
  targets?: BarcodeLabelTarget[];
  defaultFormat?: '40x25' | '50x30' | '80mm' | '100x150' | 'a4_grid';
  language?: string;
}

function resolveDefaultLabelFormat(
  override?: '40x25' | '50x30' | '80mm' | '100x150' | 'a4_grid'
): '40x25' | '50x30' | '80mm' | '100x150' | 'a4_grid' {
  if (override) return override;
  const hw = getAutoIdHardwareProfile();
  if (hw.defaultLabelSize === '40x25') return '40x25';
  if (hw.defaultLabelSize === '50x30') return '50x30';
  if (hw.defaultLabelSize === '80mm') return '80mm';
  if (hw.defaultLabelSize === '100x150') return '100x150';
  return 'a4_grid';
}

export const WmsBarcodePrintModal: React.FC<WmsBarcodePrintModalProps> = ({
  isOpen,
  onClose,
  target,
  targets,
  defaultFormat,
}) => {
  const { t, language, isRtl } = useTranslation();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);
  const labelTemplate = useResolvedPrintTemplate('wms_label', 'vertical_doc');

  const normalizedTargets = useMemo(() => {
    if (targets && targets.length > 0) return targets;
    return target ? [target] : [];
  }, [target, targets]);

  const [formatMode, setFormatMode] = useState<
    '40x25' | '50x30' | '80mm' | '100x150' | 'a4_grid'
  >(() => resolveDefaultLabelFormat(defaultFormat));
  const [symbology, setSymbology] = useState<AutoBarcodeFormat>('auto');
  const [includeQr, setIncludeQr] = useState<boolean>(true);
  const [copies, setCopies] = useState<number>(() =>
    targets && targets.length > 1 ? 1 : 6
  );
  const [shareOpen, setShareOpen] = useState(false);
  const [showLabelOptions, setShowLabelOptions] = useState(false);
  const defaultFormatRef = useRef(defaultFormat);
  defaultFormatRef.current = defaultFormat;
  const targetsLengthRef = useRef(targets?.length || 0);
  targetsLengthRef.current = targets?.length || 0;

  useEffect(() => {
    if (!isOpen) {
      setShareOpen(false);
      return;
    }
    setFormatMode(resolveDefaultLabelFormat(defaultFormatRef.current));
    setSymbology('auto');
    setIncludeQr(true);
    setCopies(targetsLengthRef.current > 1 ? 1 : 6);
    setShareOpen(false);
    setShowLabelOptions(false);
  }, [isOpen]);

  const labelItems = useMemo(() => {
    const n = Math.min(24, Math.max(1, Number.isFinite(copies) ? Math.round(copies) : 1));
    const list: BarcodeLabelTarget[] = [];
    normalizedTargets.forEach((item) => {
      for (let i = 0; i < n; i++) {
        list.push(item);
      }
    });
    return list;
  }, [normalizedTargets, copies]);

  if (normalizedTargets.length === 0) return null;

  const primary = normalizedTargets[0];
  const buildTargetQrData = (item: BarcodeLabelTarget) => {
    if (item.verifyToken) return buildVerificationUrl(item.verifyToken);
    const activeCode = item.code || item.sku || item.lotNumber || '000000';
    const rawToken =
      item.tokenType === 'parcel'
        ? `ATRIUM:PKT:${activeCode}`
        : `ATRIUM:PRD:${activeCode}${item.lotNumber ? `:LOT:${item.lotNumber}` : ''}${
            item.expiryDate ? `:EXP:${item.expiryDate}` : ''
          }`;
    return buildVerificationUrl(rawToken);
  };

  const primaryCode = primary.code || primary.sku || primary.lotNumber || '000000';
  const primaryQr = buildTargetQrData(primary);

  const buildPrimaryCardParams = () => ({
    title: primary.productName,
    subtitle: primary.subtitle || (primary.sku ? `SKU: ${primary.sku}` : 'ATRIUM LABEL'),
    badgeText:
      primary.priceDzd != null
        ? `${primary.priceDzd.toLocaleString('fr-DZ')} DA`
        : primary.unitCostCentimes != null
        ? formatCentimesDzd(primary.unitCostCentimes)
        : undefined,
    metaLines: [
      `Code: ${primaryCode}`,
      primary.lotNumber ? `LOT: ${primary.lotNumber}` : '',
      primary.serialNumber ? `SN: ${primary.serialNumber}` : '',
      primary.expiryDate ? `EXP: ${primary.expiryDate}` : '',
    ].filter(Boolean),
    qrValue: includeQr ? primaryQr : undefined,
    barcodeValue: primaryCode,
    barcodeFormat: symbology,
    footerText: primaryQr,
  });

  const handleDownloadPng = async () => {
    const blob = await renderCardOrLabelPngBlob(buildPrimaryCardParams());
    downloadBlobFile(blob, `label-${primaryCode}.png`);
  };

  const handleDownloadSvg = () => {
    const svg = exportCompositeCardSvgMarkup(buildPrimaryCardParams());
    downloadBlobFile(
      new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
      `label-${primaryCode}.svg`
    );
  };

  const printFormatClass =
    formatMode === '40x25'
      ? 'print-format-40x25'
      : formatMode === '50x30'
      ? 'print-format-50x30'
      : formatMode === '80mm'
      ? 'print-format-80mm'
      : formatMode === '100x150'
      ? 'print-format-100x150'
      : 'print-format-a4';

  return (
    <>
      <KineticModalShell
        isOpen={isOpen}
        onClose={onClose}
        isPrintModal={true}
        maxWidthClass="max-w-4xl print:max-w-none"
        scrimClassName="bg-black/70 print:p-0 print:bg-white print:static print:z-auto"
        ariaLabel={t(
          'phase2_wms_barcode_title',
          L('Print Barcode & QR Labels', 'Impression Étiquettes Codes-Barres & QR', 'طباعة ملصقات الباركود و QR')
        )}
      >
        <div
          dir={isRtl ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className={`w-full bg-[var(--atr-pop)] text-[var(--ink)] flex flex-col max-h-[90dvh] overflow-hidden print:max-h-none print:border-none print:bg-white print:text-black ${printFormatClass}`}
        >
          <div className="flex items-center justify-between gap-3 px-5 py-3.5 bg-[var(--hero)] text-[var(--hero-t)] border-b border-[var(--hero-line)] shrink-0 print:hidden">
            <div className="flex items-center gap-2 min-w-0">
              <Barcode size={20} strokeWidth={1.8} aria-hidden="true" />
              <span className="t-small font-semibold truncate">
                {normalizedTargets.length > 1
                  ? `${L('Batch Labels', 'Étiquettes en lot', 'ملصقات دفعة')} (${normalizedTargets.length})`
                  : t(
                      'phase2_wms_barcode_title',
                      L('Print Barcode & QR Labels', 'Impression Étiquettes Codes-Barres & QR', 'طباعة ملصقات الباركود و QR')
                    )}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={L('Close', 'Fermer', 'إغلاق')}
              className="p-2 rounded-full text-[var(--hero-b)] hover:text-[var(--hero-t)] hover:bg-white/10 cursor-pointer shrink-0"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          <div className="px-5 py-3 border-b border-[var(--atr-divider)] bg-[var(--panel)] space-y-2.5 shrink-0 print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: '40x25', label: '40×25mm' },
                    { id: '50x30', label: '50×30mm' },
                    { id: '80mm', label: L('Thermal 80mm', 'Thermique 80mm', 'حراري 80 مم') },
                    { id: '100x150', label: '100×150mm AWB' },
                    { id: 'a4_grid', label: L('A4 24-Up Sheet', 'Planche A4', 'ورقة A4') },
                  ] as const
                ).map((fmt) => (
                  <AtriumButton
                    key={fmt.id}
                    variant={formatMode === fmt.id ? 'primary' : 'secondary'}
                    size="xs"
                    onClick={() => setFormatMode(fmt.id)}
                  >
                    {fmt.label}
                  </AtriumButton>
                ))}
              </div>

              <button
                type="button"
                aria-expanded={showLabelOptions}
                onClick={() => setShowLabelOptions((p) => !p)}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[var(--r-ctl,10px)] bg-[var(--card)] border border-[var(--atr-divider)] t-cap text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
              >
                <span className="font-semibold">{L('Label Options', 'Options étiquette', 'خيارات الملصق')}</span>
                {!showLabelOptions && (
                  <span className="text-[var(--muted)] tabular-nums">
                    {formatDisclosureSummary([
                      symbology.toUpperCase(),
                      includeQr ? 'QR' : '',
                      `×${copies}`,
                    ])}
                  </span>
                )}
                <ChevronDown
                  size={14}
                  strokeWidth={2}
                  aria-hidden="true"
                  className={`text-[var(--muted)] transition-transform ${showLabelOptions ? 'rotate-180' : ''}`}
                />
              </button>
            </div>

            {showLabelOptions && (
              <div className="pt-2.5 border-t border-[var(--atr-divider)] flex flex-wrap items-center gap-4">
                <select
                  value={symbology}
                  onChange={(e) => setSymbology(e.target.value as AutoBarcodeFormat)}
                  className="px-2.5 py-1.5 text-xs border border-[var(--line)] rounded-lg bg-[var(--card)] text-[var(--ink)]"
                >
                  <option value="auto">{L('Auto (EAN-13 / Code-128)', 'Auto (EAN-13 / Code-128)', 'تلقائي')}</option>
                  <option value="ean13">EAN-13 (GS1 613)</option>
                  <option value="code128">Code-128</option>
                </select>
                <label className="flex items-center gap-1.5 text-xs text-[var(--ink)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeQr}
                    onChange={(e) => setIncludeQr(e.target.checked)}
                  />
                  <QrCode size={18} strokeWidth={1.8} aria-hidden="true" />
                  <span>QR</span>
                </label>
                <div className="w-28">
                  <LabelInput
                    field="copies"
                    label={L('Copies', 'Nb', 'النسخ')}
                    type="number"
                    min={1}
                    max={24}
                    value={String(copies)}
                    onChange={(val) => setCopies(Number(val || 1))}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="overflow-y-auto flex-1 p-5 bg-white text-black print:p-0 print:overflow-visible">
            <div
              className={
                formatMode === '40x25'
                  ? 'mx-auto max-w-[180px] space-y-2'
                  : formatMode === '50x30'
                  ? 'mx-auto max-w-[220px] space-y-2'
                  : formatMode === '80mm'
                  ? 'mx-auto max-w-[300px] space-y-3'
                  : formatMode === '100x150'
                  ? 'mx-auto max-w-[380px] space-y-4'
                  : 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3'
              }
            >
              {labelItems.map((item, idx) => {
                const activeCode = item.code || item.sku || item.lotNumber || '000000';
                const qrData = buildTargetQrData(item);
                return (
                  <div
                    key={`${activeCode}_${idx}`}
                    className={`border rounded-[var(--r-card,10px)] flex flex-col justify-between bg-white break-inside-avoid ${
                      formatMode === '40x25' ? 'p-2' : formatMode === '100x150' ? 'p-5 min-h-[260px]' : 'p-3'
                    }`}
                    style={{ borderColor: labelTemplate.accentColor || '#d6d3d1' }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-xs text-stone-900 truncate">
                          {item.productName}
                        </div>
                        <div className="text-[11px] font-mono text-stone-600 truncate">
                          {item.subtitle || (item.sku ? `SKU: ${item.sku}` : '')}
                          {item.lotNumber ? ` · LOT: ${item.lotNumber}` : ''}
                          {item.serialNumber ? ` · SN: ${item.serialNumber}` : ''}
                        </div>
                      </div>
                      {(item.priceDzd != null || item.unitCostCentimes != null) && (
                        <span className="font-bold text-xs font-mono text-stone-900 shrink-0">
                          {item.priceDzd != null
                            ? `${item.priceDzd.toLocaleString('fr-DZ')} DA`
                            : formatCentimesDzd(item.unitCostCentimes || 0)}
                        </span>
                      )}
                    </div>

                    <div className="my-2 flex items-center gap-2">
                      <div className="flex-1 min-w-0">
                        <StandardBarcodeSvg
                          value={activeCode}
                          format={symbology}
                          height={formatMode === '100x150' ? 54 : formatMode === '40x25' ? 30 : 38}
                          className="w-full h-10"
                        />
                      </div>
                      {includeQr && (
                        <div className="shrink-0 border border-stone-200 p-0.5 rounded bg-white">
                          <IsoQrSvg
                            value={qrData}
                            className={formatMode === '100x150' ? 'w-20 h-20' : formatMode === '40x25' ? 'w-10 h-10' : 'w-12 h-12'}
                          />
                        </div>
                      )}
                    </div>

                    {item.expiryDate && (
                      <div className="text-[10px] font-mono text-stone-600 flex justify-between border-t border-stone-200 pt-1">
                        <span>{L('EXP', 'EXP', 'انتهاء')}:</span>
                        <span className="font-semibold">{item.expiryDate}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 bg-[var(--panel)] text-[var(--ink)] border-t border-[var(--atr-divider)] shrink-0 print:hidden">
            <div className="flex flex-wrap items-center gap-1.5">
              <AtriumButton
                variant="secondary"
                size="sm"
                icon={<Download size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={() => void handleDownloadPng()}
              >
                PNG
              </AtriumButton>
              <AtriumButton
                variant="secondary"
                size="sm"
                icon={<FileCode2 size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={handleDownloadSvg}
              >
                SVG
              </AtriumButton>
              <AtriumButton
                variant="secondary"
                size="sm"
                icon={<Share2 size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={() => setShareOpen(true)}
              >
                {L('Share', 'Partager', 'مشاركة')}
              </AtriumButton>
            </div>
            <div className="flex items-center gap-2">
              <AtriumButton variant="ghost" size="sm" onClick={onClose}>
                {L('Close', 'Fermer', 'إغلاق')}
              </AtriumButton>
              <AtriumButton
                variant="primary"
                size="sm"
                icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={() =>
                  printActivePrintModal({
                    title: primary.productName || primaryCode,
                    format: formatMode === 'a4_grid' ? 'a4' : formatMode,
                    language: (language === 'ar' || language === 'en' ? language : 'fr'),
                  })
                }
              >
                {L('Print / PDF', 'Imprimer / PDF', 'طباعة / PDF')}
              </AtriumButton>
            </div>
          </div>
        </div>
      </KineticModalShell>

      <ShareArtifactModal
        isOpen={shareOpen}
        onClose={() => setShareOpen(false)}
        language={language}
        title={`${primary.productName} · ${L('Auto-ID Label', 'Étiquette Auto-ID', 'ملصق Auto-ID')}`}
        subtitle={primary.sku ? `SKU ${primary.sku}` : primaryCode}
        shareText={`${primary.productName}\nCode: ${primaryCode}${primary.lotNumber ? `\nLOT: ${primary.lotNumber}` : ''}${primary.expiryDate ? `\nEXP: ${primary.expiryDate}` : ''}`}
        verifyUrl={primaryQr}
        qrValue={primaryQr}
        pngBlobFactory={() => renderCardOrLabelPngBlob(buildPrimaryCardParams())}
        svgMarkup={exportCompositeCardSvgMarkup(buildPrimaryCardParams())}
        filenameBase={`label-${primaryCode}`}
      />
    </>
  );
};
