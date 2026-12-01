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
