// Раунд 12 (этап Q): фокус после экрана лимита, ссылки экрана лимита
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './fakedom.js';
import { openLimit } from '../js/summary.js';

test('Q4: экран лимита открыт строкой — «Назад» и Escape возвращают фокус на эту строку', () => {
  const pushed = [];
  const nav = { push: (entry, from) => pushed.push({ entry, from }) };
  openLimit({ name: 'Здоровье', ops: { limit: 'health' } }, '2026-11', nav);
  assert.equal(pushed[0].from, 'limit:Здоровье');
  openLimit({ name: 'Подписки', focus: 'regular:Подписки', ops: { regular: true } }, '2026-11', nav);
  assert.equal(pushed[1].from, 'regular:Подписки', 'у строки свой ключ — он и возвращается');
  openLimit({ name: 'Резерв', note: 'перерасход других лимитов', ops: { limit: 'reserve' } }, '2026-11', nav);
  assert.equal(pushed[2].from, 'limit:Резерв');
});
