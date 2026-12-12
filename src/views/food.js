import { get, getCopy, put, keys } from '../store.js';
import { $, $$, esc, openModal, closeModal, toast, hint, fab } from '../ui.js';
import { today, addD, fmtD, num, f1, targets, settings, trendTxt, waterNorm, waterParts, waterOf, cafOf } from '../calc.js';
import { FOODS0, ACT } from '../lib.js';
import { go } from '../main.js';
import { sb } from '../store.js';

let day = today();
const OFF = 'https://world.openfoodfacts.org';
// Поиск — новый поисковик Open Food Facts (старый cgi/search.pl перестал отвечать)
const OFF_SEARCH = 'https://search.openfoodfacts.org/search';
const FIELDS = 'code,product_name,product_name_ru,brands,nutriments';
// fetch с ограничением по времени, чтобы поиск не висел бесконечно
async function getJson(url, ms = 10000) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try { const r = await fetch(url, { signal: ac.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); }
  finally { clearTimeout(t); }
}
async function offSearch(q) {
  const url = (s) => `${OFF_SEARCH}?q=${encodeURIComponent(s)}&page_size=30&fields=${FIELDS}`;
  let j = await getJson(url(q));
  const words = q.split(/\s+/).filter((w) => w.length > 1);
  // ничего не нашлось по всем словам сразу — ищем по любому из слов
  if (!(j.hits || []).length && words.length > 1) j = await getJson(url(words.join(' OR ')));
  return (j.hits || []).map(fromOff);
}

export function vFood(el) {
  const t = targets();
  const s = settings();
  const f = get('f-' + day, { items: [] });
  const tot = f.items.reduce((a, i) => ({ k: a.k + num(i.k), p: a.p + num(i.p), f: a.f + num(i.f), c: a.c + num(i.c) }), { k: 0, p: 0, f: 0, c: 0 });
  const bar = (v, m) => `<div class="bar"><i style="width:${Math.min(100, (v / m) * 100)}%;${v > m * 1.05 ? 'background:var(--blue)' : ''}"></i></div>`;
  el.innerHTML = `<div class="hero"><div class="row sb"><button data-d="-1" aria-label="Предыдущий день">‹</button><span>${fmtD(day)}</span><button data-d="1" aria-label="Следующий день">›</button></div>
    <span class="tag">${{ gain: 'Набор массы', keep: 'Поддержание', cut: 'Сушка' }[s.goal]}</span>${hint(`<p>Основной обмен (Миффлин–Сан Жеор): <b>${Math.round(t.bmr)}</b> ккал × образ жизни ${s.act} = <b>${Math.round(t.tdee)}</b>.${s.goal === 'keep' ? '' : ` ${s.goal === 'gain' ? 'Профицит' : 'Дефицит'} ${Math.abs(Math.round(t.adj))} ккал ≈ ${s.goal === 'gain' ? '+' : '−'}${f1((s.rate / 100) * s.w)} кг/нед.`}</p>
      <p>Белок ${s.goal === 'cut' ? 2.2 : 1.8} г/кг, жиры 25% калорий, остальное — углеводы.</p>
      <p>Образ жизни: <b>${(ACT.find(([v]) => v === +s.act) || [0, 'свой ×' + s.act])[1]}</b> — меняется в профиле.</p>
      <p>${trendTxt()}</p><p><button class="sm" id="prof" type="button">Профиль: рост, вес, образ жизни, цель</button></p>
      <p class="ref">Mifflin et al. AJCN 1990 · Morton et al. BJSM 2018 · Iraki et al. Sports 2019 · Helms et al. JISSN 2014. Продукты — Open Food Facts (ODbL).</p>`, 'Как считается норма')}
    <h1>${Math.round(tot.k)} <span style="font-size:.5em;color:#a4a4ae">из ${t.kcal} ккал</span></h1>${bar(tot.k, t.kcal)}
    <div class="macro"><div><b>${Math.round(tot.p)}</b>белок / ${t.pr} г</div><div><b>${Math.round(tot.f)}</b>жиры / ${t.fat} г</div><div><b>${Math.round(tot.c)}</b>углев. / ${t.carb} г</div><div><b>${Math.max(0, t.kcal - Math.round(tot.k))}</b>осталось</div></div></div>
  <div class="band">
    ${waterCard(f)}
    <div class="card"><h3>Съедено</h3><ul class="list">${f.items.map((i, n) => `<li><div data-edit="${n}" role="button" tabindex="0" style="flex:1;cursor:pointer"><b>${esc(i.n)}</b>${i.ai ? ' <span class="small muted">· ИИ</span>' : ''} ${i.g ? `<span class="muted">${f1(i.g)} г</span>` : ''}<div class="small muted">${Math.round(num(i.k))} ккал · Б ${f1(num(i.p))} · Ж ${f1(num(i.f))} · У ${f1(num(i.c))}${cafOf(i) >= 1 ? ` · ☕ ${i.caf != null ? '' : '~'}${Math.round(cafOf(i))} мг кофеина` : ''}</div></div><button class="x" data-edit="${n}" aria-label="Изменить">✎</button><button class="x" data-del="${n}" aria-label="Удалить">✕</button></li>`).join('') || '<li class="muted">Пока пусто — нажми «+» внизу справа.</li>'}</ul></div>
    ${recentCard()}
  </div>`;
  $$('[data-d]', el).forEach((b) => (b.onclick = () => { day = addD(day, +b.dataset.d); vFood(el); }));
  $$('[data-wat]', el).forEach((b) => (b.onclick = () => { const x = getCopy('f-' + day, { items: [] }); x.wat = Math.max(0, num(x.wat) + +b.dataset.wat); put('f-' + day, x); vFood(el); }));
  $$('[data-edit]', el).forEach((b) => (b.onclick = () => editItem(+b.dataset.edit, () => vFood(el))));
  $$('[data-del]', el).forEach((b) => (b.onclick = () => { const x = getCopy('f-' + day, { items: [] }); x.items.splice(+b.dataset.del, 1); put('f-' + day, x); vFood(el); }));
  $$('[data-re]', el).forEach((b) => (b.onclick = () => gramsSheet(JSON.parse(b.dataset.re), () => vFood(el))));
  const re = () => vFood(el);
  fab(el, 'Добавить еду', [
    ['Найти продукт', () => searchSheet(re)],
    ['Сканировать штрихкод', () => scanSheet(re)],
    ['ИИ: опиши блюдо или фото тарелки', () => aiSheet(re)],
    ['Фото этикетки', () => manualSheet(re, { photo: true })],
    ['Ввести вручную', () => manualSheet(re)],
  ]);
  $('#prof', el).onclick = () => go('profile');
}

