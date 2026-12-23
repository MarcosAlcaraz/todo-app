import type { ListMemberDto } from '@todo/shared';
import { describe, expect, it } from 'vitest';
import { assignable, isShared } from './sharing';

const person = (
  username: string,
  email: string | null,
  status: ListMemberDto['status'] = 'accepted',
): ListMemberDto => ({ userId: username, username, email, role: 'member', status });

describe('shared lists on the phone', () => {
  const people = [
    person('ana', 'ana@example.com'),
    person('beto', 'Beto@Ejemplo.mx'),
    person('carla', null, 'pending'),
  ];

  it('searches accepted people by email or username, case ignored (C6.1)', () => {
    expect(assignable(people, '').map((p) => p.username)).toEqual(['ana', 'beto']);
    expect(assignable(people, 'ejemplo.MX').map((p) => p.username)).toEqual(['beto']);
    expect(assignable(people, 'an').map((p) => p.username)).toEqual(['ana']);
    expect(assignable(people, 'carla')).toEqual([]);
  });

  it('a list is shared when it has members or is someone else’s', () => {
    expect(isShared({ memberCount: 0, role: 'owner' })).toBe(false);
    expect(isShared({ memberCount: 2, role: 'owner' })).toBe(true);
    expect(isShared({ memberCount: 0, role: 'member' })).toBe(true);
  });
});
