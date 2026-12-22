import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Check, Download, Trash2, X } from 'lucide-react';
import { Sp, TUNES, subscribeFrame, wake } from './kineticMotion';
import { computeBulkBarMetrics } from './kineticMath';

export interface KineticBulkAction {
  id: string;
  label: string;
  icon?: React.ReactNode;
  onClick: () => void;
  tone?: 'default' | 'danger' | 'accent';
  disabled?: boolean;
  tooltip?: string;
}

export interface KineticFloatingBulkBarProps {
  selectedCount: number;
  language?: string;
  actions?: KineticBulkAction[];
  onExport?: () => void;
  onDelete?: () => void;
  onClear: () => void;
  className?: string;
}

export const KineticFloatingBulkBar: React.FC<KineticFloatingBulkBarProps> = ({
  selectedCount,
  language = 'fr',
  actions = [],
  onExport,
  onDelete,
  onClear,
  className = '',
}) => {
  const barRef = useRef<HTMLDivElement | null>(null);
  const springRef = useRef<Sp | null>(null);
  const lastDrawKeyRef = useRef<string>('');
  const willChangeActiveRef = useRef<boolean>(false);

  if (!springRef.current) {
    springRef.current = new Sp(selectedCount > 0 ? 100 : 0, TUNES.bulkBar);
  }

  const drawBar = () => {
    const el = barRef.current;
    const sp = springRef.current;
    if (!el || !sp) return;
    const moving = !sp.rest();
    const xQ = Math.round(sp.x * 10) / 10;
    const key = `${xQ}|${sp.t}|${moving ? 1 : 0}`;
    if (key === lastDrawKeyRef.current) return;
    lastDrawKeyRef.current = key;

    if (willChangeActiveRef.current !== moving) {
      willChangeActiveRef.current = moving;
      el.style.willChange = moving ? 'transform, opacity' : '';
    }

    const m = computeBulkBarMetrics(sp.x, sp.t);
    el.style.visibility = m.visible ? 'visible' : 'hidden';
    el.style.pointerEvents = m.visible && sp.t > 0 ? 'auto' : 'none';
    el.style.opacity = String(Math.round(m.opacity * 100) / 100);
    el.style.transform = `translate3d(-50%, ${Math.round(m.translateY * 2) / 2}px, 0) scale(${
      Math.round(m.scale * 1000) / 1000
    })`;
  };

  useLayoutEffect(() => {
    const unsub = subscribeFrame(drawBar);
    drawBar();
    return () => {
      unsub();
    };
  }, []);

  useEffect(() => {
    const sp = springRef.current;
    if (!sp) return;
    sp.setTarget(selectedCount > 0 ? 100 : 0);
    drawBar();
    wake();
  }, [selectedCount]);

  useEffect(() => {
    return () => {
      springRef.current?.destroy();
      springRef.current = null;
    };
  }, []);

  const isAr = language === 'ar';
  const isFr = language === 'fr';
  const selectedLabel = isAr
    ? `${selectedCount} محدد`
    : isFr
    ? `${selectedCount} ${selectedCount > 1 ? 'sélectionnés' : 'sélectionné'}`
    : `${selectedCount} selected`;

  const clearLabel = isAr
    ? 'مسح التحديد'
    : isFr
    ? 'Effacer la sélection'
    : 'Clear selection';

  const barNode = (
    <div
      ref={barRef}
      role="toolbar"
      dir={isAr ? 'rtl' : 'ltr'}
      data-bulk-bar="true"
      aria-label={isAr ? 'إجراءات جماعية' : isFr ? 'Actions groupées' : 'Bulk actions'}
      aria-hidden={selectedCount === 0}
      className={`atrium-bulk-pill ${className}`}
      style={{
        visibility: selectedCount > 0 ? 'visible' : 'hidden',
        pointerEvents: selectedCount > 0 ? 'auto' : 'none',
        opacity: selectedCount > 0 ? 1 : 0,
      }}
    >
      <span className="atrium-bulk-icon" aria-hidden="true">
        <Check size={13} strokeWidth={2.4} />
      </span>

      <span className="atrium-bulk-msg">
        {selectedLabel}
      </span>

      {actions.map((act) => (
        <button
          key={act.id}
          type="button"
          data-no-liquid="true"
          data-tone={act.tone || 'default'}
          disabled={act.disabled}
          title={act.tooltip || act.label}
          tabIndex={selectedCount > 0 ? 0 : -1}
          onClick={act.onClick}
          className="atrium-bulk-btn"
        >
          {act.icon}
          <span>{act.label}</span>
        </button>
      ))}

      {onExport && (
        <button
          type="button"
          data-no-liquid="true"
          data-tone="default"
          tabIndex={selectedCount > 0 ? 0 : -1}
          onClick={onExport}
          className="atrium-bulk-btn"
        >
          <Download size={14} strokeWidth={2} aria-hidden="true" />
          <span>{isAr ? 'تصدير' : isFr ? 'Exporter' : 'Export'}</span>
        </button>
      )}

      {onDelete && (
        <button
          type="button"
          data-no-liquid="true"
          data-tone="danger"
          tabIndex={selectedCount > 0 ? 0 : -1}
          onClick={onDelete}
          className="atrium-bulk-btn"
        >
          <Trash2 size={14} strokeWidth={2} aria-hidden="true" />
          <span>{isAr ? 'حذف' : isFr ? 'Supprimer' : 'Delete'}</span>
        </button>
      )}

      <button
        type="button"
        data-no-liquid="true"
        tabIndex={selectedCount > 0 ? 0 : -1}
        onClick={onClear}
        title={clearLabel}
        aria-label={clearLabel}
        className="atrium-bulk-dismiss"
      >
        <X size={16} strokeWidth={2} aria-hidden="true" />
      </button>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(barNode, document.body) : barNode;
};
