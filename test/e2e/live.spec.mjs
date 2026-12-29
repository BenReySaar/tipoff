// A read-only check of the live site, every half hour (LIVE_URL=https://tipoff.tipoff-il.workers.dev).
// It never writes: every request that isn't a plain read of the site is answered here and never reaches the server (no saving of
// teams, no events, no error reports, no calendar reads, no Meta Pixel), so it is not counted as a parent and sends nothing.
import { test, expect } from '@playwright/test';
import { guard, closeOverlays, appReady, linkProblem } from './helpers.mjs';

const FRESH_MIN = 95; // the schedule is checked against the association every 30 minutes

test('live: schedule is fresh', async ({ request }) => {
  const r = await request.get('/api/data');
  expect(r.status()).toBe(200);
  const checked = +r.headers()['x-checked'];
  const age = (Date.now() - checked) / 60000;
  expect(age, `last check against the association was ${Math.round(age)} minutes ago`).toBeLessThan(FRESH_MIN);
  const data = await r.json();
  expect(data.g.length, 'games in the schedule').toBeGreaterThan(1000);
  for (const p of ['/privacy.html', '/terms.html', '/accessibility.html', '/sw.js', '/manifest.webmanifest', '/api/count', '/api/popular'])
    expect((await request.get(p)).status(), p).toBe(200);
});

test('live: find a team and open its page', async ({ page, baseURL }, info) => {
  test.skip(info.project.name !== 'android' && !process.env.ALL_PHONES, 'every half hour on Android; both phones at night');
  const errors = await guard(page, baseURL, { readOnly: true });
  await page.goto('/');
  await appReady(page);
  await closeOverlays(page);
  const skip = page.getByRole('button', { name: 'דלגו' }); // the "מי אתם?" characters come first (from 29.12)
  if (await skip.isVisible().catch(() => false)) { await skip.click(); await page.waitForLoadState('networkidle'); }
  await page.locator('#q').fill('מכבי');
  const result = page.locator('#app').getByText('מכבי').nth(1);
  await expect(result).toBeVisible();
  await result.click();
  await expect(page).toHaveURL(/\/team\/\d+|[?&]t=/);
  await expect(page.locator('#app')).toContainText('מכבי');
  const origin = new URL(baseURL).origin;
  const bad = [];
  for (const a of await page.locator('#app a[href]').all()) { const p = linkProblem(await a.getAttribute('href'), origin); if (p) bad.push(p); }
  expect(bad, bad.join('\n')).toEqual([]);
  expect(errors).toEqual([]);
});
