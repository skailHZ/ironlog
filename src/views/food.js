import { get, getCopy, put, keys } from '../store.js';
import { $, $$, esc, openModal, closeModal, toast } from '../ui.js';
import { today, addD, fmtD, num, f1, targets, settings, trendTxt } from '../calc.js';
import { FOODS0 } from '../lib.js';
import { go } from '../main.js';

let day = today();
const OFF = 'https://world.openfoodfacts.org';
const FIELDS = 'code,product_name,product_name_ru,brands,nutriments';

export function vFood(el) {
  const t = targets();
  const s = settings();
  const f = get('f-' + day, { items: [] });
  const tot = f.items.reduce((a, i) => ({ k: a.k + num(i.k), p: a.p + num(i.p), f: a.f + num(i.f), c: a.c + num(i.c) }), { k: 0, p: 0, f: 0, c: 0 });
  const bar = (v, m) => `<div class="bar"><i style="width:${Math.min(100, (v / m) * 100)}%;${v > m * 1.05 ? 'background:var(--blue)' : ''}"></i></div>`;
  el.innerHTML = `<div class="hero"><div class="row sb"><button data-d="-1" aria-label="Предыдущий день">‹</button><span>${fmtD(day)}</span><button data-d="1" aria-label="Следующий день">›</button></div>
    <span class="tag">${{ gain: 'Набор массы', keep: 'Поддержание', cut: 'Сушка' }[s.goal]}</span>
    <h1>${Math.round(tot.k)} <span style="font-size:.5em;color:#a4a4ae">из ${t.kcal} ккал</span></h1>${bar(tot.k, t.kcal)}
    <div class="macro"><div><b>${Math.round(tot.p)}</b>белок / ${t.pr} г</div><div><b>${Math.round(tot.f)}</b>жиры / ${t.fat} г</div><div><b>${Math.round(tot.c)}</b>углев. / ${t.carb} г</div><div><b>${Math.max(0, t.kcal - Math.round(tot.k))}</b>осталось</div></div></div>
  <div class="band">
    <div class="row"><button class="pri" id="search">Найти продукт</button><button id="scan">Штрихкод</button><button id="manual">Вручную</button></div>
    <div class="card"><h3>Съедено</h3><ul class="list">${f.items.map((i, n) => `<li><div><b>${esc(i.n)}</b> ${i.g ? `<span class="muted">${f1(i.g)} г</span>` : ''}<div class="small muted">${Math.round(num(i.k))} ккал · Б ${f1(num(i.p))} · Ж ${f1(num(i.f))} · У ${f1(num(i.c))}</div></div><button class="x" data-del="${n}" aria-label="Удалить">✕</button></li>`).join('') || '<li class="muted">Пока пусто.</li>'}</ul></div>
    ${recentCard()}
    <div class="card"><h3>Как считается норма</h3>
      <p class="small">Основной обмен по Миффлину–Сан Жеору: <b>${Math.round(t.bmr)}</b> ккал × активность ${s.act} = <b>${Math.round(t.tdee)}</b>. ${s.goal === 'keep' ? '' : `${s.goal === 'gain' ? 'Профицит' : 'Дефицит'} ${Math.abs(Math.round(t.adj))} ккал ≈ ${s.goal === 'gain' ? '+' : '−'}${f1((s.rate / 100) * s.w)} кг/нед.`} Белок ${s.goal === 'cut' ? 2.2 : 1.8} г/кг, жиры 25% калорий, остальное — углеводы.</p>
      <p class="ref">Mifflin et al. AJCN 1990 · Morton et al. BJSM 2018 · Iraki et al. Sports 2019 · Helms et al. JISSN 2014</p>
      <p class="small muted">${trendTxt()}</p><button id="prof">Рост, вес и цель</button></div>
    <p class="small muted">Данные о продуктах — Open Food Facts (открытая база, ODbL). Сверяй с этикеткой.</p>
  </div>`;
  $$('[data-d]', el).forEach((b) => (b.onclick = () => { day = addD(day, +b.dataset.d); vFood(el); }));
  $$('[data-del]', el).forEach((b) => (b.onclick = () => { const x = getCopy('f-' + day, { items: [] }); x.items.splice(+b.dataset.del, 1); put('f-' + day, x); vFood(el); }));
  $$('[data-re]', el).forEach((b) => (b.onclick = () => gramsSheet(JSON.parse(b.dataset.re), () => vFood(el))));
  $('#search', el).onclick = () => searchSheet(() => vFood(el));
  $('#scan', el).onclick = () => scanSheet(() => vFood(el));
  $('#manual', el).onclick = () => manualSheet(() => vFood(el));
  $('#prof', el).onclick = () => go('profile');
}

