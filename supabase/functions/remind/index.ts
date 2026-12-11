// IronLog: push-напоминания. Вызывается планировщиком каждые 5 минут (заголовок x-cron-secret)
// или пользователем из приложения для проверки (Authorization: Bearer <токен входа>, body {test:true}).
// Секреты функции: VAPID_PUBLIC, VAPID_PRIVATE, CRON_SECRET. SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY даёт Supabase.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const SB_URL = Deno.env.get('SUPABASE_URL')!;
const SB_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
webpush.setVapidDetails('https://skailhz.github.io/ironlog/', Deno.env.get('VAPID_PUBLIC')!, Deno.env.get('VAPID_PRIVATE')!);
const db = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info, x-cron-secret' };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

// ---- даты в часовом поясе пользователя ----
function localNow(tz: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  const date = `${p.year}-${p.month}-${p.day}`;
  const dow = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday as string);
  return { date, dow, min: Number(p.hour) * 60 + Number(p.minute) };
}
const pd = (s: string) => { const [a, b, c] = s.split('-').map(Number); return new Date(Date.UTC(a, b - 1, c)); };
const addD = (s: string, n: number) => { const d = pd(s); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const toMin = (t?: string) => { if (!t || !/^\d\d:\d\d$/.test(t)) return null; const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const num = (v: unknown) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };

// ---- логика приложения (копия calc.js в нужном объёме) ----
type Docs = Record<string, any>;
function settingsOf(d: Docs) {
  const s: any = { arm: 'right', h: 190, w: 105, age: 25, sex: 'm', act: 1.55, goal: 'gain', rate: 0.35, ...(d.settings || {}) };
  if (s.birth) {
    const [y, m, dd] = String(s.birth).split('-').map(Number);
    const n = new Date();
    s.age = n.getUTCFullYear() - y - (n.getUTCMonth() + 1 < m || (n.getUTCMonth() + 1 === m && n.getUTCDate() < dd) ? 1 : 0);
  }
  return s;
}
// Push шлём только на адреса настоящих push-сервисов (защита от подмены адреса в данных)
const PUSH_HOSTS = [/\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/, /\.push\.apple\.com$/];
const okEndpoint = (s: any) => { try { const u = new URL(s.endpoint); return u.protocol === 'https:' && PUSH_HOSTS.some((r) => r.test(u.hostname)); } catch { return false; } };
function activeProgram(d: Docs) { const l = (d.programs && d.programs.list) || []; const s = settingsOf(d); return l.find((p: any) => p.id === s.active) || l[0] || null; }
// Порт plannedBlock из src/calc.js: запись тренировки > замена дня (p.over) > расписание
function forcedOn(d: Docs, p: any, date: string, main: any[]) {
  const log = d['w-' + date];
  if (log && log.block && (!log.prog || log.prog === p.id)) { const b = main.find((x: any) => x.id === log.block); if (b) return b; }
  const o = (p.over || {})[date];
  if (o === 'rest') return 'rest';
  if (o) { const b = main.find((x: any) => x.id === o); if (b) return b; }
  return undefined;
}
function blockFor(d: Docs, date: string, dow: number) {
  const p = activeProgram(d);
  if (!p) return null;
  const main = p.blocks.filter((b: any) => !b.fin);
  if (!main.length) return null;
  const f = forcedOn(d, p, date, main);
  if (f === 'rest') return null;
  if (f) return f;
  if (p.sched === 'fixed') { const id = (p.fixed || {})[dow]; return id ? main.find((b: any) => b.id === id) || null : null; }
  if (date < p.start || !p.days.includes(dow)) return null;
  let idx = p.off || 0;
  for (let x = p.start; x < date; x = addD(x, 1)) {
    const g = forcedOn(d, p, x, main);
    if (g === 'rest') continue;
    if (g) idx = main.indexOf(g) + 1;
    else if (p.days.includes(pd(x).getUTCDay())) idx++;
  }
  return main[idx % main.length];
}
function targets(d: Docs) {
  const p = settingsOf(d);
  const bmr = 10 * p.w + 6.25 * p.h - 5 * p.age + (p.sex === 'm' ? 5 : -161);
  const adj = p.goal === 'keep' ? 0 : (p.goal === 'gain' ? 1 : -1) * (p.rate / 100) * p.w * 7700 / 7;
  const kcal = Math.round((bmr * p.act + adj) / 10) * 10;
  return { kcal, pr: Math.round(p.w * (p.goal === 'cut' ? 2.2 : 1.8)) };
}

// Напоминания, которые пора отправить сейчас
function due(d: Docs, now: { date: string; dow: number; min: number }) {
  const n = { train: { on: true, time: '08:00' }, weigh: { on: true, time: '08:00', days: [1, 4] }, food: { on: true, time: '20:00' }, supps: { on: false }, ...(settingsOf(d).notif || {}) };
  const out: { id: string; title: string; body: string; view: string }[] = [];
  const isTime = (t?: string) => { const m = toMin(t); return m != null && now.min >= m && now.min - m < 60; };
  const blk = blockFor(d, now.date, now.dow);
  if (n.train.on && isTime(n.train.time) && blk && !(d['w-' + now.date] && Object.keys(d['w-' + now.date].ex || {}).length))
    out.push({ id: 'train', title: 'Сегодня тренировка', body: blk.name, view: 'today' });
  if (n.weigh.on && isTime(n.weigh.time) && (n.weigh.days || []).includes(now.dow) && !((d.bw && d.bw.list) || []).some((x: any) => x[0] === now.date))
    out.push({ id: 'weigh', title: 'Взвешивание', body: 'Запиши вес натощак — по нему подстраиваются калории.', view: 'profile' });
  if (n.food.on && isTime(n.food.time)) {
    const t = targets(d);
    const items = (d['f-' + now.date] && d['f-' + now.date].items) || [];
    const k = items.reduce((a: number, i: any) => a + num(i.k), 0), p = items.reduce((a: number, i: any) => a + num(i.p), 0);
    const lp = Math.round(t.pr - p), lk = Math.round(t.kcal - k);
    if (lp > 30 || lk > 400) out.push({ id: 'food', title: 'Питание за день', body: `Осталось ${lk > 0 ? lk + ' ккал' : ''}${lk > 0 && lp > 0 ? ' и ' : ''}${lp > 0 ? lp + ' г белка' : ''}.`, view: 'food' });
  }
  if (n.supps.on) {
    const list = (d.supps && d.supps.list) || [];
    const chk = d['s-' + now.date] || {};
    const items0 = (d['f-' + now.date] && d['f-' + now.date].items) || [];
    for (const s of list) if (s.time && isTime(s.time) && !chk[s.id] && suppOn(s, now.date) && !(isCafSupp(s) && cafFood(items0, settingsOf(d).w || 105) ) && (s.tr === 2 ? !blk : s.tr === 1 || s.tr === 3 ? !!blk : true)) out.push({ id: 'supp-' + s.id, title: 'БАДы', body: `${s.n}${s.d && s.d !== '@caf' ? ' — ' + s.d : ''}`, view: 'supps' });
  }
  return out;
}

async function loadUser(uid: string) {
  const { data, error } = await db.from('docs').select('key,data').eq('user_id', uid).or('key.in.(settings,programs,bw,supps,push,push-sent),key.like.w-%,key.like.f-%,key.like.s-%').gte('updated_at', new Date(Date.now() - 45 * 864e5).toISOString());
  if (error) throw error;
  // programs/settings/bw/supps могут быть старше 45 дней — догружаем без фильтра
  const { data: base } = await db.from('docs').select('key,data').eq('user_id', uid).in('key', ['settings', 'programs', 'bw', 'supps', 'push', 'push-sent']);
  // для очереди тренировок нужны выбранные блоки всех прошлых тренировок (только поля block/prog)
  const { data: blk } = await db.from('docs').select('key,block:data->>block,prog:data->>prog').eq('user_id', uid).like('key', 'w-%');
  const d: Docs = {};
  for (const r of blk || []) d[r.key] = { block: r.block, prog: r.prog };
  for (const r of [...(data || []), ...(base || [])]) d[r.key] = r.data;
  return d;
}

async function send(uid: string, d: Docs, msgs: { id: string; title: string; body: string; view: string }[]) {
  const subs = ((d.push && d.push.subs) || []).filter(okEndpoint);
  const alive: any[] = [];
  let ok = 0;
  for (const s of subs) {
    let keep = true;
    for (const m of msgs) {
      try { await webpush.sendNotification(s, JSON.stringify({ title: m.title, body: m.body, tag: m.id, view: m.view })); ok++; }
      catch (e: any) { if (e && (e.statusCode === 404 || e.statusCode === 410)) { keep = false; break; } console.error('push', e && e.statusCode); }
    }
    if (keep) alive.push(s);
  }
  if (alive.length !== subs.length) await db.from('docs').upsert({ user_id: uid, key: 'push', data: { ...d.push, subs: alive } }, { onConflict: 'user_id,key' });
  return ok;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    // Проверка с устройства пользователя
    const auth = req.headers.get('authorization') || '';
    if (!req.headers.get('x-cron-secret') && auth.startsWith('Bearer ')) {
      const { data: u, error } = await db.auth.getUser(auth.slice(7));
      if (error || !u.user) return json({ error: 'not signed in' }, 401);
      const d = await loadUser(u.user.id);
      const n = await send(u.user.id, d, [{ id: 'test', title: 'IronLog', body: 'Напоминания работают ✓', view: 'today' }]);
      return json({ sent: n, devices: ((d.push && d.push.subs) || []).length });
    }
    // Запуск по расписанию
    if (req.headers.get('x-cron-secret') !== Deno.env.get('CRON_SECRET')) return json({ error: 'forbidden' }, 403);
    const { data: rows, error } = await db.from('docs').select('user_id,data').eq('key', 'push');
    if (error) throw error;
    let total = 0;
    for (const r of rows || []) {
      if (!r.data || !(r.data.subs || []).length) continue;
      const now = localNow(r.data.tz || 'Europe/Moscow');
      const d = await loadUser(r.user_id);
      const sent = d['push-sent'] && d['push-sent'].date === now.date ? d['push-sent'].ids || [] : [];
      const msgs = due(d, now).filter((m) => !sent.includes(m.id));
      if (!msgs.length) continue;
      total += await send(r.user_id, d, msgs);
      await db.from('docs').upsert({ user_id: r.user_id, key: 'push-sent', data: { date: now.date, ids: [...sent, ...msgs.map((m) => m.id)] } }, { onConflict: 'user_id,key' });
    }
    return json({ users: (rows || []).length, sent: total });
  } catch (e) {
    console.error(e);
    return json({ error: String(e) }, 500);
  }
});

