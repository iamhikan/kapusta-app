// Поиск в «Операциях» (этап F): «Недавние» и подсказки из списка месяца, «×», Enter и Escape. Числа придуманы.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { all, one, seen } from './fakedom.js';
import { add, createRecent, drop, suggest } from '../js/recent.js';
import { loadOps, newOps, opsScreen } from '../js/screens.js';

const tick = () => new Promise((r) => setImmediate(r));
const settle = async () => { for (let i = 0; i < 5; i += 1) await tick(); };
const op = (where, cats = ['продукты'], extra = {}) => ({ ref: `r:${where}`, kind: 'spend', where, cats, amount: { number: 100, currency: 'RSD' },
  rsd: 100, src: 'Freedom', flag: false, ...extra });
const PAGE = { days: [{ date: '2026-11-10', sum: 500, ops: [op('Lidl'), op('Lidl'), op('Maxi'), op('Apoteka', ['аптека']), op('Lidl')] }],
  count: 5, total: 500, next: null };

function fakeCloud(seed = {}) {
  const store = { ...seed };
  return { store, getItem: (k, cb) => cb(null, store[k] ?? ''), setItem: (k, v, cb) => { store[k] = v; cb(null, true); },
    getKeys: (cb) => cb(null, Object.keys(store)) };
}

function navOf(recent, reply = PAGE) {
  const nav = { asked: [], focused: [], today: () => '2026-11-26', accounts: () => [], balanceOf: () => null, queued: () => [],
    render() {}, focus: (k) => nav.focused.push(k), push() {}, recent,
    get: async (p) => { nav.asked.push(p); return { data: reply }; } };
  return nav;
}
const loaded = () => { const e = newOps('2026-11'); e.pages = [PAGE]; return e; };
const panel = (tree) => one(tree, 'search-suggest');
const names = (tree) => all(panel(tree), '<button').map((b) => b.attrs['aria-label']);
const input = (tree) => all(tree, '<input')[0];
const button = (tree, label) => all(tree, '<button').find((b) => b.attrs['aria-label'] === label) || null;
const press = (el) => el.handlers.click({ target: el, currentTarget: el });

test('recent: запрос с находками — первым; тот же и его набор по буквам не плодят строк; больше пяти не держим', () => {
  assert.deepEqual(add([], 'Лидл'), ['Лидл']);
  assert.deepEqual(add(['аптека', 'лидл'], 'ЛИДЛ'), ['ЛИДЛ', 'аптека']);
  assert.deepEqual(add(['ли'], 'лид'), ['лид'], 'набор по буквам: «ли» заменено на «лид»');
  assert.deepEqual(add(['лидл'], 'лид'), ['лидл'], 'стёрли букву — прежний запрос остаётся');
  assert.deepEqual(add([], ' а '), [], 'меньше двух знаков не запоминаем');
  assert.equal(add(['1a', '2b', '3c', '4d', '5e'], 'новый').length, 5);
  assert.deepEqual(drop(['лидл', 'аптека'], 'лидл'), ['аптека']);
});

test('suggest: чаще всего встречающиеся места и категории месяца; уже в «Недавних» не повторяем', () => {
  const s = suggest([PAGE], ['maxi']);
  assert.deepEqual(s, ['Lidl', 'Apoteka', 'продукты', 'аптека']);
});

test('recent хранит запросы в CloudStorage; после перезапуска читает их; испорченное значение — пусто', async () => {
  const cs = fakeCloud();
  const r = createRecent(cs);
  await r.ready;
  r.remember('лидл');
  r.remember('аптека');
  await settle();
  const again = createRecent(cs);
  await again.ready;
  assert.deepEqual(again.list, ['аптека', 'лидл']);
  again.forget('аптека');
  await settle();
  assert.deepEqual(JSON.parse(cs.store.recent_q), ['лидл']);
  const bad = createRecent(fakeCloud({ recent_q: '{не json' }));
  await bad.ready;
  assert.deepEqual(bad.list, []);
  const none = createRecent(null);
  await none.ready;
  none.remember('лидл');
  assert.deepEqual(none.list, ['лидл'], 'без CloudStorage — до закрытия страницы');
});

