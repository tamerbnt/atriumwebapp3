import React from 'react';

interface SkeletonBoxProps {
  className?: string;
  width?: string | number;
  height?: string | number;
  rounded?: string; // e.g. "rounded-[var(--r-ctl-sm,10px)]"
  shimmer?: boolean;
  sq?: string;
  sqBorder?: 'solid' | 'dashed' | 'none';
}

export const SkeletonBox: React.FC<SkeletonBoxProps> = ({
  className = '',
  width,
  height,
  rounded = 'rounded-[var(--r-ctl-sm,10px)]',
  shimmer = true,
  sq,
  sqBorder = 'none',
}) => {
  const style: React.CSSProperties = {
    width: typeof width === 'number' ? `${width}px` : width,
    height: typeof height === 'number' ? `${height}px` : height,
  };

  return (
    <div
      aria-hidden="true"
      style={style}
      data-sq={sq}
      data-sq-border={sq ? sqBorder : undefined}
      className={`relative overflow-hidden bg-[var(--sk1)] ${sq ? '' : rounded} ${className}`}
    >
      {shimmer && (
        <div className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-[var(--card)]/40 to-transparent animate-shimmer pointer-events-none" />
      )}
    </div>
  );
};

interface SkeletonTextProps {
  className?: string;
  width?: string | number;
  size?: 'xs' | 'sm' | 'base' | 'lg' | 'xl' | '2xl' | '3xl';
  shimmer?: boolean;
}

export const SkeletonText: React.FC<SkeletonTextProps> = ({
  className = '',
  width = '100%',
  size = 'sm',
  shimmer = true,
}) => {
  const heightMap = {
    xs: 'h-3',
    sm: 'h-4',
    base: 'h-4',
    lg: 'h-5',
    xl: 'h-6',
    '2xl': 'h-8',
    '3xl': 'h-12',
  };

  return (
    <SkeletonBox
      width={width}
      className={`${heightMap[size]} ${className}`}
      rounded="rounded-[var(--r-check,6px)]"
      shimmer={shimmer}
    />
  );
};

interface SkeletonCircleProps {
  size?: number | string; // e.g. 32, 40, "2.5rem"
  className?: string;
  shimmer?: boolean;
}

export const SkeletonCircle: React.FC<SkeletonCircleProps> = ({
  size = 32,
  className = '',
  shimmer = true,
}) => {
  const dimension = typeof size === 'number' ? `${size}px` : size;
  return (
    <SkeletonBox
      width={dimension}
      height={dimension}
      rounded="rounded-full"
      className={`shrink-0 ${className}`}
      shimmer={shimmer}
    />
  );
};

interface SkeletonButtonProps {
  width?: string | number;
  height?: string | number;
  className?: string;
  shimmer?: boolean;
}

export const SkeletonButton: React.FC<SkeletonButtonProps> = ({
  width = 90,
  height = 36,
  className = '',
  shimmer = true,
}) => {
  return (
    <SkeletonBox
      width={width}
      height={height}
      sq="ctl"
      sqBorder="none"
      className={`shrink-0 ${className}`}
      shimmer={shimmer}
    />
  );
};
