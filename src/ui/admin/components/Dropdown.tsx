import { useMemo, useState } from 'react';
import { asciiCompare } from '../../../lib/ascii';
import { Input, SearchField } from './Controls';
import { Button } from './Button';
import { IconPlus14 } from '../icons';

export interface DropdownOption {
  id: string;
  title: string;
  meta?: string;
}

/** Figma `Dropdown Item` — State Selected·Default, Show Meta, Show Checkbox */
function DropdownItem({ option, selected, showCheckbox, onPick }: { option: DropdownOption; selected: boolean; showCheckbox: boolean; onPick: () => void }) {
  return (
    <li>
      <button
        type="button"
        role="option"
        aria-selected={selected}
        className={`dropdown-item${selected ? ' dropdown-item--selected' : ''}`}
        onMouseDown={(e) => e.preventDefault()}
        onClick={onPick}
      >
        {showCheckbox && <input type="checkbox" className="checkbox" checked={selected} readOnly tabIndex={-1} aria-hidden="true" />}
        <span className="dropdown-item__title">{option.title}</span>
        {option.meta && <span className="dropdown-item__meta">{option.meta}</span>}
      </button>
    </li>
  );
}

/** Figma `Dropdown` Type=Node — 맨 위 검색칸 + 항목(오른쪽 보조 정보) */
export function NodeDropdown({ options, selectedId, placeholder, onSelect }: { options: DropdownOption[]; selectedId: string | null; placeholder: string; onSelect: (id: string) => void }) {
  const [q, setQ] = useState('');
  const shown = useMemo(() => {
    const k = q.trim().toLowerCase();
    return k ? options.filter((o) => o.title.toLowerCase().includes(k) || o.id.toLowerCase().includes(k)) : options;
  }, [options, q]);
  return (
    <div className="dropdown dropdown--node" onMouseDown={(e) => e.stopPropagation()}>
      <SearchField size="s" placeholder={placeholder} value={q} onChange={(e) => setQ(e.target.value)} aria-label={placeholder} autoFocus />
      <ul className="dropdown__list" role="listbox">
        {shown.map((o) => (
          <DropdownItem key={o.id} option={o} selected={o.id === selectedId} showCheckbox={false} onPick={() => onSelect(o.id)} />
        ))}
        {shown.length === 0 && <li className="dropdown__empty">찾는 지점이 없어요</li>}
      </ul>
      {/* TODO(spec): 노드 드롭다운 맨 아래 안내 한 줄("층은 고른 노드에 맞춰 자동으로 바뀌어요") — Figma에 없어 구현 여부 확인 필요 */}
    </div>
  );
}

export const DAY_OPTIONS = ['월', '화', '수', '목', '금', '토', '일'] as const;
export const ALL_YEAR = '연중무휴';
const DAY_ORDER = [...DAY_OPTIONS, ALL_YEAR];

/** 휴무 여러 선택 규칙: 연중무휴 ↔ 요일은 서로 배타. 화면 값은 "토, 일" */
export function toggleDay(current: readonly string[], day: string): string[] {
  if (day === ALL_YEAR) return current.includes(ALL_YEAR) ? [] : [ALL_YEAR];
  const days = current.filter((d) => d !== ALL_YEAR);
  const next = days.includes(day) ? days.filter((d) => d !== day) : [...days, day];
  return next.sort((a, b) => DAY_ORDER.indexOf(a) - DAY_ORDER.indexOf(b) || asciiCompare(a, b));
}
export const formatDays = (days: readonly string[]) => days.join(', ');

/** Figma `Dropdown` Type=Day — 검색칸 없음, 체크박스 여러 선택, 4개 반 보이고 스크롤 */
export function DayDropdown({ value, onChange }: { value: readonly string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="dropdown dropdown--day" onMouseDown={(e) => e.stopPropagation()}>
      <ul className="dropdown__list" role="listbox" aria-multiselectable="true">
        {DAY_ORDER.map((d) => (
          <DropdownItem key={d} option={{ id: d, title: d }} selected={value.includes(d)} showCheckbox onPick={() => onChange(toggleDay(value, d))} />
        ))}
      </ul>
    </div>
  );
}

