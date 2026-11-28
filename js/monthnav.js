// R2: одна шапка месяца или периода для всех экранов (Здоровье, Операции, Категории, Бюджет, экран лимита и дня):
// стрелки ‹ › с именами, заголовок h1 (ключ фокуса title), под ним подпись, над ним — имя вкладки (kicker), справа «?».
// Клавиши ← → и свайп по шапке (js/keys.js) находят её по классу .month; объявление нового месяца — живая зона #say.
import { h, icon, tap, ICONS } from './dom.js';
import { helpButton } from './help.js';

// ключи фокуса (js/a11y.js): заголовок открытого экрана принимает фокус скриптом; стрелка «вперёд» неактивна у
// текущего месяца — фокус на «назад»
export const TITLE = { 'data-focus': 'title', tabindex: '-1' };
export const stepKey = (dir) => (dir < 0 ? { 'data-focus': 'month:prev' } : { 'data-focus': 'month:next', 'data-focus-alt': 'month:prev' });

// title, sub — заголовок и подпись; kicker — имя вкладки над заголовком; word — «месяц» или «период»; canNext — есть ли
// куда листать вперёд; locked — снимок: листать нечего; help — раздел справки; step(dir) — шаг; plain — без h1 (у счёта
// h1 — его имя в карточке)
export function monthNav({ title, sub = '', kicker = '', word = 'месяц', canNext = true, locked = false, help = null, step, plain = false }) {
  const arrow = (dir, label, enabled, d) => h('button', { class: 'arrow', type: 'button', 'aria-label': label,
    disabled: !enabled || locked, ...stepKey(dir), on: { click: () => { tap(); step(dir); } } }, icon(d));
  return h('header', { class: 'month' },
    arrow(-1, `Прошлый ${word}`, true, ICONS.left),
    h('div', { class: 'month-title' }, kicker ? h('p', { class: 'month-kicker' }, kicker) : null,
      plain ? h('p', { class: 'month-h' }, title) : h('h1', TITLE, title),
      sub ? h('p', { class: 'muted small' }, sub) : null),
    arrow(1, `Следующий ${word}`, canNext, ICONS.right), help ? helpButton(help) : null);
}
