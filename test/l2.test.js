// Этап L2 (раунд 15): чек — заметка о категории записи один раз; лист — список над кнопкой; «Наверх» — повторное нажатие
// на вкладку и Home; чип «Переводы» на 240 px; выбор нескольких позиций чека. Числа придуманы.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { all, one, seen, heard } from './fakedom.js';
import { cardScreen } from '../js/screens.js';
import { picker, itemCats } from '../js/recat.js';
import { actionOf, bindKeys, retap } from '../js/keys.js';

const press = (el) => el.handlers.click({ target: el, currentTarget: el });
const btn = (tree, key) => all(tree, '<button').find((b) => b.attrs['data-focus'] === key);
const byText = (tree, text) => all(tree, '<button').find((b) => seen(b) === text);
const tick = () => new Promise((r) => setImmediate(r));
const settle = async () => { for (let i = 0; i < 8; i += 1) await tick(); };

const H = 'Expenses:Family:Household';
const HY = 'Expenses:Family:Hygiene';
const F = 'Expenses:Family:Food';
const U = 'Expenses:Family:Uncategorized';
const CH = [['хозяйство', H], ['гигиена', HY], ['продукты', F]].map(([name, account]) => ({ name, account }));
const item = (i, account, cat) => ({ name: `ITEM ${i}`, total: 100, account, cat, qty: 1, unit: 'шт', price: 100, kind: null });
const card = (items) => ({ ref: 'sms:7', where: 'DM', date: '2026-11-10', kind: 'spend', cats: ['хозяйство'], rsd: 100 * items.length,
  src: 'Freedom', amount: { number: 100 * items.length, currency: 'RSD' }, flag: false, by: 'Алексей', at: '2026-11-10 18:40',
  refs: ['sms:7'], similar: [], postings: [{ name: 'хозяйство', account: H, number: 100 * items.length, currency: 'RSD' }],
  change: { accounts: [H], choices: CH }, receipt: { shop: 'DM', at: '2026-11-10 18:39', total: 100 * items.length, by: 'Алексей', items } });
const FIVE = () => card([item(0, H, 'хозяйство'), item(1, U, 'без категории'), item(2, U, 'без категории'),
  item(3, U, 'без категории'), item(4, H, 'хозяйство')]);
const nav0 = (extra = {}) => ({ today: () => '2026-11-26', queued: () => [], focus() {}, render() {}, push() {}, changed() {}, later() {}, ...extra });

// ——— 1. заметка один раз ———
test('L2-1: «как в записи» — одна заметка над позициями, не в каждой строке; у чипа — для диктора', () => {
  const t = cardScreen({ kind: 'card', ref: 'sms:7', data: FIVE() }, nav0());
  const note = all(t, 'ledger-note');
  assert.equal(note.length, 1);
  assert.equal(seen(note[0]), 'Где чек не знает категорию, показана категория записи');
  assert.ok(!seen(t).includes('категория как в записи'), 'в строках позиций повтора нет');
  const chip = btn(t, 'item:1');
  assert.match(chip.getAttribute('aria-label'), /как в записи/);
});

test('L2-1: у всех позиций категория из чека — заметки нет', () => {
  const c = card([item(0, H, 'хозяйство'), item(1, HY, 'гигиена')]);
  assert.equal(one(cardScreen({ kind: 'card', ref: 'sms:7', data: c }, nav0()), 'ledger-note'), null);
});

// ——— 2. лист: список заканчивается над кнопкой ———
const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
test('L2-2: лист выбора — список в своей прокрутке над кнопкой; кнопка не липкая, не перекрывает строки', () => {
  const m = css.match(/\/\* L2 \*\/[\s\S]*$/)[0];
  const body = m.match(/\.sheet > \.sheet-body \{[^}]*\}/);
  assert.ok(body, 'правило .sheet-body');
  assert.match(body[0], /overflow-y:\s*auto/);
  assert.match(body[0], /min-height:\s*0/);
  assert.match(m, /\.sheet > \.sheet-body \+ \.button \{\s*position:\s*static/);
  const e = { kind: 'card', ref: 'sms:7', data: FIVE(), picker: { item: null, q: '', chosen: null, all: true, group: null, from: 'recat' } };
  const sheet = one(cardScreen(e, nav0()), 'sheet');
  const kids = sheet.kids.filter((k) => k && k.tag);
  assert.ok(kids[0].classes.includes('sheet-body'), 'всё содержимое — в прокручиваемой части');
  assert.ok(kids.at(-1).classes.includes('button'), 'кнопка — последняя, вне прокрутки');
  assert.ok(all(kids[0], 'card').length >= 2, 'списки внутри');
  assert.equal(all(sheet, '<button').filter((b) => b.classes.includes('button')).length, 1);
});

