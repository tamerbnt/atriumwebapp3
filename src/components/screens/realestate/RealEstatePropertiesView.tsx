import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { useLiveEntityState } from '../../../hooks/useLiveEntityState';
import {
  Building2,
  Plus,
  Key,
  Edit,
  Pin,
  MapPin,
  Eye,
  QrCode,
  Share2,
  Printer,
} from 'lucide-react';
import {
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  useAtriumActions,
} from '../../../services/store';
import { runUndoBatch } from '../../../services/undoEngine';
import { formatMoney } from '../../../utils/rules';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { evaluatePortalReadiness } from '../../../utils/realEstateDepth';
import { RealEstateProperty } from '../../../types';
import { useRealEstateData } from './realEstateData';
import { RealEstatePropertyModal } from './RealEstatePropertyModal';
import { RealEstateLeaseModal } from './RealEstateLeaseModal';
import { RealEstateBuyerMatchPanel } from './RealEstateBuyerMatchPanel';
import { RealEstateSalesPipelinePanel } from './RealEstateSalesPipelinePanel';
import { RealEstateMaintenancePanel } from './RealEstateMaintenancePanel';
import { RealEstateTradeModesPanel } from './RealEstateTradeModesPanel';
import { IsoQrSvg, StandardBarcodeSvg } from '../../common/autoid/AutoIdSvg';
import { UniversalCameraScannerModal } from '../../common/autoid/UniversalCameraScannerModal';
import { ShareArtifactModal } from '../../modals/ShareArtifactModal';
import { PrintSheetModal, PrintSheetPage } from '../../modals/PrintSheetModal';
import {
  buildVerificationUrl,
  downloadBlobFile,
  exportCompositeCardSvgMarkup,
  renderCardOrLabelPngBlob,
} from '../../../utils/autoIdEngine';
import { registerScanLookupEntries, subscribeScanBus } from '../../../services/scanBus';
import { AtriumButton } from '../../ui/AtriumButton';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { EmptyState } from '../../../atrium/components/EmptyState';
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
  InspectorBigStat,
  InspectorListItem,
  InspectorNotesField,
  KineticRowData,
  KineticRowFanAction,
  KineticDetailAction,
  KineticEmptyStateMotion,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';

