import React, { useCallback, useRef } from 'react';
import { MOTION_BEHAVIOR } from '../resources/motionTokens';
import { useWebsiteMotion } from './MotionReducedProvider';

export interface MagneticButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'accent' | 'ink' | 'ghost' | 'danger';
  size?: 'md' | 'sm';
  magnetic?: boolean;
  asAnchorHref?: string;
}

export const MagneticButton: React.FC<MagneticButtonProps> = ({
  variant = 'accent',
  size = 'md',
  magnetic = true,
  className = '',
  children,
  onPointerMove,
  onPointerLeave,
  asAnchorHref,
  ...rest
}) => {
  const { reducedMotion } = useWebsiteMotion();
  const ref = useRef<HTMLButtonElement | HTMLAnchorElement | null>(null);

  const variantCls =
    variant === 'ink'
      ? 'ink'
      : variant === 'ghost'
        ? 'gh'
        : variant === 'danger'
          ? 'dg'
          : '';
  const sizeCls = size === 'sm' ? 'sm' : '';
  const fullClass = `btn b1 ${magnetic ? 'mag' : ''} ${variantCls} ${sizeCls} ${className}`.trim();

  const handleMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (
        !reducedMotion &&
        magnetic &&
        e.pointerType !== 'touch' &&
        ref.current
      ) {
        const rect = ref.current.getBoundingClientRect();
        const dx =
          (e.clientX - rect.left - rect.width / 2) *
          MOTION_BEHAVIOR.magneticFactorX;
        const dy =
          (e.clientY - rect.top - rect.height / 2) *
          MOTION_BEHAVIOR.magneticFactorY;
        ref.current.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
      }
      onPointerMove?.(e as React.PointerEvent<HTMLButtonElement>);
    },
    [reducedMotion, magnetic, onPointerMove]
  );

  const handleLeave = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (ref.current) {
        ref.current.style.transform = '';
      }
      onPointerLeave?.(e as React.PointerEvent<HTMLButtonElement>);
    },
    [onPointerLeave]
  );

  if (asAnchorHref) {
    return (
      <a
        ref={ref as React.RefObject<HTMLAnchorElement>}
        href={asAnchorHref}
        className={fullClass}
        onPointerMove={handleMove}
        onPointerLeave={handleLeave}
      >
        {children}
      </a>
    );
  }

  return (
    <button
      ref={ref as React.RefObject<HTMLButtonElement>}
      type={rest.type || 'button'}
      className={fullClass}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      {...rest}
    >
      {children}
    </button>
  );
};
