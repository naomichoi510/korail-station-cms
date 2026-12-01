import { useState } from 'react';
import type { LocalizedText } from '../../contract';

/** 한국어·영어 입력. 포커스를 벗어날 때만 저장해 입력 중 revision이 계속 바뀌지 않게 합니다. */
export function LocalizedInput(props: { label: string; value: LocalizedText; onCommit: (v: LocalizedText) => void; multiline?: boolean }) {
  const { label, value, onCommit, multiline } = props;
  const [ko, setKo] = useState(value.ko);
  const [en, setEn] = useState(value.en);
  const commit = () => {
    if (ko !== value.ko || en !== value.en) onCommit({ ko, en });
  };
  const Field = multiline ? 'textarea' : 'input';
  return (
    <fieldset className="loc-input">
      <legend>{label}</legend>
      <label>
        한국어
        <Field value={ko} onChange={(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setKo(e.target.value)} onBlur={commit} />
      </label>
      <label>
        English
        <Field value={en} onChange={(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setEn(e.target.value)} onBlur={commit} lang="en" />
      </label>
    </fieldset>
  );
}
