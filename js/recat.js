// Смена категории из карточки (этап 6, решения 12, 18, 33–36): вся операция или одна позиция чека. Страница шлёт
// прежнюю категорию, которую видела, новую и id нажатия: сервер (fin api) сверяет прежнюю, правит ledger от зрителя и
// пишет обоим в чат. Мак молчит — смена ждёт в очереди CloudStorage и уходит при следующем открытии (решение 18).

import { plural } from './ops.js';

export const QUEUE = 'recat_queue';   // не health_*: снимок «Здоровья» ищет свои ключи по префиксу
const LIMIT = 4096;
const OFTEN = 5;

// имя категории словами сервера: из вариантов смены, иначе из проводок карточки (М18: Uncategorized в вариантах нет —
// было «uncategorized»); хвост имени счёта — только если сервер имени не дал
export const nameOf = (card) => {
  const names = new Map([...(card.postings || []), ...(card.change ? card.change.choices : [])].map((c) => [c.account, c.name]));
  return (a) => names.get(a) || a.split(':').pop().toLowerCase();
};

const words = (card, accounts) => [...new Set(accounts.map(nameOf(card)))].join(', ');

// сменить нельзя (сервер не дал `change`, fin.recat._can) — почему и где можно (critique 12.11, P2 № 3)
function why(card) {
  const cause = card.secret ? 'Секрет' : (card.refs || []).length > 1 ? 'Из нескольких записей'
    : (card.cats || []).length > 1 ? 'Разнесено по категориям' : '';
  return `${cause ? `${cause}: с` : 'С'}менить можно в чате с Капустой`;
}

export function category(card, waiting = null) {
  // строка «Категория» карточки: сейчас словами; смена в очереди — «было → стало», серым
  const now = card.change ? words(card, card.change.accounts) : card.cats.join(', ');
  if (waiting && waiting.n == null) return { text: `${now} → ${waiting.toName}`, can: true, queued: true, why: '' };
  return { text: now, can: !!card.change, queued: false, why: card.change ? '' : why(card) };
}

// T2: что случится со всем чеком — до нажатия «Сменить». Одна позиция и трата без чека — без фразы
const POS = ['позиция', 'позиции', 'позиций'];
function wholeNote(card, pick) {
  const items = card.receipt ? card.receipt.items : [];
  const n = items.length;
  if (n < 2) return null;
  const now = words(card, card.change.accounts);
  const mixed = card.change.accounts.length > 1;
  if (!pick) {
    return mixed ? `В чеке ${n} позиций в разных категориях: ${now}. Смена коснётся всех.` : `В чеке ${n} позиций. Смена коснётся всех.`;
  }
  if (!mixed && card.change.accounts[0] === pick.account) return null;
  const all = n === 2 ? 'Обе позиции' : `Все ${plural(n, POS)}`;
  return `${all} станут «${pick.name}».${mixed ? ` Сейчас: ${now}.` : ''}`;
}

// K1: категория позиции чека. В архиве чеков бывает «Uncategorized», а ledger категорию знает: берём её из проводок
// записи. Одна расходная категория — она; несколько — проводка с суммой позиции (за вычетом позиций с известной
// категорией), иначе — крупнейшая из оставшихся (главная категория записи). ledger: true — «как в записи»
const UNKNOWN = (it) => (!it.account && !it.cat) || /:Uncategorized$/.test(it.account || '') || it.cat === 'без категории' || it.cat === 'неразобранное';
const cents = (n) => Math.round(Math.abs(n) * 100);

export function itemCats(card) {
  const items = card.receipt ? card.receipt.items : [];
  const spend = (card.postings || []).filter((p) => /^Expenses:/.test(p.account || '') && p.number > 0 && p.account !== 'Expenses:Family:Uncategorized');
  const left = new Map();
  for (const p of spend) left.set(p.account, { name: p.name, rest: (left.get(p.account)?.rest || 0) + cents(p.number) });
  for (const it of items) if (!UNKNOWN(it) && left.has(it.account)) left.get(it.account).rest -= cents(it.total);
  const out = items.map((it) => (UNKNOWN(it) ? null : { account: it.account, cat: it.cat, ledger: false }));
  const give = (i, account) => { out[i] = { account, cat: left.get(account).name, ledger: true }; left.get(account).rest -= cents(items[i].total); };
  if (left.size === 1) {
    items.forEach((it, i) => { if (!out[i]) give(i, [...left.keys()][0]); });
  } else if (left.size > 1) {
    items.forEach((it, i) => {
      if (out[i]) return;
      const exact = [...left].find(([, v]) => v.rest === cents(it.total));
      if (exact) give(i, exact[0]);
    });
    items.forEach((it, i) => {
      if (out[i]) return;
      const main = [...left].sort((a, b) => b[1].rest - a[1].rest)[0];
      if (main[1].rest > 0) give(i, main[0]);
    });
  }
  return items.map((it, i) => out[i] || { account: it.account, cat: it.cat, ledger: false });
}

