// Расчёты: даты, расписание, прогрессия, питание.
import { get, keys, put } from './store.js';
import { BUILTIN, WAVE } from './lib.js';

// ---- даты (локальные, без UTC) ----
export const ds = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const pd = (s) => { const [a, b, c] = s.split('-').map(Number); return new Date(a, b - 1, c); };
export const addD = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return ds(d); };
// «Сегодня» до часа dayEnd ночи (по умолчанию 4:00) — ещё предыдущий день: ночная еда и БАДы до сна идут во вчера
export const dayEnd = () => { const v = get('settings', {}).dayEnd; return v == null || v === '' ? 4 : Math.max(0, Math.min(6, Number(v) || 0)); };
export const today = () => { const d = new Date(); d.setHours(d.getHours() - dayEnd()); return ds(d); };
export const DOW = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
const MON = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
export const fmtD = (s) => { const d = pd(s); return `${DOW[d.getDay()]}, ${d.getDate()} ${MON[d.getMonth()]}`; };
export const num = (v) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
export const f1 = (x) => (Math.round(x * 10) / 10).toLocaleString('ru-RU');
export const rnd = (x, st) => (st ? Math.round(x / st) * st : Math.round(x));

// ---- упражнения (встроенные + свои) ----
export function exAll() {
  const own = (get('exlib', { list: [] }).list) || [];
  const m = { ...BUILTIN };
  for (const e of own) m[e.id] = { cat: 'other', side: false, unit: 'kg', inc: 2.5, rest: 120, prim: [], sec: [], how: [], err: [], lever: '', ...e, own: true };
  return m;
}
// Неизвестное упражнение: либо своё удалённое (чистится из программ), либо из новой версии приложения,
// которой ещё нет на этом устройстве — тогда просим браузер обновить приложение.
let swAsked = false;
function unknownEx(id) {
  if (!swAsked && !String(id).startsWith('u') && typeof navigator !== 'undefined' && navigator.serviceWorker) {
    swAsked = true;
    navigator.serviceWorker.getRegistration().then((r) => r && r.update()).catch(() => {});
  }
  return { n: String(id).startsWith('u') ? 'Удалённое упражнение' : 'Новое упражнение — обнови приложение', unit: 'kg', inc: 2.5, rest: 120, prim: [], sec: [], how: [], err: [] };
}
export const ex = (id) => exAll()[id] || unknownEx(id);
// Убирает из всех программ свои упражнения, которых больше нет в библиотеке (и чередования с ними).
// Встроенные id не трогаем: их может не знать только устаревшая версия приложения.
export function cleanPrograms(only) {
  const all = exAll();
  const gone = (id) => id && String(id).startsWith('u') && !all[id] && (!only || id === only);
  const doc = get('programs', { list: [] });
  let n = 0;
  const list = (doc.list || []).map((p) => ({ ...p, blocks: p.blocks.map((b) => ({ ...b, items: b.items.filter((i) => { if (gone(i.ex)) { n++; return false; } return true; }).map((i) => { if (gone(i.alt)) { n++; const { alt, ...rest } = i; return rest; } return i; }) })) }));
  if (n) put('programs', { ...doc, list });
  return n;
}

// ---- программа и расписание ----
export const ageFrom = (birth) => { const b = pd(birth), n = new Date(); let a = n.getFullYear() - b.getFullYear(); if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--; return a; };
export const settings = () => { const s = { arm: 'right', style: 'mixed', h: 190, w: 105, age: 25, sex: 'm', act: 1.55, goal: 'gain', rate: 0.35, ...get('settings', {}) }; if (s.birth) s.age = ageFrom(s.birth); return s; };
export const programs = () => get('programs', { list: [] }).list || [];
export const activeProgram = () => { const s = settings(); const l = programs(); return l.find((p) => p.id === s.active) || l[0] || null; };

