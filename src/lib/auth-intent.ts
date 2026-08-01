export type AuthProviderName = 'google' | 'apple';

export type PendingAuthIntent =
  | { kind: 'account'; createdAt: number }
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
    if (now - value.createdAt > MAX_AGE_MS || value.createdAt > now) {
      return null;
    }

    return value;
  } catch {
    try {
      storage.removeItem(INTENT_KEY);
    } catch {}
    return null;
  }
}

export function clearPendingAuthIntent(storage: Storage): void {
  try {
    storage.removeItem(INTENT_KEY);
  } catch {}
}

export function saveAuthReturnError(storage: Storage): void {
  try {
    storage.setItem(ERROR_KEY, '1');
  } catch {}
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
  if (candidate.kind === 'account' || candidate.kind === 'report') return true;

  return candidate.kind === 'confirm' && typeof candidate.reportId === 'string';
}
