// Этап S1 (третий круг ревью ui2, 28.11.2026: 29/40 — минимализм 2, узнавание 3, язык 3, помощь 3). «Здоровье» отвечает
// на один вопрос: вывод одной фразой с одним числом; над лимитами — одна короткая строка без чисел; сверка чисел, темп
// месяца и доход — под одним «Подробнее». Каждая разница на экране — разница показанных чисел. Список лимитов по умолчанию
// отвечает Ангелине «можно ли ещё на X»: закреплённые, сверх лимита, резерв, потом коротко — сколько ещё можно в каждом
// остальном. «Бюджет» начинается выводом. У каждого слова зоны — свой правдивый ответ справки. Ошибки: «скажите Алексею» —
// только Ангелине. Числа NOV — /api/health стенда 28.11 (копия ledger), остальное придумано.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { all, heard, one, seen } from './fakedom.js';
import { view } from '../js/health.js';
import { homeBody, summary, ui } from '../js/summary.js';
import { createPins } from '../js/pins.js';

const flat = (s) => String(s).replace(/\s+/g, ' ').trim();
const text = (el) => flat(seen(el));
const eyes = (el) => (typeof el === 'string' ? el : !el ? '' : el.classes.includes('sr') ? '' : el.kids.map(eyes).join(' '));
const shown = (el) => flat(eyes(el));
const terms = (tree) => all(tree, 'term').map((t) => t.getAttribute('data-help'));
const num = (s) => Number(String(s).replace(/[^\d]/g, ''));

const L = (key, spent, limit, state, extra = {}) =>
  ({ key, name: key, label: key, state, spent, limit, over: Math.max(0, Math.round(spent - limit)), ...extra });
const REG = (key, spent, norm, kind = 'regular') => ({ key, label: key, kind, basis: 'обычно за месяц', spent, limit: norm,
  norm, carry: 0, over: Math.max(0, spent - norm) });

// fin округляет каждое число отдельно: потрачено 258 233, норма 257 975, а left — −257 (из точных сумм)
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

const nav = (pins = null) => {
  const n = { pins, pushed: [], renders: 0, focused: [], push(e) { n.pushed.push(e); }, render() { n.renders += 1; },
    focus(k) { n.focused.push(k); } };
  return n;
};
const nodes = (h, n = nav()) => homeBody(view(h), h, n).flat(Infinity).filter(Boolean);
const find = (list, cls) => list.find((x) => x.classes && x.classes.includes(cls));
const reset = () => { ui.all = false; ui.more = false; ui.pinHint = false; };

// ——— 1. Сводка: одна фраза, одно число «насколько плохо» ———

test('S1: вывод — одна фраза с одним числом; второй фразы с числами нет; «Весь доход» и факты — не в сводке', () => {
  reset();
  const card = summary(view(NOV), NOV);
  // T1 (критика A3, язык): слово зоны — простыми словами; вторая фраза — без «отложить»
  assert.equal(text(one(card, 'verdict')), 'Почти ровно в норме: сверх 258.');
  // Y1 (критика раунда 10, P1): вторая фраза — одна правда без чисел; сверка — строкой над лимитами
  assert.equal(text(one(card, 'means')), 'Любая новая трата уже идёт сверх нормы, даже если в её лимите ещё осталось.');
  assert.equal(one(card, 'facts'), null, 'фактов с подписями в сводке нет');
  // видно сразу (без «Подробнее»): одно «насколько плохо» — «сверх 258»; доход, темп и сверка — свёрнуты
  const open = card.kids.filter((k) => k && k.tag && !k.classes.includes('month-more'));
  const visible = flat(open.map(seen).join(' '));
  assert.equal(all({ kids: open, classes: [] }, 'over-word').length, 1);
  assert.doesNotMatch(visible, /доход|прогноз|18 703|58 504/i);
  const means = (h) => text(one(summary(view(h), h), 'means'));
  const bare = { ...NOV, limits: NOV.limits.filter((l) => !l.eaten) };   // сверки нет — что значит для оставшихся дней
  assert.equal(means({ ...bare, zone: { status: 'over', word: 'сверх дохода' } }), 'Любая новая трата уже идёт сверх нормы, даже если в её лимите ещё осталось.');
  assert.equal(means({ ...bare, zone: { status: 'over', word: 'перерасход' } }), 'Любая новая трата уже идёт сверх нормы, даже если в её лимите ещё осталось.');
});

