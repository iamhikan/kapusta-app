// Этап Y1 (раунд 10, свежая критика 29.11.2026: 30–31/40, восстановление 4, остальное 3): одна правда о норме на всех
// экранах; вывод → строка «Сверх лимита: …» → строки; у «Бюджета» своя работа — план месяца; резерв и «Подробнее» —
// короткими строками, одно число в строке; «сверх N» — одним словом везде; слов чата («градусник») на экранах нет.
// Числа — w1fix.js (стенд 29.11) и придуманные.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { all, heard, one, seen } from './fakedom.js';
import { view } from '../js/health.js';
import { homeBody, ui } from '../js/summary.js';
import { budgetView } from '../js/budget.js';
import { moreScreen } from '../js/more.js';
import { catsScreen, loadCats, newLimit } from '../js/catscreen.js';
import { createPins } from '../js/pins.js';
import { ANGELINA, BIG, BUDGET, CALM, L, NOV, OCT } from './w1fix.js';

const flat = (s) => String(s).replace(/\s+/g, ' ').trim();
const text = (el) => flat(seen(el));
const numbers = (s) => (flat(s).match(/\d+(?: \d{3})*/g) || []).length;
const nav = (extra = {}) => {
  const n = { pins: createPins(null), pushed: [], focused: [], went: [], push(e) { n.pushed.push(e); }, render() {},
    focus(k) { n.focused.push(k); }, today: () => '2026-11-29', health: () => NOV, savePeriod() {},
    healthLimits(m) { n.went.push(m); }, ...extra };
  return n;
};
const home = (h, n = nav()) => homeBody(view(h), h, n).flat(Infinity).filter(Boolean);
const find = (list, cls) => list.find((x) => x.classes && x.classes.includes(cls));
const reset = () => { ui.all = false; ui.more = false; ui.pinHint = true; ui.reserve = false; };
// что видно глазами в строке лимита (её строки — aria-hidden: диктор слышит одну фразу .sr)
const eyes = (el) => (typeof el === 'string' ? el : !el || !el.kids || el.classes.includes('sr') ? '' : el.kids.map(eyes).join(''));
const look = (el) => flat(eyes(el));
const say = (parts) => flat(parts.map((x) => (typeof x === 'string' ? x : x.text + (x.tail || ''))).join(''));

// ——— 1. Одна правда: норма кончилась — любая новая трата сверх нормы ———

test('Y1-1: норма кончилась — вторая фраза говорит «сверх нормы», указателя «где ещё осталось» нет нигде', () => {
  reset();
  for (const h of [NOV, ANGELINA, BIG]) {
    const v = view(h);
    assert.match(v.means, /новая трата уже идёт сверх нормы/i, h.view);
    assert.doesNotMatch(v.means, /осталось —|где ещё|ниже, в лимитах/);
    const page = home(h).map(text).join(' ');
    assert.doesNotMatch(page, /Где ещё осталось|ниже, в лимитах|можно/i, 'приглашения тратить нет');
  }
});

test('Y1-1: норма кончилась — кнопка свёрнутого списка нейтральная, «Все лимиты»', () => {
  reset();
  const list = find(home(NOV), 'limits-list');
  const more = all(list, 'more').at(-1);
  assert.equal(text(one(more, 'more-main')), 'Все лимиты');
  assert.equal(text(one(more, 'more-sub')), '13 лимитов и 3 траты сверх нормы');
});

test('Y1-1: экран лимита в пределах лимита при кончившейся норме — первым «новая трата здесь уже идёт сверх нормы», «осталось» — вторичным', async () => {
  const OWN = { from: '2026-11-01', to: '2026-11-30', end: '2026-11-29', scope: 'scale', cat: 'Expenses:Family:Food', total: 43275,
    prev: null, name: 'продукты', limit: { name: 'продукты', own: true, limit: 52886, spent: 43275 },
    cats: [{ key: 'Expenses:Family:Food', name: 'продукты', rsd: 43275, share: 1, exact: true, prev: 40000 }], top: [] };
  const n = nav({ get: async () => ({ data: OWN }) });
  const e = newLimit('2026-11', 'продукты', 'Продукты');
  await loadCats(e, n);
  const head = one(catsScreen(e, n), 'limit-head');
  const verdict = one(head, 'verdict');
  const strong = flat(verdict.kids.filter((k) => !(k.classes && k.classes.includes('verdict-soft'))).map(seen).join(''));
  assert.equal(strong, 'Новая трата здесь уже идёт сверх нормы:');
  assert.equal(text(one(verdict, 'verdict-soft')), 'норма месяца кончилась, в лимите осталось 9 611.');
  // та же правда — на «Здоровье»
  assert.match(view(NOV).means, /сверх нормы/);
});

