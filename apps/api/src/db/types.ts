import type { ColumnType, Generated } from 'kysely';

export type UserRole = 'admin' | 'teacher' | 'student';
export type UserStatus = 'active' | 'suspended';

export interface UsersTable {
  id: Generated<string>;
  role: UserRole;
  name: string;
  email: string;
  password_hash: string | null;
  oauth_provider: string | null;
  oauth_subject: string | null;
  status: UserStatus;
  teacher_group_id: string | null;
  created_at: ColumnType<Date, string | undefined, never>;
  updated_at: ColumnType<Date, string | undefined, string>;
}

export interface TeacherGroupsTable {
  id: Generated<string>;
  name: string;
  created_at: ColumnType<Date, string | undefined, never>;
  updated_at: ColumnType<Date, string | undefined, string>;
}

export interface ClassesTable {
  id: Generated<string>;
  teacher_id: string;
  name: string;
  description: string | null;
  created_at: ColumnType<Date, string | undefined, never>;
  updated_at: ColumnType<Date, string | undefined, string>;
}

export interface EnrollmentsTable {
  id: Generated<string>;
  class_id: string;
  student_id: string;
  created_at: ColumnType<Date, string | undefined, never>;
}

export interface AssignmentsTable {
  id: Generated<string>;
  class_id: string;
  title: string;
  instructions: string | null;
  published_at: ColumnType<Date, string | undefined, never>;
  created_at: ColumnType<Date, string | undefined, never>;
  updated_at: ColumnType<Date, string | undefined, string>;
}

export interface SubmissionsTable {
  id: Generated<string>;
  assignment_id: string;
  student_id: string;
  body: string;
  submitted_at: ColumnType<Date, string | undefined, string>;
  created_at: ColumnType<Date, string | undefined, never>;
  updated_at: ColumnType<Date, string | undefined, string>;
}

export interface GradesTable {
  id: Generated<string>;
  submission_id: string;
  score: number;
  feedback: string | null;
  graded_by: string;
  graded_at: ColumnType<Date, string | undefined, string>;
}

export interface Database {
  users: UsersTable;
  teacher_groups: TeacherGroupsTable;
  classes: ClassesTable;
  enrollments: EnrollmentsTable;
  assignments: AssignmentsTable;
  submissions: SubmissionsTable;
  grades: GradesTable;
}
