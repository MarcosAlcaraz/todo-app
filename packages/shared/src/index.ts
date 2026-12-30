/**
 * Shared contracts between the API, the web app and the admin panel:
 * API prefix, supported locales and (later) request/response types.
 */
import type { AccentChoice } from './brand.js';
export const API_PREFIX = '/api/v1';

export const SUPPORTED_LOCALES = ['es', 'en'] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'es';

/** Limits of lists and tasks (design.md of mvp-lists-tasks). */
export const LIST_NAME_MAX = 100;
export const TASK_TITLE_MAX = 500;
export const TASK_NOTES_MAX = 10000;
export const MAX_LISTS = 100;
export const MAX_TASKS_PER_LIST = 2000;
/** Subtasks of a task (design.md of mvp-subtasks); the title reuses TASK_TITLE_MAX. */
export const MAX_SUBTASKS_PER_TASK = 100;

/** Tags (design.md of mvp-tags-star). */
export const TAG_NAME_MAX = 50;
export const MAX_TAGS_PER_USER = 100;
export const MAX_TAGS_PER_TASK = 20;
/** Fixed palette offered by the UI; the API accepts any `#RRGGBB`. */
export const TAG_COLORS = [
  '#e53935',
  '#fb8c00',
  '#fdd835',
  '#43a047',
  '#00acc1',
  '#1e88e5',
  '#8e24aa',
  '#6d4c41',
] as const;

/** Tag as embedded in a task. */
export interface TagDto {
  id: string;
  name: string;
  /** `#RRGGBB` */
  color: string;
}

/** Tag as returned by `/tags`. */
export interface TagFullDto extends TagDto {
  createdAt: string;
  position: string;
  /** Tasks that carry the tag. */
  taskCount: number;
}

/** How a list shows its tasks: free order, grouped by tag or grouped by star. */
export type ListViewMode = 'free' | 'tag' | 'star' | 'priority' | 'due';
export const LIST_VIEW_MODES: readonly ListViewMode[] = ['free', 'tag', 'star', 'priority', 'due'];

export interface ListDto {
  id: string;
  name: string;
  viewMode: ListViewMode;
  position: string;
  createdAt: string;
  /** Palette color (`TAG_COLORS`) or null. */
  color: string | null;
  archived: boolean;
  /** Parent list (one level of sub-lists) or null. */
  parentId: string | null;
  /** A reusable list can reopen all its tasks at once. */
  reusable: boolean;
  /** The user's inbox (quick capture): cannot be deleted, archived or nested. */
  inbox: boolean;
  taskCount: number;
  doneCount: number;
  /** shared-lists: `owner` for my own lists, `member` for lists shared with me. */
  role: ListRole;
  /** People who accepted an invitation (the owner not counted); > 0 means the list is shared. */
  memberCount: number;
  /** Username of the owner; null on my own lists. */
  ownerName: string | null;
}

/** shared-lists ------------------------------------------------------------------------------ */
export type ListRole = 'owner' | 'member';
/** Accepted and pending members of a list, the owner not counted. */
export const MAX_LIST_MEMBERS = 20;
/** Invitations a user can send per hour. */
export const MAX_INVITATIONS_PER_HOUR = 30;
export const EMAIL_MAX = 254;

/** Trimmed, lower-case email; the form used for uniqueness and lookups. */
export const normalizeEmail = (value: string) => value.trim().toLowerCase();

