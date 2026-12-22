export const USER_TOOLTIP_PREFS_KEY = 'atrium_user_tooltip_prefs';
export const TOOLTIP_PREF_EVENT = 'atrium:tooltips-pref-changed';
export const TOOLTIPS_DOM_ATTR = 'data-atr-tooltips';
export const STASHED_TITLE_ATTR = 'data-atr-stashed-title';
export const TOOLTIP_HOVER_DELAY_MS = 180;

export interface StoredTooltipPref {
  enabled: boolean;
  updatedAt: number;
}

let cachedTooltipsEnabled: boolean | null = null;
let suppressionListenersAttached = false;

function safeGetStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function readJsonRecord<T>(key: string): Record<string, T> {
  const storage = safeGetStorage();
  if (!storage) return {};
  try {
    const raw = storage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, T>) : {};
  } catch {
    return {};
  }
}

function writeJsonRecord<T>(key: string, record: Record<string, T>): void {
  const storage = safeGetStorage();
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(record));
  } catch {
    // Ignore storage quota errors
  }
}

export function buildTooltipIdentityKeys(params: {
  staffId?: string | null;
  userId?: string | null;
}): string[] {
  const keys: string[] = [];
  if (params.staffId) keys.push(`staff:${params.staffId}`);
  if (params.userId) keys.push(`user:${params.userId}`);
  if (keys.length === 0) keys.push('device');
  return keys;
}

export function readUserTooltipPref(params: {
  staffId?: string | null;
  userId?: string | null;
}): StoredTooltipPref | null {
  const map = readJsonRecord<StoredTooltipPref>(USER_TOOLTIP_PREFS_KEY);
  for (const key of buildTooltipIdentityKeys(params)) {
    const entry = map[key];
    if (entry && typeof entry.enabled === 'boolean') {
      return {
        enabled: entry.enabled,
        updatedAt: typeof entry.updatedAt === 'number' ? entry.updatedAt : 0,
      };
    }
  }
  return null;
}

export function writeUserTooltipPref(
  pref: { enabled: boolean; updatedAt?: number },
  params: { staffId?: string | null; userId?: string | null }
): StoredTooltipPref {
  const map = readJsonRecord<StoredTooltipPref>(USER_TOOLTIP_PREFS_KEY);
  const normalized: StoredTooltipPref = {
    enabled: Boolean(pref.enabled),
    updatedAt: pref.updatedAt ?? Date.now(),
  };

  if (params.staffId) {
    map[`staff:${params.staffId}`] = normalized;
  } else if (params.userId) {
    map[`user:${params.userId}`] = normalized;
    map.device = normalized;
  } else {
    map.device = normalized;
  }

  writeJsonRecord(USER_TOOLTIP_PREFS_KEY, map);
  return normalized;
}

export function resolveEffectiveTooltipPref(params: {
  staffId?: string | null;
  userId?: string | null;
}): boolean {
  const localPref = readUserTooltipPref({
    staffId: params.staffId,
    userId: params.userId,
  });
  return localPref ? localPref.enabled : true;
}

export function stashElementTitle(el: Element): string | null {
  if (el.tagName === 'IFRAME' || el.tagName === 'TITLE') return null;
  const titleVal = el.getAttribute('title');
  if (titleVal === null) {
    return el.getAttribute(STASHED_TITLE_ATTR);
  }
  el.setAttribute(STASHED_TITLE_ATTR, titleVal);
  el.removeAttribute('title');
  return titleVal;
}

export function restoreElementTitle(el: Element): void {
  const val = el.getAttribute(STASHED_TITLE_ATTR);
  if (val !== null && !el.hasAttribute('title')) {
    el.setAttribute('title', val);
  }
  el.removeAttribute(STASHED_TITLE_ATTR);
}

function stashTitlesInAncestors(target: EventTarget | null): void {
  if (!(target instanceof Element)) return;
  let cur: Element | null = target;
  while (cur && cur !== document.documentElement) {
    if (cur.hasAttribute('title')) {
      stashElementTitle(cur);
    }
    cur = cur.parentElement;
  }
}

function handleSuppressedPointerOver(e: Event): void {
  stashTitlesInAncestors(e.target);
}

function handleSuppressedFocusIn(e: Event): void {
  stashTitlesInAncestors(e.target);
}

function stashAllCurrentTitles(): void {
  if (typeof document === 'undefined' || !document.body) return;
  const nodes = document.body.querySelectorAll('[title]');
  nodes.forEach((node) => stashElementTitle(node));
}

function restoreAllStashedTitles(): void {
  if (typeof document === 'undefined' || !document.body) return;
  const nodes = document.body.querySelectorAll(`[${STASHED_TITLE_ATTR}]`);
  nodes.forEach((node) => restoreElementTitle(node));
}

function setNativeTitleSuppression(suppressed: boolean): void {
  if (typeof document === 'undefined') return;
  if (suppressed) {
    stashAllCurrentTitles();
    if (!suppressionListenersAttached) {
      document.addEventListener('pointerover', handleSuppressedPointerOver, true);
      document.addEventListener('focusin', handleSuppressedFocusIn, true);
      suppressionListenersAttached = true;
    }
  } else {
    if (suppressionListenersAttached) {
      document.removeEventListener('pointerover', handleSuppressedPointerOver, true);
      document.removeEventListener('focusin', handleSuppressedFocusIn, true);
      suppressionListenersAttached = false;
    }
    restoreAllStashedTitles();
  }
}

export function areTooltipsEnabled(): boolean {
  if (cachedTooltipsEnabled !== null) return cachedTooltipsEnabled;
  if (typeof document !== 'undefined') {
    const attr = document.documentElement.getAttribute(TOOLTIPS_DOM_ATTR);
    if (attr === 'off') {
      cachedTooltipsEnabled = false;
      return false;
    }
    if (attr === 'on') {
      cachedTooltipsEnabled = true;
      return true;
    }
  }
  const resolved = resolveEffectiveTooltipPref({});
  cachedTooltipsEnabled = resolved;
  return resolved;
}

export function applyTooltipsEnabled(enabled: boolean): void {
  const next = Boolean(enabled);
  const changed = cachedTooltipsEnabled !== next;
  cachedTooltipsEnabled = next;

  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute(TOOLTIPS_DOM_ATTR, next ? 'on' : 'off');
    setNativeTitleSuppression(!next);
    if (changed && typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent(TOOLTIP_PREF_EVENT, { detail: { enabled: next } }));
    }
  }
}

export function subscribeTooltipsEnabled(callback: (enabled: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (event: Event) => {
    const custom = event as CustomEvent<{ enabled?: boolean }>;
    const next = typeof custom.detail?.enabled === 'boolean' ? custom.detail.enabled : areTooltipsEnabled();
    callback(next);
  };
  window.addEventListener(TOOLTIP_PREF_EVENT, handler);
  return () => {
    window.removeEventListener(TOOLTIP_PREF_EVENT, handler);
  };
}
