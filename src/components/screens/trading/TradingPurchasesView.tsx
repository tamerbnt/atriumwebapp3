import React, { useState, useMemo, useRef, useCallback } from 'react';
import {
  Truck,
  Plus,
  CheckCircle2,
  Printer,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentPurchaseDocsFromState,
  selectCurrentWarehousesFromState,
  selectCurrentProductsFromState,
  selectCurrentBusinessFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentBranchFromState,
  useAtriumActions,
  showToast,
} from '../../../services/store';
import { useTaxRegimeContext } from '../../../hooks/useOrganizationGovernance';
import { useBusinessCurrency, useIsReadOnlyAuditor, useScreenAccessMode } from '../../../hooks/useIsReadOnlyAuditor';
import { PurchaseDocument, CommercialDocument, UnifiedCurrency } from '../../../types';
import { formatMoney, localizeStatus } from '../../../utils/rules';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { AtriumButton } from '../../ui/AtriumButton';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { CommercialDocPrintModal } from './CommercialDocPrintModal';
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
  InspectorBigStat,
  InspectorListItem,
  InspectorWideButton,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';

const STATUS_PILL_OK =
  'bg-[var(--ok-bg)] text-[var(--ok-fg)]';
const STATUS_PILL_WARN =
  'bg-[var(--warn-bg)] text-[var(--warn-fg)]';

type PurchaseTab = 'all' | 'po' | 'br' | 'facture_fournisseur';
type StatusFilter = 'all' | 'Ordered' | 'Received' | 'Paid';
type DrawerTab = 'commande' | 'lignes' | 'reception';

