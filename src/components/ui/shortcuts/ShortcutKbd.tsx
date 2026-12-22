import React from 'react';
import { formatComboTokens, isMacPlatform, type ShortcutCombo } from '../../../utils/shortcuts';

export interface ShortcutKbdProps {
  combo: ShortcutCombo;
  /** 'tooltip' adapts to --tip-bg / --tip-fg dark-or-inverted Analytics popover; 'surface' adapts to page/accordion cards. */
  variant?: 'tooltip' | 'surface';
  mac?: boolean;
  className?: string;
}

export const ShortcutKbd: React.FC<ShortcutKbdProps> = React.memo(
  ({ combo, variant = 'surface', mac, className = '' }) => {
    const resolvedMac = mac ?? isMacPlatform();
    const tokens = formatComboTokens(combo, resolvedMac);

    return (
      <span
        dir="ltr"
        className={`atr-kbd-group inline-flex items-center gap-[3px] shrink-0 ${className}`}
        aria-hidden="true"
      >
        {tokens.map((token, idx) => (
          <kbd
            key={`${token}-${idx}`}
            className={`atr-kbd ${variant === 'tooltip' ? 'atr-kbd-tip' : 'atr-kbd-surface'}`}
          >
            {token}
          </kbd>
        ))}
      </span>
    );
  }
);

ShortcutKbd.displayName = 'ShortcutKbd';
