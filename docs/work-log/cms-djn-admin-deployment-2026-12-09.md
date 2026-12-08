# DJN 팀원용 CMS 배포 및 등록 인계

2026년 12월 9일 KST. 이 환경은 대전역 편집자에게 공유 초안을 제공한다. 이용객용 Published/API 접근, QR 배포 및 모바일 배포는 후속 작업이다.

## Git 및 배포 순서

- 기능 후보는 `946304aedc54e2bac1850c6dd79a3d241bf3ffba`다. 원본 `naomichoi510/korail-station-cms`의 검토 시작 시점 main `0ab154f17fe230188c2e0c1de16db4a43a02e297`을 포함한다. 팀원 UI·층 명령, cloud-sync, 실제 역사 저장·게시, 데스크톱·메뉴·운영시간 수정 및 회귀 테스트가 후보 Git 이력에 있다.
- GitHub 검토 브랜치와 Git만 먼저 통합할 경우 병합 커밋 제목에 `[CF-Pages-Skip]` 접두사를 사용한다. 이 접두사는 Pages의 Git 자동 배포를 건너뛰고, GitHub 검토·보호 규칙은 그대로 적용된다. 배포 대상 프로젝트와 기존 Git 연동을 관리자 대시보드에서 재확인한다. 보호 정책과 저장소 설정이 준비되면 해당 main SHA를 명시하여 배포한다. [Pages GitHub 연동](https://developers.cloudflare.com/pages/configuration/git-integration/github-integration/)
- `http://127.0.0.1:49181/`의 로컬 등록판과 IndexedDB는 계속 사용한다. 이 주소의 자료는 운영 HTTPS로 자동 이동하지 않으므로 최신 백업을 관리자 사이트에서 한 번 가져온다.

## Cloudflare 관리자 설정

1. **Workers & Pages → CMS 프로젝트 → Settings → Build → Branch control**에서 연결 저장소와 현재 활성 배포 SHA를 확인한다. 대상 저장소는 원본 CMS, Production branch는 `main`이다. 기존 CMS 프로젝트를 우선 사용하되 다른 서비스를 운영하는 프로젝트의 연결을 바꾸지 않는다. 설정 준비 중에는 CMS의 자동 Production 배포를 중지할 수 있으며, 검토 브랜치가 Preview 자동 배포 대상으로 들어가지 않는지 확인한다. 기존 TEST 프로젝트·바인딩은 그대로 유지한다. Root는 저장소 루트, Build command는 `npm run build`, Output directory는 `dist`다. Node는 지원되는 22.22.2 이상 22.x를 지정한다. 검증 기준은 호환 날짜 `2026-11-01`, `nodejs_compat`다. [브랜치 배포 제어](https://developers.cloudflare.com/pages/configuration/branch-build-controls/) · [Pages 빌드 설정](https://developers.cloudflare.com/pages/configuration/build-configuration/)
2. **Zero Trust → Access controls → Applications → Create new application → Self-hosted and private**에서 팀원용 HTTPS 호스트 전체에 관리자 정책을 적용한다. `/api/admin/*`와 다른 경로를 모두 정책에 포함하고 이번 단계에서는 `/api/stations/*` 공개 예외를 두지 않는다. Allow에는 관리자가 확인한 팀원 이메일 또는 팀 그룹만 넣는다. `pages.dev` 기본 호스트와 Preview 별칭·해시 주소의 보호도 각각 확인한다. 커스텀 도메인이 새로 필요한 경우 Pages에서 도메인의 활성 상태를 먼저 확인하고, 데이터 연결 전 Access 정책을 적용한다. [Access 애플리케이션](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/) · [Pages 기본 도메인 및 Preview 보호](https://developers.cloudflare.com/pages/platform/known-issues/#enable-access-on-your-pagesdev-domain)
3. **R2 Object Storage → Create bucket**에서 DJN 전용 비공개 버킷을 준비한다. 이미 DJN 전용 버킷을 사용하는 경우 기존 데이터와 게시 포인터 유무를 확인한다. R2 공개 개발 URL과 버킷 커스텀 도메인은 비활성화한다. **Workers & Pages → CMS 프로젝트 → Settings → Bindings → Add → R2 bucket**에서 Production에만 `STATION_RELEASE_DATA`로 연결한다. TEST·Preview에는 같은 버킷을 연결하지 않는다. [Pages R2 바인딩](https://developers.cloudflare.com/pages/functions/bindings/#r2-buckets)
4. **Workers & Pages → CMS 프로젝트 → Settings → Variables and Secrets → Production**에 아래 값을 적용한다. Access 앱 audience와 인증된 사용자의 JWT `sub`는 운영 관리자가 확인한다. `sub`는 이메일 주소를 넣는 칸이 아니다. 실값·JWT·Secret은 저장소와 대화에 올리지 않는다.

| 이름 | 관리자 입력 |
| --- | --- |
| `VITE_STATION_RELEASE_ENABLED` | `true`. CMS 빌드 변수 |
| `STATION_CLOUD_ENABLED`, `STATION_CLOUD_ENV` | `true`, `real-station-release` |
| `STATION_RELEASE_STATION_ID`, `STATION_RELEASE_HOSTNAME` | `DJN`, 관리자용 공식 HTTPS hostname만 입력. 포트·경로 없이 입력 |
| `STATION_RELEASE_DATA` | DJN 전용 Production R2 바인딩 |
| `STATION_CONTROL_MAX_MINUTES` | 서버 구성에 필요한 양의 정수. 실제 운영자가 정한 통행 확인 유효 분 |
| `STATION_ACCESS_TEAM`, `STATION_ACCESS_AUD` | `<team>.cloudflareaccess.com` 형식의 Team host와 해당 관리자 Access 앱 audience |
| `STATION_ADMIN_ROLES` | Secrets로 저장. 실제 팀원 `sub`별 DJN 읽기·쓰기 권한 |
| `STATION_PUBLISH_ENABLED` | `false` 유지 |
| `STATION_PUBLIC_MOBILE_ORIGIN` | 이번 단계에서는 설정하지 않음. 현재 편집은 동일 출처 |

편집자용 `STATION_ADMIN_ROLES` 형식은 다음과 같다. 검토 전용 사용자는 `canWrite`도 `false`로 지정한다.

```json
{
  "<verified_access_sub>": { "stations": ["DJN"], "canWrite": true, "canPublish": false }
}
```

5. 설정과 접근 보호를 확인한 관리자는 원본 main의 최종 병합 SHA를 별도 클린 체크아웃에서 열고 CMS 프로젝트 이름을 확인한 뒤 아래처럼 명시적으로 배포할 수 있다. 기존 배포와 데이터 등록 작업 경로는 재사용하지 않는다. **Workers & Pages → CMS 프로젝트 → Deployments**에서 Production SHA와 호스트를 확인한다. 기존 배포로 되돌릴 때는 이전 Production 배포의 **Rollback to this deployment**를 사용한다. 코드 롤백은 R2 초안을 되돌리지 않는다. [Git 연동 프로젝트 수동 배포](https://developers.cloudflare.com/pages/configuration/git-integration/#disable-automatic-deployments) · [Wrangler Pages 배포](https://developers.cloudflare.com/workers/wrangler/commands/pages/#pages-deploy) · [Pages 롤백](https://developers.cloudflare.com/pages/configuration/rollbacks/)

   ```sh
   npm ci
   VITE_STATION_RELEASE_ENABLED=true npm run build
   npx wrangler@4.166.0 pages deploy dist --project-name "<확정 CMS 프로젝트 이름>" --branch main --commit-hash "$(git rev-parse HEAD)" --commit-dirty=false
   ```

6. 실제 자료 연결 전 외부 네트워크의 새 프로필에서 미인증 루트·관리 API가 Access로 차단되는지 확인한다. 승인 팀원이 로그인하면 `GET /api/admin/stations/DJN/release`가 `canWrite=true`, `canPublish=false`, `publicationEnabled=false`를 반환해야 한다. 공개 API는 익명 사용자에게 제공하지 않으며, 초기 DJN R2에는 Published 포인터가 없어야 한다.

## 실제 DJN 초안 등록과 두 계정 검증

1. 첫 편집자는 49181에서 최신 로컬 저장과 ZIP을 확보한다. 확인한 `DJN-djn-draft-r4-20261209-0338.zip`에는 지도 1개와 승인 대기 자산 1개가 있다. 실제 자료별 승인 근거를 받은 뒤 **백업·클라우드 → 자료 검증 기록**에서 승인 근거를 등록한다. 클라우드 초안 저장은 게시 스위치와 독립적이며, 사용 승인 대기 상태의 비합성 자산은 서버가 받지 않는다. 업로드 승인이 확인될 때까지 브라우저에서만 작업하고 ZIP을 보관한다.
2. 승인된 운영 CMS 호스트에서 Access 로그인 후 **백업·클라우드**에서 ZIP을 가져온다. `DJN`과 지도, 기존 서버 revision을 비교한다. 공유 초안이 이미 있으면 초기 ZIP으로 덮지 않는다. 최초 저장 또는 관리자와 합의한 편집본만 **클라우드에 저장**하고, 반환된 서버 revision과 해당 ZIP SHA-256을 기록한다.
3. 둘째 편집자는 독립 브라우저 프로필과 본인 계정으로 접속한다. **백업·클라우드**에서 서버 상태를 조회하고 같은 서버 revision의 ZIP을 내려받거나 복원한다. 복원 전에 자신의 미저장 로컬 작업을 ZIP으로 보관한다. 관리자가 승인한 실제 편집을 팀원이 저장하면 첫 편집자가 갱신된 revision을 확인한다.
4. 두 계정이 같은 revision을 바탕으로 저장할 때 한 저장만 성공하고 다른 요청은 409로 막힌다. 409를 받으면 자기 브라우저의 ZIP을 보관하고 서버의 최신 초안과 비교한 뒤 편집을 다시 적용한다. 실제 공유 R2에서 충돌 테스트를 위한 임의 변경·삭제를 수행하지 않는다.
5. 팀원 인계에는 확인된 **관리자용 HTTPS 주소**와 편집 권한, 최신 DJN 초안 revision, 백업·복원 순서만 포함한다. 일반 이용객용 URL이나 QR은 발행하지 않는다.

## 검증 기록

- 현재 후보에서 `git log`, `git diff`, `git ls-tree`로 main 대비 이력과 계약 v1.1 불변을 확인했다. `unzip -tq`와 SHA-256으로 실제 로컬 r4 백업 무결성을 확인했다. 실제 ZIP을 Git이나 클라우드에 업로드하지 않았다.
- 기존 후보의 Vitest 134개, Playwright 21개, 합성 Exporter 경로 8개, 계약·타입·ESLint·빌드·Pages Functions 컴파일 기록은 앞선 [운영 인계](cms-djn-production-handoff-2026-12-09.md)에 있다.
- 로컬 Wrangler Pages workerd와 임시 R2에서 서로 다른 합성 편집자 JWT를 실행했다. 첫 계정 저장, 두 번째 계정의 동일 SHA revision 및 ZIP 복원, 두 번째 저장 후 첫 계정 조회, 동시 저장 201/409, 익명 및 읽기 전용 쓰기 거부, 공개 초안 미노출, 게시 OFF에서 게시자 요청 403을 확인했다. 이 검증은 실제 Cloudflare Access·R2, 실제 팀원 또는 DJN 데이터 검증을 포함하지 않는다.
- 현재 세션의 `wrangler pages project list`는 기존 인증이 없어 실행되지 않았다. 실제 프로젝트명·HTTPS 호스트·Access 정책·팀원 권한·DJN R2와 외부 네트워크 두 계정 검증에는 관리자 조작이 필요하다. Published와 모바일 배포는 별도 승인 후 진행한다.
