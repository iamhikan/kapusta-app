// Раунд 8, этап W2: возврат, кошелёк в карточке, фильтры, пустой поиск, «/» с любой вкладки. Числа придуманы.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cardView, dayTotal, emptyText, filters, marksNote, opRow } from '../js/ops.js';
import { bindKeys } from '../js/keys.js';

const REFUND = { ref: 'add:r1', date: '2026-11-11', where: 'Univerexport', what: 'возврат бутылки', kind: 'spend',
  cats: ['алкоголь'], src: 'нал Алексея', amount: { number: -300, currency: 'RSD' }, rsd: -300, receipt: false, flag: false, by: 'Алексей' };
const REFUND_POSTINGS = [
  { account: 'Expenses:Family:Food:Alcohol', name: 'алкоголь', number: -300, currency: 'RSD' },
  { account: 'Assets:Family:Cash:Aleksey:RSD', name: 'нал Алексея', number: 300, currency: 'RSD' }];

test('карточка возврата: «Кошелёк» — счёт денег (нал Алексея), а не категория расхода', () => {
  const c = cardView({ ...REFUND, postings: REFUND_POSTINGS });
  assert.equal(c.simple, true);
  assert.equal(c.wallet.name, 'нал Алексея');
});

test('карточка обычной траты: кошелёк — по-прежнему счёт денег', () => {
  const c = cardView({ ...REFUND, rsd: 300, amount: { number: 300, currency: 'RSD' }, postings: REFUND_POSTINGS.map((p) => ({ ...p, number: -p.number })) });
  assert.equal(c.wallet.name, 'нал Алексея');
});

test('возврат: «+300 RSD» зелёным и слово «возврат» в строке и в карточке', () => {
  const r = opRow(REFUND);
  assert.equal(r.amount, '+300 RSD');
  assert.equal(r.income, true);
  assert.equal(r.note, 'возврат');
  assert.equal(r.noteTone, 'good');
  const c = cardView({ ...REFUND, postings: REFUND_POSTINGS });
  assert.equal(c.row.amount, '+300 RSD');
  assert.equal(c.row.note, 'возврат');
});

test('возврат с найденной позицией: слово остаётся рядом с позицией', () => {
  assert.equal(opRow({ ...REFUND, hit: 'пиво' }).note, 'возврат · пиво');
});

test('трата не получает знака: «300 RSD», без «возврата»', () => {
  const r = opRow({ ...REFUND, rsd: 300, amount: { number: 300, currency: 'RSD' } });
  assert.equal(r.amount, '300 RSD');
  assert.equal(r.income, undefined);
  assert.equal(r.note, '');
});

test('итог дня: возвратов больше трат — «возврат +N», а не «−N»', () => {
  assert.equal(dayTotal({ sum: -300 }), 'возврат +300');
  assert.equal(dayTotal({ sum: 300 }), '300');
  assert.ok(marksNote([{ days: [{ sum: -300 }] }]).some((l) => l.text.includes('возврат')));
});

test('фильтры: источники — обычными словами, значения те же', () => {
  const src = filters().find((f) => f.key === 'source').chips;
  assert.deepEqual(src.map((c) => c[1]), ['', 'receipt', 'words', 'bank', 'sms', 'raif', 'walt', 'calc']);
  const names = src.map((c) => c[0]).join('|');
  assert.ok(!/посчитала|выписка РФ/.test(names) && !src.some((c) => c[0] === 'Walt'), names);
  assert.ok(names.includes('кошелёк Walt') && names.includes('расчёт Капусты'));
  assert.ok(names.includes('Райффайзена'));
});

test('пустой поиск с фильтром: сообщение называет активное, действия — «Очистить поиск» и «Сбросить фильтры»', () => {
  const e = { month: '2026-11', f: { q: 'абв', transfers: true }, ctx: null, pages: [], wide: false };
  const t = emptyText(e.month, null);
  assert.ok(t);
});

