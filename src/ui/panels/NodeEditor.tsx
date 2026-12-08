import { useState } from 'react';
import type { DirectedEdge, LocalizedText, NodeRole, Point, StationNode } from '../../contract';
import { LocalizedInput } from './LocalizedInput';

const ROLES: { role: NodeRole; label: string }[] = [
  { role: 'junction', label: '갈림길' },
  { role: 'landmark', label: '랜드마크' },
  { role: 'connector', label: '이동수단(계단·엘베 등)' },
  { role: 'qr', label: 'QR 위치' },
  { role: 'destination', label: '목적지' },
];

export function NodeEditor(props: {
  node: StationNode;
  canEdit: boolean;
  onName: (v: LocalizedText) => void;
  onRoles: (roles: NodeRole[]) => void;
  onMove: (p: Point) => void;
  onDelete: () => void;
  /** 이 지점에서 나가는/들어오는 구간과 사진 URL (assetId → url) */
  edges?: { outgoing: DirectedEdge[]; incoming: DirectedEdge[] };
  photoUrls?: ReadonlyMap<string, string>;
  nodeName?: (id: string) => string;
  onSelectEdge?: (id: string) => void;
  /** 이 지점에서 출발하는 구간에 사진 넣기/바꾸기 (사진은 계약상 방향별 구간에 붙습니다) */
  onPickPhoto?: (edgeId: string, file: File) => void;
}) {
  const { node, canEdit, onName, onRoles, onMove, onDelete, edges, photoUrls, nodeName = (id) => id, onSelectEdge, onPickPhoto } = props;
  return (
    <div className="stack" aria-label="지점 편집">
      <h2>지점 {node.id}</h2>
      <p className="muted small">
        {node.verification.status === 'verified' ? '검증됨' : '미검증'} · revision {node.revision}
      </p>
      <fieldset disabled={!canEdit} className="stack plain">
        <LocalizedInput key={`n-${node.id}`} label="이름" value={node.name} onCommit={onName} />
        <fieldset className="roles">
          <legend>역할</legend>
          {ROLES.map(({ role, label }) => (
            <label key={role} className="check">
              <input
                type="checkbox"
                checked={node.roles.includes(role)}
                onChange={(e) => onRoles(e.target.checked ? [...node.roles, role] : node.roles.filter((r) => r !== role))}
              />
              {label}
            </label>
          ))}
        </fieldset>
        <CoordForm key={`${node.point.x},${node.point.y}`} point={node.point} onMove={onMove} />
        {edges && (
          <>
            <EdgePhotoList
              title="이 지점에서 출발하는 구간 사진"
              hint={
                edges.outgoing.length === 0
                  ? '사진은 가는 방향마다 따로 넣습니다. 먼저 「구간 잇기」로 이 지점에서 나가는 구간을 만들어 주세요.'
                  : '이 지점에 서서 각 방향을 바라본 사진을 넣으세요. 같은 지점이라도 가는 방향마다 사진이 다릅니다.'
              }
              list={edges.outgoing}
              other={(e) => `→ ${nodeName(e.toNodeId)}`}
              photoUrls={photoUrls}
              onSelectEdge={onSelectEdge}
              onPickPhoto={onPickPhoto}
            />
            <EdgePhotoList title="이 지점으로 들어오는 구간 사진" list={edges.incoming} other={(e) => `${nodeName(e.fromNodeId)} →`} photoUrls={photoUrls} onSelectEdge={onSelectEdge} />
          </>
        )}
        <button type="button" className="btn-danger" onClick={onDelete}>
          지점 삭제
        </button>
      </fieldset>
    </div>
  );
}

export function CoordForm({ point, onMove }: { point: Point; onMove: (p: Point) => void }) {
  const [x, setX] = useState(String(point.x));
  const [y, setY] = useState(String(point.y));
  return (
    <form
      className="row"
      aria-label="좌표"
      onSubmit={(e) => {
        e.preventDefault();
        onMove({ x: Number(x), y: Number(y) });
      }}
    >
      <label>
        x
        <input type="number" step="any" required value={x} onChange={(e) => setX(e.target.value)} />
      </label>
      <label>
        y
        <input type="number" step="any" required value={y} onChange={(e) => setY(e.target.value)} />
      </label>
      <button type="submit">이동</button>
    </form>
  );
}

function EdgePhotoList(props: {
  title: string;
  list: DirectedEdge[];
  other: (e: DirectedEdge) => string;
  photoUrls?: ReadonlyMap<string, string> | undefined;
  onSelectEdge?: ((id: string) => void) | undefined;
  onPickPhoto?: ((edgeId: string, file: File) => void) | undefined;
  hint?: string;
}) {
  const { title, list, other, photoUrls, onSelectEdge, onPickPhoto, hint } = props;
  return (
    <section className="stack" aria-label={title}>
      <h3>{title}</h3>
      {hint && <p className="muted small">{hint}</p>}
      {list.length === 0 && <p className="muted small">없음</p>}
      <ul className="node-photos">
        {list.map((e) => {
          const url = e.guide.photo ? photoUrls?.get(e.guide.photo.assetId) : undefined;
          return (
            <li key={e.id}>
              <button type="button" className="node-photo" onClick={() => onSelectEdge?.(e.id)} title={`${e.id} 편집`}>
                {url ? <img src={url} alt={e.guide.photo!.alt.ko} /> : <span className="node-photo-empty">사진 없음</span>}
                <span className="small">
                  <span className="mono">{e.id}</span> {other(e)}
                </span>
              </button>
              {onPickPhoto && (
                <label className="file-btn small node-photo-pick">
                  {e.guide.photo ? '사진 바꾸기' : '사진 넣기'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    aria-label={`${e.id} ${other(e)} 사진 ${e.guide.photo ? '바꾸기' : '넣기'}`}
                    onChange={(ev) => {
                      const f = ev.target.files?.[0];
                      ev.target.value = '';
                      if (f) onPickPhoto(e.id, f);
                    }}
                  />
                </label>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
