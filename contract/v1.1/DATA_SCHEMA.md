# 공통 데이터 계약 1.1

2026-11-29 기술 계약. 타입 원본은 types.ts, 함수 계약은 routing.types.ts/ROUTING_RULES.md입니다. schemaVersion은 '1.1'만 허용하며 1.0은 invalid-schema/schema.version으로 거부합니다. P0_DECISIONS.md의 기술 승인과 현장/사용 권한/운영 게시 승인은 별개입니다. 실제 시설 ID는 아직 정하지 않았고 합성 TEST만 사용합니다.

## 1. ID 및 참조

정규식은 ASCII 문자 집합으로 전체 일치합니다. trim·대소문자 보정·Unicode 정규화·숫자 변환·자동 접두 추가를 하지 않습니다. 아래 객체 숫자 부분은 1~12자리 문자열이며 앞자리 0을 보존합니다. 001과 1을 같은 ID로 해석하지 않고 삭제 ID를 재사용하지 않습니다. 범위는 API·파일명 길이를 제한하기 위한 계약상의 문자열 범위입니다.

| 대상 | 전체 정규식 | 길이 | 허용 / 거부 예시 |
| --- | --- | --- | --- |
| Station.id | `^[A-Z][A-Z0-9]{0,15}$` | 1~16 | TEST, A1 / 1TEST, test, 17자리 |
| Floor.id | `^[A-Z][A-Z0-9]{0,15}-F[0-9]{1,12}$` | 4~30 | TEST-F001 / TEST-N001, TEST-F, TEST-F1a |
| StationNode.id | `^[A-Z][A-Z0-9]{0,15}-N[0-9]{1,12}$` | 4~30 | TEST-N001 / OTHER-N001(현재 TEST 데이터에서), TEST-N-1 |
| DirectedEdge.id | `^[A-Z][A-Z0-9]{0,15}-E[0-9]{1,12}$` | 4~30 | TEST-E001 / TEST-e001, TEST-E1234567890123 |
| Destination.id | `^[A-Z][A-Z0-9]{0,15}-D[0-9]{1,12}$` | 4~30 | TEST-D001 / TEST-D1/2 |
| Asset.id | `^[A-Z][A-Z0-9]{0,15}-A[0-9]{1,12}$` | 4~30 | TEST-A101 / TEST-A 101 |
| Category/NavigationEntry/legacyMobileDestinationId | `^[a-z0-9]+(?:-[a-z0-9]+)*$` | 1~64 | train, restrooms-nursing / Train, -train, a--b, 공백 |
| QrLocation.id/legacyOriginIds | `^[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+$` | 3~64 | DJ-01, TEST-QR001 / TEST, 123, test-qr001, 빈 값 |

객체 ID의 역 접두는 반드시 envelope.data.station.id와 정확히 같아야 합니다. Floor/Node/Edge/Destination/Asset 참조는 해당 역사·해당 종류의 유일한 레코드를 가리켜야 합니다. 각 collection 내부 ID 중복, QR canonical/legacy 전체 집합의 중복(자기 별칭 포함), 역 간 참조를 차단합니다. QR ID는 그래프 node ID로 해석하지 않습니다. QR의 소속 역은 envelope로 결정하고 QR 문자열에서 역/위치를 추정하지 않습니다.

QR 이름 검색용 aliases는 URL 별칭이 아닙니다. origin 파라미터는 정확히 하나만 받고 원문 ID를 검사합니다. 기존 DJ-01은 Preview 개발 데이터로만 보존하며 실제 QR로 승격하거나 TEST 노드와 자동 연결하지 않습니다. station 없는 기존 URL은 모바일의 명시적 역사 설정 안에서 해석합니다.

한 노드는 여러 QR/목적지/역할을 가질 수 있습니다. 노드와 물리 시설, 메뉴 항목은 다릅니다. Category/Entry는 기존 train/exit/facilities 및 21개 IA의 명시적 매핑을 보존합니다. NavigationEntry.target은 destinations/tool/content/pending이며 목적지는 복수일 수 있습니다. pendingDetail은 부분 미지원 표시입니다. legacyMobileDestinationId는 기존 서비스 목적지와 호환 매핑일 뿐 현장 승인이 아닙니다. information-desk 및 기존 데모 URL은 유지합니다. platformNumber는 실제 물리 시설 번호이며 열차 배정이 아닙니다.

끝점 변경은 기존 edge 폐기·새 ID 생성입니다. reverseEdgeId는 양 끝점이 반대인 독립 edge의 상호 참조이며 사진/문구/검증을 복제하지 않습니다. ID 재사용 이력 검사는 후속 저장/서버 이력에서 수행하며 단일 snapshot 검사만으로 과거 이력을 증명하지 않습니다.

