// Этап R1 (ревью ui2 28.11.2026: 27/40 — язык 2, минимализм 2; P1 «сверх 257» в сводке и «сверх 93 184» над лимитами
// без связи, «Тратим отложенное» без объяснения). Сводка отвечает «в порядке ли месяц» простыми словами и говорит, что
// это значит для оставшихся дней; над лимитами — одна фраза, которая связывает перерасход лимитов с итогом месяца
// числами сервера; у каждого слова зоны — свой ответ в справке, и термин открывает именно его. Список лимитов по
// умолчанию — то, что нужно человеку: закреплённые, сверх лимита, ближние к лимиту с «осталось N». Числа NOV — ответ
// /api/health стенда 28.11 (копия ledger), остальное придумано.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { all, heard, one, seen } from './fakedom.js';
import { view } from '../js/health.js';
import { limitRow, limitsSummary } from '../js/limitrow.js';
import { homeBody, summary, ui } from '../js/summary.js';
import { TOPIC_IDS, topicsFor } from '../js/help.js';

const flat = (s) => String(s).replace(/\s+/g, ' ').trim();
const text = (el) => flat(seen(el));
const eyes = (el) => (typeof el === 'string' ? el : !el ? '' : el.classes.includes('sr') ? '' : el.kids.map(eyes).join(' '));
const shown = (el) => flat(eyes(el));
const terms = (tree) => all(tree, 'term').map((t) => t.getAttribute('data-help'));

const L = (key, spent, limit, state, extra = {}) =>
  ({ key, name: key, label: key, state, spent, limit, over: Math.max(0, spent - limit), ...extra });
const REG = (key, spent, norm, kind = 'regular') => ({ key, label: key, kind, basis: 'обычно за месяц', spent, limit: norm,
  norm, carry: 0, over: Math.max(0, spent - norm) });

// /api/health стенда 28.11.2026 (Алексей): норма 257 975 исчерпана на 257; 5 лимитов сверх на 93 184; резерв покрыл
// 43 324 и кончился; в остальных лимитах осталось 54 537; регулярные выше обычного на 4 934.
// 93 184 − 43 324 − 54 537 + 4 934 = 257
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
  balances: [], balances_total: 1822128, empty: [], curve: [[1, 2000], [28, 258233]],
  fresh: { last: '2026-11-28 15:19', now: '2026-11-28T21:33' }, view: 'all', available: { total: 316737, left: 58504 },
};
const ANGELINA = (({ available, ...rest }) => ({ ...rest, view: 'family' }))(NOV);

// 11 ноября, в норме: 20 дней до конца месяца (с сегодняшним), 120 000 / 20 = 6 000 в день
const CALM = {
  ...NOV, date: '2026-11-11', day: 11, zone: { status: 'ok', word: 'в норме' }, norm: 200000, spent: 80000, left: 120000,
  plan_today: 73333, per_day: 6000, forecast: 218182, regulars: [],
  limits: [L('питомцы', 6000, 4000, 'covered'), L('путешествия', 14000, 16000, 'fast'), L('продукты', 5000, 25000, 'ok'),
    L('резерв', 2500, 30000, 'ok', { eaten: 2000 })],
  available: { total: 250000, left: 170000 },
};

const verdictOf = (h) => text(one(summary(view(h)), 'verdict'));
const meansOf = (h) => { const m = one(summary(view(h)), 'means'); return m ? text(m) : null; };
const zoneTerm = (h) => all(one(summary(view(h)), 'verdict'), 'term')[0].getAttribute('data-help');

// ——— Сводка: в порядке ли месяц — словами ———

test('в норме: сводка начинается с того, сколько осталось и сколько можно в день; повтора «Осталось из нормы» нет', () => {
  assert.equal(verdictOf(CALM), 'В норме: осталось 120 000, можно ~6 000 в день до конца месяца.');
  assert.equal(meansOf(CALM), null, 'в норме второй фразы нет');
  // S1: фактов под полосой нет — доход под «Подробнее»; «осталось из нормы» второй раз не пишем
  assert.equal(all(summary(view(CALM)), 'fact').length, 0);
  assert.doesNotMatch(text(summary(view(CALM))), /осталось из нормы/i);
  const fast = { ...CALM, zone: { status: 'fast', word: 'тратим быстрее плана' }, spent: 150000, left: 50000, per_day: 2500 };
  assert.equal(verdictOf(fast), 'Тратим быстрее плана: осталось 50 000, можно ~2 500 в день до конца месяца.');
});

