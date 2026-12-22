import React, { useState, useEffect } from 'react';
import { X, Sprout, Check, ChevronDown } from 'lucide-react';
import { Button } from '@/atrium/core';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { AgriCropCycle, AgriParcel, AgriCyclePhase } from '../../../types';
import {
  useAtriumSelector,
  useAtriumActions,
  shallowEqualObjects,
  selectCurrentBusinessFromState,
  selectCurrentBranchFromState,
  showToast,
} from '../../../services/store';
import { FiscalDateWarningBanner } from '../../common/governance/FiscalDateWarningBanner';
import { t } from '../../../utils/i18n';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { formatMoney } from '../../../utils/rules';
import { KineticModalShell } from '../../ui/kinetic/KineticModalShell';
import {
  formatDisclosureSummary,
  resolveInitialDisclosureState,
} from '../../../utils/modalDisclosure';

interface AgriCropCycleModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (cycle: AgriCropCycle) => void;
  cycleToEdit: AgriCropCycle | null;
  parcels: AgriParcel[];
}

export const AgriCropCycleModal: React.FC<AgriCropCycleModalProps> = ({
  isOpen,
  onClose,
  onSave,
  cycleToEdit,
  parcels,
}) => {
  const { account, language, currentBusiness, currentBranch, currentUser } = useAtriumSelector(
    (s) => ({
      account: s.account,
      language: s.language,
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      currentUser: s.currentUser,
    }),
    shallowEqualObjects
  );
  const { allocateDocumentNumber } = useAtriumActions();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();
  const isAr = language === 'ar';

  const [parcelId, setParcelId] = useState(parcels[0]?.id || '');
  const [cropName, setCropName] = useState('');
  const [variety, setVariety] = useState('');
  const [campaignYear, setCampaignYear] = useState(() => String(new Date().getFullYear()));
  const [surfaceAllocatedHa, setSurfaceAllocatedHa] = useState('');
  const [seedLotNumber, setSeedLotNumber] = useState('');
  const [seedQuantityKg, setSeedQuantityKg] = useState('');
  const [sowingDate, setSowingDate] = useState('');
  const [projectedHarvestDate, setProjectedHarvestDate] = useState('');
  const [projectedYieldQtx, setProjectedYieldQtx] = useState('');
  const [actualYieldQtx, setActualYieldQtx] = useState('');
  const [currentPhase, setCurrentPhase] = useState<AgriCyclePhase>('planned');
  const [inputCost, setInputCost] = useState('');
  const [laborCost, setLaborCost] = useState('');
  const [machineryCost, setMachineryCost] = useState('');
  const [showSeedsAndCosts, setShowSeedsAndCosts] = useState(false);

  useEffect(() => {
    if (cycleToEdit) {
      setParcelId(cycleToEdit.parcelId);
      setCropName(cycleToEdit.cropName);
      setVariety(cycleToEdit.variety);
      setCampaignYear(String(cycleToEdit.campaignYear));
      setSurfaceAllocatedHa(String(cycleToEdit.surfaceAllocatedHa));
      setSeedLotNumber(cycleToEdit.seedLotNumber || '');
      setSeedQuantityKg(cycleToEdit.seedQuantityKg ? String(cycleToEdit.seedQuantityKg) : '');
      setSowingDate(cycleToEdit.sowingDate);
      setProjectedHarvestDate(cycleToEdit.projectedHarvestDate);
      setProjectedYieldQtx(String(cycleToEdit.projectedYieldQtx));
      setActualYieldQtx(cycleToEdit.actualYieldQtx ? String(cycleToEdit.actualYieldQtx) : '');
      setCurrentPhase(cycleToEdit.currentPhase);
      setInputCost(String(cycleToEdit.totalInputCostDzd || 0));
      setLaborCost(String(cycleToEdit.totalLaborCostDzd || 0));
      setMachineryCost(String(cycleToEdit.totalMachineryCostDzd || 0));
      setShowSeedsAndCosts(
        resolveInitialDisclosureState(true, [
          cycleToEdit.seedLotNumber,
          cycleToEdit.seedQuantityKg,
          cycleToEdit.actualYieldQtx,
          cycleToEdit.totalInputCostDzd > 0 ? cycleToEdit.totalInputCostDzd : undefined,
          cycleToEdit.totalLaborCostDzd > 0 ? cycleToEdit.totalLaborCostDzd : undefined,
          cycleToEdit.totalMachineryCostDzd > 0 ? cycleToEdit.totalMachineryCostDzd : undefined,
        ])
      );
    } else {
      setParcelId(parcels[0]?.id || '');
      setCropName('');
      setVariety('');
      setCampaignYear(String(new Date().getFullYear()));
      setSurfaceAllocatedHa('');
      setSeedLotNumber('');
      setSeedQuantityKg('');
      setSowingDate('');
      setProjectedHarvestDate('');
      setProjectedYieldQtx('');
      setActualYieldQtx('');
      setCurrentPhase('planned');
      setInputCost('');
      setLaborCost('');
      setMachineryCost('');
      setShowSeedsAndCosts(false);
    }
  }, [cycleToEdit, parcels, isOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor) return;
    const surfaceVal = parseFloat(surfaceAllocatedHa);
    const projectedVal = projectedYieldQtx.trim() ? parseFloat(projectedYieldQtx) : 0;
    if (
      !parcelId ||
      !cropName.trim() ||
      isNaN(surfaceVal) ||
      surfaceVal <= 0 ||
      isNaN(projectedVal) ||
      projectedVal < 0
    ) {
      showToast({
        type: 'error',
        title: isAr ? 'بيانات ناقصة' : 'Champs requis',
        message: isAr
          ? 'يرجى إدخال القطعة الفلاحية واسم المحصول والمساحة المخصصة'
          : 'Veuillez renseigner la parcelle, la culture et la surface allouée (> 0 ha)',
      });
      return;
    }
    const activeAccountId = (cycleToEdit?.accountId || currentBranch?.accountId || account?.id || '').trim();
    const activeBranchId = (cycleToEdit?.branchId || currentBranch?.id || '').trim();
    if (!activeAccountId || !activeBranchId) {
      showToast({
        type: 'error',
        title: t('tenant_context_missing_title', language),
        message: t('tenant_context_missing_msg', language),
      });
      return;
    }
    const resolvedSowingDate = sowingDate || new Date().toISOString().split('T')[0];
    const payload: AgriCropCycle = {
      id: cycleToEdit?.id || `cycle_${Date.now()}`,
      accountId: activeAccountId,
      businessId: currentBusiness?.id || currentBranch?.businessId || '',
      branchId: activeBranchId,
      staffId: currentUser?.id || '',
      parcelId,
      cropName: cropName.trim(),
      variety: variety.trim(),
      campaignYear: parseInt(campaignYear, 10) || new Date().getFullYear(),
      surfaceAllocatedHa: surfaceVal,
      seedLotNumber:
        seedLotNumber.trim() ||
        (!cycleToEdit ? allocateDocumentNumber('agri_cycle', resolvedSowingDate, 'CYC').formattedNumber : undefined),
      seedQuantityKg: seedQuantityKg ? parseFloat(seedQuantityKg) : undefined,
      sowingDate: resolvedSowingDate,
      projectedHarvestDate,
      projectedYieldQtx: projectedVal,
      actualYieldQtx: actualYieldQtx ? parseFloat(actualYieldQtx) : undefined,
      currentPhase,
      activeDarLockoutUntil: cycleToEdit?.activeDarLockoutUntil,
      activePestWarning: cycleToEdit?.activePestWarning,
      totalInputCostDzd: parseFloat(inputCost) || 0,
      totalLaborCostDzd: parseFloat(laborCost) || 0,
      totalMachineryCostDzd: parseFloat(machineryCost) || 0,
      createdAt: cycleToEdit?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    onSave(payload);
  };

  const parcelOptions = parcels.map((p) => ({
    value: p.id,
    label: `${p.code} - ${p.name} (${p.surfaceHectares} ha)`,
  }));

  const phaseOptions: { value: AgriCyclePhase; label: string }[] = [
    { value: 'planned', label: isAr ? 'مخطط له (Planifié)' : 'Planifié (Budget)' },
    { value: 'sowing', label: isAr ? 'البذر والشتل (Semis)' : 'Semis / Plantation' },
    { value: 'vegetative', label: isAr ? 'نمو وعناية (Croissance)' : 'Croissance & Végétation' },
    { value: 'treatment_locked', label: isAr ? 'معالجة مغلقة (DAR Actif)' : 'Traitement Phyto (Verrouillé DAR)' },
    { value: 'ready_harvest', label: isAr ? 'جاهز للحصاد (Prêt Récolte)' : 'Prêt pour Récolte' },
    { value: 'closed', label: isAr ? 'مكتمل ومغلق (Clôturé)' : 'Clôturé (Bilan Final)' },
  ];

  return (
    <KineticModalShell isOpen={isOpen} onClose={onClose} maxWidthClass="max-w-2xl" zIndexClass="z-[9990]">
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
              className="w-10 h-10 bg-[var(--pri)]/15 text-[var(--brand-text)] flex items-center justify-center font-semibold shrink-0"
            >
              <Sprout size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <h2 className="t-dialog font-semibold text-[var(--ink)] truncate">
              {cycleToEdit
                ? (isAr ? 'تعديل دورة المحصول الفلاحي' : 'Modifier le Cycle de Culture')
                : (isAr ? 'فتح دورة محصول وموسم فلاحي جديد' : 'Nouveau Cycle de Culture & Assolement')}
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
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelSelect
                  field="Parcel"
                  label={isAr ? 'القطعة الفلاحية المخصصة *' : 'Parcelle Cadastrale *'}
                  value={parcelId}
                  onChange={(val) => setParcelId(val)}
                  options={parcelOptions}
                  width="100%"
                  height={40}
                  corner={12}
                />

                <LabelSelect
                  field="CurrentPhase"
                  label={isAr ? 'مرحلة الدورة الحالية *' : 'Phase Actuelle du Cycle *'}
                  value={currentPhase}
                  onChange={(val) => setCurrentPhase(val as AgriCyclePhase)}
                  options={phaseOptions}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelInput
                  field="CropName"
                  label={isAr ? 'المحصول الفلاحي *' : 'Désignation de la Culture *'}
                  placeholder="Ex: Tomates Maraîchères, Blé Dur, Pommes de Terre"
                  value={cropName}
                  onChange={setCropName}
                  width="100%"
                  height={40}
                  corner={12}
                  required
                />
                <LabelInput
                  field="Variety"
                  label={isAr ? 'الصنف / السلالة' : 'Variété / Cultivar'}
                  placeholder="Ex: Marmande F1, Spunta, Simeto"
                  value={variety}
                  onChange={setVariety}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--atr-divider)] space-y-3">
              <div className="t-small font-semibold text-[var(--brand-text)]">
                {isAr ? 'المساحة، التواريخ والمردود المستهدف' : 'Surface, Calendrier & Rendement Cible'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 tabular-nums">
                <LabelInput
                  field="SurfaceAllocatedHa"
                  label={isAr ? 'المساحة المخصصة (هكتار) *' : 'Surface Allouée (ha) *'}
                  type="number"
                  step="0.1"
                  placeholder="3.5"
                  value={surfaceAllocatedHa}
                  onChange={setSurfaceAllocatedHa}
                  width="100%"
                  height={40}
                  corner={12}
                  required
                />
                <LabelInput
                  field="ProjectedYieldQtx"
                  label={isAr ? 'المحصول المتوقع (قنطار)' : 'Rendement Prévu (Quintaux)'}
                  type="number"
                  placeholder="1400"
                  value={projectedYieldQtx}
                  onChange={setProjectedYieldQtx}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelInput
                  field="SowingDate"
                  label={isAr ? 'تاريخ البذر / الشتل' : 'Date de Semis / Plantation'}
                  type="date"
                  value={sowingDate}
                  onChange={setSowingDate}
                  width="100%"
                  height={40}
                  corner={12}
                />
                <LabelInput
                  field="ProjectedHarvestDate"
                  label={isAr ? 'تاريخ الجني المتوقع' : 'Date Récolte Prévue'}
                  type="date"
                  value={projectedHarvestDate}
                  onChange={setProjectedHarvestDate}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
              <FiscalDateWarningBanner dateIso={sowingDate} compact />
            </div>

            <div className="pt-4 border-t border-[var(--atr-divider)] space-y-3">
              <button
                type="button"
                aria-expanded={showSeedsAndCosts}
                onClick={() => setShowSeedsAndCosts((v) => !v)}
                className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-[var(--r-ctl,12px)] bg-[var(--pod)] hover:bg-[var(--hover)] transition-colors text-start cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="t-small font-semibold text-[var(--ink)]">
                    {isAr ? 'حصة البذور، الميزانية والمردود الفعلي' : 'Semences Certifiées, Budget & Réalisé'}
                  </div>
                  {!showSeedsAndCosts && (
                    <div className="t-cap text-[var(--muted)] truncate">
                      {formatDisclosureSummary(
                        [
                          seedLotNumber.trim() || null,
                          seedQuantityKg ? `${seedQuantityKg} kg` : null,
                          Number(inputCost) > 0 || Number(laborCost) > 0 || Number(machineryCost) > 0
                            ? formatMoney((parseFloat(inputCost) || 0) + (parseFloat(laborCost) || 0) + (parseFloat(machineryCost) || 0), businessCurrency)
                            : null,
                        ],
                        isAr ? 'البذور والميزانية اختياري' : 'Lot semence, campagne et coûts'
                      )}
                    </div>
                  )}
                </div>
                <ChevronDown
                  size={16}
                  className={`shrink-0 text-[var(--muted)] transition-transform ${showSeedsAndCosts ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>

              {showSeedsAndCosts && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
                    <LabelInput
                      field="CampaignYear"
                      label={isAr ? 'السنة / الحملة' : 'Campagne Agricole'}
                      type="number"
                      value={campaignYear}
                      onChange={setCampaignYear}
                      width="100%"
                      height={40}
                      corner={12}
                    />
                    <LabelInput
                      field="SeedLotNumber"
                      label={isAr ? 'رقم حصة البذور' : 'N° Lot Semence Certifiée'}
                      placeholder="Ex: CCLS-2026-88"
                      value={seedLotNumber}
                      onChange={setSeedLotNumber}
                      width="100%"
                      height={40}
                      corner={12}
                    />
                    <LabelInput
                      field="SeedQuantityKg"
                      label={isAr ? 'كمية البذور (كغ)' : 'Semence Utilisée (Kg)'}
                      type="number"
                      placeholder="40"
                      value={seedQuantityKg}
                      onChange={setSeedQuantityKg}
                      width="100%"
                      height={40}
                      corner={12}
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 tabular-nums">
                    <LabelInput
                      field="ActualYieldQtx"
                      label={isAr ? 'المحصول المحقق فعلياً (قنطار)' : 'Rendement Réalisé (Quintaux)'}
                      type="number"
                      placeholder="Ex: 1150"
                      value={actualYieldQtx}
                      onChange={setActualYieldQtx}
                      width="100%"
                      height={40}
                      corner={12}
                    />
                    <LabelInput
                      field="InputCost"
                      label={isAr ? `تكلفة الأسمدة والبذور (${businessCurrency})` : `Intrants & Semences (${businessCurrency})`}
                      type="number"
                      placeholder="0"
                      value={inputCost}
                      onChange={setInputCost}
                      width="100%"
                      height={40}
                      corner={12}
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 tabular-nums">
                    <LabelInput
                      field="LaborCost"
                      label={isAr ? `أجور العمال والتجميع (${businessCurrency})` : `Main d’Œuvre Tâcherons (${businessCurrency})`}
                      type="number"
                      placeholder="0"
                      value={laborCost}
                      onChange={setLaborCost}
                      width="100%"
                      height={40}
                      corner={12}
                    />
                    <LabelInput
                      field="MachineryCost"
                      label={isAr ? `الوقود والعتاد (${businessCurrency})` : `Carburant & Matériel (${businessCurrency})`}
                      type="number"
                      placeholder="0"
                      value={machineryCost}
                      onChange={setMachineryCost}
                      width="100%"
                      height={40}
                      corner={12}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="shrink-0 flex items-center justify-end gap-2.5 px-6 py-4 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)]">
            <Button tone="soft" size={40} onClick={onClose} type="button">
              {isAr ? 'إلغاء' : 'Annuler'}
            </Button>
            {!isReadOnlyAuditor && (
              <Button tone="accent" size={40} type="submit" leading={<Check size={16} strokeWidth={2} aria-hidden="true" />}>
                {cycleToEdit
                  ? (isAr ? 'حفظ التعديلات' : 'Enregistrer Modifications')
                  : (isAr ? 'تأكيد فتح الدورة' : 'Valider le Cycle de Culture')}
              </Button>
            )}
          </div>
        </form>
      </div>
    </KineticModalShell>
  );
};
