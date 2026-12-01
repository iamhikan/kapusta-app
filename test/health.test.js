// Вид «Здоровья» из ответа /api/health: что видит человек. Числа в тестах придуманы.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fmt, amounts, shiftMonth, view } from '../js/health.js';
import { seen } from './fakedom.js';
import { summary } from '../js/summary.js';

const sp = (s) => s.replace(/(\d) (\d{3})/g, '$1\u00a0$2');
// фраза из частей (вывод, итог лимитов) — как её видят глаза
const say = (parts) => parts.map((p) => (typeof p === 'string' ? p : p.text + (p.tail || ''))).join('').replace(/\s+/g, ' ');

// лимит в форме ответа fin (решение 82): key — имя budget.yaml, label — подпись, state — точка градусника
const L = (key, spent, limit, state, extra = {}) =>
  ({ key, name: key, label: key, state, spent, limit, over: Math.max(0, spent - limit), ...extra });

const NOW = {
  month: '2026-11', date: '2026-11-11', day: 11, days: 30, closed: false,
  zone: { status: 'ok', word: 'в норме' }, norm: 200000, spent: 80000, left: 120000, plan_today: 73333, per_day: 6000,
  regular: 0, oneoff: 0,
  limits: [
    L('питомцы', 6000, 4000, 'covered'),            // перерасход покрыл резерв
    L('путешествия', 14000, 16000, 'fast'),         // 87,5 % при плане 37 %
    L('еда вне дома', 5000, 25000, 'ok'),
    L('резерв', 2000, 30000, 'ok', { eaten: 2000 }),
    L('транспорт', 0, 5000, 'ok'),
    L('спорт', 0, 8000, 'ok'),
    L('одежда', 0, 12000, 'ok'),
  ],
  balances: [
    { account: 'Assets:Family:Cash:Aleksey', name: 'нал Алексея', amounts: { EUR: 1000, RSD: 150000 } },
    { account: 'Assets:Family:Freedom', name: 'Freedom', later: true },
    { account: 'Assets:Family:P2P', name: 'P2P', amounts: { RSD: 3000, RUB: -4000 } },
  ],
  empty: ['другая карта', 'Walt'],
  curve: [[1, 2000], [2, 20000], [11, 80000]],
  forecast: 218182,
  fresh: { last: '2026-11-11 08:11', now: '2026-11-11T11:13' },
  available: { total: 250000, left: 170000 },
};

const OCT = {
  ...NOW, month: '2026-10', date: '2026-10-31', day: 31, days: 31, closed: true,
  zone: { status: 'over', word: 'сверх дохода' }, norm: 200000, spent: 500000, left: -300000,
  plan_today: null, per_day: null, forecast: null,
  regular: 90000,
  limits: NOW.limits.map((l) => (l.state === 'fast' ? { ...l, state: 'ok' } : l)),   // итог месяца: плана на сегодня нет
  curve: [[1, 50000], [2, 210000], [3, 250000], [31, 500000]],
  available: { total: 260000, left: -240000 },
};

const ANGELINA = (({ available, ...rest }) => rest)(NOW);

test('числа — по-русски, минус — настоящий', () => {
  assert.equal(fmt(80000), '80 000');
  assert.equal(fmt(-4000), '−4 000');
  assert.equal(amounts({ EUR: 1000, RSD: 150000 }), '150 000 RSD · 1 000 €');   // динары первыми
  assert.equal(amounts({ RSD: 3000, RUB: -4000 }), '3 000 RSD · −4 000 ₽');
});

test('месяцы листаются через год', () => {
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
  assert.equal(shiftMonth('2025-12', 1), '2026-01');
});

