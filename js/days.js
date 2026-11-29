// «По дням» (этап 7, решение 19): тепловая карта месяца из /api/days. «По сумме» — траты дня в разрезе «Категорий»
// (все траты или шкала); «к плану на день» — траты шкалы против плана дня, который считает сервер:
// (норма − «Потрачено» до этого дня) / оставшиеся дни. В плане — зелёный, выше — оранжевый, вдвое выше — красный.
// T1 (критика A3: 28.11 день в 2,7 тыс. — «вдвое выше», потому что план дня схлопнулся вместе с нормой): нормы на день
// почти нет (план 0 или меньше десятой доли обычного дня — нормы / дней) — день не сравниваем, так и говорим
import { fmt } from './health.js';
import { monthTitle } from './ops.js';

const OF_MONTH = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября',
  'ноября', 'декабря'];
const LEVELS = [4000, 8000, 15000];   // оттенки «по сумме» — как на холсте later-days

// тысячи в клетке: «2», «22», «2,5»; меньше нуля — «+3,1»: деньги пришли, как «+300» возврата в «Операциях» (K2, критика r14)
const thousands = (v) => {
  if (!v) return '';
  const k = Math.abs(v) / 1000;
  return (v < 0 ? '+' : '') + (k >= 10 ? String(Math.round(k)) : k.toFixed(1).replace(/\.0$/, '').replace('.', ','));
};
// повтор ревью p46a (п. 6): минус дня дают возвраты или выигрыш на обмене (решение 88: обмен валюты — регулярная, её
// итог меньше нуля входит в «Потрачено»); было «возвратов больше, чем трат» — 25.11 (−1 344) возвратов нет
const NEG_SAY = 'возвраты или выигрыш на обмене больше трат';
const NEG = `«+» — ${NEG_SAY}`;
const signed = (v) => (v < 0 ? `+${fmt(-v)}` : fmt(v));   // день с возвратом: деньги пришли — «+3 100»
// R-2: что из регулярных и обязательных в дне — для глаз значками, как в чате; диктору — словами (R-5). Повтор ревью
// p46a (язык): «сверх нормы», как пояснение меток fin (было «только перебор сверх нормы»)
// Повтор 2 (p48a, находка 3): у того же дня в «Операциях» «без 🔁📌» — другое число; вторая фраза говорит, почему.
// В ней нет тире: на экране их и так много (детектор, em-dash-overuse); «без» и значки не рвутся (320 px). T1 (критика
// A3, язык): было «и только эта разница» — словами семьи
const RULE = { text: 'В клетке — потрачено за день. Эти траты идут в «Потрачено за месяц». Платёж 🔁 или 📌 больше обычного входит в день только тем, на сколько он больше.',
  say: 'В клетке — потрачено за день. Эти траты идут в «Потрачено за месяц». Регулярный или обязательный платёж больше обычного входит в день только тем, на сколько он больше.' };

const SAY = { good: 'в плане', warn: 'выше плана', bad: 'вдвое выше плана' };   // цвет клетки — словами для диктора
const GONE = 'нормы почти нет';
const MARK = { warn: '●', bad: '●●' };   // W3: над планом — знак в клетке и в легенде, цвет не один
const level = (v) => (v <= 0 ? 0 : v <= LEVELS[0] ? 1 : v <= LEVELS[1] ? 2 : v <= LEVELS[2] ? 3 : 4);

// tiny — план дня, ниже которого нормы на день почти нет (десятая доля обычного дня)
function tone(v, plan, tiny = 0) {
  if (plan <= 0 || plan < tiny) return 'gone';   // Y3: сначала план — «0 при плане 0» не «в плане»
  if (v <= 0) return 'good';
  const r = v / plan;
  return r > 2 ? 'bad' : r > 1 ? 'warn' : 'good';
}

