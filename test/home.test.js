// Редизайн U1 (28.11.2026, ревью p48a: 28/40 — последовательность 2, минимализм 2, помощь 2): «Здоровье» и «Бюджет»
// ведут выводом словами. Общая грамматика всех экранов: трата — без знака и без цвета; перерасход — словом «сверх N»
// чернилами предупреждения и штриховкой полосы за меткой; «+N» — только приход и выигрыш. Термин, у которого есть
// справка, — кнопка .term с data-help (лист справки — этап U2). Числа — копия данных 28.11 (стенд), остальное придумано.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { all, heard, one, seen } from './fakedom.js';
import { view } from '../js/health.js';
import { limitRow, limitsSummary } from '../js/limitrow.js';
import { homeBody, summary, ui } from '../js/summary.js';
import { moreScreen } from '../js/more.js';

const flat = (s) => String(s).replace(/\s+/g, ' ').trim();
const text = (el) => flat(seen(el));
// что видят глаза в строке-кнопке: строка для глаз (aria-hidden) — да, текст только для диктора (.sr) — нет
const eyes = (el) => (typeof el === 'string' ? el : !el ? '' : el.classes.includes('sr') ? '' : el.kids.map(eyes).join(' '));
const shown = (el) => flat(eyes(el));
const classesOf = (tree) => {
  const out = [];
  const walk = (e) => { if (e && e.kids) { out.push(...e.classes); e.kids.forEach(walk); } };
  walk(tree);
  return out;
};
const terms = (tree) => all(tree, 'term').map((t) => t.getAttribute('data-help'));

const L = (key, spent, limit, state, extra = {}) =>
  ({ key, name: key, label: key, state, spent, limit, over: Math.max(0, spent - limit), ...extra });
const REG = (key, spent, norm, kind = 'regular') => ({ key, label: key, kind, basis: 'обычно за месяц', spent, limit: norm,
  norm, carry: 0, over: Math.max(0, spent - norm) });
const BAL = (account, name, amounts, group, rsd) => ({ account, name, amounts, group, rsd });

// «Здоровье» Алексея 28.11.2026: норма исчерпана, тратим отложенное; 5 лимитов сверх, резерв кончился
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
  balances: [BAL('Assets:Family:Cash:Aleksey', 'нал Алексея', { RSD: 12510 }, 'cash', 12510),
    BAL('Assets:Family:Cash:Home', 'нал дома', { RSD: 5000, EUR: 749 }, 'cash', 93115),
    BAL('Assets:Family:UniCredit', 'UniCredit', { RSD: 111819, EUR: 13067 }, 'cards', 1649087),
    BAL('Assets:Family:Raiffeisen:RUB', 'Райффайзен РФ', { RUB: 41583 }, 'cards', 54075),
    BAL('Assets:Angelina:PR:Bank', 'счёт салона', { RSD: 98800 }, 'business', 98800),
    BAL('Assets:Family:Receivable', 'нам должны', { RSD: 1000, EUR: 90 }, 'debts', 11588)],
  balances_total: 1822128, empty: ['карта ALTA'],
  curve: [[1, 2000], [14, 150000], [28, 258233]],
  fresh: { last: '2026-11-28 15:19', now: '2026-11-28T20:08' },
  view: 'all', available: { total: 316737, left: 58504 },
};
const ANGELINA = (({ available, ...rest }) => ({ ...rest, view: 'family' }))(NOV);

// 11 ноября, всё в норме
const CALM = {
  ...NOV, date: '2026-11-11', day: 11, zone: { status: 'ok', word: 'в норме' }, norm: 200000, spent: 80000, left: 120000,
  plan_today: 73333, per_day: 6000, forecast: 218182, regulars: [],
  limits: [L('питомцы', 6000, 4000, 'covered'), L('путешествия', 14000, 16000, 'fast'), L('продукты', 5000, 25000, 'ok'),
    L('резерв', 2500, 30000, 'ok', { eaten: 2000 })],
  curve: [[1, 2000], [11, 80000]], available: { total: 250000, left: 170000 },
};

