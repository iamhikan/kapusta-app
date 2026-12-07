// Приложение целиком (М4, js/shell.js createApp) на поддельной странице: открытие, вкладки, карточка и «Назад», снимок без
// Мака, очередь смен категории. Проверяем то, что видит человек и что уходит на Мак. Числа в тестах придуманы.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { byKey, page, seen, settle } from './appdom.js';
import { createApp } from '../js/shell.js';
import { key, pack } from '../js/snapshot.js';

const L = (key_, spent, limit, state) => ({ key: key_, name: key_, label: key_, state, spent, limit, over: Math.max(0, spent - limit) });
const HEALTH = {
  month: '2026-11', date: '2026-11-20', day: 20, days: 30, closed: false, view: 'all',
  zone: { status: 'ok', word: 'в норме' }, norm: 200000, spent: 80000, left: 120000, plan_today: 133333, per_day: 12000,
  regular: 0, oneoff: 0, limits: [L('продукты', 30000, 60000, 'ok')], balances: [], empty: [], curve: [[1, 2000], [20, 80000]],
  forecast: 120000, fresh: { last: '2026-11-20 08:11', now: '2026-11-20T12:00' },
};
const OPS = { days: [{ date: '2026-11-19', sum: 1200, ops: [{ ref: 'add:1', date: '2026-11-19', where: 'Кофейня', what: '', kind: 'spend',
  cats: ['рестораны'], src: 'нал Алексея', amount: { number: 1200, currency: 'RSD' }, rsd: 1200, receipt: false, source: '', by: 'Алексей' }] }],
total: 1200, count: 1, next: null };
const CARD = { ...OPS.days[0].ops[0], postings: [], change: null, similar: [], refs: ['add:1'] };
const ROUTES = [[/^\/api\/health/, { status: 200, body: HEALTH }], [/^\/api\/tx\?/, { status: 200, body: OPS }],
  [/^\/api\/tx\/add%3A1$/, { status: 200, body: CARD }], [/^\/api\/theme/, { status: 200, body: {} }]];

async function open(opts = {}) {
  const p = page({ routes: ROUTES, ...opts });
  createApp(p.deps).start();
  await settle();
  return p;
}

test('М4: открытие — «Здоровье» месяца с Мака, «Назад» Telegram скрыта; вне Telegram — экран «откройте из Telegram»', async () => {
  const p = await open();
  assert.ok(p.calls.some((c) => c.path === '/api/health?envelopes=1'));
  assert.match(seen(p.root), /Ноябрь 2026/);
  assert.equal(p.back.visible, false);
  const out = page({ routes: ROUTES, initData: '' });
  createApp(out.deps).start();
  assert.match(seen(out.root), /Telegram/);
});

test('М4: «Операции» → карточка → «Назад» Telegram: список на месте, фокус на строке, кнопка «Назад» скрыта', async () => {
  const p = await open();
  byKey(p.root, 'tab:ops').click();
  await settle();
  byKey(p.root, 'op:add:1').focus();
  byKey(p.root, 'op:add:1').click();
  await settle();
  assert.equal(p.back.visible, true);
  assert.match(seen(p.root), /Кофейня/);
  p.back.click();
  await settle();
  assert.equal(p.back.visible, false);
  assert.ok(byKey(p.root, 'op:add:1'), 'список «Операций» на месте');
  assert.equal(globalThis.document.activeElement.getAttribute('data-focus'), 'op:add:1');
});

test('М4: Мак молчит — снимок «Здоровья» из CloudStorage с плашкой «Мак не ответил»; снимка нет — экран «Здоровье не загрузилось»', async () => {
  const down = [[/^\/api\/health/, 'down']];
  const p = await open({ routes: down, cloud: { [key('2026-11')]: pack(HEALTH) } });
  assert.match(seen(p.root), /Свежие данные не загрузились: Мак не ответил\. Данные на 20 ноября/);
  assert.match(seen(p.root), /Ноябрь 2026/);
  assert.ok(byKey(p.root, 'retry'), '«Повторить» на плашке');
  const none = await open({ routes: down });
  assert.match(seen(none.root), /Здоровье не загрузилось Мак не ответил/);
  assert.doesNotMatch(seen(none.root), /Ноябрь 2026/, 'без снимка — без месяца');
});

const JOB = { id: 'j1', ref: 'add:1', n: null, was: ['Expenses:Family:Restaurants'], to: 'Expenses:Family:Food',
  from: 'рестораны', toName: 'продукты', what: 'Кофейня', at: '2026-11-19T10:00:00' };

