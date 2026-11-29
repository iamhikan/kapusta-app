// Этап W1 (находка 5, Ангелина): на экране лимита «осталось» не спорит с кончившейся нормой — одна фраза.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { one, seen } from './fakedom.js';
import { limitVerdict } from '../js/health.js';
import { words } from '../js/limitrow.js';

const flat = (s) => String(s).replace(/\s+/g, ' ').trim();

// ——— 5. Экран лимита: «осталось» не спорит с кончившейся нормой ———

test('W1-5: экран лимита — норма месяца кончилась: одна фраза, что осталось в лимите и что новая трата — уже сверх нормы', () => {
  const l = { spent: 43275, limit: 52886, state: 'ok' };
  const gone = limitVerdict(l, { normGone: true });
  const say = (parts) => flat(parts.map((p) => (typeof p === 'string' ? p : p.text)).join(''));
  // Y1 (критика раунда 10, P1): правда — первой и жирным, остаток лимита — справкой той же фразой
  assert.equal(say(gone.verdict),
    'Новая трата здесь уже идёт сверх нормы: норма месяца кончилась, в лимите осталось 9 611.');
  assert.equal(gone.means, '', 'второй фразы, которая спорит с первой, нет');
  // ответ на «можно ли ещё» — жирным, оговорка о норме — той же фразой, обычным начертанием: вывод не в три жирные строки
  const p = { kids: words(gone.verdict), classes: [] };
  assert.equal(flat(seen(one(p, 'verdict-soft'))), 'норма месяца кончилась, в лимите осталось 9 611.');
  const fine = limitVerdict(l, { normGone: false });
  assert.equal(flat(fine.verdict.join('')), 'Осталось 9 611 до конца месяца.');
  assert.equal(fine.means, '');
  assert.equal(flat(limitVerdict(l, { closed: true }).verdict.join('')), 'В пределах лимита.');
  const over = limitVerdict({ spent: 53342, limit: 5876, state: 'over' }, { normGone: true });
  assert.equal(flat(over.verdict[0].text), 'Сверх 47 466');
  assert.equal(over.means, '');
});
