// Правки ui-ux-pro-max (13.11.2026): что видно в строках и графиках после правок 1–7. Поддельный DOM — fakedom.js.
// Числа в тестах придуманы.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { all, one, seen } from './fakedom.js';
import { limitRow } from '../js/limitrow.js';
import { barsChart, catRow, catsScreen, stripChart } from '../js/catscreen.js';
import { barsView } from '../js/cats.js';
import { cardScreen, newOps, opLine, opsScreen } from '../js/screens.js';
import { opRow } from '../js/ops.js';
import { planCard } from '../js/more.js';
import { readFileSync } from 'node:fs';

const OVER = { name: 'транспорт', spent: '24 900', limit: '5 800', over: 'сверх 19 100', fill: 5800 / 24900, limitAt: 5800 / 24900,
  color: 'var(--muted)', state: 'сверх лимита, покрыто резервом', hint: 'покрыто резервом', covered: true };
const UNDER = { name: 'путешествия', spent: '15 400', limit: '17 600', over: '', fill: 0.875, limitAt: null,
  color: 'var(--bar-used)', state: 'выше плана' };

test('правка 1: строка сверх лимита — сплошная часть до метки лимита, дальше штриховка того же цвета; черты плана нет', () => {
  const row = limitRow(OVER, { plan: 0.43, open() {} });
  assert.equal(one(row, 'fill').style.width, '23.3%');
  // редизайн U1: до метки — «лимит израсходован» нейтральным цветом, тревога — только штриховка за меткой
  assert.equal(one(row, 'fill').style.background, 'var(--bar-used)');
  assert.equal(one(row, 'over').style.left, '23.3%');
  assert.equal(one(row, 'over').style.color, 'var(--muted)');
  assert.equal(one(row, 'limit-mark').style.left, '23.3%');
  assert.equal(one(row, 'plan-mark'), null);
});

test('правка 1: строка в лимите — как было: полоска до доли, черта плана, без штриховки и метки', () => {
  const row = limitRow(UNDER, { plan: 0.43, open() {} });
  assert.equal(one(row, 'fill').style.width, '87.5%');
  assert.equal(one(row, 'plan-mark').style.left, '43.0%');
  assert.equal(one(row, 'over'), null);
  assert.equal(one(row, 'limit-mark'), null);
});

const STRIP = { total: '10 000', aria: 'Траты: продукты 3 000, прочее 7 000', cmp: null,
  strip: [{ name: 'продукты', pct: '30 %', share: 0.3, color: '#2481cc' }, { name: 'ещё 4 категории', more: true, pct: '70 %', share: 0.7, color: '#a1a1a6' }] };

test('правка 2: полоса долей — доли по ширине и цвету, подписи «имя процент» под ней; диктору — одна фраза', () => {
  const el = stripChart(STRIP);
  assert.deepEqual(all(el, 'strip-part').map((s) => [s.style.width, s.style.background]), [['30.0%', '#2481cc'], ['70.0%', '#a1a1a6']]);
  assert.deepEqual(all(el, 'legend-item').map(seen), ['Продукты 30 %', 'ещё 4 категории · 70 %']);
  assert.equal(one(el, 'strip').getAttribute('aria-label'), STRIP.aria);
  assert.equal(all(el, '<svg').length, 0);                              // кольца нет
});

test('правка 2: строка категории со своим лимитом — полоска лимита и «из N»; с лимитом группы — подпись', () => {
  const own = catRow({ rowClass: 'cat-row', cmpHead: 'к 1–11.10' }, { key: 'k', name: 'транспорт', sum: '6 000', share: '60 %',
    delta: '↑ 1', deltaTone: '', deltaSay: 'больше на 1', color: '#827717', limit: 'лимит 2 000', of: 'из 2 000',
    bar: { fill: 1 / 3, limitAt: 1 / 3, color: '#827717' } }, () => {});
  assert.equal(one(own, 'limit-mark').style.left, '33.3%');
  assert.ok(seen(own).includes('из 2 000'));
  assert.ok(!seen(own).includes('лимит 2 000'));
  assert.match(own.getAttribute('aria-label'), /Транспорт, лимит 2 000: 6 000 RSD/);
  assert.match(own.getAttribute('aria-label'), /к 1–11\.10 больше на 1/, 'диктор слышит слова, не стрелку');
  const group = catRow({ rowClass: 'cat-row', cmpHead: '' }, { key: 'r', name: 'рестораны', sum: '1 500', share: '15 %',
    delta: '', color: '#e05a8a', limit: 'в лимите «еда вне дома»', of: '', bar: null }, () => {});
  assert.equal(one(group, 'bar'), null);
  assert.ok(seen(group).includes('в лимите «еда вне дома»'));
});

