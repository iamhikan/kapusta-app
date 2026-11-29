// Экран «Категории» (DOM): период, итог и полоса долей (5 + «ещё N»), список, «В лимитах / Все траты», столбцы по месяцам;
// тап — подкатегории, затем операции категории за период. Данные — только из /api/categories и /api/series, в памяти.
import { h, icon, tap, ICONS } from './dom.js';
import { barsView, BARS, cap, catsView, topOf } from './cats.js';
import { plural } from './ops.js';
import { limitBar, words } from './limitrow.js';
import { barsRange, canNext, KINDS, periodEnd, periodInText, periodOf, periodSub, periodTitle, shiftPeriod } from './period.js';
import { DIALOG, failBody, loadOps, newOps, opsScreen } from './screens.js';
import { monthNav, periodHome, periodNames } from './monthnav.js';
import { kindButton, periodSheet } from './periodbar.js';
import { fmt, limitVerdict, quietOf, SOFT } from './health.js';
import { pinControl } from './pins.js';

const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// K2 (критика r14, Ангелина): вкладку «Категории» человек открывает сам — первой «В лимитах», то же число, что «Здоровье»
// (386 431 против 258 233 путало). Ссылка из бота (start.js) идёт через newCats: там «Все траты», как в чате (fin spent)
export const newCatsTab = (period) => newCats(period, null, '', 'scale');

export function newCats(period, cat = null, title = '', scope = 'all') {
  return { kind: 'cats', period, cat, title, scope, data: null, bars: null, error: null, sheet: false, scroll: 0 };
}

// T1 (критика A3, P2: «Здоровье» → продукты и «Категории» → Продукты открывали разные экраны): у лимита — один экран.
// Лимит одной категории — экран этой категории (подкатегории, «По товарам», самые дорогие, «Все операции»); общий лимит
// нескольких категорий — его категории списком. Сверху — вывод «Осталось N» / «Сверх N», «из лимита M», полоса и
// «Закрепить на «Здоровье»». Чей лимит какой, страница узнаёт из ответа /api/categories (limit: name, own): одновременно
// категория словом лимита (`cat=продукты`; у общего лимита слова-категории нет — fin отвечает 400) и все категории
// периода. Лимит без своих категорий в ответе (резерв, лимит без трат за месяц) — экран операций лимита, как был
const LIMIT = 'limit:';      // категория экрана лимита, пока своя категория не известна (и у общего лимита): шапка — имя лимита
const KNOWN = new Map();     // ключ лимита -> { mode: 'own', cat } | { mode: 'shared' } — за время жизни страницы

export function newLimit(month, key, title) {
  const k = KNOWN.get(key);
  const e = newCats(periodOf('month', `${month}-01`), k && k.mode === 'own' ? k.cat : `${LIMIT}${key}`, title, 'scale');
  e.limit = key;
  return e;
}

const pending = (e) => !!e.limit && (!e.cat || e.cat.startsWith(LIMIT));
const sharedOf = (e) => !!(e.cat && e.cat.startsWith(LIMIT) && e.data && e.data.shared);

// общий лимит: его категории из ответа всех категорий периода; доля — внутри лимита
function shared(d, rows, title, tops = []) {
  const total = rows.reduce((s, c) => s + c.rsd, 0);
  const prev = d.prev && rows.every((c) => c.prev != null) ? { ...d.prev, total: rows.reduce((s, c) => s + c.prev, 0) } : null;
  return { ...d, cat: null, shared: true, name: title, total, limit: rows[0].limit, top: [], topRaw: tops, prev,
    cats: rows.map(({ limit, ...c }) => ({ ...c, share: total ? c.rsd / total : 0 })) };
}

