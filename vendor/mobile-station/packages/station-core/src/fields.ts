/** JSON 형태의 own data 필드만 읽습니다. getter 실행이나 입력 변경을 하지 않습니다. */
export function readFields(value: unknown, required: readonly string[], optional: readonly string[] = []): Record<string, unknown> | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null
  try {
    const descriptors = Object.getOwnPropertyDescriptors(value)
    const names = Reflect.ownKeys(descriptors)
    if (names.some(name => typeof name !== 'string' || ![...required, ...optional].includes(name))) return null
    if (required.some(name => !Object.hasOwn(descriptors, name))) return null
    const fields: Record<string, unknown> = {}
    for (const name of names) {
      if (typeof name !== 'string') return null
      const descriptor = descriptors[name]
      if (!descriptor || !descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) return null
      fields[name] = descriptor.value
    }
    return fields
  } catch {
    return null
  }
}
