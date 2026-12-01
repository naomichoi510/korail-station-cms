# P0 기술 계약 결정 기록 — 1.1

결정일 2026-11-29 · 근거: 사용자 5-1A-4 명시 지시. 사용자 보고에 따라 CMS 담당자는 모바일·공통 엔진 담당자의 기술 결정을 따릅니다. 사용자 제공 OPEN 규칙을 채택하고, 필요한 정규식·한도·우선순위·목록은 이번 통합 담당 작업에서 구체화했습니다. 실제 사람의 이름·서명을 만들지 않습니다.

**기술 계약: 승인. OPEN-01~06: 모두 해소. schemaVersion='1.1'.**

현장 검증·실사진 사용 권한·운영 게시·공개 배포: **별도 미승인**. 검증 위치/운영 경로/실사진은 0개이며 TEST는 계속 developmentOnly/unverified/synthetic/pending입니다. 이 문서의 승인으로 그 상태를 바꾸지 않습니다.

## D01~D07 유지

| 결정 | 채택 내용과 이유 | 영향/검증 |
| --- | --- | --- |
| D01 | 기존 모바일 QR 문법/URL·별칭과 QR/node 분리 유지 | ID 표·경계 fixture·참조 검사 |
| D02 | contentHash=바이트 해시, revision=검토 내용. 메타데이터/사진 변경 무효화, 동일 내용의 승인 기록은 revision과 분리 | Asset/PhotoRef/Arrow 검사·자산 바이트 보존 |
| D03 | draft-import/publication-check는 draft, 별도 published 소비 검증. Result 중첩·실패 Issue 필수 | 타입·스키마/정적 대조. 실제 함수는 없음 |
| D04 | 제출 후보 전체 게시 준비 검사, 미준비 자동 제외 금지, 게시 권한 분리 | 공개 필드·역할·사용 승인 규칙 대조 |
| D05 | 기존 8개 fixture 부분 projection, 독립 patch | fixture 구조와 지정 경로만 정적 대조 |
| D06 | 불변 snapshot·버전 결합·0.001m 정수 비용·전체 edge 배열 ASCII 동률 | readonly/버전 타입 사례·명세 대조 |
| D07 | 종류별 MIME/크기·PhotoRef.alt 단일 원본·필수 guidePhoto/선택 사진 | 자산 15개·문서/타입·샘플 검사 |

## OPEN-01 — 해소: ID

- Station=[A-Z][A-Z0-9]{0,15}, 객체는 정확한 stationId-F/N/E/D/A와 숫자 1~12자리입니다. 객체 전체 최대 30자, slug 1~64자, QR 기존 문법/최대 64자입니다. 앞자리 0은 보존하며 자동 정규화하지 않습니다.
- 숫자 suffix 범위·slug 최대 길이는 무제한 입력을 피하고 현재 TEST/기존 IA를 보존하도록 구체화한 기술 결정입니다. 데이터 실제 수량/시설 번호가 아닙니다.
- collection 내부 ID와 QR canonical/별칭 전체의 중복 및 다른 역 접두·참조를 거부합니다. 정확한 정규식/예시는 DATA_SCHEMA §1입니다.
- 영향: DATA_SCHEMA/types 주석·경계 fixture·감사 도구. 기존 TEST ID/자산 바이트는 그대로입니다.

## OPEN-02 — 해소: 빈 목록과 공개 문구

- draft roles=[]/destinations target=[]는 구조적으로 유효합니다. 공개 QR/물리 목적지의 노드에는 각각 qr/destination 역할이 필요하고 목적지 target은 하나 이상을 가리킵니다. 일반 노드에 역할을 지어내지 않습니다.
- 공개 표시 이름·설명·안내·alt는 DATA_SCHEMA §3의 필드별 한영 표를 따릅니다. nullable 선택 문구·사진은 null 허용이며 제공 시 검사합니다. requiredPhoto는 기존 한국어 문자열을 유지합니다.
- 빈 문구/목록이 저장 가능하다는 사실과 게시 준비 실패를 분리합니다.
- 영향: 스키마 필드 표·fixture/types 주석·정적 대조 사례. 실제 CMS 저장/공통 validator 구현은 별도입니다.

## OPEN-03 — 해소: SVG/Geometry

