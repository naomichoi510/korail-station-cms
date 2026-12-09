# 대전역 현장 시험 공급 및 종료 절차

기존 대전역 초안과 정식 Published는 기존 저장 위치와 검사를 사용한다. 기간을 입력하면 station-cloud/v1/real-station-release/DJN/pilot/의 별도 시험 초안·운영 확인 기록·Published 포인터를 쓴다. 시험 사본은 실제 설치를 확인한 활성 QR, 목적지와 현장에서 걸은 방향 구간을 지정해 만들고 공개 승인을 받은 사진만 포함한다. 전체 초안에서 미완성 목적지를 삭제할 필요가 없다.

## 승인 후 배포 설정

- CMS station-qr-guide-cms의 Production 호스트는 station-qr-guide-cms.pages.dev다. 기존 STATION_RELEASE_DATA, STATION_RELEASE_STATION_ID=DJN, Access 및 역할은 유지한다. 초안 편집자는 기존 canWrite, 통행·미디어 확인과 게시 실행은 기존 canPublish 권한이 필요하다. 정식 게시 스위치 STATION_PUBLISH_ENABLED는 이번 시험을 위해 변경할 필요가 없다.
- 시험 종료 시각을 관리자가 정해 CMS Production에 STATION_DJN_PILOT_UNTIL로 등록한다. 형식은 UTC YYYY-MM-DDTHH:mm:ss.sssZ다. 승인 전에는 STATION_DJN_PILOT_PUBLISH_ENABLED=false를 유지한다. 시험 게시 승인 후에만 true로 바꾼다.
- CMS 관리 화면과 /api/admin/*는 Access 인증을 유지한다. 기존 Access 앱이 공개 API를 막는 경우 승인 이후 /api/stations/DJN/pilot/* 경로에만 더 구체적인 공개 규칙을 적용한다. 비로그인 관리자 화면과 API가 여전히 차단되고 공개 경로에는 로그인 리다이렉트가 없는지 확인한다. STATION_PUBLIC_MOBILE_ORIGIN에는 실제 모바일 HTTPS origin을 등록하고 API는 no-store를 유지한다. [Cloudflare Access 경로 규칙](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/app-paths/)
- CMS와 모바일 PR의 병합 커밋에도 [CF-Pages-Skip]을 제목 앞에 둔다. 모바일 프로젝트는 Production·Preview 자동 배포가 활성화되어 있으므로 병합 메시지를 직접 유지할 수 없으면 배포 승인 시점까지 병합하지 않는다. [Cloudflare Pages 배포 생략](https://developers.cloudflare.com/pages/configuration/git-integration/github-integration/)

승인 후 SHA를 확정하고 각 저장소의 클린 체크아웃에서 별도로 빌드한다. 직접 업로드는 functions 디렉터리가 있는 프로젝트 루트에서 실행한다. 모바일의 기존 현장 테스트 홈 및 의견 수집 빌드 환경도 평소 값으로 유지한다.

    # CMS 저장소 루트
    npm ci
    VITE_STATION_RELEASE_ENABLED=true VITE_DJN_PILOT_ENABLED=true npm run build
    # 배포 승인 후에만 실행
    npx wrangler@4.166.0 pages deploy dist --project-name station-qr-guide-cms --branch main --commit-hash "$(git rev-parse HEAD)" --commit-dirty=false

    # 모바일 저장소 루트
    npm ci
    VITE_SERVICE_MODE=operational VITE_CLOUD_DATA_ENABLED=true VITE_PUBLISHED_STATION_ID=DJN VITE_STATION_CLOUD_ORIGIN=https://station-qr-guide-cms.pages.dev VITE_DJN_PILOT_ENABLED=true npm run build
    # 배포 승인 후에만 실행
    npx wrangler@4.166.0 pages deploy dist --project-name station-qr-guide --branch main --commit-hash "$(git rev-parse HEAD)" --commit-dirty=false

## 최소 현장 절차

1. 전체 서버 초안을 ZIP으로 백업하고 정상 revision을 확인한다. r1212는 별도 현장 검토 작업본이다. 최신 전체 초안에서 현장 정보를 편집한다. 성심당 D001을 먼저 걸어서 확인한다. 같은 N050 구간이 맞으면 D002·D003을 함께 확인한다. 미확인 QR과 D004는 선택하지 않는다.
2. QR 관리에 부착면별 실제 노드를 등록한다. 부착 위치, 첫 이동 방향 및 스캔을 확인한 QR만 활성 상태로 전환한다. 사진 교체 시 방향 적용과 1600px WebP 최적화가 자동 적용된다. 전후 사진을 직접 대조해 같은 시점·구도의 화살표만 유지한다. 새 해시·revision에 해당하는 실제 사진 사용 권리를 기록한다. 단일 참조 사진은 ID를 유지하며 공유 자산은 다른 구간을 보호하기 위해 새 ID를 쓴다.
3. 백업·클라우드의 **DJN 현장 시험용 사본 만들기**에서 확인한 QR·목적지·방향 구간을 선택한다. 확인한 항목을 체크한 뒤 실제 시각, 확인 근거, 새 사진 사용 근거를 적용한다. 안내 사진은 필수이며 기존 임시 이미지의 해시가 검출되면 게시가 차단된다. 사진 합계 64MP, ZIP 32MiB, 공개 파일 합계 32MiB를 확인한다.
4. **DJN 시험 초안 클라우드 저장**에서 현재 revision 확인 후 저장한다. 시간 초과 후에는 현재 서버 revision을 읽어 저장 여부를 확인한다. 시험 게시 콘솔에서 현재 revision에 미디어 검토·통행 확인·게시 승인 근거를 입력한다. 방향 구간별 상태를 모두 입력한다. 설정된 통행 확인 시간창이 지나면 길안내가 중단되므로 실제 상황을 다시 확인하고 기록한다. 사전 검사가 준비 상태일 때만 게시한다.
5. 관리자 로그인이 없는 실제 이용객 기기에서 QR을 스캔한다. 성심당부터 실제 방향·사진·목적지와 이동시설 제약을 확인하고 다른 목적지도 걸어 본다. 게시 revision 변경은 QR 재진입 또는 홈 새로고침으로 반영된다. 앱을 다시 배포할 필요가 없다.

## 중단 및 복구

- 현장 통행 제한은 해당 게시 revision의 통행 기록을 즉시 갱신하거나 철회한다. 미디어 승인 철회도 같은 revision에 적용한다.
- 시험을 즉시 끝낼 때는 만료 설정을 제거하거나 종료 시각을 앞당기고 시험 게시 스위치를 false로 바꾼다. 스위치만 내리면 이미 공개된 시험 revision의 조회는 만료까지 계속된다. 기존 포인터 및 R2 자료는 보존할 수 있다.
- 코드 복구 시 Pages Deployments에서 이전 CMS 배포 ID 1c312dd2-0c5f-4b0c-a62b-c1704bbdeeb0 및 모바일 배포 ID fe774a34-001a-419c-aab0-74e4b349d0d1을 확인한다. 정식 모드 전환은 일반 v1.1 게시를 별도로 검증하고 모바일 시험 빌드 설정을 제거한다.

## 검증 범위

합성 fixture로 CMS 서버 저장·미디어·통행·게시·후속 revision을 실행하고 Chromium 모바일에서 QR·안내·직접 주소 차단·만료를 확인한다. 사진 시험에서 실제 브라우저가 EXIF 방향을 적용해 2200×1100 JPEG를 800×1600 WebP로 변환한다. 운영 Access·R2와 실제 현장 확인·승인 자료는 이 검사에서 사용하지 않는다.