test('М4: смена категории из очереди CloudStorage уходит при открытии, как только Капуста ответила; очередь пустеет', async () => {
  const p = await open({ routes: [[/\/category$/, { status: 200, body: { card: CARD } }], ...ROUTES],
    cloud: { recat_queue: JSON.stringify([JOB]) } });
  const sent = p.calls.filter((c) => c.method === 'POST' && /\/category$/.test(c.path));
  assert.deepEqual(sent.map((c) => [c.path, c.body]), [['/api/tx/add%3A1/category',
    { was: JOB.was, to: JOB.to, id: 'j1' }]]);
  assert.equal(p.store.recat_queue, '[]');
});

// М17 (фаза 6, М7): смена ждала в очереди, а при отправке fin отказал (4xx) — было: очередь молча убирала её, человек не
// узнавал, что смена не прошла. Теперь при открытии — плашка «Не сменили …» словами fin, «Понятно» её убирает
test('М17: смену из очереди fin отклонил — при открытии плашка «Не сменили» словами fin; «Понятно» убирает', async () => {
  const p = await open({ routes: [[/\/category$/, { status: 400, body: { error: 'нельзя сменить категорию у этой записи' } }], ...ROUTES],
    cloud: { recat_queue: JSON.stringify([JOB]) } });
  assert.equal(p.store.recat_queue, '[]', 'отказ не повторяем');
  assert.match(seen(p.root), /Не сменили «Кофейня» на «продукты»: нельзя сменить категорию у этой записи\./);
  assert.match(p.say.textContent, /Не сменили «Кофейня»/);
  byKey(p.root, 'refused:ok').click();
  await settle();
  assert.doesNotMatch(seen(p.root), /Не сменили/);
  assert.match(seen(p.root), /Ноябрь 2026/);
});

// М9: «сегодня» страницы — дата Мака (date из «Здоровья» идущего месяца), а не телефона: телефон в другом поясе или с
// неверными часами открывал «Операции» прошлого месяца, когда «Здоровье» уже показывало новый
test('М9: «сегодня» — дата Мака: на телефоне ещё 30 ноября, на Маке 1 декабря — «Операции» декабря', async () => {
  const dec = { ...HEALTH, month: '2026-12', date: '2026-12-01', day: 1, days: 31 };
  const p = await open({ now: '2026-11-30T23:30:00', routes: [[/^\/api\/health/, { status: 200, body: dec }], ...ROUTES] });
  assert.match(seen(p.root), /Декабрь 2026/);
  byKey(p.root, 'tab:ops').click();
  await settle();
  const tx = p.calls.filter((c) => c.path.startsWith('/api/tx?'));
  assert.match(tx.at(-1).path, /from=2026-12-01/);
  assert.match(seen(p.root), /Декабрь 2026/);
});

// М9: долистали до «Показать ещё» — следующие 50 сами (IntersectionObserver). Было: новый наблюдатель на каждую перерисовку,
// прежние не отключались и держали старые экраны
test('М9: подгрузка при прокрутке — один живой наблюдатель на список, сколько бы раз экран ни перерисовывался', async () => {
  const live = new Set();
  globalThis.IntersectionObserver = class { constructor(cb) { this.cb = cb; live.add(this); } observe() {} disconnect() { live.delete(this); } };
  try {
    const p = await open({ routes: [[/^\/api\/tx\?/, { status: 200, body: { ...OPS, next: 'c50' } }], ...ROUTES] });
    byKey(p.root, 'tab:ops').click();
    await settle();
    for (let i = 0; i < 3; i += 1) { byKey(p.root, 'transfers').click(); await settle(); }
    assert.ok(byKey(p.root, 'ops-more'), 'есть «Показать ещё»');
    assert.equal(live.size, 1);
  } finally {
    delete globalThis.IntersectionObserver;
  }
});

// М9: страница открыта через полночь — дата Мака из прошлого ответа устарела: «сегодня» снова идёт за телефоном
test('М9: на телефоне наступил новый день после ответа Мака — «сегодня» идёт за телефоном', async () => {
  const p = await open({ now: '2026-11-30T23:50:00', routes: [[/^\/api\/health/, { status: 200, body: { ...HEALTH, month: '2026-11', date: '2026-11-30', day: 30 } }], ...ROUTES] });
  p.clock.now = '2026-12-01T00:10:00';
  byKey(p.root, 'tab:ops').click();
  await settle();
  assert.match(p.calls.filter((c) => c.path.startsWith('/api/tx?')).at(-1).path, /from=2026-12-01/);
});

// правка 7 (М13: было — тест читал исходник app.js): на iOS :active у кнопок срабатывает, только если на странице есть
// слушатель touchstart; пассивный — прокрутку не тормозит
test('правка 7: у открытой страницы есть пассивный слушатель touchstart (нажатие видно на iOS)', async () => {
  const p = await open();
  const doc = p.deps.doc;
  assert.ok((doc.handlers.touchstart || []).some((x) => x.opts && x.opts.passive));
});

