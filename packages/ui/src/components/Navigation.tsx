import { useId, useRef } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { cx } from './utils';

/* ---------- GlobalNav (barra translúcida tipo apple.com) ---------- */
export interface GlobalNavProps {
  brand: ReactNode;
  links?: Array<{ label: string; href: string; current?: boolean }>;
  actions?: ReactNode;
  wide?: boolean;
}

export function GlobalNav({ brand, links = [], actions, wide }: GlobalNavProps) {
  return (
    <header className="ds-globalnav">
      <nav className={cx('ds-container', wide && 'ds-container--wide', 'ds-globalnav__inner')} aria-label="Principal">
        {brand}
        <ul className="ds-globalnav__links">
          {links.map((l) => (
            <li key={l.href}>
              <a className="ds-globalnav__link" href={l.href} aria-current={l.current ? 'page' : undefined}>
                {l.label}
              </a>
            </li>
          ))}
        </ul>
        <div className="ds-globalnav__actions">{actions}</div>
      </nav>
    </header>
  );
}

/* ---------- NavBar de app ---------- */
export interface NavBarProps {
  title?: ReactNode;
  /** Título grande debajo de la barra (estilo iOS). */
  largeTitle?: ReactNode;
  leading?: ReactNode;
  trailing?: ReactNode;
}

export function NavBar({ title, largeTitle, leading, trailing }: NavBarProps) {
  return (
    <div>
      <div className={cx('ds-navbar', !title && 'ds-navbar--bare')}>
        <div className="ds-navbar__leading">{leading}</div>
        <div className="ds-navbar__title">{title}</div>
        <div className="ds-navbar__trailing">{trailing}</div>
      </div>
      {largeTitle && (
        <div className="ds-navbar-large">
          <h1 className="ds-navbar-large__title">{largeTitle}</h1>
        </div>
      )}
    </div>
  );
}

/* ---------- Teclado para listas de pestañas ---------- */
function useRovingKeys(count: number, index: number, select: (i: number) => void) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const onKeyDown = (e: KeyboardEvent) => {
    const map: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, Home: -index, End: count - 1 - index };
    const delta = map[e.key];
    if (delta === undefined) return;
    e.preventDefault();
    const next = (index + delta + count) % count;
    select(next);
    refs.current[next]?.focus();
  };
  return { refs, onKeyDown };
}

/* ---------- TabBar (flotante, vidrio) ---------- */
export interface TabBarProps<T extends string> {
  items: Array<{ value: T; label: string; icon: ReactNode }>;
  value: T;
  onChange: (value: T) => void;
}

export function TabBar<T extends string>({ items, value, onChange }: TabBarProps<T>) {
  const index = items.findIndex((i) => i.value === value);
  const { refs, onKeyDown } = useRovingKeys(items.length, index, (i) => onChange(items[i]!.value));
  return (
    <div className="ds-tabbar" role="tablist" aria-label="Secciones" onKeyDown={onKeyDown}>
      {items.map((item, i) => (
        <button
          key={item.value}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="button"
          role="tab"
          aria-selected={item.value === value}
          tabIndex={item.value === value ? 0 : -1}
          className="ds-tabbar__item"
          onClick={() => onChange(item.value)}
        >
          {item.icon}
          {item.label}
        </button>
      ))}
    </div>
  );
}

/* ---------- Tabs (subrayado) ---------- */
export interface TabsProps<T extends string> {
  items: Array<{ value: T; label: string; content: ReactNode }>;
  value: T;
  onChange: (value: T) => void;
  'aria-label': string;
}

export function Tabs<T extends string>({ items, value, onChange, 'aria-label': ariaLabel }: TabsProps<T>) {
  const base = useId();
  const index = items.findIndex((i) => i.value === value);
  const { refs, onKeyDown } = useRovingKeys(items.length, index, (i) => onChange(items[i]!.value));
  const active = items[index];
  return (
    <div className="ds-tabs">
      <div className="ds-tabs__list" role="tablist" aria-label={ariaLabel} onKeyDown={onKeyDown}>
        {items.map((item, i) => (
          <button
            key={item.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            id={`${base}-tab-${item.value}`}
            type="button"
            role="tab"
            aria-selected={item.value === value}
            aria-controls={`${base}-panel`}
            tabIndex={item.value === value ? 0 : -1}
            className="ds-tabs__tab"
            onClick={() => onChange(item.value)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {active && (
        <div id={`${base}-panel`} role="tabpanel" aria-labelledby={`${base}-tab-${active.value}`}>
          {active.content}
        </div>
      )}
    </div>
  );
}

/* ---------- Sidebar ---------- */
export interface SidebarItem {
  id: string;
  label: string;
  icon?: ReactNode;
  count?: number;
  href?: string;
}

export interface SidebarProps {
  groups: Array<{ heading?: string; items: SidebarItem[] }>;
  current?: string;
  onSelect?: (id: string) => void;
  material?: boolean;
  className?: string;
  'aria-label'?: string;
}

export function Sidebar({ groups, current, onSelect, material, className, 'aria-label': ariaLabel = 'Barra lateral' }: SidebarProps) {
  return (
    <nav className={cx('ds-sidebar', material && 'ds-sidebar--material', className)} aria-label={ariaLabel}>
      {groups.map((g, gi) => (
        <div key={g.heading ?? gi} className="ds-sidebar__group">
          {g.heading && <div className="ds-sidebar__heading">{g.heading}</div>}
          {g.items.map((item) => {
            const content = (
              <>
                {item.icon}
                <span>{item.label}</span>
                {item.count !== undefined && <span className="ds-sidebar__count">{item.count}</span>}
              </>
            );
            const isCurrent = item.id === current;
            return item.href ? (
              <a
                key={item.id}
                href={item.href}
                className="ds-sidebar__item"
                aria-current={isCurrent ? 'true' : undefined}
                onClick={() => onSelect?.(item.id)}
              >
                {content}
              </a>
            ) : (
              <button
                key={item.id}
                type="button"
                className="ds-sidebar__item"
                aria-current={isCurrent ? 'true' : undefined}
                onClick={() => onSelect?.(item.id)}
              >
                {content}
              </button>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

/* ---------- PageControl ---------- */
export function PageControl({ count, index, onChange }: { count: number; index: number; onChange: (i: number) => void }) {
  return (
    <div className="ds-pagecontrol" role="group" aria-label="Páginas">
      {Array.from({ length: count }, (_, i) => (
        <button
          key={i}
          type="button"
          className="ds-pagecontrol__dot"
          aria-label={`Página ${i + 1}`}
          aria-current={i === index ? 'true' : undefined}
          onClick={() => onChange(i)}
        />
      ))}
    </div>
  );
}

/* ---------- Breadcrumb ---------- */
export function Breadcrumb({ items }: { items: Array<{ label: string; href?: string }> }) {
  return (
    <nav aria-label="Ruta">
      <ol className="ds-breadcrumb">
        {items.map((item, i) => (
          <li key={item.label}>
            {i === items.length - 1 || !item.href ? (
              <span aria-current={i === items.length - 1 ? 'page' : undefined}>{item.label}</span>
            ) : (
              <a href={item.href}>{item.label}</a>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
