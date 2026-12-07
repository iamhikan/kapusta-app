// Правки ui-ux-pro-max (13.11.2026): что видно в строках и графиках после правок 1–7. Поддельный DOM — fakedom.js.
// Числа в тестах придуманы.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { all, one, seen } from './fakedom.js';
import { limitRow } from '../js/limitrow.js';
import { barsChart, catRow, catsScreen, stripChart } from '../js/catscreen.js';
import { barsView } from '../js/cats.js';
import { newOps, opLine, opsScreen } from '../js/screens.js';
import { cardScreen } from '../js/card.js';
import { opRow } from '../js/ops.js';
import { moreScreen } from '../js/more.js';
import { readFileSync } from 'node:fs';

const OVER = { name: 'транспорт', spent: '24 900', limit: '5 800', over: 'сверх 19 100', fill: 5800 / 24900, limitAt: 5800 / 24900,
  color: 'var(--bar-orange)', state: 'сверх лимита, покрыто резервом', hint: 'покрыто резервом', covered: true };
const UNDER = { name: 'путешествия', spent: '15 400', limit: '17 600', over: '', fill: 0.875, limitAt: null,
  color: 'var(--bar-used)', state: 'выше плана' };

test('правка 1: строка сверх лимита — сплошная часть до метки лимита, дальше штриховка того же цвета; черты плана нет', () => {
  const row = limitRow(OVER, { plan: 0.43, open() {} });
  assert.equal(one(row, 'fill').style.width, '23.3%');
  // палитра p50a (29.11): сплошная часть и штриховка — одного цвета состояния (покрыто резервом — оранжевый)
  assert.equal(one(row, 'fill').style.background, 'var(--bar-orange)');
  assert.equal(one(row, 'over').style.left, '23.3%');
  assert.equal(one(row, 'over').style.color, 'var(--bar-orange)');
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
  const own = catRow({ rowClass: 'cat-row', cmpHead: 'к прошлому', cmpFull: 'к 1–11 октября' }, { key: 'k', name: 'транспорт', sum: '6 000', share: '60 %',
    delta: '↑ 1', deltaTone: '', deltaSay: 'больше на 1', color: '#827717', limit: 'лимит 2 000', of: 'из 2 000',
    bar: { fill: 1 / 3, limitAt: 1 / 3, color: '#827717' } }, () => {});
  assert.equal(one(own, 'limit-mark').style.left, '33.3%');
  assert.ok(seen(own).includes('из 2 000'));
  assert.ok(!seen(own).includes('лимит 2 000'));
  assert.match(own.getAttribute('aria-label'), /Транспорт, лимит 2 000: 6 000 RSD/);
  assert.match(own.getAttribute('aria-label'), /к 1–11 октября больше на 1/, 'диктор слышит слова, не стрелку');
  const group = catRow({ rowClass: 'cat-row', cmpHead: '' }, { key: 'r', name: 'рестораны', sum: '1 500', share: '15 %',
    delta: '', color: '#e05a8a', limit: 'лимит «еда вне дома»', limitLabel: 'лимит «еда вне дома»', of: 'из 5 000',
    bar: { fill: 0.4, limitAt: null, color: 'var(--bar-used)' } }, () => {});
  assert.ok(one(group, 'bar'), 'P6: у общего лимита тоже полоса');
  assert.ok(seen(group).includes('лимит «еда вне дома»') && seen(group).includes('из 5 000'));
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
  assert.deepEqual(all(el, 'kv-key').map(seen), ['Категория', 'Откуда', 'Записала']);
  assert.ok(text.includes('12 ноября, чт · 13:33'));
});

