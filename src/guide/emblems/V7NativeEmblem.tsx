import React, { useId, useMemo } from 'react';
import type { BusinessCategory } from '../../types/index';
import type { EmblemGenerator } from '../guideTypes';
import {
  resolveEmblemSpec,
  V7_CORE_CREAM,
  V7_DARK_GROUND,
  V7_WARM_IVORY,
  type EmblemVisualSpec,
} from './v7NativeEmblems';

export interface V7NativeEmblemProps {
  emblemKey: string;
  category?: BusinessCategory;
  generatorOverride?: EmblemGenerator;
  /** Compact mode thickens strokes for 40px–96px badges */
  compact?: boolean;
  className?: string;
}

const VB = 420;
const CX = 210;
const CY = 210;

function f(n: number): number {
  return Math.round(n * 100) / 100;
}

function pal(spec: EmblemVisualSpec, idx: number): string {
  return spec.palette[((idx % 5) + 5) % 5];
}

/**
 * Layer 2/3 V6 atmospheric depth field + generator backdrop:
 * - Soft radial ambient glow behind hero
 * - Widely spaced harmonic hairlines (zero moiré)
 * - Generator-native lines extending to the bleeding canvas edge
 */
export function buildGeneratorBackdrop(
  spec: EmblemVisualSpec,
  compact: boolean
): React.ReactNode {
  const swLine = compact ? 1.55 : 1.15;
  const nodes: React.ReactNode[] = [];

  // Faint universal depth horizon field (subtle rings)
  if (!compact) {
    [104, 146, 188].forEach((r, idx) => {
      nodes.push(
        <circle
          key={`field-r-${idx}`}
          cx={CX}
          cy={CY}
          r={r}
          fill="none"
          stroke={pal(spec, idx)}
          strokeWidth={1}
          strokeOpacity={0.14}
        />
      );
    });
  }

  if (spec.generator === 'emit') {
    const rayCount = compact ? 20 : 32;
    for (let i = 0; i < rayCount; i++) {
      const a = (i / rayCount) * Math.PI * 2;
      const rIn = i % 2 === 0 ? 64 : 82;
      const rOut = 196 + (i % 3) * 24;
      const hue = pal(spec, i);
      nodes.push(
        <line
          key={`ray-${i}`}
          x1={f(CX + Math.cos(a) * rIn)}
          y1={f(CY + Math.sin(a) * rIn)}
          x2={f(CX + Math.cos(a) * rOut)}
          y2={f(CY + Math.sin(a) * rOut)}
          stroke={hue}
          strokeWidth={i % 4 === 0 ? f(swLine * 1.45) : swLine}
          strokeOpacity={i % 2 === 0 ? 0.42 : 0.24}
          strokeLinecap="round"
        />
      );
    }
    return nodes;
  }

  if (spec.generator === 'tunnel') {
    const steps = compact ? 9 : 13;
    const vx = CX + 26;
    const vy = CY - 24;
    for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1);
      const px = f(vx + (CX - vx) * t);
      const py = f(vy + (CY - vy) * t);
      const r = f(46 + t * 144);
      nodes.push(
        <circle
          key={`tun-${i}`}
          cx={px}
          cy={py}
          r={r}
          fill="none"
          stroke={pal(spec, i)}
          strokeWidth={f(swLine + t * 0.55)}
          strokeOpacity={0.16 + t * 0.44}
        />
      );
    }
    const spokes = compact ? 12 : 18;
    for (let j = 0; j < spokes; j++) {
      const a = (j / spokes) * Math.PI * 2;
      nodes.push(
        <line
          key={`tun-e-${j}`}
          x1={f(vx + Math.cos(a) * 26)}
          y1={f(vy + Math.sin(a) * 26)}
          x2={f(CX + Math.cos(a) * 215)}
          y2={f(CY + Math.sin(a) * 215)}
          stroke={pal(spec, j)}
          strokeWidth={swLine}
          strokeOpacity={0.22}
          strokeLinecap="round"
        />
      );
    }
    return nodes;
  }

  if (spec.generator === 'orbit') {
    const rings = compact ? 6 : 9;
    for (let i = 0; i < rings; i++) {
      const r = 78 + i * 14.5;
      nodes.push(
        <circle
          key={`orb-${i}`}
          cx={CX}
          cy={CY}
          r={f(r)}
          fill="none"
          stroke={pal(spec, i)}
          strokeWidth={swLine}
          strokeOpacity={0.22 + (i % 3) * 0.12}
        />
      );
    }
    const sats = 6;
    for (let s = 0; s < sats; s++) {
      const a = (s / sats) * Math.PI * 2 - Math.PI / 6;
      const dist = s % 2 === 0 ? 128 : 162;
      const sx = f(CX + Math.cos(a) * dist);
      const sy = f(CY + Math.sin(a) * dist);
      const hue = pal(spec, s);
      nodes.push(
        <g key={`sat-${s}`}>
          <circle
            cx={sx}
            cy={sy}
            r={compact ? 11 : 9}
            fill="none"
            stroke={hue}
            strokeWidth={compact ? 1.7 : 1.4}
            strokeOpacity={0.82}
          />
          <circle cx={sx} cy={sy} r={3.2} fill={spec.creamColor || V7_CORE_CREAM} />
        </g>
      );
    }
    return nodes;
  }

  // 'ripple': drifting organic wave halos
  const waves = compact ? 10 : 14;
  for (let i = 0; i < waves; i++) {
    const t = i / (waves - 1);
    const driftX = f(Math.sin(t * Math.PI * 2) * 16);
    const driftY = f(Math.cos(t * Math.PI * 1.5) * 12);
    nodes.push(
      <ellipse
        key={`rip-${i}`}
        cx={f(CX + driftX)}
        cy={f(CY + driftY)}
        rx={f(68 + t * 124)}
        ry={f(60 + t * 116)}
        fill="none"
        stroke={pal(spec, i)}
        strokeWidth={swLine}
        strokeOpacity={0.62 - t * 0.44}
      />
    );
  }
  return nodes;
}

