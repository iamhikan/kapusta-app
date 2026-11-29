// Экраны «Операции» и карточка операции (DOM). Данные — только из /api/tx и /api/tx/{ref}, в памяти страницы.
import { healthPath, faultText, refusedStep, screen } from './api.js';
import { h, icon, tap, ICONS, tg } from './dom.js';
import { ALL_TIME, FLAG, accountView, cardView, dayExtra, dayLabel, dayTotal, emptyView, filters, headView, inMonth, marksNote, money, monthRange,
  monthTitle, opRow, plural, showOps, taxLink, txPath } from './ops.js';
import { tile, tileOf } from './tiles.js';
import { GLYPHS } from './catcolor.js';
import { shiftMonth } from './health.js';
import { canNext, periodEnd, periodInText, periodOf, periodTitle, shiftPeriod } from './period.js';
import { loadOf, lost, offline } from './snapshot.js';
import { body as jobBody, category, itemCats, job, path as jobPath, picker, result } from './recat.js';
import { itemPrice } from './shop.js';
import { FX, gaugeOf } from './regular.js';
import { helpButton, term } from './help.js';
import { limitBar } from './limitrow.js';
import { arm, undoOf } from './undo.js';
import { searchBits, searchKey } from './recent.js';
import { pinToggle } from './pins.js';
import { cap } from './cats.js';
import { monthHome, monthNames, monthNav, periodHome, periodNames, stepKey, TITLE } from './monthnav.js';

// фаза 15: ключи фокуса (js/a11y.js). Заголовок открытого экрана и лист принимают фокус скриптом; стрелка «вперёд»
// неактивна у текущего месяца — фокус на «назад»
export { TITLE, stepKey };
export const DIALOG = { role: 'dialog', 'aria-modal': 'true', tabindex: '-1', 'data-focus': 'sheet' };

// шапка «Здоровья»: месяц и стрелки; в снимке — один месяц, листать нечего (холст 6.1). Заголовок — с ключом title:
// после удачного «Повторить» на экране ошибки фокус встаёт на него, а не в BODY (R-18)
export function monthHead(v, { snapped = false, step, names = [], home = null }) {
  return monthNav({ title: v.title, sub: v.sub, kicker: 'Здоровье', canNext: v.canNext, locked: snapped, help: 'health', step, names,
    home: snapped ? null : home });
}

// R-22 (ревью 26.11): мелкая техническая строка («HTTP 503 · …», «запрос не дошёл до Мака …») — для диагностики
// Алексея; Ангелине (вид family) вместо неё — действие. S1 (ревью ui2, P3): «скажите Алексею» — только Ангелине; Алексею —
// его шаг и техническая строка; вид неизвестен (familyWords → 'unknown', первое открытие) — ничего: «Попробуйте ещё
// раз через минуту» уже сказано текстом экрана
export const ASK = 'Если не пройдёт, скажите Алексею.';
export const MINE = 'Если не пройдёт, проверьте fin serve на Маке.';
// T3 (ревью ui2, раунд 4: язык 3): системные слова («HTTP 503», «Failed to fetch», «fin serve») — не в предложении экрана, а
// под «Подробности»; раскрытие — только у Алексея. Ангелине — шаг «скажите Алексею». Вид неизвестен — ничего
export function detailNode(detail, family, { block = false } = {}) {
  if (!detail || (family !== true && family)) return null;
  const cls = `small detail muted${block ? ' detail-block' : ''}`;
  if (family === true) return h(block ? 'span' : 'p', { class: cls }, ASK);
  return h('details', { class: `${cls} detail-more` }, h('summary', { 'data-focus': 'detail' }, 'Подробности', icon(ICONS.down, 16)),
    h('span', { class: 'step' }, MINE), h('span', { class: 'tech' }, detail));
}
const isFamily = (nav) => (nav && nav.family ? nav.family() : false);

// М2 на весь экран: вход, «Здоровье» без ответа. У отказа fin его слова — текст экрана (s.text), мелким шрифтом — только
// причина ошибки или молчания (Ангелине — ASK). Заголовок — с ключом title: фокус не падает в BODY (R-18). step — действие
// по месту у отказа fin вместо «Повторить» (R-19): { label, run }
export function problemScreen(s, { retry, close, family = false, step = null }) {
  const pic = s.icon === 'logo' ? h('div', { class: 'logo' }, 'К')
    : icon(s.icon === 'lock' ? ['M7 11V7a5 5 0 0 1 10 0v4', 'M5 11h14v10H5z'] : ['M12 9v4', 'M12 17h.01',
      'M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z'], 56);
  const act = s.link ? h('a', { class: 'button', href: s.link, 'data-focus': 'problem' }, s.linkText)
    : step ? h('button', { class: 'button', type: 'button', 'data-focus': 'problem', on: { click: () => { tap(); step.run(); } } }, step.label)
    : s.retry ? h('button', { class: 'button', type: 'button', 'data-focus': 'problem', on: { click: () => { tap(); retry(); } } },
      'Повторить')
      : h('button', { class: 'button', type: 'button', 'data-focus': 'problem', on: { click: () => close() } }, 'Закрыть');
  // S9C: у экрана с вкладками (s.tabs) — место под ними снизу
  return h('div', { class: s.tabs ? 'problem with-tabs' : 'problem', 'data-say': `${s.title}. ${s.text}` }, h('div', { class: 'problem-icon' }, pic),
    h('h1', TITLE, s.title), h('p', {}, s.text), act, detailNode(s.detail, family));
}

export function newOps(month, ctx = null) {
  return { kind: 'ops', month, ctx, f: { q: '', transfers: false, account: '', who: '', source: '', flag: false },
    pages: [], error: null, loading: false, expanded: new Set(), sheet: false, scroll: 0, wide: false, live: null };
}

const WIDE_FROM = '2000-01-01';   // «за всё время»: fin отдаёт любой период, раньше записей нет

function range(entry, today) {
  if (entry.wide && !entry.ctx) return { from: WIDE_FROM, to: today };
  // операции категории — за период «Категорий» (неделя, квартал, год, свой), остальные — за месяц
  const p = entry.ctx && entry.ctx.period;
  return p ? { from: p.from, to: periodEnd(p, today) } : monthRange(entry.month, today);
}

function query(entry, today, cursor = null, f = entry.f) {
  return txPath({ ...range(entry, today), ...(entry.ctx ? entry.ctx.params : {}), ...f, cursor });
}

export async function loadOps(entry, nav, more = false) {
  // М1: новая загрузка идёт всегда — фильтр, поиск, месяц сменили во время подгрузки; ответ старой, пришедший позже,
  // отбрасывает номер запроса seq. «Показать ещё», пока список грузится, ждёт: те же 50 уже в пути
  if (more && entry.loading) return;
  entry.loading = true;
  const cursor = more ? entry.pages[entry.pages.length - 1].next : null;
  const mine = (entry.seq = (entry.seq || 0) + 1);
  if (!more) { entry.pages = []; entry.error = null; nav.render(); }
  else if (entry.error) { entry.error = null; nav.render(); }   // М14: «Повторить» под списком — «Загружаю…», пока ждём
  if (!more) gaugeData(entry, nav);
  const r = await nav.get(query(entry, nav.today(), cursor));
  if (mine !== entry.seq) return;
  entry.loading = false;
  if (r.error === 'stale' || r.error === 'stranger') return nav.problem(r.error);
  if (r.error) [entry.error, entry.fail] = [r.detail || r.error, r.error];
  else {
    const before = days(entry).reduce((n, d) => n + d.ops.length, 0);
    entry.pages.push(r.data);
    if (!more && entry.f.q && (r.data.days || []).length && nav.recent) nav.recent.remember(entry.f.q);
    // повтор ревью p46a, находка 9 (WCAG 2.4.3): фокус был на «Показать ещё» — теперь на первой новой строке; кнопка
    // ушла под 50 новых строк (видно 0 из 48 px)
    if (more) nav.focus(firstNew(entry, before), 'ops-more');
  }
  nav.render();
}

// ключ фокуса строки дня (opLine): группа записей — по дню, номеру и месту; операция — по ref; теневая у Ангелины —
// без карточки и без ключа
const groupKey = (d, i, op) => `${d.date}:${i}:${op.where}`;
const rowKey = (d, i, op) => ((op.group || []).length ? `grp:${groupKey(d, i, op)}` : op.ref ? `op:${op.ref}` : null);

// первая строка с ключом после первых n операций списка (день на стыке страниц — один день)
function firstNew(entry, n) {
  let k = 0;
  for (const d of days(entry)) {
    for (const [i, op] of d.ops.entries()) {
      if (k++ >= n && rowKey(d, i, op)) return rowKey(d, i, op);
    }
  }
  return null;
}

