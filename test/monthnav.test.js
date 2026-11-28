// R2: одна шапка месяца на всех экранах — стрелки с именами, заголовок, подпись, имя вкладки, «?».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { all, one, seen } from './fakedom.js';
import { monthNav } from '../js/monthnav.js';
import { catsScreen, newCats } from '../js/catscreen.js';
import { moreScreen } from '../js/more.js';
import { newOps, opsScreen, monthHead } from '../js/screens.js';
import { periodOf } from '../js/period.js';
import { view } from '../js/health.js';
import { stepEntry } from '../js/keys.js';

const labels = (t) => all(t, '<button').map((b) => b.attrs['aria-label']).filter(Boolean);

test('monthNav: заголовок h1 с ключом title, подпись, имя вкладки над ним, стрелки с именами', () => {
  const steps = [];
  const t = monthNav({ title: 'Ноябрь 2026', sub: '1–28 ноября', kicker: 'Операции', step: (d) => steps.push(d) });
  assert.equal(t.classes.includes('month'), true);
  assert.equal(seen(one(t, 'month-kicker')), 'Операции');
  const h1 = all(t, '<h1')[0];
  assert.equal(seen(h1), 'Ноябрь 2026');
  assert.equal(h1.attrs['data-focus'], 'title');
  assert.deepEqual(labels(t), ['Прошлый месяц', 'Следующий месяц']);
  const [prev, next] = all(t, '<button');
  prev.handlers.click({}); next.handlers.click({});
  assert.deepEqual(steps, [-1, 1]);
});

test('monthNav: у текущего месяца «вперёд» неактивна, в снимке неактивны обе; период — «Прошлый период»', () => {
  const [p1, n1] = all(monthNav({ title: 'x', canNext: false, step() {} }), '<button');
  assert.equal(p1.attrs.disabled, undefined);
  assert.notEqual(n1.attrs.disabled, undefined);
  const [p2, n2] = all(monthNav({ title: 'x', locked: true, step() {} }), '<button');
  assert.notEqual(p2.attrs.disabled, undefined);
  assert.notEqual(n2.attrs.disabled, undefined);
  assert.deepEqual(labels(monthNav({ title: 'x', word: 'период', step() {} })), ['Прошлый период', 'Следующий период']);
});

const nav = { today: () => '2026-11-26', accounts: () => [], balanceOf: () => null, queued: () => [], render() {}, focus() {}, push() {},
  get: async () => ({ data: null }), health: () => null };

test('«Операции»: шапка месяца — та же, с именем вкладки; стрелки листают месяц; чипа-месяца в ряду фильтров нет', () => {
  const e = newOps('2026-11');
  e.pages = [{ days: [], total: 0, count: 0, next: null }];
  const t = opsScreen(e, nav);
  const head = one(t, 'month');
  assert.ok(head, 'шапка .month');
  assert.equal(seen(one(head, 'month-kicker')), 'Операции');
  assert.equal(seen(all(head, '<h1')[0]), 'Ноябрь 2026');
  assert.equal(one(t, 'chip-month'), null);
});

test('«Категории»: шапка — тот же компонент; вкладка названа', () => {
  const e = newCats(periodOf('month', '2026-11-10'));
  const t = catsScreen(e, nav);
  const head = one(t, 'month');
  assert.equal(seen(one(head, 'month-kicker')), 'Категории');
  assert.deepEqual(labels(head).slice(0, 2), ['Прошлый период', 'Следующий период']);
});

test('«Бюджет»: у шапки есть стрелки месяца, вперёд у текущего месяца неактивна', () => {
  const e = { kind: 'budget', month: '2026-11', data: null, error: null };
  const t = moreScreen(e, nav);
  const head = one(t, 'month');
  assert.deepEqual(labels(head).slice(0, 2), ['Прошлый месяц', 'Следующий месяц']);
  assert.notEqual(all(head, '<button')[1].attrs.disabled, undefined);
});

test('клавиши ← → на «Бюджете» листают месяц и называют новый', () => {
  const e = { kind: 'budget', month: '2026-11' };
  const loaded = [];
  const said = stepEntry(e, -1, { today: () => '2026-11-26', nav: {}, loadMore: (x) => loaded.push(x.month) });
  assert.equal(said, 'Октябрь 2026');
  assert.deepEqual(loaded, ['2026-10']);
  assert.equal(stepEntry({ kind: 'budget', month: '2026-11' }, 1, { today: () => '2026-11-26', loadMore() {} }), null);
});
