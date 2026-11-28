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
// месяца — свой ответ (термин в выводе «Здоровья» открывает именно его, js/health.js). S1 (ревью ui2, помощь 3: у
// «тратим отложенное» и «перерасход» был один ответ «норма исчерпана»): ответ говорит условие, по которому fin выбирает
// слово (budget.py, _compute): в норме — не больше плана на сегодня; быстрее плана — больше плана, но в норме;
// отложенное — сверх нормы, но в пределах дохода без «отложить»; сверх дохода — и за ним; перерасход — сверх нормы, а
// суммы «отложить» у месяца нет (норма не от дохода)
const TOPICS = [
  { id: 'zone-ok', group: 'health', q: 'Что значит «в норме»?',
    a: 'Траты не обгоняют план на сегодня, то есть часть нормы за прошедшие дни. Зелёная точка перед словом значит то же.' },
  { id: 'zone-fast', group: 'health', q: 'Что значит «тратим быстрее плана»?',
    a: 'Потратили больше плана на сегодня, но норма ещё не кончилась. Если тратить так же, она кончится раньше конца месяца. Жёлтая точка значит то же.' },
  { id: 'zone-savings', group: 'health', q: 'Что значит «норма кончилась»?',
    a: 'Норма месяца кончилась, но траты ещё не съели деньги, которые в этом месяце собирались отложить: новые траты идут из них. Оранжевая точка значит то же.' },
  { id: 'zone-income', group: 'health', q: 'Что значит «сверх дохода»?',
    a: 'Траты месяца больше всего дохода месяца: кончились и норма, и то, что собирались отложить, разницу берём из запасов. Красная точка значит то же.',
    a_family: 'Траты месяца больше денег, которые семья получила за месяц: кончились и норма, и то, что собирались отложить, разницу берём из запасов. Красная точка значит то же.' },
  { id: 'zone-over', group: 'health', q: 'Что значит «перерасход»?',
    a: 'Норма месяца кончилась, а суммы «отложить» у этого месяца в бюджете нет: каждая новая трата идёт сверх нормы, из запасов. Красная точка значит то же.' },
  { id: 'zone-none', group: 'health', q: 'Что значит «нормы нет»?',
    a: 'Месяц до начала учёта: курса евро на 1\u2011е число нет, поэтому нет нормы и лимитов. Видны только траты. Серая точка значит то же.' },
  { id: 'norm', group: 'health', q: 'Что такое норма?',
    a: 'Сколько можно потратить за месяц на переменные траты. Это то, что остаётся после обязательных и регулярных платежей.',
    a_family: 'Сколько семья может потратить за месяц на переменные траты, кроме обязательных и регулярных платежей.' },
  { id: 'plan-today', group: 'health', q: 'Что такое «план на сегодня»?',
    a: 'Сколько нормы можно было потратить к сегодняшнему дню при ровном темпе: норма, умноженная на долю прошедшего месяца. На полосе это тонкая черта: заливка правее черты значит, что тратим быстрее плана.' },
  { id: 'per-day', group: 'health', q: 'Что значит «можно в день»?',
    a: 'Остаток нормы, делённый на оставшиеся дни месяца вместе с сегодняшним. Если остатка нет, вместо этого написано «норма кончилась».' },
  { id: 'limits', group: 'health', q: 'Что такое лимиты и как читать полоску?',
    a: 'Лимит: сумма на категорию в месяц. Заливка полоски показывает, сколько потрачено, тонкая черта показывает план на сегодня, а под полоской написано, сколько осталось. Сверх лимита заливка кончается у черты лимита, дальше идёт штриховка и слово «сверх N»: оранжевая, если перерасход никто не покрыл, серая, если его покрыл резерв.' },
  { id: 'over', group: 'health', q: 'Что значит «сверх N»?',
    a: 'Насколько траты вышли за свой лимит или за норму месяца. У 🔁 регулярных и 📌 обязательных платежей есть обычная сумма. Платёж больше обычного: в «Потрачено за месяц» идёт только то, на сколько он больше.' },
  { id: 'reserve', group: 'health', q: 'Что такое резерв?',
    a: 'Часть нормы без своей категории. Он покрывает перерасход других лимитов и траты без категории, покрытый перерасход отмечен серой штриховкой и спокойным «сверх N». Когда резерв кончился, штриховка и «сверх N» оранжевые.' },
  { id: 'snapshot', group: 'health', q: 'Что значит «данные на …»?',
    a: 'Мак с Капустой сейчас не отвечает или ответил ошибкой, поэтому показан последний сохранённый снимок «Здоровья». «Повторить» проверяет связь заново.' },
  { id: 'month-more', group: 'health', q: 'Что под «Подробнее» на «Здоровье»?',
    a: 'Как перерасход лимитов сложился в итог месяца, прогноз на конец месяца с кривой трат и сколько ещё можно потратить, если ничего не откладывать.',
    a_family: 'Как перерасход лимитов сложился в итог месяца и прогноз на конец месяца с кривой трат.' },
  { id: 'forecast', group: 'health', q: 'Что значит «прогноз на конец месяца»?',
    a: 'Сколько выйдет за месяц, если тратить так же, как в прошедшие дни. На кривой под ним видны траты по дням, план и прогноз пунктиром.' },
  { id: 'pin', group: 'health', q: 'Как поставить нужный лимит первым?',
    a: 'Откройте лимит и нажмите «Закрепить на „Здоровье“»: он встанет первым в списке. Сначала идут закреплённые, потом лимиты сверх, потом те, где ушла большая доля; «Показать все» раскрывает остальные.' },
  { id: 'income', group: 'health', only: 'all', q: 'Что значит «если ничего не откладывать»?',
    a: 'Доход месяца без обязательных и регулярных платежей, расходов ПР и всех трат: столько ещё можно потратить, если в этом месяце ничего не откладывать. Эту строку видите только вы. Если потрачено больше, написано «сверх N».' },
  { id: 'balances', group: 'balances', q: 'Что показывают «Остатки»?',
    a: 'Сколько денег в каждом кошельке и на каждом счёте сейчас, а у прошлого месяца на его последний день. Нажмите строку, и откроются операции этого счёта за месяц.' },
  { id: 'balances-sum', group: 'balances', q: 'Что входит в итог остатков?',
    a: 'Наличные, карты и счета в динарах по курсу НБС. Бизнес и долги показаны отдельно и в итог не входят.' },
  { id: 'budget', group: 'budget', q: 'Что показывает «Бюджет»?',
    a: 'Куда идёт доход месяца: обязательные траты, регулярные платежи, лимиты, резерв и норма. У каждого лимита видно, сколько потрачено и сколько осталось.',
    a_family: 'Из чего складывается норма: лимиты и резерв. У каждого лимита видно, сколько потрачено и сколько осталось.' },
  { id: 'mandatory', group: 'budget', q: 'Что такое «Обязательные» и «Регулярные платежи»?',
    a: '📌 Обязательные: жильё, кредит РФ и коммуналка. 🔁 Регулярные: подписки, связь, учёба и другие траты каждого месяца. Платёж больше обычного: в «Потрачено за месяц» идёт только то, на сколько он больше.' },
  { id: 'savings', group: 'budget', only: 'all', q: 'Что значит «Отложить»?',
    a: 'Сколько из дохода месяца собираемся отложить; на полосе долей эти деньги контуром, их не тратят. Если траты выходят за норму, сначала уходят они: на «Здоровье» это «норма кончилась».' },
  { id: 'plan', group: 'budget', only: 'all', q: 'Что значит «Деньги на месяц»?',
    a: 'Хватит ли наличных и карт на 1-е число на весь месяц: норму, обязательные и регулярные платежи. «Хватает» значит, что переводить себе со счёта ПР не нужно, иначе видно, сколько перевести.' },
  { id: 'marks', group: 'ops', q: 'Что значат значки 🔁 и 📌?',
    a: '🔁 значит регулярную трату, 📌 обязательную. Платёж больше обычного: в «Потрачено за месяц» идёт только то, на сколько он больше. Жильё и кредит РФ в «Потрачено за месяц» не идут совсем.' },
  { id: 'transfers', group: 'ops', q: 'Что такое перелив?',
    a: 'Деньги между своими кошельками и счетами: снять нал, положить в шкаф. Это не трата и в «Потрачено за месяц» не идёт. Кнопка «Только переводы» показывает в списке только их.' },
  { id: 'fx', group: 'ops', q: 'Что такое «выигрыш на обмене»?',
    a: 'При обмене валюты Капуста сравнивает ваш курс с курсом НБС: лучше курса значит выигрыш, хуже значит потеря. Выигрыш виден зелёным «+N», потеря видна как «−N» со словом «потеря». Эта разница идёт в бюджет как «обмен валюты».' },
  { id: 'day-total', group: 'ops', q: 'Что значит «без регулярных и обязательных»?',
    a: 'Траты дня без 🔁 регулярных и 📌 обязательных. «Потрачено за месяц» на «Здоровье» и «По дням» добавляют к ним то, на сколько платёж больше обычного, поэтому чисел два. Минус значит, что в этот день вернули больше, чем потратили.' },
  { id: 'receipt', group: 'ops', q: 'Что даёт чек в операции?',
    a: 'Если к трате привязан чек, в карточке видны его позиции с ценами. Категорию можно сменить у всей траты или у одной позиции.' },
  { id: 'in-limits', group: 'cats', q: 'Чем «В лимитах» отличается от «Все траты»?',
    a: '«В лимитах» считает так же, как градусник на «Здоровье». «Все траты» показывают расходы целиком, без правил норм и лимитов.' },
  { id: 'compare', group: 'cats', q: 'Что значит «к прошлому периоду»?',
    a: 'Разница с прошлым периодом той же длины; если период идёт, сравниваем те же дни. Над полосой разница сказана словами, в строках категорий она показана стрелкой: вверх значит потратили больше, вниз значит меньше.' },
];

