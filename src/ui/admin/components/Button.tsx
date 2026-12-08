import type { ButtonHTMLAttributes } from 'react';

/** Figma `Button` — Type Primary·Secondary·Ghost·Danger·Danger Line × Size S·M, State Default·Disabled */
export type ButtonType = 'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-line';

interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> {
  variant?: ButtonType;
  size?: 'm' | 's';
  htmlType?: 'button' | 'submit';
}

export function Button({ variant = 'primary', size = 'm', htmlType = 'button', className, ...rest }: ButtonProps) {
  const cls = `btn btn--${size} btn--${variant}${className ? ` ${className}` : ''}`;
  return <button type={htmlType} className={cls} {...rest} />;
}

/** Figma `Link Button` — 툴바의 `+ 추가` · `– 삭제`, 출입구 섹션의 `수정` */
export function LinkButton({ tone = 'primary', className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'primary' | 'danger' | 'neutral' }) {
  return <button type="button" className={`link-button${tone === 'primary' ? '' : ` link-button--${tone}`}${className ? ` ${className}` : ''}`} {...rest} />;
}
