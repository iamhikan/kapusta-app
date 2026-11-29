// Экраны этапа 7 (DOM) внутри трёх вкладок (решение 13): «История цены» (из позиции чека и «По товарам»), «По товарам»
// (подкатегории продуктов), «Бюджет» (под лимитами «Здоровья»), «По дням» (под столбцами «Категорий»), «Скрытые лимиты»
// (решение 40). Данные — только из /api/price, /api/basket, /api/budget, /api/days и «Здоровья» в памяти.
import { h, icon, tap, ICONS } from './dom.js';
import { basketView, PRICE_BOX, pricePath, priceView } from './shop.js';
import { healthPath } from './api.js';
import { budgetView } from './budget.js';
import { daysView } from './days.js';
import { failBody, newOps, TITLE } from './screens.js';
import { newLimit } from './catscreen.js';
import { captioned, order } from './pins.js';
import { monthHome, monthNames, monthNav } from './monthnav.js';
import { shiftMonth } from './health.js';
import { dayLabel, monthTitle } from './ops.js';
import { GLYPH_WORDS, glyphLegend, limitRow, limitsSummary, rowName, term, words } from './limitrow.js';
import { balancesBody } from './balances.js';

const PATHS = {
  price: (e) => pricePath(e.q),
  basket: (e) => `/api/basket?month=${e.month}&cat=food`,   // из «Продуктов» — только продукты (решение 57)
  budget: (e) => `/api/budget?month=${e.month}`,
  days: (e) => `/api/days?${new URLSearchParams({ month: e.month, scope: e.scope || 'all' })}`,
  balances: (e) => healthPath(e.month),   // R1: «Остатки» — «Здоровье» месяца (js/balances.js)
};

export const isMore = (kind) => kind in PATHS || kind === 'hidden';

export async function loadMore(entry, nav) {
  if (entry.kind === 'hidden') return nav.render();
  // R1: «Остатки» — из «Здоровья» в памяти (и снимка, когда Мак молчит) без запроса; нет — грузим и кладём в память
  const known = entry.kind === 'balances' && nav.health ? nav.health(entry.month) : null;
  if (known) { entry.data = known; entry.error = null; return nav.render(); }
  const mine = (entry.seq = (entry.seq || 0) + 1);
  entry.data = null;
  entry.error = null;
  nav.render();
  const r = await nav.get(PATHS[entry.kind](entry));
  if (mine !== entry.seq) return;
  if (r.error === 'stale' || r.error === 'stranger') return nav.problem(r.error);
  if (r.error) [entry.error, entry.fail] = [r.detail || r.error, r.error];
  else entry.data = r.data;
  // «Бюджет» месяца — в память страницы: сумма регулярной в норме для шапки её операций (E10); «Здоровье» для
  // «Остатков» — шапке «Операций» счёта
  if ((entry.kind === 'budget' || entry.kind === 'balances') && r.data && nav.keep) nav.keep(entry.kind === 'budget' ? 'budget' : 'health', r.data);
  // позиции нет (или чек к секрету — зритель Ангелина): 404 цены; другой отказ — словами fin (М2: было — регэксп по «HTTP 404»)
  entry.missing = entry.kind === 'price' && r.error === 'refused' && r.status === 404;
  nav.render();
  // какие строки «Бюджета» нажимаются, решает «Здоровье» месяца (envelopes, E13). Его нет в памяти: кнопка «Открыть в
  // Капусте» открыла «Бюджет» раньше, чем пришло «Здоровье», или смена категории сбросила память, — догружаем
  if (entry.kind !== 'budget' || !r.data || !nav.health || !nav.keep || nav.health(r.data.month)) return;
  const hr = await nav.get(healthPath(r.data.month));
  if (mine !== entry.seq || !hr.data || hr.data.month !== r.data.month) return;
  nav.keep('health', hr.data);
  nav.render();
}

