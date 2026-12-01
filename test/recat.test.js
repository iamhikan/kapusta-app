// Смена категории из карточки (этап 6, решения 12, 18, 33–36): вся операция или позиция чека. Страница шлёт прежнюю
// категорию, которую видела, и id нажатия; Мак молчит — смена ждёт в очереди CloudStorage. Числа в тестах придуманы.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { body, category, flush, itemCats, job, picker, path, queue, result, QUEUE } from '../js/recat.js';

const H = 'Expenses:Family:Household';
const E = 'Expenses:Family:Electronics';
const F = 'Expenses:Family:Food';
const ALC = 'Expenses:Family:Food:Alcohol';
const CHOICES = [['хозяйство', H], ['продукты', F], ['техника', E], ['дом', 'Expenses:Family:Home'],
  ['одежда', 'Expenses:Family:Clothes'], ['подарки', 'Expenses:Family:Gifts'], ['алкоголь', ALC]]
  .map(([name, account]) => ({ name, account }));

const CARD = { ref: 'add:7', where: 'Сушилка', date: '2026-11-05', kind: 'spend', cats: ['хозяйство'], rsd: 4000,
  change: { accounts: [H], choices: CHOICES }, receipt: null };
const RCPT = { ...CARD, ref: 'sms:9', where: 'Маркет', cats: ['продукты', 'алкоголь'],
  change: { accounts: [F, ALC], choices: CHOICES },
  receipt: { items: [{ name: 'SUHARI', total: 120, account: F, cat: 'продукты' },
    { name: 'SENF BELO VINO', total: 150, account: ALC, cat: 'алкоголь' }] } };

test('строка «Категория»: текущие словами и «Сменить»; в очереди — «было → стало»; нельзя — без кнопки', () => {
  assert.deepEqual(category(CARD), { text: 'хозяйство', can: true, queued: false, why: '' });
  assert.deepEqual(category(RCPT), { text: 'продукты, алкоголь', can: true, queued: false, why: '' });
  const waiting = job(CARD, E, { id: 'c1', now: '2026-11-11T19:40:00' });
  assert.deepEqual(category(CARD, waiting), { text: 'хозяйство → техника', can: true, queued: true, why: '' });
  assert.equal(category({ ...CARD, change: null }).can, false);
});

test('сменить нельзя — причина словами и куда идти (critique 12.11, P2 № 3: строка без кнопки и без причины)', () => {
  const fixed = { ...CARD, change: null, refs: ['add:7'] };
  assert.equal(category(fixed).why, 'Сменить можно в чате с Капустой');
  assert.equal(category({ ...fixed, secret: true }).why, 'Секрет: сменить можно в чате с Капустой');
  assert.equal(category({ ...fixed, refs: ['add:7', 'rcpt:3'] }).why, 'Из нескольких записей: сменить можно в чате с Капустой');
  assert.equal(category({ ...fixed, cats: ['вода', 'сладкое'] }).why, 'Разнесено по категориям: сменить можно в чате с Капустой');
});

test('выбор категории: «Часто» — 5 первых, текущая помечена «сейчас»; поиск — по всем; кнопка — после выбора', () => {
  const v = picker(CARD, {});
  assert.equal(v.title, 'Категория: Сушилка');
  assert.deepEqual(v.often.map((c) => c.name), ['хозяйство', 'продукты', 'техника', 'дом', 'одежда']);
  assert.deepEqual(v.often[0], { name: 'хозяйство', account: H, hint: 'сейчас', on: false, current: true });
  assert.equal(v.allLabel, 'Все категории — 6');                              // верхние (решение 39)
  assert.deepEqual(v.button, { label: 'Выберите категорию', disabled: true });
  const chosen = picker(CARD, { chosen: E });
  assert.equal(chosen.often[2].on, true);
  assert.deepEqual(chosen.button, { label: 'Сменить на «техника»', disabled: false });
  assert.equal(picker(CARD, { chosen: H }).button.disabled, true);           // та же, что сейчас
  const found = picker(CARD, { q: 'ПОД' });
  assert.equal(found.often, null);
  assert.deepEqual(found.all.map((c) => c.name), ['подарки']);
});

