import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { getAppliedMotionTier } from '../../utils/motionCoordinator';
import {
  BRAND_COLORS,
  LOCKUP_METRICS,
  MARK_DIAMOND,
  MARK_PETALS,
  WORDMARK_LETTERS,
  WORDMARK_ORDER,
} from '../../atrium/components/Logo/atriumBrandData';
import { createAtriumIntroAudioEngine } from './atriumIntroAudio';

declare global {
  interface Window {
    AtriumIntro?: {
      play: () => void;
      skip: () => void;
      seek: (t: number) => void;
    };
    ready?: boolean;
  }
}

interface AtriumIntroOverlayProps {
  onComplete?: () => void;
  /** Called near the end of the color shift (or on Skip) to trigger the column curtain over the intro */
  onStartTransition?: () => void;
  forcePlay?: boolean;
}

const PETAL_VECTORS: ReadonlyArray<{
  dx: number;
  dy: number;
  radialDeg: number;
}> = [
  { dx: 1, dy: -1, radialDeg: -45 }, // top-right
  { dx: 1, dy: 1, radialDeg: 45 }, // bottom-right
  { dx: -1, dy: 1, radialDeg: 135 }, // bottom-left
  { dx: -1, dy: -1, radialDeg: -135 }, // top-left
];

const GLYPH_ANCHOR_X: Record<'a' | 't' | 'r' | 'i' | 'u' | 'm', number> = {
  a: 1106,
  t: 1496,
  r: 1779,
  i: 2023,
  u: 2336,
  m: 2929,
};

interface SunMote {
  baseX: number;
  baseY: number;
  vx: number;
  vy: number;
  radius: number;
  phase: number;
  warmth: number;
}

const MORNING_MOTES: readonly SunMote[] = (() => {
  let seed = 4207;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const motes: SunMote[] = [];
  for (let i = 0; i < 10; i++) {
    const along = (rnd() - 0.48) * 2100;
    const across = (rnd() - 0.5) * 950;
    motes.push({
      baseX: 1667 + along,
      baseY: 381.5 + across - along * 0.22,
      vx: (rnd() - 0.35) * 42,
      vy: -26 - rnd() * 34,
      radius: 10 + rnd() * 14,
      phase: rnd() * Math.PI * 2,
      warmth: rnd(),
    });
  }
  return motes;
})();

const TRANSITION_TRIGGER_SEC = 2.55;
const TOTAL_DURATION_SEC = 3.35;
const DISSOLVE_DURATION_MS = 480;

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

type RGB = readonly [number, number, number];
const mixRgbTuple = (a: RGB, b: RGB, t: number): RGB => {
  const u = clamp01(t);
  return [
    Math.round(lerp(a[0], b[0], u)),
    Math.round(lerp(a[1], b[1], u)),
    Math.round(lerp(a[2], b[2], u)),
  ];
};

const mixRgb = (a: RGB, b: RGB, t: number): string => {
  const [r, g, bl] = mixRgbTuple(a, b, t);
  return `rgb(${r}, ${g}, ${bl})`;
};

/** Sample a multi-stop organic color ramp cleanly */
const sampleColorRampTuple = (
  stops: ReadonlyArray<readonly [number, RGB]>,
  u: number
): RGB => {
  const x = clamp01(u);
  for (let i = 0; i < stops.length - 1; i++) {
    const [u0, c0] = stops[i];
    const [u1, c1] = stops[i + 1];
    if (x <= u1) {
      const local = u1 > u0 ? (x - u0) / (u1 - u0) : 0;
      return mixRgbTuple(c0, c1, local);
    }
  }
  return stops[stops.length - 1][1];
};

const sampleColorRamp = (stops: ReadonlyArray<readonly [number, RGB]>, u: number): string => {
  const [r, g, b] = sampleColorRampTuple(stops, u);
  return `rgb(${r}, ${g}, ${b})`;
};

const LIGHT_BG_RAMP: ReadonlyArray<readonly [number, RGB]> = [
  [0.0, [251, 248, 244]], // #FBF8F4 Sunlit Alabaster
  [0.18, [253, 224, 194]], // #FDE0C2 Warm Apricot Champagne
  [0.36, [242, 162, 166]], // #F2A2A6 Rosewater Coral
  [0.54, [156, 86, 158]], // #9C569E Twilight Orchid Plum
  [0.72, [45, 36, 92]], // #2D245C Deep Indigo Nightfall
  [0.88, [56, 18, 9]], // #381209 Sunset Mahogany
  [1.0, [12, 10, 9]], // #0C0A09 Onboarding & Curtain Obsidian
];

interface LiveColorOrb {
  baseX: number;
  baseY: number;
  ampX: number;
  ampY: number;
  freqX: number;
  freqY: number;
  phase: number;
  radiusRatio: number;
  hueStart: number;
  hueEnd: number;
  hueWaveAmp: number;
  hueWaveFreq: number;
  sat: number;
  lightStart: number;
  lightEnd: number;
  peakAlpha: number;
  fadeStart: number;
  fadeEnd: number;
}

