import { useEffect, useId, useRef, type ReactNode } from 'react';

/** Minimal modal dialog: labelled, focused on open, closed with Escape. Unmounted when closed. */
export function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      tabIndex={-1}
      className="dialog dialog-floating"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
    >
      <h3 id={titleId}>{title}</h3>
      {children}
    </div>
  );
}