const open = (nav, entry) => { tap(); nav.push(entry); };
// S2: одна шапка на всех экранах (js/monthnav.js): без периода — только заголовок и «?» своего раздела справки
const head = (title, sub, help = 'ops') => monthNav({ title, sub, help });
// R2: «Бюджет» — та же шапка месяца, что на других экранах (стрелки, ключи ← →, свайп); sub — подпись данных, если они есть
// S2: заголовок — «Бюджет», месяц — в блоке стрелок (v.title «Бюджет · Ноябрь 2026» остаётся для диктора и тестов вида)
// W3: «По дням» — та же шапка (стрелки ‹ ›, ← →, свайп), заголовок «Траты по дням»
const budgetHead = (entry, nav, title, sub) => monthNav({ title: entry.kind === 'days' ? 'Траты по дням' : 'Бюджет', period: monthTitle(entry.month), sub,
  word: 'месяц', help: entry.kind === 'days' ? 'cats' : 'budget',
  names: monthNames(entry.month), home: monthHome(entry.month, nav.today ? nav.today() : '0000-00-00', (m) => { entry.month = m; nav.focus('title'); loadMore(entry, nav); }),
  canNext: entry.month < (nav.today ? nav.today() : '9999-12').slice(0, 7),
  step: (dir) => { entry.month = shiftMonth(entry.month, dir); loadMore(entry, nav); } });
const busy = () => h('div', { class: 'stack', 'aria-busy': 'true', 'aria-label': 'Загрузка' },
  h('section', { class: 'card', style: { height: '200px' } }), h('section', { class: 'card', style: { height: '160px' } }));

function priceChart(c) {
  const B = PRICE_BOX;
  return h('svg:svg', { viewBox: `0 0 ${B.width} ${B.height}`, width: '100%', role: 'img', 'aria-label': c.aria, class: 'chart' },
    ...c.grid.map((g) => [h('svg:line', { x1: B.left, x2: B.right, y1: g.y, y2: g.y, class: 'grid' }),
      h('svg:text', { x: B.left - 6, y: g.y + 3.5, 'text-anchor': 'end', class: 'tick' }, g.label)]),
    c.points.length > 1 ? h('svg:polyline', { points: c.line, class: 'price-line' }) : null,
    ...c.points.map((p) => h('svg:circle', { cx: p.x, cy: p.y, r: 4, class: 'price-dot' })),
    h('svg:text', { x: B.left, y: B.height - 4, class: 'tick' }, c.from),
    h('svg:text', { x: B.right, y: B.height - 4, 'text-anchor': 'end', class: 'tick' }, c.to));
}

function priceBody(entry, nav) {
  const v = priceView(entry.data, nav.today());
  const store = (s) => {
    const kids = [h('span', { class: 'grow' }, h('span', {}, s.store, s.mine ? h('span', { class: 'mark' }, 'этот') : null),
      h('span', { class: 'muted small ellipsis' }, s.sub)),
    h('span', { class: 'op-amount' }, h('span', {}, s.price), s.per ? h('span', { class: 'muted small' }, s.per) : null)];
    return s.open ? h('button', { type: 'button', class: 'line op', 'data-focus': `store:${s.store}`,
      on: { click: () => open(nav, { kind: 'price', q: s.open }) } }, ...kids, icon(ICONS.right, 16))
      : h('div', { class: 'line' }, ...kids);
  };
  return [head(v.title, v.sub),
    // одна покупка, ни графика, ни магазинов: карточка плотнее (S2), экран не выглядит пустым
    v.big ? h('section', { class: `card pad ${v.chart || v.stores.length ? 'stack' : 'stack-s'}` },
      h('div', { class: 'big' }, h('span', { class: 'big-num' }, v.big.value),
        h('span', { class: 'muted' }, v.big.unit || 'RSD')),
      h('div', { class: `small ${v.big.tone || 'muted'}` }, v.big.meta),
      v.chart ? priceChart(v.chart) : null) : null,
    v.stores.length ? [h('div', { class: 'section-head' }, h('h2', {}, v.storesTitle)),
      h('section', { class: 'card list' }, ...v.stores.map(store)),
      h('p', { class: 'note-text muted small' }, [v.cheapest, 'Цена за кг или л — по весу или упаковке в названии.']
        .filter(Boolean).join(' '))] : null];
}

