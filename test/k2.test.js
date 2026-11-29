// Этап K2 (раунд 14, свежая критика 32/40). Числа — w1fix.js (стенд 29.11) и придуманные.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { all, one, seen } from './fakedom.js';
import { view } from '../js/health.js';
import { catsScreen, loadCats, newLimit } from '../js/catscreen.js';
import { createPins } from '../js/pins.js';
import { NOV } from './w1fix.js';

const flat = (s) => String(s).replace(/\s+/g, ' ').trim();
const text = (el) => flat(seen(el));
const nav = (extra = {}) => {
  const n = { pins: createPins(null), pushed: [], focused: [], push(e) { n.pushed.push(e); }, render() {},
    focus(k) { n.focused.push(k); }, today: () => '2026-11-29', health: () => NOV, savePeriod() {}, ...extra };
  return n;
};

// п. 3: экран лимита ничего не сравнивает с прошлым месяцем — подпись «к 1–29 октября» там лишняя
test('K2-3: экран лимита — под названием периода нет «к 1–29 октября»', async () => {
  const OWN = { from: '2026-11-01', to: '2026-11-30', end: '2026-11-29', scope: 'scale', cat: 'Expenses:Family:Food', total: 43275,
    prev: { from: '2026-10-01', to: '2026-10-29', total: 40000 }, name: 'продукты', limit: { name: 'продукты', own: true, limit: 52886, spent: 43275 },
    cats: [{ key: 'Expenses:Family:Food', name: 'продукты', rsd: 43275, share: 1, exact: true, prev: 40000 }], top: [] };
  const n = nav({ get: async () => ({ data: OWN }) });
  const e = newLimit('2026-11', 'продукты', 'Продукты');
  await loadCats(e, n);
  assert.doesNotMatch(text(catsScreen(e, n)), /к 1–29 октября/);
  assert.match(text(catsScreen(e, n)), /1–29 ноября/);
});

// п. 4: вкладка «Категории» — «В лимитах» (как «Здоровье»); ссылка из бота — «Все траты» (как в чате)
test('K2-4: вкладка открывается «В лимитах», ссылка из бота — «Все траты»', async () => {
  const { newCatsTab } = await import('../js/catscreen.js');
  const { startAt } = await import('../js/start.js');
  const { periodOf } = await import('../js/period.js');
  assert.equal(newCatsTab(periodOf('month', '2026-11-01')).scope, 'scale');
  const link = startAt('?screen=cats&month=2026-11', '2026-11-29').stack[0];
  assert.equal(link.scope, 'all');
  const n = nav({ get: async () => ({}) });
  const tab = newCatsTab(periodOf('month', '2026-11-01'));
  const seg = all(catsScreen(tab, n), 'seg').find((b) => b.classes.includes('on'));
  assert.equal(text(seg), 'В лимитах');
});

// п. 6: «Сверх дохода» и тут же «хватает» — одна связная фраза; у Ангелины (дохода нет) — за норму
test('K2-6: Бюджет сверх дохода — одна фраза про долг месяца и то, что его покрыло; без дохода — «за норму»', async () => {
  const { budgetView } = await import('../js/budget.js');
  const { OCT } = await import('./w1fix.js');
  const B = { month: '2026-10', income: null, savings: null, norm: 212435, free: 17386, groups: [], limits: { rsd: 0, eur: 0, rows: [] },
    plan: { have_rsd: 3274974, have: { RSD: 1367878 }, need: 380867, parts: [], transfer: 0, spare: 2894107, transfer_eur: null, salary: 0 } };
  const alek = budgetView({ ...B, income: { rsd: 522871, set: '' } }, OCT).plan.verdict.text;
  assert.equal(flat(alek), 'Траты вышли за доход месяца на 324 834 — их покрыли деньги на картах и наличные: осталось 2 894 107 RSD.');
  const { available, ...noIncome } = OCT;
  const her = budgetView(B, noIncome).plan.verdict.text;
  assert.equal(flat(her), 'Траты вышли за норму месяца на 383 584 — их покрыли деньги на картах и наличные: осталось 2 894 107 RSD.');
});

// п. 7: сверх на 258 при норме 257 975 и сверх на сотни тысяч — не одна и та же оранжевая точка
test('K2-7: точка зоны — тихая при сверх меньше 1 % нормы, оранжевая при заметном; октябрь — красная', async () => {
  const { summary } = await import('../js/summary.js');
  const { BIG, OCT } = await import('./w1fix.js');
  const dot = (h) => one(summary(view(h)), 'zone-dot').classes;
  assert.ok(dot(NOV).includes('soft') && !dot(NOV).includes('warn'));
  assert.ok(dot(BIG).includes('warn') && !dot(BIG).includes('soft'));
  assert.ok(dot(OCT).includes('bad'));
});
