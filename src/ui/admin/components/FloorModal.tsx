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
  map: FloorMapInput;
  svgName: string;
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
export function FloorModal({ onCancel, onSubmit }: { onCancel: () => void; onSubmit: (v: FloorModalSubmit) => string | null }) {
  const [svg, setSvg] = useState<{ name: string; map: FloorMapInput } | null>(null);
  const [source, setSource] = useState<{ name: string; size: number } | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const svgInput = useRef<HTMLInputElement>(null);
  const srcInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  const pickSvg = async (file: File | undefined) => {
    if (!file) return;
    if (!/\.svg$/i.test(file.name)) return setProblems(['확장자가 .svg인 파일만 가져올 수 있습니다.']);
    const r = await inspectSvgFile(file);
    if (!r.ok) return setProblems(r.problems);
    setProblems([]);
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

  return (
    <Scrim onClose={onCancel}>
      <form
        className="modal modal--floor"
        role="dialog"
        aria-modal="true"
        aria-labelledby="floor-modal-title"
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const n = Number(fd.get('floorNumber'));
          const ko = String(fd.get('nameKo') ?? '').trim();
          const en = String(fd.get('nameEn') ?? '').trim();
          const mpuText = String(fd.get('mpu') ?? '').trim();
          const evidence = String(fd.get('evidence') ?? '').trim();
          const errs: string[] = [];
          if (!svg) errs.push('지도 SVG 파일을 고르세요.');
          if ((mpuText || evidence) && !(Number(mpuText) > 0 && evidence)) errs.push('축척은 0보다 큰 수와 축척 근거를 함께 넣어 주세요.');
          if (errs.length || !svg) return setProblems(errs);
          const err = onSubmit({
            floorNumber: n,
            nameKo: ko,
            nameEn: en,
            map: svg.map,
            svgName: svg.name,
            source,
            scale: mpuText ? { metersPerUnit: Number(mpuText), evidence } : null,
          });
          if (err) setProblems([err]);
        }}
      >
        <div className="modal__bar">
          <h2 id="floor-modal-title" className="modal__title t-heading-18-bold">
            층 추가
          </h2>
          <button type="button" className="modal__x" aria-label="닫기" onClick={onCancel}>
            <IconX16 width={20} height={20} />
          </button>
        </div>
        <div className="modal__body">
          <div className="form-row">
            <Field label="층 번호" required width={80}>
              {/* TODO(spec): Figma 예시는 "B1"이지만 기존 기능(addFloorWithMap)은 1 이상의 정수만 받음 */}
              <Input name="floorNumber" type="number" min={1} step={1} required placeholder="1" aria-label="층 번호" />
            </Field>
            <Field label="이름 (한국어)" required>
              <Input name="nameKo" required placeholder="예: 지하 1층" aria-label="이름 한국어" />
            </Field>
            <Field label="이름 (English)">
              <Input name="nameEn" placeholder="예: B1" aria-label="이름 영어" lang="en" />
            </Field>
          </div>
          <FileSlot
            title="지도 SVG"
            required
            file={svg ? { name: svg.name, meta: `${kb(svg.map.byteLength)} · viewBox ${svg.map.viewBox.width}×${svg.map.viewBox.height}` } : null}
            onPick={() => svgInput.current?.click()}
          />
          <input ref={svgInput} type="file" accept=".svg,image/svg+xml" hidden aria-label="지도 SVG 파일" onChange={(e) => void pickSvg(e.target.files?.[0])} />
          {/* TODO(contract): 원본 평면도는 v1.1에 자리가 없어 저장되지 않음. Figma는 필수(*) 표시 */}
          <FileSlot title="원본 평면도" required file={source ? { name: source.name, meta: kb(source.size) } : null} onPick={() => srcInput.current?.click()} />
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
          <div className="form-scale">
            <p className="t-body-13-bold">축척</p>
            <div className="form-row">
              <Field label="지도 1단위 = ? m" width={140}>
                <Input name="mpu" type="number" min={0} step="any" placeholder="0.133" aria-label="지도 1단위 = ? m" />
              </Field>
              <Field label="축척 근거">
                <Input name="evidence" placeholder="예: 평면도 A-B01 · S=1/200" aria-label="축척 근거" />
              </Field>
            </div>
          </div>
          {problems.length > 0 && (
            <ul className="modal__problems" role="alert">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
        </div>
        <div className="modal__actions">
          <Button variant="secondary" onClick={onCancel}>
            취소
          </Button>
          <Button htmlType="submit">층 추가</Button>
        </div>
      </form>
    </Scrim>
  );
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

function FileSlot({ title, required, file, onPick }: { title: string; required: boolean; file: { name: string; meta: string } | null; onPick: () => void }) {
  return (
    <div className="file-slot">
      <p className="file-slot__title t-body-13-bold">
        {title}
        {required && <span className="form-field__req">*</span>}
      </p>
      <div className="file-slot__row">
        <div className="file-slot__texts">
          <p className="t-body-13-semibold">{file ? file.name : '파일을 고르세요'}</p>
          {file && <p className="file-slot__meta t-caption-11-regular">{file.meta}</p>}
        </div>
        <button type="button" className="link-button" onClick={onPick}>
          {file ? '교체' : '파일 선택'}
        </button>
      </div>
    </div>
  );
}