function basketBody(entry, nav) {
  const v = basketView(entry.data);
  if (v.empty) return [head(v.title, v.sub), h('div', { class: 'empty' }, h('h2', {}, v.empty))];
  return [head(v.title, v.sub),
    h('div', { class: 'chips wrap' }, ...v.shares.map((s) => h('span', { class: 'chip-static' }, s))),
    h('div', { class: 'section-head' }, h('h2', {}, 'Больше всего')),
    h('section', { class: 'card list' }, ...v.rows.map((r) => h('button', { type: 'button', class: 'line op',
      'data-focus': `goods:${r.name}`, on: { click: () => open(nav, { kind: 'price', q: r.open }) } },
    h('span', { class: 'grow' }, h('span', { class: 'ellipsis' }, r.name), r.qty ? h('span', { class: 'muted small' }, r.qty) : null),
    h('span', { class: 'nowrap' }, r.sum), icon(ICONS.right, 16)))),
    v.note ? h('p', { class: 'note-text muted small' }, v.note) : null];
}

function budgetBody(entry, nav) {
  const v = budgetView(entry.data, nav.health ? nav.health(entry.month) : null);
  if (v.empty) {   // месяц без курса (решение 81): ни долей дохода, ни «Денег на месяц», ни лимитов
    return [budgetHead(entry, nav, v.title, v.sub), h('div', { class: 'empty' }, h('h2', {}, v.empty.title), h('p', { class: 'muted small' }, v.empty.text))];
  }
  const row = (name, sum, note, cls = '') => h('div', { class: `line ${cls}` },
    h('span', { class: 'grow' }, h('span', {}, name), note ? h('span', { class: 'muted small' }, note) : null),
    h('span', { class: 'nowrap' }, sum));
  // E10: регулярная (и коммуналка) — её операции за месяц, в шапке — потрачено против суммы в норме (решение 95)
  const openRegular = (r) => open(nav, newOps(entry.month, { title: r.name.charAt(0).toUpperCase() + r.name.slice(1),
    params: { regular: r.regular }, limitWord: 'В норме' }));
  const regular = (r) => h('button', { type: 'button', class: 'line op', 'data-focus': `regular:${r.name}`,
    on: { click: () => openRegular(r) } },
  h('span', { class: 'grow' }, h('span', {}, rowName(r.name)), r.note ? h('span', { class: 'muted small' }, r.note) : null),
  h('span', { class: r.tone ? `nowrap ${r.tone}` : 'nowrap' }, r.sum), icon(ICONS.right, 16));   // выигрыш — зелёным
  // R-11 (решение 98, ответ 5): строка с полосой «потрачено / в норме» — как лимит на «Здоровье»
  const gauged = (r) => limitRow(r.gauge, { open: () => openRegular(r) });
  // R-12: жильё и кредит РФ — «✓ оплачено 11 ноября · по договору 650 €» («ждёт оплаты»), разница — строкой ниже
  const deal = (r) => h('button', { type: 'button', class: 'line op', 'data-focus': `regular:${r.name}`,
    on: { click: () => openRegular(r) } },
  h('span', { class: 'grow' }, h('span', {}, rowName(r.name)),
    h('span', { class: 'small' }, h('span', { class: r.deal.paid ? 'good' : 'muted' }, r.deal.status),
      h('span', { class: 'muted' }, ` · ${r.deal.terms}`)),
    r.deal.rate ? h('span', { class: 'muted small' }, r.deal.rate) : null),
  h('span', { class: 'nowrap' }, r.sum), icon(ICONS.right, 16));
  const pct = (x) => `${(x * 100).toFixed(1)}%`;
  // R1 (ревью ui2: минимализм 2, «Бюджет» ≈ 2 860 px): второстепенное — свёрнуто, в заголовке свёрнутого — его вывод
  // (сумма, «хватает»). Раскрытое переживает перерисовку: «Здоровье» месяца догружается — экран рисуется ещё раз
  const opened = entry.open || (entry.open = {});
  const fold = (key, summary, ...body) => h('details', { class: 'fold', open: !!opened[key],
    on: { toggle: (e) => { opened[key] = !!e.target.open; } } },
  h('summary', { class: `fold-head${key === 'income' ? ' income-row' : ''}`, 'data-focus': `fold:${key}` }, ...summary,
    icon(ICONS.down, 16)), h('div', { class: 'fold-body' }, ...body));
  // куда идёт доход (только Алексею, решение 11): доход — в заголовке, полоса долей и подписи — раскрытием
  // этап V: подпись числа — не термин (справка о доходе — кнопкой «?»)
  const income = v.income ? fold('income', [h('span', { class: 'grow' }, v.income.label),
    h('span', { class: 'nowrap' }, h('b', {}, v.income.value), v.income.set ? h('span', { class: 'muted small nowrap' }, ` · ${v.income.set}`) : null)],
  h('div', { class: 'alloc', role: 'img', 'aria-label': v.alloc.map((a) => `${a.name} ${a.sum}`).join(', ') },
    ...v.alloc.map((a) => h('span', { style: { width: pct(a.share), background: a.color } }))),
  h('div', { class: 'list' }, ...v.alloc.map((a) => h('div', { class: 'line flush' },
    h('span', { class: 'legend-item' }, h('span', { class: 'swatch-box', style: { background: a.color } }), a.name),
    h('span', { class: 'nowrap' }, a.sum))))) : null;
  // редизайн U1: первой карточкой — норма на переменные траты и из чего она; у Алексея под ним — доход. S1: над нормой —
  // вывод месяца (слово зоны и что с лимитами); его нет — вывод — сама норма
  const top = v.norm ? h('section', { class: 'card pad stack budget-head' },
    v.verdict ? h('p', { class: 'verdict' }, ...words(v.verdict)) : null,
    v.means ? h('p', { class: 'means' }, v.means) : null,
    // тире — в конце строки, не в начале следующей (неразрывный пробел перед ним)
    // W1 (критика 29.11): в карточке один термин — слово зоны; вывода нет — «Норма» (она и есть вывод)
    h('p', { class: v.verdict ? 'budget-norm' : 'verdict' }, v.verdict ? 'Норма' : term('Норма', 'norm'), ' на переменные траты\u00a0— ',
      h('span', { class: 'nowrap' }, `${v.norm.sum} RSD`)),
    v.norm.parts ? h('p', { class: 'budget-parts small' }, ...words(v.norm.parts)) : null,
    income ? [h('div', { class: 'sep' }), income] : null)
    : income ? h('section', { class: 'card pad stack budget-head' }, income) : null;
  // R1 (узнавание): у лимита — план и сколько потрачено или осталось, полосой, как на «Здоровье»; трат не знаем — сумма
  // T1 (критика A3, P2): лимит — тот же экран, что с «Здоровья» (js/catscreen.js, newLimit); строки — в том же порядке
  const openLimit = (r) => open(nav, newLimit(entry.month, r.key, r.name.charAt(0).toUpperCase() + r.name.slice(1)));
  const limit = (r) => (r.gauge ? limitRow({ ...r.gauge, pinned: !!r.pinned }, { plan: v.limits.plan, open: () => openLimit(r) })
    : h('button', { type: 'button', class: 'line op', 'data-focus': `limit:${r.name}`, on: { click: () => openLimit(r) } },
      h('span', { class: 'grow' }, h('span', {}, rowName(r.name)), r.note ? h('span', { class: 'muted small' }, r.note) : null),
      h('span', { class: 'nowrap' }, r.sum), icon(ICONS.right, 16)));
  // значок группы (📌, 🔁) — как метка в «Операциях», диктору не читается
  const group = (g) => fold(`group:${g.name}`, [h('span', { class: 'grow' },
    h('span', {}, g.glyph ? h('span', { 'aria-hidden': 'true', title: `${GLYPH_WORDS[g.glyph]} трата` }, `${g.glyph} `) : null, g.name)), h('span', { class: 'muted small' }, g.sum)],
  h('div', { class: 'list' }, ...g.rows.map((r) => (r.gauge ? gauged(r) : r.deal ? deal(r) : r.regular ? regular(r) : row(rowName(r.name), r.sum, r.note)))),
  g.sub ? h('p', { class: 'fold-note muted small' }, g.sub) : null,
  g.marks ? h('p', { class: 'fold-note muted small marks-note' }, g.marks) : null);
  const plan = v.plan ? fold('plan', [h('span', { class: 'grow' }, v.plan.title), pill(v.plan.verdict)], ...planBody(v.plan)) : null;
  return [budgetHead(entry, nav, v.title, v.sub), top,
    h('div', { class: 'section-head' }, h('h2', {}, v.limits.title),
      h('span', { class: 'muted small' }, v.limits.sub)),
    limitsSummary(v.limitsHead),
    // P6 (ревью, согласованность): пояснение 🔁 📌 — над списком, как на «Здоровье» и в «Операциях»
    glyphLegend(v.limits.rows.map((r) => (r.gauge && r.gauge.glyph) || '')),   // P7: у складок значок и слово рядом — легенды не нужно
    limitsCard(v, order(v.limits.rows, nav.pins ? nav.pins.list : []), limit),
    plan || v.groups.length ? h('section', { class: 'card list folds' }, plan, ...v.groups.map(group)) : null];
}

