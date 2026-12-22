import {
  buildVerificationUrl,
  extractAutoIdTokenFromInput,
  normalizeUid,
  parseAtriumToken,
  type ParsedAutoIdToken,
} from '../utils/autoIdEngine';

export type ScanChannel = 'hid_wedge' | 'camera' | 'web_nfc' | 'manual';

export interface ScanLookupHit {
  kind: 'client' | 'product' | 'lot' | 'parcel' | 'vehicle' | 'asset' | 'document' | 'staff';
  id: string;
  vertical?: string;
  entityType?: string;
  businessId?: string;
  branchId?: string;
  label: string;
  subtitle?: string;
  tokenValue?: string;
}

export interface ScanEvent {
  id: string;
  raw: string;
  normalized: string;
  channel: ScanChannel;
  parsed: ParsedAutoIdToken;
  lookupHit?: ScanLookupHit;
  timestamp: string;
}

export interface AutoIdHardwareProfile {
  hidWedgeEnabled: boolean;
  maxInterKeyMs: number;
  minLength: number;
  suffixMode: 'enter' | 'tab' | 'both';
  stripPrefix: string;
  cameraPreferredDeviceId: string;
  cameraContinuousDefault: boolean;
  webNfcEnabled: boolean;
  defaultLabelSize: '40x25' | '50x30' | '80mm' | '100x150' | 'a4_24up' | 'cr80';
  audioFeedbackEnabled: boolean;
}

export interface LocalScanAuditEntry {
  id: string;
  rawCode: string;
  format: string;
  channel: ScanChannel;
  resolvedKind?: string;
  resolvedLabel?: string;
  timestamp: string;
}

const HARDWARE_PROFILE_KEY = 'atrium_autoid_hardware_profile_v1';
const LOOKUP_INDEX_KEY = 'atrium_autoid_lookup_index_v1';
const SCAN_AUDIT_KEY = 'atrium_scan_audit_local_v1';

export const DEFAULT_HARDWARE_PROFILE: AutoIdHardwareProfile = {
  hidWedgeEnabled: true,
  maxInterKeyMs: 45,
  minLength: 4,
  suffixMode: 'both',
  stripPrefix: '',
  cameraPreferredDeviceId: '',
  cameraContinuousDefault: false,
  webNfcEnabled: true,
  defaultLabelSize: '50x30',
  audioFeedbackEnabled: true,
};

export function getAutoIdHardwareProfile(): AutoIdHardwareProfile {
  if (typeof window === 'undefined' || !window.localStorage) {
    return DEFAULT_HARDWARE_PROFILE;
  }
  try {
    const raw = window.localStorage.getItem(HARDWARE_PROFILE_KEY);
    if (!raw) return DEFAULT_HARDWARE_PROFILE;
    const parsed = JSON.parse(raw) as Partial<AutoIdHardwareProfile>;
    return {
      ...DEFAULT_HARDWARE_PROFILE,
      ...parsed,
      maxInterKeyMs: Number.isFinite(Number(parsed.maxInterKeyMs))
        ? Math.min(120, Math.max(15, Number(parsed.maxInterKeyMs)))
        : DEFAULT_HARDWARE_PROFILE.maxInterKeyMs,
      minLength: Number.isFinite(Number(parsed.minLength))
        ? Math.min(24, Math.max(3, Number(parsed.minLength)))
        : DEFAULT_HARDWARE_PROFILE.minLength,
    };
  } catch (err) {
    void err;
    return DEFAULT_HARDWARE_PROFILE;
  }
}

export function saveAutoIdHardwareProfile(
  patch: Partial<AutoIdHardwareProfile>
): AutoIdHardwareProfile {
  const next = { ...getAutoIdHardwareProfile(), ...patch };
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(HARDWARE_PROFILE_KEY, JSON.stringify(next));
    } catch (err) {
      void err;
    }
  }
  return next;
}

// ============================================================================
// Offline O(1) Lookup Index (strictly scoped by businessId + branchId)
// ============================================================================
let memoryLookupIndex: Record<string, ScanLookupHit> = {};
let lookupHydrated = false;
let activeScanScope: { businessId?: string; branchId?: string } = {};

