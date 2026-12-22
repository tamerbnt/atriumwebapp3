import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from '@/atrium/motion/env';

interface GlowLayerSpec {
  dxRatio: number;
  rwRatio: number;
  rhScale: number;
  alpha: number;
}

interface DissolveConfig {
  total: number;
  outDur: number;
  inDur: number;
  outFly: number;
  inFly: number;
  blurPx: number;
  phStartOpacity: number;
  glowDelay: number;
  peakAt: number;
  glowOpacity: number;
  spread: number;
  maxWords: number;
  minWordHw: number;
  wordHwRatio: number;
  rhRatio: number;
  minRw: number;
  glowRgb: string;
  outEase: (t: number) => number;
  inEase: (t: number) => number;
  layers: GlowLayerSpec[];
}

export interface UseDissolveClearOptions {
  value: string;
  onClear: () => void;
  wrapRef: React.RefObject<HTMLElement | null>;
  inputRef: React.RefObject<HTMLInputElement | null>;
}

export interface UseDissolveClearResult {
  isClearing: boolean;
  mirrorRef: React.RefObject<HTMLDivElement | null>;
  placeholderRef: React.RefObject<HTMLDivElement | null>;
  glowRef: React.RefObject<HTMLDivElement | null>;
  triggerClear: () => void;
  cancelClear: () => void;
  handleClearButtonClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  clearButtonPointerProps: {
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => void;
    onMouseDown: (e: React.MouseEvent<HTMLButtonElement>) => void;
  };
}

let cachedMeasureCanvas: HTMLCanvasElement | null = null;
const easingCache = new Map<string, (t: number) => number>();

function getMeasureContext(): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  if (!cachedMeasureCanvas) {
    cachedMeasureCanvas = document.createElement('canvas');
  }
  return cachedMeasureCanvas.getContext('2d');
}

function readToken(styles: CSSStyleDeclaration, rootStyles: CSSStyleDeclaration, name: string): string {
  return (styles.getPropertyValue(name) || rootStyles.getPropertyValue(name)).trim();
}

