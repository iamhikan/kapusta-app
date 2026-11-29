// Закреплённые лимиты (этап F): человек закрепляет лимит на экране его операций, и на «Здоровье» он стоит первым —
// и в свёрнутом списке тоже. Хранится в CloudStorage, у каждого человека свой список (ключ budget-лимита, как в /api/tx).
import { h } from './dom.js';
import { readJson, writeJson } from './keep.js';

export const KEY = 'pins';
const MAX = 12;   // 12 ключей влезают в 4096 знаков с запасом

export function createPins(cs) {
  const p = { list: [] };
  p.ready = readJson(cs, KEY, []).then((v) => { if (Array.isArray(v)) p.list = [...new Set([...p.list, ...v.filter((x) => typeof x === 'string')])].slice(0, MAX); });
  p.has = (key) => p.list.includes(key);
  p.toggle = (key) => {
    p.list = p.has(key) ? p.list.filter((k) => k !== key) : [...p.list, key].slice(-MAX);
    return writeJson(cs, KEY, p.list);
  };
  return p;
}

// T1 (критика A3, P2: два порядка лимитов): один порядок строк лимитов везде («Здоровье», «Бюджет») — закреплённые, потом
// по доле израсходованного (heat: сверх лимита — больше 1, выше всех); строка без чисел (heat null) — в конце, как была.
// Закреплённого лимита в месяце нет — пропускаем. Строки регулярных (ops.regular) не закрепляются: у них нет лимита
export function order(rows, pins = []) {
  const on = (l) => !!(l.ops && l.ops.limit && pins.includes(l.ops.limit));
  const heat = (l) => (l.heat == null || Number.isNaN(l.heat) ? -Infinity : l.heat);
  const sorted = [...rows].map((l, i) => ({ l, i })).sort((a, b) => heat(b.l) - heat(a.l) || a.i - b.i).map((x) => x.l);
  return [...sorted.filter(on).map((l) => ({ ...l, pinned: true })), ...sorted.filter((l) => !on(l))];
}

const SAID = { on: 'Закреплено на «Здоровье»', off: 'Откреплено' };

// закрепление на экране лимита (T1, критика A3, P3: кнопка «Закрепить» в обоих состояниях). Не закреплён — кнопка
// «Закрепить на «Здоровье»» и строка, зачем; закреплён — «Закреплено ✓» и кнопка «Открепить». У обеих кнопок один ключ
// фокуса: после нажатия фокус остаётся на месте; что сделано, диктор слышит из живой зоны (data-say строки).
// X1 (критика 29.11, P3): булавки нет — её форма спорила с 📌 обязательного платежа; закреплённое — словами
export function pinControl(key, entry, nav) {
  if (!key || !nav.pins) return null;
  const on = nav.pins.has(key);
  const flip = () => { entry.pinTouched = true; nav.pins.toggle(key); nav.render(); };
  const say = entry.pinTouched ? SAID[on ? 'on' : 'off'] : null;
  if (on) {
    return h('div', { class: 'pin-row on' },
      h('span', { class: 'pin-state' }, 'Закреплено ✓'),
      h('button', { type: 'button', class: 'link pin-toggle', 'data-focus': 'pin-toggle',
        'aria-label': 'Открепить от «Здоровья»', on: { click: flip } }, 'Открепить'),
      h('p', { class: 'pin-note muted small', 'data-say': say }, 'Стоит первым в лимитах «Здоровья».'));
  }
  return h('div', { class: 'pin-row' }, h('button', { type: 'button', class: 'chip-btn pin-toggle', 'data-focus': 'pin-toggle',
    on: { click: flip } }, 'Закрепить на «Здоровье»'),
  h('p', { class: 'pin-note muted small', 'data-say': say }, say || 'Закреплённый лимит всегда наверху «Здоровья».'));
}

// экран операций лимита (screens.js): ключ — limit из запроса
export function pinToggle(entry, nav) {
  return pinControl(entry.ctx && entry.ctx.params && entry.ctx.params.limit, entry, nav);
}

// P5 (повтор ревью, статус): подпись над строками «осталось N» (норма месяца кончилась) стоит ТОЛЬКО над блоком лимитов в
// пределах, а не над всей карточкой. Закреплённые — своя группа («Закреплённые»), остальные после неё — «Остальные», пока
// блок «осталось» не начался. X1 (критика 29.11, P3): группа «Закреплённые» — всегда, когда есть закреплённые: она и есть
// знак закрепления (значка-булавки у строки нет). Норма не кончилась — подписи «осталось» нет. rows — после order();
// isLeft(row) — у строки есть «осталось N»; draw(row) — её DOM; возвращает плоский список узлов для карточки
export const PINNED_LABEL = 'Закреплённые';
export const REST_LABEL = 'Остальные';
export function captioned(rows, { normGone, isLeft, leftLabel, draw }) {
  const cap = (text) => h('div', { class: 'within-head small muted' }, text);
  const pinned = rows.filter((r) => r.pinned);
  if (!normGone && !pinned.length) return rows.map(draw);
  const out = [];
  const rest = rows.filter((r) => !r.pinned);
  if (pinned.length) {
    out.push(cap(PINNED_LABEL), ...pinned.map(draw));
    if (rest.length && !(normGone && isLeft(rest[0]))) out.push(cap(REST_LABEL));
  }
  let done = !normGone;
  for (const r of rest) {
    if (!done && isLeft(r)) { out.push(cap(leftLabel)); done = true; }
    out.push(draw(r));
  }
  return out;
}
