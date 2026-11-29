// Снимок «Здоровья» в Telegram CloudStorage (этап 5, решения 6, 31, 32). После каждого удачного /api/health страница
// кладёт ответ под ключом месяца; Мак молчит — показывает его с пометкой «данные на …». Снимок — ответ сервера этому
// человеку (у Ангелины — без «Весь доход»), хранилище у каждого своё. Операций и категорий в снимке нет.

export const LIMIT = 4096;           // CloudStorage: значение до 4096 знаков
const PREFIX = 'health_';

export const key = (month) => PREFIX + month;

const text = (h) => JSON.stringify(h);

function halve(curve) {
  // каждая вторая точка кривой, первая и последняя остаются
  return curve.filter((_, i) => i % 2 === 0 || i === curve.length - 1);
}

export function pack(full, max = LIMIT) {
  // решение 32: не влезло — каждая вторая точка кривой, потом кривая целиком, потом пустые счета; лимиты и остатки —
  // всегда целиком. И так не влезло — null: снимка нет, остаётся прошлый.
  // E10: envelopes (все регулярные месяца) — только для шапки «Операций» регулярной, операций в снимке нет
  const { envelopes, ...h } = full;
  const steps = [h, { ...h, curve: halve(h.curve) }, { ...h, curve: [] }, { ...h, curve: [], empty: [] }];
  for (const s of steps) {
    const raw = text(s);
    if (raw.length <= max) return raw;
  }
  return null;
}

export function unpack(raw) {
  try {
    const h = JSON.parse(raw);
    const ok = h && typeof h.month === 'string' && Array.isArray(h.limits) && Array.isArray(h.balances)
      && Array.isArray(h.curve) && h.fresh && h.fresh.now;
    return ok ? h : null;
  } catch {
    return null;
  }
}

export function pickKey(keys, month) {
  // свой месяц, иначе самый поздний снимок (1-го числа — итог прошлого месяца)
  const ours = keys.filter((k) => /^health_\d{4}-\d{2}$/.test(k)).sort();
  if (month && ours.includes(key(month))) return key(month);
  return ours.at(-1) || null;
}

const call = (fn) => new Promise((resolve) => {
  // методы CloudStorage — с колбэком (err, value); старый клиент бросает «not supported»
  try { fn((err, value) => resolve(err ? null : value)); } catch { resolve(null); }
});

export async function save(cs, h) {
  const raw = cs && pack(h);
  if (!raw) return false;
  return (await call((cb) => cs.setItem(key(h.month), raw, cb))) === true;
}

export async function restore(cs, month) {
  if (!cs) return null;
  const keys = await call((cb) => cs.getKeys(cb));
  const k = keys && pickKey(keys, month);
  if (!k) return null;
  return unpack(await call((cb) => cs.getItem(k, cb)));
}

// S9C (остаток R-22): вид зрителя (view «Здоровья»: all — Алексей, family — Ангелина) — своим ключом. При первом
// открытии ответа ещё нет, а ошибке надо знать, кому показать техническую строку. Ключа нет (до p48a) — вид из
// последнего снимка (S2 кладёт view в ответ)
const VIEW = 'view';
const VIEWS = new Set(['all', 'family']);

export async function keepView(cs, view) {
  if (!cs || !VIEWS.has(view)) return false;
  return (await call((cb) => cs.setItem(VIEW, view, cb))) === true;
}

export async function viewOf(cs) {
  if (!cs) return null;
  const v = await call((cb) => cs.getItem(VIEW, cb));
  if (VIEWS.has(v)) return v;
  const s = await restore(cs, null);
  return s && VIEWS.has(s.view) ? s.view : null;
}

// вида нет — слова для семьи: техническая строка («HTTP 503 · …») — только тому, про кого известно, что он Алексей.
// S1 (ревью ui2, P3: «скажите Алексею» видел и Алексей — при первом открытии вид ещё неизвестен): три ответа — true
// (Ангелина), false (Алексей), UNKNOWN (никто не известен). UNKNOWN — истина: справка показывает его как семье (без
// дохода и ПР), а ошибка — без «скажите Алексею» и без технической строки (js/screens.js)
export const UNKNOWN = 'unknown';
export const familyWords = (view) => (view === 'all' ? false : view === 'family' ? true : UNKNOWN);

const OF_MONTH = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября',
  'ноября', 'декабря'];

function when(now) {
  // «2026-11-11T23:40:12» -> «11 ноября, 23:40». W1 (критика 29.11, согласованность): дата словами, как везде в тексте
  const [day, time] = String(now).split(/[ T]/);
  const [, m, d] = day.split('-');
  return `${Number(d)} ${OF_MONTH[Number(m) - 1]}, ${time.slice(0, 5)}`;
}

// R1 (ревью ui2, восстановление H9): fin ответил ошибкой (5xx со словами fin, «fault») — тоже снимок, если он есть:
// раньше был экран «Капуста ошиблась» во весь экран. Плашка говорит, что случилось. Отказ fin (4xx), устаревший вход и
// чужой аккаунт — экраном: снимок там не поможет
export const onSnapshot = (error) => error === 'down' || error === 'fault';

// T3 (ревью ui2, раунд 4: язык 3): плашка говорит, что не пришло, а не «Капуста ошиблась» без предмета
const BANNER = { down: 'Свежие данные не загрузились: Мак не ответил.', fault: 'Свежие данные «Здоровья» не загрузились: Мак ответил ошибкой. Нажмите «Повторить» через минуту.' };

export function snapView(h, error = 'down') {
  const at = when(h.fresh.now);
  return { banner: BANNER[error] || BANNER.down, when: `Данные на ${at}.`,
    fresh: `снимок из Telegram от ${at} · операций и категорий в снимке нет` };
}

// что не загрузилось — именем экрана и глаголом в его числе: «Бюджет не загрузился», «Операции не загрузились»
const WHAT = { ops: ['Операции', 'не загрузились'], cats: ['Категории', 'не загрузились'], price: ['Цены', 'не загрузились'],
  basket: ['Покупки', 'не загрузились'], budget: ['Бюджет', 'не загрузился'], days: ['Траты по дням', 'не загрузились'],
  card: ['Операция', 'не загрузилась'], balances: ['Остатки', 'не загрузились'], health: ['Здоровье', 'не загрузилось'] };

// Z7: что загружалось — в родительном падеже, для «ошибкой при загрузке …»
const OF = { ops: 'операций', cats: 'категорий', price: 'цен', basket: 'покупок', budget: 'бюджета', days: 'трат по дням',
  card: 'операции', balances: 'остатков', health: '«Здоровья»' };
export const loadOf = (kind) => OF[kind] || 'данных';
export const lost = (kind) => (WHAT[kind] ? WHAT[kind].join(' ') : 'Данные не загрузились');

export function offline(kind, hasSnap) {
  // холст 6.2: экран без Мака на «Операциях» и «Категориях» — «Повторить» и, если есть снимок, ссылка на него
  return { title: lost(kind),
    text: `Мак не ответил. Нажмите «Повторить» или подождите минуту: Мак мог уснуть.${hasSnap ? ' Последние данные «Здоровья» можно открыть по ссылке ниже.' : ''}`,
    link: hasSnap ? 'Открыть снимок «Здоровья»' : null };
}
