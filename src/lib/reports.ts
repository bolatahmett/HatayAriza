import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { readStorageJson, writeStorageJson } from '@/lib/safe-storage';
import type { Report, ReportInsert, ReportStatus } from '@/types/report';

const TABLE = 'reports';
const STORAGE_KEY = 'hatayariza-reports-v1';
const CONFIRMED_STORAGE_KEY = 'hatayariza-confirmed-reports-v2';
const DAILY_CONFIRMATION_STORAGE_KEY = 'hatayariza-confirmation-daily-v2';
const CONFIRMATION_DATE_STORAGE_KEY = 'hatayariza-confirmation-dates-v2';
const OWNED_REPORTS_STORAGE_KEY = 'hatayariza-owned-reports-v1';
const DAILY_CONFIRMATION_LIMIT = 50;
const PUBLIC_REPORT_COLUMNS =
  'id,latitude,longitude,incident_type,description,photo_url,status,confirmation_count,created_at,updated_at';

export type ReportActionErrorCode =
  | 'ALREADY_CONFIRMED'
  | 'DAILY_LIMIT'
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
  if (reports.length > 0) {
    return reports;
  }

  const seeded = getSeedReports();
  writeLocalReports(seeded);
  return seeded;
}

function writeLocalReports(reports: Report[]): boolean {
  if (typeof window === 'undefined') return false;
  return writeStorageJson(window.localStorage, STORAGE_KEY, reports);
}

export async function fetchReports(): Promise<Report[]> {
  if (!isSupabaseConfigured() || !supabase) {
    return readLocalReports();
  }

  const { data, error } = await supabase
    .from(TABLE)
    .select(PUBLIC_REPORT_COLUMNS)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as Report[];
}

