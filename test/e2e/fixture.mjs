// Picks teams and games from the sample schedule that test/e2e/seed.mjs loaded, so the tests don't depend on names.
import fs from 'node:fs';

export const BASE = process.env.BASE_URL || 'http://127.0.0.1:8787';
const pack = JSON.parse(fs.readFileSync(new URL('./.data/pack.json', import.meta.url), 'utf8'));
export { pack };

const KS = new Set(['ks-a', 'ks-b', 'gks-a', 'gks-b']);
// Israel time as the pack writes it: YYMMDDHHMM
export const ilStamp = (t = Date.now()) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', year: '2-digit', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(t)).map(x => [x.type, x.value]));
  return p.year + p.month + p.day + p.hour + p.minute;
};
export const teamKey = ti => pack.lg[pack.tm[ti][1]][1] + '|' + pack.tm[ti][0];
const isKs = row => KS.has(pack.lg[row[2]][2]);
const now = ilStamp(), hourAgo = ilStamp(Date.now() - 2 * 36e5);

// קט-סל teams with a finished game nobody reported (2+ hours ago) and a game still to come. Each test run that reports a score
// takes its own team (ksTeam(0) Android, ksTeam(1) iPhone, ksTeam(2) server tests), so they don't see each other's reports.
const KS_LIST = [];
{
  const byTeam = new Map();
  for (const g of pack.g) if (isKs(g)) for (const ti of [g[3], g[4]]) { if (!byTeam.has(ti)) byTeam.set(ti, []); byTeam.get(ti).push(g); }
  for (const [ti, games] of byTeam) {
    const past = games.filter(g => g[1] < hourAgo && g[6] == null).sort((a, b) => (a[1] < b[1] ? 1 : -1));
    const next = games.filter(g => g[1] > now).sort((a, b) => (a[1] < b[1] ? -1 : 1));
    if (past.length >= 2 && next.length) KS_LIST.push({ ti, key: teamKey(ti), name: pack.tm[ti][0], id: pack.tm[ti][2], past, next });
  }
}
// one team per league (so two tests never report the same game), and names that appear once (so a search finds just that team)
export function ksTeam(n) {
  const names = new Map(); for (const t of pack.tm) names.set(t[0], (names.get(t[0]) || 0) + 1);
  const leagues = new Set(), list = KS_LIST.filter(t => t.id && names.get(t.name) === 1 && !leagues.has(pack.tm[t.ti][1]) && leagues.add(pack.tm[t.ti][1]));
  if (list.length <= n) throw new Error('not enough קט-סל teams with past and upcoming games in the sample');
  return list[n];
}
export const KS_TEAM = ksTeam(0);

// a game the association already has a score for, and one of its teams
const official = pack.g.find(g => g[6] != null);
export const OFFICIAL = { game: official, key: teamKey(official[3]) };

// a team with a game still to come (for the calendar), in a youth league
export const NEXT_TEAM = KS_TEAM;

export const newDevice = () => crypto.randomUUID();
export async function api(path, body) {
  const r = await fetch(BASE + path, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const text = await r.text();
  let json = null; try { json = JSON.parse(text); } catch (e) {}
  return { status: r.status, json, text, headers: r.headers };
}
