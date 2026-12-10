// Этап R1 (ревью ui2 28.11.2026: минимализм 2, узнавание 3; «Бюджет» ≈ 2 860 px): у каждого лимита — и план, и сколько
// потрачено или осталось (сегодняшние траты раньше были только на «Здоровье»); второстепенное — свёрнуто: куда идёт
// доход, обязательные, регулярные и ПР («Деньги на …» с решения 106 — карточкой на виду, test/money.test.js). Доли дохода — нейтральными тонами: не цвет ссылки, не
// «сверх» и не «в норме». Числа — /api/budget и /api/health стенда 28.11 (копия ledger).
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { all, heard, one, seen } from './fakedom.js';
import { budgetView } from '../js/budget.js';
import { OVER_HINT } from '../js/health.js';
import { moreScreen } from '../js/more.js';

const flat = (s) => String(s).replace(/\s+/g, ' ').trim();
const text = (el) => flat(seen(el));
const eyes = (el) => (typeof el === 'string' ? el : !el ? '' : el.classes.includes('sr') ? '' : el.kids.map(eyes).join(' '));
const shown = (el) => flat(eyes(el));

const L = (key, spent, limit, state, extra = {}) =>
  ({ key, name: key, label: key, state, spent, limit, over: Math.max(0, spent - limit), ...extra });
const HEALTH = {
  month: '2026-11', date: '2026-11-28', day: 28, days: 30, closed: false, zone: { status: 'savings', word: 'тратим отложенное' },
  norm: 257975, spent: 258233, left: -257,
  limits: [L('красота', 53342, 5876, 'over'), L('резерв', 62886, 62886, 'fast', { eaten: 43324 }),
    L('продукты', 43275, 52886, 'ok'), L('одежда', 0, 15278, 'ok')],
  hidden: [{ key: 'образование', label: 'образование', spent: 5000, limit: 20000, hot: 90 }],
  regulars: [], envelopes: [], balances: [], empty: [], curve: [], fresh: { last: '2026-11-28 15:19', now: '2026-11-28T21:33' },
};
const BUDGET = {
  month: '2026-11', income: { rsd: 522980, set: '4 450 €' },
  groups: [{ name: 'Обязательные', rsd: 121290, avg_months: null, rows: [{ name: 'жильё', rsd: 76390, note: '(650 €)' }] },
    { name: 'Регулярные платежи', rsd: 47812, avg_months: null, rows: [{ name: 'связь', rsd: 4272, note: '(обычно за месяц)' }] },
    { name: 'ПР', rsd: 47941, avg_months: null, rows: [{ name: 'ПР бухгалтер', rsd: 14400, note: null }] }],
  savings: { rsd: 58762, set: '500 €' }, norm: 257975, free: 62886,
  limits: { rsd: 195089, eur: 1660, rows: [
    { name: 'продукты', rsd: 52886, set: '450 €', hot: null, off_norm: false },
    { name: 'красота', rsd: 5876, set: '50 €', hot: null, off_norm: false },
    { name: 'одежда', rsd: 15278, set: '130 €', hot: null, off_norm: false },
    { name: 'образование', rsd: 20000, set: '170 €', hot: 90, off_norm: false },
    { name: 'комиссии', rsd: 3000, set: null, hot: null, off_norm: true }] },
  money: { on: '2026-11-28', total: 15000, months: 3.1, month: { name: 'Ноябрь, 1–28', result: 120, income: 3000, out: 2880 },
    year: null },
};
const ANG = { month: '2026-11', groups: BUDGET.groups.slice(0, 2), savings: null, norm: null, free: null,
  limits: BUDGET.limits, norm_parts: { norm: 257975, limits: 195089, reserve: 62886 } };

// Y1 (критика раунда 10, минимализм: «Бюджет» повторял лимиты «Здоровья»): в «Бюджете» лимиты — по плану (имя, евро,
// динары месяца), свёрнуто; как идут — одной строкой на «Здоровье». Полос и «осталось N» здесь нет
test('Y1: лимиты в «Бюджете» — по плану: «Продукты 450 € · 52 886», скрытые и вне нормы — пометкой; полос нет', () => {
  const rows = budgetView(BUDGET, HEALTH).limits.rows;
  assert.deepEqual(rows.map((r) => [r.name, r.set, flat(r.sum), r.note]), [['Продукты', '450 €', '52 886', ''],
    ['Красота', '50 €', '5 876', ''], ['Одежда', '130 €', '15 278', ''], ['Образование', '170 €', '20 000', 'скрытый, виден от 90 %'],
    ['Комиссии', '', '3 000', 'вне нормы']]);
  assert.ok(rows.every((r) => r.gauge === undefined));
  const s = screenOf(BUDGET);
  const food = all(s, 'plan-limit')[0];
  assert.equal(shown(food), 'Продукты 450 € · 52 886');
  assert.equal(all(s, 'limit').length, 0);
  assert.equal(all(s, 'bar').filter((b) => b.classes.includes('thin')).length, 0, 'полос лимитов нет');
});