// градусник в шапке операций лимита или регулярной (E10): «Здоровье» месяца (лимит, перебор, envelopes) и, у прежнего
// сервера для регулярной без перебора, «Бюджет» месяца (её сумма в норме). Месяц сменили стрелкой — их ещё нет в памяти:
// грузим и перерисовываем шапку; не пришли — шапка без градусника, как раньше
async function gaugeData(entry, nav) {
  const ctx = entry.ctx;
  if (!ctx || ctx.period || !nav.health || !(ctx.params.limit || ctx.params.regular)) return;
  const m = entry.month;
  let got = false;
  const fetched = async (kind) => {
    const r = await nav.get(kind === 'health' ? healthPath(m) : `/api/${kind}?month=${m}`);
    const ok = !!(r.data && r.data.month === m);
    if (ok) { nav.keep(kind, r.data); got = true; }
    return ok ? r.data : null;
  };
  const health = nav.health(m) || await fetched('health');
  const key = ctx.params.regular;
  const known = health && ((health.envelopes || []).some((e) => e.key === key) || (health.regulars || []).some((e) => e.key === key));
  if (key && !known && !nav.budget(m)) await fetched('budget');
  if (got && entry.month === m) nav.render();
}

// экран дня из «По дням» (R-2, решение 98): правило дня — «как в „Потрачено“» (в шапке), «без 🔁📌» — правило
// «Операций»: у дня и в пояснении его нет, иначе на экране третье число
const pagesOf = (entry) => (entry.ctx && entry.ctx.days
  ? entry.pages.map((p) => ({ ...p, days: (p.days || []).map(({ plain, ...d }) => d) })) : entry.pages);

function days(entry) {
  // страницы по 50: день на стыке страниц — одним днём (сумма дня от сервера — за весь день). Экран «Обмен валюты» —
  // день выигрышем или потерей (fx, повтор 2 ревью p48a, находка 1)
  const fx = !!(entry.ctx && entry.ctx.params && entry.ctx.params.regular === FX);
  const out = [];
  for (const p of entry.pages) {
    for (const d of p.days) {
      const last = out[out.length - 1];
      if (last && last.date === d.date) last.ops.push(...d.ops);
      else out.push({ ...d, fx, ops: [...d.ops] });
    }
  }
  return out;
}

// «1 500,50 RSD»: число и тихое «RSD» (ревью: у суммы нужна валюта, но не громче числа); прочие валюты — как есть
export function splitSum(text) {
  const m = /^(.*) RSD$/.exec(text || '');
  return m ? [m[1], 'RSD'] : [text, ''];
}
function sum(text, cls = '') {
  const [num, unit] = splitSum(text);
  return h('span', { class: cls }, num, unit ? [' ', h('span', { class: 'unit' }, unit)] : null);
}

// плитка категории (правка 4): тон цвета и значок; украшение — категория уже есть словом в строке
function catTile(t) {
  return h('span', { class: 'cat-tile', 'aria-hidden': 'true', style: {
    background: `color-mix(in srgb, ${t.color} 16%, var(--card))`,
    color: `color-mix(in srgb, ${t.color} var(--tile-ink), var(--fg))` } }, icon(GLYPHS[t.glyph], 18));
}

// метка у имени строки и карточки: «чек», «!», «секрет» (🔁 и 📌 — значком в подписи, R-3)
function mark(m) {
  return h('span', { class: `mark${m === '!' ? ' bad' : m === 'секрет' ? ' secret' : ''}` }, m);
}

// значок чата 🔁 📌 в подписи строки — только для глаз, диктор слышит слово (R-3, R-5, ревью 26.11)
const SAY = { '🔁': 'регулярная трата', '📌': 'обязательная трата' };
function glyphs(text) {
  return String(text).split(/(🔁|📌)/u).filter(Boolean)
    .map((p) => (SAY[p] ? [h('span', { 'aria-hidden': 'true', title: SAY[p] }, p), h('span', { class: 'sr' }, ` ${SAY[p]} `)] : p));
}

function dayHead(d, dayScreen = false, year = null, lines = undefined) {
  // U3: в списке у дня одно число. Экран дня из «По дням» — ещё «без регулярных и обязательных N» словами (справка day-total)
  // R13: поиск по позициям — число дня только из найденных строк (как итог поиска); нет суммы строки у чека — числа нет
  // A13: сумма найденных строк — целые динары и слово «найдено» (без копеек, не путать с суммой чеков ниже)
  const shown = lines === undefined ? dayTotal(d) : lines === null ? '' : `найдено\u00a0${money(Math.round(lines))}`;
  const total = !d.sum || dayScreen || !shown ? null : h('span', { class: 'day-total' }, shown);
  const extra = dayScreen ? dayExtra(d) : null;
  // заголовок h2 под h1 экрана: диктор переходит по дням (повтор 2 ревью p48a, находка 6; был простой текст)
  // R2: на экране дня дата и сумма дня уже в шапке — здесь дата только диктору (заголовок h2 для перехода по дням)
  return h('h2', { class: 'day-head muted small' }, h('span', { class: dayScreen ? 'sr' : null }, dayLabel(d.date), year && d.date.slice(0, 4) !== year ? ` ${d.date.slice(0, 4)}` : ''), total,
    extra ? h('span', { class: 'day-extra' }, h('button', { type: 'button', class: 'term', 'data-help': 'day-total' }, extra.label),
      ` ${extra.value}`) : null);
}

// R-3 (стенд, 320 px): подпись с меткой — три части: категория, значок, «· откуда»; значок остаётся на виду (было
// «образование …» — значок уходил в многоточие). Узко «откуда» не входит рядом — уходит строкой ниже (повтор ревью
// p46a, находка 11: сжималось до «·»); точка — своя ячейка, в начале новой строки её не видно (style.css). Строка без
// метки — так же, без значка; перевод — «откуда» и «→ куда»; «откуда» длиннее строки — переносом по словам (повтор 2
// ревью p48a, Q3 и находка 7: было многоточие). Где «откуда» — знает opRow (tail)
function subLine(text, tail) {
  const src = (t) => h('span', { class: 'sub-src' }, t);
  const m = /^(.*?)( ?(?:🔁|📌)+)((?: · .*)?)$/u.exec(text);
  if (!m) {
    const at = tail && text.endsWith(tail.sep + tail.text) ? text.length - tail.sep.length - tail.text.length : -1;
    if (at < 0) return h('span', { class: 'op-sub muted small' }, text);
    const head = text.slice(0, at);
    if (tail.sep === ' → ') return h('span', { class: 'op-sub muted small flow' }, h('span', {}, head), h('span', {}, `→ ${tail.text}`));
    return h('span', { class: 'op-sub muted small split plain' }, head ? h('span', { class: 'sub-cats' }, head) : null,
      h('span', { class: 'sub-tail' }, tail.sep ? h('span', { class: 'sub-sep' }, tail.sep) : null, src(tail.text)));
  }
  const [, cats, glyph, rest] = m;
  return h('span', { class: 'op-sub muted small split' }, cats ? h('span', { class: 'sub-cats' }, cats) : null,
    h('span', { class: 'sub-glyph' }, ...glyphs(glyph)),
    rest ? h('span', { class: 'sub-tail' }, h('span', { class: 'sub-sep' }, ' · '), src(rest.slice(3))) : null);
}

export function opLine(r, nav, opts = {}) {
  const inner = [
    r.tile ? catTile(r.tile) : null,
    h('span', { class: 'grow' },
      h('span', { class: 'op-where' }, h('span', { class: 'ellipsis' }, r.where),
        ...r.marks.map(mark)),
      r.sub ? subLine(r.sub, r.tail) : null,
      r.note ? h('span', { class: `op-note small ${r.noteTone}` }, ...glyphs(r.note)) : null),
    h('span', { class: 'op-amount' }, sum(r.amount, r.income ? 'good' : ''),
      r.amountSub ? h('span', { class: 'muted small' }, r.amountSub) : null),
  ];
  const cls = `op${r.gray ? ' gray' : ''}${opts.nested ? ' nested' : ''}`;
  if (r.group.length) {
    const open = opts.expanded.has(opts.key);
    return [h('button', { type: 'button', class: cls, 'aria-expanded': String(open), 'data-focus': `grp:${opts.key}`,
      on: { click: () => { tap(); open ? opts.expanded.delete(opts.key) : opts.expanded.add(opts.key); nav.render(); } } },
    ...inner), open ? r.group.map((g) => opLine(g, nav, { nested: true })) : null];
  }
  if (!r.ref) return h('div', { class: cls }, ...inner);        // теневая у Ангелины — без карточки (решение 24)
  return h('button', { type: 'button', class: cls, 'data-focus': `op:${r.ref}`,
    on: { click: () => { tap(); nav.push({ kind: 'card', ref: r.ref }); } } }, ...inner);
}

