import { Inflate } from 'fflate';

/**
 * 안전한 ZIP 읽기 (가져오기 경계). 중앙 디렉터리를 직접 읽어 선언 정보를 검사하고,
 * 압축 해제 중 실제 바이트 수를 세어 한도를 넘으면 중단합니다(선언 크기 불신).
 * 지원: 저장(0)·deflate(8), 암호화·ZIP64·분할 ZIP 미지원(거부).
 */
export interface ZipLimits {
  maxEntries: number;
  maxTotalBytes: number;
  /** 경로별 최대 해제 크기 */
  maxEntryBytes: (path: string) => number;
}

export const DEFAULT_LIMITS: ZipLimits = {
  maxEntries: 1000,
  maxTotalBytes: 200 * 1024 * 1024,
  maxEntryBytes: (p) => (p === 'station.json' ? 5 * 1024 * 1024 : p.endsWith('.svg') ? 5 * 1024 * 1024 : 10 * 1024 * 1024),
};

export type ZipReadResult = { ok: true; files: Map<string, Uint8Array> } | { ok: false; problems: string[] };

const SAFE_PATH = /^(station\.json|assets\/[A-Za-z0-9][A-Za-z0-9._-]{0,127})$/;

export function checkEntryPath(name: string): string | null {
  if (name === '') return '빈 경로';
  if (name.includes('\\')) return `역슬래시 경로: ${name}`;
  if (name.startsWith('/') || /^[A-Za-z]:/.test(name)) return `절대 경로: ${name}`;
  if (name.split('/').some((s) => s === '..' || s === '.')) return `상위/현재 폴더 경로: ${name}`;
  if ([...name].some((c) => c.charCodeAt(0) < 0x20 || c.charCodeAt(0) === 0x7f)) return `제어 문자 경로`;
  if (name === 'assets/') return null; // 폴더 엔트리
  if (!SAFE_PATH.test(name)) return `허용하지 않는 경로: ${name}`;
  return null;
}

