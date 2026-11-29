// Этап Z (раунд 11): экран лимита одинаков с любого входа — «Самые дорогие» и ссылка на категорию есть всегда.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { all, one, seen } from './fakedom.js';
import { createPins } from '../js/pins.js';
import { catsScreen, loadCats, newLimit } from '../js/catscreen.js';

const text = (el) => String(seen(el)).replace(/\s+/g, ' ').trim();
const HEALTH = { month: '2026-11', closed: false, left: -257, norm: 257975, spent: 258233, zone: { status: 'savings', word: 'тратим отложенное' },
  limits: [{ key: 'транспорт', name: 'транспорт', label: 'транспорт', state: 'over', spent: 26273, limit: 5876, over: 20397 },
    { key: 'еда вне дома', name: 'еда вне дома', label: 'еда вне дома', state: 'over', spent: 31000, limit: 29381, over: 1619 }] };
const P = { from: '2026-11-01', to: '2026-11-30', end: '2026-11-28', scope: 'scale' };
const TR = { ...P, cat: 'Expenses:Family:Transport', name: 'транспорт', total: 26273, prev: null,
  limit: { name: 'транспорт', own: false, limit: 5876, spent: 26273 },
  cats: [{ key: 'Expenses:Family:Transport:Bike', name: 'велосипед', rsd: 24930, share: 0.95, exact: false },
    { key: 'Expenses:Family:Transport:Taxi', name: 'такси', rsd: 1343, share: 0.05, exact: false }],
  top: [{ ref: 'b1', where: 'MAGNUM BIKE', date: '2026-11-12', rsd: 24930, cats: ['велосипед'] }] };
const ALL = { ...P, cat: null, total: 258000, prev: null, cats: [
  { key: 'Expenses:Family:Transport', name: 'транспорт', rsd: 26273, share: 0.1, limit: { name: 'транспорт', own: false, limit: 5876, spent: 26273 } },
  { key: 'Expenses:Family:Restaurants', name: 'рестораны', rsd: 8000, share: 0.03, limit: { name: 'еда вне дома', own: false, limit: 29381, spent: 31000 } },
  { key: 'Expenses:Family:Delivery', name: 'доставка', rsd: 2000, share: 0.01, limit: { name: 'еда вне дома', own: false, limit: 29381, spent: 31000 } }] };
const sub = (cat, name, top) => ({ ...TR, cat, name, cats: [], top });
function api() {
  return async (path) => {
    const cat = new URLSearchParams(path.split('?')[1]).get('cat');
    if (!cat) return { data: ALL };
    if (cat === 'Expenses:Family:Transport') return { data: TR };
    if (cat === 'Expenses:Family:Restaurants') return { data: sub(cat, 'рестораны', [{ ref: 'r1', where: 'Lala', date: '2026-11-03', rsd: 5000, cats: [] }]) };
    if (cat === 'Expenses:Family:Delivery') return { data: sub(cat, 'доставка', [{ ref: 'd1', where: 'Wolt', date: '2026-11-05', rsd: 7000, cats: [] }]) };
    return { error: 'refused', detail: 'нет', status: 400 };
  };
}
const nav = () => { const n = { pushed: [], renders: 0, push(e) { n.pushed.push(e); }, render() {}, focus() {}, today: () => '2026-11-28',
  health: () => HEALTH, get: api(), savePeriod() {}, pins: createPins(null) }; return n; };

test('Z1: общий лимит с одной категорией — экран этой категории: подкатегории, «Самые дорогие»', async () => {
  const n = nav();
  const e = newLimit('2026-11', 'транспорт', 'Транспорт');
  await loadCats(e, n);
  const tree = catsScreen(e, n);
  assert.equal(e.cat, 'Expenses:Family:Transport');
  assert.deepEqual(all(tree, 'cat-row').filter((r) => r.getAttribute('data-focus')).map((r) => r.getAttribute('data-focus')),
    ['cat:Expenses:Family:Transport:Bike', 'cat:Expenses:Family:Transport:Taxi']);
  assert.match(text(tree), /Самые дорогие.*MAGNUM BIKE.*24 930/);
  assert.ok(!all(tree, 'link').some((x) => /^Категория «/.test(text(x))), 'Q5: ссылки на экран категории нет — экран её уже показывает');
});