// редизайн U1: «Можно в день» — в выводе первой строкой; под полосой — не больше двух фактов (было три колонки)
test('текущий месяц: вывод словами, крупно — потрачено из нормы (решение 26); ниже — осталось из нормы и весь доход', () => {
  const v = view(NOW);
  assert.equal(v.title, 'Ноябрь 2026');
  assert.equal(v.sub, 'на 11 ноября, день 11 из 30');
  // R1: у слова зоны — своя тема справки; в выводе — сколько осталось, потом сколько можно в день
  assert.deepEqual(v.zone, { word: 'в норме', tone: 'good', help: 'zone-ok' });
  assert.equal(say(v.verdict), 'В норме: осталось 120 000, можно ~6 000 в день до конца месяца.');
  assert.deepEqual(v.big, { label: 'Потрачено за месяц', value: sp('80 000'), norm: sp('200 000'), tone: '' });
  assert.equal(v.bar.fill, 0.4);
  assert.equal(v.bar.plan, 73333 / 200000);
  assert.equal(v.bar.limitAt, null);
  // решение 49: норма — в «из нормы N» у крупного числа; план на сегодня — подписью у черты (её слова — термин справки)
  assert.deepEqual(v.scale, { pct: '40 %', plan: sp('73 333'), aria: '40 % нормы' });
  // S1: доход — не фактом под полосой, а фразой под «Подробнее»: «Весь доход, осталось» — словами семьи
  assert.equal(v.facts, undefined);
  assert.ok(v.details.length + v.pace.length <= 4, 'Z3: «Подробнее» — не больше четырёх строк');
  assert.equal(v.canNext, false);
});

test('Ангелине — без дохода (сервер его не шлёт): резерв всё покрыл — сколько в нём осталось, под «Подробнее»', () => {
  const v = view(ANGELINA);
  // решение 63: перерасход «питомцев» покрыт резервом — не красный счётчик, а остаток резерва (30 000 − 2 000)
  // Y1: строками, в строке одно число
  assert.deepEqual(v.details.map(say), ['Лимиты ушли сверх на 2 000.', 'Резерв покрыл всё.', 'В резерве осталось 28 000.']);
  // резерва нет: только сколько сверх
  const bare = { ...ANGELINA, limits: ANGELINA.limits.filter((l) => !l.eaten)
    .map((l) => (l.state === 'covered' ? { ...l, state: 'over' } : l)) };
  assert.deepEqual(view(bare).details.map(say), ['Лимиты ушли сверх на 2 000.']);
  assert.ok(!JSON.stringify(v).includes('доход'));
});

test('лимиты: горячие сверху, «сверх N» словами (повтор 2 ревью, находка 1: было «+N»); цвет полоски — по state сервера (решения 69, 82)', () => {
  const v = view(NOW);
  const [pets, travel, food] = v.limits;
  assert.equal(pets.name, 'питомцы');
  assert.deepEqual(pets.ops, { limit: 'питомцы' });               // тап — операции лимита за месяц (решение 3)
  assert.equal(pets.over, 'сверх 2 000');
  // палитра p50a (29.11): покрыто резервом — оранжевая полоска (решение 63)
  assert.equal(pets.color, 'var(--bar-orange)');
  const bare = { ...NOW, limits: [{ ...NOW.limits[0], state: 'over' }], zone: { status: 'fast', word: 'тратим быстрее плана' } };
  assert.equal(view(bare).limits[0].color, 'var(--over)');       // over — резерв не покрыл: чернила предупреждения
  // X1: вывод месяца спокойный («в норме») — та же штриховка тише, слово «сверх N» — прежнее
  assert.equal(view({ ...bare, zone: NOW.zone }).limits[0].color, 'var(--hatch-soft)');
  assert.equal(pets.fill, 4000 / 6000);                          // правка 1: сплошная часть — до лимита, дальше штриховка
  assert.equal(travel.over, '');
  // палитра p50a (29.11): цвет полоски — по состоянию: выше плана — жёлтая, в плане — зелёная
  assert.equal(travel.color, 'var(--bar-yellow)');
  assert.equal(food.color, 'var(--bar-used)');
  assert.deepEqual([food.spent, food.limit], ['5 000', '25 000']);
  assert.equal(v.plan, 11 / 30);
});

test('состояние полоски лимита — словами для диктора (фаза 12) по state: в плане, выше плана, сверх лимита; итог месяца — в лимите', () => {
  const [pets, travel, food] = view(NOW).limits;
  assert.deepEqual([pets.state, travel.state, food.state], ['сверх лимита, покрыто резервом', 'выше плана', 'в плане']);
  assert.equal(view(NOW).limits.find((l) => l.name === 'транспорт').state, 'в плане');      // трат нет
  assert.equal(view({ ...NOW, limits: [{ ...NOW.limits[0], state: 'over' }] }).limits[0].state, 'сверх лимита');
  assert.deepEqual(view(OCT).limits.slice(0, 3).map((l) => l.state), ['сверх лимита, покрыто резервом', 'в лимите', 'в лимите']);
});

