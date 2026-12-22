/**
 * Exact motion tokens and scoped stylesheet extracted from:
 * "Interaction-library" HTML (Atrium First-Run Guide — Motion Reference)
 *
 * Scoped under `[data-atrium-site="true"]` so it applies identically in both
 * Studio Preview (`WebsitePreviewStudio`) and SSR public pages (`/s/:slug`)
 * without leaking into ERP workspace chrome.
 */

export const MOTION_DURATIONS_MS = {
  d1: 150,
  d2: 240,
  d3: 480,
  d4: 700,
  navIndicator: 620,
  tabIndicator: 480,
  countUp: 1200,
  toastDuration: 3200,
  toastExit: 260,
  shake: 360,
  badgeBump: 360,
  loadingSpin: 1200,
  loadingDoneDelay: 1200,
  loadingResetDelay: 1400,
  marqueeSec: 22,
} as const;

export const MOTION_EASINGS = {
  out: 'cubic-bezier(.22,1,.36,1)',
  pop: 'cubic-bezier(.34,1.56,.64,1)',
  navBlob: 'cubic-bezier(.34,1.45,.5,1)',
  countUpExponent: 4, // ease-out quartic: 1 - (1 - t)^4
} as const;

export const MOTION_BEHAVIOR = {
  lenisLerp: 0.1,
  lenisStopEpsilonPx: 0.4,
  headerCompactScrollPx: 40,
  parallaxFactor: 0.25,
  revealThreshold: 0.2,
  revealTranslateYPx: 24,
  revealStaggerMs: 60,
  revealMaxStaggerItems: 6, // indices 0..5 -> max delay 300ms
  modalEnterTranslateYPx: 18,
  modalEnterScale: 0.95,
  shakeAmplitudePx: 7,
  badgeBumpScale: 1.35,
  magneticFactorX: 0.25,
  magneticFactorY: 0.35,
  svgDrawMultiplier: 1.5,
} as const;

export type MotionTraceType =
  | 'hover_btn'
  | 'press_btn'
  | 'modal_enter'
  | 'modal_close'
  | 'toast_enter'
  | 'reveal'
  | 'count_up'
  | 'scroll_lerp';

/**
 * Exact frame-trace reference curve evaluators (used for quantitative parity tests
 * and deterministic animation math).
 */
export function evalEaseOutQuart(t: number): number {
  const k = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - k, 4);
}

export function simulateWheelLerpCurve(
  impulsePx: number,
  frames = 120,
  lerp = MOTION_BEHAVIOR.lenisLerp
): number[] {
  let cur = 0;
  const tgt = impulsePx;
  const out: number[] = [];
  for (let i = 0; i < frames; i++) {
    const d = tgt - cur;
    if (Math.abs(d) < MOTION_BEHAVIOR.lenisStopEpsilonPx) {
      cur = tgt;
    } else {
      cur += d * lerp;
    }
    out.push(Number(cur.toFixed(3)));
  }
  return out;
}

/**
 * Exact CSS rules matching `Interaction-library` HTML, scoped cleanly to `[data-atrium-site="true"]`.
 * Supports both Studio Preview container scroll and published root scroll.
 */