// решение 109 (Алексей 29.12.2026): крупный счёт известен заранее — сколько из остатка уже на него; оплачен — слов нет
test('запланированное крупное: вывод говорит, сколько из остатка на него отложено', () => {
  const held = { ...CALM, held: 30000, per_day: 4500 };
  assert.equal(verdictOf(held), 'В норме: осталось 120 000, из них 30 000 на запланированное, можно ~4 500 в день до конца месяца.');
  assert.equal(verdictOf({ ...CALM, held: 130000, per_day: null }), 'В норме: осталось 120 000, всё на запланированное.');
  assert.equal(verdictOf({ ...held, closed: true, per_day: null }), 'В норме: осталось 120 000.');
});

// T1 (критика A3, язык): слово зоны — простыми словами по статусу fin; вторая фраза — без «отложить» и без дохода
test('норма кончилась: вывод простыми словами и что это значит для оставшихся дней — для каждого слова зоны', () => {
  // S1: «сверх» — разница показанных 258 233 и 257 975 (fin округлил left из точных сумм: 257). W1: 0,1 % нормы —
  // «почти ровно в норме». Y1 (критика раунда 10, P1): вторая фраза — одна правда для всех слов зоны: любая новая трата
  // уже сверх нормы, «осталось N» лимита этого не отменяет; сверка — строкой над лимитами
  assert.equal(verdictOf(NOV), 'Норма кончилась: сверх 258.');
  assert.equal(meansOf(NOV), 'Любая новая трата — уже сверх нормы.');
  assert.equal(meansOf(ANGELINA), meansOf(NOV), 'Ангелине — те же слова: в них нет дохода');
  const bare = (h) => ({ ...h, limits: h.limits.filter((l) => !l.eaten) });
  assert.equal(meansOf(bare(NOV)), 'Любая новая трата — уже сверх нормы.');
  const income = { ...bare(NOV), zone: { status: 'over', word: 'сверх дохода' }, day: 29 };
  assert.equal(verdictOf(income), 'Сверх дохода: траты выше нормы на 258.');
  assert.equal(meansOf(income), 'Любая новая трата — уже сверх нормы.');
  const over = { ...bare(NOV), zone: { status: 'over', word: 'перерасход' }, day: 30 };
  assert.equal(meansOf(over), 'Любая новая трата — уже сверх нормы.');
  // закрытый месяц — дней впереди нет
  assert.equal(meansOf({ ...bare(NOV), closed: true, day: 30 }), null);
});

test('слово зоны — термин, который открывает ответ про это самое слово', () => {
  assert.equal(zoneTerm(NOV), 'zone-savings');
  assert.equal(zoneTerm(CALM), 'zone-ok');
  assert.equal(zoneTerm({ ...CALM, zone: { status: 'fast', word: 'тратим быстрее плана' } }), 'zone-fast');
  assert.equal(zoneTerm({ ...NOV, zone: { status: 'over', word: 'сверх дохода' } }), 'zone-income');
  assert.equal(zoneTerm({ ...NOV, zone: { status: 'over', word: 'перерасход' } }), 'zone-over');
  assert.equal(zoneTerm({ ...CALM, zone: { status: 'none', word: 'нормы нет' }, norm: null, left: null, per_day: null }), 'zone-none');
  // ответ объясняет именно эту фразу: она — в вопросе, ответ говорит, откуда деньги и что значит точка
  for (const family of [false, true]) {
    const by = (id) => topicsFor({ family }).find((t) => t.id === id);
    for (const [id, word] of [['zone-ok', 'в норме'], ['zone-fast', 'тратим быстрее плана'], ['zone-savings', 'норма кончилась'],
      ['zone-income', 'сверх дохода'], ['zone-over', 'перерасход'], ['zone-none', 'нормы нет']]) {
      assert.ok(TOPIC_IDS.includes(id), id);
      assert.ok(by(id).q.includes(`«${word}»`), `${id}: ${by(id).q}`);
      assert.match(by(id).a, /точка/, `${id}: цвет точки — тут же`);
    }
    assert.match(by('zone-savings').a, /отложить/);
  }
});