// ——— 3. «Наверх» ———
test('L2-3: плавающей кнопки «Наверх» нет', async () => {
  const { opsScreen, newOps } = await import('../js/screens.js');
  const e = newOps('2026-11');
  e.pages = [{ days: [{ date: '2026-11-10', sum: 5, ops: [{ ref: 'r:1', kind: 'spend', where: 'Lidl', cats: ['продукты'],
    amount: { number: 100, currency: 'RSD' }, rsd: 100, src: 'Freedom', flag: false }] }], count: 1, total: 100, next: null }];
  const t = opsScreen(e, nav0({ accounts: () => [], balanceOf: () => null, marksHidden: () => false, recent: null }));
  assert.ok(!all(t, '<button').some((b) => b.classes.includes('to-top')));
  assert.equal(one(t, 'to-top-wrap'), null);
  assert.doesNotMatch(css, /\.to-top\b/);
});

test('L2-3: Home — действие «наверх»; в поле ввода и с Ctrl — нет', () => {
  const key = (k, extra = {}) => ({ key: k, target: { tagName: 'BODY' }, ...extra });
  assert.equal(actionOf(key('Home')), 'top');
  assert.equal(actionOf(key('Home', { target: { tagName: 'INPUT' } })), null);
  assert.equal(actionOf(key('Home', { ctrlKey: true })), null);
});

test('L2-3: Home на вкладке — к началу, фокус на заголовок, диктор: «Наверху»; на листе — ничего', () => {
  const handlers = {};
  const doc = { addEventListener: (ev, fn) => { handlers[ev] = fn; }, querySelector: () => null };
  const log = [];
  let top = { kind: 'ops' };
  bindKeys(doc, { top: () => top, step: () => null, help() {}, say: (t) => log.push(['say', t]), toTop: () => log.push(['top']) });
  let prevented = 0;
  const ev = { key: 'Home', target: { tagName: 'BODY' }, preventDefault: () => { prevented += 1; } };
  handlers.keydown(ev);
  assert.deepEqual(log, [['top'], ['say', 'Наверху']]);
  assert.equal(prevented, 1);
  log.length = 0;
  top = { kind: 'ops', sheet: true };
  handlers.keydown(ev);
  assert.deepEqual(log, []);
});

test('L2-3: retap — повторное нажатие на активную вкладку (стек из одного экрана) идёт наверх; иначе — обычное переключение', () => {
  const log = [];
  const api = { toTop: () => log.push('top'), say: (t) => log.push(t) };
  assert.equal(retap([{ kind: 'ops' }], 'ops', api), true);
  assert.deepEqual(log, ['top', 'Наверху']);
  log.length = 0;
  assert.equal(retap([{ kind: 'ops' }, { kind: 'card' }], 'ops', api), false, 'глубже — на корень вкладки, как раньше');
  assert.equal(retap([{ kind: 'ops' }], 'cats', api), false);
  assert.equal(retap([{ kind: 'ops', sheet: true }], 'ops', api), false);
  assert.deepEqual(log, []);
});

// ——— 4. «Переводы» на 240 px ———
test('L2-4: на 240 px у «Переводы» поля не меньше 12 px, значок виден', () => {
  const m = css.match(/\/\* L2 \*\/[\s\S]*$/)[0];
  const rule = m.match(/\.toolbar \.chip-btn\[data-focus="transfers"\]\s*\{[^}]*\}/);
  assert.ok(rule, 'правило есть');
  assert.match(rule[0], /padding-inline:\s*(var\(--space-3\)|1[2-9]px)/);
  assert.match(rule[0], /gap:\s*6px/);
  assert.match(m, /\.toolbar \.chip-btn\[data-focus="transfers"\] > svg\s*\{[^}]*display:\s*(inline-block|block|inline)/);
});

