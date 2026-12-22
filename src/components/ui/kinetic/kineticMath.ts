/**
 * Pure Math, Constants, and Geometry Calculators for Atrium Kinetic Collection Engine.
 * Zero DOM / React dependencies — directly unit-testable in Node (`node:test` / Vitest).
 */

import type { AppDensity } from '../../../types/index';

export const ROW_H_COMPACT = 56;
export const ROW_H_DEFAULT = 64;
export const ROW_H_COMFORTABLE = 80;

export const ROW_H = ROW_H_DEFAULT;
export const ROW_G = 8;
export const ROW_DH = 150;
export const ROW_B = 40;
export const CARD_H = 172;

export function getRowHeightForDensity(density?: AppDensity | string | null): number {
  if (density === 'compact') return ROW_H_COMPACT;
  if (density === 'comfortable') return ROW_H_COMFORTABLE;
  return ROW_H_DEFAULT;
}

export const TUNES = {
  rowPresence: 24,
  rowExpand: 26,
  rowPosition: 22,
  panel: 24,
  panelExpand: 26,
  tabIndicator: 26,
  modal: 28,
  bulkBar: 26,
  toast: 26,
  metricCountUp: 20,
} as const;

export const clamp = (v: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, v));

export function computeSpringCoefficients(tune: number): { k: number; d: number } {
  return {
    k: 0.08 + (tune / 100) * 0.16,
    d: 0.62 + (tune / 100) * 0.2,
  };
}

export interface RowTargetPlacement {
  x: number;
  y: number;
  w: number;
  h: number;
  eTarget: number;
}

export function getGridColumnCount(containerWidth: number): number {
  const width = Math.max(300, containerWidth || 1200);
  if (width < 780) return 2;
  if (width < 1550) return 3;
  if (width < 2100) return 4;
  return 5;
}

/**
 * Computes list ('l' | 'list') or grid ('g' | 'grid') target placements and total container height.
 */
export function computeRowTargets(
  ids: readonly string[],
  expandedSet: ReadonlySet<string>,
  containerWidth: number,
  viewMode: 'list' | 'grid' | 'l' | 'g',
  rowHeight = ROW_H
): { targets: Map<string, RowTargetPlacement>; totalHeight: number } {
  const W = Math.max(300, containerWidth || 1200);
  const cols = getGridColumnCount(W);
  const cw = (W - (cols - 1) * ROW_G) / cols;
  const isList = viewMode === 'l' || viewMode === 'list';
  let y = 0;

  const targets = new Map<string, RowTargetPlacement>();

  for (let i = 0; i < ids.length; i++) {
    const id = ids[i];
    if (isList) {
      const exp = expandedSet.has(id);
      const yy = y;
      y += rowHeight + ROW_G + (exp ? ROW_DH + ROW_G : 0);
      targets.set(id, {
        x: 0,
        y: yy,
        w: W,
        h: rowHeight,
        eTarget: exp ? 100 : 0,
      });
    } else {
      const x = (i % cols) * (cw + ROW_G);
      const yy = Math.floor(i / cols) * (CARD_H + ROW_G);
      targets.set(id, {
        x,
        y: yy,
        w: cw,
        h: CARD_H,
        eTarget: 0,
      });
    }
  }

  const totalHeight = isList ? y : Math.ceil(ids.length / cols) * (CARD_H + ROW_G);
  return { targets, totalHeight };
}

export interface RowVisualGeometry {
  qv: number;
  e: number;
  slabTop: number;
  slabHeight: number;
  innerOpacity: number;
  pointerInteractive: boolean;
  chevronRotateDeg: number;
  islandVisible: boolean;
  islandLeft: number;
  islandTop: number;
  islandWidth: number;
  islandHeight: number;
  islandRadius: number;
  detailTop: number;
  detailHeight: number;
  detailOpacity: number;
  detailInteractive: boolean;
}