test('остатки — группами по типу, суммы в две строки, плитка, итог наличных и карт (решения 47, 48)', () => {
  const v = view({ ...NOW, balances_total: 293200, balances: [
    { account: 'Assets:Family:Cash:Aleksey', name: 'нал Алексея', amounts: { EUR: 1000, RSD: 150000 }, group: 'cash', rsd: 267200 },
    { account: 'Assets:Family:Raiffeisen:RUB', name: 'Райффайзен РФ', amounts: { RUB: 20000 }, group: 'cards', rsd: 25000 },
    { account: 'Assets:PR:ALTA', name: 'ПР Алексея', amounts: { RSD: 300000 }, group: 'business', rsd: 300000 },
    { account: 'Assets:Family:ALTA', name: 'карта ALTA', amounts: { RSD: 1000 }, group: 'cards', rsd: 1000 },
  ] });
  assert.deepEqual(v.groups.map((g) => [g.title, g.rows.map((r) => r.name)]), [['Наличные', ['Нал Алексея']],
    ['Карты и счета', ['Райффайзен РФ', 'Карта ALTA']], ['Бизнес', ['ПР Алексея']]]);
  const cash = v.groups[0].rows[0];
  assert.deepEqual(cash.lines, [sp('150 000 RSD'), sp('1 000 €')]);    // динары сверху, валюта ниже
  assert.deepEqual(v.groups[1].rows[0].lines, [sp('20 000 ₽')]);
  assert.equal(cash.tile.glyph, 'cash');
  assert.deepEqual(cash.ops, { account: 'Assets:Family:Cash:Aleksey' });
  // решение 60; редизайн U1: итог говорит, что складывает, — бизнес вне итога
  assert.deepEqual(v.balSum, { label: 'Наличные и карты сейчас', value: sp('≈ 293 200 RSD'),
    note: 'в динарах по курсу НБС; бизнес показан отдельно и в итог не входит' });   // R1: без тире
  assert.equal(v.empty, 'Пустые счета: другая карта, Walt.');
  assert.equal(v.balTitle, 'Остатки');
  assert.equal(v.fresh, 'последняя запись 11 ноября в 08:11 · обновлено в 11:13');
});

test('«Наличные»: кошельки, потом нал дома с домиком; нал дома — в фильтр «Кошелёк или счёт» (решение 99)', () => {
  const v = view({ ...NOW, balances_total: 400000, balances: [
    { account: 'Assets:Family:Cash:Aleksey', name: 'нал Алексея', amounts: { RSD: 12710 }, group: 'cash', rsd: 12710 },
    { account: 'Assets:Family:Cash:Angelina', name: 'нал Ангелины', amounts: { RSD: 6108 }, group: 'cash', rsd: 6108 },
    { account: 'Assets:Family:Cash:Home', name: 'нал дома', amounts: { EUR: 749, RSD: 65000 }, group: 'cash', rsd: 152780 },
    { account: 'Assets:Family:ALTA', name: 'карта ALTA', amounts: { RSD: 1000 }, group: 'cards', rsd: 1000 },
  ] });
  const [cash] = v.groups;
  assert.deepEqual([cash.title, cash.rows.map((r) => r.name)], ['Наличные', ['Нал Алексея', 'Нал Ангелины', 'Нал дома']]);
  const home = cash.rows[2];
  assert.deepEqual(home.lines, [sp('65 000 RSD'), '749 €']);
  assert.deepEqual([cash.rows[0].tile.glyph, home.tile.glyph], ['cash', 'home']);
  assert.deepEqual(home.ops, { account: 'Assets:Family:Cash:Home' });
  assert.deepEqual(v.accounts[2], ['нал дома', 'Assets:Family:Cash:Home']);
});

test('прежний сервер без групп и итога — одна группа без заголовка, итога нет; «Вне лимитов» нет (решение 44)', () => {
  const v = view(NOW);
  assert.equal(v.outside, undefined);
  assert.equal(view({ ...NOW, outside: [{ name: 'салон', rsd: 100 }] }).outside, undefined);   // старый сервер
  assert.deepEqual(v.groups.map((g) => [g.title, g.rows.length]), [['', 3]]);
  assert.equal(v.balSum, null);
});

