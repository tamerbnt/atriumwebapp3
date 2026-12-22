import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { setPhase2_5EnabledForTests } from '../../config/featureFlags';
import {
  atriumActions,
  getGlobalState,
  loginWithPinAction,
  selectCurrentPmProjectsFromState,
  selectCurrentPmTalentsFromState,
  selectCurrentStaffFromState,
  setActivePmRoleAction,
  setLanguageAction,
  switchBusinessAction,
} from '../../services/store';
import { ScreenFocusProvider } from '../../components/ui/kinetic/ScreenFocusContext';
import { ProjectDirectionView } from '../../components/screens/project/ProjectDirectionView';
import { ProjectStaffView } from '../../components/screens/project/ProjectStaffView';
import { ProjectNewBriefModal } from '../../components/screens/project/ProjectNewBriefModal';
import { StaffModal } from '../../components/modals/StaffModal';
import { getCategoryScreenDefs } from '../../utils/categoryScreens';
import { canAccessRoute, resolveSemanticRoute } from '../../utils/routePermissions';

class MiniEvent {
  type: string;
  bubbles: boolean;
  cancelable: boolean;
  defaultPrevented = false;
  target: any = null;
  currentTarget: any = null;
  _stopPropagation = false;
  _stopImmediatePropagation = false;
  constructor(type: string, init: { bubbles?: boolean; cancelable?: boolean } = {}) {
    this.type = type;
    this.bubbles = Boolean(init.bubbles);
    this.cancelable = Boolean(init.cancelable);
  }
  preventDefault() {
    if (this.cancelable) this.defaultPrevented = true;
  }
  stopPropagation() {
    this._stopPropagation = true;
  }
  stopImmediatePropagation() {
    this._stopImmediatePropagation = true;
    this._stopPropagation = true;
  }
}

class MiniNode {
  nodeType: number;
  nodeName: string;
  parentNode: MiniNode | null = null;
  childNodes: MiniNode[] = [];
  ownerDocument: MiniDocument | null = null;
  _listeners = new Map<string, Set<{ fn: (e: any) => void; capture: boolean }>>();

