// Снимок «Здоровья» в Telegram CloudStorage (этап 5, решения 6, 31, 32): Мак молчит — страница показывает последний
// ответ /api/health этого человека с пометкой «данные на …». Числа в тестах придуманы.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { key, offline, pack, pickKey, restore, save, snapView, unpack } from '../js/snapshot.js';
import { LIMIT } from '../js/keep.js';

const NOW = {
  month: '2026-11', date: '2026-11-11', day: 11, days: 30, closed: false,
  zone: { status: 'ok', word: 'в норме' }, norm: 200000, spent: 80000, left: 120000, plan_today: 73333, per_day: 6000,
  regular: 0, oneoff: 0,
  limits: [{ name: 'питомцы', spent: 6000, limit: 4000, over: 2000 }],
  balances: [{ account: 'Assets:Family:Cash:Aleksey', name: 'нал Алексея', amounts: { RSD: 150000 } }],
  empty: ['другая карта', 'Walt'],
  curve: [[1, 2000], [2, 20000], [11, 80000]],
  forecast: 218182,
  fresh: { last: '2026-11-11 08:11', now: '2026-11-11T23:40:12' },
};

// CloudStorage Telegram: методы с колбэком (err, value); значение — строка до 4096 знаков
function cloud(init = {}) {
  const items = { ...init };
  return {
    items,
    setItem(k, v, cb) {
      if (!/^[A-Za-z0-9_-]{1,128}$/.test(k) || v.length > 4096) return cb(new Error('bad'), false);
      items[k] = v; cb(null, true);
    },
    getItem(k, cb) { cb(null, items[k] ?? ''); },
    getKeys(cb) { cb(null, Object.keys(items)); },
  };
}

test('ключ — на месяц, из разрешённых Telegram знаков', () => {
  assert.equal(key('2026-11'), 'health_2026-11');
  assert.match(key('2026-11'), /^[A-Za-z0-9_-]{1,128}$/);
  assert.equal(LIMIT, 4096);
});

test('ответ до 4096 знаков ложится целиком и читается обратно', () => {
  const raw = pack(NOW);
  assert.ok(raw.length <= LIMIT);
  assert.deepEqual(unpack(raw), NOW);
});

test('больше 4096 — сначала каждая вторая точка кривой (последняя остаётся), потом кривая, потом пустые счета', () => {
  const curve = Array.from({ length: 31 }, (_, i) => [i + 1, (i + 1) * 1000]);
  const big = { ...NOW, curve };
  const size = pack(big).length;

  const half = unpack(pack(big, size - 1));
  assert.equal(half.curve.length, 16);
  assert.deepEqual(half.curve.at(-1), [31, 31000]);
  assert.deepEqual(half.curve[0], [1, 1000]);
  assert.deepEqual(half.empty, NOW.empty);

  const noCurve = unpack(pack(big, pack({ ...big, curve: half.curve }).length - 1));
  assert.deepEqual(noCurve.curve, []);
  assert.deepEqual(noCurve.empty, NOW.empty);

  const bare = unpack(pack(big, pack({ ...big, curve: [] }).length - 1));
  assert.deepEqual(bare.empty, []);
  assert.deepEqual(bare.limits, NOW.limits);          // лимиты и остатки — всегда целиком
  assert.deepEqual(bare.balances, NOW.balances);

  assert.equal(pack(big, 100), null);                  // и так не влезло — снимка нет, остаётся прошлый
});

test('испорченный или чужой снимок не читается', () => {
  assert.equal(unpack(''), null);
  assert.equal(unpack('{не json'), null);
  assert.equal(unpack('{"month":"2026-11"}'), null);
});

test('показываем снимок своего месяца, иначе — самый поздний', () => {
  assert.equal(pickKey(['health_2026-10', 'health_2026-11', 'x'], '2026-11'), 'health_2026-11');
  assert.equal(pickKey(['health_2026-09', 'health_2026-10', 'queue_1'], '2026-11'), 'health_2026-10');
  assert.equal(pickKey(['queue_1'], '2026-11'), null);
  assert.equal(pickKey([], null), null);
});

test('save кладёт снимок под ключом месяца; restore достаёт его', async () => {
  const cs = cloud();
  assert.equal(await save(cs, NOW), true);
  assert.deepEqual(Object.keys(cs.items), ['health_2026-11']);
  assert.deepEqual(await restore(cs, '2026-11'), NOW);
  assert.deepEqual(await restore(cs, '2026-12'), NOW);  // своего нет — последний
});

test('нет CloudStorage (старый клиент) или он падает — без снимка, без ошибки', async () => {
  assert.equal(await save(undefined, NOW), false);
  assert.equal(await restore(undefined, '2026-11'), null);
  const broken = { setItem() { throw new Error('not supported'); }, getKeys() { throw new Error('not supported'); } };
  assert.equal(await save(broken, NOW), false);
  assert.equal(await restore(broken, '2026-11'), null);
  assert.equal(await restore(cloud(), '2026-11'), null);
});