const NAV = { queued: () => [], focus() {}, render() {}, push() {}, unqueue() {} };
const DM = { ref: 'add:1', date: '2026-11-12', at: '2026-11-12 13:33', where: 'dm', what: 'чек', kind: 'spend', cats: ['хозяйство'],
  src: 'Райффайзен Ангелины', amount: { number: 172, currency: 'RSD' }, rsd: 172, receipt: true, flag: false, by: 'Ангелина',
  account: 'Expenses:Family:Household', change: { accounts: ['Expenses:Family:Household'], choices: [{ account: 'Expenses:Family:Household', name: 'хозяйство' }] },
  postings: [{ name: 'Райффайзен Ангелины', account: 'Assets:Family:Raiffeisen:RSD', number: -172, currency: 'RSD' },
    { name: 'хозяйство', account: 'Expenses:Family:Household', number: 172, currency: 'RSD' }],
  receipt: { shop: 'DM', total: 172, url: null, items: [{ name: 'Profissimo papir', kind: null, qty: 1, unit: 'шт', price: 109,
    total: 109, cat: 'хозяйство' }] } };

test('правка 3: карточка простой траты — под суммой только дата; категория, кошелёк, автор — по одному разу', () => {
  const el = cardScreen({ kind: 'card', ref: 'add:1', data: DM }, NAV);
  const text = seen(el);
  assert.equal(text.split('хозяйство').length - 1, 2);           // строка «Категория» и позиция чека
  assert.equal(text.split('Райффайзен Ангелины').length - 1, 1);  // строка «Кошелёк»
  assert.ok(!text.includes('Откуда и куда'));
  assert.ok(!text.includes('записала Ангелина'));
  assert.deepEqual(all(el, 'kv-key').map(seen), ['Категория', 'Кошелёк', 'Записала']);
  assert.ok(text.includes('12 ноября, чт · 13:33'));
});

test('правка 3: позиция чека — с шевроном, без подсказки «тап — …» в шапке чека', () => {
  const el = cardScreen({ kind: 'card', ref: 'add:1', data: DM }, NAV);
  assert.ok(!seen(el).includes('тап —'));
  const item = all(el, 'op').find((b) => b.getAttribute('data-focus') === 'item:0');
  assert.ok(all(item, '<svg').length === 1, 'шеврон у позиции');
});

const TAXI = { ref: 'add:t', date: '2026-11-12', where: 'Такси', kind: 'spend', cats: ['такси'], src: 'нал Алексея',
  amount: { number: 320, currency: 'RSD' }, rsd: 320, receipt: false, flag: false, key: 'Expenses:Family:Transport' };

