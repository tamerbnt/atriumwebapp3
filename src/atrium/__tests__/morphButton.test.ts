import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { __resetMotionEnvForTests, configureMotion, motion } from '../motion/env';
import {
  MorphBody,
  MIN_SYNC_SPIN_MS,
  CHECKMARK_CLOSE_DELAY_MS,
  CHECKMARK_RESTORE_DELAY_MS,
  CONFIRMED_CLOSE_DELAY_MS,
  CONFIRMED_RESTORE_DELAY_MS,
  CHECK_PATH_LEN,
} from '../motion/morph';
import { resolveMorphSuccessLabel } from '../motion/morphLabels';
import {
  notifyModalActionFeedback,
  notifyModalValidationError,
  getValidationErrorEpoch,
  SEMANTIC_ERROR_SELECTOR,
  COLOR_ERROR_SELECTOR,
  snapshotSemanticErrorSignals,
  snapshotColorErrorSignals,
  hasPostCommitValidationError,
} from '../motion/modalMorphContext';
import fs from 'node:fs';
import path from 'node:path';

interface FakeStyle extends Record<string, string> {}

function createFakeMorphButtonDom(width = 148, height = 40) {
  const mkEl = (tag = 'span'): HTMLElement => {
    const attrs = new Map<string, string>();
    const style: FakeStyle = {};
    return {
      tagName: tag.toUpperCase(),
      isConnected: true,
      offsetWidth: width,
      offsetHeight: height,
      style,
      getBoundingClientRect: () => ({ width, height } as DOMRect),
      setAttribute: (k: string, v: string) => attrs.set(k, v),
      getAttribute: (k: string) => attrs.get(k) ?? null,
      hasAttribute: (k: string) => attrs.has(k),
      removeAttribute: (k: string) => attrs.delete(k),
      querySelector: () => null,
    } as unknown as HTMLElement;
  };

  const txEl = mkEl('span');
  txEl.textContent = 'Create Member';
  const overlayEl = mkEl('span');
  const spinEl = mkEl('span');
  const checkEl = mkEl('span');
  const checkPathEl = mkEl('path') as unknown as SVGPathElement;
  const doneTxEl = mkEl('span');
  const doneLabelEl = mkEl('span');
  const bgEl = mkEl('span');
  const ringEl = mkEl('span');

  const btnAttrs = new Map<string, string>();
  const btnStyle: FakeStyle = {};
  const parts: Record<string, HTMLElement | SVGPathElement> = {
    '[data-atr-morph-tx]': txEl,
    '[data-atr-morph-overlay]': overlayEl,
    '[data-atr-morph-spin]': spinEl,
    '[data-atr-morph-check]': checkEl,
    '[data-atr-morph-check-path]': checkPathEl,
    '[data-atr-morph-done-tx]': doneTxEl,
    '[data-atr-morph-done-label]': doneLabelEl,
    '[data-atr-morph-bg]': bgEl,
    '[data-atr-morph-ring]': ringEl,
  };

  const btnEl = {
    tagName: 'BUTTON',
    isConnected: true,
    offsetWidth: width,
    offsetHeight: height,
    style: btnStyle,
    getBoundingClientRect: () => ({ width, height } as DOMRect),
    setAttribute: (k: string, v: string) => btnAttrs.set(k, v),
    getAttribute: (k: string) => btnAttrs.get(k) ?? null,
    hasAttribute: (k: string) => btnAttrs.has(k),
    removeAttribute: (k: string) => btnAttrs.delete(k),
    querySelector: (sel: string) => parts[sel] ?? null,
  } as unknown as HTMLElement;

  return { btnEl, txEl, overlayEl, spinEl, checkEl, checkPathEl, doneTxEl, doneLabelEl, bgEl, ringEl };
}

function advance(body: MorphBody, totalMs: number, stepMs = 1000 / 120): void {
  const steps = Math.max(1, Math.round(totalMs / stepMs));
  const dt = totalMs / steps / 1000;
  for (let i = 0; i < steps; i++) {
    body.step(dt);
    body.render();
  }
}

