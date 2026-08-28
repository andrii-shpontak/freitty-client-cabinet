import { describe, expect, it } from 'vitest';
import type { UserDto } from '@freitty/contracts';
import { can } from './permissions';

function user(role: UserDto['role']): UserDto {
  return {
    id: 'u1',
    email: 'sarah@northline.example',
    name: 'Sarah Mitchell',
    shortCode: 'SM',
    role,
    avatarUrl: null,
    companyName: 'Northline Distribution',
  };
}

describe('can', () => {
  it('grants both admin-only actions to an ADMIN', () => {
    expect(can(user('ADMIN'), 'addSupply')).toBe(true);
    expect(can(user('ADMIN'), 'advanceStatus')).toBe(true);
  });

  it('denies both admin-only actions to a DISPATCHER', () => {
    expect(can(user('DISPATCHER'), 'addSupply')).toBe(false);
    expect(can(user('DISPATCHER'), 'advanceStatus')).toBe(false);
  });

  it('denies everything to a signed-out visitor', () => {
    expect(can(null, 'addSupply')).toBe(false);
    expect(can(null, 'advanceStatus')).toBe(false);
  });
});
