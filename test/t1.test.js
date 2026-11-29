// Этап T1 (четвёртый круг ревью ui2, критика A3 28.11.2026: 29/40, согласованность 2). Лимит рисуется одной строкой и
// в одном порядке (закреплённые, сверх лимита, по доле израсходованного) на «Здоровье» и в «Бюджете»; у лимита — один
// экран; вывод «Бюджета» — та же фраза, что на «Здоровье». Слова зоны — простые; исчерпанная норма не обещает
// «можно потратить». Числа NOV — /api/health стенда 28.11 (копия ledger), остальное придумано.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { all, heard, one, seen } from './fakedom.js';
import { view } from '../js/health.js';
import { homeBody, summary, ui } from '../js/summary.js';
import { createPins, order } from '../js/pins.js';
import { budgetView } from '../js/budget.js';
import { moreScreen } from '../js/more.js';
import { catsScreen, loadCats, newCats, newLimit } from '../js/catscreen.js';
import { daysView } from '../js/days.js';

const flat = (s) => String(s).replace(/\s+/g, ' ').trim();
const text = (el) => flat(seen(el));

const L = (key, spent, limit, state, extra = {}) =>
  ({ key, name: key, label: key, state, spent, limit, over: Math.max(0, Math.round(spent - limit)), ...extra });
const REG = (key, spent, norm, kind = 'regular') => ({ key, label: key, kind, basis: 'обычно за месяц', spent, limit: norm,
  norm, carry: 0, over: Math.max(0, spent - norm) });

const NOV = {
  month: '2026-11', date: '2026-11-28', day: 28, days: 30, closed: false,
  zone: { status: 'savings', word: 'тратим отложенное' }, norm: 257975, spent: 258233, left: -257, plan_today: 240777,
  per_day: null, regular: 133132, oneoff: 47053, hidden: [], forecast: 276678,
  limits: [L('красота', 53342, 5876, 'over'), L('транспорт', 26273, 5876, 'over'), L('питомцы', 9726, 4113, 'over'),
    L('здоровье', 31144, 14103, 'over'), L('дом и хозяйство', 14419, 11752, 'over'),
    L('резерв', 62886, 62886, 'fast', { eaten: 43324 }), L('разовые и подарки', 22983, 23505, 'fast'),
    L('путешествия', 15804, 17629, 'ok'), L('продукты', 43275, 52886, 'ok'), L('спорт', 3649, 8814, 'ok'),
    L('еда вне дома', 11121, 29381, 'ok'), L('развлечения', 2000, 5876, 'ok'), L('одежда', 0, 15278, 'ok')],
  regulars: [REG('образование', 15684, 14322), REG('банк', 4661, 2535), REG('коммуналка', 13491, 12045, 'mandatory')],
  balances: [], balances_total: 1822128, empty: [], curve: [[1, 2000], [14, 150000], [28, 258233]],
  fresh: { last: '2026-11-28 15:19', now: '2026-11-28T21:33' }, view: 'all', available: { total: 316737, left: 58504 },
};
const ANGELINA = (({ available, ...rest }) => ({ ...rest, view: 'family' }))(NOV);
const CALM = {
  ...NOV, date: '2026-11-11', day: 11, zone: { status: 'ok', word: 'в норме' }, norm: 200000, spent: 80000, left: 120000,
  plan_today: 73333, per_day: 6000, forecast: 218182, regulars: [],
  limits: [L('питомцы', 6000, 4000, 'covered'), L('путешествия', 14000, 16000, 'fast'), L('продукты', 5000, 25000, 'ok'),
    L('резерв', 2500, 30000, 'ok', { eaten: 2000 })],
  available: { total: 250000, left: 170000 },
};

const nav = (pins = null, extra = {}) => {
  const n = { pins, pushed: [], renders: 0, focused: [], push(e) { n.pushed.push(e); }, render() { n.renders += 1; },
    focus(k) { n.focused.push(k); }, today: () => '2026-11-28', health: () => NOV, ...extra };
  return n;
};
const nodes = (h, n = nav()) => homeBody(view(h), h, n).flat(Infinity).filter(Boolean);
const find = (list, cls) => list.find((x) => x.classes && x.classes.includes(cls));
const reset = () => { ui.all = false; ui.more = false; ui.pinHint = false; };
const keys = (tree) => all(tree, 'limit').map((b) => b.getAttribute('data-focus'));

