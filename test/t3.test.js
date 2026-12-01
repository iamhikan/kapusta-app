// T3 (ревью ui2, раунд 4: справка 3, восстановление 3, язык 3): справка открывается ответом, а не списком; ответ
// кончается «Что делать:»; «Все вопросы» — раскрытиями по экранам; ошибка говорит, что не загрузилось и что делать,
// а технические слова — только под «Подробности» у Алексея; эмодзи в тексте диктору — словами.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { all, heard, one, seen } from './fakedom.js';
import { helpSheet, reveal, topicsFor } from '../js/help.js';
import { get } from '../js/api.js';
import { loadOps, newOps, opsScreen, problemScreen } from '../js/screens.js';
import { screen } from '../js/api.js';

const sheetOf = (o = {}) => helpSheet({ family: false, topic: null, q: '', close() {}, query() {}, ...o });
const body = (s) => one(s, 'help-body');

test('открыли на теме: её ответ первым, выделен, с «Что делать:»; ниже «Все вопросы» без повтора', () => {
  const s = sheetOf({ topic: 'over' });
  const first = body(s).kids[0];
  assert.ok(first.classes.includes('help-pick'));
  assert.equal(first.attrs['aria-current'], 'true');
  assert.match(seen(first), /Что делать, если лимит или месяц «сверх N»\?/);
  assert.match(seen(first), /Что делать: посмотрите самые большие траты лимита: нажмите на строку\./);
  assert.ok(one(s, 'help-all'), 'раздел «Все вопросы»');
  assert.match(seen(one(s, 'help-all').kids[0]), /Все вопросы/);
  const dup = all(s, 'help-item').filter((i) => i.attrs['data-help-item'] === 'over');
  assert.equal(dup.length, 1);
  assert.equal(dup[0].hidden, true, 'в группе ниже ответ не повторяется');
});

test('«Все вопросы» — раскрытие на экран; на теме закрыты, на «?» экрана открыт только его раздел', () => {
  const groups = (s) => all(s, '<details');
  const closed = groups(sheetOf({ topic: 'over' }));
  assert.ok(closed.length >= 4);
  assert.ok(closed.every((d) => !('open' in d.attrs)));
  assert.ok(closed.every((d) => one(d, '<summary')));
  const ops = groups(sheetOf({ topic: 'screen:ops' }));
  assert.deepEqual(ops.filter((d) => 'open' in d.attrs).map((d) => d.attrs['data-help-group']), ['ops']);
  assert.equal(one(sheetOf({ topic: 'screen:ops' }), 'help-pick'), null);
});

test('поиск открывает все разделы и ищет по всем вопросам, ответ с темы — тоже', () => {
  const s = sheetOf({ topic: 'over' });
  const input = all(s, '<input')[0];
  input.value = 'резерв';
  input.handlers.input({ target: input });
  const ds = all(s, '<details');
  assert.ok(ds.filter((d) => !d.hidden).every((d) => 'open' in d.attrs));
  assert.equal(one(s, 'help-pick').hidden, true);
  assert.ok(all(s, 'help-item').some((i) => i.attrs['data-help-item'] === 'reserve' && !i.hidden));
  input.value = '';
  input.handlers.input({ target: input });
  assert.equal(one(s, 'help-pick').hidden, false);
  assert.ok(all(s, '<details').every((d) => !('open' in d.attrs)));
});

test('reveal: фокус на вопросе выделенного ответа', () => {
  const s = sheetOf({ topic: 'over' });
  let focused = null;
  const q = one(one(s, 'help-pick'), '<h3');
  q.focus = () => { focused = q; };
  const pick = one(s, 'help-pick');
  pick.querySelector = (sel) => (sel === 'h3' ? q : null);
  pick.scrollIntoView = () => {};
  const root = { querySelector: (sel) => (sel === '[data-help-pick="over"]' ? pick : null) };
  reveal(root, 'over');
  assert.equal(focused, q);
});

