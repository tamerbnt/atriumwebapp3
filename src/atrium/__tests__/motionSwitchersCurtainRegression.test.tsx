import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StairsTransitionCurtain } from '../../components/auth/StairsTransitionCurtain';
import { MotionReducedProvider, useWebsiteMotion } from '../../website/motion/MotionReducedProvider';
import { PopoverMenuController, SegmentedBlobController, Motion } from '../../utils/atriumSprings';
import { SegBody } from '../components/Segmented/segBody';
import { PanelBody } from '../components/Panel/panelBody';
import { __resetMotionEnvForTests } from '../motion/env';

const ROOT = process.cwd();

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function createFakeEl(overrides: Record<string, unknown> = {}): HTMLElement {
  return {
    style: {} as CSSStyleDeclaration,
    offsetHeight: 160,
    offsetWidth: 240,
    offsetTop: 0,
    offsetLeft: 0,
    isConnected: true,
    children: [],
    getBoundingClientRect: () => ({ top: 0, left: 0, right: 240, bottom: 160, width: 240, height: 160 }),
    ...overrides,
  } as unknown as HTMLElement;
}

function withFakeDom(motionAttr: string | null, fn: () => void) {
  const prevDoc = (globalThis as Record<string, unknown>).document;
  const prevGCS = (globalThis as Record<string, unknown>).getComputedStyle;
  (globalThis as Record<string, unknown>).document = {
    documentElement: {
      getAttribute: (name: string) => (name === 'data-atr-motion' ? motionAttr : null),
    },
  };
  (globalThis as Record<string, unknown>).getComputedStyle = () => ({
    borderTopLeftRadius: '18px',
    left: '0px',
    getPropertyValue: () => '',
  });
  try {
    fn();
  } finally {
    if (prevDoc === undefined) delete (globalThis as Record<string, unknown>).document;
    else (globalThis as Record<string, unknown>).document = prevDoc;
    if (prevGCS === undefined) delete (globalThis as Record<string, unknown>).getComputedStyle;
    else (globalThis as Record<string, unknown>).getComputedStyle = prevGCS;
  }
}

afterEach(() => {
  __resetMotionEnvForTests();
  vi.useRealTimers();
});

