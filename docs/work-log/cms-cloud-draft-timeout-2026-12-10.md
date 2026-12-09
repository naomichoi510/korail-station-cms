# CMS 초안 ZIP 시간 초과 수정

기준은 Production c1791bb5a366fe944f10c39f6fe5050c3bd773f3이다. 관리자가 r1165 ZIP을 저장할 때 PUT 요청이 9.99초에 브라우저에서 취소됐고 HTTP 응답을 받지 못했다. 기존 10초 신호를 확인했다. 해당 운영 요청이 서버에 저장됐는지는 취소 기록으로 확인할 수 없었다.

## 변경

- 클라우드 초안 ZIP PUT과 ZIP GET의 제한을 120초로 연장했다. 서버 응답 헤더부터 응답 본문을 읽는 구간까지 같은 신호를 적용한다. revision 조회, 게시 검토 및 기타 경량 요청은 기존 10초를 사용한다.
- ZIP 저장 시간 초과 시 서버가 이미 저장했을 가능성과 최신 revision을 확인하는 방법을 표시한다. 저장 비교 확인을 취소하고, 다시 조회한 서버 ZIP과 비교하기 전에는 저장을 막는다. 서버 revision이 없는 경우의 명시적 최초 저장도 기존 조건을 따른다.
- 같은 탭에서 동일 출처·역사의 동시 저장을 차단한다. 요청은 자동으로 재시도하지 않는다. 서버 조건부 저장, 32MiB 한도, Access, R2, Preview/Production 환경과 게시 검증을 유지했다.
- 변경 파일은 src/cloud/client.ts, src/cloud/CloudSyncPanel.tsx, src/cloud/ReleaseConsole.tsx, tests/unit/cloud.test.ts, tests/e2e/live-cloud.spec.ts 및 이 기록이다.

## 실행 결과

| 검사 | 결과 |
| --- | --- |
| npm run test | 144개 통과. 11초 지연 ZIP 저장·다운로드, 120초 경계에서 취소, 일반 API 10초 유지, 연결 오류 구분, 중복 요청과 자동 재시도 방지 검증. |
| npm run test:e2e · npm run test:e2e:release | 일반 26개, 릴리스 1개 통과. 저장이 응답 전에 끊기더라도 revision 재조회와 서버 ZIP 비교가 필요하고 이전 비교 확인이 재사용되지 않는지 검증. |
| 격리 workerd · 임시 R2의 r1165 | 11.1초 대기 후 실제 클라이언트 경로로 보내 HTTP 201 수신까지 12.14초. 동시에 누른 저장 요청은 전송하지 않음. 저장본 다운로드 SHA-256이 원본과 동일. 명시적인 오래된 revision 요청 HTTP 409, 초안 공개 조회 HTTP 404. |
| npm run verify:contract · npm run lint · git diff --check | 통과. v1.1 계약 및 고정 모바일 사본 바이트 일치. |
| VITE_STATION_RELEASE_ENABLED=true npm run build | TypeScript와 Production 빌드 통과. 기존 번들 크기 경고가 남았다. |
| npm run test:exporter:mobile | 격리 Chrome에서 엄격한 합성 ZIP 두 개로 경로 8개 및 누락 3종 검출 통과. |

실제 운영 업로드 재시도, 운영 R2 수정, 환경 설정 변경, main 병합 및 배포는 수행하지 않았다. 배포 승인 이후에도 먼저 CMS에서 현재 서버 revision을 확인하고, 최신 서버 ZIP을 로컬 작업과 비교한 뒤 저장한다.
