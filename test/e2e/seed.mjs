// Puts a sample schedule into the test copy's storage: the season as it was on 28.10.2026 (test/sample-pack-v1.json),
// moved forward by whole weeks so that "today" falls between 4.11 and 10.11 of that season. Weekdays stay the same, games before
// 28.10 keep their results, and later ones have none yet (so קט-סל games can be reported).
// Usage: node test/e2e/seed.mjs   (writes test/e2e/.data/pack.json and loads it into the local KV of test-copy.toml)
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { buildPack } from '../../src/ibba.js';
import { rawFromV1 } from '../make-raw.mjs';

// "today" always lands between 4.11 and 10.11 of the sample (a week or more after it was taken on 28.10), whatever the weekday
const DAY = 864e5, REF = Date.UTC(2026, 10, 4);
const weeks = Math.max(0, Math.floor((Date.now() - REF) / (7 * DAY)));
const shift = weeks * 7 * DAY;
const raw = rawFromV1();
const iso = d => new Date(Date.parse(d + 'Z') + shift).toISOString().slice(0, 19);
raw.events = raw.events.map(e => { const x = e.slice(); x[1] = iso(x[1]); return x; });
const pack = buildPack(raw, new Date().toISOString());
const dir = new URL('./.data/', import.meta.url);
fs.mkdirSync(dir, { recursive: true });
const file = new URL('pack.json', dir);
fs.writeFileSync(file, JSON.stringify(pack));
fs.writeFileSync(new URL('meta.json', dir), JSON.stringify({ shiftDays: weeks * 7, games: pack.g.length, gen: pack.gen }));

const cfg = new URL('./test-copy.toml', import.meta.url).pathname;
const persist = new URL('./.data/state', import.meta.url).pathname;
const put = (key, args) => execFileSync('npx', ['wrangler', 'kv', 'key', 'put', key, ...args, '--binding', 'KV', '--local', '--config', cfg, '--persist-to', persist],
  { stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
put('pack', ['--path', file.pathname]);
put('pack:gen', [pack.gen]);
put('pack:checked', [String(Date.now())]);
console.log(`seed: ${pack.g.length} games, moved ${weeks * 7} days`);