export function computeRowVisualGeometry(
  pX: number,
  eX: number,
  w: number,
  h: number,
  viewMode: 'list' | 'grid' | 'l' | 'g',
  rowHeight = ROW_H
): RowVisualGeometry {
  const isList = viewMode === 'l' || viewMode === 'list';
  const baseRowH = isList ? rowHeight : ROW_H;
  const p = pX / 100;
  const qv = clamp(p, 0, 1.05);
  const e = clamp(eX / 100, 0, 1.1);

  const slabTop = (h * (1 - qv)) / 2;
  const slabHeight = Math.max(0, h * qv);
  const innerOpacity = clamp((p - 0.5) / 0.4, 0, 1);
  const pointerInteractive = p > 0.6;
  const chevronRotateDeg = e * 180;

  const islandVisible = isList && e >= 0.01;
  const islandLeft = (w - 14 - ROW_B) * (1 - e);
  const islandTop = (baseRowH / 2 - ROW_B / 2) * (1 - e) + (baseRowH + ROW_G) * e;
  const islandWidth = Math.max(0, ROW_B + (w - ROW_B) * e);
  const islandHeight = Math.max(0, ROW_B + (ROW_DH - ROW_B) * e);
  const islandRadius = 19 - 3 * e;

  const detailTop = baseRowH + ROW_G;
  const detailHeight = ROW_DH;
  const detailOpacity = clamp((e - 0.55) / 0.35, 0, 1);
  const detailInteractive = isList && detailOpacity > 0.6;

  return {
    qv,
    e,
    slabTop,
    slabHeight,
    innerOpacity,
    pointerInteractive,
    chevronRotateDeg,
    islandVisible,
    islandLeft,
    islandTop,
    islandWidth,
    islandHeight,
    islandRadius,
    detailTop,
    detailHeight,
    detailOpacity,
    detailInteractive,
  };
}

export interface PanelVisualMetrics {
  pq: number;
  translateX: number;
  scrimOpacity: number;
  visible: boolean;
}

export function computePanelMetrics(
  ppX: number,
  ppTarget: number,
  travelDistance = 620,
  isRtl = false
): PanelVisualMetrics {
  const pq = clamp(ppX / 100, 0, 1.08);
  const rawTx = (1 - pq) * travelDistance;
  return {
    pq,
    translateX: isRtl ? (rawTx === 0 ? 0 : -rawTx) : rawTx,
    scrimOpacity: clamp(pq, 0, 1),
    visible: !(ppX < 1 && ppTarget === 0),
  };
}

export const PANEL_MIN_WIDTH_PX = 420;
export const PANEL_MAX_WIDTH_PX = 680;
export const PANEL_VIEWPORT_FRACTION = 0.42;
export const PANEL_EXPAND_MIN_GAIN_PX = 40;

export interface PanelExpandMetrics {
  progress: number;
  widthPx: number;
  isAtCollapsedEdge: boolean;
}

export function computePanelBaseWidth(viewportWidth: number, insetPx = 12): number {
  const vw = Math.max(0, viewportWidth || 0);
  const maxAvailable = Math.max(0, vw - insetPx * 2);
  const preferred = clamp(vw * PANEL_VIEWPORT_FRACTION, PANEL_MIN_WIDTH_PX, PANEL_MAX_WIDTH_PX);
  return Math.min(maxAvailable, preferred);
}

export function computePanelFullWidth(viewportWidth: number, insetPx = 12): number {
  const vw = Math.max(0, viewportWidth || 0);
  const maxAvailable = Math.max(0, vw - insetPx * 2);
  return Math.max(computePanelBaseWidth(vw, insetPx), maxAvailable);
}

export function canExpandPanel(viewportWidth: number, insetPx = 12): boolean {
  const baseW = computePanelBaseWidth(viewportWidth, insetPx);
  const fullW = computePanelFullWidth(viewportWidth, insetPx);
  return fullW - baseW > PANEL_EXPAND_MIN_GAIN_PX;
}

export function computePanelExpandMetrics(
  expX: number,
  baseWidth: number,
  fullWidth: number
): PanelExpandMetrics {
  const safeBase = Math.max(0, baseWidth);
  const safeFull = Math.max(safeBase, fullWidth);
  const progress = clamp(expX / 100, 0, 1);
  const rawWidth = safeBase + (safeFull - safeBase) * progress;
  const widthPx = clamp(Math.round(rawWidth * 2) / 2, safeBase, safeFull);
  return {
    progress,
    widthPx,
    isAtCollapsedEdge: expX <= 0.05,
  };
}

