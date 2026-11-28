// Справка (U2): лист с короткими ответами по экранам. Контракт для экранов:
//   term(id, ...слова)   — слово в тексте, кнопка с точечным подчёркиванием (.term); открывает лист на теме id
//   helpButton(screen)   — кнопка «?» в шапке; screen — health, balances, ops, cats (лист открывается на разделе)
//   [data-help="id"]     — любой элемент: клик, Enter и Space открывают лист (делегат bind в app.js)
// Темы (id фиксированы): TOPIC_IDS. Вид зрителя: Ангелине нет темы про доход и слов про ПР и налоги.
import { h, icon } from './dom.js';

export const GROUPS = [
  { id: 'health', title: 'Здоровье' },
  { id: 'balances', title: 'Остатки' },
  { id: 'budget', title: 'Бюджет' },
  { id: 'ops', title: 'Операции' },
  { id: 'cats', title: 'Категории' },
];

// a_family — другой ответ Ангелине; only: 'all' — тема только для вида Алексея. R1 (ревью ui2: язык 2, детектор —
// 30 длинных тире в справке): слова семьи, без тире-связок — двоеточие, запятая, отдельная фраза. У каждого слова зоны
// месяца — свой ответ (термин в выводе «Здоровья» открывает именно его, js/health.js)
const TOPICS = [
  { id: 'zone-ok', group: 'health', q: 'Что значит «в норме»?',
    a: 'Траты не обгоняют план на сегодня, то есть часть нормы за прошедшие дни. Зелёная точка перед словом значит то же.' },
  { id: 'zone-fast', group: 'health', q: 'Что значит «тратим быстрее плана»?',
    a: 'Потратили больше плана на сегодня, но норма ещё есть. Если тратить так же, она кончится раньше конца месяца. Жёлтая точка значит то же.' },
  { id: 'zone-savings', group: 'health', q: 'Что значит «тратим отложенное»?',
    a: 'Норма месяца исчерпана. Траты сверх неё идут из денег, которые в этом месяце собирались отложить. Оранжевая точка значит то же.' },
  { id: 'zone-income', group: 'health', q: 'Что значит «сверх дохода»?',
    a: 'Траты месяца больше всего дохода месяца: отложить уже нечего, разницу берём из запасов. Красная точка значит то же.',
    a_family: 'Траты месяца больше денег, которые семья получила за месяц: отложить уже нечего, разницу берём из запасов. Красная точка значит то же.' },
  { id: 'zone-over', group: 'health', q: 'Что значит «перерасход»?',
    a: 'Норма месяца исчерпана, и каждая новая трата идёт сверх неё. Красная точка значит то же.' },
  { id: 'zone-none', group: 'health', q: 'Что значит «нормы нет»?',
    a: 'Месяц до начала учёта: курса евро на 1\u2011е число нет, поэтому нет нормы и лимитов. Видны только траты. Серая точка значит то же.' },
  { id: 'norm', group: 'health', q: 'Что такое норма?',
    a: 'Сколько можно потратить за месяц на переменные траты. Это то, что остаётся после обязательных и регулярных платежей.',
    a_family: 'Сколько семья может потратить за месяц на переменные траты, кроме обязательных и регулярных платежей.' },
  { id: 'plan-today', group: 'health', q: 'Что такое «план на сегодня»?',
    a: 'Сколько нормы можно было потратить к сегодняшнему дню при ровном темпе: норма, умноженная на долю прошедшего месяца. На полосе это тонкая черта: заливка правее черты значит, что тратим быстрее плана.' },
  { id: 'per-day', group: 'health', q: 'Что значит «можно в день»?',
    a: 'Остаток нормы, делённый на оставшиеся дни месяца вместе с сегодняшним. Если остатка нет, вместо этого написано «норма исчерпана».' },
  { id: 'limits', group: 'health', q: 'Что такое лимиты и как читать полоску?',
    a: 'Лимит: сумма на категорию в месяц. Заливка полоски показывает, сколько потрачено, тонкая черта показывает план на сегодня, а под полоской написано, сколько осталось. Сверх лимита заливка кончается у черты лимита, дальше идёт штриховка и слово «сверх N»: оранжевая, если перерасход никто не покрыл, серая, если его покрыл резерв.' },
  { id: 'over', group: 'health', q: 'Что значит «сверх N»?',
    a: 'Насколько траты вышли за свой лимит или за норму месяца. У 🔁 регулярных и 📌 обязательных трат обычная сумма заложена заранее, и в «Потрачено» идёт только разница с ней.' },
  { id: 'reserve', group: 'health', q: 'Что такое резерв?',
    a: 'Часть нормы без своей категории. Он покрывает перерасход других лимитов и траты без категории, покрытый перерасход отмечен серой штриховкой и спокойным «сверх N». Когда резерв кончился, штриховка и «сверх N» оранжевые.' },
  { id: 'snapshot', group: 'health', q: 'Что значит «данные на …»?',
    a: 'Мак с Капустой сейчас не отвечает или ответил ошибкой, поэтому показан последний сохранённый снимок «Здоровья». «Повторить» проверяет связь заново.' },
  { id: 'income', group: 'health', only: 'all', q: 'Что такое «Весь доход, осталось»?',
    a: 'Доход месяца за вычетом всех трат. Эту строку видите только вы. Если ушло больше дохода, вместо остатка написано «сверх N».' },
  { id: 'balances', group: 'balances', q: 'Что показывают «Остатки»?',
    a: 'Сколько денег в каждом кошельке и на каждом счёте сейчас, а у прошлого месяца на его последний день. Нажмите строку, и откроются операции этого счёта за месяц.' },
  { id: 'balances-sum', group: 'balances', q: 'Что входит в итог остатков?',
    a: 'Наличные, карты и счета в динарах по курсу НБС. Бизнес и долги показаны отдельно и в итог не входят.' },
  { id: 'budget', group: 'budget', q: 'Что показывает «Бюджет»?',
    a: 'Куда идёт доход месяца: обязательные траты, регулярные платежи, лимиты, резерв и норма. У каждого лимита видно, сколько потрачено и сколько осталось.',
    a_family: 'Из чего складывается норма: лимиты и резерв. У каждого лимита видно, сколько потрачено и сколько осталось.' },
  { id: 'marks', group: 'ops', q: 'Что значат значки 🔁 и 📌?',
    a: '🔁 значит регулярную трату, 📌 обязательную. Их обычная сумма заложена в бюджет заранее, поэтому в «Потрачено» идёт только то, что вышло больше обычного. Жильё и кредит РФ в «Потрачено» не идут совсем.' },
  { id: 'transfers', group: 'ops', q: 'Что такое перелив?',
    a: 'Деньги между своими кошельками и счетами: снять нал, положить в шкаф. Это не трата и в «Потрачено» не идёт. Кнопка «Переводы» показывает такие операции в списке.' },
  { id: 'fx', group: 'ops', q: 'Что такое «выигрыш на обмене»?',
    a: 'При обмене валюты Капуста сравнивает ваш курс с курсом НБС: лучше курса значит выигрыш, хуже значит потеря. Выигрыш виден зелёным «+N», потеря видна как «−N» со словом «потеря». Эта разница идёт в бюджет как «обмен валюты».' },
  { id: 'day-total', group: 'ops', q: 'Что значит «без регулярных и обязательных»?',
    a: 'Траты дня без 🔁 регулярных и 📌 обязательных. «Потрачено» и «По дням» добавляют к ним разницу, если такая трата вышла больше обычного, поэтому чисел два. Минус значит, что в этот день вернули больше, чем потратили.' },
  { id: 'receipt', group: 'ops', q: 'Что даёт чек в операции?',
    a: 'Если к трате привязан чек, в карточке видны его позиции с ценами. Категорию можно сменить у всей траты или у одной позиции.' },
  { id: 'in-limits', group: 'cats', q: 'Чем «В лимитах» отличается от «Все траты»?',
    a: '«В лимитах» считает так же, как градусник на «Здоровье». «Все траты» показывают расходы целиком, без правил норм и лимитов.' },
  { id: 'compare', group: 'cats', q: 'Что значит «к прошлому периоду»?',
    a: 'Разница с прошлым периодом той же длины; если период идёт, сравниваем те же дни. Над полосой разница сказана словами, в строках категорий она показана стрелкой: вверх значит потратили больше, вниз значит меньше.' },
];

