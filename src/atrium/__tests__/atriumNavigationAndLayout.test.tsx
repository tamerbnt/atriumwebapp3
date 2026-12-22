import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, afterEach, describe, expect, it, vi, beforeAll } from 'vitest';
import { setPhase2_5EnabledForTests } from '../../config/featureFlags';
import { atriumActions, getGlobalState, loginWithPinAction, setLanguageAction, switchBusinessAction, useAtriumStore, logoutAction, setFocusModeAction, setTopBarCollapsedAction, toggleFocusModeAction, setListPodExpandedAction, toggleListPodExpandedAction, useAtriumSelector, setScreenAction, setThemeAction, setPaletteAction, setActivePmRoleAction, startTimerAction, pauseTimerAction, resumeTimerAction, stopTimerAction, resetTimerAction, getTimerState, subscribeAtriumStore, subscribeTimerState, useTimerSelector, flushAtriumPersist, showToast, openFastSwitchAction, closeFastSwitchAction, openOnboardingAction, closeOnboardingAction } from '../../services/store';
import { Sidebar } from '../../components/layout/Sidebar';
import { TopBar } from '../../components/layout/TopBar';
import fs from 'node:fs';
import path from 'node:path';
import { AppShell } from '../components/Shell/AppShell';
import en from '../../utils/locales/en.json';
import fr from '../../utils/locales/fr.json';
import ar from '../../utils/locales/ar.json';
import { ScreenHeaderBar, ScreenKpiBanner, ScreenPod, ScreenCollectionToolbar, ScreenFocusProvider, ListAdvancedMenuButton, printPodElement } from '../../components/ui/kinetic';
import { PodFlipGlideBody, UpperPodRevealBody, UpperGhostExitBody, buildCollapseGhostClone } from '../../components/ui/kinetic/podFocusMotion';
import { configureMotion, __resetMotionEnvForTests } from '../motion/env';
import { MembershipHomeView, AppointmentHomeView, PosHomeView, EducationHomeView } from '../../components/screens/home/CoreServiceHomeViews';
import { ProjectHomeView, VenueHomeView, FreelanceHomeView, TradingHomeView } from '../../components/screens/home/CoreBusinessHomeViews';
import { MedicalHomeView, AutoGarageHomeView, RealEstateHomeView, ManufacturingHomeView } from '../../components/screens/home/ClinicalWorkshopHomeViews';
import { LegalHomeView, LogisticsHomeView, ContractorHomeView, AgricultureHomeView } from '../../components/screens/home/FieldAdvisoryHomeViews';
import { SkeletonHomeView } from '../../components/ui/skeleton/StructuralSkeletons';
import { clearOfflineQueue, clearQuarantinedMutations } from '../../lib/supabase/offlineQueue';
import type { SettingsTabId, BusinessCategory, MedicalPatient, Product } from '../../types/index';
import { SETTINGS_SEARCH_ENTRIES, searchSettingsEntries } from '../../components/screens/settings/settingsSearchIndex';
import { SettingsAccordionRow } from '../../components/screens/settings/SettingsAccordionRow';
import { SettingsScreen } from '../../components/screens/SettingsScreen';
import { setLocalStorageItem } from '../../config/localStorageRegistry';
import { bumpSearchStorageRevision, clearEnterpriseSearchCache, ensureEnterpriseSearchIndex, getSearchCacheDebugInfo, recordRecentSearchSelection, runEnterpriseSearch } from '../../utils/search/enterpriseSearchEngine';
import { boundedDamerauLevenshtein, findHighlightRanges, normalizeCompactCode, normalizeSearchText, sanitizeLegacyMetadataText } from '../../utils/search/searchNormalizer';
import { expandSearchTokens } from '../../utils/search/searchDictionaries';
import { Seek } from '../../components/ui/Seek';
import { HighlightText } from '../../components/layout/SearchResultPrimitives';
import { resetUndoEngineForTests, undoLatestForBranch, redoLatestForBranch, configureUndoToastBridge } from '../../services/undoEngine';