function daysBody(entry, nav) {
  const v = daysView(entry.data, entry.mode);
  const opt = (value, label) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(entry.mode === value),
    'data-focus': `mode:${value}`, class: `seg${entry.mode === value ? ' on' : ''}`, on: { click: () => {
      if (entry.mode === value) return;
      tap(); entry.mode = value; nav.render();
    } } }, label);
  const cell = (c) => {
    if (c.blank) return h('span', { class: 'day-cell blank', 'aria-hidden': 'true' });
    if (c.future) return h('span', { class: 'day-cell future', 'aria-label': `${c.d}: ещё не прошёл` }, h('span', {}, c.d));
    const cls = c.neg ? 'neg' : v.mode === 'plan' ? `tone-${c.tone}` : `heat-${c.level}`;   // R-8: меньше нуля — контуром
    return h('button', { type: 'button', class: `day-cell ${cls}`, 'aria-label': c.aria, 'data-focus': `day:${c.date}`, on: { click: () => open(nav,
      newOps(c.date.slice(0, 7), daysScreenCellCtx(c, v.scale))) } }, h('span', {}, c.d), h('span', { class: 'day-k' }, c.k),
    c.mark ? h('span', { class: 'day-mark', 'aria-hidden': 'true' }, c.mark) : null);   // W3: над планом — ещё и знак, не только цвет
  };
  return [budgetHead(entry, nav, v.title, v.sub),
    v.canPlan ? h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Как красить дни' },
      opt('sum', 'По сумме'), opt('plan', 'К плану на день')) : null,
    h('section', { class: 'card pad stack' },
      h('div', { class: 'cal muted small', 'aria-hidden': 'true' }, ...['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'].map((d) => h('span', {}, d))),
      h('div', { class: 'cal' }, ...v.cells.map(cell)),
      h('p', { class: 'legend-unit muted small' }, v.unit),
      h('div', { class: 'legend muted small' }, ...v.legend.map((l) => h('span', { class: 'legend-item' },
        h('span', { class: `swatch-box ${l.neg ? 'neg' : l.tone ? `tone-${l.tone}` : `heat-${l.level}`}` }),
        l.mark ? h('span', { class: 'day-mark legend-mark', 'aria-hidden': 'true' }, l.mark) : null, l.text)))),
    v.rule ? h('p', { class: 'note-text muted small' }, h('span', { 'aria-hidden': 'true' }, v.rule.text),
      h('span', { class: 'sr' }, v.rule.say)) : null,
    h('p', { class: 'note-text muted small' }, v.note)];
}