function head(entry, nav) {
  const body = entry.pages[0] || { total: 0, count: 0 };
  const ctx = entry.ctx;
  const today = nav.today();
  // регулярная (E10): потрачено против суммы в норме и конверта — из «Здоровья» и «Бюджета» месяца в памяти
  const g = ctx.params && ctx.params.regular && nav.health
    ? gaugeOf(ctx.params.regular, nav.health(entry.month), nav.budget(entry.month)) : null;
  const v = headView({ title: ctx.title, limit: g ? g.limit : nav.limitOf(ctx, entry.month), note: nav.noteOf(ctx, entry.month),
    limitWord: ctx.limitWord, dayPlan: ctx.dayPlan, fx: !!ctx.params && ctx.params.regular === FX, days: !!ctx.days,
    ...(g ? { norm: g.norm, carry: g.carry, over: g.over, basis: g.basis, contract: g.contract, deal: g.deal } : {}),
    month: entry.month, period: ctx.period, to: range(entry, today).to }, body);
  const shift = (dir) => {
    if (ctx.period) entry.ctx = { ...ctx, period: shiftPeriod(ctx.period, dir) };
    else entry.month = shiftMonth(entry.month, dir);
  };
  const word = ctx.days ? 'день' : ctx.period ? 'период' : 'месяц';
  const nextOk = ctx.period ? canNext(ctx.period, today) : entry.month < today.slice(0, 7);
  // R2: шапка месяца или периода — общий компонент (js/monthnav.js), вне карточки; в карточке — число и полоса
  // S2: стрелки — блоком у названия периода («Ноябрь 2026»), «?» — справка «Операций»; у экрана дня сам заголовок — день,
  // он стоит между стрелками
  const label = ctx.period ? periodTitle(ctx.period) : monthTitle(entry.month);
  const month = monthNav({ title: v.title, period: ctx.days ? '' : label, sub: v.period === label ? '' : v.period, word, canNext: nextOk, help: 'ops',
    names: ctx.period ? periodNames(ctx.period) : monthNames(entry.month),
    home: ctx.period ? periodHome(ctx.period, today, (p) => { entry.ctx = { ...ctx, period: p }; nav.focus('title'); loadOps(entry, nav); })
      : monthHome(entry.month, today, (m) => { entry.month = m; nav.focus('title'); loadOps(entry, nav); }),
    step: (dir) => { shift(dir); loadOps(entry, nav); } });
  return [month, h('section', { class: 'card pad stack' },
    // этап V: число траты — без красного («+N» выигрыша — зелёным); «сверх N» — словом в чернилах предупреждения;
    // полоса — как у строки лимита
    // L1 (критика r15, п. 2): вердикт дня — первым, над числом
    v.verdict ? h('p', { class: 'day-verdict' }, v.verdict) : null,
    h('div', { class: 'big' }, h('span', { class: v.tone === 'good' ? 'big-num good' : 'big-num' }, v.sum),
      // подпись — переносом по словам (big-of): у резерва она длинная — одной строкой раздувала страницу до 806 px
      h('span', { class: `${v.noteTone || (v.tone === 'bad' ? 'over-word' : 'muted')} big-of` }, v.note || 'RSD')),
    v.incomeNote ? h('p', { class: 'muted small day-income-note' }, v.incomeNote) : null,
    v.bar ? limitBar(v.bar) : null,
    // на чём сумма в норме (регулярная) — второй строкой вплотную к подписи
    h('div', { class: 'stack-0' }, h('div', { class: 'muted small head-sub' }, v.sub),
      v.basis ? h('div', { class: 'muted small basis' }, v.basis) : null,
      v.rate ? h('div', { class: 'muted small rate' }, v.rate) : null))];   // R-12: разница договорного платежа с нормой
}

function accountHead(entry, nav) {
  // решение 48: «Операции» счёта — плитка, имя, остаток на конец месяца списка (у текущего — сейчас, R-25), пришло и ушло
  const acc = entry.f.account;
  const name = (nav.accounts().find(([, a]) => a === acc) || [acc.split(':').pop()])[0];
  const bal = nav.balanceOf(acc, entry.month) || { name: name.charAt(0).toUpperCase() + name.slice(1), lines: [], tile: tileOf(acc, name) };
  const v = accountView(bal, entry.pages[0] || { count: 0 }, entry.month);
  return h('section', { class: 'card pad stack acct' },
    h('div', { class: 'acct-top' }, tile(v.tile, 40),
      h('div', { class: 'grow' }, h('h1', { class: 'acct-name', ...TITLE }, v.title), h('span', { class: 'muted small' }, v.sub)),
      v.lines.length ? h('div', { class: 'bal-amounts' }, h('span', { class: 'muted small' }, v.label),
        ...v.lines.map((l, i) => h('span', { class: i ? 'muted small' : 'num' }, l))) : null),
    v.flow.length ? h('div', { class: 'acct-flow' }, ...v.flow.map(([k, val]) => h('div', {},
      h('span', { class: 'muted small' }, k), h('span', { class: 'num' }, val)))) : null);
}

function toolbar(entry, nav) {
  const f = entry.f;
  const chip = (key, label, on, click, d) => h('button', { type: 'button', class: `chip-btn${on ? ' on' : ''}`,
    'aria-pressed': String(!!on), 'data-focus': key, ...(Array.isArray(label) ? { 'aria-label': label[0] } : {}),
  on: { click: () => { tap(); click(); } } }, d ? icon(d, 14) : null, ...(Array.isArray(label) ? [h('span', { class: 'chip-full' }, label[0]),
    h('span', { class: 'chip-short', 'aria-hidden': 'true' }, label[1])] : [label]));
  // снятый фильтр пропадает из ряда — фокус на «Фильтры»
  const off = (key) => () => { f[key] = key === 'flag' ? false : ''; nav.focus('filters'); loadOps(entry, nav); };
  const active = filters(nav.accounts()).flatMap((g) => g.chips.filter(([, v]) => v && f[g.key] === v)
    .map(([label]) => chip(`off:${g.key}`, label, true, off(g.key), ICONS.close)));
  if (f.flag) active.push(chip('off:flag', '«!»', true, off('flag'), ICONS.close));
  const find = (q) => { clearTimeout(entry.timer); entry.typed = q; f.q = q; loadOps(entry, nav); };
  const bits = searchBits(entry, nav, { run: (q) => { nav.focus('ops-q'); find(q); }, clear: () => { nav.focus('ops-q'); find(''); } });
  const search = h('label', { class: 'search' }, icon(ICONS.search, 18),
    h('input', { type: 'search', id: 'ops-q', 'data-focus': 'ops-q', placeholder: 'Где, что, товар', value: entry.typed ?? f.q, enterkeyhint: 'search',
      'aria-label': 'Поиск по операциям',
      on: { input: (e) => {
        entry.typed = e.target.value;                 // перерисовка во время запроса не вернёт старый текст
        bits.sync(entry.typed);
        clearTimeout(entry.timer);
        entry.timer = setTimeout(() => { f.q = entry.typed; loadOps(entry, nav); }, 350);
      }, keydown: (e) => searchKey(e, entry, find) } }), bits.x);
  // «Фильтры» — в строке поиска: месяц, «Фильтры» и «Переводы» в один ряд не помещались (ревью, 403 px из 358)
  // заголовок экрана — для диктора (critique 12.11, P2 № 4): на экране «Операции» уже есть вкладка; у счёта h1 — его имя
  const wideHead = entry.wide && f.q && !f.account;   // X2: поиск за всё время — не месяц: имя области, без стрелок
  const month = wideHead ? monthNav({ title: 'Все операции', sub: ALL_TIME, kicker: 'Операции', help: 'ops' }) : monthNav({ title: monthTitle(entry.month), kicker: f.account ? 'Счёт' : 'Операции', plain: !!f.account, help: f.account ? 'balances' : 'ops',
    names: monthNames(entry.month), home: monthHome(entry.month, nav.today(), (m) => { entry.month = m; entry.wide = false; nav.focus('title'); loadOps(entry, nav); }),
    canNext: entry.month < nav.today().slice(0, 7), step: (dir) => { entry.month = shiftMonth(entry.month, dir); entry.wide = false; loadOps(entry, nav); } });
  return h('div', { class: 'toolbar' }, month, h('div', { class: 'search-row' }, search,
    chip('filters', 'Фильтры', false, () => { entry.sheet = true; nav.focus('sheet'); nav.render(); entry.draft = entry.draft || { ...entry.f }; liveCount(entry, nav); }, ICONS.filter)),
    bits.panel,
    h('div', { class: 'chips wrap' },
      chip('transfers', ['Только переводы', 'Переводы'], f.transfers, () => { f.transfers = !f.transfers; loadOps(entry, nav); }, ICONS.transfer),
      ...active),
    found(entry, nav));
}

