# A단계 작업 기록 — 기반 구성·PC 화면 골격·좌표 기술 검토

작성 2026-12-01 · 계약 1.1

## 결정 사항 (사용자 확인)

- 기존 CMS 프로젝트 없음 → 신규 저장소 `korail-station-cms`.
- 대전역 Station ID `DJN`, 3층(`DJN-F3`) 평면도만 사용, 약도는 3층 내부 경로만.
- 구간 거리는 수동 입력하지 않고 평면도 축척으로 자동 계산(B·C단계). 축척 근거: 3층 평면도 도면(A3 출력 1:1000 환산)과 Figma 지도 대조, metersPerUnit ≈ 0.133. 근거 도면 PDF는 내부 자료이므로 저장소에 넣지 않음.
- 관리자 화면 우선순위: 평면도 등록 → 지점 추가 → 구간 잇기 → 사진 넣기 → 저장·ZIP → 미리보기 → 출구·안내 정보.

## 구현 내용

| 항목 | 내용 |
| --- | --- |
| 프로젝트 | Vite 8 + React 19 + TypeScript 6.0.3 strict (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) + 일반 CSS |
| 계약 배치 | `contract/v1.1/`에 승인 패키지 31개 파일을 바이트 그대로 복사(SHA-256 전수 비교 일치) |
| 계약 타입 | `src/contract/index.ts`에서 `types.ts`/`routing.types.ts`/`fixture.types.ts` 재수출 |
| 좌표 | `src/domain/coords/viewport.ts`: 지도(viewBox)↔화면 변환, 커서 기준 확대, 이동, 맞춤, 저장 정밀도(소수 둘째 자리, CMS 정책), 범위 검사 |
| SVG 루트 | `src/domain/svg/svgRoot.ts`: viewBox·width/height 쌍 규칙(DATA_SCHEMA §5)과 Floor/Asset 정합 판정. 위험 요소·바이트 검사는 D단계 |
| 화면 | 헤더(역사·TEST 표시), 층 목록, 평면도+편집 오버레이(읽기 전용 지점·구간 표시), 선택 지점 속성, 상태줄(커서 지도 좌표) |
| 지도 조작 | 휠(커서 기준) 확대/축소, 드래그 이동, 버튼(+, −, 맞춤), 키보드(+/−/0/화살표/Esc) |
| 안전 규칙 | 평면도는 `<img>`로만 표시. ESLint로 `innerHTML`/`outerHTML`/`localeCompare` 차단 |

## 실행한 명령과 결과

| 명령 | 결과 |
| --- | --- |
| `npm run verify:contract` | 통과. 타입 검사 TypeScript 6.0.3 passed, 부정 타입 사례 19개, 경계 사례 262개, openP0 0, technicalApproval approved, operationalApproval not-approved |
| `npm run typecheck` | 통과 (앱 strict + 테스트/설정) |
| `npm run lint` | 통과 (경고 0) |
| `npm test` | 3개 파일 31개 테스트 통과 |
| `npm run test:e2e` | 2개 통과 (로컬 Google Chrome) |
| `npm run build` | 통과 |

단위 테스트 범위: 좌표 왕복(음수 minX/minY 포함), 커서 기준 확대 시 지도 지점 고정, 배율 한계, 맞춤, 확대/이동 상태와 무관한 저장 좌표, 정밀도, 계약 `svgCases` 18개 대조, 대전역 3층 SVG 루트 값, TEST 초안의 개발 전용·미검증 상태와 층/평면도/노드 범위 정합.

E2E 범위: TEST 평면도 표시, 지점 선택 후 휠·버튼·드래그 조작 뒤에도 좌표 불변, 층 전환, 키보드 확대/이동/맞춤.

## 대전역 3층 SVG 검사 (사용자 제공 파일, 저장소 미포함)

- 루트: `viewBox="0 0 1400 680"`, `width="1400"`, `height="680"` → v1.1 크기 쌍·viewBox 규칙 충족.
- 요소: `rect` 70개, `path` 65개만 존재. script·foreignObject·이벤트 속성·href·url() 참조 없음. 글자는 모두 윤곽선(path)으로 변환됨.
- Figma 화면 시안의 현재 위치 마커와 A/B 표시는 포함되지 않음을 렌더링으로 확인.
- 실제 등록은 B단계 평면도 가져오기 기능으로 수행합니다.

## 미실행·미구현

- 노드·구간 편집, ID 발급, 참조 검사(B), 사진·revision·repository 저장(C), ZIP·파일 보안 검사(D), 미리보기(E): 미구현.
- 공통 validator/엔진 미제공으로 TEST 초안은 검증되지 않은 표시용 초안으로만 사용.
- 원격 저장소 생성: 세션 권한으로 GitHub 새 저장소 생성이 차단되어 미실행. 사용자가 생성한 뒤 푸시 예정.
