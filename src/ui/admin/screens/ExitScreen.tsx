import { useState } from 'react';
import { LinkButton } from '../components/Button';
import { ConfirmDeleteModal } from '../components/ConfirmDelete';
import { Checkbox, Toggle } from '../components/Controls';
import { GroupHeader } from '../components/GroupHeader';
import { PageTitle } from '../components/Navigation';
import { PhotoChip, PhotoUploadModal } from '../components/Photo';
import { TableCell, TableCellField, TableRow } from '../components/Table';
import { normalizeMapUrl, type NearbyPlaceRow } from '../data/exitView';
import type { ItemRow } from '../data/itemRow';
import { IconChevronRight14, IconExport14 } from '../icons';

/** 읽기 전용 요약 표 칸. value가 함수면 표시용 글자를 계산 */
export interface SummaryColumn {
  key: string;
  header: string;
  width: number;
  bold?: boolean;
  muted?: boolean;
  value?: (r: ItemRow) => string;
}

/** 요약 섹션 하나 = 교통수단 분류 하나(예: 시내버스, 주차장) */
export interface SummarySection {
  categoryId: string;
  title: string;
  columns: SummaryColumn[];
  photoWidth: number;
  rows: ItemRow[];
}

/** Figma `Table Row` `Table=Bus Summary` (558:7514 칸 폭) */
export const BUS_SUMMARY_COLUMNS = (nodeTitle: (id: string) => string): SummaryColumn[] => [
  { key: 'routeNo', header: '버스 번호', width: 150, bold: true },
  { key: 'direction', header: '방면', width: 180 },
  { key: 'arrivalNodeId', header: '길안내 도착 지점', width: 170, muted: true, value: (r) => nodeTitle(String(r.fields.arrivalNodeId ?? '')) },
  { key: 'stopNodeId', header: '정류장', width: 170, muted: true, value: (r) => nodeTitle(String(r.fields.stopNodeId ?? '')) },
];
/** Figma `Table Row` `Table=Parking Summary` (558:7522 칸 폭) */
export const PARKING_SUMMARY_COLUMNS = (nodeTitle: (id: string) => string): SummaryColumn[] => [
  { key: 'name', header: '주차장', width: 250, bold: true },
  { key: 'hours', header: '운영 시간', width: 160 },
  { key: 'spaces', header: '주차 면수', width: 120 },
  { key: 'arrivalNodeId', header: '길안내 도착 지점', width: 190, muted: true, value: (r) => nodeTitle(String(r.fields.arrivalNodeId ?? '')) },
];

export interface ExitScreenProps {
  exitName: string;
  sections: SummarySection[];
  /** 섹션 `수정` 링크 → 그 분류 페이지. 행 클릭이면 rowId도 넘겨 그 행을 강조 */
  onOpenCategory: (categoryId: string, rowId?: string) => void;
  places: NearbyPlaceRow[];
  onPlacesChange: (rows: NearbyPlaceRow[]) => void;
  changed: ReadonlySet<string>;
  onChangedChange: (next: Set<string>) => void;
}

const PLACE_COLS = { name: 230, description: 280, photo: 210, mapUrl: 220 } as const;
let placeSeq = 0;
const str = (v: unknown) => (typeof v === 'string' ? v : '');