// Вода: чистая вода кнопками + вода из еды и напитков в списке (молоко, йогурт, суп, чай…)
function waterCard(f) {
  const norm = waterNorm(day), wp = waterParts(day), fromFood = Math.round(f.items.reduce((a, i) => a + waterOf(i), 0)), pure = num(f.wat), tot = pure + fromFood;
  const L = (ml) => (Math.round(ml / 100) / 10).toLocaleString('ru-RU');
  return `<div class="card water"><div class="row sb"><h3 style="margin:0">Вода ${L(tot)} <span class="muted" style="font-weight:400">из ${L(norm)} л</span>${hint(`<p>Норма — <b>${L(norm)} л</b>: 35 мл × ${f1(wp.w)} кг = ${L(wp.base)} л${wp.tr ? ` + 7,5 мл × ${f1(wp.w)} кг = ${L(wp.tr)} л за тренировку` : ''}. Вес берётся из профиля.</p>
      <p>35 мл/кг при 70 кг дают 2,45 л — это совпадает с нормой EFSA 2,5 л для мужчин. Добавка в день тренировки — середина рекомендации пить 5–10 мл/кг за 2–4 часа до нагрузки.</p><p> Сюда входит и вода из еды: молоко, йогурт, суп, фрукты — она считается сама из записей «Съедено» (вес минус белки, жиры, углеводы), сейчас ~${L(fromFood)} л.</p>
      <p>Кнопки ниже — чистая вода. Чай, кофе, сок можно добавлять как продукт — тоже засчитаются.</p>
      <p>Сколько уходит на тренировке, точнее всего видно по весам: взвесься до и после — разница почти вся пот.</p>
      <p>Креатин норму не меняет: обзоры не находят, что он обезвоживает или вызывает судороги.</p>
      <p class="ref">EFSA NDA Panel, EFSA Journal 2010;8(3):1459 · Thomas, Erdman, Burke. AND/DC/ACSM position, MSSE 2016 (PMID 26891166) · Sawka et al. ACSM position stand, MSSE 2007 (PMID 17277604) · Dalbo et al. BJSM 2008 (PMID 18184753).</p>`, 'Как считается вода')}</h3></div>
    <div class="bar water"><i style="width:${Math.min(100, (tot / norm) * 100)}%"></i></div>
    <div class="row wbtn"><button class="sm" data-wat="-250" aria-label="Убрать 250 мл воды"${pure ? '' : ' disabled'}>−</button><button class="sm" data-wat="250">+250 мл</button><button class="sm" data-wat="500">+500 мл</button><span class="small muted" style="margin-left:auto">из еды ${L(fromFood)} л</span></div></div>`;
}

function addItem(it) {
  const x = getCopy('f-' + day, { items: [] });
  x.items.push(it);
  put('f-' + day, x);
}

