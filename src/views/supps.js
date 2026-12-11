import { get, getCopy, put, keys } from '../store.js';
import { $, $$, esc, uid, openModal, closeModal, toast, hint, fab } from '../ui.js';
import { today, addD, fmtD, settings, blocksFor, targets, num, suppOn, suppBack, cafDay, isCafSupp, CAF_MAX } from '../calc.js';
import { SUPP0, WHEN, MEAL, SUPP_DAYS } from '../lib.js';
import { scanSheet, askAi, photoB64 } from './food.js';

let day = today();
const OFF = 'https://world.openfoodfacts.org';
const TRAIN = ['До тренировки', 'После тренировки'];

// Старые списки: протеин раньше был «каждый день» — переводим на «тренировки + отдых при нехватке белка» (один раз)
function migrate() {
  const doc = get('supps', null);
  if (!doc || doc.v >= 2) return;
  const list = (doc.list || []).map((s) => (s.id === 'wp' && !s.tr ? { ...s, tr: 3, wr: s.wr || 'Обед', w: 'После тренировки', note: SUPP0.find((x) => x.id === 'wp').note } : s));
  put('supps', { ...doc, list, v: 2 });
}
const listOf = () => get('supps', { list: SUPP0 }).list || [];
const saveList = (list) => put('supps', { ...getCopy('supps', {}), list, v: 2 });
// Удалённые остаются в данных с датой удаления — чтобы история приёма не теряла названия
const alive = () => listOf().filter((s) => !s.del);
const upd = (id, fn) => saveList(listOf().map((s) => (s.id === id ? fn({ ...s }) : s)));
const isPaused = (s) => (s.pz || []).some(([, b]) => !b);
function taken(id) {
  const ds = keys('s-').filter((k) => get(k, {})[id]).map((k) => k.slice(2)).sort();
  const from = addD(today(), -90);
  return { n: ds.filter((d) => d >= from).length, all: ds.length, last: ds.at(-1), first: ds[0] };
}