test('Z1: общий лимит из нескольких категорий — «Самые дорогие» собраны по его категориям, крупные первыми', async () => {
  const n = nav();
  const e = newLimit('2026-11', 'еда вне дома', 'Еда вне дома');
  await loadCats(e, n);
  const tree = catsScreen(e, n);
  assert.match(text(tree), /Самые дорогие.*Wolt.*Lala/);
  assert.deepEqual(all(tree, 'cat-row').filter((r) => r.getAttribute('data-focus')).length, 2);
});

import { topicsFor } from '../js/help.js';
test('Z8: «можно в день» и «можно ли потратить» — «Что делать» для кончившейся нормы', () => {
  for (const family of [false, true]) {
    for (const id of ['can-spend', 'per-day']) {
      const t = topicsFor({ family }).find((x) => x.id === id);
      assert.match(t.do, /отложите необязательное до 1-го числа; обязательные платежи идут как шли/, id);
      assert.doesNotMatch(t.do, /—/);
    }
  }
});

import { faultText } from '../js/api.js';
import { loadOf } from '../js/snapshot.js';
test('Z7: ошибка Капусты называет, что не загрузилось, и что делать', () => {
  assert.equal(faultText(loadOf('budget')), 'Мак ответил ошибкой при загрузке бюджета. Нажмите «Повторить» через минуту. Если не пройдёт, закройте Капусту и откройте её из чата заново.');
});

import { readFileSync } from 'node:fs';
import { periodHome } from '../js/monthnav.js';
const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
test('Z8: экран одного дня — «К сегодня», у периода — «К текущему периоду»', () => {
  let got = null;
  const home = periodHome({ kind: 'custom', from: '2026-11-10', to: '2026-11-10' }, '2026-11-29', (p) => { got = p; });
  assert.equal(home.label, 'К сегодня');
  home.run();
  assert.deepEqual(got, { kind: 'custom', from: '2026-11-29', to: '2026-11-29' });
  assert.equal(periodHome({ kind: 'custom', from: '2026-11-29', to: '2026-11-29' }, '2026-11-29', () => {}), null);
  assert.equal(periodHome({ kind: 'month', from: '2026-10-01', to: '2026-10-31' }, '2026-11-29', () => {}).label, 'К текущему периоду');
});
test('Q7: «Отложить» — точечный контур и светлая заливка; штриховки нет (она значит только «сверх»)', () => {
  assert.match(css, /\.swatch-box\[style\*="--split-5"\] \{[^}]*dotted/);
  assert.doesNotMatch(css.match(/\.swatch-box\[style\*="--split-5"\][^}]*\}/)[0], /repeating/);
});
test('Z9: касание термина — не меньше 44 px при любой высоте строки', () => {
  assert.match(css, /\.term::after \{[^}]*inset: calc\(\(44px - 100%\) \/ -2\) -4px/);
});
test('Z8: кольцо фокуса на вопросе справки — снаружи заголовка, не поверх текста', () => {
  assert.match(css, /\.help-sheet h4:focus-visible \{ outline-offset: 3px; \}/);
});

// R13: сегмент «Отложить» в полосе — тот же точечный контур, что в легенде, не сплошной
test('R13: сегмент «Отложить» в полосе — точечный контур, без сплошной обводки', () => {
  const rules = css.match(/\.alloc > span\[style\*="--split-5"\][^{]*\{[^}]*\}/g).join('\n');
  assert.match(rules, /dotted/);
  assert.doesNotMatch(rules, /box-shadow/);
});