// ---- мои продукты: [название, ккал, Б, Ж, У (на 100 г), штрихкод] ----
const myFoods = () => (get('foods', { list: [] }).list || []).map((x) => ({ n: x[0], per: x.slice(1, 5).map(num), code: x[5] || '', ok: true, local: 1 }));
function rememberFood(food, code) {
  const c = getCopy('foods', { list: [] });
  const cd = code || food.code || '';
  c.list = [[food.n, ...food.per, cd], ...(c.list || []).filter((x) => x[0] !== food.n && !(cd && x[5] === cd))];
  put('foods', c);
}
const per100txt = (p) => `${f1(p[0])} ккал · Б ${f1(p[1])} · Ж ${f1(p[2])} · У ${f1(p[3])}`;
const checkBox = (id, text, hint, on) => `<label class="check"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><span>${text}${hint ? `<span class="small muted" style="display:block">${hint}</span>` : ''}</span></label>`;

// Недавние продукты (за 3 недели) + свои
function recentCard() {
  const seen = new Map();
  for (const k of keys('f-').sort().reverse().slice(0, 21)) for (const i of get(k).items || []) if (i.per && !seen.has(i.n)) seen.set(i.n, { n: i.n, per: i.per });
  for (const c of myFoods()) if (!seen.has(c.n)) seen.set(c.n, c);
  const list = [...seen.values()].slice(0, 14);
  if (!list.length) return '';
  return `<div class="card"><h3>Недавние и мои продукты</h3><div class="chips">${list.map((i) => `<button class="sm" data-re="${esc(JSON.stringify({ n: i.n, per: i.per, ...(i.cafPer != null ? { cafPer: i.cafPer } : {}) }))}">${esc(i.n)}</button>`).join('')}</div></div>`;
}

const fromOff = (p) => {
  const n = p.nutriments || {};
  const kcal = n['energy-kcal_100g'] ?? (n['energy_100g'] ? n['energy_100g'] / 4.184 : null);
  const brands = Array.isArray(p.brands) ? p.brands.map((b) => String(b).replace(/^[a-z]{2}:/, '')).join(', ') : p.brands;
  const caf = n.caffeine_100g != null ? Math.round(num(n.caffeine_100g) * 1000 * 10) / 10 : null;
  return { n: [p.product_name_ru || p.product_name, brands].filter(Boolean).join(' · ') || 'Без названия', per: [kcal, n.proteins_100g, n.fat_100g, n.carbohydrates_100g].map((v) => Math.round(num(v) * 10) / 10), code: p.code, ok: kcal != null, ...(caf != null && caf < 100 ? { cafPer: caf } : {}) };
};

// Сколько грамм съел. code — штрихкод, который надо запомнить за этим продуктом (после ручного выбора)
function gramsSheet(food, done, code = '') {
  const known = myFoods().some((x) => x.n === food.n);
  openModal(`<h2 style="padding-right:44px">${esc(food.n)}</h2><p class="small muted">На 100 г: ${per100txt(food.per)}</p>
    <form id="gf"><label>Сколько съел, грамм<input id="gg" inputmode="decimal" required placeholder="например, 180"></label>
    <div class="chips">${[50, 100, 150, 200, 250, 300].map((g) => `<button type="button" class="sm" data-g="${g}">${g} г</button>`).join('')}</div>
    <p id="gp" class="small" style="min-height:1.5em"></p>
    ${code ? checkBox('gsave', `Запомнить под штрихкодом ${esc(code)}`, 'В следующий раз этот продукт найдётся сразу после сканирования.', true)
      : known ? '' : checkBox('gsave', 'Добавить в «Мои продукты»', 'Будет в быстром списке на главном экране КБЖУ.', false)}
    <button class="pri" type="submit" style="width:100%;margin-top:12px">Добавить в дневник</button></form>`, () => {
    const upd = () => { const g = num($('#gg').value); $('#gp').textContent = g ? `Будет: ${Math.round(food.per[0] * g / 100)} ккал · Б ${f1(food.per[1] * g / 100)} · Ж ${f1(food.per[2] * g / 100)} · У ${f1(food.per[3] * g / 100)}` : ''; };
    $('#gg').oninput = upd;
    $$('[data-g]').forEach((b) => (b.onclick = () => { $('#gg').value = b.dataset.g; upd(); }));
    $('#gf').onsubmit = (e) => {
      e.preventDefault();
      const g = num($('#gg').value);
      if (!g) return toast('Укажи граммы');
      const m = g / 100;
      addItem({ n: food.n, g, per: food.per, k: food.per[0] * m, p: food.per[1] * m, f: food.per[2] * m, c: food.per[3] * m, ...(food.cafPer != null ? { cafPer: food.cafPer } : {}) });
      const sv = $('#gsave');
      if (sv && sv.checked) rememberFood(food, code);
      closeModal();
      done();
    };
  });
}