function readNumericToken(styles: CSSStyleDeclaration, rootStyles: CSSStyleDeclaration, name: string): number {
  const parsed = parseFloat(readToken(styles, rootStyles, name));
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseGlowLayers(raw: string): GlowLayerSpec[] {
  const cleaned = raw.replace(/^["']|["']$/g, '').trim();
  if (!cleaned) return [];
  const specs: GlowLayerSpec[] = [];
  for (const part of cleaned.split(';')) {
    const nums = part.split(',').map((s) => parseFloat(s.trim()));
    if (nums.length === 4 && nums.every(Number.isFinite)) {
      specs.push({
        dxRatio: nums[0],
        rwRatio: nums[1],
        rhScale: nums[2],
        alpha: nums[3],
      });
    }
  }
  return specs;
}

function getBezierEasing(raw: string): (t: number) => number {
  const key = raw.trim();
  const hit = easingCache.get(key);
  if (hit) return hit;

  const match = key.match(
    /cubic-bezier\s*\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)/i
  );
  if (!match) {
    const linear = (t: number) => t;
    easingCache.set(key, linear);
    return linear;
  }

  const [x1, y1, x2, y2] = [match[1], match[2], match[3], match[4]].map(parseFloat);
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;

  const sampleX = (s: number) => ((ax * s + bx) * s + cx) * s;
  const sampleY = (s: number) => ((ay * s + by) * s + cy) * s;
  const sampleDX = (s: number) => (3 * ax * s + 2 * bx) * s + cx;

  const fn = (t: number) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let s = t;
    for (let i = 0; i < 8; i++) {
      const dx = sampleX(s) - t;
      if (Math.abs(dx) < 1e-6) break;
      const d = sampleDX(s);
      if (d === 0) break;
      s -= dx / d;
    }
    return sampleY(s);
  };

  easingCache.set(key, fn);
  return fn;
}

function readDissolveConfig(wrap: HTMLElement): DissolveConfig {
  const styles = getComputedStyle(wrap);
  const rootStyles = getComputedStyle(document.documentElement);
  return {
    total: readNumericToken(styles, rootStyles, '--clear-dur'),
    outDur: readNumericToken(styles, rootStyles, '--clear-out-dur'),
    inDur: readNumericToken(styles, rootStyles, '--clear-in-dur'),
    outFly: readNumericToken(styles, rootStyles, '--clear-out-fly'),
    inFly: readNumericToken(styles, rootStyles, '--clear-in-fly'),
    blurPx: readNumericToken(styles, rootStyles, '--clear-blur'),
    phStartOpacity: readNumericToken(styles, rootStyles, '--clear-ph-start-opacity'),
    glowDelay: readNumericToken(styles, rootStyles, '--glow-delay'),
    peakAt: readNumericToken(styles, rootStyles, '--glow-peak-at'),
    glowOpacity: readNumericToken(styles, rootStyles, '--glow-opacity'),
    spread: readNumericToken(styles, rootStyles, '--glow-spread'),
    maxWords: Math.max(1, Math.floor(readNumericToken(styles, rootStyles, '--glow-max-words'))),
    minWordHw: readNumericToken(styles, rootStyles, '--glow-min-word-hw'),
    wordHwRatio: readNumericToken(styles, rootStyles, '--glow-word-hw-ratio'),
    rhRatio: readNumericToken(styles, rootStyles, '--glow-rh-ratio'),
    minRw: readNumericToken(styles, rootStyles, '--glow-min-rw'),
    glowRgb: readToken(styles, rootStyles, '--clear-glow-rgb'),
    outEase: getBezierEasing(readToken(styles, rootStyles, '--clear-out-ease')),
    inEase: getBezierEasing(readToken(styles, rootStyles, '--clear-in-ease')),
    layers: parseGlowLayers(readToken(styles, rootStyles, '--glow-layers')),
  };
}

function syncTextTypography(target: HTMLElement, inputStyles: CSSStyleDeclaration): void {
  target.style.fontFamily = inputStyles.fontFamily;
  target.style.fontSize = inputStyles.fontSize;
  target.style.fontWeight = inputStyles.fontWeight;
  target.style.fontStyle = inputStyles.fontStyle;
  target.style.letterSpacing = inputStyles.letterSpacing;
  target.style.lineHeight = inputStyles.lineHeight;
  target.style.paddingInlineStart = inputStyles.paddingInlineStart;
  target.style.paddingInlineEnd = inputStyles.paddingInlineEnd;
  target.style.direction = inputStyles.direction;
  target.style.textAlign = inputStyles.textAlign;
  target.style.color = inputStyles.color;
}

function clearInlineAnimationStyles(el: HTMLElement | null): void {
  if (!el) return;
  el.style.transform = '';
  el.style.opacity = '';
  el.style.filter = '';
  el.style.textIndent = '';
}

function buildGlowBackground(
  wrap: HTMLElement,
  input: HTMLInputElement,
  inputStyles: CSSStyleDeclaration,
  text: string,
  config: DissolveConfig
): string {
  if (!text.trim() || config.layers.length === 0) return '';
  const wrapRect = wrap.getBoundingClientRect();
  const inputRect = input.getBoundingClientRect();
  const wrapWidth = wrapRect.width;
  if (wrapWidth <= 0 || inputRect.width <= 0) return '';

  const ctx = getMeasureContext();
  if (!ctx) return '';

  ctx.font = `${inputStyles.fontStyle} ${inputStyles.fontWeight} ${inputStyles.fontSize} ${inputStyles.fontFamily}`;
  if ('letterSpacing' in ctx && inputStyles.letterSpacing && inputStyles.letterSpacing !== 'normal') {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = inputStyles.letterSpacing;
  }

  const isRtl = inputStyles.direction === 'rtl';
  const padLeft = parseFloat(inputStyles.paddingLeft) || 0;
  const padRight = parseFloat(inputStyles.paddingRight) || 0;
  const scrollLeft = input.scrollLeft || 0;
  const baseRh = Math.max(config.minRw, inputRect.height * config.rhRatio);
  const inputLeftInWrap = inputRect.left - wrapRect.left;
  const inputRightInWrap = inputRect.right - wrapRect.left;
  const visibleLeft = inputLeftInWrap + padLeft;
  const visibleRight = inputRightInWrap - padRight;

  const segments = text.split(/(\s+)/);
  const gradients: string[] = [];
  let cursor = 0;
  let wordCount = 0;

  for (const seg of segments) {
    if (wordCount >= config.maxWords) break;
    const width = ctx.measureText(seg).width;
    if (seg.trim()) {
      const cx = isRtl
        ? inputRightInWrap - padRight - cursor - width / 2 - scrollLeft
        : inputLeftInWrap + padLeft + cursor + width / 2 - scrollLeft;
      const segLeft = cx - width / 2;
      const segRight = cx + width / 2;

      if (segRight >= visibleLeft && segLeft <= visibleRight) {
        const hw = Math.max(width * config.wordHwRatio, config.minWordHw) * config.spread;
        for (const layer of config.layers) {
          const lx = (((cx + hw * layer.dxRatio) / wrapWidth) * 100).toFixed(2);
          const rw = Math.max(hw * layer.rwRatio, config.minRw).toFixed(1);
          const rh = Math.max(baseRh * layer.rhScale, config.minRw).toFixed(1);
          gradients.push(
            `radial-gradient(ellipse ${rw}px ${rh}px at ${lx}% 100%, rgba(${config.glowRgb}, ${layer.alpha}), transparent)`
          );
        }
        wordCount++;
      }
    }
    cursor += width;
  }

  return gradients.join(', ');
}

function shouldSkipAnimation(): boolean {
  if (typeof document === 'undefined') return true;
  if (motion.reduced || motion.instant) return true;
  return document.documentElement.getAttribute('data-atr-motion') === 'off';
}

export function useDissolveClear({
  value,
  onClear,
  wrapRef,
  inputRef,
}: UseDissolveClearOptions): UseDissolveClearResult {
  const mirrorRef = useRef<HTMLDivElement | null>(null);
  const placeholderRef = useRef<HTMLDivElement | null>(null);
  const glowRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const isClearingRef = useRef(false);
  const wasFocusedRef = useRef(false);
  const onClearRef = useRef(onClear);
  onClearRef.current = onClear;
  const valueRef = useRef(value);
  valueRef.current = value;

  const [isClearing, setIsClearing] = useState(false);

  const resetVisuals = useCallback(() => {
    const wrap = wrapRef.current;
    const mirror = mirrorRef.current;
    const fakePh = placeholderRef.current;
    const glow = glowRef.current;
    if (wrap) wrap.classList.remove('is-clearing');
    clearInlineAnimationStyles(mirror);
    clearInlineAnimationStyles(fakePh);
    if (mirror) mirror.textContent = '';
    if (glow) {
      glow.style.opacity = '';
      glow.style.background = '';
    }
  }, [wrapRef]);

  const cancelClear = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (!isClearingRef.current) return;
    isClearingRef.current = false;
    resetVisuals();
    setIsClearing(false);
  }, [resetVisuals]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      isClearingRef.current = false;
    };
  }, []);

  const triggerClear = useCallback(() => {
    const currentValue = valueRef.current;
    if (isClearingRef.current || !currentValue) return;

    const wrap = wrapRef.current;
    const input = inputRef.current;
    const mirror = mirrorRef.current;
    const fakePh = placeholderRef.current;
    const glow = glowRef.current;

    if (!wrap || !input || !mirror || !fakePh || !glow || shouldSkipAnimation()) {
      const focused = Boolean(input && document.activeElement === input);
      onClearRef.current();
      if (focused) input?.focus({ preventScroll: true });
      return;
    }

    const config = readDissolveConfig(wrap);
    if (config.total <= 0 || config.outDur <= 0 || config.inDur <= 0) {
      const focused = document.activeElement === input;
      onClearRef.current();
      if (focused) input.focus({ preventScroll: true });
      return;
    }

    const inputStyles = getComputedStyle(input);
    const useBlur = motion.tier === 'full' && config.blurPx > 0;
    const scrollOffset = input.scrollLeft || 0;
    const isRtl = inputStyles.direction === 'rtl';

    wasFocusedRef.current = document.activeElement === input;
    isClearingRef.current = true;
    setIsClearing(true);

    // Prepare typography & snapshot before calling onClear() on the controlled input
    syncTextTypography(mirror, inputStyles);
    syncTextTypography(fakePh, inputStyles);
    mirror.textContent = currentValue;
    mirror.style.textIndent = scrollOffset ? `${isRtl ? scrollOffset : -scrollOffset}px` : '';
    fakePh.style.color = '';
    fakePh.textContent = input.placeholder || '';

    const glowBg = useBlur || config.glowOpacity > 0
      ? buildGlowBackground(wrap, input, inputStyles, currentValue, config)
      : '';

    wrap.classList.add('is-clearing');
    mirror.style.opacity = '1';
    mirror.style.transform = 'translate3d(0, 0, 0)';
    mirror.style.filter = '';
    fakePh.style.transform = `translate3d(0, -${config.inFly}px, 0)`;
    fakePh.style.opacity = `${config.phStartOpacity}`;
    fakePh.style.filter = useBlur ? `blur(${config.blurPx}px)` : '';
    glow.style.background = glowBg;
    glow.style.opacity = '0';

    onClearRef.current();

    const start = performance.now();
    const tick = (now: number) => {
      if (!isClearingRef.current) return;
      const elapsed = now - start;
      const progress = Math.min(1, elapsed / config.total);

      const eOut = config.outEase(Math.min(1, elapsed / config.outDur));
      mirror.style.transform = `translate3d(0, ${(eOut * config.outFly).toFixed(2)}px, 0)`;
      mirror.style.opacity = (1 - eOut).toFixed(3);
      if (useBlur) {
        mirror.style.filter = `blur(${(eOut * config.blurPx).toFixed(2)}px)`;
      }

      const eIn = config.inEase(Math.min(1, elapsed / config.inDur));
      fakePh.style.transform = `translate3d(0, ${(-config.inFly + eIn * config.inFly).toFixed(2)}px, 0)`;
      fakePh.style.opacity = (config.phStartOpacity + eIn * (1 - config.phStartOpacity)).toFixed(3);
      if (useBlur) {
        fakePh.style.filter = `blur(${(config.blurPx - eIn * config.blurPx).toFixed(2)}px)`;
      }

      if (glowBg && config.glowOpacity > 0 && config.peakAt > 0 && config.peakAt < 1) {
        let g = 0;
        if (elapsed > config.glowDelay) {
          const remaining = Math.max(1, config.total - config.glowDelay);
          const gp = Math.min(1, (elapsed - config.glowDelay) / remaining);
          g = gp < config.peakAt ? gp / config.peakAt : 1 - (gp - config.peakAt) / (1 - config.peakAt);
        }
        glow.style.opacity = (g * config.glowOpacity).toFixed(3);
      }

      if (progress < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
        isClearingRef.current = false;
        resetVisuals();
        setIsClearing(false);
        if (wasFocusedRef.current) {
          input.focus({ preventScroll: true });
        }
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [inputRef, resetVisuals, wrapRef]);

  const handleClearButtonClick = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      triggerClear();
    },
    [triggerClear]
  );

  const preventStealFocus = useCallback(
    (e: React.SyntheticEvent<HTMLButtonElement>) => {
      if (inputRef.current && document.activeElement === inputRef.current) {
        e.preventDefault();
      }
    },
    [inputRef]
  );

  return {
    isClearing,
    mirrorRef,
    placeholderRef,
    glowRef,
    triggerClear,
    cancelClear,
    handleClearButtonClick,
    clearButtonPointerProps: {
      onPointerDown: preventStealFocus,
      onMouseDown: preventStealFocus,
    },
  };
}
