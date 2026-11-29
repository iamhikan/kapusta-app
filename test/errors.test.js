// Ошибки на экране (М2, фаза 6 рефакторинга 11.2026; долг 2026-11-13-miniapp-errors-as-offline): fin ответил отказом —
// его словами; fin ответил ошибкой — «Капуста ошиблась» и «Повторить», без снимка; «Капуста не отвечает» и ссылка на
// снимок «Здоровья» — только когда Мак молчит (сеть, тайм-аут, прокси Funnel без слов fin). Путь — как в приложении:
// fetch -> get -> загрузчик экрана -> экран. Поддельный DOM — fakedom.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { all, one, seen } from './fakedom.js';
import { get } from '../js/api.js';
import { loadOps, newOps, opsScreen } from '../js/screens.js';
import { catsScreen, loadCats, newCats } from '../js/catscreen.js';
import { loadMore, moreScreen } from '../js/more.js';

const BASE = 'https://mac.tail0.ts.net';
const NOBODY = Symbol('тело не JSON');

function fetchOf(status, body) {
  return async (url, opts) => {
    if (status === 'down') throw new TypeError('Failed to fetch');
    if (status === 'hang') {
      return new Promise((_, reject) => opts.signal.addEventListener('abort',
        () => reject(Object.assign(new Error('The operation was aborted.'), { name: 'AbortError' }))));
    }
    return { status, ok: status >= 200 && status < 300, json: async () => {
      if (body === NOBODY) throw new SyntaxError('Unexpected end of JSON input');
      return body;
    } };
  };
}

function navOf(status, body) {
  const fetch = fetchOf(status, body);
  return { today: () => '2026-11-13', accounts: () => [], balanceOf: () => null, queued: () => [], savePeriod() {},
    focus() {}, push() {}, render() {}, limitOf: () => null, noteOf: () => '', problem() {}, snapshot() {}, hasSnap: true,
    get: (path) => get(path, { base: BASE, initData: 'x', fetch, timeout: 20 }) };
}

const button = (tree, text) => all(tree, '<button').find((b) => seen(b) === text) || null;

// что видит человек на «Операциях»: заголовок, текст, мелкая причина, «Повторить», ссылка на снимок
const CASES = [
  ['400: отказ словами fin', 400, { error: 'нет такого лимита' },
    { title: 'Капуста не может это показать', text: 'Нет такого лимита.', small: null, snap: false }],
  ['404: отказ словами fin', 404, { error: 'нет такого адреса' },
    { title: 'Капуста не может это показать', text: 'Нет такого адреса.', small: null, snap: false }],
  ['503 от fin: Капуста ошиблась', 503, { error: 'ledger не грузится' },
    { title: 'Операции не загрузились', text: 'Мак ответил ошибкой при загрузке операций. Нажмите «Повторить» через минуту. Если не пройдёт, закройте Капусту и откройте её из чата заново.',
      small: 'HTTP 503 · ledger не грузится', snap: false }],
  ['500 от fin: Капуста ошиблась', 500, { error: 'сбой' },
    { title: 'Операции не загрузились', text: 'Мак ответил ошибкой при загрузке операций. Нажмите «Повторить» через минуту. Если не пройдёт, закройте Капусту и откройте её из чата заново.',
      small: 'HTTP 500 · сбой', snap: false }],
  ['сеть: Мак молчит', 'down', null,
    { title: 'Операции не загрузились', small: 'запрос не дошёл до Мака (Failed to fetch) · mac.tail0.ts.net', snap: true }],
  ['тайм-аут: Мак молчит', 'hang', null,
    { title: 'Операции не загрузились', small: 'Мак не ответил за 0.02 с · mac.tail0.ts.net', snap: true }],
  ['502 от прокси без слов fin: fin serve лежит', 502, NOBODY,
    { title: 'Операции не загрузились', small: 'HTTP 502 · mac.tail0.ts.net', snap: true }],
];

for (const [what, status, body, want] of CASES) {
  test(`«Операции», ${what}`, async () => {
    const nav = navOf(status, body);
    const entry = newOps('2026-11');
    await loadOps(entry, nav);
    const tree = opsScreen(entry, nav);
    const box = one(tree, 'empty');
    assert.ok(box, 'экран ошибки вместо списка');
    assert.equal(seen(one(box, '<h2')), want.title);
    if (want.text) assert.equal(seen(one(box, '<p')), want.text);
    // S1: Алексею — его шаг и техническая строка (каждая своей строкой)
    const small = one(box, 'detail');
    assert.equal(small ? seen(one(small, 'tech') || small) || null : null, want.small);
    if (want.small) assert.equal(seen(one(small, 'step')), 'Если не пройдёт, проверьте fin serve на Маке.');
    // R-19 (решение 98): отказ fin повтор не исправит — «Повторить» только у ошибки fin и молчания Мака; у отказа в
    // текущем месяце без фильтров кнопки нет: над ошибкой стрелки месяца и «Фильтры» (test/refused.test.js)
    assert.equal(!!button(box, 'Повторить'), want.title !== 'Капуста не может это показать', '«Повторить» — не у отказа');
    assert.equal(!!button(box, 'Открыть снимок «Здоровья»'), want.snap, 'ссылка на снимок — только когда Мак молчит');
    if (!want.snap) assert.doesNotMatch(seen(tree), /не отвечает|Мак спит/);
  });
}

