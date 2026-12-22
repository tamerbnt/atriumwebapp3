import React from 'react';
import {
  BRAND_COLORS,
  MARK_DIAMOND,
  MARK_PETALS,
} from '../../atrium/components/Logo/atriumBrandData';

export interface GuideAtriumMarkHandle {
  updateProgress: (progress: number) => void;
}

export interface GuideAtriumMarkProps {
  /** Static initial or controlled progress (0..1). Live frames can also call handle.updateProgress */
  progress?: number;
  size?: number;
  className?: string;
  markRef?: React.Ref<GuideAtriumMarkHandle>;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export const GuideAtriumMark: React.FC<GuideAtriumMarkProps> = React.memo(
  ({ progress = 0, size = 44, className = '', markRef }) => {
    const petalRefs = React.useRef<Array<SVGPathElement | null>>([null, null, null, null]);
    const diamondRef = React.useRef<SVGPathElement | null>(null);

    const applyProgress = React.useCallback((p: number) => {
      const clamped = clamp01(p);
      const q = clamped * 4;
      for (let i = 0; i < 4; i++) {
        const el = petalRefs.current[i];
        if (el) {
          el.setAttribute('opacity', String(clamp01(q - i)));
        }
      }
      if (diamondRef.current) {
        const dOp = clamp01(clamped * 1.35);
        const dScale = 0.72 + 0.28 * clamp01(clamped);
        diamondRef.current.setAttribute('opacity', String(dOp));
        diamondRef.current.setAttribute('transform', `scale(${dScale.toFixed(4)})`);
      }
    }, []);

    React.useImperativeHandle(
      markRef,
      () => ({
        updateProgress: applyProgress,
      }),
      [applyProgress]
    );

    React.useEffect(() => {
      applyProgress(progress);
    }, [progress, applyProgress]);

    const p0 = clamp01(progress);

    return (
      <svg
        viewBox="0 0 625 625"
        width={size}
        height={size}
        fill="none"
        aria-hidden="true"
        className={`shrink-0 ${className}`}
        style={{ background: 'transparent' }}
      >
        <g transform="translate(312.5 312.5)">
          {/* Base neutral Atrium mark silhouette */}
          <g fill="var(--gd-mark-base, #DDD3CA)" opacity={0.45}>
            {MARK_PETALS.map((d, idx) => (
              <path key={`base-${idx}`} d={d} />
            ))}
            <path d={MARK_DIAMOND} />
          </g>

          {/* Progressive active Atrium v1.0 overlay */}
          <g fill="var(--ink, #141414)">
            {MARK_PETALS.map((d, idx) => (
              <path
                key={`active-${idx}`}
                ref={(el) => {
                  petalRefs.current[idx] = el;
                }}
                d={d}
                opacity={clamp01(p0 * 4 - idx)}
              />
            ))}
          </g>
          <path
            ref={diamondRef}
            d={MARK_DIAMOND}
            fill={BRAND_COLORS.orange}
            opacity={clamp01(p0 * 1.35)}
            transform={`scale(${(0.72 + 0.28 * p0).toFixed(4)})`}
          />
        </g>
      </svg>
    );
  }
);
GuideAtriumMark.displayName = 'GuideAtriumMark';
