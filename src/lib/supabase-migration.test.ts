import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const sql = readFileSync(
  resolve(process.cwd(), 'supabase-migration.sql'),
  'utf8',
).replace(/\r\n?/g, '\n');

function getFunctionSql(schema: string, functionName: string) {
  const match = sql.match(
    new RegExp(
      `create(?: or replace)? function ${schema}\\.${functionName}\\b[\\s\\S]*?as \\$\\$([\\s\\S]*?)\\$\\$;`,
      'i',
    ),
  );
  if (!match) throw new Error(`Missing SQL function: ${schema}.${functionName}`);
  return match[0];
}

function getPolicySql(policyName: string) {
  const match = sql.match(
    new RegExp(`create policy "${policyName}"[\\s\\S]*?;`, 'i'),
  );
  if (!match) throw new Error(`Missing SQL policy: ${policyName}`);
  return match[0];
}

describe('Supabase migration security contract', () => {
  it('keeps SQL conditional expressions valid inside hardened functions', () => {
    expect(sql).not.toMatch(/\bpg_catalog\.coalesce\s*\(/i);
  });

  it('keeps report, confirmation, and photo usage append-only per account and UTC day', () => {
    expect(sql).toContain('create table if not exists private.account_daily_usage');
    expect(sql).toContain('primary key (user_id, usage_date)');
    expect(sql).toContain('photo_upload_count integer not null default 0');
    expect(sql).toContain(
      'revoke all on table private.account_daily_usage from public, anon, authenticated',
    );
    expect(sql).not.toMatch(
      /grant\s+[^;]+on\s+(table\s+)?private\.account_daily_usage\s+to\s+(public|anon|authenticated)/i,
    );
    expect(sql).not.toMatch(
      /update\s+private\.account_daily_usage[\s\S]*?set[\s\S]*?(report_count|confirmation_count|photo_upload_count)\s*=\s*0/i,
    );
    expect(sql).not.toMatch(
      /(truncate|drop\s+table)\s+(table\s+)?(?:if\s+exists\s+)?private\.account_daily_usage/i,
    );
  });

  it('creates exact short-lived opaque reservations while atomically consuming the 10/day upload quota', () => {
    expect(sql).toContain('create table if not exists private.report_photo_reservations');
    expect(sql).toContain('object_path text not null unique');
    expect(sql).toContain('expires_at timestamptz not null');
    expect(sql).toContain('used_at timestamptz');
    expect(sql).toContain('report_id uuid unique');
    expect(sql).toContain(
      'revoke all on table private.report_photo_reservations from public, anon, authenticated',
    );

    const reserve = getFunctionSql('public', 'reserve_report_photo');
    expect(reserve).toContain('security definer');
    expect(reserve).toContain("set search_path = ''");
    expect(reserve).toContain('insert into private.account_daily_usage');
    expect(reserve).toContain('photo_upload_count = usage.photo_upload_count + 1');
    expect(reserve).toContain('where usage.photo_upload_count < 10');
    expect(reserve).toContain("message = 'DAILY_PHOTO_LIMIT'");
    expect(reserve).toContain('insert into private.report_photo_reservations');
    expect(reserve).toContain("pg_catalog.now() + interval '10 minutes'");
    expect(reserve).toMatch(/'report-'\s*\|\|/i);
    expect(reserve).not.toContain('current_user_id::text ||');
    expect(sql).toContain(
      'grant execute on function public.reserve_report_photo(text) to authenticated',
    );
    expect(sql).not.toMatch(
      /grant execute on function public\.reserve_report_photo\([^;]+to anon/i,
    );
  });

  it('restricts Storage upload and deletion to the exact owner reservation lifecycle', () => {
    for (const helperName of [
      'can_upload_reserved_report_photo',
      'can_delete_owned_report_photo',
    ]) {
      const helper = getFunctionSql('public', helperName);
      expect(helper).toContain('security definer');
      expect(helper).toContain("set search_path = ''");
      expect(helper).toContain('private.report_photo_reservations');
      expect(helper).toContain('auth.uid()');
    }

    const uploadPolicy = getPolicySql(
      'Authenticated users upload reserved report photos',
    );
    expect(uploadPolicy).toContain("bucket_id = 'reports'");
    expect(uploadPolicy).toContain('owner_id = (select auth.uid()::text)');
    expect(uploadPolicy).toContain(
      "public.can_upload_reserved_report_photo(name, metadata ->> 'mimetype')",
    );

    const deletePolicy = getPolicySql(
      'Authenticated users delete owned report photos',
    );
    expect(deletePolicy).toContain('for delete');
    expect(deletePolicy).toContain("bucket_id = 'reports'");
    expect(deletePolicy).toContain('owner_id = (select auth.uid()::text)');
    expect(deletePolicy).toContain(
      'public.can_delete_owned_report_photo(name)',
    );
    const deleteHelper = getFunctionSql(
      'public',
      'can_delete_owned_report_photo',
    );
    expect(deleteHelper).toContain('language plpgsql');
    expect(deleteHelper).toContain('volatile');
    expect(deleteHelper).toContain('select reservation.report_id');
    expect(deleteHelper).toContain('reservation.user_id = auth.uid()');
    expect(deleteHelper).toContain('reservation.object_path = p_object_path');
    expect(deleteHelper).toContain('for update');
    expect(deleteHelper).toContain('return associated_report_id is null');
    expect(deleteHelper).not.toMatch(
      /where[\s\S]*reservation\.report_id\s+is\s+null[\s\S]*for update/i,
    );
    expect(sql.indexOf(
      'drop policy if exists "Authenticated users delete owned report photos" on storage.objects',
    )).toBeLessThan(
      sql.indexOf(
        'drop function if exists public.can_delete_owned_report_photo(text)',
      ),
    );
    expect(sql).not.toMatch(/delete\s+from\s+storage\.objects/i);
  });

  it('configures an idempotent public bucket with a 2MB raster allow-list and no SVG', () => {
    const bucketUpsert = sql.match(
      /insert into storage\.buckets[\s\S]*?on conflict \(id\) do update[\s\S]*?;/i,
    )?.[0];
    expect(bucketUpsert).toBeDefined();
    expect(bucketUpsert).toContain('file_size_limit');
    expect(bucketUpsert).toContain('2000000');
    expect(bucketUpsert).toContain('allowed_mime_types');
    for (const mime of [
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/heic',
      'image/heif',
    ]) {
      expect(bucketUpsert).toContain(mime);
    }
    expect(bucketUpsert).not.toContain('image/svg+xml');
  });

  it('server-validates uploaded object existence and associates only the owner reservation', () => {
    const createReport = getFunctionSql('public', 'create_report');
    expect(createReport).toContain('security definer');
    expect(createReport).toContain("set search_path = ''");
    expect(createReport).toContain('private.report_photo_reservations');
    expect(createReport).toContain('for update');
    expect(createReport).toContain('storage.objects');
    expect(createReport).toContain("storage_object.bucket_id = 'reports'");
    expect(createReport).toContain(
      'storage_object.owner_id = current_user_id::text',
    );
    expect(createReport).toContain("message = 'INVALID_PHOTO_RESERVATION'");
    expect(createReport).toContain("message = 'PHOTO_NOT_UPLOADED'");
    expect(createReport).toContain('pg_catalog.char_length(p_description) between 10 and 1000');
    expect(createReport).toContain('p_latitude between -90 and 90');
    expect(createReport).toContain('p_longitude between -180 and 180');
    expect(createReport).toContain("message = 'INVALID_REPORT_INPUT'");
    expect(createReport).toContain('insert into public.reports');
    expect(createReport).toContain('photo_url');
    expect(createReport).toContain('photo_path');
    expect(createReport).toContain('update private.report_photo_reservations');
    expect(createReport).toContain('used_at = pg_catalog.now()');
    expect(createReport).toContain('report_id = created_report_id');
    expect(createReport).not.toContain('p_photo_url');

    expect(sql).toContain('revoke insert, update, delete on public.reports from anon, authenticated');
    expect(sql).not.toMatch(/grant insert[^;]+public\.reports[^;]+to authenticated/i);
    expect(sql).toContain(
      'grant execute on function public.create_report(double precision, double precision, text, text, text) to authenticated',
    );
    expect(sql).not.toMatch(
      /grant execute on function public\.create_report\([^;]+to anon/i,
    );
  });

  it('returns an associated path on owned deletion and authorizes later Storage cleanup', () => {
    const deleteReport = getFunctionSql('public', 'delete_own_report');
    expect(deleteReport).toContain('returns table (deleted boolean, photo_path text)');
    expect(deleteReport).toContain("set search_path = ''");
    expect(deleteReport).toContain('r.user_id = current_user_id');
    expect(deleteReport).toContain('returning r.photo_path into deleted_photo_path');

    expect(sql).toContain(
      'grant execute on function public.delete_own_report(uuid) to authenticated',
    );
    expect(sql).not.toMatch(
      /grant execute on function public\.(confirm_report|unconfirm_report|delete_own_report)[^;]+to anon/i,
    );
  });

  it('indexes ownership, association, and reservation policy lookups without exposing private data', () => {
    expect(sql).toContain('create index if not exists reports_user_id_idx');
    expect(sql).toContain('create unique index if not exists reports_photo_path_idx');
    expect(sql).toContain(
      'create index if not exists report_photo_reservations_user_expiry_idx',
    );
    expect(sql).toContain(
      'create unique index if not exists report_confirmations_report_user_idx',
    );
    expect(sql).toContain(
      'grant select (\n  id,\n  latitude,\n  longitude,\n  incident_type,\n  description,\n  photo_url,\n  photo_path,',
    );
    expect(sql).not.toMatch(/grant\s+select\s*\([^;]*(user_id|device_id|email)/i);
    expect(sql).not.toContain('(storage.foldername(name))[1]');
    expect(sql).toContain('alter table private.report_photo_reservations enable row level security');
  });
});