export function setActiveScanScope(
  scope: { businessId?: string; branchId?: string } | null
): void {
  activeScanScope = scope
    ? {
        businessId: scope.businessId?.trim() || undefined,
        branchId: scope.branchId?.trim() || undefined,
      }
    : {};
}

export function clearScanLookupMemory(): void {
  memoryLookupIndex = {};
  lookupHydrated = true;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(LOOKUP_INDEX_KEY);
    } catch (err) {
      void err;
    }
  }
}

function buildScopedLookupKey(
  rawCleanKey: string,
  businessId?: string,
  branchId?: string
): string {
  const bId = (branchId || '').trim();
  const bizId = (businessId || '').trim();
  if (bId) return `br:${bId}::${rawCleanKey}`;
  if (bizId) return `biz:${bizId}::${rawCleanKey}`;
  return rawCleanKey;
}

function isHitAllowedForActiveScope(hit: ScanLookupHit | undefined): boolean {
  if (!hit) return false;
  if (activeScanScope.branchId) {
    if (!hit.branchId || hit.branchId !== activeScanScope.branchId) {
      return false;
    }
  }
  if (activeScanScope.businessId && hit.businessId && hit.businessId !== activeScanScope.businessId) {
    return false;
  }
  return true;
}

function ensureLookupIndexHydrated(): Record<string, ScanLookupHit> {
  if (lookupHydrated) return memoryLookupIndex;
  lookupHydrated = true;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = window.localStorage.getItem(LOOKUP_INDEX_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, ScanLookupHit>;
        if (parsed && typeof parsed === 'object') {
          memoryLookupIndex = parsed;
        }
      }
    } catch (err) {
      void err;
    }
  }
  return memoryLookupIndex;
}

export type ScanLookupEntry =
  | { keys: Array<string | undefined>; hit: ScanLookupHit }
  | {
      token?: string;
      code?: string;
      entityKind?: ScanLookupHit['kind'];
      entityType?: ScanLookupHit['kind'] | string;
      entityId: string;
      vertical?: string;
      businessId?: string;
      branchId?: string;
      label: string;
      subtitle?: string;
      meta?: Record<string, unknown>;
    };

function normalizeLookupKind(raw?: string): ScanLookupHit['kind'] {
  if (
    raw === 'client' ||
    raw === 'product' ||
    raw === 'lot' ||
    raw === 'parcel' ||
    raw === 'vehicle' ||
    raw === 'asset' ||
    raw === 'document' ||
    raw === 'staff'
  ) {
    return raw;
  }
  return 'client';
}

export function registerScanLookupEntries(entries: ScanLookupEntry[]): number {
  const index = ensureLookupIndexHydrated();
  let added = 0;
  for (const entry of entries) {
    let keys: Array<string | undefined>;
    let hit: ScanLookupHit;
    if ('keys' in entry) {
      keys = entry.keys;
      hit = {
        ...entry.hit,
        businessId: entry.hit.businessId || activeScanScope.businessId,
        branchId: entry.hit.branchId || activeScanScope.branchId,
      };
    } else {
      const primaryToken = entry.token || entry.code;
      keys = [primaryToken, entry.entityId];
      hit = {
        kind: normalizeLookupKind(entry.entityKind || (entry.entityType ? String(entry.entityType) : undefined)),
        id: entry.entityId,
        vertical: entry.vertical,
        entityType: entry.entityType ? String(entry.entityType) : undefined,
        businessId: entry.businessId || activeScanScope.businessId,
        branchId: entry.branchId || activeScanScope.branchId,
        label: entry.label,
        subtitle: entry.subtitle,
        tokenValue: primaryToken,
      };
    }
    for (const rawKey of keys) {
      if (!rawKey) continue;
      const clean = normalizeUid(rawKey).toLowerCase();
      if (!clean) continue;
      const scopedKey = buildScopedLookupKey(clean, hit.businessId, hit.branchId);
      index[scopedKey] = hit;
      added++;
    }
  }
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(LOOKUP_INDEX_KEY, JSON.stringify(index));
    } catch (err) {
      void err;
    }
  }
  return added;
}

