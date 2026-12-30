import { dropTarget, type DropRow, type DropTarget } from '@todo/shared';
import {
  Animated,
  PanResponder,
  Vibration,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type SectionListInstance,
  type ViewInstance,
} from 'react-native';
import { edgeScroll, rowAt, type RowBox } from '../lib/task-rows';

const SCROLL_STEP_MS = 16;

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface DragState {
  /** The lifted row and where it was, relative to the frame. */
  id: string;
  box: Box;
  target: DropTarget | null;
}

export interface DragConfig {
  rows: DropRow[];
  enabled: boolean;
  onDrop: (id: string, target: DropTarget) => void;
}

/**
 * The drag, outside React. A long press on a row lifts it; the frame around the list then captures
 * the first move, and from there Android sends the touch only to the frame, so the list cannot
 * take it to scroll. Rows are measured on every move: they may have any height, and the list may
 * be scrolling by itself.
 */
export class RowDragController {
  readonly offset = new Animated.ValueXY();
  private config: DragConfig = { rows: [], enabled: false, onDrop: () => undefined };
  private state: DragState | null = null;
  private frame: ViewInstance | null = null;
  private list: SectionListInstance | null = null;
  private readonly nodes = new Map<string, ViewInstance>();
  /** The frame has the touch; before that, releasing the row cancels. */
  private captured = false;
  private dx = 0;
  private dy = 0;
  private scrollY = 0;
  private contentHeight = 0;
  private frameHeight = 0;
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(private readonly emit: (state: DragState | null) => void) {}

  configure(config: DragConfig) {
    this.config = config;
  }

  readonly setFrame = (node: ViewInstance | null) => {
    this.frame = node;
  };
  readonly setList = (node: SectionListInstance | null) => {
    this.list = node;
  };
  readonly setRow = (id: string, node: ViewInstance | null) => {
    if (node) this.nodes.set(id, node);
    else this.nodes.delete(id);
  };
  readonly onFrameLayout = (e: LayoutChangeEvent) => {
    this.frameHeight = e.nativeEvent.layout.height;
  };
  readonly onContentSizeChange = (_width: number, height: number) => {
    this.contentHeight = height;
  };
  readonly onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    // While dragging, this class moves the list and its own count is ahead of these events.
    if (!this.state) this.scrollY = e.nativeEvent.contentOffset.y;
  };

  readonly isActive = () => this.state !== null;

  /** Long press on a row. */
  readonly lift = (id: string) => {
    const row = this.nodes.get(id);
    if (!row || !this.frame || !this.config.enabled || this.state) return;
    const frame = this.frame.getBoundingClientRect();
    const { top, left, width, height } = row.getBoundingClientRect();
    this.captured = false;
    this.dx = 0;
    this.dy = 0;
    this.offset.setValue({ x: 0, y: 0 });
    Vibration.vibrate(15);
    this.update({
      id,
      box: { top: top - frame.top, left: left - frame.left, width, height },
      target: null,
    });
  };

  /** The finger left the row: if it never moved, the row goes back. */
  readonly letGo = () => {
    if (!this.captured) this.stop();
  };

  readonly stop = () => {
    clearInterval(this.timer);
    this.timer = undefined;
    this.captured = false;
    if (this.state) this.update(null);
  };

  readonly responder = PanResponder.create({
    onMoveShouldSetPanResponderCapture: () => {
      if (!this.state) return false;
      this.captured = true;
      return true;
    },
    onPanResponderGrant: () => {
      this.timer ??= setInterval(this.scrollStep, SCROLL_STEP_MS);
    },
    onPanResponderMove: (_, g) => {
      if (!this.state) return;
      this.dx = g.dx;
      this.dy = g.dy;
      this.offset.setValue({ x: g.dx, y: g.dy });
      this.retarget();
    },
    onPanResponderTerminationRequest: () => false,
    onPanResponderRelease: () => {
      const { state } = this;
      this.stop();
      if (state?.target) this.config.onDrop(state.id, state.target);
    },
    onPanResponderTerminate: () => this.stop(),
  });

  private update(state: DragState | null) {
    this.state = state;
    this.emit(state);
  }

  /** Middle of the lifted row, relative to the frame. */
  private middle(state: DragState) {
    return state.box.top + state.box.height / 2 + this.dy;
  }

  private retarget() {
    const { state, frame, config } = this;
    if (!state || !frame) return;
    const frameTop = frame.getBoundingClientRect().top;
    const boxes: RowBox[] = [];
    for (const [id, node] of this.nodes) {
      const { top, bottom } = node.getBoundingClientRect();
      boxes.push({ id, top: top - frameTop, bottom: bottom - frameTop });
    }
    const over = rowAt(boxes, this.middle(state));
    const target = over && config.enabled ? dropTarget(config.rows, state.id, over, this.dx) : null;
    if (JSON.stringify(target) === JSON.stringify(state.target)) return;
    const ownLevel = config.rows.find((r) => r.id === state.id)?.parentId ? 'subtask' : 'task';
    if ((target?.level ?? ownLevel) !== (state.target?.level ?? ownLevel)) Vibration.vibrate(8);
    this.update({ ...state, target });
  }

  private readonly scrollStep = () => {
    if (!this.state) return;
    const speed = edgeScroll(this.middle(this.state), 0, this.frameHeight, this.dy);
    if (speed === 0) return;
    const last = Math.max(0, this.contentHeight - this.frameHeight);
    const next = Math.max(0, Math.min(last, this.scrollY + speed));
    if (next === this.scrollY) return;
    this.scrollY = next;
    this.list?.getScrollResponder()?.scrollTo({ y: next, animated: false });
    this.retarget();
  };
}