// Что вручную назначено на день: блок, 'rest' или undefined (тогда — по расписанию).
// Записанная тренировка (w-дата) главнее замены из программы (p.over).
function forcedOn(p, date, main) {
  const log = get('w-' + date);
  if (log && log.block && (!log.prog || log.prog === p.id)) { const b = main.find((x) => x.id === log.block); if (b) return b; }
  const o = (p.over || {})[date];
  if (o === 'rest') return 'rest';
  if (o) { const b = main.find((x) => x.id === o); if (b) return b; }
  return undefined;
}
// Основной блок на дату. В режиме «по кругу» очередь считается от даты старта и блока старта (p.off);
// если в какой-то день сделана другая тренировка, следующей идёт та, что после неё.
export function plannedBlock(p, date) {
  const main = p.blocks.filter((b) => !b.fin);
  if (!main.length) return null;
  const f = forcedOn(p, date, main);
  if (f === 'rest') return null;
  if (f) return f;
  const dow = pd(date).getDay();
  if (p.sched === 'fixed') { const id = (p.fixed || {})[dow]; return id ? main.find((x) => x.id === id) || null : null; }
  if (date < p.start || !p.days.includes(dow)) return null;
  let idx = p.off || 0;
  for (let d = p.start; d < date; d = addD(d, 1)) {
    const g = forcedOn(p, d, main);
    if (g === 'rest') continue;
    if (g) idx = main.indexOf(g) + 1;
    else if (p.days.includes(pd(d).getDay())) idx++;
  }
  return main[idx % main.length];
}
// Блоки тренировки на дату: [основной блок, ...финиш]
// Чередование через неделю: в нечётные недели от старта программы вместо ex делается alt
export const altWeek = (p, date) => !!p && Math.floor((pd(date) - pd(p.start)) / 864e5 / 7) % 2 === 1;
const withAlt = (b, odd) => ({ ...b, items: b.items.map((i) => (i.alt && odd ? { ...i, ex: i.alt, alt: i.ex, swapped: true } : i)) });
export function blocksFor(date) {
  const p = activeProgram();
  if (!p) return null;
  const b = plannedBlock(p, date);
  const odd = altWeek(p, date);
  return b ? [b, ...p.blocks.filter((x) => x.fin)].map((x) => withAlt(x, odd)) : null;
}
export function cycleWeek(date) {
  const p = activeProgram();
  if (!p) return 0;
  const n = Math.floor((pd(date) - pd(p.start)) / 864e5 / 7);
  return n < 0 ? 0 : n % (p.deload || 5);
}
export const isDeload = (date) => { const p = activeProgram(); return !!p && p.deload > 0 && cycleWeek(date) === p.deload - 1; };
export const setsFor = (item, date) => (isDeload(date) && item.mode !== 'pct' ? Math.ceil(item.sets * 0.6) : item.sets);

// ---- журнал ----
export const sides = (exId) => { const s = settings(); const e = ex(exId); if (!e.side) return ['']; return s.arm === 'both' ? ['R', 'L'] : [s.arm === 'left' ? 'L' : 'R']; };
export const keyOf = (exId, side) => (side ? `${exId}|${side}` : exId);
export const SIDE_N = { R: 'правая', L: 'левая', '': '' };
const workSets = (s) => (s || []).filter((x) => num(x.r) > 0);

export function lastSets(k, before) {
  const ks = keys('w-').filter((x) => x.slice(2) < before).sort().reverse();
  for (const x of ks) { const s = (get(x).ex || {})[k]; if (s && workSets(s).length) return { date: x.slice(2), sets: s }; }
  return null;
}
export const e1rm = (w, r) => (r <= 1 ? w : w * (1 + r / 30)); // Эпли

// Оценка 1ПМ: последний ручной тест за 8 недель или лучший расчёт по подходам ≤10 повт. за 6 недель
export function est1rm(k, before) {
  const tests = (get('rm', {})[k] || []).filter((t) => t[0] <= before).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const lt = tests.at(-1);
  if (lt && lt[0] >= addD(before, -56)) return { v: lt[1], src: 'тест ' + fmtD(lt[0]) };
  let best = 0;
  for (const x of keys('w-')) {
    const d = x.slice(2);
    if (d >= before || d < addD(before, -42)) continue;
    for (const s of workSets((get(x).ex || {})[k])) if (num(s.r) <= 10) best = Math.max(best, e1rm(num(s.w), num(s.r)));
  }
  if (best) return { v: best, src: 'по подходам за 6 недель' };
  if (lt) return { v: lt[1], src: 'тест ' + fmtD(lt[0]) };
  return null;
}

// Цель на дату для пункта программы
export function target(item, k, date) {
  const e = ex(item.ex);
  if (item.mode === 'pct') {
    const rm = est1rm(k, date);
    const [p, r] = WAVE[Math.min(cycleWeek(date), WAVE.length - 1)];
    if (!rm) return { r, why: `нужен максимум: запиши тест или пару тренировок — потом ${Math.round(p * 100)}% от него`, p };
    return { w: rnd(rm.v * p, e.inc || 2.5), r, p, why: `${Math.round(p * 100)}% от 1ПМ ≈ ${f1(rm.v)} кг (${rm.src})` };
  }
  const prev = lastSets(k, date);
  if (!prev) return { r: item.lo, why: `подбери вес на ${item.hi} повт. с запасом ~2` };
  return nextRir(item, prev.sets, date);
}