export const WINDOW_OVERSCAN_PX = 440;
export const WINDOW_HYSTERESIS_PX = 180;

export function doesRowOverlapWindow(
  y: number,
  h: number,
  isExpanded: boolean,
  minY: number,
  maxY: number
): boolean {
  const bottom = y + h + (isExpanded ? ROW_DH + ROW_G : 0);
  return bottom >= minY && y <= maxY;
}

export interface BulkBarMetrics {
  bp: number;
  visible: boolean;
  opacity: number;
  translateY: number;
  scale: number;
}

export function computeBulkBarMetrics(barX: number, barTarget: number): BulkBarMetrics {
  const bp = clamp(barX / 100, 0, 1.15);
  return {
    bp,
    visible: !(barX < 1 && barTarget === 0),
    opacity: clamp(bp * 1.6, 0, 1),
    translateY: (bp - 1) * 46,
    scale: 0.9 + 0.1 * bp,
  };
}

export const MODAL_SPRING_COEFFS = { k: 0.45, d: 0.42 } as const;
export const KINETIC_MODAL_START_SCALE = 0.86;
export const KINETIC_MODAL_SCALE_RANGE = 0.14;
export const KINETIC_MODAL_CLOSE_X_THRESHOLD = 1.5;
export const KINETIC_MODAL_SETTLE_EPSILON = 0.08;

export interface ModalMetrics {
  p: number;
  opacity: number;
  scale: number;
}

export function computeKineticModalMetrics(springX: number, reducedMotion: boolean): ModalMetrics {
  const p = clamp(springX / 100, 0, 1.05);
  const opacity = clamp(p * 1.6, 0, 1);
  if (reducedMotion) {
    return { p, opacity, scale: 1 };
  }
  return {
    p,
    opacity,
    scale: clamp(KINETIC_MODAL_START_SCALE + KINETIC_MODAL_SCALE_RANGE * p, KINETIC_MODAL_START_SCALE, 1.03),
  };
}

export interface RectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

export function computeKineticModalTransformOrigin(
  triggerRect: RectLike | null | undefined,
  dialogRect: RectLike | null | undefined,
  viewportWidth = 1280,
  viewportHeight = 800
): string {
  if (!triggerRect || !dialogRect || dialogRect.width <= 0 || dialogRect.height <= 0) {
    return 'center center';
  }
  if (triggerRect.width <= 0 || triggerRect.height <= 0) {
    return 'center center';
  }
  const triggerRight = triggerRect.left + triggerRect.width;
  const triggerBottom = triggerRect.top + triggerRect.height;
  if (
    triggerBottom <= 0 ||
    triggerRect.top >= viewportHeight ||
    triggerRight <= 0 ||
    triggerRect.left >= viewportWidth
  ) {
    return 'center center';
  }

  const triggerCenterX = triggerRect.left + triggerRect.width / 2;
  const triggerCenterY = triggerRect.top + triggerRect.height / 2;
  const dialogLeft = Number.isFinite(dialogRect.left)
    ? dialogRect.left
    : Math.max(0, (viewportWidth - dialogRect.width) / 2);
  const dialogTop = Number.isFinite(dialogRect.top)
    ? dialogRect.top
    : Math.max(0, (viewportHeight - dialogRect.height) / 2);

  return `${Math.round(triggerCenterX - dialogLeft)}px ${Math.round(triggerCenterY - dialogTop)}px`;
}

export function shouldFinishModalClosing(springX: number, springTarget: number): boolean {
  return springTarget === 0 && springX <= KINETIC_MODAL_CLOSE_X_THRESHOLD;
}

export interface KineticSlotColumnInput {
  key?: string;
  id?: string;
  header: string;
  sortable?: boolean;
  accessorKey?: string;
}

export interface KineticMappedColumns {
  identity: KineticSlotColumnInput;
  category: KineticSlotColumnInput;
  status: KineticSlotColumnInput;
  metric: KineticSlotColumnInput;
  branch: KineticSlotColumnInput;
  overflowIndices: number[];
  originalIndices: {
    identity: number;
    category: number;
    status: number;
    metric: number;
    branch: number;
  };
}

