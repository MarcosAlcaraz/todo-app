import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
  type Active,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type KeyboardCoordinateGetter,
  type Over,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { LEVEL_STEP, type ListDto } from '@todo/shared';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEventHandler,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';

/** Droppable ids of the sidebar lists; task rows use the bare task id. */
const LIST_PREFIX = 'list:';
const listIdOf = (id: unknown) =>
  typeof id === 'string' && id.startsWith(LIST_PREFIX) ? id.slice(LIST_PREFIX.length) : null;

/** What the open task panel answers to a drag (change drag-to-list). */
export interface TaskDragHandlers {
  /** Dropped inside the list (over a task or a subtask): reorder or change level. */
  onReorder: (event: DragEndEvent) => void | Promise<void>;
  /** Dropped on a sidebar list: move the task there; resolves to whether it worked. */
  onMoveToList: (taskId: string, listId: string) => Promise<boolean>;
  titleOf: (taskId: unknown) => string;
  /** What dropping now would do, for screen readers. */
  describeDrop: (active: Active, over: Over) => string;
}

/** How far sideways the dragged row is from where it started. */
export const offsetX = (active: Active) => {
  const { initial, translated } = active.rect.current;
  return initial && translated ? translated.left - initial.left : 0;
};

/** Up and down go to the next row; left and right change the level (task or subtask). */
const keyboardCoordinates: KeyboardCoordinateGetter = (event, args) => {
  const { x, y } = args.currentCoordinates;
  if (event.code === 'ArrowRight' || event.code === 'ArrowLeft') {
    event.preventDefault();
    return { x: x + (event.code === 'ArrowRight' ? 1 : -1) * (LEVEL_STEP + 8), y };
  }
  return sortableKeyboardCoordinates(event, args);
};

interface TaskDndValue {
  register: (handlers: TaskDragHandlers) => () => void;
  /** True while a pointer drag is in progress (sidebar lists light up as targets). */
  dragging: boolean;
  /** Keyboard drags only reorder: the sidebar lists are not targets for them. */
  keyboard: boolean;
}

const TaskDndContext = createContext<TaskDndValue | null>(null);

/**
 * Sidebar lists first, by the pointer: over one of them the task goes to that list; anywhere else
 * it reorders among the tasks as before.
 */
const collision: CollisionDetection = (args) => {
  const lists = args.droppableContainers.filter((c) => listIdOf(c.id) !== null);
  // A parent's <li> also holds its sub-lists: the smallest box under the pointer wins.
  const area = (id: string | number) => {
    const rect = args.droppableRects.get(id);
    return rect ? rect.width * rect.height : Infinity;
  };
  const onList = pointerWithin({ ...args, droppableContainers: lists }).sort(
    (a, b) => area(a.id) - area(b.id),
  );
  if (onList.length > 0) return onList;
  return closestCenter({
    ...args,
    droppableContainers: args.droppableContainers.filter((c) => listIdOf(c.id) === null),
  });
};

/**
 * One drag-and-drop context around the sidebar and the open list, so a task can be dragged onto
 * another list of the sidebar to move it there (change drag-to-list).
 */
export function TaskDndProvider({
  lists,
  onMoved,
  children,
}: {
  lists: ListDto[];
  /** After a task changed list (reload the counters of the sidebar). */
  onMoved: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  // Mouse (not Pointer, which also fires for touch and would steal the gesture from the long
  // press): 8 px so a click on the title does not drag. Touch: long press so scrolling still works.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: keyboardCoordinates }),
  );
  const handlers = useRef<TaskDragHandlers | null>(null);
  const [dragging, setDragging] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
  const register = useCallback((next: TaskDragHandlers) => {
    handlers.current = next;
    return () => {
      if (handlers.current === next) handlers.current = null;
    };
  }, []);

  const nameOf = (listId: string) => lists.find((l) => l.id === listId)?.name ?? '';
  const titleOf = (id: unknown) => handlers.current?.titleOf(id) ?? '';
  const announcements: Announcements = {
    onDragStart: ({ active }) => t('tasks.dragStart', { title: titleOf(active.id) }),
    onDragOver: ({ active, over }) => {
      if (!over) return undefined;
      const listId = listIdOf(over.id);
      return listId
        ? t('tasks.dragOverList', { title: titleOf(active.id), list: nameOf(listId) })
        : handlers.current?.describeDrop(active, over);
    },
    onDragMove: ({ active, over }) =>
      over && listIdOf(over.id) === null ? handlers.current?.describeDrop(active, over) : undefined,
    onDragEnd: ({ active, over }) => {
      const listId = listIdOf(over?.id);
      return listId
        ? t('tasks.movedToList', { title: titleOf(active.id), list: nameOf(listId) })
        : t('tasks.dragEnd', { title: titleOf(active.id) });
    },
    onDragCancel: ({ active }) => t('tasks.dragCancel', { title: titleOf(active.id) }),
  };

  async function onDragEnd(event: DragEndEvent) {
    setDragging(false);
    setKeyboard(false);
    const current = handlers.current;
    if (!current || !event.over) return;
    const listId = listIdOf(event.over.id);
    if (listId === null) return void current.onReorder(event);
    if (await current.onMoveToList(String(event.active.id), listId)) onMoved();
  }

  const value = useMemo(() => ({ register, dragging, keyboard }), [register, dragging, keyboard]);
  return (
    <TaskDndContext.Provider value={value}>
      <DndContext
        sensors={sensors}
        collisionDetection={collision}
        accessibility={{
          announcements,
          screenReaderInstructions: { draggable: t('tasks.dragInstructions') },
        }}
        onDragStart={({ activatorEvent }) => {
          const byKeyboard = activatorEvent instanceof KeyboardEvent;
          setKeyboard(byKeyboard);
          setDragging(!byKeyboard);
        }}
        onDragCancel={() => {
          setDragging(false);
          setKeyboard(false);
        }}
        onDragEnd={(e) => void onDragEnd(e)}
      >
        {children}
      </DndContext>
    </TaskDndContext.Provider>
  );
}

/** The open task panel answers the drags; `handlers` may change on every render. */
export function useTaskDragHandlers(handlers: TaskDragHandlers) {
  const context = useContext(TaskDndContext);
  const latest = useRef(handlers);
  // Keep the newest closures (tasks change on every load) without registering again.
  useLayoutEffect(() => {
    latest.current = handlers;
  });
  useEffect(
    () =>
      context?.register({
        onReorder: (e) => latest.current.onReorder(e),
        onMoveToList: (taskId, listId) => latest.current.onMoveToList(taskId, listId),
        titleOf: (id) => latest.current.titleOf(id),
        describeDrop: (active, over) => latest.current.describeDrop(active, over),
      }),
    [context],
  );
}

/** The `<li>` of a sidebar list: a dragged task can be dropped on it. */
export function ListDropTarget({
  listId,
  disabled = false,
  onContextMenu,
  children,
}: {
  listId: string;
  onContextMenu?: MouseEventHandler<HTMLLIElement>;
  /** The open list itself is not a target. */
  disabled?: boolean;
  children: ReactNode;
}) {
  const context = useContext(TaskDndContext);
  const { setNodeRef, isOver } = useDroppable({
    id: `${LIST_PREFIX}${listId}`,
    disabled: disabled || !context || context.keyboard,
  });
  const active = !disabled && context?.dragging;
  return (
    <li
      ref={setNodeRef}
      onContextMenu={onContextMenu}
      className={
        [active && 'drop-target', isOver && active && 'drop-over'].filter(Boolean).join(' ') ||
        undefined
      }
    >
      {children}
    </li>
  );
}