test('S1: под одним «Подробнее» в сводке — сверка чисел, доход (только Алексею) и темп месяца с кривой', () => {
  reset();
  const more = one(summary(view(NOV), NOV), 'month-more');
  assert.equal(more.tag, 'details');
  assert.equal(more.getAttribute('open'), null, 'свёрнуто');
  assert.equal(text(one(more, '<summary')), 'Подробнее');
  // Y1 (рабочая память): строками, в строке одно число
  assert.deepEqual(all(more, '<p').map(text), ['Лимиты ушли сверх на 93 184.', 'Резерв покрыл 43 324 и кончился.',
    'Остатки других лимитов покрыли 54 536.', 'Регулярные траты выше обычного добавили 4 934.', 'Итого месяц сверх нормы на 258.',
    'Если ничего не откладывать, доход месяца покроет ещё 58 504.', 'Прогноз на конец месяца — 276 678.', 'Это выше нормы на 18 703.']);
  assert.ok(one(more, 'chart'), 'кривая — тут же, без второго раскрытия');
  // Ангелине — без дохода
  const ang = one(summary(view(ANGELINA), ANGELINA), 'month-more');
  assert.doesNotMatch(text(ang), /доход|откладывать/i);
  // раскрыли — живёт при перерисовке
  more.handlers.toggle({ target: { open: true } });
  assert.equal(one(summary(view(NOV), NOV), 'month-more').getAttribute('open'), '');
  reset();
  // сверх всего дохода — словом «сверх», не красным числом; закрытый месяц — когда кончилась норма
  const oct = { ...NOV, closed: true, day: 30, available: { total: 260000, left: -240000 } };
  const octMore = one(summary(view(oct), oct), 'month-more');
  assert.ok(all(octMore, '<p').some((p) => text(p) === 'Траты больше дохода месяца: сверх 240 000.'));
  assert.ok(all(octMore, '<p').some((p) => text(p) === 'Норма кончилась 28 ноября.'));
});

test('S1: строк «Темп месяца» и фактов отдельной карточкой на экране нет: сводка, лимиты, короткие строки', () => {
  reset();
  const list = nodes(NOV);
  const order = list.map((x) => (x.classes.includes('hero') ? 'hero' : x.classes.includes('limits-list') ? 'limits'
    : x.classes.includes('pace') ? 'pace' : x.classes.includes('rows') ? 'rows' : null)).filter(Boolean);
  assert.deepEqual(order, ['hero', 'limits', 'rows']);
});

// ——— 2. Разница на экране = разница показанных чисел ———

test('S1: каждая показанная разница — разница показанных чисел (fin округляет каждое число отдельно)', () => {
  reset();
  // точные суммы с копейками: 258 232,6 из 257 975,4 → на экране 258 233 и 257 975, разница 258, не 257
  const odd = { ...NOV, spent: 258232.6, norm: 257975.4, left: -257.2, forecast: 276678.4,
    limits: NOV.limits.map((l, i) => (i === 0 ? { ...l, spent: 53341.6, limit: 5876.4 } : l)) };
  const v = view(odd);
  const card = summary(v, odd);
  const big = num(text(one(card, 'big-num')));
  const norm = num(text(one(card, 'big-of')));
  assert.equal(num(text(one(one(card, 'verdict'), 'over-word'))), big - norm);
  // строка лимита: «53 342 из 5 876 · сверх 47 466»
  const beauty = v.limits[0];
  assert.equal(num(beauty.over), num(beauty.spent) - num(beauty.limit));
  for (const l of v.limits.filter((x) => x.left)) assert.equal(num(l.left), num(l.limit) - num(l.spent), l.name);
  for (const l of v.limits.filter((x) => x.over)) assert.equal(num(l.over), num(l.spent) - num(l.limit), l.name);
  // сверка под «Подробнее» сходится с выводом: N − R − U + G = K, K — то же «сверх», что в выводе
  const [n, r, u, g, k] = all(one(card, 'month-more'), '<p').map(text).slice(0, 5).map((p) => num(p.match(/\d[\d\s]*\d|\d/)[0]));
  assert.equal(n - r - u + g, k);
  assert.equal(k, big - norm);
  // прогноз: «выше нормы на» — разница показанного прогноза и показанной нормы
  const ps = all(one(card, 'month-more'), '<p').map(text);
  const f = num(ps.find((p) => p.startsWith('Прогноз')).match(/\d[\d\s]*\d/)[0]);
  const above = num(ps.find((p) => p.startsWith('Это выше нормы')).match(/\d[\d\s]*\d/)[0]);
  assert.equal(above, f - norm);
  // в норме: «осталось N» — норма минус потрачено на экране
  const calm = { ...CALM, spent: 80000.6, norm: 200000.4, left: 119999.8 };
  assert.equal(text(one(summary(view(calm), calm), 'verdict')), 'В норме: осталось 119 999, можно ~6 000 в день до конца месяца.');
});

// ——— 3. Лимиты: одна короткая строка, список отвечает «можно ли ещё на X» ———