test('правка 3→Z5: позиция чека — чип категории и «цена», без шеврона и без подсказки «тап — …» в шапке чека', () => {
  const el = cardScreen({ kind: 'card', ref: 'add:1', data: DM }, NAV);
  assert.ok(!seen(el).includes('тап —'));
  const item = all(el, '<button').find((b) => b.getAttribute('data-focus') === 'item:0');
  assert.equal(all(item, '<svg').length, 0, 'шеврона у позиции нет');
  assert.ok(item.classes.includes('item-cat'), 'категория — чип');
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

// «Деньги на …» — раскрытие в «Бюджете» (карточки planCard на странице нет с редизайна: проверяем то, что рисуется)
const PLAN_DATA = { month: '2026-11', income: { rsd: 500000, set: '4 300 €' }, groups: [], savings: null, norm: 240000, free: 0,
  limits: { rsd: 240000, eur: 2050, rows: [] },
  plan: { have_rsd: 1680000, have: { RSD: 1600000, EUR: 680 }, need: 420000,
    parts: [{ name: 'траты в лимитах (норма)', rsd: 240000 }, { name: 'жильё', rsd: 180000 }], transfer: 5000, spare: 0,
    transfer_eur: null, salary: 0 } };

test('правка 5: «Деньги на …» — сначала вывод, потом «есть / нужно», разбивка — под «Из чего суммы»', () => {
  const tree = moreScreen({ kind: 'budget', month: '2026-11', data: PLAN_DATA, open: { plan: true } }, { today: () => '2026-11-29', health: () => null, budget: () => null, render() {}, focus() {}, push() {}, family: () => false });
  const el = all(tree, 'fold').find((f) => /Деньги на ноябрь/.test(seen(f)));
  const text_ = seen(el);
  assert.ok(text_.indexOf('Перевести себе с ПР') < text_.indexOf('Наличные и карты на 1 ноября'), 'вывод выше чисел');
  assert.ok(seen(one(el, 'pill')).includes('не хватает'));
  assert.equal(all(one(el, 'pill'), '<svg').length, 1, 'у плашки — значок, не только цвет');
  const more = one(el, 'plan-more');
  assert.equal(seen(one(more, '<summary')), 'Из чего суммы');
  assert.equal(all(one(more, '<summary'), '<svg').length, 1, 'значок раскрытия');
});

test('правка 6: «По месяцам» — текущий месяц контуром и «по 13 нояб.», у черты — «норма 210», сноски «светлее» нет', () => {
  const v = barsView({ scope: 'scale', points: [{ from: '2026-10-01', to: '2026-10-31', rsd: 250000, partial: false, norm: 200000 },
    { from: '2026-11-01', to: '2026-11-30', rsd: 40000, partial: true, norm: 210000 }] }, '2026-11-13');
  const el = barsChart(v);
  const svg = one(el, '<svg');
  assert.ok(svg.getAttribute('class').includes('bars'));
  const now = all(svg, 'bar-col').find((r) => r.getAttribute('class').includes('partial'));
  assert.equal(now.getAttribute('fill'), null, 'R2: штриховка значит «сверх» — месяц, что идёт, контуром (style.css)');
  assert.equal(all(svg, '<pattern').length, 0);
  const words = all(svg, '<text').map(seen);
  assert.ok(words.includes('по 13 нояб.') && words.includes('норма') && words.includes('210'), words.join('|'));
  assert.ok(!seen(el).includes('светлее'));
});

// стенд S2 (R-27): подпись общего лимита с числами «в лимите «транспорт»: 26 273 из 5 876» в колонке имени при 320 px
// резала имя до «тра…» и шла столбиком по слову. Подпись — своей строкой под строкой категории, на всю ширину
test('P6: общий лимит — подстрока на всю ширину: подпись «лимит «…»», полоса всего лимита, «сверх N» справа; имя — в одну строку', () => {
  const row = catRow({ rowClass: 'cat-row', cmpHead: 'к 1–26 октября' }, { key: 'h', name: 'аптека', sum: '12 351', share: '3 %',
    delta: '↑ 3 851', deltaTone: '', deltaSay: 'больше на 3 851', color: '#43a047', limit: 'лимит «здоровье»', limitLabel: 'лимит «здоровье»',
    of: 'сверх 17 041', bar: { fill: 0.45, limitAt: 0.45, color: 'var(--over)' } }, () => {});
  const sub = one(row, 'cat-sub');
  assert.ok(sub && row.kids.includes(sub), 'подстрока — своя ячейка строки');
  assert.equal(seen(one(sub, 'cat-of')), 'лимит «здоровье»');
  assert.equal(seen(one(sub, 'cat-end')), 'сверх 17 041');
  assert.ok(one(sub, 'bar'), 'полоса в той же подстроке');
  assert.equal(one(sub, 'term'), null, 'справки-термина в строке нет: «лимит» понятен без неё');
  assert.ok(one(sub, 'over-word'), '«сверх N» — своим словом, в цвете предупреждения');
  assert.doesNotMatch(seen(one(row, 'cat-name')), /лимит/);
  assert.match(row.getAttribute('aria-label'), /сверх на 17\s041/, 'диктор слышит «сверх на N»');
  const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  assert.match(css, /\.cat-row > \.cat-sub \{[^}]*grid-column: 1 \/ -1;[^}]*text-align: left;/);
});

// ——— этап V: одна полоса и одна справка на экране «Категорий» ———

const catsEntry = (data, cat = null) => ({ kind: 'cats', period: { kind: 'month', from: '2026-11-01', to: '2026-11-30' }, cat,
  title: cat ? 'транспорт' : '', scope: 'all', bars: null, data: { from: '2026-11-01', to: '2026-11-30', end: '2026-11-26',
    scope: 'all', cat, total: 10000, prev: { from: '2026-10-01', to: '2026-10-26', total: 9000 }, ...data } });

test('P6: строки с общим лимитом — полоса, подпись «лимит «…»» и «сверх N» у каждой; без справки-термина', () => {
  const group = (key, name, limit) => ({ key, name, rsd: 3000, share: 0.3, prev: 2000,
    limit: { name: limit, own: false, limit: 5000, spent: 6000 } });
  const screen = catsScreen(catsEntry({ cats: [group('Expenses:Family:Restaurants', 'рестораны', 'еда вне дома'),
    group('Expenses:Family:Delivery', 'доставка', 'еда вне дома'), group('Expenses:Family:Pharmacy', 'аптека', 'здоровье')] }),
  { ...NAV, today: () => '2026-11-26' });
  const ofs = all(screen, 'cat-sub');
  assert.equal(ofs.length, 3);
  assert.deepEqual(ofs.map((o) => all(o, 'term').length), [0, 0, 0]);
  assert.deepEqual(ofs.map((o) => all(o, 'bar').length), [1, 1, 1]);
  // 07.12.2026: подпись — под полосой (своей строкой), «сверх N» — в строке полосы
  assert.deepEqual(ofs.map((o) => seen(o).replace(/\s+/g, ' ')), ['сверх 1 000лимит «еда вне дома»',
    'сверх 1 000лимит «еда вне дома»', 'сверх 1 000лимит «здоровье»']);
});

test('палитра p50a: экран категории со своим лимитом сверх — шапка лимита: число красным, «сверх N» словом, полоса с меткой и штриховкой', () => {
  const screen = catsScreen(catsEntry({ name: 'транспорт', total: 6000, limit: { name: 'транспорт', own: true, limit: 2000, spent: 6000 },
    cats: [{ key: 'Expenses:Family:Transport:Taxi', name: 'такси', rsd: 6000, share: 1, prev: 1000, exact: true }], top: [] },
  'Expenses:Family:Transport'), { ...NAV, today: () => '2026-11-26' });
  const head = all(screen, 'card')[0];
  assert.deepEqual(one(head, 'big-num').classes, ['big-num', 'bad']);   // палитра p50a (29.11): число сверх лимита — красным
  // T1: экран лимита начинается выводом — «Сверх 4 000.» словом предупреждения
  assert.equal(seen(one(head, 'over-word')).replace(/\s+/g, ' '), 'Сверх 4 000');
  assert.ok(head.classes.includes('limit-head'));
  assert.equal(one(head, 'limit-mark').style.left, '33.3%');
  assert.equal(one(head, 'over').style.color, 'var(--over)');
  assert.equal(one(head, 'fill').style.background, 'var(--over)');   // палитра p50a (29.11): сплошная часть — цветом состояния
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
test('P6: подстрока строки категории — одна форма для своего и общего лимита: полоса, «из N» / «сверх N» справа в одних чернилах', () => {
  const row = (extra) => catRow({ rowClass: 'cat-row', cmpHead: '' }, { key: 'k', name: 'х', sum: '1', share: '1 %', delta: '',
    color: '#000', limit: '', limitLabel: '', of: '', bar: null, ...extra }, () => {});
  const bar = { fill: 0.5, limitAt: null, color: 'var(--bar-used)' };
  const kinds = {
    none: row({}),
    ownIn: row({ limit: 'лимит 2 000', of: 'из 2 000', bar }),
    ownOver: row({ limit: 'лимит 2 000', of: 'сверх 4 000', bar: { ...bar, limitAt: 0.3 } }),
    sharedIn: row({ limit: 'лимит «здоровье»', limitLabel: 'лимит «здоровье»', of: 'из 5 000', bar }),
    sharedOver: row({ limit: 'лимит «здоровье»', limitLabel: 'лимит «здоровье»', of: 'сверх 17 041', bar: { ...bar, limitAt: 0.3 } }),
  };
  assert.equal(one(kinds.none, 'cat-sub'), null);
  for (const k of ['ownIn', 'ownOver', 'sharedIn', 'sharedOver']) {
    assert.equal(all(kinds[k], 'cat-sub').length, 1, k);
    assert.equal(kinds[k].kids.at(-1), one(kinds[k], 'cat-sub'), `${k}: подстрока — последняя ячейка`);
    assert.ok(one(kinds[k], 'bar'), `${k}: полоса`);
    assert.ok(one(kinds[k], 'cat-end'), `${k}: «из N» / «сверх N» справа`);
  }
  assert.equal(one(kinds.ownIn, 'cat-of'), null, 'свой лимит — без подписи');
  assert.equal(seen(one(kinds.sharedIn, 'cat-of')), 'лимит «здоровье»');
  // 07.12.2026: у общего лимита — полоса и «из N» строкой, как у своего; подпись — под ними
  for (const k of ['sharedIn', 'sharedOver']) {
    assert.deepEqual(one(kinds[k], 'cat-sub').kids.filter(Boolean).map((x) => x.classes[0]), ['bar', 'cat-end', 'cat-of'], k);
  }
  assert.ok(!one(kinds.ownIn, 'cat-end').classes.includes('over-word'));
  for (const k of ['ownOver', 'sharedOver']) {
    assert.match(seen(one(kinds[k], 'cat-end')), /^сверх /, k);
    assert.ok(one(kinds[k], 'cat-end').classes.includes('over-word'), k);
  }
  // не больше двух строк: имя+доля+сумма, и подстрока одной ячейкой
  for (const k of Object.keys(kinds)) assert.ok(kinds[k].kids.length <= 5, k);
});

// P5 (повтор ревью, согласованность): при 320 px «к …» у строк — под именем; шапка не держит свою колонку справа
test('P7: 320–389 px — «к …» остаётся в строке имени справа (не отдельной строкой под ним); у общего лимита своих колонок нет', () => {
  const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  const block = css.match(/max-width: 389px\) \{[^@]*\.cat-row \{[^}]*\}[^@]*\}/)[0];
  assert.match(block, /\.cat-row \{ grid-template-columns: minmax\(0, 1fr\) auto auto 80px;/);
  assert.doesNotMatch(block, /\.cat-delta \{ grid-row: 2/);
  // 07.12.2026: подпись общего лимита — под полосой; колонки подстроки — общие (test/style.test.js)
  assert.doesNotMatch(block, /\.cat-sub\.shared \{ grid-template-columns/);
});

// P6 (детектор, стенд): шапка столбца «к 1–29 октября» — словами; в колонке 86 px она переносится, а не выходит за рамку
test('P6: шапка «к …» переносится по словам, не nowrap', () => {
  const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /\.cat-row\.cat-head > \.cat-delta \{[^}]*white-space: nowrap/);
});

// P6 (стенд, окно 195 px): «сверх N» ложилось на полосу — у самых узких окон подстрока идёт в столбик
test('P6: окно уже 320 px — подстрока категории в один столбец, «из N» / «сверх N» слева под полосой', () => {
  const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  assert.match(css, /max-width: 319px\) \{[^@]*\.cat-row > \.cat-sub\.shared \{ grid-template-columns: minmax\(0, 1fr\); \}/);
});

test('P7: шапка столбца — «к прошлому» одной строкой; полный период — не в шапке (он в подписи экрана и в имени строки)', () => {
  const entry = { kind: 'cats', period: { kind: 'month', from: '2026-11-01', to: '2026-11-30' }, cat: null, title: '',
    scope: 'all', bars: null, data: { from: '2026-11-01', to: '2026-11-30', end: '2026-11-29', scope: 'all', cat: null,
      total: 10000, prev: { from: '2026-10-01', to: '2026-10-29', total: 9000 },
      cats: [{ key: 'Expenses:Family:Rent', name: 'жильё', rsd: 10000, share: 1, limit: null, prev: 9000 }] } };
  const scr = catsScreen(entry, { ...NAV, today: () => '2026-11-29' });
  const cell = one(one(scr, 'cat-head'), 'cat-delta');
  assert.equal(seen(cell), 'к прошлому');
  assert.match(all(scr, 'cat-row').find((r) => r.getAttribute('aria-label')).getAttribute('aria-label'), /к 1–29 октября больше на 1\s000/);
});

test('K1: чип позиции не говорит «без категории», когда ledger знает; «как в записи» — для диктора и одной заметкой', () => {
  const D = 'Expenses:Family:Food:Drinks';
  const data = { ...DM, cats: ['напитки'], change: { accounts: [D], choices: [{ account: D, name: 'напитки' }] },
    postings: [DM.postings[0], { name: 'напитки', account: D, number: 172, currency: 'RSD' }],
    receipt: { ...DM.receipt, items: [{ name: 'Coca-Cola', kind: 'кола', qty: 1, unit: 'шт', price: 172, total: 172,
      cat: 'без категории', account: 'Expenses:Family:Uncategorized' }] } };
  const el = cardScreen({ kind: 'card', ref: 'add:1', data }, NAV);
  const chip = all(el, '<button').find((b) => b.getAttribute('data-focus') === 'item:0');
  assert.ok(!seen(chip).includes('без категории'));
  assert.ok(seen(chip).includes('напитки'));
  assert.match(chip.getAttribute('aria-label'), /напитки, как в записи/);
  assert.ok(!seen(el).includes('категория как в записи'), 'повтор в строке убран (L2)');
  assert.ok(seen(el).includes('показана категория записи'), 'одна заметка над позициями');
});