// Поиск: свои продукты + Open Food Facts. code — если пришли со штрихкода, которого нет в базе
function searchSheet(done, q0 = '', code = '') {
  openModal(`<h2>${code ? 'Найти похожий продукт' : 'Поиск продукта'}</h2>
    ${code ? `<p class="small muted">Выбери продукт с такой же этикеткой — запомню его под штрихкодом ${esc(code)}. Или <button type="button" class="sm" id="toManual">введи с этикетки</button></p>` : ''}
    <form id="sf" class="row" style="margin-top:10px"><input id="sq" placeholder="творог, гречка, бренд…" aria-label="Что ищем" value="${esc(q0)}"><button class="pri" type="submit">Найти</button></form>
    <ul class="list" id="sl"></ul>`, () => {
    const local = (q) => [...myFoods(), ...FOODS0.map((x) => ({ n: x[0], per: x.slice(1, 5), ok: true, base: 1 }))].filter((x) => x.n.toLowerCase().includes(q));
    const show = (items, note = '') => {
      $('#sl').innerHTML = (note ? `<li class="muted small">${esc(note)}</li>` : '') + items.map((it, i) => `<li><div><b>${esc(it.n)}</b><div class="small muted">${it.ok ? per100txt(it.per) + ' на 100 г' : 'нет данных о калорийности'}${it.local ? ' · мой' : it.base ? ' · средние значения' : ''}</div></div>${it.ok ? `<button class="sm pri" data-i="${i}">Выбрать</button>` : ''}</li>`).join('');
      $$('#sl [data-i]').forEach((b) => (b.onclick = () => gramsSheet(items[+b.dataset.i], done, code)));
    };
    const run = async () => {
      const q = $('#sq').value.trim().toLowerCase();
      if (!q) return;
      const loc = local(q);
      show(loc, 'Ищу в Open Food Facts…');
      try {
        const off = await offSearch(q);
        show([...loc, ...off.filter((x) => x.ok), ...off.filter((x) => !x.ok)], off.length || loc.length ? '' : 'Ничего не нашлось — введи с этикетки или сфотографируй её.');
      } catch (err) { show(loc, err.name === 'AbortError' ? 'База продуктов не ответила за 10 секунд — показаны только мои и базовые. Попробуй ещё раз.' : 'Нет связи с базой продуктов — показаны только мои и базовые.'); }
    };
    $('#sf').onsubmit = (e) => { e.preventDefault(); run(); };
    const tm = $('#toManual');
    if (tm) tm.onclick = () => manualSheet(done, { code });
    if (q0) run(); else $('#sq').focus();
  });
}

async function byCode(code, done) {
  const mine = myFoods().find((x) => x.code === code);
  if (mine) return gramsSheet(mine, done);
  try {
    let j;
    try { j = await getJson(`${OFF}/api/v2/product/${encodeURIComponent(code)}.json?fields=${FIELDS}`); }
    catch (e) { if (String(e.message).includes('404')) j = { status: 0 }; else throw e; }
    if (j.status === 1 && j.product) {
      const f = fromOff(j.product);
      if (f.ok) return gramsSheet(f, done, code);
      return manualSheet(done, { name: f.n, code, why: 'Продукт есть в базе, но без калорийности. Перепиши значения с этикетки — запомню их.' });
    }
  } catch (e) {
    return notFound(code, done, 'Нет связи с базой продуктов.');
  }
  notFound(code, done, 'Этого продукта пока нет в открытой базе Open Food Facts.');
}

function notFound(code, done, why) {
  openModal(`<h2>Штрихкод ${esc(code)}</h2><p>${esc(why)}</p>
    <p class="small muted">Введи значения с этикетки один раз — продукт запомнится, и в следующий раз найдётся сразу после сканирования.</p>
    <div style="display:grid;gap:8px;margin-top:12px"><button class="pri" id="nfP">Сфотографировать этикетку</button><button id="nfM">Ввести с этикетки вручную</button><button id="nfS">Найти похожий по названию</button><button id="nfR">Сканировать ещё раз</button></div>`, () => {
    $('#nfM').onclick = () => manualSheet(done, { code });
    $('#nfP').onclick = () => manualSheet(done, { code, photo: true });
    $('#nfS').onclick = () => searchSheet(done, '', code);
    $('#nfR').onclick = () => scanSheet(done);
  });
}

