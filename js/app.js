// Mini App «Капуста»: вкладки «Здоровье», «Операции» и «Категории», карточка операции. Тема — themeParams Telegram (CSS-переменные
// --tg-theme-*), отступы — safeAreaInset. «Назад» — системная BackButton. Данные — только в памяти страницы.
import { apiBase, get, healthPath, post, refusedStep, screen } from './api.js';
import { balanceRow, fmt, shiftMonth, view } from './health.js';
import { BOX, curve } from './chart.js';
import { h, icon, tap, ICONS, tg } from './dom.js';
import { tile } from './tiles.js';
import { limitLegend, limitRow, limitsSummary } from './limitrow.js';
import { summary } from './summary.js';
import { cardScreen, loadCard, loadOps, monthHead, newOps, opsScreen, problemScreen } from './screens.js';
import { catsScreen, loadCats, newCats } from './catscreen.js';
import { isPeriod, periodOf } from './period.js';
import { familyWords, keepView, restore, save, snapView, viewOf } from './snapshot.js';
import { isMore, loadMore, moreScreen } from './more.js';
import { body as jobBody, flush, path as jobPath, queue } from './recat.js';
import { backStep, escapes, returnTo, showBack } from './back.js';
import { painter } from './a11y.js';
import { bind, helpSheet, restore as refocus, reveal } from './help.js';
import { startAt } from './start.js';
import { fit, probe, reporter } from './theme.js';

// правка 7: на iOS :active у кнопок срабатывает, только если на странице есть слушатель touchstart
document.addEventListener('touchstart', () => {}, { passive: true });

const root = document.getElementById('app');
// фаза 15: фокус после перерисовки — по ключу data-focus, листы модальные, диктор — только сообщения из #say
const paint = painter(root, document, document.getElementById('say'));
const cache = new Map();
const budgets = new Map();             // «Бюджет» по месяцам: сумма регулярной в норме — шапке её операций (E10)
let month = null;
let curveOpen = false;   // решение 14: свёрнута у обоих
let allLimits = false;
let seq = 0;             // листают быстро — рисуем только ответ на последний запрос
let stack = [{ kind: 'health' }];   // экраны: низ — вкладка, сверху — операции лимита, карточка
let opsTab = null;                  // вкладка «Операции» помнит фильтры и прокрутку
let catsTab = null;                 // вкладка «Категории» — период и «В лимитах / Все траты»
const STORE = 'kapusta.period';     // localStorage — период «Категорий» (спека, «Безопасность»)
const MARKS = 'kapusta.marks';      // и «Понятно» у пояснения меток 🔁 📌 (R-4): на этом устройстве
let marksOk = false;                // localStorage нет — «Понятно» действует до закрытия
const cloud = tg && tg.CloudStorage;   // снимок «Здоровья» (этап 5): у каждого человека своё хранилище Telegram
let snap = null;                       // показанный снимок: Мак молчит
let hasSnap = false;                   // снимок есть в CloudStorage — ссылка на него с «Операций» и «Категорий»
let retrying = false;                  // «Повторить» на снимке: снимок остаётся на экране, пока ждём Мак
let pending = [];                      // смены категории в очереди CloudStorage: Мак молчал (решение 18)
let flushing = false;
let accounts = [];                     // счета зрителя из остатков «Здоровья» — в фильтр «Операций» (решение 38)
let viewer = null;                     // вид зрителя (view «Здоровья»): Ангелине ошибки — без технической строки (R-22)
let knownView = Promise.resolve();     // S9C: вид из CloudStorage — до первого ответа «Здоровья»
let viewKept = false;                  // вид кладём в CloudStorage раз за открытие
// остатки по месяцам — шапка «Операций» счёта (решение 48): месяц списка, иначе текущий (R-25). Смена категории их не
// сбрасывает: остатки от неё не меняются
const balanceViews = new Map();

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const onHealth = () => stack[stack.length - 1].kind === 'health';

// R-24 (решение 98, ответ 4): цвета темы — в fin раз за открытие и при смене темы; ответ странице не нужен
const tell = reporter((n) => { if (apiBase(location.search)) nav.post('/api/theme', n).catch(() => {}); });
const ink = probe(document, window);   // цвета переменных темы глазами браузера

