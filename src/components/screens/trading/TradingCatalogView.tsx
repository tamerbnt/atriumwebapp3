import React, { useState, useMemo, useRef, useCallback } from 'react';
import {
  ShoppingBag,
  Plus,
  Edit,
  Trash2,
  PackagePlus,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentProductsFromState,
  selectCurrentBranchFromState,
  selectCurrentBusinessFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentTradingPriceListsFromState,
  useAtriumActions,
} from '../../../services/store';
import { resolveBoutiquePermissions } from '../../shared/boutique/boutiqueRbac';
import { getBoutiqueStrings } from '../../shared/boutique/boutiqueI18n';
import { runUndoBatch } from '../../../services/undoEngine';
import { Product, TradingPriceList, TradingPriceListItem, TradingPriceTier } from '../../../types';
import { formatMoney } from '../../../utils/rules';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { CollectionEmptyState } from '../../ui/collection/CollectionEmptyState';
import { AtriumButton } from '../../ui/AtriumButton';
import { notifyModalValidationError } from '@/atrium/core';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LiveSwitch } from '../../ui/live/LiveSwitch';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { useTranslation } from '../../../utils/useTranslation';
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
  KineticFilterModal,
  KineticFilterSection,
  KineticModalShell,
  KineticSlideOverInspector,
  InspectorSection,
  InspectorQuickActions,
  InspectorCard,
  InspectorKeyValue,
  InspectorProgressBar,
  InspectorBigStat,
  InspectorNotesField,
  InspectorWideButton,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';
import { useGuideEnsureTab } from '../../../guide/useGuideEnsureTab';
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';

const STATUS_PILL_OK =
  'bg-[var(--ok-bg)] text-[var(--ok-fg)]';
const STATUS_PILL_WARN =
  'bg-[var(--warn-bg)] text-[var(--warn-fg)]';
const STATUS_PILL_INFO =
  'bg-[var(--info-bg)] text-[var(--info-fg)]';

type CatalogTab = 'products' | 'services' | 'pricelists';
type DrawerTab = 'fiche' | 'stock' | 'marge';

