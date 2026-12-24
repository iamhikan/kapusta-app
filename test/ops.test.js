// Вид «Операций» и карточки из ответов /api/tx и /api/tx/{ref}. Числа в тестах придуманы.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accountView, cardView, dayLabel, dayTotal, emptyText, filters, headView, money, monthRange, opRow, txPath } from '../js/ops.js';
import { colorOf, glyphOf, OTHER } from '../js/catcolor.js';

const sp = (s) => s.replace(/(\d) (\d{3})/g, '$1 $2');   // разделитель тысяч — неразрывный пробел

test('суммы — с копейками через запятую, целые — без', () => {
  assert.equal(money(2471.35), sp('2 471,35'));
  assert.equal(money(5180), sp('5 180'));
  assert.equal(money(-500), '−500');
  assert.equal(money(-0.29), '−0,29');   // меньше единицы — минус не теряется (critique 12.11: «0,29 KZT»)
  assert.equal(money(-1.5), '−1,50');
});


test('деньги округляются до копеек целиком (М9): 1,999 — «2», 9,996 — «10», 1 999,995 — «2 000»; минус не теряется', () => {
  assert.equal(money(1.999), '2');
  assert.equal(money(9.996), '10');
  assert.equal(money(1999.995), sp('2 000'));
  assert.equal(money(-1.999), '−2');
  assert.equal(money(0.004), '0');
  assert.equal(money(-0.004), '0');                                    // минус у нуля не рисуем
});

test('день — число, месяц и день недели', () => {
  assert.equal(dayLabel('2026-11-10'), '10 ноября, вт');
  assert.equal(dayLabel('2026-11-01'), '1 ноября, вс');
});

test('месяц: с 1-го по сегодня или по последний день', () => {
  assert.deepEqual(monthRange('2026-11', '2026-11-11'), { from: '2026-11-01', to: '2026-11-11' });
  assert.deepEqual(monthRange('2026-10', '2026-11-11'), { from: '2026-10-01', to: '2026-10-31' });
  assert.deepEqual(monthRange('2026-02', '2026-11-11'), { from: '2026-02-01', to: '2026-02-28' });
});

test('запрос: только заданные фильтры, по-русски — в кодировке адреса', () => {
  assert.equal(txPath({ from: '2026-11-01', to: '2026-11-11', limit: 'питомцы', q: '', cursor: null }),
    '/api/tx?from=2026-11-01&to=2026-11-11&limit=%D0%BF%D0%B8%D1%82%D0%BE%D0%BC%D1%86%D1%8B');
  assert.equal(txPath({ from: '2026-11-01', to: '2026-11-11', transfers: true, cursor: '50' }),
    '/api/tx?from=2026-11-01&to=2026-11-11&transfers=1&cursor=50');
});

const LIDL = { ref: 'sms:1', date: '2026-11-10', where: 'Lidl', what: 'чек', kind: 'spend',
  cats: ['супермаркеты', 'алкоголь'], src: 'Freedom', amount: { number: 1500.5, currency: 'RSD' }, rsd: 1500.5,
  receipt: true, flag: false, by: 'Алексей' };

test('трата: где, метки, категории и откуда; сумма — с RSD (ревью: без валюты не понять)', () => {
  const r = opRow(LIDL);
  assert.equal(r.where, 'Lidl');
  assert.deepEqual(r.marks, ['чек']);
  assert.equal(r.sub, 'супермаркеты, алкоголь · Freedom');
  assert.equal(r.amount, sp('1 501 RSD'));
  assert.equal(r.amountSub, '');
  assert.equal(r.gray, false);
  assert.equal(r.ref, 'sms:1');
});

test('трата в валюте — валюта операции и RSD; «!» и «секрет» — метками', () => {
  const r = opRow({ ...LIDL, receipt: false, flag: true, secret: true, amount: { number: 30, currency: 'EUR' },
    rsd: 3516 });
  assert.equal(r.amount, '30 €');
  assert.equal(r.amountSub, sp('≈ 3 516 RSD'));
  assert.deepEqual(r.marks, ['!', 'секрет']);
});

test('регулярная и обязательная трата — значками чата 🔁 и 📌 после категории, как в `fin last` (решение 97; решение 98, ответ 3: было «🔁 регулярная» у имени)', () => {
  assert.deepEqual(opRow({ ...LIDL, receipt: false, regular: 'подписки' }).marks, []);
  assert.equal(opRow({ ...LIDL, regular: 'подписки' }).sub, 'супермаркеты, алкоголь 🔁 · Freedom');
  assert.deepEqual(opRow({ ...LIDL, regular: 'подписки' }).marks, ['чек']);
  assert.equal(opRow({ ...LIDL, receipt: false, mandatory: 'жильё' }).sub, 'супермаркеты, алкоголь 📌 · Freedom');
  assert.equal(opRow({ ...LIDL, receipt: false }).sub, 'супермаркеты, алкоголь · Freedom');
});

test('итог дня в списке — одно число; вторая сумма («без регулярных и обязательных») только на экране дня (U3)', () => {
  assert.equal(dayTotal({ sum: 77760, plain: 1300 }), sp('77 760'));
  assert.equal(dayTotal({ sum: 76460, plain: 0 }), sp('76 460'));
  assert.equal(dayTotal({ sum: 300 }), '300');
  assert.equal(dayTotal({ sum: 0 }), '');
});

