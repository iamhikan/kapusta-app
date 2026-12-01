// Что значат 🔁 и 📌 (R-4, R-8; ревью 26.11.2026, решение 98): над первым днём теперь подсказка со ссылкой на справку
// (test/help.test.js); здесь — карточка: в ней — строка метки с переходом
// на операции регулярной и пояснение. Поддельный DOM — fakedom.js. Числа придуманы.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { all, heard, one, seen } from './fakedom.js';
import { opsScreen } from '../js/screens.js';
import { cardScreen } from '../js/card.js';

// текст для глаз: значки 🔁📌 видны, хоть и скрыты от диктора; .sr — нет
const eye = (el) => (typeof el === 'string' ? el : !el || !el.kids || el.classes.includes('sr') ? '' : el.kids.map(eye).join(''));
const press = (el) => el.handlers.click({ target: el, currentTarget: el });

// строки пояснения fin (names.APART_NOTE; повтор ревью p46a: было «она в норме отдельно», «только перебор»; повтор 2,
// находка 5: у 📌 — прямо, что жильё и кредит РФ в «Потрачено» не идут)
const REG = '🔁 — регулярная трата: у неё своя норма, в «Потрачено» идёт только то, что сверх нормы';
const MAN = '📌 — обязательная трата: у неё своя норма; жильё и кредит РФ в «Потрачено» не идут, коммуналка\u00a0— только сверх нормы';
const op = (ref, where, extra = {}) => ({ ref, date: '2026-11-13', where, what: '', kind: 'spend', cats: ['банк'], src: 'нал',
  amount: { number: 100, currency: 'RSD' }, rsd: 100, receipt: false, flag: false, by: 'Алексей', ...extra });
const PAGE = { from: '2026-11-01', to: '2026-11-26', count: 2, total: 1433, next: null, apart: [REG, MAN],
  days: [{ date: '2026-11-13', sum: 1433, plain: -3100, ops: [op('a:1', 'Кредит', { mandatory: 'кредит РФ' }),
    op('a:2', 'Anthropic', { regular: 'подписки' })] }] };

function navOf(hidden = false) {
  const nav = { pushed: [], focused: [], today: () => '2026-11-26', accounts: () => [], balanceOf: () => null, queued: () => [],
    render() {}, savePeriod() {}, limitOf: () => null, noteOf: () => '', hasSnap: false, hidden,
    marksHidden: () => nav.hidden, hideMarks: () => { nav.hidden = true; }, focus: (k) => nav.focused.push(k),
    push: (e) => nav.pushed.push(e) };
  return nav;
}
const list = (extra = {}, pages = [PAGE]) => ({ kind: 'ops', month: '2026-11', ctx: null, pages,
  f: { q: '', transfers: false, account: '', who: '', source: '', flag: false }, expanded: new Set(), ...extra });

test('R-4: карточка — строка метки «🔁 регулярная · подписки» и пояснение; нажатие — операции регулярной за месяц', () => {
  const nav = navOf();
  const card = { ...op('a:2', 'Anthropic', { regular: 'подписки', receipt: { shop: 'Anthropic', total: 100, items: [] } }),
    apart: [REG], refs: ['a:2'], similar: [],
    postings: [{ name: 'нал', number: -100, currency: 'RSD' }, { name: 'подписки', number: 100, currency: 'RSD' }] };
  const screen = cardScreen({ kind: 'card', ref: 'a:2', data: card }, nav);
  assert.match(eye(one(screen, 'card-title')), /Anthropic/);
  const line = all(screen, '<button').find((b) => /регулярная · подписки/.test(eye(b)));
  assert.ok(line, 'строка метки — кнопка');
  assert.match(eye(line), /🔁 регулярная · подписки/);
  assert.match(eye(line), /Регулярная трата: у неё своя норма, в «Потрачено» идёт только то, что сверх нормы\./);
  const head = eye(one(screen, 'op-where'));
  assert.match(head, /чек/);
  assert.doesNotMatch(head, /регулярная/, 'у имени — только «чек», метка — своей строкой');
  press(line);
  assert.equal(nav.pushed.length, 1);
  assert.deepEqual([nav.pushed[0].kind, nav.pushed[0].month, nav.pushed[0].ctx.title, nav.pushed[0].ctx.params,
    nav.pushed[0].ctx.limitWord], ['ops', '2026-11', 'Подписки', { regular: 'подписки' }, 'В норме']);
});

test('R-4: обязательная в карточке — «📌 обязательная · кредит РФ» и пояснение чата', () => {
  const card = { ...op('a:1', 'Кредит', { mandatory: 'кредит РФ' }), apart: [MAN], refs: ['a:1'], similar: [], postings: [] };
  const screen = cardScreen({ kind: 'card', ref: 'a:1', data: card }, navOf());
  const line = all(screen, '<button').find((b) => /обязательная · кредит РФ/.test(eye(b)));
  assert.ok(line);
  // тире внутри строки fin («коммуналка — только…») не режет её: значок — только до первого « — »
  assert.match(eye(line), /📌 обязательная · кредит РФ.*Обязательная трата: у неё своя норма; жильё и кредит РФ в «Потрачено» не идут, коммуналка\u00a0— только сверх нормы\./s);
});