function addItem(it) {
  const x = getCopy('f-' + day, { items: [] });
  x.items.push(it);
  put('f-' + day, x);
}

// Недавние продукты (за 3 недели) + свои
function recentCard() {
  const seen = new Map();
  for (const k of keys('f-').sort().reverse().slice(0, 21)) for (const i of get(k).items || []) if (i.per && !seen.has(i.n)) seen.set(i.n, i);
  for (const c of get('foods', { list: [] }).list || []) if (!seen.has(c[0])) seen.set(c[0], { n: c[0], per: c.slice(1, 5) });
  const list = [...seen.values()].slice(0, 12);
  if (!list.length) return '';
  return `<div class="card"><h3>Недавние и свои</h3><div class="chips">${list.map((i) => `<button class="sm" data-re="${esc(JSON.stringify({ n: i.n, per: i.per }))}">${esc(i.n)}</button>`).join('')}</div></div>`;
}

const fromOff = (p) => {
  const n = p.nutriments || {};
  const kcal = n['energy-kcal_100g'] ?? (n['energy_100g'] ? n['energy_100g'] / 4.184 : null);
  return { n: [p.product_name_ru || p.product_name, p.brands].filter(Boolean).join(' · ') || 'Без названия', per: [kcal, n.proteins_100g, n.fat_100g, n.carbohydrates_100g].map((v) => Math.round(num(v) * 10) / 10), code: p.code, ok: kcal != null };
};

function gramsSheet(food, done) {
  openModal(`<h2 style="padding-right:44px">${esc(food.n)}</h2><p class="small muted">На 100 г: ${f1(food.per[0])} ккал · Б ${f1(food.per[1])} · Ж ${f1(food.per[2])} · У ${f1(food.per[3])}</p>
    <form id="gf"><label>Сколько грамм<input id="gg" inputmode="decimal" required autofocus placeholder="150"></label><p id="gp" class="small"></p>
    <div class="row"><button class="pri" type="submit">Добавить</button>${food.code ? '' : ''}<label class="row small"><input type="checkbox" id="gsave" style="width:22px;min-height:22px"> в мои продукты</label></div></form>`, () => {
    const upd = () => { const g = num($('#gg').value); $('#gp').textContent = g ? `${Math.round(food.per[0] * g / 100)} ккал · Б ${f1(food.per[1] * g / 100)} · Ж ${f1(food.per[2] * g / 100)} · У ${f1(food.per[3] * g / 100)}` : ''; };
    $('#gg').oninput = upd;
    $('#gf').onsubmit = (e) => {
      e.preventDefault();
      const g = num($('#gg').value);
      if (!g) return;
      const m = g / 100;
      addItem({ n: food.n, g, per: food.per, k: food.per[0] * m, p: food.per[1] * m, f: food.per[2] * m, c: food.per[3] * m });
      if ($('#gsave').checked) { const c = getCopy('foods', { list: [] }); c.list = [[food.n, ...food.per, food.code || ''], ...(c.list || []).filter((x) => x[0] !== food.n)]; put('foods', c); }
      closeModal();
      done();
    };
  });
}

function searchSheet(done) {
  openModal(`<h2>Поиск продукта</h2><form id="sf" class="row" style="flex-wrap:nowrap;margin-top:10px"><input id="sq" placeholder="творог, гречка, бренд…" aria-label="Что ищем"><button class="pri" type="submit">Найти</button></form>
    <ul class="list" id="sl"></ul>`, () => {
    const local = (q) => [...(get('foods', { list: [] }).list || []), ...FOODS0].filter((x) => x[0].toLowerCase().includes(q)).map((x) => ({ n: x[0], per: x.slice(1, 5), local: 1, ok: true }));
    const show = (items, note = '') => {
      $('#sl').innerHTML = (note ? `<li class="muted small">${esc(note)}</li>` : '') + items.map((it, i) => `<li><div><b>${esc(it.n)}</b><div class="small muted">${it.ok ? `${f1(it.per[0])} ккал · Б ${f1(it.per[1])} · Ж ${f1(it.per[2])} · У ${f1(it.per[3])} на 100 г` : 'нет данных о калорийности'}${it.local ? ' · из своих' : ''}</div></div>${it.ok ? `<button class="sm pri" data-i="${i}">Выбрать</button>` : ''}</li>`).join('');
      $$('#sl [data-i]').forEach((b) => (b.onclick = () => gramsSheet(items[+b.dataset.i], done)));
    };
    $('#sq').focus();
    $('#sf').onsubmit = async (e) => {
      e.preventDefault();
      const q = $('#sq').value.trim().toLowerCase();
      if (!q) return;
      const loc = local(q);
      show(loc, 'Ищу в Open Food Facts…');
      try {
        const r = await fetch(`${OFF}/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=25&fields=${FIELDS}`);
        const j = await r.json();
        const off = (j.products || []).map(fromOff);
        show([...loc, ...off.filter((x) => x.ok), ...off.filter((x) => !x.ok)], off.length ? '' : 'В базе ничего не нашлось — добавь вручную.');
      } catch (err) { show(loc, 'Нет связи с базой продуктов — показаны только свои.'); }
    };
  });
}

