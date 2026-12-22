import type { ShortcutCombo } from './types';

/** Detect macOS/iOS platforms safely (works in SSR/Node tests). */
export function isMacPlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  const uaDataPlatform = (navigator as Navigator & { userAgentData?: { platform?: string } })
    .userAgentData?.platform;
  const raw = uaDataPlatform || navigator.platform || navigator.userAgent || '';
  return /mac|iphone|ipad|ipod/i.test(raw);
}

const KEY_DISPLAY_MAC: Record<string, string> = {
  escape: 'Esc',
  enter: '↵',
  arrowup: '↑',
  arrowdown: '↓',
  arrowleft: '←',
  arrowright: '→',
  ' ': 'Space',
};

const KEY_DISPLAY_WIN: Record<string, string> = {
  escape: 'Esc',
  enter: 'Enter',
  arrowup: '↑',
  arrowdown: '↓',
  arrowleft: '←',
  arrowright: '→',
  ' ': 'Space',
};

const KEY_ARIA_MAP: Record<string, string> = {
  escape: 'Escape',
  enter: 'Enter',
  arrowup: 'ArrowUp',
  arrowdown: 'ArrowDown',
  arrowleft: 'ArrowLeft',
  arrowright: 'ArrowRight',
  ' ': 'Space',
};

/** Returns individual display keycap tokens for rendering crisp <kbd> badges. */
export function formatComboTokens(
  combo: ShortcutCombo,
  mac: boolean = isMacPlatform()
): string[] {
  const tokens: string[] = [];
  if (combo.mod) {
    tokens.push(mac ? '⌘' : 'Ctrl');
  } else if (combo.ctrl) {
    tokens.push(mac ? '⌃' : 'Ctrl');
  }
  if (combo.alt) {
    tokens.push(mac ? '⌥' : 'Alt');
  }
  if (combo.shift) {
    tokens.push(mac ? '⇧' : 'Shift');
  }
  const lower = combo.key.toLowerCase();
  const mapped = (mac ? KEY_DISPLAY_MAC : KEY_DISPLAY_WIN)[lower];
  tokens.push(mapped ?? (lower.length === 1 ? lower.toUpperCase() : lower));
  return tokens;
}

/** Formats a combo into a compact readable label (e.g. "⌘⇧F" on Mac, "Ctrl+Shift+F" on Windows). */
export function formatComboLabel(
  combo: ShortcutCombo,
  mac: boolean = isMacPlatform()
): string {
  const tokens = formatComboTokens(combo, mac);
  return mac ? tokens.join('') : tokens.join('+');
}

/** Formats a combo list into standard W3C aria-keyshortcuts attribute syntax. */
export function formatAriaKeyShortcuts(
  combos: ShortcutCombo[],
  mac: boolean = isMacPlatform()
): string {
  return combos
    .map((combo) => {
      const parts: string[] = [];
      if (combo.mod) {
        parts.push(mac ? 'Meta' : 'Control');
      } else if (combo.ctrl) {
        parts.push('Control');
      }
      if (combo.alt) {
        parts.push('Alt');
      }
      if (combo.shift) {
        parts.push('Shift');
      }
      const lower = combo.key.toLowerCase();
      parts.push(KEY_ARIA_MAP[lower] ?? (lower.length === 1 ? lower.toUpperCase() : lower));
      return parts.join('+');
    })
    .join(' ');
}

/** Normalized canonical signature for collision detection inside a namespace. */
export function getComboSignature(combo: ShortcutCombo): string {
  const parts: string[] = [];
  if (combo.mod) parts.push('mod');
  if (combo.ctrl) parts.push('ctrl');
  if (combo.alt) parts.push('alt');
  if (combo.shift) parts.push('shift');
  parts.push(combo.key.toLowerCase());
  return parts.join('+');
}

/** Checks whether a KeyboardEvent matches a ShortcutCombo accurately across platforms. */
export function matchesCombo(e: KeyboardEvent, combo: ShortcutCombo): boolean {
  const eventKey = (e.key || '').toLowerCase();
  const targetKey = combo.key.toLowerCase();

  // For Option/Alt chords on macOS, e.key can produce accented characters (e.g. Alt+K -> '˚').
  // Fall back to e.code (KeyA..KeyZ) strictly when Alt is pressed without Ctrl/Meta.
  let keyMatches = eventKey === targetKey;
  if (!keyMatches && combo.alt && e.altKey && !e.ctrlKey && !e.metaKey && /^[a-z]$/.test(targetKey)) {
    const code = (e as KeyboardEvent & { code?: string }).code || '';
    keyMatches = code.toLowerCase() === `key${targetKey}`;
  }
  if (!keyMatches) return false;

  if (combo.mod) {
    if (!(e.metaKey || e.ctrlKey)) return false;
  } else if (combo.ctrl) {
    if (!e.ctrlKey || e.metaKey) return false;
  } else {
    if (e.metaKey || e.ctrlKey) return false;
  }

  if (Boolean(combo.alt) !== Boolean(e.altKey)) return false;

  // For punctuation keys like '/' where Shift may vary across keyboard layouts (AZERTY vs QWERTY),
  // accept shift only when explicitly required or omitted for non-alpha literal keys.
  const isShiftOptionalPunctuation =
    !combo.mod && !combo.ctrl && !combo.alt && !combo.shift && targetKey === '/';
  if (!isShiftOptionalPunctuation && Boolean(combo.shift) !== Boolean(e.shiftKey)) {
    return false;
  }

  return true;
}
