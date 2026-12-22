import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Eye, EyeOff } from "lucide-react";
import { enqueueLabelWrite, enqueueLabelReadWrite, cancelLabelGeometryTask } from "./labelGeometryQueue";
import { squircleNotchedRingPaths, squirclePath } from "@/atrium/motion/shapes";
import { useErrorShake } from "../../hooks/useErrorShake";

/* ══ Label input ══════════════════════════════════════════
   A field whose label is its placeholder until you are in it.
   On focus the label lifts into the top edge with a small hop
   running along its letters, the outline darkens in place, and
   the top line parts under the label from its middle outward.

   ── ONE THING MOVES ─────────────────────────────────────
   The outline is always whole; focus only changes its ink and
   opens the gap. The label is the event, and the line makes
   room for it.

   The gap is two short paths across the notch, each from the
   middle to one side, retracted from the middle outward by a
   negative dash offset. */

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

const S = 0.86;
const IN = 0.75;

function computeRingPaths(W: number, H: number, r: number, lw: number, isRtl: boolean) {
  const lx = Math.max(12, r + 2);
  const maxGapW = Math.max(16, W - lx * 2 - 4);
  const gapW = Math.min(maxGapW, lw * S + 8);
  const x0 = isRtl
    ? Math.max(r * 0.5, W - lx - gapW)
    : Math.max(r * 0.5, lx - 4);
  const x1 = isRtl
    ? Math.min(W - r * 0.5, W - lx + 4)
    : Math.min(W - r * 0.5, lx + gapW - 4);
  const ring = squircleNotchedRingPaths(W, H, r, IN, x0, x1, 0.6);
  const bg = squirclePath(0, 0, W, H, r, 0.6);
  return { lx, bg, ...ring };
}

export interface LabelInputProps {
  field?: string;
  label?: string;
  value?: string | number;
  onChange?: (val: string) => void;
  type?: string;
  corner?: number;
  width?: number | string;
  height?: number;
  showcase?: boolean;
  className?: string;
  placeholder?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  id?: string;
  name?: string;
  required?: boolean;
  min?: number | string;
  max?: number | string;
  step?: number | string;
  prefix?: React.ReactNode;
  suffix?: React.ReactNode;
  inputRef?: React.Ref<HTMLInputElement>;
  error?: string;
  errorId?: string;
  invalid?: boolean;
  shakeOnError?: boolean;
  shakeKey?: number | string;
  autoRevertError?: boolean;
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  onFocus?: (e: React.FocusEvent<HTMLInputElement>) => void;
  onBlur?: (e: React.FocusEvent<HTMLInputElement>) => void;
  autoComplete?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
  disableAutofill?: boolean;
  testId?: string;
}