function theme() {
  document.documentElement.dataset.scheme = (tg && tg.colorScheme) || 'light';
  fit(document.documentElement, ink);   // серый и красный темы — не ниже 4,5:1 (вариант Б)
  tell(tg);
  try {
    tg.setHeaderColor('secondary_bg_color');
    tg.setBackgroundColor('secondary_bg_color');
  } catch { /* старый клиент — цвета по умолчанию */ }
}

function show(...nodes) {
  paint.show(...nodes.filter(Boolean));
}

const nav = {
  today,
  get: (path) => get(path, { base: apiBase(location.search), initData: tg.initData }),
  post: (path, body) => post(path, body, { base: apiBase(location.search), initData: tg.initData }),
  queued: (ref) => pending.filter((j) => j.ref === ref),
  async enqueue(j) {
    const ok = await queue.add(cloud, j);
    pending = await queue.load(cloud);
    return ok;
  },
  async unqueue(id) {
    await queue.drop(cloud, id);
    pending = await queue.load(cloud);
  },
  changed: () => stale(),
  accounts: () => accounts,
  family: () => familyWords(viewer),   // S9C: вида нет — слова для семьи
  balanceOf(account, m) {
    const v = balanceViews.get(m) || balanceViews.get(today().slice(0, 7));
    return v ? balanceRow(v, account) : null;
  },
  healthView(m) {
    const d = nav.health(m);
    return d ? view(d) : null;
  },
  // ответы «Здоровья» и «Бюджета» месяца в памяти страницы — градусник в шапке операций лимита и регулярной (E10)
  health: (m) => cache.get(m) || (snap && snap.month === m ? snap : null),
  budget: (m) => budgets.get(m) || null,
  keep(kind, data) {
    if (kind === 'health') cache.set(data.month, data);
    else if (kind === 'budget') budgets.set(data.month, data);
  },
  render: () => render(),
  back: () => back(),                  // R-19: «К списку» и «Назад» у отказа fin
  under: () => (stack.length > 1 ? stack[stack.length - 2].kind : null),
  focus: (key, from) => paint.focus(key, from),   // from — кнопка, с которой фокус уходит (находка 9)
  problem: (kind, detail) => problem(kind, detail),
  get hasSnap() { return hasSnap; },
  snapshot: () => openSnapshot(),
  push(entry, from) {
    // «Назад» вернёт фокус на то, что открыло экран; на новом экране фокус — на заголовок
    const under = stack[stack.length - 1];
    under.scroll = window.scrollY;
    under.focus = from || paint.current();
    paint.focus('title');
    stack.push(entry);
    open(entry);
    window.scrollTo(0, 0);
  },
  noteOf(ctx, m) {
    // резерв: чей перерасход и сколько покрыто — из «Здоровья» того же месяца
    if (!ctx.reserve) return '';
    const hh = cache.get(m);
    const l = hh && view(hh).limits.find((x) => x.key === ctx.params.limit);
    return (l && l.note) || 'перерасход других лимитов';
  },
  marksHidden() {
    if (marksOk) return true;
    try { return localStorage.getItem(MARKS) === '1'; } catch { return false; }
  },
  hideMarks() {
    marksOk = true;
    try { localStorage.setItem(MARKS, '1'); } catch { /* приватный режим */ }
  },
  savePeriod(p) {
    try { localStorage.setItem(STORE, JSON.stringify({ kind: p.kind, from: p.from, to: p.to })); } catch { /* приватный режим */ }
  },
  limitOf(ctx, m) {
    // лимит месяца — из «Здоровья» того же месяца, если оно уже загружено; у категории — лимит периода с «Категорий»
    if (ctx.limitValue != null) return ctx.limitValue;
    const hh = cache.get(m);
    if (!ctx.params.limit) return null;   // регулярная — своим градусником (regular.js, E10)
    const l = hh && hh.limits.find((x) => x.key === ctx.params.limit);   // решение 82: в limit= — key
    return l ? l.limit : null;
  },
};

