// Карточка операции (DOM, М10: была в js/screens.js): сумма и подписи, категория и её смена (лист в два уровня, позиции
// чека, несколько позиций), очередь смен без Мака, «Откуда и куда», чек, похожие. Данные — /api/tx/{ref}.
import { h, icon, tap, ICONS, tg } from './dom.js';
import { cardView, money, plural, taxLink } from './ops.js';
import { tile } from './tiles.js';
import { body as jobBody, category, itemCats, job, nameOf, path as jobPath, picker, result } from './recat.js';
import { itemPrice } from './shop.js';
import { arm, undoOf } from './undo.js';
import { cap } from './cats.js';
import { upper } from './fmt.js';
import { DIALOG, TITLE, detailNode, failBody, isFamily, mark, newOps, splitSum } from './screens.js';

const TREND = ['M3 17l6-6 4 4 8-8', 'M15 7h6v6'];   // Y2: «история цены» — линия вверх

export async function loadCard(entry, nav) {
  const mine = (entry.seq = (entry.seq || 0) + 1);   // М1: поздний ответ прежней загрузки карточку не трогает
  if (!entry.data && entry.error) { entry.error = null; nav.render(); }   // «Повторить» (М6): скелет, пока ждём
  const r = await nav.get(`/api/tx/${encodeURIComponent(entry.ref)}`);
  if (mine !== entry.seq) return;
  if (r.error === 'stale' || r.error === 'stranger') return nav.problem(r.error);
  entry.data = r.data || null;
  [entry.error, entry.fail] = r.error ? [r.detail || r.error, r.error] : [null, null];
  entry.status = r.status || null;                // 404 — операции нет: её могли удалить или заменить (R-19)
  const waiting = nav.queued(entry.ref);          // смена ждёт в очереди с прошлого раза (холст card-error)
  // R-23: и после нового открытия — «Отменить» (было без него)
  if (waiting.length && !entry.notice) entry.notice = { tone: 'warn', text: result({ error: 'down' }, waiting[0]).text, cancel: waiting[0].id };
  nav.render();
}

async function submit(entry, nav, to) {
  // одно нажатие — одна смена: кнопка «Меняем…» не нажимается, id нажатия защищает и от повтора из очереди
  const p = entry.picker;
  if (!p || p.saving) return;
  p.saving = true;
  nav.render();
  if (p.items) return sendMany(entry, nav, p.items.map((n) => ({ n, to })), false);
  await send(entry, nav, job(entry.data, to, { n: p.item }));
}

const POS = ['позиция', 'позиции', 'позиций'];
// L2: несколько позиций — по одной, тем же вызовом и теми же правилами, что одиночная смена: свой id у каждой, ответ «не
// отвечает» — в очередь (и остальные туда же, без запросов), отказ — остановка. «Отменить» возвращает все сделанные.
// list — [{ n, to }]; задание строится перед каждым запросом из свежей карточки (прежняя категория — как её видит сервер)
async function sendMany(entry, nav, list, undoing) {
  const p = entry.picker;
  const total = list.length;
  const done = [];
  const waiting = [];
  let stop = null;
  for (let i = 0; i < total; i += 1) {
    const { n, to } = list[i];
    const j = job(entry.data, to, { n });
    if (waiting.length) { waiting.push(j); continue; }
    if (p) { p.progress = i + 1; nav.render(); }
    const r = await nav.post(jobPath(j), jobBody(j));
    if (r.error === 'stale' || r.error === 'stranger') return nav.problem(r.error);
    const res = result(r, j, nameOf(entry.data));
    if (res.kind === 'done') { entry.data = r.data.card; done.push(j); } else if (res.kind === 'queued') waiting.push(j);
    else { stop = res; break; }
  }
  entry.picker = null;
  entry.multi = null;
  entry.changed = null;
  nav.focus('multi');
  const to = done.length ? done[0].toName : '';
  const same = done.every((j) => j.toName === to);
  if (waiting.length) {
    let ok = true;
    for (const j of waiting) ok = (await nav.enqueue(j)) && ok;
    entry.notice = ok ? { tone: 'warn', text: `${done.length ? `Сменили ${done.length} из ${total}. ` : ''}Капуста не отвечает: ${plural(waiting.length, POS)} в очереди, уйдут сами при следующем открытии.` }
      : { tone: 'bad', text: 'Капуста не отвечает, а очередь смен заполнена. Смените, когда Мак проснётся.' };
  } else if (stop) {
    entry.notice = { tone: 'bad', text: `Сменили ${done.length} из ${total}. ${stop.text}` };
  } else {
    entry.notice = { tone: 'good', text: undoing ? `Вернули ${plural(done.length, POS)}.`
      : `Сменили ${plural(done.length, POS)} на «${to}». Остальной чек не тронут. Капуста написала в чат.` };
  }
  if (done.length) {
    if (!undoing && same) {
      entry.notice.undo = { batch: done.map((j) => ({ n: j.n, to: j.was })), label: `${plural(done.length, POS)}: → ${to}` };
      arm(entry.notice, nav.later || setTimeout, () => nav.render());
    }
    nav.changed();
  }
  nav.render();
}

