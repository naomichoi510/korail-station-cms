# UI 디자인 적용 작업 기록 (브랜치 ui/redesign-01)

작성 2026-12-08 · 계약 1.1 (변경 없음)

Figma(관리자시스템) 디자인과 「길안내 관리자 시스템 프론트엔드 화면 명세」를 화면 코드에 적용하는 작업입니다. 기능·데이터·저장은 기존 코드를 따르고, 화면만 `src/ui/admin/`에 새로 만듭니다. 기존 앱(`src/app`)·도메인·저장·계약 파일은 바꾸지 않았습니다. 새 화면은 아직 앱 첫 화면에 연결하지 않았고, 개발 서버 `/src/ui/admin/preview/index.html`(빌드 제외)에서 Figma 예시 값으로 확인합니다. 예시 값은 실제 역 자료가 아닙니다.

## 단계별 내용

| 단계 | 커밋 | 내용 |
| --- | --- | --- |
| 1 | `0060727`, `43a0851` | 디자인 토큰(`tokens.css`), 공통 컴포넌트(`components/*`, `components.css`), 편의시설 표 화면 |
| 2 | `6acaae8`, `2bb6d70` | 교통수단 유형별 표(버스·지하철·택시·주차장·기본), 분류 추가 흐름, 좁은 창에서 가로 스크롤 없음 |
| 3 | `488197a`, `72ae85b` | 출입구 화면(`screens/ExitScreen.tsx`): 시내버스·주차장 읽기 전용 요약 표, 주변 가볼만한 곳 수정 표, 사이드바 출입구 목록, 사이드바 목록 드래그·우클릭 메뉴·더블클릭 이름 변경, 패널 안 스크롤 |
| 4 | `4471b4e`, 이 커밋 | 기본정보 화면(`screens/HomeScreen.tsx`): 역 선택 드롭다운(검색·역 추가), 바로가기 3개, 역 운영 정보 바로 고치기, 시설 운영 정보 표 |

v1.1에 없는 값(시설 운영 시간·휴무·상태·사진·웹 노출, 교통수단, 출입구, 주변 장소)은 화면에서만 바뀌고 저장·백업에 들어가지 않습니다(`TODO(contract)` 주석).

## 4단계 실행한 명령과 결과 (3단계도 같음)

| 명령 | 결과 |
| --- | --- |
| `npm run typecheck` | 통과 |
| `npm run lint` | 통과 |
| `npx vitest run` | 10개 파일 101개 통과 |
| `npx playwright test` | 8개 통과 |
| `npm run build` | 통과 |
| `npm run verify:contract` | 통과 (계약 패키지 변경 없음) |
| 미리보기 스크린샷(1440·1280·1100) | 가로 스크롤 없음(scrollWidth = 창 폭) |

## 미실행

- 새 화면을 앱에 연결하는 일(기본정보 단계에서 `src/app/main.tsx` 변경과 E2E 영향 확인 후 진행).

## 5단계: 지도 편집기 (Figma 558:8018 · 558:8068 · 558:7599)

### 만든 것 (CMS, src/ui/admin)
- `screens/FloorListScreen.tsx`: 층 목록 카드(지도 미리보기 `<img>` · 지도 SVG · 원본 평면도 · 축척 · `지도 편집`)와 점선 `층 추가` 카드. 기본정보의 `지도 편집` 바로가기로 들어감(사이드바는 기본정보 선택 상태, Figma와 같음).
- `components/FloorModal.tsx`: 층 추가 창. 층 번호(정수 1 이상, 기존 addFloorWithMap 규칙) · 이름 · 지도 SVG(기존 `inspectSvgFile`로 검사) · 원본 평면도(화면만, TODO(contract)) · 축척(지도 1단위 = ? m, 축척 근거 — 기존 setFloorScale 입력과 같음).
- `screens/MapEditScreen.tsx`: 상단 바 아래를 편집기 iframe이 꽉 채움. CMS ↔ 편집기는 postMessage만 쓰고, 보낸 창과 origin을 확인. 축척은 이 화면에 보이지 않음(사용자 결정).
- `AdminShell.tsx`: `fullBleed` 속성 추가(지도 편집 화면에서 왼쪽 메뉴 숨김). 다른 속성·동작은 그대로.
- 미리보기: 3층은 저장소의 `src/data/stations/djn-3f.svg`, 2층은 계약 패키지의 시험용 `TEST-A001.svg`. 편집기 HTML은 `preview/vendor/map-editor.html`(git 제외)에 복사해 srcdoc으로 띄움.