test('доля в категории — «из платежа» всей операции (решение 23, R-16); найденная позиция чека — подписью', () => {
  const r = opRow({ ...LIDL, rsd: 400, total: 1500.5, hit: 'сыр твёрдый: SIR — 300' });
  assert.equal(r.amount, '400 RSD');
  assert.equal(r.amountSub, sp('из платежа 1 501'));   // R-16: в шапке «из» — из нормы, в строке — из платежа
  assert.equal(r.note, 'сыр твёрдый: SIR — 300');
});

test('одинаковые записи дня — одной строкой с числом записей (решение 21)', () => {
  const r = opRow({ ...LIDL, ref: null, receipt: false, where: 'Рынок', cats: ['рынок'], src: 'нал Алексея', rsd: 1000,
    count: 3, group: [{ ...LIDL, ref: 'add:1', rsd: 500 }, { ...LIDL, ref: 'add:2', rsd: 300 },
      { ...LIDL, ref: 'add:3', rsd: 200 }] });
  assert.equal(r.where, 'Рынок · 3 записи');
  assert.equal(r.sub, 'рынок · нал Алексея');
  assert.equal(r.group.length, 3);
  assert.equal(r.group[0].ref, 'add:1');
});

test('перелив — серым: откуда → куда', () => {
  const r = opRow({ ref: 'add:p', date: '2026-11-08', where: 'Перелив', what: 'дал', kind: 'transfer', cats: [],
    src: 'нал Алексея', rsd: 1000, receipt: false, flag: false,
    legs: [{ name: 'нал Алексея', number: -1000, currency: 'RSD' }, { name: 'нал Ангелины', number: 1000, currency: 'RSD' }] });
  assert.equal(r.gray, true);
  assert.equal(r.sub, 'нал Алексея → нал Ангелины');
  assert.equal(r.amount, sp('1 000 RSD'));
});

test('приход на счёт без «откуда» (начальный остаток) — «→ счёт», сумма по НБС, а не «Freedom → Freedom 0,01 $»', () => {
  const r = opRow({ ref: 'add:o', date: '2026-11-11', where: 'Freedom', what: 'остаток', kind: 'transfer', cats: [],
    src: 'Freedom', rsd: 10814.4, receipt: false, flag: false,
    legs: [{ name: 'Freedom', number: 0.01, currency: 'USD' }, { name: 'Freedom', number: 48.58, currency: 'EUR' },
      { name: 'Freedom', number: 5098.86, currency: 'RSD' }] });
  assert.equal(r.gray, true);
  assert.equal(r.sub, '→ Freedom');                                    // R-26: было «на Freedom», «на карта ALTA, динары»
  assert.equal(r.amount, sp('10 814 RSD'));
  assert.equal(r.amountSub, '');
});

test('доход — плюсом и с валютой', () => {
  const r = opRow({ ref: 'add:i', date: '2026-11-05', where: 'Клиент', what: 'маникюр', kind: 'income', cats: [],
    src: 'счёт салона', amount: { number: 3000, currency: 'RSD' }, rsd: 3000, receipt: false, flag: false });
  assert.equal(r.amount, sp('+3 000 RSD'));
});

test('обмен — отдали и получили, курс сделки и НБС, выигрыш или потеря к НБС (решение 10)', () => {
  const ex = { ref: 'add:x', date: '2026-11-09', where: 'Обмен', what: 'евро', kind: 'exchange', cats: [],
    src: 'нал Алексея', rsd: -525, fx: 525, receipt: false, flag: false,
    rate: { deal: 117.6, nbs: 117.25, currency: 'EUR' },
    legs: [{ name: 'нал Алексея', number: -1500, currency: 'EUR' }, { name: 'нал Алексея', number: 176400, currency: 'RSD' }] };
  const r = opRow(ex);
  assert.equal(r.gray, true);
  assert.equal(r.amount, sp('1 500 €'));
  assert.equal(r.amountSub, sp('→ 176 400 RSD'));
  assert.equal(r.sub, 'нал Алексея · по 117,60, НБС 117,25');
  assert.deepEqual([r.note, r.noteTone], ['выигрыш на обмене\u00a0+525', 'good']);
  const loss = opRow({ ...ex, fx: -40 });
  assert.deepEqual([loss.note, loss.noteTone], ['потеря на обмене\u00a0−40', 'warn']);
});

// долг 2026-12-24-pr-fx-loss-not-visible: продажа евро ПР — перевод, но с потерей к НБС и обоими курсами (fin шлёт fx и rate)
const SALE = { ref: 'uc:1-EUR', date: '2026-11-09', where: 'UniCredit', what: 'Конверсия EUR→RSD', kind: 'transfer', cats: [],
  src: 'ПР · UniCredit', rsd: 116800, amount: { number: 116800, currency: 'RSD' }, fx: -400, receipt: false, flag: false,
  rate: { deal: 116.8, nbs: 117.2, currency: 'EUR' },
  legs: [{ name: 'ПР · UniCredit', number: -1000, currency: 'EUR' }, { name: 'конверсия ПР', number: 116800, currency: 'RSD' }] };

test('конверсия ПР — отдали евро, получили динары, оба курса и потеря к курсу НБС', () => {
  const r = opRow(SALE);
  assert.equal(r.gray, true);
  assert.equal(r.amount, sp('1 000 €'));
  assert.equal(r.amountSub, sp('→ 116 800 RSD'));
  assert.equal(r.sub, 'ПР · UniCredit · по 116,80, НБС 117,20');
  assert.deepEqual([r.note, r.noteTone], ['потеря к курсу НБС\u00a0−400', 'warn']);
  const gain = opRow({ ...SALE, fx: 300 });
  assert.deepEqual([gain.note, gain.noteTone], ['выигрыш к курсу НБС\u00a0+300', 'good']);
  assert.equal(opRow({ ...SALE, fx: 0 }).note, 'по курсу НБС');
  const card = cardView({ ...SALE, postings: [], source: 'bank' });
  assert.equal(card.row.note, 'потеря к курсу НБС\u00a0−400');
});

