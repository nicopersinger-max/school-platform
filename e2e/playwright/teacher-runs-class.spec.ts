import { test, expect } from '@playwright/test';
import pg from 'pg';

const { Pool } = pg;

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL || 'admin@school-portal.local';
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || 'ChangeMe123!';

async function signIn(page: import('@playwright/test').Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

test.describe('Teacher runs classes, assignments, and grading', () => {
  test('creates a class, adds a student, publishes an assignment, and grades a submission', async ({
    page,
  }) => {
    const stamp = Date.now();
    const teacherEmail = `e2e-cls-teacher-${stamp}@example.com`;
    const teacherName = `E2E Class Teacher ${stamp}`;
    const studentEmail = `e2e-cls-student-${stamp}@example.com`;
    const studentName = `E2E Class Student ${stamp}`;
    const className = `E2E Class ${stamp}`;
    const assignmentTitle = `E2E Assignment ${stamp}`;

    // Admin creates the teacher and student for this test.
    await signIn(page, ADMIN_EMAIL, ADMIN_PASSWORD);
    await page.goto('/admin/users');

    for (const [role, name, email] of [
      ['teacher', teacherName, teacherEmail],
      ['student', studentName, studentEmail],
    ] as const) {
      await page.getByRole('button', { name: 'New user' }).click();
      await page.getByLabel('Role').selectOption(role);
      await page.getByLabel('Name').fill(name);
      await page.getByLabel('Email').fill(email);
      await page.getByLabel('Password').fill('Password123!');
      await page.getByRole('button', { name: 'Create' }).click();
      await expect(page.getByText(name)).toBeVisible();
    }

    // Teacher creates a class and adds the student.
    await page.context().clearCookies();
    await signIn(page, teacherEmail, 'Password123!');
    await expect(page).toHaveURL(/\/teacher\/classes/);

    await page.getByRole('button', { name: 'New class' }).click();
    await page.getByLabel('Name').fill(className);
    await page.getByRole('button', { name: 'Create' }).click();
    await page.getByText(className).click();

    await page.getByLabel('Add student').selectOption({ label: `${studentName} (${studentEmail})` });
    await page.getByRole('button', { name: 'Add' }).click();
    await expect(page.getByText(studentName)).toBeVisible();

    // Publish an assignment (immediate, no draft state).
    await page.getByLabel('Title').fill(assignmentTitle);
    await page.getByRole('button', { name: 'Publish assignment' }).click();
    await expect(page.getByRole('link', { name: assignmentTitle })).toBeVisible();

    // Seed a submission directly (submitting is the Student story, US3) so
    // this story's grading step can be exercised end-to-end.
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const assignmentRow = await pool.query('select id from assignments where title = $1', [assignmentTitle]);
    const studentRow = await pool.query('select id from users where email = $1', [studentEmail]);
    await pool.query(
      'insert into submissions (assignment_id, student_id, body) values ($1, $2, $3)',
      [assignmentRow.rows[0].id, studentRow.rows[0].id, 'My e2e submission text']
    );
    await pool.end();

    // Grade the submission.
    await page.getByRole('link', { name: assignmentTitle }).click();
    await expect(page.getByText(studentName)).toBeVisible();
    await expect(page.getByText('My e2e submission text')).toBeVisible();
    await page.getByLabel('Score (0-100)').fill('95');
    await page.getByLabel('Feedback').fill('Excellent e2e work!');
    await page.getByRole('button', { name: 'Grade' }).click();
    await expect(page.getByRole('button', { name: 'Update grade' })).toBeVisible();
  });
});
