import type {
  CreateTagRequest,
  SetReminderRequest,
  ListDto,
  ListResponse,
  ListsResponse,
  MoveSubtaskRequest,
  MoveTaskRequest,
  NestTaskRequest,
  PromoteSubtaskRequest,
  SubtaskDto,
  SubtaskResponse,
  SubtasksResponse,
  TagFullDto,
  TagResponse,
  TagsResponse,
  TaskDto,
  TaskResponse,
  TaskViewKind,
  TaskScheduleInput,
  Preferences,
  SessionDto,
  SessionsResponse,
  ExportFile,
  ImportResult,
  CreateFocusSessionRequest,
  FocusSessionDto,
  FocusStats,
  PreferencesResponse,
  TasksResponse,
  UpdateListRequest,
  UpdateSubtaskRequest,
  UpdateTaskRequest,
  InvitationDto,
  InvitationsResponse,
  ListMemberDto,
  ListMembersResponse,
} from '@todo/shared';
import type { ApiClient } from './api';

const id = (value: string) => encodeURIComponent(value);

/** Typed calls for lists, tasks, subtasks and tags (same routes as the web). */
export function createTodoApi({ request }: Pick<ApiClient, 'request'>) {
  return {
    lists: {
      all: () => request<ListsResponse>('GET', '/lists').then((r) => r.lists),
      create: (name: string): Promise<ListDto> =>
        request<ListResponse>('POST', '/lists', { name }).then((r) => r.list),
      rename: (listId: string, name: string): Promise<ListDto> =>
        request<ListResponse>('PATCH', `/lists/${id(listId)}`, { name }).then((r) => r.list),
      get: (listId: string): Promise<ListDto> =>
        request<ListResponse>('GET', `/lists/${id(listId)}`).then((r) => r.list),
      update: (listId: string, changes: UpdateListRequest): Promise<ListDto> =>
        request<ListResponse>('PATCH', `/lists/${id(listId)}`, changes).then((r) => r.list),
      /** Reopens every task and subtask of a reusable list. */
      reset: (listId: string): Promise<ListDto> =>
        request<ListResponse>('POST', `/lists/${id(listId)}/reset`, {}).then((r) => r.list),
      remove: (listId: string) => request<void>('DELETE', `/lists/${id(listId)}`),
      /** shared-lists: owner and accepted members (pending invitations too, for the owner). */
      members: (listId: string): Promise<ListMemberDto[]> =>
        request<ListMembersResponse>('GET', `/lists/${id(listId)}/members`).then((r) => r.members),
      /** Invites someone by exact email or username; they must accept. */
      invite: (listId: string, identifier: string): Promise<ListMemberDto> =>
        request<{ member: ListMemberDto }>('POST', `/lists/${id(listId)}/members`, {
          identifier,
        }).then((r) => r.member),
      /** The owner removes someone; with my own id, I leave the list. */
      removeMember: (listId: string, userId: string) =>
        request<void>('DELETE', `/lists/${id(listId)}/members/${id(userId)}`),
    },
    invitations: {
      all: (): Promise<InvitationDto[]> =>
        request<InvitationsResponse>('GET', '/me/invitations').then((r) => r.invitations),
      accept: (listId: string) => request<void>('POST', `/me/invitations/${id(listId)}/accept`, {}),
      decline: (listId: string) =>
        request<void>('POST', `/me/invitations/${id(listId)}/decline`, {}),
    },
    tasks: {
      /** With a non-blank `q` only matches come back; `includeCompleted` adds the done ones. */
      of: (listId: string, search?: { q?: string; includeCompleted?: boolean }) => {
        const q = search?.q?.trim();
        const params: string[] = [];
        if (q) {
          params.push(`q=${encodeURIComponent(q)}`);
          if (search?.includeCompleted) params.push('includeCompleted=true');
        }
        const query = params.length > 0 ? `?${params.join('&')}` : '';
        return request<TasksResponse>('GET', `/lists/${id(listId)}/tasks${query}`).then(
          (r) => r.tasks,
        );
      },
      get: (taskId: string): Promise<TaskDto> =>
        request<TaskResponse>('GET', `/tasks/${id(taskId)}`).then((r) => r.task),
      /** `schedule`: date, time… set at creation (quick add). */
      create: (listId: string, title: string, schedule: TaskScheduleInput = {}): Promise<TaskDto> =>
        request<TaskResponse>('POST', `/lists/${id(listId)}/tasks`, { title, ...schedule }).then(
          (r) => r.task,
        ),
      update: (taskId: string, changes: UpdateTaskRequest): Promise<TaskDto> =>
        request<TaskResponse>('PATCH', `/tasks/${id(taskId)}`, changes).then((r) => r.task),
      setTags: (taskId: string, tagIds: string[]): Promise<TaskDto> =>
        request<TaskResponse>('PUT', `/tasks/${id(taskId)}/tags`, { tagIds }).then((r) => r.task),
      remove: (taskId: string) => request<void>('DELETE', `/tasks/${id(taskId)}`),
      /** Before `beforeId` in its list, or last when null. */
      move: (taskId: string, beforeId: string | null): Promise<TaskDto> =>
        request<TaskResponse>('POST', `/tasks/${id(taskId)}/move`, {
          beforeId,
        } satisfies MoveTaskRequest).then((r) => r.task),
      /** Turns the task into a subtask; it only keeps its title and state. */
      nest: (taskId: string, input: NestTaskRequest): Promise<SubtaskDto> =>
        request<SubtaskResponse>('POST', `/tasks/${id(taskId)}/nest`, input).then((r) => r.subtask),
    },
    views: {
      /** `today`/`upcoming` need the device's day; `completed` pages with `before`. */
      get: (
        kind: TaskViewKind,
        params: { today?: string; days?: number; limit?: number; before?: string } = {},
      ): Promise<TaskDto[]> => {
        const query = Object.entries(params)
          .filter(([, value]) => value !== undefined)
          .map(([key, value]) => `${key}=${encodeURIComponent(String(value))}`)
          .join('&');
        return request<TasksResponse>('GET', `/views/${kind}${query ? `?${query}` : ''}`).then(
          (r) => r.tasks,
        );
      },
    },
    reminders: {
      /** Creates or replaces the task's single reminder; answers with the refreshed task. */
      set: (taskId: string, input: SetReminderRequest): Promise<TaskDto> =>
        request<TaskResponse>('PUT', `/tasks/${id(taskId)}/reminder`, input).then((r) => r.task),
      remove: (taskId: string) => request<void>('DELETE', `/tasks/${id(taskId)}/reminder`),
      /** Moves the reminder `minutes` from now (notification «Snooze»). */
      snooze: (taskId: string, minutes: number, timeZone: string): Promise<TaskDto> =>
        request<TaskResponse>('POST', `/tasks/${id(taskId)}/reminder/snooze`, {
          minutes,
          timeZone,
        }).then((r) => r.task),
    },
    focus: {
      log: (input: CreateFocusSessionRequest): Promise<FocusSessionDto> =>
        request<{ session: FocusSessionDto }>('POST', '/focus/sessions', input).then(
          (r) => r.session,
        ),
      stats: (today: string): Promise<FocusStats> =>
        request<{ stats: FocusStats }>(
          'GET',
          `/focus/stats?today=${encodeURIComponent(today)}`,
        ).then((r) => r.stats),
    },
    sessions: {
      list: (): Promise<SessionDto[]> =>
        request<SessionsResponse>('GET', '/me/sessions').then((r) => r.sessions),
      end: (sessionId: string) => request<void>('DELETE', `/me/sessions/${id(sessionId)}`),
      endOthers: (): Promise<number> =>
        request<{ revoked: number }>('POST', '/me/sessions/revoke-others').then((r) => r.revoked),
    },
    transfer: {
      export: (): Promise<ExportFile> => request<ExportFile>('GET', '/me/export'),
      import: (file: unknown): Promise<ImportResult> =>
        request<{ result: ImportResult }>('POST', '/me/import', file).then((r) => r.result),
    },
    preferences: {
      get: (): Promise<Preferences> =>
        request<PreferencesResponse>('GET', '/me/preferences').then((r) => r.preferences),
      update: (changes: Partial<Preferences>): Promise<Preferences> =>
        request<PreferencesResponse>('PATCH', '/me/preferences', changes).then(
          (r) => r.preferences,
        ),
    },
    subtasks: {
      of: (taskId: string): Promise<SubtaskDto[]> =>
        request<SubtasksResponse>('GET', `/tasks/${id(taskId)}/subtasks`).then((r) => r.subtasks),
      /** The subtasks of every task of a list. */
      ofList: (listId: string): Promise<SubtaskDto[]> =>
        request<SubtasksResponse>('GET', `/lists/${id(listId)}/subtasks`).then((r) => r.subtasks),
      create: (taskId: string, title: string): Promise<SubtaskDto> =>
        request<SubtaskResponse>('POST', `/tasks/${id(taskId)}/subtasks`, { title }).then(
          (r) => r.subtask,
        ),
      update: (subtaskId: string, changes: UpdateSubtaskRequest): Promise<SubtaskDto> =>
        request<SubtaskResponse>('PATCH', `/subtasks/${id(subtaskId)}`, changes).then(
          (r) => r.subtask,
        ),
      remove: (subtaskId: string) => request<void>('DELETE', `/subtasks/${id(subtaskId)}`),
      /** To a place among the subtasks of its own task or of another one of the list. */
      move: (subtaskId: string, input: MoveSubtaskRequest): Promise<SubtaskDto> =>
        request<SubtaskResponse>('POST', `/subtasks/${id(subtaskId)}/move`, input).then(
          (r) => r.subtask,
        ),
      /** Turns the subtask into a task. */
      promote: (subtaskId: string, input: PromoteSubtaskRequest): Promise<TaskDto> =>
        request<TaskResponse>('POST', `/subtasks/${id(subtaskId)}/promote`, input).then(
          (r) => r.task,
        ),
    },
    tags: {
      all: (): Promise<TagFullDto[]> => request<TagsResponse>('GET', '/tags').then((r) => r.tags),
      create: (input: CreateTagRequest): Promise<TagFullDto> =>
        request<TagResponse>('POST', '/tags', input).then((r) => r.tag),
      update: (tagId: string, changes: Partial<CreateTagRequest>): Promise<TagFullDto> =>
        request<TagResponse>('PATCH', `/tags/${id(tagId)}`, changes).then((r) => r.tag),
      remove: (tagId: string) => request<void>('DELETE', `/tags/${id(tagId)}`),
      reorder: (ids: string[]): Promise<TagFullDto[]> =>
        request<TagsResponse>('PUT', '/tags/order', { ids }).then((r) => r.tags),
      merge: (tagId: string, into: string): Promise<TagFullDto> =>
        request<TagResponse>('POST', `/tags/${id(tagId)}/merge`, { into }).then((r) => r.tag),
    },
  };
}

export type TodoApi = ReturnType<typeof createTodoApi>;
