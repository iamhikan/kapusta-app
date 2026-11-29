// Ответ 2 решения 98 (ревью 26.11.2026, R-2): два правила — два имени. «Операции» — «без 🔁📌» (plain, как было).
// «По дням» — «как в „Потрачено“»: перебор 🔁📌 входит, и только у тех, что считает градусник. Экран дня из «По дням»
// пишет в шапке то же число, что клетка (spent fin), — третьего числа нет. Поддельный DOM — fakedom.js. Числа придуманы.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { all, one } from './fakedom.js';
import { opsScreen } from '../js/screens.js';
import { headView } from '../js/ops.js';
import { daysView } from '../js/days.js';

const eye = (el) => (typeof el === 'string' ? el : !el || !el.kids || el.classes.includes('sr') ? '' : el.kids.map(eye).join(''));
const flat = (s) => s.replace(/\s+/g, ' ').trim();
const sp = (s) => s.replace(/(\d) (\d{3})/g, '$1\u00a0$2');

function navOf() {
  return { pushed: [], today: () => '2026-11-26', accounts: () => [], balanceOf: () => null, queued: () => [], render() {},
    savePeriod() {}, limitOf: () => null, noteOf: () => '', hasSnap: false, marksHidden: () => false, hideMarks() {},
    focus() {}, push() {} };
}
const rent = { ref: 'a:1', date: '2026-11-11', where: 'Хозяин', what: '', kind: 'spend', cats: ['жильё'], src: 'нал Алексея',
  amount: { number: 650, currency: 'EUR' }, rsd: 76460, receipt: false, flag: false, mandatory: 'жильё' };
const dayEntry = (day) => ({ kind: 'ops', month: '2026-11', expanded: new Set(),
  ctx: { title: '11 ноября, ср', days: true, period: { kind: 'custom', from: '2026-11-11', to: '2026-11-11' }, params: {} },
  f: { q: '', transfers: false, account: '', who: '', source: '', flag: false },
  pages: [{ from: '2026-11-11', to: '2026-11-11', count: 9, total: 107763, next: null,
    apart: ['📌 — обязательная трата: у неё своя норма; жильё и кредит РФ в «Потрачено» не идут, коммуналка\u00a0— только сверх нормы'], days: [{ date: '2026-11-11', ops: [rent], ...day }] }] });

const NOV = { month: '2026-11', days: 30, scope: 'all', norm: 240000, points: [
  { date: '2026-11-11', rsd: 31238, scale: 31238, plan: 8000 }] };

// повтор 2 ревью p48a, находка 3: правило говорит и про «без 🔁📌» «Операций» — у дня там другое число
test('R-2: «По дням» — подпись «как в „Потрачено“», под календарём — правило 🔁📌 (диктору — словами)', () => {
  const v = daysView(NOV, 'sum');
  assert.equal(v.sub, '1–11 ноября · потрачено за день');
  assert.equal(v.rule.text, 'В клетке — потрачено за день. Эти траты идут в «Потрачено за месяц». Платёж 🔁 или 📌 больше обычного входит в день только тем, на сколько он больше.');
  assert.equal(v.rule.say, 'В клетке — потрачено за день. Эти траты идут в «Потрачено за месяц». Регулярный или обязательный платёж больше обычного входит в день только тем, на сколько он больше.');
  assert.equal(daysView(NOV, 'plan').rule.text, v.rule.text);
  assert.equal(daysView({ ...NOV, norm: null }, 'sum').rule, null, 'месяц без нормы — правила нет');
});

