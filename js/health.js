// «Здоровье»: ответ /api/health -> что видит человек. Только строки и доли; цифры считает сервер (fin api), страница
// их не пересчитывает и не фильтрует: что видит зритель, решает сервер.
import { tileOf } from './tiles.js';

const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь',
  'Ноябрь', 'Декабрь'];
const OF_MONTH = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября',
  'ноября', 'декабря'];
const SYMBOL = { EUR: '€', RUB: '₽' };
const FOR_MONTH = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь',
  'ноябрь', 'декабрь'];
// fast — выше плана на сегодня (решение 46); none — месяц без курса, нормы нет (решение 81): плашка серая, как ⚪️ в чате
const ZONE = { ok: 'good', fast: 'fast', savings: 'warn', over: 'bad', none: 'muted' };
// решение 50: «тратим быстрее плана» шлёт сервер; прежний сервер (и снимок до p14a) — «быстрее плана»
const OLD_WORD = { 'быстрее плана': 'тратим быстрее плана' };
// этап V (одна полоса на всех экранах): в лимите — одна нейтральная заливка (--bar-used), «выше плана» видно по черте
// плана и слышно словами диктора; сверх — штриховка за меткой лимита чернилами предупреждения (--over); перерасход,
// который покрыл резерв (решение 63), — серой штриховкой: спокойно. Смысл — в справке «Лимиты».
// решение 82 (Б6, М5): цвет и слово диктору — по state лимита, точке градусника в чате (gauge.state): свои пороги и
// своё «покрыто резервом» страница не считает. Итог месяца: в плане — «в лимите»
const COLOR = { ok: 'var(--bar-used)', fast: 'var(--bar-used)', over: 'var(--over)', covered: 'var(--muted)' };
const SAY = { ok: 'в плане', fast: 'выше плана', over: 'сверх лимита', covered: 'сверх лимита, покрыто резервом' };
export const TOP = 6;   // лимитов сразу; остальные — по «Все N»
// группы остатков (решение 48), порядок показа; прежний сервер без group — одна группа без заголовка
const GROUPS = [['cash', 'Наличные'], ['cards', 'Карты и счета'], ['business', 'Бизнес'], ['debts', 'Долги']];