test('выбор для позиции чека: текущая — её категория, заголовок — название позиции', () => {
  const v = picker(RCPT, { item: 1, chosen: F });
  assert.equal(v.title, 'SENF BELO VINO');
  assert.equal(v.often.find((c) => c.current).name, 'алкоголь');
  assert.deepEqual(v.button, { label: 'Сменить на «продукты»', disabled: false });
});

test('смена: прежние — что видели в карточке; адрес и тело запроса; позиция — свой адрес', () => {
  const j = job(RCPT, H, { id: 'c2', now: '2026-11-11T19:40:00' });
  assert.deepEqual(j, { id: 'c2', ref: 'sms:9', n: null, was: [F, ALC], to: H, from: 'продукты, алкоголь',
    toName: 'хозяйство', what: 'Маркет', at: '2026-11-11T19:40:00' });
  assert.equal(path(j), '/api/tx/sms%3A9/category');
  assert.deepEqual(body(j), { was: [F, ALC], to: H, id: 'c2' });
  const it = job(RCPT, F, { id: 'c3', n: 1, now: '2026-11-11T19:41:00' });
  assert.equal(it.was, ALC);
  assert.equal(it.what, 'SENF BELO VINO');
  assert.equal(path(it), '/api/tx/sms%3A9/items/1/category');
  assert.ok(job(CARD, E).id.length >= 8);                                      // id нажатия — сам, если не дан
});

test('итог словами: сменили, позиция, конфликт, очередь, отказ', () => {
  const j = job(CARD, E, { id: 'c1' });
  assert.deepEqual(result({ data: {} }, j), { kind: 'done', text: 'Сменили на «техника». Капуста написала в чат.' });
  const it = job(RCPT, F, { id: 'c3', n: 1 });
  assert.equal(result({ data: {} }, it).text,
    'SENF BELO VINO → «продукты». Остальной чек не тронут, следующие такие чеки — тоже «продукты». Капуста написала в чат.');
  const names = (a) => ({ [H]: 'хозяйство', 'Expenses:Family:Restaurants': 'рестораны' }[a]);
  assert.deepEqual(result({ error: 'conflict', data: { now: ['Expenses:Family:Restaurants'] } }, j, names), {
    kind: 'conflict', text: 'Запись уже изменили: сейчас «рестораны». Капуста спросила вас в чате, что оставить.' });
  // R-23 (ревью 26.11): человек уже в приложении — «когда вы откроете приложение» неверно
  assert.deepEqual(result({ error: 'down' }, j), { kind: 'queued',
    text: 'Капуста не отвечает. Смена в очереди: уйдёт сама, когда Капуста ответит — при следующем открытии.' });
  assert.deepEqual(result({ error: 'refused', detail: 'нельзя' }, j), { kind: 'refused', text: 'Не сменили: нельзя.' });
  assert.equal(result({ error: 'stale' }, j).kind, 'stale');
});

test('итог словами: Капуста ошиблась (М8: тело не прочитать) — «не сменили» и что делать, без кода ответа', () => {
  const j = job(CARD, E, { id: 'c1' });
  assert.deepEqual(result({ error: 'fault', detail: 'HTTP 200 · ответ не JSON' }, j), { kind: 'fault',
    text: 'Не сменили: Капуста ошиблась. Мак на связи — попробуйте ещё раз через минуту.' });
});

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

