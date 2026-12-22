import { computeSquircleParams } from '@/atrium/motion/shapes';

const STYLE_ID = 'atrium-sq-masks';
const SMOOTHING = 0.6;

interface MaskPresetSpec {
  tokens: ReadonlyArray<string>;
  radius: number;
  scopedSelector?: string;
}

const MASK_PRESETS: ReadonlyArray<MaskPresetSpec> = [
  { tokens: ['row', 'ctl', 'tile', 'empty', 'bar-ctl', 'tile-lg'], radius: 12 },
  { tokens: ['ctl-sm'], radius: 8 },
  { tokens: ['thumb'], radius: 9 },
  { tokens: ['check'], radius: 6 },
  {
    tokens: ['card'],
    radius: 12,
    scopedSelector: '[data-sq="card"][data-sq-mask="css"]:not([data-sq-border="dashed"]):not([data-sq-dash]), .slab[data-sq="card"]:not([data-sq-border="dashed"]):not([data-sq-dash]), [role="status"] [data-sq="card"]:not([data-sq-border="dashed"]):not([data-sq-dash]), .pnl [data-sq="card"]:not([data-sq-border="dashed"]):not([data-sq-dash]):not(.sq-elev-card):not(.sq-elev-pop), [data-kinetic-scrim="true"]:not([data-print-modal="true"]) [data-kinetic-modal-dialog] [data-sq="card"]:not([data-sq-border="dashed"]):not([data-sq-dash]):not(.sq-elev-card):not(.sq-elev-pop)',
  },
  {
    tokens: ['table'],
    radius: 24,
    scopedSelector: '[data-sq="table"][data-sq-mask="css"]:not([data-sq-border="dashed"]):not([data-sq-dash]), [role="status"] [data-sq="table"]:not([data-sq-border="dashed"]):not([data-sq-dash]), .pnl [data-sq="table"]:not([data-sq-border="dashed"]):not([data-sq-dash]):not(.sq-elev-card):not(.sq-elev-pop), [data-kinetic-scrim="true"]:not([data-print-modal="true"]) [data-kinetic-modal-dialog] [data-sq="table"]:not([data-sq-border="dashed"]):not([data-sq-dash]):not(.sq-elev-card):not(.sq-elev-pop)',
  },
  {
    tokens: ['panel'],
    radius: 24,
    scopedSelector: '[data-sq="panel"][data-sq-mask="css"]:not([data-sq-border="dashed"]):not([data-sq-dash]), [role="status"] [data-sq="panel"]:not([data-sq-border="dashed"]):not([data-sq-dash]), .pnl [data-sq="panel"]:not([data-sq-border="dashed"]):not([data-sq-dash]):not(.sq-elev-card):not(.sq-elev-pop), [data-kinetic-scrim="true"]:not([data-print-modal="true"]) [data-kinetic-modal-dialog] [data-sq="panel"]:not([data-sq-border="dashed"]):not([data-sq-dash]):not(.sq-elev-card):not(.sq-elev-pop)',
  },
];

const f3 = (n: number): string => (Math.round(n * 1000) / 1000).toString();

