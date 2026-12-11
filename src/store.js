// Хранилище: документы пользователя (ключ → JSON) в Supabase + копия на устройстве для офлайна.
import { createClient } from '@supabase/supabase-js';

const URL = 'https://zyagwphebikuntpratlt.supabase.co';
const KEY = 'sb_publishable_ymHB286lB8ntxI0iEXIS-A__CYnVcuI'; // публичный ключ, доступ ограничен RLS
export const sb = createClient(URL, KEY, { auth: { persistSession: true, autoRefreshToken: true } });

let uid = null;
const mem = new Map(); // key -> {d: data, t: ms, dirty: bool}
const listeners = new Set();
export const onChange = (fn) => listeners.add(fn);
const emit = (why) => listeners.forEach((f) => f(why));

const lsKey = (k) => `il:${uid}:${k}`;
const lsMeta = () => `il:${uid}:__meta`;
function saveLocal(k) {
  try { localStorage.setItem(lsKey(k), JSON.stringify(mem.get(k))); } catch (e) { /* место кончилось */ }
}
function loadLocal() {
  mem.clear();
  const pre = `il:${uid}:`;
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k.startsWith(pre) && !k.endsWith('__meta')) {
      try { mem.set(k.slice(pre.length), JSON.parse(localStorage.getItem(k))); } catch (e) {}
    }
  }
}
const meta = () => { try { return JSON.parse(localStorage.getItem(lsMeta())) || {}; } catch (e) { return {}; } };
const setMeta = (m) => { try { localStorage.setItem(lsMeta(), JSON.stringify(m)); } catch (e) {} };

export const status = { state: 'offline', user: null };

export function get(k, def) {
  const v = mem.get(k);
  return v ? v.d : def;
}
// Возвращает изменяемую копию
export const getCopy = (k, def) => structuredClone(get(k, def));
export function keys(prefix) {
  return [...mem.keys()].filter((k) => k.startsWith(prefix) && mem.get(k).d != null);
}
export function put(k, d) {
  mem.set(k, { d, t: Date.now(), dirty: true });
  saveLocal(k);
  schedulePush();
  emit('put');
}
export function del(k) { put(k, null); }

let pushTimer = null, pushing = false;
function schedulePush() { clearTimeout(pushTimer); pushTimer = setTimeout(flush, 800); }
export async function flush() {
  if (!uid || DEMO || pushing || !navigator.onLine) return;
  const dirty = [...mem.entries()].filter(([, v]) => v.dirty);
  if (!dirty.length) return;
  pushing = true;
  setState('sync');
  try {
    const rows = dirty.map(([key, v]) => ({ user_id: uid, key, data: v.d }));
    const { error } = await sb.from('docs').upsert(rows, { onConflict: 'user_id,key' });
    if (error) throw error;
    for (const [k, v] of dirty) {
      const cur = mem.get(k);
      if (cur && cur.t === v.t) { cur.dirty = false; saveLocal(k); }
    }
    setState('ok');
  } catch (e) {
    console.warn('push', e);
    setState(errState(e));
  } finally {
    pushing = false;
    if ([...mem.values()].some((v) => v.dirty)) schedulePush();
  }
}

export async function pull() {
  if (!uid || DEMO || !navigator.onLine) return;
  const m = meta();
  let q = sb.from('docs').select('key,data,updated_at').order('updated_at');
  if (m.since) q = q.gt('updated_at', m.since);
  const { data, error } = await q.limit(5000);
  if (error) { setState(errState(error)); return; }
  let changed = false, since = m.since;
  for (const r of data) {
    const cur = mem.get(r.key);
    if (!cur || !cur.dirty) {
      mem.set(r.key, { d: r.data, t: Date.parse(r.updated_at), dirty: false });
      saveLocal(r.key);
      changed = true;
    }
    if (!since || r.updated_at > since) since = r.updated_at;
  }
  setMeta({ ...m, since });
  setState('ok');
  if (changed) emit('pull');
  flush();
}

const errState = (e) => (e && e.code === 'PGRST205' ? 'nodb' : e && e.code === '42501' ? 'perm' : 'error');
function setState(s) { status.state = s; emit('status'); }

async function onSession(session) {
  const u = session && session.user;
  if (u && u.id === uid) return;
  uid = u ? u.id : null;
  status.user = u ? { id: u.id, email: u.email } : null;
  if (uid) { loadLocal(); setState(navigator.onLine ? 'sync' : 'offline'); emit('login'); await pull(); }
  else { mem.clear(); emit('logout'); }
}

// Демо-режим только для разработки: ?demo — без облака, данные в браузере.
const DEMO = import.meta.env.DEV && new URLSearchParams(location.search).has('demo');
export async function init() {
  if (DEMO) { uid = 'demo'; status.user = { id: 'demo', email: 'демо-режим (локально)' }; loadLocal(); setState('offline'); emit('login'); return; }
  const { data } = await sb.auth.getSession();
  await onSession(data.session);
  sb.auth.onAuthStateChange((_e, s) => { onSession(s); });
  addEventListener('online', () => { pull(); });
  addEventListener('offline', () => setState('offline'));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pull(); else flush(); });
}

export const signIn = (email, password) => sb.auth.signInWithPassword({ email, password });
export const signUp = (email, password) => sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } });
export const resetPw = (email) => sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
// При выходе убираем копию данных с этого устройства (в облаке всё остаётся)
export const signOut = async () => {
  await flush();
  if ([...mem.values()].some((v) => v.dirty) && !confirm('Есть несинхронизированные изменения — они пропадут. Выйти?')) return;
  const pre = `il:${uid}:`;
  try { for (const k of Object.keys(localStorage)) if (k.startsWith(pre)) localStorage.removeItem(k); } catch (e) {}
  await sb.auth.signOut();
};
// Восстановление из копии: записывает все ключи (поверх текущих), остальные не трогает
export function importAll(obj) {
  let n = 0;
  for (const [k, d] of Object.entries(obj || {})) { if (typeof k === 'string' && k && !k.startsWith('__') && d != null) { put(k, d); n++; } }
  emit('pull');
  return n;
}
export function exportAll() {
  const out = {};
  for (const [k, v] of mem) if (v.d != null) out[k] = v.d;
  return out;
}
