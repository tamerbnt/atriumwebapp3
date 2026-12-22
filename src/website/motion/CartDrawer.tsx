import React, { useRef } from 'react';
import { Plus, Minus, ShoppingBag, Trash2, X } from 'lucide-react';
import type { WebsiteLanguage } from '../../types';
import { formatMoney, getWebsiteStrings } from '../resources/i18n';
import { useDialogFocusTrap } from './useDialogFocusTrap';

export interface SiteCartItem {
  id: string;
  name: string;
  unitPrice: number;
  qty: number;
  category?: string;
}

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  items: SiteCartItem[];
  currency: string;
  lang: WebsiteLanguage;
  deliveryFee?: number;
  onUpdateQty: (id: string, delta: number) => void;
  onRemoveItem: (id: string) => void;
  onCheckout: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  open,
  onClose,
  items,
  currency,
  lang,
  deliveryFee = 0,
  onUpdateQty,
  onRemoveItem,
  onCheckout,
}) => {
  const s = getWebsiteStrings(lang);
  const panelRef = useRef<HTMLElement | null>(null);
  useDialogFocusTrap(open, panelRef, onClose);

  const subtotal = items.reduce((acc, item) => acc + item.unitPrice * item.qty, 0);
  const total = subtotal + deliveryFee;

  return (
    <div
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className={`ov ${open ? 'open' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-hidden={!open}
      aria-label={s.cartTitle}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        id="dr"
        ref={panelRef}
        className={`md2 dr relative ${open ? 'open' : ''}`}
        style={{ padding: '24px' }}
      >
        <div
          className="flex items-center justify-between w-full pb-3 border-b"
          style={{ borderColor: 'var(--site-line, #E4DCD5)' }}
        >
          <div className="flex items-center gap-2 font-semibold text-base">
            <ShoppingBag size={20} strokeWidth={1.8} aria-hidden="true" />
            <span>{s.cartTitle}</span>
          </div>
          <button
            type="button"
            aria-label={s.close}
            className="xb"
            style={{ position: 'static' }}
            onClick={onClose}
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 w-full overflow-y-auto space-y-3 py-2 text-start">
          {items.length === 0 ? (
            <p className="text-sm py-8 text-center">{s.cartEmpty}</p>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 p-3 rounded-[10px] border"
                style={{
                  borderColor: 'var(--site-line, #E4DCD5)',
                  backgroundColor: 'var(--site-alt, #F4EDE5)',
                }}
              >
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-sm truncate">
                    {item.name}
                  </div>
                  <div className="text-xs opacity-80">
                    {formatMoney(item.unitPrice, currency, lang)}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="-"
                    onClick={() => onUpdateQty(item.id, -1)}
                    className="w-7 h-7 rounded-md border flex items-center justify-center transition-colors hover:border-[var(--a)]"
                    style={{
                      borderColor: 'var(--site-line, #E4DCD5)',
                      backgroundColor: 'var(--site-card, #FFFFFF)',
                    }}
                  >
                    <Minus size={16} strokeWidth={2} aria-hidden="true" />
                  </button>
                  <span className="w-6 text-center text-sm font-semibold tabular-nums">
                    {item.qty}
                  </span>
                  <button
                    type="button"
                    aria-label="+"
                    onClick={() => onUpdateQty(item.id, 1)}
                    className="w-7 h-7 rounded-md border flex items-center justify-center transition-colors hover:border-[var(--a)]"
                    style={{
                      borderColor: 'var(--site-line, #E4DCD5)',
                      backgroundColor: 'var(--site-card, #FFFFFF)',
                    }}
                  >
                    <Plus size={16} strokeWidth={2} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={s.close}
                    onClick={() => onRemoveItem(item.id)}
                    className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--atr-danger,#C23B3B)] hover:bg-[#C23B3B]/15"
                  >
                    <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {items.length > 0 && (
          <div
            className="w-full pt-3 border-t space-y-2 text-sm"
            style={{ borderColor: 'var(--site-line, #E4DCD5)' }}
          >
            <div className="flex justify-between opacity-80">
              <span>{s.subtotal}</span>
              <span className="tabular-nums font-medium">
                {formatMoney(subtotal, currency, lang)}
              </span>
            </div>
            {deliveryFee > 0 && (
              <div className="flex justify-between opacity-80">
                <span>{s.deliveryFee}</span>
                <span className="tabular-nums font-medium">
                  {formatMoney(deliveryFee, currency, lang)}
                </span>
              </div>
            )}
            <div className="flex justify-between text-base font-bold pt-1">
              <span>{s.total}</span>
              <span className="tabular-nums">{formatMoney(total, currency, lang)}</span>
            </div>
            <button
              type="button"
              className="btn b1 w-full mt-2"
              onClick={onCheckout}
            >
              {s.checkout}
            </button>
          </div>
        )}
      </aside>
    </div>
  );
};
