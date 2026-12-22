import React, { useState } from 'react';
import {
  X,
  Boxes,
  Plus,
  Trash2,
  ArrowRight,
  CheckCircle,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentWarehousesFromState,
  selectCurrentProductsFromState,
  selectCurrentBranchFromState,
  useAtriumActions,
  showToast,
} from '../../../services/store';
import { StockMovementVoucher, StockVoucherType } from '../../../types';
import { getProductStockInDepot, validateDepotVoucherAvailability } from '../../../utils/tradingDepth';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LiveSegmentedControl } from '../../ui/live/LiveSegmentedControl';
import { AtriumButton } from '../../ui/AtriumButton';
import { formatMoney } from '../../../utils/rules';
import { useTranslation } from '../../../utils/useTranslation';
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import { KineticModalShell } from '../../ui/kinetic';

interface StockMovementModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialType?: StockVoucherType;
  onSaved?: (voucher: StockMovementVoucher) => void;
}

export const StockMovementModal: React.FC<StockMovementModalProps> = ({
  isOpen,
  onClose,
  initialType = 'entree',
  onSaved,
}) => {
  const { t, isRtl } = useTranslation();
  const businessCurrency = useBusinessCurrency();
  const { account, currentBranch, warehouses, products, currentUser } = useAtriumSelector(
    (s) => ({
      account: s.account,
      currentBranch: selectCurrentBranchFromState(s),
      warehouses: selectCurrentWarehousesFromState(s),
      products: selectCurrentProductsFromState(s),
      currentUser: s.currentUser,
    }),
    shallowEqualObjects
  );
  const { createStockVoucher, allocateDocumentNumber } = useAtriumActions();

  const [type, setType] = useState<StockVoucherType>(initialType);
  const [depotSourceId, setDepotSourceId] = useState<string>(
    warehouses[0]?.id || 'depot_01'
  );
  const [depotTargetId, setDepotTargetId] = useState<string>(
    warehouses[1]?.id || ''
  );
  const [date, setDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [reason, setReason] = useState<
    | 'reception_achat'
    | 'ajustement_inventaire'
    | 'sortie_client'
    | 'consommation_interne'
    | 'rebut_casse'
    | 'transfert'
  >(type === 'entree' ? 'reception_achat' : type === 'sortie' ? 'sortie_client' : 'transfert');
  const [operatorName, setOperatorName] = useState<string>(
    currentUser?.fullName || 'Responsable Magasin'
  );
  const [notes, setNotes] = useState<string>('');

  // Items
  const [items, setItems] = useState<
    Array<{
      productId: string;
      productName: string;
      quantity: number;
      unitCostDzd: number;
      unit: string;
    }>
  >([
    {
      productId: products[0]?.id || '',
      productName: products[0]?.name || '',
      quantity: 1,
      unitCostDzd: products[0]?.cost?.amount || 0,
      unit: products[0]?.unit || 'u',
    },
  ]);

  const handleProductSelect = (index: number, prodId: string) => {
    const prod = products.find((p) => p.id === prodId);
    if (!prod) return;

    setItems((prev) => {
      const next = [...prev];
      next[index] = {
        ...next[index],
        productId: prod.id,
        productName: prod.name,
        unitCostDzd: prod.cost?.amount || prod.price?.amount || 0,
        unit: prod.unit || 'u',
      };
      return next;
    });
  };

  const handleItemChange = (index: number, field: string, value: any) => {
    setItems((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const addItemRow = () => {
    setItems((prev) => [
      ...prev,
      {
        productId: products[0]?.id || '',
        productName: products[0]?.name || '',
        quantity: 1,
        unitCostDzd: products[0]?.cost?.amount || 0,
        unit: products[0]?.unit || 'u',
      },
    ]);
  };

  const removeItemRow = (index: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const totalValuation = items.reduce(
    (sum, it) => sum + (it.quantity || 0) * (it.unitCostDzd || 0),
    0
  );

  const defaultDepotId = React.useMemo(
    () => warehouses.find((w) => w.isMain)?.id || warehouses[0]?.id,
    [warehouses]
  );

  const depotAvailability = React.useMemo(() => {
    return validateDepotVoucherAvailability({
      voucherType: type,
      depotSourceId,
      depotTargetId,
      items: items.map((it) => ({
        productId: it.productId,
        productName: it.productName,
        quantity: it.quantity,
      })),
      products,
      defaultDepotId,
    });
  }, [type, depotSourceId, depotTargetId, items, products, defaultDepotId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0 || items.some((it) => it.quantity <= 0)) {
      showToast({
        type: 'warning',
        title: t('required_field_title') || 'Quantité requise',
        message: 'Veuillez spécifier des quantités valides supérieures à zéro.',
      });
      return;
    }

    const sourceDepot = warehouses.find((w) => w.id === depotSourceId);
    const targetDepot = type === 'transfert' ? warehouses.find((w) => w.id === depotTargetId) : undefined;
    const activeAccountId = (sourceDepot?.tenantId || currentBranch?.accountId || account?.id || '').trim();
    const activeBranchId = (sourceDepot?.branchId || currentBranch?.id || '').trim();
    if (!activeAccountId || !activeBranchId) {
      showToast({
        type: 'error',
        title: t('tenant_context_missing_title'),
        message: t('tenant_context_missing_msg'),
      });
      return;
    }

    const prefix = type === 'entree' ? 'BE' : type === 'sortie' ? 'BS' : 'BT';
    const voucherNumber = allocateDocumentNumber('mouvement_stock', date, prefix).formattedNumber;

    const payload: Omit<StockMovementVoucher, 'id' | 'createdAt'> = {
      tenantId: activeAccountId,
      facilityId: activeBranchId,
      voucherNumber,
      type,
      date,
      depotSourceId,
      depotSourceName: sourceDepot?.name || 'Dépôt Source',
      depotTargetId: targetDepot?.id,
      depotTargetName: targetDepot?.name,
      reason,
      operatorName,
      items,
      totalValuationDzd: totalValuation,
      notes: notes.trim() || undefined,
    };

    const saved = createStockVoucher(payload);
    if (!saved) return;
    if (onSaved) onSaved(saved);
    onClose();
  };

  return (
    <KineticModalShell
      isOpen={isOpen}
      onClose={onClose}
      maxWidthClass="max-w-2xl"
      scrimClassName="bg-black/60"
      ariaLabel={t('trading_stock_modal_title')}
    >
      <div dir={isRtl ? 'rtl' : 'ltr'} data-sq="panel" data-sq-border="solid" className="relative w-full bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] flex flex-col max-h-[92dvh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)] bg-[var(--panel)] shrink-0">
          <div className="flex items-center gap-3">
            <div data-sq="tile" data-sq-border="none" className="w-10 h-10 bg-[var(--pri)]/10 text-[var(--brand-text)] flex items-center justify-center font-semibold">
              <Boxes size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div>
              <h2 className="t-pod font-semibold text-[var(--ink)]">
                {t('trading_stock_modal_title')}
              </h2>
            </div>
          </div>
          <button
            type="button"
            aria-label="Fermer"
            onClick={onClose}
            data-sq="ctl-sm"
            data-sq-border="none"
            className="p-2 text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        {/* Modal Form */}
        <form id="trading-stock-form" onSubmit={handleSubmit} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-5 t-body">
          {/* Movement Type Switcher */}
          <div>
            <label className="block t-small font-semibold text-[var(--atr-ink-2)] mb-2">
              {t('trading_stock_dir')}
            </label>
            <LiveSegmentedControl
              aria-label={t('trading_stock_dir')}
              size="md"
              fullWidth
              value={type}
              onValueChange={(next) => {
                const nextType = next as StockVoucherType;
                setType(nextType);
                setReason(
                  nextType === 'entree'
                    ? 'reception_achat'
                    : nextType === 'sortie'
                    ? 'sortie_client'
                    : 'transfert'
                );
              }}
              options={[
                {
                  value: 'entree',
                  label: t('trading_stock_be'),
                  icon: <TrendingUp size={16} strokeWidth={2} aria-hidden="true" />,
                },
                {
                  value: 'sortie',
                  label: t('trading_stock_bs'),
                  icon: <TrendingDown size={16} strokeWidth={2} aria-hidden="true" />,
                },
                {
                  value: 'transfert',
                  label: t('trading_stock_bt'),
                  icon: <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />,
                },
              ]}
            />
          </div>

          {/* Depots & Reason */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[var(--atr-divider)]">
            <div>
              <LabelSelect
                label={type === 'transfert' ? t('trading_stock_depot_source') : t('trading_stock_depot_concerned')}
                value={depotSourceId}
                onChange={setDepotSourceId}
                options={warehouses.map((w) => ({
                  value: w.id,
                  label: `${w.code} — ${w.name}`,
                }))}
              />
            </div>

            {type === 'transfert' ? (
              <div>
                <LabelSelect
                  label={t('trading_stock_depot_target')}
                  value={depotTargetId}
                  onChange={setDepotTargetId}
                  placeholder="-- Choisir le dépôt cible --"
                  options={warehouses
                    .filter((w) => w.id !== depotSourceId)
                    .map((w) => ({
                      value: w.id,
                      label: `${w.code} — ${w.name}`,
                    }))}
                />
              </div>
            ) : (
              <div>
                <LabelSelect
                  label={t('trading_stock_reason')}
                  value={reason}
                  onChange={(val) => setReason(val as any)}
                  options={
                    type === 'entree'
                      ? [
                          { value: 'reception_achat', label: 'Réception achat fournisseur' },
                          { value: 'ajustement_inventaire', label: 'Ajustement inventaire positif (+)' },
                        ]
                      : [
                          { value: 'sortie_client', label: 'Sortie livraison client' },
                          { value: 'consommation_interne', label: 'Consommation interne atelier/chantier' },
                          { value: 'rebut_casse', label: 'Rebut / Casse / Avarie (-)' },
                        ]
                  }
                />
              </div>
            )}

            <div>
              <LabelInput
                type="date"
                label={t('trading_stock_date')}
                value={date}
                onChange={setDate}
                required
              />
            </div>

            <div>
              <LabelInput
                label={t('trading_stock_operator')}
                value={operatorName}
                onChange={setOperatorName}
              />
            </div>
          </div>

          {/* Items */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="t-small font-semibold text-[var(--atr-ink-2)]">
                {t('trading_stock_items_title')} ({items.length})
              </h3>
              <button
                type="button"
                onClick={addItemRow}
                data-sq="ctl-sm"
                data-sq-border="none"
                className="inline-flex items-center gap-1 px-2.5 py-1 t-small font-medium bg-[var(--pri)]/10 text-[var(--brand-text)] hover:bg-[var(--pri)]/20 transition-colors"
              >
                <Plus size={16} strokeWidth={2} aria-hidden="true" />
                <span>{t('trading_stock_add_item')}</span>
              </button>
            </div>

            <div className="space-y-3">
              {items.map((it, idx) => (
                <div
                  key={idx}
                  data-sq="card"
                  data-sq-border="none"
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-3 bg-[var(--panel)]"
                >
                  <div className="sm:col-span-8">
                    <LabelSelect
                      label="Article"
                      value={it.productId}
                      onChange={(val) => handleProductSelect(idx, val)}
                      options={products.map((p) => {
                        const depotAvail = getProductStockInDepot(p, depotSourceId, defaultDepotId);
                        return {
                          value: p.id,
                          label: `${p.sku ? `[${p.sku}] ` : ''}${p.name} (Dépôt: ${depotAvail})`,
                        };
                      })}
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <LabelInput
                      type="number"
                      min="1"
                      label={`Qté (${it.unit})`}
                      value={it.quantity}
                      onChange={(val) => handleItemChange(idx, 'quantity', parseFloat(val) || 0)}
                    />
                  </div>

                  <div className="sm:col-span-1 flex justify-center">
                    <button
                      type="button"
                      onClick={() => removeItemRow(idx)}
                      disabled={items.length <= 1}
                      className="p-2 text-[var(--muted)] hover:text-rose-600 disabled:opacity-40 transition-colors cursor-pointer"
                    >
                      <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            {!depotAvailability.ok && depotAvailability.shortages.length > 0 && (
              <div
                data-sq="ctl-sm"
                data-sq-border="solid"
                className="mt-3 p-3 bg-rose-50 dark:bg-rose-950/30 border-0 [--sq-stroke:#FECDD3] dark:[--sq-stroke:rgba(136,19,55,0.6)] text-rose-700 dark:text-rose-300 t-cap tabular-nums"
              >
                {depotAvailability.shortages.map((sh) => (
                  <div key={sh.productId}>
                    {sh.productName}: demandé {sh.requested}, disponible dans ce dépôt {sh.available}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Notes */}
          <div className="pt-2 border-t border-[var(--atr-divider)]">
            <LabelInput
              label={t('trading_stock_observations')}
              placeholder="Ex: Entrée suite à livraison BR-2026-0028"
              value={notes}
              onChange={setNotes}
            />
          </div>
        </form>

        {/* Pinned Total Valuation & Footer Actions */}
        <div className="shrink-0 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex flex-wrap items-center justify-between gap-3">
          <div className="t-cap tabular-nums">
            <span className="text-[var(--muted)] block">{t('trading_stock_est_valuation')}</span>
            <span className="text-[var(--ink)] font-semibold t-label">
              {formatMoney(totalValuation, businessCurrency)}
            </span>
          </div>
          <div className="flex items-center gap-2 ms-auto">
            <AtriumButton
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClose}
            >
              {t('trading_composer_btn_cancel')}
            </AtriumButton>

            <AtriumButton
              type="submit"
              form="trading-stock-form"
              variant="primary"
              size="sm"
              icon={<CheckCircle size={16} strokeWidth={2} aria-hidden="true" />}
            >
              {t('trading_stock_btn_validate')}
            </AtriumButton>
          </div>
        </div>
      </div>
    </KineticModalShell>
  );
};