test('«Что делать:» — у тем с действием; у Ангелины без ПР, налогов и дохода; без длинных тире', () => {
  for (const family of [false, true]) {
    const ts = topicsFor({ family });
    const withDo = ts.filter((t) => t.do);
    assert.ok(withDo.length >= 10, `${withDo.length}`);
    for (const t of withDo) {
      assert.doesNotMatch(t.do, /—/, t.id);
      if (family) assert.doesNotMatch(t.do, /ПР\b|налог|доход/i, t.id);
    }
  }
});

test('эмодзи в справке — для глаз; диктор слышит слова', () => {
  const s = sheetOf({ topic: 'marks' });
  const said = heard(one(s, 'help-pick'));
  assert.doesNotMatch(said, /🔁|📌/);
  assert.match(said, /значок регулярной траты/);
  assert.ok(all(s, '<span').some((e) => e.attrs['aria-hidden'] === 'true' && e.kids.includes('🔁')));
});

test('легенда значков над «Операциями» — слова диктору, значки только глазам', () => {
  const op = { ref: 'add:1', date: '2026-11-12', where: 'Claude', kind: 'spend', cats: ['подписки'], src: 'UniCredit', regular: true,
    mandatory: false, amount: { number: 22000, currency: 'RSD' }, rsd: 22000, receipt: false, source: '', by: 'Алексей' };
  const entry = { ...newOps('2026-11'), pages: [{ days: [{ date: '2026-11-12', sum: 22000, ops: [op] }], total: 22000, count: 1, next: null }] };
  const hint = one(opsScreen(entry, { ...navOf(200, {}), marksHidden: () => false }), 'marks-hint');
  const said = heard(hint).replace(/\s+/g, ' ');
  assert.doesNotMatch(said, /🔁|📌/);
  assert.match(said, /регулярная/);
  assert.ok(all(hint, '<span').some((e) => e.attrs['aria-hidden'] === 'true' && e.kids.join('').includes('🔁')));
});

// ошибки
const BASE = 'https://mac.tail0.ts.net';
const navOf = (status, body_) => ({ today: () => '2026-11-13', accounts: () => [], balanceOf: () => null, queued: () => [], savePeriod() {},
  focus() {}, push() {}, render() {}, limitOf: () => null, noteOf: () => '', problem() {}, snapshot() {}, hasSnap: true,
  get: (path) => get(path, { base: BASE, initData: 'x', timeout: 20, fetch: async () => {
    if (status === 'down') throw new TypeError('Failed to fetch');
    return { status, ok: false, json: async () => body_ };
  } }) });
const SYSTEM = /fin serve|HTTP|Failed|TypeError|ts\.net|ledger|Funnel/;

test('ошибка Капусты: что не загрузилось, что делать; техника только под «Подробности» у Алексея', async () => {
  const nav = { ...navOf(503, { error: 'ledger не грузится' }), family: () => false };
  const entry = newOps('2026-11');
  await loadOps(entry, nav);
  const box = one(opsScreen(entry, nav), 'empty');
  assert.equal(seen(one(box, '<h2')), 'Операции не загрузились');
  const main = seen(one(box, '<p'));
  assert.match(main, /Повторить/);
  assert.doesNotMatch(main, SYSTEM);
  const more = one(box, '<details');
  assert.ok(more, 'раскрытие');
  assert.equal(seen(one(more, '<summary')), 'Подробности');
  assert.match(seen(more), /HTTP 503 · ledger не грузится/);
  assert.match(seen(more), /fin serve/);
  assert.equal(all(box, '<p').filter((p) => SYSTEM.test(seen(p))).length, 0);
});

test('Мак молчит: что не загрузилось, «Повторить» и снимок, техника в «Подробностях»', async () => {
  const nav = { ...navOf('down'), family: () => false };
  const entry = newOps('2026-11');
  await loadOps(entry, nav);
  const box = one(opsScreen(entry, nav), 'empty');
  assert.equal(seen(one(box, '<h2')), 'Операции не загрузились');
  const main = seen(one(box, '<p'));
  assert.match(main, /Мак не ответил/);
  assert.match(main, /Повторить/);
  assert.doesNotMatch(main, SYSTEM);
  assert.match(seen(one(box, '<details')), /Failed to fetch/);
});

