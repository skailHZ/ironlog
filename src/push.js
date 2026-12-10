// Подписка этого устройства на push-напоминания
import { sb, getCopy, put, flush } from './store.js';

const VAPID_PUBLIC = 'BHqXNWml_nBnI3gVkdHLQ9r8D4wK44pQNNlKzTUUIF2dUVXKrmn78NucbbcsEKtjn-f0z957_0Y6XNWgKfqbxhI'; // публичный ключ, секретный — только в Supabase
const FN = 'https://zyagwphebikuntpratlt.supabase.co/functions/v1/remind';

export const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const b64 = (s) => { const p = '='.repeat((4 - (s.length % 4)) % 4); const r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, (c) => c.charCodeAt(0)); };

export async function current() {
  if (!supported()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}

export async function enable() {
  if (!supported()) throw new Error('Браузер не поддерживает push. На Android нужен Chrome, лучше — приложение с главного экрана.');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Уведомления запрещены. Разреши их в настройках сайта в Chrome.');
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(VAPID_PUBLIC) });
  const j = sub.toJSON();
  const doc = getCopy('push', { subs: [] });
  doc.subs = (doc.subs || []).filter((s) => s.endpoint !== j.endpoint).concat([{ endpoint: j.endpoint, keys: j.keys }]);
  doc.tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  put('push', doc);
  await flush();
}

export async function disable() {
  const sub = await current();
  if (sub) {
    const doc = getCopy('push', { subs: [] });
    doc.subs = (doc.subs || []).filter((s) => s.endpoint !== sub.endpoint);
    put('push', doc);
    await sub.unsubscribe();
    await flush();
  }
}

export async function test() {
  await flush();
  const { data } = await sb.auth.getSession();
  const r = await fetch(FN, { method: 'POST', headers: { Authorization: 'Bearer ' + data.session.access_token, 'Content-Type': 'application/json' }, body: '{"test":true}' });
  if (r.status === 404) throw new Error('Функция remind ещё не развёрнута в Supabase.');
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Ошибка ' + r.status);
  return j;
}