async function send(entry, nav, j, undoing = false) {
  // смена ушла на сервер (из листа или «Повторить» у плашки) -> итог плашкой над карточкой
  const r = await nav.post(jobPath(j), jobBody(j));
  if (r.error === 'stale' || r.error === 'stranger') return nav.problem(r.error);
  const res = result(r, j, nameOf(entry.data));
  entry.picker = null;
  nav.focus(j.n == null ? 'recat' : `item:${j.n}`);
  if (res.kind === 'done') {
    entry.data = r.data.card;
    entry.notice = { tone: 'good', text: res.text };
    const undo = undoing ? null : undoOf(j);
    if (undo) { entry.notice.undo = undo; arm(entry.notice, nav.later || setTimeout, () => nav.render()); }
    if (j.n != null) entry.changed = { n: j.n, text: `${j.from} → ${j.toName}` };
    nav.changed();
  } else if (res.kind === 'queued') {
    const ok = await nav.enqueue(j);
    entry.notice = ok ? { tone: 'warn', text: res.text, cancel: j.id }
      : { tone: 'bad', text: 'Капуста не отвечает, а очередь смен заполнена. Смените, когда Мак проснётся.' };
  } else if (res.kind === 'fault') {
    // Капуста ошиблась (5xx со словами fin, тело не прочитать): Мак на связи — не в очередь; «Повторить» шлёт ту же
    // смену с тем же id — сервер не применит её дважды
    entry.notice = { tone: 'bad', text: res.text, detail: r.detail, retry: j };
  } else {
    entry.notice = { tone: res.kind === 'conflict' ? 'warn' : 'bad', text: res.text };
    if (res.kind === 'conflict') return loadCard(entry, nav);
  }
  nav.render();
}

function notice(entry, nav) {
  // холст card-done / card-item-done / card-error: итог смены над карточкой
  const n = entry.notice;
  if (!n) return null;
  const cancel = n.cancel ? h('button', { type: 'button', class: 'link', 'data-focus': 'notice:cancel', on: { click: async () => {
    tap(); await nav.unqueue(n.cancel); entry.notice = null; nav.focus(entry.data.change ? 'recat' : 'title'); nav.render(); } } },
  'Отменить') : null;
  const again = n.retry ? h('button', { type: 'button', class: 'link', 'data-focus': 'notice:retry', disabled: !!n.busy,
    on: { click: () => { tap(); if (n.busy) return; n.busy = true; nav.render(); send(entry, nav, n.retry); } } },
  n.busy ? 'Меняем…' : 'Повторить') : null;
  // диктор слышит итог из своей живой зоны (data-say), а не перечитывает экран; код ответа — только мелко на экране
  const undo = n.undo ? h('button', { type: 'button', class: 'link', 'data-focus': 'notice:undo', on: { click: () => {
    tap(); const u = n.undo; delete n.undo;
    if (u.batch) { nav.focus('multi'); sendMany(entry, nav, u.batch, true); return; }
    nav.focus(u.n == null ? 'recat' : `item:${u.n}`);
    send(entry, nav, job(entry.data, u.to, { n: u.n }), true); } } }, 'Отменить') : null;
  return h('div', { class: `offline notice ${n.tone}`, 'data-say': n.text, role: n.undo ? 'status' : null },
    h('span', { class: 'offline-text' }, n.undo ? h('span', { class: 'undo-what', style: { display: 'block' } }, n.undo.label) : null, n.text, detailNode(n.detail, isFamily(nav), { block: true })),
    cancel, again, undo);
}

