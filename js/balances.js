// «Остатки» (этап R1, ревью ui2 28.11.2026: минимализм 2 — на «Здоровье» список счетов занимал треть экрана). Экран
// внутри вкладки «Здоровье»: итог словами (что он складывает), группы по типу, строка счёта открывает его «Операции» за
// месяц (решения 38, 47, 48). Данные — «Здоровье» месяца: из памяти страницы или снимка (Мак молчит), иначе — загрузка
// /api/health (js/more.js). На «Здоровье» от него — строка «Все остатки» без итога (js/summary.js).
import { h, icon, tap, ICONS } from './dom.js';
import { view } from './health.js';
import { monthNav } from './monthnav.js';
import { snapView } from './snapshot.js';
import { tile } from './tiles.js';
import { newOps } from './screens.js';

// шапка — как у экранов этапа 7 (имя по центру), «?» — раздел справки «Остатки»
const head = (title, sub) => monthNav({ title, sub, help: 'balances' });

// строка счёта: плитка, имя, суммы, шеврон; нажали — его «Операции» за месяц (решения 38, 48). Та же строка — в блоке
// «Наличные и карта» на «Здоровье» (js/summary.js)
export function balLine(b, month, nav) {
  const open = () => {
    tap();
    const ops = newOps(month);
    ops.f.account = b.ops.account;
    nav.push(ops);
  };
  // долги людей (Алексей 26.12.2026): под именем — люди с суммами, «Юля · 500 RSD»
  const people = (b.people || []).map((p) => h('span', { class: 'bal-person muted small' }, p));
  return h('button', { type: 'button', class: 'line op bal', 'data-focus': `bal:${b.key || b.ops.account}`, on: { click: open } },
    tile(b.tile), h('span', { class: 'grow' }, people.length ? h('span', { class: 'bal-name' }, b.name) : b.name, ...people),
    h('span', { class: 'bal-amounts' }, ...b.lines.map((l, i) => h('span', { class: i ? 'muted small' : 'num' }, l))),
    icon(ICONS.right, 16));
}

export function balancesBody(entry, nav) {
  const data = entry.data;
  const v = view(data);
  const row = (b) => balLine(b, data.month, nav);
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
