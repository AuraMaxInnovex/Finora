/**
 * Runs supabase/migrations/0001_init.sql on a real Postgres engine (PGlite, Postgres compiled to WebAssembly)
 * with a minimal stand-in for Supabase's auth schema, then checks row-level security and constraints
 * exactly as the browser's "authenticated" role would meet them.
 */
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';

const A = '11111111-1111-1111-1111-111111111111';
const B = '22222222-2222-2222-2222-222222222222';
let db: PGlite;

async function as(user: string | null, sql: string, params: unknown[] = []) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${user ?? ''}', false); set role ${user ? 'authenticated' : 'anon'};`);
  try { return await db.query(sql, params); } finally { await db.exec('reset role;'); }
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon nologin; create role authenticated nologin;
    create schema auth; grant usage on schema auth to anon, authenticated; grant usage on schema public to anon, authenticated;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant execute on function auth.uid() to anon, authenticated;
    insert into auth.users values ('${A}'), ('${B}');
  `);
  await db.exec(readFileSync('supabase/migrations/0001_init.sql', 'utf8'));
  // running it twice must be safe (idempotent migration)
  await db.exec(readFileSync('supabase/migrations/0001_init.sql', 'utf8'));
});

const tx = (id: string, extra = '') =>
  `insert into public.transactions (id, type, title, amount, category, date, status${extra ? ',' + extra.split('=')[0] : ''}) values ('${id}', 'expense', 'Food', 100.50, 'Food', '2026-12-06', 'paid'${extra ? ",'" + extra.split('=')[1] + "'" : ''})`;

describe('row-level security', () => {
  it('user A can write and read their own rows; user_id defaults to auth.uid()', async () => {
    await as(A, tx('a1'));
    const r = await as(A, 'select id, user_id, amount from public.transactions');
    expect(r.rows).toEqual([{ id: 'a1', user_id: A, amount: '100.50' }]);
  });
  it('user B cannot see, change or delete user A rows', async () => {
    expect((await as(B, 'select * from public.transactions')).rows).toHaveLength(0);
    await as(B, `update public.transactions set amount = 1 where id = 'a1'`);
    await as(B, `delete from public.transactions where id = 'a1'`);
    const r = await as(A, `select amount from public.transactions where id = 'a1'`);
    expect(r.rows).toEqual([{ amount: '100.50' }]);
  });
  it('user B cannot insert rows that claim to belong to user A', async () => {
    await expect(as(B, `insert into public.transactions (user_id, id, type, title, amount, category, date, status) values ('${A}', 'x', 'expense', 't', 1, 'Food', '2026-12-06', 'paid')`))
      .rejects.toThrow(/row-level security/);
  });
  it('the same id can exist for two different users', async () => {
    await as(B, tx('a1'));
    expect((await as(B, 'select count(*)::int as n from public.transactions')).rows).toEqual([{ n: 1 }]);
  });
  it('signed-out (anon) visitors get nothing', async () => {
    await expect(as(null, 'select * from public.transactions')).rejects.toThrow(/permission denied/);
    await expect(as(null, 'select * from public.user_settings')).rejects.toThrow(/permission denied/);
  });
  it('settings: one row per user, private', async () => {
    await as(A, `insert into public.user_settings (data) values ('{"opening": 37000}') on conflict (user_id) do update set data = excluded.data`);
    await as(A, `insert into public.user_settings (data) values ('{"opening": 36000}') on conflict (user_id) do update set data = excluded.data`);
    expect((await as(A, 'select data from public.user_settings')).rows).toEqual([{ data: { opening: 36000 } }]);
    expect((await as(B, 'select data from public.user_settings')).rows).toHaveLength(0);
  });
  it('all four data tables have RLS enabled', async () => {
    const r = await db.query<{ relname: string; relrowsecurity: boolean }>(`select relname, relrowsecurity from pg_class where relname in ('user_settings','transactions','recurring','goals','notes') order by relname`);
    expect(r.rows.every((x) => x.relrowsecurity)).toBe(true);
    expect(r.rows).toHaveLength(5);
  });
});

describe('constraints mirror the app validation', () => {
  const bad = (sql: string) => expect(as(A, sql)).rejects.toThrow(/violates check constraint|invalid input|out of range/);
  it('rejects negative or zero expense amounts', async () => {
    await bad(`insert into public.transactions (id, type, title, amount, category, date, status) values ('n1', 'expense', 't', -5, 'Food', '2026-12-06', 'paid')`);
    await bad(`insert into public.transactions (id, type, title, amount, category, date, status) values ('n2', 'expense', 't', 0, 'Food', '2026-12-06', 'paid')`);
  });
  it('allows zero-cost activities', async () => {
    await as(A, `insert into public.transactions (id, type, title, amount, category, date, status) values ('act', 'activity', 'Walk', 0, 'Health', '2026-12-06', 'planned')`);
  });
  it('rejects a status that does not fit the type', async () => {
    await bad(`insert into public.transactions (id, type, title, amount, category, date, status) values ('n3', 'income', 't', 5, 'Salary', '2026-12-06', 'paid')`);
  });
  it('rejects impossible dates and bad times', async () => {
    await bad(`insert into public.transactions (id, type, title, amount, category, date, status) values ('n4', 'expense', 't', 5, 'Food', '2026-02-31', 'paid')`);
    await bad(`insert into public.transactions (id, type, title, amount, category, date, status, time) values ('n5', 'expense', 't', 5, 'Food', '2026-12-06', 'paid', '25:00')`);
  });
  it('allows only one confirmed entry per recurring occurrence', async () => {
    await as(A, `insert into public.transactions (id, type, title, amount, category, date, status, rec_id, occ) values ('r1', 'expense', 'Rent', 5000, 'Rent', '2027-01-05', 'paid', 'rent', '2027-01-05')`);
    await expect(as(A, `insert into public.transactions (id, type, title, amount, category, date, status, rec_id, occ) values ('r2', 'expense', 'Rent', 5000, 'Rent', '2027-01-05', 'paid', 'rent', '2027-01-05')`))
      .rejects.toThrow(/duplicate key/);
  });
  it('recurring, goals and notes constraints', async () => {
    await as(A, `insert into public.recurring (id, type, title, amount, category, freq, start_date, skips) values ('rec1', 'expense', 'Rent', 5000, 'Rent', 'monthly', '2027-01-05', '{2027-02-05}')`);
    await bad(`insert into public.recurring (id, type, title, amount, category, freq, start_date, end_date) values ('rec2', 'expense', 'Rent', 5000, 'Rent', 'monthly', '2027-01-05', '2026-01-01')`);
    await bad(`insert into public.goals (id, name, target, saved) values ('g1', 'Phone', 0, 0)`);
    await bad(`insert into public.goals (id, name, target, saved, color) values ('g2', 'Phone', 100, 0, 'red')`);
    await bad(`insert into public.notes (id, date, text, tag) values ('n1', '2026-12-06', '', 'plan')`);
    await as(A, `insert into public.notes (id, date, text, tag, remind) values ('n2', '2026-12-06', 'Buy milk', 'buy', '2026-12-06T09:30')`);
  });
  it('numeric amounts keep exact paise (no floating-point drift)', async () => {
    await as(A, `insert into public.transactions (id, type, title, amount, category, date, status) values ('p1', 'expense', 't', 0.1, 'Food', '2026-12-06', 'paid'), ('p2', 'expense', 't', 0.2, 'Food', '2026-12-06', 'paid')`);
    const r = await as(A, `select sum(amount)::text as s from public.transactions where id in ('p1','p2')`);
    expect(r.rows).toEqual([{ s: '0.30' }]);
  });
});
