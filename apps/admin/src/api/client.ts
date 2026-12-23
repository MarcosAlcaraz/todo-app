import type {
  AdminBackup,
  AdminRole,
  AdminSharingImpact,
  AdminUser,
  AdminUserPage,
} from '@todo/shared';

export interface SessionUser {
  id: string;
  username: string;
  role: AdminRole;
  mustChangePassword: boolean;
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
  const hasBody = init?.body !== undefined;
  const res = await fetch(`/api/v1${path}`, {
    credentials: 'same-origin',
    ...init,
    headers: { ...(hasBody ? { 'Content-Type': 'application/json' } : {}), ...init?.headers },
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

const post = <T>(path: string, body: unknown = {}) =>
  request<T>(path, { method: 'POST', body: JSON.stringify(body) });

export interface ListParams {
  page: number;
  pageSize: number;
  q: string;
}

export const api = {
  /** Current admin or `null`; answers 200 when signed out, so no 401 reaches the console. */
  session: () => request<{ user: SessionUser | null }>('/auth/admin/session').then((r) => r.user),
  login: (input: { username: string; password: string }) =>
    post<{ user: SessionUser }>('/auth/admin/login', input).then((r) => r.user),
  logout: () => post<void>('/auth/admin/logout'),
  listUsers: ({ page, pageSize, q }: ListParams) => {
    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
    if (q) params.set('q', q);
    return request<AdminUserPage>(`/admin/users?${params.toString()}`);
  },
  /** The temporary password is returned once; callers must not keep it in a shared cache. */
  resetPassword: (id: string) =>
    post<{ temporaryPassword: string }>(`/admin/users/${id}/reset-password`).then(
      (r) => r.temporaryPassword,
    ),
  disable: (id: string) => post<{ user: AdminUser }>(`/admin/users/${id}/disable`),
  enable: (id: string) => post<{ user: AdminUser }>(`/admin/users/${id}/enable`),
  setRole: (id: string, role: AdminRole) =>
    post<{ user: AdminUser }>(`/admin/users/${id}/role`, { role }),
  /** shared-lists: sets or clears (null) the email others can invite the person by. */
  setEmail: (id: string, email: string | null) =>
    request<{ user: AdminUser }>(`/admin/users/${id}/email`, {
      method: 'PUT',
      body: JSON.stringify({ email }),
    }).then((r) => r.user),
  /** shared-lists: lists of the person others accepted, for the delete warning. */
  sharingImpact: (id: string) =>
    request<{ impact: AdminSharingImpact }>(`/admin/users/${id}/sharing`).then((r) => r.impact),
  deleteUser: (id: string, confirmUsername: string) =>
    request<void>(`/admin/users/${id}`, {
      method: 'DELETE',
      body: JSON.stringify({ confirmUsername }),
    }),
  listBackups: () => request<{ backups: AdminBackup[] }>('/admin/backups').then((r) => r.backups),
  createBackup: () => post<{ backup: AdminBackup }>('/admin/backups').then((r) => r.backup),
  /** Replaces every user's data with the copy; the admin session ends with it. */
  restoreBackup: (id: string, confirm: string) =>
    post<{ restored: string; safetyCopy: string }>(
      `/admin/backups/${encodeURIComponent(id)}/restore`,
      { confirm },
    ),
};
