import React, { useState, useRef, useCallback } from 'react';
import { LivePopoverPanel, popoverClasses } from './LivePopoverPanel';

export type LiveMenuItem =
  | {
      id: string;
      label: React.ReactNode;
      icon?: React.ReactNode;
      description?: React.ReactNode;
      danger?: boolean;
      disabled?: boolean;
      selected?: boolean;
      onClick?: () => void;
    }
  | {
      type: 'header';
      label: React.ReactNode;
    }
  | {
      type: 'separator';
    };

export interface LiveDropdownMenuProps {
  trigger: (
    triggerProps: {
      ref: React.RefCallback<HTMLElement>;
      onClick: (e: React.MouseEvent) => void;
      'aria-haspopup': 'menu';
      'aria-expanded': boolean;
    },
    state: { open: boolean }
  ) => React.ReactNode;
  items: LiveMenuItem[];
  header?: React.ReactNode;
  placement?: 'bottom-start' | 'bottom-end' | 'top-start' | 'top-end';
  'aria-label'?: string;
}

export function LiveDropdownMenu({
  trigger,
  items,
  placement = 'bottom-end',
  'aria-label': ariaLabel,
}: LiveDropdownMenuProps) {
  const [open, setOpen] = useState(false);
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  const handleSetRef = useCallback((el: HTMLElement | null) => {
    triggerRef.current = el;
    setAnchorEl((prev) => (prev === el ? prev : el));
  }, []);

  const handleToggle = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setOpen((prev) => !prev);
  }, []);

  const handleRequestClose = useCallback(() => {
    setOpen(false);
  }, []);

  const handleItemClick = (item: Extract<LiveMenuItem, { id: string }>) => {
    if (item.disabled) return;
    setOpen(false);
    item.onClick?.();
    triggerRef.current?.focus();
  };

  return (
    <>
      {trigger(
        {
          ref: handleSetRef,
          onClick: handleToggle,
          'aria-haspopup': 'menu',
          'aria-expanded': open,
        },
        { open }
      )}

      <LivePopoverPanel
        anchor={anchorEl}
        open={open}
        role="menu"
        aria-label={ariaLabel}
        placement={placement}
        width="menu"
        focus="first"
        onRequestClose={handleRequestClose}
      >
        {items.map((item, idx) => {
          if ('type' in item && item.type === 'separator') {
            return <div key={`sep-${idx}`} className={popoverClasses.hr} />;
          }
          if ('type' in item && item.type === 'header') {
            return (
              <div key={`hdr-${idx}`} className={popoverClasses.header}>
                <small>{item.label}</small>
              </div>
            );
          }

          const actionItem = item as Extract<LiveMenuItem, { id: string }>;
          const itemClasses = [
            popoverClasses.item,
            actionItem.danger ? popoverClasses.danger : '',
          ].filter(Boolean).join(' ');
          const isSelectable = actionItem.selected !== undefined;

          return (
            <button
              key={actionItem.id}
              type="button"
              role={isSelectable ? 'menuitemradio' : 'menuitem'}
              aria-checked={isSelectable ? actionItem.selected : undefined}
              data-atr-item=""
              tabIndex={-1}
              disabled={actionItem.disabled}
              className={itemClasses}
              onClick={() => handleItemClick(actionItem)}
            >
              {actionItem.icon}
              <span className={popoverClasses.text}>
                <b>{actionItem.label}</b>
                {actionItem.description && <small>{actionItem.description}</small>}
              </span>
              {actionItem.selected && <i className={popoverClasses.mark} aria-hidden="true" />}
            </button>
          );
        })}
      </LivePopoverPanel>
    </>
  );
}
