import { initialsOf, type ListDto, type ListMemberDto, type TaskDto } from '@todo/shared';
import { useEffect, useId, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client';

interface AssignSectionProps {
  task: TaskDto;
  /** The task's list; the section only shows when someone else accepted an invitation to it. */
  list: ListDto | undefined;
  onChange: (task: TaskDto) => void;
}

const matches = (member: ListMemberDto, needle: string) =>
  member.username.toLowerCase().includes(needle) ||
  (member.email ?? '').toLowerCase().includes(needle);

/**
 * shared-lists: assigns the task to one person of its list. A combobox filters the list's people by
 * username or email as you type (never the whole server). Hidden on lists nobody else is in.
 */
export function AssignSection({ task, list, onChange }: AssignSectionProps) {
  const { t } = useTranslation();
  const id = useId();
  const shared = list !== undefined && list.memberCount > 0;
  const [members, setMembers] = useState<ListMemberDto[]>([]);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!shared) return;
    let alive = true;
    api.lists
      .members(task.listId)
      .then((all) => alive && setMembers(all.filter((m) => m.status === 'accepted')))
      .catch(() => alive && setError(true));
    return () => {
      alive = false;
    };
  }, [shared, task.listId]);

  if (!shared) return null;

  const needle = query.trim().toLowerCase();
  const options = members.filter((m) => !needle || matches(m, needle));

  async function assign(assigneeId: string | null) {
    setError(false);
    try {
      onChange(await api.tasks.update(task.id, { assigneeId }));
      setQuery('');
      setOpen(false);
    } catch {
      setError(true);
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => (options.length ? (i + step + options.length) % options.length : 0));
    } else if (e.key === 'Enter' && open && options[active]) {
      e.preventDefault();
      void assign(options[active]!.userId);
    } else if (e.key === 'Escape' && open) {
      e.stopPropagation();
      setOpen(false);
    }
  }

  const listboxId = `${id}-options`;
  const optionId = (userId: string) => `${id}-option-${userId}`;
  return (
    <section aria-labelledby={`${id}-title`} className="assign-section">
      <h3 id={`${id}-title`}>{t('assign.title')}</h3>
      {task.assignee ? (
        <p className="assign-current">
          <span className="avatar" aria-hidden="true">
            {initialsOf(task.assignee.username)}
          </span>
          {t('assign.assignedTo', { name: task.assignee.username })}
          <button type="button" onClick={() => void assign(null)}>
            {t('assign.unassign')}
          </button>
        </p>
      ) : (
        <p className="hint">{t('assign.nobody')}</p>
      )}
      <div className="assign-combobox">
        <input
          role="combobox"
          aria-label={t('assign.search')}
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={
            open && options[active] ? optionId(options[active]!.userId) : undefined
          }
          placeholder={t('assign.placeholder')}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
        />
        {open && (
          <ul id={listboxId} role="listbox" aria-label={t('assign.people')}>
            {options.length === 0 ? (
              <li role="option" aria-selected={false} aria-disabled="true" className="hint">
                {t('assign.noMatch')}
              </li>
            ) : (
              options.map((member, i) => (
                <li
                  key={member.userId}
                  id={optionId(member.userId)}
                  role="option"
                  aria-selected={task.assignee?.id === member.userId}
                  className={i === active ? 'active' : undefined}
                  // mousedown, not click: the input's blur would close the list first.
                  onMouseDown={(e) => {
                    e.preventDefault();
                    void assign(member.userId);
                  }}
                >
                  <span className="avatar" aria-hidden="true">
                    {initialsOf(member.username)}
                  </span>
                  {member.username}
                  {member.email && <span className="hint"> · {member.email}</span>}
                </li>
              ))
            )}
          </ul>
        )}
      </div>
      {error && <p role="alert">{t('assign.error')}</p>}
    </section>
  );
}
