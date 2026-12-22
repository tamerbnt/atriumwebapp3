import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef } from 'react';
import { MorphBody, MIN_SYNC_SPIN_MS, motion } from './index';

/* ------------------------------------------------------------------ global validation / error bridge */

type ValidationFeedbackType = 'error' | 'warning';
type FeedbackListener = (type: ValidationFeedbackType) => void;

const feedbackListeners = new Set<FeedbackListener>();
let validationErrorEpoch = 0;

export function getValidationErrorEpoch(): number {
  return validationErrorEpoch;
}

/**
 * Synchronous signal called by `showToast` (when type is error/warning) or modal validation guards
 * so an active morph button aborts spin immediately and performs an exaggerated spring shake.
 */
export function notifyModalActionFeedback(type: ValidationFeedbackType = 'error'): void {
  validationErrorEpoch += 1;
  feedbackListeners.forEach((listener) => {
    try {
      listener(type);
    } catch {
      // keep feedback dispatch resilient
    }
  });
}

export const notifyModalValidationError = () => notifyModalActionFeedback('error');

export function subscribeModalActionFeedback(listener: FeedbackListener): () => void {
  feedbackListeners.add(listener);
  return () => {
    feedbackListeners.delete(listener);
  };
}

/* ------------------------------------------------------------------ DOM error signal inspection */

export const SEMANTIC_ERROR_SELECTOR = [
  '[aria-invalid="true"]',
  '[data-invalid="true"]',
  '[role="alert"]',
  '[data-atr-error="true"]',
].join(',');

export const COLOR_ERROR_SELECTOR = [
  '.text-red-500',
  '.text-red-600',
  '.text-red-700',
  '.text-rose-500',
  '.text-rose-600',
  '.text-rose-700',
].join(',');

export const ERROR_SIGNAL_SELECTOR = `${SEMANTIC_ERROR_SELECTOR},${COLOR_ERROR_SELECTOR}`;

function isAdvisoryErrorNode(n: HTMLElement): boolean {
  if (n.getAttribute?.('data-atr-advisory') === 'true') return true;
  if (typeof n.closest === 'function' && n.closest('[data-atr-advisory="true"]')) return true;
  return false;
}

export function snapshotSemanticErrorSignals(root: HTMLElement | null): string {
  if (!root || typeof root.querySelectorAll !== 'function') return '';
  const nodes = root.querySelectorAll(SEMANTIC_ERROR_SELECTOR);
  if (!nodes || nodes.length === 0) return '';
  const parts: string[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i] as HTMLElement;
    if (isAdvisoryErrorNode(n)) continue;
    const tag = n.tagName || '';
    const aria =
      n.getAttribute?.('aria-invalid') ||
      n.getAttribute?.('data-invalid') ||
      n.getAttribute?.('role') ||
      n.getAttribute?.('data-atr-error') ||
      '';
    const txt = (n.textContent || '').trim().slice(0, 80);
    parts.push(`${tag}:${aria}:${txt}`);
  }
  return parts.join('|');
}

export function snapshotColorErrorSignals(root: HTMLElement | null): string {
  if (!root || typeof root.querySelectorAll !== 'function') return '';
  const nodes = root.querySelectorAll(COLOR_ERROR_SELECTOR);
  if (!nodes || nodes.length === 0) return '';
  const parts: string[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i] as HTMLElement;
    if (isAdvisoryErrorNode(n)) continue;
    const tag = n.tagName || '';
    const cls = typeof n.className === 'string' ? n.className : '';
    const txt = (n.textContent || '').trim().slice(0, 80);
    parts.push(`${tag}:${cls}:${txt}`);
  }
  return parts.join('|');
}

export function hasPostCommitValidationError(opts: {
  dialog: HTMLElement | null;
  startEpoch: number;
  currentEpoch?: number;
  initialColorSnap?: string;
}): boolean {
  const epochNow = opts.currentEpoch ?? validationErrorEpoch;
  if (epochNow !== opts.startEpoch) return true;
  if (snapshotSemanticErrorSignals(opts.dialog)) return true;
  const colorNow = snapshotColorErrorSignals(opts.dialog);
  if (colorNow && colorNow !== (opts.initialColorSnap ?? '')) return true;
  return false;
}

/* ------------------------------------------------------------------ context contract */

export interface ModalMorphController {
  readonly insideModal: boolean;
  beginMorph: (
    body: MorphBody,
    el: HTMLButtonElement,
    opts?: { externalHold?: boolean; stayOpen?: boolean },
  ) => void;
  finishMorphAsyncSuccess: (body: MorphBody, opts?: { stayOpen?: boolean }) => void;
  finishMorphError: (body: MorphBody) => void;
  syncExternalLoading: (body: MorphBody, loading: boolean, opts?: { stayOpen?: boolean }) => void;
  registerBodyCloseCallback: (body: MorphBody) => void;
  hasActiveMorph: () => boolean;
  requestImmediateClose: () => void;
}

