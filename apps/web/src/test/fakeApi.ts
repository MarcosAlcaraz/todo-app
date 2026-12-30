import type {
  InvitationDto,
  ListDto,
  ListMemberDto,
  ListViewMode,
  SubtaskDto,
  TagFullDto,
  TaskDto,
} from '@todo/shared';
import { vi } from 'vitest';

const json = (status: number, body: unknown) =>
  status === 204 ? new Response(null, { status }) : new Response(JSON.stringify(body), { status });

export const testUser = {
  id: 'u1',
  username: 'ana.lopez',
  role: 'user',
  mustChangePassword: false,
  welcomeDismissed: true,
};

/** In-memory stand-in for the lists/tasks API, installed as the global `fetch`. */
export function installFakeApi(
  seed: {
    lists?: ListDto[];
    tasks?: TaskDto[];
    subtasks?: SubtaskDto[];
    tags?: TagFullDto[];
    /** shared-lists: people of each list (owner included), by list id. */
    members?: Record<string, ListMemberDto[]>;
    invitations?: InvitationDto[];
    /** shared-lists: accounts an invitation can find, by exact email or username. */
    people?: ListMemberDto[];
  } = {},
) {
  const members: Record<string, ListMemberDto[]> = seed.members ?? {};
  let invitations: InvitationDto[] = seed.invitations ?? [];
  const people: ListMemberDto[] = seed.people ?? [];
  const lists: ListDto[] = seed.lists ?? [makeList('l1', 'Tareas', 'a0')];
  const tasks: TaskDto[] = seed.tasks ?? [];
  const subtasks: SubtaskDto[] = seed.subtasks ?? [];
  const tags: TagFullDto[] = seed.tags ?? [];
  const focusSessions: unknown[] = [];
  const at = '2026-12-01T10:00:00.000Z';
  let sessions = [
    {
      id: 's1',
      kind: 'web',
      device: 'Firefox · Linux',
      createdAt: at,
      lastUsedAt: at,
      current: true,
    },
    {
      id: 's2',
      kind: 'mobile',
      device: 'Pixel 8 · Android 15',
      createdAt: at,
      lastUsedAt: at,
      current: false,
    },
  ];
  const preferences: Record<string, unknown> = {
    defaultReminderMinutes: null,
    timeZone: null,
    email: null,
  };
  let counter = 0;

  const handler = (url: string, init?: RequestInit): Response => {
    const method = init?.method ?? 'GET';
    const path = url.replace('/api/v1', '');
    const body = init?.body ? (JSON.parse(init.body as string) as Record<string, unknown>) : {};
    if (path === '/auth/session') return json(200, { user: testUser });
    if (path === '/lists' && method === 'GET') return json(200, { lists });
    if (path === '/lists' && method === 'POST') {
      const list = makeList(`l${++counter + 100}`, body.name as string, `a${lists.length}`);
      lists.push(list);
      return json(201, { list });
    }
    const listMatch = /^\/lists\/([^/]+)$/.exec(path);
    if (listMatch) {
      const idx = lists.findIndex((l) => l.id === listMatch[1]);
      if (idx < 0) return json(404, { error: 'not_found' });
      if (method === 'PATCH') {
        lists[idx] = {
          ...lists[idx]!,
          ...(body.name !== undefined && { name: body.name as string }),
          ...(body.viewMode !== undefined && { viewMode: body.viewMode as ListViewMode }),
          ...(body.color !== undefined && { color: body.color as string | null }),
          ...(body.reusable !== undefined && { reusable: body.reusable as boolean }),
          ...(body.parentId !== undefined && { parentId: body.parentId as string | null }),
          ...(body.archived !== undefined && { archived: body.archived as boolean }),
        };
        if (body.archived !== undefined) {
          lists.forEach((l, i) => {
            if (l.parentId === listMatch[1])
              lists[i] = { ...l, archived: body.archived as boolean };
          });
        }
        return json(200, { list: lists[idx] });
      }
      if (method === 'DELETE') {
        const [gone] = lists.splice(idx, 1);
        for (let i = tasks.length - 1; i >= 0; i--)
          if (tasks[i]!.listId === gone!.id) tasks.splice(i, 1);
        return json(204, null);
      }
    }
    if (path === '/focus/sessions' && method === 'POST') {
      const session = {
        id: `f${focusSessions.length + 1}`,
        endedAt: new Date().toISOString(),
        taskId: null,
        ...body,
      };
      focusSessions.push(session as never);
      return json(201, { session });
    }
    if (path.startsWith('/focus/stats')) {
      const minutes = focusSessions.reduce<number>(
        (sum, s) => sum + (s as { minutes: number }).minutes,
        0,
      );
      return json(200, {
        stats: { today: { minutes, sessions: focusSessions.length }, days: [], tasks: [] },
      });
    }
    if (path === '/me/sessions' && method === 'GET') {
      return json(200, { sessions });
    }
    const sessionMatch = /^\/me\/sessions\/([^/]+)$/.exec(path);
    if (sessionMatch && method === 'DELETE') {
      sessions = sessions.filter((s) => s.id !== sessionMatch[1]);
      return json(204, null);
    }
    if (path === '/me/import' && method === 'POST') {
      return json(201, { result: { lists: 2, tasks: 5, subtasks: 0, tags: 1, reminders: 0 } });
    }
    if (path === '/me/preferences') {
      if (method === 'PATCH') {
        if (body.email === 'taken@example.com') return json(409, { error: 'email_taken' });
        Object.assign(preferences, body);
      }
      return json(200, { preferences });
    }
    // shared-lists
    if (path === '/me/invitations' && method === 'GET') return json(200, { invitations });
    const answerMatch = /^\/me\/invitations\/([^/]+)\/(accept|decline)$/.exec(path);
    if (answerMatch && method === 'POST') {
      const found = invitations.find((i) => i.listId === answerMatch[1]);
      if (!found) return json(404, { error: 'not_found' });
      invitations = invitations.filter((i) => i !== found);
      if (answerMatch[2] === 'accept') {
        lists.push(
          makeList(found.listId, found.listName, `z${lists.length}`, {
            role: 'member',
            memberCount: 1,
            ownerName: found.invitedBy,
          }),
        );
      }
      return json(204, null);
    }
    const membersMatch = /^\/lists\/([^/]+)\/members(?:\/([^/]+))?$/.exec(path);
    if (membersMatch) {
      const listId = membersMatch[1]!;
      const people_ = (members[listId] ??= []);
      if (method === 'GET') return json(200, { members: people_ });
      if (method === 'POST') {
        const who = String(body.identifier).trim().toLowerCase();
        const person = people.find((p) => p.username === who || p.email === who);
        if (!person) return json(404, { error: 'user_not_found' });
        if (people_.some((m) => m.userId === person.userId)) {
          return json(409, { error: 'already_member' });
        }
        const member = { ...person, role: 'member' as const, status: 'pending' as const };
        people_.push(member);
        return json(201, { member });
      }
      if (method === 'DELETE') {
        members[listId] = people_.filter((m) => m.userId !== membersMatch[2]);
        return json(204, null);
      }
    }
    const viewMatch = /^\/views\/([a-z]+)/.exec(path);
    if (viewMatch && method === 'GET') {
      const query = new URL(url, 'http://fake').searchParams;
      const today = query.get('today') ?? '';
      const active = new Set(lists.filter((l) => !l.archived).map((l) => l.id));
      const mine = tasks.filter((x) => active.has(x.listId));
      const byDue = (a: TaskDto, b: TaskDto) =>
        (a.dueDate ?? '').localeCompare(b.dueDate ?? '') ||
        (a.dueTime ?? '99').localeCompare(b.dueTime ?? '99');
      if (viewMatch[1] === 'today') {
        return json(200, {
          tasks: mine
            .filter((x) => !x.completed && !x.someday && x.dueDate && x.dueDate <= today)
            .sort(byDue),
        });
      }
      if (viewMatch[1] === 'upcoming') {
        return json(200, {
          tasks: mine
            .filter((x) => !x.completed && !x.someday && x.dueDate && x.dueDate > today)
            .sort(byDue),
        });
      }
      return json(200, {
        tasks: mine
          .filter((x) => x.completed)
          .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? '')),
      });
    }
    const resetMatch = /^\/lists\/([^/]+)\/reset$/.exec(path);
    if (resetMatch && method === 'POST') {
      const list = lists.find((l) => l.id === resetMatch[1]);
      if (!list) return json(404, { error: 'not_found' });
      tasks.forEach((x, i) => {
        if (x.listId === list.id) tasks[i] = { ...x, completed: false, completedAt: null };
      });
      return json(200, { list: { ...list, doneCount: 0 } });
    }
    const tasksMatch = /^\/lists\/([^/]+)\/tasks$/.exec(path.split('?')[0]!);
    if (tasksMatch && method === 'GET') {
      const query = new URL(url, 'http://fake').searchParams;
      const norm = (v: string) => v.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
      const q = norm((query.get('q') ?? '').trim());
      const includeCompleted = query.get('includeCompleted') === 'true';
      return json(200, {
        tasks: tasks
          .filter((x) => x.listId === tasksMatch[1])
          .filter(
            (x) =>
              q === '' ||
              ((includeCompleted || !x.completed) &&
                (norm(x.title).includes(q) || norm(x.notes ?? '').includes(q))),
          ),
      });
    }
    if (tasksMatch && method === 'POST') {
      const n = ++counter;
      const task: TaskDto = {
        id: `t${n}`,
        listId: tasksMatch[1]!,
        title: body.title as string,
        notes: null,
        completed: false,
        completedAt: null,
        position: `a${String(n).padStart(3, '0')}`,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        subtaskTotal: 0,
        subtaskDone: 0,
        reminder: null,
        starred: false,
        tags: [],
        ...NO_SCHEDULE,
      };
      tasks.push(task);
      return json(201, { task });
    }
    const subsMatch = /^\/tasks\/([^/]+)\/subtasks$/.exec(path);
    if (subsMatch) {
      if (!tasks.some((x) => x.id === subsMatch[1])) return json(404, { error: 'not_found' });
      if (method === 'GET') {
        return json(200, { subtasks: subtasks.filter((s) => s.taskId === subsMatch[1]) });
      }
      if (method === 'POST') {
        const n = ++counter;
        const subtask: SubtaskDto = {
          id: `s${n}`,
          taskId: subsMatch[1]!,
          title: body.title as string,
          completed: false,
          position: `a${String(n).padStart(3, '0')}`,
          createdAt: '2026-01-01T00:00:00Z',
        };
        subtasks.push(subtask);
        return json(201, { subtask });
      }
    }
    const subMatch = /^\/subtasks\/([^/]+)$/.exec(path);
    if (subMatch) {
      const idx = subtasks.findIndex((s) => s.id === subMatch[1]);
      if (idx < 0) return json(404, { error: 'not_found' });
      if (method === 'PATCH') {
        subtasks[idx] = {
          ...subtasks[idx]!,
          ...(body.title !== undefined && { title: body.title as string }),
          ...(body.completed !== undefined && { completed: body.completed as boolean }),
        };
        return json(200, { subtask: subtasks[idx] });
      }
      if (method === 'DELETE') {
        subtasks.splice(idx, 1);
        return json(204, null);
      }
    }
    // header-subtareas-cuenta: two levels.
    const listSubsMatch = /^\/lists\/([^/]+)\/subtasks$/.exec(path);
    if (listSubsMatch) {
      const ids = tasks.filter((x) => x.listId === listSubsMatch[1]).map((x) => x.id);
      return json(200, { subtasks: subtasks.filter((s) => ids.includes(s.taskId)) });
    }
    const recount = () =>
      tasks.forEach((x, i) => {
        const own = subtasks.filter((s) => s.taskId === x.id);
        const subtaskDone = own.filter((s) => s.completed).length;
        tasks[i] = { ...x, subtaskTotal: own.length, subtaskDone };
      });
    /** Seed keys look like `a001`: a suffix on the predecessor sorts between neighbours. */
    const place = (rows: { id: string; position: string }[], beforeId: unknown) => {
      const sorted = [...rows].sort((a, b) => (a.position < b.position ? -1 : 1));
      const at = beforeId ? sorted.findIndex((r) => r.id === beforeId) : sorted.length;
      return at > 0 ? `${sorted[at - 1]!.position}V` : `0${sorted[0]?.position ?? 'V'}`;
    };
    const nestMatch = /^\/tasks\/([^/]+)\/nest$/.exec(path);
    if (nestMatch) {
      const idx = tasks.findIndex((x) => x.id === nestMatch[1]);
      const [task] = tasks.splice(idx, 1);
      const taskId = body.parentId as string;
      const siblings = subtasks.filter((s) => s.taskId === taskId);
      const subtask: SubtaskDto = {
        id: `s${++counter}`,
        taskId,
        title: task!.title,
        completed: task!.completed,
        position: place(siblings, body.beforeId),
        createdAt: '2026-01-01T00:00:00Z',
      };
      subtasks.push(subtask);
      recount();
      return json(200, { subtask });
    }
    const subActionMatch = /^\/subtasks\/([^/]+)\/(move|promote)$/.exec(path);
    if (subActionMatch) {
      const idx = subtasks.findIndex((s) => s.id === subActionMatch[1]);
      const [subtask] = subtasks.splice(idx, 1);
      if (subActionMatch[2] === 'move') {
        const taskId = body.taskId as string;
        const siblings = subtasks.filter((s) => s.taskId === taskId);
        const moved = { ...subtask!, taskId, position: place(siblings, body.beforeId) };
        subtasks.push(moved);
        recount();
        return json(200, { subtask: moved });
      }
      const parent = tasks.find((x) => x.id === subtask!.taskId)!;
      const listId = (body.listId as string | undefined) ?? parent.listId;
      const peers = tasks.filter((x) => x.listId === listId);
      const position = place(peers, body.beforeId);
      const task = { ...makeTask(`t${++counter}`, subtask!.title, position), listId };
      tasks.push(task);
      recount();
      return json(201, { task });
    }
    if (path === '/auth/change-username') {
      if (body.currentPassword !== 'correct-horse') {
        return json(401, { error: 'invalid_credentials' });
      }
      return json(200, { user: { ...testUser, username: body.username as string } });
    }
    const reminderMatch = /^\/tasks\/([^/]+)\/reminder$/.exec(path);
    if (reminderMatch) {
      const idx = tasks.findIndex((x) => x.id === reminderMatch[1]);
      if (idx < 0) return json(404, { error: 'not_found' });
      if (method === 'PUT') {
        tasks[idx] = {
          ...tasks[idx]!,
          reminder: {
            // A relative reminder: the fake resolves it to 09:00 local of the due date.
            remindAt:
              body.beforeDue !== undefined
                ? new Date(
                    new Date(`${tasks[idx]!.dueDate}T09:00`).getTime() -
                      (body.beforeDue as number) * 60_000,
                  ).toISOString()
                : (body.remindAt as string),
            timeZone: body.timeZone as string,
            status: 'pending',
            beforeDue: (body.beforeDue as number | undefined) ?? null,
          },
        };
        return json(200, { task: tasks[idx] });
      }
      if (method === 'DELETE') {
        tasks[idx] = { ...tasks[idx]!, reminder: null };
        return json(204, null);
      }
    }
    if (path === '/push/vapid-public-key' && method === 'GET') {
      return json(200, {
        publicKey:
          'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U',
      });
    }
    if (path === '/push/subscriptions' && method === 'POST') {
      return json(201, {
        subscription: {
          id: 'sub1',
          endpoint: (body as { endpoint?: string }).endpoint ?? '',
          createdAt: '2026-01-01T00:00:00Z',
        },
      });
    }
    if (path === '/tags' && method === 'GET') return json(200, { tags });
    if (path === '/tags' && method === 'POST') {
      const tag = makeTag(`g${++counter}`, body.name as string, body.color as string);
      tags.push(tag);
      return json(201, { tag });
    }
    if (path === '/tags/order' && method === 'PUT') {
      const ids = body.ids as string[];
      tags.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
      return json(200, { tags });
    }
    const mergeMatch = /^\/tags\/([^/]+)\/merge$/.exec(path);
    if (mergeMatch && method === 'POST') {
      const from = tags.findIndex((g) => g.id === mergeMatch[1]);
      const into = tags.find((g) => g.id === body.into);
      if (from < 0 || !into) return json(404, { error: 'not_found' });
      tasks.forEach((x, i) => {
        if (!x.tags.some((g) => g.id === mergeMatch[1])) return;
        const rest = x.tags.filter((g) => g.id !== mergeMatch[1] && g.id !== into.id);
        tasks[i] = { ...x, tags: [...rest, { id: into.id, name: into.name, color: into.color }] };
      });
      tags.splice(from, 1);
      into.taskCount = tasks.filter((x) => x.tags.some((g) => g.id === into.id)).length;
      return json(200, { tag: into });
    }
    const tagMatch = /^\/tags\/([^/]+)$/.exec(path);
    if (tagMatch) {
      const idx = tags.findIndex((g) => g.id === tagMatch[1]);
      if (idx < 0) return json(404, { error: 'not_found' });
      if (method === 'PATCH') {
        tags[idx] = {
          ...tags[idx]!,
          ...(body.name !== undefined && { name: body.name as string }),
          ...(body.color !== undefined && { color: body.color as string }),
        };
        return json(200, { tag: tags[idx] });
      }
      if (method === 'DELETE') {
        tags.splice(idx, 1);
        // Cascade: the tag disappears from every task, the tasks stay.
        tasks.forEach((x, i) => {
          tasks[i] = { ...x, tags: x.tags.filter((g) => g.id !== tagMatch[1]) };
        });
        return json(204, null);
      }
    }
    const setTagsMatch = /^\/tasks\/([^/]+)\/tags$/.exec(path);
    if (setTagsMatch && method === 'PUT') {
      const idx = tasks.findIndex((x) => x.id === setTagsMatch[1]);
      if (idx < 0) return json(404, { error: 'not_found' });
      const ids = body.tagIds as string[];
      const chosen = tags.filter((g) => ids.includes(g.id));
      if (chosen.length !== new Set(ids).size) return json(404, { error: 'not_found' });
      tasks[idx] = {
        ...tasks[idx]!,
        tags: chosen.map((g) => ({ id: g.id, name: g.name, color: g.color })),
      };
      return json(200, { task: tasks[idx] });
    }
    const moveMatch = /^\/tasks\/([^/]+)\/move$/.exec(path);
    if (moveMatch && method === 'POST') {
      const moved = tasks.find((x) => x.id === moveMatch[1]);
      if (!moved) return json(404, { error: 'not_found' });
      const beforeId = body.beforeId as string | null;
      const peers = tasks
        .filter((x) => x.listId === moved.listId && x.id !== moved.id)
        .sort((a, b) => (a.position < b.position ? -1 : 1));
      const at = beforeId === null ? peers.length : peers.findIndex((x) => x.id === beforeId);
      if (at < 0) return json(404, { error: 'not_found' });
      // Like the real API, only the moved row changes. Seed keys look like `a001`, so a suffix
      // on the predecessor (or a `0` prefix before the first) lands strictly between neighbours.
      const prev = peers[at - 1];
      moved.position = prev ? `${prev.position}V` : `0${peers[0]?.position ?? 'V'}`;
      return json(200, { task: moved });
    }
    const taskMatch = /^\/tasks\/([^/]+)$/.exec(path);
    if (taskMatch) {
      const idx = tasks.findIndex((x) => x.id === taskMatch[1]);
      if (idx < 0) return json(404, { error: 'not_found' });
      if (method === 'PATCH') {
        const cur = tasks[idx]!;
        let moved: Partial<TaskDto> = {};
        if (body.listId !== undefined) {
          const dest = body.listId as string;
          if (!lists.some((l) => l.id === dest)) return json(404, { error: 'not_found' });
          const last = tasks
            .filter((x) => x.listId === dest)
            .map((x) => x.position)
            .sort()
            .pop();
          moved = { listId: dest, position: `${last ?? 'a000'}V` };
        }
        tasks[idx] = {
          ...cur,
          ...moved,
          ...(body.title !== undefined && { title: body.title as string }),
          ...(body.notes !== undefined && { notes: body.notes as string | null }),
          ...(body.starred !== undefined && { starred: body.starred as boolean }),
          ...(body.dueDate !== undefined && {
            dueDate: body.dueDate as string | null,
            ...(body.dueDate === null && { dueTime: null }),
          }),
          ...(body.dueTime !== undefined && { dueTime: body.dueTime as string | null }),
          ...(body.startDate !== undefined && { startDate: body.startDate as string | null }),
          ...(body.someday !== undefined && { someday: body.someday as boolean }),
          ...(body.priority !== undefined && { priority: body.priority as TaskDto['priority'] }),
          ...(body.recurrence !== undefined && {
            recurrence: body.recurrence as TaskDto['recurrence'],
          }),
          ...(body.assigneeId !== undefined && {
            assignee:
              body.assigneeId === null
                ? null
                : {
                    id: body.assigneeId as string,
                    username:
                      Object.values(members)
                        .flat()
                        .find((m) => m.userId === body.assigneeId)?.username ?? '?',
                  },
          }),
          ...(body.completed !== undefined && {
            completed: body.completed as boolean,
            completedAt: body.completed ? '2026-01-02T00:00:00Z' : null,
          }),
        };
        return json(200, { task: tasks[idx] });
      }
      if (method === 'DELETE') {
        tasks.splice(idx, 1);
        return json(204, null);
      }
    }
    return json(404, { error: 'not_found' });
  };

  const fetchMock = vi.fn((url: string, init?: RequestInit) => Promise.resolve(handler(url, init)));
  vi.stubGlobal('fetch', fetchMock);
  return { fetchMock, lists, tasks, subtasks, tags };
}

