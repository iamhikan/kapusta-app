// Смена категории: «Отменить» на 8 секунд (этап F). Путь — как в приложении: кнопка -> submit -> post -> fetch.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { all, one, seen } from './fakedom.js';
import { post } from '../js/api.js';
import { cardScreen } from '../js/screens.js';

const BASE = 'https://mac.tail0.ts.net';
const tick = () => new Promise((r) => setImmediate(r));
const ALC = 'Expenses:Family:Alcohol';
const FOOD = 'Expenses:Family:Food';
const CHOICES = [{ account: ALC, name: 'алкоголь' }, { account: FOOD, name: 'продукты' }];
const CARD = { ref: 'sms:1', date: '2026-11-10', where: 'Lidl', what: 'чек', kind: 'spend', cats: ['алкоголь'], src: 'Freedom',
  amount: { number: 400, currency: 'RSD' }, rsd: 400, flag: false, by: 'Алексей', at: '2026-11-10 18:40', refs: ['sms:1'],
  similar: [], postings: [], receipt: null, change: { accounts: [ALC], choices: CHOICES } };
const after = (acc, cat) => ({ card: { ...CARD, cats: [cat], change: { accounts: [acc], choices: CHOICES } } });

function navOf() {
  const nav = { sent: [], timers: [], today: () => '2026-11-13', accounts: () => [], balanceOf: () => null, focus() {},
    render() {}, push() {}, problem() {}, changed() {}, snapshot() {}, hasSnap: false, queued: () => [] };
  let n = 0;
  const fetch = async (url, opts) => {
    nav.sent.push(JSON.parse(opts.body));
    n += 1;
    return { status: 200, ok: true, json: async () => (n === 1 ? after(FOOD, 'продукты') : after(ALC, 'алкоголь')) };
  };
  nav.post = (path, body) => post(path, body, { base: BASE, initData: 'x', fetch, timeout: 50 });
  nav.later = (fn, ms) => nav.timers.push({ fn, ms });
  return nav;
}
const button = (tree, text) => all(tree, '<button').find((b) => seen(b) === text) || null;
const press = (el) => el.handlers.click({ target: el, currentTarget: el });
const settle = async () => { for (let i = 0; i < 5; i += 1) await tick(); };

async function changed(entry, nav) {
  entry.picker = { item: null, q: '', chosen: FOOD, all: false, group: null, from: 'recat' };
  press(button(cardScreen(entry, nav), 'Сменить на «продукты»'));
  await settle();
}

test('после смены категории — «Категория: было → стало» и «Отменить» на 8 секунд, как состояние для диктора', async () => {
  const nav = navOf();
  const entry = { kind: 'card', ref: 'sms:1', data: CARD };
  await changed(entry, nav);
  const tree = cardScreen(entry, nav);
  assert.match(seen(tree), /Категория: алкоголь → продукты/);
  assert.ok(button(tree, 'Отменить'));
  assert.equal(one(tree, 'notice').attrs.role, 'status');
  assert.equal(nav.timers[0].ms, 8000);
});

test('«Отменить» шлёт обратную смену тем же вызовом и возвращает прежнюю категорию; второй «Отменить» нет', async () => {
  const nav = navOf();
  const entry = { kind: 'card', ref: 'sms:1', data: CARD };
  await changed(entry, nav);
  press(button(cardScreen(entry, nav), 'Отменить'));
  await settle();
  assert.equal(nav.sent.length, 2);
  assert.deepEqual([nav.sent[1].was, nav.sent[1].to], [[FOOD], ALC]);
  assert.notEqual(nav.sent[1].id, nav.sent[0].id, 'отмена — новое нажатие');
  assert.match(seen(cardScreen(entry, nav)), /Сменили на «алкоголь»/);
  assert.equal(button(cardScreen(entry, nav), 'Отменить'), null);
});

test('через 8 секунд «Отменить» пропадает, итог остаётся', async () => {
  const nav = navOf();
  const entry = { kind: 'card', ref: 'sms:1', data: CARD };
  await changed(entry, nav);
  nav.timers[0].fn();
  const tree = cardScreen(entry, nav);
  assert.equal(button(tree, 'Отменить'), null);
  assert.match(seen(tree), /Сменили на «продукты»/);
});

test('смена нескольких категорий сразу не отменяется одной кнопкой: «Отменить» нет', async () => {
  const nav = navOf();
  const entry = { kind: 'card', ref: 'sms:1', data: { ...CARD, change: { accounts: [ALC, 'Expenses:Family:Home'], choices: CHOICES } } };
  await changed(entry, nav);
  assert.equal(button(cardScreen(entry, nav), 'Отменить'), null);
});