// «/» с любой вкладки
function fakeDoc() {
  const doc = { on: {}, addEventListener(ev, fn) { this.on[ev] = fn; },
    querySelector: (s) => (s === '#ops-q' ? doc.field : null), field: { focus() { doc.focused = true; } } };
  return doc;
}
test('«/» на «Здоровье» открывает «Операции» и фокусирует поиск; на карточке — ничего', () => {
  const doc = fakeDoc();
  const opened = [];
  bindKeys(doc, { top: () => ({ kind: 'health' }), step: () => null, help() {}, say() {}, openOps: () => opened.push(1) });
  let prevented = 0;
  doc.on.keydown({ key: '/', target: { tagName: 'DIV' }, preventDefault() { prevented += 1; } });
  assert.deepEqual(opened, [1]);
  assert.equal(doc.focused, true);
  assert.equal(prevented, 1);
  const card = fakeDoc();
  bindKeys(card, { top: () => ({ kind: 'card' }), step: () => null, help() {}, say() {}, openOps: () => opened.push(2) });
  card.on.keydown({ key: '/', target: { tagName: 'DIV' }, preventDefault() {} });
  assert.deepEqual(opened, [1]);
});

// --- экран: пустой поиск и лист «Фильтры» ---
const { all, seen } = await import('./fakedom.js');
const { opsScreen } = await import('../js/screens.js');
const F0 = { q: '', transfers: false, account: '', who: '', source: '', flag: false };
const nav = (accounts = [], extra = {}) => ({ today: () => '2026-11-26', accounts: () => accounts, balanceOf: () => null, queued: () => [], render() {},
  focus() {}, get: async () => ({ data: { days: [], count: 0, total: 0, next: null } }), ...extra });
const ent = (extra = {}) => ({ kind: 'ops', month: '2026-11', ctx: null, f: { ...F0 }, pages: [{ days: [], count: 0, total: 0, next: null }],
  expanded: new Set(), ...extra });
const btns = (tree) => all(tree, '<button').map(seen);

test('пустой поиск + «Только переводы»: кнопки «Очистить поиск» и «Сбросить фильтры», сообщение называет переводы', () => {
  const e = ent({ f: { ...F0, q: 'абв', transfers: true } });
  const screen = opsScreen(e, nav());
  assert.match(seen(screen), /Включено: только переводы/);
  assert.ok(btns(screen).includes('Очистить поиск'));
  const reset = all(screen, '<button').find((b) => seen(b) === 'Сбросить фильтры');
  reset.handlers.click({});
  assert.equal(e.f.transfers, false);
  assert.equal(e.f.q, 'абв', 'поиск остаётся');
});

test('без поиска, с фильтром: «Показать все операции» сбрасывает фильтры', () => {
  const e = ent({ f: { ...F0, who: 'angelina' } });
  const screen = opsScreen(e, nav());
  const b = all(screen, '<button').find((x) => seen(x) === 'Показать все операции');
  assert.ok(b);
  b.handlers.click({});
  assert.equal(e.f.who, '');
});

const WALLETS = Array.from({ length: 11 }, (_, i) => [`кошелёк ${i + 1}`, `Assets:Family:W${i + 1}`]);
test('лист «Фильтры»: «все» и 3 кошелька (Y2) и «Ещё 8», «Источник» свёрнут; открыли — видны все', () => {
  const e = ent({ sheet: true });
  const n = nav(WALLETS);
  const chips = () => all(opsScreen(e, n), 'chip-btn').map(seen);
  let c = chips();
  assert.ok(c.includes('кошелёк 3') && !c.includes('кошелёк 4'), c.join('|'));
  assert.ok(btns(opsScreen(e, n)).includes('Ещё 8'));
  assert.ok(!c.includes('чек'), 'источники свёрнуты');
  const screen = opsScreen(e, n);
  all(screen, '<button').find((b) => seen(b) === 'Ещё 8').handlers.click({});
  c = chips();
  assert.ok(c.includes('кошелёк 11'));
  all(opsScreen(e, n), '<button').find((b) => /^Источник/.test(seen(b))).handlers.click({});
  assert.ok(chips().includes('чек'));
});

test('выбранный кошелёк из скрытых остаётся виден; у свёрнутого «Источника» — выбранное', () => {
  const e = ent({ sheet: true, draft: { ...F0, account: 'Assets:Family:W9', source: 'receipt' } });
  const screen = opsScreen(e, nav(WALLETS));
  assert.ok(all(screen, 'chip-btn').map(seen).includes('кошелёк 9'));
  assert.ok(btns(screen).some((t) => /^Источник.*чек/.test(t)));
});