// ---- сканер штрихкода ----
// Распознаём кадр с камеры (полное разрешение, через canvas) библиотекой ZXing (WebAssembly).
// Встроенный BarcodeDetector Chrome на части телефонов ничего не находит — поэтому не полагаемся на него.
let stream = null, scanning = false;
function stopCam() { scanning = false; if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; } }
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];
const validEan = (c) => /^\d{8}$|^\d{12,13}$/.test(c);
export function scanSheet(done, onCode = (c) => byCode(c, done)) {
  const can = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  openModal(`<h2>Штрихкод</h2>${can ? `<div style="position:relative"><video id="cam" playsinline muted></video>
      <div style="position:absolute;left:10%;right:10%;top:35%;bottom:35%;border:3px solid var(--red);border-radius:10px;pointer-events:none"></div></div>
      <p class="small muted" id="cst">Запускаю камеру…</p>` : '<p class="small muted">Камера недоступна — введи цифры штрихкода.</p>'}
    <form id="cf" class="row"><input id="cc" inputmode="numeric" placeholder="цифры под штрихкодом" aria-label="Цифры штрихкода"><button class="pri" type="submit">Найти</button></form>`, async () => {
    $('#cf').onsubmit = (e) => { e.preventDefault(); stopCam(); const c = $('#cc').value.replace(/\D/g, ''); if (c) onCode(c); };
    if (!can) return;
    const st = (t) => { const x = $('#cst'); if (x) x.textContent = t; };
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
      const track = stream.getVideoTracks()[0];
      try { const caps = track.getCapabilities ? track.getCapabilities() : {}; if (caps.focusMode && caps.focusMode.includes('continuous')) await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }); } catch (e) {}
      const v = $('#cam');
      v.srcObject = stream;
      await v.play();
      st('Загружаю распознавание…');
      const { BarcodeDetector } = await import('barcode-detector/ponyfill');
      const det = new BarcodeDetector({ formats: FORMATS });
      const cv = document.createElement('canvas');
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      st('Наведи рамку на штрихкод и держи телефон ровно, 10–20 см от упаковки.');
      scanning = true;
      let last = '', hits = 0;
      const loop = async () => {
        if (!scanning || !document.body.contains(v)) return stopCam();
        if (v.readyState >= 2 && v.videoWidth) {
          // центральная полоса кадра — там рамка
          const W = v.videoWidth, H = v.videoHeight, ch = Math.round(H * 0.5);
          cv.width = W; cv.height = ch;
          ctx.drawImage(v, 0, Math.round((H - ch) / 2), W, ch, 0, 0, W, ch);
          try {
            const r = await det.detect(cv);
            const code = r.length ? String(r[0].rawValue).replace(/\D/g, '') : '';
            if (code && validEan(code)) {
              // два одинаковых чтения подряд — защита от ошибочного распознавания
              hits = code === last ? hits + 1 : 1; last = code;
              if (hits >= 2) {
                stopCam();
                try { navigator.vibrate && navigator.vibrate(80); } catch (e) {}
                st('Найден: ' + code + '. Ищу продукт…');
                return onCode(code);
              }
            }
          } catch (e) { /* кадр не распознан */ }
        }
        setTimeout(loop, 120);
      };
      loop();
    } catch (e) {
      stopCam();
      st(e && e.name === 'NotAllowedError' ? 'Нет разрешения на камеру — разреши в настройках сайта или введи цифры.' : 'Камера или распознавание не запустились — введи цифры.');
    }
  });
}

