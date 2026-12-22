import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import {
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentPmProjectsFromState,
  selectCurrentPmPrintOrdersFromState,
  selectCurrentPmBatDeliverablesFromState,
  useAtriumActions,
} from '../../../services/store';
import { storageService, validateFileForBucket } from '../../../lib/supabase';
import { inspectBatFile, BatMetadataResult } from '../../../utils/batMetadata';
import { isNonPrintProjectPreset } from '../../../utils/projectDepth';
import { runUndoBatch } from '../../../services/undoEngine';
import { PMBatDeliverable } from '../../../types/index';
import {
  Palette,
  UploadCloud,
  CheckCircle,
  FileCheck2,
  Layers,
  FileText,
  Download,
  Eye,
  Pin,
  Trash2,
  X,
  Check,
  ShieldAlert,
} from 'lucide-react';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { FilterSelect } from '../../ui/FilterSelect';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { LiveSwitch } from '../../ui/live/LiveSwitch';
import { AtriumButton } from '../../ui/AtriumButton';
import { useTranslation } from '../../../utils/useTranslation';
import { useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { SkeletonKanbanPipeline, SkeletonCollectionScreen } from '../../ui/skeleton/StructuralSkeletons';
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
  KineticModalShell,
  KineticSlideOverInspector,
  InspectorSection,
  InspectorQuickActions,
  InspectorCard,
  InspectorKeyValue,
  InspectorBigStat,
  InspectorWideButton,
  KineticRowMeta,
  KineticRowFanAction,
  KineticDetailAction,
  KineticStatusVariant,
  ListAdvancedMenuButton,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
  useRetainedModalValue,
} from '../../ui/kinetic';
import { useGuideEnsureTab } from '../../../guide/useGuideEnsureTab';

interface ProjectCreaViewProps {
  initialTab?: 'demandes' | 'kanban' | 'production' | 'upload' | 'briefs';
}

const getBatStatusBadge = (
  status: PMBatDeliverable['approvalStatus'],
  language: string
): { label: string; variant: KineticStatusVariant; pillClass: string } => {
  const isAr = language === 'ar';
  if (status === 'approved') {
    return {
      label: isAr ? 'معتمد للطباعة' : 'Validé BAT',
      variant: 'active',
      pillClass:
        'bg-[var(--ok-bg)] text-[var(--ok-fg)]',
    };
  }
  if (status === 'revision_requested') {
    return {
      label: isAr ? 'مطلوب تعديل' : 'Corrections',
      variant: 'blocked',
      pillClass:
        'bg-[var(--danger-bg)] text-[var(--danger-fg)]',
    };
  }
  return {
    label: isAr ? 'قيد المراجعة' : 'En Revue CDP',
    variant: 'warning',
    pillClass:
      'bg-[var(--warn-bg)] text-[var(--warn-fg)]',
  };
};