// экран дня из клетки «По дням» (R-2, решение 98): операции дня, в шапке — «в «Потрачено» N», то же число, что клетка
export function daysScreenCellCtx(c, scale) {
  return { title: dayLabel(c.date), days: true, period: { kind: 'custom', from: c.date, to: c.date },
    params: scale ? { scale: true } : {} };
}

function hiddenBody(entry, nav) {
  const v = nav.healthView(entry.month);
  if (!v || !v.hidden) return [head('Скрытые лимиты', '', 'health'), h('div', { class: 'empty' }, h('h2', {}, 'Скрытых лимитов нет'))];
  return [head('Скрытые лимиты', `${v.title} · в градуснике — только у порога`, 'health'),
    // T1: скрытый лимит — тот же экран лимита, что с «Здоровья» и из «Бюджета»
    h('section', { class: 'card list' }, ...v.hidden.rows.map((l) => limitRow(l, { open: () => open(nav,
      newLimit(entry.month, l.ops.limit, l.name.charAt(0).toUpperCase() + l.name.slice(1))) }))),
    h('p', { class: 'note-text muted small' }, 'Лимит дошёл до порога — он в общем списке «Здоровья» и в градуснике.')];
}

// лимиты «Бюджета» (T1): строки по порядку; норма кончилась — над первой строкой «осталось N» подпись, как на «Здоровье»
function limitsCard(v, rows, limit) {
  return h('section', { class: 'card list' }, ...captioned(rows, { normGone: v.normGone, isLeft: (r) => !!(r.gauge && r.gauge.left),
    leftLabel: v.leftLabel, draw: limit }));
}

