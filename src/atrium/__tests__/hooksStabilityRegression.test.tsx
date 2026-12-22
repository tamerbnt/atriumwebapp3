import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { setPhase2_5EnabledForTests } from '../../config/featureFlags';
import {
  atriumActions,
  getGlobalState,
  loginWithPinAction,
  setActivePmRoleAction,
  setLanguageAction,
  switchBusinessAction,
} from '../../services/store';
import { ScreenFocusProvider } from '../../components/ui/kinetic/ScreenFocusContext';
import { UniversalDataCollection } from '../../components/ui/collection/UniversalDataCollection';
import { ProjectClientsView } from '../../components/screens/project/ProjectClientsView';
import { ProjectDirectionView } from '../../components/screens/project/ProjectDirectionView';
import { RealEstateClientsView } from '../../components/screens/realestate/RealEstateClientsView';
import { WorkspaceScreen } from '../../components/common/workspace/WorkspaceScreen';
import { GymFrontDeskKiosk } from '../../components/screens/membership/GymFrontDeskKiosk';
import { setCachedVerticalClients } from '../../lib/supabase/services/verticalClientsService';

/* ------------------------------------------------------------------ */
/* Minimal pure-JS DOM shim for React 19 createRoot + event bubbling  */
/* ------------------------------------------------------------------ */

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
  get firstChild(): MiniNode | null {
    return this.childNodes[0] || null;
  }
  get lastChild(): MiniNode | null {
    return this.childNodes[this.childNodes.length - 1] || null;
  }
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
    if (!refChild) {
      this.childNodes.push(child);
    } else {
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
      if (entry.fn === fn && entry.capture === capture) {
        set.delete(entry);
      }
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
    // Capture phase (top-down)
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
    // Bubble phase (bottom-up)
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
  get nodeValue() {
    return this.data;
  }
  set nodeValue(v: string) {
    this.data = String(v ?? '');
  }
  get textContent() {
    return this.data;
  }
  set textContent(v: string) {
    this.data = String(v ?? '');
  }
}

class MiniComment extends MiniNode {
  data: string;
  constructor(data: string) {
    super(8, '#comment');
    this.data = data;
  }
  get nodeValue() {
    return this.data;
  }
  set nodeValue(v: string) {
    this.data = String(v ?? '');
  }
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

  get id() {
    return this.attributes.get('id') || '';
  }
  set id(v: string) {
    this.setAttribute('id', v);
  }
  get className() {
    return this.attributes.get('class') || '';
  }
  set className(v: string) {
    this.setAttribute('class', String(v ?? ''));
  }
  get value() {
    return this._value;
  }
  set value(v: any) {
    this._value = String(v ?? '');
  }
  get options(): MiniElement[] {
    return this.querySelectorAll('option');
  }
  get innerHTML() {
    return '';
  }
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
  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }
  hasAttribute(name: string): boolean {
    return this.attributes.has(name);
  }
  removeAttribute(name: string) {
    this.attributes.delete(name);
    if (name === 'disabled') this.disabled = false;
  }
  getBoundingClientRect() {
    return { top: 20, left: 20, right: 220, bottom: 64, width: 200, height: 44, x: 20, y: 20, toJSON: () => ({}) };
  }
  focus() {
    if (this.ownerDocument) this.ownerDocument.activeElement = this;
  }
  blur() {}
  scrollIntoView() {}
  click() {
    this.dispatchEvent(new MiniEvent('click', { bubbles: true, cancelable: true }));
  }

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

  createElement(tag: string) {
    const el = new MiniElement(tag);
    el.ownerDocument = this;
    return el;
  }
  createElementNS(ns: string, tag: string) {
    const el = new MiniElement(tag, ns);
    el.ownerDocument = this;
    return el;
  }
  createTextNode(text: string) {
    const t = new MiniText(text);
    t.ownerDocument = this;
    return t;
  }
  createComment(text: string) {
    const c = new MiniComment(text);
    c.ownerDocument = this;
    return c;
  }
  createDocumentFragment() {
    const f = new MiniFragment();
    f.ownerDocument = this;
    return f;
  }
  querySelector(selector: string) {
    return this.documentElement.querySelector(selector);
  }
  querySelectorAll(selector: string) {
    return this.documentElement.querySelectorAll(selector);
  }
  getElementById(id: string) {
    return this.querySelector(`#${id}`);
  }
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
    if (!set) {
      set = new Set();
      winListeners.set(type, set);
    }
    set.add(fn);
  };
  win.removeEventListener = (type: string, fn: any) => {
    winListeners.get(type)?.delete(fn);
  };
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
  win.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  win.IntersectionObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  win.MutationObserver = class {
    observe() {}
    disconnect() {}
    takeRecords() { return []; }
  };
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
  win.getComputedStyle = () => ({
    getPropertyValue: () => '',
    transform: 'none',
    transitionDuration: '0s',
  });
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

