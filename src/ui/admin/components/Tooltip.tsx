import { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** Figma `Tooltip` — 잘린 칸에 마우스를 올렸을 때만 칸 위 가운데에 전체 값 표시 */
export function Tooltip({ text, x, y }: { text: string; x: number; y: number }) {
  return createPortal(
    <div className="tooltip" role="tooltip" style={{ left: x, top: y }}>
      {text}
    </div>,
    document.body,
  );
}

/** 글자가 잘렸을 때만 툴팁을 띄우는 훅. target은 말줄임이 적용된 요소입니다. */
export function useTruncationTooltip(text: string, disabled: boolean) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const handlers = {
    onMouseEnter: (e: React.MouseEvent<HTMLElement>) => {
      if (disabled) return;
      const el = e.currentTarget.querySelector<HTMLElement>('[data-truncate]') ?? e.currentTarget;
      if (el.scrollWidth <= el.clientWidth) return;
      const r = e.currentTarget.getBoundingClientRect();
      setPos({ x: r.left + r.width / 2, y: r.top });
    },
    onMouseLeave: () => setPos(null),
  };
  const node: ReactNode = pos && !disabled ? <Tooltip text={text} x={pos.x} y={pos.y} /> : null;
  return { handlers, node };
}
