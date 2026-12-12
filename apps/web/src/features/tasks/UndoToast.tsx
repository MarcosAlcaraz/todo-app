import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

/** How long an action can be undone. */
export const UNDO_MS = 5000;

interface Pending {
  id: number;
  message: string;
  undo: () => void;
  /** Runs when the notice closes without undo (or a newer one replaces it, or on unmount). */
  commit?: () => void;
}

/**
 * One undo notice at a time. `offer(message, undo, commit?)` shows it; a new offer commits the
 * previous one first, and leaving the screen commits whatever is pending.
 */
export function useUndo() {
  const [pending, setPending] = useState<Pending | null>(null);
  const ref = useRef<Pending | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const counter = useRef(0);

  const close = useCallback((run: 'commit' | 'undo') => {
    const current = ref.current;
    clearTimeout(timer.current);
    ref.current = null;
    setPending(null);
    if (!current) return;
    if (run === 'undo') current.undo();
    else current.commit?.();
  }, []);

  const offer = useCallback(
    (message: string, undo: () => void, commit?: () => void) => {
      close('commit');
      const next = { id: ++counter.current, message, undo, commit };
      ref.current = next;
      setPending(next);
      timer.current = setTimeout(() => close('commit'), UNDO_MS);
    },
    [close],
  );

  // Leaving the screen or closing the page commits what is pending.
  useEffect(() => {
    const onHide = () => close('commit');
    window.addEventListener('pagehide', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      close('commit');
    };
  }, [close]);

  const toast = pending ? (
    <UndoToast
      key={pending.id}
      message={pending.message}
      onUndo={() => close('undo')}
      onClose={() => close('commit')}
    />
  ) : null;
  return { offer, toast };
}

function UndoToast({
  message,
  onUndo,
  onClose,
}: {
  message: string;
  onUndo: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="undo-toast" role="status">
      <span>{message}</span>
      <button type="button" onClick={onUndo}>
        {t('undo.action')}
      </button>
      <button type="button" className="undo-close" aria-label={t('undo.close')} onClick={onClose}>
        ×
      </button>
    </div>
  );
}
