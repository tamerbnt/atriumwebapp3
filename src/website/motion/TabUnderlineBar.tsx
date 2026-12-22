import React, { useCallback, useEffect, useRef } from 'react';

export interface TabUnderlineItem {
  id: string;
  label: string;
  count?: number;
}

interface TabUnderlineBarProps {
  items: TabUnderlineItem[];
  activeId: string;
  onSelect: (id: string) => void;
  ariaLabel?: string;
}

/**
 * `.k10` sliding underline tab bar with `i.atr-tab-line` indicator.
 */
export const TabUnderlineBar: React.FC<TabUnderlineBarProps> = ({
  items,
  activeId,
  onSelect,
  ariaLabel = 'Tabs',
}) => {
  const barRef = useRef<HTMLDivElement | null>(null);
  const lineRef = useRef<HTMLElement | null>(null);
  const currentId = activeId || items[0]?.id;

  const positionLine = useCallback((id?: string) => {
    const bar = barRef.current;
    const line = lineRef.current;
    if (!bar || !line || !id) return;
    const escaped = typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(id) : id.replace(/"/g, '\\"');
    const btn = bar.querySelector<HTMLElement>(`[data-tab-id="${escaped}"]`);
    if (!btn) return;
    line.style.width = `${btn.offsetWidth}px`;
    line.style.transform = `translate3d(${btn.offsetLeft}px, 0, 0)`;
  }, []);

  useEffect(() => {
    positionLine(currentId);
  }, [currentId, items, positionLine]);

  useEffect(() => {
    const onResize = () => positionLine(currentId);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [currentId, positionLine]);

  if (items.length === 0) return null;

  return (
    <div ref={barRef} className="k10" role="tablist" aria-label={ariaLabel}>
      {items.map((item) => {
        const isSelected = item.id === currentId;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            data-tab-id={item.id}
            aria-selected={isSelected}
            onClick={() => onSelect(item.id)}
          >
            <span>{item.label}</span>
            {typeof item.count === 'number' && (
              <span className="ms-1.5 text-[11px] opacity-70 tabular-nums">({item.count})</span>
            )}
          </button>
        );
      })}
      <i ref={lineRef} className="atr-tab-line" aria-hidden="true" />
    </div>
  );
};
