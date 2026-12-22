import React, { useMemo, useState } from 'react';
import { Barcode, ClipboardCheck, Plus, Scale, Ship, Truck } from 'lucide-react';
import {
  selectCurrentWmsBinsFromState,
  selectCurrentWmsConsignmentEntriesFromState,
  selectCurrentWmsCycleCountsFromState,
  selectCurrentWmsLandedCostAllocationsFromState,
  selectCurrentWmsReorderRulesFromState,
  selectCurrentWmsSerialNumbersFromState,
  selectCurrentWmsStockTransfersFromState,
  selectCurrentWmsUnitConversionsFromState,
  shallowEqualObjects,
  useAtriumActions,
  useAtriumSelector,
} from '../../../services/store';
import type {
  Product,
  WarehouseDepot as Warehouse,
  WmsConsignmentMovementType,
  WmsLandedCostMethod,
  WmsSerialStatus,
  WmsStockLot,
} from '../../../types/index';
import {
  allocateLandedCosts,
  computeReorderSuggestions,
  convertQuantityUnit,
  formatCentimesDzd,
  summarizeConsignmentBalances,
} from '../../../utils/wmsEngine';
import { dzdToCentimes } from '../../../utils/money';
import { useTranslation } from '../../../utils/useTranslation';
import { useDeferredTabHydration } from '../../../hooks/useTabTransition';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { ScreenPod } from '../../ui/kinetic';
import type { BarcodeLabelTarget } from './WmsBarcodePrintModal';
import { EmptyState } from '../../../atrium/components/EmptyState';
import { KineticEmptyStateMotion } from '../../ui/kinetic/KineticEmptyStateMotion';

export type WmsSecondaryTabId =
  | 'bins_serials'
  | 'transfers_counts'
  | 'rules_landed'
  | 'consignment';

interface WmsSecondaryTabsProps {
  subTab: WmsSecondaryTabId;
  todayIso: string;
  products: Product[];
  warehouses: Warehouse[];
  lots: WmsStockLot[];
  productOptions: Array<{ value: string; label: string }>;
  warehouseOptions: Array<{ value: string; label: string }>;
  defaultProductId: string;
  defaultWarehouseId: string;
  onPrintTarget: (target: BarcodeLabelTarget) => void;
}