test('Ангелина: ни «Подробностей», ни технических слов', async () => {
  for (const [st, b] of [[503, { error: 'ledger не грузится' }], ['down', null]]) {
    const nav = { ...navOf(st, b), family: () => true };
    const entry = newOps('2026-11');
    await loadOps(entry, nav);
    const box = one(opsScreen(entry, nav), 'empty');
    assert.equal(one(box, '<details'), null);
    assert.doesNotMatch(seen(box), SYSTEM);
    assert.doesNotMatch(seen(box), /Подробности/);
    assert.match(seen(box), /скажите Алексею/);
  }
});

test('экран ошибки «Здоровья»: что не загрузилось, без системных слов в тексте', () => {
  for (const kind of ['down', 'fault']) {
    const s = screen(kind, 'HTTP 503 · x');
    assert.equal(s.title, 'Здоровье не загрузилось');
    assert.doesNotMatch(s.text, SYSTEM);
    assert.match(s.text, /Повторить/);
    const box = problemScreen(s, { retry() {}, close() {}, family: false });
    assert.equal(seen(one(box, '<summary')), 'Подробности');
    const fam = problemScreen(s, { retry() {}, close() {}, family: true });
    assert.equal(one(fam, '<details'), null);
    assert.doesNotMatch(seen(fam), /HTTP|fin serve/);
  }
});

// A11y: кольцо следует форме и лежит внутри листа
const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
test('кольцо фокуса в листе справки — по форме и внутри, не обрезается краем', () => {
  assert.match(css, /\.help-sheet :focus-visible[^{]*\{[^}]*outline-offset: -\d+px/);
  assert.match(css, /\.help-body\s*\{[^}]*padding/);
  assert.match(css, /\.help-sheet :focus-visible[^{]*\{[^}]*border-radius/);
});

// X3 (критика раунда 9: справка открывалась с карточкой под липкой шапкой): прокрутка считается по высоте шапки
test('reveal: заголовок ответа — под липкой шапкой листа, а не под ней', () => {
  const q = { focus() {} };
  const pick = { querySelector: () => q, getBoundingClientRect: () => ({ top: 300 }) };
  const head = { getBoundingClientRect: () => ({ top: 100, bottom: 260, height: 160 }) };
  const sheet = { scrollTop: 50, getBoundingClientRect: () => ({ top: 100 }) };
  const root = { querySelector: (sel) => ({ '[data-help-pick="over"]': pick, '.help-sheet': sheet, '.help-head': head })[sel] || null };
  reveal(root, 'over');
  // карточка была на 40 px ниже низа шапки (300 − 260); должна встать на отступ 8 px под шапкой
  assert.equal(sheet.scrollTop, 50 + 40 - 8);
});

test('reveal: карточка выше шапки — прокрутка возвращается вверх, не уходит в минус', () => {
  const q = { focus() {} };
  const pick = { querySelector: () => q, getBoundingClientRect: () => ({ top: 120 }) };
  const head = { getBoundingClientRect: () => ({ top: 100, bottom: 330, height: 230 }) };   // шапка в две строки на 195 px
  const sheet = { scrollTop: 10, getBoundingClientRect: () => ({ top: 100 }) };
  const root = { querySelector: (sel) => ({ '[data-help-pick="over"]': pick, '.help-sheet': sheet, '.help-head': head })[sel] || null };
  reveal(root, 'over');
  assert.equal(sheet.scrollTop, 0);
});

test('справка: группа «Быстрые клавиши» называет Esc и Alt+←', () => {
  const t = topicsFor({ family: false }).find((x) => x.group === 'keys' && /Esc/.test(x.a));
  assert.ok(t);
  assert.match(t.a, /Alt\+←/);
});