/* ------------------------------------------------------------------ */
/* Live React 19 multi-render regression tests                        */
/* ------------------------------------------------------------------ */

describe('Rules-of-Hooks live React 19 regression suite', () => {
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
      onCaughtError: (err) => {
        capturedErrors.push(String((err as any)?.stack || err));
      },
      onUncaughtError: (err) => {
        capturedErrors.push(String((err as any)?.stack || err));
      },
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

  it('UniversalDataCollection transitions cleanly between skeleton, populated, and empty without hook-order mismatch', async () => {
    const columns = [
      { key: 'name', header: 'Name' },
      { key: 'status', header: 'Status' },
    ];
    const sampleItems = [
      { id: 'c1', name: 'Cevital Agro', status: 'Active' },
      { id: 'c2', name: 'Ooredoo Algeria', status: 'Active' },
    ];

    await act(async () => {
      root.render(
        <UniversalDataCollection
          items={[]}
          isLoading={true}
          keyExtractor={(it: any) => it.id}
          columns={columns}
          title="Clients"
        />
      );
    });

    await act(async () => {
      root.render(
        <UniversalDataCollection
          items={sampleItems}
          isLoading={false}
          keyExtractor={(it: any) => it.id}
          columns={columns}
          title="Clients"
        />
      );
    });

    await act(async () => {
      root.render(
        <UniversalDataCollection
          items={[]}
          isLoading={false}
          keyExtractor={(it: any) => it.id}
          columns={columns}
          title="Clients"
        />
      );
    });

    expect(capturedErrors).toEqual([]);
    expect(container.textContent.length).toBeGreaterThan(0);
  });

  it('ProjectClientsView (direction role) opens CRM slide-in drawer and switches all drawer + CRM 360 tabs without hook errors', async () => {
    await act(async () => {
      root.render(
        <ScreenFocusProvider>
          <ProjectClientsView />
        </ScreenFocusProvider>
      );
    });

    // Wait for async fetchClients effect inside VerticalClientsWorkspace
    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });

    const rows = container.querySelectorAll('[role="listitem"]');
    expect(rows.length).toBeGreaterThan(0);

    // Click first client row to open slide-in drawer
    await act(async () => {
      rows[0].click();
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });

    // Portal renders inside dom.doc.body
    const drawerTabs = dom.doc.body.querySelectorAll('[role="tab"], button');
    const crmTab = drawerTabs.find((el) => /360|CRM/i.test(el.textContent));
    expect(crmTab).toBeTruthy();

    await act(async () => {
      crmTab!.click();
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 60));
    });

    // Verify Customer360Panel actually rendered inside the portal drawer
    expect(dom.doc.body.textContent).toMatch(/RFM|Chronologie|Timeline|Tâches|Tasks/i);

    // Cycle CRM 360° secondary subtabs (Timeline / Tasks / Comms / Vault)
    for (const pattern of [/Tâches|Tasks|المهام/i, /Comms|Échanges|التواصل/i, /Coffre|Vault|المرفقات/i, /Chronologie|Timeline|السجل/i]) {
      const subTab = dom.doc.body
        .querySelectorAll('button, [role="tab"]')
        .find((el) => pattern.test(el.textContent));
      if (subTab) {
        await act(async () => {
          subTab.click();
        });
      }
    }

    // Switch across overview / records / billing / crm360 tabs in drawer
    for (const pattern of [/Aperçu|Overview|نظرة/i, /Dossiers|Records|السجلات/i, /Facturation|Billing|الفوترة/i, /360|CRM/i]) {
      const drawerTab = dom.doc.body
        .querySelectorAll('[role="tab"], button')
        .find((el) => pattern.test(el.textContent));
      if (drawerTab) {
        await act(async () => {
          drawerTab.click();
        });
      }
    }

    // Switch to a second client row while drawer is open
    if (rows.length > 1) {
      await act(async () => {
        rows[1].click();
      });
      await act(async () => {
        await new Promise((r) => setTimeout(r, 30));
      });
    }

    // Close drawer via close button if present
    const closeBtn = dom.doc.body
      .querySelectorAll('button')
      .find((el) => /Fermer|Close|إغلاق/i.test(el.getAttribute('aria-label') || el.textContent));
    if (closeBtn) {
      await act(async () => {
        closeBtn.click();
      });
    }

    expect(capturedErrors).toEqual([]);
    expect(dom.doc.body.textContent.length).toBeGreaterThan(100);
  });

  it('RealEstateClientsView (direction role) opens CRM slide-in drawer and cycles CRM 360 tabs without hook errors', async () => {
    const reBiz = getGlobalState().businesses.find((b) => b.category === 'real_estate');
    expect(reBiz).toBeTruthy();
    if (reBiz) {
      switchBusinessAction(reBiz.id);
      setCachedVerticalClients('re_clients', reBiz.id, [
        {
          id: 're_cli_1',
          accountId: getGlobalState().account?.id || 'acc_1',
          businessId: reBiz.id,
          branchId: getGlobalState().currentBranchId || '',
          fullName: 'Karim Benali',
          clientRole: 'Buyer',
          phone: '0550112233',
          email: 'karim@example.dz',
          wilayaCode: '16',
          balanceCentimes: 0,
          loyaltyPoints: 0,
          lifecycleStage: 'customer',
          rfmTier: 'loyal',
          tags: ['CNEP'],
          meta: { budget_dzd: 25000000, financing_mode: 'CNEP' },
          version: 1,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ]);
    }
    atriumActions.setActiveRealEstateRole('direction');

    await act(async () => {
      root.render(
        <ScreenFocusProvider>
          <RealEstateClientsView />
        </ScreenFocusProvider>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });

    const rows = container.querySelectorAll('[role="listitem"]');
    expect(rows.length).toBeGreaterThan(0);

    await act(async () => {
      rows[0].click();
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });

    const crmTab = dom.doc.body
      .querySelectorAll('[role="tab"], button')
      .find((el) => /360|CRM/i.test(el.textContent));
    expect(crmTab).toBeTruthy();

    await act(async () => {
      crmTab!.click();
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 60));
    });

    expect(dom.doc.body.textContent).toMatch(/RFM|Chronologie|Timeline|Tâches|Tasks/i);
    expect(capturedErrors).toEqual([]);
  });

  it('ProjectDirectionView (direction role) mounts projects tab and opens project inspector drawer cleanly', async () => {
    await act(async () => {
      root.render(
        <ScreenFocusProvider>
          <ProjectDirectionView initialTab="projects" />
        </ScreenFocusProvider>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });

    const projRows = container.querySelectorAll('[role="listitem"]');
    expect(projRows.length).toBeGreaterThan(0);

    await act(async () => {
      projRows[0].click();
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });

    const dirDrawerTabs = dom.doc.body.querySelectorAll('[role="tab"]');
    for (const t of dirDrawerTabs) {
      await act(async () => {
        t.click();
      });
    }

    expect(capturedErrors).toEqual([]);
    expect(dom.doc.body.textContent.length).toBeGreaterThan(100);
  });

  it('WorkspaceScreen transitions cleanly when role access changes', async () => {
    setActivePmRoleAction('crea');
    await act(async () => {
      root.render(
        <ScreenFocusProvider>
          <WorkspaceScreen />
        </ScreenFocusProvider>
      );
    });

    await act(async () => {
      setActivePmRoleAction('direction');
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });

    expect(capturedErrors).toEqual([]);
    expect(container.textContent.length).toBeGreaterThan(50);
  });

  it('GymFrontDeskKiosk renders header above tabs and Vendre Pass Séance opens modal on Pass Journée tab', async () => {
    const gymBiz = getGlobalState().businesses.find((b) => b.category === 'membership_session');
    if (gymBiz) {
      switchBusinessAction(gymBiz.id);
    }
    setLanguageAction('fr');

    await act(async () => {
      root.render(
        <ScreenFocusProvider>
          <GymFrontDeskKiosk />
        </ScreenFocusProvider>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });

    const tabs = Array.from(container.querySelectorAll('[role="tab"]')) as any[];
    const dayPassTab = tabs.find((el) => (el.textContent || '').includes('Pass Journée'));
    expect(dayPassTab).toBeTruthy();
    if (!dayPassTab) throw new Error('Expected Pass Journée tab');

    await act(async () => {
      dayPassTab.click();
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 260));
    });

    expect(container.querySelector('[data-testid="gym-day-passes-log"]')).toBeTruthy();

    const buttons = Array.from(container.querySelectorAll('button')) as any[];
    const sellBtn = buttons.find((el) => (el.textContent || '').includes('Vendre Pass Séance'));
    expect(sellBtn).toBeTruthy();
    if (!sellBtn) throw new Error('Expected Vendre Pass Séance button');

    await act(async () => {
      sellBtn.click();
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });

    const walkInForm = dom.doc.body.querySelector('#gym-walkin-form');
    expect(walkInForm).toBeTruthy();
    expect(capturedErrors).toEqual([]);
  });
});
