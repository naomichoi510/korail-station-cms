# CMS AI 개발 규칙 — 공통 기술 계약 1.1

- 먼저 README/P0_DECISIONS/DATA_SCHEMA/ROUTING_RULES/CMS_DEVELOPMENT_GUIDE, types.ts/routing.types.ts/fixture.types.ts와 샘플/VALIDATION을 읽습니다. OPEN-01~06은 사용자 5-1A-4로 해소됐으며 기술 계약만 승인됐습니다. 실제 데이터/사진/운영/게시 승인으로 확대하지 않습니다.
- 1.1만 사용하고 1.0은 자동 소비/버전 문자열 변경으로 승격하지 않습니다. 계약 변경은 근거·영향·예시를 제안한 뒤 승인받고 타입/문서/fixture를 같이 관리합니다.
- 기존 CMS/모바일·RC/AC-1·Git 이력·미커밋 작업·락파일을 보존합니다. 모바일 전면 재개발·QR URL/데모/서비스 정책/TAGO 변경 금지. 소스는 CMS 별도 저장소에 작성합니다.
- UI/도메인/저장/엔진 분리, repository와 IndexedDB Blob/원자 저장·실패 보존. 공통 엔진 전에는 고정 합성 fixture만 사용하고 독립 운영 엔진/승인기를 만들지 않습니다.
- TEST만 사용하며 실제 위치/시설/방향/사진/검증 근거/승강장 배정을 창작하지 않습니다. DJ-01은 개발 위치입니다. 실제 API/Secret/외부 가입·유료 자원·배포/운영 전환은 별도 지시가 필요합니다.
- ID 정규식/역 접두/별칭·중복을 지키고 보정하지 않습니다. draft 빈 roles/목적지 목록·문구와 게시 준비를 구분합니다. nullable 선택 값을 강제로 채우지 않습니다.
- contentHash와 검토 revision 분리, 사진/좌표/의미 있는 메타데이터 변경의 검증/사용 승인·공유 참조를 무효화·재검토합니다. 같은 내용의 검증/승인 기록 자체는 내용 revision을 바꾸지 않습니다.
- validator는 분리·재귀 동결된 snapshot만 생성하며 브랜드 캐스팅은 금지합니다. purpose별 입력·구조 오류/게시 미준비·published 소비/신뢰를 구분합니다. 제출 후보에서 미준비 자료를 몰래 제외하지 않습니다.
- 거리 0.001m 정수/ASCII 동률과 고정 ErrorCode·Issue.code/path/recordId 정렬을 지킵니다. 방향성 독립 ID·한 edge 한 단계이며 자동 좌우/병합을 추가하지 않습니다.
- floorMap SVG의 viewBox/크기 쌍과 좌표 정합성·안전한 ZIP/실제 바이트 검사를 합니다. 원문 SVG DOM 주입/임의 URL/스크립트/비밀정보 노출 금지. object URL 수명과 사진 개인정보/권한을 관리합니다.
- PhotoRef.alt가 한영 원본입니다. 사진 없는 초안은 미완성 표시만, BuildGuideSteps 성공 photo는 non-null입니다. Geometry 지도 부재는 전체 asset-unavailable이고 유효한 사진 안내를 자동 실패로 만들지 않습니다. 가짜 사진/약도를 생성하지 않습니다.
- 날짜는 계약의 RFC 3339 하위 형식·달력·윤년/오프셋 검사, publishedAt은 신뢰 서버 UTC Z입니다. 자동 보정/클라이언트 발급 금지입니다.
- validation 도구는 패키지 정적 감사이며 실제 공통 validator/엔진/CMS 보안 구현 통과로 보고하지 않습니다. 미구현·미실행 항목, 수행 명령·결과·변경 파일을 한국어로 기록합니다. 코드 식별자는 영어로 유지합니다.
