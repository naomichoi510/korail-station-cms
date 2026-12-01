# E단계 작업 기록 — 공통 엔진 전 합성 fixture 경로 미리보기

작성 2026-12-01 · 계약 1.1

가이드 E단계 중 "공통 엔진 전 합성 fixture 시안"을 구현했습니다. "제공 후 실제 validator/engine/단계/Geometry 동일 결과 검사"는 공통 모듈이 아직 없어 하지 않았습니다.

## 구현 내용

| 항목 | 내용 |
| --- | --- |
| 화면 전환 | 상단 「편집 / 경로 미리보기」. 미리보기에서는 지도 편집(지점 추가·끌기·구간 잇기)이 꺼짐 |
| 사례 목록 | `contract/v1.1/route-fixtures.json` 8건(shortest·avoidStairs·stepFree 성공, same-node·closed-lift·unknown-qr·inactive-qr·missing-distance 실패). 1.1·result-projection-v1이 아니면 불러오지 않음 |
| 경로 탐색 없음 | CMS는 경로를 찾지 않습니다. fixture의 기대 edge 배열을 그대로 표시만 하며, 정적 감사 범위(ROUTING_RULES §fixture)로 연결 순서·출발 QR 지점·목적지 지점·open 상태·프로필(계단/에스컬레이터/stepFree)·거리 합=fixture 비용만 대조 |
| 안전한 실패 | 초안을 고쳐 fixture와 맞지 않으면 경로를 표시하지 않고 이유를 보여 줌("미리보기 불가"). 기대 실패 사례는 고정 안내 문구+"가까운 역무원에게 도움을 요청해 주세요", 오류 코드 표시, 다른 경로·데모로 대체하지 않음. patch는 "가정: …"으로 설명 |
| 단계 표시 | 방향성 구간 1개 = 1단계. 제목·층·종류·거리, 사진(정상 로딩 시에만 화살표, photoRevision 일치 시), 한/영 안내 문구, 층 이동 단계 표시. 사진·설명·제목·문구가 비면 "미완성 시안"으로 표시하고 성공 단계로 보지 않음 |
| 지도 | 경로 구간을 굵게+번호, 나머지 흐리게. 경로가 지나는 층 버튼으로 전환, 단계 클릭 시 해당 층·구간 강조. 층간 연결은 한 선으로 그리지 않음 |
| 표시 문구 | "합성 fixture 시안 (공통 경로 엔진 아님) · 미검증 TEST 합성 데이터 · 합성 비용 · draft-preview 전용 · 운영(operational) 안내에서는 TEST·개발용 데이터 차단" |
| 실제 역(DJN 등) | 공통 엔진 제공 전에는 미리보기를 제공하지 않는다고 안내(자체 경로 탐색 미구현). TEST fixture를 다른 역에 적용하지 않음 |

## 실행한 명령과 결과

| 명령 | 결과 |
| --- | --- |
| `npm run typecheck` | 통과 |
| `npm run lint` | 통과 |
| `npm test` | 9개 파일 99개 통과 (미리보기 13개 추가: fixture 형식, 성공 3건 단계·비용·층, 실패 5건 코드, patch 설명, 초안 변경 시 불일치(계단·거리·구간 삭제), 다른 역 거부, 사진 누락 미완성) |
| `npm run test:e2e` | 6개 통과 (E단계: 사례 8개, stepFree 4단계·26m·사진, 1층 강조 2구간·번호, 4단계 선택 시 2층 전환, closed-lift 안전한 실패, 편집에서 TEST-E006을 계단으로 바꾸면 avoidStairs 미리보기 불가, DJN은 엔진 전 미제공) |
| `npm run build` | 통과 |
| `npm run verify:contract` | 통과 (계약 패키지 변경 없음) |
| `npm run build:preview` | 단일 HTML, file://에서 미리보기 동작·페이지 오류 없음 확인 |

## 실행하지 않은 것 / 남은 것

- 공통 ValidateDataset·FindRoute·BuildGuideSteps·BuildRouteGeometry와의 동일 결과 대조: 공통 모듈 제공 후.
- 출발 QR 대신 지점 직접 선택(draft-preview 전용) 화면: fixture에 해당 사례가 없어 만들지 않음.
- 도착 사진·출발 사진 표시: TEST 초안의 해당 필드 편집 화면(C단계 후속)과 함께.
