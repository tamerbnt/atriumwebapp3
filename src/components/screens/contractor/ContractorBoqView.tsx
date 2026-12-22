import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import {
  ClipboardList,
  X,
  Edit,
  Pin,
  AlertTriangle,
  TrendingUp,
  Calculator,
  MapPin,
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
import { pickLocalizedText, runUndoBatch } from '../../../services/undoEngine';
import { formatMoney } from '../../../utils/rules';
import { validateBoqQuantityRevision } from '../../../utils/contractorDepth';
import { useIsReadOnlyAuditor, useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import { useContractorData } from './contractorData';
import { AtriumButton } from '../../ui/AtriumButton';
import { Button } from '@/atrium/core';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { ContractorBoqItem } from '../../../types';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { PriceRevisionModal } from './PriceRevisionModal';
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
  InspectorProgressBar,
  InspectorBigStat,
  InspectorNotesField,
  KineticRowData,
  KineticRowFanAction,
  KineticDetailAction,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';

export const ContractorBoqView: React.FC<any> = () => {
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
  const { retryCloudSync } = useAtriumActions();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();
  const canEditBoq =
    !isReadOnlyAuditor &&
    !['hse_qualite', 'magasinier_chantier'].includes(activeContractorRole || '');
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const defaultBoqUnit = (currentBusinessConfig.categorySettings?.defaultSituationsUnit || 'm2') as ContractorBoqItem['unit'];

  const { boqItems, projects, dgps, selectedProjectId, addBoqItem, updateBoqItem, deleteBoqItem } =
    useContractorData();

  const [searchQuery, setSearchQuery] = useState('');
  const [filterProject, setFilterProject] = useState<string>('all');
  const [executionFilter, setExecutionFilter] = useState<string>('All');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set<string>(['boq_01']));
  const [sortBy, setSortBy] = useState<string>('itemCode');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isPriceRevisionModalOpen, setIsPriceRevisionModalOpen] = useState(false);
  const [itemToEdit, setItemToEdit] = useState<ContractorBoqItem | null>(null);

  const [itemCode, setItemCode] = useState('05.01');
  const [designation, setDesignation] = useState('');
  const [unit, setUnit] = useState<ContractorBoqItem['unit']>(defaultBoqUnit);
  const [plannedQty, setPlannedQty] = useState('');
  const [unitPrice, setUnitPrice] = useState('');
  const [avenantReference, setAvenantReference] = useState('');
  const [showAvenantField, setShowAvenantField] = useState(false);
  const [targetProjectId, setTargetProjectId] = useState(projects[0]?.id || selectedProjectId);

  const [selectedItem, setSelectedItem] = useState<ContractorBoqItem | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [activeTab, setActiveTab] = useState<string>('poste');
  const [inspectorNotes, setInspectorNotes] = useState('');

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const activeItem = useMemo(() => {
    if (!selectedItem) return null;
    return boqItems.find((b) => b.id === selectedItem.id) || selectedItem;
  }, [selectedItem, boqItems]);

  useEffect(() => {
    setInspectorNotes(activeItem?.boqNotes || '');
  }, [activeItem?.id, activeItem?.boqNotes]);

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    boqItems.forEach((b) => {
      const br = resolveRecordBranch(b, branchesById, currentBranch, language);
      const key = br.id || br.name;
      map.set(key, (map.get(key) || 0) + 1);
    });
    return map;
  }, [boqItems, branchesById, currentBranch, language]);

  const branchOptions = useMemo(() => {
    const opts: Array<{ value: string; label: string; count: number }> = [
      { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: boqItems.length },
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
        count: branchCounts.get(currentBranch.id) || boqItems.length,
      });
    }
    return opts;
  }, [branches, branchCounts, currentBranch, boqItems.length, isAr, isEn]);

  const openCreateModal = useCallback(() => {
    if (!canEditBoq) return;
    setItemToEdit(null);
    setItemCode(`0${Math.floor(1 + Math.random() * 9)}.01`);
    setDesignation('');
    setUnit(defaultBoqUnit);
    setPlannedQty('');
    setUnitPrice('');
    setAvenantReference('');
    setShowAvenantField(false);
    setTargetProjectId(projects[0]?.id || selectedProjectId);
    setIsModalOpen(true);
  }, [canEditBoq, projects, selectedProjectId, defaultBoqUnit]);

  const openEditModal = useCallback((item: ContractorBoqItem) => {
    if (!canEditBoq) return;
    setItemToEdit(item);
    setItemCode(item.itemCode);
    setDesignation(item.designation);
    setUnit(item.unit);
    setPlannedQty(String(item.plannedQty));
    setUnitPrice(String(item.unitPriceDzd));
    setAvenantReference(item.avenantReference || '');
    setShowAvenantField(resolveInitialDisclosureState(true, [item.avenantReference]));
    setTargetProjectId(item.projectId);
    setIsModalOpen(true);
  }, [canEditBoq]);

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditBoq) return;
    if (!designation.trim()) {
      showToast(
        isAr ? 'يرجى إدخال توصيف البند' : 'Veuillez saisir la désignation du poste',
        'error'
      );
      return;
    }
    const activeAccountId = (itemToEdit?.accountId || currentBranch?.accountId || account?.id || '').trim();
    const activeBranchId = (itemToEdit?.branchId || currentBranch?.id || '').trim();
    if (!activeAccountId || !activeBranchId) {
      showToast({
        type: 'error',
        title: t('tenant_context_missing_title', language),
        message: t('tenant_context_missing_msg', language),
      });
      return;
    }
    const qty = parseFloat(plannedQty);
    const price = parseFloat(unitPrice);
    if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(price) || price < 0) {
      showToast(
        isAr ? 'يرجى إدخال كمية وسعر صحيحين' : 'Veuillez saisir une quantité et un prix unitaire valides',
        'error'
      );
      return;
    }
    const resolvedProjectId = targetProjectId || projects[0]?.id || '';
    if (itemToEdit) {
      const hasProjectDgps = dgps.some((d) => d.projectId === resolvedProjectId);
      const revCheck = validateBoqQuantityRevision({
        proposedPlannedQty: qty,
        executedQty: itemToEdit.executedQty,
        billedQty: itemToEdit.billedQty,
        projectHasDecomptes: hasProjectDgps,
      });
      if (!revCheck.allowed) {
        showToast(revCheck.message, 'error');
        return;
      }
    }
    const payload: ContractorBoqItem = {
      id: itemToEdit?.id || `boq_${Date.now()}`,
      accountId: activeAccountId,
      businessId: currentBusiness?.id || currentBranch?.businessId || '',
      branchId: activeBranchId,
      staffId: currentUser?.id || '',
      projectId: resolvedProjectId,
      lotCode: itemToEdit?.lotCode || 'LOT_01_GROS_OEUVRE',
      lotTitle: itemToEdit?.lotTitle || 'Travaux Principaux',
      itemCode: itemCode.trim(),
      designation: designation.trim(),
      unit,
      plannedQty: qty,
      executedQty: itemToEdit?.executedQty || 0,
      billedQty: itemToEdit?.billedQty || 0,
      unitPriceDzd: price,
      priceStudyMarginPct: itemToEdit?.priceStudyMarginPct,
      totalPlannedDzd: qty * price,
      totalExecutedDzd: (itemToEdit?.executedQty || 0) * price,
      isAdditionalWork: Boolean(avenantReference.trim()) || itemToEdit?.isAdditionalWork,
      avenantReference: avenantReference.trim() || undefined,
      boqNotes: itemToEdit?.boqNotes,
      createdAt: itemToEdit?.createdAt || new Date().toISOString(),
    };
    if (itemToEdit) {
      updateBoqItem(payload);
      if (selectedItem?.id === payload.id) setSelectedItem(payload);
    } else {
      addBoqItem(payload);
    }
    setIsModalOpen(false);
  };

  const completedCount = useMemo(
    () => boqItems.filter((i) => i.executedQty >= i.plannedQty && i.plannedQty > 0).length,
    [boqItems]
  );
  const inProgressCount = useMemo(
    () => boqItems.filter((i) => i.executedQty < i.plannedQty || i.plannedQty === 0).length,
    [boqItems]
  );

  const filteredItems = useMemo(() => {
    return boqItems.filter((item) => {
      if (filterProject !== 'all' && item.projectId !== filterProject) return false;
      if (executionFilter === 'Completed' && item.executedQty < item.plannedQty) return false;
      if (executionFilter === 'Pending' && item.executedQty >= item.plannedQty) return false;
      if (branchFilter !== 'All') {
        const b = resolveRecordBranch(item, branchesById, currentBranch, language);
        if (b.id !== branchFilter && b.name !== branchFilter) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesCode = item.itemCode.toLowerCase().includes(q);
        const matchesDesig = item.designation.toLowerCase().includes(q);
        if (!matchesCode && !matchesDesig) return false;
      }
      return true;
    });
  }, [
    boqItems,
    filterProject,
    executionFilter,
    branchFilter,
    searchQuery,
    branchesById,
    currentBranch,
    language,
  ]);

  const sortedItems = useMemo(() => {
    const list = [...filteredItems];
    list.sort((a, b) => {
      const aPinned = pinnedIds.has(a.id);
      const bPinned = pinnedIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;

      if (sortBy === 'itemCode') {
        const cmp = a.itemCode.localeCompare(b.itemCode);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortBy === 'designation') {
        const cmp = a.designation.localeCompare(b.designation);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortBy === 'branch') {
        const ba = resolveRecordBranch(a, branchesById, currentBranch, language).name;
        const bb = resolveRecordBranch(b, branchesById, currentBranch, language).name;
        const cmp = ba.localeCompare(bb);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortBy === 'quantities') {
        const cmp = (a.executedQty || 0) - (b.executedQty || 0);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortBy === 'totalPlanned') {
        const cmp = (a.totalPlannedDzd || 0) - (b.totalPlannedDzd || 0);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      return 0;
    });
    return list;
  }, [filteredItems, pinnedIds, sortBy, sortDir, branchesById, currentBranch, language]);

  const totalPlannedValue = useMemo(
    () => filteredItems.reduce((acc, item) => acc + item.totalPlannedDzd, 0),
    [filteredItems]
  );
  const totalExecutedValue = useMemo(
    () => filteredItems.reduce((acc, item) => acc + item.totalExecutedDzd, 0),
    [filteredItems]
  );

  const handleTogglePin = useCallback(
    (item: ContractorBoqItem) => {
      setPinnedIds((prev) => {
        const next = new Set(prev);
        const wasPinned = next.has(item.id);
        if (wasPinned) next.delete(item.id);
        else next.add(item.id);
        showToast(
          wasPinned
            ? isAr ? 'تم إلغاء التثبيت' : 'Poste désépinglé'
            : isAr ? 'تم تثبيت البند' : 'Poste épinglé',
          'info'
        );
        return next;
      });
    },
    [isAr]
  );

  const handleDelete = useCallback(
    (item: ContractorBoqItem) => {
      if (!canEditBoq) return;
      deleteBoqItem(item.id);
      if (selectedItem?.id === item.id) setSelectedItem(null);
    },
    [canEditBoq, deleteBoqItem, selectedItem]
  );

  const handleAdvanceExecution = useCallback(
    (item: ContractorBoqItem) => {
      if (!canEditBoq) return;
      const additional = Math.max(1, Math.round(item.plannedQty * 0.1));
      const nextExecuted = Math.min(item.plannedQty, item.executedQty + additional);
      const updated: ContractorBoqItem = {
        ...item,
        executedQty: nextExecuted,
        totalExecutedDzd: nextExecuted * item.unitPriceDzd,
      };
      updateBoqItem(updated);
      if (selectedItem?.id === item.id) setSelectedItem(updated);
    },
    [canEditBoq, updateBoqItem, selectedItem]
  );

  const handleExportCsv = useCallback(() => {
    const headers = [
      'Code Article',
      'Désignation',
      'Agence / Direction',
      'Unité',
      'Quantité Prévue',
      'Quantité Exécutée',
      `Prix Unitaire ${businessCurrency}`,
      `Total Prévu ${businessCurrency}`,
      `Total Exécuté ${businessCurrency}`,
    ];
    const rows = sortedItems.map((item) => {
      const b = resolveRecordBranch(item, branchesById, currentBranch, language);
      return [
        item.itemCode,
        item.designation,
        b.name,
        item.unit,
        item.plannedQty,
        item.executedQty,
        item.unitPriceDzd,
        item.totalPlannedDzd,
        item.totalExecutedDzd,
      ];
    });
    downloadCsvSafe(
      `bordereau_boq_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
    showToast(isAr ? 'تم تصدير ملف BOQ CSV' : 'Export CSV du bordereau généré', 'info');
  }, [sortedItems, branchesById, currentBranch, language, isAr, businessCurrency]);

  const handleSaveNotes = useCallback(
    (next: string) => {
      if (!canEditBoq || !activeItem) return;
      setInspectorNotes(next);
      const updated: ContractorBoqItem = { ...activeItem, boqNotes: next };
      updateBoqItem(updated);
      setSelectedItem(updated);
      showToast(isAr ? 'تم حفظ ملاحظات البند' : 'Notes de métré enregistrées', 'success');
    },
    [canEditBoq, activeItem, isAr, updateBoqItem]
  );

  const handleSelectItem = useCallback(
    (item: ContractorBoqItem, originEl?: HTMLElement | null) => {
      if (originEl) setDrawerOpenerEl(originEl);
      setSelectedItem(item);
      setActiveTab('poste');
    },
    []
  );

  const selectedProject =
    projects.find((p) => p.id === (filterProject !== 'all' ? filterProject : selectedProjectId)) ||
    projects[0];

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (filterProject !== 'all') count += 1;
    if (executionFilter !== 'All') count += 1;
    if (branchFilter !== 'All') count += 1;
    return count;
  }, [filterProject, executionFilter, branchFilter]);

  const activeChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (filterProject !== 'all') {
      const proj = projects.find((p) => p.id === filterProject);
      chips.push({
        key: 'project',
        label: proj?.projectCode || filterProject,
        onRemove: () => setFilterProject('all'),
      });
    }
    if (executionFilter !== 'All') {
      chips.push({
        key: 'execution',
        label: executionFilter === 'Completed' ? '100% Exécuté' : 'En Cours',
        onRemove: () => setExecutionFilter('All'),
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
  }, [filterProject, executionFilter, branchFilter, projects, branchOptions]);

  const resetAllFilters = useCallback(() => {
    setSearchQuery('');
    setFilterProject('all');
    setExecutionFilter('All');
    setBranchFilter('All');
  }, []);

  const filterSections = useMemo<KineticFilterSection[]>(
    () => [
      {
        id: 'project',
        kind: 'tiles',
        label: isAr ? 'المشروع / الورشة' : isEn ? 'Project' : 'Chantier',
        value: filterProject,
        onChange: setFilterProject,
        options: [
          { value: 'all', label: isAr ? 'جميع المشاريع' : 'Tous les chantiers', count: boqItems.length },
          ...projects.map((p) => ({
            value: p.id,
            label: p.projectCode,
            count: boqItems.filter((b) => b.projectId === p.id).length,
          })),
        ],
      },
      {
        id: 'execution',
        kind: 'segmented',
        label: isAr ? 'تقدم التنفيذ' : isEn ? 'Execution Progress' : 'Avancement Métré',
        value: executionFilter,
        onChange: setExecutionFilter,
        options: [
          { value: 'All', label: isAr ? 'الكل' : 'Tous', count: boqItems.length },
          { value: 'Pending', label: isAr ? 'جاري التنفيذ' : 'En Cours', count: inProgressCount },
          { value: 'Completed', label: isAr ? 'مكتمل 100%' : 'Achevés (100%)', count: completedCount },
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
    [
      isAr,
      isEn,
      filterProject,
      executionFilter,
      branchFilter,
      boqItems,
      projects,
      inProgressCount,
      completedCount,
      branchOptions,
    ]
  );

  const getRowMeta = useCallback(
    (item: ContractorBoqItem): Partial<KineticRowData> => {
      const b = resolveRecordBranch(item, branchesById, currentBranch, language);
      const pct = item.plannedQty > 0 ? Math.round((item.executedQty / item.plannedQty) * 100) : 0;
      const isOverrun = item.executedQty > item.plannedQty;
      const isDone = pct >= 100 && !isOverrun;
      return {
        subline: `${item.designation} · ${item.unit}`,
        categoryLabel: `Poste ${item.itemCode}`,
        statusLabel: isOverrun ? `+${pct - 100}% Avenant` : isDone ? 'Achevé' : `${pct}% exécuté`,
        statusVariant: isOverrun ? 'blocked' : isDone ? 'active' : 'warning',
        metricPrimary: formatMoney(item.totalExecutedDzd, businessCurrency),
        metricSecondary: `${item.executedQty}/${item.plannedQty} ${item.unit}`,
        detailCol1: {
          heading: isAr ? 'البند والفرع' : isEn ? 'Item & Branch' : 'Article & Agence',
          primaryText: `${item.itemCode} · ${item.unit}`,
          secondaryText: item.lotTitle || 'Travaux Principaux',
          tertiaryText: b.name,
        },
        detailCol2: {
          heading: isAr ? 'الكميات والتسعير' : isEn ? 'Quantities & Unit Price' : 'Métrés & PU',
          primaryText: `${item.executedQty} / ${item.plannedQty} ${item.unit} (${pct}%)`,
          secondaryText: `PU: ${formatMoney(item.unitPriceDzd, businessCurrency)}`,
          tertiaryText: `Prévu: ${formatMoney(item.totalPlannedDzd, businessCurrency)}`,
        },
        detailCol3: {
          heading: isAr ? 'المبلغ المنجز' : isEn ? 'Executed Value' : 'Valeur Exécutée',
          primaryText: formatMoney(item.totalExecutedDzd, businessCurrency),
          secondaryText: isOverrun ? 'Dépassement (Art. 136)' : 'Attachement conforme',
        },
      };
    },
    [branchesById, currentBranch, language, businessCurrency, isAr, isEn]
  );

  const getFanActions = useCallback(
    (item: ContractorBoqItem): KineticRowFanAction[] => [
      ...(canEditBoq
        ? [
            {
              id: 'advance',
              label: '+10%',
              icon: <TrendingUp size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => handleAdvanceExecution(item),
            },
            {
              id: 'edit',
              label: isAr ? 'تعديل' : isEn ? 'Edit' : 'Modifier',
              icon: <Edit size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => openEditModal(item),
            },
          ]
        : []),
      {
        id: 'open',
        label: isAr ? 'تفاصيل' : isEn ? 'Details' : 'Détails',
        icon: <ClipboardList size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: (e) => handleSelectItem(item, e.currentTarget),
      },
    ],
    [canEditBoq, handleAdvanceExecution, openEditModal, handleSelectItem, isAr, isEn]
  );

  const getDetailActions = useCallback(
    (item: ContractorBoqItem): KineticDetailAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'معاينة البند' : isEn ? 'Inspect' : 'Ouvrir fiche',
        icon: <ClipboardList size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => handleSelectItem(item),
      },
      ...(canEditBoq
        ? [
            {
              id: 'advance',
              label: isAr ? '+10% إنجاز' : '+10% Métré',
              icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><TrendingUp size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
              onClick: () => handleAdvanceExecution(item),
            },
            {
              id: 'edit',
              label: isAr ? 'تعديل' : isEn ? 'Edit' : 'Modifier',
              icon: <Edit size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => openEditModal(item),
            },
          ]
        : []),
    ],
    [canEditBoq, handleSelectItem, handleAdvanceExecution, openEditModal, isAr, isEn]
  );

  const columns: ColumnDefinition<ContractorBoqItem>[] = useMemo(
    () => [
      {
        key: 'itemCode',
        header: isAr ? 'كود البند' : 'N° Poste',
        width: '1.2*',
        sortable: true,
        renderCell: (item) => (
          <div className="flex items-center gap-2">
            <div
              data-sq="ctl-sm"
              data-sq-border="none"
              className="w-8 h-8 bg-orange-50 dark:bg-orange-950/40 text-[var(--brand-text)] flex items-center justify-center tabular-nums font-semibold t-small shrink-0"
            >
              <ClipboardList size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div className="tabular-nums font-semibold t-small text-[var(--ink)] flex items-center gap-2">
              {item.itemCode}
              {pinnedIds.has(item.id) && <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Pin size={20} strokeWidth={1.8} aria-hidden="true" /></span>}
            </div>
          </div>
        ),
      },
      {
        key: 'designation',
        header: isAr ? 'توصيف الأشغال' : 'Désignation des Travaux',
        width: '2.6*',
        sortable: true,
        renderCell: (item) => (
          <div className="min-w-0">
            <div className="font-semibold t-small text-[var(--ink)] line-clamp-2">
              {item.designation}
            </div>
            <div className="t-cap text-[var(--muted)]">
              Unité: {item.unit} • PU: {formatMoney(item.unitPriceDzd, businessCurrency)}
            </div>
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Agence',
        width: '1.3*',
        sortable: true,
        renderCell: (item) => {
          const b = resolveRecordBranch(item, branchesById, currentBranch, language);
          return (
            <div className="flex items-center gap-1 t-cap text-[var(--atr-ink-2)] truncate">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><MapPin size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
              <span className="truncate">{b.name}</span>
            </div>
          );
        },
      },
      {
        key: 'quantities',
        header: isAr ? 'الكمية المنفذة' : 'Avancement Quantitatif',
        width: '1.6*',
        sortable: true,
        renderCell: (item) => {
          const pct = item.plannedQty > 0 ? Math.round((item.executedQty / item.plannedQty) * 100) : 0;
          const isOverrun = item.executedQty > item.plannedQty;
          return (
            <div className="space-y-1 w-full max-w-[140px]">
              <div className="flex items-center justify-between t-cap">
                <span className="tabular-nums font-semibold text-[var(--ink)]">
                  {item.executedQty} / {item.plannedQty} {item.unit}
                </span>
                <span
                  className={`tabular-nums t-small font-semibold ${
                    isOverrun ? 'text-rose-600 dark:text-rose-400' : 'text-[var(--brand-text)]'
                  }`}
                >
                  {pct}%
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-[var(--chip)] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    isOverrun ? 'bg-rose-500' : 'bg-[var(--pri)]'
                  }`}
                  style={{ width: `${Math.min(100, pct)}%` }}
                />
              </div>
              {isOverrun && (
                <div className="flex items-center gap-1 t-small font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 px-1 py-1 rounded-[var(--r-check,6px)] w-fit">
                  <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
                  <span>+{pct - 100}% Dépassement</span>
                </div>
              )}
            </div>
          );
        },
      },
      {
        key: 'totalPlanned',
        header: isAr ? 'المبلغ التقديري' : 'Montant Prévu',
        width: '1.5*',
        sortable: true,
        renderCell: (item) => (
          <div>
            <div className="tabular-nums font-semibold t-small text-[var(--ink)]">
              {formatMoney(item.totalPlannedDzd, businessCurrency)}
            </div>
            <div className="t-cap text-emerald-600 dark:text-emerald-400 tabular-nums">
              Exécuté: {formatMoney(item.totalExecutedDzd, businessCurrency)}
            </div>
          </div>
        ),
      },
    ],
    [pinnedIds, isAr, isEn, branchesById, currentBranch, language, businessCurrency]
  );

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: boqItems.length > 0,
  });

  if (showSkeleton && (boqItems.length === 0 || networkMode === 'force_skeleton')) {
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
        onRetry={retryCloudSync || retry}
      />
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <ScreenHeaderBar
        icon={<ClipboardList size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={isAr ? 'الكميات' : isEn ? 'Estimates' : 'Devis'}
        primaryAction={
          canEditBoq
            ? {
                label: isAr ? 'إضافة بند' : isEn ? 'New Item' : 'Nouveau Poste',
                onClick: openCreateModal,
                dataAction: 'add-boq-item',
              }
            : undefined
        }
        secondaryActions={
          <AtriumButton
            variant="secondary"
            size="sm"
            onClick={() => setIsPriceRevisionModalOpen(true)}
            icon={<Calculator size={16} strokeWidth={2} aria-hidden="true" />}
          >
            {isAr ? 'مراجعة الأسعار (CCAG)' : 'Révision Prix CCAG'}
          </AtriumButton>
        }
      />

      <ScreenKpiBanner
        heading={
          isAr
            ? 'التقييم المالي والإنجاز الكمي للمشروع'
            : 'Suivi Budgétaire & Avancement Métré'
        }
        language={language}
        primaryCard={{
          label: isAr ? 'بنود قيد التنفيذ' : isEn ? 'In Execution' : 'Postes en Cours',
          badgeText: isAr ? 'جاري' : 'En Cours',
          count: inProgressCount,
          tone: 'terracotta',
          isActive: executionFilter === 'Pending',
          onToggle: () =>
            setExecutionFilter((prev) => (prev === 'Pending' ? 'All' : 'Pending')),
        }}
        secondaryCard={{
          label: isAr ? 'بنود منجزة 100%' : isEn ? 'Completed Items' : 'Postes Achevés (100%)',
          badgeText: isAr ? 'مكتمل' : 'Achevés',
          count: completedCount,
          tone: 'emerald',
          isActive: executionFilter === 'Completed',
          onToggle: () =>
            setExecutionFilter((prev) => (prev === 'Completed' ? 'All' : 'Completed')),
        }}
        darkCard={{
          label: isAr ? 'المتبقي للإنجاز (رصيد الصفقة)' : isEn ? 'Remaining BTP Balance' : 'Reste à Exécuter',
          badgeCount: totalExecutedValue,
          badgePrefix: 'Réalisé ',
          badgeSuffix: ` ${businessCurrency}`,
          formatBadgeValue: (v) => Math.round(v).toLocaleString(),
          valueCount: Math.max(0, totalPlannedValue - totalExecutedValue),
          formatValue: (v) => formatMoney(Math.round(v), businessCurrency),
          caption: isAr ? 'مطابق لدفتر الشروط' : 'Contrôlé au métré (Attachements)',
        }}
      />

      <ScreenPod>
        <ScreenCollectionToolbar
          title={
            isAr
              ? 'قائمة بنود المقايسة والتسعير التعاقدي'
              : 'Nomenclature des Postes & Relevés Métrés'
          }
          liveRegionText={`${sortedItems.length} ${isAr ? 'بند' : 'postes'}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={
            isAr ? 'بحث برقم البند أو التوصيف...' : 'Rechercher par code poste, désignation...'
          }
          statusOptions={[
            { value: 'All', label: isAr ? 'الكل' : 'Tous', count: boqItems.length },
            { value: 'Pending', label: isAr ? 'جاري' : 'En Cours', count: inProgressCount },
            { value: 'Completed', label: isAr ? 'مكتمل' : 'Achevés', count: completedCount },
          ]}
          statusValue={executionFilter}
          onStatusChange={setExecutionFilter}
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
        <UniversalDataCollection<ContractorBoqItem>
          hideToolbar
          items={sortedItems}
          columns={columns}
          keyExtractor={(item) => item.id}
          viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
          defaultViewMode={displayViewMode}
          selectedIds={canEditBoq ? selectedIds : undefined}
          onSelectionChange={canEditBoq ? setSelectedIds : undefined}
          bulkSecondaryAction={{
            label: isAr ? 'تصدير جدول المقايسة' : 'Exporter Postes BOQ',
            icon: <TrendingUp size={16} strokeWidth={2} aria-hidden="true" />,
            onClick: () => handleExportCsv(),
          }}
          onBulkDelete={canEditBoq ? (ids) => {
            const count = ids.size;
            runUndoBatch(
              {
                operationType: 'bulk',
                vertical: 'construction_contractor',
                affectedCount: count,
                summary: pickLocalizedText(language, {
                  fr: `${count} postes BOQ supprimés`,
                  en: `${count} BOQ items deleted`,
                  ar: `تم حذف ${count} بنود مقايسة`,
                }),
                toastTitle: pickLocalizedText(language, {
                  fr: 'Bordereau BOQ',
                  en: 'BOQ Schedule',
                  ar: 'المقايسة BOQ',
                }),
              },
              () => {
                ids.forEach((id) => deleteBoqItem(id));
              }
            );
            setSelectedIds(new Set<string>());
            if (selectedItem && ids.has(selectedItem.id)) setSelectedItem(null);
          } : undefined}
          isPinned={(item) => pinnedIds.has(item.id)}
          onTogglePin={handleTogglePin}
          sortBy={sortBy}
          sortDirection={sortDir}
          onSortChange={(field, dir) => {
            setSortBy(field);
            setSortDir(dir);
          }}
          openItemId={activeItem?.id || null}
          onItemClick={handleSelectItem}
          onViewDetails={handleSelectItem}
          getRowMeta={getRowMeta}
          getFanActions={getFanActions}
          getDetailActions={getDetailActions}
          onEdit={canEditBoq ? openEditModal : undefined}
          onDelete={canEditBoq ? handleDelete : undefined}
          emptyTitle={isAr ? 'لا توجد بنود' : 'Aucun poste BOQ trouvé'}
          emptyDescription={
            searchQuery
              ? isAr ? 'لا توجد نتائج مطابقة لبحثك' : 'Aucun article ne correspond à votre recherche'
              : isAr ? 'قم بإضافة أول بند إلى المقايسة' : 'Créez votre premier poste au bordereau'
          }
          primaryActionLabel={canEditBoq ? (isAr ? 'إضافة بند' : 'Nouveau Poste') : undefined}
          onAddFirstItem={canEditBoq ? openCreateModal : undefined}
          onResetFilters={resetAllFilters}
          hasActiveFilters={searchQuery.length > 0 || activeFiltersCount > 0}
          customActions={(item) =>
            canEditBoq
              ? [
                  {
                    id: 'advance',
                    label: isAr ? 'قيد إنجاز (+10%)' : 'Métré (+10%)',
                    icon: <TrendingUp size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => handleAdvanceExecution(item),
                  },
                ]
              : []
          }
        />
        </TabTransitionPanel>
      </ScreenPod>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={sortedItems.length}
        entityPluralLabel={isAr ? 'بنود' : 'postes BOQ'}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={resetAllFilters}
        sections={filterSections}
      />

      <KineticSlideOverInspector
        isOpen={Boolean(activeItem)}
        item={activeItem}
        allItems={sortedItems}
        keyExtractor={(item) => item.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activeItem ? `Poste ${activeItem.itemCode}` : ''}
        subtitle={activeItem?.designation}
        categoryLabel={activeItem?.lotTitle || 'Bordereau BOQ'}
        avatarText={(activeItem?.itemCode || 'BQ').replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || 'BQ'}
        branchName={
          activeItem
            ? resolveRecordBranch(activeItem, branchesById, currentBranch, language).name
            : undefined
        }
        statusLabel={
          activeItem && activeItem.plannedQty > 0
            ? `${Math.round((activeItem.executedQty / activeItem.plannedQty) * 100)}%`
            : '0%'
        }
        statusClassName={
          activeItem && activeItem.executedQty > activeItem.plannedQty
            ? 'bg-[var(--danger-bg)] text-[var(--danger-fg)]'
            : activeItem && activeItem.executedQty >= activeItem.plannedQty
            ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
            : 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
        }
        tabs={[
          { id: 'poste', label: isAr ? 'البند' : 'Fiche Poste' },
          { id: 'quantites', label: isAr ? 'الكميات والمبالغ' : 'Métrés & Devis' },
          { id: 'notes', label: isAr ? 'الملاحظات' : 'Consignes' },
        ]}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onSelectItem={(item) => handleSelectItem(item)}
        onClose={() => setSelectedItem(null)}
        onDelete={canEditBoq ? handleDelete : undefined}
        holdToDelete
        renderBody={(item, tab) => {
          const pct = item.plannedQty > 0 ? Math.round((item.executedQty / item.plannedQty) * 100) : 0;
          const isOverrun = item.executedQty > item.plannedQty;

          if (tab === 'quantites') {
            return (
              <>
                <InspectorSection index={0}>
                  <InspectorBigStat
                    value={formatMoney(item.totalExecutedDzd, businessCurrency)}
                    tone={isOverrun ? 'danger' : pct >= 100 ? 'ok' : 'accent'}
                    caption={`Prévu contractuel: ${formatMoney(item.totalPlannedDzd, businessCurrency)}`}
                    action={canEditBoq ? {
                      label: isAr ? 'قيد إنجاز (+10%)' : 'Enregistrer +10% métré',
                      onClick: () => handleAdvanceExecution(item),
                    } : undefined}
                  />
                </InspectorSection>

                <InspectorSection index={1} title={isAr ? 'تقدم الكميات' : 'Avancement Quantitatif'}>
                  <InspectorCard>
                    <InspectorKeyValue label="Quantité prévue" value={`${item.plannedQty} ${item.unit}`} />
                    <InspectorKeyValue label="Quantité constatée" value={`${item.executedQty} ${item.unit}`} tone={isOverrun ? 'danger' : 'ok'} />
                    <InspectorKeyValue label="Quantité facturée (DGP)" value={`${item.billedQty || 0} ${item.unit}`} />
                    {item.avenantReference && (
                      <InspectorKeyValue label="Référence avenant" value={item.avenantReference} />
                    )}
                    <InspectorKeyValue label="Taux d'exécution" value={`${pct}%`} tone={isOverrun ? 'danger' : 'accent'} isLast />
                    <InspectorProgressBar
                      percent={Math.min(100, pct)}
                      tone={isOverrun ? 'danger' : pct >= 100 ? 'ok' : 'accent'}
                      animateKey={item.id}
                    />
                  </InspectorCard>
                </InspectorSection>

                {isOverrun && (
                  <InspectorSection index={2} title="Alerte Décret 15-247 (Art. 136)">
                    <InspectorCard>
                      <InspectorKeyValue label="Dépassement" value={`+${pct - 100}%`} tone="danger" />
                      <InspectorKeyValue label="Action requise" value="Avenant Commission Marchés" mono={false} isLast />
                    </InspectorCard>
                  </InspectorSection>
                )}
              </>
            );
          }

          if (tab === 'notes') {
            return (
              <InspectorSection index={0} title={isAr ? 'ملاحظات المتر' : 'Observations & Relevés Géomètre'}>
                <InspectorNotesField
                  value={inspectorNotes}
                  onSave={canEditBoq ? handleSaveNotes : undefined}
                  placeholder="Noter les relevés géomètre, tolérances d'épaisseur, validation maître d'œuvre..."
                />
              </InspectorSection>
            );
          }

          return (
            <>
              <InspectorSection index={0} title={isAr ? 'إجراءات سريعة' : 'Actions rapides'}>
                <InspectorQuickActions
                  actions={[
                    ...(canEditBoq
                      ? [
                          {
                            id: 'advance',
                            label: '+10% Métré',
                            icon: <TrendingUp size={16} strokeWidth={2} aria-hidden="true" />,
                            primary: true,
                            onClick: () => handleAdvanceExecution(item),
                          },
                          {
                            id: 'edit',
                            label: isAr ? 'تعديل' : 'Modifier',
                            icon: <Edit size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => openEditModal(item),
                          },
                        ]
                      : []),
                    {
                      id: 'pin',
                      label: pinnedIds.has(item.id) ? 'Désépingler' : 'Épingler',
                      icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => handleTogglePin(item),
                    },
                    {
                      id: 'revision',
                      label: 'Révision CCAG',
                      icon: <Calculator size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => setIsPriceRevisionModalOpen(true),
                    },
                  ]}
                />
              </InspectorSection>

              <InspectorSection index={1} title={isAr ? 'بطاقة البند' : 'Caractéristiques du Poste'}>
                <InspectorCard>
                  <InspectorKeyValue label="Numéro d’article" value={item.itemCode} copyText={item.itemCode} />
                  <InspectorKeyValue label="Désignation" value={item.designation} mono={false} />
                  <InspectorKeyValue label="Unité de mesure" value={item.unit} />
                  <InspectorKeyValue label="Prix unitaire bordereau" value={formatMoney(item.unitPriceDzd, businessCurrency)} tone="accent" isLast />
                </InspectorCard>
              </InspectorSection>
            </>
          );
        }}
      />

      <KineticModalShell
        isOpen={isModalOpen}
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
                data-sq="tile"
                data-sq-border="none"
                className="w-9 h-9 bg-orange-50 dark:bg-orange-950/40 text-[var(--brand-text)] flex items-center justify-center font-semibold shrink-0"
              >
                <ClipboardList size={20} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <div>
                <h2 className="t-card font-semibold text-[var(--ink)]">
                  {itemToEdit
                    ? isAr ? 'تعديل بند المقايسة' : 'Modifier le Poste BOQ'
                    : isAr ? 'إضافة بند إلى الكشف التقديري' : 'Nouveau Poste au Bordereau BOQ'}
                </h2>
              </div>
            </div>
            <button
              type="button"
              aria-label={isAr ? 'إغلاق' : 'Fermer'}
              onClick={() => setIsModalOpen(false)}
              className="p-2 rounded-full text-[var(--muted)] hover:text-[var(--ink)] hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          <form id="contractor-boq-form" onSubmit={handleSaveModal} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-5">
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelInput
                  field="itemCode"
                  width="100%"
                  height={40}
                  corner={12}
                  label={isAr ? 'رقم / كود البند *' : 'Code Poste / Article *'}
                  placeholder="01.01"
                  value={itemCode}
                  onChange={setItemCode}
                  required
                />
                <LabelSelect
                  field="unit"
                  width="100%"
                  height={40}
                  corner={12}
                  label={isAr ? 'الوحدة' : 'Unité de Mesure'}
                  value={unit}
                  onChange={(v) => setUnit(v as ContractorBoqItem['unit'])}
                  options={[
                    { value: 'm3', label: 'm³ (Mètre cube)' },
                    { value: 'm2', label: 'm² (Mètre carré)' },
                    { value: 'ml', label: 'ml (Mètre linéaire)' },
                    { value: 'kg', label: 'kg (Kilogramme)' },
                    { value: 'ton', label: 'Tonne' },
                    { value: 'unit', label: 'Unité' },
                    { value: 'forfait', label: 'Forfait' },
                  ]}
                />
              </div>
              <LabelInput
                field="designation"
                width="100%"
                height={40}
                corner={12}
                label={isAr ? 'توصيف الأشغال والمواد *' : 'Désignation des Travaux *'}
                placeholder="Ex: Béton armé dosé à 350 kg/m3 pour semelles"
                value={designation}
                onChange={setDesignation}
                required
              />
            </div>

            <div className="pt-4 border-t border-[var(--atr-divider)] space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelInput
                  field="plannedQty"
                  width="100%"
                  height={40}
                  corner={12}
                  label={isAr ? 'الكمية التعاقدية المخططة' : 'Quantité Prévue'}
                  type="number"
                  placeholder="100"
                  value={plannedQty}
                  onChange={setPlannedQty}
                  required
                />
                <LabelInput
                  field="unitPrice"
                  width="100%"
                  height={40}
                  corner={12}
                  label={isAr ? `السعر الأحادي (${businessCurrency})` : `Prix Unitaire (${businessCurrency})`}
                  type="number"
                  placeholder="3500"
                  value={unitPrice}
                  onChange={setUnitPrice}
                  required
                />
              </div>

              <button
                type="button"
                onClick={() => setShowAvenantField((v) => !v)}
                aria-expanded={showAvenantField}
                className="w-full flex items-center justify-between gap-2 py-2 text-start cursor-pointer group"
              >
                <span className="t-cap font-semibold text-[var(--brand-text)] group-hover:underline">
                  {isAr ? 'مرجع الملحق التعاقدي (اختياري)' : 'Référence avenant marché (optionnel)'}
                </span>
                <span className="inline-flex items-center gap-2 t-cap text-[var(--muted)]">
                  {!showAvenantField && (
                    <span className="truncate max-w-[160px]">
                      {formatDisclosureSummary([avenantReference.trim()], isAr ? 'غير محدد' : 'Optionnel')}
                    </span>
                  )}
                  {showAvenantField ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                </span>
              </button>

              {showAvenantField && (
                <LabelInput
                  field="avenantReference"
                  width="100%"
                  height={40}
                  corner={12}
                  label={isAr ? 'مرجع الملحق التعاقدي' : 'Référence Avenant'}
                  placeholder="Ex: AVN-01"
                  value={avenantReference}
                  onChange={setAvenantReference}
                />
              )}
            </div>
          </form>

          <div className="shrink-0 px-6 py-4 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex items-center justify-end gap-2">
            <Button
              type="button"
              tone="soft"
              size={40}
              onClick={() => setIsModalOpen(false)}
            >
              {isAr ? 'إلغاء' : 'Annuler'}
            </Button>
            <Button form="contractor-boq-form" tone="accent" size={40} type="submit">
              {itemToEdit
                ? isAr ? 'حفظ التعديلات' : 'Enregistrer'
                : isAr ? 'إضافة البند' : 'Ajouter au Bordereau'}
            </Button>
          </div>
        </div>
      </KineticModalShell>

      <PriceRevisionModal
        isOpen={isPriceRevisionModalOpen && Boolean(selectedProject)}
        onClose={() => setIsPriceRevisionModalOpen(false)}
        project={selectedProject}
      />
    </div>
  );
};
