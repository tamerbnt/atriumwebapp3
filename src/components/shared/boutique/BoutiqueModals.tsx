import React, { useMemo, useState } from 'react';
import { printActivePrintModal } from '../../../utils/printEngine';
import { Printer, Undo2, Delete, Check, X } from 'lucide-react';
import {
  selectCurrentSalesFromState,
  shallowEqualObjects,
  useAtriumSelector,
} from '../../../services/store';
import type { RefundLineRequest } from '../../../utils/step6Persistence';
import type { Sale } from '../../../types/index';
import { KineticModalShell } from '../../ui/kinetic';
import { AtriumButton } from '../../ui/AtriumButton';
import type { BoutiqueReceiptSnapshot } from './boutiqueTypes';
import type { BoutiqueStrings } from './boutiqueI18n';
import { EmptyState, EMPTY_STATE_ICONS } from '../../../atrium/components/EmptyState';
import { KineticEmptyStateMotion } from '../../ui/kinetic/KineticEmptyStateMotion';
import { formatMoney } from '../../../utils/rules';
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';

export const BoutiqueModalFrame: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  title: string;
  maxWidthClass?: string;
  isPrintModal?: boolean;
  children: React.ReactNode;
}> = ({ isOpen, onClose, title, maxWidthClass = 'max-w-md', isPrintModal = false, children }) => {
  const { language } = useAtriumSelector(
    (s) => ({ language: s.language }),
    shallowEqualObjects
  );
  const isAr = language === 'ar';
  return (
    <KineticModalShell
      isOpen={isOpen}
      onClose={onClose}
      maxWidthClass={maxWidthClass}
      ariaLabel={title}
      isPrintModal={isPrintModal}
      zIndexClass="z-[9990]"
    >
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        data-sq="panel"
        data-sq-border="solid"
        className="w-full max-h-[88dvh] rounded-[var(--r-panel,24px)] bg-[var(--card)] [--sq-stroke:var(--sq-stroke-pop)] p-5 sm:p-6 flex flex-col gap-4 text-[var(--ink)] overflow-hidden select-text print:max-h-none print:overflow-visible print:shadow-none print:p-0 print:bg-white"
      >
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--atr-divider)] shrink-0 print:hidden">
          <h3 className="m-0 text-[16px] font-semibold text-[var(--text-1)] truncate">
            {title}
          </h3>
          <button
            type="button"
            data-no-liquid="true"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-full hover:bg-[var(--atr-soft)] text-[var(--text-2)] hover:text-[var(--text-1)] grid place-items-center cursor-pointer shrink-0"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
        <div className="overflow-y-auto min-h-0 flex-1 print:overflow-visible">{children}</div>
      </div>
    </KineticModalShell>
  );
};

export const TicketNoteModal: React.FC<{
  isOpen: boolean;
  initialNote: string;
  onClose: () => void;
  onSave: (note: string) => void;
  strings: BoutiqueStrings;
}> = ({ isOpen, initialNote, onClose, onSave, strings }) => {
  const [draft, setDraft] = useState(initialNote);
  React.useEffect(() => {
    if (isOpen) setDraft(initialNote);
  }, [isOpen, initialNote]);

  return (
    <BoutiqueModalFrame
      isOpen={isOpen}
      onClose={onClose}
      title={strings.noteModalTitle}
      maxWidthClass="max-w-md"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSave(draft.trim());
          onClose();
        }}
        className="flex flex-col gap-3"
      >
        <textarea
          rows={3}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={strings.notePlaceholder}
          autoFocus
          className="w-full p-3 rounded-[12px] border border-[var(--atr-line)] focus:border-[var(--brand-fill,#C9461F)] bg-[var(--atr-bg)] text-[14px] text-[var(--text-1)] outline-none resize-none"
        />
        <div className="sticky bottom-0 bg-[var(--card)] flex justify-end gap-2 pt-3 border-t border-[var(--atr-divider)]">
          <AtriumButton variant="secondary" size="sm" onClick={onClose}>
            {strings.close}
          </AtriumButton>
          <AtriumButton variant="primary" size="sm" type="submit">
            {strings.saveNote}
          </AtriumButton>
        </div>
      </form>
    </BoutiqueModalFrame>
  );
};

