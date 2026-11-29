// Справка (U2): лист с ответами по экранам, термины-кнопки [data-help], «?» в шапках, подсказка о значках вместо
// постоянной карточки. Поддельный DOM — fakedom.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { all, one, seen } from './fakedom.js';
import { TOPIC_IDS, bind, helpButton, helpSheet, restore, term, topicsFor } from '../js/help.js';
import { opsScreen } from '../js/screens.js';

const press = (el) => el.handlers.click({ target: el, currentTarget: el });
const text = (el) => seen(el).replace(/\s+/g, ' ');

test('у всех зафиксированных тем есть вопрос и ответ из 1–3 предложений', () => {
  const all_ = topicsFor({ family: false });
  for (const id of TOPIC_IDS) {
    const t = all_.find((x) => x.id === id);
    assert.ok(t, id);
    assert.ok(t.q.endsWith('?'), id);
    assert.ok(t.a.split(/[.!?](?:\s|$)/).filter(Boolean).length <= 3, `${id}: ${t.a}`);
  }
});

// R1: слово зоны «сверх дохода» сервер показывает и Ангелине — вопрос о нём называет его; в ответах дохода нет
test('Ангелине тема «income» и слова про ПР, налоги и доход не показываются', () => {
  const fam = topicsFor({ family: true });
  assert.ok(!fam.some((t) => t.id === 'income'));
  assert.ok(topicsFor({ family: false }).some((t) => t.id === 'income'));
  for (const t of fam) assert.doesNotMatch(`${t.q.replace('«сверх дохода»', '')} ${t.a}`, /ПР\b|налог|доход/i, t.id);
});

// R1 (ревью ui2: язык 2; детектор — 30 длинных тире в справке): ответы — словами семьи, без тире-связок и без слов учёта
test('R1: справка — без длинных тире-связок и без «только то, что сверх нормы», «перебор», «посчитала»', () => {
  for (const family of [false, true]) {
    const all_ = topicsFor({ family }).map((t) => `${t.q} ${t.a}`).join(' ');
    assert.equal((all_.match(/—/g) || []).length, 0, family ? 'Ангелина' : 'Алексей');
    assert.doesNotMatch(all_, /только то, что сверх нормы|перебор|посчитала|на столько меньше/);
  }
});

test('лист: диалог, заголовок группы на каждую группу, поле поиска, закрытие', () => {
  let closed = 0;
  const sheet = helpSheet({ family: false, topic: 'norm', q: '', close: () => { closed += 1; }, query() {} });
  const dialog = one(sheet, 'sheet');
  assert.equal(dialog.attrs.role, 'dialog');
  assert.equal(dialog.attrs['aria-modal'], 'true');
  assert.ok(dialog.attrs['aria-label']);
  assert.ok(all(sheet, '<details').length >= 3, 'разделы по экранам');
  assert.ok(all(sheet, '<input')[0].attrs['aria-label']);
  press(all(sheet, 'help-close')[0]);
  assert.equal(closed, 1);
  sheet.handlers.click({ target: sheet, currentTarget: sheet });
  assert.equal(closed, 2, 'нажатие мимо закрывает');
});

test('поиск: подстрока по вопросу и ответу, пустой результат — сообщение', () => {
  const sheet = helpSheet({ family: false, topic: null, q: '', close() {}, query() {} });
  const input = all(sheet, '<input')[0];
  const shown = () => all(sheet, 'help-item').filter((i) => !i.hidden).length;
  const total = shown();
  assert.ok(total >= TOPIC_IDS.length - 1);
  input.value = 'резерв';
  input.handlers.input({ target: input });
  assert.ok(shown() > 0 && shown() < total);
  assert.equal(one(sheet, 'help-empty').hidden, true);
  input.value = 'квазар';
  input.handlers.input({ target: input });
  assert.equal(shown(), 0);
  assert.equal(one(sheet, 'help-empty').hidden, false);
  assert.match(one(sheet, 'help-empty').textContent, /Ничего не нашли по «квазар»/);
});

test('лист с готовым запросом сразу отфильтрован', () => {
  const sheet = helpSheet({ family: false, topic: null, q: 'квазар', close() {}, query() {} });
  assert.equal(all(sheet, 'help-item').filter((i) => !i.hidden).length, 0);
});

test('term — кнопка-слово с data-help; «?» — кнопка «Справка» с data-help экрана', () => {
  const t = term('norm', 'норма');
  assert.deepEqual([t.tag, t.attrs.type, t.attrs.class, t.attrs['data-help']], ['button', 'button', 'term', 'norm']);
  const b = helpButton('health');
  assert.equal(b.attrs['aria-label'], 'Справка');
  assert.equal(b.attrs['data-help'], 'screen:health');
});