export const TradingCatalogView: React.FC = () => {
  const { t, isRtl, language } = useTranslation();
  const businessCurrency = useBusinessCurrency();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const {
    account,
    currentUser,
    currentBusiness,
    products,
    tradingPriceLists,
    currentBranch,
    currentBusinessConfig,
    branches,
    activeTradingRole,
    isSyncing,
    networkMode,
    lastSyncedAt,
    isSyncTimeout,
  } = useAtriumSelector(
    (s) => ({
      account: s.account,
      currentUser: s.currentUser,
      currentBusiness: selectCurrentBusinessFromState(s),
      products: selectCurrentProductsFromState(s),
      tradingPriceLists: selectCurrentTradingPriceListsFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      branches: s.branches,
      activeTradingRole: s.activeTradingRole,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      lastSyncedAt: s.lastSyncedAt,
      isSyncTimeout: s.isSyncTimeout || false,
    }),
    shallowEqualObjects
  );
  const {
    addProduct,
    updateProduct,
    deleteProduct,
    upsertTradingPriceList,
    deleteTradingPriceList,
    retryCloudSync,
  } = useAtriumActions();
  const boutiqueStrings = useMemo(() => getBoutiqueStrings(language, businessCurrency), [language, businessCurrency]);
  const perms = useMemo(
    () =>
      resolveBoutiquePermissions('trading_commercial', {
        currentUser,
        accountId: account?.id,
        businessId: currentBusiness?.id,
        branchId: currentBranch?.id,
        activeTradingRole,
        businessConfig: currentBusinessConfig,
      }),
    [currentUser, account?.id, currentBusiness?.id, currentBranch?.id, activeTradingRole, currentBusinessConfig]
  );
  const configuredDefaultTva = currentBusinessConfig.defaultTvaRate ?? 19;

  const [activeTab, setActiveTab] = useState<CatalogTab>('products');
  useGuideEnsureTab(['trading_catalog'], ['products', 'services', 'pricelists'], setActiveTab);
  const [priceListModalOpen, setPriceListModalOpen] = useState(false);
  const [editingPriceList, setEditingPriceList] = useState<TradingPriceList | null>(null);
  const [plName, setPlName] = useState('');
  const [plTier, setPlTier] = useState<TradingPriceTier>('wholesale');
  const [plEffectiveFrom, setPlEffectiveFrom] = useState(() => new Date().toISOString().slice(0, 10));
  const [plEffectiveTo, setPlEffectiveTo] = useState('');
  const [plIsActive, setPlIsActive] = useState(true);
  const [plItems, setPlItems] = useState<TradingPriceListItem[]>([]);
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [tvaFilter, setTvaFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [stockStatusFilter, setStockStatusFilter] = useState<'all' | 'in_stock' | 'low_stock' | 'out_of_stock'>('all');
  const [serviceStatusFilter, setServiceStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [pricelistStatusFilter, setPricelistStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [tierFilter, setTierFilter] = useState<string>('all');
  const [validityFilter, setValidityFilter] = useState<'all' | 'valid_now' | 'open_ended' | 'expired'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const tabTransition = useTabTransition(activeTab, { kind: 'bead' });
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayTab = tabTransition.settledTab;
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set<string>());
  const [sortBy, setSortBy] = useState<string>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('fiche');

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [priceAmount, setPriceAmount] = useState('');
  const [costAmount, setCostAmount] = useState('');
  const [sku, setSku] = useState('');
  const [unit, setUnit] = useState('u');
  const [taxRate, setTaxRate] = useState(configuredDefaultTva);
  const [category, setCategory] = useState('Matériaux BTP');
  const [reorderLevel, setReorderLevel] = useState(10);
  const [stockQuantity, setStockQuantity] = useState(0);

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const activeProduct = useMemo(() => {
    if (!selectedProduct) return null;
    return products.find((p) => p.id === selectedProduct.id) || selectedProduct;
  }, [selectedProduct, products]);

  const handleSaveNotes = useCallback(
    (val: string) => {
      if (!activeProduct) return;
      updateProduct(activeProduct.id, { description: val });
    },
    [activeProduct, updateProduct]
  );

  const handleReplenishStock = useCallback(
    (prod: Product, delta = 10) => {
      const nextStock = (prod.stockQuantity || 0) + delta;
      updateProduct(prod.id, { stockQuantity: nextStock });
    },
    [updateProduct]
  );

  const stats = useMemo(() => {
    const physicalProducts = products.filter(
      (p) =>
        !p.category?.toLowerCase().includes('service') &&
        !p.category?.toLowerCase().includes('prestation') &&
        p.unit !== 'forfait'
    );
    const services = products.filter(
      (p) =>
        p.category?.toLowerCase().includes('service') ||
        p.category?.toLowerCase().includes('prestation') ||
        p.unit === 'forfait'
    );
    const totalValuation = physicalProducts.reduce(
      (sum, p) => sum + (p.stockQuantity || 0) * (p.cost?.amount || p.costPrice || 0),
      0
    );
    const totalSalesPotential = physicalProducts.reduce(
      (sum, p) => sum + (p.stockQuantity || 0) * (p.price?.amount || 0),
      0
    );
    const avgMargin =
      totalSalesPotential > 0
        ? Math.round(((totalSalesPotential - totalValuation) / totalSalesPotential) * 100)
        : 0;
    const avgSalePrice =
      physicalProducts.length > 0
        ? Math.round(
            physicalProducts.reduce((sum, p) => sum + (p.price?.amount || 0), 0) / physicalProducts.length
          )
        : 0;

    const branchCounts = new Map<string, number>();
    products.forEach((p) => {
      const bName = resolveRecordBranch(p, branchesById, currentBranch, language).name;
      branchCounts.set(bName, (branchCounts.get(bName) || 0) + 1);
    });

    return {
      productsCount: physicalProducts.length,
      servicesCount: services.length,
      totalValuation,
      totalSalesPotential,
      avgMargin,
      avgSalePrice,
      branchCounts,
    };
  }, [products, branchesById, currentBranch, language]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const isSrv =
        p.category?.toLowerCase().includes('service') ||
        p.category?.toLowerCase().includes('prestation') ||
        p.unit === 'forfait';
      if (displayTab === 'services' && !isSrv) return false;
      if (displayTab === 'products' && isSrv) return false;
      if (displayTab === 'products' && stockStatusFilter !== 'all') {
        const qty = p.stockQuantity || 0;
        const reorder = p.reorderLevel || 10;
        if (stockStatusFilter === 'out_of_stock' && qty > 0) return false;
        if (stockStatusFilter === 'low_stock' && (qty <= 0 || qty > reorder)) return false;
        if (stockStatusFilter === 'in_stock' && qty <= reorder) return false;
      }
      if (displayTab === 'services' && serviceStatusFilter !== 'all') {
        const isAct = p.isActive !== false;
        if (serviceStatusFilter === 'active' && !isAct) return false;
        if (serviceStatusFilter === 'inactive' && isAct) return false;
      }
      if (categoryFilter !== 'All' && (p.category || (isSrv ? 'Service' : 'Général')) !== categoryFilter) {
        return false;
      }
      if (branchFilter !== 'All') {
        const bName = resolveRecordBranch(p, branchesById, currentBranch, language).name;
        if (bName !== branchFilter) return false;
      }
      if (tvaFilter !== 'all' && String(p.taxRate ?? 19) !== tvaFilter) return false;
      if (q) {
        const bName = resolveRecordBranch(p, branchesById, currentBranch, language).name.toLowerCase();
        if (
          !p.name.toLowerCase().includes(q) &&
          !(p.sku || '').toLowerCase().includes(q) &&
          !(p.category || '').toLowerCase().includes(q) &&
          !bName.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [products, displayTab, stockStatusFilter, serviceStatusFilter, categoryFilter, branchFilter, tvaFilter, searchQuery, branchesById, currentBranch, language]);

  const sortedItems = useMemo(() => {
    return [...filteredItems].sort((a, b) => {
      const aPinned = pinnedIds.has(a.id);
      const bPinned = pinnedIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;
      let cmp = 0;
      if (sortBy === 'sku') cmp = (a.sku || '').localeCompare(b.sku || '');
      else if (sortBy === 'price') cmp = (a.price?.amount || 0) - (b.price?.amount || 0);
      else if (sortBy === 'stock') cmp = (a.stockQuantity || 0) - (b.stockQuantity || 0);
      else if (sortBy === 'branch') {
        cmp = resolveRecordBranch(a, branchesById, currentBranch, language).name.localeCompare(
          resolveRecordBranch(b, branchesById, currentBranch, language).name
        );
      } else {
        cmp = a.name.localeCompare(b.name);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [filteredItems, pinnedIds, sortBy, sortDir, branchesById, currentBranch, language]);

  const filteredPriceLists = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const todayIso = new Date().toISOString().slice(0, 10);
    return tradingPriceLists.filter((pl) => {
      if (pricelistStatusFilter === 'active' && !pl.isActive) return false;
      if (pricelistStatusFilter === 'inactive' && pl.isActive) return false;
      if (tierFilter !== 'all' && pl.tier !== tierFilter) return false;
      if (validityFilter !== 'all') {
        const end = pl.effectiveTo?.slice(0, 10);
        if (validityFilter === 'open_ended' && end) return false;
        if (validityFilter === 'expired' && (!end || end >= todayIso)) return false;
        if (validityFilter === 'valid_now' && end && end < todayIso) return false;
      }
      if (q && !pl.name.toLowerCase().includes(q) && !pl.tier.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [tradingPriceLists, searchQuery, pricelistStatusFilter, tierFilter, validityFilter]);

  const handleExportCSV = useCallback(() => {
    const headers = [
      'SKU',
      'Désignation',
      'Catégorie',
      'Branche',
      'Type',
      'Unité',
      'TVA %',
      'Prix Vente HT',
      'Coût Achat HT',
      'Stock Réel',
      'Seuil Alerte',
    ];
    const rows = sortedItems.map((p) => [
      p.sku || '',
      p.name,
      p.category || '',
      resolveRecordBranch(p, branchesById, currentBranch, language).name,
      p.unit === 'forfait' ? 'Service' : 'Produit',
      p.unit || 'u',
      p.taxRate ?? 19,
      p.price?.amount || 0,
      p.cost?.amount || p.costPrice || 0,
      p.stockQuantity ?? '',
      p.reorderLevel ?? '',
    ]);
    downloadCsvSafe(`atrium-trading-catalog-${new Date().toISOString().split('T')[0]}.csv`, headers, rows);
  }, [sortedItems, branchesById, currentBranch, language]);

  const handleOpenAddPriceList = useCallback(() => {
    setEditingPriceList(null);
    setPlName('');
    setPlTier('wholesale');
    setPlEffectiveFrom(new Date().toISOString().slice(0, 10));
    setPlEffectiveTo('');
    setPlIsActive(true);
    setPlItems(
      products[0]
        ? [
            {
              id: `tpli_${Date.now()}_0`,
              productId: products[0].id,
              sku: products[0].sku,
              productName: products[0].name,
              unitPriceHt: Math.round((products[0].price?.amount || 0) * 0.9),
              minQty: 1,
              discountPercent: 0,
            },
          ]
        : []
    );
    setPriceListModalOpen(true);
  }, [products]);

  const handleEditPriceList = useCallback((pl: TradingPriceList) => {
    setEditingPriceList(pl);
    setPlName(pl.name);
    setPlTier(pl.tier);
    setPlEffectiveFrom((pl.effectiveFrom || '').slice(0, 10) || new Date().toISOString().slice(0, 10));
    setPlEffectiveTo((pl.effectiveTo || '').slice(0, 10));
    setPlIsActive(pl.isActive);
    setPlItems(pl.items || []);
    setPriceListModalOpen(true);
  }, []);

  const handleSubmitPriceList = (e: React.FormEvent) => {
    e.preventDefault();
    if (!plName.trim()) {
      notifyModalValidationError();
      return;
    }
    upsertTradingPriceList({
      id: editingPriceList?.id,
      name: plName.trim(),
      tier: plTier,
      effectiveFrom: plEffectiveFrom,
      effectiveTo: plEffectiveTo.trim() || undefined,
      isActive: plIsActive,
      items: plItems.filter((it) => it.productId),
    });
    setPriceListModalOpen(false);
  };

  const handleOpenAdd = useCallback(() => {
    if (activeTab === 'pricelists') {
      handleOpenAddPriceList();
      return;
    }
    setEditingProduct(null);
    setName('');
    setDescription('');
    setPriceAmount('');
    setCostAmount('');
    setSku('');
    setUnit(activeTab === 'services' ? 'forfait' : 'u');
    setTaxRate(activeTab === 'services' ? (configuredDefaultTva === 0 ? 0 : 9) : configuredDefaultTva);
    setCategory(activeTab === 'services' ? 'Prestations & Services' : 'Matériaux BTP');
    setReorderLevel(10);
    setStockQuantity(0);
    setModalOpen(true);
  }, [activeTab, configuredDefaultTva, handleOpenAddPriceList]);

  const handleEdit = useCallback((p: Product) => {
    setEditingProduct(p);
    setName(p.name);
    setDescription(p.description || '');
    setPriceAmount(String(p.price?.amount ?? ''));
    setCostAmount(String(p.cost?.amount ?? p.costPrice ?? ''));
    setSku(p.sku || '');
    setUnit(p.unit || 'u');
    setTaxRate(p.taxRate ?? configuredDefaultTva);
    setCategory(p.category || 'Général');
    setReorderLevel(p.reorderLevel || 10);
    setStockQuantity(p.stockQuantity || 0);
    setModalOpen(true);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedPrice = parseFloat(priceAmount);
    const parsedCost = costAmount.trim() === '' ? 0 : parseFloat(costAmount);
    if (!name.trim() || isNaN(parsedPrice) || parsedPrice <= 0) {
      notifyModalValidationError();
      return;
    }
    if (editingProduct) {
      updateProduct(editingProduct.id, {
        name: name.trim(),
        description: description.trim(),
        price: { amount: parsedPrice, currency: businessCurrency },
        cost: { amount: isNaN(parsedCost) ? 0 : parsedCost, currency: businessCurrency },
        sku: sku.trim() || undefined,
        unit,
        taxRate,
        category,
        reorderLevel,
        stockQuantity: activeTab === 'services' ? 999 : stockQuantity,
      });
    } else {
      addProduct({
        name: name.trim(),
        description: description.trim(),
        price: { amount: parsedPrice, currency: businessCurrency },
        cost: { amount: isNaN(parsedCost) ? 0 : parsedCost, currency: businessCurrency },
        sku: sku.trim() || `SKU-${Date.now().toString().slice(-4)}`,
        unit,
        taxRate,
        category,
        reorderLevel,
        stockQuantity: activeTab === 'services' ? 999 : stockQuantity,
        isActive: true,
        isPinned: false,
      });
    }
    setModalOpen(false);
  };

  const filterSections: KineticFilterSection[] = useMemo(() => {
    if (displayTab === 'pricelists') {
      return [
        {
          id: 'tier',
          label: isAr ? 'الفئة التسعيرية' : isEn ? 'Price Tier' : 'Palier tarifaire',
          value: tierFilter,
          onChange: setTierFilter,
          resetValue: 'all',
          kind: 'tiles',
          columns: 2,
          options: [
            { value: 'all', label: isAr ? 'جميع الفئات' : isEn ? 'All Tiers' : 'Tous paliers', count: tradingPriceLists.length },
            { value: 'standard', label: isAr ? 'قياسي' : isEn ? 'Standard' : 'Standard', count: tradingPriceLists.filter((pl) => pl.tier === 'standard').length },
            { value: 'wholesale', label: isAr ? 'جملة' : isEn ? 'Wholesale' : 'Gros', count: tradingPriceLists.filter((pl) => pl.tier === 'wholesale').length },
            { value: 'vip', label: 'VIP', count: tradingPriceLists.filter((pl) => pl.tier === 'vip').length },
            { value: 'distributor', label: isAr ? 'موزع' : isEn ? 'Distributor' : 'Distributeur', count: tradingPriceLists.filter((pl) => pl.tier === 'distributor').length },
          ],
        },
        {
          id: 'validity',
          label: isAr ? 'الصلاحية' : isEn ? 'Validity Window' : 'Fenêtre de validité',
          value: validityFilter,
          onChange: (v) => setValidityFilter(v as typeof validityFilter),
          resetValue: 'all',
          kind: 'segmented',
          options: [
            { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes' },
            { value: 'valid_now', label: isAr ? 'سارية' : isEn ? 'Current' : 'En cours' },
            { value: 'open_ended', label: isAr ? 'دائمة' : isEn ? 'Open' : 'Permanentes' },
            { value: 'expired', label: isAr ? 'منتهية' : isEn ? 'Expired' : 'Expirées' },
          ],
        },
      ];
    }

    const tabItems = products.filter((p) => {
      const isSrv =
        p.category?.toLowerCase().includes('service') ||
        p.category?.toLowerCase().includes('prestation') ||
        p.unit === 'forfait';
      return displayTab === 'services' ? isSrv : !isSrv;
    });
    const catCounts = new Map<string, number>();
    tabItems.forEach((p) => {
      const cat = p.category || (displayTab === 'services' ? 'Service' : 'Général');
      catCounts.set(cat, (catCounts.get(cat) || 0) + 1);
    });
    const categoryOptions = [
      { value: 'All', label: isAr ? 'جميع الفئات' : isEn ? 'All Categories' : 'Toutes les catégories', count: tabItems.length },
      ...Array.from(catCounts.entries()).map(([cat, count]) => ({ value: cat, label: cat, count })),
    ];

    const branchOptions = [
      { value: 'All', label: isAr ? 'جميع الفروع' : isEn ? 'All Branches' : 'Toutes les branches', count: products.length },
      ...Array.from(stats.branchCounts.entries()).map(([n, c]) => ({ value: n, label: n, count: c })),
    ];
    return [
      {
        id: 'category',
        label: isAr ? 'الفئة' : isEn ? 'Category' : 'Catégorie',
        value: categoryFilter,
        onChange: setCategoryFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: categoryOptions,
      },
      {
        id: 'tva',
        label: isAr ? 'ضريبة القيمة المضافة' : isEn ? 'VAT Rate' : 'Taux TVA',
        value: tvaFilter,
        onChange: setTvaFilter,
        resetValue: 'all',
        kind: 'segmented',
        options: [
          { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous' },
          { value: '19', label: '19%' },
          { value: '9', label: '9%' },
          { value: '0', label: '0%' },
        ],
      },
      {
        id: 'branch',
        label: isAr ? 'الفرع / الوكالة' : isEn ? 'Branch' : 'Branche',
        value: branchFilter,
        onChange: setBranchFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: branchOptions,
      },
    ];
  }, [displayTab, tierFilter, validityFilter, tradingPriceLists, products, categoryFilter, branchFilter, tvaFilter, stats.branchCounts, isAr, isEn]);

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (displayTab === 'pricelists') {
      if (tierFilter !== 'all') {
        chips.push({
          key: 'tier',
          label: `${isAr ? 'الفئة' : isEn ? 'Tier' : 'Palier'}: ${tierFilter}`,
          onRemove: () => setTierFilter('all'),
        });
      }
      if (validityFilter !== 'all') {
        chips.push({
          key: 'validity',
          label: `${isAr ? 'الصلاحية' : isEn ? 'Validity' : 'Validité'}: ${validityFilter}`,
          onRemove: () => setValidityFilter('all'),
        });
      }
      return chips;
    }
    if (categoryFilter !== 'All') {
      chips.push({
        key: 'category',
        label: `${isAr ? 'الفئة' : isEn ? 'Category' : 'Catégorie'}: ${categoryFilter}`,
        onRemove: () => setCategoryFilter('All'),
      });
    }
    if (branchFilter !== 'All') {
      chips.push({
        key: 'branch',
        label: `${isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche'}: ${branchFilter}`,
        onRemove: () => setBranchFilter('All'),
      });
    }
    if (tvaFilter !== 'all') {
      chips.push({
        key: 'tva',
        label: `TVA: ${tvaFilter}%`,
        onRemove: () => setTvaFilter('all'),
      });
    }
    return chips;
  }, [displayTab, tierFilter, validityFilter, categoryFilter, branchFilter, tvaFilter, isAr, isEn]);

  const activeFiltersCount =
    displayTab === 'pricelists'
      ? (tierFilter !== 'all' ? 1 : 0) + (validityFilter !== 'all' ? 1 : 0)
      : (categoryFilter !== 'All' ? 1 : 0) + (branchFilter !== 'All' ? 1 : 0) + (tvaFilter !== 'all' ? 1 : 0);

  const columns: ColumnDefinition<Product>[] = useMemo(
    () => [
      {
        key: 'sku',
        header: 'Réf. SKU',
        width: '120px',
        sortable: true,
        renderCell: (p) => <span className="tabular-nums t-small font-semibold text-[var(--ink)]">{p.sku || 'N/A'}</span>,
      },
      {
        key: 'name',
        header: 'Désignation',
        minWidth: '210px',
        sortable: true,
        renderCell: (p) => (
          <div className="t-cap">
            <span className="font-semibold text-[var(--ink)] block">{p.name}</span>
            <span className="t-cap text-[var(--muted)]">{p.category}</span>
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
        width: '140px',
        sortable: true,
        renderCell: (p) => {
          const b = resolveRecordBranch(p, branchesById, currentBranch, language);
          return (
            <span className="inline-flex items-center gap-2 t-small font-medium text-[var(--atr-ink-2)] truncate">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--pri)] shrink-0" />
              <span className="truncate">{b.name}</span>
            </span>
          );
        },
      },
      {
        key: 'unit',
        header: 'Unité',
        width: '70px',
        renderCell: (p) => <span className="t-cap tabular-nums text-[var(--muted)]">{p.unit || 'u'}</span>,
      },
      {
        key: 'tva',
        header: 'TVA %',
        width: '70px',
        renderCell: (p) => (
          <span className="t-cap tabular-nums text-[var(--atr-ink-2)]">{p.taxRate ?? 19}%</span>
        ),
      },
      {
        key: 'price',
        header: 'Prix Vente HT',
        width: '125px',
        sortable: true,
        renderCell: (p) => (
          <span className="tabular-nums font-semibold t-small text-[var(--ink)]">
            {formatMoney(p.price?.amount || 0, businessCurrency)}
          </span>
        ),
      },
      ...(perms.canManageCatalogue
        ? [
            {
              key: 'cost',
              header: "Coût d'Achat HT",
              width: '120px',
              renderCell: (p: Product) => (
                <span className="tabular-nums t-cap text-[var(--muted)]">
                  {formatMoney(p.cost?.amount || p.costPrice || 0, businessCurrency)}
                </span>
              ),
            },
          ]
        : []),
      ...(displayTab === 'products'
        ? [
            {
              key: 'stock',
              header: 'Stock Réel',
              width: '95px',
              sortable: true,
              renderCell: (p: Product) => (
                <span className="tabular-nums font-semibold t-small text-[var(--ink)]">
                  {p.stockQuantity || 0}
                </span>
              ),
            },
          ]
        : []),
      ...(perms.canManageCatalogue
        ? [
            {
              key: 'actions',
              header: '',
              width: '80px',
              renderCell: (p: Product) => (
                <div className="flex items-center justify-end gap-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleEdit(p);
                    }}
                    aria-label={t('action_edit', 'Modifier')}
                    data-sq="ctl-sm"
                    data-sq-border="none"
                    className="p-2 text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    <Edit size={16} strokeWidth={2} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteProduct(p.id);
                      if (selectedProduct?.id === p.id) setSelectedProduct(null);
                    }}
                    aria-label={t('action_delete', 'Supprimer')}
                    data-sq="ctl-sm"
                    data-sq-border="none"
                    className="p-2 text-[var(--muted)] hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                  </button>
                </div>
              ),
            },
          ]
        : []),
    ],
    [displayTab, isAr, isEn, branchesById, currentBranch, language, t, handleEdit, deleteProduct, selectedProduct?.id, perms.canManageCatalogue]
  );

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: products.length > 0,
  });

  if (showSkeleton && (products.length === 0 || networkMode === 'force_skeleton')) {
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

  return (
    <div className="space-y-6 animate-in fade-in duration-200" dir={isRtl ? 'rtl' : 'ltr'}>
      <ScreenHeaderBar
        icon={<ShoppingBag size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={t('trading_catalog_title', 'Catalogue')}
        primaryAction={
          perms.canManageCatalogue
            ? {
                label:
                  activeTab === 'pricelists'
                    ? isAr
                      ? 'قائمة أسعار جديدة'
                      : isEn
                      ? 'New Price List'
                      : 'Nouveau Tarif'
                    : activeTab === 'products'
                    ? isAr
                      ? 'مادة جديدة'
                      : 'Nouvel Article'
                    : isAr
                    ? 'خدمة جديدة'
                    : 'Nouvelle Prestation',
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: handleOpenAdd,
                dataAction:
                  activeTab === 'products'
                    ? 'add-product'
                    : activeTab === 'services'
                    ? 'add-service'
                    : 'add-pricelist',
              }
            : undefined
        }
      />

      <BeadTabs
        value={activeTab}
        onValueChange={(val) => setActiveTab(val as CatalogTab)}
        onTransitionSettle={tabTransition.notifySettled}
        aria-label={t('trading_catalog_sections', isAr ? 'أقسام الكتالوج' : isEn ? 'Catalog Sections' : 'Sections du catalogue')}
        options={[
          { value: 'products', label: isAr ? 'منتجات' : isEn ? 'Products' : 'Produits', count: stats.productsCount },
          { value: 'services', label: isAr ? 'خدمات' : 'Services', count: stats.servicesCount },
          { value: 'pricelists', label: isAr ? 'الأسعار' : isEn ? 'Price Lists' : 'Tarifs', count: tradingPriceLists.length },
        ]}
      />

      <TabTransitionPanel
        isSwitching={tabTransition.isSwitching}
        revealKey={tabTransition.revealKey}
        skeleton={
          <VerticalTabSkeleton
            preset={
              activeTab === 'pricelists'
                ? 'collection_table'
                : viewMode === 'grid'
                ? 'collection_grid'
                : 'collection_table'
            }
          />
        }
      >
      <div className="space-y-6">
        {(displayTab === 'products' || displayTab === 'services') && (
          <ScreenKpiBanner
            heading={isAr ? 'مؤشرات الكتالوج والهوامش' : isEn ? 'Catalog & Margin Metrics' : 'Indicateurs Catalogue & Marges'}
            language={language}
            primaryCard={{
              label: isAr ? 'مواد وسلع المخزن' : 'Articles & Matériaux',
              count: stats.productsCount,
              badgeText: `${stats.productsCount} réf.`,
              tone: 'terracotta',
              title: `Prix de vente HT moyen: ${formatMoney(stats.avgSalePrice, businessCurrency)}`,
              isActive: activeTab === 'products',
              onToggle: () => setActiveTab('products'),
            }}
            secondaryCard={{
              label: isAr ? 'الخدمات والاستشارات' : 'Prestations & Services',
              count: stats.servicesCount,
              badgeText: `Marge ${stats.avgMargin}%`,
              tone: 'emerald',
              title: `Marge commerciale brute: ${stats.avgMargin}%`,
              isActive: activeTab === 'services',
              onToggle: () => setActiveTab('services'),
            }}
            darkCard={{
              label: isAr ? 'القيمة الإجمالية للكتالوج' : 'Valorisation Globale du Stock',
              valueCount: stats.totalValuation,
              valuePrefix: '',
              formatValue: (v) => formatMoney(v, businessCurrency),
              badgeCount: stats.totalSalesPotential,
              badgePrefix: '',
              formatBadgeValue: (v) => formatMoney(v, businessCurrency),
              badgeSuffix: 'HT',
              caption: isAr ? 'تكلفة المخزون الفعلية وإجمالي المبيعات المتوقعة' : "Coût d'Achat & Potentiel Vente HT",
            }}
          />
        )}

        <ScreenPod>
          {!perms.canManageCatalogue && (
            <div className="mb-3 px-3.5 py-2 rounded-[10px] bg-[var(--atr-soft)] border border-[var(--atr-line)] flex items-center gap-2 text-[12.5px] font-medium text-[var(--text-2)]">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><ShieldAlert size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
              <span>{boutiqueStrings.readOnlyBanner}</span>
            </div>
          )}

          <ScreenCollectionToolbar
            title={
              displayTab === 'pricelists'
                ? t('trading_catalog_pricelists_title', isAr ? 'قوائم الأسعار والخصومات' : isEn ? 'Tier Price Lists' : 'Grilles Tarifaires & Paliers')
                : displayTab === 'products'
                ? t('trading_catalog_articles_title', 'Articles de Négoce')
                : t('trading_catalog_services_title', 'Prestations & Forfaits')
            }
            liveRegionText={
              displayTab === 'pricelists'
                ? `${filteredPriceLists.length} ${isAr ? 'قوائم' : isEn ? 'lists' : 'grilles'}`
                : `${sortedItems.length} ${isAr ? 'مرجع' : 'références'}`
            }
            language={language}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder={isAr ? 'بحث بالاسم، الرمز، الفئة...' : 'Filtrer nom, SKU, catégorie...'}
            statusOptions={
              displayTab === 'pricelists'
                ? [
                    { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes' },
                    { value: 'active', label: isAr ? 'نشطة' : isEn ? 'Active' : 'Actives' },
                    { value: 'inactive', label: isAr ? 'معطلة' : isEn ? 'Inactive' : 'Inactives' },
                  ]
                : displayTab === 'services'
                ? [
                    { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes' },
                    { value: 'active', label: isAr ? 'نشطة' : isEn ? 'Active' : 'Actives' },
                    { value: 'inactive', label: isAr ? 'متوقفة' : isEn ? 'Inactive' : 'Inactives' },
                  ]
                : [
                    { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous' },
                    { value: 'in_stock', label: isAr ? 'متوفر' : isEn ? 'In Stock' : 'En stock' },
                    { value: 'low_stock', label: isAr ? 'منخفض' : isEn ? 'Low' : 'Stock bas' },
                    { value: 'out_of_stock', label: isAr ? 'نفاد' : isEn ? 'Out' : 'Rupture' },
                  ]
            }
            statusValue={
              displayTab === 'pricelists'
                ? pricelistStatusFilter
                : displayTab === 'services'
                ? serviceStatusFilter
                : stockStatusFilter
            }
            onStatusChange={(val) => {
              if (displayTab === 'pricelists') setPricelistStatusFilter(val as typeof pricelistStatusFilter);
              else if (displayTab === 'services') setServiceStatusFilter(val as typeof serviceStatusFilter);
              else setStockStatusFilter(val as typeof stockStatusFilter);
            }}
            hasActiveAdvancedFilters={activeFiltersCount > 0}
            activeFiltersCount={activeFiltersCount}
            isFilterModalOpen={isFilterModalOpen}
            filterButtonRef={filterButtonRef}
            onToggleFilterModal={() => setIsFilterModalOpen((v) => !v)}
            viewMode={viewMode}
            onViewModeChange={(m) => setViewMode(m === 'grid' ? 'grid' : 'list')}
            onViewTransitionSettle={viewTransition.notifySettled}
            onExport={handleExportCSV}
            activeChips={activeChips}
            onResetAllFilters={() => {
              setBranchFilter('All');
              setTvaFilter('all');
              setCategoryFilter('All');
              setStockStatusFilter('all');
              setServiceStatusFilter('all');
              setPricelistStatusFilter('all');
              setTierFilter('all');
              setValidityFilter('all');
              setSearchQuery('');
            }}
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
        {displayTab === 'pricelists' ? (
          <div className="pt-4">
            {filteredPriceLists.length === 0 ? (
              <div className="min-h-[330px] flex flex-col">
                <CollectionEmptyState
                  icon={<ShoppingBag size={20} strokeWidth={1.8} aria-hidden="true" />}
                  title={t(
                    'trading_pricelists_empty',
                    isAr
                      ? 'لا توجد قوائم أسعار مخصصة بعد'
                      : isEn
                      ? 'No tier price lists configured yet'
                      : 'Aucune grille tarifaire configurée'
                  )}
                  description={
                    isAr
                      ? 'أنشئ تعريفة حسب الفئة (جملة، VIP، موزع) وتواريخ الصلاحية.'
                      : isEn
                      ? 'Create effective-dated price lists by client tier (Wholesale, VIP, Distributor).'
                      : 'Définissez vos tarifs par catégorie client (Gros, VIP, Distributeur) avec dates de validité.'
                  }
                  totalCount={tradingPriceLists.length}
                  searchQuery={searchQuery}
                  onClearSearch={() => setSearchQuery('')}
                  primaryActionLabel={
                    perms.canManageCatalogue
                      ? isAr
                        ? 'إنشاء قائمة أسعار'
                        : isEn
                        ? 'Create Price List'
                        : 'Créer une Grille Tarifaire'
                      : undefined
                  }
                  onPrimaryAction={perms.canManageCatalogue ? handleOpenAddPriceList : undefined}
                  siteName={currentBranch?.name}
                  isError={Boolean(isSyncTimeout || (networkMode === 'offline' && tradingPriceLists.length === 0))}
                  lastSyncedAt={lastSyncedAt}
                  onRetry={retryCloudSync}
                  locale={isAr ? 'ar' : isEn ? 'en' : 'fr'}
                />
              </div>
            ) : (
              <div data-sq="table" data-sq-border="solid" className="overflow-x-auto bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)]">
                <table className="w-full text-left rtl:text-right t-cap">
                  <thead className="bg-[var(--pod)] border-b border-[var(--atr-divider)] text-[var(--muted)]">
                    <tr>
                      <th className="py-2.5 px-3">{isAr ? 'الاسم' : isEn ? 'Name' : 'Nom de la Grille'}</th>
                      <th className="py-2.5 px-3">{isAr ? 'الفئة' : isEn ? 'Tier' : 'Catégorie'}</th>
                      <th className="py-2.5 px-3">{isAr ? 'الفترة' : isEn ? 'Effective Window' : 'Validité'}</th>
                      <th className="py-2.5 px-3 text-right">{isAr ? 'المواد' : isEn ? 'Items' : 'Articles'}</th>
                      <th className="py-2.5 px-3">{isAr ? 'الحالة' : isEn ? 'Status' : 'Statut'}</th>
                      <th className="py-2.5 px-3 text-right" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--atr-divider)]">
                    {filteredPriceLists.map((pl) => (
                        <tr key={pl.id} className="hover:bg-[var(--hover)]">
                          <td className="py-2.5 px-3 font-semibold text-[var(--ink)]">{pl.name}</td>
                          <td className="py-2.5 px-3 uppercase font-medium text-[var(--atr-ink-2)]">{pl.tier}</td>
                          <td className="py-2.5 px-3 tabular-nums text-[var(--atr-ink-2)]">
                            {pl.effectiveFrom?.slice(0, 10)}{pl.effectiveTo ? ` → ${pl.effectiveTo.slice(0, 10)}` : ' → ∞'}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums font-semibold">{pl.items?.length || 0}</td>
                          <td className="py-2.5 px-3">
                            <span className={`px-2 py-0.5 rounded-[var(--r-check,6px)] t-small font-semibold ${pl.isActive ? STATUS_PILL_OK : STATUS_PILL_WARN}`}>
                              {pl.isActive ? (isAr ? 'نشط' : isEn ? 'Active' : 'Active') : (isAr ? 'معطل' : isEn ? 'Inactive' : 'Inactive')}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {perms.canManageCatalogue && (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleEditPriceList(pl)}
                                  aria-label={t('action_edit', 'Modifier')}
                                  data-sq="ctl-sm"
                                  data-sq-border="none"
                                  className="p-2 text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                                >
                                  <Edit size={16} strokeWidth={2} aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => deleteTradingPriceList(pl.id)}
                                  aria-label={t('action_delete', 'Supprimer')}
                                  data-sq="ctl-sm"
                                  data-sq-border="none"
                                  className="p-2 text-[var(--muted)] hover:text-rose-600 cursor-pointer"
                                >
                                  <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
        <UniversalDataCollection<Product>
          hideToolbar
          items={sortedItems}
          keyExtractor={(p) => p.id}
          viewMode={viewTransition.settledTab === 'grid' ? 'grid' : 'list'}
          defaultViewMode="list"
          columns={columns}
          sortBy={sortBy}
          sortDirection={sortDir}
          onSortChange={(col, dir) => {
            setSortBy(col);
            setSortDir(dir);
          }}
          isLoading={isSyncing || networkMode === 'force_skeleton'}
          isOffline={networkMode === 'offline'}
          isTimedOut={isSyncTimeout}
          lastSyncedAt={lastSyncedAt}
          onRetrySync={retryCloudSync}
          openItemId={activeProduct?.id ?? null}
          selectedIds={selectedIds}
          onSelectionChange={setSelectedIds}
          pinnedIds={pinnedIds}
          onPinToggle={(idOrItem) => {
            const id = typeof idOrItem === 'string' ? idOrItem : idOrItem.id;
            setPinnedIds((prev) => {
              const next = new Set(prev);
              if (next.has(id)) next.delete(id);
              else next.add(id);
              return next;
            });
          }}
          onBulkDelete={
            perms.canManageCatalogue
              ? (ids) => {
                  if (ids.size === 0) return;
                  runUndoBatch(
                    {
                      vertical: 'trading_commercial',
                      operationType: 'bulk',
                      affectedCount: ids.size,
                      summary: isAr
                        ? `حذف منتجات (${ids.size})`
                        : isEn
                        ? `Delete items (${ids.size})`
                        : `Suppression articles (${ids.size})`,
                    },
                    () => {
                      ids.forEach((id) => deleteProduct(id));
                    }
                  );
                  setSelectedIds(new Set<string>());
                  if (selectedProduct && ids.has(selectedProduct.id)) setSelectedProduct(null);
                }
              : undefined
          }
          onItemClick={(p, el) => {
            setDrawerOpenerEl(el || null);
            setSelectedProduct(p);
          }}
          onViewDetails={(p, el) => {
            setDrawerOpenerEl(el || null);
            setSelectedProduct(p);
          }}
          onEdit={perms.canManageCatalogue ? (p) => handleEdit(p) : undefined}
          onDelete={
            perms.canManageCatalogue
              ? (p) => {
                  deleteProduct(p.id);
                  if (selectedProduct?.id === p.id) setSelectedProduct(null);
                }
              : undefined
          }
          getRowMeta={(p) => {
            const isSrv = p.unit === 'forfait' || p.category?.toLowerCase().includes('service');
            const isLow = !isSrv && (p.stockQuantity || 0) <= (p.reorderLevel || 10);
            const sale = p.price?.amount || 0;
            const cost = perms.canManageCatalogue ? p.cost?.amount || p.costPrice || 0 : 0;
            const marginPct = sale > 0 && perms.canManageCatalogue ? Math.round(((sale - cost) / sale) * 100) : 0;
            const branchInfo = resolveRecordBranch(p, branchesById, currentBranch, language);
            return {
              title: p.name,
              subline: `${p.sku || 'SANS SKU'} · ${p.category || 'Général'}`,
              avatarText: p.name.slice(0, 2).toUpperCase(),
              avatarColor: 'var(--pri)',
              categoryLabel: p.category || (isSrv ? 'Service' : 'Article'),
              statusLabel: isSrv
                ? 'Service'
                : isLow
                ? `${p.stockQuantity || 0} ${p.unit || 'u'} · Bas`
                : `${p.stockQuantity || 0} ${p.unit || 'u'}`,
              statusVariant: isSrv ? 'info' : isLow ? 'warning' : 'active',
              metricPrimary: formatMoney(sale, businessCurrency),
              metricSecondary: perms.canManageCatalogue ? `Marge ${marginPct}%` : `TVA ${p.taxRate ?? 19}%`,
              branchName: branchInfo.name,
              isPinned: pinnedIds.has(p.id),
              notes: p.description,
              detailCol1: perms.canManageCatalogue
                ? { heading: 'Coût Achat HT', primaryText: formatMoney(cost, businessCurrency) }
                : { heading: 'Réf. SKU', primaryText: p.sku || '--' },
              detailCol2: { heading: 'TVA', primaryText: `${p.taxRate ?? 19}%` },
              detailCol3: { heading: 'Unité', primaryText: p.unit || 'u' },
            };
          }}
          getFanActions={(p) => {
            if (!perms.canManageCatalogue) return [];
            const actions: any[] = [];
            if (p.unit !== 'forfait') {
              actions.push({
                id: 'replenish',
                label: '+10 Stock',
                icon: <PackagePlus size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => handleReplenishStock(p, 10),
              });
            }
            actions.push(
              {
                id: 'edit',
                label: t('action_edit', 'Modifier'),
                icon: <Edit size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => handleEdit(p),
              },
              {
                id: 'delete',
                label: t('action_delete', 'Supprimer'),
                icon: <Trash2 size={16} strokeWidth={2} aria-hidden="true" />,
                isDanger: true,
                onClick: () => {
                  deleteProduct(p.id);
                  if (selectedProduct?.id === p.id) setSelectedProduct(null);
                },
              }
            );
            return actions;
          }}
          getDetailActions={(p) => {
            if (!perms.canManageCatalogue) return [];
            const actions = [
              {
                id: 'edit',
                label: t('action_edit', 'Modifier'),
                icon: <Edit size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => handleEdit(p),
              },
            ];
            if (p.unit !== 'forfait') {
              actions.unshift({
                id: 'replenish',
                label: '+10 Stock',
                icon: <PackagePlus size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => handleReplenishStock(p, 10),
              });
            }
            return actions;
          }}
          totalCount={displayTab === 'services' ? stats.servicesCount : stats.productsCount}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          activeChips={activeChips}
          hasActiveFilters={activeFiltersCount > 0 || searchQuery.trim().length > 0}
          onResetFilters={() => {
            setBranchFilter('All');
            setTvaFilter('all');
            setCategoryFilter('All');
            setStockStatusFilter('all');
            setServiceStatusFilter('all');
            setSearchQuery('');
          }}
          emptyIcon={<ShoppingBag size={20} strokeWidth={1.8} aria-hidden="true" />}
          emptyTitle={
            displayTab === 'services'
              ? isAr
                ? 'لا توجد خدمات مسجلة'
                : isEn
                ? 'No services in catalog'
                : 'Aucune prestation enregistrée'
              : isAr
              ? 'لا توجد مواد في الكتالوج'
              : isEn
              ? 'No products in catalog'
              : 'Aucun article dans le catalogue'
          }
          emptyDescription={
            displayTab === 'services'
              ? isAr
                ? 'أضف خدماتك أو باقات العمل لإدراجها في الفواتير وعروض الأسعار.'
                : isEn
                ? 'Add services or packages to include them in quotes and invoices.'
                : 'Ajoutez vos prestations et forfaits pour les facturer dans vos devis et factures.'
              : isAr
              ? 'أضف مواد ومستلزمات البيع لبدء إدارة المخزون والفوترة.'
              : isEn
              ? 'Add products and supplies to start managing inventory and sales.'
              : 'Ajoutez vos premiers articles de négoce pour gérer les prix, marges et stocks.'
          }
          primaryActionLabel={
            perms.canManageCatalogue
              ? displayTab === 'services'
                ? isAr
                  ? 'خدمة جديدة'
                  : isEn
                  ? 'New Service'
                  : 'Nouvelle Prestation'
                : isAr
                ? 'مادة جديدة'
                : isEn
                ? 'New Product'
                : 'Nouvel Article'
              : undefined
          }
          onAddFirstItem={perms.canManageCatalogue ? handleOpenAdd : undefined}
        />
        )}
        </TabTransitionPanel>
      </ScreenPod>
      </div>
      </TabTransitionPanel>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={displayTab === 'pricelists' ? filteredPriceLists.length : sortedItems.length}
        entityPluralLabel={
          displayTab === 'pricelists'
            ? isAr
              ? 'قوائم أسعار'
              : isEn
              ? 'price lists'
              : 'grilles tarifaires'
            : displayTab === 'products'
            ? isAr
              ? 'مواد'
              : isEn
              ? 'products'
              : 'articles'
            : isAr
            ? 'خدمات'
            : isEn
            ? 'services'
            : 'prestations'
        }
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={() => {
          setBranchFilter('All');
          setTvaFilter('all');
          setCategoryFilter('All');
          setTierFilter('all');
          setValidityFilter('all');
        }}
        sections={filterSections}
      />

      <KineticSlideOverInspector<Product>
        isOpen={!!activeProduct}
        item={activeProduct}
        allItems={sortedItems}
        keyExtractor={(p) => p.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activeProduct?.name || ''}
        subtitle={activeProduct ? `${activeProduct.sku || 'SANS SKU'} · ${activeProduct.category || 'Général'}` : undefined}
        avatarText={activeProduct ? activeProduct.name.slice(0, 2).toUpperCase() : 'PR'}
        avatarColor="var(--pri)"
        branchName={
          activeProduct ? resolveRecordBranch(activeProduct, branchesById, currentBranch, language).name : undefined
        }
        statusLabel={
          activeProduct?.unit === 'forfait'
            ? 'Service'
            : `${activeProduct?.stockQuantity || 0} ${activeProduct?.unit || 'u'}`
        }
        statusClassName={
          activeProduct?.unit === 'forfait'
            ? STATUS_PILL_INFO
            : (activeProduct?.stockQuantity || 0) <= (activeProduct?.reorderLevel || 10)
            ? STATUS_PILL_WARN
            : STATUS_PILL_OK
        }
        tabs={[
          { id: 'fiche', label: isAr ? 'البطاقة' : isEn ? 'Profile' : 'Fiche' },
          { id: 'stock', label: isAr ? 'المخزون' : isEn ? 'Stock' : 'Stock' },
          ...(perms.canManageCatalogue ? [{ id: 'marge', label: isAr ? 'الهامش' : isEn ? 'Margin' : 'Marge' }] : []),
        ]}
        activeTab={drawerTab}
        onTabChange={(tab) => setDrawerTab(tab as DrawerTab)}
        onClose={() => setSelectedProduct(null)}
        onSelectItem={(p) => setSelectedProduct(p)}
        onDelete={
          perms.canManageCatalogue
            ? (p) => {
                deleteProduct(p.id);
                setSelectedProduct(null);
              }
            : undefined
        }
        holdToDelete
        renderBody={(prod, tab) => {
          const salePrice = prod.price?.amount || 0;
          const costPrice = perms.canManageCatalogue ? prod.cost?.amount || prod.costPrice || 0 : 0;
          const unitMargin = salePrice - costPrice;
          const marginPercent = salePrice > 0 ? Math.round((unitMargin / salePrice) * 100) : 0;
          const isSrv = prod.unit === 'forfait';
          const stockQty = prod.stockQuantity || 0;
          const reorderLvl = prod.reorderLevel || 10;
          const stockRatio = reorderLvl > 0 ? Math.min(100, Math.round((stockQty / (reorderLvl * 3)) * 100)) : 100;

          if (tab === 'stock') {
            return (
              <div className="space-y-4">
                {isSrv ? (
                  <InspectorSection index={0} title={isAr ? 'طبيعة الخدمة' : 'Prestation immatérielle'}>
                    <InspectorCard>
                      <InspectorKeyValue label="Unité de facturation" value="Forfait" isLast />
                    </InspectorCard>
                  </InspectorSection>
                ) : (
                  <>
                    <InspectorSection index={0} title={isAr ? 'مستوى المخزون' : 'Niveau de stock'}>
                      <InspectorBigStat
                        value={`${stockQty} ${prod.unit || 'u'}`}
                        tone={stockQty <= reorderLvl ? 'danger' : 'ok'}
                        caption={`Seuil d'alerte : ${reorderLvl} ${prod.unit || 'u'}`}
                      />
                      <InspectorCard>
                        <InspectorProgressBar
                          percent={stockRatio}
                          tone={stockQty <= reorderLvl ? 'warn' : 'ok'}
                          animateKey={prod.id}
                        />
                        {perms.canManageCatalogue ? (
                          <InspectorKeyValue
                            label="Valorisation stock (HT)"
                            value={formatMoney(stockQty * costPrice, businessCurrency)}
                            mono
                            tone="accent"
                            isLast
                          />
                        ) : (
                          <InspectorKeyValue
                            label="Seuil d'alerte"
                            value={`${reorderLvl} ${prod.unit || 'u'}`}
                            mono
                            isLast
                          />
                        )}
                      </InspectorCard>
                    </InspectorSection>
                    {perms.canManageCatalogue && (
                      <InspectorSection index={1} title={isAr ? 'تزويد سريع' : 'Réapprovisionnement rapide'}>
                        <InspectorWideButton
                          label="+10 Stock immédiat"
                          icon={<PackagePlus size={16} strokeWidth={2} aria-hidden="true" />}
                          tone="accent"
                          onClick={() => handleReplenishStock(prod, 10)}
                        />
                      </InspectorSection>
                    )}
                  </>
                )}
              </div>
            );
          }

          if (tab === 'marge' && perms.canManageCatalogue) {
            return (
              <div className="space-y-4">
                <InspectorSection index={0} title={isAr ? 'تحليل الربحية' : 'Rentabilité unitaire'}>
                  <InspectorBigStat
                    value={formatMoney(unitMargin, businessCurrency)}
                    tone={marginPercent >= 25 ? 'ok' : 'accent'}
                    caption={`Marge brute commerciale : ${marginPercent}%`}
                  />
                  <InspectorCard>
                    <InspectorKeyValue label="Prix de Vente HT" value={formatMoney(salePrice, businessCurrency)} mono />
                    <InspectorKeyValue label="Coût d'Achat HT" value={formatMoney(costPrice, businessCurrency)} mono />
                    <InspectorKeyValue label="Taux TVA" value={`${prod.taxRate ?? 19}%`} mono isLast />
                  </InspectorCard>
                </InspectorSection>
                <InspectorSection index={1} title={isAr ? 'الملاحظات الفنية' : 'Spécifications techniques'}>
                  <InspectorNotesField
                    value={prod.description || ''}
                    onSave={handleSaveNotes}
                    placeholder="Spécifications techniques..."
                  />
                </InspectorSection>
              </div>
            );
          }

          return (
            <div className="space-y-4">
              {perms.canManageCatalogue && (
                <InspectorQuickActions
                  actions={[
                    ...(isSrv
                      ? []
                      : [
                          {
                            id: 'replenish',
                            label: '+10 Stock',
                            icon: <PackagePlus size={16} strokeWidth={2} aria-hidden="true" />,
                            primary: true,
                            onClick: () => handleReplenishStock(prod, 10),
                          },
                        ]),
                    {
                      id: 'edit',
                      label: t('action_edit', 'Modifier'),
                      icon: <Edit size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => handleEdit(prod),
                    },
                  ]}
                />
              )}
              <InspectorSection index={0} title={isAr ? 'معلومات المادة' : 'Identité & Tarification'}>
                <InspectorCard>
                  <InspectorKeyValue label="Référence SKU" value={prod.sku || 'SANS SKU'} mono copyText={prod.sku} />
                  <InspectorKeyValue label="Catégorie" value={prod.category || 'Général'} />
                  <InspectorKeyValue label="Unité" value={prod.unit || 'u'} mono />
                  <InspectorKeyValue label="Prix Vente HT" value={formatMoney(salePrice, businessCurrency)} mono tone="accent" />
                  <InspectorKeyValue label="TVA applicable" value={`${prod.taxRate ?? 19}%`} mono isLast />
                </InspectorCard>
              </InspectorSection>
              <InspectorSection index={1} title={isAr ? 'الملاحظات الفنية' : 'Spécifications'}>
                {perms.canManageCatalogue ? (
                  <InspectorNotesField
                    value={prod.description || ''}
                    onSave={handleSaveNotes}
                    placeholder="Spécifications techniques..."
                  />
                ) : (
                  <InspectorCard>
                    <InspectorKeyValue label="Notes" value={prod.description || '--'} isLast />
                  </InspectorCard>
                )}
              </InspectorSection>
            </div>
          );
        }}
      />

      <KineticModalShell
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        maxWidthClass="max-w-lg"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
      >
        <div
          dir={isRtl ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="relative w-full bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] flex flex-col max-h-[92dvh] overflow-hidden"
        >
            <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
              <h2 className="t-card font-semibold text-[var(--ink)]">
                {editingProduct ? "Modifier l'Article" : 'Ajouter au Catalogue'}
              </h2>
              <button
                type="button"
                aria-label="Fermer"
                onClick={() => setModalOpen(false)}
                className="p-1 text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            <form id="trading-catalog-item-form" onSubmit={handleSubmit} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-3 t-cap">
              <LabelInput
                label="Désignation Commerciale *"
                placeholder="Ex: Ciment Portland CPJ-42.5"
                value={name}
                onChange={setName}
                required
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelInput
                  label="Référence / SKU"
                  placeholder="Ex: MAT-CIM-50"
                  value={sku}
                  onChange={setSku}
                />
                <LabelSelect
                  label="Unité de Mesure"
                  value={unit}
                  onChange={setUnit}
                  options={[
                    { value: 'u', label: 'u (Unité)' },
                    { value: 'pcs', label: 'pcs (Pièces)' },
                    { value: 'sac', label: 'sac (Sac)' },
                    { value: 'barre', label: 'barre (Barre)' },
                    { value: 'fut', label: 'fût (Fût)' },
                    { value: 'tonne', label: 'tonne (Tonne)' },
                    { value: 'm', label: 'm (Mètre)' },
                    { value: 'm²', label: 'm² (Mètre carré)' },
                    { value: 'pack', label: 'pack (Couronne/Lot)' },
                    { value: 'forfait', label: 'forfait (Prestation)' },
                  ]}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[var(--atr-divider)]">
                <LabelInput
                  type="number"
                  label={`Prix Vente HT (${businessCurrency}) *`}
                  placeholder="1000"
                  value={priceAmount}
                  step={10}
                  onChange={setPriceAmount}
                  required
                />
                <LabelInput
                  type="number"
                  label="Coût d'Achat HT"
                  placeholder="700"
                  value={costAmount}
                  step={10}
                  onChange={setCostAmount}
                />
                <LabelSelect
                  label="Taux TVA"
                  value={taxRate}
                  onChange={(val) => setTaxRate(Number(val))}
                  options={[
                    { value: 19, label: '19% (Standard)' },
                    { value: 9, label: '9% (Réduit)' },
                    { value: 0, label: '0% (Exonéré)' },
                  ]}
                />
              </div>
            </form>
            <div className="shrink-0 flex justify-end gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
              <AtriumButton type="button" variant="ghost" size="sm" onClick={() => setModalOpen(false)}>
                Annuler
              </AtriumButton>
              <AtriumButton type="submit" form="trading-catalog-item-form" variant="primary" size="sm">
                Enregistrer
              </AtriumButton>
            </div>
        </div>
      </KineticModalShell>

      <KineticModalShell
        isOpen={priceListModalOpen}
        onClose={() => setPriceListModalOpen(false)}
        maxWidthClass="max-w-2xl"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
      >
        <div
          dir={isRtl ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="relative w-full bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] flex flex-col max-h-[92dvh] overflow-hidden"
        >
          <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
            <h2 className="t-card font-semibold text-[var(--ink)]">
              {editingPriceList ? 'Modifier Grille Tarifaire' : 'Nouvelle Grille Tarifaire'}
            </h2>
            <button
              type="button"
              aria-label="Fermer"
              onClick={() => setPriceListModalOpen(false)}
              className="p-1 text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <form id="trading-price-list-form" onSubmit={handleSubmitPriceList} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4 t-cap">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <LabelInput
                label="Libellé de la Grille *"
                placeholder="Ex: Tarif Gros Q4 2026"
                value={plName}
                onChange={setPlName}
                required
              />
              <LabelSelect
                label="Catégorie Client *"
                value={plTier}
                onChange={(v) => setPlTier(v as TradingPriceTier)}
                options={[
                  { value: 'standard', label: 'Standard' },
                  { value: 'wholesale', label: 'Gros / Revendeur' },
                  { value: 'vip', label: 'VIP / Grand Compte' },
                  { value: 'distributor', label: 'Distributeur' },
                ]}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <LabelInput
                type="date"
                label="Date d'effet *"
                value={plEffectiveFrom}
                onChange={setPlEffectiveFrom}
                required
              />
              <LabelInput
                type="date"
                label="Fin validité (optionnel)"
                value={plEffectiveTo}
                onChange={setPlEffectiveTo}
              />
              <div data-sq="ctl-sm" data-sq-border="none" className="flex items-center justify-between gap-3 px-3 py-2.5 bg-[var(--lbi-bg,var(--panel))]">
                <span className="t-small font-medium text-[var(--atr-ink-2)]">Grille active</span>
                <LiveSwitch checked={plIsActive} onCheckedChange={setPlIsActive} aria-label="Grille active" />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="t-small font-semibold text-[var(--atr-ink-2)]">Articles & Paliers ({plItems.length})</span>
                <AtriumButton
                  type="button"
                  variant="secondary"
                  size="xs"
                  icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() =>
                    setPlItems((prev) => [
                      ...prev,
                      {
                        id: `tpli_${Date.now()}_${prev.length}`,
                        productId: products[0]?.id || '',
                        sku: products[0]?.sku,
                        productName: products[0]?.name,
                        unitPriceHt: products[0]?.price?.amount || 0,
                        minQty: 1,
                        discountPercent: 0,
                      },
                    ])
                  }
                >
                  Ajouter ligne
                </AtriumButton>
              </div>
              <div className="space-y-2">
                {plItems.map((row, idx) => (
                  <div key={`${row.productId}-${idx}`} data-sq="ctl-sm" data-sq-border="none" className="grid grid-cols-12 gap-2 items-end p-2.5 bg-[var(--panel)]">
                    <div className="col-span-5">
                      <LabelSelect
                        label="Article"
                        value={row.productId}
                        onChange={(pid) => {
                          const prod = products.find((p) => p.id === pid);
                          setPlItems((prev) =>
                            prev.map((it, i) =>
                              i === idx
                                ? {
                                    ...it,
                                    productId: pid,
                                    sku: prod?.sku,
                                    productName: prod?.name,
                                    unitPriceHt: prod?.price?.amount || it.unitPriceHt,
                                  }
                                : it
                            )
                          );
                        }}
                        options={products.map((p) => ({
                          value: p.id,
                          label: `${p.sku ? `[${p.sku}] ` : ''}${p.name}`,
                        }))}
                      />
                    </div>
                    <div className="col-span-2">
                      <LabelInput
                        type="number"
                        min={1}
                        label="Qté min"
                        value={row.minQty ?? 1}
                        onChange={(val) =>
                          setPlItems((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, minQty: Math.max(1, parseFloat(val) || 1) } : it))
                          )
                        }
                      />
                    </div>
                    <div className="col-span-2">
                      <LabelInput
                        type="number"
                        min={0}
                        label="P.U. HT"
                        value={row.unitPriceHt}
                        onChange={(val) =>
                          setPlItems((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, unitPriceHt: Math.max(0, parseFloat(val) || 0) } : it))
                          )
                        }
                      />
                    </div>
                    <div className="col-span-2">
                      <LabelInput
                        type="number"
                        min={0}
                        max={100}
                        label="Rem %"
                        value={row.discountPercent ?? 0}
                        onChange={(val) =>
                          setPlItems((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, discountPercent: Math.max(0, parseFloat(val) || 0) } : it))
                          )
                        }
                      />
                    </div>
                    <div className="col-span-1 flex justify-center pb-1">
                      <button
                        type="button"
                        onClick={() => setPlItems((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1.5 text-[var(--muted)] hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </form>

          <div className="shrink-0 flex justify-end gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
            <AtriumButton type="button" variant="ghost" size="sm" onClick={() => setPriceListModalOpen(false)}>
              Annuler
            </AtriumButton>
            <AtriumButton type="submit" form="trading-price-list-form" variant="primary" size="sm">
              Enregistrer Grille
            </AtriumButton>
          </div>
        </div>
      </KineticModalShell>
    </div>
  );
};