async function resolve(entry, nav, base, mine) {
  const key = entry.limit;
  const known = KNOWN.get(key);
  const [own, list] = await Promise.all([known ? null : nav.get(`/api/categories?${new URLSearchParams({ ...base, cat: key })}`),
    nav.get(`/api/categories?${new URLSearchParams(base)}`)]);
  if (mine !== entry.seq) return;
  const o = own && own.data;
  if (o && o.limit && o.limit.own && o.limit.name === key) {
    KNOWN.set(key, { mode: 'own', cat: o.cat });
    [entry.cat, entry.data] = [o.cat, o];
    return nav.render();
  }
  if (list.error === 'stale' || list.error === 'stranger') return nav.problem(list.error);
  if (list.error) {
    [entry.error, entry.fail] = [list.detail || list.error, list.error];
    return nav.render();
  }
  const rows = (list.data.cats || []).filter((c) => c.limit && c.limit.name === key);
  if (rows.length) {
    // Z1: лимит из одной категории — экран этой категории; из нескольких — категории списком и их крупнейшие траты
    const parts = await Promise.all(rows.slice(0, 6).map((c) => nav.get(`/api/categories?${new URLSearchParams({ ...base, cat: c.key })}`)));
    if (mine !== entry.seq) return;
    if (rows.length === 1 && parts[0].data) {
      KNOWN.set(key, { mode: 'own', cat: rows[0].key });
      [entry.cat, entry.data] = [rows[0].key, parts[0].data];
      return nav.render();
    }
    KNOWN.set(key, { mode: 'shared' });
    const tops = parts.flatMap((r) => (r.data && r.data.top) || []).sort((a, b) => b.rsd - a.rsd).slice(0, 5);
    entry.data = shared(list.data, rows, entry.title, tops);
    return nav.render();
  }
  // экран операций лимита внутри этой записи: «Назад» и листание — как у экрана лимита
  entry.ops = newOps(entry.period.from.slice(0, 7), { title: entry.title, params: { limit: key } });
  entry.data = { ops: true };
  return loadOps(entry.ops, nav);
}

export async function loadCats(entry, nav) {
  if (entry.ops) return loadOps(entry.ops, nav);
  if (entry.limit && !entry.cat) entry.cat = `${LIMIT}${entry.limit}`;
  const mine = (entry.seq = (entry.seq || 0) + 1);
  entry.data = null;
  entry.error = null;
  nav.render();
  const p = entry.period;
  if (pending(entry)) return resolve(entry, nav, { from: p.from, to: p.to, scope: entry.scope, compare: 'prev' }, mine);
  const q = new URLSearchParams({ from: p.from, to: p.to, scope: entry.scope, compare: 'prev' });
  if (entry.cat) q.set('cat', entry.cat);
  const range = barsRange(p);
  const [r, s] = await Promise.all([nav.get(`/api/categories?${q}`), entry.cat ? null
    : nav.get(`/api/series?${new URLSearchParams({ ...range, by: 'month', scope: entry.scope })}`)]);
  if (mine !== entry.seq) return;
  if (r.error === 'stale' || r.error === 'stranger') return nav.problem(r.error);
  if (r.error) [entry.error, entry.fail] = [r.detail || r.error, r.error];
  else entry.data = r.data;
  // подкатегории по ссылке «Открыть в Капусте» (решение 74): имени строки нет — имя категории из ответа
  if (entry.cat && !entry.title && entry.data && entry.data.name) entry.title = entry.data.name;
  entry.bars = s && s.data ? s.data : null;
  nav.render();
}

export function movePeriod(entry, nav, p) {
  tap();
  entry.period = p;
  if (entry.ops) {   // экран операций лимита (общий лимит без трат): листаем его месяц
    entry.ops.month = p.from.slice(0, 7);
    return loadOps(entry.ops, nav);
  }
  if (!entry.cat) nav.savePeriod(p);
  loadCats(entry, nav);
}

function periodHead(entry, nav, sub) {
  // R2: общая шапка месяца (js/monthnav.js); имя вкладки — над заголовком, у подкатегорий — имя категории
  // S2: у подкатегорий h1 — имя категории, период — в блоке стрелок; у списка h1 — сам период. «?» на обоих
  return monthNav({ title: entry.cat ? upper(entry.title) : periodTitle(entry.period), kicker: entry.cat ? '' : 'Категории',
    period: entry.cat ? periodTitle(entry.period) : '', sub, word: 'период', canNext: canNext(entry.period, nav.today()),
    names: periodNames(entry.period), home: periodHome(entry.period, nav.today(), (p) => { nav.focus('title'); movePeriod(entry, nav, p); }),
    help: 'cats', kindBtn: entry.cat ? null : kindButton(entry, nav), step: (dir) => movePeriod(entry, nav, shiftPeriod(entry.period, dir)) });
}

