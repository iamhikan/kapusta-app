// Этап W1 (находка 3, минимализм): в карточке вывода «Здоровья» и «Бюджета» — один термин, слово зоны.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { all, one, seen } from './fakedom.js';
import { view } from '../js/health.js';
import { summary } from '../js/summary.js';
import { moreScreen } from '../js/more.js';
import { BUDGET, CALM, NOV, OCT } from './w1fix.js';

const flat = (s) => String(s).replace(/\s+/g, ' ').trim();
const text = (el) => flat(seen(el));
const terms = (tree) => all(tree, 'term').map((t) => t.getAttribute('data-help'));
const budgetScreen = (health) => moreScreen({ kind: 'budget', month: '2026-11', data: BUDGET }, { health: () => health });

// ——— 3. В карточке вывода — один термин: слово зоны ———

test('W1-3: в сводке «Здоровья» один термин — слово зоны; «нормы», «план на сегодня», «в день» — простым текстом', () => {
  assert.deepEqual(terms(summary(view(NOV), NOV)), ['zone-savings']);
  assert.deepEqual(terms(summary(view(CALM), CALM)), ['zone-ok']);
  assert.deepEqual(terms(summary(view(OCT), OCT)), ['zone-income']);
  const card = summary(view(NOV), NOV);
  assert.equal(text(one(card, 'big-of')), 'из нормы 257 975 RSD');
  assert.equal(text(one(card, 'plan-cap')), 'план на сегодня 249 376');
  assert.match(text(summary(view(CALM))), /можно ~6 000 в день до конца месяца/);
});


// Y1: вывода месяца в «Бюджете» нет — его вывод — сама норма, один термин «Норма»
test('W1-3→Y1: в карточке вывода «Бюджета» один термин — «Норма», с «Здоровьем» и без', () => {
  const head = one(budgetScreen(NOV), 'budget-head');
  assert.deepEqual(terms(head), ['norm']);
  assert.equal(text(one(head, 'budget-parts')), 'Это лимиты 195 089 и резерв 62 886.');
  assert.deepEqual(terms(one(budgetScreen(null), 'budget-head')), ['norm'], '«Здоровья» ещё нет — так же');
});