// S1: темп месяца — фразой под «Подробнее» сводки (была строка «Темп месяца» под лимитами)
test('темп месяца — фраза: прогноз к норме', () => {
  const v = view(NOW);
  // Y1: строками, в строке одно число
  assert.deepEqual(v.pace, [sp('Прогноз на конец месяца — 218 182.')]);
  assert.deepEqual(view({ ...NOW, forecast: 150000 }).pace, [sp('Прогноз на конец месяца — 150 000.')]);
  assert.equal(v.curve.chart, true);
});

test('прошлый месяц — итог: без плана на сегодня и прогноза; сверх нормы — словом и штриховкой, когда кончилась норма', () => {
  const v = view(OCT);
  assert.equal(v.sub, 'итог месяца');
  assert.deepEqual(v.zone, { word: 'сверх дохода', tone: 'bad', help: 'zone-income' });
  // T1: у «сверх дохода» число — над нормой, так и сказано (было «норма исчерпана, сверх 300 000» — читалось «сверх дохода»)
  // W1 (критика 29.11, язык): слово зоны не повторяется — «траты выше нормы на N»
  // L1 (критика r15, п. 3): у «сверх дохода» число — на сколько траты вышли за доход (то же, что в «Бюджете»); «выше нормы» — под «Подробнее»
  assert.equal(say(v.verdict), 'Сверх дохода: на 240 000.');
  assert.ok(v.details.some((d) => say(d) === 'Траты выше нормы на 300 000.'), 'норма — своей строкой под «Подробнее»');
  // дохода нет (прежний сервер) — число над нормой, как было
  assert.equal(say(view((({ available, ...r }) => r)(OCT)).verdict), 'Сверх дохода: траты выше нормы на 300 000.');
  assert.deepEqual(v.big, { label: 'Потрачено за месяц', value: sp('500 000'), norm: sp('200 000'), tone: 'bad' });   // палитра p50a (29.11): трата сверх нормы — красным
  // шкала — до потраченного: метка нормы на 40 %, дальше штриховка
  assert.deepEqual(v.bar, { fill: 0.4, limitAt: 0.4, plan: null, color: 'var(--over)' });   // этап V: штриховка — чернила предупреждения
  assert.deepEqual(v.scale, { pct: '250 %', plan: '', aria: '250 % нормы' });
  // S1: доход и регулярные (решение 44) — под «Подробнее»; итог уже крупно — темп говорит, когда кончилась норма
  const lines = v.details.map(say);
  assert.ok(lines.includes('Траты выше нормы на 300 000.'), lines.join(' | '));
  assert.ok(lines.length <= 6);
  assert.deepEqual(v.pace, ['Норма кончилась 2 октября.']);
  assert.equal(v.plan, 1);
  assert.equal(v.balTitle, 'Остатки на 31 октября');
  assert.equal(view({ ...OCT, balances_total: 293200 }).balSum.label, 'Наличные и карты');   // дата — в заголовке, не «сейчас»
  assert.equal(v.fresh, 'месяц закрыт');   // R-34: последняя запись всего ledger — не про этот месяц (было «… 11.11 в 08:11»)
  assert.equal(v.canNext, true);
});

// T1 (критика A3, язык): слово зоны savings на странице — «норма кончилась» (fin: «тратим отложенное»)
test('норма кончилась в текущем месяце — вывод «Норма кончилась: сверх N»; «можно в день» нет', () => {
  const v = view({ ...NOW, spent: 230000, left: -30000, per_day: null, zone: { status: 'savings', word: 'тратим отложенное' } });
  assert.equal(say(v.verdict), 'Норма кончилась: сверх 30 000.');
  assert.deepEqual(v.big, { label: 'Потрачено за месяц', value: sp('230 000'), norm: sp('200 000'), tone: 'bad' });
  assert.deepEqual(v.zone, { word: 'норма кончилась', tone: 'warn', help: 'zone-savings' });
  assert.doesNotMatch(say(v.verdict), /можно ~|в день/);
});

