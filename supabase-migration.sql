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
alter table public.reports
  add column if not exists photo_path text;
alter table public.reports alter column user_id set default auth.uid();
alter table public.reports alter column device_id drop not null;

create index if not exists reports_user_id_idx
  on public.reports (user_id)
  where user_id is not null;
create unique index if not exists reports_photo_path_idx
  on public.reports (photo_path)
  where photo_path is not null;

alter table public.reports enable row level security;

drop policy if exists "Allow public reads" on public.reports;
drop policy if exists "Allow public inserts" on public.reports;
drop policy if exists "Allow public updates" on public.reports;
drop policy if exists "Authenticated users create own reports" on public.reports;

create policy "Allow public reads"
  on public.reports
  for select
  using (true);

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
  photo_upload_count integer not null default 0 check (photo_upload_count >= 0),
  primary key (user_id, usage_date)
);

alter table private.account_daily_usage
  add column if not exists photo_upload_count integer not null default 0
  check (photo_upload_count >= 0);

create table if not exists private.report_photo_reservations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  object_path text not null unique,
  mime_type text not null check (
    mime_type in ('image/jpeg','image/png','image/webp','image/heic','image/heif')
  ),
  reserved_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  report_id uuid unique references public.reports(id) on delete set null
);

create index if not exists report_photo_reservations_user_expiry_idx
  on private.report_photo_reservations (user_id, expires_at);

alter table private.account_daily_usage enable row level security;
alter table private.report_photo_reservations enable row level security;

revoke all on schema private from public, anon, authenticated;
revoke all on table private.account_daily_usage from public, anon, authenticated;
revoke all on table private.report_photo_reservations from public, anon, authenticated;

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
revoke all on public.report_confirmations from anon, authenticated;

drop trigger if exists prepare_authenticated_report on public.reports;
drop function if exists public.prepare_authenticated_report();

create or replace function public.reserve_report_photo(p_content_type text)
returns table (object_path text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  normalized_content_type text := pg_catalog.lower(pg_catalog.coalesce(p_content_type, ''));
  daily_photo_total integer;
  reserved_object_path text;
  reserved_expires_at timestamptz := pg_catalog.now() + interval '10 minutes';
  file_extension text;
begin
  if current_user_id is null then
    raise exception using errcode = '42501', message = 'AUTH_REQUIRED';
  end if;

  file_extension := case normalized_content_type
    when 'image/jpeg' then '.jpg'
    when 'image/png' then '.png'
    when 'image/webp' then '.webp'
    when 'image/heic' then '.heic'
    when 'image/heif' then '.heif'
    else null
  end;
  if file_extension is null then
    raise exception using errcode = '22023', message = 'INVALID_PHOTO_TYPE';
  end if;

  perform pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      pg_catalog.concat(
        'photo:', current_user_id::text,
        (pg_catalog.now() at time zone 'utc')::date::text
      ),
      0
    )
  );

  insert into private.account_daily_usage as usage (
    user_id,
    usage_date,
    report_count,
    confirmation_count,
    photo_upload_count
  )
  values (
    current_user_id,
    (pg_catalog.now() at time zone 'utc')::date,
    0,
    0,
    1
  )
  on conflict (user_id, usage_date) do update
    set photo_upload_count = usage.photo_upload_count + 1
    where usage.photo_upload_count < 10
  returning usage.photo_upload_count into daily_photo_total;

  if not found then
    raise exception using errcode = 'P0001', message = 'DAILY_PHOTO_LIMIT';
  end if;

  reserved_object_path :=
    'report-' || pg_catalog.gen_random_uuid()::text || file_extension;

  insert into private.report_photo_reservations (
    user_id,
    object_path,
    mime_type,
    expires_at
  ) values (
    current_user_id,
    reserved_object_path,
    normalized_content_type,
    reserved_expires_at
  );

  return query select reserved_object_path, reserved_expires_at;
end;
$$;

revoke all on function public.reserve_report_photo(text) from public;
grant execute on function public.reserve_report_photo(text) to authenticated;

create or replace function public.can_upload_reserved_report_photo(
  p_object_path text,
  p_mime_type text
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from private.report_photo_reservations reservation
    where reservation.user_id = auth.uid()
      and reservation.object_path = p_object_path
      and reservation.mime_type = pg_catalog.lower(pg_catalog.coalesce(p_mime_type, ''))
      and reservation.used_at is null
      and reservation.expires_at > pg_catalog.now()
  );
$$;

revoke all on function public.can_upload_reserved_report_photo(text, text) from public;
grant execute on function public.can_upload_reserved_report_photo(text, text) to authenticated;

drop policy if exists "Authenticated users delete owned report photos" on storage.objects;
drop function if exists public.can_delete_owned_report_photo(text);
create function public.can_delete_owned_report_photo(
  p_object_path text
)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  associated_report_id uuid;
begin
  select reservation.report_id
    into associated_report_id
    from private.report_photo_reservations reservation
   where reservation.user_id = auth.uid()
     and reservation.object_path = p_object_path
   for update;

  if not found then
    return false;
  end if;

  return associated_report_id is null;
end;
$$;

revoke all on function public.can_delete_owned_report_photo(text) from public;
grant execute on function public.can_delete_owned_report_photo(text) to authenticated;

