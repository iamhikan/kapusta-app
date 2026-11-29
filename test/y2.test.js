// Раунд 10, этап Y2 («Операции»: статус, узнавание, минимализм). Числа придуманы.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { all, one, seen } from './fakedom.js';
import { createRecent } from '../js/recent.js';
import { cardScreen, newOps, opsScreen } from '../js/screens.js';
import { cardView } from '../js/ops.js';

const nb = (s) => s.replace(/ /g, ' ');
const press = (el) => el.handlers.click({ target: el, currentTarget: el });
const op = (where, extra = {}) => ({ ref: `r:${where}:${Math.random()}`, kind: 'spend', where, cats: ['продукты'],
  amount: { number: 1500, currency: 'RSD' }, rsd: 1500, src: 'Freedom', flag: false, receipt: true, ...extra });
const navOf = (recent) => ({ today: () => '2026-11-26', accounts: () => [], balanceOf: () => null, queued: () => [], render() {},
  focus() {}, push() {}, recent, get: async () => ({ data: {} }) });
const entryOf = (ops, q, total = 10420, count = ops.length) => {
  const e = newOps('2026-11');
  e.f.q = q;
  e.pages = [{ days: [{ date: '2026-11-10', sum: total, ops }], count, total, next: null }];
  return e;
};

// 1. Итог поиска не выдаёт чеки целиком за сумму найденных позиций
test('Z4: у каждого чека есть найденная строка с суммой — итог складывает её, а не чеки целиком', () => {
  const ops = [op('Lidl', { hit: 'молоко: MLEKO 1L — 190' }), op('Maxi', { hit: 'молоко: MLEKO — 1 185' })];
  const t = opsScreen(entryOf(ops, 'молоко'), navOf(createRecent(null)));
  const text = nb(seen(one(t, 'found')));
  assert.equal(text, 'молоко: 2 покупки на 1 375 RSD · в ноябре');
  assert.equal(nb(one(t, 'found').attrs['data-say']), text);
  assert.equal(one(t, 'found-price'), null);
});

test('Z4: у части чеков суммы строки нет — «чеки целиком» и ссылка «История цены «молоко»»', () => {
  const ops = [op('Lidl', { hit: 'молоко: MLEKO 1L — 190' }), op('Maxi', { hit: 'молоко: MLEKO' })];
  const n = navOf(createRecent(null));
  const pushed = [];
  n.push = (e) => pushed.push(e);
  const t = opsScreen(entryOf(ops, 'молоко'), n);
  const text = nb(seen(one(t, 'found')));
  assert.match(text, /^2 чека с «молоко» на 10 420 RSD — это весь чек, не только молоко · в ноябре/);
  const link = one(t, 'found-price');
  assert.equal(nb(seen(link)), 'История цены «молоко»');
  link.handlers.click({});
  assert.deepEqual(pushed.at(-1), { kind: 'price', q: { kind: 'молоко' } });
  assert.equal(nb(one(t, 'found').attrs['data-say']), text);
});

test('Y2: поиск по месту (позиций нет) — итог как раньше', () => {
  const t = opsScreen(entryOf([op('Lidl'), op('Lidl')], 'lidl', 3000), navOf(createRecent(null)));
  assert.equal(nb(seen(one(t, 'found'))), '2 операции · 3 000 RSD · в ноябре');
});

// 3. Подсказки — максимум три, недавние первыми
test('Y2: подсказки поиска — не больше трёх, недавние первыми', () => {
  const recent = createRecent(null);
  for (const q of ['лидл', 'аптека', 'кофе', 'такси']) recent.remember(q);
  const e = newOps('2026-11');
  e.pages = [{ days: [{ date: '2026-11-10', sum: 1, ops: [op('Maxi'), op('Maxi'), op('Idea')] }], count: 3, total: 1, next: null }];
  const names = (t) => all(one(t, 'search-suggest'), '<button').map((b) => b.attrs['aria-label']).filter((n) => n.startsWith('Искать'));
  assert.deepEqual(names(opsScreen(e, navOf(recent))), ['Искать: такси', 'Искать: кофе', 'Искать: аптека']);
  const few = createRecent(null);
  few.remember('лидл');
  assert.deepEqual(names(opsScreen(e, navOf(few))), ['Искать: лидл', 'Искать: Maxi', 'Искать: Idea']);
});

// 4. Одна подпись денежной ноги
const POST = (sign, wallet = 'Assets:Family:Cash:Aleksey:RSD') => [
  { account: wallet, name: 'нал Алексея', number: -1500 * sign, currency: 'RSD' },
  { account: 'Expenses:Family:Food', name: 'продукты', number: 1500 * sign, currency: 'RSD' }];