// октябрь закрыт: сверх дохода
const OCT = {
  ...CALM, month: '2026-10', date: '2026-10-31', day: 31, days: 31, closed: true,
  zone: { status: 'over', word: 'сверх дохода' }, spent: 500000, left: -300000, plan_today: null, per_day: null,
  forecast: null, regular: 90000, available: { total: 260000, left: -240000 },
  limits: CALM.limits.map((l) => (l.state === 'fast' ? { ...l, state: 'ok' } : l)),
};

const nav = () => {
  const n = { pushed: [], renders: 0, push(e) { n.pushed.push(e); }, render() { n.renders += 1; } };
  return n;
};
const body = (h, n = nav()) => homeBody(view(h), h, n);
const section = (nodes, cls) => nodes.flat(Infinity).find((x) => x && x.classes && x.classes.includes(cls));

// ——— Сводка месяца: вывод одной фразой, потом число и полоса, потом не больше двух фактов ———

test('сводка: первой строкой — вывод словами; зона — термином справки, её цвет — точкой и самим словом (палитра p50a, 29.11)', () => {
  const card = summary(view(NOV));
  const verdict = one(card, 'verdict');
  assert.equal(card.kids.find((k) => k && k.tag), verdict, 'вывод — первым в карточке');
  // S1: 258 233 − 257 975; T1: слово зоны — простое; W1: 0,1 % нормы — спокойно и соразмерно
  assert.equal(text(verdict), 'Норма кончилась: сверх 258.');
  const zone = all(verdict, 'term').find((t) => t.getAttribute('data-help') === 'zone-savings');   // R1: тема — статуса fin
  assert.equal(text(zone), 'Норма кончилась:');
  // палитра p50a (29.11): зона месяца — цветная точка перед словом, слово — тем же цветом зоны
  const dot = one(verdict, 'zone-dot');
  assert.ok(dot.classes.includes('soft'), 'K2: savings меньше чем на 1 % нормы — тихая точка (заметный перебор — оранжевая, как 🟠 в чате)');
  assert.equal(dot.getAttribute('aria-hidden'), 'true', 'точка — для глаз: зону говорит слово');
  assert.ok(verdict.kids.indexOf(dot) < verdict.kids.indexOf(one(verdict, 'zone-word')), 'точка — перед словом');
  assert.deepEqual(one(verdict, 'zone-word').classes, ['zone-word', 'soft'], 'слово зоны — цветом зоны, как точка');
  assert.equal(text(one(verdict, 'over-word')), 'сверх 258');
  // двоеточие — внутри термина: кнопка — своя коробка (inline-block), и при крупном тексте (окно 195 px) знак после неё
  // уходил в начало строки или к правому краю
  assert.equal(all(verdict, 'glue').length, 0);
  assert.equal(text(summary(view(CALM)).kids[0]), 'В норме: осталось 120 000, можно ~6 000 в день до конца месяца.');
  assert.equal(text(one(summary(view(OCT)), 'verdict')), 'Сверх дохода: на 240 000.');   // L1: число — как в «Бюджете» (доход), не над нормой
  const fast = view({ ...CALM, zone: { status: 'fast', word: 'тратим быстрее плана' } });
  assert.equal(text(one(summary(fast), 'verdict')), 'Тратим быстрее плана: осталось 120 000, можно ~6 000 в день до конца месяца.');
  assert.ok(one(one(summary(fast), 'verdict'), 'zone-dot').classes.includes('fast'));
  assert.ok(one(one(summary(view(CALM)), 'verdict'), 'zone-dot').classes.includes('good'));
});

test('сводка: потрачено — крупно, сверх нормы красным (p50a); «из нормы N» — простым текстом (W1: в карточке один термин)', () => {
  const card = summary(view(NOV));
  const big = one(card, 'big-num');
  assert.equal(text(big), '258 233');
  assert.ok(big.classes.includes('bad'), 'палитра p50a (29.11): трата сверх нормы — красным и словом');
  const calmBig = one(summary(view(CALM)), 'big-num');
  assert.ok(!calmBig.classes.includes('bad'), 'в норме — без красного');
  assert.equal(text(one(card, 'big').kids[1]), 'из нормы 257 975 RSD');
  assert.ok(one(card, 'big').kids[1].classes.includes('big-of'), '«из нормы …» переносится по словам (195 px: было за краем)');
  assert.deepEqual(terms(one(card, 'big')), []);
  assert.equal(text(one(card, 'hero-label')), 'Потрачено за месяц · 100 %');
});

