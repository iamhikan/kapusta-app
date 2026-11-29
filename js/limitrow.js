// Строка лимита (DOM): «Лимиты» на «Здоровье», «Скрытые лимиты», регулярные в «Бюджете». Тап — операции лимита за
// месяц. Диктор слышит строку одной фразой словами — «транспорт: 24 930 из 5 876, сверх на 19 054» (после v3,
// critique 12.11, P2 № 4), видимые числа от него скрыты; состояние полоски — словами, цвет он не видит.
// Редизайн U1 (28.11, ревью p48a, находка 2): перерасход в строке — одна кодировка: штриховка полосы за меткой лимита и
// слово «сверх N» под полосой, у штриховки. Плашки, красного числа и красной заливки до лимита нет: до метки полоса —
// «лимит израсходован» (нейтральный цвет), тревога — только то, что за ней. Легенды цветов нет — смысл в справке.
// Здесь же — общие кусочки грамматики экранов U1: термин справки (.term, лист — этап U2) и фраза из частей.
import { h, icon, ICONS } from './dom.js';

const pct = (x) => `${(x * 100).toFixed(1)}%`;

// термин со справкой: кнопка .term с data-help (обработчик и вид — этап U2); ключ фокуса — help:<тема>. text — строка
// или узлы (слово зоны — с точкой перед ним)
export function term(text, topic, key = topic) {
  return h('button', { type: 'button', class: 'term', 'data-help': topic, 'data-focus': `help:${key}` }, text);
}

// фраза из частей: строка — как есть; { text, help } — термин; { text, over } — перерасход словом (чернила
// предупреждения; calm — покрыто резервом); { text, soft } — продолжение вывода обычным начертанием (W1: оговорка в
// той же фразе); { text, tone } — слово зоны месяца: перед ним точка цвета зоны (этап V:
// зона — одним знаком, слово — цветом текста); tail — знак вплотную после части («:», «.») — внутри неё: кнопка
// термина — своя коробка (inline-block), и при крупном тексте знак после неё уходил в начало строки
export function words(parts) {
  return parts.flatMap((p) => {
    if (typeof p === 'string') return p;
    const text = p.text + (p.tail || '');
    const inner = p.help ? term(text, p.help, p.key) : text;
    if (p.over) return h('span', { class: `over-word${p.calm ? ' calm' : ''}` }, inner);
    if (p.soft) return h('span', { class: 'verdict-soft' }, inner);
    if (p.tone == null) return inner;
    // W1 (стенд, 195 px): точка — внутри кнопки термина, перед словом: кнопка переносится целиком, и точка оставалась
    // одна в строке над словом зоны
    // слово зоны — цветом зоны, как плашка зоны в «Родном» (p50a)
    const dot = h('span', { class: `zone-dot ${p.tone || 'muted'}`, 'aria-hidden': 'true' });
    return h('span', { class: `zone-word ${p.tone || 'muted'}` }, p.help ? term([dot, text], p.help, p.key) : [dot, text]);
  });
}

// P5 (повтор ревью, узнавание): значки 🔁 📌 — одна легенда над каждым списком, где они есть («Операции», день, категория,
// «Здоровье», «Бюджет»); значок — для глаз (aria-hidden), слово — всем. У самого значка — title и слово диктору
export const GLYPH_WORDS = { '🔁': 'регулярная', '📌': 'обязательная' };
export function glyphLegend(glyphs) {
  const used = Object.keys(GLYPH_WORDS).filter((g) => glyphs.includes(g));
  if (!used.length) return null;
  return h('p', { class: 'marks-hint small' }, ...used.flatMap((g, i) => [i ? ' · ' : '', h('span', { 'aria-hidden': 'true' }, g), ` ${GLYPH_WORDS[g]}`]));
}

// W1 (критика 29.11, согласованность: «продукты» на «Здоровье» и в «Бюджете», «Продукты» в «Категориях»): имя строки —
// с заглавной везде, где оно стоит первым словом строки (лимит, регулярная, строки «Бюджета»); данные и ключи фокуса —
// словом fin, как были. В середине фразы («Все операции «продукты»») — строчной
export const rowName = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);

// фраза диктора: имя, «N из M», сверх на сколько (или состояние полоски), сколько осталось (R1), подпись под полосой
export function limitSay(l) {
  return [`${rowName(l.name)}: ${l.spent} из ${l.limit}`, l.over ? l.over.replace(/^сверх/, 'сверх на') : l.state, l.over ? '' : l.left,
    l.hint, l.glyph ? `${GLYPH_WORDS[l.glyph]} трата` : '', l.pinned ? 'закреплён' : '']
    .filter(Boolean).join(', ');
}

// полоса (палитра «Родной», p50a, возвращена 29.11.2026): в лимите — доля цветом состояния и черта плана; сверх —
// сплошная часть до метки лимита (limitAt), дальше штриховка того же цвета. Черта плана сверх лимита — только если её
// просят (сводка месяца: «план на сегодня»)
// hair — тоньше строки (Y1: компактная строка сверх в спокойном месяце)
export function meter({ fill, limitAt = null, plan = null, color = 'var(--bar-green)', thin = true, hair = false }) {
  const at = limitAt == null ? null : pct(limitAt);
  return h('span', { class: hair ? 'bar hair' : thin ? 'bar thin' : 'bar', 'aria-hidden': 'true' },
    h('span', { class: `fill${at ? ' to-mark' : ''}`, style: { width: pct(fill), background: color } }),
    at ? h('span', { class: 'over', style: { left: at, color } }) : null,
    at ? h('span', { class: 'limit-mark', style: { left: at } }) : null,
    plan == null ? null : h('span', { class: 'plan-mark soft', style: { left: pct(plan) } }));
}

