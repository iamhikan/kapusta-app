// Этап T2 (раунд 4): «Операции» и «Категории» — статус, управление, предотвращение, узнавание. Числа придуманы.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { all, one, seen } from './fakedom.js';
import { newOps, opsScreen } from '../js/screens.js';
import { searchKey } from '../js/recent.js';

const tick = () => new Promise((r) => setTimeout(r, 5));
const settle = async (ms = 0) => { for (let i = 0; i < 5; i += 1) await tick(); if (ms) await new Promise((r) => setTimeout(r, ms)); };
const op = (where, extra = {}) => ({ ref: `r:${where}`, kind: 'spend', where, cats: ['продукты'], amount: { number: 100, currency: 'RSD' },
  rsd: 100, src: 'Freedom', flag: false, ...extra });
const PAGE = { days: [{ date: '2026-11-10', sum: 500, ops: [op('Lidl'), op('Maxi')] }], count: 3, total: 1916, next: null };
const navOf = (reply = PAGE) => {
  const nav = { asked: [], focused: [], today: () => '2026-11-26', accounts: () => [], balanceOf: () => null, queued: () => [],
    render() {}, focus: (k) => nav.focused.push(k), push() {}, recent: null, marksHidden: () => false,
    get: async (p) => { nav.asked.push(p); return { data: typeof reply === 'function' ? reply(p) : reply }; } };
  return nav;
};
const searched = (extra = {}) => { const e = newOps('2026-11'); e.f.q = 'лидл'; e.pages = [PAGE]; return Object.assign(e, extra); };
const btn = (tree, key) => all(tree, '<button').find((b) => b.attrs['data-focus'] === key);
const press = (el) => el.handlers.click({ target: el, currentTarget: el });
const raw = (el) => (typeof el === 'string' ? el : (el.kids || []).map(raw).join(''));
const nb = (s) => s.replace(/ /g, ' ');

// ——— 3. Поиск: область и «за всё время» ———
test('T2 поиск: строка итога называет область — «в ноябре»; есть «Искать за всё время»', () => {
  const t = opsScreen(searched(), navOf());
  assert.equal(nb(seen(one(t, 'found'))), '3 операции · 1 916 RSD · в ноябре');
  assert.match(nb(one(t, 'found').attrs['data-say']), /в ноябре/);
  assert.equal(seen(btn(t, 'search-wide')), 'Искать за всё время');
});

test('T2 поиск: «Искать за всё время» грузит широкий период; строка итога и кнопка меняются; месяц стрелкой — снова месяц', async () => {
  const e = searched();
  const nav = navOf();
  press(btn(opsScreen(e, nav), 'search-wide'));
  await settle();
  assert.equal(e.wide, true);
  assert.match(nav.asked.at(-1), /from=2000-01-01/);
  assert.match(nav.asked.at(-1), /to=2026-11-26/);
  const t = opsScreen(e, nav);
  assert.equal(nb(seen(one(t, 'found'))), '3 операции · 1 916 RSD · за всё время');
  assert.equal(seen(btn(t, 'search-wide')), 'Только в ноябре');
  press(btn(t, 'search-wide'));
  await settle();
  assert.equal(e.wide, false);
  assert.match(nav.asked.at(-1), /from=2026-11-01/);
});

test('T2 поиск: ничего не нашли — пустой экран говорит об области и предлагает «Искать за всё время»', () => {
  const e = searched({ pages: [{ days: [], count: 0, total: 0, next: null }] });
  const t = opsScreen(e, navOf());
  assert.match(seen(one(t, 'empty')), /в ноябре ничего нет/);
  assert.equal(seen(btn(t, 'search-wide')), 'Искать за всё время');
  e.wide = true;
  const w = opsScreen(e, navOf());
  assert.match(seen(one(w, 'empty')), /За всё время ничего нет|за всё время ничего нет/);
});

test('T2 поиск: в широком списке у дня не текущего года — год в заголовке дня', () => {
  const e = searched({ wide: true, pages: [{ days: [{ date: '2025-03-04', sum: 100, ops: [op('Lidl')] }], count: 1, total: 100, next: null }] });
  assert.match(seen(all(opsScreen(e, navOf()), 'day-head')[0]), /4 марта, вт 2025/);
});

test('T2 поиск: Escape в пустом поле фокус не снимает (не уходит в BODY)', () => {
  let blurred = 0;
  const field = { value: '', blur: () => { blurred += 1; } };
  searchKey({ key: 'Escape', target: field, preventDefault() {}, stopPropagation() {} }, { typed: '' }, () => {});
  assert.equal(blurred, 0);
});