test('сводка: сверх нормы полоса — до потраченного: метка нормы, за ней штриховка; черта плана на сегодня — подписью', () => {
  const card = summary(view(NOV));
  assert.equal(one(card, 'limit-mark').style.left, `${((257975 / 258233) * 100).toFixed(1)}%`);
  assert.ok(one(card, 'over'), 'перерасход — штриховкой');
  // палитра p50a (29.11): до метки нормы и за ней — цвет зоны месяца (savings — оранжевый), заливка и штриховка одного цвета
  assert.equal(one(card, 'fill').style.background, 'var(--bar-orange)');
  assert.equal(one(card, 'over').style.color, 'var(--bar-orange)');
  assert.equal(one(card, 'plan-mark').style.left, `${((240777 / 258233) * 100).toFixed(1)}%`);
  assert.match(text(one(card, 'plan-cap')), /^план на сегодня 240 777$/);
  assert.deepEqual(terms(one(card, 'plan-cap')), [], 'W1: подпись числа — не термин');
  // в норме — как было: доля нормы и черта плана, без метки и штриховки
  const calm = summary(view(CALM));
  assert.equal(one(calm, 'over'), null);
  assert.equal(one(calm, 'limit-mark'), null);
  assert.equal(one(calm, 'fill').style.width, '40.0%');
  assert.equal(one(calm, 'plan-mark').style.left, `${((73333 / 200000) * 100).toFixed(1)}%`);
});

// S1 (ревью ui2, P1 минимализм): фактов под полосой больше нет — доход, остаток резерва и регулярные закрытого месяца —
// фразами под «Подробнее» сводки
test('сводка: фактов с подписями нет; доход, резерв и регулярные — фразами под «Подробнее»', () => {
  ui.more = false;
  const more = (h) => all(one(summary(view(h), h), 'month-more'), '<p').map(text);
  for (const h of [NOV, CALM, OCT, ANGELINA]) assert.equal(all(summary(view(h)), 'fact').length, 0);
  assert.ok(!more(NOV).some((p) => /откладывать/.test(p)), 'Z3: доход — в «Бюджете»');
  assert.ok(!more(ANGELINA).some((p) => /откладывать/.test(p)), 'дохода Ангелине нет');
  // Y1: строками, в строке одно число
  for (const l of ['Лимиты ушли сверх на 2 000.', 'Резерв покрыл всё.', 'В резерве осталось 27 500.']) {
    assert.ok(more((({ available, ...r }) => r)(CALM)).includes(l), l);
  }
  const over = all(one(summary(view(OCT), OCT), 'month-more'), '<p').find((p) => /нормы/.test(text(p)));
  assert.equal(text(over), 'Траты выше нормы на 300 000.');   // L1: число «за доход» — только в выводе, здесь — другое, над нормой
  // термины под «Подробнее» не ставим: каждый термин — один раз на экране
  assert.deepEqual(terms(one(summary(view(CALM), CALM), 'month-more')), []);
  assert.equal(one(summary(view(NOV)), 'stats'), null, 'трёх колонок разного веса нет');
  // W1 (критика 29.11, минимализм): в карточке вывода один термин — слово зоны; «в день» — простым текстом
  assert.ok(!terms(summary(view(CALM))).includes('per-day'));
});

// ——— Лимиты: итог словами над списком, одна кодировка перерасхода, легенда — строкой под выводом (p50a) ———