export const TOPIC_IDS = TOPICS.map((t) => t.id);

export function topicsFor({ family }) {
  return TOPICS.filter((t) => !(family && t.only === 'all'))
    .map((t) => ({ id: t.id, group: t.group, q: t.q, a: family && t.a_family ? t.a_family : t.a }));
}

const QUESTION = ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M9.6 9.4a2.5 2.5 0 1 1 3.6 2.3c-.8.4-1.2.9-1.2 1.8', 'M12 17h.01'];

export const term = (id, ...kids) => h('button', { type: 'button', class: 'term', 'data-help': id, 'data-focus': `term:${id}` }, ...kids);

export const helpButton = (screen) => h('button', { type: 'button', class: 'help-btn', 'aria-label': 'Справка',
  'data-help': `screen:${screen}`, 'data-focus': `help:${screen}` }, icon(QUESTION, 22));

const norm = (s) => s.toLowerCase().replace(/ё/g, 'е');
export const matches = (t, q) => !q.trim() || norm(`${t.q} ${t.a}`).includes(norm(q.trim()));

export function helpSheet({ family, topic, q = '', close, query }) {
  const topics = topicsFor({ family });
  const items = topics.map((t) => ({ t, el: h('section', { class: 'help-item', 'data-help-item': t.id },
    h('h4', { tabindex: '-1', 'data-focus': `help-q:${t.id}` }, t.q), h('p', {}, t.a)) }));
  const groups = GROUPS.map((g) => ({ g, items: items.filter((i) => i.t.group === g.id),
    el: null })).filter((x) => x.items.length);
  for (const x of groups) {
    x.el = h('section', { class: 'help-group', 'data-help-group': x.g.id },
      h('h3', { tabindex: '-1', 'data-focus': `help-g:${x.g.id}` }, x.g.title), ...x.items.map((i) => i.el));
  }
  const empty = h('p', { class: 'help-empty muted', role: 'status' }, '');
  const apply = (value) => {
    let n = 0;
    for (const i of items) { i.el.hidden = !matches(i.t, value); if (!i.el.hidden) n += 1; }
    for (const x of groups) x.el.hidden = x.items.every((i) => i.el.hidden);
    empty.hidden = n > 0;
    empty.textContent = n > 0 ? '' : `Ничего не нашли по «${value.trim()}». Спросите в чате с Капустой.`;
  };
  const input = h('input', { type: 'search', class: 'help-q', 'data-focus': 'help-search', placeholder: 'Найти в справке',
    enterkeyhint: 'search', 'aria-label': 'Поиск по справке', value: q, on: { input: (e) => {
      query(e.target.value); apply(e.target.value); } } });
  apply(q);
  return h('div', { class: 'sheet-back help-back', on: { click: (e) => { if (e.target === e.currentTarget) close(); } } },
    h('div', { class: 'sheet help-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Справка', tabindex: '-1', 'data-focus': 'sheet' },
      h('header', { class: 'help-head' },
        h('div', { class: 'help-title-row' }, h('h2', { tabindex: '-1', 'data-focus': 'help-title' }, 'Справка'),
          h('button', { type: 'button', class: 'link help-close', 'data-focus': 'help-close', on: { click: () => close() } }, 'Закрыть')),
        h('label', { class: 'search' }, icon(['M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z', 'M20 20l-4-4'], 18), input)),
      h('div', { class: 'help-body' }, ...groups.map((x) => x.el), empty)));
}

