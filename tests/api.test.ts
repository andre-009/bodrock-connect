import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createHandler, csvCell } from '../server/handler';
import { initialProfile, type Lead, type Profile } from '../src/model';
import { vcard } from '../src/vcard';

const site = 'https://bodrock-connect.vercel.app/';

test('the Vercel API entry point loads in native Node without the Vite or tsx loader', () => {
  execFileSync(process.execPath, ['--input-type=module', '-e', `
    const { default: handler } = await import('./api/connect.ts');
    if (typeof handler !== 'function') throw new Error('Missing API handler');
  `], { env: { NODE_ENV: 'production', VERCEL: '1' } });
});

test('vCard includes approved defaults, structured names and byte-folded UTF-8', () => {
  const card = vcard({ ...initialProfile, company: 'É'.repeat(60), role: 'Development; Design, Inc.', phone: '', whatsapp: '' });
  assert.match(card, /N:Ayeni;Andrew;;;\r\nFN:Andrew Ayeni\r\n/);
  assert.match(card, /EMAIL;TYPE=INTERNET,WORK:hello@bodrockwebdesign\.com/);
  assert.match(card, /TITLE:Development\\; Design\\, Inc\./);
  assert(!card.includes('TEL;'));
  assert(!card.includes('wa.me'));
  assert(card.split('\r\n').every(line => Buffer.byteLength(line) <= 75));
  assert(!card.includes('�'));
  const publicCard = vcard(initialProfile);
  assert.match(publicCard, /UID:bodrockwebdesign\.com-bodrock-contact\r\n/);
  assert.match(publicCard, /TEL;TYPE=WORK,VOICE:\+2347079630039\r\n/);
  assert.match(publicCard, /item1.TEL;TYPE=CELL:\+2348102594413\r\nitem1.X-ABLabel:WhatsApp\r\n/);
  assert.match(publicCard, /item2.URL:https:\/\/wa\.me\/2348102594413\r\nitem2.X-ABLabel:WhatsApp\r\n/);
  assert.match(publicCard, /URL:https:\/\/bodrockwebdesign\.com\/\r\n/);
  assert.equal(csvCell('  =2+2'), '"\'  =2+2"');
});

test('demo API enforces access, validates forms and persists state across restart', async t => {
  const directory = await mkdtemp(join(process.env.TEST_TMP || tmpdir(), 'bdc-'));
  const state = join(directory, 'state.json');
  const servers: ReturnType<typeof createServer>[] = [];
  t.after(async () => {
    await Promise.all(servers.map(server => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()))));
    await rm(directory, { recursive: true, force: true });
  });

  async function start(demo = true) {
    const server = createServer(createHandler({ PUBLIC_PROFILE_URL: site, DEMO_RATE_SECRET: 'demo-only-restart-test' }, demo ? state : undefined));
    servers.push(server);
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    assert(address && typeof address === 'object');
    const origin = 'http://127.0.0.1:' + address.port;
    return (action: string, options: { method?: string; body?: unknown; cookie?: string; origin?: string } = {}) => {
      return fetch(origin + '/api/connect?action=' + action, {
        method: options.method || 'GET',
        headers: { Origin: options.origin || origin, ...(options.body ? { 'Content-Type': 'application/json' } : {}),
          ...(options.cookie ? { Cookie: options.cookie } : {}) },
        body: options.body ? JSON.stringify(options.body) : undefined,
      });
    };
  }

  const call = await start();
  assert.equal((await call('leads')).status, 401);
  assert.equal((await call('csv')).status, 401);
  assert.equal((await call('admin', { cookie: 'bodrock-admin=invalid' })).status, 401);
  const publicData = await (await call('profile')).json();
  assert.equal(publicData.url, site);
  assert.equal(publicData.demo, true);
  assert(!('settings' in publicData));
  const card = await call('vcard');
  assert.match(card.headers.get('Content-Disposition') || '', /attachment;.*\.vcf/);

  const fields = { name: 'Taylor Fixture', company: '=2+2', email: 'taylor@example.test', phone: '',
    interest: 'AI Automation', agree: true, consentText: initialProfile.consent, reference: '' };
  assert.equal((await call('submit', { method: 'POST', origin: 'https://different.example', body: fields })).status, 403);
  for (const body of [{ ...fields, agree: false }, { ...fields, email: 'invalid' }, { ...fields, email: 'real@example.com' }])
    assert.equal((await call('submit', { method: 'POST', body })).status, 400);
  assert.equal((await call('submit', { method: 'POST', body: { ...fields, reference: 'bot' } })).status, 201);
  assert.equal((await call('submit', { method: 'POST', body: fields })).status, 201);
  assert.equal((await call('submit', { method: 'POST', body: fields })).status, 429);

  async function login(request: typeof call) {
    const response = await request('login', { method: 'POST', body: { email: 'demo@example.test', password: 'Bodrock-Demo-Only' } });
    assert.equal(response.status, 200);
    const header = response.headers.get('set-cookie')!;
    assert.match(header, /HttpOnly; SameSite=Strict/);
    return header.split(';')[0];
  }
  assert.equal((await call('login', { method: 'POST', body: { email: 'demo@example.test', password: 'wrong' } })).status, 401);
  const cookie = await login(call);
  const { leads } = await (await call('leads&q=Taylor', { cookie })).json() as { leads: Lead[] };
  assert.equal(leads.length, 1);
  assert.equal(leads[0].consent, initialProfile.consent);
  assert.equal((await call('status', { cookie, method: 'PATCH', body: { id: leads[0].id, status: 'followed-up' } })).status, 200);
  assert.match(await (await call('csv&status=followed-up&q=Taylor', { cookie })).text(), /"'=2\+2"/);
  const profile: Profile = { ...publicData.profile, headline: 'Edited staging headline' };
  assert.equal((await call('settings', { cookie, method: 'PUT', body: { profile: { ...profile, website: 'javascript:alert(1)' }, settings: { notify: false, inbox: '' } } })).status, 400);
  assert.equal((await call('settings', { cookie, method: 'PUT', body: { profile, settings: { notify: false, inbox: '' } } })).status, 200);

  const restarted = await start();
  assert.equal((await restarted('leads', { cookie })).status, 401);
  const currentCookie = await login(restarted);
  const updated = await (await restarted('profile')).json();
  assert.equal(updated.url, site);
  assert.equal(updated.profile.headline, profile.headline);
  assert.equal((await (await restarted('leads&status=followed-up&q=Taylor', { cookie: currentCookie })).json()).leads.length, 1);
  assert.equal((await restarted('delete&id=' + leads[0].id, { cookie: currentCookie, method: 'DELETE' })).status, 200);
  assert.equal((await (await restarted('leads&q=Taylor', { cookie: currentCookie })).json()).leads.length, 0);
  await restarted('logout', { cookie: currentCookie, method: 'POST' });
  assert.equal((await restarted('leads', { cookie: currentCookie })).status, 401);

  const unconfigured = await start(false);
  const unconfiguredData = await (await unconfigured('profile')).json();
  assert.equal(unconfiguredData.demo, false);
  assert.equal(unconfiguredData.profile.formEnabled, false);
  assert.equal((await unconfigured('submit', { method: 'POST', body: fields })).status, 503);
});

