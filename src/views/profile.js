import { getCopy, put, status, signOut } from '../store.js';
import { $, esc, toast, hint, vibOn, setVib } from '../ui.js';
import { settings, num, f1, bwList, fmtD, trendTxt, today } from '../calc.js';
import { ACT, ARMS, STYLES } from '../lib.js';
import { addBw } from './progress.js';
import { listSnaps, restoreSnap, downloadJson, loadJsonFile, daysSinceFile } from '../backup.js';
import * as push from '../push.js';

export function vProfile(el) {
  const p = settings();
  const l = bwList();
  const opt = (arr, v) => arr.map(([k, n]) => `<option value="${k}"${String(v) === String(k) ? ' selected' : ''}>${n}</option>`).join('');
  el.innerHTML = `<div class="hero"><h1>Профиль</h1><p>${esc(status.user ? status.user.email : '')}</p></div><div class="band">
  <form class="card" id="pf"><h3>Тело и цель</h3>
    <div class="grid2" style="margin-top:8px"><label>Рост, см<input name="h" inputmode="decimal" value="${p.h}"></label><label>Вес, кг<input name="w" inputmode="decimal" value="${p.w}"></label>
      <label>Дата рождения<input name="birth" type="date" value="${esc(p.birth || '')}" max="${today()}"></label><label>Пол<select name="sex">${opt([['m', 'мужской'], ['f', 'женский']], p.sex)}</select></label></div>
    <p class="small muted" style="margin:4px 0 0">${p.birth ? `Возраст: ${p.age}` : 'Укажи дату рождения — пока для расчёта берётся 25 лет.'}</p>
    <label style="margin-top:8px">Новый день начинается в${hint('<p>До этого часа ночи приложение считает «сегодня» ещё вчерашним днём: еда, вода, БАДы и тренировка после полуночи попадают в день, когда ты ещё не спал.</p>')}<select name="dayEnd">${opt([0, 1, 2, 3, 4, 5, 6].map((h) => [h, h ? `${h}:00 ночи` : 'полночь']), p.dayEnd ?? 4)}</select></label>
    <label style="margin-top:8px">Образ жизни<select name="act">${opt([...ACT.map(([v, n]) => [v, n]), ...(ACT.some(([v]) => v === +p.act) ? [] : [[p.act, 'свой ×' + p.act]])], p.act)}</select></label>
    <div class="grid2" style="margin-top:8px"><label>Цель<select name="goal">${opt([['gain', 'Набор массы'], ['keep', 'Поддержание'], ['cut', 'Сушка']], p.goal)}</select></label>
      <label>Темп, % веса в неделю${hint('<p>Натуралу: набор 0,25–0,5% в неделю, сушка 0,5–1% — меньше жира при наборе и меньше потерь мышц на сушке.</p>')}<select name="rate">${opt([0.25, 0.35, 0.5, 0.75, 1].map((r) => [r, String(r).replace('.', ',') + '%']), p.rate)}</select></label></div>
    
    <h3 style="margin-top:14px">Армрестлинг${hint('<p>Стиль влияет на новые программы из шаблона. «Обе руки» — подходы одноручных упражнений пишутся отдельно.</p>')}</h3>
    <div class="grid2" style="margin-top:8px"><label>Рука<select name="arm">${opt(Object.entries(ARMS), p.arm)}</select></label><label>Стиль<select name="style">${opt(Object.entries(STYLES), p.style)}</select></label></div>
    
    <p class="small" id="pmsg" style="color:var(--ok);min-height:1.5em;margin:0">Изменения сохраняются сразу.</p></form>
  <div class="card"><h3>Вес тела</h3><div class="row" style="margin-top:8px"><input id="bwv" inputmode="decimal" placeholder="кг сегодня" aria-label="Вес сегодня, кг"><button class="pri" id="bwadd">Записать</button></div>
    <ul class="list">${l.slice(-5).reverse().map((x) => `<li><div>${fmtD(x[0])}</div><b>${f1(x[1])} кг</b></li>`).join('')}</ul><p class="small muted">${trendTxt()}</p></div>
  ${notifCard()}
  <div class="card"><h3>Данные и резервные копии${hint('<p>Всё хранится в облаке и копией на телефоне — работает без интернета.</p><p>Каждый день приложение само сохраняет снимок всех данных на этом устройстве (последние 14 дней) — из него можно откатиться. Файл JSON — копия, которую можно хранить где угодно и загрузить обратно.</p>')}</h3>
    <p class="small" id="fileAge" style="margin:4px 0 8px"></p>
    <div class="row"><button id="exp">Скачать файл</button><label class="sm" style="flex:1"><input type="file" id="imp" accept="application/json,.json" hidden><span class="btnlike">Загрузить из файла</span></label></div>
    <details style="margin-top:8px"><summary>Автокопии на устройстве</summary><ul class="list" id="snaps"><li class="muted">Загружаю…</li></ul></details>
    <div class="row" style="margin-top:10px"><button id="out">Выйти</button></div></div></div>`;
  // Каждое поле сохраняется сразу после изменения
  const LIM = { h: [120, 250], w: [30, 300] };
  $('#pf', el).onsubmit = (e) => e.preventDefault();
  $('#pf', el).addEventListener('change', (e) => {
    const f = e.target;
    if (!f.name) return;
    let v = f.value;
    if (LIM[f.name]) { v = num(v); if (v < LIM[f.name][0] || v > LIM[f.name][1]) { $('#pmsg', el).textContent = 'Проверь значение'; $('#pmsg', el).style.color = '#d33'; return; } }
    else if (['act', 'rate', 'dayEnd'].includes(f.name)) v = num(v);
    else if (f.name === 'birth' && v && (v > today() || v < '1920-01-01')) { $('#pmsg', el).textContent = 'Проверь дату рождения'; $('#pmsg', el).style.color = '#d33'; return; }
    put('settings', { ...getCopy('settings', {}), [f.name]: v });
    if (f.name === 'w') addBw(v);
    $('#pmsg', el).style.color = 'var(--ok)';
    $('#pmsg', el).textContent = 'Сохранено ✓';
    if (f.name === 'birth') vProfile(el);
  });
  $('#bwadd', el).onclick = () => { const v = num($('#bwv', el).value); if (v < 30) return; addBw(v); vProfile(el); };
  const age = () => { const d = daysSinceFile(); const x = $('#fileAge', el); if (x) x.textContent = d == null ? 'Файл ещё не скачивался.' : d === 0 ? 'Файл скачан сегодня ✓' : `Файл скачан ${d} дн. назад.`; };
  age();
  $('#exp', el).onclick = () => { downloadJson(); age(); };
  $('#imp', el).onchange = async (e) => {
    const f = e.target.files && e.target.files[0]; e.target.value = '';
    if (!f) return;
    try {
      if (!window.confirm('Загрузить данные из «' + f.name + '»? Совпадающие записи заменятся данными из файла. Перед этим текущие данные сохранятся в автокопию.')) return;
      const n = await loadJsonFile(f); toast('Загружено записей: ' + n);
    } catch (err) { toast(err.message || 'Не удалось прочитать файл'); }
  };
  listSnaps().then((l) => {
    const ul = $('#snaps', el); if (!ul) return;
    ul.innerHTML = l.map((x) => `<li><div>${fmtD(x.date)}${x.date === today() ? ' <span class="small muted">· сегодня</span>' : ''}</div><button class="sm" data-snap="${x.date}">Вернуть</button></li>`).join('') || '<li class="muted">Пока нет — появится после первых изменений.</li>';
    ul.querySelectorAll('[data-snap]').forEach((b) => (b.onclick = async () => {
      if (!window.confirm('Вернуть данные на ' + fmtD(b.dataset.snap) + '? Записи из этой копии заменят текущие. Текущее состояние сохранится в сегодняшнюю копию.')) return;
      try { const n = await restoreSnap(b.dataset.snap); toast('Восстановлено записей: ' + n); } catch (err) { toast(err.message); }
    }));
  }).catch(() => {});
  $('#out', el).onclick = () => signOut();
  bindNotif(el);
}