const WmsBinsSerialsTab: React.FC<{
  warehouses: Warehouse[];
  lots: WmsStockLot[];
  productOptions: Array<{ value: string; label: string }>;
  warehouseOptions: Array<{ value: string; label: string }>;
  defaultProductId: string;
  defaultWarehouseId: string;
  onPrintTarget: (target: BarcodeLabelTarget) => void;
}> = ({
  lots,
  productOptions,
  warehouseOptions,
  defaultProductId,
  defaultWarehouseId,
  onPrintTarget,
}) => {
  const { language } = useTranslation();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);

  const { bins, serials } = useAtriumSelector(
    (s) => ({
      bins: selectCurrentWmsBinsFromState(s),
      serials: selectCurrentWmsSerialNumbersFromState(s),
    }),
    shallowEqualObjects
  );
  const { upsertWmsBin, registerWmsSerialNumber, updateWmsSerialStatus } = useAtriumActions();
  const listHydrated = useDeferredTabHydration('bins_serials', true);

  const [binWarehouseId, setBinWarehouseId] = useState('');
  const [binCode, setBinCode] = useState('');
  const [binName, setBinName] = useState('');
  const [binZone, setBinZone] = useState('Zone A');
  const [serialProductId, setSerialProductId] = useState('');
  const [serialValue, setSerialValue] = useState('');
  const [serialLotId, setSerialLotId] = useState('');

  const effSerialProductId = serialProductId || defaultProductId;

  const handleCreateBin = (e: React.FormEvent) => {
    e.preventDefault();
    const whId = binWarehouseId || defaultWarehouseId;
    if (!whId || !binCode.trim() || !binName.trim()) return;
    upsertWmsBin({
      warehouseId: whId,
      code: binCode.trim(),
      name: binName.trim(),
      zone: binZone.trim() || undefined,
    });
    setBinCode('');
    setBinName('');
  };

  const handleCreateSerial = (e: React.FormEvent) => {
    e.preventDefault();
    if (!effSerialProductId || !serialValue.trim()) return;
    const res = registerWmsSerialNumber({
      productId: effSerialProductId,
      serialNumber: serialValue.trim(),
      warehouseId: defaultWarehouseId || undefined,
      lotId: serialLotId || undefined,
    });
    if (res.ok) setSerialValue('');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <ScreenPod>
        <form onSubmit={handleCreateBin} className="space-y-3 pb-4 border-b border-[var(--atr-divider)]">
          <div className="font-semibold t-small text-[var(--ink)]">
            {L('Warehouse Bins / Locations', 'Emplacements / Rayons (Bins)', 'مواقع الرفوف في المستودع')}
          </div>
          {warehouseOptions.length > 0 && (
            <LabelSelect
              label={L('Warehouse', 'Dépôt', 'المستودع')}
              value={binWarehouseId || defaultWarehouseId}
              options={warehouseOptions}
              onChange={setBinWarehouseId}
            />
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <LabelInput
              field="binCode"
              label={L('Bin Code', 'Code Bin', 'رمز الرف')}
              value={binCode}
              onChange={setBinCode}
              placeholder="A-01-02"
              required
            />
            <LabelInput
              field="binName"
              label={L('Label', 'Libellé', 'التسمية')}
              value={binName}
              onChange={setBinName}
              placeholder="Allée A Rack 1"
              required
            />
            <LabelInput
              field="binZone"
              label={L('Zone', 'Zone', 'المنطقة')}
              value={binZone}
              onChange={setBinZone}
            />
          </div>
          <AtriumButton type="submit" variant="primary" size="sm" icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}>
            {L('Add Bin', 'Ajouter Emplacement', 'إضافة رف')}
          </AtriumButton>
        </form>
        {listHydrated && (
          <div className="pt-3 divide-y divide-[var(--atr-divider)]">
            {bins.map((b) => (
              <div key={b.id} className="atr-cv-auto py-2 flex items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-mono font-semibold text-[var(--ink)]">{b.code} — {b.name}</span>
                  <span className="ml-2 text-[var(--muted)]">{b.zone || '-'}</span>
                </div>
                <AtriumButton
                  size="xs"
                  variant="secondary"
                  icon={<Barcode size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() =>
                    onPrintTarget({
                      code: `BIN-${b.code}`,
                      productName: `${b.name}${b.zone ? ` (${b.zone})` : ''}`,
                      sku: b.code,
                    })
                  }
                >
                  {L('Bin Label', 'Étiquette', 'ملصق')}
                </AtriumButton>
              </div>
            ))}
            {bins.length === 0 && (
              <div className="pt-2">
                <KineticEmptyStateMotion motionKey={`wms-bins-empty-${language}`} className="h-auto">
                  <EmptyState
                    variant="compact"
                    tone="neutral"
                    icon={<Barcode size={20} strokeWidth={1.8} aria-hidden="true" />}
                    title={L('No bins configured yet', 'Aucun emplacement configuré', 'لا توجد رفوف مسجلة')}
                    description={L(
                      'Create a warehouse bin location above to print bin labels.',
                      'Créez un emplacement ci-dessus pour imprimer les étiquettes.',
                      'أنشئ موقع رف أعلاه لطباعة ملصقات الرفوف.'
                    )}
                  />
                </KineticEmptyStateMotion>
              </div>
            )}
          </div>
        )}
      </ScreenPod>

      <ScreenPod>
        <form onSubmit={handleCreateSerial} className="space-y-3 pb-4 border-b border-[var(--atr-divider)]">
          <div className="font-semibold t-small text-[var(--ink)]">
            {L('Serial Number Tracking', 'Suivi Numéros de Série', 'تتبع الأرقام التسلسلية')}
          </div>
          <LabelSelect
            label={L('Product', 'Article', 'المنتج')}
            value={effSerialProductId}
            options={productOptions}
            onChange={setSerialProductId}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <LabelInput
              field="serialValue"
              label={L('Serial Number', 'N° de Série', 'الرقم التسلسلي')}
              value={serialValue}
              onChange={setSerialValue}
              placeholder="SN-2026-0001"
              required
            />
            <LabelSelect
              label={L('Lot (optional)', 'Lot (optionnel)', 'الدفعة (اختياري)')}
              value={serialLotId}
              options={[{ value: '', label: '-' }, ...lots.map((l) => ({ value: l.id, label: l.lotNumber }))]}
              onChange={setSerialLotId}
            />
          </div>
          <AtriumButton type="submit" variant="primary" size="sm" icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}>
            {L('Register Serial', 'Enregistrer N° Série', 'تسجيل الرقم التسلسلي')}
          </AtriumButton>
        </form>
        {listHydrated && (
          <div className="pt-3 divide-y divide-[var(--atr-divider)]">
            {serials.map((sn) => (
              <div key={sn.id} className="atr-cv-auto py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-mono font-semibold text-[var(--ink)]">{sn.serialNumber}</div>
                  <div className="text-[var(--muted)]">{sn.productName} · {sn.status}</div>
                </div>
                <div className="flex items-center gap-1.5">
                  <AtriumButton
                    size="xs"
                    variant="secondary"
                    icon={<Barcode size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() =>
                      onPrintTarget({
                        code: sn.serialNumber,
                        productName: sn.productName,
                        serialNumber: sn.serialNumber,
                      })
                    }
                  >
                    {L('Label', 'Étiquette', 'ملصق')}
                  </AtriumButton>
                  {(['in_stock', 'sold', 'returned', 'damaged'] as WmsSerialStatus[]).map((st) => (
                    <AtriumButton
                      key={st}
                      size="xs"
                      variant={sn.status === st ? 'primary' : 'secondary'}
                      onClick={() => updateWmsSerialStatus(sn.id, st)}
                    >
                      {st}
                    </AtriumButton>
                  ))}
                </div>
              </div>
            ))}
            {serials.length === 0 && (
              <div className="pt-2">
                <KineticEmptyStateMotion motionKey={`wms-serials-empty-${language}`} className="h-auto">
                  <EmptyState
                    variant="compact"
                    tone="neutral"
                    icon={<Barcode size={20} strokeWidth={1.8} aria-hidden="true" />}
                    title={L('No serial numbers registered', 'Aucun numéro de série enregistré', 'لا توجد أرقام تسلسلية')}
                    description={L(
                      'Register a product serial number above to track warranty and movements.',
                      'Enregistrez un numéro de série ci-dessus pour suivre le stock unitaire.',
                      'سجل رقماً تسلسلياً أعلاه لتتبع الوحدة.'
                    )}
                  />
                </KineticEmptyStateMotion>
              </div>
            )}
          </div>
        )}
      </ScreenPod>
    </div>
  );
};