/** Deliberately loose check (no SMTP to verify against): one `@`, a dot in the domain, no spaces. */
export function isEmail(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const email = value.trim();
  return email.length <= EMAIL_MAX && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/** A person of a shared list as its members see it. */
export interface ListMemberDto {
  userId: string;
  username: string;
  /** Only shown to people of the same list. */
  email: string | null;
  role: ListRole;
  /** `pending` rows are only listed to the owner. */
  status: 'accepted' | 'pending';
}
export interface ListMembersResponse {
  members: ListMemberDto[];
}
export interface InviteRequest {
  /** Exact email or username of someone on this server. */
  identifier: string;
}
export interface InvitationDto {
  listId: string;
  listName: string;
  invitedBy: string | null;
  createdAt: string;
}
export interface InvitationsResponse {
  invitations: InvitationDto[];
}

/** The person a task is assigned to. */
export interface AssigneeDto {
  id: string;
  username: string;
}

/** Up to two letters for an avatar: `ana.lopez` → `AL`, `marcos` → `MA`. */
export function initialsOf(username: string): string {
  const parts = username.split(/[._]+/).filter(Boolean);
  const letters =
    parts.length >= 2 ? `${parts[0]![0]}${parts[1]![0]}` : (parts[0] ?? username).slice(0, 2);
  return letters.toUpperCase();
}

/** Web Push subscriptions per user (design.md of mvp-pwa-reminders, D-013). */
export const MAX_PUSH_SUBSCRIPTIONS_PER_USER = 10;

export type ReminderStatus = 'pending' | 'sent' | 'missed' | 'cancelled';

/** Reminder of a task: UTC instant plus the IANA zone of the browser that set it. */
export interface ReminderDto {
  remindAt: string;
  timeZone: string;
  status: ReminderStatus;
  /** Minutes before the due date (moves with it); null for a fixed time. */
  beforeDue: number | null;
}

/** reminders-plus: offsets offered for relative and default reminders (minutes before due). */
export const REMINDER_OFFSETS: readonly number[] = [0, 15, 60, 1440];
export const MAX_BEFORE_DUE_MINUTES = 10080;
/** Time used for relative reminders of tasks with a date but no time. */
export const DEFAULT_DUE_TIME = '09:00';
/** Snooze choices (minutes). */
export const SNOOZE_MINUTES: readonly number[] = [10, 60, 1440];

export interface Preferences {
  /** Reminder added to tasks that get a date; null = none. */
  defaultReminderMinutes: number | null;
  /** Zone for default reminders (the device that set it). */
  timeZone: string | null;
  /** shared-lists: optional email others can invite me by; null = none. */
  email: string | null;
  /** custom-accent: app colour shared by the web and the app; null = not chosen (each keeps its own). */
  accent: AccentChoice | null;
}
export interface PreferencesResponse {
  preferences: Preferences;
}

export interface SetReminderRequest {
  /** ISO 8601 with zone or UTC; must be in the future. Omit when using `beforeDue`. */
  remindAt?: string;
  /** Minutes before the due date (needs one); the reminder then moves with the date. */
  beforeDue?: number;
  /** IANA zone, e.g. `America/Mexico_City`. */
  timeZone: string;
}

export interface PushSubscriptionRequest {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}
export interface PushSubscriptionDto {
  id: string;
  endpoint: string;
  createdAt: string;
}
export interface PushSubscriptionResponse {
  subscription: PushSubscriptionDto;
}
export interface VapidPublicKeyResponse {
  publicKey: string;
}

export interface TaskDto {
  id: string;
  listId: string;
  title: string;
  notes: string | null;
  completed: boolean;
  completedAt: string | null;
  position: string;
  createdAt: string;
  updatedAt: string;
  /** Subtasks of the task and how many are completed (`done/total` in the row). */
  subtaskTotal: number;
  subtaskDone: number;
  /** `null` when the task has no reminder row. */
  reminder: ReminderDto | null;
  /** Important mark (star). */
  starred: boolean;
  /** Assigned tags ordered by the tag's creation time. */
  tags: TagDto[];
  /** Day the task is for (`YYYY-MM-DD`, floating: no time zone). */
  dueDate: string | null;
  /** Optional time of that day (`HH:MM`); never set without `dueDate`. */
  dueTime: string | null;
  /** Day from which the task matters; before it, it waits (`YYYY-MM-DD`). */
  startDate: string | null;
  /** Parked for some day: out of Today and Upcoming even with a date. */
  someday: boolean;
  /** 0 none, 1 urgent … 4 low. */
  priority: Priority;
  /** Repeats from the due date; completing creates the next occurrence. */
  recurrence: Recurrence | null;
  /** shared-lists: person of the list the task is assigned to. */
  assignee: AssigneeDto | null;
}

/** Scheduling fields accepted when creating or updating a task (null clears). */
export interface TaskScheduleInput {
  dueDate?: string | null;
  dueTime?: string | null;
  startDate?: string | null;
  someday?: boolean;
  priority?: Priority;
  /** Needs a due date; clearing the date clears it. */
  recurrence?: Recurrence | null;
}

export interface SubtaskDto {
  id: string;
  taskId: string;
  title: string;
  completed: boolean;
  position: string;
  createdAt: string;
}

export interface ListsResponse {
  lists: ListDto[];
}
export interface ListResponse {
  list: ListDto;
}
export interface TasksResponse {
  tasks: TaskDto[];
}
export interface TaskResponse {
  task: TaskDto;
}
export interface SubtasksResponse {
  subtasks: SubtaskDto[];
}
export interface SubtaskResponse {
  subtask: SubtaskDto;
}

export interface TagsResponse {
  tags: TagFullDto[];
}
export interface TagResponse {
  tag: TagFullDto;
}
export interface CreateTagRequest {
  name: string;
  color: string;
}
export interface UpdateTagRequest {
  name?: string;
  color?: string;
}
export interface SetTaskTagsRequest {
  tagIds: string[];
}

export interface CreateListRequest {
  name: string;
}
export interface UpdateListRequest {
  name?: string;
  viewMode?: ListViewMode;
  color?: string | null;
  archived?: boolean;
  parentId?: string | null;
  reusable?: boolean;
}
/** Cross-list views: `GET /views/:kind`. */
export type TaskViewKind = 'today' | 'upcoming' | 'assigned' | 'completed';
export const TASK_VIEW_KINDS: readonly TaskViewKind[] = [
  'today',
  'upcoming',
  'assigned',
  'completed',
];
/** Days ahead shown by Upcoming. */
export const UPCOMING_DAYS = 7;

export interface MergeTagRequest {
  into: string;
}
export interface ReorderTagsRequest {
  ids: string[];
}
export interface CreateTaskRequest extends TaskScheduleInput {
  title: string;
  notes?: string | null;
}
export interface CreateSubtaskRequest {
  title: string;
}
/** Turns a task into a subtask of `parentId` (same list), before `beforeId` (null = last). */
export interface NestTaskRequest {
  parentId: string;
  beforeId: string | null;
}
/** Puts a subtask in `taskId` (its own task or another of the same list), before `beforeId`. */
export interface MoveSubtaskRequest {
  taskId: string;
  beforeId: string | null;
}
/** Turns a subtask into a task: before `beforeId` in its list, or at the end of `listId`. */
export interface PromoteSubtaskRequest {
  beforeId?: string | null;
  listId?: string;
}
export interface ChangeUsernameRequest {
  username: string;
  currentPassword: string;
}
export interface UpdateSubtaskRequest {
  title?: string;
  completed?: boolean;
}
/** `beforeId`: the task the moved one goes in front of; `null` = end of the list. */
export interface MoveTaskRequest {
  beforeId: string | null;
}
export interface UpdateTaskRequest extends TaskScheduleInput {
  title?: string;
  notes?: string | null;
  completed?: boolean;
  starred?: boolean;
  /** Moves the task to the end of another list of the user. */
  listId?: string;
  /** shared-lists: a person of the task's list, or null to unassign. */
  assigneeId?: string | null;
}

/** The signed-in account as the API returns it (`GET /me`, login): never credentials. */
export interface AuthUser {
  id: string;
  username: string;
  role: 'user' | 'admin';
  /** True after an admin reset: the account may only change its password (A-017). */
  mustChangePassword: boolean;
  welcomeDismissed: boolean;
}

export interface MeResponse {
  user: AuthUser;
}

/** Body of `POST /auth/token` (mobile login, ADR-003). */
export interface TokenRequest {
  username: string;
  password: string;
  /** Label shown in «Signed-in devices», e.g. «Pixel 8 · Android 15». */
  device?: string;
}

/** Body of `POST /auth/refresh`: a refresh token is single-use; reusing one revokes the session. */
export interface RefreshRequest {
  refreshToken: string;
}

/** Answer of `POST /auth/token` and `POST /auth/refresh`: opaque access token (15 min) + refresh. */
export interface TokenPairResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  /** Seconds until the access token expires. */
  expiresIn: number;
}