// ---- напоминания ----
const NDEF = { train: { on: true, time: '08:00' }, weigh: { on: true, time: '08:00', days: [1, 4] }, food: { on: true, time: '20:00' }, supps: { on: false } };
const notif = () => ({ ...NDEF, ...(settings().notif || {}) });
const DOWS = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
function notifCard() {
  const n = notif();
  const sw = (id, title, desc, time) => `<li><label class="row" style="flex:1;flex-wrap:nowrap;color:var(--ink)"><input type="checkbox" data-n="${id}" ${n[id].on ? 'checked' : ''} style="width:22px;min-height:22px;flex:none"><span><b>${title}</b><span class="small muted" style="display:block">${desc}</span></span></label>
    ${time ? `<input type="time" data-nt="${id}" value="${esc(n[id].time)}" style="width:112px" aria-label="Время: ${title}">` : ''}</li>`;
  return `<div class="card"><h3>Напоминания${hint('<p>Уведомления приходят с сервера каждые 5 минут, поэтому могут опоздать на несколько минут.</p>')}</h3><p class="small muted" id="nstate">Проверяю это устройство…</p>
    <div class="row" id="nbtns"></div>
    <ul class="list">${sw('train', 'День тренировки', 'Утром: какая тренировка сегодня. Не придёт, если уже начал записывать.', true)}
      ${sw('weigh', 'Взвешивание', 'В выбранные дни, если вес ещё не записан.', true)}
      <li style="padding-top:0;border-bottom:0"><div class="days" style="width:100%">${[1, 2, 3, 4, 5, 6, 0].map((d) => `<button class="sm ${n.weigh.days.includes(d) ? 'on' : ''}" data-wd="${d}" aria-pressed="${n.weigh.days.includes(d)}">${DOWS[d]}</button>`).join('')}</div></li>
      ${sw('food', 'Еда вечером', 'Если до нормы осталось больше 30 г белка или 400 ккал.', true)}
      ${sw('supps', 'БАДы по времени', 'Во время, указанное у добавки во вкладке «БАДы», если ещё не отмечена.', false)}
      <li><label class="row" style="flex:1;flex-wrap:nowrap;color:var(--ink)"><input type="checkbox" id="vib" ${vibOn() ? 'checked' : ''} style="width:22px;min-height:22px;flex:none"><span><b>Вибрация таймера</b><span class="small muted" style="display:block">Когда отдых закончился. Только на этом телефоне; переключается и кнопкой 📳 на таймере.</span></span></label></li></ul>
    </div>`;
}
function saveNotif(fn) {
  const s = getCopy('settings', {});
  const n = { ...NDEF, ...(s.notif || {}) };
  fn(n);
  put('settings', { ...s, notif: n });
}
async function bindNotif(el) {
  const vb = el.querySelector('#vib');
  if (vb) vb.onchange = () => setVib(vb.checked);
  el.querySelectorAll('[data-n]').forEach((c) => (c.onchange = () => saveNotif((n) => { n[c.dataset.n] = { ...n[c.dataset.n], on: c.checked }; })));
  el.querySelectorAll('[data-nt]').forEach((t) => (t.onchange = () => saveNotif((n) => { n[t.dataset.nt] = { ...n[t.dataset.nt], time: t.value }; })));
  el.querySelectorAll('[data-wd]').forEach((b) => (b.onclick = () => {
    const d = +b.dataset.wd;
    saveNotif((n) => { const ds = n.weigh.days || []; n.weigh = { ...n.weigh, days: ds.includes(d) ? ds.filter((x) => x !== d) : [...ds, d] }; });
    b.classList.toggle('on');
  }));
  const st = $('#nstate', el), btns = $('#nbtns', el);
  const draw = async () => {
    if (!push.supported()) { st.textContent = 'Этот браузер не поддерживает push. На Android открой в Chrome и добавь на главный экран.'; return; }
    const sub = await push.current().catch(() => null);
    st.textContent = sub ? 'На этом устройстве уведомления включены.' : Notification.permission === 'denied' ? 'Уведомления запрещены в настройках сайта Chrome.' : 'На этом устройстве уведомления выключены.';
    btns.innerHTML = sub ? '<button id="ntest">Проверить</button><button id="noff">Выключить на устройстве</button>' : '<button class="pri" id="non">Включить на этом устройстве</button>';
    const on = $('#non', el), off = $('#noff', el), tst = $('#ntest', el);
    if (on) on.onclick = async () => { try { await push.enable(); toast('Уведомления включены'); } catch (e) { toast(e.message); } draw(); };
    if (off) off.onclick = async () => { await push.disable(); draw(); };
    if (tst) tst.onclick = async () => { try { const r = await push.test(); toast(r.sent ? 'Отправлено — смотри уведомление' : 'Сервер не нашёл подписку этого устройства'); } catch (e) { toast(e.message); } };
  };
  draw();
}