// редизайн U1: из чего резерв — свёрнуто под его строкой (detail); в строке — короткий вывод; что не покрыто — в итоге
test('резерв: из чего он (свои + перерасход других, решение 51) и чей перерасход покрыт; в строке — короткий вывод', () => {
  // Y1: строками, в строке одно число
  assert.deepEqual(view(NOW).reserve, ['Свои траты резерва — 0.', sp('Покрыл перерасход других лимитов — 2 000.'),
    sp('Вместе — 2 000.'), 'Чей перерасход: «питомцы».']);
  // R-10 (ревью 26.11): резерв кончился — весь перерасход, который он должен был покрыть, и чей
  assert.deepEqual(view(SHORT).reserve, ['Свои траты резерва — 0.', sp('Покрыл перерасход других лимитов — 3 000.'),
    sp('Вместе — 3 000.'), sp('Весь перерасход других — 5 000.'), 'Чей перерасход: «питомцы», «одежда».']);
  const row = view(SHORT).limits.find((l) => l.note);
  assert.deepEqual([row.hint, row.detail], [sp('кончился: своих трат 0 · покрыл другим 3 000'), view(SHORT).reserve]);
  // R1: было «Не покрыто 2 000 — на столько меньше осталось другим лимитам»; месяц в норме — без арифметики итога
  assert.equal(say(view(SHORT).limitsHead), 'Сверх лимита: 2 лимита; резерв покрыл 3 000 и кончился.');
  assert.deepEqual(view(SHORT).details.slice(0, 3).map(say), ['Лимиты ушли сверх на 5 000.', 'Резерв покрыл 3 000 и кончился.',
    'Остальные 2 000 берутся из других лимитов.']);
  assert.ok(!JSON.stringify(view(SHORT)).includes('перевал'));
  const calm = { ...NOW, limits: NOW.limits.filter((l) => !l.eaten && !l.over) };
  assert.deepEqual(view(calm).reserve, []);
});

// повтор ревью p46a (п. 8): строка резерва — «62 886 / 62 886», а текст — «покрыл 51 961 из 92 843»: свои 10 925 нигде
// не названы. Текст складывает число строки: свои + перерасход других = потрачено резерва; «из» — весь перерасход
test('резерв кончился — «свои 10 925 + перерасход других 51 961 из 92 843»: слагаемые дают число строки', () => {
  const res = L('резерв', 62886, 62886, 'fast', { eaten: 51961 });
  const v = view({ ...NOW, limits: [L('транспорт', 70000, 20000, 'over'), L('здоровье', 56946, 14103, 'over'), res] });
  assert.deepEqual(v.reserve, [sp('Свои траты резерва — 10 925.'), sp('Покрыл перерасход других лимитов — 51 961.'),
    sp('Вместе — 62 886.'), sp('Весь перерасход других — 92 843.'), 'Чей перерасход: «транспорт», «здоровье».']);
  const row = v.limits.find((l) => l.name === 'резерв');
  assert.deepEqual([row.spent, row.limit], [sp('62 886'), sp('62 886')]);
  assert.deepEqual(row.detail, v.reserve);
  assert.deepEqual(v.details.slice(0, 3).map(say), ['Лимиты ушли сверх на 92 843.', 'Резерв покрыл 51 961 и кончился.',
    'Остальные 40 882 берутся из других лимитов.']);
});

test('строка резерва открывает операции перерасхода других; шапка — чей перерасход и сколько покрыто (решение 51)', () => {
  const res = view(NOW).limits.find((l) => l.name === 'резерв');
  assert.deepEqual(res.ops, { limit: 'резерв' });
  assert.equal(res.note, 'перерасход «питомцы» · резерв покрыл 2\u00a0000');
  assert.equal(view(NOW).limits.find((l) => l.name === 'питомцы').note, undefined);
});

test('кривая отрезана в снимке (решение 32): графика нет, подпись — по итогу, а не по кривой', () => {
  const v = view({ ...NOW, curve: [] });
  assert.equal(v.curve.chart, false);
  assert.equal(view(NOW).curve.chart, true);
  // S1: итог уже крупно в сводке, а когда кончилась норма — без кривой не сказать: фразы темпа нет
  assert.deepEqual(view({ ...OCT, curve: [] }).pace, []);
  assert.deepEqual(view({ ...OCT, spent: 150000, left: 50000, curve: [] }).pace, []);
  assert.deepEqual(view({ ...OCT, spent: 150000, left: 50000, curve: [[1, 50000], [31, 150000]] }).pace,
    ['Весь месяц траты были в пределах нормы.']);
});

