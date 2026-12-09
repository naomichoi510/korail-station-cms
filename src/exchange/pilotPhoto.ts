import { browserDecode, inspectRasterFile, sniffRaster, type RasterInspection } from './rasterFile';
import { djnPilotEnabled } from '../cloud/pilotUi';

const SOURCE_LIMIT = 32 * 1024 * 1024;
const SOURCE_PIXELS = 48_000_000;
const MAX_SIDE = 1600;

/** 브라우저에서 EXIF 방향을 적용한 다음 같은 비율로 새 파일을 만듭니다. 원본을 업로드하지 않습니다. */
export async function prepareStationPhoto(file: File, station: string): Promise<RasterInspection> {
  if (station !== 'DJN' || !djnPilotEnabled) return inspectRasterFile(file, browserDecode);
  if (file.size > SOURCE_LIMIT) return { ok: false, problems: ['원본 사진은 32MiB 이하여야 합니다.'] };
  try {
    const info = sniffRaster(new Uint8Array(await file.arrayBuffer()));
    if (!info || info.width * info.height > SOURCE_PIXELS) {
      return { ok: false, problems: ['48MP 이하의 JPG·PNG·WebP 사진을 선택하세요.'] };
    }
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    try {
      const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw Error('canvas');
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', 0.87));
      if (!blob) throw Error('encode');
      return inspectRasterFile(blob, browserDecode);
    } finally { bitmap.close(); }
  } catch {
    return { ok: false, problems: ['사진 방향을 적용하고 최적화할 수 없습니다. 다른 사진 파일을 선택하세요.'] };
  }
}
