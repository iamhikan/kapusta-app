// R2: одна шапка месяца или периода для всех экранов (Здоровье, Операции, Категории, Бюджет, экран лимита и дня):
// стрелки ‹ › с именами, заголовок h1 (ключ фокуса title), под ним подпись, над ним — имя вкладки (kicker), справа «?».
// Клавиши ← → и свайп по шапке (js/keys.js) находят её по классу .month; объявление нового месяца — живая зона #say.
import { h, icon, tap, ICONS } from './dom.js';
import { helpButton } from './help.js';
import { shiftMonth } from './health.js';
import { monthTitle } from './ops.js';
import { periodOf, periodTitle, shiftPeriod } from './period.js';

// ключи фокуса (js/a11y.js): заголовок открытого экрана принимает фокус скриптом; стрелка «вперёд» неактивна у
// текущего месяца — фокус на «назад»
export const TITLE = { 'data-focus': 'title', tabindex: '-1' };
export const stepKey = (dir) => (dir < 0 ? { 'data-focus': 'month:prev' } : { 'data-focus': 'month:next', 'data-focus-alt': 'month:prev' });

// title — заголовок экрана (h1); period — подпись периода в блоке стрелок (нет — h1 сам стоит между стрелками);
// sub — подпись под ним; kicker — имя вкладки над заголовком; word — «месяц» или «период»; names — [прошлый, следующий]:
// их имена входят в имена стрелок («Прошлый месяц, Октябрь 2026»); canNext — есть ли куда листать вперёд; locked —
// снимок: листать нечего; help — раздел справки; step(dir) — шаг (нет — экран без периода, стрелок нет); home —
// { label, run }: «К текущему месяцу», когда показан не текущий; plain — вместо h1 обычная строка (у счёта h1 — его имя
// в карточке). S2 (критика ui2, управление): стрелки и название периода — один блок по центру под заголовком, не по
// краям шапки: левая стрелка у края стояла под «Назад» Telegram, и её нажимали вместо него
export function monthNav({ title, sub = '', kicker = '', word = 'месяц', canNext = true, locked = false, help = null, step = null,
  plain = false, period = '', names = [], home = null, kindBtn = null }) {
  // имя следующего месяца у неактивной стрелки не называем: его ещё нет
  const arrow = (dir, enabled, d) => h('button', { class: 'arrow', type: 'button',
    'aria-label': `${dir < 0 ? 'Прошлый' : 'Следующий'} ${word}${names[dir < 0 ? 0 : 1] && enabled ? `, ${names[dir < 0 ? 0 : 1]}` : ''}`,
    disabled: !enabled || locked, ...stepKey(dir), on: { click: () => { tap(); step(dir); } } }, icon(d));
  const lead = kicker ? null : period || !step ? 'name' : null;   // что стоит в первой строке рядом с «?»
  const name = plain ? h('p', { class: `month-h${lead ? ' month-top' : ''}` }, title)
    : h('h1', { ...TITLE, class: lead ? 'month-top' : undefined }, title);
  const unit = (mid) => (step ? h('div', { class: 'month-unit' }, arrow(-1, true, ICONS.left), mid, arrow(1, canNext, ICONS.right)) : mid);
  const goHome = home ? h('button', { type: 'button', class: 'link month-home', 'data-focus': 'month:home',
    on: { click: () => { tap(); home.run(); } } }, home.label) : null;
  // первая строка сетки: имя вкладки (или заголовок) по центру и «?» справа; остальное — на всю ширину под ней
  return h('header', { class: `month${help ? ' with-help' : ''}` },
    h('div', { class: 'month-title' }, kicker ? h('p', { class: 'month-kicker month-top' }, kicker, kindBtn ? ['\u00a0· ', kindBtn] : null) : null,
      period || !step ? name : unit(name),
      period ? unit(h('span', { class: 'month-label' }, period)) : null,
      sub ? h('p', { class: 'muted small' }, sub.replace(/ · /g, '\u00a0· ')) : null, goHome),
    help ? helpButton(help) : null);
}

// имена соседних месяцев и периодов — в имена стрелок; «к текущему» — только когда показан не текущий
export const monthNames = (month) => [monthTitle(shiftMonth(month, -1)), monthTitle(shiftMonth(month, 1))];
export const periodNames = (p) => [periodTitle(shiftPeriod(p, -1)), periodTitle(shiftPeriod(p, 1))];
export const monthHome = (month, today, run) => (month < today.slice(0, 7)
  ? { label: 'К текущему месяцу', run: () => run(today.slice(0, 7)) } : null);
export const periodHome = (p, today, run) => {
  // Z8: у экрана одного дня «текущего периода» нет — «К сегодня»
  if (p.kind === 'custom' && p.from === p.to) {
    return p.from === today ? null : { label: 'К сегодня', run: () => run(periodOf('custom', today)) };
  }
  const now = periodOf(p.kind === 'custom' ? 'month' : p.kind, today);
  return now.from === p.from && now.to === p.to ? null : { label: 'К текущему периоду', run: () => run(now) };
};
