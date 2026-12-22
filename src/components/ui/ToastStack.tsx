import React, { useEffect, useRef, useState } from "react";
import { motion } from "@/atrium/motion/env";
import {
  Check,
  Info,
  AlertTriangle,
  X,
  Undo2,
  Loader2,
  HardDriveUpload,
  AlertOctagon,
  Wifi,
} from "lucide-react";
import {
  useAtriumSelector,
  shallowEqualObjects,
  beginToastExit,
  pauseToast,
  resumeToast,
} from "../../services/store";
import { getUndoButtonLabel } from "../../services/undoEngine";
import { BusinessCategory, SupportedLanguage, ToastSyncStatus, ToastType } from "../../types/index";

export type ToastKind = ToastType;

export interface StackToastItem {
  id: string;
  kind: ToastKind;
  title: string;
  body: string;
  action?: string;
  onAction?: () => void;
  category?: BusinessCategory;
}

// Maintained for backward compatibility with existing tests/references
export const SALON_NOTIFICATION_POOLS: Record<string, any[]> = { en: [], fr: [], ar: [] };
export const CATEGORY_NOTIFICATION_POOLS: Record<string, any[]> = {};

export interface ToastStackProps {
  className?: string;
  peek?: number;
  gap?: number;
  corner?: number;
  suppressed?: boolean;
}

function getSyncPillTag(syncStatus: ToastSyncStatus | undefined, lang: SupportedLanguage): string | null {
  switch (syncStatus) {
    case "saving":
      return lang === "ar" ? "جارٍ الحفظ..." : lang === "fr" ? "Enregistrement..." : "Saving...";
    case "synced":
      return lang === "ar" ? "تمت المزامنة" : lang === "fr" ? "Cloud OK" : "Synced";
    case "local":
      return lang === "ar" ? "محفوظ محلياً" : lang === "fr" ? "Local · En file" : "Saved locally";
    case "conflict":
      return lang === "ar" ? "تعارض" : lang === "fr" ? "Conflit" : "Conflict";
    case "error":
      return lang === "ar" ? "فشل الحفظ" : lang === "fr" ? "Échec" : "Failed";
    default:
      return null;
  }
}

type ToastIconTone = "neutral" | "success" | "warning" | "danger";

function getToastIconTone(
  syncStatus: ToastSyncStatus | undefined,
  toastType: ToastType | undefined
): ToastIconTone {
  if (syncStatus === "synced") return "success";
  if (syncStatus === "local" || syncStatus === "conflict") return "warning";
  if (syncStatus === "error") return "danger";
  if (syncStatus === "saving") return "neutral";
  if (toastType === "success") return "success";
  if (toastType === "warning") return "warning";
  if (toastType === "error") return "danger";
  return "neutral";
}