test('Y1-1: норма не кончилась — ответ «можно ~N в день», и «осталось N» лимитов — разрешение: «Где ещё осталось»', () => {
  reset();
  const many = { ...CALM, limits: [L('питомцы', 6000, 4000, 'over'), L('красота', 7000, 5000, 'over'),
    L('транспорт', 7000, 5000, 'over'), L('здоровье', 7000, 5000, 'over'), L('дом', 7000, 5000, 'over'),
    L('продукты', 5000, 25000, 'ok'), L('спорт', 1000, 5000, 'ok')] };
  const v = view(many);
  assert.match(say(v.verdict), /можно ~6 000 в день/);
  assert.equal(v.means, '');
  const more = all(find(home(many), 'limits-list'), 'more').at(-1);
  assert.equal(text(one(more, 'more-main')), 'Где ещё осталось');
});

// ——— 2. Иерархия: вывод → одна строка «Сверх лимита: …» → строки ———

test('Y1-2: строка над лимитами называет лимиты сверх и что покрыл резерв', () => {
  assert.equal(say(view(NOV).limitsHead), 'Сверх лимита: красота, транспорт, питомцы, здоровье, дом и хозяйство; '
    + 'резерв покрыл 43 324, остатки других лимитов — почти всё остальное.');
  assert.equal(say(view(ANGELINA).limitsHead), say(view(NOV).limitsHead));
  // заметно сверх нормы: остатки покрыли большую часть остального
  assert.match(say(view(BIG).limitsHead), /резерв покрыл 43 324, остатки других лимитов — большую часть остального\.$/);
  // резерв сам сверх (октябрь): только имена
  assert.equal(say(view(OCT).limitsHead), 'Сверх лимита: путешествия, одежда, резерв, продукты.');
  // резерв покрыл всё — спокойно
  assert.equal(say(view(CALM).limitsHead), 'Сверх лимита: питомцы; резерв покрыл всё.');
  // много имён — первые четыре и «и ещё N»
  const lots = { ...OCT, limits: ['а', 'б', 'в', 'г', 'д', 'е', 'ж'].map((k, i) => L(k, 9000 - i * 100, 1000, 'over')) };
  assert.equal(say(view(lots).limitsHead), 'Сверх лимита: а, б, в, г и ещё 3.');
  // «Сверх лимита» — словом предупреждения и термином справки
  const head = view(NOV).limitsHead[0];
  assert.equal(head.over, true);
  assert.equal(head.help, 'over');
});

test('Y1-2: спокойный вывод — строки сверх компактные: имя и «сверх N» одной строкой, тонкая тихая полоса', () => {
  reset();
  for (const h of [NOV, ANGELINA]) {
    const rows = all(find(home(h), 'limits-list'), 'limit').filter((r) => r.classes.includes('compact'));
    assert.equal(rows.length, 5, 'пять лимитов сверх — компактно');
    for (const r of rows) {
      assert.doesNotMatch(look(r), / из /, `${look(r)}: «N из M» — на экране лимита и у диктора`);
      assert.match(look(r), /^\D+сверх \d[\d ]*$/, 'имя и «сверх N» — и больше ничего');
      const bar = one(r, 'bar');
      assert.ok(bar.classes.includes('hair'), 'полоса тоньше');
      assert.equal(one(bar, 'over').style.color, 'var(--hatch-soft)');
      assert.match(flat(heard(r)), / из /, 'диктор слышит «N из M»');
    }
  }
  // строки в пределах — прежние
  ui.all = true;
  const food = all(find(home(NOV), 'limits-list'), 'limit').find((r) => r.getAttribute('data-focus') === 'limit:продукты');
  assert.ok(!food.classes.includes('compact'));
  reset();
});

test('Y1-2: тревожный вывод — строки сверх полные («N из M», полоса, «сверх N»)', () => {
  reset();
  for (const h of [BIG, OCT]) {
    const rows = all(find(home(h), 'limits-list'), 'limit').filter((r) => one(r, 'over-word'));
    assert.ok(rows.length);
    for (const r of rows) {
      assert.ok(!r.classes.includes('compact'), look(r));
      assert.match(look(r), / из /);
    }
  }
});

// ——— 3. «Бюджет» — план месяца, без вывода и списка лимитов «Здоровья» ———

const PLAN = {
  ...BUDGET, income: { rsd: 522980, set: '4 450 €' }, savings: { rsd: 58762, set: '500 €' },
  plan: { have_rsd: 1752566, have: { RSD: 175362, EUR: 13008 }, need: 427077, parts: [{ name: 'жильё', rsd: 76390 }],
    transfer: 0, spare: 1325489, transfer_eur: null, salary: 65300 },
};