test('правка 4: строка операции — плитка категории слева: тон цвета и значок; для диктора — украшение', () => {
  const row = opLine(opRow(TAXI), NAV);
  const t = one(row, 'cat-tile');
  assert.equal(row.kids[0], t, 'плитка — первой в строке');
  assert.equal(t.getAttribute('aria-hidden'), 'true');
  assert.match(t.style.background, /#827717/);
  assert.equal(all(t, '<svg').length, 1);
});

const PLAN = { title: 'Деньги на ноябрь', verdict: { word: 'хватает', text: 'Переводить с ПР не нужно', value: 'сверху 5 000 RSD', tone: 'good' },
  have: { label: 'Наличные и карты на 1 ноября', value: '≈ 1 680 000', sub: '1 600 000 RSD + 680 € по курсу НБС' },
  need: { label: 'Нужно на месяц', value: '420 000' }, fill: 0.25, ratio: 'нужно — 25 % того, что есть',
  parts: ['траты в лимитах (норма) 240 000', 'жильё 180 000'], salary: '' };

test('правка 5: карточка «Деньги на …» — сначала вывод, потом «есть / нужно», разбивка — под «Из чего суммы»', () => {
  const el = planCard(PLAN);
  const text = seen(el);
  assert.ok(text.indexOf('Переводить с ПР не нужно') < text.indexOf('Наличные и карты на 1 ноября'), 'вывод выше чисел');
  assert.ok(seen(one(el, 'pill')).includes('хватает'));
  assert.equal(all(one(el, 'pill'), '<svg').length, 1, 'у плашки — значок, не только цвет');
  const more = one(el, '<details');
  assert.equal(seen(one(more, '<summary')), 'Из чего суммы');
  assert.equal(all(one(more, '<summary'), '<svg').length, 1, 'значок раскрытия');
  assert.ok(seen(more).includes('жильё 180 000') && seen(more).includes('по курсу НБС'));
  assert.equal(one(el, 'fill').style.width, '25.0%');
});

test('правка 6: «По месяцам» — текущий месяц контуром и «по 13.11», у черты — «норма 210», сноски «светлее» нет', () => {
  const v = barsView({ scope: 'scale', points: [{ from: '2026-10-01', to: '2026-10-31', rsd: 250000, partial: false, norm: 200000 },
    { from: '2026-11-01', to: '2026-11-30', rsd: 40000, partial: true, norm: 210000 }] }, '2026-11-13');
  const el = barsChart(v);
  const svg = one(el, '<svg');
  assert.ok(svg.getAttribute('class').includes('bars'));
  const now = all(svg, 'bar-col').find((r) => r.getAttribute('class').includes('partial'));
  assert.equal(now.getAttribute('fill'), null, 'R2: штриховка значит «сверх» — месяц, что идёт, контуром (style.css)');
  assert.equal(all(svg, '<pattern').length, 0);
  const words = all(svg, '<text').map(seen);
  assert.ok(words.includes('по 13.11') && words.includes('норма') && words.includes('210'), words.join('|'));
  assert.ok(!seen(el).includes('светлее'));
});

// стенд S2 (R-27): подпись общего лимита с числами «в лимите «транспорт»: 26 273 из 5 876» в колонке имени при 320 px
// резала имя до «тра…» и шла столбиком по слову. Подпись — своей строкой под строкой категории, на всю ширину
test('R-27: подпись общего лимита — строкой под категорией на всю ширину, имя — в одну строку', () => {
  const row = catRow({ rowClass: 'cat-row', cmpHead: 'к 1–26.10' }, { key: 'h', name: 'здоровье', sum: '12 351', share: '3 %',
    delta: '↑ 3 851', deltaTone: '', deltaSay: 'больше на 3 851', color: '#43a047', limit: 'в лимите «здоровье»', limitOver: 'сверх 17 041', of: '', bar: null }, () => {});
  const sub = one(row, 'cat-sub');
  assert.ok(sub && row.kids.includes(sub), 'подстрока — своя ячейка строки');
  assert.equal(seen(one(sub, 'cat-of')), 'в лимите «здоровье»');
  assert.equal(seen(one(sub, 'cat-end')), 'сверх 17 041');
  assert.equal(one(sub, 'term').getAttribute('data-help'), 'in-limits');
  assert.ok(one(sub, 'over-word'), '«сверх N» — своим словом, в цвете предупреждения');
  assert.doesNotMatch(seen(one(row, 'cat-name')), /в лимите/);
  const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  assert.match(css, /\.cat-row > \.cat-sub \{[^}]*grid-column: 1 \/ -1;[^}]*text-align: left;/);
});

// повтор ревью p46a, находка 1: при 320 px от имени категории — 2–3 буквы («жи…»). Узкий экран ставит долю и «к …»
// строкой под именем (style.css) — у строки и у шапки это свои ячейки
test('находка 1: доля и «к …» — свои ячейки строки и шапки «Категорий»: узкий экран ставит их строкой под именем', () => {
  const row = catRow({ rowClass: 'cat-row', cmpHead: 'к 1–26.10' }, { key: 'f', name: 'жильё', sum: '76 460', share: '21 %',
    delta: '↑ 86', deltaTone: '', deltaSay: 'больше на 86', color: '#8d6e63', limit: '', of: '', bar: null }, () => {});
  assert.equal(seen(one(row, 'cat-share')), '21 %');
  assert.equal(one(row, 'cat-delta').kids[0].kids[0], '↑ ', 'стрелка — для глаз (aria-hidden), число слышно');
  assert.equal(seen(one(row, 'cat-delta')), '86');
  assert.doesNotMatch(one(row, 'cat-delta').getAttribute('class'), /\b(warn|good|bad)\b/, 'сравнение — нейтральным цветом');
  const entry = { kind: 'cats', period: { kind: 'month', from: '2026-11-01', to: '2026-11-30' }, cat: null, title: '',
    scope: 'all', bars: null, data: { from: '2026-11-01', to: '2026-11-30', end: '2026-11-26', scope: 'all', cat: null,
      total: 10000, prev: { from: '2026-10-01', to: '2026-10-26', total: 9000 },
      cats: [{ key: 'Expenses:Family:Rent', name: 'жильё', rsd: 10000, share: 1, limit: null, prev: 9000 }] } };
  const head = one(catsScreen(entry, { today: () => '2026-11-26', focus() {}, render() {}, push() {} }), 'cat-head');
  assert.equal(one(head, 'cat-share'), null, 'R2: доля — под именем в строке, колонки «доля» нет');
  assert.equal(seen(one(head, 'cat-delta')), 'к 1–26.10');
});

