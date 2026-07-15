import { test, expect } from '@playwright/test';

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL || 'admin@school-portal.local';
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || 'ChangeMe123!';

async function signIn(page: import('@playwright/test').Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

test.describe('Admin manages accounts and teacher groups', () => {
  test('creates a teacher/student, manages a teacher group, and suspends/unsuspends an account', async ({
    page,
  }) => {
    const stamp = Date.now();
    const teacherName = `E2E Teacher ${stamp}`;
    const teacherEmail = `e2e-teacher-${stamp}@example.com`;
    const groupName = `E2E Group ${stamp}`;

    await signIn(page, ADMIN_EMAIL, ADMIN_PASSWORD);
    await expect(page).toHaveURL(/\/admin\/users/);

    // Teacher group CRUD (FR-003)
    await page.goto('/admin/teacher-groups');
    await page.getByLabel('New group name').fill(groupName);
    await page.getByRole('button', { name: 'Add group' }).click();
    await expect(page.getByText(groupName)).toBeVisible();

    // Create a teacher account (FR-002)
    await page.goto('/admin/users');
    await page.getByRole('button', { name: 'New user' }).click();
    await page.getByLabel('Role').selectOption('teacher');
    await page.getByLabel('Name').fill(teacherName);
    await page.getByLabel('Email').fill(teacherEmail);
    await page.getByLabel('Password').fill('Password123!');
    await page.getByRole('button', { name: 'Create' }).click();
    await expect(page.getByText(teacherName)).toBeVisible();

    // Suspend it (FR-004)
    const row = page.getByRole('row', { name: teacherName });
    await row.getByRole('button', { name: 'Suspend' }).click();
    await expect(row.getByRole('button', { name: 'Unsuspend' })).toBeVisible();

    // Suspended teacher cannot sign in
    await page.context().clearCookies();
    await signIn(page, teacherEmail, 'Password123!');
    await expect(page.getByRole('alert')).toBeVisible();

    // Admin unsuspends it
    await signIn(page, ADMIN_EMAIL, ADMIN_PASSWORD);
    await page.goto('/admin/users');
    const row2 = page.getByRole('row', { name: teacherName });
    await row2.getByRole('button', { name: 'Unsuspend' }).click();
    await expect(row2.getByRole('button', { name: 'Suspend' })).toBeVisible();

    // Teacher can now sign in
    await page.context().clearCookies();
    await signIn(page, teacherEmail, 'Password123!');
    await expect(page).toHaveURL(/\/teacher/);
  });
});
