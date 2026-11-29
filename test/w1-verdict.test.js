// Этап W1 (свежая критика 29.11.2026, находки 1 и 2): вывод «Здоровья» и лимиты не спорят размером — сверка одной
// фразой под выводом, крошечный перерасход — спокойными словами; слово зоны в выводе не повторяется.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { one, seen } from './fakedom.js';
import { view } from '../js/health.js';
import { summary } from '../js/summary.js';
import { budgetView } from '../js/budget.js';
import { ANGELINA, BIG, BUDGET, CALM, NOV, OCT } from './w1fix.js';

const flat = (s) => String(s).replace(/\s+/g, ' ').trim();
const text = (el) => flat(seen(el));
const numbers = (s) => (flat(s).match(/\d+(?: \d{3})*/g) || []).length;
const verdictOf = (h) => text(one(summary(view(h)), 'verdict'));
const meansOf = (h) => { const m = one(summary(view(h)), 'means'); return m ? text(m) : null; };

// ——— 1. Вывод и лимиты не спорят размером ———

test('W1-1: норма кончилась на 0,1 % — вывод спокойный и соразмерный; цвет зоны — по fin (точка та же)', () => {
  assert.equal(verdictOf(NOV), 'Норма кончилась: сверх 258.');
  assert.equal(verdictOf(ANGELINA), verdictOf(NOV), 'Ангелине — те же слова');
  const card = summary(view(NOV));
  assert.ok(one(card, 'zone-dot').classes.includes('soft'), 'K2: сверх меньше 1 % нормы — точка тихая, не оранжевая');
  assert.ok(one(one(card, 'verdict'), 'over-word'), '«сверх 258» — словом предупреждения');
  assert.equal(one(one(card, 'verdict'), 'term').getAttribute('data-help'), 'zone-savings');
  // узко (195 px): точка — внутри кнопки термина, перед словом; одна в строке над словом не остаётся
  assert.ok(one(one(card, 'verdict'), 'term').kids[0].classes.includes('zone-dot'));
  assert.equal(text(one(one(card, 'verdict'), 'term')), 'Норма кончилась:');
  // граница — 1 % нормы: 2 579 — ещё «почти ровно», 2 580 — уже «норма кончилась»
  const by = (n) => verdictOf({ ...NOV, spent: NOV.norm + n, left: -n });
  assert.equal(by(2579), 'Норма кончилась: сверх 2 579.');
  assert.equal(by(2580), 'Норма кончилась: сверх 2 580.');
  assert.equal(verdictOf(BIG), 'Норма кончилась: сверх 30 258.');
});

// Y1 (критика раунда 10, P1): под выводом — одна правда без чисел (новая трата уже сверх нормы); сверка перерасхода
// лимитов — строкой над лимитами («резерв покрыл N, другие лимиты потратили меньше почти на всё остальное»)
test('W1-1→Y1: под выводом — одна фраза без чисел; сверка — строкой над лимитами', () => {
  assert.equal(meansOf(NOV), 'Любая новая трата — уже сверх нормы.');
  assert.equal(meansOf(ANGELINA), meansOf(NOV), 'её видит и Ангелина');
  assert.equal(meansOf(BIG), meansOf(NOV));
  const head = (h) => view(h).limitsHead.map((p) => (typeof p === 'string' ? p : p.text)).join('').replace(/\s+/g, ' ');
  assert.match(head(NOV), /резерв покрыл 43 324, другие лимиты потратили меньше на 54 536\.$/);
  assert.match(head(BIG), /резерв покрыл 43 324, другие лимиты потратили меньше на \d[\d\u00a0 ]*\.$/);
  for (const h of [NOV, ANGELINA, BIG, OCT, CALM]) {
    const m = meansOf(h);
    if (m) assert.ok(numbers(m) <= 2, `${m}: не больше двух чисел`);
    if (m) assert.equal(m.split(/[.!?](\s|$)/).filter((s) => s && s.trim()).length, 1, `${m}: одна фраза`);
  }
  // Y1: «Бюджет» вывод месяца не повторяет
  const b = budgetView({ month: '2026-11', norm: 257975, free: 62886, income: null, groups: [], plan: null, savings: null,
    limits: { rsd: 195089, eur: 0, rows: [] } }, NOV);
  assert.equal(b.means, undefined);
});

