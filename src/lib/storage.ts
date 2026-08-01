import { isSupabaseConfigured, supabase } from '@/lib/supabase';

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

export async function uploadReportPhoto(file: File): Promise<string> {
  const blob = await compressImage(file);
  if (!isSupabaseConfigured() || !supabase) {
    throw new PhotoUploadError(
      'NETWORK',
      'Fotoğraf yüklemek için giriş hizmeti hazır olmalıdır.',
    );
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, '-');
  const objectId = globalThis.crypto.randomUUID();
  const path = `${Date.now()}-${objectId}-${safeName}`;
  const bucket = supabase.storage.from('reports');
  const { error } = await bucket.upload(path, blob, {
    cacheControl: '3600',
    upsert: false,
    contentType: file.type || 'application/octet-stream',
  });

  if (error) {
    if (isStorageAuthError(error)) {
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

  const { data } = bucket.getPublicUrl(path);
  return data.publicUrl;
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
    authDetails.includes('invalid jwt')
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
    if (!context) return file;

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
