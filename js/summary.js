// «Здоровье» (DOM) под шапкой месяца: сводка месяца (с «Подробнее»), лимиты, наличные и карта, «Весь бюджет». Вид — view() из
// health.js. Редизайн U1 (28.11.2026, ревью p48a: последовательность 2, минимализм 2, помощь 2): каждый раздел начинается
// выводом словами, потом числа; перерасход — одной кодировкой («сверх N» и штриховка); термин со справкой — кнопка .term.
// Раньше экран собирал app.js — теперь здесь, чтобы тесты видели то, что видит человек.
import { h, icon, tap, ICONS } from './dom.js';
import { BOX, curve } from './chart.js';
import { glyphLegend, limitLegend, limitRow, limitsSummary, meter, words } from './limitrow.js';
import { newOps } from './screens.js';
import { captioned, order } from './pins.js';
import { newLimit } from './catscreen.js';
import { balLine } from './balances.js';
import { upper, pct } from './fmt.js';


// раскрыто ли (решение 14: кривая свёрнута у обоих — с S1 она под «Подробнее» сводки; «Показать все» и «Из чего
// резерв» — свёрнуты); живёт, пока открыта страница. pinHint — «Понятно» у подсказки о закреплении (без localStorage)
export const ui = { more: false, all: false, reserve: false, pinHint: false };

// сводка месяца: вывод одной фразой (одно число «насколько плохо») → что это значит, без чисел → потрачено крупно «из
// нормы N» → полоса с чертой плана на сегодня → «Подробнее» (S1, ревью ui2 P1: сверка, доход, темп и кривая спорили с
// выводом четырьмя числами). Месяц без курса (решение 81) — вывод «Нормы нет.», потрачено и причина. data — ответ
// «Здоровья» для кривой (без него — без кривой)
export function summary(v, data = null) {
  const at = !v.bar || v.bar.plan == null ? null : pct(v.bar.plan);
  return h('section', { class: 'card pad hero' },
    h('p', { class: 'verdict' }, ...words(v.verdict)),
    // R1: норма исчерпана — что это значит для оставшихся дней, второй фразой
    v.means ? h('p', { class: 'means' }, v.means) : null,
    h('div', { class: 'hero-num' },
      // решение 49: доля нормы — у «Потрачено»; норма — только в «из нормы N»
      h('span', { class: 'hero-label muted small' }, v.scale && v.scale.pct ? `${v.big.label} · ${v.scale.pct}` : v.big.label),
      h('div', { class: 'big' }, h('span', { class: `big-num${v.big.tone ? ` ${v.big.tone}` : ''}` }, v.big.value),
        // «из нормы 257 975 RSD» — переносом по словам, число и RSD — вместе (окно 195 px: было за краем)
        // W1 (критика 29.11, минимализм): в карточке вывода один термин — слово зоны; «норма» и «план на сегодня» —
        // в справке «?»
        h('span', { class: 'muted big-of' }, v.big.norm ? `из нормы ${v.big.norm} RSD` : 'RSD'))),
    // полоса месяца — как полоса лимита (этап V): до нормы — нейтральная заливка, за нормой — штриховка; зона — точкой
    v.bar ? h('div', { class: 'hero-bar', role: 'img', 'aria-label': v.scale.aria }, meter({ ...v.bar, thin: false }))
      : null,
    // план на сегодня — подписью у черты (решение 49), сдвинута на ту же долю своей ширины: не вылезает за край
    v.scale && v.scale.plan && at ? h('div', { class: 'plan-cap muted small' },
      h('span', { style: { left: at, transform: `translateX(-${at})` } }, `план на сегодня ${v.scale.plan}`))
      : null,
    v.why ? h('p', { class: 'muted small why-norm' }, v.why) : null,   // R-21: причина «нормы нет» и нормы ≤ 0
    more(v, data));
}

// S1: одно «Подробнее» в сводке — как перерасход лимитов сложился в итог, остаток резерва, доход (Алексею), темп месяца
// фразой и кривая (решение 14: кривая свёрнута — теперь внутри этого раскрытия, без второй кнопки). Раскрытое
// переживает перерисовку. Сказать нечего — null
function more(v, data) {
  const chartOn = v.curve.chart && data;
  if (!v.details.length && !v.pace.length && !chartOn) return null;
  const legend = (cls, word) => h('span', { class: 'legend-item' }, h('span', { class: `swatch ${cls}` }), word);
  return h('details', { class: 'sum-more month-more', open: ui.more, on: { toggle: (e) => { ui.more = !!e.target.open; } } },
    h('summary', { 'data-focus': 'month-more' }, h('span', {}, 'Подробнее'), icon(ICONS.down, 16)),
    ...v.details.map((parts) => h('p', {}, ...words(parts))),
    chartOn ? h('div', { class: 'curve-body' }, chart(curve(data)),
      h('div', { class: 'legend muted small' }, legend('spent', 'траты'), legend('plan', 'план'),
        data.closed ? null : legend('forecast', 'прогноз'))) : null,
    ...v.pace.map((line) => h('p', {}, line)));   // Q2: прогноз — под кривой, не между слагаемыми итога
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
    text({ x: c.normText.x, y: c.normText.y, 'text-anchor': c.normText.anchor, class: 'tick norm-label' }, c.normLabel),
    line({ x1: c.plan.from.x, y1: c.plan.from.y, x2: c.plan.to.x, y2: c.plan.to.y, class: 'plan' }),
    h('svg:polygon', { points: c.area, class: 'area' }),
    h('svg:polyline', { points: c.line, class: 'spent' }),
    c.forecast && line({ x1: c.end.x, y1: c.end.y, x2: c.forecast.x, y2: c.forecast.y, class: 'forecast' }),
    h('svg:circle', { cx: c.end.x, cy: c.end.y, r: 5, class: 'dot' }));
}

