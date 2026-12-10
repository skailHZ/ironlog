import { get, getCopy, put } from '../store.js';
import { $, $$, esc, uid } from '../ui.js';
import { today, addD, fmtD, settings, blocksFor } from '../calc.js';
import { SUPP0, WHEN } from '../lib.js';

let day = today();
export function vSupps(el) {
  const list = get('supps', { list: SUPP0 }).list;
  const chk = get('s-' + day, {});
  const tr = !!blocksFor(day);
  const w = settings().w;
  const dose = (s) => (s.d === '@caf' ? `${Math.round((w * 3) / 10) * 10}–${Math.round((w * 4) / 10) * 10} мг (3–4 мг/кг)` : s.d);
  const todays = list.filter((s) => !s.tr || tr);
  const done = todays.filter((s) => chk[s.id]).length;
  el.innerHTML = `<div class="hero"><div class="row sb"><button data-d="-1" aria-label="Предыдущий день">‹</button><span>${fmtD(day)} · ${tr ? 'тренировка' : 'отдых'}</span><button data-d="1" aria-label="Следующий день">›</button></div>
    <h1>БАДы: ${done} из ${todays.length}</h1><p>Отмечай, что принял. «Только в дни тренировок» скрываются в дни отдыха.</p></div><div class="band">
    ${WHEN.map((wh) => { const its = todays.filter((s) => s.w === wh); return its.length ? `<div class="card"><h3>${wh}</h3><ul class="list">${its.map((s) => `<li><button class="chk${chk[s.id] ? ' on' : ''}" data-c="${esc(s.id)}" aria-pressed="${!!chk[s.id]}" aria-label="Принято: ${esc(s.n)}">✓</button><div><b>${esc(s.n)}</b> — ${esc(dose(s))}<div class="small muted">${esc(s.note || '')}</div></div><input type="time" data-time="${esc(s.id)}" value="${esc(s.time || '')}" style="width:104px;flex:none" aria-label="Время напоминания: ${esc(s.n)}"><button class="x" data-rm="${esc(s.id)}" aria-label="Удалить">✕</button></li>`).join('')}</ul></div>` : ''; }).join('') || '<div class="card empty">Список пуст — добавь добавку ниже.</div>'}
    <form class="card" id="sadd"><h3>Добавить</h3><div class="grid2" style="margin-top:8px"><label>Название<input id="sn" required></label><label>Доза<input id="sd"></label>
      <label>Когда<select id="sw">${WHEN.map((x) => `<option>${x}</option>`).join('')}</select></label><label>Дни<select id="st"><option value="0">Каждый день</option><option value="1">Только тренировки</option></select></label>
      <label>Время (для напоминаний)<input id="stime" type="time"></label></div>
      <div class="row" style="margin-top:8px"><button class="pri" type="submit">Добавить</button></div></form>
    <p class="small muted">Список по умолчанию — добавки с хорошей доказательной базой. Это не назначение: при болезнях и лекарствах согласуй с врачом.</p></div>`;
  $$('[data-d]', el).forEach((b) => (b.onclick = () => { day = addD(day, +b.dataset.d); vSupps(el); }));
  $$('[data-c]', el).forEach((b) => (b.onclick = () => { const c = getCopy('s-' + day, {}); c[b.dataset.c] = !c[b.dataset.c]; put('s-' + day, c); vSupps(el); }));
  $$('[data-time]', el).forEach((t) => (t.onchange = () => { put('supps', { list: get('supps', { list: SUPP0 }).list.map((s) => (s.id === t.dataset.time ? { ...s, time: t.value } : s)) }); }));
  $$('[data-rm]', el).forEach((b) => (b.onclick = () => { if (window.confirm('Удалить из списка?')) { put('supps', { list: list.filter((s) => s.id !== b.dataset.rm) }); vSupps(el); } }));
  $('#sadd', el).onsubmit = (e) => {
    e.preventDefault();
    const n = $('#sn', el).value.trim();
    if (!n) return;
    put('supps', { list: [...list, { id: uid(), n, d: $('#sd', el).value.trim(), w: $('#sw', el).value, tr: +$('#st', el).value, time: $('#stime', el).value, note: '' }] });
    vSupps(el);
  };
}
