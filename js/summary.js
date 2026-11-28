// «Здоровье» (DOM) под шапкой месяца: сводка месяца, «Темп месяца», лимиты, «Весь бюджет», остатки. Вид — view() из
// health.js. Редизайн U1 (28.11.2026, ревью p48a: последовательность 2, минимализм 2, помощь 2): каждый раздел начинается
// выводом словами, потом числа; перерасход — одной кодировкой («сверх N» и штриховка); термин со справкой — кнопка .term.
// Раньше экран собирал app.js — теперь здесь, чтобы тесты видели то, что видит человек.
import { h, icon, tap, ICONS } from './dom.js';
import { BOX, curve } from './chart.js';
import { tile } from './tiles.js';
import { limitRow, limitsSummary, meter, term, words } from './limitrow.js';
import { newOps } from './screens.js';
import { arrange } from './pins.js';

const pct = (x) => `${(x * 100).toFixed(1)}%`;
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// раскрыто ли (решение 14: кривая свёрнута у обоих; «Показать все» и «Из чего резерв» — свёрнуты); живёт, пока открыта
// страница, как прежние curveOpen и allLimits в app.js
export const ui = { curve: false, all: false, reserve: false, sum: false };

// сводка месяца: вывод одной фразой → потрачено крупно «из нормы N» → полоса с чертой плана на сегодня → не больше двух
// фактов. Месяц без курса (решение 81) — вывод «Нормы нет.», потрачено и причина
export function summary(v) {
  const at = !v.bar || v.bar.plan == null ? null : pct(v.bar.plan);
  // этап V: подпись числа — не термин (справка о доходе и резерве — кнопкой «?» и в итоге над лимитами)
  const fact = (f) => h('div', { class: 'fact' },
    h('dt', { class: 'muted small' }, f.label),
    h('dd', { class: 'stat' }, f.over ? h('span', { class: 'over-word' }, f.value) : f.value));
  return h('section', { class: 'card pad hero' },
    h('p', { class: 'verdict' }, ...words(v.verdict)),
    h('div', { class: 'hero-num' },
      // решение 49: доля нормы — у «Потрачено»; норма — только в «из нормы N»
      h('span', { class: 'hero-label muted small' }, v.scale && v.scale.pct ? `${v.big.label} · ${v.scale.pct}` : v.big.label),
      h('div', { class: 'big' }, h('span', { class: 'big-num' }, v.big.value),
        // «из нормы 257 975 RSD» — переносом по словам, число и RSD — вместе (окно 195 px: было за краем)
        h('span', { class: 'muted big-of' }, ...(v.big.norm ? ['из ', term('нормы', 'norm'), ` ${v.big.norm}\u00a0RSD`] : ['RSD'])))),
    // полоса месяца — как полоса лимита (этап V): до нормы — нейтральная заливка, за нормой — штриховка; зона — точкой
    v.bar ? h('div', { class: 'hero-bar', role: 'img', 'aria-label': v.scale.aria }, meter({ ...v.bar, thin: false }))
      : null,
    // план на сегодня — подписью у черты (решение 49), сдвинута на ту же долю своей ширины: не вылезает за край
    v.scale && v.scale.plan && at ? h('div', { class: 'plan-cap muted small' },
      h('span', { style: { left: at, transform: `translateX(-${at})` } }, term('план на сегодня', 'plan-today'), ` ${v.scale.plan}`))
      : null,
    v.facts.length ? h('dl', { class: 'facts' }, ...v.facts.map(fact)) : null,
    v.why ? h('p', { class: 'muted small why-norm' }, v.why) : null);   // R-21: причина «нормы нет» и нормы ≤ 0
}

