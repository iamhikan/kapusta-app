// Данные этапа W1 (тесты w1-*.test.js): ответы /api/health стенда 29.11 (копия ledger) и придуманные месяцы.
export const L = (key, spent, limit, state, extra = {}) =>
  ({ key, name: key, label: key, state, spent, limit, over: Math.max(0, Math.round(spent - limit)), ...extra });
export const REG = (key, spent, norm, kind = 'regular') => ({ key, label: key, kind, basis: 'обычно за месяц', spent, limit: norm,
  norm, carry: 0, over: Math.max(0, spent - norm) });

// 29 ноября: норма 257 975 кончилась на 258 (0,1 %); 5 лимитов сверх на 93 184; резерв покрыл 43 324 и кончился
export const NOV = {
  month: '2026-11', date: '2026-11-29', day: 29, days: 30, closed: false,
  zone: { status: 'savings', word: 'тратим отложенное' }, norm: 257975, spent: 258233, left: -257, plan_today: 249376,
  per_day: null, regular: 133132, oneoff: 47053, hidden: [], forecast: 267137,
  limits: [L('красота', 53342, 5876, 'over'), L('транспорт', 26273, 5876, 'over'), L('питомцы', 9726, 4113, 'over'),
    L('здоровье', 31144, 14103, 'over'), L('дом и хозяйство', 14419, 11752, 'over'),
    L('резерв', 62886, 62886, 'fast', { eaten: 43324 }), L('разовые и подарки', 22983, 23505, 'fast'),
    L('путешествия', 15804, 17629, 'ok'), L('продукты', 43275, 52886, 'ok'), L('спорт', 3649, 8814, 'ok'),
    L('еда вне дома', 11121, 29381, 'ok'), L('развлечения', 2000, 5876, 'ok'), L('одежда', 0, 15278, 'ok')],
  regulars: [REG('образование', 15684, 14322), REG('банк', 4661, 2535), REG('коммуналка', 13491, 12045, 'mandatory')],
  balances: [], balances_total: 1822128, empty: [], curve: [[1, 2000], [14, 150000], [29, 258233]],
  fresh: { last: '2026-11-28 15:19', now: '2026-11-29T00:42' }, view: 'all', available: { total: 316737, left: 58504 },
};
export const ANGELINA = (({ available, ...rest }) => ({ ...rest, view: 'family' }))(NOV);
// тот же месяц, но «красота» ушла ещё на 30 000: норма кончилась на 30 258 (11,7 %)
export const BIG = { ...NOV, spent: 288233, left: -30257,
  limits: NOV.limits.map((l) => (l.key === 'красота' ? L('красота', 83342, 5876, 'over') : l)) };
// октябрь (закрыт): сверх дохода; резерв сам ушёл сверх — его «съеденного» нет
export const OCT = {
  ...NOV, month: '2026-10', date: '2026-10-31', day: 31, days: 31, closed: true,
  zone: { status: 'over', word: 'сверх дохода' }, norm: 212434, spent: 596018, left: -383583, plan_today: null, forecast: null,
  limits: [L('путешествия', 159728, 17625, 'over'), L('одежда', 99619, 15275, 'over'), L('резерв', 92951, 17386, 'over'),
    L('продукты', 57094, 52875, 'over'), L('красота', 4000, 5875, 'ok')],
  regulars: [REG('подписки', 20684, 19657)], available: { total: 271184, left: -324834 },
};
export const CALM = {
  ...NOV, date: '2026-11-11', day: 11, zone: { status: 'ok', word: 'в норме' }, norm: 200000, spent: 80000, left: 120000,
  plan_today: 73333, per_day: 6000, forecast: 218182, regulars: [],
  limits: [L('питомцы', 6000, 4000, 'covered'), L('продукты', 5000, 25000, 'ok'), L('резерв', 2500, 30000, 'ok', { eaten: 2000 })],
  available: { total: 250000, left: 170000 },
};

// «Бюджет» ноября без дохода: обязательные, регулярная без envelopes, ПР и два лимита
export const BUDGET = {
  month: '2026-11', income: null, savings: null, norm: 257975, free: 62886, plan: null,
  groups: [{ name: 'Обязательные', rsd: 121290, avg_months: null, rows: [{ name: 'жильё', rsd: 76390, note: '(650 €)' },
    { name: 'кредит РФ', rsd: 32855, note: '(25 000 ₽)' }, { name: 'коммуналка', rsd: 12045, note: '(в ср. с 05.2026)' }] },
  { name: 'Регулярные по карте', rsd: 588, avg_months: null, rows: [{ name: 'обмен валюты', rsd: 588, note: '(5 €)' }] },
  { name: 'ПР', rsd: 14400, avg_months: null, rows: [{ name: 'ПР бухгалтер', rsd: 14400, note: null }] }],
  limits: { rsd: 195089, eur: 1660, rows: [{ name: 'продукты', rsd: 52886, set: '450 €', hot: null, off_norm: false },
    { name: 'одежда', rsd: 15278, set: '130 €', hot: null, off_norm: false }] },
};
