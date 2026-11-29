// «Назад» Telegram: что закрывает нажатие. Сначала верх экрана — лист фильтров, группа и выбор категории, потом сам
// экран. Лист открывается и на корневой вкладке: там кнопка видна и закрывает его (critique 12.11).
export function backStep(stack) {
  const top = stack[stack.length - 1];
  if (top.help) return 'help';
  if (top.sheet) return 'sheet';
  if (top.picker && top.picker.group && !top.picker.saving) return 'group';
  if (top.picker && !top.picker.saving) return 'picker';
  if (top.multi) return 'multi';   // M1: выбор позиций чека — «Назад» выходит из выбора, карточка остаётся
  return stack.length > 1 ? 'pop' : null;
}

export const showBack = (stack) => {
  const top = stack[stack.length - 1];
  return stack.length > 1 || Boolean(top.help || top.sheet || top.picker || top.multi);
};

// Escape (клавиатура) закрывает только листы — лист, группу, выбор категории; экраны закрывает «Назад» Telegram
export const escapes = (stack) => ['help', 'sheet', 'group', 'picker', 'multi'].includes(backStep(stack));

// куда вернуть фокус после «Назад» и Escape (фаза 15): на кнопку, которая открыла закрытое
export function returnTo(stack) {
  const top = stack[stack.length - 1];
  const step = backStep(stack);
  if (step === 'help') return null;   // фокус возвращает restore (js/help.js): кнопок с одним ключом может быть несколько
  if (step === 'sheet') return top.kind === 'cats' ? 'period:kind' : 'filters';
  if (step === 'group') return `catg:${top.picker.group}`;
  if (step === 'picker') return top.picker.from || 'recat';
  if (step === 'multi') return 'multi';
  if (step === 'pop') return stack[stack.length - 2].focus || null;
  return null;
}

// X2: Escape и Alt+← (Telegram Desktop, где «Назад» не видно) закрывают то же, что «Назад»: лист или экран.
// В поле ввода и с чужими модификаторами — нет. Escape в поле поиска обрабатывает searchKey.
const TYPING = ['INPUT', 'TEXTAREA', 'SELECT'];
export function keyBack(stack, e) {
  const t = e.target;
  if (t && (TYPING.includes(t.tagName) || t.isContentEditable)) return false;
  if (e.ctrlKey || e.metaKey || e.shiftKey) return false;
  const hit = (e.key === 'Escape' && !e.altKey) || (e.key === 'ArrowLeft' && e.altKey);
  return Boolean(hit && backStep(stack) != null);
}
