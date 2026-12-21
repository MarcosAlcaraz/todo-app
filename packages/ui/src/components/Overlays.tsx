import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { MouseEvent, ReactElement, ReactNode } from 'react';
import { AlertTriangle, Check, Info, X } from 'lucide-react';
import { cx } from './utils';

/* ---------- Diálogo base sobre <dialog> nativo (foco atrapado, Esc, top layer) ---------- */
function useDialog(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);
  const onCancel = (e: React.SyntheticEvent) => {
    e.preventDefault();
    onClose();
  };
  const onBackdrop = (e: MouseEvent<HTMLDialogElement>) => {
    if (e.target === e.currentTarget) onClose();
  };
  return { ref, onCancel, onBackdrop };
}

/* ---------- Alert ---------- */
export interface AlertAction {
  label: string;
  onPress?: () => void;
  role?: 'default' | 'cancel' | 'destructive';
  /** Acción preferida: en negrita. */
  primary?: boolean;
}

export interface AlertProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  message?: ReactNode;
  /** Máximo tres acciones; con tres se apilan en vertical. */
  actions: AlertAction[];
}

export function Alert({ open, onClose, title, message, actions }: AlertProps) {
  const { ref, onCancel } = useDialog(open, onClose);
  const titleId = useId();
  const stacked = actions.length > 2;
  return (
    <dialog ref={ref} className="ds-dialog ds-alert" role="alertdialog" aria-labelledby={titleId} onCancel={onCancel}>
      <div className="ds-alert__body">
        <h2 id={titleId} className="ds-alert__title">
          {title}
        </h2>
        {message && <p className="ds-alert__message">{message}</p>}
      </div>
      <div className={cx('ds-alert__actions', stacked && 'ds-alert__actions--stacked')}>
        {actions.map((a) => (
          <button
            key={a.label}
            type="button"
            className={cx(
              'ds-alert__action',
              a.primary && 'ds-alert__action--primary',
              a.role === 'destructive' && 'ds-alert__action--destructive',
            )}
            autoFocus={a.primary}
            onClick={() => {
              a.onPress?.();
              onClose();
            }}
          >
            {a.label}
          </button>
        ))}
      </div>
    </dialog>
  );
}

/* ---------- Sheet ---------- */
export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  /** Acción a la izquierda del encabezado (p. ej. "Cancelar"). */
  leading?: ReactNode;
  /** Acción a la derecha del encabezado (p. ej. "Listo"). */
  trailing?: ReactNode;
  children: ReactNode;
}

export function Sheet({ open, onClose, title, leading, trailing, children }: SheetProps) {
  const { ref, onCancel, onBackdrop } = useDialog(open, onClose);
  const titleId = useId();
  return (
    <dialog
      ref={ref}
      className="ds-dialog ds-sheet"
      aria-labelledby={title ? titleId : undefined}
      onCancel={onCancel}
      onClick={onBackdrop}
    >
      <div className="ds-sheet__grabber" aria-hidden="true" />
      <div className="ds-sheet__header">
        <div>{leading}</div>
        {title ? (
          <h2 id={titleId} className="ds-sheet__title">
            {title}
          </h2>
        ) : (
          <span />
        )}
        <div>{trailing}</div>
      </div>
      <div className="ds-sheet__body">{children}</div>
    </dialog>
  );
}

/* ---------- Posicionamiento de popovers nativos junto a su ancla ---------- */
function usePopoverPosition(popoverId: string, placement: 'start' | 'end' | 'center') {
  const anchorRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const pop = document.getElementById(popoverId);
    if (!pop) return;
    const place = (e: Event) => {
      if ((e as ToggleEvent).newState !== 'open' || !anchorRef.current) return;
      const a = anchorRef.current.getBoundingClientRect();
      const w = pop.offsetWidth;
      const h = pop.offsetHeight;
      let left = placement === 'end' ? a.right - w : placement === 'center' ? a.left + a.width / 2 - w / 2 : a.left;
      left = Math.max(8, Math.min(left, window.innerWidth - w - 8));
      let top = a.bottom + 6;
      if (top + h > window.innerHeight - 8) top = Math.max(8, a.top - h - 6);
      pop.style.position = 'fixed';
      pop.style.inset = 'auto';
      pop.style.left = `${left}px`;
      pop.style.top = `${top}px`;
      pop.style.transformOrigin = top < a.top ? 'bottom left' : 'top left';
    };
    pop.addEventListener('beforetoggle', place);
    pop.addEventListener('toggle', place);
    return () => {
      pop.removeEventListener('beforetoggle', place);
      pop.removeEventListener('toggle', place);
    };
  }, [popoverId, placement]);
  return anchorRef;
}