// S2: итог поиска — «12 операций · 4 560 RSD» из count и total ответа; видно и объявляется (data-say). Ничего не нашли —
// говорит пустой экран (emptyBody), не эта строка
// T2: и область поиска — «в ноябре» или «за всё время»; из месяца — «Искать за всё время» (поиск по годам без стрелок)
export function found(entry, nav) {
  const page = entry.pages[0];
  if (!entry.f.q || !page || !(page.count > 0) || entry.ctx) return null;
  const where = entry.wide ? ALL_TIME : inMonth(entry.month);
  // Y2: нашли позиции чеков — сервер даёт сумму чеков целиком, а не найденных позиций. Z4 (критика раунда 11, статус: «чеки
  // целиком 10 420» не отвечала про молоко): у каждого чека есть первая найденная позиция с суммой («молоко: MLEKO — 190») —
  // если она есть у всех, суммируем найденные строки; иначе «чеки целиком» и ссылка на историю цены
  const items = entry.pages.some((p) => p.days.some((d) => d.ops.some((o) => o.hit)));
  const count = plural(page.count, ['операция', 'операции', 'операций']);
  const q = entry.f.q.trim();
  const lines = items ? hitSum(entry.pages) : null;
  const text = (items ? (lines ? `${q}: ${plural(lines.count, ['покупка', 'покупки', 'покупок'])} на ${money(lines.sum)} RSD · ${where}`
    : `${plural(page.count, ['чек', 'чека', 'чеков'])} с «${q}» на ${foundSum(entry.pages, page)} — это весь чек, не только ${q} · ${where}`)
    : `${count} · ${foundSum(entry.pages, page)} · ${where}`).replace(/ (?=RSD)/, '\u00a0');
  return h('div', { class: 'found-row' }, h('p', { class: 'found small muted', 'data-say': text }, text),
    items && !lines ? h('button', { type: 'button', class: 'link found-price', 'data-focus': 'search-price', on: { click: () => {
      tap(); nav.push({ kind: 'price', q: { kind: q.toLowerCase() } }, 'search-price'); } } }, `История цены «${q.toLowerCase()}»`) : null,
    wideLink(entry, nav));
}

// Z4: сумма найденных строк — только когда загружены все операции и у каждой есть позиция с суммой («… — 190»)
function hitSum(pages) {
  if (pages.at(-1).next) return null;
  return hitOps(pages.flatMap((p) => p.days.flatMap((d) => d.ops)));
}
function hitOps(all) {
  const ops = all.filter((o) => o.kind === 'spend' && !o.correction);
  const nums = ops.map((o) => { const m = /\s[—–-]\s(-?\d[\d\s.,]*)\s*$/.exec(o.hit || ''); return m ? Number(m[1].replace(/\s/g, '').replace(',', '.')) : NaN; });
  if (!nums.length || nums.some((n) => !Number.isFinite(n))) return null;
  return { count: nums.length, sum: nums.reduce((t, n) => t + n, 0) };
}
// R13: сумма найденных строк за один день (день целиком в ответе); null — у какого-то чека суммы строки нет
const hitDay = (d) => { const r = hitOps(d.ops); return r ? r.sum : null; };

// X2: сумма итога по грамматике знаков: траты — число, деньги пришли — «возврат +N» словами; смесь — оба числа.
// Смесь видна, только когда загружены все операции (нет next); иначе — чистый итог ответа
function foundSum(pages, page) {
  const rows = pages.flatMap((p) => p.days.flatMap((d) => d.ops)).filter((o) => o.kind === 'spend' && !o.correction);
  const back = rows.filter((o) => o.rsd < 0).reduce((s, o) => s - o.rsd, 0);
  const spent = rows.filter((o) => o.rsd > 0).reduce((s, o) => s + o.rsd, 0);
  if (!pages.at(-1).next && back > 0 && spent > 0) return `потрачено ${money(spent)} · возврат +${money(back)}\u00a0RSD`;
  return page.total < 0 ? `возврат +${money(-page.total)} RSD` : `${money(page.total)} RSD`;
}

function wideLink(entry, nav) {
  return h('button', { type: 'button', class: 'link found-wide', 'data-focus': 'search-wide', on: { click: () => {
    tap(); entry.wide = !entry.wide; nav.focus('search-wide'); loadOps(entry, nav); } } },
  entry.wide ? `Только ${inMonth(entry.month)}` : `Искать ${ALL_TIME}`);
}

// живое число на «Показать»: запрос с выбранными в листе фильтрами, count из ответа; быстрая смена выбора — ответ на
// прежний отбрасываем (ключ). Мак молчит — кнопка остаётся «Показать»
const LIVE_DELAY = 250;
const liveKey = (d) => JSON.stringify([d.account, d.who, d.source, !!d.flag, !!d.transfers, d.q || '']);

function liveCount(entry, nav) {
  clearTimeout(entry.liveTimer);
  if (!nav.get || !entry.draft) return;
  const draft = entry.draft;
  const key = liveKey(draft);
  entry.liveTimer = setTimeout(async () => {
    const r = await nav.get(query(entry, nav.today(), null, draft));
    if (!entry.sheet || entry.draft !== draft || liveKey(draft) !== key || !r.data || typeof r.data.count !== 'number') return;
    entry.live = { key, n: r.data.count };
    nav.render();
  }, LIVE_DELAY);
  if (entry.liveTimer.unref) entry.liveTimer.unref();
}

// W2: лист не показывает всё сразу — первые кошельки и «Ещё N»; «Источник» свёрнут, на строке — выбранное. Выбранное
// из скрытых остаётся на виду
const TREND = ['M3 17l6-6 4 4 8-8', 'M15 7h6v6'];   // Y2: «история цены» — линия вверх
const SHOWN_WALLETS = 3;   // Y2: «все» и три кошелька
function filterGroup(g, entry, draft, nav) {
  const fold = entry.fold || (entry.fold = {});
  const chipBtn = ([label, v]) => h('button', { type: 'button',
    class: `chip-btn${draft[g.key] === v ? ' on' : ''}`, 'aria-pressed': String(draft[g.key] === v), 'data-focus': `f:${g.key}:${v}`,
    on: { click: () => { tap(); draft[g.key] = v; nav.render(); liveCount(entry, nav); } } },
  g.key === 'account' && v ? tile(tileOf(v, label), 18) : null, label);
  const group = (children) => h('div', { class: 'stack-s', role: 'group', 'aria-labelledby': `fg-${g.key}` }, ...children);
  const toggle = (key, text, aria) => h('button', { type: 'button', class: 'link fold-btn', 'data-focus': `fold:${key}`, 'aria-expanded': String(!!fold[key]),
    ...(aria ? { 'aria-label': aria } : {}), on: { click: () => { tap(); fold[key] = !fold[key]; nav.focus(`fold:${key}`); nav.render(); } } }, text);
  if (g.key === 'source') {
    const chosen = (g.chips.find((c) => c[1] === draft.source && c[1]) || [])[0];
    return group([h('button', { type: 'button', class: 'fold-head', id: `fg-${g.key}`, 'data-focus': 'fold:source', 'aria-expanded': String(!!fold.source),
      on: { click: () => { tap(); fold.source = !fold.source; nav.focus('fold:source'); nav.render(); } } },
    h('span', { class: 'muted small' }, g.label), chosen ? h('span', { class: 'small' }, ` · ${chosen}`) : null,
    icon(fold.source ? ICONS.up : ICONS.down, 14)),
    fold.source ? h('div', { class: 'chips wrap' }, ...g.chips.map(chipBtn)) : null]);
  }
  let chips = g.chips;
  let rest = 0;
  if (g.key === 'account' && chips.length > SHOWN_WALLETS + 1 && !fold.account) {
    const head = chips.slice(0, SHOWN_WALLETS + 1);   // «все» и три кошелька
    const keep = chips.slice(SHOWN_WALLETS + 1).filter((c) => c[1] && c[1] === draft.account);
    rest = chips.length - head.length - keep.length;
    chips = [...head, ...keep];
  }
  return group([h('span', { class: 'muted small', id: `fg-${g.key}` }, g.label),
    h('div', { class: 'chips wrap' }, ...chips.map(chipBtn), rest ? toggle('account', `Ещё ${rest}`) : null)]);
}

