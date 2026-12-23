import {
  addDays,
  isIsoDate,
  MAX_FOCUS_MINUTES,
  type FocusSessionDto,
  type FocusStats,
} from '@todo/shared';
import { and, desc, eq, gte, isNotNull, lte, sql } from 'drizzle-orm';
import type { FastifyPluginCallback, FastifyRequest } from 'fastify';
import type { Database } from '../../db/client.js';
import { focusSessions, tasks } from '../../db/schema.js';
import { taskVisibleTo } from '../../lib/access.js';
import type { FieldCipher } from '../../lib/crypto.js';
import { bodyOf, isUuid, sendError } from '../../lib/http.js';

/** Sessions one account may log per day (a guard, far above any real use). */
const MAX_SESSIONS_PER_DAY = 200;
const STATS_DAYS = 7;
const TOP_TASKS = 5;

/** focus-timer: `/focus/sessions` (log a finished round) and `/focus/stats`. */
export const focusPlugin: FastifyPluginCallback<{ db: Database; cipher: FieldCipher }> = (
  api,
  { db, cipher },
  done,
) => {
  const guard = { preHandler: api.authenticate };
  const userId = (request: FastifyRequest) => request.user!.id;

  api.post('/focus/sessions', guard, async (request, reply) => {
    const body = bodyOf(request);
    const owner = userId(request);
    const minutes = body.minutes;
    // Up to 8 hours (change pomodoro); the database check matches.
    if (
      !Number.isInteger(minutes) ||
      (minutes as number) < 1 ||
      (minutes as number) > MAX_FOCUS_MINUTES
    ) {
      return sendError(
        reply,
        422,
        'invalid_input',
        `minutes must be an integer 1-${MAX_FOCUS_MINUTES}`,
      );
    }
    if (!isIsoDate(body.day)) {
      return sendError(reply, 422, 'invalid_input', 'day must be YYYY-MM-DD');
    }
    let taskId: string | null = null;
    if (body.taskId !== undefined && body.taskId !== null) {
      if (!isUuid(body.taskId))
        return sendError(reply, 422, 'invalid_input', 'taskId must be a uuid');
      const [task] = await db
        .select({ id: tasks.id })
        .from(tasks)
        .where(and(eq(tasks.id, body.taskId), taskVisibleTo(owner)))
        .limit(1);
      // Someone else's task or a deleted one: same answer, never 403.
      if (!task) return sendError(reply, 404, 'not_found', 'Not found');
      taskId = task.id;
    }
    const [{ count } = { count: 0 }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(focusSessions)
      .where(and(eq(focusSessions.userId, owner), eq(focusSessions.day, body.day)));
    if (count >= MAX_SESSIONS_PER_DAY) {
      return sendError(reply, 422, 'quota_exceeded', 'Limit reached');
    }
    const [row] = await db
      .insert(focusSessions)
      .values({ userId: owner, taskId, minutes: minutes as number, day: body.day })
      .returning();
    const session: FocusSessionDto = {
      id: row!.id,
      taskId: row!.taskId,
      minutes: row!.minutes,
      day: row!.day,
      endedAt: row!.endedAt.toISOString(),
    };
    return reply.status(201).send({ session });
  });

  api.get<{ Querystring: Record<string, unknown> }>(
    '/focus/stats',
    guard,
    async (request, reply) => {
      const today = request.query.today;
      if (!isIsoDate(today))
        return sendError(reply, 422, 'invalid_input', 'today must be YYYY-MM-DD');
      const owner = userId(request);
      const from = addDays(today, -(STATS_DAYS - 1));
      const inRange = and(
        eq(focusSessions.userId, owner),
        gte(focusSessions.day, from),
        lte(focusSessions.day, today),
      );

      const perDay = await db
        .select({
          day: focusSessions.day,
          minutes: sql<number>`sum(${focusSessions.minutes})::int`,
          sessions: sql<number>`count(*)::int`,
        })
        .from(focusSessions)
        .where(inRange)
        .groupBy(focusSessions.day);
      const byDay = new Map(perDay.map((d) => [d.day, d]));

      const minutesSum = sql<number>`sum(${focusSessions.minutes})::int`;
      const perTask = await db
        .select({ taskId: focusSessions.taskId, titleEnc: tasks.titleEnc, minutes: minutesSum })
        .from(focusSessions)
        .innerJoin(tasks, eq(tasks.id, focusSessions.taskId))
        .where(and(inRange, isNotNull(focusSessions.taskId)))
        .groupBy(focusSessions.taskId, tasks.titleEnc)
        .orderBy(desc(minutesSum))
        .limit(TOP_TASKS);

      const stats: FocusStats = {
        today: {
          minutes: byDay.get(today)?.minutes ?? 0,
          sessions: byDay.get(today)?.sessions ?? 0,
        },
        days: Array.from({ length: STATS_DAYS }, (_, i) => {
          const day = addDays(from, i);
          return { day, minutes: byDay.get(day)?.minutes ?? 0 };
        }),
        tasks: perTask.flatMap((row) => {
          try {
            const title = cipher.decrypt(row.titleEnc, 'tasks', 'title', row.taskId!);
            return [{ taskId: row.taskId!, title, minutes: row.minutes }];
          } catch {
            request.log.error(
              { table: 'tasks', column: 'title', rowId: row.taskId },
              'encrypted value skipped',
            );
            return [];
          }
        }),
      };
      return { stats };
    },
  );

  done();
};
