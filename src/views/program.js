import { get, getCopy, put } from '../store.js';
import { $, $$, esc, uid, openModal, closeModal, toast, hint as tip } from '../ui.js';
import { today, addD, fmtD, DOW, settings, programs, activeProgram, blocksFor, plannedBlock, isDeload, exAll, ex, num, cleanPrograms } from '../calc.js';
import { TEMPLATES, STYLES, ARMS, SCIENCE, CATS, MUSCLES } from '../lib.js';
import { exSheet } from './exsheet.js';

const saveProgs = (list) => put('programs', { list });
function mutate(fn) {
  const list = getCopy('programs', { list: [] }).list || [];
  const p = list.find((x) => x.id === activeProgram().id);
  fn(p, list);
  saveProgs(list);
}

export function vProgram(el) {
  cleanPrograms();
  const p = activeProgram();
  if (!p) return vNew(el, true);
  const s = settings();
  const main = p.blocks.filter((b) => !b.fin);
  const days14 = [...Array(14)].map((_, i) => addD(today(), i));
  const startIdx = (p.off || 0) % Math.max(main.length, 1);
  const all = programs();
  el.innerHTML = `<div class="hero"><label class="small" style="color:var(--mute)">Активная программа
      <div class="row" style="margin-top:4px;flex-wrap:nowrap"><select id="progSel" aria-label="Активная программа" style="flex:1;min-width:0">${all.map((x) => `<option value="${esc(x.id)}"${x.id === p.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select><button class="pri" id="progNew" type="button" style="flex:none">+ новая</button></div></label>
    <h1 style="margin-top:12px">${esc(p.name)}</h1>
    <p>${ARMS[s.arm]} · стиль: ${STYLES[s.style]}. ${p.sched === 'rotate' ? 'Тренировки идут по кругу по выбранным дням.' : 'Каждому дню недели — своя тренировка.'}</p></div>
  <div class="band">
    ${needUpd(p) ? `<div class="card" style="border-color:var(--red)"><h3>Обновление программы</h3><p class="small muted" style="margin:6px 0 10px">«Крюк»: тяга блока одной рукой, жим ногами ⇄ присед через неделю, большой палец. «Верх»: большой палец 3×10–20, икры. «Бочина»: наружная ротация плеча. Если ещё нет — брусья и подтягивания переезжают в «Верх», трицепс из-за головы в «Бочину». Бицепс EZ стоя ⇄ сидя, пресс в висе ⇄ на скамье (если ещё нет). Записи тренировок не меняются.</p><button class="pri" id="progUpd">Добавить в мою программу</button></div>` : ''}
    <div class="card"><h3>Дни тренировок</h3>
      <div class="days" style="margin-top:10px">${[1, 2, 3, 4, 5, 6, 0].map((d) => `<button data-day="${d}" class="${p.days.includes(d) ? 'on' : ''}" aria-pressed="${p.days.includes(d)}">${DOW[d]}</button>`).join('')}</div>
      <div class="grid2" style="margin-top:10px">
        <label>Порядок<select id="sched"><option value="rotate"${p.sched === 'rotate' ? ' selected' : ''}>По кругу</option><option value="fixed"${p.sched === 'fixed' ? ' selected' : ''}>По дням недели</option></select></label>
        <label>Разгрузка<select id="deload">${[[0, 'нет'], [4, 'каждая 4-я неделя'], [5, 'каждая 5-я неделя'], [6, 'каждая 6-я неделя']].map(([v, n]) => `<option value="${v}"${+p.deload === v ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
      </div>
      ${p.sched === 'fixed' ? `<div class="grid2" style="margin-top:8px">${p.days.slice().sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => `<label>${DOW[d]}<select data-fix="${d}"><option value="">—</option>${main.map((b) => `<option value="${esc(b.id)}"${p.fixed[d] === b.id ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label>`).join('')}</div>` : ''}
      <p class="small muted">${hint(p)}</p>
    </div>
    ${p.sched === 'rotate' ? `<div class="card"><h3>Старт программы${tip('<p>С какого дня и с какой тренировки начать. Дальше — по кругу. Разгрузочная неделя считается от даты старта.</p>')}</h3>
      <div class="grid2" style="margin-top:8px"><label>Начать с<input type="date" id="stDate" value="${esc(p.start)}"></label>
        <label>Первая тренировка<select id="stBlock">${main.map((b, i) => `<option value="${i}"${i === startIdx ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label></div>
      <button class="pri" id="stApply" style="width:100%;margin-top:10px">Применить</button></div>` : ''}
    <div class="card"><h3>Ближайшие 2 недели${tip(`<p>Можно поменять тренировку любого дня или перенести её на день отдыха. При ротации по кругу следующая тренировка идёт за той, что стоит перед ней.</p>`)}</h3>
      <ul class="list">${days14.map((d) => { const b = blocksFor(d); const ov = (p.over || {})[d] !== undefined || !!(get('w-' + d) || {}).block;
        return `<li><div><b>${d === today() ? 'Сегодня' : fmtD(d)}</b>${isDeload(d) && b ? ' <span class="tag">разгрузка</span>' : ''}${ov ? ' <span class="small muted">· изменено</span>' : ''}</div>
        <select data-over="${d}" aria-label="Тренировка на ${fmtD(d)}" style="width:auto;max-width:55%"><option value="rest"${!b ? ' selected' : ''}>Отдых</option>${main.map((x) => `<option value="${esc(x.id)}"${b && b[0].id === x.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></li>`; }).join('')}</ul>
      ${Object.keys(p.over || {}).some((d) => d >= today()) ? '<div class="row" style="margin-top:8px"><button class="sm" id="overReset">Вернуть всё по расписанию</button></div>' : ''}</div>
    ${p.blocks.map((b, bi) => blockCard(b, bi)).join('')}
    <div class="row"><button id="addBlock">+ тренировка (блок)</button></div>
    <div class="card"><h3>Все программы</h3><ul class="list">${programs().map((x) => `<li><div><b>${esc(x.name)}</b>${x.id === p.id ? ' <span class="tag">активна</span>' : ''}</div>
      ${x.id !== p.id ? `<button class="sm" data-act="${esc(x.id)}">Включить</button>` : ''}<button class="sm" data-dup="${esc(x.id)}">Копия</button>${programs().length > 1 ? `<button class="x" data-delp="${esc(x.id)}" aria-label="Удалить программу">✕</button>` : ''}</li>`).join('')}</ul>
      <div class="row" style="margin-top:8px"><button class="pri" id="newProg">Новая программа из шаблона</button><button id="myEx">Мои упражнения</button></div></div>
    <div class="card"><details><summary>Почему программа устроена так</summary><ol class="steps">${SCIENCE.map(([t, d, r]) => `<li><b>${t}.</b> ${d}<div class="ref">${r}</div></li>`).join('')}</ol>
      <p class="small muted">Прямых исследований программ именно армрестлинга почти нет: принципы — из общей силовой науки, подбор упражнений под позиции — тренерская практика.</p></details></div>
  </div>`;
  bind(el, p);
}

function hint(p) {
  const n = p.days.length;
  if (!n) return 'Выбери хотя бы один день.';
  const cons = p.days.some((d) => p.days.includes((d + 1) % 7));
  return `${n} трен./нед. ${n < 3 ? 'Каждая тренировка будет реже раза в неделю — лучше 3–4 дня.' : n > 4 ? 'Много для предплечий: следи за локтями, держи запас повторов.' : 'Оптимально.'}${cons ? ' Есть дни подряд — кисти и локтю нужен отдых, держи RIR 2–3.' : ''}`;
}

// Программа из шаблона «Армрестлинг + база, 3 дня», созданная до добавления бицепса и чередования пресса
function needUpd(p) {
  if (!/^Армрестлинг \+ база · 3 дня/.test(p.name)) return false;
  const items = p.blocks.flatMap((b) => b.items);
  if (!p.upd2 && (!items.some((i) => i.ex === 'curlInc' || i.alt === 'curlInc' || i.ex === 'curlStand') || items.some((i) => i.ex === 'legRaise' && !i.alt))) return true;
  if (!p.upd3 && items.some((i) => i.ex === 'curlInc' || i.alt === 'curlInc')) return true;
  return !p.upd4 || !p.upd5;
}
function applyUpd(x) {
  const items = x.blocks.flatMap((b) => b.items);
  const lr = items.find((i) => i.ex === 'legRaise' && !i.alt);
  if (lr && !x.upd2) lr.alt = 'declSit';
  if (!x.upd2 && !items.some((i) => ['curlInc', 'curlStand', 'curlEzSeat'].includes(i.ex) || ['curlInc', 'curlStand', 'curlEzSeat'].includes(i.alt))) {
    const B = x.blocks.find((b) => b.items.some((i) => i.ex === 'boch')) || x.blocks[1];
    if (B) {
      const cur = { ex: 'curlInc', sets: 3, lo: 8, hi: 12, mode: 'rir', rir: 2, alt: 'curlStand' };
      const at = B.items.findIndex((i) => i.ex === 'backExt');
      if (at >= 0) B.items.splice(at, 0, cur); else B.items.push(cur);
    }
  }
  x.upd2 = true;
  // Бицепс: EZ стоя ⇄ EZ сидя вместо наклонной с гантелями
  for (const b of x.blocks) for (const i of b.items) {
    if (i.ex === 'curlInc' && i.alt === 'curlStand') { i.ex = 'curlStand'; i.alt = 'curlEzSeat'; }
    else if (i.ex === 'curlInc') i.ex = 'curlEzSeat';
    else if (i.alt === 'curlInc') i.alt = 'curlEzSeat';
  }
  x.upd3 = true;
  // Брусья и подтягивания — из «Бочины» в «Верх» (после армрестлинг-части), вместо жима на наклонной; трицепс в «Бочину»; тяга блока в «Крюк»
  if (!x.upd4) {
    const [A, B, C] = [x.blocks.find((b) => b.id === 'A'), x.blocks.find((b) => b.id === 'B'), x.blocks.find((b) => b.id === 'C')];
    if (A && B) {
      const mv = B.items.filter((i) => i.ex === 'dips' || i.ex === 'pullup');
      if (mv.length) {
        B.items = B.items.filter((i) => !mv.includes(i));
        A.items = A.items.filter((i) => i.ex !== 'incline' && !(i.ex === 'dips' || i.ex === 'pullup'));
        const arm = ['otv', 'pron', 'luch', 'bp'];
        let at = 0; A.items.forEach((i, n) => { if (arm.includes(i.ex)) at = n + 1; });
        A.items.splice(at, 0, ...mv);
      }
    }
    if (B && !B.items.some((i) => i.ex === 'triOH')) { const at = B.items.findIndex((i) => i.ex === 'backExt'); const t = { ex: 'triOH', sets: 3, lo: 10, hi: 15, mode: 'rir', rir: 2 }; if (at >= 0) B.items.splice(at, 0, t); else B.items.push(t); }
    if (C && !C.items.some((i) => i.ex === 'cableRow')) { let at = 0; C.items.forEach((i, n) => { if (['hook', 'supin', 'cupCurl', 'hammer'].includes(i.ex)) at = n + 1; }); C.items.splice(at, 0, { ex: 'cableRow', sets: 3, lo: 8, hi: 12, mode: 'rir', rir: 2 }); }
  }
  x.upd4 = true;
  // Ноги (жим ⇄ присед) и тяга одной рукой в «Крюк», большой палец 2 раза в неделю, икры в «Верх», наружная ротация в «Бочину»
  if (!x.upd5) {
    const [A, B, C] = [x.blocks.find((b) => b.id === 'A'), x.blocks.find((b) => b.id === 'B'), x.blocks.find((b) => b.id === 'C')];
    const has = (b, id) => b.items.some((i) => i.ex === id || i.alt === id);
    const mk = (ex, sets, lo, hi, o = {}) => ({ ex, sets, lo, hi, mode: 'rir', rir: 2, ...o });
    if (A) {
      const t = A.items.find((i) => i.ex === 'thumb');
      if (t) Object.assign(t, { sets: 3, lo: 10, hi: 20 });
      else { const at = A.items.findIndex((i) => i.ex === 'fingG'); A.items.splice(at >= 0 ? at + 1 : A.items.length, 0, mk('thumb', 3, 10, 20)); }
      if (!has(A, 'calf')) A.items.push(mk('calf', 3, 10, 15));
    }
    if (B && !has(B, 'erot')) { const at = B.items.findIndex((i) => i.ex === 'irot'); B.items.splice(at >= 0 ? at + 1 : B.items.length, 0, mk('erot', 2, 12, 15)); }
    if (C) {
      const r = C.items.find((i) => i.ex === 'cableRow');
      if (r) r.ex = 'cableRow1';
      else if (!has(C, 'cableRow1')) { let at = 0; C.items.forEach((i, n) => { if (['hook', 'supin'].includes(i.ex)) at = n + 1; }); C.items.splice(at, 0, mk('cableRow1', 3, 8, 12)); }
      if (!has(C, 'legpress') && !has(C, 'squat')) { const at = C.items.findIndex((i) => i.ex === 'cableRow1'); C.items.splice(at + 1, 0, mk('legpress', 3, 8, 12, { alt: 'squat' })); }
      if (!has(C, 'thumb')) { const at = C.items.findIndex((i) => i.ex === 'fext'); C.items.splice(at >= 0 ? at + 1 : C.items.length, 0, mk('thumb', 3, 10, 20)); }
    }
  }
  x.upd5 = true;
}

function blockCard(b, bi) {
  return `<div class="card" data-b="${bi}"><div class="row" style="flex-wrap:nowrap"><input data-bname value="${esc(b.name)}" aria-label="Название тренировки"><button class="x" data-delb aria-label="Удалить блок">✕</button></div>
    <label class="check"><input type="checkbox" data-fin ${b.fin ? 'checked' : ''}><span>Финиш — добавлять в конец каждой тренировки<span class="small muted" style="display:block">Например, предплечья и пальцы. Такой блок не участвует в очереди.</span></span></label>
    ${b.items.map((it, ii) => `<div class="item" data-i="${ii}"><button class="sm" data-info style="text-align:left;border:0;padding:0;background:none"><b>${esc(ex(it.ex).n)}</b>${it.alt ? `<span class="small muted" style="display:block">⇄ через неделю: ${esc(ex(it.alt).n)}</span>` : ''}</button>
      <div class="row" style="gap:4px"><button class="x" data-mv="-1" aria-label="Выше">↑</button><button class="x" data-mv="1" aria-label="Ниже">↓</button><button class="x" data-alt aria-label="Чередовать через неделю" title="Чередовать через неделю"${it.alt ? ' style="color:var(--red)"' : ''}>⇄</button><button class="x" data-deli aria-label="Убрать">✕</button></div>
      <div class="nums"><label>подходы<input inputmode="numeric" data-f="sets" value="${it.sets}"></label>
        <label>повт. от<input inputmode="numeric" data-f="lo" value="${it.lo}" ${it.mode === 'pct' ? 'disabled' : ''}></label>
        <label>до<input inputmode="numeric" data-f="hi" value="${it.hi}" ${it.mode === 'pct' ? 'disabled' : ''}></label>
        <label>расчёт<select data-f="mode"><option value="rir"${it.mode !== 'pct' ? ' selected' : ''}>RIR</option><option value="pct"${it.mode === 'pct' ? ' selected' : ''}>% 1ПМ</option></select></label></div></div>`).join('')}
    <div class="row" style="margin-top:10px"><button class="sm" data-addex>+ упражнение</button></div></div>`;
}

function bind(el, p) {
  $$('[data-day]', el).forEach((b) => (b.onclick = () => mutate((x) => { const d = +b.dataset.day; x.days = x.days.includes(d) ? x.days.filter((y) => y !== d) : [...x.days, d]; }) || vProgram(el)));
  $('#sched', el).onchange = (e) => { mutate((x) => { x.sched = e.target.value; }); vProgram(el); };
  $('#deload', el).onchange = (e) => { mutate((x) => { x.deload = +e.target.value; }); vProgram(el); };
  $$('[data-fix]', el).forEach((s) => (s.onchange = () => { mutate((x) => { x.fixed = { ...x.fixed, [s.dataset.fix]: s.value }; }); vProgram(el); }));
  const sa = $('#stApply', el);
  if (sa) sa.onclick = () => {
    const d = $('#stDate', el).value;
    if (!d) return toast('Укажи дату');
    // замены после новой даты старта больше не нужны — расписание строится заново
    mutate((x) => { x.start = d; x.off = +$('#stBlock', el).value; x.over = Object.fromEntries(Object.entries(x.over || {}).filter(([k]) => k < d)); });
    toast('Старт: ' + fmtD(d));
    vProgram(el);
  };
  $$('[data-over]', el).forEach((sel) => (sel.onchange = () => {
    const d = sel.dataset.over, v = sel.value;
    // если на день уже есть запись тренировки с выбранным блоком — снимаем её выбор (подходы остаются)
    const log = get('w-' + d);
    if (log && log.block) { const l = getCopy('w-' + d, {}); delete l.block; put('w-' + d, l); }
    mutate((x) => {
      const over = { ...(x.over || {}) };
      delete over[d];
      const natural = plannedBlock({ ...x, over }, d);
      if ((natural ? natural.id : 'rest') !== v) over[d] = v;
      x.over = over;
    });
    vProgram(el);
  }));
  const orr = $('#overReset', el);
  if (orr) orr.onclick = () => { mutate((x) => { x.over = Object.fromEntries(Object.entries(x.over || {}).filter(([k]) => k < today())); }); vProgram(el); };
  $('#addBlock', el).onclick = () => { mutate((x) => { const ids = x.blocks.map((b) => b.id); let c = 65; while (ids.includes(String.fromCharCode(c))) c++; x.blocks.push({ id: String.fromCharCode(c), name: 'Тренировка ' + String.fromCharCode(c), items: [] }); }); vProgram(el); };
  $$('[data-b]', el).forEach((card) => {
    const bi = +card.dataset.b;
    $('[data-bname]', card).onchange = (e) => mutate((x) => { x.blocks[bi].name = e.target.value.trim() || x.blocks[bi].name; });
    $('[data-fin]', card).onchange = (e) => { mutate((x) => { x.blocks[bi].fin = e.target.checked; }); vProgram(el); };
    $('[data-delb]', card).onclick = () => { if (window.confirm('Удалить тренировку «' + p.blocks[bi].name + '»?')) { mutate((x) => { x.blocks.splice(bi, 1); }); vProgram(el); } };
    $('[data-addex]', card).onclick = () => pickEx((id) => { mutate((x) => { const e = ex(id); x.blocks[bi].items.push({ ex: id, sets: 3, lo: e.unit === 'sec' ? 6 : 8, hi: e.unit === 'sec' ? 10 : 12, mode: 'rir', rir: 2 }); }); vProgram(el); });
    $$('.item', card).forEach((row) => {
      const ii = +row.dataset.i;
      $('[data-info]', row).onclick = () => exSheet(p.blocks[bi].items[ii].ex);
      $('[data-alt]', row).onclick = () => {
        const cur = p.blocks[bi].items[ii];
        if (cur.alt) { if (window.confirm('Убрать чередование с «' + ex(cur.alt).n + '»?')) { mutate((x) => { delete x.blocks[bi].items[ii].alt; }); vProgram(el); } return; }
        pickEx((id) => { if (id === cur.ex) return; mutate((x) => { x.blocks[bi].items[ii].alt = id; }); toast('Чередуется через неделю'); vProgram(el); });
      };
      $('[data-deli]', row).onclick = () => { mutate((x) => { x.blocks[bi].items.splice(ii, 1); }); vProgram(el); };
      $$('[data-mv]', row).forEach((m) => (m.onclick = () => { mutate((x) => { const a = x.blocks[bi].items; const j = ii + +m.dataset.mv; if (j < 0 || j >= a.length) return; [a[ii], a[j]] = [a[j], a[ii]]; }); vProgram(el); }));
      $$('[data-f]', row).forEach((inp) => (inp.onchange = () => {
        mutate((x) => { const it = x.blocks[bi].items[ii]; it[inp.dataset.f] = inp.dataset.f === 'mode' ? inp.value : Math.max(1, Math.round(num(inp.value)) || 1); if (it.lo > it.hi) it.hi = it.lo; });
        if (inp.dataset.f === 'mode') vProgram(el);
      }));
    });
  });
  const pu = $('#progUpd', el);
  if (pu) pu.onclick = () => { mutate(applyUpd); toast('Программа обновлена'); vProgram(el); };
  $('#progSel', el).onchange = (e) => { put('settings', { ...getCopy('settings', {}), active: e.target.value }); toast('Программа включена'); vProgram(el); };
  $('#progNew', el).onclick = () => $('#newProg', el).click();
  $$('[data-act]', el).forEach((b) => (b.onclick = () => { put('settings', { ...getCopy('settings', {}), active: b.dataset.act }); vProgram(el); }));
  $$('[data-dup]', el).forEach((b) => (b.onclick = () => { const list = getCopy('programs', { list: [] }).list; const src = list.find((x) => x.id === b.dataset.dup); list.push({ ...structuredClone(src), id: uid(), name: src.name + ' (копия)' }); saveProgs(list); vProgram(el); }));
  $$('[data-delp]', el).forEach((b) => (b.onclick = () => {
    const list = getCopy('programs', { list: [] }).list;
    const x = list.find((y) => y.id === b.dataset.delp);
    if (!window.confirm(`Удалить программу «${x.name}»? Записи тренировок останутся.`)) return;
    saveProgs(list.filter((y) => y.id !== x.id));
    vProgram(el);
  }));
  $('#newProg', el).onclick = () => vNew(el, false);
  $('#myEx', el).onclick = () => myExercises();
}

// Создание программы из шаблона
function vNew(el, first) {
  const s = settings();
  el.innerHTML = `<div class="hero"><h1>${first ? 'Соберём программу' : 'Новая программа'}</h1><p>Выбери шаблон, руку и стиль — всё можно поменять потом: упражнения, подходы, дни.</p></div>
  <div class="band"><div class="card"><div class="grid2">
    <label>Рука<select id="arm">${Object.entries(ARMS).map(([k, v]) => `<option value="${k}"${s.arm === k ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
    <label>Стиль борьбы${tip(`<p>Стиль добавляет подходы в нужные блоки: крюк — бицепс и супинация, верх — пронатор, луч и отведение, бочина — бочина и брусья. «Обе руки» — подходы пишутся отдельно для правой и левой.</p>`)}<select id="style">${Object.entries(STYLES).map(([k, v]) => `<option value="${k}"${s.style === k ? ' selected' : ''}>${v}</option>`).join('')}</select></label></div>
    </div>
    ${TEMPLATES.map((t) => `<div class="card"><h3>${t.n}</h3><p class="small muted" style="margin:6px 0 10px">${t.d}</p><button class="pri" data-t="${t.id}">Выбрать</button></div>`).join('')}
    ${first ? '' : '<button id="cancel">Отмена</button>'}</div>`;
  $$('[data-t]', el).forEach((b) => (b.onclick = () => {
    const arm = $('#arm', el).value, style = $('#style', el).value;
    const t = TEMPLATES.find((x) => x.id === b.dataset.t);
    const p = { ...t.make(style), id: uid(), start: today() };
    const list = getCopy('programs', { list: [] }).list || [];
    list.push(p);
    saveProgs(list);
    put('settings', { ...getCopy('settings', {}), arm, style, active: p.id });
    toast('Программа создана');
    vProgram(el);
  }));
  const c = $('#cancel', el);
  if (c) c.onclick = () => vProgram(el);
}

// Выбор упражнения из библиотеки
export function pickEx(cb, title = 'Добавить упражнение', btn = 'Добавить') {
  const all = exAll();
  const draw = (q = '', cat = '') => {
    const items = Object.entries(all).filter(([, e]) => (!cat || e.cat === cat) && e.n.toLowerCase().includes(q.toLowerCase()));
    $('#pl').innerHTML = items.map(([id, e]) => `<li><div><b>${esc(e.n)}</b><div class="small muted">${esc(CATS[e.cat] || '')}${e.own ? ' · моё' : ''}</div></div><button class="sm" data-info="${esc(id)}">?</button><button class="sm pri" data-pick="${esc(id)}">${esc(btn)}</button></li>`).join('') || '<li class="muted">Ничего не найдено.</li>';
    $$('[data-pick]').forEach((b) => (b.onclick = () => { closeModal(); cb(b.dataset.pick); }));
    $$('#pl [data-info]').forEach((b) => (b.onclick = () => exSheet(b.dataset.info)));
  };
  openModal(`<h2>${esc(title)}</h2><div class="grid2" style="margin-top:10px"><input id="pq" placeholder="поиск" aria-label="Поиск"><select id="pc" aria-label="Категория"><option value="">Все</option>${Object.entries(CATS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div>
    <ul class="list" id="pl"></ul><button id="pnew" style="margin-top:10px">+ Своё упражнение</button>`, () => {
    draw();
    $('#pq').oninput = () => draw($('#pq').value, $('#pc').value);
    $('#pc').onchange = () => draw($('#pq').value, $('#pc').value);
    $('#pnew').onclick = () => exForm(null, (id) => cb(id));
  });
}

// Свои упражнения: список и форма
function myExercises() {
  const own = Object.entries(exAll()).filter(([, e]) => e.own);
  openModal(`<h2>Мои упражнения</h2><ul class="list">${own.map(([id, e]) => `<li><div><b>${esc(e.n)}</b></div><button class="sm" data-ed="${esc(id)}">Изменить</button></li>`).join('') || '<li class="muted">Пока нет своих упражнений.</li>'}</ul><button class="pri" id="enew" style="margin-top:10px">+ Новое упражнение</button>`, () => {
    $('#enew').onclick = () => exForm(null, () => {});
    $$('[data-ed]').forEach((b) => (b.onclick = () => exForm(b.dataset.ed, () => {})));
  });
}
function exForm(id, cb) {
  const e = id ? ex(id) : { n: '', cat: 'other', unit: 'kg', inc: 2.5, rest: 120, side: false, prim: [], sec: [], how: [] };
  openModal(`<h2>${id ? 'Изменить упражнение' : 'Своё упражнение'}</h2><form id="ef">
    <label style="margin-top:10px">Название<input name="n" required value="${esc(e.n)}"></label>
    <div class="grid2" style="margin-top:8px"><label>Категория<select name="cat">${Object.entries(CATS).map(([k, v]) => `<option value="${k}"${e.cat === k ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
      <label>Что записывать<select name="unit"><option value="kg"${e.unit === 'kg' ? ' selected' : ''}>вес × повторы</option><option value="sec"${e.unit === 'sec' ? ' selected' : ''}>вес × секунды</option><option value="reps"${e.unit === 'reps' ? ' selected' : ''}>повторы (+доп. вес)</option></select></label>
      <label>Шаг веса, кг<input name="inc" inputmode="decimal" value="${e.inc}"></label><label>Отдых, сек<input name="rest" inputmode="numeric" value="${e.rest}"></label></div>
    <label class="row small" style="margin-top:8px"><input type="checkbox" name="side" ${e.side ? 'checked' : ''} style="width:22px;min-height:22px"> одной рукой (для «обе руки» — отдельно правая и левая)</label>
    <p class="small muted" style="margin:10px 0 4px">Основные мышцы</p><div class="chips">${Object.entries(MUSCLES).map(([k, v]) => `<label class="chip"><input type="checkbox" name="prim" value="${k}" ${e.prim.includes(k) ? 'checked' : ''} style="width:auto;min-height:0"> ${v}</label>`).join('')}</div>
    <label style="margin-top:8px">Техника — каждый шаг с новой строки<textarea name="how">${esc((e.how || []).join('\n'))}</textarea></label>
    <div class="row" style="margin-top:10px"><button class="pri" type="submit">Сохранить</button>${id ? '<button type="button" id="edel">Удалить</button>' : ''}</div></form>`, () => {
    $('#ef').onsubmit = (ev) => {
      ev.preventDefault();
      const f = new FormData(ev.target);
      const lib = getCopy('exlib', { list: [] });
      lib.list = lib.list || [];
      const rec = { id: id || 'u' + uid(), n: String(f.get('n')).trim(), cat: f.get('cat'), unit: f.get('unit'), inc: num(f.get('inc')), rest: Math.round(num(f.get('rest'))) || 120, side: !!f.get('side'), prim: f.getAll('prim'), sec: [], how: String(f.get('how')).split('\n').map((x) => x.trim()).filter(Boolean) };
      const i = lib.list.findIndex((x) => x.id === rec.id);
      if (i >= 0) lib.list[i] = rec; else lib.list.push(rec);
      put('exlib', lib);
      closeModal();
      cb(rec.id);
    };
    const d = $('#edel');
    if (d) d.onclick = () => {
      const used = programs().filter((p) => p.blocks.some((b) => b.items.some((i) => i.ex === id || i.alt === id))).map((p) => '«' + p.name + '»');
      if (used.length && !window.confirm('Упражнение есть в программах: ' + used.join(', ') + '. Удалить его из библиотеки и из этих программ? Записи прошлых тренировок останутся.')) return;
      const lib = getCopy('exlib', { list: [] }); lib.list = lib.list.filter((x) => x.id !== id); put('exlib', lib);
      const n = cleanPrograms(id);
      closeModal();
      toast(n ? 'Удалено, программы обновлены' : 'Удалено');
    };
  });
}
