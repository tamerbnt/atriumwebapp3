import React, { useCallback, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Barcode,
  Boxes,
  Layers,
  PackageCheck,
  Plus,
  RefreshCw,
  ShieldAlert,
  Ship,
} from 'lucide-react';
import {
  selectCurrentBusinessFromState,
  selectCurrentProductsFromState,
  selectCurrentWarehousesFromState,
  selectCurrentWmsBinsFromState,
  selectCurrentWmsConsignmentEntriesFromState,
  selectCurrentWmsCycleCountsFromState,
  selectCurrentWmsNegativeStockPolicyFromState,
  selectCurrentWmsReorderRulesFromState,
  selectCurrentWmsSerialNumbersFromState,
  selectCurrentWmsStockLotsFromState,
  selectCurrentWmsStockTransfersFromState,
  shallowEqualObjects,
  useAtriumActions,
  useAtriumSelector,
} from '../../../services/store';
import type { WmsNegativeStockPolicy } from '../../../types/index';
import {
  formatCentimesDzd,
  isLotExpiredOnDate,
  sortLotsFefo,
} from '../../../utils/wmsEngine';
import { dzdToCentimes } from '../../../utils/money';
import { useTranslation } from '../../../utils/useTranslation';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { ScreenPod } from '../../ui/kinetic';
import { preloadTabModule, useTabTransition } from '../../../hooks/useTabTransition';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { WmsTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import { WmsBarcodePrintModal, type BarcodeLabelTarget } from './WmsBarcodePrintModal';
import { EmptyState } from '../../../atrium/components/EmptyState';
import { KineticEmptyStateMotion } from '../../ui/kinetic/KineticEmptyStateMotion';

const loadWmsSecondaryTabs = () => import('./WmsSecondaryTabs');
const WmsSecondaryTabs = React.lazy(() =>
  loadWmsSecondaryTabs().then((m) => ({ default: m.WmsSecondaryTabs }))
);

type WmsTabId = 'lots' | 'bins_serials' | 'transfers_counts' | 'rules_landed' | 'consignment';

export const WmsWorkspace: React.FC<{ onOpenCatalog?: () => void }> = ({ onOpenCatalog }) => {
  const { t, language, isRtl } = useTranslation();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);

  const {
    currentBusiness,
    products,
    warehouses,
    negativeStockPolicy,
    lots,
    binsSerialsCount,
    transfersCountsCount,
    reorderRulesCount,
    consignmentCount,
  } = useAtriumSelector(
    (s) => ({
      currentBusiness: selectCurrentBusinessFromState(s),
      products: selectCurrentProductsFromState(s),
      warehouses: selectCurrentWarehousesFromState(s),
      negativeStockPolicy: selectCurrentWmsNegativeStockPolicyFromState(s),
      lots: selectCurrentWmsStockLotsFromState(s),
      binsSerialsCount:
        selectCurrentWmsBinsFromState(s).length +
        selectCurrentWmsSerialNumbersFromState(s).length,
      transfersCountsCount:
        selectCurrentWmsStockTransfersFromState(s).length +
        selectCurrentWmsCycleCountsFromState(s).length,
      reorderRulesCount: selectCurrentWmsReorderRulesFromState(s).length,
      consignmentCount: selectCurrentWmsConsignmentEntriesFromState(s).length,
    }),
    shallowEqualObjects
  );

  const {
    setWmsNegativeStockPolicy,
    upsertWmsStockLot,
    setWmsLotRecallStatus,
    consumeWmsStockAtomic,
    setScreen,
  } = useAtriumActions();
  const handleEmptyProductAction = useCallback(() => {
    if (onOpenCatalog) {
      onOpenCatalog();
      return;
    }
    if (currentBusiness?.category === 'trading_commercial') {
      setScreen('trading_catalog');
    } else {
      setScreen('shop');
    }
  }, [onOpenCatalog, currentBusiness?.category, setScreen]);

  const [activeTab, setActiveTab] = useState<WmsTabId>('lots');
  const tabTransition = useTabTransition(activeTab, { kind: 'bead' });
  const displayTab = tabTransition.settledTab;
  const [printTarget, setPrintTarget] = useState<BarcodeLabelTarget | null>(null);
  const [batchPrintTargets, setBatchPrintTargets] = useState<BarcodeLabelTarget[] | null>(null);

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const defaultProductId = products[0]?.id || '';
  const defaultWarehouseId = warehouses[0]?.id || '';

  // Lot creation form
  const [lotProductId, setLotProductId] = useState('');
  const [lotWarehouseId, setLotWarehouseId] = useState('');
  const [lotNumber, setLotNumber] = useState('');
  const [lotExpiry, setLotExpiry] = useState('');
  const [lotQty, setLotQty] = useState('25');
  const [lotCostDzd, setLotCostDzd] = useState('1200');
  const [lotSupplier, setLotSupplier] = useState('');

  // FEFO atomic consumption test/dispatch form
  const [consumeProductId, setConsumeProductId] = useState('');
  const [consumeQty, setConsumeQty] = useState('5');
  const [consumeUnit, setConsumeUnit] = useState('');
  const [consumeRef, setConsumeRef] = useState('DISP-001');
  const [lastConsumeMsg, setLastConsumeMsg] = useState<string | null>(null);

  const effLotProductId = lotProductId || defaultProductId;
  const effConsumeProductId = consumeProductId || defaultProductId;

  const productOptions = useMemo(
    () =>
      products.map((p) => ({
        value: p.id,
        label: `${p.name}${p.sku ? ` (${p.sku})` : ''}`,
      })),
    [products]
  );

  const warehouseOptions = useMemo(
    () =>
      warehouses.map((w) => ({
        value: w.id,
        label: `${w.name} (${w.code})`,
      })),
    [warehouses]
  );

  const fefoSortedLots = useMemo(() => sortLotsFefo(lots, todayIso), [lots, todayIso]);
  const nonSellableLots = useMemo(
    () =>
      lots.filter(
        (l) => l.recallStatus !== 'active' || isLotExpiredOnDate(l, todayIso) || l.qtyOnHand <= 0
      ),
    [lots, todayIso]
  );

  const handleCreateLot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!effLotProductId || !lotNumber.trim()) return;
    upsertWmsStockLot({
      productId: effLotProductId,
      warehouseId: lotWarehouseId || defaultWarehouseId || undefined,
      lotNumber: lotNumber.trim(),
      expiryDate: lotExpiry || undefined,
      qtyOnHand: Number(lotQty || 0),
      unitCostCentimes: dzdToCentimes(Number(lotCostDzd || 0)),
      supplierName: lotSupplier.trim() || undefined,
    });
    setLotNumber('');
  };

  const handleFefoConsume = (e: React.FormEvent) => {
    e.preventDefault();
    if (!effConsumeProductId) return;
    const res = consumeWmsStockAtomic({
      productId: effConsumeProductId,
      quantity: Number(consumeQty || 1),
      unit: consumeUnit.trim() || undefined,
      referenceDoc: consumeRef.trim() || 'WMS-DISP',
    });
    if (res.ok) {
      setLastConsumeMsg(
        res.allocations.length > 0
          ? res.allocations.map((a) => `${a.lotNumber}: -${a.quantity}`).join(', ')
          : L(`Deducted ${res.convertedBaseQty} units`, `Déduit ${res.convertedBaseQty} u`, `تم خصم ${res.convertedBaseQty} وحدة`)
      );
    } else {
      setLastConsumeMsg(res.errorMessage || res.errorCode || 'Blocked');
    }
  };

  const beadTabOptions = useMemo(
    () => [
      {
        value: 'lots',
        label: t('phase2_wms_tab_lots', L('Lots & FEFO', 'Lots & FEFO', 'الدفعات وFEFO')),
        icon: <Layers size={20} strokeWidth={1.8} aria-hidden="true" />,
        count: lots.length,
      },
      {
        value: 'bins_serials',
        label: t('phase2_wms_tab_bins_serials', L('Bins & Serials', 'Emplacements & Séries', 'الرفوف والتسلسل')),
        icon: <Barcode size={20} strokeWidth={1.8} aria-hidden="true" />,
        count: binsSerialsCount,
      },
      {
        value: 'transfers_counts',
        label: t('phase2_wms_tab_transfers_counts', L('Transfers & Counts', 'Transferts & Inventaires', 'التحويلات والجرد')),
        icon: <ArrowLeftRight size={20} strokeWidth={1.8} aria-hidden="true" />,
        count: transfersCountsCount,
      },
      {
        value: 'rules_landed',
        label: t('phase2_wms_tab_rules_landed', L('Reorder, Units & Landed Cost', 'Réassort, Unités & Approche', 'التموين والوحدات والتكلفة')),
        icon: <Ship size={20} strokeWidth={1.8} aria-hidden="true" />,
        count: reorderRulesCount,
      },
      {
        value: 'consignment',
        label: t('phase2_wms_tab_consignment', L('Returnable Packaging', 'Emballages Consignés', 'العبوات المرتجعة')),
        icon: <RefreshCw size={20} strokeWidth={1.8} aria-hidden="true" />,
        count: consignmentCount,
      },
    ],
    [language, lots.length, binsSerialsCount, transfersCountsCount, reorderRulesCount, consignmentCount]
  );

  const handleTabChange = useCallback((v: string) => {
    setActiveTab(v as WmsTabId);
  }, []);

  const handleTabHover = useCallback((v: string) => {
    if (v !== 'lots') preloadTabModule(loadWmsSecondaryTabs);
  }, []);

  return (
    <div data-testid="wms-workspace" className="space-y-5" dir={isRtl ? 'rtl' : 'ltr'}>
      {/* WMS Header Bar + Negative Stock Policy */}
      <ScreenPod>
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[var(--atr-divider)]">
          <div className="flex items-center gap-2.5">
            <div
              data-sq="ctl-sm"
              data-sq-border="none"
              className="w-9 h-9 bg-[var(--atr-hl)] flex items-center justify-center text-[var(--brand-text)]"
            >
              <Boxes size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <h3 className="t-small font-bold text-[var(--ink)]">
              {t('phase2_wms_title', L('Shared Warehouse & FEFO Inventory (WMS)', 'Entrepôt Partagé & Traçabilité FEFO (WMS)', 'المستودع المشترك وتتبع الصلاحية FEFO'))}
            </h3>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <span className="t-cap font-semibold text-[var(--muted)]">
              {t('phase2_wms_neg_policy', L('Negative Stock Policy:', 'Politique stock négatif :', 'سياسة المخزون السالب:'))}
            </span>
            {(['block', 'warn', 'allow'] as WmsNegativeStockPolicy[]).map((pol) => (
              <AtriumButton
                key={pol}
                size="xs"
                variant={negativeStockPolicy === pol ? 'primary' : 'secondary'}
                onClick={() => setWmsNegativeStockPolicy(pol)}
              >
                {pol === 'block'
                  ? L('Block', 'Bloquer', 'منع')
                  : pol === 'warn'
                  ? L('Warn', 'Alerter', 'تحذير')
                  : L('Allow', 'Autoriser', 'سماح')}
              </AtriumButton>
            ))}
          </div>
        </div>

        <div className="pt-4">
          <BeadTabs
            value={activeTab}
            onValueChange={handleTabChange}
            onTabHover={handleTabHover}
            onTransitionSettle={tabTransition.notifySettled}
            options={beadTabOptions}
            aria-label="WMS Sub-navigation"
          />
        </div>
      </ScreenPod>

      <TabTransitionPanel
        isSwitching={tabTransition.isSwitching}
        revealKey={displayTab}
        skeleton={<WmsTabSkeleton subTab={tabTransition.activeTab} />}
      >
      {/* TAB 1: LOTS & FEFO */}
      {displayTab === 'lots' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-4">
            <ScreenPod>
              <form onSubmit={handleCreateLot} className="space-y-3">
                <div className="font-semibold t-small text-[var(--ink)] flex items-center gap-2">
                  <Plus size={20} strokeWidth={1.8} aria-hidden="true" />
                  <span>{L('Register Lot / Batch', 'Enregistrer un Lot / Batch', 'تسجيل دفعة / مخزون')}</span>
                </div>
                <LabelSelect
                  label={L('Product', 'Article', 'المنتج')}
                  value={effLotProductId}
                  options={productOptions}
                  onChange={setLotProductId}
                  emptyActionLabel={L('+ Add Product in Catalog', '+ Ajouter un article (Catalogue)', '+ إضافة منتج في الكتالوج')}
                  onEmptyAction={handleEmptyProductAction}
                />
                {warehouseOptions.length > 0 && (
                  <LabelSelect
                    label={L('Warehouse', 'Dépôt', 'المستودع')}
                    value={lotWarehouseId || defaultWarehouseId}
                    options={warehouseOptions}
                    onChange={setLotWarehouseId}
                  />
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <LabelInput
                    field="lotNumber"
                    label={L('Lot Code', 'N° de Lot', 'رمز الدفعة')}
                    value={lotNumber}
                    onChange={setLotNumber}
                    placeholder="LOT-2026-A1"
                    required
                  />
                  <LabelInput
                    field="expiryDate"
                    label={L('Expiry Date', 'Date Expiration', 'تاريخ الانتهاء')}
                    type="date"
                    value={lotExpiry}
                    onChange={setLotExpiry}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <LabelInput
                    field="qtyOnHand"
                    label={L('Quantity', 'Quantité', 'الكمية')}
                    type="number"
                    min={0}
                    step="0.01"
                    value={lotQty}
                    onChange={setLotQty}
                    required
                  />
                  <LabelInput
                    field="unitCostDzd"
                    label={L('Unit Cost (DZD)', 'Coût Unitaire (DA)', 'تكلفة الوحدة (دج)')}
                    type="number"
                    min={0}
                    step="0.01"
                    value={lotCostDzd}
                    onChange={setLotCostDzd}
                  />
                </div>
                <LabelInput
                  field="supplierName"
                  label={L('Supplier (optional)', 'Fournisseur (optionnel)', 'المورد (اختياري)')}
                  value={lotSupplier}
                  onChange={setLotSupplier}
                />
                <AtriumButton type="submit" variant="primary" size="sm" icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}>
                  {L('Save Lot', 'Enregistrer le Lot', 'حفظ الدفعة')}
                </AtriumButton>
              </form>
            </ScreenPod>

            <ScreenPod>
              <form onSubmit={handleFefoConsume} className="space-y-3">
                <div className="font-semibold t-small text-[var(--ink)] flex items-center gap-2">
                  <PackageCheck size={20} strokeWidth={1.8} aria-hidden="true" />
                  <span>{L('Atomic FEFO Stock Dispatch', 'Sortie Stock Atomique FEFO', 'إخراج مخزون FEFO')}</span>
                </div>
                <LabelSelect
                  label={L('Product', 'Article', 'المنتج')}
                  value={effConsumeProductId}
                  options={productOptions}
                  onChange={setConsumeProductId}
                  emptyActionLabel={L('+ Add Product in Catalog', '+ Ajouter un article (Catalogue)', '+ إضافة منتج في الكتالوج')}
                  onEmptyAction={handleEmptyProductAction}
                />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <LabelInput
                    field="consumeQty"
                    label={L('Qty', 'Qté', 'الكمية')}
                    type="number"
                    min={0.01}
                    step="0.01"
                    value={consumeQty}
                    onChange={setConsumeQty}
                  />
                  <LabelInput
                    field="consumeUnit"
                    label={L('Unit (opt)', 'Unité', 'الوحدة')}
                    value={consumeUnit}
                    onChange={setConsumeUnit}
                    placeholder="carton"
                  />
                  <LabelInput
                    field="consumeRef"
                    label={L('Ref Doc', 'Réf Doc', 'المرجع')}
                    value={consumeRef}
                    onChange={setConsumeRef}
                  />
                </div>
                <AtriumButton type="submit" variant="secondary" size="sm" icon={<PackageCheck size={16} strokeWidth={2} aria-hidden="true" />}>
                  {L('Consume FEFO', 'Déduire selon FEFO', 'خصم وفق FEFO')}
                </AtriumButton>
                {lastConsumeMsg && (
                  <div className="p-2.5 text-xs font-mono bg-[var(--panel)] border border-[var(--atr-divider)] rounded-[var(--r-card,8px)] text-[var(--ink)]">
                    {lastConsumeMsg}
                  </div>
                )}
              </form>
            </ScreenPod>
          </div>

          <div className="lg:col-span-7 space-y-4">
            <ScreenPod>
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--atr-divider)]">
                <span className="t-small font-bold text-[var(--ink)]">
                  {L('Active FEFO Pick Queue (Earliest Expiry First)', 'File FEFO Active (Date Proche en Premier)', 'قائمة السحب FEFO (الأقرب انتهاءً أولاً)')}
                </span>
                <div className="flex items-center gap-2">
                  <span className="t-cap font-mono text-[var(--muted)]">
                    {fefoSortedLots.length} {L('sellable lots', 'lots disponibles', 'دفعة متاحة')}
                  </span>
                  {fefoSortedLots.length > 0 && (
                    <AtriumButton
                      size="xs"
                      variant="secondary"
                      icon={<Barcode size={16} strokeWidth={2} aria-hidden="true" />}
                      onClick={() =>
                        setBatchPrintTargets(
                          fefoSortedLots.map((lot) => ({
                            code: `${lot.sku || lot.productId.slice(0, 8)}-${lot.lotNumber}`,
                            productName: lot.productName,
                            sku: lot.sku,
                            lotNumber: lot.lotNumber,
                            expiryDate: lot.expiryDate,
                            unitCostCentimes: lot.unitCostCentimes,
                          }))
                        )
                      }
                    >
                      {L('Print All Labels', 'Tout Imprimer', 'طباعة الكل')}
                    </AtriumButton>
                  )}
                </div>
              </div>
              {fefoSortedLots.length === 0 ? (
                <div className="pt-2">
                  <KineticEmptyStateMotion motionKey={`wms-lots-empty-${language}`} className="h-auto">
                    <EmptyState
                      variant="compact"
                      tone="neutral"
                      icon={<Layers size={20} strokeWidth={1.8} aria-hidden="true" />}
                      title={L('No active lots yet', 'Aucun lot actif', 'لا توجد دفعات نشطة')}
                      description={L(
                        'Register a lot on the left to enable FEFO expiry tracking.',
                        'Enregistrez un lot à gauche pour activer le suivi FEFO.',
                        'سجل دفعة على اليسار لتفعيل تتبع الصلاحية FEFO.'
                      )}
                    />
                  </KineticEmptyStateMotion>
                </div>
              ) : (
                <div className="divide-y divide-[var(--atr-divider)]">
                  {fefoSortedLots.map((lot) => (
                    <div key={lot.id} className="atr-cv-auto py-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-semibold t-small text-[var(--ink)] truncate">
                          {lot.productName} · <span className="font-mono">{lot.lotNumber}</span>
                        </div>
                        <div className="t-cap text-[var(--muted)] font-mono">
                          {L('Qty', 'Qté', 'الكمية')}: {lot.qtyOnHand} · {L('Cost', 'Coût', 'التكلفة')}: {formatCentimesDzd(lot.unitCostCentimes)}
                          {lot.expiryDate ? ` · EXP ${lot.expiryDate}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <AtriumButton
                          size="xs"
                          variant="secondary"
                          icon={<Barcode size={16} strokeWidth={2} aria-hidden="true" />}
                          onClick={() =>
                            setPrintTarget({
                              code: `${lot.sku || lot.productId.slice(0, 8)}-${lot.lotNumber}`,
                              productName: lot.productName,
                              sku: lot.sku,
                              lotNumber: lot.lotNumber,
                              expiryDate: lot.expiryDate,
                              unitCostCentimes: lot.unitCostCentimes,
                            })
                          }
                        >
                          {L('Label', 'Étiquette', 'ملصق')}
                        </AtriumButton>
                        <AtriumButton
                          size="xs"
                          variant="secondary"
                          icon={<ShieldAlert size={16} strokeWidth={2} aria-hidden="true" />}
                          onClick={() => setWmsLotRecallStatus(lot.id, 'quarantined', 'Manual quarantine')}
                        >
                          {L('Quarantine', 'Quarantaine', 'حجر')}
                        </AtriumButton>
                        <AtriumButton
                          size="xs"
                          variant="secondary"
                          onClick={() => setWmsLotRecallStatus(lot.id, 'recalled', 'Quality recall')}
                        >
                          {L('Recall', 'Rappel Lot', 'استرجاع')}
                        </AtriumButton>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {nonSellableLots.length > 0 && (
                <div className="mt-4 pt-3 border-t border-[var(--atr-divider)]">
                  <div className="t-cap font-semibold text-[var(--atr-danger)] mb-2 flex items-center gap-1.5">
                    <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" />
                    <span>{L('Blocked / Expired / Recalled Lots', 'Lots Bloqués / Expirés / Rappelés', 'دفعات محظورة / منتهية / مسترجعة')}</span>
                  </div>
                  <div className="space-y-2">
                    {nonSellableLots.map((lot) => (
                      <div key={lot.id} className="p-2.5 bg-rose-500/12 border border-rose-500/20 rounded-[var(--r-card,8px)] flex items-center justify-between gap-2">
                        <div className="t-cap font-mono text-[var(--ink)]">
                          {lot.lotNumber} ({lot.productName}) · <strong>{lot.recallStatus}</strong>
                          {lot.expiryDate ? ` · EXP ${lot.expiryDate}` : ''}
                        </div>
                        {lot.recallStatus !== 'active' && (
                          <AtriumButton
                            size="xs"
                            variant="secondary"
                            onClick={() => setWmsLotRecallStatus(lot.id, 'active')}
                          >
                            {L('Release', 'Réactiver', 'تفعيل')}
                          </AtriumButton>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </ScreenPod>
          </div>
        </div>
      )}

      {/* Secondary Sub-tabs (lazy-loaded on demand + prefetched on hover) */}
      {displayTab !== 'lots' && (
        <WmsSecondaryTabs
          subTab={displayTab}
          todayIso={todayIso}
          products={products}
          warehouses={warehouses}
          lots={lots}
          productOptions={productOptions}
          warehouseOptions={warehouseOptions}
          defaultProductId={defaultProductId}
          defaultWarehouseId={defaultWarehouseId}
          onPrintTarget={setPrintTarget}
        />
      )}
      </TabTransitionPanel>

      <WmsBarcodePrintModal
        isOpen={Boolean(printTarget || (batchPrintTargets && batchPrintTargets.length > 0))}
        onClose={() => {
          setPrintTarget(null);
          setBatchPrintTargets(null);
        }}
        target={printTarget}
        targets={batchPrintTargets || undefined}
      />
    </div>
  );
};
