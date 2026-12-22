import React from 'react';
import { clamp, ROW_H, ROW_G, ROW_DH, ROW_B } from './kineticMath';

export interface KineticDetailColumn {
  heading: string;
  primaryText: React.ReactNode;
  secondaryText?: React.ReactNode;
  tertiaryText?: React.ReactNode;
}

export interface KineticDetailAction {
  id: string;
  label: string;
  icon?: React.ReactNode;
  isDanger?: boolean;
  disabled?: boolean;
  tooltip?: string;
  onClick: () => void;
}

export interface KineticDetailIslandProps {
  eValue?: number;
  rowWidth?: number;
  rowHeight?: number;
  column1?: KineticDetailColumn;
  column2?: KineticDetailColumn;
  column3?: KineticDetailColumn;
  overflowFields?: Array<{ label: string; value: React.ReactNode }>;
  notes?: string;
  actions?: KineticDetailAction[];
  detRef?: React.Ref<HTMLDivElement>;
  dcRef?: React.Ref<HTMLDivElement>;
  renderContent?: boolean;
  children?: React.ReactNode;
  className?: string;
}

const DET_CONTROLLED_BASE_STYLE: React.CSSProperties = {
  display: 'none',
  left: 0,
  top: 0,
};

const DC_CONTROLLED_BASE_STYLE: React.CSSProperties = {
  display: 'none',
  top: `${ROW_H + ROW_G}px`,
  height: `${ROW_DH}px`,
};

