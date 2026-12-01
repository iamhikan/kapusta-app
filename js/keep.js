// Мелкое хранилище на человека (этап F): Telegram CloudStorage — у каждого человека своё. Методы идут с колбэком
// (err, value); старый клиент бросает «not supported» — тогда читаем пусто, пишем «не вышло». call — один на все модули
// с CloudStorage (снимок, очередь смен, закрепы, недавние; М11)
export const LIMIT = 4096;   // CloudStorage: значение до 4096 знаков

export const call = (fn) => new Promise((resolve) => {
  try { fn((err, value) => resolve(err ? null : value)); } catch { resolve(null); }
});

export async function readJson(cs, key, fallback) {
  if (!cs) return fallback;
  try {
    const v = JSON.parse(await call((cb) => cs.getItem(key, cb)));
    return v == null ? fallback : v;
  } catch { return fallback; }
}

export async function writeJson(cs, key, value) {
  const raw = JSON.stringify(value);
  if (!cs || raw.length > LIMIT) return false;
  return (await call((cb) => cs.setItem(key, raw, cb))) === true;
}
