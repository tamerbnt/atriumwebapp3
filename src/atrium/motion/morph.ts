import { Spring } from './spring';
import { Body, wake, unschedule } from './loop';
import { motion } from './env';
import { f } from './liquid';
import { resolveMorphSuccessLabel } from './morphLabels';

export type MorphPhase = 'idle' | 'busy' | 'done' | 'confirmed' | 'error';

export const MIN_SYNC_SPIN_MS = 190;
export const CHECKMARK_CLOSE_DELAY_MS = 210;
export const CHECKMARK_RESTORE_DELAY_MS = 320;
export const CONFIRMED_CLOSE_DELAY_MS = 240;
export const CONFIRMED_RESTORE_DELAY_MS = 600;
export const ERROR_FLASH_MS = 340;
export const CHECK_PATH_LEN = 22;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export interface MorphCallbacks {
  onDoneHoldComplete?: () => void;
  onPhaseChange?: (phase: MorphPhase) => void;
}

/**
 * 60–120 FPS compositor-only spring morph controller for modal action buttons.
 *
 * Phases:
 *  - idle:      normal button geometry (zero active frame cost, sleeps in Loop)
 *  - busy:      fluid spring clip-path shrink to centered circle + spinning arc (min 190ms)
 *  - done:      crossfade into crisp stroked green checkmark + pop
 *  - confirmed: smoothly expands back out on green bg revealing contextual label ("Created", "Confirmed", "Checked", etc.)
 *  - error:     immediate label restore + exaggerated underdamped horizontal spring shake
 *
 * Strictly compositor-only in `render()`: `clip-path`, `transform: translate3d(...) rotate(...) scale3d(...)`,
 * `opacity`, and `stroke-dashoffset`. Zero DOM reads per frame, zero React re-renders per frame.
 */
export class MorphBody implements Body {
  phase: MorphPhase = 'idle';
  private pendingOutcome: 'none' | 'success' | 'error' = 'none';
  private phaseMs = 0;
  private minSpinMs = MIN_SYNC_SPIN_MS;
  private doneHoldMs = CHECKMARK_RESTORE_DELAY_MS;
  private confirmedHoldMs = CONFIRMED_RESTORE_DELAY_MS;
  private doneHoldFired = false;
  private holdCheckmarkForClose = false;
  private spinAngle = 0;
  private measured = false;
  private hasExplicitSuccessLabel = false;
  private resolvedConfirmLabel = '';

  // Cached initial geometry (read once outside render loop)
  w0 = 120;
  h0 = 36;
  baseRadius = 12;

  // Springs driving all motion
  shrink = new Spring(0, 460, 0.72);
  scale = new Spring(1, 520, 0.56);
  shake = new Spring(0, 1450, 0.2);
  spinVis = new Spring(0, 420, 0.88);
  checkVis = new Spring(0, 460, 0.7);
  checkDraw = new Spring(0, 340, 0.76);
  confirmVis = new Spring(0, 380, 0.82);
  doneBg = new Spring(0, 360, 0.85);
  errBg = new Spring(0, 360, 0.84);

  private springs = [
    this.shrink,
    this.scale,
    this.shake,
    this.spinVis,
    this.checkVis,
    this.checkDraw,
    this.confirmVis,
    this.doneBg,
    this.errBg,
  ];

  private callbacks: MorphCallbacks = {};
  private txEl: HTMLElement | null = null;
  private overlayEl: HTMLElement | null = null;
  private spinEl: HTMLElement | null = null;
  private checkEl: HTMLElement | null = null;
  private checkPathEl: SVGPathElement | null = null;
  private doneTxEl: HTMLElement | null = null;
  private doneLabelEl: HTMLElement | null = null;
  private bgEl: HTMLElement | null = null;
  private ringEl: HTMLElement | null = null;

  private lastClip = '';
  private lastTf = '';
  private lastSpinTf = '';
  private lastTxOp = '';
  private lastTxTf = '';
  private lastOverlayOp = '';
  private lastSpinOp = '';
  private lastCheckOp = '';
  private lastCheckTf = '';
  private lastCheckDash = '';
  private lastDoneTxOp = '';
  private lastDoneTxTf = '';
  private lastBgOp = '';
  private lastBgColor = '';
  private lastRingOp = '';
  private shakeDir = 1;
  private externalHold = false;

