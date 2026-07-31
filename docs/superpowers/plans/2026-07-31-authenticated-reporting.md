# Authenticated Reporting Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Google veya Apple ile giriş yapmış kullanıcıların arıza bildirmesini, doğrulamasını, doğrulamayı geri almasını ve kendi bildirimini silmesini; harita ve arıza keşfinin ise herkese açık kalmasını sağlamak.

**Architecture:** Supabase Auth tarayıcıda PKCE oturumunu yönetecek, kısa ömürlü bekleyen eylemler `sessionStorage` içinde tutulacak ve OAuth dönüşünden sonra bir kez tüketilecek. İstemci yalnızca herkese açık rapor alanlarını okuyacak; tüm yazma ve sahiplik kararları Supabase RLS/RPC katmanında `auth.uid()` üzerinden uygulanacak. E-posta yalnızca Supabase'in özel Auth şemasında kalacak.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript 5.7, Supabase JS 2.111, PostgreSQL RLS/RPC, Radix Dialog, Tailwind CSS, Vitest, Testing Library.

## Global Constraints

- Harita, marker popup'ları, tür özetleri ve arıza listeleri giriş yapmadan görüntülenebilir.
- `Arıza Bildir`, `Onayla`, doğrulamayı geri alma ve yeni hesabın sahip olduğu bildirimi silme işlemleri geçerli Supabase oturumu gerektirir.
- Giriş sağlayıcıları yalnızca Google ve Apple'dır; e-posta/parola, SMS veya anonim Supabase hesabı eklenmeyecektir.
- Başarılı girişten sonra bekleyen işlem en fazla 10 dakika içinde ve yalnızca bir kez devam ettirilir.
- E-posta yalnızca Supabase `auth.users` içinde tutulur; report DTO'suna, genel sorgulara, UI'a veya istemci loglarına eklenmez.
- Apple `@privaterelay.appleid.com` adresleri geçerli kullanıcı e-postası olarak kabul edilir; gerçek adres elde edilmeye çalışılmaz.
- Mevcut anonim arızalar ve doğrulama sayıları korunur fakat yeni anonim yazma engellenir.
- Kötüye kullanım sınırları hesap başına UTC gününde en fazla 10 yeni arıza ve 50 doğrulamadır.
- Uygulama içi yönetici paneli bu planın kapsamı dışındadır.
- OAuth gizli anahtarları kaynak koduna ve `NEXT_PUBLIC_` değişkenlerine yazılmaz.
- Mevcut Google Maps keşif, popup, responsive panel ve erişilebilirlik davranışları korunur.

---

## File Structure

- `src/lib/auth-intent.ts` — süreli ve tek kullanımlık OAuth eylemi ile güvenli dönüş hatası saklama kuralları.
- `src/lib/auth-intent.test.ts` — bozuk, süresi dolmuş ve tekrar tüketilen eylem regresyonları.
- `src/lib/report-draft-session.ts` — oturumu düşen formun konum, tür ve açıklamasını süreli saklar.
- `src/lib/report-draft-session.test.ts` — form taslağı süre ve tek kullanımlılık regresyonları.
- `src/lib/supabase.ts` — kalıcı, otomatik yenilenen PKCE Supabase tarayıcı istemcisi.
- `src/components/auth/auth-provider.tsx` — oturum yükleme, auth değişiklik aboneliği, OAuth başlatma ve çıkış bağlamı.
- `src/components/auth/auth-provider.test.tsx` — oturum ve OAuth davranış testleri.
- `src/components/auth/auth-callback.tsx` — OAuth kod değişimi ve güvenli uygulama dönüşü.
- `src/components/auth/auth-callback.test.tsx` — başarılı ve başarısız callback testleri.
- `src/app/auth/callback/page.tsx` — callback bileşenini sunan App Router sayfası.
- `src/components/auth/auth-sheet.tsx` — mobil Google/Apple giriş alt penceresi ve veri kullanım açıklaması.
- `src/components/auth/auth-sheet.test.tsx` — sağlayıcı, iptal ve erişilebilirlik testleri.
- `src/components/auth/account-control.tsx` — giriş durumu, e-posta ve çıkış kontrolü.
- `src/components/auth/account-control.test.tsx` — anonim ve oturumlu hesap görünümü testleri.
- `src/app/layout.tsx` — uygulamayı tek `AuthProvider` ile sarmalar.
- `supabase-migration.sql` — kullanıcı sahipliği, RLS, RPC, günlük limit ve fotoğraf bucket politikaları.
- `src/lib/supabase-migration.test.ts` — SQL güvenlik sözleşmesinin statik regresyon testi.
- `src/types/report.ts` — cihaz kimliği taşımayan yazma tipi.
- `src/lib/reports.ts` — hesap tabanlı RPC imzaları ve kullanıcı ilişki durumu sorgusu.
- `src/lib/reports.test.ts` — Supabase çağrı sözleşmesi ve hata eşleme testleri.
- `src/lib/storage.ts` — fotoğrafları oturum kullanıcısı klasörüne yükler.
- `src/lib/storage.test.ts` — kullanıcı klasörü ve 401 oturum hatası eşleme testleri.
- `src/components/incident-map.tsx` — auth gate, bekleyen eylemi sürdürme ve hesap tabanlı UI state orkestrasyonu.
- `src/components/incident-map/incident-map.test.tsx` — giriş zorunluluğu, resume, sahiplik ve mevcut harita akış regresyonları.
- `src/components/incident-map/report-composer.tsx` — süre dolan oturumdan dönen metin/konum taslağını geri yükler.
- `src/components/incident-map/report-composer.test.tsx` — geri yüklenen taslak regresyonu.
- `README.md` — Supabase Google/Apple ve callback kurulum adımları.