test('конверсия ПР от прежнего сервера (без fx) — вид перевода, как был', () => {
  const { fx, rate, ...old } = SALE;
  const r = opRow(old);
  assert.equal(r.sub, 'ПР · UniCredit → конверсия ПР');
  assert.equal(r.amount, sp('116 800 RSD'));
  assert.equal(r.note, '');
});

test('теневая запись у Ангелины — «Без описания», без ref: карточки нет (решение 24)', () => {
  const r = opRow({ ...LIDL, ref: null, where: 'Без описания', what: 'Без описания', cats: ['прочее'], receipt: false });
  assert.equal(r.ref, null);
  assert.deepEqual(r.marks, []);
});

test('шапка лимита: сумма, «из» лимита или «сверх», число записей и период', () => {
  const h = headView({ title: 'Питомцы', limit: 4000, month: '2026-11', to: '2026-11-11' }, { total: 6000, count: 4 });
  assert.equal(h.title, 'Питомцы');
  assert.equal(h.period, 'Ноябрь 2026');
  assert.equal(h.sum, sp('6 000'));
  assert.deepEqual([h.note, h.tone], [sp('сверх 2 000'), 'bad']);
  assert.equal(h.fill, 1);
  assert.equal(h.sub, sp('Лимит 4 000 · 4 записи · 1–11 ноября'));
  const calm = headView({ title: 'Курс', month: '2026-10', to: '2026-10-31' }, { total: 300, count: 1 });
  assert.deepEqual([calm.note, calm.fill, calm.sub], ['', null, '1 запись · 1–31 октября']);
});

test('карточка: проводки, кто и когда, позиции чека с видом и категорией, ссылка налоговой', () => {
  const c = cardView({ ...LIDL, at: '2026-11-10 18:40', refs: ['sms:1', 'rcpt:9'],
    postings: [{ name: 'Freedom', number: -1500.5, currency: 'RSD' }, { name: 'супермаркеты', number: 1100.5, currency: 'RSD' },
      { name: 'алкоголь', number: 400, currency: 'RSD' }],
    receipt: { shop: 'Lidl', at: '2026-11-10 18:39', total: 1500.5, url: 'https://suf.purs.gov.rs/v/?vl=X', by: 'Алексей',
      items: [{ name: 'PIVO 0,5L', kind: null, qty: 4, unit: 'шт', price: 100, total: 400, cat: 'алкоголь' },
        { name: 'SIR 400G', kind: 'сыр твёрдый', qty: 1, unit: 'шт', price: 1100.5, total: 1100.5, cat: 'супермаркеты' }] },
    similar: [{ ref: 'sms:0', date: '2026-11-03', rsd: 900 }] });
  assert.equal(c.title, 'Lidl');
  assert.equal(c.when, '10 ноября, вт · 18:40');
  assert.equal(c.by, 'записал Алексей');
  assert.deepEqual(c.flow[0], { label: 'Откуда', lines: [{ name: 'Freedom', value: sp('1 500,50 RSD'), more: '' }] });
  assert.equal(c.receipt.items[0].line, '4 × 100');
  assert.equal(c.receipt.items[1].sub, 'сыр твёрдый');
  assert.equal(c.receipt.items[0].sub, '');
  assert.equal(c.receipt.items[0].cat, 'алкоголь');
  assert.equal(c.receipt.url, 'https://suf.purs.gov.rs/v/?vl=X');
  assert.deepEqual(c.similar[0], { ref: 'sms:0', label: '3 ноября, вт', value: '900', sub: '' });   // прежний сервер
  assert.equal(c.refs, undefined);                              // решение 51: ref в карточке не показываем
  assert.equal(c.row.amount, sp('1 500,50 RSD'));
});

const flowOf = (postings) => cardView({ ...LIDL, receipt: null, postings });

test('«Откуда и куда» — две части без знаков (решение 65): трата, перенос между категориями, обмен', () => {
  const spend = flowOf([{ name: 'сладкое', number: 120, currency: 'RSD' },
    { name: 'нал Ангелины', number: -470, currency: 'RSD' }, { name: 'вода', number: 350, currency: 'RSD' }]);
  assert.deepEqual(spend.flow, [
    { label: 'Откуда', lines: [{ name: 'нал Ангелины', value: '470 RSD', more: '' }] },
    { label: 'Куда', lines: [{ name: 'сладкое', value: '120 RSD', more: '' }, { name: 'вода', value: '350 RSD', more: '' }] },
  ]);
  const move = flowOf([{ name: 'питомцы', number: 55.5, currency: 'RSD' },
    { name: 'супермаркеты', number: -55.5, currency: 'RSD' }]);
  assert.deepEqual(move.flow.map((s) => [s.label, s.lines.map((l) => `${l.name} ${l.value}`)]),
    [['Откуда', ['супермаркеты 55,50 RSD']], ['Куда', ['питомцы 55,50 RSD']]]);
  const fx = flowOf([{ name: 'нал Алексея', number: 11800, currency: 'RSD' },
    { name: 'нал Алексея', number: -100, currency: 'EUR' }]);
  assert.deepEqual(fx.flow.map((s) => s.lines[0].value), ['100 €', sp('11 800 RSD')]);
});

