import React, { useEffect, useRef, useState } from 'react';
import { X, Milk, AlertTriangle, Check, Thermometer, ChevronDown } from 'lucide-react';
import { Button } from '@/atrium/core';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LiveSegmentedControl } from '../../ui/live/LiveSegmentedControl';
import { AgriMilkingRecord, AgriDairyCow } from '../../../types';
import {
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBusinessFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentBranchFromState,
  showToast,
} from '../../../services/store';
import { t } from '../../../utils/i18n';
import { computeOnilMilkSubsidy } from '../../../utils/agriRules';
import { evaluateMilkingBatchCompliance } from '../../../utils/agricultureDepth';
import { formatMoney } from '../../../utils/rules';
import { KineticModalShell } from '../../ui/kinetic/KineticModalShell';
import { formatDisclosureSummary } from '../../../utils/modalDisclosure';
import { useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';

interface AgriMilkingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (record: AgriMilkingRecord) => { ok: boolean; code?: string } | void;
  dairyCows: AgriDairyCow[];
}

export const AgriMilkingModal: React.FC<AgriMilkingModalProps> = ({
  isOpen,
  onClose,
  onSave,
  dairyCows,
}) => {
  const { account, language, currentBusiness, currentBusinessConfig, currentBranch, currentUser } = useAtriumSelector(
    (s) => ({
      account: s.account,
      language: s.language,
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      currentUser: s.currentUser,
    }),
    shallowEqualObjects
  );
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const onilSubsidyRate = currentBusinessConfig.categorySettings?.onilSubsidyPerLiterDzd ?? 12;
  const onilMilkPrice = currentBusinessConfig.categorySettings?.onilMilkPricePerLiterDzd ?? 48;
  const businessCurrency = currentBusinessConfig.currency || 'DZD';

  const [sessionDate, setSessionDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [sessionPeriod, setSessionPeriod] = useState<'morning' | 'evening'>('morning');
  const [totalTankLiters, setTotalTankLiters] = useState('');
  const [tankTemperature, setTankTemperature] = useState('');
  const [destinationDairy, setDestinationDairy] = useState(() =>
    '__custom__'
  );
  const [customDairyName, setCustomDairyName] = useState('');
  const [dairyDeliverySlipNo, setDairyDeliverySlipNo] = useState('');
  const [fatContentMg, setFatContentMg] = useState('');
  const [density, setDensity] = useState('');
  const [showQualityAndSlip, setShowQualityAndSlip] = useState(false);

  // Automatically count cows under withholding
  const lockedCows = dairyCows.filter((c) => c.isInWithholdingLockout || c.healthStatus === 'InTreatment' || c.healthStatus === 'Quarantine');
  const estimatedWithholdingLiters = lockedCows.reduce((acc, c) => acc + (c.dailyAvgLiters || c.dailyProductionLiters || 20) / 2, 0);

  const [rejectedWithholdingLiters, setRejectedWithholdingLiters] = useState(
    estimatedWithholdingLiters > 0 ? String(Math.round(estimatedWithholdingLiters)) : ''
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const estimatedWithholdingRef = useRef(estimatedWithholdingLiters);
  estimatedWithholdingRef.current = estimatedWithholdingLiters;

  useEffect(() => {
    if (!isOpen) return;
    setSessionDate(new Date().toISOString().split('T')[0]);
    setSessionPeriod('morning');
    setTotalTankLiters('');
    setTankTemperature('');
    setDestinationDairy('__custom__');
    setCustomDairyName('');
    setDairyDeliverySlipNo('');
    setFatContentMg('');
    setDensity('');
    setShowQualityAndSlip(false);
    setRejectedWithholdingLiters(
      estimatedWithholdingRef.current > 0 ? String(Math.round(estimatedWithholdingRef.current)) : ''
    );
    setIsSubmitting(false);
  }, [isOpen]);

  const total = parseFloat(totalTankLiters) || 0;
  const rejected = parseFloat(rejectedWithholdingLiters) || 0;
  const parsedTemp = parseFloat(tankTemperature);
  const temp = isNaN(parsedTemp) ? 0 : parsedTemp;
  const isTempEntered = tankTemperature.trim() !== '' && !isNaN(parsedTemp);
  const isTempOutOfRange = isTempEntered && (parsedTemp < 2.0 || parsedTemp > 6.0);
  const hasUnexcludedWithholding = lockedCows.length > 0 && rejected <= 0;

  const compliance = evaluateMilkingBatchCompliance({
    sessionDate,
    sessionPeriod,
    totalTankLiters: total > 0 ? total : 100,
    tankTemperatureCelsius: isTempEntered ? parsedTemp : Number.NaN,
    manualRejectedLiters: rejectedWithholdingLiters.trim() === '' ? undefined : rejected,
    dairyCows,
    subsidyRateDzd: onilSubsidyRate,
  });
  const subsidy = computeOnilMilkSubsidy(total, rejected, onilSubsidyRate);
  const estimatedCollectionValue = Math.round(subsidy.conformingLiters * onilMilkPrice);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || isReadOnlyAuditor) return;
    if (total <= 0) {
      showToast({
        type: 'error',
        title: isAr ? 'بيانات ناقصة' : isEn ? 'Missing fields' : 'Champs requis',
        message: isAr
          ? 'يرجى إدخال كمية الحليب بشكل صحيح'
          : isEn
          ? 'Please enter total milking volume'
          : 'Veuillez saisir le volume total trait',
      });
      return;
    }
    if (!isTempEntered) {
      showToast({
        type: 'error',
        title: isAr ? 'درجة الحرارة مطلوبة' : isEn ? 'Temperature Required' : 'Température requise',
        message: isAr
          ? 'يرجى إدخال درجة حرارة الخزان المقاسة [2.0°C – 6.0°C]'
          : isEn
          ? 'Please enter the measured refrigerated tank temperature (°C)'
          : 'Veuillez saisir la température mesurée du tank réfrigéré (°C)',
      });
      return;
    }
    if (isTempOutOfRange) {
      showToast({
        type: 'error',
        title: isAr ? 'رفض سلسلة التبريد' : isEn ? 'Cold-Chain Violation' : 'Chaîne du Froid Non Conforme',
        message: isAr
          ? `حرارة الخزان (${parsedTemp}°C) خارج النطاق المسموح [2.0°C – 6.0°C]. تم حظر الحصة.`
          : isEn
          ? `Tank temperature (${parsedTemp}°C) outside allowed [2.0°C – 6.0°C]. Batch blocked.`
          : `Température tank (${parsedTemp}°C) hors plage réglementaire [2.0°C – 6.0°C]. Lot bloqué.`,
      });
      return;
    }
    if (hasUnexcludedWithholding) {
      showToast({
        type: 'error',
        title: isAr ? 'عزل المضادات الحيوية إلزامي' : isEn ? 'Antibiotic Withholding Required' : 'Exclusion Antibiotique Obligatoire',
        message: isAr
          ? `يوجد ${lockedCows.length} أبقار قيد السحب الدوائي ويجب استبعاد لتراتها (> 0 لتر).`
          : isEn
          ? `${lockedCows.length} cow(s) under antibiotic lockout — rejected liters must be > 0.`
          : `${lockedCows.length} vache(s) sous délai d'attente — le volume écarté doit être > 0 L.`,
      });
      return;
    }
    const activeAccountId = (currentBranch?.accountId || account?.id || '').trim();
    const activeBranchId = (currentBranch?.id || '').trim();
    if (!activeAccountId || !activeBranchId) {
      showToast({
        type: 'error',
        title: t('tenant_context_missing_title', language),
        message: t('tenant_context_missing_msg', language),
      });
      return;
    }
    const resolvedDairyName =
      destinationDairy === '__custom__'
        ? customDairyName.trim() || 'Laiterie Agréée Régionale'
        : destinationDairy.trim();
    setIsSubmitting(true);
    try {
      const payload: AgriMilkingRecord = {
        id: `milk_${Date.now()}`,
        accountId: activeAccountId,
        businessId: currentBusiness?.id || currentBranch?.businessId || '',
        branchId: activeBranchId,
        staffId: currentUser?.id || '',
        sessionDate: sessionDate || new Date().toISOString().split('T')[0],
        sessionPeriod,
        totalTankLiters: total,
        rejectedWithholdingLiters: rejected,
        conformingLiters: subsidy.conformingLiters,
        tankTemperatureCelsius: parsedTemp,
        destinationDairy: resolvedDairyName,
        dairyDeliverySlipNo: dairyDeliverySlipNo.trim() || undefined,
        fatContentMg: parseFloat(fatContentMg) || undefined,
        density: parseFloat(density) || undefined,
        onilSubsidyRateDzd: onilSubsidyRate,
        onilTotalSubsidyDzd: subsidy.subsidyAmountDzd,
        operatorStaffId: currentUser?.id || '',
        createdAt: new Date().toISOString(),
      };
      const res = onSave(payload);
      if (!res || res.ok !== false) {
        onClose();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const dairyOptions = [
    { value: 'Laiterie Giplait Draa Ben Khedda', label: 'Laiterie Giplait Draa Ben Khedda (Groupe Public)' },
    { value: 'Laiterie Giplait Birkhadem, Alger', label: 'Laiterie Giplait Birkhadem, Alger' },
    { value: 'Laiterie Soummam Akbou', label: 'Laiterie Soummam (Akbou, Bejaia)' },
    { value: 'Laiterie Tchin-Lait Candia Baraki', label: 'Tchin-Lait Candia (Baraki)' },
    { value: 'Laiterie Trèfle Blida', label: 'Laiterie Trèfle (Zone Industrielle Benboulaid, Blida)' },
    { value: '__custom__', label: isAr ? 'ملبنة أخرى (إدخال مخصص)...' : isEn ? 'Other Approved Dairy (Custom)...' : 'Autre laiterie agréée (Saisie libre)...' },
  ];

  return (
    <KineticModalShell isOpen={isOpen} onClose={onClose} maxWidthClass="max-w-xl" zIndexClass="z-[9990]">
      <div
        data-sq="panel"
        data-sq-border="solid"
        dir={isAr ? 'rtl' : 'ltr'}
        className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full flex flex-col max-h-[90dvh] overflow-hidden"
      >
        <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
          <div className="flex items-center gap-3 min-w-0">
            <div
              data-sq="tile"
              data-sq-border="none"
              className="w-10 h-10 bg-blue-500/15 text-blue-600 flex items-center justify-center font-semibold shrink-0"
            >
              <Milk size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <h2 className="t-dialog font-semibold text-[var(--ink)] truncate">
              {isAr ? 'تسجيل جلسة حلب وتبريد الحليب' : 'Enregistrer une Session de Traite & Tank'}
            </h2>
          </div>
          <button
            type="button"
            aria-label={isAr ? 'إغلاق' : 'Fermer'}
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition cursor-pointer shrink-0"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-5">
            {/* ONIL Subsidy Live Payout Calculation Box */}
            <div
              data-sq="card"
              data-sq-border="solid"
              style={{ '--sq-stroke': 'rgba(16, 185, 129, 0.3)' } as React.CSSProperties}
              className="p-4 bg-emerald-500/10 t-cap space-y-1.5 text-emerald-900 dark:text-emerald-300"
            >
              <div className="flex justify-between items-center">
                <span className="font-medium">Volume Conforme Éligible :</span>
                <span className="tabular-nums font-semibold">{subsidy.conformingLiters.toLocaleString()} Litres</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="font-medium">Valeur Collecte Lait ({onilMilkPrice} {businessCurrency}/L) :</span>
                <span className="tabular-nums font-semibold">
                  {formatMoney(estimatedCollectionValue, businessCurrency)}
                </span>
              </div>
              <div className="flex justify-between items-center pt-1 border-t border-emerald-500/20">
                <span className="font-semibold">Subvention ONIL ({onilSubsidyRate} {businessCurrency}/L) :</span>
                <span className="tabular-nums font-semibold t-label text-[var(--brand-text)]">
                  + {formatMoney(subsidy.subsidyAmountDzd, businessCurrency)}
                </span>
              </div>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <LabelInput
                  field="SessionDate"
                  label={isAr ? 'تاريخ الحلب' : 'Date de la Traite'}
                  type="date"
                  value={sessionDate}
                  onChange={setSessionDate}
                  width="100%"
                  height={40}
                  corner={12}
                />
                <div className="space-y-1">
                  <span className="block t-cap font-semibold text-[var(--muted)]">
                    {isAr ? 'فترة الحلب' : 'Période de Traite'}
                  </span>
                  <LiveSegmentedControl
                    size="md"
                    fullWidth
                    value={sessionPeriod}
                    onChange={(val) => setSessionPeriod(val as 'morning' | 'evening')}
                    options={[
                      { value: 'morning', label: isAr ? 'الصباح' : 'Matin (05h)' },
                      { value: 'evening', label: isAr ? 'المساء' : 'Soir (16h30)' },
                    ]}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 tabular-nums">
                <LabelInput
                  field="TotalTankLiters"
                  label={isAr ? 'إجمالي لترات الحلب بالخزان *' : 'Volume Total Trait (Litres) *'}
                  type="number"
                  placeholder="480"
                  value={totalTankLiters}
                  onChange={setTotalTankLiters}
                  width="100%"
                  height={40}
                  corner={12}
                  required
                />
                <LabelInput
                  field="TankTemperature"
                  label={isAr ? 'حرارة الخزان (°C) *' : 'Température Tank Réfrigéré (°C) *'}
                  type="number"
                  step="0.1"
                  placeholder="3.8"
                  value={tankTemperature}
                  onChange={setTankTemperature}
                  width="100%"
                  height={40}
                  corner={12}
                  required
                />
              </div>

              {isTempEntered && (isTempOutOfRange || temp > 4.0) && (
                <div
                  data-sq="card"
                  data-sq-border="solid"
                  style={{
                    '--sq-stroke': isTempOutOfRange
                      ? 'rgba(220, 38, 38, 0.5)'
                      : 'rgba(245, 158, 11, 0.35)',
                  } as React.CSSProperties}
                  className={`p-3 flex items-center gap-2 t-cap ${
                    isTempOutOfRange
                      ? 'bg-red-500/10 text-red-800 dark:text-red-300'
                      : 'bg-amber-500/10 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  <span className={`inline-flex items-center justify-center shrink-0 ${isTempOutOfRange ? 'text-[var(--danger-fg)]' : 'text-[var(--warn-fg)]'}`}><Thermometer size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                  <div>
                    <span className="font-semibold">
                      {isTempOutOfRange
                        ? isAr
                          ? 'رفض حرج: حرارة الخزان خارج [2.0°C – 6.0°C]'
                          : isEn
                          ? 'CRITICAL REJECT: Tank Temp outside [2.0°C – 6.0°C]'
                          : 'REJET CRITIQUE : Température hors plage [2.0°C – 6.0°C]'
                        : isAr
                        ? 'تنبيه: حرارة الخزان أعلى من المعيار (>4°C)'
                        : 'Attention : Température au-dessus de 4°C'}
                    </span>
                    <p className="t-cap opacity-85 mt-0.5">
                      {isTempOutOfRange
                        ? isAr
                          ? 'الجمع مرفوض حمايةً لسلامة الحليب ودعم ONIL.'
                          : 'Validation bloquée : risque sanitaire / perte de la prime ONIL.'
                        : isAr
                        ? 'الحرارة المثالية لتخزين الحليب هي بين +3.5°C و +4.0°C لتفادي التحمض.'
                        : 'La plage optimale de conservation du lait cru est de +3.5°C à +4.0°C pour éviter l’acidification.'}
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-[var(--atr-divider)] space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="t-small font-semibold text-[var(--ink)]">
                  {isAr ? 'عزل الحليب المعالج بالمضادات الحيوية' : 'Exclusion Sanitaire & Laiterie'}
                </span>
                <span className="t-cap text-amber-600 font-medium tabular-nums">
                  {lockedCows.length} {isAr ? 'أبقار قيد السحب' : 'vache(s) sous traitement'}
                  {lockedCows.length > 0 && ` · ${compliance.activeWithholdingSessionsRemaining} ${isAr ? 'حلبات متبقية' : isEn ? 'session(s) left' : 'traite(s) restantes'}`}
                </span>
              </div>

              {hasUnexcludedWithholding && (
                <div
                  data-sq="card"
                  data-sq-border="solid"
                  style={{ '--sq-stroke': 'rgba(220, 38, 38, 0.45)' } as React.CSSProperties}
                  className="p-2.5 bg-red-500/10 text-red-700 dark:text-red-300 t-cap flex items-center gap-2"
                >
                  <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
                  <span>
                    {isAr
                      ? 'يجب إدخال كمية الحليب المستبعد (> 0 لتر) قبل التأكيد.'
                      : `Exclusion obligatoire : veuillez saisir > 0 L écartés (estimation ~${Math.round(estimatedWithholdingLiters)} L).`}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelInput
                  field="RejectedWithholdingLiters"
                  label={
                    lockedCows.length > 0
                      ? isAr
                        ? 'اللترات المعزولة المهدورة *'
                        : 'Litres Écartés / Jetés *'
                      : isAr
                      ? 'اللترات المعزولة المهدورة'
                      : 'Litres Écartés / Jetés'
                  }
                  type="number"
                  placeholder="0"
                  value={rejectedWithholdingLiters}
                  onChange={setRejectedWithholdingLiters}
                  width="100%"
                  height={40}
                  corner={12}
                  required={lockedCows.length > 0}
                />
                <LabelSelect
                  field="DestinationDairy"
                  label={isAr ? 'الملبنة المستلمة المعتمدة' : 'Laiterie Destinataire Agréée'}
                  value={destinationDairy}
                  onChange={setDestinationDairy}
                  options={dairyOptions}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>

              {destinationDairy === '__custom__' && (
                <LabelInput
                  field="CustomDestinationDairy"
                  label={isAr ? 'اسم الملبنة الجهوية' : isEn ? 'Custom Dairy Name' : 'Nom de la Laiterie'}
                  placeholder="Ex: Laiterie Tell Sétif"
                  value={customDairyName}
                  onChange={setCustomDairyName}
                  width="100%"
                  height={40}
                  corner={12}
                />
              )}
            </div>

            <div className="pt-4 border-t border-[var(--atr-divider)] space-y-3">
              <button
                type="button"
                aria-expanded={showQualityAndSlip}
                onClick={() => setShowQualityAndSlip((v) => !v)}
                className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-[var(--r-ctl,12px)] bg-[var(--pod)] hover:bg-[var(--hover)] transition-colors text-start cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="t-small font-semibold text-[var(--ink)]">
                    {isAr ? 'وصل التسليم وتحاليل المادة الدسمة' : 'Bon de Livraison & Qualité Lait'}
                  </div>
                  {!showQualityAndSlip && (
                    <div className="t-cap text-[var(--muted)] truncate">
                      {formatDisclosureSummary(
                        [
                          dairyDeliverySlipNo.trim() || null,
                          fatContentMg ? `${fatContentMg} g/L MG` : null,
                          density ? `d=${density}` : null,
                        ],
                        isAr ? 'وصل BL، المادة الدسمة والكثافة' : 'N° BL, matière grasse, densité'
                      )}
                    </div>
                  )}
                </div>
                <ChevronDown
                  size={16}
                  className={`shrink-0 text-[var(--muted)] transition-transform ${showQualityAndSlip ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>

              {showQualityAndSlip && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
                  <LabelInput
                    field="DairyDeliverySlipNo"
                    label={isAr ? 'رقم وصل التسليم (BL)' : 'N° BL Laiterie'}
                    placeholder="Ex: BL-GIP-2026-0001"
                    value={dairyDeliverySlipNo}
                    onChange={setDairyDeliverySlipNo}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                  <LabelInput
                    field="FatContentMg"
                    label={isAr ? 'نسبة المادة الدسمة (غ/ل)' : 'Matière Grasse (g/L)'}
                    type="number"
                    step="0.1"
                    placeholder="35.2"
                    value={fatContentMg}
                    onChange={setFatContentMg}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                  <LabelInput
                    field="Density"
                    label={isAr ? 'الكثافة (Densité)' : 'Densité'}
                    type="number"
                    step="0.001"
                    placeholder="1.030"
                    value={density}
                    onChange={setDensity}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                </div>
              )}
            </div>
          </div>

          <div className="shrink-0 flex items-center justify-end gap-2.5 px-6 py-4 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)]">
            <Button tone="soft" size={40} onClick={onClose} type="button">
              {isAr ? 'إغلاق' : 'Fermer'}
            </Button>
            {!isReadOnlyAuditor && (
              <Button tone="accent" size={40} type="submit" disabled={isSubmitting} leading={<Check size={16} strokeWidth={2} aria-hidden="true" />}>
                {isAr ? 'تأكيد وقيد جلسة الحلب' : 'Valider la Session de Traite'}
              </Button>
            )}
          </div>
        </form>
      </div>
    </KineticModalShell>
  );
};
