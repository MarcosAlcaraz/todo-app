import { forwardRef, useId, useRef, useState } from 'react';
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { ChevronsUpDown, Search, X } from 'lucide-react';
import { cx } from './utils';

interface FieldFrameProps {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  id: string;
  children: ReactNode;
  className?: string;
}

function FieldFrame({ label, hint, error, id, children, className }: FieldFrameProps) {
  const message = error ?? hint;
  return (
    <div className={cx('ds-field', className)}>
      {label && (
        <label className="ds-field__label" htmlFor={id}>
          {label}
        </label>
      )}
      {children}
      {message && (
        <span id={`${id}-hint`} className="ds-field__hint" data-tone={error ? 'error' : undefined}>
          {message}
        </span>
      )}
    </div>
  );
}

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size' | 'prefix'> {
  label?: ReactNode;
  hint?: ReactNode;
  /** Mensaje de error: marca el campo como inválido. */
  error?: ReactNode;
  /** Contenido a la izquierda (icono). */
  prefix?: ReactNode;
  /** Contenido a la derecha (icono, unidad, botón). */
  suffix?: ReactNode;
  size?: 'md' | 'lg';
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, hint, error, prefix, suffix, size = 'md', id, className, disabled, ...rest },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  return (
    <FieldFrame label={label} hint={hint} error={error} id={inputId} className={className}>
      <div
        className={cx('ds-input-wrap', size === 'lg' && 'ds-input-wrap--lg')}
        data-invalid={error ? 'true' : undefined}
        data-disabled={disabled || undefined}
      >
        {prefix && <span className="ds-input-wrap__adornment">{prefix}</span>}
        <input
          ref={ref}
          id={inputId}
          className="ds-input"
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? `${inputId}-hint` : undefined}
          {...rest}
        />
        {suffix && <span className="ds-input-wrap__adornment">{suffix}</span>}
      </div>
    </FieldFrame>
  );
});

export interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
}

export const TextArea = forwardRef<HTMLTextAreaElement, TextAreaProps>(function TextArea(
  { label, hint, error, id, className, ...rest },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  return (
    <FieldFrame label={label} hint={hint} error={error} id={inputId} className={className}>
      <div className="ds-input-wrap" data-invalid={error ? 'true' : undefined}>
        <textarea
          ref={ref}
          id={inputId}
          className="ds-input"
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? `${inputId}-hint` : undefined}
          {...rest}
        />
      </div>
    </FieldFrame>
  );
});

export interface SearchFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value' | 'type'> {
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
}

/** Campo de búsqueda con relleno gris y botón para limpiar. */
export function SearchField({
  value,
  defaultValue = '',
  onChange,
  placeholder = 'Buscar',
  className,
  'aria-label': ariaLabel,
  ...rest
}: SearchFieldProps) {
  const [inner, setInner] = useState(defaultValue);
  const current = value ?? inner;
  const inputRef = useRef<HTMLInputElement>(null);
  const update = (next: string) => {
    if (value === undefined) setInner(next);
    onChange?.(next);
  };
  return (
    <div className={cx('ds-input-wrap ds-input-wrap--search', className)}>
      <span className="ds-input-wrap__adornment">
        <Search aria-hidden="true" />
      </span>
      <input
        ref={inputRef}
        type="search"
        className="ds-input"
        placeholder={placeholder}
        aria-label={ariaLabel ?? placeholder}
        value={current}
        onChange={(e) => update(e.target.value)}
        {...rest}
      />
      {current && (
        <button
          type="button"
          className="ds-search-clear"
          aria-label="Limpiar búsqueda"
          onClick={() => {
            update('');
            inputRef.current?.focus();
          }}
        >
          <X strokeWidth={3} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: ReactNode;
  hint?: ReactNode;
  options: Array<{ value: string; label: string }>;
}

/** Select nativo con el estilo del sistema (conserva accesibilidad y teclado del navegador). */
export function Select({ label, hint, options, id, className, ...rest }: SelectProps) {
  const autoId = useId();
  const selectId = id ?? autoId;
  return (
    <FieldFrame label={label} hint={hint} id={selectId} className={className}>
      <div className="ds-input-wrap">
        <select id={selectId} className="ds-input ds-select" {...rest}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <span className="ds-select-chevron" aria-hidden="true">
          <ChevronsUpDown />
        </span>
      </div>
    </FieldFrame>
  );
}