const SPEND = { ref: 'add:1', date: '2026-11-11', where: 'Lidl', what: 'чек', kind: 'spend', cats: ['продукты'], src: 'нал Алексея',
  amount: { number: 1500, currency: 'RSD' }, rsd: 1500, receipt: false, flag: false, by: 'Алексей', postings: POST(1) };

test('Y2: денежная нога — «Откуда» у траты и «Куда» у возврата, одной строкой; блока «Откуда и куда» у них нет', () => {
  const spend = cardView(SPEND);
  assert.deepEqual([spend.wallet.label, spend.wallet.name], ['Откуда', 'нал Алексея']);
  const back = cardView({ ...SPEND, rsd: -1500, amount: { number: -1500, currency: 'RSD' }, postings: POST(-1) });
  assert.deepEqual([back.wallet.label, back.wallet.name], ['Куда', 'нал Алексея']);
});

test('Y2: чек из нескольких категорий тоже — «Откуда» строкой, не отдельным блоком «Откуда и куда»', () => {
  const postings = [{ account: 'Assets:Family:UniCredit:RSD', name: 'UniCredit', number: -1500, currency: 'RSD' },
    { account: 'Expenses:Family:Food', name: 'продукты', number: 1000, currency: 'RSD' },
    { account: 'Expenses:Family:Household', name: 'хозяйство', number: 500, currency: 'RSD' }];
  const data = { ...SPEND, postings, receipt: { shop: 'Lidl', total: 1500, url: null, items: [] } };
  const c = cardView(data);
  assert.equal(c.wallet.label, 'Откуда');
  const el = cardScreen({ kind: 'card', ref: 'add:1', data }, { queued: () => [], focus() {}, render() {}, push() {} });
  assert.ok(!seen(el).includes('Откуда и куда'));
  assert.deepEqual(all(el, 'kv-key').map(seen), ['Категория', 'Откуда', 'Записал']);
});

test('Y2: перевод — по-прежнему «Откуда и куда»', () => {
  const postings = [{ account: 'Assets:Family:Cash:Aleksey:RSD', name: 'нал Алексея', number: -500, currency: 'RSD' },
    { account: 'Assets:Family:Cash:Angelina:RSD', name: 'нал Ангелины', number: 500, currency: 'RSD' }];
  const data = { ref: 'add:2', date: '2026-11-11', where: 'Перелив', what: '', kind: 'transfer', cats: [], src: '', rsd: 500, flag: false,
    legs: [{ name: 'нал Алексея', number: -500 }, { name: 'нал Ангелины', number: 500 }], postings, by: 'Алексей' };
  const el = cardScreen({ kind: 'card', ref: 'add:2', data }, { queued: () => [], focus() {}, render() {}, push() {} });
  assert.ok(seen(el).includes('Откуда и куда'));
});

// 2. История цены — прямо в строке позиции
const WITH_ITEMS = { ...SPEND, receipt: { shop: 'Lidl', total: 1500, url: null,
  items: [{ name: 'MLEKO 1L', kind: 'молоко', qty: 1, unit: 'шт', price: 190, total: 190, cat: 'продукты' }] },
change: { accounts: ['Expenses:Family:Food'], choices: [{ account: 'Expenses:Family:Food', name: 'продукты' }] } };

test('Y2: у позиции чека — своя кнопка «История цены»; строка по-прежнему открывает смену категории', () => {
  const pushed = [];
  const nav = { queued: () => [], focus() {}, render() {}, push: (e) => pushed.push(e) };
  const entry = { kind: 'card', ref: 'add:1', data: WITH_ITEMS };
  const el = cardScreen(entry, nav);
  const price = all(el, '<button').find((b) => b.getAttribute('data-focus') === 'price:0');
  assert.ok(price, 'кнопка истории цены у позиции');
  assert.match(price.getAttribute('aria-label'), /^История цены «MLEKO 1L»$/);
  press(price);
  assert.equal(pushed[0].kind, 'price');
  const row = all(el, '<button').find((b) => b.getAttribute('data-focus') === 'item:0');
  press(row);
  assert.equal(entry.picker.item, 0, 'категория по-прежнему доступна');
  // Z5: смена категории — чипом с названием категории, не шевроном; цена — с видимой подписью «цена»
  assert.equal(nb(seen(row)), 'продукты');
  assert.ok(all(row, '<span').some((x) => x.getAttribute('aria-hidden') === 'true'), 'стрелка ▾ — украшение');
  assert.equal(row.getAttribute('aria-label'), 'Категория «MLEKO 1L»: продукты. Сменить');
  assert.equal(nb(seen(price)), 'цена');
  assert.equal(all(price, '<svg').length, 1, 'значок рядом с подписью');
  assert.equal(all(row, '<svg').length, 0, 'шеврона у строки позиции нет');
});

