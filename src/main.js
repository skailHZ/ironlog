import './style.css';
import * as store from './store.js';
import './backup.js';
import { $, $$, esc, closeModal } from './ui.js';
import { vToday } from './views/today.js';
import { vProgress } from './views/progress.js';
import { vProgram } from './views/program.js';
import { vFood } from './views/food.js';
import { vSupps } from './views/supps.js';
import { vProfile } from './views/profile.js';
import { programs } from './calc.js';

const V = { today: vToday, progress: vProgress, program: vProgram, food: vFood, supps: vSupps, profile: vProfile };
let view = 'today';

export function go(v, opts) {
  if (!V[v]) v = 'today';
  view = v;
  $$('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
  if (location.hash !== '#' + v) history.replaceState(null, '', '#' + v);
  render(opts);
  scrollTo(0, 0);
}
export function render(opts) {
  if (!store.status.user) return vAuth();
  if (!programs().length && view !== 'program' && view !== 'profile') view = 'program';
  $$('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.v === view));
  $('#nav').hidden = false;
  $('#me').hidden = false;
  V[view]($('#app'), opts || {});
}

// Регистрация новых пользователей скрыта: приложение пока личное (на сервере её тоже нужно выключить)
const ALLOW_SIGNUP = false;
const SYNC = { ok: 'облако ✓', sync: 'синхронизация…', offline: 'офлайн', error: 'нет связи', nodb: 'нет таблицы в базе', perm: 'нет прав к таблице' };
function syncLabel() {
  const s = $('#sync');
  s.textContent = store.status.user ? SYNC[store.status.state] || '' : '';
  s.className = ['error', 'nodb', 'perm'].includes(store.status.state) ? 'err' : '';
}

function vAuth(mode = 'in', msg = '') {
  $('#nav').hidden = true;
  $('#me').hidden = true;
  $('#app').innerHTML = `<div class="hero"><h1>Дневник силы и армрестлинга</h1><p>Программы, журнал подходов и расчёт веса на следующую тренировку. Данные хранятся в облаке и доступны с любого устройства.</p></div>
  <div class="band auth"><form class="card" id="af">
    <h2>${mode === 'up' ? 'Регистрация' : mode === 'reset' ? 'Сброс пароля' : 'Вход'}</h2>
    <label style="margin-top:12px">Почта<input type="email" name="email" autocomplete="email" required></label>
    ${mode !== 'reset' ? `<label style="margin-top:8px">Пароль (от 6 символов)<input type="password" name="pw" minlength="6" autocomplete="${mode === 'up' ? 'new-password' : 'current-password'}" required></label>` : ''}
    <p class="small ${msg.startsWith('!') ? 'err' : 'muted'}" id="amsg">${esc(msg.replace(/^!/, ''))}</p>
    <button class="pri" type="submit" style="width:100%">${mode === 'up' ? 'Создать аккаунт' : mode === 'reset' ? 'Прислать ссылку' : 'Войти'}</button>
    <div class="row sb" style="margin-top:10px">
      ${mode === 'in' ? `${ALLOW_SIGNUP ? '<button type="button" data-m="up">Регистрация</button>' : ''}<button type="button" data-m="reset">Забыл пароль</button>` : '<button type="button" data-m="in">У меня есть аккаунт</button>'}
    </div></form></div>`;
  $$('[data-m]').forEach((b) => (b.onclick = () => vAuth(b.dataset.m)));
  $('#af').onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const email = String(f.get('email')).trim(), pw = String(f.get('pw') || '');
    $('#amsg').textContent = '…';
    let r;
    if (mode === 'up') r = await store.signUp(email, pw);
    else if (mode === 'reset') r = await store.resetPw(email);
    else r = await store.signIn(email, pw);
    if (r.error) return vAuth(mode, '!' + ruErr(r.error.message));
    if (mode === 'up' && !r.data.session) return vAuth('in', 'Письмо отправлено. Открой ссылку из письма на этом устройстве, потом войди.');
    if (mode === 'reset') return vAuth('in', 'Если такая почта есть, письмо со ссылкой отправлено.');
  };
}
const ruErr = (m) => ({ 'Invalid login credentials': 'Неверная почта или пароль', 'Email not confirmed': 'Почта не подтверждена — открой ссылку из письма', 'User already registered': 'Такой аккаунт уже есть', 'Signups not allowed for this instance': 'Регистрация закрыта' }[m] || m);

// Восстановление пароля по ссылке из письма
store.sb.auth.onAuthStateChange((ev) => {
  if (ev === 'PASSWORD_RECOVERY') {
    const pw = window.prompt('Новый пароль (от 6 символов):');
    if (pw && pw.length >= 6) store.sb.auth.updateUser({ password: pw });
  }
});

store.onChange((why) => {
  syncLabel();
  if (why === 'login' || why === 'logout') go(location.hash.slice(1) || 'today');
  if (why === 'pull') {
    const a = document.activeElement;
    if (!(a && a.matches('input,select,textarea')) && $('#modal').hidden) render();
  }
});

$$('#nav button').forEach((b) => (b.onclick = () => go(b.dataset.v)));
// Текст интерфейса не копируется и не выделяется (в полях ввода — можно)
const editable = (t) => t && t.closest && t.closest('input,textarea,select,[contenteditable]');
for (const ev of ['copy', 'cut', 'contextmenu', 'selectstart', 'dragstart']) document.addEventListener(ev, (e) => { if (!editable(e.target)) e.preventDefault(); });
$('#me').onclick = () => go('profile');
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal' || e.target.closest('.close')) closeModal(); });
addEventListener('hashchange', () => { const h = location.hash.slice(1); if (V[h] && h !== view) go(h); });
view = V[location.hash.slice(1)] ? location.hash.slice(1) : 'today';
store.init().then(() => { syncLabel(); render(); });