---

### Task 1: Pending OAuth Intent and Persistent Supabase Client

**Files:**
- Create: `src/lib/auth-intent.ts`
- Create: `src/lib/auth-intent.test.ts`
- Create: `src/lib/report-draft-session.ts`
- Create: `src/lib/report-draft-session.test.ts`
- Modify: `src/lib/supabase.ts:1-19`

**Interfaces:**
- Produces: `AuthProviderName = 'google' | 'apple'`.
- Produces: `PendingAuthIntent = { kind: 'report'; createdAt: number } | { kind: 'confirm'; reportId: string; createdAt: number }`.
- Produces: `savePendingAuthIntent(storage, intent): boolean`, `consumePendingAuthIntent(storage, now?): PendingAuthIntent | null`, `clearPendingAuthIntent(storage): void`.
- Produces: `saveAuthReturnError(storage): void`, `consumeAuthReturnError(storage): boolean`.
- Produces: `StoredReportDraft`, `saveReportDraft(storage, draft)`, `consumeReportDraft(storage, now?)`, and `clearReportDraft(storage)` with the same 10-minute one-shot rule.
- Produces: configured `supabase` client with persistent PKCE sessions.

- [ ] **Step 1: Write the failing intent lifecycle tests**

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import {
  consumeAuthReturnError,
  consumePendingAuthIntent,
  saveAuthReturnError,
  savePendingAuthIntent,
} from '@/lib/auth-intent';

describe('pending auth intent', () => {
  beforeEach(() => sessionStorage.clear());

  it('consumes a valid intent only once', () => {
    savePendingAuthIntent(sessionStorage, {
      kind: 'confirm',
      reportId: 'report-1',
      createdAt: 1_000,
    });
    expect(consumePendingAuthIntent(sessionStorage, 1_500)).toEqual({
      kind: 'confirm',
      reportId: 'report-1',
      createdAt: 1_000,
    });
    expect(consumePendingAuthIntent(sessionStorage, 1_500)).toBeNull();
  });

  it('drops malformed and older-than-ten-minute intents', () => {
    sessionStorage.setItem('hatayariza-auth-intent-v1', '{broken');
    expect(consumePendingAuthIntent(sessionStorage, 2_000)).toBeNull();
    savePendingAuthIntent(sessionStorage, { kind: 'report', createdAt: 1_000 });
    expect(consumePendingAuthIntent(sessionStorage, 601_001)).toBeNull();
  });

  it('returns an auth callback error once', () => {
    saveAuthReturnError(sessionStorage);
    expect(consumeAuthReturnError(sessionStorage)).toBe(true);
    expect(consumeAuthReturnError(sessionStorage)).toBe(false);
  });
});
```

- [ ] **Step 2: Run the test and verify the missing module failure**

Run: `npm --prefix "C:\Users\AhmetBolat\Projects\HatayAriza" run test -- src/lib/auth-intent.test.ts`

Expected: FAIL because `@/lib/auth-intent` does not exist.

- [ ] **Step 3: Implement guarded, one-shot session storage helpers**

```ts
export type AuthProviderName = 'google' | 'apple';
export type PendingAuthIntent =
  | { kind: 'report'; createdAt: number }
  | { kind: 'confirm'; reportId: string; createdAt: number };

const INTENT_KEY = 'hatayariza-auth-intent-v1';
const ERROR_KEY = 'hatayariza-auth-return-error-v1';
const MAX_AGE_MS = 10 * 60 * 1000;

export function savePendingAuthIntent(
  storage: Storage,
  intent: PendingAuthIntent,
): boolean {
  try {
    storage.setItem(INTENT_KEY, JSON.stringify(intent));
    return true;
  } catch {
    return false;
  }
}

export function consumePendingAuthIntent(
  storage: Storage,
  now = Date.now(),
): PendingAuthIntent | null {
  let raw: string | null = null;
  try {
    raw = storage.getItem(INTENT_KEY);
    storage.removeItem(INTENT_KEY);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (!isPendingAuthIntent(value)) return null;
    if (now - value.createdAt > MAX_AGE_MS || value.createdAt > now) return null;
    return value;
  } catch {
    try { storage.removeItem(INTENT_KEY); } catch {}
    return null;
  }
}

export function clearPendingAuthIntent(storage: Storage): void {
  try { storage.removeItem(INTENT_KEY); } catch {}
}

export function saveAuthReturnError(storage: Storage): void {
  try { storage.setItem(ERROR_KEY, '1'); } catch {}
}

export function consumeAuthReturnError(storage: Storage): boolean {
  try {
    const found = storage.getItem(ERROR_KEY) === '1';
    storage.removeItem(ERROR_KEY);
    return found;
  } catch {
    return false;
  }
}

function isPendingAuthIntent(value: unknown): value is PendingAuthIntent {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  if (typeof candidate.createdAt !== 'number') return false;
  if (candidate.kind === 'report') return true;
  return candidate.kind === 'confirm' && typeof candidate.reportId === 'string';
}
```

Create a separate serializable form helper; browser security prevents restoring a `File`, so preserve whether a photo existed and show a re-selection notice after OAuth:

```ts
import type { IncidentType } from '@/types/report';

export type StoredReportDraft = {
  incidentType: IncidentType;
  description: string;
  location: { lng: number; lat: number };
  hadPhoto: boolean;
  createdAt: number;
};

const REPORT_DRAFT_KEY = 'hatayariza-report-draft-v1';
const REPORT_DRAFT_MAX_AGE_MS = 10 * 60 * 1000;
const INCIDENT_TYPES = new Set([
  'Water', 'Electricity', 'Sewer', 'Road', 'Internet', 'Other',
]);

