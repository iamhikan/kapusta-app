// Этап R1 (ревью ui2 28.11.2026, минимализм 2: «Здоровье» ≈ 2 400 px, из них остатки — треть). Весь список остатков —
// своим экраном «Остатки»; на «Здоровье» — одна строка с итогом и тем, что он складывает. Экран берёт «Здоровье»
// месяца из памяти (и из снимка, когда Мак молчит); нет в памяти — грузит его. Строка счёта, как раньше, открывает его
// «Операции» за месяц. Числа — /api/health стенда 28.11 (копия ledger).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { all, one, seen } from './fakedom.js';
import { view } from '../js/health.js';
import { homeBody } from '../js/summary.js';
import { isMore, loadMore, moreScreen } from '../js/more.js';
import { offline } from '../js/snapshot.js';
import { startAt } from '../js/start.js';
import { topicsFor } from '../js/help.js';

const flat = (s) => String(s).replace(/\s+/g, ' ').trim();
const text = (el) => flat(seen(el));
const BAL = (account, name, amounts, group, rsd) => ({ account, name, amounts, group, rsd });

const NOV = {
  month: '2026-11', date: '2026-11-28', day: 28, days: 30, closed: false, zone: { status: 'ok', word: 'в норме' },
  norm: 300000, spent: 200000, left: 100000, plan_today: 280000, per_day: 33333, regular: 0, oneoff: 0, regulars: [],
  limits: [{ key: 'продукты', label: 'продукты', state: 'ok', spent: 1000, limit: 50000, over: 0 }], hidden: [],
  balances: [BAL('Assets:Family:Cash:Aleksey', 'нал Алексея', { RSD: 12510 }, 'cash', 12510),
    BAL('Assets:Family:Cash:Home', 'нал дома', { RSD: 5000, EUR: 749 }, 'cash', 93115),
    BAL('Assets:Family:UniCredit', 'UniCredit', { RSD: 111819, EUR: 13067 }, 'cards', 1649087),
    BAL('Assets:Angelina:PR:Bank', 'счёт салона', { RSD: 98800 }, 'business', 98800),
    BAL('Assets:Family:Receivable', 'нам должны', { RSD: 1000, EUR: 90 }, 'debts', 11588)],
  balances_total: 1754712, empty: ['карта ALTA', 'Walt'], curve: [[1, 0], [28, 200000]], forecast: 214000,
  fresh: { last: '2026-11-28 15:19', now: '2026-11-28T21:33' }, view: 'all',
};
const OCT = { ...NOV, month: '2026-10', date: '2026-10-31', day: 31, days: 31, closed: true };

const navOf = (health, extra = {}) => {
  const n = { pushed: [], renders: 0, gets: [], push(e) { n.pushed.push(e); }, render() { n.renders += 1; },
    health: (m) => (health && health.month === m ? health : null), keep(kind, d) { n.kept = [kind, d.month]; },
    get: async (p) => { n.gets.push(p); return { data: NOV }; }, snapped: () => false, ...extra };
  return n;
};

test('«Здоровье»: остатки — одной строкой с итогом и тем, что он складывает; нажали — экран «Остатки»', () => {
  const n = navOf(NOV);
  const rows = homeBody(view(NOV), NOV, n).flat(Infinity).filter(Boolean).flatMap((x) => all(x, 'nav-row'));
  const row = rows.find((r) => r.getAttribute('data-focus') === 'balances');
  assert.equal(text(one(row, 'nav-title')), 'Остатки');
  assert.equal(text(one(row, 'nav-sub')), 'наличные и карты по курсу НБС, без бизнеса и долгов');
  assert.equal(text(one(row, 'bal-total')), '≈ 1 754 712 RSD');
  row.handlers.click({});
  assert.deepEqual(n.pushed, [{ kind: 'balances', month: '2026-11' }]);
  // закрытый месяц — дата в имени строки; только наличные и карты — без «без …»
  const oct = homeBody(view({ ...OCT, balances: NOV.balances.slice(0, 3) }), OCT, n).flat(Infinity).filter(Boolean)
    .flatMap((x) => all(x, 'nav-row')).find((r) => r.getAttribute('data-focus') === 'balances');
  assert.equal(text(one(oct, 'nav-title')), 'Остатки на 31 октября');
  assert.equal(text(one(oct, 'nav-sub')), 'наличные и карты по курсу НБС');
  // прежний сервер без итога — строка без суммы
  const old = homeBody(view({ ...NOV, balances_total: null }), NOV, n).flat(Infinity).filter(Boolean)
    .flatMap((x) => all(x, 'nav-row')).find((r) => r.getAttribute('data-focus') === 'balances');
  assert.equal(one(old, 'bal-total'), null);
  assert.equal(text(one(old, 'nav-sub')), 'кошельки и счета');
});

