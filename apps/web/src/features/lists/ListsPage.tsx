import type { ListDto, UpdateListRequest } from '@todo/shared';
import { LIST_NAME_MAX, listTree, TASK_VIEW_KINDS } from '@todo/shared';
import { EllipsisVertical } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent, type MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { api, ApiError } from '../../api/client';
import { ListDropTarget, TaskDndProvider } from '../tasks/TaskDnd';
import { TasksPanel } from '../tasks/TasksPanel';
import { ProcessInbox } from '../views/ProcessInbox';
import { ViewPanel } from '../views/ViewPanel';
import { ConfirmDialog } from './ConfirmDialog';
import { refreshBadge } from '../settings/badge';
import { ListMenu, type ListMenuAt } from './ListMenu';
import { ListBar, ListSettingsModal, type ListPanel } from './ListSettings';
import { Invitations } from '../sharing/Invitations';

/** Protected home: sidebar with views and lists, plus the open list, view or inbox processing. */
export function ListsPage({ process = false }: { process?: boolean }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { listId, kind: rawKind } = useParams();
  const kind = TASK_VIEW_KINDS.find((k) => k === rawKind) ?? null;
  const [lists, setLists] = useState<ListDto[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [deleting, setDeleting] = useState<ListDto | null>(null);
  const [busy, setBusy] = useState(false);

  const [resetCount, setResetCount] = useState(0);
  const [menu, setMenu] = useState<ListMenuAt | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  /** Modal with the people or the options of a list, open or not. */
  const [panel, setPanel] = useState<{ id: string; kind: ListPanel } | null>(null);

  useEffect(() => {
    let active = true;
    api.lists
      .list()
      .then((r) => active && setLists(r))
      .catch(() => active && setLoadFailed(true));
    return () => {
      active = false;
    };
  }, []);

  // The icon badge follows Today: refresh it when progress changes (debounced).
  const progressKey = (lists ?? []).map((l) => `${l.id}:${l.doneCount}/${l.taskCount}`).join();
  useEffect(() => {
    if (!lists) return;
    const timer = setTimeout(() => void refreshBadge(), 800);
    return () => clearTimeout(timer);
  }, [progressKey, lists]);

  const replaceList = (updated: ListDto) =>
    setLists((prev) => (prev ?? []).map((l) => (l.id === updated.id ? updated : l)));

  const onProgress = useCallback(
    (taskCount: number, doneCount: number) =>
      setLists((prev) =>
        prev
          ? prev.map((l) =>
              l.id === listId && (l.taskCount !== taskCount || l.doneCount !== doneCount)
                ? { ...l, taskCount, doneCount }
                : l,
            )
          : prev,
      ),
    [listId],
  );

  /** Saves list settings; archiving also moves children, so it reloads every list. */
  async function onListChange(updated: ListDto, refetch = false) {
    replaceList(updated);
    if (updated.archived) setPanel(null);
    if (!refetch) return;
    try {
      const fresh = await api.lists.list();
      setLists(fresh);
      if (updated.archived && updated.id === listId) {
        const next = listTree(fresh).active[0]?.list;
        void navigate(next ? `/lists/${next.id}` : '/');
      }
    } catch {
      setMessage(t('lists.actionError'));
    }
  }

  /** shared-lists: member counts changed, or a list was accepted. */
  async function reloadLists(open?: string) {
    try {
      setLists(await api.lists.list());
      if (open) void navigate(`/lists/${open}`);
    } catch {
      setMessage(t('lists.actionError'));
    }
  }

  /** shared-lists: I left a list. */
  function leftList(id: string) {
    const remaining = (lists ?? []).filter((l) => l.id !== id);
    setLists(remaining);
    setPanel(null);
    if (id !== listId) return;
    const next = listTree(remaining).active[0]?.list;
    void navigate(next ? `/lists/${next.id}` : '/');
  }

  async function restore(list: ListDto) {
    setMessage(null);
    try {
      await api.lists.update(list.id, { archived: false });
      setLists(await api.lists.list());
    } catch (error) {
      fail(error);
    }
  }

  const fail = useCallback(
    (error: unknown) =>
      setMessage(
        error instanceof ApiError && error.code === 'quota_exceeded'
          ? t('lists.quota')
          : t('lists.actionError'),
      ),
    [t],
  );

  /** Actions of the context menu, on any list (open or not). */
  async function saveFromMenu(list: ListDto, changes: UpdateListRequest) {
    setMessage(null);
    try {
      await onListChange(await api.lists.update(list.id, changes), changes.archived === true);
    } catch (error) {
      fail(error);
    }
  }

  async function resetFromMenu(list: ListDto) {
    setMessage(null);
    try {
      replaceList(await api.lists.reset(list.id));
      if (list.id === listId) setResetCount((n) => n + 1);
    } catch (error) {
      fail(error);
    }
  }

  const openMenu = (list: ListDto) => (e: MouseEvent) => {
    // The rename field keeps the browser's own menu.
    if (renamingId === list.id) return;
    e.preventDefault();
    e.stopPropagation();
    // The context-menu key has no pointer position: open it at the list.
    const box = e.currentTarget.getBoundingClientRect();
    const byKey = e.clientX === 0 && e.clientY === 0;
    setMenu({ list, x: byKey ? box.left : e.clientX, y: byKey ? box.bottom : e.clientY });
  };

  async function createList(e: FormEvent) {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    setMessage(null);
    try {
      const list = await api.lists.create(name);
      setLists((prev) => [...(prev ?? []), list]);
      setNewName('');
      setCreating(false);
      void navigate(`/lists/${list.id}`);
    } catch (error) {
      fail(error);
    }
  }

  async function renameList(e: FormEvent, id: string) {
    e.preventDefault();
    const name = renameValue.trim();
    if (!name) return;
    setMessage(null);
    try {
      const updated = await api.lists.rename(id, name);
      setLists((prev) => (prev ?? []).map((l) => (l.id === id ? updated : l)));
      setRenamingId(null);
    } catch (error) {
      fail(error);
    }
  }

  async function confirmDelete(list: ListDto) {
    setBusy(true);
    setMessage(null);
    try {
      await api.lists.remove(list.id);
      const remaining = (lists ?? []).filter((l) => l.id !== list.id);
      setLists(remaining);
      setDeleting(null);
      if (list.id === listId) void navigate(remaining[0] ? `/lists/${remaining[0].id}` : '/');
    } catch (error) {
      setDeleting(null);
      fail(error);
    } finally {
      setBusy(false);
    }
  }

  const current = lists?.find((l) => l.id === listId) ?? null;
  const panelList = lists?.find((l) => l.id === panel?.id);
  const tree = listTree(lists ?? []);
  const first = tree.active[0]?.list;
  const inbox = lists?.find((l) => l.inbox) ?? null;
  if (!listId && !kind && !process && first) {
    return <Navigate to={`/lists/${first.id}`} replace />;
  }

  const renderItem = (list: ListDto) =>
    renamingId === list.id ? (
      <form onSubmit={(e) => void renameList(e, list.id)}>
        <input
          aria-label={t('lists.renameLabel')}
          value={renameValue}
          maxLength={LIST_NAME_MAX}
          autoFocus
          onChange={(e) => setRenameValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setRenamingId(null);
          }}
        />
        <button type="submit">{t('lists.save')}</button>
        <button type="button" onClick={() => setRenamingId(null)}>
          {t('lists.cancel')}
        </button>
      </form>
    ) : (
      <>
        <Link
          to={`/lists/${list.id}`}
          title={list.name}
          aria-current={list.id === listId ? 'page' : undefined}
        >
          <span
            className="list-dot"
            style={list.color ? { background: list.color } : undefined}
            aria-hidden="true"
          />
          <span className="list-name">{list.name}</span>
          {(list.role === 'member' || list.memberCount > 0) && (
            <span
              className="shared-mark"
              aria-label={
                list.role === 'member'
                  ? t('sharing.sharedBy', { owner: list.ownerName ?? '' })
                  : t('sharing.sharedMark')
              }
              title={
                list.role === 'member'
                  ? t('sharing.sharedBy', { owner: list.ownerName ?? '' })
                  : t('sharing.sharedMark')
              }
            >
              👥
            </span>
          )}
          {list.inbox && (
            <span className="inbox-mark" aria-hidden="true" title={t('lists.inbox')}>
              📥
            </span>
          )}
        </Link>
        {list.taskCount > 0 && (
          <span
            className="list-progress"
            aria-label={t('lists.progress', {
              done: list.doneCount,
              total: list.taskCount,
            })}
          >
            {list.doneCount}/{list.taskCount}
          </span>
        )}
        <span className="list-actions">
          <button
            type="button"
            aria-label={t('lists.menu', { name: list.name })}
            title={t('lists.options')}
            aria-haspopup="menu"
            aria-expanded={menu?.list.id === list.id}
            onClick={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              setMenu({ list, x: box.left, y: box.bottom + 4 });
            }}
          >
            <EllipsisVertical size={16} aria-hidden="true" />
          </button>
        </span>
      </>
    );

  // drag-to-list: with a list open, its tasks can be dropped on any other list of the sidebar.
  const listOpen = Boolean(current && !kind && !process);
  const canDropOn = (id: string) => listOpen && id !== current?.id;

  return (
    <TaskDndProvider lists={lists ?? []} onMoved={() => void reloadLists()}>
      <section
        data-testid="task-list-home"
        aria-label={t('auth.home.label')}
        className="lists-page"
      >
        <nav aria-label={t('lists.sidebar')} className="sidebar">
          <Invitations onAccepted={(id) => void reloadLists(id)} />
          <ul className="view-links" aria-label={t('views.title')}>
            {TASK_VIEW_KINDS.map((k) => (
              <li key={k}>
                <Link to={`/views/${k}`} aria-current={k === kind ? 'page' : undefined}>
                  {t(`views.${k}`)}
                </Link>
              </li>
            ))}
          </ul>
          <h2>{t('lists.sidebar')}</h2>
          {loadFailed && <p role="alert">{t('lists.loadError')}</p>}
          <ul>
            {tree.active.map(({ list, children }) => (
              <ListDropTarget
                key={list.id}
                listId={list.id}
                disabled={!canDropOn(list.id)}
                onContextMenu={openMenu(list)}
              >
                {renderItem(list)}
                {children.length > 0 && (
                  <ul className="sublists" aria-label={t('lists.sublistsOf', { name: list.name })}>
                    {children.map((child) => (
                      <ListDropTarget
                        key={child.id}
                        listId={child.id}
                        disabled={!canDropOn(child.id)}
                        onContextMenu={openMenu(child)}
                      >
                        {renderItem(child)}
                      </ListDropTarget>
                    ))}
                  </ul>
                )}
              </ListDropTarget>
            ))}
          </ul>
          {tree.archived.length > 0 && (
            <details className="archived-lists">
              <summary>{t('lists.archived', { count: tree.archived.length })}</summary>
              <ul>
                {tree.archived.map((list) => (
                  <li key={list.id}>
                    <span className="list-name">{list.name}</span>
                    <button
                      type="button"
                      aria-label={`${t('lists.restore')}: ${list.name}`}
                      onClick={() => void restore(list)}
                    >
                      {t('lists.restore')}
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          )}
          <Link to="/tags" className="tags-link">
            {t('tagsPage.title')}
          </Link>
          <Link to="/focus" className="tags-link">
            {t('focus.title')}
          </Link>
          <Link to="/settings" className="tags-link">
            {t('settings.title')}
          </Link>
          {creating ? (
            <form onSubmit={(e) => void createList(e)}>
              <input
                aria-label={t('lists.newName')}
                value={newName}
                maxLength={LIST_NAME_MAX}
                autoFocus
                onChange={(e) => setNewName(e.target.value)}
              />
              <button type="submit">{t('lists.create')}</button>
              <button type="button" onClick={() => setCreating(false)}>
                {t('lists.cancel')}
              </button>
            </form>
          ) : (
            <button type="button" onClick={() => setCreating(true)}>
              {t('lists.new')}
            </button>
          )}
          {message && <p role="alert">{message}</p>}
        </nav>
        <div className="list-content">
          {kind ? (
            <ViewPanel key={kind} kind={kind} lists={lists ?? []} />
          ) : process ? (
            inbox && <ProcessInbox inbox={inbox} lists={lists ?? []} />
          ) : current ? (
            <>
              {current.inbox && current.taskCount > current.doneCount && (
                <Link to="/inbox/process" className="process-link">
                  {t('process.start')}
                </Link>
              )}
              <ListBar
                key={`settings-${current.id}`}
                list={current}
                onChange={replaceList}
                onReset={() => setResetCount((n) => n + 1)}
                onOpen={(kind) => setPanel({ id: current.id, kind })}
              />
              <TasksPanel
                key={`${current.id}-${resetCount}`}
                onProgress={onProgress}
                listId={current.id}
                listName={current.name}
                viewMode={current.viewMode}
                lists={lists ?? []}
                onViewModeChange={replaceList}
              />
            </>
          ) : (
            lists && lists.length === 0 && <p>{t('lists.empty')}</p>
          )}
        </div>
        {menu && (
          <ListMenu
            key={menu.list.id}
            at={menu}
            onRename={() => {
              setRenamingId(menu.list.id);
              setRenameValue(menu.list.name);
            }}
            onDelete={() => setDeleting(menu.list)}
            onReset={() => void resetFromMenu(menu.list)}
            onSave={(changes) => void saveFromMenu(menu.list, changes)}
            onPanel={(kind) => setPanel({ id: menu.list.id, kind })}
            onClose={closeMenu}
          />
        )}
        {panel && panelList && (
          <ListSettingsModal
            key={`${panel.id}-${panel.kind}`}
            panel={panel.kind}
            list={panelList}
            lists={lists ?? []}
            onChange={(updated, refetch) => void onListChange(updated, refetch)}
            onMembersChanged={() => void reloadLists()}
            onLeft={() => leftList(panelList.id)}
            onClose={() => setPanel(null)}
          />
        )}
        {deleting && (
          <ConfirmDialog
            title={t('lists.deleteTitle')}
            body={t('lists.deleteBody', { name: deleting.name })}
            confirmLabel={t('lists.deleteConfirm')}
            cancelLabel={t('lists.cancel')}
            busy={busy}
            onConfirm={() => void confirmDelete(deleting)}
            onCancel={() => setDeleting(null)}
          />
        )}
      </section>
    </TaskDndProvider>
  );
}
