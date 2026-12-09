import { useRef, useState, type FormEvent } from 'react';
import type { DraftEnvelope } from '../contract';
import { browserDecode } from '../exchange/rasterFile';
import { importStationZip } from '../exchange/stationZip';
import { sha256Hex } from '../lib/sha256';
import { downloadBytes } from '../ui/workspace/download';
import { createStationCloudClient, type CloudReview, type ReleaseStatus } from './client';

type Client = ReturnType<typeof createStationCloudClient>;
type ProofKind = 'media-review' | 'control-review';
type Loaded = { revision: string; draft: DraftEnvelope; sha256: string };
type Summary = ReleaseStatus & { draftRevision: string | null };

const field = (form: FormData, name: string) => String(form.get(name) ?? '');
function submitted(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  return new FormData(event.currentTarget);
}

function labelError(error: unknown) {
  const message = error instanceof Error ? error.message : '';
  if (message === 'cloud-timeout') return '클라우드 요청 시간이 초과되었습니다. 저장 여부와 현재 서버 revision을 다시 확인하세요.';
  if (message === 'cloud-http-409') return 'revision 또는 검증 상태가 바뀌었습니다. 서버 상태를 다시 확인하세요.';
  if (message === 'cloud-http-401' || message === 'cloud-http-403') return 'Access 로그인, 역사 권한 및 게시자 권한을 확인하세요.';
  if (message === 'cloud-http-422') return '검증 입력이나 보관 자료를 서버가 거부했습니다. 근거 코드, 시각과 통행 확인 범위를 확인하세요.';
  return '클라우드 작업을 완료하지 못했습니다. 저장된 작업과 공개 버전은 서버 상태 다시 확인에서 확인하세요.';
}

function ProofState({ value }: { value: CloudReview }) {
  const review = value.review;
  if (!review) return <p>등록된 확인 기록 없음</p>;
  if (review.revoked === true) return <p>확인 기록 철회됨</p>;
  return <p>서버 확인 기록 · 유효 기한 {String(review.validUntil ?? '')}</p>;
}

