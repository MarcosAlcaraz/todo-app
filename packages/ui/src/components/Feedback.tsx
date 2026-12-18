import type { CSSProperties, ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import { cx } from './utils';

/* ---------- Spinner (indicador de actividad de 8 aspas) ---------- */
export interface SpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  label?: string;
  className?: string;
  style?: CSSProperties;
}

const SPINNER_SIZE = { sm: 16, md: 20, lg: 36 } as const;

export function Spinner({ size = 'md', label = 'Cargando', className, style }: SpinnerProps) {
  return (
    <span
      role="status"
      aria-label={label}
      className={cx('ds-spinner', className)}
      style={{ '--_size': `${SPINNER_SIZE[size]}px`, ...style } as CSSProperties}
    >
      {Array.from({ length: 8 }, (_, i) => (
        <span
          key={i}
          className="ds-spinner__blade"
          style={{ transform: `rotate(${i * 45}deg)`, animationDelay: `${-0.8 + i * 0.1}s` }}
        />
      ))}
    </span>
  );
}

/* ---------- ProgressBar ---------- */
export interface ProgressBarProps {
  /** 0–100. Sin valor = indeterminado. */
  value?: number;
  label: string;
  className?: string;
}

export function ProgressBar({ value, label, className }: ProgressBarProps) {
  const indeterminate = value === undefined;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={indeterminate ? undefined : Math.round(value)}
      className={cx('ds-progress', className)}
      data-indeterminate={indeterminate || undefined}
    >
      <div className="ds-progress__bar" style={{ width: `${indeterminate ? 35 : value}%` }} />
    </div>
  );
}

/* ---------- ProgressRing ---------- */
export interface ProgressRingProps {
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  label: string;
  children?: ReactNode;
}

export function ProgressRing({ value, size = 64, stroke = 7, color, label, children }: ProgressRingProps) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value)}
      style={{ position: 'relative', width: size, height: size, display: 'inline-grid', placeItems: 'center' }}
    >
      <svg width={size} height={size} className="ds-ring" style={{ position: 'absolute', inset: 0 }}>
        <circle className="ds-ring__track" cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} />
        <circle
          className="ds-ring__value"
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(100, Math.max(0, value)) / 100)}
          style={color ? ({ '--_ring': color } as CSSProperties) : undefined}
        />
      </svg>
      {children && <span style={{ position: 'relative', font: 'var(--ds-text-footnote)', fontWeight: 600 }}>{children}</span>}
    </div>
  );
}

/* ---------- Banner (aviso en línea) ---------- */
export type Tone = 'info' | 'success' | 'warning' | 'danger';

const TONE_ICON: Record<Tone, ReactNode> = {
  info: <Info className="ds-banner__icon" aria-hidden="true" />,
  success: <CheckCircle2 className="ds-banner__icon" aria-hidden="true" />,
  warning: <AlertTriangle className="ds-banner__icon" aria-hidden="true" />,
  danger: <XCircle className="ds-banner__icon" aria-hidden="true" />,
};

export interface BannerProps {
  tone?: Tone;
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function Banner({ tone = 'info', title, children, action, className }: BannerProps) {
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={cx('ds-banner', tone !== 'info' && `ds-banner--${tone}`, className)}>
      {TONE_ICON[tone]}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
        {title && <span className="ds-banner__title">{title}</span>}
        {children && <span className="ds-banner__text">{children}</span>}
      </div>
      {action}
    </div>
  );
}