// куда поставить фокус и прокрутку при открытии: заголовок темы (или раздела), без темы — заголовок листа
export function reveal(root, topic) {
  const screen = topic && topic.startsWith('screen:') ? topic.slice(7) : null;
  const item = topic && !screen ? root.querySelector(`[data-help-item="${topic}"]`) : null;
  const group = screen ? root.querySelector(`[data-help-group="${screen}"]`) : null;
  const box = item || group;
  const target = box ? box.querySelector(item ? 'h4' : 'h3') : root.querySelector('.help-head h2');
  if (!target) return;
  target.focus({ preventScroll: true });
  if (box && box.scrollIntoView) box.scrollIntoView({ block: 'start' });
}

// закрыли лист — фокус на ту же кнопку: n-ю среди кнопок с этим data-help
export function restore(root, trigger) {
  if (!trigger) return;
  const el = [...root.querySelectorAll(`[data-help="${trigger.topic}"]`)][trigger.index || 0];
  if (el) el.focus({ preventScroll: true });
}

// делегат: клик, Enter и Space по [data-help]; у настоящей кнопки Enter и Space дают click сами
export function bind(doc, open) {
  const from = (e) => {
    const el = e.target && e.target.closest ? e.target.closest('[data-help]') : null;
    if (!el) return null;
    const topic = el.getAttribute('data-help');
    const same = doc.querySelectorAll ? [...doc.querySelectorAll(`[data-help="${topic}"]`)] : [];
    return { el, topic, index: Math.max(0, same.indexOf(el)) };
  };
  doc.addEventListener('click', (e) => {
    const t = from(e);
    if (!t) return;
    if (e.preventDefault) e.preventDefault();
    open(t.topic, { topic: t.topic, index: t.index });
  });
  doc.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const t = from(e);
    if (!t || ['BUTTON', 'A', 'INPUT', 'SUMMARY'].includes(t.el.tagName)) return;
    e.preventDefault();
    open(t.topic, { topic: t.topic, index: t.index });
  });
}
