import { $, esc, openModal } from '../ui.js';
import { ex } from '../calc.js';
import { MUSCLES } from '../lib.js';

// Лист с техникой упражнения: 3D-анатомия (лениво), мышцы, шаги, ошибки.
const IN_MODEL = ['pec', 'lat', 'deltA', 'deltP', 'biceps', 'brachialis', 'triceps', 'brachiorad', 'pronT', 'supin', 'flexors', 'extensors', 'fingers', 'thumb', 'traps', 'core', 'abs', 'obliques'];
const HAS3D = (e) => (e.prim || []).some((k) => IN_MODEL.includes(k));
export function exSheet(id) {
  const e = ex(id);
  const m = (a, c) => (a || []).map((x) => `<span class="chip ${c}">${esc(MUSCLES[x] || x)}</span>`).join('');
  openModal(`<h2 style="padding-right:44px">${esc(e.n)}</h2>
    ${HAS3D(e) ? `<div class="a3d" id="a3d"><span class="small muted" id="a3dmsg">Загружаю 3D-модель…</span></div>
      <div class="row" style="margin-top:6px" id="a3dctl" hidden><button class="sm" id="a3dp">Пауза</button><button class="sm" id="a3ds">Медленно</button><span class="small muted" style="flex:1;text-align:right">крути пальцем</span></div>
      <p class="small muted" id="a3dnote" style="margin:4px 0 0"></p>` : ''}
    <div class="chips">${m(e.prim, 'r')}${m(e.sec, 'b')}</div>
    <p class="small muted" style="margin:0">Красным — основные мышцы, синим — помогают.</p>
    ${e.how && e.how.length ? `<h3 style="margin-top:14px">Как делать</h3><ol class="steps">${e.how.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}
    ${e.err && e.err.length ? `<h3>Ошибки</h3><ul>${e.err.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
    ${e.lever ? `<div class="card" style="border-color:var(--red)"><h3>Под длинные рычаги</h3><p style="margin:6px 0 0">${esc(e.lever)}</p></div>` : ''}
    ${e.note ? `<p>${esc(e.note)}</p>` : ''}
    ${HAS3D(e) ? '<p class="small muted" style="font-size:12px">3D: Z-Anatomy, BodyParts3D (DBCLS) — CC BY-SA 4.0. Модель правой руки; анимации пока есть не у всех упражнений.</p>' : ''}`, () => { if (HAS3D(e)) show3d(id, e); });
}

async function show3d(id, e) {
  const box = $('#a3d');
  try {
    const A = await import('../anat3d.js');
    if (!box.isConnected) return;
    const anim = A.ANIMS[id];
    const v = await A.mount(box, { exId: id, prim: e.prim, sec: e.sec });
    $('#a3dmsg') && $('#a3dmsg').remove();
    const note = $('#a3dnote');
    if (anim) {
      note.textContent = anim.note + ' Светятся в момент сокращения: ' + anim.hot.map(A.ruName).filter(Boolean).join(', ') + '.';
      $('#a3dctl').hidden = false;
      $('#a3dp').onclick = (ev) => { ev.target.textContent = v.toggle() ? 'Дальше' : 'Пауза'; };
      let slow = false;
      $('#a3ds').onclick = (ev) => { slow = !slow; v.speed(slow ? 0.25 : 0.6); ev.target.textContent = slow ? 'Обычно' : 'Медленно'; };
    } else note.textContent = 'Анимации этого упражнения пока нет — подсвечены рабочие мышцы (что есть в модели руки и корпуса).';
  } catch (err) {
    const msg = $('#a3dmsg');
    if (msg) msg.textContent = 'Не удалось загрузить 3D (' + (err && err.message ? err.message : 'ошибка') + '). Нужен интернет при первом открытии.';
  }
}
