import { Spring, ZETA } from '../../motion/spring';
import { Body, wake, unschedule } from '../../motion/loop';
import { motion } from '../../motion/env';
import { f } from '../../motion/liquid';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

function readCssNum(cs: CSSStyleDeclaration | null, prop: string, fallback: number): number {
  if (!cs) return fallback;
  const raw = cs.getPropertyValue(prop).trim();
  if (!raw) return fallback;
  const n = parseFloat(raw);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Fluid Toggle Switch Body driven by Atrium's analytic Spring engine & Loop governor.
 *
 * Visual model:
 *  - Neutral recessed OFF track -> vibrant accent liquid fill (`fill` layer via GPU scale3d + opacity)
 *  - Contrasting drop knob (`knob` + `knobOn` cross-fade) riding across the track with ZETA = 1/PHI
 *    overshoot strictly within track margins so bounce is never clipped
 *  - Velocity-coupled droplet elongation (`scale3d`) and subtle track tilt kick on toggle
 *  - Zero layout reads inside step/render, dirty-checked style writes, and idle zero-CPU sleep
 */
export class ToggleBody implements Body {
  on: boolean;
  press = false;
  /** Pointer x position in tube heights (`0 .. wRatio`) while dragging, or `null`. */
  drag: number | null = null;
  H = 26.5;
  rtl = false;

  // Token-sourced layout & spring parameters (defaults match :root in tokens.css for SSR / tests)
  wRatio = 1.9;
  knobRatio = 0.72;
  knobR = 0.36;
  pad = 0.14;
  offCenter = 0.5;
  onCenter = 1.4;
  travel = 0.9;
  kLead = 560;
  kTrail = 440;
  kKnob = 480;
  tiltKick = 42;
  pressScale = 0.96;
  pressStretch = 0.05;
  squashGain = 0.016;
  squashMax = 0.22;
  dragThresholdPx = 6;

  /** Knob travel progress: 0 = OFF, 1 = ON */
  K: Spring;
  /** Accent liquid fill progress: 0 = OFF, 1 = ON */
  F: Spring;
  /** Track tilt kick in degrees */
  rot: Spring;
  /** Track press scale */
  sc: Spring;

  private lastTrackTf = '';
  private lastFillTf = '';
  private lastFillOp = '';
  private lastKnobTf = '';
  private lastKnobOnOp = '';

  constructor(
    readonly root: HTMLElement,
    readonly track: HTMLElement,
    readonly fill: HTMLElement,
    readonly knob: HTMLElement,
    readonly knobOn: HTMLElement,
    on: boolean,
  ) {
    this.on = on;
    const initial = on ? 1 : 0;
    this.K = new Spring(initial, this.kKnob, ZETA);
    this.F = new Spring(initial, on ? this.kLead : this.kTrail, ZETA);
    this.rot = new Spring(0, 160, 0.55);
    this.sc = new Spring(1, 380, ZETA);
    this.measure();
  }

  /** Read geometry and CSS tuning tokens. Never called per frame. */
  measure(): void {
    const measuredH = this.track.offsetHeight;
    if (measuredH > 0) this.H = measuredH;

    const cs = typeof getComputedStyle === 'function' ? getComputedStyle(this.root) : null;
    this.rtl = cs?.direction === 'rtl';

    this.wRatio = readCssNum(cs, '--sw-w-ratio', 1.9);
    this.knobRatio = clamp(readCssNum(cs, '--sw-knob-ratio', 0.72), 0.3, 0.92);
    this.knobR = this.knobRatio * 0.5;
    this.pad = (1 - this.knobRatio) * 0.5;
    this.offCenter = this.pad + this.knobR;
    this.onCenter = this.wRatio - this.pad - this.knobR;
    this.travel = Math.max(0.1, this.onCenter - this.offCenter);

    this.kLead = readCssNum(cs, '--sw-k-lead', 560);
    this.kTrail = readCssNum(cs, '--sw-k-trail', 440);
    this.kKnob = readCssNum(cs, '--sw-k-knob', 480);
    this.rot.k = readCssNum(cs, '--sw-k-tilt', 160);
    this.rot.z = readCssNum(cs, '--sw-z-tilt', 0.55);
    this.sc.k = readCssNum(cs, '--sw-k-scale', 380);
    this.tiltKick = readCssNum(cs, '--sw-tilt-kick', 42);
    this.pressScale = readCssNum(cs, '--sw-press-scale', 0.96);
    this.pressStretch = readCssNum(cs, '--sw-press-stretch', 0.05);
    this.squashGain = readCssNum(cs, '--sw-squash-gain', 0.016);
    this.squashMax = readCssNum(cs, '--sw-squash-max', 0.22);
    this.dragThresholdPx = readCssNum(cs, '--sw-drag-threshold-px', 6);
  }

  private aim(): void {
    if (this.drag !== null) {
      const startC = this.rtl ? this.onCenter : this.offCenter;
      const raw = this.rtl ? (startC - this.drag) / this.travel : (this.drag - startC) / this.travel;
      const p = clamp(raw, 0, 1);
      this.K.k = this.kLead;
      this.F.k = this.kLead;
      this.K.t = p;
      this.F.t = p;
    } else {
      const target = this.on ? 1 : 0;
      this.K.t = target;
      this.F.t = target;
    }
    this.sc.t = this.press ? this.pressScale : 1;
    this.rot.t = 0;
  }

  /** Change ON/OFF state with directional spring stiffness & subtle liquid tilt kick. */
  setOn(v: boolean): void {
    if (v === this.on) return;
    this.on = v;
    if (v) {
      // ON: accent liquid surges out quickly while the drop knob rides into an organic overshoot
      this.F.k = this.kLead;
      this.K.k = this.kKnob;
    } else {
      // OFF: accent liquid drains ahead of the returning knob so the neutral well clears cleanly
      this.F.k = this.kLead;
      this.K.k = this.kTrail;
    }
    const dir = (v ? 1 : -1) * (this.rtl ? -1 : 1);
    this.rot.kick(dir * this.tiltKick);
    wake(this);
  }

  step(dt: number): void {
    this.aim();
    this.K.step(dt);
    this.F.step(dt);
    this.rot.step(dt);
    this.sc.step(dt);
  }

  private clearInlineStyles(): void {
    if (this.lastTrackTf !== '') {
      this.track.style.transform = '';
      this.lastTrackTf = '';
    }
    if (this.lastFillTf !== '') {
      this.fill.style.transform = '';
      this.lastFillTf = '';
    }
    if (this.lastFillOp !== '') {
      this.fill.style.opacity = '';
      this.lastFillOp = '';
    }
    if (this.lastKnobTf !== '') {
      this.knob.style.transform = '';
      this.lastKnobTf = '';
    }
    if (this.lastKnobOnOp !== '') {
      this.knobOn.style.opacity = '';
      this.lastKnobOnOp = '';
    }
  }

  render(): void {
    if (motion.instant) {
      // Tier "off": yield cleanly to Toggle.module.css static rules
      this.clearInlineStyles();
      return;
    }

    const H = this.H;

    // 1. Track tilt & press scale (omit identity transform cleanly when at rest)
    const isTrackRest = Math.abs(this.rot.x) < 0.01 && Math.abs(this.sc.x - 1) < 0.002;
    const trackTf = isTrackRest
      ? ''
      : `translate3d(0,0,0) rotate(${f(this.rot.x)}deg) scale3d(${f(this.sc.x)},${f(this.sc.x)},1)`;
    if (trackTf !== this.lastTrackTf) {
      this.track.style.transform = trackTf;
      this.lastTrackTf = trackTf;
    }

    // 2. Accent liquid fill (pure GPU scale3d + opacity, zero clip-path repaint)
    const startFrac = (this.pad + this.knobRatio * 0.65) / this.wRatio;
    const fillScale = Math.max(0.01, startFrac + Math.max(0, this.F.x) * (1 - startFrac));
    const fillOp = f(clamp(this.F.x / 0.2, 0, 1));
    const fillTf = `translate3d(0,0,0) scale3d(${f(fillScale)},1,1)`;
    if (fillOp !== this.lastFillOp) {
      this.fill.style.opacity = fillOp;
      this.lastFillOp = fillOp;
    }
    if (fillTf !== this.lastFillTf) {
      this.fill.style.transform = fillTf;
      this.lastFillTf = fillTf;
    }

    // 3. Sliding drop knob (with velocity elongation + RTL-aware rest position + polarity crossfade)
    const startC = this.rtl ? this.onCenter : this.offCenter;
    const endC = this.rtl ? this.offCenter : this.onCenter;
    const center = startC + this.K.x * (endC - startC);
    const tx = (center - this.knobR) * H;

    const velStretch = this.drag === null ? clamp(Math.abs(this.K.v) * this.squashGain, 0, this.squashMax) : 0;
    const downStretch = this.press && this.drag === null ? this.pressStretch : 0;
    const sx = 1 + velStretch + downStretch;
    const sy = 1 / sx;
    const knobTf = `translate3d(${f(tx)}px,0,0) scale3d(${f(sx)},${f(sy)},1)`;
    if (knobTf !== this.lastKnobTf) {
      this.knob.style.transform = knobTf;
      this.lastKnobTf = knobTf;
    }

    const knobOnOp = f(clamp(this.K.x, 0, 1));
    if (knobOnOp !== this.lastKnobOnOp) {
      this.knobOn.style.opacity = knobOnOp;
      this.lastKnobOnOp = knobOnOp;
    }
  }

  settled(): boolean {
    return (
      this.K.calm(0.002, 0.015) &&
      this.F.calm(0.002, 0.015) &&
      this.rot.calm(0.02, 0.05) &&
      this.sc.calm(0.002, 0.015)
    );
  }

  snap(): void {
    this.aim();
    this.K.snap();
    this.F.snap();
    this.rot.snap();
    this.sc.snap();
  }

  onWake(): void {
    if (motion.instant) return;
    this.track.style.willChange = 'transform';
    this.fill.style.willChange = 'transform, opacity';
    this.knob.style.willChange = 'transform';
    this.knobOn.style.willChange = 'opacity';
  }

  onSleep(): void {
    this.track.style.willChange = '';
    this.fill.style.willChange = '';
    this.knob.style.willChange = '';
    this.knobOn.style.willChange = '';
    if (!motion.instant && this.lastTrackTf !== '' && Math.abs(this.rot.x) < 0.01 && Math.abs(this.sc.x - 1) < 0.002) {
      this.track.style.transform = '';
      this.lastTrackTf = '';
    }
  }

  isVisible(): boolean {
    return this.root.isConnected;
  }

  dispose(): void {
    this.onSleep();
    unschedule(this);
  }
}
