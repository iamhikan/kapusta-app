// Этап P5 (повтор ревью ui2: 32/40). Подпись «осталось в лимитах» — только над блоком лимитов в пределах; закреплённые
// лимиты — своя группа.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { all, seen } from './fakedom.js';
import { view } from '../js/health.js';
import { homeBody, ui } from '../js/summary.js';
import { createPins } from '../js/pins.js';
import { budgetView } from '../js/budget.js';
import { moreScreen } from '../js/more.js';

const raw = (el) => (typeof el === 'string' ? el : (el.kids || []).map(raw).join('')).replace(/\s+/g, '');
const text = (el) => String(seen(el)).replace(/\s+/g, ' ').trim();
const L = (key, spent, limit, state, extra = {}) =>
  ({ key, name: key, label: key, state, spent, limit, over: Math.max(0, Math.round(spent - limit)), ...extra });
const NOV = {
  month: '2026-11', date: '2026-11-28', day: 28, days: 30, closed: false,
  zone: { status: 'savings', word: 'тратим отложенное' }, norm: 257975, spent: 258233, left: -257, plan_today: 240777,
  per_day: null, regular: 133132, oneoff: 47053, hidden: [], forecast: 276678,
  limits: [L('красота', 53342, 5876, 'over'), L('транспорт', 26273, 5876, 'over'), L('продукты', 43275, 52886, 'ok'),
    L('спорт', 3649, 8814, 'ok'), L('одежда', 0, 15278, 'ok')],
  regulars: [], balances: [], balances_total: 1, empty: [], curve: [[1, 2000], [28, 258233]],
  fresh: { last: '2026-11-28 15:19', now: '2026-11-28T21:33' }, view: 'all', available: { total: 316737, left: 58504 },
};
const nav = (pins) => ({ pins, push() {}, render() {}, focus() {}, today: () => '2026-11-28', health: () => NOV });
const pinned = (...keys) => { const p = createPins(null); p.list = keys; return p; };
// порядок подписей и строк в карточке: «#caption» / ключ строки
const flow = (tree) => tree.kids.flat(Infinity).filter((k) => k && k.classes)
  .map((k) => (k.classes.includes('within-head') ? `# ${text(k)}` : k.getAttribute && k.getAttribute('data-focus')))
  .filter(Boolean).filter((x) => x.startsWith('#') || x.startsWith('limit:'));
const card = () => all(homeBody(view(NOV), NOV, nav(pinned())).flat(Infinity).filter(Boolean).find((x) => x.classes && x.classes.includes('limits-list')), 'limits-list')[0];
const healthFlow = (pins, data = NOV) => {
  ui.all = true;
  const body = homeBody(view(data), data, nav(pins)).flat(Infinity).filter(Boolean);
  return flow(body.find((x) => x.classes && x.classes.includes('limits-list')));
};
const CAP = '# Осталось в лимитах, но новая трата и здесь идёт сверх нормы';

test('P5: никто не закреплён — подпись только над блоком «осталось»', () => {
  assert.deepEqual(healthFlow(pinned()), ['limit:красота', 'limit:транспорт', CAP, 'limit:продукты', 'limit:спорт', 'limit:одежда']);
});

test('P5: закреплён лимит в пределах — своя группа, подпись не над всей карточкой и не над «сверх»', () => {
  assert.deepEqual(healthFlow(pinned('продукты')), ['# Закреплённые', 'limit:продукты', '# Остальные', 'limit:красота', 'limit:транспорт',
    CAP, 'limit:спорт', 'limit:одежда']);
});

test('P5: закреплён лимит сверх — группа «Закреплённые», потом «осталось» с подписью', () => {
  assert.deepEqual(healthFlow(pinned('красота')), ['# Закреплённые', 'limit:красота', '# Остальные', 'limit:транспорт', CAP,
    'limit:продукты', 'limit:спорт', 'limit:одежда']);
});

test('P5: закреплены оба вида — после группы сразу блок «осталось», без лишней метки', () => {
  const rest = { ...NOV, limits: NOV.limits.filter((l) => l.key !== 'транспорт') };
  assert.deepEqual(healthFlow(pinned('красота', 'продукты'), rest), ['# Закреплённые', 'limit:красота', 'limit:продукты', CAP,
    'limit:спорт', 'limit:одежда']);
});

test('P5: норма не кончилась — подписи «осталось» нет; закреплённые — своей группой (X1: вместо булавки)', () => {
  const calm = { ...NOV, left: 100000, norm: 400000, spent: 100000 };
  assert.deepEqual(healthFlow(pinned('продукты'), calm).filter((x) => x.startsWith('#')), ['# Закреплённые', '# Остальные']);
  assert.deepEqual(healthFlow(pinned(), calm).filter((x) => x.startsWith('#')), [], 'не закреплено — подписей нет');
});

// Y1 (критика раунда 10, минимализм): строк лимитов в «Бюджете» нет — закреплённые группы только на «Здоровье»
test('P5→Y1: «Бюджет» — без строк лимитов и их групп: лимиты по плану списком без групп', () => {
  const B = { month: '2026-11', norm: 257975, free: 62886, income: null, groups: [], plan: null, savings: null,
    limits: { rsd: 100, eur: null, rows: NOV.limits.map((l) => ({ name: l.key, rsd: l.limit })) } };
  const tree = moreScreen({ kind: 'budget', month: '2026-11', data: B }, nav(pinned('продукты')));
  assert.equal(all(tree, 'within-head').length, 0);
  assert.equal(all(tree, 'limit').length, 0);
  assert.equal(all(tree, 'plan-limit').length, 5);
});

