/**
 * Drizzle schema (PostgreSQL 16). Each change adds its tables here
 * (or in sibling files re-exported from this module) and generates a
 * migration with `pnpm db:generate` into `apps/api/drizzle/`.
 * User-written text columns are stored encrypted (see ADR-004).
 */
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';

export const userRole = pgEnum('user_role', ['user', 'admin']);
export const userStatus = pgEnum('user_status', ['active', 'disabled']);
export const sessionKind = pgEnum('session_kind', ['web', 'admin', 'mobile']);
export const recurrenceUnit = pgEnum('recurrence_unit', ['day', 'week', 'month', 'year']);

/**
 * Accounts. Columns used only by later changes (must_change_password,
 * temp_password_expires_at, welcome_dismissed_at) exist now to avoid
 * regenerating the table.
 */
export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    username: text('username').notNull(),
    passwordHash: text('password_hash').notNull(),
    role: userRole('role').notNull().default('user'),
    status: userStatus('status').notNull().default('active'),
    mustChangePassword: boolean('must_change_password').notNull().default(false),
    tempPasswordExpiresAt: timestamp('temp_password_expires_at', { withTimezone: true }),
    welcomeDismissedAt: timestamp('welcome_dismissed_at', { withTimezone: true }),
    // reminders-plus: reminder added to tasks that get a date (minutes before), and the zone it uses.
    defaultReminderMinutes: integer('default_reminder_minutes'),
    timeZone: text('time_zone'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastAccessAt: timestamp('last_access_at', { withTimezone: true }),
    // shared-lists: optional email, encrypted (ADR-004) plus an HMAC blind index for lookups.
    emailEnc: text('email_enc'),
    emailHash: text('email_hash'),
    // custom-accent: app colour shared by the web and the app (preset id or #rrggbb); null = none.
    accent: text('accent'),
  },
  (t) => [
    uniqueIndex('users_username_uq').on(t.username),
    uniqueIndex('users_email_hash_uq')
      .on(t.emailHash)
      .where(sql`${t.emailHash} IS NOT NULL`),
    check('users_username_format', sql`${t.username} ~ '^[a-z0-9._]{3,32}$'`),
    check(
      'users_default_reminder_range',
      sql`${t.defaultReminderMinutes} IS NULL OR ${t.defaultReminderMinutes} BETWEEN 0 AND 10080`,
    ),
    check(
      'users_accent_format',
      sql`${t.accent} IS NULL OR ${t.accent} ~ '^([a-z]{3,16}|#[0-9a-f]{6})$'`,
    ),
  ],
);

/** Server-side sessions (web cookie, admin cookie or mobile access token). */
export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: sessionKind('kind').notNull(),
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }).notNull().defaultNow(),
    // account-sessions: when it started and a short device label («Firefox · Linux», «Pixel 8 · Android 15»).
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    device: text('device'),
  },
  (t) => [
    check('sessions_device_length', sql`${t.device} IS NULL OR char_length(${t.device}) <= 100`),
    // Lookup per request: resolve the session by the HMAC of the presented token.
    uniqueIndex('sessions_token_hash_uq').on(t.tokenHash),
    // Cascade deletes and "revoke all sessions of a user".
    index('sessions_user_id_idx').on(t.userId),
  ],
);

/** Mobile refresh tokens, rotated per family; reuse revokes the session. */
export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    familyId: uuid('family_id').notNull(),
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
  },
  (t) => [
    // Lookup on /auth/refresh by the HMAC of the presented token.
    uniqueIndex('refresh_tokens_token_hash_uq').on(t.tokenHash),
    index('refresh_tokens_session_id_idx').on(t.sessionId),
    index('refresh_tokens_family_id_idx').on(t.familyId),
  ],
);

export const listViewMode = pgEnum('list_view_mode', ['free', 'tag', 'star', 'priority', 'due']);