// Двойная прогрессия с учётом RIR
export function nextRir(item, sets, date) {
  const e = ex(item.ex);
  const d = workSets(sets);
  if (!d.length) return null;
  const w = Math.max(...d.map((s) => num(s.w)));
  const minR = Math.min(...d.map((s) => num(s.r)));
  const plan = setsFor(item, date);
  const rirs = d.map((s) => (s.rir === '' || s.rir == null ? null : num(s.rir)));
  const top = d.length >= plan && d.every((s) => num(s.r) >= item.hi);
  const low = d.filter((s) => num(s.r) < item.lo).length > d.length / 2;
  const u = e.unit === 'sec' ? ' с' : '';
  if (!e.inc || !w) {
    if (top) return { w, r: item.hi + 2, why: 'все подходы на верх диапазона — добавь повторы или вес' };
    return { w, r: Math.min(item.hi, minR + 1), why: 'добавь 1 повтор в слабом подходе' };
  }
  if (top) {
    const big = rirs.every((x) => x != null && x >= 3);
    const inc = big ? e.inc * 2 : e.inc;
    return { w: rnd(w + inc, e.inc), r: item.lo, why: `все подходы ≥ ${item.hi}${u}${big ? ', запас ≥3' : ''} → +${f1(inc)} кг` };
  }
  if (low) return { w: Math.max(0, rnd(w * 0.95, e.inc)), r: item.lo, why: `больше половины подходов < ${item.lo}${u} → −5%` };
  return { w, r: Math.min(item.hi, minR + 1), why: 'тот же вес, +1 повтор в слабом подходе' };
}

// Подсказка «на следующую» по текущим подходам
export function nextAfter(item, k, sets, date) {
  if (item.mode === 'pct') {
    const p = activeProgram();
    const nextWeek = addD(date, 7);
    const t = target(item, k, nextWeek);
    const d = workSets(sets);
    const [, r] = WAVE[Math.min(cycleWeek(date), WAVE.length - 1)];
    const miss = d.length && d.some((s) => num(s.r) < r);
    return { ...t, why: t.why + (miss ? '. Сегодня недобрал повторы — если повторится, снизь максимум на 5% (тест)' : ''), pct: true, p };
  }
  return nextRir(item, sets, date);
}

// ---- питание ----
export function targets() {
  const p = settings();
  const bmr = 10 * p.w + 6.25 * p.h - 5 * p.age + (p.sex === 'm' ? 5 : -161); // Mifflin–St Jeor
  const tdee = bmr * p.act;
  const adj = p.goal === 'keep' ? 0 : (p.goal === 'gain' ? 1 : -1) * (p.rate / 100) * p.w * 7700 / 7;
  const kcal = Math.round((tdee + adj) / 10) * 10;
  const pr = Math.round(p.w * (p.goal === 'cut' ? 2.2 : 1.8));
  const fat = Math.round((kcal * 0.25) / 9);
  const carb = Math.max(0, Math.round((kcal - pr * 4 - fat * 9) / 4));
  return { bmr, tdee, kcal, pr, fat, carb, adj };
}
export const bwList = () => (get('bw', { list: [] }).list || []).slice().sort((a, b) => (a[0] < b[0] ? -1 : 1));
export function trendTxt() {
  const l = bwList();
  if (l.length < 2) return 'Записывай вес 2–3 раза в неделю — через 2 недели будет видно, верна ли цель.';
  const a = l[0], b = l.at(-1);
  const days = (pd(b[0]) - pd(a[0])) / 864e5;
  if (days < 10) return 'Данных о весе меньше 10 дней — рано делать выводы.';
  const wk = ((b[1] - a[1]) / days) * 7;
  const p = settings();
  const want = p.goal === 'keep' ? 0 : (p.goal === 'gain' ? 1 : -1) * (p.rate / 100) * p.w;
  const diff = wk - want;
  return `Факт ${wk > 0 ? '+' : ''}${f1(wk)} кг/нед при цели ${want > 0 ? '+' : ''}${f1(want)}. ${Math.abs(diff) < 0.15 ? 'Всё по плану.' : diff < 0 ? 'Добавь ~150–200 ккал в день.' : 'Убери ~150–200 ккал в день.'}`;
}

