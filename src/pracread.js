/* Reading a team's practice schedule from a picture (or a pasted WhatsApp message) with Workers AI.
 * The parent always reviews the result before anything is saved, so this only has to be good, not perfect.
 * Every read is logged (counts only) so we can see, over time, which schedules read well and which don't. */

export const PR_MODELS = ['@cf/mistralai/mistral-small-3.1-24b-instruct', '@cf/meta/llama-4-scout-17b-16e-instruct', '@cf/meta/llama-3.2-11b-vision-instruct'];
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


const SYS_GRID = `You copy a monthly calendar table (a picture, in Hebrew, written right-to-left) into JSON, cell by cell. Do not interpret it, only copy.
Return ONLY one JSON object, no prose:
{"title":"the title text above the table, exactly","header":["the day names in the header row, in order from the RIGHT edge to the LEFT edge"],"weeks":[{"nums":["day numbers of this week's row, from RIGHT to LEFT, \"\" when a cell has no number"],"cells":["the text inside each cell under those numbers, from RIGHT to LEFT, \"\" when empty"],"colored":[false]}]}
Rules:
- Go from the RIGHT edge of the table to the LEFT edge. The first item of every list is the rightmost column.
- Every list in a week has exactly one entry per column, the same number of entries as "header".
- "cells" holds the text written under the day number in the same column (times like 15:00-16:30, words like משחק חוץ נפגשים ב 15:50, holiday names). Join lines with a space.
- "colored": true when that cell has a background color (e.g. yellow or blue), else false.
- Copy numbers and times exactly as written.`;

