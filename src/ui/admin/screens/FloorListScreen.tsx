import { Button } from '../components/Button';
import { PageTitle } from '../components/Navigation';
import type { FloorAction } from '../LiveFloors';
import { IconPlus14 } from '../icons';

/** 층 카드 한 장에 보여 줄 값 (Figma `Floor Card`: Floor · Code · SVG File · Source File · Scale) */
export interface FloorCardView {
  id: string;
  name: string;
  /** 지도 SVG 축소 미리보기 (object URL). 없으면 회색 상자 */
  previewUrl: string | null;
  svgName: string;
  /** 현재 브라우저에서 등록한 원본 평면도 이름 */
  sourceName: string;
  /** 예: "1단위 = 0.133m" — 없으면 '미입력' */
  scaleText: string;
}

/** 지도 편집기 > 층 목록 (Figma 558:8018) */
export function FloorListScreen({ floors, onOpen, onAdd, onManage }: { floors: FloorCardView[]; onOpen: (floorId: string) => void; onAdd: () => void; onManage?: (floorId: string, action: FloorAction) => void }) {
  return (
    <>
      <div className="adm-main-head">
        <PageTitle title="지도 편집기" count={floors.length} />
      </div>
      <div className="floor-grid">
        {floors.map((f) => (
          <article key={f.id} className="floor-card" aria-label={`${f.name} 층`}>
            <div className="floor-card__body">
              <div className="floor-card__names">
                <h2 className="t-heading-20-bold">{f.name}</h2>
                <p className="t-label-12-regular">{f.id}</p>
                {onManage && <details className="floor-card__menu" onKeyDown={e => {
                  if (e.key !== 'Escape' || !e.currentTarget.open) return;
                  e.currentTarget.open = false;
                  e.currentTarget.querySelector('summary')?.focus();
                }}>
                  <summary aria-label={`${f.name} 층 관리`}>⋯</summary>
                  <div className="floor-card__actions">
                    <button type="button" onClick={e => selectFloorAction(e.currentTarget, onManage, f.id, 'edit')}>층 정보 수정</button>
                    <button type="button" onClick={e => selectFloorAction(e.currentTarget, onManage, f.id, 'replace-svg')}>지도 SVG 교체</button>
                    <button type="button" onClick={e => selectFloorAction(e.currentTarget, onManage, f.id, 'replace-plan')}>원본 평면도 등록·교체</button>
                    <button type="button" className="floor-card__danger" onClick={e => selectFloorAction(e.currentTarget, onManage, f.id, 'delete')}>층 삭제</button>
                  </div>
                </details>}
              </div>
              {/* Figma `Map Preview` — 올린 지도 SVG를 <img>로 축소해 보여 줌(원문을 DOM에 넣지 않음) */}
              <div className="map-preview">{f.previewUrl && <img src={f.previewUrl} alt={`${f.name} 지도 미리보기`} />}</div>
              <dl className="floor-card__facts">
                <div>
                  <dt className="t-caption-11-medium">지도 SVG</dt>
                  <dd className="t-body-13-semibold">{f.svgName || '—'}</dd>
                </div>
                <div>
                  <dt className="t-caption-11-medium">원본 평면도</dt>
                  <dd className="t-body-13-semibold">{f.sourceName || '—'}</dd>
                </div>
                <div>
                  <dt className="t-caption-11-medium">축척</dt>
                  <dd className="t-body-13-semibold">{f.scaleText || '미입력'}</dd>
                </div>
              </dl>
            </div>
            <Button size="s" className="floor-card__button" onClick={() => onOpen(f.id)}>
              지도 편집
            </Button>
          </article>
        ))}
        {/* Figma `Add Floor Card` */}
        <button type="button" className="add-floor-card" onClick={onAdd}>
          <span className="add-floor-card__icon">
            <IconPlus14 width={20} height={20} />
          </span>
          <span className="t-title-15-bold">층 추가</span>
        </button>
      </div>
    </>
  );
}

function selectFloorAction(button: HTMLButtonElement, onManage: (id: string, action: FloorAction) => void, id: string, action: FloorAction) {
  const disclosure = button.closest('details');
  if (disclosure) {
    disclosure.open = false;
    disclosure.querySelector('summary')?.focus();
  }
  onManage(id, action);
}
