import React, { useEffect, useRef, useState } from 'react';
import { Clock, Minus, Plus, ShoppingBag, UserCheck, X } from 'lucide-react';
import type { SiteCatalogItem, WebsiteLanguage } from '../../types';
import { formatMoney, getWebsiteStrings } from '../resources/i18n';
import { useDialogFocusTrap } from './useDialogFocusTrap';

export type ItemDetailPayload =
  | {
      kind: 'listing';
      id: string;
      title: string;
      description?: string;
      badge?: string;
      priceLabel: string;
      imageUrl?: string;
      svgHtml?: string;
      available: boolean;
      canAddCart: boolean;
      catalogItem: SiteCatalogItem;
    }
  | {
      kind: 'plan';
      id: string;
      title: string;
      priceLabel: string | null;
      billingCycleLabel?: string;
      perks: string[];
      featured?: boolean;
      svgHtml?: string;
    }
  | {
      kind: 'price_row';
      id: string;
      title: string;
      description?: string;
      priceLabel: string;
      tiers?: Array<{ label: string; price: string }>;
      svgHtml?: string;
    }
  | {
      kind: 'slot';
      day: string;
      time: string;
      activity: string;
      coach?: string;
      svgHtml?: string;
    }
  | {
      kind: 'team';
      id: string;
      name: string;
      role?: string;
      imageUrl?: string;
      initials: string;
    };

interface ItemDetailModalProps {
  open: boolean;
  item: ItemDetailPayload | null;
  lang: WebsiteLanguage;
  accentHex: string;
  onClose: () => void;
  onAddCatalogQty: (item: SiteCatalogItem, qty: number) => void;
  onSelectAndScroll: (patch: {
    itemId?: string;
    itemTitle?: string;
    staffName?: string;
    notes?: string;
    targetStep?: 1 | 2 | 3;
  }) => void;
}