// этап V (минимализм), S1: над списком — одна короткая строка-вывод без чисел; числа — в строках и под «Подробнее» сводки
test('лимиты: над списком — одна строка-вывод (сколько сверх, что с резервом) без чисел и без раскрытия', () => {
  const box = (h) => limitsSummary(view(h).limitsHead);
  const line = (h) => text(one(box(h), 'limits-line'));
  // Y1 (иерархия): строка называет лимиты сверх и что покрыл резерв — между выводом и строками
  assert.equal(line(NOV), 'Сверх лимита: 5 лимитов; резерв покрыл 43 324, '
    + 'другие лимиты потратили меньше на 54 536.');
  assert.equal(line(CALM), 'Сверх лимита: 1 лимит; резерв покрыл всё.');
  assert.equal(one(box(NOV), '<details'), null);
  // цвет — только у слов «Сверх лимита»
  assert.deepEqual(all(box(NOV), 'over-word').map(text), ['Сверх лимита']);
  assert.ok(one(box(CALM), 'over-word').classes.includes('calm'), 'всё покрыто резервом — спокойным цветом');
  assert.ok(!one(box(NOV), 'over-word').classes.includes('calm'));
  assert.deepEqual(terms(box(NOV)), ['over', 'reserve'], 'термины — только в строке-выводе');
  assert.equal(line({ ...CALM, limits: [L('продукты', 5000, 25000, 'ok')] }), 'Все лимиты в пределах.');
  assert.equal(limitsSummary(null), null);
});

test('строка лимита сверх: «сверх N» — словом под полосой; полоса — сплошная до метки лимита и штриховка того же цвета (p50a)', () => {
  const v = view(NOV);
  const row = limitRow(v.limits[0], { plan: v.plan, open() {} });
  assert.equal(shown(row), 'Красота 53 342 из 5 876 сверх 47 466');
  assert.equal(all(row, 'badge').length, 0, 'плашки нет');
  assert.equal(shown(one(row, 'over-word')), 'сверх 47 466');
  assert.ok(!classesOf(row).includes('bad'), 'число «потрачено» и строка — без красного');
  // палитра p50a (29.11): «почти ровно в норме» — мягкая (оранжевая) заливка и штриховка одного цвета
  assert.equal(one(row, 'fill').style.background, 'var(--hatch-soft)');
  assert.equal(one(row, 'over').style.color, 'var(--hatch-soft)');
  assert.ok(!one(row, 'over-word').classes.includes('calm'));
  assert.equal(flat(heard(row)), 'Красота: 53 342 из 5 876, сверх на 47 466');
  const body2 = one(row, 'limit-body').kids;
  assert.ok(body2.indexOf(one(row, 'limit-note')) > body2.indexOf(one(row, 'bar')), 'слово — под полосой, у штриховки');
  // в лимите — без строки «сверх»; покрыто резервом — спокойным цветом и подписью
  const travel = limitRow(view(CALM).limits[1], { plan: view(CALM).plan, open() {} });
  assert.equal(shown(travel), 'Путешествия 14 000 из 16 000 осталось 2 000');   // R1: сколько ещё можно
  const pets = limitRow(view(CALM).limits[0], { plan: view(CALM).plan, open() {} });
  assert.equal(shown(pets), 'Питомцы 6 000 из 4 000 сверх 2 000 · покрыто резервом');
  assert.ok(one(pets, 'over-word').classes.includes('calm'));
  assert.equal(one(pets, 'over').style.color, 'var(--bar-orange)');   // покрыто резервом — оранжевая (p50a)
});

test('«Здоровье»: легенда цветов — строкой под выводом «Лимитов», только нужные цвета (палитра p50a, 29.11)', () => {
  const nodes = body(NOV);
  const legends = nodes.flat(Infinity).filter(Boolean).flatMap((n) => all(n, 'limit-legend'));
  assert.equal(legends.length, 1);
  assert.equal(legends[0].getAttribute('aria-hidden'), 'true', 'диктору — слова строки, не легенда');
  assert.ok(legends[0].classes.includes('legend'));
  const items = view(NOV).legend.map((l) => l.text);
  assert.ok(items.includes('лимит'), 'есть строка сверх — метка «лимит»');
  assert.ok(items.every((t, i) => items.indexOf(t) === i));
  assert.deepEqual(view(NOV).legend.filter((l) => l.hatch).map((l) => l.color).sort(), [...new Set(view(NOV).limits.filter((l) => l.limitAt != null).map((l) => l.color))].sort());
  const head = section(nodes, 'section-head');
  assert.equal(text(head), 'Лимиты');
  assert.deepEqual(terms(head), [], 'заголовок — не ссылка (этап V): справка — кнопкой «?»');
});

