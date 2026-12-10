import { esc, openModal } from '../ui.js';
import { ex } from '../calc.js';
import { MUSCLES } from '../lib.js';

// Лист с техникой упражнения. 3D-модель появится здесь на этапе 2.
export function exSheet(id) {
  const e = ex(id);
  const m = (a, c) => (a || []).map((x) => `<span class="chip ${c}">${esc(MUSCLES[x] || x)}</span>`).join('');
  openModal(`<h2 style="padding-right:44px">${esc(e.n)}</h2>
    <div class="chips">${m(e.prim, 'r')}${m(e.sec, 'b')}</div>
    <p class="small muted" style="margin:0">Красным — основные мышцы, синим — помогают.</p>
    ${e.how && e.how.length ? `<h3 style="margin-top:14px">Как делать</h3><ol class="steps">${e.how.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}
    ${e.err && e.err.length ? `<h3>Ошибки</h3><ul>${e.err.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
    ${e.lever ? `<div class="card" style="border-color:var(--red)"><h3>Под длинные рычаги</h3><p style="margin:6px 0 0">${esc(e.lever)}</p></div>` : ''}
    ${e.note ? `<p>${esc(e.note)}</p>` : ''}
    <p class="small muted">Анатомическая 3D-модель с анимацией упражнения — следующий этап.</p>`);
}
