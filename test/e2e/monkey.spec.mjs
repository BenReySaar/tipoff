// The monkey tester: random taps, typing and back-presses for a while, on the local test copy only.
// It fails on any error in the page or a blank screen, and prints the steps so the run can be repeated (MONKEY_SEED).
import { test, expect } from '@playwright/test';
import { guard, seedPhone, appReady, notBlank } from './helpers.mjs';
import { ksTeam } from './fixture.mjs';

const KS_TEAM = ksTeam(3);

const SECONDS = +process.env.MONKEY_SECONDS || 45;
const SEED = +process.env.MONKEY_SEED || Date.now() % 1e6;
const WORDS = ['מכבי', 'הפועל', 'טבעון', 'ילדים א', 'קט סל', '', '0', '250', '999', 'abc', '<b>x</b>', '🏀', '  ', '-5', '12:30'];

test('monkey', async ({ page, baseURL }, info) => {
  test.skip(info.project.name !== 'android', 'one phone is enough for random taps');
  test.setTimeout((SECONDS + 120) * 1000);
  let s = SEED; const rnd = n => { s = (s * 1103515245 + 12345) % 2147483648; return s % n; };
  const origin = new URL(baseURL).origin;
  page.context().on('page', p => p.close().catch(() => {}));
  const errors = await guard(page, baseURL);
  await seedPhone(page, { follows: rnd(3) ? [KS_TEAM.key] : [] });
  await page.goto('/');
  await appReady(page);
  const steps = [], end = Date.now() + SECONDS * 1000;
  while (Date.now() < end) {
    const r = rnd(100);
    try {
      if (r < 70) {
        const els = page.locator('button:visible, a[href^="/"]:visible, [data-v]:visible, summary:visible');
        const n = await els.count(); if (!n) continue;
        const i = rnd(n), el = els.nth(i);
        steps.push(`tap "${((await el.innerText().catch(() => '')) || (await el.getAttribute('aria-label')) || '').trim().slice(0, 30)}"`);
        await el.click({ timeout: 2000 });
      } else if (r < 85) {
        const ins = page.locator('input:visible:not([type=file]):not([type=checkbox]):not([type=radio]), textarea:visible');
        const n = await ins.count(); if (!n) continue;
        const w = WORDS[rnd(WORDS.length)];
        steps.push(`type "${w}"`);
        await ins.nth(rnd(n)).fill(w, { timeout: 2000 });
        if (rnd(2)) await page.keyboard.press('Enter');
      } else if (r < 93) { steps.push('Escape'); await page.keyboard.press('Escape'); }
      else if (r < 97) { steps.push('back'); await page.goBack({ timeout: 5000 }).catch(() => {}); }
      else { steps.push('reload'); await page.reload(); await appReady(page); }
    } catch (e) { steps.push('  (could not: ' + String(e.message).split('\n')[0].slice(0, 80) + ')'); }
    await page.waitForTimeout(120);
    if (new URL(page.url()).origin !== origin) { steps.push('left the site: ' + page.url()); await page.goto('/'); }
    const blank = !(await notBlank(page));
    if (errors.length || blank) {
      throw new Error(`${errors.length ? 'error in the page: ' + errors.join(' | ') : 'the screen went blank'}\nseed ${SEED}, last steps:\n${steps.slice(-25).join('\n')}`);
    }
  }
  info.annotations.push({ type: 'monkey', description: `seed ${SEED}, ${steps.length} steps` });
  expect(errors).toEqual([]);
});