test('R2: экран дня из «По дням» — крупно число клетки («в «Потрачено» 31 238»), «всего за день» — второстепенно; дата — один раз', () => {
  const v = headView({ title: '11 ноября', days: true, month: '2026-11', period: { kind: 'custom', from: '2026-11-11', to: '2026-11-11' },
    to: '2026-11-11' }, { total: 107763, count: 9, days: [{ date: '2026-11-11', sum: 107763, plain: 31238, spent: 31238 }] });
  assert.equal(v.sum, sp('31 238'));
  assert.equal(v.note, 'столько ушло в «Потрачено за месяц»');
  assert.equal(v.sub, sp('с регулярными и обязательными за день ушло 107 763 · 9 записей'));
  assert.equal(v.period, 'Ноябрь 2026', 'дата дня — в заголовке, подпись — месяц');
  // прежний сервер без spent — без этой части
  const old = headView({ title: '11 ноября', days: true, month: '2026-11', period: { kind: 'custom', from: '2026-11-11', to: '2026-11-11' },
    to: '2026-11-11' }, { total: 107763, count: 9, days: [{ date: '2026-11-11', sum: 107763, plain: 31238 }] });
  assert.equal(old.sub, '9 записей');
  assert.equal(old.sum, sp('107 763'));
  const screen = opsScreen(dayEntry({ sum: 107763, plain: 31238, spent: 21828 }), navOf());
  const head = one(screen, 'day-head');
  // U3: вторая сумма — только на экране дня и словами, не значками; в пояснении «без 🔁📌» нет
  assert.equal(flat(eye(head)), 'без регулярных и обязательных 31 238', 'дата и сумма дня — в шапке, не повторяются');
  assert.match(flat(all(head, 'sr').map((e) => e.kids.join('')).join('')), /11 ноября, ср/, 'диктор слышит день');
  const hook = one(head, 'term');
  assert.equal(hook.getAttribute('data-help'), 'day-total');
  assert.equal(hook.tag, 'button');
  assert.doesNotMatch(eye(screen), /без\s🔁📌/, 'значками — нет (\s — и неразрывный пробел)');
  assert.match(eye(screen), new RegExp(sp('21 828')));
  assert.equal((eye(screen).match(/11 ноября/g) || []).length, 1, 'дата — один раз, в заголовке экрана');
});

test('R-2: клетка «По дням» открывает экран дня с правилом «как в „Потрачено“»', async () => {
  const { daysScreenCellCtx } = await import('../js/more.js');
  const ctx = daysScreenCellCtx({ date: '2026-11-11', aria: '11 ноября: 31 238 RSD' }, false);
  assert.deepEqual([ctx.title, ctx.days, ctx.period], ['11 ноября, ср', true, { kind: 'custom', from: '2026-11-11', to: '2026-11-11' }]);
});

test('R-2, R-3: на экране дня у строки — категория и значок после неё, как в «Операциях» (в категории, лимите, регулярной — без категории)', () => {
  const subs = (screen) => all(screen, 'op-sub').map(eye);
  assert.deepEqual(subs(opsScreen(dayEntry({ sum: 107763, plain: 31238, spent: 31238 }), navOf())), ['жильё 📌 · нал Алексея']);
  const cat = { ...dayEntry({ sum: 107763 }), ctx: { title: 'Жильё', params: { cat: 'Expenses:Family:Rent' } } };
  assert.deepEqual(subs(opsScreen(cat, navOf())), ['📌 · нал Алексея']);
});

// K2 (критика r14, п. 2): день 15 ноября в «По дням» — «вдвое выше плана», а на экране дня была одна сумма. Экран дня
// начинается вердиктом словами и главной причиной (самая крупная трата дня)
const tat = { ref: 'a:2', date: '2026-11-15', where: 'Тату', what: 'Татуировка', kind: 'spend', cats: ['красота'], rsd: 46800, amount: { number: 400, currency: 'EUR' } };
const small = { ref: 'a:3', date: '2026-11-15', where: 'MAXI', what: '', kind: 'spend', cats: ['продукты'], rsd: 900, amount: { number: 900, currency: 'RSD' } };
const dayHead = (dayPlan, ops = [tat, small]) => headView({ title: '15 ноября', days: true, month: '2026-11', dayPlan,
  period: { kind: 'custom', from: '2026-11-15', to: '2026-11-15' }, to: '2026-11-15' },
{ total: 47700, count: 2, days: [{ date: '2026-11-15', sum: 47700, spent: 47700, ops }] });

test('K2: вердикт дня — вдвое выше плана, выше плана, в плане; причина — самая крупная трата в её валюте', () => {
  const ws = (x) => x.replace(/\s/g, ' ');
  assert.equal(ws(dayHead({ plan: 8000, value: 47700 }).verdict), ws('Вдвое выше плана на день: больше всего — Тату 400 €'));
  assert.equal(ws(dayHead({ plan: 40000, value: 47700 }).verdict), ws('Выше плана на день: больше всего — Тату 400 €'));
  assert.equal(dayHead({ plan: 60000, value: 47700 }).verdict, 'В плане на день');
  assert.equal(ws(dayHead({ plan: 8000, value: 47700 }, [small]).verdict), ws('Вдвое выше плана на день: больше всего — MAXI 900 RSD'));
});

