import type { AppPalette, AppTheme, BusinessCategory } from '../../types/index';
import type { EmblemFamily, EmblemGenerator } from '../guideTypes';

export const V7_SPECTRUM_HUES = [
  '#E8473F', // Coral Red
  '#F2B632', // Signature Amber
  '#7CC86E', // Meadow Green
  '#4A9AE0', // Cerulean Blue
  '#B662CC', // Violet
] as const;

export const V7_DARK_GROUND = '#100D0B';
export const V7_WARM_IVORY = '#FBF8F5';
export const V7_CORE_CREAM = '#F2B632';

export interface HeroPaletteThemeColors {
  hero: string;
  heroT: string;
  heroM: string;
  accent: string;
  pri: string;
}

export const HERO_PALETTE_COLORS: Record<AppPalette, Record<AppTheme, HeroPaletteThemeColors>> = {
  default: {
    light: { hero: '#17130F', heroT: '#FBF8F5', heroM: '#A99E92', accent: '#FF8F63', pri: '#C9461F' },
    dark: { hero: '#171513', heroT: '#FBF8F5', heroM: '#A99E92', accent: '#FF8F63', pri: '#E8643F' },
  },
  calm: {
    light: { hero: '#2E4740', heroT: '#F2F5F2', heroM: '#C6D8CE', accent: '#A9D4C0', pri: '#33695A' },
    dark: { hero: '#25423A', heroT: '#F2F7F4', heroM: '#B5CCC1', accent: '#8CCBB0', pri: '#5FB39A' },
  },
  color: {
    light: { hero: '#3A1F8A', heroT: '#FFFFFF', heroM: '#E0D4FF', accent: '#FFB36B', pri: '#D2331F' },
    dark: { hero: '#4A2BB0', heroT: '#FFFFFF', heroM: '#DCD0FF', accent: '#FFB36B', pri: '#FF6A4D' },
  },
  pro: {
    light: { hero: '#0E1A2B', heroT: '#FFFFFF', heroM: '#B9C6D8', accent: '#7FA3F5', pri: '#1E4AB8' },
    dark: { hero: '#1B2B47', heroT: '#FFFFFF', heroM: '#AFC0D8', accent: '#7FA3F5', pri: '#5B8CFF' },
  },
  dune: {
    light: { hero: '#3B4222', heroT: '#FBF6E8', heroM: '#D3D8B0', accent: '#E9B44C', pri: '#B8501F' },
    dark: { hero: '#3F4A22', heroT: '#FBF6E8', heroM: '#D3D8B0', accent: '#E9B44C', pri: '#E8884F' },
  },
  orchid: {
    light: { hero: '#3B2570', heroT: '#FFFFFF', heroM: '#D9CCF2', accent: '#F5A9D6', pri: '#C21AA5' },
    dark: { hero: '#4A2C94', heroT: '#FFFFFF', heroM: '#DCCFF7', accent: '#F5A9D6', pri: '#F062D6' },
  },
  cobalt: {
    light: { hero: '#1B3A9A', heroT: '#FFFFFF', heroM: '#C7D4F7', accent: '#93B4FF', pri: '#FFC21A' },
    dark: { hero: '#1F3FA8', heroT: '#FFFFFF', heroM: '#CBD8FA', accent: '#9DBBFF', pri: '#FFC21A' },
  },
  mocha: {
    light: { hero: '#4A2C1C', heroT: '#FFF8EF', heroM: '#E2CBB4', accent: '#F2B974', pri: '#E7A55B' },
    dark: { hero: '#5A3520', heroT: '#FFF8EF', heroM: '#E6D0B8', accent: '#F5C48A', pri: '#EDB06A' },
  },
  emerald: {
    light: { hero: '#0D5C43', heroT: '#FFFFFF', heroM: '#BFE3D1', accent: '#F2C14E', pri: '#0B7A55' },
    dark: { hero: '#0F6A4C', heroT: '#FFFFFF', heroM: '#C4E8D7', accent: '#FAE08E', pri: '#3DDC97' },
  },
  signal: {
    light: { hero: '#16181D', heroT: '#FFFFFF', heroM: '#B6BAC4', accent: '#FF7A70', pri: '#D92419' },
    dark: { hero: '#4A130E', heroT: '#FFFFFF', heroM: '#E8BDB8', accent: '#FF9A92', pri: '#FF4B3E' },
  },
  glacier: {
    light: { hero: '#24506B', heroT: '#FFFFFF', heroM: '#C4DCEA', accent: '#9BE0FE', pri: '#2AB4F2' },
    dark: { hero: '#1F5A7E', heroT: '#FFFFFF', heroM: '#C6E0EF', accent: '#9BE0FE', pri: '#5CC8FA' },
  },
  ruby: {
    light: { hero: '#9C1118', heroT: '#FFFFFF', heroM: '#FAD2CF', accent: '#FFD2CE', pri: '#D01C22' },
    dark: { hero: '#A8141A', heroT: '#FFFFFF', heroM: '#FAD2CF', accent: '#FFD8D4', pri: '#FF5A52' },
  },
  spectrum: {
    light: { hero: '#2A1470', heroT: '#FFFFFF', heroM: '#E9E6FF', accent: '#A5ABFF', pri: '#4F46E5' },
    dark: { hero: '#2A1470', heroT: '#FFFFFF', heroM: '#E9E6FF', accent: '#A5ABFF', pri: '#8B93FF' },
  },
  aurora: {
    light: { hero: '#062F46', heroT: '#FFFFFF', heroM: '#DDF6F2', accent: '#5EEAD4', pri: '#0F766E' },
    dark: { hero: '#062F46', heroT: '#FFFFFF', heroM: '#DDF6F2', accent: '#5EEAD4', pri: '#2DD4BF' },
  },
  sunrise: {
    light: { hero: '#4A1048', heroT: '#FFFFFF', heroM: '#FFE9E3', accent: '#FDBA74', pri: '#C2410C' },
    dark: { hero: '#4A1048', heroT: '#FFFFFF', heroM: '#FFE9E3', accent: '#FDBA74', pri: '#FB923C' },
  },
  cotton: {
    light: { hero: '#3B1D8F', heroT: '#FFFFFF', heroM: '#EDE9FE', accent: '#C4B5FD', pri: '#6D28D9' },
    dark: { hero: '#3B1D8F', heroT: '#FFFFFF', heroM: '#EDE9FE', accent: '#C4B5FD', pri: '#A78BFA' },
  },
  mist: {
    light: { hero: '#0C3B5C', heroT: '#FFFFFF', heroM: '#E0F2FE', accent: '#7DD3FC', pri: '#0369A1' },
    dark: { hero: '#0C3B5C', heroT: '#FFFFFF', heroM: '#E0F2FE', accent: '#7DD3FC', pri: '#38BDF8' },
  },
  peach: {
    light: { hero: '#5B1236', heroT: '#FFFFFF', heroM: '#FFE4E6', accent: '#FDA4AF', pri: '#BE123C' },
    dark: { hero: '#5B1236', heroT: '#FFFFFF', heroM: '#FFE4E6', accent: '#FDA4AF', pri: '#FB7185' },
  },
};

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const expanded = clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean;
  const num = parseInt(expanded, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function resolveHeroPaletteArtworkColors(
  palette: AppPalette = 'default',
  theme: AppTheme = 'light'
): {
  ground: string;
  ink: string;
  muted: string;
  cream: string;
  accent: string;
  pri: string;
  priVivid: string;
  palette5: [string, string, string, string, string];
  spectrum6: [string, string, string, string, string, string];
} {
  const palSet = HERO_PALETTE_COLORS[palette] || HERO_PALETTE_COLORS.default;
  const tokens = palSet[theme === 'dark' ? 'dark' : 'light'];
  const priVivid = shiftHexHsl(tokens.pri, 0, 0.04, 0.08);
  const accentSoft = shiftHexHsl(tokens.accent, 0, -0.06, 0.06);
  const priDeep = shiftHexHsl(tokens.pri, 0, -0.08, -0.04);

  const palette5: [string, string, string, string, string] = [
    tokens.accent,
    priVivid,
    tokens.pri,
    accentSoft,
    tokens.heroM,
  ];
  const spectrum6: [string, string, string, string, string, string] = [
    tokens.accent,
    tokens.pri,
    priVivid,
    accentSoft,
    tokens.heroM,
    priDeep,
  ];

  return {
    ground: tokens.hero,
    ink: tokens.heroT,
    muted: tokens.heroM,
    cream: tokens.accent,
    accent: tokens.accent,
    pri: tokens.pri,
    priVivid,
    palette5,
    spectrum6,
  };
}

export type EmblemMotif =
  | 'wheel_spokes'
  | 'dial_clock'
  | 'compass_hub'
  | 'gyro_rings'
  | 'wheat_ear'
  | 'lotus_bloom'
  | 'crown_leaf'
  | 'vital_flower'
  | 'diamond_portal'
  | 'balance_shield'
  | 'arch_frame'
  | 'ribbon_loop'
  | 'plate_stack'
  | 'crate_tiers'
  | 'press_layers'
  | 'beam_strata'
  | 'website_globe'
  | 'preferences_sliders'
  | 'notifications_bell'
  | 'config_gears'
  | 'clients_nodes'
  | 'finance_ledger'
  | 'search_lens'
  | 'menu_rails'
  | 'switcher_branches'
  | 'sidebar_pin'
  | 'language_theme'
  | 'focus_frame';

export interface EmblemVisualSpec {
  key: string;
  family: EmblemFamily;
  generator: EmblemGenerator;
  motif: EmblemMotif;
  accentHex: string;
  palette: [string, string, string, string, string];
  primaryHueIndex: number;
  ringCount: number;
  groundColor?: string;
  inkColor?: string;
  creamColor?: string;
}

/** Shifts a hex color in HSL space to derive a cohesive 5-hue V6/V7 ramp */
export function shiftHexHsl(hex: string, degShift: number, satDelta = 0, lightDelta = 0): string {
  const clean = hex.replace('#', '');
  const num = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  const r = ((num >> 16) & 255) / 255;
  const g = ((num >> 8) & 255) / 255;
  const b = (num & 255) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  let l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      default:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }

  h = (((h * 360 + degShift) % 360) + 360) % 360 / 360;
  s = Math.max(0.28, Math.min(0.92, s + satDelta));
  l = Math.max(0.42, Math.min(0.76, l + lightDelta));

  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };

  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const rr = Math.round(hue2rgb(p, q, h + 1 / 3) * 255);
  const gg = Math.round(hue2rgb(p, q, h) * 255);
  const bb = Math.round(hue2rgb(p, q, h - 1 / 3) * 255);

  return `#${[rr, gg, bb].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
}

export function buildCategoryPalette(accentHex: string): [string, string, string, string, string] {
  return [
    shiftHexHsl(accentHex, -32, 0.04, 0.04),
    shiftHexHsl(accentHex, -14, 0.02, 0.02),
    accentHex,
    shiftHexHsl(accentHex, 18, 0.02, 0.04),
    shiftHexHsl(accentHex, 42, -0.04, 0.06),
  ];
}

export const CATEGORY_ACCENT_HEX: Record<BusinessCategory, string> = {
  membership_session: '#F26B43',
  appointment_service: '#C76CE0',
  pos_inventory: '#F29332',
  project_milestone: '#4A9EE6',
  rental_booking: '#E8A838',
  education_cohort: '#5CC279',
  freelance_solo: '#5A9BE8',
  trading_commercial: '#EB8834',
  medical_clinic: '#49C79B',
  auto_garage: '#EF5A3E',
  real_estate: '#DE9D3A',
  manufacturing_production: '#4FA4DE',
  legal_accounting: '#9D71DC',
  logistics_delivery: '#3AB6D1',
  construction_contractor: '#EC6A34',
  agriculture_farming: '#79C455',
};

export const CATEGORY_EMBLEM_SPECS: Record<BusinessCategory, EmblemVisualSpec> = {
  membership_session: {
    key: 'cat_membership_session',
    family: 'radial',
    generator: 'ripple',
    motif: 'gyro_rings',
    accentHex: CATEGORY_ACCENT_HEX.membership_session,
    palette: buildCategoryPalette(CATEGORY_ACCENT_HEX.membership_session),
    primaryHueIndex: 0,
    ringCount: 14,
  },
  appointment_service: {
    key: 'cat_appointment_service',
    family: 'petals',
    generator: 'orbit',
    motif: 'lotus_bloom',
    accentHex: CATEGORY_ACCENT_HEX.appointment_service,
    palette: buildCategoryPalette(CATEGORY_ACCENT_HEX.appointment_service),
    primaryHueIndex: 4,
    ringCount: 12,
  },
  pos_inventory: {
    key: 'cat_pos_inventory',
    family: 'stacks',
    generator: 'emit',
    motif: 'plate_stack',
    accentHex: CATEGORY_ACCENT_HEX.pos_inventory,
    palette: buildCategoryPalette(CATEGORY_ACCENT_HEX.pos_inventory),
    primaryHueIndex: 1,
    ringCount: 12,
  },
  project_milestone: {
    key: 'cat_project_milestone',
    family: 'nested_contours',
    generator: 'tunnel',
    motif: 'diamond_portal',
    accentHex: CATEGORY_ACCENT_HEX.project_milestone,
    palette: buildCategoryPalette(CATEGORY_ACCENT_HEX.project_milestone),
    primaryHueIndex: 3,
    ringCount: 14,
  },
  rental_booking: {
    key: 'cat_rental_booking',
    family: 'radial',
    generator: 'orbit',
    motif: 'dial_clock',
    accentHex: CATEGORY_ACCENT_HEX.rental_booking,
    palette: buildCategoryPalette(CATEGORY_ACCENT_HEX.rental_booking),
    primaryHueIndex: 1,
    ringCount: 12,
  },
  education_cohort: {
    key: 'cat_education_cohort',
    family: 'petals',
    generator: 'emit',
    motif: 'crown_leaf',
    accentHex: CATEGORY_ACCENT_HEX.education_cohort,
    palette: buildCategoryPalette(CATEGORY_ACCENT_HEX.education_cohort),
    primaryHueIndex: 2,
    ringCount: 12,
  },
  freelance_solo: {
    key: 'cat_freelance_solo',
    family: 'nested_contours',
    generator: 'orbit',
    motif: 'ribbon_loop',
    accentHex: CATEGORY_ACCENT_HEX.freelance_solo,
    palette: buildCategoryPalette(CATEGORY_ACCENT_HEX.freelance_solo),
    primaryHueIndex: 3,
    ringCount: 14,
  },
  trading_commercial: {
    key: 'cat_trading_commercial',
    family: 'stacks',
    generator: 'tunnel',
    motif: 'crate_tiers',
    accentHex: CATEGORY_ACCENT_HEX.trading_commercial,
    palette: buildCategoryPalette(CATEGORY_ACCENT_HEX.trading_commercial),
    primaryHueIndex: 1,
    ringCount: 14,
  },
  medical_clinic: {
    key: 'cat_medical_clinic',
    family: 'petals',
    generator: 'ripple',
    motif: 'vital_flower',
    accentHex: CATEGORY_ACCENT_HEX.medical_clinic,
    palette: buildCategoryPalette(CATEGORY_ACCENT_HEX.medical_clinic),
    primaryHueIndex: 2,
    ringCount: 12,
  },
  auto_garage: {
    key: 'cat_auto_garage',
    family: 'radial',
    generator: 'tunnel',
    motif: 'wheel_spokes',
    accentHex: CATEGORY_ACCENT_HEX.auto_garage,
    palette: buildCategoryPalette(CATEGORY_ACCENT_HEX.auto_garage),
    primaryHueIndex: 0,
    ringCount: 14,
  },
  real_estate: {
    key: 'cat_real_estate',
    family: 'nested_contours',
    generator: 'tunnel',
    motif: 'arch_frame',
    accentHex: CATEGORY_ACCENT_HEX.real_estate,
    palette: buildCategoryPalette(CATEGORY_ACCENT_HEX.real_estate),
    primaryHueIndex: 1,
    ringCount: 14,
  },
  manufacturing_production: {
    key: 'cat_manufacturing_production',
    family: 'stacks',
    generator: 'ripple',
    motif: 'press_layers',
    accentHex: CATEGORY_ACCENT_HEX.manufacturing_production,
    palette: buildCategoryPalette(CATEGORY_ACCENT_HEX.manufacturing_production),
    primaryHueIndex: 3,
    ringCount: 12,
  },
  legal_accounting: {
    key: 'cat_legal_accounting',
    family: 'nested_contours',
    generator: 'emit',
    motif: 'balance_shield',
    accentHex: CATEGORY_ACCENT_HEX.legal_accounting,
    palette: buildCategoryPalette(CATEGORY_ACCENT_HEX.legal_accounting),
    primaryHueIndex: 4,
    ringCount: 12,
  },
  logistics_delivery: {
    key: 'cat_logistics_delivery',
    family: 'radial',
    generator: 'emit',
    motif: 'compass_hub',
    accentHex: CATEGORY_ACCENT_HEX.logistics_delivery,
    palette: buildCategoryPalette(CATEGORY_ACCENT_HEX.logistics_delivery),
    primaryHueIndex: 3,
    ringCount: 14,
  },
  construction_contractor: {
    key: 'cat_construction_contractor',
    family: 'stacks',
    generator: 'emit',
    motif: 'beam_strata',
    accentHex: CATEGORY_ACCENT_HEX.construction_contractor,
    palette: buildCategoryPalette(CATEGORY_ACCENT_HEX.construction_contractor),
    primaryHueIndex: 0,
    ringCount: 12,
  },
  agriculture_farming: {
    key: 'cat_agriculture_farming',
    family: 'petals',
    generator: 'emit',
    motif: 'wheat_ear',
    accentHex: CATEGORY_ACCENT_HEX.agriculture_farming,
    palette: buildCategoryPalette(CATEGORY_ACCENT_HEX.agriculture_farming),
    primaryHueIndex: 2,
    ringCount: 12,
  },
};

export const TOUR_EMBLEM_SPECS: Record<string, EmblemVisualSpec> = {
  welcome: {
    key: 'welcome',
    family: 'radial',
    generator: 'orbit',
    motif: 'gyro_rings',
    accentHex: '#F26B43',
    palette: buildCategoryPalette('#F26B43'),
    primaryHueIndex: 0,
    ringCount: 14,
  },
  menu: {
    key: 'menu',
    family: 'stacks',
    generator: 'tunnel',
    motif: 'menu_rails',
    accentHex: '#EB8834',
    palette: buildCategoryPalette('#EB8834'),
    primaryHueIndex: 1,
    ringCount: 12,
  },
  sidebar_pin: {
    key: 'sidebar_pin',
    family: 'radial',
    generator: 'orbit',
    motif: 'sidebar_pin',
    accentHex: '#F29332',
    palette: buildCategoryPalette('#F29332'),
    primaryHueIndex: 1,
    ringCount: 12,
  },
  switcher: {
    key: 'switcher',
    family: 'stacks',
    generator: 'orbit',
    motif: 'switcher_branches',
    accentHex: '#4A9EE6',
    palette: buildCategoryPalette('#4A9EE6'),
    primaryHueIndex: 3,
    ringCount: 12,
  },
  search: {
    key: 'search',
    family: 'radial',
    generator: 'emit',
    motif: 'search_lens',
    accentHex: '#5CC279',
    palette: buildCategoryPalette('#5CC279'),
    primaryHueIndex: 2,
    ringCount: 12,
  },
  tools: {
    key: 'tools',
    family: 'radial',
    generator: 'ripple',
    motif: 'config_gears',
    accentHex: '#9D71DC',
    palette: buildCategoryPalette('#9D71DC'),
    primaryHueIndex: 4,
    ringCount: 12,
  },
  home_actions: {
    key: 'home_actions',
    family: 'petals',
    generator: 'emit',
    motif: 'lotus_bloom',
    accentHex: '#F26B43',
    palette: buildCategoryPalette('#F26B43'),
    primaryHueIndex: 0,
    ringCount: 12,
  },
  website: {
    key: 'website',
    family: 'radial',
    generator: 'orbit',
    motif: 'website_globe',
    accentHex: '#3AB6D1',
    palette: buildCategoryPalette('#3AB6D1'),
    primaryHueIndex: 3,
    ringCount: 12,
  },
  settings_language_theme: {
    key: 'settings_language_theme',
    family: 'petals',
    generator: 'emit',
    motif: 'language_theme',
    accentHex: '#3AB6D1',
    palette: buildCategoryPalette('#3AB6D1'),
    primaryHueIndex: 3,
    ringCount: 12,
  },
  settings_focus_mode: {
    key: 'settings_focus_mode',
    family: 'nested_contours',
    generator: 'tunnel',
    motif: 'focus_frame',
    accentHex: '#7CC86E',
    palette: buildCategoryPalette('#7CC86E'),
    primaryHueIndex: 2,
    ringCount: 12,
  },
  settings_motion: {
    key: 'settings_motion',
    family: 'stacks',
    generator: 'ripple',
    motif: 'preferences_sliders',
    accentHex: '#5A9BE8',
    palette: buildCategoryPalette('#5A9BE8'),
    primaryHueIndex: 3,
    ringCount: 12,
  },
  settings_notifications: {
    key: 'settings_notifications',
    family: 'petals',
    generator: 'ripple',
    motif: 'notifications_bell',
    accentHex: '#E8A838',
    palette: buildCategoryPalette('#E8A838'),
    primaryHueIndex: 1,
    ringCount: 12,
  },
  settings: {
    key: 'settings',
    family: 'nested_contours',
    generator: 'emit',
    motif: 'config_gears',
    accentHex: '#C76CE0',
    palette: buildCategoryPalette('#C76CE0'),
    primaryHueIndex: 4,
    ringCount: 12,
  },
  done: {
    key: 'done',
    family: 'nested_contours',
    generator: 'orbit',
    motif: 'diamond_portal',
    accentHex: '#5CC279',
    palette: buildCategoryPalette('#5CC279'),
    primaryHueIndex: 2,
    ringCount: 14,
  },
  end: {
    key: 'end',
    family: 'nested_contours',
    generator: 'emit',
    motif: 'diamond_portal',
    accentHex: '#F2B632',
    palette: buildCategoryPalette('#F2B632'),
    primaryHueIndex: 1,
    ringCount: 14,
  },
};

function inferMissionMotif(
  emblemKey: string,
  baseMotif: EmblemMotif
): EmblemMotif {
  const k = emblemKey.toLowerCase();
  if (k.includes('website')) return 'website_globe';
  if (k.includes('motion') || k.includes('pref')) return 'preferences_sliders';
  if (k.includes('notif')) return 'notifications_bell';
  if (k.includes('finance') || k.includes('payout') || k.includes('deposit') || k.includes('invoice') || k.includes('fee') || k.includes('treasury') || k.includes('situation') || k.includes('receipt')) {
    return 'finance_ledger';
  }
  if (k.includes('member') || k.includes('client') || k.includes('staff') || k.includes('student') || k.includes('renter') || k.includes('patient') || k.includes('worker') || k.includes('directory')) {
    return 'clients_nodes';
  }
  if (k.includes('schedul') || k.includes('agenda') || k.includes('hearing') || k.includes('timer')) {
    return 'dial_clock';
  }
  if (k.includes('scan') || k.includes('search')) {
    return 'search_lens';
  }
  return baseMotif;
}

export function resolveEmblemSpec(
  emblemKey: string,
  category?: BusinessCategory
): EmblemVisualSpec {
  if (emblemKey in TOUR_EMBLEM_SPECS) {
    return TOUR_EMBLEM_SPECS[emblemKey];
  }
  if (category && category in CATEGORY_EMBLEM_SPECS) {
    const base = CATEGORY_EMBLEM_SPECS[category];
    if (emblemKey.startsWith('cat_')) {
      return base;
    }
    const generators: EmblemGenerator[] = ['emit', 'tunnel', 'orbit', 'ripple'];
    let hash = 0;
    for (let i = 0; i < emblemKey.length; i++) {
      hash = (hash * 31 + emblemKey.charCodeAt(i)) >>> 0;
    }
    return {
      ...base,
      key: emblemKey,
      motif: inferMissionMotif(emblemKey, base.motif),
      generator: generators[hash % generators.length],
    };
  }
  return TOUR_EMBLEM_SPECS.welcome;
}