test('Y1-3: «Бюджет» не повторяет вывод «Здоровья» и его лимиты — одна строка-переход к ним', () => {
  reset();
  for (const [b, h] of [[PLAN, NOV], [{ ...BUDGET, norm: null, free: null, norm_parts: { norm: 257975, limits: 195089, reserve: 62886 } }, ANGELINA]]) {
    const n = nav({ health: () => h });
    const tree = moreScreen({ kind: 'budget', month: '2026-11', data: b }, n);
    const t = text(tree);
    assert.doesNotMatch(t, /Почти ровно в норме|новая трата|Сверх лимита|лимитов сверх/i, 'вывода месяца нет');
    assert.equal(all(tree, 'limit').length, 0, 'строк лимитов «Здоровья» нет');
    assert.equal(one(tree, 'limits-sum'), null);
    assert.match(t, /Норма на переменные траты — 257 975 RSD\./);
    assert.match(t, /Это лимиты 195 089 и резерв 62 886\./);
    const go = all(tree, 'nav-row').find((x) => /Как идут лимиты/.test(text(x)));
    assert.ok(go, 'строка-переход к лимитам');
    go.handlers.click();
    assert.deepEqual(n.went, ['2026-11']);
    assert.equal(ui.all, true, 'на «Здоровье» все лимиты раскрыты');
    reset();
  }
});

test('Y1-3: «Бюджет» — план: доход и куда он идёт одним списком, норма, 📌 🔁, «Отложить», «Деньги на месяц», лимиты по плану', () => {
  const v = budgetView(PLAN, NOV);
  assert.equal(v.verdict, undefined);
  assert.equal(v.means, undefined);
  assert.equal(v.limitsHead, undefined);
  const tree = moreScreen({ kind: 'budget', month: '2026-11', data: PLAN }, nav());
  const t = text(tree);
  assert.match(t, /Доход ПР/);
  assert.ok(one(tree, 'alloc'), 'полоса долей дохода — на виду');
  // доли дохода и складки — одни строки: у «📌 Обязательные» — цвет своей доли
  const mand = all(tree, 'fold').find((f) => /Обязательные/.test(text(one(f, '<summary'))));
  assert.ok(one(one(mand, '<summary'), 'swatch-box'), 'у складки — цвет её доли');
  assert.equal(all(tree, 'fold').filter((f) => /Обязательные/.test(text(one(f, '<summary')))).length, 1, '«Обязательные» — один раз');
  assert.match(t, /Отложить/);
  assert.ok(all(tree, 'fold').some((f) => /Деньги на ноябрь/.test(text(f))));
  // лимиты по плану: имя, сумма в евро — свёрнуто
  const plan = all(tree, 'fold').find((f) => /Лимиты по плану/.test(text(one(f, '<summary'))));
  assert.match(text(one(plan, '<summary')), /1 660 € в месяц/);
  assert.match(text(plan), /Продукты.*450 €/);
  assert.match(text(plan), /Одежда.*130 €/);
});

test('Y1-3: «Здоровье» → «Бюджет»: строка называет план, не «весь бюджет»', () => {
  assert.equal(view(NOV).budgetLabel, 'Бюджет на ноябрь');
  assert.equal(view(NOV).budgetSub, 'план месяца: доход, норма, платежи');
  assert.equal(view(ANGELINA).budgetSub, 'план месяца: норма и платежи');
});

const OCT_ENV = [{ key: 'подписки', label: 'подписки', kind: 'regular', basis: 'обычно за месяц', spent: 20684, limit: 19657,
  norm: 19657, carry: 0, over: 1027 }, { key: 'связь', label: 'связь', kind: 'regular', basis: 'обычно за месяц', spent: 9000,
  limit: 5734, norm: 5734, carry: 0, over: 3266 }];
const OCT_B = {
  month: '2026-10', income: { rsd: 522871, set: '4 450 €' }, savings: null, norm: 212435, free: 17386,
  groups: [{ name: 'Регулярные по карте', rsd: 25391, avg_months: null, rows: [{ name: 'подписки', rsd: 19657, note: '(обычно за месяц)' },
    { name: 'связь', rsd: 5734, note: '(обычно за месяц)' }] }],
  limits: { rsd: 195049, eur: 1660, rows: [{ name: 'разовые и подарки', rsd: 23500, set: '200 €', hot: null, off_norm: false }] },
  plan: { have_rsd: 3274974, have: { RSD: 1367878, EUR: 16071 }, need: 380867, parts: [{ name: 'жильё', rsd: 76374 }],
    transfer: 0, spare: 2894107, transfer_eur: null, salary: 0 },
};

