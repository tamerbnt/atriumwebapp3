import React, { useLayoutEffect, useRef, useState, useEffect } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { KineticRowFan, KineticRowFanAction } from './KineticRowFan';
import {
  KineticDetailIsland,
  KineticDetailAction,
  KineticDetailColumn,
} from './KineticDetailIsland';
import { KineticRowDomRefs, ROW_H } from './useKineticCollectionLayout';

export type KineticStatusVariant =
  | 'active'
  | 'blocked'
  | 'expired'
  | 'warning'
  | 'info'
  | 'neutral';

export interface KineticRowData {
  id: string;
  title: string;
  subline?: string;
  avatarText?: string;
  avatarColor?: string;
  vipBadge?: string;
  categoryLabel: string;
  statusLabel: string;
  statusVariant?: KineticStatusVariant;
  metricPrimary: string;
  metricSecondary?: string;
  branchName: string;
  branchCode?: string;
  isPinned?: boolean;
  notes?: string;
  detailCol1?: KineticDetailColumn;
  detailCol2?: KineticDetailColumn;
  detailCol3?: KineticDetailColumn;
  overflowFields?: Array<{ label: string; value: React.ReactNode }>;
  // Optional rich node overrides (used by bridged legacy columns)
  identityNode?: React.ReactNode;
  categoryNode?: React.ReactNode;
  statusNode?: React.ReactNode;
  metricNode?: React.ReactNode;
  branchNode?: React.ReactNode;
}

export type KineticRowMeta = Partial<KineticRowData>;

export interface KineticRowProps {
  row: KineticRowData;
  viewMode?: 'list' | 'grid';
  rowHeight?: number;
  isSelected?: boolean;
  isOpen?: boolean;
  isExpanded?: boolean;
  isPinned?: boolean;
  registerRowRefs?: (id: string, refs: KineticRowDomRefs | null) => void;
  onSelect?: (id: string, e: React.MouseEvent) => void;
  onToggleExpand?: (id: string) => void;
  onOpenDetails?: (id: string, originEl?: HTMLElement | null) => void;
  onEdit?: (id: string, originEl?: HTMLElement | null) => void;
  onSecondaryAction?: (id: string, originEl?: HTMLElement | null) => void;
  secondaryIcon?: React.ReactNode;
  secondaryLabel?: string;
  onDelete?: (id: string) => void;
  fanActions?: KineticRowFanAction[];
  detailActions?: KineticDetailAction[];
  detailChildren?: React.ReactNode;
  className?: string;
}

export const KINETIC_STATUS_PILLS: Record<KineticStatusVariant, string> = {
  blocked:
    'bg-[var(--danger-bg)] text-[var(--danger-fg)]',
  expired:
    'bg-[var(--warn-bg)] text-[var(--warn-fg)]',
  warning:
    'bg-[var(--warn-bg)] text-[var(--warn-fg)]',
  active:
    'bg-[var(--ok-bg)] text-[var(--ok-fg)]',
  info:
    'bg-[var(--info-bg)] text-[var(--info-fg)]',
  neutral:
    'bg-[var(--chip)] text-[var(--ink)]',
};

const AVATAR_PALETTE = [
  'var(--av-r1)',
  'var(--av-r2)',
  'var(--m1)',
  'var(--m2)',
  'var(--m3)',
  'var(--m4)',
];

export function computeInitialsColor(text?: string): string {
  if (!text) return 'var(--av-r1)';
  const ch = text.trim()[0]?.toLowerCase() || '';
  if (ch === 'a' || ch === 'm') return 'var(--av-r1)';
  if (ch === 's' || ch === 'c' || ch === 'b') return 'var(--av-r2)';
  if (ch === 'y' || ch === 'f' || ch === 'l') return 'var(--m1)';
  if (ch === 'n' || ch === 'k' || ch === 'h') return 'var(--m2)';
  if (ch === 'r' || ch === 't' || ch === 'd') return 'var(--m3)';
  const code = ch.charCodeAt(0) || 0;
  return AVATAR_PALETTE[code % AVATAR_PALETTE.length];
}

