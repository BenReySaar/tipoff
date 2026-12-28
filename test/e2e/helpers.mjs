// Shared steps for the browser tests.
import { expect } from '@playwright/test';

// Where links may lead. Anything else is a broken or wrong link.
export const OK_HOSTS = ['waze.com', 'www.google.com', 'google.com', 'calendar.google.com', 'wa.me', 'api.whatsapp.com', 'ibasketball.co.il', 'www.ibasketball.co.il',
  'instagram.com', 'www.instagram.com', 'facebook.com', 'www.facebook.com', 'tiktok.com', 'www.tiktok.com', 'maps.apple.com', 'mail.google.com', 'outlook.live.com'];
export function linkProblem(href, origin) {
  if (!href || href === '#') return 'empty link';
  if (/^(mailto|tel|sms|webcal|intent|whatsapp):/.test(href)) return null;
  let u; try { u = new URL(href, origin); } catch (e) { return 'not a valid address: ' + href; }
  if (u.origin === origin) return null;
  if (u.protocol !== 'https:') return 'not https: ' + href;
  if (!OK_HOSTS.includes(u.hostname)) return 'unexpected site: ' + u.hostname;
  return null;
}

// Collects errors thrown in the page; blocks every other site (Meta Pixel, fonts, Waze…), so nothing leaves the test.
export async function guard(page, baseURL, { readOnly = false } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e && e.message || e)));
  const origin = new URL(baseURL).origin;
  await page.route('**/*', route => {
    const req = route.request(), u = new URL(req.url());
    if (u.origin !== origin) return route.abort();
    // on the live site: read only. No saving, no events, no errors report, no calendar reads (they are counted).
    if (readOnly && (req.method() !== 'GET' || u.pathname.startsWith('/cal/'))) return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  return errors;
}

// A phone that already follows these teams (and has seen the one-time notices).
export async function seedPhone(page, { follows = [], device = crypto.randomUUID() } = {}) {
  await page.addInitScript(([follows, device]) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    const set = (k, v) => localStorage.setItem(k, JSON.stringify(v));
    set('tipoff.device', device);
    if (follows.length) { set('tipoff.touched', true); set('tipoff.follows', follows); }
    set('tipoff.kspop', true); set('tipoff.new2', true);
    set('tipoff.onb', { welcomed: true, promoPrac: true, installedSeen: true, visits: 3, nudged: true });
  }, [follows, device]);
  return device;
}

// Closes whatever sheet or pop-up is open (Escape, then the dark backdrop).
export async function closeOverlays(page) {
  for (let i = 0; i < 4; i++) {
    const dialog = page.locator('[role=dialog]:visible, .scrim:visible').first();
    if (!(await dialog.count())) return;
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    const scrim = page.locator('.scrim:visible').first();
    if (await scrim.count()) await scrim.click({ position: { x: 5, y: 5 }, force: true }).catch(() => {});
    await page.waitForTimeout(150);
  }
}

export async function appReady(page) {
  await expect(page.locator('#app')).not.toContainText('טוענים את לוח המשחקים', { timeout: 20_000 });
  await expect(page.locator('#app')).not.toBeEmpty();
}

// The screen has real content (not blank, not an error page).
export async function notBlank(page) {
  const text = (await page.locator('body').innerText().catch(() => '')).trim();
  return text.length > 20;
}
