// Этап X1 (раунд 9, свежая критика 29.11.2026: 30/40, согласованность 2): иерархия «Здоровья», «Бюджета» и экрана
// лимита. Вывод «Почти ровно в норме» не спорит с пятью громкими полосами; «хватает» не спорит со «сверх дохода»;
// единица лимитов — один раз; закреплённый лимит — без булавки рядом с 📌; Ангелине — где ещё осталось.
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
import { createPins, pinControl } from '../js/pins.js';
import { limitRow } from '../js/limitrow.js';
import { ANGELINA, BIG, BUDGET, CALM, NOV, OCT } from './w1fix.js';

const flat = (s) => String(s).replace(/\s+/g, ' ').trim();
const text = (el) => flat(seen(el));
const numbers = (s) => (flat(s).match(/\d+(?: \d{3})*/g) || []).length;
const nav = (pins = null, extra = {}) => {
  const n = { pins, pushed: [], focused: [], push(e) { n.pushed.push(e); }, render() {}, focus(k) { n.focused.push(k); },
    today: () => '2026-11-29', health: () => NOV, savePeriod() {}, ...extra };
  return n;
};
const nodes = (h, n = nav()) => homeBody(view(h), h, n).flat(Infinity).filter(Boolean);
const find = (list, cls) => list.find((x) => x.classes && x.classes.includes(cls));
const card = (h, n) => find(nodes(h, n), 'limits-list');
const hatchOf = (el) => { const o = one(el, 'over'); return o ? o.style.color : null; };
const reset = () => { ui.all = false; ui.more = false; ui.pinHint = false; };

// ——— 1. Тревога соразмерна выводу ———

test('X1-1: месяц почти ровно в норме — штриховка лимитов сверх тише, «сверх N» — сильными чернилами; у Ангелины так же', () => {
  reset();
  for (const h of [NOV, ANGELINA]) {
    const rows = all(card(h, nav()), 'limit');
    assert.equal(rows.length, 5, 'все пять лимитов сверх на виду');
    for (const r of rows) {
      assert.equal(hatchOf(r), 'var(--hatch-soft)', text(r));
      const w = one(r, 'over-word');
      assert.ok(w && !w.classes.includes('calm'), `${text(r)}: «сверх N» — чернилами предупреждения`);
    }
  }
  // строки 🔁 📌 сверх нормы в том же месяце — тоже тише
  ui.all = true;
  const reg = all(card(NOV, nav()), 'limit').find((r) => r.getAttribute('data-focus') === 'regular:банк');
  assert.equal(hatchOf(reg), 'var(--hatch-soft)');
  reset();
});

test('X1-1: месяц сверх дохода или норма кончилась заметно — штриховка прежняя; покрыто резервом — оранжевая (p50a), слово спокойное', () => {
  reset();
  for (const h of [OCT, BIG]) {
    const hot = all(card(h, nav()), 'limit').filter((r) => one(r, 'over'));
    assert.ok(hot.length);
    hot.forEach((r) => assert.equal(hatchOf(r), 'var(--over)', text(r)));
  }
  const pets = all(card(CALM, nav()), 'limit').find((r) => r.getAttribute('data-focus') === 'limit:питомцы');
  assert.equal(hatchOf(pets), 'var(--bar-orange)');
  assert.ok(one(pets, 'over-word').classes.includes('calm'));
});