// М4 (было: a11y.test копировал back() — так закрывает app.js): лист закрывают настоящие «Назад» Telegram и Escape
const press = (p, key) => {
  for (const { fn } of p.deps.doc.handlers.keydown || []) {
    fn({ key, target: globalThis.document.activeElement, altKey: false, metaKey: false, ctrlKey: false, shiftKey: false, preventDefault() {} });
  }
};
const focusKey = () => (globalThis.document.activeElement ? globalThis.document.activeElement.getAttribute('data-focus') : null);

test('М4: лист «Фильтры» закрывают «Назад» Telegram и Escape — фокус возвращается на «Фильтры»', async () => {
  const p = await open();
  byKey(p.root, 'tab:ops').click();
  await settle();
  byKey(p.root, 'filters').focus();
  byKey(p.root, 'filters').click();
  await settle();
  assert.ok(p.root.querySelector('.sheet-back'), 'лист открыт');
  assert.equal(p.back.visible, true);
  assert.equal(focusKey(), 'sheet');
  p.back.click();
  await settle();
  assert.equal(p.root.querySelector('.sheet-back'), null);
  assert.equal(focusKey(), 'filters');
  assert.equal(p.back.visible, false);
  byKey(p.root, 'filters').click();
  await settle();
  press(p, 'Escape');
  await settle();
  assert.equal(p.root.querySelector('.sheet-back'), null);
  assert.equal(focusKey(), 'filters');
});

// Найдено на этапе front: «Назад» во время «Меняем…» закрывал карточку, а удачная смена потом сбрасывала список под ней —
// «Операции» оставались скелетом загрузки без запроса, пока человек сам не сменит фильтр или вкладку
test('смену категории дождались уже на «Операциях» («Назад» во время «Меняем…») — список грузится заново, не скелет', async () => {
  const R = 'Expenses:Family:Restaurants';
  const F = 'Expenses:Family:Food';
  const card = { ...CARD, change: { accounts: [R], choices: [{ name: 'рестораны', account: R }, { name: 'продукты', account: F }] } };
  let done;
  const posted = new Promise((r) => { done = r; });
  const p = await open({ routes: [[/\/category$/, () => posted], [/^\/api\/tx\/add%3A1$/, { status: 200, body: card }], ...ROUTES] });
  byKey(p.root, 'tab:ops').click();
  await settle();
  byKey(p.root, 'op:add:1').click();
  await settle();
  byKey(p.root, 'recat').click();
  byKey(p.root, `cat:${F}`).click();
  byKey(p.root, 'sheet:submit').click();
  await settle();
  p.back.click();
  await settle();
  const before = p.calls.filter((c) => c.path.startsWith('/api/tx?')).length;
  done({ status: 200, body: { card: { ...card, cats: ['продукты'], change: { ...card.change, accounts: [F] } } } });
  await settle();
  assert.ok(p.calls.filter((c) => c.path.startsWith('/api/tx?')).length > before, 'список запрошен заново');
  assert.ok(byKey(p.root, 'op:add:1'), 'строки на месте, не скелет');
});

// Алексей 07.12.2026: «Траты по дням» в декабре открывались за ноябрь. «По дням» берёт месяц периода «Категорий», а
// «Категории» при запуске брали сохранённый период целиком — ноябрь, открытый в ноябре. Теперь сохранённое — вид периода
// (решение 30): текущий месяц, квартал, год, неделя; свой период — как был
test('запуск в декабре: сохранён ноябрь — «Категории» открывают декабрь; год — текущий год; свой период — как был', async () => {
  const dec = { ...HEALTH, month: '2026-12', date: '2026-12-07', day: 7, days: 31 };
  const catsFrom = async (saved) => {
    const p = await open({ now: '2026-12-07T10:00:00', routes: [[/^\/api\/health/, { status: 200, body: dec }], ...ROUTES],
      local: { 'kapusta.period': JSON.stringify(saved) } });
    byKey(p.root, 'tab:cats').click();
    await settle();
    const c = p.calls.filter((x) => x.path.startsWith('/api/categories?')).at(-1);
    return c && new URLSearchParams(c.path.split('?')[1]);
  };
  const nov = await catsFrom({ kind: 'month', from: '2026-11-01', to: '2026-11-30' });
  assert.deepEqual([nov.get('from'), nov.get('to')], ['2026-12-01', '2026-12-31']);
  const year = await catsFrom({ kind: 'year', from: '2025-01-01', to: '2025-12-31' });
  assert.deepEqual([year.get('from'), year.get('to')], ['2026-01-01', '2026-12-31']);
  const own = await catsFrom({ kind: 'custom', from: '2026-11-10', to: '2026-11-20' });
  assert.deepEqual([own.get('from'), own.get('to')], ['2026-11-10', '2026-11-20']);
});
