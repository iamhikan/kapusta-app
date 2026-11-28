// Быстрые действия (этап F): ← / → — месяц или период, «/» — поиск, «?» — справка; свайп по шапке месяца. Числа придуманы.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { actionOf, bindKeys, stepEntry, swipeOf } from '../js/keys.js';
import { newCats } from '../js/catscreen.js';
import { newOps } from '../js/screens.js';
import { periodOf } from '../js/period.js';

const key = (k, extra = {}) => ({ key: k, target: { tagName: 'BODY' }, preventDefault() {}, ...extra });

test('actionOf: стрелки, «/» и «?»; с Ctrl, Cmd, Alt и в поле ввода — ничего', () => {
  assert.equal(actionOf(key('ArrowLeft')), 'prev');
  assert.equal(actionOf(key('ArrowRight')), 'next');
  assert.equal(actionOf(key('/')), 'search');
  assert.equal(actionOf(key('?')), 'help');
  assert.equal(actionOf(key('ArrowLeft', { metaKey: true })), null);
  assert.equal(actionOf(key('ArrowLeft', { altKey: true })), null);
  assert.equal(actionOf(key('/', { ctrlKey: true })), null);
  for (const tagName of ['INPUT', 'TEXTAREA', 'SELECT']) assert.equal(actionOf(key('ArrowLeft', { target: { tagName } })), null);
  assert.equal(actionOf(key('ArrowLeft', { target: { tagName: 'DIV', isContentEditable: true } })), null);
  assert.equal(actionOf(key('a')), null);
});

test('swipeOf: от 60 px и в основном по горизонтали; вправо — назад, влево — вперёд; вертикальная прокрутка не считается', () => {
  assert.equal(swipeOf({ x: 100, y: 100 }, { x: 170, y: 110 }), -1);
  assert.equal(swipeOf({ x: 170, y: 100 }, { x: 100, y: 95 }), 1);
  assert.equal(swipeOf({ x: 100, y: 100 }, { x: 150, y: 100 }), null, 'короче 60 px');
  assert.equal(swipeOf({ x: 100, y: 100 }, { x: 170, y: 190 }), null, 'наискосок — это прокрутка');
  assert.equal(swipeOf({ x: 100, y: 100 }, { x: 105, y: 300 }), null);
});

const deps = (extra = {}) => { const d = { loaded: [], moved: [], today: () => '2026-11-26', month: '2026-11', snapped: false,
  load: (m) => d.loaded.push(m), movePeriod: (e, dir) => d.moved.push(dir), nav: { get: async () => ({ data: { days: [] } }), render() {}, today: () => '2026-11-26' },
  ...extra }; return d; };

test('«Здоровье»: ← — прошлый месяц, и месяц назван для диктора; → у текущего месяца — ничего; снимок — ничего', () => {
  const d = deps();
  assert.equal(stepEntry({ kind: 'health' }, -1, d), 'Октябрь 2026');
  assert.deepEqual(d.loaded, ['2026-10']);
  assert.equal(stepEntry({ kind: 'health' }, 1, d), null);
  assert.equal(stepEntry({ kind: 'health' }, -1, deps({ snapped: true })), null);
  assert.equal(stepEntry({ kind: 'health' }, 1, deps({ month: '2026-10' })), 'Ноябрь 2026');
});

test('«Категории»: ← / → — период (с названием для диктора); дальше текущего — нельзя; лист открыт — ничего', () => {
  const d = deps();
  const e = newCats(periodOf('month', '2026-11-26'));
  assert.match(stepEntry(e, -1, d), /Октябрь/);
  assert.deepEqual(d.moved, [-1]);
  assert.equal(stepEntry(e, 1, d), null);
  assert.equal(stepEntry({ ...e, sheet: true }, -1, d), null);
});

