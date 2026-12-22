import React, { useId } from 'react';
import type { BusinessCategory } from '../../../types/index';
import type { PosterGrammar, PosterGround, PosterMotif } from './moduleCatalogContext';

export interface ConstructivistPosterSvgProps {
  grammar: PosterGrammar;
  ground: PosterGround;
  motif: PosterMotif;
  accentHex: string;
  palette: [string, string, string, string, string];
  category: BusinessCategory;
  active: boolean;
  className?: string;
}

const W = 320;
const H = 200;
const CX = 160;
const CY = 100;

function rnd(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Generates Expo '70 / Election Poster scalloped radial line-fan lobes.
 */
function buildRadialFanBackdrop(
  lobes: number,
  linesPerLobe: number,
  innerR: number,
  outerR: number,
  colors: string[],
  groundInk: boolean
): React.ReactNode {
  const els: React.ReactNode[] = [];
  const full = Math.PI * 2;
  const lobeSpan = full / lobes;
  const fanSpread = lobeSpan * 0.72;

  for (let l = 0; l < lobes; l++) {
    const centerA = l * lobeSpan - Math.PI / 2;
    const baseColor = colors[l % colors.length];
    for (let k = 0; k < linesPerLobe; k++) {
      const t = linesPerLobe === 1 ? 0.5 : k / (linesPerLobe - 1);
      const offset = (t - 0.5) * fanSpread;
      const a = centerA + offset;
      // Scalloped outer contour like Expo '70 petals
      const edgeCurve = 1 - Math.pow(Math.abs(t - 0.5) * 2, 1.8) * 0.14;
      const r2 = outerR * edgeCurve;
      els.push(
        <line
          key={`rf-${l}-${k}`}
          x1={rnd(CX + Math.cos(a) * innerR)}
          y1={rnd(CY + Math.sin(a) * innerR)}
          x2={rnd(CX + Math.cos(a) * r2)}
          y2={rnd(CY + Math.sin(a) * r2)}
          stroke={k % 2 === 0 ? baseColor : groundInk ? '#F1E9DC' : '#1A1715'}
          strokeOpacity={k % 2 === 0 ? 0.86 : groundInk ? 0.55 : 0.35}
          strokeWidth={1.05}
          strokeLinecap="round"
        />
      );
    }
  }
  return els;
}

/**
 * Generates Graphis 230 vanishing-point 3D extruded prism blocks radiating from a core.
 */
function buildPerspectivePrism(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  depthScale: number,
  frontColor: string,
  sideColor: string,
  topColor: string,
  key: string
): React.ReactNode {
  const bx = cx + (rx - cx) * depthScale;
  const by = cy + (ry - cy) * depthScale;
  const bw = rw * depthScale;
  const bh = rh * depthScale;

  // Determine visible shadow sides relative to vanishing center
  const isRight = rx + rw / 2 >= cx;
  const isBottom = ry + rh / 2 >= cy;

  const sidePoly = isRight
    ? `${rx},${ry} ${bx},${by} ${bx},${by + bh} ${rx},${ry + rh}`
    : `${rx + rw},${ry} ${bx + bw},${by} ${bx + bw},${by + bh} ${rx + rw},${ry + rh}`;

  const capPoly = isBottom
    ? `${rx},${ry} ${rx + rw},${ry} ${bx + bw},${by} ${bx},${by}`
    : `${rx},${ry + rh} ${rx + rw},${ry + rh} ${bx + bw},${by + bh} ${bx},${by + bh}`;

  return (
    <g key={key}>
      <polygon points={sidePoly} fill={sideColor} />
      <polygon points={capPoly} fill={topColor} />
      <rect x={rx} y={ry} width={rw} height={rh} fill={frontColor} />
    </g>
  );
}

/**
 * Generates Office Design '70 solid 45-degree cast-shadow architectural monolith block.
 */
function buildCastShadowRect(
  x: number,
  y: number,
  w: number,
  h: number,
  dx: number,
  dy: number,
  fill: string,
  shadowFill: string,
  key: string,
  rx = 0
): React.ReactNode {
  const shadowPoly = `${x + w},${y} ${x + w + dx},${y + dy} ${x + w + dx},${y + h + dy} ${x + dx},${y + h + dy} ${x},${y + h} ${x + w},${y + h}`;
  return (
    <g key={key}>
      <polygon points={shadowPoly} fill={shadowFill} />
      <rect x={x} y={y} width={w} height={h} rx={rx} fill={fill} />
    </g>
  );
}

export const ConstructivistPosterSvg: React.FC<ConstructivistPosterSvgProps> = React.memo(
  ({ grammar, ground, motif, accentHex, palette, active, className = '' }) => {
    const uid = useId().replace(/:/g, '');
    const gradA = `cp-ga-${uid}`;
    const gradB = `cp-gb-${uid}`;

    const isInk = ground === 'ink';
    const bgFill = isInk ? '#0B0A09' : '#F1E9DC';
    const fgContrast = isInk ? '#FBF8F5' : '#0B0A09';
    const inkShadow = '#0B0A09';
    const mutedPlane = isInk ? '#2A2623' : '#DCD2C1';
    const creamFace = '#F7F1E5';

    const c0 = palette[0] || accentHex;
    const c1 = palette[1] || '#F2B632';
    const c2 = accentHex;
    const c3 = palette[3] || '#6FC3E8';
    const c4 = palette[4] || '#E86AA0';

    const renderPosterComposition = () => {
      // ─────────────────────────────────────────────────────────────────────
      // GRAMMAR A: RADIAL OPTICAL LINE-FAN (Expo '70 & Election Poster Style)
      // ─────────────────────────────────────────────────────────────────────
      if (grammar === 'radial_burst') {
        const lobes =
          motif === 'loyalty_starburst'
            ? 10
            : motif === 'notifications_chime' || motif === 'andon_beacon'
            ? 12
            : motif === 'nfc_ripples' || motif === 'nfc_portal'
            ? 8
            : 10;

        const fan = buildRadialFanBackdrop(
          lobes,
          7,
          34,
          126,
          isInk ? [c1, c2, c3, c4] : [c2, c0, c3, '#17130F'],
          isInk
        );

        let centerCore: React.ReactNode;
        switch (motif) {
          case 'chifa_cross':
            centerCore = (
              <g>
                <circle cx={CX} cy={CY} r={30} fill={bgFill} />
                <path
                  d={`M ${CX - 7} ${CY - 20} H ${CX + 7} V ${CY - 7} H ${CX + 20} V ${CY + 7} H ${CX + 7} V ${CY + 20} H ${CX - 7} V ${CY + 7} H ${CX - 20} V ${CY - 7} H ${CX - 7} Z`}
                  fill={c2}
                />
                <circle cx={CX} cy={CY} r={4} fill={creamFace} />
              </g>
            );
            break;

          case 'nfc_ripples':
          case 'nfc_portal':
          case 'turnstile_pulse':
            centerCore = (
              <g>
                <circle cx={CX} cy={CY} r={32} fill={bgFill} />
                {[24, 16, 8].map((r, i) => (
                  <circle
                    key={`nrc-${i}`}
                    cx={CX}
                    cy={CY}
                    r={r}
                    fill={i === 2 ? c2 : 'none'}
                    stroke={i === 0 ? c3 : i === 1 ? c1 : c2}
                    strokeWidth={i === 2 ? 0 : 2.6}
                  />
                ))}
              </g>
            );
            break;

          case 'optical_rx':
          case 'photo_lens':
            centerCore = (
              <g>
                <circle cx={CX} cy={CY} r={31} fill={bgFill} />
                <circle cx={CX} cy={CY} r={22} fill="none" stroke={c2} strokeWidth={3} />
                <polygon
                  points={`${CX},${CY - 15} ${CX + 15},${CY} ${CX},${CY + 15} ${CX - 15},${CY}`}
                  fill={c1}
                />
                <circle cx={CX} cy={CY} r={5} fill={bgFill} />
              </g>
            );
            break;

          case 'notifications_chime':
          case 'andon_beacon':
            centerCore = (
              <g>
                <circle cx={CX} cy={CY} r={30} fill={bgFill} />
                <path
                  d={`M ${CX - 14} ${CY + 10} C ${CX - 14} ${CY - 8}, ${CX - 8} ${CY - 16}, ${CX} ${CY - 16} C ${CX + 8} ${CY - 16}, ${CX + 14} ${CY - 8}, ${CX + 14} ${CY + 10} L ${CX + 19} ${CY + 14} H ${CX - 19} Z`}
                  fill={c2}
                />
                <circle cx={CX} cy={CY + 19} r={4} fill={c1} />
              </g>
            );
            break;

          case 'hse_safety':
          case 'credit_gauge':
          case 'certificate_ribbon':
            centerCore = (
              <g>
                <circle cx={CX} cy={CY} r={31} fill={bgFill} />
                <polygon
                  points={`${CX},${CY - 22} ${CX + 18},${CY - 10} ${CX + 14},${CY + 14} ${CX},${CY + 22} ${CX - 14},${CY + 14} ${CX - 18},${CY - 10}`}
                  fill={c2}
                />
                <circle cx={CX} cy={CY} r={7} fill={creamFace} />
              </g>
            );
            break;

          default: {
            // Expo '70 5-petal core
            const petals = Array.from({ length: 5 }).map((_, i) => {
              const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
              return (
                <circle
                  key={`ex-p-${i}`}
                  cx={rnd(CX + Math.cos(a) * 11)}
                  cy={rnd(CY + Math.sin(a) * 11)}
                  r={8.5}
                  fill={c2}
                />
              );
            });
            centerCore = (
              <g>
                <circle cx={CX} cy={CY} r={31} fill={bgFill} />
                {petals}
                <circle cx={CX} cy={CY} r={5.5} fill={bgFill} />
                <circle cx={CX} cy={CY} r={2.5} fill={c1} />
              </g>
            );
          }
        }

        return (
          <>
            {fan}
            {centerCore}
          </>
        );
      }

      // ─────────────────────────────────────────────────────────────────────
      // GRAMMAR B: VANISHING-POINT 3D EXTRUSION (Graphis 230 Style)
      // ─────────────────────────────────────────────────────────────────────
      if (grammar === 'isometric_extrusion') {
        const vx = motif === 'boq_tenders' || motif === 'vefa_blocks' ? 140 : 160;
        const vy = motif === 'bi_quadrants' ? 100 : 108;

        const blocks: Array<{ x: number; y: number; w: number; h: number; q: number }> =
          motif === 'barcode_matrix' || motif === 'cutting_sheet'
            ? [
                { x: 26, y: 20, w: 18, h: 68, q: 0 },
                { x: 54, y: 34, w: 10, h: 48, q: 0 },
                { x: 74, y: 18, w: 24, h: 62, q: 1 },
                { x: 208, y: 16, w: 28, h: 58, q: 1 },
                { x: 248, y: 26, w: 14, h: 72, q: 1 },
                { x: 274, y: 20, w: 22, h: 54, q: 2 },
                { x: 34, y: 122, w: 46, h: 32, q: 2 },
                { x: 214, y: 126, w: 68, h: 28, q: 3 },
              ]
            : motif === 'bi_quadrants' || motif === 'g50_tax_grid'
            ? [
                // 4-quadrant Graphis 230 explosion
                { x: 34, y: 18, w: 40, h: 26, q: 0 },
                { x: 86, y: 26, w: 34, h: 20, q: 0 },
                { x: 26, y: 56, w: 48, h: 22, q: 0 },
                { x: 202, y: 16, w: 38, h: 32, q: 1 },
                { x: 250, y: 24, w: 42, h: 28, q: 1 },
                { x: 214, y: 60, w: 30, h: 24, q: 1 },
                { x: 32, y: 120, w: 46, h: 32, q: 2 },
                { x: 92, y: 138, w: 36, h: 28, q: 2 },
                { x: 206, y: 122, w: 26, h: 26, q: 3 },
                { x: 244, y: 132, w: 48, h: 38, q: 3 },
              ]
            : [
                // Stacked warehouse crates / depot tiers / cold chambers
                { x: 40, y: 24, w: 44, h: 34, q: 0 },
                { x: 96, y: 18, w: 36, h: 28, q: 0 },
                { x: 192, y: 20, w: 42, h: 30, q: 1 },
                { x: 244, y: 28, w: 44, h: 38, q: 1 },
                { x: 34, y: 118, w: 54, h: 42, q: 2 },
                { x: 102, y: 132, w: 34, h: 32, q: 2 },
                { x: 186, y: 126, w: 44, h: 38, q: 3 },
                { x: 242, y: 112, w: 46, h: 46, q: 3 },
              ];

        const qPalette = [
          { f: creamFace, s: c2, t: c1 },
          { f: creamFace, s: c3, t: mutedPlane },
          { f: c2, s: isInk ? '#4E4741' : '#968B7C', t: creamFace },
          { f: c1, s: c0, t: creamFace },
        ];

        return (
          <>
            {blocks.map((b, i) => {
              const qp = qPalette[b.q % qPalette.length];
              return buildPerspectivePrism(
                vx,
                vy,
                b.x,
                b.y,
                b.w,
                b.h,
                0.56,
                qp.f,
                qp.s,
                qp.t,
                `iso-${i}`
              );
            })}
            {/* Precision dark focal well in center */}
            <circle cx={vx} cy={vy} r={14} fill={bgFill} />
            <circle cx={vx} cy={vy} r={5} fill={c2} />
          </>
        );
      }

      // ─────────────────────────────────────────────────────────────────────
      // GRAMMAR C: BOLD CAST-SHADOW MONOLITH (Office Design '70 Style)
      // ─────────────────────────────────────────────────────────────────────
      if (grammar === 'cast_monolith') {
        const shadowTone = isInk ? '#000000' : inkShadow;
        const gradDef = (
          <defs>
            <linearGradient id={gradA} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={c2} />
              <stop offset="100%" stopColor={c4} />
            </linearGradient>
            <linearGradient id={gradB} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={c1} />
              <stop offset="100%" stopColor={c2} />
            </linearGradient>
          </defs>
        );

        switch (motif) {
          case 'cr80_client_pass':
          case 'cr80_staff_badge':
          case 'awb_waybill':
            return (
              <>
                {gradDef}
                {buildCastShadowRect(48, 30, 178, 114, 18, 18, `url(#${gradA})`, shadowTone, 'cr-main', 8)}
                {buildCastShadowRect(70, 52, 46, 36, 8, 8, creamFace, shadowTone, 'cr-chip', 4)}
                <rect x={132} y={54} width={72} height={8} fill={creamFace} />
                <rect x={132} y={70} width={52} height={6} fill={creamFace} fillOpacity={0.75} />
                <rect x={70} y={108} width={132} height={14} fill={bgFill} fillOpacity={0.35} />
                {motif === 'cr80_staff_badge' && (
                  <circle cx={264} cy={62} r={22} fill={c1} stroke={shadowTone} strokeWidth={4} />
                )}
              </>
            );

          case 'website_portal':
          case 'syndic_arch':
          case 'coworking_desk':
            return (
              <>
                {gradDef}
                {buildCastShadowRect(42, 24, 152, 134, 18, 18, `url(#${gradA})`, shadowTone, 'wb-shell', 6)}
                <rect x={54} y={36} width={128} height={14} fill={bgFill} fillOpacity={0.28} />
                {buildCastShadowRect(142, 62, 126, 98, 16, 16, creamFace, shadowTone, 'wb-card', 6)}
                <circle cx={176} cy={98} r={14} fill={c2} />
                <rect x={162} y={124} width={84} height={8} fill={shadowTone} />
                <rect x={162} y={138} width={56} height={6} fill={c3} />
              </>
            );

          case 'scf_pillars':
          case 'import_columns':
          case 'a4_seal':
          case 'cheque_folio':
          case 'carpa_vault':
          case 'carnet_book':
            return (
              <>
                {gradDef}
                {/* Staggered Office Design '70 interlocking monolith blocks */}
                {buildCastShadowRect(38, 22, 76, 136, 16, 16, `url(#${gradA})`, shadowTone, 'mn-l', 2)}
                {buildCastShadowRect(130, 44, 62, 114, 16, 16, `url(#${gradB})`, shadowTone, 'mn-m', 2)}
                {buildCastShadowRect(208, 28, 72, 92, 16, 16, isInk ? creamFace : c3, shadowTone, 'mn-r', 2)}
                <circle cx={244} cy={148} r={16} fill={c2} />
              </>
            );

          case 'dairy_vessel':
          case 'irrigation_drop':
            return (
              <>
                {gradDef}
                {buildCastShadowRect(48, 42, 76, 114, 16, 16, `url(#${gradA})`, shadowTone, 'dv-1', 14)}
                {buildCastShadowRect(148, 26, 118, 80, 16, 16, creamFace, shadowTone, 'dv-2', 10)}
                <circle cx={207} cy={144} r={22} fill={`url(#${gradB})`} stroke={shadowTone} strokeWidth={5} />
              </>
            );

          case 'insurance_shield':
            return (
              <>
                {gradDef}
                <polygon
                  points="174,36 254,64 242,138 174,174 106,138 94,64"
                  fill={shadowTone}
                />
                <polygon
                  points="160,24 240,52 228,126 160,162 92,126 80,52"
                  fill={`url(#${gradA})`}
                />
                <polygon
                  points="160,52 204,70 196,114 160,134 124,114 116,70"
                  fill={creamFace}
                />
              </>
            );

          case 'table_plan':
          case 'chair_floor':
          case 'court_lanes':
          default:
            return (
              <>
                {gradDef}
                {buildCastShadowRect(36, 26, 84, 62, 15, 15, `url(#${gradA})`, shadowTone, 'fl-1', 4)}
                {buildCastShadowRect(142, 26, 128, 56, 15, 15, `url(#${gradB})`, shadowTone, 'fl-2', 4)}
                {buildCastShadowRect(64, 108, 92, 60, 15, 15, c3, shadowTone, 'fl-3', 4)}
                {buildCastShadowRect(184, 102, 86, 66, 15, 15, creamFace, shadowTone, 'fl-4', 4)}
              </>
            );
        }
      }

      // ─────────────────────────────────────────────────────────────────────
      // GRAMMAR D: DIAGONAL CONSTRUCTIVIST VECTOR & SIGNAL ARC
      // ─────────────────────────────────────────────────────────────────────
      switch (motif) {
        case 'qr_aperture':
          return (
            <g>
              {/* Viewfinder brackets + QR matrix */}
              {[
                `M 58 46 V 26 H 78`,
                `M 242 26 H 262 V 46`,
                `M 58 154 V 174 H 78`,
                `M 242 174 H 262 V 154`,
              ].map((d, i) => (
                <path key={`qrb-${i}`} d={d} fill="none" stroke={fgContrast} strokeWidth={4} strokeLinecap="square" />
              ))}
              <rect x={92} y={44} width={44} height={44} fill="none" stroke={c2} strokeWidth={5} />
              <rect x={106} y={58} width={16} height={16} fill={c1} />
              <rect x={184} y={44} width={44} height={44} fill="none" stroke={c3} strokeWidth={5} />
              <rect x={198} y={58} width={16} height={16} fill={c2} />
              <rect x={92} y={114} width={44} height={44} fill="none" stroke={c1} strokeWidth={5} />
              <rect x={106} y={128} width={16} height={16} fill={fgContrast} />
              <rect x={152} y={102} width={16} height={16} fill={c2} />
              <rect x={184} y={114} width={20} height={20} fill={c1} />
              <rect x={212} y={138} width={16} height={20} fill={c3} />
              <line x1={68} y1={100} x2={252} y2={100} stroke={c2} strokeWidth={2.5} strokeDasharray="8 5" />
            </g>
          );

        case 'usb_scanner_beam':
        case 'thermal_80mm':
          return (
            <g>
              {/* Angled crisp barcode lines pierced by diagonal scan laser */}
              {[42, 54, 72, 86, 98, 118, 134, 152, 166, 184, 200, 218, 232, 248, 266].map((x, idx) => (
                <rect
                  key={`bc-${idx}`}
                  x={x}
                  y={42}
                  width={idx % 3 === 0 ? 9 : idx % 2 === 0 ? 5 : 3}
                  height={114}
                  fill={idx % 5 === 0 ? c2 : fgContrast}
                  fillOpacity={idx % 5 === 0 ? 1 : 0.85}
                />
              ))}
              <line x1={18} y1={142} x2={302} y2={58} stroke={c2} strokeWidth={5} />
              <circle cx={160} cy={100} r={10} fill={c1} stroke={bgFill} strokeWidth={3} />
            </g>
          );

        case 'wilaya_network':
        case 'webhooks_nodes':
        case 'delivery_route':
          return (
            <g>
              {/* Constructivist transit arc connecting geometric nodes */}
              <path
                d="M 44 152 C 92 40, 202 162, 276 48"
                fill="none"
                stroke={c2}
                strokeWidth={4}
                strokeLinecap="round"
              />
              <path
                d="M 44 152 Q 160 144 276 144"
                fill="none"
                stroke={c3}
                strokeWidth={2}
                strokeDasharray="6 6"
              />
              <line x1={44} y1={48} x2={276} y2={144} stroke={mutedPlane} strokeWidth={1.5} />
              {[
                { x: 44, y: 152, r: 16, fill: c1 },
                { x: 132, y: 92, r: 12, fill: c3 },
                { x: 214, y: 108, r: 14, fill: fgContrast },
                { x: 276, y: 48, r: 20, fill: c2 },
              ].map((n, i) => (
                <g key={`nd-${i}`}>
                  <circle cx={n.x} cy={n.y} r={n.r} fill={n.fill} />
                  <circle cx={n.x} cy={n.y} r={4} fill={bgFill} />
                </g>
              ))}
            </g>
          );

        case 'ifu_ceiling':
        case 'irrigation_drop':
        case 'hammam_steam':
          return (
            <g>
              {/* Concentric horizon gauge arcs */}
              {[84, 62, 40].map((r, i) => (
                <path
                  key={`arc-${i}`}
                  d={`M ${CX - r} 148 A ${r} ${r} 0 0 1 ${CX + r} 148`}
                  fill="none"
                  stroke={i === 0 ? fgContrast : i === 1 ? c2 : c1}
                  strokeWidth={i === 1 ? 8 : 4}
                />
              ))}
              <line x1={CX} y1={148} x2={CX + 56} y2={76} stroke={c3} strokeWidth={4} strokeLinecap="round" />
              <circle cx={CX} cy={148} r={10} fill={c2} />
            </g>
          );

        case 'worker_helmet':
        case 'driving_cone':
        case 'school_bus':
        case 'piece_rate_gear':
        case 'billing_ledger':
          return (
            <g>
              {/* Geometric chevron & ascending structural bars */}
              <polygon points="44,158 160,34 276,158 242,158 160,72 78,158" fill={c2} />
              <rect x={112} y={118} width={96} height={18} fill={c1} />
              <rect x={136} y={144} width={48} height={14} fill={fgContrast} />
              <circle cx={160} cy={34} r={12} fill={c3} />
            </g>
          );

        case 'tasks_checklist':
        case 'gantt_bars':
        case 'calendar_grid':
        case 'reminders_arc':
        default:
          return (
            <g>
              {/* Staggered diagonal Japanese constructivist horizon bars + bold sweep */}
              <path
                d="M 28 166 Q 160 32 292 72"
                fill="none"
                stroke={c3}
                strokeWidth={2.5}
                strokeOpacity={0.75}
              />
              {[0, 1, 2, 3].map((row) => {
                const y = 32 + row * 36;
                const x = 36 + row * 22;
                const w = 174 - row * 16;
                const fill = row === 0 ? c2 : row === 1 ? c1 : row === 2 ? fgContrast : c3;
                return (
                  <g key={`diag-${row}`}>
                    <rect x={x} y={y} width={22} height={22} fill={row % 2 === 0 ? c2 : c1} />
                    <rect x={x + 30} y={y + 3} width={w} height={16} fill={fill} fillOpacity={row === 2 ? 0.85 : 1} />
                  </g>
                );
              })}
              <circle cx={268} cy={46} r={14} fill={c2} />
            </g>
          );
      }
    };

    return (
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMid slice"
        shapeRendering="geometricPrecision"
        aria-hidden="true"
        data-poster-grammar={grammar}
        data-poster-ground={ground}
        data-poster-motif={motif}
        className={`w-full h-full block select-none transition-[filter,opacity] duration-200 ${
          active ? '' : 'grayscale contrast-90 brightness-75 opacity-75 dark:brightness-55'
        } ${className}`}
      >
        <rect x="0" y="0" width={W} height={H} fill={bgFill} />
        {renderPosterComposition()}
      </svg>
    );
  }
);
ConstructivistPosterSvg.displayName = 'ConstructivistPosterSvg';
