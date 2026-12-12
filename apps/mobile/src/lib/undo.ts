/** How long an action can be undone. */
export const UNDO_MS = 5000;

export interface UndoOffer {
  id: number;
  message: string;
  /** Task hidden while a delete waits (lists filter it out). */
  hiddenTaskId?: string;
}

/** How the previous offer ended, passed to listeners along with the new state. */
export interface UndoClosed {
  how: 'commit' | 'undo';
  hiddenTaskId?: string;
}

export type UndoListener = (offer: UndoOffer | null, closed?: UndoClosed) => void;

interface Entry extends UndoOffer {
  undo: () => void;
  commit?: () => void;
  timer: ReturnType<typeof setTimeout>;
}

/**
 * One undo offer at a time, shared by every screen: the task screen offers a delete and goes back,
 * and the list screen shows the bar. A new offer commits the previous one.
 */
export function createUndoQueue(ms = UNDO_MS) {
  let current: Entry | null = null;
  let counter = 0;
  const listeners = new Set<UndoListener>();
  const emit = (closed?: UndoClosed) => {
    const view = current
      ? { id: current.id, message: current.message, hiddenTaskId: current.hiddenTaskId }
      : null;
    for (const listener of listeners) listener(view, closed);
  };

  function close(run: 'commit' | 'undo') {
    const entry = current;
    if (!entry) return;
    clearTimeout(entry.timer);
    current = null;
    emit({ how: run, hiddenTaskId: entry.hiddenTaskId });
    if (run === 'undo') entry.undo();
    else entry.commit?.();
  }

  return {
    offer(
      message: string,
      undo: () => void,
      options: { commit?: () => void; hiddenTaskId?: string } = {},
    ) {
      close('commit');
      const id = ++counter;
      current = {
        id,
        message,
        undo,
        ...options,
        timer: setTimeout(() => {
          if (current?.id === id) close('commit');
        }, ms),
      };
      emit();
    },
    undo: () => close('undo'),
    dismiss: () => close('commit'),
    /** Runs a pending commit now (logout, server change). */
    flush: () => close('commit'),
    current: (): UndoOffer | null =>
      current
        ? { id: current.id, message: current.message, hiddenTaskId: current.hiddenTaskId }
        : null,
    subscribe(listener: UndoListener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export type UndoQueue = ReturnType<typeof createUndoQueue>;

/** The app-wide queue. */
export const undoQueue = createUndoQueue();