- floorMap SVG는 유효 viewBox 필수, 크기는 둘 다 null 또는 둘 다 양수입니다. null은 루트 크기 둘 다 미선언일 때만, 선언 시 절대 px(단위 생략/px)로 메타데이터와 일치해야 합니다. 외부 레이아웃 의존 크기와 혼합 null을 거부합니다.
- Floor.viewBox는 원본 좌표 범위와 일치합니다. 필요한 층의 지도/좌표계가 없으면 Geometry는 전체 asset-unavailable이며 부분 성공/가짜 선을 반환하지 않습니다.
- FindRoute와 유효한 사진 GuideSteps 성공은 Geometry 결과와 별개입니다.
- 영향: Asset 타입 크기 쌍·DATA_SCHEMA §5·함수 주석·SVG/Geometry 정책 fixture. 실제 함수는 미구현입니다.

## OPEN-04 — 해소: 오류

- 단계 순서는 D06 유지, 같은 단계 ErrorCode 순위와 닫힌 IssueCode 목록은 ROUTING_RULES 표로 고정합니다.
- Issue는 JSON Pointer와 검증된 ID만 사용하고 code/path/recordId의 ASCII 순서로 정렬합니다. 중복 세 키는 합치고 error가 warning보다 우선합니다. 최초 발견/배열 입력 순서로 결정하지 않습니다.
- 구조 오류와 공개 미준비, 원본 검증과 소비 단계의 파일 오류를 구분합니다. 기존 8개 fixture 의미를 바꾸지 않습니다.
- 영향: routing.types의 IssueCode·오류 표·정렬/우선순위 fixture. 실제 오류 생성 함수 테스트는 구현 이후입니다.

## OPEN-05 — 해소: 미완성 GuideStep

- raw draft에 사진 null은 저장 가능하고 CMS는 미완성 시안으로 표시할 수 있습니다.
- BuildGuideSteps는 필수 사진 없음→guide-incomplete, 파일/참조 revision 오류→asset-unavailable입니다. 미완성 단계를 성공으로 반환하지 않습니다. 성공 GuideStep.guide.photo는 non-null 타입입니다.
- 운영 문구/현장/사용 승인 조건은 별도로 유지합니다. 사진/alt를 생성해 채우지 않습니다.
- 영향: routing.types·DATA_SCHEMA/ROUTING_RULES·부정 타입/정적 정책 사례.

## OPEN-06 — 해소: 날짜

- 초 필수, 소수초 없거나 1~3자리, 대문자 T와 Z/±HH:mm을 사용합니다. 연도 0001~9999, 실제 달력/윤년·시각·오프셋을 검사합니다.
- 윤초/24시/존재하지 않는 날짜/-00:00/시간대 생략/자동 보정을 금지합니다. 오프셋 범위는 RFC 3339의 00:00~23:59이며 실제 지리 시간대의 증명은 아닙니다. 서버 publishedAt은 UTC Z 표기로만 발행합니다.
- 영향: DATA_SCHEMA §7·날짜 fixture·정적 참고 대조. TAGO 계획 시각의 별도 형식을 바꾸지 않습니다.

## 버전·다음 작업

- 결정 주체: 사용자 명시 지시 및 위임받은 모바일·공통 엔진 통합 담당의 규칙 구체화. RC/AC-1의 미결 기록은 과거 이력으로 원본 보존합니다.
- 1.0 의미 변경과 구분하기 위해 모든 현재 타입/샘플/fixture는 1.1입니다. 예전 1.0은 별도 마이그레이션/재검증 없이 소비하지 않습니다. 이번 샘플은 원본 ID/자산을 보존한 새 합성 초안이며 운영 마이그레이션이 아닙니다.
- P0 미결 0개. 5-1B는 이 계약을 기준으로 공통 검증 모듈을 구현할 준비가 되었습니다. 실제 구현·엔진·CMS UI·Adapter/loader·게시/인증·현장 검증 완료를 뜻하지 않습니다.
- 후속 운영 P1: 신뢰 reader/resolver·인증/역별 권한·게시/해시·통제 freshness·동적 URL/복원·현장/촬영/언어/접근성 검증. P2: 자동 좌우·단계 병합·다중 사진·시간 최적화·추천/AR 등. P0 미결로 남겨두지 않고 별도 범위를 명확히 합니다.
