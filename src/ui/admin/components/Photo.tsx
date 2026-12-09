import { useEffect, useRef, useState, type ReactNode } from 'react';
import { IconImage16, IconUpload22, IconX16 } from '../icons';
import { Button } from './Button';

/** Figma `Photo Preview` — 218×191, 이미지 200×150, 아래 오른쪽 파일명 */
export function PhotoPreview({ url, fileName }: { url: string | null; fileName: string }) {
  return (
    <div className="photo-preview" role="presentation">
      {url ? <img className="photo-preview__image" src={url} alt="" /> : <div className="photo-preview__image" />}
      <span className="photo-preview__name">{fileName}</span>
    </div>
  );
}

/** Figma `Photo Chip` — State Attached·Empty·Hover. 클릭하면 사진 추가 모달. onClick이 없으면 읽기 전용(출입구 요약 표) */
export function PhotoChip({ fileName, previewUrl, label, onClick }: { fileName: string | null; previewUrl: string | null; label: string; onClick?: () => void }) {
  const [hover, setHover] = useState(false);
  const cls = `photo-chip${fileName ? '' : ' photo-chip--empty'}${onClick ? '' : ' photo-chip--readonly'}`;
  const inner = (
    <>
      {fileName && <IconImage16 />}
      <span className="photo-chip__name">{fileName ?? '사진 없음'}</span>
    </>
  );
  return (
    <div style={{ position: 'relative', minWidth: 0, maxWidth: '100%' }} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      {onClick ? (
        <button type="button" className={cls} aria-label={`${label} 사진: ${fileName ?? '사진 없음'}`} onClick={onClick}>
          {inner}
        </button>
      ) : (
        <span className={cls} aria-label={`${label} 사진: ${fileName ?? '사진 없음'}`}>
          {inner}
        </span>
      )}
      {/* TODO(spec): 미리보기 카드 위치가 Figma 화면마다 칩 왼쪽·오른쪽·아래로 달라 확인 필요. 지금은 칩 아래. */}
      {hover && fileName && <PhotoPreview url={previewUrl} fileName={fileName} />}
    </div>
  );
}

/** Figma `Scrim` — 모달 뒤 딤 */
export function Scrim({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return (
    <div
      className="scrim"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {children}
    </div>
  );
}

const ACCEPT = ['image/jpeg', 'image/png'];
const MAX_BYTES = 5 * 1024 * 1024;

export function checkPhotoFile(f: { type: string; size: number }): string | null {
  if (!ACCEPT.includes(f.type)) return 'JPG 또는 PNG 파일만 올릴 수 있어요.';
  if (f.size > MAX_BYTES) return '5MB 이하 파일만 올릴 수 있어요.';
  return null;
}

/** Figma `Photo Upload Modal` — 제목·부제·드롭존·안내 3줄·취소/적용 */
export function PhotoUploadModal({ title = '대표 사진', subtitle, onCancel, onApply, guide = false, autoOptimize = false, arrowReference }: {
  title?: string; subtitle: string; onCancel: () => void; onApply: (file: File, keepArrow: boolean) => void | string | Promise<void | string>; guide?: boolean;
  autoOptimize?: boolean; arrowReference?: string | undefined;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [keepArrow, setKeepArrow] = useState(false);
  const [newPreview, setNewPreview] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  useEffect(() => () => {
    if (newPreview) URL.revokeObjectURL(newPreview);
  }, [newPreview]);

  const pick = (f: File | undefined) => {
    if (!f || busy) return;
    // 구간 사진은 적용할 때 기존 파일 검사로 바이트와 브라우저 디코딩까지 확인합니다.
    const problem = guide || autoOptimize ? null : checkPhotoFile(f);
    setKeepArrow(false);
    setNewPreview(!problem && arrowReference ? URL.createObjectURL(f) : null);
    setError(problem);
    setFile(problem ? null : f);
  };

  return (
    <dialog ref={dialogRef} className="photo-modal-host" aria-labelledby="photo-modal-title"
      onCancel={e => { e.preventDefault(); if (!busy) onCancel(); }}
      onClick={e => { if (!busy && e.target === e.currentTarget) onCancel(); }}>
      <div className="modal">
        <div className="modal__header">
          <div className="modal__titles">
            <h2 id="photo-modal-title" className="modal__title t-heading-18-bold">{title}</h2>
            <p className="modal__subtitle t-label-12-regular">{subtitle}</p>
          </div>
          <button type="button" className="modal__close" aria-label="닫기" disabled={busy} onClick={onCancel}>
            <IconX16 />
          </button>
        </div>
        <div
          className={`dropzone${over ? ' dropzone--over' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            pick(e.dataTransfer.files[0]);
          }}
        >
          <div className="dropzone__icon">
            <IconUpload22 />
          </div>
          <p className="t-title-15-bold">사진을 여기로 끌어 놓으세요</p>
          <p className="dropzone__or t-label-12-regular">또는</p>
          <Button variant="secondary" size="m" disabled={busy} onClick={() => inputRef.current?.click()}>
            파일 선택
          </Button>
          <input ref={inputRef} type="file" accept={guide || autoOptimize ? '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp' : '.jpg,.jpeg,.png,image/jpeg,image/png'}
            hidden onChange={e => { pick(e.target.files?.[0]); e.target.value = ''; }} />
          {file && <p className="dropzone__file t-label-12-medium">{file.name}</p>}
        </div>
        <div className="modal__guide t-label-12-regular">
          <p>· 권장 비율 4:3 · 1200×900px 이상</p>
          <p>{autoOptimize ? '· JPG · PNG · WebP 원본, 32MiB 이하. 방향을 적용하고 최대 1600px로 최적화합니다.' : guide ? '· JPG · PNG · WebP, 10MB 이하' : '· JPG · PNG, 5MB 이하'}</p>
          <p>{guide ? '· 이 방향 구간의 안내에 쓰이는 사진이에요' : '· 이 사진이 웹 시설 안내 카드에 보여요'}</p>
          {error && (
            <p className="modal__error" role="alert">
              {error}
            </p>
          )}
        </div>
        {arrowReference && newPreview && <div className="modal__guide">
          <img src={arrowReference} alt="이전 안내 사진" width={100} />
          <img src={newPreview} alt="선택한 새 사진" width={100} />
          <label className="check"><input type="checkbox" checked={keepArrow} disabled={busy} onChange={e => setKeepArrow(e.target.checked)} />
            같은 방향과 구도로 촬영한 사진입니다. 화살표 위치를 유지합니다.
          </label>
        </div>}
        <div className="modal__footer">
          <Button variant="secondary" size="m" disabled={busy} onClick={onCancel}>
            취소
          </Button>
          <Button variant="primary" size="m" disabled={!file || busy} onClick={() => {
            if (!file) return;
            setBusy(true);
            setError(null);
            Promise.resolve().then(() => onApply(file, keepArrow)).then(problem => {
              if (problem) setError(problem);
            }).catch(() => setError('사진을 처리하지 못했습니다. 다시 시도해 주세요.')).finally(() => setBusy(false));
          }}>
            적용
          </Button>
        </div>
      </div>
    </dialog>
  );
}
