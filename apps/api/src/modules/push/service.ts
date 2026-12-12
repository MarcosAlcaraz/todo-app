import { MAX_PUSH_SUBSCRIPTIONS_PER_USER, type PushSubscriptionDto } from '@todo/shared';
import type { Database } from '../../db/client.js';
import * as repo from './repository.js';

export const ENDPOINT_MAX = 2048;
const KEY_MAX = 512;
const BASE64URL = /^[A-Za-z0-9_-]+={0,2}$/;

export type PushFailure =
  { ok: false; code: 'invalid_input'; detail: string } | { ok: false; code: 'quota_exceeded' };

const invalid = (detail: string) => ({ ok: false, code: 'invalid_input', detail }) as const;

function parseEndpoint(raw: unknown): { value: string } | { problem: string } {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > ENDPOINT_MAX) {
    return { problem: `endpoint must be an https URL of at most ${ENDPOINT_MAX} characters` };
  }
  try {
    if (new URL(raw).protocol !== 'https:') throw new Error('not https');
  } catch {
    return { problem: `endpoint must be an https URL of at most ${ENDPOINT_MAX} characters` };
  }
  return { value: raw };
}

const isKey = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= KEY_MAX && BASE64URL.test(value);

const toDto = (row: repo.SubscriptionRow): PushSubscriptionDto => ({
  id: row.id,
  endpoint: row.endpoint,
  createdAt: row.createdAt.toISOString(),
});

export function createPushService({ db }: { db: Database }) {
  async function save(userId: string, input: { endpoint: unknown; keys: unknown }) {
    const endpoint = parseEndpoint(input.endpoint);
    if ('problem' in endpoint) return invalid(endpoint.problem);
    const keys = (input.keys && typeof input.keys === 'object' ? input.keys : {}) as Record<
      string,
      unknown
    >;
    if (!isKey(keys.p256dh) || !isKey(keys.auth)) {
      return invalid('keys.p256dh and keys.auth must be non-empty base64url strings');
    }

    const existing = await repo.findByEndpoint(db, endpoint.value);
    // Re-saving an endpoint already owned by the caller does not count against the quota.
    if (
      existing?.userId !== userId &&
      (await repo.countForUser(db, userId)) >= MAX_PUSH_SUBSCRIPTIONS_PER_USER
    ) {
      return { ok: false, code: 'quota_exceeded' } as const;
    }
    const row = await repo.upsert(db, {
      userId,
      endpoint: endpoint.value,
      p256dh: keys.p256dh,
      auth: keys.auth,
    });
    return { ok: true, created: !existing, subscription: toDto(row) } as const;
  }

  async function remove(userId: string, endpoint: unknown) {
    if (typeof endpoint !== 'string' || endpoint.length === 0) {
      return invalid('endpoint is required');
    }
    await repo.removeForUser(db, userId, endpoint);
    return { ok: true } as const;
  }

  return { save, remove };
}