// правка 3 (ui-ux-pro-max, 13.11): у траты под суммой — только дата; категория, кошелёк (у простой траты) и кто записал —
// строками «название — значение», каждый по одному разу
function factsCard(entry, nav, v) {
  const card = entry.data;
  const waiting = nav.queued(card.ref).find((j) => j.n == null);
  const c = category(card, waiting);
  const kv = (key, ...rest) => h('div', { class: 'line kv' }, h('span', { class: 'kv-key muted small' }, key), ...rest);
  return h('section', { class: 'card list' },
    kv('Категория', h('span', { class: 'grow' }, h('span', { class: c.queued ? 'muted' : '' }, c.text),
      c.why ? h('span', { class: 'muted small why' }, c.why) : null),
    c.queued ? h('span', { class: 'mark secret' }, 'в очереди') : null,
    c.can ? h('button', { type: 'button', class: 'link', 'data-focus': 'recat', on: { click: () => {
      tap(); entry.picker = { item: null, q: '', chosen: null, all: false, group: null, from: 'recat' }; nav.focus('sheet');
      nav.render(); } } }, 'Сменить', icon(ICONS.right, 14)) : null),
    v.wallet ? kv(v.wallet.label, h('span', { class: 'grow kv-val' }, tile(v.wallet.tile, 22), v.wallet.name)) : null,
    kv(v.who.label, h('span', { class: 'grow' }, v.who.value)));
}

// R-4: строка метки — переход на операции регулярной (обязательной) за месяц операции, с её градусником в шапке
function apartCard(entry, nav, c) {
  if (!c.apart.length) return null;
  const month = entry.data.date.slice(0, 7);
  return h('section', { class: 'card list' }, ...c.apart.map((a) => h('button', { type: 'button', class: 'line op',
    'data-focus': `apart:${a.kind}`, on: { click: () => { tap(); nav.push(newOps(month, { title: upper(a.name), params: { regular: a.name }, limitWord: 'В норме' })); } } },
  h('span', { class: 'grow' }, h('span', {}, h('span', { 'aria-hidden': 'true' }, a.glyph), ` ${a.word} · ${a.name}`),
    a.why ? h('span', { class: 'muted small' }, a.why) : null), icon(ICONS.right, 16))));
}

// L2: выбор нескольких позиций — одна кнопка «Сменить категорию (N)» открывает тот же лист
function batchBar(entry, nav) {
  const sel = entry.multi.sel;
  if (!sel.length) return h('p', { class: 'muted small batch-hint', 'data-say': null }, 'Отметьте позиции, у которых меняется категория');
  return h('button', { type: 'button', class: 'button batch-go', 'data-focus': 'batch-go', on: { click: () => {
    tap(); entry.picker = { item: null, items: [...sel], q: '', chosen: null, all: false, group: null, from: 'batch-go' };
    nav.focus('sheet'); nav.render(); } } }, `Сменить категорию (${sel.length})`);
}

