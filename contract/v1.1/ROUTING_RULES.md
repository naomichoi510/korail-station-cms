# 공통 함수·경로 탐색 계약 1.1

schemaVersion='1.1'. routing.types.ts는 선언이며 구현 엔진/validator는 없습니다. CMS와 모바일은 추후 동일한 공통 모듈 버전 및 fixture를 사용합니다. 기술 계약 승인과 실제 운영 승인은 별개입니다.

## 검증 경계

- ValidateDataset(input,files,draft-import|publication-check)는 DraftEnvelope 1.1만 받습니다. 구조·참조·파일 오류는 ok=false/비어 있지 않은 issues입니다.
- 구조 정상인 미완성 초안은 ok=true/structurallyValid=true이며 공개 문구·역할·자료 승인 등 부족은 report.publicationReady=false와 issues로 보고합니다. 저장 가능한 초안의 빈 roles/목적지 목록을 구조 오류로 바꾸지 않습니다.
- publication-check는 제출 후보 전체 검사입니다. 포함된 pending 파일/미검증/개발용 객체를 자동 제외하지 않습니다. inactive QR도 검증 의무를 면제하지 않습니다. 준비 통과는 게시 권한이 아닙니다.
- ValidatePublishedDataset은 별도 published 1.1 소비 검증입니다. 공개 조건 부족은 not-approved 등 실패이며 성공 보고서 두 상태는 true입니다. PublicationReader의 타입·JSON 자기 선언만으로 신뢰하지 않습니다.
- 검증기는 입력과 분리·재귀 동결된 Validated snapshot을 생성해야 합니다. readonly 타입과 as 캐스팅만으로 런타임 검증·불변성이 성립하지 않습니다. 변경은 새 revision을 재검증합니다.

## 그래프·버전

1. resolveQrLocation은 origin 한 개·QR 문법/고유성/별칭·역/노드·active를 검사합니다. unknown QR=invalid-query, inactive=inactive-origin입니다. node 직접 선택은 draft-preview 전용입니다. 위치를 실제로 확인했다는 증명은 아닙니다.
2. findRoute는 directed graph의 양수 m 비용 Dijkstra를 후속 구현합니다. shortest는 가능한 이동 수단, avoidStairs는 stairs 제외, stepFree는 stairs/escalator 제외 및 모든 구간 stepFree=true입니다. closed/unknown 제외, 휠체어 가능은 별도 현장 검증입니다. 엘리베이터 필수/최단시간으로 표현하지 않습니다.
3. null 거리는 제외합니다. 유효 비용 경로가 없고 다른 조건은 충족하면서 누락 비용만 채우면 연결 가능할 때 missing-cost, 그 외 no-route입니다. 0/음수/비정상 비용은 구조 오류입니다.
4. 내부 비용은 0.001m 정수 단위입니다. 단일 값·경로 합이 안전 정수 범위를 넘거나 정밀도가 초과하면 거부하며 반올림/epsilon을 하지 않습니다. 표시/저장 단위는 m입니다. 정수 합이 같으면 전체 edge ID 배열의 ASCII 사전식 순서, 공통 접두가 같으면 짧은 배열을 우선합니다. localeCompare/입력 순서에 의존하지 않습니다.
5. RoutePath는 현재 draftRevision만 또는 publicationVersion만 가집니다. engineVersion도 일치해야 합니다. station/origin/destination/node/edge/방향/순서/프로필/비용을 build에서 재검사합니다. 버전 불일치 시 최신 데이터로 자동 대체하지 않습니다.
6. draft-preview는 미검증 TEST 및 합성 비용을 명시적으로 표시합니다. operational은 신뢰된 published·일치 버전·비개발용/현장 확인/필수 파일 사용 승인/검증된 survey 또는 scaledMap 근거와 최신 통제를 요구합니다. 통제 공급자가 없으면 closure-status-unavailable로 중단합니다.
7. same-node는 오류이며 실제 도착 확인이 아닙니다. 실패 시 기존 복구/일반 역무원 도움으로 처리하고 다른 데모·임의 출발점으로 대체하지 않습니다.

