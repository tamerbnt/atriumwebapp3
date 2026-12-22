import fs, { readFileSync } from 'node:fs';
import path, { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getGlobalState, setPaletteAction, setThemeAction, setThemeModeAction, switchFacilityAction, syncSystemThemeAction, atriumActions, clearPersonalMotionOverrideAction, logoutAction, setActingStaffSessionAction, setMotionTierAction, addNotification, clearActingStaffSessionAction, setSoundMutedAction, setSoundVolumeAction, showToastAction } from '../../services/store';
import { applyFacilityAccentCssVars } from '../../services/undoEngine';
import type { AppPalette } from '../../types/index';
import { applyUnifiedMotionTier, MOTION_FAST_BOOT_KEY, USER_MOTION_PREFS_KEY, WORKSPACE_MOTION_DEFAULTS_KEY, clearUserMotionOverride, getAppliedMotionTier, getNextMotionTier, initUnifiedMotionFromStorage, resolveEffectiveMotionTier, subscribeMotionTierChange, writeCachedWorkspaceMotionDefault, writeUserMotionOverride } from '../../utils/motionCoordinator';
import { cancelActiveAppearanceTransition, isAppearanceTransitionBlocked, resolveTransitionOrigin, runAppearanceTransition } from '../../utils/themeTransition';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { motion, __resetMotionEnvForTests } from '../motion/env';
import { Motion } from '../../utils/atriumSprings';
import { checkInstantMotion, checkReducedMotion, setInstantMotionOverride, setReducedMotionOverride } from '../../components/ui/kinetic/kineticMotion';
import { LOCAL_STORAGE_REGISTRY } from '../../config/localStorageRegistry';
import { isInstantMotion, prefersReducedMotion } from '../charts/hooks';
import { RollingDigits } from '../charts/primitives/RollingDigits';
import { buildCategoryQuickActionDocuments } from '../../utils/search/categoryScreenCatalog';
import { executeSearchNavigationAction } from '../../utils/search/searchExecutor';
import { buildPermissionStateFromAppState } from '../../utils/search/enterpriseSearchEngine';
import { resetTabSyncBridgeForTests, subscribeTabSyncEvents } from '../../lib/supabase/tabLeader';
import { useSkeletonLoading } from '../../hooks/useSkeletonLoading';
import { SettingsScreen } from '../../components/screens/SettingsScreen';
import { useTabTransition, useDeferredTabHydration, preloadTabModule, COLLECTION_MORPH_MODES } from '../../hooks/useTabTransition';
import { TabTransitionPanel } from '../../components/ui/skeleton/TabTransitionPanel';
import { BinderTabSkeleton, SettingsTabSkeleton, BiAnalyticsTabSkeleton, ScfAccountingTabSkeleton, WmsTabSkeleton, SecurityRbacTabSkeleton, PlatformGovernanceTabSkeleton, TasksTabSkeleton, WebsiteStudioTabSkeleton, VerticalTabSkeleton } from '../../components/ui/skeleton/TabSkeletons';
import type { VerticalTabSkeletonPreset } from '../../components/ui/skeleton/TabSkeletons';
import { ScreenSuspenseFallback } from '../../components/ui/skeleton/ScreenSuspenseFallback';
import { areRowPropsEqual } from '../../components/ui/kinetic/KineticRow';
import type { KineticRowProps } from '../../components/ui/kinetic/KineticRow';
import { DEFAULT_SOUND_VOLUME, USER_SOUND_PREFS_KEY, __resetSoundEngineForTests, applySoundPref, classifySoundInteraction, getAppliedSoundPref, installSoundDelegation, playActionSound, playFeedbackSound, playNotificationSound, playSelectionSound, playSoundCue, previewSoundLevel, readUserSoundPref, resolveEffectiveSoundPref, writeUserSoundPref } from '../../utils/soundEngine';
import { TopBar } from '../../components/layout/TopBar';