create or replace function public.create_report(
  p_latitude double precision,
  p_longitude double precision,
  p_incident_type text,
  p_description text,
  p_photo_path text default null
)
returns table (
  id uuid,
  latitude double precision,
  longitude double precision,
  incident_type text,
  description text,
  photo_url text,
  photo_path text,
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
  daily_report_total integer;
  reservation_id uuid;
  reservation_mime_type text;
  created_report_id uuid;
begin
  if current_user_id is null then
    raise exception using errcode = '42501', message = 'AUTH_REQUIRED';
  end if;

  if p_description is null
     or not (pg_catalog.char_length(p_description) between 10 and 1000)
     or p_latitude is null
     or not (p_latitude between -90 and 90)
     or p_longitude is null
     or not (p_longitude between -180 and 180) then
    raise exception using errcode = '22023', message = 'INVALID_REPORT_INPUT';
  end if;

  if p_photo_path is not null then
    select reservation.id, reservation.mime_type
      into reservation_id, reservation_mime_type
      from private.report_photo_reservations reservation
     where reservation.object_path = p_photo_path
       and reservation.user_id = current_user_id
       and reservation.used_at is null
       and reservation.expires_at > pg_catalog.now()
     for update;

    if not found then
      raise exception using errcode = '42501', message = 'INVALID_PHOTO_RESERVATION';
    end if;

    if not exists (
      select 1
        from storage.objects storage_object
       where storage_object.bucket_id = 'reports'
         and storage_object.name = p_photo_path
         and storage_object.owner_id = current_user_id::text
         and pg_catalog.lower(
           pg_catalog.coalesce(storage_object.metadata ->> 'mimetype', '')
         ) = reservation_mime_type
    ) then
      raise exception using errcode = 'P0002', message = 'PHOTO_NOT_UPLOADED';
    end if;
  end if;

  perform pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      pg_catalog.concat(
        'report:', current_user_id::text,
        (pg_catalog.now() at time zone 'utc')::date::text
      ),
      0
    )
  );

  insert into private.account_daily_usage as usage (
    user_id,
    usage_date,
    report_count,
    confirmation_count,
    photo_upload_count
  ) values (
    current_user_id,
    (pg_catalog.now() at time zone 'utc')::date,
    1,
    0,
    0
  )
  on conflict (user_id, usage_date) do update
    set report_count = usage.report_count + 1
    where usage.report_count < 10
  returning usage.report_count into daily_report_total;

  if not found then
    raise exception using errcode = 'P0001', message = 'DAILY_REPORT_LIMIT';
  end if;

  insert into public.reports as created_report (
    latitude,
    longitude,
    incident_type,
    description,
    photo_url,
    photo_path,
    status,
    confirmation_count,
    user_id,
    device_id
  ) values (
    p_latitude,
    p_longitude,
    p_incident_type,
    p_description,
    null,
    p_photo_path,
    'OPEN',
    0,
    current_user_id,
    null
  )
  returning created_report.id into created_report_id;

  if reservation_id is not null then
    update private.report_photo_reservations
       set used_at = pg_catalog.now(),
           report_id = created_report_id
     where id = reservation_id;
  end if;

  return query
    select
      report.id, report.latitude, report.longitude, report.incident_type,
      report.description, report.photo_url, report.photo_path, report.status,
      report.confirmation_count, report.created_at, report.updated_at
    from public.reports report
    where report.id = created_report_id;
end;
$$;

revoke all on function public.create_report(
  double precision, double precision, text, text, text
) from public;
grant execute on function public.create_report(double precision, double precision, text, text, text) to authenticated;

drop function if exists public.confirm_report(uuid, text);
drop function if exists public.unconfirm_report(uuid, text);
drop function if exists public.delete_own_report(uuid, text);
drop function if exists public.confirm_report(uuid);
drop function if exists public.unconfirm_report(uuid);

create function public.confirm_report(p_report_id uuid)
returns table (
  id uuid,
  latitude double precision,
  longitude double precision,
  incident_type text,
  description text,
  photo_url text,
  photo_path text,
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
       r.photo_url, r.photo_path, r.status, r.confirmation_count,
       r.created_at, r.updated_at;
end;
$$;

revoke all on function public.confirm_report(uuid) from public;
grant execute on function public.confirm_report(uuid) to authenticated;

create function public.unconfirm_report(p_report_id uuid)
returns table (
  id uuid,
  latitude double precision,
  longitude double precision,
  incident_type text,
  description text,
  photo_url text,
  photo_path text,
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
       r.photo_url, r.photo_path, r.status, r.confirmation_count,
       r.created_at, r.updated_at;
end;
$$;

revoke all on function public.unconfirm_report(uuid) from public;
grant execute on function public.unconfirm_report(uuid) to authenticated;

drop function if exists public.delete_own_report(uuid);
create function public.delete_own_report(p_report_id uuid)
returns table (deleted boolean, photo_path text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  deleted_photo_path text;
begin
  if current_user_id is null then
    raise exception using errcode = '42501', message = 'AUTH_REQUIRED';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_report_id::text, 0));

  delete from public.reports r
   where r.id = p_report_id
     and r.user_id = current_user_id
  returning r.photo_path into deleted_photo_path;

  if found then
    return query select true, deleted_photo_path;
    return;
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
  photo_path,
  status,
  confirmation_count,
  created_at,
  updated_at
) on public.reports to anon, authenticated;

insert into storage.buckets (
  id, name, public, file_size_limit, allowed_mime_types
)
values (
  'reports',
  'reports',
  true,
  2000000,
  array['image/jpeg','image/png','image/webp','image/heic','image/heif']::text[]
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Authenticated users upload own report photos" on storage.objects;
drop policy if exists "Authenticated users upload reserved report photos" on storage.objects;
create policy "Authenticated users upload reserved report photos"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'reports'
    and owner_id = (select auth.uid()::text)
    and public.can_upload_reserved_report_photo(name, metadata ->> 'mimetype')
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

drop policy if exists "Authenticated users delete owned report photos" on storage.objects;
create policy "Authenticated users delete owned report photos"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'reports'
    and owner_id = (select auth.uid()::text)
    and public.can_delete_owned_report_photo(name)
  );
