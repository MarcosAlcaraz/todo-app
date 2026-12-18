import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { cx } from './utils';

/* ---------- Section ---------- */
export interface SectionProps {
  children: ReactNode;
  /** `default` blanco, `alt` gris claro (#f5f5f7), `inverse` negro. */
  tone?: 'default' | 'alt' | 'inverse';
  eyebrow?: ReactNode;
  title?: ReactNode;
  intro?: ReactNode;
  center?: boolean;
  wide?: boolean;
  id?: string;
  className?: string;
}

export function Section({ children, tone = 'default', eyebrow, title, intro, center, wide, id, className }: SectionProps) {
  const hasHeader = eyebrow || title || intro;
  return (
    <section
      id={id}
      className={cx('ds-section', tone !== 'default' && `ds-section--${tone}`, className)}
      data-theme={tone === 'inverse' ? 'dark' : undefined}
    >
      <div className={cx('ds-container', wide && 'ds-container--wide')}>
        {hasHeader && (
          <header className={cx('ds-section__header', center && 'ds-section__header--center')}>
            {eyebrow && <p className="ds-text-eyebrow ds-text-secondary">{eyebrow}</p>}
            {title && <h2 className="ds-text-display-2">{title}</h2>}
            {intro && <p className="ds-text-intro ds-text-secondary">{intro}</p>}
          </header>
        )}
        {children}
      </div>
    </section>
  );
}

/* ---------- Hero ---------- */
export interface HeroProps {
  eyebrow?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
}

export function Hero({ eyebrow, title, subtitle, actions, children }: HeroProps) {
  return (
    <div className="ds-hero ds-container">
      {eyebrow && <p className="ds-hero__eyebrow">{eyebrow}</p>}
      <h1 className="ds-hero__title">{title}</h1>
      {subtitle && <p className="ds-hero__subtitle">{subtitle}</p>}
      {actions && <div className="ds-hero__actions">{actions}</div>}
      {children}
    </div>
  );
}

/* ---------- Tiles ---------- */
export function Tiles({ children }: { children: ReactNode }) {
  return <div className="ds-tiles">{children}</div>;
}

export interface TileProps {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  art?: ReactNode;
  dark?: boolean;
  background?: string;
}

export function Tile({ title, subtitle, actions, art, dark, background }: TileProps) {
  return (
    <article
      className={cx('ds-tile', dark && 'ds-tile--dark')}
      data-theme={dark ? 'dark' : undefined}
      style={background ? ({ '--_tile-bg': background } as CSSProperties) : undefined}
    >
      <h3 className="ds-tile__title">{title}</h3>
      {subtitle && <p className="ds-tile__subtitle">{subtitle}</p>}
      {actions && <div className="ds-tile__actions">{actions}</div>}
      {art && <div className="ds-tile__art">{art}</div>}
    </article>
  );
}

/* ---------- Stat ---------- */
export function Stat({ value, label }: { value: ReactNode; label: ReactNode }) {
  return (
    <div className="ds-stat">
      <span className="ds-stat__value">{value}</span>
      <span className="ds-stat__label">{label}</span>
    </div>
  );
}

/* ---------- Footer ---------- */
export interface FooterProps {
  columns: Array<{ heading: string; links: Array<{ label: string; href: string }> }>;
  legal?: ReactNode;
  note?: ReactNode;
}

export function Footer({ columns, legal, note }: FooterProps) {
  return (
    <footer className="ds-footer">
      <div className="ds-container">
        {note && <p style={{ paddingBottom: 'var(--ds-space-4)' }}>{note}</p>}
        <div className="ds-footer__columns">
          {columns.map((c) => (
            <div key={c.heading}>
              <h4 className="ds-footer__heading">{c.heading}</h4>
              <ul className="ds-footer__list">
                {c.links.map((l) => (
                  <li key={l.label}>
                    <a href={l.href}>{l.label}</a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        {legal && <div className="ds-footer__legal">{legal}</div>}
      </div>
    </footer>
  );
}

/* ---------- Reveal (aparece al entrar en pantalla) ---------- */
export function Reveal({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true);
          io.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className="ds-reveal" data-visible={visible || undefined} style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </div>
  );
}
