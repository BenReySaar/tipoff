// "איך נגמר?" did not show in the app on the home screen: the app keeps the time it was opened (NOW), and a phone keeps the app
// open in the background for hours. These checks run the real code from public/index.html and public/sw.js with a fake browser
// around it, so they fail if the fix is removed or broken.  Run: node test/resume.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';

const html = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const between = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert.ok(i >= 0 && j > i, 'marker not found: ' + a); return s.slice(i, j + b.length); };

const T = (h, m = 0, s = 0) => Date.UTC(2026, 11, 28, h - 2, m, s); // Israel time, 28.12 (UTC+2)
const realNow = Date.now;
let clock = 0; Date.now = () => clock;

// ---- the cause: the report button needs NOW to be an hour after the start; an old NOW hides it ----
{
  const line = html.split('\n').find(l => l.startsWith('const repTime='));
  assert.ok(line, 'repTime not found');
  const repTime = (NOW) => new Function('NOW', 'isKs', line + '\nreturn repTime;')(NOW, () => true);
  const game = { date: new Date(T(16)) }; // a קט-סל game at 16:00
  assert.equal(repTime(new Date(T(9)))(game), false, 'opened at 9:00 and never reloaded: no button');
  assert.equal(repTime(new Date(T(18)))(game), true, 'opened fresh at 18:00: button shows');
  console.log('cause: a stale NOW hides "איך נגמר?" — confirmed');
}

// ---- the fix: coming back to the app after a while reloads it ----
const block = between(html, '/* resume:start', '/* resume:end */');
function app({ openedAt, S = {} }) {
  clock = openedAt;
  const listeners = {}, win = {};
  const doc = { visibilityState: 'visible', addEventListener: (t, f) => (listeners[t] = f) };
  const store = new Map(globalThis.__session || []);
  const session = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) };
  const loc = { reloads: 0, reload() { this.reloads++; globalThis.__session = [...store]; } };
  const tracked = [];
  new Function('S', 'NOW', 'track', 'location', 'sessionStorage', 'document', 'addEventListener', block)(
    { repG: null, liveG: null, ...S }, new Date(openedAt), t => tracked.push(t), loc, session, doc, (t, f) => (win[t] = f));
  return {
    loc, tracked, store,
    hide(at) { clock = at; doc.visibilityState = 'hidden'; listeners.visibilitychange(); },
    show(at) { clock = at; doc.visibilityState = 'visible'; listeners.visibilitychange(); },
    restore(at) { clock = at; win.pageshow({ persisted: true }); },
  };
}

{ // opened in the morning, back after the game: opens fresh
  globalThis.__session = [];
  const a = app({ openedAt: T(9) }); a.hide(T(9, 5)); a.show(T(18));
  assert.equal(a.loc.reloads, 1, 'back after hours: reload');
  const b = app({ openedAt: T(18) }); // the reload
  assert.deepEqual(b.tracked, ['resume_reload'], 'the reload is counted once');
  assert.equal(b.store.has('tipoff.resumed'), false);
}
{ // a quick look at WhatsApp: stays as it is
  globalThis.__session = [];
  const a = app({ openedAt: T(9) }); a.hide(T(10)); a.show(T(10, 0, 30));
  assert.equal(a.loc.reloads, 0, 'away 30 seconds: no reload');
}
{ // just opened a few minutes ago: no need
  globalThis.__session = [];
  const a = app({ openedAt: T(9) }); a.hide(T(9, 2)); a.show(T(9, 10));
  assert.equal(a.loc.reloads, 0, 'opened 10 minutes ago: no reload');
}
{ // typing a score: never lose it
  globalThis.__session = [];
  const a = app({ openedAt: T(9), S: { repG: 3, repDraft: { h: '24' } } }); a.hide(T(9, 5)); a.show(T(18));
  assert.equal(a.loc.reloads, 0, 'half-typed score: no reload');
  const b = app({ openedAt: T(9), S: { repG: 3, repDraft: { prompt: 1 } } }); b.hide(T(9, 5)); b.show(T(18));
  assert.equal(b.loc.reloads, 1, 'empty score form: reload is fine');
}
{ // iPhone restoring the page from memory (pageshow) also counts
  globalThis.__session = [];
  const a = app({ openedAt: T(9) }); a.hide(T(9, 5)); a.restore(T(18)); a.show(T(18));
  assert.equal(a.loc.reloads, 1, 'restored page: one reload, not two');
}
console.log('resume: ok');

// ---- tapping a notification while the app is open in the background ----
{
  const sw = fs.readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  async function tap({ clients: open }) {
    const handlers = {}, opened = [];
    const self = { addEventListener: (t, f) => (handlers[t] = f), registration: {}, skipWaiting() {} };
    const clients = { matchAll: async () => open, openWindow: async u => { opened.push(u); return {}; }, claim() {} };
    new Function('self', 'clients', 'location', 'caches', 'fetch', sw)(self, clients, { origin: 'https://tipoff.example' }, {}, () => {});
    let wait;
    handlers.notificationclick({ notification: { close() {}, data: { url: '/?n=rp_ask&rg=123' } }, waitUntil: p => (wait = p) });
    await wait;
    return opened;
  }
  const client = navigate => { const c = { url: 'https://tipoff.example/', navigated: [], focus: async () => c,
    navigate: async u => { if (!navigate) throw new TypeError('not controlled'); c.navigated.push(u); return c; } }; return c; };
  const target = 'https://tipoff.example/?n=rp_ask&rg=123';

  const ok = client(true);
  assert.deepEqual(await tap({ clients: [ok] }), [], 'app open: moves to the score form, no new window');
  assert.deepEqual(ok.navigated, [target]);
  assert.deepEqual(await tap({ clients: [client(false)] }), [target], 'the phone refuses to move the window: opens the form in a new one');
  assert.deepEqual(await tap({ clients: [] }), [target], 'app closed: opens it');
  console.log('notification tap: ok');
}
Date.now = realNow;