test('делегат: клик и Enter/Space по [data-help] открывают лист на теме; прочее — нет', () => {
  const calls = [];
  const doc = { on: {}, addEventListener(ev, fn) { this.on[ev] = fn; } };
  bind(doc, (topic, trigger) => calls.push([topic, trigger.topic]));
  const el = { getAttribute: (k) => ({ 'data-help': 'over' })[k] ?? null, closest: () => el, tagName: 'SPAN' };
  const other = { closest: () => null, getAttribute: () => null };
  doc.on.click({ target: el, preventDefault() {} });
  doc.on.click({ target: other });
  assert.deepEqual(calls, [['over', 'over']]);
  let prevented = 0;
  doc.on.keydown({ key: 'Enter', target: el, preventDefault() { prevented += 1; } });
  doc.on.keydown({ key: ' ', target: el, preventDefault() { prevented += 1; } });
  doc.on.keydown({ key: 'a', target: el, preventDefault() {} });
  assert.equal(calls.length, 3);
  assert.equal(prevented, 2);
  // у настоящей кнопки Enter и Space дают click сами — делегат их не дублирует
  const btn = { ...el, tagName: 'BUTTON' };
  btn.closest = () => btn;
  doc.on.keydown({ key: 'Enter', target: btn, preventDefault() {} });
  assert.equal(calls.length, 3);
});

test('закрытие возвращает фокус на кнопку, что открыла лист', () => {
  const focused = [];
  const mk = (n) => ({ focus: (o) => focused.push([n, o]) });
  const [a, b] = [mk('a'), mk('b')];
  const root = { querySelectorAll: (sel) => (sel === '[data-help="norm"]' ? [a, b] : []) };
  restore(root, { topic: 'norm', index: 1 });
  assert.deepEqual(focused, [['b', { preventScroll: true }]]);
});

// подсказка о значках вместо карточки с пояснением (U2)
const PAGE = { from: '2026-11-01', to: '2026-11-26', count: 1, total: 100, next: null, apart: ['🔁 — регулярная трата: у неё своя норма'],
  days: [{ date: '2026-11-13', sum: 100, ops: [{ ref: 'a:1', date: '2026-11-13', where: 'Anthropic', what: '', kind: 'spend', cats: ['банк'],
    src: 'нал', amount: { number: 100, currency: 'RSD' }, rsd: 100, receipt: false, flag: false, by: 'Алексей', regular: 'подписки' }] }] };
const nav = (hidden = false) => ({ today: () => '2026-11-26', accounts: () => [], balanceOf: () => null, queued: () => [], render() {},
  savePeriod() {}, limitOf: () => null, noteOf: () => '', hasSnap: false, marksHidden: () => hidden, hideMarks() {}, focus() {}, push() {} });
const entry = () => ({ kind: 'ops', month: '2026-11', ctx: null, pages: [PAGE],
  f: { q: '', transfers: false, account: '', who: '', source: '', flag: false }, expanded: new Set() });

test('Операции: постоянной карточки меток нет; одна строка-легенда со словом-термином «что значит?» (data-help=marks)', () => {
  const screen = opsScreen(entry(), nav());
  assert.equal(one(screen, 'marks-note'), null);
  const hint = all(screen, 'term').filter((t) => t.attrs['data-help'] === 'marks');
  assert.equal(hint.length, 1);
  assert.match(text(hint[0]), /что значит\?/);
});

test('«что значит?» пропадает после того, как справку открывали; легенда значков остаётся; «?» в шапке Операций остаётся', () => {
  const screen = opsScreen(entry(), nav(true));
  assert.equal(all(screen, 'term').length, 0);
  assert.ok(one(screen, 'marks-hint'));
  const help = all(screen, '<button').filter((b) => b.attrs['aria-label'] === 'Справка');
  assert.equal(help.length, 1);
  assert.equal(help[0].attrs['data-help'], 'screen:ops');
});

test('«Назад» и Escape закрывают лист справки первым, на любом экране', async () => {
  const { backStep, escapes, showBack } = await import('../js/back.js');
  for (const stack of [[{ kind: 'ops', help: {} }], [{ kind: 'ops' }, { kind: 'card', help: {} }], [{ kind: 'ops', sheet: true, help: {} }]]) {
    assert.equal(showBack(stack), true);
    assert.equal(backStep(stack), 'help');
    assert.equal(escapes(stack), true);
  }
});

test('все модули js/ разбираются (app.js не импортируется тестами — дубль имени в import ломал страницу целиком)', async () => {
  const { spawnSync } = await import('node:child_process');
  const { readdirSync } = await import('node:fs');
  for (const f of readdirSync(new URL('../js/', import.meta.url))) {
    const r = spawnSync(process.execPath, ['--check', new URL(`../js/${f}`, import.meta.url).pathname]);
    assert.equal(r.status, 0, `${f}: ${r.stderr}`);
  }
});

