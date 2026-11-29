// Mini App «Капуста»: вкладки «Здоровье», «Операции» и «Категории», карточка операции. Тема — themeParams Telegram (CSS-переменные
// --tg-theme-*), отступы — safeAreaInset. «Назад» — системная BackButton. Данные — только в памяти страницы.
import { apiBase, get, healthPath, post, refusedStep, screen } from './api.js';
import { balanceRow, shiftMonth, view } from './health.js';
import { h, icon, tap, ICONS, tg } from './dom.js';
import { homeBody } from './summary.js';
import { cardScreen, loadCard, loadOps, monthHead, newOps, opsScreen, problemScreen } from './screens.js';
import { catsScreen, loadCats, movePeriod, newCats, newCatsTab } from './catscreen.js';
import { isPeriod, periodOf, shiftPeriod } from './period.js';
import { familyWords, keepView, onSnapshot, restore, save, snapView, viewOf } from './snapshot.js';
import { isMore, loadMore, moreScreen } from './more.js';
import { body as jobBody, flush, path as jobPath, queue } from './recat.js';
import { backStep, escapes, keyBack, returnTo, showBack } from './back.js';
import { painter } from './a11y.js';
import { bind, helpSheet, restore as refocus, reveal } from './help.js';
import { startAt } from './start.js';
import { fit, probe, reporter } from './theme.js';
import { createRecent } from './recent.js';
import { createPins } from './pins.js';
import { monthHome, monthNames } from './monthnav.js';
import { retap, bindKeys, stepEntry } from './keys.js';

// правка 7: на iOS :active у кнопок срабатывает, только если на странице есть слушатель touchstart
document.addEventListener('touchstart', () => {}, { passive: true });

const root = document.getElementById('app');
// фаза 15: фокус после перерисовки — по ключу data-focus, листы модальные, диктор — только сообщения из #say
const paint = painter(root, document, document.getElementById('say'));
const cache = new Map();
const budgets = new Map();             // «Бюджет» по месяцам: сумма регулярной в норме — шапке её операций (E10)
let month = null;
let seq = 0;             // листают быстро — рисуем только ответ на последний запрос
let stack = [{ kind: 'health' }];   // экраны: низ — вкладка, сверху — операции лимита, карточка
let opsTab = null;                  // вкладка «Операции» помнит фильтры и прокрутку
let catsTab = null;                 // вкладка «Категории» — период и «В лимитах / Все траты»
const STORE = 'kapusta.period';     // localStorage — период «Категорий» (спека, «Безопасность»)
const MARKS = 'kapusta.marks';      // и «Понятно» у пояснения меток 🔁 📌 (R-4): на этом устройстве
let marksOk = false;                // localStorage нет — «Понятно» действует до закрытия
const cloud = tg && tg.CloudStorage;   // снимок «Здоровья» (этап 5): у каждого человека своё хранилище Telegram
let snap = null;                       // показанный снимок: Мак молчит
let snapWhy = 'down';                  // R1: почему снимок — Мак молчит (down) или Капуста ошиблась (fault)
let hasSnap = false;                   // снимок есть в CloudStorage — ссылка на него с «Операций» и «Категорий»
let retrying = false;                  // «Повторить» на снимке: снимок остаётся на экране, пока ждём Мак
let pending = [];                      // смены категории в очереди CloudStorage: Мак молчал (решение 18)
let flushing = false;
let accounts = [];                     // счета зрителя из остатков «Здоровья» — в фильтр «Операций» (решение 38)
let viewer = null;                     // вид зрителя (view «Здоровья»): Ангелине ошибки — без технической строки (R-22)
let knownView = Promise.resolve();     // S9C: вид из CloudStorage — до первого ответа «Здоровья»
let viewKept = false;                  // вид кладём в CloudStorage раз за открытие
const pins = createPins(cloud);        // этап F: закреплённые лимиты — у каждого человека свои
const recent = createRecent(cloud);    // этап F: «Недавние» поиска — у каждого человека свои
// остатки по месяцам — шапка «Операций» счёта (решение 48): месяц списка, иначе текущий (R-25). Смена категории их не
// сбрасывает: остатки от неё не меняются
const balanceViews = new Map();

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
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
  recent,
  pins,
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
  // R1: «Здоровье» месяца — из снимка (Мак молчит): «Остатки» пишут, когда снимок сделан
  snapped: (m) => !cache.has(m) && !!(snap && snap.month === m),
  budget: (m) => budgets.get(m) || null,
  keep(kind, data) {
    if (kind === 'health') cache.set(data.month, data);
    else if (kind === 'budget') budgets.set(data.month, data);
  },
  render: () => render(),
  // Y1: «Как идут лимиты» из «Бюджета» — вкладка «Здоровье» того же месяца (лимиты раскрывает more.js), заголовок
  // «Лимиты» — в окне и с фокусом
  async healthLimits(m) {
    stack = [{ kind: 'health', focus: 'limits' }];
    paint.focus('limits');
    await load(m);
    const el = root.querySelector('[data-focus="limits"]');
    if (el && el.scrollIntoView) el.scrollIntoView({ block: 'start' });
  },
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
  const ret = returnTo(stack);
  if (step === 'pop') paint.restore(ret); else paint.focus(ret);
  if (step === 'help') { const from = top.help.from; top.help = null; render(); refocus(root, from); return; }
  if (step === 'sheet') { top.sheet = false; top.draft = null; return render(); }
  if (step === 'group') { top.picker.group = null; return render(); }
  if (step === 'picker') { top.picker = null; return render(); }
  if (step === 'multi') { top.multi = null; return render(); }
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
    if (!catsTab) catsTab = newCatsTab(savedPeriod());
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
  if (!snap) snapWhy = 'down';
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

