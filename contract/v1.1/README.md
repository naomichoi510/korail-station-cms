# CMS 공통 기술 계약 개발 패키지 1.1

2026-11-29 · schemaVersion='1.1' · 사용자 5-1A-4 지시에 따른 기술 계약 승인본

**APPROVED는 공통 기술 계약 승인만 의미합니다. 실제 역 운영, 현장 데이터 검증, 사진 사용, 게시 권한, 공개 배포는 승인하지 않았습니다.** 실제 검증된 위치·운영 가능한 경로·실사진은 0개입니다. 동봉된 TEST 자료는 개발 전용입니다.

## CMS 담당자 적용 순서

1. P0_DECISIONS.md에서 D01~D07 및 OPEN-01~06의 확정 규칙·결정 주체·범위를 확인합니다. P0 미결은 0개입니다.
2. DATA_SCHEMA.md/types.ts, ROUTING_RULES.md/routing.types.ts, fixture.types.ts를 같은 1.1 버전으로 적용합니다. 타입은 선언이며 실제 공통 검증/그래프 엔진 구현은 없습니다.
3. 기존 CMS 프로젝트와 이력은 보존하고 별도 contract 디렉터리에 이 패키지를 두십시오. 원본 RC/AC-1의 1.0 데이터와 섞거나 schemaVersion만 바꿔 소비하지 마십시오.
4. CMS 가져오기 샘플은 mock-station.zip입니다. 개발 패키지 ZIP 자체를 가져오는 것이 아닙니다. 이 샘플은 명시적으로 재작성한 1.1 합성 초안입니다.
5. 공통 엔진 제공 전에는 기존 8개 fixture를 합성 시안으로만 표시합니다. 자체 Dijkstra/운영 승인기를 별도로 구현하지 않습니다. 단계별 역할과 인수 조건은 CMS_DEVELOPMENT_GUIDE.md/AGENTS.md를 따릅니다.

## 구성

| 파일 | 내용 |
| --- | --- |
| P0_DECISIONS.md | A안 유지 및 OPEN-01~06 해소 기록, 기술 승인과 운영 승인 분리 |
| DATA_SCHEMA.md / types.ts | ID·문구·상태·좌표·사진·파일·1.1 데이터 계약 |
| ROUTING_RULES.md / routing.types.ts | purpose·snapshot·버전·비용·오류·단계·Geometry 선언 |
| fixture.types.ts / route-fixtures.json | 8개 기존 경로의 부분 기대값 projection |
| mockStation.json / assets/ | 1.1 TEST 초안, 원본과 바이트가 동일한 자산 15개 |
| mock-station.zip | station.json+assets/ 16개 파일의 가져오기 샘플 |
| validation/contract-fixtures.json | ID·빈 목록·공개 문구·SVG·날짜·오류·단계 정책 경계 사례 |
| validation/verify-package.py | 고정 패키지의 정적 계약 대조·타입·바이트/ZIP 감사 도구 |
| CMS_DEVELOPMENT_GUIDE.md / AGENTS.md | CMS 팀 개발 순서·보존·안전 규칙 |
| VALIDATION.md / CHANGELOG.md | 실제 검사·미실행 범위·RC/AC-1 대비 차이 |

패키지 폴더에서 기존 TypeScript 설치를 사용한 검사 예시:

```sh
python3 validation/verify-package.py --tsc ../node_modules/typescript/bin/tsc
```

--tsc에 실제 설치의 상대경로를 전달합니다. --tsc 미지정은 타입 검사 미실행이며 전체 검사 완료가 아닙니다. Python 3/Node와 기존 TypeScript만 사용합니다. --rc/--ac에 원본 상대경로를 주면 보존 원본과 후보 차이도 검사합니다. 새 패키지 설치·실제 API 호출·환경변수 적재는 하지 않습니다.

## 경계

- 기존 모바일 NavigationRoute/RouteStep과 origin=DJ-01, 세 카테고리·21개 IA·데모 4개를 보존하고 Adapter/loader로 연결합니다. 실제 연결은 후속 작업입니다.
- 1.0은 1.1로 자동 승격하지 않습니다. 데이터 이동이 필요하면 별도 마이그레이션·재검증 절차를 승인받습니다. 이 패키지에 실제 운영 마이그레이션은 없습니다.
- 구조 유효·현장 검증·자료 사용 승인·게시 준비·실제 게시 권한을 구분합니다. publicationReady=true만으로 게시하지 않습니다.
- 공개용 snapshot 소비에는 발행자 신뢰와 최신 통제 정보가 필요합니다. 미확인/미승인 데이터를 운영용으로 자동 승인하지 않습니다.
- 이 승인으로 CMS 구현·공통 모듈 구현의 계약 기준을 사용할 수 있습니다. 실제 구현 착수는 다음 작업 범위로 수행하며 이번에는 모바일/UI/서버/엔진을 구현하지 않았습니다.