export function vSupps(el) {
  migrate();
  const all = listOf().filter((s) => !s.del || day < s.del);
  const list = all.filter((s) => suppOn(s, day));
  const off = all.filter((s) => !suppOn(s, day));
  const chk = get('s-' + day, {});
  const tr = !!blocksFor(day);
  const w = settings().w;
  const dose = (s) => (s.d === '@caf' ? `${Math.round((w * 3) / 10) * 10}–${Math.round((w * 4) / 10) * 10} мг` : s.d);
  // белок за день — для протеина в день отдыха
  const t = targets();
  const eatenP = (get('f-' + day, { items: [] }).items || []).reduce((a, i) => a + num(i.p), 0);
  const lackP = t.pr - eatenP;
  // Кофеин из напитков (энергетик, кофе) за этот день засчитывается добавке «Кофеин»
  const cafFood = cafDay(day), cafLo = Math.round((w * 3) / 10) * 10;
  const cafAuto = (s) => isCafSupp(s) && cafFood >= cafLo && !chk[s.id];
  const isOn = (s) => !!chk[s.id] || cafAuto(s);
  const show0 = (s) => (s.tr === 1 ? tr : s.tr === 2 ? !tr : s.tr === 3 ? tr || lackP >= 25 : true);
  const show = show0;
  const slot = (s) => (!tr && (TRAIN.includes(s.w) || s.wr) ? s.wr || 'Вечер' : s.w);
  const todays = list.filter(show);
  const hidden = list.filter((s) => !show(s));
  const done = todays.filter(isOn).length;
  const cafNote = (s) => {
    if (!isCafSupp(s) || !cafFood) return '';
    const tot = cafFood + (chk[s.id] ? cafLo : 0);
    return `☕ из напитков ~${cafFood}${cafAuto(s) ? ' мг — засчитано' : ` из ${cafLo} мг`}${tot > CAF_MAX ? ` · <span style="color:#e5534b">за день ~${tot} мг, больше ${CAF_MAX}</span>` : ''}`;
  };
  const row = (s) => `<li><button class="chk${isOn(s) ? ' on' : ''}" data-c="${esc(s.id)}" aria-pressed="${isOn(s)}" aria-label="Принято: ${esc(s.n)}">✓</button>
    <div data-ed="${esc(s.id)}" role="button" tabindex="0" style="flex:1;cursor:pointer"><b>${esc(s.n)}</b>${s.d ? ` <span class="muted">${esc(dose(s))}</span>` : ''}
      <div class="small muted">${[MEAL[s.m || 'any'], s.time ? '🔔 ' + s.time : '', s.tr === 3 && !tr ? `не хватает ~${Math.round(lackP)} г белка` : '', cafNote(s)].filter(Boolean).join(' · ')}</div></div><button class="x" data-ed="${esc(s.id)}" aria-label="Изменить: ${esc(s.n)}">✎</button></li>`;
  el.innerHTML = `<div class="hero"><div class="row sb"><button data-d="-1" aria-label="Предыдущий день">‹</button><span>${fmtD(day)} · ${tr ? 'тренировка' : 'отдых'}</span><button data-d="1" aria-label="Следующий день">›</button></div>
    <h1>БАДы: ${done} из ${todays.length}${hint('<p>Отмечай ✓, что принял. Нажми на добавку, чтобы изменить время, дозу, дни или напоминание.</p><p>Добавки «только тренировки» скрываются в дни отдыха. Протеин в день отдыха появляется, только если едой не добрана норма белка.</p><p>Список по умолчанию — добавки с хорошей доказательной базой. Это не назначение: при болезнях и лекарствах согласуй с врачом.</p>')}</h1></div><div class="band">
    ${WHEN.map((wh) => { const its = todays.filter((s) => slot(s) === wh); return its.length ? `<div class="card"><h3>${wh}</h3><ul class="list">${its.map(row).join('')}</ul></div>` : ''; }).join('')}
    ${hidden.length ? `<p class="small muted">Сегодня не нужно: ${hidden.map((s) => esc(s.n)).join(', ')}</p>` : ''}
    ${cafFood && !todays.some(isCafSupp) ? `<p class="small muted">☕ Кофеин сегодня из напитков: ~${cafFood} мг${cafFood > CAF_MAX ? ` — <span style="color:#e5534b">больше ${CAF_MAX} мг за день</span>` : ''}</p>` : ''}
    ${off.length ? `<p class="small muted">Перерыв: ${off.map((s) => { const b = suppBack(s, day); return `<button class="lnk" data-ed="${esc(s.id)}">${esc(s.n)}${b ? ' — до ' + fmtD(b) : isPaused(s) ? ' — пауза' : ''}</button>`; }).join(', ')}</p>` : ''}
  </div>`;
  const re = () => vSupps(el);
  $$('[data-d]', el).forEach((b) => (b.onclick = () => { day = addD(day, +b.dataset.d); re(); }));
  $$('[data-c]', el).forEach((b) => (b.onclick = () => { const c = getCopy('s-' + day, {}); c[b.dataset.c] = !c[b.dataset.c]; put('s-' + day, c); re(); }));
  $$('[data-ed]', el).forEach((b) => (b.onclick = () => suppForm(all.find((s) => s.id === b.dataset.ed), re)));
  fab(el, 'БАДы', [
    ['Добавить вручную', () => suppForm(null, re)],
    ['Сканировать штрихкод банки', () => scanSheet(re, (code) => byCode(code, re))],
    ['Фото банки (ИИ)', () => suppForm(null, re, { photo: true })],
    ['ИИ: составить схему приёма', () => planSheet(re)],
  ]);
}

