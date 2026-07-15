import { z } from 'zod';

export const userRoleSchema = z.enum(['admin', 'teacher', 'student']);
export type UserRole = z.infer<typeof userRoleSchema>;

export const userStatusSchema = z.enum(['active', 'suspended']);
export type UserStatus = z.infer<typeof userStatusSchema>;

export const userSchema = z.object({
  id: z.string().uuid(),
  role: userRoleSchema,
  name: z.string(),
  email: z.string().email(),
  status: userStatusSchema,
  teacherGroupId: z.string().uuid().nullable(),
});
export type User = z.infer<typeof userSchema>;

export const createUserInputSchema = z.object({
  role: z.enum(['teacher', 'student']),
  name: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(8),
});
export type CreateUserInput = z.infer<typeof createUserInputSchema>;

export const updateUserInputSchema = z.object({
  name: z.string().min(1).optional(),
  email: z.string().email().optional(),
  teacherGroupId: z.string().uuid().nullable().optional(),
});
export type UpdateUserInput = z.infer<typeof updateUserInputSchema>;

export const loginInputSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});
export type LoginInput = z.infer<typeof loginInputSchema>;

export const teacherGroupSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
});
export type TeacherGroup = z.infer<typeof teacherGroupSchema>;

export const createTeacherGroupInputSchema = z.object({
  name: z.string().min(1),
});
export type CreateTeacherGroupInput = z.infer<typeof createTeacherGroupInputSchema>;

export const classSchema = z.object({
  id: z.string().uuid(),
  teacherId: z.string().uuid(),
  name: z.string(),
  description: z.string().nullable(),
});
export type Class = z.infer<typeof classSchema>;

export const createClassInputSchema = z.object({
  name: z.string().min(1),
  description: z.string().nullable().optional(),
});
export type CreateClassInput = z.infer<typeof createClassInputSchema>;

export const addStudentInputSchema = z.object({
  studentId: z.string().uuid(),
});
export type AddStudentInput = z.infer<typeof addStudentInputSchema>;

export const assignmentSchema = z.object({
  id: z.string().uuid(),
  classId: z.string().uuid(),
  title: z.string(),
  instructions: z.string().nullable(),
  publishedAt: z.string(),
});
export type Assignment = z.infer<typeof assignmentSchema>;

export const createAssignmentInputSchema = z.object({
  title: z.string().min(1),
  instructions: z.string().nullable().optional(),
});
export type CreateAssignmentInput = z.infer<typeof createAssignmentInputSchema>;

export const gradeSchema = z.object({
  score: z.number().int().min(0).max(100),
  feedback: z.string().nullable(),
  gradedAt: z.string(),
});
export type Grade = z.infer<typeof gradeSchema>;

export const createGradeInputSchema = z.object({
  score: z.number().int().min(0).max(100),
  feedback: z.string().nullable().optional(),
});
export type CreateGradeInput = z.infer<typeof createGradeInputSchema>;

export const submissionSchema = z.object({
  id: z.string().uuid(),
  assignmentId: z.string().uuid(),
  studentId: z.string().uuid(),
  body: z.string(),
  submittedAt: z.string(),
  grade: gradeSchema.nullable().optional(),
});
export type Submission = z.infer<typeof submissionSchema>;

export const createSubmissionInputSchema = z.object({
  body: z.string().min(1),
});
export type CreateSubmissionInput = z.infer<typeof createSubmissionInputSchema>;

export const chatbotAskInputSchema = z.object({
  question: z.string().min(1),
});
export type ChatbotAskInput = z.infer<typeof chatbotAskInputSchema>;