async function byCode(code, done) {
  try {
    const r = await fetch(`${OFF}/api/v2/product/${encodeURIComponent(code)}.json?fields=${FIELDS}`);
    const j = await r.json();
    if (j.status === 1 && j.product) {
      const f = fromOff(j.product);
      if (f.ok) return gramsSheet(f, done);
      toast('В базе нет калорийности — введи с этикетки');
      return manualSheet(done, f.n, code);
    }
  } catch (e) { toast('Нет связи с базой продуктов'); }
  toast('Штрихкод не найден — введи вручную');
  manualSheet(done, '', code);
}

// ---- сканер штрихкода ----
// Распознаём кадр с камеры (полное разрешение, через canvas) библиотекой ZXing (WebAssembly).
// Встроенный BarcodeDetector Chrome на части телефонов ничего не находит — поэтому не полагаемся на него.
let stream = null, scanning = false;
function stopCam() { scanning = false; if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; } }
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];
const validEan = (c) => /^\d{8}$|^\d{12,13}$/.test(c);
function scanSheet(done) {
  const can = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  openModal(`<h2>Штрихкод</h2>${can ? `<div style="position:relative"><video id="cam" playsinline muted></video>
      <div style="position:absolute;left:10%;right:10%;top:35%;bottom:35%;border:3px solid var(--red);border-radius:10px;pointer-events:none"></div></div>
      <p class="small muted" id="cst">Запускаю камеру…</p>` : '<p class="small muted">Камера недоступна — введи цифры штрихкода.</p>'}
    <form id="cf" class="row"><input id="cc" inputmode="numeric" placeholder="цифры под штрихкодом" aria-label="Цифры штрихкода"><button class="pri" type="submit">Найти</button></form>`, async () => {
    $('#cf').onsubmit = (e) => { e.preventDefault(); stopCam(); const c = $('#cc').value.replace(/\D/g, ''); if (c) byCode(c, done); };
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
                return byCode(code, done);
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

function manualSheet(done, name = '', code = '') {
  openModal(`<h2>Добавить вручную</h2><form id="mf">
    <label style="margin-top:10px">Название<input name="n" required value="${esc(name)}"></label>
    <label class="row small" style="margin-top:8px"><input type="checkbox" name="per" ${code ? 'checked' : ''} style="width:22px;min-height:22px"> значения на 100 г (с этикетки) — тогда укажи граммы</label>
    <div class="grid2" style="margin-top:8px"><label>Ккал<input name="k" inputmode="decimal" required></label><label>Граммы<input name="g" inputmode="decimal"></label>
      <label>Белки, г<input name="p" inputmode="decimal"></label><label>Жиры, г<input name="f" inputmode="decimal"></label><label>Углеводы, г<input name="c" inputmode="decimal"></label></div>
    <label class="row small" style="margin-top:8px"><input type="checkbox" name="save" style="width:22px;min-height:22px"> сохранить в мои продукты</label>
    <div class="row" style="margin-top:10px"><button class="pri" type="submit">Добавить</button></div></form>`, () => {
    $('#mf').onsubmit = (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const n = String(f.get('n')).trim();
      const v = ['k', 'p', 'f', 'c'].map((x) => num(f.get(x)));
      const g = num(f.get('g'));
      if (f.get('per')) {
        if (!g) { toast('Укажи граммы'); return; }
        const m = g / 100;
        addItem({ n, g, per: v, k: v[0] * m, p: v[1] * m, f: v[2] * m, c: v[3] * m });
        if (f.get('save')) { const c = getCopy('foods', { list: [] }); c.list = [[n, ...v, code], ...(c.list || []).filter((x) => x[0] !== n)]; put('foods', c); }
      } else {
        addItem({ n, g: g || null, k: v[0], p: v[1], f: v[2], c: v[3] });
        if (f.get('save') && g) { const m = 100 / g; const per = v.map((x) => Math.round(x * m * 10) / 10); const c = getCopy('foods', { list: [] }); c.list = [[n, ...per, code], ...(c.list || []).filter((x) => x[0] !== n)]; put('foods', c); }
      }
      closeModal();
      done();
    };
  });
}
