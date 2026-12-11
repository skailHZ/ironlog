// Мелкие помощники интерфейса.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);

// Простая линия на SVG по реальным пикселям
export function drawLine(svg, vals, labels, unit = '') {
  const draw = () => {
    const W = svg.clientWidth, H = svg.clientHeight;
    if (!W || !vals.length) return;
    const mn = Math.min(...vals), mx = Math.max(...vals), pad = mx - mn || 1;
    const x = (i) => 14 + (i * (W - 28)) / Math.max(1, vals.length - 1);
    const y = (v) => H - 26 - ((v - mn + pad * 0.1) / (pad * 1.2)) * (H - 50);
    const f = (v) => (Math.round(v * 10) / 10).toLocaleString('ru-RU');
    svg.innerHTML = `<polyline fill="none" stroke="var(--red)" stroke-width="3" stroke-linejoin="round" points="${vals.map((v, i) => x(i) + ',' + y(v)).join(' ')}"/>
      ${vals.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="4" fill="var(--red)"/>`).join('')}
      <text x="${x(vals.length - 1)}" y="${y(vals.at(-1)) - 10}" text-anchor="end" fill="currentColor" font-size="14" font-weight="600">${f(vals.at(-1))}${esc(unit)}</text>
      <text x="${x(0)}" y="${y(vals[0]) - 10}" fill="var(--mute)" font-size="13">${f(vals[0])}</text>
      <text x="14" y="${H - 4}" fill="var(--mute)" font-size="13">${esc(labels[0])}</text>
      <text x="${W - 14}" y="${H - 4}" text-anchor="end" fill="var(--mute)" font-size="13">${esc(labels.at(-1))}</text>`;
  };
  draw();
  const ro = new ResizeObserver(draw);
  ro.observe(svg);
}

// Нижний лист (модалка)
export function openModal(html, bind) {
  const m = $('#modal');
  $('#mbody').innerHTML = html;
  m.hidden = false;
  document.body.style.overflow = 'hidden';
  if (bind) bind($('#mbody'));
}
export function closeModal() {
  $('#modal').hidden = true;
  document.body.style.overflow = '';
  $('#mbody').innerHTML = '';
}

// Таймер отдыха. Вибрация — настройка этого телефона (не синхронизируется)
let tInt = null;
export const vibOn = () => localStorage.getItem('il:vib') !== '0';
export const setVib = (on) => localStorage.setItem('il:vib', on ? '1' : '0');
const vibBtn = () => `<button data-t="vib" aria-label="${vibOn() ? 'Выключить вибрацию' : 'Включить вибрацию'}" aria-pressed="${vibOn()}" title="Вибрация">${vibOn() ? '📳' : '🔕'}</button>`;
export function startTimer(sec) {
  const el = $('#timer');
  clearInterval(tInt);
  const end = Date.now() + sec * 1000;
  const tick = () => {
    const left = Math.max(0, Math.round((end - Date.now()) / 1000));
    el.innerHTML = `<span>Отдых ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}</span><button data-t="+30">+30 с</button>${vibBtn()}<button data-t="stop">✕</button>`;
    if (!left) {
      clearInterval(tInt);
      if (vibOn()) try { navigator.vibrate && navigator.vibrate([300, 150, 300]); } catch (e) {}
      el.innerHTML = `<span>Подход!</span>${vibBtn()}<button data-t="stop">OK</button>`;
    }
  };
  el.hidden = false;
  el.onclick = (e) => {
    const t = e.target.dataset.t;
    if (t === 'stop') { clearInterval(tInt); el.hidden = true; }
    if (t === 'vib') { setVib(!vibOn()); e.target.outerHTML = vibBtn(); toast(vibOn() ? 'Вибрация включена' : 'Вибрация выключена'); }
    if (t === '+30') startTimer(Math.max(0, Math.round((end - Date.now()) / 1000)) + 30);
  };
  tick();
  tInt = setInterval(tick, 500);
}

export function toast(msg) {
  const t = document.createElement('div');
  t.textContent = msg;
  t.style.cssText = 'position:fixed;left:50%;top:70px;transform:translateX(-50%);background:#17171b;color:#fff;padding:10px 16px;border-radius:10px;z-index:20;font-size:15px;max-width:90vw';
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}

// Пояснение по кнопке «?» — раскрывается на месте, не загромождая экран
export const hint = (html, label = 'Пояснение') => `<details class="hint"><summary aria-label="${label}">?</summary><div class="hintbox">${html}</div></details>`;

// Круглая кнопка «+» внизу справа: открывает список действий
export function fab(el, title, actions) {
  const b = document.createElement('button');
  b.className = 'fab'; b.type = 'button'; b.setAttribute('aria-label', title); b.textContent = '+';
  b.onclick = () => openModal(`<h2>${esc(title)}</h2><div class="acts">${actions.map(([t], i) => `<button data-a="${i}">${esc(t)}</button>`).join('')}</div>`, () => {
    $$('#mbody [data-a]').forEach((x) => (x.onclick = () => { closeModal(); actions[+x.dataset.a][1](); }));
  });
  const sp = document.createElement('div'); sp.style.height = '64px'; // чтобы «+» не закрывал последний пункт
  el.appendChild(sp);
  el.appendChild(b);
}
