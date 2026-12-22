const TERMINAL_HW_ID_STORAGE_KEY = 'atrium_terminal_hardware_id_v1';

export function getOrCreateBrowserTerminalHardwareId(): string {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return 'WEB-SSR';
  }
  try {
    const existing = window.localStorage.getItem(TERMINAL_HW_ID_STORAGE_KEY);
    if (existing && existing.trim()) {
      return existing.trim();
    }
    const randomPart =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().slice(0, 8).toUpperCase()
        : Math.random().toString(36).slice(2, 10).toUpperCase();
    const generated = `WEB-${randomPart}`;
    window.localStorage.setItem(TERMINAL_HW_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return 'WEB-LOCAL';
  }
}

export function getDefaultBrowserTerminalLabel(): string {
  if (typeof navigator === 'undefined') return 'Web Terminal';
  const ua = navigator.userAgent || '';
  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/Chrome\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua)) browser = 'Safari';

  let os = 'Desktop';
  if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS X/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  return `${browser} · ${os}`;
}
