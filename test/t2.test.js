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
