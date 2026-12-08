# korail-station-cms

코레일 역사 길안내 서비스의 **PC 관리자용 데이터 편집 CMS**입니다. 공통 기술 계약 1.1(`contract/v1.1/`)을 기준으로 역사·층·평면도·지점·방향성 구간·사진 안내를 편집하고, QR과 목적지·모바일 메뉴를 연결합니다. 데이터는 브라우저(IndexedDB)에 저장하고 ZIP으로 주고받습니다.

> 기술 계약 승인과 실제 현장 데이터 검증, 사진 사용 승인, 운영 게시·배포 승인은 별개입니다. 이 저장소의 TEST 데이터는 개발 전용 합성 자료입니다.

## 범위

- 포함: 편집 UI, 도메인 규칙(ID·참조·revision·검증 무효화), 로컬 저장, ZIP 가져오기/내보내기와 파일 검사, 미리보기(공통 엔진 전에는 합성 fixture만).
- 제외: 공통 검증 모듈·길찾기 엔진, 서버·인증·게시, 모바일 Adapter/loader. CMS는 자체 경로 탐색이나 운영 승인 판정기를 만들지 않습니다.

## 실행

Node 22.12 이상.

```sh
npm install
npm run dev            # 개발 서버
npm run typecheck      # 앱(strict) + 테스트/설정 타입 검사
npm run lint
npm test               # 단위 테스트 (Vitest)
npm run test:e2e       # E2E (Playwright, 로컬 Chrome 사용)
npm run build
npm run verify:contract  # 계약 패키지 정적 감사 + 타입 검사
```

일반 주소에서 신규 관리자 화면을 엽니다. 기존 편집기는 **호환 편집 열기** 또는 `/?editor=compat`에서 같은 작업공간을 사용합니다. [관리자 등록 및 모바일 인계 절차](docs/work-log/cms-integration-2026-12-09.md)를 참고하세요.

## 구조

```
contract/v1.1/   승인 패키지 원본 (수정 금지)
src/contract/    계약 타입 진입점
src/domain/      순수 TS 도메인 (DOM/React/DB 의존 없음)
src/data/        TEST 합성 초안 로더
src/ui/          React 화면
src/app/         앱 진입점·레이아웃
tests/unit, tests/e2e
docs/work-log/   단계별 실행·미실행 기록
```

## 단계

CMS_DEVELOPMENT_GUIDE의 A~F 순서를 따릅니다. 진행 기록은 `docs/work-log/`에 있습니다.


## 클라우드 저장 개발 연결

실제 역사 저장·검증·게시의 Production 설정과 기존 TEST 검증 환경 분리는 [CMS 2차 운영 준비 기록](docs/work-log/cms-release-readiness-2026-12-09.md)을 참고하세요.

`feat/cloud-sync`는 기존 IndexedDB 자동 저장과 ZIP 백업을 유지하면서 명시적인 클라우드 저장 패널을 추가합니다. `VITE_STATION_API_ORIGIN`은 공개 API origin만 지정하며 Secret은 넣지 않습니다. 미설정이면 비활성입니다. 저장/게시 검토/운영 게시를 구분하고 실제 자료 사용 승인 전에는 전송하지 않습니다. 로컬 모의 R2와 모바일 연결 방법·검사·실제 배포 전 미완료 사항은 [작업 기록](docs/work-log/cloud-sync-2026-12-03.md)을 따릅니다. 실제 Cloudflare 연결/배포·운영 승인은 하지 않았습니다.

## HTTPS 클라우드 staging 준비

기존 클라우드 저장 8개 파일은 로컬 커밋 `631e38b`로 보존했습니다. R2는 모바일 Pages Preview에만 연결하며 CMS에는 바인딩을 만들지 않습니다. CMS 전체 사이트를 Access로 보호하고 `VITE_STATION_API_ORIGIN`을 지정합니다. 서로 다른 origin의 Access 로그인·쿠키·OPTIONS 설정은 실제 브라우저에서 확인해야 합니다. [설정 안내](docs/cloudflare-staging.md)를 따릅니다. 실제 배포와 원격 통합 검증은 아직 수행하지 않았습니다.
