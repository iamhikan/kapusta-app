// W3 (раунд 8): «Категории» при тексте 200 %, «По дням» с месяцем и меткой над планом, кнопка периода, справка о клавишах.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { all, one, seen } from './fakedom.js';
import { catsView, barsView } from '../js/cats.js';
import { daysView } from '../js/days.js';
import { moreScreen } from '../js/more.js';
import { kindButton } from '../js/periodbar.js';
import { periodOf } from '../js/period.js';
import { helpSheet, topicsFor, TOPIC_IDS } from '../js/help.js';
import { stepEntry } from '../js/keys.js';

const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const narrow = css.match(/@media \(max-width: 319px\) \{[\s\S]*?\n\}\n/g).join('\n');

test('W3-1: доля — «42 %» с неразрывным пробелом: знак процента не уходит на свою строку', () => {
  const v = catsView({ name: '', total: 1000, from: '2026-11-01', to: '2026-11-30', prev: null,
    cats: [{ key: 'a', name: 'продукты', rsd: 420, share: 0.42, prev: null }, { key: 'b', name: 'дом', rsd: 580, share: 0.58, prev: null }] });
  assert.equal(v.rows[0].share, '42 %');
  assert.equal(v.strip[0].pct, '42 %');
});

test('W3-1: при 195 px у «Категорий» шапки столбцов нет, строка — имя, потом сумма, доля и «к прошлому» (порядок как на экране)', () => {
  assert.match(narrow, /\.cat-row\.cat-head \{ display: none; \}/);
  assert.match(narrow, /\.cat-row > :nth-child\(2\) \{[^}]*grid-row: 2;/, 'сумма — вторая строка, до доли');
  assert.match(narrow, /\.cat-row > \.cat-share \{[^}]*grid-row: 2;[^}]*grid-column: 2;/);
  assert.match(narrow, /\.cat-row > \.cat-delta \{[^}]*grid-row: 3;[^}]*grid-column: 1 \/ -1;/);
  assert.match(narrow, /\.cat-row, \.cat-row\.no-cmp \{ grid-template-columns: auto auto minmax\(0, 1fr\);/);
  assert.match(css, /\.cat-share \{[^}]*white-space: nowrap;/);
});

test('W3-2: «По месяцам» — «по 29 ноября» словами; ось — «по 29 нояб.»', () => {
  const pts = [{ from: '2026-10-01', to: '2026-10-31', rsd: 100000, norm: 200000 },
    { from: '2026-11-01', to: '2026-11-30', rsd: 50000, norm: 200000, partial: true }];
  const v = barsView({ scope: 'all', points: pts }, '2026-11-29');
  assert.equal(v.legend, 'Контур — месяц ещё идёт, данные по 29 ноября.');
  assert.equal(v.bars[1].upto, 'по 29 нояб.');
  assert.doesNotMatch(JSON.stringify(v), /\d\d?\.\d\d/);
});

const NOV = { month: '2026-11', days: 30, scope: 'all', norm: 240000, points: [
  { date: '2026-11-01', rsd: 2000, scale: 2000, plan: 8000 },
  { date: '2026-11-02', rsd: 12000, scale: 12000, plan: 8200 },
  { date: '2026-11-03', rsd: 20000, scale: 20000, plan: 7600 }] };
const nav = { today: () => '2026-11-29', focus() {}, render() {}, get: async () => ({}), push() {} };

test('W3-2: «По дням» — общая шапка месяца со стрелками ‹ ›', () => {
  const s = moreScreen({ kind: 'days', month: '2026-11', mode: 'sum', scope: 'all', data: NOV }, nav);
  const arrows = all(s, 'arrow');
  assert.equal(arrows.length, 2);
  assert.match(arrows[0].getAttribute('aria-label'), /^Прошлый месяц/);
  assert.ok(arrows[1].attrs.disabled !== undefined, 'у текущего месяца вперёд нельзя');
  assert.ok(one(s, 'month'));
});

