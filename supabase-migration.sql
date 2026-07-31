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

alter table public.reports enable row level security;

drop policy if exists "Allow public reads" on public.reports;
drop policy if exists "Allow public inserts" on public.reports;
drop policy if exists "Allow public updates" on public.reports;

create policy "Allow public reads"
  on public.reports
  for select
  using (true);

create policy "Allow public inserts"
  on public.reports
  for insert
  with check (
    status = 'OPEN'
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

create index if not exists report_confirmations_device_created_idx
  on public.report_confirmations (device_token, created_at);

alter table public.report_confirmations enable row level security;

create or replace function public.confirm_report(
  p_report_id uuid,
  p_device_token text
)
returns setof public.reports
language plpgsql
security definer
set search_path = public
as $$
declare
  confirmation_total integer;
begin
  if p_device_token !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
    raise exception using errcode = '22023', message = 'INVALID_DEVICE_TOKEN';
  end if;

  perform pg_advisory_xact_lock(
    hashtext(p_device_token || (now() at time zone 'utc')::date::text)
  );

  insert into public.report_confirmations (report_id, device_token)
  values (p_report_id, p_device_token);

  select count(*)
    into confirmation_total
    from public.report_confirmations
   where device_token = p_device_token
     and (created_at at time zone 'utc')::date =
       (now() at time zone 'utc')::date;

  if confirmation_total > 50 then
    raise exception using errcode = 'P0001', message = 'DAILY_LIMIT';
  end if;

  return query
    update public.reports
       set confirmation_count = confirmation_count + 1,
           updated_at = now()
     where id = p_report_id
     returning *;

  if not found then
    raise exception using errcode = 'P0002', message = 'REPORT_NOT_FOUND';
  end if;
end;
$$;

revoke all on function public.confirm_report(uuid, text) from public;
grant execute on function public.confirm_report(uuid, text) to anon, authenticated;

create or replace function public.unconfirm_report(
  p_report_id uuid,
  p_device_token text
)
returns setof public.reports
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_device_token !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
    raise exception using errcode = '22023', message = 'INVALID_DEVICE_TOKEN';
  end if;

  perform pg_advisory_xact_lock(
    hashtext(p_device_token || p_report_id::text)
  );

  delete from public.report_confirmations
   where report_id = p_report_id
     and device_token = p_device_token;

  if not found then
    raise exception using errcode = 'P0003', message = 'NOT_CONFIRMED';
  end if;

  return query
    update public.reports
       set confirmation_count = greatest(0, confirmation_count - 1),
           updated_at = now()
     where id = p_report_id
     returning *;

  if not found then
    raise exception using errcode = 'P0002', message = 'REPORT_NOT_FOUND';
  end if;
end;
$$;

revoke all on function public.unconfirm_report(uuid, text) from public;
grant execute on function public.unconfirm_report(uuid, text) to anon, authenticated;

create or replace function public.delete_own_report(
  p_report_id uuid,
  p_device_token text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_device_token !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
    raise exception using errcode = '22023', message = 'INVALID_DEVICE_TOKEN';
  end if;

  perform pg_advisory_xact_lock(hashtext(p_report_id::text));

  delete from public.reports
   where id = p_report_id
     and device_id = p_device_token;

  if found then
    return true;
  end if;

  if exists (select 1 from public.reports where id = p_report_id) then
    raise exception using errcode = '42501', message = 'REPORT_NOT_OWNED';
  end if;

  raise exception using errcode = 'P0002', message = 'REPORT_NOT_FOUND';
end;
$$;

revoke all on function public.delete_own_report(uuid, text) from public;
grant execute on function public.delete_own_report(uuid, text) to anon, authenticated;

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
revoke update, delete on public.reports from anon, authenticated;