const WARN = ['M12 7v6', 'M12 17h.01'];

// «Деньги на …» (правка 5, ui-ux-pro-max 13.11): вывод — первой строкой с плашкой (слово и значок, не только цвет),
// ниже «есть / нужно» числами и полоса; разбивка сумм — под «Из чего суммы» (details: раскрыть может и диктор).
// X1 (критика 29.11, P1): «хватает» — словом цветом текста, без зелёной плашки и ✓ (зелёный — только приход и выигрыш);
// плашка — только у «не хватает»: тут можно действовать
const pill = (v) => (v.tone ? h('span', { class: `pill ${v.tone}` }, icon(WARN, 14), v.word) : h('span', { class: 'nowrap plan-word' }, v.word));

export function planCard(p) {
  return h('section', { class: 'card pad stack plan' },
    h('div', { class: 'plan-head' }, h('span', { class: 'title' }, p.title), pill(p.verdict)), ...planBody(p));
}

// R1: тело «Денег на …» — и в карточке, и раскрытием в «Бюджете» (заголовок с плашкой — в заголовке раскрытия)
function planBody(p) {
  const v = p.verdict;
  return [
    h('div', { class: 'stack-0' }, h('b', { class: 'plan-verdict' }, v.text), h('span', { class: `small ${v.tone || 'muted'}` }, v.value)),
    h('div', { class: 'plan-cols' },
      h('div', { class: 'stack-0' }, h('span', { class: 'muted small' }, p.have.label), h('b', { class: 'stat' }, p.have.value)),
      h('div', { class: 'stack-0' }, h('span', { class: 'muted small' }, p.need.label), h('b', { class: 'stat' }, p.need.value))),
    h('span', { class: 'bar', 'aria-hidden': 'true' }, h('span', { class: 'fill plan-fill', style: { width: `${(p.fill * 100).toFixed(1)}%` } })),
    h('span', { class: 'muted small' }, p.ratio),
    h('details', { class: 'plan-more' }, h('summary', {}, 'Из чего суммы', icon(ICONS.down, 16)),
      h('div', { class: 'stack-s' }, h('span', { class: 'small' }, `${p.have.label}: ${p.have.sub}`),
        h('span', { class: 'small' }, `${p.need.label}: ${p.parts.join(', ')}`))),
    p.salary ? h('span', { class: 'muted small' }, p.salary) : null];
}

const BODIES = { price: priceBody, basket: basketBody, budget: budgetBody, days: daysBody, hidden: hiddenBody,
  balances: balancesBody };
export function moreScreen(entry, nav) {
  let body;
  if (entry.missing) {
    body = h('div', { class: 'empty' }, h('h2', {}, 'Истории цены нет'), h('p', { class: 'muted small' }, 'Такой позиции нет в архиве покупок.'));
  } else if (entry.kind !== 'hidden' && entry.error && !entry.data) {
    body = [entry.kind === 'budget' || entry.kind === 'days' ? budgetHead(entry, nav) : null, failBody(entry.kind, entry, nav, () => loadMore(entry, nav))];
  } else if (entry.kind !== 'hidden' && !entry.data) {
    body = [entry.kind === 'budget' || entry.kind === 'days' ? budgetHead(entry, nav) : null, busy()];
  } else {
    body = BODIES[entry.kind](entry, nav);
  }
  return h('div', { class: 'screen with-tabs' }, body);
}
