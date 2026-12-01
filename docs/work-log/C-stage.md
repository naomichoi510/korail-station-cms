# C단계 작업 기록 — 저장(IndexedDB)·구간 사진 연결

작성 2026-12-01 · 계약 1.1

사용자 우선순위(루트 편집과 사진 넣기 먼저, 출구·안내 정보는 루트 작업 이후)에 따라 C단계 중 **저장소와 구간 사진**을 먼저 구현했습니다. QR·목적지·메뉴(IA)·도착/출발 사진 편집 화면은 이후 작업으로 남겼습니다.

## 구현 내용

| 항목 | 내용 |
| --- | --- |
| 사진 파일 검사 | 10MB, 매직 바이트로 PNG/JPEG/WebP 판별(확장자·선언 MIME 불신), 헤더 크기, 확장자 일치, 브라우저 디코딩(createImageBitmap, EXIF 회전 미적용)으로 크기 일치 확인, SHA-256 |
| 사진 연결 | 구간마다 새 guidePhoto Asset(`<역>-A<번호>`, `assets/<id>.<ext>`) 생성. source=`provided`, usageApproval=pending, developmentOnly, 미검증. PhotoRef.assetRevision = Asset.revision |
| 사진 교체 | 새 Asset 발급(삭제 ID 재사용 없음), 쓰이지 않게 된 이전 Asset·파일 정리, guide revision 갱신·검증 무효화, 화살표 제거(이전 사진 기준), alt 유지(다시 확인 필요), 같은 바이트면 변화 없음 |
| 사진 해제 | photo·arrow를 null로, 고아 Asset·파일 정리(평면도 등 다른 참조 Asset은 유지) |
| 대체텍스트 | PhotoRef.alt 한영 입력. 자동 생성하지 않음 |
| 화살표 | 사진 위 클릭으로 위치(0~1), 방향 슬라이더(0~359°, 위 0°·시계 방향), photoRevision 결합. 사진 로딩 실패 시 미표시 |
| 일괄 연결 | 파일 이름 `DJN-E001.jpg`(구간 ID), `DJN-N001-N002.jpg`(출발-도착 지점), `DJN-N001_DJN-N002.jpg`. 같은 구간 중복 파일·미매칭은 건너뛰고 결과 표시. 반대 방향 구간에 복제하지 않음 |
| 미완성 표시 | 사진·사진 설명·제목·안내 문구·촬영 요구·랜드마크 한영 누락을 구간 목록/편집 화면에 표시. 공통 validator/BuildGuideSteps 판정이 아닌 CMS 표시용 |
| 저장소 | IndexedDB `drafts`(역→draft+메타)·`files`([역, 경로]→Blob). 한 트랜잭션 원자 저장, 요청 생성 오류 시 직접 abort, 참조되지 않는 파일·1.1이 아닌 draft 저장 거부 |
| 자동 저장 | 변경된 역사만 0.4초 뒤 저장, 상태 표시(저장 중/저장됨/실패·이전 저장본 유지). 시작 시 전체 복원, 마지막 역사 선택 기억. `navigator.storage.persist()` 요청 |
| 미리보기 파일 | `npm run build:preview` → `dist-preview/cms-preview.html` 단일 파일(자산 data URL). file://에서도 저장·복원 동작 확인 |

## 실행한 명령과 결과

| 명령 | 결과 |
| --- | --- |
| `npm run typecheck` | 통과 |
| `npm run lint` | 통과 |
| `npm test` | 7개 파일 70개 통과 (사진 9, 저장소 4 추가) |
| `npm run test:e2e` | 4개 통과 |
| `npm run build`, `npm run build:preview` | 통과 |
| `npm run verify:contract` | static-checks-passed, typecheck passed |
| 단일 HTML file:// 확인 | 새 역사 생성 → 새로고침 후 복원, 콘솔 오류 없음 |

C단계 E2E: 확장자 불일치 거부 → 사진 연결·한영 설명 → 화살표 → 교체 시 화살표 제거·설명 유지 → 파일명 일괄 연결 → 새로고침 후 지점·사진·설명 복원 → TEST 역 격리.

## 미실행·미구현

- QR 위치·목적지·메뉴(IA)·출발/도착 사진·단계 약도(stepMap) 편집 화면: 루트 작업 이후.
- 공유 자산(한 사진을 여러 구간에서 참조) 편집 UI 없음. 명령은 고아 정리만 처리.
- 사진 EXIF/개인정보 제거, 사진 사용 승인 절차: 별도(업로드 전 수행).
- ZIP 백업·가져오기: D단계. 브라우저 저장소는 백업이 아님.
- 저장 용량 초과 시 동작은 실제 브라우저 한도로 미검증.

## 추가 (사용자 요청: 지점에 어떤 사진이 붙었는지 보기)

- 지점을 선택하면 "이 지점에서 출발하는 구간 사진"·"이 지점으로 들어오는 구간 사진"을 썸네일로 표시(사진 없는 구간은 "사진 없음"), 클릭하면 그 구간 편집으로 이동.
- 지도 위 사진이 있는 구간의 출발 쪽 30% 지점에 카메라 표시, 마우스를 올리면 사진 미리보기, 클릭하면 구간 선택.
- 구간 목록에 사진 썸네일 표시.
- 사진 URL은 역사 단위로 object URL을 만들고 바뀌면 해제(`useAssetUrls`).
- E2E(C단계)에 카메라 표시·미리보기·지점별 사진 목록 확인 추가. 4개 통과, 단위 70개 통과.
