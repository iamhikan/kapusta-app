// «Здоровье»: ответ /api/health -> что видит человек. Только строки и доли; цифры считает сервер (fin api), страница
// их не пересчитывает и не фильтрует: что видит зритель, решает сервер.
import { tileOf } from './tiles.js';
import { MONTHS, MONTHS_OF as OF_MONTH, MONTHS_LOW as FOR_MONTH, upper } from './fmt.js';

const SYMBOL = { EUR: '€', RUB: '₽' };
// fast — выше плана на сегодня (решение 46); none — месяц без курса, нормы нет (решение 81): плашка серая, как ⚪️ в чате
const ZONE = { ok: 'good', fast: 'fast', savings: 'warn', over: 'bad', none: 'muted' };
// палитра «Родной» (p50a, возвращена 29.11.2026): в плане — зелёная заливка (--bar-used), выше плана — жёлтая; сверх —
// красная до метки лимита и красная штриховка за ней (--over); перерасход, который покрыл резерв (решение 63), —
// оранжевый: спокойно. Легенда — строкой под выводом «Лимитов», смысл — ещё и в справке «Лимиты».
// решение 82 (Б6, М5): цвет и слово диктору — по state лимита, точке градусника в чате (gauge.state): свои пороги и
// своё «покрыто резервом» страница не считает. Итог месяца: в плане — «в лимите»
const COLOR = { ok: 'var(--bar-used)', fast: 'var(--bar-yellow)', over: 'var(--over)', covered: 'var(--bar-orange)' };
// полоса месяца — цветом зоны (как в p50a): в норме — зелёная, быстрее плана — жёлтая, норма кончилась — оранжевая,
// сверх дохода и перерасход — красная, нормы нет — серая
const ZONE_BAR = { ok: 'var(--bar-used)', fast: 'var(--bar-yellow)', savings: 'var(--bar-orange)', over: 'var(--over)', none: 'var(--muted)' };
const SAY = { ok: 'в плане', fast: 'выше плана', over: 'сверх лимита', covered: 'сверх лимита, покрыто резервом' };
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
  // долги людей (Алексей 26.12.2026) — две строки одного счёта, «нам должны» и «мы должны» (side): ключ — со стороной,
  // люди — под именем; обе открывают «Операции» счёта долгов
  const row = (b) => ({ name: upper(b.name), lines: amountLines(b.amounts || {}), tile: tileOf(b.account, b.name),
    ops: { account: b.account }, key: b.side ? `${b.account}:${b.side}` : b.account,
    people: (b.people || []).map((p) => `${p.name} · ${amounts(p.amounts)}`) });
  if (!balances.some((b) => b.group)) return balances.length ? [{ title: '', rows: balances.map(row) }] : [];
  return GROUPS.map(([key, title]) => ({ title, rows: balances.filter((b) => (b.group || 'cards') === key).map(row) }))
    .filter((g) => g.rows.length);
}

export function shiftMonth(month, by) {
  const [y, m] = month.split('-').map(Number);
  const i = y * 12 + (m - 1) + by;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
}


