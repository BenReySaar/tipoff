// The light sync (2.1.2027): every 30 minutes only the games from 3 days ago to 14 days ahead, the whole season every 6 hours,
// one request at a time, and a pause of hours after the association refuses us. Runs the real runSync against a fake association
// site and fake storage, and counts the requests.   Run: node test/sync-light.mjs
import assert from 'node:assert/strict';
import { ilIso, SYNC_UA } from '../src/ibba.js';

const DAY = 864e5, NOW = Date.now();
// ---- a small fake season: 30 leagues, 40 games each, from 60 days ago to 120 days ahead ----
const leagues = Array.from({ length: 30 }, (_, i) => ({ id: 1 + i, name: `נערים א דן ${i + 1}`, slug: `2026-na-${i + 1}`, count: 40 }));
const venues = Array.from({ length: 20 }, (_, i) => ({ id: 500 + i, name: `אולם ${i + 1}` }));
let nextId = 10000;
const game = (lg, whenMs, k) => {
  const h = 100 + lg * 10 + (k % 5), a = 100 + lg * 10 + ((k + 1) % 5) + 5;
  const date = ilIso(Math.round(whenMs / 36e5) * 36e5).slice(0, 16) + ':00';
  const past = whenMs < NOW;
  return { id: nextId++, date, leagues: [lg], venues: [500 + (k % 20)], home: { team: 'קבוצה ' + h }, away: { team: 'קבוצה ' + a },
    teams: [h, a], state: past ? 'finished' : 'future', main_results: past ? ['70', '60'] : [], stage_id: 1 + (k % 10) };
};
let events = [];
for (const l of leagues) for (let k = 0; k < 40; k++) events.push(game(l.id, NOW - 60 * DAY + k * 4.5 * DAY + l.id * 36e5, k));

// ---- the fake site ----
const site = { requests: 0, refuse: false, ignoreDates: false };
const page = (list, u) => { const per = +(u.searchParams.get('per_page') || 10), p = +(u.searchParams.get('page') || 1); return { body: list.slice((p - 1) * per, p * per), pages: Math.max(1, Math.ceil(list.length / per)) }; };
globalThis.fetch = async (url) => {
  site.requests++;
  const u = new URL(url);
  if (site.refuse) return new Response('<html>blocked</html>', { status: 403, headers: { 'content-type': 'text/html' } });
  const json = ({ body, pages }) => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json', 'X-WP-TotalPages': String(pages) } });
  if (u.searchParams.get('feed') === 'xlsx') return new Response(new ArrayBuffer(0), { headers: { 'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' } });
  const path = u.pathname.replace('/wp-json/sportspress/v2', '');
  if (path === '/leagues' && u.searchParams.get('slug')) return json({ body: [{ id: 1000, name: '2026' }], pages: 1 });
  if (path === '/leagues') return json(page(leagues, u));
  if (path === '/venues') { const ids = u.searchParams.get('include').split(',').map(Number); return json({ body: venues.filter(v => ids.includes(v.id)), pages: 1 }); }
  if (path === '/events') {
    let list = events;
    if (u.searchParams.get('include')) { const ids = u.searchParams.get('include').split(',').map(Number); list = list.filter(e => ids.includes(e.id)); }
    if (u.searchParams.get('leagues')) { const ids = u.searchParams.get('leagues').split(',').map(Number); list = list.filter(e => ids.includes(e.leagues[0])); }
    if (!site.ignoreDates && u.searchParams.get('after')) { const a = u.searchParams.get('after'), b = u.searchParams.get('before'); list = list.filter(e => e.date > a && e.date < b); }
    list = [...list].sort((x, y) => x.date < y.date ? -1 : 1);
    return json(page(list, u));
  }
  return new Response('not found', { status: 404 });
};

// ---- fake storage ----
const kv = new Map();
const stmt = { bind() { return stmt; }, async all() { return { results: [] }; }, async first() { return null; }, async run() { return {}; } };
const env = {
  SEASON: '2026', SYNC_PAUSE_MS: '0',
  KV: { async get(k) { return kv.has(k) ? kv.get(k) : null; }, async put(k, v) { kv.set(k, String(v)); }, async delete(k) { kv.delete(k); } },
  DB: { prepare() { return stmt; }, async batch() { return []; } },
};
const { runSync } = await import('../src/worker.js');
const run = async () => { site.requests = 0; const s = await runSync(env); return { ...s, siteRequests: site.requests }; };
const pack = () => JSON.parse(kv.get('pack'));
const rawFull = () => JSON.parse(kv.get('raw:full'));
const ageFull = ms => { const f = rawFull(); f.at -= ms; kv.set('raw:full', JSON.stringify(f)); };