/** User lists. `name_enc` is encrypted (ADR-004); `position` is a fractional index. */
export const lists = pgTable(
  'lists',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    nameEnc: text('name_enc').notNull(),
    viewMode: listViewMode('view_mode').notNull().default('free'),
    position: text('position').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    // lists-plus: palette color, archive, one level of sub-lists, reusable (reset) lists.
    color: text('color'),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    parentId: uuid('parent_id').references((): AnyPgColumn => lists.id, { onDelete: 'set null' }),
    reusable: boolean('reusable').notNull().default(false),
    // views-today-upcoming: the user's inbox (quick capture); exactly one per user.
    inbox: boolean('inbox').notNull().default(false),
  },
  (t) => [
    // Lists of a user ordered by position (GET /lists).
    index('lists_user_position_idx').on(t.userId, t.position),
    uniqueIndex('lists_one_inbox_per_user')
      .on(t.userId)
      .where(sql`${t.inbox}`),
    check('lists_color_format', sql`${t.color} IS NULL OR ${t.color} ~ '^#[0-9a-fA-F]{6}$'`),
    check('lists_not_own_parent', sql`${t.parentId} IS NULL OR ${t.parentId} <> ${t.id}`),
  ],
);

/**
 * Invitations to and members of shared lists (shared-lists). The owner is `lists.user_id` and has no
 * row here. `accepted_at` null = pending invitation, which gives no access. `position` and
 * `archived_at` are the member's own sidebar order and archive.
 */
export const listMembers = pgTable(
  'list_members',
  {
    listId: uuid('list_id')
      .notNull()
      .references(() => lists.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    invitedBy: uuid('invited_by').references(() => users.id, { onDelete: 'set null' }),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    position: text('position'),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.listId, t.userId] }),
    // Lists shared with a user, and their pending invitations.
    index('list_members_user_idx').on(t.userId, t.acceptedAt),
    // Invitation rate limit (per inviter, recent rows).
    index('list_members_invited_by_idx').on(t.invitedBy, t.createdAt),
  ],
);

/**
 * Tasks. `user_id` is the creator; access goes through the list (owner or accepted member).
 * `title_enc` / `notes_enc` are encrypted (ADR-004); completing a task only sets
 * `completed_at`, never `position`.
 */
export const tasks = pgTable(
  'tasks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    listId: uuid('list_id')
      .notNull()
      .references(() => lists.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    titleEnc: text('title_enc').notNull(),
    notesEnc: text('notes_enc'),
    starred: boolean('starred').notNull().default(false),
    // Scheduling (task-scheduling): floating day + optional time, start day, someday, priority 0-4.
    // Not free text, so not encrypted (ADR-004).
    dueDate: date('due_date', { mode: 'string' }),
    dueTime: time('due_time'),
    startDate: date('start_date', { mode: 'string' }),
    someday: boolean('someday').notNull().default(false),
    priority: smallint('priority').notNull().default(0),
    // recurring-tasks: repeats from the due date; completing creates `next_task_id`.
    repeatUnit: recurrenceUnit('repeat_unit'),
    repeatInterval: smallint('repeat_interval').notNull().default(1),
    /** ISO weekdays as a bit mask (Monday = bit 0); weekly rules only. */
    repeatWeekdays: smallint('repeat_weekdays').notNull().default(0),
    nextTaskId: uuid('next_task_id').references((): AnyPgColumn => tasks.id, {
      onDelete: 'set null',
    }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    position: text('position').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    // shared-lists: one person of the list the task is assigned to.
    assigneeId: uuid('assignee_id').references((): AnyPgColumn => users.id, {
      onDelete: 'set null',
    }),
  },
  (t) => [
    // Tasks of a list in order (GET /lists/:id/tasks, append at the end).
    index('tasks_list_position_idx').on(t.listId, t.position),
    // Owner filter on every query.
    index('tasks_user_id_idx').on(t.userId),
    // Today / Upcoming views (views-today-upcoming).
    index('tasks_user_due_idx').on(t.userId, t.dueDate),
    // «Assigned to me» and Today/Upcoming of shared lists.
    index('tasks_assignee_idx')
      .on(t.assigneeId)
      .where(sql`${t.assigneeId} IS NOT NULL`),
    check('tasks_due_time_needs_date', sql`${t.dueTime} IS NULL OR ${t.dueDate} IS NOT NULL`),
    check('tasks_repeat_needs_due', sql`${t.repeatUnit} IS NULL OR ${t.dueDate} IS NOT NULL`),
    check('tasks_repeat_interval_range', sql`${t.repeatInterval} BETWEEN 1 AND 365`),
    check('tasks_priority_range', sql`${t.priority} BETWEEN 0 AND 4`),
  ],
);

/**
 * Subtasks (one level only). Deleting the task, its list or the user cascades by FK.
 * `user_id` is denormalized to filter by owner; `title_enc` is encrypted (ADR-004).
 */
export const subtasks = pgTable(
  'subtasks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    taskId: uuid('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    titleEnc: text('title_enc').notNull(),
    completed: boolean('completed').notNull().default(false),
    position: text('position').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Subtasks of a task in order (GET /tasks/:id/subtasks, append at the end).
    index('subtasks_task_position_idx').on(t.taskId, t.position),
    // Owner filter on every query.
    index('subtasks_user_id_idx').on(t.userId),
  ],
);