function pickerSheet(entry, nav) {
  // холст card-picker / card-item: «Часто», поиск, «Все категории», «Сменить на …»; позиция — только она
  const p = entry.picker;
  const card = entry.data;
  const v = picker(card, p);
  const close = () => { entry.picker = null; nav.focus(p.from); nav.render(); };
  const choice = (c) => h('button', { type: 'button', class: `line op choice${c.on ? ' on' : ''}`,
    'aria-pressed': String(c.on), 'data-focus': `cat:${c.account}`, on: { click: () => { tap(); p.chosen = c.account; nav.render(); } } },
  h('span', { class: 'grow' }, h('span', {}, cap(c.name))), c.hint ? h('span', { class: 'muted small' }, c.hint) : null);
  const it = p.item == null ? null : card.receipt.items[p.item];
  // решение 39: «Все категории» — верхние; категория с подкатегориями открывает их, первой — она сама
  const group = (g) => (g.subs ? h('button', { type: 'button', class: `line op choice${g.on ? ' on' : ''}`,
    'aria-label': `${cap(g.name)}${g.hint ? `, ${g.hint}` : ''}: подкатегории, ${g.subs + 1}`, 'data-focus': `catg:${g.account}`,
    on: { click: () => { tap(); p.group = g.account; nav.focus('cats-back'); nav.render(); } } },
  h('span', { class: 'grow' }, h('span', {}, cap(g.name)), g.hint ? h('span', { class: 'muted small' }, g.hint) : null),
  h('span', { class: 'muted small' }, plural(g.subs, ['подкатегория', 'подкатегории', 'подкатегорий'])), icon(ICONS.right, 16)) : choice(g));
  let lists;
  if (p.group && v.subs) {
    lists = [h('button', { type: 'button', class: 'link back-link', 'data-focus': 'cats-back', on: { click: () => {
      tap(); nav.focus(`catg:${p.group}`); p.group = null; nav.render(); } } },
      icon(ICONS.left, 16), 'Все категории'), h('div', { class: 'muted small' }, v.groupTitle),
    h('section', { class: 'card list' }, ...v.subs.map(choice))];
  } else if (v.often) {
    lists = [h('div', { class: 'muted small' }, 'Часто'), h('section', { class: 'card list' }, ...v.often.map(choice)),
      h('button', { type: 'button', class: 'link', 'aria-expanded': String(p.all), 'data-focus': 'cats-all',
        on: { click: () => { tap(); p.all = !p.all; nav.render(); } } }, p.all ? v.allOpenLabel : v.allLabel),
      p.all ? h('section', { class: 'card list' }, ...v.groups.map(group)) : null];
  } else {
    lists = [v.all.length ? h('section', { class: 'card list' }, ...v.all.map(choice))
      : h('p', { class: 'muted small' }, 'Такой категории нет')];
  }
  // решение 37: в листе позиции сверху — «История цены» (холст card-item)
  const price = it ? h('button', { type: 'button', class: 'line op card price-row', 'data-focus': 'price', on: { click: () => {
    tap(); entry.picker = null; nav.push({ kind: 'price', q: itemPrice(card, p.item) }, p.from); } } },
  h('span', { class: 'grow' }, h('span', {}, 'История цены'), h('span', { class: 'muted small' }, 'по чекам всех сетей')),
  icon(ICONS.right, 16)) : null;
  return h('div', { class: 'sheet-back', on: { click: (e) => { if (e.target === e.currentTarget) close(); } } },
    h('div', { class: 'sheet', ...DIALOG, 'aria-label': v.title },
      // L2: список прокручивается над кнопкой, а не под ней: первый экран листа не прячет строку за липкой кнопкой
      h('div', { class: 'sheet-body' },
      h('div', { class: 'row' }, h('h2', {}, v.title),
        h('button', { type: 'button', class: 'link', 'data-focus': 'sheet:cancel', on: { click: () => { tap(); close(); } } }, 'Отмена')),
      it ? h('p', { class: 'muted small' }, [`${money(it.total)} RSD`, card.where, it.kind ? `вид «${it.kind}»` : '']
        .filter(Boolean).join(' · ')) : null,
      // T2: последствие — над списком: липкая кнопка внизу закрывала его (item) и о целом чеке молчала
      it ? h('p', { class: 'recat-note small' }, 'Меняется только эта позиция — и в следующих чеках с ней. Весь чек — «Сменить» в строке «Категория».')
        : v.note ? h('p', { class: 'recat-note small', 'data-say': v.note }, v.note) : null,
      price,
      h('label', { class: 'search' }, icon(ICONS.search, 18),
        h('input', { type: 'search', id: 'cat-q', 'data-focus': 'cat-q', placeholder: 'Найти категорию', value: p.q, 'aria-label': 'Найти категорию',
          on: { input: (e) => { p.q = e.target.value; nav.render(); } } })),
      ...lists),
      h('button', { type: 'button', class: 'button', disabled: v.button.disabled || p.saving,
        'data-focus': 'sheet:submit', 'data-focus-alt': 'sheet', on: { click: () => { tap(); submit(entry, nav, p.chosen); } } },
        p.saving ? (p.progress ? `Меняем… ${p.progress} из ${p.items.length}` : 'Меняем…') : v.button.label)));
}

function openTax(link) {
  // М9: только https://suf.purs.gov.rs/ — через Telegram; старый клиент — окном браузера
  const url = taxLink(link);
  if (!url) return;
  try { tg.openLink(url); } catch { window.open(url, '_blank', 'noopener'); }
}