// 1. first run: the whole season
let s = await run();
assert.equal(s.ok, true, s.error); assert.equal(s.read, 'full');
assert.equal(pack().g.length, 1200);
const fullRequests = s.siteRequests - 30; // minus the 30 Excel files (first time: every league)
console.log('full read:', fullRequests, 'requests (+30 Excel files)');
assert.equal(s.requests, s.siteRequests, 'every request is counted');
assert.match(SYNC_UA, /^TipOff\/1\.0 \(\+https:\/\/tipoff\.tipoff-il\.workers\.dev; /, 'the server says who it is');
assert.ok(!/Mozilla/.test(SYNC_UA), 'no pretending to be a browser');

// 2. half an hour later: only the near games
s = await run();
assert.equal(s.ok, true, s.error); assert.equal(s.read, 'recent');
console.log('light read:', s.siteRequests, 'requests,', s.recentGames, 'games in the window');
assert.ok(s.siteRequests <= 4, 'the light read is a few requests: ' + s.siteRequests);
assert.equal(s.changes, 0); assert.equal(pack().g.length, 1200);
assert.equal(s.outsideWindow, 0);

// 3. changes on the site, seen by the light read
const from = ilIso(NOW - 3 * DAY), to = ilIso(NOW + 14 * DAY);
const near = events.filter(e => e.date > ilIso(NOW + DAY) && e.date < to);
const [mv, gone, far, res] = near;
mv.date = mv.date.slice(0, 11) + '21:15:00';                                   // new time, same day
events = events.filter(e => e !== gone);                                        // taken off the board
far.date = ilIso(NOW + 40 * DAY).slice(0, 16) + ':00';                          // moved out of the window
const past = events.find(e => e.date > from && e.date < ilIso(NOW - DAY));
past.main_results = ['81', '79'];                                              // score corrected
const added = game(3, NOW + 5 * DAY, 7); events.push(added);                    // a new game
s = await run();
assert.equal(s.ok, true, s.error); assert.equal(s.read, 'recent');
assert.equal(s.lookedUp, 2, 'the game taken off and the one moved far are looked up by id');
const P = pack(), ids = new Set(P.g.map(g => g[0]));
assert.ok(!ids.has(gone.id), 'the removed game is gone');
assert.ok(ids.has(far.id) && ids.has(added.id) && ids.has(mv.id));
const row = id => P.g.find(g => g[0] === id);
assert.equal(String(row(far.id)[1]).slice(0, 6), far.date.slice(2, 10).replace(/-/g, ''), 'the far move is seen at once');
assert.equal(String(row(mv.id)[1]).slice(6, 10), '2115');
assert.equal(P.g.length, 1200, '1200 - 1 removed + 1 added');
const kinds = JSON.parse(kv.get('sync:status')).changes;
assert.ok(kinds >= 3, 'moved, moved far, removed: ' + kinds);
console.log('light read with changes:', s.siteRequests, 'requests,', s.changes, 'changes');

// 4. the next light read doesn't look up the same games again
s = await run();
assert.equal(s.read, 'recent'); assert.equal(s.lookedUp, 0); assert.equal(s.changes, 0);

// 5. six hours later: the whole season again
ageFull(6 * 3600e3);
s = await run();
assert.equal(s.read, 'full'); assert.equal(s.ok, true, s.error);

// 6. the site ignores the date filter: still right, just not lighter
site.ignoreDates = true;
s = await run();
assert.equal(s.read, 'recent'); assert.ok(s.outsideWindow > 0); assert.equal(s.changes, 0);
site.ignoreDates = false;

// 7. Excel twice a day, only leagues that played since (all of them once a week)
events = events.filter(e => !(e.leagues[0] > 25 && e.date >= ilIso(NOW - 6 * DAY) && e.date <= ilIso(NOW))); // 5 leagues had no game lately
const h = JSON.parse(kv.get('hist')); h.at -= 12 * 3600e3; kv.set('hist', JSON.stringify(h)); kv.set('hist:tried', String(h.at));
s = await run();
const played = new Set(events.filter(e => e.date >= ilIso(h.at - 3 * DAY) && e.date <= ilIso(NOW)).map(e => e.leagues[0])).size;
assert.equal(s.histRead, played, 'Excel files only for leagues that played');
assert.ok(played < 30);
console.log('Excel after 12 hours:', s.histRead, 'of 30 leagues');

// 8. the site refuses us: wait 2 hours, then 4
site.refuse = true;
s = await run();
assert.equal(s.ok, false); assert.equal(s.siteRequests, 1, 'stops at the first refusal');
let back = JSON.parse(kv.get('sync:backoff'));
assert.ok(Math.abs(back.until - NOW - 2 * 3600e3) < 60e3);
s = await run();
assert.equal(s.siteRequests, 0, 'no requests while waiting'); assert.ok(s.skipped);
back.until = Date.now() - 1; kv.set('sync:backoff', JSON.stringify(back));
s = await run();
assert.equal(s.siteRequests, 1);
back = JSON.parse(kv.get('sync:backoff'));
assert.ok(back.until - Date.now() > 3.9 * 3600e3, 'second wait is 4 hours');
site.refuse = false;
back.until = Date.now() - 1; kv.set('sync:backoff', JSON.stringify(back));
s = await run();
assert.equal(s.ok, true, s.error); assert.equal(kv.get('sync:backoff'), undefined, 'cleared after a good read');
// a manual sync (from /stats) doesn't wait
kv.set('sync:backoff', JSON.stringify({ until: Date.now() + 3600e3 }));
site.requests = 0; s = await runSync(env, { source: 'manual' }); assert.equal(s.ok, true, s.error); assert.equal(s.read, 'full');

// the worker module may export only functions (anything else stops the Workers runtime)
const W = await import('../src/worker.js');
for (const [k, v] of Object.entries(W)) if (k !== 'default') assert.equal(typeof v, 'function', 'worker.js exports a non-function: ' + k);
console.log('sync-light: ok');