test('пустое поле: «Недавние» и «Попробуйте» — кнопками со словами диктору; у недавнего есть «Убрать»', async () => {
  const recent = createRecent(fakeCloud());
  recent.remember('лидл');
  const tree = opsScreen(loaded(), navOf(recent));
  assert.deepEqual(names(tree), ['Искать: лидл', 'Убрать из недавних: лидл', 'Искать: Lidl', 'Искать: Maxi']);
  assert.match(seen(panel(tree)), /Недавние/);
  assert.match(seen(panel(tree)), /Попробуйте/);
  assert.equal(panel(tree).getAttribute('hidden'), null);
});

test('набран текст — подсказок нет; «×» есть только у непустого поля', () => {
  const e = loaded();
  e.typed = 'лид';
  const tree = opsScreen(e, navOf(createRecent(null)));
  assert.notEqual(panel(tree).getAttribute('hidden'), null);
  assert.equal(button(tree, 'Очистить поиск').getAttribute('hidden'), null);
  assert.notEqual(button(opsScreen(loaded(), navOf(createRecent(null))), 'Очистить поиск').getAttribute('hidden'), null,
    'у пустого поля «×» скрыт');
});

test('нажали «Недавние» — запрос идёт сразу: поле заполнено, список грузится', async () => {
  const recent = createRecent(null);
  recent.remember('лидл');
  const e = loaded();
  const nav = navOf(recent);
  press(button(opsScreen(e, nav), 'Искать: лидл'));
  await settle();
  assert.equal(e.f.q, 'лидл');
  assert.equal(e.typed, 'лидл');
  assert.match(nav.asked[0], /q=%D0%BB%D0%B8%D0%B4%D0%BB/);
});

test('«Убрать из недавних» убирает строку и оставляет фокус на экране', () => {
  const recent = createRecent(null);
  recent.remember('лидл');
  recent.remember('аптека');
  const nav = navOf(recent);
  press(button(opsScreen(loaded(), nav), 'Убрать из недавних: лидл'));
  assert.deepEqual(recent.list, ['аптека']);
  assert.ok(nav.focused.length > 0, 'фокус не теряется в BODY');
});

test('«×» стирает запрос и грузит список заново', async () => {
  const e = loaded();
  e.f.q = 'лидл';
  const nav = navOf(createRecent(null));
  press(button(opsScreen(e, nav), 'Очистить поиск'));
  await settle();
  assert.equal(e.f.q, '');
  assert.equal(e.typed, '');
  assert.doesNotMatch(nav.asked[0], /q=/);
  assert.ok(nav.focused.includes('ops-q'), 'фокус возвращается в поле');
});

test('Enter ищет сразу, не ждёт паузы набора; Escape с текстом стирает, без текста — фокус остаётся', async () => {
  const e = loaded();
  const nav = navOf(createRecent(null));
  const field = input(opsScreen(e, nav));
  field.value = 'сыр';
  field.handlers.input({ target: field });
  let prevented = 0;
  field.handlers.keydown({ key: 'Enter', target: field, preventDefault() { prevented += 1; } });
  await settle();
  assert.equal(e.f.q, 'сыр');
  assert.match(nav.asked[0], /q=/);
  assert.equal(prevented, 1);
  const f2 = input(opsScreen(e, nav));
  f2.value = 'сыр';
  let blurred = 0;
  f2.blur = () => { blurred += 1; };
  f2.handlers.keydown({ key: 'Escape', target: f2, preventDefault() {}, stopPropagation() {} });
  await settle();
  assert.equal(e.f.q, '');
  assert.equal(blurred, 0, 'первый Escape стирает');
  f2.value = '';
  f2.handlers.keydown({ key: 'Escape', target: f2, preventDefault() {}, stopPropagation() {} });
  assert.equal(blurred, 0, 'T2: второй — фокус остаётся в поле, не уходит в BODY');
});