export const ItemDetailModal: React.FC<ItemDetailModalProps> = ({
  open,
  item,
  lang,
  onClose,
  onAddCatalogQty,
  onSelectAndScroll,
}) => {
  const s = getWebsiteStrings(lang);
  const isRtl = lang === 'ar';
  const [qty, setQty] = useState(1);
  const panelRef = useRef<HTMLDivElement | null>(null);
  useDialogFocusTrap(open, panelRef, onClose);

  useEffect(() => {
    setQty(1);
  }, [item]);

  const headingFont = isRtl ? "'Cairo', sans-serif" : "'Barlow Condensed', sans-serif";

  const renderBody = () => {
    if (!item) return null;

    const visualHeader = () => {
      if (item.kind === 'team') {
        return (
          <div
            className="relative px-6 py-6 flex items-center gap-4 border-b"
            style={{
              backgroundColor: 'var(--site-alt, #F4EDE5)',
              borderColor: 'var(--site-line, #E4DCD5)',
            }}
          >
            {item.imageUrl ? (
              <img
                src={item.imageUrl}
                alt={item.name}
                className="w-20 h-20 rounded-full object-cover border-2 shrink-0"
                style={{ borderColor: 'var(--a)' }}
              />
            ) : (
              <div
                className="w-20 h-20 rounded-full flex items-center justify-center font-bold text-2xl shrink-0"
                style={{ backgroundColor: 'var(--a)', color: 'var(--a-fg, #FFFFFF)', fontFamily: headingFont }}
              >
                {item.initials}
              </div>
            )}
            <div className="min-w-0">
              <div className="text-xs font-bold uppercase tracking-wider opacity-75">
                {s.stepStaff}
              </div>
              <h3
                className="text-2xl font-bold uppercase tracking-wide mt-0.5"
                style={{ fontFamily: headingFont }}
              >
                {item.name}
              </h3>
              {item.role && <p className="text-sm opacity-80 mt-1">{item.role}</p>}
            </div>
          </div>
        );
      }

      const imageUrl = item.kind === 'listing' ? item.imageUrl : undefined;
      const svgHtml = item.svgHtml;

      return (
        <div className="relative h-48 w-full bg-[#0E0B0A] overflow-hidden shrink-0">
          {imageUrl ? (
            <img
              src={imageUrl}
              alt={item.kind === 'slot' ? item.activity : item.title}
              className="w-full h-full object-cover"
            />
          ) : svgHtml ? (
            <div
              className="w-full h-full flex items-center justify-center"
              dangerouslySetInnerHTML={{ __html: svgHtml }}
            />
          ) : null}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(14,11,10,0.45) 0%, rgba(14,11,10,0.05) 55%, rgba(14,11,10,0.55) 100%)',
            }}
          />
          {item.kind === 'listing' && item.badge && (
            <span
              className="absolute bottom-3 start-4 px-2.5 py-1 rounded-[6px] text-[11px] font-bold uppercase tracking-wider"
              style={{ backgroundColor: 'rgba(14, 11, 10, 0.85)', color: '#FFFFFF' }}
            >
              {item.badge}
            </span>
          )}
        </div>
      );
    };

    const handlePrimaryAction = () => {
      if (item.kind === 'listing') {
        if (item.canAddCart && item.catalogItem.available && !item.catalogItem.priceOnRequest) {
          onAddCatalogQty(item.catalogItem, qty);
          onClose();
          return;
        }
        onSelectAndScroll({ itemId: item.catalogItem.id, itemTitle: item.title, targetStep: 1 });
        onClose();
        return;
      }

      if (item.kind === 'plan') {
        onSelectAndScroll({
          itemId: item.id,
          itemTitle: item.billingCycleLabel
            ? `${item.title} (${item.billingCycleLabel})`
            : item.title,
          targetStep: 1,
        });
        onClose();
        return;
      }

      if (item.kind === 'price_row') {
        onSelectAndScroll({
          itemId: item.id,
          itemTitle: item.title,
          targetStep: 1,
        });
        onClose();
        return;
      }

      if (item.kind === 'slot') {
        onSelectAndScroll({
          itemTitle: item.activity,
          notes: `${item.day} · ${item.time} — ${item.activity}`,
          staffName: item.coach || undefined,
          targetStep: 2,
        });
        onClose();
        return;
      }

      if (item.kind === 'team') {
        onSelectAndScroll({
          staffName: item.name,
          targetStep: 2,
        });
        onClose();
      }
    };

    const showQtyStepper =
      item.kind === 'listing' &&
      item.canAddCart &&
      item.catalogItem.available &&
      !item.catalogItem.priceOnRequest;

    return (
      <div className="flex flex-col max-h-[85dvh] overflow-hidden">
        {visualHeader()}

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {item.kind === 'listing' && (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h3
                  className="text-2xl font-bold uppercase tracking-wide"
                  style={{ fontFamily: headingFont }}
                >
                  {item.title}
                </h3>
                <span
                  className="text-xl font-bold tabular-nums shrink-0"
                  style={{ color: 'var(--a)' }}
                >
                  {item.priceLabel}
                </span>
              </div>
              <div className="text-xs font-semibold" style={{ color: 'var(--mod-muted, #4A443E)' }}>
                {item.available ? s.availableNow : s.unavailableNow}
                {item.catalogItem.stockQty != null && item.catalogItem.stockQty > 0 && item.available
                  ? ` · ${item.catalogItem.stockQty}`
                  : ''}
              </div>
              {item.description && (
                <p className="text-sm leading-relaxed whitespace-pre-line">
                  {item.description}
                </p>
              )}
            </>
          )}

          {item.kind === 'plan' && (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h3
                  className="text-2xl font-bold uppercase tracking-wide"
                  style={{ fontFamily: headingFont }}
                >
                  {item.title}
                </h3>
                {item.priceLabel && (
                  <div className="text-end shrink-0">
                    <span
                      className="text-2xl font-bold tabular-nums"
                      style={{ color: 'var(--a)' }}
                    >
                      {item.priceLabel}
                    </span>
                    {item.billingCycleLabel && (
                      <div className="text-xs" style={{ color: 'var(--mod-muted, #4A443E)' }}>
                        {item.billingCycleLabel}
                      </div>
                    )}
                  </div>
                )}
              </div>
              {item.perks.length > 0 && (
                <ul
                  className="space-y-2 pt-3 border-t"
                  style={{ borderColor: 'var(--site-line, #E4DCD5)' }}
                >
                  {item.perks.map((perk, idx) => (
                    <li key={idx} className="flex items-start gap-2.5 text-sm">
                      <span
                        aria-hidden="true"
                        className="w-1.5 h-1.5 rounded-[1.5px] shrink-0 mt-1.5"
                        style={{ backgroundColor: 'var(--a)' }}
                      />
                      <span>{perk}</span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}

          {item.kind === 'price_row' && (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h3
                  className="text-2xl font-bold uppercase tracking-wide"
                  style={{ fontFamily: headingFont }}
                >
                  {item.title}
                </h3>
                <span
                  className="text-xl font-bold tabular-nums shrink-0"
                  style={{ color: 'var(--a)' }}
                >
                  {item.priceLabel}
                </span>
              </div>
              {item.description && (
                <p className="text-sm leading-relaxed">{item.description}</p>
              )}
              {item.tiers && item.tiers.length > 0 && (
                <div
                  className="pt-3 border-t space-y-2"
                  style={{ borderColor: 'var(--site-line, #E4DCD5)' }}
                >
                  <div
                    className="text-xs font-bold uppercase tracking-wider"
                    style={{ color: 'var(--mod-muted, #4A443E)' }}
                  >
                    {s.volumeTiersTitle}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {item.tiers.map((tier) => (
                      <div
                        key={tier.label}
                        className="p-3 rounded-[10px] border text-center"
                        style={{
                          borderColor: 'var(--site-line, #E4DCD5)',
                          backgroundColor: 'var(--site-alt, #F4EDE5)',
                        }}
                      >
                        <div className="text-xs font-bold">{tier.label}</div>
                        <div
                          className="text-sm font-bold tabular-nums mt-1"
                          style={{ color: 'var(--a)' }}
                        >
                          {tier.price}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {item.kind === 'slot' && (
            <>
              <div className="flex items-center justify-between gap-3 text-xs font-bold uppercase tracking-wider">
                <span style={{ color: 'var(--a)' }}>{item.day}</span>
                <span className="inline-flex items-center gap-1.5 font-mono">
                  <Clock size={20} strokeWidth={1.8} aria-hidden="true" />
                  {item.time}
                </span>
              </div>
              <h3
                className="text-2xl font-bold uppercase tracking-wide"
                style={{ fontFamily: headingFont }}
              >
                {item.activity}
              </h3>
              {item.coach && (
                <p className="text-sm opacity-85">
                  {s.stepStaff}: <strong>{item.coach}</strong>
                </p>
              )}
            </>
          )}

          {item.kind === 'team' && (
            <p className="text-sm opacity-85 leading-relaxed">{s.bookWithSpecialist}</p>
          )}
        </div>

        <div
          className="px-6 py-4 border-t flex flex-wrap items-center justify-between gap-3 shrink-0"
          style={{
            borderColor: 'var(--site-line, #E4DCD5)',
            backgroundColor: 'var(--site-alt, #F4EDE5)',
          }}
        >
          {showQtyStepper ? (
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold opacity-80">{s.quantityLabel}</span>
              <div
                className="inline-flex items-center rounded-[10px] border overflow-hidden"
                style={{
                  borderColor: 'var(--site-line, #E4DCD5)',
                  backgroundColor: 'var(--site-card, #FFFFFF)',
                }}
              >
                <button
                  type="button"
                  aria-label="-"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="w-8 h-8 flex items-center justify-center hover:opacity-75"
                >
                  <Minus size={16} strokeWidth={2} aria-hidden="true" />
                </button>
                <span className="w-8 text-center text-sm font-bold tabular-nums">{qty}</span>
                <button
                  type="button"
                  aria-label="+"
                  onClick={() => setQty((q) => Math.min(99, q + 1))}
                  className="w-8 h-8 flex items-center justify-center hover:opacity-75"
                >
                  <Plus size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
              <span className="text-xs font-bold tabular-nums opacity-85">
                {formatMoney(
                  Math.round((item.catalogItem.priceCentimes / 100) * qty),
                  item.catalogItem.currency || 'DZD',
                  lang
                )}
              </span>
            </div>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2 ms-auto">
            <button type="button" onClick={onClose} className="btn sm gh">
              {s.close}
            </button>
            <button
              type="button"
              disabled={item.kind === 'listing' && !item.available}
              onClick={handlePrimaryAction}
              className="btn b1 sm inline-flex items-center gap-1.5 disabled:cursor-not-allowed"
            >
              {showQtyStepper ? (
                <>
                  <ShoppingBag size={16} strokeWidth={2} aria-hidden="true" />
                  <span>{s.addToCart}</span>
                </>
              ) : item.kind === 'team' ? (
                <>
                  <UserCheck size={16} strokeWidth={2} aria-hidden="true" />
                  <span>{s.bookWithSpecialist}</span>
                </>
              ) : (
                <span>{s.selectAndContinue}</span>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      id="itemDetailModalOverlay"
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className={`ov ${open ? 'open' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-hidden={!open}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        id="itemDetailModal"
        ref={panelRef}
        className={`md2 dtl relative ${open ? 'open' : ''}`}
      >
        <button
          type="button"
          aria-label={s.close}
          onClick={onClose}
          className="xb"
        >
          <X size={16} strokeWidth={2} aria-hidden="true" />
        </button>
        {renderBody()}
      </div>
    </div>
  );
};