// ——— 3. Фильтры: живое число на кнопке ———
test('T2 фильтры: на кнопке «Показать N операций» — число из count, запрос с выбранными фильтрами', async () => {
  const e = searched({ sheet: true });
  e.f.q = '';
  const nav = navOf((p) => ({ ...PAGE, count: /who=aleksey/.test(p) ? 7 : 12 }));
  press(btn(opsScreen(e, nav), 'f:who:aleksey'));
  await settle(320);
  assert.match(nav.asked.at(-1), /who=aleksey/);
  assert.equal(seen(btn(opsScreen(e, nav), 'sheet:show')), 'Показать 7 операций');
  assert.equal(seen(btn(opsScreen(e, nav), 'sheet:show')).length > 0, true);
});

test('T2 фильтры: склонение — 1 операцию, 3 операции, 0 — «операций нет»; ответ на устаревший выбор отбрасывается', async () => {
  const e = searched({ sheet: true });
  e.f.q = '';
  let n = 1;
  const nav = navOf(() => ({ ...PAGE, count: n }));
  const label = () => seen(btn(opsScreen(e, nav), 'sheet:show'));
  press(btn(opsScreen(e, nav), 'f:who:aleksey'));
  await settle(320);
  assert.equal(label(), 'Показать 1 операцию');
  n = 3; press(btn(opsScreen(e, nav), 'f:who:angelina')); await settle(320);
  assert.equal(label(), 'Показать 3 операции');
  n = 0; press(btn(opsScreen(e, nav), 'f:who:aleksey')); await settle(320);
  assert.equal(label(), 'Показать: операций нет');
  n = 5; press(btn(opsScreen(e, nav), 'f:who:angelina'));
  press(btn(opsScreen(e, nav), 'f:who:aleksey'));   // сразу же сменили — число для «Ангелины» не должно прийти
  await settle(320);
  assert.equal(label(), 'Показать 5 операций');
  assert.equal(e.live.key.includes('aleksey'), true);
});

// ——— 5. Легенда значков ———
test('T2 значки: над списком с 🔁 и 📌 — одна тихая строка «🔁 регулярная · 📌 обязательная»; слова для диктора, не эмодзи', () => {
  const e = searched({ pages: [{ ...PAGE, apart: ['🔁 — регулярная трата: норма', '📌 — обязательная трата: норма'],
    days: [{ date: '2026-11-10', sum: 500, ops: [op('Lidl', { regular: 'подписки' }), op('Kredit', { mandatory: 'кредит' })] }] }] });
  e.f.q = '';
  const t = opsScreen(e, navOf());
  const line = one(t, 'marks-hint');
  assert.equal(raw(line).startsWith('🔁 регулярная · 📌 обязательная'), true, raw(line));
  assert.match(seen(line), /^\s*регулярная\s*·\s*обязательная/, 'диктор слышит слова без эмодзи');
});

test('T2 значки: только 🔁 — в легенде одна «регулярная»; значков нет — строки нет; справку открывали — легенда остаётся', () => {
  const only = searched({ pages: [{ ...PAGE, apart: ['🔁 — регулярная трата: норма'],
    days: [{ date: '2026-11-10', sum: 100, ops: [op('Lidl', { regular: 'подписки' })] }] }] });
  only.f.q = '';
  const nav = navOf();
  nav.marksHidden = () => true;
  const line = one(opsScreen(only, nav), 'marks-hint');
  assert.ok(line);
  assert.match(seen(line), /регулярная/);
  assert.doesNotMatch(seen(line), /обязательная/);
  const none = searched();
  none.f.q = '';
  assert.equal(one(opsScreen(none, navOf()), 'marks-hint'), null);
});

// ——— 2. «Категории»: период — в шапке, «Свой период» с «Отмена» и датами ———
import { catsScreen, newCats } from '../js/catscreen.js';
import { periodOf } from '../js/period.js';

const NOV = { kind: 'month', from: '2026-11-01', to: '2026-11-30' };
const DATA = { from: '2026-11-01', to: '2026-11-30', end: '2026-11-26', scope: 'all', cat: null, total: 10000,
  prev: { from: '2026-10-01', to: '2026-10-26', total: 9000 },
  cats: [{ key: 'Expenses:Family:Rent', name: 'жильё', rsd: 10000, share: 1, limit: null, prev: 9000 }] };
const catsNav = () => {
  const nav = { focused: [], asked: [], today: () => '2026-11-26', focus: (k) => nav.focused.push(k), render() {}, push() {}, savePeriod() {},
    get: async (p) => { nav.asked.push(p); return { data: DATA }; } };
  return nav;
};
const catsEntry = (extra = {}) => Object.assign(newCats({ ...NOV }), { data: DATA }, extra);