function when(stamp) {
  // «2026-11-11 08:11» (время записи ботом) или «2026-11-11» -> «11.11 в 08:11» / «11.11»
  const [day, time] = String(stamp).split(/[ T]/);
  const [, m, d] = day.split('-');
  return `${Number(d)} ${OF_MONTH[Number(m) - 1]}` + (time ? ` в ${time.slice(0, 5)}` : '');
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

// что строка 🔁 или 📌 сверх нормы делает с «Потрачено» (R-9). Повтор 2 ревью (находки 1, 2): числа в пояснении нет —
// оно в слове «сверх 406»; «+» — только выигрыш. T1 (критика A3: одно пояснение стояло под каждой из трёх строк, «идёт
// только разница» — непонятно): одной фразой под списком, словами семьи
// T1 (P1): подпись над первой строкой «осталось N», когда норма месяца кончилась, — на «Здоровье» и в «Бюджете»
export const LEFT_LABEL = 'Осталось в лимитах, но новая трата и здесь идёт сверх нормы';   // Y1: одна правда, не разрешение
// Y1: что в «Бюджете» — подпись строки «Бюджет на …» на «Здоровье» и шапки «Бюджета»
export const BUDGET_SUB = { all: 'план месяца: доход, норма, платежи', family: 'план месяца: норма и платежи' };
export const OVER_HINT = 'Платёж 🔁 или 📌 больше обычного: в «Потрачено за месяц» идёт только то, на сколько он больше.';
// перерасход — словом, а не «+N»: «+» на экранах значит приход и выигрыш (повтор 2 ревью p48a, находка 1)
const overBy = (n) => `сверх ${fmt(n)}`;
const over = (text, extra = {}) => ({ text, over: true, ...extra });

// S1 (ревью ui2: «258 233 из 257 975, сверх 257»): fin округляет каждое число отдельно, и его разница (left, over) с
// разницей показанных чисел расходится на 1. Разница на экране — всегда из показанных (округлённых) чисел
export const diff = (a, b) => Math.round(a) - Math.round(b);
// перерасход строки (лимит, регулярная) — показанное «потрачено» минус показанное «из»
const overOf = (l) => Math.max(0, diff(l.spent, l.limit));

// весь перерасход других лимитов, который должен был покрыть резерв
const allOver = (r) => sumOver(r.hit);

// подробности резерва (решение 51; R-10; повтор ревью п. 8) — свёрнуто под его строкой: слагаемые дают число строки
// («62 886 из 62 886»), «весь перерасход других» — сколько он должен был покрыть и чей. Y1 (критика раунда 10, рабочая
// память: абзац из четырёх чисел) — короткими строками, в строке одно число
const ownOf = (res) => Math.max(0, diff(res.spent, res.eaten));
function reserveDetail(r) {
  if (!r) return [];
  return [`Свои траты резерва — ${fmt(ownOf(r.res))}.`, `Покрыл перерасход других лимитов — ${fmt(r.res.eaten)}.`,
    `Вместе — ${fmt(r.res.spent)}.`, ...(r.short ? [`Весь перерасход других — ${fmt(allOver(r))}.`] : []),
    `Чей перерасход: ${quoted(r.hit)}.`];
}

// регулярные выше обычного: «1 регулярная трата», «3 регулярные траты»
const REGS = ['регулярная трата', 'регулярные траты', 'регулярных трат'];
const sumOver = (rows) => rows.reduce((s, l) => s + overOf(l), 0);

// R1 (ревью ui2, P1: «сверх 257» в сводке и «сверх 93 184» над лимитами без связи): перерасход лимитов и итог месяца
// связаны арифметикой нормы — норма = все лимиты с резервом: лимиты сверх N, резерв покрыл R, в других лимитах осталось
// U, регулярные выше обычного добавили G, итого месяц сверх K: N − R − U + G = K. S1: K — разница показанных «потрачено»
// и нормы, как в выводе; N и G — суммы показанных «сверх» строк. Остатки строк округлены каждый, и их сумма расходится с
// U до 1 на строку: U берём так, чтобы фраза сходилась, если он не дальше этого допуска от суммы строк. Не сходится
// (прежний сервер, лимит вне нормы) или месяц в норме — null: тогда фраза без арифметики
function linkOf(h, rv, regs) {
  if (!rv || !rv.short || h.norm == null) return null;
  const k = diff(h.spent, h.norm);
  if (k <= 0) return null;
  const others = h.limits.filter((l) => l !== rv.res);
  const n = sumOver(others);
  const g = sumOver(regs);
  const r = Math.round(rv.res.eaten);
  const u = n - r + g - k;
  const rows = others.filter((l) => l.spent < l.limit).reduce((s, l) => s + diff(l.limit, l.spent), 0);
  if (u < 0 || Math.abs(u - rows) > others.length + regs.length) return null;
  return { n, r, u, g, k };
}

const hotOf = (h) => h.limits.filter((l) => l.state === 'over' || l.state === 'covered');

// S1 (ревью ui2, P1 минимализм: над лимитами была сверка из пяти чисел): одна короткая строка — что сверх и что с
// резервом; числа — в строках и под «Подробнее» в сводке. Y1 (критика раунда 10, иерархия: спокойный вывод, потом пять
// штрихованных строк — облегчение, потом тревога): строка рассказывает историю между выводом и строками — какие лимиты
// сверх (по доле израсходованного, как строки; больше NAMES — первые и «и ещё N») и что покрыл резерв одним числом; если
// перерасход сходится с итогом месяца (linkOf) — какую долю остального взяли остатки других лимитов, словами. Ничего сверх
// — «Все лимиты в пределах» (и регулярные выше обычного, если есть). Лимитов нет (месяц без нормы) — null. Цвет и термин —
// у «Сверх лимита»; «резерв» — термином; plain — без терминов
const LIMS = ['лимит', 'лимита', 'лимитов'];   // Z2: имена не повторяем — те же лимиты стоят строками под этой (сверх всегда на виду)
export function limitsHeadOf(h, { plain = false } = {}) {
  if (!h.limits.length) return null;
  const rv = reserveHit(h.limits);
  const hot = hotOf(h);
  const regs = h.regulars || [];
  const help = (id) => (plain ? {} : { help: id });
  if (hot.length) {
    const head = [over('Сверх лимита', { ...help('over'), calm: !!rv && !rv.short }), `: ${count(hot.length, LIMS)}`];
    if (!rv) return [...head, '.'];
    const res = ['; ', { text: 'резерв', ...help('reserve') }];
    if (!rv.short) return [...head, ...res, ' покрыл всё.'];
    const link = linkOf(h, rv, regs);
    // Q2: число вместо оборота «почти всё остальное» — те же слагаемые, что под «Подробнее»
    return [...head, ...res, ` покрыл ${fmt(rv.res.eaten)}`, link && link.u > 0 ? `, другие лимиты потратили меньше на ${fmt(link.u)}.` : ' и кончился.'];
  }
  return regs.length ? [`Все лимиты в пределах, но ${count(regs.length, REGS)} выше обычного.`] : ['Все лимиты в пределах.'];
}

// S1: под «Подробнее» в сводке — то, что раньше спорило с выводом: как перерасход лимитов сложился в итог месяца, остаток
// резерва, доход (только Алексею, решение 11), регулярные закрытого месяца (решение 44). Строка — фраза из частей (words)
const MORE_LINES = 6;   // Q2: слагаемые итога — по строке; прогноз — отдельно, под кривой
function detailsOf(h, rv) {
  const regs = h.regulars || [];
  const hot = hotOf(h);
  const link = linkOf(h, rv, regs);
  const lines = [];
  // Z3 (критика раунда 11, минимализм: восемь числовых фраз): под «Подробнее» — не больше четырёх коротких строк, в строке
  // одно число, и только то, что объясняет итог месяца: лимиты сверх, резерв, итог (с прогнозом — paceOf). Остатки других
  // лимитов, регулярные, доход и «Деньги на …» — в «Бюджете»
  if (link) {
    // Q2 (ревью раунда 12: «93 184 − 43 324 = 258» не сходилось): все слагаемые, по числу в строке, в порядке вычитания
    lines.push([`Лимиты ушли сверх на ${fmt(link.n)}.`], [`Резерв покрыл ${fmt(link.r)} и кончился.`]);
    if (link.u > 0) lines.push([`Другие лимиты потратили меньше на ${fmt(link.u)}.`]);
    if (link.g > 0) lines.push([`Регулярные платежи выше обычного: +${fmt(link.g)}.`]);
    lines.push(['Итого месяц ', over(`сверх нормы на ${fmt(link.k)}`), '.']);
  } else if (hot.length) {
    const n = sumOver(h.limits.filter((l) => !(rv && l === rv.res)));
    const rest = rv && rv.short ? allOver(rv) - Math.round(rv.res.eaten) : 0;
    lines.push([`Лимиты ушли сверх на ${fmt(n)}.`]);
    if (rv && rv.short) {
      lines.push([`Резерв покрыл ${fmt(rv.res.eaten)} и кончился.`]);
      if (rest > 0) lines.push([`Остальные ${fmt(rest)} берутся из других лимитов.`]);
    } else if (rv) {
      lines.push(['Резерв покрыл всё.'], [`В резерве осталось ${fmt(Math.max(0, diff(rv.res.limit, rv.res.spent)))}.`]);
    }
  }
  // сверх дохода — одна строка: она объясняет итог. Доход «если ничего не откладывать» и регулярные — в «Бюджете»
  // L1 (критика r15, п. 3): число «за доход» — в выводе и в «Бюджете» одно (incomeOver); здесь — второе, над нормой
  const gap = normGap(h);
  if (incomeOver(h) != null && gap != null) lines.unshift([`Траты выше нормы на ${fmt(gap)}.`]);
  return lines;
}

// S1: темп месяца — фразой под «Подробнее» (было строкой-раскрытием «Темп месяца» под лимитами: третье число
// «насколько плохо» рядом с выводом). Решение 81: нормы нет — только прогноз. Закрытый месяц — когда кончилась норма
// (итог уже крупно в сводке); кривая отрезана в снимке (решение 32) — сказать нечего. Разница — из показанных чисел
// Y1: строками, в строке одно число («Прогноз на конец месяца — N.», «Это выше нормы на M.»)
function paceOf(h) {
  if (h.closed) {
    if (h.norm == null || !h.curve.length) return [];
    const crossed = h.curve.find(([, total]) => total > h.norm);
    return [crossed ? `Норма кончилась ${crossed[0]} ${OF_MONTH[Number(h.month.slice(5)) - 1]}.` : 'Весь месяц траты были в пределах нормы.'];
  }
  if (h.forecast == null) return [];
  const head = `Прогноз на конец месяца — ${fmt(h.forecast)}.`;
  if (h.norm == null) return [head];
  return [head];   // Z3: «выше нормы на N» — второе число, оно уже в выводе месяца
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
  const over = ZONE_BAR[h.zone && h.zone.status] || 'var(--over)';
  if (!(h.norm > 0)) return h.spent > 0 ? { fill: 0, limitAt: 0, plan: null, color: over } : { fill: 0, limitAt: null, plan: null, color: 'var(--bar-used)' };
  const plan = (scale) => (h.closed || h.plan_today == null ? null : Math.min(1, h.plan_today / scale));
  if (h.spent > h.norm) return { fill: h.norm / h.spent, limitAt: h.norm / h.spent, plan: plan(h.spent), color: over };
  return { fill: Math.max(0, h.spent / h.norm), limitAt: null, plan: plan(h.norm), color: ZONE_BAR[h.zone && h.zone.status] || 'var(--bar-used)' };
}

// R1 (ревью ui2: «Тратим отложенное» без объяснения): у каждого слова зоны — свой ответ справки; термин открывает его.
// Статус over — два слова сервера: «сверх дохода» (доход месяца известен) и «перерасход»
const ZONE_HELP = { ok: 'zone-ok', fast: 'zone-fast', savings: 'zone-savings', over: 'zone-over', none: 'zone-none' };
const zoneHelp = (z) => (z.status === 'over' && /дохода/.test(z.word) ? 'zone-income' : ZONE_HELP[z.status] || 'zone-ok');

// T1 (критика A3, язык: «Тратим отложенное» путает Ангелину — она ничего не откладывает): слово зоны на странице —
// простыми словами по статусу fin (gauge.WORD, budget._compute): savings — норма кончилась, но доход месяца ещё
// покрывает; over — сверх дохода (доход известен) или перерасход. Смысл и тема справки — те же
const PLAIN = { ok: 'в норме', fast: 'тратим быстрее плана', savings: 'норма кончилась', none: 'нормы нет' };
export function zoneWord(z) {
  if (z.status === 'over') return zoneHelp(z) === 'zone-income' ? 'сверх дохода' : 'перерасход';
  return PLAIN[z.status] || z.word;
}
const zoneOf = (z, soft = false) => ({ word: zoneWord(z), tone: soft ? 'soft' : ZONE[z.status], help: zoneHelp(z) });

// редизайн U1 (ревью p48a: «вывода словами нет»): первая строка сводки — одна фраза. Слово зоны сервера — термином
// справки, цвет — точкой; дальше — что из этого следует. R1: в норме — сначала сколько осталось, потом сколько можно в
// день (было только «можно в день», а «Осталось из нормы» — отдельным фактом ниже); норма исчерпана — слова чата.
// W1 (критика 29.11): слово зоны дальше не повторяется («Сверх дохода: сверх нормы на N» → «траты выше нормы на N»,
// «В норме: осталось из нормы N» → «осталось N»); в фразе один термин — слово зоны («в день» — простым текстом).
// Норма кончилась меньше чем на NEAR нормы — спокойно и соразмерно: «Почти ровно в норме: сверх 258.» (было «Норма
// кончилась» над месяцем сверх на 0,1 %); точка и тема справки — по статусу fin, как были
const NEAR = 0.01;
const nearOf = (h, n) => h.zone.status === 'savings' && h.norm > 0 && n < h.norm * NEAR;

// X1 (критика 29.11, иерархия: «Почти ровно в норме» над пятью громкими оранжевыми полосами): вывод месяца спокойный —
// «в норме» или «почти ровно в норме» (норма кончилась меньше чем на NEAR): месяц покрыл перерасход лимитов. Тогда
// штриховка строк сверх — тихими чернилами (--hatch-soft), а слово «сверх N» — прежними: строки на виду, тревога
// соразмерна выводу. «Тратим быстрее плана», норма кончилась заметно, сверх дохода, перерасход — штриховка прежняя
// (--over). Покрыто резервом (state covered) — серая, как было
export function quietOf(h) {
  if (!h || h.norm == null || h.left == null || !h.zone) return false;
  if (h.zone.status === 'ok') return h.left >= 0;
  if (h.left >= 0) return false;
  const room = diff(h.norm, h.spent);
  return nearOf(h, room < 0 ? -room : -h.left);
}
// цвет штриховки строки сверх: state сервера, в спокойном месяце — тише
export const SOFT = 'var(--hatch-soft)';
const hatchOf = (state, quiet) => (state === 'over' && quiet ? SOFT : COLOR[state]);

// легенда полос под «Лимитами» (p50a, решение 69): только цвета, которые есть в списке; у цвета перерасхода — образец
// штриховкой, метка «лимит» — если есть строка сверх лимита. Месяц закрыт — «в лимите» вместо «в плане» и «выше плана»
const LEGEND = [{ text: 'в плане', color: COLOR.ok }, { text: 'выше плана', color: COLOR.fast },
  { text: 'покрыто резервом', color: COLOR.covered }, { text: 'сверх лимита', color: SOFT }, { text: 'сверх лимита', color: COLOR.over }];
const LEGEND_CLOSED = [{ text: 'в лимите', color: COLOR.ok }, ...LEGEND.slice(2)];
export function legendOf(limits, closed) {
  const over = limits.filter((r) => r.limitAt != null);
  const items = (closed ? LEGEND_CLOSED : LEGEND).filter((l) => limits.some((r) => r.color === l.color))
    .map((l) => (over.some((r) => r.color === l.color) ? { ...l, hatch: true } : l));
  return over.length ? [...items, { text: 'лимит', mark: true }] : items;
}

// L1 (критика r15, п. 3): одно число на слово. «За доход» — насколько траты месяца вышли за доход (available.left < 0);
// «Здоровье» и «Бюджет» берут его отсюда. «Выше нормы» — разница показанных «потрачено» и нормы, другое число
export function incomeOver(h) {
  return h && h.available && h.available.left < 0 ? -h.available.left : null;
}
function normGap(h) {
  if (h.norm == null || h.left == null || h.left >= 0) return null;
  const room = diff(h.norm, h.spent);
  return room < 0 ? -room : -h.left;
}

function verdictOf(h, zone) {
  const head = (tail, word = zone.word) => ({ text: upper(word), help: zone.help, tone: zone.tone, tail });
  if (h.norm == null) return [head('.')];
  // S1: «сверх» и «осталось» — разница показанных «потрачено» и нормы (fin: left из точных сумм)
  const room = diff(h.norm, h.spent);
  // T1: слово зоны уже говорит, что норма кончилась, — дальше одно число; у «сверх дохода» число — над нормой
  const n = room < 0 ? -room : -h.left;
  if (h.left < 0) {
    if (h.zone.status === 'over') {
      const inc = incomeOver(h);
      if (zone.help === 'zone-income') return inc != null ? [head(':'), ' ', over(`на ${fmt(inc)}`), '.']
        : [head(':'), ' траты ', over(`выше нормы на ${fmt(n)}`), '.'];
      return [head(':'), ' ', over(`сверх нормы на ${fmt(n)}`), '.'];
    }
    return [head(':'), ' ', over(overBy(n)), '.'];
  }
  const left = fmt(Math.max(0, room));
  // решение 109: из остатка уже отложено на крупное, известное заранее (held), — «в день» fin считает без него
  const held = !h.closed && h.held > 0 ? `, из них ${fmt(h.held)} на запланированное` : '';
  if (!h.closed && h.per_day != null) return [head(':'), ` осталось ${left}${held}, можно ~${fmt(h.per_day)} в день до конца месяца.`];
  if (held) return [head(':'), ` осталось ${left}, всё на запланированное.`];
  return [head(':'), ` осталось ${left}.`];
}


// R1: что исчерпанная норма значит для оставшихся дней — второй фразой под выводом (только у идущего месяца). S1 (ревью
// ui2, минимализм): одна фраза без чисел — число «насколько плохо» одно, в выводе. Слова — без дохода и без «отложить»
// (T1: Ангелина ничего не откладывает): их видит и она.
// Y1 (критика раунда 10, P1, Ангелина «можно ли ещё на X»: вывод звал «где ещё осталось — ниже, в лимитах», а экран
// лимита говорил «новая трата здесь уже идёт сверх нормы»): одна правда на всех экранах — норма месяца кончилась, и
// любая новая трата уже сверх нормы, даже там, где в лимите ещё осталось; «осталось N» лимита — справка, не разрешение.
// Сверка перерасхода лимитов — строкой над лимитами (limitsHeadOf), слагаемые — под «Подробнее». Норма не кончилась —
// второй фразы нет: ответ «можно ~N в день» уже в выводе. Закрытый месяц — тратить уже нечего
export const NEW_OVER = 'Любая новая трата — уже сверх нормы.';
function meansOf(h) {
  if (h.left == null || h.left >= 0 || h.closed) return '';
  return NEW_OVER;
}

// в пределах лимита идущего месяца — сколько в нём осталось (R1); у резерва (eaten) — что он покрыл
const leftOf = (h, l) => !h.closed && !l.eaten && l.spent <= l.limit;

// T1 (критика A3, P3: у экрана лимита не было вывода): вывод экрана лимита — сколько осталось или «Сверх N» (разница
// показанных чисел); покрыто резервом — спокойно. l — { spent, limit, state }; closed — месяц или период прошёл.
// W1 (критика 29.11, Ангелина: «Осталось 9 611» и под ним «любая новая трата — сверх нормы» — два ответа на «можно ли
// ещё»): норма месяца кончилась, а лимит ещё нет — одна фраза, где оба факта связаны «но»; иначе — сколько осталось до
// конца месяца. Второй фразы (means) у экрана лимита больше нет
export function limitVerdict(l, { closed = false, normGone = false } = {}) {
  const n = diff(l.spent, l.limit);
  if (n > 0) {
    const calm = l.state === 'covered';
    return { verdict: [over(`Сверх ${fmt(n)}`, { calm }), calm ? ', покрыто резервом.' : '.'], means: '' };
  }
  if (closed) return { verdict: ['В пределах лимита.'], means: '' };
  if (normGone) {
    // Y1 (критика раунда 10, P1): ответ на «можно ли ещё» — жирным и первым, та же правда, что на «Здоровье»; остаток
    // лимита — справкой той же фразой, обычным начертанием (soft), не разрешением
    return { verdict: ['Новая трата здесь уже идёт сверх нормы: ',
      { text: `норма месяца кончилась, в лимите осталось ${fmt(-n)}.`, soft: true }], means: '' };
  }
  return { verdict: [`Осталось ${fmt(-n)} до конца месяца.`], means: '' };
}

// группы вне итога остатков: [ключ, именительный]
const APART = [['business', 'бизнес'], ['debts', 'долги']];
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

// строка «Все остатки» на «Здоровье» — без итога (Алексей 29.11.2026: итог всех счетов не говорит о месяце и лимитах);
// итог и список — экран «Остатки» (R1)
const balRowOf = (title) => ({ title, sub: 'все кошельки и счета, итог' });

// деньги месяца на «Здоровье» (Алексей 29.11.2026, макет одобрен): нал Алексея, нал Ангелины, UniCredit — только динары,
// без перехода на «Остатки»; евро, нал дома, салон и долги — там. Счёта нет в остатках (пустой, не виден зрителю) —
// строки нет; динаров нет — «0 RSD»
const WALLETS = ['Assets:Family:Cash:Aleksey', 'Assets:Family:Cash:Angelina', 'Assets:Family:UniCredit'];
function walletsOf(h) {
  const rows = WALLETS.map((a) => h.balances.find((b) => b.account === a)).filter(Boolean)
    .map((b) => ({ name: upper(b.name), lines: [`${fmt((b.amounts || {}).RSD || 0)} RSD`], tile: tileOf(b.account, b.name),
      ops: { account: b.account } }));
  return rows.length ? { title: h.closed ? `Наличные и карта на ${when(h.date)}` : 'Наличные и карта', rows } : null;
}

export function view(h) {
  const [y, m] = h.month.split('-').map(Number);
  const rated = h.norm != null;   // решение 81: месяц без курса (до начала учёта) — нормы, плана и лимитов нет
  const plan = h.closed ? 1 : h.day / h.days;
  const rv = reserveHit(h.limits);
  const quiet = rated && quietOf(h);   // X1: месяц покрыл перерасход — штриховка строк сверх тише
  // K2 (критика r14, эмоции): норма кончилась меньше чем на 1 % — точка тихая (чернила приглушённые), как слово «сверх N»
  const zone = zoneOf(h.zone, rated && h.zone.status === 'savings' && quiet);

  const limits = h.limits.map((l) => {
    // М16: лимит 0 с тратами — сверх (как полоса «Категорий»): штриховка от начала, строка — выше строк в пределах
    const share = l.limit > 0 ? l.spent / l.limit : l.spent > 0 ? Infinity : 0;
    const calm = l.state === 'covered';   // решение 63: перерасход покрыл резерв — так сказал сервер
    // правка 1 (ui-ux-pro-max, 13.11): сверх лимита шкала строки — до потраченного; limitAt — метка лимита и начало штриховки
    const limitAt = share > 1 ? l.limit / l.spent : null;
    // решение 82: подпись — label, в «Операции» — key (имя budget.yaml)
    const row = { key: l.key, name: l.label, ops: { limit: l.key }, spent: fmt(l.spent), limit: fmt(l.limit),
      over: l.over && overOf(l) ? overBy(overOf(l)) : '', fill: limitAt ?? Math.max(0, Math.min(1, share)), limitAt,
      color: hatchOf(l.state, quiet), state: h.closed && l.state === 'ok' ? 'в лимите' : SAY[l.state], covered: calm,
      // R1: в пределах лимита идущего месяца — сколько ещё можно («можно ли ещё на X»); у резерва — что он покрыл.
      // S1: room — то же число для короткого списка «Ещё можно потратить»; разница — из показанных чисел
      left: leftOf(h, l) ? `осталось ${fmt(Math.max(0, diff(l.limit, l.spent)))}` : '',
      room: fmt(Math.max(0, diff(l.limit, l.spent))) };
    if (calm) row.hint = 'покрыто резервом';
    // резерв: в шапке его операций — чей перерасход и сколько покрыто (решение 51); в строке — короткий вывод,
    // из чего он — свёрнуто под строкой (редизайн U1: было абзацем арифметики в строке)
    if (l.eaten) {
      row.note = `перерасход ${quoted(rv.hit)} · резерв покрыл ${fmt(l.eaten)}`;
      // Y1 (рабочая память: «62 886 из 62 886 · покрыл перерасход других 43 324» — откуда остальные 19 562?): оба слагаемых
      row.hint = `${rv.short ? 'кончился: ' : ''}своих трат ${fmt(ownOf(l))} · покрыл другим ${fmt(l.eaten)}`;
      row.detail = reserveDetail(rv);
    }
    return { ...row, heat: share };
  });
  // решение 86, вариант 2: перебор регулярной (связь, подписки, образование, спортпит) и коммуналки — строкой в списке, как лимит
  // сверх; лимита у неё нет — «из» её сумма в норме (у спортпита — с конвертом), тап — её операции
  const regulars = (h.regulars || []).map((r) => ({
    key: `regular:${r.key}`, focus: `regular:${r.key}`, name: r.label, ops: { regular: r.key }, limitWord: 'В норме',
    // R-9 (решение 98, ответ 6): значок — как метка в чате (коммуналка, kind mandatory, — 📌); подпись — что перебор
    // делает с «Потрачено». Основа суммы («обычно за месяц», конверт) — на экране регулярной
    glyph: r.kind === 'mandatory' ? '📌' : '🔁',
    spent: fmt(r.spent), limit: fmt(r.limit), over: overBy(overOf(r)), fill: r.limit / r.spent,
    limitAt: r.limit / r.spent, color: hatchOf('over', quiet), state: '', heat: r.limit ? r.spent / r.limit : Infinity }));
  // T1 (критика A3, P2: два порядка): один порядок строк — по доле израсходованного, сверх лимита — выше; закреплённые
  // ставит первыми pins.js (order). Регулярная — строкой того же списка, по своей доле
  limits.push(...regulars);
  limits.sort((a, b) => b.heat - a.heat);
  const groups = balanceGroups(h.balances);

  return {
    title: `${MONTHS[m - 1]} ${y}`,
    sub: h.closed ? 'итог месяца' : `на ${h.day} ${OF_MONTH[m - 1]}, день ${h.day} из ${h.days}`,
    zone,
    verdict: verdictOf(h, zone),
    means: rated ? meansOf(h) : '',
    // решение 26: крупно — потрачено, без цвета (грамматика U1: трата — нейтрально); норма — в «из нормы N»
    // p50a: потрачено сверх нормы — число красным
    big: { label: 'Потрачено за месяц', value: fmt(h.spent), norm: rated ? fmt(h.norm) : '', tone: rated && h.spent > h.norm ? 'bad' : '' },
    // нормы нет — нет и полосы, доли нормы, плана на сегодня и фактов нормы (решение 81)
    bar: rated ? barOf(h) : null,
    scale: rated ? scaleOf(h) : null,
    // R-21 (ревью 26.11): почему нормы нет или она ≤ 0 — на самом «Здоровье», не только в «Бюджете»
    why: !rated ? 'Месяц до начала учёта: курса евро на 1-е число нет.'
      : h.norm > 0 ? '' : 'Доход месяца не покрывает обязательные и регулярные траты. Подробно — «Бюджет».',
    // S1: под одним «Подробнее» в сводке — сверка чисел, доход, темп месяца (фраза) и кривая (с чертой нормы и планом)
    details: rated ? detailsOf(h, rv).slice(0, MORE_LINES) : [],
    pace: paceOf(h),
    curve: { chart: rated && h.curve.length > 0 },
    plan,
    limits,
    // Y1: вывод месяца спокойный — строки сверх компактные (summary.js): имя, «сверх N», тонкая тихая полоса
    calm: quiet,
    // T1 (P1): норма кончилась, а месяц идёт — «осталось N» лимитов не значит «можно»: над первой такой строкой — подпись
    normGone: rated && !h.closed && h.left != null && h.left < 0,
    leftLabel: LEFT_LABEL,
    // T1 (P2 минимализм): пояснение 🔁 📌 — одно под списком, если строки регулярных в нём есть
    marksNote: regulars.length ? OVER_HINT : '',
    limitsHead: rated ? limitsHeadOf(h) : null,
    legend: legendOf(limits, h.closed),
    // R-9 (ревью 26.11): «Показать все 16» — это 13 лимитов и 3 строки сверх нормы; подпись кнопки свёрнутого списка
    // (summary.js) говорит, из чего число. Y1: над ней — «Все лимиты» или, пока норма не кончилась и под кнопкой спрятаны
    // «осталось N», «Где ещё осталось»
    moreSub: `${count(h.limits.length, ['лимит', 'лимита', 'лимитов'])}`
      + (regulars.length ? ` и ${count(regulars.length, ['трата', 'траты', 'трат'])} сверх нормы` : ''),
    reserve: reserveDetail(rv),
    // решение 40: скрытые лимиты (show: hot) — отдельной кнопкой; дошли до порога — уже в общем списке (сервер)
    // Y1: «градусник» — слово чата; на экране — «в списке лимитов»
    hidden: h.hidden && h.hidden.length ? { label: `Скрытые лимиты · ${h.hidden.length}`, sub: 'в списке лимитов — только у порога',
      rows: h.hidden.map((l) => ({ key: l.key, name: l.label, spent: fmt(l.spent), limit: fmt(l.limit), ops: { limit: l.key },
        fill: l.limit ? Math.max(0, Math.min(1, l.spent / l.limit)) : 0, hint: `в списке лимитов — от ${l.hot} % лимита` })) }
      : null,
    // Y1 (критика раунда 10, минимализм: «Бюджет» повторял вывод и лимиты «Здоровья»): у «Бюджета» своя работа — план
    // месяца (у Ангелины дохода там нет — решение 11, его не шлёт сервер); лимиты — здесь, на «Здоровье»
    budgetLabel: `Бюджет на ${FOR_MONTH[m - 1]}`,
    budgetSub: h.available ? BUDGET_SUB.all : BUDGET_SUB.family,
    // решение 38: строка остатка открывает операции этого счёта за месяц; счета — в фильтр «Операций»
    groups,
    // решение 60: «сейчас» — у текущего месяца; у закрытого дата — в заголовке «Остатки на 31.10»
    balSum: balSumOf(h),
    // счёт долгов людей — двумя строками остатков (side), в фильтре — одним чипом «долги»
    accounts: h.balances.filter((b) => b.side !== 'owe').map((b) => [b.side ? 'долги' : b.name, b.account]),
    empty: h.empty.length ? `Пустые счета: ${h.empty.join(', ')}.` : '',
    balTitle: h.closed ? `Остатки на ${when(h.date)}` : 'Остатки',
    balRow: balRowOf(h.closed ? `Все остатки на ${when(h.date)}` : 'Все остатки'),
    wallets: walletsOf(h),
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
  // долги людей — две строки (нам должны, мы должны): одной шапки у счёта нет
  const rows = v.groups.flatMap((g) => g.rows).filter((r) => r.ops.account === account);
  const b = rows.length === 1 ? rows[0] : null;
  return b ? { ...b, label: v.balLabel } : null;
}