test('очередь — в CloudStorage под своим ключом (не снимок «Здоровья»); та же запись — последняя смена', async () => {
  assert.equal(QUEUE, 'recat_queue');
  assert.doesNotMatch(QUEUE, /^health_/);
  const cs = cloud();
  assert.deepEqual(await queue.load(cs), []);
  assert.equal(await queue.add(cs, job(CARD, E, { id: 'a' })), true);
  assert.equal(await queue.add(cs, job(CARD, 'Expenses:Family:Home', { id: 'b' })), true);
  assert.equal(await queue.add(cs, job(RCPT, F, { id: 'c', n: 1 })), true);
  assert.deepEqual((await queue.load(cs)).map((x) => x.id), ['b', 'c']);
  await queue.drop(cs, 'b');
  assert.deepEqual((await queue.load(cs)).map((x) => x.id), ['c']);
  assert.deepEqual(await queue.load(null), []);                                  // старый клиент — очереди нет
  assert.equal(await queue.add(null, job(CARD, E)), false);
});

test('очередь не больше 4096 знаков: не влезло — не кладём', async () => {
  const cs = cloud();
  let ok = true;
  for (let i = 0; ok && i < 100; i += 1) ok = await queue.add(cs, job({ ...CARD, ref: `add:${i}` }, E, { id: `x${i}` }));
  assert.equal(ok, false);
  assert.ok(cs.items[QUEUE].length <= 4096);
});

test('при открытии очередь уходит по порядку: сменили, конфликт, отказ — из очереди; Мак молчит — ждёт дальше', async () => {
  const cs = cloud();
  for (const id of ['a', 'b', 'c', 'd']) await queue.add(cs, job({ ...CARD, ref: `add:${id}` }, E, { id }));
  const answers = { a: { data: {} }, b: { error: 'conflict', data: { now: [F] } }, c: { error: 'refused', detail: 'x' },
    d: { error: 'down' } };
  const sent = [];
  const out = await flush(cs, async (j) => { sent.push(j.id); return answers[j.id]; });
  assert.deepEqual(sent, ['a', 'b', 'c', 'd']);
  assert.deepEqual(out, { done: 1, conflicts: 1, left: 1, refused: ['Не сменили «Сушилка» на «техника»: x.'] });   // М17
  assert.deepEqual((await queue.load(cs)).map((x) => x.id), ['d']);
  const again = await flush(cs, async () => ({ error: 'down' }));
  assert.deepEqual(again, { done: 0, conflicts: 0, left: 1, refused: [] });
});

test('при открытии: Капуста ошиблась на смене — смена ждёт следующего открытия, остальные уходят (М8: не терять)', async () => {
  const cs = cloud();
  for (const id of ['a', 'b']) await queue.add(cs, job({ ...CARD, ref: `add:${id}` }, E, { id }));
  const answers = { a: { error: 'fault', detail: 'HTTP 503 · ledger не грузится' }, b: { data: {} } };
  const sent = [];
  const out = await flush(cs, async (j) => { sent.push(j.id); return answers[j.id]; });
  assert.deepEqual(sent, ['a', 'b']);
  assert.deepEqual(out, { done: 1, conflicts: 0, left: 1, refused: [] });
  assert.deepEqual((await queue.load(cs)).map((x) => x.id), ['a']);
});

// CloudStorage Telegram отвечает не сразу: колбэк — в следующем обороте; так видны гонки чтения и записи очереди
function slowCloud() {
  const c = cloud();
  return { items: c.items, setItem: (k, v, cb) => setImmediate(() => c.setItem(k, v, cb)),
    getItem: (k, cb) => setImmediate(() => c.getItem(k, cb)), getKeys: (cb) => setImmediate(() => c.getKeys(cb)) };
}
const ids = async (cs) => (await queue.load(cs)).map((x) => x.id);
const jobOf = (id) => job({ ...CARD, ref: `add:${id}` }, E, { id });

test('две смены подряд, не дожидаясь записи, — обе в очереди (М7: запись по очереди, было: вторая затирала первую)', async () => {
  const cs = slowCloud();
  await Promise.all([queue.add(cs, jobOf('a')), queue.add(cs, jobOf('b'))]);
  assert.deepEqual(await ids(cs), ['a', 'b']);
});