// Y1 (иерархия): строка называет лимиты сверх и одно число — что покрыл резерв
test('S1→Y1: над лимитами — одна строка: какие лимиты сверх и что покрыл резерв; термины — сверх и резерв', () => {
  reset();
  const head = (h) => find(nodes(h), 'limits-sum');
  assert.equal(text(head(NOV)), 'Сверх лимита: красота, транспорт, питомцы, здоровье, дом и хозяйство; резерв покрыл 43 324, '
    + 'остатки других лимитов — почти всё остальное.');
  assert.equal((text(head(NOV)).match(/\d[\d\s]*\d/g) || []).length, 1, 'одно число');
  assert.equal(one(head(NOV), '<details'), null, 'раскрытия над лимитами нет: подробности — в сводке');
  assert.deepEqual(terms(head(NOV)), ['over', 'reserve']);
  assert.equal(text(one(head(NOV), 'over-word')), 'Сверх лимита');
  assert.equal(text(head(CALM)), 'Сверх лимита: питомцы; резерв покрыл всё.');
  assert.ok(one(head(CALM), 'over-word').classes.includes('calm'), 'всё покрыто — спокойно');
  const bare = { ...CALM, limits: [L('питомцы', 6000, 4000, 'over'), L('продукты', 5000, 25000, 'ok')] };
  assert.equal(text(head(bare)), 'Сверх лимита: питомцы.');
  const fine = { ...CALM, limits: [L('продукты', 5000, 25000, 'ok')] };
  assert.equal(text(head(fine)), 'Все лимиты в пределах.');
  assert.equal(text(head({ ...fine, regulars: [REG('банк', 4661, 2535)] })), 'Все лимиты в пределах, но 1 регулярная трата выше обычного.');
});

// T1 (критика A3: минимализм 2, согласованность 2): короткого списка «Ещё можно потратить» нет — одна строка лимита,
// по умолчанию пять; «Показать все» — все строки; у закрытого месяца под полосой «осталось» нет
test('S1→T1: по умолчанию — пять строк лимита; «Показать все» — все 16; тап — экран лимита; закрытый месяц — без «осталось»', () => {
  reset();
  const n = nav();
  const card = find(nodes(NOV, n), 'limits-list');
  assert.deepEqual(all(card, 'limit').map((b) => b.getAttribute('data-focus')),
    ['limit:красота', 'limit:транспорт', 'limit:питомцы', 'limit:здоровье', 'limit:дом и хозяйство']);
  assert.equal(one(card, 'limit-mini'), null);
  all(card, 'limit')[0].handlers.click({});
  assert.equal(n.pushed.at(-1).limit, 'красота');
  const more = all(card, 'more')[0];
  assert.equal(text(more), 'Все лимиты 13 лимитов и 3 траты сверх нормы');   // Y1: норма кончилась — кнопка нейтральная
  more.handlers.click({});
  assert.equal(all(find(nodes(NOV, n), 'limits-list'), 'limit').length, 16);
  const oct = { ...NOV, closed: true, day: 30 };
  const octCard = find(nodes(oct), 'limits-list');
  assert.doesNotMatch(text(octCard), /осталось/);
  assert.equal(one(octCard, 'within-head'), null, 'месяц закрыт — подписи про норму нет');
  reset();
});

test('S1: закреплённый лимит — первой строкой, один раз', () => {
  reset();
  const pins = createPins(null);
  pins.toggle('одежда');
  const card = find(nodes(NOV, nav(pins)), 'limits-list');
  assert.equal(all(card, 'limit')[0].getAttribute('data-focus'), 'limit:одежда');
  assert.equal(all(card, 'limit').filter((b) => /одежда/i.test(shown(b))).length, 1);
});

test('S1: подсказка о закреплении — пока ничего не закрепили; «Понятно» убирает её', () => {
  reset();
  const pins = createPins(null);
  const n = nav(pins);
  const hint = (list) => find(list, 'pin-hint');
  const box = hint(nodes(NOV, n));
  assert.match(text(box), /^Нужный лимит можно поставить первым: откройте его и нажмите «Закрепить на „Здоровье“»\.\s*Понятно$/);
  const ok = all(box, '<button')[0];
  assert.equal(text(ok), 'Понятно');
  ok.handlers.click({});
  assert.equal(n.renders, 1);
  assert.equal(hint(nodes(NOV, n)), undefined, 'после «Понятно» — нет');
  reset();
  pins.toggle('спорт');
  assert.equal(hint(nodes(NOV, nav(pins))), undefined, 'уже закрепляли — не нужна');
  assert.equal(hint(nodes(NOV, nav(null))), undefined, 'закреплять негде (без CloudStorage) — нет');
});
