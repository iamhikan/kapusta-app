// «Бюджет» (этап 7) — продолжение «Все лимиты» на «Здоровье»: ответ /api/budget -> что видит человек. Куда идёт доход
// (fin limits) и деньги на месяц (fin plan) — только Алексею: Ангелине сервер их не шлёт (решение 11).
import { amountLines, diff, fmt, LEFT_LABEL, limitsHeadOf, monthLine, OVER_HINT, quietOf, SOFT } from './health.js';
import { monthTitle } from './ops.js';
import { FX, dealOf, regularOf } from './regular.js';

const FOR_MONTH = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь',
  'ноябрь', 'декабрь'];
// доли дохода (R1, ревью ui2: согласованность 2 — норма была цветом ссылки, регулярные — оранжевым, как «сверх»):
// нейтральная лестница чернил текста --split-1…5 (style.css), «Отложить» — контуром: эти деньги не тратятся
const COLORS = { norm: 'var(--split-1)', Обязательные: 'var(--split-2)', 'Регулярные платежи': 'var(--split-3)',
  ПР: 'var(--split-4)', Отложить: 'var(--split-5)' };
const NORM = 'Норма — переменные траты';   // решение 59: одна подпись нормы на экране
const OF_MONTH = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября',
  'ноября', 'декабря'];

// решение 82: /api/budget label лимита не шлёт (его шлёт только /api/health) — строка лимита словом приложения, в
// «Операции» уходит имя budget.yaml (key)
const LABEL = { 'курсовые разницы': 'обмен валюты' };

const strip = (s) => (s || '').replace(/^\(|\)$/g, '');
// решение 61: «в ср. с 05.2026» сервера — «в среднем с мая 2026», «в ср.» — «в среднем»; решение 98 (ответ 6):
// «медиана за 3 мес.» — «обычно за месяц» (слово статистики Ангелине ничего не даёт)
const avg = (s) => s.replace(/^в ср\.(?: с (\d\d)\.(\d{4}))?/, (_, m, y) => (m ? `в среднем с ${OF_MONTH[Number(m) - 1]} ${y}` : 'в среднем'))
  .replace(/^медиана за \d+ мес\.$/, 'обычно за месяц');

// R-15 (ревью 26.11): под суммой строки — одно понятие словами. Жильё и кредит РФ — basis сервера, как в шапке их
// «Операций» («по договору 650 €», «по графику 25 000 ₽»); сумма регулярной из budget.yaml («5 €») — «в норме 5 €»
const BARE = /^[\d\s\u00a0]+(?:[,.]\d+)?\s?(?:€|₽|\$|RSD|EUR|RUB)$/u;

function noteOf(r, regularGroup, env) {
  const note = avg(strip(r.note));
  const e = env.get(r.name);
  if (e && e.contract && e.basis) return e.basis;
  return regularGroup && BARE.test(note) ? `в норме ${note}` : note;
}

// значки групп — как метки в «Операциях» и в чате (решение 97): 📌 обязательные, 🔁 регулярные
const GLYPH = { Обязательные: '📌' };
const glyphOf = (name) => GLYPH[name] || (/^Регулярные/.test(name) ? '🔁' : '');

