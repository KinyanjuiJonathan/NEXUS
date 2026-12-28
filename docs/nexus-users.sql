-- NEXUS: counting how many PCs use the app.
-- Paste all of this into Supabase > SQL Editor and press Run.
-- Safe to run again: the counts are kept, and you get a NEW manager code (the old one stops working).

-- The data lives in a schema the public API cannot reach.
create schema if not exists nexus_private;
revoke all on schema nexus_private from public, anon, authenticated;

create table if not exists nexus_private.installs (
  install    uuid primary key,          -- a random number, made on the PC; says nothing about who it is
  first_seen date not null,
  last_seen  date not null,
  version    text not null,
  windows    text not null
);
create table if not exists nexus_private.days (
  install uuid not null references nexus_private.installs on delete cascade,
  day     date not null,
  primary key (day, install)
);
create table if not exists nexus_private.manager (
  one       boolean primary key default true check (one),
  code_hash text not null               -- only a fingerprint of the manager code is kept
);
alter table nexus_private.installs enable row level security;
alter table nexus_private.days     enable row level security;
alter table nexus_private.manager  enable row level security;

-- What every copy of NEXUS may do: say "I was used today". It gets nothing back.
create or replace function public.nexus_ping(p_install uuid, p_version text, p_windows text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'utc')::date;
begin
  if p_install is null
     or p_version is null or p_version !~ '^[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,4}$'
     or p_windows is null or p_windows !~ '^[A-Za-z0-9 ._-]{1,40}$' then
    raise exception 'not a NEXUS message';
  end if;
  -- A limit on new PCs per day, so nobody can fill the database with made-up ones.
  if not exists (select 1 from nexus_private.installs where install = p_install)
     and (select count(*) from nexus_private.installs where first_seen = today) >= 500 then
    return;
  end if;
  insert into nexus_private.installs as i (install, first_seen, last_seen, version, windows)
    values (p_install, today, today, p_version, p_windows)
    on conflict (install) do update set last_seen = today, version = excluded.version, windows = excluded.windows;
  insert into nexus_private.days (install, day) values (p_install, today) on conflict do nothing;
end $$;

-- What only the manager may do: read the totals, with the manager code. Never single PCs.
create or replace function public.nexus_stats(p_code text)
returns json language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'utc')::date;
begin
  if p_code is null or not exists (
    select 1 from nexus_private.manager
    where code_hash = encode(sha256(convert_to(p_code, 'UTF8')), 'hex')
  ) then
    raise exception 'wrong manager code';
  end if;
  return json_build_object(
    'installs', (select count(*) from nexus_private.installs),
    'today',    (select count(*) from nexus_private.installs where last_seen = today),
    'week',     (select count(*) from nexus_private.installs where last_seen > today - 7),
    'month',    (select count(*) from nexus_private.installs where last_seen > today - 30),
    'versions', (select coalesce(json_agg(v order by v.pcs desc, v.version desc), '[]'::json) from
                  (select version, count(*) as pcs from nexus_private.installs where last_seen > today - 30 group by version) v),
    'windows',  (select coalesce(json_agg(w order by w.pcs desc), '[]'::json) from
                  (select windows, count(*) as pcs from nexus_private.installs where last_seen > today - 30 group by windows) w),
    'daily',    (select coalesce(json_agg(d order by d.day), '[]'::json) from
                  (select day, count(*) as pcs from nexus_private.days where day > today - 90 group by day) d),
    'new_weekly', (select coalesce(json_agg(n order by n.week), '[]'::json) from
                  (select date_trunc('week', first_seen)::date as week, count(*) as pcs from nexus_private.installs where first_seen > today - 180 group by 1) n)
  );
end $$;

revoke all on function public.nexus_ping(uuid, text, text) from public, anon, authenticated;
revoke all on function public.nexus_stats(text)            from public, anon, authenticated;
grant execute on function public.nexus_ping(uuid, text, text) to anon;
grant execute on function public.nexus_stats(text)            to anon;

-- Your manager code. It is shown once, below: save it somewhere safe.
with new_code as materialized (
  select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') as code
), saved as (
  insert into nexus_private.manager (one, code_hash)
  select true, encode(sha256(convert_to(code, 'UTF8')), 'hex') from new_code
  on conflict (one) do update set code_hash = excluded.code_hash
  returning one
)
select code as "Manager code (save it, do not share it)" from new_code, saved;