export const reminderStatus = pgEnum('reminder_status', ['pending', 'sent', 'missed', 'cancelled']);

/**
 * One reminder per task and person (unique `task_id, user_id`; D-006, shared-lists): in a shared
 * list each member keeps their own. Deleting the
 * task, its list or the user cascades by FK. `remind_at` is UTC, `time_zone` is the IANA zone.
 */
export const reminders = pgTable(
  'reminders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    taskId: uuid('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    remindAt: timestamp('remind_at', { withTimezone: true }).notNull(),
    timeZone: text('time_zone').notNull(),
    // reminders-plus: minutes before the due date/time; null = fixed `remind_at`.
    beforeDueMinutes: integer('before_due_minutes'),
    status: reminderStatus('status').notNull().default('pending'),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // One reminder per task and person; also the join key from tasks.
    uniqueIndex('reminders_task_user_uq').on(t.taskId, t.userId),
    check(
      'reminders_before_due_range',
      sql`${t.beforeDueMinutes} IS NULL OR ${t.beforeDueMinutes} BETWEEN 0 AND 10080`,
    ),
    // Scheduler query: pending reminders that are due.
    index('reminders_status_remind_at_idx').on(t.status, t.remindAt),
  ],
);

/** Web Push subscriptions of a user's browsers; `endpoint` is unique across users. */
export const pushSubscriptions = pgTable(
  'push_subscriptions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    endpoint: text('endpoint').notNull(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('push_subscriptions_endpoint_uq').on(t.endpoint),
    // Subscriptions of a user (send, quota count, cascade).
    index('push_subscriptions_user_id_idx').on(t.userId),
  ],
);

/**
 * User tags (available in every list of the owner). `id` is generated by the app because it
 * goes into the encryption AAD; `name_enc` is encrypted (ADR-004); `color` is `#RRGGBB`.
 */
export const tags = pgTable(
  'tags',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    nameEnc: text('name_enc').notNull(),
    color: text('color').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    // lists-plus: user-chosen order (fractional key, sorted COLLATE "C").
    position: text('position').notNull(),
  },
  (t) => [
    // Tags of a user (GET /tags, owner filter on every query).
    index('tags_user_id_idx').on(t.userId),
    index('tags_user_position_idx').on(t.userId, t.position),
    check('tags_color_format', sql`${t.color} ~ '^#[0-9a-fA-F]{6}$'`),
  ],
);

/**
 * Task ↔ tag assignments. Deleting the tag, the task, its list or the user cascades by FK;
 * deleting a tag never touches `tasks`. `user_id` is denormalized to filter by owner.
 */
export const taskTags = pgTable(
  'task_tags',
  {
    taskId: uuid('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    tagId: uuid('tag_id')
      .notNull()
      .references(() => tags.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
  },
  (t) => [
    primaryKey({ columns: [t.taskId, t.tagId] }),
    // Cascade on tag delete and "tasks with this tag" lookups (the PK covers task_id).
    index('task_tags_tag_id_idx').on(t.tagId),
  ],
);

/** Failed-login counter per normalized username (RN-005). */
export const loginThrottle = pgTable('login_throttle', {
  username: text('username').primaryKey(),
  failures: integer('failures').notNull().default(0),
  windowStartedAt: timestamp('window_started_at', { withTimezone: true }).notNull().defaultNow(),
  lockedUntil: timestamp('locked_until', { withTimezone: true }),
});

/** focus-timer: finished focus rounds, for the daily total and per-task time. */
export const focusSessions = pgTable(
  'focus_sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    // The task survives without its history: deleting it keeps the minutes, unattributed.
    taskId: uuid('task_id').references(() => tasks.id, { onDelete: 'set null' }),
    minutes: integer('minutes').notNull(),
    // The client's local calendar day (like due dates, a floating date).
    day: date('day', { mode: 'string' }).notNull(),
    endedAt: timestamp('ended_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('focus_sessions_user_day_idx').on(t.userId, t.day),
    check('focus_sessions_minutes_range', sql`${t.minutes} BETWEEN 1 AND 480`),
  ],
);