test('пометка снимка — время ответа сервера (холст 6.1)', () => {
  const v = snapView(NOW);
  assert.equal(v.banner, 'Свежие данные не загрузились: Мак не ответил.');
  assert.equal(v.when, 'Данные на 11 ноября, 23:40.');
  assert.equal(v.fresh, 'снимок из Telegram от 11 ноября, 23:40 · операций и категорий в снимке нет');
});

test('«Операции» и «Категории» без Мака — «Повторить» и ссылка на снимок, если он есть (холст 6.2)', () => {
  const ops = offline('ops', true);
  assert.equal(ops.title, 'Операции не загрузились');
  assert.equal(ops.text, 'Мак не ответил. Нажмите «Повторить» или подождите минуту: Мак мог уснуть. Последние данные «Здоровья» можно открыть по ссылке ниже.');
  assert.equal(ops.link, 'Открыть снимок «Здоровья»');
  assert.equal(offline('cats', true).title, 'Категории не загрузились');
  const none = offline('ops', false);
  assert.equal(none.text, 'Мак не ответил. Нажмите «Повторить» или подождите минуту: Мак мог уснуть.');
  assert.equal(none.link, null);
});

test('заголовок без Мака — «… не загрузился / не загрузились» в согласии с именем экрана', () => {
  const said = (kind) => offline(kind, false).title;
  assert.equal(said('budget'), 'Бюджет не загрузился');
  assert.equal(said('ops'), 'Операции не загрузились');
  assert.equal(said('cats'), 'Категории не загрузились');
  assert.equal(said('price'), 'Цены не загрузились');
  assert.equal(said('basket'), 'Покупки не загрузились');
  assert.equal(said('days'), 'Траты по дням не загрузились');
  assert.equal(said('card'), 'Операция не загрузилась');
  assert.equal(said('unknown'), 'Данные не загрузились');
});

// E10: envelopes /api/health (все регулярные месяца, ~1 100 знаков) нужны только шапке «Операций» регулярной — в снимке
// их нет: иначе ответ не влезал в 4096 и без кривой, и снимок пропадал
test('E10: envelopes в снимок не идут — кривая и лимиты остаются', () => {
  const env = Array.from({ length: 7 }, (_, i) => ({ key: `регулярная ${i}`, label: `регулярная ${i}`, kind: 'regular',
    basis: 'медиана за 3 мес.', spent: 12610, limit: 20684, norm: 20684, carry: 0, over: 0 }));
  // ответ у предела, как живой у Алексея 20.11 (3 789 знаков)
  const big = { ...NOW, curve: Array.from({ length: 20 }, (_, i) => [i + 1, 10000 * i]),
    balances: Array.from({ length: 30 }, (_, i) => ({ account: `Assets:Family:Card${i}:RSD`, name: `карта ${i}`,
      amounts: { RSD: 150000 + i }, group: 'cards' })) };
  const free = LIMIT - JSON.stringify(big).length;
  const raw = pack({ ...big, envelopes: env }, LIMIT);
  assert.ok(JSON.stringify(env).length > free, 'без отказа от envelopes кривая не влезла бы');
  const back = unpack(raw);
  assert.equal(back.envelopes, undefined);
  assert.deepEqual(back.curve, big.curve);
});

// S9C (остаток R-22): вид зрителя (view «Здоровья») — своим ключом CloudStorage: ошибка при первом открытии не ждёт
// ответа, чтобы решить, кому показать техническую строку. Ключа ещё нет (до p48a) — вид из последнего снимка
test('S9C: вид зрителя — ключ view в CloudStorage; ключа нет — из последнего снимка; мусор и пусто — вида нет', async () => {
  const { keepView, viewOf, familyWords } = await import('../js/snapshot.js');
  const cs = cloud();
  assert.equal(await viewOf(cs), null);
  assert.equal(await keepView(cs, 'family'), true);
  assert.equal(cs.items.view, 'family');
  assert.equal(await viewOf(cs), 'family');
  assert.equal(await keepView(cs, 'нет такого'), false, 'чужое слово не кладём');
  assert.equal(await viewOf(cloud({ view: 'root' })), null, 'чужое слово не читаем');
  assert.equal(await viewOf(cloud({ [key('2026-10')]: pack({ ...NOW, month: '2026-10', view: 'all' }) })), 'all', 'из снимка');
  assert.equal(await viewOf({ getItem() { throw new Error('not supported'); }, getKeys() { throw new Error('x'); } }), null);
  // S1: вида нет — не «семья» и не Алексей: справка — как семье (истина), ошибка — без мелкой строки (js/screens.js)
  assert.deepEqual([null, 'family', 'all'].map(familyWords), ['unknown', true, false]);
  assert.ok(familyWords(null), 'вида нет — справка как семье');
});