export const TOPIC_IDS = TOPICS.map((t) => t.id);

// T3 (ревью ui2, раунд 4: помощь 3): ответ говорит слова, «Что делать» говорит шаг. Строка без тире и без слов про ПР, налоги и доход:
// её читает и Ангелина
const DO = {
  'zone-fast': 'посмотрите лимиты с самой длинной заливкой: нажмите на строку, там видны самые большие траты.',
  'zone-savings': 'откройте «Категории» и посмотрите самые большие траты.',
  'zone-income': 'откройте «Категории» и посмотрите самые большие траты.',
  'zone-over': 'откройте «Категории» и посмотрите самые большие траты.',
  'per-day': 'если сумма маленькая, нажмите на лимит с самой длинной заливкой и посмотрите его траты.',
  limits: 'нажмите на лимит: откроются его траты за месяц.',
  over: 'посмотрите самые большие траты лимита: нажмите на строку.',
  reserve: 'нажмите на лимит со штриховкой: увидите, какие траты вышли за него.',
  snapshot: 'нажмите «Повторить». Если не вышло, подождите минуту: Мак мог уснуть.',
  forecast: 'если прогноз выше нормы, посмотрите самые большие лимиты и сократите траты в них.',
  budget: 'нажмите на лимит, чтобы увидеть его траты.',
  plan: 'если названа сумма, переведите её себе со счёта ПР.',
  transfers: 'если в списке мало трат, выключите «Только переводы».',
  fx: 'если потеря большая, перед следующим обменом сверьте курс с курсом НБС.',
  receipt: 'если категория позиции не та, откройте трату и смените её у этой позиции.',
  'in-limits': 'чтобы увидеть все расходы, выберите «Все траты».',
  compare: 'нажмите на категорию со стрелкой вверх: увидите, на что ушло больше.',
};

