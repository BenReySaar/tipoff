// The main things a parent does, on a phone-sized Android Chrome and iPhone Safari, against the local test copy.
import { test, expect } from '@playwright/test';
import { guard, seedPhone, closeOverlays, appReady, linkProblem } from './helpers.mjs';
import { ksTeam } from './fixture.mjs';

let KS_TEAM, teamId;
test.beforeEach(({}, info) => { KS_TEAM = ksTeam(info.project.name === 'iphone' ? 1 : 0); teamId = KS_TEAM.id; });
const tabs = page => page.getByRole('navigation', { name: 'ניווט ראשי' });

test('first visit: find the team, follow it, see the next game', async ({ page, baseURL }) => {
  const errors = await guard(page, baseURL);
  await page.goto('/');
  await appReady(page);
  await closeOverlays(page);
  const q = page.locator('#q');
  await expect(q).toBeVisible();
  await q.fill(KS_TEAM.name);
  const hit = page.locator('#app').getByText(KS_TEAM.name, { exact: false }).first();
  await expect(hit).toBeVisible();
  await hit.click();
  const follow = page.getByRole('button', { name: /עקבו|לעקוב/ }).first();
  await expect(follow).toBeVisible();
  await follow.click();
  await closeOverlays(page);
  await tabs(page).getByRole('button', { name: 'המשחקים שלי' }).click();
  await closeOverlays(page);
  await expect(page.getByRole('region', { name: 'המשחק הבא' })).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('tipoff.follows') || '[]'));
  expect(saved).toContain(KS_TEAM.key);
  expect(errors).toEqual([]);
});

test('next game card: navigation, calendar and sharing lead to the right places', async ({ page, baseURL }) => {
  const errors = await guard(page, baseURL);
  const device = await seedPhone(page, { follows: [KS_TEAM.key] });
  await page.goto('/');
  await appReady(page);
  await closeOverlays(page);
  const card = page.getByRole('region', { name: 'המשחק הבא' });
  await expect(card).toBeVisible();
  const href = async name => decodeURIComponent(await card.getByRole('link', { name }).first().getAttribute('href'));
  expect(await href('ניווט ב-Waze')).toMatch(/^https:\/\/waze\.com\/ul\?/);
  expect(await href('גוגל מפות')).toMatch(/^https:\/\/www\.google\.com\/maps\//);
  const cal = await href('ליומן');
  expect(cal).toContain(`/cal/${device}.ics`);
  const share = await href('שיתוף');
  expect(share).toMatch(/^https:\/\/wa\.me\/\?text=/);
  expect(share).toContain('?t=' + teamId);
  for (const a of await card.locator('a[href]').all()) expect(linkProblem(await a.getAttribute('href'), new URL(baseURL).origin)).toBeNull();
  // the calendar the button points to answers, with this team's games
  const ics = await page.request.get(`/cal/${device}.ics`);
  expect(ics.status()).toBe(200);
  expect(await ics.text()).toContain(KS_TEAM.name);
  expect(errors).toEqual([]);
});

test('report a קט-סל score', async ({ page, baseURL }) => {
  const errors = await guard(page, baseURL);
  await seedPhone(page, { follows: [KS_TEAM.key] });
  await page.goto('/');
  await appReady(page);
  // opening the app after an unreported game may ask for the score by itself; otherwise the button opens it
  let form = page.locator('form[data-repform]');
  if (!(await form.isVisible().catch(() => false))) {
    await closeOverlays(page);
    await page.getByRole('button', { name: /איך נגמר/ }).first().click();
  }
  await expect(form).toBeVisible();
  await form.locator('#rp-h').fill('20');
  await form.locator('#rp-a').fill('20');
  await form.getByRole('button', { name: 'שליחה' }).click();
  await expect(page.getByRole('alert')).toContainText('אין תיקו'); // a tie is caught before sending
  await form.locator('#rp-a').fill('14');
  await form.getByRole('button', { name: 'שליחה' }).click();
  await expect(form).toBeHidden();
  await expect(page.locator('body')).toContainText('תודה');
  expect(errors).toEqual([]);
});

test('team page and the opponent schedule', async ({ page, baseURL }) => {
  const errors = await guard(page, baseURL);
  await seedPhone(page, { follows: [KS_TEAM.key] });
  await page.goto('/team/' + teamId);
  await appReady(page);
  await closeOverlays(page);
  await expect(page.locator('#app')).toContainText(KS_TEAM.name);
  await page.goto('/');
  await appReady(page);
  await closeOverlays(page);
  await page.getByRole('region', { name: 'המשחק הבא' }).getByRole('button', { name: /הלו״ז של/ }).first().click();
  await expect(page).toHaveURL(/\/team\/\d+/);
  expect(errors).toEqual([]);
});

test('the three tabs open', async ({ page, baseURL }) => {
  const errors = await guard(page, baseURL);
  await seedPhone(page, { follows: [KS_TEAM.key] });
  await page.goto('/');
  await appReady(page);
  for (const tab of ['התראות ויומן', 'עזרה', 'המשחקים שלי']) {
    await closeOverlays(page);
    await page.getByRole('navigation', { name: 'ניווט ראשי' }).getByRole('button', { name: tab }).click();
    await expect(page.locator('#app')).not.toBeEmpty();
    expect((await page.locator('#app').innerText()).trim().length).toBeGreaterThan(20);
  }
  expect(errors).toEqual([]);
});

test('back to the home-screen app hours later, it opens fresh', async ({ page, baseURL }) => {
  const errors = await guard(page, baseURL);
  await seedPhone(page, { follows: [KS_TEAM.key] });
  await page.clock.install({ time: new Date() });
  await page.goto('/');
  await appReady(page);
  const vis = state => page.evaluate(s => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => s }); document.dispatchEvent(new Event('visibilitychange')); }, state);
  await vis('hidden');
  await page.clock.setSystemTime(Date.now() + 3 * 36e5);
  const reloaded = page.waitForEvent('load');
  await vis('visible');
  await reloaded;
  await appReady(page);
  expect(errors).toEqual([]);
});