// P6 (ревью, статус): закреплённый лимит не вытесняет лимит сверх нормы из свёрнутого списка — заголовок говорит «5 сверх»,
// и все пять строк на виду; закреплённые идут первыми, список короче «пяти и закреплённых», когда сверх нормы много
test('P6: 0, 1 и 2 закреплённых при пяти лимитах сверх нормы — все пять сверх видны, закреплённые первыми', () => {
  reset();
  const OVER = ['limit:красота', 'limit:транспорт', 'limit:питомцы', 'limit:здоровье', 'limit:дом и хозяйство'];
  const shown = (pinned) => {
    const pins = createPins(null);
    pinned.forEach((k) => pins.toggle(k));
    return keys(find(nodes(NOV, nav(pins)), 'limits-list'));
  };
  for (const pinned of [[], ['одежда'], ['одежда', 'спорт'], ['здоровье', 'одежда']]) {
    const got = shown(pinned);
    for (const k of OVER) assert.ok(got.includes(k), `${pinned.join('+') || 'без закреплённых'}: нет ${k}`);
    pinned.forEach((k, i) => assert.ok(got.slice(0, pinned.length).includes(`limit:${k}`), `закреплённый ${k} — в начале`));
  }
  // within-limit добавляются только до пяти строк: пять сверх — других уже не нужно
  assert.equal(shown([]).length, 5);
  assert.equal(shown(['одежда', 'спорт']).length, 7);
});

// ——— 5. Слова зоны — простые; исчерпанная норма — без «тратим отложенное» ———

test('T1: слово зоны — простыми словами по статусу fin; норма кончилась — «Норма кончилась: сверх N.»', () => {
  reset();
  const v = (h) => text(one(summary(view(h), h), 'verdict'));
  const m = (h) => text(one(summary(view(h), h), 'means'));
  // W1: сверх на 0,1 % нормы — «почти ровно»; на 1 % и больше — «норма кончилась»
  assert.equal(v(NOV), 'Почти ровно в норме: сверх 258.');
  assert.equal(v({ ...NOV, spent: 288233, left: -30257 }), 'Норма кончилась: сверх 30 258.');
  assert.equal(v(ANGELINA), 'Почти ровно в норме: сверх 258.', 'Ангелине — те же слова');
  assert.doesNotMatch(flat(seen(summary(view(ANGELINA), ANGELINA))), /отложенн/i);
  const bare = { ...NOV, limits: NOV.limits.filter((l) => !l.eaten) };   // сверки нет — вторая фраза о новых тратах
  assert.equal(m(bare), 'Каждая новая трата уменьшает то, что останется к концу месяца.');
  const income = { ...bare, zone: { status: 'over', word: 'сверх дохода' } };
  assert.equal(v(income), 'Сверх дохода: траты выше нормы на 258.');
  assert.equal(m(income), 'Новые траты идут из запасов.');
  const over = { ...bare, zone: { status: 'over', word: 'перерасход' } };
  assert.equal(v(over), 'Перерасход: сверх нормы на 258.');
  assert.equal(m(over), 'Каждая новая трата идёт сверх нормы.');
  assert.equal(v(CALM), 'В норме: осталось 120 000, можно ~6 000 в день до конца месяца.');
  assert.equal(v({ ...CALM, zone: { status: 'fast', word: 'тратим быстрее плана' } }),
    'Тратим быстрее плана: осталось 120 000, можно ~6 000 в день до конца месяца.');
  // справка — та же тема своего статуса
  const help = (h) => one(one(summary(view(h), h), 'verdict'), 'term').getAttribute('data-help');
  assert.deepEqual([help(NOV), help(income), help(over), help(CALM)], ['zone-savings', 'zone-income', 'zone-over', 'zone-ok']);
});

test('T1: «можно» — только пока норма не кончилась; доход Алексея под «Подробнее» — без «можно»', () => {
  reset();
  const more = one(summary(view(NOV), NOV), 'month-more');
  const lines = all(more, '<p').map(text);
  assert.ok(lines.includes('Если ничего не откладывать, доход месяца покроет ещё 58 504.'), lines.join(' | '));
  assert.doesNotMatch(flat(seen(more)), /можно/);
  assert.doesNotMatch(flat(nodes(NOV).map(seen).join(' ')), /можно/i, 'на всём «Здоровье» нет «можно»');
});

