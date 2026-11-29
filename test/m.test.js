// Этап M (раунд 16): «Часто» и последствие в листе для нескольких позиций — тот же путь, что у одной; чип категории при
// выборе; экран дня — одно главное число; метка нормы на кривой не режет линию. Числа придуманы.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { all, seen } from './fakedom.js';
import { cardScreen } from '../js/screens.js';
import { picker } from '../js/recat.js';
import { headView } from '../js/ops.js';

const H = 'Expenses:Family:Household';
const F = 'Expenses:Family:Food';
const SM = 'Expenses:Family:Food:Supermarket';
const DR = 'Expenses:Family:Food:Drinks';
const SW = 'Expenses:Family:Food:Sweets';
const UN = 'Expenses:Family:Uncategorized';
const CH = [['продукты', F], ['супермаркеты', SM], ['напитки', DR], ['сладкое', SW], ['банк', 'Expenses:Family:Bank'],
  ['путешествия', 'Expenses:Family:Travel'], ['хозяйство', H]].map(([name, account]) => ({ name, account }));
const CARD = { ref: 'sms:c', where: 'Maxi', date: '2026-11-10', kind: 'spend', cats: ['супермаркеты', 'напитки'], rsd: 300,
  src: 'Freedom', amount: { number: 300, currency: 'RSD' }, flag: false, by: 'Алексей', at: '2026-11-10 18:40', refs: ['sms:c'],
  postings: [{ account: SM, name: 'супермаркеты', number: 100 }, { account: DR, name: 'напитки', number: 200 }],
  change: { accounts: [SM, DR], choices: CH }, similar: [{ ref: 'sms:p', date: '2026-11-02', where: 'Maxi', cats: ['сладкое'], rsd: 50, amount: { number: 50, currency: 'RSD' } }],
  receipt: { shop: 'Maxi', total: 300, items: [
    { name: 'Cola', qty: 1, unit: 'шт', price: 200, kind: 'кола', total: 200, account: UN, cat: 'без категории' },
    { name: 'Jabuka', qty: 1, unit: 'шт', price: 100, kind: 'яблоки', total: 100, account: SM, cat: 'супермаркеты' },
    { name: 'Chips', qty: 1, unit: 'шт', price: 100, kind: 'чипсы', total: 100, account: SM, cat: 'супермаркеты' }] } };
const nav0 = () => ({ today: () => '2026-11-26', queued: () => [], focus() {}, render() {}, push() {}, changed() {}, later() {} });

test('M2: «Часто» для нескольких — не семейный список: без Банка и Путешествий; текущие первыми; не больше пяти', () => {
  const v = picker(CARD, { items: [0, 1] });
  const names = v.often.map((c) => c.name);
  assert.ok(names.length <= 5);
  assert.ok(!names.includes('банк') && !names.includes('путешествия'), names.join());
  assert.deepEqual(names.slice(0, 2).sort(), ['напитки', 'супермаркеты']);
  assert.ok(names.includes('сладкое'), 'история магазина');
});

test('M2: у выбранных разные текущие категории — «сейчас» у каждой; у одинаковых — у одной', () => {
  const v = picker(CARD, { items: [0, 1] });
  assert.deepEqual(v.often.filter((c) => c.hint === 'сейчас').map((c) => c.name).sort(), ['напитки', 'супермаркеты']);
  const one = picker(CARD, { items: [1, 2] });
  assert.deepEqual(one.often.filter((c) => c.hint === 'сейчас').map((c) => c.name), ['супермаркеты']);
});

test('M2: последствие — «2 позиции станут «…» — и в следующих чеках с ними»; до выбора — без повтора заголовка', () => {
  assert.equal(picker(CARD, { items: [1, 2], chosen: DR }).note, '2 позиции станут «напитки» — и в следующих чеках с ними.');
  const none = picker(CARD, { items: [1, 2] }).note;
  assert.match(none, /в следующих чеках с ними/);
  assert.doesNotMatch(none, /^Выбрано/);
});

test('M2: кнопка не активна, если все выбранные уже в этой категории; при разных — активна', () => {
  assert.equal(picker(CARD, { items: [1, 2], chosen: SM }).button.disabled, true);
  assert.equal(picker(CARD, { items: [0, 1], chosen: SM }).button.disabled, false);
});

test('M3: в режиме выбора у позиции виден чип категории (только чтение)', () => {
  const e = { kind: 'card', ref: 'sms:c', data: CARD, multi: { sel: [] } };
  const t = cardScreen(e, nav0());
  const boxes = all(t, '<button').filter((b) => b.attrs.role === 'checkbox');
  assert.equal(boxes.length, 3);
  assert.match(seen(boxes[1]), /супермаркеты/);
  assert.match(seen(boxes[0]), /напитки/);
  assert.ok(!all(t, '<button').some((b) => b.classes.includes('item-cat')), 'сменить чипом нельзя');
});

const sp = (s) => s.replace(/(\d) (\d{3})/g, '$1 $2');
const wage = { ref: 'a:4', date: '2026-11-13', where: 'Подработка', kind: 'income', cats: ['доход'], rsd: 8000, amount: { number: 8000, currency: 'RSD' } };
const day = (total, ops) => headView({ title: '13 ноября', days: true, month: '2026-11', period: { kind: 'custom', from: '2026-11-13', to: '2026-11-13' },
  to: '2026-11-13' }, { total, count: 2, days: [{ date: '2026-11-13', sum: -3100, spent: -3100, ops }] });

test('M4: вторая сумма дня — подписана словами и знаком-глаголом; доход в неё не входит, поэтому «если считать доход» нет', () => {
  assert.equal(day(1433, [wage]).sub, sp('с регулярными и обязательными за день ушло 1 433 · 2 записи'));
  assert.equal(day(-1433, []).sub, sp('с регулярными и обязательными за день пришло 1 433 · 2 записи'));
  assert.doesNotMatch(day(1433, [wage]).sub, /доход/);
});
