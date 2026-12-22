export const GUIDE_DT = 1 / 240;
export const GUIDE_ZETA_DEFAULT = 0.618;
export const GUIDE_MAX_FRAME_SEC = 0.05;
export const GUIDE_CALM_VEL_EPS = 0.02;
export const GUIDE_CALM_POS_EPS = 0.003;
export const GUIDE_TOAST_DURATION_MS = 2200;

export interface GuideSpring {
  x: number;
  v: number;
  t: number;
  k: number;
  /** null means dynamically uses global ZETA (unless reduced motion overrides to 1) */
  z: number | null;
}

export function createGuideSpring(initial: number, stiffness: number, fixedZ?: number): GuideSpring {
  return {
    x: initial,
    v: 0,
    t: initial,
    k: stiffness,
    z: fixedZ === undefined ? null : fixedZ,
  };
}

export function stepGuideSpring(
  s: GuideSpring,
  dt: number,
  options: { zeta?: number; km?: number; reducedMotion?: boolean } = {}
): void {
  const zetaBase = s.z === null ? (options.zeta ?? GUIDE_ZETA_DEFAULT) : s.z;
  const z = options.reducedMotion ? 1 : zetaBase;
  const k = s.k * (options.km ?? 1);
  s.v += (k * (s.t - s.x) - 2 * z * Math.sqrt(k) * s.v) * dt;
  s.x += s.v * dt;
}

export function isGuideSpringCalm(s: GuideSpring): boolean {
  return (
    Math.abs(s.v) < GUIDE_CALM_VEL_EPS &&
    Math.abs(s.t - s.x) < GUIDE_CALM_POS_EPS
  );
}

export function clampNum(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export interface GuideSpringBank {
  /** Spotlight left edge */
  L: GuideSpring;
  /** Spotlight top edge */
  T: GuideSpring;
  /** Spotlight right edge */
  R: GuideSpring;
  /** Spotlight bottom edge */
  B: GuideSpring;
  /** Modal card x */
  cx: GuideSpring;
  /** Modal card y */
  cy: GuideSpring;
  /** Modal card visibility/lift */
  cv: GuideSpring;
  /** Scrim opacity (critically damped, k=120) */
  scr: GuideSpring;
  /** Missions log panel (k=200) */
  lg: GuideSpring;
  /** Atrium progress mark (critically damped, k=90) */
  pg: GuideSpring;
  /** Toast spring (k=260) */
  ty: GuideSpring;
}

export function createGuideSpringBank(centerX = 720, centerY = 440): GuideSpringBank {
  return {
    L: createGuideSpring(centerX, 300, 1),
    T: createGuideSpring(centerY, 300, 1),
    R: createGuideSpring(centerX, 300, 1),
    B: createGuideSpring(centerY, 300, 1),
    cx: createGuideSpring(centerX, 160, 1),
    cy: createGuideSpring(centerY, 160, 1),
    cv: createGuideSpring(0, 260, 1),
    scr: createGuideSpring(0, 120, 1),
    lg: createGuideSpring(0, 200, 1),
    pg: createGuideSpring(0, 90, 1),
    ty: createGuideSpring(0, 260, 0.85),
  };
}

export function snapSpotlightEdges(
  bank: GuideSpringBank,
  target: { l: number; t: number; r: number; b: number }
): void {
  bank.L.x = bank.L.t = target.l;
  bank.T.x = bank.T.t = target.t;
  bank.R.x = bank.R.t = target.r;
  bank.B.x = bank.B.t = target.b;
  bank.L.v = 0;
  bank.T.v = 0;
  bank.R.v = 0;
  bank.B.v = 0;
}

export function snapCardPosition(bank: GuideSpringBank, x: number, y: number): void {
  bank.cx.x = bank.cx.t = x;
  bank.cy.x = bank.cy.t = y;
  bank.cx.v = 0;
  bank.cy.v = 0;
}

export function assignSpotlightEdgesWithAsymmetry(
  bank: GuideSpringBank,
  target: { l: number; t: number; r: number; b: number }
): void {
  const dx = (target.l + target.r) / 2 - (bank.L.t + bank.R.t) / 2;
  const dy = (target.t + target.b) / 2 - (bank.T.t + bank.B.t) / 2;

  bank.L.k = dx < 0 ? 420 : 200;
  bank.R.k = dx >= 0 ? 420 : 200;
  bank.T.k = dy < 0 ? 420 : 200;
  bank.B.k = dy >= 0 ? 420 : 200;

  bank.L.t = target.l;
  bank.R.t = target.r;
  bank.T.t = target.t;
  bank.B.t = target.b;
}

/**
 * Single rAF scheduler driving all guide springs via fixed 1/240s substeps.
 * Automatically sleeps when every spring satisfies `isGuideSpringCalm`.
 */
export class GuidePhysicsLoop {
  readonly bank: GuideSpringBank;
  private allSprings: GuideSpring[];
  private rafId = 0;
  private lastTs = 0;
  private accumulator = 0;
  private disposed = false;
  private km = 1;
  private reducedMotion = false;
  private readonly onDraw: (bank: GuideSpringBank) => void;

  constructor(
    onDraw: (bank: GuideSpringBank) => void,
    options?: { initialCenterX?: number; initialCenterY?: number; reducedMotion?: boolean }
  ) {
    this.bank = createGuideSpringBank(
      options?.initialCenterX ?? 720,
      options?.initialCenterY ?? 440
    );
    this.allSprings = [
      this.bank.L,
      this.bank.T,
      this.bank.R,
      this.bank.B,
      this.bank.cx,
      this.bank.cy,
      this.bank.cv,
      this.bank.scr,
      this.bank.lg,
      this.bank.pg,
      this.bank.ty,
    ];
    this.onDraw = onDraw;
    this.reducedMotion = Boolean(options?.reducedMotion);
  }

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  setSpeedMultiplier(km: number): void {
    this.km = km > 0 ? km : 1;
  }

  isRunning(): boolean {
    return this.rafId !== 0;
  }

  wake(): void {
    if (this.disposed) return;
    if (typeof requestAnimationFrame === 'undefined') {
      // Non-DOM test environment: advance deterministically if needed
      return;
    }
    if (!this.rafId) {
      this.lastTs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      this.accumulator = 0;
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  stepFixedSeconds(seconds: number): void {
    this.accumulator += Math.min(GUIDE_MAX_FRAME_SEC, Math.max(0, seconds));
    while (this.accumulator >= GUIDE_DT) {
      for (let i = 0; i < this.allSprings.length; i++) {
        stepGuideSpring(this.allSprings[i], GUIDE_DT, {
          km: this.km,
          reducedMotion: this.reducedMotion,
        });
      }
      this.accumulator -= GUIDE_DT;
    }
  }

  snapAll(): void {
    for (let i = 0; i < this.allSprings.length; i++) {
      this.allSprings[i].x = this.allSprings[i].t;
      this.allSprings[i].v = 0;
    }
    this.onDraw(this.bank);
  }

  private tick = (now: number): void => {
    if (this.disposed) {
      this.rafId = 0;
      return;
    }
    const rawDelta = Math.max(0, (now - this.lastTs) / 1000);
    this.lastTs = now;
    this.stepFixedSeconds(rawDelta);
    this.onDraw(this.bank);

    if (this.allSprings.every(isGuideSpringCalm)) {
      this.rafId = 0;
      return;
    }
    this.rafId = requestAnimationFrame(this.tick);
  };

  dispose(): void {
    this.disposed = true;
    if (this.rafId && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.rafId);
    }
    this.rafId = 0;
  }
}