function scopeSwitch(entry, nav) {
  const opt = (value, label) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(entry.scope === value),
    'data-focus': `scope:${value}`, class: `seg${entry.scope === value ? ' on' : ''}`, on: { click: () => {
      if (entry.scope === value) return;
      tap(); entry.scope = value; loadCats(entry, nav);
    } } }, label);
  return h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Что считать' },
    opt('scale', 'В лимитах'), opt('all', 'Все траты'));   // решение 51: было «Шкала градусника»
}

// X3 (критика раунда 9): число над списком без подписи было непонятно — «386 431» здесь, «258 233» на «Здоровье».
// Переключатель стоит над числом, число подписано областью, одна строка говорит, чем области различаются
function scopeLabel(entry) {
  const month = entry.period.kind === 'month';
  return h('p', { class: 'cats-scope-label muted small' }, entry.scope === 'scale'
    ? `Потрачено ${month ? 'за месяц' : 'за период'}: как на «Здоровье»` : 'Все траты, вместе с жильём и обязательными');
}

function scopeWhy(entry) {
  const term = h('button', { type: 'button', class: 'term', 'data-help': 'in-limits' }, entry.scope === 'scale' ? '«Все траты»' : '«В лимитах»');
  return h('p', { class: 'cats-why muted small' }, entry.scope === 'scale'
    ? [term, ' больше: в них есть жильё и обязательные платежи, которых нет в лимитах.']
    : [term, ' меньше: в них нет жилья и обязательных платежей. Так считает «Здоровье».']);
}

const SHOWN = 8;
const FEW = 10;
const pct = (x) => `${(x * 100).toFixed(1)}%`;

// итог периода, сравнение и полоса долей с подписями (правка 2, ui-ux-pro-max: кольцо из 8 долей без подписей —
// no-pie-overuse); диктор слышит полосу одной фразой (aria-label), подписи под ней — для глаз
export function stripChart(v) {
  return h('div', { class: 'stack' },
    h('div', { class: v.cmp ? 'cats-hero' : 'cats-hero no-cmp' },
      h('div', { class: 'stack-0' }, h('span', { class: 'cats-total' }, v.total), h('span', { class: 'muted small' }, 'RSD')),
      // U3: вывод словами, без цветного числа; «чем …» — слово со справкой «compare»
      v.cmp ? h('div', { class: 'cmp' }, h('span', { class: 'cmp-text' }, `${v.cmp.lead} `, h('button', { type: 'button', class: 'term', 'data-help': 'compare' }, v.cmp.than)),
        h('span', { class: 'muted small' }, v.cmp.sub)) : null),
    h('div', { class: 'strip', role: 'img', 'aria-label': v.aria },
      ...v.strip.map((s) => h('span', { class: 'strip-part', style: { width: pct(s.share), background: s.color } }))),
    h('div', { class: 'legend strip-legend small', 'aria-hidden': 'true' },
      ...v.strip.map((s) => h('span', { class: 'legend-item' }, h('span', { class: 'dot', style: { background: s.color } }),
        `${s.more ? s.name : cap(s.name)}${s.more ? ' · ' : ' '}`, h('b', {}, s.pct)))));
}

