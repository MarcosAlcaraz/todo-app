import { isAccentChoice, MAX_BEFORE_DUE_MINUTES, type Preferences } from '@todo/shared';
import { eq } from 'drizzle-orm';
import type { FastifyPluginCallback, FastifyRequest } from 'fastify';
import type { Database } from '../../db/client.js';
import { users } from '../../db/schema.js';
import type { FieldCipher } from '../../lib/crypto.js';
import { bodyOf, sendError } from '../../lib/http.js';
import { isBeforeDue } from '../reminders/relative.js';
import {
  emailColumns,
  emailTaken,
  isEmailConflict,
  parseEmail,
  readEmail,
  type EmailIndex,
} from '../sharing/email.js';

function isTimeZone(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 100) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export interface PreferencesPluginOptions {
  db: Database;
  cipher: FieldCipher;
  emailIndex: EmailIndex;
}

/**
 * `/me/preferences`: the default reminder and the zone it uses (reminders-plus), the optional
 * email others can invite me by (shared-lists) and the app colour (custom-accent).
 */
export const preferencesPlugin: FastifyPluginCallback<PreferencesPluginOptions> = (
  api,
  { db, cipher, emailIndex },
  done,
) => {
  const guard = { preHandler: api.authenticate };
  const userId = (request: FastifyRequest) => request.user!.id;

  const read = async (id: string): Promise<Preferences> => {
    const [row] = await db
      .select({
        id: users.id,
        defaultReminderMinutes: users.defaultReminderMinutes,
        timeZone: users.timeZone,
        emailEnc: users.emailEnc,
        accent: users.accent,
      })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);
    return {
      defaultReminderMinutes: row?.defaultReminderMinutes ?? null,
      timeZone: row?.timeZone ?? null,
      email: row ? readEmail(cipher, row) : null,
      accent: isAccentChoice(row?.accent) ? row.accent : null,
    };
  };

  api.get('/me/preferences', guard, async (request) => ({
    preferences: await read(userId(request)),
  }));

  api.patch('/me/preferences', guard, async (request, reply) => {
    const body = bodyOf(request);
    const set: {
      defaultReminderMinutes?: number | null;
      timeZone?: string;
      emailEnc?: string | null;
      emailHash?: string | null;
      accent?: string | null;
    } = {};
    if ('email' in body) {
      const parsed = parseEmail(body.email);
      if (!parsed.ok) return sendError(reply, 422, parsed.code, parsed.detail);
      const columns = emailColumns(cipher, emailIndex, userId(request), parsed.email);
      if (columns.emailHash && (await emailTaken(db, columns.emailHash, userId(request)))) {
        return sendError(reply, 409, 'email_taken', 'Another account uses that email');
      }
      Object.assign(set, columns);
    }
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
    if ('accent' in body) {
      if (body.accent !== null && !isAccentChoice(body.accent)) {
        return sendError(
          reply,
          422,
          'invalid_input',
          'accent must be null, a preset accent or a lowercase #rrggbb colour',
        );
      }
      set.accent = body.accent as string | null;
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
      try {
        await db
          .update(users)
          .set(set)
          .where(eq(users.id, userId(request)));
      } catch (error) {
        if (!isEmailConflict(error)) throw error;
        return sendError(reply, 409, 'email_taken', 'Another account uses that email');
      }
    }
    return { preferences: await read(userId(request)) };
  });

  done();
};
