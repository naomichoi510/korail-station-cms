export type StationObjectKind = 'F' | 'N' | 'E' | 'D' | 'A'

const stationPattern = /^[A-Z][A-Z0-9]{0,15}$/u
const objectPattern = /^[A-Z][A-Z0-9]{0,15}-[FNEDA][0-9]{1,12}$/u
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u
const qrPattern = /^[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+$/u

/** JavaScript의 $가 마지막 줄바꿈 앞에서도 맞는 경우를 전체 일치로 거부합니다. */
function matches(value: unknown, pattern: RegExp, maxLength: number): value is string {
  return typeof value === 'string' && value.length <= maxLength && pattern.exec(value)?.[0] === value
}

export function isStationId(value: unknown): value is string {
  return matches(value, stationPattern, 16)
}

/** 형식·종류·주어진 역사 접두만 검사합니다. 레코드 존재/중복은 검사하지 않습니다. */
export function isStationObjectId(value: unknown, stationId: unknown, kind: StationObjectKind): value is string {
  return isStationId(stationId) && matches(value, objectPattern, 30)
    && ['F', 'N', 'E', 'D', 'A'].includes(kind) && value.startsWith(`${stationId}-${kind}`)
}

export function isFloorId(value: unknown, stationId: unknown): value is string {
  return isStationObjectId(value, stationId, 'F')
}

export function isNodeId(value: unknown, stationId: unknown): value is string {
  return isStationObjectId(value, stationId, 'N')
}

export function isEdgeId(value: unknown, stationId: unknown): value is string {
  return isStationObjectId(value, stationId, 'E')
}

export function isDestinationId(value: unknown, stationId: unknown): value is string {
  return isStationObjectId(value, stationId, 'D')
}

export function isAssetId(value: unknown, stationId: unknown): value is string {
  return isStationObjectId(value, stationId, 'A')
}

/** Category/NavigationEntry/legacyMobileDestinationId에 동일하게 적용합니다. */
export function isSlugId(value: unknown): value is string {
  return matches(value, slugPattern, 64)
}

export function isQrId(value: unknown): value is string {
  return matches(value, qrPattern, 64)
}

/** 별칭의 등록·충돌 여부를 승인하는 함수가 아닙니다. */
export function isLegacyQrAlias(value: unknown): value is string {
  return isQrId(value)
}