test('K2: нормы на день почти нет — так и сказано; без плана (прямая ссылка, месяц без нормы) вердикта нет', () => {
  assert.equal(dayHead({ plan: 0, value: 47700, gone: true }).verdict, 'Нормы на день почти нет — с планом не сравниваем');
  assert.equal(dayHead(null).verdict, '');
});

test('K2: клетка «По дням» несёт план в экран дня; экран рисует вердикт первой строкой шапки', async () => {
  const { daysScreenCellCtx } = await import('../js/more.js');
  const v = daysView({ ...NOV, points: [{ date: '2026-11-11', rsd: 31238, scale: 31238, plan: 8000 }] }, 'plan');
  const cell = v.cells.find((c) => c.d === '11');
  const ctx = daysScreenCellCtx(cell, true);
  assert.deepEqual(ctx.dayPlan, { plan: 8000, value: 31238, gone: false });
  const entry = dayEntry({ sum: 107763, plain: 31238, spent: 31238 });
  entry.ctx = { ...entry.ctx, dayPlan: ctx.dayPlan };
  const head = flat(eye(one(opsScreen(entry, navOf()), 'day-verdict')));
  assert.match(head, /^Вдвое выше плана на день: больше всего — Хозяин/);
});

// L1 (критика r15, п. 1, 2): день, где вернули больше, чем потратили, — «+», как в клетке «По дням»; доход дня в траты не входит —
// сказано один раз; вердикт — первым на экране, причина названа так же, как строка списка (where, не what)
const wage = { ref: 'a:4', date: '2026-11-13', where: 'Подработка', what: '', kind: 'income', cats: ['доход'], rsd: 8000, amount: { number: 8000, currency: 'RSD' } };
const refundHead = (ops) => headView({ title: '13 ноября', days: true, month: '2026-11', dayPlan: { plan: 8000, value: -3100 },
  period: { kind: 'custom', from: '2026-11-13', to: '2026-11-13' }, to: '2026-11-13' },
{ total: -3100, count: 2, days: [{ date: '2026-11-13', sum: -3100, spent: -3100, ops }] });

test('L1: день с возвратом больше трат — «+3 100» зелёным и слово «возврат», а не «−3 100 · столько ушло»', () => {
  const v = refundHead([wage]);
  assert.equal(v.sum, sp('+3 100'));
  assert.equal(v.tone, 'good');
  assert.equal(v.note, 'возврат: вернули больше, чем потратили');
  assert.equal(headView({ title: 'x', days: true, month: '2026-11', period: { kind: 'custom', from: '2026-11-13', to: '2026-11-13' },
    to: '2026-11-13' }, { total: 500, count: 1, days: [{ date: '2026-11-13', sum: 500, spent: 500, ops: [] }] }).tone, '');
});

test('L1: строка дохода на экране дня — одна заметка «доход в траты дня не входит» под итогом; без дохода её нет', () => {
  assert.equal(refundHead([wage, small]).incomeNote, 'доход в траты дня не входит');
  assert.equal(refundHead([small]).incomeNote, '');
  assert.equal(refundHead([wage, wage]).incomeNote, 'доход в траты дня не входит', 'один раз, не по строке');
});

test('L1: вердикт — первым на экране дня, над крупным числом; причина названа как строка списка', () => {
  const entry = dayEntry({ sum: 47700, spent: 47700, ops: [tat, small] });
  entry.ctx = { ...entry.ctx, dayPlan: { plan: 8000, value: 47700 } };
  const screen = opsScreen(entry, navOf());
  const card = all(screen, 'card')[0];
  const kids = card.kids.filter((k) => k && k.classes);
  assert.ok(kids[0].classes.includes('day-verdict'), 'вердикт — первый в карточке дня');
  assert.match(eye(kids[0]), /больше всего — Тату 400/);
  assert.doesNotMatch(eye(kids[0]), /Татуировка/);
});

test('L1: вторая сумма дня с возвратом — тоже «+3 100», не «−3 100»', async () => {
  const { dayExtra } = await import('../js/ops.js');
  assert.equal(dayExtra({ sum: -1000, plain: -3100 }).value, sp('+3 100'));
});