test('«Откуда и куда»: счёт в нескольких валютах — одной строкой, RSD сверху (начальный остаток — 2 строки, а не 8)', () => {
  const c = flowOf([
    { name: 'Freedom', number: 2400.25, currency: 'RSD' }, { name: 'начальный остаток', number: -2400.25, currency: 'RSD' },
    { name: 'Freedom', number: 31, currency: 'EUR' }, { name: 'начальный остаток', number: -31, currency: 'EUR' },
    { name: 'Freedom', number: 0.02, currency: 'USD' }, { name: 'начальный остаток', number: -0.02, currency: 'USD' },
    { name: 'Freedom', number: 0.15, currency: 'KZT' }, { name: 'начальный остаток', number: -0.15, currency: 'KZT' }]);
  assert.deepEqual(c.flow, [
    { label: 'Откуда', lines: [{ name: 'начальный остаток', value: sp('2 400,25 RSD'), more: '31 € · 0,02 $ · 0,15 KZT' }] },
    { label: 'Куда', lines: [{ name: 'Freedom', value: sp('2 400,25 RSD'), more: '31 € · 0,02 $ · 0,15 KZT' }] },
  ]);
  // без динаров — первая валюта сверху; строк нет — частей нет
  const eur = flowOf([{ name: 'Freedom', number: -7, currency: 'EUR' }, { name: 'Freedom', number: -2, currency: 'USD' },
    { name: 'сервисы', number: 7, currency: 'EUR' }, { name: 'сервисы', number: 2, currency: 'USD' }]);
  assert.deepEqual(eur.flow[0].lines, [{ name: 'Freedom', value: '7 €', more: '2 $' }]);
  assert.deepEqual(flowOf([]).flow, []);
});

test('пустой месяц: «в ноябре трат … нет» (холст 6.3)', () => {
  assert.equal(emptyText('2026-11', 'Одежда'), 'В ноябре трат «одежда» нет');
  assert.equal(emptyText('2026-05', null), 'В мае операций нет');
});

test('в операциях категории под строкой — только откуда: категория уже в шапке (холст 2.5)', () => {
  assert.equal(opRow({ ...LIDL, rsd: 400, total: 1500.5 }, { inCategory: true }).sub, 'Freedom');
});

test('шапка резерва: своя подпись вместо «из лимита», без полоски', () => {
  const h = headView({ title: 'Резерв', limit: 30000, note: 'перевалы «питомцы» · резерв покрыл 2 000', month: '2026-11',
    to: '2026-11-11' }, { total: 6000, count: 4 });
  assert.deepEqual([h.sum, h.note, h.tone, h.fill], [sp('6 000'), 'перевалы «питомцы» · резерв покрыл 2 000', '', null]);
  assert.equal(h.sub, '4 записи · 1–11 ноября');
});

// решение 104: доп. доход месяца поднимает резерв; в операциях резерва он рядом с тратами (Алексей 11.12.2026: «вместе с
// тратами резерва будем туда также писать, что его увеличило»). fin метит такую строку lift, сумму — lift списка
test('операции резерва: доход, который его поднял, — «+N» и «поднял резерв»; в шапке — на сколько', () => {
  const r = opRow({ ref: 'add:z', date: '2026-12-02', where: 'Подработка', what: '', kind: 'income', cats: [], src: 'Райффайзен',
    amount: { number: 3000, currency: 'RSD' }, rsd: 3000, receipt: false, flag: false, lift: true });
  assert.deepEqual([r.amount, r.note, r.noteTone], [sp('+3 000 RSD'), 'поднял резерв', 'good']);
  // сдача покупателю после продажи (−500, декабрь 2026) — минусом и «снизил резерв», не «+−500»
  const back = opRow({ ref: 'add:s', date: '2026-12-09', where: 'Продажа', what: 'сдача', kind: 'income', cats: [], src: 'нал Алексея',
    amount: { number: -500, currency: 'RSD' }, rsd: -500, receipt: false, flag: false, lift: true });
  assert.deepEqual([back.amount, back.note, back.noteTone, back.income], ['−500 RSD', 'снизил резерв', '', false]);
  const ctx = { title: 'Резерв', limit: 30772, month: '2026-12', to: '2026-12-11' };
  const h = headView(ctx, { total: 6000, count: 4, lift: 23382 });
  assert.deepEqual([h.sum, h.note, h.incomeNote], [sp('6 000'), sp('из 30 772'), sp('доход поднял резерв на 23 382')]);
  assert.equal(headView({ ...ctx, note: 'перерасход «питомцы» · резерв покрыл 2 000' }, { total: 6000, count: 4, lift: 500 }).incomeNote,
    'доход поднял резерв на 500');
  assert.equal(headView(ctx, { total: 6000, count: 4 }).incomeNote, '');
  assert.equal(headView(ctx, { total: 6000, count: 4, lift: -500 }).incomeNote, '');
});

test('шапка категории за любой период: название периода и дни по сегодня (холст 2.6)', () => {
  const h = headView({ title: 'Питомцы', limit: 12000, period: { kind: 'quarter', from: '2026-10-01', to: '2026-12-31' },
    to: '2026-11-11' }, { total: 6000, count: 4 });
  assert.equal(h.period, 'IV квартал 2026');
  assert.equal(h.sub, sp('Лимит 12 000 · 4 записи · 1 октября — 11 ноября'));
  assert.equal(emptyText(null, 'Одежда', { kind: 'week', from: '2026-11-09', to: '2026-11-15' }),
    'За 9–15 ноября 2026 трат «одежда» нет');
});