export const TicketQuantityKeypadModal: React.FC<{
  isOpen: boolean;
  itemName: string;
  initialQty: number;
  maxQty?: number;
  onClose: () => void;
  onApply: (qty: number) => void;
  strings: BoutiqueStrings;
}> = ({ isOpen, itemName, initialQty, maxQty, onClose, onApply, strings }) => {
  const [qtyStr, setQtyStr] = useState(String(initialQty || 1));
  React.useEffect(() => {
    if (isOpen) setQtyStr(String(initialQty || 1));
  }, [isOpen, initialQty]);

  const parsed = Math.max(1, parseInt(qtyStr, 10) || 1);
  const clamped = maxQty != null && maxQty > 0 ? Math.min(parsed, maxQty) : parsed;

  const appendDigit = (d: string) => {
    setQtyStr((prev) => (prev === '0' ? d : (prev + d).slice(0, 4)));
  };

  return (
    <BoutiqueModalFrame
      isOpen={isOpen}
      onClose={onClose}
      title={`${strings.qtyModalTitle} · ${itemName}`}
      maxWidthClass="max-w-sm"
    >
      <div className="flex flex-col gap-3">
        <div className="p-3 rounded-[12px] bg-[var(--atr-bg)] border border-[var(--atr-line)] flex items-center justify-between">
          <span className="text-[13px] text-[var(--text-2)]">{strings.actQuantity}</span>
          <strong className="font-condensed font-bold text-[34px] leading-none tabular-nums text-[var(--text-1)]">
            {clamped}
          </strong>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0'].map((k) => (
            <button
              key={k}
              type="button"
              data-no-liquid="true"
              onClick={() => (k === 'C' ? setQtyStr('0') : appendDigit(k))}
              className="h-[46px] rounded-[11px] border border-[var(--line)] bg-[var(--card)] hover:border-[var(--pri)] text-[16px] font-semibold tabular-nums text-[var(--ink)] cursor-pointer"
            >
              {k}
            </button>
          ))}
          <button
            type="button"
            data-no-liquid="true"
            onClick={() => setQtyStr((p) => (p.length > 1 ? p.slice(0, -1) : '0'))}
            aria-label="Backspace"
            className="h-[46px] rounded-[11px] border border-[var(--atr-line)] bg-[var(--atr-soft)] text-[var(--text-1)] grid place-items-center cursor-pointer"
          >
            <Delete size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <div className="sticky bottom-0 bg-[var(--card)] flex justify-end gap-2 pt-3 border-t border-[var(--atr-divider)]">
          <AtriumButton variant="secondary" size="sm" onClick={onClose}>
            {strings.close}
          </AtriumButton>
          <AtriumButton
            variant="primary"
            size="sm"
            icon={<Check size={16} strokeWidth={2} aria-hidden="true" />}
            onClick={() => {
              onApply(clamped);
              onClose();
            }}
          >
            {strings.applyQty}
          </AtriumButton>
        </div>
      </div>
    </BoutiqueModalFrame>
  );
};

