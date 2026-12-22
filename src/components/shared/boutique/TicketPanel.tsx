import React, { useMemo, useState } from 'react';
import {
  Trash2,
  ChevronDown,
  Minus,
  Plus,
  X,
  Check,
  Search,
} from 'lucide-react';
import { EmptyState, EMPTY_STATE_ICONS } from '../../../atrium/components/EmptyState';
import { KineticEmptyStateMotion } from '../../ui/kinetic/KineticEmptyStateMotion';
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import { BoutiqueModalFrame } from './BoutiqueModals';
import type {
  BoutiqueCustomerOption,
  BoutiqueTicketLine,
} from './boutiqueTypes';
import type { BoutiqueStrings } from './boutiqueI18n';

const TONE_CLASSES: Record<'o' | 'b' | 'g' | 'y' | 'z', string> = {
  o: 'bg-[var(--pri)] text-[var(--on-pri)]',
  b: 'bg-[#3B82F6] text-white',
  g: 'bg-[#3CE085] text-[#0A0A0A]',
  y: 'bg-[#E8B33F] text-[#0A0A0A]',
  z: 'bg-[var(--atr-soft)] text-[var(--text-1)]',
};

interface TicketLineRowProps {
  line: BoutiqueTicketLine;
  isSelected: boolean;
  onSelect: (lineKey: string) => void;
  onStepQty: (lineKey: string, delta: number) => void;
  onToggleDiscount10: (lineKey: string) => void;
  onToggleFree: (lineKey: string) => void;
  onRemove: (lineKey: string) => void;
  strings: BoutiqueStrings;
  currency: string;
}

