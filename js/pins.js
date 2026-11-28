// Закреплённые лимиты (этап F): человек закрепляет лимит на экране его операций, и на «Здоровье» он стоит первым —
// и в свёрнутом списке тоже. Хранится в CloudStorage, у каждого человека свой список (ключ budget-лимита, как в /api/tx).
import { h, icon } from './dom.js';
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

// view().limits и view().top с закреплёнными впереди (в порядке сервера); закреплённого лимита в месяце нет — пропускаем.
// Строки регулярных (ops.regular) не закрепляются: у них нет лимита
export function arrange(v, pins) {
  if (!pins.length) return { limits: v.limits, top: v.top };
  const on = (l) => !!(l.ops && l.ops.limit && pins.includes(l.ops.limit));
  const front = v.limits.filter(on).map((l) => ({ ...l, pinned: true }));
  const rest = (list) => list.filter((l) => !on(l));
  return { limits: [...front, ...rest(v.limits)], top: [...front, ...rest(v.top)] };
}

export const pinIcon = (size = 14) => icon(['M12 17v5', 'M9 3h6l-1 6 3 3H7l3-3z'], size);

// переключатель на экране операций лимита: кнопка с одной подписью и aria-pressed (S2: подпись не меняется — раньше
// «Закрепить» / «Открепить» вместе с aria-pressed давали два состояния сразу). Под кнопкой — строка: до нажатия объясняет,
// после — подтверждает («Закреплено на «Здоровье»»), и это же слышит диктор (data-say)
export function pinToggle(entry, nav) {
  const key = entry.ctx && entry.ctx.params && entry.ctx.params.limit;
  if (!key || !nav.pins) return null;
  const on = nav.pins.has(key);
  const note = !entry.pinTouched ? { text: 'Закреплённый лимит всегда наверху «Здоровья».' }
    : { text: on ? 'Закреплено на «Здоровье»' : 'Откреплено', say: true };
  return h('div', { class: 'pin-row' }, h('button', { type: 'button', class: `chip-btn pin-toggle${on ? ' on' : ''}`,
    'aria-pressed': String(on), 'data-focus': 'pin-toggle',
    on: { click: () => { entry.pinTouched = true; nav.pins.toggle(key); nav.render(); } } }, pinIcon(16), 'Закрепить на «Здоровье»'),
  h('p', { class: 'pin-note muted small', 'data-say': note.say ? note.text : null }, note.text));
}