// Ручной ввод с этикетки или своей порции
function manualSheet(done, { name = '', code = '', why = '', photo = false } = {}) {
  openModal(`<h2>Ввести вручную</h2>${why ? `<p class="small muted">${esc(why)}</p>` : code ? `<p class="small muted">Штрихкод ${esc(code)}</p>` : ''}
    <label class="ocrbtn"><input type="file" id="mphoto" accept="image/*" capture="environment" hidden><span>Сфотографировать этикетку</span><small>КБЖУ заполнятся сами — проверь цифры</small></label>
    <p class="small" id="mocr" style="min-height:1.2em;margin:6px 0 0"></p>
    <form id="mf"><label style="margin-top:8px">Название<input name="n" required value="${esc(name)}" placeholder="Творог обезжиренный, Северная долина"></label>
    <p class="small muted" style="margin:12px 0 4px">Значения на этикетке указаны</p>
    <div class="seg" role="radiogroup"><button type="button" class="on" data-mode="100" role="radio" aria-checked="true">на 100 г</button><button type="button" data-mode="portion" role="radio" aria-checked="false">на всю порцию</button></div>
    <div class="grid2" style="margin-top:10px"><label>Калории, ккал<input name="k" inputmode="decimal" required></label><label>Белки, г<input name="p" inputmode="decimal"></label>
      <label>Жиры, г<input name="f" inputmode="decimal"></label><label>Углеводы, г<input name="c" inputmode="decimal"></label></div>
    <label style="margin-top:10px"><span id="glab">Сколько съел, грамм</span><input name="g" inputmode="decimal" placeholder="например, 180"></label>
    <p id="mp" class="small" style="min-height:1.5em"></p>
    ${checkBox('msave', code ? `Запомнить продукт под штрихкодом ${esc(code)}` : 'Запомнить в «Мои продукты»', 'Чтобы в следующий раз не вводить заново.', true)}
    <p class="small muted" id="mhint" hidden>Чтобы запомнить продукт, укажи вес порции — по нему посчитаю значения на 100 г.</p>
    <button class="pri" type="submit" style="width:100%;margin-top:12px">Добавить в дневник</button></form>`, () => {
    let mode = '100';
    const F = $('#mf');
    const vals = () => ['k', 'p', 'f', 'c'].map((x) => num(F[x].value));
    const upd = () => {
      const v = vals(), g = num(F.g.value);
      $('#glab').textContent = mode === '100' ? 'Сколько съел, грамм' : 'Вес порции, грамм (необязательно)';
      F.g.required = mode === '100';
      const t = mode === '100' ? (g ? v.map((x) => (x * g) / 100) : null) : v;
      $('#mp').textContent = t && t[0] ? `В дневник: ${Math.round(t[0])} ккал · Б ${f1(t[1])} · Ж ${f1(t[2])} · У ${f1(t[3])}` : '';
      $('#mhint').hidden = !(mode === 'portion' && !g && $('#msave').checked);
    };
    $$('[data-mode]').forEach((b) => (b.onclick = () => {
      mode = b.dataset.mode;
      $$('[data-mode]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); });
      upd();
    }));
    F.addEventListener('input', upd);
    $('#msave').onchange = upd;
    F.onsubmit = (e) => {
      e.preventDefault();
      const n = F.n.value.trim();
      const v = vals(), g = num(F.g.value);
      if (!n || (!v[0] && !g)) return toast('Укажи название и калории');
      let per = null;
      if (mode === '100') {
        if (!g) return toast('Укажи, сколько грамм съел');
        per = v;
        const m = g / 100;
        addItem({ n, g, per, k: v[0] * m, p: v[1] * m, f: v[2] * m, c: v[3] * m });
      } else {
        if (g) per = v.map((x) => Math.round(((x * 100) / g) * 10) / 10);
        addItem({ n, g: g || null, per: per || undefined, k: v[0], p: v[1], f: v[2], c: v[3] });
      }
      const saved = $('#msave').checked && !!per;
      if (saved) rememberFood({ n, per }, code);
      closeModal();
      toast(saved ? 'Добавлено и запомнено' : 'Добавлено');
      done();
    };
    // ---- фото этикетки → КБЖУ ----
    const msg = (t, err) => { const x = $('#mocr'); if (x) { x.textContent = t; x.style.color = err ? '#e5534b' : 'var(--ok)'; } };
    $('#mphoto').onchange = async (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      msg('Готовлю фото…');
      try {
        const { recognize } = await import('../ocr.js');
        const r = await recognize(file, (t) => msg(t));
        if (!F.isConnected) return;
        const got = [];
        for (const [k, label] of [['k', 'ккал'], ['p', 'белки'], ['f', 'жиры'], ['c', 'углеводы']]) {
          if (r[k] != null) { F[k].value = String(r[k]).replace('.', ','); F[k].classList.add('filled'); got.push(label); }
        }
        // значения на этикетке — на 100 г
        $$('[data-mode]').forEach((x) => { const on = x.dataset.mode === '100'; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); });
        mode = '100';
        upd();
        if (!got.length) msg('Не удалось найти цифры. Сфотографируй только таблицу «Пищевая ценность» — ровно, крупно, без бликов. Или введи вручную.', true);
        else msg(`Нашёл: ${got.join(', ')}${r.kCalc ? ' (калории посчитал по БЖУ)' : ''}.${got.length < 4 ? ' Остальное введи сам.' : ''}${r.suspicious ? ' Калории не сходятся с БЖУ — проверь цифры!' : ' Проверь цифры с этикеткой.'}`, r.suspicious || got.length < 4);
        if (!F.n.value) F.n.focus(); else F.g.focus();
      } catch (err) {
        msg('Распознавание не запустилось: ' + (err && err.message ? err.message : 'ошибка') + '. При первом запуске нужен интернет.', true);
      }
    };
    upd();
    if (photo) $('#mphoto').click();
  });
}

