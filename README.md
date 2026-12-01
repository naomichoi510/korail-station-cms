# korail-station-cms

코레일 역사 길안내 서비스의 **PC 관리자용 데이터 편집 CMS**입니다. 공통 기술 계약 1.1(`contract/v1.1/`)을 기준으로 역사·층·평면도·지점·방향성 구간·사진 안내를 편집하고, 브라우저(IndexedDB)에 저장하며, ZIP으로 주고받습니다.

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
