-- Sadhana Diaries: initial schema.
-- Safe to run more than once (idempotent). Run in the Supabase SQL editor, or `supabase db push`.
--
-- Sign-in is handled by Logto. Supabase trusts Logto's tokens (Authentication > Third-Party Auth >
-- Custom OIDC), so a person is identified by the token's `sub` claim, a text id such as "a1b2c3d4e5f6".
-- There is no link to Supabase's own auth.users table.
--
-- Model: one user owns profile, sadhanas (each with practices), per-day logs,
-- free-form entries and per-sitting times. Every table is protected by row level
-- security: a signed-in user can only ever see and change rows where user_id = their id.
-- The app reads and writes through two functions (sync_pull, sync_apply) so that
-- each save is one transaction and reads are not cut off by the API row limit.

-- ---------------------------------------------------------------- helpers
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- The signed-in person's id: the `sub` claim of the token Supabase accepted.
-- (auth.uid() cannot be used: it requires a UUID, and Logto ids are not UUIDs.)
create or replace function public.current_user_id() returns text
language sql stable set search_path = public, pg_temp as $$
  select nullif(auth.jwt() ->> 'sub', '')
$$;
revoke all on function public.current_user_id() from public, anon;
grant execute on function public.current_user_id() to authenticated;

-- ---------------------------------------------------------------- tables
create table if not exists public.profiles (
  user_id          text primary key check (char_length(user_id) between 1 and 128),
  name             text not null default '' check (char_length(name) <= 200),
  age              integer check (age is null or age between 1 and 120),
  tradition        text not null default '' check (char_length(tradition) <= 300),
  location         text not null default '' check (char_length(location) <= 200),
  system           text not null default '' check (char_length(system) <= 40),
  mala_size        integer check (mala_size is null or mala_size between 1 and 100000),
  display          text not null default '' check (char_length(display) <= 40),
  bg_path          text check (bg_path is null or char_length(bg_path) <= 300),
  bg_transparency  integer check (bg_transparency is null or bg_transparency between 0 and 100),
  since            date,
  extra            jsonb not null default '{}'::jsonb check (octet_length(extra::text) <= 20000),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create table if not exists public.sadhanas (
  user_id      text not null check (char_length(user_id) between 1 and 128),
  id            text not null check (char_length(id) between 1 and 64),
  name          text not null default '' check (char_length(name) <= 500),
  kind          text not null default 'daily' check (char_length(kind) <= 40),
  note          text not null default '' check (char_length(note) <= 20000),
  purpose       text check (purpose is null or char_length(purpose) <= 2000),
  grp           text check (grp is null or char_length(grp) <= 300),
  start_date    date not null,
  end_date      date,
  quiet         boolean not null default false,
  tithis        smallint[] check (tithis is null or array_length(tithis, 1) <= 30),
  total_target  bigint check (total_target is null or total_target >= 0),
  completed_on  date,
  auto_done     boolean not null default false,
  closing       text check (closing is null or char_length(closing) <= 20000),
  extra         jsonb not null default '{}'::jsonb check (octet_length(extra::text) <= 20000),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (user_id, id),
  check (end_date is null or end_date >= start_date)
);

create table if not exists public.practices (
  user_id      text not null check (char_length(user_id) between 1 and 128),
  id          text not null check (char_length(id) between 1 and 64),
  sadhana_id  text not null,
  position    integer not null default 0,
  name        text not null default '' check (char_length(name) <= 500),
  target      bigint not null default 0 check (target >= 0),
  unit        text not null default 'count' check (char_length(unit) <= 20),
  sitting     text not null default '' check (char_length(sitting) <= 40),
  time        text not null default '' check (char_length(time) <= 8),
  extra       jsonb not null default '{}'::jsonb check (octet_length(extra::text) <= 20000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (user_id, id),
  foreign key (user_id, sadhana_id) references public.sadhanas (user_id, id) on delete cascade
);
create index if not exists practices_sadhana_idx on public.practices (user_id, sadhana_id);

create table if not exists public.logs (
  user_id      text not null check (char_length(user_id) between 1 and 128),
  log_date     date not null,
  practice_id  text not null,
  status       text not null default 'done' check (char_length(status) <= 20),
  count        bigint not null default 0 check (count >= 0),
  time         text not null default '' check (char_length(time) <= 8),
  extra        jsonb not null default '{}'::jsonb check (octet_length(extra::text) <= 20000),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  primary key (user_id, log_date, practice_id),
  foreign key (user_id, practice_id) references public.practices (user_id, id) on delete cascade
);
create index if not exists logs_user_date_idx on public.logs (user_id, log_date);

create table if not exists public.entries (
  user_id      text not null check (char_length(user_id) between 1 and 128),
  id          text not null check (char_length(id) between 1 and 64),
  entry_date  date not null,
  mantra      text not null default '' check (char_length(mantra) <= 500),
  count       bigint check (count is null or count >= 0),
  note        text not null default '' check (char_length(note) <= 20000),
  extra       jsonb not null default '{}'::jsonb check (octet_length(extra::text) <= 20000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists entries_user_date_idx on public.entries (user_id, entry_date);

create table if not exists public.sitting_times (
  user_id      text not null check (char_length(user_id) between 1 and 128),
  log_date   date not null,
  sitting    text not null check (char_length(sitting) between 1 and 40),
  time       text not null default '' check (char_length(time) <= 8),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, log_date, sitting)
);

do $$
declare t text;
begin
  foreach t in array array['profiles','sadhanas','practices','logs','entries','sitting_times'] loop
    execute format('drop trigger if exists set_updated_at on public.%I', t);
    execute format('create trigger set_updated_at before update on public.%I
                    for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- row level security
do $$
declare t text;
begin
  foreach t in array array['profiles','sadhanas','practices','logs','entries','sitting_times'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, public', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all to authenticated
                    using (user_id = (select public.current_user_id()))
                    with check (user_id = (select public.current_user_id()))', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- sync_pull: everything in one value
create or replace function public.sync_pull() returns jsonb
language plpgsql stable security invoker set search_path = public, pg_temp as $$
declare uid text := public.current_user_id();
begin
  if uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  return jsonb_build_object(
    'profile',   (select to_jsonb(p) - 'user_id' - 'created_at' - 'updated_at'
                    from public.profiles p where p.user_id = uid),
    'sadhanas',  coalesce((select jsonb_agg(to_jsonb(s) - 'user_id' - 'created_at' - 'updated_at' order by s.id)
                             from public.sadhanas s where s.user_id = uid), '[]'::jsonb),
    'practices', coalesce((select jsonb_agg(to_jsonb(r) - 'user_id' - 'created_at' - 'updated_at'
                                            order by r.sadhana_id, r.position)
                             from public.practices r where r.user_id = uid), '[]'::jsonb),
    'logs',      coalesce((select jsonb_agg(to_jsonb(l) - 'user_id' - 'created_at' - 'updated_at'
                                            order by l.log_date, l.practice_id)
                             from public.logs l where l.user_id = uid), '[]'::jsonb),
    'entries',   coalesce((select jsonb_agg(to_jsonb(e) - 'user_id' - 'created_at' - 'updated_at' order by e.id)
                             from public.entries e where e.user_id = uid), '[]'::jsonb),
    'times',     coalesce((select jsonb_agg(to_jsonb(t) - 'user_id' - 'created_at' - 'updated_at'
                                            order by t.log_date, t.sitting)
                             from public.sitting_times t where t.user_id = uid), '[]'::jsonb)
  );
end $$;

-- ---------------------------------------------------------------- sync_apply: one transaction per save
-- payload: { profile?, up: {sadhanas,practices,logs,entries,times}, del: {...keys} }
create or replace function public.sync_apply(p jsonb) returns void
language plpgsql security invoker set search_path = public, pg_temp as $$
declare uid text := public.current_user_id();
begin
  if uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if jsonb_typeof(p) is distinct from 'object' then
    raise exception 'payload must be an object' using errcode = '22023';
  end if;

  -- deletions (children first; foreign keys also cascade)
  delete from public.logs l
    using jsonb_to_recordset(coalesce(p #> '{del,logs}', '[]'::jsonb)) as x(log_date date, practice_id text)
   where l.user_id = uid and l.log_date = x.log_date and l.practice_id = x.practice_id;
  delete from public.sitting_times t
    using jsonb_to_recordset(coalesce(p #> '{del,times}', '[]'::jsonb)) as x(log_date date, sitting text)
   where t.user_id = uid and t.log_date = x.log_date and t.sitting = x.sitting;
  delete from public.entries e
    using jsonb_to_recordset(coalesce(p #> '{del,entries}', '[]'::jsonb)) as x(id text)
   where e.user_id = uid and e.id = x.id;
  delete from public.practices r
    using jsonb_to_recordset(coalesce(p #> '{del,practices}', '[]'::jsonb)) as x(id text)
   where r.user_id = uid and r.id = x.id;
  delete from public.sadhanas s
    using jsonb_to_recordset(coalesce(p #> '{del,sadhanas}', '[]'::jsonb)) as x(id text)
   where s.user_id = uid and s.id = x.id;

  -- profile
  if jsonb_typeof(p -> 'profile') = 'object' then
    insert into public.profiles as pr
      (user_id, name, age, tradition, location, system, mala_size, display, bg_path, bg_transparency, since, extra)
    select uid, coalesce(x.name, ''), x.age, coalesce(x.tradition, ''), coalesce(x.location, ''),
           coalesce(x.system, ''), x.mala_size, coalesce(x.display, ''), x.bg_path, x.bg_transparency,
           x.since, coalesce(x.extra, '{}'::jsonb)
      from jsonb_to_record(p -> 'profile') as x(name text, age int, tradition text, location text, system text,
             mala_size int, display text, bg_path text, bg_transparency int, since date, extra jsonb)
    on conflict (user_id) do update set
      name = excluded.name, age = excluded.age, tradition = excluded.tradition, location = excluded.location,
      system = excluded.system, mala_size = excluded.mala_size, display = excluded.display,
      bg_path = excluded.bg_path, bg_transparency = excluded.bg_transparency, since = excluded.since,
      extra = excluded.extra;
  end if;

  -- parents before children
  insert into public.sadhanas as s
    (user_id, id, name, kind, note, purpose, grp, start_date, end_date, quiet, tithis, total_target,
     completed_on, auto_done, closing, extra)
  select uid, x.id, coalesce(x.name, ''), coalesce(x.kind, 'daily'), coalesce(x.note, ''), x.purpose, x.grp,
         x.start_date, x.end_date, coalesce(x.quiet, false), x.tithis, x.total_target, x.completed_on,
         coalesce(x.auto_done, false), x.closing, coalesce(x.extra, '{}'::jsonb)
    from jsonb_to_recordset(coalesce(p #> '{up,sadhanas}', '[]'::jsonb)) as x(id text, name text, kind text,
           note text, purpose text, grp text, start_date date, end_date date, quiet boolean, tithis smallint[],
           total_target bigint, completed_on date, auto_done boolean, closing text, extra jsonb)
  on conflict (user_id, id) do update set
    name = excluded.name, kind = excluded.kind, note = excluded.note, purpose = excluded.purpose,
    grp = excluded.grp, start_date = excluded.start_date, end_date = excluded.end_date,
    quiet = excluded.quiet, tithis = excluded.tithis, total_target = excluded.total_target,
    completed_on = excluded.completed_on, auto_done = excluded.auto_done, closing = excluded.closing,
    extra = excluded.extra;

  insert into public.practices as r (user_id, id, sadhana_id, position, name, target, unit, sitting, time, extra)
  select uid, x.id, x.sadhana_id, coalesce(x.position, 0), coalesce(x.name, ''), coalesce(x.target, 0),
         coalesce(x.unit, 'count'), coalesce(x.sitting, ''), coalesce(x.time, ''), coalesce(x.extra, '{}'::jsonb)
    from jsonb_to_recordset(coalesce(p #> '{up,practices}', '[]'::jsonb)) as x(id text, sadhana_id text,
           position int, name text, target bigint, unit text, sitting text, time text, extra jsonb)
  on conflict (user_id, id) do update set
    sadhana_id = excluded.sadhana_id, position = excluded.position, name = excluded.name,
    target = excluded.target, unit = excluded.unit, sitting = excluded.sitting, time = excluded.time,
    extra = excluded.extra;

  insert into public.logs as l (user_id, log_date, practice_id, status, count, time, extra)
  select uid, x.log_date, x.practice_id, coalesce(x.status, 'done'), coalesce(x.count, 0),
         coalesce(x.time, ''), coalesce(x.extra, '{}'::jsonb)
    from jsonb_to_recordset(coalesce(p #> '{up,logs}', '[]'::jsonb)) as x(log_date date, practice_id text,
           status text, count bigint, time text, extra jsonb)
  on conflict (user_id, log_date, practice_id) do update set
    status = excluded.status, count = excluded.count, time = excluded.time, extra = excluded.extra;

  insert into public.entries as e (user_id, id, entry_date, mantra, count, note, extra)
  select uid, x.id, x.entry_date, coalesce(x.mantra, ''), x.count, coalesce(x.note, ''),
         coalesce(x.extra, '{}'::jsonb)
    from jsonb_to_recordset(coalesce(p #> '{up,entries}', '[]'::jsonb)) as x(id text, entry_date date,
           mantra text, count bigint, note text, extra jsonb)
  on conflict (user_id, id) do update set
    entry_date = excluded.entry_date, mantra = excluded.mantra, count = excluded.count,
    note = excluded.note, extra = excluded.extra;

  insert into public.sitting_times as t (user_id, log_date, sitting, time)
  select uid, x.log_date, x.sitting, coalesce(x.time, '')
    from jsonb_to_recordset(coalesce(p #> '{up,times}', '[]'::jsonb)) as x(log_date date, sitting text, time text)
  on conflict (user_id, log_date, sitting) do update set time = excluded.time;
end $$;

-- ---------------------------------------------------------------- delete my data
-- Removes every row that belongs to the caller. The app removes the stored artwork first (SQL cannot
-- delete the file itself) and then asks the small server function to delete the Logto login.
create or replace function public.delete_my_account() returns void
language plpgsql security invoker set search_path = public, pg_temp as $$
declare uid text := public.current_user_id();
begin
  if uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  delete from public.sadhanas      where user_id = uid;   -- cascades to practices and logs
  delete from public.entries       where user_id = uid;
  delete from public.sitting_times where user_id = uid;
  delete from public.profiles      where user_id = uid;
end $$;

revoke all on function public.sync_pull()          from public, anon;
revoke all on function public.sync_apply(jsonb)    from public, anon;
revoke all on function public.delete_my_account()  from public, anon;
grant execute on function public.sync_pull()         to authenticated;
grant execute on function public.sync_apply(jsonb)   to authenticated;
grant execute on function public.delete_my_account() to authenticated;

-- ---------------------------------------------------------------- background artwork storage
-- Private bucket; each user may only touch files under a folder named after their user id.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('backgrounds', 'backgrounds', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit,
                               allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "backgrounds: read own"   on storage.objects;
drop policy if exists "backgrounds: insert own" on storage.objects;
drop policy if exists "backgrounds: update own" on storage.objects;
drop policy if exists "backgrounds: delete own" on storage.objects;
create policy "backgrounds: read own"   on storage.objects for select to authenticated
  using (bucket_id = 'backgrounds' and (storage.foldername(name))[1] = (select public.current_user_id()));
create policy "backgrounds: insert own" on storage.objects for insert to authenticated
  with check (bucket_id = 'backgrounds' and (storage.foldername(name))[1] = (select public.current_user_id()));
create policy "backgrounds: update own" on storage.objects for update to authenticated
  using (bucket_id = 'backgrounds' and (storage.foldername(name))[1] = (select public.current_user_id()))
  with check (bucket_id = 'backgrounds' and (storage.foldername(name))[1] = (select public.current_user_id()));
create policy "backgrounds: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'backgrounds' and (storage.foldername(name))[1] = (select public.current_user_id()));
