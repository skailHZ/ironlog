import { get, getCopy, put } from '../store.js';
import { daysSinceFile, downloadJson } from '../backup.js';
import { $, $$, esc, startTimer, hint, toast } from '../ui.js';
import { today, addD, fmtD, num, f1, blocksFor, activeProgram, isDeload, setsFor, ex, sides, keyOf, SIDE_N, lastSets, target, nextAfter, cleanPrograms, bestBefore, e1rm } from '../calc.js';
import { go } from '../main.js';
import { exSheet } from './exsheet.js';

let cur = today();
export function vToday(el, opts) {
  if (opts.date) cur = opts.date;
  cleanPrograms();
  const p = activeProgram();
  const blocks = blocksFor(cur);
  const log = get('w-' + cur, {});
  const head = `<div class="row sb"><button data-d="-1" aria-label="Предыдущий день">‹</button><span>${cur === today() ? 'Сегодня, ' : ''}${fmtD(cur)}</span><button data-d="1" aria-label="Следующий день">›</button></div>`;
  if (!blocks) {
    const main = p.blocks.filter((b) => !b.fin);
    const nx = [...Array(14)].map((_, i) => addD(cur, i + 1)).find((d) => blocksFor(d));
    el.innerHTML = `<div class="hero">${head}<h1 style="margin-top:12px">День отдыха</h1>
      <p>${nx ? `Следующая: ${fmtD(nx)} — ${esc(blocksFor(nx)[0].name)}` : 'Выбери дни во вкладке «Программа»'}</p></div>
      <div class="band"><div class="card"><h3>Всё равно тренируешься?</h3>
      <div class="row">${main.map((b) => `<button data-force="${esc(b.id)}">${esc(b.name)}</button>`).join('')}</div></div></div>`;
    bind(el);
    return;
  }
  const dl = isDeload(cur);
  const [main] = blocks;
  let h = `<div class="hero">${head}<span class="tag">${esc(p.name)}${dl ? ' · разгрузочная неделя' : ''}</span><h1>${esc(main.name)}${hint('<p>После ✓ запускается таймер отдыха.</p><p>RIR — сколько повторов ещё мог бы сделать. Первый раз подбери вес, с которым делаешь верх диапазона с запасом 2.</p>')}</h1>
    ${blocks.length > 1 ? `<p>В конце — ${blocks.slice(1).map((b) => esc(b.name).toLowerCase()).join(', ')}.</p>` : ''}</div><div class="band">`;
  if (dl) h += `<div class="banner"><b>Разгрузка (последняя неделя цикла):</b> подходов на ~40% меньше, вес прежний, 3+ повтора в запасе. Это нужно сухожилиям и суставам.</div>`;
  // Какое упражнение раскрыто: выбор пользователя, иначе первое незаконченное
  const all = blocks.flatMap((b) => b.items);
  const firstTodo = all.find((it) => !progressOf(it, log).full);
  let no = 0;
  blocks.forEach((b, bi) => {
    if (bi) h += `<h2 style="margin:22px 0 4px">${esc(b.name)}</h2>`;
    for (const item of b.items) {
      const st = openSt[cur + '|' + item.ex];
      h += card(item, log, ++no, st != null ? st : item === firstTodo);
    }
  });
  h += `<div class="row" style="margin-top:8px"><button class="sm" data-all="1">Развернуть все</button><button class="sm" data-all="0">Свернуть все</button></div>`;
  if (log.block || Object.keys(log.ex || {}).length) h += `<div class="row" style="margin-top:8px"><button data-change>Сменить тренировку дня</button></div>`;
  { const fd = daysSinceFile(); if (fd == null || fd >= 7) h += `<p class="small muted" style="text-align:center">${fd == null ? 'Файл резервной копии ещё не скачивался' : `Резервный файл скачан ${fd} дн. назад`} · <button class="sm" id="bkp">Скачать</button></p>`; }
  h += `</div>`;
  el.innerHTML = h;
  bind(el);
}

