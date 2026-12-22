import React, { useState, useEffect } from 'react';
import { ChevronDown, HardHat, X } from 'lucide-react';
import {
  showToast,
  useAtriumSelector,
  useAtriumActions,
  shallowEqualObjects,
  selectCurrentBusinessFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentBranchFromState,
} from '../../../services/store';
import { FiscalDateWarningBanner } from '../../common/governance/FiscalDateWarningBanner';
import { t } from '../../../utils/i18n';
import { ContractorProject } from '../../../types';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { Button } from '@/atrium/core';
import { LiveSegmentedControl } from '../../ui/live/LiveSegmentedControl';
import { KineticModalShell } from '../../ui/kinetic/KineticModalShell';
import {
  formatDisclosureSummary,
  resolveInitialDisclosureState,
} from '../../../utils/modalDisclosure';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';

interface ContractorProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (project: ContractorProject) => void;
  initialData?: ContractorProject | null;
}

export const ContractorProjectModal: React.FC<ContractorProjectModalProps> = ({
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
  const { allocateDocumentNumber, ensurePartyForEntity } = useAtriumActions();
  const businessCurrency = useBusinessCurrency();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const isAr = language === 'ar';
  const defaultRetPct = currentBusinessConfig.categorySettings?.retenueGarantiePercent ?? 5;

  const [projectName, setProjectName] = useState('');
  const [clientName, setClientName] = useState('');
  const [siteLocation, setSiteLocation] = useState('');
  const [contractAmount, setContractAmount] = useState('');
  const [retentionPercent, setRetentionPercent] = useState(String(defaultRetPct));
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [targetEndDate, setTargetEndDate] = useState('');
  const [supervisorName, setSupervisorName] = useState('');
  const [status, setStatus] = useState<ContractorProject['status']>('InProgress');
  const [progressPercent, setProgressPercent] = useState('0');
  const [showExecutionDetails, setShowExecutionDetails] = useState(false);

  useEffect(() => {
    if (initialData) {
      setProjectName(initialData.projectName);
      setClientName(initialData.clientName);
      setSiteLocation(initialData.siteLocation);
      setContractAmount(String(initialData.contractAmountDzd));
      setRetentionPercent(String(initialData.retentionGuaranteePercent));
      setStartDate(initialData.startDate);
      setTargetEndDate(initialData.targetEndDate);
      setSupervisorName(initialData.supervisorName);
      setStatus(initialData.status);
      setProgressPercent(String(initialData.progressPercent));
      setShowExecutionDetails(
        resolveInitialDisclosureState(true, [
          initialData.supervisorName,
          initialData.progressPercent > 0 ? initialData.progressPercent : undefined,
          initialData.status !== 'InProgress' ? initialData.status : undefined,
        ])
      );
    } else {
      setProjectName('');
      setClientName('');
      setSiteLocation('');
      setContractAmount('');
      setRetentionPercent(String(defaultRetPct));
      setStartDate(new Date().toISOString().split('T')[0]);
      setTargetEndDate('');
      setSupervisorName(currentUser?.fullName || '');
      setStatus('InProgress');
      setProgressPercent('0');
      setShowExecutionDetails(false);
    }
  }, [initialData, isOpen, currentUser?.fullName, defaultRetPct]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor) return;
    if (!projectName.trim() || !clientName.trim()) {
      showToast(isAr ? 'يرجى إدخال اسم المشروع والعميل' : 'Veuillez saisir le nom du projet et client', 'error');
      return;
    }

    const amount = parseFloat(contractAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      showToast(isAr ? 'يرجى إدخال مبلغ الصفقة' : 'Veuillez saisir un montant de marché valide', 'error');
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

    const parsedRetPct = parseFloat(retentionPercent);
    const retPct = Number.isFinite(parsedRetPct) ? Math.max(0, parsedRetPct) : defaultRetPct;

    const projectId = initialData?.id || `proj_${Date.now()}`;
    let resolvedPartyId = initialData?.crmPartyId;
    if (!resolvedPartyId) {
      try {
        const party = ensurePartyForEntity({
          businessId: currentBusiness?.id || currentBranch?.businessId,
          branchId: activeBranchId,
          sourceVertical: 'construction_contractor',
          entityType: 'contractor_client',
          entityId: projectId,
          displayName: clientName.trim(),
        });
        resolvedPartyId = party?.party?.id;
      } catch {
        // Non-blocking fallback
      }
    }

    const payload: ContractorProject = {
      id: projectId,
      accountId: activeAccountId,
      businessId: currentBusiness?.id || currentBranch?.businessId || '',
      branchId: activeBranchId,
      staffId: currentUser?.id || '',
      projectCode:
        initialData?.projectCode ||
        allocateDocumentNumber('btp_project', startDate || new Date().toISOString().split('T')[0], 'CH').formattedNumber,
      projectName: projectName.trim(),
      clientName: clientName.trim(),
      crmPartyId: resolvedPartyId,
      siteLocation: siteLocation.trim() || 'Alger, Algérie',
      contractAmountDzd: amount,
      retentionGuaranteePercent: retPct,
      retentionAmountDzd: (amount * retPct) / 100,
      startDate,
      targetEndDate,
      supervisorName: supervisorName.trim(),
      progressPercent: parseInt(progressPercent, 10) || 0,
      status,
      createdAt: initialData?.createdAt || new Date().toISOString(),
    };

    onSave(payload);
  };

  return (
    <KineticModalShell isOpen={isOpen} onClose={onClose} maxWidthClass="max-w-lg" zIndexClass="z-[9990]">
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
              className="w-9 h-9 bg-orange-50 dark:bg-orange-950/40 text-[var(--brand-text)] flex items-center justify-center font-semibold shrink-0"
            >
              <HardHat size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <h2 className="t-dialog font-semibold text-[var(--ink)] truncate">
              {initialData
                ? (isAr ? 'تعديل بيانات الورشة' : 'Modifier le Chantier')
                : (isAr ? 'فتح ورشة عمل جديدة (Chantier)' : 'Nouveau Chantier & Marché BTP')}
            </h2>
          </div>
          <button
            type="button"
            aria-label={isAr ? 'إغلاق' : 'Fermer'}
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer shrink-0"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-5">
            <div className="space-y-3">
              <LabelInput
                field="projectName"
                width="100%"
                height={40}
                corner={12}
                label={isAr ? 'اسم الورشة / المشروع *' : 'Intitulé du Projet / Chantier *'}
                placeholder="Ex: Construction Immeuble R+5 ou Aménagement VRD"
                value={projectName}
                onChange={setProjectName}
                required
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelInput
                  field="clientName"
                  width="100%"
                  height={40}
                  corner={12}
                  label={isAr ? 'صاحب المشروع (العميل) *' : 'Maître d’Ouvrage (Client) *'}
                  placeholder="Ex: SPA Maghreb Invest"
                  value={clientName}
                  onChange={setClientName}
                  required
                />
                <LabelInput
                  field="siteLocation"
                  width="100%"
                  height={40}
                  corner={12}
                  label={isAr ? 'موقع الورشة' : 'Localisation Chantier'}
                  placeholder="Ex: Chéraga, Alger"
                  value={siteLocation}
                  onChange={setSiteLocation}
                />
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--atr-divider)] space-y-3">
              <div className="t-small font-semibold text-[var(--brand-text)]">
                {isAr ? 'الصفقة والآجال التعاقدية' : 'Marché & Délais Contractuels'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 tabular-nums">
                <LabelInput
                  field="contractAmount"
                  width="100%"
                  height={40}
                  corner={12}
                  label={isAr ? `مبلغ الصفقة الإجمالي (${businessCurrency})` : `Montant du Marché (${businessCurrency})`}
                  type="number"
                  placeholder="45000000"
                  value={contractAmount}
                  onChange={setContractAmount}
                  required
                />
                <LabelSelect
                  field="retentionPercent"
                  width="100%"
                  height={40}
                  corner={12}
                  label={isAr ? 'نسبة الضمان (Retenue)' : 'Retenue de Garantie'}
                  value={retentionPercent}
                  onChange={setRetentionPercent}
                  options={[
                    ...(!['0', '5', '10'].includes(String(defaultRetPct))
                      ? [{ value: String(defaultRetPct), label: `${defaultRetPct}% (${isAr ? 'افتراضي النشاط' : 'Défaut Paramètres'})` }]
                      : []),
                    { value: '5', label: '5% (Standard Marchés Publics)' },
                    { value: '10', label: '10% (Privé / Sous-traitance)' },
                    { value: '0', label: '0% (Sans Retenue)' },
                  ]}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelInput
                  field="startDate"
                  width="100%"
                  height={40}
                  corner={12}
                  label={isAr ? 'تاريخ الانطلاق' : 'Date d’Ordre de Service (ODS)'}
                  type="date"
                  value={startDate}
                  onChange={setStartDate}
                />
                <LabelInput
                  field="targetEndDate"
                  width="100%"
                  height={40}
                  corner={12}
                  label={isAr ? 'تاريخ التسليم المتوقع' : 'Délai Contractuel'}
                  type="date"
                  value={targetEndDate}
                  onChange={setTargetEndDate}
                />
              </div>

              <FiscalDateWarningBanner dateIso={startDate} compact />
            </div>

            <div className="pt-4 border-t border-[var(--atr-divider)] space-y-3">
              <button
                type="button"
                aria-expanded={showExecutionDetails}
                onClick={() => setShowExecutionDetails((v) => !v)}
                className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-[var(--r-ctl,12px)] bg-[var(--pod)] hover:bg-[var(--hover)] transition-colors text-start cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="t-small font-semibold text-[var(--ink)]">
                    {isAr ? 'المشرف، نسبة الإنجاز وحالة الاستلام' : 'Conducteur, Avancement & Réception'}
                  </div>
                  {!showExecutionDetails && (
                    <div className="t-cap text-[var(--muted)] truncate">
                      {formatDisclosureSummary(
                        [
                          supervisorName.trim() || null,
                          Number(progressPercent) > 0 ? `${progressPercent}%` : null,
                          status !== 'InProgress' ? status : null,
                        ],
                        isAr ? 'رئيس الورشة والحالة' : 'Chef de chantier et statut'
                      )}
                    </div>
                  )}
                </div>
                <ChevronDown
                  size={16}
                  className={`shrink-0 text-[var(--muted)] transition-transform ${showExecutionDetails ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>

              {showExecutionDetails && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <LabelInput
                      field="supervisorName"
                      width="100%"
                      height={40}
                      corner={12}
                      label={isAr ? 'رئيس الورشة / المهندس المشرف' : 'Chef de Chantier / Conducteur'}
                      placeholder="Ex: Ing. Mourad Benali"
                      value={supervisorName}
                      onChange={setSupervisorName}
                    />
                    <LabelInput
                      field="progressPercent"
                      width="100%"
                      height={40}
                      corner={12}
                      label={isAr ? 'نسبة الإنجاز (%)' : 'Avancement (%)'}
                      type="number"
                      min="0"
                      max="100"
                      value={progressPercent}
                      onChange={setProgressPercent}
                    />
                  </div>

                  <div>
                    <label className="block t-cap font-medium text-[var(--muted)] mb-1.5">
                      {isAr ? 'الحالة' : 'Statut Chantier'}
                    </label>
                    <LiveSegmentedControl
                      size="md"
                      fullWidth
                      value={status}
                      onChange={(v) => setStatus(v as ContractorProject['status'])}
                      options={[
                        { value: 'InProgress', label: isAr ? 'قيد التنفيذ' : 'En Cours' },
                        { value: 'ProvisionalHandover', label: isAr ? 'استلام مؤقت' : 'Réc. Provisoire' },
                        { value: 'DefinitiveHandover', label: isAr ? 'استلام نهائي' : 'Réc. Définitive' },
                      ]}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="shrink-0 flex items-center justify-end gap-2 px-6 py-4 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)]">
            <Button type="button" tone="soft" size={40} onClick={onClose}>
              {isAr ? 'إلغاء' : 'Annuler'}
            </Button>
            <Button tone="accent" size={40} type="submit">
              {initialData ? (isAr ? 'حفظ التعديلات' : 'Enregistrer') : (isAr ? 'تأكيد التسجيل' : 'Créer le Chantier')}
            </Button>
          </div>
        </form>
      </div>
    </KineticModalShell>
  );
};