// ——— 1, 4. Лимиты «Здоровья»: вывод, не больше пяти строк, одно пояснение один раз ———

test('T1: по умолчанию — пять строк лимита одним видом: закреплённые, сверх лимита, по доле израсходованного', () => {
  reset();
  const card = find(nodes(NOV), 'limits-list');
  assert.deepEqual(keys(card), ['limit:красота', 'limit:транспорт', 'limit:питомцы', 'limit:здоровье', 'limit:дом и хозяйство']);
  assert.equal(all(card, 'limit-mini').length, 0, 'второго вида строки нет');
  assert.equal(one(card, 'within-head'), null, '«Ещё можно потратить» нет');
  assert.doesNotMatch(text(card), /можно/i);
  // закреплённый — первым, остальные — по доле; P6: закреплённый не вытесняет лимит сверх нормы — пять сверх и один закреплённый
  const pins = createPins(null);
  pins.toggle('одежда');
  const pinned = find(nodes(NOV, nav(pins)), 'limits-list');
  assert.deepEqual(keys(pinned), ['limit:одежда', 'limit:красота', 'limit:транспорт', 'limit:питомцы', 'limit:здоровье', 'limit:дом и хозяйство']);
  // спокойный месяц: тоже по доле, покрытый резервом — первым (сверх лимита)
  assert.deepEqual(keys(find(nodes(CALM), 'limits-list')), ['limit:питомцы', 'limit:путешествия', 'limit:продукты', 'limit:резерв']);
});

test('T1: «Показать все» — все строки в том же порядке; норма кончилась — над первым «осталось N» честная подпись', () => {
  reset();
  const n = nav();
  const more = all(find(nodes(NOV, n), 'limits-list'), 'more')[0];
  assert.equal(text(more), 'Где ещё осталось все 13 лимитов и 3 траты сверх нормы');   // X1: под строками сверх — лимиты с «осталось N»: кнопка называет ответ
  more.handlers.click({});
  const card = find(nodes(NOV, n), 'limits-list');
  assert.deepEqual(keys(card), ['limit:красота', 'limit:транспорт', 'limit:питомцы', 'limit:здоровье', 'regular:банк',
    'limit:дом и хозяйство', 'regular:коммуналка', 'regular:образование', 'limit:резерв', 'limit:разовые и подарки',
    'limit:путешествия', 'limit:продукты', 'limit:спорт', 'limit:еда вне дома', 'limit:развлечения', 'limit:одежда']);
  const caps = all(card, 'within-head');
  assert.equal(caps.length, 1);
  assert.equal(text(caps[0]), 'Осталось в лимитах, но норма месяца кончилась');
  // подпись стоит перед первой строкой с «осталось N»
  const kids = card.kids.flat(Infinity).filter((k) => k && k.classes);
  const at = kids.indexOf(caps[0]);
  assert.equal(kids[at + 1].getAttribute('data-focus'), 'limit:разовые и подарки');
  // пояснение 🔁 📌 — одно на список, не у каждой строки
  const hint = /обычная сумма/;
  assert.equal(all(card, 'limit').filter((b) => hint.test(text(b))).length, 0);
  const note = find(nodes(NOV, n), 'marks-note');
  assert.equal(text(note), 'Платёж 🔁 или 📌 больше обычного: в «Потрачено за месяц» идёт только то, на сколько он больше.');
  reset();
  assert.equal(find(nodes(NOV, n), 'marks-note'), undefined, 'свёрнуто — строк 🔁 нет, и пояснения нет');
  // норма не кончилась — подписи нет
  ui.all = true;
  assert.equal(one(find(nodes(CALM), 'limits-list'), 'within-head'), null);
  reset();
});

// ——— 2. «Бюджет»: та же фраза вывода, та же строка, тот же порядок ———

const B = {
  month: '2026-11', norm: 257975, free: 62886, income: null, groups: [], plan: null, savings: null,
  limits: { rsd: 195089, eur: 1660, rows: ['продукты', 'еда вне дома', 'красота', 'одежда', 'транспорт', 'резерв']
    .map((name) => ({ name, rsd: 1000, set: '' })) },
};