// --- Source: tokens.test.ts ---
describe("tokens.test.ts", () => {
/** WCAG contrast checks on the real tokens.css, so a colour edit can never silently break legibility. */

const css = readFileSync(join(__dirname, '../styles/tokens.css'), 'utf8');

function block(selectorStart: string): Record<string, string> {
  const i = css.indexOf(selectorStart);
  if (i < 0) throw new Error('block not found: ' + selectorStart);
  const body = css.slice(css.indexOf('{', i) + 1, css.indexOf('}', i));
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}

type RGBA = [number, number, number, number];

function parse(v: string, vars: Record<string, string>): RGBA {
  const ref = v.match(/^var\(--([a-z0-9-]+)\)$/);
  if (ref) return parse(vars[ref[1]], vars);
  let m = v.match(/^#([0-9a-f]{6})$/i);
  if (m) {
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  m = v.match(/^rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\s*\)$/);
  if (m) return [+m[1], +m[2], +m[3], +m[4]];
  throw new Error('cannot parse ' + v);
}

function over(fg: RGBA, bg: RGBA): RGBA {
  const a = fg[3];
  return [fg[0] * a + bg[0] * (1 - a), fg[1] * a + bg[1] * (1 - a), fg[2] * a + bg[2] * (1 - a), 1];
}

function lum([r, g, b]: RGBA): number {
  const f = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function ratio(a: RGBA, b: RGBA): number {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const themes: Array<[string, Record<string, string>]> = [
  ['light', { ...block(':root,') }],
  ['dark', { ...block("[data-atrium-theme='dark']") }],
];
// dark only overrides some tokens: inherit the rest from light
const light = themes[0][1];
themes[1][1] = { ...light, ...themes[1][1] };

for (const [name, v] of themes) {
  const c = (key: string) => parse(v[key], v);
  const bg = c('atr-bg');
  const card = c('atr-card');

  describe(`tokens (${name})`, () => {
    // pairs: [label, foreground, background, minimum ratio]
    const text: Array<[string, RGBA, RGBA, number]> = [
      ['ink on page', c('atr-ink'), bg, 7],
      ['ink on card', c('atr-ink'), card, 7],
      ['muted on page', c('atr-mut'), bg, 4.5],
      ['muted on card', c('atr-mut'), card, 4.5],
      ['ink on soft button', c('atr-ink'), c('atr-soft'), 7],
      ['ink on accent button', c('atr-onacc'), c('atr-acc'), 4.5],
      ['ink on accent liquid (pressed)', c('atr-onacc'), c('atr-accq'), 4.5],
      ['accent text on page (outline button, focus ring)', c('atr-acc-text'), bg, 4.5],
      ['accent text on card', c('atr-acc-text'), card, 4.5],
      ['accent text while the outline wash floods', c('atr-acc-text'), over(c('atr-hl'), bg), 4.5],
      ['success text on its tint, over card', c('atr-ok'), over(c('atr-okbg'), card), 4.5],
      ['success text while its liquid floods', c('atr-ok'), over(c('atr-okq'), card), 4.5],
      ['danger text on card', c('atr-danger'), card, 4.5],
    ];
    it.each(text)('%s ≥ %f', (_label, fg, back, min) => {
      expect(ratio(fg, back)).toBeGreaterThanOrEqual(min);
    });

    it('switch parts are distinguishable (≥ 3:1)', () => {
      expect(ratio(c('atr-sw-liquid'), c('atr-sw-body'))).toBeGreaterThanOrEqual(3);
      expect(ratio(c('atr-sw-knob'), c('atr-sw-liquid'))).toBeGreaterThanOrEqual(3);
      expect(ratio(c('atr-sw-off-knob'), c('atr-sw-off-bg'))).toBeGreaterThanOrEqual(3);
      expect(ratio(c('atr-sw-on-knob'), c('atr-sw-on-bg'))).toBeGreaterThanOrEqual(4.5);
    });
  });
}

describe('brand', () => {
  it('uses #D4522F as the light accent and the logo’s #E8643F on dark', () => {
    expect(light['atr-acc'].toLowerCase()).toBe('#d4522f');
    expect(themes[1][1]['atr-acc'].toLowerCase()).toBe('#e8643f');
  });
});

/** showpiece liquid buttons: label over body, label over liquid, liquid against the surface */
for (const [name, v] of themes) {
  const c = (key: string) => parse(v[key], v);
  const ink = parse('#0a0a0a', v);
  describe(`showpiece contrast (${name})`, () => {
    it('accent: label on body ≥ 4.5', () => expect(ratio(c('atr-onacc'), c('atr-acc'))).toBeGreaterThanOrEqual(4.5));
    it('accent: ink over the cream liquid ≥ 4.5', () => expect(ratio(ink, c('atr-sw-liquid'))).toBeGreaterThanOrEqual(4.5));
    it('ink: label on body ≥ 4.5', () => expect(ratio(c('atr-lb-t1'), c('atr-lb-body'))).toBeGreaterThanOrEqual(4.5));
    it('ink: ink over the liquid ≥ 4.5', () => expect(ratio(ink, c('atr-lb-liq'))).toBeGreaterThanOrEqual(4.5));
    it('ink: body stands out from the card ≥ 3', () =>
      expect(ratio(c('atr-lb-body'), over(c('atr-card'), c('atr-bg')))).toBeGreaterThanOrEqual(3));
    it('error outline stands out from the card ≥ 3', () =>
      expect(ratio(c('atr-danger'), c('atr-card'))).toBeGreaterThanOrEqual(3));
  });
}

const paletteBlocks: Array<[string, Record<string, string>]> = [
  ['default / light', block("[data-pal='default'],")],
  ['default / dark', { ...block("[data-pal='default'],"), ...block("[data-theme='dark'] [data-pal='default']:not([data-theme='light'])") }],
  ['calm / light', block("[data-pal='calm'],")],
  ['calm / dark', { ...block("[data-pal='calm'],"), ...block("[data-theme='dark'] [data-pal='calm']:not([data-theme='light'])") }],
  ['color / light', block("[data-pal='color'],")],
  ['color / dark', { ...block("[data-pal='color'],"), ...block("[data-theme='dark'] [data-pal='color']:not([data-theme='light'])") }],
  ['pro / light', block("[data-pal='pro'],")],
  ['pro / dark', { ...block("[data-pal='pro'],"), ...block("[data-theme='dark'] [data-pal='pro']:not([data-theme='light'])") }],
  ['dune / light', block("[data-pal='dune'],")],
  ['dune / dark', { ...block("[data-pal='dune'],"), ...block("[data-theme='dark'] [data-pal='dune']:not([data-theme='light'])") }],
  ['orchid / light', block("[data-pal='orchid'],")],
  ['orchid / dark', { ...block("[data-pal='orchid'],"), ...block("[data-theme='dark'] [data-pal='orchid']:not([data-theme='light'])") }],
  ['cobalt / light', block("[data-pal='cobalt'],")],
  ['cobalt / dark', { ...block("[data-pal='cobalt'],"), ...block("[data-theme='dark'] [data-pal='cobalt']:not([data-theme='light'])") }],
  ['mocha / light', block("[data-pal='mocha'],")],
  ['mocha / dark', { ...block("[data-pal='mocha'],"), ...block("[data-theme='dark'] [data-pal='mocha']:not([data-theme='light'])") }],
  ['emerald / light', block("[data-pal='emerald'],")],
  ['emerald / dark', { ...block("[data-pal='emerald'],"), ...block("[data-theme='dark'] [data-pal='emerald']:not([data-theme='light'])") }],
  ['signal / light', block("[data-pal='signal'],")],
  ['signal / dark', { ...block("[data-pal='signal'],"), ...block("[data-theme='dark'] [data-pal='signal']:not([data-theme='light'])") }],
  ['glacier / light', block("[data-pal='glacier'],")],
  ['glacier / dark', { ...block("[data-pal='glacier'],"), ...block("[data-theme='dark'] [data-pal='glacier']:not([data-theme='light'])") }],
  ['ruby / light', block("[data-pal='ruby'],")],
  ['ruby / dark', { ...block("[data-pal='ruby'],"), ...block("[data-theme='dark'] [data-pal='ruby']:not([data-theme='light'])") }],
];

for (const [palName, v] of paletteBlocks) {
  const c = (key: string) => parse(v[key], v);
  const appBg = c('app');
  const panelBg = over(c('panel'), appBg);
  const cardBg = over(c('card'), panelBg);
  const chipBg = over(c('chip'), cardBg);
  const tileBg = over(c('tile'), cardBg);
  const heroBg = c('hero');
  const railBg = c('rail');

  describe(`palette contrast (${palName})`, () => {
    const pairs: Array<[string, RGBA, RGBA, number]> = [
      ['ink on app', c('ink'), appBg, 7],
      ['ink on panel', c('ink'), panelBg, 7],
      ['ink on card', c('ink'), cardBg, 7],
      ['ink on chip', c('ink'), chipBg, 7],
      ['ink on tile', c('ink'), tileBg, 7],
      ['muted on app', c('muted'), appBg, 4.5],
      ['muted on panel', c('muted'), panelBg, 4.5],
      ['muted on card', c('muted'), cardBg, 4.5],
      ['muted on chip', c('muted'), chipBg, 4.5],
      ['brand-text on app', c('brand-text'), appBg, 4.5],
      ['brand-text on panel', c('brand-text'), panelBg, 4.5],
      ['brand-text on card', c('brand-text'), cardBg, 4.5],
      ['on-pri on pri', c('on-pri'), c('pri'), 4.5],
      ['on-pri on pri-h', c('on-pri'), c('pri-h'), 4.5],
      ['hero-t on hero', c('hero-t'), heroBg, 4.5],
      ['hero-b on hero', c('hero-b'), heroBg, 4.5],
      ['hero-m on hero', c('hero-m'), heroBg, 4.5],
      ['logo on rail', c('logo'), railBg, 4.5],
      ['brand-on-dark on hero', c('brand-on-dark'), heroBg, 4.5],
      ['rail-ict on rail', c('rail-ict'), railBg, 4.5],
      ['rail-ic on rail', c('rail-ic'), railBg, 4.5],
      ['ok-fg on ok-bg', c('ok-fg'), over(c('ok-bg'), cardBg), 4.5],
      ['warn-fg on warn-bg', c('warn-fg'), over(c('warn-bg'), cardBg), 4.5],
      ['danger-fg on danger-bg', c('danger-fg'), over(c('danger-bg'), cardBg), 4.5],
      ['info-fg on info-bg', c('info-fg'), over(c('info-bg'), cardBg), 4.5],
      ['on-danger on danger-solid', c('on-danger'), c('danger-solid'), 4.5],
      ['sb-badge-fg on sb-badge-bg', c('sb-badge-fg'), c('sb-badge-bg'), 4.5],
      ['badge-fg on badge-bg', c('badge-fg'), c('badge-bg'), 4.5],
      ['tip-fg on tip-bg', c('tip-fg'), c('tip-bg'), 4.5],
      ['ink on av-r1', c('ink'), over(c('av-r1'), cardBg), 4.5],
      ['ink on av-r2', c('ink'), over(c('av-r2'), cardBg), 4.5],
      ['ink on m1', c('ink'), over(c('m1'), cardBg), 4.5],
      ['ink on m2', c('ink'), over(c('m2'), cardBg), 4.5],
      ['ink on m3', c('ink'), over(c('m3'), cardBg), 4.5],
      ['ink on m4', c('ink'), over(c('m4'), cardBg), 4.5],
      ['atr-warn on card', c('atr-warn'), cardBg, 4.5],
      ['atr-danger on card', c('atr-danger'), cardBg, 4.5],
      ['atr-ok on card', c('atr-ok'), cardBg, 4.5],
      ['atr-sw-off-knob on atr-sw-off-bg', c('atr-sw-off-knob'), c('atr-sw-off-bg'), 3],
      ['atr-sw-on-knob on atr-sw-on-bg', c('atr-sw-on-knob'), c('atr-sw-on-bg'), 4.5],
    ];

    it.each(pairs)('%s ≥ %f', (_label, fg, bg, min) => {
      expect(ratio(fg, bg)).toBeGreaterThanOrEqual(min);
    });
  });
}
});
// --- Source: themePaletteSystem.test.ts ---
describe("themePaletteSystem.test.ts", () => {
interface MockStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
  clear: () => void;
}

function createMockEnvironment(initialSystemDark = false) {
  let systemDark = initialSystemDark;
  const storeMap = new Map<string, string>();
  const attrs = new Map<string, string>();
  const classes = new Set<string>();
  const styleProps = new Map<string, string>();
  let metaThemeColor = '#E86C3D';

  const mockStorage: MockStorage = {
    getItem: (k) => (storeMap.has(k) ? storeMap.get(k)! : null),
    setItem: (k, v) => {
      storeMap.set(k, String(v));
    },
    removeItem: (k) => {
      storeMap.delete(k);
    },
    clear: () => {
      storeMap.clear();
    },
  };

  const mockRoot = {
    setAttribute: (name: string, value: string) => {
      attrs.set(name, String(value));
    },
    getAttribute: (name: string) => attrs.get(name) ?? null,
    classList: {
      add: (...tokens: string[]) => tokens.forEach((t) => classes.add(t)),
      remove: (...tokens: string[]) => tokens.forEach((t) => classes.delete(t)),
      contains: (token: string) => classes.has(token),
    },
    style: {
      setProperty: (prop: string, val: string) => {
        styleProps.set(prop, String(val));
      },
      removeProperty: (prop: string) => {
        styleProps.delete(prop);
        return '';
      },
      getPropertyValue: (prop: string) => styleProps.get(prop) ?? '',
    },
  };

  const mockMeta = {
    setAttribute: (name: string, value: string) => {
      if (name === 'content') metaThemeColor = String(value);
    },
    getAttribute: (name: string) => (name === 'content' ? metaThemeColor : null),
  };

  const mockDocument = {
    documentElement: mockRoot,
    querySelector: (selector: string) => (selector === 'meta[name="theme-color"]' ? mockMeta : null),
  };

  const matchMediaMock = vi.fn((query: string) => ({
    matches: query.includes('dark') ? systemDark : false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }));

  const getComputedStyleMock = vi.fn(() => ({
    getPropertyValue: (prop: string) => {
      if (prop !== '--pri') return '';
      const pal = attrs.get('data-pal') || 'default';
      const theme = attrs.get('data-theme') || 'light';
      const map: Record<string, string> = {
        'default:light': '#C9461F',
        'default:dark': '#E8643F',
        'calm:light': '#33695A',
        'calm:dark': '#5FB39A',
        'color:light': '#D2331F',
        'color:dark': '#FF6A4D',
        'pro:light': '#1E4AB8',
        'pro:dark': '#5B8CFF',
        'dune:light': '#B8501F',
        'dune:dark': '#E8884F',
        'orchid:light': '#C21AA5',
        'orchid:dark': '#F062D6',
        'cobalt:light': '#FFC21A',
        'cobalt:dark': '#FFC21A',
        'mocha:light': '#E7A55B',
        'mocha:dark': '#EDB06A',
        'emerald:light': '#0B7A55',
        'emerald:dark': '#3DDC97',
        'signal:light': '#D92419',
        'signal:dark': '#FF4B3E',
        'glacier:light': '#2AB4F2',
        'glacier:dark': '#5CC8FA',
        'ruby:light': '#D01C22',
        'ruby:dark': '#FF5A52',
        'spectrum:light': '#4F46E5',
        'spectrum:dark': '#8B93FF',
        'aurora:light': '#0F766E',
        'aurora:dark': '#2DD4BF',
        'sunrise:light': '#C2410C',
        'sunrise:dark': '#FB923C',
        'cotton:light': '#6D28D9',
        'cotton:dark': '#A78BFA',
        'mist:light': '#0369A1',
        'mist:dark': '#38BDF8',
        'peach:light': '#BE123C',
        'peach:dark': '#FB7185',
      };
      return map[`${pal}:${theme}`] || '#C9461F';
    },
  }));

  return {
    mockStorage,
    mockRoot,
    mockDocument,
    matchMediaMock,
    getComputedStyleMock,
    attrs,
    classes,
    styleProps,
    getMetaThemeColor: () => metaThemeColor,
    setSystemDark: (next: boolean) => {
      systemDark = next;
    },
  };
}

const origLocalStorage = (globalThis as Record<string, unknown>).localStorage;
const origDocument = (globalThis as Record<string, unknown>).document;
const origWindow = (globalThis as Record<string, unknown>).window;
const origGetComputedStyle = (globalThis as Record<string, unknown>).getComputedStyle;

describe('Multi-palette & light/dark/auto theme system', () => {
  let env: ReturnType<typeof createMockEnvironment>;

  beforeEach(() => {
    env = createMockEnvironment(false);
    Object.defineProperty(globalThis, 'localStorage', { value: env.mockStorage, configurable: true });
    Object.defineProperty(globalThis, 'document', { value: env.mockDocument, configurable: true });
    Object.defineProperty(globalThis, 'window', {
      value: { matchMedia: env.matchMediaMock },
      configurable: true,
    });
    Object.defineProperty(globalThis, 'getComputedStyle', {
      value: env.getComputedStyleMock,
      configurable: true,
    });
    setPaletteAction('default');
    setThemeModeAction('light');
  });

  afterEach(() => {
    setPaletteAction('default');
    setThemeModeAction('light');
    if (origLocalStorage === undefined) {
      delete (globalThis as Record<string, unknown>).localStorage;
    } else {
      Object.defineProperty(globalThis, 'localStorage', { value: origLocalStorage, configurable: true });
    }
    if (origDocument === undefined) {
      delete (globalThis as Record<string, unknown>).document;
    } else {
      Object.defineProperty(globalThis, 'document', { value: origDocument, configurable: true });
    }
    if (origWindow === undefined) {
      delete (globalThis as Record<string, unknown>).window;
    } else {
      Object.defineProperty(globalThis, 'window', { value: origWindow, configurable: true });
    }
    if (origGetComputedStyle === undefined) {
      delete (globalThis as Record<string, unknown>).getComputedStyle;
    } else {
      Object.defineProperty(globalThis, 'getComputedStyle', {
        value: origGetComputedStyle,
        configurable: true,
      });
    }
  });

  it('persists palette choices, normalizes invalid values, and updates root attributes + meta theme-color', () => {
    const expectedPri: Record<AppPalette, string> = {
      default: '#C9461F',
      calm: '#33695A',
      color: '#D2331F',
      pro: '#1E4AB8',
      dune: '#B8501F',
      orchid: '#C21AA5',
      cobalt: '#FFC21A',
      mocha: '#E7A55B',
      emerald: '#0B7A55',
      signal: '#D92419',
      glacier: '#2AB4F2',
      ruby: '#D01C22',
      spectrum: '#4F46E5',
      aurora: '#0F766E',
      sunrise: '#C2410C',
      cotton: '#6D28D9',
      mist: '#0369A1',
      peach: '#BE123C',
    };

    for (const pal of [
      'calm',
      'color',
      'pro',
      'dune',
      'orchid',
      'cobalt',
      'mocha',
      'emerald',
      'signal',
      'glacier',
      'ruby',
      'spectrum',
      'aurora',
      'sunrise',
      'cotton',
      'mist',
      'peach',
      'default',
    ] as const) {
      setPaletteAction(pal);
      expect(getGlobalState().palette).toBe(pal);
      expect(env.mockStorage.getItem('atrium_palette')).toBe(pal);
      expect(env.attrs.get('data-pal')).toBe(pal);
      expect(env.getMetaThemeColor()).toBe(expectedPri[pal]);
    }

    setPaletteAction('unknown_palette' as AppPalette);
    expect(getGlobalState().palette).toBe('default');
    expect(env.attrs.get('data-pal')).toBe('default');
  });

  it('supports manual light/dark modes and auto system tracking via syncSystemThemeAction', () => {
    env.setSystemDark(true);
    setThemeModeAction('auto');

    expect(getGlobalState().themeMode).toBe('auto');
    expect(getGlobalState().theme).toBe('dark');
    expect(env.mockStorage.getItem('atrium_theme_mode')).toBe('auto');
    expect(env.mockStorage.getItem('atrium_theme')).toBe('dark');
    expect(env.attrs.get('data-theme')).toBe('dark');
    expect(env.attrs.get('data-mode')).toBe('dark');
    expect(env.attrs.get('data-atrium-theme')).toBe('dark');
    expect(env.classes.has('dark')).toBe(true);

    // System switches back to light while in auto mode
    env.setSystemDark(false);
    syncSystemThemeAction();
    expect(getGlobalState().theme).toBe('light');
    expect(env.attrs.get('data-theme')).toBe('light');
    expect(env.attrs.get('data-mode')).toBe('light');
    expect(env.classes.has('dark')).toBe(false);

    // Switching to manual dark ignores subsequent system light/dark updates
    setThemeAction('dark');
    expect(getGlobalState().themeMode).toBe('dark');
    expect(getGlobalState().theme).toBe('dark');
    expect(env.classes.has('dark')).toBe(true);

    env.setSystemDark(false);
    syncSystemThemeAction();
    expect(getGlobalState().theme).toBe('dark');
    expect(env.attrs.get('data-theme')).toBe('dark');
    expect(env.attrs.get('data-mode')).toBe('dark');
  });

  it('applies inline facility accent variables ONLY on default palette and clears them on calm/color/pro', () => {
    setPaletteAction('default');
    setThemeModeAction('light');
    applyFacilityAccentCssVars('medical_clinic', 'light', 'default');
    expect(env.styleProps.get('--facility-accent')).toBe('#059669');
    expect(env.styleProps.get('--facility-accent-dim')).toBe('rgba(5, 150, 105, 0.12)');

    for (const pal of [
      'calm',
      'color',
      'pro',
      'dune',
      'orchid',
      'cobalt',
      'mocha',
      'emerald',
      'signal',
      'glacier',
      'ruby',
      'spectrum',
      'aurora',
      'sunrise',
      'cotton',
      'mist',
      'peach',
    ] as const) {
      applyFacilityAccentCssVars('medical_clinic', 'light', pal);
      expect(env.styleProps.has('--facility-accent')).toBe(false);
      expect(env.styleProps.has('--facility-accent-dim')).toBe(false);
    }

    // Switching businesses under non-default palette keeps inline facility accent cleared
    const medicalBiz = getGlobalState().businesses.find((b) => b.category === 'medical_clinic');
    if (medicalBiz) {
      setPaletteAction('pro');
      switchFacilityAction(medicalBiz.id);
      expect(env.styleProps.has('--facility-accent')).toBe(false);
      expect(env.styleProps.has('--facility-accent-dim')).toBe(false);
    }
  });

  it('ships synchronous pre-paint theme/palette boot script in index.html to prevent FOUC', () => {
    const html = readFileSync(join(process.cwd(), 'index.html'), 'utf8');
    expect(html).toContain('atrium_palette');
    expect(html).toContain('atrium_theme_mode');
    expect(html).toContain('prefers-color-scheme: dark');
    expect(html).toContain("setAttribute('data-pal'");
    expect(html).toContain("setAttribute('data-theme'");
    expect(html).toContain("setAttribute('data-mode'");
    expect(html).toContain("setAttribute('data-atrium-theme'");
    for (const mesh of ['spectrum', 'aurora', 'sunrise', 'cotton', 'mist', 'peach']) {
      expect(html).toContain(mesh);
    }
    expect(html.indexOf('atrium_palette')).toBeLessThan(html.indexOf('/src/main.tsx'));
  });

  it('defines all 24 palette x theme blocks cleanly in tokens.css and keeps shared UI files free of hardcoded Atrium hexes', () => {
    const tokensCss = readFileSync(join(process.cwd(), 'src/atrium/styles/tokens.css'), 'utf8');
    const requiredSelectors = [
      "[data-pal='default'],",
      "[data-pal='default'][data-theme='dark']",
      "[data-pal='calm'],",
      "[data-pal='calm'][data-theme='dark']",
      "[data-pal='color'],",
      "[data-pal='color'][data-theme='dark']",
      "[data-pal='pro'],",
      "[data-pal='pro'][data-theme='dark']",
      "[data-pal='dune'],",
      "[data-pal='dune'][data-theme='dark']",
      "[data-pal='orchid'],",
      "[data-pal='orchid'][data-theme='dark']",
      "[data-pal='cobalt'],",
      "[data-pal='cobalt'][data-theme='dark']",
      "[data-pal='mocha'],",
      "[data-pal='mocha'][data-theme='dark']",
      "[data-pal='emerald'],",
      "[data-pal='emerald'][data-theme='dark']",
      "[data-pal='signal'],",
      "[data-pal='signal'][data-theme='dark']",
      "[data-pal='glacier'],",
      "[data-pal='glacier'][data-theme='dark']",
      "[data-pal='ruby'],",
      "[data-pal='ruby'][data-theme='dark']",
    ];
    for (const sel of requiredSelectors) {
      expect(tokensCss).toContain(sel);
    }

    const migratedFiles = [
      'src/components/ui/skeleton/StructuralSkeletons.tsx',
      'src/components/ui/skeleton/TabSkeletons.tsx',
      'src/components/ui/collection/UniversalDataCollection.tsx',
      'src/components/ui/collection/CollectionGridCard.tsx',
      'src/components/ui/collection/CollectionListRow.tsx',
      'src/components/ui/Avatar.tsx',
      'src/components/common/ErrorBoundary.tsx',
      'src/components/layout/TopBar.tsx',
      'src/components/layout/TopBarSearchDropdown.tsx',
      'src/components/layout/SearchResultPrimitives.tsx',
      'src/components/ui/ToastStack.tsx',
      'src/components/common/home/HomeKineticEventRow.tsx',
      'src/components/common/home/HomePreviewCard.tsx',
      'src/components/common/dashboard/DashboardBentoFrame.tsx',
      'src/components/common/dashboard/DashboardMetricCard.tsx',
      'src/components/common/dashboard/MonthlyAreaChart.tsx',
      'src/components/ui/kinetic/KineticRow.tsx',
      'src/components/ui/kinetic/KineticInspectorBlocks.tsx',
      'src/components/ui/kinetic/KineticDetailIsland.tsx',
      'src/components/ui/kinetic/KineticSlideOverInspector.tsx',
      'src/components/common/StaffInspectorDrawer.tsx',
      'src/components/screens/tasks/TaskSlideOverInspector.tsx',
      'src/components/screens/website/WebsiteSlideOverInspectors.tsx',
      'src/components/screens/membership/MemberSlideOverInspector.tsx',
      'src/components/screens/logistics/LogisticsTrackingDrawer.tsx',
      'src/components/dev/DashboardCatalogScreen.tsx',
    ];

    for (const relPath of migratedFiles) {
      const src = readFileSync(join(process.cwd(), relPath), 'utf8');
      expect(src, `${relPath} should not contain dark:bg-[#22201E]`).not.toContain('dark:bg-[#22201E]');
      expect(src, `${relPath} should not contain dark:bg-[#191716]`).not.toContain('dark:bg-[#191716]');
      expect(src, `${relPath} should not contain #d4522f`).not.toContain('#d4522f');
      expect(src, `${relPath} should not contain #c0283d`).not.toContain('#c0283d');
      expect(src, `${relPath} should not contain #E8643F`).not.toContain('#E8643F');
      expect(src, `${relPath} should not contain #FF8F63`).not.toContain('#FF8F63');
    }

    const catalogSrc = readFileSync(join(process.cwd(), 'src/components/dev/DashboardCatalogScreen.tsx'), 'utf8');
    expect(catalogSrc).not.toContain('#0E0D0C');
    expect(catalogSrc).not.toContain('#F7F4F1');

    // Verify base light/dark Atrium Default rules are scoped to <html> so descendant wrappers
    // carrying data-theme / data-atrium-theme / .dark inherit root data-pal tokens.
    expect(tokensCss).toContain(":where(html[data-atrium-theme='light'])");
    expect(tokensCss).toMatch(
      /:where\(\s*html\[data-atrium-theme='dark'\],\s*html\[data-theme='dark'\],\s*html\.dark\s*\)/
    );

    // Verify slide-in drawer binder surface declares full palette-adaptive tokens
    const indexCss = readFileSync(join(process.cwd(), 'src/index.css'), 'utf8');
    const binderMatch = indexCss.match(/\.atr-binder-surface\s*\{[\s\S]*?\n\}/);
    expect(binderMatch).not.toBeNull();
    const binderBlock = binderMatch![0];
    for (const token of [
      '--pod:',
      '--card:',
      '--chip:',
      '--ink:',
      '--muted:',
      '--pri:',
      '--on-pri:',
      '--ok-bg:',
      '--warn-bg:',
      '--danger-bg:',
      '--info-bg:',
    ]) {
      expect(binderBlock, `.atr-binder-surface should define ${token}`).toContain(token);
    }

    // Verify dark chart cards follow --hero / --brand-on-dark tokens rather than hardcoded palette-0 hexes
    const chartsCss = readFileSync(join(process.cwd(), 'src/atrium/charts/charts.css'), 'utf8');
    expect(chartsCss).toContain(".ax-card[data-surface='dark']");
    expect(chartsCss).toContain('--hero');
    expect(chartsCss).toContain('--brand-on-dark');
  });

  it('defines all 12 mesh theme blocks ([data-theme][data-mode]) with exact colours and compositor-only shell rules', () => {
    const tokensCss = readFileSync(join(process.cwd(), 'src/atrium/styles/tokens.css'), 'utf8');
    const shellCss = readFileSync(join(process.cwd(), 'src/atrium/components/Shell/AppShell.module.css'), 'utf8');
    const settingsSrc = readFileSync(join(process.cwd(), 'src/components/screens/SettingsScreen.tsx'), 'utf8');

    const extractMeshBlock = (themeId: string, mode: 'light' | 'dark'): Record<string, string> => {
      const marker = `[data-theme='${themeId}'][data-mode='${mode}']`;
      const idx = tokensCss.indexOf(marker);
      expect(idx, `Missing block ${marker}`).toBeGreaterThan(-1);
      const braceOpen = tokensCss.indexOf('{', idx);
      const braceClose = tokensCss.indexOf('}', braceOpen);
      const body = tokensCss.slice(braceOpen + 1, braceClose);
      const out: Record<string, string> = {};
      for (const m of body.matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/g)) {
        out[m[1]] = m[2].trim();
      }
      return out;
    };

    const expectedMeshSpecs: Array<{
      id: string;
      mode: 'light' | 'dark';
      app: string;
      panel: string;
      card: string;
      ink: string;
      pri: string;
      navAct: string;
      navActT: string;
      okBg: string;
      okFg: string;
      barA: string;
      barB: string;
    }> = [
      { id: 'spectrum', mode: 'light', app: '#2A0F6B', panel: '#FDFDFF', card: '#FFFFFF', ink: '#16123A', pri: '#4F46E5', navAct: '#FFFFFF', navActT: '#3B2FC4', okBg: '#DDF6EA', okFg: '#17663F', barA: '#4F46E5', barB: '#D61F69' },
      { id: 'spectrum', mode: 'dark', app: '#0A0620', panel: '#0E0A22', card: '#171234', ink: '#F4F2FF', pri: '#8B93FF', navAct: '#FFFFFF', navActT: '#3B2FC4', okBg: '#123A2A', okFg: '#7FE0AC', barA: '#8B93FF', barB: '#FF5CA8' },
      { id: 'aurora', mode: 'light', app: '#052B3F', panel: '#FBFEFE', card: '#FFFFFF', ink: '#0B2530', pri: '#0F766E', navAct: '#FFFFFF', navActT: '#0B5E58', okBg: '#DDF6EA', okFg: '#17663F', barA: '#0F766E', barB: '#2F6BFF' },
      { id: 'aurora', mode: 'dark', app: '#031A28', panel: '#08161F', card: '#0F222F', ink: '#EAF8F7', pri: '#2DD4BF', navAct: '#FFFFFF', navActT: '#0B5E58', okBg: '#123A2A', okFg: '#7FE0AC', barA: '#2DD4BF', barB: '#60A5FA' },
      { id: 'sunrise', mode: 'light', app: '#4A1048', panel: '#FFFDFB', card: '#FFFFFF', ink: '#2A1120', pri: '#C2410C', navAct: '#FFFFFF', navActT: '#9A3412', okBg: '#DDF6EA', okFg: '#17663F', barA: '#C2410C', barB: '#B0155F' },
      { id: 'sunrise', mode: 'dark', app: '#1F0A22', panel: '#170B16', card: '#221220', ink: '#FFF1EC', pri: '#FB923C', navAct: '#FFFFFF', navActT: '#9A3412', okBg: '#123A2A', okFg: '#7FE0AC', barA: '#FB923C', barB: '#F472B6' },
      { id: 'cotton', mode: 'light', app: '#FAF8FF', panel: '#FFFFFF', card: '#FFFFFF', ink: '#1D1740', pri: '#6D28D9', navAct: '#6D28D9', navActT: '#FFFFFF', okBg: '#DDF6EA', okFg: '#17663F', barA: '#6D28D9', barB: '#BE185D' },
      { id: 'cotton', mode: 'dark', app: '#0F0B1C', panel: '#100C20', card: '#19142E', ink: '#F4F1FF', pri: '#A78BFA', navAct: '#FFFFFF', navActT: '#5B21B6', okBg: '#123A2A', okFg: '#7FE0AC', barA: '#A78BFA', barB: '#F472B6' },
      { id: 'mist', mode: 'light', app: '#F6FCFB', panel: '#FFFFFF', card: '#FFFFFF', ink: '#0B2833', pri: '#0369A1', navAct: '#0369A1', navActT: '#FFFFFF', okBg: '#DDF6EA', okFg: '#17663F', barA: '#0369A1', barB: '#0F766E' },
      { id: 'mist', mode: 'dark', app: '#08171C', panel: '#0A171B', card: '#112228', ink: '#EAF7F8', pri: '#38BDF8', navAct: '#FFFFFF', navActT: '#075985', okBg: '#123A2A', okFg: '#7FE0AC', barA: '#38BDF8', barB: '#2DD4BF' },
      { id: 'peach', mode: 'light', app: '#FFFBF8', panel: '#FFFFFF', card: '#FFFFFF', ink: '#2B1220', pri: '#BE123C', navAct: '#BE123C', navActT: '#FFFFFF', okBg: '#DDF6EA', okFg: '#17663F', barA: '#BE123C', barB: '#B0360A' },
      { id: 'peach', mode: 'dark', app: '#1A0E10', panel: '#150D0E', card: '#201416', ink: '#FFF1EE', pri: '#FB7185', navAct: '#FFFFFF', navActT: '#9F1239', okBg: '#123A2A', okFg: '#7FE0AC', barA: '#FB7185', barB: '#FB923C' },
    ];

    for (const spec of expectedMeshSpecs) {
      const vars = extractMeshBlock(spec.id, spec.mode);
      expect(vars['app']).toBe(spec.app);
      expect(vars['panel']).toBe(spec.panel);
      expect(vars['card']).toBe(spec.card);
      expect(vars['ink']).toBe(spec.ink);
      expect(vars['pri']).toBe(spec.pri);
      expect(vars['nav-act']).toBe(spec.navAct);
      expect(vars['nav-act-t']).toBe(spec.navActT);
      expect(vars['ok-bg']).toBe(spec.okBg);
      expect(vars['ok-fg']).toBe(spec.okFg);
      expect(vars['bar']).toBe(`linear-gradient(90deg, ${spec.barA}, ${spec.barB})`);
      expect(vars['mesh']).toContain('radial-gradient(');
      expect(vars['mesh']).toContain(spec.app);
      expect(vars['hero']).toContain('radial-gradient(');
      expect(vars['hero-t']).toBe('#FFFFFF');
      expect(vars['hero-line']).toBe('rgba(255, 255, 255, 0.28)');
      expect(settingsSrc).toContain(`id: '${spec.id}'`);
    }

    expect(shellCss).toContain('.root[data-theme=\'spectrum\']::before');
    expect(shellCss).toContain('.root[data-theme=\'aurora\']::before');
    expect(shellCss).toContain('.root[data-theme=\'sunrise\']::before');
    expect(shellCss).toContain('.root[data-theme=\'cotton\']::before');
    expect(shellCss).toContain('.root[data-theme=\'mist\']::before');
    expect(shellCss).toContain('.root[data-theme=\'peach\']::before');
    expect(shellCss).toContain('@keyframes meshA');
    expect(shellCss).toContain('meshA 30s ease-in-out infinite alternate');
    expect(shellCss).toContain('@keyframes meshS');
    expect(shellCss).toContain('meshS 36s ease-in-out infinite alternate');
    expect(shellCss).toContain('@media (prefers-reduced-motion: reduce)');
    expect(shellCss).toContain('box-shadow: 0 1px 2px rgba(30, 20, 70, 0.06), 0 10px 32px rgba(30, 20, 70, 0.07)');
    expect(shellCss).toContain('box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.06), 0 10px 32px rgba(0, 0, 0, 0.35)');
    expect(shellCss).not.toContain('backdrop-filter');
    expect(shellCss).not.toContain('mix-blend-mode');
  });
});
});
// --- Source: themeTransition.test.ts ---
describe("themeTransition.test.ts", () => {
function installMockBrowserDom(opts?: { withViewTransition?: boolean }) {
  const attrs = new Map<string, string>();
  const animateMock = vi.fn(() => ({ cancel: vi.fn() }));
  const skipMock = vi.fn();
  let resolveReady!: () => void;
  let resolveFinished!: () => void;
  const startViewTransitionMock = vi.fn((cb: () => void) => {
    cb();
    const ready = new Promise<void>((res) => {
      resolveReady = res;
    });
    const finished = new Promise<void>((res) => {
      resolveFinished = res;
    });
    return {
      ready,
      finished,
      skipTransition: skipMock,
    };
  });

  const classes = new Set<string>();
  const documentElement = {
    setAttribute(name: string, val: string) {
      attrs.set(name, String(val));
    },
    getAttribute(name: string) {
      return attrs.has(name) ? attrs.get(name)! : null;
    },
    hasAttribute(name: string) {
      return attrs.has(name);
    },
    removeAttribute(name: string) {
      attrs.delete(name);
    },
    classList: {
      add(c: string) {
        classes.add(c);
      },
      remove(c: string) {
        classes.delete(c);
      },
      contains(c: string) {
        return classes.has(c);
      },
    },
    style: {
      setProperty: vi.fn(),
      removeProperty: vi.fn(),
    },
    animate: animateMock,
  };

  const doc: Record<string, unknown> = {
    documentElement,
    hidden: false,
    querySelector: () => null,
  };
  if (opts?.withViewTransition !== false) {
    doc.startViewTransition = startViewTransitionMock;
  }

  const win = {
    innerWidth: 1200,
    innerHeight: 800,
    matchMedia: () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
  };

  vi.stubGlobal('document', doc);
  vi.stubGlobal('window', win);

  return {
    attrs,
    animateMock,
    skipMock,
    startViewTransitionMock,
    flushReady: async () => {
      resolveReady?.();
      await Promise.resolve();
      await Promise.resolve();
    },
    flushFinished: async () => {
      resolveFinished?.();
      await Promise.resolve();
      await Promise.resolve();
    },
  };
}

describe('Theme & Palette GPU View Transitions + Off Motion Integration', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    cancelActiveAppearanceTransition();
  });

  afterEach(() => {
    cancelActiveAppearanceTransition();
    vi.unstubAllGlobals();
  });

  it('animates a circular clip-path reveal from click origin at full tier (460ms)', async () => {
    const mock = installMockBrowserDom();
    applyUnifiedMotionTier('full');

    const applied = vi.fn();
    runAppearanceTransition(applied, { origin: { x: 100, y: 200 } });

    expect(applied).toHaveBeenCalledTimes(1);
    expect(mock.startViewTransitionMock).toHaveBeenCalledTimes(1);
    expect(mock.attrs.get('data-atr-theme-transitioning')).toBe('true');

    await mock.flushReady();

    expect(mock.attrs.has('data-atr-theme-transitioning')).toBe(false);
    expect(mock.animateMock).toHaveBeenCalledTimes(1);
    const [keyframes, timing] = mock.animateMock.mock.calls[0] as unknown as [
      { clipPath: string[] },
      { duration: number; pseudoElement: string; fill: string }
    ];
    const expectedR = Math.hypot(1100, 600);
    expect(keyframes.clipPath[0]).toBe('circle(0px at 100px 200px)');
    expect(keyframes.clipPath[1]).toBe(`circle(${expectedR}px at 100px 200px)`);
    expect(timing.duration).toBe(460);
    expect(timing.pseudoElement).toBe('::view-transition-new(root)');
    expect(timing.fill).toBe('both');

    await mock.flushFinished();
  });

  it('uses crisp 240ms reveal on lite motion tier', async () => {
    const mock = installMockBrowserDom();
    applyUnifiedMotionTier('lite');

    runAppearanceTransition(() => {}, { origin: { x: 600, y: 400 } });
    await mock.flushReady();

    expect(mock.animateMock).toHaveBeenCalledTimes(1);
    const [, timing] = mock.animateMock.mock.calls[0] as unknown as [
      unknown,
      { duration: number }
    ];
    expect(timing.duration).toBe(240);

    await mock.flushFinished();
  });

  it('blocks View Transition completely and runs synchronously when motion tier is off', () => {
    const mock = installMockBrowserDom();
    applyUnifiedMotionTier('off');

    expect(isAppearanceTransitionBlocked()).toBe(true);

    const applied = vi.fn();
    runAppearanceTransition(applied, { origin: { x: 120, y: 240 } });

    expect(applied).toHaveBeenCalledTimes(1);
    expect(mock.startViewTransitionMock).not.toHaveBeenCalled();
    expect(mock.animateMock).not.toHaveBeenCalled();
    expect(mock.attrs.has('data-atr-theme-transitioning')).toBe(false);
  });

  it('immediately cancels an active transition if user switches motion tier to off mid-animation', async () => {
    const mock = installMockBrowserDom();
    applyUnifiedMotionTier('full');

    runAppearanceTransition(() => {}, { origin: { x: 200, y: 200 } });
    await mock.flushReady();
    expect(mock.animateMock).toHaveBeenCalledTimes(1);

    applyUnifiedMotionTier('off');
    expect(mock.skipMock).toHaveBeenCalledTimes(1);
  });

  it('skips previous transition on rapid back-to-back palette clicks without queuing', () => {
    const mock = installMockBrowserDom();
    applyUnifiedMotionTier('full');

    runAppearanceTransition(() => {}, { origin: { x: 50, y: 50 } });
    runAppearanceTransition(() => {}, { origin: { x: 300, y: 300 } });

    expect(mock.skipMock).toHaveBeenCalledTimes(1);
    expect(mock.startViewTransitionMock).toHaveBeenCalledTimes(2);
  });

  it('resolves origin from click coordinates or falls back to element rect center for keyboard', () => {
    installMockBrowserDom();
    expect(resolveTransitionOrigin({ clientX: 42, clientY: 84 })).toEqual({ x: 42, y: 84 });

    const el = {
      getBoundingClientRect: () => ({ left: 100, top: 200, width: 80, height: 40 }),
    } as unknown as HTMLElement;
    expect(resolveTransitionOrigin({ clientX: 0, clientY: 0, currentTarget: el })).toEqual({
      x: 140,
      y: 220,
    });
  });

  it('store setPaletteAction / setThemeAction / setThemeModeAction trigger transition only on visual change and respect off tier', () => {
    const mock = installMockBrowserDom();
    applyUnifiedMotionTier('full');

    const startPal = getGlobalState().palette;
    const nextPal = startPal === 'calm' ? 'pro' : 'calm';
    setPaletteAction(nextPal, { origin: { x: 250, y: 300 } });
    expect(mock.startViewTransitionMock).toHaveBeenCalledTimes(1);
    expect(getGlobalState().palette).toBe(nextPal);

    // Clicking same palette does not trigger redundant transition
    setPaletteAction(nextPal, { origin: { x: 250, y: 300 } });
    expect(mock.startViewTransitionMock).toHaveBeenCalledTimes(1);

    // Switching motion tier to off blocks subsequent theme/palette view transitions
    applyUnifiedMotionTier('off');
    const prevTheme = getGlobalState().theme;
    const targetTheme = prevTheme === 'dark' ? 'light' : 'dark';
    setThemeAction(targetTheme, { origin: { x: 10, y: 10 } });
    expect(getGlobalState().theme).toBe(targetTheme);
    expect(mock.startViewTransitionMock).toHaveBeenCalledTimes(1);

    // Switching themeMode back when off stays blocked
    setThemeModeAction(prevTheme, { origin: { x: 20, y: 20 } });
    expect(getGlobalState().theme).toBe(prevTheme);
    expect(mock.startViewTransitionMock).toHaveBeenCalledTimes(1);
  });
});
});
// --- Source: unifiedMotion.test.tsx ---
describe("unifiedMotion.test.tsx", () => {
function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

function createMockDom() {
  const attrs = new Map<string, string>();
  const listeners = new Map<string, Set<EventListenerOrEventListenerObject>>();
  const documentElement = {
    setAttribute(name: string, value: string) {
      attrs.set(name, String(value));
    },
    getAttribute(name: string) {
      return attrs.has(name) ? attrs.get(name)! : null;
    },
    hasAttribute(name: string) {
      return attrs.has(name);
    },
    removeAttribute(name: string) {
      attrs.delete(name);
    },
  };
  const win = {
    location: { search: '' },
    matchMedia: () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
    addEventListener(type: string, fn: EventListenerOrEventListenerObject) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: EventListenerOrEventListenerObject) {
      listeners.get(type)?.delete(fn);
    },
    dispatchEvent(ev: { type: string; [k: string]: unknown }) {
      const set = listeners.get(ev.type);
      if (!set) return true;
      set.forEach((fn) => {
        if (typeof fn === 'function') fn(ev as unknown as Event);
        else fn.handleEvent(ev as unknown as Event);
      });
      return true;
    },
  };
  const doc = {
    documentElement,
    fonts: { status: 'loaded', ready: Promise.resolve() },
    dispatchEvent: () => true,
  };
  return { attrs, win, doc };
}

type ReactSharedInternalsShape = { H: unknown };
const ReactInternals = (
  React as unknown as {
    __CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE: ReactSharedInternalsShape;
  }
).__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;

function depsEqual(a: unknown[] | undefined, b: unknown[] | undefined): boolean {
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (!Object.is(a[i], b[i])) return false;
  }
  return true;
}