export function ReleaseConsole({ station, origin, pilot = false }: { station: string; origin: string; pilot?: boolean }) {
  const client = () => createStationCloudClient(origin, undefined, pilot);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [revision, setRevision] = useState('');
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [media, setMedia] = useState<CloudReview | null>(null);
  const [control, setControl] = useState<CloudReview | null>(null);
  const [validation, setValidation] = useState<Awaited<ReturnType<Client['validate']>> | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const running = useRef(false);

  async function perform(action: () => Promise<void>) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setStatus('');
    try { await action(); }
    catch (error) { setStatus(labelError(error)); }
    finally { setBusy(false); running.current = false; }
  }

  function clearLoaded() {
    setLoaded(null);
    setValidation(null);
    setMedia(null);
    setControl(null);
  }

  async function refresh() {
    clearLoaded();
    setSummary(null);
    const connection = client();
    const [release, draft] = await Promise.all([connection.release(station), connection.current(station)]);
    setSummary({ ...release, draftRevision: draft?.revision ?? null });
    setRevision(draft?.revision ?? release.publishedRevision ?? '');
    setStatus('서버 revision을 확인했습니다.');
  }

  async function load() {
    clearLoaded();
    if (!revision || !summary) return;
    const connection = client();
    const zip = await connection.downloadDraft(station, revision);
    const checked = await importStationZip(zip, { parser: new DOMParser(), decode: browserDecode });
    if (!checked.ok || checked.summary.stationId !== station) throw Error('invalid-release-archive');
    if (summary.canPublish) {
      const [mediaReceipt, controlReceipt] = await Promise.all([
        connection.review(station, revision, 'media-review'), connection.review(station, revision, 'control-review'),
      ]);
      setMedia(mediaReceipt);
      setControl(controlReceipt);
    }
    setLoaded({ revision, draft: checked.ws.draft, sha256: await sha256Hex(zip) });
    setStatus('서버 초안의 ZIP, 지도 및 사진 디코딩을 확인했습니다.');
  }

  async function saveProof(kind: ProofKind, previous: CloudReview, body: object) {
    if (!loaded) return;
    setValidation(null);
    const receipt = await client().saveReview(station, loaded.revision, kind, previous.etag, body);
    if (kind === 'media-review') setMedia(receipt);
    else setControl(receipt);
    setStatus('서버에 확인 기록을 저장했습니다.');
  }

  async function validate() {
    if (!loaded) return;
    setValidation(null);
    const checked = await client().validate(station, loaded.revision);
    setValidation(checked);
    setStatus(checked.ready ? '게시 사전 검사를 통과했습니다.' : '게시 사전 검사에 미충족 항목이 있습니다.');
  }

  const rollback = Boolean(loaded && summary?.history.includes(loaded.revision));
  const options = [...new Set([summary?.draftRevision, summary?.publishedRevision, ...(summary?.history ?? [])].filter(Boolean))];

  return <section className="stack" aria-label={pilot ? 'DJN 시험 게시' : '실제 역사 게시'}>
    <h2>{pilot ? 'DJN 시험 검증·게시' : '실제 역사 검증·게시'}</h2>
    <button type="button" disabled={busy} onClick={() => void perform(refresh)}>서버 초안과 공개 revision 확인</button>
    <p role="status">{status}</p>
    {summary && <>
      <p>클라우드 초안 <code>{summary.draftRevision ?? '없음'}</code></p>
      <p>현재 공개 revision <code>{summary.publishedRevision ?? '없음'}</code></p>
      {summary.pilotUntil && <p>시험 종료(UTC) <code>{summary.pilotUntil}</code></p>}
      <p>{summary.publicationEnabled ? '게시 환경 활성' : '게시 환경 비활성'}</p>
      <label>검토할 서버 revision<select disabled={busy} value={revision} onChange={e => { setRevision(e.target.value); clearLoaded(); }}>
        <option value="">선택</option>
        {options.map(id => <option key={id} value={id ?? ''}>{id}</option>)}
      </select></label>
      <button type="button" disabled={!revision || busy} onClick={() => void perform(load)}>서버 ZIP 검사 및 불러오기</button>
    </>}
    {loaded && summary && <>
      <p>검토 revision <code>{loaded.revision}</code></p>
      <p>ZIP SHA-256 <code>{loaded.sha256}</code></p>
      <button type="button" disabled={busy} onClick={() => {
        const { draft } = loaded;
        const publicRevision = summary.publishedRevision;
        const data = { stationId: station, draftRevision: draft.revision, serverDraftRevision: loaded.revision, zipSha256: loaded.sha256,
          publishedRevision: publicRevision,
          publicCurrentUrl: `${origin}/api/stations/${station}/current`,
          qrLocations: draft.data.qrLocations.map(({ id, nodeId }) => ({ id, nodeId })),
          destinations: draft.data.destinations.map(({ id, nodeId }) => ({ id, nodeId })),
        };
        downloadBytes(new TextEncoder().encode(JSON.stringify(data, null, 2)), `${station}-handoff.json`, 'application/json');
      }}>모바일 검증 인계 JSON 내려받기</button>

      {summary.canPublish && summary.canWrite && media && control && <>
        <details>
          <summary>미디어 공개 확인</summary>
          <ProofState value={media} />
          <form className="stack" key={loaded.revision} onSubmit={event => {
            const f = submitted(event);
            void perform(() => saveProof('media-review', media, {
              authorityRef: field(f, 'authority'), approvalRef: field(f, 'approval'), validFrom: field(f, 'from'), validUntil: field(f, 'until'),
              browserDecoded: f.get('decoded') === 'on', publicContentReviewed: f.get('reviewed') === 'on',
            }));
          }}>
            <label>승인 주체 기록 코드<input name="authority" required maxLength={96} /></label>
            <label>공개 사용 승인 코드<input name="approval" required maxLength={96} /></label>
            <label>승인 시작 (UTC, 예시 형식 YYYY-MM-DDTHH:mm:ss.sssZ)<input name="from" required /></label>
            <label>승인 만료 (UTC)<input name="until" required /></label>
            <label className="check"><input type="checkbox" name="decoded" required />해당 ZIP의 지도와 사진 검사를 완료했습니다.</label>
            <label className="check"><input type="checkbox" name="reviewed" required />자료별 공개 범위와 개인정보 노출 여부를 확인했습니다.</label>
            <button type="submit" disabled={busy}>미디어 확인 기록 저장</button>
          </form>
          <Revoke disabled={busy || !media.etag} label="공개 사용 확인 철회" save={evidenceRef => void perform(() =>
            saveProof('media-review', media, { revoke: true, evidenceRef }))} />
        </details>
        <details>
          <summary>현장 통행 확인</summary>
          <ProofState value={control} />
          <form className="stack" key={loaded.revision} onSubmit={event => {
            const f = submitted(event);
            void perform(() => saveProof('control-review', control, {
              evidenceRef: field(f, 'reference'), observedAt: field(f, 'observed'), validUntil: field(f, 'until'),
              edges: loaded.draft.data.edges.map(edge => ({ id: edge.id, status: field(f, edge.id) })),
            }));
          }}>
            <label>현장 통행 확인 근거 코드<input name="reference" required maxLength={96} /></label>
            <label>실제 확인 일시 (UTC, 예시 형식 YYYY-MM-DDTHH:mm:ss.sssZ)<input name="observed" required /></label>
            <label>통행 확인 만료 (UTC)<input name="until" required /></label>
            {loaded.draft.data.edges.map(edge => <label key={edge.id}>{edge.id} · {edge.fromNodeId} → {edge.toNodeId}
              <select name={edge.id} defaultValue="" required>
                <option value="">현장을 확인한 후 선택</option>
                <option value="open">확인된 통행 가능</option>
                <option value="closed">통행 차단</option>
              </select>
            </label>)}
            <button type="submit" disabled={busy}>통행 확인 기록 저장</button>
          </form>
          <Revoke disabled={busy || !control.etag} label="통행 확인 철회" save={evidenceRef => void perform(() =>
            saveProof('control-review', control, { revoke: true, evidenceRef }))} />
        </details>
      </>}
      <button type="button" disabled={busy || !summary.canWrite} onClick={() => void perform(validate)}>게시 사전 검사</button>
      {validation && <section className="stack" aria-label="게시 사전 검사 결과">
        <p>미디어 확인 {validation.mediaReady ? '유효' : '미충족'} · 통행 확인 {validation.controlReady ? '유효' : '미충족'}</p>
        {pilot && <p>모든 출발·목적지 조합 {validation.pathsReady ? '연결 확인' : '미확인'} · 사진 픽셀 한도 {validation.pixelReady ? '충족' : '초과'} · 전송 한도 {validation.bytesReady ? '충족' : '초과'}</p>}
        {validation.issues.length > 0 && <ul>{validation.issues.map((issue, index) => <li key={index}>{issue}</li>)}</ul>}
      </section>}
      {summary.canPublish && summary.canWrite && summary.publicationEnabled &&
        (rollback || loaded.revision === summary.draftRevision) && <form className="stack" key={loaded.revision} onSubmit={event => {
          const f = submitted(event);
          if (!validation?.ready || f.get('confirmed') !== 'on') return;
          void perform(async () => {
            const result = await client().publish(station, loaded.revision, summary.publishedRevision, field(f, 'approval'), rollback);
            clearLoaded();
            setSummary({ ...summary, publishedRevision: result.revision,
              history: [...new Set([...summary.history, ...(summary.publishedRevision ? [summary.publishedRevision] : [])])].filter(id => id !== result.revision) });
            setStatus(`공개 revision ${result.revision} ${rollback ? '복구 완료' : '게시 완료'}`);
          });
        }}>
          <label>게시 승인 근거 코드<input name="approval" required maxLength={96} /></label>
          <label className="check"><input type="checkbox" name="confirmed" required />{pilot ? '선택한 revision의 기간 제한 시험 공개를 승인합니다.' : '선택한 revision의 운영 공개를 승인합니다.'}</label>
          <button type="submit" disabled={busy || !validation?.ready}>{rollback ? '선택한 공개 버전 복구' : '선택한 revision 게시'}</button>
        </form>}
    </>}
  </section>;
}

function Revoke({ label, disabled, save }: { label: string; disabled: boolean; save: (reference: string) => void }) {
  return <form className="stack" onSubmit={e => {
    const f = submitted(e);
    if (window.confirm(`${label} 후 현재 공개 이용이 중지될 수 있습니다. 계속할까요?`)) save(field(f, 'reference'));
  }}>
    <label>철회 근거 코드<input name="reference" required maxLength={96} /></label>
    <button className="btn-secondary" type="submit" disabled={disabled}>{label}</button>
  </form>;
}
