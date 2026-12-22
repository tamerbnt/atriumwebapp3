import React, { useState, useEffect, useMemo } from 'react';
import { Package, X, AlertCircle, ChevronDown } from 'lucide-react';
import {
  showToast,
  useAtriumSelector,
  useAtriumActions,
  shallowEqualObjects,
  selectCurrentBusinessFromState,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
} from '../../../services/store';
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import { FiscalDateWarningBanner } from '../../common/governance/FiscalDateWarningBanner';
import { t } from '../../../utils/i18n';
import { LogisticsShipment } from '../../../types';
import {
  computeShipmentTariff,
  validateAlgerianPhone,
  DEFAULT_TARIFF_RULES,
  TariffRule,
  WilayaZone,
} from '../../../utils/logisticsRules';
import {
  resolveWilayaCatalog,
  resolveWilayaZone,
  computeVolumetricBillingDetails,
} from '../../../utils/logisticsDepth';
import { isSupabaseConfigured, logisticsService, referenceDataService } from '../../../lib/supabase';
import type { WilayaReferenceRow } from '../../../lib/supabase/services/referenceDataService';
import { useUnifiedBranchSlice } from '../../../lib/unifiedCategoryStore';
import { formatMoney } from '../../../utils/rules';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LiveSegmentedControl } from '../../ui/live/LiveSegmentedControl';
import { AtriumButton } from '../../ui/AtriumButton';
import { KineticModalShell } from '../../ui/kinetic';
import { formatDisclosureSummary, resolveInitialDisclosureState } from '../../../utils/modalDisclosure';

const extractStr = (v: unknown): string =>
  typeof v === 'string'
    ? v
    : typeof v === 'number'
    ? String(v)
    : (v as { target?: { value?: string } })?.target?.value ?? '';

function deriveDeterministicOtp(seedStr: string): string {
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const num = (Math.abs(hash) % 9000) + 1000;
  return String(num);
}

interface LogisticsShipmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (shipment: LogisticsShipment) => void;
  shipmentToEdit?: LogisticsShipment | null;
}