  constructor(nodeType: number, nodeName: string) {
    this.nodeType = nodeType;
    this.nodeName = nodeName;
  }
  get parentElement(): MiniElement | null {
    return this.parentNode && this.parentNode.nodeType === 1 ? (this.parentNode as MiniElement) : null;
  }
  get firstChild(): MiniNode | null { return this.childNodes[0] || null; }
  get lastChild(): MiniNode | null { return this.childNodes[this.childNodes.length - 1] || null; }
  get nextSibling(): MiniNode | null {
    if (!this.parentNode) return null;
    const idx = this.parentNode.childNodes.indexOf(this);
    return idx >= 0 ? this.parentNode.childNodes[idx + 1] || null : null;
  }
  get previousSibling(): MiniNode | null {
    if (!this.parentNode) return null;
    const idx = this.parentNode.childNodes.indexOf(this);
    return idx > 0 ? this.parentNode.childNodes[idx - 1] || null : null;
  }
  get isConnected(): boolean {
    let cur: MiniNode | null = this;
    while (cur) {
      if (cur.nodeType === 9) return true;
      cur = cur.parentNode;
    }
    return false;
  }
  get textContent(): string {
    return this.childNodes.map((c) => c.textContent).join('');
  }
  set textContent(val: string) {
    for (const c of this.childNodes) c.parentNode = null;
    this.childNodes = [];
    if (val) {
      const txt = new MiniText(String(val));
      txt.ownerDocument = this.ownerDocument;
      this.appendChild(txt);
    }
  }
  appendChild<T extends MiniNode>(child: T): T {
    return this.insertBefore(child, null);
  }
  insertBefore<T extends MiniNode>(child: T, refChild: MiniNode | null): T {
    if (child.nodeType === 11) {
      const kids = [...child.childNodes];
      for (const k of kids) this.insertBefore(k, refChild);
      return child;
    }
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    child.ownerDocument = this.ownerDocument || (this.nodeType === 9 ? (this as unknown as MiniDocument) : null);
    if (!refChild) this.childNodes.push(child);
    else {
      const idx = this.childNodes.indexOf(refChild);
      if (idx === -1) this.childNodes.push(child);
      else this.childNodes.splice(idx, 0, child);
    }
    return child;
  }
  removeChild<T extends MiniNode>(child: T): T {
    const idx = this.childNodes.indexOf(child);
    if (idx !== -1) {
      this.childNodes.splice(idx, 1);
      child.parentNode = null;
    }
    return child;
  }
  contains(other: MiniNode | null): boolean {
    let cur: MiniNode | null = other;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentNode;
    }
    return false;
  }
  addEventListener(type: string, fn: any, options?: boolean | { capture?: boolean }) {
    if (typeof fn !== 'function') return;
    const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
    let set = this._listeners.get(type);
    if (!set) {
      set = new Set();
      this._listeners.set(type, set);
    }
    set.add({ fn, capture });
  }
  removeEventListener(type: string, fn: any, options?: boolean | { capture?: boolean }) {
    const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
    const set = this._listeners.get(type);
    if (!set) return;
    for (const entry of set) {
      if (entry.fn === fn && entry.capture === capture) set.delete(entry);
    }
  }
  dispatchEvent(event: MiniEvent): boolean {
    event.target = this;
    const path: MiniNode[] = [];
    let cur: MiniNode | null = this;
    while (cur) {
      path.push(cur);
      cur = cur.parentNode;
    }
    for (let i = path.length - 1; i >= 0; i--) {
      const node = path[i];
      event.currentTarget = node;
      const set = node._listeners.get(event.type);
      if (set) {
        for (const entry of [...set]) {
          if (entry.capture) {
            entry.fn.call(node, event);
            if (event._stopImmediatePropagation) break;
          }
        }
      }
      if (event._stopPropagation) return !event.defaultPrevented;
    }
    const maxIdx = event.bubbles ? path.length : 1;
    for (let i = 0; i < maxIdx; i++) {
      const node = path[i];
      event.currentTarget = node;
      const set = node._listeners.get(event.type);
      if (set) {
        for (const entry of [...set]) {
          if (!entry.capture) {
            entry.fn.call(node, event);
            if (event._stopImmediatePropagation) break;
          }
        }
      }
      if (event._stopPropagation) break;
    }
    return !event.defaultPrevented;
  }
}

class MiniText extends MiniNode {
  data: string;
  constructor(data: string) {
    super(3, '#text');
    this.data = data;
  }
  get nodeValue() { return this.data; }
  set nodeValue(v: string) { this.data = String(v ?? ''); }
  get textContent() { return this.data; }
  set textContent(v: string) { this.data = String(v ?? ''); }
}

class MiniComment extends MiniNode {
  data: string;
  constructor(data: string) {
    super(8, '#comment');
    this.data = data;
  }
  get nodeValue() { return this.data; }
  set nodeValue(v: string) { this.data = String(v ?? ''); }
}

class MiniFragment extends MiniNode {
  constructor() {
    super(11, '#document-fragment');
  }
}

function makeStyleProxy() {
  const store: Record<string, string> = {};
  return new Proxy(store, {
    get(target, prop: string) {
      if (prop === 'setProperty') return (k: string, v: string) => { target[k] = String(v ?? ''); };
      if (prop === 'removeProperty') return (k: string) => { const old = target[k] || ''; delete target[k]; return old; };
      if (prop === 'getPropertyValue') return (k: string) => target[k] || '';
      if (prop === 'cssText') return Object.entries(target).map(([k, v]) => `${k}:${v}`).join(';');
      return target[prop] ?? '';
    },
    set(target, prop: string, val: any) {
      target[prop] = val == null ? '' : String(val);
      return true;
    },
  });
}

