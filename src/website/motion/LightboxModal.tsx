import React, { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { WebsiteLanguage } from '../../types';
import { getWebsiteStrings } from '../resources/i18n';
import { useDialogFocusTrap } from './useDialogFocusTrap';

export interface LightboxItem {
  id: string;
  caption: string;
  imageUrl?: string;
  svgHtml?: string;
}

interface LightboxModalProps {
  items: LightboxItem[];
  activeIndex: number;
  open: boolean;
  lang: WebsiteLanguage;
  onClose: () => void;
  onNavigate: (nextIndex: number) => void;
}

export const LightboxModal: React.FC<LightboxModalProps> = ({
  items,
  activeIndex,
  open,
  lang,
  onClose,
  onNavigate,
}) => {
  const s = getWebsiteStrings(lang);
  const current = items[activeIndex];
  const panelRef = useRef<HTMLDivElement | null>(null);
  useDialogFocusTrap(open, panelRef, onClose);

  useEffect(() => {
    if (!open || items.length === 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        onNavigate((activeIndex + 1) % items.length);
      }
      if (e.key === 'ArrowLeft') {
        onNavigate((activeIndex - 1 + items.length) % items.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, activeIndex, items.length, onNavigate]);

  return (
    <div
      id="lb"
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className={`ov ${open ? 'open' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-hidden={!open}
      aria-label={current?.caption || s.close}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={panelRef} className={`md2 lbx ${open ? 'open' : ''}`}>
        <button
          type="button"
          className="xb"
          aria-label={s.close}
          onClick={onClose}
        >
          <X size={16} strokeWidth={2} aria-hidden="true" />
        </button>

        {items.length > 1 && (
          <>
            <button
              type="button"
              aria-label={s.previous}
              onClick={() => onNavigate((activeIndex - 1 + items.length) % items.length)}
              className="ib pv start-4"
            >
              {lang === 'ar' ? (
                <ChevronRight size={16} strokeWidth={2} aria-hidden="true" />
              ) : (
                <ChevronLeft size={16} strokeWidth={2} aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              aria-label={s.next}
              onClick={() => onNavigate((activeIndex + 1) % items.length)}
              className="ib nx end-4"
            >
              {lang === 'ar' ? (
                <ChevronLeft size={16} strokeWidth={2} aria-hidden="true" />
              ) : (
                <ChevronRight size={16} strokeWidth={2} aria-hidden="true" />
              )}
            </button>
          </>
        )}

        {current && (
          <div className="w-full h-full flex flex-col">
            <div className="flex-1 w-full h-full flex items-center justify-center overflow-hidden">
              {current.imageUrl ? (
                <img
                  src={current.imageUrl}
                  alt={current.caption}
                  className="w-full h-full object-contain"
                />
              ) : current.svgHtml ? (
                <div
                  className="w-full h-full flex items-center justify-center"
                  dangerouslySetInnerHTML={{ __html: current.svgHtml }}
                />
              ) : null}
            </div>
            <div className="w-full px-5 py-3 bg-[#0A0807]/90 text-white text-sm flex items-center justify-between">
              <span>{current.caption}</span>
              <span className="text-xs opacity-85 tabular-nums">
                {activeIndex + 1} / {items.length}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