export function topicsFor({ family }) {
  return TOPICS.filter((t) => !(family && t.only === 'all'))
    .map((t) => ({ id: t.id, group: t.group, q: t.q, a: family && t.a_family ? t.a_family : t.a, do: DO[t.id] || null }));
}

// эмодзи в тексте — для глаз; диктор слышит слова (иначе «круговая стрелка», «кнопка-канцелярская»)
const SAY = { '🔁': 'значок регулярной траты', '📌': 'значок обязательной траты' };
export const say = (text) => String(text).split(/(🔁|📌)/).map((p) => (SAY[p]
  ? [h('span', { 'aria-hidden': 'true' }, p), h('span', { class: 'sr' }, ` ${SAY[p]} `)] : p));

const QUESTION = ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M9.6 9.4a2.5 2.5 0 1 1 3.6 2.3c-.8.4-1.2.9-1.2 1.8', 'M12 17h.01'];

export const term = (id, ...kids) => h('button', { type: 'button', class: 'term', 'data-help': id, 'data-focus': `term:${id}` }, ...kids);

export const helpButton = (screen) => h('button', { type: 'button', class: 'help-btn', 'aria-label': 'Справка',
  'data-help': `screen:${screen}`, 'data-focus': `help:${screen}` }, icon(QUESTION, 22));

const norm = (s) => s.toLowerCase().replace(/ё/g, 'е');
export const matches = (t, q) => !q.trim() || norm(`${t.q} ${t.a}`).includes(norm(q.trim()));

// какие разделы «Все вопросы» человек раскрыл или закрыл сам: лист рисуется заново при каждой перерисовке экрана
const toggled = new Map();
const CHEVRON = 'M6 9l6 6 6-6';

