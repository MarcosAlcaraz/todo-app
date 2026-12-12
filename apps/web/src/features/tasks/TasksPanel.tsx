import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  groupTasks,
  localIsoDate,
  TAG_COLORS,
  TAG_NAME_MAX,
  TASK_NOTES_MAX,
  TASK_TITLE_MAX,
  type ListDto,
  type ListViewMode,
  type SubtaskDto,
  type TagDto,
  type TagFullDto,
  type TaskDto,
} from '@todo/shared';
import {
  useEffect,
  useId,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { api } from '../../api/client';
import { ReminderSection } from './ReminderSection';
import { ScheduleChips, ScheduleSection } from './ScheduleSection';
import { useUndo } from './UndoToast';

/** Code-unit order, matching the API's `COLLATE "C"` ordering of `position`. */
const byPosition = (a: { position: string }, b: { position: string }) =>
  a.position < b.position ? -1 : a.position > b.position ? 1 : 0;

/** Merges `incoming` into `prev` by id (incoming wins), so a task never appears twice. */
const mergeById = <T extends { id: string }>(prev: T[] | null, incoming: T[]): T[] => {
  const byId = new Map((prev ?? []).map((x) => [x.id, x]));
  for (const x of incoming) byId.set(x.id, x);
  return [...byId.values()];
};

const KEY_DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

/**
 * A key strictly between `a` and `b` (`b = null` means no upper bound), never ending in `0`.
 * Only used for the optimistic order while a move is in flight: the API's answer replaces it.
 */
function keyBetween(a: string, b: string | null): string {
  if (b !== null) {
    let n = 0;
    while ((a[n] ?? KEY_DIGITS[0]) === b[n]) n++;
    if (n > 0) return b.slice(0, n) + keyBetween(a.slice(n), b.slice(n));
  }
  const lo = a ? KEY_DIGITS.indexOf(a[0]!) : 0;
  const hi = b !== null ? KEY_DIGITS.indexOf(b[0]!) : KEY_DIGITS.length;
  if (hi - lo > 1) return KEY_DIGITS[Math.round((lo + hi) / 2)]!;
  if (b !== null && b.length > 1) return b.slice(0, 1);
  return KEY_DIGITS[lo]! + keyBetween(a.slice(1), null);
}

/** Drag bindings handed to a task row: the row listens for pointer/touch, the handle for keys. */
interface DragBindings {
  setNodeRef: (node: HTMLElement | null) => void;
  setActivatorNodeRef: (node: HTMLElement | null) => void;
  style: CSSProperties;
  rowProps: Record<string, unknown>;
  handleProps: Record<string, unknown>;
}

function SortableRow({
  id,
  children,
}: {
  id: string;
  children: (drag: DragBindings) => ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });
  return children({
    setNodeRef,
    setActivatorNodeRef,
    style: {
      transform: CSS.Transform.toString(transform),
      transition,
      ...(isDragging && { opacity: 0.6, position: 'relative', zIndex: 1 }),
    },
    rowProps: listeners ?? {},
    handleProps: attributes as unknown as Record<string, unknown>,
  });
}

interface TasksPanelProps {
  listId: string;
  listName: string;
  viewMode?: ListViewMode;
  /** Receives the list returned by the API after the grouping mode was saved. */
  onViewModeChange?: (list: ListDto) => void;
  /** All the user's lists; feeds the «Mover a» selector of the task detail. */
  lists?: ListDto[];
  /** Progress of the open list (tasks, completed) whenever its loaded tasks change. */
  onProgress?: (taskCount: number, doneCount: number) => void;
}

const SEARCH_DELAY_MS = 250;