function svgToDataUri(svg: string): string {
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

function buildTopLeftCornerCommands(
  sx: number,
  sy: number,
  r: number,
  params: ReturnType<typeof computeSquircleParams>,
): string {
  if (params.s <= 1e-4 || r <= 0) {
    return `A${f3(r)} ${f3(r)} 0 0 1 ${f3(sx + r)} ${f3(sy - r)}`;
  }
  const { a, b, c, d, L } = params;
  // Moving up (0, -1), turning right (1, 0), sweep = 1
  const c1x = sx;
  const c1y = sy - a;
  const c2x = sx;
  const c2y = sy - (a + b);
  const p1x = sx + d;
  const p1y = sy - (a + b + c);

  const p2x = p1x + L;
  const p2y = p1y - L;

  const d1x = p2x + c;
  const d1y = p2y - d;
  const d2x = p2x + (b + c);
  const d2y = p2y - d;
  const endX = p2x + (a + b + c);
  const endY = p2y - d;

  return (
    `C${f3(c1x)} ${f3(c1y)} ${f3(c2x)} ${f3(c2y)} ${f3(p1x)} ${f3(p1y)}` +
    `A${f3(params.r)} ${f3(params.r)} 0 0 1 ${f3(p2x)} ${f3(p2y)}` +
    `C${f3(d1x)} ${f3(d1y)} ${f3(d2x)} ${f3(d2y)} ${f3(endX)} ${f3(endY)}`
  );
}

function buildFillMaskDecls(radius: number): string {
  const params = computeSquircleParams(1000, 1000, radius, SMOOTHING);
  const p = params.p > 0 ? params.p : radius;
  const P = Math.max(4, Math.ceil(p));
  const cornerCurve = buildTopLeftCornerCommands(0, p, radius, params);
  // Outside corner spandrel cutout (0 strictly everywhere inside the squircle).
  // Subtracting 4 outer cutouts from a single 100%×100% solid base eliminates
  // all internal tile edges and compositing seams under hover/click transforms.
  const cutoutPath = `M0 0L0 ${f3(p)}${cornerCurve}L0 0Z`;

  const mkSvg = (transform?: string) =>
    svgToDataUri(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${P} ${P}" preserveAspectRatio="none">${
        transform ? `<g transform="${transform}">` : ''
      }<path d="${cutoutPath}" fill="#000"/>${transform ? '</g>' : ''}</svg>`,
    );

  const base = 'linear-gradient(#000,#000)';
  const tl = mkSvg();
  const tr = mkSvg(`translate(${P},0) scale(-1,1)`);
  const br = mkSvg(`translate(${P},${P}) scale(-1,-1)`);
  const bl = mkSvg(`translate(0,${P}) scale(1,-1)`);

  const imgs = `${base},${tl},${tr},${br},${bl}`;
  const pos = '0 0,0 0,100% 0,100% 100%,0 100%';
  const cornerSize = `min(${P}px,50%) min(${P}px,50%)`;
  const sizes = `100% 100%,${cornerSize},${cornerSize},${cornerSize},${cornerSize}`;

  return [
    `-webkit-mask-image:${imgs};`,
    `mask-image:${imgs};`,
    `-webkit-mask-position:${pos};`,
    `mask-position:${pos};`,
    `-webkit-mask-size:${sizes};`,
    `mask-size:${sizes};`,
    '-webkit-mask-repeat:no-repeat;',
    'mask-repeat:no-repeat;',
    '-webkit-mask-composite:source-out,source-over,source-over,source-over,source-over;',
    'mask-composite:subtract,add,add,add,add;',
  ].join('');
}

function buildCapMaskDecls(
  radius: number,
  side: 'left' | 'right',
  maxHalfWidth = 500,
): string {
  const params = computeSquircleParams(maxHalfWidth * 2, 1000, radius, SMOOTHING);
  const p = params.p > 0 ? params.p : radius;
  const P = Math.max(4, Math.ceil(p));
  const cornerCurve = buildTopLeftCornerCommands(0, p, radius, params);
  const cutoutPath = `M0 0L0 ${f3(p)}${cornerCurve}L0 0Z`;

  const mkSvg = (transform?: string) =>
    svgToDataUri(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${P} ${P}" preserveAspectRatio="none">${
        transform ? `<g transform="${transform}">` : ''
      }<path d="${cutoutPath}" fill="#000"/>${transform ? '</g>' : ''}</svg>`,
    );

  const base = 'linear-gradient(#000,#000)';
  const cornerSize = `min(${P}px,50%) min(${P}px,50%)`;

  const imgs =
    side === 'left'
      ? `${base},${mkSvg()},${mkSvg(`translate(0,${P}) scale(1,-1)`)}`
      : `${base},${mkSvg(`translate(${P},0) scale(-1,1)`)},${mkSvg(`translate(${P},${P}) scale(-1,-1)`)}`;
  const pos =
    side === 'left'
      ? '0 0,0 0,0 100%'
      : '0 0,100% 0,100% 100%';
  const sizes = `100% 100%,${cornerSize},${cornerSize}`;

  return [
    `-webkit-mask-image:${imgs};`,
    `mask-image:${imgs};`,
    `-webkit-mask-position:${pos};`,
    `mask-position:${pos};`,
    `-webkit-mask-size:${sizes};`,
    `mask-size:${sizes};`,
    '-webkit-mask-repeat:no-repeat;',
    'mask-repeat:no-repeat;',
    '-webkit-mask-composite:source-out,source-over,source-over;',
    'mask-composite:subtract,add,add;',
  ].join('');
}

