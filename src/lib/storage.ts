import { isSupabaseConfigured, supabase } from '@/lib/supabase';

export class PhotoUploadError extends Error {
  constructor(
    public readonly code: 'STORAGE_QUOTA' | 'PROCESSING' | 'NETWORK',
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'PhotoUploadError';
  }
}

export async function uploadReportPhoto(
  file: File,
  deviceId: string,
): Promise<string> {
  const blob = await compressImage(file);

  if (!isSupabaseConfigured() || !supabase) {
    const dataUrl = await blobToDataUrl(blob);
    ensureLocalPhotoFits(dataUrl);
    return dataUrl;
  }

  const path = `reports/${deviceId}/${Date.now()}-${file.name.replace(/\s+/g, '-')}`;

  const { error } = await supabase.storage.from('reports').upload(path, blob, {
    cacheControl: '3600',
    upsert: false,
    contentType: file.type || 'application/octet-stream',
  });

  if (error) {
    throw new PhotoUploadError(
      'NETWORK',
      'Fotoğraf yüklenemedi. Lütfen tekrar deneyin.',
      { cause: error },
    );
  }

  const { data } = supabase.storage.from('reports').getPublicUrl(path);
  return data.publicUrl;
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

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () =>
      reject(
        new PhotoUploadError(
          'PROCESSING',
          'Fotoğraf işlenemedi. Lütfen tekrar deneyin.',
        ),
      );
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(blob);
  });
}

function ensureLocalPhotoFits(dataUrl: string) {
  if (typeof window === 'undefined') return;
  const quotaProbeKey = 'hatayariza-photo-quota-probe';
  try {
    window.localStorage.setItem(quotaProbeKey, dataUrl);
    window.localStorage.removeItem(quotaProbeKey);
  } catch (error) {
    window.localStorage.removeItem(quotaProbeKey);
    throw new PhotoUploadError(
      'STORAGE_QUOTA',
      'Fotoğraf bu cihazda saklanamayacak kadar büyük.',
      { cause: error },
    );
  }
}
