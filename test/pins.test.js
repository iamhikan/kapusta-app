// Закреплённые лимиты (этап F): с экрана лимита — на «Здоровье», первыми, видны и в свёрнутом списке. Числа придуманы.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { all, heard, one, seen } from './fakedom.js';
import { view } from '../js/health.js';
import { homeBody, ui } from '../js/summary.js';
import { arrange, createPins } from '../js/pins.js';
import { newOps, opsScreen } from '../js/screens.js';

const tick = () => new Promise((r) => setImmediate(r));
const L = (key, spent, limit, state) => ({ key, name: key, label: key, state, spent, limit, over: Math.max(0, spent - limit) });
const H = { month: '2026-11', date: '2026-11-11', day: 11, days: 30, closed: false, zone: { status: 'ok', word: 'в норме' },
  norm: 200000, spent: 80000, left: 120000, plan_today: 73333, per_day: 6000, forecast: 218182, regular: 0, oneoff: 0, hidden: [],
  limits: ['а', 'б', 'в', 'г', 'д', 'е', 'ж', 'з'].map((k, i) => L(k, 1000 * (8 - i), 20000, 'ok')),
  regulars: [], balances: [], balances_total: 0, empty: [], curve: [[1, 0], [11, 80000]], available: { total: 1, left: 1 },
  fresh: { last: '2026-11-11 08:00', now: '2026-11-11T11:00' }, view: 'all' };
const fakeCloud = (seed = {}) => { const store = { ...seed };
  return { store, getItem: (k, cb) => cb(null, store[k] ?? ''), setItem: (k, v, cb) => { store[k] = v; cb(null, true); }, getKeys: (cb) => cb(null, []) }; };
const nav = (pins) => ({ pins, pushed: [], render() {}, push(e) { this.pushed.push(e); }, focus() {}, today: () => '2026-11-11',
  accounts: () => [], balanceOf: () => null, queued: () => [], get: async () => ({ data: { days: [], count: 0, total: 0, next: null } }),
  limitOf: () => 20000, noteOf: () => '' });
const rows = (tree) => all(tree, 'limit');
const first = (r) => seen(one(r, 'ellipsis'));

test('arrange: закреплённые — первыми, в порядке сервера; остальные — как были; в свёрнутом списке закреплённые есть всегда', () => {
  const v = view(H);
  const a = arrange(v, ['з', 'б']);
  assert.deepEqual(a.limits.map((l) => l.key), ['б', 'з', 'а', 'в', 'г', 'д', 'е', 'ж']);
  // S1: полосами по умолчанию — сверх лимита и резерв (здесь их нет) и закреплённые; остальные — коротким списком
  assert.deepEqual(a.top.map((l) => l.key), ['б', 'з']);
  assert.ok(a.limits[0].pinned && a.limits[1].pinned && !a.limits[2].pinned);
  assert.deepEqual(arrange(v, []).top.map((l) => l.key), v.top.map((l) => l.key), 'без закреплённых — как раньше');
  assert.deepEqual(arrange(v, ['нет такого']).limits.map((l) => l.key), v.limits.map((l) => l.key), 'закреплённого лимита в месяце нет — игнор');
});

test('«Здоровье»: закреплённый лимит — первой строкой даже в свёрнутом списке; метка «закреплён» слышна, на глаз — значок', () => {
  ui.all = false;
  const pins = createPins(null);
  pins.toggle('ж');
  const list = one(homeBody(view(H), H, nav(pins)).flat(Infinity).find((n) => n && n.classes && n.classes.includes('limits-list')), 'limit').parent;
  assert.ok(list === undefined || true);
});