// ——— Над лимитами — строка без чисел; связь перерасхода лимитов с итогом месяца — под «Подробнее» сводки (S1) ———

const details = (h) => view(h).details.map((p) => flat(p.map((x) => (typeof x === 'string' ? x : x.text)).join('')));

test('связь «сверх 93 184» с «сверх 258» — под «Подробнее» сводки строками; над лимитами — строка с именами и резервом', () => {
  const box = limitsSummary(view(NOV).limitsHead);
  assert.equal(text(one(box, 'limits-line')), 'Сверх лимита: 5 лимитов; '
    + 'резерв покрыл 43 324, другие лимиты потратили меньше на 54 536.');
  assert.deepEqual(details(NOV), ['Лимиты ушли сверх на 93 184.', 'Резерв покрыл 43 324 и кончился.',
    'Другие лимиты потратили меньше на 54 536.', 'Регулярные платежи выше обычного: +4 934.', 'Итого месяц сверх нормы на 258.']);
  // Q2: слагаемые сходятся с итогом (93 184 − 43 324 − 54 536 + 4 934 = 258)
  assert.equal(93184 - 43324 - 54536 + 4934, 258);
  // та же связь у Ангелины: числа — её ответа
  assert.deepEqual(details(ANGELINA), details(NOV));
  // строки «Ещё 3 траты …» нет: её число — уже во фразе
  assert.equal(details(NOV).filter((l) => /регулярн/i.test(l)).length, 1, 'Q2: регулярные — слагаемое итога, одна строка');
  assert.equal(one(box, '<details'), null);
  assert.deepEqual(terms(box), ['over', 'reserve']);
});

test('без регулярных сверх нормы — фраза без них; числа не сходятся (прежний сервер) — без арифметики, но без канцелярита', () => {
  const plain = { ...NOV, regulars: [], left: -257 - (-4934), spent: 258233 - 4934 };
  // 93 184 − 43 324 − 54 537 = −4 677: месяц в норме — связи «итого сверх» нет, остаётся простая фраза
  const simple = ['Лимиты ушли сверх на 93 184.', 'Резерв покрыл 43 324 и кончился.', 'Остальные 49 860 берутся из других лимитов.'];
  assert.deepEqual(details(plain).slice(0, 3), simple);
  // остатки других лимитов далеко от сверки (лимит вне нормы) — без арифметики
  const odd = { ...NOV, spent: 358233, left: -100257 };
  assert.deepEqual(details(odd).slice(0, 3), simple);
  for (const h of [NOV, plain, odd, CALM]) {
    assert.doesNotMatch(JSON.stringify(view(h).details), /Не покрыто|на столько меньше|только то, что сверх нормы/);
  }
});

test('резерв покрыл всё — строка короткая и спокойная; без резерва — только сколько сверх', () => {
  const line = (h) => text(one(limitsSummary(view(h).limitsHead), 'limits-line'));
  assert.equal(line(CALM), 'Сверх лимита: 1 лимит; резерв покрыл всё.');
  const bare = { ...CALM, limits: [L('питомцы', 6000, 4000, 'over'), L('продукты', 5000, 25000, 'ok')] };
  assert.equal(line(bare), 'Сверх лимита: 1 лимит.');
  // только регулярные выше обычного: лимиты в пределах; сколько — под «Подробнее»
  const regs = { ...CALM, limits: [L('продукты', 5000, 25000, 'ok')], regulars: [REG('банк', 4661, 2535)] };
  assert.equal(line(regs), 'Все лимиты в пределах, но 1 регулярная трата выше обычного.');
  assert.deepEqual(details(regs), [], 'Z3: регулярные — в «Бюджете»');
});