class MiniElement extends MiniNode {
  tagName: string;
  namespaceURI = 'http://www.w3.org/1999/xhtml';
  attributes = new Map<string, string>();
  style: any = makeStyleProxy();
  disabled = false;
  selected = false;
  defaultSelected = false;
  tabIndex = -1;
  _value = '';
  checked = false;
  dataset: Record<string, string> = {};
  scrollTop = 0;
  scrollLeft = 0;
  clientWidth = 1280;
  clientHeight = 800;
  offsetWidth = 240;
  offsetHeight = 44;
  scrollWidth = 240;
  scrollHeight = 44;

  constructor(tagName: string, ns?: string) {
    super(1, tagName.toUpperCase());
    this.tagName = tagName.toUpperCase();
    if (ns) this.namespaceURI = ns;
    this.dataset = new Proxy({}, {
      get: (_t, prop: string) => {
        const attr = 'data-' + prop.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
        return this.attributes.get(attr);
      },
      set: (_t, prop: string, val: any) => {
        const attr = 'data-' + prop.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
        this.setAttribute(attr, String(val));
        return true;
      },
    });
  }
  get id() { return this.attributes.get('id') || ''; }
  set id(v: string) { this.setAttribute('id', v); }
  get className() { return this.attributes.get('class') || ''; }
  set className(v: string) { this.setAttribute('class', String(v ?? '')); }
  get value() { return this._value; }
  set value(v: any) { this._value = String(v ?? ''); }
  get options(): MiniElement[] { return this.querySelectorAll('option'); }
  get innerHTML() { return ''; }
  set innerHTML(v: string) {
    for (const c of this.childNodes) c.parentNode = null;
    this.childNodes = [];
    if (v) {
      const txt = new MiniText(v);
      txt.ownerDocument = this.ownerDocument;
      this.appendChild(txt);
    }
  }
  get children(): MiniElement[] {
    return this.childNodes.filter((c): c is MiniElement => c.nodeType === 1);
  }
  get classList() {
    const getList = () => (this.className || '').split(/\s+/).filter(Boolean);
    return {
      contains: (cls: string) => getList().includes(cls),
      add: (...cls: string[]) => {
        const set = new Set(getList());
        cls.forEach((c) => c && set.add(c));
        this.className = [...set].join(' ');
      },
      remove: (...cls: string[]) => {
        const drop = new Set(cls);
        this.className = getList().filter((c) => !drop.has(c)).join(' ');
      },
      toggle: (cls: string, force?: boolean) => {
        const has = getList().includes(cls);
        const next = force !== undefined ? force : !has;
        if (next) this.classList.add(cls);
        else this.classList.remove(cls);
        return next;
      },
    };
  }
  setAttribute(name: string, value: string) {
    this.attributes.set(name, String(value ?? ''));
    if (name === 'disabled') this.disabled = true;
  }
  getAttribute(name: string): string | null { return this.attributes.get(name) ?? null; }
  hasAttribute(name: string): boolean { return this.attributes.has(name); }
  removeAttribute(name: string) {
    this.attributes.delete(name);
    if (name === 'disabled') this.disabled = false;
  }
  getBoundingClientRect() {
    return { top: 20, left: 20, right: 220, bottom: 64, width: 200, height: 44, x: 20, y: 20, toJSON: () => ({}) };
  }
  focus() { if (this.ownerDocument) this.ownerDocument.activeElement = this; }
  blur() {}
  scrollIntoView() {}
  click() { this.dispatchEvent(new MiniEvent('click', { bubbles: true, cancelable: true })); }
  matches(selector: string): boolean {
    const parts = selector.split(',').map((s) => s.trim()).filter(Boolean);
    return parts.some((part) => {
      if (part === '*') return true;
      const attrMatch = part.match(/^([a-zA-Z0-9_-]*)\[([^=\]]+)(?:=["']?([^"'\]]*)["']?)?\]$/);
      if (attrMatch) {
        const [, tag, attr, val] = attrMatch;
        if (tag && this.tagName !== tag.toUpperCase()) return false;
        if (!this.hasAttribute(attr)) return false;
        if (val !== undefined && this.getAttribute(attr) !== val) return false;
        return true;
      }
      if (part.startsWith('.')) return this.classList.contains(part.slice(1));
      if (part.startsWith('#')) return this.id === part.slice(1);
      return this.tagName === part.toUpperCase();
    });
  }
  closest(selector: string): MiniElement | null {
    let cur: MiniNode | null = this;
    while (cur && cur.nodeType === 1) {
      if ((cur as MiniElement).matches(selector)) return cur as MiniElement;
      cur = cur.parentNode;
    }
    return null;
  }
  querySelectorAll(selector: string): MiniElement[] {
    const out: MiniElement[] = [];
    const walk = (n: MiniNode) => {
      for (const c of n.childNodes) {
        if (c.nodeType === 1) {
          const el = c as MiniElement;
          if (el.matches(selector)) out.push(el);
          walk(el);
        }
      }
    };
    walk(this);
    return out;
  }
  querySelector(selector: string): MiniElement | null {
    return this.querySelectorAll(selector)[0] || null;
  }
}

