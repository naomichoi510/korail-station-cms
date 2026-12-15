import { useState } from 'react';
import { IconX16 } from '../icons';
import { Button } from './Button';
import { Input } from './Controls';
import { Scrim } from './Photo';

/** 새 역 추가 창에서 받는 역 코드: 영문 대문자·숫자 2~6자 (Figma 명세 `새 역 추가 창`) */
export const STATION_CODE_RE = /^[A-Z][A-Z0-9]{1,5}$/;

export interface StationModalValues {
  code: string;
  nameKo: string;
  nameEn: string;
}

/**
 * Figma `기본정보 / 새 역 추가 창`(978:8259) · `역 정보 수정 창`(977:7908) · 오류 화면(985:8783).
 * 같은 창 하나를 add(코드 입력) · edit(코드 읽기 전용) 두 모드로 씁니다.
 * onSubmit이 문제를 돌려주면 해당 칸 아래 빨간 문구로 보여 줍니다.
 */
export function StationModal({
  mode,
  initial,
  existing,
  onCancel,
  onSubmit,
}: {
  mode: 'add' | 'edit';
  initial?: StationModalValues;
  /** 중복 검사용: 다른 역들의 코드와 한국어 이름 */
  existing: { code: string; nameKo: string }[];
  onCancel: () => void;
  /** 성공하면 null, 실패하면 창 아래에 보일 문구 */
  onSubmit: (v: StationModalValues) => string | null;
}) {
  const [nameKo, setNameKo] = useState(initial?.nameKo ?? '');
  const [nameEn, setNameEn] = useState(initial?.nameEn ?? '');
  const [code, setCode] = useState(initial?.code ?? '');
  const [tried, setTried] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const others = existing.filter((s) => s.code !== initial?.code);
  const ko = nameKo.trim();
  const nameError = ko && others.some((s) => s.nameKo === ko) ? '이미 있는 역 이름이에요' : null;
  const codeError =
    mode === 'edit' || !code
      ? null
      : others.some((s) => s.code === code)
        ? '이미 있는 역 코드예요'
        : tried && !STATION_CODE_RE.test(code)
          ? '역 코드는 영문 대문자와 숫자 2~6자로 넣어 주세요'
          : null;
  const unchanged = mode === 'edit' && ko === (initial?.nameKo ?? '') && nameEn.trim() === (initial?.nameEn ?? '');
  const disabled = !ko || (mode === 'add' && !code) || Boolean(nameError) || Boolean(codeError) || unchanged;
  const title = mode === 'add' ? '새 역 추가' : '역 정보 수정';

  return (
    <Scrim onClose={onCancel}>
      <form
        className="modal modal--station"
        role="dialog"
        aria-modal="true"
        aria-labelledby="station-modal-title"
        onKeyDown={(e) => e.key === 'Escape' && onCancel()}
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (disabled || (mode === 'add' && !STATION_CODE_RE.test(code))) return;
          setProblem(onSubmit({ code, nameKo: ko, nameEn: nameEn.trim() }));
        }}
      >
        <div className="modal__bar">
          <h2 id="station-modal-title" className="modal__title t-heading-18-bold">
            {title}
          </h2>
          <button type="button" className="modal__x" aria-label="닫기" onClick={onCancel}>
            <IconX16 width={20} height={20} />
          </button>
        </div>
        <div className="modal__body station-modal__body">
          <label className="form-field">
            <span className="form-field__label t-label-12-medium">
              역 이름 (한국어)<span className="form-field__req">*</span>
            </span>
            <Input
              aria-label="역 이름 한국어"
              className={nameError ? 'input--error' : undefined}
              aria-invalid={Boolean(nameError) || undefined}
              placeholder="예: 서대전역"
              maxLength={20}
              value={nameKo}
              autoFocus
              onChange={(e) => setNameKo(e.target.value)}
            />
            <span className={`station-modal__help t-label-12-regular${nameError ? ' station-modal__help--error' : ''}`}>
              {nameError ?? '최대 20자 · 같은 이름의 역은 만들 수 없어요'}
            </span>
          </label>
          <label className="form-field">
            <span className="form-field__label t-label-12-medium">역 이름 (English)</span>
            <Input aria-label="역 이름 영어" lang="en" placeholder="예: Seodaejeon" maxLength={30} value={nameEn} onChange={(e) => setNameEn(e.target.value)} />
          </label>
          <label className="form-field">
            <span className="form-field__label t-label-12-medium">
              역 코드{mode === 'add' && <span className="form-field__req">*</span>}
            </span>
            <Input
              aria-label="역 코드"
              className={codeError ? 'input--error' : undefined}
              aria-invalid={Boolean(codeError) || undefined}
              placeholder="예: SDJ"
              maxLength={6}
              value={code}
              readOnly={mode === 'edit'}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            />
            <span className={`station-modal__help t-label-12-regular${codeError ? ' station-modal__help--error' : ''}`}>
              {codeError ??
                (mode === 'add'
                  ? '영문 대문자·숫자 2~6자 · 만든 뒤에는 바꿀 수 없어요 (지점·QR 번호 앞에 붙어요. 예: SDJ-N001)'
                  : '역 코드는 바꿀 수 없어요 (지점·QR 번호 앞에 붙어 있어요)')}
            </span>
          </label>
          {problem && (
            <p className="modal__problems" role="alert">
              {problem}
            </p>
          )}
        </div>
        <div className="modal__actions">
          <Button variant="secondary" onClick={onCancel}>
            취소
          </Button>
          <Button htmlType="submit" disabled={disabled}>
            {mode === 'add' ? '추가' : '저장'}
          </Button>
        </div>
      </form>
    </Scrim>
  );
}
