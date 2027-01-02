// טיפ-אוף server: serves the app, syncs the schedule every hour, sends push notifications,
// serves each family's calendar feed, and counts usage.
import { fetchSeason, fetchRecent, mergeRecent, fetchHistory, ilIso, RECENT_BACK_DAYS, buildPack, diffPacks, attachChangeLog, ymd, gameInfo } from './ibba.js';
import { sendPush } from './push.js';
import { icsFor } from './ics.js';
import { statsPage, groupClubs } from './stats.js';
import { ensureSchema } from './schema.js';
import { b64u } from './push.js';
import { occOn } from './practice.js';

const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const DEVICE = /^[a-f0-9-]{36}$/;
const TEAM = /^[^|]{1,12}\|.{1,80}$/;

const ilDay = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(d);
const ilHour = (d = new Date()) => +new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', hourCycle: 'h23' }).format(d);
const quietNow = (d = new Date()) => { const h = ilHour(d); return h >= 23 || h < 8; }; // no notifications 23:00–08:00
// Local testing only (DEV_ALLOW_HTTP_PUSH=1 exists only in .dev.vars): pretend it is night or day.
async function isQuiet(env) {
  if (env.DEV_ALLOW_HTTP_PUSH === '1') { const f = await env.KV.get('dev:quiet'); if (f != null) return f === '1'; }
  return quietNow();
}
const json = (obj, status = 200, headers = {}) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...headers } });

// Push signing keys: taken from settings if given, otherwise created once by the server and kept in KV.
let vapidCache = null;
async function vapidOf(env) {
  const subject = env.VAPID_SUBJECT || 'https://github.com/BenReySaar/tipoff';
  if (env.VAPID_PUBLIC && env.VAPID_PRIVATE_JWK) return { publicKey: env.VAPID_PUBLIC, privateJwk: JSON.parse(env.VAPID_PRIVATE_JWK), subject };
  if (vapidCache) return { ...vapidCache, subject };
  let stored = JSON.parse(await env.KV.get('vapid') || 'null');
  if (!stored) {
    const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const { key_ops, ext, ...privateJwk } = await crypto.subtle.exportKey('jwk', kp.privateKey);
    stored = { publicKey: b64u(await crypto.subtle.exportKey('raw', kp.publicKey)), privateJwk };
    await env.KV.put('vapid', JSON.stringify(stored));
  }
  vapidCache = stored;
  return { ...stored, subject };
}
// robots that fetch a page to draw a link preview (WhatsApp, Facebook/Instagram/iMessage, Telegram, X, Slack, Discord, LinkedIn, Google, ...)
const PREVIEW_BOT = /whatsapp|facebookexternalhit|facebot|meta-externalagent|telegrambot|twitterbot|slackbot|discordbot|linkedinbot|skypeuripreview|pinterest|applebot|googlebot|google-inspectiontool|bingbot|embedly|iframely|vkshare|redditbot|bot\b|preview/i;
// the app's page with one team's name in the title and link preview, and its next game in the preview text
function teamMeta(html, pack, id, href) {
  const ti = pack ? pack.tm.findIndex(x => x[2] === id) : -1;
  if (ti < 0) return html;
  const t = pack.tm[ti], L = pack.lg[t[1]], name = escAttr(t[0]), lg = escAttr(L[0]);
  const now = ymd(new Date());
  let nx = null;
  for (const g of pack.g) if ((g[3] === ti || g[4] === ti) && g[1] >= now && (!nx || g[1] < nx[1])) nx = g;
  const desc = nx
    ? `המשחק הבא: ${dayDate(nx[1])} · ${fromD(nx[1]).hm} נגד ${escAttr(pack.tm[nx[3] === ti ? nx[4] : nx[3]][0])}. כל המשחקים בטיפ-אוף, בלי הרשמה.`
    : `הלו״ז, התוצאות והמשחק הבא של ${name}. בטיפ-אוף, בלי הרשמה.`;
  return html.replace(/<title>[^<]*<\/title>/, `<title>${name} · טיפ-אוף</title>`)
    .replace(/(<meta property="og:title" content=")[^"]*/, `$1${name} · ${lg}`)
    .replace(/(<meta property="og:description" content=")[^"]*/, `$1${desc}`)
    .replace(/(<meta name="description" content=")[^"]*/, `$1${desc}`)
    .replace(/(<meta property="og:url" content=")[^"]*/, `$1${escAttr(href)}`);
}
async function getPack(env) { const t = await env.KV.get('pack'); return t ? JSON.parse(t) : null; }
async function track(env, device, type) {
  await env.DB.prepare('INSERT INTO activity(day,device,type,n) VALUES(?,?,?,1) ON CONFLICT(day,device,type) DO UPDATE SET n=n+1')
    .bind(ilDay(), device, type).run();
}
async function logPush(env, kind, sent, failed) {
  if (!sent && !failed) return;
  await env.DB.prepare('INSERT INTO pushlog(day,kind,sent,failed) VALUES(?,?,?,?) ON CONFLICT(day,kind) DO UPDATE SET sent=sent+excluded.sent, failed=failed+excluded.failed')
    .bind(ilDay(), kind, sent, failed).run();
}
const keyAllowed = (env, url, req) => !!env.ADMIN_KEY && (url.searchParams.get('key') === env.ADMIN_KEY || req?.headers.get('x-admin-key') === env.ADMIN_KEY);

/* ---------------- sync ---------------- */

// How often we read from the association (kept light on purpose, agreed with the owner on 2.1.2027):
// every 30 minutes only the games from 3 days ago to 14 days ahead; the whole season every 6 hours;
// the Excel files twice a day, only for leagues that played since (all of them once a week).
const SLACK = 10 * 60e3; // a cron tick can start a little early
const FULL_EVERY = 6 * 3600e3 - SLACK, HIST_EVERY = 12 * 3600e3 - SLACK, HIST_ALL_EVERY = 7 * 864e5 - SLACK;
// after the site refuses us: wait 2 hours, then 4 hours between tries
const BACKOFF_FIRST = 2 * 3600e3, BACKOFF_NEXT = 4 * 3600e3;
export const SYNC_UA = 'TipOff/1.0 (+https://tipoff.tipoff-il.workers.dev; tipoff.app1@gmail.com)';

export async function runSync(env, { raw = null, source = 'cron' } = {}) {
  const started = Date.now();
  const status = { at: started, source };
  if (source === 'cron') {
    const back = JSON.parse(await env.KV.get('sync:backoff') || 'null');
    if (back && started < back.until) return { ...status, ok: false, skipped: 'waiting after the association refused us', until: back.until };
  }
  const counter = { n: 0, pause: env.SYNC_PAUSE_MS != null ? +env.SYNC_PAUSE_MS : undefined }; // the pause is for tests only
  try {
    const prev = await getPack(env);
    const userAgent = SYNC_UA;
    if (raw) { // plan B from a browser: counts as a full read
      await env.KV.put('raw:full', JSON.stringify({ at: started, leagues: raw.leagues, events: raw.events, venues: raw.venues }));
      status.read = 'browser';
    } else {
      const full = JSON.parse(await env.KV.get('raw:full') || 'null');
      let merged = null;
      if (full && started - full.at < FULL_EVERY && source === 'cron') {
        const recent = await fetchRecent(full, { userAgent, counter, now: started });
        merged = mergeRecent(full, recent);
        if (merged) {
          status.read = 'recent';
          Object.assign(status, { recentGames: recent.events.length, lookedUp: recent.missing.length, outsideWindow: recent.outside });
          const next = { at: full.at, ...merged };
          await env.KV.put('raw:full', JSON.stringify(next));
          raw = merged;
        } else status.recentDistrust = true;
      }
      if (!raw) {
        raw = await fetchSeason({ season: env.SEASON || '2026', userAgent, counter });
        await env.KV.put('raw:full', JSON.stringify({ at: started, leagues: raw.leagues, events: raw.events, venues: raw.venues }));
        status.read = 'full';
      }
    }
    // whole-season history (the REST API only returns the last few days onward): twice a day, only leagues that played since
    let hist = JSON.parse(await env.KV.get('hist') || 'null');
    const tried = +(await env.KV.get('hist:tried') || 0);
    const forced = source === 'manual' || source === 'history';
    if (((!hist || started - hist.at > HIST_EVERY) && started - tried > HIST_EVERY) || forced) {
      await env.KV.put('hist:tried', String(started)); // at most twice a day, also when it fails
      try {
        const allIds = raw.leagues.map(l => l[0]);
        const all = forced || !hist || !hist.allAt || started - hist.allAt > HIST_ALL_EVERY;
        let ids = allIds;
        if (!all) {
          const since = ilIso(hist.at - RECENT_BACK_DAYS * 864e5), nowIl = ilIso(started);
          const played = new Set(raw.events.filter(e => e[1] >= since && e[1] <= nowIl).map(e => e[2]));
          for (const id of hist.failedIds || []) played.add(id);
          ids = allIds.filter(id => played.has(id));
        }
        const got = await fetchHistory(ids, { userAgent, counter });
        if (got.failed.length < ids.length || !ids.length) { // at least one file read (or nothing to read)
          const redone = new Set(ids.filter(id => !got.failed.includes(id)));
          const keep = (hist?.rows || []).filter(r => !redone.has(r[0])); // leagues not read (or failed) this time keep their last rows
          const emptyIds = new Set((hist?.emptyIds || []).filter(id => !redone.has(id)).concat(got.empty || []));
          hist = { at: started, allAt: all ? started : hist.allAt, rows: got.hist.concat(keep), read: ids.length,
            leagues: allIds.length - emptyIds.size, failed: got.failed.length, failedIds: got.failed, empty: emptyIds.size, emptyIds: [...emptyIds] };
          await env.KV.put('hist', JSON.stringify(hist));
        } else if (hist) hist.error = 'קבצי האקסל לא נטענו (' + got.failed.length + ' ליגות)';
        else status.histError = 'קבצי האקסל של האיגוד לא נטענו';
      } catch (e) { status.histError = 'קבצי האקסל: ' + String(e && e.message || e); }
    }
    raw = { ...raw, hist: hist?.rows || [] };
    if (hist) Object.assign(status, { histAt: hist.at, histRows: hist.rows.length, histLeagues: hist.leagues, histFailed: hist.failed, histEmpty: hist.empty || 0, histRead: hist.read });
    const next = buildPack(raw);
    const { changes, guard } = diffPacks(prev, next);
    if (guard) throw new Error('נעצר כדי לא לשמור נתונים חסרים: ' + guard);
    attachChangeLog(next, prev?.ch, changes, started);
    // save a new copy only when the schedule itself changed: the ready copy at the edge stays valid, and fewer large writes
    const same = prev && prev.ver && prev.ver === next.ver && !changes.length;
    if (!same) { await env.KV.put('pack', JSON.stringify(next)); await env.KV.put('pack:gen', next.gen); }
    await env.KV.put('pack:checked', String(started));
    if (changes.length) {
      const stmt = env.DB.prepare('INSERT INTO changes(ts,game,kind,info) VALUES(?,?,?,?)');
      await env.DB.batch(changes.slice(0, 500).map(c => stmt.bind(started, c.game.id, c.kind, JSON.stringify({ before: c.before, after: c.game }))));
    }
    const pushed = prev ? await notifyChanges(env, changes) : 0;
    await env.KV.delete('sync:backoff');
    Object.assign(status, { ok: true, games: next.g.length, leagues: next.lg.length, changes: changes.length, pushed, requests: counter.n, ms: Date.now() - started });
  } catch (e) {
    const msg = String(e && e.message || e);
    const blocked = e && (e.status === 403 || e.status === 429 || e.status === 503);
    if (blocked && source === 'cron') {
      const back = JSON.parse(await env.KV.get('sync:backoff') || 'null');
      await env.KV.put('sync:backoff', JSON.stringify({ until: started + (back ? BACKOFF_NEXT : BACKOFF_FIRST), since: back?.since || started }));
    }
    Object.assign(status, { ok: false, requests: counter.n, ms: Date.now() - started,
      error: msg.startsWith('נעצר') ? msg : (blocked ? 'אתר האיגוד חסם את השרת (' + msg + '). אפשר להשתמש בתוכנית ב׳: tools/browser-sync.js' : 'לא הצלחנו למשוך נתונים מאתר האיגוד: ' + msg) });
  }
  await env.KV.put('sync:status', JSON.stringify(status));
  if (status.ok) await env.KV.put('sync:last-ok', JSON.stringify(status));
  return status;
}

