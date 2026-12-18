import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { cx } from './utils';

/* ---------- List (inset grouped) ---------- */
export interface ListSectionProps {
  header?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  /** `inset` = grupo con fondo y esquinas redondeadas (por defecto); `plain` = sin contenedor. */
  variant?: 'inset' | 'plain';
  className?: string;
}

export function ListSection({ header, footer, children, variant = 'inset', className }: ListSectionProps) {
  return (
    <section className={cx('ds-list-section', className)}>
      {header && <h3 className="ds-list-section__header">{header}</h3>}
      <ul className={cx('ds-list', variant === 'plain' && 'ds-list--plain')} role="list">
        {children}
      </ul>
      {footer && <p className="ds-list-section__footer">{footer}</p>}
    </section>
  );
}

export interface ListItemProps {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Icono dentro de un cuadro de color (estilo Ajustes). */
  icon?: ReactNode;
  iconColor?: string;
  /** Texto secundario a la derecha. */
  detail?: ReactNode;
  /** Control a la derecha (Toggle, Badge...). */
  accessory?: ReactNode;
  /** Muestra chevrón de navegación. Por defecto, si hay href u onClick. */
  chevron?: boolean;
  href?: string;
  onClick?: () => void;
  destructive?: boolean;
}

export function ListItem({ title, subtitle, icon, iconColor, detail, accessory, chevron, href, onClick, destructive }: ListItemProps) {
  const interactive = Boolean(href || onClick);
  const showChevron = chevron ?? (interactive && !accessory);
  const body = (
    <>
      {icon && (
        <span className="ds-list-item__icon" style={{ '--_icon-bg': iconColor } as CSSProperties} aria-hidden="true">
          {icon}
        </span>
      )}
      <span className="ds-list-item__content">
        <span className="ds-list-item__title">{title}</span>
        {subtitle && <span className="ds-list-item__subtitle">{subtitle}</span>}
      </span>
      {detail && <span className="ds-list-item__detail">{detail}</span>}
      {accessory}
      {showChevron && <ChevronRight className="ds-list-item__chevron" strokeWidth={3} aria-hidden="true" />}
    </>
  );
  const cls = cx('ds-list-item', destructive && 'ds-list-item--destructive');
  return (
    <li>
      {href ? (
        <a className={cls} href={href}>
          {body}
        </a>
      ) : onClick ? (
        <button type="button" className={cls} onClick={onClick}>
          {body}
        </button>
      ) : (
        <div className={cls}>{body}</div>
      )}
    </li>
  );
}

/* ---------- Card ---------- */
export interface CardProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  variant?: 'plain' | 'outlined' | 'elevated' | 'filled' | 'glass';
  interactive?: boolean;
  eyebrow?: ReactNode;
  title?: ReactNode;
  media?: ReactNode;
  footer?: ReactNode;
}

export function Card({ variant = 'outlined', interactive, eyebrow, title, media, footer, className, children, ...rest }: CardProps) {
  return (
    <div
      className={cx('ds-card', variant !== 'plain' && `ds-card--${variant}`, interactive && 'ds-card--interactive', className)}
      {...rest}
    >
      {media && <div className="ds-card__media">{media}</div>}
      {eyebrow && <span className="ds-card__eyebrow">{eyebrow}</span>}
      {title && <h3 className="ds-card__title">{title}</h3>}
      {children && <div className="ds-card__body">{children}</div>}
      {footer && <div className="ds-card__footer">{footer}</div>}
    </div>
  );
}

/* ---------- Badge ---------- */
export interface BadgeProps {
  children: ReactNode;
  color?: 'accent' | 'gray' | 'green' | 'orange' | 'red' | 'purple';
  solid?: boolean;
  dot?: boolean;
  className?: string;
}

export function Badge({ children, color = 'accent', solid, dot, className }: BadgeProps) {
  return (
    <span className={cx('ds-badge', color !== 'accent' && `ds-badge--${color}`, solid && 'ds-badge--solid', className)}>
      {dot && <span className="ds-badge__dot" aria-hidden="true" />}
      {children}
    </span>
  );
}

/** Contador rojo de notificaciones. */
export function Count({ value, max = 99 }: { value: number; max?: number }) {
  return <span className="ds-count">{value > max ? `${max}+` : value}</span>;
}

/* ---------- Avatar ---------- */
export interface AvatarProps {
  name: string;
  src?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
}

export function Avatar({ name, src, size = 'md', className }: AvatarProps) {
  return (
    <span className={cx('ds-avatar', size !== 'md' && `ds-avatar--${size}`, className)} role="img" aria-label={name}>
      {src ? <img src={src} alt="" /> : initials(name)}
    </span>
  );
}

export function AvatarGroup({ children }: { children: ReactNode }) {
  return <span className="ds-avatar-group">{children}</span>;
}

/* ---------- Disclosure ---------- */
export interface DisclosureProps {
  summary: ReactNode;
  children: ReactNode;
  defaultOpen?: boolean;
  /** Mismo `name` = solo uno abierto a la vez (acordeón exclusivo). */
  name?: string;
}

export function Disclosure({ summary, children, defaultOpen, name }: DisclosureProps) {
  return (
    <details className="ds-disclosure" open={defaultOpen} name={name}>
      <summary className="ds-disclosure__summary">
        {summary}
        <ChevronDown className="ds-disclosure__icon" strokeWidth={2.5} aria-hidden="true" />
      </summary>
      <div className="ds-disclosure__content">{children}</div>
    </details>
  );
}

/* ---------- Divider / Kbd ---------- */
export function Divider({ vertical, className }: { vertical?: boolean; className?: string }) {
  return <hr className={cx('ds-divider', vertical && 'ds-divider--vertical', className)} aria-orientation={vertical ? 'vertical' : undefined} />;
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="ds-kbd">{children}</kbd>;
}
