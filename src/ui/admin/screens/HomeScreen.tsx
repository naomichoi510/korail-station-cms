import { useEffect, useRef, useState } from 'react';
import { LinkButton } from '../components/Button';
import { FilterChip, StatusBadge } from '../components/Controls';
import { StationDropdown } from '../components/Dropdown';
import { StationModal } from '../components/StationModal';
import { InfoCard, Module, ModuleBar } from '../components/Module';
import { Pagination, TableCell, TableCellField, TableEmpty, TableRow } from '../components/Table';
import { ITEM_STATUS_LABEL, type ItemStatus } from '../data/itemRow';
import { IconChevronRight16, IconLayers22, IconRoute22, IconStar, IconStationChevron } from '../icons';

export type HomeShortcut = 'map' | 'route';

/** 시설 운영 정보 표 한 줄 (편의시설 분류의 행을 읽기 전용으로) */
export interface FacilityStatusRow {
  id: string;
  categoryId: string;
  name: string;
  floor: string;
  hours: string;
  closedDays: string;
  status: ItemStatus | null;
}

type OperatingInfoTile =
  | { label: string; value: string; english?: string; unavailable?: false }
  | { label: string; unavailable: true };

export interface HomeScreenProps {
  stations: { id: string; name: string; nameEn?: string }[];
  stationId: string;
  /** 역 이름 더블클릭 → 역 정보 수정 창. 실패하면 안내 문구 */
  onRenameStation?: (nameKo: string, nameEn: string) => string | null;
  onStationChange: (id: string) => void;
  /** 역 추가 — 기존 createStation 규칙(역 ID 영문 대문자). 실패하면 안내 문구 */
  onCreateStation: (id: string, nameKo: string, nameEn: string) => string | null;
  onShortcut: (to: HomeShortcut) => void;
  /** 역 운영 정보 타일 3개: 운영시간 · 맞이방 개방 · 매표 창구 */
  operatingInfo: OperatingInfoTile[];
  /** `수정` → 타일 안 글자를 바로 고친 뒤 `완료`로 반영 */
  onOperatingInfoChange: (values: string[], englishValues: string[]) => boolean | void;
  facilities: FacilityStatusRow[];
  localFacilityOperations?: boolean;
  /** 행 클릭 → 그 시설이 있는 편의시설 분류 화면(행 강조) */
  onOpenFacility: (categoryId: string, rowId: string) => void;
}

/** Figma 558:7033 표 칸 폭 (Table=Store) */
const COLS = { name: 190, floor: 120, hours: 190, closed: 130, status: 120 } as const;
// Figma 예시는 한 페이지 5줄(1·2·3 페이지)
const PAGE_SIZE = 5;

/**
 * 기본정보 (Figma 558:7030) — 역 선택(드롭다운 · 새 역 추가 창 · 이름 더블클릭 수정 창), 바로가기 2개,
 * 역 운영 정보(카드 값 더블클릭 수정), 시설 운영 정보. 경로 미리보기 바로가기는 사용자 결정으로 숨김(카드 크기 유지)
 */
