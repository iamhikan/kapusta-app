// «Остатки» (этап R1, ревью ui2 28.11.2026: минимализм 2 — на «Здоровье» список счетов занимал треть экрана). Экран
// внутри вкладки «Здоровье»: итог словами (что он складывает), группы по типу, строка счёта открывает его «Операции» за
// месяц (решения 38, 47, 48). Данные — «Здоровье» месяца: из памяти страницы или снимка (Мак молчит), иначе — загрузка
// /api/health (js/more.js). На «Здоровье» от него — одна строка «Остатки» с итогом (js/summary.js).
import { h, icon, tap, ICONS } from './dom.js';
import { view } from './health.js';
import { helpButton } from './help.js';
import { snapView } from './snapshot.js';
import { tile } from './tiles.js';
import { newOps, TITLE } from './screens.js';

// шапка — как у экранов этапа 7 (имя по центру), «?» — раздел справки «Остатки»
const head = (title, sub) => h('header', { class: 'month solo with-help' },
  h('div', { class: 'month-title' }, h('h1', TITLE, title), h('p', { class: 'muted small' }, sub)), helpButton('balances'));

export function balancesBody(entry, nav) {
  const data = entry.data;
  const v = view(data);
  const opsOf = (b) => {
    tap();
    const ops = newOps(data.month);
    ops.f.account = b.ops.account;
    nav.push(ops);
  };
  const row = (b) => h('button', { type: 'button', class: 'line op bal', 'data-focus': `bal:${b.ops.account}`,
    on: { click: () => opsOf(b) } },
  tile(b.tile), h('span', { class: 'grow' }, b.name),
  h('span', { class: 'bal-amounts' }, ...b.lines.map((l, i) => h('span', { class: i ? 'muted small' : 'num' }, l))),
  icon(ICONS.right, 16));
  const s = v.balSum;
  // снимок (Мак молчит): когда он сделан и что в нём есть — как внизу «Здоровья»
  const fresh = nav.snapped && nav.snapped(data.month) ? snapView(data).fresh : v.fresh;
  return [head(v.balTitle, v.title),
    s ? h('div', { class: 'bal-sum' }, h('p', { class: 'bal-sum-line' }, `${s.label} `, h('b', { class: 'nowrap' }, s.value)),
      h('p', { class: 'bal-sum-note muted small' }, s.note)) : null,
    ...v.groups.map((g) => h('div', { class: 'bal-group' }, g.title ? h('p', { class: 'group-label muted small' }, g.title) : null,
      h('section', { class: 'card list' }, ...g.rows.map(row)))),
    v.empty ? h('p', { class: 'note-text muted small' }, v.empty) : null,
    h('p', { class: 'fresh muted small' }, fresh)];
}
