import type { User } from '@school-portal/shared';
import type { UserRole, UserStatus } from '../db/types.js';

export interface UserRow {
  id: string;
  role: UserRole;
  name: string;
  email: string;
  status: UserStatus;
  teacher_group_id: string | null;
}

export function toPublicUser(row: UserRow): User {
  return {
    id: row.id,
    role: row.role,
    name: row.name,
    email: row.email,
    status: row.status,
    teacherGroupId: row.teacher_group_id,
  };
}
