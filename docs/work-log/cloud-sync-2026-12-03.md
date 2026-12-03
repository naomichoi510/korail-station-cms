# 클라우드 저장 연결 — 2026-12-03

기준은 main `0ab154f17fe230188c2e0c1de16db4a43a02e297`이며 새 `feat/cloud-sync` 브랜치입니다. 작업 전과 App 연결 직전에 원격 main이 같은 커밋임을 확인했습니다. 자동 merge/원본 main 변경/커밋/푸시는 하지 않습니다.

## 변경 범위

- `src/cloud/client.ts`: 기존 exportStationZip과 실제 파일을 자동 HTTP 전송합니다. 공개 빌드 설정의 정확한 API origin만 사용하고 Access cookie를 credentials로 전달합니다. Secret·R2 키를 브라우저에 넣지 않습니다. 실제/제공 자료는 usageApproval이 approved이기 전 전송하지 않습니다.
- `src/cloud/CloudSyncPanel.tsx`: 명시적 저장·서버 revision·실패/충돌·추가 로컬 수정 표시·게시 검토 요청. 성공 snapshot과 현재 편집 workspace를 구분합니다. 저장은 운영 공개가 아닙니다. 다른 편집자의 409를 자동 재시도로 덮어쓰지 않습니다.
- `src/app/App.tsx`: 초기에는 수정하지 않았으며 서버/모바일 연결이 입증된 뒤 import와 왼쪽 패널의 컴포넌트 한 개만 연결했습니다. 기존 편집 명령·IndexedDB·백업·CSS는 변경하지 않았습니다.
- `tests/unit/cloud.test.ts`: origin/HTTP 실패/정상 revision·exporter 재사용·CAS·cookie 옵션·원본 workspace 보존.

양쪽 v1.1 계약 파일은 그대로입니다. API는 별도 모바일 Pages Functions에 두고 CMS 관리자 페이지와 API 관리자 경로를 각각 Access로 보호하는 구조입니다. CMS 서버/SQL/VPS/DB는 추가하지 않았습니다. 상세 교환 계약은 모바일 저장소 `docs/cms-cloud-sync.md`를 함께 전달합니다.

## 실행 방법

모바일 저장소에서 `npm run dev:cloud-local`, 이 저장소에서 다음 명령을 실행합니다.

```sh
VITE_STATION_API_ORIGIN=http://127.0.0.1:4189 npm run dev -- --host 127.0.0.1 --port 5189 --strictPort
```

5189 CMS에서 TEST를 선택해 저장하고 4189 모바일의 `/dev/cloud/TEST`에서 조회합니다. 서버·R2·인증은 localhost 전용 Mock이며 실제 Cloudflare·인증키·TAGO를 사용하지 않습니다. 재시작하면 모의 R2가 사라집니다. 기본 DJN의 제공 지도는 사용 권한 미승인 상태라 클라우드 전송을 거부합니다. 실자료를 테스트 업로드하지 않습니다.

실제 배포는 별도 Pages 프로젝트, `npm run build`/`dist`, 관리자 Access, `VITE_STATION_API_ORIGIN=<정확한 HTTPS API origin>`이 필요합니다. API Access 로그인·CORS/preflight/credential cookie를 확인해야 하며 Safari의 third-party cookie 설정에서도 재검증해야 합니다. 설정/리소스 생성/실제 배포는 이번에 하지 않았습니다.

## 게시 및 미완료

패널은 게시 **검토 요청**만 보냅니다. publish 버튼이나 승인 상태 자동 변경은 없습니다. 서버의 공식 검증·정확한 revision·게시 권한·사람의 운영 승인과 독립 운영 미디어 검사가 필요합니다. 실제 Functions의 운영 미디어 검사 및 최신 통행 통제 제공자는 아직 미연결이라 운영 게시/실제 길 안내는 차단됩니다. 현장·사진·자료 사용 권한·운영 승인은 이 기능의 개발 완료와 별개입니다.

## 검증 기록

- 기존 101개 + 클라이언트 3개, CMS 단위 104개 통과.
- CMS build/typecheck/lint 통과. 기존 E2E 8개 통과(PW_CHANNEL=chromium).
- 두 저장소 실제 소스의 localhost 통합 검사: 실제 CMS 편집·exporter·저장 클라이언트 → 모의 R2 → 모바일 갱신·기존 안내 고정, 실제 저장 버튼·검토 요청·IndexedDB/백업 유지, 합성 Published 소비·버전 고정·통행 통제 차단을 검사합니다.
- 두 CMS Vite 서버를 동시에 실행했을 때 원본 Vite의 프로세스 잠금으로 한 번 시작에 실패했습니다. 우회하거나 설정을 바꾸지 않고 순차 실행하여 기존 E2E 8개가 통과했습니다.
- npm ci에서 현재 Node 22.20이 jsdom 등의 선언 엔진 범위(22.22.2 이상)보다 낮다는 경고가 있었으나 위 검사는 통과했습니다. 팀 재현 환경은 의존성의 공식 엔진 범위에 맞추는 것이 좋습니다. 원본 lockfile/엔진 설정은 변경하지 않았습니다.
- 실제 Access/R2/Cloudflare 배포·운영 자료·Safari/VoiceOver 검증은 미실행입니다.
