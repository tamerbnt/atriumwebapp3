import { configureMotion, type MotionTier } from '../atrium/motion/env';
import { Motion } from './atriumSprings';
import {
  setReducedMotionOverride,
  setInstantMotionOverride,
  snapAllKineticSprings,
} from '../components/ui/kinetic/kineticMotion';

export type { MotionTier };

export const MOTION_FAST_BOOT_KEY = 'atrium_motion_tier';
export const USER_MOTION_PREFS_KEY = 'atrium_user_motion_prefs';
export const WORKSPACE_MOTION_DEFAULTS_KEY = 'atrium_workspace_motion_defaults';

export interface StoredUserMotionPref {
  tier: MotionTier;
  updatedAt: number;
}

const VALID_TIERS = new Set<MotionTier>(['full', 'lite', 'off']);

export function normalizeMotionTier(val: unknown): MotionTier | null {
  if (val === 'full' || val === 'lite' || val === 'off') return val;
  return null;
}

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
    // ignore storage quota errors
  }
}

export function buildMotionIdentityKeys(params: {
  staffId?: string | null;
  userId?: string | null;
}): string[] {
  const keys: string[] = [];
  if (params.staffId) keys.push(`staff:${params.staffId}`);
  if (params.userId) keys.push(`user:${params.userId}`);
  if (keys.length === 0) keys.push('device');
  return keys;
}

export function readUserMotionOverride(params: {
  staffId?: string | null;
  userId?: string | null;
}): StoredUserMotionPref | null {
  const map = readJsonRecord<StoredUserMotionPref>(USER_MOTION_PREFS_KEY);
  for (const k of buildMotionIdentityKeys(params)) {
    const entry = map[k];
    if (entry && VALID_TIERS.has(entry.tier)) {
      return {
        tier: entry.tier,
        updatedAt: typeof entry.updatedAt === 'number' ? entry.updatedAt : 0,
      };
    }
  }
  return null;
}

export function writeUserMotionOverride(
  tier: MotionTier,
  params: { staffId?: string | null; userId?: string | null; updatedAt?: number }
): void {
  const map = readJsonRecord<StoredUserMotionPref>(USER_MOTION_PREFS_KEY);
  const stamp = params.updatedAt ?? Date.now();
  const payload: StoredUserMotionPref = { tier, updatedAt: stamp };

  if (params.staffId) {
    map[`staff:${params.staffId}`] = payload;
  } else if (params.userId) {
    map[`user:${params.userId}`] = payload;
    map.device = payload;
  } else {
    map.device = payload;
  }

  writeJsonRecord(USER_MOTION_PREFS_KEY, map);
  writeFastBootMotionTier(tier);
}

export function clearUserMotionOverride(params: {
  staffId?: string | null;
  userId?: string | null;
}): void {
  const map = readJsonRecord<StoredUserMotionPref>(USER_MOTION_PREFS_KEY);
  let changed = false;
  if (params.staffId && map[`staff:${params.staffId}`]) {
    delete map[`staff:${params.staffId}`];
    changed = true;
  } else {
    if (params.userId && map[`user:${params.userId}`]) {
      delete map[`user:${params.userId}`];
      changed = true;
    }
    if (map.device) {
      delete map.device;
      changed = true;
    }
  }
  if (changed) {
    writeJsonRecord(USER_MOTION_PREFS_KEY, map);
  }
}

export function readCachedWorkspaceMotionDefault(businessId?: string | null): MotionTier | null {
  if (!businessId) return null;
  const map = readJsonRecord<MotionTier>(WORKSPACE_MOTION_DEFAULTS_KEY);
  return normalizeMotionTier(map[businessId]);
}

export function writeCachedWorkspaceMotionDefault(businessId: string | null | undefined, tier: MotionTier | null): void {
  if (!businessId) return;
  const map = readJsonRecord<MotionTier>(WORKSPACE_MOTION_DEFAULTS_KEY);
  if (tier === null) {
    delete map[businessId];
  } else {
    map[businessId] = tier;
  }
  writeJsonRecord(WORKSPACE_MOTION_DEFAULTS_KEY, map);
}

export function readFastBootMotionTier(): MotionTier | null {
  const storage = safeGetStorage();
  if (!storage) return null;
  try {
    return normalizeMotionTier(storage.getItem(MOTION_FAST_BOOT_KEY));
  } catch {
    return null;
  }
}

