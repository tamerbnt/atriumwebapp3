import type { ComponentPropsWithoutRef } from 'react';
import type { LucideIcon } from 'lucide-react';

export type IconVariant =
  | 'default'
  | 'button'
  | 'status-check'
  | 'checklist-check'
  | 'logo';

export interface IconProps
  extends Omit<
    ComponentPropsWithoutRef<'svg'>,
    'color' | 'fill' | 'stroke' | 'strokeLinecap' | 'strokeLinejoin'
  > {
  icon: LucideIcon;
  variant?: IconVariant;
  size?: number | string;
  strokeWidth?: number | string;
}

const VARIANT_DEFAULTS: Record<
  IconVariant,
  { size: number; strokeWidth: number }
> = {
  default: { size: 20, strokeWidth: 1.8 },
  button: { size: 16, strokeWidth: 2 },
  'status-check': { size: 16, strokeWidth: 2.2 },
  'checklist-check': { size: 16, strokeWidth: 2.4 },
  logo: { size: 26, strokeWidth: 2.2 },
};

export function Icon({
  icon: LucideComponent,
  variant = 'default',
  size,
  strokeWidth,
  className,
  ...rest
}: IconProps) {
  const defaults = VARIANT_DEFAULTS[variant];
  return (
    <LucideComponent
      {...rest}
      size={size ?? defaults.size}
      strokeWidth={strokeWidth ?? defaults.strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      color="currentColor"
      fill="none"
      aria-hidden="true"
      data-icon-role={variant}
      className={className}
    />
  );
}
