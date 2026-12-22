import React, { useMemo, useState } from 'react';
import {
  Percent,
  Gift,
  Pause,
  RotateCcw,
  FileText,
  Hash,
  Undo2,
  Printer,
  Banknote,
  CreditCard,
  Check,
  Trash2,
  LockOpen,
} from 'lucide-react';
import { AtriumButton } from '../../ui/AtriumButton';
import { LiveSegmentedControl } from '../../ui/live/LiveSegmentedControl';
import type {
  BoutiqueHeldTicketLocal,
  BoutiquePaymentMode,
} from './boutiqueTypes';
import type { BoutiqueStrings } from './boutiqueI18n';
import { formatMoney } from '../../../utils/rules';
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';

export interface ActionsPaymentPanelProps {
  hasCartItems: boolean;
  totalToPay: number;
  ticketDiscountPct: number;
  onChangeTicketDiscountPct: (pct: number) => void;
  onGiveSelectedFree: () => void;
  onHoldTicket: () => void;
  heldTickets: BoutiqueHeldTicketLocal[];
  onRecallHeldTicket: (heldId: string) => void;
  onDeleteHeldTicket: (heldId: string) => void;
  onOpenNoteModal: () => void;
  onOpenQtyModal: () => void;
  onOpenReturnModal: () => void;
  onOpenPrintModal: () => void;
  canSettleCash: boolean;
  paymentMode: BoutiquePaymentMode;
  onChangePaymentMode: (mode: BoutiquePaymentMode) => void;
  supportExtendedMethods?: boolean;
  hasBoundCustomer?: boolean;
  customerWalletDzd?: number;
  onOpenSplitModal?: () => void;
  requiresCashSession?: boolean;
  isCashSessionOpen?: boolean;
  onOpenCashSession?: (openingFloatDzd: number) => void;
  onCharge: (tenderedDzd: number, changeDueDzd: number) => void;
  onSendOrderOnly?: () => void;
  strings: BoutiqueStrings;
}

