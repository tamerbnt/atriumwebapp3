import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import {
  Calendar,
  Plus,
  Sun,
  Users,
  Truck,
  AlertTriangle,
  ShieldCheck,
  CheckCircle2,
  X,
  Printer,
  Copy,
  Check,
  Fuel,
  Layers,
  AlertOctagon,
  Minus,
  MapPin,
  Pin,
  Eye,
  PackageCheck,
  HardHat,
  QrCode,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { formatDisclosureSummary, resolveInitialDisclosureState } from '../../../utils/modalDisclosure';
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
import { formatMoney } from '../../../utils/rules';
import { pickLocalizedText, runUndoBatch } from '../../../services/undoEngine';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { useIsReadOnlyAuditor, useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import { useContractorData } from './contractorData';
import { AtriumButton } from '../../ui/AtriumButton';
import { Button } from '@/atrium/core';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LiveSegmentedControl } from '../../ui/live/LiveSegmentedControl';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { ContractorDailyLog } from '../../../types';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { PrintSheetModal } from '../../modals/PrintSheetModal';
import { StandardBarcodeSvg } from '../../common/autoid/AutoIdSvg';
import { UniversalCameraScannerModal } from '../../common/autoid/UniversalCameraScannerModal';
import { registerScanLookupEntries, subscribeScanBus } from '../../../services/scanBus';
import { buildVerificationUrl } from '../../../utils/autoIdEngine';
import {
  validateConcreteStrength,
  calculateFuelConsumptionAnomaly,
} from '../../../utils/contractorRules';
import {
  evaluateConcrete28DaySignoff,
  computeDailyWorkerPayrollLine,
  computeMaterialSiteStock,
} from '../../../utils/contractorDepth';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { SkeletonCollectionScreen } from '../../ui/skeleton/StructuralSkeletons';
import { useTabTransition, COLLECTION_MORPH_MODES } from '../../../hooks/useTabTransition';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import { useGuideEnsureTab } from '../../../guide/useGuideEnsureTab';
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

export const ContractorDailyLogsView: React.FC<any> = () => {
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
  const hasHseModule = capabilities.isModuleEnabled('safety_hse');
  const hasCacobatphModule = capabilities.isModuleEnabled('daily_workers_cacobatph');
  const canEditLogs = !isReadOnlyAuditor && activeContractorRole !== 'magasinier_chantier';
  const canEditConcrete = !isReadOnlyAuditor && activeContractorRole !== 'magasinier_chantier';
  const canEditHse = !isReadOnlyAuditor && activeContractorRole !== 'magasinier_chantier';
  const canEditMaterials = !isReadOnlyAuditor && activeContractorRole !== 'hse_qualite';
  const canReceiveRequisitions =
    !isReadOnlyAuditor && !['chef_chantier', 'hse_qualite'].includes(activeContractorRole || '');
  const canCreatePayroll =
    !isReadOnlyAuditor && !['hse_qualite', 'magasinier_chantier'].includes(activeContractorRole || '');
  const canSettlePayroll =
    !isReadOnlyAuditor &&
    !['chef_chantier', 'hse_qualite', 'magasinier_chantier'].includes(activeContractorRole || '');
  const isAr = language === 'ar';
  const isEn = language === 'en';

  const {
    dailyLogs,
    projects,
    selectedProjectId,
    setSelectedProjectId,
    addDailyLog,
    deleteDailyLog,
    concretePours,
    addConcretePour,
    updateConcretePour,
    signoffConcretePour,
    equipmentLogs,
    addEquipmentLog,
    siteMaterials,
    materialRequisitions,
    dailyWorkerPayrolls,
    safetyIncidents,
    adjustSiteMaterialStock,
    addMaterialRequisition,
    deliverMaterialRequisition,
    addDailyWorkerPayroll,
    markDailyWorkerPayrollPaid,
    addSafetyIncident,
    resolveSafetyIncident,
  } = useContractorData();

  const [activeSection, setActiveSection] = useState<'logs' | 'concrete' | 'equipment' | 'hse' | 'materials' | 'payroll'>('logs');
  useGuideEnsureTab(['scheduler'], ['logs', 'concrete', 'equipment', 'hse', 'materials', 'payroll'], setActiveSection);
  useEffect(() => {
    if ((activeSection === 'hse' && !hasHseModule) || (activeSection === 'payroll' && !hasCacobatphModule)) {
      setActiveSection('logs');
    }
  }, [activeSection, hasHseModule, hasCacobatphModule]);
  const sectionTransition = useTabTransition(activeSection, { kind: 'bead' });
  const displaySection = sectionTransition.settledTab;
  const [searchQuery, setSearchQuery] = useState('');
  const [weatherFilter, setWeatherFilter] = useState<string>('All');
  const [complianceFilter, setComplianceFilter] = useState<string>('All');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);
  const [isEqFilterModalOpen, setIsEqFilterModalOpen] = useState(false);
  const eqFilterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedLogIds, setPinnedLogIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedEquipmentIds, setPinnedEquipmentIds] = useState<Set<string>>(() => new Set<string>());
  const [eqSearchQuery, setEqSearchQuery] = useState('');
  const [eqStatusFilter, setEqStatusFilter] = useState<string>('All');
  const [eqCategoryFilter, setEqCategoryFilter] = useState<string>('All');
  const [eqBranchFilter, setEqBranchFilter] = useState<string>('All');
  const [eqViewMode, setEqViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const eqViewTransition = useTabTransition(eqViewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayEqViewMode = eqViewTransition.settledTab;
  const [sortBy, setSortBy] = useState<string>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const [isLogModalOpen, setIsLogModalOpen] = useState(false);
  const [isConcreteModalOpen, setIsConcreteModalOpen] = useState(false);
  const [isEquipmentModalOpen, setIsEquipmentModalOpen] = useState(false);
  const [isHseModalOpen, setIsHseModalOpen] = useState(false);
  const [showLogEquipmentHse, setShowLogEquipmentHse] = useState(false);
  const [showLabStrengthResults, setShowLabStrengthResults] = useState(false);

  const [selectedLog, setSelectedLog] = useState<ContractorDailyLog | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [inspectorTab, setInspectorTab] = useState<string>('fiche');
  const [pvLogToPrint, setPvLogToPrint] = useState<ContractorDailyLog | null>(null);
  const [fuelAuditLog, setFuelAuditLog] = useState<(typeof equipmentLogs)[number] | null>(null);
  const [isScannerOpen, setIsScannerOpen] = useState(false);

  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [weather, setWeather] = useState('Ensoleillé');
  const [tasks, setTasks] = useState('');
  const [equipment, setEquipment] = useState('');
  const [incidents, setIncidents] = useState('');
  const [signature, setSignature] = useState(() => currentUser?.fullName || '');

  const [craftMasons, setCraftMasons] = useState(0);
  const [craftIronworkers, setCraftIronworkers] = useState(0);
  const [craftLaborers, setCraftLaborers] = useState(0);
  const [craftOperators, setCraftOperators] = useState(0);
  const [craftSupervisors, setCraftSupervisors] = useState(0);

  const totalHeadcount = useMemo(
    () => craftMasons + craftIronworkers + craftLaborers + craftOperators + craftSupervisors,
    [craftMasons, craftIronworkers, craftLaborers, craftOperators, craftSupervisors]
  );

  const [pourDate, setPourDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [pourElement, setPourElement] = useState('');
  const [pourSupplier, setPourSupplier] = useState('');
  const [pourSlip, setPourSlip] = useState('');
  const [pourVolume, setPourVolume] = useState('');
  const [pourGrade, setPourGrade] = useState('B25');
  const [pourSlump, setPourSlump] = useState('');
  const [pourCylinders, setPourCylinders] = useState('');
  const [pourStrength7D, setPourStrength7D] = useState('');
  const [pourStrength28D, setPourStrength28D] = useState('');
  const [strength28Inputs, setStrength28Inputs] = useState<Record<string, string>>({});

  const [eqName, setEqName] = useState('');
  const [eqCategory, setEqCategory] = useState('Excavator');
  const [eqMatricule, setEqMatricule] = useState('');
  const [eqHours, setEqHours] = useState('');
  const [eqFuelLiters, setEqFuelLiters] = useState('');
  const [eqTheoreticalBurnRate, setEqTheoreticalBurnRate] = useState('');
  const [eqOperator, setEqOperator] = useState('');

  // HSE, Materials, Daily Worker Payroll quick state
  const [hseSeverity, setHseSeverity] = useState<'NearMiss' | 'Minor' | 'Major' | 'Critical'>('NearMiss');
  const [hseZone, setHseZone] = useState('Zone Gros Œuvre');
  const [hseDescription, setHseDescription] = useState('');
  const [reqMatName, setReqMatName] = useState('Ciment CPJ 42.5');
  const [reqQty, setReqQty] = useState('4');
  const [reqUnitCost, setReqUnitCost] = useState('15500');
  const [payrollWorkerName, setPayrollWorkerName] = useState('');
  const [payrollRole, setPayrollRole] = useState('Coffreur');
  const [payrollDays, setPayrollDays] = useState('1');
  const [payrollRate, setPayrollRate] = useState('');

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const selectedProject = projects.find((p) => p.id === selectedProjectId) || projects[0];
  const projectLogs = useMemo(
    () => dailyLogs.filter((log) => log.projectId === (selectedProject?.id || selectedProjectId)),
    [dailyLogs, selectedProject?.id, selectedProjectId]
  );
  const projectConcretePours = useMemo(
    () =>
      concretePours.filter((cp) => cp.projectId === (selectedProject?.id || selectedProjectId)),
    [concretePours, selectedProject?.id, selectedProjectId]
  );
  const projectEquipmentLogs = useMemo(
    () =>
      equipmentLogs.filter((eq) => eq.projectId === (selectedProject?.id || selectedProjectId)),
    [equipmentLogs, selectedProject?.id, selectedProjectId]
  );
  const projectSafetyIncidents = useMemo(
    () => safetyIncidents.filter((inc) => inc.projectId === (selectedProject?.id || selectedProjectId)),
    [safetyIncidents, selectedProject?.id, selectedProjectId]
  );
  const projectSiteMaterials = useMemo(
    () => siteMaterials.filter((m) => m.projectId === (selectedProject?.id || selectedProjectId)),
    [siteMaterials, selectedProject?.id, selectedProjectId]
  );
  const projectRequisitions = useMemo(
    () => materialRequisitions.filter((r) => r.projectId === (selectedProject?.id || selectedProjectId)),
    [materialRequisitions, selectedProject?.id, selectedProjectId]
  );
  const projectDailyPayrolls = useMemo(
    () => dailyWorkerPayrolls.filter((w) => w.projectId === (selectedProject?.id || selectedProjectId)),
    [dailyWorkerPayrolls, selectedProject?.id, selectedProjectId]
  );

  useEffect(() => {
    if (projectSiteMaterials.length === 0 && projectEquipmentLogs.length === 0 && projectRequisitions.length === 0) return;
    registerScanLookupEntries([
      ...projectSiteMaterials.map((m) => ({
        keys: [m.id, m.name],
        hit: {
          kind: 'product' as const,
          entityType: 'site_material',
          id: m.id,
          vertical: 'construction_contractor',
          label: m.name,
          subtitle: `${m.stockQuantity} ${m.unit}`,
          tokenValue: `ATRIUM:MAT:${m.id}`,
        },
      })),
      ...projectEquipmentLogs.map((eq) => ({
        keys: [eq.matriculeNumber, eq.id, eq.equipmentName],
        hit: {
          kind: 'vehicle' as const,
          entityType: 'site_equipment',
          id: eq.id,
          vertical: 'construction_contractor',
          label: `${eq.equipmentName} (${eq.matriculeNumber || eq.id})`,
          subtitle: `${eq.operatingHours}h · ${eq.fuelAddedLiters}L`,
          tokenValue: eq.matriculeNumber || eq.id,
        },
      })),
      ...projectRequisitions.map((r) => ({
        keys: [r.reqNumber, r.id],
        hit: {
          kind: 'document' as const,
          entityType: 'material_req',
          id: r.id,
          vertical: 'construction_contractor',
          label: `${r.reqNumber} · ${r.materialName}`,
          subtitle: `${r.qtyRequested} ${r.unit} · ${r.status}`,
          tokenValue: r.reqNumber,
        },
      })),
    ]);
  }, [projectSiteMaterials, projectEquipmentLogs, projectRequisitions]);

  useEffect(() => {
    return subscribeScanBus((event) => {
      const clean = event.raw.trim().toLowerCase();
      const matMatch = projectSiteMaterials.find(
        (m) =>
          (event.lookupHit?.entityType === 'site_material' && m.id === event.lookupHit.id) ||
          m.id.toLowerCase() === clean ||
          event.raw === `ATRIUM:MAT:${m.id}`
      );
      if (matMatch) {
        setActiveSection('materials');
        showToast({
          type: 'success',
          title: matMatch.name,
          message: `${matMatch.stockQuantity} ${matMatch.unit}`,
        });
        return true;
      }
      const eqMatch = projectEquipmentLogs.find(
        (eq) =>
          (event.lookupHit?.entityType === 'site_equipment' && eq.id === event.lookupHit.id) ||
          (eq.matriculeNumber && eq.matriculeNumber.toLowerCase() === clean) ||
          eq.id.toLowerCase() === clean
      );
      if (eqMatch) {
        setActiveSection('equipment');
        setFuelAuditLog(eqMatch);
        return true;
      }
      return false;
    });
  }, [projectSiteMaterials, projectEquipmentLogs]);

  const avgHeadcount =
    projectLogs.length > 0
      ? Math.round(
          projectLogs.reduce((acc, l) => acc + l.headcountWorkers, 0) / projectLogs.length
        )
      : 0;

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    projectLogs.forEach((l) => {
      const b = resolveRecordBranch(l, branchesById, currentBranch, language);
      const key = b.id || b.name;
      map.set(key, (map.get(key) || 0) + 1);
    });
    return map;
  }, [projectLogs, branchesById, currentBranch, language]);

  const branchOptions = useMemo(() => {
    const opts: Array<{ value: string; label: string; count: number }> = [
      { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: projectLogs.length },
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
        count: branchCounts.get(currentBranch.id) || projectLogs.length,
      });
    }
    return opts;
  }, [branches, branchCounts, currentBranch, projectLogs.length, isAr, isEn]);

  const filteredLogs = useMemo(() => {
    return projectLogs.filter((log) => {
      if (weatherFilter !== 'All') {
        const isSunny = log.weather.toLowerCase().includes('ensoleill');
        if (weatherFilter === 'Sunny' && !isSunny) return false;
        if (weatherFilter === 'Adverse' && isSunny) return false;
      }
      if (complianceFilter === 'stoppage' && !log.hasWorkStoppage && !log.cacobatphNoticeFiled) return false;
      if (complianceFilter === 'ctc' && !log.ctcVisit && !log.isSignedByBet) return false;
      if (branchFilter !== 'All') {
        const b = resolveRecordBranch(log, branchesById, currentBranch, language);
        if (b.id !== branchFilter && b.name !== branchFilter) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (
          !log.tasksAccomplished.toLowerCase().includes(q) &&
          !log.date.includes(q) &&
          !log.weather.toLowerCase().includes(q) &&
          !log.supervisorSignature.toLowerCase().includes(q) &&
          !(log.incidentsSafety || '').toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [projectLogs, weatherFilter, complianceFilter, branchFilter, searchQuery, branchesById, currentBranch, language]);

  const handleTogglePinLog = useCallback(
    (id: string) => {
      setPinnedLogIds((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
      showToast(isAr ? 'تم تحديث التثبيت' : 'Épinglage mis à jour', 'info');
    },
    [isAr]
  );

  const handleTogglePinEquipment = useCallback(
    (id: string) => {
      setPinnedEquipmentIds((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
      showToast(isAr ? 'تم تحديث التثبيت' : 'Épinglage engin mis à jour', 'info');
    },
    [isAr]
  );

  const sortedLogs = useMemo(() => {
    const list = [...filteredLogs];
    list.sort((a, b) => {
      const aPinned = pinnedLogIds.has(a.id);
      const bPinned = pinnedLogIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;
      if (sortBy === 'date') {
        const cmp = a.date.localeCompare(b.date);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortBy === 'headcount') {
        const cmp = (a.headcountWorkers || 0) - (b.headcountWorkers || 0);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortBy === 'branch') {
        const ba = resolveRecordBranch(a, branchesById, currentBranch, language).name;
        const bb = resolveRecordBranch(b, branchesById, currentBranch, language).name;
        const cmp = ba.localeCompare(bb);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      return 0;
    });
    return list;
  }, [filteredLogs, pinnedLogIds, sortBy, sortDir, branchesById, currentBranch, language]);

  const eqAnomalyFlags = useMemo(() => {
    const map = new Map<string, boolean>();
    projectEquipmentLogs.forEach((log) => {
      const anomaly = calculateFuelConsumptionAnomaly(
        log.operatingHours,
        log.fuelAddedLiters,
        log.theoreticalHourlyBurnRate
      );
      map.set(log.id, anomaly.isAnomaly);
    });
    return map;
  }, [projectEquipmentLogs]);

  const sortedEquipmentLogs = useMemo(() => {
    const q = eqSearchQuery.trim().toLowerCase();
    const list = projectEquipmentLogs.filter((log) => {
      const isAnomaly = eqAnomalyFlags.get(log.id) ?? false;
      if (eqStatusFilter === 'Compliant' && isAnomaly) return false;
      if (eqStatusFilter === 'Anomaly' && !isAnomaly) return false;
      if (eqCategoryFilter !== 'All' && (log.equipmentCategory || 'Other') !== eqCategoryFilter) return false;
      if (eqBranchFilter !== 'All') {
        const b = resolveRecordBranch(log, branchesById, currentBranch, language);
        if (b.id !== eqBranchFilter && b.name !== eqBranchFilter) return false;
      }
      if (!q) return true;
      return (
        log.equipmentName.toLowerCase().includes(q) ||
        log.matriculeNumber.toLowerCase().includes(q) ||
        log.operatorName.toLowerCase().includes(q) ||
        log.date.includes(q)
      );
    });
    list.sort((a, b) => {
      const aPinned = pinnedEquipmentIds.has(a.id);
      const bPinned = pinnedEquipmentIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;
      return b.date.localeCompare(a.date);
    });
    return list;
  }, [projectEquipmentLogs, eqAnomalyFlags, eqStatusFilter, eqCategoryFilter, eqBranchFilter, eqSearchQuery, pinnedEquipmentIds, branchesById, currentBranch, language]);

  const handleExportEquipment = useCallback(() => {
    const headers = ['Date', 'Engin', 'Matricule', 'Opérateur', 'Heures (h)', 'Gasoil (L)', 'Ratio Réel (L/h)', 'Norme (L/h)', 'Statut'];
    const rows = sortedEquipmentLogs.map((log) => {
      const anomaly = calculateFuelConsumptionAnomaly(
        log.operatingHours,
        log.fuelAddedLiters,
        log.theoreticalHourlyBurnRate
      );
      return [
        log.date,
        log.equipmentName,
        log.matriculeNumber,
        log.operatorName,
        log.operatingHours,
        log.fuelAddedLiters,
        anomaly.actualRateLph,
        log.theoreticalHourlyBurnRate,
        anomaly.isAnomaly ? `Surconsommation (+${anomaly.variancePercent}%)` : 'Conforme',
      ];
    });
    downloadCsvSafe(`parc_engins_gasoil_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    showToast(isAr ? 'تم تصدير سجل العتاد' : 'Export CSV parc engins généré', 'info');
  }, [sortedEquipmentLogs, isAr]);

  const activeLog = useMemo(() => {
    if (!selectedLog) return null;
    return projectLogs.find((l) => l.id === selectedLog.id) || selectedLog;
  }, [selectedLog, projectLogs]);

  const defaultProjectId = projects[0]?.id || '';
  const isCustomProject = Boolean(defaultProjectId && selectedProject && selectedProject.id !== defaultProjectId);

  const projectLogFilterOptions = useMemo(
    () =>
      projects.map((p) => ({
        value: p.id,
        label: p.projectCode,
        sublabel: p.projectName,
        count: dailyLogs.filter((l) => l.projectId === p.id).length,
      })),
    [projects, dailyLogs]
  );

  const projectEqFilterOptions = useMemo(
    () =>
      projects.map((p) => ({
        value: p.id,
        label: p.projectCode,
        sublabel: p.projectName,
        count: equipmentLogs.filter((eq) => eq.projectId === p.id).length,
      })),
    [projects, equipmentLogs]
  );

  const handleDeleteLog = useCallback(
    (log: ContractorDailyLog) => {
      if (!canEditLogs) return;
      deleteDailyLog(log.id);
      if (selectedLog?.id === log.id) setSelectedLog(null);
    },
    [canEditLogs, deleteDailyLog, selectedLog]
  );

  const handleCreateLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditLogs) return;
    if (!tasks.trim()) {
      showToast(
        isAr ? 'يرجى تدوين الأعمال المنجزة' : 'Veuillez saisir les tâches accomplies',
        'error'
      );
      return;
    }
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
    const newLog: ContractorDailyLog = {
      id: `log_${Date.now()}`,
      accountId: activeAccountId,
      businessId: currentBusiness?.id || currentBranch?.businessId || '',
      branchId: activeBranchId,
      staffId: currentUser?.id || '',
      projectId: selectedProject?.id || selectedProjectId,
      date,
      weather,
      headcountWorkers: totalHeadcount,
      equipmentOnSite: equipment
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      tasksAccomplished: tasks.trim(),
      incidentsSafety: incidents.trim(),
      supervisorSignature: signature.trim(),
      createdAt: new Date().toISOString(),
    };
    addDailyLog(newLog);
    setIsLogModalOpen(false);
    setTasks('');
  };

  const handleCreateConcretePour = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditConcrete) return;
    const volNum = parseFloat(pourVolume);
    const slumpNum = pourSlump.trim() === '' ? 0 : parseFloat(pourSlump);
    const cylNum = pourCylinders.trim() === '' ? 0 : parseInt(pourCylinders, 10);
    if (
      !pourElement.trim() ||
      isNaN(volNum) ||
      volNum <= 0 ||
      isNaN(slumpNum) ||
      slumpNum < 0 ||
      isNaN(cylNum) ||
      cylNum < 0
    ) {
      showToast(
        isAr
          ? 'يرجى إدخال العنصر المصبوب والحجم (م³)'
          : 'Veuillez renseigner l’élément structural et un volume valide (> 0 m³)',
        'error'
      );
      return;
    }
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
    const resolvedPourDate = pourDate || new Date().toISOString().split('T')[0];
    const s7 = parseFloat(pourStrength7D) || 0;
    const s28Parsed = parseFloat(pourStrength28D);
    const s28 = Number.isFinite(s28Parsed) && s28Parsed > 0 ? s28Parsed : undefined;
    const targetMpa =
      pourGrade === 'B25' ? 25 : pourGrade === 'B30' ? 30 : pourGrade === 'B35' ? 35 : 20;
    const validation = validateConcreteStrength(s7, targetMpa, 7);
    const eval28 = evaluateConcrete28DaySignoff({
      concreteGrade: pourGrade,
      strength28DaysMpa: s28,
    });
    const newPour = {
      id: `pour_${Date.now()}`,
      accountId: activeAccountId,
      businessId: currentBusiness?.id || currentBranch?.businessId || '',
      branchId: activeBranchId,
      staffId: currentUser?.id || '',
      projectId: selectedProject?.id || selectedProjectId,
      pourDate: resolvedPourDate,
      elementPoured: pourElement.trim(),
      supplierName: pourSupplier.trim(),
      deliverySlipNumber: pourSlip.trim(),
      volumePouredM3: volNum,
      concreteGrade: pourGrade,
      slumpCm: slumpNum,
      testCylindersTaken: cylNum,
      strength7DaysMpa: s7 > 0 ? s7 : undefined,
      strength28DaysMpa: s28,
      ctcClearanceObtained: s28 !== undefined ? eval28.canSignOffPour : validation.isConforming,
      signoffStatus: eval28.signoffStatus,
      status: eval28.alertLevel === 'CRITICAL' ? 'NonConforming' : eval28.canSignOffPour ? 'Passed28D' : validation.isConforming ? 'Passed7D' : 'NonConforming',
      createdAt: new Date().toISOString(),
    };
    addConcretePour(newPour as never);
    setIsConcreteModalOpen(false);
    setPourElement('');
    setPourSlip('');
    setPourVolume('');
    setPourSlump('');
    setPourCylinders('');
    setPourStrength7D('');
    setPourStrength28D('');
  };

  const handleOpenHseAudit = useCallback((log?: ContractorDailyLog) => {
    if (!canEditHse || !hasHseModule) return;
    if (log) {
      setHseZone(`${log.date} · ${selectedProject?.projectCode || 'Chantier'}`);
    }
    setIsHseModalOpen(true);
  }, [canEditHse, hasHseModule, selectedProject?.projectCode]);

  const handleCreateHseIncident = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditHse || !hasHseModule) return;
    if (!hseDescription.trim()) {
      showToast(isAr ? 'يرجى وصف الحادث أو الملاحظة' : 'Veuillez décrire le constat ou incident HSE', 'error');
      return;
    }
    if (!currentUser?.id) {
      showToast(isAr ? 'معرّف الموظف النشط مطلوب' : 'Acteur personnel actif requis', 'error');
      return;
    }
    addSafetyIncident({
      id: `hse_${Date.now()}`,
      accountId: selectedProject?.accountId || currentBranch?.accountId || account?.id || '',
      businessId: currentBusiness?.id || currentBranch?.businessId || 'biz_contractor',
      branchId: selectedProject?.branchId || currentBranch?.id || 'branch_contractor_main',
      staffId: currentUser.id,
      projectId: selectedProject?.id || selectedProjectId,
      incidentDate: new Date().toISOString().slice(0, 10),
      severity: hseSeverity,
      description: hseDescription.trim(),
      status: 'Open',
      injuryCount: hseSeverity === 'Major' || hseSeverity === 'Critical' ? 1 : 0,
      siteZone: hseZone.trim() || 'Chantier',
      reportedByName: currentUser?.fullName || 'Superviseur HSE',
      createdAt: new Date().toISOString(),
    });
    setHseDescription('');
    setIsHseModalOpen(false);
    setActiveSection('hse');
    showToast(isAr ? 'تم تسجيل محضر السلامة HSE' : 'Constat / Incident HSE enregistré', 'success');
  };

  const handleCreateRequisition = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditMaterials) return;
    const qty = parseFloat(reqQty);
    const unitCost = parseFloat(reqUnitCost) || 0;
    if (!reqMatName.trim() || !Number.isFinite(qty) || qty <= 0) {
      showToast(isAr ? 'يرجى إدخال المادة والكمية' : 'Veuillez saisir le matériau et la quantité demandée', 'error');
      return;
    }
    if (!currentUser?.id) {
      showToast(isAr ? 'معرّف الموظف النشط مطلوب' : 'Acteur personnel actif requis', 'error');
      return;
    }
    const todayIso = new Date().toISOString().split('T')[0];
    const matchedMat = projectSiteMaterials.find((m) => m.name.toLowerCase() === reqMatName.trim().toLowerCase());
    addMaterialRequisition({
      id: `req_${Date.now()}`,
      accountId: selectedProject?.accountId || currentBranch?.accountId || account?.id || '',
      businessId: currentBusiness?.id || currentBranch?.businessId || 'biz_contractor',
      branchId: selectedProject?.branchId || currentBranch?.id || 'branch_contractor_main',
      staffId: currentUser.id,
      projectId: selectedProject?.id || selectedProjectId,
      materialId: matchedMat?.id,
      reqNumber: allocateDocumentNumber('btp_req', todayIso, 'BSM').formattedNumber,
      materialName: reqMatName.trim(),
      unit: matchedMat?.unit || 'Tonne',
      qtyRequested: qty,
      qtyDelivered: 0,
      unitCostDzd: unitCost,
      requestedBy: currentUser?.fullName || 'Chef Chantier',
      status: 'Requested',
      createdAt: new Date().toISOString(),
    });
    showToast(isAr ? 'تم إنشاء طلب تزويد المواد' : 'Bon de sortie / réquisition matériaux créé', 'success');
  };

  const handleCreateDailyPayroll = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreatePayroll || !hasCacobatphModule) return;
    const days = parseFloat(payrollDays) || 1;
    const rate = parseFloat(payrollRate) || 0;
    if (!payrollWorkerName.trim() || days <= 0 || rate <= 0) {
      showToast(isAr ? 'يرجى إدخال اسم العامل والأجر اليومي' : 'Veuillez saisir le nom de l’ouvrier et le tarif journalier', 'error');
      return;
    }
    if (!currentUser?.id) {
      showToast(isAr ? 'معرّف الموظف النشط مطلوب' : 'Acteur personnel actif requis', 'error');
      return;
    }
    const calc = computeDailyWorkerPayrollLine({ daysWorked: days, dailyRateDzd: rate, overtimeHours: 0 });
    addDailyWorkerPayroll({
      id: `dw_${Date.now()}`,
      accountId: selectedProject?.accountId || currentBranch?.accountId || account?.id || '',
      businessId: currentBusiness?.id || currentBranch?.businessId || 'biz_contractor',
      branchId: selectedProject?.branchId || currentBranch?.id || 'branch_contractor_main',
      staffId: currentUser.id,
      projectId: selectedProject?.id || selectedProjectId,
      workDate: new Date().toISOString().slice(0, 10),
      workerName: payrollWorkerName.trim(),
      tradeRole: payrollRole,
      daysWorked: days,
      overtimeHours: 0,
      dailyRateDzd: rate,
      totalGrossDzd: calc.totalGrossDzd,
      cacobatphDeclared: true,
      paidStatus: 'Pending',
      createdAt: new Date().toISOString(),
    });
    setPayrollWorkerName('');
    showToast(isAr ? 'تم تسجيل أجر العامل اليومي' : 'Pointage paie journalière enregistré', 'success');
  };

  const handleUpdateConcrete28dMpa = useCallback(
    (pour: (typeof projectConcretePours)[number], rawValue: string, targetMpa: number) => {
      if (!canEditConcrete) return;
      const val = parseFloat(rawValue);
      if (!Number.isFinite(val) || val <= 0) {
        showToast('Saisir une résistance 28j valide (MPa)', 'error');
        return;
      }
      const ev = evaluateConcrete28DaySignoff({ concreteGrade: pour.concreteGrade, strength28DaysMpa: val });
      updateConcretePour({
        ...pour,
        strength28DaysMpa: val,
        signoffStatus: ev.signoffStatus,
        ctcClearanceObtained: ev.canSignOffPour,
        status: ev.canSignOffPour ? 'Passed28D' : 'NonConforming',
      });
      if (!ev.canSignOffPour) {
        showToast(ev.message, 'error');
      } else {
        showToast(`Écrasement 28j validé (${val} MPa ≥ ${targetMpa} MPa)`, 'success');
      }
    },
    [canEditConcrete, updateConcretePour]
  );

  const handleCreateEquipmentLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditLogs) return;
    const h = parseFloat(eqHours);
    const liters = eqFuelLiters.trim() === '' ? 0 : parseFloat(eqFuelLiters);
    const theoreticalRate = eqTheoreticalBurnRate.trim() === '' ? 0 : parseFloat(eqTheoreticalBurnRate);
    if (
      !eqName.trim() ||
      isNaN(h) ||
      h <= 0 ||
      isNaN(liters) ||
      liters < 0 ||
      isNaN(theoreticalRate) ||
      theoreticalRate < 0
    ) {
      showToast(
        isAr
          ? 'يرجى إدخال اسم الآلية وعدد الساعات بشكل صحيح'
          : 'Veuillez renseigner la désignation de l’engin et les heures compteur (> 0)',
        'error'
      );
      return;
    }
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
    const anomaly = calculateFuelConsumptionAnomaly(h, liters, theoreticalRate);
    const newLog = {
      id: `eq_log_${Date.now()}`,
      accountId: activeAccountId,
      businessId: currentBusiness?.id || currentBranch?.businessId || '',
      branchId: activeBranchId,
      staffId: currentUser?.id || '',
      projectId: selectedProject?.id || selectedProjectId,
      equipmentName: eqName.trim(),
      equipmentCategory: eqCategory,
      matriculeNumber: eqMatricule.trim(),
      operatingHours: h,
      fuelAddedLiters: liters,
      theoreticalHourlyBurnRate: theoreticalRate,
      actualHourlyBurnRate: anomaly.actualRateLph,
      hasOverconsumptionAlert: anomaly.isAnomaly,
      date: new Date().toISOString().split('T')[0],
      operatorName: eqOperator.trim(),
      createdAt: new Date().toISOString(),
    };
    addEquipmentLog(newLog as never);
    setIsEquipmentModalOpen(false);
    setEqHours('');
    setEqFuelLiters('');
  };

  const handleExportLogs = useCallback(() => {
    const headers = ['Date', 'Météo', 'Agence', 'Effectif', 'Travaux Accomplis', 'Superviseur'];
    const rows = sortedLogs.map((l) => {
      const b = resolveRecordBranch(l, branchesById, currentBranch, language);
      return [l.date, l.weather, b.name, l.headcountWorkers, l.tasksAccomplished, l.supervisorSignature];
    });
    downloadCsvSafe(
      `journaux_chantier_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
    showToast(isAr ? 'تم تصدير التقارير اليومية' : 'Export CSV des journaux généré', 'info');
  }, [sortedLogs, branchesById, currentBranch, language, isAr]);

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (isCustomProject) count += 1;
    if (complianceFilter !== 'All') count += 1;
    if (branchFilter !== 'All') count += 1;
    return count;
  }, [isCustomProject, complianceFilter, branchFilter]);

  const activeChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (isCustomProject && selectedProject) {
      chips.push({
        key: 'project',
        label: selectedProject.projectCode,
        onRemove: () => setSelectedProjectId(defaultProjectId),
      });
    }
    if (complianceFilter !== 'All') {
      chips.push({
        key: 'compliance',
        label: complianceFilter === 'stoppage'
          ? isAr ? 'توقف / CACOBATPH' : isEn ? 'Stoppage' : 'Arrêt / Intempéries'
          : isAr ? 'مراقبة CTC / BET' : isEn ? 'CTC / BET Signed' : 'Visite CTC / BET',
        onRemove: () => setComplianceFilter('All'),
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
  }, [isCustomProject, selectedProject, defaultProjectId, setSelectedProjectId, complianceFilter, branchFilter, branchOptions, isAr, isEn]);

  const resetAllFilters = useCallback(() => {
    setSearchQuery('');
    setWeatherFilter('All');
    setComplianceFilter('All');
    setBranchFilter('All');
    if (defaultProjectId) setSelectedProjectId(defaultProjectId);
  }, [defaultProjectId, setSelectedProjectId]);

  const filterSections = useMemo<KineticFilterSection[]>(
    () => [
      ...(projectLogFilterOptions.length > 0
        ? [
            {
              id: 'project',
              kind: 'tiles' as const,
              label: isAr ? 'المشروع / الورشة' : isEn ? 'Project' : 'Chantier / Marché',
              value: selectedProject?.id || selectedProjectId,
              onChange: setSelectedProjectId,
              resetValue: defaultProjectId,
              resetLabel: projects[0]?.projectCode,
              options: projectLogFilterOptions,
            },
          ]
        : []),
      {
        id: 'compliance',
        kind: 'segmented',
        label: isAr ? 'المراقبة والتوقف' : isEn ? 'Compliance & Stoppage' : 'Contrôle CTC & Arrêts',
        value: complianceFilter,
        onChange: setComplianceFilter,
        options: [
          { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: projectLogs.length },
          {
            value: 'ctc',
            label: isAr ? 'تأشيرة CTC/BET' : isEn ? 'CTC / BET' : 'CTC / Signé BET',
            count: projectLogs.filter((l) => l.ctcVisit || l.isSignedByBet).length,
          },
          {
            value: 'stoppage',
            label: isAr ? 'توقف الورشة' : isEn ? 'Stoppages' : 'Arrêt / CACOBATPH',
            count: projectLogs.filter((l) => l.hasWorkStoppage || l.cacobatphNoticeFiled).length,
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
    [projectLogFilterOptions, projects, isAr, isEn, selectedProject?.id, selectedProjectId, setSelectedProjectId, defaultProjectId, complianceFilter, branchFilter, projectLogs, branchOptions]
  );

  const eqCompliantCount = useMemo(
    () => projectEquipmentLogs.filter((l) => !(eqAnomalyFlags.get(l.id) ?? false)).length,
    [projectEquipmentLogs, eqAnomalyFlags]
  );
  const eqAnomalyCount = useMemo(
    () => projectEquipmentLogs.filter((l) => eqAnomalyFlags.get(l.id) ?? false).length,
    [projectEquipmentLogs, eqAnomalyFlags]
  );

  const eqCategoryOptions = useMemo(() => {
    const labels: Record<string, string> = {
      Excavator: isAr ? 'حفارة' : 'Pelle hydraulique',
      TowerCrane: isAr ? 'رافعة برجية' : 'Grue à tour',
      BackhoeLoader: isAr ? 'جرافة' : 'Rétrochargeuse',
      DumpTruck: isAr ? 'شاحنة قلاب' : 'Camion benne',
      Generator: isAr ? 'مولد كهربائي' : 'Groupe électrogène',
    };
    const counts = new Map<string, number>();
    projectEquipmentLogs.forEach((l) => {
      const cat = l.equipmentCategory || 'Other';
      counts.set(cat, (counts.get(cat) || 0) + 1);
    });
    return [
      { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: projectEquipmentLogs.length },
      ...Array.from(counts.entries()).map(([cat, count]) => ({
        value: cat,
        label: labels[cat] || cat,
        count,
      })),
    ];
  }, [projectEquipmentLogs, isAr, isEn]);

  const eqBranchOptions = useMemo(() => {
    const counts = new Map<string, number>();
    projectEquipmentLogs.forEach((l) => {
      const b = resolveRecordBranch(l, branchesById, currentBranch, language);
      const key = b.id || b.name;
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    const opts: Array<{ value: string; label: string; count: number }> = [
      { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: projectEquipmentLogs.length },
    ];
    const seen = new Set<string>();
    branches.forEach((b) => {
      if (!seen.has(b.id)) {
        seen.add(b.id);
        opts.push({ value: b.id, label: b.name, count: counts.get(b.id) || 0 });
      }
    });
    if (seen.size === 0 && currentBranch) {
      opts.push({
        value: currentBranch.id,
        label: currentBranch.name,
        count: counts.get(currentBranch.id) || projectEquipmentLogs.length,
      });
    }
    return opts;
  }, [projectEquipmentLogs, branchesById, currentBranch, language, branches, isAr, isEn]);

  const eqActiveFiltersCount = useMemo(() => {
    let count = 0;
    if (isCustomProject) count += 1;
    if (eqCategoryFilter !== 'All') count += 1;
    if (eqBranchFilter !== 'All') count += 1;
    return count;
  }, [isCustomProject, eqCategoryFilter, eqBranchFilter]);

  const eqActiveChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (isCustomProject && selectedProject) {
      chips.push({
        key: 'project',
        label: selectedProject.projectCode,
        onRemove: () => setSelectedProjectId(defaultProjectId),
      });
    }
    if (eqCategoryFilter !== 'All') {
      const opt = eqCategoryOptions.find((o) => o.value === eqCategoryFilter);
      chips.push({
        key: 'category',
        label: opt?.label || eqCategoryFilter,
        onRemove: () => setEqCategoryFilter('All'),
      });
    }
    if (eqBranchFilter !== 'All') {
      const opt = eqBranchOptions.find((o) => o.value === eqBranchFilter);
      chips.push({
        key: 'branch',
        label: opt?.label || eqBranchFilter,
        onRemove: () => setEqBranchFilter('All'),
      });
    }
    return chips;
  }, [isCustomProject, selectedProject, defaultProjectId, setSelectedProjectId, eqCategoryFilter, eqCategoryOptions, eqBranchFilter, eqBranchOptions]);

  const resetEqFilters = useCallback(() => {
    setEqSearchQuery('');
    setEqStatusFilter('All');
    setEqCategoryFilter('All');
    setEqBranchFilter('All');
    if (defaultProjectId) setSelectedProjectId(defaultProjectId);
  }, [defaultProjectId, setSelectedProjectId]);

  const eqFilterSections = useMemo<KineticFilterSection[]>(
    () => [
      ...(projectEqFilterOptions.length > 0
        ? [
            {
              id: 'project',
              kind: 'tiles' as const,
              label: isAr ? 'المشروع / الورشة' : isEn ? 'Project' : 'Chantier / Marché',
              value: selectedProject?.id || selectedProjectId,
              onChange: setSelectedProjectId,
              resetValue: defaultProjectId,
              resetLabel: projects[0]?.projectCode,
              options: projectEqFilterOptions,
            },
          ]
        : []),
      {
        id: 'eqCategory',
        kind: 'tiles',
        label: isAr ? 'فئة الآلية' : isEn ? 'Equipment Category' : 'Catégorie d’engin',
        value: eqCategoryFilter,
        onChange: setEqCategoryFilter,
        options: eqCategoryOptions,
      },
      {
        id: 'eqBranch',
        kind: 'tiles',
        label: isAr ? 'الفرع / المديرية' : isEn ? 'Branch' : 'Agence / Direction',
        value: eqBranchFilter,
        onChange: setEqBranchFilter,
        options: eqBranchOptions,
      },
    ],
    [projectEqFilterOptions, projects, isAr, isEn, selectedProject?.id, selectedProjectId, setSelectedProjectId, defaultProjectId, eqCategoryFilter, eqCategoryOptions, eqBranchFilter, eqBranchOptions]
  );

  const getRowMeta = useCallback(
    (log: ContractorDailyLog): Partial<KineticRowData> => {
      const isSunny = log.weather.toLowerCase().includes('ensoleill');
      const br = resolveRecordBranch(log, branchesById, currentBranch, language);
      return {
        title: log.date,
        subline: `${log.headcountWorkers} ${isAr ? 'عمال' : 'ouvriers'} · ${log.supervisorSignature || 'Chef chantier'}`,
        categoryLabel: log.weather,
        statusLabel: isSunny ? (isAr ? 'مشمس' : 'Ensoleillé') : (isAr ? 'تقلبات' : 'Intempéries'),
        statusVariant: isSunny ? 'active' : 'warning',
        metricPrimary: `${log.headcountWorkers} ${isAr ? 'عامل' : 'ouvr.'}`,
        metricSecondary: log.equipmentOnSite?.length ? `${log.equipmentOnSite.length} engins` : br.name,
        branchName: br.name,
        branchCode: br.code,
        isPinned: pinnedLogIds.has(log.id),
        detailCol1: {
          heading: isAr ? 'التاريخ والطقس' : isEn ? 'Date & Weather' : 'Date & Météo',
          primaryText: log.date,
          secondaryText: log.weather,
          tertiaryText: br.name,
        },
        detailCol2: {
          heading: isAr ? 'الطاقم والمعدات' : isEn ? 'Crew & Equipment' : 'Effectif & Engins',
          primaryText: `${log.headcountWorkers} ${isAr ? 'عامل' : 'ouvriers'}`,
          secondaryText: log.equipmentOnSite?.length ? `${log.equipmentOnSite.length} engins sur site` : 'Aucun engin listé',
        },
        detailCol3: {
          heading: isAr ? 'الإشراف والأشغال' : isEn ? 'Supervision & Works' : 'Visa & Travaux',
          primaryText: log.supervisorSignature || 'Chef chantier',
          secondaryText: log.tasksAccomplished || log.worksSummary || undefined,
        },
      };
    },
    [branchesById, currentBranch, language, isAr, isEn, pinnedLogIds]
  );

  const getFanActions = useCallback(
    (log: ContractorDailyLog): KineticRowFanAction[] => [
      {
        id: 'print',
        label: isAr ? 'طباعة' : 'PV',
        icon: <Printer size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => setPvLogToPrint(log),
      },
      ...(canEditHse && hasHseModule
        ? [
            {
              id: 'hse',
              label: 'HSE',
              icon: <ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => handleOpenHseAudit(log),
            },
          ]
        : []),
      {
        id: 'pin',
        label: pinnedLogIds.has(log.id) ? (isAr ? 'إلغاء التثبيت' : 'Détacher') : (isAr ? 'تثبيت' : 'Épingler'),
        icon: <Pin size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => handleTogglePinLog(log.id),
      },
    ],
    [isAr, canEditHse, hasHseModule, pinnedLogIds, handleTogglePinLog, handleOpenHseAudit]
  );

  const getDetailActions = useCallback(
    (log: ContractorDailyLog): KineticDetailAction[] => [
      {
        id: 'print',
        label: isAr ? 'طباعة PV' : 'Imprimer PV',
        icon: <Printer size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => setPvLogToPrint(log),
      },
      ...(canEditLogs
        ? [
            {
              id: 'duplicate',
              label: isAr ? 'تكرار' : 'Dupliquer',
              icon: <Copy size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => {
                const dup: ContractorDailyLog = {
                  ...log,
                  id: `log_${Date.now()}`,
                  date: new Date().toISOString().split('T')[0],
                  createdAt: new Date().toISOString(),
                };
                addDailyLog(dup);
              },
            },
          ]
        : []),
      {
        id: 'pin',
        label: pinnedLogIds.has(log.id) ? (isAr ? 'إلغاء التثبيت' : 'Détacher') : (isAr ? 'تثبيت' : 'Épingler'),
        icon: <Pin size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => handleTogglePinLog(log.id),
      },
    ],
    [isAr, canEditLogs, addDailyLog, pinnedLogIds, handleTogglePinLog]
  );

  const columns: ColumnDefinition<ContractorDailyLog>[] = useMemo(
    () => [
      {
        key: 'date',
        header: isAr ? 'التاريخ' : 'Date',
        width: '1.2*',
        sortable: true,
        renderCell: (log) => (
          <div className="flex items-center gap-2 tabular-nums font-semibold t-small text-[var(--ink)]">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Calendar size={20} strokeWidth={1.8} aria-hidden="true" /></span>
            <span>{log.date}</span>
          </div>
        ),
      },
      {
        key: 'weather',
        header: isAr ? 'الطقس' : 'Météo',
        width: '1.2*',
        renderCell: (log) => (
          <span className="px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 t-small font-semibold flex items-center gap-1 w-max">
            <Sun size={20} strokeWidth={1.8} aria-hidden="true" />
            {log.weather}
          </span>
        ),
      },
      {
        key: 'headcount',
        header: isAr ? 'العمالة' : 'Effectifs',
        width: '1.1*',
        sortable: true,
        renderCell: (log) => (
          <span className="px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 t-small font-semibold flex items-center gap-1 w-max">
            <Users size={20} strokeWidth={1.8} aria-hidden="true" />
            {log.headcountWorkers} ouvriers
          </span>
        ),
      },
      {
        key: 'tasks',
        header: isAr ? 'الأعمال المنجزة' : 'Travaux Accomplis',
        width: '2.4*',
        renderCell: (log) => (
          <p className="t-cap text-[var(--ink)] line-clamp-2 leading-relaxed">
            {log.tasksAccomplished}
          </p>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Agence',
        width: '1.3*',
        sortable: true,
        renderCell: (log) => {
          const b = resolveRecordBranch(log, branchesById, currentBranch, language);
          return (
            <div className="flex items-center gap-1 t-cap text-[var(--atr-ink-2)] truncate">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><MapPin size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
              <span className="truncate">{b.name}</span>
            </div>
          );
        },
      },
      {
        key: 'supervisor',
        header: isAr ? 'المشرف' : 'Validation HSE',
        width: '1.4*',
        renderCell: (log) => (
          <div className="flex items-center gap-2 t-cap text-[var(--atr-ink-2)]">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><CheckCircle2 size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
            <span className="truncate font-medium">{log.supervisorSignature}</span>
          </div>
        ),
      },
    ],
    [isAr, isEn, branchesById, currentBranch, language]
  );

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: dailyLogs.length > 0,
  });

  if (showSkeleton && (dailyLogs.length === 0 || networkMode === 'force_skeleton')) {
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
        viewMode="list"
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
        icon={<Calendar size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={isAr ? 'اليومية' : isEn ? 'Site Log' : 'Journal'}
        primaryAction={
          activeSection === 'logs' && canEditLogs
            ? {
                label: isAr ? 'محضر يومي جديد' : isEn ? 'New Daily Log' : 'Nouveau Rapport',
                onClick: () => setIsLogModalOpen(true),
                dataAction: 'add-daily-log-entry',
              }
            : activeSection === 'concrete' && canEditConcrete
            ? {
                label: isAr ? 'تسجيل صبة خرسانة' : isEn ? 'Log Concrete Pour' : 'Enregistrer Coulée',
                onClick: () => setIsConcreteModalOpen(true),
                dataAction: 'add-daily-log-entry',
              }
            : activeSection === 'equipment' && canEditLogs
            ? {
                label: isAr ? 'تسجيل ساعات ووقود' : isEn ? 'Log Equipment Hours' : 'Pointer Engin & Gasoil',
                onClick: () => setIsEquipmentModalOpen(true),
                dataAction: 'add-daily-log-entry',
              }
            : activeSection === 'hse' && canEditHse && hasHseModule
            ? {
                label: isAr ? 'حادثة / تدقيق HSE جديد' : isEn ? 'New HSE Incident' : 'Déclarer Incident HSE',
                onClick: () => setIsHseModalOpen(true),
                dataAction: 'add-hse-incident',
              }
            : activeSection === 'materials' && canEditMaterials
            ? {
                label: isAr ? 'طلب تموين BSM' : isEn ? 'New Requisition' : 'Nouvelle Réquisition',
                onClick: () => {
                  const el = document.getElementById('contractor-material-req-form');
                  el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  setTimeout(() => el?.querySelector<HTMLInputElement>('input')?.focus(), 80);
                },
                dataAction: 'add-material-req',
              }
            : activeSection === 'payroll' && canCreatePayroll && hasCacobatphModule
            ? {
                label: isAr ? 'تسجيل أجر يومي' : isEn ? 'Log Daily Pay' : 'Saisir Paie Journalier',
                onClick: () => {
                  const el = document.getElementById('contractor-payroll-form');
                  el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  setTimeout(() => el?.querySelector<HTMLInputElement>('input')?.focus(), 80);
                },
                dataAction: 'add-daily-payroll',
              }
            : undefined
        }
        secondaryActions={
          <Button
            type="button"
            tone="soft"
            size={36}
            leading={<QrCode size={16} strokeWidth={2} aria-hidden="true" />}
            onClick={() => setIsScannerOpen(true)}
          >
            {isAr ? 'مسح مادة / آلية' : isEn ? 'Scan Material / Eq' : 'Scanner Matériel / BSM'}
          </Button>
        }
      />

      <BeadTabs
        value={activeSection}
        onValueChange={(v) => setActiveSection(v as typeof activeSection)}
        onTransitionSettle={sectionTransition.notifySettled}
        aria-label={isAr ? 'أقسام متابعة الورشة' : 'Sections Suivi Chantier'}
        options={[
          {
            value: 'logs',
            icon: <Calendar size={16} strokeWidth={2} aria-hidden="true" />,
            label: isAr ? 'محاضر الورشة والحضور' : 'Journaux & Effectifs',
            count: projectLogs.length,
          },
          {
            value: 'concrete',
            icon: <Layers size={16} strokeWidth={2} aria-hidden="true" />,
            label: isAr ? 'صبات الخرسانة ومطابقة CTC' : 'Coulées Béton & CTC (28j)',
            count: projectConcretePours.length,
          },
          {
            value: 'equipment',
            icon: <Fuel size={16} strokeWidth={2} aria-hidden="true" />,
            label: isAr ? 'ساعات العتاد والوقود' : 'Parc Engins & Gasoil',
            count: projectEquipmentLogs.length,
          },
          ...(hasHseModule
            ? [
                {
                  value: 'hse',
                  icon: <ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />,
                  label: isAr ? 'حوادث السلامة HSE' : 'Incidents & Audits HSE',
                  count: projectSafetyIncidents.length,
                },
              ]
            : []),
          {
            value: 'materials',
            icon: <PackageCheck size={16} strokeWidth={2} aria-hidden="true" />,
            label: isAr ? 'مخزون المواد والطلبات' : 'Matériaux & Réquisitions',
            count: projectRequisitions.length,
          },
          ...(hasCacobatphModule
            ? [
                {
                  value: 'payroll',
                  icon: <HardHat size={16} strokeWidth={2} aria-hidden="true" />,
                  label: isAr ? 'العمال اليوميون' : 'Paie Journaliers',
                  count: projectDailyPayrolls.length,
                },
              ]
            : []),
        ]}
      />

      <TabTransitionPanel
        isSwitching={sectionTransition.isSwitching}
        revealKey={sectionTransition.revealKey}
        skeleton={
          <VerticalTabSkeleton
            preset={
              activeSection === 'concrete'
                ? 'collection_grid'
                : activeSection === 'materials'
                ? 'split_workspace'
                : activeSection === 'hse' || activeSection === 'payroll'
                ? 'form_cards'
                : 'collection_table'
            }
          />
        }
      >
        <div className="space-y-6">
          {(displaySection === 'logs' || displaySection === 'concrete' || displaySection === 'equipment') && (
            <ScreenKpiBanner
              heading={
                isAr
                  ? 'مؤشرات التواجد الميداني والأمان الفني'
                  : 'Pointages Météo, Béton & Effectifs Chantier'
              }
              language={language}
              primaryCard={{
                label: isAr ? 'التقارير اليومية الموقعة' : 'Rapports Journaliers Signés',
                badgeText: isAr ? 'محضر' : 'Journaux',
                count: projectLogs.length,
                tone: 'terracotta',
                isActive: displaySection === 'logs',
                onToggle: () => setActiveSection('logs'),
              }}
              secondaryCard={{
                label: isAr ? 'صبات الخرسانة المقبولة CTC' : 'Coulées Béton & CTC (CBA 93)',
                badgeText: isAr ? 'خرسانة' : 'Béton',
                count: projectConcretePours.length,
                tone: 'emerald',
                isActive: displaySection === 'concrete',
                onToggle: () => setActiveSection('concrete'),
              }}
              darkCard={{
                label: isAr ? 'العتاد والعمالة المتوسطة' : 'Engins & Effectif Moyen',
                badgeCount: avgHeadcount,
                badgeSuffix: ' ouvriers/j',
                valueCount: projectEquipmentLogs.length,
                valueSuffix: ' engins',
                caption:
                  projectEquipmentLogs.filter((eq) => eq.hasOverconsumptionAlert).length > 0
                    ? `${projectEquipmentLogs.filter((eq) => eq.hasOverconsumptionAlert).length} alerte(s) surconsommation gasoil`
                    : 'Ratios consommation conformes',
              }}
            />
          )}
      {displaySection === 'logs' && (
        <ScreenPod>
          <ScreenCollectionToolbar
            title={
              isAr ? 'محاضر الورشة اليومية' : 'Journaux & Attachements de Chantier'
            }
            liveRegionText={`${sortedLogs.length} ${isAr ? 'محضر' : 'rapports'}`}
            language={language}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder={
              isAr ? 'بحث بالتاريخ، المهام، المشرف...' : 'Rechercher par date, travaux, météo...'
            }
            statusOptions={[
              { value: 'All', label: isAr ? 'الكل' : 'Tous', count: projectLogs.length },
              {
                value: 'Sunny',
                label: isAr ? 'مشمس' : 'Ensoleillé',
                count: projectLogs.filter((l) => l.weather.toLowerCase().includes('ensoleill')).length,
              },
              {
                value: 'Adverse',
                label: isAr ? 'تقلبات' : 'Intempéries',
                count: projectLogs.filter((l) => !l.weather.toLowerCase().includes('ensoleill')).length,
              },
            ]}
            statusValue={weatherFilter}
            onStatusChange={setWeatherFilter}
            hasActiveAdvancedFilters={activeFiltersCount > 0}
            activeFiltersCount={activeFiltersCount}
            isFilterModalOpen={isFilterModalOpen}
            filterButtonRef={filterButtonRef}
            onToggleFilterModal={() => setIsFilterModalOpen((prev) => !prev)}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            onViewTransitionSettle={viewTransition.notifySettled}
            onExport={handleExportLogs}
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
          <UniversalDataCollection<ContractorDailyLog>
            hideToolbar
            items={sortedLogs}
            keyExtractor={(log) => log.id}
            viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
            defaultViewMode={displayViewMode}
            columns={columns}
            sortBy={sortBy}
            sortDirection={sortDir}
            onSortChange={(k, d) => {
              setSortBy(k);
              setSortDir(d);
            }}
            selectedIds={canEditLogs ? selectedIds : undefined}
            onSelectionChange={canEditLogs ? setSelectedIds : undefined}
            onDelete={canEditLogs ? handleDeleteLog : undefined}
            onBulkDelete={
              canEditLogs
                ? (ids) => {
                    const targets = sortedLogs.filter((l) => ids.has(l.id));
                    if (targets.length === 0) return;
                    runUndoBatch(
                      {
                        operationType: 'bulk',
                        vertical: 'construction_contractor',
                        affectedCount: targets.length,
                        summary: pickLocalizedText(language, {
                          fr: `${targets.length} journal(aux) supprimé(s)`,
                          en: `${targets.length} daily log(s) deleted`,
                          ar: `تم حذف ${targets.length} تقارير يومية`,
                        }),
                      },
                      () => {
                        targets.forEach((l) => deleteDailyLog(l.id));
                        setSelectedIds(new Set());
                      }
                    );
                  }
                : undefined
            }
            isPinned={(log) => pinnedLogIds.has(log.id)}
            onTogglePin={(log) => handleTogglePinLog(log.id)}
            openItemId={activeLog?.id || null}
            onItemClick={(log, el) => {
              if (el) setDrawerOpenerEl(el);
              setSelectedLog(log);
              setInspectorTab('fiche');
            }}
            onViewDetails={(log, el) => {
              if (el) setDrawerOpenerEl(el);
              setSelectedLog(log);
              setInspectorTab('fiche');
            }}
            getRowMeta={getRowMeta}
            getFanActions={getFanActions}
            getDetailActions={getDetailActions}
            customActions={(log) => [
              {
                id: 'print',
                label: isAr ? 'طباعة PV' : 'Imprimer PV',
                icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => setPvLogToPrint(log),
              },
              ...(canEditHse && hasHseModule
                ? [
                    {
                      id: 'hse',
                      label: isAr ? 'تأكيد السلامة' : 'Audit HSE',
                      icon: <ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => handleOpenHseAudit(log),
                    },
                  ]
                : []),
              ...(canEditLogs
                ? [
                    {
                      id: 'duplicate',
                      label: isAr ? 'تكرار المحضر' : 'Dupliquer Log',
                      icon: <Copy size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => {
                        const dup: ContractorDailyLog = {
                          ...log,
                          id: `log_${Date.now()}`,
                          date: new Date().toISOString().split('T')[0],
                          createdAt: new Date().toISOString(),
                        };
                        addDailyLog(dup);
                      },
                    },
                  ]
                : []),
            ]}
            emptyTitle={isAr ? 'لا توجد تقارير يومية' : 'Aucun journal de chantier'}
            emptyDescription={isAr ? 'سجل أول تقرير يومي للورشة' : 'Créez votre premier rapport journalier'}
            primaryActionLabel={canEditLogs ? (isAr ? 'محضر يومي جديد' : 'Nouveau Rapport') : undefined}
            onAddFirstItem={canEditLogs ? () => setIsLogModalOpen(true) : undefined}
            onResetFilters={resetAllFilters}
            hasActiveFilters={searchQuery.length > 0 || activeFiltersCount > 0}
          />
      </TabTransitionPanel>
        </ScreenPod>
      )}

      {displaySection === 'concrete' && (
        <div
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--pod)] p-3 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="t-label font-semibold text-[var(--ink)]">
              {isAr
                ? 'سجل صبات الخرسانة ومطابقة المخابر المعتمدة CTC'
                : 'Contrôle des Bétons & Écrasement d’Éprouvettes (CBA 93 / CTC)'}
            </h2>
            {canEditConcrete && (
              <AtriumButton
                variant="primary"
                onClick={() => setIsConcreteModalOpen(true)}
                icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
              >
                {isAr ? 'صبة خرسانة جديدة' : 'Nouvelle Coulée'}
              </AtriumButton>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {projectConcretePours.map((pour) => {
              const targetMpa =
                pour.concreteGrade === 'B25'
                  ? 25
                  : pour.concreteGrade === 'B30'
                  ? 30
                  : pour.concreteGrade === 'B35'
                  ? 35
                  : 20;
              const val7 = pour.strength7DaysMpa
                ? validateConcreteStrength(pour.strength7DaysMpa, targetMpa, 7)
                : null;
              const eval28 = evaluateConcrete28DaySignoff({
                concreteGrade: pour.concreteGrade,
                strength28DaysMpa: pour.strength28DaysMpa,
              });
              const isCritical28 = eval28.alertLevel === 'CRITICAL';
              const isLockedFromDeshoring =
                (val7 && !val7.isConforming) || isCritical28;
              const draft28 = strength28Inputs[pour.id] ?? (pour.strength28DaysMpa ? String(pour.strength28DaysMpa) : '');
              return (
                <div
                  key={pour.id}
                  data-sq="card"
                  data-sq-border="solid"
                  className="bg-[var(--card)] p-4 flex flex-col justify-between space-y-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="tabular-nums t-small font-semibold text-[var(--ink)] flex items-center gap-2">
                        <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Calendar size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                        {pour.pourDate}
                      </span>
                      <span className="px-2 py-1 rounded-full t-small font-semibold bg-[var(--pri)]/15 text-[var(--brand-text)]">
                        {pour.concreteGrade} · {pour.signoffStatus || 'Pending'}
                      </span>
                    </div>
                    <h3 className="font-semibold t-label text-[var(--ink)] leading-tight">
                      {pour.elementPoured}
                    </h3>
                    <p className="t-cap text-[var(--muted)]">
                      {pour.supplierName} · BL:{' '}
                      <span className="tabular-nums font-semibold">{pour.deliverySlipNumber}</span>
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-2 py-2 border-y border-[var(--atr-divider)] text-center">
                    <div>
                      <span className="t-cap text-[var(--muted)] block">Volume</span>
                      <span className="t-small font-semibold tabular-nums text-[var(--ink)]">{pour.volumePouredM3} m³</span>
                    </div>
                    <div>
                      <span className="t-cap text-[var(--muted)] block">Slump</span>
                      <span className="t-small font-semibold tabular-nums text-[var(--ink)]">{pour.slumpCm} cm</span>
                    </div>
                    <div>
                      <span className="t-cap text-[var(--muted)] block">Éprouvettes</span>
                      <span className="t-small font-semibold tabular-nums text-[var(--ink)]">{pour.testCylindersTaken} cyl.</span>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between t-cap">
                      <span className="text-[var(--muted)]">Résistance 7j / 28j:</span>
                      <span className="tabular-nums font-semibold text-[var(--ink)]">
                        {pour.strength7DaysMpa ? `${pour.strength7DaysMpa}` : '—'} / {pour.strength28DaysMpa ? `${pour.strength28DaysMpa}` : '—'} MPa
                      </span>
                    </div>
                    <div className="flex items-center justify-between t-cap">
                      <span className="text-[var(--muted)]">Cible f_c28 requise:</span>
                      <span className="tabular-nums font-semibold text-[var(--atr-ink-2)]">
                        {targetMpa} MPa
                      </span>
                    </div>
                    {canEditConcrete && (
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="number"
                          step="0.1"
                          placeholder="MPa 28j"
                          value={draft28}
                          onChange={(e) => setStrength28Inputs((prev) => ({ ...prev, [pour.id]: e.target.value }))}
                          className="w-24 px-2 py-1 text-xs rounded-lg border border-black/15 dark:border-white/15 bg-transparent text-[var(--ink)] tabular-nums"
                        />
                        <Button
                          size={28}
                          tone="soft"
                          onClick={() => handleUpdateConcrete28dMpa(pour, draft28, targetMpa)}
                        >
                          MàJ 28j
                        </Button>
                        <Button
                          size={28}
                          tone="accent"
                          disabled={!eval28.canSignOffPour || pour.signoffStatus === 'SignedOff'}
                          onClick={() => {
                            if (!canEditConcrete || !eval28.canSignOffPour) return;
                            signoffConcretePour({
                              ...pour,
                              ctcClearanceObtained: true,
                              signoffStatus: 'SignedOff',
                              signedBy: currentUser?.fullName || 'Ingénieur CTC',
                              signedAt: new Date().toISOString(),
                              status: 'Passed28D',
                            });
                            showToast('Lot béton signé & validé CTC', 'success');
                          }}
                        >
                          {pour.signoffStatus === 'SignedOff' ? 'Signé CTC' : 'Signer Lot'}
                        </Button>
                      </div>
                    )}
                  </div>
                  {isCritical28 ? (
                    <div
                      data-sq="ctl"
                      data-sq-border="solid"
                      style={{ '--sq-stroke': 'rgba(225, 29, 72, 0.45)' } as React.CSSProperties}
                      className="p-3 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 space-y-1"
                    >
                      <div className="flex items-center gap-2 font-semibold t-small">
                        <span className="inline-flex items-center justify-center shrink-0 text-[var(--danger-fg)]"><AlertOctagon size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
                        <span>CRITICAL: Échec 28j — Signature bloquée</span>
                      </div>
                      <p className="t-cap leading-tight">{eval28.message}</p>
                    </div>
                  ) : isLockedFromDeshoring ? (
                    <div
                      data-sq="ctl"
                      data-sq-border="solid"
                      style={{ '--sq-stroke': 'rgba(245, 158, 11, 0.35)' } as React.CSSProperties}
                      className="p-3 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 space-y-1"
                    >
                      <div className="flex items-center gap-2 font-semibold t-small">
                        <span className="inline-flex items-center justify-center shrink-0 text-[var(--warn-fg)]"><AlertOctagon size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
                        <span>Alerte CTC : Lockout Décoffrage</span>
                      </div>
                      <p className="t-cap leading-tight">
                        {val7?.requiredAction ||
                          'Maintien des étais obligatoire jusqu au contrôle 28 jours.'}
                      </p>
                    </div>
                  ) : (
                    <div
                      data-sq="ctl"
                      data-sq-border="solid"
                      style={{ '--sq-stroke': 'rgba(16, 185, 129, 0.35)' } as React.CSSProperties}
                      className="p-2 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 flex items-center gap-2 t-small font-semibold"
                    >
                      <CheckCircle2 size={16} strokeWidth={2.2} data-icon-role="status-check" aria-hidden="true" className="shrink-0" />
                      <span>{pour.signoffStatus === 'SignedOff' ? 'Signé CTC 28j · Conforme' : eval28.alertLevel === 'OK' ? 'Prêt pour signature CTC 28j' : 'Conforme 7j · En attente 28j'}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {hasHseModule && displaySection === 'hse' && (
        <ScreenPod>
          <div className="p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="t-label font-semibold text-[var(--ink)]">
                {isAr ? 'سجل حوادث السلامة والتفتيش HSE' : 'Registre Incidents & Audits Sécurité HSE'}
              </h2>
              {canEditHse && (
                <AtriumButton variant="primary" size="sm" onClick={() => setIsHseModalOpen(true)} icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}>
                  {isAr ? 'تصريح حادث HSE' : 'Déclarer Incident / Audit HSE'}
                </AtriumButton>
              )}
            </div>
            <div className="space-y-2">
              {projectSafetyIncidents.map((inc) => (
                <div key={inc.id} data-sq="card" data-sq-border="solid" className="p-3 bg-[var(--card)] flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold t-small text-[var(--ink)]">
                      [{inc.severity}] {inc.siteZone || 'Chantier'} · {inc.incidentDate}
                    </div>
                    <div className="t-cap text-[var(--muted)]">{inc.description}</div>
                    {inc.correctiveAction && <div className="t-cap text-emerald-700 dark:text-emerald-400">Action: {inc.correctiveAction}</div>}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`px-2 py-0.5 rounded-full t-cap font-semibold ${inc.status === 'Resolved' || inc.status === 'Closed' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                      {inc.status}
                    </span>
                    {canEditHse && inc.status !== 'Resolved' && inc.status !== 'Closed' && (
                      <Button size={32} tone="soft" onClick={() => resolveSafetyIncident(inc.id, 'Action corrective vérifiée sur site')}>
                        {isAr ? 'معالجة' : 'Clôturer HSE'}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </ScreenPod>
      )}

      {displaySection === 'materials' && (
        <ScreenPod>
          <div className="p-4 space-y-4">
            <h2 className="t-label font-semibold text-[var(--ink)]">
              {isAr ? 'مخزون الورشة وطلبات التموين BSM' : 'Stock Matériaux Chantier & Bons de Réquisition'}
            </h2>
            {canEditMaterials && (
              <form id="contractor-material-req-form" onSubmit={handleCreateRequisition} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end scroll-mt-24">
                <LabelInput field="reqMatName" label={isAr ? 'المادة' : 'Matériau'} value={reqMatName} onChange={setReqMatName} />
                <LabelInput field="reqQty" label={isAr ? 'الكمية' : 'Quantité'} type="number" value={reqQty} onChange={setReqQty} />
                <LabelInput field="reqCost" label={isAr ? `التكلفة الأحادية (${businessCurrency})` : `Prix unitaire (${businessCurrency})`} type="number" value={reqUnitCost} onChange={setReqUnitCost} />
                <Button tone="accent" size={40} type="submit" leading={<Plus size={16} strokeWidth={2} aria-hidden="true" />}>
                  {isAr ? 'طلب تموين BSM' : 'Émettre Réquisition'}
                </Button>
              </form>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <h3 className="t-small font-semibold text-[var(--atr-ink-2)]">{isAr ? 'المخزون المتاح بالورشة' : 'Stock Disponible sur Site'}</h3>
                {projectSiteMaterials.map((mat) => {
                  const st = computeMaterialSiteStock({ openingQty: mat.stockQuantity, deliveredQty: 0, consumedQty: 0 });
                  return (
                    <div key={mat.id} data-sq="card" data-sq-border="solid" className="p-3 bg-[var(--card)] space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold t-small text-[var(--ink)]">{mat.name}</div>
                          <div className="t-cap text-[var(--muted)]">
                            {st.currentStockQty} {mat.unit} {st.isLowStock ? '· Stock bas' : ''}
                          </div>
                        </div>
                        {canEditMaterials && (
                          <Button size={32} tone="soft" onClick={() => adjustSiteMaterialStock(mat.id, -1)}>
                            -1 {mat.unit}
                          </Button>
                        )}
                      </div>
                      <div className="w-40 pt-1">
                        <StandardBarcodeSvg value={mat.id.toUpperCase()} format="code128" height={20} className="w-full h-5" />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="space-y-2">
                <h3 className="t-small font-semibold text-[var(--atr-ink-2)]">{isAr ? 'طلبات المواد' : 'Réquisitions en Cours'}</h3>
                {projectRequisitions.map((req) => (
                  <div key={req.id} data-sq="card" data-sq-border="solid" className="p-3 bg-[var(--card)] flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold t-small text-[var(--ink)]">{req.reqNumber} · {req.materialName}</div>
                      <div className="t-cap text-[var(--muted)]">{req.qtyRequested} {req.unit} · {req.status}</div>
                    </div>
                    {canReceiveRequisitions && req.status !== 'Delivered' && (
                      <Button size={32} tone="accent" onClick={() => deliverMaterialRequisition(req.id)}>
                        {isAr ? 'تأكيد التسليم' : 'Réceptionner'}
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </ScreenPod>
      )}

      {hasCacobatphModule && displaySection === 'payroll' && (
        <ScreenPod>
          <div className="p-4 space-y-4">
            <h2 className="t-label font-semibold text-[var(--ink)]">
              {isAr ? 'نقاط الحضور وأجور العمال اليوميين' : 'Pointage & Paie des Ouvriers Journaliers (Chantier)'}
            </h2>
            {canCreatePayroll && (
              <form id="contractor-payroll-form" onSubmit={handleCreateDailyPayroll} className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end scroll-mt-24">
                <LabelInput field="pwWorker" label={isAr ? 'الاسم الكامل' : 'Ouvrier'} value={payrollWorkerName} onChange={setPayrollWorkerName} placeholder="Belkacem Nabil" />
                <LabelInput field="pwRole" label={isAr ? 'المهنة' : 'Qualification'} value={payrollRole} onChange={setPayrollRole} />
                <LabelInput field="pwDays" label={isAr ? 'الأيام' : 'Jours'} type="number" value={payrollDays} onChange={setPayrollDays} />
                <LabelInput field="pwRate" label={isAr ? `الأجر اليومي (${businessCurrency})` : `Tarif/j (${businessCurrency})`} type="number" value={payrollRate} onChange={setPayrollRate} />
                <Button tone="accent" size={40} type="submit" leading={<Plus size={16} strokeWidth={2} aria-hidden="true" />}>
                  {isAr ? 'تسجيل الأجر' : 'Enregistrer Paie'}
                </Button>
              </form>
            )}
            <div className="space-y-2">
              {projectDailyPayrolls.map((pw) => (
                <div key={pw.id} data-sq="card" data-sq-border="solid" className="p-3 bg-[var(--card)] flex items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold t-small text-[var(--ink)]">{pw.workerName} · {pw.tradeRole}</div>
                    <div className="t-cap text-[var(--muted)]">{pw.workDate} · {pw.daysWorked}j × {formatMoney(pw.dailyRateDzd, businessCurrency)}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums font-semibold t-small">{formatMoney(pw.totalGrossDzd, businessCurrency)}</span>
                    {canSettlePayroll && pw.paidStatus === 'Pending' ? (
                      <Button size={32} tone="accent" onClick={() => markDailyWorkerPayrollPaid(pw.id)}>
                        {isAr ? 'دفع' : 'Payer'}
                      </Button>
                    ) : pw.paidStatus !== 'Pending' ? (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 t-cap font-semibold">Payé</span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 t-cap font-semibold">En attente</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </ScreenPod>
      )}

      {displaySection === 'equipment' && (
        <ScreenPod>
          <ScreenCollectionToolbar
            title={
              isAr
                ? 'مراقبة العتاد الثقيل واستهلاك الوقود'
                : 'Gestion du Parc Engins & Rapprochement Gasoil'
            }
            liveRegionText={`${sortedEquipmentLogs.length} ${isAr ? 'آلية' : 'relevés'}`}
            language={language}
            searchQuery={eqSearchQuery}
            onSearchChange={setEqSearchQuery}
            searchPlaceholder={
              isAr ? 'بحث بالآلية، الترقيم أو السائق...' : 'Rechercher engin, matricule, opérateur...'
            }
            statusOptions={[
              { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: projectEquipmentLogs.length },
              { value: 'Compliant', label: isAr ? 'مطابق' : isEn ? 'Compliant' : 'Conformes', count: eqCompliantCount },
              { value: 'Anomaly', label: isAr ? 'تجاوز وقود' : isEn ? 'Fuel Alert' : 'Surconsommation', count: eqAnomalyCount },
            ]}
            statusValue={eqStatusFilter}
            onStatusChange={setEqStatusFilter}
            hasActiveAdvancedFilters={eqActiveFiltersCount > 0}
            activeFiltersCount={eqActiveFiltersCount}
            isFilterModalOpen={isEqFilterModalOpen}
            filterButtonRef={eqFilterButtonRef}
            onToggleFilterModal={() => setIsEqFilterModalOpen((prev) => !prev)}
            viewMode={eqViewMode}
            onViewModeChange={setEqViewMode}
            onViewTransitionSettle={eqViewTransition.notifySettled}
            showViewToggle
            onExport={handleExportEquipment}
            activeChips={eqActiveChips}
            onResetAllFilters={resetEqFilters}
          />

          <TabTransitionPanel
            isSwitching={eqViewTransition.isSwitching}
            revealKey={eqViewTransition.revealKey}
            skeleton={
              <VerticalTabSkeleton
                preset={eqViewMode === 'grid' ? 'collection_grid' : 'collection_table'}
              />
            }
          >
          <UniversalDataCollection
            hideToolbar
            items={sortedEquipmentLogs}
            keyExtractor={(log) => log.id}
            viewMode={displayEqViewMode === 'grid' ? 'grid' : 'list'}
            defaultViewMode={displayEqViewMode === 'grid' ? 'grid' : 'list'}
            isPinned={(log) => pinnedEquipmentIds.has(log.id)}
            onTogglePin={(log) => handleTogglePinEquipment(log.id)}
            columns={[
              {
                key: 'date',
                header: isAr ? 'التاريخ' : 'Date',
                width: '1.1*',
                renderCell: (log) => (
                  <span className="tabular-nums font-semibold t-small text-[var(--ink)]">
                    {log.date}
                  </span>
                ),
              },
              {
                key: 'equipmentName',
                header: isAr ? 'الآلية والترقيم' : 'Engin & Matricule',
                width: '2.2*',
                renderCell: (log) => (
                  <div className="min-w-0">
                    <div className="font-semibold t-small text-[var(--ink)] truncate">
                      {log.equipmentName}
                    </div>
                    <div className="t-cap text-[var(--muted)] tabular-nums truncate">
                      {log.matriculeNumber}
                    </div>
                  </div>
                ),
              },
              {
                key: 'operatorName',
                header: isAr ? 'السائق' : 'Opérateur',
                width: '1.3*',
                renderCell: (log) => (
                  <span className="t-cap text-[var(--atr-ink-2)] truncate">
                    {log.operatorName}
                  </span>
                ),
              },
              {
                key: 'operatingHours',
                header: isAr ? 'الساعات / الوقود' : 'Heures & Gasoil',
                width: '1.4*',
                renderCell: (log) => (
                  <div className="tabular-nums t-cap">
                    <span className="font-semibold text-[var(--ink)]">{log.operatingHours} h</span>
                    <span className="text-black/40 dark:text-white/40 mx-1">·</span>
                    <span className="font-semibold text-amber-600 dark:text-amber-400">{log.fuelAddedLiters} L</span>
                  </div>
                ),
              },
              {
                key: 'ratio',
                header: isAr ? 'النسبة والمطابقة' : 'Ratio Réel vs Norme',
                width: '1.8*',
                renderCell: (log) => {
                  const anomaly = calculateFuelConsumptionAnomaly(
                    log.operatingHours,
                    log.fuelAddedLiters,
                    log.theoreticalHourlyBurnRate
                  );
                  return (
                    <div className="flex items-center gap-2">
                      <span
                        className={`tabular-nums font-semibold t-small ${
                          anomaly.isAnomaly ? 'text-rose-600 dark:text-rose-400' : 'text-[var(--ink)]'
                        }`}
                      >
                        {anomaly.actualRateLph} / {log.theoreticalHourlyBurnRate} L/h
                      </span>
                      <span
                        className={`px-2 py-1 rounded-full t-small font-semibold ${
                          anomaly.isAnomaly
                            ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                            : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {anomaly.isAnomaly ? `+${anomaly.variancePercent}%` : 'Conforme'}
                      </span>
                    </div>
                  );
                },
              },
            ]}
            getRowMeta={(log): Partial<KineticRowData> => {
              const anomaly = calculateFuelConsumptionAnomaly(
                log.operatingHours,
                log.fuelAddedLiters,
                log.theoreticalHourlyBurnRate
              );
              const br = resolveRecordBranch(log, branchesById, currentBranch, language);
              return {
                title: log.equipmentName,
                subline: `${log.matriculeNumber} · ${log.date}`,
                avatarText: 'EQ',
                categoryLabel: log.equipmentCategory || 'Engin',
                statusLabel: anomaly.isAnomaly
                  ? `Surconsommation (+${anomaly.variancePercent}%)`
                  : 'Conforme',
                statusVariant: anomaly.isAnomaly ? 'blocked' : 'active',
                metricPrimary: `${log.fuelAddedLiters} L`,
                metricSecondary: `${log.operatingHours} h (${anomaly.actualRateLph} L/h)`,
                branchName: br.name,
                branchCode: br.code,
                isPinned: pinnedEquipmentIds.has(log.id),
                detailCol1: {
                  heading: isAr ? 'الآلية والترقيم' : 'Engin & Matricule',
                  primaryText: `${log.equipmentName} (${log.matriculeNumber})`,
                  secondaryText: `${isAr ? 'السائق' : 'Opérateur'}: ${log.operatorName}`,
                },
                detailCol2: {
                  heading: isAr ? 'الساعات والوقود' : 'Heures & Gasoil',
                  primaryText: `${log.operatingHours} h · ${log.fuelAddedLiters} L`,
                  secondaryText: log.date,
                },
                detailCol3: {
                  heading: isAr ? 'المقارنة التقنية' : 'Ratio L/h & Contrôle',
                  primaryText: `${anomaly.actualRateLph} L/h vs ${log.theoreticalHourlyBurnRate} L/h`,
                  secondaryText: anomaly.isAnomaly ? `Écart +${anomaly.variancePercent}%` : 'Norme respectée',
                },
              };
            }}
            getFanActions={(log): KineticRowFanAction[] => [
              {
                id: 'audit-fuel',
                label: isAr ? 'فحص' : 'Contrôle',
                icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => setFuelAuditLog(log),
              },
              {
                id: 'pin',
                label: pinnedEquipmentIds.has(log.id) ? 'Détacher' : 'Épingler',
                icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => handleTogglePinEquipment(log.id),
              },
            ]}
            getDetailActions={(log): KineticDetailAction[] => [
              ...(canEditLogs
                ? [
                    {
                      id: 'new-log',
                      label: isAr ? 'إضافة' : 'Nouveau Relevé',
                      icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => setIsEquipmentModalOpen(true),
                    },
                  ]
                : []),
              {
                id: 'pin',
                label: pinnedEquipmentIds.has(log.id) ? 'Détacher' : 'Épingler',
                icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => handleTogglePinEquipment(log.id),
              },
            ]}
            emptyTitle={isAr ? 'لا توجد سجلات للآليات' : 'Aucun relevé engin'}
            emptyDescription={isAr ? 'أضف أول سجل ساعات ووقود' : 'Enregistrez le premier relevé horaire & gasoil'}
            primaryActionLabel={canEditLogs ? (isAr ? 'تسجيل ساعات ووقود' : 'Nouveau Relevé') : undefined}
            onAddFirstItem={canEditLogs ? () => setIsEquipmentModalOpen(true) : undefined}
            onResetFilters={resetEqFilters}
            hasActiveFilters={eqSearchQuery.trim().length > 0 || eqStatusFilter !== 'All' || eqActiveFiltersCount > 0}
          />
          </TabTransitionPanel>
        </ScreenPod>
      )}
        </div>
      </TabTransitionPanel>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={sortedLogs.length}
        entityPluralLabel={isAr ? 'محاضر' : 'rapports'}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={resetAllFilters}
        sections={filterSections}
      />

      <KineticFilterModal
        isOpen={isEqFilterModalOpen}
        onClose={() => setIsEqFilterModalOpen(false)}
        triggerRef={eqFilterButtonRef}
        language={language}
        displayCount={sortedEquipmentLogs.length}
        entityPluralLabel={isAr ? 'سجلات' : 'relevés'}
        hasActiveFilters={eqActiveFiltersCount > 0}
        onResetFilters={resetEqFilters}
        sections={eqFilterSections}
      />

      <KineticSlideOverInspector
        isOpen={Boolean(activeLog)}
        item={activeLog}
        allItems={sortedLogs}
        keyExtractor={(l) => l.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activeLog?.date || ''}
        subtitle={selectedProject ? selectedProject.projectName : 'Chantier BTP'}
        categoryLabel={selectedProject?.projectCode || 'Journal BTP'}
        avatarText="PV"
        branchName={
          activeLog
            ? resolveRecordBranch(activeLog, branchesById, currentBranch, language).name
            : undefined
        }
        statusLabel={
          activeLog?.weather
            ? activeLog.weather.toLowerCase().includes('ensoleill')
              ? isAr ? 'مشمس' : isEn ? 'Sunny' : 'Ensoleillé'
              : activeLog.weather.toLowerCase().includes('vent') || activeLog.weather.toLowerCase().includes('sirocco')
              ? isAr ? 'رياح قوية' : isEn ? 'Windy / Sirocco' : activeLog.weather
              : isAr ? 'تقلبات جوية' : isEn ? 'Adverse Weather' : activeLog.weather
            : undefined
        }
        statusClassName={
          activeLog?.weather.toLowerCase().includes('ensoleill')
            ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
            : 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
        }
        tabs={[
          { id: 'fiche', label: isAr ? 'محضر الأشغال' : 'Fiche Chantier' },
          { id: 'rollcall', label: isAr ? 'تعداد المهن' : 'Effectifs & Engins' },
          { id: 'hse', label: isAr ? 'الأمان' : 'Sécurité HSE' },
        ]}
        activeTab={inspectorTab}
        onTabChange={setInspectorTab}
        onSelectItem={(log) => setSelectedLog(log)}
        onClose={() => setSelectedLog(null)}
        onDelete={canEditLogs ? handleDeleteLog : undefined}
        holdToDelete={canEditLogs}
        renderBody={(log, tab) => {
          if (tab === 'rollcall') {
            return (
              <>
                <InspectorSection index={0}>
                  <InspectorBigStat
                    value={`${log.headcountWorkers} ouvriers`}
                    tone="ok"
                    caption={`Ingénieurs: ${log.workersPresent?.engineers ?? 2} · Spécialistes: ${log.workersPresent?.specializedCrafts ?? 12} · Manœuvres: ${log.workersPresent?.laborers ?? 8}`}
                  />
                </InspectorSection>
                <InspectorSection index={1} title={isAr ? 'العتاد المجند' : 'Engins mobilisés sur site'}>
                  <InspectorCard>
                    {log.equipmentOnSite.map((eq, i) => (
                      <InspectorListItem
                        key={i}
                        title={eq}
                        subtitle={log.date}
                        badge={{ label: 'Opérationnel', tone: 'ok' }}
                        isLast={i === log.equipmentOnSite.length - 1}
                      />
                    ))}
                  </InspectorCard>
                </InspectorSection>
              </>
            );
          }

          if (tab === 'hse') {
            const checklist = [
              'Port du casque et chaussures de sécurité 100%',
              'Harnais pour travaux en hauteur vérifiés',
              'Balisage périmètre grue à tour conforme',
              'Trousse de premiers secours approvisionnée',
            ];
            return (
              <>
                <InspectorSection index={0} title={isAr ? 'ملاحظات السلامة' : 'Incidents & Constats HSE'}>
                  <InspectorCard>
                    <InspectorKeyValue label="Rapport HSE" value={log.incidentsSafety || 'R.A.S. Aucun incident'} mono={false} />
                    <InspectorKeyValue label="Visa Superviseur" value={log.supervisorSignature} mono={false} isLast />
                  </InspectorCard>
                </InspectorSection>
                <InspectorSection index={1} title="Contrôles réglementaires">
                  <InspectorCard>
                    {checklist.map((item, i) => (
                      <InspectorListItem
                        key={i}
                        title={item}
                        badge={{ label: 'Conforme', tone: 'ok' }}
                        isLast={i === checklist.length - 1}
                      />
                    ))}
                  </InspectorCard>
                </InspectorSection>
              </>
            );
          }

          return (
            <>
              <InspectorSection index={0} title={isAr ? 'إجراءات سريعة' : 'Actions rapides'}>
                <InspectorQuickActions
                  actions={[
                    {
                      id: 'print',
                      label: isAr ? 'طباعة' : 'Imprimer PV',
                      icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                      primary: true,
                      onClick: () => setPvLogToPrint(log),
                    },
                    ...(canEditLogs
                      ? [
                          {
                            id: 'duplicate',
                            label: isAr ? 'تكرار' : 'Dupliquer',
                            icon: <Copy size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => {
                              const dup: ContractorDailyLog = {
                                ...log,
                                id: `log_${Date.now()}`,
                                date: new Date().toISOString().split('T')[0],
                                createdAt: new Date().toISOString(),
                              };
                              addDailyLog(dup);
                            },
                          },
                        ]
                      : []),
                    ...(canEditHse && hasHseModule
                      ? [
                          {
                            id: 'hse',
                            label: 'Audit HSE',
                            icon: <ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => handleOpenHseAudit(log),
                          },
                        ]
                      : []),
                  ]}
                />
              </InspectorSection>

              <InspectorSection index={1} title={isAr ? 'معلومات المحضر' : 'Détails du Rapport'}>
                <InspectorCard>
                  <InspectorKeyValue label="Date d’exécution" value={log.date} />
                  <InspectorKeyValue label="Météo constatée" value={log.weather} mono={false} />
                  <InspectorKeyValue label="Effectif pointé" value={`${log.headcountWorkers} ouvriers`} tone="ok" />
                  <InspectorKeyValue label="Superviseur" value={log.supervisorSignature} mono={false} isLast />
                </InspectorCard>
              </InspectorSection>

              <InspectorSection index={2} title={isAr ? 'الأعمال المنجزة' : 'Travaux accomplis'}>
                <InspectorCard>
                  <InspectorKeyValue label="Synthèse chantier" value={log.tasksAccomplished} mono={false} isLast />
                </InspectorCard>
              </InspectorSection>
            </>
          );
        }}
      />

      <KineticModalShell
        isOpen={canEditLogs && isLogModalOpen}
        onClose={() => setIsLogModalOpen(false)}
        maxWidthClass="max-w-xl"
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
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Calendar size={20} strokeWidth={1.8} aria-hidden="true" /></span>
              <h3 className="font-semibold t-card text-[var(--ink)]">
                {isAr ? 'محضر ورشة يومي وتعداد المهن' : 'Nouveau Rapport Journalier & Pointage'}
              </h3>
            </div>
            <button
              type="button"
              aria-label={isAr ? 'إغلاق' : 'Fermer'}
              onClick={() => setIsLogModalOpen(false)}
              className="text-[var(--muted)] hover:text-[var(--ink)] p-2 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          <form id="contractor-daily-log-form" onSubmit={handleCreateLog} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-5">
            <div className="space-y-4">
              <LabelInput
                field="date"
                width="100%"
                height={40}
                corner={12}
                label={isAr ? 'تاريخ التقرير' : 'Date'}
                type="date"
                value={date}
                onChange={setDate}
                required
              />
              <div>
                <label className="block t-cap font-medium text-[var(--muted)] mb-1.5">
                  {isAr ? 'الطقس' : 'Météo'}
                </label>
                <LiveSegmentedControl
                  size="md"
                  fullWidth
                  value={weather}
                  onChange={setWeather}
                  options={[
                    { value: 'Ensoleillé', label: 'Ensoleillé' },
                    { value: 'Nuageux', label: 'Nuageux' },
                    { value: 'Pluvieux', label: 'Pluvieux' },
                    { value: 'Venteux / Sirocco', label: 'Venteux' },
                  ]}
                />
              </div>
              <div
                data-sq="card"
                data-sq-border="solid"
                className="p-4 bg-[var(--panel)] space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <span className="t-small font-semibold text-[var(--ink)] block">
                      {isAr ? 'تعداد العمالة الفورية حسب المهن' : 'Pointage Rapide par Corps d’État'}
                    </span>
                    <span className="t-cap text-[var(--muted)]">
                      {isAr ? 'انقر على الزر للتعديل السريع' : 'Cliquez sur + ou - pour ajuster'}
                    </span>
                  </div>
                  <div className="px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 tabular-nums font-semibold t-small">
                    {totalHeadcount} ouvriers
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {[
                    { label: 'Maçons', value: craftMasons, set: setCraftMasons },
                    { label: 'Ferrailleurs', value: craftIronworkers, set: setCraftIronworkers },
                    { label: 'Manœuvres', value: craftLaborers, set: setCraftLaborers },
                    { label: 'Conduct. Engins', value: craftOperators, set: setCraftOperators },
                    { label: 'Encadrement', value: craftSupervisors, set: setCraftSupervisors },
                  ].map((c) => (
                    <div
                      key={c.label}
                      data-sq="ctl"
                      data-sq-border="solid"
                      className="p-2 bg-[var(--card)] flex items-center justify-between"
                    >
                      <div>
                        <span className="t-small font-medium block">{c.label}</span>
                        <span className="t-small tabular-nums font-semibold text-[var(--brand-text)]">{c.value}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => c.set((n) => Math.max(0, n - 1))}
                          data-sq="check"
                          data-sq-border="none"
                          className="w-6 h-6 bg-[var(--chip)] flex items-center justify-center text-[var(--atr-ink-2)] hover:bg-[var(--hover)] cursor-pointer"
                        >
                          <Minus size={16} strokeWidth={2} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => c.set((n) => n + 1)}
                          data-sq="check"
                          data-sq-border="none"
                          className="w-6 h-6 bg-[var(--chip)] flex items-center justify-center text-[var(--atr-ink-2)] hover:bg-[var(--hover)] cursor-pointer"
                        >
                          <Plus size={16} strokeWidth={2} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--atr-divider)] space-y-4">
              <LabelInput
                field="tasks"
                width="100%"
                height={40}
                corner={12}
                label={isAr ? 'الأعمال المنجزة بالتفصيل' : 'Tâches accomplies et avancement'}
                value={tasks}
                onChange={setTasks}
                placeholder="Ex: Coulage dalle niveau R+3, ferraillage voiles..."
                required
              />
              <LabelInput
                field="signature"
                width="100%"
                height={40}
                corner={12}
                label={isAr ? 'المشرف الموقّع' : 'Superviseur / Ingénieur'}
                placeholder="Ex: Ing. Mourad Benali"
                value={signature}
                onChange={setSignature}
                required
              />

              <button
                type="button"
                onClick={() => setShowLogEquipmentHse((v) => !v)}
                aria-expanded={showLogEquipmentHse}
                className="w-full flex items-center justify-between gap-2 py-2 text-start cursor-pointer group"
              >
                <span className="t-cap font-semibold text-[var(--brand-text)] group-hover:underline">
                  {isAr ? 'العتاد المسخر وملاحظات السلامة HSE' : 'Engins mobilisés & remarques HSE (optionnel)'}
                </span>
                <span className="inline-flex items-center gap-2 t-cap text-[var(--muted)]">
                  {!showLogEquipmentHse && (
                    <span className="truncate max-w-[180px]">
                      {formatDisclosureSummary([equipment.trim(), incidents.trim()], isAr ? 'غير محدد' : 'Optionnel')}
                    </span>
                  )}
                  {showLogEquipmentHse ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                </span>
              </button>

              {showLogEquipmentHse && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <LabelInput
                    field="equipment"
                    width="100%"
                    height={40}
                    corner={12}
                    label={isAr ? 'العتاد والآليات' : 'Engins mobilisés'}
                    placeholder="Ex: Grue à tour, 2x Toupie béton"
                    value={equipment}
                    onChange={setEquipment}
                  />
                  <LabelInput
                    field="incidents"
                    width="100%"
                    height={40}
                    corner={12}
                    label={isAr ? 'ملاحظات الأمان' : 'Sécurité HSE & Remarques'}
                    placeholder="Ex: R.A.S. Port des EPI vérifié"
                    value={incidents}
                    onChange={setIncidents}
                  />
                </div>
              )}
            </div>
          </form>

          <div className="shrink-0 px-6 py-4 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex justify-end gap-2">
            <Button
              type="button"
              tone="soft"
              size={40}
              onClick={() => setIsLogModalOpen(false)}
            >
              {isAr ? 'إلغاء' : 'Annuler'}
            </Button>
            <Button form="contractor-daily-log-form" tone="accent" size={40} type="submit">
              {isAr ? 'توقيع المحضر' : 'Valider & Signer'}
            </Button>
          </div>
        </div>
      </KineticModalShell>

      <KineticModalShell
        isOpen={canEditConcrete && isConcreteModalOpen}
        onClose={() => setIsConcreteModalOpen(false)}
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
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Layers size={20} strokeWidth={1.8} aria-hidden="true" /></span>
              <h3 className="font-semibold t-card text-[var(--ink)]">
                {isAr
                  ? 'تسجيل صبة خرسانة وعينات مخبرية CTC'
                  : 'Enregistrement Coulée & Prélèvement CTC'}
              </h3>
            </div>
            <button
              type="button"
              aria-label={isAr ? 'إغلاق' : 'Fermer'}
              onClick={() => setIsConcreteModalOpen(false)}
              className="text-[var(--muted)] hover:text-[var(--ink)] p-2 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          <form id="contractor-concrete-form" onSubmit={handleCreateConcretePour} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-5">
            <div className="space-y-4">
              <LabelInput
                field="pourDate"
                width="100%"
                height={40}
                corner={12}
                label={isAr ? 'تاريخ الصبة' : 'Date de coulage'}
                type="date"
                value={pourDate}
                onChange={setPourDate}
                required
              />
              <div>
                <label className="block t-cap font-medium text-[var(--muted)] mb-1.5">
                  {isAr ? 'رتبة الخرسانة' : 'Classe du Béton'}
                </label>
                <LiveSegmentedControl
                  size="md"
                  fullWidth
                  value={pourGrade}
                  onChange={setPourGrade}
                  options={[
                    { value: 'B20', label: 'B20' },
                    { value: 'B25', label: 'B25' },
                    { value: 'B30', label: 'B30' },
                    { value: 'B35', label: 'B35' },
                  ]}
                />
              </div>
              <LabelInput
                field="pourElement"
                width="100%"
                height={40}
                corner={12}
                label={isAr ? 'العنصر المصبوب *' : 'Élément structural coulé *'}
                value={pourElement}
                onChange={setPourElement}
                required
              />
            </div>

            <div className="pt-4 border-t border-[var(--atr-divider)] space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelInput
                  field="pourSupplier"
                  width="100%"
                  height={40}
                  corner={12}
                  label={isAr ? 'المورد' : 'Centrale à béton'}
                  placeholder="Ex: Centrale Béton Oued Smar"
                  value={pourSupplier}
                  onChange={setPourSupplier}
                />
                <LabelInput
                  field="pourSlip"
                  width="100%"
                  height={40}
                  corner={12}
                  label={isAr ? 'رقم وصل التسليم' : 'N° Bon de Livraison'}
                  placeholder="Ex: BL-2026-0412"
                  value={pourSlip}
                  onChange={setPourSlip}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <LabelInput
                  field="pourVolume"
                  width="100%"
                  height={40}
                  corner={12}
                  label="Volume (m³) *"
                  type="number"
                  placeholder="36"
                  value={pourVolume}
                  onChange={setPourVolume}
                  required
                />
                <LabelInput
                  field="pourSlump"
                  width="100%"
                  height={40}
                  corner={12}
                  label="Affaissement (cm)"
                  type="number"
                  placeholder="12"
                  value={pourSlump}
                  onChange={setPourSlump}
                />
                <LabelInput
                  field="pourCylinders"
                  width="100%"
                  height={40}
                  corner={12}
                  label="Éprouvettes"
                  type="number"
                  placeholder="6"
                  value={pourCylinders}
                  onChange={setPourCylinders}
                />
              </div>

              <button
                type="button"
                onClick={() => setShowLabStrengthResults((v) => !v)}
                aria-expanded={showLabStrengthResults}
                className="w-full flex items-center justify-between gap-2 py-2 text-start cursor-pointer group"
              >
                <span className="t-cap font-semibold text-[var(--brand-text)] group-hover:underline">
                  {isAr ? 'نتائج مقاومة المخبر (7 و 28 يوماً)' : 'Résultats essais labo CTC 7j / 28j (optionnel)'}
                </span>
                <span className="inline-flex items-center gap-2 t-cap text-[var(--muted)]">
                  {!showLabStrengthResults && (
                    <span className="truncate max-w-[160px]">
                      {formatDisclosureSummary(
                        [
                          pourStrength7D ? `7j: ${pourStrength7D} MPa` : '',
                          pourStrength28D ? `28j: ${pourStrength28D} MPa` : '',
                        ],
                        isAr ? 'لاحقاً' : 'En attente'
                      )}
                    </span>
                  )}
                  {showLabStrengthResults ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                </span>
              </button>

              {showLabStrengthResults && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <LabelInput
                    field="pourStrength7D"
                    width="100%"
                    height={40}
                    corner={12}
                    label="Résistance 7 jours (MPa)"
                    type="number"
                    placeholder="18.2"
                    value={pourStrength7D}
                    onChange={setPourStrength7D}
                  />
                  <LabelInput
                    field="pourStrength28D"
                    width="100%"
                    height={40}
                    corner={12}
                    label="Résistance 28 jours (MPa)"
                    type="number"
                    placeholder="26.5"
                    value={pourStrength28D}
                    onChange={setPourStrength28D}
                  />
                </div>
              )}
            </div>
          </form>

          <div className="shrink-0 px-6 py-4 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex justify-end gap-2">
            <Button
              type="button"
              tone="soft"
              size={40}
              onClick={() => setIsConcreteModalOpen(false)}
            >
              {isAr ? 'إلغاء' : 'Annuler'}
            </Button>
            <Button form="contractor-concrete-form" tone="accent" size={40} type="submit">
              {isAr ? 'تسجيل ومطابقة' : 'Enregistrer Coulée'}
            </Button>
          </div>
        </div>
      </KineticModalShell>

      <KineticModalShell
        isOpen={canEditLogs && isEquipmentModalOpen}
        onClose={() => setIsEquipmentModalOpen(false)}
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
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Fuel size={20} strokeWidth={1.8} aria-hidden="true" /></span>
              <h3 className="font-semibold t-card text-[var(--ink)]">
                {isAr ? 'تسجيل ساعات عمل الآلية والوقود' : 'Relevé Compteur Horaire & Plein Gasoil'}
              </h3>
            </div>
            <button
              type="button"
              aria-label={isAr ? 'إغلاق' : 'Fermer'}
              onClick={() => setIsEquipmentModalOpen(false)}
              className="text-[var(--muted)] hover:text-[var(--ink)] p-2 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          <form id="contractor-equipment-form" onSubmit={handleCreateEquipmentLog} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-5">
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelInput
                  field="eqName"
                  width="100%"
                  height={40}
                  corner={12}
                  label="Désignation Engin"
                  placeholder="Ex: Pelle Hydraulique"
                  value={eqName}
                  onChange={setEqName}
                  required
                />
                <LabelSelect
                  field="eqCategory"
                  width="100%"
                  height={40}
                  corner={12}
                  label="Catégorie"
                  value={eqCategory}
                  onChange={setEqCategory}
                  options={[
                    { value: 'Excavator', label: 'Pelle hydraulique' },
                    { value: 'TowerCrane', label: 'Grue à tour' },
                    { value: 'BackhoeLoader', label: 'Rétrochargeuse' },
                    { value: 'DumpTruck', label: 'Camion benne 8x4' },
                    { value: 'Generator', label: 'Groupe électrogène' },
                  ]}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelInput
                  field="eqMatricule"
                  width="100%"
                  height={40}
                  corner={12}
                  label="Immatriculation / Matricule"
                  placeholder="Ex: PEL-16-554"
                  value={eqMatricule}
                  onChange={setEqMatricule}
                />
                <LabelInput
                  field="eqOperator"
                  width="100%"
                  height={40}
                  corner={12}
                  label="Conducteur d’engin"
                  placeholder="Nom du conducteur"
                  value={eqOperator}
                  onChange={setEqOperator}
                />
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--atr-divider)]">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <LabelInput
                  field="eqHours"
                  width="100%"
                  height={40}
                  corner={12}
                  label="Heures compteur *"
                  type="number"
                  placeholder="8"
                  value={eqHours}
                  onChange={setEqHours}
                  required
                />
                <LabelInput
                  field="eqFuelLiters"
                  width="100%"
                  height={40}
                  corner={12}
                  label="Gasoil servi (L)"
                  type="number"
                  placeholder="130"
                  value={eqFuelLiters}
                  onChange={setEqFuelLiters}
                />
                <LabelInput
                  field="eqTheoreticalBurnRate"
                  width="100%"
                  height={40}
                  corner={12}
                  label="Norme (L/h)"
                  type="number"
                  placeholder="16"
                  value={eqTheoreticalBurnRate}
                  onChange={setEqTheoreticalBurnRate}
                />
              </div>
            </div>
          </form>

          <div className="shrink-0 px-6 py-4 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex justify-end gap-2">
            <Button
              type="button"
              tone="soft"
              size={40}
              onClick={() => setIsEquipmentModalOpen(false)}
            >
              {isAr ? 'إلغاء' : 'Annuler'}
            </Button>
            <Button form="contractor-equipment-form" tone="accent" size={40} type="submit">
              {isAr ? 'حفظ وفحص النسبة' : 'Valider & Contrôler'}
            </Button>
          </div>
        </div>
      </KineticModalShell>

      <PrintSheetModal
        isOpen={Boolean(pvLogToPrint)}
        onClose={() => setPvLogToPrint(null)}
        language={language}
        format="a4"
        docTypeKey="btp_ods"
        title={isAr ? 'محضر الورشة اليومي' : isEn ? 'Daily Site Log PV' : 'PV Journalier de Chantier'}
        subtitle={pvLogToPrint ? `${pvLogToPrint.date} · ${selectedProject?.projectName || 'Chantier'}` : undefined}
        pages={
          pvLogToPrint
            ? [
                {
                  id: pvLogToPrint.id,
                  title: isAr
                    ? `محضر أشغال يوم ${pvLogToPrint.date}`
                    : `Procès-Verbal de Chantier — ${pvLogToPrint.date}`,
                  subtitle: `${selectedProject?.projectCode || 'BTP'} · ${selectedProject?.projectName || ''}`,
                  badgeText: pvLogToPrint.weather,
                  qrValue: buildVerificationUrl(`ATRIUM:PV:${selectedProject?.projectCode || 'BTP'}:${pvLogToPrint.date}`),
                  verifyUrl: buildVerificationUrl(`ATRIUM:PV:${selectedProject?.projectCode || 'BTP'}:${pvLogToPrint.date}`),
                  barcodeValue: `PV-${selectedProject?.projectCode || 'BTP'}-${pvLogToPrint.date.replace(/-/g, '')}`,
                  barcodeFormat: 'code128',
                  sections: [
                    {
                      heading: isAr ? 'المعطيات العامة' : 'Informations Générales',
                      rows: [
                        { label: isAr ? 'التاريخ' : 'Date', value: pvLogToPrint.date },
                        { label: isAr ? 'الحالة الجوية' : 'Météo', value: pvLogToPrint.weather },
                        { label: isAr ? 'إجمالي العمال' : 'Effectif total', value: `${pvLogToPrint.headcountWorkers}` },
                        {
                          label: isAr ? 'تفصيل الطاقم' : 'Répartition effectif',
                          value: `Ingénieurs: ${pvLogToPrint.workersPresent?.engineers ?? 2} · Spécialistes: ${pvLogToPrint.workersPresent?.specializedCrafts ?? 12} · Manœuvres: ${pvLogToPrint.workersPresent?.laborers ?? 8}`,
                        },
                        {
                          label: isAr ? 'العتاد المسخر' : 'Engins mobilisés',
                          value: pvLogToPrint.equipmentOnSite?.join(', ') || '—',
                        },
                      ],
                    },
                    {
                      heading: isAr ? 'الأشغال المنجزة والسلامة' : 'Travaux & Sécurité HSE',
                      rows: [
                        {
                          label: isAr ? 'الأشغال المنجزة' : 'Travaux accomplis',
                          value: pvLogToPrint.tasksAccomplished || pvLogToPrint.worksSummary || '—',
                        },
                        {
                          label: isAr ? 'ملاحظات السلامة' : 'Incidents & HSE',
                          value: pvLogToPrint.incidentsSafety || 'R.A.S.',
                        },
                      ],
                    },
                  ],
                  signatureLeft: isAr ? `رئيس الورشة: ${pvLogToPrint.supervisorSignature}` : `Chef de chantier: ${pvLogToPrint.supervisorSignature}`,
                  signatureRight: isAr ? 'تأشيرة مكتب الدراسات / CTC' : "Visa Maître d'Œuvre / CTC",
                },
              ]
            : []
        }
      />

      <KineticModalShell
        isOpen={Boolean(fuelAuditLog)}
        onClose={() => setFuelAuditLog(null)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
      >
        {fuelAuditLog && (() => {
          const audit = calculateFuelConsumptionAnomaly(
            fuelAuditLog.operatingHours,
            fuelAuditLog.fuelAddedLiters,
            fuelAuditLog.theoreticalHourlyBurnRate
          );
          return (
            <div
              data-sq="panel"
              data-sq-border="solid"
              dir={isAr ? 'rtl' : 'ltr'}
              className="bg-[var(--atr-pop)] w-full flex flex-col max-h-[90dvh] overflow-hidden [--sq-stroke:var(--sq-stroke-pop)]"
            >
              <div className="shrink-0 px-6 py-4 flex items-center justify-between border-b border-[var(--atr-divider)]">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Fuel size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                  <h3 className="font-semibold t-label text-[var(--ink)]">
                    {isAr ? 'تدقيق استهلاك الوقود' : 'Contrôle Ratio Gasoil'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setFuelAuditLog(null)}
                  aria-label={isAr ? 'إغلاق' : 'Fermer'}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:bg-[var(--hover)] cursor-pointer"
                >
                  <X size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4">
                <div className="space-y-2.5 t-cap">
                  <div className="flex justify-between gap-3">
                    <span className="text-[var(--muted)]">{isAr ? 'الآلية' : 'Engin'}</span>
                    <span className="font-semibold text-[var(--ink)] text-end">
                      {fuelAuditLog.equipmentName} ({fuelAuditLog.matriculeNumber})
                    </span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-[var(--muted)]">{isAr ? 'الساعات / الكمية' : 'Heures / Gasoil'}</span>
                    <span className="tabular-nums font-semibold text-[var(--ink)]">
                      {fuelAuditLog.operatingHours} h · {fuelAuditLog.fuelAddedLiters} L
                    </span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-[var(--muted)]">{isAr ? 'المعدل الفعلي / المرجعي' : 'Ratio réel vs Norme'}</span>
                    <span className="tabular-nums font-semibold text-[var(--ink)]">
                      {audit.actualRateLph} L/h vs {fuelAuditLog.theoreticalHourlyBurnRate} L/h
                    </span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-[var(--muted)]">{isAr ? 'الانحراف' : 'Écart constaté'}</span>
                    <span className={`tabular-nums font-semibold ${audit.isAnomaly ? 'text-rose-600' : 'text-emerald-600'}`}>
                      {audit.variancePercent >= 0 ? `+${audit.variancePercent}%` : `${audit.variancePercent}%`}
                    </span>
                  </div>
                </div>
                <div
                  data-sq="card"
                  data-sq-border="none"
                  className={`p-3.5 t-small font-semibold ${
                    audit.isAnomaly
                      ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                      : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {audit.isAnomaly
                    ? isAr
                      ? `تنبيه: استهلاك زائد للوقود (+${audit.variancePercent}%) يتطلب المراجعة.`
                      : `Anomalie détectée (+${audit.variancePercent}% au-dessus de la norme). Vérifier les bons de carburant.`
                    : isAr
                    ? 'استهلاك مطابق للمعايير الفنية.'
                    : 'Consommation conforme à la norme constructeur.'}
                </div>
              </div>

              <div className="shrink-0 px-6 py-4 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex justify-end">
                <Button tone="accent" size={40} onClick={() => setFuelAuditLog(null)}>
                  {isAr ? 'إغلاق' : 'Fermer'}
                </Button>
              </div>
            </div>
          );
        })()}
      </KineticModalShell>
      <KineticModalShell
        isOpen={canEditHse && hasHseModule && isHseModalOpen}
        onClose={() => setIsHseModalOpen(false)}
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
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" /></span>
              <h3 className="font-semibold t-label text-[var(--ink)]">
                {isAr ? 'تسجيل حادث / مراقبة السلامة HSE' : 'Audit & Déclaration Incident HSE'}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setIsHseModalOpen(false)}
              aria-label={isAr ? 'إغلاق' : 'Fermer'}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          <form id="contractor-hse-form" onSubmit={handleCreateHseIncident} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4">
            <LabelSelect
              field="hseSeverity"
              label={isAr ? 'درجة الخطورة' : 'Niveau de Gravité'}
              value={hseSeverity}
              onChange={(v) => setHseSeverity(v as 'NearMiss' | 'Minor' | 'Major' | 'Critical')}
              options={[
                { value: 'NearMiss', label: 'Presqu’accident (NearMiss)' },
                { value: 'Minor', label: 'Incident Mineur (Soins)' },
                { value: 'Major', label: 'Incident Majeur' },
                { value: 'Critical', label: 'Critique (Arrêt Immédiat)' },
              ]}
            />
            <LabelInput
              field="hseZone"
              label={isAr ? 'منطقة الورشة' : 'Zone du Chantier'}
              value={hseZone}
              onChange={setHseZone}
              required
            />
            <LabelInput
              field="hseDescription"
              label={isAr ? 'تفاصيل الملاحظة أو الحادث' : 'Description & Mesures Immédiates'}
              value={hseDescription}
              onChange={setHseDescription}
              placeholder="Ex: Port du harnais vérifié / Garde-corps R+3 renforcé"
              required
            />
          </form>

          <div className="shrink-0 px-6 py-4 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex justify-end gap-2">
            <Button type="button" tone="soft" size={40} onClick={() => setIsHseModalOpen(false)}>
              {isAr ? 'إلغاء' : 'Annuler'}
            </Button>
            <Button form="contractor-hse-form" type="submit" tone="accent" size={40}>
              {isAr ? 'حفظ محضر HSE' : 'Enregistrer HSE'}
            </Button>
          </div>
        </div>
      </KineticModalShell>

      <UniversalCameraScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        title={isAr ? 'مسح رمز المادة أو الآلية بالورشة' : isEn ? 'Scan Site Material / Equipment' : 'Scanner Matériau / Engin / BSM'}
        onScanCaptured={(event) => {
          const clean = event.raw.trim().toLowerCase();
          const matMatch = projectSiteMaterials.find(
            (m) =>
              (event.lookupHit?.entityType === 'site_material' && m.id === event.lookupHit.id) ||
              m.id.toLowerCase() === clean ||
              event.raw === `ATRIUM:MAT:${m.id}`
          );
          if (matMatch) {
            setActiveSection('materials');
            setIsScannerOpen(false);
            showToast({
              type: 'success',
              title: matMatch.name,
              message: `${matMatch.stockQuantity} ${matMatch.unit}`,
            });
            return;
          }
          const eqMatch = projectEquipmentLogs.find(
            (eq) =>
              (event.lookupHit?.entityType === 'site_equipment' && eq.id === event.lookupHit.id) ||
              (eq.matriculeNumber && eq.matriculeNumber.toLowerCase() === clean) ||
              eq.id.toLowerCase() === clean
          );
          if (eqMatch) {
            setActiveSection('equipment');
            setFuelAuditLog(eqMatch);
            setIsScannerOpen(false);
          }
        }}
      />
    </div>
  );
};
