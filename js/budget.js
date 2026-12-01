// «Бюджет» (этап 7): ответ /api/budget -> что видит человек. Y1 (критика раунда 10, минимализм: «Бюджет» повторял вывод
// и список лимитов «Здоровья»): у «Бюджета» своя работа — план месяца: доход и куда он идёт (fin limits, только Алексею:
// Ангелине сервер его не шлёт, решение 11), норма и из чего она, 📌 обязательные, 🔁 регулярные, «Отложить», деньги на
// месяц (fin plan, только Алексею) и лимиты по плану (сколько в евро). Как идут лимиты — одной строкой-переходом на
// «Здоровье»: там их строки, вывод месяца и экраны лимитов
import { amountLines, BUDGET_SUB, diff, fmt, incomeOver, OVER_HINT, quietOf, SOFT } from './health.js';
import { monthTitle } from './ops.js';
import { FX, dealOf, regularOf } from './regular.js';
import { rowName } from './limitrow.js';

const FOR_MONTH = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь',
  'ноябрь', 'декабрь'];
// доли дохода (R1, ревью ui2: согласованность 2 — норма была цветом ссылки, регулярные — оранжевым, как «сверх»):
// нейтральная лестница чернил текста --split-1…5 (style.css), «Отложить» — контуром: эти деньги не тратятся
const COLORS = { norm: 'var(--split-1)', Обязательные: 'var(--split-2)', 'Регулярные платежи': 'var(--split-3)',
  ПР: 'var(--split-4)', Отложить: 'var(--split-5)' };
const NORM = 'Норма — переменные траты';   // решение 59: одна подпись нормы на экране
const OF_MONTH = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября',
  'ноября', 'декабря'];

// решение 82: /api/budget label лимита не шлёт (его шлёт только /api/health) — строка лимита словом приложения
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
// (решение 78, правка 1): перебор — штриховкой и словом «сверх N», как на «Здоровье» (R-9). Числа — envelopes «Здоровья»
// месяца; limit — сумма с конвертом (спортпит), под полосой — из чего она. Вернули больше, чем потратили (обмен с
// выигрышем, R-13), — без полосы и «из»: «+189», словами — в подписи. «+N» — только выигрыш, и он зелёный; потеря на
// обмене в пределах нормы — «−N» и «потеря на обмене», как строка обмена в «Операциях»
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

// доля дохода по имени: цвет лестницы --split-*; «Регулярные по карте» сервера — та же доля, что «Регулярные платежи»
const toneOf = (name) => COLORS[name] || (/^Регулярные/.test(name) ? COLORS['Регулярные платежи'] : 'var(--split-4)');

// Y1 (согласованность: «ушло 55 873 из 50 681» без «сверх»): у группы регулярных — «N из M», как в строке лимита; ушло
// больше плана — «сверх N» тем же словом, что везде. Числа — envelopes «Здоровья» месяца у каждой строки; нет хоть одной —
// только сумма плана
function gaugeOfGroup(g, env) {
  if (!/^Регулярные/.test(g.name)) return { sum: fmt(g.rsd), over: '' };
  const spent = g.rows.map((r) => env.get(r.name));
  if (!spent.length || !spent.every(Boolean)) return { sum: fmt(g.rsd), over: '' };
  const total = spent.reduce((x, e) => x + e.spent, 0);
  const over = diff(total, g.rsd);
  return { sum: `${fmt(total)} из\u00a0${fmt(g.rsd)}`, over: over > 0 ? `сверх\u00a0${fmt(over)}` : '' };   // узко — перенос только перед «из»
}

