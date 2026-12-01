# 공통 기술 계약 1.1 변경 이력

2026-11-29 · 사용자 5-1A-4의 기술 규칙 확정 지시로 원본 RC와 AC-1을 보존한 별도 1.1을 제작했습니다. APPROVED는 기술 계약 승인만 뜻하며 실제 자료·사용 권한·운영 게시·배포 승인은 별도입니다.

## 파일별 비교

최종 패키지 31개 파일입니다. 원본 RC 26개 중 변경 11·동일 15(자산)·신규 5, AC-1 30개 중 변경 15·동일 15·신규 1입니다. .DS_Store 같은 시스템 파일은 필수 계약 비교/패키징에서 제외하며 보존 원본은 수정하지 않습니다.

| 파일 | RC 대비 | AC-1 대비 |
| --- | --- | --- |
| AGENTS.md | 변경 | 변경 |
| CHANGELOG.md | 신규 | 변경 |
| CMS_DEVELOPMENT_GUIDE.md | 변경 | 변경 |
| DATA_SCHEMA.md | 변경 | 변경 |
| P0_DECISIONS.md | 신규 | 변경 |
| README.md | 변경 | 변경 |
| ROUTING_RULES.md | 변경 | 변경 |
| VALIDATION.md | 변경 | 변경 |
| fixture.types.ts | 신규 | 변경 |
| mock-station.zip | 변경 | 변경 |
| mockStation.json | 변경 | 변경 |
| route-fixtures.json | 변경 | 변경 |
| routing.types.ts | 변경 | 변경 |
| types.ts | 변경 | 변경 |
| validation/contract-fixtures.json | 신규 | 신규 |
| validation/verify-package.py | 신규 | 변경 |

## 계약 변경

- schemaVersion='1.0' 후보에서 '1.1'로 변경합니다. types.ts의 SchemaVersion, 두 envelope·route/contract fixture·샘플·샘플 ZIP·문서·감사 도구가 같은 버전을 사용합니다. 구버전을 자동 승인하지 않으며 운영 데이터 마이그레이션은 구현하지 않습니다.
- TEST 샘플은 기존 ID·좌표·edge·자산 바이트를 보존한 새로운 합성 초안입니다. AC-1 대비 schemaVersion과 draft revision(test-v11-r1)만 변경했습니다. RC 대비 contentHash와 Asset 검토 revision/사진·arrow 참조의 분리는 AC-1 결정을 계승합니다.
- OPEN-01은 역 1~16자·F/N/E/D/A 숫자 suffix 1~12자리·slug 1~64자·QR 기존 64자 문법과 역/참조 조건으로 해소했습니다. OPEN-02는 빈 draft 목록 및 필드별 한영/nullable 조건으로 해소했습니다.
- OPEN-03은 SVG 원본 크기 쌍·유효 viewBox/Floor 정합성, 필요한 지도 부재 시 Geometry 전체 실패·사진 안내 독립성으로 해소했습니다.
- OPEN-04는 고정 단계/동일 단계 ErrorCode 우선순위, IssueCode 49개·JSON Pointer·ASCII 정렬/중복 처리로 해소했습니다. 기존 ErrorCode 12개는 유지합니다.
- OPEN-05는 BuildGuideSteps의 null 사진 실패·참조/revision 오류 구분·미완성 성공 금지로, OPEN-06은 날짜 하위 형식·달력·오프셋·서버 UTC Z와 거부 사례로 해소했습니다.

## 타입·반환형 변경(AC-1 대비)

- SchemaVersion='1.1' 별칭을 도입하고 Draft/PublishedEnvelope 및 RouteFixtureFile이 사용합니다. 1.0 literal은 더 이상 이 타입에 대입할 수 없습니다.
- floorMap Asset은 width/height 모두 null 또는 모두 number인 합집합입니다. 양수·유효 원본 선언 조건은 런타임 규칙입니다. 래스터의 non-null 크기는 유지합니다.
- Issue.code는 string에서 닫힌 IssueCode로 좁힙니다. ErrorCode/Result의 value/error 중첩은 유지하며 오류 단계 표는 문서·fixture로 고정합니다.
- 성공 ValidationResult의 report.structurallyValid는 true로 좁히고 published 성공은 publicationReady도 true로 좁힙니다. 실패의 비어 있지 않은 Issue 배열·두 검증 진입점은 유지합니다.
- 성공 GuideStep.guide.photo는 non-null PhotoRef로 좁힙니다. raw EdgeGuide.photo는 여전히 null 가능하며 CMS 미완성 저장/시안에 사용합니다. 함수 구현은 추가하지 않았습니다.
- DeepReadonly/버전 상호 배제 RoutePath·readonly 단계/Geometry·URL만 반환하는 AssetResolver와 나머지 저장/reader 선언은 유지합니다.
- fixture.types.ts에 schemaVersion을 명시하고 route-fixtures.json도 맞춥니다. 기존 8개 사례의 의미/기대값/patch는 바꾸지 않습니다.
- validation/contract-fixtures.json은 신규 합성 참고 경계 자료이며 공통 함수 구현이나 운영 데이터가 아닙니다. 감사 스크립트는 이 참고값·타입·자산·압축 파일을 대조합니다.

기존 모바일의 NavigationRoute/RouteStep·URL·서비스 정책·실제 API·테스트/설정 파일은 수정하지 않았습니다. 기술 승인 근거/결정 주체와 후속 P1/P2 범위는 P0_DECISIONS.md를 따릅니다.