export const ActionsPaymentPanel: React.FC<ActionsPaymentPanelProps> = React.memo(
  ({
    hasCartItems,
    totalToPay,
    ticketDiscountPct,
    onChangeTicketDiscountPct,
    onGiveSelectedFree,
    onHoldTicket,
    heldTickets,
    onRecallHeldTicket,
    onDeleteHeldTicket,
    onOpenNoteModal,
    onOpenQtyModal,
    onOpenReturnModal,
    onOpenPrintModal,
    canSettleCash,
    paymentMode,
    onChangePaymentMode,
    supportExtendedMethods = false,
    hasBoundCustomer = false,
    customerWalletDzd = 0,
    onOpenSplitModal,
    requiresCashSession = false,
    isCashSessionOpen = true,
    onOpenCashSession,
    onCharge,
    onSendOrderOnly,
    strings,
  }) => {
    const businessCurrency = useBusinessCurrency();
    const [discDrawerOpen, setDiscDrawerOpen] = useState(false);
    const [recallDrawerOpen, setRecallDrawerOpen] = useState(false);
    const [tenderedInput, setTenderedInput] = useState('');
    const [openingFloatInput, setOpeningFloatInput] = useState('5000');

    const numericTendered = parseInt(tenderedInput, 10) || 0;
    const changeDue = numericTendered >= totalToPay ? numericTendered - totalToPay : 0;

    const quickCashOptions = useMemo(() => {
      if (totalToPay <= 0) return [];
      const candidates = [
        totalToPay,
        Math.ceil(totalToPay / 500) * 500,
        Math.ceil(totalToPay / 1000) * 1000,
        Math.ceil(totalToPay / 5000) * 5000,
      ].filter((v) => v >= totalToPay && v > 0);
      const unique = candidates.filter((v, idx) => candidates.indexOf(v) === idx).slice(0, 4);
      return unique.map((v) => ({
        value: v,
        label: v === totalToPay ? strings.exactAmount : v.toLocaleString('fr-FR'),
      }));
    }, [totalToPay, strings.exactAmount]);

    const isCashMode = paymentMode === 'Cash';
    const isCibMode = paymentMode === 'Card';
    const drawerBlocked = Boolean(requiresCashSession && !isCashSessionOpen && isCashMode);
    const cashUnderTendered =
      isCashMode && numericTendered > 0 && numericTendered < totalToPay;
    const cantPay = !hasCartItems || totalToPay < 0 || cashUnderTendered || drawerBlocked;

    const segmentedPrimaryValue = isCashMode ? 'Cash' : 'Card';

    const handleRecallClick = () => {
      if (heldTickets.length === 1 && !hasCartItems) {
        onRecallHeldTicket(heldTickets[0].id);
        return;
      }
      if (heldTickets.length > 0) {
        setRecallDrawerOpen((prev) => !prev);
      }
    };

    const handleCheckoutSubmit = () => {
      if (!canSettleCash && onSendOrderOnly) {
        onSendOrderOnly();
        return;
      }
      const paid = isCashMode
        ? numericTendered > 0
          ? numericTendered
          : totalToPay
        : totalToPay;
      onCharge(paid, isCashMode ? Math.max(0, paid - totalToPay) : 0);
      setTenderedInput('');
      setDiscDrawerOpen(false);
    };

    return (
      <aside
        aria-label={`${strings.actionsTitle} & ${strings.paymentTitle}`}
        className="boutique-caisse-actions-aside flex-1 min-h-0 md:overflow-hidden flex flex-col gap-2.5 xl:gap-3"
      >
        {/* 2x4 Actions Keypad Card */}
        <div
          data-sq="card"
          data-sq-border="solid"
          className="boutique-caisse-actions-card relative shrink-0 rounded-[var(--r-card,16px)] bg-[var(--card)] border border-[var(--line)] p-3 xl:p-3.5 flex flex-col gap-2"
        >
          <span className="font-condensed font-semibold text-[13px] tracking-[0.14em] uppercase text-[var(--muted)]">
            {strings.actionsTitle}
          </span>

          {discDrawerOpen && (
            <div className="md:absolute md:inset-x-3 md:top-9 md:z-20 md:shadow-lg p-2.5 rounded-[12px] bg-[var(--card)] border border-[var(--pri)] flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <small className="text-[12px] font-semibold text-[var(--muted)]">
                  {strings.ticketDiscountTitle}
                </small>
                <button
                  type="button"
                  data-no-liquid="true"
                  aria-label="Fermer"
                  onClick={() => setDiscDrawerOpen(false)}
                  className="w-6 h-6 rounded-[6px] grid place-items-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--chip)] cursor-pointer"
                >
                  ×
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[5, 10, 15, 20].map((v) => (
                  <button
                    key={v}
                    type="button"
                    data-no-liquid="true"
                    aria-pressed={ticketDiscountPct === v}
                    onClick={() => {
                      onChangeTicketDiscountPct(ticketDiscountPct === v ? 0 : v);
                      setDiscDrawerOpen(false);
                    }}
                    className={`h-[32px] px-2.5 rounded-[9px] border text-[12.5px] font-medium cursor-pointer ${
                      ticketDiscountPct === v
                        ? 'bg-[var(--pri)] border-[var(--pri)] text-[var(--on-pri)]'
                        : 'bg-[var(--card)] border-[var(--line)] text-[var(--ink)] hover:border-[var(--pri)]'
                    }`}
                  >
                    {v} %
                  </button>
                ))}
                <button
                  type="button"
                  data-no-liquid="true"
                  aria-pressed={ticketDiscountPct === 0}
                  onClick={() => {
                    onChangeTicketDiscountPct(0);
                    setDiscDrawerOpen(false);
                  }}
                  className={`h-[32px] px-2.5 rounded-[9px] border text-[12.5px] font-medium cursor-pointer ${
                    ticketDiscountPct === 0
                      ? 'bg-[var(--pri)] border-[var(--pri)] text-[var(--on-pri)]'
                      : 'bg-[var(--card)] border-[var(--line)] text-[var(--ink)]'
                  }`}
                >
                  {strings.noDiscount}
                </button>
              </div>
            </div>
          )}

          {recallDrawerOpen && heldTickets.length > 0 && (
            <div className="md:absolute md:inset-x-3 md:top-9 md:z-20 md:shadow-lg p-2.5 rounded-[12px] bg-[var(--card)] border border-[var(--pri)] flex flex-col gap-1.5 max-h-[190px] overflow-y-auto">
              <div className="flex items-center justify-between gap-2">
                <small className="text-[12px] font-semibold text-[var(--text-2)]">
                  {strings.heldTicketsTitle}
                </small>
                <button
                  type="button"
                  data-no-liquid="true"
                  aria-label="Fermer"
                  onClick={() => setRecallDrawerOpen(false)}
                  className="w-6 h-6 rounded-[6px] grid place-items-center text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--atr-soft)] cursor-pointer"
                >
                  ×
                </button>
              </div>
              {heldTickets.map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between gap-2 p-2 rounded-[9px] bg-[var(--atr-bg)] border border-[var(--atr-line)]"
                >
                  <button
                    type="button"
                    data-no-liquid="true"
                    onClick={() => {
                      onRecallHeldTicket(h.id);
                      setRecallDrawerOpen(false);
                    }}
                    className="flex-1 text-start min-w-0 bg-transparent border-0 p-0 cursor-pointer"
                  >
                    <span className="block text-[12.5px] font-semibold text-[var(--text-1)] truncate">
                      {h.referenceName}
                    </span>
                    <span className="block text-[12px] text-[var(--text-2)] tabular-nums">
                      {h.lines.reduce((s, l) => s + l.quantity, 0)} art.
                    </span>
                  </button>
                  <button
                    type="button"
                    data-no-liquid="true"
                    aria-label={strings.discardTicket}
                    onClick={() => onDeleteHeldTicket(h.id)}
                    className="w-7 h-7 rounded-[7px] grid place-items-center text-[var(--atr-danger)] hover:bg-[var(--atr-soft)] cursor-pointer shrink-0"
                  >
                    <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* 2x4 Grid */}
          <div className="grid grid-cols-2 gap-1.5 xl:gap-2">
            <button
              type="button"
              data-no-liquid="true"
              aria-pressed={discDrawerOpen}
              onClick={() => {
                setRecallDrawerOpen(false);
                setDiscDrawerOpen((p) => !p);
              }}
              className={`boutique-action-btn h-[46px] xl:h-[52px] px-2 xl:px-2.5 rounded-[10px] border flex items-center gap-2 text-[12.5px] xl:text-[13px] font-medium text-start cursor-pointer transition-colors ${
                discDrawerOpen || ticketDiscountPct > 0
                  ? 'bg-[var(--pri)] border-[var(--pri)] text-[var(--on-pri)]'
                  : 'bg-[var(--card)] border-[var(--line)] text-[var(--ink)] hover:border-[var(--pri)]'
              }`}
            >
              <span
                className={`w-7 h-7 xl:w-8 xl:h-8 rounded-[8px] grid place-items-center shrink-0 ${
                  discDrawerOpen || ticketDiscountPct > 0 ? 'bg-[var(--on-pri)]/15' : 'bg-[var(--chip)]'
                }`}
              >
                <Percent size={16} strokeWidth={2} aria-hidden="true" />
              </span>
              <span className="truncate">{strings.actDiscount}</span>
            </button>

            <button
              type="button"
              data-no-liquid="true"
              onClick={onGiveSelectedFree}
              className="boutique-action-btn h-[46px] xl:h-[52px] px-2 xl:px-2.5 rounded-[10px] border border-[var(--line)] bg-[var(--card)] hover:border-[var(--pri)] text-[var(--ink)] flex items-center gap-2 text-[12.5px] xl:text-[13px] font-medium text-start cursor-pointer"
            >
              <span className="w-7 h-7 xl:w-8 xl:h-8 rounded-[8px] grid place-items-center shrink-0 bg-[var(--chip)]">
                <Gift size={16} strokeWidth={2} aria-hidden="true" />
              </span>
              <span className="truncate">{strings.actFree}</span>
            </button>

            <button
              type="button"
              data-no-liquid="true"
              disabled={!hasCartItems}
              onClick={onHoldTicket}
              className="boutique-action-btn h-[46px] xl:h-[52px] px-2 xl:px-2.5 rounded-[10px] border border-[var(--line)] bg-[var(--card)] hover:border-[var(--pri)] text-[var(--ink)] flex items-center gap-2 text-[12.5px] xl:text-[13px] font-medium text-start cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <span className="w-7 h-7 xl:w-8 xl:h-8 rounded-[8px] grid place-items-center shrink-0 bg-[var(--chip)]">
                <Pause size={16} strokeWidth={2} aria-hidden="true" />
              </span>
              <span className="truncate">{strings.actHold}</span>
            </button>

            <button
              type="button"
              data-no-liquid="true"
              disabled={heldTickets.length === 0}
              onClick={() => {
                setDiscDrawerOpen(false);
                handleRecallClick();
              }}
              className="boutique-action-btn relative h-[46px] xl:h-[52px] px-2 xl:px-2.5 rounded-[10px] border border-[var(--line)] bg-[var(--card)] hover:border-[var(--pri)] text-[var(--ink)] flex items-center gap-2 text-[12.5px] xl:text-[13px] font-medium text-start cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <span className="w-7 h-7 xl:w-8 xl:h-8 rounded-[8px] grid place-items-center shrink-0 bg-[var(--chip)]">
                <RotateCcw size={16} strokeWidth={2} aria-hidden="true" />
              </span>
              <span className="truncate">{strings.actRecall}</span>
              {heldTickets.length > 0 && (
                <span className="absolute -top-1.5 -end-1.5 min-w-[20px] h-[20px] px-1 rounded-[6px] bg-[var(--ink)] text-[var(--app)] text-[11px] font-semibold leading-[20px] text-center tabular-nums">
                  {heldTickets.length}
                </span>
              )}
            </button>

            <button
              type="button"
              data-no-liquid="true"
              onClick={onOpenNoteModal}
              className="boutique-action-btn h-[46px] xl:h-[52px] px-2 xl:px-2.5 rounded-[10px] border border-[var(--line)] bg-[var(--card)] hover:border-[var(--pri)] text-[var(--ink)] flex items-center gap-2 text-[12.5px] xl:text-[13px] font-medium text-start cursor-pointer"
            >
              <span className="w-7 h-7 xl:w-8 xl:h-8 rounded-[8px] grid place-items-center shrink-0 bg-[var(--chip)]">
                <FileText size={16} strokeWidth={2} aria-hidden="true" />
              </span>
              <span className="truncate">{strings.actNote}</span>
            </button>

            <button
              type="button"
              data-no-liquid="true"
              onClick={onOpenQtyModal}
              className="boutique-action-btn h-[46px] xl:h-[52px] px-2 xl:px-2.5 rounded-[10px] border border-[var(--line)] bg-[var(--card)] hover:border-[var(--pri)] text-[var(--ink)] flex items-center gap-2 text-[12.5px] xl:text-[13px] font-medium text-start cursor-pointer"
            >
              <span className="w-7 h-7 xl:w-8 xl:h-8 rounded-[8px] grid place-items-center shrink-0 bg-[var(--chip)]">
                <Hash size={16} strokeWidth={2} aria-hidden="true" />
              </span>
              <span className="truncate">{strings.actQuantity}</span>
            </button>

            {canSettleCash && (
              <button
                type="button"
                data-no-liquid="true"
                onClick={onOpenReturnModal}
                className="boutique-action-btn h-[46px] xl:h-[52px] px-2 xl:px-2.5 rounded-[10px] border border-[var(--line)] bg-[var(--card)] hover:border-[var(--pri)] text-[var(--ink)] flex items-center gap-2 text-[12.5px] xl:text-[13px] font-medium text-start cursor-pointer"
              >
                <span className="w-7 h-7 xl:w-8 xl:h-8 rounded-[8px] grid place-items-center shrink-0 bg-[var(--chip)]">
                  <Undo2 size={16} strokeWidth={2} aria-hidden="true" />
                </span>
                <span className="truncate">{strings.actReturn}</span>
              </button>
            )}

            <button
              type="button"
              data-no-liquid="true"
              onClick={onOpenPrintModal}
              className="boutique-action-btn h-[46px] xl:h-[52px] px-2 xl:px-2.5 rounded-[10px] border border-[var(--line)] bg-[var(--card)] hover:border-[var(--pri)] text-[var(--ink)] flex items-center gap-2 text-[12.5px] xl:text-[13px] font-medium text-start cursor-pointer"
            >
              <span className="w-7 h-7 xl:w-8 xl:h-8 rounded-[8px] grid place-items-center shrink-0 bg-[var(--chip)]">
                <Printer size={16} strokeWidth={2} aria-hidden="true" />
              </span>
              <span className="truncate">{strings.actPrint}</span>
            </button>
          </div>
        </div>

        {/* Paiement Card */}
        <div
          data-sq="card"
          data-sq-border="solid"
          className="boutique-caisse-payment-card flex-1 min-h-0 rounded-[var(--r-card,16px)] bg-[var(--card)] border border-[var(--line)] p-3 xl:p-3.5 flex flex-col gap-2"
        >
          <span className="font-condensed font-semibold text-[13px] tracking-[0.14em] uppercase text-[var(--muted)]">
            {strings.paymentTitle}
          </span>

          {canSettleCash ? (
            <>
              <LiveSegmentedControl
                size={40}
                aria-label={strings.paymentTitle}
                className="w-full grid grid-cols-2"
                value={segmentedPrimaryValue}
                onChange={(val) =>
                  onChangePaymentMode(val === 'Card' ? 'Card' : 'Cash')
                }
                options={[
                  {
                    value: 'Cash',
                    label: strings.payCash,
                    icon: <Banknote size={16} strokeWidth={2} aria-hidden="true" />,
                  },
                  {
                    value: 'Card',
                    label: strings.payCib,
                    icon: <CreditCard size={16} strokeWidth={2} aria-hidden="true" />,
                  },
                ]}
              />

              {supportExtendedMethods && (
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    data-no-liquid="true"
                    onClick={() => onChangePaymentMode('BankTransfer')}
                    className={`h-[28px] px-2 rounded-[8px] border text-[12px] font-medium cursor-pointer ${
                      paymentMode === 'BankTransfer'
                        ? 'bg-[var(--pri)] border-[var(--pri)] text-[var(--on-pri)]'
                        : 'bg-[var(--app)] border-[var(--line)] text-[var(--muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {strings.payTransfer}
                  </button>
                  {hasBoundCustomer && (
                    <button
                      type="button"
                      data-no-liquid="true"
                      onClick={() => onChangePaymentMode('MemberBalance')}
                      className={`h-[28px] px-2 rounded-[8px] border text-[12px] font-medium cursor-pointer ${
                        paymentMode === 'MemberBalance'
                          ? 'bg-[var(--pri)] border-[var(--pri)] text-[var(--on-pri)]'
                          : 'bg-[var(--app)] border-[var(--line)] text-[var(--muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {strings.payWallet} ({customerWalletDzd.toLocaleString('fr-FR')})
                    </button>
                  )}
                  {onOpenSplitModal && (
                    <button
                      type="button"
                      data-no-liquid="true"
                      disabled={!hasCartItems}
                      onClick={onOpenSplitModal}
                      className="h-[28px] px-2 rounded-[8px] border border-[var(--line)] bg-[var(--app)] text-[12px] font-medium text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer disabled:opacity-40"
                    >
                      {strings.paySplit}
                    </button>
                  )}
                </div>
              )}

              {drawerBlocked && onOpenCashSession && (
                <div className="p-2 rounded-[11px] bg-[var(--wbg,rgba(232,179,63,0.18))] text-[var(--atr-warn,#8A5200)] dark:text-[#F0C25A] flex flex-col gap-1.5">
                  <span className="text-[12px] font-semibold">
                    {strings.drawerClosedWarning}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      value={openingFloatInput}
                      onChange={(e) => setOpeningFloatInput(e.target.value)}
                      placeholder={strings.openingFloatPlaceholder}
                      className="flex-1 min-w-0 h-[32px] px-2.5 rounded-[8px] bg-[var(--card)] border border-[var(--line)] text-[12.5px] font-mono text-[var(--ink)]"
                    />
                    <button
                      type="button"
                      data-no-liquid="true"
                      onClick={() =>
                        onOpenCashSession(Math.max(0, Number(openingFloatInput) || 0))
                      }
                      className="h-[32px] px-2.5 rounded-[8px] bg-[var(--pri)] hover:bg-[var(--pri-h)] text-[var(--on-pri)] text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
                    >
                      <LockOpen size={16} strokeWidth={2} aria-hidden="true" />
                      <span>{strings.openDrawerBtn}</span>
                    </button>
                  </div>
                </div>
              )}

              {isCashMode ? (
                <>
                  <div className="grid grid-cols-2 gap-2 items-end">
                    <label className="flex flex-col gap-1 text-[12px] font-medium text-[var(--text-2)]">
                      <span className="truncate">{strings.receivedDzd}</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={tenderedInput}
                        onChange={(e) =>
                          setTenderedInput(e.target.value.replace(/\D/g, ''))
                        }
                        placeholder={String(totalToPay)}
                        autoComplete="off"
                        className="boutique-pay-input w-full h-[40px] xl:h-[42px] px-2.5 rounded-[10px] border border-[var(--atr-line)] focus:border-[var(--brand-fill,#C9461F)] bg-[var(--atr-bg)] text-[13.5px] font-mono tabular-nums text-[var(--text-1)] outline-none"
                      />
                    </label>
                    <div className="flex flex-col gap-1 text-[12px] font-medium text-[var(--text-2)]">
                      <span className="truncate">{strings.changeDue}</span>
                      <strong className="boutique-pay-input h-[40px] xl:h-[42px] px-2.5 rounded-[10px] bg-[var(--atr-soft)] flex items-center text-[13.5px] font-mono tabular-nums text-[var(--text-1)] truncate">
                        {formatMoney(changeDue, businessCurrency)}
                      </strong>
                    </div>
                  </div>

                  {!drawerBlocked && quickCashOptions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {quickCashOptions.map((qa) => (
                        <button
                          key={qa.value}
                          type="button"
                          data-no-liquid="true"
                          onClick={() => setTenderedInput(String(qa.value))}
                          className="boutique-pay-chip h-[32px] xl:h-[34px] px-2.5 rounded-[9px] border border-[var(--line)] bg-[var(--card)] hover:border-[var(--pri)] text-[12px] font-medium tabular-nums text-[var(--ink)] cursor-pointer"
                        >
                          {qa.label}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              ) : isCibMode ? (
                <div className="p-2.5 rounded-[10px] bg-[var(--atr-soft)] text-[12px] text-[var(--text-2)]">
                  {strings.cibPrompt}
                </div>
              ) : null}

              <AtriumButton
                variant="primary"
                size="lg"
                disabled={cantPay}
                onClick={handleCheckoutSubmit}
                data-guide-action="pos-checkout"
                icon={<Check size={16} strokeWidth={2} aria-hidden="true" />}
                className="boutique-pay-cta w-full mt-auto !h-[52px] xl:!h-[56px] text-[15px] font-semibold"
              >
                {strings.chargeCta(totalToPay.toLocaleString('fr-FR'))}
              </AtriumButton>
            </>
          ) : (
            <AtriumButton
              variant="primary"
              size="lg"
              disabled={!hasCartItems}
              onClick={handleCheckoutSubmit}
              data-guide-action="pos-checkout"
              icon={<Check size={16} strokeWidth={2} aria-hidden="true" />}
              className="boutique-pay-cta w-full mt-auto !h-[52px] xl:!h-[56px] text-[15px] font-semibold"
            >
              {strings.sendToKitchenCta}
            </AtriumButton>
          )}
        </div>
      </aside>
    );
  }
);
ActionsPaymentPanel.displayName = 'ActionsPaymentPanel';