function open(entry) {
  if (entry.kind === 'card') { render(); loadCard(entry, nav); } else if (entry.kind === 'ops') loadOps(entry, nav);
  else if (entry.kind === 'cats') loadCats(entry, nav);
  else if (isMore(entry.kind)) loadMore(entry, nav);
  else render();
}

function back() {
  const step = backStep(stack);
  const top = stack[stack.length - 1];
  paint.focus(returnTo(stack));
  if (step === 'help') { const from = top.help.from; top.help = null; render(); refocus(root, from); return; }
  if (step === 'sheet') { top.sheet = false; top.draft = null; return render(); }
  if (step === 'group') { top.picker.group = null; return render(); }
  if (step === 'picker') { top.picker = null; return render(); }
  if (step !== 'pop') return;
  stack.pop();
  const under = stack[stack.length - 1];
  // категорию сменили — данные под карточкой сброшены (stale): загрузить заново, а не оставить скелет
  if (under.kind === 'ops' && !under.pages.length) loadOps(under, nav);
  else if (under.kind === 'cats' && !under.data) loadCats(under, nav);
  else if (isMore(under.kind) && under.kind !== 'hidden' && !under.data) loadMore(under, nav);
  else if (under.kind === 'health' && !cache.has(month) && !snap) load(month);
  else render();
  window.scrollTo(0, under.scroll || 0);
}

function backButton() {
  try {
    if (showBack(stack)) tg.BackButton.show(); else tg.BackButton.hide();
  } catch { /* вне Telegram — без кнопки */ }
}

function switchTab(tab) {
  tap();
  if (tab === 'health') {
    stack = [{ kind: 'health' }];
    load(month);
  } else if (tab === 'cats') {
    if (!catsTab) catsTab = newCats(savedPeriod());
    stack = [catsTab];
    if (!catsTab.data) loadCats(catsTab, nav); else render();
  } else {
    if (!opsTab) opsTab = newOps(today().slice(0, 7));
    stack = [opsTab];
    if (!opsTab.pages.length) loadOps(opsTab, nav); else render();
  }
  window.scrollTo(0, stack[0].scroll || 0);
}

async function openSnapshot() {
  // холст 6.2: с «Операций» и «Категорий» без Мака — на снимок «Здоровья», без нового запроса
  tap();
  stack = [{ kind: 'health' }];
  const s = snap || await restore(cloud, today().slice(0, 7));
  if (!s) return problem('down');
  snap = s;
  month = s.month;
  render();
  window.scrollTo(0, 0);
}

function savedPeriod() {
  // прошлый период «Категорий»; нет или испорчен — текущий месяц (спека, «Периоды»)
  try {
    const p = JSON.parse(localStorage.getItem(STORE));
    if (isPeriod(p) && p.from <= today()) return p;
  } catch { /* нет хранилища */ }
  return periodOf('month', today());
}

function tabs() {
  const current = stack[0].kind;
  const tab = (kind, label, d) => h('button', { type: 'button', class: `tab${current === kind ? ' on' : ''}`,
    'data-focus': `tab:${kind}`, 'aria-current': current === kind ? 'page' : null, on: { click: () => switchTab(kind) } }, icon(d, 24), label);
  return h('nav', { class: 'tabs', 'aria-label': 'Разделы' }, tab('health', 'Здоровье', ICONS.health),
    tab('ops', 'Операции', ICONS.list), tab('cats', 'Категории', ICONS.pie));
}

function skeleton() {
  const bar = (w, ht) => h('span', { class: 'skel', style: { width: w, height: ht } });
  show(h('div', { class: 'screen with-tabs', 'aria-busy': 'true', 'aria-label': 'Загрузка' },
    h('div', { class: 'month-skel' }, bar('150px', '22px'), bar('190px', '13px')),
    h('section', { class: 'card pad stack' }, bar('120px', '13px'), bar('190px', '38px'), bar('100%', '10px'),
      bar('70%', '13px')),
    h('section', { class: 'card', style: { height: '56px' } }),
    h('section', { class: 'card pad stack' }, ...[90, 120, 140, 80].map((w) => bar(`${w}px`, '13px')))), tabs());
}

