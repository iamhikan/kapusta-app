// Этап S1 (третий круг ревью ui2, 28.11.2026: язык 3, помощь 3). «Бюджет» — самый тяжёлый по словам экран — начинается
// выводом (принцип 1). У каждого слова зоны — свой правдивый ответ справки (как fin решает зону: budget.py, _compute);
// справка говорит о новом виде «Здоровья» и словах «Бюджета». Числа NOV — /api/health стенда 28.11, остальное придумано.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { all, heard, one, seen } from './fakedom.js';
import { view } from '../js/health.js';
import { moreScreen } from '../js/more.js';
import { TOPIC_IDS, topicsFor } from '../js/help.js';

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

// ——— 4. «Бюджет»: вывод первым ———

const BUDGET = {
  month: '2026-11', income: { rsd: 522980, set: '4 450 €' },
  groups: [{ name: 'Обязательные', rsd: 121290, avg_months: null, rows: [{ name: 'жильё', rsd: 76390, note: '(650 €)' }] }],
  savings: { rsd: 58762, set: '500 €' }, norm: 257975, free: 62886,
  limits: { rsd: 195089, eur: 1660, rows: [{ name: 'продукты', rsd: 52886, set: '450 €', hot: null, off_norm: false },
    { name: 'красота', rsd: 5876, set: '50 €', hot: null, off_norm: false }] },
  plan: null,
};

// T1 (критика A3, согласованность): вывод «Бюджета» — та же фраза, что на «Здоровье»; что с лимитами — над лимитами
test('S1: «Бюджет» начинается выводом — та же фраза, что на «Здоровье»; норма — следом; что с лимитами — над ними', () => {
  const screenOf = (health) => moreScreen({ kind: 'budget', month: '2026-11', data: BUDGET }, { health: () => health });
  const head = one(screenOf(NOV), 'budget-head');
  const ps = head.kids.filter((k) => k && k.tag === 'p');
  assert.equal(text(ps[0]), 'Почти ровно в норме: сверх 258.');
  assert.ok(ps[0].classes.includes('verdict'));
  assert.equal(all(ps[0], 'term')[0].getAttribute('data-help'), 'zone-savings');
  assert.ok(one(ps[0], 'zone-dot').classes.includes('warn'));
  assert.ok(ps[1].classes.includes('means'));
  assert.equal(text(ps[2]), 'Норма на переменные траты — 257 975 RSD');
  assert.equal(text(one(screenOf(NOV), 'limits-sum')), '5 лимитов сверх, резерв кончился.');
  // ключи фокуса терминов на экране — по одному
  const keys = all(screenOf(NOV), 'term').map((t) => t.getAttribute('data-focus'));
  assert.deepEqual(keys, [...new Set(keys)]);
  // «Здоровья» месяца ещё нет — вывода нет, норма — первой строкой
  const bare = one(screenOf(null), 'budget-head');
  assert.equal(text(bare.kids.find((k) => k && k.tag === 'p')), 'Норма на переменные траты — 257 975 RSD');
  assert.equal(one(bare, 'zone-dot'), null);
  const calm = one(screenOf({ ...CALM, limits: [L('продукты', 5000, 25000, 'ok')] }), 'budget-head');
  assert.equal(text(one(calm, 'verdict')), 'В норме: осталось 120 000, можно ~6 000 в день до конца месяца.');
});

// ——— 5. Справка: у каждого слова зоны — свой ответ; новые ответы под новый вид ———

test('S1: ответы о словах зоны — разные и говорят своё условие; «тратим отложенное» и «перерасход» не одно и то же', () => {
  for (const family of [false, true]) {
    const by = (id) => topicsFor({ family }).find((t) => t.id === id).a;
    const zones = ['zone-ok', 'zone-fast', 'zone-savings', 'zone-income', 'zone-over', 'zone-none'];
    const firsts = zones.map((id) => by(id).split('. ')[0]);
    assert.equal(new Set(firsts).size, zones.length, `первые фразы разные: ${firsts.join(' | ')}`);
    assert.match(by('zone-savings'), /отложить/);
    assert.doesNotMatch(by('zone-savings'), /запас/, 'отложенное — ещё не запасы');
    assert.match(by('zone-income'), /запас/);
    assert.match(by('zone-over'), /«отложить».*нет|нет.*«отложить»/, 'перерасход — когда отложить в бюджете нечего');
    assert.match(by('zone-fast'), /ещё не кончилась/);
  }
});

test('S1: справка о новом виде «Здоровья» и «Бюджета»: «Подробнее», закрепление, прогноз, обязательные; Ангелине — без дохода', () => {
  const mine = topicsFor({ family: false });
  const ids = mine.map((t) => t.id);
  for (const id of ['month-more', 'pin', 'forecast', 'mandatory', 'savings', 'plan']) assert.ok(TOPIC_IDS.includes(id) && ids.includes(id), id);
  const by = (id, family = false) => topicsFor({ family }).find((t) => t.id === id);
  assert.match(by('income').q, /если ничего не откладывать/);
  assert.match(by('pin').a, /Закрепить на „Здоровье“/);
  assert.match(by('month-more').a, /прогноз/);
  const fam = topicsFor({ family: true }).map((t) => t.id);
  for (const id of ['savings', 'plan', 'income']) assert.ok(!fam.includes(id), `${id} — не Ангелине`);
  assert.ok(fam.includes('mandatory') && fam.includes('pin') && fam.includes('month-more'));
  assert.doesNotMatch(by('month-more', true).a, /доход|откладыв/i);
  // S2: чип «Операций» — «Только переводы»; ответ называет его так же
  assert.match(by('transfers').a, /«Только переводы»/);
});