// P5 (повтор ревью, помощь): экран, названный в «Что делать» («Категории», «Операции», «Бюджет»), — ссылка: закрывает
// лист и открывает экран (go из app.js). Нет go — обычный текст
export const SCREEN_LINKS = { Категории: 'cats', Операции: 'ops', Бюджет: 'budget' };
function doLine(text, go) {
  if (!go) return [` ${text}`];
  return [' ', ...text.split(/(«(?:Категории|Операции|Бюджет)»)/).map((p) => {
    const name = p.replace(/[«»]/g, '');
    return SCREEN_LINKS[name] && p !== name ? h('button', { type: 'button', class: 'link help-go', 'data-focus': `help-go:${SCREEN_LINKS[name]}`,
      on: { click: () => go(SCREEN_LINKS[name]) } }, p) : p;
  })];
}

const card = (t, cls, key, extra = {}, level = 'h4', go = null) => h('section', { class: cls, ...extra },
  h(level, { tabindex: '-1', 'data-focus': key }, say(t.q)), h('p', {}, say(t.a)),
  t.do ? h('p', { class: 'help-do' }, h('strong', {}, 'Что делать:'), ...doLine(t.do, go)) : null);

export function helpSheet({ family, topic, q = '', close, query, go = null }) {
  const topics = topicsFor({ family });
  const screenOf = topic && topic.startsWith('screen:') ? topic.slice(7) : null;
  const picked = topic && !screenOf ? topics.find((t) => t.id === topic) : null;
  const pick = picked ? card(picked, 'help-item help-pick', 'help-pick', { 'data-help-pick': picked.id, 'aria-current': 'true' }, 'h3', go) : null;
  const items = topics.map((t) => ({ t, el: card(t, 'help-item', `help-q:${t.id}`, { 'data-help-item': t.id }, 'h4', go) }));
  const groups = GROUPS.map((g) => ({ g, items: items.filter((i) => i.t.group === g.id), el: null })).filter((x) => x.items.length);
  const initial = (id) => (toggled.has(id) ? toggled.get(id) : id === screenOf);
  for (const x of groups) {
    const el = h('details', { class: 'help-group', 'data-help-group': x.g.id, open: initial(x.g.id) },
      h('summary', { class: 'help-sum', 'data-focus': `help-g:${x.g.id}` }, h('span', {}, x.g.title), icon(CHEVRON, 20)),
      ...x.items.map((i) => i.el));
    el.addEventListener('toggle', () => { if (el.open !== undefined) toggled.set(x.g.id, !!el.open); });
    x.el = el;
  }
  const empty = h('p', { class: 'help-empty muted', role: 'status' }, '');
  const apply = (value) => {
    const searching = value.trim() !== '';
    let n = 0;
    for (const i of items) {
      i.el.hidden = !matches(i.t, value) || (!searching && picked && i.t.id === picked.id);
      if (!i.el.hidden) n += 1;
    }
    if (pick) pick.hidden = searching;
    for (const x of groups) {
      x.el.hidden = x.items.every((i) => i.el.hidden);
      if (searching) x.el.setAttribute('open', '');
      else if (initial(x.g.id)) x.el.setAttribute('open', '');
      else x.el.removeAttribute('open');
    }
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
      h('div', { class: 'help-body' }, pick,
        h('section', { class: 'help-all' }, h('h3', { tabindex: '-1', 'data-focus': 'help-all' }, 'Все вопросы'),
          ...groups.map((x) => x.el)), empty)));
}

// куда поставить фокус и прокрутку при открытии: ответ на тему (выделен), раздел «?» экрана или заголовок листа.
// Новое открытие — разделы снова по умолчанию
export function reveal(root, topic) {
  toggled.clear();
  const screen = topic && topic.startsWith('screen:') ? topic.slice(7) : null;
  const pick = topic && !screen ? root.querySelector(`[data-help-pick="${topic}"]`) : null;
  const group = screen ? root.querySelector(`[data-help-group="${screen}"]`) : null;
  const box = pick || group;
  const target = box ? box.querySelector(pick ? 'h3' : 'summary') : root.querySelector('.help-head h2');
  if (!target) return;
  target.focus({ preventScroll: true });
  if (box && box.scrollIntoView) box.scrollIntoView({ block: 'start' });
}

// закрыли лист — фокус на ту же кнопку: n-ю среди кнопок с этим data-help
export function restore(root, trigger) {
  toggled.clear();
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
