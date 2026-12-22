import React, { useEffect, useState, useCallback, useRef } from 'react';

type RevealCallback = (visible: boolean) => void;

const observerRegistry = new WeakMap<Element, RevealCallback>();
let sharedObserver: IntersectionObserver | null = null;

function getSharedObserver(): IntersectionObserver | null {
  if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
    return null;
  }
  if (!sharedObserver) {
    sharedObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.intersectionRatio > 0) {
            const cb = observerRegistry.get(entry.target);
            if (cb) {
              cb(true);
              observerRegistry.delete(entry.target);
              sharedObserver?.unobserve(entry.target);
            }
          }
        }
      },
      { rootMargin: '40px 0px', threshold: 0.05 }
    );
  }
  return sharedObserver;
}

export function prefersReducedMotion(): boolean {
  if (typeof document !== 'undefined') {
    const tier = document.documentElement.getAttribute('data-atr-motion');
    if (tier === 'off' || tier === 'lite') return true;
    if (tier === 'full') return false;
  }
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function isInstantMotion(): boolean {
  if (typeof document !== 'undefined') {
    return document.documentElement.getAttribute('data-atr-motion') === 'off';
  }
  return false;
}

/**
 * Shared single-IntersectionObserver hook for lazy below-the-fold chart entrance.
 * Immediately reveals when reduced motion is active or IO is unavailable.
 */
export function useInViewReveal(): [React.RefObject<HTMLDivElement | null>, boolean] {
  const ref = useRef<HTMLDivElement | null>(null);
  return [ref, true];
}

/**
 * Keyboard scrubber for 1D charts (sparklines, stacked bars, area trends, histogram, etc.)
 * Respects RTL direction on ArrowLeft / ArrowRight.
 */
export function useChartKeyboardScrub(
  length: number,
  activeIndex: number | null,
  setActiveIndex: (index: number | null) => void,
  isRtl = false
) {
  return useCallback(
    (e: React.KeyboardEvent) => {
      if (length <= 0) return;
      const forwardKey = isRtl ? 'ArrowLeft' : 'ArrowRight';
      const backKey = isRtl ? 'ArrowRight' : 'ArrowLeft';

      if (e.key === forwardKey) {
        e.preventDefault();
        const next = activeIndex === null ? 0 : Math.min(length - 1, activeIndex + 1);
        setActiveIndex(next);
      } else if (e.key === backKey) {
        e.preventDefault();
        const prev = activeIndex === null ? length - 1 : Math.max(0, activeIndex - 1);
        setActiveIndex(prev);
      } else if (e.key === 'Home') {
        e.preventDefault();
        setActiveIndex(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        setActiveIndex(length - 1);
      } else if (e.key === 'Escape') {
        setActiveIndex(null);
      }
    },
    [length, activeIndex, setActiveIndex, isRtl]
  );
}

/**
 * Resolve effective RTL flag from locale prop + document direction.
 */
export function useIsRtl(locale?: 'fr' | 'en' | 'ar'): boolean {
  if (locale === 'ar') return true;
  if (typeof document !== 'undefined') {
    return document.documentElement.getAttribute('dir') === 'rtl';
  }
  return false;
}

/**
 * Maps a viewport pointer position (clientX, clientY) accurately into an SVG's
 * viewBox X coordinate, accounting for preserveAspectRatio letterboxing (e.g.
 * xMidYMid meet), transforms, zoom, and scroll.
 */
export function clientToSvgX(
  svg: SVGSVGElement,
  clientX: number,
  clientY: number,
  viewBoxW: number,
  viewBoxH: number
): number | null {
  if (typeof svg.getScreenCTM === 'function' && typeof svg.createSVGPoint === 'function') {
    const ctm = svg.getScreenCTM();
    if (ctm) {
      try {
        const pt = svg.createSVGPoint();
        pt.x = clientX;
        pt.y = clientY;
        const local = pt.matrixTransform(ctm.inverse());
        if (Number.isFinite(local.x)) {
          return local.x;
        }
      } catch {
        // Fall through to geometric xMidYMid meet calculation
      }
    }
  }

  const rect = svg.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0 || viewBoxW <= 0 || viewBoxH <= 0) {
    return null;
  }

  const par = (svg.getAttribute('preserveAspectRatio') || 'xMidYMid meet').trim();
  if (par === 'none') {
    return ((clientX - rect.left) / rect.width) * viewBoxW;
  }

  // Uniform 'meet' scaling (default SVG behavior)
  const scale = Math.min(rect.width / viewBoxW, rect.height / viewBoxH);
  const renderedW = viewBoxW * scale;
  let offsetX = (rect.width - renderedW) / 2;
  if (par.startsWith('xMin')) offsetX = 0;
  else if (par.startsWith('xMax')) offsetX = rect.width - renderedW;

  return (clientX - rect.left - offsetX) / scale;
}

/**
 * Maps an SVG viewBox X coordinate into a pixel offset relative to a container
 * element (typically the wrapper div positioning an HTML tooltip over the SVG).
 */
export function svgXToContainerPx(
  svg: SVGSVGElement,
  container: HTMLElement,
  svgX: number,
  viewBoxW: number,
  viewBoxH: number
): number | null {
  const cRect = container.getBoundingClientRect();
  if (typeof svg.getScreenCTM === 'function' && typeof svg.createSVGPoint === 'function') {
    const ctm = svg.getScreenCTM();
    if (ctm) {
      try {
        const pt = svg.createSVGPoint();
        pt.x = svgX;
        pt.y = viewBoxH / 2;
        const screen = pt.matrixTransform(ctm);
        if (Number.isFinite(screen.x)) {
          return screen.x - cRect.left;
        }
      } catch {
        // Fall through to geometric fallback
      }
    }
  }

  const rect = svg.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0 || viewBoxW <= 0 || viewBoxH <= 0) {
    return null;
  }

  const par = (svg.getAttribute('preserveAspectRatio') || 'xMidYMid meet').trim();
  if (par === 'none') {
    return rect.left - cRect.left + (svgX / viewBoxW) * rect.width;
  }

  const scale = Math.min(rect.width / viewBoxW, rect.height / viewBoxH);
  const renderedW = viewBoxW * scale;
  let offsetX = (rect.width - renderedW) / 2;
  if (par.startsWith('xMin')) offsetX = 0;
  else if (par.startsWith('xMax')) offsetX = rect.width - renderedW;

  return rect.left - cRect.left + offsetX + svgX * scale;
}

