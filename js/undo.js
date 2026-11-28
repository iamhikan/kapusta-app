// «Отменить» после смены категории (этап F): 8 секунд, обратная смена идёт тем же вызовом, что и прямая.
export const UNDO_MS = 8000;

// категория, на которую вернуть; одна смена вернуть можно только к одной прежней категории
export const backTo = (j) => (j.n == null ? (j.was.length === 1 ? j.was[0] : null) : j.was);

// что запомнить у плашки: к чему вернуть и подпись «Категория: было → стало»
export function undoOf(j) {
  const to = backTo(j);
  return to ? { to, n: j.n, label: `Категория: ${j.from} → ${j.toName}` } : null;
}

// через UNDO_MS кнопка пропадает, итог остаётся; плашку уже заменили — не трогаем
export function arm(notice, later, done) {
  later(() => { if (notice.undo) { delete notice.undo; done(); } }, UNDO_MS);
}