export function cardScreen(entry, nav) {
  if (!entry.data) {
    // М6: карточка не открылась — тот же вид, что у экранов (М2), и «Повторить» — новая загрузка карточки
    return h('div', { class: 'screen' }, entry.error ? failBody('card', entry, nav, () => loadCard(entry, nav))
      : h('section', { class: 'card', style: { height: '220px' }, 'aria-busy': 'true' }));
  }
  const c = cardView(entry.data);
  const r = c.row;
  const [bigNum, bigUnit] = splitSum(r.amount);
  const canItems = !!entry.data.change;
  const spend = entry.data.kind === 'spend';
  const waitingItems = new Set(nav.queued(entry.data.ref).filter((j) => j.n != null).map((j) => j.n));
  const eff = itemCats(entry.data);   // K1: категория позиции — из чека, а «без категории» в архиве — из проводок записи
  const item = (it, n) => {
    const changed = entry.changed && entry.changed.n === n;
    const asLedger = eff[n] && eff[n].ledger;
    const sub = changed ? entry.changed.text : waitingItems.has(n) ? `${it.sub} · в очереди`
      : [it.line, it.sub].filter(Boolean).join(' · ');
    const kids = [h('span', { class: 'grow' }, h('span', {}, it.name),
      h('span', { class: `small ${changed ? 'good' : 'muted'}` }, sub)), h('span', { class: 'nowrap' }, it.value), icon(ICONS.right, 16)];
    if (!canItems) {   // сменить нельзя — тап сразу открывает историю цены (решение 37)
      return h('button', { type: 'button', class: 'line op', 'data-focus': `item:${n}`,
        on: { click: () => { tap(); nav.push({ kind: 'price', q: itemPrice(entry.data, n) }); } } }, ...kids);
    }
    // Z5 (критика раунда 11, узнавание: шеврон читался переходом, значок без подписи — загадкой): категория позиции — чип
    // «хозяйство ▾» (меняет категорию), «цена» со значком — история цены; строка сама ничего не открывает
    const cat = (eff[n] && eff[n].cat) || it.cat || 'категория';
    if (entry.multi) {   // L2: «Выбрать несколько» — позиция становится флажком; чип категории и «цена» на это время скрыты
      const on = entry.multi.sel.includes(n);
      return h('button', { type: 'button', class: `line op item-pick${on ? ' on' : ''}`, role: 'checkbox', 'aria-checked': String(on),
        'aria-label': `${it.name}, ${it.value}, ${cat}`, 'data-focus': `pick:${n}`,
        on: { click: () => { tap(); entry.multi.sel = on ? entry.multi.sel.filter((x) => x !== n) : [...entry.multi.sel, n].sort((x, y) => x - y);
          nav.focus(`pick:${n}`); nav.render(); } } },
      h('span', { class: 'pick-box', 'aria-hidden': 'true' }, on ? icon('M5 12.5l4.5 4.5L19 7', 16) : null),
      // M3: категория позиции видна и при выборе — серым чипом, без нажатия
      h('span', { class: 'grow' }, h('span', {}, it.name), h('span', { class: 'small muted pick-sub' },
        h('span', { class: 'cat-chip' }, cat), sub ? h('span', {}, sub) : null)), h('span', { class: 'nowrap' }, it.value));
    }
    return h('div', { class: `item-row${changed ? ' changed' : ''}` },
      h('div', { class: 'line item-main' }, h('span', { class: 'grow' }, h('span', {}, it.name),
        h('span', { class: `small ${changed ? 'good' : 'muted'}` }, sub)), h('span', { class: 'nowrap' }, it.value)),
      h('div', { class: 'item-actions' },
        h('button', { type: 'button', class: 'item-cat', 'data-focus': `item:${n}`, 'aria-label': `Категория «${it.name}»: ${cat}${asLedger ? ', как в записи' : ''}. Сменить`,
          on: { click: () => { tap(); entry.picker = { item: n, q: '', chosen: null, all: false, group: null, from: `item:${n}` };
            nav.focus('sheet'); nav.render(); } } }, h('span', {}, cat), h('span', { 'aria-hidden': 'true' }, ' ▾')),
        h('button', { type: 'button', class: 'item-price', 'data-focus': `price:${n}`, 'aria-label': `История цены «${it.name}»`,
          on: { click: () => { tap(); nav.push({ kind: 'price', q: itemPrice(entry.data, n) }, `price:${n}`); } } },
        h('span', {}, 'цена'), icon(TREND, 16))));
  };
  return h('div', { class: 'screen' },
    notice(entry, nav),
    h('section', { class: 'card pad stack' },
      h('div', { class: 'op-where' }, h('h1', { class: 'card-title', ...TITLE }, c.title),
        ...c.marks.map(mark)),
      c.what ? h('p', { class: 'muted' }, c.what) : null,
      h('div', { class: 'big' }, h('span', { class: `big-num${r.gray ? ' muted' : r.income ? ' good' : ''}` }, bigNum),
        bigUnit ? h('span', { class: 'muted' }, bigUnit) : null, r.amountSub ? h('span', { class: 'muted' }, r.amountSub) : null),
      r.note ? h('div', { class: `small ${r.noteTone}` }, r.note) : null,
      h('div', { class: 'muted small' }, spend ? c.when : `${r.sub ? `${r.sub} · ` : ''}${c.when} · ${c.by}`)),
    apartCard(entry, nav, c),
    spend ? factsCard(entry, nav, c) : null,
    // решение 51: было «Проводки»; решение 65: «Откуда» и «Куда» подписями, суммы без знаков, валюты счёта — в одной строке
    c.flow.length && !c.simple && !c.wallet ? [h('div', { class: 'section-head' }, h('h2', {}, 'Откуда и куда')),
      h('section', { class: 'card list' }, ...c.flow.map((s) => h('div', { class: 'flow' },
        h('span', { class: 'flow-label muted small' }, s.label),
        ...s.lines.map((l) => h('div', { class: 'line' }, h('span', {}, l.name),
          h('span', { class: 'bal-amounts' }, h('span', {}, l.value), l.more ? h('span', { class: 'muted small' }, l.more) : null))))))]
      : null,
    // правка 3: позиция нажимается — у неё шеврон; подсказки «тап — …» в шапке чека нет
    c.receipt ? [h('div', { class: 'section-head' }, h('h2', {}, `Чек · ${c.receipt.shop}`),
      canItems && c.receipt.items.length > 1 && !entry.picker ? h('button', { type: 'button', class: 'link', 'aria-pressed': String(!!entry.multi),
        'data-focus': 'multi', on: { click: () => { tap(); entry.multi = entry.multi ? null : { sel: [] }; nav.focus('multi'); nav.render(); } } },
      entry.multi ? 'Готово' : 'Выбрать несколько') : null),
    entry.multi ? batchBar(entry, nav) : null,
    // L2: «как в записи» — одна фраза над позициями, не в каждой строке (у чипа — для диктора)
    canItems && !entry.multi && eff.some((x) => x && x.ledger)
      ? h('p', { class: 'ledger-note muted small' }, 'Где чек не знает категорию, показана категория записи') : null,
    h('section', { class: 'card list' }, ...c.receipt.items.map(item),
      h('div', { class: 'line' }, h('b', {}, 'Итого'), h('b', {}, c.receipt.total)),
      c.receipt.url ? h('button', { type: 'button', class: 'more', 'data-focus': 'receipt-url', on: { click: () => {
        tap(); openTax(c.receipt.url); } } }, 'Чек на сайте налоговой') : null)] : null,
    c.similar.length ? [h('div', { class: 'section-head' }, h('h2', {}, `Ещё в «${c.title}»`)),
      h('section', { class: 'card list' }, ...c.similar.map((s) => h('button', { type: 'button', class: 'line op',
        'data-focus': `op:${s.ref}`, on: { click: () => { tap(); nav.push({ kind: 'card', ref: s.ref }); } } }, h('span', { class: 'grow' }, s.label),
      // решение 68: сумма и подпись под ней — как в списке «Операций» («+1 000 USDT» и «104 500 RSD»)
      h('span', { class: 'bal-amounts' }, h('span', {}, s.value), s.sub ? h('span', { class: 'muted small' }, s.sub) : null),
      icon(ICONS.right, 16))))]   // R2: строка открывает операцию — шеврон, как у остальных переходов
      : null,
    entry.picker ? pickerSheet(entry, nav) : null);
}