  constructor(readonly el: HTMLElement) {
    this.bindParts();
  }

  setCallbacks(callbacks: MorphCallbacks): void {
    this.callbacks = callbacks;
  }

  setExplicitSuccessLabel(hasExplicit: boolean): void {
    this.hasExplicitSuccessLabel = hasExplicit;
  }

  bindParts(): void {
    this.txEl = this.el.querySelector<HTMLElement>('[data-atr-morph-tx]');
    this.overlayEl = this.el.querySelector<HTMLElement>('[data-atr-morph-overlay]');
    this.spinEl = this.el.querySelector<HTMLElement>('[data-atr-morph-spin]');
    this.checkEl = this.el.querySelector<HTMLElement>('[data-atr-morph-check]');
    this.checkPathEl = this.el.querySelector<SVGPathElement>('[data-atr-morph-check-path]');
    this.doneTxEl = this.el.querySelector<HTMLElement>('[data-atr-morph-done-tx]');
    this.doneLabelEl = this.el.querySelector<HTMLElement>('[data-atr-morph-done-label]');
    this.bgEl = this.el.querySelector<HTMLElement>('[data-atr-morph-bg]');
    this.ringEl = this.el.querySelector<HTMLElement>('[data-atr-morph-ring]');
  }

  measure(): void {
    this.bindParts();
    const rect =
      typeof this.el.getBoundingClientRect === 'function' ? this.el.getBoundingClientRect() : null;
    const rawW = this.el.offsetWidth || (rect ? rect.width : 0) || 120;
    const rawH = this.el.offsetHeight || (rect ? rect.height : 0) || 36;
    this.w0 = Math.max(28, Math.round(rawW));
    this.h0 = Math.max(24, Math.round(rawH));

    let rad = 12;
    if (typeof window !== 'undefined' && typeof getComputedStyle === 'function') {
      const cs = getComputedStyle(this.el);
      const parsed = parseFloat(cs.borderTopLeftRadius || cs.borderRadius || '12');
      if (Number.isFinite(parsed) && parsed > 0) {
        rad = Math.min(parsed, this.h0 / 2);
      }
    }
    this.baseRadius = rad;
    this.measured = true;
  }

  /** Capture contextual confirmation verb once at click time (outside rAF). */
  private captureConfirmLabel(): void {
    if (!this.doneLabelEl) return;
    if (this.hasExplicitSuccessLabel) {
      this.resolvedConfirmLabel = (this.doneLabelEl.textContent || '').trim();
      return;
    }
    const sourceText =
      (this.txEl?.textContent || this.el.textContent || '').trim();
    const label = resolveMorphSuccessLabel(sourceText);
    this.resolvedConfirmLabel = label;
    if (this.doneLabelEl.textContent !== label) {
      this.doneLabelEl.textContent = label;
    }
  }

  /** Lock button box width during shrink so sibling modal buttons never reflow. */
  private lockDimensions(): void {
    if (!this.measured) this.measure();
    this.el.style.minWidth = `${this.w0}px`;
    this.el.setAttribute('data-atr-morph-active', 'true');
    this.el.setAttribute('data-atr-morph-phase', this.phase);
  }

  private clearActiveStyles(): void {
    this.el.removeAttribute('data-atr-morph-active');
    this.el.removeAttribute('data-atr-morph-phase');
    this.el.style.minWidth = '';
    if (this.lastClip !== '') {
      this.el.style.clipPath = '';
      this.lastClip = '';
    }
    if (this.lastTf !== '') {
      this.el.style.transform = '';
      this.lastTf = '';
    }
    if (this.txEl) {
      if (this.lastTxOp !== '') {
        this.txEl.style.opacity = '';
        this.lastTxOp = '';
      }
      if (this.lastTxTf !== '') {
        this.txEl.style.transform = '';
        this.lastTxTf = '';
      }
    }
    if (this.doneTxEl) {
      if (this.lastDoneTxOp !== '') {
        this.doneTxEl.style.opacity = '0';
        this.lastDoneTxOp = '0';
      }
      if (this.lastDoneTxTf !== '') {
        this.doneTxEl.style.transform = '';
        this.lastDoneTxTf = '';
      }
    }
    if (this.overlayEl && this.lastOverlayOp !== '') {
      this.overlayEl.style.opacity = '';
      this.lastOverlayOp = '';
    }
    if (this.bgEl) {
      this.bgEl.style.opacity = '0';
      this.lastBgOp = '0';
    }
    if (this.ringEl) {
      this.ringEl.style.opacity = '0';
      this.lastRingOp = '0';
    }
  }

