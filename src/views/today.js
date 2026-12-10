import { get, getCopy, put } from '../store.js';
import { $, $$, esc, startTimer } from '../ui.js';
import { today, addD, fmtD, num, f1, blocksFor, activeProgram, isDeload, setsFor, ex, sides, keyOf, SIDE_N, lastSets, target, nextAfter } from '../calc.js';
import { go } from '../main.js';
import { exSheet } from './exsheet.js';

let cur = today();
export function vToday(el, opts) {
  if (opts.date) cur = opts.date;
  const p = activeProgram();
  const blocks = blocksFor(cur);
  const log = get('w-' + cur, {});
  const head = `<div class="row sb"><button data-d="-1" aria-label="Предыдущий день">‹</button><span>${cur === today() ? 'Сегодня, ' : ''}${fmtD(cur)}</span><button data-d="1" aria-label="Следующий день">›</button></div>`;
  if (!blocks) {
    const main = p.blocks.filter((b) => !b.fin);
    const nx = [...Array(14)].map((_, i) => addD(cur, i + 1)).find((d) => blocksFor(d));
    el.innerHTML = `<div class="hero">${head}<h1 style="margin-top:12px">День отдыха</h1>
      <p>${nx ? `Следующая: ${fmtD(nx)} — ${esc(blocksFor(nx)[0].name)}` : 'Выбери дни во вкладке «Программа»'}</p></div>
      <div class="band"><div class="card"><h3>Всё равно тренируешься?</h3><p class="small muted">Выбери тренировку — она запишется на этот день.</p>
      <div class="row">${main.map((b) => `<button data-force="${esc(b.id)}">${esc(b.name)}</button>`).join('')}</div></div></div>`;
    bind(el);
    return;
  }
  const dl = isDeload(cur);
  const [main] = blocks;
  let h = `<div class="hero">${head}<span class="tag">${esc(p.name)}${dl ? ' · разгрузочная неделя' : ''}</span><h1>${esc(main.name)}</h1>
    <p>${blocks.length > 1 ? 'В конце — ' + blocks.slice(1).map((b) => esc(b.name).toLowerCase()).join(', ') + '. ' : ''}После ✓ запускается таймер отдыха.</p></div><div class="band">`;
  if (dl) h += `<div class="banner"><b>Разгрузка (последняя неделя цикла):</b> подходов на ~40% меньше, вес прежний, 3+ повтора в запасе. Это нужно сухожилиям и суставам.</div>`;
  blocks.forEach((b, bi) => {
    if (bi) h += `<h2 style="margin:22px 0 4px">${esc(b.name)}</h2>`;
    for (const item of b.items) h += card(item, log);
  });
  if (log.block || Object.keys(log.ex || {}).length) h += `<div class="row" style="margin-top:8px"><button data-change>Сменить тренировку дня</button></div>`;
  h += `<p class="small muted">RIR — сколько повторов ещё мог бы сделать. Первый раз — подбери вес, с которым делаешь верх диапазона с запасом 2.</p></div>`;
  el.innerHTML = h;
  bind(el);
}

function card(item, log) {
  const e = ex(item.ex);
  const n = setsFor(item, cur);
  const ru = e.unit === 'sec' ? 'сек' : 'повт';
  const range = item.mode === 'pct' ? '' : `${item.lo}–${item.hi}${e.unit === 'sec' ? ' с' : ''}`;
  let h = `<div class="card" data-item="${esc(item.ex)}"><div class="row sb" style="align-items:flex-start"><h3 style="flex:1">${esc(e.n)}</h3><button class="sm" data-how="${esc(item.ex)}">Как делать</button></div>`;
  for (const side of sides(item.ex)) {
    const k = keyOf(item.ex, side);
    const t = target(item, k, cur);
    const prev = lastSets(k, cur);
    const mine = ((log.ex || {})[k] || []);
    h += `<div data-k="${esc(k)}">${side ? `<div class="side">${SIDE_N[side]} рука</div>` : ''}
      <div class="chips"><span class="chip">${n} × ${item.mode === 'pct' ? (t.r || '') : range}</span><span class="chip">отдых ${Math.round(e.rest / 60 * 2) / 2} мин</span>
      ${t.w != null || t.r ? `<span class="chip r">цель: ${t.w ? f1(t.w) + ' кг × ' : ''}${t.r}${e.unit === 'sec' ? ' с' : ''}</span>` : ''}</div>
      <div class="small muted">${esc(t.why || '')}${prev ? ` · прошлый раз ${fmtD(prev.date)}: ${prev.sets.filter((s) => num(s.r)).map((s) => (num(s.w) ? f1(num(s.w)) + '×' : '') + num(s.r)).join(', ')}` : ''}</div>
      <div class="sets"><span class="h">#</span><span class="h">${e.unit === 'reps' ? 'доп. вес' : 'вес, кг'}</span><span class="h">${ru}</span><span class="h">RIR</span><span></span>`;
    for (let i = 0; i < Math.max(n, mine.length); i++) {
      const s = mine[i] || {};
      h += `<span class="muted">${i + 1}</span>
        <input inputmode="decimal" data-i="${i}" data-f="w" value="${esc(s.w ?? '')}" placeholder="${t.w ? f1(t.w) : '—'}" aria-label="Вес, подход ${i + 1}">
        <input inputmode="numeric" data-i="${i}" data-f="r" value="${esc(s.r ?? '')}" placeholder="${t.r || ''}" aria-label="Повторы, подход ${i + 1}">
        <input inputmode="numeric" data-i="${i}" data-f="rir" value="${esc(s.rir ?? '')}" placeholder="${item.mode === 'pct' ? '' : item.rir ?? 2}" aria-label="Запас повторов, подход ${i + 1}">
        <button class="done${s.ok ? ' on' : ''}" data-i="${i}" aria-label="Подход выполнен">✓</button>`;
    }
    h += `</div><div class="row" style="margin-top:6px"><button class="sm" data-add>+ подход</button></div><div class="next" data-next>${nextTxt(item, k, mine)}</div></div>`;
  }
  return h + '</div>';
}