test('T1: вывод «Бюджета» — та же фраза и та же функция, что на «Здоровье»; лимиты — в том же порядке и той же строкой', () => {
  reset();
  const v = budgetView(B, NOV);
  const hv = view(NOV);
  assert.deepEqual(v.verdict, hv.verdict);
  assert.equal(v.means, hv.means);
  const entry = { kind: 'budget', month: '2026-11', data: B };
  const tree = moreScreen(entry, nav(null, { health: () => NOV }));
  assert.equal(text(one(tree, 'verdict')), 'Почти ровно в норме: сверх 258.');
  assert.equal(text(one(tree, 'means')), 'Лимиты ушли сверх на 93 184, но резерв и остатки других лимитов покрыли почти всё; где ещё осталось — ниже, в лимитах.');
  assert.equal(text(one(tree, 'limits-sum')), '5 лимитов сверх, резерв кончился.');
  assert.deepEqual(keys(tree), ['limit:красота', 'limit:транспорт', 'limit:резерв', 'limit:продукты', 'limit:еда вне дома', 'limit:одежда']);
  const pins = createPins(null);
  pins.toggle('одежда');
  assert.equal(keys(moreScreen(entry, nav(pins, { health: () => NOV })))[0], 'limit:одежда', 'закреплённый — первым и тут');
});

test('T1: order — закреплённые, потом по доле израсходованного (сверх лимита — выше); без чисел — в конце, как были', () => {
  const rows = [{ key: 'a', heat: 0.5 }, { key: 'b', heat: 2 }, { key: 'c', heat: null }, { key: 'd', heat: 0.9 },
    { key: 'e', heat: 1.2, ops: { limit: 'e' } }, { key: 'f', heat: 0.1, ops: { limit: 'f' } }];
  assert.deepEqual(order(rows, []).map((r) => r.key), ['b', 'e', 'd', 'a', 'f', 'c']);
  const pinned = order(rows, ['f']);
  assert.deepEqual(pinned.map((r) => r.key), ['f', 'b', 'e', 'd', 'a', 'c']);
  assert.equal(pinned[0].pinned, true);
});

// ——— 2, 3. Один экран лимита ———

test('T1: лимит с «Здоровья» и из «Бюджета» открывает один и тот же экран лимита; регулярная и резерв — свои операции', () => {
  reset();
  const n = nav();
  const card = find(nodes(NOV, n), 'limits-list');
  all(card, 'limit')[0].handlers.click({});
  const e = n.pushed.at(-1);
  assert.equal(e.kind, 'cats');
  assert.equal(e.limit, 'красота');
  assert.equal(e.scope, 'scale');
  assert.deepEqual([e.period.from, e.period.to], ['2026-11-01', '2026-11-30']);
  assert.equal(e.title, 'Красота');
  const b = nav(null, { health: () => NOV });
  const tree = moreScreen({ kind: 'budget', month: '2026-11', data: B }, b);
  all(tree, 'limit')[0].handlers.click({});
  assert.equal(b.pushed.at(-1).kind, 'cats');
  assert.equal(b.pushed.at(-1).limit, 'красота');
  // «Показать все»: регулярная — её операции, резерв — операции резерва
  ui.all = true;
  const m = nav();
  const open = find(nodes(NOV, m), 'limits-list');
  all(open, 'limit').find((x) => x.getAttribute('data-focus') === 'regular:банк').handlers.click({});
  assert.equal(m.pushed.at(-1).kind, 'ops');
  assert.deepEqual(m.pushed.at(-1).ctx.params, { regular: 'банк' });
  all(open, 'limit').find((x) => x.getAttribute('data-focus') === 'limit:резерв').handlers.click({});
  assert.equal(m.pushed.at(-1).kind, 'ops');
  assert.equal(m.pushed.at(-1).ctx.reserve, true);
  reset();
});

