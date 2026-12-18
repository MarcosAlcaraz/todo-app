import { useEffect, useId, useRef } from 'react';
import type { CSSProperties, InputHTMLAttributes, KeyboardEvent, ReactNode } from 'react';
import { Minus, Plus } from 'lucide-react';
import { cx } from './utils';

/* ---------- Toggle ---------- */
export interface ToggleProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'size' | 'onChange'> {
  label?: ReactNode;
  size?: 'md' | 'sm';
  onChange?: (checked: boolean) => void;
  /** Color del estado encendido (por defecto verde de sistema). */
  tint?: string;
}

export function Toggle({ label, size = 'md', onChange, tint, className, style, ...rest }: ToggleProps) {
  return (
    <label
      className={cx('ds-toggle', size === 'sm' && 'ds-toggle--sm', className)}
      style={{ ...(tint ? ({ '--ds-toggle-on': tint } as CSSProperties) : null), ...style }}
    >
      <input
        type="checkbox"
        role="switch"
        className="ds-toggle__input"
        onChange={(e) => onChange?.(e.target.checked)}
        {...rest}
      />
      {label && <span>{label}</span>}
    </label>
  );
}

/* ---------- Checkbox ---------- */
export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange'> {
  label?: ReactNode;
  indeterminate?: boolean;
  onChange?: (checked: boolean) => void;
}

export function Checkbox({ label, indeterminate = false, onChange, className, ...rest }: CheckboxProps) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return (
    <label className={cx('ds-check', className)}>
      <input
        ref={ref}
        type="checkbox"
        className="ds-check__input"
        onChange={(e) => onChange?.(e.target.checked)}
        {...rest}
      />
      {label && <span>{label}</span>}
    </label>
  );
}

/* ---------- RadioGroup ---------- */
export interface RadioGroupProps<T extends string> {
  legend?: ReactNode;
  name?: string;
  options: Array<{ value: T; label: ReactNode; disabled?: boolean }>;
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

export function RadioGroup<T extends string>({ legend, name, options, value, onChange, className }: RadioGroupProps<T>) {
  const autoName = useId();
  return (
    <fieldset className={cx('ds-radio-group', className)}>
      {legend && <legend>{legend}</legend>}
      {options.map((o) => (
        <label key={o.value} className="ds-check">
          <input
            type="radio"
            className="ds-check__input"
            name={name ?? autoName}
            value={o.value}
            checked={value === o.value}
            disabled={o.disabled}
            onChange={() => onChange(o.value)}
          />
          <span>{o.label}</span>
        </label>
      ))}
    </fieldset>
  );
}

/* ---------- SegmentedControl ---------- */
export interface SegmentedControlProps<T extends string> {
  options: Array<{ value: T; label: ReactNode }>;
  value: T;
  onChange: (value: T) => void;
  'aria-label': string;
  block?: boolean;
  className?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  block = false,
  className,
  'aria-label': ariaLabel,
}: SegmentedControlProps<T>) {
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const delta = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!delta) return;
    e.preventDefault();
    const next = (index + delta + options.length) % options.length;
    onChange(options[next]!.value);
    refs.current[next]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cx('ds-segmented', block && 'ds-segmented--block', className)}
      onKeyDown={onKeyDown}
    >
      <span
        className="ds-segmented__indicator"
        aria-hidden="true"
        style={{
          width: `calc((100% - 4px) / ${options.length})`,
          transform: `translateX(${index * 100}%)`,
        }}
      />
      {options.map((o, i) => (
        <button
          key={o.value}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="button"
          role="radio"
          aria-checked={i === index}
          tabIndex={i === index ? 0 : -1}
          className="ds-segmented__item"
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ---------- Slider ---------- */
export interface SliderProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange' | 'value'> {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  /** Iconos en los extremos (p. ej. volumen bajo y alto). */
  minIcon?: ReactNode;
  maxIcon?: ReactNode;
}

export function Slider({ value, onChange, min = 0, max = 100, minIcon, maxIcon, className, style, ...rest }: SliderProps) {
  const pct = ((value - min) / (max - min)) * 100;
  const input = (
    <input
      type="range"
      className={cx('ds-slider', className)}
      min={min}
      max={max}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      style={{ '--_pct': `${pct}%`, ...style } as CSSProperties}
      {...rest}
    />
  );
  if (!minIcon && !maxIcon) return input;
  return (
    <div className="ds-slider-row">
      {minIcon}
      {input}
      {maxIcon}
    </div>
  );
}

/* ---------- Stepper ---------- */
export interface StepperProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Nombre accesible del valor que se ajusta. */
  label: string;
  /** Muestra el valor junto al control. */
  showValue?: boolean;
}

export function Stepper({ value, onChange, min = -Infinity, max = Infinity, step = 1, label, showValue = true }: StepperProps) {
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  return (
    <div className="ds-stepper-row">
      {showValue && (
        <span className="ds-stepper-value" aria-live="polite">
          {value}
        </span>
      )}
      <div className="ds-stepper" role="group" aria-label={label}>
        <button
          type="button"
          className="ds-stepper__button"
          aria-label={`Disminuir ${label}`}
          disabled={value <= min}
          onClick={() => onChange(clamp(value - step))}
        >
          <Minus strokeWidth={2.5} aria-hidden="true" />
        </button>
        <span className="ds-stepper__divider" aria-hidden="true" />
        <button
          type="button"
          className="ds-stepper__button"
          aria-label={`Aumentar ${label}`}
          disabled={value >= max}
          onClick={() => onChange(clamp(value + step))}
        >
          <Plus strokeWidth={2.5} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
