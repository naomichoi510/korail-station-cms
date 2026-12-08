import type { Point, ViewBox } from './contract.ts'
import { readFields } from './fields.ts'

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

export function isPositiveNumber(value: unknown): value is number {
  return isFiniteNumber(value) && value > 0
}

export function isInteger(value: unknown): value is number {
  return isFiniteNumber(value) && Number.isInteger(value)
}

export function isNonNegativeInteger(value: unknown): value is number {
  return isInteger(value) && value >= 0
}

export function isPositiveInteger(value: unknown): value is number {
  return isInteger(value) && value > 0
}

export function isSafeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value)
}

export function isPoint(value: unknown): value is Point {
  const fields = readFields(value, ['x', 'y'])
  return fields !== null && isFiniteNumber(fields.x) && isFiniteNumber(fields.y)
}

export function isViewBox(value: unknown): value is ViewBox {
  const fields = readFields(value, ['minX', 'minY', 'width', 'height'])
  return fields !== null && isFiniteNumber(fields.minX) && isFiniteNumber(fields.minY)
    && isPositiveNumber(fields.width) && isPositiveNumber(fields.height)
}

/** number의 십진 표현을 정확히 0.001m 정수로 변환합니다. 실패는 null입니다. */
export function toDistanceUnits(value: unknown): number | null {
  if (!isPositiveNumber(value)) return null
  const [coefficient, exponentText = '0'] = value.toString().split('e')
  if (coefficient === undefined) return null
  const [whole, fraction = ''] = coefficient.split('.')
  if (whole === undefined) return null
  const digits = BigInt(whole + fraction)
  const shift = 3 + Number(exponentText) - fraction.length
  let units: bigint
  if (shift >= 0) {
    units = digits * 10n ** BigInt(shift)
  } else {
    const divisor = 10n ** BigInt(-shift)
    if (digits % divisor !== 0n) return null
    units = digits / divisor
  }
  return units > 0n && units <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(units) : null
}

export function isDistanceCost(value: unknown): value is number {
  return toDistanceUnits(value) !== null
}
