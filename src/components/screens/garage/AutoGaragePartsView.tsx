import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import {
  Boxes,
  Plus,
  Package,
  MapPin,
  Edit,
  Pin,
  X,
  Check,
  AlertTriangle,
  Tag,
  Printer,
  Share2,
  ShoppingBag,
  Truck,
  ShieldAlert,
  ChevronDown,
} from 'lucide-react';
import {
  resolveInitialDisclosureState,
  formatDisclosureSummary,
} from '../../../utils/modalDisclosure';
import {
  useAtriumSelector,
  useAtriumActions,
  shallowEqualObjects,
  selectCurrentBranchFromState,
  selectCurrentBusinessFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentMembersFromState,
  showToast,
} from '../../../services/store';
import { BoutiqueCaissePanel } from '../../shared/boutique/BoutiqueCaissePanel';
import { resolveBoutiquePermissions } from '../../shared/boutique/boutiqueRbac';
import { getBoutiqueStrings } from '../../shared/boutique/boutiqueI18n';
import { getToneForKey } from '../../shared/boutique/ArticlesCatalogPanel';
import type {
  BoutiqueCatalogItem,
  BoutiqueCustomerOption,
} from '../../shared/boutique/boutiqueTypes';
import { t } from '../../../utils/i18n';
import { pickLocalizedText, runUndoBatch } from '../../../services/undoEngine';
import { formatMoney } from '../../../utils/rules';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { resolveBatchSelection, formatBatchSelectionWarning } from '../../../utils/step5Actions';
import { useGarageData, SparePart } from './garageData';
import { AutoGaragePurchasingPanel } from './AutoGaragePurchasingPanel';
import { WmsBarcodePrintModal, type BarcodeLabelTarget } from '../../common/wms/WmsBarcodePrintModal';
import { IsoQrSvg, StandardBarcodeSvg } from '../../common/autoid/AutoIdSvg';
import { ShareArtifactModal } from '../../modals/ShareArtifactModal';
import {
  buildVerificationUrl,
  exportCompositeCardSvgMarkup,
  renderCardOrLabelPngBlob,
} from '../../../utils/autoIdEngine';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { AtriumButton } from '../../ui/AtriumButton';
import { Button } from '@/atrium/core';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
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
  KineticRowData,
  KineticRowFanAction,
  KineticDetailAction,
  KineticModalShell,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';
import { useGuideEnsureTab } from '../../../guide/useGuideEnsureTab';

const PART_CATEGORIES = [
  'Freinage',
  'Filtration',
  'Suspension',
  'Moteur',
  'Électrique',
  'Huiles & Fluides',
];