export const KineticDetailIsland: React.FC<KineticDetailIslandProps> = React.memo(({
  eValue = 0,
  rowWidth = 1200,
  rowHeight = ROW_H,
  column1,
  column2,
  column3,
  overflowFields,
  notes,
  actions = [],
  detRef,
  dcRef,
  renderContent = true,
  children,
  className = '',
}) => {
  const W = Math.max(ROW_B, rowWidth || 1200);
  const e = clamp(eValue / 100, 0, 1.1);
  const isHidden = e < 0.01;
  const opacity = clamp((e - 0.55) / 0.35, 0, 1);
  const isInteractive = opacity > 0.6;

  const islandLeft = (W - 12 - ROW_B) * (1 - e);
  const islandTop = (rowHeight / 2 - ROW_B / 2) * (1 - e) + (rowHeight + ROW_G) * e;
  const islandWidth = ROW_B + (W - ROW_B) * e;
  const islandHeight = ROW_B + (ROW_DH - ROW_B) * e;
  const islandRadius = 19 - 3 * e;

  const controlledDcStyle = React.useMemo(
    () =>
      rowHeight === ROW_H
        ? DC_CONTROLLED_BASE_STYLE
        : { ...DC_CONTROLLED_BASE_STYLE, top: `${rowHeight + ROW_G}px` },
    [rowHeight]
  );

  return (
    <>
      <div
        ref={detRef}
        className="det absolute bg-[var(--atr-hl)] rounded-[var(--r-card,16px)] box-border z-0 pointer-events-none"
        style={
          detRef
            ? DET_CONTROLLED_BASE_STYLE
            : {
                display: isHidden ? 'none' : 'block',
                left: `${islandLeft}px`,
                top: `${islandTop}px`,
                width: `${islandWidth}px`,
                height: `${islandHeight}px`,
                borderRadius: `${islandRadius}px`,
              }
        }
      />

      <div
        ref={dcRef}
        className={`dc absolute left-0 right-0 z-[2] select-text box-border ${className}`}
        style={
          dcRef
            ? controlledDcStyle
            : {
                display: isHidden ? 'none' : 'grid',
                top: `${rowHeight + ROW_G}px`,
                height: `${ROW_DH}px`,
                opacity,
                pointerEvents: isInteractive ? 'auto' : 'none',
              }
        }
        aria-hidden={dcRef ? true : !isInteractive}
      >
        {!renderContent ? null : children ? (
          children
        ) : (
          <>
            {/* Col 1 */}
            <div className="flex flex-col min-w-0 justify-center gap-[var(--s1,4px)]">
              <h4 className="m-0 t-small font-semibold text-[var(--text-3)]">
                {column1?.heading || 'Contact / Info'}
              </h4>
              <div className="m-0 t-label font-semibold tabular-nums text-[var(--text-1)] truncate">
                {column1?.primaryText ?? '—'}
              </div>
              {column1?.secondaryText && (
                <div className="m-0 t-cap text-[var(--text-2)] truncate">
                  {column1.secondaryText}
                </div>
              )}
              {column1?.tertiaryText && (
                <div className="m-0 t-cap text-[var(--text-2)] truncate">
                  {column1.tertiaryText}
                </div>
              )}
            </div>

            {/* Col 2 */}
            <div className="flex flex-col min-w-0 justify-center gap-[var(--s1,4px)]">
              <h4 className="m-0 t-small font-semibold text-[var(--text-3)]">
                {column2?.heading || 'Détails'}
              </h4>
              <div className="m-0 t-label font-semibold text-[var(--text-1)] truncate">
                {column2?.primaryText ?? '—'}
              </div>
              {column2?.secondaryText && (
                <div className="m-0 t-cap tabular-nums text-[var(--text-2)] truncate">
                  {column2.secondaryText}
                </div>
              )}
              {column2?.tertiaryText && (
                <div className="m-0 t-small font-semibold tabular-nums text-[var(--ok-fg)] truncate">
                  {column2.tertiaryText}
                </div>
              )}
            </div>

            {/* Col 3: Overflow fields or Notes */}
            <div className="flex flex-col min-w-0 justify-center gap-[var(--s1,4px)]">
              <h4 className="m-0 t-small font-semibold text-[var(--text-3)]">
                {column3?.heading || (overflowFields && overflowFields.length > 0 ? 'Attributs' : 'Notes')}
              </h4>
              {column3 ? (
                <>
                  <div className="m-0 t-small font-semibold text-[var(--text-1)] truncate">
                    {column3.primaryText}
                  </div>
                  {column3.secondaryText && (
                    <div className="m-0 t-cap text-[var(--text-2)] line-clamp-2">
                      {column3.secondaryText}
                    </div>
                  )}
                </>
              ) : overflowFields && overflowFields.length > 0 ? (
                <div className="flex flex-col gap-[var(--s1,4px)] min-w-0">
                  {overflowFields.slice(0, 3).map((ov, i) => (
                    <div key={`${ov.label}_${i}`} className="flex items-center gap-[var(--s2,8px)] t-cap min-w-0">
                      <span className="text-[var(--text-3)] shrink-0">
                        {ov.label}:
                      </span>
                      <span className="t-small font-semibold text-[var(--text-1)] truncate">
                        {ov.value}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="m-0 t-cap text-[var(--text-2)] line-clamp-3">
                  {notes || '—'}
                </p>
              )}
            </div>

            {/* Col 4: 2-Column Action Cluster (.db) */}
            {actions.length > 0 && (
              <div className="db grid grid-cols-2 gap-[var(--s2,8px)] self-center shrink-0">
                {actions.slice(0, 6).map((btn) => (
                  <button
                    key={btn.id}
                    type="button"
                    data-no-liquid="true"
                    data-sq="ctl-sm"
                    data-sq-border="solid"
                    disabled={btn.disabled}
                    title={btn.tooltip || btn.label}
                    tabIndex={dcRef ? -1 : isInteractive ? 0 : -1}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!btn.disabled) btn.onClick();
                    }}
                    className={`relative h-[var(--btn-sm-h,32px)] px-[var(--btn-sm-px,12px)] t-small flex items-center gap-[var(--btn-sm-gap,6px)] transition-colors duration-140 whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed ${
                      btn.disabled
                        ? 'cursor-not-allowed [--sq-stroke:var(--sq-css-ctl)] bg-[var(--card)]/70 text-[var(--text-3)]'
                        : btn.isDanger
                        ? 'cursor-pointer [--sq-stroke:var(--danger-bdr)] bg-[var(--danger-bg)] text-[var(--danger-fg)] hover:bg-[var(--danger-solid)] hover:text-[var(--on-danger)] hover:[--sq-stroke:var(--danger-solid)]'
                        : 'cursor-pointer [--sq-stroke:var(--sq-css-ctl)] bg-[var(--card)] hover:bg-[var(--hero)] hover:text-[var(--hero-t)] hover:[--sq-stroke:var(--hero)] dark:hover:bg-[var(--pri)] dark:hover:text-[var(--on-pri)] dark:hover:[--sq-stroke:var(--pri)] text-[var(--ink)]'
                    }`}
                  >
                    {btn.icon}
                    <span className="truncate">{btn.label}</span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
});

KineticDetailIsland.displayName = 'KineticDetailIsland';
