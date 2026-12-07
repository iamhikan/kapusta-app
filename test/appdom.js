// Поддельная страница для приложения целиком (js/shell.js, createApp): DOM с поиском по ключу data-focus, окно, Telegram
// WebApp (BackButton, CloudStorage в памяти, initData) и fetch по таблице ответов. Числа в тестах придуманы.
class El {
  constructor(tag) {
    this.tag = tag; this.attrs = {}; this.kids = []; this.style = { removeProperty() {}, setProperty() {} }; this.parent = null;
    this.handlers = {}; this.dataset = {};
  }
  get tagName() { return this.tag.toUpperCase(); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  removeAttribute(k) { delete this.attrs[k]; }
  hasAttribute(k) { return k in this.attrs; }
  addEventListener(ev, fn) { (this.handlers[ev] ||= []).push(fn); }
  click() { if (!this.disabled) for (const fn of this.handlers.click || []) fn({ target: this, currentTarget: this }); }
  append(...kids) {
    for (const kid of kids) {
      if (kid instanceof El) {
        if (kid.parent) kid.parent.kids = kid.parent.kids.filter((x) => x !== kid);
        kid.parent = this;
      }
      this.kids.push(kid);
    }
  }
  replaceChildren(...kids) {
    for (const k of this.kids) if (k instanceof El) k.parent = null;
    this.kids = [];
    this.append(...kids);
  }
  get isConnected() { return true; }
  get children() { return this.kids.filter((k) => k instanceof El); }
  contains(el) { for (let e = el; e; e = e.parent) if (e === this) return true; return false; }
  matches(sel) {
    const m = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(sel);
    if (m) return m[2] === undefined ? this.hasAttribute(m[1]) : this.getAttribute(m[1]) === m[2];
    if (sel.startsWith('#')) return this.attrs.id === sel.slice(1);
    return sel.startsWith('.') ? this.classes.includes(sel.slice(1)) : this.tag === sel;
  }
  closest(sel) { for (let e = this; e instanceof El; e = e.parent) if (e.matches(sel)) return e; return null; }
  querySelectorAll(sel) { const out = []; walk(this, (e) => { if (e !== this && e.matches(sel)) out.push(e); }); return out; }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  get disabled() { return this.hasAttribute('disabled'); }
  focus() { globalThis.document.activeElement = this; }
  scrollIntoView() {}
  set value(v) { this.attrs.value = v; }
  get value() { return this.attrs.value; }
  get textContent() { return text(this).join(''); }
  set textContent(t) { this.kids = t ? [t] : []; }
  get classes() { return (this.attrs.class || '').split(/\s+/); }
}
const walk = (el, fn) => {
  if (!(el instanceof El)) return;
  fn(el);
  el.kids.forEach((k) => walk(k, fn));
};
const text = (el) => (typeof el === 'string' ? [el] : el.kids.flatMap(text));

// видимый текст экрана: без aria-hidden и .sr, через пробел
export function seen(el) {
  if (typeof el === 'string') return el;
  if (!(el instanceof El) || el.attrs['aria-hidden'] === 'true' || el.classes.includes('sr')) return '';
  return el.kids.map(seen).join(' ').replace(/\s+/g, ' ');
}
export const byKey = (root, key) => root.querySelector(`[data-focus="${key}"]`);

// дождаться, пока отработают обещания (ответы fetch, CloudStorage)
export const settle = async (n = 60) => { for (let i = 0; i < n; i += 1) await new Promise((r) => setImmediate(r)); };

// routes: [[RegExp пути, ответ | (url, init) => ответ]]; ответ — { status, body } или 'down' (сеть оборвалась).
// Запросы — в calls: { path, method, body }
export function page({ routes = [], cloud = {}, local = {}, initData = 'user=1', now = '2026-11-20T12:00:00', search = '?api=https://mac.tail0.ts.net' } = {}) {
  const doc = { createElement: (t) => new El(t), createElementNS: (_, t) => new El(t), body: new El('body'), activeElement: null,
    documentElement: new El('html'), handlers: {} };
  doc.addEventListener = (ev, fn, opts) => { (doc.handlers[ev] ||= []).push({ fn, opts }); };
  doc.querySelector = (sel) => doc.body.querySelector(sel);
  doc.querySelectorAll = (sel) => doc.body.querySelectorAll(sel);
  const root = new El('main');
  root.attrs.id = 'app';
  const say = new El('div');
  doc.body.append(root, say);
  doc.getElementById = (id) => (id === 'app' ? root : id === 'say' ? say : null);
  globalThis.document = doc;
  const win = { scrollY: 0, scrollTo() {}, getComputedStyle: () => ({ backgroundColor: '' }) };
  const store = { ...cloud };
  const back = { visible: false, click: null };
  const tg = {
    initData, colorScheme: 'light', themeParams: {},
    ready() {}, expand() {}, onEvent() {}, close() { tg.closed = true; }, setHeaderColor() {}, setBackgroundColor() {},
    BackButton: { show() { back.visible = true; }, hide() { back.visible = false; }, onClick(fn) { back.click = fn; } },
    CloudStorage: {
      getItem: (k, cb) => setImmediate(() => cb(null, store[k] ?? '')),
      setItem: (k, v, cb) => setImmediate(() => { store[k] = v; cb(null, true); }),
      removeItem: (k, cb) => setImmediate(() => { delete store[k]; cb(null, true); }),
      getKeys: (cb) => setImmediate(() => cb(null, Object.keys(store))),
    },
  };
  const calls = [];
  const fetch = async (url, init = {}) => {
    const path = url.replace(/^https:\/\/[^/]+/, '');
    calls.push({ path, method: init.method || 'GET', body: init.body ? JSON.parse(init.body) : null });
    const hit = routes.find(([rx]) => rx.test(path));
    let a = hit ? hit[1] : { status: 404, body: { error: 'нет такого адреса' } };
    if (typeof a === 'function') a = await a(path, init);   // ответ может ждать (обещание)
    if (a === 'down') throw new TypeError('Failed to fetch');
    return { status: a.status, ok: a.status >= 200 && a.status < 300, json: async () => a.body };
  };
  const storage = { ...local };   // localStorage телефона: тест кладёт сохранённое заранее
  const ls = { getItem: (k) => storage[k] ?? null, setItem: (k, v) => { storage[k] = String(v); } };
  const clock = { now };   // часы телефона: тест переводит их (clock.now = …)
  return { deps: { doc, win, tg, search, fetch, storage: () => ls, now: () => new Date(clock.now) }, root, say, back, tg, store, calls, clock };
}