// --- Source: sidebar1b.test.tsx ---
describe("sidebar1b.test.tsx", () => {
function getStoreActions() {
  let storeActions: ReturnType<typeof useAtriumStore> | null = null;
  const Probe: React.FC = () => {
    storeActions = useAtriumStore();
    return null;
  };
  renderToStaticMarkup(<Probe />);
  return storeActions!;
}

describe('Sidebar 1B Layout, Contextual Groups, Live Badges & Bottom Switcher', () => {
  beforeEach(() => {
    setPhase2_5EnabledForTests(true);
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
    atriumActions.resetAllData();
    loginWithPinAction('1234');
    setLanguageAction('fr');
  });

  afterEach(() => {
    setPhase2_5EnabledForTests(null);
  });

  it('renders Club 1B groups, exact item order, header collapse glyph, live badge, and bottom client switcher', () => {
    const actions = getStoreActions();
    const gymBiz = getGlobalState().businesses.find((b) => b.category === 'membership_session');
    expect(gymBiz).toBeTruthy();
    if (gymBiz) switchBusinessAction(gymBiz.id);
    actions.setActiveMembershipRole('owner');

    const html = renderToStaticMarkup(<Sidebar open onOpenChange={() => {}} />);

    // Brand wordmark + original edge expand/collapse chevron button
    expect(html).toContain('ATRIUM');
    expect(html).toContain('aria-label="Collapse sidebar"');
    expect(html).toContain('lucide-chevron-right');

    // Exact 4 groups in 1B order
    const idxPrincipal = html.indexOf('PRINCIPAL');
    const idxClub = html.indexOf('>CLUB<');
    const idxGestion = html.indexOf('GESTION');
    const idxSysteme = html.indexOf('SYSTÈME');
    expect(idxPrincipal).toBeGreaterThan(-1);
    expect(idxClub).toBeGreaterThan(idxPrincipal);
    expect(idxGestion).toBeGreaterThan(idxClub);
    expect(idxSysteme).toBeGreaterThan(idxGestion);

    // Exact Club item order
    const orderedLabels = [
      'Accueil',
      'Analytique',
      'Adhérents',
      'Boutique',
      'Équipe',
      'Historique',
      'Tâches',
      'Site Web',
      'Espace Groupe',
      'Paramètres',
    ];
    let prevPos = -1;
    for (const label of orderedLabels) {
      const pos = html.indexOf(label);
      expect(pos).toBeGreaterThan(prevPos);
      prevPos = pos;
    }

    // Live tasks count renders inside badge
    expect(html).toContain('>2</span>');

    // Client logo + branch switcher is in the bottom sidebar footer with aligned brand tile & dropdown chevron
    expect(html).toContain('Atrium 1 Performance Facility');
    expect(html).toContain('Changer de commerce ou succursale');
    expect(html).toContain('data-sb-footer-tile');
    expect(html).toContain('data-atr-chev');
    expect(html).not.toContain('!rounded-full');

    // TopBar no longer renders the business/branch switcher
    const topBarHtml = renderToStaticMarkup(<TopBar onOpenVoucherModal={() => {}} />);
    expect(topBarHtml).not.toContain('Changer de commerce ou succursale');
    expect(topBarHtml).not.toContain('Switch business or branch');
  });

  it('adapts compact staff navigation to 2 clean contextual groups without empty sections', () => {
    const actions = getStoreActions();
    const gymBiz = getGlobalState().businesses.find((b) => b.category === 'membership_session');
    if (gymBiz) switchBusinessAction(gymBiz.id);
    actions.setActiveMembershipRole('staff');

    const html = renderToStaticMarkup(<Sidebar open onOpenChange={() => {}} />);
    expect(html).toContain('PRINCIPAL');
    expect(html).toContain('>CLUB<');
    expect(html).not.toContain('SYSTÈME');
  });

  it('keeps desktop Arabic RTL sidebar on-screen without unscoped rtl:translate-x-full overriding lg:translate-x-0', () => {
    setLanguageAction('ar');
    const html = renderToStaticMarkup(<Sidebar open={false} onOpenChange={() => {}} />);

    expect(html).toContain('lg:translate-x-0');
    expect(html).toContain('lg:rtl:translate-x-0');
    expect(html).toContain('max-lg:rtl:translate-x-full');
    expect(html).not.toMatch(/(?:^|[\s"])rtl:translate-x-full/);
  });
});
});
// --- Source: focusMode.test.tsx ---
describe("focusMode.test.tsx", () => {
describe('Focus Mode State, Shell Contract & Localization', () => {
  beforeEach(() => {
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
    atriumActions.resetAllData();
    loginWithPinAction('1234');
  });

  it('defaults isFocusMode to false, toggles cleanly, stays independent from isTopBarCollapsed, and resets on logout', () => {
    expect(getGlobalState().isFocusMode).toBe(false);
    expect(getGlobalState().isTopBarCollapsed).toBe(false);

    // Turning on TopBar-only collapse leaves Focus Mode off
    setTopBarCollapsedAction(true);
    expect(getGlobalState().isTopBarCollapsed).toBe(true);
    expect(getGlobalState().isFocusMode).toBe(false);

    // Entering and exiting Focus Mode preserves TopBar collapse preference
    toggleFocusModeAction();
    expect(getGlobalState().isFocusMode).toBe(true);
    expect(getGlobalState().isTopBarCollapsed).toBe(true);

    setFocusModeAction(false);
    expect(getGlobalState().isFocusMode).toBe(false);
    expect(getGlobalState().isTopBarCollapsed).toBe(true);

    // Logout always clears Focus Mode so next sign-in lands with full navigation
    setFocusModeAction(true);
    expect(getGlobalState().isFocusMode).toBe(true);
    logoutAction();
    expect(getGlobalState().isAuthenticated).toBe(false);
    expect(getGlobalState().isFocusMode).toBe(false);
  });

  it('renders AppShell with data-focus, data-bar=hidden, and aria-hidden chrome when focusMode=true', () => {
    const html = renderToStaticMarkup(
      <AppShell
        focusMode
        barHidden={false}
        sidebar={<nav>Nav</nav>}
        topbar={<header>Bar</header>}
      >
        <div>Workspace Content</div>
      </AppShell>,
    );

    expect(html).toContain('data-focus="true"');
    expect(html).toContain('data-bar="hidden"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('Workspace Content');
  });

  it('collapses sidebar column, column-gap, topbar row, and mainFrame margin cleanly in AppShell.module.css', () => {
    const css = fs.readFileSync(
      path.resolve(process.cwd(), 'src/atrium/components/Shell/AppShell.module.css'),
      'utf8',
    );
    expect(css).toContain(".root[data-focus='true']");
    expect(css).toContain('grid-template-columns: 0px minmax(0, 1fr);');
    expect(css).toContain('column-gap: 0;');
    expect(css).toContain(".root[data-focus='true'][data-settled] .side");
    expect(css).toContain(".root[data-focus='true'][data-settled] .bar");
    expect(css).toContain(".root[data-focus='true'] .mainFrame");
  });

  it('collapses sidebar column below 1024px without horizontal card shift in BarBody Focus Mode', async () => {
    const css = fs.readFileSync(
      path.resolve(process.cwd(), 'src/atrium/components/Shell/AppShell.module.css'),
      'utf8',
    );
    expect(css).toMatch(
      /@media\s*\(max-width:\s*1023px\)\s*\{\s*\.root\s*\{[^}]*grid-template-columns:\s*0px\s+minmax\(0,\s*1fr\);[^}]*column-gap:\s*0;/,
    );

    const shellSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/atrium/components/Shell/AppShell.tsx'),
      'utf8',
    );
    expect(shellSrc).toContain("window.matchMedia('(max-width: 1023px)').matches");
    expect(shellSrc).toContain('b.W = 0');

    const { BarBody } = await import('../components/Shell/shellBodies');
    const makeEl = () =>
      ({
        style: { transform: '', opacity: '' },
        setAttribute: () => {},
        removeAttribute: () => {},
        isConnected: true,
      }) as unknown as HTMLElement;

    const barEl = makeEl();
    const mainEl = makeEl();
    const rootEl = makeEl();
    const sideEl = makeEl();
    const body = new BarBody(barEl, mainEl, rootEl, false, false, sideEl);
    body.H = 72;
    body.W = 0;

    // Entering Focus Mode at <1024px collapses topbar vertically without shifting mainFrame horizontally
    body.setShellState(true, true);
    body.render();
    expect(mainEl.style.transform).toBe('translate3d(0,72px,0)');
    expect(sideEl.style.transform).toBe('translate3d(0px,0,0)');
    body.dispose();
  });

  it('keeps sidebar z-index above document-body edge-nav FABs and suppresses occluded edge buttons during sidebar overlay', () => {
    const css = fs.readFileSync(
      path.resolve(process.cwd(), 'src/atrium/components/Shell/AppShell.module.css'),
      'utf8',
    );
    const rootRule = css.match(/\.root\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(rootRule).not.toMatch(/\bcontain:\s*[^;]*\blayout\b/);
    expect(css).toMatch(/\.side\s*\{[^}]*z-index:\s*45;/);

    const indexCss = fs.readFileSync(
      path.resolve(process.cwd(), 'src/index.css'),
      'utf8',
    );
    const hostRule = indexCss.match(/#atr-edge-nav-host\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(hostRule).toBeTruthy();
    expect(hostRule).not.toMatch(/\bposition:\s*(?:fixed|sticky)\b/);
    expect(css).toMatch(/\.content\s*\{[^}]*z-index:\s*1;/);

    const edgeNavSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/utils/horizontalEdgeNav.ts'),
      'utf8',
    );
    expect(edgeNavSrc).toContain('computeSidebarOverlayRect');
    expect(edgeNavSrc).toContain('isRectOccludedByOverlay');
  });

  it('prevents overscroll from hijacking sidebar pills and resyncs both pills on fullscreen/resize', () => {
    const atriumSidebarSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/atrium/components/Shell/Sidebar.tsx'),
      'utf8',
    );
    expect(atriumSidebarSrc).toContain('data-no-rubber-band="true"');
    expect(atriumSidebarSrc).toContain('ab.syncLayout(activeIdxRef.current)');
    expect(atriumSidebarSrc).toContain('hb.syncHover');
    expect(atriumSidebarSrc).toContain("addEventListener('fullscreenchange'");

    const overscrollSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/common/AppleOverscrollProvider.tsx'),
      'utf8',
    );
    expect(overscrollSrc).toContain("child.getAttribute('aria-hidden') === 'true'");
    expect(overscrollSrc).toContain("addEventListener('wheel'");
    expect(overscrollSrc).toContain('MAX_WHEEL_RAW_DELTA');
    expect(overscrollSrc).toContain('inInertia');
    expect(overscrollSrc).toContain('handleWindowBlur');

    const topBarSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/layout/TopBar.tsx'),
      'utf8',
    );
    expect(topBarSrc).toContain('[data-atr-popover-open="true"][role="menu"]');
  });

  it('bounces smoothly on mouse wheel and releases cleanly during touchpad inertial tails without getting stuck', async () => {
    const { attachAppleOverscrollListeners } = await import(
      '../../components/common/AppleOverscrollProvider'
    );

    const prevWindow = (globalThis as { window?: unknown }).window;
    const prevDocument = (globalThis as { document?: unknown }).document;
    const prevRaf = globalThis.requestAnimationFrame;
    const prevCancelRaf = globalThis.cancelAnimationFrame;

    class MockNode {
      scrollTop = 0;
      scrollLeft = 0;
      scrollHeight = 1200;
      clientHeight = 600;
      scrollWidth = 800;
      clientWidth = 800;
      parentElement: MockNode | null = null;
      firstElementChild: MockNode | null = null;
      nextElementSibling: MockNode | null = null;
      classList = { contains: () => false };
      style: { transform: string; willChange: string } = { transform: '', willChange: '' };
      attrs: Record<string, string> = {};
      hasAttribute(k: string) {
        return k in this.attrs;
      }
      getAttribute(k: string) {
        return this.attrs[k] ?? null;
      }
      closest(sel: string) {
        let cur: MockNode | null = this;
        const attr = sel.replace(/^\[|\]$/g, '');
        while (cur) {
          if (cur.hasAttribute(attr)) return cur;
          cur = cur.parentElement;
        }
        return null;
      }
      querySelector() {
        return null;
      }
    }

    const listeners = new Map<string, Set<(e: unknown) => void>>();
    const docListeners = new Map<string, Set<(e: unknown) => void>>();
    const docEl = new MockNode();
    const bodyEl = new MockNode();
    docEl.parentElement = null;
    bodyEl.parentElement = docEl;

    const container = new MockNode();
    container.parentElement = bodyEl;
    const contentChild = new MockNode();
    contentChild.parentElement = container;
    container.firstElementChild = contentChild;

    const fakeWindow = {
      innerWidth: 1200,
      innerHeight: 800,
      addEventListener: (t: string, fn: (e: unknown) => void) => {
        if (!listeners.has(t)) listeners.set(t, new Set());
        listeners.get(t)!.add(fn);
      },
      removeEventListener: (t: string, fn: (e: unknown) => void) => {
        listeners.get(t)?.delete(fn);
      },
      getComputedStyle: (el: MockNode) =>
        el === container
          ? { overflowY: 'auto', overflowX: 'hidden', overscrollBehaviorY: 'auto', overscrollBehaviorX: 'auto', position: 'relative' }
          : { overflowY: 'visible', overflowX: 'visible', overscrollBehaviorY: 'auto', overscrollBehaviorX: 'auto', position: 'static' },
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
      matchMedia: () => ({ matches: false }),
    };
    const fakeDocument = {
      hidden: false,
      documentElement: docEl,
      body: bodyEl,
      addEventListener: (t: string, fn: (e: unknown) => void) => {
        if (!docListeners.has(t)) docListeners.set(t, new Set());
        docListeners.get(t)!.add(fn);
      },
      removeEventListener: (t: string, fn: (e: unknown) => void) => {
        docListeners.get(t)?.delete(fn);
      },
    };

    const emitWheel = (deltaY: number, deltaX = 0, deltaMode = 0) => {
      const evt = { target: contentChild, deltaY, deltaX, deltaMode };
      listeners.get('wheel')?.forEach((fn) => fn(evt));
    };

    (globalThis as { window: unknown }).window = fakeWindow;
    (globalThis as { document: unknown }).document = fakeDocument;
    globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) =>
      setTimeout(() => cb(performance.now()), 8) as unknown as number) as typeof requestAnimationFrame;
    globalThis.cancelAnimationFrame = ((id: number) =>
      clearTimeout(id as unknown as ReturnType<typeof setTimeout>)) as typeof cancelAnimationFrame;

    let detach = () => {};
    try {
      detach = attachAppleOverscrollListeners();

      const waitUntilSettled = async (timeoutMs = 850) => {
        const start = Date.now();
        while (Date.now() - start < timeoutMs) {
          if (contentChild.style.transform === '') return;
          await new Promise((r) => setTimeout(r, 25));
        }
      };

      // 1. Mouse wheel notch at top edge triggers bounce and springs back cleanly to ''
      emitWheel(-120, 0, 0);
      await new Promise((r) => setTimeout(r, 24));
      expect(contentChild.style.transform).toContain('translate3d(0px,');
      await waitUntilSettled();
      expect(contentChild.style.transform).toBe('');

      // 2. Touchpad swipe + long decaying inertial tail bounces and still springs back while tail ticks continue
      const tail = [-64, -52, -32, -20, -12, -7, -4, -2, -1, -0.5];
      let sawBounce = false;
      for (let i = 0; i < tail.length; i++) {
        emitWheel(tail[i], 0, 0);
        await new Promise((r) => setTimeout(r, 16));
        if (contentChild.style.transform.includes('translate3d(0px,')) {
          sawBounce = true;
        }
      }
      expect(sawBounce).toBe(true);
      await waitUntilSettled();
      expect(contentChild.style.transform).toBe('');

      // 3. Reversing scroll direction away from edge clears displacement immediately
      emitWheel(-120, 0, 0);
      await new Promise((r) => setTimeout(r, 20));
      expect(contentChild.style.transform).toContain('translate3d(0px,');
      emitWheel(40, 0, 0);
      await waitUntilSettled();
      expect(contentChild.style.transform).toBe('');
    } finally {
      detach();
      (globalThis as { window: unknown }).window = prevWindow;
      (globalThis as { document: unknown }).document = prevDocument;
      globalThis.requestAnimationFrame = prevRaf;
      globalThis.cancelAnimationFrame = prevCancelRaf;
    }
  });

  it('provides localized Focus Mode labels in EN, FR, and AR', () => {
    for (const dict of [en, fr, ar]) {
      expect(dict.focus_mode_label).toBeTruthy();
      expect(dict.focus_mode_desc).toBeTruthy();
      expect(dict.focus_mode_active_desc).toBeTruthy();
      expect(dict.focus_mode_exit).toBeTruthy();
      expect(dict.focus_mode_settings_desc).toBeTruthy();
    }
  });
});
});
// --- Source: listPodFocus.test.tsx ---
describe("listPodFocus.test.tsx", () => {
(globalThis as any).requestAnimationFrame = () => 1;
(globalThis as any).cancelAnimationFrame = () => {};









interface MockNode {
  attrs: Record<string, string>;
  style: Record<string, any>;
  isConnected: boolean;
  childrenList: MockNode[];
  setAttribute: (k: string, v: string) => void;
  getAttribute: (k: string) => string | null;
  removeAttribute: (k: string) => void;
  hasAttribute: (k: string) => boolean;
  querySelectorAll: (selector: string) => MockNode[];
  cloneNode: (deep?: boolean) => MockNode;
  remove: () => void;
}

function createMockNode(initialAttrs: Record<string, string> = {}, childrenList: MockNode[] = []): MockNode {
  const attrs: Record<string, string> = { ...initialAttrs };
  const props: Record<string, string> = {};
  const style: Record<string, any> = {
    setProperty: (k: string, v: string) => {
      props[k] = v;
    },
    getPropertyValue: (k: string) => props[k] || '',
    transform: '',
    opacity: '',
    willChange: '',
    position: '',
    zIndex: '',
    left: '',
    top: '',
    width: '',
    height: '',
    margin: '',
    pointerEvents: '',
  };

  const node: MockNode = {
    attrs,
    style,
    isConnected: true,
    childrenList,
    setAttribute: (k: string, v: string) => {
      attrs[k] = v;
    },
    getAttribute: (k: string) => (k in attrs ? attrs[k] : null),
    removeAttribute: (k: string) => {
      delete attrs[k];
    },
    hasAttribute: (k: string) => k in attrs,
    querySelectorAll: () => {
      const flat: MockNode[] = [];
      const walk = (list: MockNode[]) => {
        for (const c of list) {
          flat.push(c);
          if (c.childrenList.length > 0) walk(c.childrenList);
        }
      };
      walk(node.childrenList);
      return flat;
    },
    cloneNode: (deep?: boolean) => {
      const clonedChildren = deep ? node.childrenList.map((c) => c.cloneNode(true)) : [];
      return createMockNode({ ...attrs }, clonedChildren);
    },
    remove: () => {
      node.isConnected = false;
    },
  };

  return node;
}

function installMockStorage() {
  const map = new Map<string, string>();
  const storage = {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => {
      map.set(k, String(v));
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => {
      map.clear();
    },
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    get length() {
      return map.size;
    },
  };
  (globalThis as any).localStorage = storage;
  return storage;
}

describe('List Pod Focus Expansion & Advanced Menu', () => {
  const prevWindow = (globalThis as any).window;
  const prevDocument = (globalThis as any).document;
  const prevLocalStorage = (globalThis as any).localStorage;
  let mockStorage: ReturnType<typeof installMockStorage>;

  beforeEach(() => {
    __resetMotionEnvForTests();
    mockStorage = installMockStorage();
    setListPodExpandedAction(false);
  });

  afterEach(() => {
    setListPodExpandedAction(false);
    __resetMotionEnvForTests();
    (globalThis as any).window = prevWindow;
    (globalThis as any).document = prevDocument;
    (globalThis as any).localStorage = prevLocalStorage;
  });

  it('persists isListPodExpanded globally in store and localStorage', () => {
    let val = true;
    const Probe: React.FC = () => {
      val = useAtriumSelector((s) => s.isListPodExpanded);
      return null;
    };

    renderToStaticMarkup(<Probe />);
    expect(val).toBe(false);

    toggleListPodExpandedAction();
    renderToStaticMarkup(<Probe />);
    expect(val).toBe(true);
    expect(mockStorage.getItem('atrium_list_pod_expanded')).toBe('true');

    setListPodExpandedAction(false);
    renderToStaticMarkup(<Probe />);
    expect(val).toBe(false);
    expect(mockStorage.getItem('atrium_list_pod_expanded')).toBe('false');
  });

  it('renders three-dot button next to Export, collapses KPI banner when expanded, and preserves ScreenHeaderBar', () => {
    const TestScreen: React.FC = () => (
      <div data-list-pod-root="true">
        <ScreenFocusProvider eligible={true}>
          <div className="space-y-6">
            <ScreenHeaderBar title="Adhérents" icon={<span />} />
            <ScreenKpiBanner
              heading="KPI Banner Heading"
              language="fr"
              primaryCard={{ label: 'Actifs', badgeText: 'actif', count: 12 }}
              secondaryCard={{ label: 'Expirés', badgeText: 'expirés', count: 3 }}
              darkCard={{
                label: 'Total',
                badgeCount: 15,
                valueCount: 15,
                caption: 'Club principal',
              }}
            />
            <ScreenPod>
              <ScreenCollectionToolbar
                title="Répertoire"
                language="fr"
                searchQuery="Amine"
                onSearchChange={() => {}}
                statusOptions={[
                  { value: 'all', label: 'Tous' },
                  { value: 'active', label: 'Actifs' },
                ]}
                statusValue="active"
                onStatusChange={() => {}}
                viewMode="list"
                onViewModeChange={() => {}}
                onExport={() => {}}
                onResetAllFilters={() => {}}
              />
              <div>Rows content</div>
            </ScreenPod>
          </div>
        </ScreenFocusProvider>
      </div>
    );

    const normalHtml = renderToStaticMarkup(<TestScreen />);
    expect(normalHtml).toContain('Adhérents');
    expect(normalHtml).toContain('KPI Banner Heading');
    expect(normalHtml).toContain('aria-label="Options avancées de la liste"');
    expect(normalHtml).not.toContain('aria-label="Taille des lignes"');
    expect(normalHtml).not.toContain('aria-label="Lignes compactes"');
    expect(normalHtml).not.toContain('aria-label="Lignes standard"');
    expect(normalHtml).not.toContain('aria-label="Lignes confortables"');
    expect(normalHtml).toContain('Exporter');
    expect(normalHtml).not.toContain('data-list-pod-active="true"');

    // Expand globally
    setListPodExpandedAction(true);
    const expandedHtml = renderToStaticMarkup(<TestScreen />);
    expect(expandedHtml).toContain('Adhérents');
    expect(expandedHtml).not.toContain('KPI Banner Heading');
    expect(expandedHtml).toContain('data-list-pod-active="true"');
    expect(expandedHtml).toContain('flex-1 min-h-0 flex flex-col');
    expect(expandedHtml).toContain('aria-label="Options avancées de la liste"');

    // Grid view also renders without an inline row-size segmented control
    const gridHtml = renderToStaticMarkup(
      <ScreenFocusProvider eligible={true}>
        <ScreenPod>
          <ScreenCollectionToolbar
            title="Répertoire"
            language="en"
            searchQuery=""
            onSearchChange={() => {}}
            viewMode="grid"
            onViewModeChange={() => {}}
          />
        </ScreenPod>
      </ScreenFocusProvider>
    );
    expect(gridHtml).not.toContain('aria-label="Row size"');
    expect(gridHtml).toContain('aria-label="Advanced list options"');
  });

  it('never renders three-dot menu or collapses pods when eligible={false} (Home / Dashboard / Settings) even if nested eligible={true}', () => {
    setListPodExpandedAction(true);

    const DashboardOrHome: React.FC = () => (
      <ScreenFocusProvider eligible={false}>
        <ScreenFocusProvider eligible={true}>
          <div>
            <ScreenHeaderBar title="Tableau de bord" icon={<span />} />
            <ScreenKpiBanner
              heading="Dashboard Summary"
              language="fr"
              primaryCard={{ label: 'A', badgeText: 'a', count: 1 }}
              secondaryCard={{ label: 'B', badgeText: 'b', count: 2 }}
              darkCard={{ label: 'C', badgeCount: 3, valueCount: 4, caption: 'Cap' }}
            />
            <ScreenPod>
              <ScreenCollectionToolbar
                title="Widget"
                language="fr"
                searchQuery=""
                onSearchChange={() => {}}
                viewMode="list"
                onViewModeChange={() => {}}
                onExport={() => {}}
              />
            </ScreenPod>
          </div>
        </ScreenFocusProvider>
      </ScreenFocusProvider>
    );

    const html = renderToStaticMarkup(<DashboardOrHome />);
    expect(html).toContain('Tableau de bord');
    expect(html).toContain('Dashboard Summary');
    expect(html).not.toContain('Options avancées de la liste');
    expect(html).not.toContain('data-list-pod-active="true"');
  });

  it('renders localized FR / EN / Arabic RTL aria labels for ListAdvancedMenuButton', () => {
    const frHtml = renderToStaticMarkup(
      <ScreenFocusProvider eligible={true}>
        <ScreenPod>
          <ListAdvancedMenuButton language="fr" />
        </ScreenPod>
      </ScreenFocusProvider>
    );
    expect(frHtml).toContain('aria-label="Options avancées de la liste"');
    expect(frHtml).toContain('data-sq="ctl"');
    expect(frHtml).toContain('lucide-ellipsis-vertical');
    expect(frHtml).not.toContain('lucide-ellipsis ');

    const enHtml = renderToStaticMarkup(
      <ScreenFocusProvider eligible={true}>
        <ScreenPod>
          <ListAdvancedMenuButton language="en" />
        </ScreenPod>
      </ScreenFocusProvider>
    );
    expect(enHtml).toContain('aria-label="Advanced list options"');

    const arHtml = renderToStaticMarkup(
      <ScreenFocusProvider eligible={true}>
        <ScreenPod>
          <ListAdvancedMenuButton language="ar" canResetFilters={true} onResetAllFilters={() => {}} />
        </ScreenPod>
      </ScreenFocusProvider>
    );
    expect(arHtml).toContain('aria-label="خيارات متقدمة للقائمة"');
  });

  it('keeps trailing toolbar action tools icon-only with localized tooltips across categories', () => {
    const iconOnlyFiles = [
      'src/components/screens/membership/MembershipMembersView.tsx',
      'src/components/screens/tasks/TasksWorkspace.tsx',
      'src/components/screens/freelance/FreelanceTimeTrackerView.tsx',
      'src/components/screens/logistics/LogisticsCodView.tsx',
      'src/components/screens/realestate/RealEstateSalesPipelinePanel.tsx',
      'src/components/screens/website/WebsiteStudioWorkspace.tsx',
      'src/components/common/clients/VerticalClientsWorkspace.tsx',
      'src/components/common/staff/StaffActionToolbar.tsx',
      'src/components/common/workspace/WorkspaceOverviewAndBranchesTabs.tsx',
      'src/components/common/workspace/WorkspaceStrategyAndControlTabs.tsx',
      'src/components/shared/boutique/CatalogueStockTab.tsx',
      'src/components/shared/boutique/FournisseursTab.tsx',
      'src/components/screens/pos/PosInventoryView.tsx',
      'src/components/screens/appointment/AppointmentServicesView.tsx',
    ];
    for (const relPath of iconOnlyFiles) {
      const src = fs.readFileSync(relPath, 'utf8');
      expect(src, `${relPath} should render icon-only sq="ctl" button(s)`).toMatch(
        /w-\[var\(--btn-h,40px\)\] h-\[var\(--btn-h,40px\)\]|w-8 h-8/
      );
      expect(src, `${relPath} should provide aria-label for icon-only toolbar action`).toContain(
        'aria-label='
      );
    }

    const membersSrc = fs.readFileSync(
      'src/components/screens/membership/MembershipMembersView.tsx',
      'utf8'
    );
    expect(membersSrc).not.toContain("'Renouvellements'");
    expect(membersSrc).not.toContain("'Auto-Renewals'");
    expect(membersSrc).toContain('data-testid="members-autorenew-alerts-btn"');
    expect(membersSrc).toContain('aria-label={renewCount > 0 ? `${renewLabel} (${renewCount})` : renewLabel}');

    const staffSrc = fs.readFileSync(
      'src/components/common/staff/StaffActionToolbar.tsx',
      'utf8'
    );
    expect(staffSrc).not.toContain("<span>{isAr ? 'تسجيل الحضور'");
    expect(staffSrc).toContain("aria-label={isAr ? 'تسجيل الحضور'");

    const clientsSrc = fs.readFileSync(
      'src/components/common/clients/VerticalClientsWorkspace.tsx',
      'utf8'
    );
    expect(clientsSrc).not.toContain("<span>{L('CR80 Sheet'");
  });

  it('removes counts from switchers, uses anchored filter popover, replaces branded export, and aligns toolbar hover with TopBar', () => {
    const segSrc = fs.readFileSync('src/components/ui/live/LiveSegmentedControl.tsx', 'utf8');
    expect(segSrc).not.toContain('atr-badge');

    const filterSrc = fs.readFileSync('src/components/ui/kinetic/KineticFilterModal.tsx', 'utf8');
    expect(filterSrc).toContain('LivePopoverPanel');
    expect(filterSrc).not.toContain('KineticModalShell');

    const toolbarSrc = fs.readFileSync('src/components/ui/kinetic/ScreenCollectionToolbar.tsx', 'utf8');
    expect(toolbarSrc).toContain('ExportIconButton');
    expect(toolbarSrc).not.toContain('kind="export"');
    expect(toolbarSrc).toContain('tone="ghost"');
    expect(toolbarSrc).toContain('variant="ghost"');
    expect(toolbarSrc).toContain('data-toolbar-tools="true"');
    expect(toolbarSrc).toContain('data-filter-trigger="true"');

    const advMenuSrc = fs.readFileSync('src/components/ui/kinetic/ListAdvancedMenuButton.tsx', 'utf8');
    expect(advMenuSrc).toContain('tone="ghost"');
    expect(advMenuSrc).not.toContain('toolbar-white-btn');

    for (const relPath of [
      'src/components/common/dashboard/DashboardHeader.tsx',
      'src/components/common/workspace/WorkspaceScreen.tsx',
      'src/components/common/workspace/WorkspaceStrategyAndControlTabs.tsx',
      'src/components/screens/SettingsScreen.tsx',
    ]) {
      expect(fs.readFileSync(relPath, 'utf8'), `${relPath} must not render old LiquidButton export`).not.toContain('kind="export"');
    }
  });

  it('drives PodFlipGlideBody, UpperPodRevealBody, and UpperGhostExitBody springs and cleans up in onSleep()', () => {
    const podEl = createMockNode() as unknown as HTMLElement;
    const flipBody = new PodFlipGlideBody(podEl);

    flipBody.glideFrom(180);
    expect(podEl.style.willChange).toBe('transform');
    expect(podEl.style.position).toBe('relative');
    expect(podEl.style.zIndex).toBe('2');
    expect(podEl.style.transform).toBe('translate3d(0,180px,0)');

    for (let i = 0; i < 120; i++) flipBody.step(1 / 60);
    flipBody.render();
    expect(flipBody.settled()).toBe(true);
    flipBody.onSleep();
    expect(podEl.style.transform).toBe('');
    expect(podEl.style.willChange).toBe('');
    expect(podEl.style.position).toBe('');
    expect(podEl.style.zIndex).toBe('');
    flipBody.dispose();

    // Respects instant motion tier
    configureMotion({ tier: 'off' });
    flipBody.glideFrom(120);
    expect(podEl.style.transform).toBe('');
    __resetMotionEnvForTests();

    const bannerEl = createMockNode() as unknown as HTMLElement;
    const revealBody = new UpperPodRevealBody(bannerEl);
    revealBody.reveal();
    expect(bannerEl.style.opacity).toBe('0');
    expect(bannerEl.style.transform).toBe('translate3d(0,-14px,0)');

    for (let i = 0; i < 120; i++) revealBody.step(1 / 60);
    revealBody.render();
    expect(revealBody.settled()).toBe(true);
    expect(parseFloat(bannerEl.style.opacity)).toBeGreaterThan(0.99);
    revealBody.onSleep();
    expect(bannerEl.style.opacity).toBe('');
    expect(bannerEl.style.transform).toBe('');
    expect(bannerEl.style.willChange).toBe('');
    revealBody.dispose();

    const ghostLayer = createMockNode() as unknown as HTMLElement;
    const exitBody = new UpperGhostExitBody(ghostLayer);
    exitBody.play();
    expect(ghostLayer.style.opacity).toBe('1');
    expect(ghostLayer.style.transform).toBe('translate3d(0,0px,0)');

    for (let i = 0; i < 120; i++) exitBody.step(1 / 60);
    exitBody.render();
    expect(exitBody.settled()).toBe(true);
    expect(parseFloat(ghostLayer.style.opacity)).toBeLessThan(0.01);
    exitBody.onSleep();
    expect(ghostLayer.isConnected).toBe(false);
    exitBody.dispose();
  });

  it('buildCollapseGhostClone sanitizes ids and data-sq, and printPodElement isolates pod until afterprint', () => {
    const child = createMockNode({ id: 'card-1', 'data-sq': 'card' });
    const source = createMockNode(
      { id: 'kpi-banner-1', 'data-sq': 'panel', 'aria-live': 'polite' },
      [child]
    ) as unknown as HTMLElement;

    const clone = buildCollapseGhostClone(
      source,
      { left: 40, top: 80, width: 500, height: 180 } as DOMRect,
      { left: 20, top: 20, width: 1000, height: 800 } as DOMRect
    );

    expect(clone.getAttribute('id')).toBeNull();
    expect(clone.getAttribute('aria-live')).toBeNull();
    expect(clone.getAttribute('data-sq')).toBeNull();
    expect(clone.getAttribute('data-sq-ghost')).toBe('true');
    expect(clone.getAttribute('aria-hidden')).toBe('true');

    const clonedChildren = (clone as unknown as MockNode).childrenList;
    expect(clonedChildren[0].getAttribute('id')).toBeNull();
    expect(clonedChildren[0].getAttribute('data-sq')).toBeNull();
    expect(clonedChildren[0].getAttribute('data-sq-ghost')).toBe('true');

    expect(clone.style.top).toBe('60px');
    expect(clone.style.left).toBe('20px');
    expect(clone.style.width).toBe('500px');
    expect(clone.style.height).toBe('180px');
    expect(clone.style.pointerEvents).toBe('none');

    const docEl = createMockNode();
    const listeners = new Map<string, Set<() => void>>();
    const printSpy = vi.fn();

    (globalThis as any).document = {
      documentElement: docEl,
      querySelectorAll: () => [],
    };
    (globalThis as any).window = {
      print: printSpy,
      setTimeout: () => 1,
      addEventListener: (ev: string, fn: () => void) => {
        if (!listeners.has(ev)) listeners.set(ev, new Set());
        listeners.get(ev)!.add(fn);
      },
      removeEventListener: (ev: string, fn: () => void) => {
        listeners.get(ev)?.delete(fn);
      },
    };

    const targetPod = createMockNode() as unknown as HTMLElement;
    printPodElement(targetPod);

    expect(targetPod.getAttribute('data-printing-pod')).toBe('true');
    expect(docEl.getAttribute('data-printing-active-pod')).toBe('true');
    expect(printSpy).toHaveBeenCalledTimes(1);

    listeners.get('afterprint')?.forEach((fn) => fn());
    expect(targetPod.getAttribute('data-printing-pod')).toBeNull();
    expect(docEl.getAttribute('data-printing-active-pod')).toBeNull();
  });
});
});
// --- Source: categoryHome.test.tsx ---
describe("categoryHome.test.tsx", () => {
const CATEGORIES = [
  'membership_session',
  'appointment_service',
  'pos_inventory',
  'education_cohort',
  'project_milestone',
  'rental_booking',
  'freelance_solo',
  'trading_commercial',
  'medical_clinic',
  'auto_garage',
  'real_estate',
  'manufacturing_production',
  'legal_accounting',
  'logistics_delivery',
  'construction_contractor',
  'agriculture_farming',
] as const;

function readStoreSnapshot() {
  let activeScreen = '';
  let businesses: Array<{ id: string; category: string }> = [];
  let storeActions: ReturnType<typeof useAtriumStore> | null = null;
  let currentFormules: ReturnType<typeof useAtriumStore>['currentCategoryFormules'] = [];
  const Probe: React.FC = () => {
    activeScreen = useAtriumSelector((s) => s.activeScreen);
    businesses = useAtriumSelector((s) =>
      s.businesses.map((b) => ({ id: b.id, category: b.category }))
    );
    storeActions = useAtriumStore();
    currentFormules = storeActions.currentCategoryFormules;
    return null;
  };
  renderToStaticMarkup(<Probe />);
  return { activeScreen, businesses, storeActions: storeActions!, currentFormules };
}

function switchToCategoryBusiness(category: string) {
  const { businesses } = readStoreSnapshot();
  const match = businesses.find((b) => b.category === category);
  if (match) {
    switchBusinessAction(match.id);
  }
}

function expectHas4RowCoreBento(html: string) {
  expect(html).toContain('home-row-hero');
  expect(html).toContain('home-row-historique');
  expect(html).toContain('home-row-operations');
  const heroIdx = html.indexOf('home-row-hero');
  const histIdx = html.indexOf('home-row-historique');
  const opsIdx = html.indexOf('home-row-operations');
  expect(heroIdx).toBeGreaterThan(-1);
  expect(histIdx).toBeGreaterThan(heroIdx);
  expect(opsIdx).toBeGreaterThan(histIdx);
  expect(html).not.toContain('undefined');
  expect(html).not.toContain('NaN');
}

function expectHasSetupPodOrCompleteBanner(html: string) {
  const setupIdx =
    html.indexOf('home-row-setup') >= 0
      ? html.indexOf('home-row-setup')
      : html.indexOf('home-setup-banner-complete');
  expect(setupIdx).toBeGreaterThan(-1);
  const histIdx = html.indexOf('home-row-historique');
  expect(setupIdx).toBeLessThan(histIdx);
  expect(html).toContain('data-guide-target="home-setup-pod"');
  expect(html).toContain('atr-setup-card');
  expect(html).not.toContain('atr-setup-aura');
}

describe("Salle d'accueil 4-Row Category Home Screens", () => {
  beforeEach(() => {
    setLanguageAction('fr');
    setThemeAction('light');
  });

  it('defaults to home and preserves dashboard route separation', () => {
    const initial = readStoreSnapshot();
    expect(initial.activeScreen).toBe('home');

    setScreenAction('dashboard');
    expect(readStoreSnapshot().activeScreen).toBe('dashboard');

    setScreenAction('home');
    expect(readStoreSnapshot().activeScreen).toBe('home');
  });

  it('resets to home on role changes and business category switches', () => {
    switchToCategoryBusiness('project_milestone');
    setScreenAction('pm_dir_dashboard');
    expect(readStoreSnapshot().activeScreen).toBe('pm_dir_dashboard');
    setActivePmRoleAction('chef_projet');
    expect(readStoreSnapshot().activeScreen).toBe('home');

    setScreenAction('dashboard');
    switchToCategoryBusiness('trading_commercial');
    expect(readStoreSnapshot().activeScreen).toBe('home');
  });

  it('renders 3-row Home skeletons (Hero + Obsidian Setup -> Row 2 Historique -> Row 3 Operations) for all 16 categories with 42/58 agriculture ratio', () => {
    for (const cat of CATEGORIES) {
      const html = renderToStaticMarkup(<SkeletonHomeView category={cat} />);
      expect(html.length).toBeGreaterThan(200);
      expect(html).toContain('#100D0B');
      expect(html).toContain('skeleton-row-historique');
      expect(html).toContain('skeleton-row-operations');
      expect(html.indexOf('skeleton-row-historique')).toBeLessThan(
        html.indexOf('skeleton-row-operations')
      );
      expect(html).not.toContain('undefined');
      expect(html).not.toContain('NaN');
      expect(html).not.toContain('lg:grid-cols-[58fr_42fr]');
      if (cat === 'agriculture_farming') {
        expect(html).toContain('lg:grid-cols-[42fr_58fr]');
      }
    }
  });

  it('renders Core Service categories in 4-row layout and enforces executive-only Row 4 visibility', () => {
    const { storeActions } = readStoreSnapshot();

    switchToCategoryBusiness('membership_session');
    storeActions.setActiveMembershipRole('owner');
    const gymOwner = renderToStaticMarkup(<MembershipHomeView />);
    expect(gymOwner).toContain('home-membership-owner');
    expectHas4RowCoreBento(gymOwner);
    expectHasSetupPodOrCompleteBanner(gymOwner);

    storeActions.setActiveMembershipRole('staff');
    expect(readStoreSnapshot().activeScreen).toBe('kiosk');
    const gymStaff = renderToStaticMarkup(<MembershipHomeView />);
    expect(gymStaff).toContain('home-membership-staff');
    expectHas4RowCoreBento(gymStaff);
    expect(gymStaff).not.toContain('home-row-setup');

    switchToCategoryBusiness('appointment_service');
    storeActions.setActiveAppointmentRole('owner');
    const salonOwner = renderToStaticMarkup(<AppointmentHomeView />);
    expect(salonOwner).toContain('home-appointment-owner');
    expectHas4RowCoreBento(salonOwner);
    expectHasSetupPodOrCompleteBanner(salonOwner);

    storeActions.setActiveAppointmentRole('staff');
    const salonStaff = renderToStaticMarkup(<AppointmentHomeView />);
    expect(salonStaff).toContain('home-appointment-staff');
    expect(salonStaff).not.toContain('home-row-setup');

    switchToCategoryBusiness('pos_inventory');
    storeActions.setActivePosRole('owner');
    const posOwner = renderToStaticMarkup(<PosHomeView />);
    expect(posOwner).toContain('home-pos-owner');
    expectHas4RowCoreBento(posOwner);

    storeActions.setActivePosRole('staff');
    const posStaff = renderToStaticMarkup(<PosHomeView />);
    expect(posStaff).toContain('home-pos-staff');
    expect(posStaff).not.toContain('home-row-setup');

    switchToCategoryBusiness('education_cohort');
    storeActions.setActiveEducationRole('owner');
    const eduOwner = renderToStaticMarkup(<EducationHomeView />);
    expect(eduOwner).toContain('home-education-owner');
    expectHas4RowCoreBento(eduOwner);

    storeActions.setActiveEducationRole('staff');
    const eduStaff = renderToStaticMarkup(<EducationHomeView />);
    expect(eduStaff).toContain('home-education-staff');
    expect(eduStaff).not.toContain('home-row-setup');
  });

  it('renders Core Business categories and all 6 PM roles with direction-only setup pod', () => {
    switchToCategoryBusiness('project_milestone');
    const pmRoles = ['direction', 'chef_projet', 'crea', 'superviseur', 'rh', 'compta'] as const;
    for (const role of pmRoles) {
      setActivePmRoleAction(role);
      const html = renderToStaticMarkup(<ProjectHomeView />);
      expect(html).toContain(`home-project-${role}`);
      expectHas4RowCoreBento(html);
      if (role === 'direction') {
        expectHasSetupPodOrCompleteBanner(html);
      } else {
        expect(html).not.toContain('home-row-setup');
      }
    }

    switchToCategoryBusiness('rental_booking');
    const venueHtml = renderToStaticMarkup(<VenueHomeView />);
    expect(venueHtml).toContain('home-venue');
    expectHas4RowCoreBento(venueHtml);

    switchToCategoryBusiness('freelance_solo');
    const frlHtml = renderToStaticMarkup(<FreelanceHomeView />);
    expect(frlHtml).toContain('home-freelance');
    expectHas4RowCoreBento(frlHtml);

    switchToCategoryBusiness('trading_commercial');
    const trdHtml = renderToStaticMarkup(<TradingHomeView />);
    expect(trdHtml).toContain('home-trading');
    expectHas4RowCoreBento(trdHtml);
  });

  it('renders Clinical & Workshop categories across all roles including Manufacturing operator kiosk', () => {
    const { storeActions } = readStoreSnapshot();

    switchToCategoryBusiness('medical_clinic');
    const medHtml = renderToStaticMarkup(<MedicalHomeView />);
    expect(medHtml).toContain('home-medical');
    expectHas4RowCoreBento(medHtml);
    expectHasSetupPodOrCompleteBanner(medHtml);

    switchToCategoryBusiness('auto_garage');
    const garageRoles = ['gerant', 'reception', 'mecanicien', 'magasinier', 'caisse'] as const;
    for (const role of garageRoles) {
      storeActions.setActiveGarageRole(role);
      const html = renderToStaticMarkup(<AutoGarageHomeView />);
      expect(html).toContain(`home-garage-${role}`);
      expectHas4RowCoreBento(html);
      if (role === 'gerant') {
        expectHasSetupPodOrCompleteBanner(html);
      } else {
        expect(html).not.toContain('home-row-setup');
      }
    }

    switchToCategoryBusiness('real_estate');
    const reRoles = ['direction', 'negociateur', 'gestionnaire_locatif', 'notaire_compta'] as const;
    for (const role of reRoles) {
      storeActions.setActiveRealEstateRole(role);
      const html = renderToStaticMarkup(<RealEstateHomeView />);
      expect(html).toContain(`home-realestate-${role}`);
      expectHas4RowCoreBento(html);
      if (role === 'direction') {
        expectHasSetupPodOrCompleteBanner(html);
      } else {
        expect(html).not.toContain('home-row-setup');
      }
    }

    switchToCategoryBusiness('manufacturing_production');
    const mfgRoles = ['gerant', 'chef_atelier', 'operateur', 'magasinier', 'qualite'] as const;
    for (const role of mfgRoles) {
      storeActions.setActiveManufacturingRole(role);
      const html = renderToStaticMarkup(<ManufacturingHomeView />);
      expect(html).toContain(`home-manufacturing-${role}`);
      expectHas4RowCoreBento(html);
      if (role === 'gerant') {
        expectHasSetupPodOrCompleteBanner(html);
      } else {
        expect(html).not.toContain('home-row-setup');
      }
    }
  });

  it('renders Field & Advisory categories with standardized 42/58 Agriculture Hero-Left plus Arabic RTL & Dark theme', () => {
    const { storeActions } = readStoreSnapshot();

    switchToCategoryBusiness('legal_accounting');
    const legalRoles = ['avocat_associe', 'notaire_titulaire', 'expert_comptable', 'secretaire_caisse'] as const;
    for (const role of legalRoles) {
      storeActions.setActiveLegalRole(role);
      const html = renderToStaticMarkup(<LegalHomeView />);
      expect(html).toContain(`home-legal-${role}`);
      expectHas4RowCoreBento(html);
      if (role === 'secretaire_caisse') {
        expect(html).not.toContain('home-row-setup');
      } else {
        expectHasSetupPodOrCompleteBanner(html);
      }
    }

    switchToCategoryBusiness('logistics_delivery');
    const logRoles = ['gerant', 'dispatcher', 'hub_sorter', 'stop_desk_agent'] as const;
    for (const role of logRoles) {
      storeActions.setActiveLogisticsRole(role);
      const html = renderToStaticMarkup(<LogisticsHomeView />);
      expect(html).toContain(`home-logistics-${role}`);
      expectHas4RowCoreBento(html);
    }

    switchToCategoryBusiness('construction_contractor');
    const btpRoles = ['gerant', 'conducteur', 'chef_chantier', 'metreur', 'comptable'] as const;
    for (const role of btpRoles) {
      storeActions.setActiveContractorRole(role);
      const html = renderToStaticMarkup(<ContractorHomeView />);
      expect(html).toContain(`home-contractor-${role}`);
      expectHas4RowCoreBento(html);
    }

    switchToCategoryBusiness('agriculture_farming');
    const agriRoles = ['gerant', 'chef_culture', 'zootechnicien', 'magasinier', 'comptable_agricole'] as const;
    for (const role of agriRoles) {
      storeActions.setActiveAgriRole(role);
      const html = renderToStaticMarkup(<AgricultureHomeView />);
      expect(html).toContain(`home-agriculture-${role}`);
      expect(html).toContain('lg:grid-cols-[42fr_58fr]');
      expectHas4RowCoreBento(html);
    }

    // Verify Arabic RTL + Dark Theme
    setLanguageAction('ar');
    setThemeAction('dark');
    storeActions.setActiveAgriRole('gerant');
    const arHtml = renderToStaticMarkup(<AgricultureHomeView />);
    expect(arHtml).toContain('dir="rtl"');
    expect(arHtml).toContain('rtl:-scale-x-100');
  });

  it('declutters Home greeting, pod, preview, and kiosk header subtitles while keeping dark hero summary and setup tile descriptions', () => {
    const { storeActions } = readStoreSnapshot();

    switchToCategoryBusiness('membership_session');
    storeActions.setActiveMembershipRole('staff');
    const staffHtml = renderToStaticMarkup(<MembershipHomeView />);
    expect(staffHtml).not.toContain('Accueil du Club');
    expect(staffHtml).not.toContain('File d&#x27;attente d&#x27;accueil');
    expect(staffHtml).not.toContain('Scanner NFC, validation abonnements');
    expect(staffHtml).not.toContain('Fiches actives &amp; expirations');
    expect(staffHtml).not.toContain('Flux chronologique des opérations enregistrées');
    expect(staffHtml).toContain('data-surface="dark"');
    expect(staffHtml).toContain('text-[var(--hero-b)]');
    expect(staffHtml).toContain('var(--pod-head-pad-compact');
    expect(staffHtml).toContain('items-center');

    storeActions.setActiveMembershipRole('owner');
    const ownerHtml = renderToStaticMarkup(<MembershipHomeView />);
    expect(ownerHtml).not.toContain('Accueil du Club');
    expect(ownerHtml).not.toContain('Finalisez vos formules, paramètres métier et identifiants fiscaux');
    expect(ownerHtml).not.toContain('Fiches actives &amp; expirations');
    expect(ownerHtml).not.toContain('Scanner NFC, validation abonnements');
    expect(ownerHtml).toContain('data-surface="dark"');
    expect(ownerHtml).toContain('text-[var(--hero-b)]');
    expect(ownerHtml).toContain('var(--pod-head-pad-compact');
    expect(ownerHtml).toContain('data-no-edge-nav="true"');
    expect(ownerHtml).toContain('data-guide-target="home-setup-pod"');
    expect(ownerHtml).toContain('atr-setup-card');
    expect(ownerHtml).not.toContain('atr-obsidian-dot-matrix');
    expect(ownerHtml).toContain('atr-setup-cta');
    expect(ownerHtml).toContain('atr-setup-cta-arrow-slot');
    expect(ownerHtml).not.toContain('atr-setup-aura');
    expect(ownerHtml).toContain('var(--brand-on-dark');
    expect(ownerHtml).toContain('#100D0B');
    expect(ownerHtml).toContain('#F2B632');
    expect(ownerHtml).toContain('#4A9AE0');
    expect(ownerHtml).toContain('#7CC86E');
    if (ownerHtml.includes('home-row-setup')) {
      expect(ownerHtml).toContain('home-setup-step-');
      expect(ownerHtml).toContain('atr-edge-fab');
      expect(ownerHtml).toContain('line-clamp-1');
    } else if (ownerHtml.includes('home-setup-banner-complete')) {
      expect(ownerHtml).toContain('home-setup-dismiss-btn');
    }

    // Verify SVG illustration stays persistent on #100D0B with V7 category colors across all palettes
    const extractSetupCardHtml = (fullHtml: string) => {
      const start = fullHtml.indexOf('data-guide-target="home-setup-pod"');
      const end = fullHtml.indexOf('home-row-historique');
      expect(start).toBeGreaterThan(-1);
      expect(end).toBeGreaterThan(start);
      return fullHtml.slice(start, end);
    };

    setPaletteAction('signal');
    setThemeAction('dark');
    const signalSetupHtml = extractSetupCardHtml(renderToStaticMarkup(<MembershipHomeView />));
    expect(signalSetupHtml).toContain('#100D0B');
    expect(signalSetupHtml).toContain('#F2B632');
    expect(signalSetupHtml).toContain('#4A9AE0');
    expect(signalSetupHtml).toContain('#7CC86E');
    expect(signalSetupHtml).toContain('var(--brand-on-dark');
    expect(signalSetupHtml).not.toContain('#4A130E');
    expect(signalSetupHtml).not.toContain('#FF4B3E');
    expect(signalSetupHtml).not.toContain('#FF9A92');

    setThemeAction('light');
    setPaletteAction('orchid');
    const orchidSetupHtml = extractSetupCardHtml(renderToStaticMarkup(<MembershipHomeView />));
    expect(orchidSetupHtml).toContain('#100D0B');
    expect(orchidSetupHtml).toContain('#F2B632');
    expect(orchidSetupHtml).not.toContain('#3B2570');
    expect(orchidSetupHtml).not.toContain('#F5A9D6');

    setPaletteAction('emerald');
    const emeraldSetupHtml = extractSetupCardHtml(renderToStaticMarkup(<MembershipHomeView />));
    expect(emeraldSetupHtml).toContain('#100D0B');
    expect(emeraldSetupHtml).toContain('#F2B632');
    expect(emeraldSetupHtml).not.toContain('#0D5C43');
    expect(emeraldSetupHtml).not.toContain('#F2C14E');

    setPaletteAction('pro');
    const proSetupHtml = extractSetupCardHtml(renderToStaticMarkup(<MembershipHomeView />));
    expect(proSetupHtml).toContain('#100D0B');
    expect(proSetupHtml).toContain('#F2B632');
    expect(proSetupHtml).not.toContain('#0E1A2B');
    expect(proSetupHtml).not.toContain('#7FA3F5');

    setPaletteAction('ruby');
    setThemeAction('dark');
    const rubySetupHtml = extractSetupCardHtml(renderToStaticMarkup(<MembershipHomeView />));
    expect(rubySetupHtml).toContain('#100D0B');
    expect(rubySetupHtml).toContain('#F2B632');
    expect(rubySetupHtml).not.toContain('#A8141A');
    expect(rubySetupHtml).not.toContain('#FFD8D4');

    setPaletteAction('default');
    setThemeAction('light');
  });

  it('relocates displaced priority card into bottom grid during active setup and restores it to Hero-right on dismiss after 5/5 completion', () => {
    const { storeActions } = readStoreSnapshot();
    switchToCategoryBusiness('membership_session');
    storeActions.setActiveMembershipRole('owner');

    // 1) Incomplete setup: Hero-right shows obsidian setup carousel & displaced priority card lives in Row 3 operations
    const duringSetup = renderToStaticMarkup(<MembershipHomeView />);
    expect(duringSetup).toContain('home-row-setup');
    const opsStartBefore = duringSetup.indexOf('home-row-operations');
    expect(opsStartBefore).toBeGreaterThan(-1);
    expect(duringSetup.indexOf('Planning &amp; Séances', opsStartBefore)).toBeGreaterThan(
      opsStartBefore
    );

    // 2) Dismiss while < 5/5 does NOT hide the active setup carousel
    atriumActions.dismissSetupBanner();
    const afterEarlyDismiss = renderToStaticMarkup(<MembershipHomeView />);
    expect(afterEarlyDismiss).toContain('home-row-setup');

    // 3) Complete all 5 membership_session requirements -> transitions into 5/5 Celebration card
    const currentBiz = getGlobalState().businesses.find((b) => b.category === 'membership_session');
    if (currentBiz && (!currentBiz.address || !currentBiz.phone)) {
      atriumActions.updateBusinessIdentity({
        address: currentBiz.address || '12 Rue Didouche Mourad',
        phone: currentBiz.phone || '+213 550 00 00 00',
      });
    }
    const cfg = atriumActions.updateBusinessConfig({
      fiscalProfile: {
        nif: '001122334455667',
        rc: '16/00-1234567B24',
        ifu: '',
        licenseNumber: '',
      },
      categorySettings: {
        passExpiryWarningDays: 7,
        maxFreezeDaysPerYear: 30,
      },
      setupState: { dismissed: false },
    });
    expect(cfg).toBeTruthy();
    if (storeActions.plans.filter((p) => p.isActive).length === 0) {
      atriumActions.addMembershipPlan({
        name: 'Mensuel Standard',
        description: 'Accès illimité',
        durationDays: 30,
        price: { amount: 4500, currency: 'DZD' },
        isActive: true,
        sessionsPerWeek: 0,
        isWalkIn: false,
        isPersonalTraining: false,
        genderRule: 0,
      });
    }
    if (storeActions.schedule.length === 0) {
      atriumActions.upsertScheduleEvent({
        id: 'test-sched-1',
        tenantId: currentBiz?.accountId || 'acc-1',
        facilityId: getGlobalState().currentBranchId || 'branch-1',
        title: 'Cross Training',
        dayOfWeek: 1,
        startTime: '18:00',
        endTime: '19:00',
        trainerOrStaff: 'Coach Amine',
        roomOrArea: 'Studio A',
        capacity: 20,
        enrolledCount: 5,
        category: 'Fitness',
      });
    }

    const celebrationHtml = renderToStaticMarkup(<MembershipHomeView />);
    expect(celebrationHtml).toContain('home-setup-banner-complete');
    expect(celebrationHtml).toContain('home-setup-dismiss-btn');
    expect(celebrationHtml).toContain('atr-setup-cta');
    expect(celebrationHtml).toContain('atr-setup-cta-arrow-slot');
    expect(celebrationHtml).toContain('5/5');

    // 4) Dismissing Celebration restores priority card back to Hero-right and removes duplicate from operations grid
    atriumActions.dismissSetupBanner();
    const afterDismiss = renderToStaticMarkup(<MembershipHomeView />);
    expect(afterDismiss).not.toContain('home-row-setup');
    expect(afterDismiss).not.toContain('home-setup-banner-complete');

    const histStartAfter = afterDismiss.indexOf('home-row-historique');
    const opsStartAfter = afterDismiss.indexOf('home-row-operations');
    const firstScheduleIdx = afterDismiss.indexOf('Planning &amp; Séances');
    expect(firstScheduleIdx).toBeGreaterThan(-1);
    expect(firstScheduleIdx).toBeLessThan(histStartAfter);
    expect(afterDismiss.indexOf('Planning &amp; Séances', opsStartAfter)).toBe(-1);

    // Cleanly reset store state so subsequent tests start fresh
    atriumActions.resetAllData();
    loginWithPinAction('1234');
  });

  it('enforces reference-safe archive vs delete rules on category formules', () => {
    switchToCategoryBusiness('medical_clinic');
    const referenced = atriumActions.addCategoryFormule({
      formuleType: 'medical_act',
      code: 'REF-01',
      name: 'Acte Référencé',
      description: 'Test ref protection',
      priceAmount: 3000,
      currency: 'DZD',
      ratePercent: 80,
      durationValue: 30,
      durationUnit: 'minutes',
      taxRate: 0,
      metadata: { referencedCount: 3 },
      isActive: true,
      sortOrder: 99,
    });
    expect(referenced).toBeTruthy();

    const blockedResult = atriumActions.deleteCategoryFormule(referenced!.id);
    expect(blockedResult.success).toBe(false);
    expect(blockedResult.blockedByReferences).toBe(true);
    expect(blockedResult.referenceCount).toBe(3);

    // Archiving / toggling inactive succeeds cleanly even when referenced
    atriumActions.toggleCategoryFormuleActive(referenced!.id);
    const afterToggle = readStoreSnapshot().currentFormules.find(
      (f) => f.id === referenced!.id
    );
    expect(afterToggle?.isActive).toBe(false);

    // Unreferenced formule can be permanently deleted
    const unreferenced = atriumActions.addCategoryFormule({
      formuleType: 'medical_act',
      code: 'TMP-01',
      name: 'Acte Temporaire',
      description: 'Deletable test',
      priceAmount: 1500,
      currency: 'DZD',
      ratePercent: 0,
      durationValue: 15,
      durationUnit: 'minutes',
      taxRate: 0,
      metadata: {},
      isActive: true,
      sortOrder: 100,
    });
    expect(unreferenced).toBeTruthy();
    const deleteResult = atriumActions.deleteCategoryFormule(unreferenced!.id);
    expect(deleteResult.success).toBe(true);
  });
});
});
// --- Source: settingsSearchAndDisclosure.test.tsx ---
describe("settingsSearchAndDisclosure.test.tsx", () => {
describe('Settings Universal Search & Progressive Disclosure', () => {
  beforeEach(() => {
    clearOfflineQueue();
    clearQuarantinedMutations();
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
    atriumActions.resetAllData();
    setLanguageAction('en');
    const pinResult = loginWithPinAction('1234');
    expect(pinResult.success).toBe(true);
  });

  it('indexes all major settings sections and filters by EN/FR/AR queries with RBAC tab gating', () => {
    const allTabs = new Set<SettingsTabId>(SETTINGS_SEARCH_ENTRIES.map((e) => e.tab));

    // EN query
    const qrResults = searchSettingsEntries('2fa', allTabs, 'en');
    expect(qrResults.length).toBeGreaterThan(0);
    expect(qrResults[0].focusSection).toBe('sec_auth_policy');
    expect(qrResults[0].tab).toBe('security_rbac');

    // FR query with accents stripped
    const frResults = searchSettingsEntries('cloture exercice', allTabs, 'fr');
    expect(frResults.length).toBeGreaterThan(0);
    expect(frResults.some((r) => r.focusSection === 'fiscal_calendar')).toBe(true);

    // AR query
    const arResults = searchSettingsEntries('طابعة', allTabs, 'ar');
    expect(arResults.length).toBeGreaterThan(0);
    expect(arResults.some((r) => r.tab === 'branches_devices')).toBe(true);

    // RBAC restriction: preferencesOnly user only has access to preferences + guide
    const restrictedTabs = new Set<SettingsTabId>(['preferences', 'guide']);
    const restrictedTax = searchSettingsEntries('tva nif', restrictedTabs, 'en');
    expect(restrictedTax).toHaveLength(0);

    const restrictedTheme = searchSettingsEntries('dark mode', restrictedTabs, 'en');
    expect(restrictedTheme.length).toBeGreaterThan(0);
    expect(restrictedTheme[0].tab).toBe('preferences');
    expect(restrictedTheme[0].focusSection).toBe('pref_theme');
  });

  it('renders SettingsAccordionRow with aria-expanded, compact summary, and keepMounted support', () => {
    const collapsedHtml = renderToStaticMarkup(
      <SettingsAccordionRow
        id="pref_theme"
        title="Theme & Palette"
        summary="Dark · Terracotta"
        isExpanded={false}
        onToggle={() => {}}
        keepMounted={true}
      >
        <div>INNER_THEME_CONTROLS</div>
      </SettingsAccordionRow>
    );
    expect(collapsedHtml).toContain('aria-expanded="false"');
    expect(collapsedHtml).toContain('data-expanded="false"');
    expect(collapsedHtml).toContain('Theme &amp; Palette');
    expect(collapsedHtml).toContain('Dark · Terracotta');
    expect(collapsedHtml).toContain('INNER_THEME_CONTROLS');

    const expandedHtml = renderToStaticMarkup(
      <SettingsAccordionRow
        id="pref_theme"
        title="Theme & Palette"
        summary="Dark · Terracotta"
        isExpanded={true}
        onToggle={() => {}}
        isHighlighted={true}
        keepMounted={false}
      >
        <div>INNER_THEME_CONTROLS</div>
      </SettingsAccordionRow>
    );
    expect(expandedHtml).toContain('aria-expanded="true"');
    expect(expandedHtml).toContain('data-expanded="true"');
    expect(expandedHtml).toContain('INNER_THEME_CONTROLS');

    const unmountedCollapsedHtml = renderToStaticMarkup(
      <SettingsAccordionRow
        id="pref_theme"
        title="Theme & Palette"
        isExpanded={false}
        onToggle={() => {}}
        keepMounted={false}
      >
        <div>INNER_HIDDEN_WHEN_COLLAPSED</div>
      </SettingsAccordionRow>
    );
    expect(unmountedCollapsedHtml).not.toContain('INNER_HIDDEN_WHEN_COLLAPSED');
  });

  it('renders SettingsScreen with universal Seek search bar, progressive disclosure rows, and RBAC tab visibility', () => {
    // Full executive access
    const fullHtml = renderToStaticMarkup(<SettingsScreen onOpenVoucherModal={() => {}} />);
    expect(fullHtml).toContain('settings-universal-search');
    expect(fullHtml).toContain('data-settings-row-id="pref_language"');
    expect(fullHtml).toContain('data-settings-row-id="pref_theme"');
    expect(fullHtml).toContain('data-settings-row-id="pref_layout"');
    expect(fullHtml).toContain('data-settings-row-id="pref_motion_audio"');
    expect(fullHtml).toContain('My Organization');

    // Non-executive / preferencesOnly access hides admin tabs cleanly
    const prefOnlyHtml = renderToStaticMarkup(
      <SettingsScreen onOpenVoucherModal={() => {}} preferencesOnly />
    );
    expect(prefOnlyHtml).toContain('settings-universal-search');
    expect(prefOnlyHtml).toContain('data-testid="settings-preferences-only-banner"');
    expect(prefOnlyHtml).not.toContain('My Organization');
  });
});
});
// --- Source: enterpriseSearch.test.tsx ---
describe("enterpriseSearch.test.tsx", () => {
function switchToCategory(category: BusinessCategory) {
  const biz = getGlobalState().businesses.find((b) => b.category === category);
  if (biz) {
    switchBusinessAction(biz.id);
  }
  return biz;
}

const memoryStorageMap = new Map<string, string>();
const memoryStorageMock: Storage = {
  get length() {
    return memoryStorageMap.size;
  },
  clear: () => memoryStorageMap.clear(),
  getItem: (k: string) => (memoryStorageMap.has(k) ? memoryStorageMap.get(k)! : null),
  key: (idx: number) => Array.from(memoryStorageMap.keys())[idx] ?? null,
  removeItem: (k: string) => {
    memoryStorageMap.delete(k);
  },
  setItem: (k: string, v: string) => {
    memoryStorageMap.set(k, String(v));
  },
};

describe('Enterprise Contextual TopBar Search & Command Palette', () => {
  beforeAll(() => {
    if (typeof (globalThis as { localStorage?: Storage }).localStorage === 'undefined') {
      Object.defineProperty(globalThis, 'localStorage', {
        value: memoryStorageMock,
        configurable: true,
        writable: true,
      });
    }
  });

  beforeEach(() => {
    memoryStorageMap.clear();
    clearEnterpriseSearchCache();
    setLanguageAction('fr', false);
  });

  afterEach(() => {
    clearEnterpriseSearchCache();
    vi.restoreAllMocks();
  });

  it('normalizes Arabic diacritics, Alef/Taa-Marbuta/Alef-Maksura, Eastern digits, and strips legacy metadata prefixes', () => {
    expect(normalizeSearchText('أَحْمَدُ بْنُ عَلِيٍّ — ٥٤٣٢١')).toBe('احمد بن علي 54321');
    expect(normalizeSearchText('شهادة طبية ى ة')).toBe('شهاده طبيه ي ه');
    expect(normalizeCompactCode('16-AL-00452-24')).toBe('16al0045224');

    const cleaned = sanitizeLegacyMetadataText(
      '__atrium_agri__:{"parcelId":"p1","zone":"North"} Note: Normal irrigation check'
    );
    expect(cleaned).not.toContain('__atrium_agri__');
  });

  it('computes safe regex-free highlight ranges without throwing on special regex characters', () => {
    const ranges = findHighlightRanges('Ordonnance (Dr. Karim) [Urgent]+*', 'karim+*');
    expect(ranges.length).toBeGreaterThanOrEqual(1);
    const markup = renderToStaticMarkup(
      <HighlightText text="Ordonnance (Dr. Karim)" ranges={ranges} />
    );
    expect(markup).toContain('<mark');
    expect(markup).toContain('Karim');
  });

  it('expands cross-language AR/FR/EN synonyms, Algerian Arabizi, and bounded typo tolerance', () => {
    const { expandedTerms } = expandSearchTokens(['facture'], 'pos_inventory');
    const terms = expandedTerms.map((e) => e.term);
    expect(terms).toContain('invoice');
    expect(terms).toContain('فاتوره');

    const arabizi = expandSearchTokens(['3iyada'], 'medical_clinic');
    expect(arabizi.expandedTerms.some((e) => e.term === 'clinique' || e.term === 'عياده')).toBe(true);

    // Transposition & missing-char typos: "fcature" -> "facture" (1), "ordonance" -> "ordonnance" (1), "ordnance" -> "ordonnance" (2)
    expect(boundedDamerauLevenshtein('fcature', 'facture', 1)).toBe(1);
    expect(boundedDamerauLevenshtein('ordonance', 'ordonnance', 1)).toBe(1);
    expect(boundedDamerauLevenshtein('ordnance', 'ordonnance', 2)).toBe(2);
  });

  it('searches across languages inside POS category while isolating foreign category data', () => {
    const posBiz = switchToCategory('pos_inventory');
    expect(posBiz).toBeTruthy();

    // Seed foreign medical data in localStorage for a different domain check
    const foreignPatient: MedicalPatient = {
      id: 'pat_foreign_99',
      accountId: 'acc_other',
      businessId: 'other_biz',
      branchId: 'branch_other',
      staffId: 'stf_other',
      fullName: 'Docteur Zinedine Khalfi',
      phone: '0550998877',
      gender: 'Male',
      dateOfBirth: '1980-05-12',
      chifaCardNumber: '198816002211',
      chronicConditions: ['Diabète'],
      allergies: [],
      bloodGroup: 'O+',
      createdAt: new Date().toISOString(),
    };
    setLocalStorageItem('atrium_medical_patients_v2', JSON.stringify([foreignPatient]));
    bumpSearchStorageRevision();

    // UI is Arabic, user searches in French for POS screens & actions
    setLanguageAction('ar', false);
    const state = getGlobalState();

    const invoiceResults = runEnterpriseSearch(state, 'facture');
    expect(invoiceResults.screens.length + invoiceResults.actions.length).toBeGreaterThan(0);

    // Typo tolerance: "caisss" should still find POS Caisse screen/actions
    const typoResults = runEnterpriseSearch(state, 'caisss');
    expect(typoResults.screens.length + typoResults.actions.length).toBeGreaterThan(0);

    // Must NOT leak medical patient from medical_clinic while in pos_inventory
    const crossLeak = runEnterpriseSearch(state, 'Zinedine Khalfi');
    expect(crossLeak.data.some((m) => m.doc.id === 'med_pt:pat_foreign_99')).toBe(false);
  });

  it('enforces medical_clinic vertical search for Chifa / Ordonnance and respects branch + deletedAt filters', () => {
    const medBiz = switchToCategory('medical_clinic');
    expect(medBiz).toBeTruthy();
    const state = getGlobalState();
    const activeBranchId = state.currentBranchId;

    const pActive: MedicalPatient = {
      id: 'med_p1',
      accountId: state.account?.id || 'acc_test',
      businessId: state.currentBusinessId,
      branchId: activeBranchId,
      staffId: 'stf_test',
      fullName: 'Amira Benali',
      phone: '0661223344',
      gender: 'Female',
      dateOfBirth: '1992-03-14',
      chifaCardNumber: '991200334455',
      chronicConditions: ['Hypertension'],
      allergies: [],
      bloodGroup: 'A+',
      createdAt: new Date().toISOString(),
    };
    const pDeleted: MedicalPatient & { deletedAt?: string } = {
      id: 'med_p_del',
      accountId: state.account?.id || 'acc_test',
      businessId: state.currentBusinessId,
      branchId: activeBranchId,
      staffId: 'stf_test',
      fullName: 'Deleted Patient Secret',
      phone: '0661000000',
      gender: 'Male',
      dateOfBirth: '1985-08-20',
      chifaCardNumber: '000011112222',
      chronicConditions: [],
      allergies: [],
      bloodGroup: 'B+',
      createdAt: new Date().toISOString(),
      deletedAt: new Date().toISOString(),
    };
    const pOtherBranch: MedicalPatient = {
      id: 'med_p_branch',
      accountId: state.account?.id || 'acc_test',
      businessId: state.currentBusinessId,
      branchId: 'foreign_branch_xyz',
      staffId: 'stf_test',
      fullName: 'Oran Branch Patient',
      phone: '0770123456',
      gender: 'Male',
      dateOfBirth: '1979-11-02',
      chifaCardNumber: '777788889999',
      chronicConditions: [],
      allergies: [],
      bloodGroup: 'O+',
      createdAt: new Date().toISOString(),
    };

    setLocalStorageItem(
      'atrium_medical_patients_v2',
      JSON.stringify([pActive, pDeleted, pOtherBranch])
    );
    bumpSearchStorageRevision();

    const chifaRes = runEnterpriseSearch(getGlobalState(), '991200334455');
    expect(chifaRes.data.some((m) => m.doc.id === 'med_pt:med_p1')).toBe(true);
    expect(chifaRes.data.some((m) => m.doc.id === 'med_pt:med_p_del')).toBe(false);

    const branchRes = runEnterpriseSearch(getGlobalState(), 'Oran Branch Patient');
    expect(branchRes.data.some((m) => m.doc.id === 'med_pt:med_p_branch')).toBe(false);
  });

  it('never leaks staff PIN codes in search results and wipes cache on logout/lock', () => {
    switchToCategory('pos_inventory');
    const state = getGlobalState();
    const activeStaff = state.staff.find((s) => s.businessId === state.currentBusinessId && s.pinCode);
    if (activeStaff?.pinCode) {
      const pinRes = runEnterpriseSearch(state, activeStaff.pinCode);
      expect(pinRes.data.some((d) => d.doc.title.includes(activeStaff.pinCode!))).toBe(false);
    }

    ensureEnterpriseSearchIndex(state);
    expect(getSearchCacheDebugInfo().hasActiveIndex).toBe(true);

    logoutAction();
    expect(getSearchCacheDebugInfo().hasActiveIndex).toBe(false);

    ensureEnterpriseSearchIndex(getGlobalState());
    expect(getSearchCacheDebugInfo().hasActiveIndex).toBe(true);
    atriumActions.lockActiveSession('manual_lock');
    expect(getSearchCacheDebugInfo().hasActiveIndex).toBe(false);
  });

  it('restricts quick actions for read-only / auditor roles', () => {
    const legalBiz = switchToCategory('legal_accounting');
    expect(legalBiz).toBeTruthy();

    const baseState = getGlobalState();
    const auditorState = {
      ...baseState,
      currentUser: {
        ...baseState.currentUser,
        role: 'auditor' as const,
      },
    };
    const res = runEnterpriseSearch(auditorState, '');
    expect(res.actions.some((a) => a.doc.id === 'qa-new-record')).toBe(false);
  });

  it('tracks recent search selections capped at 6 entries per business', () => {
    const posBiz = switchToCategory('pos_inventory')!;
    const state = getGlobalState();
    const sample = runEnterpriseSearch(state, '').screens;
    sample.slice(0, 8).forEach((m, idx) => {
      recordRecentSearchSelection(posBiz.id, { ...m.doc, id: `screen:sample_${idx}` });
    });
    const emptyRes = runEnterpriseSearch(state, '');
    expect(emptyRes.recents.length).toBeLessThanOrEqual(6);
  });

  it('handles 10,000+ synthetic records cleanly with progressive indexing and fast warm queries', () => {
    switchToCategory('pos_inventory');
    const baseState = getGlobalState();
    const syntheticProducts: Product[] = Array.from({ length: 10000 }, (_, i) => ({
      id: `perf_prod_${i}`,
      tenantId: baseState.account?.id || 'acc_1',
      facilityId: baseState.currentBranchId,
      name: i === 9876 ? 'Café Espresso Moulu Or' : `Produit Stock Article ${i}`,
      description: `Catalogue item ${i}`,
      price: { amount: 250 + (i % 500), currency: 'DZD' },
      cost: { amount: 150, currency: 'DZD' },
      stockQuantity: i % 40,
      sku: `SKU-${String(i).padStart(5, '0')}`,
      barcode: `613000${String(i).padStart(6, '0')}`,
      category: 'Épicerie',
      reorderLevel: 5,
      isActive: true,
      isPinned: false,
    }));

    const bigState = {
      ...baseState,
      products: [...baseState.products, ...syntheticProducts],
    };

    const initialRes = runEnterpriseSearch(bigState, 'Espresso');
    // Above SYNC_THRESHOLD (1500), initial build returns immediately in partial mode without blocking UI
    expect(initialRes.totalSourceCount).toBeGreaterThan(10000);
    expect(initialRes.isPartialIndex).toBe(true);

    // Warm exact lookup within indexed slice (< 80ms)
    const t0 = performance.now();
    const warmRes = runEnterpriseSearch(bigState, 'SKU-00123');
    const elapsedMs = performance.now() - t0;
    expect(warmRes.data.some((d) => d.doc.id === 'product:perf_prod_123')).toBe(true);
    expect(elapsedMs).toBeLessThan(80);
  });

  it('renders TopBar and Seek (RTL) cleanly in SSR without the removed Command Palette button', () => {
    switchToCategory('pos_inventory');
    setLanguageAction('ar', false);

    const seekHtml = renderToStaticMarkup(
      <div dir="rtl">
        <Seek value="فاتورة" onChange={() => {}} ariaControls="topbar-search-listbox" ariaExpanded={true} />
      </div>
    );
    expect(seekHtml).toContain('combobox');
    expect(seekHtml).toContain('sek-clear');

    const topBarHtml = renderToStaticMarkup(
      <TopBar onOpenVoucherModal={() => {}} />
    );
    expect(topBarHtml).toContain('topbar-search-listbox');
    expect(topBarHtml).not.toContain('Command palette');
    expect(topBarHtml).not.toContain('فتح لوحة الأوامر');
  });
});
});
// --- Source: timerAndPersistence.test.tsx ---
describe("timerAndPersistence.test.tsx", () => {
const TRANSIENT_KEYS = [
  'toasts',
  'concurrencyConflicts',
  'isSyncing',
  'isSyncTimeout',
  'syncErrorMessage',
  'supabaseStatus',
  'isOnboardingOpen',
  'isFastSwitchOpen',
  'isDesktopUpgradeModalOpen',
  'desktopUpgradeReason',
] as const;

describe('Phase D & E — 1 Hz timer micro-store isolation, undo/redo sync & persistence hardening', () => {
  beforeEach(() => {
    resetUndoEngineForTests();
    configureUndoToastBridge({
      emitToast: () => {},
      getContext: () => ({
        businessId: 'biz_freelance',
        branchId: 'branch_freelance_main',
        category: 'freelance_solo',
        language: 'fr',
      }),
    });
    switchBusinessAction('biz_freelance');
    resetTimerAction();
  });

  afterEach(() => {
    resetTimerAction();
    closeFastSwitchAction();
    closeOnboardingAction();
    vi.useRealTimers();
  });

  it('keeps main store subscribers and scoped React selectors silent across 60 timer ticks while syncing stop/undo/redo', async () => {
    vi.useFakeTimers();

    let mainNotifications = 0;
    let timerNotifications = 0;
    let lastSelectedTimeLogsLength = -1;

    const unsubMain = subscribeAtriumStore(() => {
      mainNotifications += 1;
    });
    const unsubTimer = subscribeTimerState(() => {
      timerNotifications += 1;
    });

    const Probe: React.FC = () => {
      lastSelectedTimeLogsLength = useAtriumSelector((s) => s.timeLogs.length);
      const elapsed = useTimerSelector((t) => t.elapsedSeconds);
      return <span data-elapsed={elapsed}>{elapsed}</span>;
    };

    const initialMarkup = renderToStaticMarkup(<Probe />);
    expect(initialMarkup).toContain('data-elapsed="0"');
    const initialLogCount = lastSelectedTimeLogsLength;

    startTimerAction('cli_1', 'Client Alpha', 'prj_1', 'Refonte Web', 'Audit perf');
    expect(mainNotifications).toBe(1);
    expect(timerNotifications).toBe(1);

    // Advance 60 ticks (60 seconds): timer store ticks 60 times, main store ticks 0 times
    vi.advanceTimersByTime(60_000);
    expect(timerNotifications).toBe(61);
    expect(mainNotifications).toBe(1);
    expect(getTimerState().elapsedSeconds).toBe(60);

    const tickedMarkup = renderToStaticMarkup(<Probe />);
    expect(tickedMarkup).toContain('data-elapsed="60"');

    // Pause stops ticks; resume continues
    pauseTimerAction();
    expect(mainNotifications).toBe(2);
    vi.advanceTimersByTime(10_000);
    expect(getTimerState().elapsedSeconds).toBe(60);

    resumeTimerAction();
    expect(mainNotifications).toBe(3);
    vi.advanceTimersByTime(15_000);
    expect(getTimerState().elapsedSeconds).toBe(75);
    expect(mainNotifications).toBe(3);

    // Stop logs the 75-second entry and registers undo
    const entry = stopTimerAction();
    expect(entry).not.toBeNull();
    expect(entry!.durationSeconds).toBe(75);
    expect(getTimerState().isRunning).toBe(false);
    expect(getTimerState().elapsedSeconds).toBe(0);

    renderToStaticMarkup(<Probe />);
    expect(lastSelectedTimeLogsLength).toBe(initialLogCount + 1);

    // Undo removes the logged time entry; redo restores it
    const undone = await undoLatestForBranch('biz_freelance', 'branch_freelance_main');
    expect(undone).toBe(true);
    renderToStaticMarkup(<Probe />);
    expect(lastSelectedTimeLogsLength).toBe(initialLogCount);

    const redone = await redoLatestForBranch('biz_freelance', 'branch_freelance_main');
    expect(redone).toBe(true);
    renderToStaticMarkup(<Probe />);
    expect(lastSelectedTimeLogsLength).toBe(initialLogCount + 1);

    // Reset mid-run can be undone back to the paused/active timer snapshot
    startTimerAction('cli_1', 'Client Alpha', 'prj_1', 'Refonte Web', 'Sprint 2');
    vi.advanceTimersByTime(15_000);
    expect(getTimerState().elapsedSeconds).toBe(15);
    resetTimerAction();
    expect(getTimerState().elapsedSeconds).toBe(0);
    expect(getTimerState().isRunning).toBe(false);

    const resetUndone = await undoLatestForBranch('biz_freelance', 'branch_freelance_main');
    expect(resetUndone).toBe(true);
    expect(getTimerState().elapsedSeconds).toBe(15);

    unsubMain();
    unsubTimer();
  });

  it('flushAtriumPersist strips transient UI keys, syncs drifted timerState, and serializes within frame budget', () => {
    vi.useFakeTimers();

    const storageMap = new Map<string, string>();
    const prevWindow = (globalThis as any).window;
    const prevLocalStorage = (globalThis as any).localStorage;

    const mockStorage = {
      getItem: (k: string) => storageMap.get(k) ?? null,
      setItem: (k: string, v: string) => {
        storageMap.set(k, String(v));
      },
      removeItem: (k: string) => {
        storageMap.delete(k);
      },
      clear: () => {
        storageMap.clear();
      },
      key: (i: number) => Array.from(storageMap.keys())[i] ?? null,
      get length() {
        return storageMap.size;
      },
    };

    try {
      (globalThis as any).window = prevWindow || {};
      (globalThis as any).localStorage = mockStorage;

      showToast({
        type: 'info',
        title: 'Transient Toast',
        message: 'Should not be persisted',
      });
      openFastSwitchAction();
      openOnboardingAction();

      startTimerAction('cli_1', 'Client Alpha', 'prj_1', 'Refonte Web', 'Persist check');
      vi.advanceTimersByTime(45_000);

      const t0 = performance.now();
      flushAtriumPersist();
      const serializeMs = performance.now() - t0;

      const raw = storageMap.get('atrium_erp_desktop_v2');
      expect(raw).toBeTypeOf('string');
      expect(raw!.length).toBeGreaterThan(100);

      const parsed = JSON.parse(raw!);
      expect(parsed.activeTimer.elapsedSeconds).toBe(45);
      expect(parsed.activeTimer.isRunning).toBe(true);

      for (const transientKey of TRANSIENT_KEYS) {
        expect(Object.prototype.hasOwnProperty.call(parsed, transientKey)).toBe(false);
      }

      // Single-key serialization stays well inside interactive frame budget (16 ms)
      expect(serializeMs).toBeLessThan(16);
    } finally {
      if (prevWindow === undefined) delete (globalThis as any).window;
      else (globalThis as any).window = prevWindow;

      if (prevLocalStorage === undefined) delete (globalThis as any).localStorage;
      else (globalThis as any).localStorage = prevLocalStorage;
    }
  });
});
});