// полоска лимита (правка 1, ui-ux-pro-max 13.11): сверх лимита черты плана нет — лимит уже пройден. Общая с «Категориями»
export function limitBar(l, plan = null, hair = false) {
  return meter({ fill: l.fill, limitAt: l.limitAt, plan: l.limitAt == null ? plan : null, color: l.color || 'var(--bar-green)', hair });
}

// легенда полос одной строкой под выводом «Лимитов» (палитра «Родной», p50a): цвет — образцом полоски, перерасход —
// штриховкой, лимит — меткой. Диктору не нужна: состояние строки он слышит словами
export function limitLegend(items) {
  if (!items || !items.length) return null;
  const swatch = (l) => (l.mark ? h('span', { class: 'swatch-mark' })
    : h('span', { class: l.hatch ? 'swatch-hatch' : 'swatch-bar', style: l.hatch ? { color: l.color } : { background: l.color } }));
  return h('div', { class: 'legend limit-legend muted small', 'aria-hidden': 'true' },
    ...items.map((l) => h('span', { class: 'legend-item' }, swatch(l), l.text)));
}

// строка-вывод над лимитами «Здоровья» (S1, ревью ui2 P1: была сверка из пяти чисел и «Подробнее» под ней): одна
// короткая фраза без чисел; подробности — под «Подробнее» в сводке. Нечего сказать — null
export function limitsSummary(parts) {
  if (!parts || !parts.length) return null;
  return h('div', { class: 'limits-sum' }, h('p', { class: 'limits-line' }, ...words(parts)));
}

// одна строка лимита на всех экранах (T1, критика A3, P2: было три вида — полоса, короткая строка, строка «Бюджета»):
// имя, «N из M», полоса, под ней «сверх N» или «осталось N». Закреплён — слышно диктору, на глаз — подпись группы. l — строка view().limits, скрытого лимита или gauge
// «Бюджета»; plan — доля месяца для черты (null — без черты); open — по тапу
// Y1 (критика раунда 10, иерархия: спокойный вывод, потом пять полных штрихованных строк): compact — строка сверх в
// месяце со спокойным выводом: имя и «сверх N» одной строкой, под ними тонкая тихая полоса; «N из M» — у диктора и на
// экране лимита. Тревожный вывод — строки полные
export function limitRow(l, { plan = null, open, compact = false }) {
  const name = h('span', { class: 'limit-name' },
    l.glyph ? h('span', { class: 'limit-title' }, h('span', { class: 'ellipsis' }, rowName(l.name)),
      h('span', { class: 'limit-glyph', title: `${GLYPH_WORDS[l.glyph]} трата` }, l.glyph)) : h('span', { class: 'ellipsis' }, rowName(l.name)));
  if (compact && l.over) {
    return h('button', { type: 'button', class: 'limit compact', 'data-focus': l.focus || `limit:${l.name}`, on: { click: open } },
      h('span', { class: 'limit-body' },
        h('span', { class: 'sr' }, limitSay(l)),
        h('span', { class: 'row', 'aria-hidden': 'true' }, name,
          h('span', { class: `nowrap limit-sum over-word${l.covered ? ' calm' : ''}` }, l.over)),
        limitBar(l, null, true)),
      icon(ICONS.right, 16));
  }
  // под полосой: «сверх N» или «осталось N» (R1: в пределах лимита — сколько ещё можно) и подпись (покрыто резервом,
  // что делает с «Потрачено», вывод резерва)
  const first = l.over ? h('span', { class: `over-word${l.covered ? ' calm' : ''}` }, l.over)
    : l.left ? h('span', { class: 'limit-left' }, l.left) : null;
  const note = first || l.hint ? h('span', { class: 'limit-note small', 'aria-hidden': 'true' }, first,
    l.hint ? h('span', { class: 'muted' }, first ? ` · ${l.hint}` : l.hint) : null) : null;
  // focus — свой ключ строки (регулярная в «Бюджете», R-11: «regular:подписки»), иначе — лимит
  return h('button', { type: 'button', class: 'limit', 'data-focus': l.focus || `limit:${l.name}`, on: { click: open } },
    h('span', { class: 'limit-body' },
      h('span', { class: 'sr' }, limitSay(l)),
      h('span', { class: 'row', 'aria-hidden': 'true' },
        // значок регулярной (R-9): 🔁 или 📌 после имени, как в строке «Операций» и в чате. Имя и значок — одной группой:
        // узко многоточие у имени, значок виден. X1 (критика 29.11, P3: булавка закреплённого рядом с 📌 — два значка-
        // булавки в одном списке): у закреплённого значка нет — его группа подписана «Закреплённые» (captioned в pins.js)
        name,
        h('span', { class: 'nowrap limit-sum' }, h('b', {}, l.spent), h('span', { class: 'muted small' }, ` из ${l.limit}`))),
      limitBar(l, plan),
      note),
    icon(ICONS.right, 16));
}