// R-11 (решение 98, ответ 5): строка регулярной (и коммуналки) — потрачено против суммы в норме и полоса, как у лимита
// (решение 78, правка 1): перебор — плашкой «+N», штриховкой и подписью про «Потрачено», как на «Здоровье» (R-9).
// Числа — envelopes «Здоровья» месяца; limit — сумма с конвертом (спортпит), под полосой — из чего она. Вернули больше,
// чем потратили (обмен с выигрышем, R-13), — без полосы и «из»: «+189», словами — в подписи. Повтор ревью p46a (язык):
// «выигрыш на обмене» (было «к курсу НБС»), «сверх нормы» (было «перебор») — как на «Здоровье» и в чате.
// Повтор 2 ревью p48a (находка 1): «+N» — только выигрыш, и он зелёный (было без цвета рядом с красной плашкой
// перерасхода); потеря на обмене в пределах нормы — «−N» и «потеря на обмене», как строка обмена в «Операциях»
function withGauge(row, e, note, quiet = false) {
  const norm = BARE_NOTE.test(note) ? note : '';
  if (e.spent < 0) {
    const word = row.name === FX ? 'выигрыш на обмене' : 'вернули больше, чем потратили';
    return { ...row, sum: `+${fmt(-e.spent)}`, tone: 'good', note: [word, norm].filter(Boolean).join(' · ') };
  }
  if (row.name === FX && e.spent > 0 && !(e.over > 0)) {
    return { ...row, sum: fmt(-e.spent), tone: 'warn', note: ['потеря на обмене', norm].filter(Boolean).join(' · ') };
  }
  const over = e.over > 0 && diff(e.spent, e.limit) > 0;   // S1: «сверх N» — разница показанных чисел
  const limitAt = over ? e.limit / e.spent : null;
  // T1: что перебор 🔁 📌 делает с «Потрачено» — одной фразой у группы (OVER_HINT), не под каждой строкой
  const hint = over ? ''
    : e.carry ? `в норме ${fmt(e.norm)} + конверт ${fmt(e.carry)}` : BARE_NOTE.test(note) ? note : '';
  return { ...row, note: '', gauge: { name: row.name, focus: `regular:${row.name}`, spent: fmt(e.spent), limit: fmt(e.limit),
    over: over ? `сверх\u00a0${fmt(diff(e.spent, e.limit))}` : '', fill: limitAt ?? (e.limit > 0 ? Math.min(1, e.spent / e.limit) : 0), limitAt,
    color: over ? (quiet ? SOFT : 'var(--over)') : 'var(--bar-used)', state: '', hint } };   // этап V: полоса — как у лимита; X1: тише в спокойном месяце
}
const BARE_NOTE = /^в норме /;

// решение 81: месяц без курса (до начала учёта) — сервер шлёт пустой бюджет: дохода, групп, лимитов, нормы и плана нет.
// Слово — как плашка «Здоровья» (zone.word): /api/budget zone не шлёт
const NONE = { sub: 'нормы нет', title: 'Бюджета нет', text: 'Месяц до начала учёта.' };