test('W3-2: стрелка «назад» на «По дням» грузит прошлый месяц; клавиша ← тоже', () => {
  let loaded = 0;
  const e = { kind: 'days', month: '2026-11', mode: 'sum', scope: 'all', data: NOV };
  const s = moreScreen(e, { ...nav, get: async () => { loaded += 1; return { data: NOV }; } });
  all(s, 'arrow')[0].handlers.click({});
  assert.equal(e.month, '2026-10');
  assert.equal(loaded, 1);
  const d = { today: () => '2026-11-29', loadMore: (t) => { loaded += 10; return t; } };
  assert.equal(stepEntry({ kind: 'days', month: '2026-11' }, -1, d), 'Октябрь 2026');
  assert.equal(loaded, 11);
});

test('W3-3: кнопка периода — ограниченная рамкой кнопка 44 px с «▾», не голое слово', () => {
  const e = { period: periodOf('month', '2026-11-29') };
  const b = kindButton(e, { focus() {}, render() {} });
  assert.match(seen(b), /Месяц/);
  assert.ok(one(b, 'icon') || all(b, '<svg').length);
  const rule = [...css.matchAll(/\.kind-btn \{[^}]*\}/g)].map((m) => m[0]).join(' ');
  assert.match(rule, /border: 1px solid/);
  assert.match(rule, /min-height: 44px/);
});

test('W3-4: в «к плану» над планом — метка в клетке (● выше, ●● вдвое выше), и она объяснена в легенде', () => {
  const v = daysView(NOV, 'plan');
  const by = (d) => v.cells.find((c) => c.d === d);
  assert.equal(by('1').mark, '');
  assert.equal(by('2').mark, '●');
  assert.equal(by('3').mark, '●●');
  const legend = Object.fromEntries(v.legend.map((l) => [l.text, l.mark]));
  assert.equal(legend['выше'], '●');
  assert.equal(legend['вдвое выше'], '●●');
  assert.match(by('3').aria, /вдвое выше плана/);
  assert.equal(daysView(NOV, 'sum').cells.find((c) => c.d === '3').mark, '');
  const s = moreScreen({ kind: 'days', month: '2026-11', mode: 'plan', scope: 'all', data: NOV }, nav);
  assert.equal(all(s, 'day-mark').length, 2 + 2, 'две клетки и две строки легенды');
  assert.ok(all(s, 'day-mark').every((m) => m.attrs['aria-hidden'] === 'true'));
});

test('W3-5: справка — группа «Быстрые клавиши и жесты», по записи на приём, у обоих зрителей, ищется', () => {
  for (const family of [false, true]) {
    const keys = topicsFor({ family }).filter((t) => t.group === 'keys');
    assert.ok(keys.length >= 6, `${family}: ${keys.length}`);
    for (const t of keys) assert.ok(t.q.endsWith('?') && t.do, t.id);
    const joined = keys.map((t) => `${t.q} ${t.a}`).join(' ');
    for (const k of ['←', '/', '?', 'Свайп', 'Закрепить']) assert.ok(joined.includes(k), k);
  }
  assert.ok(TOPIC_IDS.includes('keys-months'));
  const sheet = helpSheet({ family: false, topic: 'screen:ops', q: '', close() {}, query() {} });
  assert.equal(seen(one(sheet, 'help-sum')).length > 0, true);
  assert.ok(all(sheet, 'help-group').some((g) => g.getAttribute('data-help-group') === 'keys'));
  const found = helpSheet({ family: false, topic: null, q: 'свайп', close() {}, query() {} });
  assert.ok(all(found, 'help-item').some((i) => !i.hidden && i.getAttribute('data-help-item') === 'keys-swipe'));
});

test('W3-5: подсказка о клавишах под поиском справки — только на устройстве с мышью', () => {
  const sheet = helpSheet({ family: false, topic: null, q: '', close() {}, query() {} });
  const hint = one(sheet, 'help-keys-hint');
  assert.ok(hint);
  assert.match(seen(hint), /\/.*←/);
  assert.match(css, /\.help-keys-hint \{ display: none;/);
  assert.match(css, /@media \(hover: hover\) and \(pointer: fine\) \{[^}]*\.help-keys-hint \{ display: block;/);
});
