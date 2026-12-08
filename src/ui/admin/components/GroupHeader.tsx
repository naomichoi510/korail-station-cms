import type { ReactNode } from 'react';

/** Figma `Group Header` — 섹션 제목(Title/15 Bold) + 개수(Body/13 Medium, Neutral/400) + 오른쪽 동작 */
export function GroupHeader({ title, count, id, actions }: { title: string; count: number; id: string; actions?: ReactNode }) {
  return (
    <div className="group-header">
      <h2 id={id} className="group-header__title t-title-15-bold">
        {title}
      </h2>
      <span className="group-header__count t-body-13-medium">{count}</span>
      <span className="group-header__line" />
      {actions && <div className="group-header__actions">{actions}</div>}
    </div>
  );
}
