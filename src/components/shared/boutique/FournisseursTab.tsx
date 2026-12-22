import React, { useMemo, useRef, useState } from 'react';
import {
  Truck,
  Plus,
  PackageCheck,
  Building2,
  AlertTriangle,
  FileText,
} from 'lucide-react';
import {
  selectCurrentBranchFromState,
  selectCurrentProductsFromState,
  selectCurrentPurchaseDocsFromState,
  selectCurrentWarehousesFromState,
  shallowEqualObjects,
  showToast,
  useAtriumActions,
  useAtriumSelector,
  useDashboardShellState,
} from '../../../services/store';
import type {
  B2bSupplier,
  PurchaseDocument,
  SupportedLanguage,
} from '../../../types/index';
import { formatMoney } from '../../../utils/rules';
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import { AtriumButton } from '../../ui/AtriumButton';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { useTabTransition } from '../../../hooks/useTabTransition';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { B2bEntityModal } from '../../screens/trading/B2bEntityModal';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import {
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
  InspectorListItem,
  KineticRowData,
  buildBranchesByIdMap,
  resolveRecordBranch,
} from '../../ui/kinetic';
import { BoutiqueModalFrame } from './BoutiqueModals';
import type { BoutiqueStrings } from './boutiqueI18n';

export interface FournisseursTabProps {
  canManageSuppliers: boolean;
  language: SupportedLanguage;
  strings: BoutiqueStrings;
}

