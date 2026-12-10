// «💰 Деньги» в «Бюджете» вместо «Деньги на месяц» (решение 106, Алексей 10.12.2026: «говорить мне сколько перевести нет
// смысла … мне важнее общая денежная масса и профицит/дефицит»). Числа — поле money /api/budget (health.money_data fin):
// те же, что в чате у `fin plan`. Страница ничего не считает. Числа в тестах придуманы.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { all, heard, one, seen } from './fakedom.js';
import { budgetView } from '../js/budget.js';
import { moreScreen } from '../js/more.js';
import { topicsFor } from '../js/help.js';

const sp = (s) => s.replace(/(\d) (\d{3})/g, '$1 $2').replace(/ €/g, ' €');
const flat = (s) => String(s).replace(/\s+/g, ' ').trim();

const MONEY = { on: '2026-12-01', total: 12340, months: 2.9,
  month: { name: 'Ноябрь', result: 410, income: 3200, out: 2790 }, year: { result: -5120, avg: -512 } };
const BUDGET = {
  month: '2026-11', income: { rsd: 500000, set: '4 300 €' }, savings: { rsd: 60000, set: '510 €' }, norm: 240000, free: 40000,
  groups: [{ name: 'Обязательные', rsd: 120000, avg_months: null, rows: [{ name: 'жильё', rsd: 90000, note: '(770 €)' }] }],
  limits: { rsd: 200000, eur: 1600, rows: [{ name: 'продукты', rsd: 50000, set: '430 €', hot: null, off_norm: false }] },
  money: MONEY,
};
const NAV = { today: () => '2026-12-10', health: () => null, budget: () => null, render() {}, focus() {}, push() {}, family: () => false };
const screenOf = (data, month = data.month) => moreScreen({ kind: 'budget', month, data }, NAV);

test('решение 106: «Деньги на 1 декабря» — всего и на сколько месяцев трат, месяц и год со знаком, как в чате', () => {
  const m = budgetView(BUDGET).money;
  assert.equal(m.title, 'Деньги на 1 декабря');
  assert.equal(m.total, sp('12 340 €'));
  assert.equal(m.months, 'хватит на 2,9 мес. трат');
  assert.deepEqual(m.rows, [
    { name: 'Ноябрь', sum: '+410 €', tone: 'good', note: sp(`пришло\u00a03 200 €, ушло\u00a02 790 €`) },
    { name: 'С начала года', sum: sp('−5 120 €'), tone: 'warn', note: 'в среднем −512 € в месяц' }]);
  assert.equal(budgetView(BUDGET).plan, undefined, 'карточки «есть — нужно — перевести» нет');
});

test('решение 106: посреди месяца — на сегодня, месяц — его дни; профицит — зелёным, дефицит — чернилами предупреждения', () => {
  const mid = { on: '2026-12-10', total: 13000, months: 3, month: { name: 'Декабрь, 1–10', result: -250, income: 100, out: 350 },
    year: { result: 2000, avg: 180 } };
  const m = budgetView({ ...BUDGET, month: '2026-12', money: mid }).money;
  assert.equal(m.title, 'Деньги на 10 декабря');
  assert.equal(m.months, 'хватит на 3,0 мес. трат', 'одна цифра после запятой, как в чате');
  assert.deepEqual(m.rows.map((r) => [r.name, r.sum, r.tone]), [['Декабрь, 1–10', '−250 €', 'warn'],
    ['С начала года', sp('+2 000 €'), 'good']]);
  assert.equal(m.rows[1].note, 'в среднем +180 € в месяц');   // узко — перенос не между словом и числом
});

test('решение 106: «хватит на» нет без трат; года нет при одном месяце; месяца нет — только «Всего»', () => {
  const v = (money) => budgetView({ ...BUDGET, money }).money;
  assert.equal(v({ ...MONEY, months: null }).months, '');
  assert.deepEqual(v({ ...MONEY, year: null }).rows.map((r) => r.name), ['Ноябрь']);
  assert.deepEqual(v({ ...MONEY, month: null, year: null }).rows, []);
});