export function extractInitials(text?: string): string {
  if (!text) return 'AT';
  const parts = text.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AT';
  return parts
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export function inferStatusVariant(statusText: string): KineticStatusVariant {
  const s = (statusText || '').toLowerCase();
  if (
    s.includes('bloq') ||
    s.includes('block') ||
    s.includes('suspend') ||
    s.includes('cancel') ||
    s.includes('annul') ||
    s.includes('rejet') ||
    s.includes('declin') ||
    s.includes('danger') ||
    s.includes('rupture') ||
    s.includes('ban') ||
    s.includes('overdue') ||
    s.includes('retard') ||
    s.includes('محظور') ||
    s.includes('ملغ')
  ) {
    return 'blocked';
  }
  if (
    s.includes('expir') ||
    s.includes('pend') ||
    s.includes('att') ||
    s.includes('maint') ||
    s.includes('hold') ||
    s.includes('draft') ||
    s.includes('brouillon') ||
    s.includes('immin') ||
    s.includes('partial') ||
    s.includes('partiel') ||
    s.includes('قيد') ||
    s.includes('معلق')
  ) {
    return 'warning';
  }
  if (
    s.includes('actif') ||
    s.includes('activ') ||
    s.includes('paid') ||
    s.includes('pay') ||
    s.includes('complet') ||
    s.includes('approv') ||
    s.includes('confirm') ||
    s.includes('liv') ||
    s.includes('deliv') ||
    s.includes('ok') ||
    s.includes('open') ||
    s.includes('ouvert') ||
    s.includes('نشط') ||
    s.includes('مكتمل') ||
    s.includes('مدفوع')
  ) {
    return 'active';
  }
  if (s.includes('cours') || s.includes('progress') || s.includes('schedul') || s.includes('plan')) {
    return 'info';
  }
  return 'neutral';
}

const KineticRowInner: React.FC<KineticRowProps> = ({
  row,
  viewMode = 'list',
  rowHeight = ROW_H,
  isSelected = false,
  isOpen = false,
  isExpanded = false,
  isPinned = false,
  registerRowRefs,
  onSelect,
  onToggleExpand,
  onOpenDetails,
  onEdit,
  onSecondaryAction,
  secondaryIcon,
  secondaryLabel,
  onDelete,
  fanActions,
  detailActions = [],
  detailChildren,
  className = '',
}) => {
  const rowRef = useRef<HTMLDivElement | null>(null);
  const slabRef = useRef<HTMLDivElement | null>(null);
  const innRef = useRef<HTMLDivElement | null>(null);
  const detRef = useRef<HTMLDivElement | null>(null);
  const dcRef = useRef<HTMLDivElement | null>(null);
  const rbRef = useRef<HTMLButtonElement | null>(null);

  const rowIdStr = String(row.id);
  const [detailMounted, setDetailMounted] = useState(Boolean(isExpanded));
  const shouldRenderDetail = isExpanded || detailMounted;

  useEffect(() => {
    if (isExpanded) {
      if (!detailMounted) setDetailMounted(true);
      return;
    }
    if (!detailMounted) return;
    const timer = setTimeout(() => {
      setDetailMounted(false);
    }, 420);
    return () => clearTimeout(timer);
  }, [isExpanded, detailMounted]);

  useLayoutEffect(() => {
    if (!registerRowRefs) return;
    registerRowRefs(rowIdStr, {
      rowEl: rowRef.current,
      slabEl: slabRef.current,
      innEl: innRef.current,
      detEl: detRef.current,
      dcEl: dcRef.current,
      rbEl: rbRef.current,
      dcButtons: [],
    });
    return () => {
      registerRowRefs(rowIdStr, null);
    };
  }, [rowIdStr, registerRowRefs]);

  const variant = row.statusVariant || inferStatusVariant(row.statusLabel);
  const statusPillClass = KINETIC_STATUS_PILLS[variant] || KINETIC_STATUS_PILLS.neutral;
  const initials = row.avatarText || extractInitials(row.title);
  const avatarBg = row.avatarColor || computeInitialsColor(row.title);
  const avatarFg =
    avatarBg.startsWith('var(--av-r') ||
    avatarBg.startsWith('var(--m') ||
    avatarBg === 'var(--tile)' ||
    avatarBg === 'var(--chip)'
      ? 'var(--ink)'
      : avatarBg === 'var(--pri)'
      ? 'var(--on-pri)'
      : '#FFFFFF';

  return (
    <div
      ref={rowRef}
      role="listitem"
      data-id={rowIdStr}
      data-sel={isSelected ? 'true' : undefined}
      data-open={isOpen ? 'true' : undefined}
      data-expanded={isExpanded ? 'true' : undefined}
      className={`row select-none ${className}`}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('button')) return;
        onOpenDetails?.(rowIdStr, rowRef.current);
      }}
    >
      {/* 1. Island Slab (.slab) */}
      <div
        ref={slabRef}
        data-sq={viewMode === 'grid' ? 'card' : 'row'}
        data-sq-border="solid"
        data-sq-stroke-w={isSelected && !isOpen ? '1.5' : undefined}
        className={`slab ${
          isOpen
            ? '!bg-[var(--atr-hl)] [--sq-stroke:var(--pri)]'
            : isSelected
            ? 'bg-[var(--card)] [--sq-stroke:var(--pri)]'
            : 'bg-[var(--card)] [--sq-stroke:var(--sq-css-row)]'
        }`}
      />

      {/* 2. Expanding 4-Column Detail Island (.det + .dc) */}
      <KineticDetailIsland
        detRef={detRef}
        dcRef={dcRef}
        rowHeight={rowHeight}
        renderContent={shouldRenderDetail}
        column1={row.detailCol1}
        column2={row.detailCol2}
        column3={row.detailCol3}
        overflowFields={row.overflowFields}
        notes={row.notes}
        actions={detailActions}
      >
        {detailChildren}
      </KineticDetailIsland>

      {/* 3. Row Content Layer (.in) - switches smoothly between List & Grid CSS grid */}
      <div ref={innRef} className="in cursor-pointer">
        {/* Track 1: Checkbox (.c-cb) */}
        <button
          type="button"
          role="checkbox"
          data-no-liquid="true"
          data-sq="check"
          data-sq-border="solid"
          data-sq-stroke-w="1.5"
          aria-checked={isSelected}
          aria-label={`${isSelected ? 'Désélectionner' : 'Sélectionner'} ${row.title}`}
          onClick={(e) => {
            e.stopPropagation();
            onSelect?.(rowIdStr, e);
          }}
          className={`cb c-cb relative w-[var(--check,20px)] h-[var(--check,20px)] grid place-items-center p-0 cursor-pointer ${
            isSelected
              ? 'bg-[var(--pri)] [--sq-stroke:var(--pri)] text-[var(--on-pri)]'
              : 'bg-[var(--card)] [--sq-stroke:var(--line)] hover:[--sq-stroke:var(--pri)] text-transparent'
          }`}
        >
          <span className="inline-flex items-center justify-center shrink-0 text-[var(--on-pri)]">
            <Check size={16} strokeWidth={2.4} data-icon-role="checklist-check" aria-hidden="true" className={`transition-opacity duration-120 ${isSelected ? 'opacity-100' : 'opacity-0'}`} />
          </span>
        </button>

        {/* Track 2: Avatar + Primary Identity + Subline (.who.c-who) */}
        {row.identityNode ? (
          <div className="who c-who min-w-0 flex items-center">{row.identityNode}</div>
        ) : (
          <span className="who c-who flex items-center gap-[var(--av-to-text,12px)] min-w-0 text-left rtl:text-right">
            <span
              className="av w-[var(--av-table,40px)] h-[var(--av-table,40px)] rounded-full grid place-items-center t-label font-semibold shrink-0 select-none"
              style={{ backgroundColor: avatarBg, color: avatarFg }}
              aria-hidden="true"
            >
              {initials}
            </span>
            <span className="flex flex-col gap-[var(--name-sub-gap,2px)] min-w-0">
              <span className="flex items-center gap-[var(--s2,8px)] min-w-0">
                <button
                  type="button"
                  data-no-liquid="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenDetails?.(rowIdStr, e.currentTarget);
                  }}
                  className="nm border-0 bg-transparent p-0 text-left rtl:text-right t-label font-bold text-[var(--ink)] hover:text-[var(--brand-text)] truncate cursor-pointer"
                >
                  {row.title}
                </button>
                {(isPinned || row.isPinned || row.vipBadge) && (
                  <span className="inline-flex items-center h-[var(--badge-h,22px)] t-small text-[var(--warn-fg)] bg-[var(--warn-bg)] px-[var(--badge-px,6px)] rounded-full shrink-0">
                    {row.vipBadge || 'VIP'}
                  </span>
                )}
              </span>
              {row.subline && (
                <small className="t-cap tabular-nums text-[var(--text-3)] dark:text-[var(--text-dark-2)] truncate">
                  {row.subline}
                </small>
              )}
            </span>
          </span>
        )}

        {/* Track 3: Status Pill (.c-st) */}
        <span className="c-st">
          {row.statusNode ? (
            row.statusNode
          ) : (
            <span
              className={`pill inline-flex items-center gap-[var(--pill-gap,6px)] h-[var(--pill-h,24px)] px-[var(--pill-px,10px)] rounded-full t-small whitespace-nowrap ${statusPillClass}`}
            >
              <i className="w-[var(--pill-dot,6px)] h-[var(--pill-dot,6px)] rounded-full bg-current shrink-0" />
              {row.statusLabel}
            </span>
          )}
        </span>

        {/* Track 4: Metric / Date Pair (.dt.c-dt) */}
        {row.metricNode ? (
          <div className="dt c-dt min-w-0 flex flex-col gap-[var(--name-sub-gap,2px)] max-w-full">{row.metricNode}</div>
        ) : (
          <span className="dt c-dt flex flex-col gap-[var(--name-sub-gap,2px)] min-w-0 max-w-full">
            <b className="t-label font-semibold tabular-nums text-[var(--ink)] truncate">
              {row.metricPrimary}
            </b>
            {row.metricSecondary && (
              <small className="t-cap tabular-nums text-[var(--muted)] truncate">
                {row.metricSecondary}
              </small>
            )}
          </span>
        )}
      </div>

      {/* 4. Hover Fan Actions (.act) */}
      <KineticRowFan
        recordTitle={row.title}
        actions={fanActions}
        onEdit={onEdit ? (e) => onEdit(rowIdStr, e.currentTarget) : undefined}
        onSecondaryAction={
          onSecondaryAction ? (e) => onSecondaryAction(rowIdStr, e.currentTarget) : undefined
        }
        secondaryIcon={secondaryIcon}
        secondaryLabel={secondaryLabel}
        onDelete={onDelete ? () => onDelete(rowIdStr) : undefined}
      />

      {/* 5. Expand Detail Island Button (.rb) */}
      <button
        ref={rbRef}
        type="button"
        data-no-liquid="true"
        className="rb border-0 bg-[var(--chip)] text-[var(--ink)] cursor-pointer"
        aria-expanded={isExpanded}
        aria-label={`Aperçu rapide de ${row.title}`}
        onClick={(e) => {
          e.stopPropagation();
          onToggleExpand?.(rowIdStr);
        }}
      >
        <ChevronDown size={16} strokeWidth={2} aria-hidden="true" />
      </button>
    </div>
  );
};