## BuildGuideSteps와 BuildRouteGeometry

- 방향성 edge 하나=단계 하나입니다. step ID는 동일 버전/edge에 안정적이며 source edge를 보존합니다. 자동 좌우·직진 병합·다중 사진은 초기 범위가 아닙니다.
- BuildGuideSteps는 모든 모드에서 필수 사진 null이면 guide-incomplete입니다. CMS는 저장된 raw EdgeGuide를 미완성 시안으로 표시할 수 있지만 이것을 성공 GuideStep으로 반환하지 않습니다. 성공 GuideStep.guide.photo는 타입상 non-null입니다.
- PhotoRef가 있는데 파일/Asset이 없거나 revision이 다르면 asset-unavailable입니다. 필수 title/instruction/requiredPhoto/alt가 부족하면 guide-incomplete이며 운영 검증/사용 승인 부족은 기존 not-approved 조건도 검사합니다. 단계별 오류 우선순위 표를 적용합니다.
- 화살표는 성공 로딩된 원본 비율의 사진에만 표시합니다. 독립 direction과 혼동하지 않고 문구를 유일한 이동 지시로 보완합니다. AssetResolver는 URL만 반환하며 PhotoRef.alt가 원본입니다.
- BuildRouteGeometry는 경로에 필요한 모든 층의 지도·viewBox·좌표 정합성이 있어야 성공합니다. 하나라도 지도/좌표계가 없으면 asset-unavailable/asset.map으로 전체 실패합니다. 부분 목록을 전체 성공으로 반환하지 않습니다.
- geometry의 층별 edge 방문 순서를 보존하고 층간 연결을 한 선으로 만들지 않습니다. 지도나 경로선을 창작하지 않습니다.
- Geometry 실패는 별도 FindRoute 및 유효한 사진 GuideSteps 성공을 자동으로 무효화하지 않습니다. UI는 ‘약도 제공 불가’와 사진 안내를 구분할 수 있습니다. 순수 Geometry 함수가 운영 접근 권한을 부여하는 것은 아닙니다.

## ErrorCode 선택 우선순위

먼저 해당 함수가 안전하게 검사 가능한 단계별 조건을 수집하고 가장 앞선 실패 단계의 고정 순위를 적용합니다. 뒤 단계 검사 결과로 앞 실패를 덮어쓰지 않습니다. 검증이 안 된 원본 구조를 억지로 탐색해 모든 오류를 모으지 않습니다.

| 단계 | 같은 단계의 ErrorCode 우선순위(왼쪽 먼저) |
| --- | --- |
| 1 structure | invalid-schema → invalid-reference |
| 2 query | invalid-query |
| 3 access | version-unavailable → not-approved → closure-status-unavailable |
| 4 origin | inactive-origin |
| 5 same-node | same-node |
| 6 routing | missing-cost → no-route |
| 7 presentation | asset-unavailable → guide-incomplete |

이 표는 오류가 실제로 성립한 경우의 선택 순서입니다. missing-cost 성립 조건을 만족하지 않으면 no-route 대신 반환하지 않습니다. query의 잘못된 QR과 inactive QR은 구분합니다. 파일 참조 오류를 원본 validator가 발견하면 invalid-reference이고, build/미디어 소비 경계에서 파일 부재·stale 참조가 발견되면 asset-unavailable입니다. 빈 초안의 게시 미준비는 ValidateDataset 실패가 아니라 report의 error Issue일 수 있습니다.

## 안정적 Issue.code 목록

routing.types.ts의 IssueCode는 아래 닫힌 목록입니다. 필요 시 계약 버전을 관리하며 추가합니다. 임의 오류 문구/라이브러리 메시지를 code로 쓰지 않습니다.