const LIVE_COLOR_ORBS: readonly LiveColorOrb[] = [
  // Solar Honey / Tangerine Glow
  {
    baseX: 0.24,
    baseY: 0.28,
    ampX: 0.18,
    ampY: 0.14,
    freqX: 1.35,
    freqY: 0.95,
    phase: 0.2,
    radiusRatio: 0.54,
    hueStart: 38,
    hueEnd: 16,
    hueWaveAmp: 12,
    hueWaveFreq: 2.2,
    sat: 94,
    lightStart: 66,
    lightEnd: 52,
    peakAlpha: 0.68,
    fadeStart: 0.06,
    fadeEnd: 0.92,
  },
  // Flamingo Rose / Coral Bloom
  {
    baseX: 0.56,
    baseY: 0.46,
    ampX: 0.2,
    ampY: 0.16,
    freqX: 1.15,
    freqY: 1.45,
    phase: 1.4,
    radiusRatio: 0.58,
    hueStart: 350,
    hueEnd: 325,
    hueWaveAmp: 16,
    hueWaveFreq: 1.9,
    sat: 90,
    lightStart: 64,
    lightEnd: 48,
    peakAlpha: 0.64,
    fadeStart: 0.12,
    fadeEnd: 0.88,
  },
  // Iridescent Aqua / Sky Sapphire Ribbon
  {
    baseX: 0.78,
    baseY: 0.26,
    ampX: 0.19,
    ampY: 0.18,
    freqX: 1.05,
    freqY: 1.3,
    phase: 2.6,
    radiusRatio: 0.5,
    hueStart: 184,
    hueEnd: 228,
    hueWaveAmp: 18,
    hueWaveFreq: 2.4,
    sat: 86,
    lightStart: 60,
    lightEnd: 46,
    peakAlpha: 0.58,
    fadeStart: 0.18,
    fadeEnd: 0.84,
  },
  // Orchid Violet / Amethyst Mist
  {
    baseX: 0.28,
    baseY: 0.72,
    ampX: 0.21,
    ampY: 0.15,
    freqX: 1.25,
    freqY: 1.1,
    phase: 3.9,
    radiusRatio: 0.56,
    hueStart: 282,
    hueEnd: 256,
    hueWaveAmp: 15,
    hueWaveFreq: 2.0,
    sat: 82,
    lightStart: 62,
    lightEnd: 42,
    peakAlpha: 0.6,
    fadeStart: 0.24,
    fadeEnd: 0.88,
  },
  // Emerald Mint -> Electric Teal Spark
  {
    baseX: 0.68,
    baseY: 0.74,
    ampX: 0.16,
    ampY: 0.14,
    freqX: 1.4,
    freqY: 1.0,
    phase: 5.1,
    radiusRatio: 0.44,
    hueStart: 162,
    hueEnd: 204,
    hueWaveAmp: 16,
    hueWaveFreq: 2.6,
    sat: 82,
    lightStart: 58,
    lightEnd: 45,
    peakAlpha: 0.44,
    fadeStart: 0.22,
    fadeEnd: 0.78,
  },
  // Molten Atrium Vermilion Core (anchors into #8C2608 / #2E0D05 onboarding ember)
  {
    baseX: 0.5,
    baseY: 0.68,
    ampX: 0.14,
    ampY: 0.1,
    freqX: 0.9,
    freqY: 1.2,
    phase: 0.8,
    radiusRatio: 0.62,
    hueStart: 22,
    hueEnd: 13,
    hueWaveAmp: 7,
    hueWaveFreq: 1.7,
    sat: 92,
    lightStart: 56,
    lightEnd: 34,
    peakAlpha: 0.62,
    fadeStart: 0.36,
    fadeEnd: 0.99,
  },
];

const INK_RGB: RGB = [20, 20, 20]; // #141414
const WARM_PAPER_RGB: RGB = [255, 245, 238]; // #FFF5EE (Onboarding heading/mark white)
const ORANGE_RGB: RGB = [244, 81, 30]; // #F4511E
const AMBER_RGB: RGB = [233, 162, 59]; // #E9A23B
const ROSE_RGB: RGB = [244, 114, 182]; // #F472B6
const AQUA_RGB: RGB = [56, 189, 248]; // #38BDF8

/** Asymmetric silky deceleration curve with zero hard stop */
const silkEase = (u: number): number => {
  const x = clamp01(u);
  const smooth = x * x * (3 - 2 * x);
  const quint = 1 - Math.pow(1 - x, 4.2);
  return lerp(smooth, quint, 0.72);
};

/** Gently underdamped organic spring for buoyant, liquid settling */
const organicSpring = (u: number, damping = 6.2, freq = 5.4): number => {
  const x = clamp01(u);
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const raw =
    1 -
    Math.exp(-damping * x) *
      (Math.cos(freq * x) + (damping / freq) * 0.28 * Math.sin(freq * x));
  const endVal =
    1 -
    Math.exp(-damping) *
      (Math.cos(freq) + (damping / freq) * 0.28 * Math.sin(freq));
  return raw / endVal;
};

/** Smooth Gaussian bell for surface-tension stretch & sympathetic pulse */
const bellPulse = (t: number, center: number, width: number): number => {
  const d = (t - center) / width;
  return Math.exp(-d * d);
};