export const ToastStack: React.FC<ToastStackProps> = ({ className = "", suppressed = false }) => {
  const { toasts, language } = useAtriumSelector(
    (s) => ({ toasts: s.toasts, language: s.language }),
    shallowEqualObjects
  );

  const activeToast = toasts && toasts.length > 0 ? toasts[0] : null;
  const activeKey = activeToast ? activeToast.opId || activeToast.id : null;
  const [enteredKey, setEnteredKey] = useState<string | null>(null);
  const [isAnimating, setIsAnimating] = useState(false);
  const animTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (animTimerRef.current !== null) {
      window.clearTimeout(animTimerRef.current);
      animTimerRef.current = null;
    }
    if (!activeKey || suppressed) {
      setEnteredKey(null);
      setIsAnimating(false);
      return;
    }
    const skipMotion =
      typeof document === "undefined" ||
      motion.reduced ||
      motion.instant ||
      document.documentElement.getAttribute("data-atr-motion") === "off";
    if (skipMotion) {
      setEnteredKey(activeKey);
      setIsAnimating(false);
      return;
    }

    let raf2: number | null = null;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        setEnteredKey(activeKey);
        setIsAnimating(true);
        const openMs = parseFloat(
          getComputedStyle(document.documentElement).getPropertyValue("--toast-open").trim()
        );
        if (Number.isFinite(openMs) && openMs > 0) {
          animTimerRef.current = window.setTimeout(() => {
            setIsAnimating(false);
            animTimerRef.current = null;
          }, openMs);
        } else {
          setIsAnimating(false);
        }
      });
    });

    return () => {
      cancelAnimationFrame(raf1);
      if (raf2 !== null) cancelAnimationFrame(raf2);
      if (animTimerRef.current !== null) {
        window.clearTimeout(animTimerRef.current);
        animTimerRef.current = null;
      }
    };
  }, [activeKey, suppressed]);

  if (suppressed || !activeToast) return null;

  const isOpen = enteredKey === activeKey && !activeToast.isExiting;
  const showWillChange = isAnimating || Boolean(activeToast.isExiting);
  const isUndo = Boolean(activeToast.hasUndo && activeToast.onUndo);
  const isSaving = activeToast.syncStatus === "saving";
  const undoText = activeToast.undoLabel || getUndoButtonLabel(language);
  const displayMessage = activeToast.message || activeToast.title;
  const durationMs = activeToast.duration ?? (isUndo ? 6000 : 3000);
  const syncTag =
    activeToast.opId === "network_health"
      ? null
      : getSyncPillTag(activeToast.syncStatus, language);
  const iconTone = getToastIconTone(activeToast.syncStatus, activeToast.type);

  const renderStatusIcon = () => {
    if (activeToast.syncStatus === "saving") {
      return <Loader2 size={20} strokeWidth={1.8} aria-hidden="true" className="animate-spin" />;
    }
    if (activeToast.syncStatus === "local") {
      return <HardDriveUpload size={20} strokeWidth={1.8} aria-hidden="true" />;
    }
    if (activeToast.syncStatus === "conflict") {
      return <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" />;
    }
    if (activeToast.syncStatus === "error") {
      return <AlertOctagon size={20} strokeWidth={1.8} aria-hidden="true" />;
    }

    if (activeToast.opId === "network_health" && activeToast.type === "warning") {
      return <Wifi size={20} strokeWidth={1.8} aria-hidden="true" />;
    }

    switch (activeToast.type) {
      case "success":
        return <Check size={20} strokeWidth={1.8} aria-hidden="true" />;
      case "error":
        return <X size={20} strokeWidth={1.8} aria-hidden="true" />;
      case "warning":
        return <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" />;
      case "info":
      default:
        return <Info size={20} strokeWidth={1.8} aria-hidden="true" />;
    }
  };

  return (
    <aside
      aria-label="Action feedback notifications"
      aria-live="polite"
      className={`atrium-toast-container select-none ${className}`}
    >
      <div
        key={activeKey || activeToast.id}
        role="status"
        data-toast-id={activeToast.id}
        data-sync-status={activeToast.syncStatus || "none"}
        data-has-undo={isUndo ? "true" : "false"}
        data-open={isOpen ? "true" : "false"}
        data-animating={showWillChange ? "true" : undefined}
        className={`atrium-toast-card ${isOpen ? "is-open" : ""} ${activeToast.isExiting ? "exiting" : ""}`}
        onMouseEnter={() => pauseToast(activeToast.id)}
        onMouseLeave={() => resumeToast(activeToast.id)}
      >
        <div className="atrium-toast-row">
          {/* Col 0: Live Sync / Status Icon */}
          <span
            className="atrium-toast-icon"
            data-tone={iconTone}
            aria-hidden="true"
          >
            {renderStatusIcon()}
          </span>

          {/* Col 1: Message Text + Inline Sync State */}
          <span className="atrium-toast-msg flex items-center gap-1.5" title={displayMessage}>
            <span className="truncate">{displayMessage}</span>
            {syncTag && (
              <span
                className="atrium-sync-tag tabular-nums"
                data-sync-status={activeToast.syncStatus || "none"}
              >
                {syncTag}
              </span>
            )}
          </span>

          {/* Col 2: Inline Undo / Optional Action Button */}
          {isUndo ? (
            <button
              type="button"
              data-no-liquid="true"
              className="atrium-undo-btn"
              onClick={async (e) => {
                e.stopPropagation();
                const undoFn = activeToast.onUndo;
                beginToastExit(activeToast.id);
                if (undoFn) {
                  await undoFn();
                }
              }}
            >
              <Undo2 size={16} strokeWidth={2} aria-hidden="true" />
              <span>{undoText}</span>
            </button>
          ) : activeToast.action ? (
            <button
              type="button"
              data-no-liquid="true"
              className="atrium-undo-btn"
              onClick={async (e) => {
                e.stopPropagation();
                const act = activeToast.action;
                beginToastExit(activeToast.id);
                if (act?.onClick) {
                  await act.onClick();
                }
              }}
            >
              <span>{activeToast.action.label}</span>
            </button>
          ) : (
            <span aria-hidden="true" />
          )}

          {/* Col 3: Dismiss (×) Button */}
          <button
            type="button"
            data-no-liquid="true"
            className="atrium-dismiss-btn"
            onClick={(e) => {
              e.stopPropagation();
              beginToastExit(activeToast.id);
            }}
            title={language === "ar" ? "إغلاق" : language === "fr" ? "Fermer" : "Dismiss"}
            aria-label={language === "ar" ? "إغلاق التنبيه" : language === "fr" ? "Fermer la notification" : "Dismiss notification"}
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        {/* Row 1: Burning Fuse Bar (pauses while still saving to cloud) */}
        {isUndo && !isSaving && (
          <div className="atrium-fuse-track" aria-hidden="true">
            <div
              className={`atrium-fuse-bar ${activeToast.isPaused ? "paused" : ""}`}
              style={{ animationDuration: `${durationMs}ms` }}
            />
          </div>
        )}
      </div>
    </aside>
  );
};

export default ToastStack;
