// Этап W1 (находка 4, согласованность): имя строки лимита и строки «Бюджета» — с заглавной, как в «Категориях».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { all, heard, one, seen } from './fakedom.js';
import { view } from '../js/health.js';
import { limitRow } from '../js/limitrow.js';
import { moreScreen } from '../js/more.js';
import { BUDGET, NOV } from './w1fix.js';

const flat = (s) => String(s).replace(/\s+/g, ' ').trim();
const text = (el) => flat(seen(el));
const budgetScreen = (health) => moreScreen({ kind: 'budget', month: '2026-11', data: BUDGET, open: { 'group:Обязательные': true,
  'group:Регулярные по карте': true, 'group:ПР': true } }, { health: () => health });

// ——— 4. Имена строк — с заглавной везде ———

test('W1-4: строка лимита — имя с заглавной (как в «Категориях»), и для глаз, и для диктора; ключ фокуса — прежний', () => {
  const v = view(NOV);
  const food = v.limits.find((l) => l.key === 'продукты');
  const row = limitRow(food, { open() {} });
  assert.equal(seen(one(one(row, 'limit-name'), 'ellipsis')), 'Продукты');
  assert.match(flat(heard(one(row, 'sr'))), /^Продукты: 43 275 из 52 886/);
  assert.equal(row.getAttribute('data-focus'), 'limit:продукты');
  const multi = limitRow(v.limits.find((l) => l.key === 'дом и хозяйство'), { open() {} });
  assert.equal(seen(one(one(multi, 'limit-name'), 'ellipsis')), 'Дом и хозяйство');
  const reg = limitRow(v.limits.find((l) => l.key === 'regular:банк'), { open() {} });
  assert.equal(seen(one(one(reg, 'limit-name'), 'ellipsis')), 'Банк');
});

test('W1-4: строки «Бюджета» — имена с заглавной: лимиты, обязательные, регулярные, ПР', () => {
  const screen = budgetScreen(NOV);
  // строки с полосой (limitRow) — имя в .ellipsis; без полосы — первым словом строки .line
  const names = all(screen, 'ellipsis').map((e) => seen(e));
  for (const n of ['Продукты', 'Одежда']) assert.ok(names.includes(n), `${n}: ${names.join(', ')}`);
  const lines = all(screen, 'line').map((l) => text(l));
  for (const n of ['Жильё', 'Кредит РФ', 'Коммуналка', 'Обмен валюты', 'ПР бухгалтер']) {
    assert.ok(lines.some((l) => l.startsWith(n)), `${n}: ${lines.join(' | ')}`);
  }
  assert.ok(!names.concat(lines).some((s) => /^(продукты|одежда|жильё|кредит|коммуналка|обмен)/.test(s)), 'строчных имён нет');
});