/** localStorage key where web and admin persist the user's language choice. */
export const LOCALE_STORAGE_KEY = 'todo.locale';

/** Roles an account can hold; the admin panel shows and edits them. */
export type AdminRole = 'user' | 'admin';

/** One row of the admin user list: account data only, never credentials or user content (A-020). */
export interface AdminUser {
  id: string;
  username: string;
  role: AdminRole;
  status: 'active' | 'disabled';
  /** ISO 8601 */
  createdAt: string;
  /** ISO 8601; `null` when the account never signed in. */
  lastAccessAt: string | null;
  /** shared-lists: optional email the person can be invited by. */
  email: string | null;
}

/** shared-lists: what deleting an account takes from other people (`GET /admin/users/:id/sharing`). */
export interface AdminSharingImpact {
  /** Lists of this person that others accepted. */
  sharedLists: number;
  /** Distinct people in those lists. */
  members: number;
}

/** Response of `GET /admin/users`. */
export interface AdminUserPage {
  items: AdminUser[];
  page: number;
  pageSize: number;
  total: number;
}

export const ADMIN_USERS_DEFAULT_PAGE_SIZE = 20;
export const ADMIN_USERS_MAX_PAGE_SIZE = 100;

/** `todo`: daily or on-demand copy (10 kept); `prerestore`: safety copy taken before a restore (3 kept). */
export type AdminBackupKind = 'todo' | 'prerestore';

