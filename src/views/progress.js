import { get, getCopy, put, keys } from '../store.js';
import { $, $$, esc, drawLine, hint, toast } from '../ui.js';
import { today, addD, fmtD, pd, num, f1, ex, e1rm, est1rm, bwList, settings, SIDE_N } from '../calc.js';

let sel = null;

// Показатель подхода: с весом — оценка 1ПМ (Эпли, до 12 повт.), изометрия — вес, без веса — повторы/секунды
function metricOf(id, sets) {
  const u = ex(id).unit;
  const ws = sets.filter((s) => num(s.w) > 0);
  if (!ws.length) return { v: Math.max(...sets.map((s) => num(s.r))), u: u === 'sec' ? ' с' : ' повт.' };
  if (u === 'sec') return { v: Math.max(...ws.map((s) => num(s.w))), u: ' кг' };
  const lo = ws.filter((s) => num(s.r) <= 12);
  return { v: Math.max(...(lo.length ? lo : ws).map((s) => e1rm(num(s.w), num(s.r)))), u: ' кг' };
}

// Все тренировки → история по упражнениям, рекорды, серия
function collect() {
  const logs = keys('w-').sort();
  const hist = new Map(); // key → [{d, v, u, sets}]
  const days = new Set();
  for (const k of logs) {
    for (const [ek, raw] of Object.entries(get(k).ex || {})) {
      const sets = (raw || []).filter((s) => num(s.r));
      if (!sets.length) continue;
      days.add(k.slice(2));
      const m = metricOf(ek.split('|')[0], sets);
      if (!hist.has(ek)) hist.set(ek, []);
      hist.get(ek).push({ d: k.slice(2), ...m, sets });
    }
  }
  const prs = []; // [date, key]
  for (const [k, rows] of hist) {
    let best = 0, u = '';
    for (const r of rows) { if (best && r.u === u && r.v > best + 0.05) prs.push([r.d, k]); if (r.u !== u) { u = r.u; best = r.v; } else best = Math.max(best, r.v); }
  }
  return { hist, days, prs };
}
const monday = (d) => { const x = pd(d); return addD(d, -((x.getDay() + 6) % 7)); };
function streak(days) {
  let w = monday(today()), n = 0;
  const has = (m) => [...Array(7)].some((_, i) => days.has(addD(m, i)));
  if (!has(w)) w = addD(w, -7); // текущая неделя ещё не закончилась — не обрываем серию
  while (has(w)) { n++; w = addD(w, -7); }
  return n;
}
function badges(total, wk, prN) {
  const cats = [[total, [10, 25, 50, 100, 200, 365], (n) => `${n} трен.`], [wk, [4, 8, 12, 26, 52], (n) => `${n} нед. подряд`], [prN, [1, 10, 25, 50, 100], (n) => (n === 1 ? 'первый рекорд' : `${n} рекордов`)]];
  const got = cats.map(([v, st, t]) => { const g = st.filter((s) => v >= s).at(-1); return g ? `<span class="badge">🏅 ${t(g)}</span>` : ''; }).join('');
  // ближайшая следующая вершина — одна, чтобы не загромождать
  const next = cats.map(([v, st, t]) => { const n = st.find((s) => v < s); return n ? { left: n - v, frac: v / n, txt: t(n) } : null; }).filter(Boolean).sort((a, b) => b.frac - a.frac)[0];
  return got + (next ? `<span class="small muted">дальше: ${next.txt} · ещё ${next.left}</span>` : '');
}
const spark = (vals) => {
  if (vals.length < 2) return '<svg></svg>';
  const mn = Math.min(...vals), mx = Math.max(...vals), r = mx - mn || 1;
  return `<svg viewBox="0 0 64 24" aria-hidden="true"><polyline fill="none" stroke="var(--red)" stroke-width="2" stroke-linejoin="round" points="${vals.map((v, i) => `${(i * 62) / (vals.length - 1) + 1},${22 - ((v - mn) / r) * 20}`).join(' ')}"/></svg>`;
};
function delta(rows) {
  if (rows.length < 2) return '';
  const last = rows.at(-1), from = addD(today(), -30);
  const base = rows.filter((r) => r.d <= from && r.u === last.u).at(-1) || rows.find((r) => r.u === last.u);
  if (!base || base === last || !base.v) return '';
  const p = Math.round(((last.v - base.v) / base.v) * 100);
  return p ? `<span class="${p > 0 ? 'up' : 'dn'}">${p > 0 ? '+' : ''}${p}%</span>` : '<span class="muted">0%</span>';
}