test('экран «Остатки»: заголовок, итог словами, группы с плитками, пустые счета; строка открывает «Операции» счёта', () => {
  const n = navOf(NOV);
  const s = moreScreen({ kind: 'balances', month: '2026-11', data: NOV }, n);
  assert.equal(text(one(s, '<h1')), 'Остатки');
  assert.equal(text(one(s, 'bal-sum-line')), 'Наличные и карты сейчас ≈ 1 754 712 RSD');
  assert.equal(text(one(s, 'bal-sum-note')), 'в динарах по курсу НБС; бизнес и долги показаны отдельно и в итог не входят');
  assert.deepEqual(all(s, 'group-label').map(text), ['Наличные', 'Карты и счета', 'Бизнес', 'Долги']);
  assert.equal(all(s, 'tile').length, 5);
  assert.match(text(s), /Пустые счета: карта ALTA, Walt\./);
  assert.match(text(one(s, 'fresh')), /^последняя запись 28 ноября в 15:19/);
  // справка экрана — кнопкой «?», раздел «Остатки»
  const help = all(s, 'help-btn')[0];
  assert.equal(help.getAttribute('data-help'), 'screen:balances');
  const row = all(s, 'bal').find((b) => b.getAttribute('data-focus') === 'bal:Assets:Family:Cash:Home');
  row.handlers.click({});
  const ops = n.pushed[0];
  assert.deepEqual([ops.kind, ops.month, ops.f.account], ['ops', '2026-11', 'Assets:Family:Cash:Home']);
  assert.equal(text(one(moreScreen({ kind: 'balances', month: '2026-10', data: OCT }, navOf(OCT)), '<h1')), 'Остатки на 31 октября');
});

test('«Остатки» — из «Здоровья» в памяти, без запроса; нет в памяти — загрузка «Здоровья» месяца', async () => {
  assert.ok(isMore('balances'));
  const n = navOf(NOV);
  const entry = { kind: 'balances', month: '2026-11' };
  await loadMore(entry, n);
  assert.deepEqual(n.gets, [], 'в памяти — без запроса');
  assert.equal(entry.data, NOV);
  const cold = navOf(null);
  const e2 = { kind: 'balances', month: '2026-11' };
  await loadMore(e2, cold);
  assert.equal(cold.gets.length, 1);
  assert.match(cold.gets[0], /^\/api\/health\?month=2026-11&envelopes=1$/);
  assert.deepEqual(cold.kept, ['health', '2026-11'], 'ответ — в память: шапке «Операций» счёта');
  assert.equal(e2.data, NOV);
});

test('Мак молчит: «Остатки» из снимка — с пометкой, когда снимок сделан; без Мака и снимка — «Остатки приходят с Мака»', () => {
  const n = navOf(NOV, { snapped: (m) => m === '2026-11' });
  const s = moreScreen({ kind: 'balances', month: '2026-11', data: NOV }, n);
  assert.match(text(one(s, 'fresh')), /^снимок из Telegram от 28 ноября, 21:33/);
  assert.equal(offline('balances', false).title, 'Остатки не загрузились');
});

test('адрес ?screen=balances&month= открывает «Остатки» над «Здоровьем» того месяца; «Назад» — на строку «Остатки»', () => {
  const s = startAt('?api=x&screen=balances&month=2026-10', '2026-11-28');
  assert.deepEqual(s.stack, [{ kind: 'health', focus: 'balances' }, { kind: 'balances', month: '2026-10' }]);
  assert.equal(s.month, '2026-10');
});

test('справка: у экрана «Остатки» — свой раздел: что показано и что входит в итог', () => {
  for (const family of [false, true]) {
    const t = topicsFor({ family }).filter((x) => x.group === 'balances').map((x) => x.id);
    assert.deepEqual(t, ['balances', 'balances-sum']);
  }
  const by = (id) => topicsFor({ family: false }).find((t) => t.id === id);
  assert.match(by('balances').q, /«Остатки»/);
  assert.match(by('balances-sum').a, /бизнес и долги/i);
});
