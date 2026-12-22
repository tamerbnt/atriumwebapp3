import { SPECTRAL_PALETTE } from '../../website/resources/svgRecipes';

export type AvatarArchetypeId =
  | 'strategist'
  | 'builder'
  | 'architect'
  | 'pilot'
  | 'guardian'
  | 'analyst'
  | 'artisan'
  | 'messenger'
  | 'navigator'
  | 'maestro'
  | 'pioneer'
  | 'watcher';

export type AvatarColorwayId =
  | 'crimson'
  | 'amber'
  | 'solar'
  | 'meadow'
  | 'teal'
  | 'cobalt'
  | 'violet'
  | 'magenta';

export interface AvatarColorway {
  id: AvatarColorwayId;
  primary: string;
  secondary: string;
  bg: string;
  ink: string;
  label: { en: string; fr: string; ar: string };
}

export interface AvatarPreset {
  id: AvatarArchetypeId;
  defaultColorway: AvatarColorwayId;
  label: { en: string; fr: string; ar: string };
}

/**
 * Curated colorways grounded in the app's 8-stop SPECTRAL_PALETTE
 * and Constructivist Poster grounds (#0E0B0A / #F1E9DC).
 */
export const AVATAR_COLORWAYS: readonly AvatarColorway[] = [
  {
    id: 'crimson',
    primary: SPECTRAL_PALETTE[0], // #E8473F
    secondary: '#F2C23A',
    bg: '#0E0B0A',
    ink: '#F1E9DC',
    label: { en: 'Vermilion', fr: 'Vermillon', ar: 'قرمزي' },
  },
  {
    id: 'amber',
    primary: SPECTRAL_PALETTE[1], // #F28A2E
    secondary: '#E8473F',
    bg: '#16110E',
    ink: '#F5EDE0',
    label: { en: 'Amber', fr: 'Ambre', ar: 'كهرماني' },
  },
  {
    id: 'solar',
    primary: SPECTRAL_PALETTE[2], // #F2C23A
    secondary: '#0E0B0A',
    bg: '#18140F',
    ink: '#F7F1E5',
    label: { en: 'Solar', fr: 'Solaire', ar: 'شمسي' },
  },
  {
    id: 'meadow',
    primary: SPECTRAL_PALETTE[3], // #8FCB6B
    secondary: '#3DB9A8',
    bg: '#0F1611',
    ink: '#F1F5EC',
    label: { en: 'Sage', fr: 'Sauge', ar: 'عشبي' },
  },
  {
    id: 'teal',
    primary: SPECTRAL_PALETTE[4], // #3DB9A8
    secondary: '#4A86E6',
    bg: '#0C1414',
    ink: '#EDF5F4',
    label: { en: 'Lagoon', fr: 'Lagune', ar: 'فيروزي' },
  },
  {
    id: 'cobalt',
    primary: SPECTRAL_PALETTE[5], // #4A86E6
    secondary: '#8E5BE3',
    bg: '#0D111A',
    ink: '#EEF2FA',
    label: { en: 'Cobalt', fr: 'Cobalt', ar: 'أزرق كوبالت' },
  },
  {
    id: 'violet',
    primary: SPECTRAL_PALETTE[6], // #8E5BE3
    secondary: '#E0589B',
    bg: '#120E19',
    ink: '#F4EFFA',
    label: { en: 'Iris', fr: 'Iris', ar: 'بنفسجي' },
  },
  {
    id: 'magenta',
    primary: SPECTRAL_PALETTE[7], // #E0589B
    secondary: '#F28A2E',
    bg: '#180E14',
    ink: '#FAF0F4',
    label: { en: 'Rose', fr: 'Rose', ar: 'وردي' },
  },
] as const;

/**
 * 12 universal geometric emblem archetypes usable across all 16 business categories.
 * Stored in DB as `preset:<archetype>:<colorway>` (<= 32 bytes, zero image hosting).
 */
