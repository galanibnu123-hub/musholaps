import { auth } from './firebase';

export interface CompressedPhoto {
  dataUrl: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  width: number;
  height: number;
  sizeBytes: number;
}

export interface UploadedPhotoResult {
  fileName: string;
  folderName: 'absensi' | 'laporan-progress' | 'laporan-hasil';
  storagePath: string;
  url: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  sizeBytes: number;
  width: number;
  height: number;
}

export async function compressImageToDataUrl(
  source: File | Blob,
  maxDimension = 1440,
  quality = 0.82
): Promise<CompressedPhoto> {
  const objectUrl = URL.createObjectURL(source);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal membaca file gambar.'));
      el.src = objectUrl;
    });

    let targetW = img.naturalWidth;
    let targetH = img.naturalHeight;
    if (targetW > maxDimension || targetH > maxDimension) {
      if (targetW >= targetH) {
        targetH = Math.round((targetH * maxDimension) / targetW);
        targetW = maxDimension;
      } else {
        targetW = Math.round((targetW * maxDimension) / targetH);
        targetH = maxDimension;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser tidak mendukung pemrosesan gambar.');
    }

    ctx.drawImage(img, 0, 0, targetW, targetH);

    const mimeType: 'image/jpeg' = 'image/jpeg';
    const dataUrl = canvas.toDataURL(mimeType, quality);
    const base64Length = dataUrl.length - `data:${mimeType};base64,`.length;
    const approxBytes = Math.round((base64Length * 3) / 4);

    return {
      dataUrl,
      mimeType,
      width: targetW,
      height: targetH,
      sizeBytes: approxBytes,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function uploadPhotoToServer(
  category: 'absensi' | 'progress' | 'hasil',
  label: string,
  photo: CompressedPhoto
): Promise<UploadedPhotoResult> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Anda harus login terlebih dahulu untuk mengunggah foto.');
  }

  const idToken = await currentUser.getIdToken();
  const res = await fetch('/api/uploads', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      category,
      label,
      mimeType: photo.mimeType,
      dataUrl: photo.dataUrl,
    }),
  });

  const payload = (await res.json().catch(() => ({}))) as Partial<UploadedPhotoResult> & {
    error?: string;
  };
  if (!res.ok || !payload.url || !payload.fileName || !payload.storagePath || !payload.folderName) {
    throw new Error(payload.error || 'Gagal menyimpan file foto ke server.');
  }

  return {
    fileName: payload.fileName,
    folderName: payload.folderName,
    storagePath: payload.storagePath,
    url: payload.url,
    mimeType: payload.mimeType || photo.mimeType,
    sizeBytes: payload.sizeBytes || photo.sizeBytes,
    width: photo.width,
    height: photo.height,
  };
}

export async function deletePhotoFromServer(
  category: 'absensi' | 'progress' | 'hasil',
  fileName: string
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !fileName) return;

  try {
    const idToken = await currentUser.getIdToken();
    await fetch(`/api/uploads/${encodeURIComponent(category)}/${encodeURIComponent(fileName)}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
  } catch (err) {
    console.error('Gagal menghapus file fisik foto:', err);
  }
}

export function triggerFileDownload(url: string, fileName: string): void {
  const sep = url.includes('?') ? '&' : '?';
  const a = document.createElement('a');
  a.href = `${url}${sep}download=1`;
  a.download = fileName;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function downloadCsv(filename: string, headers: string[], rows: string[][]): void {
  const escape = (val: string) => {
    const cleaned = String(val ?? '').replace(/\r?\n/g, ' ');
    return `"${cleaned.replace(/"/g, '""')}"`;
  };
  const lines = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))];
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
