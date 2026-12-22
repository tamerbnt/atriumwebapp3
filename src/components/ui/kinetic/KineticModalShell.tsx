import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Sp,
  subscribeFrame,
  subscribeCleanup,
  wake,
  checkReducedMotion,
  checkInstantMotion,
} from './kineticMotion';
import {
  MODAL_SPRING_COEFFS,
  KINETIC_MODAL_START_SCALE,
  KINETIC_MODAL_SETTLE_EPSILON,
  computeKineticModalMetrics,
  computeKineticModalTransformOrigin,
} from './kineticMath';
import { resolveModalOrigin } from './kineticModalTrigger';
import { ModalMorphProvider, type ModalMorphShellBridge } from './ModalMorphContext';

const SCRIM_CLICK_GUARD_MS = 140;
const REDUCED_FADE_MS = 85;
const MODAL_CLOSE_DURATION_MS = 165;
const MODAL_CLOSE_EASING = 'cubic-bezier(0.32, 0.72, 0, 1)';

// Module-level LIFO modal stack + ref-counted body scroll lock
const activeModalStack: symbol[] = [];
let scrollLockCount = 0;
let savedOverflow = '';
let savedPaddingRight = '';

function acquireScrollLock(): void {
  if (typeof document === 'undefined') return;
  scrollLockCount += 1;
  if (scrollLockCount !== 1) return;
  const docEl = document.documentElement;
  const scrollbarW = Math.max(0, window.innerWidth - docEl.clientWidth);
  if (scrollbarW === 0 && docEl.scrollHeight <= docEl.clientHeight) {
    return;
  }
  savedOverflow = docEl.style.overflow;
  savedPaddingRight = docEl.style.paddingRight;
  docEl.style.overflow = 'hidden';
  if (scrollbarW > 0) {
    const computedPad = parseFloat(getComputedStyle(docEl).paddingRight || '0') || 0;
    docEl.style.paddingRight = `${computedPad + scrollbarW}px`;
  }
}

function releaseScrollLock(): void {
  if (typeof document === 'undefined' || scrollLockCount === 0) return;
  scrollLockCount -= 1;
  if (scrollLockCount === 0) {
    const docEl = document.documentElement;
    docEl.style.overflow = savedOverflow;
    docEl.style.paddingRight = savedPaddingRight;
  }
}

export function useRetainedModalValue<T>(value: T | null | undefined): T | null {
  const ref = useRef<T | null>(value ?? null);
  if (value !== null && value !== undefined) {
    ref.current = value;
  }
  return value ?? ref.current;
}

export interface KineticModalShellProps {
  isOpen: boolean;
  onClose: () => void;
  onExited?: () => void;
  children: React.ReactNode;
  triggerRef?: React.RefObject<HTMLElement | null>;
  originElement?: HTMLElement | null;
  maxWidthClass?: string;
  zIndexClass?: string;
  alignment?: 'center' | 'top';
  fullscreen?: boolean;
  closeOnScrimClick?: boolean;
  closeOnEscape?: boolean;
  role?: 'dialog' | 'alertdialog';
  ariaLabel?: string;
  ariaLabelledBy?: string;
  scrimClassName?: string;
  dialogClassName?: string;
  dir?: 'ltr' | 'rtl';
  dataTheme?: string;
  restoreFocusOnClose?: boolean;
  keepMounted?: boolean;
  isPrintModal?: boolean;
}