/* ---------- Menu ---------- */
export interface MenuProps {
  /** Botón que abre el menú: recibe los props de disparo. */
  trigger: (props: { ref: React.Ref<HTMLButtonElement>; popoverTarget: string; 'aria-haspopup': 'menu' }) => ReactElement;
  children: ReactNode;
  placement?: 'start' | 'end';
}

export function Menu({ trigger, children, placement = 'start' }: MenuProps) {
  const id = useId().replace(/:/g, '');
  const anchorRef = usePopoverPosition(id, placement);
  const close = () => document.getElementById(id)?.hidePopover();
  return (
    <>
      {trigger({ ref: anchorRef, popoverTarget: id, 'aria-haspopup': 'menu' })}
      <div id={id} popover="auto" role="menu" className="ds-menu" onClick={(e) => (e.target as HTMLElement).closest('[role=menuitem]') && close()}>
        {children}
      </div>
    </>
  );
}

export interface MenuItemProps {
  children: ReactNode;
  icon?: ReactNode;
  shortcut?: string;
  destructive?: boolean;
  onSelect?: () => void;
}

export function MenuItem({ children, icon, shortcut, destructive, onSelect }: MenuItemProps) {
  return (
    <button type="button" role="menuitem" className={cx('ds-menu__item', destructive && 'ds-menu__item--destructive')} onClick={onSelect}>
      {icon}
      <span className="ds-menu__label">{children}</span>
      {shortcut && <span className="ds-menu__shortcut">{shortcut}</span>}
    </button>
  );
}

export function MenuSeparator() {
  return <hr className="ds-menu__separator" />;
}

export function MenuHeading({ children }: { children: ReactNode }) {
  return <div className="ds-menu__heading">{children}</div>;
}

/* ---------- Popover ---------- */
export interface PopoverProps {
  trigger: (props: { ref: React.Ref<HTMLButtonElement>; popoverTarget: string }) => ReactElement;
  children: ReactNode;
  placement?: 'start' | 'end' | 'center';
  className?: string;
}

export function Popover({ trigger, children, placement = 'center', className }: PopoverProps) {
  const id = useId().replace(/:/g, '');
  const anchorRef = usePopoverPosition(id, placement);
  return (
    <>
      {trigger({ ref: anchorRef, popoverTarget: id })}
      <div id={id} popover="auto" className={cx('ds-popover', className)}>
        {children}
      </div>
    </>
  );
}

/* ---------- Tooltip ---------- */
export interface TooltipProps {
  content: ReactNode;
  children: ReactNode;
  placement?: 'top' | 'bottom';
}

export function Tooltip({ content, children, placement = 'top' }: TooltipProps) {
  const id = useId();
  return (
    <span className="ds-tooltip-anchor" aria-describedby={id}>
      {children}
      <span id={id} role="tooltip" className={cx('ds-tooltip', placement === 'bottom' && 'ds-tooltip--bottom')}>
        {content}
      </span>
    </span>
  );
}

/* ---------- Toast ---------- */
export type ToastTone = 'info' | 'success' | 'warning' | 'danger';
interface ToastItem {
  id: number;
  message: ReactNode;
  tone: ToastTone;
  leaving?: boolean;
}

interface ToastApi {
  show: (message: ReactNode, options?: { tone?: ToastTone; duration?: number }) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

const TOAST_ICON: Record<ToastTone, ReactNode> = {
  info: <Info aria-hidden="true" strokeWidth={2.5} />,
  success: <Check aria-hidden="true" strokeWidth={3} />,
  warning: <AlertTriangle aria-hidden="true" strokeWidth={2.5} />,
  danger: <X aria-hidden="true" strokeWidth={3} />,
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);

  const dismiss = useCallback((id: number) => {
    setItems((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    window.setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), 260);
  }, []);

  const show = useCallback<ToastApi['show']>(
    (message, { tone = 'info', duration = 4500 } = {}) => {
      seq.current += 1;
      const id = seq.current;
      setItems((list) => [...list.slice(-2), { id, message, tone }]);
      window.setTimeout(() => dismiss(id), duration);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{ show }}>
      {children}
      <div className="ds-toast-region" role="region" aria-label="Notificaciones" aria-live="polite">
        {items.map((t) => (
          <div
            key={t.id}
            className={cx('ds-toast', t.tone !== 'info' && `ds-toast--${t.tone}`)}
            data-leaving={t.leaving || undefined}
            onClick={() => dismiss(t.id)}
          >
            <span className="ds-toast__icon">{TOAST_ICON[t.tone]}</span>
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast debe usarse dentro de <ToastProvider>');
  return ctx;
}