export function areRowPropsEqual(prev: KineticRowProps, next: KineticRowProps): boolean {
  if (prev.viewMode !== next.viewMode) return false;
  if (prev.rowHeight !== next.rowHeight) return false;
  if (prev.isSelected !== next.isSelected) return false;
  if (prev.isOpen !== next.isOpen) return false;
  if (prev.isExpanded !== next.isExpanded) return false;
  if (prev.isPinned !== next.isPinned) return false;
  if (prev.className !== next.className) return false;
  if (prev.secondaryLabel !== next.secondaryLabel) return false;
  if (prev.secondaryIcon !== next.secondaryIcon) return false;
  if (prev.detailChildren !== next.detailChildren) return false;
  if (prev.registerRowRefs !== next.registerRowRefs) return false;
  if (prev.onSelect !== next.onSelect) return false;
  if (prev.onToggleExpand !== next.onToggleExpand) return false;
  if (prev.onOpenDetails !== next.onOpenDetails) return false;
  if (prev.onEdit !== next.onEdit) return false;
  if (prev.onSecondaryAction !== next.onSecondaryAction) return false;
  if (prev.onDelete !== next.onDelete) return false;

  const pr = prev.row;
  const nr = next.row;
  if (pr !== nr) {
    if (
      pr.id !== nr.id ||
      pr.title !== nr.title ||
      pr.subline !== nr.subline ||
      pr.statusLabel !== nr.statusLabel ||
      pr.statusVariant !== nr.statusVariant ||
      pr.metricPrimary !== nr.metricPrimary ||
      pr.metricSecondary !== nr.metricSecondary ||
      pr.branchName !== nr.branchName ||
      pr.branchCode !== nr.branchCode ||
      pr.isPinned !== nr.isPinned ||
      pr.vipBadge !== nr.vipBadge ||
      pr.avatarText !== nr.avatarText ||
      pr.avatarColor !== nr.avatarColor ||
      pr.categoryLabel !== nr.categoryLabel ||
      pr.notes !== nr.notes
    ) {
      return false;
    }
  }

  if (prev.fanActions !== next.fanActions) {
    if ((prev.fanActions?.length ?? 0) !== (next.fanActions?.length ?? 0)) return false;
  }
  if (prev.detailActions !== next.detailActions) {
    if ((prev.detailActions?.length ?? 0) !== (next.detailActions?.length ?? 0)) return false;
  }

  return true;
}

export const KineticRow = React.memo(KineticRowInner, areRowPropsEqual);
