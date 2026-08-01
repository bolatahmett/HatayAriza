import { isSupabaseConfigured, supabase } from '@/lib/supabase';

const REPORT_PHOTO_BUCKET = 'reports';
const MAX_REPORT_PHOTO_BYTES = 2_000_000;
const ALLOWED_RASTER_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);
const RESERVED_PATH_PATTERN =
  /^report-[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(?:jpg|png|webp|heic|heif)$/i;

export type UploadedReportPhoto = { path: string };

export class PhotoUploadError extends Error {
  constructor(
    public readonly code:
      | 'AUTH_REQUIRED'
      | 'STORAGE_QUOTA'
      | 'PROCESSING'
      | 'NETWORK',
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'PhotoUploadError';
  }
}

export async function uploadReportPhoto(
  file: File,
): Promise<UploadedReportPhoto> {
  requireStorage();
  if (!ALLOWED_RASTER_MIME_TYPES.has(file.type.toLowerCase())) {
    throw new PhotoUploadError(
      'PROCESSING',
      'Yalnızca JPEG, PNG, WebP, HEIC veya HEIF fotoğraf yükleyebilirsiniz.',
    );
  }

  const blob = await compressImage(file);
  const contentType = blob.type.toLowerCase();
  if (!ALLOWED_RASTER_MIME_TYPES.has(contentType)) {
    throw new PhotoUploadError(
      'PROCESSING',
      'Fotoğraf biçimi desteklenmiyor. Lütfen başka bir fotoğraf deneyin.',
    );
  }
  if (blob.size > MAX_REPORT_PHOTO_BYTES) {
    throw new PhotoUploadError(
      'STORAGE_QUOTA',
      'Fotoğraf sıkıştırıldıktan sonra da çok büyük. Lütfen başka bir fotoğraf deneyin.',
    );
  }

  const { data: reservationData, error: reservationError } = await supabase!.rpc(
    'reserve_report_photo',
    { p_content_type: contentType },
  );
  if (reservationError) throw mapStorageError(reservationError, 'reserve');

  const reservation = Array.isArray(reservationData)
    ? reservationData[0]
    : reservationData;
  const path =
    reservation && typeof reservation === 'object'
      ? (reservation as { object_path?: unknown }).object_path
      : null;
  if (typeof path !== 'string' || !RESERVED_PATH_PATTERN.test(path)) {
    throw new PhotoUploadError(
      'NETWORK',
      'Fotoğraf yükleme izni alınamadı. Lütfen tekrar deneyin.',
    );
  }

  const bucket = supabase!.storage.from(REPORT_PHOTO_BUCKET);
  let error: unknown;
  try {
    ({ error } = await bucket.upload(path, blob, {
      cacheControl: '3600',
      upsert: false,
      contentType,
    }));
  } catch (cause) {
    await bestEffortRemoveReportPhoto(path);
    throw mapStorageError(cause, 'upload');
  }
  if (error) {
    await bestEffortRemoveReportPhoto(path);
    throw mapStorageError(error, 'upload');
  }

  return { path };
}

export async function removeReportPhoto(path: string): Promise<void> {
  requireStorage();
  if (!RESERVED_PATH_PATTERN.test(path)) {
    throw new PhotoUploadError(
      'NETWORK',
      'Fotoğraf yolu geçersiz olduğu için temizlenemedi.',
    );
  }

  const { error } = await supabase!.storage
    .from(REPORT_PHOTO_BUCKET)
    .remove([path]);
  if (error) throw mapStorageError(error, 'remove');
}

export function getReportPhotoPublicUrl(path: string): string | null {
  if (!isSupabaseConfigured() || !supabase || !RESERVED_PATH_PATTERN.test(path)) {
    return null;
  }
  return supabase.storage.from(REPORT_PHOTO_BUCKET).getPublicUrl(path).data
    .publicUrl;
}

function requireStorage(): void {
  if (!isSupabaseConfigured() || !supabase) {
    throw new PhotoUploadError(
      'NETWORK',
      'Fotoğraf yüklemek için giriş hizmeti hazır olmalıdır.',
    );
  }
}

function mapStorageError(
  error: unknown,
  stage: 'reserve' | 'upload' | 'remove',
): PhotoUploadError {
  if (isStorageAuthError(error)) {
    return new PhotoUploadError(
      'AUTH_REQUIRED',
      'Fotoğraf işlemi için yeniden giriş yapmalısınız.',
      { cause: error },
    );
  }
  const value =
    error && typeof error === 'object'
      ? (error as {
          code?: string;
          message?: string;
          status?: number | string;
          statusCode?: number | string;
        })
      : {};
  const details = `${value.code ?? ''} ${value.message ?? ''}`.toLowerCase();
  if (details.includes('daily_photo_limit')) {
    return new PhotoUploadError(
      'STORAGE_QUOTA',
      'Günlük fotoğraf yükleme sınırına ulaştınız.',
      { cause: error },
    );
  }
  if (
    details.includes('payload too large') ||
    details.includes('maximum allowed size') ||
    Number(value.statusCode ?? value.status) === 413
  ) {
    return new PhotoUploadError(
      'STORAGE_QUOTA',
      'Fotoğraf çok büyük. Lütfen daha küçük bir fotoğraf deneyin.',
      { cause: error },
    );
  }
  return new PhotoUploadError(
    'NETWORK',
    stage === 'remove'
      ? 'Fotoğraf temizlenemedi.'
      : 'Fotoğraf yüklenemedi. Lütfen tekrar deneyin.',
    { cause: error },
  );
}

async function bestEffortRemoveReportPhoto(path: string): Promise<void> {
  try {
    await removeReportPhoto(path);
  } catch {
    // The reservation and its consumed quota intentionally remain append-only.
  }
}

function isStorageAuthError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const value = error as {
    statusCode?: string | number;
    status?: string | number;
    code?: string;
    message?: string;
    error?: string;
  };
  const status = Number(value.statusCode ?? value.status);
  if (status === 401 || status === 403) return true;

  const authDetails = [value.code, value.message, value.error]
    .filter((item): item is string => typeof item === 'string')
    .join(' ')
    .toLowerCase();
  return (
    authDetails.includes('pgrst301') ||
    authDetails.includes('jwt expired') ||
    authDetails.includes('invalid jwt') ||
    authDetails.includes('auth_required')
  );
}

async function compressImage(file: File): Promise<Blob> {
  if (file.size < 350_000) return file;

  try {
    const imageBitmap = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    const maxWidth = 1200;
    const scale = Math.min(1, maxWidth / imageBitmap.width);
    canvas.width = Math.round(imageBitmap.width * scale);
    canvas.height = Math.round(imageBitmap.height * scale);

    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas context unavailable');

    context.drawImage(imageBitmap, 0, 0, canvas.width, canvas.height);
    imageBitmap.close();
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error('Canvas conversion failed'));
        },
        'image/webp',
        0.78,
      );
    });
  } catch (error) {
    throw new PhotoUploadError(
      'PROCESSING',
      'Fotoğraf işlenemedi. Lütfen başka bir fotoğraf deneyin.',
      { cause: error },
    );
  }
}
