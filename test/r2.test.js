// R2 (ревью Impeccable 28.11): «Категории» — восемь крупных и «Ещё N»; одно правило для имён категорий; штриховка только
// «сверх»; числа в списках — целыми динарами. Числа придуманы.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { all, one, seen } from './fakedom.js';
import { catsScreen, newCats, barsChart } from '../js/catscreen.js';
import { barsView } from '../js/cats.js';
import { periodOf } from '../js/period.js';

const cat = (i, rsd) => ({ key: `Expenses:Family:C${i}`, name: `категория ${i}`, rsd, share: rsd / 100000, limit: null, prev: rsd - 10 });
const MANY = Array.from({ length: 22 }, (_, i) => cat(i + 1, 10000 - i * 300));
const nav = (renders = []) => ({ today: () => '2026-11-26', render: () => renders.push(1), focus() {}, push() {}, get: async () => ({}), savePeriod() {} });
const entryOf = (cats) => {
  const e = newCats(periodOf('month', '2026-11-10'));
  e.data = { from: '2026-11-01', to: '2026-11-30', end: '2026-11-26', scope: 'all', cat: null, total: 100000,
    prev: { from: '2026-10-01', to: '2026-10-26', total: 90000 }, cats };
  return e;
};

test('R2: 22 категории — сначала 8 крупных и «Ещё 14 категорий»; нажатие раскрывает остальные и меняет подпись', () => {
  const e = entryOf(MANY);
  const renders = [];
  const rows = (t) => all(t, '<button').filter((b) => b.classes.includes('cat-row'));
  const t = catsScreen(e, nav(renders));
  assert.equal(rows(t).length, 8);
  const more = all(t, '<button').find((b) => /^Ещё 14 категорий/.test(seen(b)));
  assert.ok(more, 'кнопка «Ещё 14 категорий»');
  assert.equal(more.attrs['aria-expanded'], 'false');
  more.handlers.click({});
  assert.equal(e.showAll, true);
  assert.equal(renders.length, 1);
  const t2 = catsScreen(e, nav());
  assert.equal(rows(t2).length, 22);
  const less = all(t2, '<button').find((b) => /^Свернуть/.test(seen(b)));
  assert.ok(less && less.attrs['aria-expanded'] === 'true');
});

test('R2: категорий немного (до десяти) — все сразу, без «Ещё»', () => {
  const t = catsScreen(entryOf(MANY.slice(0, 10)), nav());
  assert.equal(all(t, '<button').filter((b) => b.classes.includes('cat-row')).length, 10);
  assert.equal(all(t, '<button').some((b) => /^Ещё/.test(seen(b))), false);
});

test('R2: имя категории в списке — с заглавной, как в заголовке её экрана; долю видно под именем, колонки «доля» нет', () => {
  const t = catsScreen(entryOf(MANY), nav());
  const first = all(t, '<button').find((b) => b.classes.includes('cat-row'));
  assert.match(seen(one(first, 'cat-name')), /^Категория 1$/);
  const head = one(t, 'cat-head');
  assert.doesNotMatch(seen(head), /доля/);
});

test('R2: «По месяцам» — месяц, который ещё идёт, не штриховкой (штриховка значит «сверх»), а контуром; легенда словами', () => {
  const v = barsView({ scope: 'all', points: [
    { from: '2026-10-01', to: '2026-10-31', rsd: 90000, partial: false, norm: 100000 },
    { from: '2026-11-01', to: '2026-11-30', rsd: 40000, partial: true, norm: 100000 }] }, '2026-11-26');
  const svg = all(barsChart(v), '<svg')[0];
  assert.equal(all(svg, '<pattern').length, 0, 'шаблона штриховки нет');
  const cols = all(svg, 'bar-col');
  assert.ok(cols[1].classes.includes('partial'));
  assert.equal(cols[1].attrs.fill, undefined);
  assert.match(v.legend, /Контур — месяц ещё идёт/);
});