function lookupNormalizedInScope(
  index: Record<string, ScanLookupHit>,
  rawNormalized: string
): ScanLookupHit | undefined {
  if (activeScanScope.branchId) {
    const brHit = index[buildScopedLookupKey(rawNormalized, activeScanScope.businessId, activeScanScope.branchId)];
    if (isHitAllowedForActiveScope(brHit)) return brHit;
    return undefined;
  }
  if (activeScanScope.businessId) {
    const bizHit = index[buildScopedLookupKey(rawNormalized, activeScanScope.businessId)];
    if (isHitAllowedForActiveScope(bizHit)) return bizHit;
  }
  const unscopedHit = index[rawNormalized];
  return isHitAllowedForActiveScope(unscopedHit) ? unscopedHit : undefined;
}

export function lookupScanCode(code: string): ScanLookupHit | undefined {
  const index = ensureLookupIndexHydrated();
  const unwrapped = extractAutoIdTokenFromInput(code);
  const norm = normalizeUid(unwrapped).toLowerCase();
  const direct = lookupNormalizedInScope(index, norm);
  if (direct) return direct;
  const parsed = parseAtriumToken(unwrapped);
  if (parsed.raw) {
    const byRaw = lookupNormalizedInScope(index, normalizeUid(parsed.raw).toLowerCase());
    if (byRaw) return byRaw;
  }
  if (parsed.entityId) {
    const byEntity = lookupNormalizedInScope(index, normalizeUid(parsed.entityId).toLowerCase());
    if (byEntity) return byEntity;
  }
  if (parsed.scaleData?.pluCode) {
    const byPlu = lookupNormalizedInScope(index, parsed.scaleData.pluCode.toLowerCase());
    if (byPlu) return byPlu;
  }
  return undefined;
}

export function getRecentLocalScanAudits(): LocalScanAuditEntry[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(SCAN_AUDIT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LocalScanAuditEntry[]) : [];
  } catch (err) {
    void err;
    return [];
  }
}

function appendLocalScanAudit(entry: LocalScanAuditEntry): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const existing = getRecentLocalScanAudits();
    const updated = [entry, ...existing].slice(0, 80);
    window.localStorage.setItem(SCAN_AUDIT_KEY, JSON.stringify(updated));
  } catch (err) {
    void err;
  }
}

// ============================================================================
// Web Audio Synthesized Beep Feedback (zero external files)
// ============================================================================
export function playScanFeedbackTone(kind: 'ok' | 'warn' | 'err' = 'ok'): void {
  if (!getAutoIdHardwareProfile().audioFeedbackEnabled) return;
  if (typeof window === 'undefined') return;
  const AudioCtx =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;
  try {
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = kind === 'err' ? 'sawtooth' : 'sine';
    const now = ctx.currentTime;
    if (kind === 'ok') {
      osc.frequency.setValueAtTime(1046.5, now);
      osc.frequency.setValueAtTime(1318.5, now + 0.06);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.start(now);
      osc.stop(now + 0.17);
    } else if (kind === 'warn') {
      osc.frequency.setValueAtTime(660, now);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.23);
    } else {
      osc.frequency.setValueAtTime(310, now);
      osc.frequency.setValueAtTime(220, now + 0.11);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.start(now);
      osc.stop(now + 0.29);
    }
    setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 380);
  } catch (err) {
    void err;
  }
}

// ============================================================================
// ScanBus Event Hub + Global HID Keyboard-Wedge Listener
// ============================================================================
export type ScanSubscriber = (event: ScanEvent) => boolean | void;

const subscribers = new Set<ScanSubscriber>();
let lastEmitKey = '';
let lastEmitAt = 0;

export function subscribeScanBus(handler: ScanSubscriber): () => void {
  subscribers.add(handler);
  return () => {
    subscribers.delete(handler);
  };
}