// строка категории: имя, сумма, доля, «к …»; свой лимит — полоской «Здоровья» и «из N» (правка 2), лимит группы —
// подписью «лимит «…»» (P6: и у общего — полоса)
export function catRow(v, r, onClick) {
  return h('button', { type: 'button', class: v.rowClass, 'aria-label': [`${cap(r.name)}${r.limit ? `, ${r.limit}` : ''}${/^сверх/.test(r.of || '') ? `, ${r.of.replace(/^сверх/, 'сверх на')}` : ''}: `
    + `${r.sum} RSD`, `доля ${r.share}`, r.delta ? `${v.cmpFull || v.cmpHead} ${r.deltaSay}` : ''].filter(Boolean).join(', '),
    'data-focus': `cat:${r.key}`, on: { click: () => onClick(r) } },
  h('span', { class: 'cat-name' }, h('span', { class: 'dot', style: { background: r.color } }),
    h('span', { class: 'grow' }, h('span', { class: 'ellipsis' }, cap(r.name)))),
  h('span', { class: 'num' }, r.sum), h('span', { class: 'num muted small cat-share' }, r.share),
  v.cmpHead ? h('span', { class: `num small cat-delta ${r.deltaTone}` }, /^[↑↓] /.test(r.delta) ? [h('span', { 'aria-hidden': 'true' }, r.delta.slice(0, 2)), r.delta.slice(2)] : r.delta) : null,
  subline(r));
}

// P6 (повтор ревью, согласованность: было два вида — полоса и текст «в лимите «…»»): подстрока одна у каждой категории с
// лимитом — полоса лимита; у общего лимита слева от неё подпись «лимит «…»»; справа, на том же месте и тем же словом:
// «из N» или «сверх N» (чернила предупреждения). Лимита нет — подстроки нет
function subline(r) {
  if (!r.bar) return null;
  const label = r.limitLabel ? h('span', { class: 'cat-of muted small' }, r.limitLabel) : null;
  return h('span', { class: `cat-sub${label ? ' shared' : ''}` }, label, limitBar(r.bar),
    r.of ? h('span', { class: `cat-end small ${/^сверх/.test(r.of) ? 'over-word' : 'muted'}` }, r.of) : null);
}


function list(entry, nav, v) {
  const group = sharedOf(entry);   // общий лимит: строки — его категории, не подкатегории
  const open = (r) => {
    tap();
    if (entry.cat && !group) {
      // подкатегория -> операции за период (решение 23: сумма строк = строка подкатегории)
      return nav.push(newOps(entry.period.from.slice(0, 7), { title: cap(r.name), period: entry.period,
        params: { cat: r.key, exact: r.exact, scale: entry.scope === 'scale' } }));
    }
    nav.push(newCats({ ...entry.period }, r.key, r.name, entry.scope));
  };
  // R2: крупные восемь и «Ещё N»; несколько лишних (до десяти всего) прятать незачем. Доля — под именем, не колонкой
  const hide = v.rows.length > FEW && !entry.showAll;
  const shown = hide ? v.rows.slice(0, SHOWN) : v.rows;
  const word = entry.cat && !group ? ['подкатегория', 'подкатегории', 'подкатегорий'] : ['категория', 'категории', 'категорий'];
  const toggle = v.rows.length > FEW ? h('button', { type: 'button', class: 'more', 'aria-expanded': String(!hide), 'data-focus': 'cats-more',
    on: { click: () => { tap(); entry.showAll = !entry.showAll; nav.focus('cats-more'); nav.render(); } } },
  hide ? `Ещё ${plural(v.rows.length - SHOWN, word)}` : 'Свернуть', icon(hide ? ICONS.down : ICONS.up, 16)) : null;
  return h('section', { class: 'card list cats' },
    h('div', { class: `${v.rowClass} cat-head muted small` }, h('span', {}, entry.cat && !group ? 'подкатегория' : 'категория'),
      // этап V: шапка колонки — подпись, не ссылка (справка «compare» — у вывода над полосой)
      h('span', {}, 'сумма'), v.cmpHead ? h('span', { class: 'cat-delta' }, v.cmpHead) : null),
    ...shown.map((r) => catRow(v, r, open)), toggle);
}

function bars(entry, today) {
  if (!entry.bars || !entry.bars.points.length) return null;
  return barsChart(barsView(entry.bars, today));
}

