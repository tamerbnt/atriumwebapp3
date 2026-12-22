import React, { useCallback, useEffect, useRef, useState } from 'react';

export interface NavItem {
  id: string;
  label: string;
  href?: string;
}

interface NavBlobBarProps {
  items: NavItem[];
  activeId?: string;
  onSelect: (item: NavItem) => void;
  ariaLabel?: string;
}

/**
 * `.k6` sliding active-indicator pill bar with 620ms cubic-bezier(.34,1.45,.5,1) blob.
 */
export const NavBlobBar: React.FC<NavBlobBarProps> = ({
  items,
  activeId,
  onSelect,
  ariaLabel = 'Navigation',
}) => {
  const navRef = useRef<HTMLElement | null>(null);
  const blobRef = useRef<HTMLElement | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const targetId = hoveredId || activeId || items[0]?.id;

  const positionBlob = useCallback((id?: string) => {
    const nav = navRef.current;
    const blob = blobRef.current;
    if (!nav || !blob || !id) return;
    const btn = nav.querySelector<HTMLElement>(`[data-nav-id="${id}"]`);
    if (!btn) return;
    blob.style.width = `${btn.offsetWidth}px`;
    blob.style.transform = `translate3d(${btn.offsetLeft}px, 0, 0)`;
  }, []);

  useEffect(() => {
    positionBlob(targetId);
  }, [targetId, items, positionBlob]);

  useEffect(() => {
    const onResize = () => positionBlob(targetId);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [targetId, positionBlob]);

  if (items.length === 0) return null;

  return (
    <nav
      ref={navRef}
      className="k6"
      aria-label={ariaLabel}
      onMouseLeave={() => setHoveredId(null)}
    >
      <i ref={blobRef} className="atr-nvb-blob" aria-hidden="true" />
      {items.map((item) => {
        const isCurrent = item.id === (activeId || items[0]?.id);
        return (
          <button
            key={item.id}
            type="button"
            data-nav-id={item.id}
            aria-current={isCurrent ? 'true' : undefined}
            onMouseEnter={() => setHoveredId(item.id)}
            onFocus={() => setHoveredId(item.id)}
            onBlur={() => setHoveredId(null)}
            onClick={() => onSelect(item)}
          >
            {item.label}
          </button>
        );
      })}
    </nav>
  );
};
