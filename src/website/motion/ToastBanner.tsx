import React, { useEffect, useRef } from 'react';
import { MOTION_DURATIONS_MS } from '../resources/motionTokens';

export interface SiteToastItem {
  id: string;
  message: string;
  undoLabel?: string;
  onUndo?: () => void;
  exiting?: boolean;
}

interface ToastBannerProps {
  toasts: SiteToastItem[];
  onDismiss: (id: string) => void;
}

/**
 * `.tsts` + `.ts` toast stack matching exact 3200ms auto-dismiss + .out slide-out + bottom progress bar.
 */
export const ToastBanner: React.FC<ToastBannerProps> = ({ toasts, onDismiss }) => {
  const timersRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    const activeIds = new Set(toasts.filter((t) => !t.exiting).map((t) => t.id));

    for (const [id, timerId] of timersRef.current.entries()) {
      if (!activeIds.has(id)) {
        window.clearTimeout(timerId);
        timersRef.current.delete(id);
      }
    }

    for (const toast of toasts) {
      if (!toast.exiting && !timersRef.current.has(toast.id)) {
        const timerId = window.setTimeout(() => {
          timersRef.current.delete(toast.id);
          onDismiss(toast.id);
        }, MOTION_DURATIONS_MS.toastDuration);
        timersRef.current.set(toast.id, timerId);
      }
    }
  }, [toasts, onDismiss]);

  useEffect(() => {
    const map = timersRef.current;
    return () => {
      for (const timerId of map.values()) {
        window.clearTimeout(timerId);
      }
      map.clear();
    };
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div id="tsts" className="tsts" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`ts ${toast.exiting ? 'out' : ''}`}>
          <span>{toast.message}</span>
          {toast.onUndo && toast.undoLabel && (
            <button
              type="button"
              onClick={() => {
                toast.onUndo?.();
                onDismiss(toast.id);
              }}
            >
              {toast.undoLabel}
            </button>
          )}
        </div>
      ))}
    </div>
  );
};