const screenOf = (data, health = HEALTH, entry = {}) => moreScreen({ kind: 'budget', month: '2026-11', data, ...entry },
  { health: () => health });

test('Y1: экран «Бюджета»: норма и из чего она, переход к лимитам, потом куда идёт доход; диктор слышит доли', () => {
  const s = screenOf(BUDGET);
  const heads = all(s, 'section-head').map(text);
  assert.deepEqual(heads, ['Куда идёт доход', 'Деньги на 28 ноября']);   // решение 106: «Деньги на …» — своим разделом
  const head = one(s, 'budget-head');
  assert.ok(all(head, 'nav-row').some((x) => /Как идут лимиты/.test(text(x))), 'переход — в карточке нормы');
  assert.match(flat(heard(one(s, 'alloc'))), /^Куда идёт доход: Норма — переменные траты 257 975, Обязательные 121 290/);
  assert.deepEqual(all(s, 'share-row').map(shown), ['Норма — переменные траты 257 975', 'Отложить 58 762 · 500 €']);
  assert.deepEqual(all(screenOf(ANG), 'section-head').map(text), ['Платежи']);
});

test('второстепенное — свёрнуто: лимиты по плану, группы; в заголовке свёрнутого — его вывод; «Деньги на …» — на виду', () => {
  const s = screenOf(BUDGET);
  const folds = all(s, 'fold');
  const said = (f) => flat(heard(one(f, '<summary')));
  assert.deepEqual(folds.map(said), ['Лимиты по плану 1 660 € в месяц', 'Обязательные 121 290', 'Регулярные платежи 47 812',
    'ПР 47 941']);
  for (const f of folds) assert.equal(f.getAttribute('open'), null, said(f));
  assert.match(text(one(s, 'money')), /Всего\s*15 000\s*€/, 'решение 106: «Деньги на …» — не раскрытием');
  // внутри — строки групп
  assert.ok(seen(folds[1]).includes('Жильё'));   // W1: имя строки — с заглавной
  // значок группы — только для глаз
  const glyph = all(one(folds[1], '<summary'), '<span').find((x) => x.kids.join('').includes('📌'));
  assert.equal(glyph.getAttribute('aria-hidden'), 'true');
  // раскрытое переживает перерисовку: состояние — в записи экрана
  const entry = { open: {} };
  const again = screenOf(BUDGET, HEALTH, entry);
  all(again, 'fold')[1].handlers.toggle({ target: { open: true } });
  assert.equal(all(screenOf(BUDGET, HEALTH, entry), 'fold')[1].getAttribute('open'), '');
  // Ангелине — без дохода и «Денег на …»
  const ang = screenOf(ANG);
  assert.deepEqual(all(ang, 'fold').map(said), ['Лимиты по плану 1 660 € в месяц', 'Обязательные 121 290', 'Регулярные платежи 47 812']);
  assert.doesNotMatch(text(ang), /Доход|ПР|Отложить/);
});

test('доли дохода — палитра p50a (29.11): акцент, коричневый, оранжевый, серый, зелёный; не токены состояния', () => {
  const v = budgetView(BUDGET, HEALTH);
  const colors = v.alloc.map((a) => a.color);
  assert.equal(new Set(colors).size, colors.length);
  for (const c of colors) {
    assert.match(c, /^var\(--split-\d\)$/, c);
  }
  const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  for (const n of [1, 2, 3, 4, 5]) {
    const m = new RegExp(`--split-${n}:\\s*([^;]+);`).exec(css);
    assert.ok(m, `--split-${n}`);
    assert.doesNotMatch(m[1], /over|good|warn|bad|link/, `--split-${n}: ${m[1]}`);
    assert.match(m[1], n === 1 ? /var\(--accent\)/ : /^#[0-9a-f]{6}$/i, `--split-${n}: ${m[1]}`);
  }
});

// T1 (критика A3, язык: «идёт только разница» — непонятно): одна фраза словами семьи, без «разницы»
test('регулярная выше обычного — пояснение словами семьи, без «только то, что сверх нормы» и без «разницы»', () => {
  assert.equal(OVER_HINT, 'Платёж 🔁 или 📌 больше обычного: в «Потрачено за месяц» идёт только то, на сколько он больше.');
  assert.doesNotMatch(OVER_HINT, /разниц/);
  assert.doesNotMatch(OVER_HINT, /только то, что сверх нормы/);
});