test('смена, сделанная во время отправки очереди, не теряется и уходит в ту же отправку (М7)', async () => {
  const cs = slowCloud();
  await queue.add(cs, jobOf('a'));
  const sent = [];
  const out = await flush(cs, async (j) => {
    sent.push(j.id);
    if (j.id === 'a') await queue.add(cs, jobOf('b'));
    return { data: {} };
  });
  assert.deepEqual(sent, ['a', 'b']);
  assert.deepEqual(out, { done: 2, conflicts: 0, left: 0, refused: [] });
  assert.deepEqual(await ids(cs), []);
});

test('Мак замолчал во время отправки — смена, сделанная в это время, остаётся в очереди вместе с неотправленной (М7)', async () => {
  const cs = slowCloud();
  await queue.add(cs, jobOf('a'));
  const out = await flush(cs, async (j) => {
    if (j.id === 'a') await queue.add(cs, jobOf('b'));
    return { error: 'down' };
  });
  assert.deepEqual(await ids(cs), ['a', 'b']);
  assert.equal(out.left, 2);
});

test('смену отменили («Отменить») во время отправки очереди — она не уходит и не возвращается в очередь (М7)', async () => {
  const cs = slowCloud();
  for (const id of ['a', 'b']) await queue.add(cs, jobOf(id));
  const sent = [];
  await flush(cs, async (j) => {
    sent.push(j.id);
    if (j.id === 'a') await queue.drop(cs, 'b');
    return { data: {} };
  });
  assert.deepEqual(sent, ['a']);
  assert.deepEqual(await ids(cs), []);
});

test('все категории — в два уровня (решение 39): верхние; у категории с подкатегориями — они, первой — она сама', () => {
  const v = picker(CARD, {});
  assert.deepEqual(v.groups.map((g) => [g.name, g.subs]), [['хозяйство', 0], ['продукты', 1], ['техника', 0], ['дом', 0],
    ['одежда', 0], ['подарки', 0]]);
  assert.equal(v.groups[0].hint, 'сейчас');
  const food = picker(RCPT, { group: F, chosen: F, item: 1 });
  assert.equal(food.groupTitle, 'Продукты');
  assert.deepEqual(food.subs.map((c) => [c.name, c.hint, c.on]), [['продукты — без подкатегории', '', true],
    ['алкоголь', 'сейчас', false]]);
  assert.deepEqual(food.button, { label: 'Сменить на «продукты»', disabled: false });
  assert.equal(picker(RCPT, { item: 1 }).groups.find((g) => g.account === F).hint, 'сейчас: алкоголь');
  assert.equal(picker(RCPT, { item: 1, chosen: ALC }).groups.find((g) => g.account === F).on, false, 'T2: галочка — только у выбранной');
  assert.equal(picker(RCPT, { item: 1, chosen: ALC }).groups.find((g) => g.account === F).hint, 'выбрано: алкоголь');
  assert.deepEqual(picker(CARD, { q: 'алк' }).all.map((c) => c.name), ['алкоголь']);   // поиск — и по подкатегориям
  assert.equal(picker(CARD, { q: 'алк' }).groups, null);
});

// K1: чек, где архив чеков знает не всё — «без категории» в позиции, а ledger знает
const DR = 'Expenses:Family:Food:Drinks';
const SM = 'Expenses:Family:Food:Supermarket';
const UN = 'Expenses:Family:Uncategorized';
const CH2 = [['продукты', F], ['супермаркеты', SM], ['напитки', DR], ['алкоголь', ALC], ['банк', 'Expenses:Family:Bank'],
  ['путешествия', 'Expenses:Family:Travel'], ['хозяйство', H], ['сладкое', 'Expenses:Family:Food:Sweets']]
  .map(([name, account]) => ({ name, account }));
