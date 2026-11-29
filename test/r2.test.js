// R2 (ревью Impeccable 28.11): «Категории» — восемь крупных и «Ещё N»; одно правило для имён категорий; штриховка только
// «сверх»; числа в списках — целыми динарами. Числа придуманы.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { all, one, seen } from './fakedom.js';
import { catsScreen, newCats, barsChart } from '../js/catscreen.js';
import { barsView } from '../js/cats.js';
import { periodOf } from '../js/period.js';
import { newOps, opsScreen } from '../js/screens.js';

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

// ——— числа: в списках целые динары, в карточке операции — точная сумма ———
import { cardView, dayExtra, dayTotal, opRow } from '../js/ops.js';
const sp = (s) => s.replace(/(\d) (\d{3})/g, '$1 $2');
const spend = (rsd, extra = {}) => ({ ref: 'a:1', date: '2026-11-11', where: 'Lidl', what: '', kind: 'spend', cats: ['продукты'], src: 'нал Алексея',
  amount: { number: rsd, currency: 'RSD' }, rsd, receipt: false, flag: false, ...extra });

test('R2: в списке сумма траты — целые динары (664,68 → 665); в карточке операции — точно, с копейками', () => {
  const r = opRow(spend(664.68));
  assert.equal(r.amount, '665 RSD');
  assert.equal(opRow(spend(500)).amount, '500 RSD');
  assert.equal(opRow(spend(664.68), { exact: true }).amount, '664,68 RSD');
  assert.equal(cardView(spend(664.68)).row.amount, '664,68 RSD');
  assert.equal(opRow(spend(0.29)).amount, '0 RSD');
});

test('R2: валюта — «400 €», эквивалент в динарах второй строкой целыми и с «≈»; дробная валюта — как есть', () => {
  const r = opRow(spend(47052.88, { amount: { number: 400, currency: 'EUR' } }));
  assert.equal(r.amount, '400 €');
  assert.equal(r.amountSub, sp('≈ 47 053 RSD'));
  assert.equal(opRow(spend(1000, { amount: { number: 8.5, currency: 'EUR' } })).amount, '8,50 €');
});

test('R2: итог дня и вторая сумма дня — целыми динарами', () => {
  assert.equal(dayTotal({ sum: 1234.56 }), sp('1 235'));
  assert.equal(dayExtra({ sum: 2000.4, plain: 1500.5 }).value, sp('1 501'));
});

test('R2: доход и перевод в списке — целые динары', () => {
  const inc = opRow({ ...spend(100.4), kind: 'income', amount: { number: 100.4, currency: 'RSD' } });
  assert.equal(inc.amount, '+100 RSD');
  const tr = opRow({ ref: 't:1', kind: 'transfer', where: 'Перелив', date: '2026-11-11', rsd: 2000.5, legs: [
    { name: 'нал Алексея', number: -2000.5, currency: 'RSD' }, { name: 'нал Ангелины', number: 2000.5, currency: 'RSD' }] });
  assert.equal(tr.amount, sp('2 001 RSD'));
});

// ——— листы: кнопка «Показать» знает число фильтров; «Сменить» не уходит за край ———
import { readFileSync } from 'node:fs';
import { loadOps } from '../js/screens.js';
import { picker } from '../js/recat.js';

test('R2: лист «Фильтры» — на кнопке число выбранных фильтров; «Сбросить» всегда на виду', () => {
  const e = newOps('2026-11');
  e.pages = [{ days: [], total: 0, count: 0, next: null }];
  e.sheet = true;
  const n = { ...nav(), accounts: () => [], balanceOf: () => null, queued: () => [] };
  const label = (t) => seen(all(t, '<button').find((b) => b.attrs['data-focus'] === 'sheet:show'));
  assert.equal(label(opsScreen(e, n)), 'Показать');
  e.draft = { ...e.f, who: 'aleksey', flag: true };
  assert.equal(label(opsScreen(e, n)), 'Показать · 2 фильтра');
  e.draft = { ...e.f, source: 'receipt' };
  assert.equal(label(opsScreen(e, n)), 'Показать · 1 фильтр');
  const reset = all(opsScreen(e, n), '<button').find((b) => b.attrs['data-focus'] === 'sheet:reset');
  assert.equal(seen(reset), 'Сбросить');
  // Z6: как у других листов — «Закрыть» в шапке; последняя строка не прячется под затемнением липкой кнопки
  const close = all(opsScreen(e, n), '<button').find((b) => b.attrs['data-focus'] === 'sheet:close');
  assert.equal(seen(close), 'Закрыть');
  close.handlers.click({});
  assert.equal(e.sheet, false);
  assert.match(readFileSync(new URL('../style.css', import.meta.url), 'utf8'), /\.sheet > \.toggle \{ margin-bottom: calc\(14px \+ var\(--space-2\)\); \}/);
});

test('R2: лист выбора категории — «Категория: Кофейня», не «Категория для Кофейня»', () => {
  const card = { where: 'Кофейня', change: { accounts: ['a:Food'], choices: [{ account: 'a:Food', name: 'продукты' }] }, receipt: null };
  assert.equal(picker(card).title, 'Категория: Кофейня');
});

const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
test('R2: кнопка листа не уходит за край — прилипает к низу листа', () => {
  assert.match(css, /\.sheet > \.button\s*\{[^}]*position: sticky/);
});

test('R2: поле поиска — одна «×» (родную скрываем), лупа не сжимается, поле не ниже 44 px', () => {
  assert.match(css, /\.search input::-webkit-search-cancel-button\s*\{[^}]*display: none/);
  assert.match(css, /\.search > svg\s*\{[^}]*flex: none/);
  assert.match(css, /\.search\s*\{[^}]*min-height: 44px/);
});

// ——— мелочи: имя места, цена с одной точкой ———
import { place } from '../js/ops.js';
import { priceView } from '../js/shop.js';

test('R2: имя места — без пустых частей между запятыми и кода страны в конце', () => {
  assert.equal(place('DOMACA TRGOVINA, , RS'), 'DOMACA TRGOVINA');
  assert.equal(place('DM, Novi Sad, RS'), 'DM, Novi Sad');
  assert.equal(place('Lidl'), 'Lidl');
  assert.equal(place('RS'), 'RS', 'одно имя не режем');
  assert.equal(place(', ,'), '', 'пусто — пусто');
  assert.equal(opRow(spend(100, { where: 'MAXI, , RS' })).where, 'MAXI');
  assert.equal(cardView(spend(100, { where: 'MAXI, , RS' })).title, 'MAXI');
});

test('R2: цена по одному чеку — словами, без графика', () => {
  const b = { name: 'MLEKO 1L', count: 1, store: 'Lidl', unit: 'шт', kind: '', change: '', stores: [],
    history: [{ day: '2026-11-03', price: 129.9, store: 'Lidl' }] };
  const v = priceView(b, '2026-11-26');
  assert.equal(v.chart, null);
  assert.match(v.big.meta, /Lidl, 3 ноября · пока одна покупка/);
  const two = priceView({ ...b, count: 2, history: [...b.history, { day: '2026-11-10', price: 139.9, store: 'Lidl' }] }, '2026-11-26');
  assert.ok(two.chart);
});

test('R2: светлая «до 4 тыс.» в тёмной теме не пропадает — у образца контур', () => {
  assert.match(css, /\.swatch-box\[class\*="heat-"\]\s*\{[^}]*box-shadow: inset 0 0 0 1px/);
});
