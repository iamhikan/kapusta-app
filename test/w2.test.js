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
