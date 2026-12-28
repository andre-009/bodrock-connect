import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { chromium, webkit, devices } from '@playwright/test';

const origin = process.env.TEST_ORIGIN || 'http://localhost:3000';
const output = process.env.TEST_OUTPUT || 'test-results';
const engine = process.env.TEST_WEBKIT ? webkit : chromium;
const browser = await engine.launch(process.env.CHROMIUM_BIN && engine === chromium
  ? { executablePath: process.env.CHROMIUM_BIN, args: ['--no-sandbox'] } : {});
await mkdir(output, { recursive: true });

async function artifact(page, name, action) {
  const pending = page.waitForEvent('download');
  await action();
  const result = await pending;
  assert.equal(result.suggestedFilename(), name);
  await result.saveAs(output + '/' + name);
}

try {
  const layouts = engine === webkit ? ['iPhone 12 Mini', 'iPhone 13'] : ['Desktop Chrome', 'iPhone 12 Mini', 'iPhone 13', 'Pixel 7'];
  for (const layout of layouts) {
    const context = await browser.newContext(devices[layout]);
    await context.addInitScript(() => {
      navigator.share = async args => { window.shared = args; };
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async value => { window.copied = value; } } });
    });
    const page = await context.newPage();
    const exceptions = [];
    page.on('pageerror', error => exceptions.push(error.message));
    await page.goto(origin);
    await page.getByRole('heading', { level: 1 }).waitFor();
    await page.getByRole('link', { name: 'Save Contact' }).waitFor();
    for (const [name, href] of [
      ['Email', 'mailto:hello@bodrockwebdesign.com'],
      ['WhatsApp', 'https://wa.me/2348102594413'],
      ['LinkedIn', 'https://www.linkedin.com/in/andrew-ayeni-93600644a/'],
    ]) assert.equal(await page.getByRole('link', { name, exact: true }).getAttribute('href'), href);
    const finished = page.getByRole('region', { name: 'Featured work' });
    for (const [name, href] of [
      ['Melanin Circle', 'https://melanincircle.com/'],
      ['HitBay Apparels', 'https://hitbayapparels.com/'],
      ['Inuka Africa', 'https://inuka-africa.org/'],
      ['inukausa.org', 'https://inukausa.org/'],
    ]) assert.equal(await finished.getByRole('link', { name, exact: true }).getAttribute('href'), href);
    assert.equal(await finished.getByRole('link', { name: 'Celebweave' }).count(), 0);
    const future = page.getByRole('region', { name: 'Project in view' });
    assert.equal(await future.getByRole('link', { name: 'Celebweave' }).getAttribute('href'), 'https://celebweave.com/');
    await page.locator('.hero').evaluate(el => el.getAnimations().forEach(animation => animation.finish()));
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert(await page.locator('.logo img').evaluate(img => img.complete && img.naturalWidth > 0));
    const portrait = page.getByRole('img', { name: 'Andrew Ayeni', exact: true });
    await portrait.evaluate(img => img.decode());
    assert(await portrait.evaluate(img => img.naturalWidth > 0));
    await page.getByRole('button', { name: 'Share profile' }).click();
    assert.equal(await page.evaluate(() => window.shared.url), 'https://bodrock-connect.vercel.app/');
    await page.getByRole('button', { name: 'Copy link' }).click();
    assert.equal(await page.evaluate(() => window.copied), 'https://bodrock-connect.vercel.app/');
    await page.getByRole('button', { name: 'Switch to dark mode' }).click();
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
    await page.reload();
    await page.getByRole('button', { name: 'Switch to light mode' }).waitFor();
    await page.screenshot({ path: output + '/' + engine.name() + '-' + layout.replaceAll(' ', '-').toLowerCase() + '-dark.png', fullPage: true });
    await page.getByRole('button', { name: 'Switch to light mode' }).click();
    if (layout !== 'Pixel 7') {
      await page.screenshot({ path: output + '/' + engine.name() + '-' + layout.replaceAll(' ', '-').toLowerCase() + '.png', fullPage: true });
    }
    if (layout === 'Desktop Chrome') {
      await artifact(page, 'bodrock-contact.vcf', () => page.getByRole('link', { name: 'Save Contact' }).click());
      const vcf = await readFile(output + '/bodrock-contact.vcf', 'utf8');
      assert.match(vcf, /FN:Andrew Ayeni\r\n/);
      assert.match(vcf, /EMAIL;TYPE=INTERNET,WORK:hello@bodrockwebdesign\.com/);
      assert.match(vcf, /TEL;TYPE=WORK,VOICE:\+2347079630039/);
      assert.match(vcf, /item2.URL:https:\/\/wa\.me\/2348102594413/);
    }
    await page.getByRole('link', { name: 'My QR code' }).click();
    await page.getByRole('img', { name: /QR code for/ }).waitFor();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.getByRole('button', { name: 'Full screen', exact: true }).click();
    await page.getByRole('dialog', { name: 'Full-screen QR' }).waitFor();
    await page.getByRole('button', { name: 'Exit full screen' }).click();
    if (layout === 'Desktop Chrome') {
      await artifact(page, 'bodrock-qr.png', () => page.getByRole('button', { name: 'Download PNG' }).click());
      await artifact(page, 'bodrock-qr.svg', () => page.getByRole('button', { name: 'Download SVG' }).click());
      await page.getByRole('button', { name: 'Wallpaper' }).click();
      await artifact(page, 'bodrock-wallpaper.png', () => page.getByRole('button', { name: 'Download PNG' }).click());
      await artifact(page, 'bodrock-wallpaper.svg', () => page.getByRole('button', { name: 'Download SVG' }).click());
      await page.screenshot({ path: output + '/event-wallpaper.png', fullPage: true });
    }
    await page.getByRole('button', { name: 'Offline vCard' }).click();
    await page.getByRole('img', { name: /offline vCard/ }).waitFor();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (layout === 'Desktop Chrome') {
      await artifact(page, 'bodrock-offline-vcard.png', () => page.getByRole('button', { name: 'Download PNG' }).click());
      await artifact(page, 'bodrock-offline-vcard.svg', () => page.getByRole('button', { name: 'Download SVG' }).click());
    }
    assert.deepEqual(exceptions, []);
    console.log(engine.name() + ' · ' + layout + ' · profile, theme, share/copy and QR passed');
    await context.close();
  }

  if (engine === chromium && !process.env.TEST_LAYOUT_ONLY) {
    const page = await browser.newPage();
    await page.goto(origin);
    await page.getByText('Use synthetic details and an email ending in .test.').waitFor();
    const form = page.locator('.connect-form');
    const fixture = 'Rendered Fixture ' + Date.now();
    await form.getByLabel('Name', { exact: true }).fill(fixture);
    await form.getByLabel('Company').fill('=1+1');
    await form.getByLabel('Email', { exact: true }).fill('fixture@example.test');
    await form.getByLabel('Area of interest').selectOption('AI Automation');
    await form.getByRole('button', { name: 'Send connection' }).click();
    assert.equal(await form.locator('input[name="agree"]').evaluate(input => input.validity.valueMissing), true);
    await form.getByRole('checkbox').check();
    await form.getByRole('button', { name: 'Send connection' }).click();
    await form.getByRole('status').getByText('Thanks for connecting. Your details were received.').waitFor();

    await page.goto(origin + '/admin');
    await page.getByRole('heading', { name: 'Admin sign-in' }).waitFor();
    assert.equal((await page.request.get(origin + '/api/connect?action=leads')).status(), 401);
    await page.getByLabel('Email').fill('demo@example.test');
    await page.getByLabel('Password').fill('Bodrock-Demo-Only');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.getByRole('heading', { name: 'Connections' }).waitFor();
    await page.getByLabel('Search connections').fill(fixture);
    const row = page.getByRole('row').filter({ hasText: fixture });
    await row.waitFor();
    const changed = page.waitForResponse(response => response.url().includes('action=status'));
    await row.getByLabel('Follow-up status').selectOption('followed-up');
    assert((await changed).ok());
    await page.getByLabel('Follow-up status filter').selectOption('followed-up');
    await row.waitFor();
    await artifact(page, 'bodrock-connections.csv', () => page.getByRole('button', { name: 'Export CSV' }).click());
    assert.match(await readFile(output + '/bodrock-connections.csv', 'utf8'), /"'=1\+1"/);
    await page.screenshot({ path: output + '/admin-connections.png', fullPage: true });
    await page.reload();
    await page.getByText(fixture).waitFor();
    await page.getByRole('button', { name: 'Profile settings' }).click();
    const headline = page.getByLabel('Headline');
    const original = await headline.inputValue();
    await headline.fill('Rendered test headline');
    await page.getByRole('button', { name: 'Save settings' }).click();
    await page.getByText('Profile settings saved.').waitFor();
    const publicProfile = await (await page.request.get(origin + '/api/connect?action=profile')).json();
    assert.equal(publicProfile.profile.headline, 'Rendered test headline');
    assert.equal(publicProfile.url, 'https://bodrock-connect.vercel.app/');
    await headline.fill(original);
    const saved = page.waitForResponse(response => response.url().includes('action=settings') && response.request().method() === 'PUT');
    await page.getByRole('button', { name: 'Save settings' }).click();
    assert((await saved).ok());
    await page.getByRole('button', { name: 'Connections', exact: true }).click();
    page.once('dialog', dialog => dialog.accept());
    await page.getByRole('button', { name: 'Delete ' + fixture }).click();
    await page.getByText(fixture).waitFor({ state: 'hidden' });
    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.getByRole('heading', { name: 'Admin sign-in' }).waitFor();
    assert.equal((await page.request.get(origin + '/api/connect?action=leads')).status(), 401);
    console.log('Rendered submission, validation, admin login, search, follow-up, CSV, profile edit, deletion and sign-out passed');
  }
} finally { await browser.close(); }
