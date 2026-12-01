// Загрузка экрана (М11: было по копии в «Операциях», карточке, «Категориях» и экранах этапа 7). Номер запроса — seq у
// экрана: ответ прежней загрузки, пришедший позже, отбрасывается (М1). Вход не прошёл (401, 403) — экран входа целиком.

// новый запрос экрана: его номер
export const turn = (entry) => (entry.seq = (entry.seq || 0) + 1);

// ответ r на запрос номер mine. false — ответ опоздал или показан экран входа: экрану делать нечего. Иначе true, а ошибка —
// в entry.error (слова для экрана) и entry.fail (вид: down, refused, fault); удачный ответ их снимает
export function answer(entry, nav, mine, r) {
  if (mine !== entry.seq) return false;
  if (r.error === 'stale' || r.error === 'stranger') { nav.problem(r.error); return false; }
  [entry.error, entry.fail] = r.error ? [r.detail || r.error, r.error] : [null, null];
  return true;
}
