import { test, expect } from '@playwright/test';

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL || 'admin@school-portal.local';
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || 'ChangeMe123!';

async function signIn(page: import('@playwright/test').Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

test.describe('Student completes coursework', () => {
  test('views enrolled classes/assignments, submits work, and sees the grade + feedback', async ({
    page,
    request,
  }) => {
    const stamp = Date.now();
    const teacherEmail = `e2e-sc-teacher-${stamp}@example.com`;
    const studentEmail = `e2e-sc-student-${stamp}@example.com`;
    const className = `E2E Coursework Class ${stamp}`;
    const assignmentTitle = `E2E Coursework Assignment ${stamp}`;
    const password = 'Password123!';

    // Fast API-driven setup: admin creates teacher + student, teacher
    // creates the class/roster/assignment. The UI-driven part of this test
    // is the Student experience itself (below).
    const adminLogin = await request.post('/api/v0/auth/login', {
      data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
    });
    expect(adminLogin.ok()).toBeTruthy();

    const teacherRes = await request.post('/api/v0/admin/users', {
      data: { role: 'teacher', name: 'SC Teacher', email: teacherEmail, password },
    });
    expect(teacherRes.ok()).toBeTruthy();

    const studentRes = await request.post('/api/v0/admin/users', {
      data: { role: 'student', name: 'SC Student', email: studentEmail, password },
    });
    const student = await studentRes.json();

    await request.post('/api/v0/auth/logout');
    const teacherLogin = await request.post('/api/v0/auth/login', {
      data: { email: teacherEmail, password },
    });
    expect(teacherLogin.ok()).toBeTruthy();

    const classRes = await request.post('/api/v0/teacher/classes', { data: { name: className } });
    const cls = await classRes.json();

    await request.post(`/api/v0/teacher/classes/${cls.id}/students`, {
      data: { studentId: student.id },
    });

    const assignmentRes = await request.post(`/api/v0/teacher/classes/${cls.id}/assignments`, {
      data: { title: assignmentTitle },
    });
    const assignment = await assignmentRes.json();

    await request.post('/api/v0/auth/logout');

    // Student signs in through the real UI and sees their class + assignment.
    await signIn(page, studentEmail, password);
    await expect(page).toHaveURL(/\/student/);
    await expect(page.getByText(className)).toBeVisible();
    await expect(page.getByText(assignmentTitle)).toBeVisible();
    await expect(page.getByText('Not submitted')).toBeVisible();

    // Student submits their work.
    await page.getByText(assignmentTitle).click();
    await page.getByLabel('Your answer').fill('My e2e coursework answer.');
    await page.getByRole('button', { name: 'Submit' }).click();
    await expect(page.getByRole('button', { name: 'Resubmit' })).toBeVisible();

    await page.goto('/student');
    await expect(page.getByText('Submitted, awaiting grade')).toBeVisible();

    // Teacher grades it (via API, already covered end-to-end by the Teacher
    // story's own UI-driven E2E spec).
    await request.post('/api/v0/auth/login', { data: { email: teacherEmail, password } });
    const submissionsRes = await request.get(`/api/v0/teacher/assignments/${assignment.id}/submissions`);
    const submissions = await submissionsRes.json();
    await request.post(`/api/v0/teacher/submissions/${submissions[0].id}/grade`, {
      data: { score: 97, feedback: 'Outstanding coursework!' },
    });
    await request.post('/api/v0/auth/logout');

    // Student sees the grade and feedback.
    await page.reload();
    await expect(page.getByText('Graded: 97/100')).toBeVisible();
    await page.getByText(assignmentTitle).click();
    await expect(page.getByText('Grade: 97/100')).toBeVisible();
    await expect(page.getByText('Outstanding coursework!')).toBeVisible();
  });
});