// ——— 5. выбрать несколько ———
test('L2-5: «Выбрать несколько» — у позиций появляются флажки 44 px, чипов категории нет; «Готово» возвращает', () => {
  const e = { kind: 'card', ref: 'sms:7', data: FIVE() };
  let t = cardScreen(e, nav0());
  const toggle = btn(t, 'multi');
  assert.equal(seen(toggle), 'Выбрать несколько');
  assert.equal(toggle.attrs['aria-pressed'], 'false');
  press(toggle);
  assert.ok(e.multi, 'режим включён');
  t = cardScreen(e, nav0());
  const boxes = all(t, '<button').filter((b) => b.attrs.role === 'checkbox');
  assert.equal(boxes.length, 5);
  assert.ok(boxes.every((b) => b.attrs['aria-checked'] === 'false'));
  assert.ok(!all(t, '<button').some((b) => b.classes.includes('item-cat')), 'чипов категории нет');
  assert.equal(seen(btn(t, 'multi')), 'Готово');
  assert.equal(one(t, 'batch-go'), null, 'ничего не выбрано — кнопки смены нет');
  press(boxes[1]); press(boxes[2]);
  t = cardScreen(e, nav0());
  const go = byText(t, 'Сменить категорию (2)');
  assert.ok(go, 'кнопка с числом');
  assert.deepEqual(all(t, '<button').filter((b) => b.attrs['aria-checked'] === 'true').map((b) => b.attrs['data-focus']), ['pick:1', 'pick:2']);
  assert.match(heard(all(t, '<button').find((b) => b.attrs['data-focus'] === 'pick:1')), /ITEM 1/);
  press(btn(t, 'multi'));
  assert.ok(!e.multi);
  assert.ok(all(cardScreen(e, nav0()), '<button').some((b) => b.classes.includes('item-cat')));
});

test('L2-5: лист для нескольких — «N позиций станут «…»», заголовок с числом, без «Истории цены»', () => {
  const c = FIVE();
  const v = picker(c, { items: [1, 2, 3], chosen: F });
  assert.equal(v.title, 'Категория: 3 позиции');
  assert.equal(v.note, '3 позиции станут «продукты» — и в следующих чеках с ними.');
  assert.match(picker(c, { items: [1, 2, 3] }).note, /Отмеченные позиции сменят категорию/);
  assert.deepEqual(v.button, { label: 'Сменить на «продукты»', disabled: false });
  const same = picker(c, { items: [0, 4], chosen: H });
  assert.equal(same.button.disabled, true, 'все уже в этой категории');
  const mixed = card([item(0, H, 'хозяйство'), item(1, HY, 'гигиена')]);
  assert.equal(picker(mixed, { items: [0, 1], chosen: H }).button.disabled, false, 'у одной другая');
  const e = { kind: 'card', ref: 'sms:7', data: c, multi: { sel: [1, 2, 3] }, picker: { items: [1, 2, 3], q: '', chosen: F, all: false, group: null, from: 'batch' } };
  const t = cardScreen(e, nav0());
  assert.equal(one(t, 'sheet').getAttribute('aria-label'), 'Категория: 3 позиции');
  assert.ok(!all(t, '<button').some((b) => b.attrs['data-focus'] === 'price'));
  assert.match(seen(one(t, 'sheet')), /3 позиции станут «продукты»/);
});

