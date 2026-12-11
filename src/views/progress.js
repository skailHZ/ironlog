import { get, getCopy, put, keys } from '../store.js';
import { $, $$, esc, drawLine, hint } from '../ui.js';
import { today, addD, fmtD, num, f1, ex, e1rm, est1rm, bwList, SIDE_N } from '../calc.js';

let sel = null;
export function vProgress(el) {
  // все ключи упражнений, по которым есть записи
  const logs = keys('w-').sort();
  const seen = new Map();
  for (const k of logs) for (const [ek, sets] of Object.entries(get(k).ex || {})) if ((sets || []).some((s) => num(s.r))) seen.set(ek, (seen.get(ek) || 0) + 1);
  const list = [...seen.keys()];
  if (!sel || !seen.has(sel)) sel = list[0] || null;
  const label = (k) => { const [id, side] = k.split('|'); return ex(id).n.split(' (')[0] + (side ? ` · ${SIDE_N[side]}` : ''); };

  let h = `<div class="hero"><h1>Прогресс${hint('<p>Оценка максимума по формуле Эпли, рабочие веса и объём по каждому упражнению.</p>')}</h1></div><div class="band">`;
  if (!list.length) h += `<div class="card empty">Пока нет записанных тренировок.</div>`;
  else {
    const rows = logs.map((k) => {
      const sets = ((get(k).ex || {})[sel] || []).filter((s) => num(s.r));
      if (!sets.length) return null;
      const best = Math.max(...sets.map((s) => e1rm(num(s.w), num(s.r))));
      const top = Math.max(...sets.map((s) => num(s.w)));
      const vol = sets.reduce((a, s) => a + num(s.w) * num(s.r), 0);
      return { d: k.slice(2), best, top, vol, sets };
    }).filter(Boolean);
    const rm = est1rm(sel, addD(today(), 1));
    h += `<div class="scroll">${list.map((k) => `<button class="sm ${k === sel ? 'on' : ''}" data-s="${esc(k)}">${esc(label(k))}</button>`).join('')}</div>
      <div class="card"><h3>${esc(label(sel))}</h3>
      <div class="row sb small"><span>Текущий 1ПМ: <b>${rm ? f1(rm.v) + ' кг' : '—'}</b> <span class="muted">${rm ? esc(rm.src) : ''}</span></span><button class="sm" data-test>Записать тест 1ПМ</button></div>
      ${rows.length > 1 ? '<div class="fig"><svg id="pf"></svg></div><p class="small muted">Оценка 1ПМ по тренировкам</p>' : '<p class="small muted">Для графика нужно хотя бы 2 тренировки.</p>'}
      <table><thead><tr><th>Дата</th><th>Подходы</th><th class="n">1ПМ</th></tr></thead><tbody>
      ${rows.slice().reverse().slice(0, 12).map((r) => `<tr><td style="white-space:nowrap">${fmtD(r.d)}</td><td>${r.sets.map((s) => (num(s.w) ? f1(num(s.w)) + '×' : '') + num(s.r)).join(', ')}</td><td class="n">${r.best ? f1(r.best) : '—'}</td></tr>`).join('')}
      </tbody></table></div>`;
    el.innerHTML = h + bodyCard() + '</div>';
    if (rows.length > 1) drawLine($('#pf'), rows.map((r) => r.best), rows.map((r) => fmtD(r.d)), ' кг');
    bindBw(el);
    $$('[data-s]', el).forEach((b) => (b.onclick = () => { sel = b.dataset.s; vProgress(el); }));
    $('[data-test]', el).onclick = () => {
      const v = num(window.prompt('Результат теста: максимальный вес на 1 повтор, кг'));
      if (!v) return;
      const rmAll = getCopy('rm', {});
      rmAll[sel] = (rmAll[sel] || []).filter((t) => t[0] !== today()).concat([[today(), v]]);
      put('rm', rmAll);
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
