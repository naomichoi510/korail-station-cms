import type { DraftEnvelope, StationDatasetContent } from '../../contract';
import type { ObjectIdKind } from '../ids';
import type { PrivateEditorData } from './privateData';

/** envelope 밖 CMS 메타데이터. 계약 unknown-field 금지 때문에 draft와 분리해 저장합니다. */
export interface EditorMeta {
  /** 종류별로 지금까지 발급한 최대 번호. 삭제된 ID 재사용을 막습니다. */
  issuedMax: Record<ObjectIdKind, number>;
  privateEditor?: PrivateEditorData;
}

export interface StationWorkspace {
  draft: DraftEnvelope;
  /** 상대 경로(assets/<id>.<ext>) → 파일 바이트 */
  files: ReadonlyMap<string, Blob>;
  meta: EditorMeta;
}

export type CommandResult<T = StationWorkspace> = { ok: true; value: T } | { ok: false; message: string; references?: string[] };

export const emptyMeta = (): EditorMeta => ({ issuedMax: { F: 0, N: 0, E: 0, D: 0, A: 0 } });

export function ok<T>(value: T): CommandResult<T> {
  return { ok: true, value };
}

export function fail(message: string, references?: string[]): CommandResult<never> {
  return references ? { ok: false, message, references } : { ok: false, message };
}

export type Data = StationDatasetContent;