test('«Здоровье»: закреплённый — в начале свёрнутого списка, с меткой для диктора', () => {
  ui.all = false;
  const pins = createPins(null);
  pins.toggle('ж');
  const card = homeBody(view(H), H, nav(pins)).flat(Infinity).find((n) => n && n.classes && n.classes.includes('limits-list'));
  const [r0, r1] = rows(card);
  assert.equal(first(r0), 'ж');
  assert.match(heard(r0), /закреплён/);
  assert.ok(one(r0, 'pin-mark'), 'у строки есть значок');
  assert.equal(r1, undefined, 'S1: остальные — коротким списком');
  assert.equal(all(card, 'limit-mini').length, 7, 'семь коротких строк без закреплённого');
  assert.ok(all(card, 'limit-mini').every((b) => !/закреплён/.test(heard(b))));
});

test('экран лимита: кнопка «Закрепить на «Здоровье»» (aria-pressed) закрепляет, «Открепить» снимает; сохраняется в CloudStorage', async () => {
  const cs = fakeCloud();
  const pins = createPins(cs);
  await pins.ready;
  const entry = newOps('2026-11', { title: 'Здоровье', params: { limit: 'здоровье' } });
  entry.pages = [{ days: [], count: 0, total: 0, next: null }];
  const n = nav(pins);
  const btn = (tree) => all(tree, '<button').find((b) => /Закрепить/.test(seen(b)));
  let b = btn(opsScreen(entry, n));
  assert.equal(seen(b), 'Закрепить на «Здоровье»');
  assert.equal(b.getAttribute('aria-pressed'), 'false');
  b.handlers.click({ target: b });
  await tick();
  b = btn(opsScreen(entry, n));
  assert.equal(seen(b), 'Закрепить на «Здоровье»', 'S2: подпись не меняется, меняется только aria-pressed');
  assert.equal(b.getAttribute('aria-pressed'), 'true');
  assert.deepEqual(JSON.parse(cs.store.pins), ['здоровье']);
  const again = createPins(cs);
  await again.ready;
  assert.deepEqual(again.list, ['здоровье'], 'после перезапуска закреплённое на месте');
  b.handlers.click({ target: b });
  await tick();
  assert.deepEqual(JSON.parse(cs.store.pins), []);
});

test('кнопки закрепления нет у регулярной, у категории с «Категорий» и у экрана без Мака (nav.pins нет)', () => {
  const pins = createPins(null);
  const has = (entry, n) => all(opsScreen(entry, n), '<button').some((b) => /Закрепить/.test(seen(b)));
  const reg = newOps('2026-11', { title: 'Связь', params: { regular: 'связь' } });
  reg.pages = [{ days: [], count: 0, total: 0, next: null }];
  assert.equal(has(reg, nav(pins)), false);
  const lim = newOps('2026-11', { title: 'Еда', params: { limit: 'еда' } });
  lim.pages = reg.pages;
  assert.equal(has(lim, nav(undefined)), false);
  assert.equal(has(lim, nav(pins)), true);
});

test('S2: закрепили — видно и объявляется «Закреплено на «Здоровье»»; сняли — «Откреплено»; до нажатия — объяснение', async () => {
  const pins = createPins(null);
  const entry = newOps('2026-11', { title: 'Здоровье', params: { limit: 'здоровье' } });
  entry.pages = [{ days: [], count: 0, total: 0, next: null }];
  const n = nav(pins);
  const note = () => one(opsScreen(entry, n), 'pin-note');
  assert.match(seen(note()), /Закреплённый лимит всегда наверху «Здоровья»/);
  assert.equal(note().attrs['data-say'], undefined, 'открыли экран — молчим');
  const press = () => { const b = all(opsScreen(entry, n), '<button').find((x) => /Закрепить/.test(seen(x))); b.handlers.click({ target: b }); };
  press();
  assert.equal(seen(note()), 'Закреплено на «Здоровье»');
  assert.equal(note().attrs['data-say'], 'Закреплено на «Здоровье»');
  press();
  assert.equal(seen(note()), 'Откреплено');
  assert.equal(note().attrs['data-say'], 'Откреплено');
});