// ---- Добавки: пауза, цикл, удаление (история приёма не трогается) ----
export function suppOn(s, d) {
  if (s.del && d >= s.del) return false;
  for (const [a, b] of s.pz || []) if (d >= a && (!b || d < b)) return false;
  const c = s.cyc;
  if (c && c.on > 0 && c.off > 0 && c.start && d >= c.start) {
    const k = Math.round((pd(d) - pd(c.start)) / 864e5) % (c.on + c.off);
    if (k >= c.on) return false;
  }
  return true;
}
// Когда добавка снова в деле (для подписи «перерыв до …»)
export function suppBack(s, d) {
  if (s.del && d >= s.del) return null;
  if ((s.pz || []).some(([a, b]) => d >= a && !b)) return null;
  for (let i = 1; i <= 400; i++) { const x = addD(d, i); if (suppOn(s, x)) return x; }
  return null;
}

// ---- Вода по весу тела: 35 мл/кг в сутки вместе с водой из еды (при 70 кг это 2,45 л ≈ 2,5 л EFSA);
// в день тренировки ещё 7,5 мл/кг — середина рекомендации 5–10 мл/кг перед нагрузкой (AND/DC/ACSM 2016) ----
export const WATER_KG = 35, WATER_TR_KG = 7.5;
export const waterParts = (date) => { const w = settings().w; const base = Math.round((w * WATER_KG) / 50) * 50, tr = blocksFor(date) ? Math.round((w * WATER_TR_KG) / 50) * 50 : 0; return { w, base, tr }; };
export const waterNorm = (date) => { const p = waterParts(date); return p.base + p.tr; };
// Вода в продукте: масса минус белки, жиры, углеводы и ~1% золы. Напитки (вода, чай) — почти вся масса.
export const waterOf = (i) => {
  if (i.wat != null) return num(i.wat);
  const g = num(i.g);
  if (!g) return 0;
  const dry = num(i.p) + num(i.f) + num(i.c) + (num(i.k) > 0 ? g * 0.01 : 0);
  return Math.max(0, g - dry);
};

// ---- Рекорды: лучший результат по упражнению до даты ----
export function bestBefore(k, date) {
  let e = 0, r = 0;
  for (const x of keys('w-')) {
    if (x.slice(2) >= date) continue;
    for (const s of workSets((get(x).ex || {})[k])) { const w = num(s.w), n = num(s.r); if (w > 0 && n <= 12) e = Math.max(e, e1rm(w, n)); if (!w) r = Math.max(r, n); }
  }
  return { e, r };
}

// ---- Кофеин в еде и напитках, мг ----
// Типичные значения на 100 г/мл (USDA FoodData Central; энергетики — по этикеткам, обычно 30–32 мг/100 мл).
// Порядок важен: первое совпадение по названию.
export const CAF_GUESS = [
  [/эспрессо|espresso|ристретто|ristretto/i, 212],
  [/энергет|energy|red ?bull|ред ?булл|monster|монстр|adrenaline|адреналин|\bburn\b|берн|flash ?up|флеш|флэш|драйв|drive me|tornado|торнадо|\blit\b|гоу ?гоу/i, 32],
  [/кофе|coffee|американо|капучино|латте|флэт|флет|раф\b|мокко|cappuccino|latte|americano/i, 40],
  [/кола|cola|пепси|pepsi/i, 10],
  [/матча|matcha/i, 30],
  [/зел[её]н\S* чай|green tea|улун/i, 12],
  [/(?<!травян\S* )чай|\btea\b/i, 20],
];
export const cafPer100 = (n) => { if (/без ?кофеин|декаф|decaf|травян|ройбуш|каркад|цикори/i.test(n || '')) return 0; const m = CAF_GUESS.find(([re]) => re.test(n || '')); return m ? m[1] : 0; };
// i.caf — задано вручную на порцию; i.cafPer — на 100 г из базы или от ИИ; иначе — оценка по названию
export const cafOf = (i) => (i.caf != null ? num(i.caf) : (num(i.g) * (i.cafPer != null ? num(i.cafPer) : cafPer100(i.n))) / 100);
export const cafDay = (date) => Math.round((get('f-' + date, { items: [] }).items || []).reduce((a, i) => a + cafOf(i), 0));
// Кофеин как добавка: доза 3 мг/кг — нижняя граница эффективной (ISSN, Guest et al. 2021)
export const isCafSupp = (s) => s.d === '@caf' || /кофеин|caffeine/i.test(s.n || '');
export const CAF_MAX = 400; // EFSA 2015: до 400 мг в сутки для здоровых взрослых