export function makeTask(id: string, title: string, position: string, completed = false): TaskDto {
  return {
    id,
    listId: 'l1',
    title,
    notes: null,
    completed,
    completedAt: completed ? '2026-01-02T00:00:00Z' : null,
    position,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    subtaskTotal: 0,
    subtaskDone: 0,
    reminder: null,
    starred: false,
    tags: [],
    ...NO_SCHEDULE,
  };
}

/** Scheduling fields of a task with none set (task-scheduling). */
export const NO_SCHEDULE = {
  dueDate: null,
  dueTime: null,
  startDate: null,
  someday: false,
  priority: 0,
  recurrence: null,
  assignee: null,
} as const satisfies Partial<TaskDto>;

export function makeList(
  id: string,
  name: string,
  position: string,
  extra: Partial<ListDto> = {},
): ListDto {
  return {
    id,
    name,
    viewMode: 'free',
    position,
    createdAt: '2026-01-01T00:00:00Z',
    color: null,
    archived: false,
    parentId: null,
    reusable: false,
    inbox: false,
    taskCount: 0,
    doneCount: 0,
    role: 'owner',
    memberCount: 0,
    ownerName: null,
    ...extra,
  };
}

export function makeTag(
  id: string,
  name: string,
  color: string,
  extra: Partial<TagFullDto> = {},
): TagFullDto {
  return {
    id,
    name,
    color,
    createdAt: '2026-01-01T00:00:00Z',
    position: id,
    taskCount: 0,
    ...extra,
  };
}

/** The lists-plus fields of a plain list, for literal fixtures. */
export const LIST_DEFAULTS = {
  color: null,
  archived: false,
  parentId: null,
  reusable: false,
  inbox: false,
  taskCount: 0,
  doneCount: 0,
  role: 'owner',
  memberCount: 0,
  ownerName: null,
} as const;