const branchOf = (account) => account.split(':').slice(0, 3).join(':');

const parentOf = (account) => account.split(':').slice(0, -1).join(':');

// K1: «Часто» для позиции — не семейный список: текущая (ledger), затем что брали для такой позиции и в этом магазине
// (другие позиции чека, прошлые записи магазина), затем остальные той же ветки; не больше пяти
function often(card, all, sel, current) {
  // M2: одна позиция или несколько — один путь; «такие же» — по виду любой из выбранных
  const eff = itemCats(card);
  const kinds = new Set(sel.map((n) => card.receipt.items[n].kind).filter(Boolean));
  const byName = new Map(all.map((c) => [c.name, c]));
  const used = [];
  card.receipt.items.forEach((it, i) => { if (!sel.includes(i) && it.kind && kinds.has(it.kind) && !eff[i].ledger) { const c = all.find((x) => x.account === eff[i].account); if (c) used.push(c); } });
  for (const s of card.similar || []) if (s.where === card.where) for (const n of s.cats || []) if (byName.has(n)) used.push(byName.get(n));
  const branch = new Set(current.map(branchOf));
  const same = all.filter((c) => branch.has(branchOf(c.account)));
  const seen = new Set();
  return [...all.filter((c) => c.current), ...used.filter((c) => branch.has(branchOf(c.account))), ...same]
    .filter((c) => !seen.has(c.account) && seen.add(c.account)).slice(0, OFTEN);
}

export function picker(card, { q = '', chosen = null, item = null, items = null, group = null } = {}) {
  // лист выбора (холст card-picker): «Часто» — первые 5 (сервер ставит частые сверху), «сейчас» — текущая;
  // «Все категории» — в два уровня (решение 39): верхние, у категории — её подкатегории, первой — она сама;
  // поиск — по всем категориям ветки, и по подкатегориям
  // L2: несколько позиций — «сейчас» только если у всех одна категория; последствие — «N позиций станут «…»»
  const eff = items ? itemCats(card) : null;
  // M2: у выбранных разные текущие категории — «сейчас» у каждой
  const current = items ? [...new Set(items.map((n) => eff[n].account))] : item == null ? card.change.accounts : [itemCats(card)[item].account];
  const mark = (c) => ({ ...c, hint: current.includes(c.account) ? 'сейчас' : '', on: c.account === chosen,
    current: current.includes(c.account) });
  const all = card.change.choices.map(mark);
  const known = new Set(all.map((c) => c.account));
  const subsOf = (a) => all.filter((c) => parentOf(c.account) === a);
  const tops = all.filter((c) => !known.has(parentOf(c.account)));
  const needle = q.trim().toLowerCase();
  const pick = all.find((c) => c.on);
  const groups = needle ? null : tops.map((c) => {
    const subs = subsOf(c.account);
    const cur = subs.find((x) => x.current);
    // T2: галочка — только у выбранной; родитель выбранной подкатегории — словами «выбрано: …», без галочки
    const picked = subs.find((x) => x.on);
    return { ...c, subs: subs.length, hint: picked ? `выбрано: ${picked.name}` : c.current ? 'сейчас' : cur ? `сейчас: ${cur.name}` : '',
      on: c.on };
  });
  const top = group && all.find((c) => c.account === group);
  return {
    title: items ? `Категория: ${plural(items.length, POS)}` : item == null ? `Категория: ${card.where}` : card.receipt.items[item].name,
    often: needle ? null : items ? often(card, all, items, current)
      : item == null ? [...all.filter((c) => c.current), ...all.filter((c) => !c.current)].slice(0, OFTEN)
      : often(card, all, [item], current),
    all: needle ? all.filter((c) => c.name.toLowerCase().includes(needle)) : all,
    groups,
    groupTitle: top ? top.name.charAt(0).toUpperCase() + top.name.slice(1) : '',
    subs: top ? [{ ...top, name: `${top.name} — без подкатегории` }, ...subsOf(top.account)] : null,
    allLabel: `Все категории — ${tops.length}`,
    allOpenLabel: 'Скрыть все категории',
    note: items ? (pick ? `${plural(items.length, POS)} ${items.length === 1 ? 'станет' : 'станут'} «${pick.name}» — и в следующих чеках с ${items.length === 1 ? 'ней' : 'ними'}.`
      : `Отмеченные позиции сменят категорию — и в следующих чеках с ними.`)
      : item == null && card.receipt ? wholeNote(card, pick) : null,
    button: pick && !(items ? items.every((n) => eff[n].account === pick.account) : pick.current) ? { label: `Сменить на «${pick.name}»`, disabled: false }
      : { label: 'Выберите категорию', disabled: true },
  };
}

const newId = () => (globalThis.crypto && crypto.randomUUID ? crypto.randomUUID()
  : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);