export function LabelInput({
  field,
  label: explicitLabel,
  value: controlledValue,
  onChange,
  type,
  corner = 12,
  width = "100%",
  height = 40,
  showcase = false,
  className = "",
  disabled = false,
  autoFocus = false,
  id: customId,
  name,
  required = false,
  min,
  max,
  step,
  prefix,
  suffix,
  inputRef: externalInputRef,
  error,
  errorId,
  invalid = false,
  shakeOnError = true,
  shakeKey,
  autoRevertError = false,
  onKeyDown,
  onFocus: explicitOnFocus,
  onBlur: explicitOnBlur,
  autoComplete,
  inputMode,
  disableAutofill = false,
  testId,
}: LabelInputProps) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const bgRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const rightPathRef = useRef<SVGPathElement | null>(null);
  const leftPathRef = useRef<SVGPathElement | null>(null);
  const gapLPathRef = useRef<SVGPathElement | null>(null);
  const gapRPathRef = useRef<SVGPathElement | null>(null);
  const lab = useRef<HTMLLabelElement | null>(null);
  const input = useRef<HTMLInputElement | null>(null);

  const generatedId = `lbi-${useId().replace(/:/g, "")}`;
  const id = customId || generatedId;
  const resolvedErrorId = errorId || `${id}-error`;

  const resolvedField = field ?? "";
  const label = explicitLabel || field || "";
  const isSecret = type === "password" || resolvedField.toLowerCase().includes("password") || label.toLowerCase().includes("password");
  const isEmailField = !type && (resolvedField ? resolvedField.toLowerCase().includes("email") : label.toLowerCase().includes("email"));

  const [focus, setFocus] = useState(false);
  const [internalValue, setInternalValue] = useState("");
  const [show, setShow] = useState(false);
  const [flip, setFlip] = useState(0);

  const value = controlledValue !== undefined ? controlledValue : internalValue;

  const [quiet] = useState(() => showcase && typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);

  const isDateTime =
    type === "date" ||
    type === "time" ||
    type === "datetime-local" ||
    type === "month" ||
    type === "week";

  const hasArabic = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(label);
  const isRtl =
    (typeof document !== "undefined" && document.documentElement.dir === "rtl") ||
    hasArabic;

  const {
    shakeRef,
    isErrorActive,
    isErrorVisible,
    displayError,
    cancelShake,
  } = useErrorShake({
    error,
    invalid,
    shakeOnError,
    shakeKey,
    autoRevertError,
    isRtl,
  });

  const up = focus || isDateTime || (value !== undefined && value !== null && String(value).length > 0);

  const H = height;
  const r = clamp(corner, 0, H / 2);
  const initialW = Math.max(80, typeof width === "number" ? width : 240);
  const lastGeomRef = useRef<{ W: number; lw: number }>({ W: initialW, lw: 48 });
  const measuredBoxWRef = useRef<number>(0);
  const measuredLabWRef = useRef<number>(0);

  const commitSvgPaths = useRef(() => {});
  commitSvgPaths.current = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const rawW =
      typeof width === "number"
        ? measuredBoxWRef.current > 0
          ? Math.min(width, measuredBoxWRef.current)
          : width
        : measuredBoxWRef.current;
    if (rawW <= 0) return;
    const W = Math.max(80, Math.round(rawW));
    const lw = measuredLabWRef.current > 0 ? measuredLabWRef.current : lastGeomRef.current.lw;
    if (lastGeomRef.current.W === W && lastGeomRef.current.lw === lw && svg.getAttribute("viewBox") === `0 0 ${W} ${H}`) {
      return;
    }
    lastGeomRef.current = { W, lw };
    const paths = computeRingPaths(W, H, r, lw, isRtl);

    if (paths.bg) {
      const clipStr = `path('${paths.bg}')`;
      if (bgRef.current) {
        bgRef.current.style.clipPath = clipStr;
        bgRef.current.style.setProperty('-webkit-clip-path', clipStr);
      }
      if (input.current) {
        input.current.style.clipPath = clipStr;
        input.current.style.setProperty('-webkit-clip-path', clipStr);
      }
    }
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    rightPathRef.current?.setAttribute("d", paths.right);
    leftPathRef.current?.setAttribute("d", paths.left);
    gapLPathRef.current?.setAttribute("d", paths.gapL);
    gapRPathRef.current?.setAttribute("d", paths.gapR);
  };

  const readGeometry = useRef(() => {});
  readGeometry.current = () => {
    const box = boxRef.current;
    const svg = svgRef.current;
    if (!box || !svg) return;

    const rawW =
      typeof width === "number"
        ? box.offsetWidth > 0
          ? Math.min(width, box.offsetWidth)
          : width
        : box.offsetWidth;
    if (rawW <= 0) return;
    measuredBoxWRef.current = rawW;
    if (lab.current && lab.current.offsetWidth > 0) {
      measuredLabWRef.current = lab.current.offsetWidth;
    }
  };

  useLayoutEffect(() => {
    const writeFn = () => commitSvgPaths.current();
    const entry = {
      read: () => readGeometry.current(),
      write: writeFn,
    };
    enqueueLabelReadWrite(entry);
    return () => {
      cancelLabelGeometryTask(writeFn, entry);
    };
  }, [width, height, corner, label, isRtl]);

  useEffect(() => {
    const box = boxRef.current;
    const labelEl = lab.current;
    if (!box || typeof ResizeObserver === "undefined") return;
    const queuedWrite = () => commitSvgPaths.current();
    const observer = new ResizeObserver((entries) => {
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        const w = Math.round(entry.borderBoxSize?.[0]?.inlineSize ?? entry.contentRect.width);
        if (w <= 0) continue;
        if (entry.target === box) {
          measuredBoxWRef.current = w;
        } else if (entry.target === labelEl) {
          measuredLabWRef.current = w;
        }
      }
      enqueueLabelWrite(queuedWrite);
    });
    observer.observe(box);
    if (labelEl) observer.observe(labelEl);
    return () => {
      cancelLabelGeometryTask(queuedWrite);
      observer.disconnect();
    };
  }, [width, label]);

  useEffect(() => {
    if (controlledValue === undefined) {
      setInternalValue("");
      setShow(false);
    }
  }, [field, controlledValue]);

  const initialPaths = useMemo(
    () => computeRingPaths(initialW, H, r, lastGeomRef.current.lw, isRtl),
    [initialW, H, r, isRtl]
  );

  const labelSpans = useMemo(() => {
    if (hasArabic || isRtl) {
      return label.split(/(\s+)/).map((segment, i) => (
        <span key={i} style={{ "--i": i, display: "inline-block" } as React.CSSProperties}>
          {segment === " " ? "\u00A0" : segment}
        </span>
      ));
    }
    return [...label].map((ch, i) => (
      <span key={i} style={{ "--i": i } as React.CSSProperties}>
        {ch === " " ? "\u00A0" : ch}
      </span>
    ));
  }, [label, hasArabic, isRtl]);

  const setInputRefs = (el: HTMLInputElement | null) => {
    input.current = el;
    if (!externalInputRef) return;
    if (typeof externalInputRef === "function") {
      externalInputRef(el);
    } else {
      (externalInputRef as React.MutableRefObject<HTMLInputElement | null>).current = el;
    }
  };

  const reveal = () => {
    setShow((s) => !s);
    setFlip((f) => f + 1);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    cancelShake();
    const val = e.target.value;
    if (controlledValue === undefined) {
      setInternalValue(val);
    }
    onChange?.(val);
  };

  return (
    <div
      ref={boxRef}
      className={`lbi flex flex-col gap-[var(--s1,4px)] ${className}`}
      data-up={Boolean(up)}
      data-focus={focus}
      data-filled={Boolean(value !== undefined && value !== null && String(value).length > 0)}
      data-has-prefix={Boolean(prefix)}
      data-invalid={isErrorActive}
      data-rtl={isRtl ? "true" : undefined}
      style={{
        width: typeof width === "number" ? `min(100%, ${width}px)` : width,
        "--lbi-scale": String(S),
        "--lbi-lift": `${H / 2}px`,
      } as React.CSSProperties}
    >
      <div
        ref={shakeRef}
        className="lbi-box"
        style={{
          width: "100%",
          height: H,
          "--lbi-x": `${initialPaths.lx}px`,
        } as React.CSSProperties}
      >
        <div
          ref={bgRef}
          className="lbi-bg"
          aria-hidden="true"
          style={initialPaths.bg ? { clipPath: `path('${initialPaths.bg}')` } : undefined}
        />
        <svg ref={svgRef} className="lbi-ring" width="100%" height={H} viewBox={`0 0 ${initialW} ${H}`} aria-hidden="true">
          <path ref={rightPathRef} d={initialPaths.right} />
          <path ref={leftPathRef} d={initialPaths.left} />
          <path ref={gapLPathRef} className="lbi-gap" d={initialPaths.gapL} pathLength={1} />
          <path ref={gapRPathRef} className="lbi-gap" d={initialPaths.gapR} pathLength={1} />
        </svg>

        <label
          className="lbi-label"
          htmlFor={id}
          ref={lab}
          dir={isRtl ? "rtl" : "ltr"}
        >
          {labelSpans}
        </label>

        {prefix && (
          <div className="absolute left-3 rtl:left-auto rtl:right-3 top-1/2 -translate-y-1/2 z-10 flex items-center pointer-events-none text-[var(--text-2)] dark:text-[var(--text-dark-2)]">
            {prefix}
          </div>
        )}

        <input
          ref={setInputRefs}
          id={id}
          name={name}
          data-testid={testId}
          className="lbi-field"
          data-flip={flip % 2}
          type={isSecret && !show ? "password" : isSecret ? "text" : type || (isEmailField ? "email" : "text")}
          value={value !== undefined ? String(value) : ""}
          onChange={handleInputChange}
          onFocus={(e) => {
            setFocus(true);
            explicitOnFocus?.(e);
          }}
          onBlur={(e) => {
            setFocus(false);
            explicitOnBlur?.(e);
          }}
          onKeyDown={onKeyDown}
          autoComplete={disableAutofill ? (isSecret ? "new-password" : "off") : autoComplete}
          data-lpignore={disableAutofill ? "true" : undefined}
          data-1p-ignore={disableAutofill ? "true" : undefined}
          data-form-type={disableAutofill ? "other" : undefined}
          spellCheck={false}
          disabled={disabled}
          autoFocus={autoFocus}
          required={required}
          aria-invalid={isErrorActive || undefined}
          aria-describedby={isErrorVisible ? resolvedErrorId : undefined}
          min={min}
          max={max}
          step={step}
          inputMode={quiet ? "none" : inputMode}
          style={{
            paddingLeft: isRtl ? (isSecret ? 48 : suffix ? 44 : (prefix ? 38 : initialPaths.lx)) : (prefix ? 38 : initialPaths.lx),
            paddingRight: isRtl ? (prefix ? 38 : (isSecret ? 48 : suffix ? 44 : initialPaths.lx)) : (isSecret ? 48 : suffix ? 44 : initialPaths.lx),
            textAlign: isRtl ? "right" : "left",
            ...(initialPaths.bg ? { clipPath: `path('${initialPaths.bg}')` } : {}),
          }}
        />

        {suffix && !isSecret && (
          <div className="absolute right-3 rtl:right-auto rtl:left-3 top-1/2 -translate-y-1/2 z-10 flex items-center text-[var(--text-2)] dark:text-[var(--text-dark-2)]">
            {suffix}
          </div>
        )}

        {isSecret && (
          <button
            className="lbi-eye"
            type="button"
            data-show={show}
            onPointerDown={(e) => e.preventDefault()}
            onClick={reveal}
            aria-label={show ? "Hide password" : "Show password"}
          >
            <Eye size={16} strokeWidth={2} aria-hidden="true" />
            <EyeOff size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        )}
      </div>

      {displayError && (
        <div className={`t-error-msg-slot${isErrorVisible ? " is-error" : ""}`}>
          <div className="t-error-msg-inner">
            <p
              id={isErrorVisible ? resolvedErrorId : undefined}
              role={isErrorVisible ? "alert" : undefined}
              aria-hidden={!isErrorVisible || undefined}
              className="t-error-msg t-small text-[var(--atr-danger)] flex items-center gap-[var(--s1,4px)]"
            >
              <AlertCircle size={15} strokeWidth={1.9} aria-hidden="true" className="shrink-0" />
              <span>{displayError}</span>
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export default LabelInput;