class MiniDocument extends MiniNode {
  documentElement: MiniElement;
  head: MiniElement;
  body: MiniElement;
  activeElement: MiniElement | null = null;
  defaultView: any = null;
  constructor() {
    super(9, '#document');
    this.ownerDocument = this;
    this.documentElement = new MiniElement('html');
    this.head = new MiniElement('head');
    this.body = new MiniElement('body');
    this.documentElement.ownerDocument = this;
    this.head.ownerDocument = this;
    this.body.ownerDocument = this;
    this.appendChild(this.documentElement);
    this.documentElement.appendChild(this.head);
    this.documentElement.appendChild(this.body);
  }
  createElement(tag: string) { const el = new MiniElement(tag); el.ownerDocument = this; return el; }
  createElementNS(ns: string, tag: string) { const el = new MiniElement(tag, ns); el.ownerDocument = this; return el; }
  createTextNode(text: string) { const t = new MiniText(text); t.ownerDocument = this; return t; }
  createComment(text: string) { const c = new MiniComment(text); c.ownerDocument = this; return c; }
  createDocumentFragment() { const f = new MiniFragment(); f.ownerDocument = this; return f; }
  querySelector(selector: string) { return this.documentElement.querySelector(selector); }
  querySelectorAll(selector: string) { return this.documentElement.querySelectorAll(selector); }
  getElementById(id: string) { return this.querySelector(`#${id}`); }
}