test('W1-1: октябрь (перерасход большой, резерва-покрытия нет) читается как раньше: вывод с числом, без ложного утешения', () => {
  assert.equal(verdictOf(OCT), 'Сверх дохода: на 324 834.');
  assert.equal(meansOf(OCT), null, 'закрытый месяц без сверки — второй фразы нет');
  assert.doesNotMatch(text(summary(view(OCT))), /почти|покрыли/);
  // идущий месяц сверх дохода без сверки — что значит для оставшихся дней
  assert.equal(meansOf({ ...OCT, closed: false, day: 29, days: 31 }), 'Любая новая трата — уже сверх нормы.');
});

// ——— 2. Слово зоны не повторяется ———

const stems = (zone) => zone.toLowerCase().split(/\s+/).filter((w) => w.length >= 4).map((w) => w.slice(0, 4));
const CASES = [
  ['в норме, идёт', CALM],
  ['в норме, закрыт', { ...CALM, closed: true, day: 30 }],
  ['быстрее плана', { ...CALM, zone: { status: 'fast', word: 'тратим быстрее плана' }, spent: 150000, left: 50000, per_day: 2500 }],
  ['быстрее плана, закрыт', { ...CALM, zone: { status: 'fast', word: 'тратим быстрее плана' }, closed: true, spent: 150000, left: 50000 }],
  ['норма кончилась чуть-чуть', NOV],
  ['норма кончилась', BIG],
  ['норма кончилась, закрыт', { ...BIG, closed: true, day: 30 }],
  ['сверх дохода, закрыт', OCT],
  ['сверх дохода, идёт', { ...OCT, closed: false, day: 29 }],
  ['перерасход', { ...BIG, zone: { status: 'over', word: 'перерасход' } }],
  ['перерасход чуть-чуть', { ...NOV, zone: { status: 'over', word: 'перерасход' } }],
  ['нормы нет', { ...CALM, zone: { status: 'none', word: 'нормы нет' }, norm: null, left: null, per_day: null, limits: [] }],
];

test('W1-2: каждое сочетание зоны и вывода — без повтора слова зоны', () => {
  for (const [name, h] of CASES) {
    const v = verdictOf(h);
    const [zone, ...rest] = v.split(':');
    const tail = rest.join(':').toLowerCase();
    for (const s of stems(zone)) assert.ok(!tail.includes(s), `${name}: «${v}» — «${s}…» второй раз`);
    assert.match(v, /\.$/, `${name}: «${v}» — фраза с точкой`);
  }
  assert.equal(verdictOf(CASES[1][1]), 'В норме: осталось 120 000.');
  assert.equal(verdictOf(CASES[9][1]), 'Перерасход: сверх нормы на 30 258.');
  assert.equal(verdictOf(CASES[10][1]), 'Перерасход: сверх нормы на 258.', 'перерасход из запасов — без «почти ровно»');
});

// L1 (критика r15, п. 3): «сверх дохода» на «Здоровье» и «вышли за доход» в «Бюджете» — одно число (incomeOver); «выше нормы» — другое,
// и оно названо своим словом под «Подробнее»
test('L1: «Здоровье» и «Бюджет» называют одно число за слово «доход»; норма — своим словом', () => {
  const plan = { have: { RSD: 100000 }, have_rsd: 100000, need: 50000, spare: 50000, transfer: 0, parts: [], salary: 0 };
  const b = budgetView({ ...BUDGET, plan }, OCT);
  const inc = '324\\s834';   // OCT: доход 260 000 − траты → 324 834 (то же число — в «Бюджете»)
  assert.match(flat(b.plan.verdict.text), new RegExp(`за доход месяца на ${inc}`));
  assert.match(text(summary(view(OCT))), new RegExp(`Сверх дохода: на ${inc}`));
  assert.ok(view(OCT).details.some((d) => /^Траты выше нормы на/.test(d.join(''))));
});
