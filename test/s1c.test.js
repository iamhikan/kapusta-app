// Этап S1 (третий круг ревью ui2, 28.11.2026, P3 язык): «Если не пройдёт, скажите Алексею» видел и сам Алексей, а
// причина сети звучала как «сеть: TypeError: Failed to fetch». Стало: просьба сказать Алексею — только Ангелине; Алексею —
// его шаг и техническая строка; кто смотрит, неизвестно (первое открытие) — шаг без адресата. Причина сети — словами
// человека, техническое — в скобках.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { one, seen } from './fakedom.js';
import { get, screen } from '../js/api.js';
import { problemScreen } from '../js/screens.js';
import { topicsFor } from '../js/help.js';
import { familyWords } from '../js/snapshot.js';

const flat = (s) => String(s).replace(/\s+/g, ' ').trim();
const text = (el) => flat(seen(el));

// ——— 6. Ошибки: «скажите Алексею» — только Ангелине; сеть — словами ———

test('S1: «скажите Алексею» — только Ангелине; Алексею — его шаг и техническая строка; вид неизвестен — без адресата', () => {
  const s = screen('fault', 'HTTP 503 · ledger не грузится');
  const detail = (family) => one(problemScreen(s, { retry() {}, close() {}, family }), 'detail');
  assert.equal(text(detail(familyWords('family'))), 'Если не пройдёт, скажите Алексею.');
  const mine = detail(familyWords('all'));
  assert.equal(text(one(mine, 'step')), 'Если не пройдёт, проверьте fin serve на Маке.');
  assert.equal(text(one(mine, 'tech')), 'HTTP 503 · ledger не грузится');
  assert.equal(text(detail(familyWords(null))), 'Если не пройдёт, попробуйте через несколько минут.');
  assert.doesNotMatch(text(detail(familyWords(null))), /Алексе|HTTP/);
  // справка при неизвестном виде — как Ангелине: темы о доходе не показываются
  assert.ok(!topicsFor({ family: familyWords(null) }).some((t) => t.id === 'income'));
});

test('S1: сеть — словами человека, техническое — в скобках: «запрос не дошёл до Мака (Failed to fetch)»', async () => {
  const o = { base: 'https://mac.tail0.ts.net', initData: 'x', timeout: 20 };
  const fail = async () => { throw new TypeError('Failed to fetch'); };
  assert.deepEqual(await get('/api/tx', { ...o, fetch: fail }),
    { error: 'down', detail: 'запрос не дошёл до Мака (Failed to fetch) · mac.tail0.ts.net' });
  const never = () => new Promise(() => {});
  assert.deepEqual(await get('/api/tx', { ...o, fetch: never }),
    { error: 'down', detail: 'Мак не ответил за 0.02 с · mac.tail0.ts.net' });
  const cut = async () => ({ status: 200, ok: true, json: async () => { throw new TypeError('network error'); } });
  assert.deepEqual(await get('/api/tx', { ...o, fetch: cut }),
    { error: 'down', detail: 'ответ Мака оборвался (network error) · mac.tail0.ts.net' });
});