// ——— Список лимитов по умолчанию ———

// T1 (критика A3, P2): один порядок — по доле израсходованного; регулярные — строками того же списка
test('все строки — одним порядком по доле израсходованного: сверх лимита выше, регулярные — по своей доле', () => {
  const v = view(NOV);
  assert.deepEqual(v.limits.map((l) => l.name), ['красота', 'транспорт', 'питомцы', 'здоровье', 'банк', 'дом и хозяйство',
    'коммуналка', 'образование', 'резерв', 'разовые и подарки', 'путешествия', 'продукты', 'спорт', 'еда вне дома',
    'развлечения', 'одежда']);
  assert.equal(v.limits.length, 16, 'все: 13 лимитов и 3 регулярные');
  assert.equal(v.moreSub, '13 лимитов и 3 траты сверх нормы');
  assert.deepEqual(view(CALM).limits.map((l) => l.name), ['питомцы', 'путешествия', 'продукты', 'резерв']);
});

test('строка в пределах лимита — «осталось N» под полосой; диктор слышит то же; у итога месяца и резерва — нет', () => {
  const v = view(NOV);
  const food = v.limits.find((l) => l.name === 'продукты');
  assert.equal(food.left, 'осталось 9 611');
  const row = limitRow(food, { plan: v.plan, open() {} });
  assert.equal(shown(row), 'Продукты 43 275 из 52 886 осталось 9 611');
  assert.equal(flat(heard(row)), 'Продукты: 43 275 из 52 886, в плане, осталось 9 611');
  assert.equal(v.limits.find((l) => l.name === 'одежда').left, 'осталось 15 278');
  assert.equal(v.limits.find((l) => l.name === 'красота').left, '', 'сверх лимита — «сверх N», не «осталось»');
  assert.equal(v.limits.find((l) => l.name === 'резерв').left, '', 'у резерва — что он покрыл');
  const oct = view({ ...NOV, closed: true, day: 30 });
  assert.equal(oct.limits.find((l) => l.name === 'продукты').left, '', 'месяц закрыт — осталось нечему');
});

// ——— Экран: сводка, лимиты, потом короткие строки ———

test('«Здоровье»: сводка (темп — под её «Подробнее»), лимиты, затем строки «Весь бюджет», «Остатки»; списка остатков нет', () => {
  ui.all = false;
  const n = { pushed: [], push(e) { n.pushed.push(e); }, render() {} };
  const nodes = homeBody(view(NOV), NOV, n).flat(Infinity).filter(Boolean);
  const order = nodes.map((x) => (x.classes.includes('hero') ? 'hero' : x.classes.includes('limits-list') ? 'limits'
    : x.classes.includes('pace') ? 'pace' : x.classes.includes('rows') ? 'rows' : null)).filter(Boolean);
  assert.deepEqual(order, ['hero', 'limits', 'rows']);
  assert.equal(nodes.flatMap((x) => all(x, 'bal')).length, 0, 'строк счетов на «Здоровье» нет');
  assert.equal(nodes.flatMap((x) => all(x, 'bal-group')).length, 0);
});

test('T1+T3: справка говорит словами страницы — без «тратим отложенное», «Ещё можно потратить», «норма исчерпана»', () => {
  for (const family of [false, true]) {
    const all = topicsFor({ family }).map((x) => `${x.q} ${x.a}`).join(' ');
    assert.doesNotMatch(all, /тратим отложенное|Ещё можно потратить|норма исчерпана/);
  }
});

test('Z2: «норма кончилась» открывает тему, которая объясняет и малый перерасход, без «почти ровно в норме»', () => {
  for (const family of [false, true]) {
    const t = topicsFor({ family }).find((x) => x.id === 'zone-savings');
    assert.match(t.q, /«норма кончилась»/);
    assert.doesNotMatch(`${t.q} ${t.a}`, /почти ровно/);
    assert.match(t.a, /1 %|1 %/);
  }
});