const FOOD = { from: '2026-11-01', to: '2026-11-30', end: '2026-11-28', scope: 'scale', cat: 'Expenses:Family:Food',
  total: 43275, prev: { from: '2026-10-01', to: '2026-10-28', total: 53187 }, name: 'продукты',
  limit: { name: 'продукты', own: true, limit: 52886, spent: 43275 },
  cats: [{ key: 'Expenses:Family:Food:Supermarket', name: 'супермаркеты', rsd: 30000, share: 0.69, exact: false, prev: 40000 },
    { key: 'Expenses:Family:Food', name: 'продукты', rsd: 13275, share: 0.31, exact: true, prev: 13187 }],
  top: [{ ref: 'r1', where: 'Lidl', date: '2026-11-20', rsd: 5000, cats: ['супермаркеты'] }] };
const ALL = { from: '2026-11-01', to: '2026-11-30', end: '2026-11-28', scope: 'scale', cat: null, total: 258000,
  prev: { from: '2026-10-01', to: '2026-10-28', total: 300000 },
  cats: [{ key: 'Expenses:Family:Food', name: 'продукты', rsd: 43275, share: 0.17, prev: 53187,
    limit: { name: 'продукты', own: true, limit: 52886, spent: 43275 } },
  { key: 'Expenses:Family:Restaurants', name: 'рестораны', rsd: 8336, share: 0.03, prev: 14436,
    limit: { name: 'еда вне дома', own: false, limit: 29381, spent: 11121 } },
  { key: 'Expenses:Family:Delivery', name: 'доставка', rsd: 2785, share: 0.01, prev: 23094,
    limit: { name: 'еда вне дома', own: false, limit: 29381, spent: 11121 } }] };

// fin: /api/categories?cat=<слово> — категория словом; лимит из нескольких категорий словом не категория — 400
function api(calls) {
  return async (path) => {
    calls.push(path);
    const q = new URLSearchParams(path.split('?')[1]);
    const cat = q.get('cat');
    if (!cat) return { data: ALL };
    if (cat === 'продукты' || cat === 'Expenses:Family:Food') return { data: FOOD };
    if (cat === 'Expenses:Family:Restaurants') return { data: { ...FOOD, cat, name: 'рестораны', limit: ALL.cats[1].limit } };
    return { error: 'refused', detail: `не знаю категорию «${cat}»`, status: 400 };
  };
}
const screenNav = (calls, pins = createPins(null)) => nav(pins, { get: api(calls), savePeriod() {}, health: () => NOV });

test('T1: экран лимита одной категории — тот же, что «Категории» → «Продукты»: вывод, полоса, «Закрепить», подкатегории', async () => {
  const calls = [];
  const n = screenNav(calls);
  const fromHealth = newLimit('2026-11', 'продукты', 'Продукты');
  // пока ответа нет, шапка — имя лимита, не «Категории»
  assert.equal(text(one(catsScreen(fromHealth, n), '<h1')), 'Продукты');
  await loadCats(fromHealth, n);
  assert.equal(fromHealth.cat, 'Expenses:Family:Food');
  const fromCats = newCats({ kind: 'month', from: '2026-11-01', to: '2026-11-30' }, 'Expenses:Family:Food', 'продукты', 'scale');
  await loadCats(fromCats, n);
  const shape = (tree) => ['verdict', 'limit-head', 'pin-row', 'cats', 'big-num'].map((c) => !!one(tree, c));
  const a = catsScreen(fromHealth, n);
  const b = catsScreen(fromCats, n);
  assert.deepEqual(shape(a), [true, true, true, true, true]);
  assert.deepEqual(shape(b), shape(a));
  // W1 (критика 29.11, Ангелина): норма месяца кончилась — одна фраза, «осталось» и «сверх нормы» не спорят
  const gone = 'В лимите осталось 9 611, но норма месяца кончилась: новая трата здесь уже идёт сверх нормы.';
  assert.equal(text(one(a, 'verdict')), gone);
  assert.equal(one(a, 'means'), null);
  assert.equal(text(one(b, 'verdict')), gone);
  assert.deepEqual(all(a, 'cat-row').filter((r) => r.getAttribute('data-focus')).map((r) => r.getAttribute('data-focus')),
    ['cat:Expenses:Family:Food:Supermarket', 'cat:Expenses:Family:Food']);
  // второй раз тот же лимит — сразу категорией, одним запросом
  const again = newLimit('2026-11', 'продукты', 'Продукты');
  calls.length = 0;
  await loadCats(again, n);
  assert.equal(calls.length, 1);
});