  getConfirmedLabel(): string {
    return this.resolvedConfirmLabel;
  }

  startBusy(opts?: { minSpinMs?: number; externalHold?: boolean }): void {
    if (!this.measured || this.phase === 'idle') {
      this.measure();
    }
    this.captureConfirmLabel();
    this.minSpinMs = opts?.minSpinMs ?? MIN_SYNC_SPIN_MS;
    this.externalHold = Boolean(opts?.externalHold);
    this.pendingOutcome = 'none';
    this.holdCheckmarkForClose = false;
    this.doneHoldFired = false;
    this.phaseMs = 0;
    this.phase = 'busy';
    this.callbacks.onPhaseChange?.('busy');

    if (motion.instant) {
      this.el.setAttribute('data-atr-morph-phase', 'busy');
      return;
    }

    this.lockDimensions();
    this.aim();
    this.scale.kick(-3.2);
    wake(this);
  }

  markSuccess(opts?: { closingModal?: boolean }): void {
    this.externalHold = false;
    if (opts?.closingModal) {
      this.holdCheckmarkForClose = true;
      this.doneHoldMs = CHECKMARK_CLOSE_DELAY_MS;
      this.confirmedHoldMs = CONFIRMED_CLOSE_DELAY_MS;
    } else if (!this.holdCheckmarkForClose) {
      this.doneHoldMs = CHECKMARK_RESTORE_DELAY_MS;
      this.confirmedHoldMs = CONFIRMED_RESTORE_DELAY_MS;
    }

    if (this.phase === 'error') return;

    if (motion.instant) {
      this.phase = 'confirmed';
      this.doneHoldFired = true;
      this.callbacks.onPhaseChange?.('done');
      this.callbacks.onPhaseChange?.('confirmed');
      this.callbacks.onDoneHoldComplete?.();
      this.resetImmediate();
      return;
    }

    if (this.phase === 'idle') {
      this.startBusy({ minSpinMs: MIN_SYNC_SPIN_MS });
    }

    this.pendingOutcome = 'success';
    if (this.phase === 'busy' && this.phaseMs >= this.minSpinMs) {
      this.enterDone();
    } else {
      wake(this);
    }
  }

  notifyClosing(): void {
    this.holdCheckmarkForClose = true;
    this.doneHoldMs = CHECKMARK_CLOSE_DELAY_MS;
    this.confirmedHoldMs = CONFIRMED_CLOSE_DELAY_MS;
    if (this.phase === 'busy' && this.pendingOutcome === 'none') {
      this.pendingOutcome = 'success';
      if (motion.instant) {
        this.markSuccess({ closingModal: true });
      }
    }
  }

  setExternalHold(hold: boolean): void {
    this.externalHold = hold;
  }

  isExternallyHeld(): boolean {
    return this.externalHold;
  }

  releaseExternalHold(opts?: { closingModal?: boolean }): void {
    this.externalHold = false;
    if (this.phase === 'busy') {
      this.markSuccess(opts);
    }
  }

  private enterDone(): void {
    this.phase = 'done';
    this.phaseMs = 0;
    this.doneHoldFired = false;
    this.pendingOutcome = 'none';
    this.el.setAttribute('data-atr-morph-phase', 'done');
    this.callbacks.onPhaseChange?.('done');
    this.aim();
    this.scale.kick(6.4);
    wake(this);
  }

  private enterConfirmed(): void {
    this.phase = 'confirmed';
    this.phaseMs = 0;
    this.doneHoldFired = false;
    this.el.setAttribute('data-atr-morph-phase', 'confirmed');
    this.callbacks.onPhaseChange?.('confirmed');

    // Ensure button fits the confirmation text comfortably with zero per-frame layout reads
    if (this.doneTxEl && typeof this.doneTxEl.scrollWidth === 'number') {
      const needed = Math.ceil(this.doneTxEl.scrollWidth + 28);
      if (needed > this.w0) {
        this.w0 = needed;
        this.el.style.minWidth = `${needed}px`;
      }
    }

    this.aim();
    this.scale.kick(1.8);
    wake(this);
  }