const BRANCH_KEY_REGEX = /^(branch|facility|warehouse|site|agency|depot|succursale)/i;
const STATUS_KEY_REGEX = /(status|state|etat|statut|stage|phase|access|disponibilite)/i;
const DATE_METRIC_KEY_REGEX = /(date|expir|amount|total|price|montant|cout|cost|solde|balance|created|updated|due|time|heure|duration)/i;

/**
 * Pure slot mapper converting legacy arbitrary-length columns arrays into the exact
 * 5 sortable headers (Identity, Domain Pill, Status, Date/Metric, Mandatory Branch)
 * plus overflow column indices routed into the 4-column Detail Island.
 */
export function mapLegacyColumnsToKineticSlots(
  columns: readonly KineticSlotColumnInput[],
  branchHeaderLabel = 'Branch'
): KineticMappedColumns {
  const n = columns.length;
  const used = new Set<number>();

  let branchIdx = -1;
  for (let i = 0; i < n; i++) {
    const k = columns[i].key || columns[i].id || columns[i].accessorKey || '';
    if (BRANCH_KEY_REGEX.test(k)) {
      branchIdx = i;
      used.add(i);
      break;
    }
  }

  let identityIdx = -1;
  for (let i = 0; i < n; i++) {
    if (!used.has(i)) {
      identityIdx = i;
      used.add(i);
      break;
    }
  }

  let statusIdx = -1;
  for (let i = 0; i < n; i++) {
    if (used.has(i)) continue;
    const k = columns[i].key || columns[i].id || columns[i].accessorKey || '';
    if (STATUS_KEY_REGEX.test(k)) {
      statusIdx = i;
      used.add(i);
      break;
    }
  }

  let metricIdx = -1;
  for (let i = 0; i < n; i++) {
    if (used.has(i)) continue;
    const k = columns[i].key || columns[i].id || columns[i].accessorKey || '';
    if (DATE_METRIC_KEY_REGEX.test(k)) {
      metricIdx = i;
      used.add(i);
      break;
    }
  }

  let categoryIdx = -1;
  for (let i = 0; i < n; i++) {
    if (used.has(i)) continue;
    const k = columns[i].key || columns[i].id || columns[i].accessorKey || '';
    if (!/^actions?$/i.test(k)) {
      categoryIdx = i;
      used.add(i);
      break;
    }
  }

  // Fallback fill for remaining empty primary slots (ignoring trailing 'actions' col if others exist)
  const pickNextUnused = (): number => {
    for (let i = 0; i < n; i++) {
      if (used.has(i)) continue;
      const k = columns[i].key || columns[i].id || columns[i].accessorKey || '';
      if (/^actions?$/i.test(k)) continue;
      used.add(i);
      return i;
    }
    return -1;
  };

  if (categoryIdx === -1) categoryIdx = pickNextUnused();
  if (statusIdx === -1) statusIdx = pickNextUnused();
  if (metricIdx === -1) metricIdx = pickNextUnused();

  const overflowIndices: number[] = [];
  if (categoryIdx >= 0) {
    overflowIndices.push(categoryIdx);
  }
  for (let i = 0; i < n; i++) {
    if (!used.has(i)) {
      const k = columns[i].key || columns[i].id || columns[i].accessorKey || '';
      if (!/^actions?$/i.test(k)) {
        overflowIndices.push(i);
      }
    }
  }

  const fallbackCol = (idx: number, defKey: string, defHeader: string): KineticSlotColumnInput =>
    idx >= 0 && columns[idx]
      ? columns[idx]
      : { key: defKey, header: defHeader, sortable: idx >= 0 };

  return {
    identity: fallbackCol(identityIdx, 'title', 'Element'),
    category: fallbackCol(categoryIdx, 'category', 'Category'),
    status: fallbackCol(statusIdx, 'status', 'Status'),
    metric: fallbackCol(metricIdx, 'metric', 'Details'),
    branch:
      branchIdx >= 0
        ? columns[branchIdx]
        : { key: 'branch', header: branchHeaderLabel, sortable: true },
    overflowIndices,
    originalIndices: {
      identity: identityIdx,
      category: categoryIdx,
      status: statusIdx,
      metric: metricIdx,
      branch: branchIdx,
    },
  };
}
