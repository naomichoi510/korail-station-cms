# B단계 작업 기록 — 평면도 등록·지점·방향성 구간 편집

작성 2026-12-01 · 계약 1.1

## 구현 내용

| 항목 | 내용 |
| --- | --- |
| 역사 | "새 역사"로 1.1 빈 초안 생성 (역 ID 정규식 검사, 예: `DJN`). 역사별 작업 공간 분리(TEST와 섞이지 않음) |
| 평면도·층 | SVG 파일 가져오기 → 검사 → 층(`<역>-F<번호>`)과 floorMap Asset(`<역>-A<번호>`, `assets/<id>.svg`) 생성. contentHash(SHA-256)·byteLength·width/height·viewBox 저장, source=`provided`, usageApproval=pending |
| SVG 검사 | 5MB, UTF-8, 루트 svg, viewBox·크기 쌍(§5), DOCTYPE/ENTITY·script·foreignObject·image 등 비허용 요소·on* 속성·외부 href/url() 거부. 표시는 Blob object URL `<img>` (생성·해제 관리) |
| 축척 | 층별 metersPerUnit + scaleEvidenceRef. 둘 다 있어야 저장. 등록/변경 시 같은 층 구간 거리 일괄 재계산 |
| 거리 | 구간 geometry 길이 × 축척 → distanceMeters(source=`scaledMap`, evidenceRef=축척 근거, 0.001m). 축척 근거 없으면 null. 층간 구간은 계산하지 않음. 수동 값(survey/estimate)은 덮어쓰지 않음 |
| 지점 | 지도 클릭으로 추가(N), 드래그·숫자 입력으로 이동, 한영 이름, 역할(갈림길·랜드마크·이동수단·QR·목적지), 범위 밖 거부 |
| 구간 | 출발→도착 클릭으로 생성(E), 연속 클릭으로 이어 만들기, "반대 방향도 만들기" 시 독립 ID 2개+reverseEdgeId 상호 참조(사진·문구·검증 복제 없음), 나중에 반대 방향을 만들면 기존 구간과 자동 연결, 같은 방향 중복·자기 루프 거부 |
| 구간 속성 | 종류(단일 선택), 단차 없음(stepFree 예/아니요/확인 필요, 계단·에스컬레이터는 '예' 불가), 통행 상태(열림/폐쇄/확인 필요), 중간점 추가·끌어 옮기기·삭제, 안내 문구(제목·안내·랜드마크 한영, 촬영 요구 한국어) |
| 참조·삭제 | 구간·QR·목적지가 참조하는 지점은 삭제 차단하고 참조 ID 표시. 구간 삭제 시 반대 방향 참조 해제 |
| ID | 역 접두·종류·숫자 3자리 발급(`DJN-N001`), 삭제 ID 재사용 금지(종류별 발급 최댓값을 envelope 밖 메타에 보관) |
| revision·무효화 | 내용 변경 시 해당 객체 revision 갱신(끝 숫자 +1) + verification=unverified. 지점 이동 → 연결 구간·QR·목적지 무효화, 축척·geometry 변경 → 거리 재계산·구간 무효화, 문구 변경 → guide 무효화. 같은 값 재저장은 revision 불변. 변경마다 draft revision 갱신 |

## CMS 정책으로 정한 것 (계약에 형식 규칙 없음, 변경 가능)

- 새 ID 숫자 3자리 (`DJN-F003`, `DJN-N001`). 계약은 1~12자리 허용.
- revision 갱신: 끝 숫자 +1 (`r1`→`r2`, `DJN-A001-r1`→`DJN-A001-r2`).
- 저장 좌표 소수 둘째 자리.
- 새 구간 stepFree 기본값: 계단·에스컬레이터 false, 그 외 true(편집 가능, 미검증 상태).

## 실행한 명령과 결과

| 명령 | 결과 |
| --- | --- |
| `npm run typecheck` | 통과 |
| `npm run lint` | 통과 |
| `npm test` | 5개 파일 57개 통과 (명령 규칙 18, SVG 파일 검사 10 포함) |
| `npm run test:e2e` | 3개 통과 |
| `DJN_3F_SVG=<대전역 3층 SVG> npm run test:e2e` | 3개 통과 (실제 대전역 평면도로 B단계 시나리오 확인, 파일은 저장소 미포함) |
| `npm run build` | 통과 |
| `npm run verify:contract` | static-checks-passed, typecheck passed |

B단계 E2E: 새 역사 DJN → 위험 SVG 거부 → 3층 평면도 추가 → 축척 0.133 등록 → 지점 3개 → 양방향 구간 4개 → 거리 자동 계산(≈39.9m) → 참조된 지점 삭제 차단 → 지점 드래그 이동 → 한영 이름 → TEST/DJN 역 격리.

## 미실행·미구현

- 저장(IndexedDB)·새로고침 복원: C단계. 현재 편집 내용은 브라우저 메모리에만 있음.
- 사진 연결·화살표·QR·목적지·메뉴: C단계. 지점 이동 시 QR/목적지 무효화 로직은 있으나 편집 화면은 C단계.
- ZIP 가져오기/내보내기와 ZIP 경계 검사: D단계.
- 층간 구간은 명령 수준에서 지원(geometry=[], 종류 제한)하나 현재 3층만 있어 화면 흐름은 미검증.
- 실행 취소(undo) 없음.