const TicketLineRow = React.memo<TicketLineRowProps>(
  ({
    line,
    isSelected,
    onSelect,
    onStepQty,
    onToggleDiscount10,
    onToggleFree,
    onRemove,
    strings,
    currency,
  }) => {
    const unitPrice =
      line.unitPriceOverride ??
      Math.max(0, line.item.priceDzd + (line.modifiersUnitDeltaDzd || 0));
    const gross = unitPrice * line.quantity;
    const pctDisc = Math.round((gross * (line.lineDiscountPct || 0)) / 100);
    const fixedDisc = line.lineDiscountFixedDzd || 0;
    const net = Math.max(0, gross - pctDisc - fixedDisc);
    const mono = (line.item.name || '?').trim().charAt(0).toUpperCase();
    const isFree = line.lineDiscountPct === 100;
    const hasTag = line.lineDiscountPct > 0 || fixedDisc > 0;
    const tagText = isFree
      ? strings.freeItem
      : fixedDisc > 0
      ? `−${fixedDisc.toLocaleString('fr-FR')} ${currency}`
      : `−${line.lineDiscountPct} %`;

    return (
      <div
        role="listitem"
        className={`grid grid-cols-[40px_minmax(0,1fr)_auto] gap-x-2.5 gap-y-1.5 items-center p-2.5 mb-1.5 rounded-[14px] border transition-colors ${
          isSelected
            ? 'bg-[var(--atr-bg)] border-[var(--brand-fill,#C9461F)]'
            : 'border-transparent hover:bg-[var(--atr-bg)]'
        }`}
      >
        <span
          aria-hidden="true"
          className="row-span-2 self-start w-[40px] h-[40px] rounded-[12px] grid place-items-center font-condensed font-semibold text-[16px] tracking-wider bg-[var(--pri)] text-[var(--on-pri)]"
        >
          {mono}
        </span>

        <button
          type="button"
          data-no-liquid="true"
          aria-expanded={isSelected}
          onClick={() => onSelect(line.lineKey)}
          className="border-0 bg-transparent p-0 text-start cursor-pointer min-w-0 block"
        >
          <strong className="block text-[14px] font-semibold leading-[1.25] text-[var(--text-1)] truncate">
            {line.item.name}
          </strong>
          {(line.variantLabel || line.notes) && (
            <span className="block text-[12px] text-[var(--text-2)] truncate">
              {[line.variantLabel, line.notes].filter(Boolean).join(' · ')}
            </span>
          )}
        </button>

        <span className="text-[14px] font-semibold text-end tabular-nums text-[var(--text-1)]">
          {net.toLocaleString('fr-FR')}
        </span>

        <span className="flex items-center gap-2 text-[12px] text-[var(--text-2)] min-w-0">
          <span className="tabular-nums">
            {unitPrice.toLocaleString('fr-FR')} × {line.quantity}
          </span>
          {hasTag && (
            <span className="inline-flex items-center h-[22px] px-2 rounded-[6px] text-[12px] font-semibold bg-[var(--ok-bg)] text-[var(--ok-fg)] whitespace-nowrap">
              {tagText}
            </span>
          )}
        </span>

        <span className="inline-flex items-center border border-[var(--line)] rounded-[10px] bg-[var(--card)]">
          <button
            type="button"
            data-no-liquid="true"
            aria-label={strings.removeLine}
            onClick={() => onStepQty(line.lineKey, -1)}
            className="w-10 h-10 grid place-items-center border-0 bg-transparent hover:bg-[var(--atr-hl)] rounded-[9px] text-[var(--ink)] cursor-pointer"
          >
            <Minus size={16} strokeWidth={2} aria-hidden="true" />
          </button>
          <span className="min-w-[26px] text-center text-[13px] font-medium tabular-nums text-[var(--ink)]">
            {line.quantity}
          </span>
          <button
            type="button"
            data-no-liquid="true"
            aria-label="+"
            onClick={() => onStepQty(line.lineKey, 1)}
            className="w-10 h-10 grid place-items-center border-0 bg-transparent hover:bg-[var(--atr-hl)] rounded-[9px] text-[var(--ink)] cursor-pointer"
          >
            <Plus size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </span>

        {isSelected && (
          <div className="col-span-full flex gap-2 pt-1.5 mt-0.5 border-t border-[var(--line)]">
            <button
              type="button"
              data-no-liquid="true"
              onClick={() => onToggleDiscount10(line.lineKey)}
              className={`flex-1 h-[36px] px-2 rounded-[10px] border text-[12.5px] font-medium cursor-pointer transition-colors ${
                line.lineDiscountPct === 10
                  ? 'bg-[var(--pri)] border-[var(--pri)] text-[var(--on-pri)]'
                  : 'bg-[var(--card)] border-[var(--line)] text-[var(--ink)] hover:border-[var(--pri)]'
              }`}
            >
              {strings.discount10}
            </button>
            <button
              type="button"
              data-no-liquid="true"
              onClick={() => onToggleFree(line.lineKey)}
              className={`flex-1 h-[36px] px-2 rounded-[10px] border text-[12.5px] font-medium cursor-pointer transition-colors ${
                isFree
                  ? 'bg-[var(--pri)] border-[var(--pri)] text-[var(--on-pri)]'
                  : 'bg-[var(--card)] border-[var(--line)] text-[var(--ink)] hover:border-[var(--pri)]'
              }`}
            >
              {strings.freeItem}
            </button>
            <button
              type="button"
              data-no-liquid="true"
              onClick={() => onRemove(line.lineKey)}
              className="flex-1 h-[36px] px-2 rounded-[10px] border border-[var(--line)] bg-[var(--card)] hover:border-[var(--atr-danger)] text-[var(--atr-danger)] text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
              <span>{strings.removeLine}</span>
            </button>
          </div>
        )}
      </div>
    );
  }
);
TicketLineRow.displayName = 'TicketLineRow';

export interface TicketPanelProps {
  ticketNo: string;
  lines: BoutiqueTicketLine[];
  selectedLineKey: string | null;
  onSelectLine: (lineKey: string) => void;
  onStepLineQty: (lineKey: string, delta: number) => void;
  onToggleLineDiscount10: (lineKey: string) => void;
  onToggleLineFree: (lineKey: string) => void;
  onRemoveLine: (lineKey: string) => void;
  onClearCart: () => void;
  customers: BoutiqueCustomerOption[];
  selectedCustomerId: string;
  onSelectCustomer: (customerId: string) => void;
  grossSubtotal: number;
  allDiscountAmount: number;
  taxAmount: number;
  totalToPay: number;
  ticketNote?: string;
  extraTicketHeaderSlot?: React.ReactNode;
  promotionsSlot?: React.ReactNode;
  rewardsSlot?: React.ReactNode;
  stylistOptions?: Array<{ id: string; name: string }>;
  selectedStylistId?: string;
  onSelectStylist?: (stylistId: string) => void;
  stylistLabel?: string;
  stylistPlaceholder?: string;
  strings: BoutiqueStrings;
}

