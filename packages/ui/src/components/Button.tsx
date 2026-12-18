import { forwardRef } from 'react';
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { cx } from './utils';
import { Spinner } from './Feedback';

export type ButtonVariant = 'filled' | 'tinted' | 'gray' | 'secondary' | 'plain' | 'outline' | 'glass';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'xl';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Estilo visual. Regla: un solo `filled` por vista. */
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** `pill` (por defecto) o `rounded` (radio de 12px). */
  shape?: 'pill' | 'rounded';
  /** Acción destructiva: rojo, combinable con `filled` o `tinted`. */
  destructive?: boolean;
  /** Muestra un indicador de actividad y desactiva el botón. */
  loading?: boolean;
  /** Ocupa todo el ancho disponible. */
  block?: boolean;
  /** Icono a la izquierda del texto. */
  icon?: ReactNode;
  /** Solo icono: requiere `aria-label`. */
  iconOnly?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'filled',
    size = 'md',
    shape = 'pill',
    destructive = false,
    loading = false,
    block = false,
    icon,
    iconOnly = false,
    className,
    children,
    disabled,
    type = 'button',
    ...rest
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cx(
        'ds-button',
        variant !== 'filled' && `ds-button--${variant}`,
        size !== 'md' && `ds-button--${size}`,
        shape === 'rounded' && 'ds-button--rounded',
        destructive && 'ds-button--destructive',
        block && 'ds-button--block',
        iconOnly && 'ds-button--icon',
        className,
      )}
      disabled={disabled || loading}
      data-loading={loading || undefined}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading && <Spinner size="sm" style={{ color: 'currentColor' }} />}
      {icon && <span className="ds-button__icon" aria-hidden="true">{icon}</span>}
      {!iconOnly && <span className="ds-button__label">{children}</span>}
    </button>
  );
});

export interface TextLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  /** Añade el chevrón ">" de los enlaces de apple.com. */
  chevron?: boolean;
}

/** Enlace de texto con chevrón opcional ("Más información >"). */
export function TextLink({ chevron = true, className, children, ...rest }: TextLinkProps) {
  return (
    <a className={cx('ds-link', className)} {...rest}>
      {children}
      {chevron && <ChevronRight className="ds-link__chevron" strokeWidth={2.5} aria-hidden="true" />}
    </a>
  );
}
