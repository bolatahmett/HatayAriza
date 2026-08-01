create extension if not exists pgcrypto;

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  latitude double precision not null,
  longitude double precision not null,
  incident_type text not null check (incident_type in ('Water','Electricity','Sewer','Road','Internet','Other')),
  description text not null,
  photo_url text,
  status text not null default 'OPEN' check (status in ('OPEN','IN_PROGRESS','RESOLVED')),
  confirmation_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  device_id text not null
);

alter table public.reports
  add column if not exists user_id uuid references auth.users(id) on delete set null;
alter table public.reports alter column user_id set default auth.uid();
alter table public.reports alter column device_id drop not null;

alter table public.reports enable row level security;

drop policy if exists "Allow public reads" on public.reports;
drop policy if exists "Allow public inserts" on public.reports;
drop policy if exists "Allow public updates" on public.reports;
drop policy if exists "Authenticated users create own reports" on public.reports;

create policy "Allow public reads"
  on public.reports
  for select
  using (true);

create policy "Authenticated users create own reports"
  on public.reports
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'OPEN'
    and confirmation_count = 0
    and char_length(description) between 10 and 1000
  );

create table if not exists public.report_confirmations (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports(id) on delete cascade,
  device_token text not null
    check (
      device_token ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    ),
  created_at timestamptz not null default now(),
  unique (report_id, device_token)
);

alter table public.report_confirmations
  add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table public.report_confirmations alter column device_token drop not null;

create unique index if not exists report_confirmations_report_user_idx
  on public.report_confirmations (report_id, user_id)
  where user_id is not null;
create index if not exists report_confirmations_user_created_idx
  on public.report_confirmations (user_id, created_at)
  where user_id is not null;

create index if not exists report_confirmations_device_created_idx
  on public.report_confirmations (device_token, created_at);

alter table public.report_confirmations enable row level security;

create schema if not exists private;

create table if not exists private.account_daily_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  usage_date date not null,
  report_count integer not null default 0 check (report_count >= 0),
  confirmation_count integer not null default 0 check (confirmation_count >= 0),
  primary key (user_id, usage_date)
);

alter table private.account_daily_usage enable row level security;

revoke all on schema private from public, anon, authenticated;
revoke all on table private.account_daily_usage from public, anon, authenticated;

insert into private.account_daily_usage (
  user_id,
  usage_date,
  report_count,
  confirmation_count
)
select
  usage.user_id,
  usage.usage_date,
  sum(usage.report_count)::integer,
  sum(usage.confirmation_count)::integer
from (
  select
    r.user_id,
    (r.created_at at time zone 'utc')::date as usage_date,
    count(*)::integer as report_count,
    0 as confirmation_count
  from public.reports r
  where r.user_id is not null
  group by r.user_id, (r.created_at at time zone 'utc')::date

  union all

  select
    c.user_id,
    (c.created_at at time zone 'utc')::date as usage_date,
    0 as report_count,
    count(*)::integer as confirmation_count
  from public.report_confirmations c
  where c.user_id is not null
  group by c.user_id, (c.created_at at time zone 'utc')::date
) as usage
group by usage.user_id, usage.usage_date
on conflict (user_id, usage_date) do nothing;

revoke insert, update, delete on public.reports from anon, authenticated;
grant insert (
  latitude, longitude, incident_type, description, photo_url, status,
  confirmation_count
) on public.reports to authenticated;

revoke all on public.report_confirmations from anon, authenticated;

create or replace function public.prepare_authenticated_report()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  daily_report_total integer;
begin
  if current_user_id is null then
    raise exception using errcode = '42501', message = 'AUTH_REQUIRED';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(
      'report:' || current_user_id::text || (now() at time zone 'utc')::date::text,
      0
    )
  );

  insert into private.account_daily_usage as usage (
    user_id,
    usage_date,
    report_count,
    confirmation_count
  )
  values (
    current_user_id,
    (now() at time zone 'utc')::date,
    1,
    0
  )
  on conflict (user_id, usage_date) do update
    set report_count = usage.report_count + 1
    where usage.report_count < 10
  returning usage.report_count into daily_report_total;

  if not found then
    raise exception using errcode = 'P0001', message = 'DAILY_REPORT_LIMIT';
  end if;

  new.user_id := current_user_id;
  new.device_id := null;
  return new;
end;
$$;

drop trigger if exists prepare_authenticated_report on public.reports;
create trigger prepare_authenticated_report
before insert on public.reports
for each row execute function public.prepare_authenticated_report();

revoke all on function public.prepare_authenticated_report() from public;

drop function if exists public.confirm_report(uuid, text);
drop function if exists public.unconfirm_report(uuid, text);
drop function if exists public.delete_own_report(uuid, text);