test('«Категории», 503 от fin: «Категории не загрузились», без слов «Мак не ответил» и без снимка', async () => {
  const nav = navOf(503, { error: 'ledger не грузится' });
  const entry = newCats({ kind: 'month', from: '2026-11-01', to: '2026-11-30' });
  await loadCats(entry, nav);
  const text = seen(catsScreen(entry, nav));
  assert.match(text, /Категории не загрузились/);
  assert.doesNotMatch(text, /Мак не ответил|Открыть снимок/);
});

test('«Бюджет», 400 от fin: отказ его словами; «Повторить» — новый запрос', async () => {
  const nav = navOf(400, { error: 'month — ГГГГ-ММ' });
  const entry = { kind: 'budget', month: '2026-1' };
  await loadMore(entry, nav);
  const tree = moreScreen(entry, nav);
  assert.match(seen(tree), /Капуста не может это показать/);
  assert.match(seen(tree), /Month — ГГГГ-ММ\./);
  assert.doesNotMatch(seen(tree), /не отвечает|Истории цены нет/);
});

test('«История цены», 404 «нет такой позиции» — «Истории цены нет»; 400 — отказ словами fin (было: регэксп по «HTTP 404»)', async () => {
  const missing = { kind: 'price', q: { product: 'P1:7' } };
  await loadMore(missing, navOf(404, { error: 'нет такой позиции' }));
  assert.match(seen(moreScreen(missing, navOf(200, {}))), /Истории цены нет/);
  const bad = { kind: 'price', q: { product: 'P1:7' } };
  await loadMore(bad, navOf(400, { error: 'нужны receipt и line, product или kind' }));
  const text = seen(moreScreen(bad, navOf(200, {})));
  assert.match(text, /Нужны receipt и line, product или kind\./);
  assert.doesNotMatch(text, /Истории цены нет|не отвечает/);
});

// М14 (этап 2 фазы 6): следующие 50 не пришли — список на месте, под ним ошибка тем же видом и «Повторить»
const op = (where) => ({ ref: `sms:${where}`, date: '2026-11-10', where, what: '', kind: 'spend', cats: ['продукты'],
  src: 'Freedom', amount: { number: 500, currency: 'RSD' }, rsd: 500, receipt: false, flag: false, by: 'Алексей' });
const page = (where, next = null) => ({ days: [{ date: '2026-11-10', sum: 500, ops: [op(where)] }], count: 2, total: 1000, next });
const press = (el) => el.handlers.click({ target: el, currentTarget: el });
const tick = () => new Promise((r) => setImmediate(r));

for (const [what, fail, title] of [['Капуста ошиблась (503)', [503, { error: 'ledger не грузится' }], 'Операции не загрузились'],
  ['Мак молчит (сеть)', ['down', null], 'Операции не загрузились']]) {
  test(`«Операции»: следующие 50 не пришли, ${what} — список на месте, под ним ошибка тем же видом и «Повторить» (М14)`, async () => {
    const answers = [[200, page('Lidl', '50')], fail, [200, page('Maxi')]];
    const asked = [];
    const nav = navOf(200, {});
    nav.get = (path) => {
      asked.push(path);
      const [status, body] = answers.shift();
      return get(path, { base: BASE, initData: 'x', fetch: fetchOf(status, body), timeout: 20 });
    };
    const entry = newOps('2026-11');
    await loadOps(entry, nav);
    await loadOps(entry, nav, true);
    const tree = opsScreen(entry, nav);
    const text = seen(tree);
    assert.match(text, /Lidl/, 'первые 50 на месте');
    assert.match(text, new RegExp(title));
    assert.equal(one(tree, 'more'), null, 'кнопки «Показать ещё» нет: подгрузка при прокрутке не повторяет запрос сама');
    press(button(tree, 'Повторить'));
    for (let i = 0; i < 5; i += 1) await tick();
    assert.deepEqual(asked.map((x) => /cursor=50/.test(x)), [false, true, true], '«Повторить» — те же следующие 50');
    const after = seen(opsScreen(entry, nav));
    assert.match(after, /Lidl/);
    assert.match(after, /Maxi/);
    assert.doesNotMatch(after, new RegExp(`${title}|Повторить`));
  });
}