test('T1: экран общего лимита — его категории списком; сверх — «Сверх N» словом предупреждения', async () => {
  const calls = [];
  const n = screenNav(calls);
  const e = newLimit('2026-11', 'еда вне дома', 'Еда вне дома');
  await loadCats(e, n);
  const tree = catsScreen(e, n);
  assert.equal(text(one(tree, '<h1')), 'Еда вне дома');
  assert.equal(text(one(tree, 'verdict')), 'В лимите осталось 18 260, но норма месяца кончилась: новая трата здесь уже идёт сверх нормы.');
  assert.deepEqual(all(tree, 'cat-row').filter((r) => r.getAttribute('data-focus')).map((r) => r.getAttribute('data-focus')),
    ['cat:Expenses:Family:Restaurants', 'cat:Expenses:Family:Delivery']);
  assert.doesNotMatch(text(one(tree, 'cats')), /в лимите/, 'чей это лимит — сказано один раз, в шапке');
  assert.ok(one(tree, 'pin-row'));
  // строка — категория лимита
  all(tree, 'cat-row').find((r) => r.getAttribute('data-focus') === 'cat:Expenses:Family:Restaurants').handlers.click({});
  assert.equal(n.pushed.at(-1).cat, 'Expenses:Family:Restaurants');
  // «Все операции» — операции лимита за месяц
  all(tree, 'link').find((x) => /Все операции/.test(text(x))).handlers.click({});
  assert.deepEqual(n.pushed.at(-1).ctx.params, { limit: 'еда вне дома' });
  // сверх лимита
  const beauty = newLimit('2026-11', 'красота', 'Красота');
  const hot = nav(createPins(null), { get: async (p) => (new URLSearchParams(p.split('?')[1]).get('cat')
    ? { data: { ...FOOD, cat: 'Expenses:Family:Beauty', name: 'красота', total: 53342, cats: [], top: [],
      limit: { name: 'красота', own: true, limit: 5876, spent: 53342 } } } : { data: ALL }), savePeriod() {}, health: () => NOV });
  await loadCats(beauty, hot);
  const v = one(catsScreen(beauty, hot), 'verdict');
  assert.equal(text(v), 'Сверх 47 466.');
  assert.ok(one(v, 'over-word'));
  assert.equal(one(catsScreen(beauty, hot), 'means'), null, 'сверх лимита — без второй фразы');
});

test('T1: лимит без своих категорий в ответе — экран операций лимита (как был)', async () => {
  const calls = [];
  const n = screenNav(calls);
  const e = newLimit('2026-11', 'спорт', 'Спорт');
  await loadCats(e, n);
  assert.ok(e.ops, 'экран операций лимита');
  assert.deepEqual(e.ops.ctx.params, { limit: 'спорт' });
  assert.ok(calls.some((p) => p.startsWith('/api/tx?') && p.includes('limit=')), calls.join(' '));
});

// ——— 3. «Закреплено ✓» и «Открепить» ———

test('T1: закрепление — «Закрепить на «Здоровье»», потом «Закреплено ✓» и «Открепить»; диктор слышит, что сделано', async () => {
  const calls = [];
  const pins = createPins(null);
  const n = screenNav(calls, pins);
  const e = newCats({ kind: 'month', from: '2026-11-01', to: '2026-11-30' }, 'Expenses:Family:Food', 'продукты', 'scale');
  await loadCats(e, n);
  const row = () => one(catsScreen(e, n), 'pin-row');
  const btn = () => all(row(), '<button')[0];
  assert.equal(text(btn()), 'Закрепить на «Здоровье»');
  assert.equal(btn().getAttribute('data-focus'), 'pin-toggle');
  btn().handlers.click({});
  assert.deepEqual(pins.list, ['продукты']);
  assert.match(text(row()), /^Закреплено ✓/);
  assert.equal(text(btn()), 'Открепить');
  assert.equal(btn().getAttribute('data-focus'), 'pin-toggle', 'фокус остаётся на кнопке');
  assert.equal(row().getAttribute('data-say') || one(row(), 'pin-note').getAttribute('data-say'), 'Закреплено на «Здоровье»');
  btn().handlers.click({});
  assert.deepEqual(pins.list, []);
  assert.equal(text(btn()), 'Закрепить на «Здоровье»');
  assert.equal(row().getAttribute('data-say') || one(row(), 'pin-note').getAttribute('data-say'), 'Откреплено');
  assert.equal(heard(btn()).includes('Закрепить'), true);
});

