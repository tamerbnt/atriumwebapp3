import React, { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { useAtriumSelector } from "../../services/store";
import { useDissolveClear } from "../../hooks/useDissolveClear";

/* ══ Seek ═════════════════════════════════════════════════
   A search icon that becomes a search field, as one object.

   ONE OBJECT, NOT TWO. Everything here follows from that. The
   obvious build is an icon that fades out and an input that
   fades in, and it is obvious because it is easy — but two
   things swapping is never mistaken for one thing changing,
   however well the crossfade is tuned. So there is a single
   box whose WIDTH is the state, and the icon and the field
   are both inside it the whole time.

   Which turns the interesting problems into geometry rather
   than choreography:
   · The lens never moves relative to the box. It sits at a
     fixed left inset; the box grows around it.
   · The field slides slightly from left to right as the box opens.
*/

export interface SeekProps {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  className?: string;
  openWidth?: number;
  shutSize?: number;
  shape?: "capsule" | "squircle";
  squircleSize?: "ctl" | "ctl-sm" | "bar-ctl";
  variant?: "pill" | "ghost";
  onSearch?: (val: string) => void;
  autoFocusOnOpen?: boolean;
  containerRefExternal?: React.MutableRefObject<HTMLDivElement | null>;
  outsideIgnoreSelector?: string;
  onFocusChange?: (focused: boolean) => void;
  onArrowNavigate?: (delta: number) => void;
  onEnterKey?: (e: React.KeyboardEvent<HTMLInputElement>) => boolean | void;
  onEscapeKey?: () => boolean | void;
  ariaExpanded?: boolean;
  ariaControls?: string;
  ariaActiveDescendant?: string;
  ariaHasPopup?: React.AriaAttributes["aria-haspopup"];
  inputTestId?: string;
}

export const Seek: React.FC<SeekProps> = React.memo(({
  value,
  onChange,
  placeholder,
  className = "",
  openWidth = 260,
  shutSize = 40,
  shape = "capsule",
  squircleSize,
  variant = "pill",
  onSearch,
  autoFocusOnOpen = true,
  containerRefExternal,
  outsideIgnoreSelector,
  onFocusChange,
  onArrowNavigate,
  onEnterKey,
  onEscapeKey,
  ariaExpanded,
  ariaControls,
  ariaActiveDescendant,
  ariaHasPopup,
  inputTestId,
}) => {
  const language = useAtriumSelector((s) => s.language);
  const defaultPlaceholder = language === 'ar' ? 'بحث...' : language === 'fr' ? 'Rechercher...' : 'Search...';
  const effectivePlaceholder = placeholder !== undefined ? placeholder : defaultPlaceholder;
  const [isOpen, setIsOpen] = useState(Boolean(value && value.length > 0));
  const containerRef = useRef<HTMLDivElement | null>(null);
  const skinRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const busyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const valueRef = useRef(value);
  valueRef.current = value;

  const {
    isClearing,
    mirrorRef,
    placeholderRef,
    glowRef,
    triggerClear,
    cancelClear,
    handleClearButtonClick,
    clearButtonPointerProps,
  } = useDissolveClear({
    value,
    onClear: () => onChange(""),
    wrapRef: skinRef,
    inputRef,
  });

  const clearLabel =
    language === "ar"
      ? "مسح البحث"
      : language === "fr"
      ? "Effacer la recherche"
      : "Clear search";

  useEffect(() => {
    return () => {
      if (busyTimerRef.current) clearTimeout(busyTimerRef.current);
    };
  }, []);

  // If value is set externally, open automatically
  useEffect(() => {
    if (value && value.length > 0) {
      setIsOpen(true);
    }
  }, [value]);

  // Click outside to collapse if empty (only active while open)
  useEffect(() => {
    if (!isOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target || !document.contains(target)) return;
      if (
        outsideIgnoreSelector &&
        target instanceof Element &&
        target.closest(outsideIgnoreSelector)
      ) {
        return;
      }
      if (containerRef.current && !containerRef.current.contains(target)) {
        if (!valueRef.current || valueRef.current.trim().length === 0) {
          setIsOpen(false);
        }
        onFocusChange?.(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [isOpen, outsideIgnoreSelector, onFocusChange]);

  // Handle opening
  const handleOpen = () => {
    setIsOpen(true);
    if (autoFocusOnOpen) {
      requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
    }
  };

  const handleToggle = () => {
    if (isOpen) {
      if (!value || value.trim().length === 0) {
        setIsOpen(false);
        onFocusChange?.(false);
      } else {
        inputRef.current?.focus();
      }
    } else {
      handleOpen();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;

    if (e.key === "ArrowDown" && onArrowNavigate) {
      e.preventDefault();
      onArrowNavigate(1);
      return;
    }
    if (e.key === "ArrowUp" && onArrowNavigate) {
      e.preventDefault();
      onArrowNavigate(-1);
      return;
    }
    if (e.key === "Escape") {
      if (onEscapeKey && onEscapeKey() === true) {
        return;
      }
      if (value) {
        triggerClear();
      } else {
        setIsOpen(false);
        onFocusChange?.(false);
      }
    } else if (e.key === "Enter") {
      if (onEnterKey && onEnterKey(e) === true) {
        return;
      }
      if (onSearch) {
        onSearch(value);
      }
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    cancelClear();
    const val = e.target.value;
    onChange(val);

    // Pulse busy attribute on typing without triggering React re-renders
    if (containerRef.current) {
      containerRef.current.setAttribute("data-busy", "true");
    }
    if (busyTimerRef.current) clearTimeout(busyTimerRef.current);
    busyTimerRef.current = setTimeout(() => {
      if (containerRef.current) {
        containerRef.current.setAttribute("data-busy", "false");
      }
    }, 280);
  };

  // Dimensions
  const currentWidth = isOpen ? openWidth : shutSize;
  const lensSize = 16;
  const inset = Math.max(8, Math.round((shutSize - lensSize) / 2));
  const say = isOpen ? 1 : 0;

  const isSquircle = shape === "squircle";
  const sqToken = isSquircle
    ? squircleSize ?? (shutSize <= 34 ? "ctl-sm" : "ctl")
    : undefined;

  return (
    <div
      ref={(el) => {
        containerRef.current = el;
        if (containerRefExternal) {
          containerRefExternal.current = el;
        }
      }}
      className={`sek max-w-full ${className}`}
      data-open={isOpen ? "true" : "false"}
      data-press="false"
      data-busy="false"
      data-shape={shape}
      data-variant={variant}
      style={
        {
          "--frame": `${isOpen ? openWidth : shutSize}px`,
          "--frameh": `${shutSize}px`,
        } as React.CSSProperties
      }
    >
      <div
        ref={skinRef}
        data-sq={sqToken}
        data-sq-border={isSquircle ? "solid" : undefined}
        className={`sek-skin t-clear ${!isOpen ? 'cursor-pointer' : ''}`}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest('.sek-clear')) return;
          if (!isOpen) {
            handleOpen();
          } else {
            inputRef.current?.focus();
          }
        }}
        onMouseDown={() => containerRef.current?.setAttribute("data-press", "true")}
        onMouseUp={() => containerRef.current?.setAttribute("data-press", "false")}
        onMouseLeave={() => containerRef.current?.setAttribute("data-press", "false")}
        style={
          {
            "--w": `${currentWidth}px`,
            "--shut": `${shutSize}px`,
            "--sek-r": isSquircle
              ? sqToken === "bar-ctl"
                ? "var(--atr-r-shell-inner, 8px)"
                : sqToken === "ctl-sm"
                ? "var(--r-ctl-sm, 10px)"
                : "var(--r-ctl, 12px)"
              : `${Math.round(shutSize / 2)}px`,
            "--lens": `${lensSize}px`,
            "--inset": `${inset}px`,
            "--say": say,
            "--say-hit": isOpen ? "auto" : "none",
          } as React.CSSProperties
        }
      >
        {/* Clickable search icon lens button */}
        <button
          type="button"
          data-no-liquid="true"
          onClick={(e) => {
            e.stopPropagation();
            handleToggle();
          }}
          className={`sek-lens-btn absolute start-0 top-0 h-full flex items-center justify-center cursor-pointer z-10 transition-colors ${
            variant === "ghost"
              ? "text-[var(--muted)] hover:text-[var(--ink)]"
              : "text-[var(--muted)] hover:text-[var(--ink)]"
          }`}
          style={{
            width: `${shutSize}px`,
            background: 'none',
            border: 0,
            padding: 0,
          }}
          aria-label={isOpen ? "Focus search field" : "Open search field"}
          title={isOpen ? "Search" : "Open search"}
        >
          <Search size={16} strokeWidth={2} aria-hidden="true" className="transition-transform duration-200" />
        </button>

        {/* Input Field: slides out from behind the lens */}
        <input
          ref={inputRef}
          className="sek-field t-clear-input"
          type="text"
          data-testid={inputTestId}
          role={ariaControls ? "combobox" : undefined}
          aria-expanded={ariaControls ? Boolean(ariaExpanded) : undefined}
          aria-controls={ariaControls}
          aria-activedescendant={ariaActiveDescendant}
          aria-haspopup={ariaHasPopup}
          aria-autocomplete={ariaControls ? "list" : undefined}
          value={value}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          onFocus={() => {
            setIsOpen(true);
            onFocusChange?.(true);
          }}
          placeholder={effectivePlaceholder}
          autoComplete="off"
          spellCheck={false}
          tabIndex={isOpen ? 0 : -1}
          style={{
            insetInlineStart: `${shutSize}px`,
            insetInlineEnd: isOpen && (value || isClearing) ? '36px' : '12px',
            width: `calc(100% - ${shutSize + (isOpen && (value || isClearing) ? 36 : 12)}px)`,
            pointerEvents: isOpen ? 'auto' : 'none',
          }}
        />
        <div
          ref={mirrorRef}
          className="t-clear-mirror"
          aria-hidden="true"
          style={{
            insetInlineStart: `${shutSize}px`,
            insetInlineEnd: isOpen && (value || isClearing) ? '36px' : '12px',
            width: `calc(100% - ${shutSize + (isOpen && (value || isClearing) ? 36 : 12)}px)`,
          }}
        />
        <div
          ref={placeholderRef}
          className="t-clear-placeholder text-[var(--text-3)]"
          aria-hidden="true"
          style={{
            insetInlineStart: `${shutSize}px`,
            insetInlineEnd: isOpen && (value || isClearing) ? '36px' : '12px',
            width: `calc(100% - ${shutSize + (isOpen && (value || isClearing) ? 36 : 12)}px)`,
          }}
        />
        <div ref={glowRef} className="t-clear-glow" aria-hidden="true" />

        {/* Clear Button when open and value present (stays mounted to fade during dissolve) */}
        {isOpen && ((value && value.length > 0) || isClearing) && (
          <button
            type="button"
            data-no-liquid="true"
            tabIndex={isClearing ? -1 : 0}
            aria-hidden={isClearing || undefined}
            {...clearButtonPointerProps}
            onClick={handleClearButtonClick}
            className="sek-clear t-clear-btn"
            title={clearLabel}
            aria-label={clearLabel}
          >
            <X size={14} strokeWidth={2.1} aria-hidden="true" />
          </button>
        )}

        {/* Clickable Hit Target when shut */}
        {!isOpen && (
          <button
            type="button"
            data-no-liquid="true"
            className="sek-hit"
            onClick={(e) => {
              e.stopPropagation();
              handleOpen();
            }}
            aria-label="Open search field"
          />
        )}
      </div>
    </div>
  );
});

Seek.displayName = "Seek";

export default Seek;
