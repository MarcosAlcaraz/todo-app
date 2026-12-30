import type { DropRow } from '@todo/shared';
import type { SectionListInstance, ViewInstance } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RowDragController, type DragState } from './row-drag-controller';

vi.mock('react-native', () => ({
  Animated: {
    ValueXY: class {
      setValue = vi.fn();
    },
  },
  PanResponder: { create: (config: unknown) => config },
  Vibration: { vibrate: vi.fn() },
}));

interface Touch {
  onMoveShouldSetPanResponderCapture: () => boolean;
  onPanResponderGrant: () => void;
  onPanResponderMove: (event: unknown, gesture: { dx: number; dy: number }) => void;
  onPanResponderRelease: () => void;
  onPanResponderTerminate: () => void;
}

const FRAME_TOP = 100;
const ROW = 50;
const GAP = 8;

/** A list of 50-point rows, 8 apart, in a frame that starts 100 points down the screen. */
function setup(rows: DropRow[], height = 1000) {
  let scroll = 0;
  let state: DragState | null = null;
  const onDrop = vi.fn();
  const drag = new RowDragController((next) => (state = next));
  const node = (top: () => number, size: number) =>
    ({
      getBoundingClientRect: () => ({
        top: top(),
        bottom: top() + size,
        left: 16,
        width: 300,
        height: size,
      }),
    }) as unknown as ViewInstance;
  drag.configure({ rows, enabled: true, onDrop });
  drag.setFrame(node(() => FRAME_TOP, height));
  drag.onFrameLayout({ nativeEvent: { layout: { height } } } as never);
  drag.onContentSizeChange(300, rows.length * (ROW + GAP));
  drag.setList({
    getScrollResponder: () => ({ scrollTo: ({ y }: { y: number }) => (scroll = y) }),
  } as unknown as SectionListInstance);
  rows.forEach((row, i) =>
    drag.setRow(
      row.id,
      node(() => FRAME_TOP + i * (ROW + GAP) - scroll, ROW),
    ),
  );
  const touch = drag.responder as unknown as Touch;
  return {
    drag,
    touch,
    onDrop,
    state: () => state,
    scroll: () => scroll,
    /** Holds the row and moves the finger, as the responder system would. */
    pull(id: string, dx: number, dy: number) {
      drag.lift(id);
      if (touch.onMoveShouldSetPanResponderCapture()) touch.onPanResponderGrant();
      // The row loses the touch once the frame takes it.
      drag.letGo();
      touch.onPanResponderMove(null, { dx, dy });
    },
  };
}

const rows: DropRow[] = [
  { id: 'A', parentId: null },
  { id: 'a1', parentId: 'A' },
  { id: 'B', parentId: null },
  { id: 'C', parentId: null },
];

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('two-level drag in the app', () => {
  it('without a long press the frame never takes the touch', () => {
    const { touch } = setup(rows);
    expect(touch.onMoveShouldSetPanResponderCapture()).toBe(false);
  });

  it('straight up moves the task; to the right it becomes a subtask', () => {
    const { pull, touch, state, onDrop } = setup(rows);
    pull('C', 0, -(ROW + GAP));
    expect(state()?.target).toMatchObject({ level: 'task', beforeId: 'B' });
    touch.onPanResponderMove(null, { dx: 40, dy: -(ROW + GAP) });
    expect(state()?.target).toMatchObject({ level: 'subtask', parentId: 'A', beforeId: null });
    touch.onPanResponderRelease();
    expect(onDrop).toHaveBeenCalledExactlyOnceWith(
      'C',
      expect.objectContaining({ level: 'subtask', parentId: 'A' }),
    );
    expect(state()).toBeNull();
  });

  it('a subtask pulled to the left becomes a task', () => {
    const { pull, touch, onDrop } = setup(rows);
    pull('a1', -40, 0);
    touch.onPanResponderRelease();
    expect(onDrop).toHaveBeenCalledWith(
      'a1',
      expect.objectContaining({ level: 'task', beforeId: 'B' }),
    );
  });

  it('held and released, dropped in place or interrupted: nothing changes', () => {
    const { drag, pull, touch, state, onDrop } = setup(rows);
    drag.lift('B');
    expect(state()?.id).toBe('B');
    drag.letGo();
    expect(state()).toBeNull();

    pull('B', 0, 3);
    touch.onPanResponderRelease();
    pull('B', 0, 200);
    touch.onPanResponderTerminate();
    expect(state()).toBeNull();
    expect(onDrop).not.toHaveBeenCalled();
  });

  it('near the edge the list scrolls to its end, the target follows, and it stops on release', () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ id: `t${i}`, parentId: null }));
    const { pull, touch, scroll, state, onDrop } = setup(many, 400);
    pull('t0', 0, 380);
    const first = state()?.target?.beforeId;
    vi.advanceTimersByTime(5000);
    const end = 20 * (ROW + GAP) - 400;
    expect(scroll()).toBe(end);
    expect(state()?.target?.beforeId).not.toBe(first);
    expect(state()?.target).toMatchObject({ level: 'task', beforeId: null });
    touch.onPanResponderRelease();
    expect(onDrop).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });
});