test('Y2: позицию нельзя сменить — одна строка ведёт в историю цены, второй кнопки нет', () => {
  const el = cardScreen({ kind: 'card', ref: 'add:1', data: { ...WITH_ITEMS, change: null } }, { queued: () => [], focus() {}, render() {}, push() {} });
  assert.ok(!all(el, '<button').some((b) => (b.getAttribute('data-focus') || '').startsWith('price:')));
});

// 3. Фильтры: кошелёк — «все» и три, «Ещё»
test('Y2: лист «Фильтры» — кошельков на виду четыре (с «все») и «Ещё N»', () => {
  const e = newOps('2026-11');
  e.pages = [{ days: [], count: 0, total: 0, next: null }];
  e.sheet = true;
  const nav = { ...navOf(createRecent(null)), accounts: () => ['a', 'b', 'c', 'd', 'e'].map((x) => [`счёт ${x}`, `Assets:${x}`]) };
  const t = opsScreen(e, nav);
  const group = all(t, '<div').find((d) => d.getAttribute('aria-labelledby') === 'fg-account');
  const chips = all(group, '<button').map(seen);
  assert.deepEqual(chips, ['все', 'счёт a', 'счёт b', 'счёт c', 'Ещё 2']);
});

// 5. «Наверх»
test('Y2: «Наверх» — кнопка в правом нижнем углу, скрыта наверху; нажатие — к началу и в поиск', () => {
  const calls = [];
  const saved = globalThis.window;
  globalThis.window = { scrollTo: (...a) => calls.push(a), matchMedia: () => ({ matches: false }) };
  try {
    const nav = navOf(createRecent(null));
    const e = entryOf([op('Lidl')], '');
    const t = opsScreen(e, nav);
    const up = all(t, '<button').find((b) => b.classes.includes('to-top'));
    assert.ok(up, 'кнопка есть');
    assert.equal(up.getAttribute('aria-label'), 'Наверх, к поиску');
    assert.notEqual(up.getAttribute('hidden'), null, 'наверху скрыта');
    const focused = [];
    nav.focus = (k) => focused.push(k);
    press(up);
    assert.equal(calls.length, 1);
    assert.deepEqual(focused, ['title'], 'фокус — на заголовок экрана, клавиатура не открывается');
    const ctx = opsScreen({ ...entryOf([op('Lidl')], ''), ctx: { title: 'Еда', params: {} } },
      { ...nav, limitOf: () => null, noteOf: () => '', marksHidden: () => false, keep: null });
    assert.ok(!all(ctx, '<button').some((b) => b.classes.includes('to-top')), 'на экране категории её нет');
  } finally { globalThis.window = saved; }
});

// R13: заголовок дня при поиске по позициям — сумма найденных строк за день, как в итоге; чеки целиком под ним не показываем
test('R13: поиск по позициям — в заголовке дня сумма найденных строк, не чеков целиком', () => {
  const ops = [op('Lidl', { hit: 'молоко: MLEKO 1L — 190' }), op('Maxi', { hit: 'молоко: MLEKO — 1 185' })];
  const t = opsScreen(entryOf(ops, 'молоко'), navOf(createRecent(null)));
  assert.equal(nb(seen(one(t, 'day-total'))), 'найдено 1 375');
});
test('A13: сумма найденных строк в заголовке дня — целые динары с подписью, без копеек', () => {
  const ops = [op('Lidl', { hit: 'молоко: MLEKO 1L — 189,99' })];
  const t = opsScreen(entryOf(ops, 'молоко'), navOf(createRecent(null)));
  assert.equal(nb(seen(one(t, 'day-total'))), 'найдено 190');
});
test('R13: у части чеков дня суммы строки нет — в заголовке дня суммы нет вовсе', () => {
  const ops = [op('Lidl', { hit: 'молоко: MLEKO 1L — 190' }), op('Maxi', { hit: 'молоко: MLEKO' })];
  const t = opsScreen(entryOf(ops, 'молоко'), navOf(createRecent(null)));
  assert.equal(one(t, 'day-total'), null);
});
test('R13: поиск по месту без позиций — сумма дня как была', () => {
  const t = opsScreen(entryOf([op('Lidl'), op('Maxi')], 'lidl'), navOf(createRecent(null)));
  assert.equal(nb(seen(one(t, 'day-total'))), '10 420');
});

test('Z6: «Наверх» не закрывает столбец сумм — слева внизу, не справа', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  const rule = css.match(/\.to-top \{[^}]*\}/)[0];
  assert.match(rule, /left:/);
  assert.doesNotMatch(rule, /right:/);
});
