import type { SchemaVersion } from './contract.ts'

export const SCHEMA_VERSION = '1.1' satisfies SchemaVersion

/** 버전 값만 검사하며 envelope나 dataset의 유효성을 보증하지 않습니다. */
export function isSupportedSchemaVersion(value: unknown): value is SchemaVersion {
  return value === SCHEMA_VERSION
}