test('резерв: в строке — короткий вывод; из чего он — свёрнуто под строкой', () => {
  ui.all = true;   // T1: по умолчанию — пять строк сверх лимита; резерв — в «Показать все»
  const nodes = body(NOV);
  ui.all = false;
  const list = nodes.flat(Infinity).find((n) => n && n.classes && n.classes.includes('limits-list'));
  const res = all(list, 'limit').find((b) => b.getAttribute('data-focus') === 'limit:резерв');
  assert.equal(shown(res), 'Резерв 62 886 из 62 886 кончился: своих трат 19 562 · покрыл другим 43 324');
  const more = list.kids[list.kids.indexOf(res) + 1];
  assert.equal(more.tag, 'details', 'подробности — сразу под строкой резерва');
  assert.equal(more.getAttribute('open'), null, 'свёрнуто');
  assert.equal(text(one(more, '<summary')), 'Из чего резерв');
  // Y1: строками, в строке одно число
  assert.deepEqual(all(more, '<p').map(text), ['Свои траты резерва — 19 562.', 'Покрыл перерасход других лимитов — 43 324.',
    'Вместе — 62 886.', 'Весь перерасход других — 93 184.',
    'Чей перерасход: «красота», «транспорт», «питомцы», «здоровье», «дом и хозяйство».']);
  const calm = view(CALM).limits.find((l) => l.name === 'резерв');
  assert.equal(flat(calm.hint), 'своих трат 500 · покрыл другим 2 000');
  assert.deepEqual(calm.detail.map(flat), ['Свои траты резерва — 500.', 'Покрыл перерасход других лимитов — 2 000.', 'Вместе — 2 500.',
    'Чей перерасход: «питомцы».']);
});

test('«Показать все» — работает: строки по умолчанию и все; кнопка свернуть', () => {
  const n = nav();
  const list = () => body(NOV, n).flat(Infinity).find((x) => x && x.classes && x.classes.includes('limits-list'));
  const count = () => all(list(), 'limit').length;
  ui.all = false;
  assert.equal(count(), 5, 'T1: по умолчанию — пять строк одного вида');
  assert.equal(all(list(), 'limit-mini').length, 0, 'второго вида строки нет');
  const more = all(list(), 'more')[0];
  assert.equal(text(more), 'Все лимиты 13 лимитов и 3 траты сверх нормы');   // Y1: норма кончилась — кнопка нейтральная
  more.handlers.click({});
  assert.equal(n.renders, 1);
  assert.equal(count(), 16);
  assert.equal(text(all(list(), 'more')[0]), 'Свернуть');
  all(list(), 'more')[0].handlers.click({});
});

// ——— Темп месяца — под «Подробнее» сводки (S1); «Весь бюджет» и «Остатки» — строки одного вида ———

test('темп месяца — фразой под «Подробнее» сводки, кривая — тут же; «Весь бюджет» — строка: имя, подпись, шеврон', () => {
  ui.more = false;
  const n = nav();
  const rows = () => body(NOV, n).flat(Infinity).filter(Boolean).flatMap((x) => all(x, 'nav-row'));
  // 07.12.2026: первая строка-переход — «Все остатки» в «Наличных и карте»; «Бюджет» — по ключу
  const budgetOf = (rs) => rs.find((r) => r.getAttribute('data-focus') === 'budget');
  const budget = budgetOf(rows());
  assert.equal(text(one(budget, 'nav-title')), 'Бюджет на ноябрь');   // Y1: план месяца
  assert.equal(text(one(budget, 'nav-sub')), 'план месяца: доход, норма, платежи');
  assert.equal(text(one(budgetOf(body(ANGELINA).flat(Infinity).filter(Boolean).flatMap((x) => all(x, 'nav-row'))), 'nav-sub')),
    'план месяца: норма и платежи');
  for (const r of rows()) assert.equal(all(r, '<svg').length, 1, 'шеврон');
  const more = one(section(body(NOV, n), 'hero'), 'month-more');
  assert.ok(all(more, '<p').some((p) => text(p) === 'Прогноз на конец месяца — 276 678.'));
  assert.ok(all(more, '<p').length <= 7, 'Q2: слагаемые итога и прогноз');
  // этап V: сравнение с нормой — словами, нейтрально (без цвета)
  for (const p of all(more, '<p').filter((x) => /Прогноз/.test(text(x)))) assert.equal(all(p, 'over-word').length, 0);
  assert.ok(one(more, 'chart'), 'кривая — под «Подробнее»');
  budgetOf(rows()).handlers.click({});
  assert.deepEqual(n.pushed.at(-1), { kind: 'budget', month: '2026-11' });
});

