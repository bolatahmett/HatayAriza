import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { readStorageJson, writeStorageJson } from '@/lib/safe-storage';
import {
  getReportPhotoPublicUrl,
  removeReportPhoto,
} from '@/lib/storage';
import type { MyReportState, Report, ReportInsert } from '@/types/report';

const TABLE = 'reports';
const STORAGE_KEY = 'hatayariza-reports-v1';
export const PUBLIC_REPORT_COLUMNS =
  'id,latitude,longitude,incident_type,description,photo_url,photo_path,status,confirmation_count,created_at,updated_at';

export type ReportActionErrorCode =
  | 'AUTH_REQUIRED'
  | 'ALREADY_CONFIRMED'
  | 'DAILY_LIMIT'
  | 'DAILY_REPORT_LIMIT'
  | 'INVALID_INPUT'
  | 'PHOTO_INVALID'
  | 'NOT_FOUND'
  | 'NOT_CONFIRMED'
  | 'FORBIDDEN'
  | 'NETWORK';

export class ReportActionError extends Error {
  constructor(
    public readonly code: ReportActionErrorCode,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'ReportActionError';
  }
}

function getSeedReports(): Report[] {
  return [
    {
      id: 'demo-water-1',
      latitude: 36.2067,
      longitude: 36.2027,
      incident_type: 'Water',
      description: 'Antakya merkez yakınında su basıncı düşük.',
      photo_url: null,
      status: 'OPEN',
      confirmation_count: 3,
      created_at: new Date(Date.now() - 1000 * 60 * 60 * 5).toISOString(),
      updated_at: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(),
      device_id: 'demo',
    },
    {
      id: 'demo-road-1',
      latitude: 36.216,
      longitude: 36.165,
      incident_type: 'Road',
      description: 'Defne yönünde trafiği etkileyen yol çukurları var.',
      photo_url: null,
      status: 'OPEN',
      confirmation_count: 2,
      created_at: new Date(Date.now() - 1000 * 60 * 60 * 12).toISOString(),
      updated_at: new Date(Date.now() - 1000 * 60 * 60 * 6).toISOString(),
      device_id: 'demo',
    },
    {
      id: 'demo-electricity-1',
      latitude: 36.078,
      longitude: 35.973,
      incident_type: 'Electricity',
      description: 'Samandağ bölgesinde aralıklı elektrik kesintisi yaşanıyor.',
      photo_url: null,
      status: 'OPEN',
      confirmation_count: 4,
      created_at: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
      updated_at: new Date(Date.now() - 1000 * 60 * 60 * 8).toISOString(),
      device_id: 'demo',
    },
  ];
}

function readLocalReports(): Report[] {
  if (typeof window === 'undefined') return [];
  const reports = readStorageJson<Report[]>(
    window.localStorage,
    STORAGE_KEY,
    [],
    Array.isArray,
  );
  if (reports.length > 0) return reports;

  const seeded = getSeedReports();
  writeStorageJson(window.localStorage, STORAGE_KEY, seeded);
  return seeded;
}

function requireAuthenticatedBackend(): void {
  if (!isSupabaseConfigured() || !supabase) {
    throw new ReportActionError(
      'AUTH_REQUIRED',
      'Bu işlem için Google veya Apple hesabınızla giriş yapmalısınız.',
    );
  }
}

export async function fetchReports(): Promise<Report[]> {
  if (!isSupabaseConfigured() || !supabase) return readLocalReports();

  const { data, error } = await supabase
    .from(TABLE)
    .select(PUBLIC_REPORT_COLUMNS)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map(toPublicReport);
}

export async function createReport(payload: ReportInsert): Promise<Report> {
  requireAuthenticatedBackend();

  const { data, error } = await supabase!.rpc('create_report', {
    p_description: payload.description,
    p_incident_type: payload.incident_type,
    p_latitude: payload.latitude,
    p_longitude: payload.longitude,
    p_photo_path: payload.photo_path ?? null,
  });
  if (error) throw mapCreateError(error);
  return requireReportRow(data);
}

export async function confirmReport(reportId: string): Promise<Report> {
  requireAuthenticatedBackend();

  const { data, error } = await supabase!.rpc('confirm_report', {
    p_report_id: reportId,
  });
  if (error) throw mapConfirmationError(error);
  return requireReportRow(data);
}

export async function unconfirmReport(reportId: string): Promise<Report> {
  requireAuthenticatedBackend();

  const { data, error } = await supabase!.rpc('unconfirm_report', {
    p_report_id: reportId,
  });
  if (error) throw mapUnconfirmError(error);
  return requireReportRow(data);
}

export async function deleteReport(reportId: string): Promise<void> {
  requireAuthenticatedBackend();

  const { data, error } = await supabase!.rpc('delete_own_report', {
    p_report_id: reportId,
  });
  if (error) throw mapDeleteError(error);
  const result = Array.isArray(data) ? data[0] : data;
  if (
    !result ||
    typeof result !== 'object' ||
    (result as { deleted?: unknown }).deleted !== true
  ) {
    throw new ReportActionError('NETWORK', 'Bildirim silinemedi.');
  }
  const photoPath = (result as { photo_path?: unknown }).photo_path;
  if (typeof photoPath === 'string' && photoPath) {
    try {
      await removeReportPhoto(photoPath);
    } catch {
      // The report is already deleted. Storage cleanup is best-effort and the
      // append-only reservation/quota remains intact for later maintenance.
    }
  }
}