function problem(kind, detail) {
  // М2 на весь экран (js/screens.js): «Повторить» — снова «Здоровье» месяца, «Закрыть» — закрыть Капусту. Отказ fin
  // (R-19): другой месяц — «К текущему месяцу», текущий — «Прошлый месяц»; повтор дал бы тот же отказ
  const now = today().slice(0, 7);
  const s = kind === 'refused' ? refusedStep('health', { month: month || now }, { today: today() }) : null;
  const what = screen(kind, detail);   // S9C: у ошибки «Здоровья» — вкладки (what.tabs)
  show(problemScreen(what, { retry: () => load(month), close: () => tg && tg.close(), family: nav.family(),
    step: s && { label: s.label, run: () => load(s.act === 'prev' ? shiftMonth(now, -1) : now) } }), ...(what.tabs ? [tabs()] : []));
}

function banner(s) {
  // холст 6.1: Мак молчит — плашка над снимком: «Капуста не отвечает. Данные на …» и «Повторить»
  // диктор: «Капуста не отвечает…» — один раз, «Повторить» — «Проверяю…», потом снова итог
  return h('div', { class: 'offline', 'data-say': retrying ? 'Проверяю, отвечает ли Капуста' : `${s.banner} ${s.when}` },
    icon(['M12 9v4', 'M12 17h.01', 'M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z'], 20),
    h('span', { class: 'offline-text' }, h('b', {}, s.banner), ` ${s.when}`),
    h('button', { type: 'button', class: 'link', disabled: retrying, 'data-focus': 'retry',
      on: { click: () => { tap(); load(month); } } }, retrying ? 'Проверяю…' : 'Повторить'));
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

function pace(v, data) {
  if (!v.curve.chart) {   // кривая отрезана в снимке (решение 32) — только подпись
    return h('section', { class: 'card' }, h('div', { class: 'curve-head' }, h('span', { class: 'grow' },
      h('span', { class: 'title' }, 'Темп месяца'), h('span', { class: `note ${v.curve.note.tone}` }, v.curve.note.text))));
  }
  const head = h('button', { class: 'curve-head', type: 'button', 'aria-expanded': String(curveOpen), 'data-focus': 'pace',
    'aria-label': `Темп месяца: ${v.curve.note.text}. ${curveOpen ? 'Свернуть' : 'Показать'} кривую`,
    on: { click: () => { tap(); curveOpen = !curveOpen; render(); } } },
  h('span', { class: 'grow' }, h('span', { class: 'title' }, 'Темп месяца'),
    h('span', { class: `note ${v.curve.note.tone}` }, v.curve.note.text)),
  icon(curveOpen ? ICONS.up : ICONS.down, 18));
  if (!curveOpen) return h('section', { class: 'card' }, head);
  const legend = (cls, word) => h('span', { class: 'legend-item' }, h('span', { class: `swatch ${cls}` }), word);
  return h('section', { class: 'card' }, head, h('div', { class: 'curve-body' }, chart(curve(data)),
    h('div', { class: 'legend muted small' }, legend('spent', 'траты'), legend('plan', 'план'),
      data.closed ? null : legend('forecast', 'прогноз'))));
}

function opsOf(title, params, data, reserve = false, limitWord = null) {
  // строка лимита -> операции этих трат за месяц (решение 3); перебор регулярной — «В норме» вместо «Лимит»
  tap();
  nav.push(newOps(data.month, { title: upper(title), params, reserve, limitWord }));
}

function limits(v, data) {
  if (!v.limits.length) return [];
  const shown = allLimits ? v.limits : v.top;
  // раскрыть — последней строкой под уже открытыми лимитами, там же и свернуть (Алексей 11.11.2026)
  const more = v.limits.length > v.top.length
    ? h('button', { class: 'more', type: 'button', 'aria-expanded': String(allLimits), 'data-focus': 'limits-more',
      on: { click: () => { tap(); allLimits = !allLimits; render(); } } },
    allLimits ? 'Свернуть' : v.moreLabel, icon(allLimits ? ICONS.up : ICONS.down, 16))
    : null;
  return [
    // решение 49: легенда цветов полосок — одной строкой у заголовка, а не абзацем под списком
    // правка 1: легенда — одной строкой под заголовком (было — справа от него, в две строки по 12 px)
    h('div', { class: 'section-head' }, h('h2', {}, 'Лимиты')),
    limitsSummary(v.overview),   // итог: сколько сверх и что с резервом (повтор 2 ревью, находка 2)
    limitLegend(v.legend),
    h('section', { class: 'card list' }, ...shown.map((l) => limitRow(l, { plan: data.closed ? null : v.plan,
      open: () => opsOf(l.name, l.ops, data, !!l.note, l.limitWord) })), more),
    budgetLinks(v, data),
  ];
}

function budgetLinks(v, data) {
  // решение 40: скрытые лимиты — своей кнопкой; «Бюджет» — продолжение «Все лимиты» (этап 7)
  const row = (label, entry) => h('button', { type: 'button', class: 'line op', 'data-focus': entry.kind,
    on: { click: () => { tap(); nav.push(entry); } } },
    h('span', { class: 'grow' }, label), icon(ICONS.right, 16));
  return h('section', { class: 'card list' },
    v.hidden ? row(v.hidden.label, { kind: 'hidden', month: data.month }) : null,
    row(v.budgetLabel, { kind: 'budget', month: data.month }));
}

function balances(v, data) {
  // решение 38: остаток открывает «Операции» этого счёта за месяц «Здоровья» (фильтр «Кошелёк или счёт»);
  // решения 47, 48: плитка, суммы в две строки, группы по типу, итог наличных и карт в заголовке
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
  return [h('div', { class: 'section-head' }, h('h2', {}, v.balTitle), v.balTotal ? h('span', { class: 'muted small' }, v.balTotal) : null),
    ...v.groups.map((g) => h('div', { class: 'bal-group' }, g.title ? h('p', { class: 'group-label muted small' }, g.title) : null,
      h('section', { class: 'card list' }, ...g.rows.map(row)))),
    v.empty ? h('p', { class: 'note-text muted small' }, v.empty) : null];
}

function healthScreen(data, snapped = false) {
  const v = view(data);
  const s = snapped ? snapView(data) : null;
  return h('div', { class: 'screen with-tabs' }, s ? banner(s) : null, monthHead(v, { snapped, step: (dir) => load(shiftMonth(month, dir)) }), summary(v), pace(v, data),
    ...limits(v, data), ...balances(v, data), h('p', { class: 'fresh muted small' }, s ? s.fresh : v.fresh));
}

function render() {
  // фокус (и курсор в поле поиска, пока человек печатает) возвращает show — по ключу data-focus (js/a11y.js)
  draw();
}

function helpNode(top) {
  return top.help ? helpSheet({ family: nav.family(), topic: top.help.topic, q: top.help.q, close: () => back(),
    query: (q) => { top.help.q = q; } }) : null;
}

function openHelp(topic, from) {
  const top = stack[stack.length - 1];
  if (top.help) return;
  top.help = { topic, q: '', from };
  nav.hideMarks();   // подсказка «Значки — что значат?» над Операциями нужна, пока справку не открывали
  render();
  reveal(root, topic);
}

function draw() {
  const top = stack[stack.length - 1];
  backButton();
  if (top.kind === 'health') {
    if (cache.has(month)) return show(healthScreen(cache.get(month)), tabs(), helpNode(top));
    if (snap && snap.month === month) return show(healthScreen(snap, true), tabs(), helpNode(top));
    return skeleton();
  }
  if (top.kind === 'ops') return show(opsScreen(top, nav), tabs(), helpNode(top));
  if (top.kind === 'cats') return show(catsScreen(top, nav), tabs(), helpNode(top));
  if (isMore(top.kind)) return show(moreScreen(top, nav), tabs(), helpNode(top));
  return show(cardScreen(top, nav), helpNode(top));
}

async function load(next) {
  const base = apiBase(location.search);
  if (!base) return problem('stale');
  const mine = ++seq;
  month = next;
  if (cache.has(month)) return render();
  retrying = !!(snap && snap.month === month);
  // открыли не «Здоровье» (кнопка «Открыть в Капусте», решение 74) — грузим его в фоне: остатки нужны фильтру
  // «Операций»; скелет и ошибка «Здоровья» открытый экран не закрывают (кроме входа: 401, 403)
  if (retrying) render(); else if (onHealth()) skeleton();
  const r = await get(healthPath(month), { base, initData: tg.initData });
  if (mine !== seq) return;
  retrying = false;
  if (r.error === 'down') return offlineHealth(mine, r.detail);
  if (r.error) return failed(mine, r.error, r.detail);
  month = r.data.month;
  cache.set(month, r.data);
  const fresh = view(r.data);
  accounts = fresh.accounts;
  viewer = r.data.view || viewer;
  if (!viewKept && r.data.view) { viewKept = true; keepView(cloud, r.data.view); }   // S9C: для ошибки следующего открытия
  balanceViews.set(month, fresh);
  snap = null;
  // после каждого удачного ответа — снимок в CloudStorage (ключ на месяц, до 4096 знаков, решение 32)
  save(cloud, r.data).then((ok) => { if (ok) hasSnap = true; });
  if (stack[stack.length - 1].kind === 'health') render();
  sendQueue();
}

function stale() {
  // категория сменилась: цифры «Здоровья», списки и категории — заново при следующем показе
  cache.clear();
  budgets.clear();
  for (const e of new Set([opsTab, catsTab, ...stack])) {
    if (e && e.kind === 'ops') e.pages = [];
    if (e && e.kind === 'cats') e.data = null;
    if (e && isMore(e.kind) && e.kind !== 'hidden') e.data = null;
  }
}

async function sendQueue() {
  // решение 18: смены, ждавшие Мак, уходят при открытии, как только Капуста ответила; конфликт — вопрос в чате
  if (flushing || !pending.length) return;
  flushing = true;
  const out = await flush(cloud, (j) => nav.post(jobPath(j), jobBody(j)));
  pending = await queue.load(cloud);
  flushing = false;
  if (!out.done) return;
  const m = month;
  stale();
  const r = await nav.get(healthPath(m));
  if (r.data) cache.set(m, r.data);
  if (stack[stack.length - 1].kind === 'health') render();
}

async function failed(mine, kind, detail) {
  // S9C: экран ошибки ждёт вид зрителя из CloudStorage — Ангелине не мелькнёт техническая строка
  await knownView;
  if (mine !== seq) return;
  if (onHealth() || kind === 'stale' || kind === 'stranger') problem(kind, detail);
}

async function offlineHealth(mine, detail) {
  // Мак молчит: снимок этого месяца (или самый поздний) с пометкой «данные на …»; снимка нет — «не отвечает»
  const s = await restore(cloud, month || today().slice(0, 7));
  if (mine !== seq) return;
  if (!s) return failed(mine, 'down', detail);
  snap = s;
  hasSnap = true;
  month = s.month;
  viewer = s.view || viewer;
  if (stack[stack.length - 1].kind === 'health') render();
}

if (!tg || !tg.initData) {
  problem('outside');
} else {
  tg.ready();
  tg.expand();
  theme();
  tg.onEvent('themeChanged', theme);
  try { tg.BackButton.onClick(back); } catch { /* старый клиент */ }
  bind(document, openHelp);
  document.addEventListener('keydown', (e) => {
    // Escape закрывает лист, как «Назад» (фаза 15); в поле поиска с текстом Escape сначала очищает поле
    if (e.key !== 'Escape' || !escapes(stack)) return;
    if (e.target && e.target.type === 'search' && e.target.value) return;
    e.preventDefault();
    back();
  });
  queue.load(cloud).then((jobs) => { pending = jobs; sendQueue(); });
  // S9C: вид зрителя — из CloudStorage. Ошибка «Операций» успела раньше — перерисовать: Алексею — техническая строка
  knownView = viewOf(cloud).then((v) => {
    if (viewer || !v) return;
    viewer = v;
    if (v === 'all' && !onHealth()) render();
  });
  const start = startAt(location.search, today());
  stack = start.stack;
  if (stack[0].kind === 'ops') opsTab = stack[0];
  if (stack[0].kind === 'cats') catsTab = stack[0];
  if (!onHealth()) open(stack[stack.length - 1]);
  load(start.month);
}
