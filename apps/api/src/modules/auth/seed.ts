import type { AppConfig } from '../../config.js';
import type { Database } from '../../db/client.js';
import { checkPasswordPolicy, hashPassword } from './password.js';
import * as repo from './repository.js';
import { normalizeUsername } from './service.js';

/**
 * A-013: creates the first administrator from `ADMIN_USERNAME` / `ADMIN_PASSWORD` when no admin
 * exists. Idempotent. Throws a clear message when the credentials are unusable, so the API
 * refuses to start instead of running with no way in.
 * Returns true when it created the user.
 */
export async function seedAdmin(
  db: Database,
  config: Pick<AppConfig, 'adminUsername' | 'adminPassword'>,
  log: { info: (msg: string) => void } = { info: () => {} },
): Promise<boolean> {
  if (!config.adminUsername || !config.adminPassword) return false;
  if (await repo.adminExists(db)) return false;

  const username = normalizeUsername(config.adminUsername);
  if (!username) {
    throw new Error('ADMIN_USERNAME must be 3-32 characters: a-z, 0-9, "." or "_"');
  }
  const problem = checkPasswordPolicy(config.adminPassword);
  if (problem) throw new Error(`ADMIN_PASSWORD does not meet the password policy (${problem})`);
  if (await repo.findUserByUsername(db, username)) {
    throw new Error(`ADMIN_USERNAME "${username}" is already taken by a non-admin user`);
  }

  try {
    await repo.insertUser(db, {
      username,
      passwordHash: await hashPassword(config.adminPassword),
      role: 'admin',
    });
  } catch (error) {
    if (repo.isUniqueViolation(error)) return false; // another instance seeded first
    throw error;
  }
  log.info(`Initial administrator "${username}" created`);
  return true;
}