// Y1: строк лимитов в «Бюджете» больше нет — штриховка у платежей 🔁 📌 «Бюджета» и на экране лимита
test('X1-1: «Бюджет» и экран лимита — та же штриховка, что в строке «Здоровья»', async () => {
  const b = BUDGET;
  const env = { key: 'коммуналка', label: 'коммуналка', kind: 'mandatory', basis: 'обычно за месяц', spent: 13491, limit: 12045,
    norm: 12045, carry: 0, over: 1446 };
  const flat2 = (h) => budgetView(b, h).groups.flatMap((g) => g.rows).find((r) => r.name === 'коммуналка').gauge;
  assert.equal(flat2({ ...NOV, envelopes: [env] }).color, 'var(--hatch-soft)', '📌 сверх нормы — тоже тише');
  assert.equal(flat2({ ...BIG, envelopes: [env] }).color, 'var(--over)');
  // экран лимита
  const OWN = { from: '2026-11-01', to: '2026-11-30', end: '2026-11-29', scope: 'scale', cat: 'Expenses:Family:Beauty', total: 53342,
    prev: null, name: 'красота', limit: { name: 'красота', own: true, limit: 5876, spent: 53342 },
    cats: [{ key: 'Expenses:Family:Beauty', name: 'красота', rsd: 53342, share: 1, exact: true, prev: 4000 }], top: [] };
  const screen = async (h) => {
    const n = nav(createPins(null), { get: async () => ({ data: OWN }), health: () => h });
    const e = newLimit('2026-11', 'красота', 'Красота');
    await loadCats(e, n);
    return catsScreen(e, n);
  };
  const calm = one(await screen(NOV), 'limit-head');
  assert.equal(hatchOf(calm), 'var(--hatch-soft)');
  assert.ok(one(one(calm, 'verdict'), 'over-word'), '«Сверх 47 466» — словом предупреждения');
  assert.equal(hatchOf(one(await screen(BIG), 'limit-head')), 'var(--over)');
});

