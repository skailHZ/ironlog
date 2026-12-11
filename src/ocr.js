// Распознавание КБЖУ с фото этикетки. Работает на телефоне (Tesseract, русский язык), фото никуда не отправляется.
// Файлы движка и языка лежат в public/ocr (~10 МБ), скачиваются при первом использовании и кэшируются.
const B = ((import.meta.env && import.meta.env.BASE_URL) || '/') + 'ocr/';
let workerP = null;
let progress = () => {};

async function getWorker() {
  if (!workerP) {
    workerP = (async () => {
      const { createWorker } = await import('tesseract.js');
      return createWorker('rus', 1, {
        workerPath: B + 'worker.min.js', corePath: B, langPath: B, gzip: true,
        logger: (m) => progress(m),
      });
    })();
    workerP.catch(() => { workerP = null; });
  }
  return workerP;
}

// Уменьшаем фото до ~1600 px и делаем ч/б с контрастом — так распознаётся точнее и быстрее
async function prepare(file) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const ctx = c.getContext('2d');
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  const d = ctx.getImageData(0, 0, c.width, c.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    let g = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2];
    g = Math.max(0, Math.min(255, (g - 128) * 1.5 + 128));
    p[i] = p[i + 1] = p[i + 2] = g;
  }
  ctx.putImageData(d, 0, 0);
  return c;
}

// Разбор текста этикетки → { k, p, f, c } на 100 г (что нашлось)
export function parseLabel(raw) {
  const t = raw.toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/(\d)[,](\d)/g, '$1.$2')
    .replace(/(\d)\s+[.,]\s*(\d)/g, '$1.$2')
    .replace(/[|]/g, ' ');
  const N = '(\\d{1,3}(?:\\.\\d{1,2})?)';
  const grab = (re) => { const m = t.match(re); return m ? parseFloat(m[1]) : null; };
  const out = {};
  out.p = grab(new RegExp('бел[а-я]*[^\\d]{0,25}?' + N));
  out.f = grab(new RegExp('жир[а-я]*[^\\d]{0,25}?' + N));
  out.c = grab(new RegExp('углевод[а-я]*[^\\d]{0,25}?' + N));
  let k = grab(new RegExp(N + '\\s*к\\s*кал')) ?? grab(new RegExp('к\\s*кал[^\\d]{0,6}' + N));
  if (k == null) {
    const kj = grab(new RegExp('(\\d{2,4}(?:\\.\\d)?)\\s*к\\s*дж'));
    if (kj != null) k = Math.round(kj / 4.184);
  }
  out.k = k;
  // отсекаем явный мусор
  for (const x of ['p', 'f', 'c']) if (out[x] != null && out[x] > 100) out[x] = null;
  if (out.k != null && (out.k > 950 || out.k < 1)) out.k = null;
  // калорий нет, но есть БЖУ — считаем
  if (out.k == null && out.p != null && out.f != null && out.c != null) { out.k = Math.round(out.p * 4 + out.f * 9 + out.c * 4); out.kCalc = true; }
  // проверка: ккал ≈ 4Б + 9Ж + 4У
  if (out.k != null && out.p != null && out.f != null && out.c != null) {
    const est = out.p * 4 + out.f * 9 + out.c * 4;
    out.suspicious = est > 0 && Math.abs(est - out.k) / out.k > 0.25;
  }
  return out;
}

export async function recognize(file, onProgress) {
  progress = (m) => {
    if (!onProgress) return;
    if (m.status === 'recognizing text') onProgress('Распознаю текст… ' + Math.round(m.progress * 100) + '%');
    else if (/loading|initializ/.test(m.status)) onProgress('Загружаю распознавание (первый раз ~10 МБ)…');
  };
  const [w, img] = await Promise.all([getWorker(), prepare(file)]);
  const { data } = await w.recognize(img);
  return { text: data.text, ...parseLabel(data.text) };
}