test('остатки нажимаются: операции этого счёта за месяц (решение 38); счета — в фильтр «Кошелёк или счёт»', () => {
  const v = view(NOW);
  assert.deepEqual(v.groups[0].rows[0].ops, { account: 'Assets:Family:Cash:Aleksey' });
  assert.equal(v.groups[0].rows[0].name, 'Нал Алексея');
  assert.deepEqual(v.accounts, [['нал Алексея', 'Assets:Family:Cash:Aleksey'], ['Freedom', 'Assets:Family:Freedom'],
    ['P2P', 'Assets:Family:P2P']]);
});

test('скрытые лимиты — отдельной кнопкой (решение 40): сколько, полоски, «виден от N %»; нет — кнопки нет', () => {
  const v = view({ ...NOW, hidden: [{ key: 'образование', name: 'образование', label: 'образование', spent: 5000, limit: 20000, hot: 90 }] });
  assert.equal(v.hidden.label, 'Скрытые лимиты · 1');
  assert.deepEqual(v.hidden.rows.map((r) => [r.name, r.spent, r.limit, r.fill, r.hint, r.ops.limit]),
    [['образование', sp('5 000'), sp('20 000'), 0.25, 'в списке лимитов — от 90 % лимита', 'образование']]);
  assert.equal(view(NOW).hidden, null);                         // старый ответ без hidden
  assert.equal(view({ ...NOW, hidden: [] }).hidden, null);
});

// Y1: «Бюджет» — план месяца, не «весь бюджет» с лимитами
test('под лимитами — «Бюджет на месяц»: у обоих (Ангелине — без дохода, это решает сервер)', () => {
  assert.equal(view(NOW).budgetLabel, 'Бюджет на ноябрь');
  assert.equal(view(OCT).budgetLabel, 'Бюджет на октябрь');
});

test('решение 46: выше плана на сегодня, но в норме — жёлтые плашка и полоска; слово — решения 50', () => {
  const v = view({ ...NOW, spent: 126000, zone: { status: 'fast', word: 'тратим быстрее плана' } });
  assert.deepEqual(v.zone, { word: 'тратим быстрее плана', tone: 'fast', help: 'zone-fast' });
});

test('решение 50: прежний сервер шлёт «быстрее плана» — на плашке «тратим быстрее плана»; новое слово — как есть', () => {
  assert.equal(view({ ...NOW, zone: { status: 'fast', word: 'быстрее плана' } }).zone.word, 'тратим быстрее плана');
  assert.equal(view({ ...NOW, zone: { status: 'fast', word: 'тратим быстрее плана' } }).zone.word, 'тратим быстрее плана');
  assert.equal(view(NOW).zone.word, 'в норме');
});

test('резерв не кончился — он покрыл весь перерасход (сервер: covered), хотя округлённые суммы расходятся на 1 (critique 12.11)', () => {
  // сервер округляет каждый перерасход отдельно: 2 000 + 1 001 = 3 001 против «перерасход других» 3 000
  const room = { ...NOW, limits: [NOW.limits[0], L('резерв', 3500, 30000, 'ok', { eaten: 3000 }),
    L('одежда', 13001, 12000, 'covered')] };
  assert.deepEqual(view(room).reserve, ['Свои траты резерва — 500.', sp('Покрыл перерасход других лимитов — 3 000.'),
    sp('Вместе — 3 500.'), 'Чей перерасход: «питомцы», «одежда».']);
  // этап V, S1: что резерв покрыл всё — в строке над лимитами; сколько — под «Подробнее»
  assert.equal(say(view(room).limitsHead), 'Сверх лимита: 2 лимита; резерв покрыл всё.');
  assert.deepEqual(view(room).details.map(say).slice(0, 3), ['Лимиты ушли сверх на 3 001.', 'Резерв покрыл всё.', 'В резерве осталось 26 500.']);
});