test('«Операции»: ← / → — месяц списка', () => {
  const d = deps();
  const e = newOps('2026-11');
  assert.equal(stepEntry(e, -1, d), 'Октябрь 2026');
  assert.equal(e.month, '2026-10');
  assert.equal(stepEntry(e, 1, d), 'Ноябрь 2026');
  assert.equal(stepEntry(e, 1, d), null);
});

function fakeDoc() {
  const doc = { on: {}, addEventListener(ev, fn) { this.on[ev] = fn; },
    querySelector: (s) => (s === '#ops-q' ? doc.field : null), field: { focus() { doc.focused = true; } } };
  return doc;
}
const area = (inSheet = false) => ({ tagName: 'DIV', closest: (s) => (s.includes('sheet') || s.includes('dialog') ? (inSheet ? {} : null) : {}) });

function setup(top = { kind: 'health' }) {
  const doc = fakeDoc();
  const log = { stepped: [], help: [], said: [], prevented: 0 };
  bindKeys(doc, { top: () => top, step: (dir) => { log.stepped.push(dir); return `шаг ${dir}`; },
    help: (topic) => log.help.push(topic), say: (t) => log.said.push(t) });
  return { doc, log };
}

test('клавиши: → шагает и объявляет; «?» открывает справку экрана; «/» фокусирует поиск только на «Операциях»', () => {
  const { doc, log } = setup();
  let prevented = 0;
  doc.on.keydown(key('ArrowRight', { preventDefault() { prevented += 1; } }));
  assert.deepEqual(log.stepped, [1]);
  assert.deepEqual(log.said, ['шаг 1']);
  assert.equal(prevented, 1);
  doc.on.keydown(key('?'));
  assert.deepEqual(log.help, ['screen:health']);
  doc.on.keydown(key('/'));
  assert.notEqual(doc.focused, true, 'на «Здоровье» «/» ничего не делает');
  const ops = setup({ kind: 'ops' });
  ops.doc.on.keydown(key('/'));
  assert.equal(ops.doc.focused, true);
});

test('справка не открывается на карточке и в листе; лист открыт — стрелки не листают', () => {
  const card = setup({ kind: 'card' });
  card.doc.on.keydown(key('?'));
  assert.deepEqual(card.log.help, []);
  const sheet = setup({ kind: 'health', help: { topic: 'x' } });
  sheet.doc.on.keydown(key('ArrowLeft'));
  assert.deepEqual(sheet.log.stepped, []);
});

test('свайп по шапке месяца листает; вне шапки и внутри листа — нет', () => {
  const { doc, log } = setup();
  const touch = (x, y, t) => ({ target: t, touches: [{ clientX: x, clientY: y }], changedTouches: [{ clientX: x, clientY: y }] });
  doc.on.touchstart(touch(100, 100, area()));
  doc.on.touchend(touch(180, 105, area()));
  assert.deepEqual(log.stepped, [-1]);
  assert.deepEqual(log.said, ['шаг -1']);
  const off = { tagName: 'DIV', closest: () => null };
  doc.on.touchstart(touch(100, 100, off));
  doc.on.touchend(touch(180, 100, off));
  assert.equal(log.stepped.length, 1, 'не по шапке');
  doc.on.touchstart(touch(100, 100, area(true)));
  doc.on.touchend(touch(180, 100, area(true)));
  assert.equal(log.stepped.length, 1, 'в листе');
  doc.on.touchstart(touch(100, 100, area()));
  doc.on.touchend(touch(110, 300, area()));
  assert.equal(log.stepped.length, 1, 'вертикальная прокрутка');
});

test('S2: «?» на «Бюджете», «Остатках», цене и «По дням» открывает ближайший раздел справки', () => {
  const want = { budget: 'screen:budget', balances: 'screen:balances', price: 'screen:ops', basket: 'screen:ops', days: 'screen:cats',
    hidden: 'screen:health' };
  for (const [kind, topic] of Object.entries(want)) {
    const s = setup({ kind });
    s.doc.on.keydown(key('?'));
    assert.deepEqual(s.log.help, [topic], kind);
  }
});