// Пауза, цикл и удаление добавки — та же логика, что в приложении (src/calc.js suppOn)
function suppOn(s: any, d: string): boolean {
  if (s.del && d >= s.del) return false;
  for (const [a, b] of s.pz || []) if (d >= a && (!b || d < b)) return false;
  const c = s.cyc;
  if (c && c.on > 0 && c.off > 0 && c.start && d >= c.start) {
    const day = (x: string) => Date.UTC(+x.slice(0, 4), +x.slice(5, 7) - 1, +x.slice(8, 10));
    const k = Math.round((day(d) - day(c.start)) / 864e5) % (c.on + c.off);
    if (k >= c.on) return false;
  }
  return true;
}

// Кофеин из напитков за день (как в приложении, src/calc.js cafOf): если набрано ≥ 3 мг/кг — напоминание о кофеине не нужно
const CAF_GUESS: [RegExp, number][] = [
  [/эспрессо|espresso|ристретто|ristretto/i, 212],
  [/энергет|energy|red ?bull|ред ?булл|monster|монстр|adrenaline|адреналин|\bburn\b|берн|flash ?up|флеш|флэш|драйв|drive me|tornado|торнадо|\blit\b|гоу ?гоу/i, 32],
  [/кофе|coffee|американо|капучино|латте|флэт|флет|раф\b|мокко|cappuccino|latte|americano/i, 40],
  [/кола|cola|пепси|pepsi/i, 10],
  [/матча|matcha/i, 30],
  [/зел[её]н\S* чай|green tea|улун/i, 12],
  [/чай|\btea\b/i, 20],
];
const cafPer100 = (n: string) => (/без ?кофеин|декаф|decaf|травян|ройбуш|каркад|цикори/i.test(n || '') ? 0 : (CAF_GUESS.find(([re]) => re.test(n || '')) || [null, 0])[1]);
const isCafSupp = (s: any) => s.d === '@caf' || /кофеин|caffeine/i.test(s.n || '');
function cafFood(items: any[], w: number): boolean {
  const mg = items.reduce((a: number, i: any) => a + (i.caf != null ? num(i.caf) : (num(i.g) * (i.cafPer != null ? num(i.cafPer) : cafPer100(i.n))) / 100), 0);
  return mg >= Math.round((w * 3) / 10) * 10;
}