/* ---------------- notifications ---------------- */

const fromD = d => ({ y: 2000 + +d.slice(0, 2), m: +d.slice(2, 4), day: +d.slice(4, 6), hm: d.slice(6, 8) + ':' + d.slice(8, 10) });
const dayName = d => { const x = fromD(d); return DAYS[new Date(Date.UTC(x.y, x.m - 1, x.day)).getUTCDay()]; };
const whenText = d => { const x = fromD(d); return `${dayName(d)} ${x.day}.${x.m} ב־${x.hm}`; };
const dayDate = d => { const x = fromD(d); return `${dayName(d)} ${x.day}.${x.m}`; };
const slot = d => `יום ${dayDate(d)}, ${fromD(d).hm}`;
const hallShort = v => String(v).split(',')[0].trim();

const withNick = (team, nick) => nick ? `${team} (${nick})` : team;
function messageFor(change, teamKey, nick) {
  const g = change.game, b = change.before;
  const mineHome = g.homeKey === teamKey;
  const team = withNick(mineHome ? g.home : g.away, nick), opp = mineHome ? g.away : g.home;
  switch (change.kind) {
    case 'moved': {
      if (g.d.slice(0, 6) === b.d.slice(0, 6)) return { title: `⚠️ שעה חדשה · ${team}`, body: `נגד ${opp}, יום ${dayDate(g.d)}\n🕒 שעה חדשה: ${fromD(g.d).hm}\nהיה: ${fromD(b.d).hm}` };
      return { title: `⚠️ המשחק זז · ${team}`, body: `נגד ${opp}\n🗓️ מועד חדש: ${slot(g.d)}\nהיה: ${slot(b.d)}` };
    }
    case 'venue': return { title: `📍 אולם חדש · ${team}`, body: `נגד ${opp}, ${slot(g.d)}\n📍 אולם חדש: ${g.venue}` };
    case 'moved+venue': return { title: `⚠️ שינוי במשחק · ${team}`, body: `נגד ${opp}\n🗓️ מועד חדש: ${slot(g.d)}, ${hallShort(g.venue)}\nהיה: ${slot(b.d)}` };
    case 'removed': return { title: `❌ המשחק ירד מהלוח: ${team}`, body: `נגד ${opp}, ${whenText(b.d)}. כדאי לבדוק מול המאמן.` };
    case 'result': {
      const my = mineHome ? g.hs : g.as, op = mineHome ? g.as : g.hs;
      return { title: `🏀 ${team} ${my > op ? 'ניצחה' : 'הפסידה'} ${my}–${op}`, body: `נגד ${opp}` };
    }
  }
}

async function devicesFollowing(env, teamKeys) {
  const rows = [];
  const keys = [...new Set(teamKeys)];
  for (let i = 0; i < keys.length; i += 90) {
    const part = keys.slice(i, i + 90);
    const r = await env.DB.prepare(`SELECT f.device, f.team, f.kind, d.push, d.prefs, n.nick FROM follows f JOIN devices d ON d.id=f.device
      LEFT JOIN nicks n ON n.device=f.device AND n.team=f.team
      WHERE d.push IS NOT NULL AND f.team IN (${part.map(() => '?').join(',')})`).bind(...part).all();
    rows.push(...r.results);
  }
  return rows;
}

async function deliver(env, perDevice, kind) {
  const vapid = await vapidOf(env);
  let sent = 0, failed = 0;
  const list = [...perDevice.values()];
  for (let i = 0; i < list.length; i += 20) {
    await Promise.all(list.slice(i, i + 20).map(async ({ device, push, msgs }) => {
      const payload = msgs.length === 1
        ? { ...msgs[0], url: msgs[0].url || '/?n=' + kind, tag: kind }
        : { title: `${msgs.length} עדכונים במשחקים שלכם`, body: msgs.slice(0, 3).map(m => m.title.replace(/^\S+\s/, '')).join('\n'), url: '/?n=' + kind, tag: kind };
      const r = await sendPush(JSON.parse(push), payload, vapid);
      if (r.ok) sent++; else failed++;
      if (r.gone) await env.DB.prepare('UPDATE devices SET push=NULL WHERE id=?').bind(device).run();
    }));
  }
  await logPush(env, kind, sent, failed);
  return sent;
}

async function notifyChanges(env, changes) {
  // a score that arrives for an old game (e.g. a technical result read again) is not news: no push after 3 days
  const old = ymd(new Date(Date.now() - 3 * 864e5));
  changes = changes.filter(c => !(c.kind === 'result' && c.game.d < old));
  if (!changes.length) return 0;
  const resIds = changes.filter(c => c.kind === 'result').map(c => c.game.id);
  if (resIds.length) { // parents already got the score from a report that turned out right
    const rep = await reportsFor(env, resIds.slice(0, 90));
    changes = changes.filter(c => !(c.kind === 'result' && rep[c.game.id] && rep[c.game.id].hs === c.game.hs && rep[c.game.id].as === c.game.as));
    if (!changes.length) return 0;
  }
  const keys = changes.flatMap(c => [c.game.homeKey, c.game.awayKey]);
  const rows = await devicesFollowing(env, keys);
  const per = { change: new Map(), result: new Map() };
  for (const row of rows) {
    const prefs = JSON.parse(row.prefs || '{}');
    for (const c of changes) {
      if (c.game.homeKey !== row.team && c.game.awayKey !== row.team) continue;
      const isResult = c.kind === 'result';
      if (isResult ? !prefs.result : (row.kind !== 'full' || prefs.change === false)) continue;
      const bucket = per[isResult ? 'result' : 'change'];
      if (!bucket.has(row.device)) bucket.set(row.device, { device: row.device, push: row.push, msgs: [], seen: new Set() });
      const b = bucket.get(row.device);
      if (b.seen.has(c.game.id + c.kind)) continue; // two followed teams in the same game
      b.seen.add(c.game.id + c.kind);
      b.msgs.push(messageFor(c, row.team, row.nick));
    }
  }
  if (await isQuiet(env)) return holdForMorning(env, per);
  return (await deliver(env, per.change, 'change')) + (await deliver(env, per.result, 'result'));
}

