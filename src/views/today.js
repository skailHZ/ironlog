import { get, getCopy, put } from '../store.js';
import { pickEx } from './program.js';
import { daysSinceFile, downloadJson } from '../backup.js';
import { $, $$, esc, startTimer, hint, toast, openModal, closeModal } from '../ui.js';
import { today, addD, fmtD, num, f1, blocksFor, activeProgram, isDeload, setsFor, ex, sides, keyOf, SIDE_N, lastSets, target, nextAfter, cleanPrograms, bestBefore, e1rm, altWeek } from '../calc.js';
import { go } from '../main.js';
import { exSheet } from './exsheet.js';

let cur = today();
export function vToday(el, opts) {
  if (opts.date) cur = opts.date;
  cleanPrograms();
  const p = activeProgram();
  const blocks = dayBlocks(cur);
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
  h += `<div class="row" style="margin-top:8px"><button class="sm" data-addx>+ Упражнение</button><button class="sm" data-all="1">Развернуть все</button><button class="sm" data-all="0">Свернуть все</button></div>`;
  if (log.block || Object.keys(log.ex || {}).length) h += `<div class="row" style="margin-top:8px"><button data-change>Сменить тренировку дня</button></div>`;
  { const fd = daysSinceFile(); if (fd == null || fd >= 7) h += `<p class="small muted" style="text-align:center">${fd == null ? 'Файл резервной копии ещё не скачивался' : `Резервный файл скачан ${fd} дн. назад`} · <button class="sm" id="bkp">Скачать</button></p>`; }
  h += `</div>`;
  el.innerHTML = h;
  bind(el);
}