export const SITE_MOTION_CSS = `
[data-atrium-site="true"] {
  --ink: #14110F;
  --cream: #FBF8F5;
  --line: #E4DCD5;
  --d1: 150ms;
  --d2: 240ms;
  --d3: 480ms;
  --d4: 700ms;
  --out: cubic-bezier(.22,1,.36,1);
  --pop: cubic-bezier(.34,1.56,.64,1);
  position: relative;
  color: var(--site-fg, var(--ink));
  background: var(--site-bg, var(--cream));
  font-family: 'Allo', system-ui, sans-serif;
}
[data-atrium-site="true"]:not([data-preview-overlay-root="true"]) {
  container-type: inline-size;
  container-name: storefront;
}
[data-atrium-site="true"][dir="rtl"] {
  font-family: 'Cairo', 'Allo', system-ui, sans-serif;
}
[data-atrium-site="true"],
[data-atrium-site="true"] * {
  box-sizing: border-box;
}
@layer base {
  [data-atrium-site="true"] h1,
  [data-atrium-site="true"] h2,
  [data-atrium-site="true"] h3,
  [data-atrium-site="true"] h4,
  [data-atrium-site="true"] p,
  [data-atrium-site="true"] dl,
  [data-atrium-site="true"] ul {
    margin: 0;
  }
  [data-atrium-site="true"] ul {
    list-style: none;
    padding: 0;
  }
  [data-atrium-site="true"] button {
    appearance: none;
    border: 0;
    margin: 0;
    font: inherit;
    color: inherit;
    background: none;
    cursor: pointer;
  }
}
[data-atrium-site="true"] section#hero {
  overflow: hidden;
}
[data-atrium-site="true"] button:focus-visible,
[data-atrium-site="true"] a:focus-visible,
[data-atrium-site="true"] input:focus-visible,
[data-atrium-site="true"] select:focus-visible,
[data-atrium-site="true"] textarea:focus-visible {
  outline: 2px solid var(--ink);
  outline-offset: 2px;
}

/* Typography landmarks matching PDF 1440px grid */
[data-atrium-site="true"] .atr-cap {
  font: 600 12px/1 'Barlow Condensed', sans-serif;
  letter-spacing: .16em;
  text-transform: uppercase;
  display: block;
  color: var(--a);
}
[data-atrium-site="true"][dir="rtl"] .atr-cap {
  font-family: 'Cairo', sans-serif;
  letter-spacing: 0;
  text-transform: none;
}
[data-atrium-site="true"] h1.atr-hero-title {
  font: 700 38px/1.02 'Barlow Condensed', sans-serif;
  letter-spacing: .02em;
  text-transform: uppercase;
}
[data-atrium-site="true"][dir="rtl"] h1.atr-hero-title {
  font-family: 'Cairo', sans-serif;
  letter-spacing: 0;
  text-transform: none;
  line-height: 1.14;
}
[data-atrium-site="true"] h2.atr-sec-title {
  font: 700 28px/1.06 'Barlow Condensed', sans-serif;
  letter-spacing: .03em;
  text-transform: uppercase;
}
[data-atrium-site="true"][dir="rtl"] h2.atr-sec-title {
  font-family: 'Cairo', sans-serif;
  letter-spacing: 0;
  text-transform: none;
  line-height: 1.18;
}

[data-atrium-site="true"] h3.atr-card-title {
  font: 700 20px/1.15 'Barlow Condensed', sans-serif;
  letter-spacing: .02em;
  text-transform: uppercase;
}
[data-atrium-site="true"][dir="rtl"] h3.atr-card-title {
  font-family: 'Cairo', sans-serif;
  letter-spacing: 0;
  text-transform: none;
  line-height: 1.25;
}

/* Header compaction + #0A0807 dark structural bar + scroll progress bar */
[data-atrium-site="true"] .sh2 {
  position: sticky;
  top: 0;
  z-index: 40;
  height: 76px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 20px;
  background: #0A0807;
  color: #FFFFFF;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  transition: height var(--d2) var(--out), background-color var(--d2) var(--out);
}
[data-atrium-site="true"] .sh2.cp {
  height: 50px;
}
[data-atrium-site="true"] #pbar,
[data-atrium-site="true"] .atr-pbar {
  position: absolute;
  left: 0;
  bottom: -1px;
  height: 3px;
  width: 100%;
  background: var(--a);
  transform: scaleX(0);
  transform-origin: 0 50%;
  pointer-events: none;
}

/* Buttons (.btn, .b1, .mag) */
[data-atrium-site="true"] .btn {
  position: relative;
  overflow: hidden;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 46px;
  padding: 0 24px;
  border-radius: 999px;
  background: var(--a, var(--ink));
  color: var(--a-fg, #FFFFFF);
  font: 600 14px/1 'Allo', sans-serif;
  white-space: nowrap;
}
[data-atrium-site="true"][dir="rtl"] .btn {
  font-family: 'Cairo', 'Allo', sans-serif;
}
[data-atrium-site="true"] .btn.ink {
  background: var(--site-fg, var(--ink));
  color: var(--site-bg, var(--cream));
}
[data-atrium-site="true"] .btn.inv {
  background: #FFFFFF;
  color: #0A0807;
}
[data-atrium-site="true"] .btn.gh {
  background: transparent;
  color: var(--mod-fg, var(--site-fg, var(--ink)));
  border: 1.5px solid var(--mod-fg, var(--site-fg, var(--ink)));
}
[data-atrium-site="true"] .btn.gh-dark {
  background: transparent;
  color: #FFFFFF;
  border: 1.5px solid rgba(255, 255, 255, 0.45);
}
[data-atrium-site="true"] .btn.dg {
  background: #C23B3B;
  color: #FFFFFF;
}
[data-atrium-site="true"] .btn.sm {
  height: 38px;
  padding: 0 18px;
  font-size: 13px;
}
[data-atrium-site="true"] .b1 {
  transition: transform var(--d2) var(--pop), box-shadow var(--d2) var(--out), background-color var(--d2) var(--out);
}
[data-atrium-site="true"] .b1:hover {
  transform: translateY(-2px);
  box-shadow: 0 12px 24px -10px var(--a);
}
[data-atrium-site="true"] .b1:active {
  transform: scale(.96);
}
[data-atrium-site="true"] .b1:after {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  width: 50px;
  left: -80px;
  background: linear-gradient(100deg, transparent, rgba(255,255,255,.4), transparent);
  transform: skewX(-18deg);
}
[data-atrium-site="true"] .b1:hover:after {
  left: 130%;
  transition: left var(--d3) var(--out);
}
[data-atrium-site="true"] .mag {
  transition: transform var(--d3) var(--out);
}

/* Underline links (.lk2) */
[data-atrium-site="true"] .lk2 {
  color: inherit;
  font: 600 14px/1.4 'Allo', sans-serif;
  text-decoration: none;
  background: linear-gradient(var(--a), var(--a)) no-repeat 0 100%/0 2px;
  padding-bottom: 3px;
  transition: background-size var(--d3) var(--out), color var(--d2);
}
[data-atrium-site="true"] .lk2:hover {
  background-size: 100% 2px;
  color: var(--a);
}

/* Cards (.k4, .k5, .cd2) */
[data-atrium-site="true"] .k4 {
  padding: 18px;
  border: 1.5px solid var(--mod-line, var(--site-line, var(--line)));
  border-radius: 12px;
  background: var(--mod-card-bg, var(--site-card, #FFFFFF));
  color: var(--mod-fg, var(--site-fg, var(--ink)));
  transition: transform var(--d2) var(--out), border-color var(--d2);
}
[data-atrium-site="true"] .k4 .art svg {
  transition: transform var(--d3) var(--out);
}
[data-atrium-site="true"] .k4:hover {
  transform: translateY(-4px);
  border-color: var(--a);
}
[data-atrium-site="true"] .k4:hover .art svg {
  transform: scale(1.06);
}

[data-atrium-site="true"] .k5 {
  margin: 0;
  position: relative;
  border-radius: 12px;
  overflow: hidden;
  background: #0E0B0A;
}
[data-atrium-site="true"] .k5 .art svg,
[data-atrium-site="true"] .k5 img {
  transition: transform var(--d3) var(--out);
}
[data-atrium-site="true"] .k5 figcaption {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 10px 14px;
  background: rgba(10, 8, 7, 0.82);
  color: #FFFFFF;
  font: 500 12.5px 'Allo', sans-serif;
  transform: translateY(100%);
  transition: transform var(--d2) var(--out);
}
[data-atrium-site="true"] .k5:hover .art svg,
[data-atrium-site="true"] .k5:hover img {
  transform: scale(1.08);
}
[data-atrium-site="true"] .k5:hover figcaption {
  transform: none;
}

/* Nav indicator pill bar (.k6) — high-contrast dark header mode */
[data-atrium-site="true"] .k6 {
  position: relative;
  display: inline-flex;
  align-items: center;
  padding: 4px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.08);
}
[data-atrium-site="true"] .k6 i.atr-nvb-blob {
  position: absolute;
  left: 0;
  top: 4px;
  bottom: 4px;
  width: 70px;
  border-radius: 9px;
  background: var(--a-dark, var(--a));
  transition: transform .62s cubic-bezier(.34,1.45,.5,1), width .62s cubic-bezier(.34,1.45,.5,1);
  pointer-events: none;
}
[data-atrium-site="true"] .k6 button,
[data-atrium-site="true"] .k6 a {
  position: relative;
  z-index: 1;
  padding: 8px 13px;
  border-radius: 9px;
  font: 500 13px/1 'Allo', sans-serif;
  color: rgba(255, 255, 255, 0.86);
  transition: color var(--d2);
  text-decoration: none;
  white-space: nowrap;
}
[data-atrium-site="true"] .k6 button:hover,
[data-atrium-site="true"] .k6 button[aria-current="true"],
[data-atrium-site="true"] .k6 a:hover,
[data-atrium-site="true"] .k6 a[aria-current="true"] {
  color: var(--a-dark-fg, var(--a-fg, #FFFFFF));
}

/* Tab underline (.k10) */
[data-atrium-site="true"] .k10 {
  position: relative;
  display: flex;
  gap: 4px;
  border-bottom: 1.5px solid var(--mod-line, var(--site-line, var(--line)));
}
[data-atrium-site="true"] .k10 button {
  padding: 10px 14px;
  font: 500 13px 'Allo', sans-serif;
  color: var(--mod-muted, #4A443E);
  transition: color var(--d2);
}
[data-atrium-site="true"] .k10 button[aria-selected="true"] {
  color: var(--mod-fg, var(--site-fg, var(--ink)));
}
[data-atrium-site="true"] .k10 i.atr-tab-line {
  position: absolute;
  left: 0;
  bottom: -1.5px;
  height: 3px;
  width: 50px;
  border-radius: 2px;
  background: var(--a);
  transition: transform var(--d3) var(--out), width var(--d3) var(--out);
}

/* Icon circle button (.ib) */
[data-atrium-site="true"] .ib {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: 1.5px solid currentColor;
  display: grid;
  place-items: center;
  transition: background var(--d2), transform var(--d2) var(--pop), border-color var(--d2), color var(--d2);
}
[data-atrium-site="true"] .ib svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: transform var(--d2) var(--out);
}
[data-atrium-site="true"] .ib:hover {
  background: var(--a);
  border-color: var(--a);
  color: var(--a-fg, #FFFFFF);
  transform: scale(1.06);
}
[data-atrium-site="true"] .ib:hover svg {
  transform: rotate(-45deg);
}
[data-atrium-site="true"] .ib:active {
  transform: scale(.94);
}

/* Switch & Checkbox */
[data-atrium-site="true"] .tgl {
  width: 54px;
  height: 30px;
  border-radius: 999px;
  background: var(--mod-line, var(--site-line, #D6CCC2));
  position: relative;
  transition: background var(--d2);
}
[data-atrium-site="true"] .tgl i {
  position: absolute;
  left: 3px;
  top: 3px;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: #FFFFFF;
  box-shadow: 0 2px 6px rgba(0,0,0,.25);
  transition: transform var(--d2) var(--pop);
}
[data-atrium-site="true"] .tgl[aria-checked="true"] {
  background: var(--a);
}
[data-atrium-site="true"] .tgl[aria-checked="true"] i {
  transform: translateX(24px);
}
[data-atrium-site="true"] .cbx {
  width: 30px;
  height: 30px;
  border-radius: 8px;
  border: 2px solid var(--mod-fg, var(--ink));
  display: grid;
  place-items: center;
  transition: background var(--d2), transform var(--d2) var(--pop), border-color var(--d2);
}
[data-atrium-site="true"] .cks {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-dasharray: 24;
  stroke-dashoffset: 24;
  transition: stroke-dashoffset var(--d2) var(--out);
}
[data-atrium-site="true"] .cbx[aria-checked="true"] {
  background: var(--a);
  border-color: var(--a);
}
[data-atrium-site="true"] .cbx[aria-checked="true"] .cks {
  stroke-dashoffset: 0;
}
[data-atrium-site="true"] .cbx:active {
  transform: scale(.9);
}

/* Accordion (.k11, .acb) */
[data-atrium-site="true"] .k11 button {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 16px 0;
  font: 600 15px/1.3 'Allo', sans-serif;
  text-align: start;
  border-bottom: 1.5px solid var(--mod-line, var(--site-line, var(--line)));
}
[data-atrium-site="true"] .k11 em {
  font-style: normal;
  color: var(--a);
  font-size: 18px;
  line-height: 1;
  transition: transform var(--d2) var(--pop);
  flex-shrink: 0;
}
[data-atrium-site="true"] .k11 button[aria-expanded="true"] em {
  transform: rotate(45deg);
}
[data-atrium-site="true"] .acb {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows var(--d3) var(--out);
}
[data-atrium-site="true"] .acb > div {
  overflow: hidden;
}
[data-atrium-site="true"] .acb p {
  font: 400 14px/1.55 'Allo', sans-serif;
  color: var(--mod-muted, #4A443E);
}
[data-atrium-site="true"] .k11 button[aria-expanded="true"] + .acb {
  grid-template-rows: 1fr;
}
[data-atrium-site="true"] .k11 button[aria-expanded="true"] + .acb p {
  padding: 12px 0 16px;
}

/* Floating input (.fl) & validation shake */
[data-atrium-site="true"] .fl {
  position: relative;
  display: block;
  width: 100%;
}
[data-atrium-site="true"] .fl input,
[data-atrium-site="true"] .fl select,
[data-atrium-site="true"] .fl textarea {
  width: 100%;
  min-height: 50px;
  padding: 20px 14px 8px;
  border-radius: 10px;
  border: 1.5px solid var(--mod-line, var(--site-line, #D6CCC2));
  background: var(--mod-card-bg, var(--site-card, #FFFFFF));
  color: var(--mod-fg, var(--site-fg, #14110F));
  font: 400 14.5px 'Allo', sans-serif;
  outline: 0;
  transition: border-color var(--d1), box-shadow var(--d2) var(--out);
}
[data-atrium-site="true"] .fl textarea {
  min-height: 92px;
  resize: vertical;
}
[data-atrium-site="true"] .fl span.atr-fl-label {
  position: absolute;
  inset-inline-start: 15px;
  top: 15px;
  font: 400 13.5px 'Allo', sans-serif;
  color: var(--mod-muted, #4A443E);
  pointer-events: none;
  transition: transform var(--d2) var(--out), color var(--d1);
  transform-origin: 0 0;
}
[data-atrium-site="true"][dir="rtl"] .fl span.atr-fl-label {
  transform-origin: 100% 0;
}
[data-atrium-site="true"] .fl input:focus,
[data-atrium-site="true"] .fl select:focus,
[data-atrium-site="true"] .fl textarea:focus {
  border-color: var(--a);
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--a) 18%, transparent);
}
[data-atrium-site="true"] .fl input:focus + span.atr-fl-label,
[data-atrium-site="true"] .fl input:not(:placeholder-shown) + span.atr-fl-label,
[data-atrium-site="true"] .fl input[type="date"] + span.atr-fl-label,
[data-atrium-site="true"] .fl input[type="time"] + span.atr-fl-label,
[data-atrium-site="true"] .fl input[type="datetime-local"] + span.atr-fl-label,
[data-atrium-site="true"] .fl select:focus + span.atr-fl-label,
[data-atrium-site="true"] .fl select[data-filled="true"] + span.atr-fl-label,
[data-atrium-site="true"] .fl textarea:focus + span.atr-fl-label,
[data-atrium-site="true"] .fl textarea:not(:placeholder-shown) + span.atr-fl-label {
  transform: translateY(-10px) scale(.76);
}
[data-atrium-site="true"] .fl input:focus + span.atr-fl-label,
[data-atrium-site="true"] .fl select:focus + span.atr-fl-label,
[data-atrium-site="true"] .fl textarea:focus + span.atr-fl-label {
  color: var(--a);
}
[data-atrium-site="true"] .fl [aria-invalid="true"] {
  border-color: #C23B3B;
}
[data-atrium-site="true"] .shake {
  animation: atr-shk .36s var(--out);
}
@keyframes atr-shk {
  20% { transform: translateX(-7px); }
  45% { transform: translateX(6px); }
  70% { transform: translateX(-3px); }
  100% { transform: none; }
}

/* Reveal & Parallax */
[data-atrium-site="true"] .pxl {
  will-change: transform;
}
[data-atrium-site="true"] .rv {
  position: static;
  inset: auto;
  z-index: auto;
  display: block;
  min-width: 0;
  padding: 0;
  contain: none;
  grid-template-columns: none;
  opacity: 0;
  transform: translateY(24px);
  transition: opacity var(--d4) var(--out), transform var(--d4) var(--out);
}
[data-atrium-site="true"] .rv.in {
  position: static;
  inset: auto;
  z-index: auto;
  display: block;
  min-width: 0;
  padding: 0;
  contain: none;
  grid-template-columns: none;
  opacity: 1;
  transform: none;
}

/* Stats band (.sts2) */
[data-atrium-site="true"] .sts2 {
  background: #0A0807;
  border-radius: 14px;
  padding: 36px 32px;
  color: #FFFFFF;
}
[data-atrium-site="true"] .sts2 b {
  display: block;
  font: 700 54px/1 'Barlow Condensed', sans-serif;
  color: var(--a);
  font-variant-numeric: tabular-nums;
}
[data-atrium-site="true"] .sts2 small {
  font: 400 13.5px 'Allo', sans-serif;
  color: rgba(255,255,255,0.82);
}

/* Line scroll draw (#lp) */
[data-atrium-site="true"] .ld2 {
  width: 100%;
  height: 44px;
  display: block;
}
[data-atrium-site="true"] .ld2 path {
  fill: none;
  stroke: var(--a);
  stroke-width: 2.5;
  stroke-linecap: round;
}

/* Static partner logo grid + Schedule 6x4 matrix + Horizontal connected timeline stepper */
[data-atrium-site="true"] .atr-logos-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}
@media (min-width: 768px) {
  [data-atrium-site="true"] .atr-logos-grid {
    grid-template-columns: repeat(5, minmax(0, 1fr));
  }
}
[data-atrium-site="true"] .atr-logo-tile {
  padding: 18px 14px;
  border: 1.5px solid var(--mod-line, var(--site-line, var(--line)));
  border-radius: 10px;
  background: var(--mod-card-bg, var(--site-card, #FFFFFF));
  color: var(--mod-fg, var(--site-fg, var(--ink)));
  font: 700 16px/1.2 'Barlow Condensed', sans-serif;
  letter-spacing: .08em;
  text-transform: uppercase;
  text-align: center;
  display: flex;
  align-items: center;
  justify-content: center;
}
[data-atrium-site="true"] .atr-sched-wrap {
  overflow-x: auto;
  border: 1.5px solid var(--mod-line, var(--site-line, var(--line)));
  border-radius: 14px;
  background: var(--mod-card-bg, var(--site-card, #FFFFFF));
}
[data-atrium-site="true"] .atr-sched-table {
  width: 100%;
  min-width: 680px;
  border-collapse: collapse;
}
[data-atrium-site="true"] .atr-sched-table th,
[data-atrium-site="true"] .atr-sched-table td {
  padding: 12px 10px;
  border-bottom: 1px solid var(--mod-line, var(--site-line, var(--line)));
  border-inline-end: 1px solid var(--mod-line, var(--site-line, var(--line)));
  text-align: center;
  vertical-align: middle;
}
[data-atrium-site="true"] .atr-sched-table th:last-child,
[data-atrium-site="true"] .atr-sched-table td:last-child {
  border-inline-end: 0;
}
[data-atrium-site="true"] .atr-sched-table tr:last-child td {
  border-bottom: 0;
}
[data-atrium-site="true"] .atr-sched-table th {
  font: 700 13px/1 'Barlow Condensed', sans-serif;
  letter-spacing: .12em;
  text-transform: uppercase;
  color: var(--mod-fg, var(--site-fg, var(--ink)));
  background: color-mix(in srgb, var(--mod-line, #E4DCD5) 28%, transparent);
}
[data-atrium-site="true"] .atr-timeline-track {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 20px;
}
@media (min-width: 768px) {
  [data-atrium-site="true"] .atr-timeline-track[data-cols="4"] {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
  [data-atrium-site="true"] .atr-timeline-track[data-cols="5"] {
    grid-template-columns: repeat(5, minmax(0, 1fr));
  }
  [data-atrium-site="true"] .atr-timeline-track::before {
    content: "";
    position: absolute;
    left: 24px;
    right: 24px;
    top: 19px;
    height: 2px;
    background: var(--mod-line, var(--site-line, var(--line)));
    z-index: 0;
  }
}
[data-atrium-site="true"] .atr-cal-hatch {
  background-image: repeating-linear-gradient(
    -45deg,
    color-mix(in srgb, var(--mod-line, #D6CCC2) 35%, transparent),
    color-mix(in srgb, var(--mod-line, #D6CCC2) 35%, transparent) 4px,
    transparent 4px,
    transparent 9px
  );
  color: var(--mod-muted, #4A443E);
  border: 1px solid var(--mod-line, #D6CCC2);
  cursor: not-allowed;
}
[data-atrium-site="true"] .atr-step-num {
  display: inline-block;
  font: 700 44px/0.95 'Barlow Condensed', sans-serif;
  color: transparent;
  -webkit-text-stroke: 1.5px var(--a);
  letter-spacing: .04em;
  user-select: none;
}
[data-atrium-site="true"][dir="rtl"] .atr-step-num {
  font-family: 'Cairo', sans-serif;
}
[data-atrium-site="true"] .atr-sched-pill {
  display: inline-block;
  padding: 6px 10px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--a) 12%, transparent);
  border-inline-start: 3px solid var(--a);
  color: var(--mod-fg, var(--site-fg, var(--ink)));
  font: 600 12.5px/1.35 'Allo', sans-serif;
  transition: transform var(--d1) var(--out), background var(--d1);
}
[data-atrium-site="true"] .atr-sched-pill:hover {
  background: color-mix(in srgb, var(--a) 20%, transparent);
  transform: translateY(-1px);
}

/* Modal overlay, dialog, drawer, lightbox (.ov, .md2, .okc, .dr, .lbx, .xb) */
[data-atrium-site="true"] .ov {
  position: fixed;
  inset: 0;
  z-index: 90;
  background: rgba(10, 8, 7, 0.56);
  backdrop-filter: blur(4px);
  opacity: 0;
  visibility: hidden;
  transition: opacity var(--d2) var(--out), visibility 0s linear var(--d2);
  display: grid;
  place-items: center;
  padding: 20px;
}
[data-atrium-site="true"] .ov.open {
  opacity: 1;
  visibility: visible;
  transition-delay: 0s;
}
[data-atrium-site="true"] .md2 {
  width: min(460px, 100%);
  background: var(--site-card, var(--cream));
  color: var(--site-fg, var(--ink));
  border: 1px solid var(--site-line, var(--line));
  border-radius: 16px;
  padding: 32px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  text-align: center;
  align-items: center;
  opacity: 0;
  visibility: hidden;
  transform: translateY(18px) scale(.95);
  transition: opacity var(--d2) var(--out), transform var(--d3) var(--pop), visibility 0s linear var(--d3);
  box-shadow: 0 40px 80px -30px #000;
}
[data-atrium-site="true"] .md2 h3 {
  font: 700 36px/1 'Barlow Condensed', sans-serif;
  letter-spacing: .03em;
  text-transform: uppercase;
  margin: 0;
}
[data-atrium-site="true"][dir="rtl"] .md2 h3 {
  font-family: 'Cairo', sans-serif;
  letter-spacing: 0;
  text-transform: none;
  line-height: 1.15;
}
[data-atrium-site="true"] .md2 p {
  font: 400 15px/1.55 'Allo', sans-serif;
  color: #4A443E;
  margin: 0;
}
[data-atrium-site="true"] .md2 .er {
  color: #C23B3B;
  font-size: 13px;
  font-weight: 600;
}
[data-atrium-site="true"] .md2 .bt2 {
  display: flex;
  gap: 12px;
  margin-top: 8px;
  flex-wrap: wrap;
  justify-content: center;
}
[data-atrium-site="true"] .md2 .sm {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 6px 18px;
  width: 100%;
  text-align: start;
  background: #FFFFFF;
  border: 1px solid var(--site-line, var(--line));
  border-radius: 10px;
  padding: 14px;
  font: 400 13px 'Allo', sans-serif;
  color: #14110F;
}
[data-atrium-site="true"] .md2 .sm b {
  text-align: end;
  font-weight: 600;
}
[data-atrium-site="true"] .xb {
  position: absolute;
  top: 16px;
  inset-inline-end: 16px;
  z-index: 20;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  background: rgba(251, 248, 245, 0.95);
  color: #14110F;
  border: 1px solid rgba(20, 17, 15, 0.14);
  display: grid;
  place-items: center;
  transition: transform var(--d2) var(--pop), opacity var(--d2);
}
[data-atrium-site="true"] .xb:hover {
  transform: scale(1.06);
}
[data-atrium-site="true"] .xb svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
[data-atrium-site="true"] .md2.dtl {
  width: min(740px, 100%);
  max-height: min(88dvh, 720px);
  padding: 0;
  overflow: hidden;
  text-align: start;
  align-items: stretch;
  gap: 0;
}
[data-atrium-site="true"] .md2.open {
  opacity: 1;
  visibility: visible;
  transform: none;
  transition-delay: 0s;
}
[data-atrium-site="true"] .okc {
  width: 20px;
  height: 20px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
[data-atrium-site="true"] .okc circle {
  stroke-dasharray: 215;
  stroke-dashoffset: 215;
}
[data-atrium-site="true"] .okc path {
  stroke-dasharray: 60;
  stroke-dashoffset: 60;
}
[data-atrium-site="true"] .md2.open .okc circle {
  animation: atr-dr .6s .1s var(--out) forwards;
}
[data-atrium-site="true"] .md2.open .okc path {
  animation: atr-dr .4s .55s var(--out) forwards;
}
@keyframes atr-dr {
  to { stroke-dashoffset: 0; }
}
[data-atrium-site="true"] .md2.dr {
  position: fixed;
  right: 0;
  top: 0;
  bottom: 0;
  width: min(380px, 100vw);
  border-radius: 16px 0 0 16px;
  transform: translateX(100%);
  align-items: stretch;
  text-align: start;
}
[data-atrium-site="true"][dir="rtl"] .md2.dr {
  right: auto;
  left: 0;
  border-radius: 0 16px 16px 0;
  transform: translateX(-100%);
  text-align: start;
}
[data-atrium-site="true"] .md2.dr.open {
  transform: none;
}
[data-atrium-site="true"] .md2.lbx {
  width: min(640px, 94vw);
  height: min(440px, 80vh);
  padding: 0;
  background: #0E0B0A;
  color: #FFFFFF;
  border-color: rgba(255,255,255,0.12);
  overflow: hidden;
  position: relative;
}
[data-atrium-site="true"] .md2.lbx .ib {
  position: absolute;
  top: 50%;
  margin-top: -22px;
  z-index: 12;
  background: rgba(10, 8, 7, 0.72);
  color: #FFFFFF;
  border-color: rgba(255, 255, 255, 0.42);
}

/* Toasts (.tsts, .ts) */
[data-atrium-site="true"] .tsts {
  position: fixed;
  right: 20px;
  bottom: 20px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  align-items: flex-end;
  z-index: 95;
  pointer-events: none;
}
[data-atrium-site="true"][dir="rtl"] .tsts {
  right: auto;
  left: 20px;
  align-items: flex-start;
}
[data-atrium-site="true"] .ts {
  pointer-events: auto;
  position: relative;
  overflow: hidden;
  min-width: 280px;
  background: #14110F;
  color: #FFFFFF;
  border-radius: 12px;
  padding: 14px 16px;
  font: 500 13.5px 'Allo', sans-serif;
  display: flex;
  gap: 16px;
  justify-content: space-between;
  align-items: center;
  animation: atr-tin var(--d3) var(--pop);
}
[data-atrium-site="true"] .ts.out {
  animation: atr-tout var(--d2) var(--out) forwards;
}
[data-atrium-site="true"] .ts button {
  color: #F2B632;
  font: 600 13px 'Allo', sans-serif;
}
[data-atrium-site="true"] .ts:after {
  content: "";
  position: absolute;
  left: 0;
  bottom: 0;
  height: 3px;
  width: 100%;
  background: var(--a);
  transform-origin: 0 50%;
  animation: atr-tp 3.2s linear forwards;
}
@keyframes atr-tin {
  from { opacity: 0; transform: translateX(30px); }
}
@keyframes atr-tout {
  to { opacity: 0; transform: translateX(30px); }
}
@keyframes atr-tp {
  to { transform: scaleX(0); }
}

/* Loading morph button + skeleton + badge bump */
[data-atrium-site="true"] .ldb .spn {
  display: none;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 2.5px solid rgba(255,255,255,.35);
  border-top-color: #FFFFFF;
  animation: atr-spn .8s linear infinite;
}
@keyframes atr-spn {
  to { transform: rotate(360deg); }
}
[data-atrium-site="true"] .ldb .cks {
  display: none;
  stroke-dashoffset: 0;
}
[data-atrium-site="true"] .ldb.is-l .spn {
  display: block;
}
[data-atrium-site="true"] .ldb.is-l .t,
[data-atrium-site="true"] .ldb.is-d .t {
  display: none;
}
[data-atrium-site="true"] .ldb.is-d .cks {
  display: block;
  animation: atr-dr2 .4s var(--out);
}
@keyframes atr-dr2 {
  from { stroke-dashoffset: 24; }
}
[data-atrium-site="true"] .skl i {
  display: block;
  height: 14px;
  border-radius: 7px;
  background: linear-gradient(90deg, var(--mod-line, #EFE8E1) 25%, var(--mod-card-bg, #FFFFFF) 50%, var(--mod-line, #EFE8E1) 75%) 0 0/200% 100%;
  animation: atr-shm 1.4s linear infinite;
}
@keyframes atr-shm {
  to { background-position: -200% 0; }
}
[data-atrium-site="true"] .bump {
  animation: atr-bmp .36s var(--pop);
}
@keyframes atr-bmp {
  50% { transform: scale(1.35); }
}

/* Reduced motion mode */
[data-atrium-site="true"].rm *,
[data-atrium-site="true"].rm *:after,
[data-atrium-site="true"].rm svg,
[data-atrium-site="true"].rm svg *,
[data-atrium-site="true"].rm .ib:hover svg {
  animation: none !important;
  animation-duration: .01ms !important;
  transition: none !important;
  transition-duration: .01ms !important;
  transform: none !important;
}
[data-atrium-site="true"].rm .rv {
  opacity: 1 !important;
  transform: none !important;
}
@media (prefers-reduced-motion: reduce) {
  [data-atrium-site="true"] *,
  [data-atrium-site="true"] *:after,
  [data-atrium-site="true"] svg,
  [data-atrium-site="true"] svg *,
  [data-atrium-site="true"] .ib:hover svg {
    animation: none !important;
    animation-duration: .01ms !important;
    transition: none !important;
    transition-duration: .01ms !important;
  }
  [data-atrium-site="true"] .rv {
    opacity: 1 !important;
    transform: none !important;
  }
}

/* Scoped overlays & toasts inside Studio Preview frame so contain:layout never traps or clips them */
[data-preview-overlay-root="true"] {
  position: absolute;
  inset: 0;
  z-index: 80;
  pointer-events: none;
  overflow: hidden;
}
[data-preview-overlay-root="true"] .ov {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow-y: auto;
}
[data-preview-overlay-root="true"] .ov.open {
  pointer-events: auto;
}
[data-preview-overlay-root="true"] .md2.dr {
  position: absolute;
  width: min(360px, 92%);
}
[data-preview-overlay-root="true"] .md2.lbx {
  width: min(640px, 96%);
  height: min(440px, 90%);
}
[data-preview-overlay-root="true"] .md2.dtl {
  width: min(720px, 94%);
  max-height: min(640px, 92%);
}
[data-preview-overlay-root="true"] .tsts {
  position: absolute;
  right: 14px;
  bottom: 14px;
}
[data-preview-overlay-root="true"][dir="rtl"] .tsts {
  right: auto;
  left: 14px;
}

/* Storefront container-query responsive layout system (works identically in narrow Studio Preview & live viewports) */
[data-atrium-site="true"] .atr-pad {
  max-width: 1440px;
  margin-inline: auto;
  width: 100%;
  padding: 36px 16px;
}
[data-atrium-site="true"] .atr-pad.compact {
  padding: 26px 16px;
}
[data-atrium-site="true"] .atr-hero-pad {
  max-width: 1440px;
  margin-inline: auto;
  width: 100%;
  padding: 28px 16px 36px;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 28px;
  align-items: center;
}
[data-atrium-site="true"] .atr-hero-stage-wrap {
  display: flex;
  justify-content: center;
}
[data-atrium-site="true"] .atr-fcta-pad {
  max-width: 1440px;
  margin-inline: auto;
  width: 100%;
  padding: 52px 16px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 20px;
}
[data-atrium-site="true"] .atr-footer-pad {
  max-width: 1440px;
  margin-inline: auto;
  width: 100%;
  padding: 40px 16px 28px;
}
[data-atrium-site="true"] .atr-cq-g2,
[data-atrium-site="true"] .atr-cq-g3,
[data-atrium-site="true"] .atr-cq-g4,
[data-atrium-site="true"] .atr-cq-steps,
[data-atrium-site="true"] .atr-cq-split1,
[data-atrium-site="true"] .atr-cq-form,
[data-atrium-site="true"] .atr-cq-visit,
[data-atrium-site="true"] .atr-cq-gal,
[data-atrium-site="true"] .atr-cq-footer {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 20px;
}
[data-atrium-site="true"] .atr-hero-pad > *,
[data-atrium-site="true"] .atr-cq-g2 > *,
[data-atrium-site="true"] .atr-cq-g3 > *,
[data-atrium-site="true"] .atr-cq-g4 > *,
[data-atrium-site="true"] .atr-cq-steps > *,
[data-atrium-site="true"] .atr-cq-split1 > *,
[data-atrium-site="true"] .atr-cq-form > *,
[data-atrium-site="true"] .atr-cq-visit > *,
[data-atrium-site="true"] .atr-cq-gal > *,
[data-atrium-site="true"] .atr-cq-footer > * {
  min-width: 0;
}
[data-atrium-site="true"] .atr-cq-gal {
  gap: 16px;
}
[data-atrium-site="true"] .atr-cq-gal-lead,
[data-atrium-site="true"] .atr-cq-gal-cell,
[data-atrium-site="true"] .atr-cq-gal-tri {
  overflow: hidden;
  border-radius: 12px;
  position: relative;
}
[data-atrium-site="true"] .atr-cq-gal-lead {
  height: 240px;
}
[data-atrium-site="true"] .atr-cq-gal-cell,
[data-atrium-site="true"] .atr-cq-gal-tri {
  height: 190px;
}
[data-atrium-site="true"] .atr-cq-toolbar {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
[data-atrium-site="true"] .atr-cq-search {
  width: 100%;
}
[data-atrium-site="true"] .atr-cq-row {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 10px;
}
[data-atrium-site="true"] .atr-cq-stack {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 14px;
}
[data-atrium-site="true"] .atr-sh-desk-nav,
[data-atrium-site="true"] .atr-hdr-cta-desk {
  display: none;
}
[data-atrium-site="true"] .atr-mob-menu-btn {
  display: inline-flex;
}

/* Tablet container (>= 640px): 2-column grids so cards never crush at 768px */
@container storefront (min-width: 640px) {
  [data-atrium-site="true"] h1.atr-hero-title {
    font-size: 52px;
    line-height: 0.98;
  }
  [data-atrium-site="true"] h2.atr-sec-title {
    font-size: 36px;
  }
  [data-atrium-site="true"] .sh2 {
    height: 72px;
    padding: 0 24px;
  }
  [data-atrium-site="true"] .atr-pad {
    padding: 48px 28px;
  }
  [data-atrium-site="true"] .atr-pad.compact {
    padding: 32px 28px;
  }
  [data-atrium-site="true"] .atr-hero-pad {
    padding: 36px 28px 44px;
    gap: 32px;
  }
  [data-atrium-site="true"] .atr-fcta-pad {
    padding: 56px 28px;
  }
  [data-atrium-site="true"] .atr-footer-pad {
    padding: 48px 28px 32px;
  }
  [data-atrium-site="true"] .atr-hdr-cta-desk {
    display: inline-flex;
  }
  [data-atrium-site="true"] .atr-cq-g2,
  [data-atrium-site="true"] .atr-cq-g3,
  [data-atrium-site="true"] .atr-cq-g4,
  [data-atrium-site="true"] .atr-cq-steps {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  [data-atrium-site="true"] .atr-cq-gal {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  [data-atrium-site="true"] .atr-cq-gal-lead {
    grid-column: span 2 / span 2;
    height: 280px;
  }
  [data-atrium-site="true"] .atr-cq-gal-cell,
  [data-atrium-site="true"] .atr-cq-gal-tri {
    height: 200px;
  }
  [data-atrium-site="true"] .atr-cq-search {
    width: 16rem;
  }
  [data-atrium-site="true"] .atr-cq-row {
    flex-direction: row;
    align-items: center;
  }
  [data-atrium-site="true"] .atr-cq-stack {
    flex-direction: row;
    align-items: center;
  }
}

/* Desktop container (>= 1024px): full editorial grid */
@container storefront (min-width: 1024px) {
  [data-atrium-site="true"] h1.atr-hero-title {
    font-size: 68px;
    line-height: 0.95;
  }
  [data-atrium-site="true"] h2.atr-sec-title {
    font-size: 42px;
    line-height: 1;
  }
  [data-atrium-site="true"] .sh2 {
    height: 76px;
    padding: 0 clamp(28px, 4.44cqi, 64px);
  }
  [data-atrium-site="true"] .atr-sh-desk-nav {
    display: flex;
    align-items: center;
  }
  [data-atrium-site="true"] .atr-mob-menu-btn,
  [data-atrium-site="true"] .atr-hdr-mob-drawer {
    display: none !important;
  }
  [data-atrium-site="true"] .atr-pad {
    padding: 56px clamp(32px, 4.44cqi, 64px);
  }
  [data-atrium-site="true"] .atr-pad.compact {
    padding: 36px clamp(32px, 4.44cqi, 64px);
  }
  [data-atrium-site="true"] .atr-hero-pad {
    min-height: 580px;
    padding: 44px clamp(32px, 4.44cqi, 64px);
    grid-template-columns: repeat(12, minmax(0, 1fr));
    gap: 40px;
  }
  [data-atrium-site="true"] .atr-hero-pad > :first-child {
    grid-column: span 6 / span 6;
  }
  [data-atrium-site="true"] .atr-hero-pad > :last-child {
    grid-column: span 6 / span 6;
    justify-content: flex-end;
  }
  [data-atrium-site="true"] .atr-fcta-pad {
    padding: 64px clamp(32px, 4.44cqi, 64px);
  }
  [data-atrium-site="true"] .atr-footer-pad {
    padding: 52px clamp(32px, 4.44cqi, 64px) 32px;
  }
  [data-atrium-site="true"] .atr-cq-g3 {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  [data-atrium-site="true"] .atr-cq-g4,
  [data-atrium-site="true"] .atr-cq-steps {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
  [data-atrium-site="true"] .atr-cq-split1 {
    grid-template-columns: repeat(12, minmax(0, 1fr));
    gap: 24px;
    align-items: center;
  }
  [data-atrium-site="true"] .atr-cq-split1 > :first-child {
    grid-column: span 5 / span 5;
  }
  [data-atrium-site="true"] .atr-cq-split1 > :last-child {
    grid-column: span 7 / span 7;
  }
  [data-atrium-site="true"] .atr-cq-form {
    grid-template-columns: repeat(12, minmax(0, 1fr));
    gap: 32px;
    align-items: start;
  }
  [data-atrium-site="true"] .atr-cq-form > :first-child {
    grid-column: span 8 / span 8;
  }
  [data-atrium-site="true"] .atr-cq-form > :last-child {
    grid-column: span 4 / span 4;
  }
  [data-atrium-site="true"] .atr-cq-visit {
    grid-template-columns: repeat(12, minmax(0, 1fr));
    gap: 24px;
    align-items: start;
  }
  [data-atrium-site="true"] .atr-cq-visit > :first-child {
    grid-column: span 5 / span 5;
  }
  [data-atrium-site="true"] .atr-cq-visit > :last-child {
    grid-column: span 7 / span 7;
  }
  [data-atrium-site="true"] .atr-cq-gal {
    grid-template-columns: repeat(12, minmax(0, 1fr));
    grid-auto-rows: 190px;
  }
  [data-atrium-site="true"] .atr-cq-gal-lead {
    grid-column: span 6 / span 6;
    grid-row: span 2 / span 2;
    height: 100%;
    min-height: 396px;
  }
  [data-atrium-site="true"] .atr-cq-gal-cell {
    grid-column: span 3 / span 3;
    height: 100%;
    min-height: 190px;
  }
  [data-atrium-site="true"] .atr-cq-gal-tri {
    grid-column: span 4 / span 4;
    height: 220px;
  }
  [data-atrium-site="true"] .atr-cq-footer {
    grid-template-columns: repeat(12, minmax(0, 1fr));
    gap: 36px;
  }
  [data-atrium-site="true"] .atr-cq-footer > :nth-child(1) {
    grid-column: span 4 / span 4;
  }
  [data-atrium-site="true"] .atr-cq-footer > :nth-child(2) {
    grid-column: span 2 / span 2;
  }
  [data-atrium-site="true"] .atr-cq-footer > :nth-child(3) {
    grid-column: span 3 / span 3;
  }
  [data-atrium-site="true"] .atr-cq-footer > :nth-child(4) {
    grid-column: span 3 / span 3;
  }
  [data-atrium-site="true"] .atr-cq-toolbar {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
  }
}
`;
