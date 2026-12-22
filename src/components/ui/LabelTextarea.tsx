import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { enqueueLabelWrite, enqueueLabelReadWrite, cancelLabelGeometryTask } from './labelGeometryQueue';
import { squircleNotchedRingPaths, squirclePath } from '@/atrium/motion/shapes';
import { useErrorShake } from '../../hooks/useErrorShake';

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

export interface LabelTextareaProps {
  field?: string;
  label?: string;
  value?: string;
  onChange?: (val: string) => void;
  rows?: number;
  corner?: number;
  width?: number | string;
  className?: string;
  placeholder?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  id?: string;
  name?: string;
  required?: boolean;
  maxLength?: number;
  error?: string;
  errorId?: string;
  invalid?: boolean;
  shakeOnError?: boolean;
  shakeKey?: number | string;
  autoRevertError?: boolean;
  onFocus?: (e: React.FocusEvent<HTMLTextAreaElement>) => void;
  onBlur?: (e: React.FocusEvent<HTMLTextAreaElement>) => void;
  autoComplete?: string;
}

export function LabelTextarea({
  field,
  label: explicitLabel,
  value: controlledValue,
  onChange,
  rows = 3,
  corner = 12,
  width = '100%',
  className = '',
  placeholder,
  disabled = false,
  autoFocus = false,
  id: customId,
  name,
  required = false,
  maxLength,
  error,
  errorId,
  invalid = false,
  shakeOnError = true,
  shakeKey,
  autoRevertError = false,
  onFocus: explicitOnFocus,
  onBlur: explicitOnBlur,
  autoComplete,
}: LabelTextareaProps) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const bgRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const rightPathRef = useRef<SVGPathElement | null>(null);
  const leftPathRef = useRef<SVGPathElement | null>(null);
  const gapLPathRef = useRef<SVGPathElement | null>(null);
  const gapRPathRef = useRef<SVGPathElement | null>(null);
  const lab = useRef<HTMLLabelElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const generatedId = `lbt-${useId().replace(/:/g, '')}`;
  const id = customId || generatedId;
  const resolvedErrorId = errorId || `${id}-error`;

  const label = explicitLabel || field || '';
  const [focus, setFocus] = useState(false);
  const [internalValue, setInternalValue] = useState('');
  const value = controlledValue !== undefined ? controlledValue : internalValue;

  const hasArabic = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(label);
  const isRtl =
    (typeof document !== 'undefined' && document.documentElement.dir === 'rtl') ||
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

  const up = focus || (value !== undefined && value !== null && String(value).length > 0);

  const minH = Math.max(76, rows * 22 + 24);
  const r = clamp(corner, 0, minH / 2);
  const initialW = Math.max(80, typeof width === 'number' ? width : 240);
  const lastGeomRef = useRef<{ W: number; H: number; lw: number }>({
    W: initialW,
    H: minH,
    lw: 48,
  });
  const measuredBoxWRef = useRef<number>(0);
  const measuredBoxHRef = useRef<number>(minH);
  const measuredLabWRef = useRef<number>(0);

  const commitSvgPaths = useRef(() => {});
  commitSvgPaths.current = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const rawW =
      typeof width === 'number'
        ? measuredBoxWRef.current > 0
          ? Math.min(width, measuredBoxWRef.current)
          : width
        : measuredBoxWRef.current;
    const rawH = measuredBoxHRef.current;
    if (rawW <= 0 || rawH <= 0) return;
    const W = Math.max(80, Math.round(rawW));
    const H = Math.max(minH, Math.round(rawH));
    const lw = measuredLabWRef.current > 0 ? measuredLabWRef.current : lastGeomRef.current.lw;
    if (
      lastGeomRef.current.W === W &&
      lastGeomRef.current.H === H &&
      lastGeomRef.current.lw === lw &&
      svg.getAttribute('viewBox') === `0 0 ${W} ${H}`
    ) {
      return;
    }
    lastGeomRef.current = { W, H, lw };
    const paths = computeRingPaths(W, H, clamp(corner, 0, H / 2), lw, isRtl);

    if (paths.bg) {
      const clipStr = `path('${paths.bg}')`;
      if (bgRef.current) {
        bgRef.current.style.clipPath = clipStr;
        bgRef.current.style.setProperty('-webkit-clip-path', clipStr);
      }
      if (textareaRef.current) {
        textareaRef.current.style.clipPath = clipStr;
        textareaRef.current.style.setProperty('-webkit-clip-path', clipStr);
      }
    }
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('height', String(H));
    rightPathRef.current?.setAttribute('d', paths.right);
    leftPathRef.current?.setAttribute('d', paths.left);
    gapLPathRef.current?.setAttribute('d', paths.gapL);
    gapRPathRef.current?.setAttribute('d', paths.gapR);
  };

  const readGeometry = useRef(() => {});
  readGeometry.current = () => {
    const inner = innerRef.current;
    const svg = svgRef.current;
    if (!inner || !svg) return;
    const rawW =
      typeof width === 'number'
        ? inner.offsetWidth > 0
          ? Math.min(width, inner.offsetWidth)
          : width
        : inner.offsetWidth;
    const rawH = inner.offsetHeight || minH;
    if (rawW <= 0) return;
    measuredBoxWRef.current = rawW;
    measuredBoxHRef.current = rawH;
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
  }, [width, rows, corner, label, isRtl, value]);

  useEffect(() => {
    const inner = innerRef.current;
    const labelEl = lab.current;
    if (!inner || typeof ResizeObserver === 'undefined') return;
    const queuedWrite = () => commitSvgPaths.current();
    const observer = new ResizeObserver((entries) => {
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        const w = Math.round(entry.borderBoxSize?.[0]?.inlineSize ?? entry.contentRect.width);
        const h = Math.round(entry.borderBoxSize?.[0]?.blockSize ?? entry.contentRect.height);
        if (entry.target === inner) {
          if (w > 0) measuredBoxWRef.current = w;
          if (h > 0) measuredBoxHRef.current = h;
        } else if (entry.target === labelEl && w > 0) {
          measuredLabWRef.current = w;
        }
      }
      enqueueLabelWrite(queuedWrite);
    });
    observer.observe(inner);
    if (labelEl) observer.observe(labelEl);
    return () => {
      cancelLabelGeometryTask(queuedWrite);
      observer.disconnect();
    };
  }, [width, label]);

  const initialPaths = useMemo(
    () => computeRingPaths(initialW, minH, r, lastGeomRef.current.lw, isRtl),
    [initialW, minH, r, isRtl]
  );

  const labelSpans = useMemo(() => {
    if (hasArabic || isRtl) {
      return label.split(/(\s+)/).map((segment, i) => (
        <span key={i} style={{ '--i': i, display: 'inline-block' } as React.CSSProperties}>
          {segment === ' ' ? '\u00A0' : segment}
        </span>
      ));
    }
    return [...label].map((ch, i) => (
      <span key={i} style={{ '--i': i } as React.CSSProperties}>
        {ch === ' ' ? '\u00A0' : ch}
      </span>
    ));
  }, [label, hasArabic, isRtl]);

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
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
      data-multiline="true"
      data-invalid={isErrorActive}
      data-rtl={isRtl ? 'true' : undefined}
      style={{
        width: typeof width === 'number' ? `min(100%, ${width}px)` : width,
        '--lbi-scale': String(S),
        '--lbi-lift': `${minH / 2}px`,
      } as React.CSSProperties}
    >
      <div
        ref={(el) => {
          innerRef.current = el;
          shakeRef.current = el;
        }}
        className="lbi-box"
        style={{
          width: '100%',
          minHeight: minH,
          '--lbi-x': `${initialPaths.lx}px`,
        } as React.CSSProperties}
      >
        <div
          ref={bgRef}
          className="lbi-bg"
          aria-hidden="true"
          style={initialPaths.bg ? { clipPath: `path('${initialPaths.bg}')` } : undefined}
        />
        <svg
          ref={svgRef}
          className="lbi-ring"
          width="100%"
          height={minH}
          viewBox={`0 0 ${initialW} ${minH}`}
          aria-hidden="true"
        >
          <path ref={rightPathRef} d={initialPaths.right} />
          <path ref={leftPathRef} d={initialPaths.left} />
          <path ref={gapLPathRef} className="lbi-gap" d={initialPaths.gapL} pathLength={1} />
          <path ref={gapRPathRef} className="lbi-gap" d={initialPaths.gapR} pathLength={1} />
        </svg>

        <label
          className="lbi-label"
          htmlFor={id}
          ref={lab}
          dir={isRtl ? 'rtl' : 'ltr'}
        >
          {labelSpans}
        </label>

        <textarea
          ref={textareaRef}
          id={id}
          name={name}
          rows={rows}
          className="lbi-textarea-field"
          value={value !== undefined ? String(value) : ''}
          placeholder={up ? placeholder : ''}
          onChange={handleChange}
          onFocus={(e) => {
            setFocus(true);
            explicitOnFocus?.(e);
          }}
          onBlur={(e) => {
            setFocus(false);
            explicitOnBlur?.(e);
          }}
          autoComplete={autoComplete}
          disabled={disabled}
          autoFocus={autoFocus}
          required={required}
          maxLength={maxLength}
          aria-invalid={isErrorActive || undefined}
          aria-describedby={isErrorVisible ? resolvedErrorId : undefined}
          style={{
            minHeight: minH,
            paddingInline: initialPaths.lx,
            textAlign: isRtl ? 'right' : 'left',
            ...(initialPaths.bg ? { clipPath: `path('${initialPaths.bg}')` } : {}),
          }}
        />
      </div>

      {displayError && (
        <div className={`t-error-msg-slot${isErrorVisible ? ' is-error' : ''}`}>
          <div className="t-error-msg-inner">
            <p
              id={isErrorVisible ? resolvedErrorId : undefined}
              role={isErrorVisible ? 'alert' : undefined}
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

export default LabelTextarea;
