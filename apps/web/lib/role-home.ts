import type { UserRole } from '@school-portal/shared';

export const ROLE_HOME: Record<UserRole, string> = {
  admin: '/admin/users',
  teacher: '/teacher/classes',
  student: '/student',
};
