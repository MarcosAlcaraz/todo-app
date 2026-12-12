import { MAX_BEFORE_DUE_MINUTES, type Preferences } from '@todo/shared';
import { eq } from 'drizzle-orm';
import type { FastifyPluginCallback, FastifyRequest } from 'fastify';
import type { Database } from '../../db/client.js';
import { users } from '../../db/schema.js';
import { bodyOf, sendError } from '../../lib/http.js';
import { isBeforeDue } from '../reminders/relative.js';

function isTimeZone(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 100) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** `/me/preferences` (reminders-plus): the default reminder and the zone it uses. */
export const preferencesPlugin: FastifyPluginCallback<{ db: Database }> = (api, { db }, done) => {
  const guard = { preHandler: api.authenticate };
  const userId = (request: FastifyRequest) => request.user!.id;

  const read = async (id: string): Promise<Preferences> => {
    const [row] = await db
      .select({ defaultReminderMinutes: users.defaultReminderMinutes, timeZone: users.timeZone })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);
    return {
      defaultReminderMinutes: row?.defaultReminderMinutes ?? null,
      timeZone: row?.timeZone ?? null,
    };
  };

  api.get('/me/preferences', guard, async (request) => ({
    preferences: await read(userId(request)),
  }));

  api.patch('/me/preferences', guard, async (request, reply) => {
    const body = bodyOf(request);
    const set: { defaultReminderMinutes?: number | null; timeZone?: string } = {};
    if ('defaultReminderMinutes' in body) {
      const value = body.defaultReminderMinutes;
      if (value !== null && !isBeforeDue(value)) {
        return sendError(
          reply,
          422,
          'invalid_input',
          `defaultReminderMinutes must be null or 0-${MAX_BEFORE_DUE_MINUTES}`,
        );
      }
      set.defaultReminderMinutes = value as number | null;
    }
    if ('timeZone' in body) {
      if (!isTimeZone(body.timeZone)) {
        return sendError(reply, 422, 'invalid_input', 'timeZone must be a valid IANA time zone');
      }
      set.timeZone = body.timeZone;
    }
    if (set.defaultReminderMinutes != null && !set.timeZone) {
      const current = await read(userId(request));
      if (!current.timeZone) {
        return sendError(reply, 422, 'invalid_input', 'a default reminder needs a timeZone');
      }
    }
    if (Object.keys(set).length > 0) {
      await db
        .update(users)
        .set(set)
        .where(eq(users.id, userId(request)));
    }
    return { preferences: await read(userId(request)) };
  });

  done();
};