export function emitScanEvent(rawCode: string, channel: ScanChannel): ScanEvent | null {
  const profile = getAutoIdHardwareProfile();
  let cleaned = (rawCode || '').trim();
  if (profile.stripPrefix && cleaned.startsWith(profile.stripPrefix)) {
    cleaned = cleaned.slice(profile.stripPrefix.length).trim();
  }
  if (!cleaned) return null;

  const unwrapped = extractAutoIdTokenFromInput(cleaned);
  const now = Date.now();
  const dedupeKey = `${channel}:${unwrapped}`;
  if (dedupeKey === lastEmitKey && now - lastEmitAt < 400) {
    return null;
  }
  lastEmitKey = dedupeKey;
  lastEmitAt = now;

  const normalized = normalizeUid(unwrapped);
  const parsed = parseAtriumToken(cleaned);
  const lookupHit = lookupScanCode(cleaned);

  const event: ScanEvent = {
    id: `scan_${now}_${Math.random().toString(36).slice(2, 7)}`,
    raw: cleaned,
    normalized,
    channel,
    parsed,
    lookupHit,
    timestamp: new Date(now).toISOString(),
  };

  appendLocalScanAudit({
    id: event.id,
    rawCode: cleaned,
    format: parsed.format,
    channel,
    resolvedKind: lookupHit?.kind,
    resolvedLabel: lookupHit?.label,
    timestamp: event.timestamp,
  });

  // Notify subscribers in LIFO order (topmost active modal/view takes precedence)
  const list = Array.from(subscribers).reverse();
  let handled = false;
  for (const sub of list) {
    try {
      const res = sub(event);
      if (res === true) {
        handled = true;
        break;
      }
    } catch (err) {
      void err;
    }
  }

  playScanFeedbackTone(handled || lookupHit ? 'ok' : 'warn');
  return event;
}

let hidListenerAttached = false;

export function attachGlobalHidScanner(): () => void {
  if (typeof window === 'undefined' || hidListenerAttached) {
    return () => undefined;
  }
  hidListenerAttached = true;

  let buffer = '';
  let lastKeyTs = 0;

  const resetBuffer = () => {
    buffer = '';
    lastKeyTs = 0;
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const profile = getAutoIdHardwareProfile();
    if (!profile.hidWedgeEnabled) return;

    const target = e.target as HTMLElement | null;
    if (target) {
      const tag = target.tagName;
      const isEditable =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target.isContentEditable;
      const allowCapture = target.getAttribute('data-scan-capture') === 'true';
      const isPinInput = target.getAttribute('data-pin-input') === 'true';
      if (isPinInput || (isEditable && !allowCapture)) {
        resetBuffer();
        return;
      }
    }

    const now = performance.now();
    if (lastKeyTs > 0 && now - lastKeyTs > profile.maxInterKeyMs) {
      buffer = '';
    }

    const isTerminator =
      (e.key === 'Enter' && (profile.suffixMode === 'enter' || profile.suffixMode === 'both')) ||
      (e.key === 'Tab' && (profile.suffixMode === 'tab' || profile.suffixMode === 'both'));

    if (isTerminator) {
      if (buffer.length >= profile.minLength && now - lastKeyTs <= profile.maxInterKeyMs * 2) {
        e.preventDefault();
        const captured = buffer;
        resetBuffer();
        emitScanEvent(captured, 'hid_wedge');
      } else {
        resetBuffer();
      }
      return;
    }

    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      buffer += e.key;
      lastKeyTs = now;
    }
  };

  window.addEventListener('keydown', onKeyDown, true);
  return () => {
    window.removeEventListener('keydown', onKeyDown, true);
    hidListenerAttached = false;
  };
}

// ============================================================================
// WebNFC Reader & NDEF Tag Writer
// ============================================================================
interface WebNdefRecord {
  recordType: string;
  data?: DataView;
  encoding?: string;
}

interface WebNdefReadingEvent extends Event {
  serialNumber?: string;
  message?: { records?: WebNdefRecord[] };
}

interface WebNdefReader {
  scan: (options?: { signal?: AbortSignal }) => Promise<void>;
  write: (message: {
    records: Array<{ recordType: string; data: string }>;
  }) => Promise<void>;
  addEventListener: (type: string, listener: (evt: WebNdefReadingEvent) => void) => void;
}

