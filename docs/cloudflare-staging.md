# CMS 팀용 HTTPS staging 설정

2026-12-03. 실제 리소스 생성·배포·원격 로그인 검증은 미실행입니다.

- 브랜치 `feat/cloud-sync`, 기존 클라우드 작업 로컬 보존 커밋 `631e38b`(부모 `0ab154f`). main/IndexedDB/계약 정본은 변경하지 않습니다.
- 별도 Pages 프로젝트 제안 이름 `station-qr-guide-cms`. GitHub `naomichoi510/korail-station-cms`, **Production branch `main` / Preview branch `feat/cloud-sync`**, Vite `npm run build`, 출력 `dist`, 루트 저장소 루트.
- 해당 새 CMS 프로젝트의 테스트 사이트 전체(루트·브랜치 별칭·해시·자산)에 Cloudflare Access를 적용합니다. 편집자만 Allow하며 API에는 동일한 사용자의 검증된 sub에 TEST 쓰기 권한을 따로 부여합니다. Access 로그인만으로 게시 권한을 주지 않습니다.
- **Preview 환경에만** 환경변수 `VITE_STATION_API_ORIGIN=https://feat-cms-cloud-sync.station-qr-guide.pages.dev` (제안값; 실제 모바일 API의 stable Preview 별칭으로 변경 가능). 빌드 시 공개 값이며 설정 후 재빌드가 필요합니다. 실제 API Secret/토큰/쿠키는 넣지 않습니다.
- CMS에는 R2 binding, R2 키, TAGO 키, 서버의 `STATION_ADMIN_ROLES`를 넣지 않습니다. 비공개 R2는 모바일 Pages의 Preview `STATION_DATA` 한 곳에서 관리합니다.
- 서버는 TEST 합성 자료만 staging에 저장하며 운영 게시를 거부합니다. 사진/지도 권한이 확인되지 않은 실제 역 자료는 업로드하지 않습니다.

## Access와 CORS

모바일 API Preview 주소를 직접 열어 Access에 로그인한 다음 CMS에 로그인/새로고침합니다. 클라이언트는 credentials include를 사용하며 자동 로그인 redirect를 성공 API 응답으로 소비하지 않습니다. 서버의 `STATION_CMS_ORIGIN`은 CMS의 실제 HTTPS origin 한 개와 정확히 같아야 합니다.

API Access application의 Advanced settings → CORS에서 OPTIONS만 원서버로 보내거나, 서버와 일치하는 OPTIONS 응답을 Access가 제공하도록 설정합니다. 실제 GET/PUT/POST의 JWT·역할 검사는 유지합니다. Methods GET/PUT/POST/OPTIONS, Headers Content-Type/If-Match/If-None-Match/X-Station-Intent, credentials true, 정확한 CMS Origin을 사용합니다. 와일드카드/인증 해제로 우회하지 않습니다.

서로 다른 pages.dev 사이트에서는 브라우저 개인정보 보호에 따라 쿠키가 차단될 수 있습니다. 실제 PC/Safari에서 저장을 확인하기 전에는 원격 연동 성공으로 표시하지 않습니다. 실패하면 같은 site의 팀용 커스텀 도메인 또는 검증된 서버 프록시를 별도 검토합니다. 현재 프록시는 구현하지 않았습니다. [공식 CORS 안내](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/cors/).

## 다음 실행 순서

1. 모바일 저장소의 `docs/cloudflare-staging-runbook.md`에서 전체 Access/R2/역할/Production 격리 체크리스트를 확인합니다.
2. 새 CMS Pages 프로젝트와 Access를 사용자가 직접 설정합니다. 초기 생성이 즉시 배포를 시작하면 Draft API는 보호 설정 전 활성화하지 않습니다. 기존 CMS main/다른 작업을 덮어쓰지 않습니다.
3. 두 저장소의 추가 staging 변경을 각각 검토·커밋한 후, 별도 배포 승인과 원격 fetch 확인을 거쳐 개발 브랜치만 푸시합니다. 현재 작업은 푸시하지 않습니다.
4. 편집자가 TEST를 선택하고 기존 편집 기능으로 합성 노드/사진/문구를 바꾼 뒤 클라우드에 저장합니다. revision A를 확인합니다.
5. 읽기 전용 팀원이 모바일 `/preview/cloud/TEST`에 Access 로그인 후 A를 불러와 경로 계산과 사진 안내를 확인합니다. 소스 설치/수동 ZIP 전달은 필요하지 않습니다.
6. CMS에서 B를 저장해도 진행 중인 안내 A가 유지되는지, 모바일의 명시적 최신 조회 후 B가 반영되는지 확인합니다. 권한 없는 저장·실패한 저장·게시의 차단도 확인합니다.

검증: 보존 전 build/lint/단위 104/E2E 8/계약 검증 통과. 추가 사진 승인 차단 검사를 포함한 최종 단위 105·E2E 8·build/lint/계약 검사도 통과. 추가 변경은 설정 예시·문서·클라우드 패널의 사용 권한 차단 사유와 회귀 검사입니다. App.tsx·편집 UI·IndexedDB는 추가 수정하지 않습니다. 실제 HTTPS/Access·쿠키·원격 R2·실기기 검증은 남아 있습니다.

## 새 사진 업로드의 미완료 승인 절차

기존 사진 교체 명령은 신규 파일을 provided/pending으로 생성합니다. 따라서 일반 CMS UI에서 새 사진을 올린 후 클라우드 저장하면 사용 권한 승인이 없어서 차단됩니다. 클라우드 패널은 이 사유를 명시하고 로컬/서버 버전을 보존합니다. 메타데이터를 자동 synthetic/approved로 바꾸지 않습니다. 승인 메타데이터를 확정하는 CMS 절차는 아직 없으므로 사진 교체의 원격 종단 검증 전에 별도 승인 절차가 필요합니다. 초기에는 이미 합성 출처가 명시된 TEST 자산과 노드/문구 변경으로 저장·조회부터 확인합니다. 이 제약을 해결하려고 실제 파일 권한을 창작하거나 임의로 승인하지 않습니다.

## 2026-12-04 최종 보존 점검의 브랜치 계획

Cloudflare CMS Production branch는 main으로 유지하고 feat/cloud-sync는 Preview branch로 사용합니다. 두 브랜치 모두 npm run build / dist 구성을 사용할 수 있으며 브랜치명을 코드에서 운영 승인으로 해석하지 않습니다. API origin은 CMS Preview에만 등록하고 Production에는 넣지 않습니다. 모바일 서버의 STATION_CMS_ORIGIN도 CMS Preview 별칭과 정확히 일치시킵니다. 실제 대시보드의 Production branch·Preview 허용 목록·환경변수·Access 설정은 별도 사용자 확인 사항이며 이번 작업에서 변경하지 않습니다.