function sheet(entry, nav) {
  const draft = entry.draft || (entry.draft = { ...entry.f });
  const close = () => { entry.sheet = false; entry.draft = null; nav.focus('filters'); nav.render(); };
  // R2: число выбранных фильтров — на кнопке (сколько записей, лист не знает: список считает сервер после «Показать»)
  const active = ['account', 'who', 'source'].filter((k) => draft[k]).length + (draft.flag ? 1 : 0);
  const live = entry.live && entry.live.key === liveKey(draft) ? entry.live.n : null;
  return h('div', { class: 'sheet-back', on: { click: (e) => { if (e.target === e.currentTarget) close(); } } },
    h('div', { class: 'sheet', ...DIALOG, 'aria-label': 'Фильтры' },
      h('div', { class: 'row' }, h('h2', {}, 'Фильтры'),
        h('div', { class: 'row' },
          h('button', { type: 'button', class: 'link', 'data-focus': 'sheet:reset', on: { click: () => {
            tap(); Object.assign(draft, { account: '', who: '', source: '', flag: false }); nav.render(); liveCount(entry, nav); } } }, 'Сбросить'),
          h('button', { type: 'button', class: 'link', 'data-focus': 'sheet:close', on: { click: () => { tap(); close(); } } }, 'Закрыть'))),
      // группа чипов подписана (critique 12.11, P2 № 4): иначе диктор слышит три «все» подряд без имени группы
      ...filters(nav.accounts()).map((g) => filterGroup(g, entry, draft, nav)),
      h('label', { class: 'toggle' }, h('span', {}, FLAG),
        h('input', { type: 'checkbox', checked: draft.flag, 'data-focus': 'sheet:flag', on: { change: (e) => { draft.flag = e.target.checked; liveCount(entry, nav); } } })),
      h('button', { type: 'button', class: 'button', 'data-focus': 'sheet:show', on: { click: () => {
        tap(); clearTimeout(entry.liveTimer); entry.f = { ...draft }; entry.sheet = false; entry.draft = null; nav.focus('filters'); loadOps(entry, nav); } } },
      live != null ? showOps(live) : active ? `Показать · ${plural(active, ['фильтр', 'фильтра', 'фильтров'])}` : 'Показать')));
}

// key — ключ фокуса «Повторить»: под списком (М14) — тот же, что у «Показать ещё», фокус остаётся внизу (R-18)
export function failBody(kind, entry, nav, retry, key = 'retry') {
  // М2: Мак молчит — холст 6.2 со ссылкой на снимок; fin ответил отказом или ошибкой (entry.fail) — его словами, без
  // снимка: Мак не спит
  if (entry.fail !== 'refused' && entry.fail !== 'fault') return offlineBody(kind, entry, nav, retry, key);
  const s = screen(entry.fail, entry.error);
  if (entry.fail === 'fault') { s.title = lost(kind); s.text = faultText(loadOf(kind)); }   // T3: заголовок — что не загрузилось; Z7: текст — что сломалось
  const text = kind === 'card' && entry.status === 404 ? `${s.text} Её могли удалить или\u00a0заменить.` : s.text;   // без висячего слова
  // R-19: отказ fin — действие по месту (js/refused.js): повтор дал бы тот же отказ; ошибка fin — «Повторить»
  const step = entry.fail === 'refused' ? refusedStep(kind, entry,
    { today: nav.today(), under: nav.under ? nav.under() : null, more: key === 'ops-more' }) : null;
  const act = entry.fail !== 'refused' ? h('button', { type: 'button', class: 'button', 'data-focus': key,
    on: { click: () => { tap(); retry(); } } }, 'Повторить')
    : step ? h('button', { type: 'button', class: 'button', 'data-focus': key,
      on: { click: () => { tap(); onRefused(step, kind, entry, nav, retry); } } }, step.label) : null;
  return h('div', { class: 'empty', 'data-say': `${s.title}. ${text}` }, h('h2', {}, s.title), h('p', { class: 'muted' }, text), act,
    detailNode(s.detail, isFamily(nav)));
}

// действие по месту у отказа (R-19): «Назад»; следующие 50 — список с начала; иначе меняем месяц, период или фильтры
// экрана и грузим его заново (retry читает их из entry)
function onRefused(step, kind, entry, nav, retry) {
  if (step.act === 'back') return nav.back();
  nav.focus('title');
  if (step.act === 'reload') return loadOps(entry, nav);
  if (step.act === 'all') {
    entry.ctx = null;
    entry.f = newOps(entry.month).f;
    entry.typed = '';
  } else if (kind === 'cats') {
    entry.period = periodOf('month', nav.today());
    if (!entry.cat) nav.savePeriod(entry.period);
  } else {
    entry.month = nav.today().slice(0, 7);
  }
  return retry();
}

export function offlineBody(kind, entry, nav, retry, key = 'retry') {
  // холст 6.2: Мак молчит — «Повторить» и ссылка на снимок «Здоровья» (операций и категорий в снимке нет)
  const o = offline(kind, nav.hasSnap);
  return h('div', { class: 'empty', 'data-say': `${o.title}. ${o.text}` }, h('h2', {}, o.title), h('p', { class: 'muted' }, o.text),
    h('button', { type: 'button', class: 'button', 'data-focus': key, on: { click: () => { tap(); retry(); } } }, 'Повторить'),
    o.link ? h('button', { type: 'button', class: 'link', 'data-focus': 'snapshot', on: { click: () => nav.snapshot() } }, o.link) : null,
    detailNode(entry.error, isFamily(nav)));
}

// R-14 (ревью 26.11): пустой список — правдой о своём месте; у поиска — «Очистить поиск» (фокус — на заголовок: поле
// скрипт не фокусирует, иначе откроется клавиатура телефона)
function emptyBody(entry, nav) {
  const ctx = entry.ctx;
  const g = ctx && ctx.params && ctx.params.regular && nav.health
    ? gaugeOf(ctx.params.regular, nav.health(entry.month), nav.budget ? nav.budget(entry.month) : null) : null;
  const v = emptyView(entry, g, nav.today());
  return h('div', { class: 'empty', 'data-say': entry.f.q ? v.title : null }, h('h2', {}, v.title), v.text ? h('p', { class: 'muted' }, v.text) : null,
    v.clear ? h('button', { type: 'button', class: 'button', 'data-focus': 'clear-q', on: { click: () => {
      tap(); entry.f.q = ''; entry.typed = ''; entry.wide = false; nav.focus('title'); loadOps(entry, nav); } } }, 'Очистить поиск') : null,
    v.reset ? h('button', { type: 'button', class: v.clear ? 'link' : 'button', 'data-focus': 'reset-f', on: { click: () => {
      tap(); Object.assign(entry.f, { transfers: false, account: '', who: '', source: '', flag: false }); entry.wide = false; nav.focus('title');
      loadOps(entry, nav); } } }, v.clear ? 'Сбросить фильтры' : 'Показать все операции') : null,
    v.clear && !entry.wide ? wideLink(entry, nav) : null);
}

// T2: легенда значков — одна тихая строка над списком, где они есть: «🔁 регулярная · 📌 обязательная». Значок — для глаз
// (aria-hidden), слово — всем; название справки — «Что значит?» (пока справку не открывали). На экране регулярной её нет
const LEGEND = [['regular', '🔁', 'регулярная'], ['mandatory', '📌', 'обязательная']];
function marksBlock(entry, nav) {
  if (entry.ctx && entry.ctx.params && entry.ctx.params.regular) return null;
  const ops = days(entry).flatMap((d) => d.ops.flatMap((o) => [o, ...(o.group || [])]));
  const used = LEGEND.filter(([k]) => ops.some((o) => o[k]));
  if (!used.length) return null;
  const items = used.flatMap(([, glyph, word], i) => [i ? ' · ' : '', h('span', { 'aria-hidden': 'true' }, glyph), ` ${word}`]);
  const hint = nav.marksHidden && nav.marksHidden() ? null : [' · ', term('marks', 'что значит?')];
  return h('p', { class: 'marks-hint small', 'data-say': null }, ...items, hint);
}

// T3: значки — глазам, слова — диктору (раньше эмодзи читались названиями картинок)
export const marksHint = () => term('marks', 'Значки ', h('span', { 'aria-hidden': 'true' }, '🔁 📌'),
  h('span', { class: 'sr' }, 'регулярных и обязательных трат'), ' — что значат?');