export async function fetchMyReportState(): Promise<MyReportState> {
  if (!isSupabaseConfigured() || !supabase) return emptyReportState();

  const { data, error } = await supabase.rpc('get_my_report_state');
  if (error) {
    throw new ReportActionError(
      'NETWORK',
      'Hesap bilgileri alınamadı. Lütfen tekrar deneyin.',
      { cause: error },
    );
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row !== 'object') return emptyReportState();
  const value = row as {
    owned_report_ids?: unknown;
    confirmed_report_ids?: unknown;
  };
  return {
    ownedReportIds: stringArray(value.owned_report_ids),
    confirmedReportIds: stringArray(value.confirmed_report_ids),
  };
}

function emptyReportState(): MyReportState {
  return { ownedReportIds: [], confirmedReportIds: [] };
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

function requireReportRow(data: unknown): Report {
  const report = Array.isArray(data) ? data[0] : data;
  if (!report) {
    throw new ReportActionError('NOT_FOUND', 'Arıza kaydı bulunamadı.');
  }
  return toPublicReport(report);
}

export function toPublicReport(value: unknown): Report {
  const row = value as Report & { photo_path?: unknown };
  const photoPath =
    typeof row.photo_path === 'string' && row.photo_path ? row.photo_path : null;

  return {
    id: row.id,
    latitude: row.latitude,
    longitude: row.longitude,
    incident_type: row.incident_type,
    description: row.description,
    photo_url: photoPath
      ? getReportPhotoPublicUrl(photoPath)
      : row.photo_url,
    status: row.status,
    confirmation_count: row.confirmation_count,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function mapCreateError(error: { code?: string; message?: string }) {
  const authError = mapAuthenticationError(error);
  if (authError) return authError;
  if (error.message?.includes('DAILY_REPORT_LIMIT')) {
    return new ReportActionError(
      'DAILY_REPORT_LIMIT',
      'Günlük arıza bildirim sınırına ulaştınız.',
      { cause: error },
    );
  }
  if (error.message?.includes('INVALID_REPORT_INPUT')) {
    return new ReportActionError(
      'INVALID_INPUT',
      'Konumu ve açıklamayı kontrol edip tekrar deneyin.',
      { cause: error },
    );
  }
  if (
    error.message?.includes('INVALID_PHOTO_RESERVATION') ||
    error.message?.includes('PHOTO_NOT_UPLOADED')
  ) {
    return new ReportActionError(
      'PHOTO_INVALID',
      'Fotoğraf doğrulanamadı. Lütfen fotoğrafı yeniden seçip deneyin.',
      { cause: error },
    );
  }
  return new ReportActionError(
    'NETWORK',
    'Bildirim gönderilemedi. Lütfen tekrar deneyin.',
    { cause: error },
  );
}

function mapConfirmationError(error: { code?: string; message?: string }) {
  const authError = mapAuthenticationError(error);
  if (authError) return authError;
  if (error.code === '23505') {
    return new ReportActionError(
      'ALREADY_CONFIRMED',
      'Bu arızayı daha önce onayladınız.',
      { cause: error },
    );
  }
  if (error.code === 'P0001' || error.message?.includes('DAILY_LIMIT')) {
    return new ReportActionError(
      'DAILY_LIMIT',
      'Günlük onay sınırına ulaştınız.',
      { cause: error },
    );
  }
  if (error.code === '23503' || error.code === 'P0002') {
    return new ReportActionError('NOT_FOUND', 'Arıza kaydı bulunamadı.', {
      cause: error,
    });
  }
  return new ReportActionError(
    'NETWORK',
    'Onay gönderilemedi. Lütfen bağlantınızı kontrol edip tekrar deneyin.',
    { cause: error },
  );
}

function mapUnconfirmError(error: { code?: string; message?: string }) {
  const authError = mapAuthenticationError(error);
  if (authError) return authError;
  if (error.code === 'P0003' || error.message?.includes('NOT_CONFIRMED')) {
    return new ReportActionError(
      'NOT_CONFIRMED',
      'Bu arıza sizin tarafınızdan doğrulanmamış.',
      { cause: error },
    );
  }
  if (error.code === '23503' || error.code === 'P0002') {
    return new ReportActionError('NOT_FOUND', 'Arıza kaydı bulunamadı.', {
      cause: error,
    });
  }
  return new ReportActionError(
    'NETWORK',
    'Doğrulama geri alınamadı. Lütfen tekrar deneyin.',
    { cause: error },
  );
}

function mapDeleteError(error: { code?: string; message?: string }) {
  const authError = mapAuthenticationError(error);
  if (authError) return authError;
  if (error.code === '42501' || error.message?.includes('REPORT_NOT_OWNED')) {
    return new ReportActionError(
      'FORBIDDEN',
      'Yalnızca kendi bildiriminizi silebilirsiniz.',
      { cause: error },
    );
  }
  if (error.code === 'P0002') {
    return new ReportActionError('NOT_FOUND', 'Arıza kaydı bulunamadı.', {
      cause: error,
    });
  }
  return new ReportActionError(
    'NETWORK',
    'Bildirim silinemedi. Lütfen tekrar deneyin.',
    { cause: error },
  );
}

function mapAuthenticationError(error: { message?: string }) {
  if (!error.message?.includes('AUTH_REQUIRED')) return null;
  return new ReportActionError(
    'AUTH_REQUIRED',
    'Bu işlem için Google veya Apple hesabınızla giriş yapmalısınız.',
    { cause: error },
  );
}
