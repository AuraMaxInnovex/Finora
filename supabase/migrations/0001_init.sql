-- FINORA database schema for Supabase (Postgres 15+).
-- Run once: Supabase dashboard → SQL Editor → paste this file → Run.
-- (or with the Supabase CLI: supabase db push)
--
-- Every table is protected by row-level security: a signed-in user can only
-- read and change rows whose user_id is their own auth.uid(). The anon key in
-- the browser cannot read anything without a signed-in session.

-- ---------------------------------------------------------------- settings
create table if not exists public.user_settings (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data       jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 262144),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------ transactions
create table if not exists public.transactions (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id          text not null check (char_length(id) between 1 and 64),
  type        text not null check (type in ('expense', 'income', 'activity')),
  title       text not null default '' check (char_length(title) <= 120),
  amount      numeric(14, 2) not null check (amount >= 0 and amount <= 100000000000),
  category    text not null check (char_length(category) between 1 and 60),
  date        date not null,
  time        text check (time is null or time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  notes       text check (notes is null or char_length(notes) <= 1000),
  status      text not null,
  method      text check (method is null or char_length(method) <= 40),
  recv_date   date,
  remind      text check (remind is null or remind ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T([01][0-9]|2[0-3]):[0-5][0-9]$'),
  remind_done boolean not null default false,
  rec_id      text check (rec_id is null or char_length(rec_id) <= 64),
  occ         date,
  demo        boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (user_id, id),
  constraint transactions_status_fits_type check (
       (type = 'expense'  and status in ('paid', 'completed', 'planned', 'pending'))
    or (type = 'income'   and status in ('received', 'expected'))
    or (type = 'activity' and status in ('planned', 'completed'))
  ),
  constraint transactions_amount_positive check (type = 'activity' or amount > 0)
);
create index if not exists transactions_user_date_idx on public.transactions (user_id, date);
-- One confirmed entry per recurring occurrence: paying the same bill twice is impossible.
create unique index if not exists transactions_one_per_occurrence on public.transactions (user_id, rec_id, occ) where rec_id is not null and occ is not null;

-- --------------------------------------------------------------- recurring
create table if not exists public.recurring (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id         text not null check (char_length(id) between 1 and 64),
  type       text not null check (type in ('expense', 'income')),
  title      text not null check (char_length(title) between 1 and 120),
  amount     numeric(14, 2) not null check (amount > 0 and amount <= 100000000000),
  category   text not null check (char_length(category) between 1 and 60),
  method     text check (method is null or char_length(method) <= 40),
  freq       text not null check (freq in ('daily', 'weekly', 'monthly', 'custom')),
  every      integer not null default 1 check (every between 1 and 3660),
  start_date date not null,
  end_date   date check (end_date is null or end_date >= start_date),
  active     boolean not null default true,
  skips      date[] not null default '{}',
  notes      text check (notes is null or char_length(notes) <= 1000),
  demo       boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- ------------------------------------------------------------------- goals
create table if not exists public.goals (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id          text not null check (char_length(id) between 1 and 64),
  name        text not null check (char_length(name) between 1 and 60),
  target      numeric(14, 2) not null check (target > 0 and target <= 100000000000),
  saved       numeric(14, 2) not null default 0 check (saved >= 0 and saved <= 100000000000),
  target_date date,
  icon        text not null default 'piggy' check (char_length(icon) <= 30),
  color       text not null default '#7c5cff' check (color ~ '^#[0-9a-fA-F]{6}$'),
  hist        jsonb not null default '[]'::jsonb check (jsonb_typeof(hist) = 'array'),
  demo        boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (user_id, id)
);

-- ------------------------------------------------------------------- notes
create table if not exists public.notes (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id          text not null check (char_length(id) between 1 and 64),
  date        date not null,
  text        text not null check (char_length(text) between 1 and 1000),
  tag         text not null default 'plan' check (tag in ('plan', 'travel', 'buy', 'reminder', 'personal', 'money')),
  time        text check (time is null or time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  remind      text check (remind is null or remind ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T([01][0-9]|2[0-3]):[0-5][0-9]$'),
  remind_done boolean not null default false,
  done        boolean not null default false,
  demo        boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists notes_user_date_idx on public.notes (user_id, date);

-- -------------------------------------------------- row-level security
alter table public.user_settings enable row level security;
alter table public.transactions  enable row level security;
alter table public.recurring     enable row level security;
alter table public.goals         enable row level security;
alter table public.notes         enable row level security;

do $$
declare t text;
begin
  foreach t in array array['user_settings', 'transactions', 'recurring', 'goals', 'notes'] loop
    execute format('drop policy if exists "own rows: select" on public.%I', t);
    execute format('drop policy if exists "own rows: insert" on public.%I', t);
    execute format('drop policy if exists "own rows: update" on public.%I', t);
    execute format('drop policy if exists "own rows: delete" on public.%I', t);
    execute format('create policy "own rows: select" on public.%I for select to authenticated using (user_id = (select auth.uid()))', t);
    execute format('create policy "own rows: insert" on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', t);
    execute format('create policy "own rows: update" on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('create policy "own rows: delete" on public.%I for delete to authenticated using (user_id = (select auth.uid()))', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