## 2. 초안·게시·상태

필수 키는 types.ts의 필드를 모두 포함합니다. null은 nullable 필드에서만 허용하고, JSON에 정의되지 않은 키/enum을 임의 확장하지 않습니다. LocalizedText는 정확한 ko/en 문자열입니다. 편집 중 빈 문구는 저장할 수 있으며 타입·참조·파일·좌표 등 구조 오류는 가져오기를 거부합니다.

| 항목 | 초안 구조 | 게시 후보 |
| --- | --- | --- |
| Node.roles=[] | 허용 | QR이 참조한 노드에는 qr, 물리 목적지가 참조한 노드에는 destination 역할 필수. 같은 노드면 두 역할 모두 필요 |
| destinations target=[] | 허용 | 하나 이상의 유효 목적지 연결 필수. 빈 목록을 다른 데모로 대체하지 않음 |
| 일반 노드 roles=[] | 허용 | QR/목적지에 참조되지 않은 일반 노드에는 빈 역할도 허용. 없는 역할을 창작하지 않음 |
| 선택 미디어/선택 문구 null | 허용 | 아래 표의 nullable 선택 상태 유지. 제공된 값은 검사 |
| 미검증/개발용/미승인 자료 | 구조가 맞으면 저장 가능 | 제출 후보에 포함된 모든 Reviewable과 Asset의 공개 조건 검사, 자동 제외 금지 |

## 3. 공개 필수 문구

아래 ‘필수’는 ko/en 각각 trim 결과가 비어 있지 않아야 한다는 뜻입니다. 검사에 trim을 쓰더라도 저장/표시 문자열을 자동 수정하지 않습니다. nullable 선택 필드는 null이어도 됩니다. 선택 값이 제공되면 양 언어를 검사합니다. 초안에서는 빈 문자열을 허용하지만 키/타입은 유지합니다.

| 모델·필드 | 게시 준비 조건 |
| --- | --- |
| Station.name | 한영 필수 |
| Station.operatingHours | null 가능. 제공 시 한영 필수, 운행시간을 추정하지 않음 |
| Category.name | 한영 필수 |
| NavigationEntry.name | 한영 필수 |
| NavigationEntry.target.text (content) | 해당 target일 때 한영 필수 |
| NavigationEntry.pendingDetail | null 가능, 제공 시 한영 필수 |
| Floor.name | 한영 필수 |
| StationNode.name | 한영 필수 |
| Destination.name/description | 각각 한영 필수 |
| QrLocation.label/description | 각각 한영 필수 |
| QrLocation.signName | null 가능, 제공 시 한영 필수 |
| QrLocation.aliases[]/landmarks[] | 빈 배열 가능, 제공된 각 항목은 한영 필수 |
| EdgeGuide.title/instruction | 각각 한영 필수 |
| EdgeGuide.landmark | null 가능, 제공 시 한영 필수 |
| EdgeGuide.requiredPhoto | 한국어 촬영 요구 문자열 필수. LocalizedText로 바꾸지 않음 |
| 모든 PhotoRef.alt | 참조가 있으면 ko/en 필수. asset/resolver에서 자동 대체하지 않음 |

메뉴 순서 order는 0 이상 유한 정수, platformNumber는 null 또는 양의 유한 정수입니다. role 중복·미정 enum은 구조 오류입니다. 공개 필수 문구/역할 부족은 구조 오류와 달리 게시 준비 실패입니다.

## 4. revision·검증·사용 승인

Reviewable.revision은 검토 대상 내용의 비어 있지 않은 버전 문자열입니다. verified evidence.reference/revision 및 approved evidenceRef는 공백만 있는 값을 금지하고 evidence.revision은 현재 revision과 같아야 합니다. verified를 유지한 채 이전 revision 근거를 제출하면 invalid-reference/ref.revision으로 거부합니다. 정상 편집 시에는 먼저 unverified로 무효화하여 미완성 초안으로 저장합니다. 현장 검증과 자료 사용 승인은 별개입니다.

Asset.contentHash는 파일 바이트 SHA-256 소문자 64자리이고 Asset.revision은 메타데이터까지 포함한 검토 내용 버전입니다. 바이트/검토 대상 메타데이터 변경 시 revision 갱신·검증 무효화·사용 승인 재검토가 필요합니다. 바이트 변경 시 hash/길이/크기도 재계산합니다. 같은 내용의 검증/승인 상태 기록 자체는 revision을 바꾸지 않으며 감사 기록은 별도입니다.

