// «Категории»: ответы /api/categories и /api/series -> что видит человек. Суммы, доли, лимит периода и прошлый период
// считает сервер (fin api); страница раскладывает полосу долей, список и столбцы. Цвет закреплён за категорией (спека, «Графики»).
import { fmt } from './health.js';
import { dayLabel, plural, whole as dinars } from './ops.js';
import { prevText } from './period.js';
import { colorOf, OTHER } from './catcolor.js';
import { restOf } from './api.js';

export { colorOf, OTHER };   // цвет категории живёт в catcolor.js (правка 4): им же красит строки «Операций»

const SHORT = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const NAMES = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь',
  'декабрь'];
const OF = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const ABBR = ['янв.', 'февр.', 'марта', 'апр.', 'мая', 'июня', 'июля', 'авг.', 'сент.', 'окт.', 'нояб.', 'дек.'];
const SHADES = [100, 80, 66, 54, 44, 36, 28, 20];
const STRIP = 5;                    // полоса долей: 5 самых больших и «ещё N» (правка 2; было кольцо: 7 и «прочее»)

const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
// R2: одно правило — имя категории как отдельная подпись (строка списка, заголовок экрана, лист) с заглавной; в середине фразы — строчной
export const cap = upper;
// сравнение с прошлым периодом (общая грамматика U3): «больше на N» / «меньше на N», нейтральным цветом, без «+»;
// глазам — стрелка, диктору — слова
const diff = (n) => {
  const r = Math.round(n);
  return r > 0 ? { text: `↑ ${fmt(r)}`, say: `больше на ${fmt(r)}` } : r < 0 ? { text: `↓ ${fmt(-r)}`, say: `меньше на ${fmt(-r)}` }
    : { text: '0', say: 'без изменений' };
};
const short = (iso) => `${iso.slice(8)}.${iso.slice(5, 7)}`.replace(/^0/, '');

function cmpHead(prev, from) {
  // P6 (ревью, язык): шапка столбца — словами, как вывод над полосой («к 1–28 октября»); у года — «к 2025» (долг 12.11)
  const y = prev.from.slice(0, 4);
  if (from.endsWith('-01-01') && prev.from === `${y}-01-01` && prev.to.startsWith(y) && !from.startsWith(y)) return `к ${y}`;
  return `к ${prevText(prev, from)}`;
}

// P6 (ревью, согласованность): у каждой категории с лимитом одна форма — полоса лимита, «из N» / «сверх N» справа.
// Общий лимит — та же полоса (всего лимита) и подпись «лимит «…»»; общий с тем же именем, что у категории, — как свой
const mine = (l, name = '') => !!l && (!!l.own || l.name.trim().toLowerCase() === String(name).trim().toLowerCase());
const limitText = (l, name) => (!l ? '' : mine(l, name) ? `лимит ${fmt(l.limit)}` : `лимит «${l.name}»`);
const limitOf = (l) => (l.spent > l.limit ? `сверх ${fmt(l.spent - l.limit)}` : `из ${fmt(l.limit)}`);

// полоска к лимиту — как на «Здоровье» (правка 2): сверх — до потраченного, лимит — метка (limitAt). Этап V:
// и цвет — как на «Здоровье»: нейтральная заливка, сверх — штриховка чернилами предупреждения (не цвет категории)
function barOf(l) {
  const [used, over] = ['var(--bar-used)', 'var(--over)'];
  if (!(l.limit > 0)) return l.spent > 0 ? { fill: 0, limitAt: 0, color: over } : { fill: 0, limitAt: null, color: used };
  const share = l.spent / l.limit;
  return share > 1 ? { fill: l.limit / l.spent, limitAt: l.limit / l.spent, color: over } : { fill: Math.max(0, share), limitAt: null, color: used };
}

function head(body) {
  const l = body.limit;
  const over = l && l.spent > l.limit;
  const fill = !l ? null : l.limit > 0 ? Math.min(1, l.spent / l.limit) : 1;
  return {
    // этап V: полоса — как у строки лимита (метка и штриховка сверх); tone — только для слова «сверх», не для числа
    title: upper(body.name || ''), sum: fmt(body.total), fill, tone: over ? 'bad' : '', bar: l ? barOf(l) : null,
    note: !l ? '' : mine(l, body.name) ? (over ? `сверх лимита ${fmt(l.spent - l.limit)}` : `из лимита ${fmt(l.limit)}`)
      : `лимит «${l.name}»: ${fmt(l.spent)} из ${fmt(l.limit)}`,
  };
}

// вывод итога словами: «на 335 670 меньше, чем 1–28 октября» (было зелёное «−335 670»)
function cmpOf(delta, when, was) {
  const r = Math.round(delta);
  const than = r ? `чем ${when}` : `сколько ${when}`;
  const lead = r ? `на ${fmt(Math.abs(r))} ${r > 0 ? 'больше' : 'меньше'},` : 'столько же,';
  return { text: `${lead} ${than}`, lead, than, sub: `было ${fmt(was)}` };
}