test('кривая отрезана в снимке — под «Подробнее» фраза темпа без кривой', () => {
  const more = one(section(body({ ...NOV, curve: [] }), 'hero'), 'month-more');
  assert.equal(one(more, 'chart'), null);
  assert.ok(all(more, '<p').some((p) => /^Прогноз на конец месяца/.test(text(p))));
});

// ——— Остатки: итог говорит, что он складывает ———

// R1: остатки — своим экраном «Остатки» (на «Здоровье» — одна строка, test/balances.test.js); итог и группы — как были
test('остатки: итог — что в нём сложено и что нет; группы и плитки — как были', () => {
  const bal = (h) => moreScreen({ kind: 'balances', month: h.month, data: h }, { health: () => h, push() {} });
  const screen = bal(NOV);
  assert.equal(text(one(screen, 'bal-sum-line')), 'Наличные и карты сейчас ≈ 1 822 128 RSD');
  assert.equal(text(one(screen, 'bal-sum-note')), 'в динарах по курсу НБС; бизнес и долги показаны отдельно и в итог не входят');
  assert.equal(text(one(screen, '<h1')), 'Остатки');
  assert.deepEqual(terms(one(screen, 'month')), [], 'заголовок — не ссылка (этап V)');
  const groups = all(screen, 'bal-group');
  assert.deepEqual(groups.map((g) => text(one(g, 'group-label'))), ['Наличные', 'Карты и счета', 'Бизнес', 'Долги']);
  assert.equal(all(groups[0], 'tile').length, 2);
  // только наличные и карты — без «отдельно»
  assert.equal(text(one(bal({ ...NOV, balances: NOV.balances.slice(0, 4) }), 'bal-sum-note')), 'в динарах по курсу НБС');
  // закрытый месяц — дата в заголовке, «сейчас» нет
  assert.equal(text(one(bal({ ...OCT, balances: NOV.balances, balances_total: 1822128 }), 'bal-sum-line')),
    'Наличные и карты ≈ 1 822 128 RSD');
});

// этап V (минимализм): термин — первое слово в тексте фразы; заголовки и подписи чисел — не ссылки
test('термины «Здоровья» — кнопки справки с ключом фокуса: зона в сводке, сверх и резерв над лимитами', () => {
  const tree = body(NOV).flat(Infinity).filter(Boolean);
  const got = new Set(tree.flatMap(terms));
  for (const t of ['zone-savings', 'over', 'reserve']) assert.ok(got.has(t), t);
  // W1 (критика 29.11, минимализм): в сводке один термин — слово зоны; «нормы» и «план на сегодня» — в справке «?»
  for (const t of ['limits', 'balances', 'income', 'norm', 'plan-today']) assert.ok(!got.has(t), `${t} — заголовок или подпись, не термин`);
  assert.equal(tree.flatMap(terms).length, got.size, 'каждый термин — один раз на экране');
  for (const b of tree.flatMap((x) => all(x, 'term'))) {
    assert.equal(b.tag, 'button');
    assert.equal(b.getAttribute('type'), 'button');
    assert.match(b.getAttribute('data-focus'), /^help:/);
  }
  // ключ фокуса — один на экране: «Назад» и перерисовка возвращают фокус на тот же термин (у Ангелины «резерв» — и в
  // сводке, и в итоге над лимитами)
  const ang = body((({ available, ...r }) => r)(CALM)).flat(Infinity).filter(Boolean).flatMap((x) => all(x, 'term'))
    .map((b) => b.getAttribute('data-focus'));
  assert.deepEqual(ang, [...new Set(ang)]);
  // термин не внутри строки-кнопки: кнопка в кнопке не нажимается
  for (const row of tree.flatMap((x) => all(x, '<button')).filter((b) => !b.classes.includes('term'))) {
    assert.equal(all(row, 'term').length, 0, row.getAttribute('data-focus'));
  }
});

