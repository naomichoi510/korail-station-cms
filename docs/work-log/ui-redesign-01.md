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