// Сколько подходов отмечено ✓ из положенных (по всем рукам)
const openSt = {};
function progressOf(item, log) {
  const n = setsFor(item, cur);
  let done = 0, total = 0;
  for (const side of sides(item.ex)) {
    const a = (log.ex || {})[keyOf(item.ex, side)] || [];
    total += Math.max(n, a.length);
    done += a.filter((x) => x && x.ok).length;
  }
  return { done, total, full: total > 0 && done >= total };
}
function headTxt(item, log) {
  const e = ex(item.ex), pr = progressOf(item, log);
  const range = item.mode === 'pct' ? '' : `${item.lo}–${item.hi}${e.unit === 'sec' ? ' с' : ''}`;
  const t = target(item, keyOf(item.ex, sides(item.ex)[0]), cur);
  const goal = t.w != null || t.r ? ` · цель ${t.w ? f1(t.w) + '×' : ''}${t.r || ''}` : '';
  return { pr, sub: pr.full ? `Готово · ${pr.done} подх.` : `${setsFor(item, cur)} × ${range || t.r || ''}${goal} · сделано ${pr.done}/${pr.total}` };
}
function card(item, log, no, open) {
  const e = ex(item.ex);
  const n = setsFor(item, cur);
  const ru = e.unit === 'sec' ? 'сек' : 'повт';
  const range = item.mode === 'pct' ? '' : `${item.lo}–${item.hi}${e.unit === 'sec' ? ' с' : ''}`;
  const { pr, sub } = headTxt(item, log);
  let h = `<div class="card ex${open ? ' open' : ''}${pr.full ? ' full' : ''}" data-item="${esc(item.ex)}">
    <div class="exhw"><button class="exh" data-tog aria-expanded="${open}"><span class="num">${pr.full ? '✓' : no}</span><span><b>${esc(e.n)}</b><small data-sub>${esc(sub)}</small></span><span class="chev">▾</span></button><button class="how" data-how="${esc(item.ex)}" aria-label="Как делать: ${esc(e.n)}" title="Как делать">?</button></div>
    <div class="prog"><i style="width:${pr.total ? Math.round((pr.done / pr.total) * 100) : 0}%"></i></div>
    <div class="exb">${item.alt ? `<p class="small muted" style="margin:8px 0 0">⇄ Через неделю: ${esc(ex(item.alt).n)}</p>` : ''}`;
  for (const side of sides(item.ex)) {
    const k = keyOf(item.ex, side);
    const t = target(item, k, cur);
    const prev = lastSets(k, cur);
    const mine = ((log.ex || {})[k] || []);
    h += `<div data-k="${esc(k)}">${side ? `<div class="side">${SIDE_N[side]} рука</div>` : ''}
      <div class="chips"><span class="chip">${n} × ${item.mode === 'pct' ? (t.r || '') : range}</span>${item.ss ? `<span class="chip r">суперсет с «${esc(ex(item.ss).n)}»${item.ssLead ? ': сразу к нему, без отдыха' : ', потом отдых'}</span>` : `<span class="chip">отдых ${Math.round(e.rest / 60 * 2) / 2} мин</span>`}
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
  return h + '</div></div>';
}

function nextTxt(item, k, sets) {
  const n = nextAfter(item, k, sets, cur);
  if (!n || (!n.w && !n.r)) return 'Заполни подходы — здесь появится расчёт на следующую тренировку.';
  const e = ex(item.ex);
  return `Следующая тренировка: <b>${n.w ? f1(n.w) + ' кг' : e.unit === 'reps' ? 'свой вес' : '—'}</b> × <b>${n.r}${e.unit === 'sec' ? ' с' : ''}</b> в подходе <span class="small muted">(${esc(n.why)})</span>`;
}

// Рекорд: оценка 1ПМ (с весом, до 12 повт.) или повторы/секунды (свой вес) выше всех прошлых тренировок
function prToast(k, exId, s, all) {
  const w = num(s.w), n = num(s.r);
  if (!n) return;
  const b = bestBefore(k, cur);
  const other = all.filter((x) => x !== s && x.ok);
  if (w > 0 && n <= 12) {
    const v = e1rm(w, n);
    if (b.e && v > b.e + 0.05 && other.every((x) => e1rm(num(x.w), num(x.r)) < v)) toast(`🏆 Рекорд! ~${f1(v)} кг на 1 повтор (было ${f1(b.e)})`);
  } else if (!w && b.r && n > b.r && other.every((x) => num(x.w) || num(x.r) < n)) toast(`🏆 Рекорд! ${n} ${ex(exId).unit === 'sec' ? 'с' : 'повт.'} (было ${b.r})`);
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
  const bk = $('#bkp', el);
  if (bk) bk.onclick = () => { downloadJson(); bk.closest('p').remove(); };
  $$('[data-d]', el).forEach((b) => (b.onclick = () => { cur = addD(cur, +b.dataset.d); vToday(el, {}); }));
  $$('[data-force]', el).forEach((b) => (b.onclick = () => { const l = curLog(); l.block = b.dataset.force; save(l); vToday(el, {}); }));
  const ch = $('[data-change]', el);
  if (ch) ch.onclick = () => vChange(el, activeProgram());
  $$('[data-how]', el).forEach((b) => (b.onclick = () => exSheet(b.dataset.how)));
  $$('[data-tog]', el).forEach((b) => (b.onclick = () => {
    const c = b.closest('.ex');
    const o = !c.classList.contains('open');
    setOpen(c, o);
    if (o) c.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));
  $$('[data-all]', el).forEach((b) => (b.onclick = () => $$('.ex', el).forEach((c) => setOpen(c, b.dataset.all === '1'))));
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
    refreshHead(b.closest('.ex'), itemOf(exId), l, s.ok);
    if (s.ok) prToast(k, exId, s, a);
    const it = itemOf(exId);
    if (s.ok && it && it.ss) {
      // суперсет: после ведущего — сразу к партнёру; после второго — отдых и обратно к ведущему
      const partner = [...document.querySelectorAll('.ex')].find((x) => x.dataset.item === it.ss);
      if (it.ssLead) { if (partner) { setOpen(partner, true); setTimeout(() => partner.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300); } }
      else { startTimer(90); if (partner && !partner.classList.contains('full')) setTimeout(() => partner.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300); }
    } else if (s.ok) startTimer(ex(exId).rest || 120);
  }));
  $$('[data-add]', el).forEach((b) => (b.onclick = () => {
    clearTimeout(tSave);
    const box = b.closest('[data-k]'), k = box.dataset.k;
    const l = pending || curLog(); pending = null;
    const a = (l.ex[k] = l.ex[k] || []);
    const item = itemOf(b.closest('[data-item]').dataset.item);
    openSt[cur + '|' + item.ex] = true;
    while (a.length < setsFor(item, cur)) a.push({});
    a.push({});
    save(l);
    vToday(el, {});
  }));
}
let pending = null;
function setOpen(c, o) {
  c.classList.toggle('open', o);
  c.querySelector('[data-tog]').setAttribute('aria-expanded', o);
  openSt[cur + '|' + c.dataset.item] = o;
}
// Обновить шапку карточки после ✓; когда все подходы сделаны — свернуть и раскрыть следующее
function refreshHead(c, item, log, justDone) {
  if (!c || !item) return;
  const { pr, sub } = headTxt(item, log);
  c.querySelector('[data-sub]').textContent = sub;
  c.querySelector('.prog i').style.width = (pr.total ? Math.round((pr.done / pr.total) * 100) : 0) + '%';
  const wasFull = c.classList.contains('full');
  c.classList.toggle('full', pr.full);
  const numEl = c.querySelector('.num');
  if (pr.full) numEl.textContent = '✓';
  else if (wasFull) numEl.textContent = [...document.querySelectorAll('.ex')].indexOf(c) + 1;
  if (pr.full && justDone && !wasFull) {
    // даём увидеть отметку, потом переходим к следующему упражнению
    setTimeout(() => {
      setOpen(c, false);
      const next = [...document.querySelectorAll('.ex')].find((x) => !x.classList.contains('full'));
      if (next) { setOpen(next, true); next.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    }, 700);
  }
}

function vChange(el, p) {
  const main = p.blocks.filter((b) => !b.fin);
  el.innerHTML = `<div class="hero"><h1>Тренировка на ${fmtD(cur)}</h1><p>Записи подходов сохранятся.</p></div><div class="band"><div class="card">
    <div class="row">${main.map((b) => `<button data-force="${esc(b.id)}">${esc(b.name)}</button>`).join('')}<button data-auto>По расписанию</button></div></div></div>`;
  $$('[data-force]', el).forEach((b) => (b.onclick = () => { const l = curLog(); l.block = b.dataset.force; save(l); vToday(el, {}); }));
  $('[data-auto]', el).onclick = () => { const l = getCopy('w-' + cur, {}); delete l.block; save(l); vToday(el, {}); };
}
export const _go = go;