export function writeFastBootMotionTier(tier: MotionTier): void {
  const storage = safeGetStorage();
  if (!storage) return;
  try {
    storage.setItem(MOTION_FAST_BOOT_KEY, tier);
  } catch {
    // ignore storage errors
  }
}

/**
 * Deterministic end-to-end preference resolution:
 * 1. Explicit personal override (active staff / user profile / device fallback)
 * 2. Cloud auth user metadata (if newer or if no local user override exists yet)
 * 3. Workspace default configured by an owner/admin
 * 4. Fast-boot device cache (only when no account/workspace config exists yet)
 * 5. Default: 'full' (animations enabled until changed)
 */
export function resolveEffectiveMotionTier(params: {
  staffId?: string | null;
  userId?: string | null;
  businessId?: string | null;
  workspaceDefault?: MotionTier | null;
  cloudMetadataTier?: MotionTier | null;
  cloudUpdatedAt?: number | null;
}): MotionTier {
  const localUserPref = readUserMotionOverride({
    staffId: params.staffId,
    userId: params.userId,
  });

  // If signing in on an acting staff session with its own override, keep staff override authoritative.
  if (params.staffId) {
    if (localUserPref) return localUserPref.tier;
  } else {
    const cloudTier = normalizeMotionTier(params.cloudMetadataTier);
    const cloudStamp = typeof params.cloudUpdatedAt === 'number' ? params.cloudUpdatedAt : 0;
    if (cloudTier && (!localUserPref || cloudStamp > localUserPref.updatedAt)) {
      return cloudTier;
    }
    if (localUserPref) {
      return localUserPref.tier;
    }
  }

  const wsTier =
    normalizeMotionTier(params.workspaceDefault) ??
    readCachedWorkspaceMotionDefault(params.businessId);
  if (wsTier) return wsTier;

  const fastBoot = readFastBootMotionTier();
  if (fastBoot && !params.staffId && !params.userId) return fastBoot;

  return 'full';
}

type TierListener = (tier: MotionTier) => void;
const tierListeners = new Set<TierListener>();
let currentAppliedTier: MotionTier = 'full';

export function getAppliedMotionTier(): MotionTier {
  return currentAppliedTier;
}

export function subscribeMotionTierChange(listener: TierListener): () => void {
  tierListeners.add(listener);
  return () => {
    tierListeners.delete(listener);
  };
}

/**
 * Single Unified Motion Coordinator:
 * Keeps all four motion subsystems + DOM attribute + live scroll/overscroll subscribers in lockstep.
 */
export function applyUnifiedMotionTier(tier: MotionTier): MotionTier {
  const resolved: MotionTier = normalizeMotionTier(tier) ?? 'full';
  currentAppliedTier = resolved;

  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-atr-motion', resolved);
  }

  // User-selected tier is authoritative (never silently overridden by OS reduced-motion when user chose 'full').
  configureMotion({ tier: resolved, respectReducedMotion: false });
  Motion.configure({ tier: resolved, respectReducedMotion: false });

  setReducedMotionOverride(resolved !== 'full');
  setInstantMotionOverride(resolved === 'off');
  if (resolved !== 'full') {
    snapAllKineticSprings();
  }

  writeFastBootMotionTier(resolved);
  tierListeners.forEach((fn) => {
    try {
      fn(resolved);
    } catch {
      // keep coordinator resilient
    }
  });

  return resolved;
}

export function initUnifiedMotionFromStorage(): MotionTier {
  let staffId: string | null = null;
  let userId: string | null = null;
  let businessId: string | null = null;
  let workspaceDefault: MotionTier | null = null;

  const storage = safeGetStorage();
  if (storage) {
    try {
      const raw = storage.getItem('atrium_erp_desktop_v2');
      if (raw) {
        const parsed = JSON.parse(raw);
        staffId = parsed?.actingStaffSession?.staffId || null;
        userId = parsed?.currentUser?.id || parsed?.account?.id || null;
        businessId = parsed?.currentBusinessId || null;
        if (businessId && parsed?.businessConfigs?.[businessId]?.defaultMotionTier) {
          workspaceDefault = normalizeMotionTier(parsed.businessConfigs[businessId].defaultMotionTier);
        }
      }
    } catch {
      // ignore parse failures on pre-boot read
    }
  }

  const tier = resolveEffectiveMotionTier({
    staffId,
    userId,
    businessId,
    workspaceDefault,
  });
  return applyUnifiedMotionTier(tier);
}

export function getNextMotionTier(current: MotionTier): MotionTier {
  if (current === 'full') return 'lite';
  if (current === 'lite') return 'off';
  return 'full';
}
