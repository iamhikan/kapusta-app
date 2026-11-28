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
  assert.match(seen(one(head, 'month-kicker')), /^Категории\u00a0· Месяц/, 'T2: вид периода — кнопкой в строке вкладки');
  // P6: точка прилипает к имени вкладки (неразрывный пробел перед ней) — строка не начинается с «·» даже при 200 % текста
  assert.doesNotMatch(seen(one(head, 'month-kicker')), /[^\u00a0]·/);
  assert.deepEqual(labels(head).slice(1, 3), ['Прошлый период, Октябрь 2026', 'Следующий период']);   // S2: имена соседей
});

test('«Бюджет»: у шапки есть стрелки месяца, вперёд у текущего месяца неактивна', () => {
  const e = { kind: 'budget', month: '2026-11', data: null, error: null };
  const t = moreScreen(e, nav);
  const head = one(t, 'month');
  assert.deepEqual(labels(head).slice(0, 2), ['Прошлый месяц, Октябрь 2026', 'Следующий месяц']);   // у текущего вперёд — без имени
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

// S2 (критика ui2: управление 3): стрелки месяца стоят у названия месяца, а не у левого края под «Назад» Telegram
test('S2 monthNav: стрелки и название месяца — один блок .month-unit, не по краям шапки', () => {
  const t = monthNav({ title: 'Здоровье', period: 'Ноябрь 2026', names: ['Октябрь 2026', 'Декабрь 2026'], step() {} });
  const unit = one(t, 'month-unit');
  assert.ok(unit, 'блок есть');
  assert.deepEqual(all(unit, '<button').map((b) => b.attrs['aria-label']), ['Прошлый месяц, Октябрь 2026', 'Следующий месяц, Декабрь 2026']);
  assert.equal(seen(one(unit, 'month-label')), 'Ноябрь 2026');
  assert.equal(seen(all(t, '<h1')[0]), 'Здоровье', 'h1 — имя экрана, период — отдельной подписью блока');
  assert.equal(t.kids.filter((k) => k.tag === 'button' && k.classes.includes('arrow')).length, 0, 'у шапки нет стрелок-детей');
});

test('S2 monthNav: без period заголовок h1 стоит между стрелками того же блока', () => {
  const unit = one(monthNav({ title: 'Ноябрь 2026', step() {} }), 'month-unit');
  assert.equal(seen(all(unit, '<h1')[0]), 'Ноябрь 2026');
  assert.equal(all(unit, '<button').length, 2);
});

test('S2 monthNav: «К текущему месяцу» — только когда показан не текущий; нажатие вызывает run', () => {
  let ran = 0;
  const t = monthNav({ title: 'x', home: { label: 'К текущему месяцу', run: () => { ran += 1; } }, step() {} });
  const btn = all(t, '<button').find((b) => seen(b) === 'К текущему месяцу');
  assert.ok(btn);
  assert.equal(btn.attrs['data-focus'], 'month:home');
  btn.handlers.click({});
  assert.equal(ran, 1);
  assert.equal(all(monthNav({ title: 'x', step() {} }), '<button').some((b) => /текущ/.test(seen(b))), false);
});

test('S2 monthNav: без step стрелок нет (экран без периода), «?» остаётся; «?» — последняя в шапке', () => {
  const t = monthNav({ title: 'Остатки', sub: 'на 28.11', help: 'balances' });
  assert.equal(all(t, '<button').length, 1);
  assert.equal(all(t, '<button')[0].attrs['data-help'], 'screen:balances');
});

test('S2: на каждом экране с шапкой есть «?» со своим разделом справки', () => {
  const helpOf = (t) => all(one(t, 'month'), '<button').map((b) => b.attrs['data-help']).filter(Boolean);
  const ops = newOps('2026-11', { title: 'Здоровье', params: { limit: 'здоровье' } });
  ops.pages = [{ days: [], total: 0, count: 0, next: null }];
  const limitNav = { ...nav, limitOf: () => 1000, noteOf: () => '', pins: null, health: () => null, budget: () => null };
  assert.deepEqual(helpOf(opsScreen(ops, limitNav)), ['screen:ops']);
  const day = newOps('2026-11', { title: '12 ноября', days: true, params: { from: '2026-11-12', to: '2026-11-12' } });
  day.pages = ops.pages;
  assert.deepEqual(helpOf(opsScreen(day, limitNav)), ['screen:ops']);
  const cat = newCats(periodOf('month', '2026-11-10'), 'Expenses:Family:Food', 'продукты', 'scale');
  assert.deepEqual(helpOf(catsScreen(cat, nav)), ['screen:cats']);
  assert.deepEqual(helpOf(moreScreen({ kind: 'budget', month: '2026-11', data: null, error: null }, nav)), ['screen:budget']);
});

test('T2 «Категории»: до первой карточки — одна шапка (период — кнопка в ней); «В лимитах / Все траты» — в карточке списка', () => {
  const e = newCats(periodOf('month', '2026-11-10'), null, null, 'scale');
  e.data = { from: '2026-11-01', to: '2026-11-26', total: 1000, cats: [{ key: 'a', name: 'еда', rsd: 1000, share: 1, exact: false }], prev: null };
  const t = catsScreen(e, nav);
  const top = t.kids.filter((k) => k && k.tag);
  const idx = top.findIndex((k) => k.classes.includes('card'));
  assert.ok(idx >= 0 && idx <= 1, `до первой карточки ${idx} рядов`);
  assert.equal(one(top[idx], 'segmented'), null, 'в карточке итога переключателя нет');
  assert.ok(one(one(t, 'list'), 'segmented'), 'переключатель — в карточке списка');
});

test('S2 «Здоровье»: шапка принимает «К текущему месяцу» и имена соседних месяцев', () => {
  const h0 = monthHead({ title: 'Октябрь 2026', sub: '', canNext: true }, { step() {}, names: ['Сентябрь 2026', 'Ноябрь 2026'],
    home: { label: 'К текущему месяцу', run() {} } });
  assert.ok(all(h0, '<button').some((b) => b.attrs['data-focus'] === 'month:home'));
  assert.equal(labels(h0)[0], 'Прошлый месяц, Сентябрь 2026');
});

// P6 (стенд, текст 200 %, окно 195 px): строка подписи не начинается с «·» — перед точкой неразрывный пробел
test('P6: подпись шапки — точка прилипает к слову перед ней', async () => {
  const { monthNav } = await import('../js/monthnav.js');
  const head = monthNav({ title: 'Траты', sub: '1–28 октября · к плану на день' });
  assert.match(seen(head), /октября · к плану/);
  assert.doesNotMatch(seen(head), / · /);
});