// Quiet hours: keep the messages and send them together after 08:00.
async function holdForMorning(env, per) {
  const stmt = env.DB.prepare('INSERT INTO pending(device,kind,ts,msg) VALUES(?,?,?,?)');
  const rows = [];
  for (const kind of Object.keys(per)) for (const b of per[kind].values()) for (const m of b.msgs) rows.push(stmt.bind(b.device, kind, Date.now(), JSON.stringify(m)));
  for (let i = 0; i < rows.length; i += 100) await env.DB.batch(rows.slice(i, i + 100));
  return 0;
}
export async function flushPending(env) {
  if (await isQuiet(env)) return 0;
  const { results } = await env.DB.prepare(`SELECT p.rowid id, p.device, p.kind, p.msg, d.push FROM pending p JOIN devices d ON d.id=p.device
    WHERE d.push IS NOT NULL ORDER BY p.ts LIMIT 2000`).all();
  const per = { change: new Map(), result: new Map() };
  for (const r of results) {
    const bucket = per[r.kind === 'result' ? 'result' : 'change'];
    if (!bucket.has(r.device)) bucket.set(r.device, { device: r.device, push: r.push, msgs: [] });
    bucket.get(r.device).msgs.push(JSON.parse(r.msg));
  }
  await env.DB.prepare('DELETE FROM pending WHERE rowid <= ?').bind(results.length ? Math.max(...results.map(r => r.id)) : 0).run();
  await env.DB.prepare('DELETE FROM pending WHERE device NOT IN (SELECT id FROM devices WHERE push IS NOT NULL)').run();
  return (await deliver(env, per.change, 'change')) + (await deliver(env, per.result, 'result'));
}

async function eveningReminders(env) {
  const pack = await getPack(env); if (!pack) return 0;
  const tomorrow = ymd(new Date(Date.now() + 864e5)).slice(0, 6);
  const keyOf = ti => pack.lg[pack.tm[ti][1]][1] + '|' + pack.tm[ti][0];
  const games = pack.g.filter(g => g[1].startsWith(tomorrow));
  if (!games.length) return 0;
  const byKey = new Map();
  for (const g of games) for (const ti of [g[3], g[4]]) { const k = keyOf(ti); if (!byKey.has(k)) byKey.set(k, []); byKey.get(k).push({ g, ti }); }
  const rows = await devicesFollowing(env, [...byKey.keys()]);
  const per = new Map();
  for (const row of rows) {
    if (row.kind !== 'full') continue;
    const prefs = JSON.parse(row.prefs || '{}'); if (prefs.eve === false) continue;
    for (const { g, ti } of byKey.get(row.team) || []) {
      const home = g[3] === ti, opp = pack.tm[home ? g[4] : g[3]][0];
      if (!per.has(row.device)) per.set(row.device, { device: row.device, push: row.push, msgs: [] });
      per.get(row.device).msgs.push({
        title: `מחר: ${withNick(pack.tm[ti][0], row.nick)} ב־${fromD(g[1]).hm}`,
        body: `נגד ${opp} · ${hallShort(pack.vn[g[5]])}\n👕 ${home ? 'משחק בית' : 'משחק חוץ'} – לבדוק צבע גופייה`,
      });
    }
  }
  for (const p of per.values()) p.msgs.sort((a, b) => a.title.localeCompare(b.title));
  return deliver(env, per, 'eve');
}

/* ---------------- regular practices (entered by the family, kept per phone) ---------------- */

const REMIND = [0, 30, 60, 120, -1]; // minutes before; -1 = the evening before at 20:00; 0 = none
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);
/** The part of a family's practices that other parents of the team may copy: no notes, no reminder choice. */
export function teamPart(pr, team) {
  const list = pr.list.filter(p => p.team === team).map(p => ({ id: p.id, days: p.days, start: p.start, end: p.end, place: p.place, ...(p.once ? { once: p.once } : {}) }));
  const ids = new Set(list.map(p => p.id)), pick = o => Object.fromEntries(Object.entries(o || {}).filter(([id]) => ids.has(id)));
  return { list, skips: pick(pr.skips), moves: pick(pr.moves) };
}

/** A score a parent reports: from an hour after the start until 36 hours after (any game of the season in קט-סל, where the association
 *  never publishes scores, so the parents' table can fill in), while the association has no result. Confirming a score another parent
 *  already reported is allowed all season. */
const KS = new Set(['ks-a', 'ks-b', 'gks-a', 'gks-b']);
const escAttr = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const KS_ANNOUNCE_DAY = '2026-11-11';
const minsSince = (d, now) => { const P = ilParts(now); const t = s => Date.UTC(2000 + +s.slice(0, 2), +s.slice(2, 4) - 1, +s.slice(4, 6), +s.slice(6, 8), +s.slice(8, 10));
  return (Date.UTC(+P.year, +P.month - 1, +P.day, +P.hour, +P.minute) - t(d)) / 60000; };
export async function reportScore(env, b, now = new Date()) {
  if (!DEVICE.test(b.device || '')) return { status: 400, error: 'device' };
  const hs = Number(b.hs), as = Number(b.as);
  if (![hs, as].every(n => Number.isInteger(n) && n >= 0 && n <= 250) || hs === as) return { status: 400, error: 'score' };
  const pack = await getPack(env), row = pack?.g.find(r => r[0] === Number(b.game));
  if (!row) return { status: 404, error: 'game' };
  const g = gameInfo(pack, row), m = minsSince(g.d, now);
  if (g.hs != null) return { status: 409, error: 'official' };
  const follows = await env.DB.prepare('SELECT 1 FROM follows WHERE device=? AND team IN (?,?)').bind(b.device, g.homeKey, g.awayKey).first();
  if (!follows) return { status: 403, error: 'follow' };
  const before = await env.DB.prepare('SELECT COUNT(*) c, SUM(hs=? AND aws=? AND device<>?) same, SUM(device=?) mine FROM reports WHERE game=?').bind(hs, as, b.device, b.device, g.id).first();
  const confirm = before.same > 0, win = KS.has(pack.lg[row[2]][2]) ? Infinity : 36 * 60;
  if (m < 60 || (m > win && !confirm)) return { status: 409, error: 'time' }; // from an hour after the start, about when a קט-סל game ends
  await env.DB.prepare('INSERT INTO reports(game,device,hs,aws,ts) VALUES(?,?,?,?,?) ON CONFLICT(game,device) DO UPDATE SET hs=excluded.hs, aws=excluded.aws, ts=excluded.ts')
    .bind(g.id, b.device, hs, as, now.getTime()).run();
  await track(env, b.device, before.mine > 0 ? 'report_fix' : confirm ? 'report_ok' : 'report');
  await markDid(env, g, b.device);
  let pushed = 0;
  if (!before.c) { // the first report goes out like a result, to the parents who asked for results
    const rows = await devicesFollowing(env, [g.homeKey, g.awayKey]);
    const per = { change: new Map(), result: new Map() };
    for (const r of rows) {
      if (r.device === b.device || !JSON.parse(r.prefs || '{}').result || per.result.has(r.device)) continue;
      const mine = r.team === g.homeKey, my = mine ? hs : as, op = mine ? as : hs, team = withNick(mine ? g.home : g.away, r.nick);
      per.result.set(r.device, { device: r.device, push: r.push, msgs: [{ title: `🏀 ${team} ${my > op ? 'ניצחה' : 'הפסידה'} ${my}–${op}`, body: `נגד ${mine ? g.away : g.home}. לפי דיווח של הורה מהמגרש` }] });
    }
    pushed = (await isQuiet(env)) ? await holdForMorning(env, per) : await deliver(env, per.result, 'report');
  }
  // how many other parents of the two teams see this score in the app (for the thank-you)
  const reach = (await env.DB.prepare('SELECT COUNT(DISTINCT device) c FROM follows WHERE team IN (?,?) AND device<>?').bind(g.homeKey, g.awayKey, b.device).first())?.c || 0;
  return { status: 200, ok: true, first: !before.c, pushed, reach };
}

/** LIVE from the hall: a parent at the game sends the score and the quarter (p 1-4, 5 = final). Kept in KV for 2 days.
 *  Only a phone that follows one of the two teams; no kids' names, only the score. The other parents who asked for results
 *  get a push: at most one every 10 minutes per game, plus one when the quarter changes and one at the end. */