export function readZipSafely(zip: Uint8Array, limits: ZipLimits = DEFAULT_LIMITS): ZipReadResult {
  const dv = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const problems: string[] = [];
  // End of central directory (뒤에서 검색, 주석 최대 65535)
  let eocd = -1;
  for (let i = zip.length - 22; i >= Math.max(0, zip.length - 22 - 65535); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return { ok: false, problems: ['ZIP 파일이 아니거나 손상되었습니다.'] };
  const disk = dv.getUint16(eocd + 4, true);
  const count = dv.getUint16(eocd + 10, true);
  const cdSize = dv.getUint32(eocd + 12, true);
  const cdOffset = dv.getUint32(eocd + 16, true);
  if (disk !== 0 || count === 0xffff || cdOffset === 0xffffffff) return { ok: false, problems: ['분할 ZIP/ZIP64는 지원하지 않습니다.'] };
  if (count > limits.maxEntries) return { ok: false, problems: [`파일 수가 ${limits.maxEntries}개를 넘습니다.`] };
  if (cdOffset + cdSize > eocd) return { ok: false, problems: ['ZIP 중앙 디렉터리가 손상되었습니다.'] };

  const files = new Map<string, Uint8Array>();
  const seenLower = new Set<string>();
  let total = 0;
  let p = cdOffset;
  for (let n = 0; n < count; n++) {
    if (p + 46 > zip.length || dv.getUint32(p, true) !== 0x02014b50) return { ok: false, problems: ['ZIP 중앙 디렉터리가 손상되었습니다.'] };
    const versionMadeBy = dv.getUint16(p + 4, true);
    const flags = dv.getUint16(p + 8, true);
    const method = dv.getUint16(p + 10, true);
    const crc = dv.getUint32(p + 16, true);
    const compSize = dv.getUint32(p + 20, true);
    const size = dv.getUint32(p + 24, true);
    const nameLen = dv.getUint16(p + 28, true);
    const extraLen = dv.getUint16(p + 30, true);
    const commentLen = dv.getUint16(p + 32, true);
    const extAttr = dv.getUint32(p + 38, true);
    const localOff = dv.getUint32(p + 42, true);
    const nameBytes = zip.subarray(p + 46, p + 46 + nameLen);
    p += 46 + nameLen + extraLen + commentLen;

    let name: string;
    try {
      name = new TextDecoder('utf-8', { fatal: true }).decode(nameBytes);
    } catch {
      problems.push('경로 이름이 UTF-8이 아닙니다.');
      continue;
    }
    const pathProblem = checkEntryPath(name);
    if (pathProblem) {
      problems.push(pathProblem);
      continue;
    }
    const isUnix = versionMadeBy >> 8 === 3;
    const mode = extAttr >>> 16;
    if (isUnix && (mode & 0o170000) === 0o120000) {
      problems.push(`심볼릭 링크: ${name}`);
      continue;
    }
    if (name.endsWith('/')) continue; // 폴더
    if (flags & 0x1) {
      problems.push(`암호화된 파일: ${name}`);
      continue;
    }
    if (method !== 0 && method !== 8) {
      problems.push(`지원하지 않는 압축 방식: ${name}`);
      continue;
    }
    const lower = name.toLowerCase();
    if (seenLower.has(lower)) {
      problems.push(`중복 경로: ${name}`);
      continue;
    }
    seenLower.add(lower);
    const max = limits.maxEntryBytes(name);
    if (size > max) {
      problems.push(`파일이 너무 큽니다: ${name}`);
      continue;
    }
    // 로컬 헤더
    if (localOff + 30 > zip.length || dv.getUint32(localOff, true) !== 0x04034b50) {
      problems.push(`손상된 항목: ${name}`);
      continue;
    }
    const lNameLen = dv.getUint16(localOff + 26, true);
    const lExtraLen = dv.getUint16(localOff + 28, true);
    const lName = zip.subarray(localOff + 30, localOff + 30 + lNameLen);
    if (lName.length !== nameBytes.length || lName.some((b, i) => b !== nameBytes[i])) {
      problems.push(`로컬/중앙 경로 불일치: ${name}`);
      continue;
    }
    const start = localOff + 30 + lNameLen + lExtraLen;
    if (start + compSize > cdOffset) {
      problems.push(`손상된 항목: ${name}`);
      continue;
    }
    const data = zip.subarray(start, start + compSize);
    const out = method === 0 ? (compSize === size ? data.slice() : null) : inflateLimited(data, Math.min(max, limits.maxTotalBytes - total));
    if (!out) {
      problems.push(method === 0 ? `손상된 항목: ${name}` : `압축 해제 한도 초과 또는 손상: ${name}`);
      continue;
    }
    if (out.length !== size || crc32(out) !== crc) {
      problems.push(`CRC/크기 불일치(손상): ${name}`);
      continue;
    }
    total += out.length;
    if (total > limits.maxTotalBytes) return { ok: false, problems: ['압축 해제 총량이 한도를 넘습니다.'] };
    files.set(name, out);
  }
  if (problems.length) return { ok: false, problems };
  return { ok: true, files };
}

function inflateLimited(data: Uint8Array, limit: number): Uint8Array | null {
  const chunks: Uint8Array[] = [];
  let size = 0;
  let over = false;
  const inf = new Inflate((chunk) => {
    size += chunk.length;
    if (size > limit) over = true;
    else chunks.push(chunk);
  });
  try {
    for (let i = 0; i < data.length && !over; i += 4096) inf.push(data.subarray(i, Math.min(data.length, i + 4096)), i + 4096 >= data.length);
  } catch {
    return null;
  }
  if (over) return null;
  const out = new Uint8Array(size);
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.length;
  }
  return out;
}

let CRC_TABLE: Uint32Array | null = null;
export function crc32(data: Uint8Array): number {
  if (!CRC_TABLE) {
    CRC_TABLE = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      CRC_TABLE[i] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