export function daysView(b, mode) {
  const canPlan = b.norm != null;   // месяц без курса (до начала учёта): нормы и плана дня нет — только «по сумме»
  const plan = canPlan && mode === 'plan';
  const [y, m] = b.month.split('-').map(Number);
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;   // пн = 0
  const byDay = new Map(b.points.map((p) => [Number(p.date.slice(8)), p]));
  const name = (d) => `${d} ${OF_MONTH[m - 1]}`;
  const short = (iso) => `${Number(iso.slice(8))} ${OF_MONTH[Number(iso.slice(5, 7)) - 1]}`;
  const cells = Array.from({ length: lead }, () => ({ blank: true }));
  const tiny = canPlan && b.days ? b.norm / b.days / 10 : 0;
  const toneOf = (p) => tone(p.scale, p.plan, tiny);
  const sayOf = (p, d) => (toneOf(p) === 'gone' ? `${name(d)}: ${signed(p.scale)} RSD, нормы на день почти нет — с планом не сравниваем`
    : `${name(d)}: ${signed(p.scale)} RSD при плане ${fmt(p.plan)} — ${SAY[toneOf(p)]}`);
  for (let d = 1; d <= b.days; d += 1) {
    const p = byDay.get(d);
    if (!p) { cells.push({ d: String(d), future: true, date: null }); continue; }
    const v = plan ? p.scale : p.rsd;
    // R-8: день меньше нуля — контуром, не цветом «мало трат»; диктору — словами
    const neg = v < 0;
    cells.push({ d: String(d), date: p.date, k: thousands(v), level: level(v), tone: canPlan ? toneOf(p) : 'good', neg, mark: plan && !neg ? MARK[toneOf(p)] || '' : '',
      aria: (plan ? sayOf(p, d) : `${name(d)}: ${signed(v)} RSD`)
        + (neg ? `, ${NEG_SAY}` : ''),
      // K2 (критика r14, п. 2): экран дня говорит словами, что сказала клетка — план и значение шкалы дня
      ...(canPlan ? { plan: p.plan, value: p.scale, gone: toneOf(p) === 'gone' } : {}) });
  }
  const negative = cells.some((c) => c.neg);
  while (cells.length % 7) cells.push({ blank: true });
  const last = b.points.length ? Number(b.points[b.points.length - 1].date.slice(8)) : 0;
  const tail = 'Нажмите на день — откроются его операции.';   // R-31: было «Тап по дню — операции дня.»
  let note;
  if (plan) {
    const twice = b.points.filter((p) => toneOf(p) === 'bad').map((p) => short(p.date));
    const gone = b.points.find((p) => toneOf(p) === 'gone' || (p.plan != null && (p.plan <= 0 || p.plan < tiny)));
    note = `${twice.length ? `Вдвое выше плана: ${twice.join(', ')}. ` : ''}`
      + `${gone ? `С ${short(gone.date)} ${GONE}: эти дни с планом не сравниваем. ` : ''}План дня — «Можно в день» `
      + `на утро этого дня. ${tail}`;   // решение 61: было формулой
  } else {
    const top = [...b.points].filter((p) => p.rsd > 0).sort((a, c) => c.rsd - a.rsd).slice(0, 2);
    note = top.length ? `Самые дорогие дни: ${top.map((p) => `${short(p.date)} — ${fmt(p.rsd)}`).join(', ')}. ${tail}`
      : `Трат нет. ${tail}`;
  }
  return {
    canPlan,
    mode: plan ? 'plan' : 'sum',
    title: `Траты по дням\u00a0· ${monthTitle(b.month)}`,
    // R-2 (решение 98, ответ 2): день — «как в „Потрачено“» (было «без аренды и регулярных»: аренда сверх договора шла)
    sub: `1–${last} ${OF_MONTH[m - 1]} · ${plan ? 'к плану на день' : b.scope === 'scale' ? 'в лимитах' : 'потрачено за день'}`,
    cells,
    unit: 'Число в клетке — тысячи RSD.',
    legend: [...(plan ? [{ text: 'в плане', tone: 'good' }, { text: 'выше', tone: 'warn', mark: MARK.warn }, { text: 'вдвое выше', tone: 'bad', mark: MARK.bad },
      ...(cells.some((c) => c.tone === 'gone' && !c.blank && !c.future) ? [{ text: GONE, tone: 'gone' }] : [])]
      : [{ text: 'до 4 тыс.', level: 1 }, { text: 'до 8', level: 2 }, { text: 'до 15', level: 3 }, { text: 'больше 15 тыс.', level: 4 }]),
    ...(negative ? [{ text: NEG, neg: true }] : [])],
    note,
    rule: canPlan ? RULE : null,   // правило 🔁📌 под календарём; месяц без нормы — без него
    scale: plan || b.scope === 'scale',
  };
}