export const KineticModalShell: React.FC<KineticModalShellProps> = ({
  isOpen,
  onClose,
  onExited,
  children,
  triggerRef,
  originElement,
  maxWidthClass = 'max-w-lg',
  zIndexClass = 'z-[9990]',
  alignment = 'center',
  fullscreen = false,
  closeOnScrimClick = true,
  closeOnEscape = true,
  role = 'dialog',
  ariaLabel,
  ariaLabelledBy,
  scrimClassName = 'bg-black/50 dark:bg-black/68',
  dialogClassName = '',
  dir,
  dataTheme,
  restoreFocusOnClose = true,
  keepMounted = false,
  isPrintModal = false,
}) => {
  const modalTokenRef = useRef<symbol>(Symbol('kinetic-modal'));
  const scrimRef = useRef<HTMLDivElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const springRef = useRef<Sp | null>(null);
  const lifecycleRef = useRef<'closed' | 'opening' | 'open' | 'closing'>('closed');
  const openedAtRef = useRef<number>(0);
  const scrimMouseDownRef = useRef<boolean>(false);
  const openerElRef = useRef<HTMLElement | null>(null);
  const reducedTimerRef = useRef<number | null>(null);
  const closeAnimsRef = useRef<Animation[]>([]);
  const hasLockedScrollRef = useRef<boolean>(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const onExitedRef = useRef(onExited);
  onExitedRef.current = onExited;

  const [morphHoldActive, setMorphHoldActive] = useState<boolean>(false);
  const morphBridgeRef = useRef<ModalMorphShellBridge | null>(null);
  const retainedChildrenRef = useRef<React.ReactNode>(children);
  const forceClosedRef = useRef<boolean>(false);
  const prevIsOpenRef = useRef<boolean>(isOpen);

  const prevIsOpen = prevIsOpenRef.current;

  if (isOpen) {
    forceClosedRef.current = false;
    retainedChildrenRef.current = children;
    if (morphHoldActive) {
      setMorphHoldActive(false);
    }
  } else if (
    prevIsOpen &&
    !isOpen &&
    !morphHoldActive &&
    !forceClosedRef.current &&
    morphBridgeRef.current?.shouldHoldClose()
  ) {
    setMorphHoldActive(true);
  }

  const effectiveIsOpen = isOpen || morphHoldActive;
  const [shouldRender, setShouldRender] = useState<boolean>(effectiveIsOpen);
  if (effectiveIsOpen && !shouldRender) {
    setShouldRender(true);
  }

  if (!springRef.current) {
    springRef.current = new Sp(0, MODAL_SPRING_COEFFS);
  }

  const cancelCloseAnims = useCallback(() => {
    const anims = closeAnimsRef.current;
    if (anims.length > 0) {
      for (let i = 0; i < anims.length; i++) {
        anims[i].cancel();
      }
      anims.length = 0;
    }
  }, []);

  const clearReducedTimer = useCallback(() => {
    if (reducedTimerRef.current !== null) {
      window.clearTimeout(reducedTimerRef.current);
      reducedTimerRef.current = null;
    }
  }, []);

  const finishClose = useCallback(() => {
    const wasClosing = lifecycleRef.current === 'closing';
    clearReducedTimer();
    cancelCloseAnims();
    const scrim = scrimRef.current;
    const dialog = dialogRef.current;
    const s = springRef.current;
    if (s) {
      s.t = 0;
      s.snap();
    }
    if (scrim) {
      scrim.removeAttribute('data-closing');
      scrim.removeAttribute('data-animating');
      scrim.style.opacity = '0';
      scrim.style.pointerEvents = 'none';
      scrim.style.willChange = '';
      scrim.style.transition = '';
      if (keepMounted) {
        scrim.style.visibility = 'hidden';
      }
    }
    if (dialog) {
      dialog.style.willChange = '';
      dialog.style.transformOrigin = 'center center';
      dialog.style.transform = `scale3d(${KINETIC_MODAL_START_SCALE}, ${KINETIC_MODAL_START_SCALE}, 1)`;
    }
    lifecycleRef.current = 'closed';

    // Release scroll lock AFTER exit completes so the page never reflows mid-animation
    if (hasLockedScrollRef.current) {
      hasLockedScrollRef.current = false;
      releaseScrollLock();
    }

    if (!keepMounted) {
      setShouldRender(false);
    }

    // Restore opener focus gently after exit completes (zero mid-close getComputedStyle/focus hitch)
    if (wasClosing && restoreFocusOnClose && openerElRef.current && openerElRef.current.isConnected) {
      const opener = openerElRef.current;
      requestAnimationFrame(() => {
        if (!opener.isConnected) return;
        const cs = getComputedStyle(opener);
        if (cs.visibility !== 'hidden' && cs.display !== 'none') {
          opener.focus({ preventScroll: true });
        }
      });
    }

    if (wasClosing) {
      onExitedRef.current?.();
    }
  }, [clearReducedTimer, cancelCloseAnims, keepMounted, restoreFocusOnClose]);

  const forceImmediateClose = useCallback(() => {
    forceClosedRef.current = true;
    morphBridgeRef.current?.forceReleaseCloseHold();
    setMorphHoldActive(false);
    onCloseRef.current();
  }, []);

  const releaseMorphCloseHold = useCallback(() => {
    setMorphHoldActive(false);
  }, []);

  const forceCloseFromChild = useCallback(() => {
    forceClosedRef.current = true;
    setMorphHoldActive(false);
    onCloseRef.current();
  }, []);

  // LIFO Escape + modal stack registration
  useEffect(() => {
    const token = modalTokenRef.current;
    if (!effectiveIsOpen) {
      const idx = activeModalStack.indexOf(token);
      if (idx !== -1) activeModalStack.splice(idx, 1);
      return;
    }
    if (!activeModalStack.includes(token)) {
      activeModalStack.push(token);
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (!closeOnEscape || e.key !== 'Escape') return;
      if (activeModalStack[activeModalStack.length - 1] !== token) return;
      if (typeof document !== 'undefined' && document.querySelector('[data-atr-popover-open="true"]')) {
        return;
      }
      e.stopPropagation();
      forceImmediateClose();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      const idx = activeModalStack.indexOf(token);
      if (idx !== -1) activeModalStack.splice(idx, 1);
    };
  }, [effectiveIsOpen, closeOnEscape, forceImmediateClose]);

  // Cleanup scroll lock & spring on unmount
  useEffect(() => {
    return () => {
      clearReducedTimer();
      cancelCloseAnims();
      if (hasLockedScrollRef.current) {
        hasLockedScrollLockRefSafe();
      }
      springRef.current?.destroy();
      springRef.current = null;
    };
    function hasLockedScrollLockRefSafe() {
      hasLockedScrollRef.current = false;
      releaseScrollLock();
    }
  }, [clearReducedTimer, cancelCloseAnims]);

  // Frame loop subscription (useLayoutEffect ensures registration precedes wake() on frame 1)
  useLayoutEffect(() => {
    if (!shouldRender) return;

    const draw = () => {
      const st = lifecycleRef.current;
      // Closing runs on its own zero-bounce compositor WAAPI exit animation
      if (st === 'closed' || st === 'closing' || checkReducedMotion()) return;
      const scrim = scrimRef.current;
      const dialog = dialogRef.current;
      const s = springRef.current;
      if (!scrim || !dialog || !s) return;
      if (st === 'open' && Math.abs(s.t - s.x) < KINETIC_MODAL_SETTLE_EPSILON && Math.abs(s.v) < KINETIC_MODAL_SETTLE_EPSILON) {
        return;
      }

      const metrics = computeKineticModalMetrics(s.x, false);
      scrim.style.opacity = metrics.opacity.toFixed(4);
      if (!fullscreen) {
        dialog.style.transform = `scale3d(${metrics.scale.toFixed(4)}, ${metrics.scale.toFixed(4)}, 1)`;
      }
    };

    const cleanup = () => {
      const st = lifecycleRef.current;
      if (st === 'closed' || st === 'closing' || checkReducedMotion()) return;
      const scrim = scrimRef.current;
      const dialog = dialogRef.current;
      const s = springRef.current;
      if (!scrim || !dialog || !s) return;

      const isSettledOpen =
        st === 'opening' &&
        s.t === 100 &&
        Math.abs(100 - s.x) < KINETIC_MODAL_SETTLE_EPSILON &&
        Math.abs(s.v) < KINETIC_MODAL_SETTLE_EPSILON;

      if (isSettledOpen) {
        s.snap();
        scrim.removeAttribute('data-animating');
        scrim.style.opacity = '1';
        scrim.style.willChange = '';
        dialog.style.transform = 'none';
        dialog.style.willChange = '';
        dialog.setAttribute('data-settled', 'true');
        lifecycleRef.current = 'open';
      }
    };

    const unsubDraw = subscribeFrame(draw);
    const unsubClean = subscribeCleanup(cleanup);
    return () => {
      unsubDraw();
      unsubClean();
    };
  }, [shouldRender, fullscreen, finishClose]);

  // Open / Close lifecycle orchestration
  useLayoutEffect(() => {
    prevIsOpenRef.current = isOpen;
    if (!shouldRender) return;
    const scrim = scrimRef.current;
    const dialog = dialogRef.current;
    const s = springRef.current;
    if (!scrim || !dialog || !s) return;

    if (effectiveIsOpen) {
      const st = lifecycleRef.current;
      if (st === 'opening' || st === 'open') return;

      morphBridgeRef.current?.resetOnOpen();
      clearReducedTimer();
      cancelCloseAnims();
      scrim.removeAttribute('data-closing');

      // Measure trigger & dialog BEFORE mutating documentElement overflow so root layout stays clean
      const origin = resolveModalOrigin(triggerRef?.current ?? originElement ?? null);
      if (st === 'closed') {
        openerElRef.current = origin.element;
      }
      openedAtRef.current = performance.now();
      scrimMouseDownRef.current = false;

      if (!fullscreen) {
        // Measure unscaled 1x layout box before applying start scale
        const prevTransform = dialog.style.transform;
        const needsClear = Boolean(prevTransform && prevTransform !== 'none');
        if (needsClear) dialog.style.transform = 'none';
        const dRect = dialog.getBoundingClientRect();
        dialog.style.transformOrigin = computeKineticModalTransformOrigin(
          origin.rect,
          dRect,
          window.innerWidth,
          window.innerHeight
        );
        if (needsClear) dialog.style.transform = prevTransform;
      } else {
        dialog.style.transformOrigin = 'center center';
      }

      if (!hasLockedScrollRef.current) {
        hasLockedScrollRef.current = true;
        acquireScrollLock();
      }

      scrim.style.visibility = 'visible';
      scrim.style.pointerEvents = 'auto';
      dialog.removeAttribute('data-settled');

      const instant = checkInstantMotion();
      const reduced = checkReducedMotion();

      if (instant) {
        lifecycleRef.current = 'open';
        scrim.removeAttribute('data-animating');
        scrim.style.transition = '';
        scrim.style.willChange = '';
        scrim.style.opacity = '1';
        dialog.style.transform = 'none';
        dialog.style.willChange = '';
        dialog.setAttribute('data-settled', 'true');
        s.x = 100;
        s.v = 0;
        s.t = 100;
      } else if (reduced) {
        lifecycleRef.current = 'opening';
        scrim.setAttribute('data-animating', 'true');
        scrim.style.willChange = 'opacity';
        scrim.style.transition = `opacity ${REDUCED_FADE_MS}ms linear`;
        scrim.style.opacity = st === 'closing' ? scrim.style.opacity : '0';
        dialog.style.transform = 'none';
        dialog.style.willChange = '';
        s.x = 100;
        s.v = 0;
        s.t = 100;
        requestAnimationFrame(() => {
          if (scrimRef.current) scrimRef.current.style.opacity = '1';
        });
        reducedTimerRef.current = window.setTimeout(() => {
          reducedTimerRef.current = null;
          if (lifecycleRef.current === 'opening') {
            if (scrimRef.current) {
              scrimRef.current.removeAttribute('data-animating');
              scrimRef.current.style.willChange = '';
              scrimRef.current.style.transition = '';
            }
            dialogRef.current?.setAttribute('data-settled', 'true');
            lifecycleRef.current = 'open';
          }
        }, REDUCED_FADE_MS);
      } else {
        lifecycleRef.current = 'opening';
        scrim.setAttribute('data-animating', 'true');
        scrim.style.transition = '';
        scrim.style.willChange = 'opacity';
        dialog.style.willChange = fullscreen ? '' : 'transform';

        if (st === 'closed') {
          s.x = 0;
          s.v = 0;
          scrim.style.opacity = '0';
          dialog.style.transform = fullscreen
            ? 'none'
            : `scale3d(${KINETIC_MODAL_START_SCALE}, ${KINETIC_MODAL_START_SCALE}, 1)`;
        }
        s.setTarget(100);
        wake();
      }
    } else if (lifecycleRef.current === 'opening' || lifecycleRef.current === 'open') {
      clearReducedTimer();
      cancelCloseAnims();
      lifecycleRef.current = 'closing';
      scrim.setAttribute('data-closing', 'true');
      scrim.setAttribute('data-animating', 'true');
      scrim.style.pointerEvents = 'none';
      dialog.removeAttribute('data-settled');

      const instant = checkInstantMotion();
      const reduced = checkReducedMotion();
      if (instant) {
        finishClose();
      } else if (reduced) {
        scrim.style.willChange = 'opacity';
        scrim.style.transition = `opacity ${REDUCED_FADE_MS}ms linear`;
        scrim.style.opacity = '0';
        s.t = 0;
        s.snap();
        reducedTimerRef.current = window.setTimeout(() => {
          reducedTimerRef.current = null;
          if (lifecycleRef.current === 'closing') {
            finishClose();
          }
        }, REDUCED_FADE_MS);
      } else {
        // Freeze spring immediately so exit runs purely on GPU-composited WAAPI (zero bounce, zero lag)
        const currentOpacity = clampOpacity(parseFloat(scrim.style.opacity || '1'));
        const currentScale = Math.min(1, Math.max(0.92, computeKineticModalMetrics(s.x || 100, false).scale));
        s.t = 0;
        s.snap();

        scrim.style.transition = '';
        scrim.style.willChange = 'opacity';
        dialog.style.willChange = fullscreen ? '' : 'transform';
        dialog.style.transformOrigin = 'center center';

        if (typeof scrim.animate === 'function' && typeof dialog.animate === 'function') {
          const scrimAnim = scrim.animate(
            [{ opacity: currentOpacity }, { opacity: 0 }],
            { duration: MODAL_CLOSE_DURATION_MS, easing: MODAL_CLOSE_EASING, fill: 'forwards' }
          );
          const dialogAnim = fullscreen
            ? null
            : dialog.animate(
                [
                  { transform: `scale3d(${currentScale}, ${currentScale}, 1) translate3d(0, 0, 0)` },
                  { transform: 'scale3d(0.955, 0.955, 1) translate3d(0, 8px, 0)' },
                ],
                { duration: MODAL_CLOSE_DURATION_MS, easing: MODAL_CLOSE_EASING, fill: 'forwards' }
              );

          closeAnimsRef.current.push(scrimAnim);
          if (dialogAnim) closeAnimsRef.current.push(dialogAnim);

          let completed = false;
          const finalize = () => {
            if (completed || lifecycleRef.current !== 'closing') return;
            completed = true;
            finishClose();
          };
          scrimAnim.onfinish = finalize;
          // Deterministic safety fallback if a background tab throttles animation completion
          reducedTimerRef.current = window.setTimeout(finalize, MODAL_CLOSE_DURATION_MS + 45);
        } else {
          // Graceful fallback if Web Animations API is unavailable
          scrim.style.transition = `opacity ${MODAL_CLOSE_DURATION_MS}ms ${MODAL_CLOSE_EASING}`;
          dialog.style.transition = `transform ${MODAL_CLOSE_DURATION_MS}ms ${MODAL_CLOSE_EASING}`;
          scrim.style.opacity = '0';
          if (!fullscreen) {
            dialog.style.transform = 'scale3d(0.955, 0.955, 1) translate3d(0, 8px, 0)';
          }
          reducedTimerRef.current = window.setTimeout(() => {
            reducedTimerRef.current = null;
            if (lifecycleRef.current === 'closing') {
              dialog.style.transition = '';
              finishClose();
            }
          }, MODAL_CLOSE_DURATION_MS + 20);
        }
      }
    }

    function clampOpacity(v: number): number {
      return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1;
    }
  }, [
    effectiveIsOpen,
    shouldRender,
    triggerRef,
    originElement,
    fullscreen,
    clearReducedTimer,
    cancelCloseAnims,
    finishClose,
  ]);

  if (!shouldRender && !keepMounted) return null;

  const alignClasses = fullscreen
    ? ''
    : alignment === 'top'
    ? 'items-start justify-center pt-[var(--s8,48px)] sm:pt-[calc(var(--s8,48px)*2)] p-[var(--s4,16px)]'
    : 'items-center justify-center p-4';

  const modalContent = morphHoldActive ? retainedChildrenRef.current : children;

  const node = (
      <div
      ref={scrimRef}
      data-kinetic-scrim="true"
      data-print-modal={isPrintModal ? 'true' : undefined}
      data-theme={dataTheme}
      dir={dir}
      className={`kinetic-modal-scrim fixed inset-0 ${zIndexClass} flex ${alignClasses} ${scrimClassName} select-none print:static print:bg-white print:p-0 print:opacity-100 print:z-auto`}
      style={{
        opacity: 0,
        pointerEvents: 'none',
        visibility: !shouldRender && keepMounted ? 'hidden' : 'visible',
      }}
      aria-hidden={!effectiveIsOpen}
      onMouseDown={(e) => {
        scrimMouseDownRef.current = e.target === scrimRef.current;
      }}
      onMouseUp={(e) => {
        if (!closeOnScrimClick) {
          scrimMouseDownRef.current = false;
          return;
        }
        const onScrim = e.target === scrimRef.current;
        const ok =
          scrimMouseDownRef.current &&
          onScrim &&
          performance.now() - openedAtRef.current >= SCRIM_CLICK_GUARD_MS;
        scrimMouseDownRef.current = false;
        if (ok) forceImmediateClose();
      }}
    >
      <div
        ref={dialogRef}
        role={role}
        aria-modal="true"
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        data-kinetic-modal-dialog="true"
        data-fullscreen={fullscreen ? 'true' : undefined}
        className={`kinetic-modal-dialog relative ${
          fullscreen ? 'w-full h-full' : `w-full ${maxWidthClass}`
        } select-text print:max-w-none print:transform-none print:shadow-none ${dialogClassName}`}
        onClick={(e) => e.stopPropagation()}
      >
        <ModalMorphProvider
          isOpen={effectiveIsOpen}
          dialogRef={dialogRef}
          onReleaseCloseHold={releaseMorphCloseHold}
          onForceImmediateClose={forceCloseFromChild}
          bridgeRef={morphBridgeRef}
        >
          {modalContent}
        </ModalMorphProvider>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(node, document.body) : node;
};