type WebNdefConstructor = new () => WebNdefReader;

function getNdefCtor(): WebNdefConstructor | null {
  if (typeof window === 'undefined') return null;
  const ctor = (window as Window & { NDEFReader?: WebNdefConstructor }).NDEFReader;
  return typeof ctor === 'function' ? ctor : null;
}

export function isWebNfcSupported(): boolean {
  return getNdefCtor() !== null;
}

export interface ParsedNdefRecord {
  recordType: string;
  data: string;
}

export async function startWebNfcSession(params: {
  onTagRead: (result: {
    uid: string;
    ndefText?: string;
    ndefUrl?: string;
    ndefRecords: ParsedNdefRecord[];
  }) => void;
  onError?: (message: string) => void;
}): Promise<() => void> {
  const NdefCtor = getNdefCtor();
  if (!NdefCtor) {
    params.onError?.('WebNFC is only supported in Chrome/Edge on Android devices.');
    return () => undefined;
  }
  const controller = new AbortController();
  try {
    const reader = new NdefCtor();
    reader.addEventListener('reading', (evt) => {
      const records = evt.message?.records || [];
      const parsedRecords: ParsedNdefRecord[] = [];
      let ndefText = '';
      let ndefUrl = '';

      for (const rec of records) {
        if (!rec?.data) continue;
        try {
          const decoder = new TextDecoder(rec.encoding || 'utf-8');
          const decoded = decoder.decode(rec.data).trim();
          if (!decoded) continue;
          parsedRecords.push({ recordType: rec.recordType || 'unknown', data: decoded });
          if (rec.recordType === 'url' && !ndefUrl) {
            ndefUrl = decoded;
          } else if (rec.recordType === 'text' && !ndefText) {
            ndefText = decoded;
          } else if (!ndefText) {
            ndefText = decoded;
          }
        } catch (err) {
          void err;
        }
      }

      const preferredToken = ndefText || ndefUrl || '';
      const uid = normalizeUid(evt.serialNumber || preferredToken || '');
      if (uid || preferredToken) {
        params.onTagRead({
          uid: uid || preferredToken,
          ndefText: ndefText || undefined,
          ndefUrl: ndefUrl || undefined,
          ndefRecords: parsedRecords,
        });
        emitScanEvent(preferredToken || uid, 'web_nfc');
      }
    });
    await reader.scan({ signal: controller.signal });
    return () => controller.abort();
  } catch (err) {
    params.onError?.(err instanceof Error ? err.message : 'Unable to start WebNFC reader');
    return () => controller.abort();
  }
}

export async function writeWebNfcTag(
  payload: string | { token: string; url?: string }
): Promise<{ ok: boolean; recordsWritten?: number; error?: string }> {
  const NdefCtor = getNdefCtor();
  if (!NdefCtor) {
    return {
      ok: false,
      error: 'WebNFC requires Chrome/Edge on an NFC-enabled Android device.',
    };
  }
  const rawToken = typeof payload === 'string' ? extractAutoIdTokenFromInput(payload) : extractAutoIdTokenFromInput(payload.token);
  const explicitUrl = typeof payload === 'string'
    ? (/^https?:\/\//i.test(payload.trim()) ? payload.trim() : buildVerificationUrl(rawToken))
    : (payload.url || buildVerificationUrl(rawToken));

  const records: Array<{ recordType: string; data: string }> = [];
  if (explicitUrl && /^https?:\/\//i.test(explicitUrl)) {
    records.push({ recordType: 'url', data: explicitUrl });
  }
  if (rawToken) {
    records.push({ recordType: 'text', data: rawToken });
  }
  if (records.length === 0) {
    return { ok: false, error: 'Empty NFC payload' };
  }

  try {
    const writer = new NdefCtor();
    await writer.write({ records });
    playScanFeedbackTone('ok');
    return { ok: true, recordsWritten: records.length };
  } catch (err) {
    playScanFeedbackTone('err');
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to write NFC tag',
    };
  }
}
