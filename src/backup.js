// Резервные копии на устройстве: раз в день (и после изменений за день) — полный снимок данных в IndexedDB.
// Хранится 14 последних дней. Плюс скачивание/загрузка JSON-файла.
import { onChange, exportAll, importAll, status } from './store.js';

const DB = 'ironlog-backup', ST = 'snaps', KEEP = 14;
const ds = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function db() {
  return new Promise((ok, bad) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(ST);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => bad(r.error);
  });
}
async function tx(mode, fn) {
  const d = await db();
  return new Promise((ok, bad) => {
    const t = d.transaction(ST, mode);
    const res = fn(t.objectStore(ST));
    t.oncomplete = () => { d.close(); ok(res && 'result' in res ? res.result : undefined); };
    t.onerror = () => { d.close(); bad(t.error); };
  });
}
const uid = () => (status.user && status.user.id) || '';

export async function snapshot() {
  const u = uid();
  if (!u || !window.indexedDB) return;
  const data = exportAll();
  if (!Object.keys(data).length) return;
  await tx('readwrite', (s) => s.put({ at: Date.now(), data }, `${u}|${ds()}`));
  const all = (await listSnaps()).slice(KEEP);
  if (all.length) await tx('readwrite', (s) => { for (const x of all) s.delete(`${u}|${x.date}`); });
}
// [{date, at, size}] — новые сверху
export async function listSnaps() {
  const u = uid();
  if (!u || !window.indexedDB) return [];
  const keys = (await tx('readonly', (s) => s.getAllKeys())) || [];
  return keys.filter((k) => String(k).startsWith(u + '|')).map((k) => ({ date: String(k).split('|')[1] })).sort((a, b) => (a.date < b.date ? 1 : -1));
}
export async function getSnap(date) {
  return tx('readonly', (s) => s.get(`${uid()}|${date}`));
}
export async function restoreSnap(date) {
  const x = await getSnap(date);
  if (!x || !x.data) throw new Error('Копия не найдена');
  await snapshot(); // текущее состояние тоже сохраняем — чтобы можно было вернуться
  return importAll(x.data);
}

// ---- файл ----
const LAST = () => `il:${uid()}:__lastFile`;
export function downloadJson() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'ironlog', v: 1, at: new Date().toISOString(), data: exportAll() }, null, 1)], { type: 'application/json' }));
  a.download = 'ironlog-' + ds() + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  try { localStorage.setItem(LAST(), ds()); } catch (e) {}
}
export async function loadJsonFile(file) {
  const j = JSON.parse(await file.text());
  const data = j && j.app === 'ironlog' && j.data ? j.data : j; // старый формат — просто объект ключей
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Это не файл IronLog');
  if (!Object.keys(data).some((k) => /^(settings|programs|w-|f-|s-|bw|supps|foods|exlib)/.test(k))) throw new Error('В файле нет данных IronLog');
  await snapshot();
  return importAll(data);
}
// Сколько дней назад скачивался файл (null — никогда)
export function daysSinceFile() {
  try { const d = localStorage.getItem(LAST()); if (!d) return null; return Math.round((new Date(ds()) - new Date(d)) / 864e5); } catch (e) { return null; }
}

// Автоснимок: при входе и через 20 с после последнего изменения
let t = null;
onChange((why) => {
  if (why === 'login') snapshot().catch(() => {});
  if (why === 'put') { clearTimeout(t); t = setTimeout(() => snapshot().catch(() => {}), 20000); }
});