// ——— находка 6: «Потрачено» и платёж больше обычного — одной фразой, словами семьи ———
import { topicsFor } from '../js/help.js';
import { OVER_HINT } from '../js/health.js';

test('P5: правило «платёж больше обычного» — одни слова везде, без «идёт только то, что вышло»', () => {
  const said = [OVER_HINT, ...topicsFor({ family: false }).map((t) => t.a)].join(' ');
  assert.doesNotMatch(said, /только то, что вышло/);
  assert.doesNotMatch(said, /заложен/);
  assert.match(OVER_HINT, /в «Потрачено за месяц» идёт только то, на сколько он больше/);
  for (const id of ['over', 'mandatory', 'marks']) {
    assert.match(topicsFor({ family: false }).find((t) => t.id === id).a, /Платёж больше обычного: в «Потрачено за месяц» идёт только то, на сколько он больше/, id);
  }
});

// ——— находка 7: в «Что делать» названный экран — ссылка: закрывает лист и открывает экран ———
import { helpSheet } from '../js/help.js';

test('P5: «Что делать» — «Категории» ссылкой: лист закрывается, экран открывается', () => {
  const went = [];
  const sheet = helpSheet({ family: false, topic: 'zone-over', q: '', close() {}, query() {}, go: (s) => went.push(s) });
  const links = all(sheet, 'help-go').filter((b) => all(b, 'help-go').length === 0 || true);
  const item = all(sheet, 'help-pick')[0];
  const link = all(item, 'help-go')[0];
  assert.ok(link, 'ссылка есть в выделенном ответе');
  assert.equal(link.tag, 'button');
  assert.equal(text(link), '«Категории»');
  link.handlers.click({ target: link, currentTarget: link });
  assert.deepEqual(went, ['cats']);
  assert.ok(links.length >= 1);
});

test('P5: без go (старый вызов) «Что делать» — обычный текст', () => {
  const sheet = helpSheet({ family: false, topic: 'zone-over', q: '', close() {}, query() {} });
  assert.equal(all(sheet, 'help-go').length, 0);
  assert.match(text(all(sheet, 'help-pick')[0]), /откройте «Категории»/);
});

// ——— находка 8: 🔁 📌 — одна легенда на каждом списке со значками; у значка — слово (title и диктор) ———
import { glyphLegend, limitRow } from '../js/limitrow.js';

test('P5: легенда значков — «🔁 регулярная · 📌 обязательная», только использованные; нет значков — нет строки', () => {
  assert.equal(glyphLegend([]), null);
  assert.equal(raw(glyphLegend(['🔁', '🔁'])), '🔁регулярная');
  assert.equal(raw(glyphLegend(['📌', '🔁'])), '🔁регулярная·📌обязательная');
});

test('P5: «Здоровье» — легенда над списком, где есть строка со значком', () => {
  const data = { ...NOV, limits: [...NOV.limits], regulars: [{ key: 'банк', label: 'банк', kind: 'regular', spent: 5000, limit: 2500, norm: 2500, carry: 0, over: 2500 }] };
  ui.all = true;
  const body = homeBody(view(data), data, nav(pinned())).flat(Infinity).filter(Boolean);
  const hint = body.find((x) => x.classes && x.classes.includes('marks-hint'));
  assert.equal(raw(hint), '🔁регулярная');
  const none = homeBody(view(NOV), NOV, nav(pinned())).flat(Infinity).filter(Boolean);
  assert.equal(none.find((x) => x.classes && x.classes.includes('marks-hint')), undefined);
});

test('P5: «Бюджет» — легенда над группами со значком; у значка строки лимита — title и слово диктору', () => {
  const B = { month: '2026-11', norm: 257975, free: 62886, income: { rsd: 500000 }, plan: null, savings: null,
    groups: [{ name: 'Обязательные', rsd: 10, rows: [] }, { name: 'Регулярные платежи', rsd: 10, rows: [] }],
    limits: { rsd: 1, eur: null, rows: [] } };
  const tree = moreScreen({ kind: 'budget', month: '2026-11', data: B }, nav(pinned()));
  // P7: значок у складки стоит рядом со словом («📌 Обязательные») — легенда не нужна; своя строка лимита со значком — нужна
  assert.equal(all(tree, 'marks-hint').length, 0, 'у складок легенды нет');
  assert.match(raw(tree), /📌Обязательные/);
  assert.match(raw(tree), /🔁Регулярныеплатежи/);
  const row = limitRow({ name: 'банк', spent: '1', limit: '2', glyph: '🔁', fill: 0.5 }, { open() {} });
  const g = all(row, 'limit-glyph')[0];
  assert.equal(g.getAttribute('title'), 'регулярная трата');
  assert.match(raw(all(row, 'sr')[0]), /регулярнаятрата/);
});

// P7: значки на «Бюджете» стоят только у складок «Обязательные» и «Регулярные», рядом со словом: над лимитами легенды нет
test('P7: «Бюджет» — над карточкой лимитов нет легенды значков; в строках лимитов значки появятся — легенда над списком', () => {
  const B = { month: '2026-11', norm: 257975, free: 62886, income: { rsd: 500000 }, plan: null, savings: null,
    groups: [{ name: 'Регулярные платежи', rsd: 10, rows: [] }],
    limits: { rsd: 1, eur: null, rows: [] } };
  const tree = moreScreen({ kind: 'budget', month: '2026-11', data: B }, nav(pinned()));
  const kids = tree.kids.flat(Infinity).filter(Boolean);
  assert.equal(kids.findIndex((x) => x.classes && x.classes.includes('marks-hint')), -1);
});