/** 출입구 상세 (Figma 558:7508) — 시내버스·주차장은 읽기 전용, 주변 가볼만한 곳만 여기서 수정 */
export function ExitScreen(p: ExitScreenProps) {
  const { places, changed } = p;
  const [editing, setEditing] = useState<{ rowId: string; key: string } | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [photoRowId, setPhotoRowId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);

  const update = (rowId: string, key: string, patch: Partial<Pick<ItemRow, 'photo' | 'visible'>> & { value?: string }) => {
    const before = places.find((r) => r.id === rowId);
    if (!before) return;
    const { value, ...rest } = patch;
    const after: ItemRow = { ...before, ...rest, fields: 'value' in patch ? { ...before.fields, [key]: value ?? null } : before.fields };
    if (JSON.stringify(before) === JSON.stringify(after)) return;
    p.onPlacesChange(places.map((r) => (r.id === rowId ? after : r)));
    p.onChangedChange(new Set(changed).add(`${rowId}:${key}`));
  };
  const stopEdit = () => setEditing(null);
  const placeName = (r: ItemRow) => str(r.fields.name) || '새 장소';
  const allChecked = places.length > 0 && places.every((r) => checked.has(r.id));
  const setCheck = (ids: string[], v: boolean) => {
    const next = new Set(checked);
    for (const id of ids) {
      if (v) next.add(id);
      else next.delete(id);
    }
    setChecked(next);
  };
  const addPlace = () => {
    // TODO(contract): 주변 장소는 v1.1에 없어 화면용 임시 ID를 씁니다(저장 안 됨).
    const id = `place-new-${++placeSeq}`;
    setLinkError(null);
    p.onPlacesChange([{ id, fields: {}, photo: null, visible: true }, ...places]);
    p.onChangedChange(new Set(changed).add(`${id}:name`));
    setEditing({ rowId: id, key: 'name' });
  };
  const textField = (r: ItemRow, key: 'name' | 'description', label: string, bold: boolean) => (
    <TableCellField
      label={label}
      value={str(r.fields[key])}
      type="text"
      bold={bold}
      placeholder="—"
      editing={editing?.rowId === r.id && editing.key === key}
      changed={changed.has(`${r.id}:${key}`)}
      onStartEdit={() => setEditing({ rowId: r.id, key })}
      onCancel={stopEdit}
      onCommit={(v) => (update(r.id, key, { value: v.trim() }), stopEdit())}
    />
  );
  const photoRow = places.find((r) => r.id === photoRowId) ?? null;

  return (
    <>
      <div className="adm-main-head">
        <PageTitle title={p.exitName} />
      </div>
      {/* TODO(spec): 행이 많을 때 섹션 페이지네이션 vs 화면 스크롤 미정 — 지금은 패널 안 세로 스크롤 */}
      <section className="content-panel content-panel--sections" aria-label={`${p.exitName} 출입구 정보`}>
        {p.sections.map((s) => (
          <section key={s.categoryId} className="exit-section" aria-labelledby={`sec-${s.categoryId}`}>
            <GroupHeader
              id={`sec-${s.categoryId}`}
              title={s.title}
              count={s.rows.length}
              actions={
                <LinkButton className="link-button--chevron" aria-label={`${s.title} 수정 페이지로 이동`} onClick={() => p.onOpenCategory(s.categoryId)}>
                  수정
                  <IconChevronRight14 />
                </LinkButton>
              }
            />
            <div role="table" aria-label={s.title}>
              <TableRow header>
                {s.columns.map((c) => (
                  <TableCell key={c.key} width={c.width} header>
                    {c.header}
                  </TableCell>
                ))}
                <TableCell width={s.photoWidth} header>
                  사진
                </TableCell>
                <TableCell kind="fill" header />
              </TableRow>
              {s.rows.map((r) => {
                const name = str(r.fields[s.columns[0]!.key]);
                return (
                  <TableRow key={r.id} compact label={`${name} — ${s.title} 페이지에서 보기`} onClick={() => p.onOpenCategory(s.categoryId, r.id)}>
                    {s.columns.map((c) => (
                      <TableCell key={c.key} width={c.width}>
                        <TableCellField label={c.header} value={c.value ? c.value(r) : str(r.fields[c.key])} type="readonly" editing={false} bold={c.bold ?? false} muted={c.muted ?? false} />
                      </TableCell>
                    ))}
                    <TableCell width={s.photoWidth}>
                      <PhotoChip label={name} fileName={r.photo?.name ?? null} previewUrl={r.photo?.url ?? null} />
                    </TableCell>
                    <TableCell kind="fill">
                      <IconChevronRight14 className="table-row__chevron" />
                    </TableCell>
                  </TableRow>
                );
              })}
            </div>
          </section>
        ))}

        <section className="exit-section exit-section--editable" aria-labelledby="sec-nearby">
          <GroupHeader
            id="sec-nearby"
            title="주변 가볼만한 곳"
            count={places.length}
            actions={
              <>
                {linkError && (
                  <span className="group-header__error t-label-12-medium" role="alert">
                    {linkError}
                  </span>
                )}
                <LinkButton onClick={addPlace}>+ 추가</LinkButton>
                <LinkButton tone="danger" disabled={checked.size === 0} onClick={() => setConfirmDelete(true)}>
                  – 삭제
                </LinkButton>
              </>
            }
          />
          <div role="table" aria-label="주변 가볼만한 곳">
            <TableRow header>
              <TableCell kind="checkbox" header>
                <Checkbox label="전체 선택" checked={allChecked} indeterminate={places.some((r) => checked.has(r.id))} onChange={(v) => setCheck(places.map((r) => r.id), v)} />
              </TableCell>
              <TableCell width={PLACE_COLS.name} header>
                장소 이름
              </TableCell>
              <TableCell width={PLACE_COLS.description} header>
                장소 설명
              </TableCell>
              <TableCell width={PLACE_COLS.photo} header>
                사진
              </TableCell>
              <TableCell width={PLACE_COLS.mapUrl} header>
                지도 링크
              </TableCell>
              <TableCell kind="fill" header>
                웹 노출
              </TableCell>
            </TableRow>
            {places.length === 0 && (
              <TableRow compact>
                <TableCell kind="fill">
                  <span className="exit-section__empty t-label-12-regular">아직 등록된 장소가 없어요. 오른쪽 위 + 추가로 넣어보세요</span>
                </TableCell>
              </TableRow>
            )}
            {places.map((r) => {
              const url = str(r.fields.mapUrl);
              const href = normalizeMapUrl(url);
              const editingLink = editing?.rowId === r.id && editing.key === 'mapUrl';
              return (
                <TableRow key={r.id} compact label={placeName(r)}>
                  <TableCell kind="checkbox">
                    <Checkbox label={`${placeName(r)} 선택`} checked={checked.has(r.id)} onChange={(v) => setCheck([r.id], v)} />
                  </TableCell>
                  <TableCell width={PLACE_COLS.name}>{textField(r, 'name', '장소 이름', true)}</TableCell>
                  <TableCell width={PLACE_COLS.description}>{textField(r, 'description', '장소 설명', false)}</TableCell>
                  <TableCell width={PLACE_COLS.photo}>
                    <PhotoChip label={placeName(r)} fileName={r.photo?.name ?? null} previewUrl={r.photo?.url ?? null} onClick={() => setPhotoRowId(r.id)} />
                  </TableCell>
                  <TableCell width={PLACE_COLS.mapUrl}>
                    <div className="map-link">
                      {href ? (
                        <a className="map-link__open" href={href} target="_blank" rel="noopener noreferrer" aria-label={`${placeName(r)} 지도 새 탭으로 열기`}>
                          <IconExport14 />
                        </a>
                      ) : (
                        <span className="map-link__open map-link__open--off" aria-hidden="true">
                          <IconExport14 />
                        </span>
                      )}
                      <TableCellField
                        label="지도 링크"
                        value={url}
                        type="text"
                        placeholder="—"
                        editing={editingLink}
                        invalid={!!url && !href}
                        changed={changed.has(`${r.id}:mapUrl`)}
                        onStartEdit={() => setEditing({ rowId: r.id, key: 'mapUrl' })}
                        onCancel={stopEdit}
                        onCommit={(v) => {
                          const t = v.trim();
                          if (t && !normalizeMapUrl(t)) {
                            // 잘못된 주소는 반영하지 않고 안내만 보여 줌
                            setLinkError('지도 링크는 map.naver.com/… 같은 웹 주소로 넣어 주세요');
                          } else {
                            setLinkError(null);
                            update(r.id, 'mapUrl', { value: t });
                          }
                          stopEdit();
                        }}
                      />
                    </div>
                  </TableCell>
                  <TableCell kind="fill">
                    <Toggle label={`${placeName(r)} 웹 노출`} on={r.visible} onChange={(v) => update(r.id, 'visible', { visible: v })} />
                  </TableCell>
                </TableRow>
              );
            })}
          </div>
        </section>
      </section>

      {photoRow && (
        <PhotoUploadModal
          subtitle={`${placeName(photoRow)} · ${p.exitName}`}
          onCancel={() => setPhotoRowId(null)}
          onApply={(file) => {
            // TODO(contract): 주변 장소 사진은 v1.1 자산에 연결할 자리가 없어 화면에서만 보여줍니다(저장 안 됨).
            update(photoRow.id, 'photo', { photo: { name: file.name, url: URL.createObjectURL(file) } });
            setPhotoRowId(null);
          }}
        />
      )}
      {confirmDelete && (
        <ConfirmDeleteModal
          unit="장소"
          count={checked.size}
          onCancel={() => setConfirmDelete(false)}
          onConfirm={() => {
            p.onPlacesChange(places.filter((r) => !checked.has(r.id)));
            setChecked(new Set());
            setConfirmDelete(false);
          }}
        />
      )}
    </>
  );
}