  triggerError(): void {
    if (!this.measured || this.phase === 'idle') {
      this.measure();
    }
    this.externalHold = false;
    this.pendingOutcome = 'none';
    this.holdCheckmarkForClose = false;
    this.doneHoldFired = false;
    this.phase = 'error';
    this.phaseMs = 0;
    this.callbacks.onPhaseChange?.('error');

    if (motion.instant) {
      this.resetImmediate();
      return;
    }

    this.lockDimensions();
    this.aim();
    this.shakeDir = this.shakeDir * -1;
    if (!motion.reduced) {
      this.shake.v = this.shakeDir * 470;
      this.scale.kick(3.4);
    }
    wake(this);
  }

  resetImmediate(): void {
    this.phase = 'idle';
    this.pendingOutcome = 'none';
    this.externalHold = false;
    this.holdCheckmarkForClose = false;
    this.doneHoldFired = false;
    this.phaseMs = 0;
    this.spinAngle = 0;
    this.aim();
    this.snap();
    this.render();
    this.clearActiveStyles();
    unschedule(this);
    this.callbacks.onPhaseChange?.('idle');
  }

  private aim(): void {
    if (this.phase === 'busy') {
      this.shrink.t = motion.reduced ? 0.35 : 1;
      this.scale.t = 1;
      this.shake.t = 0;
      this.spinVis.t = 1;
      this.checkVis.t = 0;
      this.checkDraw.t = 0;
      this.confirmVis.t = 0;
      this.doneBg.t = 0;
      this.errBg.t = 0;
    } else if (this.phase === 'done') {
      this.shrink.t = motion.reduced ? 0.35 : 1;
      this.scale.t = 1;
      this.shake.t = 0;
      this.spinVis.t = 0;
      this.checkVis.t = 1;
      this.checkDraw.t = 1;
      this.confirmVis.t = 0;
      this.doneBg.t = 1;
      this.errBg.t = 0;
    } else if (this.phase === 'confirmed') {
      // Expand smoothly back out to full label shape while keeping vibrant green success bg
      this.shrink.t = 0;
      this.scale.t = 1;
      this.shake.t = 0;
      this.spinVis.t = 0;
      this.checkVis.t = 0;
      this.checkDraw.t = 1;
      this.confirmVis.t = 1;
      this.doneBg.t = 1;
      this.errBg.t = 0;
    } else if (this.phase === 'error') {
      this.shrink.t = 0;
      this.scale.t = 1;
      this.shake.t = 0;
      this.spinVis.t = 0;
      this.checkVis.t = 0;
      this.checkDraw.t = 0;
      this.confirmVis.t = 0;
      this.doneBg.t = 0;
      this.errBg.t = this.phaseMs < ERROR_FLASH_MS ? 1 : 0;
    } else {
      this.shrink.t = 0;
      this.scale.t = 1;
      this.shake.t = 0;
      this.spinVis.t = 0;
      this.checkVis.t = 0;
      this.checkDraw.t = 0;
      this.confirmVis.t = 0;
      this.doneBg.t = 0;
      this.errBg.t = 0;
    }
  }

  step(dt: number): void {
    this.phaseMs += dt * 1000;

    if (this.phase === 'busy') {
      if (!motion.reduced) {
        this.spinAngle = (this.spinAngle + dt * 540) % 360;
      }
      if (!this.externalHold && this.pendingOutcome === 'success' && this.phaseMs >= this.minSpinMs) {
        this.enterDone();
      } else if (this.pendingOutcome === 'error') {
        this.triggerError();
      }
    } else if (this.phase === 'done') {
      if (this.phaseMs >= this.doneHoldMs) {
        this.enterConfirmed();
      }
    } else if (this.phase === 'confirmed') {
      if (!this.doneHoldFired && this.phaseMs >= this.confirmedHoldMs) {
        this.doneHoldFired = true;
        this.callbacks.onDoneHoldComplete?.();
        if (!this.holdCheckmarkForClose) {
          // Modal stayed open: smoothly fade back into original label & tone!
          this.phase = 'idle';
          this.phaseMs = 0;
          this.el.setAttribute('data-atr-morph-phase', 'idle');
          this.callbacks.onPhaseChange?.('idle');
        }
      }
    } else if (this.phase === 'error') {
      if (this.phaseMs >= ERROR_FLASH_MS && this.errBg.t !== 0) {
        this.errBg.t = 0;
      }
      if (
        this.phaseMs >= ERROR_FLASH_MS &&
        this.shake.calm(0.15, 1.2) &&
        this.shrink.calm() &&
        this.errBg.calm()
      ) {
        this.phase = 'idle';
        this.el.setAttribute('data-atr-morph-phase', 'idle');
        this.callbacks.onPhaseChange?.('idle');
      }
    }

    this.aim();
    for (let i = 0; i < this.springs.length; i++) {
      this.springs[i].step(dt);
    }
  }

