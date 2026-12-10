import { getCopy, put, status, signOut, exportAll } from '../store.js';
import { $, esc, toast } from '../ui.js';
import { settings, num, f1, bwList, fmtD, trendTxt } from '../calc.js';
import { ACT, ARMS, STYLES } from '../lib.js';
import { addBw } from './progress.js';

export function vProfile(el) {
  const p = settings();
  const l = bwList();
  const opt = (arr, v) => arr.map(([k, n]) => `<option value="${k}"${String(v) === String(k) ? ' selected' : ''}>${n}</option>`).join('');
  el.innerHTML = `<div class="hero"><h1>Профиль</h1><p>${esc(status.user ? status.user.email : '')}</p></div><div class="band">
  <form class="card" id="pf"><h3>Тело и цель</h3>
    <div class="grid2" style="margin-top:8px"><label>Рост, см<input name="h" inputmode="decimal" value="${p.h}"></label><label>Вес, кг<input name="w" inputmode="decimal" value="${p.w}"></label>
      <label>Возраст<input name="age" inputmode="numeric" value="${p.age}"></label><label>Пол<select name="sex">${opt([['m', 'мужской'], ['f', 'женский']], p.sex)}</select></label></div>
    <label style="margin-top:8px">Активность<select name="act">${opt(ACT.map(([v, n]) => [v, `${n} (×${v})`]), p.act)}</select></label>
    <div class="grid2" style="margin-top:8px"><label>Цель<select name="goal">${opt([['gain', 'Набор массы'], ['keep', 'Поддержание'], ['cut', 'Сушка']], p.goal)}</select></label>
      <label>Темп, % веса в неделю<select name="rate">${opt([0.25, 0.35, 0.5, 0.75, 1].map((r) => [r, String(r).replace('.', ',') + '%']), p.rate)}</select></label></div>
    <p class="small muted">Натуралу: набор 0,25–0,5% в неделю, сушка 0,5–1% — меньше жира при наборе и меньше потерь мышц на сушке.</p>
    <h3 style="margin-top:14px">Армрестлинг</h3>
    <div class="grid2" style="margin-top:8px"><label>Рука<select name="arm">${opt(Object.entries(ARMS), p.arm)}</select></label><label>Стиль<select name="style">${opt(Object.entries(STYLES), p.style)}</select></label></div>
    <p class="small muted">Стиль влияет на новые программы из шаблона. «Обе руки» — подходы одноручных упражнений пишутся отдельно.</p>
    <div class="row"><button class="pri" type="submit">Сохранить</button></div></form>
  <div class="card"><h3>Вес тела</h3><div class="row" style="flex-wrap:nowrap;margin-top:8px"><input id="bwv" inputmode="decimal" placeholder="кг сегодня" aria-label="Вес сегодня, кг"><button class="pri" id="bwadd">Записать</button></div>
    <ul class="list">${l.slice(-5).reverse().map((x) => `<li><div>${fmtD(x[0])}</div><b>${f1(x[1])} кг</b></li>`).join('')}</ul><p class="small muted">${trendTxt()}</p></div>
  <div class="card"><h3>Данные</h3><p class="small muted">Всё хранится в облаке и копией на телефоне — работает и без интернета, синхронизируется при подключении.</p>
    <div class="row"><button id="exp">Скачать копию (JSON)</button><button id="out">Выйти</button></div></div></div>`;
  $('#pf', el).onsubmit = (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const n = {};
    for (const [k, v] of f) n[k] = ['sex', 'goal', 'arm', 'style'].includes(k) ? v : num(v);
    if (n.h < 120 || n.w < 30 || n.age < 12) return toast('Проверь рост, вес и возраст');
    put('settings', { ...getCopy('settings', {}), ...n });
    toast('Сохранено');
  };
  $('#bwadd', el).onclick = () => { const v = num($('#bwv', el).value); if (v < 30) return; addBw(v); vProfile(el); };
  $('#exp', el).onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(exportAll(), null, 1)], { type: 'application/json' }));
    a.download = 'ironlog-' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
  };
  $('#out', el).onclick = () => signOut();
}