/** 상태 선택: 운영 중 / 점검 중 / 운영 종료 */
export function SimpleDropdown({ options, selectedId, onSelect }: { options: DropdownOption[]; selectedId: string | null; onSelect: (id: string) => void }) {
  return (
    <div className="dropdown" onMouseDown={(e) => e.stopPropagation()}>
      <ul className="dropdown__list" role="listbox">
        {options.map((o) => (
          <DropdownItem key={o.id} option={o} selected={o.id === selectedId} showCheckbox={false} onPick={() => onSelect(o.id)} />
        ))}
      </ul>
    </div>
  );
}

/**
 * 기본정보 역 선택 드롭다운 — 검색칸 + 역 목록 + 맨 아래 `+ 역 추가`.
 * 역 추가는 기존 기능 createStation(역 ID, 이름 한국어·영어)을 그대로 쓰므로 같은 세 칸을 받습니다.
 * TODO(spec): 역 추가 입력 모양은 Figma에 없어 드롭다운 안에 간단히 둠.
 */
export function StationDropdown({
  stations,
  selectedId,
  onSelect,
  onCreate,
}: {
  stations: DropdownOption[];
  selectedId: string;
  onSelect: (id: string) => void;
  /** 실패하면 안내 문구를 돌려줌 */
  onCreate: (id: string, nameKo: string, nameEn: string) => string | null;
}) {
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const k = q.trim().toLowerCase();
  const shown = k ? stations.filter((o) => o.title.toLowerCase().includes(k) || o.id.toLowerCase().includes(k)) : stations;
  return (
    <div className="dropdown dropdown--station" onMouseDown={(e) => e.stopPropagation()}>
      <SearchField size="s" placeholder="역 이름 · ID 검색" aria-label="역 이름 · ID 검색" value={q} onChange={(e) => setQ(e.target.value)} autoFocus={!adding} />
      <ul className="dropdown__list" role="listbox" aria-label="역 목록">
        {shown.map((o) => (
          <DropdownItem key={o.id} option={o} selected={o.id === selectedId} showCheckbox={false} onPick={() => onSelect(o.id)} />
        ))}
        {shown.length === 0 && <li className="dropdown__empty">찾는 역이 없어요</li>}
      </ul>
      <div className="dropdown__footer">
        {adding ? (
          <form
            className="station-add"
            aria-label="역 추가"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              const problem = onCreate(String(fd.get('id') ?? '').trim(), String(fd.get('ko') ?? '').trim(), String(fd.get('en') ?? '').trim());
              setError(problem);
              if (!problem) setAdding(false);
            }}
          >
            <Input size="s" name="ko" placeholder="역 이름 (예: 대전역)" aria-label="역 이름 한국어" required autoFocus />
            <Input size="s" name="en" placeholder="English (예: Daejeon)" aria-label="역 이름 영어" lang="en" />
            <Input size="s" name="id" placeholder="역 ID 영문 대문자 (예: DJN)" aria-label="역 ID" required pattern="[A-Z][A-Z0-9]{0,15}" />
            {error && (
              <p className="station-add__error" role="alert">
                {error}
              </p>
            )}
            <div className="station-add__actions">
              <Button variant="secondary" size="s" onClick={() => (setAdding(false), setError(null))}>
                취소
              </Button>
              <Button variant="primary" size="s" htmlType="submit">
                추가
              </Button>
            </div>
          </form>
        ) : (
          <button type="button" className="category-add t-label-12-medium" onClick={() => setAdding(true)}>
            <IconPlus14 />
            역 추가
          </button>
        )}
      </div>
    </div>
  );
}