export const FournisseursTab: React.FC<FournisseursTabProps> = ({
  canManageSuppliers,
  language,
  strings,
}) => {
  const isAr = language === 'ar';
  const isEn = language === 'en';

  const {
    accountId,
    businessId,
    branchId,
    branchName,
    currentBranch,
    branches,
    products,
    b2bSuppliers,
    purchaseDocs,
    warehouses,
  } = useAtriumSelector(
    (s) => {
      const br = selectCurrentBranchFromState(s);
      return {
        accountId: s.account?.id || '',
        businessId: s.currentBusinessId || '',
        branchId: br.id,
        branchName: br.name,
        currentBranch: br,
        branches: s.branches,
        products: selectCurrentProductsFromState(s),
        b2bSuppliers: s.b2bSuppliers || [],
        purchaseDocs: selectCurrentPurchaseDocsFromState(s),
        warehouses: selectCurrentWarehousesFromState(s),
      };
    },
    shallowEqualObjects
  );

  const businessCurrency = useBusinessCurrency();

  const {
    createPurchaseDoc,
    receivePurchaseDoc,
    createPurchaseOrdersFromReorderSuggestions,
    allocateDocumentNumber,
  } = useAtriumActions();
  const { isSyncing, networkMode, isSyncTimeout, lastSyncedAt, retryCloudSync } =
    useDashboardShellState();

  const [subMode, setSubMode] = useState<'orders' | 'suppliers'>('orders');
  const subModeTransition = useTabTransition(subMode, { kind: 'bead' });
  const displaySubMode = subModeTransition.settledTab;
  const [searchQuery, setSearchQuery] = useState('');
  const [poStatusFilter, setPoStatusFilter] = useState<'all' | 'Ordered' | 'Received'>('all');
  const [supplierTermsFilter, setSupplierTermsFilter] = useState<'all' | 'cash' | 'credit'>('all');
  const [poSupplierFilter, setPoSupplierFilter] = useState<string>('All');
  const [depotFilter, setDepotFilter] = useState<string>('All');
  const [cityFilter, setCityFilter] = useState<string>('All');
  const [sectorFilter, setSectorFilter] = useState<string>('All');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');

  const [isSupplierModalOpen, setIsSupplierModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<B2bSupplier | null>(null);

  const [isNewPoOpen, setIsNewPoOpen] = useState(false);
  const [poSupplierId, setPoSupplierId] = useState('');
  const [poProductId, setPoProductId] = useState('');
  const [poQty, setPoQty] = useState('12');
  const [poUnitCost, setPoUnitCost] = useState('');

  const [inspectingPo, setInspectingPo] = useState<PurchaseDocument | null>(null);

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const lowStockProducts = useMemo(
    () => products.filter((p) => p.stockQuantity <= (p.reorderLevel || 5)),
    [products]
  );

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return purchaseDocs.filter((d) => {
      if (poStatusFilter !== 'all' && d.status !== poStatusFilter) return false;
      if (poSupplierFilter !== 'All' && d.supplierName !== poSupplierFilter) return false;
      if (depotFilter !== 'All' && (d.depotName || 'Dépôt') !== depotFilter) return false;
      if (branchFilter !== 'All') {
        const b = resolveRecordBranch(d, branchesById, currentBranch, language).name;
        if (b !== branchFilter) return false;
      }
      if (!q) return true;
      return (
        d.docNumber.toLowerCase().includes(q) ||
        d.supplierName.toLowerCase().includes(q) ||
        d.status.toLowerCase().includes(q)
      );
    });
  }, [purchaseDocs, poStatusFilter, poSupplierFilter, depotFilter, branchFilter, searchQuery, branchesById, currentBranch, language]);

  const filteredSuppliers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return b2bSuppliers.filter((s) => {
      if (supplierTermsFilter === 'cash' && (s.paymentTermsDays || 0) > 0) return false;
      if (supplierTermsFilter === 'credit' && (s.paymentTermsDays || 0) === 0) return false;
      if (cityFilter !== 'All' && (s.city || '') !== cityFilter) return false;
      if (sectorFilter !== 'All' && (s.sector || '') !== sectorFilter) return false;
      if (branchFilter !== 'All') {
        const b = resolveRecordBranch(s, branchesById, currentBranch, language).name;
        if (b !== branchFilter) return false;
      }
      if (!q) return true;
      return (
        s.supplierName.toLowerCase().includes(q) ||
        (s.sector && s.sector.toLowerCase().includes(q)) ||
        (s.city && s.city.toLowerCase().includes(q))
      );
    });
  }, [b2bSuppliers, supplierTermsFilter, cityFilter, sectorFilter, branchFilter, searchQuery, branchesById, currentBranch, language]);

  const filterSections: KineticFilterSection[] = useMemo(() => {
    const branchCounts = new Map<string, number>();
    const listForBranch = displaySubMode === 'orders' ? purchaseDocs : b2bSuppliers;
    listForBranch.forEach((rec) => {
      const b = resolveRecordBranch(rec, branchesById, currentBranch, language).name;
      branchCounts.set(b, (branchCounts.get(b) || 0) + 1);
    });

    const sections: KineticFilterSection[] = [];
    if (displaySubMode === 'orders') {
      const supCounts = new Map<string, number>();
      const depCounts = new Map<string, number>();
      purchaseDocs.forEach((d) => {
        if (d.supplierName) supCounts.set(d.supplierName, (supCounts.get(d.supplierName) || 0) + 1);
        const dep = d.depotName || 'Dépôt';
        depCounts.set(dep, (depCounts.get(dep) || 0) + 1);
      });
      if (supCounts.size > 0) {
        sections.push({
          id: 'supplier',
          label: strings.tabSuppliers,
          value: poSupplierFilter,
          onChange: setPoSupplierFilter,
          resetValue: 'All',
          kind: 'tiles',
          columns: 2,
          options: [
            { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: purchaseDocs.length },
            ...Array.from(supCounts.entries()).map(([n, c]) => ({ value: n, label: n, count: c })),
          ],
        });
      }
      if (depCounts.size > 0) {
        sections.push({
          id: 'depot',
          label: isAr ? 'المستودع' : isEn ? 'Depot' : 'Dépôt',
          value: depotFilter,
          onChange: setDepotFilter,
          resetValue: 'All',
          kind: 'tiles',
          columns: 2,
          options: [
            { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: purchaseDocs.length },
            ...Array.from(depCounts.entries()).map(([n, c]) => ({ value: n, label: n, count: c })),
          ],
        });
      }
    } else {
      const cityCounts = new Map<string, number>();
      const sectorCounts = new Map<string, number>();
      b2bSuppliers.forEach((s) => {
        if (s.city) cityCounts.set(s.city, (cityCounts.get(s.city) || 0) + 1);
        if (s.sector) sectorCounts.set(s.sector, (sectorCounts.get(s.sector) || 0) + 1);
      });
      if (cityCounts.size > 0) {
        sections.push({
          id: 'city',
          label: isAr ? 'الولاية' : isEn ? 'City' : 'Wilaya / Ville',
          value: cityFilter,
          onChange: setCityFilter,
          resetValue: 'All',
          kind: 'tiles',
          columns: 2,
          options: [
            { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: b2bSuppliers.length },
            ...Array.from(cityCounts.entries()).map(([c, n]) => ({ value: c, label: c, count: n })),
          ],
        });
      }
      if (sectorCounts.size > 0) {
        sections.push({
          id: 'sector',
          label: isAr ? 'القطاع' : isEn ? 'Sector' : 'Secteur',
          value: sectorFilter,
          onChange: setSectorFilter,
          resetValue: 'All',
          kind: 'tiles',
          columns: 2,
          options: [
            { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: b2bSuppliers.length },
            ...Array.from(sectorCounts.entries()).map(([s, n]) => ({ value: s, label: s, count: n })),
          ],
        });
      }
    }
    if (branchCounts.size > 0) {
      sections.push({
        id: 'branch',
        label: strings.branchFilterLabel,
        value: branchFilter,
        onChange: setBranchFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'All', label: strings.allBranches, count: listForBranch.length },
          ...Array.from(branchCounts.entries()).map(([n, c]) => ({ value: n, label: n, count: c })),
        ],
      });
    }
    return sections;
  }, [displaySubMode, purchaseDocs, b2bSuppliers, poSupplierFilter, depotFilter, cityFilter, sectorFilter, branchFilter, branchesById, currentBranch, language, strings, isAr, isEn]);

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (branchFilter !== 'All') {
      chips.push({ key: 'branch', label: `${strings.branchFilterLabel}: ${branchFilter}`, onRemove: () => setBranchFilter('All') });
    }
    if (displaySubMode === 'orders') {
      if (poSupplierFilter !== 'All') {
        chips.push({ key: 'sup', label: poSupplierFilter, onRemove: () => setPoSupplierFilter('All') });
      }
      if (depotFilter !== 'All') {
        chips.push({ key: 'dep', label: depotFilter, onRemove: () => setDepotFilter('All') });
      }
    } else {
      if (cityFilter !== 'All') {
        chips.push({ key: 'city', label: cityFilter, onRemove: () => setCityFilter('All') });
      }
      if (sectorFilter !== 'All') {
        chips.push({ key: 'sector', label: sectorFilter, onRemove: () => setSectorFilter('All') });
      }
    }
    return chips;
  }, [displaySubMode, branchFilter, poSupplierFilter, depotFilter, cityFilter, sectorFilter, strings.branchFilterLabel]);

  const openPoCount = useMemo(
    () => purchaseDocs.filter((d) => d.type === 'po' && d.status !== 'Received' && d.status !== 'Canceled').length,
    [purchaseDocs]
  );

  const totalOpenAmount = useMemo(
    () =>
      purchaseDocs
        .filter((d) => d.type === 'po' && d.status !== 'Received' && d.status !== 'Canceled')
        .reduce((s, d) => s + (d.totalTtc || 0), 0),
    [purchaseDocs]
  );

  const handleGenerateReorderPos = () => {
    if (!canManageSuppliers) return;
    const created = createPurchaseOrdersFromReorderSuggestions();
    if (created.length === 0) {
      if (lowStockProducts.length === 0) {
        showToast({
          type: 'info',
          title: strings.tabSuppliers,
          message: isAr
            ? 'كل المخزون فوق حد التنبيه'
            : isEn
            ? 'All SKUs are above reorder level'
            : 'Aucun article sous le seuil d’alerte',
        });
        return;
      }
      const sup = b2bSuppliers[0];
      const items = lowStockProducts.map((p) => {
        const orderQty = Math.max(5, (p.reorderLevel || 5) * 2 - p.stockQuantity);
        const cost = Number(p.costPrice ?? p.cost?.amount ?? Math.round(p.price.amount * 0.6));
        return {
          id: `poi_${p.id}_${Date.now()}`,
          productId: p.id,
          description: p.name,
          orderedQty: orderQty,
          receivedQty: 0,
          unit: p.unit || 'u',
          unitCostHt: cost,
          tvaPercent: p.taxRate ?? 19,
          totalHt: cost * orderQty,
        };
      });
      const totalHt = items.reduce((s, i) => s + i.totalHt, 0);
      const totalTva = Math.round(totalHt * 0.19);
      const todayIso = new Date().toISOString().slice(0, 10);
      const poNumber = allocateDocumentNumber('commande', todayIso, 'BC').formattedNumber;
      createPurchaseDoc({
        accountId,
        businessId,
        branchId,
        tenantId: accountId,
        facilityId: branchId,
        type: 'po',
        docNumber: poNumber,
        supplierId: sup?.id || 'sup_default',
        supplierName: sup?.supplierName || 'Fournisseur Principal',
        depotId: warehouses[0]?.id || '',
        depotName: warehouses[0]?.name || 'Dépôt',
        orderDate: todayIso,
        status: 'Ordered',
        items,
        totalHt,
        totalTva,
        totalTtc: totalHt + totalTva,
        currency: businessCurrency,
        notes: 'Réapprovisionnement automatique seuil faible',
      });
    }
  };

  const handleCreateCustomPo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageSuppliers) return;
    const prod = products.find((p) => p.id === (poProductId || products[0]?.id));
    const sup = b2bSuppliers.find((s) => s.id === (poSupplierId || b2bSuppliers[0]?.id));
    const qty = Math.max(1, parseInt(poQty, 10) || 1);
    if (!prod) return;
    const cost =
      poUnitCost.trim() !== ''
        ? Math.max(0, Number(poUnitCost) || 0)
        : Number(prod.costPrice ?? prod.cost?.amount ?? Math.round(prod.price.amount * 0.6));
    const totalHt = cost * qty;
    const tva = Math.round((totalHt * (prod.taxRate ?? 19)) / 100);
    const todayIso = new Date().toISOString().slice(0, 10);
    const poNumber = allocateDocumentNumber('commande', todayIso, 'BC').formattedNumber;
    createPurchaseDoc({
      accountId,
      businessId,
      branchId,
      tenantId: accountId,
      facilityId: branchId,
      type: 'po',
      docNumber: poNumber,
      supplierId: sup?.id || 'sup_default',
      supplierName: sup?.supplierName || 'Fournisseur Direct',
      depotId: warehouses[0]?.id || '',
      depotName: warehouses[0]?.name || 'Dépôt',
      orderDate: todayIso,
      status: 'Ordered',
      items: [
        {
          id: `poi_${Date.now()}`,
          productId: prod.id,
          description: prod.name,
          orderedQty: qty,
          receivedQty: 0,
          unit: prod.unit || 'u',
          unitCostHt: cost,
          tvaPercent: prod.taxRate ?? 19,
          totalHt,
        },
      ],
      totalHt,
      totalTva: tva,
      totalTtc: totalHt + tva,
      currency: businessCurrency,
    });
    setIsNewPoOpen(false);
  };

  const poColumns: ColumnDefinition<PurchaseDocument>[] = useMemo(
    () => [
      {
        key: 'docNumber',
        header: isAr ? 'الرقم' : isEn ? 'Document' : 'Document',
        renderCell: (d) => (
          <div>
            <div className="font-mono font-semibold text-[13px] text-[var(--text-1)]">
              {d.docNumber}
            </div>
            <div className="text-[12px] text-[var(--text-2)]">{d.orderDate}</div>
          </div>
        ),
      },
      {
        key: 'supplier',
        header: strings.tabSuppliers,
        renderCell: (d) => (
          <span className="font-medium text-[13px] text-[var(--text-1)]">{d.supplierName}</span>
        ),
      },
      {
        key: 'status',
        header: isAr ? 'الحالة' : isEn ? 'Status' : 'Statut',
        renderCell: (d) => (
          <span
            className={`inline-flex items-center h-[22px] px-2 rounded-[6px] text-[12px] font-semibold ${
              d.status === 'Received'
                ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
                : 'bg-[var(--wbg)] text-[var(--atr-warn)] dark:text-[#F0C25A]'
            }`}
          >
            {d.status}
          </span>
        ),
      },
      {
        key: 'total',
        header: isAr ? 'المبلغ' : isEn ? 'Total' : 'Total TTC',
        renderCell: (d) => (
          <div className="text-end font-semibold tabular-nums text-[var(--text-1)]">
            {formatMoney(d.totalTtc, businessCurrency)}
          </div>
        ),
      },
    ],
    [isAr, isEn, strings.tabSuppliers, businessCurrency]
  );

  const supColumns: ColumnDefinition<B2bSupplier>[] = useMemo(
    () => [
      {
        key: 'name',
        header: strings.tabSuppliers,
        renderCell: (s) => (
          <div>
            <div className="font-semibold text-[13.5px] text-[var(--text-1)]">
              {s.supplierName}
            </div>
            <div className="text-[12px] text-[var(--text-2)]">
              {[s.sector, s.city].filter(Boolean).join(' · ')}
            </div>
          </div>
        ),
      },
      {
        key: 'contact',
        header: 'Contact',
        renderCell: (s) => (
          <div className="text-[12.5px] text-[var(--text-2)]">
            <div>{s.phone}</div>
            <div className="truncate max-w-[180px]">{s.email}</div>
          </div>
        ),
      },
      {
        key: 'terms',
        header: isAr ? 'شروط الدفع' : isEn ? 'Terms' : 'Délai',
        renderCell: (s) => (
          <div className="text-end text-[12.5px] font-mono tabular-nums text-[var(--text-1)]">
            {s.paymentTermsDays}j
          </div>
        ),
      },
    ],
    [isAr, isEn, strings.tabSuppliers]
  );

  return (
    <div className="flex flex-col gap-4">
      <BeadTabs
        value={subMode}
        onValueChange={(v) => setSubMode(v as 'orders' | 'suppliers')}
        onTransitionSettle={subModeTransition.notifySettled}
        aria-label={strings.tabSuppliers}
        options={[
          {
            value: 'orders',
            icon: <FileText size={16} strokeWidth={2} aria-hidden="true" />,
            label: strings.poTabTitle,
            count: purchaseDocs.length,
          },
          {
            value: 'suppliers',
            icon: <Building2 size={16} strokeWidth={2} aria-hidden="true" />,
            label: strings.suppliersTabTitle,
            count: b2bSuppliers.length,
          },
        ]}
      />

      <TabTransitionPanel
        isSwitching={subModeTransition.isSwitching}
        revealKey={subModeTransition.revealKey}
        className="space-y-6"
        skeleton={
          <VerticalTabSkeleton
            preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'}
          />
        }
      >
      <ScreenKpiBanner
        heading={strings.tabSuppliers}
        language={language}
        primaryCard={{
          label: strings.tabSuppliers,
          badgeText: 'PART',
          count: b2bSuppliers.length,
          tone: 'emerald',
          isActive: subMode === 'suppliers',
          onToggle: () => setSubMode('suppliers'),
        }}
        secondaryCard={{
          label: strings.reorderSectionTitle,
          badgeText: 'PO',
          count: lowStockProducts.length,
          tone: 'terracotta',
          isActive: subMode === 'orders',
          onToggle: () => setSubMode('orders'),
        }}
        darkCard={{
          label: isAr ? 'طلبات قيد الاستلام' : isEn ? 'Open Purchase Orders' : 'Commandes en cours',
          badgeCount: openPoCount,
          badgeSuffix: ' PO',
          valueCount: Math.round(totalOpenAmount),
          valueSuffix: ` ${businessCurrency}`,
          caption: isAr ? 'إجمالي المشتريات المعلقة' : isEn ? 'Pending replenishment value' : 'Encours réassort fournisseurs',
        }}
      />

      {lowStockProducts.length > 0 && canManageSuppliers && (
        <div
          data-sq="card"
          data-sq-border="solid"
          className="p-3.5 rounded-[16px] bg-[var(--card)] border border-[var(--line)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-[11px] bg-[var(--wbg)] text-[var(--atr-warn)] dark:text-[#F0C25A] grid place-items-center shrink-0">
              <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <strong className="block text-[14px] font-semibold text-[var(--text-1)]">
                {lowStockProducts.length} {strings.reorderSectionTitle}
              </strong>
              <small className="block text-[12px] text-[var(--text-2)] truncate">
                {lowStockProducts
                  .slice(0, 4)
                  .map((p) => `${p.name} (${p.stockQuantity})`)
                  .join(' · ')}
              </small>
            </div>
          </div>

          <AtriumButton
            variant="primary"
            size="sm"
            icon={<Truck size={16} strokeWidth={2} aria-hidden="true" />}
            onClick={handleGenerateReorderPos}
          >
            {strings.generateReorderPos}
          </AtriumButton>
        </div>
      )}

      <ScreenPod>
        <ScreenCollectionToolbar
          title={displaySubMode === 'orders' ? strings.poTabTitle : strings.suppliersTabTitle}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={strings.searchPlaceholder}
          statusOptions={
            displaySubMode === 'orders'
              ? [
                  { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous' },
                  { value: 'Ordered', label: isAr ? 'قيد الطلب' : isEn ? 'Ordered' : 'Commandé' },
                  { value: 'Received', label: isAr ? 'مستلم' : isEn ? 'Received' : 'Réceptionné' },
                ]
              : [
                  { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous' },
                  { value: 'cash', label: isAr ? 'فوري' : isEn ? 'Immediate' : 'Comptant' },
                  { value: 'credit', label: isAr ? 'آجل' : isEn ? 'Credit Terms' : 'À terme' },
                ]
          }
          statusValue={displaySubMode === 'orders' ? poStatusFilter : supplierTermsFilter}
          onStatusChange={(v) => {
            if (displaySubMode === 'orders') setPoStatusFilter(v as 'all' | 'Ordered' | 'Received');
            else setSupplierTermsFilter(v as 'all' | 'cash' | 'credit');
          }}
          hasActiveAdvancedFilters={activeChips.length > 0}
          activeFiltersCount={activeChips.length}
          isFilterModalOpen={isFilterModalOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={() => setIsFilterModalOpen((v) => !v)}
          activeChips={activeChips}
          onResetAllFilters={() => {
            setSearchQuery('');
            setPoStatusFilter('all');
            setSupplierTermsFilter('all');
            setPoSupplierFilter('All');
            setDepotFilter('All');
            setCityFilter('All');
            setSectorFilter('All');
            setBranchFilter('All');
          }}
          viewMode={viewMode}
          onViewModeChange={(m) => setViewMode(m === 'grid' ? 'grid' : 'list')}
          extraTrailingControls={
            canManageSuppliers ? (
              displaySubMode === 'orders' ? (
                <button
                  type="button"
                  data-no-liquid="true"
                  data-sq="ctl"
                  data-sq-border="none"
                  onClick={() => {
                    setPoSupplierId(b2bSuppliers[0]?.id || '');
                    setPoProductId(lowStockProducts[0]?.id || products[0]?.id || '');
                    setIsNewPoOpen(true);
                  }}
                  className="w-[var(--btn-h,40px)] h-[var(--btn-h,40px)] bg-[var(--pri)] text-[var(--on-pri)] inline-flex items-center justify-center hover:opacity-90 transition-opacity cursor-pointer shrink-0"
                  title={strings.newPurchaseOrder}
                  aria-label={strings.newPurchaseOrder}
                >
                  <Plus size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  data-no-liquid="true"
                  data-sq="ctl"
                  data-sq-border="none"
                  onClick={() => {
                    setEditingSupplier(null);
                    setIsSupplierModalOpen(true);
                  }}
                  className="w-[var(--btn-h,40px)] h-[var(--btn-h,40px)] bg-[var(--pri)] text-[var(--on-pri)] inline-flex items-center justify-center hover:opacity-90 transition-opacity cursor-pointer shrink-0"
                  title={strings.newSupplier}
                  aria-label={strings.newSupplier}
                >
                  <Plus size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              )
            ) : undefined
          }
        />

        {displaySubMode === 'orders' ? (
          <UniversalDataCollection<PurchaseDocument>
            items={filteredDocs}
            columns={poColumns}
            keyExtractor={(d) => d.id}
            viewMode={viewMode}
            hideToolbar={true}
            totalCount={purchaseDocs.length}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            activeChips={activeChips}
            hasActiveFilters={activeChips.length > 0 || poStatusFilter !== 'all' || searchQuery.trim().length > 0}
            onResetFilters={() => {
              setSearchQuery('');
              setPoStatusFilter('all');
              setPoSupplierFilter('All');
              setDepotFilter('All');
              setBranchFilter('All');
            }}
            isLoading={isSyncing || networkMode === 'force_skeleton'}
            isOffline={networkMode === 'offline'}
            isTimedOut={isSyncTimeout}
            lastSyncedAt={lastSyncedAt}
            onRetrySync={retryCloudSync}
            emptyIcon={<FileText size={20} strokeWidth={1.8} aria-hidden="true" />}
            emptyTitle={strings.emptyPoTitle}
            emptyDescription={strings.emptyPoDesc}
            primaryActionLabel={canManageSuppliers ? strings.newPurchaseOrder : undefined}
            onAddFirstItem={
              canManageSuppliers
                ? () => {
                    setPoSupplierId(b2bSuppliers[0]?.id || '');
                    setPoProductId(lowStockProducts[0]?.id || products[0]?.id || '');
                    setIsNewPoOpen(true);
                  }
                : undefined
            }
            getRowMeta={(d): Partial<KineticRowData> => ({
              id: d.id,
              title: `${d.docNumber} · ${d.supplierName}`,
              subline: `${d.items.length} art. · ${d.orderDate}`,
              categoryLabel: d.depotName || 'PO',
              statusLabel: d.status,
              statusVariant: d.status === 'Received' ? 'active' : 'warning',
              metricPrimary: formatMoney(d.totalTtc, businessCurrency),
              branchName,
            })}
            onItemClick={(d) => setInspectingPo(d)}
          />
        ) : (
          <UniversalDataCollection<B2bSupplier>
            items={filteredSuppliers}
            columns={supColumns}
            keyExtractor={(s) => s.id}
            viewMode={viewMode}
            hideToolbar={true}
            totalCount={b2bSuppliers.length}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            activeChips={activeChips}
            hasActiveFilters={activeChips.length > 0 || supplierTermsFilter !== 'all' || searchQuery.trim().length > 0}
            onResetFilters={() => {
              setSearchQuery('');
              setSupplierTermsFilter('all');
              setCityFilter('All');
              setSectorFilter('All');
              setBranchFilter('All');
            }}
            isLoading={isSyncing || networkMode === 'force_skeleton'}
            isOffline={networkMode === 'offline'}
            isTimedOut={isSyncTimeout}
            lastSyncedAt={lastSyncedAt}
            onRetrySync={retryCloudSync}
            emptyIcon={<Building2 size={20} strokeWidth={1.8} aria-hidden="true" />}
            emptyTitle={strings.emptySuppliersTitle}
            emptyDescription={strings.emptySuppliersDesc}
            primaryActionLabel={canManageSuppliers ? strings.newSupplier : undefined}
            onAddFirstItem={
              canManageSuppliers
                ? () => {
                    setEditingSupplier(null);
                    setIsSupplierModalOpen(true);
                  }
                : undefined
            }
            getRowMeta={(s): Partial<KineticRowData> => ({
              id: s.id,
              title: s.supplierName,
              subline: [s.sector, s.city, s.phone].filter(Boolean).join(' · '),
              categoryLabel: s.sector || 'Fournisseur',
              statusLabel: `${s.paymentTermsDays}j`,
              statusVariant: 'neutral',
              metricPrimary: s.city || 'DZ',
              branchName,
            })}
            onItemClick={(s) => {
              if (canManageSuppliers) {
                setEditingSupplier(s);
                setIsSupplierModalOpen(true);
              }
            }}
          />
        )}
      </ScreenPod>
      </TabTransitionPanel>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={displaySubMode === 'orders' ? filteredDocs.length : filteredSuppliers.length}
        entityPluralLabel={displaySubMode === 'orders' ? strings.poTabTitle : strings.suppliersTabTitle}
        hasActiveFilters={activeChips.length > 0}
        onResetFilters={() => {
          setPoSupplierFilter('All');
          setDepotFilter('All');
          setCityFilter('All');
          setSectorFilter('All');
          setBranchFilter('All');
        }}
        sections={filterSections}
      />

      <KineticSlideOverInspector<PurchaseDocument>
        isOpen={Boolean(inspectingPo)}
        item={inspectingPo}
        allItems={filteredDocs}
        keyExtractor={(d) => d.id}
        language={language}
        title={inspectingPo?.docNumber || ''}
        subtitle={inspectingPo?.supplierName || ''}
        statusLabel={inspectingPo?.status}
        onSelectItem={(next) => setInspectingPo(next)}
        onClose={() => setInspectingPo(null)}
        renderBody={(po) => (
          <div className="flex flex-col gap-4">
            {canManageSuppliers && po.type === 'po' && po.status !== 'Received' && (
              <InspectorQuickActions
                actions={[
                  {
                    id: 'receive',
                    label: strings.receiveBr,
                    icon: <PackageCheck size={16} strokeWidth={2} aria-hidden="true" />,
                    primary: true,
                    onClick: () => {
                      receivePurchaseDoc(po.id);
                      setInspectingPo(null);
                    },
                  },
                ]}
              />
            )}

            <InspectorCard>
              <InspectorKeyValue label="Fournisseur" value={po.supplierName} />
              <InspectorKeyValue label="Date" value={po.orderDate} />
              <InspectorKeyValue label="Total TTC" value={formatMoney(po.totalTtc, businessCurrency)} isLast />
            </InspectorCard>

            <InspectorSection title="Articles commandés">
              {po.items.map((it) => (
                <InspectorListItem
                  key={it.id}
                  title={it.description}
                  subtitle={`${it.orderedQty} ${it.unit} × ${formatMoney(it.unitCostHt, businessCurrency)}`}
                />
              ))}
            </InspectorSection>
          </div>
        )}
      />

      {canManageSuppliers && (
        <BoutiqueModalFrame
          isOpen={isNewPoOpen}
          onClose={() => setIsNewPoOpen(false)}
          title={strings.newPurchaseOrder}
          maxWidthClass="max-w-lg"
        >
          <form onSubmit={handleCreateCustomPo} className="flex flex-col gap-3">
            <LabelSelect
              label={strings.tabSuppliers}
              value={poSupplierId || b2bSuppliers[0]?.id || ''}
              onChange={setPoSupplierId}
              options={
                b2bSuppliers.length > 0
                  ? b2bSuppliers.map((s) => ({ value: s.id, label: s.supplierName }))
                  : [{ value: 'sup_default', label: 'Fournisseur Direct' }]
              }
            />
            <LabelSelect
              label={strings.tabCatalogue}
              value={poProductId || products[0]?.id || ''}
              onChange={setPoProductId}
              options={products.map((p) => ({
                value: p.id,
                label: `${p.name} (stock: ${p.stockQuantity})`,
              }))}
            />
            <div className="grid grid-cols-2 gap-3">
              <LabelInput
                label={strings.actQuantity}
                type="number"
                value={poQty}
                onChange={setPoQty}
                required
              />
              <LabelInput
                label={isAr ? `سعر الشراء (${businessCurrency})` : isEn ? `Unit Cost (${businessCurrency})` : `Coût unitaire (${businessCurrency})`}
                type="number"
                value={poUnitCost}
                onChange={setPoUnitCost}
                placeholder="Auto"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <AtriumButton variant="secondary" size="sm" onClick={() => setIsNewPoOpen(false)}>
                {strings.close}
              </AtriumButton>
              <AtriumButton variant="primary" size="sm" type="submit">
                {strings.newPurchaseOrder}
              </AtriumButton>
            </div>
          </form>
        </BoutiqueModalFrame>
      )}

      {canManageSuppliers && (
        <B2bEntityModal
          isOpen={isSupplierModalOpen}
          onClose={() => {
            setIsSupplierModalOpen(false);
            setEditingSupplier(null);
          }}
          entityType="supplier"
          editingEntity={editingSupplier}
        />
      )}
    </div>
  );
};