export const TicketPanel: React.FC<TicketPanelProps> = React.memo(
  ({
    ticketNo,
    lines,
    selectedLineKey,
    onSelectLine,
    onStepLineQty,
    onToggleLineDiscount10,
    onToggleLineFree,
    onRemoveLine,
    onClearCart,
    customers,
    selectedCustomerId,
    onSelectCustomer,
    grossSubtotal,
    allDiscountAmount,
    taxAmount,
    totalToPay,
    ticketNote,
    extraTicketHeaderSlot,
    promotionsSlot,
    rewardsSlot,
    stylistOptions,
    selectedStylistId = '',
    onSelectStylist,
    stylistLabel = 'Styliste',
    stylistPlaceholder = 'Sans attribution',
    strings,
  }) => {
    const businessCurrency = useBusinessCurrency();
    const [customerModalOpen, setCustomerModalOpen] = useState(false);
    const [customerQuery, setCustomerQuery] = useState('');

    const itemCount = useMemo(
      () => lines.reduce((sum, l) => sum + l.quantity, 0),
      [lines]
    );

    const boundCustomer = useMemo(
      () => customers.find((c) => c.id === selectedCustomerId) || null,
      [customers, selectedCustomerId]
    );

    const filteredCustomers = useMemo(() => {
      const q = customerQuery.trim().toLowerCase();
      if (!q) return customers.slice(0, 60);
      return customers
        .filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.subtitle.toLowerCase().includes(q) ||
            (c.phone && c.phone.toLowerCase().includes(q))
        )
        .slice(0, 60);
    }, [customers, customerQuery]);

    return (
      <section
        aria-label={strings.ticketTitle}
        data-sq="card"
        data-sq-border="solid"
        className="boutique-caisse-ticket h-full min-h-0 flex flex-col rounded-[var(--r-card,16px)] bg-[var(--card)] border border-[var(--line)] overflow-hidden"
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between px-4 pt-3.5 pb-2.5 gap-2">
          <h2 className="m-0 text-[17px] font-semibold flex items-center gap-2 text-[var(--text-1)]">
            <span>{strings.ticketTitle}</span>
            <span className="font-mono text-[12px] font-medium text-[var(--text-2)]">
              {strings.ticketNumberPrefix} {ticketNo}
            </span>
            <span className="inline-block min-w-[22px] h-[22px] px-1.5 rounded-[7px] bg-[var(--atr-soft)] text-[12px] font-semibold leading-[22px] text-center tabular-nums text-[var(--text-1)]">
              {itemCount}
            </span>
          </h2>

          <div className="flex items-center gap-1.5">
            {extraTicketHeaderSlot}
            <button
              type="button"
              data-no-liquid="true"
              disabled={lines.length === 0}
              onClick={onClearCart}
              className="h-[32px] px-2.5 rounded-[9px] bg-[var(--atr-soft)] border border-[var(--atr-line)] text-[12.5px] font-medium text-[var(--text-1)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed hover:border-[var(--brand-fill,#C9461F)]"
            >
              <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
              <span>{strings.clearCart}</span>
            </button>
          </div>
        </div>

        {/* Bound Member / Customer Card */}
        <button
          type="button"
          data-no-liquid="true"
          data-sq="row"
          data-sq-border="solid"
          onClick={() => setCustomerModalOpen(true)}
          className="shrink-0 mx-3 mb-1.5 px-3 py-2.5 rounded-[12px] bg-[var(--atr-bg)] border border-[var(--atr-line)] hover:border-[var(--brand-fill,#C9461F)] flex items-center gap-3 text-start cursor-pointer transition-colors"
        >
          <span
            aria-hidden="true"
            className={`w-[40px] h-[40px] rounded-[12px] grid place-items-center shrink-0 font-condensed font-semibold text-[16px] ${
              boundCustomer ? TONE_CLASSES[boundCustomer.tone] : TONE_CLASSES.z
            }`}
          >
            {boundCustomer ? boundCustomer.mono : 'PL'}
          </span>
          <span className="flex-1 min-w-0 flex flex-col">
            <strong className="text-[14px] font-semibold text-[var(--text-1)] truncate">
              {boundCustomer ? boundCustomer.name : strings.walkInTitle}
            </strong>
            <small className="text-[12px] text-[var(--text-2)] truncate">
              {boundCustomer ? boundCustomer.subtitle : strings.walkInSub}
            </small>
          </span>
          <span className="text-[12px] font-semibold text-[var(--text-1)] inline-flex items-center gap-1 shrink-0">
            <span>{strings.changeCustomer}</span>
            <ChevronDown size={16} strokeWidth={2} aria-hidden="true" />
          </span>
        </button>

        {stylistOptions && stylistOptions.length > 0 && onSelectStylist && (
          <div className="shrink-0 mx-3 mb-1.5 px-3 py-1.5 rounded-[10px] bg-[var(--atr-bg)] border border-[var(--atr-line)] flex items-center justify-between gap-2">
            <label
              htmlFor="ticket-stylist-select"
              className="text-[12px] font-medium text-[var(--text-2)] shrink-0"
            >
              {stylistLabel}
            </label>
            <select
              id="ticket-stylist-select"
              value={selectedStylistId}
              onChange={(e) => onSelectStylist(e.target.value)}
              className="flex-1 min-w-0 bg-transparent border-0 outline-none text-[12.5px] font-semibold text-[var(--text-1)] text-end cursor-pointer"
            >
              <option value="">{stylistPlaceholder}</option>
              {stylistOptions.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {ticketNote && ticketNote.trim() && (
          <div className="mx-3 mb-1.5 px-3 py-1.5 rounded-[10px] bg-[var(--atr-soft)] text-[12px] text-[var(--text-2)] truncate">
            {ticketNote}
          </div>
        )}

        {/* Scrollable Lines */}
        <div
          role="list"
          aria-label={strings.ticketTitle}
          className="flex-1 min-h-0 overflow-y-auto px-3 py-1"
        >
          {lines.length === 0 ? (
            <div className="h-full min-h-[180px] flex flex-col justify-center py-2">
              <KineticEmptyStateMotion
                motionKey={`ticket-empty-${strings.emptyTicketTitle}`}
                className="justify-center"
              >
                <EmptyState
                  variant="compact"
                  tone="neutral"
                  icon={<EMPTY_STATE_ICONS.Receipt />}
                  title={strings.emptyTicketTitle}
                  description={strings.emptyTicketDesc}
                />
              </KineticEmptyStateMotion>
            </div>
          ) : (
            lines.map((line) => (
              <TicketLineRow
                key={line.lineKey}
                line={line}
                isSelected={selectedLineKey === line.lineKey}
                onSelect={onSelectLine}
                onStepQty={onStepLineQty}
                onToggleDiscount10={onToggleLineDiscount10}
                onToggleFree={onToggleLineFree}
                onRemove={onRemoveLine}
                strings={strings}
                currency={businessCurrency}
              />
            ))
          )}
        </div>

        {promotionsSlot && (
          <div className="shrink-0 px-3 pb-2">{promotionsSlot}</div>
        )}

        {rewardsSlot && (
          <div className="shrink-0 px-3 pb-2">{rewardsSlot}</div>
        )}

        {/* Summary Footer */}
        <div className="shrink-0 px-4 pt-3 pb-4 border-t border-[var(--atr-line)] flex flex-col gap-1.5">
          <div className="flex justify-between text-[13px] text-[var(--text-2)]">
            <span>{strings.subtotal}</span>
            <span className="font-mono tabular-nums">
              {grossSubtotal.toLocaleString('fr-FR')} {businessCurrency}
            </span>
          </div>

          {allDiscountAmount > 0 && (
            <div className="flex justify-between text-[13px] text-[var(--ok-fg)]">
              <span>{strings.discounts}</span>
              <span className="font-mono tabular-nums">
                −{allDiscountAmount.toLocaleString('fr-FR')} {businessCurrency}
              </span>
            </div>
          )}

          {taxAmount > 0 && (
            <div className="flex justify-between text-[12px] text-[var(--text-2)]">
              <span>{strings.taxLabel}</span>
              <span className="font-mono tabular-nums">
                {taxAmount.toLocaleString('fr-FR')} {businessCurrency}
              </span>
            </div>
          )}

          <div className="flex items-baseline justify-between mt-1 gap-2">
            <span className="font-condensed font-semibold text-[13px] tracking-[0.14em] uppercase text-[var(--text-2)] shrink-0">
              {strings.totalToPay}
            </span>
            <span className="font-condensed font-bold text-[clamp(32px,3.1vw,52px)] leading-none tabular-nums text-[var(--text-1)] truncate">
              {totalToPay.toLocaleString('fr-FR')}
              <small className="ms-1.5 text-[clamp(14px,1.2vw,18px)] font-semibold text-[var(--text-2)]">
                {businessCurrency}
              </small>
            </span>
          </div>
        </div>

        {/* Searchable Member / Client Picker Modal */}
        <BoutiqueModalFrame
          isOpen={customerModalOpen}
          onClose={() => setCustomerModalOpen(false)}
          title={strings.selectCustomerTitle}
          maxWidthClass="max-w-md"
        >
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2 px-3 h-[40px] rounded-[10px] border border-[var(--atr-line)] bg-[var(--atr-bg)]">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--text-2)]"><Search size={20} strokeWidth={1.8} aria-hidden="true" /></span>
              <input
                type="search"
                value={customerQuery}
                onChange={(e) => setCustomerQuery(e.target.value)}
                placeholder={strings.searchCustomerPlaceholder}
                autoFocus
                className="flex-1 bg-transparent border-0 outline-none text-[13.5px] text-[var(--text-1)]"
              />
            </div>

            <div className="max-h-[340px] overflow-y-auto flex flex-col gap-1.5">
              <button
                type="button"
                data-no-liquid="true"
                onClick={() => {
                  onSelectCustomer('');
                  setCustomerModalOpen(false);
                }}
                className={`w-full p-2.5 rounded-[12px] border flex items-center gap-3 text-start cursor-pointer ${
                  selectedCustomerId === ''
                    ? 'bg-[var(--atr-hl)] border-[var(--pri)]'
                    : 'bg-[var(--card)] border-[var(--line)] hover:border-[var(--pri)]'
                }`}
              >
                <span className="w-9 h-9 rounded-[10px] grid place-items-center font-condensed font-semibold bg-[var(--chip)] text-[var(--ink)]">
                  PL
                </span>
                <span className="flex-1 min-w-0">
                  <strong className="block text-[14px] font-semibold text-[var(--ink)]">
                    {strings.walkInTitle}
                  </strong>
                  <small className="block text-[12px] text-[var(--muted)]">
                    {strings.walkInSub}
                  </small>
                </span>
                {selectedCustomerId === '' && (
                  <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Check size={16} strokeWidth={2} aria-hidden="true" /></span>
                )}
              </button>

              {filteredCustomers.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  data-no-liquid="true"
                  onClick={() => {
                    onSelectCustomer(c.id);
                    setCustomerModalOpen(false);
                  }}
                  className={`w-full p-2.5 rounded-[12px] border flex items-center gap-3 text-start cursor-pointer ${
                    selectedCustomerId === c.id
                      ? 'bg-[var(--atr-hl)] border-[var(--pri)]'
                      : 'bg-[var(--card)] border-[var(--line)] hover:border-[var(--pri)]'
                  }`}
                >
                  <span
                    className={`w-9 h-9 rounded-[10px] grid place-items-center font-condensed font-semibold ${TONE_CLASSES[c.tone]}`}
                  >
                    {c.mono}
                  </span>
                  <span className="flex-1 min-w-0">
                    <strong className="block text-[14px] font-semibold text-[var(--ink)] truncate">
                      {c.name}
                    </strong>
                    <small className="block text-[12px] text-[var(--muted)] truncate">
                      {c.subtitle}
                    </small>
                  </span>
                  {selectedCustomerId === c.id && (
                    <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Check size={16} strokeWidth={2} aria-hidden="true" /></span>
                  )}
                </button>
              ))}

              {filteredCustomers.length === 0 && (
                <div className="pt-1">
                  <KineticEmptyStateMotion
                    motionKey={`cust-empty-${customerQuery.trim()}`}
                    className="h-auto"
                  >
                    <EmptyState
                      variant="compact"
                      tone="neutral"
                      icon={<EMPTY_STATE_ICONS.MagnifyingGlass />}
                      title={strings.emptyCustomersTitle}
                      description={strings.emptyCustomersDesc}
                      primaryAction={
                        customerQuery.trim().length > 0
                          ? {
                              label: strings.clearSearch,
                              icon: <EMPTY_STATE_ICONS.X />,
                              onClick: () => setCustomerQuery(''),
                            }
                          : undefined
                      }
                    />
                  </KineticEmptyStateMotion>
                </div>
              )}
            </div>
          </div>
        </BoutiqueModalFrame>
      </section>
    );
  }
);
TicketPanel.displayName = 'TicketPanel';