PhotoRef.assetRevision과 Arrow.photoRevision은 같은 Asset.revision에 결합합니다. 공유 자산의 모든 참조를 검사합니다. 자동으로 최신 참조를 채우며 verified/approved를 유지하지 않습니다. 사진/화살표/문구 변경은 소유 guide도 재검증합니다. 평면도 변경은 좌표가 영향받는 노드/edge, 노드 이동·층 변경은 연결 edge/QR/목적지의 검증을 무효화합니다. categories/entries 변경도 draft envelope revision을 갱신합니다. 지도/guide의 검증 상태를 자동 상속하지 않습니다.

DraftEnvelope는 저장/ZIP 교환용이며 변경 후 revision을 갱신합니다. PublishedEnvelope는 후속 신뢰된 서버만 발행하고 publicationVersion/publishedAt/contentHash/engineVersion을 고정합니다. 순수 검증 통과·CMS 상태 변경·publicationReady는 실제 발행 권한이 아닙니다. JSON의 published/trusted 자기 선언을 신뢰하지 않습니다.

## 5. 지도·좌표·SVG 크기

floorMap은 안전한 SVG이며 원본 루트의 viewBox가 필수입니다. viewBox는 minX/minY/width/height의 유한 수 4개, width/height는 양수입니다. 음수 minX/minY와 쉼표/공백 구분은 허용합니다. 사진 x/y와 지도 좌표는 서로 다른 체계입니다.

- 루트 width/height를 둘 다 선언하지 않았다면 Asset.width/height는 둘 다 null이어야 합니다. viewBox는 유효해야 하며 viewBox 크기를 임의 픽셀 크기로 채우지 않습니다.
- 루트 width/height를 선언했다면 둘 다 있어야 하고 양수 절대 px 값(단위 생략 또는 px)이어야 합니다. Asset의 둘 다 양수 값과 정확히 일치해야 합니다. 한쪽만 선언/null, 0/음수/비정상 수, %, em/rem/calc 등 외부 레이아웃 의존 크기는 거부합니다.
- 루트의 픽셀 크기와 viewBox의 좌표 범위는 개념이 다르며 수치를 무조건 같게 만들지 않습니다. Floor.viewBox는 원본 viewBox 4개 값과 정확히 일치해야 합니다.
- Floor.mapAssetId가 있으면 유효한 floorMap과 일치하는 Floor.viewBox를 요구합니다. mapAssetId가 null이면 Floor.viewBox도 null로 둘 수 있습니다. viewBox만 있으면 유한한 유효 좌표 범위여야 하나 지도 없는 Geometry를 성공시키지 않습니다.
- Node.point/geometry는 유한 좌표이며 Floor.viewBox가 있으면 그 범위 안이어야 합니다. 좌표계가 없을 때 임의 좌표계나 경로선을 생성하지 않습니다.
- 같은 층 edge geometry는 최소 2점과 정확한 양 끝 노드 좌표, 층간 edge는 []입니다. 층간은 확인된 stairs/escalator/elevator/ramp만 사용하고 자체 루프는 금지합니다.
- 축척 metersPerUnit/scaleEvidenceRef가 없으면 좌표로 실거리를 계산하지 않습니다. 층간 비용은 두 평면도 간 직선거리로 생성하지 않습니다.

## 6. 비용·사진·약도

distanceMeters/estimatedSeconds는 null 또는 유한 양수와 출처/근거를 가집니다. 거리 비교는 0.001m 정수 단위이며 반올림·epsilon을 쓰지 않습니다. 단일 비용과 경로 합이 Number.MAX_SAFE_INTEGER를 넘으면 거부합니다. 0.001m는 측량 정확도 주장이 아닙니다. 운영 거리에는 verified survey/scaledMap 근거가 필요하고 estimate/synthetic을 승인 거리로 바꾸지 않습니다.

| Asset.kind | MIME·확장자 | 크기 | 공개 필수 여부 |
| --- | --- | --- | --- |
| floorMap | image/svg+xml, .svg | 위 SVG/viewBox 규칙 | 선택. 경로에 필요한 지도 없으면 Geometry 실패 |
| guidePhoto | image/png(.png), image/jpeg(.jpg/.jpeg), image/webp(.webp) | 디코딩한 양수 width/height와 일치 | 운영 안내 구간 필수, 공통 BuildGuideSteps도 사진 없는 성공 금지 |
| originPhoto/arrivalPhoto/stepMap | 위 래스터 3종 | 위와 같음 | null 가능. 제공하면 종류·revision·검증·비개발용·사용 승인·alt 검사 |

