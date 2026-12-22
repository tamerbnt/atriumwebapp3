import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import {
  Building,
  MapPin,
  CheckCircle2,
  HardHat,
  FileSpreadsheet,
  BookOpen,
  Download,
  Edit,
  Pin,
  TrendingUp,
  Briefcase,
  ShieldAlert,
  Wrench,
  Check,
  Plus,
  QrCode,
  Printer,
} from 'lucide-react';
import {
  useAtriumSelector,
  useAtriumActions,
  shallowEqualObjects,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  showToast,
} from '../../../services/store';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { useTaxRegimeContext } from '../../../hooks/useOrganizationGovernance';
import { useCanAccessScreen, useIsReadOnlyAuditor, useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import { requireActorStaffId } from '../../../lib/supabase/tenantContext';
import { t } from '../../../utils/i18n';
import { pickLocalizedText, runUndoBatch } from '../../../services/undoEngine';
import { formatMoney } from '../../../utils/rules';
import { ContractorProject, ContractorDailyLog } from '../../../types';
import { useContractorData } from './contractorData';
import {
  computeSiteJobCosting,
  computeBankGuaranteeExposure,
  computeTenderPriceStudy,
  computeElectricalPlumbingIntervention,
} from '../../../utils/contractorDepth';
import { Button } from '@/atrium/core';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { ContractorProjectModal } from './ContractorProjectModal';
import { ContractorBillingView } from './ContractorBillingView';
import { ClientSmartPassModal, type ClientSmartPassSubject } from '../../common/autoid/ClientSmartPassModal';
import { WmsBarcodePrintModal, type BarcodeLabelTarget } from '../../common/wms/WmsBarcodePrintModal';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { EmptyState } from '../../../atrium/components/EmptyState';
import { KineticEmptyStateMotion } from '../../ui/kinetic';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { SkeletonCollectionScreen } from '../../ui/skeleton/StructuralSkeletons';
import { useTabTransition, COLLECTION_MORPH_MODES } from '../../../hooks/useTabTransition';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import {
  ScreenHeaderBar,
  ScreenKpiBanner,
  ScreenPod,
  ScreenCollectionToolbar,
  ActiveFilterChip,
  KineticFilterModal,
  KineticFilterSection,
  KineticSlideOverInspector,
  InspectorSection,
  InspectorQuickActions,
  InspectorCard,
  InspectorKeyValue,
  InspectorProgressBar,
  InspectorBigStat,
  InspectorListItem,
  InspectorNotesField,
  InspectorWideButton,
  KineticRowData,
  KineticRowFanAction,
  KineticDetailAction,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';

export interface ContractorSitesViewProps {
  initialTab?: 'sites' | 'tenders' | 'guarantees' | 'quick_trades' | 'dgp';
}

export const ContractorSitesView: React.FC<ContractorSitesViewProps> = ({ initialTab }) => {
  const {
    account,
    language,
    currentUser,
    activeContractorRole,
    currentBranch,
    branches,
    currentBusinessConfig,
    isSyncing,
    networkMode,
    lastSyncedAt,
  } = useAtriumSelector(
    (s) => ({
      account: s.account,
      language: s.language,
      currentUser: s.currentUser,
      activeContractorRole: s.activeContractorRole,
      currentBranch: selectCurrentBranchFromState(s),
      branches: s.branches,
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      lastSyncedAt: s.lastSyncedAt,
    }),
    shallowEqualObjects
  );
  const capabilities = useMemo(
    () => resolveCategoryCapabilities('construction_contractor', currentUser?.role, currentBusinessConfig),
    [currentUser?.role, currentBusinessConfig]
  );
  const { retryCloudSync, allocateDocumentNumber, ensurePartyForEntity } = useAtriumActions();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();
  const canAccessFinance = useCanAccessScreen('finance');
  const canViewDgpTab =
    canAccessFinance &&
    !['chef_chantier', 'hse_qualite', 'magasinier_chantier'].includes(activeContractorRole || '');
  const hasFullBoqTenders = capabilities.isModuleEnabled('full_boq_tenders');
  const canEditSites =
    !isReadOnlyAuditor &&
    !['hse_qualite', 'magasinier_chantier'].includes(activeContractorRole || '');
  const taxContext = useTaxRegimeContext();
  const isAr = language === 'ar';
  const isEn = language === 'en';

  const {
    projects,
    boqItems,
    dailyLogs,
    equipmentLogs,
    avenants,
    tenders,
    bankGuarantees,
    materialRequisitions,
    caisseExpenses,
    subStatements,
    dailyWorkerPayrolls,
    planningTasks,
    quickQuotes,
    selectedProjectId,
    setSelectedProjectId,
    addProject,
    updateProject,
    deleteProject,
    addDailyLog,
    addAvenant,
    approveAvenant,
    addTender,
    updateTenderStatus,
    addBankGuarantee,
    releaseBankGuarantee,
    addPlanningTask,
    updatePlanningTaskProgress,
    addQuickQuote,
    updateQuickQuoteStatus,
  } = useContractorData();

  const [siteWorkspaceTab, setSiteWorkspaceTab] = useState<'sites' | 'tenders' | 'guarantees' | 'quick_trades' | 'dgp'>(
    initialTab === 'dgp' && !canViewDgpTab
      ? 'sites'
      : initialTab === 'tenders' && !hasFullBoqTenders
      ? 'sites'
      : initialTab || 'sites'
  );
  useEffect(() => {
    if (initialTab === 'dgp') {
      setSiteWorkspaceTab(canViewDgpTab ? 'dgp' : 'sites');
    } else if (initialTab === 'tenders') {
      setSiteWorkspaceTab(hasFullBoqTenders ? 'tenders' : 'sites');
    } else if (initialTab) {
      setSiteWorkspaceTab(initialTab);
    }
  }, [initialTab, canViewDgpTab, hasFullBoqTenders]);
  useEffect(() => {
    if ((!canViewDgpTab && siteWorkspaceTab === 'dgp') || (!hasFullBoqTenders && siteWorkspaceTab === 'tenders')) {
      setSiteWorkspaceTab('sites');
    }
  }, [canViewDgpTab, hasFullBoqTenders, siteWorkspaceTab]);
  const siteTabTransition = useTabTransition(siteWorkspaceTab, { kind: 'bead' });
  const displaySiteTab = siteTabTransition.settledTab;
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('All');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set<string>(['proj_btp_01']));
  const [sortBy, setSortBy] = useState<string>('projectCode');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [projectToEdit, setProjectToEdit] = useState<ContractorProject | null>(null);

  const [selectedProject, setSelectedProject] = useState<ContractorProject | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [activeTab, setActiveTab] = useState<string>('dossier');
  const [inspectorNotes, setInspectorNotes] = useState<string>('');
  const [siteBadgeSubject, setSiteBadgeSubject] = useState<ClientSmartPassSubject | null>(null);
  const [siteBadgeBatch, setSiteBadgeBatch] = useState<ClientSmartPassSubject[] | undefined>(undefined);
  const [equipmentLabelTargets, setEquipmentLabelTargets] = useState<BarcodeLabelTarget[] | null>(null);

  // Quick sub-forms for BTP Depth entities
  const [newTenderTitle, setNewTenderTitle] = useState('');
  const [newTenderClient, setNewTenderClient] = useState('');
  const [newTenderDryCost, setNewTenderDryCost] = useState('');
  const [newTenderMarginPct, setNewTenderMarginPct] = useState('15');
  const [newAvenantTitle, setNewAvenantTitle] = useState('');
  const [newAvenantAmount, setNewAvenantAmount] = useState('');
  const [newGuaranteeBank, setNewGuaranteeBank] = useState('BNA');
  const [newGuaranteeType, setNewGuaranteeType] = useState<'soumission' | 'bonne_execution' | 'avance' | 'retenue_substitution'>('bonne_execution');
  const [newGuaranteeAmount, setNewGuaranteeAmount] = useState('');
  const [newQuoteClient, setNewQuoteClient] = useState('');
  const [newQuoteDomain, setNewQuoteDomain] = useState<'electrical' | 'plumbing' | 'hvac'>('electrical');
  const [newQuoteParts, setNewQuoteParts] = useState('');
  const [newQuoteHours, setNewQuoteHours] = useState('4');

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  useEffect(() => {
    if (selectedProjectId && selectedProject && selectedProject.id !== selectedProjectId) {
      const match = projects.find((p) => p.id === selectedProjectId);
      if (match) setSelectedProject(match);
    }
  }, [selectedProjectId, projects, selectedProject]);

  const activeProject = useMemo(() => {
    if (!selectedProject) return null;
    return projects.find((p) => p.id === selectedProject.id) || selectedProject;
  }, [selectedProject, projects]);

  useEffect(() => {
    setInspectorNotes(activeProject?.siteNotes || '');
  }, [activeProject?.id, activeProject?.siteNotes]);

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    projects.forEach((p) => {
      const b = resolveRecordBranch(p, branchesById, currentBranch, language);
      const key = b.id || b.name;
      map.set(key, (map.get(key) || 0) + 1);
    });
    return map;
  }, [projects, branchesById, currentBranch, language]);

  const branchOptions = useMemo(() => {
    const opts: Array<{ value: string; label: string; count: number }> = [
      { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: projects.length },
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
        count: branchCounts.get(currentBranch.id) || projects.length,
      });
    }
    return opts;
  }, [branches, branchCounts, currentBranch, projects.length, isAr, isEn]);

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      if (filterStatus !== 'All' && p.status !== filterStatus) return false;
      if (branchFilter !== 'All') {
        const b = resolveRecordBranch(p, branchesById, currentBranch, language);
        if (b.id !== branchFilter && b.name !== branchFilter) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesCode = p.projectCode.toLowerCase().includes(q);
        const matchesName = p.projectName.toLowerCase().includes(q);
        const matchesClient = p.clientName.toLowerCase().includes(q);
        const matchesLoc = p.siteLocation.toLowerCase().includes(q);
        const matchesSup = p.supervisorName.toLowerCase().includes(q);
        if (!matchesCode && !matchesName && !matchesClient && !matchesLoc && !matchesSup) return false;
      }
      return true;
    });
  }, [projects, filterStatus, branchFilter, searchQuery, branchesById, currentBranch, language]);

  const sortedProjects = useMemo(() => {
    const list = [...filteredProjects];
    list.sort((a, b) => {
      const aPinned = pinnedIds.has(a.id);
      const bPinned = pinnedIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;

      if (sortBy === 'projectCode') {
        const cmp = a.projectCode.localeCompare(b.projectCode);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortBy === 'projectName') {
        const cmp = a.projectName.localeCompare(b.projectName);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortBy === 'branch') {
        const ba = resolveRecordBranch(a, branchesById, currentBranch, language).name;
        const bb = resolveRecordBranch(b, branchesById, currentBranch, language).name;
        const cmp = ba.localeCompare(bb);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortBy === 'progress') {
        const cmp = (a.progressPercent || 0) - (b.progressPercent || 0);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortBy === 'contractAmount') {
        const cmp = (a.contractAmountDzd || 0) - (b.contractAmountDzd || 0);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      return 0;
    });
    return list;
  }, [filteredProjects, pinnedIds, sortBy, sortDir, branchesById, currentBranch, language]);

  const activeCount = useMemo(
    () => projects.filter((p) => p.status === 'InProgress').length,
    [projects]
  );
  const handoverCount = useMemo(
    () =>
      projects.filter(
        (p) => p.status === 'ProvisionalHandover' || p.status === 'DefinitiveHandover'
      ).length,
    [projects]
  );
  const totalContractDzd = useMemo(
    () => projects.reduce((acc, p) => acc + p.contractAmountDzd, 0),
    [projects]
  );
  const totalRetentionDzd = useMemo(
    () => projects.reduce((acc, p) => acc + p.retentionAmountDzd, 0),
    [projects]
  );

  const handleTogglePin = useCallback(
    (p: ContractorProject) => {
      setPinnedIds((prev) => {
        const next = new Set(prev);
        const wasPinned = next.has(p.id);
        if (wasPinned) next.delete(p.id);
        else next.add(p.id);
        showToast(
          wasPinned
            ? isAr ? 'تم إلغاء التثبيت' : 'Chantier désépinglé'
            : isAr ? 'تم تثبيت الورشة' : 'Chantier épinglé',
          'info'
        );
        return next;
      });
    },
    [isAr]
  );

  const handleOpenAdd = useCallback(() => {
    if (!canEditSites) return;
    setProjectToEdit(null);
    setIsProjectModalOpen(true);
  }, [canEditSites]);

  const handleEdit = useCallback((p: ContractorProject) => {
    if (!canEditSites) return;
    setProjectToEdit(p);
    setIsProjectModalOpen(true);
  }, [canEditSites]);

  const handleDelete = useCallback(
    (p: ContractorProject) => {
      if (!canEditSites) return;
      deleteProject(p.id);
      if (selectedProject?.id === p.id) setSelectedProject(null);
    },
    [canEditSites, deleteProject, selectedProject]
  );

  const handleQuickProgress = useCallback(
    (p: ContractorProject) => {
      if (!canEditSites) return;
      const nextProgress = Math.min(100, (p.progressPercent || 0) + 5);
      const updated: ContractorProject = {
        ...p,
        progressPercent: nextProgress,
        status: nextProgress === 100 ? 'ProvisionalHandover' : p.status,
      };
      updateProject(updated);
      if (selectedProject?.id === p.id) setSelectedProject(updated);
    },
    [canEditSites, updateProject, selectedProject]
  );

  const handleCreateDailyLogQuick = useCallback(
    (p: ContractorProject) => {
      if (!canEditSites) return;
      const activeAccountId = (p.accountId || currentBranch?.accountId || account?.id || '').trim();
      const activeBranchId = (p.branchId || currentBranch?.id || '').trim();
      if (!activeAccountId || !activeBranchId) {
        showToast({
          type: 'error',
          title: t('tenant_context_missing_title', language),
          message: t('tenant_context_missing_msg', language),
        });
        return;
      }
      const today = new Date().toISOString().split('T')[0];
      const newLog: ContractorDailyLog = {
        id: `log_${Date.now()}`,
        accountId: activeAccountId,
        businessId: p.businessId || currentBranch?.businessId || '',
        branchId: activeBranchId,
        staffId: p.staffId || '',
        projectId: p.id,
        date: today,
        logDate: today,
        weather: 'Ensoleillé',
        weatherCondition: 'Ensoleillé / 24°C',
        headcountWorkers: 18,
        workforceCount: 18,
        equipmentOnSite: ['Grue', 'Toupie à béton'],
        tasksAccomplished: 'Poursuite ferraillage et coulage voiles périphériques niveau R+2.',
        worksSummary: 'Poursuite ferraillage et coulage voiles périphériques niveau R+2.',
        incidentsSafety: 'R.A.S',
        incidentsOrDelays: 'R.A.S - Approvisionnement agrégats conforme.',
        supervisorSignature: 'Chef de Chantier',
        createdAt: new Date().toISOString(),
      };
      addDailyLog(newLog);
      if (selectedProject?.id === p.id) setActiveTab('logs');
    },
    [canEditSites, account?.id, addDailyLog, currentBranch, language, selectedProject]
  );

  const handleExportCsv = useCallback(() => {
    const headers = [
      'Code',
      'Chantier',
      'Client',
      'Agence / Direction',
      'Localisation',
      `Montant ${businessCurrency}`,
      'Retenue de Garantie',
      'Avancement %',
      'Statut',
      'Conducteur',
      'Échéance',
    ];
    const rows = sortedProjects.map((p) => {
      const b = resolveRecordBranch(p, branchesById, currentBranch, language);
      return [
        p.projectCode,
        p.projectName,
        p.clientName,
        b.name,
        p.siteLocation,
        p.contractAmountDzd,
        p.retentionAmountDzd,
        `${p.progressPercent}%`,
        p.status,
        p.supervisorName,
        p.targetEndDate,
      ];
    });
    downloadCsvSafe(
      `chantiers_btp_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
    showToast(isAr ? 'تم تصدير ملف الورشات CSV' : 'Export CSV des chantiers généré', 'info');
  }, [sortedProjects, branchesById, currentBranch, language, isAr, businessCurrency]);

  const handleSaveNotes = useCallback(
    (next: string) => {
      if (!canEditSites || !activeProject) return;
      setInspectorNotes(next);
      const updated: ContractorProject = { ...activeProject, siteNotes: next };
      updateProject(updated);
      setSelectedProject(updated);
      showToast(isAr ? 'تم حفظ توجيهات الورشة' : 'Consignes de chantier enregistrées', 'success');
    },
    [canEditSites, activeProject, isAr, updateProject]
  );

  const guaranteeExposure = useMemo(
    () => computeBankGuaranteeExposure(bankGuarantees),
    [bankGuarantees]
  );

  const handleCreateTender = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!canEditSites) return;
      const dry = parseFloat(newTenderDryCost);
      const marginPct = parseFloat(newTenderMarginPct) || 15;
      if (!newTenderTitle.trim() || !newTenderClient.trim() || !Number.isFinite(dry) || dry <= 0) {
        showToast(isAr ? 'يرجى إكمال بيانات المناقصة' : 'Veuillez saisir le titre, le maître d’ouvrage et le déboursé sec', 'error');
        return;
      }
      const study = computeTenderPriceStudy({
        dryCostDzd: dry,
        overheadPct: 12,
        marginPct,
        bidBondRatePct: 1,
      });
      if (!currentUser?.id) {
        showToast(isAr ? 'معرّف الموظف النشط مطلوب' : 'Acteur personnel actif requis', 'error');
        return;
      }
      const actorStaffId = requireActorStaffId(currentUser.id);
      const todayIso = new Date().toISOString().slice(0, 10);
      addTender({
        id: `ao_${Date.now()}`,
        accountId: currentBranch?.accountId || account?.id || '',
        businessId: currentBranch?.businessId || 'biz_contractor',
        branchId: currentBranch?.id || 'branch_contractor_main',
        staffId: actorStaffId,
        tenderNumber: allocateDocumentNumber('btp_tender', todayIso, 'AO').formattedNumber,
        clientAuthority: newTenderClient.trim(),
        title: newTenderTitle.trim(),
        wilayaCode: '16',
        submissionDeadline: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
        dryCostDzd: dry,
        overheadPct: 12,
        marginPct,
        bidAmountDzd: study.bidAmountDzd,
        bidBondDzd: study.bidBondDzd,
        status: 'Submitted',
        createdAt: new Date().toISOString(),
      });
      setNewTenderTitle('');
      setNewTenderClient('');
      setNewTenderDryCost('');
      showToast(isAr ? 'تم تسجيل دراسة السعر والمناقصة' : 'Appel d’offres et étude de prix enregistrés', 'success');
    },
    [canEditSites, newTenderDryCost, newTenderMarginPct, newTenderTitle, newTenderClient, isAr, addTender, currentBranch, account?.id, currentUser?.id, allocateDocumentNumber]
  );

  const handleCreateQuickQuote = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!canEditSites) return;
      const parts = parseFloat(newQuoteParts) || 0;
      const hours = parseFloat(newQuoteHours) || 1;
      if (!newQuoteClient.trim() || parts < 0 || hours <= 0) {
        showToast(isAr ? 'يرجى إدخال اسم العميل وتفاصيل التدخل' : 'Veuillez saisir le client et les paramètres d’intervention', 'error');
        return;
      }
      const calc = computeElectricalPlumbingIntervention({
        partsCostDzd: parts,
        laborHours: hours,
        hourlyRateDzd: 2500,
        tvaPercent: taxContext.defaultTvaRate,
      });
      if (!currentUser?.id) {
        showToast(isAr ? 'معرّف الموظف النشط مطلوب' : 'Acteur personnel actif requis', 'error');
        return;
      }
      const actorStaffId = requireActorStaffId(currentUser.id);
      const quoteId = `qq_${Date.now()}`;
      const todayIso = new Date().toISOString().slice(0, 10);
      let resolvedCrmPartyId: string | undefined;
      try {
        const party = ensurePartyForEntity?.({
          entityType: 'contractor_client',
          entityId: quoteId,
          displayName: newQuoteClient.trim(),
          sourceVertical: 'construction_contractor',
          partyKind: 'company',
        });
        resolvedCrmPartyId = party?.party?.id;
      } catch {
        // Non-blocking fallback
      }
      addQuickQuote({
        id: quoteId,
        accountId: currentBranch?.accountId || account?.id || '',
        businessId: currentBranch?.businessId || 'biz_contractor',
        branchId: currentBranch?.id || 'branch_contractor_main',
        staffId: actorStaffId,
        projectId: activeProject?.id || projects[0]?.id,
        crmPartyId: resolvedCrmPartyId,
        quoteNumber: allocateDocumentNumber('btp_quick_quote', todayIso, 'DEV').formattedNumber,
        tradeDomain: newQuoteDomain,
        clientName: newQuoteClient.trim(),
        siteAddress: activeProject?.siteLocation || currentBranch?.address || '',
        interventionSummary: newQuoteDomain === 'electrical' ? 'Tableau électrique & câblage' : newQuoteDomain === 'plumbing' ? 'Réseau PER/Multicouche & sanitaire' : 'Climatisation & gaine',
        partsCostDzd: parts,
        laborHours: hours,
        hourlyRateDzd: 2500,
        totalHtDzd: calc.totalHtDzd,
        tvaPercent: taxContext.defaultTvaRate,
        totalTtcDzd: calc.totalTtcDzd,
        status: 'Quote',
        scheduledDate: todayIso,
        createdAt: new Date().toISOString(),
      });
      setNewQuoteClient('');
      setNewQuoteParts('');
      showToast(isAr ? 'تم إنشاء عرض السعر السريع' : 'Devis intervention rapide créé', 'success');
    },
    [canEditSites, newQuoteParts, newQuoteHours, newQuoteClient, newQuoteDomain, isAr, addQuickQuote, currentBranch, account?.id, currentUser?.id, activeProject, projects, allocateDocumentNumber, ensurePartyForEntity, taxContext.defaultTvaRate]
  );

  const handleCreateAvenant = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!canEditSites) return;
      const delta = parseFloat(newAvenantAmount);
      const targetProj = activeProject || projects[0];
      if (!targetProj || !newAvenantTitle.trim() || !Number.isFinite(delta) || delta === 0) {
        showToast(isAr ? 'يرجى إدخال عنوان وقيمة الملحق' : 'Veuillez saisir l’objet et le montant de l’avenant', 'error');
        return;
      }
      if (!currentUser?.id) {
        showToast(isAr ? 'معرّف الموظف النشط مطلوب' : 'Acteur personnel actif requis', 'error');
        return;
      }
      const actorStaffId = requireActorStaffId(currentUser.id);
      const todayIso = new Date().toISOString().slice(0, 10);
      addAvenant({
        id: `avn_${Date.now()}`,
        accountId: targetProj.accountId || currentBranch?.accountId || account?.id || '',
        businessId: targetProj.businessId || currentBranch?.businessId || 'biz_contractor',
        branchId: targetProj.branchId || currentBranch?.id || 'branch_contractor_main',
        staffId: actorStaffId,
        projectId: targetProj.id,
        avenantNumber: allocateDocumentNumber('btp_avenant', todayIso, 'AVN').formattedNumber,
        title: newAvenantTitle.trim(),
        reason: 'AdditionalWork',
        amountDeltaDzd: delta,
        timeExtensionDays: 15,
        status: 'Submitted',
        createdAt: new Date().toISOString(),
      });
      setNewAvenantTitle('');
      setNewAvenantAmount('');
      showToast(isAr ? 'تم تسجيل الملحق التعاقدي' : 'Avenant soumis pour approbation', 'success');
    },
    [canEditSites, newAvenantAmount, newAvenantTitle, activeProject, projects, isAr, addAvenant, currentBranch, account?.id, currentUser?.id, allocateDocumentNumber]
  );

  const handleCreateGuarantee = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!canEditSites) return;
      const amt = parseFloat(newGuaranteeAmount);
      const targetProj = activeProject || projects[0];
      if (!targetProj || !newGuaranteeBank.trim() || !Number.isFinite(amt) || amt <= 0) {
        showToast(isAr ? 'يرجى إدخال البنك ومبلغ الكفالة' : 'Veuillez saisir la banque et le montant de la caution', 'error');
        return;
      }
      if (!currentUser?.id) {
        showToast(isAr ? 'معرّف الموظف النشط مطلوب' : 'Acteur personnel actif requis', 'error');
        return;
      }
      const actorStaffId = requireActorStaffId(currentUser.id);
      const todayIso = new Date().toISOString().slice(0, 10);
      addBankGuarantee({
        id: `caut_${Date.now()}`,
        accountId: targetProj.accountId || currentBranch?.accountId || account?.id || '',
        businessId: targetProj.businessId || currentBranch?.businessId || 'biz_contractor',
        branchId: targetProj.branchId || currentBranch?.id || 'branch_contractor_main',
        staffId: actorStaffId,
        projectId: targetProj.id,
        guaranteeNumber: allocateDocumentNumber('btp_guarantee', todayIso, 'CAUT').formattedNumber,
        guaranteeType: newGuaranteeType,
        bankName: newGuaranteeBank.trim(),
        amountDzd: amt,
        issueDate: todayIso,
        expiryDate: new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10),
        status: 'Active',
        createdAt: new Date().toISOString(),
      });
      setNewGuaranteeAmount('');
      showToast(isAr ? 'تم تسجيل الكفالة البنكية' : 'Caution bancaire enregistrée', 'success');
    },
    [canEditSites, newGuaranteeAmount, newGuaranteeBank, newGuaranteeType, activeProject, projects, isAr, addBankGuarantee, currentBranch, account?.id, currentUser?.id, allocateDocumentNumber]
  );

  const handleCreatePlanningMilestone = useCallback(() => {
    if (!canEditSites) return;
    const targetProj = activeProject || projects[0];
    if (!targetProj) return;
    if (!currentUser?.id) {
      showToast(isAr ? 'معرّف الموظف النشط مطلوب' : 'Acteur personnel actif requis', 'error');
      return;
    }
    const actorStaffId = requireActorStaffId(currentUser.id);
    addPlanningTask({
      id: `plan_${Date.now()}`,
      accountId: targetProj.accountId || currentBranch?.accountId || account?.id || '',
      businessId: targetProj.businessId || currentBranch?.businessId || 'biz_contractor',
      branchId: targetProj.branchId || currentBranch?.id || 'branch_contractor_main',
      staffId: actorStaffId,
      projectId: targetProj.id,
      lotCode: `LOT_${String(planningTasks.length + 1).padStart(2, '0')}`,
      taskName: isAr ? 'مرحلة استلام فني جديدة' : 'Jalon Contrôle Technique & Réception',
      startDate: new Date().toISOString().slice(0, 10),
      endDate: new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10),
      progressPercent: 0,
      milestoneCritical: true,
      status: 'Planned',
      createdAt: new Date().toISOString(),
    });
    showToast(isAr ? 'تمت إضافة مرحلة للتخطيط' : 'Jalon ajouté au planning chantier', 'success');
  }, [canEditSites, activeProject, projects, addPlanningTask, currentBranch, account?.id, currentUser?.id, planningTasks.length, isAr]);

  const handleSelectProject = useCallback(
    (p: ContractorProject, originEl?: HTMLElement | null) => {
      if (originEl) setDrawerOpenerEl(originEl);
      setSelectedProject(p);
      setSelectedProjectId(p.id);
      setActiveTab('dossier');
    },
    [setSelectedProjectId]
  );

  const openProjectSiteBadges = useCallback(
    (p: ContractorProject) => {
      const workerSubjects: ClientSmartPassSubject[] = dailyWorkerPayrolls
        .filter((w) => w.projectId === p.id)
        .map((w) => ({
          id: w.id,
          vertical: 'construction_contractor',
          businessId: p.businessId,
          branchName: p.siteLocation,
          fullName: w.workerName,
          roleLabel: w.tradeRole || (isAr ? 'عامل ورشة' : 'Ouvrier Chantier'),
          subtitle: `${p.projectCode} · ${p.projectName}`,
          codeNumber: `${p.projectCode}-${w.id.slice(-4).toUpperCase()}`,
          qrToken: `ATRIUM:STF:${w.id}:${p.projectCode}`,
          statusLabel: p.status,
        }));
      const equipSubjects: ClientSmartPassSubject[] = equipmentLogs
        .filter((e) => e.projectId === p.id)
        .map((e) => ({
          id: e.id,
          vertical: 'construction_contractor',
          businessId: p.businessId,
          branchName: p.siteLocation,
          fullName: e.equipmentName || e.equipmentCategory || p.projectName,
          roleLabel: isAr ? 'عتاد / آلية' : isEn ? 'Site Equipment' : 'Engin / Équipement BTP',
          subtitle: `${p.projectCode} · ${e.operatorName || p.supervisorName || 'Parc'}`,
          codeNumber: e.matriculeNumber || e.id.toUpperCase(),
          qrToken: `ATRIUM:ASSET:${e.matriculeNumber || e.id}:${p.projectCode}`,
          statusLabel: 'Actif',
        }));
      const leadSubject: ClientSmartPassSubject = {
        id: p.id,
        vertical: 'construction_contractor',
        businessId: p.businessId,
        branchName: p.siteLocation,
        fullName: p.supervisorName || p.projectName,
        roleLabel: isAr ? 'بطاقة ورشة / مسؤول' : isEn ? 'Site Supervisor Badge' : 'Badge Chantier / Conducteur',
        subtitle: `${p.projectCode} · ${p.projectName}`,
        codeNumber: p.projectCode,
        qrToken: `ATRIUM:ASSET:${p.projectCode}:${p.id}`,
        statusLabel: p.status,
      };
      setSiteBadgeSubject(leadSubject);
      setSiteBadgeBatch([leadSubject, ...workerSubjects, ...equipSubjects]);
    },
    [dailyWorkerPayrolls, equipmentLogs, isAr, isEn]
  );

  const openProjectEquipmentLabels = useCallback(
    (p: ContractorProject) => {
      const siteEquips = equipmentLogs.filter((e) => e.projectId === p.id);
      const targets: BarcodeLabelTarget[] =
        siteEquips.length > 0
          ? siteEquips.map((e) => ({
              code: e.matriculeNumber || e.id.slice(0, 10).toUpperCase(),
              productName: e.equipmentName || e.equipmentCategory || 'Engin Chantier',
              sku: p.projectCode,
              subtitle: `${p.projectCode} · ${e.operatorName || p.siteLocation}`,
              tokenType: 'asset',
              verifyToken: `ATRIUM:ASSET:${e.matriculeNumber || e.id}:${p.projectCode}`,
            }))
          : [
              {
                code: p.projectCode,
                productName: p.projectName,
                sku: p.projectCode,
                subtitle: `${p.siteLocation} · ${p.supervisorName}`,
                tokenType: 'asset',
                verifyToken: `ATRIUM:ASSET:${p.projectCode}:${p.id}`,
              },
            ];
      setEquipmentLabelTargets(targets);
    },
    [equipmentLogs]
  );

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (filterStatus !== 'All') count += 1;
    if (branchFilter !== 'All') count += 1;
    return count;
  }, [filterStatus, branchFilter]);

  const activeChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (filterStatus !== 'All') {
      chips.push({
        key: 'status',
        label: filterStatus,
        onRemove: () => setFilterStatus('All'),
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
  }, [filterStatus, branchFilter, branchOptions]);

  const resetAllFilters = useCallback(() => {
    setSearchQuery('');
    setFilterStatus('All');
    setBranchFilter('All');
  }, []);

  const filterSections = useMemo<KineticFilterSection[]>(
    () => [
      {
        id: 'status',
        kind: 'segmented',
        label: isAr ? 'حالة المشروع' : isEn ? 'Status' : 'Statut Chantier',
        value: filterStatus,
        onChange: setFilterStatus,
        options: [
          { value: 'All', label: isAr ? 'الكل' : 'Tous', count: projects.length },
          { value: 'InProgress', label: isAr ? 'جاري' : 'En Cours', count: activeCount },
          {
            value: 'ProvisionalHandover',
            label: isAr ? 'استلام مؤقت' : 'Réception Provisoire',
            count: projects.filter((p) => p.status === 'ProvisionalHandover').length,
          },
          {
            value: 'DefinitiveHandover',
            label: isAr ? 'استلام نهائي' : 'Réception Définitive',
            count: projects.filter((p) => p.status === 'DefinitiveHandover').length,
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
    [isAr, isEn, filterStatus, branchFilter, projects, activeCount, branchOptions]
  );

  const getRowMeta = useCallback(
    (p: ContractorProject): Partial<KineticRowData> => {
      const br = resolveRecordBranch(p, branchesById, currentBranch, language);
      const statusVariant: KineticRowData['statusVariant'] =
        p.status === 'DefinitiveHandover'
          ? 'active'
          : p.status === 'ProvisionalHandover'
          ? 'warning'
          : 'info';
      const statusLabel =
        p.status === 'DefinitiveHandover'
          ? isAr ? 'استلام نهائي' : 'Réception Déf.'
          : p.status === 'ProvisionalHandover'
          ? isAr ? 'استلام مؤقت' : 'Réception Prov.'
          : isAr ? 'جاري' : 'En Cours';
      return {
        title: p.projectName,
        subline: `${p.projectCode} · ${p.clientName}`,
        categoryLabel: p.clientName,
        statusLabel,
        statusVariant,
        metricPrimary: formatMoney(p.contractAmountDzd, businessCurrency),
        metricSecondary: `${p.progressPercent}%`,
        branchName: br.name,
        branchCode: br.code,
        detailCol1: {
          heading: isAr ? 'المشروع وصاحب العمل' : isEn ? 'Project & Client' : 'Marché & Maître d’Ouvrage',
          primaryText: p.projectName,
          secondaryText: `${p.projectCode} · ${p.clientName}`,
          tertiaryText: br.name,
        },
        detailCol2: {
          heading: isAr ? 'التقدم والمدة' : isEn ? 'Progress & Dates' : 'Avancement & Délais',
          primaryText: `${p.progressPercent}% ${isAr ? 'منجز' : 'exécuté'}`,
          secondaryText: `${p.startDate} → ${p.revisedEndDate || p.targetEndDate || '—'}`,
        },
        detailCol3: {
          heading: isAr ? 'قيمة الصفقة' : isEn ? 'Contract Value' : 'Montant Marché',
          primaryText: formatMoney(p.contractAmountDzd, businessCurrency),
          secondaryText: statusLabel,
        },
      };
    },
    [branchesById, currentBranch, language, businessCurrency, isAr, isEn]
  );

  const getFanActions = useCallback(
    (p: ContractorProject): KineticRowFanAction[] =>
      canEditSites
        ? [
            {
              id: 'progress',
              label: '+5%',
              icon: <TrendingUp size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => handleQuickProgress(p),
            },
            {
              id: 'dailyLog',
              label: isAr ? 'يومية' : 'Journal',
              icon: <BookOpen size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => handleCreateDailyLogQuick(p),
            },
          ]
        : [],
    [canEditSites, handleQuickProgress, handleCreateDailyLogQuick, isAr]
  );

  const getDetailActions = useCallback(
    (p: ContractorProject): KineticDetailAction[] =>
      canEditSites
        ? [
            {
              id: 'progress',
              label: isAr ? 'تقديم +5%' : 'Avancer +5%',
              icon: <TrendingUp size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => handleQuickProgress(p),
            },
            {
              id: 'dailyLog',
              label: isAr ? 'تقرير يومي' : 'Journal Chantier',
              icon: <BookOpen size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => handleCreateDailyLogQuick(p),
            },
            {
              id: 'edit',
              label: isAr ? 'تعديل' : 'Modifier',
              icon: <Edit size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => handleEdit(p),
            },
          ]
        : [],
    [canEditSites, handleQuickProgress, handleCreateDailyLogQuick, handleEdit, isAr]
  );

  const columns: ColumnDefinition<ContractorProject>[] = useMemo(
    () => [
      {
        key: 'projectCode',
        header: isAr ? 'كود الورشة' : 'Code Chantier',
        width: '1.5*',
        sortable: true,
        renderCell: (p) => (
          <div className="flex items-center gap-2 min-w-0">
            <div
              data-sq="ctl-sm"
              data-sq-border="none"
              className="w-8 h-8 bg-orange-50 dark:bg-orange-950/40 text-[var(--brand-text)] flex items-center justify-center tabular-nums font-semibold t-small shrink-0"
            >
              <HardHat size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="tabular-nums font-semibold t-small text-[var(--ink)] flex items-center gap-2">
                {p.projectCode}
                {pinnedIds.has(p.id) && <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Pin size={20} strokeWidth={1.8} aria-hidden="true" /></span>}
              </div>
              <div className="t-cap text-[var(--muted)]">
                {p.startDate ? `ODS: ${p.startDate}` : 'BTP'}
              </div>
            </div>
          </div>
        ),
      },
      {
        key: 'projectName',
        header: isAr ? 'المشروع والعميل' : 'Chantier & Maître d’Ouvrage',
        width: '2.5*',
        sortable: true,
        renderCell: (p) => (
          <div className="min-w-0">
            <div className="font-semibold t-small text-[var(--ink)] line-clamp-1">
              {p.projectName}
            </div>
            <div className="t-cap text-[var(--atr-ink-2)] flex items-center gap-1 truncate">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--muted)]"><Building size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
              <span className="truncate">{p.clientName}</span>
            </div>
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Agence',
        width: '1.4*',
        sortable: true,
        renderCell: (p) => {
          const b = resolveRecordBranch(p, branchesById, currentBranch, language);
          return (
            <div className="flex items-center gap-1 t-cap text-[var(--atr-ink-2)] truncate">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><MapPin size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
              <span className="truncate">{b.name}</span>
            </div>
          );
        },
      },
      {
        key: 'progress',
        header: isAr ? 'التقدم' : 'Avancement',
        width: '1.5*',
        sortable: true,
        renderCell: (p) => (
          <div className="space-y-1 w-full max-w-[130px]">
            <div className="flex items-center justify-between t-cap">
              <span className="tabular-nums font-semibold text-[var(--ink)]">
                {p.progressPercent}%
              </span>
              <span className="t-cap text-[var(--muted)]">
                {p.targetEndDate}
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-[var(--chip)] overflow-hidden">
              <div
                className="h-full bg-[var(--pri)] rounded-full transition-all duration-300"
                style={{ width: `${p.progressPercent}%` }}
              />
            </div>
          </div>
        ),
      },
      {
        key: 'contractAmount',
        header: isAr ? 'مبلغ الصفقة' : 'Montant Marché',
        width: '1.6*',
        sortable: true,
        renderCell: (p) => (
          <div>
            <div className="tabular-nums font-semibold t-small text-[var(--ink)]">
              {formatMoney(p.contractAmountDzd, businessCurrency)}
            </div>
            <div className="t-cap text-emerald-600 dark:text-emerald-400">
              Ret. 5%: {formatMoney(p.retentionAmountDzd, businessCurrency)}
            </div>
          </div>
        ),
      },
      {
        key: 'status',
        header: isAr ? 'الحالة' : 'Statut',
        width: '1.3*',
        renderCell: (p) => {
          let badgeColor =
            'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300';
          let label = isAr ? 'جاري' : 'En Cours';
          if (p.status === 'ProvisionalHandover') {
            badgeColor =
              'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300';
            label = isAr ? 'استلام مؤقت' : 'Réception Prov.';
          } else if (p.status === 'DefinitiveHandover') {
            badgeColor =
              'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300';
            label = isAr ? 'استلام نهائي' : 'Réception Déf.';
          }
          return (
            <span
              className={`inline-flex items-center px-2 py-1 rounded-full t-small font-semibold ${badgeColor}`}
            >
              {label}
            </span>
          );
        },
      },
    ],
    [pinnedIds, isAr, isEn, branchesById, currentBranch, language, businessCurrency]
  );

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: projects.length > 0,
  });

  if (siteWorkspaceTab !== 'dgp' && showSkeleton && (projects.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.5*', minWidth: '180px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '1.2*', minWidth: '100px' },
          { width: '100px', minWidth: '80px' },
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
      <ScreenHeaderBar
        icon={<HardHat size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={isAr ? 'الورشات' : isEn ? 'Sites' : 'Chantiers'}
        secondaryActions={
          siteWorkspaceTab !== 'dgp' && projects.length > 0 && (capabilities.supportsStaffBadgeCard || capabilities.channels.barcodeLabels) ? (
            <div className="flex items-center gap-2">
              {capabilities.supportsStaffBadgeCard && (
                <Button
                  size={36}
                  tone="soft"
                  leading={<QrCode size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => openProjectSiteBadges(activeProject || projects[0])}
                >
                  {isAr ? 'شارات NFC للورشة' : isEn ? 'NFC Site Badges' : 'Badges NFC'}
                </Button>
              )}
              {capabilities.channels.barcodeLabels && (
                <Button
                  size={36}
                  tone="soft"
                  leading={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => openProjectEquipmentLabels(activeProject || projects[0])}
                >
                  {isAr ? 'ملصقات العتاد' : isEn ? 'Equipment Tags' : 'Tags Engins'}
                </Button>
              )}
            </div>
          ) : undefined
        }
        primaryAction={
          !canEditSites || siteWorkspaceTab === 'dgp' || (siteWorkspaceTab === 'tenders' && !hasFullBoqTenders)
            ? undefined
            : siteWorkspaceTab === 'tenders'
            ? {
                label: isAr ? 'مناقصة جديدة' : isEn ? 'New Tender' : 'Nouvel Appel d’Offres',
                onClick: () => {
                  const el = document.getElementById('contractor-tender-form');
                  el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  setTimeout(() => el?.querySelector<HTMLInputElement>('input')?.focus(), 80);
                },
                dataAction: 'add-tender',
              }
            : siteWorkspaceTab === 'guarantees'
            ? {
                label: isAr ? 'كفالة بنكية جديدة' : isEn ? 'New Guarantee' : 'Nouvelle Caution',
                onClick: () => {
                  const el = document.getElementById('contractor-guarantee-form');
                  el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  setTimeout(() => el?.querySelector<HTMLInputElement>('input')?.focus(), 80);
                },
                dataAction: 'add-guarantee',
              }
            : siteWorkspaceTab === 'quick_trades'
            ? {
                label: isAr ? 'عرض سعر سريع' : isEn ? 'New Quick Quote' : 'Nouveau Devis Rapide',
                onClick: () => {
                  const el = document.getElementById('contractor-quick-quote-form');
                  el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  setTimeout(() => el?.querySelector<HTMLInputElement>('input')?.focus(), 80);
                },
                dataAction: 'add-quick-quote',
              }
            : {
                label: isAr ? 'ورشة جديدة' : isEn ? 'New Site' : 'Nouveau Chantier',
                onClick: handleOpenAdd,
                dataAction: 'add-site',
              }
        }
      />

      <BeadTabs
        value={siteWorkspaceTab}
        onValueChange={(v) => setSiteWorkspaceTab(v as typeof siteWorkspaceTab)}
        onTransitionSettle={siteTabTransition.notifySettled}
        aria-label={isAr ? 'أقسام المشاريع' : isEn ? 'Sites Sections' : 'Sections Chantiers'}
        options={[
          { value: 'sites', label: isAr ? 'الورشات والتكاليف' : isEn ? 'Sites & Costing' : 'Chantiers & Coûts', count: projects.length },
          ...(hasFullBoqTenders
            ? [{ value: 'tenders', label: isAr ? 'المناقصات والملحقات' : isEn ? 'Tenders & Avenants' : 'Appels d’Offres & Avenants', count: tenders.length + avenants.length }]
            : []),
          { value: 'guarantees', label: isAr ? 'الكفالات والتخطيط' : isEn ? 'Guarantees & Planning' : 'Cautions & Planning', count: bankGuarantees.length + planningTasks.length },
          { value: 'quick_trades', label: isAr ? 'السباكة والكهرباء السريعة' : isEn ? 'Elec / Plumbing Light' : 'Devis Rapides Élec/Plomberie', count: quickQuotes.length },
          ...(canViewDgpTab
            ? [
                {
                  value: 'dgp',
                  label: isAr ? 'الوضعيات والمستخلصات DGP' : isEn ? 'Progress Billing & DGP' : 'Situations & Décomptes DGP',
                },
              ]
            : []),
        ]}
      />

      <TabTransitionPanel
        isSwitching={siteTabTransition.isSwitching}
        revealKey={siteTabTransition.revealKey}
        skeleton={
          <VerticalTabSkeleton
            preset={
              siteWorkspaceTab === 'sites'
                ? 'collection_table'
                : siteWorkspaceTab === 'quick_trades'
                ? 'collection_grid'
                : 'split_workspace'
            }
          />
        }
      >
      {displaySiteTab === 'dgp' && canViewDgpTab && (
        <ContractorBillingView embedded />
      )}
      {displaySiteTab === 'tenders' && hasFullBoqTenders && (
        <ScreenPod>
          <div className="p-4 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Briefcase size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                <h2 className="t-label font-semibold text-[var(--ink)]">
                  {isAr ? 'مناقصات المشاريع ودراسة الأسعار' : 'Appels d’Offres, Études de Prix & Avenants'}
                </h2>
              </div>
              <span className="t-cap text-[var(--muted)]">
                {tenders.length} AO · {avenants.length} Avenants
              </span>
            </div>

            {canEditSites && (
              <form id="contractor-tender-form" onSubmit={handleCreateTender} className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end scroll-mt-24">
                <LabelInput field="tenderClient" label={isAr ? 'صاحب المشروع' : 'Maître d’Ouvrage'} value={newTenderClient} onChange={setNewTenderClient} placeholder="OPGI / DLEP" />
                <LabelInput field="tenderTitle" label={isAr ? 'عنوان المناقصة' : 'Objet du Marché'} value={newTenderTitle} onChange={setNewTenderTitle} placeholder="Lot Gros Œuvre" />
                <LabelInput field="tenderDry" label={isAr ? `التكلفة المباشرة (${businessCurrency})` : `Déboursé Sec (${businessCurrency})`} type="number" value={newTenderDryCost} onChange={setNewTenderDryCost} placeholder="42000000" />
                <LabelInput field="tenderMargin" label={isAr ? 'الهامش %' : 'Marge %'} type="number" value={newTenderMarginPct} onChange={setNewTenderMarginPct} />
                <Button tone="accent" size={40} type="submit" leading={<Plus size={16} strokeWidth={2} aria-hidden="true" />}>
                  {isAr ? 'حفظ المناقصة' : 'Soumettre AO'}
                </Button>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <h3 className="t-small font-semibold text-[var(--atr-ink-2)]">
                  {isAr ? 'ملفات المناقصات' : 'Portefeuille Appels d’Offres'}
                </h3>
                {tenders.map((td) => (
                  <div key={td.id} data-sq="card" data-sq-border="solid" className="p-3 bg-[var(--card)] flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-semibold t-small text-[var(--ink)] truncate">{td.tenderNumber} · {td.title}</div>
                      <div className="t-cap text-[var(--muted)] truncate">{td.clientAuthority} · Caution soum. {formatMoney(td.bidBondDzd, businessCurrency)}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="tabular-nums font-semibold t-small">{formatMoney(td.bidAmountDzd, businessCurrency)}</span>
                      {canEditSites && td.status !== 'Awarded' && (
                        <Button size={32} tone="soft" onClick={() => updateTenderStatus(td.id, 'Awarded')}>
                          {isAr ? 'ترسية' : 'Attribuer'}
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <div className="space-y-2">
                <h3 className="t-small font-semibold text-[var(--atr-ink-2)]">
                  {isAr ? 'الملاحق التعاقدية' : 'Avenants Marchés (Décret 15-247)'}
                </h3>
                {canEditSites && (
                  <form onSubmit={handleCreateAvenant} className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
                    <LabelInput field="avnTitle" label={isAr ? 'موضوع الملحق' : 'Objet avenant'} value={newAvenantTitle} onChange={setNewAvenantTitle} placeholder="Fondations spéciales" />
                    <LabelInput field="avnAmt" label={isAr ? `الأثر المالي (${businessCurrency})` : `Delta (${businessCurrency})`} type="number" value={newAvenantAmount} onChange={setNewAvenantAmount} placeholder="2500000" />
                    <Button tone="soft" size={40} type="submit" leading={<Plus size={16} strokeWidth={2} aria-hidden="true" />}>
                      {isAr ? 'إضافة ملحق' : 'Ajouter Avenant'}
                    </Button>
                  </form>
                )}
                {avenants.map((av) => (
                  <div key={av.id} data-sq="card" data-sq-border="solid" className="p-3 bg-[var(--card)] flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-semibold t-small text-[var(--ink)] truncate">{av.avenantNumber} · {av.title}</div>
                      <div className="t-cap text-[var(--muted)]">+{av.timeExtensionDays}j · {av.status}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="tabular-nums font-semibold t-small text-emerald-700 dark:text-emerald-400">+{formatMoney(av.amountDeltaDzd, businessCurrency)}</span>
                      {canEditSites && av.status !== 'Approved' && (
                        <Button size={32} tone="accent" onClick={() => approveAvenant(av.id, 'Direction Générale')} leading={<Check size={16} strokeWidth={2} aria-hidden="true" />}>
                          {isAr ? 'اعتماد' : 'Approuver'}
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </ScreenPod>
      )}

      {displaySiteTab === 'guarantees' && (
        <ScreenPod>
          <div className="p-4 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><ShieldAlert size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                <h2 className="t-label font-semibold text-[var(--ink)]">
                  {isAr ? 'الكفالات البنكية ومراحل التخطيط' : 'Cautions Bancaires & Jalons Planning'}
                </h2>
              </div>
              <div className="t-small font-semibold tabular-nums text-amber-700 dark:text-amber-300">
                {isAr ? 'إجمالي التعهد النشط' : 'Engagement actif'}: {formatMoney(guaranteeExposure.totalActiveExposureDzd, businessCurrency)} · {guaranteeExposure.expiringSoonCount} échéance(s) &le; 30j
              </div>
            </div>

            {canEditSites && (
              <form id="contractor-guarantee-form" onSubmit={handleCreateGuarantee} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end scroll-mt-24">
                <LabelInput field="bgBank" label={isAr ? 'البنك' : 'Banque émettrice'} value={newGuaranteeBank} onChange={setNewGuaranteeBank} placeholder="BNA / CPA / BEA" />
                <LabelSelect
                  field="bgType"
                  label={isAr ? 'النوع' : 'Type de caution'}
                  value={newGuaranteeType}
                  onChange={(v) => setNewGuaranteeType(v as 'soumission' | 'bonne_execution' | 'avance' | 'retenue_substitution')}
                  options={[
                    { value: 'soumission', label: 'Soumission (1%)' },
                    { value: 'bonne_execution', label: 'Bonne exécution (5%)' },
                    { value: 'avance', label: 'Restitution avance' },
                    { value: 'retenue_substitution', label: 'Substitution retenue' },
                  ]}
                />
                <LabelInput field="bgAmt" label={isAr ? `المبلغ (${businessCurrency})` : `Montant (${businessCurrency})`} type="number" value={newGuaranteeAmount} onChange={setNewGuaranteeAmount} placeholder="4250000" />
                <Button tone="accent" size={40} type="submit" leading={<Plus size={16} strokeWidth={2} aria-hidden="true" />}>
                  {isAr ? 'تسجيل كفالة' : 'Ajouter Caution'}
                </Button>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <h3 className="t-small font-semibold text-[var(--atr-ink-2)]">{isAr ? 'الكفالات البنكية' : 'Cautions Actives & Mainlevées'}</h3>
                {bankGuarantees.map((bg) => (
                  <div key={bg.id} data-sq="card" data-sq-border="solid" className="p-3 bg-[var(--card)] flex items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold t-small text-[var(--ink)]">{bg.guaranteeNumber} · {bg.bankName}</div>
                      <div className="t-cap text-[var(--muted)]">{bg.guaranteeType} · Éch: {bg.expiryDate} · {bg.status}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="tabular-nums font-semibold t-small">{formatMoney(bg.amountDzd, businessCurrency)}</span>
                      {canEditSites && bg.status === 'Active' && (
                        <Button size={32} tone="soft" onClick={() => releaseBankGuarantee(bg.id)}>
                          {isAr ? 'رفع اليد' : 'Mainlevée'}
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="t-small font-semibold text-[var(--atr-ink-2)]">{isAr ? 'مراحل الإنجاز' : 'Planning Gantt & Jalons Critiques'}</h3>
                  {canEditSites && (
                    <Button size={32} tone="soft" onClick={handleCreatePlanningMilestone} leading={<Plus size={16} strokeWidth={2} aria-hidden="true" />}>
                      {isAr ? 'مرحلة +' : 'Jalon +'}
                    </Button>
                  )}
                </div>
                {planningTasks.map((pt) => (
                  <div key={pt.id} data-sq="card" data-sq-border="solid" className="p-3 bg-[var(--card)] flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-semibold t-small text-[var(--ink)] truncate">{pt.lotCode} · {pt.taskName}</div>
                      <div className="t-cap text-[var(--muted)]">{pt.startDate} → {pt.endDate} · {pt.progressPercent}%</div>
                    </div>
                    {canEditSites && pt.progressPercent < 100 && (
                      <Button size={32} tone="soft" onClick={() => updatePlanningTaskProgress(pt.id, Math.min(100, pt.progressPercent + 25))}>
                        +25%
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </ScreenPod>
      )}

      {displaySiteTab === 'quick_trades' && (
        <ScreenPod>
          <div className="p-4 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Wrench size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                <h2 className="t-label font-semibold text-[var(--ink)]">
                  {isAr ? 'وضع التدخل السريع (كهرباء / سباكة)' : 'Mode Léger Électricité / Plomberie — Devis & Interventions Sans BOQ'}
                </h2>
              </div>
            </div>
            {canEditSites && (
              <form id="contractor-quick-quote-form" onSubmit={handleCreateQuickQuote} className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end scroll-mt-24">
                <LabelInput field="qqClient" label={isAr ? 'العميل' : 'Client'} value={newQuoteClient} onChange={setNewQuoteClient} placeholder="Clinique / Promotion" />
                <LabelSelect
                  field="qqDomain"
                  label={isAr ? 'التخصص' : 'Corps d’état'}
                  value={newQuoteDomain}
                  onChange={(v) => setNewQuoteDomain(v as 'electrical' | 'plumbing' | 'hvac')}
                  options={[
                    { value: 'electrical', label: 'Électricité BT/HT' },
                    { value: 'plumbing', label: 'Plomberie & Sanitaire' },
                    { value: 'hvac', label: 'CVC / Climatisation' },
                  ]}
                />
                <LabelInput field="qqParts" label={isAr ? `قطع الغيار (${businessCurrency})` : `Fournitures (${businessCurrency})`} type="number" value={newQuoteParts} onChange={setNewQuoteParts} placeholder="45000" />
                <LabelInput field="qqHours" label={isAr ? 'ساعات العمل' : 'Heures MO'} type="number" value={newQuoteHours} onChange={setNewQuoteHours} />
                <Button tone="accent" size={40} type="submit" leading={<Plus size={16} strokeWidth={2} aria-hidden="true" />}>
                  {isAr ? 'إضافة عرض' : 'Nouveau Devis'}
                </Button>
              </form>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {quickQuotes.map((qq) => (
                <div key={qq.id} data-sq="card" data-sq-border="solid" className="p-3 bg-[var(--card)] flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold t-small text-[var(--ink)] truncate">{qq.quoteNumber} · {qq.clientName}</div>
                    <div className="t-cap text-[var(--muted)] truncate">{qq.tradeDomain} · {qq.interventionSummary} · {qq.scheduledDate}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="tabular-nums font-semibold t-small">{formatMoney(qq.totalTtcDzd, businessCurrency)}</span>
                    {canEditSites && qq.status === 'Quote' && (
                      <Button size={32} tone="soft" onClick={() => updateQuickQuoteStatus(qq.id, 'Dispatched')}>
                        {isAr ? 'إرسال' : 'Dispatcher'}
                      </Button>
                    )}
                    {canEditSites && qq.status === 'Dispatched' && (
                      <Button size={32} tone="accent" onClick={() => updateQuickQuoteStatus(qq.id, 'Completed')}>
                        {isAr ? 'إنهاء' : 'Clôturer'}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </ScreenPod>
      )}

      {displaySiteTab === 'sites' && (
      <div className="space-y-6">
        <ScreenKpiBanner
          heading={
            isAr
              ? 'توزيع الورشات والالتزامات التعاقدية'
              : isEn
              ? 'Operational Sites & BTP Portfolio'
              : 'Suivi Opérationnel & Engagements BTP'
          }
          language={language}
          primaryCard={{
            label: isAr ? 'الورشات النشطة قيد الإنجاز' : isEn ? 'Active Sites' : 'Chantiers en Cours',
            badgeText: isAr ? 'نشط' : 'En Cours',
            count: activeCount,
            tone: 'terracotta',
            isActive: filterStatus === 'InProgress',
            onToggle: () =>
              setFilterStatus((prev) => (prev === 'InProgress' ? 'All' : 'InProgress')),
          }}
          secondaryCard={{
            label: isAr
              ? 'الاستلامات المؤقتة والنهائية'
              : isEn
              ? 'Handovers'
              : 'Réceptions & Clôtures',
            badgeText: isAr ? 'مُسلّم' : 'Réception',
            count: handoverCount,
            tone: 'emerald',
            isActive: filterStatus === 'ProvisionalHandover',
            onToggle: () =>
              setFilterStatus((prev) =>
                prev === 'ProvisionalHandover' ? 'All' : 'ProvisionalHandover'
              ),
          }}
          darkCard={{
            label: isAr ? 'إجمالي محفظة الصفقات' : isEn ? 'Contract Portfolio' : 'Montant Total Engagé',
            badgeCount: totalRetentionDzd,
            badgePrefix: 'Ret. ',
            badgeSuffix: ` ${businessCurrency}`,
            formatBadgeValue: (v) => Math.round(v).toLocaleString(),
            valueCount: totalContractDzd,
            formatValue: (v) => formatMoney(Math.round(v), businessCurrency),
            caption: isAr ? 'ضمان مالي محتجز 5%' : 'Marchés BTP & retenues de garantie',
          }}
        />
      <ScreenPod>
        <ScreenCollectionToolbar
          title={
            isAr
              ? 'دليل الورشات والمشاريع'
              : isEn
              ? 'General Sites Registry'
              : 'Registre Général des Chantiers'
          }
          liveRegionText={`${sortedProjects.length} ${isAr ? 'ورشة' : 'chantiers'}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={
            isAr ? 'بحث برمز الورشة، المشروع...' : 'Rechercher code, projet, client...'
          }
          statusOptions={[
            { value: 'All', label: isAr ? 'الكل' : 'Tous', count: projects.length },
            { value: 'InProgress', label: isAr ? 'جاري' : 'En Cours', count: activeCount },
            {
              value: 'ProvisionalHandover',
              label: isAr ? 'استلام' : 'Réceptions',
              count: handoverCount,
            },
          ]}
          statusValue={filterStatus}
          onStatusChange={setFilterStatus}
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
              preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'}
            />
          }
        >
        <UniversalDataCollection<ContractorProject>
          hideToolbar
          items={sortedProjects}
          columns={columns}
          keyExtractor={(p) => p.id}
          viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
          defaultViewMode={displayViewMode}
          selectedIds={canEditSites ? selectedIds : undefined}
          onSelectionChange={canEditSites ? setSelectedIds : undefined}
          bulkSecondaryAction={{
            label: isAr ? 'تصدير المشاريع' : 'Exporter Chantiers',
            icon: <Download size={16} strokeWidth={2} aria-hidden="true" />,
            onClick: () => handleExportCsv(),
          }}
          onBulkDelete={canEditSites ? (ids) => {
            const count = ids.size;
            runUndoBatch(
              {
                operationType: 'bulk',
                vertical: 'construction_contractor',
                affectedCount: count,
                summary: pickLocalizedText(language, {
                  fr: `${count} chantiers supprimés`,
                  en: `${count} construction sites deleted`,
                  ar: `تم حذف ${count} مشاريع`,
                }),
                toastTitle: pickLocalizedText(language, {
                  fr: 'Chantiers BTP',
                  en: 'Construction Sites',
                  ar: 'إدارة الورشات',
                }),
              },
              () => {
                ids.forEach((id) => deleteProject(id));
              }
            );
            setSelectedIds(new Set<string>());
            if (selectedProject && ids.has(selectedProject.id)) setSelectedProject(null);
          } : undefined}
          isPinned={(p) => pinnedIds.has(p.id)}
          onTogglePin={handleTogglePin}
          sortBy={sortBy}
          sortDirection={sortDir}
          onSortChange={(field, dir) => {
            setSortBy(field);
            setSortDir(dir);
          }}
          openItemId={activeProject?.id || null}
          onItemClick={handleSelectProject}
          onViewDetails={handleSelectProject}
          getRowMeta={getRowMeta}
          getFanActions={getFanActions}
          getDetailActions={getDetailActions}
          onEdit={canEditSites ? handleEdit : undefined}
          onDelete={canEditSites ? handleDelete : undefined}
          emptyTitle={isAr ? 'لا توجد ورشات' : 'Aucun chantier trouvé'}
          emptyDescription={
            searchQuery
              ? isAr ? 'لا توجد نتائج مطابقة لبحثك' : 'Aucun résultat ne correspond à votre recherche'
              : isAr ? 'قم بإضافة ورشة جديدة للبدء' : 'Créez votre première fiche de chantier'
          }
          primaryActionLabel={canEditSites ? (isAr ? 'ورشة جديدة' : 'Nouveau Chantier') : undefined}
          onAddFirstItem={canEditSites ? handleOpenAdd : undefined}
          onResetFilters={resetAllFilters}
          hasActiveFilters={searchQuery.length > 0 || activeFiltersCount > 0}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          totalCount={projects.length}
          customActions={(p) => [
            ...(canEditSites
              ? [
                  {
                    id: 'dailyLog',
                    label: isAr ? 'تقرير يومي سريع' : 'Journal de Chantier',
                    icon: <BookOpen size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => handleCreateDailyLogQuick(p),
                  },
                  {
                    id: 'progress',
                    label: isAr ? 'تقديم الإنجاز (+5%)' : 'Avancer (+5%)',
                    icon: <TrendingUp size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => handleQuickProgress(p),
                  },
                ]
              : []),
            ...(capabilities.supportsStaffBadgeCard
              ? [
                  {
                    id: 'nfc_badges',
                    label: isAr ? 'شارة NFC للورشة' : isEn ? 'Site NFC Badge' : 'Badge NFC Chantier',
                    icon: <QrCode size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => openProjectSiteBadges(p),
                  },
                ]
              : []),
            ...(capabilities.channels.barcodeLabels
              ? [
                  {
                    id: 'equip_tags',
                    label: isAr ? 'ملصقات العتاد' : isEn ? 'Equipment Tags' : 'Tags Équipements',
                    icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => openProjectEquipmentLabels(p),
                  },
                ]
              : []),
          ]}
        />
        </TabTransitionPanel>
      </ScreenPod>
      </div>
      )}
      </TabTransitionPanel>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={sortedProjects.length}
        entityPluralLabel={isAr ? 'ورشات' : 'chantiers'}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={resetAllFilters}
        sections={filterSections}
      />

      <KineticSlideOverInspector
        isOpen={Boolean(activeProject)}
        item={activeProject}
        allItems={sortedProjects}
        keyExtractor={(p) => p.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activeProject?.projectCode || ''}
        subtitle={activeProject?.projectName}
        categoryLabel={activeProject?.clientName || 'Marché BTP'}
        avatarText={(activeProject?.projectName || 'BT').slice(0, 2).toUpperCase()}
        branchName={
          activeProject
            ? resolveRecordBranch(activeProject, branchesById, currentBranch, language).name
            : undefined
        }
        statusLabel={
          activeProject?.status === 'ProvisionalHandover'
            ? isAr ? 'استلام مؤقت' : isEn ? 'Provisional Handover' : 'Réception Prov.'
            : activeProject?.status === 'DefinitiveHandover'
            ? isAr ? 'استلام نهائي' : isEn ? 'Definitive Handover' : 'Réception Déf.'
            : activeProject?.status === 'InProgress'
            ? isAr ? 'جاري' : isEn ? 'In Progress' : 'En Cours'
            : activeProject?.status
        }
        statusClassName={
          activeProject?.status === 'DefinitiveHandover'
            ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
            : activeProject?.status === 'ProvisionalHandover'
            ? 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
            : 'bg-[var(--info-bg)] text-[var(--info-fg)]'
        }
        tabs={[
          { id: 'dossier', label: isAr ? 'المشروع' : 'Dossier & Consignes' },
          { id: 'costing', label: isAr ? 'التكاليف والملحقات' : 'Coûts & Avenants' },
          { id: 'boq', label: isAr ? 'المقايسة' : 'Bordereau BOQ' },
          { id: 'logs', label: isAr ? 'التقارير' : 'Journaux' },
        ]}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onSelectItem={(p) => handleSelectProject(p)}
        onClose={() => setSelectedProject(null)}
        onDelete={canEditSites ? handleDelete : undefined}
        holdToDelete
        renderBody={(p, tab) => {
          const currentBoqItems = boqItems.filter((b) => b.projectId === p.id);
          const currentDailyLogs = dailyLogs.filter((l) => l.projectId === p.id);
          const projAvenants = avenants.filter((a) => a.projectId === p.id);
          const projGuarantees = bankGuarantees.filter((g) => g.projectId === p.id);
          const projPlanning = planningTasks.filter((t) => t.projectId === p.id);
          const costing = computeSiteJobCosting({
            contractAmountDzd: p.contractAmountDzd,
            approvedAvenantsDzd: p.approvedAvenantsDzd || 0,
            boqExecutedDzd: currentBoqItems.reduce((acc, b) => acc + (b.totalExecutedDzd || 0), 0),
            caisseSpentDzd: (caisseExpenses || [])
              .filter((ex) => ex.projectId === p.id)
              .reduce((acc, ex) => acc + Number(ex.netCashDisbursedDzd || ex.amountDzd || 0), 0),
            materialRequisitionsDeliveredDzd: materialRequisitions
              .filter((r) => r.projectId === p.id && r.status === 'Delivered')
              .reduce((acc, r) => acc + r.qtyDelivered * r.unitCostDzd, 0),
            subcontractorStatementsGrossDzd: subStatements
              .filter((s) => s.projectId === p.id)
              .reduce((acc, s) => acc + (s.periodGrossDzd || 0), 0),
            equipmentHoursCostDzd: equipmentLogs
              .filter((e) => e.projectId === p.id)
              .reduce((acc, e) => acc + (e.operatingHours || 0) * (e.hourlyRateDzd || 0), 0),
            dailyWorkerPayrollDzd: dailyWorkerPayrolls
              .filter((w) => w.projectId === p.id)
              .reduce((acc, w) => acc + (w.totalGrossDzd || 0), 0),
          });

          if (tab === 'costing') {
            return (
              <>
                <InspectorSection index={0}>
                  <InspectorBigStat
                    value={formatMoney(costing.grossMarginDzd, businessCurrency)}
                    tone={costing.isOverBudget ? 'danger' : 'ok'}
                    caption={`Marge chantier: ${costing.marginPercent}% · Budget révisé: ${formatMoney(costing.revisedContractBudgetDzd, businessCurrency)}`}
                  />
                </InspectorSection>
                <InspectorSection index={1} title={isAr ? 'تحليل التكاليف' : 'Analytique Coûts Chantier'}>
                  <InspectorCard>
                    <InspectorKeyValue label="Travaux exécutés BOQ" value={formatMoney(costing.boqExecutedDzd, businessCurrency)} />
                    <InspectorKeyValue label="Matériaux, Réquisitions & Caisse" value={formatMoney(costing.materialsAndCaisseCostDzd, businessCurrency)} />
                    <InspectorKeyValue label="Sous-traitance" value={formatMoney(costing.subcontractorCostDzd, businessCurrency)} />
                    <InspectorKeyValue label="Parc engins & Main d’œuvre" value={formatMoney(costing.equipmentCostDzd + costing.laborPayrollCostDzd, businessCurrency)} />
                    <InspectorKeyValue label="Coût total engagé" value={formatMoney(costing.totalActualCostDzd, businessCurrency)} tone={costing.isOverBudget ? 'danger' : 'accent'} isLast />
                  </InspectorCard>
                </InspectorSection>
                <InspectorSection index={2} title={isAr ? 'الملحقات والكفالات' : `Avenants (${projAvenants.length}) & Cautions (${projGuarantees.length})`}>
                  <InspectorCard>
                    <InspectorKeyValue label="Avenants approuvés" value={formatMoney(p.approvedAvenantsDzd || 0, businessCurrency)} tone="ok" />
                    <InspectorKeyValue label="Retenue libérée" value={formatMoney(p.retentionReleasedDzd || 0, businessCurrency)} />
                    <InspectorKeyValue label="Jalons planning" value={`${projPlanning.filter((t) => t.status === 'Completed').length}/${projPlanning.length} achevés`} isLast />
                  </InspectorCard>
                  {canEditSites && (
                    <div className="pt-2 flex gap-2">
                      <Button
                        size={32}
                        tone="soft"
                        onClick={() => {
                          const nextMode = p.tradePresetMode === 'electrical_plumbing' ? 'standard_btp' : 'electrical_plumbing';
                          updateProject({ ...p, tradePresetMode: nextMode });
                          showToast(`Mode chantier: ${nextMode}`, 'info');
                        }}
                      >
                        {p.tradePresetMode === 'electrical_plumbing' ? 'Basculer Mode BTP Complet' : 'Basculer Mode Élec/Plomberie'}
                      </Button>
                    </div>
                  )}
                </InspectorSection>
              </>
            );
          }

          if (tab === 'boq') {
            return (
              <InspectorSection index={0} title={isAr ? 'بنود المقايسة' : `Postes BOQ (${currentBoqItems.length})`}>
                {currentBoqItems.length === 0 ? (
                  <KineticEmptyStateMotion motionKey={`ctr-boq-${p.id}`}>
                    <EmptyState
                      variant="compact"
                      icon={<FileSpreadsheet size={20} strokeWidth={1.8} aria-hidden="true" />}
                      title={isAr ? 'لا توجد مقايسة مسجلة' : 'Aucun article BOQ lié à ce chantier'}
                    />
                  </KineticEmptyStateMotion>
                ) : (
                  <InspectorCard>
                    {currentBoqItems.map((item, idx) => (
                      <InspectorListItem
                        key={item.id}
                        title={item.designation}
                        subtitle={`${item.itemCode} · ${item.executedQty}/${item.plannedQty} ${item.unit}`}
                        metaRight={formatMoney(item.totalPlannedDzd, businessCurrency)}
                        isLast={idx === currentBoqItems.length - 1}
                      />
                    ))}
                  </InspectorCard>
                )}
              </InspectorSection>
            );
          }

          if (tab === 'logs') {
            return (
              <>
                <InspectorSection index={0} title={isAr ? 'التقارير اليومية' : `Journaux de chantier (${currentDailyLogs.length})`}>
                  {currentDailyLogs.length === 0 ? (
                    <KineticEmptyStateMotion motionKey={`ctr-log-${p.id}`}>
                      <EmptyState
                        variant="compact"
                        icon={<BookOpen size={20} strokeWidth={1.8} aria-hidden="true" />}
                        title={isAr ? 'لا توجد تقارير مسجلة' : 'Aucun journal quotidien consigné'}
                        secondaryAction={canEditSites ? {
                          label: isAr ? 'إضافة تقرير يومي' : 'Nouveau journal',
                          onClick: () => handleCreateDailyLogQuick(p),
                        } : undefined}
                      />
                    </KineticEmptyStateMotion>
                  ) : (
                    <InspectorCard>
                      {currentDailyLogs.map((log, idx) => (
                        <InspectorListItem
                          key={log.id}
                          title={log.worksSummary || log.tasksAccomplished}
                          subtitle={`${log.logDate || log.date} · ${log.workforceCount ?? log.headcountWorkers} ouvriers`}
                          badge={log.incidentsOrDelays ? { label: 'HSE', tone: 'warn' } : { label: 'RAS', tone: 'ok' }}
                          isLast={idx === currentDailyLogs.length - 1}
                        />
                      ))}
                    </InspectorCard>
                  )}
                </InspectorSection>
                {canEditSites && (
                  <InspectorSection index={1}>
                    <InspectorWideButton
                      label={isAr ? '+ إنشاء تقرير يومي' : '+ Consigner un journal quotidien'}
                      onClick={() => handleCreateDailyLogQuick(p)}
                    />
                  </InspectorSection>
                )}
              </>
            );
          }

          return (
            <>
              <InspectorSection index={0} title={isAr ? 'إجراءات سريعة' : 'Actions rapides'}>
                <InspectorQuickActions
                  actions={[
                    ...(canEditSites
                      ? [
                          {
                            id: 'progress',
                            label: '+5% Avancement',
                            icon: <TrendingUp size={16} strokeWidth={2} aria-hidden="true" />,
                            primary: true,
                            onClick: () => handleQuickProgress(p),
                          },
                          {
                            id: 'journal',
                            label: 'Journal +',
                            icon: <BookOpen size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => handleCreateDailyLogQuick(p),
                          },
                          {
                            id: 'edit',
                            label: isAr ? 'تعديل' : 'Modifier',
                            icon: <Edit size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => handleEdit(p),
                          },
                        ]
                      : []),
                    ...(capabilities.supportsStaffBadgeCard
                      ? [
                          {
                            id: 'nfc_badge',
                            label: isAr ? 'شارة NFC' : 'Badge NFC',
                            icon: <QrCode size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => openProjectSiteBadges(p),
                          },
                        ]
                      : []),
                    ...(capabilities.channels.barcodeLabels
                      ? [
                          {
                            id: 'equip_labels',
                            label: isAr ? 'ملصقات العتاد' : 'Tags Engins',
                            icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => openProjectEquipmentLabels(p),
                          },
                        ]
                      : []),
                    {
                      id: 'pin',
                      label: pinnedIds.has(p.id) ? 'Désépingler' : 'Épingler',
                      icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => handleTogglePin(p),
                    },
                  ]}
                />
              </InspectorSection>

              <InspectorSection index={1}>
                <InspectorBigStat
                  value={formatMoney(p.contractAmountDzd, businessCurrency)}
                  tone="accent"
                  caption={
                    p.hasBankCautionReplacement
                      ? `Caution bancaire (${p.bankCautionReference || 'Active'})`
                      : `Retenue garantie 5%: ${formatMoney(p.retentionAmountDzd, businessCurrency)}`
                  }
                />
              </InspectorSection>

              <InspectorSection index={2} title={isAr ? 'تفاصيل الورشة' : 'Dossier Technique & Délais'}>
                <InspectorCard>
                  <InspectorKeyValue label="Maître d’Ouvrage" value={p.clientName} mono={false} />
                  <InspectorKeyValue label="Localisation" value={p.siteLocation} mono={false} />
                  <InspectorKeyValue label="Conducteur Travaux" value={p.supervisorName} mono={false} />
                  <InspectorKeyValue label="ODS / Échéance" value={`${p.startDate || '—'} → ${p.targetEndDate || '—'}`} />
                  <InspectorKeyValue label="Avancement physique" value={`${p.progressPercent}%`} tone="ok" isLast />
                  <InspectorProgressBar percent={p.progressPercent} tone="ok" animateKey={p.id} />
                </InspectorCard>
              </InspectorSection>

              <InspectorSection index={3} title={isAr ? 'التوجيهات' : 'Consignes de chantier'}>
                <InspectorNotesField
                  value={inspectorNotes}
                  onSave={canEditSites ? handleSaveNotes : undefined}
                  placeholder={
                    isAr
                      ? 'سجل ملاحظات الورشة...'
                      : 'Noter les consignes de ferraillage, contrôles de résistance béton...'
                  }
                />
              </InspectorSection>
            </>
          );
        }}
      />

      <ContractorProjectModal
        isOpen={isProjectModalOpen}
        onClose={() => {
          setIsProjectModalOpen(false);
          setProjectToEdit(null);
        }}
        onSave={(proj) => {
          if (!canEditSites) return;
          if (projectToEdit) {
            updateProject(proj);
            if (selectedProject?.id === proj.id) setSelectedProject(proj);
          } else {
            addProject(proj);
          }
          setIsProjectModalOpen(false);
          setProjectToEdit(null);
        }}
        initialData={projectToEdit}
      />

      {capabilities.supportsStaffBadgeCard && siteBadgeSubject && (
        <ClientSmartPassModal
          isOpen={Boolean(siteBadgeSubject)}
          onClose={() => {
            setSiteBadgeSubject(null);
            setSiteBadgeBatch(undefined);
          }}
          subject={siteBadgeSubject}
          subjects={siteBadgeBatch}
          locale={language}
          showToast={(msg) => showToast(msg, 'info')}
        />
      )}

      {capabilities.channels.barcodeLabels && (
        <WmsBarcodePrintModal
          isOpen={Boolean(equipmentLabelTargets)}
          onClose={() => setEquipmentLabelTargets(null)}
          targets={equipmentLabelTargets || []}
          defaultFormat="50x30"
          language={language}
        />
      )}
    </div>
  );
};
