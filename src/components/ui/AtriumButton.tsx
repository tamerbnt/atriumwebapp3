import React, { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';
import { Button as AtriumCoreButton, Tone as AtriumTone, useModalMorph } from '@/atrium/core';
import type { MorphMode, Size as AtriumSize } from '@/atrium/core';
import { ActionTooltip } from './shortcuts';

export interface AtriumButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'success';
  size?: 'xs' | 'sm' | 'md' | 'lg' | number;
  glow?: boolean;
  icon?: React.ReactNode;
  iconPosition?: 'left' | 'right';
  loading?: boolean;
  shape?: 'squircle' | 'capsule';
  /** Controls fluid shrink-to-spinner-to-checkmark morph inside modals (auto-enabled for primary/success/danger/submit actions). */
  morph?: MorphMode;
  /** Optional override for the expanded post-checkmark confirmation label. */
  successLabel?: React.ReactNode;
  /** Optional keyboard shortcut ID verified strictly against active category & role permissions. */
  shortcutId?: string;
  /** Optional Analytics-parity tooltip description. */
  actionTooltip?: string;
}

export const AtriumButton = forwardRef<HTMLButtonElement, AtriumButtonProps>(function AtriumButton(
  {
    children,
    variant = 'primary',
    size = 'md',
    glow = true,
    icon,
    iconPosition = 'left',
    loading = false,
    disabled = false,
    className = '',
    type = 'button',
    morph,
    successLabel,
    shortcutId,
    actionTooltip,
    ...props
  },
  ref,
) {
  const modalMorph = useModalMorph();

  // Map variant to official Atrium Button tone
  let tone: AtriumTone = 'accent';
  let dangerClass = '';
  switch (variant) {
    case 'primary':
      tone = 'accent';
      break;
    case 'secondary':
    case 'ghost':
      tone = 'soft';
      break;
    case 'outline':
      tone = 'outline';
      break;
    case 'success':
      tone = 'success';
      break;
    case 'danger':
      tone = 'outline';
      dangerClass = '!border-[var(--atr-danger)] !text-[var(--atr-danger)] [--sq-stroke:var(--atr-danger)]';
      break;
  }

  // Map size to Atrium core token sizes (sm = 32px/28px compact, md = 40px/36px compact, lg = 48px)
  let atrSize: AtriumSize = 'md';
  if (typeof size === 'number') {
    atrSize = size;
  } else {
    switch (size) {
      case 'xs':
      case 'sm':
        atrSize = 'sm';
        break;
      case 'md':
        atrSize = 'md';
        break;
      case 'lg':
        atrSize = 48;
        break;
      default:
        atrSize = 'md';
        break;
    }
  }

  // Danger confirm buttons inside modals (with label text) also morph unless explicitly opted out
  const hasLabelContent = Boolean(children);
  const resolvedMorph: MorphMode | undefined =
    morph !== undefined
      ? morph
      : variant === 'danger' && modalMorph?.insideModal && hasLabelContent
      ? true
      : undefined;

  const isMorphActive =
    resolvedMorph === true ||
    resolvedMorph === 'action' ||
    resolvedMorph === 'stay' ||
    (resolvedMorph !== false &&
      Boolean(modalMorph?.insideModal) &&
      hasLabelContent &&
      (variant === 'primary' || variant === 'success' || variant === 'danger' || type === 'submit'));

  // Inside modals, let MorphBody's circular spinner handle `loading` rather than dimming the button or duplicating Loader2
  const leading =
    loading && !isMorphActive ? (
      <Loader2 size={20} strokeWidth={1.8} aria-hidden="true" className="animate-spin" />
    ) : icon && iconPosition === 'left' ? (
      icon
    ) : undefined;

  const trailing = !loading && icon && iconPosition === 'right' ? icon : undefined;

  const buttonEl = (
    <AtriumCoreButton
      ref={ref}
      type={type}
      tone={tone}
      size={atrSize}
      disabled={isMorphActive ? disabled : disabled || loading}
      morph={resolvedMorph}
      morphLoading={isMorphActive ? loading : undefined}
      successLabel={successLabel}
      leading={leading}
      trailing={trailing}
      className={[dangerClass, className].filter(Boolean).join(' ')}
      {...props}
    >
      {children}
    </AtriumCoreButton>
  );

  if (shortcutId || actionTooltip) {
    return (
      <ActionTooltip
        label={actionTooltip || (typeof props.title === 'string' ? props.title : undefined)}
        shortcutId={shortcutId}
        dataAction={
          typeof (props as Record<string, unknown>)['data-action'] === 'string'
            ? ((props as Record<string, unknown>)['data-action'] as string)
            : undefined
        }
      >
        {buttonEl}
      </ActionTooltip>
    );
  }

  return buttonEl;
});

AtriumButton.displayName = 'AtriumButton';

export const Button = AtriumButton;
export default AtriumButton;