test('U3: итог «Категорий» — вывод словами («на N меньше, чем …»), без цветного числа; «чем …» — слово со справкой «compare»', () => {
  const el = stripChart({ ...STRIP, cmp: { text: 'на 335 670 меньше, чем 1–28 октября', lead: 'на 335 670 меньше,', than: 'чем 1–28 октября', sub: 'было 722 101' } });
  assert.equal(seen(one(el, 'cmp')), 'на 335 670 меньше, чем 1–28 октябрябыло 722 101');
  assert.equal(one(el, 'cmp').getAttribute('class'), 'cmp');
  assert.equal(one(el, 'cmp-value'), null);
  assert.equal(one(one(el, 'cmp'), 'term').getAttribute('data-help'), 'compare');
});

test('этап V: шапка колонки «к 1–28.10» — подпись, не ссылка (справка «compare» — у вывода над полосой); месяцы — легенда штриховки словами', () => {
  const entry = { kind: 'cats', period: { kind: 'month', from: '2026-11-01', to: '2026-11-30' }, cat: null, title: '',
    scope: 'all', bars: null, data: { from: '2026-11-01', to: '2026-11-30', end: '2026-11-26', scope: 'all', cat: null,
      total: 10000, prev: { from: '2026-10-01', to: '2026-10-26', total: 9000 },
      cats: [{ key: 'Expenses:Family:Rent', name: 'жильё', rsd: 10000, share: 1, limit: null, prev: 9000 }] } };
  const screen = catsScreen(entry, { ...NAV, today: () => '2026-11-26' });
  const head = one(screen, 'cat-head');
  assert.equal(one(head, 'term'), null);
  assert.equal(seen(one(head, 'cat-delta')), 'к 1–26.10');
  const chart = barsChart({ bars: [], norm: null, note: 'все траты, тыс. RSD', aria: '', legend: 'Контур — месяц ещё идёт, данные по 26.11.' });
  assert.equal(seen(one(chart, 'chart-legend')), 'Контур — месяц ещё идёт, данные по 26.11.');
});

// ——— этап V: одна полоса и одна справка на экране «Категорий» ———

const catsEntry = (data, cat = null) => ({ kind: 'cats', period: { kind: 'month', from: '2026-11-01', to: '2026-11-30' }, cat,
  title: cat ? 'транспорт' : '', scope: 'all', bars: null, data: { from: '2026-11-01', to: '2026-11-30', end: '2026-11-26',
    scope: 'all', cat, total: 10000, prev: { from: '2026-10-01', to: '2026-10-26', total: 9000 }, ...data } });

test('этап V: «в лимите» — термином только в первой строке; дальше — обычным текстом', () => {
  const group = (key, name, limit) => ({ key, name, rsd: 3000, share: 0.3, prev: 2000,
    limit: { name: limit, own: false, limit: 5000, spent: 6000 } });
  const screen = catsScreen(catsEntry({ cats: [group('Expenses:Family:Restaurants', 'рестораны', 'еда вне дома'),
    group('Expenses:Family:Delivery', 'доставка', 'еда вне дома'), group('Expenses:Family:Pharmacy', 'аптека', 'здоровье')] }),
  { ...NAV, today: () => '2026-11-26' });
  const ofs = all(screen, 'cat-sub');
  assert.equal(ofs.length, 3);
  assert.deepEqual(ofs.map((o) => all(o, 'term').length), [1, 0, 0]);
  assert.deepEqual(ofs.map((o) => seen(o).replace(/\s+/g, ' ')), ['в лимите «еда вне дома»сверх 1 000',
    'в лимите «еда вне дома»сверх 1 000', 'в лимите «здоровье»сверх 1 000']);
});