test('фильтр «Кошелёк или счёт» — счета зрителя из остатков «Здоровья» (решение 38); нет остатков — прежний список', () => {
  const f = filters([['нал Алексея', 'Assets:Family:Cash:Aleksey'], ['Freedom', 'Assets:Family:Freedom']]);
  assert.deepEqual(f.map((g) => g.key), ['account', 'who', 'source']);
  assert.deepEqual(f[0].chips, [['все', ''], ['нал Алексея', 'Assets:Family:Cash:Aleksey'], ['Freedom', 'Assets:Family:Freedom']]);
  assert.ok(filters([])[0].chips.length > 2 && filters()[0].chips[0][0] === 'все');
});

test('фильтр без остатков «Здоровья» — и нал дома, сразу после кошельков (решение 99)', () => {
  const chips = filters()[0].chips.map(([label]) => label);
  assert.deepEqual(chips.slice(2, 5), ['нал Алексея', 'нал Ангелины', 'нал дома']);
  assert.deepEqual(filters()[0].chips.find(([l]) => l === 'нал дома'), ['нал дома', 'Assets:Family:Cash:Home']);
});

test('перелив в шкаф — серым «нал Алексея → нал дома», сумма — в валюте перелива (решение 99)', () => {
  const r = opRow({ ref: 'add:h', date: '2026-11-26', where: 'Перелив', what: 'евро в шкаф', kind: 'transfer', cats: [],
    src: 'нал Алексея', rsd: 87700, receipt: false, flag: false,
    legs: [{ name: 'нал Алексея', number: -749, currency: 'EUR' }, { name: 'нал дома', number: 749, currency: 'EUR' }] });
  assert.equal(r.gray, true);
  assert.equal(r.sub, 'нал Алексея → нал дома');
  assert.equal(r.amount, '749 €');
});

test('операции счёта (тап по остатку): под строкой нет этого счёта — он в шапке (решение 48)', () => {
  const op = { ...LIDL, account: 'Assets:Family:Freedom:EUR' };
  assert.equal(opRow(op, { account: 'Assets:Family:Freedom' }).sub, 'супермаркеты, алкоголь');
  assert.equal(opRow(op, { account: 'Assets:Family:Cash:Aleksey' }).sub, 'супермаркеты, алкоголь · Freedom');
});

test('шапка счёта: плитка, имя, остаток в две строки, пришло и ушло за месяц (решение 48)', () => {
  const bal = { name: 'Нал Алексея', lines: [sp('150 000 RSD'), sp('1 000 €')], tile: { bg: '#3f9d5f', glyph: 'cash' } };
  const v = accountView(bal, { flow: { in: 5000, out: 12500.4 }, count: 7 }, '2026-11');
  assert.deepEqual(v, { title: 'Нал Алексея', tile: bal.tile, lines: bal.lines, label: 'остаток сейчас',
    flow: [['пришло', sp('+5 000')], ['ушло', sp('−12 500')]], sub: 'ноябрь · 7 записей' });
  const bare = accountView({ name: 'Walt', lines: [], tile: { text: 'W' } }, { count: 0 }, '2026-10');
  assert.deepEqual([bare.lines, bare.label, bare.flow], [[], '', []]);       // остатка и потока нет — без строк
});

test('время в карточке — из at любого вида: «ЧЧ:ММ» (Walt) и «ГГГГ-ММ-ДД ЧЧ:ММ» (решение 68: было «· ·»)', () => {
  const when = (at) => cardView({ ...LIDL, receipt: null, postings: [], at }).when;
  assert.equal(when('15:35'), '10 ноября, вт · 15:35');
  assert.equal(when('2026-11-10 18:40'), '10 ноября, вт · 18:40');
  assert.equal(when(null), '10 ноября, вт');
});

test('«Ещё в …» — сумма как в списке «Операций» (решение 68): пополнение, начальный остаток, трата', () => {
  const c = cardView({ ...LIDL, receipt: null, postings: [], similar: [
    { ref: 'walt:2', date: '2026-11-06', where: 'Walt', kind: 'income', cats: [], src: 'Walt',
      amount: { number: 1000, currency: 'USDT' }, rsd: 104500, receipt: false, flag: false },
    { ref: 'walt:1', date: '2026-11-02', where: 'Walt', kind: 'transfer', cats: [], src: 'Walt', rsd: 2090.5,
      opening: 'start', receipt: false, flag: false, legs: [{ name: 'Walt', number: 20, currency: 'USDT' }] },
    { ...LIDL, ref: 'sms:0', date: '2026-11-03', rsd: 900 }] });
  assert.deepEqual(c.similar.map((s) => [s.ref, s.label, s.value, s.sub]), [
    ['walt:2', '6 ноября, пт', sp('+1 000 USDT'), sp('≈ 104 500 RSD')],
    ['walt:1', '2 ноября, пн', '20 USDT', sp('≈ 2 091 RSD')],   // начальный остаток — в валюте счёта (решение 73)
    ['sms:0', '3 ноября, вт', '900 RSD', '']]);
});

