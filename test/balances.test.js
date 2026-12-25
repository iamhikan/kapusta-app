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

// Алексей 29.11.2026: общий итог остатков на «Здоровье» не говорит о месяце и лимитах — он только на экране «Остатки»;
// на «Здоровье» — строка «Все остатки» без суммы
test('«Здоровье»: строка «Все остатки» — без итога; нажали — экран «Остатки» с итогом', () => {
  const n = navOf(NOV);
  const rows = homeBody(view(NOV), NOV, n).flat(Infinity).filter(Boolean).flatMap((x) => all(x, 'nav-row'));
  const row = rows.find((r) => r.getAttribute('data-focus') === 'balances');
  assert.equal(text(one(row, 'nav-title')), 'Все остатки');
  assert.equal(text(one(row, 'nav-sub')), 'все кошельки и счета, итог');
  assert.equal(one(row, 'bal-total'), null, 'итога на «Здоровье» нет');
  assert.doesNotMatch(text(row), /1 754 712/);
  row.handlers.click({});
  assert.deepEqual(n.pushed, [{ kind: 'balances', month: '2026-11' }]);
  // закрытый месяц — дата в имени строки
  const oct = homeBody(view(OCT), OCT, n).flat(Infinity).filter(Boolean)
    .flatMap((x) => all(x, 'nav-row')).find((r) => r.getAttribute('data-focus') === 'balances');
  assert.equal(text(one(oct, 'nav-title')), 'Все остатки на 31 октября');
});

// Алексей 29.11.2026 (макет одобрен): под лимитами — деньги месяца без перехода: нал Алексея, нал Ангелины, UniCredit,
// только динары. Строка открывает «Операции» счёта за месяц, как на экране «Остатки»
const ANGELINA_CASH = BAL('Assets:Family:Cash:Angelina', 'нал Ангелины', { RSD: 8300, EUR: 20 }, 'cash', 10644);
const WITH_ANGELINA = { ...NOV, balances: [...NOV.balances.slice(0, 2), ANGELINA_CASH, ...NOV.balances.slice(2)] };
const homeOf = (hh, n = navOf(hh)) => homeBody(view(hh), hh, n).flat(Infinity).filter(Boolean);
const walletsOf = (hh, n) => homeOf(hh, n).find((x) => x.getAttribute && /\bwallets\b/.test(x.getAttribute('class') || ''));

test('«Здоровье»: под лимитами — «Наличные и карта»: нал Алексея, нал Ангелины, UniCredit в динарах', () => {
  const n = navOf(WITH_ANGELINA);
  const body = homeOf(WITH_ANGELINA, n);
  const at = (cls) => body.findIndex((x) => x.getAttribute && new RegExp(`\\b${cls}\\b`).test(x.getAttribute('class') || ''));
  assert.ok(at('wallets') > at('limits-list'), 'под лимитами');
  assert.ok(at('wallets') < at('rows'), 'над «Бюджетом» и «Все остатки»');
  const head = body[at('wallets') - 1];
  assert.equal(text(one(head, '<h2')), 'Наличные и карта');
  const box = walletsOf(WITH_ANGELINA, n);
  const rows = all(box, 'bal');
  assert.deepEqual(rows.map((r) => text(one(r, 'grow'))), ['Нал Алексея', 'Нал Ангелины', 'UniCredit']);
  // только динары: евро UniCredit и нала — на экране «Остатки»; нал дома, салон, долги — тоже там
  assert.deepEqual(rows.map((r) => text(one(r, 'bal-amounts'))), ['12 510 RSD', '8 300 RSD', '111 819 RSD']);
  assert.equal(all(box, 'tile').length, 3);
  rows[2].handlers.click({});
  const ops = n.pushed[0];
  assert.deepEqual([ops.kind, ops.month, ops.f.account], ['ops', '2026-11', 'Assets:Family:UniCredit']);
});

test('«Наличные и карта»: у прошлого месяца — дата; счёта нет в остатках — строки нет; динаров нет — 0 RSD', () => {
  const octHead = homeOf({ ...WITH_ANGELINA, ...OCT, balances: WITH_ANGELINA.balances })
    .find((x) => x.getAttribute && /section-head/.test(x.getAttribute('class') || '') && /Наличные/.test(text(x)));
  assert.equal(text(one(octHead, '<h2')), 'Наличные и карта на 31 октября');
  // нала Ангелины нет (пустой счёт), у UniCredit только евро
  const only = { ...NOV, balances: [NOV.balances[0], BAL('Assets:Family:UniCredit', 'UniCredit', { EUR: 100 }, 'cards', 11700)] };
  const rows = all(walletsOf(only), 'bal');
  assert.deepEqual(rows.map((r) => text(one(r, 'grow'))), ['Нал Алексея', 'UniCredit']);
  assert.equal(text(one(rows[1], 'bal-amounts')), '0 RSD');
  // ни одного из трёх счетов — блока нет
  assert.equal(walletsOf({ ...NOV, balances: [NOV.balances[3]] }), undefined);
});