export const TradingPurchasesView: React.FC = () => {
  const { t, language, isRtl } = useTranslation();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const { account, currentUser, activeTradingRole, purchaseDocs, b2bSuppliers, warehouses, products, currentBusiness, currentBusinessConfig, currentBranchId, currentBranch, branches, isSyncing, networkMode, lastSyncedAt, isSyncTimeout } = useAtriumSelector(
    (s) => ({
      account: s.account,
      currentUser: s.currentUser,
      activeTradingRole: s.activeTradingRole,
      purchaseDocs: selectCurrentPurchaseDocsFromState(s),
      b2bSuppliers: s.b2bSuppliers || [],
      warehouses: selectCurrentWarehousesFromState(s),
      products: selectCurrentProductsFromState(s),
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      currentBranchId: s.currentBranchId,
      currentBranch: selectCurrentBranchFromState(s),
      branches: s.branches,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      lastSyncedAt: s.lastSyncedAt,
      isSyncTimeout: s.isSyncTimeout || false,
    }),
    shallowEqualObjects
  );
  const { createPurchaseDoc, updatePurchaseDoc, receivePurchaseDoc, recordUnifiedPayment, allocateDocumentNumber, retryCloudSync } = useAtriumActions();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const purchasesAccessMode = useScreenAccessMode('trading_purchases');
  const effectiveTradingRole = String(activeTradingRole || currentUser?.role || '').toLowerCase();
  const canMutatePurchases = !isReadOnlyAuditor && purchasesAccessMode === 'full';
  const canReceiveStock = canMutatePurchases && effectiveTradingRole !== 'comptable_daf';
  const taxContext = useTaxRegimeContext();
  const businessCurrency = useBusinessCurrency();
  const defaultTva = taxContext.isZeroTva ? 0 : taxContext.defaultTvaRate;
  const defaultNetDays = currentBusinessConfig?.categorySettings?.defaultNetDays ?? 30;
  const defaultPaymentTermsLabel = defaultNetDays === 0 ? 'Comptant' : `${defaultNetDays} jours`;

  const [activeTab, setActiveTab] = useState<PurchaseTab>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [depotFilter, setDepotFilter] = useState<string>('All');
  const [supplierFilter, setSupplierFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const tabTransition = useTabTransition(activeTab, { kind: 'bead' });
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const [sortBy, setSortBy] = useState<string>('orderDate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set<string>());

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [isPoModalOpen, setIsPoModalOpen] = useState(false);
  const [settlingBillDoc, setSettlingBillDoc] = useState<PurchaseDocument | null>(null);
  const [billSettleMethod, setBillSettleMethod] = useState('Virement bancaire');
  const [billSettleRef, setBillSettleRef] = useState('');
  const [billSettleDate, setBillSettleDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [printDoc, setPrintDoc] = useState<CommercialDocument | null>(null);
  const [inspectingDoc, setInspectingDoc] = useState<PurchaseDocument | null>(null);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('commande');
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [purchaseDocType, setPurchaseDocType] = useState<'po' | 'facture_fournisseur'>(
    effectiveTradingRole === 'comptable_daf' ? 'facture_fournisseur' : 'po'
  );
  const [supplierId, setSupplierId] = useState(b2bSuppliers[0]?.id || '');
  const [depotId, setDepotId] = useState(warehouses[0]?.id || 'depot_01');
  const [deliveryExpectedDate, setDeliveryExpectedDate] = useState('');
  const [poNotes, setPoNotes] = useState('');
  const [poItems, setPoItems] = useState([
    {
      id: 'po_it_1',
      productId: products[0]?.id || '',
      description: products[0]?.name || '',
      orderedQty: 10,
      receivedQty: 0,
      unit: products[0]?.unit || 'pcs',
      unitCostHt: products[0]?.cost?.amount || 1000,
      tvaPercent: defaultTva,
      totalHt: (products[0]?.cost?.amount || 1000) * 10,
    },
  ]);

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const commercialDocFromPurchase = useCallback(
    (p: PurchaseDocument): CommercialDocument => ({
      id: p.id,
      type: p.type === 'po' ? 'commande' : 'bl',
      docNumber: p.docNumber,
      clientId: p.supplierId,
      clientName: p.supplierName,
      depotId: p.depotId,
      depotName: p.depotName,
      date: p.orderDate,
      dueDate: p.deliveryExpectedDate,
      paymentMethod: 'Virement bancaire',
      paymentTerms: defaultPaymentTermsLabel,
      status: p.status === 'Received' ? 'Delivered' : 'Validated',
      items: p.items.map((it) => ({
        id: it.id,
        productId: it.productId,
        description: it.description,
        isService: false,
        quantity: it.orderedQty,
        unit: it.unit,
        unitPriceHt: it.unitCostHt,
        tvaPercent: it.tvaPercent,
        totalHt: it.totalHt,
        totalTtc: it.totalHt * (1 + it.tvaPercent / 100),
      })),
      totalHtRaw: p.totalHt,
      generalDiscountPercent: 0,
      totalHtFinal: p.totalHt,
      totalTva: p.totalTva,
      timbreFiscal: 0,
      totalTtc: p.totalTtc,
      guaranteeRetentionPercent: 0,
      guaranteeRetentionAmount: 0,
      netToPay: p.totalTtc,
      currency: p.currency,
      notesTop: p.notes,
      includeStampSignature: true,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
      tenantId: p.tenantId,
      facilityId: p.facilityId,
    }),
    [defaultPaymentTermsLabel]
  );

  const metrics = useMemo(() => {
    const totalPurchasesTtc = purchaseDocs.reduce((sum, p) => sum + (p.totalTtc || 0), 0);
    const pendingPoList = purchaseDocs.filter((p) => p.type === 'po' && p.status === 'Ordered');
    const pendingPoTtc = pendingPoList.reduce((sum, p) => sum + (p.totalTtc || 0), 0);
    const receivedBrList = purchaseDocs.filter((p) => p.type === 'br' || p.status === 'Received');
    const receivedBrTtc = receivedBrList.reduce((sum, p) => sum + (p.totalTtc || 0), 0);
    const receivedRatio = purchaseDocs.length > 0 ? (receivedBrList.length / purchaseDocs.length) * 100 : 100;

    const branchCounts = new Map<string, number>();
    purchaseDocs.forEach((doc) => {
      const bName = resolveRecordBranch(doc, branchesById, currentBranch, language).name;
      branchCounts.set(bName, (branchCounts.get(bName) || 0) + 1);
    });

    return {
      totalPurchasesTtc,
      pendingPoCount: pendingPoList.length,
      pendingPoTtc,
      receivedBrCount: receivedBrList.length,
      receivedBrTtc,
      receivedRatio,
      branchCounts,
    };
  }, [purchaseDocs, branchesById, currentBranch, language]);

  const tabCounts = useMemo(
    () => ({
      all: purchaseDocs.length,
      po: purchaseDocs.filter((p) => p.type === 'po').length,
      br: purchaseDocs.filter((p) => p.type === 'br').length,
      facture_fournisseur: purchaseDocs.filter((p) => p.type === 'facture_fournisseur').length,
    }),
    [purchaseDocs]
  );

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return purchaseDocs.filter((p) => {
      if (tabTransition.settledTab !== 'all' && p.type !== tabTransition.settledTab) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (depotFilter !== 'All' && (p.depotName || 'Dépôt Central') !== depotFilter) return false;
      if (supplierFilter !== 'All' && p.supplierName !== supplierFilter) return false;
      if (branchFilter !== 'All') {
        const bName = resolveRecordBranch(p, branchesById, currentBranch, language).name;
        if (bName !== branchFilter) return false;
      }
      if (q) {
        const bName = resolveRecordBranch(p, branchesById, currentBranch, language).name.toLowerCase();
        if (
          !p.docNumber.toLowerCase().includes(q) &&
          !p.supplierName.toLowerCase().includes(q) &&
          !bName.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [purchaseDocs, tabTransition.settledTab, statusFilter, depotFilter, supplierFilter, branchFilter, searchQuery, branchesById, currentBranch, language]);

  const sortedDocs = useMemo(() => {
    return [...filteredDocs].sort((a, b) => {
      const ap = pinnedIds.has(a.id);
      const bp = pinnedIds.has(b.id);
      if (ap && !bp) return -1;
      if (!ap && bp) return 1;
      let cmp = 0;
      if (sortBy === 'docNumber') cmp = a.docNumber.localeCompare(b.docNumber);
      else if (sortBy === 'supplier') cmp = a.supplierName.localeCompare(b.supplierName);
      else if (sortBy === 'totalTtc') cmp = (a.totalTtc || 0) - (b.totalTtc || 0);
      else if (sortBy === 'branch') {
        cmp = resolveRecordBranch(a, branchesById, currentBranch, language).name.localeCompare(
          resolveRecordBranch(b, branchesById, currentBranch, language).name
        );
      } else {
        cmp = (a.orderDate || '').localeCompare(b.orderDate || '');
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [filteredDocs, pinnedIds, sortBy, sortDir, branchesById, currentBranch, language]);

  const handleCreatePo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutatePurchases) return;
    const activeAccountId = (currentBranch?.accountId || account?.id || '').trim();
    const activeBranchId = (currentBranchId || currentBranch?.id || '').trim();
    if (!activeAccountId || !activeBranchId) {
      showToast({
        type: 'error',
        title: t('tenant_context_missing_title'),
        message: t('tenant_context_missing_msg'),
      });
      return;
    }
    const sup = b2bSuppliers.find((s) => s.id === supplierId) || b2bSuppliers[0];
    const dep = warehouses.find((w) => w.id === depotId) || warehouses[0];
    const todayIso = new Date().toISOString().split('T')[0];
    const docNumber = allocateDocumentNumber(
      purchaseDocType === 'facture_fournisseur' ? 'facture_fournisseur' : 'commande',
      todayIso,
      purchaseDocType === 'facture_fournisseur' ? 'FF' : 'BC'
    ).formattedNumber;
    const normalizedPoItems = poItems
      .filter((it) => it.orderedQty > 0 && (it.productId || it.description))
      .map((it) => ({
        ...it,
        tvaPercent: taxContext.isZeroTva ? 0 : (it.tvaPercent ?? defaultTva),
      }));
    if (normalizedPoItems.length === 0) return;
    const totalHt = normalizedPoItems.reduce((sum, it) => sum + (it.totalHt || 0), 0);
    const totalTva = normalizedPoItems.reduce((sum, it) => sum + (it.totalHt || 0) * ((it.tvaPercent ?? defaultTva) / 100), 0);
    createPurchaseDoc({
      tenantId: activeAccountId,
      facilityId: activeBranchId,
      type: purchaseDocType,
      docNumber,
      supplierId: sup?.id || 'sup_01',
      supplierName: sup?.supplierName || 'Fournisseur',
      depotId: dep?.id || 'depot_01',
      depotName: dep?.name,
      orderDate: todayIso,
      deliveryExpectedDate: deliveryExpectedDate || undefined,
      status: 'Ordered',
      items: normalizedPoItems,
      totalHt,
      totalTva,
      totalTtc: totalHt + totalTva,
      currency: businessCurrency,
      notes: poNotes.trim() || undefined,
    });
    setIsPoModalOpen(false);
  };

  const handleSettleSupplierBill = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutatePurchases || !settlingBillDoc) return;
    recordUnifiedPayment({
      sourceVertical: 'trading_commercial',
      direction: 'outflow',
      partyId: settlingBillDoc.supplierId,
      partyName: settlingBillDoc.supplierName,
      amountDzd: settlingBillDoc.totalTtc,
      currency: ((settlingBillDoc.currency || businessCurrency) as UnifiedCurrency),
      method: billSettleMethod,
      paymentDate: billSettleDate,
      instrumentNumber: billSettleRef.trim() || undefined,
      notes: `Règlement fournisseur ${settlingBillDoc.docNumber}`,
    });
    updatePurchaseDoc(settlingBillDoc.id, {
      status: 'Paid',
      actualDeliveryDate: billSettleDate,
      notes: [settlingBillDoc.notes, `Payé le ${billSettleDate} (${billSettleMethod}${billSettleRef.trim() ? ` · ${billSettleRef.trim()}` : ''})`]
        .filter(Boolean)
        .join(' — '),
    });
    setSettlingBillDoc(null);
  };

  const handleExportCsv = useCallback(() => {
    const headers = [
      'N° Document',
      'Type',
      'Date',
      'Fournisseur',
      'Dépôt',
      isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
      'Total TTC',
      'Statut',
    ];
    const rows = sortedDocs.map((doc) => [
      doc.docNumber,
      doc.type.toUpperCase(),
      doc.orderDate,
      doc.supplierName,
      doc.depotName || 'Dépôt Central',
      resolveRecordBranch(doc, branchesById, currentBranch, language).name,
      doc.totalTtc || 0,
      doc.status,
    ]);
    downloadCsvSafe(`atrium-trading-purchases-${new Date().toISOString().split('T')[0]}.csv`, headers, rows);
  }, [sortedDocs, isAr, isEn, branchesById, currentBranch, language]);

  const filterSections: KineticFilterSection[] = useMemo(() => {
    const branchOptions = [
      { value: 'All', label: isAr ? 'جميع الفروع' : isEn ? 'All Branches' : 'Toutes les branches', count: purchaseDocs.length },
      ...Array.from(metrics.branchCounts.entries()).map(([name, count]) => ({
        value: name,
        label: name,
        count,
      })),
    ];
    const depotCounts = new Map<string, number>();
    const supplierCounts = new Map<string, number>();
    purchaseDocs.forEach((doc) => {
      const dep = doc.depotName || 'Dépôt Central';
      depotCounts.set(dep, (depotCounts.get(dep) || 0) + 1);
      if (doc.supplierName) supplierCounts.set(doc.supplierName, (supplierCounts.get(doc.supplierName) || 0) + 1);
    });
    const sections: KineticFilterSection[] = [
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
      {
        id: 'depot',
        label: isAr ? 'المستودع المستهدف' : isEn ? 'Warehouse / Depot' : 'Dépôt cible',
        value: depotFilter,
        onChange: setDepotFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'All', label: isAr ? 'جميع المستودعات' : isEn ? 'All Depots' : 'Tous les dépôts', count: purchaseDocs.length },
          ...Array.from(depotCounts.entries()).map(([dep, count]) => ({ value: dep, label: dep, count })),
        ],
      },
    ];
    if (supplierCounts.size > 0) {
      sections.push({
        id: 'supplier',
        label: isAr ? 'المورد' : isEn ? 'Supplier' : 'Fournisseur',
        value: supplierFilter,
        onChange: setSupplierFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'All', label: isAr ? 'جميع الموردين' : isEn ? 'All Suppliers' : 'Tous les fournisseurs', count: purchaseDocs.length },
          ...Array.from(supplierCounts.entries()).map(([sup, count]) => ({ value: sup, label: sup, count })),
        ],
      });
    }
    return sections;
  }, [branchFilter, depotFilter, supplierFilter, metrics.branchCounts, purchaseDocs, isAr, isEn]);

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (branchFilter !== 'All') {
      chips.push({
        key: 'branch',
        label: `${isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche'}: ${branchFilter}`,
        onRemove: () => setBranchFilter('All'),
      });
    }
    if (depotFilter !== 'All') {
      chips.push({
        key: 'depot',
        label: `${isAr ? 'المستودع' : isEn ? 'Depot' : 'Dépôt'}: ${depotFilter}`,
        onRemove: () => setDepotFilter('All'),
      });
    }
    if (supplierFilter !== 'All') {
      chips.push({
        key: 'supplier',
        label: `${isAr ? 'المورد' : isEn ? 'Supplier' : 'Fournisseur'}: ${supplierFilter}`,
        onRemove: () => setSupplierFilter('All'),
      });
    }
    return chips;
  }, [branchFilter, depotFilter, supplierFilter, isAr, isEn]);

  const activeFiltersCount =
    (branchFilter !== 'All' ? 1 : 0) + (depotFilter !== 'All' ? 1 : 0) + (supplierFilter !== 'All' ? 1 : 0);

  const columns: ColumnDefinition<PurchaseDocument>[] = useMemo(
    () => [
      {
        key: 'docNumber',
        header: t('trading_sales_col_doc_num', 'N° Document'),
        width: '180px',
        sortable: true,
        renderCell: (doc) => {
          const badgeColor =
            doc.type === 'po'
              ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-400'
              : doc.type === 'br'
              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-400'
              : 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-400';
          return (
            <div className="flex items-center gap-2">
              <span className={`px-2 py-1 rounded-[var(--r-check,6px)] t-small font-semibold tabular-nums ${badgeColor}`}>
                {doc.type === 'po' ? 'PO' : doc.type === 'br' ? 'BR' : 'FF'}
              </span>
              <span className="tabular-nums font-semibold t-small text-[var(--ink)]">{doc.docNumber}</span>
            </div>
          );
        },
      },
      {
        key: 'orderDate',
        header: t('trading_purchases_col_order_delivery', 'Date Commande'),
        width: '125px',
        sortable: true,
        renderCell: (doc) => (
          <span className="t-cap tabular-nums text-[var(--atr-ink-2)]">{doc.orderDate}</span>
        ),
      },
      {
        key: 'supplier',
        header: t('trading_purchases_col_supplier', 'Fournisseur Référencé'),
        minWidth: '200px',
        sortable: true,
        renderCell: (doc) => (
          <div className="t-cap">
            <span className="font-semibold text-[var(--ink)] block">{doc.supplierName}</span>
            <span className="t-cap text-[var(--muted)] tabular-nums">
              {t('trading_sales_col_depot', 'Dépôt')}: {doc.depotName || 'Dépôt Central'}
            </span>
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
        width: '140px',
        sortable: true,
        renderCell: (doc) => {
          const b = resolveRecordBranch(doc, branchesById, currentBranch, language);
          return (
            <span className="inline-flex items-center gap-2 t-small font-medium text-[var(--atr-ink-2)] truncate">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--pri)] shrink-0" />
              <span className="truncate">{b.name}</span>
            </span>
          );
        },
      },
      {
        key: 'totalTtc',
        header: t('trading_composer_total_ttc', 'Montant Total TTC'),
        width: '140px',
        sortable: true,
        renderCell: (doc) => (
          <span className="tabular-nums font-semibold t-small text-[var(--ink)]">
            {formatMoney(doc.totalTtc, businessCurrency)}
          </span>
        ),
      },
      {
        key: 'status',
        header: t('trading_sales_col_status', 'Statut'),
        width: '120px',
        renderCell: (doc) => {
          const isOk = doc.status === 'Received' || doc.status === 'Paid';
          return (
            <span
              className={`px-2 py-1 rounded-[var(--r-check,6px)] t-small font-semibold inline-block ${
                isOk
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                  : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
              }`}
            >
              {doc.status === 'Paid'
                ? isAr
                  ? 'مسددة'
                  : isEn
                  ? 'Paid'
                  : 'Payée'
                : doc.status === 'Received'
                ? isAr
                  ? 'تم الاستلام'
                  : 'Réceptionné'
                : doc.type === 'facture_fournisseur'
                ? isAr
                  ? 'قيد التسوية'
                  : isEn
                  ? 'Payable'
                  : 'À payer'
                : isAr
                ? 'قيد الطلب'
                : 'Commandé'}
            </span>
          );
        },
      },
      {
        key: 'actions',
        header: '',
        width: '175px',
        renderCell: (doc) => (
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setPrintDoc(commercialDocFromPurchase(doc));
              }}
              aria-label={t('action_print', 'Imprimer')}
              title={t('action_print', 'Imprimer')}
              data-sq="ctl-sm"
              data-sq-border="none"
              className="p-2 text-[var(--muted)] hover:text-[var(--brand-text)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
            >
              <Printer size={16} strokeWidth={2} aria-hidden="true" />
            </button>
            {canReceiveStock && doc.type === 'po' && doc.status === 'Ordered' && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  receivePurchaseDoc(doc.id);
                }}
                data-sq="ctl-sm"
                data-sq-border="none"
                className="px-2.5 py-1 t-small font-semibold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1 transition-colors cursor-pointer"
              >
                <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />
                <span>{t('trading_purchases_receive_stock', 'Réceptionner à quai')}</span>
              </button>
            )}
            {canMutatePurchases && doc.type === 'facture_fournisseur' && doc.status !== 'Paid' && doc.status !== 'Canceled' && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setBillSettleDate(new Date().toISOString().split('T')[0]);
                  setBillSettleRef('');
                  setSettlingBillDoc(doc);
                }}
                data-sq="ctl-sm"
                data-sq-border="none"
                className="px-2.5 py-1 t-small font-semibold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1 transition-colors cursor-pointer"
              >
                <Wallet size={16} strokeWidth={2} aria-hidden="true" />
                <span>{isAr ? 'تسديد' : isEn ? 'Pay' : 'Régler'}</span>
              </button>
            )}
            {doc.type === 'br' && (
              <span className="t-small tabular-nums text-emerald-600 dark:text-emerald-400 font-medium">
                {t('trading_purchases_received_badge', 'Stock incrémenté')}
              </span>
            )}
          </div>
        ),
      },
    ],
    [t, isAr, isEn, branchesById, currentBranch, language, commercialDocFromPurchase, receivePurchaseDoc, businessCurrency, canReceiveStock, canMutatePurchases]
  );

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: purchaseDocs.length > 0,
  });

  if (showSkeleton && (purchaseDocs.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2*', minWidth: '150px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '2.5*', minWidth: '180px' },
          { width: '1.5*', minWidth: '130px' },
          { width: '1.5*', minWidth: '130px' },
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
        icon={<Truck size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={t('trading_purchases_title', 'Achats')}
        primaryAction={
          canMutatePurchases
            ? {
                label:
                  effectiveTradingRole === 'comptable_daf'
                    ? isAr
                      ? 'فاتورة مورد جديدة'
                      : isEn
                      ? 'New Supplier Bill'
                      : 'Nouvelle Facture Fournisseur'
                    : t('trading_purchases_new_po', 'Créer Bon de Commande Achat (PO)'),
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => {
                  setPurchaseDocType(effectiveTradingRole === 'comptable_daf' ? 'facture_fournisseur' : 'po');
                  setIsPoModalOpen(true);
                },
                dataAction: 'trading-purchase',
              }
            : undefined
        }
      />

      <BeadTabs
        value={activeTab}
        onValueChange={(val) => setActiveTab(val as PurchaseTab)}
        onTransitionSettle={tabTransition.notifySettled}
        aria-label={t('trading_purchases_docs_register', 'Registre des Achats')}
        options={[
          { value: 'all', label: t('trading_purchases_tab_all', 'Toutes'), count: tabCounts.all },
          { value: 'po', label: t('trading_purchases_tab_po', 'Commandes'), count: tabCounts.po },
          { value: 'br', label: t('trading_purchases_tab_br', 'Réceptions'), count: tabCounts.br },
          {
            value: 'facture_fournisseur',
            label: t('trading_purchases_tab_bills', 'Factures'),
            count: tabCounts.facture_fournisseur,
          },
        ]}
      />

      <TabTransitionPanel
        isSwitching={tabTransition.isSwitching}
        revealKey={tabTransition.revealKey}
        skeleton={<VerticalTabSkeleton preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'} />}
      >
      <div className="space-y-6">
        {tabTransition.settledTab !== 'facture_fournisseur' && (
          <ScreenKpiBanner
            heading={isAr ? 'مؤشرات التموين والمشتريات' : isEn ? 'Procurement Metrics' : 'Indicateurs Approvisionnement'}
            language={language}
            primaryCard={{
              label: isAr ? 'طلبيات الشراء قيد التنفيذ' : "Commandes d'Achat (PO) Ouvertes",
              count: metrics.pendingPoTtc,
              formatValue: (v) => formatMoney(v, businessCurrency),
              badgeText: `(${metrics.pendingPoCount} ${isAr ? 'جارية' : 'en cours'})`,
              tone: 'terracotta',
              title: isAr ? 'في انتظار الاستلام بالمستودع' : 'En attente de livraison quai fournisseur',
              isActive: tabTransition.settledTab !== 'br' && statusFilter === 'Ordered',
              onToggle:
                tabTransition.settledTab !== 'br'
                  ? () => setStatusFilter((prev) => (prev === 'Ordered' ? 'all' : 'Ordered'))
                  : undefined,
            }}
            secondaryCard={{
              label: isAr ? 'الاستلامات الفعلية بالمستودع' : 'Bons de Réception à Quai (BR)',
              count: metrics.receivedBrTtc,
              formatValue: (v) => formatMoney(v, businessCurrency),
              badgeText: `${metrics.receivedBrCount} ${isAr ? 'استلامات' : 'réceptions'}`,
              tone: 'emerald',
              title: isAr ? 'تمت إضافة المخزون' : 'Stock incrémenté dans les dépôts désignés',
              isActive: tabTransition.settledTab !== 'po' && statusFilter === 'Received',
              onToggle:
                tabTransition.settledTab !== 'po'
                  ? () => setStatusFilter((prev) => (prev === 'Received' ? 'all' : 'Received'))
                  : undefined,
            }}
            darkCard={{
              label: isAr ? 'إجمالي تعهدات الشراء TTC' : 'Total Engagements Achats',
              valueCount: metrics.totalPurchasesTtc,
              valuePrefix: '',
              formatValue: (v) => formatMoney(v, businessCurrency),
              badgeCount: Math.round(metrics.receivedRatio),
              badgePrefix: '',
              badgeSuffix: isAr ? '% مستلم' : '% Livré',
              caption: isAr ? 'تدفقات التموين متعدد المستودعات (TTC)' : 'Flux réapprovisionnement multi-dépôts (TTC)',
            }}
          />
        )}

        <ScreenPod>
          <ScreenCollectionToolbar
            title={t('trading_purchases_docs_register', 'Registre des Achats')}
            liveRegionText={`${sortedDocs.length} ${isAr ? 'مستند' : 'pièces'}`}
            language={language}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder={isAr ? 'بحث برقم المستند، المورد...' : 'Rechercher document, fournisseur...'}
            statusOptions={[
              { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous' },
              { value: 'Ordered', label: isAr ? 'قيد الطلب' : isEn ? 'Ordered' : 'Commandé' },
              { value: 'Received', label: isAr ? 'مستلم' : isEn ? 'Received' : 'Réceptionné' },
              { value: 'Paid', label: isAr ? 'مسدد' : isEn ? 'Paid' : 'Payée' },
            ]}
            statusValue={statusFilter}
            onStatusChange={(v) => setStatusFilter(v as StatusFilter)}
            hasActiveAdvancedFilters={activeFiltersCount > 0}
            activeFiltersCount={activeFiltersCount}
            isFilterModalOpen={isFilterModalOpen}
            filterButtonRef={filterButtonRef}
            onToggleFilterModal={() => setIsFilterModalOpen((v) => !v)}
            viewMode={viewMode}
            onViewModeChange={(m) => setViewMode(m === 'grid' ? 'grid' : 'list')}
            onViewTransitionSettle={viewTransition.notifySettled}
            onExport={handleExportCsv}
            activeChips={activeChips}
            onResetAllFilters={() => {
              setBranchFilter('All');
              setDepotFilter('All');
              setSupplierFilter('All');
              setStatusFilter('all');
              setActiveTab('all');
              setSearchQuery('');
            }}
          />

          <TabTransitionPanel
            isSwitching={viewTransition.isSwitching}
            revealKey={viewTransition.revealKey}
            skeleton={<VerticalTabSkeleton preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'} />}
          >
        <UniversalDataCollection<PurchaseDocument>
          hideToolbar
          items={sortedDocs}
          keyExtractor={(d) => d.id}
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
          openItemId={inspectingDoc?.id ?? null}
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
          onItemClick={(doc, el) => {
            setDrawerOpenerEl(el || null);
            setInspectingDoc(doc);
          }}
          onViewDetails={(doc, el) => {
            setDrawerOpenerEl(el || null);
            setInspectingDoc(doc);
          }}
          getRowMeta={(doc) => {
            const isReceived = doc.status === 'Received';
            const branchInfo = resolveRecordBranch(doc, branchesById, currentBranch, language);
            return {
              title: doc.docNumber,
              subline: `${doc.supplierName} · ${doc.orderDate}`,
              avatarText: doc.type === 'po' ? 'PO' : doc.type === 'br' ? 'BR' : 'FF',
              avatarColor: 'var(--pri)',
              categoryLabel: doc.type.toUpperCase(),
              statusLabel: localizeStatus(doc.status, language),
              statusVariant: isReceived ? 'active' : 'warning',
              metricPrimary: formatMoney(doc.totalTtc, businessCurrency),
              metricSecondary: doc.depotName || 'Dépôt Central',
              branchName: branchInfo.name,
              isPinned: pinnedIds.has(doc.id),
              detailCol1: { heading: 'Fournisseur', primaryText: doc.supplierName },
              detailCol2: { heading: 'Dépôt', primaryText: doc.depotName || 'Dépôt Central' },
              detailCol3: { heading: 'Date', primaryText: doc.orderDate },
            };
          }}
          getFanActions={(doc) => {
            const actions = [
              {
                id: 'print',
                label: t('action_print', 'Imprimer'),
                icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => setPrintDoc(commercialDocFromPurchase(doc)),
              },
            ];
            if (canReceiveStock && doc.type === 'po' && doc.status === 'Ordered') {
              actions.push({
                id: 'receive',
                label: t('trading_purchases_receive_stock', 'Réceptionner'),
                icon: <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => receivePurchaseDoc(doc.id),
              });
            }
            if (canMutatePurchases && doc.type === 'facture_fournisseur' && doc.status !== 'Paid' && doc.status !== 'Canceled') {
              actions.push({
                id: 'pay_bill',
                label: isAr ? 'تسديد' : isEn ? 'Pay' : 'Régler',
                icon: <Wallet size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => {
                  setBillSettleDate(new Date().toISOString().split('T')[0]);
                  setBillSettleRef('');
                  setSettlingBillDoc(doc);
                },
              });
            }
            return actions;
          }}
          getDetailActions={(doc) => {
            const actions = [
              {
                id: 'print',
                label: t('action_print', 'Imprimer'),
                icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => setPrintDoc(commercialDocFromPurchase(doc)),
              },
            ];
            if (canReceiveStock && doc.type === 'po' && doc.status === 'Ordered') {
              actions.push({
                id: 'receive',
                label: t('trading_purchases_receive_stock', 'Réceptionner'),
                icon: <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => receivePurchaseDoc(doc.id),
              });
            }
            if (canMutatePurchases && doc.type === 'facture_fournisseur' && doc.status !== 'Paid' && doc.status !== 'Canceled') {
              actions.push({
                id: 'pay_bill',
                label: isAr ? 'تسديد' : isEn ? 'Pay' : 'Régler',
                icon: <Wallet size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => {
                  setBillSettleDate(new Date().toISOString().split('T')[0]);
                  setBillSettleRef('');
                  setSettlingBillDoc(doc);
                },
              });
            }
            return actions;
          }}
          emptyTitle={isAr ? 'لا توجد طلبيات شراء' : "Aucune commande d'achat"}
          emptyDescription={
            isAr
              ? 'أنشئ أول طلب شراء للموردين.'
              : "Créez votre première commande d'achat fournisseur en cliquant sur le bouton ci-dessus."
          }
        />
        </TabTransitionPanel>
      </ScreenPod>
      </div>
      </TabTransitionPanel>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={sortedDocs.length}
        entityPluralLabel={isAr ? 'مستندات شراء' : isEn ? 'purchase orders' : "pièces d'achat"}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={() => {
          setBranchFilter('All');
          setDepotFilter('All');
          setSupplierFilter('All');
        }}
        sections={filterSections}
      />

      <KineticSlideOverInspector<PurchaseDocument>
        isOpen={!!inspectingDoc}
        item={inspectingDoc}
        allItems={sortedDocs}
        keyExtractor={(d) => d.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={inspectingDoc?.docNumber || ''}
        subtitle={inspectingDoc ? `${inspectingDoc.supplierName} · ${inspectingDoc.orderDate}` : undefined}
        avatarText={inspectingDoc ? (inspectingDoc.type === 'po' ? 'PO' : inspectingDoc.type === 'br' ? 'BR' : 'FF') : 'PO'}
        avatarColor="var(--pri)"
        branchName={
          inspectingDoc ? resolveRecordBranch(inspectingDoc, branchesById, currentBranch, language).name : undefined
        }
        statusLabel={inspectingDoc ? localizeStatus(inspectingDoc.status, language) : undefined}
        statusClassName={inspectingDoc?.status === 'Received' ? STATUS_PILL_OK : STATUS_PILL_WARN}
        tabs={[
          { id: 'commande', label: isAr ? 'الطلب' : isEn ? 'Order' : 'Commande' },
          { id: 'lignes', label: isAr ? 'البنود' : isEn ? 'Items' : 'Articles' },
          { id: 'reception', label: isAr ? 'الاستلام' : isEn ? 'Receipt' : 'Réception' },
        ]}
        activeTab={drawerTab}
        onTabChange={(tab) => setDrawerTab(tab as DrawerTab)}
        onClose={() => setInspectingDoc(null)}
        onSelectItem={(doc) => setInspectingDoc(doc)}
        renderBody={(doc, tab) => {
          if (tab === 'lignes') {
            return (
              <div className="space-y-4">
                <InspectorSection index={0} title={`Articles (${doc.items.length})`}>
                  <InspectorCard>
                    {doc.items.map((it, idx) => (
                      <InspectorListItem
                        key={it.id}
                        title={it.description}
                        subtitle={`${it.orderedQty} ${it.unit} × ${formatMoney(it.unitCostHt, businessCurrency)}`}
                        metaRight={formatMoney(it.totalHt, businessCurrency)}
                        isLast={idx === doc.items.length - 1}
                      />
                    ))}
                  </InspectorCard>
                </InspectorSection>
              </div>
            );
          }

          if (tab === 'reception') {
            return (
              <div className="space-y-4">
                <InspectorSection index={0} title="Logistique & Quai">
                  <InspectorCard>
                    <InspectorKeyValue label="Dépôt cible" value={doc.depotName || 'Dépôt Central'} />
                    <InspectorKeyValue label="Date commande" value={doc.orderDate} mono />
                    <InspectorKeyValue
                      label="Livraison prévue"
                      value={doc.deliveryExpectedDate || 'Sous 48h'}
                      mono
                      isLast
                    />
                  </InspectorCard>
                </InspectorSection>
                {canReceiveStock && doc.type === 'po' && doc.status === 'Ordered' && (
                  <InspectorWideButton
                    label={t('trading_purchases_receive_stock', 'Réceptionner à quai')}
                    icon={<CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />}
                    tone="accent"
                    onClick={() => receivePurchaseDoc(doc.id)}
                  />
                )}
                {canMutatePurchases && doc.type === 'facture_fournisseur' && doc.status !== 'Paid' && doc.status !== 'Canceled' && (
                  <InspectorWideButton
                    label={isAr ? 'تسديد فاتورة المورد' : isEn ? 'Pay Supplier Bill' : 'Régler Facture Fournisseur'}
                    icon={<Wallet size={16} strokeWidth={2} aria-hidden="true" />}
                    tone="accent"
                    onClick={() => {
                      setInspectingDoc(null);
                      setBillSettleDate(new Date().toISOString().split('T')[0]);
                      setBillSettleRef('');
                      setSettlingBillDoc(doc);
                    }}
                  />
                )}
              </div>
            );
          }

          return (
            <div className="space-y-4">
              <InspectorQuickActions
                actions={[
                  {
                    id: 'print',
                    label: t('action_print', 'Imprimer'),
                    icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => setPrintDoc(commercialDocFromPurchase(doc)),
                  },
                  ...(canReceiveStock && doc.type === 'po' && doc.status === 'Ordered'
                    ? [
                        {
                          id: 'receive',
                          label: t('trading_purchases_receive_stock', 'Réceptionner'),
                          icon: <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />,
                          primary: true,
                          onClick: () => receivePurchaseDoc(doc.id),
                        },
                      ]
                    : []),
                  ...(canMutatePurchases && doc.type === 'facture_fournisseur' && doc.status !== 'Paid' && doc.status !== 'Canceled'
                    ? [
                        {
                          id: 'pay_bill',
                          label: isAr ? 'تسديد' : isEn ? 'Pay' : 'Régler',
                          icon: <Wallet size={16} strokeWidth={2} aria-hidden="true" />,
                          primary: true,
                          onClick: () => {
                            setInspectingDoc(null);
                            setBillSettleDate(new Date().toISOString().split('T')[0]);
                            setBillSettleRef('');
                            setSettlingBillDoc(doc);
                          },
                        },
                      ]
                    : []),
                ]}
              />
              <InspectorSection index={0} title="Synthèse Achat">
                <InspectorBigStat
                  value={formatMoney(doc.totalTtc, businessCurrency)}
                  tone="accent"
                  caption={`Total TTC · ${doc.supplierName}`}
                />
                <InspectorCard>
                  <InspectorKeyValue label="Fournisseur" value={doc.supplierName} />
                  <InspectorKeyValue label="Dépôt cible" value={doc.depotName || 'Dépôt Central'} />
                  <InspectorKeyValue label="Total HT" value={formatMoney(doc.totalHt, businessCurrency)} mono />
                  <InspectorKeyValue label="TVA" value={formatMoney(doc.totalTva, businessCurrency)} mono isLast />
                </InspectorCard>
              </InspectorSection>
            </div>
          );
        }}
      />

      <KineticModalShell
        isOpen={canMutatePurchases && isPoModalOpen}
        onClose={() => setIsPoModalOpen(false)}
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
              <h2 className="t-card font-semibold text-[var(--ink)] flex items-center gap-2">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Truck size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                <span>
                  {purchaseDocType === 'facture_fournisseur'
                    ? isAr
                      ? 'فاتورة مورد جديدة'
                      : isEn
                      ? 'New Supplier Invoice'
                      : 'Nouvelle Facture Fournisseur (FF)'
                    : isAr
                    ? 'طلب شراء مورد جديد (PO)'
                    : isEn
                    ? 'New Supplier Purchase Order (PO)'
                    : "Nouvelle Commande d'Achat Fournisseur (PO)"}
                </span>
              </h2>
              <button
                type="button"
                onClick={() => setIsPoModalOpen(false)}
                aria-label="Fermer"
                data-sq="ctl-sm"
                data-sq-border="none"
                className="p-1 text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            <form id="trading-po-form" onSubmit={handleCreatePo} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4 t-cap">
              <LabelSelect
                label={isAr ? 'نوع المستند *' : isEn ? 'Document Type *' : 'Type de pièce *'}
                value={purchaseDocType}
                onChange={(val) => setPurchaseDocType(val as 'po' | 'facture_fournisseur')}
                options={[
                  ...(effectiveTradingRole !== 'comptable_daf'
                    ? [{ value: 'po', label: isAr ? 'طلب شراء (PO)' : isEn ? 'Purchase Order (PO)' : "Bon de Commande Achat (PO)" }]
                    : []),
                  { value: 'facture_fournisseur', label: isAr ? 'فاتورة مورد (FF)' : isEn ? 'Supplier Bill (FF)' : 'Facture Fournisseur (FF)' },
                ]}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelSelect
                  label="Fournisseur *"
                  value={supplierId}
                  onChange={setSupplierId}
                  options={b2bSuppliers.map((s) => ({ value: s.id, label: s.supplierName }))}
                />
                <LabelSelect
                  label="Dépôt de Destination *"
                  value={depotId}
                  onChange={setDepotId}
                  options={warehouses.map((w) => ({ value: w.id, label: `${w.code} — ${w.name}` }))}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelInput
                  type="date"
                  label="Date de Livraison Souhaitée"
                  value={deliveryExpectedDate}
                  onChange={setDeliveryExpectedDate}
                />
                <LabelInput
                  label="Observations / Mention Bon de Pesée"
                  placeholder="Ex: Livraison par semi-remorque citerne..."
                  value={poNotes}
                  onChange={setPoNotes}
                />
              </div>
              <div className="space-y-2 pt-3 border-t border-[var(--atr-divider)]">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-[var(--atr-ink-2)]">Articles ({poItems.length}) :</label>
                  <button
                    type="button"
                    onClick={() => {
                      const fallbackProd = products[0];
                      const cost = fallbackProd?.cost?.amount || 1000;
                      setPoItems((prev) => [
                        ...prev,
                        {
                          id: `po_it_${Date.now()}_${prev.length + 1}`,
                          productId: fallbackProd?.id || '',
                          description: fallbackProd?.name || '',
                          orderedQty: 1,
                          receivedQty: 0,
                          unit: fallbackProd?.unit || 'pcs',
                          unitCostHt: cost,
                          tvaPercent: defaultTva,
                          totalHt: cost,
                        },
                      ]);
                    }}
                    data-sq="ctl-sm"
                    data-sq-border="none"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 t-small font-medium bg-[var(--pri)]/10 text-[var(--brand-text)] hover:bg-[var(--pri)]/20 cursor-pointer"
                  >
                    <Plus size={14} strokeWidth={2} aria-hidden="true" />
                    <span>{isAr ? 'إضافة سطر' : isEn ? 'Add Line' : 'Ajouter ligne'}</span>
                  </button>
                </div>
                {poItems.map((it, idx) => (
                  <div key={it.id || idx} className="grid grid-cols-12 gap-2 items-end">
                    <div className="col-span-12 sm:col-span-6">
                      <LabelSelect
                        label="Article"
                        value={it.productId}
                        onChange={(prodId) => {
                          const prod = products.find((p) => p.id === prodId);
                          if (!prod) return;
                          const unitCost = prod.cost?.amount || 1000;
                          setPoItems((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? {
                                    ...row,
                                    productId: prod.id,
                                    description: prod.name,
                                    unit: prod.unit || 'pcs',
                                    unitCostHt: unitCost,
                                    tvaPercent: taxContext.isZeroTva ? 0 : prod.taxRate ?? defaultTva,
                                    totalHt: unitCost * (row.orderedQty || 1),
                                  }
                                : row
                            )
                          );
                        }}
                        options={products.map((p) => ({
                          value: p.id,
                          label: `${p.name} (${formatMoney(p.cost?.amount || 1000, businessCurrency)})`,
                        }))}
                      />
                    </div>
                    <div className="col-span-5 sm:col-span-2">
                      <LabelInput
                        type="number"
                        min={1}
                        label="Qté"
                        value={it.orderedQty}
                        onChange={(val) => {
                          const q = Math.max(0, parseFloat(val) || 0);
                          setPoItems((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, orderedQty: q, totalHt: q * row.unitCostHt } : row
                            )
                          );
                        }}
                      />
                    </div>
                    <div className="col-span-5 sm:col-span-3">
                      <LabelInput
                        type="number"
                        min={0}
                        step="0.01"
                        label={`P.U. (${businessCurrency})`}
                        value={it.unitCostHt}
                        onChange={(val) => {
                          const c = Math.max(0, parseFloat(val) || 0);
                          setPoItems((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, unitCostHt: c, totalHt: (row.orderedQty || 0) * c } : row
                            )
                          );
                        }}
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-1 flex justify-center pb-1">
                      <button
                        type="button"
                        disabled={poItems.length <= 1}
                        onClick={() => setPoItems((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label="Supprimer ligne"
                        className="p-1.5 text-[var(--muted)] hover:text-rose-600 disabled:opacity-40 cursor-pointer"
                      >
                        <Trash2 size={15} strokeWidth={2} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </form>
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
              <div className="t-cap tabular-nums">
                <span className="text-[var(--muted)] block">Total HT</span>
                <span className="t-label font-semibold text-[var(--ink)]">
                  {formatMoney(poItems.reduce((sum, it) => sum + (it.totalHt || 0), 0), businessCurrency)}
                </span>
              </div>
              <div className="flex items-center gap-2 ms-auto">
                <AtriumButton type="button" variant="ghost" size="sm" onClick={() => setIsPoModalOpen(false)}>
                  Annuler
                </AtriumButton>
                <AtriumButton variant="primary" size="sm" type="submit" form="trading-po-form">
                  {purchaseDocType === 'facture_fournisseur'
                    ? isAr
                      ? 'حفظ فاتورة المورد'
                      : isEn
                      ? 'Save Bill (FF)'
                      : 'Enregistrer Facture (FF)'
                    : 'Valider la Commande (PO)'}
                </AtriumButton>
              </div>
            </div>
        </div>
      </KineticModalShell>

      <KineticModalShell
        isOpen={canMutatePurchases && Boolean(settlingBillDoc)}
        onClose={() => setSettlingBillDoc(null)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
      >
        {settlingBillDoc && (
          <div dir={isRtl ? 'rtl' : 'ltr'} data-sq="panel" data-sq-border="solid" className="relative w-full bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] flex flex-col max-h-[92dvh] overflow-hidden">
            <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
              <h2 className="t-card font-semibold text-[var(--ink)] flex items-center gap-2">
                <Wallet size={20} strokeWidth={1.8} className="text-emerald-600" aria-hidden="true" />
                <span>{isAr ? 'تسديد فاتورة المورد' : isEn ? 'Pay Supplier Bill' : 'Régler Facture Fournisseur'}</span>
              </h2>
              <button type="button" onClick={() => setSettlingBillDoc(null)} aria-label="Fermer" className="p-1 text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer">
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            <form id="trading-bill-settle-form" onSubmit={handleSettleSupplierBill} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4 t-cap">
              <div className="pb-3 border-b border-[var(--atr-divider)] space-y-1 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-[var(--muted)]">Pièce :</span>
                  <span className="font-semibold text-[var(--ink)]">{settlingBillDoc.docNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--muted)]">Fournisseur :</span>
                  <span className="text-[var(--ink)]">{settlingBillDoc.supplierName}</span>
                </div>
              </div>
              <LabelSelect
                label="Mode de règlement *"
                value={billSettleMethod}
                onChange={setBillSettleMethod}
                options={[
                  { value: 'Virement bancaire', label: 'Virement bancaire' },
                  { value: 'Chèque barré', label: 'Chèque barré' },
                  { value: 'Espèces', label: 'Espèces caisse' },
                ]}
              />
              <LabelInput label="Référence / N° Chèque" value={billSettleRef} onChange={setBillSettleRef} placeholder="Ex: VIR-FOURN-04" />
              <LabelInput type="date" label="Date de règlement *" value={billSettleDate} onChange={setBillSettleDate} required />
            </form>
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
              <div className="t-cap tabular-nums">
                <span className="text-[var(--muted)] block">Total TTC</span>
                <span className="t-label font-semibold text-emerald-600 dark:text-emerald-400">
                  {formatMoney(settlingBillDoc.totalTtc, businessCurrency)}
                </span>
              </div>
              <div className="flex items-center gap-2 ms-auto">
                <AtriumButton type="button" variant="ghost" size="sm" onClick={() => setSettlingBillDoc(null)}>
                  Annuler
                </AtriumButton>
                <AtriumButton type="submit" form="trading-bill-settle-form" variant="primary" size="sm">
                  {isAr ? 'تأكيد التسديد' : isEn ? 'Confirm Payment' : 'Confirmer le Paiement'}
                </AtriumButton>
              </div>
            </div>
          </div>
        )}
      </KineticModalShell>

      <CommercialDocPrintModal isOpen={!!printDoc} onClose={() => setPrintDoc(null)} document={printDoc} />
    </div>
  );
};