export const RealEstatePropertiesView: React.FC<any> = () => {
  const { language, currentBranch, branches, isSyncing, networkMode, activeRealEstateRole, businessConfig } = useAtriumSelector(
    (s) => ({
      language: s.language,
      currentBranch: selectCurrentBranchFromState(s),
      branches: s.branches,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      activeRealEstateRole: s.activeRealEstateRole,
      businessConfig: selectCurrentBusinessConfigFromState(s),
    }),
    shallowEqualObjects
  );
  const { retryCloudSync } = useAtriumActions();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();
  const categoryCaps = useMemo(
    () => resolveCategoryCapabilities('real_estate', activeRealEstateRole, businessConfig),
    [activeRealEstateRole, businessConfig]
  );
  const hasExplicitModuleOrPreset = Boolean(
    businessConfig?.tradePresetId ||
      (Array.isArray(businessConfig?.enabledModules) && businessConfig.enabledModules.length > 0)
  );
  const isSyndicEnabled =
    (categoryCaps.isModuleEnabled('syndic_copro_calls') || !hasExplicitModuleOrPreset) &&
    !businessConfig?.disabledModules?.includes('syndic_copro_calls');
  const isVefaEnabled =
    (categoryCaps.isModuleEnabled('developer_programs_vefa') || !hasExplicitModuleOrPreset) &&
    !businessConfig?.disabledModules?.includes('developer_programs_vefa');
  const isAr = language === 'ar';
  const isEn = language === 'en';

  const {
    properties,
    mandates,
    leases,
    buyers,
    saleDeals,
    ownerLedger,
    maintenanceTickets,
    syndicBuildings,
    syndicFundCalls,
    syndicAssemblies,
    devPrograms,
    devLots,
    studentBeds,
    vacationStays,
    addProperty,
    updateProperty,
    deleteProperty,
    addLease,
    addBuyer,
    addSaleDeal,
    updateSaleDeal,
    advanceSaleDealStage,
    addMaintenanceTicket,
    updateMaintenanceTicket,
    addSyndicBuilding,
    issueSyndicFundCall,
    recordSyndicAssembly,
    addDevProgram,
    saveDevLot,
    saveStudentBed,
    saveVacationStay,
  } = useRealEstateData();

  const [workspaceMode, setWorkspaceMode] = useState<'portfolio' | 'matching' | 'pipeline' | 'maintenance' | 'trades'>('portfolio');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [typeFilter, setTypeFilter] = useState<string>('All');
  const [listingFilter, setListingFilter] = useState<string>('All');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'calendar'>('list');

  const tabTransition = useTabTransition(workspaceMode, { kind: 'bead' });
  const displayMode = tabTransition.settledTab;
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set<string>(['prop_01']));
  const [sortBy, setSortBy] = useState<string>('title');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [isPropertyModalOpen, setIsPropertyModalOpen] = useState(false);
  const [propertyToEdit, setPropertyToEdit] = useLiveEntityState<RealEstateProperty>(properties);
  const [isLeaseModalOpen, setIsLeaseModalOpen] = useState(false);
  const [leaseProperty, setLeaseProperty] = useLiveEntityState<RealEstateProperty>(properties);

  const [selectedProperty, setSelectedProperty] = useLiveEntityState<RealEstateProperty>(properties);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [activeTab, setActiveTab] = useState<string>('fiche');
  const [inspectorNotes, setInspectorNotes] = useState<string>('');
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [shareProperty, setShareProperty] = useLiveEntityState<RealEstateProperty>(properties);
  const [flyerPrintPage, setFlyerPrintPage] = useState<PrintSheetPage | null>(null);

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  useEffect(() => {
    if (properties.length === 0) return;
    registerScanLookupEntries(
      properties.map((p) => ({
        keys: [p.id, p.livretFoncierNumber, p.title],
        hit: {
          kind: 'asset',
          entityType: 'property',
          id: p.id,
          vertical: 'real_estate',
          label: p.title,
          subtitle: `${p.cityWilaya} · ${p.surfaceM2} m²`,
          tokenValue: `ATRIUM:PROP:${p.id}:${p.livretFoncierNumber || p.cityWilaya}`,
        },
      }))
    );
  }, [properties]);

  useEffect(() => {
    const handleFocusEntity = (e: Event) => {
      const detail = (e as CustomEvent<{ entityId?: string }>).detail;
      const targetId = detail?.entityId?.trim().toLowerCase();
      if (!targetId) return;
      const found = properties.find(
        (p) =>
          p.id.toLowerCase() === targetId ||
          (p.livretFoncierNumber && p.livretFoncierNumber.toLowerCase() === targetId)
      );
      if (found) {
        setSelectedProperty(found);
        setActiveTab('fiche');
        setWorkspaceMode('portfolio');
      }
    };
    window.addEventListener('atrium:focus-entity', handleFocusEntity);
    return () => window.removeEventListener('atrium:focus-entity', handleFocusEntity);
  }, [properties]);

  useEffect(() => {
    return subscribeScanBus((event) => {
      const clean = event.raw.trim().toLowerCase();
      const propTokenParts = event.raw.startsWith('ATRIUM:PROP:') ? event.raw.split(':') : null;
      const targetId = propTokenParts?.[2]?.toLowerCase();
      const found = properties.find(
        (p) =>
          (event.lookupHit?.entityType === 'property' && p.id === event.lookupHit.id) ||
          (targetId && p.id.toLowerCase() === targetId) ||
          (p.livretFoncierNumber && p.livretFoncierNumber.toLowerCase() === clean) ||
          p.id.toLowerCase() === clean
      );
      if (found) {
        setSelectedProperty(found);
        setActiveTab('fiche');
        setWorkspaceMode('portfolio');
        return true;
      }
      return false;
    });
  }, [properties]);

  const activeProperty = useMemo(() => {
    if (!selectedProperty) return null;
    return properties.find((p) => p.id === selectedProperty.id) || selectedProperty;
  }, [selectedProperty, properties]);

  const propertyLeaseMap = useMemo(() => {
    const map = new Map<string, (typeof leases)[number]>();
    leases.forEach((l) => map.set(l.propertyId, l));
    return map;
  }, [leases]);

  const rentedCount = useMemo(() => properties.filter((p) => p.status === 'Rented').length, [properties]);
  const availableCount = useMemo(() => properties.filter((p) => p.status === 'Available').length, [properties]);
  const occupancyRate = properties.length > 0 ? Math.round((rentedCount / properties.length) * 100) : 0;

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    properties.forEach((p) => {
      const b = resolveRecordBranch(p, branchesById, currentBranch, language);
      const key = b.id || b.name;
      map.set(key, (map.get(key) || 0) + 1);
    });
    return map;
  }, [properties, branchesById, currentBranch, language]);

  const branchOptions = useMemo(() => {
    const opts: Array<{ value: string; label: string; count: number }> = [
      { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: properties.length },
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
        count: branchCounts.get(currentBranch.id) || properties.length,
      });
    }
    return opts;
  }, [branches, currentBranch, branchCounts, properties.length, isAr, isEn]);

  const filteredProperties = useMemo(() => {
    return properties.filter((p) => {
      if (statusFilter !== 'All' && p.status !== statusFilter) return false;
      if (typeFilter !== 'All' && p.propertyType !== typeFilter) return false;
      if (listingFilter !== 'All' && p.listingType !== listingFilter) return false;
      if (branchFilter !== 'All') {
        const b = resolveRecordBranch(p, branchesById, currentBranch, language);
        if ((b.id || b.name) !== branchFilter) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const b = resolveRecordBranch(p, branchesById, currentBranch, language);
        const matches =
          p.title.toLowerCase().includes(q) ||
          p.address.toLowerCase().includes(q) ||
          p.cityWilaya.toLowerCase().includes(q) ||
          p.ownerName.toLowerCase().includes(q) ||
          b.name.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [properties, statusFilter, typeFilter, listingFilter, branchFilter, searchQuery, branchesById, currentBranch, language]);

  const sortedProperties = useMemo(() => {
    const list = [...filteredProperties];
    list.sort((a, b) => {
      const aPinned = pinnedIds.has(a.id);
      const bPinned = pinnedIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;
      let cmp = 0;
      if (sortBy === 'title') cmp = a.title.localeCompare(b.title);
      else if (sortBy === 'price') cmp = a.priceDzd - b.priceDzd;
      else if (sortBy === 'surface') cmp = a.surfaceM2 - b.surfaceM2;
      else if (sortBy === 'status') cmp = a.status.localeCompare(b.status);
      else if (sortBy === 'branch') {
        const ba = resolveRecordBranch(a, branchesById, currentBranch, language).name;
        const bb = resolveRecordBranch(b, branchesById, currentBranch, language).name;
        cmp = ba.localeCompare(bb);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [filteredProperties, pinnedIds, sortBy, sortDir, branchesById, currentBranch, language]);

  const handleOpenAdd = useCallback(() => {
    if (isReadOnlyAuditor) return;
    setPropertyToEdit(null);
    setIsPropertyModalOpen(true);
  }, [isReadOnlyAuditor]);

  const handleOpenEdit = useCallback((p: RealEstateProperty) => {
    if (isReadOnlyAuditor) return;
    setPropertyToEdit(p);
    setIsPropertyModalOpen(true);
  }, [isReadOnlyAuditor]);

  const handleDelete = useCallback(
    (p: RealEstateProperty) => {
      if (isReadOnlyAuditor) return;
      deleteProperty(p.id);
      if (selectedProperty?.id === p.id) setSelectedProperty(null);
    },
    [deleteProperty, isReadOnlyAuditor, selectedProperty?.id]
  );

  const handleBulkDelete = useCallback(
    (ids: Set<string>) => {
      if (isReadOnlyAuditor) return;
      runUndoBatch(
        {
          vertical: 'real_estate',
          operationType: 'bulk',
          branchId: currentBranch?.id || 'branch_realestate_main',
          summary: isAr
            ? `حذف ${ids.size} عقارات`
            : isEn
            ? `Deleted ${ids.size} properties`
            : `Suppression de ${ids.size} biens immobiliers`,
          affectedCount: ids.size,
        },
        () => {
          ids.forEach((id) => deleteProperty(id));
        }
      );
      if (selectedProperty && ids.has(selectedProperty.id)) setSelectedProperty(null);
      setSelectedIds(new Set());
    },
    [deleteProperty, isReadOnlyAuditor, selectedProperty, currentBranch?.id, isAr, isEn]
  );

  const handleTogglePin = useCallback((item: RealEstateProperty) => {
    setPinnedIds((prev) => {
      const next = new Set(prev);
      if (next.has(item.id)) next.delete(item.id);
      else next.add(item.id);
      return next;
    });
  }, []);

  const handleSelectProperty = useCallback((p: RealEstateProperty, openerEl?: HTMLElement | null) => {
    setSelectedProperty(p);
    setDrawerOpenerEl(openerEl || null);
    setActiveTab('fiche');
    setInspectorNotes("Bien sous mandat d'agence. Clés disponibles pour visites. État des lieux initial conforme.");
  }, []);

  const handleOpenNewLease = useCallback((p: RealEstateProperty) => {
    setLeaseProperty(p);
    setIsLeaseModalOpen(true);
  }, []);

  const handleSaveNotes = (val: string) => {
    setInspectorNotes(val);
    showToast(isAr ? 'تم حفظ ملاحظات العقار' : 'Observations de gestion enregistrées', 'success');
  };

  const handleExportCSV = useCallback(() => {
    const headers = [
      'ID',
      'Titre',
      'Type',
      'Opération',
      'Branche',
      'Surface (m²)',
      'Pièces',
      'Adresse',
      'Wilaya',
      `Prix/Loyer (${businessCurrency})`,
      'Statut',
      'Bailleur',
      'Téléphone',
      'Verification Link',
    ];
    const rows = sortedProperties.map((p) => {
      const b = resolveRecordBranch(p, branchesById, currentBranch, language);
      return [
        p.id,
        p.title,
        p.propertyType,
        p.listingType,
        b.name,
        p.surfaceM2,
        p.roomsCount,
        p.address,
        p.cityWilaya,
        p.priceDzd,
        p.status,
        p.ownerName,
        p.ownerPhone,
        buildVerificationUrl(`ATRIUM:PROP:${p.id}:${p.livretFoncierNumber || p.cityWilaya}`),
      ];
    });
    downloadCsvSafe(`realestate_properties_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    showToast(isAr ? 'تم تصدير محفظة العقارات' : 'Export CSV du portefeuille immobilier terminé', 'info');
  }, [sortedProperties, branchesById, currentBranch, language, isAr]);

  const activeFiltersCount = useMemo(() => {
    let c = 0;
    if (typeFilter !== 'All') c++;
    if (listingFilter !== 'All') c++;
    if (branchFilter !== 'All') c++;
    return c;
  }, [typeFilter, listingFilter, branchFilter]);

  const hasAnyFilters = statusFilter !== 'All' || typeFilter !== 'All' || listingFilter !== 'All' || branchFilter !== 'All' || searchQuery.trim().length > 0;

  const resetAllFilters = useCallback(() => {
    setSearchQuery('');
    setStatusFilter('All');
    setTypeFilter('All');
    setListingFilter('All');
    setBranchFilter('All');
  }, []);

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (statusFilter !== 'All') {
      chips.push({
        key: 'status',
        label: statusFilter === 'Rented' ? (isAr ? 'مؤجر' : 'Loué') : (isAr ? 'شاغر' : 'Disponible'),
        onRemove: () => setStatusFilter('All'),
      });
    }
    if (typeFilter !== 'All') {
      chips.push({ key: 'type', label: typeFilter, onRemove: () => setTypeFilter('All') });
    }
    if (listingFilter !== 'All') {
      chips.push({
        key: 'listing',
        label: listingFilter === 'Rental' ? (isAr ? 'كراء' : 'Location') : (isAr ? 'بيع' : 'Vente'),
        onRemove: () => setListingFilter('All'),
      });
    }
    if (branchFilter !== 'All') {
      const bLabel = branchOptions.find((b) => b.value === branchFilter)?.label || branchFilter;
      chips.push({ key: 'branch', label: bLabel, onRemove: () => setBranchFilter('All') });
    }
    return chips;
  }, [statusFilter, typeFilter, listingFilter, branchFilter, branchOptions, isAr]);

  const filterSections: KineticFilterSection[] = useMemo(
    () => [
      {
        id: 'type',
        label: isAr ? 'نوع العقار' : isEn ? 'Property Type' : 'Type de Bien',
        value: typeFilter,
        onChange: setTypeFilter,
        kind: 'tiles',
        columns: 3,
        options: [
          { value: 'All', label: isAr ? 'الكل' : 'Tous', count: properties.length },
          { value: 'Apartment', label: isAr ? 'شقق' : 'Appartement', count: properties.filter((p) => p.propertyType === 'Apartment').length },
          { value: 'Villa', label: isAr ? 'فيلات' : 'Villa', count: properties.filter((p) => p.propertyType === 'Villa').length },
          { value: 'Office', label: isAr ? 'مكاتب' : 'Bureaux', count: properties.filter((p) => p.propertyType === 'Office').length },
          { value: 'Commercial', label: isAr ? 'تجاري' : 'Commercial', count: properties.filter((p) => p.propertyType === 'Commercial').length },
          { value: 'Land', label: isAr ? 'أرض' : 'Terrain', count: properties.filter((p) => p.propertyType === 'Land').length },
        ],
      },
      {
        id: 'listing',
        label: isAr ? 'نوع العملية' : isEn ? 'Operation' : 'Opération',
        value: listingFilter,
        onChange: setListingFilter,
        kind: 'segmented',
        options: [
          { value: 'All', label: isAr ? 'الكل' : 'Toutes', count: properties.length },
          { value: 'Rental', label: isAr ? 'إيجار' : 'Location', count: properties.filter((p) => p.listingType === 'Rental').length },
          { value: 'Sale', label: isAr ? 'بيع' : 'Vente', count: properties.filter((p) => p.listingType === 'Sale').length },
        ],
      },
      {
        id: 'branch',
        label: isAr ? 'الفرع / الوكالة' : isEn ? 'Branch' : 'Agence / Branche',
        value: branchFilter,
        onChange: setBranchFilter,
        kind: 'tiles',
        columns: 2,
        options: branchOptions,
      },
    ],
    [typeFilter, listingFilter, branchFilter, properties, branchOptions, isAr, isEn]
  );

  const columns: ColumnDefinition<RealEstateProperty>[] = useMemo(
    () => [
      {
        key: 'title',
        header: isAr ? 'العقار / الوحدة' : 'Bien & Localisation',
        width: '3.2*',
        sortable: true,
        renderCell: (p) => {
          const isPinned = pinnedIds.has(p.id);
          const thumb = p.featuredPhotoUrl || p.photoUrls?.[0];
          const readiness = evaluatePortalReadiness(p);
          return (
            <div className="flex items-center gap-3 min-w-0 pr-2">
              {thumb ? (
                <img
                  src={thumb}
                  alt={p.title}
                  data-sq="tile"
                  className="w-10 h-10 object-cover shrink-0 bg-[var(--chip)]"
                />
              ) : (
                <div data-sq="tile" data-sq-border="none" className="w-10 h-10 bg-[var(--atr-hl)] text-[var(--brand-text)] font-semibold t-small flex items-center justify-center shrink-0">
                  <Building2 size={20} strokeWidth={1.8} aria-hidden="true" />
                </div>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="t-small font-semibold text-[var(--ink)] truncate">{p.title}</span>
                  {isPinned && <span className="t-small text-amber-500 font-semibold">📌 VIP</span>}
                </div>
                <div className="flex items-center gap-2 mt-0.5 t-cap text-[var(--muted)] tabular-nums">
                  <span>{p.cityWilaya}</span>
                  <span>·</span>
                  <span>{p.surfaceM2} m²</span>
                  <span>·</span>
                  <span>{p.roomsCount} {isAr ? 'غرف' : 'pièces'}</span>
                  {readiness.activePortals.length > 0 && (
                    <>
                      <span>·</span>
                      <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                        {readiness.score}% ({readiness.activePortals.length} {isAr ? 'بوابات' : isEn ? 'portals' : 'portails'})
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>
          );
        },
      },
      {
        key: 'owner',
        header: isAr ? 'المالك / الاتصال' : 'Bailleur & Contact',
        width: '2.2*',
        renderCell: (p) => (
          <div>
            <div className="t-small font-semibold text-[var(--ink)] truncate">{p.ownerName}</div>
            <div className="t-cap tabular-nums text-[var(--muted)] mt-0.5">{p.ownerPhone}</div>
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الوكالة' : isEn ? 'Branch' : 'Agence',
        width: '1.8*',
        sortable: true,
        renderCell: (p) => {
          const b = resolveRecordBranch(p, branchesById, currentBranch, language);
          return (
            <div className="t-small font-medium text-[var(--atr-ink-2)] truncate flex items-center gap-2">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><MapPin size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
              <span className="truncate">{b.name}</span>
            </div>
          );
        },
      },
      {
        key: 'price',
        header: isAr ? 'السعر / الإيجار' : 'Loyer / Prix',
        width: '2.0*',
        sortable: true,
        renderCell: (p) => (
          <div>
            <span className="t-small tabular-nums font-semibold text-[var(--brand-text)]">{formatMoney(p.priceDzd, businessCurrency)}</span>
            <div className="t-cap text-[var(--muted)]">
              {p.listingType === 'Rental' ? (isAr ? '/ شهر' : '/ mois') : (isAr ? 'بيع' : 'Vente')}
            </div>
          </div>
        ),
      },
      {
        key: 'status',
        header: isAr ? 'الحالة' : 'Statut',
        width: '1.8*',
        sortable: true,
        renderCell: (p) => {
          const isRented = p.status === 'Rented';
          return (
            <div className="text-center">
              <span
                className={`inline-flex items-center gap-2 px-3 py-1 rounded-full t-small font-semibold ${
                  isRented
                    ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400'
                    : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${isRented ? 'bg-blue-500' : 'bg-emerald-500'}`} />
                {isRented ? (isAr ? 'مؤجر' : 'Loué') : isAr ? 'شاغر' : 'Disponible'}
              </span>
            </div>
          );
        },
      },
    ],
    [pinnedIds, branchesById, currentBranch, language, businessCurrency, isAr, isEn]
  );

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: properties.length > 0,
  });

  if (showSkeleton && (properties.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.5*', minWidth: '180px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '100px', minWidth: '80px' },
        ]}
        hasIcon
        hasFacility
        hasActionBtn
        actionBtnWidth={140}
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        onRetry={retryCloudSync || retry}
      />
    );
  }

  const activeBranchInfo = activeProperty ? resolveRecordBranch(activeProperty, branchesById, currentBranch, language) : null;

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <ScreenHeaderBar
        icon={<Building2 size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={isAr ? 'العقارات' : isEn ? 'Properties' : 'Biens'}
        secondaryActions={
          <AtriumButton
            variant="outline"
            size="sm"
            onClick={() => setIsScannerOpen(true)}
            icon={<QrCode size={16} strokeWidth={2} aria-hidden="true" />}
          >
            {isAr ? 'مسح عقار / بطاقة' : isEn ? 'Scan Lot / QR' : 'Scanner Bien'}
          </AtriumButton>
        }
        primaryAction={
          !isReadOnlyAuditor && workspaceMode === 'portfolio'
            ? {
                label: isAr ? 'إضافة عقار' : isEn ? 'New Property' : 'Nouveau Bien',
                onClick: handleOpenAdd,
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                dataAction: 're-property',
              }
            : undefined
        }
      />

      <BeadTabs
        value={workspaceMode}
        onValueChange={(v) => setWorkspaceMode(v as 'portfolio' | 'matching' | 'pipeline' | 'maintenance' | 'trades')}
        onTransitionSettle={tabTransition.notifySettled}
        aria-label={isAr ? 'أقسام العقارات' : isEn ? 'Real Estate Sections' : 'Sections Immobilier'}
        options={[
          { value: 'portfolio', label: isAr ? 'محفظة العقارات' : isEn ? 'Portfolio' : 'Portefeuille Biens' },
          { value: 'matching', label: isAr ? 'مطابقة المشترين' : isEn ? 'Buyer Match' : 'Rapprochement & WhatsApp' },
          { value: 'pipeline', label: isAr ? 'مسار المبيعات والتوثيق' : isEn ? 'Sales Pipeline' : 'Pipeline Ventes', count: saleDeals.length },
          { value: 'maintenance', label: isAr ? 'الصيانة والأشغال' : isEn ? 'Maintenance' : 'Maintenance', count: maintenanceTickets.length },
          {
            value: 'trades',
            label: isAr
              ? 'الأنماط المتخصصة'
              : isEn
              ? 'Trade Modes'
              : [
                  ...(isSyndicEnabled ? ['Syndic'] : []),
                  ...(isVefaEnabled ? ['VEFA'] : []),
                  'Résidences',
                ].join(' / '),
          },
        ]}
      />

      <TabTransitionPanel
        isSwitching={tabTransition.isSwitching}
        revealKey={tabTransition.revealKey}
        skeleton={
          <VerticalTabSkeleton
            preset={
              workspaceMode === 'portfolio'
                ? viewMode === 'grid'
                  ? 'collection_grid'
                  : 'collection_table'
                : workspaceMode === 'matching'
                ? 'split_workspace'
                : workspaceMode === 'pipeline'
                ? 'kanban'
                : workspaceMode === 'maintenance'
                ? 'collection_table'
                : 'form_cards'
            }
          />
        }
      >
      {displayMode === 'matching' && (
        <RealEstateBuyerMatchPanel
          properties={properties}
          buyers={buyers}
          onAddBuyer={addBuyer}
        />
      )}

      {displayMode === 'pipeline' && (
        <RealEstateSalesPipelinePanel
          saleDeals={saleDeals}
          properties={properties}
          mandates={mandates}
          onAddSaleDeal={addSaleDeal}
          onUpdateSaleDeal={updateSaleDeal}
          onAdvanceStage={advanceSaleDealStage}
        />
      )}

      {displayMode === 'maintenance' && (
        <RealEstateMaintenancePanel
          tickets={maintenanceTickets}
          properties={properties}
          leases={leases}
          ownerLedger={ownerLedger}
          onAddTicket={addMaintenanceTicket}
          onUpdateTicket={updateMaintenanceTicket}
        />
      )}

      {displayMode === 'trades' && (
        <RealEstateTradeModesPanel
          properties={properties}
          syndicBuildings={syndicBuildings}
          syndicFundCalls={syndicFundCalls}
          syndicAssemblies={syndicAssemblies}
          devPrograms={devPrograms}
          devLots={devLots}
          studentBeds={studentBeds}
          vacationStays={vacationStays}
          onAddSyndicBuilding={addSyndicBuilding}
          onIssueSyndicFundCall={issueSyndicFundCall}
          onRecordSyndicAssembly={recordSyndicAssembly}
          onAddDevProgram={addDevProgram}
          onSaveDevLot={saveDevLot}
          onSaveStudentBed={saveStudentBed}
          onSaveVacationStay={saveVacationStay}
        />
      )}

      {displayMode === 'portfolio' && (
      <div className="space-y-6">
        <ScreenKpiBanner
          heading={
            isAr
              ? 'مؤشرات المحفظة العقارية ونسبة الإشغال'
              : isEn
              ? 'Portfolio Indicators & Occupancy Rate'
              : "Indicateurs de Portefeuille & Taux d'Occupation"
          }
          language={language}
          primaryCard={{
            label: isAr ? 'شاغرة متاحة' : isEn ? 'Available Lots' : 'Biens Disponibles',
            badgeText: isAr ? 'جاهز للتأجير/البيع' : isEn ? 'Available' : 'Disponibles',
            count: availableCount,
            tone: 'emerald',
            isActive: statusFilter === 'Available',
            onToggle: () => setStatusFilter((prev) => (prev === 'Available' ? 'All' : 'Available')),
          }}
          secondaryCard={{
            label: isAr ? 'وحدات مؤجرة' : isEn ? 'Rented Units' : 'Biens Loués',
            badgeText: isAr ? 'عقد سارٍ' : isEn ? 'Active lease' : 'Sous bail actif',
            count: rentedCount,
            tone: 'terracotta',
            isActive: statusFilter === 'Rented',
            onToggle: () => setStatusFilter((prev) => (prev === 'Rented' ? 'All' : 'Rented')),
          }}
          darkCard={{
            label: isAr ? 'نسبة الإشغال والتوثيق' : isEn ? 'Occupancy & Escrow Security' : 'Taux Occupation & Sécurité',
            badgeCount: properties.length,
            badgePrefix: '',
            badgeSuffix: isAr ? 'عقار' : isEn ? 'units' : 'lots',
            valueCount: occupancyRate,
            valuePrefix: '',
            valueSuffix: '%',
            caption: isAr
              ? 'عقود موثقة وضمانات محفوظة'
              : isEn
              ? 'Notarized leases & escrowed deposits'
              : 'Baux notariés & cautions séquestrées',
          }}
        />
        <ScreenPod>
        <ScreenCollectionToolbar
          title={isAr ? 'دليل العقارات' : isEn ? 'Property Portfolio' : 'Inventaire Immobilier'}
          liveRegionText={`${sortedProperties.length} ${isAr ? 'عقار' : 'biens'}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={isAr ? 'بحث بالاسم، المدينة، المالك...' : 'Recherche bien, quartier, bailleur...'}
          statusOptions={[
            { value: 'All', label: isAr ? 'الكل' : 'Tous', count: properties.length },
            { value: 'Available', label: isAr ? 'شاغر' : 'Disponibles', count: availableCount },
            { value: 'Rented', label: isAr ? 'مؤجر' : 'Loués', count: rentedCount },
          ]}
          statusValue={statusFilter}
          onStatusChange={setStatusFilter}
          hasActiveAdvancedFilters={activeFiltersCount > 0}
          activeFiltersCount={activeFiltersCount}
          isFilterModalOpen={isFilterModalOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={() => setIsFilterModalOpen((prev) => !prev)}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onViewTransitionSettle={viewTransition.notifySettled}
          onExport={handleExportCSV}
          activeChips={activeChips}
          onResetAllFilters={resetAllFilters}
        />

        <TabTransitionPanel
          isSwitching={viewTransition.isSwitching}
          revealKey={viewTransition.revealKey}
          skeleton={<VerticalTabSkeleton preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'} />}
        >
        <UniversalDataCollection
          hideToolbar
          items={sortedProperties}
          keyExtractor={(p) => p.id}
          defaultViewMode="list"
          viewMode={viewTransition.settledTab === 'grid' ? 'grid' : 'list'}
          columns={columns}
          sortBy={sortBy}
          sortDirection={sortDir}
          onSortChange={(key, dir) => {
            setSortBy(key);
            setSortDir(dir);
          }}
          selectedIds={selectedIds}
          onSelectionChange={setSelectedIds}
          onBulkDelete={!isReadOnlyAuditor ? handleBulkDelete : undefined}
          isPinned={(p) => pinnedIds.has(p.id)}
          onTogglePin={handleTogglePin}
          openItemId={activeProperty?.id}
          onItemClick={handleSelectProperty}
          onViewDetails={handleSelectProperty}
          onEdit={!isReadOnlyAuditor ? handleOpenEdit : undefined}
          onDelete={!isReadOnlyAuditor ? handleDelete : undefined}
          getRowMeta={(p): Partial<KineticRowData> => {
            const bInfo = resolveRecordBranch(p, branchesById, currentBranch, language);
            const isRented = p.status === 'Rented';
            return {
              title: p.title,
              subline: `${p.cityWilaya} · ${p.surfaceM2} m² · ${p.roomsCount} ${isAr ? 'غرف' : 'pièces'}`,
              avatarText: (p.title || 'RE').slice(0, 2).toUpperCase(),
              avatarColor: 'var(--pri)',
              categoryLabel: p.propertyType,
              branchName: bInfo.name,
              branchCode: bInfo.code,
              isPinned: pinnedIds.has(p.id),
              statusLabel: isRented ? (isAr ? 'مؤجر' : 'Loué') : isAr ? 'شاغر' : 'Disponible',
              statusVariant: isRented ? 'info' : 'active',
              metricPrimary: formatMoney(p.priceDzd, businessCurrency),
              metricSecondary: p.listingType === 'Rental' ? '/ mois' : 'Vente',
              detailCol1: { heading: isAr ? 'المالك' : 'Bailleur', primaryText: p.ownerName },
              detailCol2: { heading: isAr ? 'المساحة' : 'Surface', primaryText: `${p.surfaceM2} m²` },
              detailCol3: { heading: isAr ? 'العملية' : 'Opération', primaryText: p.listingType === 'Rental' ? 'Location' : 'Vente' },
            };
          }}
          getFanActions={(p): KineticRowFanAction[] => [
            ...(!isReadOnlyAuditor
              ? [
                  {
                    id: 'lease',
                    label: isAr ? 'عقد إيجار' : 'Nouveau Bail',
                    icon: <Key size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: (e: React.MouseEvent) => {
                      e.stopPropagation();
                      handleOpenNewLease(p);
                    },
                  },
                  {
                    id: 'edit',
                    label: isAr ? 'تعديل' : 'Modifier',
                    icon: <Edit size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: (e: React.MouseEvent) => {
                      e.stopPropagation();
                      handleOpenEdit(p);
                    },
                  },
                ]
              : []),
            {
              id: 'inspect',
              label: isAr ? 'عرض' : 'Détails',
              icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: (e) => {
                e.stopPropagation();
                handleSelectProperty(p, e.currentTarget);
              },
            },
          ]}
          getDetailActions={(p): KineticDetailAction[] =>
            isReadOnlyAuditor
              ? []
              : [
                  {
                    id: 'lease',
                    label: isAr ? 'عقد إيجار' : 'Nouveau Bail',
                    icon: <Key size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => handleOpenNewLease(p),
                  },
                  {
                    id: 'edit',
                    label: isAr ? 'تعديل' : 'Modifier',
                    icon: <Edit size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => handleOpenEdit(p),
                  },
                ]
          }
          emptyTitle={isAr ? 'لا توجد عقارات مطابقة' : 'Aucun bien immobilier'}
          emptyDescription={
            isAr
              ? 'أضف أول عقار للمحفظة أو أعد ضبط معايير البحث'
              : 'Ajoutez un premier bien ou modifiez vos filtres de recherche'
          }
          primaryActionLabel={isAr ? 'إضافة عقار' : 'Nouveau Bien'}
          onAddFirstItem={!isReadOnlyAuditor ? handleOpenAdd : undefined}
          onResetFilters={resetAllFilters}
          hasActiveFilters={hasAnyFilters}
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
        displayCount={sortedProperties.length}
        entityPluralLabel={isAr ? 'عقار' : isEn ? 'properties' : 'biens'}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={() => {
          setTypeFilter('All');
          setListingFilter('All');
          setBranchFilter('All');
        }}
        sections={filterSections}
      />

      <KineticSlideOverInspector
        isOpen={Boolean(activeProperty)}
        item={activeProperty}
        allItems={sortedProperties}
        keyExtractor={(p) => p.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activeProperty?.title || ''}
        subtitle={activeProperty ? `${activeProperty.propertyType} · ${formatMoney(activeProperty.priceDzd, businessCurrency)}` : ''}
        avatarText={activeProperty?.title?.slice(0, 2).toUpperCase() || 'RE'}
        avatarColor="var(--pri)"
        branchName={activeBranchInfo?.name}
        statusLabel={
          activeProperty?.status === 'Rented'
            ? isAr ? 'مؤجر' : 'Loué'
            : isAr ? 'شاغر متاح' : 'Disponible'
        }
        statusClassName={
          activeProperty?.status === 'Rented'
            ? 'bg-[var(--info-bg)] text-[var(--info-fg)]'
            : 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
        }
        tabs={[
          { id: 'fiche', label: isAr ? 'بيانات العقار' : 'Fiche & Cadastre' },
          { id: 'owner', label: isAr ? 'المالك' : 'Bailleur' },
          { id: 'leases', label: isAr ? 'عقود الإيجار' : 'Baux & Gestion' },
        ]}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onSelectItem={(p) => handleSelectProperty(p)}
        onClose={() => setSelectedProperty(null)}
        onDelete={!isReadOnlyAuditor ? handleDelete : undefined}
        holdToDelete={!isReadOnlyAuditor}
        renderBody={(prop, tab) => {
          const activeLeaseForProp = propertyLeaseMap.get(prop.id);
          return (
            <div className="space-y-4">
              <InspectorSection index={0}>
                <InspectorQuickActions
                  actions={[
                    ...(!isReadOnlyAuditor
                      ? [
                          {
                            id: 'lease',
                            label: isAr ? 'عقد إيجار' : 'Nouveau Bail',
                            icon: <Key size={16} strokeWidth={2} aria-hidden="true" />,
                            primary: true,
                            onClick: () => handleOpenNewLease(prop),
                          },
                          {
                            id: 'edit',
                            label: isAr ? 'تعديل' : 'Modifier',
                            icon: <Edit size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => handleOpenEdit(prop),
                          },
                        ]
                      : []),
                    {
                      id: 'pin',
                      label: pinnedIds.has(prop.id) ? (isAr ? 'مثبت' : 'Épinglé') : (isAr ? 'تثبيت' : 'Épingler'),
                      icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => handleTogglePin(prop),
                    },
                  ]}
                />
              </InspectorSection>

              {tab === 'fiche' && (
                <>
                  <InspectorSection index={1} title={isAr ? 'القيمة' : 'Tarification'}>
                    <InspectorBigStat
                      value={formatMoney(prop.priceDzd, businessCurrency)}
                      tone="accent"
                      caption={`${prop.propertyType} · ${prop.surfaceM2} m² · ${prop.roomsCount} ${isAr ? 'غرف' : 'pièces'}`}
                    />
                  </InspectorSection>
                  <InspectorSection index={2} title={isAr ? 'المواصفات الفنية' : 'Caractéristiques & Cadastre'}>
                    <InspectorCard>
                      <InspectorKeyValue label={isAr ? 'النوع' : 'Type de bien'} value={prop.propertyType} mono={false} />
                      <InspectorKeyValue label={isAr ? 'المساحة' : 'Superficie'} value={`${prop.surfaceM2} m²`} />
                      <InspectorKeyValue label={isAr ? 'الغرف' : 'Pièces'} value={String(prop.roomsCount)} />
                      <InspectorKeyValue label={isAr ? 'العنوان' : 'Adresse'} value={prop.address} mono={false} />
                      <InspectorKeyValue
                        label={isAr ? 'الولاية' : 'Ville & Wilaya'}
                        value={prop.cityWilaya}
                        mono={false}
                        isLast={!prop.legalTitleType && !prop.livretFoncierNumber}
                      />
                      {prop.legalTitleType && (
                        <InspectorKeyValue
                          label="Nature Titre"
                          value={prop.legalTitleType.replace(/_/g, ' ')}
                          mono={false}
                          isLast={!prop.livretFoncierNumber}
                        />
                      )}
                      {prop.livretFoncierNumber && (
                        <InspectorKeyValue label="Livret Foncier" value={prop.livretFoncierNumber} copyText={prop.livretFoncierNumber} isLast />
                      )}
                    </InspectorCard>
                  </InspectorSection>
                  <InspectorSection index={3} title={isAr ? 'بطاقة التعريف العقارية' : isEn ? 'Property Auto-ID Tag' : 'Étiquette Cadastre & QR Bien'}>
                    <InspectorCard>
                      <div className="flex items-center gap-3 p-1">
                        <div className="p-1.5 rounded-lg bg-white border border-black/10 shrink-0">
                          <IsoQrSvg
                            value={buildVerificationUrl(`ATRIUM:PROP:${prop.id}:${prop.livretFoncierNumber || prop.cityWilaya}`)}
                            sizePx={72}
                            className="w-[72px] h-[72px]"
                          />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <StandardBarcodeSvg
                            value={prop.livretFoncierNumber || prop.id.toUpperCase()}
                            format="code128"
                            height={30}
                            className="w-full h-7"
                          />
                          <div className="t-cap text-[var(--muted)] truncate">
                            {prop.title}
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 pt-2 mt-2 border-t border-black/5 dark:border-white/10">
                        <AtriumButton
                          variant="outline"
                          size="sm"
                          onClick={async () => {
                            const url = buildVerificationUrl(`ATRIUM:PROP:${prop.id}:${prop.livretFoncierNumber || prop.cityWilaya}`);
                            const blob = await renderCardOrLabelPngBlob({
                              title: prop.title,
                              subtitle: `${prop.cityWilaya} · ${prop.surfaceM2} m²`,
                              badgeText: prop.livretFoncierNumber || prop.listingType,
                              metaLines: [formatMoney(prop.priceDzd, businessCurrency)],
                              qrValue: url,
                              barcodeValue: prop.livretFoncierNumber || prop.id.toUpperCase(),
                              barcodeFormat: 'code128',
                              footerText: prop.address,
                            });
                            downloadBlobFile(blob, `bien-${prop.id}.png`);
                          }}
                        >
                          PNG
                        </AtriumButton>
                        <AtriumButton
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            const url = buildVerificationUrl(`ATRIUM:PROP:${prop.id}:${prop.livretFoncierNumber || prop.cityWilaya}`);
                            const svg = exportCompositeCardSvgMarkup({
                              title: prop.title,
                              subtitle: `${prop.cityWilaya} · ${prop.surfaceM2} m²`,
                              badgeText: prop.livretFoncierNumber || prop.listingType,
                              metaLines: [formatMoney(prop.priceDzd, businessCurrency)],
                              qrValue: url,
                              barcodeValue: prop.livretFoncierNumber || prop.id.toUpperCase(),
                              barcodeFormat: 'code128',
                              footerText: prop.address,
                            });
                            downloadBlobFile(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `bien-${prop.id}.svg`);
                          }}
                        >
                          SVG
                        </AtriumButton>
                        <AtriumButton
                          variant="outline"
                          size="sm"
                          icon={<Share2 size={16} strokeWidth={2} aria-hidden="true" />}
                          onClick={() => setShareProperty(prop)}
                        >
                          {isAr ? 'مشاركة' : isEn ? 'Share' : 'Partager'}
                        </AtriumButton>
                        <AtriumButton
                          variant="outline"
                          size="sm"
                          icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                          onClick={() => {
                            const token = `ATRIUM:PROP:${prop.id}:${prop.livretFoncierNumber || prop.cityWilaya}`;
                            setFlyerPrintPage({
                              id: prop.id,
                              title: prop.title,
                              subtitle: `${prop.cityWilaya} · ${prop.surfaceM2} m² · ${prop.roomsCount}P`,
                              badgeText: formatMoney(prop.priceDzd, businessCurrency),
                              sections: [
                                {
                                  rows: [
                                    { label: isAr ? 'النوع' : 'Type', value: prop.propertyType },
                                    { label: isAr ? 'العرض' : 'Transaction', value: prop.listingType },
                                    { label: isAr ? 'العنوان' : 'Adresse', value: prop.address },
                                    { label: 'Livret / Ref', value: prop.livretFoncierNumber || prop.id.toUpperCase() },
                                  ],
                                },
                              ],
                              qrValue: token,
                              verifyUrl: buildVerificationUrl(token),
                              barcodeValue: prop.livretFoncierNumber || prop.id.toUpperCase(),
                              barcodeFormat: 'code128',
                              footerNote: isAr ? 'بطاقة عرض ومفاتيح العقار' : 'Fiche vitrine & porte-clés agence',
                            });
                          }}
                        >
                          {isAr ? 'طباعة / ملصق' : isEn ? 'Print Flyer' : 'Imprimer Affiche'}
                        </AtriumButton>
                      </div>
                    </InspectorCard>
                  </InspectorSection>
                </>
              )}

              {tab === 'owner' && (
                <InspectorSection index={1} title={isAr ? 'بيانات المالك' : 'Coordonnées Propriétaire'}>
                  <InspectorCard>
                    <InspectorKeyValue label={isAr ? 'الاسم الكامل' : 'Nom du bailleur'} value={prop.ownerName} mono={false} />
                    <InspectorKeyValue
                      label={isAr ? 'الهاتف' : 'Téléphone'}
                      value={prop.ownerPhone}
                      copyText={prop.ownerPhone}
                      isLast={!prop.ownerNationalId}
                    />
                    {prop.ownerNationalId && (
                      <InspectorKeyValue label="CNI / NIF" value={prop.ownerNationalId} copyText={prop.ownerNationalId} isLast />
                    )}
                  </InspectorCard>
                </InspectorSection>
              )}

              {tab === 'leases' && (
                <>
                  <InspectorSection index={1} title={isAr ? 'عقود الإيجار' : 'Bail Locatif Associé'}>
                      {activeLeaseForProp ? (
                        <InspectorCard>
                          <InspectorListItem
                            title={activeLeaseForProp.tenantName}
                            subtitle={`${activeLeaseForProp.startDate} → ${activeLeaseForProp.endDate}`}
                            metaRight={formatMoney(activeLeaseForProp.monthlyRentDzd, businessCurrency)}
                            badge={{ label: isAr ? 'عقد سارٍ' : 'Bail Actif', tone: 'ok' }}
                            isLast
                          />
                        </InspectorCard>
                      ) : (
                        <KineticEmptyStateMotion motionKey={`re-prop-${prop.id}`}>
                          <EmptyState
                            variant="compact"
                            icon={<Key size={20} strokeWidth={1.8} aria-hidden="true" />}
                            title={isAr ? 'لا يوجد عقد إيجار' : 'Aucun bail actif'}
                            description={isAr ? 'يمكنك تحرير عقد جديد من الأعلى' : 'Créez un bail via les actions rapides'}
                          />
                        </KineticEmptyStateMotion>
                      )}
                  </InspectorSection>
                  <InspectorSection index={2} title={isAr ? 'ملاحظات الوكالة' : "Observations d'Agence"}>
                    {!isReadOnlyAuditor ? (
                      <InspectorNotesField
                        value={inspectorNotes}
                        onSave={handleSaveNotes}
                        placeholder={isAr ? 'أدخل ملاحظات الوكالة...' : 'Disponibilité des clés, travaux à prévoir...'}
                      />
                    ) : (
                      <p className="t-cap text-[var(--atr-ink-2)]">{inspectorNotes || '—'}</p>
                    )}
                  </InspectorSection>
                </>
              )}
            </div>
          );
        }}
      />

      <RealEstatePropertyModal
        isOpen={isPropertyModalOpen}
        onClose={() => {
          setIsPropertyModalOpen(false);
          setPropertyToEdit(null);
        }}
        propertyToEdit={propertyToEdit}
        onSave={(p) => {
          if (propertyToEdit) {
            updateProperty(p);
            if (selectedProperty?.id === p.id) setSelectedProperty(p);
          } else {
            addProperty(p);
          }
          setIsPropertyModalOpen(false);
          setPropertyToEdit(null);
        }}
      />

      <RealEstateLeaseModal
        isOpen={isLeaseModalOpen && Boolean(leaseProperty)}
        onClose={() => {
          setIsLeaseModalOpen(false);
          setLeaseProperty(null);
        }}
        properties={leaseProperty ? [leaseProperty] : []}
        existingLeases={leases}
        onSave={(lease) => {
          if (!leaseProperty) return;
          const updated: RealEstateProperty = { ...leaseProperty, status: 'Rented' };
          runUndoBatch(
            {
              vertical: 'real_estate',
              operationType: 'create',
              branchId: currentBranch?.id || 'branch_realestate_main',
              summary: isAr
                ? `تحرير عقد إيجار — ${leaseProperty.title}`
                : isEn
                ? `Lease created — ${leaseProperty.title}`
                : `Bail locatif — ${leaseProperty.title}`,
              entityLabel: leaseProperty.title,
              toastType: 'success',
            },
            () => {
              addLease(lease);
              updateProperty(updated);
            }
          );
          if (selectedProperty?.id === leaseProperty.id) setSelectedProperty(updated);
          setIsLeaseModalOpen(false);
          setLeaseProperty(null);
        }}
      />

      <UniversalCameraScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        title={isAr ? 'مسح رمز العقار أو الدفتر العقاري' : isEn ? 'Scan Property / Deed Tag' : 'Scanner QR Bien / Livret Foncier'}
        onScanCaptured={(event) => {
          const clean = event.raw.trim().toLowerCase();
          const propTokenParts = event.raw.startsWith('ATRIUM:PROP:') ? event.raw.split(':') : null;
          const targetId = propTokenParts?.[2]?.toLowerCase();
          const found = properties.find(
            (p) =>
              (event.lookupHit?.entityType === 'property' && p.id === event.lookupHit.id) ||
              (targetId && p.id.toLowerCase() === targetId) ||
              (p.livretFoncierNumber && p.livretFoncierNumber.toLowerCase() === clean) ||
              p.id.toLowerCase() === clean
          );
          if (found) {
            setSelectedProperty(found);
            setActiveTab('fiche');
            setWorkspaceMode('portfolio');
            setIsScannerOpen(false);
            showToast({
              type: 'success',
              title: found.title,
              message: `${found.cityWilaya} · ${formatMoney(found.priceDzd, businessCurrency)}`,
            });
          }
        }}
      />

      {shareProperty && (
        <ShareArtifactModal
          isOpen={Boolean(shareProperty)}
          onClose={() => setShareProperty(null)}
          language={language}
          title={shareProperty.title}
          subtitle={`${shareProperty.cityWilaya} · ${shareProperty.surfaceM2} m²`}
          shareText={`${shareProperty.title} — ${shareProperty.cityWilaya} (${formatMoney(shareProperty.priceDzd, businessCurrency)})`}
          verifyUrl={buildVerificationUrl(`ATRIUM:PROP:${shareProperty.id}:${shareProperty.livretFoncierNumber || shareProperty.cityWilaya}`)}
          qrValue={buildVerificationUrl(`ATRIUM:PROP:${shareProperty.id}:${shareProperty.livretFoncierNumber || shareProperty.cityWilaya}`)}
          filenameBase={`bien-${shareProperty.id}`}
          svgMarkup={exportCompositeCardSvgMarkup({
            title: shareProperty.title,
            subtitle: `${shareProperty.cityWilaya} · ${shareProperty.surfaceM2} m²`,
            badgeText: shareProperty.livretFoncierNumber || shareProperty.listingType,
            metaLines: [formatMoney(shareProperty.priceDzd, businessCurrency)],
            qrValue: buildVerificationUrl(`ATRIUM:PROP:${shareProperty.id}:${shareProperty.livretFoncierNumber || shareProperty.cityWilaya}`),
            barcodeValue: shareProperty.livretFoncierNumber || shareProperty.id.toUpperCase(),
            barcodeFormat: 'code128',
            footerText: shareProperty.address,
          })}
          pngBlobFactory={() =>
            renderCardOrLabelPngBlob({
              title: shareProperty.title,
              subtitle: `${shareProperty.cityWilaya} · ${shareProperty.surfaceM2} m²`,
              badgeText: shareProperty.livretFoncierNumber || shareProperty.listingType,
              metaLines: [formatMoney(shareProperty.priceDzd, businessCurrency)],
              qrValue: buildVerificationUrl(`ATRIUM:PROP:${shareProperty.id}:${shareProperty.livretFoncierNumber || shareProperty.cityWilaya}`),
              barcodeValue: shareProperty.livretFoncierNumber || shareProperty.id.toUpperCase(),
              barcodeFormat: 'code128',
              footerText: shareProperty.address,
            })
          }
        />
      )}

      <PrintSheetModal
        isOpen={Boolean(flyerPrintPage)}
        onClose={() => setFlyerPrintPage(null)}
        language={language}
        format="a4"
        title={flyerPrintPage?.title || 'Fiche Vitrine & QR Bien'}
        subtitle={flyerPrintPage?.subtitle}
        pages={flyerPrintPage ? [flyerPrintPage] : []}
      />
    </div>
  );
};