test('Y1-3: октябрь сверх дохода — «хватает» связан с ним одной фразой и назван подлежащим', () => {
  const h = { ...OCT, envelopes: OCT_ENV };
  const p = budgetView(OCT_B, h).plan;
  assert.equal(flat(p.verdict.text), 'Траты вышли за доход месяца, но наличных и карт хватает: останется 2 894 107 RSD.');
  const tree = moreScreen({ kind: 'budget', month: '2026-10', data: OCT_B, open: { plan: true } }, nav({ health: () => h }));
  assert.doesNotMatch(text(tree), /Сверх дохода/);
  // доход не превышен — прежняя фраза
  assert.equal(flat(budgetView(OCT_B, { ...h, available: { total: 1, left: 5 } }).plan.verdict.text),
    'Наличных и карт хватает: останется 2 894 107 RSD.');
});

// ——— 4. Резерв и «Подробнее»: одно число в строке ———

test('Y1-4: строка резерва делит своё и покрытое: «своих трат 19 562 · покрыл другим 43 324»', () => {
  const res = view(NOV).limits.find((l) => l.key === 'резерв');
  assert.equal(flat(res.hint), 'кончился: своих трат 19 562 · покрыл другим 43 324');
  const calm = view(CALM).limits.find((l) => l.key === 'резерв');
  assert.equal(flat(calm.hint), 'своих трат 500 · покрыл другим 2 000');
});

test('Y1-4: «Подробнее» и «Из чего резерв» — короткие строки, в каждой не больше одного числа', () => {
  const lines = view(NOV).details.map(say);
  assert.deepEqual(lines.slice(0, 5), ['Лимиты ушли сверх на 93 184.', 'Резерв покрыл 43 324 и кончился.',
    'Остатки других лимитов покрыли 54 536.', 'Регулярные траты выше обычного добавили 4 934.', 'Итого месяц сверх нормы на 258.']);
  for (const h of [NOV, BIG, OCT, CALM]) {
    const v = view(h);
    for (const l of v.details.map(say)) assert.ok(numbers(l) <= 1, l);
    for (const l of v.pace) assert.ok(numbers(l) <= 1, l);
    const res = v.limits.find((l) => l.detail);
    if (res) for (const l of res.detail) assert.ok(numbers(l.replace(/\d+ %/g, '')) <= 1, l);
  }
  reset();
  ui.all = true;
  ui.reserve = true;
  const fold = one(find(home(NOV), 'limits-list'), 'row-more');
  const ps = all(fold, '<p');
  assert.ok(ps.length >= 3, 'строками, не абзацем');
  ps.forEach((p) => assert.ok(numbers(text(p)) <= 1, text(p)));
  reset();
});

// ——— 5. «сверх N» — одним словом везде ———

test('Y1-5: регулярные платежи сверх плана — «сверх N», не «ушло N из M»', () => {
  const v = budgetView(OCT_B, { ...OCT, envelopes: OCT_ENV });
  const g = v.groups.find((x) => /^Регулярные/.test(x.name));
  assert.equal(flat(g.over), 'сверх 4 293');
  assert.equal(flat(g.sum), '29 684 из 25 391', 'потрачено из плана');
  const tree = moreScreen({ kind: 'budget', month: '2026-10', data: OCT_B }, nav({ health: () => ({ ...OCT, envelopes: OCT_ENV }) }));
  const fold = all(tree, 'fold').find((f) => /Регулярные/.test(text(one(f, '<summary'))));
  assert.match(text(one(fold, '<summary')), /сверх 4 293/);
  assert.ok(one(one(fold, '<summary'), 'over-word'));
  assert.doesNotMatch(text(tree), /ушло/);
});

test('Y1-5: «Норма на переменные траты» — вывод на всю ширину, без «pretty»-переноса на полстроки', () => {
  const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(css, /\.budget-head \.verdict\s*\{[^}]*text-wrap:\s*wrap/);
  const tree = moreScreen({ kind: 'budget', month: '2026-11', data: PLAN }, nav());
  const lead = one(one(tree, 'budget-head'), 'verdict');
  assert.equal(text(lead), 'Норма на переменные траты — 257 975 RSD.');
});

// ——— 6. Слова чата на экранах не стоят ———

test('Y1-6: «градусник» — слово чата: в строках экранов «Здоровья», «Бюджета» и лимита его нет', () => {
  for (const f of ['health', 'summary', 'limitrow', 'budget', 'regular', 'more', 'pins', 'balances', 'catscreen']) {
    const src = readFileSync(new URL(`../js/${f}.js`, import.meta.url), 'utf8').replace(/(^|\s)\/\/[^\n]*/g, '$1');
    assert.doesNotMatch(src, /градусник/i, `${f}.js`);
  }
  const hidden = { ...NOV, hidden: [{ key: 'образование', label: 'образование', spent: 1000, limit: 20000, hot: 90 }] };
  const v = view(hidden);
  assert.doesNotMatch(JSON.stringify(v.hidden), /градусник/);
  const tree = moreScreen({ kind: 'hidden', month: '2026-11' }, nav({ healthView: () => v }));
  assert.doesNotMatch(text(tree), /градусник/);
});