export function opsScreen(entry, nav) {
  const list = days(entry);
  // категория в строке не нужна только на экране категории, лимита, регулярной; у экрана дня (R-2) — нужна: значок
  // метки стоит после неё (R-3)
  const params = (entry.ctx && entry.ctx.params) || {};
  const last = entry.pages[entry.pages.length - 1];
  const itemSearch = !!entry.f.q && !entry.ctx && entry.pages.some((p) => p.days.some((d) => d.ops.some((o) => o.hit)));
  let body;
  if (entry.error && !entry.pages.length) {
    body = failBody('ops', entry, nav, () => loadOps(entry, nav));
  } else if (!entry.pages.length) {
    body = h('div', { class: 'stack', 'aria-busy': 'true', 'aria-label': 'Загрузка' },
      ...[1, 2, 3].map(() => h('section', { class: 'card', style: { height: '160px' } })));
  } else if (!list.length) {
    body = emptyBody(entry, nav);
  } else {
    // «Обмен валюты»: день выигрыша или потери — цвет итога даёт класс дня (style.css)
    body = h('div', { class: 'stack' }, marksBlock(entry, nav), ...list.map((d) => h('div', { class: d.fx ? `day ${d.sum < 0 ? 'gain' : 'loss'}` : 'day' },
      dayHead(d, !!(entry.ctx && entry.ctx.days), entry.wide ? nav.today().slice(0, 4) : null, itemSearch ? hitDay(d) : undefined),
      h('section', { class: 'card list' }, ...d.ops.map((op, i) => opLine(opRow(op, { inCategory: !!(params.cat || params.limit || params.regular),
        account: entry.ctx ? '' : entry.f.account, bare: !!params.regular }), nav,
        { expanded: entry.expanded, key: groupKey(d, i, op) }))))),
    // М14: следующие 50 не пришли — под списком тот же вид ошибки (М2) и «Повторить»; кнопки «Показать ещё» нет —
    // подгрузка при прокрутке не повторяет запрос сама (было: ошибка молчала, список прежний)
    last && last.next && entry.error ? failBody('ops', entry, nav, () => loadOps(entry, nav, true), 'ops-more')
      : last && last.next ? h('button', { type: 'button', class: 'more card', disabled: entry.loading, 'data-focus': 'ops-more',
        on: { click: () => { tap(); loadOps(entry, nav, true); } } }, entry.loading ? 'Загружаю…' : 'Показать ещё') : null);
  }
  const top = entry.ctx ? [head(entry, nav), pinToggle(entry, nav)] : [entry.f.account ? accountHead(entry, nav) : null, toolbar(entry, nav)];
  const screen = h('div', { class: 'screen with-tabs' }, top, body,
    entry.sheet ? sheet(entry, nav) : null);
  const more = screen.querySelector('.more');
  if (more && 'IntersectionObserver' in globalThis) {           // долистали до конца — следующие 50 сами
    const seen = new IntersectionObserver((xs) => { if (xs.some((x) => x.isIntersecting)) { seen.disconnect(); loadOps(entry, nav, true); } });
    seen.observe(more);
  }
  return screen;
}

export async function loadCard(entry, nav) {
  const mine = (entry.seq = (entry.seq || 0) + 1);   // М1: поздний ответ прежней загрузки карточку не трогает
  if (!entry.data && entry.error) { entry.error = null; nav.render(); }   // «Повторить» (М6): скелет, пока ждём
  const r = await nav.get(`/api/tx/${encodeURIComponent(entry.ref)}`);
  if (mine !== entry.seq) return;
  if (r.error === 'stale' || r.error === 'stranger') return nav.problem(r.error);
  entry.data = r.data || null;
  [entry.error, entry.fail] = r.error ? [r.detail || r.error, r.error] : [null, null];
  entry.status = r.status || null;                // 404 — операции нет: её могли удалить или заменить (R-19)
  const waiting = nav.queued(entry.ref);          // смена ждёт в очереди с прошлого раза (холст card-error)
  // R-23: и после нового открытия — «Отменить» (было без него)
  if (waiting.length && !entry.notice) entry.notice = { tone: 'warn', text: result({ error: 'down' }, waiting[0]).text, cancel: waiting[0].id };
  nav.render();
}

const names = (card) => {
  const m = new Map((card.change ? card.change.choices : []).map((c) => [c.account, c.name]));
  return (a) => m.get(a) || a.split(':').pop().toLowerCase();
};

async function submit(entry, nav, to) {
  // одно нажатие — одна смена: кнопка «Меняем…» не нажимается, id нажатия защищает и от повтора из очереди
  const p = entry.picker;
  if (!p || p.saving) return;
  p.saving = true;
  nav.render();
  if (p.items) return sendMany(entry, nav, p.items.map((n) => ({ n, to })), false);
  await send(entry, nav, job(entry.data, to, { n: p.item }));
}

const POS = ['позиция', 'позиции', 'позиций'];
// L2: несколько позиций — по одной, тем же вызовом и теми же правилами, что одиночная смена: свой id у каждой, ответ «не
// отвечает» — в очередь (и остальные туда же, без запросов), отказ — остановка. «Отменить» возвращает все сделанные.
// list — [{ n, to }]; задание строится перед каждым запросом из свежей карточки (прежняя категория — как её видит сервер)
async function sendMany(entry, nav, list, undoing) {
  const p = entry.picker;
  const total = list.length;
  const done = [];
  const waiting = [];
  let stop = null;
  for (let i = 0; i < total; i += 1) {
    const { n, to } = list[i];
    const j = job(entry.data, to, { n });
    if (waiting.length) { waiting.push(j); continue; }
    if (p) { p.progress = i + 1; nav.render(); }
    const r = await nav.post(jobPath(j), jobBody(j));
    if (r.error === 'stale' || r.error === 'stranger') return nav.problem(r.error);
    const res = result(r, j, names(entry.data));
    if (res.kind === 'done') { entry.data = r.data.card; done.push(j); } else if (res.kind === 'queued') waiting.push(j);
    else { stop = res; break; }
  }
  entry.picker = null;
  entry.multi = null;
  entry.changed = null;
  nav.focus('multi');
  const to = done.length ? done[0].toName : '';
  const same = done.every((j) => j.toName === to);
  if (waiting.length) {
    let ok = true;
    for (const j of waiting) ok = (await nav.enqueue(j)) && ok;
    entry.notice = ok ? { tone: 'warn', text: `${done.length ? `Сменили ${done.length} из ${total}. ` : ''}Капуста не отвечает: ${plural(waiting.length, POS)} в очереди, уйдут сами при следующем открытии.` }
      : { tone: 'bad', text: 'Капуста не отвечает, а очередь смен заполнена. Смените, когда Мак проснётся.' };
  } else if (stop) {
    entry.notice = { tone: 'bad', text: `Сменили ${done.length} из ${total}. ${stop.text}` };
  } else {
    entry.notice = { tone: 'good', text: undoing ? `Вернули ${plural(done.length, POS)}.`
      : `Сменили ${plural(done.length, POS)} на «${to}». Остальной чек не тронут. Капуста написала в чат.` };
  }
  if (done.length) {
    if (!undoing && same) {
      entry.notice.undo = { batch: done.map((j) => ({ n: j.n, to: j.was })), label: `${plural(done.length, POS)}: → ${to}` };
      arm(entry.notice, nav.later || setTimeout, () => nav.render());
    }
    nav.changed();
  }
  nav.render();
}

async function send(entry, nav, j, undoing = false) {
  // смена ушла на сервер (из листа или «Повторить» у плашки) -> итог плашкой над карточкой
  const r = await nav.post(jobPath(j), jobBody(j));
  if (r.error === 'stale' || r.error === 'stranger') return nav.problem(r.error);
  const res = result(r, j, names(entry.data));
  entry.picker = null;
  nav.focus(j.n == null ? 'recat' : `item:${j.n}`);
  if (res.kind === 'done') {
    entry.data = r.data.card;
    entry.notice = { tone: 'good', text: res.text };
    const undo = undoing ? null : undoOf(j);
    if (undo) { entry.notice.undo = undo; arm(entry.notice, nav.later || setTimeout, () => nav.render()); }
    if (j.n != null) entry.changed = { n: j.n, text: `${j.from} → ${j.toName}` };
    nav.changed();
  } else if (res.kind === 'queued') {
    const ok = await nav.enqueue(j);
    entry.notice = ok ? { tone: 'warn', text: res.text, cancel: j.id }
      : { tone: 'bad', text: 'Капуста не отвечает, а очередь смен заполнена. Смените, когда Мак проснётся.' };
  } else if (res.kind === 'fault') {
    // Капуста ошиблась (5xx со словами fin, тело не прочитать): Мак на связи — не в очередь; «Повторить» шлёт ту же
    // смену с тем же id — сервер не применит её дважды
    entry.notice = { tone: 'bad', text: res.text, detail: r.detail, retry: j };
  } else {
    entry.notice = { tone: res.kind === 'conflict' ? 'warn' : 'bad', text: res.text };
    if (res.kind === 'conflict') return loadCard(entry, nav);
  }
  nav.render();
}

function notice(entry, nav) {
  // холст card-done / card-item-done / card-error: итог смены над карточкой
  const n = entry.notice;
  if (!n) return null;
  const cancel = n.cancel ? h('button', { type: 'button', class: 'link', 'data-focus': 'notice:cancel', on: { click: async () => {
    tap(); await nav.unqueue(n.cancel); entry.notice = null; nav.focus(entry.data.change ? 'recat' : 'title'); nav.render(); } } },
  'Отменить') : null;
  const again = n.retry ? h('button', { type: 'button', class: 'link', 'data-focus': 'notice:retry', disabled: !!n.busy,
    on: { click: () => { tap(); if (n.busy) return; n.busy = true; nav.render(); send(entry, nav, n.retry); } } },
  n.busy ? 'Меняем…' : 'Повторить') : null;
  // диктор слышит итог из своей живой зоны (data-say), а не перечитывает экран; код ответа — только мелко на экране
  const undo = n.undo ? h('button', { type: 'button', class: 'link', 'data-focus': 'notice:undo', on: { click: () => {
    tap(); const u = n.undo; delete n.undo;
    if (u.batch) { nav.focus('multi'); sendMany(entry, nav, u.batch, true); return; }
    nav.focus(u.n == null ? 'recat' : `item:${u.n}`);
    send(entry, nav, job(entry.data, u.to, { n: u.n }), true); } } }, 'Отменить') : null;
  return h('div', { class: `offline notice ${n.tone}`, 'data-say': n.text, role: n.undo ? 'status' : null },
    h('span', { class: 'offline-text' }, n.undo ? h('span', { class: 'undo-what', style: { display: 'block' } }, n.undo.label) : null, n.text, detailNode(n.detail, isFamily(nav), { block: true })),
    cancel, again, undo);
}