// health — «Здоровье» того же месяца (если в памяти): какие строки регулярные (E10), см. regular.js
export function budgetView(b, health = null) {
  const word = FOR_MONTH[Number(b.month.slice(5)) - 1];
  if (b.norm == null && !b.income && !b.groups.length && !b.limits.rows.length && !b.plan) {
    return { title: `Бюджет\u00a0· ${monthTitle(b.month)}`, sub: NONE.sub, empty: { title: NONE.title, text: NONE.text } };
  }
  const income = b.income ? { label: 'Доход ПР', value: fmt(b.income.rsd), set: b.income.set || '' } : null;
  let alloc = [];
  if (b.income) {
    const tone = (name) => COLORS[name] || (/^Регулярные/.test(name) ? COLORS['Регулярные платежи'] : '');
    const parts = [[NORM, b.norm, COLORS.norm], ...b.groups.map((g) => [g.name, g.rsd, tone(g.name)]),
      ...(b.savings ? [['Отложить', b.savings.rsd, COLORS.Отложить]] : [])];
    alloc = parts.map(([name, v, color]) => ({ name, sum: fmt(v), share: b.income.rsd ? v / b.income.rsd : 0,
      color: color || 'var(--split-4)' }));
  }
  const lim = b.limits;
  // коммуналка (решение 94): в «Обязательных» и в «Деньгах на месяц» — одна доля семьи, доля ПР — строка «ПР
  // коммуналка» в группе ПР; пометок «с долей ПР» и «без доли ПР» больше нет
  const regular = regularOf(b, health);   // E10: строка регулярной нажимается — её операции и градусник
  const env = new Map(((health && health.envelopes) || []).map((e) => [e.key, e]));
  return {
    title: `Бюджет\u00a0· ${monthTitle(b.month)}`,
    sub: b.income ? 'доход, норма, обязательные траты и лимиты' : 'норма, обязательные траты и лимиты',   // как строка «Весь бюджет»
    // S1 (ревью ui2, принцип 1: «Бюджет» начинался числом): вывод первым. T1 (критика A3, согласованность): та же
    // функция и та же фраза, что на «Здоровье» (monthLine), строка над лимитами — та же, что над лимитами «Здоровья».
    // «Здоровья» месяца ещё нет (догружается) — вывода нет, первой строкой — норма
    verdict: monthLine(health) ? monthLine(health).verdict : null,
    means: monthLine(health) ? monthLine(health).means : '',
    // «резерв» — термином уже в строке нормы выше: здесь — без терминов (только первое слово — термин)
    limitsHead: health && health.norm != null ? limitsHeadOf(health, { plain: true }) : null,
    // T1 (P1): норма кончилась — «осталось N» лимитов не значит «можно»: подпись над первой такой строкой, как на «Здоровье»
    normGone: !!(health && !health.closed && health.norm != null && health.left != null && health.left < 0),
    leftLabel: LEFT_LABEL,
    income,
    alloc,
    groups: b.groups.map((g) => {
      const rows = g.rows.map((r) => {
        const row = { name: r.name, sum: fmt(r.rsd), note: noteOf(r, /^Регулярные/.test(g.name), env),
          ...(g.name !== 'ПР' && regular(r.name) ? { regular: regular(r.name) } : {}) };
        const e = row.regular && env.get(r.name);
        // R-12: жильё и кредит РФ — «✓ оплачено» в валюте договора и разница строкой; fin до p46a — подпись, как была
        const deal = e && e.contract ? dealOf(e, !!health.closed) : null;
        if (deal) return { ...row, note: '', deal: { paid: deal.paid, status: deal.status, terms: deal.terms, rate: deal.rate } };
        return e && !e.contract ? withGauge(row, e, row.note, quietOf(health)) : row;
      });
      // R-11: у группы регулярных — сколько ушло из её суммы (envelopes есть у каждой строки)
      const spent = g.rows.map((r) => env.get(r.name));
      const gone = /^Регулярные/.test(g.name) && spent.length && spent.every(Boolean)
        ? `ушло\u00a0${fmt(spent.reduce((x, e) => x + e.spent, 0))} из\u00a0${fmt(g.rsd)}` : '';   // узко — перенос только перед «из»
      return { name: g.name, glyph: glyphOf(g.name), sum: gone || fmt(g.rsd),
        sub: g.avg_months ? `в среднем за ${g.avg_months} мес.` : '', rows,
        marks: rows.some((r) => r.gauge && r.gauge.over) ? OVER_HINT : '' };
    }).map((g, i, all) => (g.marks && all.findIndex((x) => x.marks) !== i ? { ...g, marks: '' } : g)),   // T1: один раз на экран
    // редизайн U1: вывод «Бюджета» — первой карточкой: норма на переменные траты и из чего она (лимиты и резерв —
    // решение 59; у Ангелины — norm_parts, S9C). «Отложить» — в долях дохода; строки «Резерв (норма без лимитов)» в конце
    // и карточки «Отложить» и нормы больше нет
    norm: b.norm != null ? { name: NORM, sum: fmt(b.norm), parts: b.free == null ? null : partsOf(b.norm - b.free, b.free) }
      : b.norm_parts ? normOf(b.norm_parts) : null,
    limits: {
      title: `Лимиты — ${fmt(lim.rsd)}`,
      // X1 (критика 29.11, минимализм: «· 50 € в месяц» в каждой строке): единица — один раз, в подписи «Лимитов»
      sub: lim.eur ? `${fmt(lim.eur)}\u00a0€\u00a0в\u00a0месяц` : '',   // одной строкой: узко «в / месяц» рвалось
      rows: lim.rows.map((r) => limitOf(r, health)),
      // R1: черта плана на сегодня у полос лимитов — как на «Здоровье»
      plan: health && !health.closed && health.days ? health.day / health.days : null,
    },
    plan: b.plan ? planView(b.plan, word, b.month) : null,
  };
}

// R1 (ревью ui2, узнавание: сегодняшние траты лимита были только на «Здоровье»): строка лимита — план и сколько
// потрачено или осталось, полосой, как на «Здоровье». Траты — из «Здоровья» месяца (limits, скрытые — hidden), по key;
// их нет — строка как была: сумма плана и пометка
const STATE_COLOR = { over: 'var(--over)', covered: 'var(--muted)' };
function limitOf(r, health) {
  const name = LABEL[r.name] ?? r.name;
  const marks = [r.hot != null ? `скрытый, виден от ${r.hot} %` : '', r.off_norm ? 'вне нормы' : ''];
  // T1: ops и heat — для одного порядка строк с «Здоровьем» (pins.js, order); трат не знаем — heat нет, строка в конце
  const row = { key: r.name, name, sum: fmt(r.rsd), note: [r.set, ...marks].filter(Boolean).join(' · '), ops: { limit: r.name }, heat: null };
  const l = health && [...(health.limits || []), ...(health.hidden || [])].find((x) => x.key === r.name);
  if (!l) return row;
  row.heat = l.limit ? l.spent / l.limit : 0;
  const over = Math.max(0, diff(l.spent, l.limit));   // S1: разница показанных чисел
  const limitAt = over > 0 ? l.limit / l.spent : null;
  return { ...row, gauge: { name, focus: `limit:${name}`, spent: fmt(l.spent), limit: fmt(l.limit),
    over: over > 0 ? `сверх ${fmt(over)}` : '', covered: l.state === 'covered',
    left: !health.closed && over === 0 && !l.eaten ? `осталось ${fmt(Math.max(0, diff(l.limit, l.spent)))}` : '',
    fill: limitAt ?? (l.limit > 0 ? Math.max(0, Math.min(1, l.spent / l.limit)) : 0), limitAt,
    // X1: месяц покрыл перерасход («почти ровно в норме») — штриховка тише, как в строке «Здоровья»
    color: (quietOf(health) && over > 0 && l.state !== 'covered' ? SOFT : STATE_COLOR[l.state]) || (over > 0 ? 'var(--over)' : 'var(--bar-used)'), state: '',
    hint: [r.set || '', ...marks].filter(Boolean).join(' · ') } };   // X1: «в месяц» — в подписи «Лимитов»
}