export async function createReport(payload: ReportInsert): Promise<Report> {
  if (!isSupabaseConfigured() || !supabase) {
    const created: Report = {
      id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}`,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      confirmation_count: Number(payload.confirmation_count ?? 0),
      ...payload,
    } as Report;
    const nextReports = [created, ...readLocalReports()];
    if (!writeLocalReports(nextReports)) {
      throw new ReportActionError(
        'NETWORK',
        'Bildirim bu cihazda saklanamadı.',
      );
    }
    markOwnedReport(payload.device_id, created.id);
    return created;
  }

  const { data, error } = await supabase
    .from(TABLE)
    .insert(payload)
    .select(PUBLIC_REPORT_COLUMNS)
    .single();
  if (error) throw error;
  markOwnedReport(payload.device_id, data.id);
  return data as Report;
}

export async function confirmReport(
  reportId: string,
  deviceId: string,
): Promise<Report> {
  if (!isSupabaseConfigured() || !supabase) {
    const reports = readLocalReports();
    const report = reports.find((item) => item.id === reportId);
    if (!report) {
      throw new ReportActionError('NOT_FOUND', 'Arıza kaydı bulunamadı.');
    }

    const confirmedByDevice = readStorageJson<Record<string, string[]>>(
      window.localStorage,
      CONFIRMED_STORAGE_KEY,
      {},
      isStringArrayRecord,
    );
    const deviceConfirmations = confirmedByDevice[deviceId] ?? [];
    if (deviceConfirmations.includes(reportId)) {
      throw new ReportActionError(
        'ALREADY_CONFIRMED',
        'Bu arızayı daha önce onayladınız.',
      );
    }

    const today = new Date().toISOString().slice(0, 10);
    const dailyKey = `${deviceId}:${today}`;
    const dailyConfirmations = readStorageJson<Record<string, number>>(
      window.localStorage,
      DAILY_CONFIRMATION_STORAGE_KEY,
      {},
      isNumberRecord,
    );
    if ((dailyConfirmations[dailyKey] ?? 0) >= DAILY_CONFIRMATION_LIMIT) {
      throw new ReportActionError(
        'DAILY_LIMIT',
        'Günlük onay sınırına ulaştınız.',
      );
    }

    const updated: Report = {
      ...report,
      confirmation_count: report.confirmation_count + 1,
      updated_at: new Date().toISOString(),
    };
    const nextReports = reports.map((item) =>
      item.id === reportId ? updated : item,
    );
    if (!writeLocalReports(nextReports)) {
      throw new ReportActionError(
        'NETWORK',
        'Onay kaydedilemedi. Lütfen tekrar deneyin.',
      );
    }

    writeStorageJson(window.localStorage, CONFIRMED_STORAGE_KEY, {
      ...confirmedByDevice,
      [deviceId]: [...deviceConfirmations, reportId],
    });
    writeStorageJson(window.localStorage, DAILY_CONFIRMATION_STORAGE_KEY, {
      ...dailyConfirmations,
      [dailyKey]: (dailyConfirmations[dailyKey] ?? 0) + 1,
    });
    const confirmationDates = readStorageJson<Record<string, string>>(
      window.localStorage,
      CONFIRMATION_DATE_STORAGE_KEY,
      {},
      isStringRecord,
    );
    writeStorageJson(window.localStorage, CONFIRMATION_DATE_STORAGE_KEY, {
      ...confirmationDates,
      [`${deviceId}:${reportId}`]: today,
    });
    return updated;
  }

  const { data, error } = await supabase.rpc('confirm_report', {
    p_report_id: reportId,
    p_device_token: deviceId,
  });

  if (error) throw mapConfirmationError(error);
  const report = Array.isArray(data) ? data[0] : data;
  if (!report) {
    throw new ReportActionError('NOT_FOUND', 'Arıza kaydı bulunamadı.');
  }
  return report as Report;
}

export async function unconfirmReport(
  reportId: string,
  deviceId: string,
): Promise<Report> {
  if (!isSupabaseConfigured() || !supabase) {
    const reports = readLocalReports();
    const report = reports.find((item) => item.id === reportId);
    if (!report) {
      throw new ReportActionError('NOT_FOUND', 'Arıza kaydı bulunamadı.');
    }

    const confirmedByDevice = readConfirmedReports();
    const deviceConfirmations = confirmedByDevice[deviceId] ?? [];
    if (!deviceConfirmations.includes(reportId)) {
      throw new ReportActionError(
        'NOT_CONFIRMED',
        'Bu arıza sizin tarafınızdan doğrulanmamış.',
      );
    }

    const updated: Report = {
      ...report,
      confirmation_count: Math.max(0, report.confirmation_count - 1),
      updated_at: new Date().toISOString(),
    };
    if (
      !writeLocalReports(
        reports.map((item) => (item.id === reportId ? updated : item)),
      )
    ) {
      throw new ReportActionError(
        'NETWORK',
        'Doğrulama geri alınamadı.',
      );
    }

    writeStorageJson(window.localStorage, CONFIRMED_STORAGE_KEY, {
      ...confirmedByDevice,
      [deviceId]: deviceConfirmations.filter((id) => id !== reportId),
    });

    const today = new Date().toISOString().slice(0, 10);
    const confirmationDates = readStorageJson<Record<string, string>>(
      window.localStorage,
      CONFIRMATION_DATE_STORAGE_KEY,
      {},
      isStringRecord,
    );
    const confirmationDateKey = `${deviceId}:${reportId}`;
    if (confirmationDates[confirmationDateKey] === today) {
      const dailyConfirmations = readDailyConfirmations();
      const dailyKey = `${deviceId}:${today}`;
      writeStorageJson(window.localStorage, DAILY_CONFIRMATION_STORAGE_KEY, {
        ...dailyConfirmations,
        [dailyKey]: Math.max(0, (dailyConfirmations[dailyKey] ?? 0) - 1),
      });
    }
    const { [confirmationDateKey]: removedDate, ...remainingDates } =
      confirmationDates;
    void removedDate;
    writeStorageJson(
      window.localStorage,
      CONFIRMATION_DATE_STORAGE_KEY,
      remainingDates,
    );
    return updated;
  }

  const { data, error } = await supabase.rpc('unconfirm_report', {
    p_report_id: reportId,
    p_device_token: deviceId,
  });
  if (error) throw mapUnconfirmError(error);
  const report = Array.isArray(data) ? data[0] : data;
  if (!report) {
    throw new ReportActionError('NOT_FOUND', 'Arıza kaydı bulunamadı.');
  }
  return report as Report;
}

export async function deleteReport(
  reportId: string,
  deviceId: string,
): Promise<void> {
  if (!isSupabaseConfigured() || !supabase) {
    const reports = readLocalReports();
    const report = reports.find((item) => item.id === reportId);
    if (!report) {
      throw new ReportActionError('NOT_FOUND', 'Arıza kaydı bulunamadı.');
    }
    if (
      report.device_id !== deviceId &&
      !getOwnedReportIds(deviceId).includes(reportId)
    ) {
      throw new ReportActionError(
        'FORBIDDEN',
        'Yalnızca kendi bildiriminizi silebilirsiniz.',
      );
    }
    if (!writeLocalReports(reports.filter((item) => item.id !== reportId))) {
      throw new ReportActionError('NETWORK', 'Bildirim silinemedi.');
    }
    removeOwnedReport(deviceId, reportId);
    removeConfirmedReport(deviceId, reportId);
    return;
  }

  const { data, error } = await supabase.rpc('delete_own_report', {
    p_report_id: reportId,
    p_device_token: deviceId,
  });
  if (error) throw mapDeleteError(error);
  if (data !== true) {
    throw new ReportActionError('NETWORK', 'Bildirim silinemedi.');
  }
  removeOwnedReport(deviceId, reportId);
  removeConfirmedReport(deviceId, reportId);
}

export function getConfirmedReportIds(deviceId: string): string[] {
  if (typeof window === 'undefined') return [];
  return readConfirmedReports()[deviceId] ?? [];
}

export function getOwnedReportIds(deviceId: string): string[] {
  if (typeof window === 'undefined') return [];
  const ownership = readStorageJson<Record<string, string[]>>(
    window.localStorage,
    OWNED_REPORTS_STORAGE_KEY,
    {},
    isStringArrayRecord,
  );
  const locallyOwned = readLocalReports()
    .filter((report) => report.device_id === deviceId)
    .map((report) => report.id);
  return [...new Set([...(ownership[deviceId] ?? []), ...locallyOwned])];
}

export async function updateReportStatus(reportId: string, status: ReportStatus) {
  if (!isSupabaseConfigured() || !supabase) {
    const nextReports = readLocalReports().map((report) => (report.id === reportId ? { ...report, status, updated_at: new Date().toISOString() } : report));
    writeLocalReports(nextReports);
    return nextReports.find((report) => report.id === reportId) as Report;
  }

  const { data, error } = await supabase.from(TABLE).update({ status }).eq('id', reportId).select().single();
  if (error) throw error;
  return data as Report;
}

function isStringArrayRecord(value: unknown): value is Record<string, string[]> {
  return (
    typeof value === 'object' &&
    value !== null &&
    Object.values(value).every(
      (item) =>
        Array.isArray(item) &&
        item.every((entry): entry is string => typeof entry === 'string'),
    )
  );
}

function isNumberRecord(value: unknown): value is Record<string, number> {
  return (
    typeof value === 'object' &&
    value !== null &&
    Object.values(value).every(
      (item): item is number =>
        typeof item === 'number' && Number.isFinite(item),
    )
  );
}

function isStringRecord(value: unknown): value is Record<string, string> {
  return (
    typeof value === 'object' &&
    value !== null &&
    Object.values(value).every(
      (item): item is string => typeof item === 'string',
    )
  );
}

function mapConfirmationError(error: { code?: string; message?: string }) {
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

function readConfirmedReports() {
  return readStorageJson<Record<string, string[]>>(
    window.localStorage,
    CONFIRMED_STORAGE_KEY,
    {},
    isStringArrayRecord,
  );
}

function readDailyConfirmations() {
  return readStorageJson<Record<string, number>>(
    window.localStorage,
    DAILY_CONFIRMATION_STORAGE_KEY,
    {},
    isNumberRecord,
  );
}

function markOwnedReport(deviceId: string, reportId: string) {
  if (typeof window === 'undefined') return;
  const ownership = readStorageJson<Record<string, string[]>>(
    window.localStorage,
    OWNED_REPORTS_STORAGE_KEY,
    {},
    isStringArrayRecord,
  );
  const current = ownership[deviceId] ?? [];
  if (current.includes(reportId)) return;
  writeStorageJson(window.localStorage, OWNED_REPORTS_STORAGE_KEY, {
    ...ownership,
    [deviceId]: [...current, reportId],
  });
}

function removeOwnedReport(deviceId: string, reportId: string) {
  if (typeof window === 'undefined') return;
  const ownership = readStorageJson<Record<string, string[]>>(
    window.localStorage,
    OWNED_REPORTS_STORAGE_KEY,
    {},
    isStringArrayRecord,
  );
  writeStorageJson(window.localStorage, OWNED_REPORTS_STORAGE_KEY, {
    ...ownership,
    [deviceId]: (ownership[deviceId] ?? []).filter((id) => id !== reportId),
  });
}

function removeConfirmedReport(deviceId: string, reportId: string) {
  if (typeof window === 'undefined') return;
  const confirmations = readConfirmedReports();
  writeStorageJson(window.localStorage, CONFIRMED_STORAGE_KEY, {
    ...confirmations,
    [deviceId]: (confirmations[deviceId] ?? []).filter(
      (id) => id !== reportId,
    ),
  });
}