export function saveReportDraft(storage: Storage, draft: StoredReportDraft) {
  try {
    storage.setItem(REPORT_DRAFT_KEY, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function consumeReportDraft(storage: Storage, now = Date.now()) {
  try {
    const raw = storage.getItem(REPORT_DRAFT_KEY);
    storage.removeItem(REPORT_DRAFT_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<StoredReportDraft>;
    if (
      typeof value.createdAt !== 'number' ||
      typeof value.description !== 'string' ||
      typeof value.incidentType !== 'string' ||
      !INCIDENT_TYPES.has(value.incidentType) ||
      typeof value.location?.lat !== 'number' ||
      typeof value.location?.lng !== 'number' ||
      typeof value.hadPhoto !== 'boolean' ||
      now - value.createdAt > REPORT_DRAFT_MAX_AGE_MS ||
      value.createdAt > now
    ) return null;
    return value as StoredReportDraft;
  } catch {
    try { storage.removeItem(REPORT_DRAFT_KEY); } catch {}
    return null;
  }
}

export function clearReportDraft(storage: Storage) {
  try { storage.removeItem(REPORT_DRAFT_KEY); } catch {}
}
```

Test a valid draft is returned once, a draft older than 10 minutes is rejected, malformed JSON is cleared, and `hadPhoto` survives serialization without attempting to store file bytes.

Update `src/lib/supabase.ts` auth options:

```ts
auth: {
  persistSession: true,
  autoRefreshToken: true,
  detectSessionInUrl: false,
  flowType: 'pkce',
},
```

- [ ] **Step 4: Run the focused tests**

Run: `npm --prefix "C:\Users\AhmetBolat\Projects\HatayAriza" run test -- src/lib/auth-intent.test.ts src/lib/report-draft-session.test.ts src/lib/safe-storage.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit the auth intent foundation**

```bash
git add src/lib/auth-intent.ts src/lib/auth-intent.test.ts src/lib/report-draft-session.ts src/lib/report-draft-session.test.ts src/lib/supabase.ts
git commit -m "feat: add persistent OAuth intent foundation"
```

---

### Task 2: Auth Session Provider and OAuth Callback

**Files:**
- Create: `src/components/auth/auth-provider.tsx`
- Create: `src/components/auth/auth-provider.test.tsx`
- Create: `src/components/auth/auth-callback.tsx`
- Create: `src/components/auth/auth-callback.test.tsx`
- Create: `src/app/auth/callback/page.tsx`
- Modify: `src/app/layout.tsx:1-34`

**Interfaces:**
- Consumes: `AuthProviderName`, `PendingAuthIntent`, `savePendingAuthIntent`, `consumePendingAuthIntent`, `clearPendingAuthIntent`, `consumeAuthReturnError`.
- Produces: `AuthStatus = 'loading' | 'anonymous' | 'authenticated' | 'unavailable'`.
- Produces: `useAuth(): { status; user; authReturnFailed; signIn(provider, intent?); signOut(); consumePendingIntent(); clearAuthReturnError() }`.
- Produces: `/auth/callback` PKCE exchange page that only returns to `/`.

- [ ] **Step 1: Write failing provider tests**

Mock `@/lib/supabase` with `getSession`, `onAuthStateChange`, `signInWithOAuth`, and `signOut`. Assert the provider starts in `loading`, resolves to the session user, stores the supplied intent before OAuth, calls:

```ts
expect(signInWithOAuth).toHaveBeenCalledWith({
  provider: 'google',
  options: { redirectTo: 'http://localhost:3000/auth/callback?next=%2F' },
});
```

Also assert `signOut()` clears the pending intent and resets the exposed user. Use a small probe component that renders `status`, `user?.email`, and invokes context methods from buttons.

- [ ] **Step 2: Run the provider test and verify failure**

Run: `npm --prefix "C:\Users\AhmetBolat\Projects\HatayAriza" run test -- src/components/auth/auth-provider.test.tsx`

Expected: FAIL because `auth-provider.tsx` does not exist.

- [ ] **Step 3: Implement the client auth context**

The provider must:

```ts
export type AuthStatus =
  | 'loading'
  | 'anonymous'
  | 'authenticated'
  | 'unavailable';

export type AuthContextValue = {
  status: AuthStatus;
  user: Pick<User, 'id' | 'email'> | null;
  authReturnFailed: boolean;
  signIn: (
    provider: AuthProviderName,
    intent?: PendingAuthIntent,
  ) => Promise<void>;
  signOut: () => Promise<void>;
  consumePendingIntent: () => PendingAuthIntent | null;
  clearAuthReturnError: () => void;
};
```

- Call `supabase.auth.getSession()` once on mount.
- Subscribe with `supabase.auth.onAuthStateChange` and unsubscribe on unmount.
- Expose only `id` and `email` from the Auth user; never put provider tokens in context.
- In `signIn`, save the optional intent, build the callback from `window.location.origin`, call `signInWithOAuth`, and clear the intent when Supabase returns an immediate error.
- In `signOut`, call Supabase, clear pending intent and stored report draft, then let the auth subscription set anonymous state.
- When Supabase is not configured, expose `unavailable` and reject sign-in with a Turkish user-facing error.

Wrap `{children}` with `<AuthProvider>` inside `src/app/layout.tsx`.

- [ ] **Step 4: Write failing callback tests**

Test these exact outcomes:

```ts
expect(exchangeCodeForSession).toHaveBeenCalledWith('oauth-code');
expect(replace).toHaveBeenCalledWith('/');
```

For a missing code or failed exchange, assert `saveAuthReturnError(sessionStorage)` and `clearPendingAuthIntent(sessionStorage)` are called and navigation returns to `/`. Include a malicious `next=https://attacker.example` query and assert the destination remains `/`.

- [ ] **Step 5: Implement the callback page**

`AuthCallback` reads `code` and `next`, accepts `next` only when it is exactly `/`, and then runs:

```ts
const { error } = await supabase.auth.exchangeCodeForSession(code);
if (error) {
  saveAuthReturnError(window.sessionStorage);
  clearPendingAuthIntent(window.sessionStorage);
}
window.location.replace('/');
```

While exchanging, render `Giriş tamamlanıyor…` with `role="status"`. If Supabase is unavailable, save the generic return error before replacing `/`. `src/app/auth/callback/page.tsx` renders only `<AuthCallback />`.

- [ ] **Step 6: Run provider, callback, and layout tests**

Run: `npm --prefix "C:\Users\AhmetBolat\Projects\HatayAriza" run test -- src/components/auth/auth-provider.test.tsx src/components/auth/auth-callback.test.tsx src/app/layout.test.ts`

Expected: PASS, including the existing Turkish metadata assertions.

- [ ] **Step 7: Commit session orchestration**

```bash
git add src/components/auth/auth-provider.tsx src/components/auth/auth-provider.test.tsx src/components/auth/auth-callback.tsx src/components/auth/auth-callback.test.tsx src/app/auth/callback/page.tsx src/app/layout.tsx
git commit -m "feat: add Supabase OAuth session flow"
```

---

### Task 3: Mobile Sign-In Sheet and Account Control

**Files:**
- Create: `src/components/auth/auth-sheet.tsx`
- Create: `src/components/auth/auth-sheet.test.tsx`
- Create: `src/components/auth/account-control.tsx`
- Create: `src/components/auth/account-control.test.tsx`

**Interfaces:**
- Consumes: `AuthProviderName`, `PendingAuthIntent`, `AuthStatus`.
- Produces: `AuthSheet({ open, intent, pendingProvider, error, onOpenChange, onProvider })`.
- Produces: `AccountControl({ status, email, onSignIn, onSignOut })`.

- [ ] **Step 1: Write failing AuthSheet interaction tests**

Render the sheet with a report intent and assert:

```ts
expect(screen.getByRole('dialog', { name: 'Giriş yap' })).toBeVisible();
expect(screen.getByText(/e-posta adresiniz hesap güvenliği/i)).toBeVisible();
await user.click(screen.getByRole('button', { name: 'Google ile devam et' }));
expect(onProvider).toHaveBeenCalledWith('google');
await user.click(screen.getByRole('button', { name: 'Apple ile devam et' }));
expect(onProvider).toHaveBeenCalledWith('apple');
```

Also verify `pendingProvider` disables both buttons, the close button calls `onOpenChange(false)`, and an error is rendered with `role="alert"`.

- [ ] **Step 2: Run the AuthSheet test and verify failure**

Run: `npm --prefix "C:\Users\AhmetBolat\Projects\HatayAriza" run test -- src/components/auth/auth-sheet.test.tsx`

Expected: FAIL because `auth-sheet.tsx` does not exist.

- [ ] **Step 3: Implement the responsive Radix dialog**

Use the existing `ReportComposer` mobile sheet geometry. Required copy:

```tsx
<Dialog.Title>Giriş yap</Dialog.Title>
<Dialog.Description>
  Arıza bildirmek ve mevcut bir arızayı doğrulamak için hesabınızı doğrulayın.
</Dialog.Description>
<p>
  E-posta adresiniz hesap güvenliği, kötüye kullanımı önleme ve yanlış bildirimleri inceleme amacıyla saklanır; haritada paylaşılmaz.
</p>
```

Buttons must be real `type="button"` controls with minimum 48px touch height, visible focus rings, provider-specific loading text, and no provider SDK branding scripts.

- [ ] **Step 4: Write and implement AccountControl tests**

Test anonymous/loading/authenticated states:

```ts
expect(screen.getByRole('button', { name: 'Giriş yap' })).toBeVisible();
expect(screen.getByText('a***@example.com')).toBeVisible();
expect(screen.getByRole('button', { name: 'Çıkış yap' })).toBeVisible();
```

Implement `maskEmail(email)` so `ahmet@example.com` becomes `a***@example.com`, Apple relay addresses are masked the same way, and missing email renders `Hesabım`. Do not render the full email in the DOM or an accessibility label.

- [ ] **Step 5: Run both component suites**

Run: `npm --prefix "C:\Users\AhmetBolat\Projects\HatayAriza" run test -- src/components/auth/auth-sheet.test.tsx src/components/auth/account-control.test.tsx`

Expected: PASS.

- [ ] **Step 6: Commit the auth UI**

```bash
git add src/components/auth/auth-sheet.tsx src/components/auth/auth-sheet.test.tsx src/components/auth/account-control.tsx src/components/auth/account-control.test.tsx
git commit -m "feat: add mobile authentication UI"
```

---

### Task 4: Supabase User Ownership and RLS Migration

**Files:**
- Modify: `supabase-migration.sql:1-197`
- Create: `src/lib/supabase-migration.test.ts`

**Interfaces:**
- Produces: `reports.user_id uuid references auth.users(id)` with `default auth.uid()` for new inserts.
- Produces: `report_confirmations.user_id uuid references auth.users(id)` and a partial unique index on `(report_id, user_id)`.
- Produces RPCs: `confirm_report(p_report_id uuid)`, `unconfirm_report(p_report_id uuid)`, `delete_own_report(p_report_id uuid)`, `get_my_report_state()`.
- Produces: authenticated-only report photo uploads under `<auth.uid()>/...`.

- [ ] **Step 1: Write a failing SQL security contract test**

Read `supabase-migration.sql` with `readFileSync(resolve(process.cwd(), 'supabase-migration.sql'), 'utf8')` and assert:

```ts
expect(sql).toContain('add column if not exists user_id uuid');
expect(sql).toContain('default auth.uid()');
expect(sql).toContain('grant execute on function public.confirm_report(uuid) to authenticated');
expect(sql).toContain('grant execute on function public.get_my_report_state() to authenticated');
expect(sql).toContain("message = 'DAILY_REPORT_LIMIT'");
expect(sql).not.toMatch(/grant execute on function public\.(confirm_report|unconfirm_report|delete_own_report)[^;]+to anon/i);
expect(sql).toContain("(storage.foldername(name))[1] = (select auth.uid()::text)");
```

- [ ] **Step 2: Run the contract test and verify failure**

Run: `npm --prefix "C:\Users\AhmetBolat\Projects\HatayAriza" run test -- src/lib/supabase-migration.test.ts`

Expected: FAIL because the current SQL still grants device-token RPCs to `anon`.

- [ ] **Step 3: Add backward-compatible ownership columns**

After table creation, add idempotent migration statements:

```sql
alter table public.reports
  add column if not exists user_id uuid references auth.users(id) on delete set null;
alter table public.reports alter column user_id set default auth.uid();
alter table public.reports alter column device_id drop not null;

alter table public.report_confirmations
  add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table public.report_confirmations alter column device_token drop not null;

create unique index if not exists report_confirmations_report_user_idx
  on public.report_confirmations (report_id, user_id)
  where user_id is not null;
create index if not exists report_confirmations_user_created_idx
  on public.report_confirmations (user_id, created_at)
  where user_id is not null;
```

Keep `device_id`, `device_token`, and their old unique constraint nullable so existing rows and counts remain intact.

- [ ] **Step 4: Replace public insert and device RPC permissions**

Drop the public insert policy and create:

```sql
drop policy if exists "Allow public inserts" on public.reports;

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

revoke insert, update, delete on public.reports from anon, authenticated;
grant insert (
  latitude, longitude, incident_type, description, photo_url, status,
  confirmation_count
) on public.reports to authenticated;

revoke all on public.report_confirmations from anon, authenticated;
```

Drop old overloads with:

```sql
drop function if exists public.confirm_report(uuid, text);
drop function if exists public.unconfirm_report(uuid, text);
drop function if exists public.delete_own_report(uuid, text);
```

Create an authenticated owner/rate-limit trigger so the client cannot choose `user_id` and an account cannot create more than 10 reports per UTC day:

```sql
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

  select count(*)
    into daily_report_total
    from public.reports r
   where r.user_id = current_user_id
     and (r.created_at at time zone 'utc')::date =
       (now() at time zone 'utc')::date;

  if daily_report_total >= 10 then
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
```

- [ ] **Step 5: Implement account-based RPC bodies**

Create `confirm_report(uuid)` with an authenticated identity guard, per-user lock, 50-per-UTC-day limit, and a public-column-only return shape:

```sql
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

  select count(*)
    into confirmation_total
    from public.report_confirmations c
   where c.user_id = current_user_id
     and (c.created_at at time zone 'utc')::date =
       (now() at time zone 'utc')::date;

  if confirmation_total > 50 then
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
```

Create the matching user-owned unconfirm function:

```sql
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
```

Create the owner-only delete function; legacy rows with null `user_id` cannot be claimed:

```sql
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
```

- [ ] **Step 6: Add the private relationship RPC**

```sql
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
```

- [ ] **Step 7: Add report photo bucket ownership policy**

```sql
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
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );
```

Do not add a public policy that exposes `auth.users`, `reports.user_id`, or `report_confirmations.user_id`.

- [ ] **Step 8: Run the migration contract test**

Run: `npm --prefix "C:\Users\AhmetBolat\Projects\HatayAriza" run test -- src/lib/supabase-migration.test.ts`

Expected: PASS.

- [ ] **Step 9: Commit the database security boundary**

```bash
git add supabase-migration.sql src/lib/supabase-migration.test.ts
git commit -m "feat: enforce account ownership in Supabase"
```

---

### Task 5: Account-Based Report and Photo Data Layer

**Files:**
- Modify: `src/types/report.ts:1-30`
- Modify: `src/lib/reports.ts:1-536`
- Modify: `src/lib/reports.test.ts:1-111`
- Modify: `src/lib/storage.ts:14-45`
- Create: `src/lib/storage.test.ts`

**Interfaces:**
- Produces: `ReportInsert` without `device_id` or `user_id`.
- Produces: `MyReportState = { ownedReportIds: string[]; confirmedReportIds: string[] }`.
- Produces: `fetchMyReportState(): Promise<MyReportState>`.
- Changes: `confirmReport(reportId)`, `unconfirmReport(reportId)`, `deleteReport(reportId)` no longer accept device IDs.
- Changes: `uploadReportPhoto(file, userId)` stores the object at `<userId>/<timestamp>-<safe-name>`.

- [ ] **Step 1: Replace device-based tests with failing Supabase call-contract tests**

Mock `isSupabaseConfigured()` as `true` and the Supabase query/RPC chain. Assert:

```ts
expect(rpc).toHaveBeenCalledWith('confirm_report', {
  p_report_id: 'report-1',
});
expect(rpc).toHaveBeenCalledWith('unconfirm_report', {
  p_report_id: 'report-1',
});
expect(rpc).toHaveBeenCalledWith('delete_own_report', {
  p_report_id: 'report-1',
});
expect(await fetchMyReportState()).toEqual({
  ownedReportIds: ['owned-1'],
  confirmedReportIds: ['confirmed-1'],
});
```

Assert `createReport` inserts no `device_id`, and `PUBLIC_REPORT_COLUMNS` does not contain `user_id` or `email`. Assert unconfigured writes reject with `ReportActionError` code `AUTH_REQUIRED`, while `fetchReports()` still returns local demo rows.
Also assert a Supabase error containing `DAILY_REPORT_LIMIT` maps to `ReportActionError` code `DAILY_REPORT_LIMIT` and Turkish text `Günlük arıza bildirim sınırına ulaştınız.`.

- [ ] **Step 2: Run the data test and verify signature failures**

Run: `npm --prefix "C:\Users\AhmetBolat\Projects\HatayAriza" run test -- src/lib/reports.test.ts`

Expected: FAIL because the current functions require device IDs and local writes remain enabled.

- [ ] **Step 3: Remove device identity from public write types and functions**

Set:

```ts
export type ReportInsert = Omit<
  Report,
  'id' | 'created_at' | 'updated_at' | 'confirmation_count' | 'device_id'
> & { confirmation_count?: number };

export type MyReportState = {
  ownedReportIds: string[];
  confirmedReportIds: string[];
};
```

Keep optional `device_id` on `Report` only for local legacy demo rows; never add `user_id` or `email` to `Report`.

Change all configured Supabase RPC calls to the one-argument SQL functions. Delete the local ownership, confirmation, daily-limit, and date storage keys and helpers. Remove unused `updateReportStatus` because direct client updates are outside the authorized citizen API.

For unconfigured Supabase writes, use:

```ts
throw new ReportActionError(
  'AUTH_REQUIRED',
  'Bu işlem için Google veya Apple hesabınızla giriş yapmalısınız.',
);
```

Add both auth/rate-limit codes to the public error union:

```ts
export type ReportActionErrorCode =
  | 'AUTH_REQUIRED'
  | 'ALREADY_CONFIRMED'
  | 'DAILY_LIMIT'
  | 'DAILY_REPORT_LIMIT'
  | 'NOT_FOUND'
  | 'NOT_CONFIRMED'
  | 'FORBIDDEN'
  | 'NETWORK';
```

`fetchMyReportState()` returns empty arrays when Supabase is unavailable and normalizes a missing RPC row to empty arrays.

- [ ] **Step 4: Write failing user-owned photo tests**

Mock image compression with a sub-350 KB `File`, freeze `Date.now()` at `1_700_000_000_000`, and mock the Supabase bucket chain. Assert:

```ts
expect(upload).toHaveBeenCalledWith(
  'user-1/1700000000000-street-photo.jpg',
  expect.any(Blob),
  expect.objectContaining({ upsert: false, contentType: 'image/jpeg' }),
);
```

Return `{ statusCode: 401 }` from the upload mock and assert `uploadReportPhoto(file, 'user-1')` rejects with `{ code: 'AUTH_REQUIRED' }`.

- [ ] **Step 5: Change photo ownership from device to user**

```ts
export async function uploadReportPhoto(
  file: File,
  userId: string,
): Promise<string> {
  const blob = await compressImage(file);
  if (!isSupabaseConfigured() || !supabase) {
    throw new PhotoUploadError(
      'NETWORK',
      'Fotoğraf yüklemek için giriş hizmeti hazır olmalıdır.',
    );
  }
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, '-');
  const path = `${userId}/${Date.now()}-${safeName}`;

  const { error } = await supabase.storage.from('reports').upload(path, blob, {
    cacheControl: '3600',
    upsert: false,
    contentType: file.type || 'application/octet-stream',
  });
  if (error) {
    const statusCode = Number(
      (error as { statusCode?: string | number }).statusCode,
    );
    if (statusCode === 401) {
      throw new PhotoUploadError(
        'AUTH_REQUIRED',
        'Fotoğraf yüklemek için yeniden giriş yapmalısınız.',
        { cause: error },
      );
    }
    throw new PhotoUploadError(
      'NETWORK',
      'Fotoğraf yüklenemedi. Lütfen tekrar deneyin.',
      { cause: error },
    );
  }

  const { data } = supabase.storage.from('reports').getPublicUrl(path);
  return data.publicUrl;
}
```

Extend `PhotoUploadError`'s code union from `'STORAGE_QUOTA' | 'PROCESSING' | 'NETWORK'` to `'AUTH_REQUIRED' | 'STORAGE_QUOTA' | 'PROCESSING' | 'NETWORK'`.

- [ ] **Step 6: Run data and storage tests**

Run: `npm --prefix "C:\Users\AhmetBolat\Projects\HatayAriza" run test -- src/lib/reports.test.ts src/lib/storage.test.ts src/components/incident-map/report-composer.test.tsx`

Expected: PASS.

- [ ] **Step 7: Commit the account-based client API**

```bash
git add src/types/report.ts src/lib/reports.ts src/lib/reports.test.ts src/lib/storage.ts src/lib/storage.test.ts
git commit -m "refactor: use account identity for report actions"
```

---

### Task 6: Gate and Resume Protected Map Actions

**Files:**
- Modify: `src/components/incident-map.tsx:1-542`
- Modify: `src/components/incident-map/incident-map.test.tsx:1-533`
- Modify: `src/components/incident-map/report-composer.tsx:1-237`
- Modify: `src/components/incident-map/report-composer.test.tsx:1-93`

**Interfaces:**
- Consumes: `useAuth()`, `AuthSheet`, `AccountControl`, `PendingAuthIntent`, `fetchMyReportState()`.
- Consumes: device-free `createReport`, `confirmReport`, `unconfirmReport`, `deleteReport`, and user-based `uploadReportPhoto`.
- Consumes: `saveReportDraft`, `consumeReportDraft`, and `StoredReportDraft`.
- Preserves: existing `MapCanvas`, `IncidentDiscoverySheet`, `ReportComposer`, popup, zoom, and notice interfaces.

- [ ] **Step 1: Add failing anonymous action-gate tests**

Mock `useAuth()` as anonymous. Assert clicking `Arıza Bildir` does not show the location-selection notice and instead opens `Giriş yap`. After choosing Google, assert:

```ts
expect(signIn).toHaveBeenCalledWith('google', {
  kind: 'report',
  createdAt: expect.any(Number),
});
```

Open a marker and click `Bu arıza devam ediyor`; choose Apple and assert:

```ts
expect(signIn).toHaveBeenCalledWith('apple', {
  kind: 'confirm',
  reportId: seedReport.id,
  createdAt: expect.any(Number),
});
expect(mocks.confirmReport).not.toHaveBeenCalled();
```

- [ ] **Step 2: Run the anonymous tests and verify failure**

Run: `npm --prefix "C:\Users\AhmetBolat\Projects\HatayAriza" run test -- src/components/incident-map/incident-map.test.tsx`

Expected: FAIL because reporting and confirmation currently proceed with a generated device UUID.

- [ ] **Step 3: Replace device state with authenticated relationship state**

Remove `deviceId`, `getDeviceId`, `createUuid`, `getConfirmedReportIds`, and `getOwnedReportIds`. Add:

```ts
const {
  status: authStatus,
  user,
  authReturnFailed,
  signIn,
  signOut,
  consumePendingIntent,
  clearAuthReturnError,
} = useAuth();
const [confirmedReportIds, setConfirmedReportIds] = useState<string[]>([]);
const [ownedReportIds, setOwnedReportIds] = useState<string[]>([]);
const [relationshipStateLoaded, setRelationshipStateLoaded] = useState(false);
const [authSheetOpen, setAuthSheetOpen] = useState(false);
const [authIntent, setAuthIntent] = useState<PendingAuthIntent | null>(null);
const [pendingProvider, setPendingProvider] = useState<AuthProviderName | null>(null);
const [authError, setAuthError] = useState<string | null>(null);
```

When `user?.id` changes, call `fetchMyReportState()`. Clear both ID arrays on sign-out. Do not derive ownership from any field in the public report response.

- [ ] **Step 4: Gate reporting and confirmation before mutation**

Replace the discovery sheet callback with `requestStartReport()`:

```ts
function requestStartReport() {
  if (authStatus !== 'authenticated') {
    setAuthIntent({ kind: 'report', createdAt: Date.now() });
    setAuthSheetOpen(true);
    return;
  }
  startReport();
}
```

At the start of confirmation toggle, open the same sheet with `{ kind: 'confirm', reportId, createdAt: Date.now() }` when not authenticated. If status is `loading`, keep the action pending in the sheet without calling Supabase; if `unavailable`, show `Giriş hizmeti şu anda kullanılamıyor.`.

- [ ] **Step 5: Resume exactly one pending action after login**

Add a ref guarding one resume attempt per authenticated transition. After reports and relationship state have loaded:

- Consume the intent once.
- For `report`, call `startReport()`.
- For `confirm`, locate the report, select/focus it, and call `confirmReport(reportId)` only when it is not already in `confirmedReportIds`.
- If the report is missing or not open, show `Bu arıza artık kullanılamıyor.` and do not write.
- If the callback error flag is set, show `Giriş tamamlanamadı. Lütfen tekrar deneyin.` and clear the flag.

Keep interactive toggle behavior separate: an authenticated user's explicit click calls `confirmReport(reportId)` or `unconfirmReport(reportId)` based on current state. A resumed confirm must never turn into an unconfirm.

For a restored report draft, extend `ReportComposer` with:

```ts
type ReportComposerProps = {
  // existing props
  restoredDraft?: StoredReportDraft | null;
};
```

Track the last applied `restoredDraft.createdAt` in a ref. When a newer restored draft arrives, set `incidentType` and `description` from it exactly once. `IncidentMap` restores `selectedLocation` from the draft and opens the composer directly. If `hadPhoto` is true, show `Güvenlik nedeniyle fotoğrafı yeniden seçmeniz gerekiyor.`; do not claim that the browser-retained file was restored.

- [ ] **Step 6: Update create, upload, delete, and UI calls**

Require `user` inside `submitReport`, then call:

```ts
const photoUrl = draft.photoFile
  ? await uploadReportPhoto(draft.photoFile, user.id)
  : null;
const created = await createReport({
  latitude: selectedLocation.lat,
  longitude: selectedLocation.lng,
  incident_type: draft.incidentType,
  description: draft.description,
  photo_url: photoUrl,
  status: 'OPEN',
  confirmation_count: 0,
});
```

When `user` is missing at submit time, preserve the serializable draft, open the report auth intent, and reject so `ReportComposer` does not clear its controlled values:

```ts
if (!user) {
  saveReportDraft(window.sessionStorage, {
    incidentType: draft.incidentType,
    description: draft.description,
    location: selectedLocation,
    hadPhoto: Boolean(draft.photoFile),
    createdAt: Date.now(),
  });
  setAuthIntent({ kind: 'report', createdAt: Date.now() });
  setAuthSheetOpen(true);
  throw new ReportActionError(
    'AUTH_REQUIRED',
    'Arıza bildirmek için yeniden giriş yapmalısınız.',
  );
}
```

If upload or creation returns `AUTH_REQUIRED`, save this serializable draft before opening auth:

```ts
saveReportDraft(window.sessionStorage, {
  incidentType: draft.incidentType,
  description: draft.description,
  location: selectedLocation,
  hadPhoto: Boolean(draft.photoFile),
  createdAt: Date.now(),
});
setAuthIntent({ kind: 'report', createdAt: Date.now() });
setAuthSheetOpen(true);
```

Call `deleteReport(reportPendingDeletion)` without a device token. Render `AccountControl` in the top controls layer and `AuthSheet` beside the existing composer/dialog roots. Masked email is visible only through `AccountControl`; full email is never passed to map/report components.

- [ ] **Step 7: Add failing and passing resume/ownership regressions**

Add tests for:

- authenticated users retain the existing two-stage reporting flow;
- `consumePendingIntent()` returning a confirm intent selects the marker, zooms, and calls `confirmReport(reportId)` once;
- an already-confirmed resumed intent does not call `unconfirmReport`;
- `fetchMyReportState()` controls popup delete visibility;
- deleting calls `deleteReport(reportId)` with one argument;
- signing out clears account relationships;
- callback failure shows the Turkish notice;
- `DAILY_REPORT_LIMIT` shows `Günlük arıza bildirim sınırına ulaştınız.` without clearing the report form;
- an expired session preserves type, description, and location through OAuth, while a previous photo produces the explicit re-selection notice;
- existing category sorting, marker focus, geolocation, responsive search, and dismissal tests still pass.

- [ ] **Step 8: Run the map and popup suites**

Run: `npm --prefix "C:\Users\AhmetBolat\Projects\HatayAriza" run test -- src/components/incident-map/incident-map.test.tsx src/components/incident-map/map-canvas.test.tsx src/components/incident-map/chrome.test.tsx`

Expected: PASS.

- [ ] **Step 9: Commit protected map actions**

```bash
git add src/components/incident-map.tsx src/components/incident-map/incident-map.test.tsx src/components/incident-map/report-composer.tsx src/components/incident-map/report-composer.test.tsx
git commit -m "feat: require login for citizen report actions"
```

---

### Task 7: Provider Setup Documentation and Full Verification

**Files:**
- Modify: `README.md:1-66`
- Verify: all changed source, tests, and `supabase-migration.sql`

**Interfaces:**
- Consumes: completed Google/Apple OAuth callback path `/auth/callback`.
- Produces: exact Supabase Dashboard, Google Cloud, Apple Developer, local, and production setup instructions.

- [ ] **Step 1: Replace anonymous setup documentation**

Update Features to say `Google/Apple authenticated reporting and confirmation`. Replace anonymous insert instructions with these concrete sections:

```markdown
### Supabase Auth

1. Run `supabase-migration.sql` in the Supabase SQL Editor.
2. Set Authentication > URL Configuration > Site URL to the production origin.
3. Add `http://localhost:3000/auth/callback` and `https://<production-origin>/auth/callback` to Redirect URLs.
4. Enable Google and Apple under Authentication > Sign In / Providers.

### Google

Create a Web OAuth client, add the Supabase provider callback shown in the dashboard to Google's Authorized redirect URIs, then place the Client ID and Client Secret only in the Supabase Google provider settings.

### Apple

Create an App ID with Sign in with Apple, a linked Services ID for the website, and a key. Add the Supabase provider callback as the Return URL. Configure the Services ID and generated client secret only in Supabase. Rotate the Apple web OAuth client secret before its six-month expiry.
```

Use literal examples `http://localhost:3000` and `https://hatayariza.example`; clearly label the example production domain for replacement. Do not document provider secrets as Next.js environment variables.

- [ ] **Step 2: Run all automated verification**

Run: `npm --prefix "C:\Users\AhmetBolat\Projects\HatayAriza" run test`

Expected: all Vitest suites PASS.

Run: `npm --prefix "C:\Users\AhmetBolat\Projects\HatayAriza" run lint`

Expected: exit code 0 with no ESLint errors.

Run: `npm --prefix "C:\Users\AhmetBolat\Projects\HatayAriza" exec tsc -- --noEmit`

Expected: exit code 0 with no TypeScript errors.

Run: `npm --prefix "C:\Users\AhmetBolat\Projects\HatayAriza" run build`

Expected: Next.js production build succeeds and includes `/auth/callback`.

- [ ] **Step 3: Perform responsive browser verification**

At 390×844 and 1440×900, verify:

1. Public map, type counts, list selection, marker popup, and zoom work before login.
2. Report and confirm open the bottom auth sheet instead of mutating data.
3. The sheet has visible Google, Apple, close, privacy copy, focus state, and no horizontal overflow.
4. A mocked or configured OAuth return resumes the selected action once.
5. The account control shows only a masked email and supports logout.
6. After logout the public map remains usable and protected actions require login again.

- [ ] **Step 4: Inspect the final privacy and authorization diff**

Run:

```bash
rg -n "email|user_id|device_id|device_token|grant execute|Allow public inserts" src supabase-migration.sql README.md
```

Expected:

- no e-mail field in `Report`, public report selections, marker components, or report props;
- `device_id` and `device_token` only remain in SQL legacy migration compatibility and optional local seed typing;
- no action RPC is granted to `anon`;
- no provider secret appears under `src/` or in `NEXT_PUBLIC_` documentation.

- [ ] **Step 5: Commit documentation and final verification adjustments**

```bash
git add README.md
git commit -m "docs: add Google and Apple auth setup"
```

- [ ] **Step 6: Record external setup boundary**

In the handoff, state that application code and migration are complete but real Google/Apple login cannot succeed until the project owner configures provider credentials and redirect URLs in Supabase, Google Cloud, and Apple Developer. Do not claim live OAuth verification without those credentials.
