import type { Database } from '../../db/client.js';
import type { FieldCipher } from '../../lib/crypto.js';
import * as taskRepo from '../tasks/repository.js';
import { createTaskService, type TaskFailure } from '../tasks/service.js';
import * as repo from './repository.js';

export type ReminderFailure =
  | { ok: false; code: 'invalid_reminder'; detail: string }
  | { ok: false; code: 'task_completed' }
  | TaskFailure;

const ISO_WITH_ZONE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/i;

const invalid = (detail: string) => ({ ok: false, code: 'invalid_reminder', detail }) as const;

function isValidTimeZone(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 100) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export function createReminderService({
  db,
  cipher,
  now = () => new Date(),
}: {
  db: Database;
  cipher: FieldCipher;
  now?: () => Date;
}) {
  const tasks = createTaskService({ db, cipher });

  /** Creates or replaces the reminder of an owned task; answers with the refreshed task. */
  async function set(
    userId: string,
    taskId: string,
    input: { remindAt: unknown; timeZone: unknown },
  ) {
    const task = await taskRepo.findTask(db, userId, taskId);
    if (!task) return { ok: false, code: 'not_found' } as const satisfies ReminderFailure;

    if (typeof input.remindAt !== 'string' || !ISO_WITH_ZONE.test(input.remindAt)) {
      return invalid('remindAt must be an ISO 8601 date-time with a zone or UTC');
    }
    const remindAt = new Date(input.remindAt);
    if (Number.isNaN(remindAt.getTime())) return invalid('remindAt is not a valid date');
    if (remindAt.getTime() <= now().getTime()) return invalid('remindAt must be in the future');
    if (!isValidTimeZone(input.timeZone)) return invalid('timeZone must be a valid IANA time zone');
    if (task.completedAt) return { ok: false, code: 'task_completed' } as const;

    await repo.upsertReminder(db, { taskId, userId, remindAt, timeZone: input.timeZone });
    return tasks.get(userId, taskId);
  }

  async function remove(userId: string, taskId: string) {
    if (!(await taskRepo.findTask(db, userId, taskId))) {
      return { ok: false, code: 'not_found' } as const satisfies ReminderFailure;
    }
    await repo.deleteReminder(db, taskId);
    return { ok: true } as const;
  }

  return { set, remove };
}