// «По месяцам» (правка 6): текущий месяц — штриховкой и «по 13.11», черта нормы — с подписью «норма N» справа
export function barsChart(v) {
  const n = v.norm;
  return h('section', { class: 'card pad stack' },
    h('div', { class: 'stack-s' }, h('span', { class: 'title' }, 'По месяцам'), h('span', { class: 'muted small' }, v.note)),
    h('svg:svg', { viewBox: `0 0 ${BARS.width} ${BARS.height}`, width: '100%', role: 'img', 'aria-label': v.aria, class: 'chart bars' },
      ...v.bars.map((b) => [
        h('svg:rect', { x: b.x, y: b.y, width: b.w, height: Math.max(0, b.h), rx: 4, class: `bar-col${b.partial ? ' partial' : ''}` }),
        b.normY == null ? null : h('svg:line', { x1: b.x - 3, x2: b.x + b.w + 3, y1: b.normY, y2: b.normY, class: 'norm-mark' }),
        h('svg:text', { x: b.cx, y: b.y - 5, 'text-anchor': 'middle', class: 'bar-value' }, b.v),
        h('svg:text', { x: b.cx, y: BARS.bottom + 18, 'text-anchor': 'middle', class: 'tick' }, b.m),
        b.upto ? h('svg:text', { x: BARS.width, y: BARS.bottom + 36, 'text-anchor': 'end', class: 'tick' }, b.upto) : null]),
      n ? [h('svg:text', { x: n.x, y: n.y - 3, class: 'norm-label' }, 'норма'),
        h('svg:text', { x: n.x, y: n.y + 12, class: 'norm-label' }, n.value)] : null),
    v.legend ? h('p', { class: 'chart-legend muted small' }, v.legend) : null);
}

const FOOD = 'Expenses:Family:Food';
// месяц для «По дням» и «По товарам»: месяц периода, у недели, квартала, года — месяц его конца (по сегодня)
const monthOf = (entry, today) => periodEnd(entry.period, today).slice(0, 7);

function extra(entry, nav) {
  // этап 7 (решение 13): «По дням» — под столбцами; «По товарам» — в подкатегориях продуктов
  const today = nav.today();
  const row = (label, sub, next) => h('button', { type: 'button', class: 'line op', 'data-focus': next.kind,
    on: { click: () => { tap(); nav.push(next); } } },
    h('span', { class: 'grow' }, h('span', {}, label), h('span', { class: 'muted small' }, sub)), icon(ICONS.right, 16));
  if (entry.cat === FOOD) {
    return h('section', { class: 'card list' }, row('По товарам', 'что в корзине по чекам — и как менялась цена',
      { kind: 'basket', month: monthOf(entry, today) }));
  }
  // категория в общем лимите (T1): его экран — строкой; лимит — за месяц, как на «Здоровье»
  const l = entry.data && entry.data.limit;
  if (entry.cat && l && !l.own && !entry.limit && entry.period.kind === 'month') {
    return h('section', { class: 'card list' }, row(`Лимит «${l.name}»`, `${fmt(l.spent)} из ${fmt(l.limit)} · все его категории`,
      newLimit(entry.period.from.slice(0, 7), l.name, upper(l.name))));
  }
  if (entry.cat) return null;
  return h('section', { class: 'card list' }, row('По дням', 'траты каждого дня — по сумме и к плану на день',   // critique 12.11: без «тепловой карты»
    { kind: 'days', month: monthOf(entry, today), scope: entry.scope, mode: 'sum' }));
}

// лимит экрана (T1): ключ, числа и закрыт ли период. Лимит одной категории — из ответа (limit.own), общий — запись экрана.
// У месяца числа — те же, что в строке «Здоровья» (его ответ в памяти), иначе — лимит периода из ответа
function limitOf(entry, nav) {
  const d = entry.data;
  const l = d && d.limit;
  const key = entry.limit || (l && l.own ? l.name : null);
  if (!key || !l) return null;
  const p = entry.period;
  const hh = p.kind === 'month' && nav.health ? nav.health(p.from.slice(0, 7)) : null;
  const known = hh && (hh.limits || []).find((x) => x.key === key);
  const nums = known || { spent: l.spent, limit: l.limit, state: l.spent > l.limit ? 'over' : 'ok' };
  const closed = hh ? !!hh.closed : p.to < (nav.today ? nav.today() : p.to);
  return { key, spent: nums.spent, limit: nums.limit, state: nums.state, closed,
    normGone: !!(hh && !hh.closed && hh.left != null && hh.left < 0), quiet: !!hh && quietOf(hh) };
}