test('этап V: экран категории со своим лимитом сверх — число без красного, «сверх N» словом, полоса с меткой и штриховкой', () => {
  const screen = catsScreen(catsEntry({ name: 'транспорт', total: 6000, limit: { name: 'транспорт', own: true, limit: 2000, spent: 6000 },
    cats: [{ key: 'Expenses:Family:Transport:Taxi', name: 'такси', rsd: 6000, share: 1, prev: 1000, exact: true }], top: [] },
  'Expenses:Family:Transport'), { ...NAV, today: () => '2026-11-26' });
  const head = all(screen, 'card')[0];
  assert.deepEqual(one(head, 'big-num').classes, ['big-num']);
  // T1: экран лимита начинается выводом — «Сверх 4 000.» словом предупреждения
  assert.equal(seen(one(head, 'over-word')).replace(/\s+/g, ' '), 'Сверх 4 000');
  assert.ok(head.classes.includes('limit-head'));
  assert.equal(one(head, 'limit-mark').style.left, '33.3%');
  assert.equal(one(head, 'over').style.color, 'var(--over)');
  assert.equal(one(head, 'fill').style.background, 'var(--bar-used)');
});

// этап V, стенд (320 px, тёмная): шапка операций резерва — подпись «перерасход «красота», «транспорт», … · резерв покрыл
// N» одной строкой без переноса раздувала страницу до 806 px. Подпись у крупного числа — переносом по словам (big-of)
test('этап V: подпись у крупного числа в шапке операций — переносом (резерв: страница была 806 px при 320)', () => {
  const entry = newOps('2026-11', { title: 'Резерв', params: { limit: 'резерв' }, reserve: true });
  entry.pages = [{ total: 62886, count: 3, days: [] }];
  const nav = { ...NAV, today: () => '2026-11-28', limitOf: () => 62886, health: null, budget: () => null,
    noteOf: () => 'перерасход «красота», «транспорт», «питомцы», «здоровье», «дом и хозяйство» · резерв покрыл 43 324',
    accounts: () => [], marksHidden: () => true, recent: null };
  const note = one(all(opsScreen(entry, nav), 'card')[0], 'big').kids[1];
  assert.ok(note.classes.includes('big-of'), note.getAttribute('class'));
  assert.match(seen(note), /^перерасход «красота»/);
});

// P5 (повтор ревью, согласованность): у строки категории одна подстрока — слева полоса своего лимита или «в лимите «…»»,
// справа «из N» или «сверх N» тем же словом и чернилами; без лимита подстроки нет
test('P5: подстрока строки категории — одна для всех видов лимита, «сверх N» всегда справа и в одних чернилах', () => {
  const row = (extra) => catRow({ rowClass: 'cat-row', cmpHead: '' }, { key: 'k', name: 'х', sum: '1', share: '1 %', delta: '',
    color: '#000', limit: '', limitOver: '', of: '', bar: null, ...extra }, () => {});
  const bar = { fill: 0.5, limitAt: null, color: 'var(--bar-used)' };
  const kinds = {
    none: row({}),
    ownIn: row({ limit: 'лимит 2 000', of: 'из 2 000', bar }),
    ownOver: row({ limit: 'лимит 2 000', of: 'сверх 4 000', bar: { ...bar, limitAt: 0.3 } }),
    sharedIn: row({ limit: 'в лимите «здоровье»' }),
    sharedOver: row({ limit: 'в лимите «здоровье»', limitOver: 'сверх 17 041' }),
  };
  assert.equal(one(kinds.none, 'cat-sub'), null);
  for (const k of ['ownIn', 'ownOver', 'sharedIn', 'sharedOver']) {
    assert.equal(all(kinds[k], 'cat-sub').length, 1, k);
    assert.equal(kinds[k].kids.at(-1), one(kinds[k], 'cat-sub'), `${k}: подстрока — последняя ячейка`);
  }
  const end = (k) => one(kinds[k], 'cat-end');
  assert.equal(seen(end('ownIn')), 'из 2 000');
  assert.ok(!end('ownIn').classes.includes('over-word'));
  assert.equal(end('sharedIn'), null);
  for (const k of ['ownOver', 'sharedOver']) {
    assert.match(seen(end(k)), /^сверх /, k);
    assert.ok(end(k).classes.includes('over-word'), k);
  }
  assert.ok(one(kinds.ownIn, 'bar') && !one(kinds.ownIn, 'cat-of'));
  assert.ok(one(kinds.sharedIn, 'cat-of') && !one(kinds.sharedIn, 'bar'));
});

// P5 (повтор ревью, согласованность): при 320 px «к …» у строк — под именем; шапка не держит свою колонку справа
test('P5: узкое окно — шапка «к …» не уходит в колонку справа, как стрелка у строк', () => {
  const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /\.cat-row\.cat-head > \.cat-delta \{ grid-row: 1; grid-column: 4/);
  assert.match(css, /max-width: 389px\) \{[^@]*\.cat-row > \.cat-delta \{ grid-row: 2; grid-column: 1 \/ -1;/);
});
