import { describe, expect, it } from 'vitest';
import { ROLE_HOME } from '@/lib/role-home';

describe('ROLE_HOME', () => {
  it('maps each role to its landing page', () => {
    expect(ROLE_HOME.admin).toBe('/admin/users');
    expect(ROLE_HOME.teacher).toBe('/teacher/classes');
    expect(ROLE_HOME.student).toBe('/student');
  });
});
