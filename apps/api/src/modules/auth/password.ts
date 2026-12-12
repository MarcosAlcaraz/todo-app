import { readFileSync } from 'node:fs';
import { randomBytes, randomInt } from 'node:crypto';
import argon2 from 'argon2';

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;

export type PasswordProblem = 'too_short' | 'too_long' | 'too_common';

let common: Set<string> | undefined;
function commonPasswords(): Set<string> {
  common ??= new Set(
    readFileSync(new URL('./common-passwords.txt', import.meta.url), 'utf8')
      .split('\n')
      .map((line) => line.trim().toLowerCase())
      .filter(Boolean),
  );
  return common;
}

/** RN-002 / A-008: 10–128 characters and not among the 10 000 most common passwords. */
export function checkPasswordPolicy(password: string): PasswordProblem | null {
  if (password.length < PASSWORD_MIN_LENGTH) return 'too_short';
  if (password.length > PASSWORD_MAX_LENGTH) return 'too_long';
  if (commonPasswords().has(password.toLowerCase())) return 'too_common';
  return null;
}

const TEMP_LOWER = 'abcdefghijkmnopqrstuvwxyz';
const TEMP_UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const TEMP_DIGITS = '23456789';
const TEMP_ALPHABET = TEMP_LOWER + TEMP_UPPER + TEMP_DIGITS;
export const TEMP_PASSWORD_LENGTH = 16;

/** 16 random characters (no look-alikes) with a lowercase, an uppercase and a digit; passes the policy. */
export function generateTemporaryPassword(): string {
  for (;;) {
    let candidate = '';
    for (let i = 0; i < TEMP_PASSWORD_LENGTH; i++) {
      candidate += TEMP_ALPHABET[randomInt(TEMP_ALPHABET.length)];
    }
    const has = (set: string) => [...candidate].some((c) => set.includes(c));
    if (
      has(TEMP_LOWER) &&
      has(TEMP_UPPER) &&
      has(TEMP_DIGITS) &&
      checkPasswordPolicy(candidate) === null
    ) {
      return candidate;
    }
  }
}

// OWASP argon2id profile; reduced only under tests to keep them fast (design.md, Riesgos).
const options: argon2.HashOptions =
  process.env.NODE_ENV === 'test'
    ? { type: argon2.argon2id, memoryCost: 1024, timeCost: 1, parallelism: 1 }
    : { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 };

export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, options);
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

let dummyHash: Promise<string> | undefined;

/** Burns the same time as a real check, for logins of users that do not exist. */
export async function fakeVerifyPassword(password: string): Promise<void> {
  dummyHash ??= hashPassword(randomBytes(16).toString('hex'));
  await verifyPassword(await dummyHash, password);
}
