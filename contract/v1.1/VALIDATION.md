# 공통 기술 계약 1.1 검증 결과

2026-11-29 · schemaVersion='1.1' · P0 미결 0개 · **기술 계약 승인**

이 기록은 패키지의 타입/정적 참고 사례/합성 샘플/바이트·ZIP 검사입니다. 실제 공통 validator/그래프 엔진, CMS 앱, 현장 검증, 자료 권한, 운영 준비가 완료됐다는 뜻이 아닙니다.

## 실행 명령

station-qr-guide 루트에서 기존 설치만 사용했습니다.

```sh
python3 CMS_DEVELOPMENT_PACKAGE_v1.1_APPROVED/validation/verify-package.py --tsc node_modules/typescript/bin/tsc --rc CMS_DEVELOPMENT_PACKAGE --ac CMS_DEVELOPMENT_PACKAGE_v1.0_APPROVAL_CANDIDATE
```

Python 3/Node/기존 TypeScript 6.0.3을 사용합니다. 별도 임시 폴더에서 strict/noEmit/ES2022/ESNext/Bundler/ES2022,DOM/types=[]/skipLibCheck=false로 검사하며 저장소 tsconfig를 바꾸지 않습니다. 상대경로를 기준으로 실행하고 개인 PC 경로나 Secret을 기록하지 않습니다.

## 실제 타입/정적 검사

- TypeScript 선언 3개와 샘플·경로 fixture, purpose별 결과·빈 draft 목록·공개 문구 필드 존재/nullable·오류 목록 대조 통과.
- @ts-expect-error 부정 타입 19개가 실제 오류임을 확인: 검증 브랜드 위조·중첩 객체/배열 수정·사진 MIME/크기·버전 혼합/누락·Issue 누락/빈 목록·resolver alt·구버전 초안/공개본/fixture·혼합 SVG 크기·임의 코드·사진 null 성공 단계·게시 미준비 공개 성공을 거부.
- 경계 fixture 262개는 Python 참고 대조 도구의 명세 확인입니다. 공통 TypeScript 검증 함수 실행 테스트가 아닙니다. 공개 문구 대조는 필드별 존재/한영 비어 있음/nullable 검사이며 실제 번역 품질·사진 권한을 증명하지 않습니다.

| 참고 대조 항목 | 개수 |
| --- | --- |
| idCases | 82 |
| referenceCases | 5 |
| qrAliasCases | 5 |
| dateCases | 34 |
| publicTextCases | 76 |
| requiredPhotoCases | 4 |
| draftListCases | 6 |
| svgCases | 18 |
| errorPriorityCases | 19 |
| issueSortCases | 2 |
| guidePolicyAgreement | 5 |
| geometryPolicyAgreement | 3 |
| versionCases | 3 |
| issueCodes | 49 |
| errorCodes | 12 |

위 표의 issueCodes 49/errorCodes 12는 사례 수가 아니라 닫힌 코드 목록의 개수입니다. 나머지 합계가 262개 참고 경계 사례입니다. Guide/Geometry 정책 사례는 계약 표와 일치하는지의 검사이며 실제 함수 결과 테스트가 아닙니다.

## 합성 데이터·파일

| 항목 | 결과 |
| --- | --- |
| 스키마 | 타입·초안·두 fixture 루트 1.1, 구버전 1.0 거부 사례 통과. 실제 운영 마이그레이션 없음 |
| JSON/필수 구조 | DraftEnvelope/StationDatasetContent 키·전체 샘플/fixture 타입 검사 통과 |
| 참조 | ID/역 접두/중복·QR/node·메뉴/시설·층/지도·geometry 끝점/역방향·사진/arrow revision 일치 |
| 역할/문구 | 초안 빈 목록과 공개 필수 조건·선택 null 참고 사례 통과, 실제 validator 판정 아님 |
| 자산 | SVG 2·PNG 13, SHA-256/길이·원본 RC/AC-1과 바이트 동일, 사진 참조 13개 일치 |
| SVG/PNG | SVG XML/viewBox·고정 샘플 위험 요소 부재, PNG CRC/zlib/행 길이·크기 검사 통과 |
| 샘플 상태 | Reviewable 52개 모두 developmentOnly=true/unverified, 자산 synthetic/pending 유지 |
| 경로 fixture | 기존 8개 case/query/patch/expected를 RC/AC-1과 대조하여 동일함 확인. 새 루트 버전만 1.1 |
| 지정 성공 경로 | 제공된 3개 edge 배열의 연결/프로필과 합성 비용 15/17/26m만 대조. 경로 탐색/최적성 검사 아님 |
| mock-station.zip | station.json+자산 15개, 총 16엔트리 CRC 정상·임시 해제 후 바이트 일치 |
| 계약 문서 | 공개 문구의 필드/nullable을 TS와 대조, 날짜 정규식·오류 순위/목록을 도구·fixture·문서와 대조, P0 해소 기록 확인 |
| 원본 대비 | RC 26개 중 11개 변경·15개 동일+5개 신규, AC-1 30개 중 15개 변경·15개 동일+1개 신규. 필요한 원본 파일 누락 0 |

SVG 감사는 동봉된 합성 요소/숫자 속성만, PNG는 구조·압축/행·크기만 확인합니다. JPEG/WebP 범용 디코딩, 악성 ZIP 전체 보안 검증기·SVG sanitizer 구현 완료를 의미하지 않습니다.

## 미실행 및 승인 범위

- 실제 공통 validateDataset/validatePublishedDataset/resolveQrLocation/findRoute/buildGuideSteps/buildRouteGeometry: 구현이 없어 실행하지 않음.
- Dijkstra·최적성·동률·실제 오류 발생/선택·런타임 snapshot 동결·파일 업로드 보안·CMS UI/IndexedDB: 미구현/미검증.
- Adapter/loader·신뢰 reader/resolver·인증/게시·최신 통제·현장 경로/사진/QR·Safari/VoiceOver: 후속 별도 검증.
- 모바일 소스 미변경으로 빌드/린트/기존 E2E 405개를 이번에 재실행하지 않음. 기존 기록과 공통 계약 검사를 구분함.
- TAGO 호출 0회, 실제 비밀 파일 읽기/환경 적재·Git 스테이징/커밋/푸시/병합·Cloudflare 변경/배포 없음.
- APPROVED는 기술 계약만 승인. 실제 현장 자료/사진 사용/운영 게시/공개 배포는 별도 미승인.

## 개발 패키지 ZIP

CMS_DEVELOPMENT_PACKAGE_v1.1_APPROVED.zip의 31개 파일 엔트리·CRC 정상·임시 압축 해제 후 전 파일 바이트 일치를 확인했습니다. 해제본에서 기존 TypeScript 설치만 지정하여 감사 도구를 독립 실행해 정적/타입 검사를 다시 통과했습니다. 이 문서에 결과를 반영한 최종 ZIP도 재생성하고 같은 검사를 수행합니다. ZIP 자체의 SHA-256은 자기 참조를 피하기 위해 외부 완료 보고에 제공합니다.

기존 추적/미추적 파일 328개의 SHA-256과 HEAD/브랜치가 유지됨을 확인했습니다. 새 v1.1에 복사된 .DS_Store만 제외하고 원본 RC/AC-1은 수정하지 않았습니다. 실제 환경변수·키·사용자 개인 절대경로·컴파일/캐시/로그·테스트 산출물은 포함하지 않았습니다. Git 공백 검사와 새 패키지 텍스트 끝 공백 검사를 별도로 수행했습니다.
