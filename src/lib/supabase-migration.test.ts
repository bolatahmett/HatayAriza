import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const sql = readFileSync(
  resolve(process.cwd(), 'supabase-migration.sql'),
  'utf8',
);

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
    expect(sql).toContain(
      '(storage.foldername(name))[1] = (select auth.uid()::text)',
    );
  });
});