export function job(card, to, { id = newId(), n = null, now = new Date().toISOString().slice(0, 19) } = {}) {
  // одна смена: прежние — что видели в карточке (сервер сверит), новая, id нажатия (повтор не применится дважды)
  const name = nameOf(card);
  const it = n == null ? null : card.receipt.items[n];
  return { id, ref: card.ref, n, was: it ? it.account : card.change.accounts, to,
    from: it ? name(it.account) : words(card, card.change.accounts), toName: name(to),
    what: it ? it.name : card.where, at: now };
}

export const path = (j) => `/api/tx/${encodeURIComponent(j.ref)}${j.n == null ? '' : `/items/${j.n}`}/category`;
export const body = (j) => ({ was: j.was, to: j.to, id: j.id });

export function result(r, j, names = (a) => a.split(':').pop().toLowerCase()) {
  // ответ сервера -> что сказать на карточке (холст card-done, card-item-done, card-error)
  if (r.data && !r.error) {
    return { kind: 'done', text: j.n == null ? `Сменили на «${j.toName}». Капуста написала в чат.`
      : `${j.what} → «${j.toName}». Остальной чек не тронут, следующие такие чеки — тоже «${j.toName}». Капуста написала в чат.` };
  }
  if (r.error === 'conflict') {
    const now = [].concat(r.data.now).map(names).join(', ');
    return { kind: 'conflict', text: `Запись уже изменили: сейчас «${now}». Капуста спросила вас в чате, что оставить.` };
  }
  if (r.error === 'down') {
    return { kind: 'queued',
      text: 'Капуста не отвечает. Смена в очереди: уйдёт сама, когда Капуста ответит — при следующем открытии.' };   // R-23
  }
  if (r.error === 'refused') return { kind: 'refused', text: `Не сменили: ${r.detail}.` };
  // fin ответил ошибкой или телом, которое не прочитать (М2, М8): Мак на связи — повтор может помочь; код — не диктору
  if (r.error === 'fault') return { kind: 'fault', text: 'Не сменили: Капуста ошиблась. Мак на связи — попробуйте ещё раз через минуту.' };
  return { kind: r.error, text: '' };
}

const call = (fn) => new Promise((resolve) => {
  try { fn((err, value) => resolve(err ? null : value)); } catch { resolve(null); }
});

// М7: очередь правят по одному — чтение и запись CloudStorage под замком, следующая правка ждёт конца прошлой
// (было: две правки читали одну очередь и вторая затирала первую; отправка писала свой старый снимок поверх правок)
let line = Promise.resolve();
function locked(fn) {
  const run = line.then(fn);
  line = run.catch(() => {});
  return run;
}

export const queue = {
  async load(cs) {
    if (!cs) return [];
    try { return JSON.parse((await call((cb) => cs.getItem(QUEUE, cb))) || '[]'); } catch { return []; }
  },
  async store(cs, jobs) {
    const raw = JSON.stringify(jobs);
    if (!cs || raw.length > LIMIT) return false;
    return (await call((cb) => cs.setItem(QUEUE, raw, cb))) === true;
  },
  add(cs, j) {
    // та же запись (и позиция) — остаётся последняя смена: сервер получит одну
    return locked(async () => {
      const rest = (await queue.load(cs)).filter((x) => !(x.ref === j.ref && x.n === j.n));
      return queue.store(cs, [...rest, j]);
    });
  },
  drop(cs, id) {
    return locked(async () => {
      const jobs = await queue.load(cs);
      return jobs.some((x) => x.id === id) ? queue.store(cs, jobs.filter((x) => x.id !== id)) : true;
    });
  },
};

export async function flush(cs, send) {
  // при открытии: очередь по порядку; ответил — из очереди (конфликт Капуста спросит в чате); Мак молчит — ждём.
  // Капуста ошиблась (fault) — смена остаётся до следующего открытия, остальные уходят. М7: очередь читается заново
  // перед каждой сменой, из неё убирается только отправленная — правка, сделанная во время отправки, уходит следом;
  // отменённая — не уходит. Замок на время ответа сервера не держим: «Меняем…» не ждёт отправку очереди
  // М17: fin отказал (4xx) — смену из очереди убираем (повтор дал бы тот же отказ), но говорим словами fin (refused)
  const out = { done: 0, conflicts: 0, left: 0, refused: [] };
  const tried = new Set();
  for (;;) {
    const j = (await locked(() => queue.load(cs))).find((x) => !tried.has(x.id));
    if (!j) break;
    tried.add(j.id);
    const r = await send(j);
    const kind = result(r, j).kind;
    if (kind === 'queued' || kind === 'stale' || kind === 'stranger') break;
    if (kind === 'fault') continue;
    await queue.drop(cs, j.id);
    if (kind === 'done') out.done += 1;
    if (kind === 'conflict') out.conflicts += 1;
    if (kind === 'refused') out.refused.push(`Не сменили «${j.what}» на «${j.toName}»: ${r.detail}.`);
  }
  out.left = (await locked(() => queue.load(cs))).length;
  return out;
}
