// Этап W1 (находка 6, согласованность): даты в тексте — словами («29 ноября»), не «29.11».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { snapView } from '../js/snapshot.js';
import { NOV } from './w1fix.js';

// ——— 6. Даты — словами ———

test('W1-6: снимок — «данные на 29 ноября, 15:19», без «29.11»', () => {
  const v = snapView(NOV);
  assert.equal(v.when, 'Данные на 29 ноября, 00:42.');
  assert.equal(v.fresh, 'снимок из Telegram от 29 ноября, 00:42 · операций и категорий в снимке нет');
  const h = snapView({ ...NOV, fresh: { ...NOV.fresh, now: '2026-11-29T15:19:07' } });
  assert.equal(h.when, 'Данные на 29 ноября, 15:19.');
  for (const s of [v.when, v.fresh, v.banner]) assert.doesNotMatch(s, /\d\d?\.\d\d/);
});