// строка -> её экран: лимит — экран лимита (T1, критика A3, P2: один экран и с «Здоровья», и из «Бюджета», и из
// «Категорий», js/catscreen.js); регулярная — её операции («В норме» вместо «Лимит»); резерв — операции резерва с
// подписью, чей перерасход он покрыл (решение 51)
export function openLimit(l, month, nav) {
  tap();
  const title = upper(l.name);
  const from = l.focus || `limit:${l.name}`;   // Q4: «Назад» и Escape возвращают фокус на эту строку, а не на body
  if (l.ops && l.ops.regular) return nav.push(newOps(month, { title, params: l.ops, limitWord: l.limitWord || null }), from);
  if (l.note) return nav.push(newOps(month, { title, params: l.ops, reserve: true }), from);
  return nav.push(newLimit(month, l.ops.limit, title), from);
}
const opsOf = (l, data, nav) => () => openLimit(l, data.month, nav);

// S1: подсказка, что лимит можно закрепить (этап F: закрепление есть на экране лимита, но его не находили). Видна, пока
// человек ничего не закрепил и не нажал «Понятно»; «Понятно» помнит это устройство (localStorage, как «Понятно» у
// значков R-4), без него — до закрытия страницы. Закреплять негде (нет CloudStorage — nav.pins нет) — подсказки нет
const HINT = 'kapusta.pinhint';
function hintSeen() {
  if (ui.pinHint) return true;
  try { return globalThis.localStorage ? globalThis.localStorage.getItem(HINT) === '1' : false; } catch { return false; }
}
function pinHint(nav) {
  if (!nav.pins || nav.pins.list.length || hintSeen()) return null;
  const ok = () => {
    tap();
    ui.pinHint = true;
    try { if (globalThis.localStorage) globalThis.localStorage.setItem(HINT, '1'); } catch { /* приватный режим */ }
    if (nav.focus) nav.focus('limits-more');   // кнопка уходит — фокус на «Показать все» под списком
    nav.render();
  };
  return h('div', { class: 'pin-hint' },
    h('p', { class: 'small muted' }, 'Нужный лимит можно поставить первым: откройте его и нажмите «Закрепить на „Здоровье“».'),
    h('button', { type: 'button', class: 'link', 'data-focus': 'pin-hint', on: { click: ok } }, 'Понятно'));
}