// ---- ИИ: оценка блюда по описанию и/или фото (Gemini через серверную функцию food-ai) ----
const AI_FN = 'https://zyagwphebikuntpratlt.supabase.co/functions/v1/food-ai';
const DEMO_AI = import.meta.env.DEV && new URLSearchParams(location.search).has('demo');
export async function photoB64(file) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 1024 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.8).split(',')[1];
}
export async function askAi(text, image, mode = 'food', extra = {}) {
  if (DEMO_AI && mode !== 'food') { await new Promise((r) => setTimeout(r, 400)); return mode === 'supp' ? { n: 'Омега-3 (демо)', d: '2 капсулы', w: 'Обед', m: 'with', note: 'демо-ответ' } : { plan: (extra.supps || []).map((x) => ({ id: x.id, w: 'Утро', m: 'with', tr: x.tr || 0, why: 'демо-ответ' })), comment: 'демо' }; }
  if (DEMO_AI) { await new Promise((r) => setTimeout(r, 400)); return { items: [{ n: 'Шашлык свиной (шея)', g: 200, kcal: 290, p: 19, f: 24, c: 0, note: 'демо-ответ: 5 кусков по ~40 г' }, { n: 'Лук маринованный', g: 30, kcal: 40, p: 1, f: 0, c: 9, note: 'демо-ответ' }], comment: '' }; }
  const { data } = await sb.auth.getSession();
  if (!data.session) throw new Error('Нужно войти в аккаунт.');
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 65000);
  try {
    const r = await fetch(AI_FN, { method: 'POST', signal: ac.signal, headers: { Authorization: 'Bearer ' + data.session.access_token, 'Content-Type': 'application/json' }, body: JSON.stringify({ text, image, mode, ...extra }) });
    const j = await r.json().catch(() => ({}));
    if (r.status === 404) throw new Error('Серверная функция food-ai ещё не развёрнута в Supabase.');
    if (!r.ok) throw new Error(j.msg || 'Ошибка ' + r.status);
    return j;
  } catch (e) { if (e.name === 'AbortError') throw new Error('Нейросеть не ответила за минуту — попробуй ещё раз.'); throw e; }
  finally { clearTimeout(t); }
}
function aiSheet(done) {
  let image = '';
  openModal(`<h2>ИИ-оценка еды${hint('<p>Опиши, что и сколько съел, можно с фото тарелки. Оценка приблизительная — проверь граммы.</p><p>Запрос и фото уходят в Google Gemini через наш сервер. На бесплатном тарифе Google может использовать их для улучшения своих моделей.</p>')}</h2>
    <form id="af"><textarea id="at" rows="3" style="width:100%;margin-top:8px" placeholder="шашлык свиной, 5 кусков" aria-label="Описание еды"></textarea>
    <div class="row" style="margin-top:8px"><label class="sm" style="flex:1"><input type="file" id="aph" accept="image/*" capture="environment" hidden><span class="btnlike">📷 Фото тарелки</span></label><span id="apn" class="small muted"></span></div>
    <button class="pri" type="submit" id="ago" style="width:100%;margin-top:10px">Посчитать</button></form>
    <p id="amsg" class="small" style="min-height:1.2em"></p><div id="ares"></div>
    `, () => {
    $('#aph').onchange = async (e) => {
      const f = e.target.files && e.target.files[0]; e.target.value = '';
      if (!f) return;
      try { image = await photoB64(f); $('#apn').textContent = 'Фото добавлено ✓'; } catch { $('#apn').textContent = 'Не удалось прочитать фото'; }
    };
    $('#af').onsubmit = async (e) => {
      e.preventDefault();
      const text = $('#at').value.trim();
      if (!text && !image) return toast('Опиши еду или добавь фото');
      $('#ago').disabled = true; $('#amsg').style.color = ''; $('#amsg').textContent = 'Считаю…'; $('#ares').innerHTML = '';
      try {
        const r = await askAi(text, image);
        if (!$('#ares')) return;
        $('#amsg').textContent = r.items.length ? 'Проверь граммы, лишнее — сними галочку.' : (r.comment || 'Еда не распознана.');
        showAi(r.items, done);
      } catch (err) { if ($('#amsg')) { $('#amsg').style.color = '#e5534b'; $('#amsg').textContent = err.message; } }
      finally { const b = $('#ago'); if (b) b.disabled = false; }
    };
    $('#at').focus();
  });
}
function showAi(items, done) {
  const tot = () => items.reduce((a, it, i) => { if (!$(`#ai${i}`)?.checked) return a; const g = num($(`#ag${i}`).value); return a + it.kcal * g / 100; }, 0);
  $('#ares').innerHTML = `<ul class="list">${items.map((it, i) => `<li style="display:block"><label class="check" style="margin:0"><input type="checkbox" id="ai${i}" checked><span><b>${esc(it.n)}</b><span class="small muted" style="display:block">${per100txt([it.kcal, it.p, it.f, it.c])} на 100 г${it.note ? ' · ' + esc(it.note) : ''}</span></span></label>
    <label class="small" style="display:flex;align-items:center;gap:8px;margin-top:6px">граммы<input id="ag${i}" inputmode="decimal" value="${it.g}" style="max-width:110px"></label></li>`).join('')}</ul>
    <p id="atot" class="small"></p><button class="pri" id="aadd" style="width:100%">Добавить в дневник</button>`;
  const upd = () => { $('#atot').textContent = `Итого: ${Math.round(tot())} ккал`; };
  $('#ares').addEventListener('input', upd); $('#ares').addEventListener('change', upd); upd();
  $('#aadd').onclick = () => {
    let n = 0;
    items.forEach((it, i) => {
      if (!$(`#ai${i}`).checked) return;
      const g = num($(`#ag${i}`).value); if (!g) return;
      const per = [it.kcal, it.p, it.f, it.c], m = g / 100;
      addItem({ n: it.n, g, per, k: per[0] * m, p: per[1] * m, f: per[2] * m, c: per[3] * m, ai: 1, ...(it.caf != null ? { cafPer: it.caf } : {}) }); n++;
    });
    if (!n) return toast('Ничего не выбрано');
    closeModal(); toast('Добавлено: ' + n); done();
  };
}