export function fmt(n) {
  const s = Math.round(Math.abs(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return (n < 0 ? '−' : '') + s;
}

export function amountLines(obj) {
  // динары первыми, остальные валюты — по алфавиту: «150 000 RSD», «1 000 €»
  const order = Object.keys(obj).sort((a, b) => (a !== 'RSD') - (b !== 'RSD') || a.localeCompare(b));
  return order.map((cur) => `${fmt(obj[cur])} ${SYMBOL[cur] || cur}`);
}

export const amounts = (obj) => amountLines(obj).join(' · ');

function balanceGroups(balances) {
  // решения 47, 48: строка — плитка, имя, суммы в две строки; группы по типу, у прежнего сервера — одна без заголовка
  const row = (b) => ({ name: upper(b.name), lines: amountLines(b.amounts || {}), tile: tileOf(b.account, b.name),
    ops: { account: b.account } });
  if (!balances.some((b) => b.group)) return balances.length ? [{ title: '', rows: balances.map(row) }] : [];
  return GROUPS.map(([key, title]) => ({ title, rows: balances.filter((b) => (b.group || 'cards') === key).map(row) }))
    .filter((g) => g.rows.length);
}

export function shiftMonth(month, by) {
  const [y, m] = month.split('-').map(Number);
  const i = y * 12 + (m - 1) + by;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
}

const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function when(stamp) {
  // «2026-11-11 08:11» (время записи ботом) или «2026-11-11» -> «11.11 в 08:11» / «11.11»
  const [day, time] = String(stamp).split(/[ T]/);
  const [, m, d] = day.split('-');
  return `${d}.${m}` + (time ? ` в ${time.slice(0, 5)}` : '');
}

function reserveHit(limits) {
  // резерв — строка с eaten: его сжал перерасход других лимитов (fin budget, решения 28, 51); hit — чей перерасход.
  // short — резерв кончился и покрыл не всё: сервер тогда не ставит covered никому, и перерасход — over (решение 82)
  const res = limits.find((l) => l.eaten);
  if (!res) return null;
  const hit = limits.filter((l) => l.over > 0 && l !== res);
  return { res, hit, short: hit.some((l) => l.state === 'over') };
}

const quoted = (rows) => rows.map((l) => `«${l.label}»`).join(', ');

// «1 трата», «3 траты», «13 лимитов» (как plural в ops.js: тот модуль сам берёт fmt отсюда)
function count(n, [one, few, many]) {
  const d = n % 10;
  const t = n % 100;
  return `${n} ${d === 1 && t !== 11 ? one : d >= 2 && d <= 4 && (t < 12 || t > 14) ? few : many}`;
}

// подпись строки сверх нормы (R-9): что она делает с «Потрачено». Повтор 2 ревью (находки 1, 2): числа в подписи нет —
// оно в слове «сверх 406»; «+» — только выигрыш. R1 (ревью ui2, язык 2): было «в «Потрачено» идёт только то, что сверх
// нормы» — «норма» здесь не норма месяца, а обычная сумма этой траты; теперь — словами семьи
export const OVER_HINT = 'обычная сумма заложена заранее, в «Потрачено» идёт только разница';
// перерасход — словом, а не «+N»: «+» на экранах значит приход и выигрыш (повтор 2 ревью p48a, находка 1)
const overBy = (n) => `сверх ${fmt(n)}`;
const over = (text, extra = {}) => ({ text, over: true, ...extra });

// весь перерасход других лимитов, который должен был покрыть резерв, и сколько из него не покрыто
function shortOf(r) {
  const all = r.hit.reduce((sum, l) => sum + l.over, 0);
  return { all, left: all - r.res.eaten };
}

// подробности резерва (решение 51; R-10; повтор ревью п. 8) — свёрнуто под его строкой: слагаемые дают число строки
// («62 886 из 62 886»), «весь перерасход других» — сколько он должен был покрыть и чей
function reserveDetail(r) {
  if (!r) return '';
  const head = `Свои траты резерва ${fmt(r.res.spent - r.res.eaten)} и перерасход других лимитов ${fmt(r.res.eaten)}`
    + ` — вместе ${fmt(r.res.spent)}.`;
  return r.short ? `${head} Весь перерасход других — ${fmt(shortOf(r).all)}: ${quoted(r.hit)}.` : `${head} Покрыл ${quoted(r.hit)}.`;
}

// регулярные выше обычного: «1 регулярная трата», «3 регулярные траты»
const REGS = ['регулярная трата', 'регулярные траты', 'регулярных трат'];
const sumOver = (rows) => rows.reduce((s, l) => s + l.over, 0);

// R1 (ревью ui2, P1: «сверх 257» в сводке и «сверх 93 184» над лимитами без связи): перерасход лимитов и итог месяца
// связаны арифметикой нормы — норма = все лимиты с резервом: лимиты сверх N, резерв покрыл R, в других лимитах осталось
// U, регулярные выше обычного добавили G, итого месяц сверх K: N − R − U + G = K. Числа — сервера; каждое округлено, и
// сумма U строк расходится с остатком до 1 на строку: U берём так, чтобы фраза сходилась (N − R + G − K), если он не
// дальше этого допуска от суммы строк. Не сходится (прежний сервер, лимит вне нормы) или месяц в норме — null: тогда
// фраза без арифметики
function linkOf(h, rv, regs) {
  if (!rv || !rv.short || h.left == null || h.left >= 0) return null;
  const others = h.limits.filter((l) => l !== rv.res);
  const n = sumOver(others);
  const g = sumOver(regs);
  const u = n - rv.res.eaten + g + h.left;
  const rows = others.filter((l) => l.spent < l.limit).reduce((s, l) => s + l.limit - l.spent, 0);
  if (u < 0 || Math.abs(u - rows) > others.length + regs.length) return null;
  return { r: rv.res.eaten, u, g, k: -h.left };
}

// редизайн U1, этап V: итог над лимитами — первая строка-вывод видна, остальное — под «Подробнее». R1: первая строка
// говорит, сколько лимитов сверх и что с этим стало: резерв покрыл всё; или резерв кончился — и тогда, как перерасход
// лимитов дошёл до итога месяца (linkOf), а если связи числами нет — что остальное берётся из других лимитов (было
// «Не покрыто N — на столько меньше осталось другим лимитам»). Регулярные выше обычного — строкой под «Подробнее», если
// их числа нет во фразе. Цвет — только у слова «сверх N». Термины — только в строке-выводе. Ничего сверх — []
function overview(h, rv, regs) {
  const hot = h.limits.filter((l) => l.state === 'over' || l.state === 'covered');
  const reserve = (text) => ({ text, help: 'reserve' });
  const link = linkOf(h, rv, regs);
  const lines = [];
  if (hot.length) {
    const head = [`${count(hot.length, ['лимит', 'лимита', 'лимитов'])} из ${h.limits.length}: ${hot.length > 1 ? 'вместе ' : ''}`,
      over(`сверх\u00a0${fmt(sumOver(hot))}`, { help: 'over', calm: !!rv && !rv.short })];
    if (!rv) lines.push([...head, '.']);
    else if (!rv.short) lines.push([...head, ', ', reserve('резерв'), ' покрыл всё.']);
    else if (link) {
      lines.push([...head, '. ', reserve('Резерв'), ` покрыл ${fmt(link.r)} и кончился, в других лимитах осталось ${fmt(link.u)}`
        + (link.g ? `, регулярные траты выше обычного добавили ${fmt(link.g)}` : '') + '. Итого месяц ',
      over(`сверх нормы на\u00a0${fmt(link.k)}`), '.']);
    } else {
      const rest = sumOver(rv.hit) - rv.res.eaten;
      lines.push([...head, '. ', reserve('Резерв'), ` покрыл ${fmt(rv.res.eaten)} и кончился`
        + (rest > 0 ? `: остальные ${fmt(rest)} берутся из других лимитов.` : '.')]);
    }
  }
  if (regs.length && !(link && link.g)) {
    // без лимитов сверх эта строка — вывод: «сверх» в ней — термин справки
    lines.push([`${hot.length ? 'Ещё ' : ''}${count(regs.length, REGS)} выше обычного: ${regs.length > 1 ? 'вместе ' : ''}`,
      over(`сверх\u00a0${fmt(sumOver(regs))}`, hot.length ? {} : { help: 'over' }), '.']);
  }
  return lines;
}

function curveNote(h) {
  // решение 81: нормы нет — итог или прогноз без сравнения с нормой
  if (h.norm == null) return { text: h.closed ? `итог ${fmt(h.spent)}` : `прогноз ${fmt(h.forecast)}`, tone: '' };
  if (h.closed) {
    if (!h.curve.length) {   // кривая отрезана в снимке (решение 32) — по итогу
      return h.spent > h.norm ? { text: `итог ${fmt(h.spent)} · сверх нормы на ${fmt(h.spent - h.norm)}`, tone: 'bad' }
        : { text: `итог ${fmt(h.spent)} · в пределах нормы`, tone: 'good' };
    }
    const crossed = h.curve.find(([, total]) => total > h.norm);
    if (!crossed) return { text: `итог ${fmt(h.spent)} · в пределах нормы`, tone: 'good' };
    return { text: `итог ${fmt(h.spent)} · норма кончилась ${crossed[0]} ${OF_MONTH[Number(h.month.slice(5)) - 1]}`,
      tone: 'bad' };
  }
  // редизайн U1: «сверх нормы» уже сказано выводом сводки — у темпа прогноз, куда месяц придёт
  if (h.spent > h.norm && h.forecast == null) return { text: `сверх нормы на ${fmt(h.spent - h.norm)}`, tone: 'bad' };
  if (h.forecast > h.norm) return { text: `прогноз ${fmt(h.forecast)} · выше нормы на ${fmt(h.forecast - h.norm)}`, tone: 'warn' };
  return { text: `прогноз ${fmt(h.forecast)} · в пределах нормы`, tone: 'good' };
}

function scaleOf(h) {
  // решение 49: доля нормы — у «Потрачено» коротко («Потрачено · 50 %»); план на сегодня — подписью у черты (термин
  // справки: подпись видна и диктору). М9: норма 0 или меньше — доли и плана нет, как в градуснике чата
  if (!(h.norm > 0)) return { pct: '', plan: '', aria: h.spent > h.norm ? 'сверх нормы' : 'в пределах нормы' };
  const pct = `${Math.round((h.spent / h.norm) * 100)} %`;
  return { pct, plan: h.closed ? '' : fmt(h.plan_today), aria: `${pct} нормы` };
}

// полоса нормы — как полоса лимита (этап V): в норме — нейтральная доля нормы и черта плана; сверх — шкала до
// потраченного: метка нормы, за ней штриховка чернилами предупреждения; черта плана — на той же шкале. Зона месяца —
// не цветом полосы, а точкой у вывода. Нормы нет (0 или меньше) — всё потраченное сверх: штриховка от начала
function barOf(h) {
  const over = 'var(--over)';
  if (!(h.norm > 0)) return h.spent > 0 ? { fill: 0, limitAt: 0, plan: null, color: over } : { fill: 0, limitAt: null, plan: null, color: 'var(--bar-used)' };
  const plan = (scale) => (h.closed || h.plan_today == null ? null : Math.min(1, h.plan_today / scale));
  if (h.spent > h.norm) return { fill: h.norm / h.spent, limitAt: h.norm / h.spent, plan: plan(h.spent), color: over };
  return { fill: Math.max(0, h.spent / h.norm), limitAt: null, plan: plan(h.norm), color: 'var(--bar-used)' };
}

// R1 (ревью ui2: «Тратим отложенное» без объяснения): у каждого слова зоны — свой ответ справки; термин открывает его.
// Статус over — два слова сервера: «сверх дохода» (доход месяца известен) и «перерасход»
const ZONE_HELP = { ok: 'zone-ok', fast: 'zone-fast', savings: 'zone-savings', over: 'zone-over', none: 'zone-none' };
const zoneHelp = (z) => (z.status === 'over' && /дохода/.test(z.word) ? 'zone-income' : ZONE_HELP[z.status] || 'zone-ok');

// редизайн U1 (ревью p48a: «вывода словами нет»): первая строка сводки — одна фраза. Слово зоны сервера — термином
// справки, цвет — точкой; дальше — что из этого следует. R1: в норме — сначала сколько осталось, потом сколько можно в
// день (было только «можно в день», а «Осталось из нормы» — отдельным фактом ниже); норма исчерпана — слова чата
function verdictOf(h, zone) {
  const head = (tail) => ({ text: upper(zone.word), help: zone.help, tone: zone.tone, tail });
  if (h.norm == null) return [head('.')];
  if (h.left < 0) return [head(':'), ' норма исчерпана, ', over(overBy(-h.left)), '.'];
  if (!h.closed && h.per_day != null) {
    return [head(':'), ` осталось ${fmt(h.left)}, можно ~${fmt(h.per_day)} `, { text: 'в день', help: 'per-day' }, ' до конца месяца.'];
  }
  return [head(':'), ` осталось из нормы ${fmt(h.left)}.`];
}

// R1: что исчерпанная норма значит для оставшихся дней — второй фразой под выводом (только у идущего месяца). Дни — как
// «можно в день» в fin (days_left: с сегодняшним). Слова — без дохода: их видит и Ангелина
const DAYS = ['день', 'дня', 'дней'];
function meansOf(h) {
  if (h.closed || h.left == null || h.left >= 0) return '';
  const days = `До конца месяца ${count(h.days - h.day + 1, DAYS)}.`;
  if (h.zone.status === 'savings') return `${days} Всё, что потратим, пойдёт из денег, которые собирались отложить.`;
  if (zoneHelp(h.zone) === 'zone-income') return `${days} Отложить уже нечего: новые траты берём из запасов.`;
  return `${days} Каждая новая трата идёт сверх нормы.`;
}

// редизайн U1: под полосой — не больше двух фактов с подписями; что сказал вывод, второй раз не пишем. Первый — у
// итога месяца регулярные (решение 44); остаток нормы идущего месяца — в выводе (R1); второй — весь доход (только
// Алексею, решение 11) или, если перерасход покрыл резерв, — сколько в резерве осталось (решение 63)
function factsOf(h, rv) {
  const first = h.closed ? { label: 'Регулярные', value: fmt(h.regular) } : null;
  const second = h.available
    ? (h.available.left >= 0 ? { label: 'Весь доход, осталось', value: fmt(h.available.left), help: 'income' }
      : { label: 'Весь доход', value: overBy(-h.available.left), help: 'income', over: true })
    : rv && !rv.short ? { label: 'Резерв, осталось', value: fmt(rv.res.limit - rv.res.spent), help: 'reserve' } : null;
  return [first, second].filter(Boolean);
}

// группы вне итога остатков: [ключ, именительный, родительный]
const APART = [['business', 'бизнес', 'бизнеса'], ['debts', 'долги', 'долгов']];
const apartOf = (h) => APART.filter(([k]) => h.balances.some((b) => b.group === k));

// итог остатков (решения 48, 60): что он складывает — словами; группы вне итога (бизнес, долги) — названы
function balSumOf(h) {
  if (h.balances_total == null) return null;
  const out = apartOf(h).map(([, w]) => w);
  const many = out.length > 1 || out[0] === 'долги';
  const apart = out.length ? `; ${out.join(' и ')} ${many ? 'показаны отдельно и в итог не входят' : 'показан отдельно и в итог не входит'}` : '';
  return { label: `Наличные и карты${h.closed ? '' : ' сейчас'}`, value: `≈ ${fmt(h.balances_total)} RSD`,
    note: `в динарах по курсу НБС${apart}` };
}

// R1 (ревью ui2, минимализм 2): на «Здоровье» остатки — одной строкой: итог и что он складывает; список — экран «Остатки»
function balRowOf(h, title) {
  if (h.balances_total == null) return { title, value: '', sub: 'кошельки и счета' };
  const out = apartOf(h).map(([, , w]) => w);
  return { title, value: `≈ ${fmt(h.balances_total)} RSD`,
    sub: `наличные и карты по курсу НБС${out.length ? `, без ${out.join(' и ')}` : ''}` };
}

// R1 (ревью ui2: Ангелина спрашивает «можно ли ещё на X»): список по умолчанию — лимиты сверх (и покрытые резервом),
// строка резерва и ближние к своему лимиту в пределах лимита — не меньше двух, всего до TOP; порядок — сервера (горячие
// первыми). Регулярные выше обычного — в «Показать все»: их сумма — во фразе над лимитами
function topOf(limits) {
  const own = limits.filter((l) => !(l.ops && l.ops.regular));
  const hot = own.filter((l) => l.over);
  const near = own.filter((l) => !l.over && !l.note).slice(0, Math.max(2, TOP - hot.length - (own.some((l) => l.note) ? 1 : 0)));
  const keep = new Set([...hot, ...own.filter((l) => l.note), ...near]);
  return limits.filter((l) => keep.has(l));
}

export function view(h) {
  const [y, m] = h.month.split('-').map(Number);
  const rated = h.norm != null;   // решение 81: месяц без курса (до начала учёта) — нормы, плана и лимитов нет
  const plan = h.closed ? 1 : h.day / h.days;
  const rv = reserveHit(h.limits);
  const zone = { word: OLD_WORD[h.zone.word] || h.zone.word, tone: ZONE[h.zone.status], help: zoneHelp(h.zone) };

  const limits = h.limits.map((l) => {
    const share = l.limit ? l.spent / l.limit : 0;
    const calm = l.state === 'covered';   // решение 63: перерасход покрыл резерв — так сказал сервер
    // правка 1 (ui-ux-pro-max, 13.11): сверх лимита шкала строки — до потраченного; limitAt — метка лимита и начало штриховки
    const limitAt = share > 1 ? l.limit / l.spent : null;
    // решение 82: подпись — label, в «Операции» — key (имя budget.yaml)
    const row = { key: l.key, name: l.label, ops: { limit: l.key }, spent: fmt(l.spent), limit: fmt(l.limit),
      over: l.over ? overBy(l.over) : '', fill: limitAt ?? Math.max(0, Math.min(1, share)), limitAt,
      color: COLOR[l.state], state: h.closed && l.state === 'ok' ? 'в лимите' : SAY[l.state], covered: calm,
      // R1: в пределах лимита идущего месяца — сколько ещё можно («можно ли ещё на X»); у резерва — что он покрыл
      left: !h.closed && !l.eaten && l.spent <= l.limit ? `осталось ${fmt(l.limit - l.spent)}` : '' };
    if (calm) row.hint = 'покрыто резервом';
    // резерв: в шапке его операций — чей перерасход и сколько покрыто (решение 51); в строке — короткий вывод,
    // из чего он — свёрнуто под строкой (редизайн U1: было абзацем арифметики в строке)
    if (l.eaten) {
      row.note = `перерасход ${quoted(rv.hit)} · резерв покрыл ${fmt(l.eaten)}`;
      row.hint = `${rv.short ? 'кончился: ' : ''}покрыл перерасход других ${fmt(l.eaten)}`;
      row.detail = reserveDetail(rv);
    }
    return { ...row, heat: share };
  });
  // решение 86, вариант 2: перебор регулярной (связь, подписки, образование, спортпит) и коммуналки — строкой в списке, как лимит
  // сверх; лимита у неё нет — «из» её сумма в норме (у спортпита — с конвертом), тап — её операции
  const regulars = (h.regulars || []).map((r) => ({
    key: `regular:${r.key}`, name: r.label, ops: { regular: r.key }, limitWord: 'В норме',
    // R-9 (решение 98, ответ 6): значок — как метка в чате (коммуналка, kind mandatory, — 📌); подпись — что перебор
    // делает с «Потрачено». Основа суммы («обычно за месяц», конверт) — на экране регулярной
    glyph: r.kind === 'mandatory' ? '📌' : '🔁',
    spent: fmt(r.spent), limit: fmt(r.limit), over: overBy(r.over), fill: r.limit / r.spent,
    limitAt: r.limit / r.spent, color: COLOR.over, state: '', heat: r.limit ? r.spent / r.limit : Infinity,
    hint: OVER_HINT }));
  // порядок лимитов — сервера (горячие первыми); строка регулярной встаёт перед первым лимитом холоднее её
  for (const r of regulars.sort((a, b) => b.heat - a.heat)) {
    const at = limits.findIndex((l) => !(l.ops && l.ops.regular) && l.heat < r.heat);
    limits.splice(at < 0 ? limits.length : at, 0, r);
  }
  const groups = balanceGroups(h.balances);

  return {
    title: `${MONTHS[m - 1]} ${y}`,
    sub: h.closed ? 'итог месяца' : `на ${h.day} ${OF_MONTH[m - 1]}, день ${h.day} из ${h.days}`,
    zone,
    verdict: verdictOf(h, zone),
    means: rated ? meansOf(h) : '',
    // решение 26: крупно — потрачено, без цвета (грамматика U1: трата — нейтрально); норма — в «из нормы N»
    big: { label: 'Потрачено', value: fmt(h.spent), norm: rated ? fmt(h.norm) : '' },
    // нормы нет — нет и полосы, доли нормы, плана на сегодня и фактов нормы (решение 81)
    bar: rated ? barOf(h) : null,
    scale: rated ? scaleOf(h) : null,
    facts: rated ? factsOf(h, rv) : [],
    // R-21 (ревью 26.11): почему нормы нет или она ≤ 0 — на самом «Здоровье», не только в «Бюджете»
    why: !rated ? 'Месяц до начала учёта: курса евро на 1-е число нет.'
      : h.norm > 0 ? '' : 'Доход месяца не покрывает обязательные и регулярные траты. Подробно — «Весь бюджет».',
    curve: { note: curveNote(h), chart: rated && h.curve.length > 0 },   // кривая — с чертой нормы и планом
    plan,
    limits,
    // решение 63: строка резерва видна сразу — под горячими лимитами; R1 — и ближние к лимиту с «осталось N»
    top: topOf(limits),
    overview: overview(h, rv, h.regulars || []),
    // R-9 (ревью 26.11): «Показать все 16» — это 13 лимитов и 3 строки сверх нормы; кнопка говорит, из чего число
    moreLabel: `Показать все: ${count(h.limits.length, ['лимит', 'лимита', 'лимитов'])}`
      + (regulars.length ? ` и ${count(regulars.length, ['трата', 'траты', 'трат'])} сверх нормы` : ''),
    reserve: reserveDetail(rv),
    // решение 40: скрытые лимиты (show: hot) — отдельной кнопкой; дошли до порога — уже в общем списке (сервер)
    hidden: h.hidden && h.hidden.length ? { label: `Скрытые лимиты · ${h.hidden.length}`, sub: 'в градуснике — только у порога',
      rows: h.hidden.map((l) => ({ key: l.key, name: l.label, spent: fmt(l.spent), limit: fmt(l.limit), ops: { limit: l.key },
        fill: l.limit ? Math.max(0, Math.min(1, l.spent / l.limit)) : 0, hint: `в градуснике — от ${l.hot} % лимита` })) }
      : null,
    budgetLabel: `Весь бюджет на ${FOR_MONTH[m - 1]}`,
    // что внутри «Бюджета» (у Ангелины дохода там нет — решение 11, его не шлёт сервер)
    budgetSub: h.available ? 'доход, норма, обязательные траты и лимиты' : 'норма, обязательные траты и лимиты',
    // решение 38: строка остатка открывает операции этого счёта за месяц; счета — в фильтр «Операций»
    groups,
    // решение 60: «сейчас» — у текущего месяца; у закрытого дата — в заголовке «Остатки на 31.10»
    balSum: balSumOf(h),
    accounts: h.balances.map((b) => [b.name, b.account]),
    empty: h.empty.length ? `Пустые счета: ${h.empty.join(', ')}.` : '',
    balTitle: h.closed ? `Остатки на ${when(h.date)}` : 'Остатки',
    balRow: balRowOf(h, h.closed ? `Остатки на ${when(h.date)}` : 'Остатки'),
    // R-25 (ревью 26.11): у шапки счёта — та же дата, что у заголовка остатков; «сейчас» — только у текущего месяца
    balLabel: h.closed ? `остаток на ${when(h.date)}` : 'остаток сейчас',
    // R-34 (ревью 26.11): у закрытого месяца последняя запись всего ledger — дата другого месяца (и года) без года
    fresh: h.closed ? 'месяц закрыт'
      : `последняя запись ${when(h.fresh.last)} · обновлено в ${h.fresh.now.slice(11, 16)}`,
    canNext: h.closed,
  };
}

// строка остатка счёта для шапки его «Операций» (решение 48) — из «Здоровья» месяца списка, с подписью даты (R-25):
// у прошлого месяца — «остаток на 31.10», а не «сейчас». Счёта нет в остатках месяца — null
export function balanceRow(v, account) {
  const b = v.groups.flatMap((g) => g.rows).find((r) => r.ops.account === account);
  return b ? { ...b, label: v.balLabel } : null;
}
