# 층 정보 수정 · 지도 SVG 교체 · 층 삭제 도메인 명령

관리자 화면(ui/redesign-01)의 층 메뉴에서 쓰려고 추가함. 사용자 요청(2026-12-08)으로 Claude가 작성, 병합은 개발자 판단.

## 변경 파일
- `src/domain/editor/floors.ts` (새 파일): `renameFloor`, `replaceFloorMap`, `deleteFloor`
- `tests/unit/floors.test.ts` (새 파일): 8개
- 기존 `commands.ts` · 계약 v1.1 · 저장 · ZIP 코드는 바꾸지 않음

## 규칙
- `renameFloor`: 한국어 이름 필수, 같으면 변경 없음, 층 revision 갱신·검증 무효화. 층 번호는 층 ID(`<역>-F<n>`)와 묶여 있어 바꾸지 않음.
- `replaceFloorMap`: 새 floorMap Asset 발급(pending · developmentOnly · 미검증), 이전 Asset·파일은 쓰는 곳이 없으면 삭제. 지점·경로선 좌표는 그대로라 새 viewBox 밖 좌표가 있으면 막고 ID를 돌려줌. 같은 해시면 변경 없음. 축척 값은 유지(층 검증은 무효화).
- `deleteFloor`: 층에 지점이 남아 있으면 막음(기존 deleteNode와 같은 방식). 층 지도 Asset·파일도 함께 정리.
- 원본 평면도 저장은 계약 v1.1에 자리가 없어 포함하지 않음.

## 실행한 명령과 결과
| 명령 | 결과 |
| --- | --- |
| `npm run typecheck` · `npm run lint` | 통과 |
| `npx vitest run` | 109개 통과 (기존 101 + 새 8) |
| `npx playwright test` | 8개 통과 |
| `npm run build` | 통과 |
| `npm run verify:contract` | 통과 |
