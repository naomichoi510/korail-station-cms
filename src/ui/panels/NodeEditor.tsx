import { useState } from 'react';
import type { LocalizedText, NodeRole, Point, StationNode } from '../../contract';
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
}) {
  const { node, canEdit, onName, onRoles, onMove, onDelete } = props;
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
        <button type="button" className="btn-danger" onClick={onDelete}>
          지점 삭제
        </button>
      </fieldset>
    </div>
  );
}

function CoordForm({ point, onMove }: { point: Point; onMove: (p: Point) => void }) {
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
        <input type="number" step="any" value={x} onChange={(e) => setX(e.target.value)} />
      </label>
      <label>
        y
        <input type="number" step="any" value={y} onChange={(e) => setY(e.target.value)} />
      </label>
      <button type="submit">이동</button>
    </form>
  );
}