// этап V: ответы справки описывают то, что на экране после редизайна: зона — точкой у вывода, полоса — одна нейтральная
// заливка, черта плана и метка лимита, сверх — штриховка (оранжевая — не покрыто, серая — покрыл резерв), сравнение —
// стрелкой и словами. Старых цветов (зелёная, жёлтая, красная полоска, «цвет плашки») нет
test('палитра p50a (29.11): справка говорит о нынешнем виде — точка зоны, цвета полосы, черта плана, штриховка, стрелка', () => {
  const by = (id, family = false) => topicsFor({ family }).find((t) => t.id === id);
  for (const family of [false, true]) {
    for (const t of topicsFor({ family })) {
      assert.doesNotMatch(`${t.q} ${t.a}`, /плашк|перерасход (оранжевый|красный)/i, t.id);
    }
  }
  // R1: у каждого слова зоны — свой ответ, цвет точки — в нём, как 🟢 🟡 🟠 🔴 ⚪️ в чате
  assert.match(by('zone-ok').a, /Зелёная точка/);
  assert.match(by('zone-fast').a, /Жёлтая точка/);
  assert.match(by('zone-savings').a, /Оранжевая точка/);
  assert.match(by('zone-income').a, /Красная точка/);
  assert.match(by('zone-over').a, /Красная точка/);
  assert.match(by('zone-none').a, /Серая точка/);
  assert.match(by('plan-today').a, /черт/);
  assert.match(by('limits').q, /полоск/);
  assert.match(by('limits').a, /черт/);
  assert.match(by('limits').a, /штриховк/);
  assert.match(by('limits').a, /зелёная, если траты в плане, и жёлтая, если выше плана/);
  assert.match(by('limits').a, /красные, если перерасход никто не покрыл, и оранжевые, если его покрыл резерв/);
  assert.match(by('reserve').a, /оранжевой полосой/);
  assert.match(by('compare').a, /стрелк/i);
  assert.doesNotMatch(by('compare').a, /Плюс/);
  assert.match(by('fx').a, /«\+N»/);
  assert.match(by('income').a, /«сверх N»/);
  assert.doesNotMatch(by('income').a, /«Сверх дохода»/);
  assert.match(by('day-total').q, /без регулярных и обязательных/);
});

// Y3: ответ начинается с решения человека, не с рисунка; слов чата нет; новые темы стоят первыми в «Здоровье»
test('Y3: справка — задачные темы первыми в «Здоровье», «градусника» нет, новая правда о норме и «осталось»', () => {
  const ts = topicsFor({ family: false });
  assert.deepEqual(ts.filter((t) => t.group === 'health').slice(0, 3).map((t) => t.id), ['can-spend', 'limit-vs-month', 'norm-gone']);
  const by = (id) => ts.find((t) => t.id === id);
  assert.match(by('can-spend').a, /любая новая трата идёт сверх нормы/);
  assert.match(by('limits').a, /не разрешает тратить/);
  assert.match(by('limit-vs-month').a, /резерв/);
  // Q3: вопрос не обещает «в норме»: на экране может стоять «Норма кончилась»
  assert.doesNotMatch(by('limit-vs-month').q, /в норме/);
  assert.equal(by('limit-vs-month').q, 'Почему лимит сверх, а месяц почти не вышел за норму?');
  assert.doesNotMatch(by('limit-vs-month').a, /остаётся в норме/);
  assert.match(by('budget').a, /План месяца/);
  for (const family of [false, true]) {
    const all_ = topicsFor({ family }).map((t) => `${t.q} ${t.a} ${t.do || ''}`).join(' ');
    assert.doesNotMatch(all_, /градусник|Где ещё осталось/i);
  }
  for (const id of ['zone-ok', 'zone-fast', 'limits', 'over', 'reserve']) assert.doesNotMatch(by(id).a, /^(Заливка|Штриховка|Полоска)/, id);
});

// R13: ответ «норма кончилась» — законченные предложения, без обрыва «пока из денег»
test('R13: ответ «норма кончилась» читается целиком', () => {
  const t = topicsFor({ family: false }).find((x) => x.id === 'zone-savings');
  assert.doesNotMatch(t.a, /пока из денег/);
  assert.match(t.a, /они забирают деньги, которые вы собирались отложить/);
});

test('L2: в «Быстрых клавишах и жестах» — наверх повторным нажатием на вкладку и выбор нескольких позиций чека', () => {
  for (const family of [false, true]) {
    const ids = topicsFor({ family }).filter((t) => t.group === 'keys');
    const all = ids.map((t) => `${t.q} ${t.a}`).join(' ');
    assert.match(all, /ещё раз на вкладку/);
    assert.match(all, /Home/);
    assert.match(all, /Выбрать несколько/);
  }
});