// решение 63 (critique 12.11, повтор, P1): покрытый резервом перерасход — спокойно; тревога — когда резерв кончился:
// тогда сервер не ставит covered никому — перерасход у всех over
const SHORT = { ...NOW, limits: [{ ...NOW.limits[0], state: 'over' }, ...NOW.limits.slice(1, 3),
  L('резерв', 3000, 3000, 'fast', { eaten: 3000 }), L('одежда', 15000, 12000, 'over')] };

test('решение 63: перерасход, который покрыл резерв, — оранжевая полоска и «покрыто резервом»; резерв кончился — красная', () => {
  const pets = view(NOW).limits.find((l) => l.name === 'питомцы');
  assert.deepEqual([pets.covered, pets.color, pets.hint, pets.over], [true, 'var(--bar-orange)', 'покрыто резервом', sp('сверх 2 000')]);
  const FAST = { ...SHORT, zone: { status: 'fast', word: 'тратим быстрее плана' } };
  for (const l of view(FAST).limits.filter((x) => x.over)) {
    assert.deepEqual([l.covered, l.color, l.state, l.hint], [false, 'var(--over)', 'сверх лимита', undefined], l.name);
  }
  // X1: вывод «в норме» — оранжевая (мягкая) штриховка вместо красной, слово и подпись те же (палитра p50a, 29.11)
  for (const l of view(SHORT).limits.filter((x) => x.over)) {
    assert.deepEqual([l.covered, l.color, l.state, l.hint], [false, 'var(--hatch-soft)', 'сверх лимита', undefined], l.name);
  }
  // S1: доход Алексея — под «Подробнее»; Ангелине его нет; резерв кончился — его остатка нет
  assert.doesNotMatch(JSON.stringify(view((({ available, ...r }) => r)(SHORT)).details), /откладывать|осталось \d/);
  assert.deepEqual(view(SHORT).details.slice(0, 2).map(say), ['Лимиты ушли сверх на 5 000.', 'Резерв покрыл 3 000 и кончился.']);
});

// T1 (критика A3, P2: два порядка): строки — одним порядком, по доле израсходованного; резерв — тоже по своей доле
test('решение 63: строка резерва — в общем порядке по доле; в ней — из чего он и что покрыл', () => {
  const many = { ...NOW, limits: [...NOW.limits.filter((l) => !l.eaten), L('красота', 0, 5000, 'ok'),
    NOW.limits.find((l) => l.eaten)] };
  const v = view(many);
  assert.equal(v.limits.length, 8);
  assert.deepEqual(v.limits.map((l) => l.name), ['питомцы', 'путешествия', 'еда вне дома', 'резерв', 'транспорт', 'спорт',
    'одежда', 'красота']);
  assert.equal(v.limits.find((l) => l.note).hint, sp('своих трат 0 · покрыл другим 2 000'));
  assert.deepEqual(v.limits.filter((l) => l.left).map((l) => l.left), ['осталось 2 000', 'осталось 20 000', 'осталось 5 000',
    'осталось 8 000', 'осталось 12 000', 'осталось 5 000'].map(sp));
});

// правка 1 (ui-ux-pro-max, 13.11.2026): сверх лимита шкала строки — до потраченного, лимит — метка, перерасход —
// штриховка; было: полоска упиралась в 100 %, перерасход ×4 и ×1,1 выглядели одинаково
test('правка 1: сверх лимита полоска — до потраченного, лимит — метка (limitAt); в лимите — как было', () => {
  const v = view(NOW);
  const pets = v.limits.find((l) => l.name === 'питомцы');          // 6 000 из 4 000
  assert.deepEqual([pets.fill, pets.limitAt], [4000 / 6000, 4000 / 6000]);
  const travel = v.limits.find((l) => l.name === 'путешествия');    // 14 000 из 16 000
  assert.deepEqual([travel.fill, travel.limitAt], [14000 / 16000, null]);
  const big = view({ ...NOW, limits: [L('транспорт', 25000, 5000, 'over')] }).limits[0];
  assert.deepEqual([big.fill, big.limitAt], [0.2, 0.2]);              // ×5 — метка на пятой части полоски
});