const CHECK = { ref: 'add:c', date: '2026-11-11', at: '2026-11-11 21:46', where: 'Freedom', what: 'остаток по экрану',
  kind: 'transfer', cats: [], src: 'Freedom', rsd: 9000, receipt: null, flag: false, by: 'Алексей', opening: 'check',
  after: { lines: [{ number: 30.5, currency: 'EUR' }, { number: 0.2, currency: 'USD' }], rsd: 3600.6 },
  legs: [{ name: 'Freedom', number: 0.2, currency: 'USD' }, { name: 'Freedom', number: 30.5, currency: 'EUR' },
    { name: 'Freedom', number: 5000, currency: 'RSD' }],
  postings: [{ account: 'Assets:Family:Freedom:EUR', name: 'Freedom', number: 5000, currency: 'RSD' },
    { account: 'Equity:Opening-Balances', name: 'начальный остаток', number: -5000, currency: 'RSD' },
    { account: 'Assets:Family:Freedom:EUR', name: 'Freedom', number: 30.5, currency: 'EUR' },
    { account: 'Equity:Opening-Balances', name: 'начальный остаток', number: -30.5, currency: 'EUR' }] };

test('сверка остатка в списке — «сверка остатка» и остаток после неё, а не сумма поступлений (решение 68)', () => {
  const r = opRow(CHECK);
  assert.equal(r.gray, true);
  assert.equal(r.sub, 'сверка остатка');
  assert.equal(r.amount, '30,50 €');
  assert.equal(r.amountSub, 'остаток');
});

test('сверка в карточке: крупно — остаток, рядом ≈ RSD, ниже — другие валюты; «Откуда» — «сверка остатка»', () => {
  const c = cardView(CHECK);
  assert.equal(c.row.amount, '30,50 €');
  assert.equal(c.row.amountSub, sp('≈ 3 601 RSD'));
  assert.equal(c.row.note, '0,20 $');
  assert.equal(c.row.sub, 'остаток после сверки');
  assert.deepEqual(c.flow.map((s) => [s.label, s.lines.map((l) => l.name)]), [['Откуда', ['сверка остатка']],
    ['Куда', ['Freedom']]]);
  const rsdOnly = cardView({ ...CHECK, after: { lines: [{ number: 12000, currency: 'RSD' }], rsd: 12000 } });
  assert.deepEqual([rsdOnly.row.amount, rsdOnly.row.amountSub, rsdOnly.row.note], [sp('12 000 RSD'), '', '']);
  const zero = cardView({ ...CHECK, after: { lines: [], rsd: 0 } });
  assert.equal(zero.row.amount, '0 RSD');
});

test('начальный остаток — как был: «→ счёт», сумма по курсу НБС, «Откуда» — «начальный остаток»', () => {
  const c = cardView({ ...CHECK, opening: 'start', after: undefined });
  assert.equal(c.row.sub, '→ Freedom');
  assert.equal(c.row.amount, sp('9 000 RSD'));
  assert.equal(c.flow[0].lines[0].name, 'начальный остаток');
});

test('начальный остаток в одной валюте — в валюте счёта, рядом ≈ RSD по курсу НБС (решение 73)', () => {
  const START = { ref: 'line:s', date: '2025-11-30', where: 'Начальный остаток', what: 'по факту 1 234,50 EUR',
    kind: 'transfer', cats: [], src: 'карта, евро', rsd: 144914.6, receipt: false, flag: false, opening: 'start',
    legs: [{ name: 'карта, евро', number: 1234.5, currency: 'EUR' }] };
  const eur = opRow(START);
  assert.deepEqual([eur.sub, eur.amount, eur.amountSub], ['→ карта, евро', sp('1 234,50 €'), sp('≈ 144 915 RSD')]);
  const card = cardView({ ...START, postings: [] }).row;
  assert.deepEqual([card.amount, card.amountSub], [sp('1 234,50 €'), sp('≈ 144 915 RSD')]);
  // долг (кредит): нога с минусом — «Откуда» кредит, сумма без знака
  const debt = opRow({ ...START, src: 'кредит', rsd: 6500, legs: [{ name: 'кредит', number: -5000, currency: 'RUB' }] });
  assert.deepEqual([debt.sub, debt.amount, debt.amountSub], ['кредит', sp('5 000 ₽'), sp('≈ 6 500 RSD')]);
  // динары — без «≈»; курса нет (rsd 0) — только валюта, без «≈ 0 RSD»
  const rsd = opRow({ ...START, rsd: 700.5, legs: [{ name: 'карта, динары', number: 700.5, currency: 'RSD' }] });
  assert.deepEqual([rsd.amount, rsd.amountSub], ['701 RSD', '']);
  const norate = opRow({ ...START, rsd: 0 });
  assert.deepEqual([norate.amount, norate.amountSub], [sp('1 234,50 €'), '']);
});

test('«по факту N» у начального остатка не повторяет крупную сумму карточки; другое «по факту» — видно (решение 73)', () => {
  const START = { ref: 'line:s', date: '2025-11-30', where: 'Начальный остаток', what: 'по факту 1 234,50 EUR',
    kind: 'transfer', cats: [], src: 'карта, евро', rsd: 144914.6, receipt: false, flag: false, opening: 'start',
    legs: [{ name: 'карта, евро', number: 1234.5, currency: 'EUR' }], postings: [] };
  assert.equal(cardView(START).what, '');
  const debt = { ...START, what: 'по факту 5 000 RUB', legs: [{ name: 'кредит', number: -5000, currency: 'RUB' }] };
  assert.equal(cardView(debt).what, '');                                   // долг: крупно без знака — тоже повтор
  assert.equal(cardView({ ...START, what: 'по факту 2 000 EUR' }).what, 'по факту 2 000 EUR');   // сумма другая
  assert.equal(cardView({ ...START, what: 'по факту 1 234,50 USD' }).what, 'по факту 1 234,50 USD');   // валюта другая
  // сверка нала (решение 72): крупно — найденное, «по факту» — весь нал после сверки, не повтор
  const pad = { ...START, kind: 'other', opening: 'check', what: 'по факту 6 160 RSD', legs: undefined, rsd: 1398000 };
  assert.equal(cardView(pad).what, 'по факту 6 160 RSD');
});

