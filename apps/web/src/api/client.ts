import type {
  ListDto,
  ListResponse,
  ListsResponse,
  ListViewMode,
  MoveTaskRequest,
  PushSubscriptionRequest,
  PushSubscriptionResponse,
  SetReminderRequest,
  SubtaskDto,
  SubtaskResponse,
  SubtasksResponse,
  CreateTagRequest,
  TagFullDto,
  TagResponse,
  TagsResponse,
  TaskDto,
  TaskResponse,
  TasksResponse,
  UpdateSubtaskRequest,
  NestTaskRequest,
  MoveSubtaskRequest,
  PromoteSubtaskRequest,
  ChangeUsernameRequest,
  UpdateTaskRequest,
  TaskViewKind,
  Preferences,
  SessionDto,
  SessionsResponse,
  ExportFormat,
  ImportResult,
  CreateFocusSessionRequest,
  FocusSessionDto,
  FocusStats,
  PreferencesResponse,
  UpdateListRequest,
  ReorderTagsRequest,
  MergeTagRequest,
  VapidPublicKeyResponse,
  InvitationDto,
  InvitationsResponse,
  ListMemberDto,
  ListMembersResponse,
} from '@todo/shared';

export interface ApiUser {
  id: string;
  username: string;
  role: 'user' | 'admin';
  /** True after an admin reset: the account may only change its password. */
  mustChangePassword: boolean;
  welcomeDismissed: boolean;
}