test('норма 0 или меньше (обязательные съели доход) — без «Infinity %» и «−1600 %»: «Потрачено» без доли нормы, полоса'
  + ' полная, черты и подписи плана нет — как в градуснике чата (gauge.bar) (М9)', () => {
  for (const norm of [0, -5000]) {
    const v = view({ ...NOW, norm, left: norm - NOW.spent, plan_today: Math.round((norm * 11) / 30), per_day: null,
      zone: { status: 'over', word: 'сверх нормы' } });
    assert.deepEqual(v.scale, { pct: '', plan: '', aria: 'сверх нормы' }, String(norm));
    // этап V: нормы нет — вся полоса сверх нормы: штриховка от начала
    assert.deepEqual(v.bar, { fill: 0, limitAt: 0, plan: null, color: 'var(--over)' }, String(norm));
    const text = seen(summary(v));
    assert.match(text, /^Перерасход: сверх нормы на\s[\d\s]+\.([^.\d]+\.)?Потрачено/);
    assert.doesNotMatch(text, /%|Infinity|NaN|план на сегодня/, String(norm));
  }
});

// R-9, часть (ревью 26.11): «Показать все 16» — 13 лимитов и 3 строки сверх нормы; плитка «Лимитов сверх 5 из 13» считает
// только лимиты. Кнопка говорит, из чего число (повтор ревью: «перебор» — «трата сверх нормы»)
test('R-9: подпись кнопки — «13 лимитов и 3 траты сверх нормы»; без них — «7 лимитов»', () => {
  const reg = (key, spent, limit) => ({ key, label: key, kind: 'regular', basis: 'медиана за 3 мес.', spent, limit, norm: limit,
    carry: 0, over: spent - limit });
  const many = Array.from({ length: 13 }, (_, i) => L(`лимит ${i}`, 100 * i, 1000, 'ok'));
  const v = view({ ...NOW, limits: many, regulars: [reg('банк', 2941, 2535), reg('связь', 5000, 4272), reg('подписки', 21000, 20684)] });
  assert.equal(v.moreSub, '13 лимитов и 3 траты сверх нормы');
  assert.equal(view(NOW).moreSub, '7 лимитов');
  assert.equal(view({ ...NOW, limits: many.slice(0, 11), regulars: [reg('банк', 2941, 2535)] }).moreSub,
    '11 лимитов и 1 трата сверх нормы');
});

// R-21 (ревью 26.11): «нормы нет» и норма ≤ 0 — с причиной на самом «Здоровье», не только в «Бюджете»
test('R-21: норма 0 или меньше — причина словами под числами; норма есть — строки нет', () => {
  for (const norm of [0, -20000]) {
    const v = view({ ...NOW, norm, left: norm - NOW.spent, plan_today: 0, per_day: null, zone: { status: 'over', word: 'сверх нормы' } });
    assert.equal(v.why, 'Доход месяца не покрывает обязательные и регулярные траты. Подробно — «Бюджет».');
    assert.match(seen(summary(v)), /Доход месяца не покрывает обязательные и регулярные траты\. Подробно — «Бюджет»\.Подробнее/);
  }
  assert.equal(view(NOW).why, '');
  assert.doesNotMatch(seen(summary(view(NOW))), /Доход месяца/);
});

// М16 (фаза 6): лимит 0 с тратами — сверх, как полоса «Категорий» (cats.js barOf): вся полоса — штриховка от начала, строка —
// выше строк в пределах. Было: пустая полоска и строка в конце списка
test('М16: лимит 0 с тратами — сверх: полоса штриховкой от начала, строка выше строк в пределах', () => {
  const v = view({ ...NOW, limits: [...NOW.limits, L('подарки', 500, 0, 'over')] });
  const gift = v.limits.find((l) => l.key === 'подарки');
  assert.deepEqual([gift.fill, gift.limitAt], [0, 0]);
  assert.match(gift.over, /^сверх\s500$/);
  assert.ok(v.limits.indexOf(gift) < v.limits.findIndex((l) => l.key === 'путешествия'), 'сверх — выше строк в пределах');
  const zero = view({ ...NOW, limits: [...NOW.limits, L('подарки', 0, 0, 'ok')] }).limits.find((l) => l.key === 'подарки');
  assert.deepEqual([zero.fill, zero.limitAt], [0, null], 'лимит 0 без трат — пустая полоса');
});
