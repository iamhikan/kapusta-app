// Экран «Здоровья» (DOM): шапка месяца, тело (js/summary.js), плашка снимка без Мака, скелет загрузки и нижние вкладки.
// Состояние (месяц, снимок, «Проверяю…») держит js/shell.js и передаёт сюда.
import { h, icon, ICONS } from './dom.js';
import { view } from './health.js';
import { homeBody } from './summary.js';
import { monthHead } from './screens.js';
import { snapView } from './snapshot.js';
import { monthHome, monthNames } from './monthnav.js';

// нижние вкладки: current — вкладка низа стека, click(kind) — нажатие (повторное нажатие решает shell)
export function tabs(current, click) {
  const tab = (kind, label, d) => h('button', { type: 'button', class: `tab${current === kind ? ' on' : ''}`,
    'data-focus': `tab:${kind}`, 'aria-current': current === kind ? 'page' : null, on: { click: () => click(kind) } }, icon(d, 24), label);
  return h('nav', { class: 'tabs', 'aria-label': 'Разделы' }, tab('health', 'Здоровье', ICONS.health),
    tab('ops', 'Операции', ICONS.list), tab('cats', 'Категории', ICONS.pie));
}

export function skeleton() {
  const bar = (w, ht) => h('span', { class: 'skel', style: { width: w, height: ht } });
  return h('div', { class: 'screen with-tabs', 'aria-busy': 'true', 'aria-label': 'Загрузка' },
    h('div', { class: 'month-skel' }, bar('150px', '22px'), bar('190px', '13px')),
    h('section', { class: 'card pad stack' }, bar('120px', '13px'), bar('190px', '38px'), bar('100%', '10px'),
      bar('70%', '13px')),
    h('section', { class: 'card', style: { height: '56px' } }),
    h('section', { class: 'card pad stack' }, ...[90, 120, 140, 80].map((w) => bar(`${w}px`, '13px'))));
}

function banner(s, { retrying, retry }) {
  // холст 6.1: Мак молчит — плашка над снимком: «Капуста не отвечает. Данные на …» и «Повторить»
  // диктор: «Капуста не отвечает…» — один раз, «Повторить» — «Проверяю…», потом снова итог
  return h('div', { class: 'offline', 'data-say': retrying ? 'Проверяю, отвечает ли Капуста' : `${s.banner} ${s.when}` },
    icon(['M12 9v4', 'M12 17h.01', 'M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z'], 20),
    h('span', { class: 'offline-text' }, h('b', {}, s.banner), ` ${s.when}`),
    h('button', { type: 'button', class: 'link', disabled: retrying, 'data-focus': 'retry',
      on: { click: retry } }, retrying ? 'Проверяю…' : 'Повторить'));
}

// М17: смена категории из очереди не прошла (fin отказал) — плашка словами fin над экраном, «Понятно» её убирает
function refusedNote(text, dismiss) {
  return h('div', { class: 'offline notice bad', 'data-say': text }, h('span', { class: 'offline-text' }, text),
    h('button', { type: 'button', class: 'link', 'data-focus': 'refused:ok', on: { click: dismiss } }, 'Понятно'));
}

// «Здоровье» под шапкой месяца — js/summary.js (редизайн U1): сводка, «Темп месяца», лимиты, «Весь бюджет», остатки.
// snapped — снимок из CloudStorage (why — почему: Мак молчит или Капуста ошиблась); step(dir) — стрелка месяца, open(m) —
// другой месяц, retry — «Повторить» на плашке снимка; refused — что из очереди смен fin отклонил, dismiss — «Понятно»
export function healthScreen(data, { snapped = false, why = 'down', retrying = false, month, nav, step, open, retry, refused = '', dismiss }) {
  const v = view(data);
  const s = snapped ? snapView(data, why) : null;
  return h('div', { class: 'screen with-tabs' }, refused ? refusedNote(refused, dismiss) : null, s ? banner(s, { retrying, retry }) : null,
    monthHead(v, { snapped, step, names: monthNames(month),
      home: monthHome(month, nav.today(), (m) => { nav.focus('title'); open(m); }) }),
    ...homeBody(v, data, nav), h('p', { class: 'fresh muted small' }, s ? s.fresh : v.fresh));
}