function chart(c) {
  const line = (a) => h('svg:line', a);
  const text = (a, t) => h('svg:text', a, t);
  const { left, right } = BOX;
  return h('svg:svg', { viewBox: `0 0 ${BOX.width} ${BOX.height}`, width: '100%', role: 'img', 'aria-label': c.aria,
    class: 'chart' },
    ...c.grid.map((g) => [line({ x1: left, x2: right, y1: g.y, y2: g.y, class: 'grid' }),
      text({ x: left - 6, y: g.y + 3.5, 'text-anchor': 'end', class: 'tick' }, g.label)]),
    ...c.days.map((d) => text({ x: d.x, y: BOX.height - 6, 'text-anchor': 'middle', class: 'tick' }, d.label)),
    line({ x1: left, x2: right, y1: c.normY, y2: c.normY, class: 'norm' }),
    text({ x: left + 4, y: c.normY - 5, class: 'tick' }, c.normLabel),
    line({ x1: c.plan.from.x, y1: c.plan.from.y, x2: c.plan.to.x, y2: c.plan.to.y, class: 'plan' }),
    h('svg:polygon', { points: c.area, class: 'area' }),
    h('svg:polyline', { points: c.line, class: 'spent' }),
    c.forecast && line({ x1: c.end.x, y1: c.end.y, x2: c.forecast.x, y2: c.forecast.y, class: 'forecast' }),
    h('svg:circle', { cx: c.end.x, cy: c.end.y, r: 5, class: 'dot' }));
}

// строка-переход одного вида на всём экране: имя, подпись под ним, шеврон (редизайн U1: «Темп месяца» был карточкой с
// заголовком 17 px, «Весь бюджет» — строкой 15 px без подписи)
// подпись — всегда тихая: сравнение с нормой сказано словами (этап V: было оранжевым и зелёным)
const navText = (title, sub) => h('span', { class: 'grow' }, h('span', { class: 'nav-title' }, title),
  sub ? h('span', { class: 'nav-sub small muted' }, sub) : null);

// «Темп месяца» (решение 14 — свёрнут): прогноз словами в подписи, кривая — по нажатию; кривой нет (снимок, решение
// 32) — строка без раскрытия
function pace(v, data, nav) {
  const label = navText('Темп месяца', v.curve.note.text);
  if (!v.curve.chart) return h('section', { class: 'card pace' }, h('div', { class: 'nav-row' }, label));
  const head = h('button', { type: 'button', class: 'nav-row', 'aria-expanded': String(ui.curve), 'data-focus': 'pace',
    on: { click: () => { tap(); ui.curve = !ui.curve; nav.render(); } } }, label, icon(ui.curve ? ICONS.up : ICONS.down, 18));
  if (!ui.curve) return h('section', { class: 'card pace' }, head);
  const legend = (cls, word) => h('span', { class: 'legend-item' }, h('span', { class: `swatch ${cls}` }), word);
  return h('section', { class: 'card pace' }, head, h('div', { class: 'curve-body' }, chart(curve(data)),
    h('div', { class: 'legend muted small' }, legend('spent', 'траты'), legend('plan', 'план'),
      data.closed ? null : legend('forecast', 'прогноз'))));
}

// строка лимита -> операции этих трат за месяц (решение 3); перебор регулярной — «В норме» вместо «Лимит»
const opsOf = (l, data, nav) => () => {
  tap();
  nav.push(newOps(data.month, { title: upper(l.name), params: l.ops, reserve: !!l.note, limitWord: l.limitWord || null }));
};