// полоса лимита: сверх — до потраченного, метка лимита и штриховка; в лимите — зелёная заливка (как в строке лимита).
// Покрыто резервом — оранжевая (палитра «Родной», p50a).
// X1: месяц покрыл перерасход — штриховка тише (--hatch-soft), как в строке «Здоровья»; слово «Сверх N» — прежнее
function barOf(lim) {
  const over = Math.round(lim.spent) > Math.round(lim.limit);
  if (!(lim.limit > 0)) return { fill: 0, limitAt: lim.spent > 0 ? 0 : null, color: lim.spent > 0 ? 'var(--over)' : 'var(--bar-used)' };
  if (over) return { fill: lim.limit / lim.spent, limitAt: lim.limit / lim.spent,
    color: lim.state === 'covered' ? 'var(--bar-orange)' : lim.quiet ? SOFT : 'var(--over)' };
  return { fill: Math.max(0, Math.min(1, lim.spent / lim.limit)), limitAt: null, color: 'var(--bar-used)' };
}

// шапка экрана лимита (T1, P3): вывод словами первой строкой («Осталось 9 611.» / «Сверх 47 466.»), вторая фраза — если
// норма месяца кончилась, потом «потрачено из лимита», полоса и «Все операции»
function limitHead(entry, nav, lim) {
  const said = limitVerdict(lim, { closed: lim.closed, normGone: lim.normGone });
  const month = entry.period.from.slice(0, 7);
  const params = sharedOf(entry) ? { limit: lim.key } : { cat: entry.cat, scale: entry.scope === 'scale' };
  return h('section', { class: 'card pad stack limit-head' },
    h('p', { class: 'verdict' }, ...words(said.verdict)),
    said.means ? h('p', { class: 'means' }, said.means) : null,
    // палитра p50a (29.11): потрачено сверх лимита — число красным; покрыто резервом — без красного
    h('div', { class: 'big' }, h('span', { class: `big-num${lim.spent > lim.limit && lim.state !== 'covered' ? ' bad' : ''}` }, fmt(lim.spent)),
      h('span', { class: 'muted big-of' }, `из лимита ${fmt(lim.limit)}`)),
    limitBar(barOf(lim)),
    // Q5 (ревью раунда 12): ссылки «Категория «…»» нет — экран уже показывает подкатегории и самые дорогие траты этой
    // категории, ссылка повторяла их
    h('button', { type: 'button', class: 'link', 'data-focus': 'cat-ops', on: { click: () => { tap(); nav.push(newOps(month,
      { title: upper(entry.title), period: entry.period, limitValue: entry.data.limit.limit, params })); } } },
    `Все операции «${entry.title.toLowerCase()}»`));   // имя в середине фразы — строчной (DESIGN, «Числа»)
}

// p50a: число сверх лимита — красным; «сверх лимита N» — словом тем же красным; полоса — как у строки лимита
function subHead(entry, nav, v) {
  const hd = v.head;
  return h('section', { class: 'card pad stack' },
    h('div', { class: 'big' }, h('span', { class: `big-num${hd.tone ? ` ${hd.tone}` : ''}` }, hd.sum),
      // «сверх лимита N» — словом предупреждения; общий лимит «лимит «…»: N из M» — тихо, сверх видно штриховкой
      h('span', { class: hd.tone === 'bad' && /^сверх/.test(hd.note) ? 'over-word' : 'muted' }, hd.note || 'RSD')),
    hd.bar ? limitBar(hd.bar) : null,
    h('button', { type: 'button', class: 'link', 'data-focus': 'cat-ops', on: { click: () => { tap(); nav.push(newOps(entry.period.from.slice(0, 7),
      { title: upper(entry.title), period: entry.period, limitValue: entry.data.limit && entry.data.limit.own ? entry.data.limit.limit : null,
        params: { cat: entry.cat, scale: entry.scope === 'scale' } })); } } }, `Все операции «${entry.title}»`));
}