test('T2 категории: ряда чипов периода нет — вид периода кнопкой «Месяц» в шапке, один ряд управления до данных', () => {
  const t = catsScreen(catsEntry(), catsNav());
  assert.equal(one(t, 'periods'), null);
  const kind = btn(t, 'period:kind');
  assert.match(seen(kind), /Месяц/);
  assert.equal(kind.attrs['aria-haspopup'], 'dialog');
  assert.ok(one(t, 'month').kids.length && all(one(t, 'month'), '<button').includes(kind), 'кнопка — в шапке');
  // переключатель «В лимитах / Все траты» — в карточке итога, над числом (X3)
  const hero = all(t, 'card').find((c) => one(c, 'stack') || one(c, 'cats-hero'));
  assert.ok(one(hero, 'segmented'), 'X3: переключатель — в карточке итога, над числом');
  assert.equal(one(one(t, 'list'), 'segmented'), null);
});

test('T2 категории: лист «Период» — пять видов, текущий отмечен; «Неделя» ставит неделю и закрывает лист', async () => {
  const e = catsEntry();
  const nav = catsNav();
  press(btn(catsScreen(e, nav), 'period:kind'));
  assert.equal(e.sheet, 'kind');
  const t = catsScreen(e, nav);
  const rows = all(one(t, 'sheet'), '<button').filter((b) => /^period:/.test(b.attrs['data-focus'] || ''));
  assert.deepEqual(rows.map((b) => seen(b)), ['Неделя', 'Месяц', 'Квартал', 'Год', 'Свой период']);
  assert.deepEqual(rows.map((b) => b.attrs['aria-pressed']), ['false', 'true', 'false', 'false', 'false']);
  press(rows[0]);
  await settle();
  assert.equal(e.sheet, false);
  assert.equal(e.period.kind, 'week');
  assert.ok(nav.focused.includes('period:kind'), 'фокус возвращается на кнопку вида');
});

test('T2 категории: «Свой период» — «Отмена» закрывает лист, поля показывают текущие даты', () => {
  const e = catsEntry();
  const nav = catsNav();
  press(btn(catsScreen(e, nav), 'period:kind'));
  press(btn(catsScreen(e, nav), 'period:custom'));
  assert.equal(e.sheet, 'custom');
  const t = catsScreen(e, nav);
  const dates = all(t, '<input').filter((i) => i.attrs.type === 'date');
  assert.deepEqual(dates.map((d) => d.value), ['2026-11-01', '2026-11-26']);
  const cancel = btn(t, 'sheet:cancel');
  assert.equal(seen(cancel), 'Отмена');
  press(cancel);
  assert.equal(e.sheet, false);
  assert.equal(e.period.kind, 'month', 'период не менялся');
});

test('T2 категории: у подкатегорий вида периода нет (период — от родителя), ряд чипов тоже', () => {
  const e = catsEntry({ cat: 'Expenses:Family:Food', title: 'продукты', data: { ...DATA, cat: 'Expenses:Family:Food', name: 'продукты', limit: null, top: [] } });
  const t = catsScreen(e, catsNav());
  assert.equal(btn(t, 'period:kind'), undefined);
  assert.equal(one(t, 'periods'), null);
});

// ——— 1. Смена категории: последствие на виду, «Все категории» с меткой, одна галочка ———
import { picker } from '../js/recat.js';
import { cardScreen } from '../js/screens.js';

const H = 'Expenses:Family:Household';
const HY = 'Expenses:Family:Hygiene';
const F = 'Expenses:Family:Food';
const MK = 'Expenses:Family:Food:Market';
const CH = [['хозяйство', H], ['гигиена', HY], ['продукты', F], ['рынок', MK], ['дом', 'Expenses:Family:Home']]
  .map(([name, account]) => ({ name, account }));
const items = (n) => Array.from({ length: n }, (_, i) => ({ name: `ITEM ${i}`, total: 100, account: i % 2 ? HY : H, cat: i % 2 ? 'гигиена' : 'хозяйство',
  qty: 1, unit: 'шт', price: 100, kind: null }));
const MIXED = { ref: 'sms:5', where: 'DM', date: '2026-11-10', kind: 'spend', cats: ['хозяйство', 'гигиена'], rsd: 1000, src: 'Freedom',
  amount: { number: 1000, currency: 'RSD' }, flag: false, by: 'Алексей', at: '2026-11-10 18:40', refs: ['sms:5'], similar: [], postings: [],
  change: { accounts: [H, HY], choices: CH }, receipt: { shop: 'DM', at: '2026-11-10 18:39', total: 1000, by: 'Алексей', items: items(10) } };