export const AVATAR_PRESETS: readonly AvatarPreset[] = [
  {
    id: 'strategist',
    defaultColorway: 'crimson',
    label: { en: 'Strategist', fr: 'Stratège', ar: 'الاستراتيجي' },
  },
  {
    id: 'builder',
    defaultColorway: 'amber',
    label: { en: 'Builder', fr: 'Bâtisseur', ar: 'البنّاء' },
  },
  {
    id: 'architect',
    defaultColorway: 'cobalt',
    label: { en: 'Architect', fr: 'Architecte', ar: 'المعماري' },
  },
  {
    id: 'pilot',
    defaultColorway: 'teal',
    label: { en: 'Pilot', fr: 'Pilote', ar: 'القيادي' },
  },
  {
    id: 'guardian',
    defaultColorway: 'meadow',
    label: { en: 'Guardian', fr: 'Gardien', ar: 'الحارس' },
  },
  {
    id: 'analyst',
    defaultColorway: 'violet',
    label: { en: 'Analyst', fr: 'Analyste', ar: 'المحلل' },
  },
  {
    id: 'artisan',
    defaultColorway: 'solar',
    label: { en: 'Artisan', fr: 'Artisan', ar: 'الحرفي' },
  },
  {
    id: 'messenger',
    defaultColorway: 'magenta',
    label: { en: 'Messenger', fr: 'Messager', ar: 'المرسل' },
  },
  {
    id: 'navigator',
    defaultColorway: 'cobalt',
    label: { en: 'Navigator', fr: 'Navigateur', ar: 'الملاح' },
  },
  {
    id: 'maestro',
    defaultColorway: 'crimson',
    label: { en: 'Maestro', fr: 'Maestro', ar: 'المايسترو' },
  },
  {
    id: 'pioneer',
    defaultColorway: 'amber',
    label: { en: 'Pioneer', fr: 'Pionnier', ar: 'الرائد' },
  },
  {
    id: 'watcher',
    defaultColorway: 'teal',
    label: { en: 'Watcher', fr: 'Veilleur', ar: 'المراقب' },
  },
] as const;

const ARCHETYPE_SET = new Set<string>(AVATAR_PRESETS.map((p) => p.id));
const COLORWAY_MAP = new Map<string, AvatarColorway>(
  AVATAR_COLORWAYS.map((c) => [c.id, c])
);
const PRESET_MAP = new Map<string, AvatarPreset>(
  AVATAR_PRESETS.map((p) => [p.id, p])
);

export const AVATAR_PRESET_ID_REGEX = /^preset:([a-z0-9_]+):([a-z0-9_]+)$/;

export interface ParsedAvatarPreset {
  raw: string;
  archetype: AvatarArchetypeId;
  colorway: AvatarColorwayId;
  palette: AvatarColorway;
  preset: AvatarPreset;
}

export function formatAvatarPresetId(
  archetype: AvatarArchetypeId,
  colorway: AvatarColorwayId
): string {
  return `preset:${archetype}:${colorway}`;
}

export function isValidAvatarPresetId(value?: string | null): value is string {
  if (!value || typeof value !== 'string') return false;
  const match = value.trim().match(AVATAR_PRESET_ID_REGEX);
  if (!match) return false;
  return ARCHETYPE_SET.has(match[1]) && COLORWAY_MAP.has(match[2]);
}

export function parseAvatarPresetId(value?: string | null): ParsedAvatarPreset | null {
  if (!value || typeof value !== 'string') return null;
  const trimmed = value.trim();
  const match = trimmed.match(AVATAR_PRESET_ID_REGEX);
  if (!match) return null;
  const preset = PRESET_MAP.get(match[1]);
  const palette = COLORWAY_MAP.get(match[2]);
  if (!preset || !palette) return null;
  return {
    raw: trimmed,
    archetype: preset.id,
    colorway: palette.id,
    palette,
    preset,
  };
}

export function getDefaultAvatarPresetIdForRole(role?: string | null): string {
  const key = String(role || '').toLowerCase();
  if (key.includes('owner') || key.includes('director') || key.includes('proprietaire')) {
    return formatAvatarPresetId('strategist', 'crimson');
  }
  if (key.includes('manager') || key.includes('gerant')) {
    return formatAvatarPresetId('architect', 'cobalt');
  }
  if (key.includes('cashier') || key.includes('caissier')) {
    return formatAvatarPresetId('navigator', 'solar');
  }
  if (key.includes('tech') || key.includes('mechanic') || key.includes('engineer')) {
    return formatAvatarPresetId('builder', 'amber');
  }
  if (key.includes('doctor') || key.includes('medecin') || key.includes('nurse')) {
    return formatAvatarPresetId('guardian', 'teal');
  }
  if (key.includes('account') || key.includes('audit') || key.includes('cfo')) {
    return formatAvatarPresetId('analyst', 'violet');
  }
  if (key.includes('stylist') || key.includes('creative') || key.includes('artisan')) {
    return formatAvatarPresetId('artisan', 'magenta');
  }
  return formatAvatarPresetId('pioneer', 'meadow');
}