test('production handler rejects other authenticated Supabase users', async t => {
  const adminId = '3e72726e-72ba-4f49-82ad-47a4a61bdfb4';
  const otherId = 'c9e5c17a-0554-45bc-9c50-5ce1a98305b7';
  const backend = createServer(async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/rest/v1/rpc/bdc_take') return res.end('true');
    if (req.url === '/auth/v1/token?grant_type=password') {
      let raw = '';
      for await (const chunk of req) raw += chunk;
      const { email } = JSON.parse(raw);
      const allowed = email === 'andrew@example.test';
      return res.end(JSON.stringify({ user: { id: allowed ? adminId : otherId },
        access_token: allowed ? 'approved-token' : 'other-token', expires_in: 3600 }));
    }
    if (req.url === '/auth/v1/user') {
      const allowed = req.headers.authorization === 'Bearer approved-token';
      return res.end(JSON.stringify({ id: allowed ? adminId : otherId }));
    }
    return res.end('[]');
  });
  const start = async (server: ReturnType<typeof createServer>) => {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
    const address = server.address();
    assert(address && typeof address === 'object');
    return 'http://127.0.0.1:' + address.port;
  };
  const backendUrl = await start(backend);
  const appUrl = await start(createServer(createHandler({ NODE_ENV: 'production', SUPABASE_URL: backendUrl,
    SUPABASE_SERVICE_ROLE_KEY: 'fake-test-key', ADMIN_USER_ID: adminId, RATE_LIMIT_SECRET: 'fake-test-rate-secret-at-least-32' })));
  const request = (action: string, headers: HeadersInit = {}, body?: object) =>
    fetch(appUrl + '/api/connect?action=' + action, {
      method: body ? 'POST' : 'GET', headers: { Origin: appUrl.replace('http:', 'https:'), 'Content-Type': 'application/json', ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
  assert.equal((await request('login', {}, { email: 'other@example.test', password: 'fixture-password' })).status, 401);
  assert.equal((await request('admin', { Cookie: '__Host-bodrock-admin=other-token' })).status, 401);
  const signedIn = await request('login', {}, { email: 'andrew@example.test', password: 'fixture-password' });
  assert.equal(signedIn.status, 200);
  const header = signedIn.headers.get('set-cookie')!;
  assert.match(header, /^__Host-bodrock-admin=approved-token; Path=\/; HttpOnly; SameSite=Strict; Max-Age=3600; Secure$/);
  assert.equal((await request('admin', { Cookie: header.split(';')[0] })).status, 200);
});