export function catsView(input) {
  const sub = !!input.cat;
  // R-31 п. 3: в подкатегориях траты самой категории — «прочие продукты» в списке, полосе, у диктора и в самых дорогих.
  // Только рядом с другими подкатегориями: одна строка — вся категория, «прочие» говорили бы о других, которых нет
  const own = sub && input.cats.some((c) => !c.exact) ? restOf : (n) => n;
  const body = sub ? { ...input, cats: input.cats.map((c) => (c.exact ? { ...c, name: own(c.name) } : c)),
    top: (input.top || []).map((o) => ({ ...o, cats: (o.cats || []).map((n) => (n === input.name ? own(n) : n)) })) } : input;
  const base = sub ? colorOf(body.cat) : null;
  const rows = body.cats.map((c, i) => ({
    key: c.key, name: c.name, sum: fmt(c.rsd), share: `${Math.round(c.share * 100)}\u00a0%`,
    delta: c.prev == null ? '' : diff(c.rsd - c.prev).text, deltaTone: '', deltaSay: c.prev == null ? '' : diff(c.rsd - c.prev).say,
    color: sub ? `color-mix(in srgb, ${base} ${SHADES[Math.min(i, SHADES.length - 1)]}%, var(--track))` : colorOf(c.key),
    limit: sub ? '' : limitText(c.limit, c.name), exact: !!c.exact,
    limitLabel: !sub && c.limit && !mine(c.limit, c.name) ? limitText(c.limit, c.name) : '',
    bar: !sub && c.limit ? barOf(c.limit) : null,
    of: !sub && c.limit ? limitOf(c.limit) : '',
  }));
  // полоса долей (правка 2): 5 самых больших и «ещё N»; минусовые (возвраты больше трат) — только в списке
  const plus = body.cats.map((c, i) => ({ ...c, color: rows[i].color })).filter((c) => c.rsd > 0);
  const many = plus.length > STRIP + 1;
  const parts = many ? plus.slice(0, STRIP) : plus;
  const others = many ? plus.slice(STRIP) : [];
  const rest = others.reduce((s, c) => s + c.rsd, 0);
  const whole = parts.reduce((s, c) => s + c.rsd, 0) + rest || 1;
  const part = (name, rsd, color, more = false) => ({ name, color, more, share: rsd / whole, pct: `${Math.round((rsd / whole) * 100)}\u00a0%` });
  const strip = parts.map((c) => part(c.name, c.rsd, c.color));
  if (rest > 0) strip.push(part(`ещё ${plural(others.length, ['категория', 'категории', 'категорий'])}`, rest, OTHER, true));
  const prev = body.prev;
  const out = {
    total: fmt(body.total), rows, strip,
    aria: `Траты: ${[...parts.map((c) => `${c.name} ${fmt(c.rsd)}`), rest > 0 ? `прочее ${fmt(rest)}` : null].filter(Boolean).join(', ')}`,
    cmp: prev ? cmpOf(body.total - prev.total, prevText(prev, body.from), prev.total) : null,
    cmpHead: prev ? 'к прошлому' : '',   // P7: шапка — в одну строку; период — в подписи экрана, полностью — cmpFull (имя строки)
    cmpFull: prev ? cmpHead(prev, body.from) : '',
    rowClass: prev ? 'cat-row' : 'cat-row no-cmp',     // без сравнения (до начала учёта) — без колонки «к …»
    empty: !body.cats.length,
  };
  if (sub) {
    out.head = head(body);
    out.top = topOf(body.top);
  }
  return out;
}

export const topOf = (list) => (list || []).map((o) => ({ ref: o.ref, where: o.where,
  sub: [dayLabel(o.date), (o.cats || []).join(', ')].filter(Boolean).join(' · '), amount: dinars(o.rsd) }));

// правка 6 (ui-ux-pro-max, 13.11): подписи 12 px; справа — поле под «норма N» у черты последнего месяца; у текущего
// месяца — «по 13.11» под именем (было: 10 px, черта без числа, «текущий месяц светлее» — сноской)
export const BARS = { width: 330, height: 186, top: 20, bottom: 140, label: 50 };

export function barsView(s, today = '') {
  const pts = s.points;
  const max = Math.max(1, ...pts.map((p) => p.rsd), ...pts.map((p) => p.norm || 0)) * 1.08;
  const last = [...pts].reverse().find((p) => p.norm != null);
  const plot = BARS.width - (last ? BARS.label : 0);
  const step = plot / Math.max(pts.length, 1);
  const w = Math.min(30, step * 0.66);
  const y = (v) => +(BARS.bottom - (Math.max(0, v) / max) * (BARS.bottom - BARS.top)).toFixed(1);
  // W3: дата словами («по 29 ноября»); под столбцом, где тесно, — «по 29 нояб.»
  const upto = today ? `по ${Number(today.slice(8))} ${OF[Number(today.slice(5, 7)) - 1]}` : '';
  const uptoShort = today ? `по ${Number(today.slice(8))} ${ABBR[Number(today.slice(5, 7)) - 1]}` : '';
  const bars = pts.map((p, i) => {
    const m = Number(p.from.slice(5, 7)) - 1;
    const x = +(i * step + (step - w) / 2).toFixed(1);
    return { m: SHORT[m], v: String(Math.round(p.rsd / 1000)), x, w: +w.toFixed(1), cx: +(x + w / 2).toFixed(1),
      y: y(p.rsd), h: +(BARS.bottom - y(p.rsd)).toFixed(1), partial: p.partial, normY: p.norm == null ? null : y(p.norm),
      upto: p.partial ? uptoShort : '' };
  });
  return {
    bars,
    norm: last ? { x: plot + 4, y: y(last.norm), value: String(Math.round(last.norm / 1000)) } : null,
    note: `${s.scope === 'scale' ? 'в лимитах' : 'все траты'}, тыс. RSD`,
    legend: pts.some((p) => p.partial) ? `Контур — месяц ещё идёт${upto ? `, данные ${upto}` : ''}.` : '',
    aria: `Траты по месяцам, тысяч RSD: ${pts.map((p, i) => `${NAMES[Number(p.from.slice(5, 7)) - 1]} ${bars[i].v}`
      + (p.partial ? ' на сегодня' : '')).join(', ')}${last ? `; норма ${Math.round(last.norm / 1000)}` : ''}`,
  };
}
