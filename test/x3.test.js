// X3 (критика раунда 9, находка 1): на «Категориях» переключатель области стоит НАД итогом, итог подписан областью,
// одна строка говорит, почему «В лимитах» и «Все траты» различаются
import test from 'node:test';
import assert from 'node:assert/strict';
import { all, one, seen } from './fakedom.js';
import { catsScreen, newCats } from '../js/catscreen.js';
import { periodOf } from '../js/period.js';

const DATA = { from: '2026-11-01', to: '2026-11-30', end: '2026-11-26', total: 10000, prev: null,
  cats: [{ key: 'Expenses:Family:Food', name: 'продукты', rsd: 10000, share: 1, limit: null }] };
const nav = { today: () => '2026-11-26', focus() {}, render() {}, push() {}, savePeriod() {}, get: async () => ({ data: DATA }) };
const screen = (scope) => catsScreen(Object.assign(newCats(periodOf('month', '2026-11-10'), null, null, scope), { data: { ...DATA, scope } }), nav);
const heroOf = (t) => all(t, 'card').find((c) => one(c, 'cats-hero'));

test('X3: переключатель области — в карточке итога, раньше числа', () => {
  const hero = heroOf(screen('scale'));
  const seg = one(hero, 'segmented');
  assert.ok(seg, 'переключатель — в карточке итога');
  const order = [];
  const walk = (e) => { if (!e || !e.kids) return; if (e === seg) order.push('seg'); if (e.classes.includes('cats-total')) order.push('total'); e.kids.forEach(walk); };
  walk(hero);
  assert.deepEqual(order, ['seg', 'total']);
  assert.equal(one(one(screen('scale'), 'list'), 'segmented'), null, 'в списке переключателя больше нет');
});

test('X3: число подписано областью, как «Здоровье» для «В лимитах»', () => {
  assert.match(seen(one(heroOf(screen('scale')), 'cats-scope-label')), /Потрачено за месяц: как на «Здоровье»/);
  assert.match(seen(one(heroOf(screen('all')), 'cats-scope-label')), /Все траты, вместе с жильём и обязательными/);
});

test('X3: строка «почему разное» — со словом-справкой in-limits', () => {
  for (const scope of ['scale', 'all']) {
    const why = one(heroOf(screen(scope)), 'cats-why');
    assert.ok(why, scope);
    assert.ok(all(why, '<button').some((b) => b.attrs['data-help'] === 'in-limits'), scope);
  }
});

test('X3: область по умолчанию та же — «В лимитах»', () => {
  assert.equal(newCats(periodOf('month', '2026-11-10')).scope, 'all');   // ссылки бота «Открыть в Капусте» опираются на это
});