test('запрос с находками запоминается; запрос без находок — нет', async () => {
  const recent = createRecent(null);
  const e = newOps('2026-11');
  e.f.q = 'лидл';
  await loadOps(e, navOf(recent));
  assert.deepEqual(recent.list, ['лидл']);
  const e2 = newOps('2026-11');
  e2.f.q = 'zzzqq';
  await loadOps(e2, navOf(recent, { days: [], count: 0, total: 0, next: null }));
  assert.deepEqual(recent.list, ['лидл']);
});

// S2 (критика ui2: статус 3): после запроса — сколько нашлось и на какую сумму, глазами и для диктора (#say)
test('S2 поиск: после запроса видно и объявляется «12 операций · 4 560 RSD» из count и total ответа', () => {
  const e = newOps('2026-11');
  e.f.q = 'лидл';
  e.pages = [{ ...PAGE, count: 12, total: 4560 }];
  const t = opsScreen(e, navOf(null));
  const line = one(t, 'found');
  assert.ok(line);
  assert.equal(seen(line).replace(/ /g, ' '), '12 операций · 4 560 RSD · в ноябре');
  assert.equal(line.attrs['data-say'].replace(/ /g, ' '), '12 операций · 4 560 RSD · в ноябре');
  e.pages = [{ ...PAGE, count: 1, total: 100 }];
  assert.match(seen(one(opsScreen(e, navOf(null)), 'found')), /^1 операция · 100\sRSD · в ноябре$/);
});

test('S2 поиск: без запроса строки итога нет; ничего не нашли — объявляет пустой экран, не строка итога', () => {
  const e = loaded();
  assert.equal(one(opsScreen(e, navOf(null)), 'found'), null);
  e.f.q = 'нет такого';
  e.pages = [{ days: [], count: 0, total: 0, next: null }];
  const t = opsScreen(e, navOf(null));
  assert.equal(one(t, 'found'), null);
  assert.match(one(t, 'empty').attrs['data-say'], /ничего нет/);
});

test('S2 фильтры: чип «Только переводы» с aria-pressed; «Показать · N фильтров», пока число находок неизвестно', () => {
  const e = loaded();
  const chip = all(opsScreen(e, navOf(null)), '<button').find((b) => b.attrs['data-focus'] === 'transfers');
  assert.equal(seen(chip), 'Только переводы');
  assert.equal(chip.attrs['aria-pressed'], 'false');
  e.sheet = true;
  e.draft = { ...e.f, account: 'Assets:Family:Cash:Aleksey:RSD', flag: true };
  const show = all(opsScreen(e, navOf(null)), '<button').find((b) => b.attrs['data-focus'] === 'sheet:show');
  assert.match(seen(show).replace(/ /g, ' '), /^Показать · 2 фильтра$/);
});

test('K1: «Только переводы» — полное имя для диктора и текст; короткая подпись «Переводы» для узкого окна', () => {
  const e = loaded();
  const chip = all(opsScreen(e, navOf(null)), '<button').find((b) => b.attrs['data-focus'] === 'transfers');
  assert.equal(chip.getAttribute('aria-label'), 'Только переводы');
  const short = all(chip, '<span').find((s) => s.classes.includes('chip-short'));
  assert.ok(short && short.attrs['aria-hidden'] === 'true');
});

test('K1: окно ≤ 240 px — «Фильтры» и «Переводы» в одном ряду, поиск на всю ширину (CSS)', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  const block = css.slice(css.indexOf('/* K1 */'));
  assert.match(block, /max-width: 240px/);
  assert.match(block, /\.toolbar > \.chips\.wrap \{[^}]*display: contents/);
  assert.match(block, /\.chip-full \{ display: none/);
});