create or replace function public.confirm_report(p_report_id uuid)
returns table (
  id uuid,
  latitude double precision,
  longitude double precision,
  incident_type text,
  description text,
  photo_url text,
  status text,
  confirmation_count integer,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  confirmation_total integer;
begin
  if current_user_id is null then
    raise exception using errcode = '42501', message = 'AUTH_REQUIRED';
  end if;

  if not exists (
    select 1 from public.reports r
     where r.id = p_report_id and r.status = 'OPEN'
  ) then
    raise exception using errcode = 'P0002', message = 'REPORT_NOT_FOUND';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(
      current_user_id::text || (now() at time zone 'utc')::date::text,
      0
    )
  );

  insert into public.report_confirmations (report_id, user_id)
  values (p_report_id, current_user_id);

  insert into private.account_daily_usage as usage (
    user_id,
    usage_date,
    report_count,
    confirmation_count
  )
  values (
    current_user_id,
    (now() at time zone 'utc')::date,
    0,
    1
  )
  on conflict (user_id, usage_date) do update
    set confirmation_count = usage.confirmation_count + 1
    where usage.confirmation_count < 50
  returning usage.confirmation_count into confirmation_total;

  if not found then
    raise exception using errcode = 'P0001', message = 'DAILY_LIMIT';
  end if;

  return query
    update public.reports r
       set confirmation_count = r.confirmation_count + 1,
           updated_at = now()
     where r.id = p_report_id
     returning
       r.id, r.latitude, r.longitude, r.incident_type, r.description,
       r.photo_url, r.status, r.confirmation_count, r.created_at, r.updated_at;
end;
$$;

revoke all on function public.confirm_report(uuid) from public;
grant execute on function public.confirm_report(uuid) to authenticated;

create or replace function public.unconfirm_report(p_report_id uuid)
returns table (
  id uuid,
  latitude double precision,
  longitude double precision,
  incident_type text,
  description text,
  photo_url text,
  status text,
  confirmation_count integer,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception using errcode = '42501', message = 'AUTH_REQUIRED';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(current_user_id::text || p_report_id::text, 0)
  );

  delete from public.report_confirmations c
   where c.report_id = p_report_id
     and c.user_id = current_user_id;

  if not found then
    raise exception using errcode = 'P0003', message = 'NOT_CONFIRMED';
  end if;

  return query
    update public.reports r
       set confirmation_count = greatest(0, r.confirmation_count - 1),
           updated_at = now()
     where r.id = p_report_id
     returning
       r.id, r.latitude, r.longitude, r.incident_type, r.description,
       r.photo_url, r.status, r.confirmation_count, r.created_at, r.updated_at;
end;
$$;

revoke all on function public.unconfirm_report(uuid) from public;
grant execute on function public.unconfirm_report(uuid) to authenticated;

create or replace function public.delete_own_report(p_report_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception using errcode = '42501', message = 'AUTH_REQUIRED';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_report_id::text, 0));

  delete from public.reports r
   where r.id = p_report_id
     and r.user_id = current_user_id;

  if found then
    return true;
  end if;

  if exists (select 1 from public.reports r where r.id = p_report_id) then
    raise exception using errcode = '42501', message = 'REPORT_NOT_OWNED';
  end if;

  raise exception using errcode = 'P0002', message = 'REPORT_NOT_FOUND';
end;
$$;

revoke all on function public.delete_own_report(uuid) from public;
grant execute on function public.delete_own_report(uuid) to authenticated;

create or replace function public.get_my_report_state()
returns table (owned_report_ids uuid[], confirmed_report_ids uuid[])
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce(
      (select array_agg(r.id) from public.reports r where r.user_id = auth.uid()),
      '{}'::uuid[]
    ),
    coalesce(
      (select array_agg(c.report_id) from public.report_confirmations c where c.user_id = auth.uid()),
      '{}'::uuid[]
    )
  where auth.uid() is not null;
$$;

revoke all on function public.get_my_report_state() from public;
grant execute on function public.get_my_report_state() to authenticated;

revoke select on public.reports from anon, authenticated;
grant select (
  id,
  latitude,
  longitude,
  incident_type,
  description,
  photo_url,
  status,
  confirmation_count,
  created_at,
  updated_at
) on public.reports to anon, authenticated;

insert into storage.buckets (id, name, public)
values ('reports', 'reports', true)
on conflict (id) do update set public = excluded.public;

drop policy if exists "Authenticated users upload own report photos" on storage.objects;
create policy "Authenticated users upload own report photos"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'reports'
    and owner_id = (select auth.uid()::text)
  );

drop policy if exists "Authenticated users read own report photo metadata" on storage.objects;
create policy "Authenticated users read own report photo metadata"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'reports'
    and owner_id = (select auth.uid()::text)
  );