/** One encrypted database copy on the server (`GET /admin/backups`). */
export interface AdminBackup {
  /** File name without `.sql.gz.enc`, e.g. `todo-20261211-030000`; also the restore confirmation. */
  id: string;
  kind: AdminBackupKind;
  /** ISO 8601 (UTC) */
  createdAt: string;
  sizeBytes: number;
}

function isLocale(value: unknown): value is Locale {
  return (SUPPORTED_LOCALES as readonly unknown[]).includes(value);
}

/**
 * Picks the UI language: a valid stored choice wins; otherwise the first browser
 * language starting with `en` gives `en`; anything else gives `es`.
 */
export function resolveLocale(
  stored: string | null | undefined,
  languages: readonly string[],
): Locale {
  if (isLocale(stored)) return stored;
  const first = languages.find((l) => l.toLowerCase().startsWith('en'));
  return first ? 'en' : DEFAULT_LOCALE;
}
export * from './assignment.js';
export * from './brand.js';
export * from './dates.js';
import type { Priority } from './dates.js';
import type { Recurrence } from './recurrence.js';
export * from './grouping.js';
export * from './list-tree.js';
export * from './recurrence.js';
export * from './task-drop.js';
export * from './task-title.js';
export * from './focus.js';
export * from './pomodoro.js';
export * from './transfer.js';

/** account-sessions: a signed-in device of the account. */
export interface SessionDto {
  id: string;
  kind: 'web' | 'mobile';
  /** «Firefox · Linux», «Pixel 8 · Android 15»; null when unknown. */
  device: string | null;
  createdAt: string;
  lastUsedAt: string;
  /** The session making this request. */
  current: boolean;
}
export interface SessionsResponse {
  sessions: SessionDto[];
}