| 실패 영역 / 게시 미준비 영역 | Issue.code |
| --- | --- |
| invalid-schema | `schema.version`, `schema.envelope`, `schema.required`, `schema.type`, `schema.unknown-field`, `id.syntax`, `id.duplicate`, `value.range`, `value.precision`, `date.invalid`, `media.mime`, `media.dimensions`, `media.svg`, `file.path`, `file.hash`, `file.length`, `geometry.invalid` |
| invalid-reference | `ref.missing`, `ref.station`, `ref.kind`, `ref.reverse`, `ref.revision` |
| invalid-query | `query.invalid`, `query.origin-count`, `query.origin-unknown`, `query.destination-unknown`, `query.profile`, `query.direct-node` |
| version-unavailable | `version.snapshot`, `version.engine` |
| not-approved | `approval.trust`, `approval.development`, `approval.verification`, `approval.usage`, `approval.evidence`, `approval.role`, `approval.target-empty`, `approval.text`, `approval.cost` |
| closure-status-unavailable | `closure.unavailable` |
| inactive-origin | `origin.inactive` |
| same-node | `route.same-node` |
| missing-cost | `route.missing-cost` |
| no-route | `route.no-route` |
| asset-unavailable | `asset.missing`, `asset.revision`, `asset.map` |
| guide-incomplete | `guide.photo-missing`, `guide.text-missing` |

schema.*는 버전/envelope/필수키/타입/알 수 없는 키, id.*는 문법/중복, value.*는 수치 범위·정밀도, ref.*는 존재/역/종류/역방향/revision, approval.*는 신뢰/개발용/현장 확인/사용 승인/근거/역할/목적지 목록/문구/비용 출처 문제를 뜻합니다. 사진 alt는 approval.text 또는 guide.text-missing이며 존재하지 않는 alt를 만들지 않습니다.

Issue.path는 RFC 6901 JSON Pointer입니다. 루트는 빈 문자열, ~는 ~0, /는 ~1로 이스케이프합니다. 계약 필드/배열 인덱스 경로는 ASCII이고 알 수 없는 외부 키는 부모 경로로 보고하여 키/비밀 값을 반사하지 않습니다. recordId에는 검증된 ASCII ID만 넣으며 없으면 생략합니다.

같은 단계의 Issue는 (code,path,recordId 또는 빈 문자열)의 ASCII 사전식 오름차순으로 정렬합니다. ErrorCode 선택 우선순위와 Issue 정렬은 별개입니다. 동일 세 키의 중복 Issue는 합치고 severity가 다르면 error를 유지합니다. JSON 객체/배열 입력 순서나 최초 발견 오류로 결과를 정하지 않습니다. 서로 다른 단계는 위 단계 순서로 묶고 내부를 정렬합니다. message는 안전한 설명이며 query/원문 파일/Secret/개인정보를 반사하지 않습니다.

## fixture와 책임

route-fixtures.json은 schemaVersion='1.1', expectationFormat=result-projection-v1입니다. expected는 실제 Result 전체가 아니라 성공(actual.ok,value.edgeIds,value.cost) 또는 실패(actual.ok,error.code)의 부분 비교입니다. 기존 8개 query/patch/expected는 유지합니다. 성공 비용 15/17/26m는 합성값입니다.

각 patch는 독립 복사본에 적용하고 재검증합니다. 실제 변경 검증/승인 유지 수단으로 사용하지 않습니다. 엔진 제공 전 정적 감사는 주어진 성공 경로의 연결·프로필·비용만 대조하며 Dijkstra/최적성/실패 함수 반환을 시험하지 않습니다. 전체 RoutePath/GuideStep/FloorGeometry 자동 테스트는 5-1B 및 후속 엔진 구현 단계에서 추가합니다.

validation/contract-fixtures.json은 ID·문구·SVG·날짜·오류·미완성 정책의 명세 대조 사례입니다. Python 참고 대조 결과와 실제 TypeScript 공통 함수의 테스트 결과를 구분합니다.

공개 경로는 진행 중 버전을 고정하고 최신 통제는 별도 재확인합니다. 동적 URL/새로고침/도움 복귀/재스캔·탭 복구·실제 loader/권한/발행은 후속 통합입니다. 단순 QR 열기로 목적지·현재 위치·도착을 추정하지 않습니다. 기존 데모와 서비스 모드를 보존합니다.