// R-22 (ревью 26.11): техническая строка («HTTP 503 · ledger не грузится», «запрос не дошёл до Мака …») Ангелине ничего не даёт.
// Ей — действие: «Если не пройдёт, скажите Алексею.» У Алексея строка остаётся: она для диагностики. Кто смотрит —
// view последнего «Здоровья» (nav.family)
for (const [what, status, body] of [['503 от fin', 503, { error: 'ledger не грузится' }], ['сеть', 'down', null]]) {
  test(`R-22: Ангелине на экране ошибки (${what}) — «Если не пройдёт, скажите Алексею.», не техническая строка`, async () => {
    const nav = { ...navOf(status, body), family: () => true };
    const entry = newOps('2026-11');
    await loadOps(entry, nav);
    const box = one(opsScreen(entry, nav), 'empty');
    assert.equal(seen(one(box, 'detail')), 'Если не пройдёт, скажите Алексею.');
    assert.doesNotMatch(seen(box), /HTTP|TypeError|ts\.net/);
    const mine = { ...navOf(status, body), family: () => false };
    const own = newOps('2026-11');
    await loadOps(own, mine);
    assert.match(seen(one(one(opsScreen(own, mine), 'empty'), 'detail')), /HTTP 503|Failed to fetch/);
  });
}

test('R-22: экран ошибки «Здоровья» (М2) у Ангелины — тоже без технической строки', async () => {
  const { problemScreen } = await import('../js/screens.js');
  const { screen } = await import('../js/api.js');
  const s = screen('fault', 'HTTP 503 · ledger не грузится');
  assert.equal(seen(one(problemScreen(s, { retry() {}, close() {}, family: true }), 'detail')), 'Если не пройдёт, скажите Алексею.');
  assert.equal(seen(one(problemScreen(s, { retry() {}, close() {} }), 'tech')), 'HTTP 503 · ledger не грузится');
});

test('R-22: карточка без Мака — «Операция приходит с Мака», не «Операции приходят»', async () => {
  const { offline } = await import('../js/snapshot.js');
  assert.equal(offline('card', false).title, 'Операция не загрузилась');
  assert.equal(offline('ops', false).title, 'Операции не загрузились');
});

// S9C (остаток R-22, находка 2 повтора 26.11): при первом открытии ответа «Здоровья» ещё нет — вид зрителя страница
// берёт из CloudStorage (ключ view, его кладёт каждый удачный ответ). Вида нет нигде — слова для семьи: техническая
// строка — только тому, про кого известно, что он Алексей (view all). На экране ошибки «Здоровья» — вкладки
// S1 (ревью ui2, P3): вида нет — «скажите Алексею» не пишем (это может быть сам Алексей) и технической строки нет
test('S9C: первое открытие, ошибка «Здоровья» — вид из CloudStorage; вида нет — мелкой строки нет, у Алексея — техническая строка', async () => {
  const { problemScreen } = await import('../js/screens.js');
  const { screen } = await import('../js/api.js');
  const { familyWords, keepView, viewOf } = await import('../js/snapshot.js');
  const items = {};
  const cs = { setItem(k, v, cb) { items[k] = v; cb(null, true); }, getItem(k, cb) { cb(null, items[k] ?? ''); },
    getKeys(cb) { cb(null, Object.keys(items)); } };
  const detail = async (kind, why) => seen(one(problemScreen(screen(kind, why), { retry() {}, close() {},
    family: familyWords(await viewOf(cs)) }), 'detail'));
  for (const [kind, why] of [['fault', 'HTTP 503 · ledger не грузится'], ['down', 'запрос не дошёл до Мака (Load failed) · mac.ts.net']]) {
    assert.equal(await detail(kind, why), '', `вида нет: ${kind}`);
    await keepView(cs, 'family');
    assert.equal(await detail(kind, why), 'Если не пройдёт, скажите Алексею.', `Ангелина: ${kind}`);
    await keepView(cs, 'all');
    assert.equal(await detail(kind, why), `ПодробностиЕсли не пройдёт, проверьте fin serve на Маке.${why}`, `Алексей: ${kind}`);
    delete items.view;
  }
  assert.equal(await viewOf(null), null, 'старый клиент без CloudStorage — вида нет');
});

test('S9C: экран ошибки «Здоровья» — с вкладками; вход не прошёл или чужой — без вкладок', async () => {
  const { problemScreen } = await import('../js/screens.js');
  const { screen } = await import('../js/api.js');
  const page = (kind) => problemScreen(screen(kind, 'HTTP 503 · ledger не грузится'), { retry() {}, close() {} });
  for (const kind of ['down', 'fault', 'refused']) {
    assert.equal(screen(kind).tabs, true, kind);
    assert.ok(page(kind).classes.includes('with-tabs'), `${kind}: место под вкладками`);
  }
  for (const kind of ['outside', 'stale', 'stranger']) {
    assert.equal(screen(kind).tabs, false, kind);
    assert.ok(!page(kind).classes.includes('with-tabs'), kind);
  }
});