function nextTxt(item, k, sets) {
  const n = nextAfter(item, k, sets, cur);
  if (!n || (!n.w && !n.r)) return 'Заполни подходы — здесь появится расчёт на следующую тренировку.';
  const e = ex(item.ex);
  return `Следующая тренировка: <b>${n.w ? f1(n.w) + ' кг' : e.unit === 'reps' ? 'свой вес' : '—'}</b> × <b>${n.r}${e.unit === 'sec' ? ' с' : ''}</b> в подходе <span class="small muted">(${esc(n.why)})</span>`;
}

function itemOf(exId) {
  const b = blocksFor(cur) || [];
  for (const bl of b) { const x = bl.items.find((i) => i.ex === exId); if (x) return x; }
  return null;
}
function curLog() {
  const l = getCopy('w-' + cur, {});
  l.ex = l.ex || {};
  if (!l.block) { const b = blocksFor(cur); if (b) l.block = b[0].id; }
  if (!l.prog) l.prog = activeProgram().id;
  return l;
}
function save(l) { put('w-' + cur, l); }

function bind(el) {
  $$('[data-d]', el).forEach((b) => (b.onclick = () => { cur = addD(cur, +b.dataset.d); vToday(el, {}); }));
  $$('[data-force]', el).forEach((b) => (b.onclick = () => { const l = curLog(); l.block = b.dataset.force; save(l); vToday(el, {}); }));
  const ch = $('[data-change]', el);
  if (ch) ch.onclick = () => vChange(el, activeProgram());
  $$('[data-how]', el).forEach((b) => (b.onclick = () => exSheet(b.dataset.how)));
  let tSave;
  $$('.sets input', el).forEach((inp) => inp.addEventListener('input', () => {
    const box = inp.closest('[data-k]'), k = box.dataset.k, exId = inp.closest('[data-item]').dataset.item;
    const l = pending || curLog();
    const a = (l.ex[k] = l.ex[k] || []);
    const i = +inp.dataset.i;
    for (let j = 0; j <= i; j++) a[j] = a[j] || {};
    a[i][inp.dataset.f] = inp.value;
    box.querySelector('[data-next]').innerHTML = nextTxt(itemOf(exId), k, a);
    clearTimeout(tSave);
    pending = l;
    tSave = setTimeout(() => { save(l); pending = null; }, 500);
  }));
  $$('.done', el).forEach((b) => (b.onclick = () => {
    clearTimeout(tSave);
    const box = b.closest('[data-k]'), k = box.dataset.k, exId = b.closest('[data-item]').dataset.item;
    const l = pending || curLog(); pending = null;
    const a = (l.ex[k] = l.ex[k] || []);
    const i = +b.dataset.i;
    for (let j = 0; j <= i; j++) a[j] = a[j] || {};
    const s = a[i];
    if (!s.ok) {
      $$(`input[data-i="${i}"]`, box).forEach((inp) => {
        if (!inp.value && inp.placeholder && inp.dataset.f !== 'rir' && inp.placeholder !== '—') { inp.value = inp.placeholder.replace(',', '.'); s[inp.dataset.f] = inp.value; }
      });
    }
    s.ok = !s.ok;
    b.classList.toggle('on', s.ok);
    box.querySelector('[data-next]').innerHTML = nextTxt(itemOf(exId), k, a);
    save(l);
    if (s.ok) startTimer(ex(exId).rest || 120);
  }));
  $$('[data-add]', el).forEach((b) => (b.onclick = () => {
    clearTimeout(tSave);
    const box = b.closest('[data-k]'), k = box.dataset.k;
    const l = pending || curLog(); pending = null;
    const a = (l.ex[k] = l.ex[k] || []);
    const item = itemOf(b.closest('[data-item]').dataset.item);
    while (a.length < setsFor(item, cur)) a.push({});
    a.push({});
    save(l);
    vToday(el, {});
  }));
}
let pending = null;

function vChange(el, p) {
  const main = p.blocks.filter((b) => !b.fin);
  el.innerHTML = `<div class="hero"><h1>Тренировка на ${fmtD(cur)}</h1><p>Записи подходов сохранятся.</p></div><div class="band"><div class="card">
    <div class="row">${main.map((b) => `<button data-force="${esc(b.id)}">${esc(b.name)}</button>`).join('')}<button data-auto>По расписанию</button></div></div></div>`;
  $$('[data-force]', el).forEach((b) => (b.onclick = () => { const l = curLog(); l.block = b.dataset.force; save(l); vToday(el, {}); }));
  $('[data-auto]', el).onclick = () => { const l = getCopy('w-' + cur, {}); delete l.block; save(l); vToday(el, {}); };
}
export const _go = go;