// Алексей 07.12.2026: «Все остатки» стояла под «Бюджетом» отдельной карточкой — от главных остатков её отделяла строка
// про план. Теперь «Все остатки» — последняя строка карточки «Наличные и карта»: продолжение списка счетов. Блока нет —
// строка остаётся в карточке коротких строк
const navRows = (el) => all(el, 'nav-row').map((r) => r.getAttribute('data-focus'));
const rowsCard = (hh) => homeOf(hh).find((x) => x.getAttribute && /\brows\b/.test(x.getAttribute('class') || ''));

test('«Все остатки» — последняя строка «Наличных и карты», не под «Бюджетом»', () => {
  const n = navOf(WITH_ANGELINA);
  const box = walletsOf(WITH_ANGELINA, n);
  const kids = box.kids.filter((x) => x && x.getAttribute);
  const last = kids.at(-1);
  assert.equal(last.getAttribute('data-focus'), 'balances', 'последняя строка карточки');
  assert.equal(text(one(last, 'nav-title')), 'Все остатки');
  assert.equal(all(box, 'bal').length, 3, 'три счёта — над ней');
  assert.deepEqual(navRows(rowsCard(WITH_ANGELINA)), ['budget'], 'в карточке коротких строк её нет');
  last.handlers.click({});
  assert.deepEqual(n.pushed, [{ kind: 'balances', month: '2026-11' }]);
  // ни одного из трёх счетов — «Наличных и карты» нет, «Все остатки» — под «Бюджетом», как раньше
  const bare = { ...NOV, balances: [NOV.balances[3]] };
  assert.deepEqual(navRows(rowsCard(bare)), ['budget', 'balances']);
  // месяц без нормы (решение 81): ни «Бюджета», ни скрытых лимитов — пустой карточки нет
  const unrated = { ...WITH_ANGELINA, norm: null, limits: [], hidden: [] };
  assert.equal(rowsCard(unrated), undefined);
  assert.equal(navRows(walletsOf(unrated)).at(-1), 'balances');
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
  // Алексей 29.11.2026: на «Здоровье» — три счёта в динарах, остальное и итог — «Все остатки»
  assert.match(by('balances').a, /«Наличные и карта»/);
  assert.match(by('balances').a, /«Все остатки»/);
});

// Алексей 26.12.2026: «Нам должны · 800 RSD · −10 €» — долги разных людей в одной строке вычитались, понять нельзя.
// Сервер шлёт две строки группы «Долги» — «нам должны» и «мы должны» (side), у каждой — люди (people); строка
// показывает итог справа и людей под именем; обе открывают «Операции» счёта долгов; в фильтре счетов — один чип «долги»
const DEBTS = [
  { ...BAL('Assets:Family:Receivable', 'нам должны', { RSD: 800 }, 'debts', 800), side: 'owed',
    people: [{ name: 'Юля', amounts: { RSD: 500 } }, { name: 'Лиза', amounts: { RSD: 300 } }] },
  { ...BAL('Assets:Family:Receivable', 'мы должны', { EUR: 10 }, 'debts', -1172), side: 'owe',
    people: [{ name: 'Саня', amounts: { EUR: 10 } }] }];
const SPLIT = { ...NOV, balances: [...NOV.balances.slice(0, 4), ...DEBTS] };

test('«Долги»: «Нам должны» и «Мы должны» — по строке, люди с суммами под именем; обе открывают долги', () => {
  const n = navOf(SPLIT);
  const s = moreScreen({ kind: 'balances', month: '2026-11', data: SPLIT }, n);
  const rows = all(s, 'bal').filter((b) => b.getAttribute('data-focus').startsWith('bal:Assets:Family:Receivable'));
  assert.deepEqual(rows.map((r) => r.getAttribute('data-focus')),
    ['bal:Assets:Family:Receivable:owed', 'bal:Assets:Family:Receivable:owe']);
  assert.deepEqual(rows.map((r) => text(one(r, 'bal-name'))), ['Нам должны', 'Мы должны']);
  assert.deepEqual(rows.map((r) => all(r, 'bal-person').map(text)), [['Юля · 500 RSD', 'Лиза · 300 RSD'], ['Саня · 10 €']]);
  assert.deepEqual(rows.map((r) => text(one(r, 'bal-amounts'))), ['800 RSD', '10 €']);
  rows[1].handlers.click({});
  assert.equal(n.pushed[0].f.account, 'Assets:Family:Receivable');
  assert.deepEqual(view(SPLIT).accounts.filter(([, a]) => a === 'Assets:Family:Receivable'), [['долги', 'Assets:Family:Receivable']]);
});
