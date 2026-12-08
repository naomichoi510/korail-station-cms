import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { FloorMapInput } from '../../../domain/editor/commands';
import { inspectSvgFile } from '../../../exchange/svgFile';
import { IconX16 } from '../icons';
import { Button } from './Button';
import { Input } from './Controls';
import { Scrim } from './Photo';

/** 층 추가 모달이 넘기는 값 — 기존 addFloorWithMap(층 번호·이름·지도) + setFloorScale(축척·근거) 입력과 같음 */
export interface FloorModalSubmit {
  floorNumber: number;
  nameKo: string;
  nameEn: string;
  /** 새로 고른 지도 SVG. 수정·평면도 교체에서 고르지 않았으면 null */
  map: FloorMapInput | null;
  svgName: string | null;
  /** TODO(contract): 원본 평면도는 v1.1에 자리가 없어 화면에서만 씀(저장 안 됨) */
  source: { name: string; size: number } | null;
  /** 둘 다 비면 null (축척은 나중에 입력 가능) */
  scale: { metersPerUnit: number; evidence: string } | null;
}

const kb = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)}MB` : `${Math.max(1, Math.round(n / 1024))}KB`);

/**
 * Figma `Modal / 층 추가` (558:8068). 사용자 결정: 축척 입력칸(지도 1단위 = ? m, 축척 근거)은 이 모달에 그대로 둠.
 * 파일 검사는 기존 inspectSvgFile을 그대로 씀.
 */
export type FloorModalMode = 'add' | 'edit' | 'replace-svg' | 'replace-plan';

/** 수정·교체 때 채워 둘 지금 값 */
export interface FloorModalInitial {
  floorNumber: number;
  nameKo: string;
  nameEn: string;
  svgName: string;
  sourceName: string;
  scale: { metersPerUnit: number; evidence: string } | null;
}

const TITLES: Record<FloorModalMode, { title: string; submit: string }> = {
  add: { title: '층 추가', submit: '층 추가' },
  edit: { title: '층 정보 수정', submit: '저장' },
  'replace-svg': { title: '지도 SVG 교체', submit: '교체' },
  'replace-plan': { title: '평면도 교체', submit: '교체' },
};

/**
 * 층 메뉴의 `층 정보 수정` · `지도 SVG 교체` · `평면도 교체`도 같은 창(딤 + 모달)을 씀.
 * 수정은 모든 칸을 지금 값으로 채우고, 교체는 해당 파일 칸만 보여 줌.
 */
export function FloorModal({
  mode = 'add',
  initial,
  onCancel,
  onSubmit,
  workspace = false,
}: {
  mode?: FloorModalMode;
  workspace?: boolean;
  initial?: FloorModalInitial;
  onCancel: () => void;
  onSubmit: (v: FloorModalSubmit) => string | null;
}) {
  const [svg, setSvg] = useState<{ name: string; map: FloorMapInput } | null>(null);
  const [source, setSource] = useState<{ name: string; size: number } | null>(null);
  const showInfo = mode === 'add' || mode === 'edit';
  const showSvg = mode !== 'replace-plan';
  const showPlan = !workspace && mode !== 'replace-svg';
  const t = TITLES[mode];
  const [problems, setProblems] = useState<readonly string[]>([]);
  const dialog = useRef<HTMLDialogElement>(null);
  const [reading, setReading] = useState(false);
  const svgRead = useRef(0);
  const svgInput = useRef<HTMLInputElement>(null);
  const srcInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (workspace) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel, workspace]);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  function close() {
    dialog.current?.close();
    onCancel();
  }

  const pickSvg = async (file: File | undefined) => {
    if (!file) return;
    const request = ++svgRead.current;
    setSvg(null);
    setProblems([]);
    if (!/\.svg$/i.test(file.name)) {
      setReading(false);
      return setProblems(['확장자가 .svg인 파일만 가져올 수 있습니다.']);
    }
    setReading(true);
    const r = await inspectSvgFile(file).catch(() => ({ ok: false, problems: ['평면도 파일을 읽을 수 없습니다.'] }) as const);
    if (request !== svgRead.current) return;
    setReading(false);
    if (!r.ok) return setProblems(r.problems);
    setSvg({
      name: file.name,
      map: {
        bytes: new Blob([r.bytes as Uint8Array<ArrayBuffer>], { type: 'image/svg+xml' }),
        contentHash: r.contentHash,
        byteLength: r.byteLength,
        viewBox: r.root.viewBox,
        width: r.root.width,
        height: r.root.height,
      },
    });
  };

  const form = (
      <form
        className="modal modal--floor"
        role={workspace ? undefined : 'dialog'}
        aria-modal={workspace ? undefined : true}
        aria-labelledby="floor-modal-title"
        onSubmit={(e) => {
          e.preventDefault();
          if (reading) return;
          const fd = new FormData(e.currentTarget);
          const n = showInfo ? Number(fd.get('floorNumber')) : (initial?.floorNumber ?? 0);
          const ko = showInfo ? String(fd.get('nameKo') ?? '').trim() : (initial?.nameKo ?? '');
          const en = showInfo ? String(fd.get('nameEn') ?? '').trim() : (initial?.nameEn ?? '');
          const mpuText = showInfo ? String(fd.get('mpu') ?? '').trim() : initial?.scale ? String(initial.scale.metersPerUnit) : '';
          const evidence = showInfo ? String(fd.get('evidence') ?? '').trim() : (initial?.scale?.evidence ?? '');
          const errs: string[] = [];
          if ((mode === 'add' || mode === 'replace-svg') && !svg) errs.push('지도 SVG 파일을 고르세요.');
          if (mode === 'replace-plan' && !source) errs.push('평면도 파일을 고르세요.');
          if ((mpuText || evidence) && !(Number(mpuText) > 0 && evidence)) errs.push('축척은 0보다 큰 수와 축척 근거를 함께 넣어 주세요.');
          if (errs.length) return setProblems(errs);
          const err = onSubmit({
            floorNumber: n,
            nameKo: ko,
            nameEn: en,
            map: svg?.map ?? null,
            svgName: svg?.name ?? null,
            source,
            scale: mpuText ? { metersPerUnit: Number(mpuText), evidence } : null,
          });
          if (err) setProblems([err]);
          else dialog.current?.close();
        }}
      >
        <div className="modal__bar">
          <h2 id="floor-modal-title" className="modal__title t-heading-18-bold">
            {t.title}
          </h2>
          <button type="button" className="modal__x" aria-label="닫기" onClick={close}>
            <IconX16 width={20} height={20} />
          </button>
        </div>
        <div className="modal__body">
          {mode === 'replace-svg' && (
            <p className="modal__note t-body-13-regular" role="note">
              이미 찍은 지점은 좌표가 그대로라, 새 지도의 크기·위치가 다르면 지점이 어긋날 수 있어요.
            </p>
          )}
          {showInfo && (
            <div className="form-row">
              <Field label="층 번호" required width={80}>
                {/* TODO(spec): Figma 예시는 "B1"이지만 기존 기능(addFloorWithMap)은 1 이상의 정수만 받음 */}
                <Input name="floorNumber" type="number" min={1} step={1} required placeholder="1" aria-label="층 번호" defaultValue={initial?.floorNumber} readOnly={mode === 'edit'} title={mode === 'edit' ? '층 번호는 층 ID와 묶여 있어 바꿀 수 없어요' : undefined} />
              </Field>
              <Field label="이름 (한국어)" required={!workspace || mode === 'edit'}>
                <Input name="nameKo" required={!workspace || mode === 'edit'} placeholder="예: 지하 1층" aria-label="이름 한국어" defaultValue={initial?.nameKo} />
              </Field>
              <Field label="이름 (English)">
                <Input name="nameEn" placeholder="예: B1" aria-label="이름 영어" lang="en" defaultValue={initial?.nameEn} />
              </Field>
            </div>
          )}
          {showSvg && (
            <FileSlot
              title={mode === 'replace-svg' ? '새 지도 SVG' : '지도 SVG'}
              required={mode === 'add' || mode === 'replace-svg'}
              file={
                svg
                  ? { name: svg.name, meta: `${kb(svg.map.byteLength)} · viewBox ${svg.map.viewBox.width}×${svg.map.viewBox.height}` }
                  : initial?.svgName && mode === 'edit'
                    ? { name: initial.svgName, meta: '지금 파일' }
                    : null
              }
              current={mode === 'replace-svg' ? initial?.svgName : undefined}
              {...(workspace && mode === 'edit' ? {} : { onPick: () => svgInput.current?.click() })}
            />
          )}
          <input ref={svgInput} type="file" accept=".svg,image/svg+xml" hidden aria-label="지도 SVG 파일" onChange={(e) => { void pickSvg(e.target.files?.[0]); e.currentTarget.value = ''; }} />
          {/* TODO(contract): 원본 평면도는 v1.1에 자리가 없어 저장되지 않음. Figma는 필수(*) 표시 */}
          {workspace && showInfo && <p className="modal__note t-body-13-regular">원본 평면도는 별도 보관합니다. 확인한 축척과 근거를 입력하세요.</p>}
          {showPlan && (
            <FileSlot
              title={mode === 'replace-plan' ? '새 원본 평면도' : '원본 평면도'}
              required={mode !== 'edit'}
              file={source ? { name: source.name, meta: kb(source.size) } : initial?.sourceName && mode === 'edit' ? { name: initial.sourceName, meta: '지금 파일' } : null}
              current={mode === 'replace-plan' ? initial?.sourceName : undefined}
              onPick={() => srcInput.current?.click()}
            />
          )}
          <input
            ref={srcInput}
            type="file"
            accept=".pdf,.png,.jpg,.jpeg"
            hidden
            aria-label="원본 평면도 파일"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) setSource({ name: f.name, size: f.size });
            }}
          />
          {showInfo && (
            <div className="form-scale">
              <p className="t-body-13-bold">축척</p>
              <div className="form-row">
                <Field label="지도 1단위 = ? m" width={140}>
                  <Input name="mpu" type="number" min={0} step="any" placeholder="0.133" aria-label="지도 1단위 = ? m" defaultValue={initial?.scale?.metersPerUnit} />
                </Field>
                <Field label="축척 근거">
                  <Input name="evidence" placeholder="예: 평면도 A-B01 · S=1/200" aria-label="축척 근거" defaultValue={initial?.scale?.evidence} />
                </Field>
              </div>
            </div>
          )}
          {problems.length > 0 && (
            <ul className="modal__problems" role="alert">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
        </div>
        <div className="modal__actions">
          <Button variant="secondary" onClick={close}>
            취소
          </Button>
          <Button htmlType="submit" disabled={reading || (workspace && (mode === 'add' || mode === 'replace-svg') && !svg)}>{t.submit}</Button>
        </div>
      </form>
  );
  return workspace ? (
    <dialog ref={dialog} className="workspace-floor-dialog" aria-labelledby="floor-modal-title" onCancel={(e) => { e.preventDefault(); close(); }}>
      {form}
    </dialog>
  ) : <Scrim onClose={onCancel}>{form}</Scrim>;
}

function Field({ label, required = false, width, children }: { label: string; required?: boolean; width?: number; children: ReactNode }) {
  return (
    <label className="form-field" style={width ? { flex: `0 0 ${width}px` } : undefined}>
      <span className="form-field__label t-label-12-medium">
        {label}
        {required && <span className="form-field__req">*</span>}
      </span>
      {children}
    </label>
  );
}

function FileSlot({
  title,
  required,
  file,
  current,
  onPick,
}: {
  title: string;
  required: boolean;
  file: { name: string; meta: string } | null;
  current?: string | undefined;
  onPick?: () => void;
}) {
  return (
    <div className="file-slot">
      <p className="file-slot__title t-body-13-bold">
        {title}
        {required && <span className="form-field__req">*</span>}
        {current && <span className="file-slot__current t-label-12-regular">지금 파일: {current}</span>}
      </p>
      <div className="file-slot__row">
        <div className="file-slot__texts">
          <p className="t-body-13-semibold">{file ? file.name : '파일을 고르세요'}</p>
          {file && <p className="file-slot__meta t-caption-11-regular">{file.meta}</p>}
        </div>
        {onPick && <button type="button" className="link-button" onClick={onPick}>
          {file ? '다른 파일 선택' : '파일 선택'}
        </button>}
      </div>
    </div>
  );
}
