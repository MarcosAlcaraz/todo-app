import { execFile } from 'node:child_process';
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { AdminBackup, AdminBackupKind } from '@todo/shared';
import type { BackupConfig } from '../../config.js';

const run = promisify(execFile);

/** `todo-20261211-030000.sql.gz.enc` → id `todo-20261211-030000`. Nothing else is ever touched. */
const FILE_RE = /^(todo|prerestore)-(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})\.sql\.gz\.enc$/;
const ID_RE = /^(todo|prerestore)-\d{8}-\d{6}$/;
const SUFFIX = '.sql.gz.enc';

/** Runs the same scripts as the backup service (`scripts/backup.sh`, `scripts/restore-backup.sh`). */
export interface BackupRunner {
  /** Writes a new backup and returns its file name. */
  backup(prefix: AdminBackupKind): Promise<string>;
  /** Replaces the database contents with the given backup file (absolute path). */
  restore(file: string): Promise<void>;
}

/** PG* variables from `DATABASE_URL`, so the password travels by env, never by argv. */
function pgEnv(databaseUrl: string): Record<string, string> {
  const url = new URL(databaseUrl);
  return {
    PGHOST: url.hostname,
    PGPORT: url.port || '5432',
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: url.pathname.replace(/^\//, ''),
  };
}

export function createScriptRunner(databaseUrl: string, config: BackupConfig): BackupRunner {
  const env = {
    PATH: process.env.PATH ?? '/usr/local/bin:/usr/bin:/bin',
    TMPDIR: process.env.TMPDIR ?? '/tmp',
    ...pgEnv(databaseUrl),
    BACKUP_DIR: config.dir,
    BACKUP_ENCRYPTION_KEY: config.encryptionKey,
  };
  const timeout = 10 * 60 * 1000;
  return {
    async backup(prefix) {
      const { stdout } = await run('backup.sh', [], {
        env: { ...env, BACKUP_PREFIX: prefix },
        timeout,
      });
      const name = stdout.trim().split('\n').at(-1) ?? '';
      if (!FILE_RE.test(name)) throw new Error('backup.sh did not report the file it wrote');
      return name;
    },
    async restore(file) {
      await run('restore-backup.sh', [file], { env, timeout });
    },
  };
}

export type BackupFailure =
  | { ok: false; code: 'not_found' }
  | { ok: false; code: 'busy' }
  | { ok: false; code: 'confirmation_mismatch' };

export interface BackupsService {
  list(): Promise<AdminBackup[]>;
  create(): Promise<{ ok: true; backup: AdminBackup } | BackupFailure>;
  restore(
    id: string,
    confirm: unknown,
  ): Promise<{ ok: true; restored: string; safetyCopy: string } | BackupFailure>;
}

export interface BackupsServiceOptions {
  dir: string;
  runner: BackupRunner;
  /** Brings the restored database up to the current schema (migrations, first admin). */
  afterRestore: () => Promise<void>;
}

const toDto = (name: string, sizeBytes: number): AdminBackup | null => {
  const m = FILE_RE.exec(name);
  if (!m) return null;
  const [, kind, y, mo, d, h, mi, s] = m;
  return {
    id: name.slice(0, -SUFFIX.length),
    kind: kind as AdminBackupKind,
    createdAt: new Date(`${y}-${mo}-${d}T${h}:${mi}:${s}Z`).toISOString(),
    sizeBytes,
  };
};

/**
 * Backups for the admin panel: list the copies on the server, take one now, restore one.
 * One operation at a time; a restore first takes a `prerestore` safety copy.
 */
export function createBackupsService({
  dir,
  runner,
  afterRestore,
}: BackupsServiceOptions): BackupsService {
  let busy = false;

  async function describe(name: string): Promise<AdminBackup | null> {
    try {
      return toDto(name, (await stat(join(dir, name))).size);
    } catch {
      return null;
    }
  }

  async function list(): Promise<AdminBackup[]> {
    let names: string[];
    try {
      names = await readdir(dir);
    } catch {
      return [];
    }
    const items = await Promise.all(names.filter((n) => FILE_RE.test(n)).map(describe));
    return items
      .filter((x): x is AdminBackup => x !== null)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
  }

  async function exclusive<T>(fn: () => Promise<T>): Promise<T | BackupFailure> {
    if (busy) return { ok: false, code: 'busy' };
    busy = true;
    try {
      return await fn();
    } finally {
      busy = false;
    }
  }

  return {
    list,

    create: () =>
      exclusive(async () => {
        const name = await runner.backup('todo');
        const backup = await describe(name);
        if (!backup) throw new Error(`backup file missing after backup.sh: ${name}`);
        return { ok: true as const, backup };
      }),

    restore: (id, confirm) => {
      if (!ID_RE.test(id)) return Promise.resolve({ ok: false, code: 'not_found' } as const);
      if (confirm !== id) {
        return Promise.resolve({ ok: false, code: 'confirmation_mismatch' } as const);
      }
      return exclusive(async () => {
        const name = `${id}${SUFFIX}`;
        if (!(await describe(name))) return { ok: false as const, code: 'not_found' as const };
        const safetyCopy = await runner.backup('prerestore');
        await runner.restore(join(dir, name));
        await afterRestore();
        return { ok: true as const, restored: id, safetyCopy: safetyCopy.slice(0, -SUFFIX.length) };
      });
    },
  };
}