export const ProjectCreaView: React.FC<ProjectCreaViewProps> = ({ initialTab }) => {
  const { t, language, isRtl } = useTranslation();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const {
    account,
    currentUser,
    currentBusinessId,
    businessConfig,
    currentBranch,
    branches,
    activePmRole,
    pmProjects,
    pmPrintOrders,
    pmBatDeliverables,
    activePmSubScreen,
    isSyncing,
    networkMode,
    lastSyncedAt,
  } = useAtriumSelector(
    (s) => ({
      account: s.account,
      currentUser: s.currentUser,
      currentBusinessId: s.currentBusinessId,
      businessConfig: selectCurrentBusinessConfigFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      branches: s.branches,
      activePmRole: s.activePmRole,
      pmProjects: selectCurrentPmProjectsFromState(s),
      pmPrintOrders: selectCurrentPmPrintOrdersFromState(s),
      pmBatDeliverables: selectCurrentPmBatDeliverablesFromState(s),
      activePmSubScreen: s.activePmSubScreen || 'dashboard',
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      lastSyncedAt: s.lastSyncedAt,
    }),
    shallowEqualObjects
  );
  const {
    addPmBatDeliverable,
    updatePmPrintOrderStatus,
    reviewPmBatDeliverable,
    batchReviewPmBatDeliverables,
    batchDeletePmBatDeliverables,
    setActivePmSubScreen,
    retryCloudSync,
  } = useAtriumActions();
  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);
  const pmCapabilities = useMemo(
    () =>
      resolveCategoryCapabilities(
        'project_milestone',
        activePmRole || currentUser?.role,
        businessConfig
      ),
    [activePmRole, currentUser?.role, businessConfig]
  );
  const batProofingEnabled = pmCapabilities.isModuleEnabled('bat_proofing');

  const CREA_VALID_TABS = ['upload', 'livrables', 'production', 'briefs', 'demandes', 'kanban'] as const;
  const resolvedSubTab = CREA_VALID_TABS.includes(
    activePmSubScreen as (typeof CREA_VALID_TABS)[number]
  )
    ? activePmSubScreen
    : initialTab || 'kanban';

  const rawTab =
    resolvedSubTab === 'upload' || resolvedSubTab === 'livrables'
      ? 'upload'
      : resolvedSubTab === 'production'
      ? 'production'
      : resolvedSubTab === 'briefs'
      ? 'briefs'
      : resolvedSubTab === 'demandes'
      ? 'demandes'
      : 'kanban';
  const activeTab =
    rawTab === 'upload' && (isReadOnlyAuditor || !batProofingEnabled)
      ? 'kanban'
      : !batProofingEnabled && rawTab === 'production'
      ? 'kanban'
      : rawTab;
  const tabTransition = useTabTransition(activeTab, { kind: 'bead' });
  const displayTab = tabTransition.activeTab;

  const setActiveTab = useCallback(
    (tab: string) => {
      setActivePmSubScreen(tab);
    },
    [setActivePmSubScreen]
  );

  useGuideEnsureTab(
    ['registrations', 'pm_crea_kanban', 'pm_crea_production', 'pm_crea_upload', 'pm_crea_briefs'],
    ['demandes', 'kanban', 'production', 'upload', 'briefs'],
    setActiveTab
  );

  const prevInitialTabRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (initialTab && prevInitialTabRef.current !== initialTab) {
      prevInitialTabRef.current = initialTab;
      setActivePmSubScreen(initialTab);
    }
  }, [initialTab, setActivePmSubScreen]);

  const [selectedProjectId, setSelectedProjectId] = useState(pmProjects[0]?.id || '');
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [selectedPreviewBat, setSelectedPreviewBat] = useState<PMBatDeliverable | null>(null);
  const [artworkTitle, setArtworkTitle] = useState('');
  const [fileFormat, setFileFormat] = useState('pdf');
  const [colorSpace, setColorSpace] = useState('CMJN');
  const [resolutionDpi, setResolutionDpi] = useState('');
  const [hasBleedIncluded, setHasBleedIncluded] = useState(false);
  const [batFile, setBatFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [batMetaResult, setBatMetaResult] = useState<BatMetadataResult | null>(null);
  const [isUploadingBat, setIsUploadingBat] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState(false);

  // Production collection state
  const [creaSearch, setCreaSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [formatFilter, setFormatFilter] = useState('All');
  const [colorFilter, setColorFilter] = useState('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.activeTab;
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterBtnRef = useRef<HTMLButtonElement | null>(null);

  const [selectedBatIds, setSelectedBatIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedBatIds, setPinnedBatIds] = useState<Set<string>>(() => new Set<string>());
  const [batSortBy, setBatSortBy] = useState('title');
  const [batSortDir, setBatSortDir] = useState<'asc' | 'desc'>('asc');

  const [inspectedBat, setInspectedBat] = useState<PMBatDeliverable | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);

  const activeInspectedBat = useMemo(() => {
    if (!inspectedBat) return null;
    return pmBatDeliverables.find((b) => b.id === inspectedBat.id) || null;
  }, [inspectedBat, pmBatDeliverables]);

  const selectedProject = pmProjects.find((p) => p.id === selectedProjectId) || pmProjects[0];

  const isNonPrintProject = isNonPrintProjectPreset(
    businessConfig?.onboardingContext?.selectedTradeId,
    selectedProject?.isNonPrintPreset
  );

  const [deliverableKind, setDeliverableKind] = useState<
    NonNullable<PMBatDeliverable['deliverableKind']>
  >(() => (isNonPrintProject ? 'digital_asset' : 'print_bat'));

  const isNonPrintMode = isNonPrintProject || deliverableKind !== 'print_bat';

  const cmjnCompliantPct = useMemo(
    () =>
      pmBatDeliverables.length > 0
        ? Math.round(
            (pmBatDeliverables.filter((b) => b.colorSpace === 'CMJN' && b.resolutionDpi >= 300)
              .length /
              pmBatDeliverables.length) *
              100
          )
        : 100,
    [pmBatDeliverables]
  );

  const filteredDeliverables = useMemo(() => {
    return pmBatDeliverables.filter((b) => {
      const q = creaSearch.toLowerCase().trim();
      const matchQ =
        !q ||
        b.title.toLowerCase().includes(q) ||
        b.projectTitle.toLowerCase().includes(q) ||
        b.fileFormat.toLowerCase().includes(q);
      const matchStatus = statusFilter === 'all' || b.approvalStatus === statusFilter;
      const matchFmt = formatFilter === 'All' || b.fileFormat === formatFilter;
      const matchColor = colorFilter === 'All' || b.colorSpace === colorFilter;
      return matchQ && matchStatus && matchFmt && matchColor;
    });
  }, [pmBatDeliverables, creaSearch, statusFilter, formatFilter, colorFilter]);

  const sortedDeliverables = useMemo(() => {
    return [...filteredDeliverables].sort((a, b) => {
      const aPinned = pinnedBatIds.has(a.id);
      const bPinned = pinnedBatIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;
      if (batSortBy === 'title') {
        const cmp = a.title.localeCompare(b.title);
        return batSortDir === 'asc' ? cmp : -cmp;
      }
      if (batSortBy === 'project') {
        const cmp = a.projectTitle.localeCompare(b.projectTitle);
        return batSortDir === 'asc' ? cmp : -cmp;
      }
      if (batSortBy === 'version') {
        return batSortDir === 'asc' ? a.version - b.version : b.version - a.version;
      }
      return 0;
    });
  }, [filteredDeliverables, pinnedBatIds, batSortBy, batSortDir]);

  const activeFiltersCount = useMemo(() => {
    let c = 0;
    if (statusFilter !== 'all') c += 1;
    if (formatFilter !== 'All') c += 1;
    if (colorFilter !== 'All') c += 1;
    return c;
  }, [statusFilter, formatFilter, colorFilter]);

  const activeChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (statusFilter !== 'all') {
      chips.push({
        key: 'status',
        label: getBatStatusBadge(statusFilter as PMBatDeliverable['approvalStatus'], language).label,
        onRemove: () => setStatusFilter('all'),
      });
    }
    if (formatFilter !== 'All') {
      chips.push({
        key: 'format',
        label: formatFilter.toUpperCase(),
        onRemove: () => setFormatFilter('All'),
      });
    }
    if (colorFilter !== 'All') {
      chips.push({
        key: 'color',
        label: colorFilter,
        onRemove: () => setColorFilter('All'),
      });
    }
    return chips;
  }, [statusFilter, formatFilter, colorFilter, language]);

  const resetFilters = useCallback(() => {
    setCreaSearch('');
    setStatusFilter('all');
    setFormatFilter('All');
    setColorFilter('All');
  }, []);

  const filterSections = useMemo<KineticFilterSection[]>(
    () => [
      {
        id: 'status',
        kind: 'segmented',
        label: isAr ? 'حالة الاعتماد' : 'Statut Validation BAT',
        value: statusFilter,
        resetValue: 'all',
        onChange: setStatusFilter,
        options: [
          { value: 'all', label: isAr ? 'الكل' : 'Tous', count: pmBatDeliverables.length },
          {
            value: 'pending_review',
            label: isAr ? 'قيد المراجعة' : 'En Revue',
            count: pmBatDeliverables.filter((b) => b.approvalStatus === 'pending_review').length,
          },
          {
            value: 'approved',
            label: isAr ? 'معتمد' : 'Validés',
            count: pmBatDeliverables.filter((b) => b.approvalStatus === 'approved').length,
          },
          {
            value: 'revision_requested',
            label: isAr ? 'تعديل' : 'Corrections',
            count: pmBatDeliverables.filter((b) => b.approvalStatus === 'revision_requested').length,
          },
        ],
      },
      {
        id: 'format',
        kind: 'segmented',
        label: isAr ? 'صيغة الملف' : 'Format Fichier',
        value: formatFilter,
        resetValue: 'All',
        onChange: setFormatFilter,
        options: [
          { value: 'All', label: isAr ? 'الكل' : 'Tous' },
          { value: 'pdf', label: 'PDF' },
          { value: 'ai', label: 'AI' },
          { value: 'psd', label: 'PSD' },
          { value: 'tiff', label: 'TIFF' },
        ],
      },
      {
        id: 'color',
        kind: 'segmented',
        label: isAr ? 'نظام الألوان' : 'Espace Colorimétrique',
        value: colorFilter,
        resetValue: 'All',
        onChange: setColorFilter,
        options: [
          { value: 'All', label: isAr ? 'الكل' : 'Tous' },
          { value: 'CMJN', label: 'CMJN (Print)' },
          { value: 'RVB', label: 'RVB' },
        ],
      },
    ],
    [isAr, statusFilter, formatFilter, colorFilter, pmBatDeliverables]
  );

  const handleTogglePin = useCallback(
    (bat: PMBatDeliverable) => {
      setPinnedBatIds((prev) => {
        const next = new Set(prev);
        const wasPinned = next.has(bat.id);
        if (wasPinned) next.delete(bat.id);
        else next.add(bat.id);
        showToast(wasPinned ? 'BAT désépinglé' : 'BAT épinglé', 'info');
        return next;
      });
    },
    []
  );

  const handleSelectBat = useCallback((bat: PMBatDeliverable, originEl?: HTMLElement | null) => {
    if (originEl) setDrawerOpenerEl(originEl);
    setInspectedBat(bat);
  }, []);

  const handleExportBatCsv = useCallback(() => {
    const headers = [
      'Livrable',
      'Campagne',
      'Format',
      'Espace Couleur',
      'Résolution DPI',
      'Version',
      'Statut BAT',
    ];
    const rows = sortedDeliverables.map((b) => [
      b.title,
      b.projectTitle,
      b.fileFormat,
      b.colorSpace,
      b.resolutionDpi,
      b.versionCode,
      b.approvalStatus,
    ]);
    downloadCsvSafe(
      `livrables_bat_crea_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
    showToast('Export CSV des livrables BAT généré', 'info');
  }, [sortedDeliverables]);

  const batColumns = useMemo<ColumnDefinition<PMBatDeliverable>[]>(
    () => [
      {
        key: 'title',
        header: 'Fichier & Version BAT',
        width: '2.5*',
        minWidth: '220px',
        sortable: true,
        renderCell: (bat) => {
          const isPinned = pinnedBatIds.has(bat.id);
          return (
            <div className="flex items-center gap-2">
              {bat.previewUrl ? (
                <img
                  src={bat.previewUrl}
                  alt={bat.title}
                  width={36}
                  height={36}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-[var(--r-ctl-sm,10px)] object-cover shrink-0 bg-[var(--chip)]"
                />
              ) : (
                <div className="w-9 h-9 rounded-[var(--r-ctl-sm,10px)] shrink-0 bg-[var(--chip)] flex items-center justify-center text-[var(--muted)]">
                  <FileText size={20} strokeWidth={1.8} aria-hidden="true" />
                </div>
              )}
              <div className="min-w-0">
                <div className="font-semibold t-small text-[var(--ink)] truncate max-w-[190px] flex items-center gap-1">
                  {bat.title}
                  {isPinned && <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Pin size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>}
                </div>
                <div className="t-cap text-[var(--muted)] tabular-nums">
                  {bat.versionCode} · {bat.fileFormat.toUpperCase()}
                  {bat.metadataStatus === 'manual / unverified' ? ' · manual / unverified' : ''}
                </div>
              </div>
            </div>
          );
        },
      },
      {
        key: 'project',
        header: 'Campagne',
        width: '2*',
        minWidth: '180px',
        sortable: true,
        renderCell: (bat) => (
          <div className="t-small text-[var(--atr-ink-2)] font-medium truncate max-w-[170px]">
            {bat.projectTitle}
          </div>
        ),
      },
      {
        key: 'specs',
        header: 'Spécifications Imprimeur',
        width: '1.8*',
        minWidth: '180px',
        renderCell: (bat) => (
          <div className="flex items-center gap-2 t-cap tabular-nums">
            <span
              className={`px-2 py-1 rounded-[var(--r-check,6px)] font-semibold ${
                bat.colorSpace === 'CMJN'
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-red-100 text-red-700'
              }`}
            >
              {bat.colorSpace}
            </span>
            <span className="text-[var(--muted)]">·</span>
            <span className="text-[var(--atr-ink-2)]">{bat.resolutionDpi} DPI</span>
            <span className="text-[var(--muted)]">·</span>
            <span className="text-[var(--muted)]">+{bat.bleedMm}mm</span>
          </div>
        ),
      },
      {
        key: 'status',
        header: 'Statut Validation',
        width: '1.5*',
        minWidth: '150px',
        align: 'center',
        renderCell: (bat) => {
          const badge = getBatStatusBadge(bat.approvalStatus, language);
          return (
            <span className={`inline-flex px-2.5 py-1 rounded-[var(--r-check,6px)] t-small font-semibold ${badge.pillClass}`}>
              {badge.label}
            </span>
          );
        },
      },
    ],
    [pinnedBatIds, language]
  );

  const getRowMeta = useCallback(
    (bat: PMBatDeliverable): KineticRowMeta => {
      const badge = getBatStatusBadge(bat.approvalStatus, language);
      const branch = resolveRecordBranch(bat, branchesById, currentBranch, language);
      return {
        title: bat.title,
        subline: `${bat.projectTitle} · ${bat.versionCode}`,
        avatarText: bat.fileFormat.toUpperCase().slice(0, 2),
        categoryLabel: bat.fileFormat.toUpperCase(),
        statusLabel: badge.label,
        statusVariant: badge.variant,
        metricPrimary: `${bat.colorSpace} · ${bat.resolutionDpi} DPI`,
        metricSecondary: `Fond perdu +${bat.bleedMm}mm`,
        branchName: branch.name,
        isPinned: pinnedBatIds.has(bat.id),
        detailCol1: { heading: 'Colorimétrie', primaryText: bat.colorSpace },
        detailCol2: { heading: 'Résolution', primaryText: `${bat.resolutionDpi} DPI` },
        detailCol3: { heading: 'Fond Perdu', primaryText: `+${bat.bleedMm} mm` },
      };
    },
    [language, branchesById, currentBranch, pinnedBatIds]
  );

  const getFanActions = useCallback(
    (bat: PMBatDeliverable): KineticRowFanAction<PMBatDeliverable>[] => [
      {
        id: 'preview',
        label: isAr ? 'معاينة' : 'Aperçu',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => setSelectedPreviewBat(bat),
      },
      ...(!isReadOnlyAuditor && batProofingEnabled && bat.approvalStatus !== 'approved'
        ? [
            {
              id: 'approve',
              label: isAr ? 'اعتماد' : 'Valider BAT',
              icon: <Check size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => {
                reviewPmBatDeliverable(bat.id, 'approved');
              },
            },
          ]
        : []),
      {
        id: 'pin',
        label: pinnedBatIds.has(bat.id) ? 'Détacher' : 'Épingler',
        icon: <Pin size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => handleTogglePin(bat),
      },
    ],
    [isAr, pinnedBatIds, reviewPmBatDeliverable, handleTogglePin, isReadOnlyAuditor, batProofingEnabled]
  );

  const getDetailActions = useCallback(
    (bat: PMBatDeliverable): KineticDetailAction[] => [
      {
        id: 'preview',
        label: isAr ? 'فتح المعاينة' : 'Plein Écran',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => setSelectedPreviewBat(bat),
      },
      ...(!isReadOnlyAuditor && batProofingEnabled
        ? [
            {
              id: 'approve',
              label: isAr ? 'اعتماد BAT' : 'Valider BAT',
              icon: <CheckCircle size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => {
                reviewPmBatDeliverable(bat.id, 'approved');
              },
            },
          ]
        : []),
    ],
    [isAr, reviewPmBatDeliverable, isReadOnlyAuditor, batProofingEnabled]
  );

  const handleBatFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    if (!file) {
      setBatFile(null);
      setPreviewUrl('');
      setBatMetaResult(null);
      return;
    }
    const check = validateFileForBucket('bat-deliverables', file);
    if (!check.valid) {
      showToast({
        type: 'warning',
        title: isAr ? 'ملف غير مدعوم' : isEn ? 'Unsupported BAT file' : 'Fichier BAT invalide',
        message: check.reason,
      });
      e.target.value = '';
      return;
    }
    setBatFile(file);
    if (!artworkTitle.trim()) {
      setArtworkTitle(file.name.replace(/\.[^/.]+$/, ''));
    }

    const meta = await inspectBatFile(file);
    setBatMetaResult(meta);
    setFileFormat(meta.fileFormat);
    if (meta.colorSpace) {
      setColorSpace(meta.colorSpace);
    }
    if (meta.resolutionDpi !== null) {
      setResolutionDpi(String(meta.resolutionDpi));
    } else {
      setResolutionDpi('');
    }
    if (meta.hasBleedIncluded !== null) {
      setHasBleedIncluded(meta.hasBleedIncluded);
    }

    const isBrowserRaster =
      file.type.startsWith('image/') && file.type !== 'image/tiff' && typeof FileReader !== 'undefined';
    if (isBrowserRaster) {
      const reader = new FileReader();
      reader.onload = () => setPreviewUrl(typeof reader.result === 'string' ? reader.result : '');
      reader.readAsDataURL(file);
    } else {
      setPreviewUrl('');
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor || !batProofingEnabled) return;
    const activeAccountId = (account?.id || '').trim();
    const activeBranchId = (currentBranch?.id || '').trim();
    if (!activeAccountId || !activeBranchId || !currentBusinessId) {
      showToast({
        type: 'error',
        title: t('tenant_context_missing_title'),
        message: t('tenant_context_missing_msg'),
      });
      return;
    }
    if (!selectedProject || !artworkTitle.trim() || !batFile) {
      showToast({
        type: 'warning',
        title: isAr ? 'ملف أو عنوان مفقود' : isEn ? 'Missing file or title' : 'Fichier ou titre requis',
        message: isAr
          ? 'يرجى تحديد المشروع وإرفاق ملف الطباعة.'
          : isEn
          ? 'Please select a project and attach a valid BAT file.'
          : 'Veuillez sélectionner un projet et joindre un fichier BAT valide.',
      });
      return;
    }
    const rawParsedDpi = Number(resolutionDpi);
    const parsedDpi = isNonPrintMode
      ? Number.isFinite(rawParsedDpi) && rawParsedDpi > 0
        ? rawParsedDpi
        : 72
      : rawParsedDpi;
    if (!isNonPrintMode && (!Number.isFinite(parsedDpi) || parsedDpi <= 0)) {
      showToast({
        type: 'warning',
        title: isAr ? 'دقة غير صالحة' : isEn ? 'Invalid DPI' : 'Résolution DPI invalide',
        message: isAr ? 'يرجى تحديد دقة DPI صالحة.' : 'Veuillez saisir une résolution DPI valide.',
      });
      return;
    }

    setIsUploadingBat(true);
    const uploadRes = await storageService.uploadScopedFile({
      bucket: 'bat-deliverables',
      file: batFile,
      accountId: activeAccountId,
      businessId: currentBusinessId,
      branchId: activeBranchId,
      prefix: 'bat',
    });
    setIsUploadingBat(false);
    if (!uploadRes.success) {
      showToast({
        type: 'error',
        title: isAr ? 'تعذر رفع ملف BAT' : isEn ? 'BAT upload failed' : 'Échec dépôt fichier BAT',
        message: uploadRes.error || 'Storage upload failed',
      });
      return;
    }

    const nextVersion =
      pmBatDeliverables.filter((b) => b.projectId === selectedProject.id).length + 1;
    const ext = fileFormat === 'ai' ? 'ai' : fileFormat === 'tiff' ? 'tiff' : fileFormat === 'png' ? 'png' : 'pdf';
    const nextTitle = artworkTitle.trim().toLowerCase().endsWith(`.${ext}`)
      ? artworkTitle.trim()
      : `${artworkTitle.trim()}_v${nextVersion}.${ext}`;
    const isRasterPreview = batFile.type.startsWith('image/') && batFile.type !== 'image/tiff';
    const resolvedPreviewUrl = isRasterPreview
      ? uploadRes.localPreviewUrl || uploadRes.signedUrl || previewUrl || ''
      : '';
    const resolvedMasterUrl = uploadRes.signedUrl || uploadRes.storagePath;
    const metadataStatus: PMBatDeliverable['metadataStatus'] =
      batMetaResult?.metadataStatus === 'verified' ? 'verified' : 'manual / unverified';

    const commitUpload = () => {
      addPmBatDeliverable({
        tenantId: activeAccountId,
        facilityId: activeBranchId,
        projectId: selectedProject.id,
        projectTitle: selectedProject.title,
        printOrderId: selectedOrderId || undefined,
        deliverableKind,
        maxRevisionLoops: selectedProject.maxRevisionLoops ?? 3,
        title: nextTitle,
        fileFormat: fileFormat as PMBatDeliverable['fileFormat'],
        colorSpace: (isNonPrintMode ? 'RVB' : colorSpace) as PMBatDeliverable['colorSpace'],
        resolutionDpi: parsedDpi,
        bleedMm: isNonPrintMode ? 0 : hasBleedIncluded ? 3 : 0,
        hasBleedIncluded: isNonPrintMode ? false : hasBleedIncluded,
        metadataStatus,
        version: nextVersion,
        versionCode: `v${nextVersion}`,
        previewUrl: resolvedPreviewUrl,
        masterSourceUrl: resolvedMasterUrl,
        fileSizeBytes: batFile.size,
        uploadedByCreativeId: currentUser?.id || '',
        uploadedByCreativeName: currentUser?.fullName || '',
        approvalStatus: 'pending_review',
      });
      if (selectedOrderId) updatePmPrintOrderStatus(selectedOrderId, 'bat_in_progress');
    };
    if (selectedOrderId) {
      runUndoBatch(
        {
          vertical: 'project_milestone',
          operationType: 'create',
          summary: isAr
            ? `إيداع BAT: ${nextTitle}`
            : `Dépôt BAT : ${nextTitle}`,
          entityLabel: nextTitle,
        },
        commitUpload
      );
    } else {
      commitUpload();
    }
    setUploadSuccess(true);
    setBatFile(null);
    setPreviewUrl('');
    setBatMetaResult(null);
    setResolutionDpi('');
    setTimeout(() => {
      setUploadSuccess(false);
      setActiveTab('production');
    }, 1500);
    setArtworkTitle('');
  };

  const retainedPreviewBat = useRetainedModalValue(selectedPreviewBat);

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: pmBatDeliverables.length > 0 || pmPrintOrders.length > 0,
  });

  if (
    showSkeleton &&
    ((pmBatDeliverables.length === 0 && pmPrintOrders.length === 0) ||
      networkMode === 'force_skeleton')
  ) {
    if (activeTab === 'kanban') {
      return (
        <SkeletonKanbanPipeline
          columnsCount={4}
          isOffline={isOffline}
          isTimedOut={isTimedOut}
          lastSyncedAt={lastSyncedAt}
          onRetry={retryCloudSync || retry}
        />
      );
    }
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.5*', minWidth: '180px' },
          { width: '1.5*', minWidth: '140px' },
          { width: '1.2*', minWidth: '120px' },
          { width: '1.5*', minWidth: '140px' },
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
    <div className="space-y-6 animate-in fade-in duration-200" dir={isRtl ? 'rtl' : 'ltr'}>
      <ScreenHeaderBar
        icon={<Palette size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={isAr ? 'الاستوديو' : 'Studio'}
        primaryAction={
          activeTab !== 'upload' && !isReadOnlyAuditor && batProofingEnabled
            ? {
                label: isAr ? 'إيداع BAT' : isEn ? 'Upload Proof' : 'Déposer un BAT',
                icon: <UploadCloud size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => setActiveTab('upload'),
                dataAction: 'nav-upload-bat',
              }
            : undefined
        }
      />

      <BeadTabs
        value={activeTab}
        onValueChange={setActiveTab}
        onTransitionSettle={tabTransition.notifySettled}
        aria-label="Project Crea Tabs"
        options={[
          {
            value: 'demandes',
            label: isAr ? 'الطلبات' : isEn ? 'Requests' : 'Demandes',
            tooltip: isAr ? 'طلبات الطباعة والتنفيذ الواردة' : isEn ? 'Incoming print & artwork requests' : 'Demandes print & créa entrantes',
            icon: <FileText size={16} strokeWidth={2} aria-hidden="true" />,
            count: pmPrintOrders.length + pmProjects.length,
          },
          {
            value: 'kanban',
            label: isAr ? 'كانبان' : 'Kanban',
            tooltip: isAr ? 'لوحة الاستوديو' : isEn ? 'Studio Kanban' : 'Kanban Studio',
            icon: <Layers size={16} strokeWidth={2} aria-hidden="true" />,
          },
          ...(batProofingEnabled
            ? [
                {
                  value: 'production',
                  label: isAr ? 'مخرجات' : isEn ? 'Deliverables' : 'Livrables',
                  tooltip: isAr ? 'ملفات BAT' : isEn ? 'Artwork deliverables' : 'Livrables BAT',
                  icon: <FileCheck2 size={16} strokeWidth={2} aria-hidden="true" />,
                  count: pmBatDeliverables.length,
                },
                ...(!isReadOnlyAuditor
                  ? [
                      {
                        value: 'upload',
                        label: isAr ? 'رفع' : isEn ? 'Upload' : 'Importer',
                        tooltip: isAr ? 'رفع ملف مطابق' : isEn ? 'Compliant upload' : 'Uploader Conforme',
                        icon: <UploadCloud size={16} strokeWidth={2} aria-hidden="true" />,
                      },
                    ]
                  : []),
              ]
            : []),
          {
            value: 'briefs',
            label: isAr ? 'موجزات' : 'Briefs',
            tooltip: isAr ? 'موجزات وتصاميم رئيسية' : isEn ? 'Briefs & KV' : 'Briefs & Key Visuals',
            icon: <FileText size={16} strokeWidth={2} aria-hidden="true" />,
            count: pmProjects.length,
          },
        ]}
      />

      <TabTransitionPanel
        isSwitching={tabTransition.isSwitching}
        revealKey={tabTransition.revealKey}
        className="space-y-6"
        skeleton={
          <VerticalTabSkeleton
            preset={
              activeTab === 'kanban'
                ? 'kanban'
                : activeTab === 'production'
                ? viewMode === 'grid'
                  ? 'collection_grid'
                  : 'collection_table'
                : 'form_cards'
            }
          />
        }
      >
      {displayTab === 'demandes' && (
        <ScreenPod>
          <div className="flex flex-wrap items-center justify-between gap-3 px-1">
            <div>
              <h2 className="t-pod text-[var(--text-1)] dark:text-white">
                {isAr ? 'طلبات الطباعة والمشاريع قيد الإعداد' : isEn ? 'Incoming Creative & Print Requests' : 'Demandes Print & Briefs Entrants'}
              </h2>
              <p className="t-cap text-[var(--muted)]">
                {isAr
                  ? 'ملفات التنفيذ المطلوبة من إدارة المشاريع حسب الأولوية'
                  : isEn
                  ? 'Active print orders and campaign briefs waiting for studio execution.'
                  : 'Commandes print et briefs campagnes transmis par les Chefs de Projet.'}
              </p>
            </div>
            {!isReadOnlyAuditor && batProofingEnabled && (
              <AtriumButton
                variant="primary"
                size="sm"
                icon={<UploadCloud size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={() => setActiveTab('upload')}
              >
                {isAr ? 'رفع BAT جديد' : isEn ? 'Upload BAT' : 'Déposer un BAT'}
              </AtriumButton>
            )}
          </div>
          {pmPrintOrders.length === 0 && pmProjects.length === 0 ? (
            <div data-sq="card" data-sq-border="none" className="p-6 bg-[var(--card)] text-center t-cap text-[var(--muted)]">
              {isAr ? 'لا توجد طلبات واردة حالياً.' : isEn ? 'No incoming requests yet.' : 'Aucune demande studio entrante.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {pmPrintOrders.map((order) => {
                const proj = pmProjects.find((p) => p.id === order.projectId);
                const totalQty = (order.items || []).reduce((sum, it) => sum + Number(it.quantity || 0), 0);
                return (
                  <div key={order.id} className="sq-elev-card">
                    <div data-sq="card" data-sq-border="none" className="p-5 bg-[var(--card)] space-y-3 h-full flex flex-col justify-between">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 t-cap">
                          <span className="font-semibold text-[var(--brand-text)] tabular-nums">{order.orderNumber}</span>
                          <span className="px-2 py-0.5 rounded-full bg-[var(--chip)] text-[var(--ink)] t-small font-medium">
                            {order.status}
                          </span>
                        </div>
                        <h3 className="t-label font-semibold text-[var(--ink)]">{order.projectTitle || proj?.title || order.orderNumber}</h3>
                        <p className="t-cap text-[var(--muted)]">
                          {proj?.clientName || ''} · {totalQty} {isAr ? 'وحدة' : isEn ? 'units' : 'unités'} · {order.items?.[0]?.itemTitle || (isAr ? 'استوديو الطباعة' : isEn ? 'Print studio' : 'Studio Print')}
                        </p>
                      </div>
                      {!isReadOnlyAuditor && batProofingEnabled && (
                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--atr-divider)]">
                          <AtriumButton
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              if (order.projectId) setSelectedProjectId(order.projectId);
                              setSelectedOrderId(order.id);
                              setActiveTab('upload');
                            }}
                          >
                            {isAr ? 'تجهيز BAT' : isEn ? 'Prepare BAT' : 'Préparer le BAT'}
                          </AtriumButton>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              {pmProjects.slice(0, 6).map((p) => (
                <div key={`req_${p.id}`} className="sq-elev-card">
                  <div data-sq="card" data-sq-border="none" className="p-5 bg-[var(--card)] space-y-3 h-full flex flex-col justify-between">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 t-cap">
                        <span className="font-semibold text-[var(--brand-text)]">{p.clientName}</span>
                        <span className="tabular-nums text-[var(--muted)]">KV: {p.kvDeadline || p.endDate || '—'}</span>
                      </div>
                      <h3 className="t-label font-semibold text-[var(--ink)]">{p.title}</h3>
                      <p className="t-cap text-[var(--atr-ink-2)] line-clamp-2">{p.scopeOfWork}</p>
                    </div>
                    {!isReadOnlyAuditor && batProofingEnabled && (
                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--atr-divider)]">
                        <AtriumButton
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setSelectedProjectId(p.id);
                            setActiveTab('upload');
                          }}
                        >
                          {isAr ? 'إيداع ملف' : isEn ? 'Deliver Asset' : 'Déposer Livrable'}
                        </AtriumButton>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </ScreenPod>
      )}
      {displayTab === 'production' && (
        <ScreenKpiBanner
          heading={
            isAr
              ? 'مؤشرات ما قبل الطباعة وملفات الاعتماد BAT'
              : isEn
              ? 'Pre-Press & BAT Deliverables'
              : 'Indicateurs Pré-Presse & Livrables BAT'
          }
          language={language}
          primaryCard={{
            label: isAr ? 'ملفات BAT المصممة' : isEn ? 'Designed Proofs' : 'Livrables BAT Conçus',
            badgeText: `${pmBatDeliverables.filter((b) => b.approvalStatus === 'pending_review').length} ${isAr ? 'قيد المراجعة' : 'en revue'}`,
            count: pmBatDeliverables.length,
            tone: 'emerald',
            isActive: statusFilter === 'pending_review',
            onToggle: () => setStatusFilter((prev) => (prev === 'pending_review' ? 'all' : 'pending_review')),
          }}
          secondaryCard={{
            label: isAr ? 'BAT المعتمدة للطباعة' : isEn ? 'Approved Proofs' : 'BAT Bons à Tirer Validés',
            badgeText: isAr ? 'جاهز للمطبعة' : 'Prêts imprimeur',
            count: pmBatDeliverables.filter((b) => b.approvalStatus === 'approved').length,
            tone: 'terracotta',
            isActive: statusFilter === 'approved',
            onToggle: () => setStatusFilter((prev) => (prev === 'approved' ? 'all' : 'approved')),
          }}
          darkCard={{
            label: isAr ? 'معيار القبول الطباعي' : isEn ? 'Pre-Press Compliance' : 'Norme Déblocage Imprimerie',
            badgeCount: 300,
            badgePrefix: 'CMJN · ',
            badgeSuffix: ' DPI',
            valueCount: cmjnCompliantPct,
            valuePrefix: '',
            valueSuffix: '%',
            caption: isAr ? 'هوامش قص +3 ملم معتمدة' : 'Fonds perdus +3mm certifiés',
          }}
        />
      )}

      {displayTab === 'kanban' && (
        <ScreenPod>
          <div className="flex items-center justify-between gap-3 px-1">
            <h2 className="t-pod text-[var(--text-1)] dark:text-white">
              {isAr ? 'لوحة تنفيذ التصميم' : isEn ? 'Studio Kanban Pipeline' : 'Kanban Studio Créa'}
            </h2>
            <ListAdvancedMenuButton language={language} />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div data-sq="pod" data-sq-border="none" className="p-3 bg-[var(--pod)] space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-[var(--atr-divider)]">
                <span className="t-small font-semibold text-[var(--atr-ink-2)]">
                  1. Reçus du Chef de Projet
                </span>
                <span className="w-5 h-5 rounded-full bg-[var(--card)] text-[var(--atr-ink-2)] tabular-nums t-small flex items-center justify-center font-semibold">
                  {pmPrintOrders.filter((o) => o.status === 'sent_to_crea').length}
                </span>
              </div>
              {pmPrintOrders
                .filter((o) => o.status === 'sent_to_crea')
                .map((order) => (
                  <div key={order.id} className="sq-elev-card sq-elev-card-hover">
                    <div
                      data-sq="card"
                      data-sq-border="none"
                      className="p-4 bg-[var(--card)] hover:bg-[var(--hover)] space-y-2 transition-colors"
                    >
                      <div className="flex items-center justify-between t-cap">
                        <span className="tabular-nums font-semibold text-[var(--brand-text)]">
                          {order.orderNumber}
                        </span>
                        <span className="text-[var(--muted)]">
                          {order.items.length} support(s)
                        </span>
                      </div>
                      <h4 className="t-small font-semibold text-[var(--ink)]">
                        {order.projectTitle}
                      </h4>
                      <div className="t-cap text-[var(--muted)]">
                        {order.items.map((i) => i.itemTitle).join(', ')}
                      </div>
                      {!isReadOnlyAuditor && batProofingEnabled && (
                        <AtriumButton
                          type="button"
                          size="xs"
                          variant="primary"
                          className="w-full"
                          data-guide-action="pm-advance-task"
                          icon={<UploadCloud size={16} strokeWidth={2} aria-hidden="true" />}
                          onClick={() => {
                            setSelectedOrderId(order.id);
                            setSelectedProjectId(order.projectId);
                            setActiveTab('upload');
                          }}
                        >
                          Créer le BAT →
                        </AtriumButton>
                      )}
                    </div>
                  </div>
                ))}
            </div>

            <div data-sq="pod" data-sq-border="none" className="p-3 bg-[var(--pod)] space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-[var(--atr-divider)]">
                <span className="t-small font-semibold text-amber-600 dark:text-[#FFD166]">
                  2. En Revue CDP & Client
                </span>
                <span className="w-5 h-5 rounded-full bg-[var(--warn-bg)] text-[var(--warn-fg)] tabular-nums t-small flex items-center justify-center font-semibold">
                  {pmBatDeliverables.filter((b) => b.approvalStatus === 'pending_review').length}
                </span>
              </div>
              {pmBatDeliverables
                .filter((b) => b.approvalStatus === 'pending_review')
                .map((bat) => (
                  <div key={bat.id} className="sq-elev-card sq-elev-card-hover">
                    <div
                      onClick={(e) => handleSelectBat(bat, e.currentTarget)}
                      data-sq="card"
                      data-sq-border="none"
                      className="p-4 bg-[var(--card)] hover:bg-[var(--hover)] space-y-2 cursor-pointer transition-colors"
                    >
                      {bat.previewUrl ? (
                        <img
                          src={bat.previewUrl}
                          alt={bat.title}
                          width={256}
                          height={112}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          data-sq="ctl"
                          data-sq-border="none"
                          className="w-full h-28 object-cover bg-[var(--chip)]"
                        />
                      ) : (
                        <div
                          data-sq="ctl"
                          data-sq-border="none"
                          className="w-full h-28 bg-[var(--chip)] flex flex-col items-center justify-center gap-1 text-[var(--muted)]"
                        >
                          <FileText size={20} strokeWidth={1.8} aria-hidden="true" />
                          <span className="t-cap font-semibold">{bat.fileFormat.toUpperCase()}</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between t-cap">
                        <span className="font-semibold text-[var(--ink)] truncate">
                          {bat.title}
                        </span>
                        <span className="tabular-nums text-[var(--muted)]">
                          {bat.versionCode}
                        </span>
                      </div>
                      <p className="t-cap text-[var(--muted)]">
                        {bat.projectTitle}
                        {bat.metadataStatus === 'manual / unverified' ? ' · manual / unverified' : ''}
                      </p>
                    </div>
                  </div>
                ))}
            </div>

            <div data-sq="pod" data-sq-border="none" className="p-3 bg-[var(--pod)] space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-[var(--atr-divider)]">
                <span className="t-small font-semibold text-emerald-600 dark:text-[#4ADE80]">
                  3. BAT Prêt Imprimeur
                </span>
                <span className="w-5 h-5 rounded-full bg-[var(--ok-bg)] text-[var(--ok-fg)] tabular-nums t-small flex items-center justify-center font-semibold">
                  {pmBatDeliverables.filter((b) => b.approvalStatus === 'approved').length}
                </span>
              </div>
              {pmBatDeliverables
                .filter((b) => b.approvalStatus === 'approved')
                .map((bat) => (
                  <div key={bat.id} className="sq-elev-card sq-elev-card-hover">
                    <div
                      onClick={(e) => handleSelectBat(bat, e.currentTarget)}
                      data-sq="card"
                      data-sq-border="none"
                      className="p-4 bg-[var(--card)] hover:bg-[var(--hover)] space-y-2 cursor-pointer transition-colors"
                    >
                      {bat.previewUrl ? (
                        <img
                          src={bat.previewUrl}
                          alt={bat.title}
                          width={256}
                          height={112}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          data-sq="ctl"
                          data-sq-border="none"
                          className="w-full h-28 object-cover bg-[var(--chip)]"
                        />
                      ) : (
                        <div
                          data-sq="ctl"
                          data-sq-border="none"
                          className="w-full h-28 bg-[var(--chip)] flex flex-col items-center justify-center gap-1 text-[var(--muted)]"
                        >
                          <FileText size={20} strokeWidth={1.8} aria-hidden="true" />
                          <span className="t-cap font-semibold">{bat.fileFormat.toUpperCase()}</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between t-cap">
                        <span className="font-semibold text-emerald-700 dark:text-[#4ADE80] truncate">
                          {bat.title}
                        </span>
                        <span className="tabular-nums text-emerald-600 dark:text-[#4ADE80]">{bat.versionCode}</span>
                      </div>
                      <div className="t-cap text-[var(--muted)]">
                        Conforme CMJN 300 DPI · Prêt pour déblocage imprimeur.
                      </div>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </ScreenPod>
      )}

      {displayTab === 'production' && (
        <>
          <ScreenPod>
            <ScreenCollectionToolbar
              title={
                isAr
                  ? 'ملفات التنفيذ واعتماد BAT'
                  : isEn
                  ? 'Studio Deliverables & Print Proofs'
                  : 'Livrables Studio & Contrôle Pré-Presse'
              }
              liveRegionText={`${sortedDeliverables.length} livrables`}
              language={language}
              searchQuery={creaSearch}
              onSearchChange={setCreaSearch}
              searchPlaceholder="Rechercher par livrable, campagne ou format..."
              statusOptions={[
                { value: 'all', label: isAr ? 'الكل' : 'Tous', count: pmBatDeliverables.length },
                {
                  value: 'pending_review',
                  label: isAr ? 'قيد المراجعة' : 'En Revue',
                  count: pmBatDeliverables.filter((b) => b.approvalStatus === 'pending_review').length,
                },
                {
                  value: 'approved',
                  label: isAr ? 'معتمد' : 'Validés',
                  count: pmBatDeliverables.filter((b) => b.approvalStatus === 'approved').length,
                },
              ]}
              statusValue={statusFilter}
              onStatusChange={setStatusFilter}
              hasActiveAdvancedFilters={activeFiltersCount > 0}
              activeFiltersCount={activeFiltersCount}
              isFilterModalOpen={isFilterModalOpen}
              filterButtonRef={filterBtnRef}
              onToggleFilterModal={() => setIsFilterModalOpen((prev) => !prev)}
              viewMode={viewMode}
              onViewModeChange={setViewMode}
              onViewTransitionSettle={viewTransition.notifySettled}
              showViewToggle
              onExport={handleExportBatCsv}
              activeChips={activeChips}
              onResetAllFilters={resetFilters}
            />

            <TabTransitionPanel
              isSwitching={viewTransition.isSwitching}
              revealKey={viewTransition.revealKey}
              skeleton={<VerticalTabSkeleton preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'} />}
            >
            <UniversalDataCollection<PMBatDeliverable>
              hideToolbar
              items={sortedDeliverables}
              keyExtractor={(b) => b.id}
              viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
              defaultViewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
              columns={batColumns}
              sortBy={batSortBy}
              sortDirection={batSortDir}
              onSortChange={(key, dir) => {
                setBatSortBy(key);
                setBatSortDir(dir);
              }}
              selectedIds={selectedBatIds}
              onSelectionChange={setSelectedBatIds}
              openItemId={activeInspectedBat?.id ?? null}
              isPinned={(b) => pinnedBatIds.has(b.id)}
              onTogglePin={handleTogglePin}
              onItemClick={handleSelectBat}
              onViewDetails={handleSelectBat}
              bulkSecondaryAction={
                !isReadOnlyAuditor && batProofingEnabled
                  ? {
                      label: 'Valider BAT',
                      icon: <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: (ids) => {
                        batchReviewPmBatDeliverables(Array.from(ids), 'approved');
                        setSelectedBatIds(new Set<string>());
                      },
                    }
                  : undefined
              }
              onBulkDelete={
                !isReadOnlyAuditor && batProofingEnabled
                  ? (ids) => {
                      batchDeletePmBatDeliverables(Array.from(ids));
                      setSelectedBatIds(new Set<string>());
                      if (activeInspectedBat && ids.has(activeInspectedBat.id)) setInspectedBat(null);
                    }
                  : undefined
              }
              getRowMeta={getRowMeta}
              getFanActions={getFanActions}
              getDetailActions={getDetailActions}
              emptyTitle="Aucun livrable BAT"
              emptyDescription="Déposez un fichier CMJN 300 DPI pour démarrer le circuit de validation."
              primaryActionLabel={!isReadOnlyAuditor && batProofingEnabled ? 'Déposer un BAT' : undefined}
              onAddFirstItem={!isReadOnlyAuditor && batProofingEnabled ? () => setActiveTab('upload') : undefined}
              onResetFilters={resetFilters}
              hasActiveFilters={creaSearch.length > 0 || activeFiltersCount > 0}
              renderCard={(bat) => (
                <div className="flex flex-col justify-between h-full space-y-3">
                  <div className="space-y-2">
                    <div
                      data-sq="ctl"
                      data-sq-border="none"
                      className="w-full h-36 bg-[var(--chip)] overflow-hidden"
                    >
                      {bat.previewUrl ? (
                        <img
                          src={bat.previewUrl}
                          alt={bat.title}
                          width={280}
                          height={144}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-[var(--muted)]">
                          <FileText size={20} strokeWidth={1.8} aria-hidden="true" />
                          <span className="t-cap font-semibold">{bat.fileFormat.toUpperCase()}</span>
                        </div>
                      )}
                    </div>
                    <div className="flex justify-between items-center t-cap">
                      <span className="font-semibold text-[var(--brand-text)]">{bat.versionCode}</span>
                      <span className="tabular-nums text-[var(--muted)]">
                        {bat.fileFormat.toUpperCase()}
                        {bat.metadataStatus === 'manual / unverified' ? ' · manual / unverified' : ''}
                      </span>
                    </div>
                    <h4 className="t-label font-semibold text-[var(--ink)] line-clamp-1">
                      {bat.title}
                    </h4>
                    <p className="t-cap text-[var(--muted)] line-clamp-1">
                      {bat.projectTitle}
                    </p>
                  </div>
                  <div className="pt-3 border-t border-[var(--atr-divider)] flex items-center justify-between t-cap tabular-nums">
                    <span>
                      {bat.deliverableKind && bat.deliverableKind !== 'print_bat'
                        ? bat.deliverableKind.replace(/_/g, ' ')
                        : `${bat.colorSpace} · ${bat.resolutionDpi} DPI`}{' '}
                      · R{bat.revisionCount ?? 0}/{bat.maxRevisionLoops ?? 3}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedPreviewBat(bat);
                      }}
                      className="text-[var(--brand-text)] font-semibold hover:underline cursor-pointer"
                    >
                      Inspecter →
                    </button>
                  </div>
                </div>
              )}
            />
            </TabTransitionPanel>
          </ScreenPod>

          <KineticFilterModal
            isOpen={isFilterModalOpen}
            onClose={() => setIsFilterModalOpen(false)}
            triggerRef={filterBtnRef}
            language={language}
            displayCount={sortedDeliverables.length}
            entityPluralLabel={isAr ? 'ملفات BAT' : 'livrables BAT'}
            hasActiveFilters={activeFiltersCount > 0}
            onResetFilters={resetFilters}
            sections={filterSections}
          />
        </>
      )}

      {displayTab === 'upload' && !isReadOnlyAuditor && batProofingEnabled && (
        <ScreenPod>
          <div className="sq-elev-card max-w-3xl mx-auto">
            <div
              data-sq="card"
              data-sq-border="none"
              className="p-6 bg-[var(--card)] space-y-6"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="t-small font-semibold text-[var(--brand-text)] block">
                    Dépôt & Conformité Pré-Presse
                  </span>
                  <h2 className="t-dialog font-semibold text-[var(--ink)] mt-1">
                    Validation Technique des Fichiers Imprimeur
                  </h2>
                </div>
                <ListAdvancedMenuButton language={language} />
              </div>
              {uploadSuccess && (
                <div
                  data-sq="ctl"
                  data-sq-border="none"
                  className="p-4 bg-[var(--ok-bg)] text-[var(--ok-fg)] flex items-center gap-3 t-small font-semibold"
                >
                  <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)] dark:text-[var(--ok-fg)]"><CheckCircle size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                  Livrable BAT enregistré et transmis au Chef de Projet !
                </div>
              )}
            <form onSubmit={handleUploadSubmit} className="space-y-4">
              <div className="space-y-2">
                <label className="block t-small font-semibold text-[var(--ink)]">
                  {isAr
                    ? 'ملف الطباعة (PDF, PNG, JPEG, TIFF, AI, EPS, SVG - حد أقصى 25 MB)'
                    : isEn
                    ? 'Artwork File (PDF, PNG, JPEG, TIFF, AI, EPS, SVG - max 25 MB)'
                    : 'Fichier BAT Haute Définition (PDF, PNG, JPEG, TIFF, AI, EPS, SVG - max 25 Mo)'}
                </label>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.tif,.tiff,.ai,.eps,.svg"
                  onChange={handleBatFileChange}
                  required
                  className="block w-full t-cap text-[var(--ink)] file:mr-3 file:py-2 file:px-3 file:border-0 file:bg-[var(--chip)] file:font-semibold file:cursor-pointer"
                />
                {batFile && (
                  <div className="flex flex-wrap items-center justify-between gap-2 t-cap p-3 bg-[var(--pod)] rounded-[var(--r-ctl-sm,10px)]">
                    <span className="font-semibold text-[var(--ink)]">
                      {batFile.name} ({(batFile.size / (1024 * 1024)).toFixed(2)} MB)
                    </span>
                    {batMetaResult && (
                      <span
                        className={`px-2 py-0.5 rounded-[var(--r-check,6px)] font-semibold ${
                          batMetaResult.metadataStatus === 'verified'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}
                      >
                        {batMetaResult.metadataStatus}
                      </span>
                    )}
                  </div>
                )}
                {batMetaResult && batMetaResult.unreadableFields.length > 0 && (
                  <p className="t-cap text-amber-700 dark:text-amber-300">
                    {isAr
                      ? `حقول لم يُتحقق منها تلقائياً (${batMetaResult.unreadableFields.join(', ')}) — يرجى إدخالها يدوياً (manual / unverified).`
                      : isEn
                      ? `Unreadable header fields (${batMetaResult.unreadableFields.join(', ')}) — marked as manual / unverified.`
                      : `Champs non détectables dans l'en-tête (${batMetaResult.unreadableFields.join(', ')}) — marqués « manual / unverified ».`}
                  </p>
                )}
                {previewUrl && (
                  <img
                    src={previewUrl}
                    alt={artworkTitle || batFile?.name || 'BAT preview'}
                    className="w-full h-40 object-cover rounded-[var(--r-ctl,12px)] bg-[var(--chip)]"
                  />
                )}
              </div>
              <LabelSelect
                field="Project"
                label="Projet / Campagne"
                value={selectedProject?.id || ''}
                onChange={setSelectedProjectId}
                options={pmProjects.map((p) => ({
                  value: p.id,
                  label: `${p.title} (${p.clientName})`,
                }))}
                height={40}
                corner={12}
              />
              <LabelSelect
                field="DeliverableKind"
                label={t('pm_depth_deliverable_kind_label')}
                value={deliverableKind}
                onChange={(v) =>
                  setDeliverableKind(v as NonNullable<PMBatDeliverable['deliverableKind']>)
                }
                options={[
                  { value: 'print_bat', label: t('pm_depth_kind_print_bat') },
                  { value: 'digital_asset', label: t('pm_depth_kind_digital_asset') },
                  { value: 'software_build', label: t('pm_depth_kind_software_build') },
                  { value: 'strategy_deck', label: t('pm_depth_kind_strategy_deck') },
                ]}
                height={40}
                corner={12}
              />
              {isNonPrintMode && (
                <div
                  data-sq="ctl"
                  data-sq-border="none"
                  className="p-3 bg-blue-50 dark:bg-blue-950/30 text-blue-800 dark:text-blue-200 t-cap font-medium"
                >
                  {t('pm_depth_non_print_upload_notice')}
                </div>
              )}
              <LabelInput
                field="ArtworkTitle"
                label="Nom du Fichier d'Exécution"
                placeholder="Ex: ROLLUP_OOREDOO_85x200_BAT"
                value={artworkTitle}
                onChange={setArtworkTitle}
                required
                height={40}
                corner={12}
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <FilterSelect
                  label="Format Fichier"
                  value={fileFormat}
                  onChange={setFileFormat}
                  options={[
                    { value: 'pdf', label: 'PDF', tooltip: 'PDF Haute Résolution' },
                    { value: 'ai', label: 'Illustrator', tooltip: 'Adobe Illustrator (.ai)' },
                    { value: 'psd', label: 'Photoshop', tooltip: 'Photoshop (.psd)' },
                    { value: 'tiff', label: 'TIFF', tooltip: 'TIFF Pré-presse' },
                    { value: 'png', label: 'PNG', tooltip: 'PNG Raster' },
                  ]}
                />
                {!isNonPrintMode && (
                  <>
                    <FilterSelect
                      label="Espace Colorimétrique"
                      value={colorSpace}
                      onChange={setColorSpace}
                      options={[
                        { value: 'CMJN', label: 'CMJN', tooltip: 'CMJN (Quadrichromie)' },
                        { value: 'RVB', label: 'RVB', tooltip: 'RVB (Rejeté imprimeur)' },
                      ]}
                    />
                    <LabelInput
                      field="Resolution"
                      label="Résolution (DPI)"
                      type="number"
                      placeholder="300"
                      value={resolutionDpi}
                      onChange={setResolutionDpi}
                      required
                      height={40}
                      corner={12}
                    />
                  </>
                )}
              </div>
              {!isNonPrintMode && (
                <div
                  data-sq="ctl"
                  data-sq-border="none"
                  className="p-4 bg-[var(--panel)] flex items-center justify-between t-cap"
                >
                  <div className="space-y-0.5">
                    <span className="font-semibold text-[var(--ink)]">
                      Fond Perdu & Traits de Coupe (+3mm)
                    </span>
                    <p className="t-cap text-[var(--muted)]">
                      Indispensable pour éviter tout liseré blanc au massicotage.
                    </p>
                  </div>
                  <LiveSwitch
                    checked={hasBleedIncluded}
                    onCheckedChange={setHasBleedIncluded}
                    aria-label="Fond Perdu & Traits de Coupe (+3mm)"
                  />
                </div>
              )}
              <AtriumButton
                type="submit"
                variant="primary"
                size="md"
                data-guide-action="upload-bat"
                className="w-full justify-center"
                disabled={
                  !batFile ||
                  !artworkTitle.trim() ||
                  isUploadingBat ||
                  (!isNonPrintMode &&
                    (colorSpace !== 'CMJN' || Number(resolutionDpi) < 300 || !hasBleedIncluded))
                }
                icon={<UploadCloud size={16} strokeWidth={2} aria-hidden="true" />}
              >
                {isUploadingBat
                  ? isAr
                    ? 'جاري الرفع...'
                    : isEn
                    ? 'Uploading BAT...'
                    : 'Dépôt en cours...'
                  : 'Valider la Conformité & Déposer le BAT'}
              </AtriumButton>
            </form>
            </div>
          </div>
        </ScreenPod>
      )}

      {displayTab === 'briefs' && (
        <ScreenPod>
          <div className="flex items-center justify-between gap-3 px-1">
            <h2 className="t-pod text-[var(--text-1)] dark:text-white">
              {isAr ? 'موجزات المشاريع الإبداعية' : isEn ? 'Creative Project Briefs' : 'Briefs Créatifs & KV'}
            </h2>
            <ListAdvancedMenuButton language={language} />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {pmProjects.map((p) => (
              <div key={p.id} className="sq-elev-card">
                <div
                  data-sq="card"
                  data-sq-border="none"
                  className="p-5 bg-[var(--card)] space-y-3 h-full"
                >
                  <div className="flex items-center justify-between t-cap">
                    <span className="font-semibold text-[var(--brand-text)]">{p.clientName}</span>
                    <span className="tabular-nums text-[var(--muted)]">
                      Échéance KV: {p.kvDeadline}
                    </span>
                  </div>
                  <h3 className="t-label font-semibold text-[var(--ink)]">{p.title}</h3>
                  <p className="t-cap text-[var(--atr-ink-2)] line-clamp-3">
                    {p.scopeOfWork}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </ScreenPod>
      )}
      </TabTransitionPanel>

      <KineticSlideOverInspector<PMBatDeliverable>
        isOpen={Boolean(activeInspectedBat)}
        item={activeInspectedBat}
        allItems={sortedDeliverables}
        keyExtractor={(b) => b.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activeInspectedBat?.title || ''}
        subtitle={
          activeInspectedBat
            ? `${activeInspectedBat.projectTitle} · ${activeInspectedBat.versionCode}`
            : ''
        }
        avatarText={activeInspectedBat?.fileFormat.toUpperCase().slice(0, 2) || 'BT'}
        categoryLabel={activeInspectedBat?.fileFormat.toUpperCase()}
        branchName={
          activeInspectedBat
            ? resolveRecordBranch(activeInspectedBat, branchesById, currentBranch, language).name
            : undefined
        }
        statusLabel={
          activeInspectedBat
            ? getBatStatusBadge(activeInspectedBat.approvalStatus, language).label
            : undefined
        }
        statusClassName={
          activeInspectedBat
            ? getBatStatusBadge(activeInspectedBat.approvalStatus, language).pillClass
            : undefined
        }
        tabs={[{ id: 'overview', label: isAr ? 'التفاصيل التقنية' : 'Fiche Pré-Presse' }]}
        activeTab="overview"
        onSelectItem={(b) => handleSelectBat(b)}
        onClose={() => setInspectedBat(null)}
        renderBody={(bat) => (
          <>
            <InspectorSection index={0}>
              {bat.previewUrl ? (
                <img
                  src={bat.previewUrl}
                  alt={bat.title}
                  width={384}
                  height={176}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-full h-44 object-cover rounded-[var(--r-card,16px)] bg-[var(--chip)]"
                />
              ) : (
                <div className="w-full h-44 rounded-[var(--r-card,16px)] bg-[var(--chip)] flex flex-col items-center justify-center gap-2 text-[var(--muted)]">
                  <FileText size={20} strokeWidth={1.8} aria-hidden="true" />
                  <span className="t-small font-semibold">{bat.fileFormat.toUpperCase()}</span>
                </div>
              )}
            </InspectorSection>

            <InspectorSection index={1} title="Actions Rapides">
              <InspectorQuickActions
                actions={[
                  ...(!isReadOnlyAuditor && batProofingEnabled
                    ? [
                        {
                          id: 'approve',
                          label: 'Valider BAT',
                          icon: <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />,
                          primary: true,
                          disabled: bat.approvalStatus === 'approved',
                          onClick: () => {
                            reviewPmBatDeliverable(bat.id, 'approved');
                          },
                        },
                        {
                          id: 'revision',
                          label: 'Correction',
                          icon: <ShieldAlert size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => {
                            reviewPmBatDeliverable(
                              bat.id,
                              'revision_requested',
                              'Reprise traits de coupe / contraste requise.'
                            );
                          },
                        },
                      ]
                    : []),
                  {
                    id: 'fullscreen',
                    label: 'Plein Écran',
                    icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => setSelectedPreviewBat(bat),
                  },
                ]}
              />
            </InspectorSection>

            <InspectorSection index={2}>
              <InspectorBigStat
                value={`${bat.colorSpace} · ${bat.resolutionDpi} DPI`}
                tone={bat.colorSpace === 'CMJN' && bat.resolutionDpi >= 300 ? 'ok' : 'danger'}
                caption={`Fond perdu +${bat.bleedMm}mm · ${bat.versionCode}${bat.metadataStatus ? ` · ${bat.metadataStatus}` : ''}`}
              />
            </InspectorSection>

            <InspectorSection index={3} title="Spécifications Pré-Presse">
              <InspectorCard>
                <InspectorKeyValue label="Campagne" value={bat.projectTitle} mono={false} />
                <InspectorKeyValue label="Format" value={bat.fileFormat.toUpperCase()} />
                <InspectorKeyValue label="Espace Couleur" value={bat.colorSpace} tone={bat.colorSpace === 'CMJN' ? 'ok' : 'danger'} />
                <InspectorKeyValue label="Résolution" value={`${bat.resolutionDpi} DPI`} />
                <InspectorKeyValue
                  label={t('pm_depth_revision_loops_label')}
                  value={`${bat.revisionCount ?? 0} / ${bat.maxRevisionLoops ?? 3}`}
                  tone={(bat.revisionCount ?? 0) >= (bat.maxRevisionLoops ?? 3) ? 'danger' : 'ok'}
                />
                {bat.metadataStatus && (
                  <InspectorKeyValue
                    label="Métadonnées"
                    value={bat.metadataStatus}
                    tone={bat.metadataStatus === 'verified' ? 'ok' : 'warn'}
                    mono={false}
                  />
                )}
                <InspectorKeyValue label="Directeur Créa" value={bat.uploadedByCreativeName} mono={false} isLast />
              </InspectorCard>
            </InspectorSection>

            <InspectorSection index={4}>
              <InspectorWideButton
                label="Ouvrir l'Aperçu Haute Définition"
                icon={<Eye size={16} strokeWidth={2} aria-hidden="true" />}
                tone="dark"
                onClick={() => setSelectedPreviewBat(bat)}
              />
            </InspectorSection>
          </>
        )}
      />

      <KineticModalShell
        isOpen={Boolean(selectedPreviewBat)}
        onClose={() => setSelectedPreviewBat(null)}
        maxWidthClass="max-w-xl"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
      >
        {retainedPreviewBat && (
          <div
            dir={isRtl ? 'rtl' : 'ltr'}
            data-sq="panel"
            data-sq-border="solid"
            className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="t-label font-semibold text-[var(--ink)] truncate">
                  {retainedPreviewBat.title}
                </h3>
                <span className="t-cap text-[var(--muted)] truncate block">
                  {retainedPreviewBat.projectTitle}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPreviewBat(null)}
                aria-label={isAr ? 'إغلاق' : isEn ? 'Close' : 'Fermer'}
                data-sq="ctl-sm"
                className="w-8 h-8 rounded-full grid place-items-center hover:bg-[var(--hover)] text-[var(--muted)] cursor-pointer transition-colors shrink-0"
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4">
              {retainedPreviewBat.previewUrl ? (
                <img
                  src={retainedPreviewBat.previewUrl}
                  alt={retainedPreviewBat.title}
                  width={512}
                  height={320}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-full h-80 object-cover rounded-[var(--r-ctl,12px)] bg-[var(--chip)]"
                />
              ) : (
                <div className="w-full h-64 rounded-[var(--r-ctl,12px)] bg-[var(--chip)] flex flex-col items-center justify-center gap-2 text-[var(--muted)]">
                  <FileText size={20} strokeWidth={1.8} aria-hidden="true" />
                  <span className="t-small font-semibold">
                    {retainedPreviewBat.fileFormat.toUpperCase()} — {retainedPreviewBat.title}
                  </span>
                  {retainedPreviewBat.masterSourceUrl && (
                    <span className="t-cap text-[var(--muted)] truncate max-w-sm px-4">
                      {retainedPreviewBat.masterSourceUrl}
                    </span>
                  )}
                </div>
              )}
              <div className="flex justify-between items-center t-cap tabular-nums text-[var(--muted)]">
                <span>
                  {retainedPreviewBat.colorSpace} · {retainedPreviewBat.resolutionDpi} DPI
                </span>
                <span>Fond perdu : +{retainedPreviewBat.bleedMm}mm</span>
              </div>
            </div>
            <div className="px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex justify-end gap-2 shrink-0">
              <AtriumButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setSelectedPreviewBat(null)}
              >
                {isAr ? 'إغلاق' : isEn ? 'Close' : 'Fermer'}
              </AtriumButton>
            </div>
          </div>
        )}
      </KineticModalShell>
    </div>
  );
};
