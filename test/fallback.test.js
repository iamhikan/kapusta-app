// Этап R1 (ревью ui2 28.11.2026, восстановление H9): fin ответил на /api/health ошибкой 503 — человек видел экран
// «Капуста ошиблась» во весь экран, хотя снимок «Здоровья» был. Теперь, если снимок есть, — снимок с плашкой «данные на
// …» и «Повторить»; плашка говорит, что случилось: Мак молчит или Капуста ошиблась. Отказ fin (4xx), устаревший вход и
// чужой аккаунт — по-прежнему экраном: снимок там не поможет. Решает onSnapshot (js/snapshot.js), app.js его зовёт.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { get } from '../js/api.js';
import { onSnapshot, snapView } from '../js/snapshot.js';

const BASE = 'https://mac.tail0.ts.net';
const H = { month: '2026-11', fresh: { last: '2026-11-28 15:19', now: '2026-11-28T21:28:00' } };

const errorOf = async (status, body) => (await get('/api/health', { base: BASE, initData: 'x', timeout: 20,
  fetch: async () => {
    if (status === 'down') throw new TypeError('Failed to fetch');
    return { status, ok: false, json: async () => body };
  } })).error;

test('503 со словами fin и молчание Мака — снимок, если он есть; отказ, вход и чужой — экраном', async () => {
  assert.equal(onSnapshot(await errorOf(503, { error: 'ledger не грузится' })), true, '503 fin: Капуста ошиблась');
  assert.equal(onSnapshot(await errorOf(500, { error: 'сбой' })), true);
  assert.equal(onSnapshot(await errorOf('down')), true, 'сеть');
  assert.equal(onSnapshot(await errorOf(502, null)), true, 'прокси без слов fin');
  assert.equal(onSnapshot(await errorOf(400, { error: 'месяц ещё не начался' })), false, 'отказ — его словами');
  assert.equal(onSnapshot(await errorOf(401, null)), false);
  assert.equal(onSnapshot(await errorOf(403, null)), false);
});

test('плашка над снимком говорит, что случилось: «Мак не ответил» или «Капуста ответила ошибкой» (что не загрузилось — в плашке), и когда снимок', () => {
  assert.deepEqual([snapView(H).banner, snapView(H).when], ['Свежие данные не загрузились: Мак не ответил.', 'Данные на 28 ноября, 21:28.']);
  assert.equal(snapView(H, 'down').banner, 'Свежие данные не загрузились: Мак не ответил.');
  assert.equal(snapView(H, 'fault').banner, 'Свежие данные «Здоровья» не загрузились: Мак ответил ошибкой. Нажмите «Повторить» через минуту.');
  assert.equal(snapView(H, 'fault').when, 'Данные на 28 ноября, 21:28.');
});