// правка 3 (ui-ux-pro-max, 13.11): у траты под суммой — только дата; категория, кошелёк (у простой траты) и кто записал —
// строками «название — значение», каждый по одному разу
function factsCard(entry, nav, v) {
  const card = entry.data;
  const waiting = nav.queued(card.ref).find((j) => j.n == null);
  const c = category(card, waiting);
  const kv = (key, ...rest) => h('div', { class: 'line kv' }, h('span', { class: 'kv-key muted small' }, key), ...rest);
  return h('section', { class: 'card list' },
    kv('Категория', h('span', { class: 'grow' }, h('span', { class: c.queued ? 'muted' : '' }, c.text),
      c.why ? h('span', { class: 'muted small why' }, c.why) : null),
    c.queued ? h('span', { class: 'mark secret' }, 'в очереди') : null,
    c.can ? h('button', { type: 'button', class: 'link', 'data-focus': 'recat', on: { click: () => {
      tap(); entry.picker = { item: null, q: '', chosen: null, all: false, group: null, from: 'recat' }; nav.focus('sheet');
      nav.render(); } } }, 'Сменить', icon(ICONS.right, 14)) : null),
    v.wallet ? kv(v.wallet.label, h('span', { class: 'grow kv-val' }, tile(v.wallet.tile, 22), v.wallet.name)) : null,
    kv(v.who.label, h('span', { class: 'grow' }, v.who.value)));
}

// R-4: строка метки — переход на операции регулярной (обязательной) за месяц операции, с её градусником в шапке
function apartCard(entry, nav, c) {
  if (!c.apart.length) return null;
  const month = entry.data.date.slice(0, 7);
  return h('section', { class: 'card list' }, ...c.apart.map((a) => h('button', { type: 'button', class: 'line op',
    'data-focus': `apart:${a.kind}`, on: { click: () => { tap(); nav.push(newOps(month, { title: a.name.charAt(0).toUpperCase()
      + a.name.slice(1), params: { regular: a.name }, limitWord: 'В норме' })); } } },
  h('span', { class: 'grow' }, h('span', {}, h('span', { 'aria-hidden': 'true' }, a.glyph), ` ${a.word} · ${a.name}`),
    a.why ? h('span', { class: 'muted small' }, a.why) : null), icon(ICONS.right, 16))));
}

// L2: выбор нескольких позиций — одна кнопка «Сменить категорию (N)» открывает тот же лист
function batchBar(entry, nav) {
  const sel = entry.multi.sel;
  if (!sel.length) return h('p', { class: 'muted small batch-hint', 'data-say': null }, 'Отметьте позиции, у которых меняется категория');
  return h('button', { type: 'button', class: 'button batch-go', 'data-focus': 'batch-go', on: { click: () => {
    tap(); entry.picker = { item: null, items: [...sel], q: '', chosen: null, all: false, group: null, from: 'batch-go' };
    nav.focus('sheet'); nav.render(); } } }, `Сменить категорию (${sel.length})`);
}

function pickerSheet(entry, nav) {
  // холст card-picker / card-item: «Часто», поиск, «Все категории», «Сменить на …»; позиция — только она
  const p = entry.picker;
  const card = entry.data;
  const v = picker(card, p);
  const close = () => { entry.picker = null; nav.focus(p.from); nav.render(); };
  const choice = (c) => h('button', { type: 'button', class: `line op choice${c.on ? ' on' : ''}`,
    'aria-pressed': String(c.on), 'data-focus': `cat:${c.account}`, on: { click: () => { tap(); p.chosen = c.account; nav.render(); } } },
  h('span', { class: 'grow' }, h('span', {}, cap(c.name))), c.hint ? h('span', { class: 'muted small' }, c.hint) : null);
  const it = p.item == null ? null : card.receipt.items[p.item];
  // решение 39: «Все категории» — верхние; категория с подкатегориями открывает их, первой — она сама
  const group = (g) => (g.subs ? h('button', { type: 'button', class: `line op choice${g.on ? ' on' : ''}`,
    'aria-label': `${cap(g.name)}${g.hint ? `, ${g.hint}` : ''}: подкатегории, ${g.subs + 1}`, 'data-focus': `catg:${g.account}`,
    on: { click: () => { tap(); p.group = g.account; nav.focus('cats-back'); nav.render(); } } },
  h('span', { class: 'grow' }, h('span', {}, cap(g.name)), g.hint ? h('span', { class: 'muted small' }, g.hint) : null),
  h('span', { class: 'muted small' }, plural(g.subs, ['подкатегория', 'подкатегории', 'подкатегорий'])), icon(ICONS.right, 16)) : choice(g));
  let lists;
  if (p.group && v.subs) {
    lists = [h('button', { type: 'button', class: 'link back-link', 'data-focus': 'cats-back', on: { click: () => {
      tap(); nav.focus(`catg:${p.group}`); p.group = null; nav.render(); } } },
      icon(ICONS.left, 16), 'Все категории'), h('div', { class: 'muted small' }, v.groupTitle),
    h('section', { class: 'card list' }, ...v.subs.map(choice))];
  } else if (v.often) {
    lists = [h('div', { class: 'muted small' }, 'Часто'), h('section', { class: 'card list' }, ...v.often.map(choice)),
      h('button', { type: 'button', class: 'link', 'aria-expanded': String(p.all), 'data-focus': 'cats-all',
        on: { click: () => { tap(); p.all = !p.all; nav.render(); } } }, p.all ? v.allOpenLabel : v.allLabel),
      p.all ? h('section', { class: 'card list' }, ...v.groups.map(group)) : null];
  } else {
    lists = [v.all.length ? h('section', { class: 'card list' }, ...v.all.map(choice))
      : h('p', { class: 'muted small' }, 'Такой категории нет')];
  }
  // решение 37: в листе позиции сверху — «История цены» (холст card-item)
  const price = it ? h('button', { type: 'button', class: 'line op card price-row', 'data-focus': 'price', on: { click: () => {
    tap(); entry.picker = null; nav.push({ kind: 'price', q: itemPrice(card, p.item) }, p.from); } } },
  h('span', { class: 'grow' }, h('span', {}, 'История цены'), h('span', { class: 'muted small' }, 'по чекам всех сетей')),
  icon(ICONS.right, 16)) : null;
  return h('div', { class: 'sheet-back', on: { click: (e) => { if (e.target === e.currentTarget) close(); } } },
    h('div', { class: 'sheet', ...DIALOG, 'aria-label': v.title },
      // L2: список прокручивается над кнопкой, а не под ней: первый экран листа не прячет строку за липкой кнопкой
      h('div', { class: 'sheet-body' },
      h('div', { class: 'row' }, h('h2', {}, v.title),
        h('button', { type: 'button', class: 'link', 'data-focus': 'sheet:cancel', on: { click: () => { tap(); close(); } } }, 'Отмена')),
      it ? h('p', { class: 'muted small' }, [`${money(it.total)} RSD`, card.where, it.kind ? `вид «${it.kind}»` : '']
        .filter(Boolean).join(' · ')) : null,
      // T2: последствие — над списком: липкая кнопка внизу закрывала его (item) и о целом чеке молчала
      it ? h('p', { class: 'recat-note small' }, 'Меняется только эта позиция — и в следующих чеках с ней. Весь чек — «Сменить» в строке «Категория».')
        : v.note ? h('p', { class: 'recat-note small', 'data-say': v.note }, v.note) : null,
      price,
      h('label', { class: 'search' }, icon(ICONS.search, 18),
        h('input', { type: 'search', id: 'cat-q', 'data-focus': 'cat-q', placeholder: 'Найти категорию', value: p.q, 'aria-label': 'Найти категорию',
          on: { input: (e) => { p.q = e.target.value; nav.render(); } } })),
      ...lists),
      h('button', { type: 'button', class: 'button', disabled: v.button.disabled || p.saving,
        'data-focus': 'sheet:submit', 'data-focus-alt': 'sheet', on: { click: () => { tap(); submit(entry, nav, p.chosen); } } },
        p.saving ? (p.progress ? `Меняем… ${p.progress} из ${p.items.length}` : 'Меняем…') : v.button.label)));
}