test('решение 106: поле plan старого API не читаем; money нет — карточки нет (Ангелине fin его не шлёт)', () => {
  const old = { ...BUDGET, money: undefined, plan: { have_rsd: 1, have: { RSD: 1 }, need: 1, parts: [], transfer: 5, spare: 0 } };
  assert.equal(budgetView(old).money, null);
  const t = seen(screenOf(old));
  assert.doesNotMatch(t, /Деньги на|Перевести|Нужно на месяц|хватает/);
  assert.equal(one(screenOf(old), 'money'), null);
});

test('решение 106: на экране — раздел «Деньги на 1 декабря» последним, «Всего» крупно, суммы месяца и года — со своим тоном', () => {
  const s = screenOf(BUDGET);
  const heads = all(s, 'section-head').map((x) => flat(seen(x)));
  assert.deepEqual(heads, ['Куда идёт доход', 'Деньги на 1 декабря']);
  const card = one(s, 'money');
  assert.ok(card.classes.includes('card'));
  assert.equal(flat(seen(one(card, 'big-num'))), '12 340');
  assert.match(flat(seen(card)), /^Всего\s*12 340\s*€\s*хватит на 2,9 мес\. трат/);
  const sums = all(card, 'money-sum');
  assert.deepEqual(sums.map((x) => [flat(seen(x)), x.classes.includes('good') ? 'good' : x.classes.includes('warn') ? 'warn' : '']),
    [['+410 €', 'good'], ['−5 120 €', 'warn']]);
  assert.match(flat(seen(card)), /Ноябрь\s*пришло 3 200 €, ушло 2 790 €\s*\+410 €/);
  assert.match(flat(seen(card)), /С начала года\s*в среднем −512 € в месяц\s*−5 120 €$/);
  // диктор слышит всё словами: знак числа — не только цвет
  assert.match(flat(heard(card)), /\+410 €.*−5 120 €/);
  assert.equal(all(s, 'fold').filter((f) => /Деньги/.test(seen(f))).length, 0, 'не раскрытие: карточка на виду');
});

test('решение 106: месяц без курса (до начала учёта) — «Бюджета нет», карточки денег нет и у Алексея', () => {
  const body = { month: '2025-11', groups: [], savings: null, norm: null, free: null, limits: { rsd: 0, eur: 0, rows: [] },
    money: { on: '2025-12-01', total: 900, months: null, month: null, year: null } };
  const v = budgetView(body);
  assert.ok(v.empty);
  const t = seen(screenOf(body));
  assert.match(t, /Бюджета нет/);
  assert.doesNotMatch(t, /Деньги на|Всего/);
});

test('решение 106: справка «Деньги на …» — что такое «Всего», «хватит на», пришло и ушло; переводить с ПР не зовёт', () => {
  const t = topicsFor({ family: false }).find((x) => x.id === 'plan');
  assert.equal(t.q, 'Что значит «Деньги на …»?');
  for (const w of [/Всего/, /хватит на/, /пришло/i, /ушло/, /перелив/, /поправк/]) assert.match(t.a, w);
  assert.doesNotMatch(`${t.a} ${t.do}`, /переведите|перевести себе|Хватает/);
  assert.doesNotMatch(t.do, /ПР|налог|доход/, '«Что делать» — без слов про ПР, налоги и доход');
  assert.doesNotMatch(t.a, / — /, 'без тире-связок (R1)');
  assert.equal(topicsFor({ family: true }).find((x) => x.id === 'plan'), undefined, 'Ангелине темы нет');
});

test('решение 106: стилей старой карточки нет — ни «есть / нужно», ни полосы «нужно из того, что есть», ни плашки', () => {
  const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /\.plan-(cols|verdict|fill|more|head)\b/);
  assert.doesNotMatch(css, /\.pill\b/);
  const src = readFileSync(new URL('../js/more.js', import.meta.url), 'utf8') + readFileSync(new URL('../js/budget.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /Перевести себе|Переводить с ПР|have_rsd|transfer_eur/);
});