// «Лимиты» (T1, критика A3: минимализм 2, согласованность 2): заголовок, одна строка-вывод без чисел (S1), строки одним
// видом (limitRow) и в одном порядке (order: закреплённые, сверх лимита, по доле израсходованного). По умолчанию — первые
// пять лимитов (закреплённые и сверх лимита — всегда), остальные и регулярные сверх нормы — под «Показать все». Норма месяца кончилась —
// над первой строкой «осталось N» одна подпись: это не «можно потратить» (P1). Пояснение 🔁 📌 — одно, под списком
export const SHOWN = 5;
function limits(v, data, nav) {
  if (!v.limits.length) return [];
  const rows = order(v.limits, nav.pins ? nav.pins.list : []);
  const own = rows.filter((l) => !(l.ops && l.ops.regular));
  // P6 (ревью, статус): закреплённые и все лимиты сверх нормы видны всегда — иначе заголовок «5 лимитов сверх» над четырьмя
  // строками; до SHOWN строк дополняют лимиты в пределах нормы
  const must = (l) => l.pinned || !!l.over;
  const room = Math.max(0, SHOWN - own.filter(must).length);
  let free = room;
  const first = own.filter((l) => must(l) || free-- > 0);
  const shown = ui.all ? rows : first;
  // Y1 (рабочая память): из чего резерв — короткими строками, в строке одно число
  const more = (l) => h('details', { class: 'row-more', open: ui.reserve, on: { toggle: (e) => { ui.reserve = !!e.target.open; } } },
    h('summary', { 'data-focus': 'reserve-more' }, h('span', { class: 'grow' }, 'Из чего резерв'), icon(ICONS.down, 16)),
    ...l.detail.map((line) => h('p', { class: 'small muted' }, line)));
  // раскрыть — последней строкой под уже открытыми лимитами, там же и свернуть (Алексей 11.11.2026); под ним — что
  // раскроется. Y1 (критика раунда 10, P1: «Где ещё осталось» звал тратить, когда норма кончилась): пока норма не
  // кончилась и под кнопкой спрятаны «осталось N» — кнопка называет ответ, «Где ещё осталось»; иначе — «Все лимиты»
  const hidesLeft = !ui.all && !v.normGone && rows.some((l) => l.left && !first.includes(l));
  const label = ui.all ? 'Свернуть' : [h('span', { class: 'more-main' }, hidesLeft ? 'Где ещё осталось' : 'Все лимиты'), ' ',
    h('span', { class: 'more-sub small' }, hidesLeft ? `все ${v.moreSub}` : v.moreSub)];
  const toggle = rows.length > first.length
    ? h('button', { class: 'more', type: 'button', 'aria-expanded': String(ui.all), 'data-focus': 'limits-more',
      on: { click: () => { tap(); ui.all = !ui.all; nav.render(); } } },
    h('span', { class: 'grow' }, label), icon(ui.all ? ICONS.up : ICONS.down, 16))
    : null;
  const marks = v.marksNote && shown.some((l) => l.ops && l.ops.regular);
  return [
    // Y1: «Как идут лимиты» из «Бюджета» ведёт сюда — заголовок с ключом фокуса
    h('div', { class: 'section-head' }, h('h2', { 'data-focus': 'limits', tabindex: '-1' }, 'Лимиты')),
    limitsSummary(v.limitsHead),
    limitLegend(v.legend),
    glyphLegend(shown.map((l) => l.glyph || '')),
    h('section', { class: 'card list limits-list' },
      ...captioned(shown, { normGone: v.normGone, isLeft: (l) => !!l.left, leftLabel: v.leftLabel,
        // Y1 (иерархия): вывод месяца спокойный — строка сверх компактная (имя, «сверх N», тонкая тихая полоса)
        draw: (l) => [limitRow(l, { plan: data.closed ? null : v.plan, open: opsOf(l, data, nav), compact: v.calm && !!l.over }),
          l.detail && l.detail.length ? more(l) : null] }).flat(),
      toggle),
    marks ? h('p', { class: 'note-text muted small marks-note' }, v.marksNote) : null,
    pinHint(nav),
  ];
}

// строка-переход: имя, подпись под ним, шеврон; нажали — экран entry
function navRow(title, sub, entry, nav) {
  return h('button', { type: 'button', class: 'line op nav-row', 'data-focus': entry.kind,
    on: { click: () => { tap(); nav.push(entry); } } }, h('span', { class: 'grow' }, h('span', { class: 'nav-title' }, title),
    sub ? h('span', { class: 'nav-sub small muted' }, sub) : null), icon(ICONS.right, 16));
}

// «Все остатки» — экран со всеми счетами и итогом (на «Здоровье» итога нет, Алексей 29.11.2026)
const allBalances = (v, data, nav) => navRow(v.balRow.title, v.balRow.sub, { kind: 'balances', month: data.month }, nav);

// деньги месяца под лимитами (Алексей 29.11.2026, макет одобрен): нал Алексея, нал Ангелины, UniCredit — в динарах;
// строка открывает «Операции» счёта, как на экране «Остатки». Последняя строка — «Все остатки» (Алексей 07.12.2026:
// под «Бюджетом» она была оторвана от главных остатков). Ни одного из этих счетов — блока нет
function wallets(v, data, nav) {
  if (!v.wallets) return [];
  return [h('div', { class: 'section-head' }, h('h2', {}, v.wallets.title)),
    h('section', { class: 'card list wallets' }, ...v.wallets.rows.map((b) => balLine(b, data.month, nav)),
      allBalances(v, data, nav))];
}

// короткие строки под лимитами (R1): «Весь бюджет» — продолжение «Все лимиты» (этап 7), скрытые лимиты — своей строкой
// (решение 40). «Все остатки» — здесь, только когда блока «Наличные и карта» нет
function links(v, data, nav) {
  const rows = [v.limits.length ? navRow(v.budgetLabel, v.budgetSub, { kind: 'budget', month: data.month }, nav) : null,
    v.wallets ? null : allBalances(v, data, nav),
    v.hidden ? navRow(v.hidden.label, v.hidden.sub, { kind: 'hidden', month: data.month }, nav) : null].filter(Boolean);
  return rows.length ? h('section', { class: 'card list rows' }, ...rows) : null;
}

// всё «Здоровье» под шапкой месяца; nav — { push(entry), render() } из app.js. R1 (ревью ui2, минимализм 2): сводка,
// лимиты, «Наличные и карта», потом короткие строки; список остатков и итог — экран «Остатки» (js/balances.js). S1: «Темп месяца» — под
// «Подробнее» сводки. Месяц без нормы (решение 81) — без лимитов и без строки «Весь бюджет», как было
export function homeBody(v, data, nav) {
  return [summary(v, data), ...limits(v, data, nav), ...wallets(v, data, nav), links(v, data, nav)].filter(Boolean);
}