// ——— 6. «К плану на день»: нормы на день почти нет — так и сказать, без «вдвое выше» ———

test('T1: «К плану на день» — день после конца нормы не «вдвое выше»: «нормы почти нет», без сравнения', () => {
  const D = { month: '2026-11', days: 30, scope: 'all', norm: 257975, points: [
    { date: '2026-11-26', rsd: 1524, scale: 1524, plan: 2848 }, { date: '2026-11-27', rsd: 10270, scale: 10270, plan: 3179 },
    { date: '2026-11-28', rsd: 2703, scale: 2703, plan: 815 }] };
  const v = daysView(D, 'plan');
  const cell = (d) => v.cells.find((c) => c.d === d);
  assert.equal(cell('26').tone, 'good');
  assert.equal(cell('27').tone, 'bad');
  assert.equal(cell('28').tone, 'gone');
  assert.equal(flat(cell('28').aria), '28 ноября: 2 703 RSD, нормы на день почти нет — с планом не сравниваем');
  assert.ok(v.legend.some((l) => l.tone === 'gone' && l.text === 'нормы почти нет'));
  assert.match(v.note, /^Вдвое выше плана: 27 ноября\. С 28 ноября нормы почти нет: эти дни с планом не сравниваем\./);
  // план 0 — тоже «нормы почти нет», а не «вдвое выше»
  const zero = daysView({ ...D, points: [{ date: '2026-11-29', rsd: 500, scale: 500, plan: 0 }] }, 'plan');
  assert.equal(zero.cells.find((c) => c.d === '29').tone, 'gone');
  assert.doesNotMatch(zero.note, /Вдвое/);
});

// Y3: 29.11 — 0 RSD при плане 0 не «в плане» зелёным: подпись под картой говорит, что такие дни не сравниваются
test('Y3: день без трат при плане 0 — «нормы почти нет», не «в плане»', () => {
  const D = { month: '2026-11', days: 30, scope: 'all', norm: 257975, points: [
    { date: '2026-11-28', rsd: 2703, scale: 2703, plan: 815 }, { date: '2026-11-29', rsd: 0, scale: 0, plan: 0 }] };
  const v = daysView(D, 'plan');
  const c = v.cells.find((x) => x.d === '29');
  assert.equal(c.tone, 'gone');
  assert.equal(flat(c.aria), '29 ноября: 0 RSD, нормы на день почти нет — с планом не сравниваем');
  assert.equal(c.mark, '');
});

// ——— стенд T1: «Бюджет» — та же подпись над первым «осталось N»; правило «По дням» — без «разницы» ———

test('T1: «Бюджет» при кончившейся норме — над первой строкой «осталось N» та же подпись, что на «Здоровье»', () => {
  const tree = moreScreen({ kind: 'budget', month: '2026-11', data: B }, nav(null, { health: () => NOV }));
  const caps = all(tree, 'within-head');
  assert.equal(caps.length, 1);
  assert.equal(text(caps[0]), 'Осталось в лимитах, но норма месяца кончилась');
  const list = caps[0].parent || all(tree, 'list').find((l) => l.kids.includes(caps[0]));
  const kids = list.kids.filter((k) => k && k.classes);
  assert.equal(kids[kids.indexOf(caps[0]) + 1].getAttribute('data-focus'), 'limit:продукты');
  const calm = moreScreen({ kind: 'budget', month: '2026-11', data: B }, nav(null, { health: () => CALM }));
  assert.equal(all(calm, 'within-head').length, 0, 'норма не кончилась — подписи нет');
});

test('T1: правило «По дням» — словами семьи, без «разницы»', () => {
  const v = daysView({ month: '2026-11', days: 30, scope: 'all', norm: 257975, points: [] }, 'sum');
  assert.equal(v.rule.text, 'В клетке — потрачено за день. Эти траты идут в «Потрачено за месяц». Платёж 🔁 или 📌 больше обычного входит в день только тем, на сколько он больше.');
  assert.doesNotMatch(`${v.rule.text} ${v.rule.say}`, /разниц/);
});