export function vProgress(el) {
  const { hist, days, prs } = collect();
  const list = [...hist.keys()].sort((a, b) => hist.get(b).length - hist.get(a).length);
  if (!sel || !hist.has(sel)) sel = list[0] || null;
  const label = (k) => { const [id, side] = k.split('|'); return ex(id).n.split(' (')[0] + (side ? ` · ${SIDE_N[side]}` : ''); };
  const wk = streak(days), pr30 = prs.filter(([d]) => d >= addD(today(), -30)).length;
  const prDays = new Set(prs.map(([d]) => d));

  let h = `<div class="hero"><h1>Прогресс${hint('<p><b>Серия</b> — недели подряд хотя бы с одной тренировкой (текущая неделя не обрывает серию, пока не закончилась).</p><p><b>Рекорд</b> — результат выше всех прошлых тренировок: с весом — оценка 1ПМ по формуле Эпли (подходы до 12 повт.), без веса — повторы или секунды.</p><p><b>%</b> в сводке — изменение за 30 дней.</p>')}</h1></div><div class="band">`;
  h += `<div class="stats"><div><b>${days.size}</b><span>тренировок</span></div><div><b>${wk}</b><span>нед. подряд</span></div><div><b>${pr30}</b><span>рекордов за 30 дн.</span></div></div>`;
  // календарь за 12 недель
  const start = addD(monday(today()), -77);
  h += `<div class="card"><div class="row sb"><h3 style="margin:0">12 недель</h3><span class="small muted"><span style="color:var(--red)">■</span> тренировка <span style="color:#f0a020">■</span> рекорд</span></div><div class="heat">${[...Array(84)].map((_, i) => { const d = addD(start, i); return `<i class="${d > today() ? 'fut' : prDays.has(d) ? 'pr' : days.has(d) ? 'on' : ''}" title="${fmtD(d)}"></i>`; }).join('')}</div>
    <div class="badges" style="margin-top:8px">${badges(days.size, wk, prs.length)}</div></div>`;
  if (!list.length) h += `<div class="card empty">Пока нет записанных тренировок.</div>`;
  else {
    h += `<div class="card"><h3>Сводка силы</h3>${list.map((k) => { const r = hist.get(k), l = r.at(-1); return `<button class="srow${k === sel ? ' on' : ''}" data-s="${esc(k)}"><span><b>${esc(label(k))}</b><span class="small muted" style="display:block">${f1(l.v)}${l.u}${l.u === ' кг' && ex(k.split('|')[0]).unit !== 'sec' ? ' (1ПМ)' : ''} · ${fmtD(l.d)}</span></span>${spark(r.slice(-10).map((x) => x.v))}<span class="small">${delta(r)}</span></button>`; }).join('')}</div>`;
    const rows = hist.get(sel);
    const unit = rows.at(-1).u;
    const rm = unit === ' кг' && ex(sel.split('|')[0]).unit !== 'sec' ? est1rm(sel, addD(today(), 1)) : null;
    const cur = rm ? rm.v : rows.at(-1).v;
    const goal = num((get('goals', {}) || {})[sel]);
    const bw = settings().w;
    h += `<div class="card"><h3>${esc(label(sel))}</h3>
      <div class="row sb small"><span>${rm ? `Текущий 1ПМ: <b>${f1(rm.v)} кг</b> <span class="muted">${esc(rm.src)}</span>` : `Лучшее: <b>${f1(cur)}${unit}</b>`}${unit === ' кг' && bw ? ` · <span class="muted">${f1(cur / bw)} × вес тела</span>` : ''}</span>${rm ? '<button class="sm" data-test>Тест 1ПМ</button>' : ''}</div>
      <div class="row sb small" style="margin-top:8px"><span>${goal ? `Цель: <b>${f1(goal)}${unit}</b> · ${cur >= goal ? '🏅 достигнута' : `осталось ${f1(goal - cur)}`}` : '<span class="muted">Цель не задана</span>'}</span><button class="sm" data-goal>${goal ? 'Изменить' : 'Цель'}</button></div>
      ${goal ? `<div class="bar"><i style="width:${Math.min(100, (cur / goal) * 100)}%;${cur >= goal ? 'background:var(--ok)' : ''}"></i></div>` : ''}
      ${rows.length > 1 ? '<div class="fig"><svg id="pf"></svg></div>' : '<p class="small muted">Для графика нужно хотя бы 2 тренировки.</p>'}
      <details><summary>Подходы по датам</summary><table><thead><tr><th>Дата</th><th>Подходы</th><th class="n">${unit === ' кг' ? '1ПМ' : 'лучшее'}</th></tr></thead><tbody>
      ${rows.slice().reverse().slice(0, 12).map((r) => `<tr><td style="white-space:nowrap">${prDays.has(r.d) && prs.some(([d, k]) => d === r.d && k === sel) ? '🏆 ' : ''}${fmtD(r.d)}</td><td>${r.sets.map((s) => (num(s.w) ? f1(num(s.w)) + '×' : '') + num(s.r)).join(', ')}</td><td class="n">${f1(r.v)}</td></tr>`).join('')}
      </tbody></table></details></div>`;
    el.innerHTML = h + bodyCard() + '</div>';
    if (rows.length > 1) drawLine($('#pf'), rows.map((r) => r.v), rows.map((r) => fmtD(r.d)), unit);
    bindBw(el);
    $$('[data-s]', el).forEach((b) => (b.onclick = () => { sel = b.dataset.s; vProgress(el); }));
    const tb = $('[data-test]', el);
    if (tb) tb.onclick = () => {
      const v = num(window.prompt('Результат теста: максимальный вес на 1 повтор, кг'));
      if (!v) return;
      const rmAll = getCopy('rm', {});
      rmAll[sel] = (rmAll[sel] || []).filter((t) => t[0] !== today()).concat([[today(), v]]);
      put('rm', rmAll);
      vProgress(el);
    };
    $('[data-goal]', el).onclick = () => {
      const raw = window.prompt(`Цель для «${label(sel)}»${unit === ' кг' ? (rm ? ', 1ПМ в кг' : ', кг') : unit === ' с' ? ', секунд' : ', повторов'} (пусто — убрать)`, goal ? String(goal) : '');
      if (raw == null) return;
      const g = getCopy('goals', {});
      if (num(raw) > 0) g[sel] = num(raw); else delete g[sel];
      put('goals', g);
      if (num(raw) > 0) toast('Цель сохранена');
      vProgress(el);
    };
    return;
  }
  el.innerHTML = h + bodyCard() + '</div>';
  bindBw(el);
}


function bodyCard() {
  const l = bwList();
  return `<div class="card"><h3>Вес тела</h3>${l.length > 1 ? '<div class="fig"><svg id="bwf"></svg></div>' : `<p class="small muted">${l.length ? 'Запиши вес ещё раз, чтобы увидеть график.' : 'Записывай вес в профиле или здесь.'}</p>`}
    <div class="row" style="flex-wrap:nowrap;margin-top:8px"><input id="bwv" inputmode="decimal" placeholder="кг сегодня" aria-label="Вес сегодня, кг"><button class="pri" id="bwadd">Записать</button></div></div>`;
}
function bindBw(el) {
  const l = bwList();
  if (l.length > 1) drawLine($('#bwf', el), l.map((x) => x[1]), l.map((x) => fmtD(x[0])), ' кг');
  $('#bwadd', el).onclick = () => {
    const v = num($('#bwv', el).value);
    if (v < 30) return;
    addBw(v);
    vProgress(el);
  };
}
export function addBw(v) {
  const b = getCopy('bw', { list: [] });
  b.list = (b.list || []).filter((x) => x[0] !== today()).concat([[today(), v]]);
  put('bw', b);
  const s = getCopy('settings', {});
  put('settings', { ...s, w: v });
}