function installMiniDom() {
  const doc = new MiniDocument();
  const win: any = globalThis;
  doc.defaultView = win;
  const saved = {
    document: win.document,
    window: win.window,
    HTMLElement: win.HTMLElement,
    HTMLIFrameElement: win.HTMLIFrameElement,
    HTMLInputElement: win.HTMLInputElement,
    HTMLTextAreaElement: win.HTMLTextAreaElement,
    HTMLSelectElement: win.HTMLSelectElement,
    HTMLButtonElement: win.HTMLButtonElement,
    ShadowRoot: win.ShadowRoot,
    Element: win.Element,
    Node: win.Node,
    Event: win.Event,
    CustomEvent: win.CustomEvent,
    MouseEvent: win.MouseEvent,
    KeyboardEvent: win.KeyboardEvent,
    ResizeObserver: win.ResizeObserver,
    IntersectionObserver: win.IntersectionObserver,
    MutationObserver: win.MutationObserver,
    matchMedia: win.matchMedia,
    getComputedStyle: win.getComputedStyle,
    requestAnimationFrame: win.requestAnimationFrame,
    cancelAnimationFrame: win.cancelAnimationFrame,
    addEventListener: win.addEventListener,
    removeEventListener: win.removeEventListener,
    dispatchEvent: win.dispatchEvent,
    localStorage: win.localStorage,
    IS_REACT_ACT_ENVIRONMENT: win.IS_REACT_ACT_ENVIRONMENT,
  };
  const winListeners = new Map<string, Set<(e: any) => void>>();
  if (!win.localStorage) {
    const lsMap = new Map<string, string>();
    win.localStorage = {
      getItem: (k: string) => (lsMap.has(k) ? lsMap.get(k)! : null),
      setItem: (k: string, v: string) => { lsMap.set(k, String(v)); },
      removeItem: (k: string) => { lsMap.delete(k); },
      clear: () => { lsMap.clear(); },
      key: (i: number) => Array.from(lsMap.keys())[i] ?? null,
      get length() { return lsMap.size; },
    };
  }
  win.IS_REACT_ACT_ENVIRONMENT = true;
  win.document = doc;
  win.window = win;
  win.addEventListener = (type: string, fn: any) => {
    if (typeof fn !== 'function') return;
    let set = winListeners.get(type);
    if (!set) { set = new Set(); winListeners.set(type, set); }
    set.add(fn);
  };
  win.removeEventListener = (type: string, fn: any) => { winListeners.get(type)?.delete(fn); };
  win.dispatchEvent = (ev: any) => {
    const set = winListeners.get(ev?.type);
    if (set) [...set].forEach((fn) => fn(ev));
    return true;
  };
  win.Node = MiniNode;
  win.Element = MiniElement;
  win.HTMLElement = MiniElement;
  win.SVGElement = MiniElement;
  win.HTMLIFrameElement = class extends MiniElement {};
  win.HTMLInputElement = class extends MiniElement {};
  win.HTMLTextAreaElement = class extends MiniElement {};
  win.HTMLSelectElement = class extends MiniElement {};
  win.HTMLButtonElement = class extends MiniElement {};
  win.ShadowRoot = class extends MiniNode {};
  win.Event = MiniEvent;
  win.CustomEvent = MiniEvent;
  win.MouseEvent = MiniEvent;
  win.KeyboardEvent = MiniEvent;
  win.innerWidth = 1280;
  win.innerHeight = 800;
  win.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  win.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  win.MutationObserver = class { observe() {} disconnect() {} takeRecords() { return []; } };
  win.matchMedia = (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() { return false; },
  });
  win.getComputedStyle = () => ({ getPropertyValue: () => '', transform: 'none', transitionDuration: '0s' });
  win.requestAnimationFrame = (cb: (t: number) => void) => setTimeout(() => cb(Date.now()), 0) as unknown as number;
  win.cancelAnimationFrame = (id: number) => clearTimeout(id);
  return {
    doc,
    restore() {
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) delete win[k];
        else win[k] = v;
      }
    },
  };
}