// ——— «Бюджет»: та же грамматика — вывод первым ———

const BUDGET = {
  month: '2026-11', income: { rsd: 522980, set: '4 450 €' },
  groups: [{ name: 'Обязательные', rsd: 121290, avg_months: null, rows: [{ name: 'жильё', rsd: 76390, note: '(650 €)' },
    { name: 'кредит РФ', rsd: 32855, note: '(25 000 ₽)' }, { name: 'коммуналка', rsd: 12045, note: '(в ср. с 05.2026)' }] },
  { name: 'ПР', rsd: 47941, avg_months: null, rows: [{ name: 'ПР бухгалтер', rsd: 14400, note: null }] }],
  savings: { rsd: 58762, set: '500 €' }, norm: 257975, free: 62886,
  limits: { rsd: 195089, eur: 1660, rows: [{ name: 'продукты', rsd: 52886, set: '450 €', hot: null, off_norm: false }] },
  plan: null,
};
const BUDGET_ANG = { month: '2026-11', groups: BUDGET.groups.slice(0, 1), savings: null, norm: null, free: null,
  limits: BUDGET.limits, norm_parts: { norm: 257975, limits: 195089, reserve: 62886 } };
const budgetScreen = (data) => moreScreen({ kind: 'budget', month: '2026-11', data }, { health: () => null });

test('«Бюджет»: первым — вывод: норма на переменные траты и из чего она; у Алексея под ним — куда идёт доход', () => {
  const screen = budgetScreen(BUDGET);
  const head = one(screen, 'budget-head');
  assert.equal(text(one(head, 'verdict')), 'Норма на переменные траты — 257 975 RSD.');
  assert.equal(text(one(head, 'budget-parts')), 'Это лимиты 195 089 и резерв 62 886.');
  assert.deepEqual(terms(head), ['norm'], 'подпись «Доход ПР» у числа — не термин (этап V); W1: «резерв» — тоже');
  // Y1: куда идёт доход — своей карточкой под нормой: доход, полоса долей, доли строками
  assert.equal(shown(one(screen, 'income-line')), 'Доход ПР 522 980 · 4 450 €');
  assert.ok(one(screen, 'alloc'), 'доли дохода — полосой');
  // ни отдельной карточки «Отложить» и нормы, ни строки «Резерв (норма без лимитов)» в конце
  assert.doesNotMatch(text(screen), /Резерв \(норма без лимитов\)/);
  assert.equal(text(screen).split('Отложить').length - 1, 1, '«Отложить» — только в долях дохода');
  const ang = budgetScreen(BUDGET_ANG);
  assert.equal(text(one(one(ang, 'budget-head'), 'verdict')), 'Норма на переменные траты — 257 975 RSD.');
  assert.equal(text(one(ang, 'budget-parts')), 'Это лимиты 195 089 и резерв 62 886.');
  assert.doesNotMatch(text(ang), /Доход|ПР|Отложить/);
  assert.ok(all(screen, 'card').indexOf(one(screen, 'budget-head')) === 0, 'карточка нормы — первой');
});

test('«Бюджет»: лимиты больше нормы — словом предупреждения, без минуса', () => {
  const screen = budgetScreen({ ...BUDGET, free: -4200 });
  const parts = one(screen, 'budget-parts');
  assert.equal(text(parts), 'Лимиты больше нормы на 4 200.');
  assert.ok(one(parts, 'over-word'));
  const ang = budgetScreen({ ...BUDGET_ANG, norm_parts: { norm: 190000, limits: 195089, reserve: -5089 } });
  assert.equal(text(one(ang, 'budget-parts')), 'Лимиты больше нормы на 5 089.');
});