export async function liveScore(env, b, now = new Date()) {
  if (!DEVICE.test(b.device || '')) return { status: 400, error: 'device' };
  const hs = Number(b.hs), as = Number(b.as), p = Number(b.p);
  if (![hs, as].every(n => Number.isInteger(n) && n >= 0 && n <= 250) || !Number.isInteger(p) || p < 1 || p > 5) return { status: 400, error: 'score' };
  const pack = await getPack(env), row = pack?.g.find(r => r[0] === Number(b.game));
  if (!row) return { status: 404, error: 'game' };
  const g = gameInfo(pack, row), m = minsSince(g.d, now);
  if (g.hs != null) return { status: 409, error: 'official' };
  if (m < -15 || m > 240) return { status: 409, error: 'time' };
  const follows = await env.DB.prepare('SELECT 1 FROM follows WHERE device=? AND team IN (?,?)').bind(b.device, g.homeKey, g.awayKey).first();
  if (!follows) return { status: 403, error: 'follow' };
  const key = 'live:' + g.id, prev = JSON.parse(await env.KV.get(key) || 'null');
  const t = now.getTime();
  if (prev && prev.dev === b.device && t - prev.ts < 20000) return { status: 429, error: 'wait' };
  const same = prev && prev.hs === hs && prev.as === as && prev.p === p;
  const cur = { hs, as, p, ts: t, dev: b.device, conf: !!(same && prev.dev !== b.device), lastPush: prev?.lastPush || 0, pushedP: prev?.pushedP || 0 };
  const wantPush = !same && !(await isQuiet(env)) && (p === 5 ? prev?.pushedP !== 5 : (p !== cur.pushedP || t - cur.lastPush >= 10 * 60000));
  let pushed = 0;
  if (wantPush) {
    const rows = await devicesFollowing(env, [g.homeKey, g.awayKey]), per = new Map();
    for (const r of rows) {
      if (r.device === b.device || per.has(r.device) || !JSON.parse(r.prefs || '{}').result) continue;
      const mine = r.team === g.homeKey, my = mine ? hs : as, op = mine ? as : hs, team = withNick(mine ? g.home : g.away, r.nick), opp = mine ? g.away : g.home;
      const title = p === 5 ? `🏀 סיום מהאולם: ${team} ${my > op ? 'ניצחה' : my < op ? 'הפסידה' : 'תיקו'} ${my}–${op}` : `🏀 LIVE מהאולם · רבע ${p}: ${team} ${my}–${op}`;
      per.set(r.device, { device: r.device, push: r.push, msgs: [{ title, body: `נגד ${opp}. עדכון של הורה באולם` }] });
    }
    pushed = await deliver(env, per, 'live');
    cur.lastPush = t; cur.pushedP = p;
  }
  await env.KV.put(key, JSON.stringify(cur), { expirationTtl: 2 * 86400 });
  if (p === 5 && m >= 60) { // the final score also goes into the parents' reports (shown until the association publishes)
    await env.DB.prepare('INSERT INTO reports(game,device,hs,aws,ts) VALUES(?,?,?,?,?) ON CONFLICT(game,device) DO UPDATE SET hs=excluded.hs, aws=excluded.aws, ts=excluded.ts')
      .bind(g.id, b.device, hs, as, t).run();
  }
  await track(env, b.device, p === 5 ? 'live_final' : 'live_send');
  await markDid(env, g, b.device);
  return { status: 200, ok: true, pushed, live: { hs, as, p, ts: t, conf: cur.conf } };
}

/** קט-סל: reminders to report a game nobody reported yet, to its parents who asked for results.
 *  'start': 90 minutes after the start (the 15-minute cron picks games that started 90 to 105 minutes ago).
 *  'morning': at 9:00, for yesterday's games still without a report. Each game is asked about once per kind. */
export async function ksRemind(env, which, now = new Date()) {
  if (await isQuiet(env)) return 0;
  const pack = await getPack(env);
  if (!pack) return 0;
  const P = ilParts(new Date(now.getTime() - 864e5)), yest = P.year.slice(2) + P.month + P.day;
  const games = pack.g.filter(r => KS.has(pack.lg[r[2]][2]) && r[6] == null).map(r => gameInfo(pack, r))
    .filter(g => { const m = minsSince(g.d, now); return which === 'morning' ? g.d.startsWith(yest) && m > 0 : m >= 90 && m < 105; });
  if (!games.length) return 0;
  const ids = games.map(g => g.id).slice(0, 90);
  const { results } = await env.DB.prepare(`SELECT DISTINCT game FROM reports WHERE game IN (${ids.map(() => '?').join(',')})`).bind(...ids).all();
  const done = new Set(results.map(r => r.game)), todo = [];
  for (const g of games) {
    if (done.has(g.id) || !ids.includes(g.id)) continue;
    const k = `ksr:${which}:${g.id}`;
    if (await env.KV.get(k)) continue;
    await env.KV.put(k, '1', { expirationTtl: 4 * 86400 });
    todo.push(g);
  }
  if (!todo.length) return 0;
  const keys = todo.flatMap(g => [g.homeKey, g.awayKey]);
  const rows = await devicesFollowing(env, keys);
  const skip = which === 'start' ? await reporterSet(env, keys) : new Set();
  const per = new Map();
  for (const r of rows) { // every parent of the team with notifications on, also when result alerts are off
    for (const g of todo) {
      if (g.homeKey !== r.team && g.awayKey !== r.team) continue;
      if (skip.has(r.device + '|' + r.team)) continue; // a regular reporter already got "איך נגמר?" an hour after the start
      const mine = r.team === g.homeKey, team = withNick(mine ? g.home : g.away, r.nick);
      const e = per.get(r.device) || { device: r.device, push: r.push, msgs: [] };
      if (!e.msgs.some(m => m.game === g.id)) e.msgs.push({ game: g.id, url: '/?n=ks_ask&rg=' + g.id,
        title: which === 'morning' ? `🏀 איך נגמר אתמול המשחק של ${team}?` : `🏀 איך נגמר המשחק של ${team}?`,
        body: `נגד ${mine ? g.away : g.home}. האיגוד לא מפרסם תוצאות בקט-סל, אפשר לדווח בלחיצה` });
      per.set(r.device, e);
    }
  }
  return per.size ? deliver(env, per, 'ks_ask') : 0;
}

/* ---------------- "אני באולם": a regular reporter for a קט-סל team ----------------
 * A parent who is usually at the games asks for a reminder. Up to 15 minutes before each game of that team they get a push that
 * opens the LIVE screen, and an hour after the start, if nobody sent a final score, "איך נגמר?". No name: only the phone and the team.
 * After 3 games in a row with nothing from that phone, the reminders stop (the row goes, and the app shows the button again). */
const ksTeamKey = (pack, key) => { const L = pack.lg.find(l => l[1] === String(key).split('|')[0]); return !!L && KS.has(L[2]); };
async function markDid(env, g, device) {
  await env.KV.put(`did:${g.id}:${device}`, '1', { expirationTtl: 3 * 86400 });
  await env.DB.prepare('UPDATE reporters SET miss=0 WHERE device=? AND team IN (?,?)').bind(device, g.homeKey, g.awayKey).run();
}
async function reporterSet(env, keys) {
  const out = new Set(), list = [...new Set(keys)];
  for (let i = 0; i < list.length; i += 90) {
    const part = list.slice(i, i + 90);
    const { results } = await env.DB.prepare(`SELECT device, team FROM reporters WHERE team IN (${part.map(() => '?').join(',')})`).bind(...part).all();
    for (const r of results) out.add(r.device + '|' + r.team);
  }
  return out;
}
export async function setReporter(env, b) {
  if (!DEVICE.test(b.device || '') || !TEAM.test(b.team || '')) return { status: 400, error: 'bad' };
  if (!b.on) {
    await env.DB.prepare('DELETE FROM reporters WHERE device=? AND team=?').bind(b.device, b.team).run();
    await track(env, b.device, 'reporter_off');
    return { status: 200, ok: true, on: false };
  }
  const pack = await getPack(env);
  if (!pack || !ksTeamKey(pack, b.team)) return { status: 400, error: 'ks' };
  const f = await env.DB.prepare('SELECT 1 FROM follows WHERE device=? AND team=?').bind(b.device, b.team).first();
  if (!f) return { status: 403, error: 'follow' };
  await env.DB.prepare('INSERT INTO reporters(device,team,at,miss) VALUES(?,?,?,0) ON CONFLICT(device,team) DO UPDATE SET miss=0').bind(b.device, b.team, Date.now()).run();
  await track(env, b.device, 'reporter_on');
  return { status: 200, ok: true, on: true };
}
/** Every 15 minutes: the reminder before the game (games starting within 15 minutes) and "איך נגמר?" for games that started
 *  60 to 75 minutes ago and have no score yet. Each game once per kind (KV mark). Not in quiet hours. */
