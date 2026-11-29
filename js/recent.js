// Поиск в «Операциях» (этап F): «Недавние» (5 последних запросов с находками, у каждого человека свои, CloudStorage),
// подсказки из списка месяца, «×». Список и подсказки видны, пока поле в фокусе и пусто (CSS :focus-within).
import { h, icon, tap, ICONS } from './dom.js';
import { readJson, writeJson } from './keep.js';

export const KEY = 'recent_q';
const MAX = 5;
const SHOWN = 3;
const low = (s) => s.toLowerCase();

// запрос запоминаем после находок; набор по буквам («ли» → «лид») заменяет прежний, стёртая буква — нет
export function add(list, q) {
  const t = String(q).trim();
  if (t.length < 2) return list;
  if (list.length && low(list[0]).startsWith(low(t))) return list;
  return [t, ...list.filter((x) => !low(t).startsWith(low(x)))].slice(0, MAX);
}

export const drop = (list, q) => list.filter((x) => x !== q);

// места (3) и категории (2), что чаще всего встречаются в загруженном списке месяца; уже в «Недавних» не повторяем
export function suggest(pages, recent = []) {
  const seen = new Set(recent.map(low));
  const top = (counts, n) => [...counts].filter(([w]) => !seen.has(low(w))).sort((a, b) => b[1] - a[1]).slice(0, n).map(([w]) => w);
  const where = new Map();
  const cats = new Map();
  for (const p of pages) {
    for (const d of p.days || []) {
      for (const o of d.ops || []) {
        if (o.kind === 'transfer' || o.kind === 'exchange') continue;
        if (o.where) where.set(o.where, (where.get(o.where) || 0) + 1);
        for (const c of o.cats || []) cats.set(c, (cats.get(c) || 0) + 1);
      }
    }
  }
  const places = top(where, 3);
  const used = new Set([...seen, ...places.map(low)]);
  const cat = [...cats].filter(([w]) => !used.has(low(w))).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([w]) => w);
  return [...places, ...cat];
}

// состояние: list — в памяти страницы, ready — когда прочитано из CloudStorage
export function createRecent(cs) {
  const r = { list: [] };
  const save = () => writeJson(cs, KEY, r.list);
  r.ready = readJson(cs, KEY, []).then((v) => { if (Array.isArray(v)) r.list = [...new Set([...r.list, ...v.filter((x) => typeof x === 'string')])].slice(0, MAX); });
  r.remember = (q) => { const next = add(r.list, q); if (next !== r.list) { r.list = next; save(); } };
  r.forget = (q) => { r.list = drop(r.list, q); save(); };
  return r;
}

// «×» в поле и панель подсказок; sync(value) вызывает поле при наборе. run(q) — искать сразу, clear() — стереть
export function searchBits(entry, nav, { run, clear }) {
  // Y2: на виду не больше трёх подсказок, недавние первыми; остальное — по набору букв
  const recent = (nav.recent ? nav.recent.list : []).slice(0, SHOWN);
  const tips = suggest(entry.pages, recent).slice(0, SHOWN - recent.length);
  const chip = (q) => h('button', { type: 'button', class: 'chip-btn', 'aria-label': `Искать: ${q}`, 'data-focus': `suggest:${q}`,
    on: { click: () => { tap(); run(q); } } }, q);
  const recentRow = (q) => h('span', { class: 'recent-item' }, chip(q),
    h('button', { type: 'button', class: 'recent-drop', 'aria-label': `Убрать из недавних: ${q}`, 'data-focus': `recent-drop:${q}`,
      on: { click: () => { tap(); nav.recent.forget(q); nav.focus('ops-q'); nav.render(); } } }, icon(ICONS.close, 14)));
  const value = entry.typed ?? entry.f.q;
  const panel = h('div', { class: 'search-suggest', hidden: !!value || (!recent.length && !tips.length),
    'data-empty': !recent.length && !tips.length ? '1' : null },
  recent.length ? h('div', { class: 'suggest-group' }, h('p', { class: 'suggest-title muted small' }, 'Недавние'),
    h('div', { class: 'chips wrap' }, ...recent.map(recentRow))) : null,
  tips.length ? h('div', { class: 'suggest-group' }, h('p', { class: 'suggest-title muted small' }, 'Попробуйте'),
    h('div', { class: 'chips wrap' }, ...tips.map(chip))) : null);
  panel.addEventListener?.('mousedown', (e) => e.preventDefault());   // X2: фокус остаётся в поле — панель не исчезает до клика
  const x = h('button', { type: 'button', class: 'search-clear', 'aria-label': 'Очистить поиск', 'data-focus': 'search-clear', hidden: !value,
    on: { click: () => { tap(); clear(); } } }, icon(ICONS.close, 16));
  const sync = (v) => {
    if (v) { panel.setAttribute('hidden', ''); x.removeAttribute('hidden'); }
    else { if (!panel.getAttribute('data-empty')) panel.removeAttribute('hidden'); x.setAttribute('hidden', ''); }
  };
  return { panel, x, sync };
}

// Enter ищет сразу; Escape с текстом стирает его, в пустом поле — ничего: фокус остаётся в поле (T2: blur() уводил его в BODY)
export function searchKey(e, entry, find) {
  if (e.key === 'Enter') { e.preventDefault(); find((e.target.value ?? entry.typed ?? '').trim()); return; }
  if (e.key !== 'Escape') return;
  e.preventDefault();
  if (e.stopPropagation) e.stopPropagation();
  if (e.target.value) { e.target.value = ''; find(''); }
}