// health — «Здоровье» того же месяца (если в памяти): какие строки регулярные (E10, см. regular.js), сколько ушло у
// регулярных и вышли ли траты за доход («Деньги на месяц» — одной фразой с этим)
export function budgetView(b, health = null) {
  const word = FOR_MONTH[Number(b.month.slice(5)) - 1];
  if (b.norm == null && !b.income && !b.groups.length && !b.limits.rows.length && !b.plan) {
    return { title: `Бюджет\u00a0· ${monthTitle(b.month)}`, sub: NONE.sub, empty: { title: NONE.title, text: NONE.text } };
  }
  const income = b.income ? { label: 'Доход ПР', value: fmt(b.income.rsd), set: b.income.set || '' } : null;
  const share = (v) => (b.income && b.income.rsd ? v / b.income.rsd : 0);
  const lim = b.limits;
  // коммуналка (решение 94): в «Обязательных» и в «Деньгах на месяц» — одна доля семьи, доля ПР — строка «ПР
  // коммуналка» в группе ПР; пометок «с долей ПР» и «без доли ПР» больше нет
  const regular = regularOf(b, health);   // E10: строка регулярной нажимается — её операции и потрачено против нормы
  const env = new Map(((health && health.envelopes) || []).map((e) => [e.key, e]));
  const normSum = b.norm != null ? b.norm : b.norm_parts ? b.norm_parts.norm : null;
  return {
    title: `Бюджет\u00a0· ${monthTitle(b.month)}`,
    sub: b.income ? BUDGET_SUB.all : BUDGET_SUB.family,   // как строка «Бюджет на …» на «Здоровье»
    income,
    // куда идёт доход (только Алексею): полоса долей; строки долей — сами группы ниже (их цвет — у складки)
    alloc: b.income ? [[NORM, b.norm, COLORS.norm], ...b.groups.map((g) => [g.name, g.rsd, toneOf(g.name)]),
      ...(b.savings ? [['Отложить', b.savings.rsd, COLORS.Отложить]] : [])]
      .map(([name, v, color]) => ({ name, sum: fmt(v), share: share(v), color })) : [],
    // доля нормы в списке долей — строкой без раскрытия: из чего она — в карточке нормы выше
    normShare: b.income && b.norm != null ? { name: NORM, sum: fmt(b.norm), color: COLORS.norm } : null,
    savings: b.income && b.savings ? { name: 'Отложить', sum: fmt(b.savings.rsd), set: b.savings.set || '', color: COLORS.Отложить } : null,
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
      const gauge = gaugeOfGroup(g, env);
      return { name: g.name, glyph: glyphOf(g.name), sum: gauge.sum, over: gauge.over, color: b.income ? toneOf(g.name) : '',
        sub: g.avg_months ? `в среднем за ${g.avg_months} мес.` : '', rows,
        marks: rows.some((r) => r.gauge && r.gauge.over) ? OVER_HINT : '' };
    }).map((g, i, all) => (g.marks && all.findIndex((x) => x.marks) !== i ? { ...g, marks: '' } : g)),   // T1: один раз на экран
    // вывод «Бюджета» — первой карточкой: норма на переменные траты и из чего она (лимиты и резерв — решение 59; у
    // Ангелины — norm_parts, S9C)
    norm: normSum != null ? { name: NORM, sum: fmt(normSum),
      parts: b.norm != null ? (b.free == null ? null : partsOf(b.norm - b.free, b.free)) : partsOf(b.norm_parts.limits, b.norm_parts.reserve) } : null,
    // лимиты по плану (X1: единица — один раз, «1 660 € в месяц» — в заголовке): имя, сумма в евро и в динарах месяца.
    // Как идут — на «Здоровье»
    limits: {
      sub: lim.eur ? `${fmt(lim.eur)}\u00a0€\u00a0в\u00a0месяц` : '',   // одной строкой: узко «в / месяц» рвалось
      count: lim.rows.length,
      rows: lim.rows.map((r) => ({ key: r.name, name: rowName(LABEL[r.name] ?? r.name), set: r.set || '', sum: fmt(r.rsd),
        note: [r.hot != null ? `скрытый, виден от ${r.hot} %` : '', r.off_norm ? 'вне нормы' : ''].filter(Boolean).join(' · ') })),
    },
    plan: b.plan ? planView(b.plan, word, b.month, overOf(health)) : null,
  };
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
// Y1 (критика раунда 10: «Сверх дохода … 383 584» и «хватает» спорили): траты месяца вышли за доход (over) — «хватает»
// связан с этим одной фразой, подлежащее названо
// K2 (критика r14, эмоции: «Сверх дохода» и тут же «хватает»): насколько траты вышли за доход (Алексей) или, без дохода,
// за норму (Ангелина) — одной фразой с «хватает»; не вышли — null
function overOf(h) {
  if (!h) return null;
  if (incomeOver(h) != null) return { what: 'доход', n: incomeOver(h) };
  if (!h.available && h.norm != null && h.left < 0) return { what: 'норму', n: Math.max(1, diff(h.spent, h.norm)) };
  return null;
}

function planView(p, word, month, over = null) {
  const m = Number(month.slice(5));
  const have = Object.fromEntries(Object.entries(p.have).filter(([, v]) => v));   // динары первыми, как в остатках
  const share = p.have_rsd > 0 ? p.need / p.have_rsd : null;   // М16: денег на 1-е нет — доли нет (было «100 %»)
  return {
    title: `Деньги на ${word}`,
    verdict: p.transfer
      ? { word: 'не хватает', text: 'Перевести себе с ПР', value: `${fmt(p.transfer)} RSD${p.transfer_eur ? ` (≈ ${p.transfer_eur})` : ''}`,
        tone: 'warn' }
      // X1 (критика 29.11): подлежащее названо, остаток — «останется» («сверху» и «сверх» — почти одно слово с разным
      // смыслом). Плашка «✓ хватает» — зелёная, как в p50a (палитра «Родной» возвращена 29.11.2026)
      : { word: 'хватает', text: over ? `Траты вышли за ${over.what} месяца на ${fmt(over.n)}\u00a0— их покрыли деньги на картах и наличные: осталось ${fmt(p.spare)} RSD.`
          : `Наличных и карт хватает: останется ${fmt(p.spare)} RSD.`,
        value: 'Переводить с ПР не нужно.', tone: 'good' },
    // решение 60: имя — как у итога на «Здоровье», дата — явно (fin plan считает на утро 1-го, «Здоровье» — сейчас);
    // итог «≈» по курсу НБС, слагаемые через «+» — в разбивке (ревью: «1 752 566» над «175 362 RSD» — как опечатка)
    have: { label: `Наличные и карты на 1 ${OF_MONTH[m - 1]}`, value: `≈ ${fmt(p.have_rsd)}`, sub: `${amountLines(have).join(' + ')} по курсу НБС` },
    need: { label: 'Нужно на месяц', value: fmt(p.need) },
    fill: share == null ? null : Math.max(0, Math.min(1, share)),
    ratio: share == null ? '' : `нужно — ${Math.round(share * 100)} % того, что есть`,
    parts: p.parts.map((x) => `${x.name} ${fmt(x.rsd)}`),
    salary: p.salary ? `Зарплата ~${fmt(p.salary)} придёт в конце месяца и уйдёт в остаток к 1 ${OF_MONTH[m % 12]}.` : '',
  };
}
