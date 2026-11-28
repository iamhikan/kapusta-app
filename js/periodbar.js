// T2 (раунд 4, находка 2): вид периода «Категорий» — одна кнопка в шапке («Месяц ▾»), а не отдельный ряд из пяти чипов над
// заголовком. Кнопка открывает лист «Период»: неделя, месяц, квартал, год, свой. «Свой период» — даты с их текущими
// значениями, словами под полями и «Отмена».
import { h, icon, tap, ICONS } from './dom.js';
import { KINDS, periodEnd, periodOf, rangeText } from './period.js';
import { DIALOG } from './screens.js';

const LABEL = Object.fromEntries(KINDS);
LABEL.custom = 'Свой период';
const SHEET_LABEL = [...KINDS.slice(0, 4), ['custom', 'Свой период']];

export function kindButton(entry, nav) {
  return h('button', { type: 'button', class: 'kind-btn', 'data-focus': 'period:kind', 'aria-haspopup': 'dialog',
    'aria-label': `Период: ${LABEL[entry.period.kind].toLowerCase()}. Сменить`, on: { click: () => {
      tap(); entry.sheet = 'kind'; nav.focus('sheet'); nav.render(); } } },
  LABEL[entry.period.kind], icon(ICONS.down, 14));
}

export function periodSheet(entry, nav, move) {
  const today = nav.today();
  const anchor = entry.period.from <= today && today <= entry.period.to ? today : periodEnd(entry.period, today);
  const close = () => { entry.sheet = false; entry.draft = null; nav.focus('period:kind'); nav.render(); };
  const cancel = h('button', { type: 'button', class: 'link', 'data-focus': 'sheet:cancel', on: { click: () => { tap(); close(); } } }, 'Отмена');
  const back = (...kids) => h('div', { class: 'sheet-back', on: { click: (e) => { if (e.target === e.currentTarget) close(); } } }, ...kids);
  if (entry.sheet === 'custom') {
    const d = entry.draft || (entry.draft = { from: entry.period.from, to: periodEnd(entry.period, today) });
    const text = () => {
      if (!d.from || !d.to) return '';
      const [a, b] = d.from <= d.to ? [d.from, d.to] : [d.to, d.from];
      const day = (x) => rangeText(x, x);
      return a === b ? day(a) : `${day(a)} — ${day(b)}`;
    };
    const say = h('p', { class: 'muted small sheet-dates', 'aria-live': 'polite' }, text());
    const field = (key, label) => h('label', { class: 'toggle' }, h('span', {}, label),
      h('input', { type: 'date', value: d[key], max: today, class: 'date', 'data-focus': `sheet:${key}`, on: { change: (e) => {
        d[key] = e.target.value; if ('kids' in say) say.kids = [text()]; else say.textContent = text(); } } }));
    return back(h('div', { class: 'sheet', ...DIALOG, 'aria-label': 'Свой период' },
      h('div', { class: 'row' }, h('h2', {}, 'Свой период'), cancel),
      field('from', 'С'), field('to', 'По'), say,
      h('button', { type: 'button', class: 'button', 'data-focus': 'sheet:show', on: { click: () => {
        if (!d.from || !d.to) return;
        const [from, to] = d.from <= d.to ? [d.from, d.to] : [d.to, d.from];
        entry.sheet = false;
        entry.draft = null;
        nav.focus('period:kind');
        move(periodOf('custom', from, to));
      } } }, 'Показать')));
  }
  const pick = (kind) => {
    tap();
    if (kind === 'custom') {
      entry.sheet = 'custom'; entry.draft = { from: entry.period.from, to: periodEnd(entry.period, today) };
      nav.focus('sheet'); return nav.render();
    }
    entry.sheet = false;
    nav.focus('period:kind');
    return move(periodOf(kind, anchor));
  };
  return back(h('div', { class: 'sheet', ...DIALOG, 'aria-label': 'Период' },
    h('div', { class: 'row' }, h('h2', {}, 'Период'), cancel),
    h('section', { class: 'card list' }, ...SHEET_LABEL.map(([kind, label]) => h('button', { type: 'button',
      class: `line op choice${entry.period.kind === kind ? ' on' : ''}`, 'aria-pressed': String(entry.period.kind === kind),
      'data-focus': `period:${kind}`, on: { click: () => pick(kind) } },
    h('span', { class: 'grow' }, label), kind === 'custom' ? icon(ICONS.right, 16) : null)))));
}
