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

// Waits until the local test server answers (up to a minute).
async function serverUp(origin) {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(origin + '/api/count')).ok) return; } catch (e) {} await new Promise(r => setTimeout(r, 1000)); }
}

// Collects errors thrown in the page; blocks every other site (Meta Pixel, fonts, Waze…), so nothing leaves the test.
export async function guard(page, baseURL, { readOnly = false } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e && e.message || e)));
  const origin = new URL(baseURL).origin;
  if (!readOnly) await serverUp(origin); // the local test server may be starting again (test/e2e/serve.sh)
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
// pz: the character chosen in "מי אתם?" ('L', 'F', 'P'; none = the screen as before). asked: the one-time "מי אתם?" window was already answered.
export async function seedPhone(page, { follows = [], device = crypto.randomUUID(), pz = null, asked = true } = {}) {
  await page.addInitScript(([follows, device, pz, asked]) => {
    // runs in every page the browser opens, including blocked or error pages where storage is closed: only on the app itself
    try { if (!/^https?:$/.test(location.protocol) || sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1'); } catch (e) { return; }
    const set = (k, v) => localStorage.setItem(k, JSON.stringify(v));
    set('tipoff.device', device);
    if (follows.length) { set('tipoff.touched', true); set('tipoff.follows', follows); }
    set('tipoff.kspop', true); set('tipoff.new2', true);
    if (asked) set('tipoff.pzAsked', 1);
    if (pz) set('tipoff.pz', pz);
    set('tipoff.onb', { welcomed: true, promoPrac: true, installedSeen: true, visits: 3, nudged: true });
  }, [follows, device, pz, asked]);
  return device;
}

// Closes whatever sheet or pop-up is open, the ways a parent would: Escape, a tap on the dark backdrop, or its close button.
const CLOSE = /^(✕|×|סגירה|הבנתי|לא עכשיו|אחר כך|ביטול|חזרה|סיום|תודה)$/;
export async function closeOverlays(page) {
  for (let i = 0; i < 5; i++) {
    const open = page.locator('[role=dialog]:visible, .scrim:visible');
    if (!(await open.count())) return true;
    if (i === 0 || i === 3) await page.keyboard.press('Escape');
    else if (i === 1) await page.locator('.scrim:visible').first().click({ position: { x: 5, y: 5 }, force: true, timeout: 1000 }).catch(() => {});
    else await page.locator('[role=dialog]:visible').first().getByRole('button', { name: CLOSE }).first().click({ timeout: 1000 }).catch(() => {});
    await page.waitForTimeout(200);
  }
  return !(await page.locator('[role=dialog]:visible, .scrim:visible').count());
}

// What an open window says, for the report: its label and its buttons.
export async function describeDialog(page) {
  const d = page.locator('[role=dialog]:visible').first();
  if (!(await d.count())) return 'a dark backdrop with no window';
  const label = await d.getAttribute('aria-label');
  const buttons = (await d.locator('button, a').allInnerTexts()).map(t => t.trim()).filter(Boolean).slice(0, 8);
  return `"${label || ''}" (buttons: ${buttons.join(' / ')})`;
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