// «Лимиты»: заголовок, итог (вывод строкой, подробности свёрнуты), строки. У резерва под строкой — свёрнутое «Из чего
// резерв». Заголовок — не термин (этап V): справка — кнопкой «?» в шапке
function limits(v, data, nav) {
  if (!v.limits.length) return [];
  const pinned = arrange(v, nav.pins ? nav.pins.list : []);   // этап F: закреплённые — первыми, и в свёрнутом списке
  const shown = ui.all ? pinned.limits : pinned.top;
  const more = (l) => h('details', { class: 'row-more', open: ui.reserve, on: { toggle: (e) => { ui.reserve = !!e.target.open; } } },
    h('summary', { 'data-focus': 'reserve-more' }, h('span', { class: 'grow' }, 'Из чего резерв'), icon(ICONS.down, 16)),
    h('p', { class: 'small muted' }, l.detail));
  // раскрыть — последней строкой под уже открытыми лимитами, там же и свернуть (Алексей 11.11.2026)
  const toggle = pinned.limits.length > pinned.top.length
    ? h('button', { class: 'more', type: 'button', 'aria-expanded': String(ui.all), 'data-focus': 'limits-more',
      on: { click: () => { tap(); ui.all = !ui.all; nav.render(); } } },
    h('span', { class: 'grow' }, ui.all ? 'Свернуть' : v.moreLabel), icon(ui.all ? ICONS.up : ICONS.down, 16))
    : null;
  return [
    h('div', { class: 'section-head' }, h('h2', {}, 'Лимиты')),
    limitsSummary(v.overview, { open: ui.sum, toggle: (open) => { ui.sum = open; } }),
    h('section', { class: 'card list limits-list' }, ...shown.flatMap((l) => [
      limitRow(l, { plan: data.closed ? null : v.plan, open: opsOf(l, data, nav) }), l.detail ? more(l) : null]), toggle),
  ];
}

// «Весь бюджет» — продолжение «Все лимиты» (этап 7); скрытые лимиты — своей строкой (решение 40)
function links(v, data, nav) {
  const row = (title, sub, entry) => h('button', { type: 'button', class: 'line op nav-row', 'data-focus': entry.kind,
    on: { click: () => { tap(); nav.push(entry); } } }, navText(title, sub), icon(ICONS.right, 16));
  return h('section', { class: 'card list' }, row(v.budgetLabel, v.budgetSub, { kind: 'budget', month: data.month }),
    v.hidden ? row(v.hidden.label, v.hidden.sub, { kind: 'hidden', month: data.month }) : null);
}

// остатки (решения 38, 47, 48): итог — что он складывает; группы по типу, плитка, суммы в две строки; строка открывает
// «Операции» этого счёта за месяц «Здоровья»
function balances(v, data, nav) {
  const opsOfAccount = (b) => {
    tap();
    const entry = newOps(data.month);
    entry.f.account = b.ops.account;
    nav.push(entry);
  };
  const row = (b) => h('button', { type: 'button', class: 'line op bal', 'data-focus': `bal:${b.ops.account}`,
    on: { click: () => opsOfAccount(b) } },
  tile(b.tile), h('span', { class: 'grow' }, b.name),
  h('span', { class: 'bal-amounts' }, ...b.lines.map((l, i) => h('span', { class: i ? 'muted small' : 'num' }, l))),
  icon(ICONS.right, 16));
  const s = v.balSum;
  return [h('div', { class: 'section-head' }, h('h2', {}, v.balTitle)),
    s ? h('div', { class: 'bal-sum' }, h('p', { class: 'bal-sum-line' }, `${s.label} `, h('b', { class: 'nowrap' }, s.value)),
      h('p', { class: 'bal-sum-note muted small' }, s.note)) : null,
    ...v.groups.map((g) => h('div', { class: 'bal-group' }, g.title ? h('p', { class: 'group-label muted small' }, g.title) : null,
      h('section', { class: 'card list' }, ...g.rows.map(row)))),
    v.empty ? h('p', { class: 'note-text muted small' }, v.empty) : null];
}

// всё «Здоровье» под шапкой месяца; nav — { push(entry), render() } из app.js
export function homeBody(v, data, nav) {
  // месяц без нормы (решение 81) — без лимитов и без строки «Весь бюджет», как было
  return [summary(v), pace(v, data, nav), ...limits(v, data, nav), v.limits.length ? links(v, data, nav) : null,
    ...balances(v, data, nav)];
}