### 편집기 저장소 (wayfinding-map-editor, 브랜치 ui/redesign-map-01, PR #1)
- CMS와 같은 색 토큰, 지도가 화면을 채우고 도구 패널(층 · 블록 · 아이콘 · 평면도 투명도 · 요소 목록)이 위에 뜸.
- `?embed=1`(또는 `<html data-embed="1">`)이면 머리줄을 숨기고 층 목록을 보여 줌. 메시지: `wf:ready` · `wf:floors` · `wf:load` · `wf:select-floor` · `wf:add-floor` · `wf:floor-menu` · `wf:changed`.
- 지도 열기·내보내기·저장·좌표 코드는 손대지 않음. 새 코드는 `window.__ed`만 씀.

### 확인한 것
- 편집기가 내보내는 SVG는 `map-additions` 안에 `<style>`을 넣음 → 기존 `inspectSvgFile`의 허용 요소 목록에 `style`이 없어 그대로는 통과하지 못함. 어느 쪽을 바꿀지 개발자 결정 필요(둘 다 기능 코드라 손대지 않음).
- 계약 v1.1에 '층 지도 교체' 명령이 없어, 편집한 SVG를 저장하는 연결은 TODO(domain).

### 실행한 명령과 결과
| 명령 | 결과 |
| --- | --- |
| `npm run typecheck` · `npm run lint` | 통과 |
| `npx vitest run` | 101개 통과 |
| `npx playwright test` | 8개 통과 |
| `npm run build` | 통과 |
| `npm run verify:contract` | 통과 (계약 패키지 변경 없음) |

## 6단계: 길안내 편집 (Figma 558:7153 · 558:7385 · 558:7269 · 558:7827)

### 만든 것 (src/ui/admin)
- `screens/RouteEditScreen.tsx`: 왼쪽 탐색 패널(층 · 지점/구간 탭 · 전체/미완료/완료 · 목록), 가운데 지도 + 도구(선택 · 지점 추가 · 길 잇기, 유형 메뉴), 오른쪽 인스펙터(지점 / 구간 기본·안내 탭).
- `components/RouteMap.tsx`: 지도 위 지점·구간 그리기(Figma `Node` 4모양, `Edge` 단방향·양방향). 확대·이동·좌표는 기존 `domain/coords/viewport` 함수, 좌표 저장 규칙은 `quantizePoint` 그대로. 기존 앱의 `src/ui/map/MapCanvas.tsx`는 손대지 않고 새 화면용으로 따로 둠.
- `components/FloorRows.tsx`: 층 목록 + 층 메뉴(지도 편집기와 같은 모양).
- `data/routeView.ts`: 명세 지점 유형 4종 ↔ 기존 roles 대응, 완료/미완료 표시 기준.
- 바꾸는 일은 모두 기존 명령: `addNode`, `updateNode`, `moveNode`, `deleteNode`, `addEdge`(길 잇기), `updateEdge`, `updateEdgeGuideText`, `setEdgeMidpoints`, `deleteEdge`, `attachEdgePhoto`/`detachEdgePhoto`(+ `inspectRasterFile`). 경로 계산 없음.
- 미리보기: 앱과 같은 시작 작업본(`initialWorkspaces()` = 계약 패키지 TEST 합성 역)을 씀. 실제 역 지점은 만들지 않음.

