/* Reading a team's practice schedule from a picture (or a pasted WhatsApp message) with Workers AI.
 * The parent always reviews the result before anything is saved, so this only has to be good, not perfect.
 * Every read is logged (counts only) so we can see, over time, which schedules read well and which don't. */

export const PR_MODELS = ['@cf/meta/llama-4-scout-17b-16e-instruct', '@cf/google/gemma-3-12b-it', '@cf/mistralai/mistral-small-3.1-24b-instruct'];
const HM = /^([01]?\d|2[0-3]):[0-5]\d$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const pad = t => t.length === 4 ? '0' + t : t;
const dowOf = s => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };

const SYS = `You read the schedule of a youth basketball team in Israel. It is either a picture (usually a monthly calendar table, often a screenshot of a spreadsheet, in Hebrew) or a text message.
Return ONLY one JSON object, no prose, in this shape:
{"title":"the schedule's own title, e.g. the team or age group and month, as written","items":[{"date":"YYYY-MM-DD","dow":0,"type":"practice","start":"HH:MM","end":"HH:MM","meet":"","home":null,"label":"","marked":false}]}
Rules:
- One item per calendar cell that has something in it. Empty cells: no item.
- type "practice": a time range in a cell, like 15:00-16:30 (start 15:00, end 16:30). A single time with no range: start only.
- type "game": a cell mentioning a game (משחק, משחק בית, משחק חוץ). "נפגשים ב 15:50" or "נפגשים ב- 15:50" is the meeting time: put it in "meet". home: true for משחק בית, false for משחק חוץ, null if not said.
- type "off": a holiday or a day without practice written in the cell (e.g. שבועות, חנוכה, פסח, אין אימון). Put the text in "label".
- "marked": true when the cell has a background color different from the other cells (highlighted).
- "dow": the weekday of the column the cell is in, 0=ראשון (Sunday) ... 6=שבת (Saturday).
- The month and year come from the title (e.g. "מאי-26" is May 2026, "דצמבר" is December). In a monthly calendar the day numbers increase; when they restart at 1 in the last rows, those days belong to the next month.
- If the year is not written, use the year that makes the month the nearest one from today (today is TODAY).
- For a text message with a weekly pattern and no dates (e.g. "אימונים בימי א׳ וה׳ 18:00-19:30"), return practice items for the next 4 weeks starting today.
- Never invent items. Copy times exactly as written. Times are 24-hour HH:MM.`;

function extractJSON(s) {
  if (s && typeof s === 'object') return s;
  s = String(s || ''); const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; }
}

/** Clean what the model said into practices / games / days off, flagging anything the parent should look at. */
export function normalize(raw, today, anyDate) {
  const out = { title: String(raw?.title || '').slice(0, 60), practices: [], games: [], off: [] }, seen = new Set();
  const lo = new Date(Date.parse(today) - 45 * 864e5).toISOString().slice(0, 10), hi = new Date(Date.parse(today) + 120 * 864e5).toISOString().slice(0, 10);
  for (const it of Array.isArray(raw?.items) ? raw.items.slice(0, 90) : []) {
    const date = String(it?.date || ''); if (!DAY.test(date) || (!anyDate && (date < lo || date > hi))) continue;
    const flags = [];
    if (Number.isInteger(it.dow) && it.dow >= 0 && it.dow <= 6 && it.dow !== dowOf(date)) flags.push('dow');
    if (it.marked === true) flags.push('marked');
    if (it.type === 'off') { out.off.push({ date, label: String(it.label || '').slice(0, 30) }); continue; }
    if (it.type === 'game') {
      const meet = HM.test(String(it.meet || '').trim()) ? pad(String(it.meet).trim()) : '';
      out.games.push({ date, meet, home: it.home === true ? true : it.home === false ? false : null }); continue;
    }
    const start = HM.test(String(it.start || '').trim()) ? pad(String(it.start).trim()) : '', end = HM.test(String(it.end || '').trim()) ? pad(String(it.end).trim()) : '';
    if (!start) flags.push('time');
    if (start && end && end <= start) flags.push('time');
    const k = date + start; if (seen.has(k)) continue; seen.add(k);
    out.practices.push({ date, start, end: end > start ? end : '', flags: [...new Set(flags)] });
  }
  out.practices.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  out.games.sort((a, b) => a.date.localeCompare(b.date)); out.off.sort((a, b) => a.date.localeCompare(b.date));
  return out;
}