describe('PM Direction Redesign & Dedicated Agency Team Workflows', () => {
  let dom: ReturnType<typeof installMiniDom>;
  let container: MiniElement;
  let root: Root;
  let capturedErrors: string[];
  let origConsoleError: typeof console.error;

  beforeAll(() => {
    dom = installMiniDom();
  });

  afterAll(() => {
    dom.restore();
  });

  beforeEach(() => {
    capturedErrors = [];
    origConsoleError = console.error;
    console.error = (...args: any[]) => {
      const msg = args.map((a) => (a instanceof Error ? a.stack || a.message : String(a))).join(' ');
      if (/hook|Rendered more hooks|Rendered fewer hooks|Rules of Hooks|uncaught|error/i.test(msg)) {
        capturedErrors.push(msg);
      }
    };

    setPhase2_5EnabledForTests(true);
    if (typeof localStorage !== 'undefined') localStorage.clear();
    atriumActions.resetAllData();
    loginWithPinAction('1234');
    setLanguageAction('fr');
    const biz = getGlobalState().businesses.find((b) => b.category === 'project_milestone');
    if (biz) switchBusinessAction(biz.id);
    setActivePmRoleAction('direction');

    container = dom.doc.createElement('div');
    dom.doc.body.appendChild(container);
    root = createRoot(container as unknown as HTMLElement, {
      onCaughtError: (err) => capturedErrors.push(String((err as any)?.stack || err)),
      onUncaughtError: (err) => capturedErrors.push(String((err as any)?.stack || err)),
    });
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    console.error = origConsoleError;
    if (container.parentNode) container.parentNode.removeChild(container);
    setPhase2_5EnabledForTests(null);
  });

  it('opens Nouveau Brief as a modal over the Portfolio (not a standalone screen)', async () => {
    await act(async () => {
      root.render(
        <ScreenFocusProvider>
          <ProjectDirectionView initialTab="projects" />
        </ScreenFocusProvider>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });

    const newBriefBtn = container
      .querySelectorAll('button')
      .find((b) => /Nouveau Brief|New Brief/i.test(b.textContent));
    expect(newBriefBtn).toBeTruthy();

    await act(async () => {
      newBriefBtn!.click();
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });

    const dialog = dom.doc.body.querySelector('[role="dialog"]');
    expect(dialog).toBeTruthy();
    expect(dialog!.textContent).toMatch(/Nouveau Brief Projet|Cadrage/i);
    // Portfolio stays mounted underneath the modal
    expect(container.querySelectorAll('[role="listitem"]').length).toBeGreaterThan(0);
    expect(capturedErrors).toEqual([]);
  });

  it('renders Validations tab with Validations header, UniversalDataCollection row buttons (20px + danger), and SlideOver Inspector', async () => {
    await act(async () => {
      root.render(
        <ScreenFocusProvider>
          <ProjectDirectionView initialTab="approvals" />
        </ScreenFocusProvider>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });

    expect(container.textContent).toContain('Validations');
    const approvalRows = container.querySelectorAll('[data-id]');
    expect(approvalRows.length).toBeGreaterThan(0);

    // Every row hover fan button uses 20px / 1.8 stroke icons and max 3 buttons so Pin stays visible
    const firstRowFanButtons = approvalRows[0].querySelectorAll('.act');
    expect(firstRowFanButtons.length).toBeLessThanOrEqual(3);
    expect(firstRowFanButtons.length).toBeGreaterThanOrEqual(2);
    for (const btn of firstRowFanButtons) {
      const svg = btn.querySelector('svg');
      expect(svg).toBeTruthy();
      expect(svg!.getAttribute('width')).toBe('20');
      expect(svg!.getAttribute('stroke-width')).toBe('1.8');
    }

    await act(async () => {
      approvalRows[0].click();
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });

    expect(dom.doc.body.textContent).toMatch(/Détails & Pièces|Details & Compliance|Valider/i);
    expect(capturedErrors).toEqual([]);
  });

  it('renders Rapports & Marges tab with Rapports header, Atrium charts, P&L row metadata, and pin-first sorting', async () => {
    await act(async () => {
      root.render(
        <ScreenFocusProvider>
          <ProjectDirectionView initialTab="reports" />
        </ScreenFocusProvider>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });

    const text = container.textContent;
    expect(text).toContain('Rapports & Marges');
    expect(text).toMatch(/Audit Financier Consolidé/i);
    expect(text).toMatch(/Rentabilité par Compte Client|Client Profitability/i);
    expect(text).toMatch(/Ventilation des Dépenses|Expense Breakdown/i);
    expect(text).not.toContain('NaN');

    const matrixRows = container.querySelectorAll('[data-id]');
    expect(matrixRows.length).toBeGreaterThan(1);
    // Dedicated getReportRowMeta displays CDP subline & currency pill (1x) instead of Portfolio dates
    expect(matrixRows[0].textContent).toMatch(/CDP /i);
    expect(matrixRows[0].textContent).toMatch(/\(\d+(?:\.\d+)?x\)/);

    const expandBtn = matrixRows[0].querySelector('.rb');
    expect(expandBtn).toBeTruthy();
    await act(async () => {
      expandBtn!.click();
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });
    expect(matrixRows[0].textContent).toMatch(/Facturation & Encaissements|Invoicing & Cash/i);
    expect(matrixRows[0].textContent).toMatch(/Rentabilité & Cible|Profitability & Target/i);

    const secondTitle = matrixRows[1].textContent;
    const secondFanPin = [...matrixRows[1].querySelectorAll('.act')].pop();
    expect(secondFanPin).toBeTruthy();

    await act(async () => {
      secondFanPin!.click();
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });

    const reorderedRows = container.querySelectorAll('[data-id]');
    expect(reorderedRows[0].textContent).toContain(secondTitle.slice(0, 12));

    await act(async () => {
      reorderedRows[0].click();
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });

    expect(capturedErrors).toEqual([]);
  });

  it('separates Agency Team (staff -> ProjectStaffView) from Field Talents (pm_rh_talents) with full CRUD and Brief Lead sync', async () => {
    const state = getGlobalState();
    const screens = getCategoryScreenDefs('project_milestone');
    const staffDef = screens.find((s) => s.id === 'staff');
    const talentsDef = screens.find((s) => s.id === 'pm_rh_talents');

    expect(staffDef).toBeTruthy();
    expect(staffDef!.label.fr).toBe('Équipe Agence');
    expect(talentsDef).toBeTruthy();
    expect(talentsDef!.label.fr).toBe('Talents & Animateurs');

    expect(canAccessRoute('project_milestone', { currentUser: state.currentUser, activePmRole: 'direction' }, 'staff')).toBe(true);
    expect(resolveSemanticRoute('project_milestone', { currentUser: state.currentUser, activePmRole: 'direction' }, 'staff')).toBe('staff');

    await act(async () => {
      root.render(
        <ScreenFocusProvider>
          <ProjectStaffView />
        </ScreenFocusProvider>
      );
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });

    const initialStaff = selectCurrentStaffFromState(getGlobalState());
    const initialTalents = selectCurrentPmTalentsFromState(getGlobalState());
    expect(initialStaff.length).toBeGreaterThan(0);
    expect(initialTalents.length).toBeGreaterThan(0);
    // Agency team view displays permanent agency roles (Chef de Projet / Studio Créa) and NOT field talents
    expect(container.textContent).toMatch(/Équipe Agence|Chef de Projet/i);

    const createdMember = atriumActions.createStaffMember({
      fullName: 'Yanis Mansouri',
      role: 'chef_projet',
      customJobTitle: 'Chef de Projet Senior Événementiel',
      roleRank: 3,
      isActive: true,
      status: 'active',
      hireDate: '2026-01-10',
      phoneNumber: '+213 550 77 88 99',
      email: 'yanis.cp@nch-activator.dz',
      contractType: 'cdi',
      salary: 145000,
      paymentDay: 28,
      paymentMethod: 'ccp',
      allowedModules: ['pm_cp_projects'],
    });
    expect(createdMember.id).toBeTruthy();

    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });
    expect(container.textContent).toContain('Yanis Mansouri');
    // Field talents store remains untouched by agency staff creation
    expect(selectCurrentPmTalentsFromState(getGlobalState()).length).toBe(initialTalents.length);

    // Update & verify ProjectNewBriefModal lists the newly created agency member with localized role
    atriumActions.updateStaffMember(createdMember.id, { customJobTitle: '' });
    await act(async () => {
      root.render(
        <ScreenFocusProvider>
          <ProjectNewBriefModal isOpen={true} onClose={() => {}} />
        </ScreenFocusProvider>
      );
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });
    expect(dom.doc.body.textContent).toContain('Yanis Mansouri (Chef de Projet)');

    // StaffModal opens cleanly for project_milestone without CCP trap and with agency-specific role labels
    await act(async () => {
      root.render(
        <ScreenFocusProvider>
          <StaffModal
            isOpen={true}
            onClose={() => {}}
            currentCategory="project_milestone"
          />
        </ScreenFocusProvider>
      );
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });
    expect(dom.doc.body.textContent).toMatch(/Chef de Projet|Studio Créa/i);
    expect(dom.doc.body.textContent).not.toContain('CCP requise');

    // Delete works cleanly
    atriumActions.deleteStaffMember(createdMember.id);
    expect(selectCurrentStaffFromState(getGlobalState()).some((m) => m.id === createdMember.id)).toBe(false);
    expect(selectCurrentPmProjectsFromState(getGlobalState()).length).toBeGreaterThan(0);
    expect(capturedErrors).toEqual([]);
  });
});