// Карточка добавки: создание и правка
function suppForm(s, done, { photo = false, pre = {} } = {}) {
  const x = { n: '', d: '', w: 'Утро', wr: '', m: 'any', tr: 0, time: '', note: '', ...(s || {}), ...pre };
  const opt = (arr, v) => arr.map(([k, n]) => `<option value="${esc(k)}"${String(v) === String(k) ? ' selected' : ''}>${esc(n)}</option>`).join('');
  openModal(`<h2>${s ? 'Добавка' : 'Новая добавка'}</h2>
    ${s ? '' : `<label class="ocrbtn"><input type="file" id="sph" accept="image/*" capture="environment" hidden><span>Сфотографировать банку</span><small>ИИ прочитает этикетку и предложит время приёма</small></label><p class="small" id="smsg" style="min-height:1.2em;margin:6px 0 0"></p>`}
    <form id="spf"><label style="margin-top:8px">Название<input name="n" required value="${esc(x.n)}"></label>
    <div class="grid2" style="margin-top:8px"><label>Доза<input name="d" value="${esc(x.d === '@caf' ? '3–4 мг/кг' : x.d)}" ${x.d === '@caf' ? 'disabled' : ''}></label>
      <label>Дни<select name="tr">${opt(SUPP_DAYS, x.tr || 0)}</select></label>
      <label>Когда<select name="w">${opt(WHEN.map((v) => [v, v]), x.w)}</select></label>
      <label>С едой<select name="m">${opt(Object.entries(MEAL).map(([k, v]) => [k, v || 'не важно']), x.m || 'any')}</select></label>
      <label>В день отдыха<select name="wr">${opt([['', 'так же'], ...WHEN.slice(0, 4).map((v) => [v, v])], x.wr || '')}</select></label>
      <label>Напоминание${hint('<p>Время — по желанию. Пусто — без уведомления. Уведомления включаются в профиле.</p>')}<input name="time" type="time" value="${esc(x.time || '')}"></label></div>
    <label style="margin-top:8px">Заметка<input name="note" value="${esc(x.note || '')}"></label>
    <div class="row" style="margin-top:10px;align-items:center;gap:6px;flex-wrap:wrap"><label class="check" style="margin:0"><input type="checkbox" name="cy" ${x.cyc ? 'checked' : ''}><span>Циклом: приём</span></label>
      <input name="con" inputmode="numeric" value="${x.cyc ? x.cyc.on : 30}" style="width:56px" aria-label="Дней приёма"> дн. / перерыв <input name="coff" inputmode="numeric" value="${x.cyc ? x.cyc.off : 30}" style="width:56px" aria-label="Дней перерыва"> дн.
      ${hint(`<p>Цикл считается от дня, когда его включил${x.cyc ? ` (${fmtD(x.cyc.start)})` : ''}. В дни перерыва добавка уходит из списка и из напоминаний, отметки прошлых дней остаются.</p>${/креатин/i.test(x.n) ? '<p>Креатин: обзоры ISSN считают 3–5 г в день безопасными и без перерывов, так что цикл — по самочувствию. Если беспокоит ЖКТ — не пей 10 г разом: понос заметно чаще после одной дозы 10 г, чем после 2 × 5 г.</p><p class="ref">Kreider et al. JISSN 2017 · Ostojic, Ahmetovic. Res Sports Med 2008 (PMID 18373286).</p>' : ''}`, 'Про цикл')}</div>
    ${s ? (() => { const h = taken(s.id); return `<p class="small muted" style="margin:10px 0 0">${h.all ? `Принимал ${h.n} дн. за 90 дней · всего ${h.all} · последний раз ${fmtD(h.last)}` : 'Отметок приёма пока нет'}${isPaused(s) ? ' · <b>на паузе</b>' : ''}</p>`; })() : ''}
    <div class="row" style="margin-top:12px"><button class="pri" type="submit" style="flex:1">Сохранить</button>${s ? `<button type="button" id="spause">${isPaused(s) ? 'Возобновить' : 'Пауза'}</button><button type="button" id="sdel" class="x" aria-label="Удалить" style="width:44px">🗑</button>` : ''}</div></form>`, () => {
    const F = $('#spf');
    F.onsubmit = (e) => {
      e.preventDefault();
      const n = F.n.value.trim();
      if (!n) return toast('Укажи название');
      const rec = { ...(s || { id: uid() }), n, d: x.d === '@caf' ? '@caf' : F.d.value.trim(), tr: +F.tr.value, w: F.w.value, m: F.m.value, wr: F.wr.value, time: F.time.value, note: F.note.value.trim() };
      const con = Math.round(num(F.con.value)), coff = Math.round(num(F.coff.value));
      if (F.cy.checked) {
        if (con < 1 || coff < 1) return toast('Укажи дни приёма и перерыва');
        rec.cyc = x.cyc && x.cyc.on === con && x.cyc.off === coff ? x.cyc : { on: con, off: coff, start: today() };
      } else delete rec.cyc;
      const list = listOf();
      saveList(s ? list.map((y) => (y.id === s.id ? rec : y)) : [...list, rec]);
      closeModal(); toast('Сохранено'); done();
    };
    const del = $('#sdel');
    if (del) del.onclick = () => { if (window.confirm('Убрать «' + s.n + '» из списка? Отметки прошлых дней сохранятся. Если нужен перерыв — лучше «Пауза».')) { upd(s.id, (y) => ({ ...y, del: today() })); closeModal(); done(); } };
    const pz = $('#spause');
    if (pz) pz.onclick = () => {
      const t = today();
      upd(s.id, (y) => {
        const l = (y.pz || []).map((p) => p.slice());
        const open = l.find(([, b]) => !b);
        if (open) { if (open[0] >= t) l.splice(l.indexOf(open), 1); else open[1] = t; }
        else l.push([t, null]);
        return { ...y, pz: l };
      });
      closeModal(); toast(isPaused(s) ? 'Снова в списке' : 'На паузе с сегодня'); done();
    };
    const ph = $('#sph');
    if (ph) {
      ph.onchange = async (e) => {
        const f = e.target.files && e.target.files[0]; e.target.value = '';
        if (!f) return;
        const m = $('#smsg'); m.style.color = ''; m.textContent = 'Читаю этикетку…';
        try {
          const r = await askAi(F.n.value.trim(), await photoB64(f), 'supp');
          if (!F.isConnected) return;
          if (!r.n) { m.style.color = '#e5534b'; m.textContent = r.note || 'Не похоже на добавку.'; return; }
          F.n.value = r.n; F.d.value = r.d || ''; F.w.value = r.w; F.m.value = r.m; F.tr.value = String(r.tr || 0); F.note.value = r.note || '';
          ['n', 'd', 'w', 'm', 'tr', 'note'].forEach((k) => F[k].classList.add('filled'));
          m.style.color = 'var(--ok)'; m.textContent = 'Заполнено — проверь и сохрани.';
        } catch (err) { m.style.color = '#e5534b'; m.textContent = err.message; }
      };
      if (photo) ph.click();
    }
  });
}