/** Error carrying the HTTP status and the API's machine-readable `error` code. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
    this.name = 'ApiError';
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  // Content-Type only with a body: Fastify rejects an empty JSON body (FST_ERR_CTP_EMPTY_JSON_BODY),
  // which would break DELETE requests.
  const headers = new Headers(init?.headers);
  if (init?.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(`/api/v1${path}`, {
    credentials: 'same-origin',
    ...init,
    headers,
  });
  if (!res.ok) {
    let code = 'unknown';
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) code = body.error;
    } catch {
      // Non-JSON error body: keep the generic code.
    }
    throw new ApiError(res.status, code);
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

const post = <T>(path: string, body: unknown) =>
  request<T>(path, { method: 'POST', body: JSON.stringify(body) });

const patch = <T>(path: string, body: unknown) =>
  request<T>(path, { method: 'PATCH', body: JSON.stringify(body) });

export interface Credentials {
  username: string;
  password: string;
}

export const api = {
  register: (input: Credentials & { turnstileToken?: string }) =>
    post<{ user: ApiUser }>('/auth/register', input).then((r) => r.user),
  login: (input: Credentials) => post<{ user: ApiUser }>('/auth/login', input).then((r) => r.user),
  changePassword: (input: { currentPassword: string; newPassword: string }) =>
    post<void>('/auth/change-password', input),
  changeUsername: (input: ChangeUsernameRequest) =>
    post<{ user: ApiUser }>('/auth/change-username', input).then((r) => r.user),
  logout: () => post<void>('/auth/logout', {}),
  dismissWelcome: () => post<{ user: ApiUser }>('/me/welcome/dismiss', {}).then((r) => r.user),
  me: () => request<{ user: ApiUser }>('/me').then((r) => r.user),
  /** Current user or `null`; answers 200 when signed out, so no 401 reaches the console. */
  session: () => request<{ user: ApiUser | null }>('/auth/session').then((r) => r.user),
  lists: {
    list: () => request<ListsResponse>('/lists').then((r) => r.lists),
    create: (name: string): Promise<ListDto> =>
      post<ListResponse>('/lists', { name }).then((r) => r.list),
    rename: (id: string, name: string): Promise<ListDto> =>
      patch<ListResponse>(`/lists/${id}`, { name }).then((r) => r.list),
    setViewMode: (id: string, viewMode: ListViewMode): Promise<ListDto> =>
      patch<ListResponse>(`/lists/${id}`, { viewMode }).then((r) => r.list),
    update: (id: string, changes: UpdateListRequest): Promise<ListDto> =>
      patch<ListResponse>(`/lists/${id}`, changes).then((r) => r.list),
    /** Reopens every task and subtask of a reusable list. */
    reset: (id: string): Promise<ListDto> =>
      post<ListResponse>(`/lists/${id}/reset`, {}).then((r) => r.list),
    remove: (id: string) => request<void>(`/lists/${id}`, { method: 'DELETE' }),
    /** shared-lists: owner and accepted members (pending invitations too, for the owner). */
    members: (id: string): Promise<ListMemberDto[]> =>
      request<ListMembersResponse>(`/lists/${id}/members`).then((r) => r.members),
    /** Invites someone by exact email or username; they must accept. */
    invite: (id: string, identifier: string): Promise<ListMemberDto> =>
      post<{ member: ListMemberDto }>(`/lists/${id}/members`, { identifier }).then((r) => r.member),
    /** The owner removes someone or cancels an invitation; with my own id, I leave the list. */
    removeMember: (id: string, userId: string) =>
      request<void>(`/lists/${id}/members/${userId}`, { method: 'DELETE' }),
  },
  invitations: {
    list: (): Promise<InvitationDto[]> =>
      request<InvitationsResponse>('/me/invitations').then((r) => r.invitations),
    accept: (listId: string) => post<void>(`/me/invitations/${listId}/accept`, {}),
    decline: (listId: string) => post<void>(`/me/invitations/${listId}/decline`, {}),
  },
  tasks: {
    /** With a non-blank `q` the API returns only matches; `includeCompleted` adds the done ones. */
    list: (listId: string, opts?: { q?: string; includeCompleted?: boolean }) => {
      const q = opts?.q?.trim();
      const params = new URLSearchParams();
      if (q) {
        params.set('q', q);
        if (opts?.includeCompleted) params.set('includeCompleted', 'true');
      }
      const query = params.size > 0 ? `?${params}` : '';
      return request<TasksResponse>(`/lists/${listId}/tasks${query}`).then((r) => r.tasks);
    },
    create: (listId: string, title: string): Promise<TaskDto> =>
      post<TaskResponse>(`/lists/${listId}/tasks`, { title }).then((r) => r.task),
    update: (id: string, changes: UpdateTaskRequest): Promise<TaskDto> =>
      patch<TaskResponse>(`/tasks/${id}`, changes).then((r) => r.task),
    /** `keepalive`: a delete committed while the page closes (undo notice) still reaches the API. */
    remove: (id: string) => request<void>(`/tasks/${id}`, { method: 'DELETE', keepalive: true }),
    get: (id: string): Promise<TaskDto> =>
      request<TaskResponse>(`/tasks/${encodeURIComponent(id)}`).then((r) => r.task),
    /** Puts the task in front of `beforeId` (`null` = end of the list); only its position changes. */
    move: (id: string, beforeId: string | null): Promise<TaskDto> =>
      post<TaskResponse>(`/tasks/${id}/move`, { beforeId } satisfies MoveTaskRequest).then(
        (r) => r.task,
      ),
    setTags: (id: string, tagIds: string[]): Promise<TaskDto> =>
      request<TaskResponse>(`/tasks/${id}/tags`, {
        method: 'PUT',
        body: JSON.stringify({ tagIds }),
      }).then((r) => r.task),
  },
  views: {
    /** `today`/`upcoming` need the device's day; `completed` pages with `before`. */
    get: (
      kind: TaskViewKind,
      params: { today?: string; days?: number; limit?: number; before?: string } = {},
    ): Promise<TaskDto[]> => {
      const query = new URLSearchParams();
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined) query.set(key, String(value));
      }
      const qs = query.size > 0 ? `?${query}` : '';
      return request<TasksResponse>(`/views/${kind}${qs}`).then((r) => r.tasks);
    },
  },
  tags: {
    list: (): Promise<TagFullDto[]> => request<TagsResponse>('/tags').then((r) => r.tags),
    create: (input: CreateTagRequest): Promise<TagFullDto> =>
      post<TagResponse>('/tags', input).then((r) => r.tag),
    update: (id: string, changes: Partial<CreateTagRequest>): Promise<TagFullDto> =>
      patch<TagResponse>(`/tags/${id}`, changes).then((r) => r.tag),
    remove: (id: string) => request<void>(`/tags/${id}`, { method: 'DELETE' }),
    reorder: (ids: string[]): Promise<TagFullDto[]> =>
      request<TagsResponse>('/tags/order', {
        method: 'PUT',
        body: JSON.stringify({ ids } satisfies ReorderTagsRequest),
      }).then((r) => r.tags),
    merge: (id: string, into: string): Promise<TagFullDto> =>
      post<TagResponse>(`/tags/${id}/merge`, { into } satisfies MergeTagRequest).then((r) => r.tag),
  },
  reminders: {
    /** Creates or replaces the task's single reminder; answers with the refreshed task. */
    set: (taskId: string, input: SetReminderRequest): Promise<TaskDto> =>
      request<TaskResponse>(`/tasks/${taskId}/reminder`, {
        method: 'PUT',
        body: JSON.stringify(input),
      }).then((r) => r.task),
    remove: (taskId: string) => request<void>(`/tasks/${taskId}/reminder`, { method: 'DELETE' }),
  },
  focus: {
    log: (input: CreateFocusSessionRequest): Promise<FocusSessionDto> =>
      post<{ session: FocusSessionDto }>('/focus/sessions', input).then((r) => r.session),
    stats: (today: string): Promise<FocusStats> =>
      request<{ stats: FocusStats }>(`/focus/stats?today=${encodeURIComponent(today)}`).then(
        (r) => r.stats,
      ),
  },
  sessions: {
    list: (): Promise<SessionDto[]> =>
      request<SessionsResponse>('/me/sessions').then((r) => r.sessions),
    end: (id: string) =>
      request<void>(`/me/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    endOthers: (): Promise<number> =>
      post<{ revoked: number }>('/me/sessions/revoke-others', {}).then((r) => r.revoked),
  },
  transfer: {
    /** The backup as a file to save (JSON to import later, or CSV for spreadsheets). */
    download: async (format: ExportFormat): Promise<Blob> => {
      const res = await fetch(`/api/v1/me/export?format=${format}`, { credentials: 'same-origin' });
      if (!res.ok) throw new ApiError(res.status, 'unknown');
      return res.blob();
    },
    import: (file: unknown): Promise<ImportResult> =>
      post<{ result: ImportResult }>('/me/import', file).then((r) => r.result),
  },
  preferences: {
    get: (): Promise<Preferences> =>
      request<PreferencesResponse>('/me/preferences').then((r) => r.preferences),
    update: (changes: Partial<Preferences>): Promise<Preferences> =>
      patch<PreferencesResponse>('/me/preferences', changes).then((r) => r.preferences),
  },
  push: {
    publicKey: () =>
      request<VapidPublicKeyResponse>('/push/vapid-public-key').then((r) => r.publicKey),
    subscribe: (input: PushSubscriptionRequest) =>
      post<PushSubscriptionResponse>('/push/subscriptions', input).then((r) => r.subscription),
  },
  subtasks: {
    list: (taskId: string) =>
      request<SubtasksResponse>(`/tasks/${taskId}/subtasks`).then((r) => r.subtasks),
    /** Subtasks of every task of a list. */
    ofList: (listId: string) =>
      request<SubtasksResponse>(`/lists/${listId}/subtasks`).then((r) => r.subtasks),
    /** Turns a task into a subtask; only its title and state survive. */
    nest: (taskId: string, input: NestTaskRequest): Promise<SubtaskDto> =>
      post<SubtaskResponse>(`/tasks/${taskId}/nest`, input).then((r) => r.subtask),
    move: (id: string, input: MoveSubtaskRequest): Promise<SubtaskDto> =>
      post<SubtaskResponse>(`/subtasks/${id}/move`, input).then((r) => r.subtask),
    /** Turns a subtask into a task. */
    promote: (id: string, input: PromoteSubtaskRequest): Promise<TaskDto> =>
      post<TaskResponse>(`/subtasks/${id}/promote`, input).then((r) => r.task),
    create: (taskId: string, title: string): Promise<SubtaskDto> =>
      post<SubtaskResponse>(`/tasks/${taskId}/subtasks`, { title }).then((r) => r.subtask),
    update: (id: string, changes: UpdateSubtaskRequest): Promise<SubtaskDto> =>
      patch<SubtaskResponse>(`/subtasks/${id}`, changes).then((r) => r.subtask),
    remove: (id: string) => request<void>(`/subtasks/${id}`, { method: 'DELETE' }),
  },
};