const HEB_DOW = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const MONTHS = { 'ינו': 1, 'פבר': 2, 'מרץ': 3, 'מרס': 3, 'אפר': 4, 'מאי': 5, 'יונ': 6, 'יול': 7, 'אוג': 8, 'ספט': 9, 'אוק': 10, 'נוב': 11, 'דצמ': 12 };
const TR = /(\d{1,2}[:.]\d{2})\s*[-–—]\s*(\d{1,2}[:.]\d{2})/;
const OFF = /שבועות|חנוכה|פסח|סוכות|ראש השנה|כיפור|פורים|חופש|אין אימון|בוטל|חג/;
const hmFix = t => pad(t.replace('.', ':'));
/** Turn a copied grid into dated items ourselves: the day number in each cell decides the date, so the model never has to. */
export function gridToItems(g, today) {
  const title = String(g?.title || ''), hdr = Array.isArray(g?.header) ? g.header.map(String) : [];
  let month = 0, year = 0; for (const [k, v] of Object.entries(MONTHS)) if (title.includes(k)) { month = v; break; }
  const ym = title.match(/(?:^|\D)(20\d\d|\d\d)(?:\D|$)/); if (ym) year = ym[1].length === 2 ? 2000 + +ym[1] : +ym[1];
  const [ty, tm] = today.split('-').map(Number);
  if (!month) month = tm;
  if (!year) year = month < tm - 2 ? ty + 1 : ty;
  // which column is which weekday: from the header when it is there, else Hebrew order (rightmost = Sunday)
  const colDow = hdr.map(h => HEB_DOW.findIndex(d => h.includes(d)));
  // the year is a guess when the title has none (or is wrong): keep the one where the day numbers fall on the right weekdays
  let best = null;
  for (const yy of [year, year - 1, year + 1]) {
    const items = build(yy), withDow = items.filter(x => Number.isInteger(x.dow)), ok = withDow.filter(x => dowOf(x.date) === x.dow).length;
    if (!best || ok > best.ok) best = { items, ok };
    if (ok === withDow.length) break;
  }
  return { title, items: best.items };
  function build(year) {
  const items = [];
  let m = month, y = year, last = 0, started = false;
  for (const w of Array.isArray(g?.weeks) ? g.weeks.slice(0, 8) : []) {
    const nums = Array.isArray(w.nums) ? w.nums : [], cells = Array.isArray(w.cells) ? w.cells : [], col = Array.isArray(w.colored) ? w.colored : [];
    for (let i = 0; i < nums.length; i++) {
      const n = parseInt(String(nums[i]).replace(/\D/g, ''), 10); if (!(n >= 1 && n <= 31)) continue;
      if (!started) { started = true; if (n > 20) { m = m === 1 ? 12 : m - 1; y = m === 12 ? y - 1 : y; } }   // a first row that starts in the previous month
      else if (n < last - 20) { m = m === 12 ? 1 : m + 1; if (m === 1) y++; }
      last = n;
      const date = `${y}-${String(m).padStart(2, '0')}-${String(n).padStart(2, '0')}`;
      const text = String(cells[i] || '').trim(); if (!text) continue;
      const dow = Number.isInteger(colDow[i]) && colDow[i] >= 0 ? colDow[i] : (hdr.length ? undefined : i);
      const meet = text.match(/נפגשים\s*ב[-\s]*:?\s*(\d{1,2}[:.]\d{2})/), tr = text.match(TR);
      if (/משחק/.test(text)) items.push({ date, dow, type: 'game', meet: meet ? hmFix(meet[1]) : '', home: /בית|(^|\s)בת(\s|$)/.test(text) ? true : /חוץ/.test(text) ? false : null, marked: col[i] === true });
      else if (tr) items.push({ date, dow, type: 'practice', start: hmFix(tr[1]), end: hmFix(tr[2]), marked: col[i] === true });
      else if (OFF.test(text)) items.push({ date, dow, type: 'off', label: text.slice(0, 30) });
      else { const one = text.match(/\d{1,2}[:.]\d{2}/); items.push({ date, dow, type: 'practice', start: one ? hmFix(one[0]) : '', end: '', marked: col[i] === true }); }
    }
  }
  return items;
  }
}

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
  // a color only means something when it singles out a few practices; when (almost) all are colored, it's just the table's style
  const mk = out.practices.filter(p => p.flags.includes('marked')).length;
  if (mk && mk >= out.practices.length * 0.6) out.practices.forEach(p => { p.flags = p.flags.filter(f => f !== 'marked') });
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

  let model = isAdmin && PR_MODELS.includes(b.model) ? b.model : PR_MODELS[0];
  const user = img ? [{ type: 'text', text: 'Read this schedule.' }, { type: 'image_url', image_url: { url: img } }] : 'Read this schedule message:\n' + text;
  const dbgOn = isAdmin && b.debug, t0 = Date.now(); let raw = null, err = '';
  try {
    if (env.ANTHROPIC_API_KEY && !(isAdmin && b.model)) {   // Claude reads Hebrew right-to-left tables far better than the open models
      const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({ model: env.PR_CLAUDE || 'claude-sonnet-5-5', max_tokens: 4000, system: img ? SYS_GRID : SYS.replace('TODAY', today),
          messages: [{ role: 'user', content: img ? [{ type: 'image', source: { type: 'base64', media_type: img.slice(5, img.indexOf(';')), data: img.slice(img.indexOf(',') + 1) } }, { type: 'text', text: 'Copy this calendar table.' }] : 'Read this schedule message:\n' + text }] }) });
      const j = await r.json(); if (!r.ok) throw new Error((j?.error?.message || r.status) + '');
      raw = extractJSON((j.content || []).map(c => c.text || '').join(''));
      model = 'claude:' + (env.PR_CLAUDE || 'claude-sonnet-5-5');
    } else {
    const r = await env.AI.run(model, { messages: [{ role: 'system', content: img ? SYS_GRID : SYS.replace('TODAY', today) }, { role: 'user', content: img ? [{ type: 'text', text: 'Copy this calendar table.' }, user[1]] : user }], max_tokens: 3000, temperature: 0 });
    raw = extractJSON(r?.response ?? r?.choices?.[0]?.message?.content ?? r);
    }
    if (raw && img) raw = Array.isArray(raw.weeks) ? { ...gridToItems(raw, today), grid: dbgOn ? raw : undefined } : raw;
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
