// IronLog: оценка КБЖУ еды нейросетью Google Gemini по тексту («шашлык свиной, 5 кусков») и/или фото тарелки.
// Вызывается только вошедшим пользователем (Authorization: Bearer <токен входа>).
// Секреты функции: GEMINI_API_KEY (свой ключ из Google AI Studio), необязательно GEMINI_MODEL.
// SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY даёт Supabase.
import { createClient } from 'npm:@supabase/supabase-js@2';

const SB_URL = Deno.env.get('SUPABASE_URL')!;
const SB_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const GKEY = Deno.env.get('GEMINI_API_KEY') || '';
// Названия моделей — из документации Google (aistudio.google.com/docs/models). Flash-Lite бесплатна и быстрая.
const MODEL = Deno.env.get('GEMINI_MODEL') || 'gemini-3.5-flash-lite';
// Запасная: если основная перегружена (503/429), не ответила вовремя или недоступна (404)
const FALLBACK = Deno.env.get('GEMINI_FALLBACK') || 'gemini-3.1-flash-lite';
const DAY_LIMIT = 60; // запросов в сутки на пользователя
const db = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });

const ORIGINS = ['https://skailhz.github.io', 'http://localhost:5173'];
const cors = (req: Request) => {
  const o = req.headers.get('origin') || '';
  return { 'Access-Control-Allow-Origin': ORIGINS.includes(o) ? o : ORIGINS[0], 'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info', Vary: 'Origin' };
};

const PROMPT = `Ты нутрициолог. Оцени, что съел человек, по его описанию и/или фото. Для каждого отдельного продукта или блюда верни:
n — название по-русски; g — сколько грамм съедено (если указано количество в штуках/кусках/ложках — переведи в граммы по типичному весу и напиши это в note);
kcal, p, f, c — калории, белки, жиры, углеводы НА 100 г этого продукта в готовом виде (типичные значения для российской кухни, если не указано иное);
note — коротко, какие допущения сделаны (вес куска, способ приготовления, жирность).
Если вес неясен — бери типичную порцию и прямо скажи об этом в note. Не занижай порции. Масло, соусы и маринад указывай отдельной позицией, если они явно есть.
Если на фото нет еды или описание не про еду — верни пустой список items и объясни в comment.`;

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    items: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
      n: { type: 'STRING' }, g: { type: 'NUMBER' }, kcal: { type: 'NUMBER' }, p: { type: 'NUMBER' }, f: { type: 'NUMBER' }, c: { type: 'NUMBER' }, note: { type: 'STRING' },
    }, required: ['n', 'g', 'kcal', 'p', 'f', 'c'] } },
    comment: { type: 'STRING' },
  },
  required: ['items'],
};

const clamp = (v: unknown, lo: number, hi: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n * 10) / 10)) : 0; };

Deno.serve(async (req) => {
  const H = cors(req);
  const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...H, 'Content-Type': 'application/json' } });
  if (req.method === 'OPTIONS') return new Response('ok', { headers: H });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  try {
    const auth = req.headers.get('authorization') || '';
    if (!auth.startsWith('Bearer ')) return json({ error: 'auth' }, 401);
    const { data: u, error } = await db.auth.getUser(auth.slice(7));
    if (error || !u?.user) return json({ error: 'auth' }, 401);
    if (!GKEY) return json({ error: 'nokey', msg: 'На сервере не задан GEMINI_API_KEY.' }, 503);

    const body = await req.json().catch(() => ({}));
    const text = String(body.text || '').slice(0, 1000).trim();
    const img = typeof body.image === 'string' ? body.image : '';
    if (!text && !img) return json({ error: 'empty', msg: 'Опиши еду или приложи фото.' }, 400);
    if (img && (img.length > 2_000_000 || !/^[A-Za-z0-9+/=]+$/.test(img))) return json({ error: 'image', msg: 'Фото слишком большое или повреждено.' }, 400);

    // суточный лимит
    const uid = u.user.id;
    const today = new Date().toISOString().slice(0, 10);
    const { data: row } = await db.from('docs').select('data').eq('user_id', uid).eq('key', 'ai-use').maybeSingle();
    const used = row?.data?.d === today ? Number(row.data.n) || 0 : 0;
    if (used >= DAY_LIMIT) return json({ error: 'limit', msg: `Лимит ${DAY_LIMIT} запросов в сутки исчерпан.` }, 429);
    await db.from('docs').upsert({ user_id: uid, key: 'ai-use', data: { d: today, n: used + 1 } }, { onConflict: 'user_id,key' });

    const parts: unknown[] = [{ text: PROMPT + (text ? `\n\nОписание: ${text}` : '\n\nОписания нет, оцени по фото.') }];
    if (img) parts.push({ inline_data: { mime_type: 'image/jpeg', data: img } });
    const payload = JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { temperature: 0.2, responseMimeType: 'application/json', responseSchema: SCHEMA } });
    const call = async (model: string, ms: number) => {
      const ac = new AbortController();
      const t = setTimeout(() => ac.abort(), ms);
      try {
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
          method: 'POST', signal: ac.signal, headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GKEY }, body: payload,
        });
        return { model, status: r.status, ok: r.ok, j: await r.json().catch(() => ({})) };
      } catch (_e) {
        return { model, status: 504, ok: false, j: { error: { message: 'Нейросеть не ответила вовремя.' } } };
      } finally { clearTimeout(t); }
    };
    // основная модель → при перегрузке/тайм-ауте/404 запасная → ещё раз основная
    let res = await call(MODEL, 15000);
    for (const m of [FALLBACK, MODEL]) {
      if (res.ok || ![404, 429, 500, 503, 504].includes(res.status)) break;
      res = await call(m, 15000);
    }
    const j = res.j;
    if (!res.ok) return json({ error: 'gemini', status: res.status, msg: res.status === 503 || res.status === 429 ? 'Нейросеть Google сейчас перегружена — попробуй через минуту.' : (j?.error?.message || 'Нейросеть не ответила.') }, 502);
    const out = JSON.parse(j?.candidates?.[0]?.content?.parts?.[0]?.text || '{}');
    const items = (Array.isArray(out.items) ? out.items : []).slice(0, 20).map((i: any) => ({
      n: String(i.n || 'Блюдо').slice(0, 80), g: clamp(i.g, 0, 3000), kcal: clamp(i.kcal, 0, 950), p: clamp(i.p, 0, 100), f: clamp(i.f, 0, 100), c: clamp(i.c, 0, 100), note: String(i.note || '').slice(0, 200),
    }));
    return json({ items, comment: String(out.comment || '').slice(0, 300), model: res.model });
  } catch (e) {
    return json({ error: 'server', msg: String((e as Error)?.message || e) }, 500);
  }
});
