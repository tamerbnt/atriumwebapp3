import React, { useEffect, useState } from 'react';
import { SlidersHorizontal, RotateCcw, X } from 'lucide-react';
import { Button as BrandedAtriumButton } from '@/atrium/core';
import { LiveSegmentedControl, SegmentedOption } from '../live/LiveSegmentedControl';
import { LiveSelect } from '../live/LiveSelect';
import { LivePopoverPanel } from '../live/LivePopoverPanel';

export interface KineticFilterTileOption {
  value: string;
  label: string;
  sublabel?: string;
  count?: number | string;
  tooltip?: string;
}

export interface KineticFilterSection {
  id: string;
  label: string;
  value: string;
  onChange: (val: string) => void;
  resetValue?: string;
  resetLabel?: string;
  kind: 'segmented' | 'tiles';
  columns?: 2 | 3;
  options: KineticFilterTileOption[];
}

export interface KineticFilterModalProps {
  isOpen: boolean;
  onClose: () => void;
  triggerRef?: React.RefObject<HTMLElement | null>;
  language?: string;
  displayCount: number;
  entityPluralLabel: string;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
  sections: KineticFilterSection[];
}

export const KineticFilterModal: React.FC<KineticFilterModalProps> = React.memo(({
  isOpen,
  onClose,
  triggerRef,
  language = 'fr',
  displayCount,
  entityPluralLabel,
  hasActiveFilters,
  onResetFilters,
  sections,
}) => {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const resolved =
      triggerRef?.current ||
      (typeof document !== 'undefined'
        ? document.querySelector<HTMLElement>('[data-filter-trigger="true"][aria-expanded="true"]')
        : null);
    setAnchorEl(resolved);
  }, [isOpen, triggerRef]);

  const dialogTitle =
    language === 'ar'
      ? 'مرشحات متقدمة'
      : language === 'fr'
      ? 'Filtres avancés'
      : 'Advanced Filters';

  const isAr = language === 'ar';

  return (
    <LivePopoverPanel
      anchor={anchorEl}
      open={isOpen}
      role="dialog"
      aria-label={dialogTitle}
      placement={isAr ? 'bottom-start' : 'bottom-end'}
      width={340}
      focus={null}
      onRequestClose={onClose}
      className="!p-0 max-w-[calc(100vw-24px)]"
      style={{
        overflow: 'visible',
        borderRadius: 'var(--r-panel, 20px)',
      }}
    >
      <div
        data-sq="panel"
        data-sq-border="solid"
        className="relative w-full max-h-[min(520px,calc(100dvh-96px))] bg-[var(--card)] [--sq-stroke:var(--sq-stroke-pop)] p-4 flex flex-col gap-3.5 text-[var(--ink)] overflow-hidden select-text rounded-[var(--r-panel,20px)]"
      >
        <div className="flex items-center justify-between pb-2.5 border-b border-[var(--atr-divider)] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-full bg-[var(--atr-hl)] flex items-center justify-center text-[var(--brand-text)] shrink-0">
              <SlidersHorizontal size={14} strokeWidth={2} aria-hidden="true" />
            </div>
            <span className="t-label font-semibold text-[var(--text-1)] truncate">
              {dialogTitle}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {hasActiveFilters && (
              <button
                type="button"
                data-no-liquid="true"
                onClick={onResetFilters}
                className="t-small font-semibold text-[var(--brand-text)] dark:text-[var(--brand-on-dark)] hover:underline flex items-center gap-1 cursor-pointer transition-colors px-1.5 h-7"
              >
                <RotateCcw size={13} strokeWidth={2} aria-hidden="true" />
                <span>
                  {isAr ? 'إعادة' : language === 'fr' ? 'Effacer' : 'Reset'}
                </span>
              </button>
            )}
            <button
              type="button"
              data-no-liquid="true"
              onClick={onClose}
              className="w-7 h-7 rounded-full hover:bg-[var(--hover)] text-[var(--muted)] hover:text-[var(--ink)] flex items-center justify-center cursor-pointer transition-colors"
              aria-label="Close filters"
              title={isAr ? 'إغلاق' : language === 'fr' ? 'Fermer' : 'Close'}
            >
              <X size={15} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-3 overflow-y-auto pe-0.5 max-h-[min(360px,52dvh)]">
          {sections.map((section) => {
            const resetVal = section.resetValue ?? 'All';
            const resetText =
              section.resetLabel ||
              (isAr ? 'الكل' : language === 'fr' ? 'Tous' : 'All');
            const useSegmented = section.options.length <= 4;
            return (
              <div key={section.id} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="t-small font-semibold text-[var(--text-2)]">
                    {section.label}
                  </label>
                  {section.value !== resetVal && (
                    <button
                      type="button"
                      data-no-liquid="true"
                      onClick={() => section.onChange(resetVal)}
                      className="t-small text-[var(--brand-text)] dark:text-[var(--brand-on-dark)] font-semibold hover:underline cursor-pointer"
                    >
                      {resetText}
                    </button>
                  )}
                </div>

                {useSegmented ? (
                  <LiveSegmentedControl
                    size="sm"
                    fullWidth
                    className="min-w-0 [&>button]:min-w-0 [&>button]:px-2"
                    options={section.options as SegmentedOption[]}
                    value={section.value}
                    onValueChange={(val) => section.onChange(val)}
                    aria-label={section.label}
                  />
                ) : (
                  <LiveSelect
                    size="md"
                    tone="soft"
                    className="w-full justify-between"
                    aria-label={section.label}
                    value={section.value}
                    onValueChange={(val) => section.onChange(val)}
                    options={section.options.map((opt) => ({
                      value: opt.value,
                      label: opt.label,
                      tooltip: opt.tooltip,
                      description:
                        opt.count !== undefined
                          ? `${opt.sublabel ? `${opt.sublabel} · ` : ''}${opt.count}`
                          : opt.sublabel,
                    }))}
                  />
                )}
              </div>
            );
          })}
        </div>

        <div className="pt-2.5 border-t border-[var(--atr-divider)] flex items-center gap-2 shrink-0">
          {hasActiveFilters && (
            <BrandedAtriumButton
              tone="soft"
              size={32}
              onClick={onResetFilters}
              className="t-small"
            >
              <span>
                {isAr ? 'إعادة ضبط' : language === 'fr' ? 'Réinitialiser' : 'Reset'}
              </span>
            </BrandedAtriumButton>
          )}
          <BrandedAtriumButton
            tone="accent"
            size={32}
            onClick={onClose}
            className="flex-1 t-small"
          >
            <span>
              {isAr
                ? `عرض ${displayCount} من ${entityPluralLabel}`
                : language === 'fr'
                ? `Afficher ${displayCount} ${entityPluralLabel}`
                : `Show ${displayCount} ${entityPluralLabel}`}
            </span>
          </BrandedAtriumButton>
        </div>
      </div>
    </LivePopoverPanel>
  );
});

KineticFilterModal.displayName = 'KineticFilterModal';