PhotoRef.alt만 표시 상황별 한영 대체텍스트를 제공합니다. AssetResolver는 URL만 반환합니다. 사진 없는 초안은 저장 가능하고 CMS는 원본 EdgeGuide로 미완성 표시가 가능하지만 BuildGuideSteps는 guide-incomplete를 반환합니다. 참조 파일 없음/revision 불일치는 asset-unavailable입니다. 없는 사진·alt를 창작하지 않습니다. 도착 사진 없으면 사진 기반 도착 확인을 활성화하지 않습니다.

Arrow는 실제 로딩된 사진 위 x/y 0~1, rotation 0 이상 360 미만(위 0도·시계 방향), 해당 사진 revision과 함께 표시합니다. 원본 비율 유지·로딩 실패 시 화살표 미표시·확대 동작은 모바일 Adapter 책임입니다. Direction은 독립 검증된 방향이며 사진 화살표에서 유추하지 않습니다. facingDegrees는 평면도 위 기준 QR 설치 방향이지 사용자 자세가 아닙니다.

## 7. 날짜·시간 문자열

검증 근거 verifiedAt은 다음 RFC 3339 하위 형식을 사용합니다. [RFC 3339 §5.6~5.7](https://www.rfc-editor.org/rfc/rfc3339.html#section-5.6)을 참고하되 프로젝트는 연도 0001~9999, 대문자 T/Z, 소수초 최대 3자리, 윤초 제외로 제한합니다.

`^(?!0000)[0-9]{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12][0-9]|3[01])T(?:[01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](?:\.[0-9]{1,3})?(?:Z|[+-](?:[01][0-9]|2[0-3]):[0-5][0-9])$`

정규식 뒤에 실제 그레고리력 달력·윤년과 -00:00 거부 검사를 수행합니다. 오프셋은 00:00~23:59 문법 범위이며 실제 지리 시간대/DST를 증명하지 않습니다. Z/+00:00은 verifiedAt에 허용하고 -00:00은 알 수 없는 시간대이므로 거부합니다. 초 필수, 소수초는 없거나 1~3자리입니다. 공백·소문자 t/z·시간대 생략·24시·60초·0000년·존재하지 않는 날·소수초 4자리 이상을 거부합니다.

publishedAt은 후속 신뢰된 서버가 같은 날짜 규칙의 UTC Z 표기로 발급합니다. +00:00을 포함한 숫자 오프셋은 발행 표기로 사용하지 않으며 클라이언트가 대신 발급하지 않습니다. 잘못된 날짜를 현재 시각이나 다음 날로 보정하지 않습니다. 이 규칙은 TAGO 계획 시각 형식을 변경하는 것이 아닙니다. 허용/거부 사례는 validation/contract-fixtures.json에 있습니다.

## 8. 교환·파일 검사·저장

데이터 ZIP 루트는 station.json(DraftEnvelope 1.1)+assets/만 허용합니다. JSON 단독 내보내기는 진단용입니다. 파일은 assets/<Asset.id>.<확장자>, 상대경로·실제 MIME/확장자·바이트 SHA-256·길이·디코딩을 검사합니다. URL/blob/Base64/절대경로·../·역슬래시·중복경로·symlink·압축 폭탄을 거부합니다. 원문 SVG DOM 주입, script/이벤트/foreignObject/외부 참조는 금지합니다.

초기 교환 한도는 기존 규칙을 유지합니다: JSON 5MB, SVG 5MB, 사진 10MB/개, 해제 총량 200MB/1000개 엔트리. 변경 시 계약 변경으로 기록합니다. 실제 자료의 개인정보/EXIF 제거와 사진 권한 검사는 업로드 전에 별도 수행합니다. 동봉 정적 감사는 범용 보안 검사 구현이 아닙니다.

PackageFile은 신뢰된 import/업로드 경계에서 바이트 검사 후 생성합니다. 클라이언트 선언만 신뢰하지 않고 서버에서도 재검사합니다. 공통 순수 검증기에 메타데이터를 넘기는 것으로 파일 보안 검사를 대신하지 않습니다.

StationRepository는 IndexedDB 트랜잭션으로 draft+Blob(relative path 키)를 원자 저장·복원하고 실패 시 기존 데이터를 유지합니다. object URL은 표시 경계에서 생성/해제합니다. 순수 모듈은 DOM/React/DB/네트워크에 의존하지 않습니다. 공통 계약을 Adapter로 기존 모바일 모델에 변환하고 기존 이미지 경로 검증을 완화하지 않습니다.

공개본 직렬화 해시·인증/권한·신뢰 reader/AssetResolver·manifest/버전 보관·긴급 통제 freshness는 후속 서버/운영 통합 범위입니다. 데이터 마이그레이션은 이번에 구현하지 않습니다. 1.0을 리터럴만 바꿔 1.1로 승인하지 않습니다.
