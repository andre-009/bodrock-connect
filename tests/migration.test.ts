import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

test('Postgres migration protects lead records and atomically enforces rate buckets', async t => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
  await db.exec(await readFile('supabase/migrations/202612260001_bodrock.sql', 'utf8'));
  for (const role of ['anon', 'authenticated']) {
    await db.exec('set role ' + role);
    await assert.rejects(() => db.query('select * from public.bdc_leads'), /permission denied/);
    await assert.rejects(() => db.query("select public.bdc_take('test', now(), 5)"), /permission denied/);
    await db.exec('reset role');
  }
  await db.exec('set role service_role');
  await db.exec("insert into public.bdc_leads (name, email, company, phone, interest, consent) values ('Fixture', 'a@example.test', '', '', 'Other', 'Test consent wording')");
  assert.equal((await db.query<{status: string}>('select status from public.bdc_leads')).rows[0].status, 'new');
  const attempt = () => db.query<{ allowed: boolean }>("select public.bdc_take('test', now() + interval '10 min', 3) as allowed");
  const results = await Promise.all(Array.from({ length: 5 }, attempt));
  assert.equal(results.filter(result => result.rows[0].allowed).length, 3);
});
