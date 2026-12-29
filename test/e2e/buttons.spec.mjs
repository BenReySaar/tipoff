// Every button and link on the main screens: links must point somewhere valid; each button is pressed on a fresh screen and must
// be clickable, cause no error, leave the screen with content, and any sheet it opens must close again.
import { test, expect } from '@playwright/test';
import { guard, seedPhone, closeOverlays, describeDialog, appReady, linkProblem, notBlank } from './helpers.mjs';
import { ksTeam } from './fixture.mjs';

const KS_TEAM = ksTeam(3); // its own team: pressing buttons here never touches the teams the other tests report on

const teamId = KS_TEAM.id;
const nav = name => async page => { await page.getByRole('navigation', { name: 'ניווט ראשי' }).getByRole('button', { name }).click(); await page.waitForTimeout(200); };
const SCREENS = [
  { name: 'who are you (no team, no character yet)', follows: [], path: '/' },
  { name: 'first screen (no team yet)', follows: [], pz: 'L', path: '/' },
  { name: 'my games, the parent who drives', follows: [KS_TEAM.key], pz: 'L', path: '/' },
  { name: 'my games, the fan', follows: [KS_TEAM.key], pz: 'F', path: '/' },
  { name: 'my games, the player', follows: [KS_TEAM.key], pz: 'P', path: '/' },
  { name: 'my games', follows: [KS_TEAM.key], path: '/' },
  { name: 'alerts and calendar', follows: [KS_TEAM.key], path: '/', then: nav('התראות ויומן') },
  { name: 'help', follows: [KS_TEAM.key], path: '/', then: nav('עזרה') },
  { name: 'team page', follows: [KS_TEAM.key], path: '/team/' + teamId },
];
const MAX = +process.env.MAX_BUTTONS || 60;
const CANDIDATES = '#app button:visible, nav.tabs button:visible';

test.describe.configure({ mode: 'parallel' });

for (const s of SCREENS) {
  test(`every button: ${s.name}`, async ({ page, baseURL }, info) => {
    test.skip(info.project.name !== 'android' && !process.env.ALL_PHONES, 'the full press-everything run is on Android; iPhone runs it at night');
    test.setTimeout(10 * 60_000);
    const origin = new URL(baseURL).origin;
    page.context().on('page', p => p.close().catch(() => {})); // links that open a new tab
    const errors = await guard(page, baseURL);
    await seedPhone(page, { follows: s.follows, pz: s.pz });
    const open = async () => {
      await page.goto(s.path);
      await appReady(page);
      await closeOverlays(page);
      if (s.then) { await s.then(page); await closeOverlays(page); }
    };
    await open();
    const problems = [];

    // links
    for (const a of await page.locator('#app a[href]').all()) {
      const href = await a.getAttribute('href'), label = (await a.innerText().catch(() => '')).trim().slice(0, 40);
      const p = linkProblem(href, origin);
      if (p) problems.push(`link "${label}": ${p}`);
      else if (href.startsWith('/') || href.startsWith(origin)) {
        const r = await page.request.get(new URL(href, origin).href);
        if (r.status() >= 400) problems.push(`link "${label}" (${href}): page answers ${r.status()}`);
      }
    }

    // buttons, each on a fresh screen
    const n = Math.min(await page.locator(CANDIDATES).count(), MAX);
    for (let i = 0; i < n; i++) {
      await open();
      const b = page.locator(CANDIDATES).nth(i);
      if (!(await b.count())) continue; // the screen changed (for example a one-time notice went away)
      const label = ((await b.getAttribute('aria-label')) || (await b.innerText().catch(() => '')) || '').trim().replace(/\s+/g, ' ').slice(0, 40) || `#${i}`;
      const before = errors.length;
      try { await b.click({ timeout: 5000 }); }
      catch (e) { problems.push(`button "${label}": can't be pressed (${String(e.message).split('\n')[0]})`); continue; }
      await page.waitForTimeout(400);
      const u = new URL(page.url());
      if (u.origin !== origin) { const p = linkProblem(page.url(), origin); if (p) problems.push(`button "${label}" leads to ${p}`); continue; }
      if (errors.length > before) problems.push(`button "${label}": error in the page: ${errors.slice(before).join(' | ')}`);
      if (!(await notBlank(page))) problems.push(`button "${label}": the screen went blank`);
      if (await page.locator('[role=dialog]:visible, .scrim:visible').count()) {
        const what = await describeDialog(page);
        if (!(await closeOverlays(page))) problems.push(`button "${label}": the window it opens can't be closed: ${what}`);
      }
    }
    info.annotations.push({ type: 'checked', description: `${n} buttons` });
    expect(problems, problems.join('\n')).toEqual([]);
  });
}
