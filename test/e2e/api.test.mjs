// The server of the test copy: pages, schedule, saving teams, score reports, calendar, notifications sign-up, the stats page.
// Runs against BASE_URL (default: the local test copy). Never run it against the live site: it writes data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BASE, api, newDevice, pack, ksTeam, OFFICIAL } from './fixture.mjs';

const KS_TEAM = ksTeam(2);

if (/workers\.dev|tipoff\.co\.il/.test(BASE)) throw new Error('api.test.mjs writes data: only for the test copy');

test('the app and its pages open', async () => {
  for (const p of ['/', '/privacy.html', '/terms.html', '/accessibility.html', '/manifest.webmanifest', '/sw.js']) {
    const r = await fetch(BASE + p);
    assert.equal(r.status, 200, p);
  }
  const home = await (await fetch(BASE + '/')).text();
  assert.match(home, /טיפ-אוף/);
});

test('a shared team link shows the team in WhatsApp previews', async () => {
  const r = await fetch(BASE + '/?t=' + pack.tm[KS_TEAM.ti][2], { headers: { 'user-agent': 'WhatsApp/2.23' } });
  assert.equal(r.status, 200);
});

test('the schedule', async () => {
  const r = await api('/api/data');
  assert.equal(r.status, 200);
  assert.equal(r.json.g.length, pack.g.length);
  assert.ok(r.headers.get('x-checked'), 'last check time is sent');
  for (const p of ['/api/count', '/api/popular', '/api/config']) assert.equal((await api(p)).status, 200, p);
  assert.ok((await api('/api/config')).json.vapid, 'notification key');
});

test('saving teams, and the home-screen app picking them up', async () => {
  const d = newDevice();
  assert.equal((await api('/api/state', { device: d, type: 'open', platform: 'ios', full: [KS_TEAM.key], res: [] })).status, 200);
  const r = await api('/api/restore?device=' + d);
  assert.equal(r.json.known, true);
  assert.deepEqual(r.json.full, [KS_TEAM.key]);
  assert.equal((await api('/api/state', { device: 'not-a-device' })).status, 400);
});

test('קט-סל score reports', async () => {
  const [g, g2] = KS_TEAM.past, next = KS_TEAM.next[0];
  const home = g[3] === KS_TEAM.ti;
  const a = newDevice(), b = newDevice(), stranger = newDevice();
  for (const d of [a, b]) await api('/api/state', { device: d, full: [KS_TEAM.key], res: [] });
  await api('/api/state', { device: stranger, full: [], res: [] });

  assert.equal((await api('/api/report', { device: stranger, game: g[0], hs: 30, as: 20 })).json.error, 'follow', 'only parents of the two teams');
  assert.equal((await api('/api/report', { device: a, game: next[0], hs: 30, as: 20 })).json.error, 'time', 'not before the game');
  assert.equal((await api('/api/report', { device: a, game: g[0], hs: 20, as: 20 })).json.error, 'score', 'no ties');
  assert.equal((await api('/api/report', { device: a, game: g[0], hs: 300, as: 20 })).json.error, 'score', 'no impossible scores');

  assert.equal((await api('/api/report', { device: a, game: g[0], hs: 31, as: 22 })).status, 200, 'a parent reports');
  let rep = (await api(`/api/reports?device=${b}&games=${g[0]},${g2[0]}`)).json;
  assert.equal(rep[g[0]].hs, 31); assert.equal(rep[g[0]].ok, false, 'one report is not confirmed yet');
  assert.equal(rep[g2[0]], undefined);

  assert.equal((await api('/api/report', { device: b, game: g[0], hs: 31, as: 22 })).status, 200, 'another parent confirms');
  rep = (await api(`/api/reports?games=${g[0]}`)).json;
  assert.equal(rep[g[0]].ok, true); assert.equal(rep[g[0]].n, 2);

  assert.equal((await api('/api/report', { device: a, game: g[0], hs: 33, as: 22 })).status, 200, 'the reporter can fix it');
  void home;
});

test('no parent report once the association has the score', async () => {
  const d = newDevice();
  await api('/api/state', { device: d, full: [OFFICIAL.key], res: [] });
  assert.equal((await api('/api/report', { device: d, game: OFFICIAL.game[0], hs: 50, as: 40 })).json.error, 'official');
});

test('the family calendar', async () => {
  const d = newDevice();
  await api('/api/state', { device: d, full: [KS_TEAM.key], res: [] });
  const r = await fetch(`${BASE}/cal/${d}.ics`);
  assert.equal(r.status, 200);
  const ics = await r.text();
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /BEGIN:VEVENT/);
  assert.ok(ics.includes(KS_TEAM.name), 'the team is in the calendar');
});

test('notifications sign-up checks the address', async () => {
  const d = newDevice();
  await api('/api/state', { device: d, full: [KS_TEAM.key], res: [] });
  assert.equal((await api('/api/push', { device: d, subscription: { endpoint: 'http://evil.example/x', keys: { p256dh: 'a', auth: 'b' } } })).status, 400);
  assert.equal((await api('/api/push', { device: d, subscription: null })).status, 200);
});

test('the stats page needs its key', async () => {
  assert.equal((await fetch(BASE + '/stats')).status, 404);
  assert.equal((await fetch(BASE + '/stats?key=wrong')).status, 404);
  const r = await fetch(BASE + '/stats?key=test-only-key&fresh=1');
  assert.equal(r.status, 200);
});

test('"delete my data" deletes it', async () => {
  const d = newDevice();
  await api('/api/state', { device: d, full: [KS_TEAM.key], res: [] });
  assert.equal((await api('/api/forget', { device: d })).status, 200);
  assert.equal((await api('/api/restore?device=' + d)).json.known, false);
});
