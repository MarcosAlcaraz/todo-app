import { Button, cx } from '@ds/ui';
import { TASK_TITLE_MAX } from '@todo/shared';
import { X } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { GrowingField } from './GrowingField';
import { TaskDetail, type TaskDetailProps } from './TaskDetail';
import './TaskModal.css';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Exit animations only run when the browser can play them and the user did not ask for less motion. */
const animationsOn = () =>
  typeof window.matchMedia === 'function' &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Task detail in a modal over a blurred, dimmed page (change task-detail-modal): centred on wide
 * screens, a sheet from the bottom at ≤ 600 px. Escape, the ✕ button, «Done» or a click on the backdrop
 * close it; Tab stays inside, the rest of the page is inert, and focus goes back to the opener.
 * The title in the header is the field that edits it.
 *
 * Built on tokens instead of @ds/ui `Sheet` (no blurred backdrop, no `aria-modal`, 700 px breakpoint and
 * native `<dialog>`, which jsdom lacks): candidate «Modal» component for the design system.
 */
export function TaskModal(props: TaskDetailProps) {
  const { task, onClose } = props;
  const { t } = useTranslation();
  const formId = useId();
  const [title, setTitle] = useState(task.title);
  const panelRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const [closing, setClosing] = useState(false);

  // Remember the opener, make the page behind inert and lock its scroll while open.
  useLayoutEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const host = hostRef.current;
    const others = [...document.body.children].filter(
      (el): el is HTMLElement => el instanceof HTMLElement && el !== host && !el.inert,
    );
    for (const el of others) el.inert = true;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const first = panelRef.current?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? panelRef.current)?.focus();
    return () => {
      for (const el of others) el.inert = false;
      document.body.style.overflow = overflow;
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  const requestClose = useCallback(() => {
    if (animationsOn()) setClosing(true);
    else onClose();
  }, [onClose]);

  // Safety net: close even if `animationend` never arrives (e.g. a background tab).
  useEffect(() => {
    if (!closing) return;
    const timer = setTimeout(onClose, 600);
    return () => clearTimeout(timer);
  }, [closing, onClose]);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      requestClose();
      return;
    }
    if (e.key !== 'Tab' || !panelRef.current) return;
    const items = [...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    const active = document.activeElement;
    if (e.shiftKey && (active === first || active === panelRef.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  }

  const onBackdrop = (e: MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) requestClose();
  };

  return createPortal(
    <div
      ref={hostRef}
      className={cx('task-modal', closing && 'task-modal--closing')}
      onClick={onBackdrop}
      onAnimationEnd={(e) => {
        if (closing && e.target === panelRef.current) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={task.title}
        tabIndex={-1}
        className="task-modal__panel"
        onKeyDown={onKeyDown}
      >
        <div className="task-modal__grabber" aria-hidden="true" />
        <header className="task-modal__header">
          <GrowingField
            form={formId}
            className="task-modal__title"
            aria-label={t('tasks.title')}
            required
            value={title}
            maxLength={TASK_TITLE_MAX}
            onChange={setTitle}
          />
          <Button
            variant="gray"
            size="lg"
            iconOnly
            aria-label={t('tasks.close')}
            icon={<X strokeWidth={2.25} />}
            onClick={requestClose}
          />
        </header>
        <div className="task-modal__body">
          <TaskDetail {...props} title={title} formId={formId} onClose={requestClose} />
        </div>
      </div>
    </div>,
    document.body,
  );
}