export async function reporterRemind(env, now = new Date()) {
  if (await isQuiet(env)) return 0;
  const pack = await getPack(env);
  if (!pack) return 0;
  const pre = [], ask = [], P = ilParts(now), nowMin = Date.UTC(+P.year, +P.month - 1, +P.day, +P.hour, +P.minute) / 60000;
  for (const r of pack.g) {
    if (r[6] != null || !KS.has(pack.lg[r[2]][2])) continue;
    const d = r[1], m = nowMin - Date.UTC(2000 + +d.slice(0, 2), +d.slice(2, 4) - 1, +d.slice(4, 6), +d.slice(6, 8), +d.slice(8, 10)) / 60000;
    if (m >= -15 && m < 0) pre.push(r); else if (m >= 60 && m < 75) ask.push(r); // the LIVE screen opens from 15 minutes before
  }
  const todo = [];
  for (const [kind, list] of [['pre', pre], ['ask', ask]]) for (const r of list) {
    const g = gameInfo(pack, r), k = `rp:${kind}:${g.id}`;
    if (await env.KV.get(k)) continue;
    if (kind === 'ask') {
      const rep = await env.DB.prepare('SELECT 1 FROM reports WHERE game=?').bind(g.id).first();
      const live = JSON.parse(await env.KV.get('live:' + g.id) || 'null');
      if (rep || live?.p === 5) continue; // the score is already in
    }
    todo.push({ kind, g, k });
  }
  if (!todo.length) return 0;
  const keys = [...new Set(todo.flatMap(x => [x.g.homeKey, x.g.awayKey]))];
  const rows = [];
  for (let i = 0; i < keys.length; i += 90) {
    const part = keys.slice(i, i + 90);
    const r = await env.DB.prepare(`SELECT DISTINCT r.device, r.team, d.push, n.nick FROM reporters r JOIN devices d ON d.id=r.device
      JOIN follows f ON f.device=r.device AND f.team=r.team LEFT JOIN nicks n ON n.device=r.device AND n.team=r.team
      WHERE d.push IS NOT NULL AND r.team IN (${part.map(() => '?').join(',')})`).bind(...part).all();
    rows.push(...r.results);
  }
  const per = { pre: new Map(), ask: new Map() };
  for (const x of todo) {
    await env.KV.put(x.k, '1', { expirationTtl: 2 * 86400 });
    const { g } = x;
    for (const r of rows) {
      if (r.team !== g.homeKey && r.team !== g.awayKey) continue;
      const bucket = per[x.kind];
      if (bucket.has(r.device) && bucket.get(r.device).msgs.some(m => m.game === g.id)) continue;
      const mine = r.team === g.homeKey, team = withNick(mine ? g.home : g.away, r.nick), opp = mine ? g.away : g.home;
      const msg = x.kind === 'pre'
        ? { game: g.id, url: '/?n=rp_pre&lg=' + g.id, title: `🏀 באולם? ${team} נגד ${opp} ב־${fromD(g.d).hm}`, body: 'לחיצה פותחת את העדכון מהאולם, וכל ההורים יקבלו התראה' }
        : { game: g.id, url: '/?n=rp_ask&rg=' + g.id, title: `🏀 איך נגמר המשחק של ${team}?`, body: `נגד ${opp}. עוד אין תוצאה, אפשר לדווח בלחיצה` };
      if (!bucket.has(r.device)) bucket.set(r.device, { device: r.device, push: r.push, msgs: [] });
      bucket.get(r.device).msgs.push(msg);
    }
  }
  return (await deliver(env, per.pre, 'rp_pre')) + (await deliver(env, per.ask, 'rp_ask'));
}
/** At 9:00, for yesterday's קט-סל games: a reporter who sent nothing for the game gets one more miss; at 3 in a row the reminders stop. */
export async function reporterTally(env, now = new Date()) {
  const pack = await getPack(env);
  if (!pack) return 0;
  const P = ilParts(new Date(now.getTime() - 864e5)), yest = P.year.slice(2) + P.month + P.day;
  const games = pack.g.filter(r => r[1].startsWith(yest) && KS.has(pack.lg[r[2]][2])).map(r => gameInfo(pack, r));
  if (!games.length) return 0;
  const keys = [...new Set(games.flatMap(g => [g.homeKey, g.awayKey]))];
  let n = 0;
  for (let i = 0; i < keys.length; i += 90) {
    const part = keys.slice(i, i + 90);
    const { results } = await env.DB.prepare(`SELECT device, team, at FROM reporters WHERE team IN (${part.map(() => '?').join(',')})`).bind(...part).all();
    for (const r of results) for (const g of games) {
      if (r.team !== g.homeKey && r.team !== g.awayKey) continue;
      const x = fromD(g.d);
      if (r.at > Date.UTC(x.y, x.m - 1, x.day) - 3 * 36e5) continue; // asked for reminders only after the game's day began
      if (await env.KV.get(`did:${g.id}:${r.device}`)) continue;
      await env.DB.prepare('UPDATE reporters SET miss=miss+1 WHERE device=? AND team=?').bind(r.device, r.team).run(); n++;
    }
  }
  await env.DB.prepare('DELETE FROM reporters WHERE miss>=3').run();
  return n;
}

/** One-time notice to parents who follow a קט-סל team: they can report scores now. Sent once (KV mark), on request. */
export async function ksAnnounce(env) {
  if (await env.KV.get('ks:announced')) return { sent: 0, already: true };
  const pack = await getPack(env);
  if (!pack) return { sent: 0 };
  const keys = pack.tm.filter(t => KS.has(pack.lg[t[1]][2])).map(t => pack.lg[t[1]][1] + '|' + t[0]);
  const rows = await devicesFollowing(env, keys);
  const per = new Map();
  for (const r of rows) if (!per.has(r.device)) per.set(r.device, { device: r.device, push: r.push, msgs: [{
    title: '🏀 חדש: התוצאות בקט-סל',
    body: 'האיגוד לא מפרסם תוצאות בקט-סל, אז ההורים מדווחים. לוחצים "איך נגמר?" ליד המשחק, וכל ההורים בשתי הקבוצות רואים את התוצאה' }] });
  await env.KV.put('ks:announced', String(Date.now()));
  return { sent: per.size ? await deliver(env, per, 'ks_new') : 0 };
}


/** The score most parents reported or confirmed for each game (earliest report breaks a tie). `ok` once two parents agree
 *  (a parent of the other team confirming counts the same). `alts` when the two most common scores are level: parents are asked
 *  which it was. With a device, `my` is the score that parent reported or confirmed. */
export async function reportsFor(env, ids, device) {
  if (!ids.length) return {};
  const { results } = await env.DB.prepare(`SELECT game, hs, aws, COUNT(*) n, MIN(ts) t FROM reports WHERE game IN (${ids.map(() => '?').join(',')}) GROUP BY game, hs, aws ORDER BY n DESC, t ASC`).bind(...ids).all();
  const out = {};
  for (const r of results) {
    const o = out[r.game];
    if (!o) out[r.game] = { hs: r.hs, as: r.aws, n: r.n, ok: r.n >= 2 };
    else if (!o.alts && r.n === o.n) { o.alts = [{ hs: o.hs, as: o.as }, { hs: r.hs, as: r.aws }]; o.ok = false; }
  }
  if (device && DEVICE.test(device)) {
    const { results: mine } = await env.DB.prepare(`SELECT game, hs, aws FROM reports WHERE device=? AND game IN (${ids.map(() => '?').join(',')})`).bind(device, ...ids).all();
    for (const r of mine) if (out[r.game]) out[r.game].my = { hs: r.hs, as: r.aws };
  }
  return out;
}

