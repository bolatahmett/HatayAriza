import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const sql = readFileSync(
  resolve(process.cwd(), 'supabase-migration.sql'),
  'utf8',
);

const getFunctionBody = (functionName: string) => {
  const match = sql.match(
    new RegExp(
      `create or replace function public\\.${functionName}\\b[\\s\\S]*?as \\$\\$([\\s\\S]*?)\\$\\$;`,
      'i',
    ),
  );

  if (!match) {
    throw new Error(`Missing SQL function: ${functionName}`);
  }

  return match[1];
};

describe('Supabase migration security contract', () => {
  it('enforces authenticated ownership and account-based action RPCs', () => {
    expect(sql).toContain('add column if not exists user_id uuid');
    expect(sql).toContain('default auth.uid()');
    expect(sql).toContain(
      'grant execute on function public.confirm_report(uuid) to authenticated',
    );
    expect(sql).toContain(
      'grant execute on function public.get_my_report_state() to authenticated',
    );
    expect(sql).toContain("message = 'DAILY_REPORT_LIMIT'");
    expect(sql).not.toMatch(
      /grant execute on function public\.(confirm_report|unconfirm_report|delete_own_report)[^;]+to anon/i,
    );
    expect(sql).toContain('owner_id = (select auth.uid()::text)');
    expect(sql).not.toContain('(storage.foldername(name))[1]');
  });

  it('keeps daily quota usage after reports or confirmations are removed', () => {
    const prepareReport = getFunctionBody('prepare_authenticated_report');
    const confirmReport = getFunctionBody('confirm_report');
    const unconfirmReport = getFunctionBody('unconfirm_report');
    const deleteReport = getFunctionBody('delete_own_report');

    expect(sql).toContain('create schema if not exists private');
    expect(sql).toContain(
      'create table if not exists private.account_daily_usage',
    );
    expect(sql).toContain('primary key (user_id, usage_date)');
    expect(sql).toContain(
      'revoke all on table private.account_daily_usage from public, anon, authenticated',
    );
    expect(sql).not.toMatch(
      /grant\s+[^;]+on\s+(table\s+)?private\.account_daily_usage\s+to\s+(public|anon|authenticated)/i,
    );

    expect(prepareReport).toContain(
      'insert into private.account_daily_usage',
    );
    expect(prepareReport).toContain('on conflict (user_id, usage_date)');
    expect(prepareReport).toContain('report_count + 1');
    expect(prepareReport).toContain('where usage.report_count < 10');
    expect(prepareReport).not.toMatch(/select\s+count\s*\(\s*\*\s*\)/i);
    expect(prepareReport).not.toContain('from public.reports');

    expect(confirmReport).toContain(
      'insert into private.account_daily_usage',
    );
    expect(confirmReport).toContain('on conflict (user_id, usage_date)');
    expect(confirmReport).toContain('confirmation_count + 1');
    expect(confirmReport).toContain('where usage.confirmation_count < 50');
    expect(confirmReport).not.toMatch(/select\s+count\s*\(\s*\*\s*\)/i);

    expect(unconfirmReport).not.toContain('private.account_daily_usage');
    expect(deleteReport).not.toContain('private.account_daily_usage');
    expect(sql).not.toMatch(
      /(truncate|drop\s+table)\s+(table\s+)?(?:if\s+exists\s+)?private\.account_daily_usage/i,
    );
    expect(sql).toContain(
      'on conflict (user_id, usage_date) do nothing;',
    );
    expect(sql).not.toMatch(
      /update\s+private\.account_daily_usage[\s\S]*?set[\s\S]*?(report_count|confirmation_count)\s*=\s*0/i,
    );
  });

  it('allows authenticated owners to read only their uploaded photo metadata', () => {
    expect(sql).toContain(
      'drop policy if exists "Authenticated users read own report photo metadata" on storage.objects',
    );

    const policy = sql.match(
      /create policy "Authenticated users read own report photo metadata"[\s\S]*?;/i,
    )?.[0];
    expect(policy).toBeDefined();
    expect(policy).toContain('on storage.objects');
    expect(policy).toContain('for select');
    expect(policy).toContain('to authenticated');
    expect(policy).toContain("bucket_id = 'reports'");
    expect(policy).toContain('owner_id = (select auth.uid()::text)');
  });
});