describe('MorphBody 60–120 FPS spring choreography', () => {
  beforeEach(() => {
    __resetMotionEnvForTests();
    let rafId = 1;
    vi.stubGlobal('requestAnimationFrame', () => rafId++);
    vi.stubGlobal('cancelAnimationFrame', () => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('shrinks into a centered circular spinner and enforces the minimum spin before checkmark', () => {
    const { btnEl, txEl, spinEl, checkEl, checkPathEl } = createFakeMorphButtonDom(160, 40);
    const body = new MorphBody(btnEl);

    body.startBusy({ minSpinMs: MIN_SYNC_SPIN_MS });
    expect(body.phase).toBe('busy');
    expect(btnEl.style.minWidth).toBe('160px');
    expect(btnEl.getAttribute('data-atr-morph-active')).toBe('true');

    // Mark synchronous action successful immediately
    body.markSuccess({ closingModal: false });

    // Before minSpinMs, must STILL be spinning in busy phase
    advance(body, MIN_SYNC_SPIN_MS - 80);
    expect(body.phase).toBe('busy');
    expect(btnEl.style.clipPath).toMatch(/^inset\(0px .+px 0px .+px round .+px\)$/);
    expect(parseFloat(txEl.style.opacity || '1')).toBeLessThan(0.2);
    expect(parseFloat(spinEl.style.opacity || '0')).toBeGreaterThan(0.5);
    expect(parseFloat(checkEl.style.opacity || '0')).toBeLessThan(0.1);

    // Zero DOM reads during per-frame render after initial measure
    let getRectCalledInRender = false;
    (btnEl as unknown as { getBoundingClientRect: () => DOMRect }).getBoundingClientRect = () => {
      getRectCalledInRender = true;
      return { width: 160, height: 40 } as DOMRect;
    };

    // Advance past minSpinMs -> transitions to checkmark ('done')
    advance(body, 110);
    expect(getRectCalledInRender).toBe(false);
    expect(body.phase).toBe('done');

    // Let checkmark stroke draw in
    advance(body, 220);
    expect(parseFloat(checkEl.style.opacity || '0')).toBeGreaterThan(0.75);
    expect(parseFloat(checkPathEl.style.strokeDashoffset || String(CHECK_PATH_LEN))).toBeLessThan(
      CHECK_PATH_LEN * 0.35
    );
  });

  it('expands from green checkmark to contextual confirmation label, then back to idle when staying open', () => {
    const { btnEl, txEl, doneTxEl, doneLabelEl } = createFakeMorphButtonDom(150, 40);
    const body = new MorphBody(btnEl);
    let doneHoldFired = 0;

    body.setCallbacks({
      onDoneHoldComplete: () => {
        doneHoldFired += 1;
      },
    });

    body.startBusy();
    body.markSuccess({ closingModal: false });

    // Wait out min spin -> enters green checkmark circle
    advance(body, MIN_SYNC_SPIN_MS + 30);
    expect(body.phase).toBe('done');
    expect(doneHoldFired).toBe(0);

    // Wait out checkmark beat -> expands into 'confirmed' with contextual label ("Created")
    advance(body, CHECKMARK_RESTORE_DELAY_MS + 40);
    expect(body.phase).toBe('confirmed');
    expect(doneLabelEl.textContent).toBe('Created');
    expect(doneHoldFired).toBe(0);

    // Let confirm label fade & expand cleanly
    advance(body, 200);
    expect(parseFloat(doneTxEl.style.opacity || '0')).toBeGreaterThan(0.7);
    expect(body.shrink.t).toBe(0);
    expect(body.doneBg.t).toBe(1);

    // Wait out confirmed label hold -> releases & restores idle label
    advance(body, CONFIRMED_RESTORE_DELAY_MS - 140);
    expect(doneHoldFired).toBe(1);
    expect(body.phase).toBe('idle');

    // Allow restoration springs to settle
    advance(body, 550);
    expect(body.settled()).toBe(true);
    body.onSleep();
    expect(btnEl.hasAttribute('data-atr-morph-active')).toBe(false);
    expect(btnEl.style.minWidth).toBe('');
    expect(btnEl.style.clipPath).toBe('');
    expect(txEl.style.opacity).toBe('');
  });

  it('plays checkmark then expanded confirmation label before firing modal close release', () => {
    const { btnEl, txEl, doneLabelEl } = createFakeMorphButtonDom(140, 40);
    txEl.textContent = 'Confirm Booking';
    const body = new MorphBody(btnEl);
    let releasedForClose = 0;

    body.setCallbacks({
      onDoneHoldComplete: () => {
        releasedForClose += 1;
      },
    });

    body.startBusy();
    body.notifyClosing();
    expect(body.phase).toBe('busy');

    advance(body, MIN_SYNC_SPIN_MS + 25);
    expect(body.phase).toBe('done');
    expect(releasedForClose).toBe(0);

    // After checkmark beat: enters 'confirmed' showing "Confirmed", close still held
    advance(body, CHECKMARK_CLOSE_DELAY_MS + 25);
    expect(body.phase).toBe('confirmed');
    expect(doneLabelEl.textContent).toBe('Confirmed');
    expect(releasedForClose).toBe(0);

    // After CONFIRMED_CLOSE_DELAY_MS: modal close release fires
    advance(body, CONFIRMED_CLOSE_DELAY_MS + 40);
    expect(releasedForClose).toBe(1);
  });

  it('resolves contextual past-tense confirmation labels across EN, FR, and AR', () => {
    expect(resolveMorphSuccessLabel('Create Member', 'en')).toBe('Created');
    expect(resolveMorphSuccessLabel('Add Invoice', 'en')).toBe('Created');
    expect(resolveMorphSuccessLabel('Confirm Appointment', 'en')).toBe('Confirmed');
    expect(resolveMorphSuccessLabel('Check In', 'en')).toBe('Checked');
    expect(resolveMorphSuccessLabel('Save Changes', 'en')).toBe('Saved');
    expect(resolveMorphSuccessLabel('Delete Item', 'en')).toBe('Deleted');
    expect(resolveMorphSuccessLabel('Créer un membre', 'fr')).toBe('Créé');
    expect(resolveMorphSuccessLabel('Valider la clôture', 'fr')).toBe('Validé');
    expect(resolveMorphSuccessLabel('Pointage', 'fr')).toBe('Vérifié');
    expect(resolveMorphSuccessLabel('إنشاء عميل', 'ar')).toBe('تم الإنشاء');
    expect(resolveMorphSuccessLabel('تأكيد الحجز', 'ar')).toBe('تم التأكيد');
    expect(resolveMorphSuccessLabel('تحقق الآن', 'ar')).toBe('تم التحقق');
  });

  it('aborts spin immediately on error and fires an exaggerated alternating horizontal spring shake', () => {
    const { btnEl } = createFakeMorphButtonDom(164, 40);
    const body = new MorphBody(btnEl);

    body.startBusy();
    advance(body, 90);
    expect(body.phase).toBe('busy');

    body.triggerError();
    expect(body.phase).toBe('error');
    expect(body.shrink.t).toBe(0);

    let minX = 0;
    let maxX = 0;
    let sawNegative = false;
    let sawPositive = false;
    let sawTransform = false;
    for (let i = 0; i < 100; i++) {
      body.step(1 / 120);
      body.render();
      minX = Math.min(minX, body.shake.x);
      maxX = Math.max(maxX, body.shake.x);
      if (body.shake.x < -3) sawNegative = true;
      if (body.shake.x > 3) sawPositive = true;
      if ((btnEl.style.transform || '').includes('translate3d(')) sawTransform = true;
    }

    // Exaggerated horizontal excursion and coupled rotation bounce across both sides
    expect(Math.max(Math.abs(minX), Math.abs(maxX))).toBeGreaterThan(8);
    expect(sawNegative && sawPositive).toBe(true);
    expect(sawTransform).toBe(true);

    // Settle back to idle cleanly
    advance(body, 900);
    expect(body.phase).toBe('idle');
    expect(body.settled()).toBe(true);
    body.onSleep();
    expect(btnEl.hasAttribute('data-atr-morph-active')).toBe(false);
    expect(btnEl.style.transform).toBe('');
  });

  it('waits while externally held during async requests and completes cleanly when released', () => {
    const { btnEl } = createFakeMorphButtonDom(150, 40);
    const body = new MorphBody(btnEl);

    body.startBusy({ externalHold: true });
    expect(body.isExternallyHeld()).toBe(true);

    // Even after 600ms, remains busy until external async operation finishes
    advance(body, 600);
    expect(body.phase).toBe('busy');

    body.releaseExternalHold({ closingModal: true });
    advance(body, 20);
    expect(body.phase).toBe('done');
  });

  it('completes synchronously when motion tier is off (motion.instant)', () => {
    configureMotion({ tier: 'off' });
    expect(motion.instant).toBe(true);

    const { btnEl } = createFakeMorphButtonDom(140, 40);
    const body = new MorphBody(btnEl);
    let closeCalled = 0;
    body.setCallbacks({
      onDoneHoldComplete: () => {
        closeCalled += 1;
      },
    });

    body.startBusy();
    body.markSuccess({ closingModal: true });

    expect(closeCalled).toBe(1);
    expect(body.phase).toBe('idle');
  });

  it('does not use clip-path collapse under reduced motion', () => {
    vi.spyOn(motion, 'reduced', 'get').mockReturnValue(true);
    expect(motion.reduced).toBe(true);

    const { btnEl } = createFakeMorphButtonDom(140, 40);
    const body = new MorphBody(btnEl);
    body.startBusy();
    advance(body, 150);

    expect(btnEl.style.clipPath || '').toBe('');
  });

  it('increments synchronous validation error epoch via notifyModalActionFeedback & notifyModalValidationError', () => {
    const e0 = getValidationErrorEpoch();
    notifyModalActionFeedback('warning');
    expect(getValidationErrorEpoch()).toBe(e0 + 1);
    notifyModalValidationError();
    expect(getValidationErrorEpoch()).toBe(e0 + 2);
  });

  it('keeps Button.module.css morph overlay & squircle guard intact', () => {
    const css = fs.readFileSync(
      path.resolve(__dirname, '../components/Button/Button.module.css'),
      'utf8'
    );
    expect(css).toContain('.morphOverlay');
    expect(css).toContain('.morphIconSlot');
    expect(css).toContain('.morphCheckSlot');
    expect(css).toContain('.morphDoneTx');
    expect(css).toContain('.morphSvg');
    expect(css).toContain('data-atr-morph-active');
  });
});

interface MockDialogNodeSpec {
  tagName: string;
  attrs?: Record<string, string>;
  className?: string;
  textContent?: string;
  closestAdvisory?: boolean;
}

function createFakeDialogDom(getNodes: () => MockDialogNodeSpec[]): HTMLElement {
  const semanticTokens = SEMANTIC_ERROR_SELECTOR.split(',');
  const colorTokens = COLOR_ERROR_SELECTOR.split(',');

  const matchesSelector = (spec: MockDialogNodeSpec, selector: string): boolean => {
    const attrs = spec.attrs ?? {};
    const classes = (spec.className ?? '').split(/\s+/).filter(Boolean);
    const wanted = selector.split(',');
    for (const token of wanted) {
      if (token === '[aria-invalid="true"]' && attrs['aria-invalid'] === 'true') return true;
      if (token === '[data-invalid="true"]' && attrs['data-invalid'] === 'true') return true;
      if (token === '[role="alert"]' && attrs['role'] === 'alert') return true;
      if (token === '[data-atr-error="true"]' && attrs['data-atr-error'] === 'true') return true;
      if (token.startsWith('.') && classes.includes(token.slice(1))) return true;
    }
    return false;
  };

  return {
    querySelectorAll: (selector: string) => {
      const specs = getNodes();
      const matched = specs.filter((spec) => matchesSelector(spec, selector));
      return matched.map((spec) => ({
        tagName: spec.tagName.toUpperCase(),
        className: spec.className ?? '',
        textContent: spec.textContent ?? '',
        getAttribute: (k: string) => spec.attrs?.[k] ?? null,
        closest: (sel: string) =>
          sel === '[data-atr-advisory="true"]' && (spec.closestAdvisory || spec.attrs?.['data-atr-advisory'] === 'true')
            ? ({} as HTMLElement)
            : null,
      })) as unknown as NodeListOf<Element>;
    },
    __semanticTokens: semanticTokens,
    __colorTokens: colorTokens,
  } as unknown as HTMLElement;
}

describe('Modal validation guard across repeated invalid submits', () => {
  beforeEach(() => {
    __resetMotionEnvForTests();
    let rafId = 1;
    vi.stubGlobal('requestAnimationFrame', () => rafId++);
    vi.stubGlobal('cancelAnimationFrame', () => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('aborts with error shake on Click #1 AND Click #2, #3, #4 when validation errors persist in DOM', () => {
    let nodes: MockDialogNodeSpec[] = [];
    const dialog = createFakeDialogDom(() => nodes);
    const { btnEl } = createFakeMorphButtonDom(160, 40);
    const body = new MorphBody(btnEl);

    // Clicks #1..#4 with empty fields: semantic errors mount on Click #1 and stay rendered on #2-#4
    for (let attempt = 1; attempt <= 4; attempt++) {
      const startEpoch = getValidationErrorEpoch();
      const initialColorSnap = snapshotColorErrorSignals(dialog);
      body.startBusy({ minSpinMs: MIN_SYNC_SPIN_MS });

      // Form renders inline error on Click #1 and retains same error nodes on #2, #3, #4
      nodes = [
        { tagName: 'input', attrs: { 'aria-invalid': 'true' } },
        { tagName: 'p', attrs: { role: 'alert' }, className: 'text-rose-600', textContent: 'Full name is required.' },
      ];

      const hasErr = hasPostCommitValidationError({
        dialog,
        startEpoch,
        initialColorSnap,
      });
      expect(hasErr).toBe(true);

      body.triggerError();
      expect(body.phase).toBe('error');

      // Allow shake spring to settle before next click
      advance(body, 900);
      expect(body.phase).toBe('idle');
    }

    // Now user fills valid input -> errors clear from DOM -> submit succeeds with checkmark
    const startEpochOk = getValidationErrorEpoch();
    const initialColorSnapOk = snapshotColorErrorSignals(dialog);
    body.startBusy({ minSpinMs: MIN_SYNC_SPIN_MS });
    nodes = [];

    expect(
      hasPostCommitValidationError({
        dialog,
        startEpoch: startEpochOk,
        initialColorSnap: initialColorSnapOk,
      })
    ).toBe(false);

    body.markSuccess({ closingModal: true });
    advance(body, MIN_SYNC_SPIN_MS + 30);
    expect(body.phase).toBe('done');
  });

  it('ignores advisory [data-atr-advisory="true"] alert banners while blocking real [role="alert"] errors', () => {
    let nodes: MockDialogNodeSpec[] = [
      {
        tagName: 'div',
        attrs: { role: 'alert', 'data-atr-advisory': 'true' },
        className: 'text-rose-700',
        textContent: 'Stylist schedule warning (override allowed)',
      },
      {
        tagName: 'p',
        className: 'text-rose-700',
        closestAdvisory: true,
        textContent: 'Outside configured shift hours.',
      },
    ];
    const dialog = createFakeDialogDom(() => nodes);

    expect(snapshotSemanticErrorSignals(dialog)).toBe('');
    expect(snapshotColorErrorSignals(dialog)).toBe('');
    expect(
      hasPostCommitValidationError({
        dialog,
        startEpoch: getValidationErrorEpoch(),
        initialColorSnap: '',
      })
    ).toBe(false);

    // When a real blocking alert appears (no data-atr-advisory), validation aborts
    nodes = [
      ...nodes,
      {
        tagName: 'div',
        attrs: { role: 'alert' },
        className: 'text-rose-700',
        textContent: 'Double-booking blocked',
      },
    ];
    expect(snapshotSemanticErrorSignals(dialog)).toContain('DIV:alert:Double-booking blocked');
    expect(
      hasPostCommitValidationError({
        dialog,
        startEpoch: getValidationErrorEpoch(),
        initialColorSnap: '',
      })
    ).toBe(true);
  });

  it('ignores pre-existing destructive color UI controls while catching newly rendered color error messages', () => {
    let nodes: MockDialogNodeSpec[] = [
      { tagName: 'button', className: 'text-rose-600', textContent: 'Remove item' },
    ];
    const dialog = createFakeDialogDom(() => nodes);

    const startEpoch = getValidationErrorEpoch();
    const initialColorSnap = snapshotColorErrorSignals(dialog);

    // Valid submit leaves only the existing delete button -> must NOT false-positive
    expect(
      hasPostCommitValidationError({
        dialog,
        startEpoch,
        initialColorSnap,
      })
    ).toBe(false);

    // Legacy view renders a new .text-rose-700 error message post-submit -> caught immediately
    nodes = [
      ...nodes,
      { tagName: 'div', className: 'text-rose-700', textContent: 'Validation failed' },
    ];
    expect(
      hasPostCommitValidationError({
        dialog,
        startEpoch,
        initialColorSnap,
      })
    ).toBe(true);
  });

  it('aborts via validationErrorEpoch bump even before DOM markers render', () => {
    const dialog = createFakeDialogDom(() => []);
    const startEpoch = getValidationErrorEpoch();
    notifyModalValidationError();
    expect(
      hasPostCommitValidationError({
        dialog,
        startEpoch,
        initialColorSnap: '',
      })
    ).toBe(true);
  });
});