export function cleanPractices(list, skips, teams, moves) {
  const out = [];
  for (const p of Array.isArray(list) ? list.slice(0, 90) : []) {
    if (!p || !teams.has(p.team) || !HM.test(p.start || '')) continue;
    const once = DAY.test(p.once || '') ? p.once : '';
    const days = once ? [dowOf(once)] : [...new Set((Array.isArray(p.days) ? p.days : []).map(Number).filter(d => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
    if (!days.length) continue;
    out.push({ id: clean(p.id, 12) || Math.random().toString(36).slice(2, 10), team: p.team, days, start: p.start, ...(once ? { once } : {}),
      end: HM.test(p.end || '') ? p.end : '', place: clean(p.place, 60), note: clean(p.note, 60),
      remind: REMIND.includes(+p.remind) ? +p.remind : 60, ...(p.src === 'team' ? { src: 'team' } : {}) });
  }
  const ids = new Set(out.map(p => p.id)), sk = {}, mv = {};
  for (const [id, dates] of Object.entries(skips && typeof skips === 'object' ? skips : {})) {
    if (!ids.has(id) || !Array.isArray(dates)) continue;
    const d = dates.filter(x => DAY.test(x)).sort().slice(-30); if (d.length) sk[id] = d;
  }
  for (const [id, m] of Object.entries(moves && typeof moves === 'object' ? moves : {})) {
    if (!ids.has(id) || !m || typeof m !== 'object') continue;
    const e = Object.entries(m).filter(([o, x]) => DAY.test(o) && x && DAY.test(x.date || '') && HM.test(x.start || '')).sort().slice(-30);
    if (e.length) mv[id] = Object.fromEntries(e.map(([o, x]) => [o, { date: x.date, start: x.start, end: HM.test(x.end || '') ? x.end : '', place: clean(x.place, 60) }]));
  }
  return { list: out, skips: sk, moves: mv };
}
// Israel-time calendar helpers
const ilParts = (d = new Date()) => Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map(x => [x.type, x.value]));
const addDay = (ymdStr, n) => { const [y, m, d] = ymdStr.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
const dowOf = ymdStr => { const [y, m, d] = ymdStr.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); }; // (same as practice.js)
const remindWord = r => r === -1 ? 'מחר' : r === 30 ? 'בעוד חצי שעה' : r === 120 ? 'בעוד שעתיים' : 'בעוד שעה';

/** Reminders whose time fell in the last 15 minutes (cron every 15 minutes). */
export async function practiceReminders(env, now = new Date()) {
  const P = ilParts(now), today = `${P.year}-${P.month}-${P.day}`, nowMin = +P.hour * 60 + +P.minute;
  const { results } = await env.DB.prepare('SELECT p.device, p.data, d.push FROM practices p JOIN devices d ON d.id=p.device WHERE d.push IS NOT NULL').all();
  const per = new Map();
  for (const row of results) {
    let data; try { data = JSON.parse(row.data); } catch (e) { continue; }
    const nicks = new Map();
    for (const off of [0, 1]) {
      const date = addDay(today, off);
      for (const o of occOn(data, date)) {
        const p = o.p;
        if (!p.remind) continue;
        const [h, m] = o.start.split(':').map(Number);
        const at = p.remind === -1 ? (off - 1) * 1440 + 20 * 60 : off * 1440 + h * 60 + m - p.remind; // minutes from today's midnight
        if (at > nowMin || at <= nowMin - 15) continue;
        const tod = ((at % 1440) + 1440) % 1440; if (tod >= 23 * 60 || tod < 8 * 60) continue; // quiet hours
        const key = `pr:${row.device}:${p.id}:${o.orig}:${date}:${o.start}`;
        if (await env.KV.get(key)) continue;
        await env.KV.put(key, '1', { expirationTtl: 2 * 86400 });
        if (!nicks.size) { const r = await env.DB.prepare('SELECT team, nick FROM nicks WHERE device=?').bind(row.device).all(); r.results.forEach(x => nicks.set(x.team, x.nick)); nicks.set('', ''); }
        const name = p.team.split('|')[1], nick = nicks.get(p.team);
        if (!per.has(row.device)) per.set(row.device, { device: row.device, push: row.push, msgs: [] });
        per.get(row.device).msgs.push({ title: `⏰ אימון ${remindWord(p.remind)}: ${nick ? `${name} (${nick})` : name}`,
          body: `${o.start}${o.end ? ' עד ' + o.end : ''}${o.place ? ' · ' + o.place : ''}${p.note ? '\nלהביא: ' + p.note : ''}` });
      }
    }
  }
  return per.size ? deliver(env, per, 'practice') : 0;
}

/* ---------------- retention (what the privacy page promises) ---------------- */

export async function cleanup(env, now = Date.now()) {
  const day = n => ilDay(new Date(now - n * 864e5));
  const yearAgo = now - 365 * 864e5;
  await env.DB.batch([
    env.DB.prepare('DELETE FROM activity WHERE day < ?').bind(day(730)),            // usage log: 24 months
    env.DB.prepare('DELETE FROM feedback WHERE ts < ?').bind(now - 365 * 864e5),     // messages: 12 months
    // pushlog (sent-notification counts per day and kind) is tiny: kept from launch, for the stats page
    env.DB.prepare('DELETE FROM changes WHERE ts < ?').bind(now - 365 * 864e5),
    env.DB.prepare('DELETE FROM pending WHERE ts < ?').bind(now - 2 * 864e5),
    env.DB.prepare('DELETE FROM follows WHERE device IN (SELECT id FROM devices WHERE last_seen < ?)').bind(yearAgo), // a phone unused for a year
    env.DB.prepare('DELETE FROM nicks WHERE device IN (SELECT id FROM devices WHERE last_seen < ?)').bind(yearAgo),
    env.DB.prepare('DELETE FROM practices WHERE device IN (SELECT id FROM devices WHERE last_seen < ?)').bind(yearAgo),
    env.DB.prepare('DELETE FROM devices WHERE last_seen < ?').bind(yearAgo),
    env.DB.prepare('DELETE FROM reports WHERE ts < ?').bind(now - 300 * 864e5),         // parents' score reports: kept the whole season (קט-סל has no official scores)
    env.DB.prepare('DELETE FROM team_prac WHERE at < ?').bind(now - 180 * 864e5),       // team schedules nobody touched for half a year
  ]);
}

// "מחיקת המידע שלי": everything tied to this phone's random id.
async function forgetDevice(env, device) {
  await env.DB.batch(['devices WHERE id', 'follows WHERE device', 'nicks WHERE device', 'practices WHERE device', 'pending WHERE device', 'activity WHERE device', 'feedback WHERE device', 'team_prac WHERE by', 'reports WHERE device', 'reporters WHERE device']
    .map(t => env.DB.prepare(`DELETE FROM ${t}=?`).bind(device)));
}

/* ---------------- HTTP ---------------- */

async function readJSON(req, max = 64e3) {
  const t = await req.text(); if (t.length > max) throw new Error('too large');
  return JSON.parse(t || '{}');
}

async function saveState(env, b) {
  if (!DEVICE.test(b.device || '')) return json({ error: 'device' }, 400);
  const now = Date.now();
  const existed = await env.DB.prepare('SELECT 1 FROM devices WHERE id=?').bind(b.device).first();
  const prefs = b.prefs && typeof b.prefs === 'object' ? JSON.stringify({ change: !!b.prefs.change, eve: !!b.prefs.eve, result: !!b.prefs.result }) : null;
  const platform = ['ios', 'android', 'other'].includes(b.platform) ? b.platform : 'other';
  const stmts = [env.DB.prepare(`INSERT INTO devices(id,created,last_seen,platform,standalone,prefs) VALUES(?,?,?,?,?,COALESCE(?,'{"change":true,"eve":true,"result":true}'))
    ON CONFLICT(id) DO UPDATE SET last_seen=excluded.last_seen, platform=excluded.platform, standalone=MAX(devices.standalone,excluded.standalone), prefs=COALESCE(?,devices.prefs)`)
    .bind(b.device, now, now, platform, b.standalone ? 1 : 0, prefs, prefs)];
  if (Array.isArray(b.full) || Array.isArray(b.res)) {
    const full = (b.full || []).filter(k => TEAM.test(k)).slice(0, 30);
    const res = (b.res || []).filter(k => TEAM.test(k)).slice(0, 30);
    stmts.push(env.DB.prepare('DELETE FROM follows WHERE device=?').bind(b.device));
    const ins = env.DB.prepare('INSERT OR IGNORE INTO follows(device,team,kind) VALUES(?,?,?)');
    for (const k of full) stmts.push(ins.bind(b.device, k, 'full'));
    for (const k of res) stmts.push(ins.bind(b.device, k, 'res'));
    if (b.nicks && typeof b.nicks === 'object') {
      stmts.push(env.DB.prepare('DELETE FROM nicks WHERE device=?').bind(b.device));
      const nk = env.DB.prepare('INSERT OR REPLACE INTO nicks(device,team,nick) VALUES(?,?,?)');
      for (const k of full) {
        const n = String(b.nicks[k] || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 20);
        if (n) stmts.push(nk.bind(b.device, k, n));
      }
    }
    if (Array.isArray(b.practices)) {
      const pr = cleanPractices(b.practices, b.pskips, new Set(full), b.pmoves);
      stmts.push(pr.list.length
        ? env.DB.prepare('INSERT INTO practices(device,data) VALUES(?,?) ON CONFLICT(device) DO UPDATE SET data=excluded.data').bind(b.device, JSON.stringify(pr))
        : env.DB.prepare('DELETE FROM practices WHERE device=?').bind(b.device));
      // the teams whose practices this parent just changed become that team's shared schedule (others get an offer)
      const up = env.DB.prepare('INSERT INTO team_prac(team,data,by,at) VALUES(?,?,?,?) ON CONFLICT(team) DO UPDATE SET data=excluded.data, by=excluded.by, at=excluded.at');
      for (const k of (Array.isArray(b.pteams) ? b.pteams : []).filter(k => full.includes(k)).slice(0, 30)) {
        const tp = teamPart(pr, k);
        if (tp.list.length) stmts.push(up.bind(k, JSON.stringify(tp), b.device, now));
      }
    }
  }
  const act = env.DB.prepare('INSERT INTO activity(day,device,type,n) VALUES(?,?,?,1) ON CONFLICT(day,device,type) DO UPDATE SET n=n+1');
  stmts.push(act.bind(ilDay(), b.device, /^[a-z_]{2,20}$/.test(b.type || '') ? b.type : 'open'));
  if (!existed) stmts.push(act.bind(ilDay(), b.device, 'new'));
  if (b.standalone) stmts.push(act.bind(ilDay(), b.device, 'standalone'));
  await env.DB.batch(stmts);
  return json({ ok: true });
}

const CORS = { 'Access-Control-Allow-Origin': 'https://ibasketball.co.il', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'content-type, x-admin-key' };

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const p = url.pathname;
    try {
      if (p.startsWith('/api/') || p.startsWith('/cal/') || p === '/stats') await ensureSchema(env);
      // the most followed clubs, for ready buttons above the search ("c" = plays mostly in Dan / Sharon leagues, where the Meta campaign runs)
      // how many parents follow a team (devices with a full follow), for "more than N parents" on the first screen; cached 6 hours
      if (p === '/api/count' && req.method === 'GET') {
        const ck = new Request(new URL('/__count', url));
        const hit = await caches.default.match(ck);
        if (hit) return hit;
        const r = await env.DB.prepare(`SELECT COUNT(DISTINCT device) n FROM follows WHERE kind='full'`).first();
        const res = json({ n: (r && r.n) || 0 });
        res.headers.set('cache-control', 'public, max-age=21600');
        await caches.default.put(ck, res.clone());
        return res;
      }
      // how many phones follow one team (full follow), for the player's share line; 0 under 3 so a tiny number never shows; cached 6 hours
      if (p === '/api/tcount' && req.method === 'GET') {
        const team = (url.searchParams.get('team') || '').slice(0, 200);
        if (!team.includes('|')) return json({ n: 0 });
        const ck = new Request(new URL('/__tcount?team=' + encodeURIComponent(team), url));
        const hit = await caches.default.match(ck);
        if (hit) return hit;
        const r = await env.DB.prepare(`SELECT COUNT(DISTINCT device) n FROM follows WHERE team=? AND kind='full'`).bind(team).first();
        const n = (r && r.n) || 0;
        const res = json({ n: n >= 3 ? n : 0 });
        res.headers.set('cache-control', 'public, max-age=21600');
        await caches.default.put(ck, res.clone());
        return res;
      }
      if (p === '/api/popular' && req.method === 'GET') {
        const ck = new Request(new URL('/__popular', url));
        const hit = await caches.default.match(ck);
        if (hit) return hit;
        const rows = (await env.DB.prepare(`SELECT team, COUNT(*) n FROM follows WHERE kind='full' GROUP BY team`).all()).results;
        const pack = await getPack(env).catch(() => null);
        const lgName = new Map((pack?.lg || []).map(l => [l[1], l[0]]));
        const CENTER = /דן|שרון|רעננה|ת"א|תל אביב|ת״א|פ"ת|פתח תק|כפר סבא|הרצליה|רמת גן|אונו|ירקון|נתניה|גבעתיים|חולון|בת ים|ראשל|מרכז|השפלה|שפלה|מודיעין|רמלוד/;
        const names = new Map(), center = new Map();
        for (const { team, n } of rows) {
          const [slug, name] = team.split('|');
          names.set(name, (names.get(name) || 0) + n);
          if (CENTER.test(lgName.get(slug) || '')) center.set(name, (center.get(name) || 0) + n);
        }
        const out = [...groupClubs(names)].sort((a, b) => b[1] - a[1]).slice(0, 60)
          .map(([label, n]) => { const q = label.replace(/ \(\+.*\)$/, ''); return { q, n, c: (center.get(q) || 0) * 2 >= (names.get(q) || 1) ? 1 : 0 }; });
        const res = json(out);
        res.headers.set('cache-control', 'public, max-age=21600');
        await caches.default.put(ck, res.clone());
        return res;
      }
      if (p === '/api/data' && req.method === 'GET') {
        // a ready copy at Cloudflare's edge, replaced whenever the schedule is rebuilt (hourly), instead of reading 1MB from KV on every open
        const gen = await env.KV.get('pack:gen');
        const ck = gen && new Request(url.origin + '/__pack?g=' + encodeURIComponent(gen));
        const checked = await env.KV.get('pack:checked'); // the copy may be older than the last check when nothing changed
        const withChecked = r => { if (!checked) return r; const o = new Response(r.body, r); o.headers.set('x-checked', checked); o.headers.set('access-control-expose-headers', 'x-checked'); return o; };
        if (ck) { const hit = await caches.default.match(ck); if (hit) return withChecked(hit); }
        const t = await env.KV.get('pack');
        if (!t) return json({ error: 'no data yet' }, 503);
        const res = new Response(t, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=300, s-maxage=7200' } });
        if (ck) ctx.waitUntil(caches.default.put(ck, res.clone()));
        return withChecked(res);
      }
      if (p === '/api/config') return json({ vapid: (await vapidOf(env)).publicKey });
      if (p === '/api/state' && req.method === 'POST') return saveState(env, await readJSON(req));
      // app errors from parents' phones (message, place, browser tag): the last 200, for the stats page
      if (p === '/api/err' && req.method === 'POST') {
        const b = await readJSON(req).catch(() => ({}));
        const clip = (v, n) => String(v || '').replace(/[\u0000-\u001f]/g, ' ').slice(0, n);
        const e = { ts: Date.now(), m: clip(b.m, 200), at: clip(b.at, 80), tag: clip(b.tag, 12), v: clip(b.v, 12) };
        if (e.m) { const list = JSON.parse(await env.KV.get('errs') || '[]'); list.push(e); await env.KV.put('errs', JSON.stringify(list.slice(-200))); }
        return json({ ok: true });
      }
      if (p === '/api/event' && req.method === 'POST') {
        const b = await readJSON(req);
        if (!DEVICE.test(b.device || '') || !/^[a-z0-9_]{2,24}$/.test(b.type || '')) return json({ error: 'bad' }, 400);
        await track(env, b.device, b.type);
        return json({ ok: true });
      }
      if (p === '/api/push' && req.method === 'POST') {
        const b = await readJSON(req);
        if (!DEVICE.test(b.device || '')) return json({ error: 'device' }, 400);
        const sub = b.subscription;
        const okEndpoint = typeof sub?.endpoint === 'string' && (sub.endpoint.startsWith('https://') || (env.DEV_ALLOW_HTTP_PUSH === '1' && sub.endpoint.startsWith('http://localhost')));
        if (sub && !(okEndpoint && sub.keys?.p256dh && sub.keys?.auth)) return json({ error: 'subscription' }, 400);
        await env.DB.prepare('UPDATE devices SET push=? WHERE id=?').bind(sub ? JSON.stringify({ endpoint: sub.endpoint, keys: sub.keys }) : null, b.device).run();
        await track(env, b.device, sub ? 'push_on' : 'push_off');
        return json({ ok: true });
      }
      if (p === '/api/feedback' && req.method === 'POST') {
        const b = await readJSON(req);
        const topics = ['wrong', 'team', 'push', 'cal', 'a11y', 'idea', 'other'];
        const text = String(b.text || '').trim().slice(0, 1500);
        if (!DEVICE.test(b.device || '') || !topics.includes(b.topic) || text.length < 2) return json({ error: 'bad' }, 400);
        const recent = await env.DB.prepare('SELECT COUNT(*) c FROM feedback WHERE device=? AND ts>?').bind(b.device, Date.now() - 864e5).first();
        if (recent.c >= 10) return json({ error: 'too many' }, 429);
        const teams = Array.isArray(b.teams) ? b.teams.filter(k => TEAM.test(k)).slice(0, 10) : [];
        const diag = b.diag && typeof b.diag === 'object'
          ? JSON.stringify(Object.fromEntries(Object.entries(b.diag).slice(0, 12).map(([k, v]) => [String(k).slice(0, 20), String(v).slice(0, 60)]))) : null;
        await env.DB.prepare('INSERT INTO feedback(ts,device,topic,source,text,contact,teams,platform,diag) VALUES(?,?,?,?,?,?,?,?,?)')
          .bind(Date.now(), b.device, b.topic, b.source === 'my' ? 'my' : 'help', text, String(b.contact || '').trim().slice(0, 120) || null,
            JSON.stringify(teams), ['ios', 'android', 'other'].includes(b.platform) ? b.platform : 'other', diag).run();
        await track(env, b.device, 'feedback');
        return json({ ok: true });
      }
      if (p === '/api/me' && req.method === 'GET') { // for "מה בדקנו בטלפון הזה" in Help
        const device = url.searchParams.get('device') || '';
        if (!DEVICE.test(device)) return json({ error: 'device' }, 400);
        const [d, cal] = await Promise.all([
          env.DB.prepare('SELECT push IS NOT NULL AS push FROM devices WHERE id=?').bind(device).first(),
          env.DB.prepare("SELECT MAX(day) day FROM activity WHERE device=? AND type='cal_fetch'").bind(device).first(),
        ]);
        return json({ known: !!d, push: !!d?.push, calDay: cal?.day || null }, 200, { 'cache-control': 'no-store' });
      }
      if (p === '/api/restore' && req.method === 'GET') { // the iPhone home-screen app picks up what was set up in Safari
        const device = url.searchParams.get('device') || '';
        if (!DEVICE.test(device)) return json({ error: 'device' }, 400);
        const [d, f, n, pr] = await Promise.all([
          env.DB.prepare('SELECT prefs FROM devices WHERE id=?').bind(device).first(),
          env.DB.prepare('SELECT team, kind FROM follows WHERE device=?').bind(device).all(),
          env.DB.prepare('SELECT team, nick FROM nicks WHERE device=?').bind(device).all(),
          env.DB.prepare('SELECT data FROM practices WHERE device=?').bind(device).first(),
        ]);
        if (!d) return json({ known: false }, 200, { 'cache-control': 'no-store' });
        const data = pr ? JSON.parse(pr.data) : { list: [], skips: {} };
        return json({ known: true, prefs: JSON.parse(d.prefs || '{}'), full: f.results.filter(r => r.kind === 'full').map(r => r.team), res: f.results.filter(r => r.kind === 'res').map(r => r.team),
          nicks: Object.fromEntries(n.results.map(r => [r.team, r.nick])), practices: data.list, pskips: data.skips, pmoves: data.moves || {} }, 200, { 'cache-control': 'no-store' });
      }
      if (p === '/api/teamprac' && req.method === 'POST') { // the shared practice schedules of the teams this parent follows
        const b = await readJSON(req);
        if (!DEVICE.test(b.device || '')) return json({ error: 'device' }, 400);
        const keys = (Array.isArray(b.teams) ? b.teams : []).filter(k => TEAM.test(k)).slice(0, 30);
        if (!keys.length) return json({});
        const { results } = await env.DB.prepare(`SELECT team, data, by, at FROM team_prac WHERE team IN (${keys.map(() => '?').join(',')})`).bind(...keys).all();
        return json(Object.fromEntries(results.map(r => [r.team, { ...JSON.parse(r.data), at: r.at, mine: r.by === b.device }])), 200, { 'cache-control': 'no-store' });
      }
      if (p === '/api/feedback-done' && req.method === 'POST') {
        if (!keyAllowed(env, url, req)) return json({ error: 'key' }, 403);
        const id = Number(url.searchParams.get('id')), on = url.searchParams.get('on') === '1' ? Date.now() : null;
        if (!Number.isInteger(id)) return json({ error: 'id' }, 400);
        await env.DB.prepare('UPDATE feedback SET done=? WHERE rowid=?').bind(on, id).run();
        ctx.waitUntil(caches.default.delete(new Request(url.origin + '/__stats')));
        return json({ ok: true });
      }
      if (p === '/api/ks-announce' && req.method === 'POST') {
        if (!keyAllowed(env, url, req)) return json({ error: 'key' }, 403);
        return json(await ksAnnounce(env));
      }
      // reading practices from a picture or a message was removed (Jan 2027): older copies of the app get a clear 'gone'
      if ((p === '/api/prac-read' || p === '/api/prac-read-done') && req.method === 'POST') return json({ error: 'gone' }, 410, { 'cache-control': 'no-store' });
      if (p === '/api/pimg' && req.method === 'GET') { // a schedule picture a parent agreed to share, for the stats page only
        if (!keyAllowed(env, url, req)) return json({ error: 'key' }, 403);
        const v = await env.KV.get('pimg:' + (url.searchParams.get('id') || '').replace(/[^a-z0-9]/g, ''));
        if (!v) return new Response('not found', { status: 404 });
        const m = v.match(/^data:(image\/\w+);base64,(.*)$/s); if (!m) return new Response('bad', { status: 500 });
        return new Response(Uint8Array.from(atob(m[2]), c => c.charCodeAt(0)), { headers: { 'content-type': m[1], 'cache-control': 'private, no-store' } });
      }
      if (p === '/api/live' && req.method === 'POST') {
        const r = await liveScore(env, await readJSON(req));
        return json(r, r.status);
      }
      if (p === '/api/live' && req.method === 'GET') {
        const ids = (url.searchParams.get('games') || '').split(',').map(Number).filter(n => Number.isInteger(n) && n !== 0).slice(0, 20);
        const out = {};
        await Promise.all(ids.map(async id => { const v = JSON.parse(await env.KV.get('live:' + id) || 'null'); if (v) out[id] = { hs: v.hs, as: v.as, p: v.p, ts: v.ts, conf: v.conf }; }));
        return json(out, 200, { 'cache-control': 'no-store' });
      }
      if (p === '/api/reporter' && req.method === 'POST') {
        const r = await setReporter(env, await readJSON(req));
        return json(r, r.status);
      }
      if (p === '/api/reporter' && req.method === 'GET') { // the teams this phone gets "אני באולם" reminders for
        const device = url.searchParams.get('device') || '';
        if (!DEVICE.test(device)) return json({ error: 'device' }, 400);
        const { results } = await env.DB.prepare('SELECT team FROM reporters WHERE device=?').bind(device).all();
        return json({ teams: results.map(r => r.team) }, 200, { 'cache-control': 'no-store' });
      }
      if (p === '/api/report' && req.method === 'POST') {
        const r = await reportScore(env, await readJSON(req));
        return json(r, r.status);
      }
      if (p === '/api/reports' && req.method === 'GET') {
        // ids from the season files are negative, so any non-zero integer; D1 allows ~100 bound values per query
        const ids = (url.searchParams.get('games') || '').split(',').map(Number).filter(n => Number.isInteger(n) && n !== 0).slice(0, 90);
        return json(await reportsFor(env, ids, url.searchParams.get('device')), 200, { 'cache-control': 'no-store' });
      }
      if (p === '/api/forget' && req.method === 'POST') {
        const b = await readJSON(req);
        if (!DEVICE.test(b.device || '')) return json({ error: 'device' }, 400);
        await forgetDevice(env, b.device);
        return json({ ok: true });
      }
      if (p === '/api/test-push' && req.method === 'POST') {
        const b = await readJSON(req);
        if (!DEVICE.test(b.device || '')) return json({ error: 'device' }, 400);
        if (await env.KV.get('test:' + b.device)) return json({ error: 'wait a minute' }, 429);
        await env.KV.put('test:' + b.device, '1', { expirationTtl: 60 });
        const row = await env.DB.prepare('SELECT push FROM devices WHERE id=?').bind(b.device).first();
        const vapid = await vapidOf(env);
        if (!row?.push) return json({ error: 'push not enabled' }, 400);
        const r = await sendPush(JSON.parse(row.push), { title: 'טיפ-אוף ✓', body: 'ההתראות עובדות. נעדכן כשמשהו משתנה במשחקים שלכם.', url: '/?n=test', tag: 'test' }, vapid);
        await logPush(env, 'test', r.ok ? 1 : 0, r.ok ? 0 : 1);
        if (r.gone) await env.DB.prepare('UPDATE devices SET push=NULL WHERE id=?').bind(b.device).run();
        return json({ ok: r.ok, status: r.status });
      }
      const cal = p.match(/^\/cal\/([a-f0-9-]{36})\.ics$/);
      if (cal) {
        const g = await env.KV.get('pack:gen'), cck = g && new Request(url.origin + '/__cal/' + cal[1] + '?g=' + encodeURIComponent(g));
        if (cck) { const hit = await caches.default.match(cck); if (hit) { ctx.waitUntil(track(env, cal[1], 'cal_fetch').catch(() => {})); return hit; } }
        const [pack, follows, nicks, prac] = await Promise.all([getPack(env), env.DB.prepare("SELECT team FROM follows WHERE device=? AND kind='full'").bind(cal[1]).all(),
          env.DB.prepare('SELECT team, nick FROM nicks WHERE device=?').bind(cal[1]).all(), env.DB.prepare('SELECT data FROM practices WHERE device=?').bind(cal[1]).first()]);
        if (!pack) return new Response('no data', { status: 503 });
        ctx.waitUntil(track(env, cal[1], 'cal_fetch').catch(() => {}));
        const ics = new Response(icsFor(pack, follows.results.map(r => r.team), url.host, Object.fromEntries(nicks.results.map(r => [r.team, r.nick])), prac ? JSON.parse(prac.data) : null), {
          headers: { 'content-type': 'text/calendar; charset=utf-8', 'cache-control': 'public, max-age=900, s-maxage=900', 'content-disposition': 'inline; filename="tipoff.ics"' },
        });
        if (cck) ctx.waitUntil(caches.default.put(cck, ics.clone()));
        return ics;
      }
      if (p === '/stats') {
        if (!keyAllowed(env, url)) return new Response('לא נמצא', { status: 404 });
        const sck = new Request(url.origin + '/__stats');
        if (!url.searchParams.has('fresh')) { const hit = await caches.default.match(sck); if (hit) { const o = new Response(hit.body, hit); o.headers.set('cache-control', 'no-store'); return o; } }
        const html = await statsPage(env, await getPack(env));
        ctx.waitUntil(caches.default.put(sck, new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, s-maxage=900' } })));
        return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'x-robots-tag': 'noindex', 'cache-control': 'no-store' } });
      }
      if (p === '/api/sync' && req.method === 'POST') {
        if (!keyAllowed(env, url, req)) return json({ error: 'key' }, 403);
        return json(await runSync(env, { source: 'manual' }));
      }
      // Plan B: if the association blocks the server, the same data can be sent from a browser (tools/browser-sync.js)
      if (p === '/api/ingest') {
        if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
        if (req.method !== 'POST' || !keyAllowed(env, url, req)) return json({ error: 'key' }, 403, CORS);
        const raw = await readJSON(req, 20e6);
        if (!Array.isArray(raw.leagues) || !Array.isArray(raw.events) || !Array.isArray(raw.venues)) return json({ error: 'shape' }, 400, CORS);
        return json(await runSync(env, { raw, source: 'browser' }), 200, CORS);
      }
      if (p === '/api/dev-quiet' && env.DEV_ALLOW_HTTP_PUSH === '1' && keyAllowed(env, url, req)) {
        await env.KV.put('dev:quiet', url.searchParams.get('on') || '0');
        if (url.searchParams.get('flush')) return json({ sent: await flushPending(env) });
        if (url.searchParams.get('cleanup')) { await cleanup(env); return json({ ok: true }); }
        if (url.searchParams.get('practice')) return json({ sent: await practiceReminders(env, new Date(url.searchParams.get('practice'))) });
        if (url.searchParams.get('ksask')) return json({ sent: await ksRemind(env, url.searchParams.get('ksask')) });
        return json({ ok: true });
      }
      if (p.startsWith('/api/')) return json({ error: 'not found' }, 404);
      // a team's own page: the app, with the team's name in the title and link previews (WhatsApp)
      const tm = p.match(/^\/team\/(\d+)\/?$/);
      if (tm && req.method === 'GET') {
        const page = await env.ASSETS.fetch(new Request(new URL('/', url), req));
        const html = teamMeta(await page.text(), await getPack(env).catch(() => null), +tm[1], url.href);
        return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' } });
      }
      // a team link shared from the app (/?t=<id>&s=…): link previews (WhatsApp and the like) get the team's name and next game.
      // Only for link-preview robots, so a parent opening the link gets the plain app as fast as before.
      if (p === '/' && req.method === 'GET') {
        const tid = url.searchParams.get('t');
        if (tid && /^\d+$/.test(tid) && PREVIEW_BOT.test(req.headers.get('user-agent') || '')) {
          try {
            const page = await env.ASSETS.fetch(req);
            const html = teamMeta(await page.text(), await getPack(env).catch(() => null), +tid, url.href);
            return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' } });
          } catch (e) { /* fall back to the plain app */ }
        }
        return env.ASSETS.fetch(req);
      }
      return env.ASSETS.fetch(req);
    } catch (e) {
      return json({ error: String(e && e.message || e) }, 500);
    }
  },

  async scheduled(event, env, ctx) {
    await ensureSchema(env);
    if (event.cron === '*/15 * * * *') {
      await practiceReminders(env);
      await reporterRemind(env).catch(() => {});
      await ksRemind(env, 'start').catch(() => {});
      const P = ilParts(); if (P.hour === '09' && +P.minute < 15) { await ksRemind(env, 'morning').catch(() => {}); await reporterTally(env).catch(() => {}); }
      // the one-time קט-סל notice, at the time agreed with the owner (sent once: ksAnnounce keeps a KV mark)
      if (`${P.year}-${P.month}-${P.day}` === KS_ANNOUNCE_DAY && P.hour === '17' && +P.minute < 15) await ksAnnounce(env).catch(() => {});
      return;
    }
    if (event.cron === env.EVENING_CRON || event.cron === '0 17,18 * * *') {
      if (ilHour() === 20) { await eveningReminders(env); await cleanup(env); }
      return;
    }
    await runSync(env);
    await flushPending(env); // morning: what was held overnight
  },
};