// Правка записи дневника: название, граммы и КБЖУ (на 100 г, если известны, иначе на порцию)
function editItem(idx, done) {
  const x = getCopy('f-' + day, { items: [] });
  const it = x.items[idx];
  if (!it) return;
  const has100 = Array.isArray(it.per) && it.per.length >= 4;
  const v = has100 ? it.per : [it.k, it.p, it.f, it.c];
  const fmt = (n) => String(Math.round(num(n) * 10) / 10).replace('.', ',');
  openModal(`<h2>Изменить запись</h2>
    <form id="ef2"><label style="margin-top:8px">Название<input name="n" required value="${esc(it.n)}"></label>
    <label style="margin-top:8px">Граммы<input name="g" inputmode="decimal" value="${it.g ? fmt(it.g) : ''}" ${has100 ? 'required' : ''}></label>
    <p class="small muted" style="margin:12px 0 4px">${has100 ? 'КБЖУ на 100 г' : 'КБЖУ на всю порцию'}</p>
    <div class="grid2"><label>Калории, ккал<input name="k" inputmode="decimal" required value="${fmt(v[0])}"></label><label>Белки, г<input name="p" inputmode="decimal" value="${fmt(v[1])}"></label>
      <label>Жиры, г<input name="f" inputmode="decimal" value="${fmt(v[2])}"></label><label>Углеводы, г<input name="c" inputmode="decimal" value="${fmt(v[3])}"></label></div>
    <label style="margin-top:8px">День<input name="day" type="date" value="${day}" max="${today()}"></label>
    <label style="margin-top:8px">Кофеин за порцию, мг${hint('<p>Пусто — оценка по названию и граммам (кофе ~40 мг/100 мл, эспрессо ~210, энергетик ~32, чай ~20, кола ~10). Точное число есть на банке энергетика — впиши его.</p><p>Кофеин засчитывается во вкладке «БАДы».</p>')}<input name="caf" inputmode="decimal" placeholder="${Math.round(cafOf({ ...it, caf: undefined }))}" value="${it.caf != null ? fmt(it.caf) : ''}"></label>
    <p id="ep" class="small" style="min-height:1.5em"></p>
    <div class="row" style="margin-top:8px"><button class="pri" type="submit" style="flex:1">Сохранить</button><button type="button" id="edl">Удалить</button></div></form>`, () => {
    const F = $('#ef2');
    const calc = () => {
      const vv = ['k', 'p', 'f', 'c'].map((k) => num(F[k].value)), g = num(F.g.value);
      return has100 ? { per: vv, g, t: vv.map((a) => (a * g) / 100) } : { per: null, g, t: vv };
    };
    const upd = () => { const r = calc(); $('#ep').textContent = r.t[0] ? `Итого: ${Math.round(r.t[0])} ккал · Б ${f1(r.t[1])} · Ж ${f1(r.t[2])} · У ${f1(r.t[3])}` : ''; };
    F.addEventListener('input', upd); upd();
    F.onsubmit = (e) => {
      e.preventDefault();
      const r = calc();
      if (!F.n.value.trim() || (!r.t[0] && !r.g) || (has100 && !r.g)) return toast('Проверь граммы и калории');
      const y = getCopy('f-' + day, { items: [] });
      y.items[idx] = { ...y.items[idx], n: F.n.value.trim(), g: r.g || null, ...(r.per ? { per: r.per } : {}), k: r.t[0], p: r.t[1], f: r.t[2], c: r.t[3] };
      if (F.caf.value.trim() === '') delete y.items[idx].caf; else y.items[idx].caf = num(F.caf.value);
      const to = F.day.value;
      if (to && to !== day && /^\d{4}-\d{2}-\d{2}$/.test(to)) {
        const [moved] = y.items.splice(idx, 1);
        const z = getCopy('f-' + to, { items: [] }); z.items = [...(z.items || []), moved];
        put('f-' + day, y); put('f-' + to, z); closeModal(); toast('Перенесено: ' + fmtD(to)); return done();
      }
      put('f-' + day, y); closeModal(); toast('Сохранено'); done();
    };
    $('#edl').onclick = () => { const y = getCopy('f-' + day, { items: [] }); y.items.splice(idx, 1); put('f-' + day, y); closeModal(); done(); };
  });
}