### 결정·차이 (보고서 3번에도 적음)
- 지점 유형: 경유점=junction, 이동수단=connector, 목적지=destination, QR=qr. 유형을 바꾸면 4종 역할만 바꾸고 landmark는 그대로 둠.
- 길 잇기로 만든 구간은 양방향·보행로로 시작(구간 탭에서 바꿈). 이동수단의 `연결`은 다른 층 이동수단 지점과 양방향 구간을 만들고, 종류는 지점 이름(엘리베이터/에스컬레이터/계단/경사로)으로 고름.
- 지점 전체 삭제 = 연결된 구간을 `deleteEdge`로 지운 뒤 `deleteNode`. 구간 전체 삭제 = 반대 방향까지 지움.
- 완료 기준(미정 사항): 지점 = 한국어 이름 + 나가는 구간 모두 사진, 구간 = 사진 + 안내 문구 한·영. 기존 `guideMissing`은 제목·촬영 요구까지 보므로 더 엄격함.

### 실행한 명령과 결과
| 명령 | 결과 |
| --- | --- |
| `npm run typecheck` · `npm run lint` | 통과 |
| `npx vitest run` | 101개 통과 |
| `npx playwright test` | 8개 통과 |
| `npm run build` | 통과 |
| `npm run verify:contract` | 통과 (계약 패키지 변경 없음) |

### 6단계 후속 (사용자 요청)
- 길 잇기에서 단방향/양방향 선택(기본 양방향). 구간 기본 탭에 `방향` 추가: 양방향 = 기존 `addEdge`로 반대 구간 생성, 단방향 = 기존 `deleteEdge`로 반대 구간 삭제. 양방향 두 줄 간격을 넓힘.
- 로고를 누르면 기본정보로 이동(`TopBar`/`AdminShell`에 선택 속성 `onHome`).
- 길안내 편집의 `층 추가`도 딤 처리된 층 추가 창을 띄우고 기존 `addFloorWithMap`(+ `setFloorScale`)로 추가.
- typecheck · lint · 단위 101 · E2E 8 · build 통과.
- 층 메뉴의 `층 정보 수정` · `지도 SVG 교체` · `평면도 교체`도 층 추가와 같은 딤 + 모달(`FloorModal`의 `mode`)로 엶. 수정은 지금 값을 채우고, 교체는 해당 파일 칸만 보여 줌.
  - 기존 기능으로 저장되는 건 축척(`setFloorScale`)뿐. 층 번호·이름 변경, 지도 SVG 교체, 평면도 저장은 도메인 기능이 없어 저장을 막고 안내함(TODO(domain), 보고서).
- 길안내 편집의 `층 삭제`도 딤 확인 창을 띄움. 도메인에 층 삭제 명령이 없어 확인 후 안내만 함(TODO(domain)).

### 층 기능 화면 연결 (PR #8 `domain/floor-commands`를 이 브랜치에 병합)
- 사용자 결정으로 새 도메인 명령 `renameFloor` · `replaceFloorMap` · `deleteFloor`를 별도 PR #8로 만들고, 이 브랜치에 병합해 화면에 연결함.
- 층 정보 수정: 이름은 `renameFloor`, 축척은 `setFloorScale`, 지도를 새로 고르면 `replaceFloorMap`. 층 번호는 층 ID와 묶여 있어 수정 창에서 읽기 전용.
- 지도 SVG 교체: `replaceFloorMap`. 새 지도 범위 밖에 지점이 있으면 막고 해당 ID를 안내함.
- 평면도 교체: 계약 v1.1에 저장 자리가 없어 계속 막음(TODO).
- 층 삭제: 이 층에 닿는 구간 `deleteEdge` → 지점 `deleteNode` → `deleteFloor`. 목적지·QR이 이 층 지점을 쓰면 아무것도 지우지 않고 해당 ID를 안내함.
- typecheck · lint · 단위 109(기존 101 + 새 8) · E2E 8 · build 통과. 미리보기 `관리자화면-6차-미리보기-v5.html`.