function buildStrokeMaskDecls(radius: number, strokeWidth: number): string {
  const sw = Math.max(0.5, strokeWidth);
  const outerParams = computeSquircleParams(1000, 1000, radius, SMOOTHING);
  const fp = outerParams.p > 0 ? outerParams.p : radius;
  const ir = Math.max(0.5, radius - sw);
  const innerParams = computeSquircleParams(1000, 1000, ir, SMOOTHING);
  const ip = innerParams.p > 0 ? innerParams.p : ir;
  // Match fill P so corner tiles meet straight bars at the exact same coordinate and scale identically
  const P = Math.max(4, Math.ceil(Math.max(fp, sw + ip)));
  const innerCurve = buildTopLeftCornerCommands(sw, sw + ip, ir, innerParams);
  // Solidly fill out to (0,0)/(P,0)/(0,P) and trace only the inner squircle contour at inset=sw:
  // the host's fill mask clips the outer edge cleanly once, preventing double anti-aliasing
  // from dimming curved corners relative to straight horizontal/vertical border bars.
  const cornerBandPath = `M${f3(sw)} ${P}L${f3(sw)} ${f3(sw + ip)}${innerCurve}L${P} ${f3(sw)}L${P} 0L0 0L0 ${P}Z`;

  const mkSvg = (transform?: string) =>
    svgToDataUri(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${P} ${P}" preserveAspectRatio="none">${
        transform ? `<g transform="${transform}">` : ''
      }<path d="${cornerBandPath}" fill="#000"/>${
        transform ? '</g>' : ''
      }</svg>`,
    );

  const tl = mkSvg();
  const tr = mkSvg(`translate(${P},0) scale(-1,1)`);
  const br = mkSvg(`translate(${P},${P}) scale(-1,-1)`);
  const bl = mkSvg(`translate(0,${P}) scale(1,-1)`);
  const line = 'linear-gradient(#000,#000)';

  const imgs = `${tl},${tr},${br},${bl},${line},${line},${line},${line}`;
  const pos = '0 0,100% 0,100% 100%,0 100%,center 0,center 100%,0 center,100% center';
  const overlap = Math.max(0, 2 * P - (sw < 1 ? 1 : 2));
  const cornerSize = `min(${P}px,50%) min(${P}px,50%)`;
  const hBar = `max(0px,calc(100% - ${overlap}px)) ${f3(sw)}px`;
  const vBar = `${f3(sw)}px max(0px,calc(100% - ${overlap}px))`;
  const sizes = `${cornerSize},${cornerSize},${cornerSize},${cornerSize},${hBar},${hBar},${vBar},${vBar}`;

  return [
    `-webkit-mask-image:${imgs};`,
    `mask-image:${imgs};`,
    `-webkit-mask-position:${pos};`,
    `mask-position:${pos};`,
    `-webkit-mask-size:${sizes};`,
    `mask-size:${sizes};`,
    '-webkit-mask-repeat:no-repeat;',
    'mask-repeat:no-repeat;',
    '-webkit-mask-composite:source-over;',
    'mask-composite:add;',
  ].join('');
}

function getSelectorForPreset(spec: MaskPresetSpec, pseudo = ''): string {
  if (spec.scopedSelector) {
    if (!pseudo) return spec.scopedSelector;
    return spec.scopedSelector
      .split(',')
      .map((part) => `${part.trim()}${pseudo}`)
      .join(',');
  }
  return spec.tokens
    .map(
      (t) =>
        `[data-sq="${t}"]:not([data-sq-border="dashed"]):not([data-sq-dash])${pseudo}`,
    )
    .join(',');
}

function defaultStrokeForToken(token: string): string {
  if (token === 'row' || token === 'card' || token === 'table') {
    return 'var(--sq-css-row, var(--sq-stroke-row, rgba(23, 19, 15, 0.035)))';
  }
  if (token === 'panel') {
    return 'var(--sq-css-pod, var(--sq-stroke-pod, transparent))';
  }
  return 'var(--sq-css-ctl, var(--sq-stroke-ctl, rgba(23, 19, 15, 0.065)))';
}

const CONTROL_STROKE_TOKENS = new Set(['ctl', 'ctl-sm', 'bar-ctl', 'check']);

function buildMaskStylesheet(hairlinePx: number): string {
  const rules: string[] = [];

  // 0-specificity positioning fallback so ::after anchors correctly even on static elements
  const allHostSelectors = MASK_PRESETS.map((p) => getSelectorForPreset(p)).join(',');
  rules.push(`:where(${allHostSelectors}){position:relative;}`);

  // Common ::after stroke layer base
  const allAfterSelectors = MASK_PRESETS.map((p) => getSelectorForPreset(p, '::after')).join(',');
  rules.push(
    `${allAfterSelectors}{content:"";position:absolute;inset:var(--sq-b-inset,0px);pointer-events:none;z-index:2;border-radius:inherit;transition:background-color 160ms ease,opacity 160ms ease;}`,
  );

  // Per-preset fill clip mask + hairline / 1px / 1.5px / 2px stroke masks + default stroke colors
  for (const spec of MASK_PRESETS) {
    const hostSel = getSelectorForPreset(spec);
    const afterSel = getSelectorForPreset(spec, '::after');
    const isControlPreset = spec.tokens.some((t) => CONTROL_STROKE_TOKENS.has(t));
    const baseStrokePx = isControlPreset ? Math.max(1, hairlinePx) : hairlinePx;
    rules.push(`${hostSel}{${buildFillMaskDecls(spec.radius)}}`);
    rules.push(`${afterSel}{${buildStrokeMaskDecls(spec.radius, baseStrokePx)}}`);

    // 1.5px and 2px width overrides + :focus-visible
    const sel15 = spec.scopedSelector
      ? spec.scopedSelector
          .split(',')
          .map((p) => `${p.trim()}[data-sq-stroke-w="1.5"]::after`)
          .join(',')
      : spec.tokens
          .map((t) => `[data-sq="${t}"][data-sq-stroke-w="1.5"]:not([data-sq-border="dashed"]):not([data-sq-dash])::after`)
          .join(',');
    const sel2 = spec.scopedSelector
      ? spec.scopedSelector
          .split(',')
          .map((p) => `${p.trim()}[data-sq-stroke-w="2"]::after,${p.trim()}:focus-visible::after`)
          .join(',')
      : spec.tokens
          .map(
            (t) =>
              `[data-sq="${t}"][data-sq-stroke-w="2"]:not([data-sq-border="dashed"]):not([data-sq-dash])::after,[data-sq="${t}"]:focus-visible:not([data-sq-border="dashed"]):not([data-sq-dash])::after`,
          )
          .join(',');

    rules.push(`${sel15}{${buildStrokeMaskDecls(spec.radius, 1.5)}}`);
    rules.push(`${sel2}{${buildStrokeMaskDecls(spec.radius, 2)}}`);

    for (const token of spec.tokens) {
      const defStroke = defaultStrokeForToken(token);
      if (spec.scopedSelector) {
        rules.push(
          `${getSelectorForPreset(spec, '::after')}{background:var(--sq-stroke,${defStroke});}`,
        );
      } else {
        rules.push(
          `[data-sq="${token}"]:not([data-sq-border="dashed"]):not([data-sq-dash]):not([data-atr-tone="accent"]):not([data-atr-tone="success"])::after{background:var(--sq-stroke,${defStroke});}`,
        );
      }
    }
  }

  // 2-corner squircle masks for GPU-animated sidebar (24px clamped to 32px half-width on 64px rail) & active/hover pills (12px)
  rules.push(
    `[data-sq-cap="sidebar-l"],[dir="rtl"] [data-sq-cap="sidebar-r"]{${buildCapMaskDecls(24, 'left', 32)}}`,
  );
  rules.push(
    `[data-sq-cap="sidebar-r"],[dir="rtl"] [data-sq-cap="sidebar-l"]{${buildCapMaskDecls(24, 'right', 32)}}`,
  );
  rules.push(
    `[data-sq-cap="pill-l"],[dir="rtl"] [data-sq-cap="pill-r"]{${buildCapMaskDecls(12, 'left')}}`,
  );
  rules.push(
    `[data-sq-cap="pill-r"],[dir="rtl"] [data-sq-cap="pill-l"]{${buildCapMaskDecls(12, 'right')}}`,
  );
  // Curved perimeter hairline strokes for sidebar caps using solid outer-bleed corner bands
  // (outer edge clipped once by the host fill mask — zero stroke="#000" double anti-aliasing).
  const capStroke = (side: 'left' | 'right') => {
    const sw = 1;
    const outerParams = computeSquircleParams(64, 1000, 24, SMOOTHING);
    const fp = outerParams.p > 0 ? outerParams.p : 24;
    const ir = Math.max(0.5, 24 - sw);
    const innerParams = computeSquircleParams(64 - sw * 2, 1000, ir, SMOOTHING);
    const ip = innerParams.p > 0 ? innerParams.p : ir;
    const P = Math.max(4, Math.ceil(Math.max(fp, sw + ip)));
    const innerCurve = buildTopLeftCornerCommands(sw, sw + ip, ir, innerParams);
    const cornerBandPath = `M${f3(sw)} ${P}L${f3(sw)} ${f3(sw + ip)}${innerCurve}L${P} ${f3(sw)}L${P} 0L0 0L0 ${P}Z`;
    const mkBand = (transform?: string) =>
      svgToDataUri(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${P} ${P}" preserveAspectRatio="none">${
          transform ? `<g transform="${transform}">` : ''
        }<path d="${cornerBandPath}" fill="#000"/>${
          transform ? '</g>' : ''
        }</svg>`,
      );
    const line = 'linear-gradient(#000,#000)';
    const cSz = `${P}px ${P}px`;
    const vBar = `${sw}px max(0px,calc(100% - ${2 * P - 2}px))`;
    const hJoin = `max(0px,calc(100% - ${P - 1}px)) ${sw}px`;
    const imgs =
      side === 'left'
        ? `${mkBand()},${mkBand(`translate(0,${P}) scale(1,-1)`)},${line},${line},${line}`
        : `${mkBand(`translate(${P},0) scale(-1,1)`)},${mkBand(`translate(${P},${P}) scale(-1,-1)`)},${line}`;
    const pos =
      side === 'left'
        ? '0 0,0 100%,0 center,100% 0,100% 100%'
        : '100% 0,100% 100%,100% center';
    const sizes =
      side === 'left'
        ? `${cSz},${cSz},${vBar},${hJoin},${hJoin}`
        : `${cSz},${cSz},${vBar}`;
    return `content:"";position:absolute;inset:0;pointer-events:none;background:var(--sq-island-stroke,rgba(255,255,255,0.06));-webkit-mask-image:${imgs};mask-image:${imgs};-webkit-mask-position:${pos};mask-position:${pos};-webkit-mask-size:${sizes};mask-size:${sizes};-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;-webkit-mask-composite:source-over;mask-composite:add;`;
  };
  rules.push(
    `[data-sq-cap="sidebar-l"]::after,[dir="rtl"] [data-sq-cap="sidebar-r"]::after{${capStroke('left')}}`,
  );
  rules.push(
    `[data-sq-cap="sidebar-r"]::after,[dir="rtl"] [data-sq-cap="sidebar-l"]::after{${capStroke('right')}}`,
  );

  // Respect dark surface attribute + border="none"
  rules.push(
    `[data-sq][data-surface="dark"]:not([data-atr-liquid])::after{background:var(--sq-stroke,var(--sq-css-card,rgba(255,255,255,0.115)));}`,
  );
  rules.push('[data-sq][data-sq-border="none"]::after{display:none!important;}');

  return rules.join('\n');
}

let appliedHairline: number | null = null;

/**
 * Injects cached 60% squircle CSS mask-image rules into <head> once (or updates if DPR changes).
 * Eliminates thousands of MutationObserver / ResizeObserver registrations & child <svg> nodes.
 */
export function injectSquircleMaskStyles(hairlinePx = 1): void {
  if (typeof document === 'undefined' || !document.head || typeof document.createElement !== 'function') {
    return;
  }
  const normalized = hairlinePx < 0.9 ? 0.65 : 1;
  let styleEl = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (styleEl && appliedHairline === normalized) return;

  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = STYLE_ID;
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = buildMaskStylesheet(normalized);
  appliedHairline = normalized;
}