function mountHook<TProps, TResult>(hookFn: (props: TProps) => TResult, initialProps: TProps) {
  let currentProps = initialProps;
  let currentResult!: TResult;
  const states: unknown[] = [];
  const refs: Array<{ current: unknown }> = [];
  const callbacks: Array<{ fn: unknown; deps: unknown[] | undefined }> = [];
  const effects: Array<{
    create: () => void | (() => void);
    deps: unknown[] | undefined;
    cleanup?: void | (() => void);
  }> = [];
  let pendingEffects: number[] = [];

  const render = () => {
    let stateIdx = 0;
    let refIdx = 0;
    let cbIdx = 0;
    let effIdx = 0;
    pendingEffects = [];
    const prevDispatcher = ReactInternals.H;
    const dispatcher = {
      useState<S>(initial: S | (() => S)): [S, (next: S | ((prev: S) => S)) => void] {
        const idx = stateIdx++;
        if (states.length <= idx) {
          states[idx] = typeof initial === 'function' ? (initial as () => S)() : initial;
        }
        const setState = (next: S | ((prev: S) => S)) => {
          const prevVal = states[idx] as S;
          const nextVal = typeof next === 'function' ? (next as (p: S) => S)(prevVal) : next;
          if (!Object.is(prevVal, nextVal)) {
            states[idx] = nextVal;
            render();
          }
        };
        return [states[idx] as S, setState];
      },
      useRef<V>(initial: V) {
        const idx = refIdx++;
        if (refs.length <= idx) refs[idx] = { current: initial };
        return refs[idx] as { current: V };
      },
      useCallback<F extends Function>(fn: F, deps: unknown[]) {
        const idx = cbIdx++;
        const prev = callbacks[idx];
        if (!prev || !depsEqual(prev.deps, deps)) callbacks[idx] = { fn, deps };
        return callbacks[idx].fn as F;
      },
      useMemo<M>(factory: () => M, deps: unknown[]) {
        const idx = cbIdx++;
        const prev = callbacks[idx];
        if (!prev || !depsEqual(prev.deps, deps)) callbacks[idx] = { fn: factory(), deps };
        return callbacks[idx].fn as M;
      },
      useEffect(create: () => void | (() => void), deps?: unknown[]) {
        const idx = effIdx++;
        const prev = effects[idx];
        if (!prev || !deps || !depsEqual(prev.deps, deps)) {
          effects[idx] = { create, deps, cleanup: prev?.cleanup };
          pendingEffects.push(idx);
        }
      },
    };
    try {
      ReactInternals.H = dispatcher;
      currentResult = hookFn(currentProps);
    } finally {
      ReactInternals.H = prevDispatcher;
    }
    const toRun = [...pendingEffects];
    for (const idx of toRun) {
      const eff = effects[idx];
      if (typeof eff.cleanup === 'function') eff.cleanup();
      eff.cleanup = eff.create();
    }
  };
  render();
  return {
    get result() {
      return currentResult;
    },
    rerender(nextProps: TProps) {
      currentProps = nextProps;
      render();
    },
    unmount() {
      for (const eff of effects) {
        if (typeof eff.cleanup === 'function') {
          eff.cleanup();
          eff.cleanup = undefined;
        }
      }
    },
  };
}