/**
 * Pure line-native iconic hero motifs matching Atrium Illustration v7 PDF.
 * Every emblem stays recognizable at both 44px compact and 380px modal sizes.
 */
export function buildHeroMotif(
  spec: EmblemVisualSpec,
  compact: boolean
): React.ReactNode {
  const swMain = compact ? 2.6 : 2.15;
  const swMid = compact ? 2.0 : 1.6;
  const swFine = compact ? 1.5 : 1.25;
  const groundColor = spec.groundColor || V7_DARK_GROUND;
  const inkColor = spec.inkColor || V7_WARM_IVORY;
  const creamColor = spec.creamColor || V7_CORE_CREAM;
  const items: React.ReactNode[] = [];

  switch (spec.motif) {
    case 'wheel_spokes': {
      // Tread rims + twin V-spokes + 5-bolt hub
      [96, 86, 76, 66, 26, 15].forEach((r, idx) => {
        items.push(
          <circle
            key={`wh-r-${idx}`}
            cx={CX}
            cy={CY}
            r={r}
            fill="none"
            stroke={idx === 0 || idx === 4 ? inkColor : pal(spec, idx)}
            strokeWidth={idx <= 1 || idx === 4 ? swMain : swFine}
          />
        );
      });
      for (let k = 0; k < 5; k++) {
        const baseA = (k / 5) * Math.PI * 2 - Math.PI / 2;
        [-0.14, 0.14].forEach((off, oi) => {
          const a = baseA + off;
          items.push(
            <line
              key={`wh-sp-${k}-${oi}`}
              x1={f(CX + Math.cos(a) * 26)}
              y1={f(CY + Math.sin(a) * 26)}
              x2={f(CX + Math.cos(baseA + off * 0.45) * 74)}
              y2={f(CY + Math.sin(baseA + off * 0.45) * 74)}
              stroke={oi === 0 ? inkColor : pal(spec, k)}
              strokeWidth={swMid}
              strokeLinecap="round"
            />
          );
        });
        items.push(
          <circle
            key={`wh-lug-${k}`}
            cx={f(CX + Math.cos(baseA) * 20)}
            cy={f(CY + Math.sin(baseA) * 20)}
            r={2.5}
            fill={creamColor}
          />
        );
      }
      items.push(<circle key="hub" cx={CX} cy={CY} r={4} fill={creamColor} />);
      return items;
    }

    case 'wheat_ear': {
      // Angled golden wheat ear with stacked offset grain contours + crisp whiskers
      items.push(
        <g key="wheat" transform={`rotate(-14 ${CX} ${CY})`}>
          <line
            x1={CX}
            y1={CY + 96}
            x2={CX}
            y2={CY - 82}
            stroke={inkColor}
            strokeWidth={swMain}
            strokeLinecap="round"
          />
          {Array.from({ length: 6 }).map((_, i) => {
            const y = CY + 52 - i * 24;
            const span = 38 - i * 2.5;
            const hue = pal(spec, i);
            return (
              <g key={`gr-${i}`}>
                <path
                  d={`M ${CX} ${y} C ${CX - span} ${y - 4}, ${CX - span * 1.1} ${y - 24}, ${CX - 12} ${y - 34} C ${CX - 3} ${y - 20}, ${CX} ${y - 8}, ${CX} ${y}`}
                  fill="none"
                  stroke={i % 2 === 0 ? inkColor : hue}
                  strokeWidth={swMain}
                  strokeLinejoin="round"
                />
                <path
                  d={`M ${CX} ${y} C ${CX + span} ${y - 4}, ${CX + span * 1.1} ${y - 24}, ${CX + 12} ${y - 34} C ${CX + 3} ${y - 20}, ${CX} ${y - 8}, ${CX} ${y}`}
                  fill="none"
                  stroke={i % 2 === 1 ? inkColor : hue}
                  strokeWidth={swMain}
                  strokeLinejoin="round"
                />
                <line
                  x1={CX - 14}
                  y1={y - 34}
                  x2={CX - 28}
                  y2={y - 54}
                  stroke={hue}
                  strokeWidth={swFine}
                  strokeLinecap="round"
                />
                <line
                  x1={CX + 14}
                  y1={y - 34}
                  x2={CX + 28}
                  y2={y - 54}
                  stroke={hue}
                  strokeWidth={swFine}
                  strokeLinecap="round"
                />
              </g>
            );
          })}
          <circle cx={CX} cy={CY - 88} r={3.8} fill={creamColor} />
        </g>
      );
      return items;
    }

    case 'vital_flower': {
      // Nested medical cross pulse contours + ECG rhythm trace
      [1, 0.82, 0.64, 0.46, 0.28].forEach((s, idx) => {
        const w = f(82 * s);
        const arm = f(28 * s);
        items.push(
          <path
            key={`mc-${idx}`}
            d={`M ${CX - arm} ${CY - w} H ${CX + arm} V ${CY - arm} H ${CX + w} V ${CY + arm} H ${CX + arm} V ${CY + w} H ${CX - arm} V ${CY + arm} H ${CX - w} V ${CY - arm} H ${CX - arm} Z`}
            fill="none"
            stroke={idx === 0 ? inkColor : pal(spec, idx)}
            strokeWidth={idx === 0 ? swMain : swMid}
            strokeLinejoin="round"
          />
        );
      });
      items.push(
        <polyline
          key="ecg"
          points={`${CX - 92},${CY} ${CX - 34},${CY} ${CX - 18},${CY - 28} ${CX},${CY + 32} ${CX + 18},${CY - 22} ${CX + 34},${CY} ${CX + 92},${CY}`}
          fill="none"
          stroke={creamColor}
          strokeWidth={swMain}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
      return items;
    }

    case 'gyro_rings': {
      // Athletic kinetic gym rings + barbell axis
      [88, 72, 54].forEach((r, idx) => {
        items.push(
          <circle
            key={`gy-c-${idx}`}
            cx={CX}
            cy={CY}
            r={r}
            fill="none"
            stroke={idx === 0 ? inkColor : pal(spec, idx)}
            strokeWidth={idx === 0 ? swMain : swMid}
          />
        );
      });
      items.push(
        <ellipse
          key="gy-e1"
          cx={CX}
          cy={CY}
          rx={98}
          ry={38}
          transform={`rotate(30 ${CX} ${CY})`}
          fill="none"
          stroke={creamColor}
          strokeWidth={swMain}
        />,
        <ellipse
          key="gy-e2"
          cx={CX}
          cy={CY}
          rx={98}
          ry={38}
          transform={`rotate(-30 ${CX} ${CY})`}
          fill="none"
          stroke={pal(spec, 3)}
          strokeWidth={swMain}
        />,
        <circle key="gy-hub" cx={CX} cy={CY} r={4.2} fill={creamColor} />
      );
      return items;
    }

    case 'lotus_bloom': {
      for (let p = 0; p < 8; p++) {
        const deg = (p / 8) * 360;
        const hue = pal(spec, p);
        items.push(
          <path
            key={`lot-o-${p}`}
            d={`M ${CX} ${CY} Q ${CX + 26} ${CY - 52} ${CX} ${CY - 92} Q ${CX - 26} ${CY - 52} ${CX} ${CY}`}
            transform={`rotate(${deg} ${CX} ${CY})`}
            fill="none"
            stroke={p % 2 === 0 ? inkColor : hue}
            strokeWidth={swMain}
            strokeLinejoin="round"
          />,
          <path
            key={`lot-i-${p}`}
            d={`M ${CX} ${CY} Q ${CX + 12} ${CY - 36} ${CX} ${CY - 66} Q ${CX - 12} ${CY - 36} ${CX} ${CY}`}
            transform={`rotate(${deg} ${CX} ${CY})`}
            fill="none"
            stroke={hue}
            strokeWidth={swFine}
          />
        );
      }
      items.push(<circle key="lot-hub" cx={CX} cy={CY} r={4} fill={creamColor} />);
      return items;
    }

    case 'plate_stack': {
      // POS tiered service dome / plate rims + counter base
      for (let i = 0; i < 6; i++) {
        const y = CY + 46 - i * 16;
        const rx = 86 - i * 9;
        items.push(
          <ellipse
            key={`pl-e-${i}`}
            cx={CX}
            cy={y}
            rx={rx}
            ry={20 - i * 1.4}
            fill="none"
            stroke={i === 0 ? inkColor : pal(spec, i)}
            strokeWidth={i === 0 ? swMain : swMid}
          />
        );
      }
      items.push(
        <path
          key="pl-dome"
          d={`M ${CX - 66} ${CY - 26} A 66 58 0 0 1 ${CX + 66} ${CY - 26}`}
          fill="none"
          stroke={inkColor}
          strokeWidth={swMain}
        />,
        <circle key="pl-knob" cx={CX} cy={CY - 88} r={4.2} fill={creamColor} />
      );
      return items;
    }

    case 'diamond_portal': {
      for (let i = 0; i < 9; i++) {
        const s = 0.2 + (i / 8) * 0.8;
        const r = f(92 * s);
        items.push(
          <polygon
            key={`dm-${i}`}
            points={`${CX},${CY - r} ${CX + r},${CY} ${CX},${CY + r} ${CX - r},${CY}`}
            fill="none"
            stroke={i === 8 ? inkColor : pal(spec, i)}
            strokeWidth={i >= 7 ? swMain : swFine}
          />
        );
      }
      items.push(
        <line key="dm-h" x1={CX - 98} y1={CY} x2={CX + 98} y2={CY} stroke={creamColor} strokeWidth={swFine} strokeOpacity={0.7} />,
        <line key="dm-v" x1={CX} y1={CY - 98} x2={CX} y2={CY + 98} stroke={creamColor} strokeWidth={swFine} strokeOpacity={0.7} />,
        <circle key="dm-c" cx={CX} cy={CY} r={4} fill={creamColor} />
      );
      return items;
    }

    case 'dial_clock': {
      [90, 78, 66].forEach((r, idx) => {
        items.push(
          <circle
            key={`cl-r-${idx}`}
            cx={CX}
            cy={CY}
            r={r}
            fill="none"
            stroke={idx === 0 ? inkColor : pal(spec, idx)}
            strokeWidth={idx === 0 ? swMain : swFine}
          />
        );
      });
      for (let h = 0; h < 12; h++) {
        const a = (h / 12) * Math.PI * 2 - Math.PI / 2;
        const major = h % 3 === 0;
        items.push(
          <line
            key={`cl-t-${h}`}
            x1={f(CX + Math.cos(a) * (major ? 56 : 62))}
            y1={f(CY + Math.sin(a) * (major ? 56 : 62))}
            x2={f(CX + Math.cos(a) * 74)}
            y2={f(CY + Math.sin(a) * 74)}
            stroke={major ? inkColor : pal(spec, h)}
            strokeWidth={major ? swMain : swFine}
            strokeLinecap="round"
          />
        );
      }
      items.push(
        <line key="cl-h" x1={CX} y1={CY} x2={CX + 28} y2={CY - 22} stroke={creamColor} strokeWidth={swMain * 1.15} strokeLinecap="round" />,
        <line key="cl-m" x1={CX} y1={CY} x2={CX - 14} y2={CY - 52} stroke={inkColor} strokeWidth={swMain} strokeLinecap="round" />,
        <circle key="cl-hub" cx={CX} cy={CY} r={4} fill={creamColor} />
      );
      return items;
    }

    case 'crown_leaf': {
      // Education mortarboard diamond cap + arched laurel contours
      [1, 0.78, 0.56].forEach((s, idx) => {
        const dx = f(88 * s);
        const dy = f(40 * s);
        items.push(
          <polygon
            key={`cap-${idx}`}
            points={`${CX},${CY - 18 - dy} ${CX + dx},${CY - 18} ${CX},${CY - 18 + dy} ${CX - dx},${CY - 18}`}
            fill="none"
            stroke={idx === 0 ? inkColor : pal(spec, idx)}
            strokeWidth={idx === 0 ? swMain : swFine}
          />
        );
      });
      items.push(
        <path
          key="cap-base"
          d={`M ${CX - 48} ${CY + 4} V ${CY + 40} Q ${CX} ${CY + 60} ${CX + 48} ${CY + 40} V ${CY + 4}`}
          fill="none"
          stroke={pal(spec, 2)}
          strokeWidth={swMain}
          strokeLinejoin="round"
        />,
        <line key="tassel" x1={CX + 82} y1={CY - 18} x2={CX + 82} y2={CY + 46} stroke={creamColor} strokeWidth={swMain} strokeLinecap="round" />,
        <circle key="tassel-dot" cx={CX + 82} cy={CY + 52} r={3.8} fill={creamColor} />
      );
      return items;
    }

    case 'ribbon_loop': {
      [1, 0.78, 0.56].forEach((s, idx) => {
        items.push(
          <ellipse
            key={`rl-1-${idx}`}
            cx={CX}
            cy={CY}
            rx={f(94 * s)}
            ry={f(42 * s)}
            transform={`rotate(42 ${CX} ${CY})`}
            fill="none"
            stroke={idx === 0 ? inkColor : pal(spec, idx)}
            strokeWidth={idx === 0 ? swMain : swMid}
          />,
          <ellipse
            key={`rl-2-${idx}`}
            cx={CX}
            cy={CY}
            rx={f(94 * s)}
            ry={f(42 * s)}
            transform={`rotate(-42 ${CX} ${CY})`}
            fill="none"
            stroke={pal(spec, idx + 2)}
            strokeWidth={idx === 0 ? swMain : swMid}
          />
        );
      });
      items.push(<circle key="rl-hub" cx={CX} cy={CY} r={4} fill={creamColor} />);
      return items;
    }

    case 'crate_tiers': {
      // Isometric wholesale stacked crate contours + pallet bars
      [1, 0.74, 0.48].forEach((s, idx) => {
        const w = f(76 * s);
        const h = f(44 * s);
        items.push(
          <polygon
            key={`cr-top-${idx}`}
            points={`${CX},${CY - 84 * s} ${CX + w},${CY - 40 * s} ${CX},${CY + 4 * s} ${CX - w},${CY - 40 * s}`}
            fill="none"
            stroke={idx === 0 ? inkColor : pal(spec, idx)}
            strokeWidth={idx === 0 ? swMain : swMid}
            strokeLinejoin="round"
          />
        );
        if (idx === 0) {
          items.push(
            <path
              key="cr-body"
              d={`M ${CX - w} ${CY - 40} V ${CY + h} L ${CX} ${CY + 84} L ${CX + w} ${CY + h} V ${CY - 40}`}
              fill="none"
              stroke={inkColor}
              strokeWidth={swMain}
              strokeLinejoin="round"
            />,
            <line key="cr-mid" x1={CX} y1={CY + 4} x2={CX} y2={CY + 84} stroke={creamColor} strokeWidth={swMain} />
          );
        }
      });
      for (let s = 1; s <= 3; s++) {
        const yOff = s * 19;
        items.push(
          <polyline
            key={`cr-sl-${s}`}
            points={`${CX - 76},${CY - 40 + yOff} ${CX},${CY + 4 + yOff} ${CX + 76},${CY - 40 + yOff}`}
            fill="none"
            stroke={pal(spec, s + 1)}
            strokeWidth={swFine}
          />
        );
      }
      return items;
    }

    case 'arch_frame': {
      // Real estate nested architectural portal arches + central keyhole silhouette
      [1, 0.82, 0.64, 0.46].forEach((s, idx) => {
        const w = f(72 * s);
        const h = f(84 * s);
        items.push(
          <path
            key={`arch-${idx}`}
            d={`M ${CX - w} ${CY + h} V ${CY - h * 0.14} A ${w} ${w} 0 0 1 ${CX + w} ${CY - h * 0.14} V ${CY + h} Z`}
            fill="none"
            stroke={idx === 0 ? inkColor : pal(spec, idx)}
            strokeWidth={idx === 0 ? swMain : swMid}
            strokeLinejoin="round"
          />
        );
      });
      items.push(
        <circle key="kh-top" cx={CX} cy={CY - 10} r={11} fill="none" stroke={creamColor} strokeWidth={swMain} />,
        <path key="kh-stem" d={`M ${CX - 6} ${CY} L ${CX - 10} ${CY + 30} H ${CX + 10} L ${CX + 6} ${CY}`} fill="none" stroke={creamColor} strokeWidth={swMain} strokeLinejoin="round" />
      );
      return items;
    }

    case 'press_layers': {
      // Manufacturing toothed gear rings + horizontal press die horizons
      items.push(<circle key="pr-o" cx={CX} cy={CY} r={74} fill="none" stroke={inkColor} strokeWidth={swMain} />);
      items.push(<circle key="pr-i" cx={CX} cy={CY} r={48} fill="none" stroke={pal(spec, 2)} strokeWidth={swMid} />);
      for (let g = 0; g < 12; g++) {
        const a = (g / 12) * Math.PI * 2;
        items.push(
          <line
            key={`pr-t-${g}`}
            x1={f(CX + Math.cos(a) * 74)}
            y1={f(CY + Math.sin(a) * 74)}
            x2={f(CX + Math.cos(a) * 90)}
            y2={f(CY + Math.sin(a) * 90)}
            stroke={g % 2 === 0 ? creamColor : pal(spec, g)}
            strokeWidth={swMain * 1.25}
            strokeLinecap="round"
          />
        );
      }
      [-24, 0, 24].forEach((dy, idx) => {
        items.push(
          <rect
            key={`pr-l-${idx}`}
            x={CX - 54}
            y={CY + dy - 4}
            width={108}
            height={8}
            rx={4}
            fill="none"
            stroke={idx === 1 ? creamColor : pal(spec, idx)}
            strokeWidth={swFine}
          />
        );
      });
      return items;
    }

    case 'balance_shield': {
      // Legal shield contours + balanced scales beam
      [1, 0.8, 0.6].forEach((s, idx) => {
        const w = f(76 * s);
        const h = f(86 * s);
        items.push(
          <path
            key={`sh-${idx}`}
            d={`M ${CX - w} ${CY - h * 0.72} L ${CX} ${CY - h} L ${CX + w} ${CY - h * 0.72} V ${CY + h * 0.14} Q ${CX + w} ${CY + h * 0.72} ${CX} ${CY + h} Q ${CX - w} ${CY + h * 0.72} ${CX - w} ${CY + h * 0.14} Z`}
            fill="none"
            stroke={idx === 0 ? inkColor : pal(spec, idx)}
            strokeWidth={idx === 0 ? swMain : swMid}
            strokeLinejoin="round"
          />
        );
      });
      items.push(
        <line key="sc-p" x1={CX} y1={CY - 36} x2={CX} y2={CY + 34} stroke={creamColor} strokeWidth={swMain} />,
        <line key="sc-b" x1={CX - 40} y1={CY - 18} x2={CX + 40} y2={CY - 18} stroke={inkColor} strokeWidth={swMain} strokeLinecap="round" />,
        <path key="sc-l" d={`M ${CX - 40} ${CY - 18} L ${CX - 50} ${CY + 10} H ${CX - 30} Z`} fill="none" stroke={creamColor} strokeWidth={swFine} strokeLinejoin="round" />,
        <path key="sc-r" d={`M ${CX + 40} ${CY - 18} L ${CX + 30} ${CY + 10} H ${CX + 50} Z`} fill="none" stroke={creamColor} strokeWidth={swFine} strokeLinejoin="round" />
      );
      return items;
    }

    case 'compass_hub': {
      [88, 68].forEach((r, idx) => {
        items.push(<circle key={`cp-r-${idx}`} cx={CX} cy={CY} r={r} fill="none" stroke={idx === 0 ? inkColor : pal(spec, idx)} strokeWidth={idx === 0 ? swMain : swFine} />);
      });
      items.push(
        <polygon
          key="cp-main"
          points={`${CX},${CY - 82} ${CX + 18},${CY - 18} ${CX + 82},${CY} ${CX + 18},${CY + 18} ${CX},${CY + 82} ${CX - 18},${CY + 18} ${CX - 82},${CY} ${CX - 18},${CY - 18}`}
          fill="none"
          stroke={inkColor}
          strokeWidth={swMain}
          strokeLinejoin="round"
        />,
        <polygon
          key="cp-sub"
          points={`${CX},${CY - 52} ${CX + 11},${CY - 11} ${CX + 52},${CY} ${CX + 11},${CY + 11} ${CX},${CY + 52} ${CX - 11},${CY + 11} ${CX - 52},${CY} ${CX - 11},${CY - 11}`}
          fill="none"
          stroke={creamColor}
          strokeWidth={swFine}
          transform={`rotate(45 ${CX} ${CY})`}
        />,
        <circle key="cp-hub" cx={CX} cy={CY} r={4} fill={creamColor} />
      );
      return items;
    }

    case 'beam_strata': {
      // Construction A-frame truss + horizontal strata bars
      items.push(
        <polygon
          key="tr-a"
          points={`${CX},${CY - 84} ${CX + 78},${CY + 72} ${CX - 78},${CY + 72}`}
          fill="none"
          stroke={inkColor}
          strokeWidth={swMain}
          strokeLinejoin="round"
        />
      );
      for (let i = 0; i < 4; i++) {
        const y = CY - 32 + i * 26;
        const hw = 26 + i * 16;
        items.push(
          <rect
            key={`tr-b-${i}`}
            x={CX - hw}
            y={y}
            width={hw * 2}
            height={9}
            rx={3}
            fill="none"
            stroke={pal(spec, i)}
            strokeWidth={swMid}
          />
        );
      }
      items.push(<line key="tr-plumb" x1={CX} y1={CY - 84} x2={CX} y2={CY + 72} stroke={creamColor} strokeWidth={swFine} />);
      return items;
    }

    case 'website_globe': {
      // Globe meridian/latitude cage inside nested browser arch frame
      items.push(
        <rect x={CX - 94} y={CY - 78} width={188} height={156} rx={16} fill="none" stroke={pal(spec, 0)} strokeWidth={swFine} strokeOpacity={0.55} />,
        <line x1={CX - 94} y1={CY - 52} x2={CX + 94} y2={CY - 52} stroke={pal(spec, 1)} strokeWidth={swFine} strokeOpacity={0.55} />,
        <circle key="wb-c" cx={CX} cy={CY + 10} r={58} fill="none" stroke={inkColor} strokeWidth={swMain} />,
        <ellipse key="wb-m1" cx={CX} cy={CY + 10} rx={28} ry={58} fill="none" stroke={creamColor} strokeWidth={swMid} />,
        <ellipse key="wb-m2" cx={CX} cy={CY + 10} rx={48} ry={58} fill="none" stroke={pal(spec, 3)} strokeWidth={swFine} />,
        <ellipse key="wb-lat1" cx={CX} cy={CY + 10} rx={58} ry={20} fill="none" stroke={pal(spec, 2)} strokeWidth={swMid} />,
        <line key="wb-eq" x1={CX - 58} y1={CY + 10} x2={CX + 58} y2={CY + 10} stroke={inkColor} strokeWidth={swFine} />
      );
      return items;
    }

    case 'preferences_sliders': {
      // Motion & Audio equalizer faders + harmonic sine wave
      [-46, 0, 46].forEach((dy, idx) => {
        const kx = CX + (idx === 0 ? 34 : idx === 1 ? -28 : 16);
        items.push(
          <line key={`sl-t-${idx}`} x1={CX - 86} y1={CY + dy} x2={CX + 86} y2={CY + dy} stroke={pal(spec, idx)} strokeWidth={swMid} strokeLinecap="round" />,
          <circle key={`sl-ko-${idx}`} cx={kx} cy={CY + dy} r={16} fill={groundColor} stroke={inkColor} strokeWidth={swMain} />,
          <circle key={`sl-ki-${idx}`} cx={kx} cy={CY + dy} r={7} fill="none" stroke={creamColor} strokeWidth={swFine} />,
          <circle key={`sl-kd-${idx}`} cx={kx} cy={CY + dy} r={2.8} fill={creamColor} />
        );
      });
      items.push(
        <path
          key="sl-wave"
          d={`M ${CX - 94} ${CY} Q ${CX - 48} ${CY - 66} ${CX} ${CY} T ${CX + 94} ${CY}`}
          fill="none"
          stroke={pal(spec, 4)}
          strokeWidth={swFine}
          strokeOpacity={0.52}
        />
      );
      return items;
    }

    case 'notifications_bell': {
      // Nested bell contours + radiating chime waves
      [1, 0.78].forEach((s, idx) => {
        const w = f(62 * s);
        const h = f(68 * s);
        items.push(
          <path
            key={`bl-${idx}`}
            d={`M ${CX - w * 0.76} ${CY + h * 0.48} C ${CX - w * 0.76} ${CY - h * 0.44}, ${CX - w * 0.42} ${CY - h * 0.76}, ${CX} ${CY - h * 0.76} C ${CX + w * 0.42} ${CY - h * 0.76}, ${CX + w * 0.76} ${CY - h * 0.44}, ${CX + w * 0.76} ${CY + h * 0.48} L ${CX + w} ${CY + h * 0.68} H ${CX - w} Z`}
            fill="none"
            stroke={idx === 0 ? inkColor : pal(spec, 1)}
            strokeWidth={idx === 0 ? swMain : swMid}
            strokeLinejoin="round"
          />
        );
      });
      items.push(
        <path key="bl-clapper" d={`M ${CX - 14} ${CY + 48} A 14 14 0 0 0 ${CX + 14} ${CY + 48}`} fill="none" stroke={creamColor} strokeWidth={swMain} />,
        <path key="bl-w1" d={`M ${CX - 78} ${CY - 22} A 62 62 0 0 1 ${CX - 54} ${CY - 68}`} fill="none" stroke={creamColor} strokeWidth={swMid} strokeLinecap="round" />,
        <path key="bl-w2" d={`M ${CX + 78} ${CY - 22} A 62 62 0 0 0 ${CX + 54} ${CY - 68}`} fill="none" stroke={creamColor} strokeWidth={swMid} strokeLinecap="round" />
      );
      return items;
    }

    case 'config_gears': {
      // Dual precision interlocking line gears
      const gear = (gx: number, gy: number, r: number, teeth: number, color: string, keyPrefix: string) => {
        items.push(<circle key={`${keyPrefix}-o`} cx={gx} cy={gy} r={r} fill="none" stroke={color} strokeWidth={swMain} />);
        items.push(<circle key={`${keyPrefix}-i`} cx={gx} cy={gy} r={r * 0.56} fill="none" stroke={pal(spec, 2)} strokeWidth={swFine} />);
        for (let t = 0; t < teeth; t++) {
          const a = (t / teeth) * Math.PI * 2;
          items.push(
            <line
              key={`${keyPrefix}-t-${t}`}
              x1={f(gx + Math.cos(a) * r)}
              y1={f(gy + Math.sin(a) * r)}
              x2={f(gx + Math.cos(a) * (r + 12))}
              y2={f(gy + Math.sin(a) * (r + 12))}
              stroke={color}
              strokeWidth={swMain * 1.2}
              strokeLinecap="round"
            />
          );
        }
        items.push(<circle key={`${keyPrefix}-h`} cx={gx} cy={gy} r={3.4} fill={creamColor} />);
      };
      gear(CX - 22, CY + 14, 46, 10, inkColor, 'g1');
      gear(CX + 40, CY - 34, 30, 8, creamColor, 'g2');
      return items;
    }

    case 'clients_nodes': {
      // Linked people halos (members / clients / team)
      const drawPerson = (px: number, py: number, scale: number, stroke: string, key: string) => {
        items.push(
          <circle key={`${key}-hd`} cx={px} cy={py - 18 * scale} r={18 * scale} fill="none" stroke={stroke} strokeWidth={swMain} />,
          <path
            key={`${key}-bd`}
            d={`M ${px - 32 * scale} ${py + 36 * scale} C ${px - 32 * scale} ${py + 4 * scale}, ${px + 32 * scale} ${py + 4 * scale}, ${px + 32 * scale} ${py + 36 * scale}`}
            fill="none"
            stroke={stroke}
            strokeWidth={swMain}
            strokeLinecap="round"
          />
        );
      };
      drawPerson(CX - 54, CY + 14, 0.72, pal(spec, 1), 'cl-l');
      drawPerson(CX + 54, CY + 14, 0.72, pal(spec, 3), 'cl-r');
      drawPerson(CX, CY - 4, 1.0, inkColor, 'cl-c');
      return items;
    }

    case 'finance_ledger': {
      // Concentric currency medallion + ascending analytical pillars
      [82, 66].forEach((r, idx) => {
        items.push(<circle key={`fn-c-${idx}`} cx={CX} cy={CY} r={r} fill="none" stroke={idx === 0 ? pal(spec, 0) : inkColor} strokeWidth={idx === 1 ? swMain : swFine} />);
      });
      [-34, 0, 34].forEach((dx, idx) => {
        const h = 38 + idx * 24;
        items.push(
          <rect
            key={`fn-b-${idx}`}
            x={CX + dx - 11}
            y={CY + 44 - h}
            width={22}
            height={h}
            rx={5}
            fill="none"
            stroke={idx === 2 ? creamColor : pal(spec, idx + 1)}
            strokeWidth={swMain}
          />
        );
      });
      return items;
    }

    case 'search_lens': {
      [64, 48, 30].forEach((r, idx) => {
        items.push(<circle key={`sr-c-${idx}`} cx={CX - 14} cy={CY - 14} r={r} fill="none" stroke={idx === 0 ? inkColor : pal(spec, idx)} strokeWidth={idx === 0 ? swMain : swFine} />);
      });
      items.push(
        <line key="sr-h" x1={CX + 32} y1={CY + 32} x2={CX + 84} y2={CY + 84} stroke={creamColor} strokeWidth={swMain * 1.5} strokeLinecap="round" />,
        <circle key="sr-dot" cx={CX - 14} cy={CY - 14} r={3.5} fill={creamColor} />
      );
      return items;
    }

    case 'menu_rails': {
      [-48, -16, 16, 48].forEach((dy, idx) => {
        const active = idx === 1;
        items.push(
          <rect
            key={`mn-${idx}`}
            x={CX - 78}
            y={CY + dy - 10}
            width={active ? 156 : 132}
            height={20}
            rx={10}
            fill="none"
            stroke={active ? creamColor : pal(spec, idx)}
            strokeWidth={active ? swMain : swMid}
          />,
          <circle
            key={`mn-d-${idx}`}
            cx={CX - 58}
            cy={CY + dy}
            r={3.2}
            fill={active ? creamColor : inkColor}
          />
        );
      });
      return items;
    }

    case 'switcher_branches': {
      items.push(
        <path
          key="sw-arc"
          d={`M ${CX - 48} ${CY - 48} V ${CY} Q ${CX - 48} ${CY + 44} ${CX + 48} ${CY + 44}`}
          fill="none"
          stroke={creamColor}
          strokeWidth={swMain}
        />,
        <circle key="sw-n1" cx={CX - 48} cy={CY - 48} r={22} fill={groundColor} stroke={inkColor} strokeWidth={swMain} />,
        <circle key="sw-n2" cx={CX - 48} cy={CY + 44} r={18} fill={groundColor} stroke={pal(spec, 1)} strokeWidth={swMain} />,
        <circle key="sw-n3" cx={CX + 48} cy={CY + 44} r={22} fill={groundColor} stroke={pal(spec, 3)} strokeWidth={swMain} />,
        <circle key="sw-c1" cx={CX - 48} cy={CY - 48} r={4} fill={creamColor} />,
        <circle key="sw-c3" cx={CX + 48} cy={CY + 44} r={4} fill={creamColor} />
      );
      return items;
    }

    case 'sidebar_pin': {
      items.push(
        <rect
          key="sp-frame"
          x={CX - 84}
          y={CY - 70}
          width={168}
          height={140}
          rx={18}
          fill="none"
          stroke={pal(spec, 1)}
          strokeWidth={swMid}
          strokeOpacity={0.72}
        />,
        <rect
          key="sp-rail"
          x={CX - 74}
          y={CY - 58}
          width={58}
          height={116}
          rx={12}
          fill="none"
          stroke={inkColor}
          strokeWidth={swMain}
        />,
        <circle
          key="sp-knob"
          cx={CX - 16}
          cy={CY - 22}
          r={14}
          fill={groundColor}
          stroke={creamColor}
          strokeWidth={swMain}
        />,
        <polyline
          key="sp-arr"
          points={`${CX - 20},${CY - 28} ${CX - 12},${CY - 22} ${CX - 20},${CY - 16}`}
          fill="none"
          stroke={creamColor}
          strokeWidth={swMid}
          strokeLinecap="round"
          strokeLinejoin="round"
        />,
        <line key="sp-l1" x1={CX + 12} y1={CY - 32} x2={CX + 62} y2={CY - 32} stroke={pal(spec, 3)} strokeWidth={swMid} strokeLinecap="round" />,
        <line key="sp-l2" x1={CX + 12} y1={CY} x2={CX + 62} y2={CY} stroke={pal(spec, 2)} strokeWidth={swMid} strokeLinecap="round" />,
        <line key="sp-l3" x1={CX + 12} y1={CY + 32} x2={CX + 46} y2={CY + 32} stroke={pal(spec, 4)} strokeWidth={swMid} strokeLinecap="round" />
      );
      return items;
    }

    case 'language_theme': {
      // Split solar/lunar ring + multilingual meridian axes
      items.push(
        <circle key="lt-o" cx={CX} cy={CY} r={74} fill="none" stroke={inkColor} strokeWidth={swMain} />,
        <ellipse key="lt-m" cx={CX} cy={CY} rx={36} ry={74} fill="none" stroke={pal(spec, 3)} strokeWidth={swMid} />,
        <ellipse key="lt-l" cx={CX} cy={CY} rx={74} ry={28} fill="none" stroke={pal(spec, 1)} strokeWidth={swMid} />,
        <circle key="lt-sun" cx={CX - 54} cy={CY - 54} r={16} fill={groundColor} stroke={creamColor} strokeWidth={swMain} />,
        <circle key="lt-sun-c" cx={CX - 54} cy={CY - 54} r={5} fill={creamColor} />,
        <path
          key="lt-moon"
          d={`M ${CX + 58} ${CY + 36} A 20 20 0 1 0 ${CX + 58} ${CY + 72} A 14 14 0 1 1 ${CX + 58} ${CY + 36}`}
          fill="none"
          stroke={inkColor}
          strokeWidth={swMain}
          strokeLinejoin="round"
        />
      );
      return items;
    }

    case 'focus_frame': {
      // Precision viewfinder corners + calm center sanctuary
      const outer = 76;
      const leg = 26;
      [
        `M ${CX - outer} ${CY - outer + leg} V ${CY - outer} H ${CX - outer + leg}`,
        `M ${CX + outer - leg} ${CY - outer} H ${CX + outer} V ${CY - outer + leg}`,
        `M ${CX - outer} ${CY + outer - leg} V ${CY + outer} H ${CX - outer + leg}`,
        `M ${CX + outer - leg} ${CY + outer} H ${CX + outer} V ${CY + outer - leg}`,
      ].forEach((d, idx) => {
        items.push(
          <path
            key={`ff-c-${idx}`}
            d={d}
            fill="none"
            stroke={inkColor}
            strokeWidth={swMain * 1.1}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        );
      });
      items.push(
        <rect key="ff-in" x={CX - 44} y={CY - 34} width={88} height={68} rx={12} fill="none" stroke={pal(spec, 2)} strokeWidth={swMid} />,
        <circle key="ff-r" cx={CX} cy={CY} r={16} fill="none" stroke={creamColor} strokeWidth={swMain} />,
        <circle key="ff-dot" cx={CX} cy={CY} r={4} fill={creamColor} />
      );
      return items;
    }
  }
}

/** Single iconic V6/V7 4-point Amber Star Spark in upper right corner */
export function StarSpark({
  cx,
  cy,
  size = 14,
  ink = V7_WARM_IVORY,
  cream = V7_CORE_CREAM,
}: {
  cx: number;
  cy: number;
  size?: number;
  ink?: string;
  cream?: string;
}) {
  const s = size;
  const i = size * 0.22;
  return (
    <g aria-hidden="true">
      <path
        d={`M ${cx} ${cy - s} Q ${cx + i * 0.5} ${cy - i * 0.5} ${cx + s} ${cy} Q ${cx + i * 0.5} ${cy + i * 0.5} ${cx} ${cy + s} Q ${cx - i * 0.5} ${cy + i * 0.5} ${cx - s} ${cy} Q ${cx - i * 0.5} ${cy - i * 0.5} ${cx} ${cy - s} Z`}
        fill={cream}
        fillOpacity={0.95}
      />
      <circle cx={cx} cy={cy} r={2.2} fill={ink} />
    </g>
  );
}

export const V7NativeEmblem: React.FC<V7NativeEmblemProps> = React.memo(
  ({ emblemKey, category, generatorOverride, compact = false, className = '' }) => {
    const uid = useId().replace(/:/g, '');
    const glowGradId = `v7g-${uid}`;
    const bloomFilterId = `v7b-${uid}`;

    const spec = useMemo(() => {
      const resolved = resolveEmblemSpec(emblemKey, category);
      return generatorOverride ? { ...resolved, generator: generatorOverride } : resolved;
    }, [emblemKey, category, generatorOverride]);

    const { backdrop, hero } = useMemo(
      () => ({
        backdrop: buildGeneratorBackdrop(spec, compact),
        hero: buildHeroMotif(spec, compact),
      }),
      [spec, compact]
    );

    return (
      <svg
        viewBox={`0 0 ${VB} ${VB}`}
        preserveAspectRatio="xMidYMid slice"
        shapeRendering="geometricPrecision"
        aria-hidden="true"
        data-v7-emblem={spec.key}
        data-v7-family={spec.family}
        data-v7-generator={spec.generator}
        data-v7-motif={spec.motif}
        className={`w-full h-full block select-none ${className}`}
        style={{ backgroundColor: V7_DARK_GROUND }}
      >
        <defs>
          <radialGradient id={glowGradId} cx="50%" cy="50%" r="58%">
            <stop offset="0%" stopColor={spec.accentHex} stopOpacity="0.24" />
            <stop offset="52%" stopColor={spec.palette[4]} stopOpacity="0.09" />
            <stop offset="100%" stopColor={V7_DARK_GROUND} stopOpacity="0" />
          </radialGradient>
          {!compact ? (
            <filter id={bloomFilterId} x="-25%" y="-25%" width="150%" height="150%">
              <feGaussianBlur stdDeviation="3.2" result="blur" />
            </filter>
          ) : null}
        </defs>

        <rect x="0" y="0" width={VB} height={VB} fill={V7_DARK_GROUND} />
        <rect x="0" y="0" width={VB} height={VB} fill={`url(#${glowGradId})`} />
        <g>{backdrop}</g>
        {!compact ? (
          <g opacity="0.34" filter={`url(#${bloomFilterId})`}>
            {hero}
          </g>
        ) : null}
        <g>{hero}</g>
        {!compact ? <StarSpark cx={344} cy={72} size={13} /> : null}
      </svg>
    );
  }
);
V7NativeEmblem.displayName = 'V7NativeEmblem';