// из чего норма — фразой: «Это лимиты 195 089 и резерв 62 886.»; лимиты больше нормы — словом предупреждения, без
// минуса (грамматика U1). Слово и число — неразрывно: узко перенос только между частями. W1 (критика 29.11,
// минимализм): в карточке вывода «Бюджета» один термин — слово зоны (вывода нет — «Норма»); «резерв» — в справке «?»
function partsOf(limits, reserve) {
  if (reserve < 0) return [{ text: `Лимиты больше нормы на\u00a0${fmt(-reserve)}`, over: true }, '.'];
  return [`Это лимиты\u00a0${fmt(limits)} и резерв\u00a0${fmt(reserve)}.`];
}

// S9C (находка 3 повтора ревью 26.11): Ангелине — из чего норма без дохода ПР: её лимиты и резерв (norm_parts fin)
function normOf(p) {
  return { name: NORM, sum: fmt(p.norm), parts: partsOf(p.limits, p.reserve) };
}

// правка 5 (ui-ux-pro-max, 13.11): вывод — первым (плашка словом и значком, что делать, сколько), «есть» и «нужно» —
// двумя числами рядом и полосой «нужно из того, что есть»; разбивка — под «Из чего суммы» (было: четыре абзаца)
function planView(p, word, month) {
  const m = Number(month.slice(5));
  const have = Object.fromEntries(Object.entries(p.have).filter(([, v]) => v));   // динары первыми, как в остатках
  const share = p.have_rsd > 0 ? p.need / p.have_rsd : 1;
  return {
    title: `Деньги на ${word}`,
    verdict: p.transfer
      ? { word: 'не хватает', text: 'Перевести себе с ПР', value: `${fmt(p.transfer)} RSD${p.transfer_eur ? ` (≈ ${p.transfer_eur})` : ''}`,
        tone: 'warn' }
      // X1 (критика 29.11, P1: зелёное «✓ хватает … сверху N» рядом с «Сверх дохода … N»): подлежащее названо, остаток —
      // «останется» («сверху» и «сверх» — почти одно слово с разным смыслом), без зелёного: он — только приход и выигрыш
      : { word: 'хватает', text: `Наличных и карт хватает: останется ${fmt(p.spare)} RSD.`, value: 'Переводить с ПР не нужно.', tone: '' },
    // решение 60: имя — как у итога на «Здоровье», дата — явно (fin plan считает на утро 1-го, «Здоровье» — сейчас);
    // итог «≈» по курсу НБС, слагаемые через «+» — в разбивке (ревью: «1 752 566» над «175 362 RSD» — как опечатка)
    have: { label: `Наличные и карты на 1 ${OF_MONTH[m - 1]}`, value: `≈ ${fmt(p.have_rsd)}`, sub: `${amountLines(have).join(' + ')} по курсу НБС` },
    need: { label: 'Нужно на месяц', value: fmt(p.need) },
    fill: Math.max(0, Math.min(1, share)),
    ratio: `нужно — ${Math.round(share * 100)} % того, что есть`,
    parts: p.parts.map((x) => `${x.name} ${fmt(x.rsd)}`),
    salary: p.salary ? `Зарплата ~${fmt(p.salary)} придёт в конце месяца и уйдёт в остаток к 1 ${OF_MONTH[m % 12]}.` : '',
  };
}