// Штрихкод банки: название из Open Food Facts (если есть), дальше — фото или ручной ввод
async function byCode(code, done) {
  let name = '';
  try {
    const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 8000);
    const r = await fetch(`${OFF}/api/v2/product/${encodeURIComponent(code)}.json?fields=product_name,product_name_ru,brands,quantity`, { signal: ac.signal });
    clearTimeout(t);
    const j = r.ok ? await r.json() : {};
    if (j.status === 1 && j.product) name = [j.product.product_name_ru || j.product.product_name, j.product.brands].filter(Boolean).join(' · ');
  } catch (e) { /* нет связи — просто без названия */ }
  const same = alive().find((s) => s.code === code);
  if (same) { toast('Уже в списке'); return suppForm(same, done); }
  suppForm(null, done, { pre: { n: name, code } });
  toast(name ? 'Нашёл: ' + name : 'В базе нет — сфотографируй банку или введи вручную');
}

// Схема приёма от ИИ: предлагает время для всех добавок, применяется только после подтверждения
function planSheet(done) {
  const list = alive().filter((s) => suppOn(s, today()));
  if (!list.length) return toast('Список пуст');
  const p = settings();
  openModal(`<h2>Схема приёма${hint('<p>ИИ распределит добавки по времени и дням с учётом совместимости и тренировок. Ничего не меняется, пока не нажмёшь «Применить».</p><p>Список названий уходит в Google Gemini через наш сервер. Это не назначение врача.</p>')}</h2>
    <label style="margin-top:8px">Что учесть (необязательно)<input id="pctx" placeholder="тренируюсь вечером в 19:00, сплю в 23:30"></label>
    <button class="pri" id="pgo" style="width:100%;margin-top:10px">Составить</button><p id="pmsg2" class="small" style="min-height:1.2em"></p><div id="pres"></div>`, () => {
    $('#pgo').onclick = async () => {
      const b = $('#pgo'); b.disabled = true; $('#pmsg2').style.color = ''; $('#pmsg2').textContent = 'Составляю…';
      try {
        const ctx = `Вес ${p.w} кг, ${p.goal === 'gain' ? 'набор массы' : p.goal === 'cut' ? 'сушка' : 'поддержание'}. ${$('#pctx').value.trim()}`;
        const r = await askAi(ctx, '', 'plan', { supps: list.map((s) => ({ id: s.id, n: s.n, d: s.d === '@caf' ? 'кофеин 3–4 мг/кг' : s.d })) });
        if (!$('#pres')) return;
        const byId = Object.fromEntries(list.map((s) => [s.id, s]));
        const dn = Object.fromEntries(SUPP_DAYS);
        $('#pmsg2').textContent = r.comment || '';
        $('#pres').innerHTML = `<ul class="list">${r.plan.map((x) => `<li style="display:block"><b>${esc(byId[x.id].n)}</b>
          <div class="small">${esc(x.w)}${x.wr ? ` · в отдых: ${esc(x.wr)}` : ''}${MEAL[x.m] ? ' · ' + MEAL[x.m] : ''} · ${esc(dn[x.tr] || '')}</div><div class="small muted">${esc(x.why)}</div></li>`).join('')}</ul>
          <button class="pri" id="papply" style="width:100%;margin-top:8px">Применить</button>`;
        $('#papply').onclick = () => {
          const m = Object.fromEntries(r.plan.map((x) => [x.id, x]));
          saveList(listOf().map((s) => (m[s.id] ? { ...s, w: m[s.id].w, wr: m[s.id].wr, m: m[s.id].m, tr: m[s.id].tr, note: m[s.id].why || s.note } : s)));
          closeModal(); toast('Схема применена'); done();
        };
      } catch (err) { if ($('#pmsg2')) { $('#pmsg2').style.color = '#e5534b'; $('#pmsg2').textContent = err.message; } }
      finally { if (b.isConnected) b.disabled = false; }
    };
  });
}