function openTax(link) {
  // М9: только https://suf.purs.gov.rs/ — через Telegram; старый клиент — окном браузера
  const url = taxLink(link);
  if (!url) return;
  try { tg.openLink(url); } catch { window.open(url, '_blank', 'noopener'); }
}

export function cardScreen(entry, nav) {
  if (!entry.data) {
    // М6: карточка не открылась — тот же вид, что у экранов (М2), и «Повторить» — новая загрузка карточки
    return h('div', { class: 'screen' }, entry.error ? failBody('card', entry, nav, () => loadCard(entry, nav))
      : h('section', { class: 'card', style: { height: '220px' }, 'aria-busy': 'true' }));
  }
  const c = cardView(entry.data);
  const r = c.row;
  const [bigNum, bigUnit] = splitSum(r.amount);
  const canItems = !!entry.data.change;
  const spend = entry.data.kind === 'spend';
  const waitingItems = new Set(nav.queued(entry.data.ref).filter((j) => j.n != null).map((j) => j.n));
  const eff = itemCats(entry.data);   // K1: категория позиции — из чека, а «без категории» в архиве — из проводок записи
  const item = (it, n) => {
    const changed = entry.changed && entry.changed.n === n;
    const asLedger = eff[n] && eff[n].ledger;
    const sub = changed ? entry.changed.text : waitingItems.has(n) ? `${it.sub} · в очереди`
      : [it.line, it.sub].filter(Boolean).join(' · ');
    const kids = [h('span', { class: 'grow' }, h('span', {}, it.name),
      h('span', { class: `small ${changed ? 'good' : 'muted'}` }, sub)), h('span', { class: 'nowrap' }, it.value), icon(ICONS.right, 16)];
    if (!canItems) {   // сменить нельзя — тап сразу открывает историю цены (решение 37)
      return h('button', { type: 'button', class: 'line op', 'data-focus': `item:${n}`,
        on: { click: () => { tap(); nav.push({ kind: 'price', q: itemPrice(entry.data, n) }); } } }, ...kids);
    }
    // Z5 (критика раунда 11, узнавание: шеврон читался переходом, значок без подписи — загадкой): категория позиции — чип
    // «хозяйство ▾» (меняет категорию), «цена» со значком — история цены; строка сама ничего не открывает
    const cat = (eff[n] && eff[n].cat) || it.cat || 'категория';
    if (entry.multi) {   // L2: «Выбрать несколько» — позиция становится флажком; чип категории и «цена» на это время скрыты
      const on = entry.multi.sel.includes(n);
      return h('button', { type: 'button', class: `line op item-pick${on ? ' on' : ''}`, role: 'checkbox', 'aria-checked': String(on),
        'aria-label': `${it.name}, ${it.value}, ${cat}`, 'data-focus': `pick:${n}`,
        on: { click: () => { tap(); entry.multi.sel = on ? entry.multi.sel.filter((x) => x !== n) : [...entry.multi.sel, n].sort((x, y) => x - y);
          nav.focus(`pick:${n}`); nav.render(); } } },
      h('span', { class: 'pick-box', 'aria-hidden': 'true' }, on ? icon('M5 12.5l4.5 4.5L19 7', 16) : null),
      // M3: категория позиции видна и при выборе — серым чипом, без нажатия
      h('span', { class: 'grow' }, h('span', {}, it.name), h('span', { class: 'small muted pick-sub' },
        h('span', { class: 'cat-chip' }, cat), sub ? h('span', {}, sub) : null)), h('span', { class: 'nowrap' }, it.value));
    }
    return h('div', { class: `item-row${changed ? ' changed' : ''}` },
      h('div', { class: 'line item-main' }, h('span', { class: 'grow' }, h('span', {}, it.name),
        h('span', { class: `small ${changed ? 'good' : 'muted'}` }, sub)), h('span', { class: 'nowrap' }, it.value)),
      h('div', { class: 'item-actions' },
        h('button', { type: 'button', class: 'item-cat', 'data-focus': `item:${n}`, 'aria-label': `Категория «${it.name}»: ${cat}${asLedger ? ', как в записи' : ''}. Сменить`,
          on: { click: () => { tap(); entry.picker = { item: n, q: '', chosen: null, all: false, group: null, from: `item:${n}` };
            nav.focus('sheet'); nav.render(); } } }, h('span', {}, cat), h('span', { 'aria-hidden': 'true' }, ' ▾')),
        h('button', { type: 'button', class: 'item-price', 'data-focus': `price:${n}`, 'aria-label': `История цены «${it.name}»`,
          on: { click: () => { tap(); nav.push({ kind: 'price', q: itemPrice(entry.data, n) }, `price:${n}`); } } },
        h('span', {}, 'цена'), icon(TREND, 16))));
  };
  return h('div', { class: 'screen' },
    notice(entry, nav),
    h('section', { class: 'card pad stack' },
      h('div', { class: 'op-where' }, h('h1', { class: 'card-title', ...TITLE }, c.title),
        ...c.marks.map(mark)),
      c.what ? h('p', { class: 'muted' }, c.what) : null,
      h('div', { class: 'big' }, h('span', { class: `big-num${r.gray ? ' muted' : r.income ? ' good' : ''}` }, bigNum),
        bigUnit ? h('span', { class: 'muted' }, bigUnit) : null, r.amountSub ? h('span', { class: 'muted' }, r.amountSub) : null),
      r.note ? h('div', { class: `small ${r.noteTone}` }, r.note) : null,
      h('div', { class: 'muted small' }, spend ? c.when : `${r.sub ? `${r.sub} · ` : ''}${c.when} · ${c.by}`)),
    apartCard(entry, nav, c),
    spend ? factsCard(entry, nav, c) : null,
    // решение 51: было «Проводки»; решение 65: «Откуда» и «Куда» подписями, суммы без знаков, валюты счёта — в одной строке
    c.flow.length && !c.simple && !c.wallet ? [h('div', { class: 'section-head' }, h('h2', {}, 'Откуда и куда')),
      h('section', { class: 'card list' }, ...c.flow.map((s) => h('div', { class: 'flow' },
        h('span', { class: 'flow-label muted small' }, s.label),
        ...s.lines.map((l) => h('div', { class: 'line' }, h('span', {}, l.name),
          h('span', { class: 'bal-amounts' }, h('span', {}, l.value), l.more ? h('span', { class: 'muted small' }, l.more) : null))))))]
      : null,
    // правка 3: позиция нажимается — у неё шеврон; подсказки «тап — …» в шапке чека нет
    c.receipt ? [h('div', { class: 'section-head' }, h('h2', {}, `Чек · ${c.receipt.shop}`),
      canItems && c.receipt.items.length > 1 && !entry.picker ? h('button', { type: 'button', class: 'link', 'aria-pressed': String(!!entry.multi),
        'data-focus': 'multi', on: { click: () => { tap(); entry.multi = entry.multi ? null : { sel: [] }; nav.focus('multi'); nav.render(); } } },
      entry.multi ? 'Готово' : 'Выбрать несколько') : null),
    entry.multi ? batchBar(entry, nav) : null,
    // L2: «как в записи» — одна фраза над позициями, не в каждой строке (у чипа — для диктора)
    canItems && !entry.multi && eff.some((x) => x && x.ledger)
      ? h('p', { class: 'ledger-note muted small' }, 'Где чек не знает категорию, показана категория записи') : null,
    h('section', { class: 'card list' }, ...c.receipt.items.map(item),
      h('div', { class: 'line' }, h('b', {}, 'Итого'), h('b', {}, c.receipt.total)),
      c.receipt.url ? h('button', { type: 'button', class: 'more', 'data-focus': 'receipt-url', on: { click: () => {
        tap(); openTax(c.receipt.url); } } }, 'Чек на сайте налоговой') : null)] : null,
    c.similar.length ? [h('div', { class: 'section-head' }, h('h2', {}, `Ещё в «${c.title}»`)),
      h('section', { class: 'card list' }, ...c.similar.map((s) => h('button', { type: 'button', class: 'line op',
        'data-focus': `op:${s.ref}`, on: { click: () => { tap(); nav.push({ kind: 'card', ref: s.ref }); } } }, h('span', { class: 'grow' }, s.label),
      // решение 68: сумма и подпись под ней — как в списке «Операций» («+1 000 USDT» и «104 500 RSD»)
      h('span', { class: 'bal-amounts' }, h('span', {}, s.value), s.sub ? h('span', { class: 'muted small' }, s.sub) : null),
      icon(ICONS.right, 16))))]   // R2: строка открывает операцию — шеврон, как у остальных переходов
      : null,
    entry.picker ? pickerSheet(entry, nav) : null);
}