// L2: вкладка нажата повторно, или Home — к началу экрана; фокус на заголовок (поле поиска не берём: клавиатура не откроется)
function scrollTop() {
  const calm = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
  const t = root.querySelector('[data-focus="title"]');
  if (t && t.focus) t.focus({ preventScroll: true });
}
const say = (text) => {   // тот же текст дважды («Наверху») диктор слышит заново: зону сперва очищаем
  const live = document.getElementById('say');
  live.textContent = '';
  setTimeout(() => { live.textContent = text; }, 50);
};

function tabs() {
  const current = stack[0].kind;
  const tab = (kind, label, d) => h('button', { type: 'button', class: `tab${current === kind ? ' on' : ''}`,
    'data-focus': `tab:${kind}`, 'aria-current': current === kind ? 'page' : null, on: { click: () => { if (retap(stack, kind, { toTop: () => { tap(); scrollTop(); }, say })) return; switchTab(kind); } } }, icon(d, 24), label);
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

// «Здоровье» под шапкой месяца — js/summary.js (редизайн U1): сводка, «Темп месяца», лимиты, «Весь бюджет», остатки
function healthScreen(data, snapped = false) {
  const v = view(data);
  const s = snapped ? snapView(data, snapWhy) : null;
  return h('div', { class: 'screen with-tabs' }, s ? banner(s) : null, monthHead(v, { snapped, step: (dir) => load(shiftMonth(month, dir)), names: monthNames(month),
    home: monthHome(month, nav.today(), (m) => { nav.focus('title'); load(m); }) }),
    ...homeBody(v, data, nav), h('p', { class: 'fresh muted small' }, s ? s.fresh : v.fresh));
}

function render() {
  // фокус (и курсор в поле поиска, пока человек печатает) возвращает show — по ключу data-focus (js/a11y.js)
  draw();
}

function helpNode(top) {
  return top.help ? helpSheet({ family: nav.family(), topic: top.help.topic, q: top.help.q, close: () => back(),
    query: (q) => { top.help.q = q; }, go: goScreen }) : null;
}

// P5: ссылка в «Что делать» справки — закрыть лист и открыть названный экран; фокус — на его заголовок
function goScreen(screen) {
  const top = stack[stack.length - 1];
  top.help = null;
  if (screen === 'budget') {
    switchTab('health');
    if (cache.has(month)) nav.push({ kind: 'budget', month });
  } else switchTab(screen);
  paint.focus('title');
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
  // R1: Мак молчит или Капуста ошиблась (5xx) — снимок, если он есть; иначе — экран ошибки
  if (onSnapshot(r.error)) return offlineHealth(mine, r.error, r.detail);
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
  // R1: «Остатки» этого месяца, открытые со снимка, — свежими числами
  for (const e of stack) if (e.kind === 'balances' && e.month === month) e.data = r.data;
  if (['health', 'balances'].includes(stack[stack.length - 1].kind)) render();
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

async function offlineHealth(mine, kind, detail) {
  // Мак молчит или Капуста ошиблась: снимок этого месяца (или самый поздний) с пометкой «данные на …»; снимка нет —
  // экран «не отвечает» или «ошиблась»
  const s = await restore(cloud, month || today().slice(0, 7));
  if (mine !== seq) return;
  if (!s) return failed(mine, kind, detail);
  snap = s;
  snapWhy = kind;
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
  // этап F: ← / →, «/», «?» и свайп по шапке месяца; новый месяц — в живую зону
  bindKeys(document, { top: () => stack[stack.length - 1], openOps: () => switchTab('ops'), help: (topic) => openHelp(topic, null),
    say, toTop: scrollTop,
    step: (dir) => stepEntry(stack[stack.length - 1], dir, { today, month, snapped: !!(snap && !cache.has(month)), load, nav,
      movePeriod: (e, d) => movePeriod(e, nav, shiftPeriod(e.period, d)), loadMore: (e) => loadMore(e, nav) }) });
  document.addEventListener('keydown', (e) => {
    // Escape закрывает лист, как «Назад» (фаза 15); в поле поиска с текстом Escape сначала очищает поле
    if (keyBack(stack, e)) { e.preventDefault(); back(); return; }   // X2: Escape и Alt+← уходят и с экрана
    if (e.key !== 'Escape' || !escapes(stack)) return;
    if (e.target && e.target.type === 'search' && e.target.value) return;
    e.preventDefault();
    back();
  });
  recent.ready.then(() => { if (stack[stack.length - 1].kind === 'ops') render(); });
  pins.ready.then(() => { if (onHealth()) render(); });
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