export const LogisticsShipmentModal: React.FC<LogisticsShipmentModalProps> = ({
  isOpen,
  onClose,
  onSave,
  shipmentToEdit,
}) => {
  const { account, language, currentBusiness, currentBranch, currentBusinessConfig, currentUser } = useAtriumSelector(
    (s) => ({
      account: s.account,
      language: s.language,
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      currentUser: s.currentUser,
    }),
    shallowEqualObjects
  );
  const businessCurrency = useBusinessCurrency();
  const baseWeightThresholdKg = currentBusinessConfig?.categorySettings?.baseWeightThresholdKg ?? 5;
  const parcelTrackingPrefix = (currentBusinessConfig?.categorySettings?.parcelTrackingPrefix || 'ATR-').trim() || 'ATR-';
  const cleanTrackingPrefix = parcelTrackingPrefix.replace(/-+$/, '').toUpperCase() || 'ATR';
  const isAr = language === 'ar';
  const { allocateDocumentNumber } = useAtriumActions();

  const [merchantName, setMerchantName] = useState(shipmentToEdit?.merchantName || '');
  const [recipientName, setRecipientName] = useState(shipmentToEdit?.recipientName || '');
  const [recipientPhone, setRecipientPhone] = useState(shipmentToEdit?.recipientPhone || '');
  const [destinationWilaya, setDestinationWilaya] = useState(shipmentToEdit?.destinationWilaya || '16 - Alger');
  const [address, setAddress] = useState(shipmentToEdit?.destinationAddress || '');
  const [deliveryMode, setDeliveryMode] = useState<'HomeDelivery' | 'StopDesk'>(shipmentToEdit?.deliveryMode || 'HomeDelivery');
  const [codAmount, setCodAmount] = useState(shipmentToEdit ? String(shipmentToEdit.codAmountDzd) : '');
  const [weightKg, setWeightKg] = useState(shipmentToEdit ? String(shipmentToEdit.weightKg) : String(baseWeightThresholdKg));
  const [lengthCm, setLengthCm] = useState('25');
  const [widthCm, setWidthCm] = useState('20');
  const [heightCm, setHeightCm] = useState('10');
  const [isFragile, setIsFragile] = useState(false);
  const [showVolumetricOptions, setShowVolumetricOptions] = useState(() =>
    resolveInitialDisclosureState(
      Boolean(
        shipmentToEdit &&
          (shipmentToEdit.isFragile ||
            (shipmentToEdit.dimensionsCm &&
              (shipmentToEdit.dimensionsCm.length !== 25 ||
                shipmentToEdit.dimensionsCm.width !== 20 ||
                shipmentToEdit.dimensionsCm.height !== 10)))
      )
    )
  );

  const [wilayasRef, setWilayasRef] = useState<WilayaReferenceRow[] | null>(null);
  const [savedTariffs, setSavedTariffs] = useUnifiedBranchSlice<Record<WilayaZone, TariffRule>>(
    'logistics_wilaya_tariffs',
    currentBranch?.id || 'global',
    DEFAULT_TARIFF_RULES,
    'atrium_logistics_tariffs_v1'
  );

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    void referenceDataService.fetchWilayasRef().then(({ wilayas }) => {
      if (!cancelled) setWilayasRef(wilayas);
    }).catch((err) => {
      console.warn('[LogisticsShipmentModal] Failed to load wilayas reference:', err);
    });
    if (isSupabaseConfigured() && currentBranch?.id) {
      void logisticsService.fetchWilayaTariffs(currentBranch.id).then((remote) => {
        if (!cancelled && Object.keys(remote).length > 0) {
          setSavedTariffs((prev) => ({ ...DEFAULT_TARIFF_RULES, ...prev, ...remote }));
        }
      }).catch((err) => {
        console.warn('[LogisticsShipmentModal] Failed to fetch remote tariffs:', err);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [isOpen, currentBranch?.id, setSavedTariffs]);

  useEffect(() => {
    if (shipmentToEdit) {
      setMerchantName(shipmentToEdit.merchantName);
      setRecipientName(shipmentToEdit.recipientName);
      setRecipientPhone(shipmentToEdit.recipientPhone);
      setDestinationWilaya(shipmentToEdit.destinationWilaya);
      setAddress(shipmentToEdit.destinationAddress);
      setDeliveryMode(shipmentToEdit.deliveryMode || 'HomeDelivery');
      setCodAmount(String(shipmentToEdit.codAmountDzd));
      setWeightKg(String(shipmentToEdit.weightKg));
      if (shipmentToEdit.dimensionsCm) {
        setLengthCm(String(shipmentToEdit.dimensionsCm.length));
        setWidthCm(String(shipmentToEdit.dimensionsCm.width));
        setHeightCm(String(shipmentToEdit.dimensionsCm.height));
      }
      setIsFragile(Boolean(shipmentToEdit.isFragile));
      setShowVolumetricOptions(
        resolveInitialDisclosureState(
          Boolean(
            shipmentToEdit.isFragile ||
              (shipmentToEdit.dimensionsCm &&
                (shipmentToEdit.dimensionsCm.length !== 25 ||
                  shipmentToEdit.dimensionsCm.width !== 20 ||
                  shipmentToEdit.dimensionsCm.height !== 10))
          )
        )
      );
    } else {
      setMerchantName('');
      setRecipientName('');
      setRecipientPhone('');
      setDestinationWilaya('16 - Alger');
      setAddress('');
      setDeliveryMode('HomeDelivery');
      setCodAmount('');
      setWeightKg(String(baseWeightThresholdKg));
      setLengthCm('25');
      setWidthCm('20');
      setHeightCm('10');
      setIsFragile(false);
      setShowVolumetricOptions(false);
    }
  }, [shipmentToEdit, baseWeightThresholdKg]);

  // Phone Validation & Operator Detection
  const phoneValidation = validateAlgerianPhone(recipientPhone);

  // Runtime wilaya catalog & zone resolution from wilayas_ref
  const wilayaCatalog = useMemo(() => resolveWilayaCatalog(wilayasRef), [wilayasRef]);
  const zoneResolution = useMemo(
    () => resolveWilayaZone(destinationWilaya, wilayasRef),
    [destinationWilaya, wilayasRef]
  );
  const currentZone = zoneResolution.zone;
  const activeRule = savedTariffs[currentZone] || DEFAULT_TARIFF_RULES[currentZone];
  const effectiveRule: TariffRule = {
    ...activeRule,
    baseWeightKg: baseWeightThresholdKg,
  };

  const parsedDims = {
    length: parseFloat(lengthCm) || 0,
    width: parseFloat(widthCm) || 0,
    height: parseFloat(heightCm) || 0,
  };
  const parsedWeight = parseFloat(weightKg) || 1.0;

  const volumetricDetails = computeVolumetricBillingDetails({
    actualWeightKg: parsedWeight,
    dimensionsCm: parsedDims,
    rule: effectiveRule,
  });

  // Dynamic Tariff Calculation using tenant saved tariff rules
  const tariffCalc = computeShipmentTariff({
    actualWeightKg: parsedWeight,
    dimensionsCm: parsedDims,
    zone: currentZone,
    deliveryType: deliveryMode,
    codAmountDzd: parseFloat(codAmount) || 0,
    isFragile,
    customRules: effectiveRule,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipientName.trim() || !recipientPhone.trim() || !address.trim()) {
      showToast(
        isAr ? 'يرجى إدخال اسم المستلم، الهاتف والعنوان' : 'Veuillez renseigner le destinataire, téléphone et adresse',
        'error'
      );
      return;
    }

    const activeAccountId = (shipmentToEdit?.accountId || currentBranch?.accountId || account?.id || '').trim();
    const activeBranchId = (shipmentToEdit?.branchId || currentBranch?.id || '').trim();
    if (!activeAccountId || !activeBranchId) {
      showToast({
        type: 'error',
        title: t('tenant_context_missing_title', language),
        message: t('tenant_context_missing_msg', language),
      });
      return;
    }

    const rawAllocated = allocateDocumentNumber('log_parcel', new Date().toISOString().slice(0, 10), cleanTrackingPrefix).formattedNumber;
    const trackingCode = shipmentToEdit
      ? shipmentToEdit.trackingCode
      : cleanTrackingPrefix !== 'ATR' && rawAllocated.startsWith('ATR-')
        ? `${cleanTrackingPrefix}-${rawAllocated.slice(4)}`
        : rawAllocated;
    const seqDigits = parseInt(trackingCode.replace(/\D/g, '').slice(-4) || '1', 10) || 1;
    const rackLetter = String.fromCharCode(65 + (seqDigits % 4));
    const rackSlot = String((seqDigits % 20) + 1).padStart(2, '0');
    const deterministicShelf = `RACK-${rackLetter}-${rackSlot}`;
    const deterministicOtp = deriveDeterministicOtp(`${trackingCode}:${recipientPhone.trim()}:${activeBranchId}`);

    const saved: LogisticsShipment = {
      id: shipmentToEdit ? shipmentToEdit.id : `ship_${Date.now()}`,
      accountId: activeAccountId,
      businessId: currentBusiness?.id || currentBranch?.businessId || '',
      branchId: activeBranchId,
      staffId: currentUser?.id || '',
      trackingCode,
      merchantName: merchantName.trim() || 'Client Expéditeur Comptoir',
      recipientName: recipientName.trim(),
      recipientPhone: recipientPhone.trim(),
      destinationWilaya,
      destinationAddress: address.trim(),
      deliveryMode,
      dimensionsCm: {
        length: parseFloat(lengthCm) || 25,
        width: parseFloat(widthCm) || 20,
        height: parseFloat(heightCm) || 10,
      },
      codAmountDzd: parseFloat(codAmount) || 0,
      shippingFeeDzd: tariffCalc.totalDeliveryFeeDzd,
      stampDutyDzd: tariffCalc.stampDutyDzd,
      weightKg: tariffCalc.billableWeightKg,
      volumetricWeightKg: volumetricDetails.volumetricWeightKg,
      isFragile,
      stopDeskShelfCode: deliveryMode === 'StopDesk' ? (shipmentToEdit?.stopDeskShelfCode || deterministicShelf) : undefined,
      pickupOtpCode: deliveryMode === 'StopDesk' ? (shipmentToEdit?.pickupOtpCode || deterministicOtp) : undefined,
      status: shipmentToEdit?.status || 'ReceivedAtHub',
      assignedDriverName: shipmentToEdit?.assignedDriverName,
      createdAt: shipmentToEdit?.createdAt || new Date().toISOString(),
    };

    onSave(saved);
    onClose();
  };

  const wilayaOptions = useMemo(() => {
    const base = wilayaCatalog.options.map((w) => ({
      value: w.value,
      label: `${w.codeStr} - ${isAr ? w.nameAr : w.nameFr} (${w.zone.replace('Zone', 'Z').replace('_', ' ')})`,
    }));
    if (destinationWilaya && !base.some((o) => o.value === destinationWilaya)) {
      base.unshift({
        value: destinationWilaya,
        label: `${destinationWilaya} (${currentZone})`,
      });
    }
    return base;
  }, [wilayaCatalog.options, isAr, destinationWilaya, currentZone]);

  return (
    <KineticModalShell
      isOpen={isOpen}
      onClose={onClose}
      maxWidthClass="max-w-2xl"
      scrimClassName="bg-black/60"
      ariaLabel={isAr ? 'تسجيل طرد وشحنة جديدة (AWB)' : 'Nouvelle Expédition (AWB)'}
    >
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        data-sq="panel"
        data-sq-border="solid"
        className="bg-[var(--atr-pop)] w-full [--sq-stroke:var(--sq-stroke-pop)] max-h-[92dvh] overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--atr-divider)] px-6 py-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <div
              data-sq="tile"
              data-sq-border="none"
              className="w-10 h-10 bg-[var(--atr-hl)] text-[var(--brand-text)] flex items-center justify-center font-semibold"
            >
              <Package size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-semibold t-card text-[var(--ink)]">
                {isAr ? 'تسجيل طرد وشحنة جديدة (AWB)' : 'Nouvelle Expédition (AWB)'}
              </h3>
            </div>
          </div>
          <button
            type="button"
            aria-label={isAr ? 'إغلاق' : 'Fermer'}
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        {/* Form Body */}
        <form id="logistics-shipment-form" onSubmit={handleSubmit} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4">
          <FiscalDateWarningBanner dateIso={new Date().toISOString().slice(0, 10)} compact />
          {/* Shipper & Delivery Type */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <LabelInput
              label={isAr ? 'التاجر / المتجر المرسل' : 'Marchand / Expéditeur'}
              value={merchantName}
              onChange={setMerchantName}
              placeholder="Ex: Boutique E-commerce..."
            />

            <div>
              <label className="block t-cap font-semibold text-[var(--muted)] mb-1">
                {isAr ? 'طريقة الاستلام' : 'Mode de Livraison'}
              </label>
              <LiveSegmentedControl
                size="md"
                fullWidth
                value={deliveryMode}
                onValueChange={(v) => setDeliveryMode(v as 'HomeDelivery' | 'StopDesk')}
                aria-label={isAr ? 'طريقة الاستلام' : 'Mode de Livraison'}
                options={[
                  { value: 'HomeDelivery', label: isAr ? 'توصيل للمنزل' : 'À Domicile' },
                  { value: 'StopDesk', label: isAr ? 'استلام Stop-Desk' : 'Stop-Desk' },
                ]}
              />
            </div>
          </div>

          {/* Recipient Information with Operator Badge */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <LabelInput
              label={isAr ? 'اسم المستلم' : 'Destinataire (Nom & Prénom)'}
              value={recipientName}
              onChange={setRecipientName}
              placeholder="Ex: Abdelkader Meziani"
              required
            />

            <div>
              <LabelInput
                label={isAr ? 'هاتف المستلم' : 'Téléphone'}
                value={recipientPhone}
                onChange={setRecipientPhone}
                placeholder="0555 41 22 33"
                required
                suffix={
                  recipientPhone.trim() ? (
                    <span
                      data-sq="ctl-sm"
                      className={`t-cap font-semibold px-2 py-0.5 whitespace-nowrap ${
                        phoneValidation.operator === 'Mobilis'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                          : phoneValidation.operator === 'Djezzy'
                          ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
                          : phoneValidation.operator === 'Ooredoo'
                          ? 'bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300'
                          : phoneValidation.operator === 'Fixe'
                          ? 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                      }`}
                    >
                      {phoneValidation.valid ? phoneValidation.operator : 'Format Invalide'}
                    </span>
                  ) : undefined
                }
              />
            </div>
          </div>

          {/* Address & Wilaya */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <LabelSelect
              label={isAr ? 'ولاية الوجهة' : 'Wilaya de Destination'}
              value={destinationWilaya}
              onChange={(v) => setDestinationWilaya(extractStr(v))}
              options={wilayaOptions}
            />
            <LabelInput
              label={isAr ? 'العنوان والبلدية' : 'Adresse & Commune'}
              value={address}
              onChange={setAddress}
              placeholder="Cité, Bâtiment..."
              required
            />
          </div>

          {zoneResolution.isUnknownWilaya && (
            <div
              data-sq="ctl"
              data-sq-border="solid"
              className="flex items-start gap-2.5 p-3 bg-amber-50 dark:bg-amber-950/30 border-0 [--sq-stroke:#FDE68A] dark:[--sq-stroke:rgba(146,64,14,0.6)] text-amber-800 dark:text-amber-300 t-cap"
            >
              <AlertCircle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0 mt-0.5" />
              <span>
                {isAr
                  ? `رمز الولاية "${destinationWilaya}" غير مدرج في المرجع — تم تطبيق تعريفة المنطقة الاحتياطية (${currentZone}).`
                  : `Code wilaya "${destinationWilaya}" absent du référentiel — tarif de repli appliqué (${currentZone}).`}
              </span>
            </div>
          )}

          {/* Primary Weight & COD Essentials */}
          <div className="pt-3 border-t border-[var(--atr-divider)] grid grid-cols-1 sm:grid-cols-2 gap-3">
            <LabelInput
              label={isAr ? 'الوزن الفعلي (kg)' : 'Poids Réel (kg)'}
              type="number"
              step="0.1"
              min="0.1"
              value={weightKg}
              onChange={setWeightKg}
              suffix={
                <span className="t-cap text-[var(--brand-text)] font-semibold tabular-nums whitespace-nowrap">
                  Facturé: {tariffCalc.billableWeightKg} kg
                </span>
              }
            />
            <LabelInput
              label={isAr ? `مبلغ السلعة COD (${businessCurrency})` : `Montant à Encaisser COD (${businessCurrency})`}
              type="number"
              placeholder="5000"
              value={codAmount}
              onChange={setCodAmount}
              suffix={<span className="t-cap text-[var(--muted)]">{businessCurrency}</span>}
            />
          </div>

          {/* Progressive Disclosure: Volumetric Dimensions & Fragile Handling */}
          <div className="pt-2 border-t border-[var(--atr-divider)]">
            <button
              type="button"
              aria-expanded={showVolumetricOptions}
              onClick={() => setShowVolumetricOptions((prev) => !prev)}
              className="w-full flex items-center justify-between gap-3 py-2 text-start cursor-pointer group"
            >
              <div className="min-w-0">
                <span className="t-small font-semibold text-[var(--ink)] block">
                  {isAr ? 'الأبعاد الحجمية والعناية الخاصة' : 'Dimensions Volumétriques & Manutention'}
                </span>
                <span className="t-cap text-[var(--muted)] block truncate">
                  {formatDisclosureSummary(
                    [
                      `${lengthCm}×${widthCm}×${heightCm} cm`,
                      volumetricDetails.usedVolumetric ? `Vol ${volumetricDetails.volumetricWeightKg} kg` : undefined,
                      isFragile ? (isAr ? 'قابل للكسر' : 'Fragile') : undefined,
                    ],
                    isAr ? 'أبعاد قياسية (25×20×10 سم)' : 'Dimensions standard'
                  )}
                </span>
              </div>
              <ChevronDown
                size={16}
                strokeWidth={2}
                aria-hidden="true"
                className={`shrink-0 text-[var(--muted)] transition-transform duration-200 ${showVolumetricOptions ? 'rotate-180' : ''}`}
              />
            </button>

            {showVolumetricOptions && (
              <div className="pt-2 space-y-3">
                <div className="grid grid-cols-3 gap-2 t-cap">
                  <LabelInput
                    label="Longueur (cm)"
                    type="number"
                    value={lengthCm}
                    onChange={setLengthCm}
                  />
                  <LabelInput
                    label="Largeur (cm)"
                    type="number"
                    value={widthCm}
                    onChange={setWidthCm}
                  />
                  <LabelInput
                    label="Hauteur (cm)"
                    type="number"
                    value={heightCm}
                    onChange={setHeightCm}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 t-cap text-[var(--muted)]">
                  <span className="tabular-nums">
                    Vol: {volumetricDetails.volumetricWeightKg} kg vs Réel: {volumetricDetails.actualWeightKg} kg
                    {volumetricDetails.usedVolumetric ? (isAr ? ' (حجمي)' : ' (Volumétrique retenu)') : ''}
                  </span>
                </div>
                <label className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--atr-divider)] cursor-pointer select-none">
                  <span className="t-cap font-medium text-[var(--ink)]">
                    {isAr
                      ? `معاملة خاصة (طرد قابل للكسر / هش +${formatMoney(effectiveRule.fragileHandlingSurchargeDzd, businessCurrency)})`
                      : `Manutention Fragile (+${formatMoney(effectiveRule.fragileHandlingSurchargeDzd, businessCurrency)})`}
                  </span>
                  <input
                    type="checkbox"
                    checked={isFragile}
                    onChange={(e) => setIsFragile(e.target.checked)}
                    className="w-4 h-4 accent-[var(--pri)] cursor-pointer"
                  />
                </label>
              </div>
            )}
          </div>
        </form>

        {/* Pinned Footer with Focal COD Breakdown & Primary CTA */}
        <div className="shrink-0 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4">
            <div>
              <span className="t-cap text-[var(--muted)] block">
                {isAr ? `التوصيل (${effectiveRule.baseWeightKg}kg)` : `Livraison (${effectiveRule.baseWeightKg} kg)`}
              </span>
              <span className="t-small font-semibold tabular-nums text-[var(--ink)]">
                {formatMoney(tariffCalc.totalDeliveryFeeDzd, businessCurrency)}
              </span>
            </div>
            <div>
              <span className="t-cap text-[var(--muted)] block">Timbre Art. 317</span>
              <span className="t-small font-semibold tabular-nums text-[var(--warn-fg)]">
                +{formatMoney(tariffCalc.stampDutyDzd, businessCurrency)}
              </span>
            </div>
            <div>
              <span className="t-cap text-[var(--muted)] block">
                {isAr ? 'الصافي عند التسليم' : 'Net Client Porte'}
              </span>
              <span className="t-label font-semibold tabular-nums text-[var(--brand-text)]">
                {formatMoney(tariffCalc.totalRecipientPayableDzd, businessCurrency)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 ms-auto">
            <AtriumButton variant="ghost" size="sm" type="button" onClick={onClose}>
              {isAr ? 'إلغاء' : 'Annuler'}
            </AtriumButton>
            <AtriumButton variant="primary" size="sm" type="submit" form="logistics-shipment-form">
              {isAr ? 'حفظ وإصدار الباركود' : 'Enregistrer & Éditer AWB'}
            </AtriumButton>
          </div>
        </div>
      </div>
    </KineticModalShell>
  );
};