// карточка со состоянием: пост меняет категорию позиции и возвращает свежую карточку
function world({ failAt = null, downAt = null } = {}) {
  const state = FIVE();
  const sent = [];
  const queued = [];
  const nav = nav0({
    enqueue: async (j) => { queued.push(j); return true; },
    post: async (path, body) => {
      sent.push({ path, body });
      const n = Number(/items\/(\d+)\//.exec(path)[1]);
      if (sent.length === downAt) return { error: 'down' };
      if (sent.length === failAt) return { error: 'refused', detail: 'нельзя' };
      state.receipt.items[n] = { ...state.receipt.items[n], account: body.to, cat: (CH.find((c) => c.account === body.to) || { name: 'без категории' }).name };
      return { data: { card: JSON.parse(JSON.stringify(state)) } };
    },
  });
  nav.later = (fn, ms) => { nav.timer = { fn, ms }; };
  nav.renders = 0;
  nav.render = () => { nav.renders += 1; };
  return { state, sent, queued, nav };
}
const startBatch = (w, sel = [1, 2, 3]) => {
  const e = { kind: 'card', ref: 'sms:7', data: JSON.parse(JSON.stringify(w.state)), multi: { sel: [...sel] },
    picker: { items: [...sel], q: '', chosen: F, all: false, group: null, from: 'batch' } };
  return e;
};

test('L2-5: «Сменить на …» шлёт смену каждой выбранной позиции по очереди; итог один; режим выбора закрыт', async () => {
  const w = world();
  const e = startBatch(w);
  press(btn(cardScreen(e, w.nav), 'sheet:submit'));
  await settle();
  assert.deepEqual(w.sent.map((s) => s.path), ['/api/tx/sms%3A7/items/1/category', '/api/tx/sms%3A7/items/2/category', '/api/tx/sms%3A7/items/3/category']);
  assert.ok(w.sent.every((s) => s.body.to === F && s.body.was === U));
  assert.equal(new Set(w.sent.map((s) => s.body.id)).size, 3, 'у каждой смены свой id');
  assert.equal(e.picker, null);
  assert.equal(e.multi, null);
  assert.match(e.notice.text, /Сменили 3 позиции на «продукты»/);
  assert.equal(e.notice.tone, 'good');
  assert.deepEqual(e.data.receipt.items.map((i) => i.account), [H, F, F, F, H]);
});

test('L2-5: во время смены кнопка показывает ход — «Меняем… 2 из 3»', async () => {
  const w = world();
  const e = startBatch(w);
  const seenLabels = [];
  w.nav.render = () => { if (e.picker) seenLabels.push(seen(btn(cardScreen(e, w.nav), 'sheet:submit'))); };
  press(btn(cardScreen(e, w.nav), 'sheet:submit'));
  await settle();
  assert.ok(seenLabels.includes('Меняем… 1 из 3'), seenLabels.join('|'));
  assert.ok(seenLabels.includes('Меняем… 2 из 3'));
});

test('L2-5: «Отменить» возвращает все позиции каждую в прежнюю категорию; плашка пропадает через 8 секунд', async () => {
  const w = world();
  const e = startBatch(w);
  press(btn(cardScreen(e, w.nav), 'sheet:submit'));
  await settle();
  assert.equal(w.nav.timer.ms, 8000);
  const undo = btn(cardScreen(e, w.nav), 'notice:undo');
  assert.ok(undo);
  assert.match(seen(one(cardScreen(e, w.nav), 'undo-what')), /3 позиции/);
  w.sent.length = 0;
  press(undo);
  await settle();
  assert.equal(w.sent.length, 3);
  assert.ok(w.sent.every((s) => s.body.was === F && s.body.to === U));
  assert.deepEqual(e.data.receipt.items.map((i) => i.account), [H, U, U, U, H]);
  assert.match(e.notice.text, /Вернули 3 позиции/);
  assert.equal(e.notice.undo, undefined, 'второй «Отменить» нет');
});

test('L2-5: отказ на второй позиции — остановка, итог «Сменили 1 из 3», без «Отменить» для не сделанного; первая отменяется', async () => {
  const w = world({ failAt: 2 });
  const e = startBatch(w);
  press(btn(cardScreen(e, w.nav), 'sheet:submit'));
  await settle();
  assert.equal(w.sent.length, 2, 'на третью не идём');
  assert.match(e.notice.text, /Сменили 1 из 3/);
  assert.match(e.notice.text, /нельзя/);
  assert.equal(e.notice.tone, 'bad');
  assert.deepEqual(e.notice.undo && e.notice.undo.batch.map((b) => b.n), [1]);
});

test('L2-5: Капуста не отвечает — остальные позиции встают в очередь по одной, как у одиночной смены', async () => {
  const w = world({ downAt: 2 });
  const e = startBatch(w);
  press(btn(cardScreen(e, w.nav), 'sheet:submit'));
  await settle();
  assert.equal(w.sent.length, 2, 'после «не отвечает» запросов больше нет');
  assert.deepEqual(w.queued.map((j) => j.n), [2, 3]);
  assert.match(e.notice.text, /в очереди/);
  assert.equal(e.notice.tone, 'warn');
});

test('L2-5: повторное нажатие кнопки во время смены не шлёт второй раз', async () => {
  const w = world();
  const e = startBatch(w);
  const b = btn(cardScreen(e, w.nav), 'sheet:submit');
  press(b); press(b);
  await settle();
  assert.equal(w.sent.length, 3);
});

test('L2-5: itemCats знает «как в записи» — основа заметки', () => {
  assert.equal(itemCats(FIVE()).filter((c) => c.ledger).length, 3);
});