/** Tasks of one open list: add field, pending items and the collapsible Completed group. */
export function TasksPanel({
  listId,
  listName,
  viewMode = 'free',
  onViewModeChange,
  lists = [],
  onProgress,
}: TasksPanelProps) {
  const { t, i18n } = useTranslation();
  // Mouse (not Pointer, which also fires for touch and would steal the gesture from the long
  // press): 8 px so a click on the title does not drag. Touch: long press so scrolling still works.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const [searchParams] = useSearchParams();
  const [tasks, setTasks] = useState<TaskDto[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [expanded, setExpanded] = useState(true);
  const [query, setQuery] = useState('');
  const [includeCompleted, setIncludeCompleted] = useState(false);
  // Search results live apart from `tasks`, so clearing the search restores the list untouched.
  const [results, setResults] = useState<TaskDto[] | null>(null);
  const searchText = query.trim();
  const searching = searchText !== '';
  // `undefined` = the user has not chosen yet, so a `?task=<id>` link may open its task.
  const [chosenId, setEditingId] = useState<string | null | undefined>(undefined);
  const groupId = useId();
  // A tapped notification links to `?task=<id>`: open that task once it has loaded (D-017).
  const wantedTask = searchParams.get('task');
  const linkedId = tasks?.some((x) => x.id === wantedTask) ? wantedTask : null;
  const editingId = chosenId === undefined ? linkedId : chosenId;
  const { offer, toast } = useUndo();

  const taskCount = tasks?.length;
  const doneCount = tasks?.filter((x) => x.completed).length;
  useEffect(() => {
    if (taskCount !== undefined && doneCount !== undefined) onProgress?.(taskCount, doneCount);
  }, [taskCount, doneCount, onProgress]);

  useEffect(() => {
    let active = true;
    api.tasks
      .list(listId)
      // Merge instead of replace: a task added while the initial load was in flight may be in
      // both the response and the state already.
      .then((r) => active && setTasks((prev) => mergeById(prev, r)))
      .catch(() => active && setMessage(t('tasks.loadError')));
    return () => {
      active = false;
    };
  }, [listId, t]);

  // Debounced server search; a response that arrives after the text changed is discarded.
  useEffect(() => {
    if (!searchText) return;
    let active = true;
    const timer = setTimeout(() => {
      api.tasks
        .list(listId, { q: searchText, includeCompleted })
        .then((r) => active && setResults(r))
        .catch(() => active && setMessage(t('tasks.loadError')));
    }, SEARCH_DELAY_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [listId, searchText, includeCompleted, t]);

  const onQueryChange = (value: string) => {
    setQuery(value);
    if (value.trim() === '') setResults(null);
  };

  /** Applies `fn` to the full list and to the search results, so both stay in sync. */
  const mapBoth = (fn: (x: TaskDto) => TaskDto | null) => {
    const apply = (prev: TaskDto[] | null) => prev && prev.flatMap((x) => fn(x) ?? []);
    setTasks((prev) => apply(prev) ?? []);
    setResults(apply);
  };

  const replace = (task: TaskDto) => mapBoth((x) => (x.id === task.id ? task : x));

  /** Keeps the row counter in step with local subtask changes, without refetching the list. */
  const setCounts = (id: string, subtaskTotal: number, subtaskDone: number) =>
    mapBoth((x) => (x.id === id ? { ...x, subtaskTotal, subtaskDone } : x));

  async function add(e: FormEvent) {
    e.preventDefault();
    const value = title.trim();
    if (!value) return;
    setMessage(null);
    try {
      const task = await api.tasks.create(listId, value);
      setTasks((prev) => mergeById(prev, [task]));
      setTitle('');
    } catch {
      setMessage(t('tasks.actionError'));
    }
  }

  async function setCompleted(task: TaskDto, completed: boolean) {
    setMessage(null);
    try {
      replace(await api.tasks.update(task.id, { completed }));
      // A recurring task creates (or, when reopened, takes back) its next occurrence.
      if (task.recurrence) setTasks(await api.tasks.list(listId));
      return true;
    } catch {
      setMessage(t('tasks.actionError'));
      return false;
    }
  }

  async function toggle(task: TaskDto) {
    const completed = !task.completed;
    if (!(await setCompleted(task, completed))) return;
    if (completed) {
      offer(t('undo.completed', { title: task.title }), () => void setCompleted(task, false));
    }
  }

  async function toggleStar(task: TaskDto) {
    setMessage(null);
    try {
      replace(await api.tasks.update(task.id, { starred: !task.starred }));
    } catch {
      setMessage(t('tasks.actionError'));
    }
  }

  /** A deleted tag disappears from every task on screen; the tasks stay. */
  const dropTag = (tagId: string) =>
    mapBoth((x) => ({ ...x, tags: x.tags.filter((g) => g.id !== tagId) }));

  async function save(task: TaskDto, title: string, notes: string) {
    setMessage(null);
    try {
      replace(await api.tasks.update(task.id, { title, notes: notes === '' ? null : notes }));
      setEditingId(null);
    } catch {
      setMessage(t('tasks.actionError'));
    }
  }

  /**
   * Hides the task at once and deletes it on the server only when the undo notice closes; undo puts
   * it back untouched. A failed delete brings it back with the error notice.
   */
  function remove(task: TaskDto) {
    setMessage(null);
    mapBoth((x) => (x.id === task.id ? null : x));
    setEditingId(null);
    offer(
      t('undo.deleted', { title: task.title }),
      () => setTasks((prev) => mergeById(prev, [task])),
      () => {
        api.tasks.remove(task.id).catch(() => {
          setTasks((prev) => mergeById(prev, [task]));
          setMessage(t('tasks.actionError'));
        });
      },
    );
  }

  async function moveToList(task: TaskDto, destId: string) {
    setMessage(null);
    try {
      await api.tasks.update(task.id, { listId: destId });
      mapBoth((x) => (x.id === task.id ? null : x));
      setEditingId(null);
    } catch {
      setMessage(t('tasks.actionError'));
    }
  }

  const sorted = [...(tasks ?? [])].sort(byPosition);
  const pending = sorted.filter((x) => !x.completed);
  const completed = sorted.filter((x) => x.completed);

  async function changeViewMode(mode: ListViewMode) {
    if (mode === viewMode) return;
    setMessage(null);
    try {
      onViewModeChange?.(await api.lists.setViewMode(listId, mode));
    } catch {
      setMessage(t('tasks.actionError'));
    }
  }

  /** Optimistic move; the API only rewrites the moved task's position and answers with it. */
  async function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const from = pending.findIndex((x) => x.id === active.id);
    const to = pending.findIndex((x) => x.id === over.id);
    if (from < 0 || to < 0) return;
    const moved = pending[from]!;
    const beforeId = arrayMove(pending, from, to)[to + 1]?.id ?? null;
    // Same neighbours the server uses: the predecessor of `beforeId` in the whole list.
    const rest = sorted.filter((x) => x.id !== moved.id);
    const at = beforeId === null ? rest.length : rest.findIndex((x) => x.id === beforeId);
    const guess = keyBetween(rest[at - 1]?.position ?? '', rest[at]?.position ?? null);
    const original = moved.position;
    setMessage(null);
    setTasks((prev) =>
      (prev ?? []).map((x) => (x.id === moved.id ? { ...x, position: guess } : x)),
    );
    try {
      replace(await api.tasks.move(moved.id, beforeId));
    } catch {
      setTasks((prev) =>
        (prev ?? []).map((x) => (x.id === moved.id ? { ...x, position: original } : x)),
      );
      setMessage(t('tasks.actionError'));
    }
  }

  const titleOf = (id: unknown) => tasks?.find((x) => x.id === id)?.title ?? '';
  const announcements: Announcements = {
    onDragStart: ({ active }) => t('tasks.dragStart', { title: titleOf(active.id) }),
    onDragOver: ({ active, over }) =>
      over ? t('tasks.dragOver', { title: titleOf(active.id), over: titleOf(over.id) }) : undefined,
    onDragEnd: ({ active }) => t('tasks.dragEnd', { title: titleOf(active.id) }),
    onDragCancel: ({ active }) => t('tasks.dragCancel', { title: titleOf(active.id) }),
  };

  const formatReminder = (iso: string) =>
    new Intl.DateTimeFormat(i18n.language, { dateStyle: 'short', timeStyle: 'short' }).format(
      new Date(iso),
    );

  /** `showDetail` is false for the repeat of a two-tag task in a later group. */
  const renderTask = (task: TaskDto, drag?: DragBindings, showDetail = true) => (
    <li
      key={task.id}
      ref={drag?.setNodeRef}
      style={drag?.style}
      {...drag?.rowProps}
      className={task.completed ? 'task task-completed' : 'task'}
    >
      {drag && (
        <button
          type="button"
          ref={drag.setActivatorNodeRef}
          className="task-handle"
          {...drag.handleProps}
          aria-label={t('tasks.reorder', { title: task.title })}
        >
          ⠿
        </button>
      )}
      <input
        type="checkbox"
        checked={task.completed}
        aria-label={t('tasks.complete', { title: task.title })}
        onChange={() => void toggle(task)}
      />
      <button
        type="button"
        className="task-title"
        style={task.completed ? { textDecoration: 'line-through' } : undefined}
        aria-label={t('tasks.edit', { title: task.title })}
        aria-expanded={editingId === task.id}
        onClick={() => setEditingId(editingId === task.id ? null : task.id)}
      >
        {task.title}
      </button>
      <button
        type="button"
        className="task-star"
        aria-pressed={task.starred}
        aria-label={t(task.starred ? 'tasks.unstar' : 'tasks.star', { title: task.title })}
        onClick={() => void toggleStar(task)}
      >
        {task.starred ? '★' : '☆'}
      </button>
      <ScheduleChips task={task} />
      {task.tags.length > 0 && (
        <ul className="task-tags" aria-label={t('tasks.tagsAssigned')}>
          {task.tags.map((g) => (
            <li key={g.id}>
              <TagChip tag={g} />
            </li>
          ))}
        </ul>
      )}
      {task.subtaskTotal > 0 && (
        <span
          className="task-subtask-count"
          aria-label={t('tasks.subtaskCount', { done: task.subtaskDone, total: task.subtaskTotal })}
        >
          {task.subtaskDone}/{task.subtaskTotal}
        </span>
      )}
      {task.reminder?.status === 'pending' && (
        <span
          className="task-reminder"
          aria-label={t('reminders.rowLabel', { date: formatReminder(task.reminder.remindAt) })}
        >
          🔔 {formatReminder(task.reminder.remindAt)}
        </span>
      )}
      {editingId === task.id && showDetail && (
        <TaskDetail
          task={task}
          onReminder={replace}
          onSubtaskCounts={(total, done) => setCounts(task.id, total, done)}
          onTaskChange={replace}
          onTagDeleted={dropTag}
          otherLists={lists.filter((l) => l.id !== listId)}
          onMove={(destId) => void moveToList(task, destId)}
          onSave={(ti, no) => void save(task, ti, no)}
          onDelete={() => remove(task)}
          onClose={() => setEditingId(null)}
        />
      )}
    </li>
  );

  const detailShownFor = new Set<string>();
  const groupedView =
    viewMode === 'free'
      ? null
      : groupTasks(
          pending,
          viewMode,
          {
            noTag: t('tasks.groupNoTag'),
            important: t('tasks.groupImportant'),
            others: t('tasks.groupOthers'),
            priority: {
              0: t('schedule.priorities.0'),
              1: t('schedule.priorities.1'),
              2: t('schedule.priorities.2'),
              3: t('schedule.priorities.3'),
              4: t('schedule.priorities.4'),
            },
            due: {
              overdue: t('schedule.groups.overdue'),
              today: t('schedule.groups.today'),
              tomorrow: t('schedule.groups.tomorrow'),
              week: t('schedule.groups.week'),
              later: t('schedule.groups.later'),
              none: t('schedule.groups.none'),
            },
          },
          localIsoDate(),
        ).map((group) => (
          <section key={group.key} aria-labelledby={`${groupId}-${group.key}`}>
            <h3 id={`${groupId}-${group.key}`}>{group.label}</h3>
            <ul aria-labelledby={`${groupId}-${group.key}`} className="task-list">
              {group.tasks.map((task) => {
                const first = !detailShownFor.has(task.id);
                detailShownFor.add(task.id);
                return renderTask(task, undefined, first);
              })}
            </ul>
          </section>
        ));

  return (
    <div className="tasks-panel">
      <h2>{listName}</h2>
      <form className="add-task" onSubmit={(e) => void add(e)}>
        <input
          aria-label={t('tasks.addLabel')}
          placeholder={t('tasks.addLabel')}
          value={title}
          maxLength={TASK_TITLE_MAX}
          onChange={(e) => setTitle(e.target.value)}
        />
      </form>
      <div className="tasks-toolbar">
        <input
          type="search"
          aria-label={t('tasks.searchLabel')}
          placeholder={t('tasks.searchLabel')}
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
        />
        <label>
          <input
            type="checkbox"
            className="switch"
            checked={includeCompleted}
            onChange={(e) => setIncludeCompleted(e.target.checked)}
          />
          {t('tasks.searchIncludeCompleted')}
        </label>
        <label>
          {t('tasks.groupBy')}
          <select
            value={viewMode}
            onChange={(e) => void changeViewMode(e.target.value as ListViewMode)}
          >
            <option value="free">{t('tasks.groupFree')}</option>
            <option value="tag">{t('tasks.groupTag')}</option>
            <option value="star">{t('tasks.groupStar')}</option>
            <option value="priority">{t('tasks.groupPriority')}</option>
            <option value="due">{t('tasks.groupDue')}</option>
          </select>
        </label>
      </div>
      {message && <p role="alert">{message}</p>}
      {searching ? (
        results && (
          <section aria-label={t('tasks.searchResults')}>
            <h3>{t('tasks.searchResults')}</h3>
            {results.length === 0 ? (
              <p>{t('tasks.searchEmpty')}</p>
            ) : (
              <ul aria-label={t('tasks.searchResults')} className="task-list">
                {[...results].sort(byPosition).map((task) => renderTask(task))}
              </ul>
            )}
          </section>
        )
      ) : viewMode === 'free' ? (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          accessibility={{
            announcements,
            screenReaderInstructions: { draggable: t('tasks.dragInstructions') },
          }}
          onDragEnd={(e) => void onDragEnd(e)}
        >
          <SortableContext items={pending.map((x) => x.id)} strategy={verticalListSortingStrategy}>
            <ul aria-label={t('tasks.pending')} className="task-list">
              {pending.map((task) => (
                <SortableRow key={task.id} id={task.id}>
                  {(drag) => renderTask(task, drag)}
                </SortableRow>
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      ) : (
        groupedView
      )}
      {!searching && tasks && pending.length === 0 && completed.length === 0 && (
        <p>{t('tasks.empty')}</p>
      )}
      {!searching && completed.length > 0 && (
        <div>
          <button
            type="button"
            className="completed-toggle"
            aria-expanded={expanded}
            aria-controls={groupId}
            onClick={() => setExpanded((v) => !v)}
          >
            {t('tasks.completed', { count: completed.length })}
          </button>
          {expanded && (
            <ul id={groupId} aria-label={t('tasks.completedGroup')} className="task-list">
              {completed.map((task) => renderTask(task))}
            </ul>
          )}
        </div>
      )}
      {toast}
    </div>
  );
}

interface TaskDetailProps {
  task: TaskDto;
  onReminder: (task: TaskDto) => void;
  onSubtaskCounts: (total: number, done: number) => void;
  onTaskChange: (task: TaskDto) => void;
  onTagDeleted: (tagId: string) => void;
  otherLists: ListDto[];
  onMove: (listId: string) => void;
  onSave: (title: string, notes: string) => void;
  onDelete: () => void;
  onClose: () => void;
}

/** Edit panel: title and notes, saved with the Save button. */
function TaskDetail({
  task,
  onReminder,
  onSubtaskCounts,
  onTaskChange,
  onTagDeleted,
  otherLists,
  onMove,
  onSave,
  onDelete,
  onClose,
}: TaskDetailProps) {
  const [title, setTitle] = useState(task.title);
  const [notes, setNotes] = useState(task.notes ?? '');
  const { t } = useTranslation();
  return (
    <div className="task-detail">
      <TaskDetailForm
        title={title}
        notes={notes}
        setTitle={setTitle}
        setNotes={setNotes}
        onSave={onSave}
        onDelete={onDelete}
        onClose={onClose}
      />
      {otherLists.length > 0 && (
        <label>
          {t('tasks.moveTo')}
          <select
            value=""
            onChange={(e) => {
              if (e.target.value) onMove(e.target.value);
            }}
          >
            <option value="" disabled />
            {otherLists.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <ScheduleSection task={task} onChange={onTaskChange} />
      <ReminderSection task={task} onChange={onReminder} />
      {!task.completed && (
        <p>
          <Link to={`/focus?task=${task.id}`}>{t('focus.onThisTask')}</Link>
        </p>
      )}
      <TagsSection task={task} onTaskChange={onTaskChange} onTagDeleted={onTagDeleted} />
      <Subtasks taskId={task.id} onCounts={onSubtaskCounts} />
    </div>
  );
}

/** Readable text color (black or white) over a `#RRGGBB` background. */
const textOn = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return (r! * 299 + g! * 587 + b! * 114) / 1000 > 150 ? '#000000' : '#ffffff';
};

/** Tag chip: background color plus the name, so color is never the only carrier. */
function TagChip({ tag }: { tag: TagDto }) {
  return (
    <span
      className="tag-chip"
      style={{
        backgroundColor: tag.color,
        color: textOn(tag.color),
        borderRadius: '999px',
        padding: '0 0.5em',
      }}
    >
      {tag.name}
    </span>
  );
}

/** Tags of the open task: assign, create (and assign) and delete the user's tags. */
function TagsSection({
  task,
  onTaskChange,
  onTagDeleted,
}: {
  task: TaskDto;
  onTaskChange: (task: TaskDto) => void;
  onTagDeleted: (tagId: string) => void;
}) {
  const { t } = useTranslation();
  const [tags, setTags] = useState<TagFullDto[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [color, setColor] = useState<string>(TAG_COLORS[0]);

  useEffect(() => {
    let active = true;
    api.tags
      .list()
      .then((r) => active && setTags((prev) => mergeById(prev, r)))
      .catch(() => active && setMessage(t('tasks.tagsLoadError')));
    return () => {
      active = false;
    };
  }, [t]);

  const assigned = new Set(task.tags.map((g) => g.id));

  async function assign(ids: string[]) {
    setMessage(null);
    try {
      onTaskChange(await api.tasks.setTags(task.id, ids));
    } catch {
      setMessage(t('tasks.actionError'));
    }
  }

  async function create(e: FormEvent) {
    e.preventDefault();
    const value = name.trim();
    if (!value) return;
    setMessage(null);
    try {
      const tag = await api.tags.create({ name: value, color });
      setTags((prev) => [...(prev ?? []), tag]);
      setName('');
      await assign([...assigned, tag.id]);
    } catch {
      setMessage(t('tasks.actionError'));
    }
  }

  async function remove(tag: TagFullDto) {
    setMessage(null);
    try {
      await api.tags.remove(tag.id);
      setTags((prev) => (prev ?? []).filter((x) => x.id !== tag.id));
      onTagDeleted(tag.id);
    } catch {
      setMessage(t('tasks.actionError'));
    }
  }

  return (
    <section aria-label={t('tasks.tags')} className="tags-section">
      <h3>{t('tasks.tags')}</h3>
      <ul aria-label={t('tasks.tags')}>
        {(tags ?? []).map((g) => (
          <li key={g.id}>
            <input
              type="checkbox"
              checked={assigned.has(g.id)}
              aria-label={t('tasks.tagAssign', { name: g.name })}
              onChange={() =>
                void assign(
                  assigned.has(g.id)
                    ? [...assigned].filter((id) => id !== g.id)
                    : [...assigned, g.id],
                )
              }
            />
            <TagChip tag={g} />
            <button
              type="button"
              aria-label={t('tasks.tagDelete', { name: g.name })}
              onClick={() => void remove(g)}
            >
              ×
            </button>
          </li>
        ))}
      </ul>
      <form aria-label={t('tasks.tagNew')} onSubmit={(e) => void create(e)}>
        <input
          aria-label={t('tasks.tagName')}
          placeholder={t('tasks.tagNew')}
          value={name}
          maxLength={TAG_NAME_MAX}
          onChange={(e) => setName(e.target.value)}
        />
        <div role="radiogroup" aria-label={t('tasks.tagColor')} className="color-picker">
          {TAG_COLORS.map((c, i) => (
            <label key={c}>
              <input
                type="radio"
                name={`tag-color-${task.id}`}
                value={c}
                checked={color === c}
                aria-label={t('tasks.tagColorOption', { color: t(`tasks.tagColor${i}`) })}
                onChange={() => setColor(c)}
              />
              <span
                aria-hidden="true"
                style={{
                  display: 'inline-block',
                  width: '1em',
                  height: '1em',
                  backgroundColor: c,
                  borderRadius: '50%',
                }}
              />
            </label>
          ))}
        </div>
        <button type="submit">{t('tasks.tagCreate')}</button>
      </form>
      {message && <p role="alert">{message}</p>}
    </section>
  );
}

interface TaskDetailFormProps {
  title: string;
  notes: string;
  setTitle: (v: string) => void;
  setNotes: (v: string) => void;
  onSave: (title: string, notes: string) => void;
  onDelete: () => void;
  onClose: () => void;
}

function TaskDetailForm({
  title,
  notes,
  setTitle,
  setNotes,
  onSave,
  onDelete,
  onClose,
}: TaskDetailFormProps) {
  const { t } = useTranslation();
  return (
    <form
      className="detail-form"
      aria-label={t('tasks.detailTitle')}
      onSubmit={(e) => {
        e.preventDefault();
        if (title.trim()) onSave(title.trim(), notes);
      }}
    >
      <label>
        {t('tasks.title')}
        <input
          value={title}
          maxLength={TASK_TITLE_MAX}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      <label>
        {t('tasks.notes')}
        <textarea
          value={notes}
          maxLength={TASK_NOTES_MAX}
          onChange={(e) => setNotes(e.target.value)}
        />
      </label>
      <button type="submit">{t('tasks.save')}</button>
      <button type="button" className="btn-danger" onClick={onDelete}>
        {t('tasks.delete')}
      </button>
      <button type="button" onClick={onClose}>
        {t('tasks.close')}
      </button>
    </form>
  );
}

/** Subtasks of the open task: loaded on open, ordered by insertion, one level only. */
function Subtasks({
  taskId,
  onCounts,
}: {
  taskId: string;
  onCounts: (total: number, done: number) => void;
}) {
  const { t } = useTranslation();
  const [items, setItems] = useState<SubtaskDto[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [title, setTitle] = useState('');

  useEffect(() => {
    let active = true;
    api.subtasks
      .list(taskId)
      .then((r) => active && setItems((prev) => mergeSubtasks(prev, r)))
      .catch(() => active && setMessage(t('tasks.subtaskLoadError')));
    return () => {
      active = false;
    };
  }, [taskId, t]);

  /** Applies a local change and reports the new counts for the task row. */
  const apply = (next: SubtaskDto[]) => {
    setItems(next);
    onCounts(next.length, next.filter((s) => s.completed).length);
  };

  async function add(e: FormEvent) {
    e.preventDefault();
    const value = title.trim();
    if (!value) return;
    setMessage(null);
    try {
      const created = await api.subtasks.create(taskId, value);
      apply(mergeSubtasks(items, [created]));
      setTitle('');
    } catch {
      setMessage(t('tasks.actionError'));
    }
  }

  async function toggle(s: SubtaskDto) {
    setMessage(null);
    try {
      const updated = await api.subtasks.update(s.id, { completed: !s.completed });
      apply((items ?? []).map((x) => (x.id === s.id ? updated : x)));
    } catch {
      setMessage(t('tasks.actionError'));
    }
  }

  async function remove(s: SubtaskDto) {
    setMessage(null);
    try {
      await api.subtasks.remove(s.id);
      apply((items ?? []).filter((x) => x.id !== s.id));
    } catch {
      setMessage(t('tasks.actionError'));
    }
  }

  const sorted = [...(items ?? [])].sort(byPosition);
  return (
    <section aria-label={t('tasks.subtasks')}>
      <h3>{t('tasks.subtasks')}</h3>
      <ul aria-label={t('tasks.subtasks')}>
        {sorted.map((s) => (
          <li key={s.id}>
            <input
              type="checkbox"
              checked={s.completed}
              aria-label={t('tasks.subtaskComplete', { title: s.title })}
              onChange={() => void toggle(s)}
            />
            <span style={s.completed ? { textDecoration: 'line-through' } : undefined}>
              {s.title}
            </span>
            <button
              type="button"
              aria-label={t('tasks.subtaskDelete', { title: s.title })}
              onClick={() => void remove(s)}
            >
              ×
            </button>
          </li>
        ))}
      </ul>
      <form onSubmit={(e) => void add(e)}>
        <input
          aria-label={t('tasks.subtaskAdd')}
          placeholder={t('tasks.subtaskAdd')}
          value={title}
          maxLength={TASK_TITLE_MAX}
          onChange={(e) => setTitle(e.target.value)}
        />
      </form>
      {message && <p role="alert">{message}</p>}
    </section>
  );
}

const mergeSubtasks = (prev: SubtaskDto[] | null, incoming: SubtaskDto[]): SubtaskDto[] => {
  const byId = new Map((prev ?? []).map((x) => [x.id, x]));
  for (const x of incoming) byId.set(x.id, x);
  return [...byId.values()];
};
