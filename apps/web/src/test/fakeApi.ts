import type { ListDto, ListViewMode, SubtaskDto, TagFullDto, TaskDto } from '@todo/shared';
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
  seed: { lists?: ListDto[]; tasks?: TaskDto[]; subtasks?: SubtaskDto[]; tags?: TagFullDto[] } = {},
) {
  const lists: ListDto[] = seed.lists ?? [
    {
      id: 'l1',
      name: 'Tareas',
      viewMode: 'free',
      position: 'a0',
      createdAt: '2026-01-01T00:00:00Z',
    },
  ];
  const tasks: TaskDto[] = seed.tasks ?? [];
  const subtasks: SubtaskDto[] = seed.subtasks ?? [];
  const tags: TagFullDto[] = seed.tags ?? [];
  let counter = 0;

  const handler = (url: string, init?: RequestInit): Response => {
    const method = init?.method ?? 'GET';
    const path = url.replace('/api/v1', '');
    const body = init?.body ? (JSON.parse(init.body as string) as Record<string, unknown>) : {};
    if (path === '/auth/session') return json(200, { user: testUser });
    if (path === '/lists' && method === 'GET') return json(200, { lists });
    if (path === '/lists' && method === 'POST') {
      const list: ListDto = {
        id: `l${++counter + 100}`,
        name: body.name as string,
        viewMode: 'free',
        position: `a${lists.length}`,
        createdAt: '2026-01-01T00:00:00Z',
      };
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
        };
        return json(200, { list: lists[idx] });
      }
      if (method === 'DELETE') {
        const [gone] = lists.splice(idx, 1);
        for (let i = tasks.length - 1; i >= 0; i--)
          if (tasks[i]!.listId === gone!.id) tasks.splice(i, 1);
        return json(204, null);
      }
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
    const reminderMatch = /^\/tasks\/([^/]+)\/reminder$/.exec(path);
    if (reminderMatch) {
      const idx = tasks.findIndex((x) => x.id === reminderMatch[1]);
      if (idx < 0) return json(404, { error: 'not_found' });
      if (method === 'PUT') {
        tasks[idx] = {
          ...tasks[idx]!,
          reminder: {
            remindAt: body.remindAt as string,
            timeZone: body.timeZone as string,
            status: 'pending',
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
      const tag: TagFullDto = {
        id: `g${++counter}`,
        name: body.name as string,
        color: body.color as string,
        createdAt: '2026-01-01T00:00:00Z',
      };
      tags.push(tag);
      return json(201, { tag });
    }
    const tagMatch = /^\/tags\/([^/]+)$/.exec(path);
    if (tagMatch) {
      const idx = tags.findIndex((g) => g.id === tagMatch[1]);
      if (idx < 0) return json(404, { error: 'not_found' });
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
  };
}