const COLA = { ...CARD, ref: 'sms:c', where: 'Maxi', cats: ['супермаркеты', 'напитки'],
  change: { accounts: [SM, DR], choices: CH2 },
  postings: [{ account: 'Assets:Family:UniCredit:RSD', name: 'UniCredit', number: -664.68 },
    { account: SM, name: 'супермаркеты', number: 499.69 }, { account: DR, name: 'напитки', number: 164.99 }],
  similar: [{ ref: 'sms:p', where: 'Maxi', cats: ['супермаркеты', 'напитки', 'сладкое'] }],
  receipt: { number: 'R1', items: [
    { name: 'Coca-Cola Zero', kind: 'кола', total: 164.99, account: UN, cat: 'без категории' },
    { name: 'Jabuka', kind: 'яблоки', total: 34.32, account: UN, cat: 'без категории' },
    { name: 'Spagete', kind: 'макароны', total: 79.99, account: UN, cat: 'без категории' },
    { name: 'Tortilja', kind: 'соленья', total: 169.99, account: SM, cat: 'супермаркеты' }] } };

test('K1: позиция «без категории» в архиве берёт категорию из проводки ledger — по сумме; «как в записи»', () => {
  const e = itemCats(COLA);
  assert.deepEqual(e.map((x) => [x.account, x.cat, x.ledger]), [
    [DR, 'напитки', true], [SM, 'супермаркеты', true], [SM, 'супермаркеты', true], [SM, 'супермаркеты', false]]);
});

test('K1: одна расходная категория в записи — её получают все позиции без категории', () => {
  const one = { ...COLA, postings: [COLA.postings[0], { account: SM, name: 'супермаркеты', number: 449 }] };
  assert.deepEqual(itemCats(one).slice(0, 3).map((x) => x.cat), ['супермаркеты', 'супермаркеты', 'супермаркеты']);
});

test('K1: ledger не знает (нет проводок расходов) — остаётся «без категории»', () => {
  const none = { ...COLA, postings: [COLA.postings[0]] };
  assert.equal(itemCats(none)[0].cat, 'без категории');
  assert.equal(itemCats(none)[0].ledger, false);
});

test('K1: выбор для позиции — текущая из ledger «сейчас»; «Часто»: свои, затем та же ветка, без Банка и Путешествий', () => {
  const v = picker(COLA, { item: 0 });
  assert.equal(v.often[0].name, 'напитки');
  assert.equal(v.often[0].hint, 'сейчас');
  const names = v.often.map((c) => c.name);
  assert.ok(names.length <= 5);
  assert.ok(!names.includes('банк') && !names.includes('путешествия'), names.join());
  assert.ok(names.includes('супермаркеты') && names.includes('сладкое'), 'использованные у этого магазина и ветка Food');
});

test('K1: у позиции без своей ветки чужие категории не добавляются', () => {
  const v = picker({ ...COLA, receipt: { ...COLA.receipt, items: [{ ...COLA.receipt.items[0], account: H, cat: 'хозяйство' }] } }, { item: 0 });
  assert.deepEqual(v.often.map((c) => c.name).slice(0, 1), ['хозяйство']);
  assert.ok(!v.often.some((c) => c.name === 'банк'));
});

// М18 (стенд, фаза 6: add:817223 «Личные нужды 530» — «uncategorized»): текущей категории нет среди вариантов смены
// (сервер их не даёт для Uncategorized) — её имя из проводок карточки, как его пишет сервер, а не хвост имени счёта
test('М18: текущая категория вне вариантов смены — имя с сервера (проводки), не слово ledger', () => {
  const U = 'Expenses:Family:Uncategorized';
  const card = { ...CARD, ref: 'add:817223', where: 'Личные нужды', cats: ['личные нужды'],
    change: { accounts: [U], choices: CHOICES },
    postings: [{ account: U, name: 'личные нужды', number: 530 }, { account: 'Assets:Family:Cash:Aleksey:RSD', name: 'нал Алексея', number: -530 }] };
  assert.equal(category(card).text, 'личные нужды');
  const j = job(card, H, { id: 'u1', now: '2026-11-20T10:00:00' });
  assert.equal(j.from, 'личные нужды');
  assert.equal(result({ error: 'conflict', data: { now: [U] } }, j, (a) => a).kind, 'conflict');
});