function top(nav, v) {
  if (!v.top || !v.top.length) return [];
  return [h('div', { class: 'section-head' }, h('h2', {}, 'Самые дорогие')),
    h('section', { class: 'card list' }, ...v.top.map((o) => h('button', { type: 'button', class: 'op', 'data-focus': `op:${o.ref}`,
      on: { click: () => { tap(); nav.push({ kind: 'card', ref: o.ref }); } } },
    h('span', { class: 'grow' }, h('span', { class: 'ellipsis' }, o.where), h('span', { class: 'op-sub muted small' }, o.sub)),
    h('span', { class: 'op-amount' }, o.amount))))];
}

export function catsScreen(entry, nav) {
  if (entry.ops) {   // T1: лимит без своих категорий — экран его операций; листание клавишами видит месяц этого экрана
    entry.period = periodOf('month', `${entry.ops.month}-01`);
    return opsScreen(entry.ops, nav);
  }
  const today = nav.today();
  const data = entry.data;
  const v = data ? catsView(data) : null;
  const lim = data ? limitOf(entry, nav) : null;
  // K2: у экрана лимита сравнения нет — подпись без «к 1–29 октября»
  const sub = periodSub(entry.period, today, lim ? null : data && data.prev);
  let body;
  if (entry.error && !data) {
    body = failBody('cats', entry, nav, () => loadCats(entry, nav));
  } else if (!data) {
    body = h('div', { class: 'stack', 'aria-busy': 'true', 'aria-label': 'Загрузка' },
      h('section', { class: 'card', style: { height: '190px' } }), h('section', { class: 'card', style: { height: '320px' } }));
  } else if (lim) {
    // T1: экран лимита — вывод, полоса, «Закрепить», потом то же, что у категории; трат нет — так и сказано
    // X1 (критика 29.11, минимализм): таблица из одной строки — та же категория, что и лимит, — не нужна: её сумма —
    // в шапке, операции — «Все операции» там же
    body = [limitHead(entry, nav, lim), pinControl(lim.key, entry, nav), v.empty
      ? h('p', { class: 'note-text muted small limit-empty' }, `За ${periodInText(entry.period)} трат «${entry.title.toLowerCase()}» нет.`)
      : [extra(entry, nav), v.rows.length > 1 ? list(entry, nav, v) : null, ...top(nav, sharedOf(entry) ? { top: topOf(data.topRaw) } : v)]];
  } else if (v.empty) {
    // холст 6.3: пустой период — «трат нет» и переход к прошлому периоду
    const prev = shiftPeriod(entry.period, -1);
    body = h('div', { class: 'empty' }, h('h2', {}, `За ${periodInText(entry.period)} ${entry.cat ? `трат «${entry.title}»` : 'трат'} нет`),
      h('button', { type: 'button', class: 'button', 'data-focus': 'month:prev', on: { click: () => movePeriod(entry, nav, prev) } },
        `‹ ${periodTitle(prev)}`));
  } else if (entry.cat) {
    body = [subHead(entry, nav, v), extra(entry, nav), list(entry, nav, v), ...top(nav, v)];
  } else {
    // S2: переключатель — в карточке итога, не третьим рядом управления над ней
    body = [h('section', { class: 'card pad stack' }, scopeSwitch(entry, nav), scopeLabel(entry), stripChart(v), scopeWhy(entry)), list(entry, nav, v), bars(entry, today), extra(entry, nav)];
  }
  // пока данных нет (загрузка, ошибка, пустой период) переключатель стоит отдельным рядом: его фокус не теряется
  const inCard = !entry.cat && data && !v.empty;
  return h('div', { class: 'screen with-tabs' },
    periodHead(entry, nav, sub), entry.cat || inCard ? null : scopeSwitch(entry, nav), body,
    entry.sheet ? periodSheet(entry, nav, (p) => movePeriod(entry, nav, p)) : null);
}
