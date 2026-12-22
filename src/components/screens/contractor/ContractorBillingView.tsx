import React, { useState, useMemo, useRef, useCallback } from 'react';
import {
  Wallet,
  Plus,
  Printer,
  CheckCircle2,
  X,
  ShieldCheck,
  Pin,
  Building2,
  Cloud,
  MapPin,
} from 'lucide-react';
import {
  useAtriumSelector,
  useAtriumActions,
  shallowEqualObjects,
  selectCurrentBranchFromState,
  selectCurrentBusinessFromState,
  selectCurrentBusinessConfigFromState,
  showToast,
} from '../../../services/store';
import { t } from '../../../utils/i18n';
import { useTaxRegimeContext } from '../../../hooks/useOrganizationGovernance';
import { FiscalDateWarningBanner } from '../../common/governance/FiscalDateWarningBanner';
import { EntityAttachmentsPod } from '../../common/governance/EntityAttachmentsPod';
import { formatMoney } from '../../../utils/rules';
import { pickLocalizedText, runUndoBatch } from '../../../services/undoEngine';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { useIsReadOnlyAuditor, useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import { useContractorData } from './contractorData';
import { AtriumButton } from '../../ui/AtriumButton';
import { Button } from '@/atrium/core';
import { LabelInput } from '../../ui/LabelInput';
import { LiveSwitch } from '../../ui/live/LiveSwitch';
import { LiveSegmentedControl } from '../../ui/live/LiveSegmentedControl';
import { ContractorDgp } from '../../../types';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { calculateDecompteProvisoire } from '../../../utils/contractorRules';
import {
  validateCumulativeBillingCap,
  computeRetentionReleaseEligibility,
  computeSubcontractorStatement,
} from '../../../utils/contractorDepth';
import { LabelSelect } from '../../ui/LabelSelect';
import { ContractorDecomptePrintModal } from './ContractorDecomptePrintModal';
import { CacobatphDossierModal } from './CacobatphDossierModal';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { useTabTransition, COLLECTION_MORPH_MODES } from '../../../hooks/useTabTransition';
import { SkeletonCollectionScreen } from '../../ui/skeleton/StructuralSkeletons';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import {
  ScreenHeaderBar,
  ScreenKpiBanner,
  ScreenPod,
  ScreenCollectionToolbar,
  ActiveFilterChip,
  KineticModalShell,
  KineticFilterModal,
  KineticFilterSection,
  KineticSlideOverInspector,
  InspectorSection,
  InspectorQuickActions,
  InspectorCard,
  InspectorKeyValue,
  InspectorBigStat,
  InspectorListItem,
  KineticRowData,
  KineticRowFanAction,
  KineticDetailAction,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';

export interface ContractorBillingViewProps {
  embedded?: boolean;
}

export const ContractorBillingView: React.FC<ContractorBillingViewProps> = ({ embedded = false }) => {
  const {
    account,
    language,
    currentBusiness,
    currentBusinessConfig,
    currentBranch,
    branches,
    currentUser,
    activeContractorRole,
    isSyncing,
    networkMode,
    lastSyncedAt,
  } = useAtriumSelector(
    (s) => ({
      account: s.account,
      language: s.language,
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      branches: s.branches,
      currentUser: s.currentUser,
      activeContractorRole: s.activeContractorRole,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      lastSyncedAt: s.lastSyncedAt,
    }),
    shallowEqualObjects
  );
  const { retryCloudSync, allocateDocumentNumber } = useAtriumActions();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();
  const capabilities = useMemo(
    () => resolveCategoryCapabilities('construction_contractor', currentUser?.role, currentBusinessConfig),
    [currentUser?.role, currentBusinessConfig]
  );
  const hasCacobatphModule = capabilities.isModuleEnabled('daily_workers_cacobatph');
  const canEditBilling =
    !isReadOnlyAuditor &&
    !['chef_chantier', 'hse_qualite', 'magasinier_chantier'].includes(activeContractorRole || '');
  const taxContext = useTaxRegimeContext();
  const defaultRetPct = currentBusinessConfig.categorySettings?.retenueGarantiePercent ?? 5;
  const defaultAvancePct = currentBusinessConfig.categorySettings?.avanceForfaitairePercent ?? 15;
  const defaultTvaPct = taxContext.defaultTvaRate ?? currentBusinessConfig.defaultTvaRate ?? 19;
  const isAr = language === 'ar';
  const isEn = language === 'en';

  const {
    dgps,
    projects,
    subcontractors,
    subStatements,
    selectedProjectId,
    setSelectedProjectId,
    addDgp,
    updateDgpStatus,
    deleteDgp,
    releaseProjectRetention,
    addSubcontractorStatement,
    updateSubcontractorStatementStatus,
  } = useContractorData();

  const [billingSection, setBillingSection] = useState<'dgps' | 'subcontractors'>('dgps');
  const [searchQuery, setSearchQuery] = useState('');
  const [billingStatus, setBillingStatus] = useState<string>('all');
  const [cautionFilter, setCautionFilter] = useState<string>('All');
  const [vatFilter, setVatFilter] = useState<string>('All');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const viewTransition = useTabTransition(viewMode, {
    kind: 'segmented',
    enabled: billingSection === 'dgps',
    preserveLayoutBetween: COLLECTION_MORPH_MODES,
  });
  const displayViewMode = viewTransition.settledTab;

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [sortBy, setSortBy] = useState<string>('issuedDate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set<string>());

  const [selectedDgp, setSelectedDgp] = useState<ContractorDgp | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [activeInspectorTab, setActiveInspectorTab] = useState<string>('decompte');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [isCacobatphModalOpen, setIsCacobatphModalOpen] = useState(false);
  const [isReleaseModalOpen, setIsReleaseModalOpen] = useState(false);
  const [releaseHandoverStage, setReleaseHandoverStage] = useState<'Provisional' | 'Definitive' | 'BankCaution'>('Provisional');
  const [releaseAmountDzd, setReleaseAmountDzd] = useState('');

  const [subClaimSubId, setSubClaimSubId] = useState(subcontractors[0]?.id || 'sub_01');
  const [subClaimGross, setSubClaimGross] = useState('');

  const [periodLabel, setPeriodLabel] = useState('Situation Travaux - Mois Courant');
  const [periodGross, setPeriodGross] = useState('');
  const [retentionPct, setRetentionPct] = useState(String(defaultRetPct));
  const [advanceAmort, setAdvanceAmort] = useState('');
  const [advanceAmortTouched, setAdvanceAmortTouched] = useState(false);
  const [hasBankCaution, setHasBankCaution] = useState(false);
  const [penaltiesDzd, setPenaltiesDzd] = useState('0');
  const [vatRate, setVatRate] = useState(String(taxContext.isZeroTva ? 0 : defaultTvaPct));

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);
  const selectedProject = projects.find((p) => p.id === selectedProjectId) || projects[0];
  const projectDgps = useMemo(
    () => dgps.filter((d) => d.projectId === (selectedProject?.id || selectedProjectId)),
    [dgps, selectedProject?.id, selectedProjectId]
  );

  const activeDgp = useMemo(() => {
    if (!selectedDgp) return null;
    return projectDgps.find((d) => d.id === selectedDgp.id) || selectedDgp;
  }, [selectedDgp, projectDgps]);

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    projectDgps.forEach((d) => {
      const b = resolveRecordBranch(d, branchesById, currentBranch, language);
      const key = b.id || b.name;
      map.set(key, (map.get(key) || 0) + 1);
    });
    return map;
  }, [projectDgps, branchesById, currentBranch, language]);

  const branchOptions = useMemo(() => {
    const opts: Array<{ value: string; label: string; count: number }> = [
      { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: projectDgps.length },
    ];
    const seen = new Set<string>();
    branches.forEach((b) => {
      if (!seen.has(b.id)) {
        seen.add(b.id);
        opts.push({ value: b.id, label: b.name, count: branchCounts.get(b.id) || 0 });
      }
    });
    if (seen.size === 0 && currentBranch) {
      opts.push({
        value: currentBranch.id,
        label: currentBranch.name,
        count: branchCounts.get(currentBranch.id) || projectDgps.length,
      });
    }
    return opts;
  }, [branches, branchCounts, currentBranch, projectDgps.length, isAr, isEn]);

  const filteredDgps = useMemo(() => {
    return projectDgps.filter((d) => {
      if (billingStatus === 'paid' && d.status !== 'Paid') return false;
      if (billingStatus === 'bet' && d.status === 'Paid') return false;
      if (cautionFilter === 'caution' && !d.hasBankCautionReplacement) return false;
      if (cautionFilter === 'retention' && d.hasBankCautionReplacement) return false;
      if (vatFilter !== 'All') {
        const rate = String(d.tvaPercent ?? (taxContext.isZeroTva ? 0 : defaultTvaPct));
        if (rate !== vatFilter) return false;
      }
      if (branchFilter !== 'All') {
        const b = resolveRecordBranch(d, branchesById, currentBranch, language);
        if (b.id !== branchFilter && b.name !== branchFilter) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (
          !d.dgpNumber.toLowerCase().includes(q) &&
          !d.periodLabel.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [projectDgps, billingStatus, cautionFilter, vatFilter, taxContext.isZeroTva, defaultTvaPct, branchFilter, searchQuery, branchesById, currentBranch, language]);

  const sortedDgps = useMemo(() => {
    const list = [...filteredDgps];
    list.sort((a, b) => {
      const isPinnedA = pinnedIds.has(a.id);
      const isPinnedB = pinnedIds.has(b.id);
      if (isPinnedA && !isPinnedB) return -1;
      if (!isPinnedA && isPinnedB) return 1;
      if (sortBy === 'netPayableDzd') {
        return sortDir === 'asc'
          ? a.netPayableDzd - b.netPayableDzd
          : b.netPayableDzd - a.netPayableDzd;
      }
      if (sortBy === 'periodGrossDzd') {
        return sortDir === 'asc'
          ? a.periodGrossDzd - b.periodGrossDzd
          : b.periodGrossDzd - a.periodGrossDzd;
      }
      if (sortBy === 'dgpNumber') {
        return sortDir === 'asc'
          ? a.dgpNumber.localeCompare(b.dgpNumber)
          : b.dgpNumber.localeCompare(a.dgpNumber);
      }
      if (sortBy === 'branch') {
        const ba = resolveRecordBranch(a, branchesById, currentBranch, language).name;
        const bb = resolveRecordBranch(b, branchesById, currentBranch, language).name;
        const cmp = ba.localeCompare(bb);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      return sortDir === 'asc'
        ? (a.issuedDate || '').localeCompare(b.issuedDate || '')
        : (b.issuedDate || '').localeCompare(a.issuedDate || '');
    });
    return list;
  }, [filteredDgps, pinnedIds, sortBy, sortDir, branchesById, currentBranch, language]);

  const totalBilledGross = useMemo(
    () => projectDgps.reduce((acc, d) => acc + d.periodGrossDzd, 0),
    [projectDgps]
  );
  const totalRetention = useMemo(
    () => projectDgps.reduce((acc, d) => acc + d.retentionGuaranteeDzd, 0),
    [projectDgps]
  );
  const totalNetPayable = useMemo(
    () => projectDgps.reduce((acc, d) => acc + d.netPayableDzd, 0),
    [projectDgps]
  );
  const betApprovedCount = useMemo(
    () => projectDgps.filter((d) => d.status !== 'Paid').length,
    [projectDgps]
  );
  const paidCount = useMemo(
    () => projectDgps.filter((d) => d.status === 'Paid').length,
    [projectDgps]
  );

  const defaultProjectId = projects[0]?.id || '';
  const projectFilterOptions = useMemo(
    () =>
      projects.map((p) => ({
        value: p.id,
        label: p.projectCode,
        sublabel: p.projectName,
        count: dgps.filter((d) => d.projectId === p.id).length,
      })),
    [projects, dgps]
  );

  const handleTogglePin = useCallback(
    (d: ContractorDgp) => {
      setPinnedIds((prev) => {
        const next = new Set(prev);
        if (next.has(d.id)) next.delete(d.id);
        else next.add(d.id);
        return next;
      });
      showToast(isAr ? 'تم تحديث التثبيت' : 'Situation épinglée', 'info');
    },
    [isAr]
  );

  const handlePrintDgp = useCallback((d: ContractorDgp) => {
    setSelectedDgp(d);
    setIsPrintModalOpen(true);
  }, []);

  const handleSelectDgp = useCallback((d: ContractorDgp, originEl?: HTMLElement | null) => {
    if (originEl) setDrawerOpenerEl(originEl);
    setSelectedDgp(d);
    setActiveInspectorTab('decompte');
  }, []);

  const handleDeleteDgp = useCallback(
    (d: ContractorDgp) => {
      if (!canEditBilling) return;
      deleteDgp(d.id);
      if (selectedDgp?.id === d.id) setSelectedDgp(null);
    },
    [canEditBilling, deleteDgp, selectedDgp]
  );

  const handleCreateDgp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditBilling) return;
    const activeAccountId = (selectedProject?.accountId || currentBranch?.accountId || account?.id || '').trim();
    const activeBranchId = (selectedProject?.branchId || currentBranch?.id || '').trim();
    if (!activeAccountId || !activeBranchId) {
      showToast({
        type: 'error',
        title: t('tenant_context_missing_title', language),
        message: t('tenant_context_missing_msg', language),
      });
      return;
    }
    const gross = parseFloat(periodGross);
    if (!Number.isFinite(gross) || gross <= 0) {
      showToast(isAr ? 'يرجى إدخال مبلغ الكشف' : 'Veuillez saisir un montant brut valide', 'error');
      return;
    }
    const capCheck = validateCumulativeBillingCap({
      previousCumulDzd: totalBilledGross,
      periodGrossDzd: gross,
      contractAmountDzd: selectedProject?.contractAmountDzd || 0,
      approvedAvenantsDzd: selectedProject?.approvedAvenantsDzd || 0,
    });
    if (!capCheck.allowed) {
      showToast(capCheck.message, 'error');
      return;
    }
    const parsedRet = parseFloat(retentionPct);
    const retPercent = Number.isFinite(parsedRet) ? Math.max(0, parsedRet) : defaultRetPct;
    const parsedAdv = parseFloat(advanceAmort);
    const advance = advanceAmort.trim() ? (Number.isFinite(parsedAdv) ? Math.max(0, parsedAdv) : 0) : 0;
    const parsedPen = parseFloat(penaltiesDzd);
    const penDzd = Number.isFinite(parsedPen) ? Math.max(0, parsedPen) : 0;
    const parsedVat = parseFloat(vatRate);
    const vatPercent = taxContext.isZeroTva ? 0 : (Number.isFinite(parsedVat) ? Math.max(0, parsedVat) : defaultTvaPct);
    const issuedDate = new Date().toISOString().split('T')[0];
    const calc = calculateDecompteProvisoire({
      grossAmountCurrentHtDzd: gross,
      cumulativePreviousGrossHtDzd: totalBilledGross,
      retentionPercent: retPercent,
      hasBankCautionReplacement: hasBankCaution,
      advanceReimbursementRate: gross > 0 ? advance / gross : 0,
      penaltiesDeductedDzd: penDzd,
      vatRatePercent: vatPercent,
    });
    const newDgp: ContractorDgp = {
      id: `dgp_${Date.now()}`,
      accountId: activeAccountId,
      businessId: currentBusiness?.id || currentBranch?.businessId || '',
      branchId: activeBranchId,
      staffId: currentUser?.id || '',
      projectId: selectedProject?.id || selectedProjectId,
      dgpNumber: allocateDocumentNumber('btp_dgp', issuedDate, 'DGP').formattedNumber,
      periodLabel: periodLabel.trim(),
      grossCompletedDzd: calc.cumulativeGrossHtDzd,
      previousCumulDzd: totalBilledGross,
      periodGrossDzd: gross,
      retentionGuaranteePercent: retPercent,
      retentionGuaranteeDzd: calc.retentionGuaranteeDzd,
      hasBankCautionReplacement: hasBankCaution,
      advanceAmortizationDzd: calc.advanceReimbursementDzd,
      penaltiesDeductedDzd: calc.penaltiesDeductedDzd,
      tvaPercent: calc.vatRatePercent,
      tvaAmountDzd: calc.vatAmountDzd,
      netPayableDzd: calc.netPayableDzd,
      status: 'ApprovedBE',
      issuedDate,
      createdAt: new Date().toISOString(),
    };
    addDgp(newDgp);
    setIsModalOpen(false);
    setAdvanceAmortTouched(false);
  };

  const handleReleaseRetention = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditBilling || !selectedProject) return;
    const requested = parseFloat(releaseAmountDzd);
    const check = computeRetentionReleaseEligibility({
      totalRetentionHeldDzd: totalRetention,
      alreadyReleasedDzd: selectedProject.retentionReleasedDzd || 0,
      requestedReleaseDzd: Number.isFinite(requested) ? requested : 0,
      handoverStage: releaseHandoverStage,
    });
    if (!check.eligible) {
      showToast(check.message, 'error');
      return;
    }
    releaseProjectRetention({
      project: selectedProject,
      requestedReleaseDzd: Math.round(requested),
      handoverStage: releaseHandoverStage,
    });
    setIsReleaseModalOpen(false);
    setReleaseAmountDzd('');
    showToast(isAr ? 'تم تحرير اقتطاع الضمان بنجاح' : 'Mainlevée de retenue de garantie enregistrée', 'success');
  };

  const handleCreateSubStatement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditBilling) return;
    const sub = subcontractors.find((s) => s.id === subClaimSubId) || subcontractors[0];
    const gross = parseFloat(subClaimGross);
    if (!sub || !Number.isFinite(gross) || gross <= 0) {
      showToast(isAr ? 'يرجى إدخال مبلغ المقاول الفرعي' : 'Veuillez sélectionner un sous-traitant et saisir un cumul valide', 'error');
      return;
    }
    const prevCumul = subStatements
      .filter((st) => st.subcontractorId === sub.id)
      .reduce((acc, st) => acc + (st.periodGrossDzd || 0), 0);
    const calc = computeSubcontractorStatement({
      grossWorkDzd: gross,
      previousCumulDzd: prevCumul,
      retentionPercent: sub.retentionPercent ?? defaultRetPct,
    });
    if (!currentUser?.id) {
      showToast(isAr ? 'معرّف الموظف النشط مطلوب' : 'Acteur personnel actif requis', 'error');
      return;
    }
    const todayIso = new Date().toISOString().split('T')[0];
    addSubcontractorStatement({
      id: `st_${Date.now()}`,
      accountId: selectedProject?.accountId || currentBranch?.accountId || account?.id || '',
      businessId: currentBusiness?.id || currentBranch?.businessId || 'biz_contractor',
      branchId: selectedProject?.branchId || currentBranch?.id || 'branch_contractor_main',
      staffId: currentUser.id,
      projectId: selectedProject?.id || selectedProjectId,
      subcontractorId: sub.id,
      claimNumber: allocateDocumentNumber('btp_sub_stmt', todayIso, 'ST').formattedNumber,
      grossWorkDzd: gross,
      previousCumulDzd: prevCumul,
      periodGrossDzd: calc.periodGrossDzd,
      retentionPct: sub.retentionPercent ?? defaultRetPct,
      retentionHeldDzd: calc.retentionHeldDzd,
      retentionReleased: false,
      netPayableDzd: calc.netPayableDzd,
      status: 'Submitted',
      createdAt: new Date().toISOString(),
    });
    setSubClaimGross('');
    showToast(isAr ? 'تم تسجيل كشف المقاول الفرعي' : 'Décompte sous-traitant enregistré', 'success');
  };

  const handleExportCsv = useCallback(() => {
    const headers = [
      'N° Situation',
      'Période',
      'Agence / Direction',
      'Montant Brut HT',
      `Retenue (${defaultRetPct}%)`,
      'Net à Payer TTC',
      'Statut',
      'Date',
    ];
    const rows = sortedDgps.map((d) => {
      const b = resolveRecordBranch(d, branchesById, currentBranch, language);
      return [
        d.dgpNumber,
        d.periodLabel,
        b.name,
        d.periodGrossDzd,
        d.retentionGuaranteeDzd,
        d.netPayableDzd,
        d.status,
        d.issuedDate || '',
      ];
    });
    downloadCsvSafe(
      `decomptes_dgp_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
    showToast(isAr ? 'تم تصدير كشوف الحساب CSV' : 'Export CSV des décomptes généré', 'info');
  }, [sortedDgps, branchesById, currentBranch, language, isAr]);

  const isCustomProject = Boolean(defaultProjectId && selectedProject && selectedProject.id !== defaultProjectId);

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (isCustomProject) count += 1;
    if (cautionFilter !== 'All') count += 1;
    if (vatFilter !== 'All') count += 1;
    if (branchFilter !== 'All') count += 1;
    return count;
  }, [isCustomProject, cautionFilter, vatFilter, branchFilter]);

  const activeChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (isCustomProject && selectedProject) {
      chips.push({
        key: 'project',
        label: selectedProject.projectCode,
        onRemove: () => setSelectedProjectId(defaultProjectId),
      });
    }
    if (cautionFilter !== 'All') {
      chips.push({
        key: 'caution',
        label: cautionFilter === 'caution'
          ? isAr ? 'كفالة بنكية' : isEn ? 'Bank Caution' : 'Caution bancaire'
          : isAr ? 'اقتطاع الضمان' : isEn ? 'Retention Held' : 'Retenue appliquée',
        onRemove: () => setCautionFilter('All'),
      });
    }
    if (vatFilter !== 'All') {
      chips.push({
        key: 'vat',
        label: `TVA ${vatFilter}%`,
        onRemove: () => setVatFilter('All'),
      });
    }
    if (branchFilter !== 'All') {
      const opt = branchOptions.find((o) => o.value === branchFilter);
      chips.push({
        key: 'branch',
        label: opt?.label || branchFilter,
        onRemove: () => setBranchFilter('All'),
      });
    }
    return chips;
  }, [isCustomProject, selectedProject, defaultProjectId, setSelectedProjectId, cautionFilter, vatFilter, branchFilter, branchOptions, isAr, isEn]);

  const resetAllFilters = useCallback(() => {
    setSearchQuery('');
    setBillingStatus('all');
    setCautionFilter('All');
    setVatFilter('All');
    setBranchFilter('All');
    if (defaultProjectId) setSelectedProjectId(defaultProjectId);
  }, [defaultProjectId, setSelectedProjectId]);

  const filterSections = useMemo<KineticFilterSection[]>(
    () => [
      ...(projectFilterOptions.length > 0
        ? [
            {
              id: 'project',
              kind: 'tiles' as const,
              label: isAr ? 'المشروع / الصفقة' : isEn ? 'Project' : 'Chantier / Marché',
              value: selectedProject?.id || selectedProjectId,
              onChange: setSelectedProjectId,
              resetValue: defaultProjectId,
              resetLabel: projects[0]?.projectCode,
              options: projectFilterOptions,
            },
          ]
        : []),
      {
        id: 'caution',
        kind: 'segmented',
        label: isAr ? 'نظام الضمان' : isEn ? 'Guarantee Mode' : 'Mode de Garantie',
        value: cautionFilter,
        onChange: setCautionFilter,
        options: [
          { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: projectDgps.length },
          {
            value: 'retention',
            label: isAr ? 'اقتطاع الضمان' : isEn ? 'Retention' : 'Retenue',
            count: projectDgps.filter((d) => !d.hasBankCautionReplacement).length,
          },
          {
            value: 'caution',
            label: isAr ? 'كفالة بنكية' : isEn ? 'Bank Caution' : 'Caution Art.99',
            count: projectDgps.filter((d) => d.hasBankCautionReplacement).length,
          },
        ],
      },
      {
        id: 'vat',
        kind: 'segmented',
        label: isAr ? 'نظام الرسم TVA' : isEn ? 'VAT Rate' : 'Régime TVA',
        value: vatFilter,
        onChange: setVatFilter,
        options: [
          { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: projectDgps.length },
          {
            value: '19',
            label: '19%',
            count: projectDgps.filter((d) => String(d.tvaPercent ?? (taxContext.isZeroTva ? 0 : defaultTvaPct)) === '19').length,
          },
          {
            value: '9',
            label: '9%',
            count: projectDgps.filter((d) => String(d.tvaPercent ?? (taxContext.isZeroTva ? 0 : defaultTvaPct)) === '9').length,
          },
          {
            value: '0',
            label: '0%',
            count: projectDgps.filter((d) => String(d.tvaPercent ?? (taxContext.isZeroTva ? 0 : defaultTvaPct)) === '0').length,
          },
        ],
      },
      {
        id: 'branch',
        kind: 'tiles',
        label: isAr ? 'الفرع / المديرية' : isEn ? 'Branch' : 'Agence / Direction',
        value: branchFilter,
        onChange: setBranchFilter,
        options: branchOptions,
      },
    ],
    [projectFilterOptions, projects, isAr, isEn, selectedProject?.id, selectedProjectId, setSelectedProjectId, defaultProjectId, cautionFilter, vatFilter, branchFilter, projectDgps, taxContext.isZeroTva, defaultTvaPct, branchOptions]
  );

  const getRowMeta = useCallback(
    (d: ContractorDgp): Partial<KineticRowData> => {
      const b = resolveRecordBranch(d, branchesById, currentBranch, language);
      const isPaid = d.status === 'Paid';
      return {
        subline: `${d.periodLabel} · ${d.issuedDate || '—'}`,
        categoryLabel: isPaid ? (isAr ? 'مدفوع' : 'Réglé') : 'BET Validé',
        statusLabel: isPaid ? (isAr ? 'مدفوع' : isEn ? 'Paid' : 'Réglé') : isAr ? 'معتمد BET' : 'Approuvé BET',
        statusVariant: isPaid ? 'active' : 'warning',
        metricPrimary: formatMoney(d.netPayableDzd, businessCurrency),
        metricSecondary: `Ret. ${d.retentionGuaranteePercent ?? defaultRetPct}%: ${formatMoney(d.retentionGuaranteeDzd, businessCurrency)}`,
        detailCol1: {
          heading: isAr ? 'الوضعية والفرع' : isEn ? 'Situation & Branch' : 'Situation & Agence',
          primaryText: d.dgpNumber,
          secondaryText: d.periodLabel,
          tertiaryText: b.name,
        },
        detailCol2: {
          heading: isAr ? 'التقييم المالي' : isEn ? 'Valuation' : 'Montants HT / Retenue',
          primaryText: formatMoney(d.periodGrossDzd, businessCurrency),
          secondaryText: `Retenue ${d.retentionGuaranteePercent ?? defaultRetPct}%: -${formatMoney(d.retentionGuaranteeDzd, businessCurrency)}`,
          tertiaryText: `TVA ${d.tvaPercent ?? (taxContext.isZeroTva ? 0 : defaultTvaPct)}%: +${formatMoney(d.tvaAmountDzd || 0, businessCurrency)}`,
        },
        detailCol3: {
          heading: isAr ? 'الصافي للدفع' : isEn ? 'Net Payable' : 'Mandatement TTC',
          primaryText: formatMoney(d.netPayableDzd, businessCurrency),
          secondaryText: `${isAr ? 'بتاريخ' : 'Émis le'} ${d.issuedDate || '—'}`,
        },
      };
    },
    [branchesById, currentBranch, language, businessCurrency, isAr, isEn, defaultRetPct, taxContext.isZeroTva, defaultTvaPct]
  );

  const getFanActions = useCallback(
    (d: ContractorDgp): KineticRowFanAction[] => [
      {
        id: 'print',
        label: isAr ? 'طباعة' : isEn ? 'Print' : 'Imprimer',
        icon: <Printer size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => handlePrintDgp(d),
      },
      ...(canEditBilling && d.status !== 'Paid'
        ? [
            {
              id: 'mark-paid',
              label: isAr ? 'تسديد' : isEn ? 'Settle' : 'Régler',
              icon: <CheckCircle2 size={16} strokeWidth={2.2} data-icon-role="status-check" aria-hidden="true" />,
              onClick: () => {
                updateDgpStatus(d.id, 'Paid');
              },
            },
          ]
        : []),
      {
        id: 'open',
        label: isAr ? 'تفاصيل' : isEn ? 'Details' : 'Détails',
        icon: <ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: (e) => handleSelectDgp(d, e.currentTarget),
      },
    ],
    [handlePrintDgp, updateDgpStatus, handleSelectDgp, canEditBilling, isAr, isEn]
  );

  const getDetailActions = useCallback(
    (d: ContractorDgp): KineticDetailAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'معاينة الكشف' : isEn ? 'Inspect' : 'Ouvrir fiche',
        icon: <ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => handleSelectDgp(d),
      },
      {
        id: 'print',
        label: isAr ? 'طباعة' : isEn ? 'Print' : 'Imprimer',
        icon: <Printer size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => handlePrintDgp(d),
      },
      ...(canEditBilling && d.status !== 'Paid'
        ? [
            {
              id: 'settle',
              label: isAr ? 'تأكيد الدفع' : isEn ? 'Mark Paid' : 'Marquer réglée',
              icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><CheckCircle2 size={16} strokeWidth={2.2} data-icon-role="status-check" aria-hidden="true" /></span>,
              onClick: () => {
                updateDgpStatus(d.id, 'Paid');
              },
            },
          ]
        : []),
    ],
    [handleSelectDgp, handlePrintDgp, updateDgpStatus, canEditBilling, isAr, isEn]
  );

  const columns: ColumnDefinition<ContractorDgp>[] = useMemo(
    () => [
      {
        key: 'dgpNumber',
        header: isAr ? 'رقم الكشف / الفترة' : 'Situation & Période',
        width: '2.2*',
        sortable: true,
        renderCell: (d) => {
          const isPinned = pinnedIds.has(d.id);
          return (
            <div className="flex items-center gap-3 min-w-0">
              <div
                data-sq="ctl-sm"
                data-sq-border="solid"
                className="w-9 h-9 bg-orange-50 dark:bg-orange-950/40 text-[var(--brand-text)] flex items-center justify-center font-semibold t-small shrink-0 [--sq-stroke:rgba(212,82,47,0.22)] dark:[--sq-stroke:rgba(255,143,99,0.22)]"
              >
                <Building2 size={20} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="font-semibold t-small text-[var(--ink)] flex items-center gap-2 truncate">
                  {d.dgpNumber}
                  {isPinned && <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Pin size={20} strokeWidth={1.8} aria-hidden="true" /></span>}
                </div>
                <div className="t-cap text-[var(--muted)] truncate max-w-[180px]">
                  {d.periodLabel}
                </div>
              </div>
            </div>
          );
        },
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Agence',
        width: '1.3*',
        sortable: true,
        renderCell: (d) => {
          const b = resolveRecordBranch(d, branchesById, currentBranch, language);
          return (
            <div className="flex items-center gap-1 t-cap text-[var(--atr-ink-2)] truncate">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><MapPin size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
              <span className="truncate">{b.name}</span>
            </div>
          );
        },
      },
      {
        key: 'periodGrossDzd',
        header: isAr ? 'المبلغ الإجمالي HT' : 'Montant Brut HT',
        width: '1.4*',
        sortable: true,
        renderCell: (d) => (
          <div className="tabular-nums t-cap text-[var(--ink)]">
            {formatMoney(d.periodGrossDzd, businessCurrency)}
          </div>
        ),
      },
      {
        key: 'retentionGuaranteeDzd',
        header: isAr ? `اقتطاع الضمان (${defaultRetPct}%)` : `Retenue (${defaultRetPct}%)`,
        width: '1.3*',
        renderCell: (d) => (
          <div className="tabular-nums t-cap text-amber-600 dark:text-amber-400">
            {formatMoney(d.retentionGuaranteeDzd, businessCurrency)}
          </div>
        ),
      },
      {
        key: 'netPayableDzd',
        header: isAr ? 'الصافي للدفع TTC' : 'Net à Payer TTC',
        width: '1.5*',
        sortable: true,
        renderCell: (d) => (
          <div className="tabular-nums font-semibold t-small text-[var(--brand-text)]">
            {formatMoney(d.netPayableDzd, businessCurrency)}
          </div>
        ),
      },
      {
        key: 'status',
        header: isAr ? 'حالة الاعتماد' : 'Validation',
        width: '1.2*',
        renderCell: (d) => (
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full t-small font-semibold ${
              d.status === 'Paid'
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
            }`}
          >
            {d.status === 'Paid' ? (isAr ? 'مدفوع' : 'Réglé') : isAr ? 'معتمد BET' : 'Approuvé BET'}
          </span>
        ),
      },
    ],
    [pinnedIds, isAr, isEn, branchesById, currentBranch, language, businessCurrency, defaultRetPct]
  );

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: dgps.length > 0,
  });

  if (showSkeleton && (dgps.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.5*', minWidth: '180px' },
          { width: '1.4*', minWidth: '140px' },
          { width: '1.2*', minWidth: '120px' },
          { width: '1.4*', minWidth: '140px' },
          { width: '1.5*', minWidth: '150px' },
        ]}
        viewMode={viewMode === 'grid' ? 'grid' : 'list'}
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        lastSyncedAt={lastSyncedAt}
        onRetry={retryCloudSync || retry}
      />
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {!embedded ? (
        <ScreenHeaderBar
          icon={<Wallet size={20} strokeWidth={1.8} aria-hidden="true" />}
          title={isAr ? 'الفواتير' : isEn ? 'Billings' : 'Décomptes'}
          primaryAction={
            canEditBilling
              ? {
                  label: isAr ? 'كشف جديد (DGP)' : isEn ? 'New DGP' : 'Nouvelle Situation DGP',
                  onClick: () => setIsModalOpen(true),
                  dataAction: 'add-dgp',
                }
              : undefined
          }
          secondaryActions={
            canEditBilling || hasCacobatphModule ? (
              <div className="flex items-center gap-2">
                {canEditBilling && (
                  <AtriumButton
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      const avail = Math.max(0, totalRetention - (selectedProject?.retentionReleasedDzd || 0));
                      setReleaseAmountDzd(avail > 0 ? String(avail) : '');
                      setIsReleaseModalOpen(true);
                    }}
                    icon={<ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />}
                  >
                    {isAr ? 'تحرير الضمان' : 'Mainlevée Retenue'}
                  </AtriumButton>
                )}
                {hasCacobatphModule && (
                  <AtriumButton
                    variant="outline"
                    size="sm"
                    onClick={() => setIsCacobatphModalOpen(true)}
                    icon={<Cloud size={16} strokeWidth={2} aria-hidden="true" />}
                  >
                    {isAr ? 'ملف CACOBATPH' : 'Dossier CACOBATPH 48h'}
                  </AtriumButton>
                )}
              </div>
            ) : undefined
          }
        />
      ) : (
        (canEditBilling || hasCacobatphModule) && (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {canEditBilling && (
              <AtriumButton
                variant="secondary"
                size="sm"
                onClick={() => {
                  const avail = Math.max(0, totalRetention - (selectedProject?.retentionReleasedDzd || 0));
                  setReleaseAmountDzd(avail > 0 ? String(avail) : '');
                  setIsReleaseModalOpen(true);
                }}
                icon={<ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />}
              >
                {isAr ? 'تحرير الضمان' : 'Mainlevée Retenue'}
              </AtriumButton>
            )}
            {hasCacobatphModule && (
              <AtriumButton
                variant="outline"
                size="sm"
                onClick={() => setIsCacobatphModalOpen(true)}
                icon={<Cloud size={16} strokeWidth={2} aria-hidden="true" />}
              >
                {isAr ? 'ملف CACOBATPH' : 'Dossier CACOBATPH 48h'}
              </AtriumButton>
            )}
            {canEditBilling && (
              <AtriumButton
                variant="primary"
                size="sm"
                onClick={() => setIsModalOpen(true)}
                data-action="add-dgp"
              >
                {isAr ? 'كشف جديد (DGP)' : isEn ? 'New DGP' : 'Nouvelle Situation DGP'}
              </AtriumButton>
            )}
          </div>
        )
      )}

      <ScreenKpiBanner
        heading={
          isAr ? 'الوضعية المالية للمشروع' : 'Situation Financière & Retenues du Projet'
        }
        language={language}
        primaryCard={{
          label: isAr ? 'وضعيات مقبولة BET' : isEn ? 'BET Approved' : 'Approuvées BET',
          badgeText: isAr ? 'مقبولة' : 'Validées',
          count: betApprovedCount,
          tone: 'terracotta',
          isActive: billingStatus === 'bet',
          onToggle: () => setBillingStatus((prev) => (prev === 'bet' ? 'all' : 'bet')),
        }}
        secondaryCard={{
          label: isAr ? 'وضعيات مسددة' : isEn ? 'Paid Situations' : 'Situations Réglées',
          badgeText: isAr ? 'مسددة' : 'Réglées',
          count: paidCount,
          tone: 'emerald',
          isActive: billingStatus === 'paid',
          onToggle: () => setBillingStatus((prev) => (prev === 'paid' ? 'all' : 'paid')),
        }}
        darkCard={{
          label: isAr ? 'إجمالي الصافي المستحق' : isEn ? 'Net Situations TTC' : 'Net des Situations Travaux',
          badgeCount: totalRetention,
          badgePrefix: `Ret. ${defaultRetPct}% `,
          badgeSuffix: ` ${businessCurrency}`,
          formatBadgeValue: (v) => Math.round(v).toLocaleString(),
          valueCount: totalNetPayable,
          formatValue: (v) => formatMoney(Math.round(v), businessCurrency),
          caption: isAr ? `بعد خصم التسبيق واقتطاع الضمان (TVA ${defaultTvaPct}%)` : `Déduction avances & TVA ${defaultTvaPct}% incluse`,
        }}
      />

      <div
        data-sq="ctl"
        data-sq-border="solid"
        className="flex items-center gap-1 p-[3px] bg-[var(--chip)] w-fit"
      >
        <button
          type="button"
          onClick={() => setBillingSection('dgps')}
          data-sq="thumb"
          data-sq-border="none"
          className={`flex items-center gap-2 px-3.5 py-2 t-small font-semibold transition-all cursor-pointer ${
            billingSection === 'dgps'
              ? 'bg-[var(--card)] text-[var(--brand-text)]'
              : 'text-[var(--atr-ink-2)] hover:text-black'
          }`}
        >
          <span>{isAr ? 'كشوف الحساب (DGP)' : 'Situations Client (DGP)'}</span>
          <span className="t-cap tabular-nums px-2 py-0.5 rounded-full bg-[var(--chip)]">
            {projectDgps.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setBillingSection('subcontractors')}
          data-sq="thumb"
          data-sq-border="none"
          className={`flex items-center gap-2 px-3.5 py-2 t-small font-semibold transition-all cursor-pointer ${
            billingSection === 'subcontractors'
              ? 'bg-[var(--card)] text-[var(--brand-text)]'
              : 'text-[var(--atr-ink-2)] hover:text-black'
          }`}
        >
          <span>{isAr ? 'كشوف المقاولين الفرعيين' : 'Décomptes Sous-traitants'}</span>
          <span className="t-cap tabular-nums px-2 py-0.5 rounded-full bg-[var(--chip)]">
            {subStatements.filter((s) => s.projectId === (selectedProject?.id || selectedProjectId)).length}
          </span>
        </button>
      </div>

      {billingSection === 'subcontractors' && (
        <ScreenPod>
          <div className="p-4 space-y-4">
            <h2 className="t-label font-semibold text-[var(--ink)]">
              {isAr ? 'وضعيات المقاولين الفرعيين والضمان' : 'Situations Sous-traitants & Retenues de Garantie'}
            </h2>
            {canEditBilling && (
              <form onSubmit={handleCreateSubStatement} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <LabelSelect
                  field="subClaimSubId"
                  label={isAr ? 'المقاول الفرعي' : 'Sous-traitant'}
                  value={subClaimSubId}
                  onChange={setSubClaimSubId}
                  options={subcontractors.map((s) => ({ value: s.id, label: `${s.subcontractorName} (${s.tradeType})` }))}
                />
                <LabelInput
                  field="subClaimGross"
                  label={isAr ? `إجمالي التراكم المنجز (${businessCurrency})` : `Cumul travaux brut (${businessCurrency})`}
                  type="number"
                  value={subClaimGross}
                  onChange={setSubClaimGross}
                  placeholder="3800000"
                />
                <Button tone="accent" size={40} type="submit" leading={<Plus size={16} strokeWidth={2} aria-hidden="true" />}>
                  {isAr ? 'تحرير كشف فرعي' : 'Établir Décompte ST'}
                </Button>
              </form>
            )}
            <div className="space-y-2">
              {subStatements
                .filter((st) => st.projectId === (selectedProject?.id || selectedProjectId))
                .map((st) => {
                  const sub = subcontractors.find((s) => s.id === st.subcontractorId);
                  return (
                    <div key={st.id} data-sq="card" data-sq-border="solid" className="p-3 bg-[var(--card)] flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="font-semibold t-small text-[var(--ink)]">
                          {st.claimNumber} · {sub?.subcontractorName || st.subcontractorId}
                        </div>
                        <div className="t-cap text-[var(--muted)]">
                          Période: {formatMoney(st.periodGrossDzd, businessCurrency)} · Retenue {st.retentionPct}%: -{formatMoney(st.retentionHeldDzd, businessCurrency)}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="tabular-nums font-semibold t-small text-emerald-700 dark:text-emerald-400">
                          Net: {formatMoney(st.netPayableDzd, businessCurrency)}
                        </span>
                        {canEditBilling && st.status === 'Submitted' && (
                          <Button size={32} tone="soft" onClick={() => updateSubcontractorStatementStatus(st.id, 'Verified')}>
                            {isAr ? 'تدقيق' : 'Vérifier'}
                          </Button>
                        )}
                        {canEditBilling && st.status === 'Verified' && (
                          <Button size={32} tone="accent" onClick={() => updateSubcontractorStatementStatus(st.id, 'Paid')}>
                            {isAr ? 'تسديد' : 'Payer'}
                          </Button>
                        )}
                        {st.status === 'Paid' && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 t-cap font-semibold">
                            Réglé
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </ScreenPod>
      )}

      {billingSection === 'dgps' && (
      <ScreenPod>
        <ScreenCollectionToolbar
          title={
            isAr
              ? 'كشوف الحساب والوضعيات المالية (DGP)'
              : 'Décomptes Généraux & Situations de Travaux (DGP)'
          }
          liveRegionText={`${sortedDgps.length} ${isAr ? 'كشوفات' : 'situations'}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={isAr ? 'بحث برقم الكشف...' : 'Filtrer situation, libellé...'}
          statusOptions={[
            { value: 'all', label: isAr ? 'الكل' : 'Toutes', count: projectDgps.length },
            { value: 'bet', label: isAr ? 'مقبولة' : 'Validées', count: betApprovedCount },
            { value: 'paid', label: isAr ? 'مسددة' : 'Réglées', count: paidCount },
          ]}
          statusValue={billingStatus}
          onStatusChange={setBillingStatus}
          hasActiveAdvancedFilters={activeFiltersCount > 0}
          activeFiltersCount={activeFiltersCount}
          isFilterModalOpen={isFilterModalOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={() => setIsFilterModalOpen((prev) => !prev)}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onViewTransitionSettle={viewTransition.notifySettled}
          onExport={handleExportCsv}
          activeChips={activeChips}
          onResetAllFilters={resetAllFilters}
        />

        <TabTransitionPanel
          isSwitching={viewTransition.isSwitching}
          revealKey={viewTransition.revealKey}
          skeleton={
            <VerticalTabSkeleton
              preset={
                viewTransition.activeTab === 'grid'
                  ? 'collection_grid'
                  : viewTransition.activeTab === 'calendar'
                  ? 'timeline'
                  : 'collection_table'
              }
            />
          }
        >
        <UniversalDataCollection<ContractorDgp>
          hideToolbar
          items={sortedDgps}
          columns={columns}
          keyExtractor={(d) => d.id}
          viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
          defaultViewMode={displayViewMode}
          sortBy={sortBy}
          sortDirection={sortDir}
          onSortChange={(key, dir) => {
            setSortBy(key);
            setSortDir(dir);
          }}
          selectedIds={canEditBilling ? selectedIds : undefined}
          onSelectionChange={canEditBilling ? setSelectedIds : undefined}
          onDelete={canEditBilling ? handleDeleteDgp : undefined}
          onBulkDelete={
            canEditBilling
              ? (ids) => {
                  const targets = sortedDgps.filter((d) => ids.has(d.id));
                  if (targets.length === 0) return;
                  runUndoBatch(
                    {
                      operationType: 'bulk',
                      vertical: 'construction_contractor',
                      affectedCount: targets.length,
                      summary: pickLocalizedText(language, {
                        fr: `${targets.length} situation(s) DGP supprimée(s)`,
                        en: `${targets.length} DGP billing(s) deleted`,
                        ar: `تم حذف ${targets.length} كشوف حساب`,
                      }),
                    },
                    () => {
                      targets.forEach((d) => deleteDgp(d.id));
                      setSelectedIds(new Set());
                    }
                  );
                }
              : undefined
          }
          isPinned={(d) => pinnedIds.has(d.id)}
          onTogglePin={handleTogglePin}
          openItemId={activeDgp?.id || null}
          onItemClick={handleSelectDgp}
          onViewDetails={handleSelectDgp}
          getRowMeta={getRowMeta}
          getFanActions={getFanActions}
          getDetailActions={getDetailActions}
          customActions={(d) => [
            {
              id: 'print',
              label: isAr ? 'طباعة' : 'Imprimer',
              icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
              variant: 'primary',
              onClick: () => handlePrintDgp(d),
            },
            {
              id: 'cert',
              label: isAr ? 'شهادة الدفع' : 'Certificat',
              icon: <ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: () => handleSelectDgp(d),
            },
          ]}
          emptyTitle={isAr ? 'لا توجد كشوفات' : 'Aucune situation DGP'}
          emptyDescription={
            isAr ? 'قم بتحرير أول كشف أشغال للمشروع' : 'Créez votre première situation de travaux'
          }
          primaryActionLabel={canEditBilling ? (isAr ? 'كشف جديد (DGP)' : 'Nouvelle Situation DGP') : undefined}
          onAddFirstItem={canEditBilling ? () => setIsModalOpen(true) : undefined}
          onResetFilters={resetAllFilters}
          hasActiveFilters={searchQuery.length > 0 || activeFiltersCount > 0}
        />
        </TabTransitionPanel>
      </ScreenPod>
      )}

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={sortedDgps.length}
        entityPluralLabel={isAr ? 'وضعيات' : 'situations'}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={resetAllFilters}
        sections={filterSections}
      />

      <KineticSlideOverInspector
        isOpen={Boolean(activeDgp)}
        item={activeDgp}
        allItems={sortedDgps}
        keyExtractor={(d) => d.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activeDgp?.dgpNumber || ''}
        subtitle={activeDgp ? `${activeDgp.periodLabel} · ${activeDgp.issuedDate}` : undefined}
        categoryLabel={selectedProject?.projectCode || 'BTP DGP'}
        avatarText="DG"
        branchName={
          activeDgp
            ? resolveRecordBranch(activeDgp, branchesById, currentBranch, language).name
            : undefined
        }
        statusLabel={
          activeDgp?.status === 'Paid' ? (isAr ? 'مدفوع' : 'Réglé') : isAr ? 'معتمد BET' : 'Approuvé BET'
        }
        statusClassName={
          activeDgp?.status === 'Paid'
            ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
            : 'bg-[var(--info-bg)] text-[var(--info-fg)]'
        }
        tabs={[
          { id: 'decompte', label: isAr ? 'البيان المالي' : isEn ? 'Breakdown' : 'Décompte' },
          { id: 'certificat', label: isAr ? 'الشهادة والضمان' : isEn ? 'Certificate' : 'Certificat' },
          { id: 'actions', label: isAr ? 'السجل' : isEn ? 'Audit' : 'Traçabilité' },
        ]}
        activeTab={activeInspectorTab}
        onTabChange={setActiveInspectorTab}
        onSelectItem={(d) => handleSelectDgp(d)}
        onClose={() => setSelectedDgp(null)}
        onDelete={canEditBilling ? handleDeleteDgp : undefined}
        holdToDelete={canEditBilling}
        renderBody={(d, tab) => {
          if (tab === 'certificat') {
            return (
              <>
                <InspectorSection index={0} title={isAr ? 'شهادة الدفع' : isEn ? 'Payment Certificate' : 'Certificat de Paiement BTP'}>
                  <InspectorCard>
                    <InspectorKeyValue label="Marché" value={selectedProject?.projectCode || '—'} />
                    <InspectorKeyValue label="Maître d’Ouvrage" value={selectedProject?.clientName || 'Ministère / Promoteur'} mono={false} />
                    <InspectorKeyValue label="Bureau d’Études" value="BET Technique & Architecture" mono={false} />
                    <InspectorKeyValue label="Caution bancaire" value={d.hasBankCautionReplacement ? 'Oui (Art. 99)' : `Retenue ${d.retentionGuaranteePercent ?? defaultRetPct}%`} mono={false} isLast />
                  </InspectorCard>
                </InspectorSection>
                <InspectorSection index={1} title={isAr ? 'اقتطاع الضمان' : 'Libération de la caution'}>
                  <InspectorBigStat
                    value={formatMoney(totalRetention, businessCurrency)}
                    tone="default"
                    caption="Retenue de garantie cumulée (déblocable 12 mois après réception provisoire)"
                  />
                </InspectorSection>
              </>
            );
          }

          if (tab === 'actions') {
            return (
              <InspectorSection index={0} title={isAr ? 'سجل الاعتماد' : isEn ? 'Validation Trail' : 'Étapes de mandatement'}>
                <InspectorCard>
                  <InspectorListItem
                    title="Attachements contradictoires signés"
                    subtitle={`Conducteur travaux & BET · ${d.issuedDate || '—'}`}
                    badge={{ label: 'Validé', tone: 'ok' }}
                  />
                  <InspectorListItem
                    title={d.status === 'Paid' ? 'Virement Trésorerie exécuté' : 'En attente de mandatement'}
                    subtitle={`${d.dgpNumber} · TVA ${d.tvaPercent ?? (taxContext.isZeroTva ? 0 : defaultTvaPct)}%`}
                    metaRight={formatMoney(d.netPayableDzd, businessCurrency)}
                    badge={{ label: d.status === 'Paid' ? 'Réglé' : 'BET OK', tone: d.status === 'Paid' ? 'ok' : 'warn' }}
                    isLast
                  />
                </InspectorCard>
              </InspectorSection>
            );
          }

          return (
            <>
              <InspectorSection index={0} title={isAr ? 'إجراءات سريعة' : isEn ? 'Quick Actions' : 'Actions rapides'}>
                <InspectorQuickActions
                  actions={[
                    {
                      id: 'print',
                      label: isAr ? 'طباعة' : isEn ? 'Print' : 'Imprimer DGP',
                      icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                      primary: true,
                      onClick: () => handlePrintDgp(d),
                    },
                    ...(canEditBilling && d.status !== 'Paid'
                      ? [
                          {
                            id: 'settle',
                            label: isAr ? 'تأكيد الدفع' : isEn ? 'Mark Paid' : 'Marquer réglée',
                            icon: <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => {
                              updateDgpStatus(d.id, 'Paid');
                              setSelectedDgp({ ...d, status: 'Paid' });
                            },
                          },
                        ]
                      : []),
                    {
                      id: 'pin',
                      label: pinnedIds.has(d.id) ? 'Désépingler' : 'Épingler',
                      icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => handleTogglePin(d),
                    },
                    ...(hasCacobatphModule
                      ? [
                          {
                            id: 'cacobatph',
                            label: 'CACOBATPH',
                            icon: <Cloud size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => setIsCacobatphModalOpen(true),
                          },
                        ]
                      : []),
                  ]}
                />
              </InspectorSection>

              <InspectorSection index={1}>
                <InspectorBigStat
                  value={formatMoney(d.netPayableDzd, businessCurrency)}
                  tone={d.status === 'Paid' ? 'ok' : 'accent'}
                  caption={`${d.periodLabel} · TVA ${d.tvaPercent ?? defaultTvaPct}% incluse`}
                  action={
                    canEditBilling && d.status !== 'Paid'
                      ? {
                          label: isAr ? 'تأكيد التسديد' : 'Marquer comme réglée',
                          onClick: () => {
                            updateDgpStatus(d.id, 'Paid');
                            setSelectedDgp({ ...d, status: 'Paid' });
                          },
                        }
                      : undefined
                  }
                />
              </InspectorSection>

              <InspectorSection index={2} title={isAr ? 'تفاصيل الكشف' : isEn ? 'Calculation Details' : 'Détail du décompte'}>
                <InspectorCard>
                  <InspectorKeyValue label="Cumul précédent" value={formatMoney(d.previousCumulDzd || 0, businessCurrency)} />
                  <InspectorKeyValue label="Montant du mois HT" value={formatMoney(d.periodGrossDzd, businessCurrency)} />
                  <InspectorKeyValue label={`Retenue garantie (${d.retentionGuaranteePercent ?? defaultRetPct}%)`} value={`-${formatMoney(d.retentionGuaranteeDzd, businessCurrency)}`} tone="warn" />
                  <InspectorKeyValue label="Amortissement avances" value={`-${formatMoney(d.advanceAmortizationDzd || 0, businessCurrency)}`} />
                  <InspectorKeyValue label={`TVA (${d.tvaPercent ?? defaultTvaPct}%)`} value={`+${formatMoney(d.tvaAmountDzd || 0, businessCurrency)}`} tone="accent" isLast />
                </InspectorCard>
              </InspectorSection>

              <InspectorSection index={3} title={isAr ? 'المرفقات والملفات' : isEn ? 'Project Attachments' : 'Pièces jointes marché'}>
                <EntityAttachmentsPod
                  entityType="btp_project"
                  entityId={selectedProject?.id || d.projectId}
                  entityLabel={selectedProject?.projectCode || d.dgpNumber}
                  compact
                />
              </InspectorSection>
            </>
          );
        }}
      />

      <KineticModalShell
        isOpen={canEditBilling && isModalOpen}
        onClose={() => setIsModalOpen(false)}
        maxWidthClass="max-w-lg"
        zIndexClass="z-50"
        scrimClassName="bg-black/50"
      >
        <div
          data-sq="panel"
          data-sq-border="solid"
          dir={isAr ? 'rtl' : 'ltr'}
          className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full flex flex-col max-h-[90dvh] overflow-hidden"
        >
          <div className="shrink-0 px-6 py-4 flex items-center justify-between border-b border-[var(--atr-divider)]">
            <div className="flex items-center gap-2.5">
              <div
                data-sq="ctl-sm"
                data-sq-border="none"
                className="w-8 h-8 bg-[var(--pri)]/15 text-[var(--brand-text)] flex items-center justify-center font-semibold shrink-0"
              >
                <Plus size={20} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <h3 className="font-semibold t-label text-[var(--ink)]">
                {isAr ? 'تحرير كشف حساب جديد (DGP)' : 'Établir une Nouvelle Situation DGP'}
              </h3>
            </div>
            <button
              type="button"
              aria-label={isAr ? 'إغلاق' : 'Fermer'}
              onClick={() => setIsModalOpen(false)}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          <form id="contractor-dgp-form" onSubmit={handleCreateDgp} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-5">
            <div className="space-y-4">
              <LabelInput
                field="periodLabel"
                width="100%"
                height={40}
                corner={12}
                label="Libellé de la période"
                value={periodLabel}
                onChange={setPeriodLabel}
                required
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelInput
                  field="periodGross"
                  width="100%"
                  height={40}
                  corner={12}
                  label={`Montant brut du mois (HT ${businessCurrency})`}
                  type="number"
                  placeholder="0"
                  value={periodGross}
                  onChange={(val) => {
                    setPeriodGross(val);
                    if (!advanceAmortTouched && defaultAvancePct > 0) {
                      const grossNum = parseFloat(val);
                      if (Number.isFinite(grossNum) && grossNum > 0) {
                        setAdvanceAmort(String(Math.round(grossNum * (defaultAvancePct / 100))));
                      } else {
                        setAdvanceAmort('');
                      }
                    }
                  }}
                  required
                />
                <LabelInput
                  field="retentionPct"
                  width="100%"
                  height={40}
                  corner={12}
                  label="Retenue de garantie (%)"
                  type="number"
                  value={retentionPct}
                  onChange={setRetentionPct}
                  required
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelInput
                  field="advanceAmort"
                  width="100%"
                  height={40}
                  corner={12}
                  label={`Amortissement avances (${defaultAvancePct}% défaut ${businessCurrency})`}
                  type="number"
                  placeholder="0"
                  value={advanceAmort}
                  onChange={(val) => {
                    setAdvanceAmortTouched(true);
                    setAdvanceAmort(val);
                  }}
                />
                <LabelInput
                  field="penaltiesDzd"
                  width="100%"
                  height={40}
                  corner={12}
                  label={`Pénalités éventuelles déduites (${businessCurrency})`}
                  type="number"
                  value={penaltiesDzd}
                  onChange={setPenaltiesDzd}
                />
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--atr-divider)] space-y-4">
              <div
                data-sq="card"
                data-sq-border="solid"
                className="p-3 bg-[var(--panel)] flex items-center justify-between gap-3"
              >
                <div>
                  <div className="t-small font-semibold text-[var(--ink)]">
                    {isAr ? 'تعويض اقتطاع الضمان بكفالة بنكية' : 'Caution bancaire de substitution'}
                  </div>
                  <div className="t-cap text-[var(--muted)]">
                    {isAr
                      ? `إلغاء الاقتطاع المالي ${retentionPct || defaultRetPct}% بموجب كفالة معتمدة`
                      : `Dispense de retenue ${retentionPct || defaultRetPct}% (Art. 99 Décret 15-247)`}
                  </div>
                </div>
                <LiveSwitch
                  checked={hasBankCaution}
                  onCheckedChange={setHasBankCaution}
                  aria-label={isAr ? 'تعويض اقتطاع الضمان بكفالة بنكية' : 'Caution bancaire de substitution'}
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block t-cap font-medium text-[var(--muted)]">
                    Taux TVA Applicable
                  </label>
                  {taxContext.isZeroTva && (
                    <span className="t-cap font-semibold text-amber-700 dark:text-amber-300">
                      {taxContext.shortBadge}
                    </span>
                  )}
                </div>
                {taxContext.isZeroTva ? (
                  <div className="px-3 py-2 rounded-[10px] border border-amber-500/30 bg-amber-500/10 t-cap text-amber-800 dark:text-amber-200">
                    {taxContext.legalNotice || 'TVA 0%'}
                  </div>
                ) : (
                  <LiveSegmentedControl
                    size="md"
                    fullWidth
                    value={vatRate}
                    onChange={setVatRate}
                    options={[
                      { value: '19', label: '19% (Travaux BTP Standard)' },
                      { value: '9', label: '9% (Logement Social)' },
                    ]}
                  />
                )}
              </div>
              <FiscalDateWarningBanner dateIso={new Date().toISOString().split('T')[0]} compact />
            </div>
          </form>

          <div className="shrink-0 px-6 py-4 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex justify-end gap-2">
            <Button
              type="button"
              tone="soft"
              size={40}
              onClick={() => setIsModalOpen(false)}
            >
              {isAr ? 'إلغاء' : 'Annuler'}
            </Button>
            <Button form="contractor-dgp-form" tone="accent" size={40} type="submit">
              {isAr ? 'حفظ الكشف' : 'Enregistrer situation'}
            </Button>
          </div>
        </div>
      </KineticModalShell>

      <ContractorDecomptePrintModal
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        dgp={activeDgp}
        project={selectedProject}
      />
      <CacobatphDossierModal
        isOpen={hasCacobatphModule && isCacobatphModalOpen}
        onClose={() => setIsCacobatphModalOpen(false)}
        project={selectedProject}
      />

      <KineticModalShell
        isOpen={canEditBilling && isReleaseModalOpen}
        onClose={() => setIsReleaseModalOpen(false)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/50"
      >
        <div
          data-sq="panel"
          data-sq-border="solid"
          dir={isAr ? 'rtl' : 'ltr'}
          className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full flex flex-col max-h-[90dvh] overflow-hidden"
        >
          <div className="shrink-0 px-6 py-4 flex items-center justify-between border-b border-[var(--atr-divider)]">
            <h3 className="font-semibold t-label text-[var(--ink)]">
              {isAr ? 'تحرير اقتطاع الضمان' : 'Mainlevée Retenue de Garantie'}
            </h3>
            <button
              type="button"
              onClick={() => setIsReleaseModalOpen(false)}
              aria-label={isAr ? 'إغلاق' : 'Fermer'}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          <form id="contractor-release-form" onSubmit={handleReleaseRetention} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4">
            <div data-sq="card" data-sq-border="solid" className="p-3 bg-[var(--panel)] t-cap space-y-1">
              <div className="flex justify-between">
                <span>Retenue totale retenue (DGP)</span>
                <span className="font-semibold tabular-nums">{formatMoney(totalRetention, businessCurrency)}</span>
              </div>
              <div className="flex justify-between">
                <span>Déjà libérée</span>
                <span className="font-semibold tabular-nums">{formatMoney(selectedProject?.retentionReleasedDzd || 0, businessCurrency)}</span>
              </div>
            </div>
            <LabelSelect
              field="releaseHandoverStage"
              label={isAr ? 'سند التحرير القانوني' : 'Justificatif Réception / Caution'}
              value={releaseHandoverStage}
              onChange={(v) => setReleaseHandoverStage(v as 'Provisional' | 'Definitive' | 'BankCaution')}
              options={[
                { value: 'Provisional', label: 'PV Réception Provisoire' },
                { value: 'Definitive', label: 'PV Réception Définitive' },
                { value: 'BankCaution', label: 'Caution Bancaire de Remplacement' },
              ]}
            />
            <LabelInput
              field="releaseAmountDzd"
              label={isAr ? `المبلغ المراد تحريره (${businessCurrency})` : `Montant à libérer (${businessCurrency})`}
              type="number"
              value={releaseAmountDzd}
              onChange={setReleaseAmountDzd}
              required
            />
          </form>

          <div className="shrink-0 px-6 py-4 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex justify-end gap-2">
            <Button type="button" tone="soft" size={40} onClick={() => setIsReleaseModalOpen(false)}>
              {isAr ? 'إلغاء' : 'Annuler'}
            </Button>
            <Button form="contractor-release-form" type="submit" tone="accent" size={40}>
              {isAr ? 'تأكيد التحرير' : 'Libérer la Retenue'}
            </Button>
          </div>
        </div>
      </KineticModalShell>
    </div>
  );
};
