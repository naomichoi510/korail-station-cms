import { useState } from 'react';

export interface PendingImport {
  stationId: string;
  stationName: string;
  floors: number;
  nodes: number;
  edges: number;
  assets: number;
  overwrites: boolean;
}

interface Props {
  stationId: string;
  busy: boolean;
  pending: PendingImport | null;
  problems: string[] | null;
  message: string | null;
  onExportZip: () => void;
  onExportJson: () => void;
  onPickZip: (file: File) => void;
  onConfirmImport: () => void;
  onCancelImport: () => void;
}

/** 백업(ZIP 내려받기)·진단 JSON·ZIP 가져오기. 검사와 저장은 상위(App)가 도메인/교환 모듈로 처리합니다. */
export function BackupPanel(p: Props) {
  const [showAll, setShowAll] = useState(false);
  const shown = p.problems ? (showAll ? p.problems : p.problems.slice(0, 8)) : [];
  return (
    <section className="stack" aria-label="백업과 가져오기">
      <h2>백업·가져오기</h2>
      <p className="muted small">브라우저 저장소는 백업이 아닙니다. 작업 후에는 ZIP 백업을 내려받아 따로 보관하세요.</p>
      <div className="row wrap">
        <button type="button" onClick={p.onExportZip} disabled={p.busy}>
          {p.stationId} ZIP 백업 내려받기
        </button>
        <button type="button" className="btn-secondary" onClick={p.onExportJson} disabled={p.busy} title="station.json만 내려받습니다. 사진·지도 파일이 없어 가져오기에는 쓸 수 없습니다.">
          진단용 JSON
        </button>
      </div>
      <label className="file-btn">
        ZIP 가져오기
        <input
          type="file"
          accept=".zip,application/zip"
          disabled={p.busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            setShowAll(false);
            if (f) p.onPickZip(f);
          }}
        />
      </label>
      {p.busy && <p className="muted small">검사 중…</p>}
      {p.pending && (
        <div className="import-confirm" role="alertdialog" aria-label="가져오기 확인">
          <p>
            <strong>
              {p.pending.stationId} · {p.pending.stationName}
            </strong>
            <br />층 {p.pending.floors} · 지점 {p.pending.nodes} · 구간 {p.pending.edges} · 파일 {p.pending.assets}
          </p>
          {p.pending.overwrites ? (
            <p className="warn-text">이 브라우저에 같은 역사({p.pending.stationId})가 있습니다. 가져오면 지금 내용이 ZIP 내용으로 바뀝니다. 필요하면 먼저 현재 역사를 ZIP으로 백업하세요.</p>
          ) : (
            <p className="muted small">새 역사로 추가됩니다.</p>
          )}
          <div className="row">
            <button type="button" onClick={p.onConfirmImport}>
              {p.pending.overwrites ? '덮어쓰고 가져오기' : '가져오기'}
            </button>
            <button type="button" className="btn-secondary" onClick={p.onCancelImport}>
              취소
            </button>
          </div>
        </div>
      )}
      {p.problems && (
        <div className="import-problems" role="alert" aria-label="가져오기 실패">
          <p>
            <strong>가져오지 않았습니다.</strong> 기존 데이터는 바뀌지 않았습니다. 문제 {p.problems.length}건:
          </p>
          <ul>
            {shown.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
          {p.problems.length > shown.length && (
            <button type="button" className="btn-link" onClick={() => setShowAll(true)}>
              {p.problems.length - shown.length}건 더 보기
            </button>
          )}
        </div>
      )}
      {p.message && (
        <p className="muted small" role="status">
          {p.message}
        </p>
      )}
    </section>
  );
}