export const AutoGaragePartsView: React.FC<any> = () => {
  const {
    account,
    language,
    currentBusiness,
    currentBranch,
    currentUser,
    branches,
    members,
    activeGarageRole,
    currentBusinessConfig,
    isSyncing,
    networkMode,
    lastSyncedAt,
    isSyncTimeout,
  } = useAtriumSelector(
    (s) => ({
      account: s.account,
      language: s.language,
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      currentUser: s.currentUser,
      branches: s.branches,
      members: selectCurrentMembersFromState(s),
      activeGarageRole: s.activeGarageRole,
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      isSyncing: s.isSyncing,
      networkMode: s.networkMode,
      lastSyncedAt: s.lastSyncedAt,
      isSyncTimeout: s.isSyncTimeout,
    }),
    shallowEqualObjects
  );
  const { retryCloudSync } = useAtriumActions();
  const businessCurrency = useBusinessCurrency();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const boutiqueStrings = useMemo(() => getBoutiqueStrings(language), [language]);

  const rawPerms = useMemo(
    () =>
      resolveBoutiquePermissions('auto_garage', {
        currentUser,
        accountId: account?.id,
        businessId: currentBusiness?.id,
        branchId: currentBranch?.id,
        activeGarageRole,
        businessConfig: currentBusinessConfig,
      }),
    [
      currentUser,
      account?.id,
      currentBusiness?.id,
      currentBranch?.id,
      activeGarageRole,
      currentBusinessConfig,
    ]
  );
  const perms = useMemo(
    () =>
      isReadOnlyAuditor
        ? { ...rawPerms, canManageCatalogue: false, canUseCaisse: false }
        : rawPerms,
    [rawPerms, isReadOnlyAuditor]
  );

  const {
    parts,
    fleets,
    suppliers,
    purchaseOrders,
    addPart,
    updatePart,
    deletePart,
    createPurchaseOrder,
    receivePurchaseOrderWithBl,
  } = useGarageData();

  const [activePartsTab, setActivePartsTab] = useState<'caisse' | 'catalog' | 'purchasing' | 'warranties'>(
    () => (perms.canUseCaisse ? 'caisse' : 'catalog')
  );
  useGuideEnsureTab(['shop'], ['caisse', 'catalog', 'purchasing', 'warranties'], setActivePartsTab);
  const partsTabOptions = useMemo(() => {
    const lowCount = parts.filter((p) => p.stockQuantity <= p.minThreshold).length;
    const opts: Array<{ value: 'caisse' | 'catalog' | 'purchasing' | 'warranties'; label: string; icon?: React.ReactNode; count?: number }> = [];
    if (perms.canUseCaisse) {
      opts.push({
        value: 'caisse',
        label: boutiqueStrings.tabCaisse,
        icon: <ShoppingBag size={20} strokeWidth={1.8} aria-hidden="true" />,
      });
    }
    opts.push({
      value: 'catalog',
      label: boutiqueStrings.tabCatalogue,
      icon: <Boxes size={20} strokeWidth={1.8} aria-hidden="true" />,
      count: lowCount > 0 ? lowCount : undefined,
    });
    if (perms.canViewSuppliers) {
      opts.push({
        value: 'purchasing',
        label: isAr ? 'الموردون والطلبيات' : isEn ? 'Suppliers & POs' : 'Fournisseurs & Achats',
        icon: <Truck size={20} strokeWidth={1.8} aria-hidden="true" />,
        count: purchaseOrders.length > 0 ? purchaseOrders.length : undefined,
      });
    }
    if (perms.canViewSuppliers || perms.isExecutive || perms.normalizedRole === 'chef_atelier') {
      opts.push({
        value: 'warranties',
        label: isAr ? 'الضمانات' : isEn ? 'Warranties' : 'Garanties',
      });
    }
    return opts;
  }, [perms, parts, purchaseOrders.length, boutiqueStrings, isAr, isEn]);

  useEffect(() => {
    if (!partsTabOptions.some((o) => o.value === activePartsTab)) {
      setActivePartsTab(partsTabOptions[0]?.value || 'catalog');
    }
  }, [partsTabOptions, activePartsTab]);

  const garageCatalogItems: BoutiqueCatalogItem[] = useMemo(
    () =>
      parts.map((p) => ({
        id: p.id,
        kind: 'product',
        name: p.name,
        sku: p.sku,
        barcode: p.oemReference || p.sku,
        category: p.category,
        priceDzd: p.sellingPriceDzd,
        costDzd: perms.canManageCatalogue ? p.buyingPriceDzd : 0,
        stockQuantity: p.stockQuantity,
        reorderLevel: p.minThreshold,
        unit: p.unit || 'piece',
        branchId: p.branchId,
        description: [p.locationBin, p.compatibility?.join(', ')].filter(Boolean).join(' · '),
        isActive: true,
      })),
    [parts, perms.canManageCatalogue]
  );

  const garageCustomerOptions: BoutiqueCustomerOption[] = useMemo(() => {
    const out: BoutiqueCustomerOption[] = [];
    const seen = new Set<string>();
    (fleets || []).forEach((f) => {
      if (seen.has(f.id)) return;
      seen.add(f.id);
      out.push({
        id: f.id,
        name: f.companyName,
        subtitle: [f.contactPerson, f.phone].filter(Boolean).join(' · '),
        mono: (f.companyName || 'F').charAt(0).toUpperCase(),
        tone: getToneForKey(f.id),
        phone: f.phone,
      });
    });
    members.forEach((m) => {
      if (seen.has(m.id)) return;
      seen.add(m.id);
      out.push({
        id: m.id,
        name: m.fullName,
        subtitle: [m.membershipPlanName, m.phoneNumber].filter(Boolean).join(' · '),
        mono: (m.fullName || 'C').charAt(0).toUpperCase(),
        tone: getToneForKey(m.id),
        phone: m.phoneNumber,
      });
    });
    return out;
  }, [fleets, members]);

  const partsTabTransition = useTabTransition(activePartsTab, { kind: 'bead' });
  const displayPartsTab = partsTabTransition.settledTab;
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set<string>(['part_01']));
  const [sortBy, setSortBy] = useState<string>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [partToEdit, setPartToEdit] = useState<SparePart | null>(null);
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState('Freinage');
  const [stockQuantity, setStockQuantity] = useState('');
  const [minThreshold, setMinThreshold] = useState('');
  const [buyingPriceDzd, setBuyingPriceDzd] = useState('');
  const [sellingPriceDzd, setSellingPriceDzd] = useState('');
  const [locationBin, setLocationBin] = useState('');
  const [compatibility, setCompatibility] = useState('');
  const [showPartLogistics, setShowPartLogistics] = useState(false);

  const [isPoModalOpen, setIsPoModalOpen] = useState(false);
  const [poSupplierId, setPoSupplierId] = useState(suppliers[0]?.id || '');
  const [poPartId, setPoPartId] = useState(parts[0]?.id || '');
  const [poQuantity, setPoQuantity] = useState('');
  const [poUnitCost, setPoUnitCost] = useState('');
  const [poBlNumber, setPoBlNumber] = useState('');

  const [inspectedPart, setInspectedPart] = useState<SparePart | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [activeTab, setActiveTab] = useState<string>('fiche');
  const [inspectorNotes, setInspectorNotes] = useState('');
  const [bulkRestockParts, setBulkRestockParts] = useState<SparePart[] | null>(null);
  const [bulkRestockQty, setBulkRestockQty] = useState<string>('5');
  const [labelTargets, setLabelTargets] = useState<BarcodeLabelTarget[] | null>(null);
  const [sharePart, setSharePart] = useState<SparePart | null>(null);

  const partToLabelTarget = useCallback((p: SparePart): BarcodeLabelTarget => {
    const code = (p.oemReference || p.sku || p.id).trim();
    return {
      code,
      productName: p.name,
      sku: p.sku,
      subtitle: `${p.category} · ${p.locationBin || 'Magasin'}`,
      priceDzd: p.sellingPriceDzd,
      tokenType: 'product',
      verifyToken: `ATRIUM:PART:${p.sku}:${p.id}`,
    };
  }, []);

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const activePart = useMemo(() => {
    if (!inspectedPart) return null;
    return parts.find((p) => p.id === inspectedPart.id) || inspectedPart;
  }, [inspectedPart, parts]);

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    parts.forEach((p) => {
      const bName = resolveRecordBranch(p, branchesById, currentBranch, language).name;
      map.set(bName, (map.get(bName) || 0) + 1);
    });
    return map;
  }, [parts, branchesById, currentBranch, language]);

  const lowStockCount = useMemo(
    () => parts.filter((p) => p.stockQuantity <= p.minThreshold).length,
    [parts]
  );
  const normalStockCount = parts.length - lowStockCount;
  const totalStockUnits = useMemo(
    () => parts.reduce((acc, p) => acc + p.stockQuantity, 0),
    [parts]
  );
  const totalValuation = useMemo(
    () => parts.reduce((acc, p) => acc + p.stockQuantity * p.sellingPriceDzd, 0),
    [parts]
  );

  const filteredParts = useMemo(() => {
    return parts.filter((p) => {
      if (categoryFilter === 'LowStock') {
        if (p.stockQuantity > p.minThreshold) return false;
      } else if (categoryFilter === 'Healthy') {
        if (p.stockQuantity <= p.minThreshold) return false;
      } else if (categoryFilter !== 'All' && p.category !== categoryFilter) {
        return false;
      }
      if (branchFilter !== 'All') {
        const bName = resolveRecordBranch(p, branchesById, currentBranch, language).name;
        if (bName !== branchFilter) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = p.name.toLowerCase().includes(q);
        const matchesSku = p.sku.toLowerCase().includes(q);
        const matchesCat = p.category.toLowerCase().includes(q);
        const matchesLoc = p.locationBin.toLowerCase().includes(q);
        if (!matchesName && !matchesSku && !matchesCat && !matchesLoc) return false;
      }
      return true;
    });
  }, [parts, categoryFilter, branchFilter, searchQuery, branchesById, currentBranch, language]);

  const sortedParts = useMemo(() => {
    const list = [...filteredParts];
    list.sort((a, b) => {
      const aPinned = pinnedIds.has(a.id);
      const bPinned = pinnedIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;

      let cmp = 0;
      if (sortBy === 'sku') {
        cmp = a.sku.localeCompare(b.sku);
      } else if (sortBy === 'name') {
        cmp = a.name.localeCompare(b.name);
      } else if (sortBy === 'branch') {
        const ba = resolveRecordBranch(a, branchesById, currentBranch, language).name;
        const bb = resolveRecordBranch(b, branchesById, currentBranch, language).name;
        cmp = ba.localeCompare(bb);
      } else if (sortBy === 'stockQuantity') {
        cmp = a.stockQuantity - b.stockQuantity;
      } else if (sortBy === 'sellingPrice') {
        cmp = a.sellingPriceDzd - b.sellingPriceDzd;
      } else if (sortBy === 'locationBin') {
        cmp = a.locationBin.localeCompare(b.locationBin);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [filteredParts, pinnedIds, sortBy, sortDir, branchesById, currentBranch, language]);

  const openCreateModal = useCallback(() => {
    setPartToEdit(null);
    setName('');
    setSku('');
    setCategory('Freinage');
    setStockQuantity('');
    setMinThreshold('');
    setBuyingPriceDzd('');
    setSellingPriceDzd('');
    setLocationBin('');
    setCompatibility('');
    setShowPartLogistics(false);
    setIsModalOpen(true);
  }, []);

  const openEditModal = useCallback((p: SparePart) => {
    setPartToEdit(p);
    setName(p.name);
    setSku(p.sku);
    setCategory(p.category);
    setStockQuantity(String(p.stockQuantity));
    setMinThreshold(String(p.minThreshold));
    setBuyingPriceDzd(String(p.buyingPriceDzd));
    setSellingPriceDzd(String(p.sellingPriceDzd));
    setLocationBin(p.locationBin);
    setCompatibility(p.compatibility?.join(', ') || '');
    setShowPartLogistics(
      resolveInitialDisclosureState(true, [p.locationBin, p.compatibility?.join(', ')])
    );
    setIsModalOpen(true);
  }, []);

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedStock = parseInt(stockQuantity, 10);
    const parsedMin = minThreshold === '' ? 1 : parseInt(minThreshold, 10);
    const parsedBuy = parseFloat(buyingPriceDzd);
    const parsedSell = parseFloat(sellingPriceDzd);
    if (
      !name.trim() ||
      !sku.trim() ||
      isNaN(parsedStock) ||
      parsedStock < 0 ||
      isNaN(parsedBuy) ||
      parsedBuy < 0 ||
      isNaN(parsedSell) ||
      parsedSell < 0
    ) {
      showToast({
        type: 'error',
        title: isAr ? 'خطأ' : 'Champs requis',
        message: isAr
          ? 'يرجى إدخال الاسم ورمز SKU والكمية والأسعار بشكل صحيح'
          : 'Veuillez saisir le nom, le SKU, la quantité et les tarifs valides',
      });
      return;
    }
    const activeAccountId = (partToEdit?.accountId || currentBranch?.accountId || account?.id || '').trim();
    const activeBranchId = (partToEdit?.branchId || currentBranch?.id || '').trim();
    if (!activeAccountId || !activeBranchId) {
      showToast({
        type: 'error',
        title: t('tenant_context_missing_title', language),
        message: t('tenant_context_missing_msg', language),
      });
      return;
    }
    const payload: SparePart = {
      id: partToEdit?.id || `part_${Date.now()}`,
      accountId: activeAccountId,
      businessId: currentBusiness?.id || currentBranch?.businessId || '',
      branchId: activeBranchId,
      staffId: currentUser?.id || '',
      name: name.trim(),
      sku: sku.trim(),
      category: category as SparePart['category'],
      stockQuantity: parsedStock,
      minThreshold: isNaN(parsedMin) ? 1 : Math.max(0, parsedMin),
      buyingPriceDzd: parsedBuy,
      sellingPriceDzd: parsedSell,
      locationBin: locationBin.trim(),
      compatibility: compatibility
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      createdAt: partToEdit?.createdAt || new Date().toISOString(),
    };
    if (partToEdit) {
      updatePart(payload);
      if (inspectedPart?.id === payload.id) setInspectedPart(payload);
    } else {
      addPart(payload);
    }
    setIsModalOpen(false);
  };

  const handlePin = useCallback(
    (p: SparePart) => {
      setPinnedIds((prev) => {
        const next = new Set(prev);
        if (next.has(p.id)) next.delete(p.id);
        else next.add(p.id);
        return next;
      });
      showToast({
        type: 'info',
        title: p.sku,
        message: pinnedIds.has(p.id)
          ? isAr
            ? 'تم إلغاء التثبيت'
            : 'Référence désépinglée'
          : isAr
          ? 'تم تثبيت الصنف'
          : 'Référence épinglée',
      });
    },
    [pinnedIds, isAr]
  );

  const handleDelete = useCallback(
    (p: SparePart) => {
      deletePart(p.id);
      if (inspectedPart?.id === p.id) setInspectedPart(null);
    },
    [deletePart, inspectedPart]
  );

  const handleQuickAddStock = useCallback(
    (p: SparePart) => {
      const updated: SparePart = {
        ...p,
        stockQuantity: p.stockQuantity + 5,
      };
      updatePart(updated);
      if (inspectedPart?.id === p.id) setInspectedPart(updated);
    },
    [updatePart, inspectedPart]
  );

  const handleExportCsv = useCallback(() => {
    const headers = [
      'SKU',
      'Désignation',
      'Catégorie',
      'Succursale',
      'Emplacement',
      'Stock',
      'Seuil Min',
      `Prix Achat (${businessCurrency})`,
      `Prix Vente (${businessCurrency})`,
      'Auto-ID Code',
      'Verification Link',
    ];
    const rows = sortedParts.map((p) => {
      const branchInfo = resolveRecordBranch(p, branchesById, currentBranch, language);
      const token = `ATRIUM:PART:${p.sku}:${p.id}`;
      return [
        p.sku,
        p.name,
        p.category,
        branchInfo.name,
        p.locationBin,
        String(p.stockQuantity),
        String(p.minThreshold),
        String(p.buyingPriceDzd),
        String(p.sellingPriceDzd),
        p.oemReference || p.sku,
        buildVerificationUrl(token),
      ];
    });
    downloadCsvSafe(`magasin_pieces_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    showToast({
      type: 'info',
      title: isAr ? 'تصدير CSV' : 'Export CSV',
      message: isAr ? 'تم تصدير ملف قطع الغيار CSV' : 'Export CSV des pièces généré',
    });
  }, [sortedParts, branchesById, currentBranch, language, isAr, businessCurrency]);

  const handleSaveNotes = useCallback(
    (next: string) => {
      if (!activePart || isReadOnlyAuditor) return;
      setInspectorNotes(next);
      showToast({
        type: 'success',
        title: activePart.sku,
        message: isAr ? 'تم حفظ تعليمات التخزين' : 'Consignes de stockage enregistrées',
      });
    },
    [activePart, isAr, isReadOnlyAuditor]
  );

  const getRowMeta = useCallback(
    (p: SparePart): Partial<KineticRowData> => {
      const isLow = p.stockQuantity <= p.minThreshold;
      const br = resolveRecordBranch(p, branchesById, currentBranch, language);
      return {
        title: p.name,
        subline: `${p.sku} · ${p.locationBin}`,
        categoryLabel: p.category,
        statusLabel: `${p.stockQuantity} u.`,
        statusVariant: isLow ? 'warning' : 'active',
        metricPrimary: formatMoney(p.sellingPriceDzd, businessCurrency),
        metricSecondary: `Min: ${p.minThreshold}`,
        branchName: br.name,
        branchCode: br.code,
        detailCol1: {
          heading: isAr ? 'المرجع والتصنيف' : isEn ? 'SKU & Category' : 'Réf & Catégorie',
          primaryText: p.sku,
          secondaryText: `${p.category} · ${p.locationBin}`,
        },
        detailCol2: {
          heading: isAr ? 'الأسعار والهامش' : isEn ? 'Pricing' : 'Tarifs Achat / Vente',
          primaryText: formatMoney(p.sellingPriceDzd, businessCurrency),
          secondaryText: `${isAr ? 'شراء' : isEn ? 'Buy' : 'Achat'}: ${formatMoney(p.buyingPriceDzd, businessCurrency)}`,
        },
        detailCol3: {
          heading: isAr ? 'المخزون والفرع' : isEn ? 'Stock & Branch' : 'Stock & Succursale',
          primaryText: `${p.stockQuantity} ${isAr ? 'وحدة' : isEn ? 'units' : 'u.'} (Min ${p.minThreshold})`,
          secondaryText: br.name,
        },
      };
    },
    [branchesById, businessCurrency, currentBranch, language, isAr, isEn]
  );

  const getFanActions = useCallback(
    (p: SparePart): KineticRowFanAction[] => {
      const actions: KineticRowFanAction[] = [];
      if (perms.canManageCatalogue) {
        actions.push({
          id: 'addStock',
          label: '+5',
          icon: <Plus size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => handleQuickAddStock(p),
        });
      }
      actions.push({
        id: 'label',
        label: isAr ? 'ملصق' : 'Étiquette',
        icon: <Tag size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => setLabelTargets([partToLabelTarget(p)]),
      });
      if (perms.canManageCatalogue) {
        actions.push({
          id: 'edit',
          label: isAr ? 'تعديل' : 'Éditer',
          icon: <Edit size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => openEditModal(p),
        });
      }
      return actions;
    },
    [perms.canManageCatalogue, handleQuickAddStock, openEditModal, partToLabelTarget, isAr]
  );

  const getDetailActions = useCallback(
    (p: SparePart): KineticDetailAction[] => {
      const actions: KineticDetailAction[] = [];
      if (perms.canManageCatalogue) {
        actions.push({
          id: 'addStock',
          label: isAr ? 'إضافة +5 مخزون' : 'Réappro +5',
          icon: <Plus size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => handleQuickAddStock(p),
        });
      }
      actions.push({
        id: 'label',
        label: isAr ? 'طباعة ملصق' : 'Étiquette Code',
        icon: <Tag size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => setLabelTargets([partToLabelTarget(p)]),
      });
      if (perms.canManageCatalogue) {
        actions.push({
          id: 'edit',
          label: isAr ? 'تعديل' : 'Modifier',
          icon: <Edit size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => openEditModal(p),
        });
      }
      return actions;
    },
    [perms.canManageCatalogue, handleQuickAddStock, openEditModal, partToLabelTarget, isAr]
  );

  const columns: ColumnDefinition<SparePart>[] = useMemo(
    () => [
      {
        key: 'sku',
        header: isAr ? 'رمز القطعة' : 'SKU / Réf',
        width: '1.6*',
        sortable: true,
        renderCell: (p) => (
          <div className="flex items-center gap-2">
            <div
              data-sq="ctl-sm"
              data-sq-border="none"
              className="w-8 h-8 bg-orange-50 dark:bg-orange-950/40 text-[var(--brand-text)] flex items-center justify-center tabular-nums font-semibold t-small shrink-0"
            >
              <Boxes size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="tabular-nums font-semibold t-small text-[var(--ink)] flex items-center gap-2">
                <span>{p.sku}</span>
                {pinnedIds.has(p.id) && <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Pin size={20} strokeWidth={1.8} aria-hidden="true" /></span>}
              </div>
              <div className="t-cap text-[var(--muted)] truncate">{p.locationBin}</div>
            </div>
          </div>
        ),
      },
      {
        key: 'name',
        header: isAr ? 'اسم الصنف' : isEn ? 'Part Description' : 'Désignation Pièce',
        width: '2.5*',
        sortable: true,
        renderCell: (p) => (
          <div className="min-w-0">
            <div className="font-semibold t-small text-[var(--ink)] line-clamp-1">{p.name}</div>
            <div className="t-cap text-[var(--muted)]">{p.category}</div>
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'المستودع / الفرع' : isEn ? 'Branch' : 'Succursale',
        width: '1.5*',
        sortable: true,
        renderCell: (p) => {
          const info = resolveRecordBranch(p, branchesById, currentBranch, language);
          return (
            <span className="t-small font-medium text-[var(--atr-ink-2)] truncate block">
              {info.name}
            </span>
          );
        },
      },
      {
        key: 'stockQuantity',
        header: isAr ? 'الكمية المتوفرة' : isEn ? 'Stock' : 'Stock en Rayon',
        width: '1.3*',
        sortable: true,
        renderCell: (p) => {
          const isLow = p.stockQuantity <= p.minThreshold;
          return (
            <div className="flex items-center gap-2">
              <span
                className={`tabular-nums font-semibold t-small px-2 py-1 rounded-full ${
                  isLow
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                    : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                }`}
              >
                {p.stockQuantity} u.
              </span>
              {isLow && <span className="inline-flex items-center justify-center shrink-0 text-[var(--warn-fg)]"><AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>}
            </div>
          );
        },
      },
      {
        key: 'sellingPrice',
        header: isAr ? 'سعر البيع' : isEn ? 'Sale Price' : 'Prix de Vente',
        width: '1.5*',
        sortable: true,
        renderCell: (p) => (
          <div>
            <div className="tabular-nums font-semibold t-small text-[var(--ink)]">
              {formatMoney(p.sellingPriceDzd, businessCurrency)}
            </div>
            {perms.canManageCatalogue && (
              <div className="t-cap text-[var(--muted)]">
                Achat: {formatMoney(p.buyingPriceDzd, businessCurrency)}
              </div>
            )}
          </div>
        ),
      },
      {
        key: 'locationBin',
        header: isAr ? 'الموقع' : isEn ? 'Bin' : 'Emplacement',
        width: '1.3*',
        sortable: true,
        renderCell: (p) => (
          <div className="flex items-center gap-1 t-cap text-[var(--atr-ink-2)]">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><MapPin size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
            <span className="truncate">{p.locationBin}</span>
          </div>
        ),
      },
    ],
    [isAr, isEn, pinnedIds, branchesById, currentBranch, language]
  );

  const hasAdvancedFilters = branchFilter !== 'All' || !['All', 'LowStock', 'Healthy'].includes(categoryFilter);
  const activeAdvancedCount =
    (branchFilter !== 'All' ? 1 : 0) +
    (!['All', 'LowStock', 'Healthy'].includes(categoryFilter) ? 1 : 0);

  const filterSections: KineticFilterSection[] = useMemo(
    () => [
      {
        id: 'category',
        label: isAr ? 'الفئة وحالة المخزون' : isEn ? 'Category & Stock' : 'Catégorie & Alertes',
        value: categoryFilter,
        onChange: setCategoryFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'All', label: isAr ? 'الكل' : 'Toutes', count: parts.length },
          { value: 'LowStock', label: isAr ? 'تنبيهات النقص' : 'Alertes Stock Bas', count: lowStockCount },
          { value: 'Healthy', label: isAr ? 'مخزون آمن' : 'Stock Disponible', count: normalStockCount },
          ...PART_CATEGORIES.map((cat) => ({
            value: cat,
            label: cat,
            count: parts.filter((p) => p.category === cat).length,
          })),
        ],
      },
      {
        id: 'branch',
        label: isAr ? 'المستودع / الفرع' : isEn ? 'Branch' : 'Succursale',
        value: branchFilter,
        onChange: setBranchFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'All', label: isAr ? 'كل الفروع' : isEn ? 'All Branches' : 'Toutes', count: parts.length },
          ...Array.from(branchCounts.entries()).map(([bName, count]) => ({
            value: bName,
            label: bName,
            count,
          })),
        ],
      },
    ],
    [isAr, isEn, categoryFilter, branchFilter, parts, lowStockCount, normalStockCount, branchCounts]
  );

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (categoryFilter !== 'All') {
      chips.push({
        key: 'category',
        label:
          categoryFilter === 'LowStock'
            ? isAr
              ? 'تنبيهات النقص'
              : 'Alertes Stock Bas'
            : categoryFilter === 'Healthy'
            ? isAr
              ? 'مخزون آمن'
              : 'Stock Disponible'
            : categoryFilter,
        onRemove: () => setCategoryFilter('All'),
      });
    }
    if (branchFilter !== 'All') {
      chips.push({
        key: 'branch',
        label: `${isAr ? 'الفرع' : 'Succursale'}: ${branchFilter}`,
        onRemove: () => setBranchFilter('All'),
      });
    }
    return chips;
  }, [categoryFilter, branchFilter, isAr]);

  const handleResetAllFilters = useCallback(() => {
    setSearchQuery('');
    setCategoryFilter('All');
    setBranchFilter('All');
  }, []);

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: parts.length > 0,
  });

  if (showSkeleton && (parts.length === 0 || networkMode === 'force_skeleton')) {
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
        isTimedOut={isTimedOut || isSyncTimeout}
        onRetry={retryCloudSync || retry}
      />
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <ScreenHeaderBar
        icon={<Boxes size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={isAr ? 'القطع' : isEn ? 'Parts' : 'Pièces'}
        secondaryActions={
          perms.canViewSuppliers && !isReadOnlyAuditor && (activePartsTab === 'catalog' || activePartsTab === 'purchasing') ? (
            <AtriumButton
              variant="secondary"
              size="sm"
              onClick={() => {
                const target = activePart || parts[0];
                setPoSupplierId(suppliers[0]?.id || '');
                setPoQuantity('10');
                setPoBlNumber('');
                if (target) {
                  setPoPartId(target.id);
                  setPoUnitCost(target.buyingPriceDzd ? String(target.buyingPriceDzd) : '');
                } else {
                  setPoUnitCost('');
                }
                setIsPoModalOpen(true);
              }}
              icon={<Package size={16} strokeWidth={2} aria-hidden="true" />}
            >
              {isAr ? 'طلبية مورد' : isEn ? 'Supplier PO' : 'Commande Fournisseur'}
            </AtriumButton>
          ) : undefined
        }
        primaryAction={
          perms.canManageCatalogue && activePartsTab === 'catalog'
            ? {
                label: isAr ? 'صنف جديد' : isEn ? 'New Part' : 'Nouvelle Référence',
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: openCreateModal,
                dataAction: 'garage-part',
              }
            : undefined
        }
      />

      <BeadTabs
        value={activePartsTab}
        onValueChange={(v) => setActivePartsTab(v as 'caisse' | 'catalog' | 'purchasing' | 'warranties')}
        onTransitionSettle={partsTabTransition.notifySettled}
        aria-label={isAr ? 'أقسام قطع الغيار' : isEn ? 'Parts Sections' : 'Sections Pièces & Achats'}
        options={partsTabOptions}
      />

      <TabTransitionPanel
        isSwitching={partsTabTransition.isSwitching}
        revealKey={partsTabTransition.revealKey}
        skeleton={
          <VerticalTabSkeleton
            preset={
              activePartsTab === 'caisse'
                ? 'kiosk'
                : activePartsTab === 'catalog'
                ? viewMode === 'grid'
                  ? 'collection_grid'
                  : 'collection_table'
                : 'collection_table'
            }
          />
        }
      >
      {displayPartsTab === 'caisse' && perms.canUseCaisse ? (
        <BoutiqueCaissePanel
          category="auto_garage"
          catalogItems={garageCatalogItems}
          perms={perms}
          isActiveTab={displayPartsTab === 'caisse'}
          customerOptionsOverride={garageCustomerOptions}
          onAddCatalogItem={perms.canManageCatalogue ? openCreateModal : undefined}
          onInspectItem={(item) => {
            const found = parts.find((p) => p.id === item.id);
            if (found) {
              setInspectedPart(found);
              setActivePartsTab('catalog');
            }
          }}
          onAfterSaleLines={(soldLines) => {
            soldLines.forEach((line) => {
              const target = parts.find((p) => p.id === line.item.id);
              if (target) {
                updatePart({
                  ...target,
                  stockQuantity: Math.max(0, target.stockQuantity - line.quantity),
                });
              }
            });
          }}
          onAfterRefundLines={(refunded) => {
            refunded.forEach((r) => {
              const target = parts.find((p) => p.id === r.productId);
              if (target) {
                updatePart({
                  ...target,
                  stockQuantity: target.stockQuantity + r.quantity,
                });
              }
            });
          }}
        />
      ) : displayPartsTab !== 'catalog' && (displayPartsTab !== 'purchasing' || perms.canViewSuppliers) ? (
        <AutoGaragePurchasingPanel mode={displayPartsTab === 'warranties' ? 'warranties' : 'purchasing'} language={language} />
      ) : (
      <div className="space-y-6">
      <ScreenKpiBanner
        heading={
          isAr ? 'مؤشرات المستودع والقطع الحرجة' : isEn ? 'Inventory & Stock Alerts' : 'Niveaux de Stock & Approvisionnement'
        }
        language={language}
        primaryCard={{
          label: isAr ? 'أصناف متوفرة بشكل طبيعي' : isEn ? 'Healthy Stock SKUs' : 'Références Conformes',
          badgeText: isAr ? 'متوفرة' : isEn ? 'In Stock' : 'Stock OK',
          count: normalStockCount,
          isActive: categoryFilter === 'Healthy',
          onToggle: () => setCategoryFilter((prev) => (prev === 'Healthy' ? 'All' : 'Healthy')),
          tone: 'emerald',
          filteredLabel: isAr ? 'تمت التصفية' : 'Filtre actif',
        }}
        secondaryCard={{
          label: isAr ? 'قطع تحت حد الأمان' : isEn ? 'Low Stock Alerts' : 'Alertes Réapprovisionnement',
          badgeText: isAr ? 'حرج' : isEn ? 'Low Stock' : 'Seuil Bas',
          count: lowStockCount,
          isActive: categoryFilter === 'LowStock',
          onToggle: () => setCategoryFilter((prev) => (prev === 'LowStock' ? 'All' : 'LowStock')),
          tone: 'terracotta',
          filteredLabel: isAr ? 'تمت التصفية' : 'Filtre actif',
        }}
        darkCard={{
          label: isAr ? 'القيمة التقديرية للمخزون' : isEn ? 'Total Stock Valuation' : 'Valeur Estimée Stock',
          badgeCount: totalStockUnits,
          badgeSuffix: isAr ? ' وحدة' : ' u.',
          valueCount: totalValuation,
          valueSuffix: ` ${businessCurrency}`,
          caption: isAr ? 'تقييم المخزون بسعر البيع الورشة' : 'Valorisation active prix vente atelier',
        }}
      />
      <ScreenPod>
        {!perms.canManageCatalogue && (
          <div className="mb-3 px-3.5 py-2 rounded-[10px] bg-[var(--atr-soft)] border border-[var(--atr-line)] flex items-center gap-2 text-[12.5px] font-medium text-[var(--text-2)]">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><ShieldAlert size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
            <span>{boutiqueStrings.readOnlyBanner}</span>
          </div>
        )}

        <ScreenCollectionToolbar
          title={isAr ? 'كتالوج قطع الغيار' : isEn ? 'Spare Parts Catalog' : 'Catalogue Pièces de Rechange'}
          language={language}
          liveRegionText={`${sortedParts.length} ${isAr ? 'صنف' : 'références'}`}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={
            isAr ? 'بحث بالرمز، الاسم، الفئة...' : 'Rechercher référence, désignation, rayon...'
          }
          statusValue={['All', 'LowStock', 'Healthy'].includes(categoryFilter) ? categoryFilter : 'All'}
          onStatusChange={setCategoryFilter}
          statusOptions={[
            { value: 'All', label: isAr ? 'الكل' : 'Toutes', count: parts.length },
            { value: 'LowStock', label: isAr ? 'تنبيهات' : 'Alertes', count: lowStockCount },
            { value: 'Healthy', label: isAr ? 'متوفر' : 'Conformes', count: normalStockCount },
          ]}
          hasActiveAdvancedFilters={hasAdvancedFilters}
          activeFiltersCount={activeAdvancedCount}
          isFilterModalOpen={isFilterModalOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={() => setIsFilterModalOpen((prev) => !prev)}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onViewTransitionSettle={viewTransition.notifySettled}
          showViewToggle
          onExport={handleExportCsv}
          activeChips={activeChips}
          onResetAllFilters={handleResetAllFilters}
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
        <UniversalDataCollection
          hideToolbar
          items={sortedParts}
          columns={columns}
          keyExtractor={(p) => p.id}
          viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
          defaultViewMode={displayViewMode}
          sortBy={sortBy}
          sortDirection={sortDir}
          onSortChange={(field, dir) => {
            setSortBy(field);
            setSortDir(dir);
          }}
          selectedIds={selectedIds}
          onSelectionChange={setSelectedIds}
          bulkSecondaryAction={
            perms.canManageCatalogue
              ? {
                  label: isAr ? 'إعادة طلب مجمّع' : 'Réassort groupé',
                  icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: (ids) => {
                    const resolved = resolveBatchSelection(Array.from(ids), sortedParts, (p) => p.id, 200);
                    if (resolved.selectedItems.length === 0) {
                      showToast({
                        type: 'warning',
                        title: isAr ? 'لا توجد قطع محددة' : 'Aucune référence sélectionnée',
                        message: isAr ? 'اختر قطعة غيار واحدة على الأقل.' : 'Sélectionnez au moins une référence de pièce.',
                      });
                      return;
                    }
                    const batchWarn = formatBatchSelectionWarning(resolved, language);
                    if (batchWarn) {
                      showToast({
                        type: 'warning',
                        title: isAr ? 'تنبيه التحديد المجمّع' : isEn ? 'Partial Batch Selection' : 'Sélection partielle',
                        message: batchWarn,
                      });
                    }
                    setBulkRestockParts(resolved.selectedItems);
                    setBulkRestockQty('5');
                  },
                }
              : undefined
          }
          bulkCustomActions={[
            {
              id: 'bulk-labels',
              label: isAr ? 'ملصقات باركود' : isEn ? 'Print Labels' : 'Étiquettes Code',
              icon: <Tag size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: (ids) => {
                const resolved = resolveBatchSelection(Array.from(ids), sortedParts, (p) => p.id, 200);
                if (resolved.selectedItems.length > 0) {
                  setLabelTargets(resolved.selectedItems.map(partToLabelTarget));
                }
              },
            },
          ]}
          onBulkDelete={
            perms.canManageCatalogue
              ? (ids) => {
                  const count = ids.size;
                  runUndoBatch(
                    {
                      operationType: 'bulk',
                      vertical: 'auto_garage',
                      affectedCount: count,
                      summary: pickLocalizedText(language, {
                        fr: `${count} pièces retirées du stock`,
                        en: `${count} spare parts deleted`,
                        ar: `تم حذف ${count} قطع غيار`,
                      }),
                      toastTitle: pickLocalizedText(language, {
                        fr: 'Magasin Pièces',
                        en: 'Spare Parts',
                        ar: 'مخزن القطع',
                      }),
                    },
                    () => {
                      ids.forEach((id) => deletePart(id));
                    }
                  );
                  setSelectedIds(new Set());
                  if (inspectedPart && ids.has(inspectedPart.id)) setInspectedPart(null);
                }
              : undefined
          }
          isPinned={(p) => pinnedIds.has(p.id)}
          onTogglePin={handlePin}
          openItemId={activePart?.id || null}
          onItemClick={(p, el) => {
            setDrawerOpenerEl(el || null);
            setInspectedPart(p);
          }}
          onViewDetails={(p, el) => {
            setDrawerOpenerEl(el || null);
            setInspectedPart(p);
          }}
          getRowMeta={getRowMeta}
          getFanActions={getFanActions}
          getDetailActions={getDetailActions}
          onEdit={perms.canManageCatalogue ? openEditModal : undefined}
          onDelete={perms.canManageCatalogue ? handleDelete : undefined}
          totalCount={parts.length}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          activeChips={activeChips}
          hasActiveFilters={categoryFilter !== 'All' || branchFilter !== 'All' || searchQuery.trim().length > 0}
          onResetFilters={handleResetAllFilters}
          isLoading={isSyncing || networkMode === 'force_skeleton'}
          isOffline={networkMode === 'offline'}
          isTimedOut={isSyncTimeout}
          lastSyncedAt={lastSyncedAt}
          onRetrySync={retryCloudSync}
          emptyIcon={<Package size={20} strokeWidth={1.8} aria-hidden="true" />}
          emptyTitle={
            isAr
              ? 'لا توجد قطع غيار في المخزون'
              : isEn
              ? 'No spare parts in catalog'
              : 'Aucune pièce en catalogue'
          }
          emptyDescription={
            isAr
              ? 'أضف مراجع قطع الغيار مع موقع التخزين وحد التنبيه.'
              : isEn
              ? 'Add spare part references with bin location and low-stock alert thresholds.'
              : 'Ajoutez vos références de pièces avec emplacement rayon et seuil de réapprovisionnement.'
          }
          primaryActionLabel={
            perms.canManageCatalogue
              ? isAr
                ? 'صنف جديد'
                : isEn
                ? 'New Part'
                : 'Nouvelle Référence'
              : undefined
          }
          onAddFirstItem={perms.canManageCatalogue ? openCreateModal : undefined}
          customActions={(p) => {
            const list = [
              {
                id: 'label',
                label: isAr ? 'ملصق' : 'Étiquette',
                icon: <Tag size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => setLabelTargets([partToLabelTarget(p)]),
              },
            ];
            if (perms.canManageCatalogue) {
              list.unshift({
                id: 'addStock',
                label: isAr ? 'إضافة (+5)' : 'Réappro (+5)',
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => handleQuickAddStock(p),
              });
            }
            return list;
          }}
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
        displayCount={sortedParts.length}
        entityPluralLabel={isAr ? 'صنف' : isEn ? 'parts' : 'références'}
        hasActiveFilters={categoryFilter !== 'All' || branchFilter !== 'All'}
        onResetFilters={handleResetAllFilters}
        sections={filterSections}
      />

      <KineticSlideOverInspector
        isOpen={Boolean(activePart)}
        item={activePart}
        allItems={sortedParts}
        keyExtractor={(p) => p.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activePart?.name || ''}
        subtitle={activePart ? `${activePart.sku} · ${activePart.category}` : ''}
        categoryLabel={activePart?.category || (isAr ? 'قطع الغيار' : 'Pièce')}
        avatarText={activePart?.sku.slice(-2) || 'PR'}
        branchName={
          activePart ? resolveRecordBranch(activePart, branchesById, currentBranch, language).name : ''
        }
        statusLabel={
          activePart && activePart.stockQuantity <= activePart.minThreshold
            ? isAr
              ? 'نقص مخزون'
              : 'Seuil Bas'
            : `${activePart?.stockQuantity || 0} u.`
        }
        statusClassName={
          activePart && activePart.stockQuantity <= activePart.minThreshold
            ? 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
            : 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
        }
        tabs={[
          { id: 'fiche', label: isAr ? 'المواصفات' : 'Fiche Pièce' },
          { id: 'stock', label: isAr ? 'الأسعار' : 'Prix & Marges' },
          { id: 'compat', label: isAr ? 'التوافق' : 'Compatibilité' },
        ]}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onSelectItem={(item) => setInspectedPart(item)}
        onClose={() => setInspectedPart(null)}
        onDelete={perms.canManageCatalogue ? handleDelete : undefined}
        holdToDelete={perms.canManageCatalogue}
        renderBody={(part, tab) => {
          const isLow = part.stockQuantity <= part.minThreshold;
          const stockRatio = Math.min(100, Math.round((part.stockQuantity / Math.max(1, part.minThreshold * 3)) * 100));

          if (tab === 'stock') {
            return (
              <>
                <InspectorSection index={0}>
                  <InspectorBigStat
                    value={formatMoney(part.stockQuantity * part.sellingPriceDzd, businessCurrency)}
                    tone="accent"
                    caption={`Valeur totale en rayon (${part.stockQuantity} unités)`}
                  />
                </InspectorSection>
                <InspectorSection index={1} title={isAr ? 'الأسعار والهامش' : 'Tarification & Seuil'}>
                  <InspectorCard>
                    {perms.canManageCatalogue && (
                      <InspectorKeyValue label="Prix Achat Fournisseur" value={formatMoney(part.buyingPriceDzd, businessCurrency)} />
                    )}
                    <InspectorKeyValue label="Prix Vente Client" value={formatMoney(part.sellingPriceDzd, businessCurrency)} tone="ok" />
                    {perms.canManageCatalogue && (
                      <InspectorKeyValue
                        label="Marge Brute Unitaire"
                        value={formatMoney(part.sellingPriceDzd - part.buyingPriceDzd, businessCurrency)}
                        tone="accent"
                      />
                    )}
                    <InspectorKeyValue label="Couverture Stock" value={`${part.stockQuantity} / ${part.minThreshold * 3} u.`} isLast />
                    <InspectorProgressBar percent={stockRatio} tone={isLow ? 'warn' : 'ok'} animateKey={part.id} />
                  </InspectorCard>
                </InspectorSection>
              </>
            );
          }

          if (tab === 'compat') {
            return (
              <InspectorSection index={0} title={isAr ? 'المركبات المتوافقة' : 'Modèles & Motorisations Compatibles'}>
                {part.compatibility && part.compatibility.length > 0 ? (
                  <InspectorCard>
                    {part.compatibility.map((c, i) => (
                      <InspectorListItem
                        key={i}
                        title={c}
                        badge={{ label: 'OE', tone: 'ok' }}
                        isLast={i === (part.compatibility?.length || 1) - 1}
                      />
                    ))}
                  </InspectorCard>
                ) : (
                  <InspectorCard>
                    <InspectorKeyValue label="Compatibilité" value="Référence universelle / adaptable" mono={false} isLast />
                  </InspectorCard>
                )}
              </InspectorSection>
            );
          }

          return (
            <>
              <InspectorSection index={0} title={isAr ? 'إجراءات سريعة' : 'Actions rapides'}>
                <InspectorQuickActions
                  actions={[
                    ...(perms.canManageCatalogue
                      ? [
                          {
                            id: 'addStock',
                            label: isAr ? '+5 مخزون' : '+5 Stock',
                            icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                            primary: true,
                            onClick: () => handleQuickAddStock(part),
                          },
                        ]
                      : []),
                    {
                      id: 'label',
                      label: isAr ? 'ملصق' : 'Étiquette',
                      icon: <Tag size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => setLabelTargets([partToLabelTarget(part)]),
                    },
                    ...(perms.canManageCatalogue
                      ? [
                          {
                            id: 'edit',
                            label: isAr ? 'تعديل' : 'Modifier',
                            icon: <Edit size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => openEditModal(part),
                          },
                        ]
                      : []),
                    {
                      id: 'pin',
                      label: pinnedIds.has(part.id) ? 'Désépingler' : 'Épingler',
                      icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => handlePin(part),
                    },
                  ]}
                />
              </InspectorSection>

              <InspectorSection index={1} title={isAr ? 'المواصفات المخزنية' : 'Fiche Magasin'}>
                <InspectorCard>
                  <InspectorKeyValue label="Code SKU Atelier" value={part.sku} />
                  <InspectorKeyValue label="Catégorie" value={part.category} mono={false} />
                  <InspectorKeyValue label="Emplacement Rayon" value={part.locationBin} tone="accent" mono={false} />
                  <InspectorKeyValue label="Quantité Stock" value={`${part.stockQuantity} unités`} tone={isLow ? 'warn' : 'ok'} />
                  <InspectorKeyValue label="Seuil d’Alerte Min" value={`${part.minThreshold} unités`} isLast />
                </InspectorCard>
              </InspectorSection>

              {!isReadOnlyAuditor && perms.canManageCatalogue && (
                <InspectorSection index={2} title={isAr ? 'التعليمات' : 'Consignes de stockage'}>
                  <InspectorNotesField
                    value={inspectorNotes}
                    onSave={handleSaveNotes}
                    placeholder={
                      isAr
                        ? 'تعليمات التخزين، المورد المفضل...'
                        : 'Noter les détails de conditionnement, références équivalentes OE...'
                    }
                  />
                </InspectorSection>
              )}

              <InspectorSection index={3} title={isAr ? 'الباركود وملصق الرف' : isEn ? 'Part Auto-ID & Label' : 'Auto-ID & Étiquette Rayon'}>
                <InspectorCard>
                  <div className="space-y-3 p-1">
                    <div className="flex items-center gap-3">
                      <div className="p-1.5 rounded-lg bg-white border border-black/10 shrink-0">
                        <IsoQrSvg
                          value={buildVerificationUrl(`ATRIUM:PART:${part.sku}:${part.id}`)}
                          sizePx={68}
                          className="w-[68px] h-[68px]"
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <StandardBarcodeSvg
                          value={part.oemReference || part.sku}
                          format={/^\d{13}$/.test(part.oemReference || part.sku) ? 'ean13' : 'code128'}
                          height={28}
                          className="w-full h-7"
                        />
                        <div className="t-cap text-[var(--muted)] truncate">
                          {part.sku} · {part.locationBin}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[var(--atr-divider)]">
                      <Button type="button" tone="soft" size={32} leading={<Printer size={16} strokeWidth={2} aria-hidden="true" />} onClick={() => setLabelTargets([partToLabelTarget(part)])}>
                        {isAr ? 'ملصق (40×25)' : 'Étiquette 40×25'}
                      </Button>
                      <Button type="button" tone="soft" size={32} leading={<Share2 size={16} strokeWidth={2} aria-hidden="true" />} onClick={() => setSharePart(part)}>
                        {isAr ? 'مشاركة' : 'Partager'}
                      </Button>
                    </div>
                  </div>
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
        ariaLabel={
          partToEdit
            ? isAr
              ? 'تعديل صنف قطعة الغيار'
              : 'Modifier la Référence'
            : isAr
            ? 'إضافة صنف جديد للمخزن'
            : 'Nouvelle Référence Magasin'
        }
      >
        <div
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[92dvh] overflow-hidden flex flex-col"
        >
          <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                data-sq="tile"
                data-sq-border="none"
                className="w-9 h-9 shrink-0 bg-orange-50 dark:bg-orange-950/40 text-[var(--brand-text)] flex items-center justify-center font-semibold"
              >
                <Boxes size={20} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <h2 className="t-card font-semibold text-[var(--ink)] truncate">
                {partToEdit
                  ? isAr
                    ? 'تعديل صنف قطعة الغيار'
                    : 'Modifier la Référence'
                  : isAr
                  ? 'إضافة صنف جديد للمخزن'
                  : 'Nouvelle Référence Magasin'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              aria-label={isAr ? 'إغلاق' : 'Fermer'}
              className="w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <form
            id="garage-part-form"
            onSubmit={handleSaveModal}
            className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <LabelInput
                field="partSku"
                label={isAr ? 'رمز SKU *' : 'Code SKU *'}
                placeholder="PR-1029"
                value={sku}
                onChange={setSku}
                width="100%"
                height={40}
                corner={12}
                required
              />
              <LabelSelect
                field="partCategory"
                label={isAr ? 'الفئة' : 'Catégorie'}
                value={category}
                onChange={setCategory}
                options={PART_CATEGORIES.map((cat) => ({ value: cat, label: cat }))}
                width="100%"
                height={40}
                corner={12}
              />
            </div>
            <LabelInput
              field="partName"
              label={isAr ? 'اسم وتعيين القطعة *' : 'Désignation de la Pièce *'}
              placeholder="Ex: Jeu 4 Plaquettes de frein avant"
              value={name}
              onChange={setName}
              width="100%"
              height={40}
              corner={12}
              required
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-[var(--atr-divider)]">
              <LabelInput
                field="partStockQuantity"
                label={isAr ? 'الكمية في المخزن *' : 'Quantité Stock *'}
                type="number"
                placeholder="10"
                value={stockQuantity}
                onChange={setStockQuantity}
                width="100%"
                height={40}
                corner={12}
                required
              />
              <LabelInput
                field="partBuyingPrice"
                label={isAr ? `سعر الشراء (${businessCurrency})` : `Prix d’Achat (${businessCurrency})`}
                type="number"
                placeholder="4000"
                value={buyingPriceDzd}
                onChange={setBuyingPriceDzd}
                width="100%"
                height={40}
                corner={12}
                required
              />
              <LabelInput
                field="partSellingPrice"
                label={isAr ? `سعر البيع (${businessCurrency})` : `Prix de Vente (${businessCurrency})`}
                type="number"
                placeholder="6500"
                value={sellingPriceDzd}
                onChange={setSellingPriceDzd}
                width="100%"
                height={40}
                corner={12}
                required
              />
            </div>

            <div className="pt-3 border-t border-[var(--atr-divider)]">
              <button
                type="button"
                aria-expanded={showPartLogistics}
                onClick={() => setShowPartLogistics((v) => !v)}
                className="w-full flex items-center justify-between py-1.5 text-start cursor-pointer"
              >
                <div className="min-w-0">
                  <span className="t-small font-semibold text-[var(--ink)] block">
                    {isAr ? 'التنبيه، الموقع والتوافق' : 'Seuil, Rayon & Compatibilité'}
                  </span>
                  {!showPartLogistics && (
                    <span className="t-cap text-[var(--muted)] truncate block">
                      {formatDisclosureSummary(
                        [
                          { label: isAr ? 'الحد الأدنى' : 'Seuil min', value: minThreshold },
                          { label: isAr ? 'الرف' : 'Rayon', value: locationBin },
                          { label: isAr ? 'التوافق' : 'Compat.', value: compatibility },
                        ],
                        isAr ? 'اختياري: حد الأمان، موقع الرف، الموديلات' : 'Optionnel : seuil d’alerte, emplacement, modèles'
                      )}
                    </span>
                  )}
                </div>
                <ChevronDown
                  size={16}
                  strokeWidth={2}
                  aria-hidden="true"
                  className={`shrink-0 text-[var(--muted)] transition-transform ${showPartLogistics ? 'rotate-180' : ''}`}
                />
              </button>
              {showPartLogistics && (
                <div className="pt-3 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <LabelInput
                      field="partMinThreshold"
                      label={isAr ? 'حد الأمان الأدنى' : 'Seuil d’Alerte Min'}
                      type="number"
                      placeholder="4"
                      value={minThreshold}
                      onChange={setMinThreshold}
                      width="100%"
                      height={40}
                      corner={12}
                    />
                    <LabelInput
                      field="partLocationBin"
                      label={isAr ? 'موقع التخزين / الرف' : 'Emplacement / Rayon'}
                      placeholder="Ex: Rayon B-04"
                      value={locationBin}
                      onChange={setLocationBin}
                      width="100%"
                      height={40}
                      corner={12}
                    />
                  </div>
                  <LabelInput
                    field="partCompatibility"
                    label={isAr ? 'التوافق' : 'Compatibilité (marques)'}
                    placeholder="Ex: Renault Clio 4, Dacia Sandero"
                    value={compatibility}
                    onChange={setCompatibility}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                </div>
              )}
            </div>
          </form>
          <div className="shrink-0 flex items-center justify-end gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
            <Button type="button" tone="soft" size={40} onClick={() => setIsModalOpen(false)}>
              {isAr ? 'إلغاء' : 'Annuler'}
            </Button>
            <Button type="submit" form="garage-part-form" tone="accent" size={40}>
              {partToEdit ? (isAr ? 'حفظ التعديلات' : 'Enregistrer') : isAr ? 'تسجيل القطعة' : 'Ajouter au Stock'}
            </Button>
          </div>
        </div>
      </KineticModalShell>

      <KineticModalShell
        isOpen={isPoModalOpen}
        onClose={() => setIsPoModalOpen(false)}
        maxWidthClass="max-w-lg"
        zIndexClass="z-50"
        scrimClassName="bg-black/50"
        ariaLabel={isAr ? 'طلبية تموين من المورد (Bon de Commande)' : 'Bon de Commande Fournisseur Gros'}
      >
        <div
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[92dvh] overflow-hidden flex flex-col"
        >
          <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                data-sq="tile"
                data-sq-border="none"
                className="w-10 h-10 shrink-0 bg-blue-50 dark:bg-blue-950/40 text-blue-600 flex items-center justify-center font-semibold"
              >
                <Package size={20} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <h2 className="t-card font-semibold text-[var(--ink)] truncate">
                {isAr ? 'طلبية تموين من المورد (Bon de Commande)' : 'Bon de Commande Fournisseur Gros'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setIsPoModalOpen(false)}
              aria-label={isAr ? 'إغلاق' : 'Fermer'}
              className="w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <form
            id="garage-po-modal-form"
            onSubmit={(e) => {
              e.preventDefault();
              const target = parts.find((p) => p.id === poPartId);
              const supplier = suppliers.find((s) => s.id === poSupplierId) || suppliers[0];
              const qty = parseInt(poQuantity, 10);
              const cost = poUnitCost === '' ? target?.buyingPriceDzd : parseFloat(poUnitCost);
              if (!target || !supplier || isNaN(qty) || qty <= 0 || cost === undefined || isNaN(cost) || cost < 0) {
                showToast({
                  type: 'error',
                  title: isAr ? 'خطأ' : 'Champs requis',
                  message: isAr ? 'يرجى تحديد المورد والقطعة والكمية والسعر بشكل صحيح' : 'Veuillez sélectionner un fournisseur, une pièce, une quantité et un prix valides',
                });
                return;
              }
              const po = createPurchaseOrder({
                supplierId: supplier.id,
                supplierName: supplier.name,
                items: [
                  {
                    partId: target.id,
                    sku: target.sku,
                    name: target.name,
                    quantity: qty,
                    unitCostDzd: cost,
                  },
                ],
                warrantyMonths: 12,
                status: 'Ordered',
              });
              if (poBlNumber.trim()) {
                receivePurchaseOrderWithBl({
                  poId: po.id,
                  deliveryNoteNumber: poBlNumber.trim(),
                  receivedByName: currentUser?.fullName || 'Magasinier',
                });
                showToast({
                  type: 'success',
                  title: po.poNumber,
                  message: isAr
                    ? `تم إنشاء الطلب واستلام وصل التسليم ${poBlNumber.trim()}`
                    : `BC ${po.poNumber} reçu sur BL ${poBlNumber.trim()} · Stock mis à jour`,
                });
              } else {
                showToast({
                  type: 'success',
                  title: po.poNumber,
                  message: isAr
                    ? `تم إنشاء طلبية الشراء ${po.poNumber} بانتظار الاستلام`
                    : `Bon de commande ${po.poNumber} enregistré (en attente de BL)`,
                });
              }
              setIsPoModalOpen(false);
            }}
            className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4"
          >
            <LabelSelect
              field="poSupplierId"
              label={isAr ? 'المورد المعتمد' : 'Fournisseur Référent'}
              value={poSupplierId || suppliers[0]?.id || ''}
              onChange={setPoSupplierId}
              options={suppliers.map((s) => ({
                value: s.id,
                label: `${s.name} (${s.wilaya})`,
              }))}
              width="100%"
              height={40}
              corner={12}
            />
            <LabelSelect
              field="poPartId"
              label={isAr ? 'القطعة المراد تموينها' : 'Référence Pièce à Réapprovisionner'}
              value={poPartId}
              onChange={(nextId) => {
                setPoPartId(nextId);
                const p = parts.find((item) => item.id === nextId);
                if (p) setPoUnitCost(String(p.buyingPriceDzd));
              }}
              options={parts.map((p) => ({
                value: p.id,
                label: `${p.sku} — ${p.name} (Stock: ${p.stockQuantity} u.)`,
              }))}
              width="100%"
              height={40}
              corner={12}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[var(--atr-divider)]">
              <LabelInput
                field="poQuantity"
                label={isAr ? 'الكمية المطلوبة *' : 'Quantité Commandée *'}
                type="number"
                placeholder="10"
                value={poQuantity}
                onChange={setPoQuantity}
                width="100%"
                height={40}
                corner={12}
                required
              />
              <LabelInput
                field="poUnitCost"
                label={isAr ? `سعر الشراء الفردي (${businessCurrency})` : `Prix Achat Unitaire (${businessCurrency})`}
                type="number"
                placeholder="4000"
                value={poUnitCost}
                onChange={setPoUnitCost}
                width="100%"
                height={40}
                corner={12}
                required
              />
            </div>
            <LabelInput
              field="poBlNumber"
              label={isAr ? 'رقم وصل التسليم (اختياري للاستلام الفوري)' : 'N° Bon de Livraison BL (optionnel pour réception immédiate)'}
              placeholder="BL-2026-0042"
              value={poBlNumber}
              onChange={setPoBlNumber}
              width="100%"
              height={40}
              corner={12}
            />
          </form>
          <div className="shrink-0 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] space-y-3">
            <div className="flex items-baseline justify-between gap-3 tabular-nums">
              <span className="t-small font-semibold text-[var(--muted)]">
                {isAr ? 'إجمالي قيمة الطلبية HT:' : 'Montant Total Commande HT:'}
              </span>
              <span className="t-card font-semibold text-[var(--brand-text)]">
                {formatMoney((parseInt(poQuantity, 10) || 0) * (parseFloat(poUnitCost) || 0), businessCurrency)}
              </span>
            </div>
            <div className="flex items-center justify-end gap-2">
              <Button type="button" tone="soft" size={40} onClick={() => setIsPoModalOpen(false)}>
                {isAr ? 'إلغاء' : 'Annuler'}
              </Button>
              <Button type="submit" form="garage-po-modal-form" tone="accent" size={40} leading={<Check size={16} strokeWidth={2} aria-hidden="true" />}>
                {poBlNumber.trim()
                  ? isAr ? 'إنشاء واستلام وصل التسليم' : 'Créer & Réceptionner (BL)'
                  : isAr ? 'تسجيل طلبية الشراء' : 'Enregistrer Bon de Commande'}
              </Button>
            </div>
          </div>
        </div>
      </KineticModalShell>

      <KineticModalShell
        isOpen={Boolean(bulkRestockParts)}
        onClose={() => setBulkRestockParts(null)}
        maxWidthClass="max-w-lg"
        zIndexClass="z-50"
        scrimClassName="bg-black/50"
        ariaLabel={isAr ? 'إعادة تموين مجمّع' : 'Réassort Groupé'}
      >
        {bulkRestockParts && (
          <div
            data-sq="panel"
            data-sq-border="solid"
            className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[92dvh] overflow-hidden flex flex-col"
          >
            <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
              <h3 className="font-semibold t-card text-[var(--ink)]">
                {isAr
                  ? `إعادة تموين مجمّع (${bulkRestockParts.length})`
                  : `Réassort Groupé (${bulkRestockParts.length} références)`}
              </h3>
              <button
                type="button"
                aria-label={isAr ? 'إغلاق' : 'Fermer'}
                onClick={() => setBulkRestockParts(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] cursor-pointer"
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4">
              <LabelInput
                field="bulkRestockQty"
                label={isAr ? 'الكمية المضافة لكل قطعة' : 'Quantité à ajouter par référence'}
                type="number"
                value={bulkRestockQty}
                onChange={setBulkRestockQty}
                width="100%"
                height={40}
                corner={12}
                required
              />

              <div className="divide-y divide-[var(--atr-divider)] border-t border-[var(--atr-divider)]">
                {bulkRestockParts.map((part) => (
                  <div key={part.id} className="py-2.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-[var(--ink)] truncate">
                      {part.sku} · {part.name}
                    </span>
                    <span className="tabular-nums text-[var(--muted)] shrink-0 ms-2">
                      {part.stockQuantity} → {part.stockQuantity + Math.max(1, parseInt(bulkRestockQty, 10) || 1)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
              <Button
                type="button"
                tone="soft"
                size={36}
                onClick={() => {
                  const qty = Math.max(1, parseInt(bulkRestockQty, 10) || 1);
                  downloadCsvSafe(
                    `reassort-pieces-${new Date().toISOString().slice(0, 10)}.csv`,
                    ['SKU', 'Désignation', 'Stock Actuel', 'Qté Commandée', 'Coût Unitaire'],
                    bulkRestockParts.map((p) => [p.sku, p.name, p.stockQuantity, qty, p.buyingPriceDzd])
                  );
                }}
              >
                CSV
              </Button>
              <div className="flex items-center gap-2">
                <Button type="button" tone="soft" size={40} onClick={() => setBulkRestockParts(null)}>
                  {isAr ? 'إلغاء' : 'Annuler'}
                </Button>
                <Button
                  type="button"
                  tone="accent"
                  size={40}
                  leading={<Check size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => {
                    const qty = Math.max(1, parseInt(bulkRestockQty, 10) || 1);
                    bulkRestockParts.forEach((p) => {
                      updatePart({ ...p, stockQuantity: (p.stockQuantity || 0) + qty });
                    });
                    showToast({
                      type: 'success',
                      title: isAr ? 'تم التموين' : 'Réassort enregistré',
                      message: isAr
                        ? `تمت إضافة +${qty} لـ ${bulkRestockParts.length} قطع`
                        : `+${qty} unités ajoutées sur ${bulkRestockParts.length} référence(s).`,
                    });
                    setBulkRestockParts(null);
                    setSelectedIds(new Set());
                  }}
                >
                  {isAr ? 'تأكيد التموين' : 'Valider Réassort'}
                </Button>
              </div>
            </div>
          </div>
        )}
      </KineticModalShell>

      <WmsBarcodePrintModal
        isOpen={Boolean(labelTargets)}
        onClose={() => setLabelTargets(null)}
        targets={labelTargets || []}
        defaultFormat="40x25"
      />

      <ShareArtifactModal
        isOpen={Boolean(sharePart)}
        onClose={() => setSharePart(null)}
        language={language}
        title={sharePart ? `${sharePart.sku} · ${sharePart.name}` : ''}
        subtitle={sharePart ? `${sharePart.category} · ${sharePart.locationBin}` : undefined}
        shareText={
          sharePart
            ? `Pièce ${sharePart.name} (SKU: ${sharePart.sku}) — Prix: ${formatMoney(sharePart.sellingPriceDzd, businessCurrency)} · Rayon: ${sharePart.locationBin}`
            : ''
        }
        verifyUrl={sharePart ? buildVerificationUrl(`ATRIUM:PART:${sharePart.sku}:${sharePart.id}`) : undefined}
        qrValue={sharePart ? buildVerificationUrl(`ATRIUM:PART:${sharePart.sku}:${sharePart.id}`) : undefined}
        filenameBase={sharePart ? `piece-${sharePart.sku}` : 'piece-atelier'}
        svgMarkup={
          sharePart
            ? exportCompositeCardSvgMarkup({
                title: sharePart.name,
                subtitle: `${sharePart.sku} · ${sharePart.locationBin}`,
                badgeText: formatMoney(sharePart.sellingPriceDzd, businessCurrency),
                qrValue: buildVerificationUrl(`ATRIUM:PART:${sharePart.sku}:${sharePart.id}`),
                barcodeValue: sharePart.oemReference || sharePart.sku,
                barcodeFormat: /^\d{13}$/.test(sharePart.oemReference || sharePart.sku) ? 'ean13' : 'code128',
              })
            : undefined
        }
        pngBlobFactory={
          sharePart
            ? () =>
                renderCardOrLabelPngBlob({
                  title: sharePart.name,
                  subtitle: `${sharePart.sku} · ${sharePart.locationBin}`,
                  badgeText: formatMoney(sharePart.sellingPriceDzd, businessCurrency),
                  qrValue: buildVerificationUrl(`ATRIUM:PART:${sharePart.sku}:${sharePart.id}`),
                  barcodeValue: sharePart.oemReference || sharePart.sku,
                  barcodeFormat: /^\d{13}$/.test(sharePart.oemReference || sharePart.sku) ? 'ean13' : 'code128',
                })
            : undefined
        }
        onOpenPrintPdf={
          sharePart
            ? () => {
                const target = partToLabelTarget(sharePart);
                setSharePart(null);
                setLabelTargets([target]);
              }
            : undefined
        }
      />
    </div>
  );
};