/** POST /api/prac-read  {device, image?: "data:image/jpeg;base64,...", text?, keep?, report?, team?, model?} */
export async function pracRead(env, b, isAdmin, today) {
  if (!env.AI) return { status: 503, error: 'ai' };
  if (!/^[a-f0-9-]{36}$/.test(b.device || '')) return { status: 400, error: 'device' };
  const img = typeof b.image === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(b.image) ? b.image : '';
  const text = typeof b.text === 'string' ? b.text.trim().slice(0, 3000) : '';
  if (!img && text.length < 8) return { status: 400, error: 'empty' };
  if (img.length > 3.2e6) return { status: 413, error: 'big' };
  const rk = 'pr:' + b.device + ':' + today, n = +(await env.KV.get(rk) || 0);
  if (n >= 15 && !isAdmin) return { status: 429, error: 'limit' };
  await env.KV.put(rk, String(n + 1), { expirationTtl: 2 * 86400 });

  const model = isAdmin && PR_MODELS.includes(b.model) ? b.model : PR_MODELS[0];
  const user = img ? [{ type: 'text', text: 'Read this schedule.' }, { type: 'image_url', image_url: { url: img } }] : 'Read this schedule message:\n' + text;
  const t0 = Date.now(); let raw = null, err = '';
  try {
    const r = await env.AI.run(model, { messages: [{ role: 'system', content: SYS.replace('TODAY', today) }, { role: 'user', content: user }], max_tokens: 3000, temperature: 0 });
    raw = extractJSON(r?.response ?? r?.choices?.[0]?.message?.content ?? r);
    if (!raw) err = 'parse';
  } catch (e) { err = String(e?.message || e).slice(0, 120); }
  const dbg = isAdmin && b.debug, res = raw ? normalize(raw, today, dbg) : null, ms = Date.now() - t0;
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const log = { id, ts: Date.now(), kind: img ? 'img' : 'text', model: model.split('/').pop(), ms, err,
    p: res?.practices.length || 0, g: res?.games.length || 0, o: res?.off.length || 0, f: res ? res.practices.filter(x => x.flags.length).length : 0, title: res?.title || '' };
  const list = JSON.parse(await env.KV.get('preads') || '[]'); list.push(log); await env.KV.put('preads', JSON.stringify(list.slice(-300)));
  if (img && (b.keep || b.report)) await env.KV.put('pimg:' + id, img, { expirationTtl: 60 * 86400, metadata: { report: !!b.report } });
  if (!res) return { status: 502, error: err || 'read', id };
  return { status: 200, id, ...res, model: log.model, ms, ...(dbg ? { raw } : {}) };
}

/** POST /api/prac-read-done  {id, added, edited, removed, keep, report, image?} — how the parent's review went, for learning. */
export async function pracReadDone(env, b) {
  const id = String(b.id || ''); if (!/^[a-z0-9]{6,16}$/.test(id)) return { status: 400 };
  const list = JSON.parse(await env.KV.get('preads') || '[]'), e = list.find(x => x.id === id);
  if (!e) return { status: 404 };
  const num = v => Math.max(0, Math.min(99, Number(v) | 0));
  Object.assign(e, { added: num(b.added), edited: num(b.edited), removed: num(b.removed), report: !!b.report, kept: !!(b.keep || b.report) });
  await env.KV.put('preads', JSON.stringify(list));
  const img = typeof b.image === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(b.image) && b.image.length < 3.2e6 ? b.image : '';
  if (img && (b.keep || b.report)) await env.KV.put('pimg:' + id, img, { expirationTtl: 60 * 86400, metadata: { report: !!b.report } });
  return { status: 200 };
}