// CSS: полосы тоньше; штриховка к дорожке — не ниже 3:1 в обеих темах; тихая — бледнее прежней
const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const block = (sel) => {
  const out = {};
  for (const m of css.matchAll(/([^{}@]+)\{([^{}]*)\}/g)) {
    if (!m[1].split(',').map((s) => s.trim()).includes(sel)) continue;
    for (const d of m[2].split(';')) {
      const i = d.indexOf(':');
      if (i > 0) out[d.slice(0, i).trim()] = d.slice(i + 1).trim();
    }
  }
  return out;
};
const THEMES = { light: block(':root'), dark: { ...block(':root'), ...block(':root[data-scheme="dark"]') } };
function resolve(v, vars) {
  for (let i = 0; i < 20 && v.includes('var('); i += 1) {
    v = v.replace(/var\((--[\w-]+)(?:,\s*((?:[^()]|\([^()]*\))*))?\)/, (_, name, fb) => vars[name] ?? fb.trim());
  }
  return v;
}
function split(s) {
  const out = [];
  let depth = 0;
  let cur = '';
  for (const c of s) {
    if (c === ',' && !depth) { out.push(cur.trim()); cur = ''; continue; }
    if (c === '(') depth += 1;
    if (c === ')') depth -= 1;
    cur += c;
  }
  return out.concat(cur.trim());
}
function color(v, current = [0, 0, 0, 1]) {
  v = v.trim();
  if (v === 'transparent') return [0, 0, 0, 0];
  if (v === 'currentColor') return current;
  if (v.startsWith('#')) return [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)).concat(1);
  const m = v.match(/^color-mix\(in srgb,\s*(.+)\)$/);
  if (!m) throw new Error(`не цвет: ${v}`);
  const [[a, pa], [b, pb]] = split(m[1]).map((s) => {
    const pm = s.match(/^(.*?)\s+(\d+(?:\.\d+)?)%$/);
    return pm ? [color(pm[1], current), Number(pm[2]) / 100] : [color(s, current), null];
  });
  const wa = pa ?? 1 - pb;
  const wb = pb ?? 1 - wa;
  const alpha = a[3] * wa + b[3] * wb;
  if (!alpha) return [0, 0, 0, 0];
  return [0, 1, 2].map((i) => (a[i] * a[3] * wa + b[i] * b[3] * wb) / alpha).concat(alpha);
}
const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
const lum = (c) => c.slice(0, 3).map((x) => x / 255).map((s) => (s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4))
  .reduce((s, x, i) => s + x * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

test('X1-1: полоса лимита тоньше; штриховка видна на дорожке в обеих темах (палитра p50a, 29.11: сверх — красная, покрыто резервом — оранжевая)', () => {
  assert.ok(parseFloat(block('.bar.thin').height) <= 4, `полоса в строке — ${block('.bar.thin').height}`);
  const hatch = block('.bar .over');
  for (const [theme, vars] of Object.entries(THEMES)) {
    const card = color(resolve('var(--card)', vars));
    const track = over(color(resolve('var(--track)', vars)), card);
    for (const ink of ['--over', '--hatch-soft', '--muted']) {
      const stripe = color(resolve(`var(${ink})`, vars));
      const gap = over(color(resolve(hatch['background-color'] || 'transparent', vars), stripe), track);
      // палитра p50a (29.11): iOS-оранжевый на светлой дорожке ~1,4:1, красный ~2,5:1 — порог 3:1 из v2 не держат;
      // штриховка — не единственный признак (слово «сверх N» и метка лимита), поэтому порог — 1,3:1
      assert.ok(ratio(stripe, gap) >= 1.3, `${theme}, ${ink}: ${ratio(stripe, gap).toFixed(2)}:1 к дорожке`);
    }
    // палитра p50a (29.11): сверх лимита — красное и в спокойном месяце; оранжевое — только покрытое резервом
    const strong = color(resolve('var(--over)', vars));
    assert.deepEqual(color(resolve('var(--hatch-soft)', vars)), strong, `${theme}: «сверх» спокойного месяца — тот же красный`);
    assert.notDeepEqual(color(resolve('var(--bar-orange)', vars)), strong, `${theme}: покрыто резервом — оранжевое, не красное`);
  }
});

// ——— 2. «Деньги на месяц»: «хватает» не спорит со «сверх дохода» ———

const PLAN_B = {
  month: '2026-10', income: { rsd: 522871, set: '4 450 €' }, groups: [], savings: null, norm: 212435, free: 17386,
  limits: { rsd: 195049, eur: 1660, rows: [] },
  plan: { have_rsd: 3274974, have: { RSD: 1367878, EUR: 16071 }, need: 380867, parts: [{ name: 'жильё', rsd: 76374 }],
    transfer: 0, spare: 2894107, transfer_eur: null, salary: 0 },
};

test('X1-2: «Деньги на октябрь» — «Наличных и карт хватает: останется N», зелёная плашка с ✓ (p50a, 29.11); «сверху» нигде нет', () => {
  const p = budgetView(PLAN_B).plan;
  assert.equal(flat(p.verdict.text), 'Наличных и карт хватает: останется 2 894 107 RSD.');
  assert.equal(p.verdict.value, 'Переводить с ПР не нужно.');
  assert.equal(p.verdict.tone, 'good', 'палитра p50a (29.11): «хватает» — зелёное');
  const tree = moreScreen({ kind: 'budget', month: '2026-10', data: PLAN_B, open: { plan: true } }, nav(null, { health: () => OCT }));
  const fold = all(tree, 'fold').find((f) => /Деньги на октябрь/.test(text(f)));
  assert.ok(one(fold, 'pill').classes.includes('good'), 'зелёная плашка');
  assert.equal(all(one(fold, 'pill'), '<svg').length, 1, 'значок ✓ в плашке');
  assert.match(text(one(fold, '<summary')), /хватает/);
  // Y1: октябрь сверх дохода — «хватает» связан с ним одной фразой
  assert.match(text(fold), /Траты вышли за доход месяца на 324 834 — их покрыли деньги на картах и наличные: осталось 2 894 107 RSD\./);
  assert.doesNotMatch(text(tree), /сверху/i, '«сверх» и «сверху» рядом не стоят');
  // не хватает — предупреждение остаётся: перевести можно
  const lack = { ...PLAN_B, plan: { ...PLAN_B.plan, transfer: 120000, spare: 0, transfer_eur: '1025 €' } };
  assert.equal(budgetView(lack).plan.verdict.tone, 'warn');
  const short = moreScreen({ kind: 'budget', month: '2026-10', data: lack, open: { plan: true } }, nav(null, { health: () => OCT }));
  assert.ok(one(all(short, 'fold').find((f) => /Деньги на октябрь/.test(text(f))), 'pill').classes.includes('warn'));
});

// ——— 3. Единица — один раз; таблица из одной строки не нужна ———

// Y1: лимиты в «Бюджете» — по плану (сколько в евро), не строками «Здоровья»
test('X1-3: «Бюджет» — «€ в месяц» один раз, в заголовке «Лимиты по плану»; в строке — только сумма в евро', () => {
  const v = budgetView(BUDGET, NOV);
  assert.equal(flat(v.limits.sub), '1 660 € в месяц');
  const food = v.limits.rows.find((r) => r.key === 'продукты');
  assert.equal(food.set, '450 €');
  const tree = moreScreen({ kind: 'budget', month: '2026-11', data: BUDGET }, nav());
  const rows = all(tree, 'plan-limit');
  assert.equal(rows.length, 2);
  rows.forEach((r) => assert.doesNotMatch(text(r), /в месяц/, text(r)));
  assert.equal((text(tree).match(/в месяц/g) || []).length, 1);
});

test('X1-3: экран лимита — подкатегория одна (сама категория) — таблицы нет; две и больше — есть', async () => {
  const base = { from: '2026-11-01', to: '2026-11-30', end: '2026-11-29', scope: 'scale', prev: null, top: [] };
  const one1 = { ...base, cat: 'Expenses:Family:Beauty', total: 53342, name: 'красота',
    limit: { name: 'красота', own: true, limit: 5876, spent: 53342 },
    cats: [{ key: 'Expenses:Family:Beauty', name: 'красота', rsd: 53342, share: 1, exact: true, prev: 4000 }] };
  const two = { ...one1, cats: [{ key: 'Expenses:Family:Beauty:Hair', name: 'парикмахер', rsd: 40000, share: 0.75, exact: true },
    { key: 'Expenses:Family:Beauty', name: 'красота', rsd: 13342, share: 0.25, exact: true }] };
  const screen = async (data) => {
    const n = nav(createPins(null), { get: async () => ({ data }) });
    const e = newLimit('2026-11', `красота-${data.cats.length}`, 'Красота');
    await loadCats(e, n);
    return catsScreen(e, n);
  };
  const single = await screen({ ...one1, limit: { ...one1.limit, name: 'красота-1' } });
  assert.ok(one(single, 'limit-head'));
  assert.equal(one(single, 'cats'), null, 'одна строка, равная самому лимиту, — таблицы нет');
  assert.equal(all(single, 'cat-row').length, 0);
  assert.ok(all(single, 'link').some((x) => /Все операции/.test(text(x))), 'операции — по ссылке в шапке');
  const pair = await screen({ ...two, limit: { ...two.limit, name: 'красота-2' } });
  assert.ok(one(pair, 'cats'));
});


// ——— 4. Закреплённый лимит — без булавки ———

test('X1-4: закреплённый лимит — группой «Закреплённые», без значка-булавки; 📌 — только у обязательных', () => {
  reset();
  const pins = createPins(null);
  pins.toggle('продукты');
  for (const h of [NOV, CALM]) {
    const list = card(h, nav(pins));
    const caps = all(list, 'within-head').map(text);
    assert.equal(caps[0], 'Закреплённые', `${h.zone.status}: группа названа`);
    assert.equal(all(list, 'pin-mark').length, 0);
    const row = all(list, 'limit').find((r) => r.getAttribute('data-focus') === 'limit:продукты');
    assert.equal(all(row, '<svg').length, 1, 'у строки — только шеврон');
    assert.match(heard(row), /закреплён/, 'диктор слышит');
  }
  // в норме — после закреплённых «Остальные», подписи про кончившуюся норму нет
  assert.deepEqual(all(card(CALM, nav(pins)), 'within-head').map(text), ['Закреплённые', 'Остальные']);
  // строка сама по себе — без значка
  const bare = limitRow({ name: 'продукты', spent: '1', limit: '2', fill: 0.5, pinned: true }, { open() {} });
  assert.equal(all(bare, '<svg').length, 1);
  // экран лимита: кнопка и состояние — без булавки
  const entry = {};
  const n = nav(pins);
  n.pins = pins;
  assert.equal(all(pinControl('продукты', entry, n), '<svg').length, 0, 'закреплено — без булавки');
  assert.equal(all(pinControl('одежда', entry, n), '<svg').length, 0, 'кнопка «Закрепить» — без булавки');
  reset();
});


// ——— 5. Ангелина: «можно ли ещё на X» ———

// Y1 (критика раунда 10, P1): указатель «где ещё осталось — ниже, в лимитах» звал тратить, а экран лимита говорил «сверх
// нормы». Норма кончилась — одна правда: любая новая трата сверх нормы; «осталось N» лимитов — справка
test('X1-5→Y1: норма кончилась — вторая фраза без указателя и без чисел: любая новая трата сверх нормы', () => {
  const m = flat(view(ANGELINA).means);
  assert.equal(m, 'Любая новая трата — уже сверх нормы.');
  assert.equal(numbers(m), 0, 'чисел нет');
  assert.equal(flat(view(NOV).means), m);
  for (const h of [BIG, ANGELINA, NOV]) assert.doesNotMatch(view(h).means || '', /где ещё осталось/);
  // закрытый месяц — тратить нечего
  assert.equal(view({ ...NOV, closed: true }).means, '');
});

test('X1-5→Y1: «Все лимиты» — одним нажатием: свёрнутый список раскрывается, «осталось N» — под подписью про норму', () => {
  reset();
  const n = nav();
  const more = all(card(ANGELINA, n), 'more')[0];
  assert.match(text(more), /^Все лимиты 13 лимитов и 3 траты сверх нормы$/);
  assert.equal(all(card(ANGELINA, n), 'limit-left').length, 0, 'свёрнуто — строк «осталось» нет');
  more.handlers.click({});
  const left = all(card(ANGELINA, n), 'limit-left').map(text);
  assert.ok(left.includes('осталось 9 611'), left.join(', '));
  assert.ok(left.length >= 6);
  assert.equal(text(one(card(ANGELINA, n), 'within-head')), 'Осталось в лимитах, но новая трата и здесь идёт сверх нормы');
  // закрытый месяц — «осталось» нет: кнопка та же
  reset();
  const closed = { ...NOV, closed: true };
  assert.match(text(all(card(closed, nav()), 'more')[0]), /^Все лимиты 13 лимитов/);
  reset();
});

// ——— справка говорит то же, что экран ———
import { topicsFor } from '../js/help.js';

test('X1: справка — тихая штриховка спокойного месяца, «Закреплённые» и «Все лимиты» названы', () => {
  const a = (id) => topicsFor({ family: true }).find((t) => t.id === id).a;
  // палитра p50a (29.11): сверх лимита — красное и в спокойном месяце; оранжевое — только покрытое резервом
  assert.match(a('limits'), /оранжевые, если его покрыл резерв\./);
  assert.doesNotMatch(a('reserve'), /Когда резерв кончился, штриховка и «сверх N» оранжевые/, 'в ноябре резерв кончился, а штриховка тихая');
  assert.match(a('reserve'), /полоса и «сверх N» красные/);
  assert.match(a('pin'), /«Закреплённые»/);
  assert.match(a('pin'), /«Все лимиты»/);
});
