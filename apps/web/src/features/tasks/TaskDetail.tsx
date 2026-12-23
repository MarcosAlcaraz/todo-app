import { Button } from '@ds/ui';
import {
  TAG_COLORS,
  TAG_NAME_MAX,
  TASK_NOTES_MAX,
  TASK_TITLE_MAX,
  type ListDto,
  type SubtaskDto,
  type TagDto,
  type TagFullDto,
  type TaskDto,
} from '@todo/shared';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { api } from '../../api/client';
import { AssignSection } from './AssignSection';
import { ReminderSection } from './ReminderSection';
import { ScheduleSection } from './ScheduleSection';
import { byPosition, mergeById } from './order';

export interface TaskDetailProps {
  task: TaskDto;
  onReminder: (task: TaskDto) => void;
  onSubtaskCounts: (total: number, done: number) => void;
  onTaskChange: (task: TaskDto) => void;
  onTagDeleted: (tagId: string) => void;
  otherLists: ListDto[];
  /** The task's own list (shared-lists: decides whether «Assign» shows). */
  list?: ListDto;
  onMove: (listId: string) => void;
  onSave: (title: string, notes: string) => void;
  onDelete: () => void;
  onClose: () => void;
}

/** Edit panel: title and notes, saved with the Save button. */
export function TaskDetail({
  task,
  onReminder,
  onSubtaskCounts,
  onTaskChange,
  onTagDeleted,
  otherLists,
  list,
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
      <AssignSection task={task} list={list} onChange={onTaskChange} />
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
export function TagChip({ tag }: { tag: TagDto }) {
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
      {/* One filled button per view: Save. «Done» closes without saving; delete is destructive. */}
      <Button type="submit">{t('tasks.save')}</Button>
      <Button variant="tinted" destructive className="detail-delete" onClick={onDelete}>
        {t('tasks.delete')}
      </Button>
      <Button variant="plain" onClick={onClose}>
        {t('tasks.done')}
      </Button>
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