export const RetourRefundModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  onRefundSale: (saleId: string, reason: string, itemsToRefund: RefundLineRequest[]) => void;
  strings: BoutiqueStrings;
}> = ({ isOpen, onClose, onRefundSale, strings }) => {
  const businessCurrency = useBusinessCurrency();
  const { sales } = useAtriumSelector(
    (s) => ({ sales: selectCurrentSalesFromState(s) }),
    shallowEqualObjects
  );
  const [selectedSaleId, setSelectedSaleId] = useState<string>('');
  const [reason, setReason] = useState(strings.returnDefaultReason);
  const [returnQtyByIndex, setReturnQtyByIndex] = useState<Record<number, number>>({});

  const eligibleSales = useMemo(
    () =>
      (sales || [])
        .filter((s) => s.status !== 'Refunded' && s.status !== 'Voided' && (s.items?.length || 0) > 0)
        .slice(0, 20),
    [sales]
  );

  const activeSale: Sale | null = useMemo(
    () => eligibleSales.find((s) => s.id === selectedSaleId) || eligibleSales[0] || null,
    [eligibleSales, selectedSaleId]
  );

  React.useEffect(() => {
    if (activeSale) {
      const defaults: Record<number, number> = {};
      activeSale.items.forEach((it, idx) => {
        defaults[idx] = it.quantity;
      });
      setReturnQtyByIndex(defaults);
    }
  }, [activeSale?.id]);

  const estimatedRefundDzd = useMemo(() => {
    if (!activeSale) return 0;
    return activeSale.items.reduce(
      (sum, it, idx) => sum + Number(returnQtyByIndex[idx] || 0) * it.unitPrice,
      0
    );
  }, [activeSale, returnQtyByIndex]);

  const handleConfirm = () => {
    if (!activeSale) return;
    const reqs: RefundLineRequest[] = activeSale.items
      .map((it, idx) => ({
        productId: it.productId,
        productName: it.productName,
        quantity: Number(returnQtyByIndex[idx] || 0),
      }))
      .filter((r) => r.quantity > 0);
    if (reqs.length === 0) return;
    onRefundSale(activeSale.id, reason.trim() || strings.returnDefaultReason, reqs);
    onClose();
  };

  return (
    <BoutiqueModalFrame
      isOpen={isOpen}
      onClose={onClose}
      title={strings.returnModalTitle}
      maxWidthClass="max-w-2xl"
    >
      {eligibleSales.length === 0 || !activeSale ? (
        <div className="py-2">
          <KineticEmptyStateMotion motionKey={`retour-empty-${strings.emptyReturnsTitle}`} className="h-auto">
            <EmptyState
              variant="compact"
              tone="neutral"
              icon={<EMPTY_STATE_ICONS.Receipt />}
              title={strings.emptyReturnsTitle}
              description={strings.returnEmpty}
            />
          </KineticEmptyStateMotion>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-4">
          <div className="max-h-[340px] overflow-y-auto flex flex-col gap-1.5 pe-1">
            {eligibleSales.map((s) => (
              <button
                key={s.id}
                type="button"
                data-no-liquid="true"
                onClick={() => setSelectedSaleId(s.id)}
                className={`p-2.5 rounded-[12px] border text-start cursor-pointer ${
                  activeSale.id === s.id
                    ? 'bg-[var(--atr-hl)] border-[var(--brand-fill,#C9461F)]'
                    : 'bg-[var(--atr-bg)] border-[var(--atr-line)] hover:border-[var(--brand-fill,#C9461F)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[12px] font-semibold text-[var(--text-1)]">
                    #{s.id.slice(-6).toUpperCase()}
                  </span>
                  <span className="text-[12.5px] font-bold tabular-nums text-[var(--text-1)]">
                    {formatMoney(s.totalAmount, businessCurrency)}
                  </span>
                </div>
                <div className="text-[12px] text-[var(--text-2)] truncate mt-0.5">
                  {s.memberName || strings.walkInTitle} ·{' '}
                  {new Date(s.createdAt).toLocaleTimeString('fr-FR', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </div>
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-3">
            <div className="max-h-[220px] overflow-y-auto flex flex-col gap-2">
              {activeSale.items.map((it, idx) => {
                const chosen = returnQtyByIndex[idx] ?? 0;
                return (
                  <div
                    key={`${it.productId}_${idx}`}
                    className="p-2.5 rounded-[12px] bg-[var(--atr-bg)] border border-[var(--atr-line)] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <strong className="block text-[13.5px] font-semibold text-[var(--text-1)] truncate">
                        {it.productName}
                      </strong>
                      <small className="text-[12px] text-[var(--text-2)] tabular-nums">
                        {formatMoney(it.unitPrice, businessCurrency)} × {it.quantity}
                      </small>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        type="number"
                        min={0}
                        max={it.quantity}
                        value={chosen}
                        onChange={(e) => {
                          const v = Math.max(0, Math.min(it.quantity, Number(e.target.value) || 0));
                          setReturnQtyByIndex((prev) => ({ ...prev, [idx]: v }));
                        }}
                        className="w-16 h-9 px-2 rounded-[9px] border border-[var(--line)] bg-[var(--card)] text-center text-[13px] font-mono text-[var(--ink)]"
                      />
                      <span className="text-[12px] text-[var(--text-2)]">/ {it.quantity}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            <label className="flex flex-col gap-1 text-[12.5px] font-medium text-[var(--text-2)]">
              <span>{strings.returnReasonLabel}</span>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="h-[38px] px-3 rounded-[10px] border border-[var(--atr-line)] bg-[var(--atr-bg)] text-[13.5px] text-[var(--text-1)]"
              />
            </label>

            <div className="sticky bottom-0 bg-[var(--card)] flex items-center justify-between gap-3 pt-3 border-t border-[var(--atr-divider)]">
              <div className="t-small font-semibold tabular-nums text-[var(--brand-text)]">
                {formatMoney(estimatedRefundDzd, businessCurrency)}
              </div>
              <div className="flex justify-end gap-2">
                <AtriumButton variant="secondary" size="sm" onClick={onClose}>
                  {strings.close}
                </AtriumButton>
                <AtriumButton
                  variant="primary"
                  size="sm"
                  disabled={estimatedRefundDzd <= 0}
                  icon={<Undo2 size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={handleConfirm}
                >
                  {strings.confirmReturn}
                </AtriumButton>
              </div>
            </div>
          </div>
        </div>
      )}
    </BoutiqueModalFrame>
  );
};

export const ThermalReceiptModal: React.FC<{
  isOpen: boolean;
  receipt: BoutiqueReceiptSnapshot | null;
  branchName: string;
  businessName: string;
  onClose: () => void;
  strings: BoutiqueStrings;
}> = ({ isOpen, receipt, branchName, businessName, onClose, strings }) => {
  const businessCurrency = useBusinessCurrency();
  if (!receipt) return null;
  return (
    <BoutiqueModalFrame
      isOpen={isOpen}
      onClose={onClose}
      title={strings.printModalTitle}
      maxWidthClass="max-w-sm"
      isPrintModal={true}
    >
      <div className="flex flex-col gap-3">
        <div className="printable-document print-format-80mm p-4 rounded-[12px] bg-[#FFFFFF] text-[#111111] border border-[var(--atr-line)] font-mono text-[12px] leading-relaxed shadow-xs print:border-0 print:shadow-none print:p-2">
          <div className="text-center border-b border-dashed border-neutral-300 pb-2 mb-2">
            <div className="font-bold text-[14px] uppercase">{businessName}</div>
            <div className="text-neutral-600">{branchName}</div>
            <div className="mt-1">
              {strings.ticketTitle} {strings.ticketNumberPrefix} {receipt.ticketNo} ·{' '}
              {new Date(receipt.createdAt).toLocaleString('fr-FR')}
            </div>
            <div>{receipt.customerName}</div>
          </div>

          <div className="flex flex-col gap-1 border-b border-dashed border-neutral-300 pb-2 mb-2">
            {receipt.items.map((it, idx) => (
              <div key={idx} className="flex justify-between gap-2">
                <span className="truncate">
                  {it.quantity}× {it.productName}
                  {it.discountLabel ? ` (${it.discountLabel})` : ''}
                </span>
                <span className="shrink-0 tabular-nums">
                  {it.totalPrice.toLocaleString('fr-FR')}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-0.5">
            <div className="flex justify-between">
              <span>{strings.subtotal}</span>
              <span className="tabular-nums">{formatMoney(receipt.subtotal, businessCurrency)}</span>
            </div>
            {receipt.discountAmount > 0 && (
              <div className="flex justify-between">
                <span>{strings.discounts}</span>
                <span className="tabular-nums">
                  −{formatMoney(receipt.discountAmount, businessCurrency)}
                </span>
              </div>
            )}
            <div className="flex justify-between font-bold text-[14px] pt-1 border-t border-neutral-300 mt-1">
              <span>{strings.totalToPay}</span>
              <span className="tabular-nums">
                {formatMoney(receipt.totalAmount, businessCurrency)}
              </span>
            </div>
            {receipt.amountTendered != null && receipt.amountTendered > 0 && (
              <>
                <div className="flex justify-between text-neutral-600">
                  <span>{strings.receivedDzd}</span>
                  <span>{formatMoney(receipt.amountTendered, businessCurrency)}</span>
                </div>
                <div className="flex justify-between text-neutral-600">
                  <span>{strings.changeDue}</span>
                  <span>{formatMoney(receipt.changeGiven || 0, businessCurrency)}</span>
                </div>
              </>
            )}
            {receipt.note && (
              <div className="mt-2 pt-1 border-t border-dashed border-neutral-300 text-neutral-600">
                {receipt.note}
              </div>
            )}
          </div>
        </div>

        <div className="sticky bottom-0 bg-[var(--card)] flex justify-end gap-2 pt-3 border-t border-[var(--atr-divider)] print:hidden">
          <AtriumButton variant="secondary" size="sm" onClick={onClose}>
            {strings.close}
          </AtriumButton>
          <AtriumButton
            variant="primary"
            size="sm"
            icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
            onClick={() =>
              printActivePrintModal({
                title: 'Ticket de Caisse 80mm',
                format: '80mm',
              })
            }
          >
            {strings.printNow}
          </AtriumButton>
        </div>
      </div>
    </BoutiqueModalFrame>
  );
};
