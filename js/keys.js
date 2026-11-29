// Быстрые действия (этап F). Клавиатура (Telegram Desktop): ← / → — месяц на «Здоровье» и «Операциях», период на
// «Категориях»; «/» — в поиск «Операций»; «?» — справка экрана. Касание: свайп по шапке месяца или периода, от 60 px и
// в основном по горизонтали (вертикальную прокрутку не трогаем: слушатели пассивные, страницу не блокируем). Новый
// месяц объявляем диктору через живую зону. Лист открыт — ничего не делаем.
import { shiftMonth } from './health.js';
import { monthTitle } from './ops.js';
import { canNext, periodTitle, shiftPeriod } from './period.js';
import { loadOps } from './screens.js';

export const SWIPE = 60;
const TYPING = ['INPUT', 'TEXTAREA', 'SELECT'];
const TABS = ['health', 'cats', 'ops'];
const ACTIONS = { ArrowLeft: 'prev', ArrowRight: 'next', '/': 'search', '?': 'help', Home: 'top' };
export const AT_TOP = 'Наверху';

export function actionOf(e) {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  const t = e.target;
  if (t && (TYPING.includes(t.tagName) || t.isContentEditable)) return null;
  return ACTIONS[e.key] || null;
}

// from, to — { x, y } начала и конца касания; −1 — назад (вправо), 1 — вперёд (влево)
export function swipeOf(from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) < SWIPE || Math.abs(dx) < Math.abs(dy) * 2) return null;
  return dx > 0 ? -1 : 1;
}

const isModal = (top) => !!(top.help || top.sheet || top.picker);

// шаг на экране top; возвращает название нового месяца или периода (его слышит диктор), нечего листать — null
export function stepEntry(top, dir, d) {
  if (isModal(top)) return null;
  const now = d.today().slice(0, 7);
  if (top.kind === 'health') {
    if (d.snapped) return null;
    const m = shiftMonth(d.month, dir);
    if (m > now) return null;
    d.load(m);
    return monthTitle(m);
  }
  if (top.kind === 'cats') {
    if (dir > 0 && !canNext(top.period, d.today())) return null;
    const next = shiftPeriod(top.period, dir);
    d.movePeriod(top, dir);
    return periodTitle(next);
  }
  if (top.kind === 'budget' || top.kind === 'days') {   // W3: «По дням» листается как «Бюджет»
    if (dir > 0 && top.month >= now) return null;
    top.month = shiftMonth(top.month, dir);
    d.loadMore(top);
    return monthTitle(top.month);
  }
  if (top.kind === 'ops' && !(top.ctx && top.ctx.period)) {
    if (top.wide) return null;   // X2: «за всё время» — месяца нет, стрелок нет
    if (dir > 0 && top.month >= now) return null;
    top.month = shiftMonth(top.month, dir);
    top.wide = false;
    loadOps(top, d.nav);
    return monthTitle(top.month);
  }
  return null;
}

// экран -> раздел справки (S2: у «Бюджета», «Остатков», цены, «По товарам», «По дням» и скрытых лимитов раздела нет — ближайший)
const HELP = { health: 'health', ops: 'ops', cats: 'cats', budget: 'budget', balances: 'balances', price: 'ops', basket: 'ops', days: 'cats',
  hidden: 'health' };

// L2: повторное нажатие на активную вкладку — наверх (как в iOS); экран глубже вкладки или лист — обычное переключение.
// api: toTop() — прокрутка и фокус на заголовок (клавиатура не открывается), say(text) — диктору
export function retap(stack, kind, api) {
  const top = stack[stack.length - 1];
  if (stack.length !== 1 || top.kind !== kind || isModal(top)) return false;
  api.toTop();
  api.say(AT_TOP);
  return true;
}

// api: top() — верх стека, toTop(), step(dir) — шаг (текст или null), help(topic), say(text)
export function bindKeys(doc, api) {
  doc.addEventListener('keydown', (e) => {
    const act = actionOf(e);
    const top = api.top();
    if (!act || isModal(top)) return;
    if (act === 'top') {
      if (!api.toTop) return;
      e.preventDefault();
      api.toTop();
      api.say(AT_TOP);
      return;
    }
    if (act === 'prev' || act === 'next') {
      const said = api.step(act === 'prev' ? -1 : 1);
      if (said == null) return;
      e.preventDefault();
      api.say(said);
    } else if (act === 'help') {
      if (!HELP[top.kind]) return;
      e.preventDefault();
      api.help(`screen:${HELP[top.kind]}`);
    } else if (doc.querySelector) {
      // W2: «/» с любой вкладки — на «Операции» и в поиск; на карточке и других вложенных экранах — ничего
      const tab = TABS.includes(top.kind);
      if (top.kind !== 'ops' && !(tab && api.openOps)) return;
      if (top.kind !== 'ops') api.openOps();
      const field = doc.querySelector('#ops-q');
      if (!field) return;
      e.preventDefault();   // «/» не попадает в поле
      field.focus();
    }
  });
  let start = null;
  const point = (e) => { const t = (e.changedTouches || e.touches || [])[0]; return t ? { x: t.clientX, y: t.clientY } : null; };
  const inHead = (t) => !!(t && t.closest && t.closest('.month, .chip-month') && !t.closest('.sheet-back, [role="dialog"]'));
  doc.addEventListener('touchstart', (e) => {
    start = e.touches && e.touches.length === 1 && inHead(e.target) && !isModal(api.top()) ? point(e) : null;
  }, { passive: true });
  doc.addEventListener('touchend', (e) => {
    const from = start;
    start = null;
    const to = point(e);
    const dir = from && to ? swipeOf(from, to) : null;
    if (dir == null) return;
    const said = api.step(dir);
    if (said != null) api.say(said);
  }, { passive: true });
}