test('сверка нала (нет экрана банка, сервер без after) — «сверка остатка» и найденное по курсу (решение 68)', () => {
  const found = { ...CHECK, after: undefined };
  assert.deepEqual([opRow(found).sub, opRow(found).amount], ['сверка остатка', sp('9 000 RSD')]);
  const c = cardView(found);
  assert.deepEqual([c.row.sub, c.row.amount, c.flow[0].lines[0].name], ['сверка остатка', sp('9 000 RSD'), 'сверка остатка']);
});

test('источник Walt (решение 70): «из кошелька Walt», а не «из выписки банка»; в фильтре — свой чип', () => {
  const by = (c) => cardView({ ...LIDL, receipt: null, postings: [], ...c }).by;
  assert.equal(by({ by: undefined, source: 'walt', ref: 'walt:7' }), 'из кошелька Walt');
  assert.equal(by({ by: undefined, source: 'bank' }), 'из выписки банка');
  assert.equal(by({ by: 'Ангелина', source: 'words' }), 'записала Ангелина');
  assert.deepEqual(filters()[2].chips.slice(5, 7), [['выписка Райффайзена РФ', 'raif'], ['кошелёк Walt', 'walt']]);
});

test('SMS банка и расчёт Капусты (решение 71): не «из выписки банка»; у SMS с чеком — тоже «из SMS банка»', () => {
  const by = (c) => cardView({ ...LIDL, receipt: null, postings: [], ...c }).by;
  assert.equal(by({ by: undefined, source: 'sms', origin: 'sms', ref: 'sms:7' }), 'из SMS банка');
  assert.equal(by({ by: undefined, source: 'receipt', origin: 'sms', ref: 'sms:8' }), 'из SMS банка');
  assert.equal(by({ by: undefined, source: 'calc', origin: 'calc', ref: 'gap:RSD:2026-01-05' }), 'посчитала Капуста');
  assert.equal(by({ by: undefined, source: 'receipt', origin: 'bank' }), 'из выписки банка');
  assert.equal(by({ by: undefined, source: 'sms' }), 'из SMS банка');          // прежний сервер — без origin
  assert.equal(by({ by: 'Алексей', source: 'receipt', origin: 'sms' }), 'записал Алексей');
  assert.deepEqual(filters()[2].chips, [['все', ''], ['чек', 'receipt'], ['словами', 'words'], ['из банка', 'bank'],
    ['SMS банка', 'sms'], ['выписка Райффайзена РФ', 'raif'], ['кошелёк Walt', 'walt'], ['расчёт Капусты', 'calc']]);
});

// правка 3 (ui-ux-pro-max, 13.11.2026): у простой траты категория и кошелёк были по три раза — под суммой, в
// «Категория» и в «Откуда и куда». Простая — одна сторона «откуда», одна «куда», одна сумма
const SIMPLE = [{ name: 'Райффайзен Ангелины', account: 'Assets:Family:Raiffeisen:RSD', number: -158, currency: 'RSD' },
  { name: 'хозяйство', account: 'Expenses:Family:Household', number: 158, currency: 'RSD' }];

test('правка 3: простая трата — без «Откуда и куда», кошелёк и автор — строками под категорией', () => {
  const c = cardView({ ...LIDL, cats: ['хозяйство'], src: 'Райффайзен Ангелины', receipt: null, by: 'Ангелина', postings: SIMPLE });
  assert.equal(c.simple, true);
  assert.deepEqual([c.wallet.name, c.wallet.tile.text], ['Райффайзен Ангелины', 'R']);
  assert.deepEqual(c.who, { label: 'Записала', value: 'Ангелина' });
  assert.deepEqual(cardView({ ...LIDL, receipt: null, postings: SIMPLE }).who, { label: 'Записал', value: 'Алексей' });
  assert.deepEqual(cardView({ ...LIDL, by: null, receipt: null, postings: SIMPLE }).who, { label: 'Запись', value: 'из выписки банка' });
  assert.deepEqual(cardView({ ...LIDL, by: null, source: 'walt', receipt: null, postings: SIMPLE }).who,
    { label: 'Запись', value: 'из кошелька Walt' });
});

test('правка 3: доли, другая валюта, перевод — «Откуда и куда» остаётся, кошелька строкой нет', () => {
  const split = flowOf([{ name: 'Freedom', number: -1500, currency: 'RSD' }, { name: 'супермаркеты', number: 1100, currency: 'RSD' },
    { name: 'алкоголь', number: 400, currency: 'RSD' }]);
  const euro = flowOf([{ name: 'Freedom', number: -10, currency: 'EUR' }, { name: 'продукты', number: 1170, currency: 'RSD' }]);
  const move = cardView({ ...LIDL, kind: 'transfer', receipt: null, postings: SIMPLE,
    legs: [{ name: 'Райффайзен Ангелины', number: -158 }, { name: 'нал Ангелины', number: 158 }] });
  for (const c of [split, euro, move]) assert.deepEqual([c.simple, c.wallet], [false, null]);
});

