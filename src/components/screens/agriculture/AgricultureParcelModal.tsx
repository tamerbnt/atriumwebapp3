import React, { useState, useEffect } from 'react';
import { ChevronDown, Sprout, X } from 'lucide-react';
import {
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBusinessFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentBranchFromState,
} from '../../../services/store';
import { t } from '../../../utils/i18n';
import { useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { AgriParcel, AgriTenureType, AgriIrrigationType, AgriParcelStatus } from '../../../types';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { Button } from '@/atrium/core';
import { KineticModalShell } from '../../ui/kinetic/KineticModalShell';
import {
  formatDisclosureSummary,
  resolveInitialDisclosureState,
} from '../../../utils/modalDisclosure';

interface AgricultureParcelModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (parcel: AgriParcel) => void;
  initialData?: AgriParcel | null;
}

export const AgricultureParcelModal: React.FC<AgricultureParcelModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialData,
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
  const isAr = language === 'ar';
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const waterQuotaPerHa = currentBusinessConfig.categorySettings?.waterQuotaM3PerHa ?? 4500;

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [tenureType, setTenureType] = useState<AgriTenureType>('concession_loi_10_03');
  const [cadastralSection, setCadastralSection] = useState('');
  const [cadastralDeedRef, setCadastralDeedRef] = useState('');
  const [surfaceHectares, setSurfaceHectares] = useState('');
  const [irrigationType, setIrrigationType] = useState<AgriIrrigationType>('Drip');
  const [anrhAnnualQuotaM3, setAnrhAnnualQuotaM3] = useState('');
  const [soilType, setSoilType] = useState('');
  const [currentCrop, setCurrentCrop] = useState('');
  const [plantingDate, setPlantingDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [expectedHarvestDate, setExpectedHarvestDate] = useState('');
  const [status, setStatus] = useState<AgriParcelStatus>('Growing');
  const [notes, setNotes] = useState('');
  const [showCadastreAndSchedule, setShowCadastreAndSchedule] = useState(false);

  useEffect(() => {
    if (initialData) {
      setName(initialData.name);
      setCode(initialData.code || '');
      setTenureType(initialData.tenureType || 'concession_loi_10_03');
      setCadastralSection(initialData.cadastralSection || '');
      setCadastralDeedRef(initialData.cadastralDeedRef || '');
      setSurfaceHectares(String(initialData.surfaceHectares));
      setIrrigationType(initialData.irrigationType);
      setAnrhAnnualQuotaM3(initialData.anrhAnnualQuotaM3 ? String(initialData.anrhAnnualQuotaM3) : '');
      setSoilType(initialData.soilType);
      setCurrentCrop(initialData.currentCrop || '');
      setPlantingDate(initialData.plantingDate || new Date().toISOString().split('T')[0]);
      setExpectedHarvestDate(initialData.expectedHarvestDate || '');
      setStatus(initialData.status);
      setNotes(initialData.notes || '');
      setShowCadastreAndSchedule(
        resolveInitialDisclosureState(true, [
          initialData.cadastralSection,
          initialData.cadastralDeedRef,
          initialData.notes,
          initialData.expectedHarvestDate,
        ])
      );
    } else {
      setName('');
      setCode('');
      setTenureType('concession_loi_10_03');
      setCadastralSection('');
      setCadastralDeedRef('');
      setSurfaceHectares('');
      setIrrigationType('Drip');
      setAnrhAnnualQuotaM3('');
      setSoilType('');
      setCurrentCrop('');
      setPlantingDate(new Date().toISOString().split('T')[0]);
      setExpectedHarvestDate('');
      setStatus('Growing');
      setNotes('');
      setShowCadastreAndSchedule(false);
    }
  }, [initialData, isOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor) return;
    const surfaceVal = parseFloat(surfaceHectares);
    if (!name.trim() || !currentCrop.trim() || isNaN(surfaceVal) || surfaceVal <= 0) {
      showToast(
        isAr ? 'يرجى إدخال اسم القطعة والمحصول والمساحة بشكل صحيح' : 'Veuillez saisir le nom de la parcelle, la culture et une superficie valide',
        'error'
      );
      return;
    }

    const activeAccountId = (initialData?.accountId || currentBranch?.accountId || account?.id || '').trim();
    const activeBranchId = (initialData?.branchId || currentBranch?.id || '').trim();
    if (!activeAccountId || !activeBranchId) {
      showToast({
        type: 'error',
        title: t('tenant_context_missing_title', language),
        message: t('tenant_context_missing_msg', language),
      });
      return;
    }

    const parsedQuota = parseFloat(anrhAnnualQuotaM3);
    const resolvedAnrhQuota =
      anrhAnnualQuotaM3.trim() !== '' && Number.isFinite(parsedQuota)
        ? Math.max(0, parsedQuota)
        : irrigationType === 'Rainfed'
        ? 0
        : Math.round(surfaceVal * waterQuotaPerHa);

    const payload: AgriParcel = {
      id: initialData?.id || `parc_${Date.now()}`,
      accountId: activeAccountId,
      businessId: currentBusiness?.id || currentBranch?.businessId || '',
      branchId: activeBranchId,
      staffId: currentUser?.id || '',
      name: name.trim(),
      code: code.trim(),
      tenureType,
      cadastralSection: cadastralSection.trim(),
      cadastralDeedRef: cadastralDeedRef.trim(),
      surfaceHectares: surfaceVal,
      irrigationType,
      anrhAnnualQuotaM3: resolvedAnrhQuota,
      anrhConsumedM3: initialData?.anrhConsumedM3 || 0,
      soilType: soilType.trim(),
      currentCrop: currentCrop.trim(),
      plantingDate,
      expectedHarvestDate,
      status,
      notes: notes.trim(),
      createdAt: initialData?.createdAt || new Date().toISOString(),
    };

    onSave(payload);
  };

  return (
    <KineticModalShell isOpen={isOpen} onClose={onClose} maxWidthClass="max-w-xl" zIndexClass="z-[9990]">
      <div
        data-sq="panel"
        data-sq-border="solid"
        dir={isAr ? 'rtl' : 'ltr'}
        className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full flex flex-col max-h-[90dvh] overflow-hidden"
      >
        <div className="shrink-0 flex items-center justify-between border-b border-[var(--atr-divider)] px-6 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              data-sq="tile"
              data-sq-border="none"
              className="w-9 h-9 bg-[var(--pri)]/15 text-[var(--brand-text)] flex items-center justify-center font-semibold shrink-0"
            >
              <Sprout size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <h2 className="t-dialog font-semibold text-[var(--ink)] truncate">
              {initialData
                ? (isAr ? 'تعديل بيانات القطعة الفلاحية' : 'Modifier la Parcelle Agricole')
                : (isAr ? 'تسجيل قطعة فلاحية / امتياز جديد' : 'Nouvelle Parcelle Agricole & Cadastre')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق النافذة' : 'Fermer la fenêtre'}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer shrink-0"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-5">
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <LabelInput
                    field="ParcelName"
                    label={isAr ? 'اسم القطعة أو الحقل' : 'Désignation de la parcelle'}
                    value={name}
                    onChange={setName}
                    placeholder="Ex: Verger Nord - Orangers Thomson"
                    width="100%"
                    height={40}
                    corner={12}
                    required
                  />
                </div>
                <LabelInput
                  field="ParcelCode"
                  label={isAr ? 'الرمز الداخلي' : 'Code'}
                  value={code}
                  onChange={setCode}
                  placeholder="Ex: P-01"
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelInput
                  field="CurrentCrop"
                  label={isAr ? 'المحصول المزروع' : 'Culture actuelle'}
                  value={currentCrop}
                  onChange={setCurrentCrop}
                  placeholder="Ex: Oranges Thomson & Clémentines"
                  width="100%"
                  height={40}
                  corner={12}
                  required
                />

                <LabelInput
                  field="SoilType"
                  label={isAr ? 'نوع التربة والخصوبة' : 'Pédologie & Type de sol'}
                  value={soilType}
                  onChange={setSoilType}
                  placeholder="Ex: Argilo-limoneux profond fertile"
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--atr-divider)] space-y-3">
              <div className="t-small font-semibold text-[var(--brand-text)]">
                {isAr ? 'المساحة، الري وحصة المياه ANRH' : 'Superficie, Irrigation & Quota ANRH'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
                <LabelInput
                  field="SurfaceHectares"
                  label={isAr ? 'المساحة (هكتار)' : 'Superficie (Ha)'}
                  type="number"
                  step="0.1"
                  placeholder="5.0"
                  value={surfaceHectares}
                  onChange={setSurfaceHectares}
                  width="100%"
                  height={40}
                  corner={12}
                  required
                />

                <LabelSelect
                  field="IrrigationType"
                  label={isAr ? 'نظام الري' : 'Mode d\'irrigation'}
                  value={irrigationType}
                  onChange={(val) => setIrrigationType(val as AgriIrrigationType)}
                  options={[
                    { value: 'Drip', label: isAr ? 'الري قطرة قطرة' : 'Goutte-à-goutte (Drip)' },
                    { value: 'Pivot', label: isAr ? 'المحور الرشاش' : 'Pivot d\'irrigation' },
                    { value: 'Sprinkler', label: isAr ? 'الرش الدائري' : 'Aspersion' },
                    { value: 'Gravity', label: isAr ? 'السقي السطحي / الساقية' : 'Gravitaire' },
                    { value: 'Rainfed', label: isAr ? 'فلاحة بورية (مطرية)' : 'Bour (Pluvial)' },
                  ]}
                  width="100%"
                  height={40}
                  corner={12}
                />

                <LabelInput
                  field="AnrhAnnualQuotaM3"
                  label={isAr ? 'حصة مياه البئر ANRH (م³)' : 'Quota Forage ANRH (m³)'}
                  type="number"
                  value={anrhAnnualQuotaM3}
                  onChange={setAnrhAnnualQuotaM3}
                  placeholder={`Ex: ${Math.round((parseFloat(surfaceHectares) || 5) * waterQuotaPerHa)}`}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--atr-divider)] space-y-3">
              <button
                type="button"
                aria-expanded={showCadastreAndSchedule}
                onClick={() => setShowCadastreAndSchedule((v) => !v)}
                className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-[var(--r-ctl,12px)] bg-[var(--pod)] hover:bg-[var(--hover)] transition-colors text-start cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="t-small font-semibold text-[var(--ink)]">
                    {isAr ? 'البيانات العقارية (قانون 10-03)، التواريخ والملاحظات' : 'Cadastre (Loi 10-03), Calendrier & Observations'}
                  </div>
                  {!showCadastreAndSchedule && (
                    <div className="t-cap text-[var(--muted)] truncate">
                      {formatDisclosureSummary(
                        [
                          cadastralSection.trim() || null,
                          cadastralDeedRef.trim() || null,
                          expectedHarvestDate || null,
                          notes.trim() || null,
                        ],
                        isAr ? 'الحيازة والتواريخ والملاحظات' : 'Concession, acte foncier et dates'
                      )}
                    </div>
                  )}
                </div>
                <ChevronDown
                  size={16}
                  className={`shrink-0 text-[var(--muted)] transition-transform ${showCadastreAndSchedule ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>

              {showCadastreAndSchedule && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <LabelSelect
                      field="TenureType"
                      label={isAr ? 'طبيعة الحيازة' : 'Régime foncier'}
                      value={tenureType}
                      onChange={(val) => setTenureType(val as AgriTenureType)}
                      options={[
                        { value: 'concession_loi_10_03', label: isAr ? 'امتياز فلاحي (قانون 10-03)' : 'Concession Loi 10-03 (40 ans)' },
                        { value: 'propriete_melk', label: isAr ? 'ملكية خاصة (ملك)' : 'Propriété Privée (Melk)' },
                        { value: 'fermage_location', label: isAr ? 'عقد إيجار / مزارعة' : 'Fermage / Location Privée' },
                      ]}
                      width="100%"
                      height={40}
                      corner={12}
                    />

                    <LabelInput
                      field="CadastralSection"
                      label={isAr ? 'القسم والجزيرة العقارية' : 'Section & Îlot cadastral'}
                      value={cadastralSection}
                      onChange={setCadastralSection}
                      placeholder="Ex: Section 04, Îlot 12"
                      width="100%"
                      height={40}
                      corner={12}
                    />

                    <LabelInput
                      field="CadastralDeedRef"
                      label={isAr ? 'رقم العقد التوثيقي / الدفتر' : 'Réf. Acte / Livret Foncier'}
                      value={cadastralDeedRef}
                      onChange={setCadastralDeedRef}
                      placeholder="Ex: Acte N° 1048/2012"
                      width="100%"
                      height={40}
                      corner={12}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <LabelInput
                      field="PlantingDate"
                      label={isAr ? 'تاريخ الغرس / البذر' : 'Date de plantation'}
                      type="date"
                      value={plantingDate}
                      onChange={setPlantingDate}
                      width="100%"
                      height={40}
                      corner={12}
                    />

                    <LabelInput
                      field="ExpectedHarvestDate"
                      label={isAr ? 'تاريخ الجني المتوقع' : 'Récolte estimée'}
                      type="date"
                      value={expectedHarvestDate}
                      onChange={setExpectedHarvestDate}
                      width="100%"
                      height={40}
                      corner={12}
                    />

                    <LabelSelect
                      field="ParcelStatus"
                      label={isAr ? 'الحالة الحالية' : 'Statut cultural'}
                      value={status}
                      onChange={(val) => setStatus(val as AgriParcelStatus)}
                      options={[
                        { value: 'Fallow', label: isAr ? 'بور / راحة' : 'En Repos (Jachère)' },
                        { value: 'Planted', label: isAr ? 'بذر حديث' : 'Ensemencée' },
                        { value: 'Growing', label: isAr ? 'قيد النمو' : 'En Végétation' },
                        { value: 'Harvesting', label: isAr ? 'موسم الجني' : 'En Récolte' },
                        { value: 'Damaged', label: isAr ? 'تلف / صقيع' : 'Sinistrée' },
                      ]}
                      width="100%"
                      height={40}
                      corner={12}
                    />
                  </div>

                  <LabelInput
                    field="ParcelNotes"
                    label={isAr ? 'ملاحظات وتوصيات agronomiques' : 'Observations agronomiques'}
                    value={notes}
                    onChange={setNotes}
                    placeholder="Ex: Programme de fertilisation NPK et analyses de sol validées..."
                    width="100%"
                    height={40}
                    corner={12}
                  />
                </div>
              )}
            </div>
          </div>

          <div className="shrink-0 flex items-center justify-end gap-2.5 px-6 py-4 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)]">
            <Button type="button" onClick={onClose} tone="soft" size={40}>
              {isAr ? 'إلغاء' : 'Annuler'}
            </Button>
            {!isReadOnlyAuditor && (
              <Button tone="accent" size={40} type="submit">
                {initialData
                  ? (isAr ? 'حفظ التعديلات' : 'Enregistrer les Modifications')
                  : (isAr ? 'تأكيد وحفظ القطعة' : 'Créer le Passeport Parcelle')}
              </Button>
            )}
          </div>
        </form>
      </div>
    </KineticModalShell>
  );
};