const ModalMorphContext = createContext<ModalMorphController | null>(null);

export function useModalMorph(): ModalMorphController | null {
  return useContext(ModalMorphContext);
}

export interface ModalMorphProviderProps {
  isOpen: boolean;
  dialogRef: React.RefObject<HTMLElement | null>;
  onReleaseCloseHold: () => void;
  onForceImmediateClose?: () => void;
  bridgeRef?: React.MutableRefObject<ModalMorphShellBridge | null>;
  children: React.ReactNode;
}

export interface ModalMorphShellBridge {
  shouldHoldClose: () => boolean;
  forceReleaseCloseHold: () => void;
  resetOnOpen: () => void;
}

export const ModalMorphProvider: React.FC<ModalMorphProviderProps> = ({
  isOpen,
  dialogRef,
  onReleaseCloseHold,
  onForceImmediateClose,
  bridgeRef,
  children,
}) => {
  const activeBodyRef = useRef<MorphBody | null>(null);
  const startEpochRef = useRef<number>(validationErrorEpoch);
  const colorErrorSnapRef = useRef<string>('');
  const stayOpenRef = useRef<boolean>(false);
  const holdCloseRef = useRef<boolean>(false);
  const rafCheckRef = useRef<number | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);
  const onReleaseRef = useRef(onReleaseCloseHold);
  onReleaseRef.current = onReleaseCloseHold;
  const onForceCloseRef = useRef(onForceImmediateClose);
  onForceCloseRef.current = onForceImmediateClose;

  const clearPendingChecks = useCallback(() => {
    if (rafCheckRef.current !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafCheckRef.current);
      rafCheckRef.current = null;
    }
    if (fallbackTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
  }, []);

  const abortWithError = useCallback(
    (body?: MorphBody | null) => {
      clearPendingChecks();
      const target = body ?? activeBodyRef.current;
      holdCloseRef.current = false;
      activeBodyRef.current = null;
      if (target) {
        target.triggerError();
      }
    },
    [clearPendingChecks],
  );

  // Listen to synchronous global validation/error feedback toasts while modal is open
  useEffect(() => {
    if (!isOpen) return;
    const listener: FeedbackListener = () => {
      if (activeBodyRef.current) {
        abortWithError(activeBodyRef.current);
      }
    };
    feedbackListeners.add(listener);
    return () => {
      feedbackListeners.delete(listener);
    };
  }, [isOpen, abortWithError]);

  useEffect(() => {
    return () => {
      clearPendingChecks();
    };
  }, [clearPendingChecks]);

  const registerBodyCloseCallback = useCallback((body: MorphBody) => {
    body.setCallbacks({
      onDoneHoldComplete: () => {
        if (holdCloseRef.current) {
          holdCloseRef.current = false;
          if (activeBodyRef.current === body) {
            activeBodyRef.current = null;
          }
          onReleaseRef.current();
        } else if (activeBodyRef.current === body) {
          activeBodyRef.current = null;
        }
      },
      onPhaseChange: (phase) => {
        if (phase === 'idle' && activeBodyRef.current === body && !holdCloseRef.current) {
          activeBodyRef.current = null;
        }
      },
    });
  }, []);

  const verifyNoPostCommitValidationError = useCallback(
    (body: MorphBody): boolean => {
      if (
        hasPostCommitValidationError({
          dialog: dialogRef.current,
          startEpoch: startEpochRef.current,
          initialColorSnap: colorErrorSnapRef.current,
        })
      ) {
        abortWithError(body);
        return false;
      }
      return true;
    },
    [abortWithError, dialogRef],
  );

  const beginMorph = useCallback(
    (
      body: MorphBody,
      el: HTMLButtonElement,
      opts?: { externalHold?: boolean; stayOpen?: boolean },
    ) => {
      clearPendingChecks();
      registerBodyCloseCallback(body);

      if (activeBodyRef.current && activeBodyRef.current !== body) {
        activeBodyRef.current.resetImmediate();
      }

      activeBodyRef.current = body;
      holdCloseRef.current = false;
      stayOpenRef.current = Boolean(opts?.stayOpen);
      startEpochRef.current = validationErrorEpoch;
      colorErrorSnapRef.current = snapshotColorErrorSignals(dialogRef.current);

      // Attach one-shot capture listener on enclosing form to catch HTML5 constraint validation failures
      const form = el.form;
      let html5Invalid = false;
      const onInvalid = () => {
        html5Invalid = true;
        abortWithError(body);
      };
      if (form) {
        form.addEventListener('invalid', onInvalid, true);
      }

      body.startBusy({
        minSpinMs: MIN_SYNC_SPIN_MS,
        externalHold: opts?.externalHold,
      });

      const runCheck = () => {
        if (form) form.removeEventListener('invalid', onInvalid, true);
        if (html5Invalid || activeBodyRef.current !== body) return;
        if (!verifyNoPostCommitValidationError(body)) return;

        // If synchronous action didn't become externally held and no error arrived, mark ready for success once 350ms spin finishes
        if (!body.isExternallyHeld() && body.phase === 'busy') {
          body.markSuccess({
            closingModal: holdCloseRef.current && !stayOpenRef.current,
          });
        }
      };

      // Defer one microtask + animation frame so React click/submit commits & setError() flush before checking
      Promise.resolve().then(() => {
        if (html5Invalid) return;
        if (typeof requestAnimationFrame === 'function') {
          rafCheckRef.current = requestAnimationFrame(() => {
            rafCheckRef.current = null;
            runCheck();
          });
        } else {
          runCheck();
        }
      });

      // Instant-motion fallback safety if animation frames aren't driven (e.g. headless)
      if (motion.instant && typeof window !== 'undefined') {
        fallbackTimerRef.current = window.setTimeout(() => {
          fallbackTimerRef.current = null;
          runCheck();
        }, 0);
      }
    },
    [clearPendingChecks, registerBodyCloseCallback, dialogRef, abortWithError, verifyNoPostCommitValidationError],
  );

  const finishMorphAsyncSuccess = useCallback(
    (body: MorphBody, opts?: { stayOpen?: boolean }) => {
      registerBodyCloseCallback(body);
      if (!verifyNoPostCommitValidationError(body)) return;
      const closing = holdCloseRef.current && !(opts?.stayOpen || stayOpenRef.current);
      body.markSuccess({ closingModal: closing });
    },
    [registerBodyCloseCallback, verifyNoPostCommitValidationError],
  );

  const finishMorphError = useCallback(
    (body: MorphBody) => {
      abortWithError(body);
    },
    [abortWithError],
  );

  const syncExternalLoading = useCallback(
    (body: MorphBody, loading: boolean, opts?: { stayOpen?: boolean }) => {
      registerBodyCloseCallback(body);
      if (loading) {
        if (body.phase === 'idle') {
          activeBodyRef.current = body;
          startEpochRef.current = validationErrorEpoch;
          colorErrorSnapRef.current = snapshotColorErrorSignals(dialogRef.current);
          stayOpenRef.current = Boolean(opts?.stayOpen);
          body.startBusy({ minSpinMs: MIN_SYNC_SPIN_MS, externalHold: true });
        } else if (body.phase === 'busy') {
          body.setExternalHold(true);
        }
      } else if (body.phase === 'busy') {
        if (!verifyNoPostCommitValidationError(body)) return;
        const closing = holdCloseRef.current && !(opts?.stayOpen || stayOpenRef.current);
        body.releaseExternalHold({ closingModal: closing });
      }
    },
    [registerBodyCloseCallback, dialogRef, verifyNoPostCommitValidationError],
  );

  const hasActiveMorph = useCallback(() => {
    const b = activeBodyRef.current;
    return Boolean(b && (b.phase === 'busy' || b.phase === 'done' || b.phase === 'confirmed'));
  }, []);

  const requestImmediateClose = useCallback(() => {
    clearPendingChecks();
    holdCloseRef.current = false;
    const b = activeBodyRef.current;
    activeBodyRef.current = null;
    b?.resetImmediate();
    onForceCloseRef.current?.();
  }, [clearPendingChecks]);

  if (bridgeRef) {
    bridgeRef.current = {
      shouldHoldClose: () => {
        const b = activeBodyRef.current;
        if (!b) return false;
        if (b.phase !== 'busy' && b.phase !== 'done' && b.phase !== 'confirmed') return false;
        if (stayOpenRef.current) return false;
        if (validationErrorEpoch !== startEpochRef.current) {
          abortWithError(b);
          return false;
        }
        holdCloseRef.current = true;
        b.notifyClosing();
        return true;
      },
      forceReleaseCloseHold: () => {
        clearPendingChecks();
        holdCloseRef.current = false;
        const b = activeBodyRef.current;
        activeBodyRef.current = null;
        b?.resetImmediate();
      },
      resetOnOpen: () => {
        clearPendingChecks();
        holdCloseRef.current = false;
        if (activeBodyRef.current) {
          activeBodyRef.current.resetImmediate();
          activeBodyRef.current = null;
        }
      },
    };
  }

  const controller = useMemo<ModalMorphController>(
    () => ({
      insideModal: true,
      beginMorph,
      finishMorphAsyncSuccess,
      finishMorphError,
      syncExternalLoading,
      registerBodyCloseCallback,
      hasActiveMorph,
      requestImmediateClose,
    }),
    [
      beginMorph,
      finishMorphAsyncSuccess,
      finishMorphError,
      syncExternalLoading,
      registerBodyCloseCallback,
      hasActiveMorph,
      requestImmediateClose,
    ],
  );

  return <ModalMorphContext.Provider value={controller}>{children}</ModalMorphContext.Provider>;
};