// правка 4 (ui-ux-pro-max, 13.11.2026): цвет категории — и в строке «Операций» (спека: «цвет закреплён за категорией
// на всех экранах»); плитка — тон цвета категории и её значок, у переводов — серая со стрелками
test('правка 4: у траты — плитка цвета категории самой большой доли (key) и её значок', () => {
  assert.deepEqual(opRow({ ...LIDL, key: 'Expenses:Family:Food' }).tile, { color: colorOf('Expenses:Family:Food'), glyph: 'Food' });
  assert.deepEqual(opRow({ ...LIDL, key: 'Expenses:Angelina:PR' }).tile.glyph, 'scissors');
  assert.deepEqual(opRow(LIDL).tile, { color: OTHER, glyph: 'dots' });          // прежний сервер без key
});

test('правка 4: у перевода и обмена — серая плитка со стрелками, у дохода — зелёная', () => {
  const give = { ...LIDL, kind: 'transfer', cats: [], key: null,
    legs: [{ name: 'нал Алексея', number: -5000 }, { name: 'нал Ангелины', number: 5000 }] };
  assert.deepEqual(opRow(give).tile, { color: OTHER, glyph: 'transfer' });
  assert.equal(opRow({ ...LIDL, kind: 'income', cats: [], key: null }).tile.glyph, 'income');
});

test('правка 4: у каждой категории fin — свой значок; подкатегория — значок категории; незнакомая — точки', () => {
  const known = ['Food', 'Delivery', 'Outings', 'Restaurants', 'Transport', 'Car', 'Travel', 'Health', 'Pharmacy', 'Beauty',
    'Clothes', 'Home', 'Electronics', 'Household', 'Pets', 'Sport', 'Supplements', 'Entertainment', 'Education',
    'Subscriptions', 'Phone', 'Utilities', 'Rent', 'Bank', 'FX', 'Gifts', 'Taxes', 'CashSpent'];
  for (const k of known) assert.notEqual(glyphOf(`Expenses:Family:${k}`), 'dots', k);
  assert.equal(glyphOf('Expenses:Family:Transport:Taxi'), glyphOf('Expenses:Family:Transport'));
  assert.equal(glyphOf('Expenses:Family:Нечто'), 'dots');
});

test('R-25: шапка счёта из прошлого месяца — «остаток на 31 октября», «сейчас» — только у текущего месяца', async () => {
  const { balanceRow, view } = await import('../js/health.js');
  const base = { zone: { status: 'ok', word: 'в норме' }, norm: 100, spent: 10, left: 90, plan_today: 5, per_day: 3,
    regular: 0, oneoff: 0, limits: [], curve: [], empty: [], fresh: { last: '2026-11-25 22:31', now: '2026-11-26T10:00' } };
  const pr = (rsd) => [{ account: 'Assets:PR:ALTA', name: 'ПР · ALTA', group: 'business', amounts: { RSD: rsd } }];
  const oct = view({ ...base, month: '2026-10', date: '2026-10-31', day: 31, days: 31, closed: true, balances: pr(314823) });
  const nov = view({ ...base, month: '2026-11', date: '2026-11-26', day: 26, days: 30, closed: false, balances: pr(1000) });
  const head = (v) => accountView(balanceRow(v, 'Assets:PR:ALTA'), { count: 3 }, v === oct ? '2026-10' : '2026-11');
  assert.deepEqual([head(oct).label, head(oct).lines], ['остаток на 31 октября', [sp('314 823 RSD')]]);
  assert.equal(head(nov).label, 'остаток сейчас');
  assert.equal(balanceRow(nov, 'Assets:Family:Walt'), null);              // счёта нет в остатках месяца — шапка без остатка
});

// R-30 (ревью 26.11, решение 98, ответ 8): дубли SMS дня и «Без SMS», который их гасит, fin шлёт одной строкой с
// `correction` — она серая, как служебная; категории нет (нетто 0), сумма — 0 RSD
test('R-30: «Поправка дубля SMS» — одна серая строка: откуда и 0 RSD, без категории', () => {
  const fix = { ref: 'sms:d1', date: '2026-10-30', where: 'Поправка дубля SMS', what: 'та же SMS пришла дважды', kind: 'spend',
    cats: [], src: 'карта ALTA, динары', key: null, amount: { number: 0, currency: 'RSD' }, rsd: 0, receipt: false,
    flag: false, by: null, correction: true };
  const r = opRow(fix);
  assert.deepEqual([r.where, r.sub, r.amount, r.gray], ['Поправка дубля SMS', 'карта ALTA, динары', '0 RSD', true]);
  assert.equal(opRow({ ...fix, correction: undefined }).gray, false, 'обычная трата — не серая');
});

// R-31 п. 3 (стенд S5): строка «прочие продукты» открывала все операции «Продуктов» (38 707 из 37 записей при строке
// 2 240): страница не слала `exact` — fin знает его с этапа «Категорий» (спека: «сумма операций = строка «Категорий»»)
test('R-31: операции «прочих продуктов» — только сами продукты: в запросе exact=1', () => {
  assert.equal(txPath({ from: '2026-11-01', to: '2026-11-26', cat: 'Expenses:Family:Food', exact: true }),
    '/api/tx?from=2026-11-01&to=2026-11-26&cat=Expenses%3AFamily%3AFood&exact=1');
  assert.doesNotMatch(txPath({ from: '2026-11-01', to: '2026-11-26', cat: 'Expenses:Family:Food:Supermarket', exact: false }), /exact/);
});