export const AtriumIntroOverlay: React.FC<AtriumIntroOverlayProps> = ({
  onComplete,
  onStartTransition,
  forcePlay = false,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const liveCanvasRef = useRef<HTMLCanvasElement>(null);
  const grainRef = useRef<HTMLDivElement>(null);
  const oculusRef = useRef<HTMLDivElement>(null);
  const duskMeshRef = useRef<HTMLDivElement>(null);
  const vignetteRef = useRef<HTMLDivElement>(null);
  const auraRef = useRef<HTMLDivElement>(null);
  const lockupRef = useRef<SVGGElement>(null);
  const markGroupRef = useRef<SVGGElement>(null);
  const markAuraRef = useRef<SVGCircleElement>(null);
  const coreRippleOuterRef = useRef<SVGCircleElement>(null);
  const coreRippleInnerRef = useRef<SVGCircleElement>(null);
  const lockRippleRef = useRef<SVGCircleElement>(null);
  const moteRefs = useRef<Array<SVGCircleElement | null>>([]);
  const petalPathRefs = useRef<Array<SVGPathElement | null>>([null, null, null, null]);
  const petalRefs = useRef<Array<SVGGElement | null>>([null, null, null, null]);
  const centerDiamondRef = useRef<SVGGElement>(null);
  const letterPathRefs = useRef<Array<SVGPathElement | null>>([null, null, null, null, null, null]);
  const letterRefs = useRef<Array<SVGGElement | null>>([null, null, null, null, null, null]);
  const iDotRef = useRef<SVGGElement>(null);
  const sndRef = useRef<HTMLButtonElement>(null);

  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const onStartTransitionRef = useRef(onStartTransition);
  onStartTransitionRef.current = onStartTransition;

  const [isVisible, setIsVisible] = useState<boolean>(true);

  useEffect(() => {
    if (!forcePlay) {
      let skipOnce = false;
      try {
        const isOnceParam = /[?&]once=1/.test(window.location.search);
        const isAlreadySeen = sessionStorage.getItem('atrium-intro-seen') === '1';
        skipOnce = isAlreadySeen || (isOnceParam && isAlreadySeen);
      } catch {
        skipOnce = false;
      }

      if (skipOnce) {
        setIsVisible(false);
        try {
          document.dispatchEvent(new CustomEvent('atrium:introcomplete'));
        } catch (err) {
          console.warn('[AtriumIntroOverlay] Failed to dispatch introcomplete event:', err);
        }
        onCompleteRef.current?.();
        return;
      }
    }

    const intro = containerRef.current;
    const grain = grainRef.current;
    const snd = sndRef.current;

    if (!intro) {
      try {
        sessionStorage.setItem('atrium-intro-seen', '1');
      } catch (err) {
        console.warn('[AtriumIntroOverlay] Failed to store intro marker:', err);
      }
      document.dispatchEvent(new CustomEvent('atrium:introcomplete'));
      onCompleteRef.current?.();
      return;
    }

    // Size the live polychromatic aurora canvas (half-res bilinear upscaling eliminates banding at 120fps)
    const liveCanvas = liveCanvasRef.current;
    const liveCtx = liveCanvas ? liveCanvas.getContext('2d', { alpha: false }) : null;
    const syncCanvasResolution = () => {
      if (!liveCanvas) return;
      const w = Math.max(360, Math.min(960, Math.round(window.innerWidth * 0.55)));
      const h = Math.max(280, Math.min(640, Math.round(window.innerHeight * 0.55)));
      if (liveCanvas.width !== w || liveCanvas.height !== h) {
        liveCanvas.width = w;
        liveCanvas.height = h;
      }
    };
    syncCanvasResolution();
    window.addEventListener('resize', syncCanvasResolution);

    // Generate subtle deterministic architectural paper / stone grain (128x128 tile)
    if (grain) {
      try {
        const tile = document.createElement('canvas');
        tile.width = 128;
        tile.height = 128;
        const gctx = tile.getContext('2d');
        if (gctx) {
          const img = gctx.createImageData(128, 128);
          let sd = 17;
          for (let i = 0; i < img.data.length; i += 4) {
            sd = (sd * 1664525 + 1013904223) >>> 0;
            const lum = sd >>> 24;
            img.data[i] = Math.min(255, lum + 6);
            img.data[i + 1] = lum;
            img.data[i + 2] = Math.max(0, lum - 8);
            img.data[i + 3] = 255;
          }
          gctx.putImageData(img, 0, 0);
          grain.style.backgroundImage = `url(${tile.toDataURL()})`;
        }
      } catch {
        // Ignore grain canvas failures
      }
    }

    const { markCenter } = LOCKUP_METRICS.horizontal;
    const VIEWBOX_CENTER_X = 61 + 3212 / 2; // 1667
    const CENTER_OFFSET_X = VIEWBOX_CENTER_X - markCenter[0]; // 1293.5

    let phase: 'idle' | 'run' | 'handing_off' | 'dissolve' | 'done' = 'idle';
    let t0 = 0;
    let curT = 0;
    let raf = 0;
    let dissolveTimeout = 0;
    let transitionTriggered = false;

    // Liquid Glass & Sunlit Courtyard procedural Web Audio (active by default)
    let soundOn = true;
    const audioEngine = createAtriumIntroAudioEngine(() => curT);
    if (snd) snd.setAttribute('aria-pressed', 'true');

    const handleSndClick = () => {
      if (soundOn && !audioEngine.isRunning()) {
        // Browser autoplay had kept AudioContext suspended: unlock & play immediately on this gesture
        audioEngine.setMuted(false);
        return;
      }
      soundOn = !soundOn;
      if (snd) snd.setAttribute('aria-pressed', String(soundOn));
      audioEngine.setMuted(!soundOn);
    };

    const handleGestureUnlock = (e: Event) => {
      if (!soundOn || audioEngine.isRunning()) return;
      if (snd && e.target instanceof Node && snd.contains(e.target)) return;
      audioEngine.syncPlayhead();
    };

    if (snd) {
      snd.addEventListener('click', handleSndClick);
    }
    window.addEventListener('pointerdown', handleGestureUnlock, { capture: true, passive: true });
    window.addEventListener('touchstart', handleGestureUnlock, { capture: true, passive: true });
    window.addEventListener('keydown', handleGestureUnlock, { capture: true, passive: true });

    /**
     * Deterministic frame renderer (0..3.35s):
     * Morning Atrium Awakening -> Live Polychromatic Color Shift -> Obsidian Ember -> Column Curtain
     */
    function render(rawT: number) {
      const t = Math.min(TOTAL_DURATION_SEC, Math.max(0, rawT));
      curT = t;

      // Rich Polychromatic Color Shift (0.18s -> 2.52s) converging on #0C0A09 + #2E0D05 onboarding world
      const shiftU = silkEase((t - 0.18) / 2.34);
      const settleObsidianU = silkEase((t - 2.02) / 0.52);
      const bgColor = sampleColorRamp(LIGHT_BG_RAMP, shiftU);

      // Paint live polychromatic aurora fields onto the background canvas
      if (liveCtx && liveCanvas) {
        const cw = liveCanvas.width;
        const ch = liveCanvas.height;
        const minDim = Math.min(cw, ch);
        const maxDim = Math.max(cw, ch);

        liveCtx.globalCompositeOperation = 'source-over';
        liveCtx.fillStyle = bgColor;
        liveCtx.fillRect(0, 0, cw, ch);

        // Soft glowing live chromatic blobs drifting and shifting hue in real time (consistent blend mode prevents mid-flight pops)
        liveCtx.globalCompositeOperation = 'source-over';

        for (let i = 0; i < LIVE_COLOR_ORBS.length; i++) {
          const orb = LIVE_COLOR_ORBS[i];
          const orbEnv =
            silkEase((shiftU - orb.fadeStart) / 0.24) *
            (1 - silkEase((shiftU - orb.fadeEnd) / 0.16));
          const alpha = orb.peakAlpha * orbEnv * (1 - 0.88 * settleObsidianU);
          if (alpha <= 0.004) continue;

          const cx =
            cw * (orb.baseX + Math.sin(t * orb.freqX + orb.phase) * orb.ampX);
          const cy =
            ch * (orb.baseY + Math.cos(t * orb.freqY + orb.phase * 0.85) * orb.ampY);
          const radius =
            maxDim * orb.radiusRatio * (0.9 + 0.14 * Math.sin(t * 2.1 + orb.phase));

          const hue =
            (lerp(orb.hueStart, orb.hueEnd, shiftU) +
              Math.sin(t * orb.hueWaveFreq + orb.phase) * orb.hueWaveAmp +
              360) %
            360;
          const light = lerp(orb.lightStart, orb.lightEnd, shiftU);

          const grad = liveCtx.createRadialGradient(cx, cy, 0, cx, cy, radius);
          grad.addColorStop(0, `hsla(${hue.toFixed(1)}, ${orb.sat}%, ${light.toFixed(1)}%, ${alpha.toFixed(3)})`);
          grad.addColorStop(
            0.46,
            `hsla(${((hue + 14) % 360).toFixed(1)}, ${Math.max(55, orb.sat - 8)}%, ${Math.max(24, light - 6).toFixed(1)}%, ${(alpha * 0.55).toFixed(3)})`
          );
          grad.addColorStop(1, `hsla(${hue.toFixed(1)}, ${orb.sat}%, ${light.toFixed(1)}%, 0)`);

          liveCtx.fillStyle = grad;
          liveCtx.fillRect(0, 0, cw, ch);
        }

        // Subtle iridescent prism arc sweeping diagonally across the live aurora
        const ribbonAlpha =
          0.26 *
          Math.sin(Math.PI * clamp01((shiftU - 0.1) / 0.78)) *
          (1 - settleObsidianU);
        if (ribbonAlpha > 0.004) {
          liveCtx.globalCompositeOperation = 'lighter';
          const rx = cw * (0.2 + 0.6 * shiftU);
          const ry = ch * (0.75 - 0.5 * shiftU);
          const rg = liveCtx.createRadialGradient(rx, ry, 0, rx, ry, minDim * 0.95);
          const prismHue = (t * 65 + 320) % 360;
          rg.addColorStop(0, `hsla(${prismHue.toFixed(1)}, 92%, 68%, ${ribbonAlpha.toFixed(3)})`);
          rg.addColorStop(0.5, `hsla(${((prismHue + 48) % 360).toFixed(1)}, 88%, 58%, ${(ribbonAlpha * 0.45).toFixed(3)})`);
          rg.addColorStop(1, 'hsla(0, 0%, 0%, 0)');
          liveCtx.fillStyle = rg;
          liveCtx.fillRect(0, 0, cw, ch);
        }

        liveCtx.globalCompositeOperation = 'source-over';
      }

      // Logo petals & wordmark cross-fade crisply into warm white (#FFF5EE) as rich colors deepen
      const fgSwitchU = silkEase((t - 0.88) / 0.24);
      const fgColor = mixRgb(INK_RGB, WARM_PAPER_RGB, fgSwitchU);

      if (intro) {
        intro.style.backgroundColor = bgColor;
      }
      if (duskMeshRef.current) {
        // Warm obsidian-mahogany core glow rising smoothly into OnboardingBackdrop (#2E0D05 -> #0C0A09)
        duskMeshRef.current.style.opacity = clamp01(settleObsidianU * 1.05).toFixed(3);
      }
      if (vignetteRef.current) {
        vignetteRef.current.style.opacity = clamp01(1 - shiftU * 0.55).toFixed(3);
      }
      if (grain) {
        grain.style.opacity = lerp(0.028, 0.024, shiftU).toFixed(3);
      }
      if (snd) {
        const ctlText = mixRgb(INK_RGB, [245, 239, 234], fgSwitchU);
        const ctlAlpha = clamp01(1 - silkEase((t - 2.38) / 0.28));
        snd.style.color = ctlText;
        snd.style.opacity = ctlAlpha.toFixed(3);
        if (fgSwitchU > 0.45) {
          snd.style.background = 'rgba(28, 25, 23, 0.62)';
          snd.style.borderColor = 'rgba(255, 245, 238, 0.18)';
        } else {
          snd.style.background = 'rgba(255, 255, 255, 0.62)';
          snd.style.borderColor = 'rgba(20, 20, 20, 0.16)';
        }
      }

      petalPathRefs.current.forEach((p) => {
        if (p) p.setAttribute('fill', fgColor);
      });
      letterPathRefs.current.forEach((p) => {
        if (p) p.setAttribute('fill', fgColor);
      });

      // Beat 3 overlap: Mark silk glide from center (1293.5) -> lockup left (0)
      const glideU = silkEase((t - 0.76) / 0.72);
      const markTx = CENTER_OFFSET_X * (1 - glideU);
      const markScale = lerp(1.36, 1.0, glideU);
      const currentMarkX = markCenter[0] + markTx;
      const currentMarkY = markCenter[1];

      if (markGroupRef.current) {
        markGroupRef.current.setAttribute(
          'transform',
          `translate(${currentMarkX.toFixed(2)} ${currentMarkY.toFixed(2)}) scale(${markScale.toFixed(4)})`
        );
      }

      // Sunlit Oculus Beam — warms softly during Morning Atrium, shimmers into dusk ember
      if (oculusRef.current) {
        const beamIn = silkEase(t / 0.68);
        const beamFadeInDusk = 1 - 0.85 * settleObsidianU;
        const beamAlpha = clamp01((0.45 + 0.55 * beamIn) * beamFadeInDusk);
        const beamShiftX = lerp(4, -5, glideU);
        const beamScale = lerp(0.96, 1.06, silkEase(t / 1.8));
        oculusRef.current.style.opacity = beamAlpha.toFixed(3);
        oculusRef.current.style.transform = `translate3d(${beamShiftX.toFixed(2)}%, 0, 0) scale3d(${beamScale.toFixed(3)}, ${beamScale.toFixed(3)}, 1) rotate(-22deg)`;
      }

      // Ambient courtyard ember aura follows the mark's glide & pulse
      const auraBreath =
        1 +
        0.08 * Math.sin(t * 2.6) +
        0.14 * bellPulse(t, 0.35, 0.35) +
        0.12 * bellPulse(t, 1.56, 0.24);
      const auraAlpha = clamp01(silkEase(t / 0.35) * (1 - 0.25 * silkEase((t - 2.35) / 0.55)));
      if (auraRef.current) {
        const shiftPct = lerp(0, -28, glideU);
        auraRef.current.style.opacity = auraAlpha.toFixed(3);
        auraRef.current.style.transform = `translate3d(${shiftPct.toFixed(2)}%, 0, 0) scale3d(${auraBreath.toFixed(3)}, ${auraBreath.toFixed(3)}, 1)`;
      }
      if (markAuraRef.current) {
        const coreGlow =
          0.34 * bellPulse(t, 0.34, 0.26) +
          0.26 * bellPulse(t, 1.56, 0.22) +
          0.18 * settleObsidianU;
        markAuraRef.current.setAttribute('opacity', clamp01(coreGlow).toFixed(3));
      }

      // Hydrostatic Ripple Rings tinted through the live palette
      const rippleColor1 = sampleColorRamp(
        [
          [0, ORANGE_RGB],
          [0.38, ROSE_RGB],
          [0.72, AQUA_RGB],
          [1, ORANGE_RGB],
        ],
        shiftU
      );
      const rippleColor2 = sampleColorRamp(
        [
          [0, AMBER_RGB],
          [0.45, AQUA_RGB],
          [0.8, ROSE_RGB],
          [1, AMBER_RGB],
        ],
        shiftU
      );

      if (coreRippleOuterRef.current) {
        const uR1 = clamp01((t - 0.06) / 1.24);
        const eR1 = silkEase(uR1);
        const radius1 = lerp(80, 1550, eR1);
        const op1 = uR1 > 0 && uR1 < 1 ? Math.sin(Math.PI * Math.pow(uR1, 0.68)) * 0.28 : 0;
        coreRippleOuterRef.current.setAttribute('stroke', rippleColor1);
        coreRippleOuterRef.current.setAttribute('cx', currentMarkX.toFixed(2));
        coreRippleOuterRef.current.setAttribute('cy', currentMarkY.toFixed(2));
        coreRippleOuterRef.current.setAttribute('r', radius1.toFixed(1));
        coreRippleOuterRef.current.setAttribute('opacity', op1.toFixed(3));
      }
      if (coreRippleInnerRef.current) {
        const uR1b = clamp01((t - 0.18) / 1.15);
        const eR1b = silkEase(uR1b);
        const radius1b = lerp(65, 1180, eR1b);
        const op1b = uR1b > 0 && uR1b < 1 ? Math.sin(Math.PI * Math.pow(uR1b, 0.72)) * 0.2 : 0;
        coreRippleInnerRef.current.setAttribute('stroke', rippleColor2);
        coreRippleInnerRef.current.setAttribute('cx', currentMarkX.toFixed(2));
        coreRippleInnerRef.current.setAttribute('cy', currentMarkY.toFixed(2));
        coreRippleInnerRef.current.setAttribute('r', radius1b.toFixed(1));
        coreRippleInnerRef.current.setAttribute('opacity', op1b.toFixed(3));
      }

      if (lockRippleRef.current) {
        const { iDotCenter } = LOCKUP_METRICS.horizontal;
        const uR2 = clamp01((t - 1.26) / 0.98);
        const eR2 = silkEase(uR2);
        const radius2 = lerp(45, 1280, eR2);
        const op2 = uR2 > 0 && uR2 < 1 ? Math.sin(Math.PI * Math.pow(uR2, 0.7)) * 0.28 : 0;
        lockRippleRef.current.setAttribute('stroke', rippleColor1);
        lockRippleRef.current.setAttribute('cx', String(iDotCenter[0]));
        lockRippleRef.current.setAttribute('cy', String(iDotCenter[1]));
        lockRippleRef.current.setAttribute('r', radius2.toFixed(1));
        lockRippleRef.current.setAttribute('opacity', op2.toFixed(3));
      }

      // Faint Sunlit Dust Motes drifting lazily & gently pushed by petal bloom
      const bloomPush = bellPulse(t, 0.56, 0.34);
      const moteEnvelope = clamp01(silkEase(t / 0.45) * (1 - 0.35 * silkEase((t - 2.4) / 0.5)));
      MORNING_MOTES.forEach((m, idx) => {
        const el = moteRefs.current[idx];
        if (!el) return;
        let mx = m.baseX + m.vx * t + Math.sin(t * 1.4 + m.phase) * 18;
        let my = m.baseY + m.vy * t + Math.cos(t * 1.1 + m.phase) * 14;
        const dx = mx - currentMarkX;
        const dy = my - currentMarkY;
        const dist = Math.hypot(dx, dy) + 1;
        const pushMag = 95 * bloomPush * Math.exp(-dist / 780);
        mx += (dx / dist) * pushMag;
        my += (dy / dist) * pushMag;
        const op = moteEnvelope * (0.28 + 0.24 * Math.sin(t * 2.1 + m.phase));
        el.setAttribute('cx', mx.toFixed(1));
        el.setAttribute('cy', my.toFixed(1));
        el.setAttribute('opacity', Math.max(0, op).toFixed(3));
      });

      if (grain) {
        const step = Math.floor(t * 24);
        grain.style.backgroundPosition = `${(step * 17) % 128}px ${(step * 29) % 128}px`;
      }

      // Beat 1 & Beat 4: Center Orange Diamond
      const diamondAppear = organicSpring(t / 0.46, 5.8, 5.2);
      const diamondAlpha = clamp01(t / 0.14);
      const diamondScale =
        lerp(0.22, 1.0, diamondAppear) * (1 + 0.068 * bellPulse(t, 1.56, 0.14));
      const diamondRot = -26 * (1 - silkEase(t / 0.44));

      if (centerDiamondRef.current) {
        centerDiamondRef.current.setAttribute('opacity', diamondAlpha.toFixed(3));
        centerDiamondRef.current.setAttribute(
          'transform',
          `rotate(${diamondRot.toFixed(2)}) scale(${Math.max(0.01, diamondScale).toFixed(4)})`
        );
      }

      // Beat 2: 4 Petals bloom outward along curved orbital arcs with surface-tension stretch
      for (let i = 0; i < 4; i++) {
        const el = petalRefs.current[i];
        if (!el) continue;
        const vec = PETAL_VECTORS[i];
        const startT = 0.22 + i * 0.042;
        const uRaw = clamp01((t - startT) / 0.66);
        const uSpring = organicSpring(uRaw, 6.4, 5.0);
        const uArc = silkEase(uRaw);
        const petalAlpha = clamp01((t - startT) / 0.18);

        const radialDist = -118 * (1 - uSpring);
        const swirlMag = 34 * Math.sin(Math.PI * uArc) * (1 - uArc);
        const tx = vec.dx * radialDist - vec.dy * swirlMag;
        const ty = vec.dy * radialDist + vec.dx * swirlMag;

        const pScale = lerp(0.36, 1.0, uSpring);
        const pRot = -15 * (1 - uArc);

        const stretchBell = bellPulse(uRaw, 0.42, 0.24);
        const sx = 1 + 0.075 * stretchBell;
        const sy = 1 - 0.042 * stretchBell;

        el.setAttribute('opacity', petalAlpha.toFixed(3));
        el.setAttribute(
          'transform',
          `translate(${tx.toFixed(2)} ${ty.toFixed(2)}) rotate(${pRot.toFixed(2)}) scale(${pScale.toFixed(4)}) rotate(${vec.radialDeg}) scale(${sx.toFixed(4)} ${sy.toFixed(4)}) rotate(${-vec.radialDeg})`
        );
      }

      // Beat 3: Lowercase 'atrium' wordmark rises & drifts in a smooth liquid cascade
      WORDMARK_ORDER.forEach((ch, idx) => {
        const el = letterRefs.current[idx];
        if (!el) return;
        const startT = 0.88 + idx * 0.042;
        const uRaw = clamp01((t - startT) / 0.56);
        const uEase = silkEase(uRaw);
        const alpha = clamp01((t - startT) / 0.24);

        const dy = 34 * (1 - uEase);
        const dx = 44 * (1 - uEase);
        const breathY = 1 - 0.08 * (1 - uEase) + 0.025 * bellPulse(uRaw, 0.68, 0.22);
        const ax = GLYPH_ANCHOR_X[ch];
        const ay = 581;

        el.setAttribute('opacity', alpha.toFixed(3));
        el.setAttribute(
          'transform',
          `translate(${(dx + ax).toFixed(2)} ${(dy + ay).toFixed(2)}) scale(1 ${breathY.toFixed(4)}) translate(${(-ax).toFixed(2)} ${(-ay).toFixed(2)})`
        );
      });

      // Beat 4: Sympathetic 'i' orange diamond dot lands softly & breathes with the main core
      if (iDotRef.current) {
        const { iDotCenter, iDotScale } = LOCKUP_METRICS.horizontal;
        const startT = 1.06;
        const uRaw = clamp01((t - startT) / 0.52);
        const uSpring = organicSpring(uRaw, 5.6, 5.5);
        const alpha = clamp01((t - startT) / 0.18);

        const arcLift = -42 * (1 - uSpring);
        const dotRot = -28 * (1 - silkEase(uRaw));
        const dotScale =
          iDotScale * lerp(0.28, 1.0, uSpring) * (1 + 0.075 * bellPulse(t, 1.56, 0.14));

        iDotRef.current.setAttribute('opacity', alpha.toFixed(3));
        iDotRef.current.setAttribute(
          'transform',
          `translate(${iDotCenter[0]} ${(iDotCenter[1] + arcLift).toFixed(2)}) rotate(${dotRot.toFixed(2)}) scale(${Math.max(0.01, dotScale).toFixed(4)})`
        );
      }

      // Beat 5: Gentle continuous settle & subtle adaptive contrast halo across the lockup
      if (lockupRef.current) {
        const settleZoom = lerp(0.985, 1.0, silkEase(t / 1.65));
        lockupRef.current.setAttribute(
          'transform',
          `translate(${VIEWBOX_CENTER_X} 381.5) scale(${settleZoom.toFixed(4)}) translate(${-VIEWBOX_CENTER_X} -381.5)`
        );
        const shadowAlpha = (0.26 * fgSwitchU * (1 - 0.35 * settleObsidianU)).toFixed(3);
        lockupRef.current.style.filter =
          Number(shadowAlpha) > 0.01
            ? `drop-shadow(0 10px 32px rgba(12, 8, 18, ${shadowAlpha}))`
            : 'none';
      }
    }

    const safetyTimeout = window.setTimeout(() => {
      if (phase === 'run') {
        triggerHandoffOrFinish();
      } else if (phase === 'handing_off') {
        completeIntroNow();
      }
    }, 5500);

    const isInstantMode = () => {
      if (typeof document !== 'undefined') {
        const attr = document.documentElement.getAttribute('data-atr-motion');
        if (attr) return attr === 'off';
      }
      return getAppliedMotionTier() === 'off';
    };

    const isReducedOrLite = () => {
      if (typeof document !== 'undefined') {
        const attr = document.documentElement.getAttribute('data-atr-motion');
        if (attr === 'lite' || attr === 'off') return true;
        if (attr === 'full') return false;
      }
      return (
        getAppliedMotionTier() !== 'full' ||
        (typeof window.matchMedia === 'function' &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      );
    };

    function completeIntroNow() {
      phase = 'done';
      if (intro) intro.style.display = 'none';
      try {
        sessionStorage.setItem('atrium-intro-seen', '1');
      } catch (err) {
        console.warn('[AtriumIntroOverlay] Failed to store intro marker:', err);
      }
      try {
        document.dispatchEvent(new CustomEvent('atrium:introcomplete'));
      } catch (err) {
        console.warn('[AtriumIntroOverlay] Failed to dispatch introcomplete event:', err);
      }
      setIsVisible(false);
      onCompleteRef.current?.();
    }

    function triggerHandoffOrFinish() {
      if (onStartTransitionRef.current) {
        if (transitionTriggered) return;
        transitionTriggered = true;
        phase = 'handing_off';
        if (raf) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
        if (lockupRef.current) {
          lockupRef.current.style.filter = 'none';
        }
        onStartTransitionRef.current();
        return;
      }
      finish();
    }

    function finish() {
      if (phase !== 'run' && phase !== 'idle') return;
      phase = 'dissolve';
      render(TOTAL_DURATION_SEC);
      if (intro) {
        intro.classList.add('off');
      }
      if (isInstantMode()) {
        completeIntroNow();
        return;
      }
      dissolveTimeout = window.setTimeout(() => {
        if (phase === 'dissolve') {
          completeIntroNow();
        }
      }, DISSOLVE_DURATION_MS);
    }

    function loop(now: number) {
      if (phase !== 'run' && phase !== 'handing_off') return;
      const t = (now - t0) / 1000;
      render(Math.min(t, TOTAL_DURATION_SEC));

      if (phase === 'run' && t >= TRANSITION_TRIGGER_SEC && onStartTransitionRef.current) {
        triggerHandoffOrFinish();
        return;
      }

      if (t >= TOTAL_DURATION_SEC) {
        if (onStartTransitionRef.current) {
          // Hold final obsidian lockup cleanly until parent curtain unmounts us at swap midpoint
          return;
        }
        finish();
      } else {
        raf = requestAnimationFrame(loop);
      }
    }

    function play() {
      cancelAnimationFrame(raf);
      transitionTriggered = false;
      if (!intro) return;
      intro.style.display = 'flex';
      intro.style.transition = 'none';
      intro.classList.remove('off');
      void intro.offsetWidth;
      intro.style.transition = '';
      phase = 'run';

      if (isInstantMode()) {
        render(TOTAL_DURATION_SEC);
        triggerHandoffOrFinish();
        return;
      }
      if (isReducedOrLite()) {
        render(TOTAL_DURATION_SEC);
        dissolveTimeout = window.setTimeout(() => {
          triggerHandoffOrFinish();
        }, 550);
        return;
      }
      render(0);
      t0 = performance.now();
      if (soundOn) {
        audioEngine.syncPlayhead();
      }
      raf = requestAnimationFrame(loop);
    }

    const handleSkipClick = () => {
      if (onStartTransitionRef.current) {
        triggerHandoffOrFinish();
      } else {
        finish();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleSkipClick();
    };
    window.addEventListener('keydown', handleKeyDown);

    window.AtriumIntro = {
      play,
      skip: handleSkipClick,
      seek: (t: number) => {
        render(t);
      },
    };
    window.ready = true;

    play();

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(safetyTimeout);
      clearTimeout(dissolveTimeout);
      audioEngine.dispose();
      if (snd) {
        snd.removeEventListener('click', handleSndClick);
      }
      window.removeEventListener('pointerdown', handleGestureUnlock, { capture: true });
      window.removeEventListener('touchstart', handleGestureUnlock, { capture: true });
      window.removeEventListener('keydown', handleGestureUnlock, { capture: true });
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', syncCanvasResolution);
      delete window.AtriumIntro;
    };
  }, [forcePlay]);

  if (!isVisible) {
    return null;
  }

  const initialSurfaceBg = '#FBF8F4';
  const initialFgColor = BRAND_COLORS.ink;
  const ctlColor = BRAND_COLORS.ink;
  const ctlBg = 'rgba(255, 255, 255, 0.62)';
  const ctlBorder = 'rgba(20, 20, 20, 0.16)';

  return (
    <>
      <style>{`
        @keyframes atriumOrganicIntroIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes atriumCtlAppear {
          from { opacity: 0; transform: translate3d(0, 6px, 0); }
          to { opacity: 1; transform: translate3d(0, 0, 0); }
        }
        #intro.atr-organic-intro {
          position: fixed;
          inset: 0;
          /* Sits cleanly above app content (0..50) and just below StairsTransitionCurtain (9998) */
          z-index: 9990;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          background: ${initialSurfaceBg};
          touch-action: manipulation;
          animation: atriumOrganicIntroIn 220ms cubic-bezier(0.22, 1, 0.36, 1) both;
          transition: opacity ${DISSOLVE_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1),
                      transform ${DISSOLVE_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1);
          will-change: opacity, transform;
        }
        #intro.atr-organic-intro.off {
          opacity: 0;
          transform: scale3d(1.018, 1.018, 1);
          pointer-events: none;
        }
        /* Live Polychromatic Aurora Canvas */
        .atr-live-bg-canvas {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          pointer-events: none;
          display: block;
        }
        /* Morning Atrium: Sunlit Oculus Skylight Shaft */
        .atr-morning-oculus {
          position: absolute;
          top: -32%;
          left: 10%;
          width: 92vw;
          height: 145vh;
          pointer-events: none;
          background: radial-gradient(ellipse 52% 62% at 50% 34%, rgba(255, 232, 200, 0.72) 0%, rgba(246, 212, 180, 0.28) 42%, transparent 74%);
          transform: rotate(-22deg);
          will-change: transform, opacity;
        }
        /* Sunset-to-Obsidian Mahogany Mesh matching onboarding-backdrop & StairsTransitionCurtain */
        .atr-dusk-mesh {
          position: absolute;
          inset: 0;
          pointer-events: none;
          opacity: 0;
          background: radial-gradient(
            ellipse 95% 75% at 50% 82%,
            rgba(46, 13, 5, 0.82) 0%,
            rgba(140, 38, 8, 0.18) 38%,
            rgba(12, 10, 9, 0.45) 75%,
            transparent 100%
          );
          will-change: opacity;
        }
        /* Soft architectural courtyard vignette */
        .atr-morning-vignette {
          position: absolute;
          inset: 0;
          pointer-events: none;
          background: radial-gradient(circle at 50% 48%, transparent 45%, rgba(223, 207, 191, 0.32) 100%);
          will-change: opacity;
        }
        /* Fine mineral paper / stone grain */
        .atr-morning-grain {
          position: absolute;
          inset: 0;
          pointer-events: none;
          opacity: 0.028;
          mix-blend-mode: multiply;
        }
        .atr-organic-aura {
          position: absolute;
          width: min(68vw, 560px);
          height: min(68vw, 560px);
          border-radius: 999px;
          pointer-events: none;
          background: radial-gradient(
            circle,
            rgba(207, 90, 46, 0.24) 0%,
            rgba(233, 162, 59, 0.09) 42%,
            transparent 72%
          );
          will-change: transform, opacity;
        }
        .atr-organic-stage {
          position: relative;
          width: min(84vw, 660px);
          max-height: 56vh;
          display: flex;
          align-items: center;
          justify-content: center;
          pointer-events: none;
        }
        .atr-organic-svg {
          width: 100%;
          height: auto;
          overflow: visible;
          display: block;
        }
        .atrium-ctl {
          position: absolute;
          bottom: calc(16px + env(safe-area-inset-bottom, 0px));
          color: ${ctlColor};
          background: ${ctlBg};
          border: 1px solid ${ctlBorder};
          -webkit-backdrop-filter: blur(12px);
          backdrop-filter: blur(12px);
          min-height: 44px;
          min-width: 44px;
          border-radius: 999px;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          padding: 0;
          animation: atriumCtlAppear 360ms cubic-bezier(0.22, 1, 0.36, 1) 240ms both;
          transition: background 240ms ease, transform 240ms cubic-bezier(0.22, 1, 0.36, 1), opacity 240ms ease;
          z-index: 10;
        }
        .atrium-ctl:active {
          transform: scale(0.95);
        }
        .atrium-ctl:focus-visible {
          outline: 2px solid ${BRAND_COLORS.orange};
          outline-offset: 2px;
        }
        #snd {
          left: calc(16px + env(safe-area-inset-left, 0px));
        }
        #snd .on {
          display: none;
        }
        #snd[aria-pressed=true] .on {
          display: inline;
        }
        #snd[aria-pressed=true] .off {
          display: none;
        }
        @media (prefers-reduced-motion: reduce) {
          #intro.atr-organic-intro,
          .atrium-ctl {
            animation: none;
          }
          #intro.atr-organic-intro.off {
            transform: none;
          }
        }
        html[data-atr-motion="off"] #intro.atr-organic-intro,
        html[data-atr-motion="off"] .atrium-ctl {
          animation: none;
        }
        html[data-atr-motion="off"] #intro.atr-organic-intro.off {
          transform: none;
        }
      `}</style>
      <div
        id="intro"
        ref={containerRef}
        className="atr-organic-intro"
        role="img"
        aria-label="Atrium"
      >
        <canvas ref={liveCanvasRef} className="atr-live-bg-canvas" aria-hidden="true" />
        <div ref={oculusRef} className="atr-morning-oculus" aria-hidden="true" />
        <div ref={duskMeshRef} className="atr-dusk-mesh" aria-hidden="true" />
        <div ref={vignetteRef} className="atr-morning-vignette" aria-hidden="true" />
        <div ref={auraRef} className="atr-organic-aura" aria-hidden="true" />
        <div ref={grainRef} className="atr-morning-grain" aria-hidden="true" />

        <div className="atr-organic-stage" aria-hidden="true">
          <svg
            viewBox={LOCKUP_METRICS.horizontal.viewBox}
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="atr-organic-svg"
          >
            <defs>
              <radialGradient id="atr-organic-core-glow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#FF8F63" stopOpacity="0.45" />
                <stop offset="60%" stopColor={BRAND_COLORS.orange} stopOpacity="0.16" />
                <stop offset="100%" stopColor={BRAND_COLORS.orange} stopOpacity="0" />
              </radialGradient>
              <radialGradient id="atr-mote-amber" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#E9A23B" stopOpacity="0.72" />
                <stop offset="55%" stopColor="#CF5A2E" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#CF5A2E" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="atr-mote-cream" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#CF5A2E" stopOpacity="0.58" />
                <stop offset="60%" stopColor="#E9A23B" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#E9A23B" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Hydrostatic Ripple Rings expanding gently behind the logo */}
            <g>
              <circle
                ref={coreRippleOuterRef}
                cx={LOCKUP_METRICS.horizontal.markCenter[0]}
                cy={LOCKUP_METRICS.horizontal.markCenter[1]}
                r="80"
                stroke={BRAND_COLORS.orange}
                strokeWidth="3.2"
                fill="none"
                opacity="0"
              />
              <circle
                ref={coreRippleInnerRef}
                cx={LOCKUP_METRICS.horizontal.markCenter[0]}
                cy={LOCKUP_METRICS.horizontal.markCenter[1]}
                r="65"
                stroke="#E9A23B"
                strokeWidth="2.4"
                fill="none"
                opacity="0"
              />
              <circle
                ref={lockRippleRef}
                cx={LOCKUP_METRICS.horizontal.iDotCenter[0]}
                cy={LOCKUP_METRICS.horizontal.iDotCenter[1]}
                r="45"
                stroke={BRAND_COLORS.orange}
                strokeWidth="2.8"
                fill="none"
                opacity="0"
              />
            </g>

            {/* Faint Sunlit Dust Motes drifting in the Morning Atrium beam */}
            <g>
              {MORNING_MOTES.map((m, idx) => (
                <circle
                  key={`morning-mote-${idx}`}
                  ref={(el) => {
                    moteRefs.current[idx] = el;
                  }}
                  cx={m.baseX}
                  cy={m.baseY}
                  r={m.radius}
                  fill={m.warmth > 0.45 ? 'url(#atr-mote-amber)' : 'url(#atr-mote-cream)'}
                  opacity="0"
                />
              ))}
            </g>

            <g ref={lockupRef}>
              {/* 4-Petal Mark + Central Living Diamond */}
              <g
                ref={markGroupRef}
                transform={`translate(${LOCKUP_METRICS.horizontal.markCenter[0]} ${LOCKUP_METRICS.horizontal.markCenter[1]})`}
              >
                <circle
                  ref={markAuraRef}
                  cx="0"
                  cy="0"
                  r="340"
                  fill="url(#atr-organic-core-glow)"
                  opacity="0"
                />
                {MARK_PETALS.map((d, idx) => (
                  <g
                    key={`organic-petal-${idx}`}
                    ref={(el) => {
                      petalRefs.current[idx] = el;
                    }}
                    opacity="0"
                  >
                    <path
                      ref={(el) => {
                        petalPathRefs.current[idx] = el;
                      }}
                      d={d}
                      fill={initialFgColor}
                    />
                  </g>
                ))}
                <g ref={centerDiamondRef} opacity="0">
                  <path d={MARK_DIAMOND} fill={BRAND_COLORS.orange} />
                </g>
              </g>

              {/* Lowercase 'atrium' Wordmark Wave */}
              <g>
                {WORDMARK_ORDER.map((ch, idx) => (
                  <g
                    key={`organic-letter-${ch}`}
                    ref={(el) => {
                      letterRefs.current[idx] = el;
                    }}
                    opacity="0"
                  >
                    <path
                      ref={(el) => {
                        letterPathRefs.current[idx] = el;
                      }}
                      d={WORDMARK_LETTERS[ch]}
                      fill={initialFgColor}
                    />
                  </g>
                ))}
                <g
                  ref={iDotRef}
                  opacity="0"
                  transform={`translate(${LOCKUP_METRICS.horizontal.iDotCenter[0]} ${LOCKUP_METRICS.horizontal.iDotCenter[1]}) scale(${LOCKUP_METRICS.horizontal.iDotScale})`}
                >
                  <path d={MARK_DIAMOND} fill={BRAND_COLORS.orange} />
                </g>
              </g>
            </g>
          </svg>
        </div>

        <button
          id="snd"
          ref={sndRef}
          className="ctl atrium-ctl"
          type="button"
          aria-label="Sound"
          aria-pressed="true"
        >
          <Volume2 size={16} strokeWidth={2} aria-hidden="true" className="on" />
          <VolumeX size={16} strokeWidth={2} aria-hidden="true" className="off" />
        </button>
      </div>
    </>
  );
};
