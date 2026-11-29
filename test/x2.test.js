// X2 (раунд 9): Операции — статус, единая грамматика знаков, управление с клавиатуры.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { all, one, seen } from './fakedom.js';
import { newOps, opsScreen } from '../js/screens.js';
import { keyBack } from '../js/back.js';
import { stepEntry } from '../js/keys.js';

const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const nav = () => ({ today: () => '2026-11-26', accounts: () => [], balanceOf: () => null, queued: () => [], render() {}, focus() {}, push() {},
  recent: { list: ['лидл'], forget() {} }, get: async () => ({ data: {} }) });
const op = (rsd, kind = 'spend') => ({ ref: `r:${rsd}`, kind, where: 'Univerexport', cats: ['продукты'], amount: { number: rsd, currency: 'RSD' }, rsd, src: 'Freedom', flag: false });
const entryWith = (ops, extra = {}) => {
  const e = newOps('2026-11');
  e.f.q = 'univerexport';
  e.pages = [{ days: [{ date: '2026-11-10', sum: 0, ops }], count: ops.length, total: ops.reduce((s, o) => s + o.rsd, 0), next: null, ...extra }];
  return e;
};
const line = (e) => seen(one(opsScreen(e, nav()), 'found')).replace(/\u00a0/g, ' ');

test('X2-1 итог поиска: возврат — «+N» словами, не «−N»', () => {
  assert.equal(line(entryWith([op(-4500)])), '1 операция · возврат +4 500 RSD · в ноябре');
});
test('X2-1 итог поиска: смесь — потрачено и возврат раздельно', () => {
  const e = entryWith([op(1000), op(916), op(-4500)]);
  assert.equal(line(e), '3 операции · потрачено 1 916 · возврат +4 500 RSD · в ноябре');
});
test('X2-1 итог поиска: только траты — как было', () => {
  assert.equal(line(entryWith([op(100), op(50)])), '2 операции · 150 RSD · в ноябре');
});

test('X2-2 панель «Недавние» открывается только от поля поиска, не от всей шапки', () => {
  assert.doesNotMatch(css, /\.toolbar:focus-within\s+\.search-suggest/);
  assert.match(css, /\.toolbar:has\(\.search:focus-within\)\s+\.search-suggest/);
});
test('X2-2 при запросе панель скрыта', () => {
  const e = entryWith([op(100)]);
  assert.notEqual(one(opsScreen(e, nav()), 'search-suggest').attrs.hidden, undefined);
});

test('X2-3 «за всё время»: шапка без стрелок, «Только в ноябре» возвращает', () => {
  const e = entryWith([op(100)]);
  e.wide = true;
  const t = opsScreen(e, nav());
  assert.equal(all(t, '<button').filter((b) => b.attrs['data-focus'] === 'month:prev' || b.attrs['data-focus'] === 'month:next').length, 0);
  assert.match(seen(one(t, 'month')), /Все операции/);
  assert.match(seen(one(t, 'month')), /за всё время/);
  assert.ok(all(t, '<button').some((b) => /Только в ноябре/.test(seen(b))));
  assert.equal(stepEntry(e, -1, { today: () => '2026-11-26', nav: nav() }), null, 'клавиши ← → в широком поиске не листают');
});

test('X2-4 Escape и Alt+← уходят на экран назад, если нет листа и не в поле ввода', () => {
  const stack = [{ kind: 'ops' }, { kind: 'card' }];
  assert.equal(keyBack(stack, { key: 'Escape', target: { tagName: 'BODY' } }), true);
  assert.equal(keyBack(stack, { key: 'ArrowLeft', altKey: true, target: { tagName: 'BODY' } }), true);
  assert.equal(keyBack(stack, { key: 'ArrowLeft', target: { tagName: 'BODY' } }), false);
  assert.equal(keyBack(stack, { key: 'Escape', target: { tagName: 'INPUT' } }), false);
  assert.equal(keyBack([{ kind: 'ops' }], { key: 'Escape', target: { tagName: 'BODY' } }), false);
  assert.equal(keyBack([{ kind: 'ops', sheet: true }], { key: 'Escape', target: { tagName: 'BODY' } }), true, 'лист закрывается');
});

test('X2-5 «Только в ноябре»: фокус с зазором; на узком экране шапка компактна', () => {
  assert.match(css, /\.found-wide:focus-visible[^{]*\{[^}]*outline-offset:\s*[2-9]px/);
  assert.match(css, /@media \(max-width: 319px\)[\s\S]*\.toolbar/);
});