describe('Motion deactivation, switcher blocking, and dashboard curtain regressions', () => {
  describe('Bug #1: Animation parameters & Instant mode', () => {
    it('wraps App root in MotionConfig tied to motionTier and avoids undeclared framer-motion', () => {
      const appSrc = readProjectFile('src/App.tsx');
      expect(appSrc).toContain("import { MotionConfig } from 'motion/react'");
      expect(appSrc).toContain(
        "motionTier === 'off' ? 'always' : motionTier === 'lite' ? 'user' : 'never'"
      );
      expect(appSrc.match(/<MotionConfig reducedMotion=\{motionReducedSetting\}>/g)?.length).toBe(2);

      const notifSrc = readProjectFile('src/components/layout/NotificationDropdown.tsx');
      expect(notifSrc).toContain("from 'motion/react'");
      expect(notifSrc).not.toContain("from 'framer-motion'");
    });

    it('disables shimmer and curtain animations in Instant mode while preserving required CSS selectors', () => {
      const css = readProjectFile('src/index.css');
      expect(css).toContain("html[data-atr-motion='off'] *:not(.animate-spin):not([data-atr-loader='true'])");
      expect(css).toMatch(/html\[data-atr-motion='off'\]\s+\.animate-shimmer\s*\{\s*animation:\s*none\s*!important;/);
      expect(css).toMatch(/html\[data-atr-motion="off"\]\s+\.stairs-curtain-root\s*\{\s*display:\s*none\s*!important;\s*pointer-events:\s*none\s*!important;/);
      expect(css).toContain('animation: none !important;');

      const loaderCss = readProjectFile('src/atrium/components/LiquidLoader/LiquidLoader.module.css');
      expect(loaderCss).toContain(
        ":global(html[data-atr-motion='off']) .pulse { animation: atr-breathe 2.4s ease-in-out infinite !important; }"
      );
    });

    it('MotionReducedProvider honors data-atr-motion="off" and subscribes to motion tier changes', () => {
      const Probe: React.FC = () => {
        const { reducedMotion } = useWebsiteMotion();
        return <span data-reduced={String(reducedMotion)}>{String(reducedMotion)}</span>;
      };

      withFakeDom('off', () => {
        const html = renderToStaticMarkup(
          <MotionReducedProvider>
            <Probe />
          </MotionReducedProvider>
        );
        expect(html).toContain('data-reduced="true"');
      });

      const providerSrc = readProjectFile('src/website/motion/MotionReducedProvider.tsx');
      expect(providerSrc).toContain('subscribeMotionTierChange');

      const showcaseSrc = readProjectFile('src/components/auth/OnboardingShowcaseCard.tsx');
      expect(showcaseSrc).toContain('subscribeMotionTierChange');
      expect(showcaseSrc).toContain('effectivePaused = isPaused || isPageHidden || reducedMotion');

      const heroSrc = readProjectFile('src/components/common/home/HomeHeroSetupCard.tsx');
      expect(heroSrc).toContain("data-atr-motion') === 'off'");
      expect(heroSrc).toContain('cancelSlideRaf()');
    });
  });

  describe('Bug #2: Switchers, filters, popovers & tab transitions', () => {
    it('removes pendingValue and useTransition from all 4 switcher primitives', () => {
      const files = [
        'src/components/ui/live/LiveSegmentedControl.tsx',
        'src/atrium/components/Segmented/Segmented.tsx',
        'src/components/ui/live/BeadTabs.tsx',
        'src/components/ui/live/BinderTabs.tsx',
      ];
      for (const file of files) {
        const src = readProjectFile(file);
        expect(src, file).not.toContain('pendingValue');
        expect(src, file).not.toContain('useTransition');
      }
    });

    it('removes render-phase setSettledTab and startTransition from useTabTransition and adds rAF timeout fallback', () => {
      const src = readProjectFile('src/hooks/useTabTransition.ts');
      expect(src).not.toContain('startTransition');
      expect(src).toContain("data-atr-motion') === 'off'");
      expect(src).toContain('setTimeout(finish, 64)');
    });

    it('snaps PopoverMenuController synchronously in Instant mode when opening and closing', () => {
      const panel = createFakeEl();
      const hl = createFakeEl();
      const onClosed = vi.fn();
      const ctrl = new PopoverMenuController(panel, hl, null, onClosed);

      withFakeDom('off', () => {
        ctrl.setOpen(true);
        expect(panel.style.visibility).toBe('visible');
        expect(panel.style.clipPath).toBe('none');
        expect(onClosed).not.toHaveBeenCalled();

        ctrl.setOpen(false);
        expect(panel.style.visibility).toBe('hidden');
        expect(onClosed).toHaveBeenCalledTimes(1);
      });
    });

    it('snaps SegmentedBlobController and SegBody synchronously when data-atr-motion="off"', () => {
      const blob = createFakeEl();
      const track = createFakeEl({ getAttribute: () => null });
      const btnA = createFakeEl({ offsetLeft: 4, offsetWidth: 80 });
      const btnB = createFakeEl({ offsetLeft: 92, offsetWidth: 100 });
      const onLand = vi.fn();
      const segCtrl = new SegmentedBlobController(track, blob, [btnA, btnB]);
      segCtrl.onLand = onLand;

      withFakeDom('off', () => {
        segCtrl.measure();
        segCtrl.setIndex(1, true);
        expect(onLand).toHaveBeenCalledWith(1);
        expect(segCtrl.L.x).toBe(92);
        expect(segCtrl.R.x).toBe(240 - 192);
      });

      const segBodyOnLand = vi.fn();
      const segBodyTrack = createFakeEl({ getAttribute: () => null });
      const segBodyPill = createFakeEl({ offsetWidth: 240, offsetHeight: 40 });
      const segBtns = [
        createFakeEl({ offsetLeft: 4, offsetWidth: 80 }),
        createFakeEl({ offsetLeft: 100, offsetWidth: 100 }),
      ];
      const segBody = new SegBody(segBodyTrack, segBodyPill, segBtns);
      segBody.onLand = segBodyOnLand;

      withFakeDom('off', () => {
        segBody.measure();
        segBody.setIndex(1, true);
        expect(segBodyOnLand).toHaveBeenCalledWith(1);
        expect(segBody.L.x).toBe(100);
        expect(segBody.R.x).toBe(240 - 200);
      });

      expect(typeof Motion.isInstant).toBe('boolean');
    });

    it('guards LivePopoverPanel and Atrium LiquidPanel with pointerEvents, rAF cleanup, close fallback, and Instant PanelBody snapping', () => {
      const src = readProjectFile('src/components/ui/live/LivePopoverPanel.tsx');
      expect(src).toContain("pointerEvents: open ? 'auto' : 'none'");
      expect(src).toContain('panel.isConnected');
      expect(src).toContain('cancelAnimationFrame');
      expect(src).toContain('450');

      const liquidPanelSrc = readProjectFile('src/atrium/components/Panel/LiquidPanel.tsx');
      expect(liquidPanelSrc).toContain("pointerEvents: open ? 'auto' : 'none'");
      expect(liquidPanelSrc).toContain('cancelAnimationFrame');
      expect(liquidPanelSrc).toContain('450');

      const panel = createFakeEl();
      const hl = createFakeEl();
      const onClosed = vi.fn();
      const panelBody = new PanelBody(panel, hl, null, onClosed);
      withFakeDom('off', () => {
        panelBody.setOpen(true);
        expect(panel.style.visibility).toBe('visible');
        expect(panel.style.clipPath).toBe('none');
        expect(onClosed).not.toHaveBeenCalled();

        panelBody.setOpen(false);
        expect(panel.style.visibility).toBe('hidden');
        expect(onClosed).toHaveBeenCalledTimes(1);
      });

      const beadSrc = readProjectFile('src/components/ui/live/beadPhysics.ts');
      expect(beadSrc).toContain("data-atr-motion') === 'off'");
      const binderSrc = readProjectFile('src/components/ui/live/binderPhysics.ts');
      expect(binderSrc).toContain("data-atr-motion') === 'off'");
    });
  });

  describe('Bug #3: Dashboard staggered vertical columns curtain', () => {
    it('renders null when data-atr-motion="off" or columnCount <= 0', () => {
      withFakeDom('off', () => {
        const html = renderToStaticMarkup(
          <StairsTransitionCurtain direction="forward" columnCount={6} isAr={false} phase="enter" />
        );
        expect(html).toBe('');
      });

      withFakeDom('full', () => {
        const zeroCols = renderToStaticMarkup(
          <StairsTransitionCurtain direction="forward" columnCount={0} isAr={false} phase="enter" />
        );
        expect(zeroCols).toBe('');

        const normal = renderToStaticMarkup(
          <StairsTransitionCurtain direction="forward" columnCount={6} isAr={false} phase="enter" />
        );
        expect(normal).toContain('stairs-curtain-root');
      });
    });

    it('protects App and PowerOnboardingScreen curtains with finishCurtain, watchdog, rAF fallback, try/catch, and unmount resets', () => {
      const appSrc = readProjectFile('src/App.tsx');
      expect(appSrc).toContain('const finishCurtain =');
      expect(appSrc).toContain('scheduleTimer(beginExit, 64)');
      expect(appSrc).toContain('STAIRS_SWAP_DELAY_MS + 700 + 750 + STAIRS_EXIT_DURATION_MS + 600');
      expect(appSrc).toContain('isDashboardCurtainLockedRef.current = false');
      expect(appSrc).toContain("document.documentElement.getAttribute('data-atr-motion') === 'off'");

      const onboardingSrc = readProjectFile('src/components/auth/PowerOnboardingScreen.tsx');
      expect(onboardingSrc).toContain('isCurtainLockedRef.current = false');
      expect(onboardingSrc).toContain('setCurtainState(null)');
      expect(onboardingSrc).toContain('STAIRS_TOTAL_DURATION_MS + 1800');
    });
  });
});