  render(): void {
    if (motion.instant) return;

    const sh = clamp(this.shrink.x, 0, 1.06);
    const shUnit = clamp(sh, 0, 1);
    const cfVis = clamp(this.confirmVis.x, 0, 1);

    // 1. Compositor-only shrink clip-path (never animates width/padding, zero reflow)
    if (sh > 0.004 && !motion.reduced) {
      const targetInsetX = Math.max(0, (this.w0 - this.h0) / 2);
      const insetX = Math.max(0, targetInsetX * sh);
      const rad = lerp(this.baseRadius, this.h0 / 2, shUnit);
      const clip = `inset(0px ${f(insetX)}px 0px ${f(insetX)}px round ${f(rad)}px)`;
      if (clip !== this.lastClip) {
        this.el.style.clipPath = clip;
        this.lastClip = clip;
      }
    } else if (this.lastClip !== '') {
      this.el.style.clipPath = '';
      this.lastClip = '';
    }

    // 2. Compositor-only transform: exaggerated shake translate + tilt + pop scale
    const tx = this.shake.x;
    const rot = tx * 0.16;
    const sc = clamp(this.scale.x, 0.85, 1.18);
    if (Math.abs(tx) > 0.02 || Math.abs(rot) > 0.02 || Math.abs(sc - 1) > 0.002) {
      const tf = `translate3d(${f(tx)}px,0,0) rotate(${f(rot)}deg) scale3d(${f(sc)},${f(sc)},1)`;
      if (tf !== this.lastTf) {
        this.el.style.transform = tf;
        this.lastTf = tf;
      }
    } else if (this.lastTf !== '') {
      this.el.style.transform = '';
      this.lastTf = '';
    }

    // 3. Crossfade original label text out during busy, done, and confirmed phases
    const spVis = clamp(this.spinVis.x, 0, 1);
    const ckVis = clamp(this.checkVis.x, 0, 1);
    const dnOp = clamp(this.doneBg.x, 0, 1);
    const erOp = clamp(this.errBg.x, 0, 1);

    if (this.txEl) {
      const overlayStrength = Math.max(spVis, ckVis, cfVis, dnOp * 0.9);
      const labelFade = motion.reduced
        ? clamp(1 - overlayStrength * 1.35, 0, 1)
        : clamp(1 - Math.max(shUnit * 2.2, cfVis * 1.8, dnOp > 0.25 && this.phase === 'confirmed' ? 1 : 0), 0, 1);
      const opStr = labelFade >= 0.995 ? '' : f(labelFade);
      if (opStr !== this.lastTxOp) {
        this.txEl.style.opacity = opStr;
        this.lastTxOp = opStr;
      }
      if (!motion.reduced) {
        const textScale = lerp(1, 0.86, clamp(Math.max(shUnit * 1.4, cfVis), 0, 1));
        const txTf = textScale >= 0.995 ? '' : `scale3d(${f(textScale)},${f(textScale)},1)`;
        if (txTf !== this.lastTxTf) {
          this.txEl.style.transform = txTf;
          this.lastTxTf = txTf;
        }
      }
    }

    // 4. Overlay visibility & icon/confirmation springs
    if (this.overlayEl) {
      const ovOp = Math.max(spVis, ckVis, cfVis, dnOp, erOp) > 0.01 ? '1' : '0';
      if (ovOp !== this.lastOverlayOp) {
        this.overlayEl.style.opacity = ovOp;
        this.lastOverlayOp = ovOp;
      }
    }

    if (this.bgEl) {
      const isErr = erOp > dnOp && erOp > 0.01;
      const bgOp = isErr ? f(erOp * 0.92) : dnOp > 0.01 ? f(dnOp) : '0';
      const bgColor = isErr ? 'var(--atr-danger, #dc2626)' : 'var(--atr-ok, #096b40)';
      if (bgColor !== this.lastBgColor) {
        this.bgEl.style.backgroundColor = bgColor;
        this.lastBgColor = bgColor;
      }
      if (bgOp !== this.lastBgOp) {
        this.bgEl.style.opacity = bgOp;
        this.lastBgOp = bgOp;
      }
    }

    if (this.ringEl) {
      const ringStrength = clamp(shUnit * (1 - dnOp * 0.7), 0, 1);
      const ringOp = ringStrength > 0.02 ? f(ringStrength) : '0';
      if (ringOp !== this.lastRingOp) {
        this.ringEl.style.opacity = ringOp;
        this.lastRingOp = ringOp;
      }
    }

    if (this.spinEl) {
      const spStr = spVis > 0.01 ? f(spVis) : '0';
      if (spStr !== this.lastSpinOp) {
        this.spinEl.style.opacity = spStr;
        this.lastSpinOp = spStr;
      }
      const spScale = lerp(0.55, 1, spVis);
      const spTf = `rotate(${f(this.spinAngle)}deg) scale3d(${f(spScale)},${f(spScale)},1)`;
      if (spTf !== this.lastSpinTf) {
        this.spinEl.style.transform = spTf;
        this.lastSpinTf = spTf;
      }
    }

    if (this.checkEl) {
      const ckStr = ckVis > 0.01 ? f(ckVis) : '0';
      if (ckStr !== this.lastCheckOp) {
        this.checkEl.style.opacity = ckStr;
        this.lastCheckOp = ckStr;
      }
      const ckScale = lerp(0.5, 1, clamp(this.checkVis.x, 0, 1.25));
      const ckTf = `scale3d(${f(ckScale)},${f(ckScale)},1)`;
      if (ckTf !== this.lastCheckTf) {
        this.checkEl.style.transform = ckTf;
        this.lastCheckTf = ckTf;
      }
    }

    if (this.checkPathEl) {
      const draw = clamp(this.checkDraw.x, 0, 1);
      const dashOffset = f(CHECK_PATH_LEN * (1 - draw));
      if (dashOffset !== this.lastCheckDash) {
        this.checkPathEl.style.strokeDashoffset = dashOffset;
        this.lastCheckDash = dashOffset;
      }
    }

    // 5. Confirmation label ("Created", "Confirmed", "Checked", etc.) revealed as button expands back
    if (this.doneTxEl) {
      const cfStr = cfVis > 0.01 ? f(cfVis) : '0';
      if (cfStr !== this.lastDoneTxOp) {
        this.doneTxEl.style.opacity = cfStr;
        this.lastDoneTxOp = cfStr;
      }
      const cfScale = motion.reduced ? 1 : lerp(0.88, 1, clamp(this.confirmVis.x, 0, 1.1));
      const cfTf = `scale3d(${f(cfScale)},${f(cfScale)},1)`;
      if (cfTf !== this.lastDoneTxTf) {
        this.doneTxEl.style.transform = cfTf;
        this.lastDoneTxTf = cfTf;
      }
    }
  }

  settled(): boolean {
    if (
      this.phase === 'busy' ||
      this.phase === 'done' ||
      this.phase === 'confirmed' ||
      this.phase === 'error'
    ) {
      return false;
    }
    return (
      this.shrink.calm() &&
      this.scale.calm() &&
      this.shake.calm(0.08, 0.8) &&
      this.spinVis.calm() &&
      this.checkVis.calm() &&
      this.checkDraw.calm() &&
      this.confirmVis.calm() &&
      this.doneBg.calm() &&
      this.errBg.calm()
    );
  }

  snap(): void {
    this.aim();
    for (let i = 0; i < this.springs.length; i++) {
      this.springs[i].snap();
    }
  }

  onWake(): void {
    this.el.style.willChange = 'transform, clip-path';
  }

  onSleep(): void {
    this.el.style.willChange = '';
    if (this.phase === 'idle') {
      this.clearActiveStyles();
    }
  }

  isVisible(): boolean {
    return this.el.isConnected;
  }
}

const morphBodies = new WeakMap<HTMLElement, MorphBody>();

export function getMorphBody(el: HTMLElement): MorphBody {
  let body = morphBodies.get(el);
  if (!body) {
    body = new MorphBody(el);
    morphBodies.set(el, body);
  }
  return body;
}