// Сколько подходов отмечено ✓ из положенных (по всем рукам)
const openSt = {};
// Сколько строк подходов сегодня: ручная правка (+/−) или план, но не меньше записанных
const rowsOf = (item, k, log) => { const a = (log.ex || {})[k] || []; const m = (log.n || {})[k]; return m != null ? Math.max(m, a.length) : Math.max(setsFor(item, cur), a.length); };
function progressOf(item, log) {
  let done = 0, total = 0;
  for (const side of sides(item.ex)) {
    const k = keyOf(item.ex, side), a = (log.ex || {})[k] || [];
    total += rowsOf(item, k, log);
    done += a.filter((x) => x && x.ok).length;
  }
  return { done, total, full: total > 0 && done >= total };
}
function headTxt(item, log) {
  const e = ex(item.ex), pr = progressOf(item, log);
  const range = item.mode === 'pct' ? '' : `${item.lo}–${item.hi}${e.unit === 'sec' ? ' с' : ''}`;
  const t = target(item, keyOf(item.ex, sides(item.ex)[0]), cur);
  const goal = t.w != null || t.r ? ` · цель ${t.w ? f1(t.w) + '×' : ''}${t.r || ''}` : '';
  return { pr, sub: pr.full ? `Готово · ${pr.done} подх.` : `${rowsOf(item, keyOf(item.ex, sides(item.ex)[0]), log)} × ${range || t.r || ''}${goal} · сделано ${pr.done}/${pr.total}` };
}
function card(item, log, no, open) {
  const e = ex(item.ex);
  const n = setsFor(item, cur);
  const ru = e.unit === 'sec' ? 'сек' : 'повт';
  const range = item.mode === 'pct' ? '' : `${item.lo}–${item.hi}${e.unit === 'sec' ? ' с' : ''}`;
  const { pr, sub } = headTxt(item, log);
  let h = `<div class="card ex${open ? ' open' : ''}${pr.full ? ' full' : ''}" data-item="${esc(item.ex)}" data-no="${no}">
    <div class="exhw"><button class="exh" data-tog aria-expanded="${open}"><span class="num">${pr.full ? '✓' : no}</span><span><b>${esc(e.n)}</b><small data-sub>${esc(sub)}</small></span><span class="chev">▾</span></button><button class="how" data-how="${esc(item.ex)}" aria-label="Как делать: ${esc(e.n)}" title="Как делать">?</button></div>
    <div class="prog"><i style="width:${pr.total ? Math.round((pr.done / pr.total) * 100) : 0}%"></i></div>
    <div class="exb"><div class="row sb" style="margin-top:8px;flex-wrap:nowrap;gap:6px"><span class="small muted">${item.orig ? `сегодня вместо «${esc(ex(item.orig).n)}»` : item.extra != null ? 'добавлено на сегодня' : item.alt ? `⇄ через неделю: ${esc(ex(item.alt).n)}` : ''}</span>
      <span class="row" style="gap:4px;flex-wrap:nowrap"><button class="x" data-mv="-1" aria-label="Выше" title="Выше">↑</button><button class="x" data-mv="1" aria-label="Ниже" title="Ниже">↓</button><button class="x" data-swap aria-label="Заменить упражнение" title="Заменить">⇄</button><button class="x" data-rmx aria-label="Убрать упражнение" title="Убрать">✕</button></span></div>`;
  for (const side of sides(item.ex)) {
    const k = keyOf(item.ex, side);
    const t = target(item, k, cur);
    const prev = lastSets(k, cur);
    const mine = ((log.ex || {})[k] || []);
    h += `<div data-k="${esc(k)}">${side ? `<div class="side">${SIDE_N[side]} рука</div>` : ''}
      <div class="chips"><span class="chip">${rowsOf(item, k, log)} × ${item.mode === 'pct' ? (t.r || '') : range}</span>${item.ss ? `<span class="chip r">суперсет с «${esc(ex(item.ss).n)}»${item.ssLead ? ': сразу к нему, без отдыха' : ', потом отдых'}</span>` : `<span class="chip">отдых ${Math.round(e.rest / 60 * 2) / 2} мин</span>`}
      ${t.w != null || t.r ? `<span class="chip r">цель: ${t.w ? f1(t.w) + ' кг × ' : ''}${t.r}${e.unit === 'sec' ? ' с' : ''}</span>` : ''}</div>
      <div class="small muted">${esc(t.why || '')}${prev ? ` · прошлый раз ${fmtD(prev.date)}: ${prev.sets.filter((s) => num(s.r)).map((s) => (num(s.w) ? f1(num(s.w)) + '×' : '') + num(s.r)).join(', ')}` : ''}</div>
      <div class="sets"><span class="h">#</span><span class="h">${e.unit === 'reps' ? 'доп. вес' : 'вес, кг'}</span><span class="h">${ru}</span><span class="h">RIR</span><span></span>`;
    const rows = rowsOf(item, k, log);
    for (let i = 0; i < rows; i++) {
      const s = mine[i] || {};
      h += `<span class="muted">${i + 1}</span>
        <input inputmode="decimal" data-i="${i}" data-f="w" value="${esc(s.w ?? '')}" placeholder="${t.w ? f1(t.w) : '—'}" aria-label="Вес, подход ${i + 1}">
        <input inputmode="numeric" data-i="${i}" data-f="r" value="${esc(s.r ?? '')}" placeholder="${t.r || ''}" aria-label="Повторы, подход ${i + 1}">
        <input inputmode="numeric" data-i="${i}" data-f="rir" value="${esc(s.rir ?? '')}" placeholder="${item.mode === 'pct' ? '' : item.rir ?? 2}" aria-label="Запас повторов, подход ${i + 1}">
        <button class="done${s.ok ? ' on' : ''}" data-i="${i}" aria-label="Подход выполнен">✓</button>`;
    }
    h += `</div><div class="row" style="margin-top:6px"><button class="sm" data-add>+ подход</button><button class="sm" data-rmset${rows > 1 ? '' : ' disabled'} aria-label="Убрать последний подход">− подход</button></div><div class="next" data-next>${nextTxt(item, k, mine)}</div></div>`;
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

// Тренировка дня с правками «только сегодня»: sw — замены {план → новое}, rm — убранные, add — добавленные
function dayBlocks(d) {
  const b = blocksFor(d);
  if (!b) return null;
  const l = get('w-' + d, {});
  const sw = l.sw || {}, rm = l.rm || [];
  const out = b.map((bl) => ({ ...bl, items: bl.items.filter((i) => !rm.includes(i.ex)).map((i) => {
    const x = sw[i.ex] ? { ...i, ex: sw[i.ex], orig: i.ex, alt: undefined, swapped: false } : { ...i };
    if (x.ss && (sw[x.ss] || rm.includes(x.ss))) { if (rm.includes(x.ss)) { delete x.ss; delete x.ssLead; } else x.ss = sw[x.ss]; }
    return x;
  }) }));
  (l.add || []).forEach((x, n) => out[0].items.push({ ...x, extra: n }));
  // порядок «только сегодня»: список упражнений блока по id
  for (const bl of out) {
    const ord = (l.ord || {})[bl.id];
    if (!ord) continue;
    const pos = (i) => { const p = ord.indexOf(i.ex); return p < 0 ? 1e3 : p; };
    bl.items = bl.items.map((i, n) => [i, n]).sort((a, b) => pos(a[0]) - pos(b[0]) || a[1] - b[1]).map((x) => x[0]);
  }
  return out;
}
// Сдвиг упражнения вверх/вниз. Первый раз за день спрашивает «сегодня или насовсем», дальше помнит выбор
const ordScope = {};
function moveEx(el, no, dir) {
  const bl = dayBlocks(cur) || [];
  let idx = no - 1, b = 0;
  while (b < bl.length && idx >= bl[b].items.length) { idx -= bl[b].items.length; b++; }
  const items = bl[b] && bl[b].items;
  const j = idx + dir;
  if (!items || j < 0 || j >= items.length) return;
  const a = items[idx], c = items[j];
  const run = (scope) => {
    ordScope[cur] = scope;
    if (scope === 'day') {
      const ids = items.map((i) => i.ex);
      [ids[idx], ids[j]] = [ids[j], ids[idx]];
      const l = curLog(); l.ord = { ...(l.ord || {}), [bl[b].id]: ids }; save(l);
    } else {
      progEdit((p, odd) => {
        const pb = p.blocks.find((x) => x.id === bl[b].id);
        if (!pb) return;
        const vis = (i) => (odd && i.alt ? i.alt : i.ex);
        const ia = pb.items.findIndex((i) => vis(i) === (a.orig || a.ex)), ic = pb.items.findIndex((i) => vis(i) === (c.orig || c.ex));
        if (ia < 0 || ic < 0) return toast('Добавленное на сегодня упражнение двигается только на сегодня');
        [pb.items[ia], pb.items[ic]] = [pb.items[ic], pb.items[ia]];
      });
      const l = curLog(); if (l.ord) { delete l.ord[bl[b].id]; save(l); }
    }
    openSt[cur + '|' + a.ex] = true;
    vToday(el, {});
    setTimeout(() => { const c2 = document.querySelectorAll('.ex')[no - 1 + dir]; if (c2) c2.scrollIntoView({ block: 'center' }); }, 50);
  };
  if (ordScope[cur]) return run(ordScope[cur]);
  scopeAsk('Порядок упражнений', () => run('day'), () => run('prog'));
}
// Правка активной программы насовсем (с учётом недели чередования)
function progEdit(fn) {
  const doc = getCopy('programs', { list: [] });
  const p = doc.list.find((x) => x.id === activeProgram().id);
  if (!p) return;
  fn(p, altWeek(p, cur));
  put('programs', doc);
}
function scopeAsk(text, today_, forever) {
  openModal(`<h2>${text}</h2><p class="small muted">Записанные подходы не теряются.</p>
    <button class="pri" id="sc1" style="width:100%;margin-top:10px">Только сегодня</button><button id="sc2" style="width:100%;margin-top:8px">В программе насовсем</button>`, () => {
    $('#sc1').onclick = () => { closeModal(); today_(); };
    $('#sc2').onclick = () => { closeModal(); forever(); };
  });
}
function swapEx(el, item) {
  const orig = item.orig || item.ex;
  const re = () => vToday(el, {});
  const exName = (id) => ex(id).n;
  if (item.extra != null) {
    pickEx((nid) => { const l = curLog(); l.add[item.extra] = { ...l.add[item.extra], ex: nid }; save(l); re(); }, 'Заменить на', 'Выбрать');
    return;
  }
  pickEx((nid) => scopeAsk(`«${esc(exName(orig))}» → «${esc(exName(nid))}»`,
    () => { const l = curLog(); l.sw = { ...(l.sw || {}), [orig]: nid }; if (nid === orig) delete l.sw[orig]; save(l); re(); },
    () => {
      progEdit((p, odd) => { for (const b of p.blocks) for (const i of b.items) { if (odd && i.alt) { if (i.alt === orig) i.alt = nid; } else if (i.ex === orig) i.ex = nid; if (i.ss === orig) i.ss = nid; } });
      const l = curLog(); if (l.sw) { delete l.sw[orig]; save(l); }
      toast('Программа изменена'); re();
    }), 'Заменить на', 'Выбрать');
}
function removeEx(el, item) {
  const re = () => vToday(el, {});
  if (item.extra != null) { const l = curLog(); l.add.splice(item.extra, 1); save(l); return re(); }
  const orig = item.orig || item.ex;
  scopeAsk(`Убрать «${esc(ex(item.ex).n)}»?`,
    () => { const l = curLog(); l.rm = [...new Set([...(l.rm || []), orig])]; save(l); re(); },
    () => {
      const bid = (blocksFor(cur) || [])[0]?.id;
      progEdit((p, odd) => { for (const b of p.blocks) if (b.id === bid || b.fin) b.items = b.items.filter((i) => (odd && i.alt ? i.alt : i.ex) !== orig); });
      toast('Убрано из программы'); re();
    });
}
function addEx(el) {
  const re = () => vToday(el, {});
  pickEx((nid) => scopeAsk(`Добавить «${esc(ex(nid).n)}»`,
    () => { const l = curLog(); l.add = [...(l.add || []), { ex: nid, sets: 3, lo: 8, hi: 12, mode: 'rir', rir: 2 }]; save(l); re(); },
    () => {
      const bid = (blocksFor(cur) || [])[0]?.id;
      progEdit((p) => { const b = p.blocks.find((x) => x.id === bid); if (b) b.items.push({ ex: nid, sets: 3, lo: 8, hi: 12, mode: 'rir', rir: 2 }); });
      toast('Добавлено в программу'); re();
    }));
}

function itemOf(exId) {
  const b = dayBlocks(cur) || [];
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
  const itemAt = (b) => { const c = b.closest('.ex'); return (dayBlocks(cur) || []).flatMap((x) => x.items)[+c.dataset.no - 1]; };
  $$('[data-swap]', el).forEach((b) => (b.onclick = () => swapEx(el, itemAt(b))));
  $$('[data-mv]', el).forEach((b) => (b.onclick = () => moveEx(el, +b.closest('.ex').dataset.no, +b.dataset.mv)));
  $$('[data-rmx]', el).forEach((b) => (b.onclick = () => removeEx(el, itemAt(b))));
  const ax = $('[data-addx]', el);
  if (ax) ax.onclick = () => addEx(el);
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
    const rows = rowsOf(item, k, l);
    l.n = { ...(l.n || {}), [k]: rows + 1 };
    save(l);
    vToday(el, {});
  }));
  $$('[data-rmset]', el).forEach((b) => (b.onclick = () => {
    clearTimeout(tSave);
    const box = b.closest('[data-k]'), k = box.dataset.k;
    const l = pending || curLog(); pending = null;
    const item = itemOf(b.closest('[data-item]').dataset.item);
    const rows = rowsOf(item, k, l);
    if (rows <= 1) return;
    const a = (l.ex[k] = l.ex[k] || []);
    const last = a[rows - 1];
    if (last && (last.ok || num(last.r) || num(last.w)) && !window.confirm(`Убрать подход ${rows} вместе с записью?`)) return;
    a.length = Math.min(a.length, rows - 1);
    l.n = { ...(l.n || {}), [k]: rows - 1 };
    openSt[cur + '|' + item.ex] = true;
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
