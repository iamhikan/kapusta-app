// Долг 26.11 (miniapp-scale-param): в «Категориях» в режиме «В лимитах» строка и шапка считают только траты шкалы
// градусника, а экран «Все операции «…»» показывал все траты категории — страница не слала `scale` в /api/tx (KEYS в
// js/ops.js). Спека /api/tx: «сумма операций = строка «Категорий»». Числа в тестах придуманы.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { all } from './fakedom.js';
import { catsScreen, loadCats, newCats } from '../js/catscreen.js';
import { daysScreenCellCtx } from '../js/more.js';
import { txPath } from '../js/ops.js';

const FOOD = { from: '2026-11-01', to: '2026-11-30', end: '2026-11-28', cat: 'Expenses:Family:Food',
  total: 43275, prev: { from: '2026-10-01', to: '2026-10-28', total: 53187 }, name: 'продукты', limit: null,
  cats: [{ key: 'Expenses:Family:Food:Supermarket', name: 'супермаркеты', rsd: 30000, share: 0.69, exact: false, prev: 40000 },
    { key: 'Expenses:Family:Food', name: 'продукты', rsd: 13275, share: 0.31, exact: true, prev: 13187 }],
  top: [{ ref: 'r1', where: 'Lidl', date: '2026-11-20', rsd: 5000, cats: ['супермаркеты'] }] };
const OWN = { ...FOOD, limit: { name: 'продукты', own: true, limit: 52886, spent: 43275 } };

const nav = (data) => {
  const n = { pushed: [], push(e) { n.pushed.push(e); }, render() {}, focus() {}, today: () => '2026-11-28',
    health: () => null, savePeriod() {}, get: async (path) => ({ data: { ...data, scope: new URLSearchParams(path.split('?')[1]).get('scope') } }) };
  return n;
};
const RANGE = { from: '2026-11-01', to: '2026-11-30' };

async function opsPath(data, scope) {
  const n = nav(data);
  const e = newCats({ kind: 'month', ...RANGE }, 'Expenses:Family:Food', 'продукты', scope);
  await loadCats(e, n);
  all(catsScreen(e, n), 'link').find((x) => x.getAttribute('data-focus') === 'cat-ops').handlers.click({});
  const ops = n.pushed.at(-1);
  return txPath({ ...RANGE, ...ops.ctx.params });
}

for (const [what, data] of [['категория без лимита', FOOD], ['лимит одной категории', OWN]]) {
  test(`«В лимитах» → «Все операции «продукты»» (${what}): в запросе scale=1 — сумма шапки = строка «Категорий»`, async () => {
    assert.match(await opsPath(data, 'scale'), /[?&]scale=1(&|$)/);
  });
  test(`«Все траты» → «Все операции «продукты»» (${what}): без scale — все траты категории`, async () => {
    assert.doesNotMatch(await opsPath(data, 'all'), /scale/);
  });
}

test('txPath: scale=true — scale=1, false — нет параметра', () => {
  assert.equal(txPath({ ...RANGE, cat: 'Expenses:Family:Food', scale: true }),
    '/api/tx?from=2026-11-01&to=2026-11-30&cat=Expenses%3AFamily%3AFood&scale=1');
  assert.doesNotMatch(txPath({ ...RANGE, cat: 'Expenses:Family:Food', scale: false }), /scale/);
});

// экран дня из «По дням» в режиме «К плану на день» шлёт scale без категории: fin такой scale пропускает (операции дня —
// все), проверено тестом fin (test_tx_scale_without_cat)
test('экран дня «К плану на день»: scale=1 без категории', () => {
  const ctx = daysScreenCellCtx({ date: '2026-11-20' }, true);
  assert.equal(txPath({ from: '2026-11-20', to: '2026-11-20', ...ctx.params }), '/api/tx?from=2026-11-20&to=2026-11-20&scale=1');
});