const WmsTransfersCountsTab: React.FC<{
  products: Product[];
  warehouses: Warehouse[];
  lots: WmsStockLot[];
  productOptions: Array<{ value: string; label: string }>;
  warehouseOptions: Array<{ value: string; label: string }>;
  defaultProductId: string;
}> = ({ products, warehouses, lots, productOptions, warehouseOptions, defaultProductId }) => {
  const { language } = useTranslation();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);

  const { transfers, cycleCounts } = useAtriumSelector(
    (s) => ({
      transfers: selectCurrentWmsStockTransfersFromState(s),
      cycleCounts: selectCurrentWmsCycleCountsFromState(s),
    }),
    shallowEqualObjects
  );
  const {
    createWmsCycleCount,
    updateWmsCycleCountLine,
    postWmsCycleCount,
    createWmsStockTransfer,
    transitionWmsStockTransfer,
  } = useAtriumActions();
  const listHydrated = useDeferredTabHydration('transfers_counts', true);

  const [trfFromWh, setTrfFromWh] = useState('');
  const [trfToWh, setTrfToWh] = useState('');
  const [trfProductId, setTrfProductId] = useState('');
  const [trfLotId, setTrfLotId] = useState('');
  const [trfQty, setTrfQty] = useState('10');
  const [trfCarrier, setTrfCarrier] = useState('');
  const [ccWarehouseId, setCcWarehouseId] = useState('');

  const effTrfProductId = trfProductId || defaultProductId;

  const handleCreateTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!effTrfProductId) return;
    const prod = products.find((p) => p.id === effTrfProductId);
    const chosenLot = lots.find((l) => l.id === trfLotId);
    createWmsStockTransfer({
      fromWarehouseId: trfFromWh || warehouses[0]?.id,
      toWarehouseId: trfToWh || warehouses[1]?.id || warehouses[0]?.id,
      carrierName: trfCarrier.trim() || undefined,
      items: [
        {
          productId: effTrfProductId,
          productName: prod?.name || effTrfProductId,
          sku: prod?.sku,
          lotId: chosenLot?.id,
          lotNumber: chosenLot?.lotNumber,
          quantity: Math.max(1, Number(trfQty || 1)),
          unitCostCentimes: chosenLot?.unitCostCentimes || dzdToCentimes(prod?.cost?.amount ?? prod?.costPrice ?? 0),
        },
      ],
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <ScreenPod>
        <form onSubmit={handleCreateTransfer} className="space-y-3 pb-4 border-b border-[var(--atr-divider)]">
          <div className="font-semibold t-small text-[var(--ink)] flex items-center gap-2">
            <Truck size={20} strokeWidth={1.8} aria-hidden="true" />
            <span>{L('Inter-Warehouse Transfer in Transit', 'Transfert Inter-Dépôts en Transit', 'التحويل بين المستودعات')}</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <LabelSelect
              label={L('From Warehouse', 'Dépôt Source', 'من مستودع')}
              value={trfFromWh || warehouses[0]?.id || ''}
              options={warehouseOptions}
              onChange={setTrfFromWh}
            />
            <LabelSelect
              label={L('To Warehouse', 'Dépôt Cible', 'إلى مستودع')}
              value={trfToWh || warehouses[1]?.id || warehouses[0]?.id || ''}
              options={warehouseOptions}
              onChange={setTrfToWh}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <LabelSelect
              label={L('Product', 'Article', 'المنتج')}
              value={effTrfProductId}
              options={productOptions}
              onChange={setTrfProductId}
            />
            <LabelSelect
              label={L('Source Lot', 'Lot Source', 'الدفعة')}
              value={trfLotId}
              options={[{ value: '', label: '-' }, ...lots.map((l) => ({ value: l.id, label: l.lotNumber }))]}
              onChange={setTrfLotId}
            />
            <LabelInput
              field="trfQty"
              label={L('Qty', 'Qté', 'الكمية')}
              type="number"
              min={1}
              value={trfQty}
              onChange={setTrfQty}
            />
          </div>
          <LabelInput
            field="trfCarrier"
            label={L('Carrier / Driver', 'Transporteur / Chauffeur', 'الناقل / السائق')}
            value={trfCarrier}
            onChange={setTrfCarrier}
          />
          <AtriumButton type="submit" variant="primary" size="sm" icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}>
            {L('Create Transfer', 'Créer Transfert', 'إنشاء تحويل')}
          </AtriumButton>
        </form>
        {listHydrated && (
          <div className="pt-3 space-y-2">
            {transfers.map((trf) => (
              <div key={trf.id} className="atr-cv-auto p-3 bg-[var(--panel)] rounded-[var(--r-card,8px)] flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs">
                  <div className="font-mono font-bold text-[var(--ink)]">{trf.transferNumber} · {trf.status}</div>
                  <div className="text-[var(--muted)]">
                    {trf.fromWarehouseName || '-'} → {trf.toWarehouseName || '-'} ({trf.items[0]?.quantity || 0} u)
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {trf.status === 'draft' && (
                    <AtriumButton
                      size="xs"
                      variant="primary"
                      onClick={() => transitionWmsStockTransfer(trf.id, 'dispatch')}
                    >
                      {L('Dispatch', 'Expédier (Transit)', 'شحن')}
                    </AtriumButton>
                  )}
                  {(trf.status === 'in_transit' || trf.status === 'partial') && (
                    <AtriumButton
                      size="xs"
                      variant="primary"
                      onClick={() => transitionWmsStockTransfer(trf.id, 'receive')}
                    >
                      {L('Receive', 'Réceptionner', 'استلام')}
                    </AtriumButton>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </ScreenPod>

      <ScreenPod>
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[var(--atr-divider)]">
          <div className="font-semibold t-small text-[var(--ink)] flex items-center gap-2">
            <ClipboardCheck size={20} strokeWidth={1.8} aria-hidden="true" />
            <span>{L('Cycle Counts & Variance Posting', 'Inventaires Tournants & Écarts', 'الجرد الدوري وترحيل الفروقات')}</span>
          </div>
          <div className="flex items-center gap-2">
            {warehouseOptions.length > 0 && (
              <div className="w-44">
                <LabelSelect
                  label={L('Warehouse', 'Dépôt', 'المستودع')}
                  value={ccWarehouseId}
                  options={[{ value: '', label: L('All Warehouses', 'Tous', 'الكل') }, ...warehouseOptions]}
                  onChange={setCcWarehouseId}
                />
              </div>
            )}
            <AtriumButton
              size="sm"
              variant="primary"
              icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={() => createWmsCycleCount({ warehouseId: ccWarehouseId || undefined })}
            >
              {L('Start Count', 'Démarrer Inventaire', 'بدء الجرد')}
            </AtriumButton>
          </div>
        </div>
        {listHydrated && (
          <div className="pt-3 space-y-3">
            {cycleCounts.map((cc) => (
              <div key={cc.id} className="atr-cv-auto p-3 bg-[var(--panel)] rounded-[var(--r-card,8px)] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-mono font-bold text-[var(--ink)]">
                    {cc.countNumber} · {cc.status} · Δ {cc.totalVarianceUnits} u ({formatCentimesDzd(cc.totalVarianceCentimes)})
                  </div>
                  {cc.status !== 'posted' && cc.status !== 'cancelled' && (
                    <AtriumButton
                      size="xs"
                      variant="primary"
                      onClick={() => postWmsCycleCount(cc.id)}
                    >
                      {L('Post Variance', 'Valider Écarts', 'ترحيل الفروقات')}
                    </AtriumButton>
                  )}
                </div>
                <div className="space-y-1.5 max-h-56 overflow-y-auto">
                  {cc.lines.map((line) => (
                    <div key={line.id} className="grid grid-cols-12 gap-2 items-center text-xs bg-[var(--card)] p-2 rounded-[var(--r-check,6px)]">
                      <div className="col-span-5 truncate">
                        <span className="font-semibold text-[var(--ink)]">{line.productName}</span>
                        {line.lotNumber && <span className="text-[var(--muted)] font-mono"> · {line.lotNumber}</span>}
                      </div>
                      <div className="col-span-2 font-mono text-[var(--muted)]">
                        Sys: {line.systemQty}{line.activeSalesDeltaQty ? ` (-${line.activeSalesDeltaQty})` : ''}
                      </div>
                      <div className="col-span-3">
                        <input
                          type="number"
                          disabled={cc.status === 'posted'}
                          value={line.countedQty}
                          onChange={(e) =>
                            updateWmsCycleCountLine({
                              cycleCountId: cc.id,
                              lineId: line.id,
                              countedQty: Number(e.target.value || 0),
                            })
                          }
                          aria-label={`Counted qty for ${line.productName}`}
                          className="w-full px-2 py-1 text-xs font-mono border border-[var(--line)] bg-transparent text-[var(--ink)] rounded-[var(--r-check,6px)]"
                        />
                      </div>
                      <div className="col-span-2 font-mono text-end font-semibold">
                        Δ {line.varianceQty}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </ScreenPod>
    </div>
  );
};

const WmsRulesLandedTab: React.FC<{
  todayIso: string;
  products: Product[];
  lots: WmsStockLot[];
  productOptions: Array<{ value: string; label: string }>;
  defaultProductId: string;
  defaultWarehouseId: string;
}> = ({ todayIso, products, lots, productOptions, defaultProductId, defaultWarehouseId }) => {
  const { language } = useTranslation();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);

  const { b2bSuppliers, conversions, reorderRules, landedCosts } = useAtriumSelector(
    (s) => ({
      b2bSuppliers: s.b2bSuppliers || [],
      conversions: selectCurrentWmsUnitConversionsFromState(s),
      reorderRules: selectCurrentWmsReorderRulesFromState(s),
      landedCosts: selectCurrentWmsLandedCostAllocationsFromState(s),
    }),
    shallowEqualObjects
  );
  const {
    upsertWmsUnitConversion,
    upsertWmsReorderRule,
    createPurchaseOrdersFromReorderSuggestions,
    createLandedCostAllocation,
    applyLandedCostAllocation,
  } = useAtriumActions();
  const listsHydrated = useDeferredTabHydration('rules_landed', true);

  const [rrProductId, setRrProductId] = useState('');
  const [rrMin, setRrMin] = useState('10');
  const [rrMax, setRrMax] = useState('50');
  const [rrQty, setRrQty] = useState('40');
  const [rrSupplier, setRrSupplier] = useState('');
  const [convProductId, setConvProductId] = useState('');
  const [convFrom, setConvFrom] = useState('carton');
  const [convTo, setConvTo] = useState('piece');
  const [convFactor, setConvFactor] = useState('12');
  const [lcRef, setLcRef] = useState('IMP-2026-01');
  const [lcMethod, setLcMethod] = useState<WmsLandedCostMethod>('by_value');
  const [lcFreightDzd, setLcFreightDzd] = useState('45000');
  const [lcCustomsDzd, setLcCustomsDzd] = useState('82000');
  const [lcInsuranceDzd, setLcInsuranceDzd] = useState('8500');
  const [lcFxRate, setLcFxRate] = useState('1');
  const [lcLotId, setLcLotId] = useState('');

  const effRrProductId = rrProductId || defaultProductId;

  const reorderSuggestions = useMemo(
    () =>
      computeReorderSuggestions({
        rules: reorderRules,
        products,
        lots,
        refDateIso: todayIso,
      }),
    [reorderRules, products, lots, todayIso]
  );

  const landedCostPreview = useMemo(() => {
    const targetLot = lots.find((l) => l.id === lcLotId) || lots[0];
    const prod = products.find((p) => p.id === (targetLot?.productId || defaultProductId));
    if (!prod && !targetLot) return null;
    const sampleLines = targetLot
      ? [
          {
            productId: targetLot.productId,
            productName: targetLot.productName,
            lotId: targetLot.id,
            lotNumber: targetLot.lotNumber,
            quantity: Math.max(1, targetLot.qtyOnHand),
            baseUnitCostCentimes: targetLot.unitCostCentimes || dzdToCentimes(prod?.cost?.amount ?? prod?.costPrice ?? 1000),
          },
        ]
      : [
          {
            productId: prod!.id,
            productName: prod!.name,
            quantity: Math.max(1, prod!.stockQuantity || 10),
            baseUnitCostCentimes: dzdToCentimes(prod!.cost?.amount ?? prod!.costPrice ?? 1000),
          },
        ];
    return allocateLandedCosts({
      lines: sampleLines,
      freightCentimes: dzdToCentimes(Number(lcFreightDzd || 0)),
      customsCentimes: dzdToCentimes(Number(lcCustomsDzd || 0)),
      insuranceCentimes: dzdToCentimes(Number(lcInsuranceDzd || 0)),
      otherCentimes: 0,
      fxRate: Number(lcFxRate || 1),
      method: lcMethod,
    });
  }, [lots, lcLotId, products, defaultProductId, lcFreightDzd, lcCustomsDzd, lcInsuranceDzd, lcFxRate, lcMethod]);

  const handleCreateReorderRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!effRrProductId) return;
    upsertWmsReorderRule({
      productId: effRrProductId,
      warehouseId: defaultWarehouseId || undefined,
      minQty: Number(rrMin || 0),
      maxQty: Number(rrMax || 0),
      reorderQty: Number(rrQty || 0),
      preferredSupplierName: rrSupplier.trim() || b2bSuppliers[0]?.supplierName || undefined,
    });
  };

  const handleCreateConversion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!convFrom.trim() || !convTo.trim()) return;
    upsertWmsUnitConversion({
      productId: convProductId || undefined,
      fromUnit: convFrom.trim(),
      toBaseUnit: convTo.trim(),
      conversionFactor: Math.max(0.001, Number(convFactor || 1)),
    });
  };

  const handleApplyLandedCost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!landedCostPreview) return;
    createLandedCostAllocation({
      referenceNumber: lcRef.trim() || `IMP-${Date.now().toString().slice(-4)}`,
      method: lcMethod,
      fxRate: Number(lcFxRate || 1),
      freightCentimes: dzdToCentimes(Number(lcFreightDzd || 0)),
      customsCentimes: dzdToCentimes(Number(lcCustomsDzd || 0)),
      insuranceCentimes: dzdToCentimes(Number(lcInsuranceDzd || 0)),
      otherCentimes: 0,
      lines: landedCostPreview.lines.map((l) => ({
        productId: l.productId,
        productName: l.productName,
        lotId: l.lotId,
        lotNumber: l.lotNumber,
        quantity: l.quantity,
        baseUnitCostCentimes: l.baseUnitCostCentimes,
      })),
      applyImmediately: true,
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      <ScreenPod>
        <form onSubmit={handleCreateReorderRule} className="space-y-3 pb-4 border-b border-[var(--atr-divider)]">
          <div className="font-semibold t-small text-[var(--ink)]">
            {L('Reorder Rules (Min / Max)', 'Règles de Réassort (Min/Max)', 'قواعد إعادة التموين')}
          </div>
          <LabelSelect
            label={L('Product', 'Article', 'المنتج')}
            value={effRrProductId}
            options={productOptions}
            onChange={setRrProductId}
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <LabelInput field="rrMin" label="Min" type="number" value={rrMin} onChange={setRrMin} />
            <LabelInput field="rrMax" label="Max" type="number" value={rrMax} onChange={setRrMax} />
            <LabelInput field="rrQty" label={L('Std Qty', 'Qté Std', 'الكمية')} type="number" value={rrQty} onChange={setRrQty} />
          </div>
          <LabelInput
            field="rrSupplier"
            label={L('Preferred Supplier', 'Fournisseur Préféré', 'المورد المفضل')}
            value={rrSupplier}
            onChange={setRrSupplier}
          />
          <AtriumButton type="submit" variant="primary" size="sm" icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}>
            {L('Save Rule', 'Enregistrer Règle', 'حفظ القاعدة')}
          </AtriumButton>
        </form>
        {listsHydrated && (
          <div className="pt-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="t-cap font-bold text-[var(--ink)]">{L('Suggested Purchases', 'Suggestions Achats', 'اقتراحات الشراء')} ({reorderSuggestions.length})</span>
              {reorderSuggestions.length > 0 && (
                <AtriumButton
                  size="xs"
                  variant="primary"
                  onClick={() => createPurchaseOrdersFromReorderSuggestions(reorderSuggestions)}
                >
                  {L('Create Draft PO(s)', 'Générer BC Brouillon', 'إنشاء طلب شراء')}
                </AtriumButton>
              )}
            </div>
            {reorderSuggestions.map((s) => (
              <div key={s.ruleId} className="atr-cv-auto p-2 bg-amber-500/12 rounded-[var(--r-check,6px)] text-xs">
                <div className="font-semibold text-[var(--ink)]">{s.productName}</div>
                <div className="font-mono text-[var(--muted)]">
                  {L('Avail', 'Dispo', 'متاح')}: {s.currentAvailableQty} / Min {s.minQty} → +{s.suggestedOrderQty} u
                </div>
              </div>
            ))}
          </div>
        )}
      </ScreenPod>

      <ScreenPod>
        <form onSubmit={handleCreateConversion} className="space-y-3 pb-4 border-b border-[var(--atr-divider)]">
          <div className="font-semibold t-small text-[var(--ink)] flex items-center gap-2">
            <Scale size={20} strokeWidth={1.8} aria-hidden="true" />
            <span>{L('Unit Conversions (Piece / Carton / Pallet)', 'Conversions d’Unités', 'تحويل الوحدات')}</span>
          </div>
          <LabelSelect
            label={L('Product (or Global)', 'Article (ou Global)', 'المنتج (أو عام)')}
            value={convProductId}
            options={[{ value: '', label: L('Global Rule', 'Règle Globale', 'قاعدة عامة') }, ...productOptions]}
            onChange={setConvProductId}
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <LabelInput field="convFrom" label={L('From Unit', 'Unité Source', 'من وحدة')} value={convFrom} onChange={setConvFrom} />
            <LabelInput field="convTo" label={L('Base Unit', 'Unité Base', 'إلى وحدة')} value={convTo} onChange={setConvTo} />
            <LabelInput field="convFactor" label={L('Factor', 'Facteur', 'المعامل')} type="number" step="0.01" value={convFactor} onChange={setConvFactor} />
          </div>
          <AtriumButton type="submit" variant="primary" size="sm" icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}>
            {L('Save Conversion', 'Enregistrer Conversion', 'حفظ التحويل')}
          </AtriumButton>
        </form>
        {listsHydrated && (
          <div className="pt-3 space-y-1.5 text-xs">
            {conversions.map((c) => {
              const check = convertQuantityUnit({
                quantity: 2,
                fromUnit: c.fromUnit,
                toUnit: c.toBaseUnit,
                conversions,
                productId: c.productId,
              });
              return (
                <div key={c.id} className="atr-cv-auto p-2 bg-[var(--panel)] rounded-[var(--r-check,6px)] flex justify-between font-mono text-[var(--ink)]">
                  <span>1 {c.fromUnit} = {c.conversionFactor} {c.toBaseUnit}</span>
                  <span className="text-[var(--muted)]">2 {c.fromUnit} → {check.convertedQuantity} {c.toBaseUnit}</span>
                </div>
              );
            })}
          </div>
        )}
      </ScreenPod>

      <ScreenPod>
        <form onSubmit={handleApplyLandedCost} className="space-y-3 pb-4 border-b border-[var(--atr-divider)]">
          <div className="font-semibold t-small text-[var(--ink)] flex items-center gap-2">
            <Ship size={20} strokeWidth={1.8} aria-hidden="true" />
            <span>{L('Landed Cost Allocation', 'Coût d’Approche (Fret & Douane)', 'توزيع تكاليف الاستيراد')}</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <LabelInput field="lcRef" label={L('Import Ref', 'Réf Dossier', 'المرجع')} value={lcRef} onChange={setLcRef} />
            <LabelSelect
              label={L('Method', 'Méthode', 'الطريقة')}
              value={lcMethod}
              options={[
                { value: 'by_value', label: L('By Value', 'Par Valeur', 'حسب القيمة') },
                { value: 'by_quantity', label: L('By Quantity', 'Par Quantité', 'حسب الكمية') },
              ]}
              onChange={(v) => setLcMethod(v as WmsLandedCostMethod)}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <LabelInput field="lcFreight" label={L('Freight (DA)', 'Fret (DA)', 'الشحن')} type="number" value={lcFreightDzd} onChange={setLcFreightDzd} />
            <LabelInput field="lcCustoms" label={L('Customs (DA)', 'Douane (DA)', 'الجمارك')} type="number" value={lcCustomsDzd} onChange={setLcCustomsDzd} />
            <LabelInput field="lcInsurance" label={L('Insurance (DA)', 'Assurance (DA)', 'التأمين')} type="number" value={lcInsuranceDzd} onChange={setLcInsuranceDzd} />
            <LabelInput field="lcFx" label="FX Rate" type="number" step="0.01" value={lcFxRate} onChange={setLcFxRate} />
          </div>
          {lots.length > 0 && (
            <LabelSelect
              label={L('Target Lot', 'Lot Cible', 'الدفعة المستهدفة')}
              value={lcLotId || lots[0]?.id || ''}
              options={lots.map((l) => ({ value: l.id, label: `${l.lotNumber} (${l.productName})` }))}
              onChange={setLcLotId}
            />
          )}
          {landedCostPreview && (
            <div className="p-2 bg-[var(--panel)] rounded-[var(--r-check,6px)] text-xs font-mono text-[var(--ink)]">
              {L('Total Landed', 'Total Frais', 'الإجمالي')}: {formatCentimesDzd(landedCostPreview.totalLandedCentimes)}
              {landedCostPreview.lines[0] && (
                <div>
                  {L('New Unit Cost', 'Nouveau Coût U.', 'التكلفة الجديدة')}: {formatCentimesDzd(landedCostPreview.lines[0].newUnitCostCentimes)}
                </div>
              )}
            </div>
          )}
          <AtriumButton type="submit" variant="primary" size="sm">
            {L('Allocate & Apply to Lots', 'Appliquer au Coût des Lots', 'تطبيق على تكلفة الدفعات')}
          </AtriumButton>
        </form>
        {listsHydrated && (
          <div className="pt-3 space-y-1.5 text-xs">
            {landedCosts.map((a) => (
              <div key={a.id} className="atr-cv-auto p-2 bg-[var(--panel)] rounded-[var(--r-check,6px)] flex items-center justify-between text-[var(--ink)]">
                <span className="font-mono">{a.referenceNumber} · {formatCentimesDzd(a.totalLandedCentimes)}</span>
                {a.status === 'draft' ? (
                  <AtriumButton size="xs" variant="secondary" onClick={() => applyLandedCostAllocation(a.id)}>
                    {L('Apply', 'Appliquer', 'تطبيق')}
                  </AtriumButton>
                ) : (
                  <span className="text-[var(--ok-fg)] font-semibold">{a.status}</span>
                )}
              </div>
            ))}
          </div>
        )}
      </ScreenPod>
    </div>
  );
};

const WmsConsignmentTab: React.FC = () => {
  const { language } = useTranslation();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);

  const { crmParties, consignmentEntries } = useAtriumSelector(
    (s) => ({
      crmParties: s.crmParties || [],
      consignmentEntries: selectCurrentWmsConsignmentEntriesFromState(s),
    }),
    shallowEqualObjects
  );
  const { recordWmsConsignmentEntry } = useAtriumActions();
  const listHydrated = useDeferredTabHydration('consignment', true);

  const [conPartyName, setConPartyName] = useState('');
  const [conPkgCode, setConPkgCode] = useState('CASIER-24');
  const [conPkgName, setConPkgName] = useState('Casier Plastique 24');
  const [conType, setConType] = useState<WmsConsignmentMovementType>('issued');
  const [conQty, setConQty] = useState('20');
  const [conDepositDzd, setConDepositDzd] = useState('500');
  const [conRefDoc, setConRefDoc] = useState('');

  const consignmentBalances = useMemo(
    () => summarizeConsignmentBalances(consignmentEntries),
    [consignmentEntries]
  );

  const handleRecordConsignment = (e: React.FormEvent) => {
    e.preventDefault();
    const partyName = conPartyName.trim() || crmParties[0]?.displayName || 'Client Emballages';
    if (!conPkgCode.trim() || !conPkgName.trim()) return;
    recordWmsConsignmentEntry({
      partyName,
      packagingCode: conPkgCode.trim(),
      packagingName: conPkgName.trim(),
      movementType: conType,
      quantity: Math.max(1, Number(conQty || 1)),
      unitDepositCentimes: dzdToCentimes(Number(conDepositDzd || 0)),
      referenceDoc: conRefDoc.trim() || undefined,
    });
    setConRefDoc('');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-5">
        <ScreenPod>
          <form onSubmit={handleRecordConsignment} className="space-y-3">
            <div className="font-semibold t-small text-[var(--ink)]">
              {L('Record Returnable Packaging Movement', 'Mouvement Emballage Consigné', 'حركة عبوات مرتجعة')}
            </div>
            <LabelInput
              field="conPartyName"
              label={L('Partner / Client', 'Client / Partenaire', 'العميل / الشريك')}
              value={conPartyName}
              onChange={setConPartyName}
              placeholder="SARL Atlas Distribution"
              required
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <LabelInput field="conPkgCode" label={L('Packaging Code', 'Code Emballage', 'رمز العبوة')} value={conPkgCode} onChange={setConPkgCode} required />
              <LabelInput field="conPkgName" label={L('Description', 'Désignation', 'الوصف')} value={conPkgName} onChange={setConPkgName} required />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <LabelSelect
                label={L('Movement', 'Mouvement', 'الحركة')}
                value={conType}
                options={[
                  { value: 'issued', label: L('Issued', 'Sortie Consigne', 'إخراج') },
                  { value: 'returned', label: L('Returned', 'Retour', 'إرجاع') },
                  { value: 'lost_charged', label: L('Lost / Billed', 'Perdu Facturé', 'تالف/مفوتر') },
                ]}
                onChange={(v) => setConType(v as WmsConsignmentMovementType)}
              />
              <LabelInput field="conQty" label={L('Qty', 'Qté', 'الكمية')} type="number" min={1} value={conQty} onChange={setConQty} />
              <LabelInput field="conDep" label={L('Deposit (DA)', 'Caution (DA)', 'الضمان')} type="number" min={0} value={conDepositDzd} onChange={setConDepositDzd} />
            </div>
            <LabelInput field="conRef" label={L('Doc Ref', 'Réf BL/Facture', 'مرجع الوثيقة')} value={conRefDoc} onChange={setConRefDoc} />
            <AtriumButton type="submit" variant="primary" size="sm" icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}>
              {L('Record Movement', 'Enregistrer', 'تسجيل الحركة')}
            </AtriumButton>
          </form>
        </ScreenPod>
      </div>

      <div className="lg:col-span-7">
        <ScreenPod>
          <div className="font-semibold t-small text-[var(--ink)] pb-3 border-b border-[var(--atr-divider)]">
            {L('Net Outstanding Consignments by Partner', 'Soldes Emballages Consignés par Tiers', 'أرصدة العبوات المرتجعة حسب العميل')}
          </div>
          {!listHydrated ? null : consignmentBalances.length === 0 ? (
            <div className="pt-3">
              <KineticEmptyStateMotion motionKey={`wms-consignment-empty-${language}`} className="h-auto">
                <EmptyState
                  variant="compact"
                  tone="neutral"
                  icon={<Truck size={20} strokeWidth={1.8} aria-hidden="true" />}
                  title={L('No consignment movements yet', 'Aucun emballage consigné', 'لا توجد حركات عبوات مرتجعة')}
                  description={L(
                    'Record issued or returned returnable crates on the left to track deposits.',
                    'Enregistrez une sortie ou un retour d’emballage à gauche pour suivre les cautions.',
                    'سجل حركة عبوات على اليسار لمتابعة الأرصدة والضمانات.'
                  )}
                />
              </KineticEmptyStateMotion>
            </div>
          ) : (
            <div className="divide-y divide-[var(--atr-divider)]">
              {consignmentBalances.map((row) => (
                <div key={`${row.partyKey}_${row.packagingCode}`} className="atr-cv-auto py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-[var(--ink)]">{row.partyName}</div>
                    <div className="font-mono text-[var(--muted)]">
                      {row.packagingCode} · {row.packagingName} (Out: {row.issuedQty}, Ret: {row.returnedQty}, Lost: {row.lostChargedQty})
                    </div>
                  </div>
                  <div className="text-end font-mono">
                    <div className="font-bold text-[var(--ink)]">{row.netOutstandingQty} u</div>
                    <div className="text-[var(--brand-text)]">{formatCentimesDzd(row.netDepositCentimes)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </ScreenPod>
      </div>
    </div>
  );
};

export const WmsSecondaryTabs: React.FC<WmsSecondaryTabsProps> = ({
  subTab,
  todayIso,
  products,
  warehouses,
  lots,
  productOptions,
  warehouseOptions,
  defaultProductId,
  defaultWarehouseId,
  onPrintTarget,
}) => {
  if (subTab === 'bins_serials') {
    return (
      <WmsBinsSerialsTab
        warehouses={warehouses}
        lots={lots}
        productOptions={productOptions}
        warehouseOptions={warehouseOptions}
        defaultProductId={defaultProductId}
        defaultWarehouseId={defaultWarehouseId}
        onPrintTarget={onPrintTarget}
      />
    );
  }
  if (subTab === 'transfers_counts') {
    return (
      <WmsTransfersCountsTab
        products={products}
        warehouses={warehouses}
        lots={lots}
        productOptions={productOptions}
        warehouseOptions={warehouseOptions}
        defaultProductId={defaultProductId}
      />
    );
  }
  if (subTab === 'rules_landed') {
    return (
      <WmsRulesLandedTab
        todayIso={todayIso}
        products={products}
        lots={lots}
        productOptions={productOptions}
        defaultProductId={defaultProductId}
        defaultWarehouseId={defaultWarehouseId}
      />
    );
  }
  return <WmsConsignmentTab />;
};
