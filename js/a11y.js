// Фокус и диктор при перерисовке (фаза 15, critique 12.11, P1 № 2). Экран рисуется заново целиком (replaceChildren):
// узел с фокусом пропадает, и фокус уходил в BODY. Теперь фокус возвращается по ключу data-focus — на новую кнопку с
// тем же ключом. Лист — модальный: фокус внутрь, фон inert. Диктор слышит только сообщения (сохранено, ошибка, Мак
// спит) — из маленькой живой зоны вне экрана; экран сам не «живой».
//
// Фокус двигаем, только если он уже «в игре» — стоит на элементе экрана (клавиатура, Android, диктор). Тап на iPhone
// кнопку не фокусирует: там скрипт фокус не трогает, и кольцо само не появляется.

import { pressed } from './dom.js';

const KEY = 'data-focus';
const ALT = 'data-focus-alt';   // кнопка стала неактивной — фокус на соседнюю (стрелка «вперёд» у текущего месяца)

const keyOf = (el) => (el && el.getAttribute ? el.getAttribute(KEY) : null);

// элемент с фокусом — в окне, а не прокручен прочь клавишами
function onScreen(el) {
  if (!el.getBoundingClientRect || !globalThis.innerHeight) return false;
  const r = el.getBoundingClientRect();
  return r.bottom > 0 && r.top < globalThis.innerHeight;
}

function find(root, key) {
  // под листом фон inert: там фокус не встанет
  return [...root.querySelectorAll(`[${KEY}]`)].find((el) => keyOf(el) === key && !el.closest('[inert]')) || null;
}

export function modal(root) {
  // лист — последним в root, поверх всего; остальное — inert (Tab и диктор не уходят под лист)
  const back = root.querySelector('.sheet-back');
  if (!back) return;
  root.append(back);
  for (const el of root.children) if (el !== back) el.setAttribute('inert', '');
}

export function painter(root, doc, live) {
  let memo = null;   // ключ кнопки с фокусом; держится через скелет загрузки, пока кнопка не появится
  let next = null;   // куда поставить фокус после перерисовки: в лист, на кнопку, что открыла лист
  let reveal = false;   // next — новое место фокуса вместо кнопки (focus с from): показать его в окне
  let said = '';
  const inPlay = () => {
    const a = doc.activeElement;
    return Boolean(a && a !== doc.body && root.contains(a));
  };

  function show(...nodes) {
    const a = doc.activeElement;
    let typing = null;
    let seen = false;
    if (inPlay()) {
      memo = keyOf(a);
      seen = onScreen(a);
      // поле — только пока оно в фокусе: иначе фокус в поле откроет клавиатуру телефона сам
      if (memo && a.tagName === 'INPUT') typing = { start: a.selectionStart, end: a.selectionEnd };
    }
    // этап V: лист выезжает снизу, только когда открылся; уже открытый при перерисовке — на месте (data-shown)
    const open = !!root.querySelector('.sheet-back');
    root.replaceChildren(...nodes);
    modal(root);
    const back = open && root.querySelector('.sheet-back');
    if (back) back.setAttribute('data-shown', '');
    const key = next || memo;
    next = null;
    if (key) place(key, typing, seen || reveal);
    // P5 (повтор ревью, управление): лист только что открылся, а фокус не внутри него (кнопку-открывашку не сфокусировали:
    // тап на iPhone, диктор) — фон inert, и фокус остался бы в BODY. Лист всегда берёт фокус сам: окно диалога
    // (tabindex -1, кольца у него нет); закрыли — фокус вернётся на кнопку: фокус внутри листа «в игре»
    const fresh = !open && root.querySelector('.sheet-back');
    if (fresh && !fresh.contains(doc.activeElement)) {
      const dialog = [...fresh.querySelectorAll(`[${KEY}]`)].find((el) => keyOf(el) === 'sheet');
      if (dialog) { dialog.focus({ preventScroll: true }); memo = 'sheet'; }
    }
    reveal = false;
    say();
  }

  function place(key, typing, seen = false) {
    let el = find(root, key);
    if (el && el.disabled && el.getAttribute(ALT)) el = find(root, el.getAttribute(ALT));
    // кнопки с ключом на готовом экране нет (строки категории за месяц нет, решение 74) — на заголовок экрана, не в BODY;
    // у экрана ошибки без заголовка с ключом (карточка, М6) — на «Повторить» (R-18, ревью 26.11);
    // на скелете загрузки (aria-busy) — ждём кнопку
    if (!el && !root.querySelector('[aria-busy]')) el = find(root, 'title') || find(root, 'retry') || find(root, 'problem');
    if (!el || el.disabled || (el.tagName === 'INPUT' && !typing)) { memo = key; return; }
    el.focus({ preventScroll: true });
    // фокус был на виду, а новая кнопка — ниже окна или под вкладками («Повторить» под списком, М14) — докрутить
    // ближайшим краем (с отступом под вкладки, R-29); кнопка на виду не двигается. Прокрутили прочь — не трогаем
    if (seen && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
    if (typing && el.setSelectionRange) el.setSelectionRange(typing.start, typing.end);
    memo = keyOf(el);
  }

  function say() {
    // сообщение экрана — data-say; то же сообщение при перерисовке не повторяем, пропало — забываем
    const text = [...root.querySelectorAll('[data-say]')].map((el) => el.getAttribute('data-say')).join(' ').trim();
    if (text === said) return;
    said = text;
    if (live) live.textContent = text;
  }

  return {
    show,
    // from — ключ кнопки, с которой фокус уходит (повтор ревью p46a, находка 9: «Показать ещё» — на первую новую
    // строку): фокус на ней или ждёт её, пока она неактивна («Загружаю…»); новое место докручивается в окно
    focus(key, from = null) {
      if (!key) return;
      if (from == null) { if (inPlay()) next = key; return; }
      if ((inPlay() ? keyOf(doc.activeElement) : memo) === from) [next, reveal] = [key, true];
    },
    // Q4: «Назад» и Escape: фокус на строку, что открыла закрытый экран, даже если на закрываемом экране фокус потерян (BODY)
    restore(key) { if (key) { next = key; reveal = true; } },
    // фокус в поле, а нажали строку (тап на iPhone фокус не переносит) — запоминаем нажатую строку
    current: () => {
      if (!inPlay()) return memo;
      const a = doc.activeElement;
      return a.tagName === 'INPUT' && pressed() ? pressed() : keyOf(a);
    },
  };
}
