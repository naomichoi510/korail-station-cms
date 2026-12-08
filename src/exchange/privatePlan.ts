import type { PrivatePlan } from '../domain/editor/privateData';
import { sha256Hex } from '../lib/sha256';
import { inspectRasterFile, browserDecode } from './rasterFile';

const MAX_PDF = 32 * 1024 * 1024;

/** PDF는 열지 않고 내려받기 전용으로 보관합니다. 이미지 파일은 형식과 디코딩을 검증합니다. */
export async function readPrivatePlan(file: File): Promise<PrivatePlan> {
  if (!file.size || file.size > MAX_PDF) throw Error('빈 파일 또는 32MB를 넘는 원본 평면도는 등록할 수 없습니다.');
  if (/\.pdf$/i.test(file.name)) {
    const signature = await file.slice(0, 8).text();
    const trailer = await file.slice(-1024).text();
    if (!/^%PDF-[12]\.\d$/.test(signature) || !/%%EOF\s*$/.test(trailer)) throw Error('PDF 파일 형식을 확인하세요.');
    return { name: file.name, contentHash: await sha256Hex(new Uint8Array(await file.arrayBuffer())), bytes: file.slice(0, file.size, 'application/pdf') };
  }
  if (!/\.(png|jpe?g|webp)$/i.test(file.name)) throw Error('PDF, PNG, JPG 또는 WebP를 선택하세요.');
  const result = await inspectRasterFile(file, browserDecode);
  if (!result.ok) throw Error(result.problems.join(' '));
  return { name: file.name, contentHash: result.contentHash, bytes: new Blob([Uint8Array.from(result.bytes)], { type: result.mimeType }) };
}