const cardNav = () => ({ focused: [], today: () => '2026-11-26', queued: () => [], focus() {}, render() {}, push() {} });

test('T2 смена: целый смешанный чек — «Все 10 позиций станут …» до нажатия; без выбора — «в чеке 10 позиций: …»', () => {
  assert.equal(picker(MIXED, {}).note, 'В чеке 10 позиций в разных категориях: хозяйство, гигиена. Смена коснётся всех.');
  assert.equal(picker(MIXED, { chosen: F }).note, 'Все 10 позиций станут «продукты». Сейчас: хозяйство, гигиена.');
  assert.equal(picker({ ...MIXED, receipt: { ...MIXED.receipt, items: items(2) } }, { chosen: F }).note, 'Обе позиции станут «продукты». Сейчас: хозяйство, гигиена.');
  const one1 = { ...MIXED, change: { accounts: [H], choices: CH }, receipt: { ...MIXED.receipt, items: items(1) } };
  assert.equal(picker(one1, { chosen: F }).note, null, 'одна позиция — предупреждать не о чем');
  assert.equal(picker({ ...MIXED, receipt: null }, { chosen: F }).note, null, 'трата без чека');
  assert.equal(picker(MIXED, { item: 0, chosen: F }).note, null, 'у позиции — своя фраза о следующих чеках');
});

test('T2 смена: лист целого чека показывает «Все 10 позиций станут …» над списком категорий', () => {
  const e = { kind: 'card', ref: 'sms:5', data: MIXED, picker: { item: null, q: '', chosen: F, all: false, group: null, from: 'recat' } };
  const sheet = one(cardScreen(e, cardNav()), 'sheet');
  const kids = one(sheet, 'sheet-body').kids.filter((k) => k && k.tag);
  const noteAt = kids.findIndex((k) => /Все 10 позиций станут «продукты»/.test(seen(k)));
  const listAt = kids.findIndex((k) => k.classes.includes('card'));
  assert.ok(noteAt >= 0, 'фраза есть');
  assert.ok(noteAt < listAt, 'и стоит выше списка, не под липкой кнопкой');
});

test('T2 смена позиции: «и в следующих чеках с ней» — над списком категорий, не под ним', () => {
  const e = { kind: 'card', ref: 'sms:5', data: MIXED, picker: { item: 1, q: '', chosen: null, all: false, group: null, from: 'item:1' } };
  const kids = one(cardScreen(e, cardNav()), 'sheet-body').kids.filter((k) => k && k.tag);
  const noteAt = kids.findIndex((k) => /в следующих чеках с ней/.test(seen(k)));
  const listAt = kids.findIndex((k) => k.classes.includes('card') && !k.classes.includes('search'));
  assert.ok(noteAt >= 0 && noteAt < listAt, `фраза ${noteAt}, список ${listAt}`);
});

test('T2 смена: «Все категории — N» меняет подпись, когда список открыт; число у категории — с подписью «подкатегории»', () => {
  const e = { kind: 'card', ref: 'sms:5', data: MIXED, picker: { item: null, q: '', chosen: null, all: false, group: null, from: 'recat' } };
  const toggle = () => all(cardScreen(e, cardNav()), '<button').find((b) => b.attrs['data-focus'] === 'cats-all');
  assert.equal(seen(toggle()), 'Все категории — 4');
  press(toggle());
  e.picker.all = true;
  assert.equal(seen(toggle()), 'Скрыть все категории');
  assert.equal(toggle().attrs['aria-expanded'], 'true');
  const food = all(cardScreen(e, cardNav()), '<button').find((b) => b.attrs['data-focus'] === `catg:${F}`);
  assert.match(seen(food), /1 подкатегория/);
  assert.doesNotMatch(seen(food), /(^|\s)2(\s|$)/, 'голого числа без слова нет');
});

test('T2 смена: выбрана подкатегория — галочка только у неё, у родителя — «выбрано: …», не галочка', () => {
  const v = picker(MIXED, { chosen: MK });
  const food = v.groups.find((g) => g.account === F);
  assert.equal(food.on, false);
  assert.equal(food.hint, 'выбрано: рынок');
  assert.equal(picker(MIXED, { chosen: F }).groups.find((g) => g.account === F).on, true);
});

test('T2 стиль: поле даты не сжато правилом флажка (22 px) — значение видно', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  assert.match(css, /\.toggle input\.date \{[^}]*width: auto/);
});