export function HomeScreen(p: HomeScreenProps) {
  const [stationOpen, setStationOpen] = useState(false);
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [page, setPage] = useState(1);
  const stationRef = useRef<HTMLDivElement>(null);
  const [stationModal, setStationModal] = useState<'add' | 'edit' | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ value: string; english: string }[] | null>(null);
  const [focusIndex, setFocusIndex] = useState(0);
  const beginInfoEdit = (index = 0) => (setFocusIndex(index), setDraft(p.operatingInfo.map(info => info.unavailable
    ? { value: '', english: '' }
    : { value: info.value, english: info.english ?? '' })));
  const commitInfo = () => {
    if (draft && p.onOperatingInfoChange(draft.map(v => v.value.trim()), draft.map(v => v.english.trim())) === false) return;
    setDraft(null);
  };
  const station = p.stations.find((s) => s.id === p.stationId);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!stationOpen) return;
    const onDown = (e: MouseEvent) => stationRef.current && !stationRef.current.contains(e.target as Node) && setStationOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setStationOpen(false);
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [stationOpen]);

  const rows = onlyOpen ? p.facilities.filter((r) => r.status === 'open') : p.facilities;
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const cur = Math.min(page, pageCount);
  const pageRows = rows.slice((cur - 1) * PAGE_SIZE, cur * PAGE_SIZE);

  return (
    <section className="home-panel" aria-label="기본정보">
      <div className="home-panel__top">
        <div className="station-select" ref={stationRef}>
          <button type="button" className="station-select__button" aria-haspopup="listbox" aria-expanded={stationOpen} aria-label={`역 선택: ${station?.name ?? ''}`}
            title={p.onRenameStation && station ? '더블클릭하면 역 정보를 고칠 수 있어요' : undefined}
            onClick={() => setStationOpen(!stationOpen)}
            onDoubleClick={() => {
              if (!p.onRenameStation || !station) return;
              setStationOpen(false);
              setStationModal('edit');
            }}>
            <h1 className="t-display-40-bold">{station?.name ?? '역 없음'}</h1>
            <IconStationChevron className="station-select__chevron" />
          </button>
          {stationOpen && (
            <StationDropdown
              stations={p.stations.map((s) => ({ id: s.id, title: s.name, meta: s.id }))}
              selectedId={p.stationId}
              onSelect={(id) => {
                setStationOpen(false);
                setPage(1);
                p.onStationChange(id);
              }}
              onAdd={() => {
                setStationOpen(false);
                setStationModal('add');
              }}
            />
          )}
          {stationModal && (
            <StationModal
              mode={stationModal}
              {...(stationModal === 'edit' && station ? { initial: { code: station.id, nameKo: station.name, nameEn: station.nameEn ?? '' } } : {})}
              existing={p.stations.map((s) => ({ code: s.id, nameKo: s.name }))}
              onCancel={() => setStationModal(null)}
              onSubmit={({ code, nameKo, nameEn }) => {
                const problem = stationModal === 'add' ? p.onCreateStation(code, nameKo, nameEn) : (p.onRenameStation?.(nameKo, nameEn) ?? null);
                if (problem) return problem;
                setStationModal(null);
                setPage(1);
                if (stationModal === 'add') setToast(`${nameKo}을 추가했어요`);
                return null;
              }}
            />
          )}
        </div>
        <ModuleBar>
          <Module icon={<IconLayers22 />} title="지도 편집" description="층별 평면도와 시설 위치 편집" onClick={() => p.onShortcut('map')} />
          <Module icon={<IconRoute22 />} title="길안내" description="출발지–목적지 안내 경로 설정" onClick={() => p.onShortcut('route')} />
        </ModuleBar>
      </div>

      <div className="home-section">
        <div className="home-section__head home-section__head--indent">
          <h2 className="home-section__title t-heading-24-bold">역 운영 정보</h2>
          {/* 사용자 결정: '수정' 옆 아이콘 없이, 누르면 타일 안 시간 글자를 바로 고침 (Figma 수정 화면 없음) */}
          {draft ? (
            <>
              <LinkButton tone="neutral" onClick={() => setDraft(null)}>
                취소
              </LinkButton>
              <LinkButton onClick={commitInfo}>완료</LinkButton>
            </>
          ) : p.operatingInfo.some(tile => !tile.unavailable) ? <LinkButton onClick={() => beginInfoEdit(0)}>수정</LinkButton> : null}
        </div>
        <div
          className="info-card-row"
          onBlur={(e) => {
            // 바깥 클릭 = 반영 (Figma 988:9096). 카드 사이 이동과 이 섹션의 취소·저장 버튼은 제외
            const scope = e.currentTarget.closest('.home-section') ?? e.currentTarget;
            if (draft && !scope.contains(e.relatedTarget as Node | null)) commitInfo();
          }}
        >
          {p.operatingInfo.map((info, index) => {
            if (info.unavailable) return <InfoCard key={info.label} label={info.label} value="" unavailable />;
            const edit = draft?.[index];
            return <InfoCard key={info.label} label={info.label} value={info.value || info.english || ''}
              {...(draft ? {} : { onDoubleClick: () => beginInfoEdit(index) })}
              {...(edit ? {
                editValue: edit.value, autoFocus: index === focusIndex,
                onEditChange: (value: string) => setDraft(current => current?.map((row, i) => i === index ? { ...row, value } : row) ?? null),
                onEditKey: (key: string) => key === 'Enter' ? commitInfo() : key === 'Escape' ? setDraft(null) : undefined,
                ...(info.english === undefined ? {} : {
                  english: {
                    value: edit.english,
                    onChange: (english: string) => setDraft(current => current?.map((row, i) => i === index ? { ...row, english } : row) ?? null),
                  },
                }),
              } : {})} />;
          })}
        </div>
      </div>

      <div className="home-section home-section--facilities">
        {p.localFacilityOperations && <p className="t-label-12-regular">운영시간·휴무·상태는 이 브라우저의 관리자 기록입니다.</p>}
        <div className="home-section__head">
          <h2 className="home-section__title t-heading-24-bold">시설 운영 정보</h2>
          <span className="page-title__count t-label-12-bold">{p.facilities.length}</span>
          <span className="home-section__spacer" />
          <div className="home-section__chips">
            <FilterChip tone="soft" label="전체" selected={!onlyOpen} onClick={() => (setOnlyOpen(false), setPage(1))} />
            <FilterChip tone="soft" label="운영중" selected={onlyOpen} onClick={() => (setOnlyOpen(true), setPage(1))} />
          </div>
        </div>
        <div role="table" aria-label="시설 운영 정보">
          <TableRow header variant="store">
            <TableCell width={COLS.name} header>
              시설
            </TableCell>
            <TableCell width={COLS.floor} header>
              층
            </TableCell>
            <TableCell width={COLS.hours} header>
              운영시간
            </TableCell>
            <TableCell width={COLS.closed} header>
              휴무
            </TableCell>
            <TableCell width={COLS.status} header>
              상태
            </TableCell>
            <TableCell kind="fill" header />
          </TableRow>
          {pageRows.length === 0 && (
            <TableEmpty icon={<IconStar width={22} height={22} />} title={p.facilities.length === 0 ? '아직 등록된 시설이 없어요' : '운영 중으로 표시된 시설이 없어요'}
              description={p.facilities.length === 0 ? '편의시설 분류에서 시설을 넣어보세요' : '운영 상태 미등록 시설은 전체에서 볼 수 있어요.'} />
          )}
          {pageRows.map((r) => (
            <TableRow key={`${r.categoryId}:${r.id}`} variant="store" label={`${r.name || '이름 없음'} — 편의시설 화면에서 보기`} onClick={() => p.onOpenFacility(r.categoryId, r.id)}>
              <TableCell width={COLS.name}>
                <TableCellField label="시설" value={r.name} type="readonly" editing={false} bold placeholder="—" />
              </TableCell>
              <TableCell width={COLS.floor}>
                <TableCellField label="층" value={r.floor} type="readonly" editing={false} placeholder="—" />
              </TableCell>
              <TableCell width={COLS.hours}>
                <TableCellField label="운영시간" value={r.hours} type="readonly" editing={false} placeholder="—" />
              </TableCell>
              <TableCell width={COLS.closed}>
                <TableCellField label="휴무" value={r.closedDays} type="readonly" editing={false} placeholder="—" />
              </TableCell>
              <TableCell width={COLS.status}>{r.status && <StatusBadge status={r.status === 'open' ? 'active' : 'inactive'} label={ITEM_STATUS_LABEL[r.status]} />}</TableCell>
              <TableCell kind="fill">
                <IconChevronRight16 className="table-row__chevron" />
              </TableCell>
            </TableRow>
          ))}
        </div>
        {rows.length > 0 && <Pagination page={cur} pageCount={pageCount} onChange={setPage} />}
      </div>
      {toast && (
        <div className="preview-toast" role="status">
          {toast}
        </div>
      )}
    </section>
  );
}
