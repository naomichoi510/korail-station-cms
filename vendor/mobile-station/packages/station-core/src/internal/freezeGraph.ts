/** 검사를 통과한 내부 사본에 재귀 동결만 적용합니다. 브랜드/권한을 생성하지 않습니다. */
export function freezeGraph(root: object): void {
  const pending: object[] = [root]
  const seen = new WeakSet<object>()
  while (pending.length > 0) {
    const row = pending.pop()!
    if (seen.has(row)) continue
    seen.add(row)
    // 구조 파서가 만든 own data 필드만 가진 사본이며 getter/원본 참조는 없습니다.
    for (const child of Object.values(row)) {
      if (child !== null && typeof child === 'object') pending.push(child)
    }
    Object.freeze(row)
  }
}
