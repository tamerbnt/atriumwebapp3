import { LOCAL_STORAGE_REGISTRY } from '../config/localStorageRegistry';

export const STORAGE_CACHE_VERSION_KEY = 'atrium_storage_schema_version_v1';
export const CURRENT_STORAGE_CACHE_VERSION = 2;

export type StorageFamilyName =
  | 'group_a_store'
  | 'medical'
  | 'garage'
  | 'legal'
  | 'logistics'
  | 'contractor'
  | 'agriculture'
  | 'manufacturing'
  | 'realestate';

export interface StorageMigrationState {
  version: number;
  migratedAt: string;
  migratedFamilies: StorageFamilyName[];
  normalizedKeys: string[];
  legacyKeysCleaned: string[];
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

const FAMILY_KEY_PREFIXES: ReadonlyArray<{
  family: StorageFamilyName;
  prefixes: string[];
}> = [
  { family: 'medical', prefixes: ['atrium_medical_'] },
  { family: 'garage', prefixes: ['atrium_garage_'] },
  { family: 'legal', prefixes: ['atrium_legal_'] },
  { family: 'logistics', prefixes: ['atrium_logistics_'] },
  { family: 'contractor', prefixes: ['atrium_contractor_'] },
  { family: 'agriculture', prefixes: ['atrium_agri_'] },
  { family: 'manufacturing', prefixes: ['atrium_mfg_'] },
  { family: 'realestate', prefixes: ['atrium_realestate_'] },
  {
    family: 'group_a_store',
    prefixes: ['atrium_erp_desktop_v2', 'atrium_gym_', 'atrium_staff_'],
  },
];

const LEGACY_STORAGE_KEY_ALIASES: Readonly<Record<string, string>> = {
  atrium_app_state_v1: 'atrium_erp_desktop_v2',
  atrium_app_state_v2: 'atrium_erp_desktop_v2',
};

function sanitizeArrayCachePayload(raw: string): { changed: boolean; serialized: string } | null {
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const cleaned = parsed.filter(
        (entry) => entry && typeof entry === 'object' && !Array.isArray(entry)
      );
      if (cleaned.length !== parsed.length) {
        return { changed: true, serialized: JSON.stringify(cleaned) };
      }
      return { changed: false, serialized: raw };
    }
    if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { items?: unknown }).items)) {
      // Unwrap envelope v1 cache payloads `{ items: [...] }` into canonical array cache
      const cleaned = (parsed as { items: unknown[] }).items.filter(
        (entry) => entry && typeof entry === 'object'
      );
      return { changed: true, serialized: JSON.stringify(cleaned) };
    }
    return null;
  } catch {
    return null;
  }
}

export function getRegisteredVerticalCacheKeysByFamily(
  family: StorageFamilyName
): string[] {
  const familyDef = FAMILY_KEY_PREFIXES.find((f) => f.family === family);
  if (!familyDef) return [];
  return LOCAL_STORAGE_REGISTRY.filter(
    (entry) =>
      (entry.scope === 'vertical_cache' || entry.scope === 'legacy_migration') &&
      familyDef.prefixes.some((prefix) => entry.key.startsWith(prefix))
  ).map((entry) => entry.key);
}

/**
 * Executes idempotent versioned cache normalization across Group A and Group B
 * vertical `localStorage` key families (Phase 5 Section 9).
 */
export function runStorageCacheMigrations(storageOverride?: StorageLike): StorageMigrationState {
  const storage: StorageLike | undefined =
    storageOverride ||
    (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
      ? window.localStorage
      : undefined);

  const emptyState: StorageMigrationState = {
    version: CURRENT_STORAGE_CACHE_VERSION,
    migratedAt: new Date().toISOString(),
    migratedFamilies: [],
    normalizedKeys: [],
    legacyKeysCleaned: [],
  };

  if (!storage) {
    return emptyState;
  }

  try {
    const existingRaw = storage.getItem(STORAGE_CACHE_VERSION_KEY);
    if (existingRaw) {
      const existingParsed = JSON.parse(existingRaw) as StorageMigrationState;
      if (existingParsed && Number(existingParsed.version) >= CURRENT_STORAGE_CACHE_VERSION) {
        return existingParsed;
      }
    }
  } catch {
    // Re-run migration if metadata was corrupted
  }

  const normalizedKeys: string[] = [];
  const legacyKeysCleaned: string[] = [];
  const migratedFamilies = new Set<StorageFamilyName>();

  // 1. Migrate legacy app state aliases into canonical key if canonical target is absent
  for (const [legacyKey, canonicalKey] of Object.entries(LEGACY_STORAGE_KEY_ALIASES)) {
    try {
      const legacyVal = storage.getItem(legacyKey);
      const canonicalVal = storage.getItem(canonicalKey);
      if (legacyVal && !canonicalVal) {
        storage.setItem(canonicalKey, legacyVal);
        normalizedKeys.push(canonicalKey);
      }
      if (legacyVal && typeof storage.removeItem === 'function') {
        storage.removeItem(legacyKey);
        legacyKeysCleaned.push(legacyKey);
      }
      migratedFamilies.add('group_a_store');
    } catch {
      // Ignore quota/storage errors safely
    }
  }

  // 2. Normalize all registered Group B vertical caches (exclude non-array config flags)
  for (const entry of LOCAL_STORAGE_REGISTRY) {
    if (entry.scope !== 'vertical_cache') continue;
    try {
      const raw = storage.getItem(entry.key);
      if (!raw) continue;
      // Preserve scalar string/number keys such as trade mode or counter sequence
      if (!raw.trim().startsWith('[') && !raw.trim().startsWith('{')) continue;

      const sanitized = sanitizeArrayCachePayload(raw);
      if (sanitized && sanitized.changed) {
        storage.setItem(entry.key, sanitized.serialized);
        normalizedKeys.push(entry.key);
      }
      for (const fam of FAMILY_KEY_PREFIXES) {
        if (fam.prefixes.some((p) => entry.key.startsWith(p))) {
          migratedFamilies.add(fam.family);
        }
      }
    } catch {
      // Ignore invalid or quota-bound cache entry
    }
  }

  const finalState: StorageMigrationState = {
    version: CURRENT_STORAGE_CACHE_VERSION,
    migratedAt: new Date().toISOString(),
    migratedFamilies: Array.from(migratedFamilies),
    normalizedKeys,
    legacyKeysCleaned,
  };

  try {
    storage.setItem(STORAGE_CACHE_VERSION_KEY, JSON.stringify(finalState));
  } catch {
    // Ignore storage quota errors
  }

  return finalState;
}