describe('Unified End-to-End Motion & Instant Mode System', () => {
  const prevWindow = (globalThis as { window?: unknown }).window;
  const prevDocument = (globalThis as { document?: unknown }).document;
  const prevLocalStorage = (globalThis as { localStorage?: unknown }).localStorage;

  let storage: Storage;
  let mockDom: ReturnType<typeof createMockDom>;

  beforeEach(() => {
    vi.useFakeTimers();
    __resetMotionEnvForTests();
    storage = createMemoryStorage();
    mockDom = createMockDom();
    (globalThis as { localStorage?: unknown }).localStorage = storage;
    (globalThis as { document?: unknown }).document = mockDom.doc;
    (globalThis as { window?: unknown }).window = mockDom.win;
    vi.stubGlobal('navigator', { onLine: true });
    resetTabSyncBridgeForTests();
    applyUnifiedMotionTier('full');
  });

  afterEach(() => {
    vi.useRealTimers();
    resetTabSyncBridgeForTests();
    setReducedMotionOverride(null);
    setInstantMotionOverride(null);
    Motion.tier = 'full';
    Motion.reduced = false;
    Motion.respectReduced = true;
    __resetMotionEnvForTests();

    if (prevWindow === undefined) delete (globalThis as { window?: unknown }).window;
    else (globalThis as { window?: unknown }).window = prevWindow;

    if (prevDocument === undefined) delete (globalThis as { document?: unknown }).document;
    else (globalThis as { document?: unknown }).document = prevDocument;

    if (prevLocalStorage === undefined) delete (globalThis as { localStorage?: unknown }).localStorage;
    else (globalThis as { localStorage?: unknown }).localStorage = prevLocalStorage;

    vi.unstubAllGlobals();
  });

  it('registers all unified motion keys in LOCAL_STORAGE_REGISTRY with preserveOnCacheReset', () => {
    for (const key of [MOTION_FAST_BOOT_KEY, USER_MOTION_PREFS_KEY, WORKSPACE_MOTION_DEFAULTS_KEY]) {
      const entry = LOCAL_STORAGE_REGISTRY.find((item) => item.key === key);
      expect(entry).toBeDefined();
      expect(entry?.scope).toBe('ui_preference');
      expect(entry?.preserveOnCacheReset).toBe(true);
    }
  });

  it('synchronizes all motion subsystems and DOM attribute in lockstep across Full, Lite, and Instant', () => {
    const events: string[] = [];
    const unsub = subscribeMotionTierChange((tier) => events.push(tier));

    applyUnifiedMotionTier('full');
    expect(mockDom.doc.documentElement.getAttribute('data-atr-motion')).toBe('full');
    expect(motion.tier).toBe('full');
    expect(motion.instant).toBe(false);
    expect(Motion.tier).toBe('full');
    expect(Motion.isReduced).toBe(false);
    expect(Motion.isInstant).toBe(false);
    expect(checkReducedMotion()).toBe(false);
    expect(checkInstantMotion()).toBe(false);
    expect(prefersReducedMotion()).toBe(false);
    expect(isInstantMotion()).toBe(false);

    applyUnifiedMotionTier('lite');
    expect(mockDom.doc.documentElement.getAttribute('data-atr-motion')).toBe('lite');
    expect(motion.tier).toBe('lite');
    expect(motion.instant).toBe(false);
    expect(Motion.tier).toBe('lite');
    expect(Motion.isReduced).toBe(false);
    expect(Motion.isInstant).toBe(false);
    expect(checkReducedMotion()).toBe(true);
    expect(checkInstantMotion()).toBe(false);
    expect(prefersReducedMotion()).toBe(true);
    expect(isInstantMotion()).toBe(false);

    applyUnifiedMotionTier('off');
    expect(mockDom.doc.documentElement.getAttribute('data-atr-motion')).toBe('off');
    expect(motion.tier).toBe('off');
    expect(motion.instant).toBe(true);
    expect(Motion.tier).toBe('off');
    expect(Motion.isReduced).toBe(false);
    expect(Motion.isInstant).toBe(true);
    expect(checkReducedMotion()).toBe(true);
    expect(checkInstantMotion()).toBe(true);
    expect(prefersReducedMotion()).toBe(true);
    expect(isInstantMotion()).toBe(true);
    expect(getAppliedMotionTier()).toBe('off');

    expect(events).toEqual(['full', 'lite', 'off']);
    expect(getNextMotionTier('full')).toBe('lite');
    expect(getNextMotionTier('lite')).toBe('off');
    expect(getNextMotionTier('off')).toBe('full');

    unsub();
  });

  it('restores fast-boot and acting-staff preferences on cold boot before first mount', () => {
    storage.setItem(MOTION_FAST_BOOT_KEY, 'off');
    expect(initUnifiedMotionFromStorage()).toBe('off');
    expect(mockDom.doc.documentElement.getAttribute('data-atr-motion')).toBe('off');

    // Acting staff session override takes precedence on cold boot
    storage.setItem(
      'atrium_erp_desktop_v2',
      JSON.stringify({
        currentBusinessId: 'biz_1',
        currentUser: { id: 'owner_1' },
        actingStaffSession: { staffId: 'staff_cashier_1' },
        businessConfigs: { biz_1: { defaultMotionTier: 'full' } },
      })
    );
    writeUserMotionOverride('lite', { staffId: 'staff_cashier_1', updatedAt: 2000 });
    expect(initUnifiedMotionFromStorage()).toBe('lite');
    expect(mockDom.doc.documentElement.getAttribute('data-atr-motion')).toBe('lite');
  });

  it('persists motion preference across logout and demo reset and supports workspace default inheritance', () => {
    setMotionTierAction('off', { syncCloud: false });
    expect(getGlobalState().motionTier).toBe('off');
    expect(storage.getItem(MOTION_FAST_BOOT_KEY)).toBe('off');

    logoutAction();
    expect(getGlobalState().isAuthenticated).toBe(false);
    expect(getGlobalState().motionTier).toBe('off');
    expect(storage.getItem(MOTION_FAST_BOOT_KEY)).toBe('off');

    atriumActions.resetAllData();
    expect(getGlobalState().motionTier).toBe('off');
    expect(mockDom.doc.documentElement.getAttribute('data-atr-motion')).toBe('off');

    // Configure workspace default to 'lite', verify clearing personal override inherits 'lite'
    atriumActions.setWorkspaceDefaultMotionTier('lite');
    expect(getGlobalState().motionTier).toBe('off'); // personal override still wins

    clearPersonalMotionOverrideAction();
    expect(getGlobalState().motionTier).toBe('lite');
    expect(mockDom.doc.documentElement.getAttribute('data-atr-motion')).toBe('lite');

    // Staff session override isolates from owner workspace default cleanly
    setActingStaffSessionAction({
      staffId: 'staff_99',
      staffName: 'Cashier',
      role: 'Cashier',
      roleRank: 2,
      businessId: getGlobalState().currentBusinessId,
      branchId: getGlobalState().currentBranchId,
      token: 'tok',
      issuedAt: Date.now(),
      lastActivityAt: Date.now(),
      expiresAt: Date.now() + 60_000,
    });
    expect(getGlobalState().motionTier).toBe('lite');
    setMotionTierAction('off', { syncCloud: false });
    expect(getGlobalState().motionTier).toBe('off');

    // Clean up test state
    clearUserMotionOverride({ staffId: 'staff_99' });
    setActingStaffSessionAction(null);
    atriumActions.setWorkspaceDefaultMotionTier(null);
    setMotionTierAction('full', { syncCloud: false });
  });

  it('resolves cloud user metadata freshness vs local override and handles cross-tab storage sync', () => {
    writeUserMotionOverride('lite', { userId: 'user_cloud_1', updatedAt: 1000 });
    writeCachedWorkspaceMotionDefault('biz_cloud', 'full');

    // Newer cloud preference overrides stale local
    expect(
      resolveEffectiveMotionTier({
        userId: 'user_cloud_1',
        businessId: 'biz_cloud',
        cloudMetadataTier: 'off',
        cloudUpdatedAt: 2000,
      })
    ).toBe('off');

    // Newer local preference beats older cloud metadata
    expect(
      resolveEffectiveMotionTier({
        userId: 'user_cloud_1',
        businessId: 'biz_cloud',
        cloudMetadataTier: 'full',
        cloudUpdatedAt: 500,
      })
    ).toBe('lite');

    // Cross-tab storage event on motion prefs emits motion_updated
    const seenTopics: string[] = [];
    const unsub = subscribeTabSyncEvents((ev) => seenTopics.push(ev.topic));
    mockDom.win.dispatchEvent({ type: 'storage', key: USER_MOTION_PREFS_KEY });
    expect(seenTopics).toContain('motion_updated');
    unsub();
  });

  it('bypasses skeleton delay & minDisplay hold timers in Instant mode and freezes RollingDigits', () => {
    // Full mode enforces delayMs + minDisplayMs
    applyUnifiedMotionTier('full');
    const fullHook = mountHook(
      (p: { loading: boolean }) =>
        useSkeletonLoading({ isLoading: p.loading, delayMs: 180, minDisplayMs: 300, timeoutMs: 0 }),
      { loading: true }
    );
    expect(fullHook.result.showSkeleton).toBe(false);
    vi.advanceTimersByTime(185);
    expect(fullHook.result.showSkeleton).toBe(true);
    fullHook.rerender({ loading: false });
    expect(fullHook.result.showSkeleton).toBe(true);
    vi.advanceTimersByTime(310);
    expect(fullHook.result.showSkeleton).toBe(false);
    fullHook.unmount();

    // Instant mode shows and hides synchronously (0ms)
    applyUnifiedMotionTier('off');
    const instantHook = mountHook(
      (p: { loading: boolean }) =>
        useSkeletonLoading({ isLoading: p.loading, delayMs: 180, minDisplayMs: 300, timeoutMs: 0 }),
      { loading: true }
    );
    expect(instantHook.result.showSkeleton).toBe(true);
    instantHook.rerender({ loading: false });
    expect(instantHook.result.showSkeleton).toBe(false);
    instantHook.unmount();

    // RollingDigits skips animated .ax-roll-in span in Instant mode
    const digitsHtml = renderToStaticMarkup(<RollingDigits value={42} />);
    expect(digitsHtml).toContain('ax-roll');
    expect(digitsHtml).not.toContain('ax-roll-in');
  });

  it('exposes Command Palette Cycle Motion Mode action and Settings Motion & Animations card', async () => {
    setMotionTierAction('full', { syncCloud: false });
    const state = getGlobalState();
    const permState = buildPermissionStateFromAppState(state);
    const docs = buildCategoryQuickActionDocuments({
      category: 'membership_session',
      permState,
      language: 'en',
      theme: 'light',
      isFocusMode: false,
      motionTier: 'full',
      terminology: {
        members: 'Members',
        memberSingle: 'Member',
        scheduler: 'Schedule',
        shop: 'Shop',
        registration: 'Registration',
        plan: 'Plan',
      },
    });
    const cycleDoc = docs.find((d) => d.id === 'qa-cycle-motion');
    expect(cycleDoc).toBeDefined();
    expect(cycleDoc?.primaryAction).toEqual({ type: 'ui_action', command: 'cycle_motion' });

    await executeSearchNavigationAction(cycleDoc!.primaryAction, cycleDoc!);
    expect(getGlobalState().motionTier).toBe('lite');
    await executeSearchNavigationAction(cycleDoc!.primaryAction, cycleDoc!);
    expect(getGlobalState().motionTier).toBe('off');
    await executeSearchNavigationAction(cycleDoc!.primaryAction, cycleDoc!);
    expect(getGlobalState().motionTier).toBe('full');

    const settingsHtml = renderToStaticMarkup(<SettingsScreen onOpenVoucherModal={() => {}} />);
    expect(settingsHtml).toContain('data-testid="settings-motion-card"');
    expect(settingsHtml).toContain('Apply to Workspace Default');
    expect(settingsHtml).toContain('Instant');

    // Global CSS contract + LiquidLoader pulse exemption check
    const indexCss = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
    expect(indexCss).toContain("html[data-atr-motion='off'] *:not(.animate-spin):not([data-atr-loader='true'])");
    const loaderCss = fs.readFileSync(
      path.resolve(process.cwd(), 'src/atrium/components/LiquidLoader/LiquidLoader.module.css'),
      'utf8'
    );
    expect(loaderCss).toContain(":global(html[data-atr-motion='off']) .pulse { animation: atr-breathe 2.4s ease-in-out infinite !important; }");
  });
});
});
// --- Source: tabTransitions.test.tsx ---
describe("tabTransitions.test.tsx", () => {
// Minimal deterministic React hook harness for React 19 in Node Vitest
// without needing jsdom, keeping real React + renderToStaticMarkup untouched.
type ReactSharedInternalsShape = { H: any };
const ReactInternals = (
  React as unknown as {
    __CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE: ReactSharedInternalsShape;
  }
).__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;

function depsEqual(a: unknown[] | undefined, b: unknown[] | undefined): boolean {
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (!Object.is(a[i], b[i])) return false;
  }
  return true;
}

function mountHook<TProps, TResult>(
  hookFn: (props: TProps) => TResult,
  initialProps: TProps
) {
  let currentProps = initialProps;
  let currentResult!: TResult;
  const states: unknown[] = [];
  const refs: Array<{ current: unknown }> = [];
  const callbacks: Array<{ fn: unknown; deps: unknown[] | undefined }> = [];
  const effects: Array<{
    create: () => void | (() => void);
    deps: unknown[] | undefined;
    cleanup?: void | (() => void);
  }> = [];
  let pendingEffects: number[] = [];
  let isRendering = false;
  let needsRerender = false;

  const render = () => {
    let stateIdx = 0;
    let refIdx = 0;
    let cbIdx = 0;
    let effIdx = 0;
    pendingEffects = [];

    const prevDispatcher = ReactInternals.H;
    isRendering = true;
    needsRerender = false;

    const dispatcher = {
      useState<S>(initial: S | (() => S)): [S, (next: S | ((prev: S) => S)) => void] {
        const idx = stateIdx++;
        if (states.length <= idx) {
          states[idx] = typeof initial === 'function' ? (initial as () => S)() : initial;
        }
        const setState = (next: S | ((prev: S) => S)) => {
          const prevVal = states[idx] as S;
          const nextVal = typeof next === 'function' ? (next as (p: S) => S)(prevVal) : next;
          if (!Object.is(prevVal, nextVal)) {
            states[idx] = nextVal;
            if (isRendering) {
              needsRerender = true;
            } else {
              render();
            }
          }
        };
        return [states[idx] as S, setState];
      },
      useRef<V>(initial: V) {
        const idx = refIdx++;
        if (refs.length <= idx) {
          refs[idx] = { current: initial };
        }
        return refs[idx] as { current: V };
      },
      useCallback<F extends Function>(fn: F, deps: unknown[]) {
        const idx = cbIdx++;
        const prev = callbacks[idx];
        if (!prev || !depsEqual(prev.deps, deps)) {
          callbacks[idx] = { fn, deps };
        }
        return callbacks[idx].fn as F;
      },
      useMemo<M>(factory: () => M, deps: unknown[]) {
        const idx = cbIdx++;
        const prev = callbacks[idx];
        if (!prev || !depsEqual(prev.deps, deps)) {
          callbacks[idx] = { fn: factory(), deps };
        }
        return callbacks[idx].fn as M;
      },
      useEffect(create: () => void | (() => void), deps?: unknown[]) {
        const idx = effIdx++;
        const prev = effects[idx];
        if (!prev || !deps || !depsEqual(prev.deps, deps)) {
          effects[idx] = { create, deps, cleanup: prev?.cleanup };
          pendingEffects.push(idx);
        }
      },
    };

    try {
      ReactInternals.H = dispatcher;
      // Guard against synchronous setState-during-render patterns (e.g. resetKey snap)
      for (let pass = 0; pass < 4; pass++) {
        stateIdx = 0;
        refIdx = 0;
        cbIdx = 0;
        effIdx = 0;
        pendingEffects = [];
        needsRerender = false;
        currentResult = hookFn(currentProps);
        if (!needsRerender) break;
      }
    } finally {
      isRendering = false;
      ReactInternals.H = prevDispatcher;
    }

    const toRun = [...pendingEffects];
    for (const idx of toRun) {
      const eff = effects[idx];
      if (typeof eff.cleanup === 'function') {
        eff.cleanup();
      }
      eff.cleanup = eff.create();
    }
  };

  render();

  return {
    get result() {
      return currentResult;
    },
    rerender(nextProps: TProps) {
      currentProps = nextProps;
      render();
    },
    unmount() {
      for (const eff of effects) {
        if (typeof eff.cleanup === 'function') {
          eff.cleanup();
          eff.cleanup = undefined;
        }
      }
    },
  };
}

describe('Synchronized Tab Transitions, Skeletons & Non-Blocking Performance', () => {
  const prevWindow = (globalThis as any).window;
  const prevRaf = (globalThis as any).requestAnimationFrame;
  const prevCancelRaf = (globalThis as any).cancelAnimationFrame;
  const prevTier = Motion.tier;
  const prevReduced = Motion.reduced;
  const prevRespectReduced = Motion.respectReduced;

  let rafQueue: Array<{ id: number; cb: FrameRequestCallback }> = [];
  let nextRafId = 1;

  const flushRafFrames = (count = 1) => {
    for (let f = 0; f < count; f++) {
      const batch = rafQueue.splice(0, rafQueue.length);
      for (const item of batch) {
        item.cb(performance.now());
      }
    }
  };

  beforeEach(() => {
    vi.useFakeTimers();
    rafQueue = [];
    nextRafId = 1;
    Motion.tier = 'full';
    Motion.reduced = false;
    Motion.respectReduced = true;

    if (typeof (globalThis as any).window === 'undefined') {
      (globalThis as any).window = {};
    }
    (globalThis as any).requestAnimationFrame = (cb: FrameRequestCallback) => {
      const id = nextRafId++;
      rafQueue.push({ id, cb });
      return id;
    };
    (globalThis as any).cancelAnimationFrame = (id: number) => {
      rafQueue = rafQueue.filter((item) => item.id !== id);
    };
  });

  afterEach(() => {
    vi.useRealTimers();
    Motion.tier = prevTier;
    Motion.reduced = prevReduced;
    Motion.respectReduced = prevRespectReduced;
    if (prevWindow === undefined) {
      delete (globalThis as any).window;
    } else {
      (globalThis as any).window = prevWindow;
    }
    if (prevRaf === undefined) {
      delete (globalThis as any).requestAnimationFrame;
    } else {
      (globalThis as any).requestAnimationFrame = prevRaf;
    }
    if (prevCancelRaf === undefined) {
      delete (globalThis as any).cancelAnimationFrame;
    } else {
      (globalThis as any).cancelAnimationFrame = prevCancelRaf;
    }
  });

  it('activates Frame-0 skeleton on switch, enforces minHoldMs on notifySettled, and falls back to maxWaitMs', () => {
    const hook = mountHook(
      (p: { tab: string }) =>
        useTabTransition(p.tab, { kind: 'bead', minHoldMs: 100, maxWaitMs: 200 }),
      { tab: 'overview' }
    );

    expect(hook.result.activeTab).toBe('overview');
    expect(hook.result.settledTab).toBe('overview');
    expect(hook.result.isSwitching).toBe(false);

    // Frame 0 click -> immediately enters skeleton phase while keeping settledTab on previous
    hook.rerender({ tab: 'branches' });
    expect(hook.result.activeTab).toBe('branches');
    expect(hook.result.settledTab).toBe('overview');
    expect(hook.result.isSwitching).toBe(true);

    // Stale settle notification for outgoing tab is ignored
    hook.result.notifySettled('overview');
    expect(hook.result.isSwitching).toBe(true);
    expect(hook.result.settledTab).toBe('overview');

    // Physics settle arrives early at 40ms -> holds until remaining minHoldMs (60ms)
    vi.advanceTimersByTime(40);
    hook.result.notifySettled('branches');
    expect(hook.result.isSwitching).toBe(true);

    vi.advanceTimersByTime(59);
    expect(hook.result.isSwitching).toBe(true);

    vi.advanceTimersByTime(2);
    expect(hook.result.isSwitching).toBe(false);
    expect(hook.result.settledTab).toBe('branches');

    // Next switch without notifySettled -> maxWaitMs fallback commits cleanly
    hook.rerender({ tab: 'registry' });
    expect(hook.result.isSwitching).toBe(true);
    expect(hook.result.settledTab).toBe('branches');

    vi.advanceTimersByTime(199);
    expect(hook.result.isSwitching).toBe(true);
    vi.advanceTimersByTime(2);
    expect(hook.result.isSwitching).toBe(false);
    expect(hook.result.settledTab).toBe('registry');

    hook.unmount();
  });

  it('cancels pending intermediate tab commits during rapid multi-clicks and snaps directly to latest tab', () => {
    const committed: string[] = [];
    const hook = mountHook(
      (p: { tab: string }) => {
        const state = useTabTransition(p.tab, { kind: 'binder', minHoldMs: 110, maxWaitMs: 200 });
        if (committed[committed.length - 1] !== state.settledTab) {
          committed.push(state.settledTab);
        }
        return state;
      },
      { tab: 'overview' }
    );

    hook.rerender({ tab: 'access' });
    expect(hook.result.isSwitching).toBe(true);
    vi.advanceTimersByTime(50);

    // Rapid second click interrupts 'access' before it commits
    hook.rerender({ tab: 'billing' });
    expect(hook.result.activeTab).toBe('billing');
    expect(hook.result.settledTab).toBe('overview');
    expect(hook.result.isSwitching).toBe(true);

    // Rapid third click interrupts 'billing' before it commits
    vi.advanceTimersByTime(40);
    hook.rerender({ tab: 'crm360' });
    expect(hook.result.activeTab).toBe('crm360');
    expect(hook.result.settledTab).toBe('overview');
    expect(hook.result.isSwitching).toBe(true);

    // Advance past hold window and notify settle on final tab
    vi.advanceTimersByTime(120);
    hook.result.notifySettled('crm360');

    expect(hook.result.isSwitching).toBe(false);
    expect(hook.result.settledTab).toBe('crm360');
    expect(committed).toEqual(['overview', 'crm360']);
    expect(committed).not.toContain('access');
    expect(committed).not.toContain('billing');

    hook.unmount();
  });

  it('bypasses skeleton delay in reduced/instant motion, disabled mode, and resetKey context changes', () => {
    // 1. Reduced motion bypass
    Motion.reduced = true;
    const reducedHook = mountHook(
      (p: { tab: string; resetKey?: string }) =>
        useTabTransition(p.tab, { kind: 'bead', resetKey: p.resetKey }),
      { tab: 'a', resetKey: 'rec_1' }
    );
    reducedHook.rerender({ tab: 'b', resetKey: 'rec_1' });
    expect(reducedHook.result.settledTab).toBe('b');
    expect(reducedHook.result.isSwitching).toBe(false);
    reducedHook.unmount();

    // 2. Instant motion tier ('off') bypass
    Motion.reduced = false;
    Motion.tier = 'off';
    const instantHook = mountHook(
      (p: { tab: string }) => useTabTransition(p.tab, { kind: 'segmented' }),
      { tab: 'list' }
    );
    instantHook.rerender({ tab: 'grid' });
    expect(instantHook.result.settledTab).toBe('grid');
    expect(instantHook.result.isSwitching).toBe(false);
    instantHook.unmount();

    // 3. resetKey snaps without skeleton even under full motion
    Motion.tier = 'full';
    const resetHook = mountHook(
      (p: { tab: string; resetKey: string }) =>
        useTabTransition(p.tab, { kind: 'binder', resetKey: p.resetKey }),
      { tab: 'overview', resetKey: 'member_1' }
    );
    resetHook.rerender({ tab: 'billing', resetKey: 'member_1' });
    expect(resetHook.result.isSwitching).toBe(true);
    expect(resetHook.result.settledTab).toBe('overview');

    resetHook.rerender({ tab: 'overview', resetKey: 'member_2' });
    expect(resetHook.result.isSwitching).toBe(false);
    expect(resetHook.result.settledTab).toBe('overview');
    resetHook.unmount();

    // 4. enabled={false} stays instantaneous
    const disabledHook = mountHook(
      (p: { tab: string }) => useTabTransition(p.tab, { enabled: false }),
      { tab: 'x' }
    );
    disabledHook.rerender({ tab: 'y' });
    expect(disabledHook.result.isSwitching).toBe(false);
    expect(disabledHook.result.settledTab).toBe('y');
    disabledHook.unmount();
  });

  it('preserves mounted stage without skeleton across list <-> grid while keeping skeleton transitions for calendar', () => {
    Motion.tier = 'full';
    Motion.reduced = false;

    const viewHook = mountHook(
      (p: { mode: 'list' | 'grid' | 'calendar'; enabled?: boolean }) =>
        useTabTransition(p.mode, {
          kind: 'segmented',
          enabled: p.enabled,
          preserveLayoutBetween: COLLECTION_MORPH_MODES,
        }),
      { mode: 'list', enabled: true }
    );

    expect(viewHook.result.settledTab).toBe('list');
    expect(viewHook.result.isSwitching).toBe(false);
    expect(viewHook.result.revealKey).toBe('list|grid');

    // Switching list -> grid commits immediately with isSwitching=false and unchanged revealKey
    viewHook.rerender({ mode: 'grid', enabled: true });
    expect(viewHook.result.activeTab).toBe('grid');
    expect(viewHook.result.settledTab).toBe('grid');
    expect(viewHook.result.isSwitching).toBe(false);
    expect(viewHook.result.revealKey).toBe('list|grid');

    // Switching back grid -> list also stays mounted in place
    viewHook.rerender({ mode: 'list', enabled: true });
    expect(viewHook.result.activeTab).toBe('list');
    expect(viewHook.result.settledTab).toBe('list');
    expect(viewHook.result.isSwitching).toBe(false);
    expect(viewHook.result.revealKey).toBe('list|grid');

    // Switching list -> calendar runs normal segmented skeleton transition
    viewHook.rerender({ mode: 'calendar', enabled: true });
    expect(viewHook.result.activeTab).toBe('calendar');
    expect(viewHook.result.settledTab).toBe('list');
    expect(viewHook.result.isSwitching).toBe(true);
    expect(viewHook.result.revealKey).toBe('list|grid');

    vi.advanceTimersByTime(150);
    expect(viewHook.result.isSwitching).toBe(false);
    expect(viewHook.result.settledTab).toBe('calendar');
    expect(viewHook.result.revealKey).toBe('calendar');

    // Switching calendar -> grid also runs normal segmented skeleton transition before settling on shared morph revealKey
    viewHook.rerender({ mode: 'grid', enabled: true });
    expect(viewHook.result.activeTab).toBe('grid');
    expect(viewHook.result.settledTab).toBe('calendar');
    expect(viewHook.result.isSwitching).toBe(true);
    expect(viewHook.result.revealKey).toBe('calendar');

    vi.advanceTimersByTime(150);
    expect(viewHook.result.isSwitching).toBe(false);
    expect(viewHook.result.settledTab).toBe('grid');
    expect(viewHook.result.revealKey).toBe('list|grid');

    // Even with enabled={false} (e.g. UniversalDataCollection hideToolbar), revealKey stays stable across list/grid
    viewHook.rerender({ mode: 'list', enabled: false });
    expect(viewHook.result.settledTab).toBe('list');
    expect(viewHook.result.isSwitching).toBe(false);
    expect(viewHook.result.revealKey).toBe('list|grid');

    viewHook.unmount();
  });

  it('deduplicates preloadTabModule calls and allows retry after rejection', async () => {
    let calls = 0;
    const okLoader = () => {
      calls += 1;
      return Promise.resolve({ default: 'ok' });
    };

    preloadTabModule(okLoader);
    preloadTabModule(okLoader);
    preloadTabModule(okLoader);
    expect(calls).toBe(1);

    // Rejected promise clears WeakSet entry so hover/focus can retry cleanly
    let failCalls = 0;
    let shouldFail = true;
    const flakyLoader = () => {
      failCalls += 1;
      return shouldFail ? Promise.reject(new Error('network')) : Promise.resolve({ ok: true });
    };

    preloadTabModule(flakyLoader);
    expect(failCalls).toBe(1);
    await Promise.resolve();
    await Promise.resolve();

    shouldFail = false;
    preloadTabModule(flakyLoader);
    expect(failCalls).toBe(2);
    preloadTabModule(flakyLoader);
    expect(failCalls).toBe(2);
  });

  it('defers secondary pod hydration via double-rAF and hydrates synchronously when disabled or instant', () => {
    const hook = mountHook(
      (p: { key: string; enabled?: boolean }) => useDeferredTabHydration(p.key, p.enabled ?? true),
      { key: 'overview', enabled: true }
    );

    expect(hook.result).toBe(true);

    // Switching settledKey defers hydration until 2 rAF frames complete
    hook.rerender({ key: 'branches', enabled: true });
    expect(hook.result).toBe(false);
    flushRafFrames(1);
    expect(hook.result).toBe(false);
    flushRafFrames(1);
    expect(hook.result).toBe(true);

    // Instant motion hydrates immediately without waiting for rAF
    Motion.tier = 'off';
    hook.rerender({ key: 'registry', enabled: true });
    expect(hook.result).toBe(true);
    Motion.tier = 'full';

    // Disabled always returns true
    hook.rerender({ key: 'schedules', enabled: false });
    expect(hook.result).toBe(true);

    hook.unmount();
  });

  it('renders TabTransitionPanel switching vs revealed states and all Tier A & Tier B skeletons cleanly', () => {
    const switchingHtml = renderToStaticMarkup(
      <TabTransitionPanel
        isSwitching={true}
        revealKey="overview"
        surface="binder"
        skeleton={<BinderTabSkeleton kind="billing" />}
      >
        <div>LIVE_CONTENT_SHOULD_STAY_UNMOUNTED</div>
      </TabTransitionPanel>
    );
    expect(switchingHtml).toContain('atr-tab-panel');
    expect(switchingHtml).toContain('data-tab-switching="true"');
    expect(switchingHtml).toContain('role="status"');
    expect(switchingHtml).toContain('w-full');
    expect(switchingHtml).not.toContain('LIVE_CONTENT_SHOULD_STAY_UNMOUNTED');

    const revealedHtml = renderToStaticMarkup(
      <TabTransitionPanel
        isSwitching={false}
        revealKey="billing"
        skeleton={<BinderTabSkeleton kind="billing" />}
      >
        <div>LIVE_CONTENT_REVEALED</div>
      </TabTransitionPanel>
    );
    expect(revealedHtml).toContain('atr-tab-panel atr-tab-reveal');
    expect(revealedHtml).toContain('LIVE_CONTENT_REVEALED');
    expect(revealedHtml).not.toContain('data-tab-switching="true"');

    // Binder dark skeletons
    for (const kind of ['overview', 'access', 'billing', 'crm360', 'default']) {
      const html = renderToStaticMarkup(<BinderTabSkeleton kind={kind} />);
      expect(html).toContain('role="status"');
      expect(html).not.toContain('NaN');
    }

    // All 9 Settings skeletons
    for (const tab of [
      'preferences',
      'business_fiscal',
      'formules',
      'reminders',
      'security_rbac',
      'platform_governance',
      'branches_devices',
      'license',
      'cloud_backup',
    ]) {
      const html = renderToStaticMarkup(<SettingsTabSkeleton tab={tab} />);
      expect(html).toContain('role="status"');
      expect(html).not.toContain('undefined');
    }

    // Tier A3 enterprise & common workspace skeletons
    for (const el of [
      <BiAnalyticsTabSkeleton key="bi-o" subTab="overview" />,
      <BiAnalyticsTabSkeleton key="bi-b" subTab="branches" />,
      <BiAnalyticsTabSkeleton key="bi-r" subTab="registry" />,
      <BiAnalyticsTabSkeleton key="bi-s" subTab="schedules" />,
      <ScfAccountingTabSkeleton key="scf-l" subTab="ledger" />,
      <ScfAccountingTabSkeleton key="scf-g" subTab="g50_aid" />,
      <ScfAccountingTabSkeleton key="scf-r" subTab="reconciliation" />,
      <WmsTabSkeleton key="wms-l" subTab="lots" />,
      <WmsTabSkeleton key="wms-r" subTab="rules_landed" />,
      <SecurityRbacTabSkeleton key="sec-r" subTab="roles" />,
      <SecurityRbacTabSkeleton key="sec-a" subTab="audit" />,
      <PlatformGovernanceTabSkeleton key="plat-a" subTab="approvals" />,
      <PlatformGovernanceTabSkeleton key="plat-f" subTab="attachments" />,
      <TasksTabSkeleton key="t-list" tab="my_day" viewMode="list" />,
      <TasksTabSkeleton key="t-grid" tab="my_day" viewMode="grid" />,
      <TasksTabSkeleton key="t-cal" tab="team_board" viewMode="calendar" />,
      <TasksTabSkeleton key="t-auto" tab="automations" />,
      <WebsiteStudioTabSkeleton key="ws-o" tab="overview" />,
      <WebsiteStudioTabSkeleton key="ws-d" tab="design" />,
      <WebsiteStudioTabSkeleton key="ws-c" tab="catalog" />,
      <WebsiteStudioTabSkeleton key="ws-i" tab="inbox" />,
      <WebsiteStudioTabSkeleton key="ws-a" tab="analytics" />,
    ]) {
      const html = renderToStaticMarkup(el);
      expect(html).toContain('role="status"');
      expect(html).not.toContain('NaN');
    }

    // All 12 Tier B vertical presets
    const presets: VerticalTabSkeletonPreset[] = [
      'collection_table',
      'collection_grid',
      'kanban',
      'scheduler',
      'timeline',
      'kiosk',
      'split_workspace',
      'checklist_audit',
      'form_cards',
      'analytics_charts',
      'finance_ledger',
      'scanner_intake',
    ];
    for (const preset of presets) {
      const html = renderToStaticMarkup(<VerticalTabSkeleton preset={preset} />);
      expect(html).toContain('role="status"');
      expect(html).not.toContain('NaN');
    }

    // ScreenSuspenseFallback sanity
    expect(renderToStaticMarkup(<ScreenSuspenseFallback category="medical_clinic" screen="dashboard" />)).toContain('role="status"');
    expect(renderToStaticMarkup(<ScreenSuspenseFallback category="pos_inventory" screen="register" />)).toContain('role="status"');
  });

  it('enforces architecture & CSS containment contracts across controls and heavy workspaces', () => {
    const readSrc = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');

    const indexCss = readSrc('src/index.css');
    expect(indexCss).toContain('.atr-tab-panel');
    expect(indexCss).toContain('contain: layout style');
    expect(indexCss).toContain('.atr-cv-auto');
    expect(indexCss).toContain('content-visibility: auto');

    for (const controlPath of [
      'src/components/ui/live/BeadTabs.tsx',
      'src/components/ui/live/BinderTabs.tsx',
      'src/components/ui/live/LiveSegmentedControl.tsx',
    ]) {
      const src = readSrc(controlPath);
      expect(src).toContain('onTransitionSettle');
      expect(src).toContain('onTabHover');
    }

    for (const workspacePath of [
      'src/components/common/workspace/WorkspaceScreen.tsx',
      'src/components/common/accounting/ScfAccountingWorkspace.tsx',
      'src/components/common/wms/WmsWorkspace.tsx',
      'src/components/common/crm/Customer360Panel.tsx',
      'src/components/screens/tasks/TasksWorkspace.tsx',
      'src/components/screens/SettingsScreen.tsx',
    ]) {
      const src = readSrc(workspacePath);
      expect(src).toContain('useTabTransition');
      expect(src).toContain('preloadTabModule');
      expect(src).toContain('onTabHover');
      expect(src).toContain('React.lazy');
    }

    for (const secondaryPath of [
      'src/components/common/accounting/ScfSecondaryTabs.tsx',
      'src/components/common/wms/WmsSecondaryTabs.tsx',
      'src/components/common/crm/Customer360SecondaryTabs.tsx',
    ]) {
      const src = readSrc(secondaryPath);
      expect(src).toContain('useDeferredTabHydration');
      expect(src).toContain('atr-cv-auto');
    }

    expect(readSrc('src/components/ui/collection/UniversalDataCollection.tsx')).toContain(
      'preserveLayoutBetween: COLLECTION_MORPH_MODES'
    );
    expect(readSrc('src/components/screens/membership/MembershipMembersView.tsx')).toContain(
      'preserveLayoutBetween: COLLECTION_MORPH_MODES'
    );
    expect(readSrc('src/components/screens/tasks/TasksWorkspace.tsx')).toContain(
      'preserveLayoutBetween: COLLECTION_MORPH_MODES'
    );
    expect(readSrc('src/components/ui/kinetic/useKineticCollectionLayout.ts')).toContain(
      'place(rowHeightChanged);'
    );
  });

  it('enforces ScreenHeaderBar -> BeadTabs -> TabTransitionPanel(ScreenKpiBanner + ScreenPod) and settled toolbar state across all updated vertical screens', () => {
    const readSrc = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');

    // Section 3 KPI-gating screens: KPI banner must live inside TabTransitionPanel
    const kpiInsidePanelScreens = [
      {
        file: 'src/components/screens/logistics/LogisticsScannerView.tsx',
        mustContain: ["displayScanMode === 'Bagging'"],
      },
      {
        file: 'src/components/screens/pos/PosOrdersView.tsx',
        mustContain: ["displaySubTab === 'sales'"],
      },
      {
        file: 'src/components/screens/project/ProjectCreaView.tsx',
        mustContain: ["displayTab === 'production'"],
      },
      {
        file: 'src/components/screens/project/ProjectRhView.tsx',
        mustContain: ["displayTab === 'talents'"],
      },
      {
        file: 'src/components/screens/realestate/RealEstateInspectionsView.tsx',
        mustContain: ["displayMainTab === 'inspections'", 'Traçabilité Visites GPS'],
      },
      {
        file: 'src/components/screens/tasks/TasksWorkspace.tsx',
        mustContain: ["displayTab !== 'automations'"],
      },
      {
        file: 'src/components/screens/venue/VenueInventoryView.tsx',
        mustContain: ["displayTab === 'catalog'"],
      },
      {
        file: 'src/components/screens/website/WebsiteStudioWorkspace.tsx',
        mustContain: ["displayTab === 'overview' || displayTab === 'catalog' || displayTab === 'inbox'"],
      },
    ];

    for (const entry of kpiInsidePanelScreens) {
      const src = readSrc(entry.file);
      const panelIdx = src.indexOf('<TabTransitionPanel');
      const kpiIdx = src.indexOf('<ScreenKpiBanner');
      expect(panelIdx).toBeGreaterThan(-1);
      expect(kpiIdx).toBeGreaterThan(panelIdx);
      for (const snippet of entry.mustContain) {
        expect(src).toContain(snippet);
      }
    }

    // TradingSalesView: promoted doc BeadTabs sit above Sales Pipeline ScreenKpiBanner inside docTabTransition
    const tradingSales = readSrc('src/components/screens/trading/TradingSalesView.tsx');
    const docTabsIdx = tradingSales.indexOf('docTabTransition.notifySettled');
    const docPanelIdx = tradingSales.indexOf('isSwitching={docTabTransition.isSwitching}');
    const salesKpiIdx = tradingSales.indexOf('<ScreenKpiBanner');
    expect(docTabsIdx).toBeGreaterThan(-1);
    expect(docPanelIdx).toBeGreaterThan(docTabsIdx);
    expect(salesKpiIdx).toBeGreaterThan(docPanelIdx);
    expect(tradingSales).toContain("docTabTransition.settledTab === 'all'");

    // Staff, Orders, Hearings, Kiosk, Settings Fiscal transitions
    const membershipStaff = readSrc('src/components/screens/membership/MembershipStaffView.tsx');
    expect(membershipStaff).toContain('hideKpiBanner={true}');
    expect(membershipStaff.indexOf('<ScreenKpiBanner')).toBeGreaterThan(membershipStaff.indexOf("displaySubTab === 'directory'"));

    const autoOrders = readSrc('src/components/screens/garage/AutoGarageOrdersView.tsx');
    expect(autoOrders.indexOf('<ScreenKpiBanner')).toBeGreaterThan(autoOrders.indexOf('isSwitching={displayModeTransition.isSwitching}'));
    expect(autoOrders).toContain("showViewToggle={settledDisplayMode === 'collection'}");

    const legalHearings = readSrc('src/components/screens/legal/LegalHearingsView.tsx');
    expect(legalHearings.indexOf('<ScreenKpiBanner')).toBeGreaterThan(legalHearings.indexOf('isSwitching={hybridTransition.isSwitching}'));
    expect(legalHearings).toContain("showViewToggle={displayHybridView === 'register'}");

    const salonKiosk = readSrc('src/components/screens/appointment/SalonQuickChairKiosk.tsx');
    expect(salonKiosk).toContain('kioskTransition.notifySettled');
    expect(salonKiosk).toContain("kioskTransition.settledTab === 'boutique'");
    expect(salonKiosk).toContain('<TabTransitionPanel');

    const businessFiscal = readSrc('src/components/screens/settings/SettingsBusinessFiscalTab.tsx');
    expect(businessFiscal).toContain('subTabTransition.notifySettled');
    expect(businessFiscal).toContain("displaySubTab === 'fiscal_closure'");
    expect(businessFiscal).toContain('<TabTransitionPanel');

    // Settled toolbar props & inline filter preservation
    expect(readSrc('src/components/screens/agriculture/AgricultureCyclesView.tsx')).toContain("showViewToggle={displayTabMode !== 'pnl'}");
    expect(readSrc('src/components/screens/agriculture/AgricultureLivestockView.tsx')).toContain("statusValue={displayTabMode === 'cheptel' ? healthFilter : undefined}");
    expect(readSrc('src/components/screens/agriculture/AgricultureParcelsView.tsx')).toContain("showViewToggle={displaySection === 'parcelles'}");
    const agriHarvest = readSrc('src/components/screens/agriculture/AgricultureHarvestView.tsx');
    expect(agriHarvest).toContain("{displayMode !== 'stock' && (");
    expect(agriHarvest).toContain("showViewToggle={displayMode === 'tickets'}");

    expect(readSrc('src/components/common/history/VerticalHistoryScaffold.tsx')).toContain('showViewToggle={!isSettledAnnulationsTab}');

    const tradingDir = readSrc('src/components/screens/trading/TradingDirectoryView.tsx');
    expect(tradingDir).toContain("isActive: displayMode === 'clients'");
    expect(tradingDir).toContain("displayMode === 'suppliers'");

    const tradingPurchases = readSrc('src/components/screens/trading/TradingPurchasesView.tsx');
    expect(tradingPurchases).toContain("tabTransition.settledTab !== 'br'");
    expect(tradingPurchases).toContain("tabTransition.settledTab !== 'po'");

    // Role selector remains inline LiveSegmentedControl inside ScreenPod
    expect(readSrc('src/components/common/clients/VerticalClientsWorkspace.tsx')).toContain('<LiveSegmentedControl');
  });
});
});
// --- Source: scrollPerformance.test.ts ---
describe("scrollPerformance.test.ts", () => {
describe('Scroll Performance & Fluid Physics Verification', () => {
  describe('KineticRow memoization & scroll reconciliation', () => {
    const baseRow = {
      id: 'mem_1',
      title: 'Amina Mansouri',
      subline: 'Pack Annuel · Actif',
      categoryLabel: 'Fitness',
      statusLabel: 'Actif',
      statusVariant: 'active' as const,
      metricPrimary: '340 Jours restants',
      metricSecondary: '12 séances',
      branchName: 'Alger Centre',
      isPinned: false,
    };

    const baseProps: KineticRowProps = {
      row: baseRow,
      viewMode: 'list',
      isSelected: false,
      isOpen: false,
      isExpanded: false,
      isPinned: false,
    };

    it('bails out of re-render when row data has identical values in a new object reference', () => {
      const clonedRow = { ...baseRow };
      const nextProps: KineticRowProps = {
        ...baseProps,
        row: clonedRow, // new object reference, same values
      };

      expect(areRowPropsEqual(baseProps, nextProps)).toBe(true);
    });

    it('triggers re-render when selection, expansion or open state changes', () => {
      expect(areRowPropsEqual(baseProps, { ...baseProps, isSelected: true })).toBe(false);
      expect(areRowPropsEqual(baseProps, { ...baseProps, isOpen: true })).toBe(false);
      expect(areRowPropsEqual(baseProps, { ...baseProps, isExpanded: true })).toBe(false);
      expect(areRowPropsEqual(baseProps, { ...baseProps, isPinned: true })).toBe(false);
      expect(areRowPropsEqual(baseProps, { ...baseProps, viewMode: 'grid' })).toBe(false);
    });

    it('triggers re-render when row fields mutate', () => {
      expect(
        areRowPropsEqual(baseProps, {
          ...baseProps,
          row: { ...baseRow, statusLabel: 'Expiré', statusVariant: 'expired' },
        })
      ).toBe(false);

      expect(
        areRowPropsEqual(baseProps, {
          ...baseProps,
          row: { ...baseRow, metricPrimary: '0 Jours' },
        })
      ).toBe(false);

      expect(
        areRowPropsEqual(baseProps, {
          ...baseProps,
          row: { ...baseRow, title: 'Karim Mansouri' },
        })
      ).toBe(false);
    });
  });

  describe('Global CSS scroll behavior guarantees', () => {
    const indexCssPath = path.resolve(__dirname, '../../index.css');
    const indexCss = fs.readFileSync(indexCssPath, 'utf8');

    it('ensures html has scroll-behavior: auto (no queued wheel tick lag)', () => {
      expect(indexCss).toMatch(/html\s*\{[^}]*scroll-behavior:\s*auto;/);
      expect(indexCss).not.toMatch(/html\s*\{[^}]*scroll-behavior:\s*smooth;/);
    });

    it('ensures scroll containers avoid scroll-behavior: smooth and overscroll traps', () => {
      // Find the physics scroll rule
      const scrollRuleMatch = indexCss.match(
        /\/\* Fluid scroll physics and touch momentum on all scrollable elements \*\/[\s\S]*?\{([^}]+)\}/
      );
      expect(scrollRuleMatch).not.toBeNull();
      const ruleBody = scrollRuleMatch![1];

      expect(ruleBody).toContain('scroll-behavior: auto');
      expect(ruleBody).not.toContain('scroll-behavior: smooth');
      expect(ruleBody).toContain('overscroll-behavior: auto');
      expect(ruleBody).not.toContain('overscroll-behavior: contain');
    });
  });

  describe('KineticCollectionStage scroll attributes', () => {
    const stagePath = path.resolve(__dirname, '../../components/ui/kinetic/KineticCollectionStage.tsx');
    const stageCode = fs.readFileSync(stagePath, 'utf8');

    it('ensures .scr has overscroll-auto and data-no-rubber-band', () => {
      expect(stageCode).toContain('data-no-rubber-band="true"');
      expect(stageCode).toContain('overscroll-auto');
      expect(stageCode).not.toContain('pb-[70px] overscroll-contain');
    });
  });

  describe('Fluid scrollbar event listeners & Deezer-style orange overlay', () => {
    const fluidPath = path.resolve(__dirname, '../../utils/fluidScrollbar.ts');
    const fluidCode = fs.readFileSync(fluidPath, 'utf8');
    const indexCssPath = path.resolve(__dirname, '../../index.css');
    const indexCss = fs.readFileSync(indexCssPath, 'utf8');
    const appShellCssPath = path.resolve(__dirname, '../components/Shell/AppShell.module.css');
    const appShellCss = fs.readFileSync(appShellCssPath, 'utf8');
    const sidebarTsxPath = path.resolve(__dirname, '../components/Shell/Sidebar.tsx');
    const sidebarTsx = fs.readFileSync(sidebarTsxPath, 'utf8');

    it('only listens to real scroll events and avoids wheel/touchmove/hover attribute thrashing', () => {
      expect(fluidCode).toContain("window.addEventListener('scroll', onScrollActivity");
      expect(fluidCode).not.toContain("window.addEventListener('wheel', onScrollActivity");
      expect(fluidCode).not.toContain("window.addEventListener('touchmove', onScrollActivity");
      expect(fluidCode).not.toContain("window.addEventListener('pointerover'");
      expect(fluidCode).not.toContain("classList.add('is-scrolling')");
    });

    it('uses thicker GPU-composited orange accent overlay pills on top of modals and hides native scrollbars globally', () => {
      expect(indexCss).toContain('.atr-sb-rail');
      expect(indexCss).toContain('.atr-sb-thumb');
      expect(indexCss).toContain('.atr-sb-rail-x');
      expect(indexCss).toContain('.atr-sb-thumb-x');
      expect(indexCss).toContain('.atr-sb-glow');
      expect(indexCss).toContain('scrollbar-width: none;');
      expect(indexCss).toContain('var(--pri)');
      expect(indexCss).toContain('var(--pri-h)');

      // Global wildcard hides native Chrome/Firefox scrollbars on CSS modules & modals too
      expect(indexCss).toMatch(/\*\s*,\s*\*::before\s*,\s*\*::after\s*\{[^}]*scrollbar-width:\s*none;/);

      // Host renders above modals (z-[9990]) and NotificationDropdown (z-[99999])
      const hostMatch = indexCss.match(/#atr-sb-host\s*\{([^}]+)\}/);
      expect(hostMatch).not.toBeNull();
      const zMatch = hostMatch![1].match(/z-index:\s*(\d+)/);
      expect(zMatch).not.toBeNull();
      expect(Number(zMatch![1])).toBeGreaterThan(99999);

      // Thicker resting & hover/drag capsule widths (7px -> 10px inside 18px rail)
      expect(indexCss).toMatch(/\.atr-sb-rail\s*\{[^}]*width:\s*18px;/);
      expect(indexCss).toMatch(/\.atr-sb-thumb\s*\{[^}]*width:\s*7px;/);
      expect(indexCss).toMatch(/\.atr-sb-rail\[data-hover="true"\]\s*\.atr-sb-thumb[^}]*width:\s*10px;/);
      expect(indexCss).toMatch(/\.atr-sb-thumb-x\s*\{[^}]*height:\s*7px;/);
      expect(indexCss).toMatch(/\.atr-sb-rail-x\[data-hover="true"\]\s*\.atr-sb-thumb-x[^}]*height:\s*10px;/);
    });

    it('tags Sidebar root and list for collapsed 68px rail clamping', () => {
      expect(sidebarTsx).toContain('data-sb-root="true"');
      expect(sidebarTsx).toContain('data-sb-list="true"');
    });

    it('removes native thin scrollbar overrides and notification opt-out so Atrium overlay renders everywhere', () => {
      const filesWithoutThinOverride = [
        '../../components/ui/kinetic/KineticSlideOverInspector.tsx',
        '../../components/screens/membership/MemberSlideOverInspector.tsx',
        '../../components/shared/boutique/TicketPanel.tsx',
        '../../components/shared/boutique/ArticlesCatalogPanel.tsx',
      ];
      for (const rel of filesWithoutThinOverride) {
        const content = fs.readFileSync(path.resolve(__dirname, rel), 'utf8');
        expect(content).not.toContain("scrollbarWidth: 'thin'");
      }

      const notifDropdown = fs.readFileSync(
        path.resolve(__dirname, '../../components/layout/NotificationDropdown.tsx'),
        'utf8'
      );
      expect(notifDropdown).not.toContain('overflow-y-auto no-scrollbar');
    });

    it('keeps AppShell mainInner overscroll-behavior: auto to avoid trapping momentum', () => {
      expect(appShellCss).toContain('overscroll-behavior: auto;');
      expect(appShellCss).not.toContain('overscroll-behavior: contain;');
    });
  });

  describe('initFluidScrollbar runtime behavior (vertical, horizontal, modal, collapsed sidebar)', () => {
    it('renders vertical, horizontal, hover-discovered, and collapsed-sidebar rails inside #atr-sb-host and cleans up cleanly', async () => {
      class MockElement {
        tagName: string;
        id = '';
        className = '';
        isConnected = true;
        parentElement: MockElement | null = null;
        children: MockElement[] = [];
        attrs = new Map<string, string>();
        style: Record<string, string> = {};
        listeners = new Map<string, Set<(...args: unknown[]) => void>>();
        clientHeight = 200;
        scrollHeight = 200;
        scrollTop = 0;
        clientWidth = 300;
        scrollWidth = 300;
        scrollLeft = 0;
        rect = { top: 40, left: 0, right: 300, bottom: 240, width: 300, height: 200 };
        overflowY = 'visible';
        overflowX = 'visible';
        direction = 'ltr';

        constructor(tagName = 'div') {
          this.tagName = tagName.toUpperCase();
        }
        setAttribute(k: string, v: string) {
          this.attrs.set(k, v);
        }
        getAttribute(k: string) {
          return this.attrs.get(k) ?? null;
        }
        hasAttribute(k: string) {
          return this.attrs.has(k);
        }
        removeAttribute(k: string) {
          this.attrs.delete(k);
        }
        appendChild(child: MockElement) {
          child.parentElement = this;
          child.isConnected = true;
          this.children.push(child);
          return child;
        }
        remove() {
          if (this.parentElement) {
            this.parentElement.children = this.parentElement.children.filter((c) => c !== this);
          }
          this.isConnected = false;
        }
        addEventListener(type: string, fn: (...args: unknown[]) => void) {
          if (!this.listeners.has(type)) this.listeners.set(type, new Set());
          this.listeners.get(type)!.add(fn);
        }
        getBoundingClientRect() {
          return this.rect;
        }
        matches(selector: string) {
          return selector
            .split(',')
            .map((s) => s.trim())
            .some((part) => {
              if (part.startsWith('.')) return this.className.split(/\s+/).includes(part.slice(1));
              if (part.startsWith('#')) return this.id === part.slice(1);
              if (part.startsWith('[') && part.endsWith(']')) return this.attrs.has(part.slice(1, -1));
              return false;
            });
        }
        closest(selector: string): MockElement | null {
          let cur: MockElement | null = this;
          while (cur) {
            if (cur.matches(selector)) return cur;
            cur = cur.parentElement;
          }
          return null;
        }
        querySelector(selector: string): MockElement | null {
          const matchAttr = selector.match(/^\[([^=\]]+)="([^"]+)"\]$/);
          const visit = (node: MockElement): MockElement | null => {
            for (const child of node.children) {
              if (matchAttr) {
                if (child.getAttribute(matchAttr[1]) === matchAttr[2]) return child;
              } else if (child.matches(selector)) {
                return child;
              }
              const found = visit(child);
              if (found) return found;
            }
            return null;
          };
          return visit(this);
        }
      }

      const prevWindow = (globalThis as { window?: unknown }).window;
      const prevDocument = (globalThis as { document?: unknown }).document;
      const prevHTMLElement = (globalThis as { HTMLElement?: unknown }).HTMLElement;
      const prevRaf = globalThis.requestAnimationFrame;
      const prevCancelRaf = globalThis.cancelAnimationFrame;

      const winListeners = new Map<string, Set<(...args: unknown[]) => void>>();
      const bodyEl = new MockElement('body');
      const docEl = new MockElement('html');

      const fakeWindow = {
        innerWidth: 1280,
        innerHeight: 800,
        scrollX: 0,
        scrollY: 0,
        addEventListener: (type: string, fn: (...args: unknown[]) => void) => {
          if (!winListeners.has(type)) winListeners.set(type, new Set());
          winListeners.get(type)!.add(fn);
        },
        removeEventListener: (type: string, fn: (...args: unknown[]) => void) => {
          winListeners.get(type)?.delete(fn);
        },
        dispatchEvent: (ev: { type: string; [k: string]: unknown }) => {
          winListeners.get(ev.type)?.forEach((fn) => fn(ev));
        },
        getComputedStyle: (el: MockElement) => ({
          direction: el.direction,
          borderTopRightRadius: '14px',
          borderTopLeftRadius: '14px',
          overflowY: el.overflowY,
          overflowX: el.overflowX,
        }),
        matchMedia: () => ({ matches: false }),
      };

      const fakeDocument = {
        body: bodyEl,
        documentElement: docEl,
        scrollingElement: docEl,
        createElement: (tag: string) => new MockElement(tag),
      };

      (globalThis as { window: unknown }).window = fakeWindow;
      (globalThis as { document: unknown }).document = fakeDocument;
      (globalThis as { HTMLElement: unknown }).HTMLElement = MockElement;
      globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
        return setTimeout(() => cb(performance.now()), 0) as unknown as number;
      }) as typeof requestAnimationFrame;
      globalThis.cancelAnimationFrame = ((id: number) => {
        clearTimeout(id as unknown as ReturnType<typeof setTimeout>);
      }) as typeof cancelAnimationFrame;

      let cleanup = () => {};
      try {
        const { initFluidScrollbar } = await import('../../utils/fluidScrollbar');
        cleanup = initFluidScrollbar();

        // 0. Hovering without scrolling must NOT create or reveal any scrollbar
        const unScrolledModal = new MockElement('div');
        unScrolledModal.overflowY = 'auto';
        unScrolledModal.clientHeight = 200;
        unScrolledModal.scrollHeight = 600;
        unScrolledModal.rect = { top: 80, left: 200, right: 700, bottom: 280, width: 500, height: 200 };
        const unScrolledChild = new MockElement('span');
        unScrolledModal.appendChild(unScrolledChild);

        fakeWindow.dispatchEvent({ type: 'pointerover', pointerType: 'mouse', target: unScrolledChild });
        await new Promise((r) => setTimeout(r, 120));
        expect(bodyEl.children.find((c) => c.id === 'atr-sb-host')).toBeUndefined();

        // 1. Vertical modal scrollable container appears on scroll
        const modalScroll = new MockElement('div');
        modalScroll.overflowY = 'auto';
        modalScroll.clientHeight = 240;
        modalScroll.scrollHeight = 800;
        modalScroll.scrollTop = 120;
        modalScroll.rect = { top: 100, left: 300, right: 900, bottom: 340, width: 600, height: 240 };

        fakeWindow.dispatchEvent({ type: 'scroll', target: modalScroll });
        await new Promise((r) => setTimeout(r, 25));

        const host = bodyEl.children.find((c) => c.id === 'atr-sb-host');
        expect(host).toBeDefined();
        const modalRail = host!.children.find((c) => c.className === 'atr-sb-rail');
        expect(modalRail).toBeDefined();
        expect(modalRail!.getAttribute('data-visible')).toBe('true');

        // 2. Horizontal table/container scrollbar (.atr-sb-rail-x) appears on scroll
        const horizWrap = new MockElement('div');
        horizWrap.overflowX = 'auto';
        horizWrap.clientWidth = 320;
        horizWrap.scrollWidth = 960;
        horizWrap.scrollLeft = 80;
        horizWrap.rect = { top: 400, left: 100, right: 420, bottom: 600, width: 320, height: 200 };

        fakeWindow.dispatchEvent({ type: 'scroll', target: horizWrap });
        await new Promise((r) => setTimeout(r, 25));

        const horizRail = host!.children.find((c) => c.className === 'atr-sb-rail-x');
        expect(horizRail).toBeDefined();
        expect(horizRail!.getAttribute('data-visible')).toBe('true');

        // 3. Collapsed Sidebar (68px root clamps internal 236px list)
        const sbRoot = new MockElement('nav');
        sbRoot.setAttribute('data-sb-root', 'true');
        sbRoot.rect = { top: 10, left: 10, right: 78, bottom: 790, width: 68, height: 780 };
        const sbList = new MockElement('ul');
        sbList.setAttribute('data-sb-list', 'true');
        sbList.parentElement = sbRoot;
        sbList.overflowY = 'auto';
        sbList.clientHeight = 500;
        sbList.scrollHeight = 950;
        sbList.scrollTop = 40;
        sbList.rect = { top: 70, left: 22, right: 234, bottom: 570, width: 212, height: 500 };

        fakeWindow.dispatchEvent({ type: 'scroll', target: sbList });
        await new Promise((r) => setTimeout(r, 25));

        const sbRail = host!.children[host!.children.length - 1];
        // Rail X must clamp to nav right (78 - 18 = 60.0px), NOT internal list right (234 - 18 = 216.0px)
        expect(sbRail.style.transform).toContain('translate3d(60.0px,');

        // 4. After idle timeout (~750ms), rails hide cleanly instead of staying permanently visible
        await new Promise((r) => setTimeout(r, 820));
        expect(modalRail!.getAttribute('data-visible')).toBe('false');
        expect(horizRail!.getAttribute('data-visible')).toBe('false');

        // 5. Open sidebar collapses: scrollbar tracks live panelCapR rail edge, does not resurrect on momentum scroll, and detaches in ~180ms
        const openSbRoot = new MockElement('nav');
        openSbRoot.setAttribute('data-sb-root', 'true');
        openSbRoot.setAttribute('data-open', '');
        openSbRoot.rect = { top: 10, left: 10, right: 78, bottom: 790, width: 68, height: 780 };
        const capR = new MockElement('span');
        capR.setAttribute('data-sq-cap', 'sidebar-r');
        capR.rect = { top: 10, left: 212, right: 246, bottom: 790, width: 34, height: 780 };
        openSbRoot.appendChild(capR);

        const openSbList = new MockElement('ul');
        openSbList.setAttribute('data-sb-list', 'true');
        openSbList.overflowY = 'auto';
        openSbList.clientHeight = 500;
        openSbList.scrollHeight = 950;
        openSbList.scrollTop = 60;
        openSbList.rect = { top: 70, left: 22, right: 234, bottom: 570, width: 212, height: 500 };
        openSbRoot.appendChild(openSbList);

        fakeWindow.dispatchEvent({ type: 'scroll', target: openSbList });
        await new Promise((r) => setTimeout(r, 25));

        const collapsingRail = host!.children.find((c) => c.className === 'atr-sb-rail' && c.getAttribute('data-visible') === 'true');
        expect(collapsingRail).toBeDefined();
        expect(collapsingRail!.style.transform).toContain('translate3d(216.0px,');

        // Begin collapse: data-open removed, data-sb-moving set, capR glides inward to 160px then 78px
        openSbRoot.removeAttribute('data-open');
        openSbRoot.setAttribute('data-sb-moving', '');
        capR.rect = { top: 10, left: 126, right: 160, bottom: 790, width: 34, height: 780 };
        fakeWindow.dispatchEvent({
          type: 'atrium:sidebar-motion',
          detail: { root: openSbRoot, open: false, moving: true },
        });

        expect(collapsingRail!.getAttribute('data-sb-collapsing')).toBe('true');
        expect(collapsingRail!.getAttribute('data-visible')).toBe('false');
        expect(collapsingRail!.style.transform).toContain('translate3d(142.0px,');

        // Momentum scroll mid-collapse must follow capR and NOT resurrect data-visible="true"
        capR.rect = { top: 10, left: 44, right: 78, bottom: 790, width: 34, height: 780 };
        openSbList.scrollTop = 95;
        fakeWindow.dispatchEvent({ type: 'scroll', target: openSbList });
        await new Promise((r) => setTimeout(r, 25));

        expect(collapsingRail!.getAttribute('data-visible')).toBe('false');
        expect(collapsingRail!.getAttribute('data-sb-collapsing')).toBe('true');
        expect(collapsingRail!.style.transform).toContain('translate3d(60.0px,');

        // Finishes detaching in ~180ms (well before the 750ms idle timeout)
        await new Promise((r) => setTimeout(r, 190));
        expect(collapsingRail!.isConnected).toBe(false);

        cleanup();
        expect(bodyEl.children.find((c) => c.id === 'atr-sb-host')).toBeUndefined();
      } finally {
        cleanup();
        (globalThis as { window?: unknown }).window = prevWindow;
        (globalThis as { document?: unknown }).document = prevDocument;
        (globalThis as { HTMLElement?: unknown }).HTMLElement = prevHTMLElement;
        globalThis.requestAnimationFrame = prevRaf;
        globalThis.cancelAnimationFrame = prevCancelRaf;
      }
    });
  });

  describe('UniversalDataCollection scroll delegation', () => {
    const udcPath = path.resolve(__dirname, '../../components/ui/collection/UniversalDataCollection.tsx');
    const udcCode = fs.readFileSync(udcPath, 'utf8');

    it('exposes and forwards scrollContainerRef to KineticCollectionStage', () => {
      expect(udcCode).toContain('scrollContainerRef?: React.RefObject<HTMLDivElement | null>;');
      expect(udcCode).toContain('scrollContainerRef={scrollContainerRef}');
    });
  });
});
});
// --- Source: soundSystem.test.tsx ---
describe("soundSystem.test.tsx", () => {
function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

interface MockAudioNodeRecord {
  oscillators: Array<{ type: string; freq: number; started: boolean; stopped: boolean }>;
  noiseBuffers: number;
  resumedCount: number;
  closedCount: number;
  lastGain: number;
}

function installMockAudioContext(options?: { initialState?: 'running' | 'suspended' | 'interrupted' }) {
  const record: MockAudioNodeRecord = {
    oscillators: [],
    noiseBuffers: 0,
    resumedCount: 0,
    closedCount: 0,
    lastGain: -1,
  };
  let ctorCalls = 0;

  class MockAudioParam {
    value = 0;
    setValueAtTime(v: number) {
      this.value = v;
      return this;
    }
    linearRampToValueAtTime(v: number) {
      this.value = v;
      return this;
    }
    exponentialRampToValueAtTime(v: number) {
      this.value = v;
      return this;
    }
  }

  class MockAudioContext {
    sampleRate = 48000;
    currentTime = 0;
    state: string = options?.initialState ?? 'running';
    destination = {};

    constructor() {
      ctorCalls += 1;
    }

    createDynamicsCompressor() {
      return {
        threshold: new MockAudioParam(),
        knee: new MockAudioParam(),
        ratio: new MockAudioParam(),
        attack: new MockAudioParam(),
        release: new MockAudioParam(),
        connect: () => {},
      };
    }

    createGain() {
      const param = new MockAudioParam();
      const isMaster = record.lastGain === -1;
      return {
        gain: {
          setValueAtTime(v: number) {
            param.setValueAtTime(v);
            if (isMaster) {
              record.lastGain = v;
            }
            return this;
          },
          linearRampToValueAtTime(v: number) {
            param.linearRampToValueAtTime(v);
            return this;
          },
          exponentialRampToValueAtTime(v: number) {
            param.exponentialRampToValueAtTime(v);
            return this;
          },
        },
        connect: () => {},
      };
    }

    createBiquadFilter() {
      return {
        type: 'lowpass',
        frequency: new MockAudioParam(),
        Q: new MockAudioParam(),
        connect: () => {},
      };
    }

    createOscillator() {
      const oscRecord = { type: 'sine', freq: 440, started: false, stopped: false };
      record.oscillators.push(oscRecord);
      return {
        set type(t: string) {
          oscRecord.type = t;
        },
        get type() {
          return oscRecord.type;
        },
        frequency: {
          setValueAtTime(v: number) {
            oscRecord.freq = v;
            return this;
          },
          exponentialRampToValueAtTime() {
            return this;
          },
        },
        connect: () => {},
        start: () => {
          oscRecord.started = true;
        },
        stop: () => {
          oscRecord.stopped = true;
        },
      };
    }

    createBuffer(_channels: number, length: number) {
      const arr = new Float32Array(length);
      return {
        getChannelData: () => arr,
      };
    }

    createBufferSource() {
      record.noiseBuffers += 1;
      return {
        buffer: null,
        connect: () => {},
        start: () => {},
        stop: () => {},
      };
    }

    resume() {
      record.resumedCount += 1;
      this.state = 'running';
      return Promise.resolve();
    }

    close() {
      record.closedCount += 1;
      this.state = 'closed';
      return Promise.resolve();
    }
  }

  return {
    MockAudioContext,
    record,
    getCtorCalls: () => ctorCalls,
  };
}

interface FakeElInit {
  tagName: string;
  attrs?: Record<string, string>;
  classes?: string[];
  parentElement?: FakeEl | null;
}

class FakeEl {
  tagName: string;
  private attrs: Map<string, string>;
  classList: { contains: (cls: string) => boolean };
  parentElement: FakeEl | null;

  constructor(init: FakeElInit) {
    this.tagName = init.tagName.toUpperCase();
    this.attrs = new Map(Object.entries(init.attrs || {}));
    const classSet = new Set(init.classes || []);
    this.classList = {
      contains: (cls: string) => classSet.has(cls),
    };
    this.parentElement = init.parentElement ?? null;
  }

  hasAttribute(name: string): boolean {
    return this.attrs.has(name);
  }

  getAttribute(name: string): string | null {
    return this.attrs.has(name) ? this.attrs.get(name)! : null;
  }

  addEventListener(): void {}
  removeEventListener(): void {}
  dispatchEvent(): boolean {
    return true;
  }
}

function createMockDomWithAudio(audioMock: ReturnType<typeof installMockAudioContext>) {
  const attrs = new Map<string, string>();
  const docListeners = new Map<string, Set<(ev: unknown) => void>>();
  const winListeners = new Map<string, Set<(ev: unknown) => void>>();
  let hidden = false;

  const doc = {
    get hidden() {
      return hidden;
    },
    set hidden(val: boolean) {
      hidden = val;
    },
    documentElement: {
      setAttribute: (k: string, v: string) => attrs.set(k, String(v)),
      getAttribute: (k: string) => (attrs.has(k) ? attrs.get(k)! : null),
      hasAttribute: (k: string) => attrs.has(k),
      removeAttribute: (k: string) => attrs.delete(k),
    },
    fonts: { status: 'loaded', ready: Promise.resolve() },
    addEventListener(type: string, fn: (ev: unknown) => void) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: (ev: unknown) => void) {
      docListeners.get(type)?.delete(fn);
    },
    dispatchEvent(ev: { type: string; [k: string]: unknown }) {
      const set = docListeners.get(ev.type);
      if (set) {
        set.forEach((fn) => fn(ev));
      }
      return true;
    },
  };

  const win = {
    AudioContext: audioMock.MockAudioContext,
    location: { search: '' },
    matchMedia: () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
    addEventListener(type: string, fn: (ev: unknown) => void) {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: (ev: unknown) => void) {
      winListeners.get(type)?.delete(fn);
    },
    dispatchEvent(ev: { type: string; [k: string]: unknown }) {
      const set = winListeners.get(ev.type);
      if (set) {
        set.forEach((fn) => fn(ev));
      }
      return true;
    },
  };

  return { doc, win };
}

describe('Water & Fluid Sound System — End-to-End', () => {
  const prevWindow = (globalThis as { window?: unknown }).window;
  const prevDocument = (globalThis as { document?: unknown }).document;
  const prevLocalStorage = (globalThis as { localStorage?: unknown }).localStorage;

  let storage: Storage;
  let audioMock: ReturnType<typeof installMockAudioContext>;
  let mockDom: ReturnType<typeof createMockDomWithAudio>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-15T10:00:00Z'));
    __resetSoundEngineForTests();
    storage = createMemoryStorage();
    audioMock = installMockAudioContext();
    mockDom = createMockDomWithAudio(audioMock);
    (globalThis as { localStorage?: unknown }).localStorage = storage;
    (globalThis as { document?: unknown }).document = mockDom.doc;
    (globalThis as { window?: unknown }).window = mockDom.win;
    resetTabSyncBridgeForTests();
    applySoundPref({ muted: false, volume: DEFAULT_SOUND_VOLUME });
  });

  afterEach(() => {
    __resetSoundEngineForTests();
    vi.useRealTimers();
    (globalThis as { window?: unknown }).window = prevWindow;
    (globalThis as { document?: unknown }).document = prevDocument;
    (globalThis as { localStorage?: unknown }).localStorage = prevLocalStorage;
  });

  it('registers atrium_user_sound_prefs in LOCAL_STORAGE_REGISTRY with preserveOnCacheReset', () => {
    const entry = LOCAL_STORAGE_REGISTRY.find((r) => r.key === USER_SOUND_PREFS_KEY);
    expect(entry).toBeDefined();
    expect(entry?.scope).toBe('ui_preference');
    expect(entry?.preserveOnCacheReset).toBe(true);
  });

  it('creates AudioContext lazily and plays all 5 Water & Fluid cues cleanly', () => {
    expect(audioMock.getCtorCalls()).toBe(0);

    expect(playActionSound()).toBe(true);
    expect(audioMock.getCtorCalls()).toBe(1);
    expect(audioMock.record.oscillators.length).toBe(1);
    expect(audioMock.record.noiseBuffers).toBe(1);

    vi.advanceTimersByTime(100);
    expect(playSelectionSound()).toBe(true);
    expect(audioMock.record.oscillators.length).toBe(2);

    vi.advanceTimersByTime(160);
    expect(playFeedbackSound('success')).toBe(true);
    expect(audioMock.record.oscillators.length).toBe(5);

    vi.advanceTimersByTime(160);
    expect(playFeedbackSound('error')).toBe(true);
    expect(audioMock.record.oscillators.length).toBe(7);

    vi.advanceTimersByTime(260);
    expect(playNotificationSound()).toBe(true);
    expect(audioMock.record.oscillators.length).toBe(10);
    expect(audioMock.getCtorCalls()).toBe(1);
  });

  it('enforces zero-node fast-path when muted, volume is 0, or tab is hidden', () => {
    applySoundPref({ muted: true, volume: 80 });
    expect(playActionSound()).toBe(false);
    expect(playSelectionSound()).toBe(false);
    expect(playFeedbackSound('success')).toBe(false);
    expect(playNotificationSound()).toBe(false);
    expect(audioMock.getCtorCalls()).toBe(0);

    applySoundPref({ muted: false, volume: 0 });
    expect(playActionSound()).toBe(false);
    expect(audioMock.getCtorCalls()).toBe(0);

    applySoundPref({ muted: false, volume: 65 });
    mockDom.doc.hidden = true;
    expect(playActionSound()).toBe(false);
    expect(audioMock.getCtorCalls()).toBe(0);

    mockDom.doc.hidden = false;
    expect(previewSoundLevel(90)).toBe(true);
    expect(audioMock.getCtorCalls()).toBe(1);
    expect(audioMock.record.lastGain).toBeCloseTo(0.9, 2);
  });

  it('resumes suspended AudioContext and gates rapid-fire channel spam via cooldowns & voice cap', () => {
    const suspendedAudio = installMockAudioContext({ initialState: 'suspended' });
    const suspendedDom = createMockDomWithAudio(suspendedAudio);
    (globalThis as { document?: unknown }).document = suspendedDom.doc;
    (globalThis as { window?: unknown }).window = suspendedDom.win;

    expect(playSelectionSound()).toBe(true);
    expect(suspendedAudio.record.resumedCount).toBe(1);
    // Immediate repeat inside 55ms selection cooldown is suppressed
    expect(playSelectionSound()).toBe(false);
    vi.advanceTimersByTime(60);
    expect(playSelectionSound()).toBe(true);

    // Exhaust MAX_ACTIVE_VOICES = 8 (1 active selection voice + 7 notification voices = 8)
    for (let i = 0; i < 7; i += 1) {
      expect(playSoundCue('notif_stream_chime', { bypassCooldown: true })).toBe(true);
    }
    expect(playSoundCue('notif_stream_chime', { bypassCooldown: true })).toBe(false);

    vi.advanceTimersByTime(500);
    expect(playSoundCue('notif_stream_chime', { bypassCooldown: true })).toBe(true);
  });

  it('classifies interactive elements accurately across buttons, tabs, lists, and opt-outs', () => {
    const btn = new FakeEl({ tagName: 'button' });
    expect(classifySoundInteraction(btn)).toBe('action');

    const iconInBtn = new FakeEl({ tagName: 'svg', parentElement: btn });
    expect(classifySoundInteraction(iconInBtn)).toBe('action');

    const tab = new FakeEl({ tagName: 'button', attrs: { role: 'tab' } });
    expect(classifySoundInteraction(tab)).toBe('select');

    const switchBtn = new FakeEl({ tagName: 'button', attrs: { role: 'switch' } });
    expect(classifySoundInteraction(switchBtn)).toBe('select');

    const menuOpt = new FakeEl({ tagName: 'button', attrs: { 'data-atr-item': '' } });
    expect(classifySoundInteraction(menuOpt)).toBe('select');

    const checkbox = new FakeEl({ tagName: 'input', attrs: { type: 'checkbox' } });
    expect(classifySoundInteraction(checkbox)).toBe('select');

    const textInput = new FakeEl({ tagName: 'input', attrs: { type: 'text' } });
    expect(classifySoundInteraction(textInput)).toBeNull();

    const clickableRow = new FakeEl({
      tagName: 'div',
      attrs: { role: 'listitem', 'data-id': 'mem-12' },
    });
    expect(classifySoundInteraction(clickableRow)).toBe('select');

    const innerDeleteBtn = new FakeEl({
      tagName: 'button',
      parentElement: clickableRow,
    });
    expect(classifySoundInteraction(innerDeleteBtn)).toBe('action');

    const staticRow = new FakeEl({ tagName: 'tr' });
    expect(classifySoundInteraction(staticRow)).toBeNull();

    const disabledBtn = new FakeEl({ tagName: 'button', attrs: { disabled: '' } });
    expect(classifySoundInteraction(disabledBtn)).toBeNull();

    const mutedControl = new FakeEl({
      tagName: 'button',
      attrs: { 'data-sound': 'none' },
    });
    expect(classifySoundInteraction(mutedControl)).toBeNull();
  });

  it('installSoundDelegation handles click, change, and non-native keydown without duplicate native fires', () => {
    const cleanup = installSoundDelegation();

    const btn = new FakeEl({ tagName: 'button' });
    mockDom.doc.dispatchEvent({ type: 'click', target: btn });
    expect(audioMock.record.oscillators.length).toBe(1);

    // Native button Enter keydown should NOT double-fire (handled by native click)
    vi.advanceTimersByTime(100);
    mockDom.doc.dispatchEvent({ type: 'keydown', key: 'Enter', repeat: false, target: btn });
    expect(audioMock.record.oscillators.length).toBe(1);

    // Custom role="option" keyboard activation DOES fire selection sound
    const customOption = new FakeEl({ tagName: 'div', attrs: { role: 'option' } });
    mockDom.doc.dispatchEvent({ type: 'keydown', key: 'Enter', repeat: false, target: customOption });
    expect(audioMock.record.oscillators.length).toBe(2);

    // Select change event fires selection sound
    vi.advanceTimersByTime(100);
    const selectEl = new FakeEl({ tagName: 'select' });
    mockDom.doc.dispatchEvent({ type: 'change', target: selectEl });
    expect(audioMock.record.oscillators.length).toBe(3);

    cleanup();
    vi.advanceTimersByTime(100);
    mockDom.doc.dispatchEvent({ type: 'click', target: btn });
    expect(audioMock.record.oscillators.length).toBe(3);
  });

  it('persists per-user and per-staff sound preferences, syncs tabs, and drives toast/notification cues', () => {
    const syncTopics: string[] = [];
    const unsub = subscribeTabSyncEvents((ev) => {
      syncTopics.push(ev.topic);
    });

    setSoundVolumeAction(42, { syncCloud: false });
    setSoundMutedAction(true, { syncCloud: false });

    expect(getGlobalState().soundMuted).toBe(true);
    expect(getGlobalState().soundVolume).toBe(42);
    expect(getAppliedSoundPref()).toEqual({ muted: true, volume: 42 });

    // Cross-tab storage event on sound prefs emits 'sound_updated'
    mockDom.win.dispatchEvent({ type: 'storage', key: USER_SOUND_PREFS_KEY });
    expect(syncTopics).toContain('sound_updated');

    // Toast while muted triggers 0 oscillators
    showToastAction({
      type: 'success',
      title: 'Saved',
      message: 'Member updated',
    });
    expect(audioMock.record.oscillators.length).toBe(0);

    // Unmute -> success toast plays Dew Bloom (3 osc), error/warning toast plays Ebb Ripple (2 osc),
    // WITHOUT double-firing Stream Cascade (notif_stream_chime)
    setSoundMutedAction(false, { syncCloud: false });
    showToastAction({
      type: 'success',
      title: 'Saved',
      message: 'Invoice confirmed',
    });
    expect(audioMock.record.oscillators.length).toBe(3);

    vi.advanceTimersByTime(200);
    showToastAction({
      type: 'warning',
      title: 'Attention',
      message: 'Low stock threshold',
    });
    expect(audioMock.record.oscillators.length).toBe(5);

    // Standalone unread notification plays Stream Cascade (3 osc)
    vi.advanceTimersByTime(300);
    addNotification({
      title: 'New Check-In',
      message: 'Karim arrived at Desk 1',
      type: 'info',
      category: 'activity',
    });
    expect(audioMock.record.oscillators.length).toBe(8);

    // Pre-read notification remains silent
    vi.advanceTimersByTime(300);
    addNotification({
      title: 'Archived Notice',
      message: 'Already acknowledged',
      type: 'info',
      category: 'system',
      read: true,
    });
    expect(audioMock.record.oscillators.length).toBe(8);

    // Acting staff session gets isolated override
    setActingStaffSessionAction({
      staffId: 'staff_cashier_1',
      staffName: 'Nadia',
      role: 'Cashier',
      roleRank: 3,
      businessId: getGlobalState().currentBusinessId,
      branchId: getGlobalState().currentBranchId,
      token: 'tok_sound_test',
      issuedAt: Date.now(),
      expiresAt: Date.now() + 60000,
      lastActivityAt: Date.now(),
    });
    setSoundMutedAction(true, { syncCloud: false });
    setSoundVolumeAction(20, { syncCloud: false });

    const staffStored = readUserSoundPref({ staffId: 'staff_cashier_1' });
    expect(staffStored?.muted).toBe(true);
    expect(staffStored?.volume).toBe(20);

    clearActingStaffSessionAction();
    expect(getGlobalState().soundMuted).toBe(false);
    expect(getGlobalState().soundVolume).toBe(42);
    expect(typeof atriumActions.setSoundMuted).toBe('function');
    expect(typeof atriumActions.setSoundVolume).toBe('function');

    // Cloud resolution prefers newer cloud timestamp for owner without staff override
    writeUserSoundPref({ muted: false, volume: 60, updatedAt: 1000 }, { userId: 'usr_1' });
    expect(
      resolveEffectiveSoundPref({
        userId: 'usr_1',
        cloudMuted: true,
        cloudVolume: 30,
        cloudUpdatedAt: 2000,
      })
    ).toEqual({ muted: true, volume: 30 });

    unsub();
  });

  it('renders SettingsScreen sound controls cleanly across EN, FR, and AR', () => {
    setSoundMutedAction(false, { syncCloud: false });
    setSoundVolumeAction(75, { syncCloud: false });

    atriumActions.setLanguage('en');
    const enHtml = renderToStaticMarkup(<SettingsScreen preferencesOnly onOpenVoucherModal={() => {}} />);
    expect(enHtml).toContain('settings-sound-card');
    expect(enHtml).toContain('Sound &amp; Audio Feedback');
    expect(enHtml).toContain('settings-sound-mute-toggle');
    expect(enHtml).toContain('settings-sound-volume-slider');
    expect(enHtml).toContain('75%');

    atriumActions.setLanguage('fr');
    const frHtml = renderToStaticMarkup(<SettingsScreen preferencesOnly onOpenVoucherModal={() => {}} />);
    expect(frHtml).toContain('Sons et retours audio');
    expect(frHtml).toContain('Volume sonore');

    atriumActions.setLanguage('ar');
    const arHtml = renderToStaticMarkup(<SettingsScreen preferencesOnly onOpenVoucherModal={() => {}} />);
    expect(arHtml).toContain('الأصوات والتنبيهات الصوتية');
    expect(arHtml).toContain('مستوى الصوت');
  });

  it('confirms TopBar and filesystem have zero leftover Sound Lab demo artifacts and primitives adhere to sound contract', () => {
    const topBarHtml = renderToStaticMarkup(<TopBar onOpenVoucherModal={() => {}} />);
    expect(topBarHtml).not.toContain('Open Sound Lab demo');
    expect(topBarHtml).not.toContain('sound_demo');

    const root = path.resolve(__dirname, '../..');
    expect(fs.existsSync(path.join(root, 'components/screens/SoundDemoScreen.tsx'))).toBe(false);
    expect(fs.existsSync(path.join(root, 'utils/soundDemoEngine.ts'))).toBe(false);
    expect(fs.existsSync(path.join(root, 'atrium/__tests__/soundDemo.test.tsx'))).toBe(false);

    const sidebarSrc = fs.readFileSync(
      path.join(root, 'atrium/components/Shell/Sidebar.tsx'),
      'utf8'
    );
    expect(sidebarSrc).toContain('data-sound="select"');

    const toggleSrc = fs.readFileSync(
      path.join(root, 'atrium/components/Toggle/Toggle.tsx'),
      'utf8'
    );
    expect(toggleSrc).toContain('playSelectionSound');
    expect(toggleSrc).toContain('data-sound="select"');

    const segSrc = fs.readFileSync(
      path.join(root, 'components/ui/live/LiveSegmentedControl.tsx'),
      'utf8'
    );
    expect(segSrc).toContain('playSelectionSound');

    const beadSrc = fs.readFileSync(path.join(root, 'components/ui/live/BeadTabs.tsx'), 'utf8');
    expect(beadSrc).toContain('playSelectionSound');

    const binderSrc = fs.readFileSync(
      path.join(root, 'components/ui/live/BinderTabs.tsx'),
      'utf8'
    );
    expect(binderSrc).toContain('playSelectionSound');

    const appSrc = fs.readFileSync(path.join(root, 'App.tsx'), 'utf8');
    expect(appSrc).toContain('installSoundDelegation');
    expect(appSrc).not.toContain('SoundDemoScreen');
  });
});
});
