import { test, expect } from '@playwright/test';

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL || 'admin@school-portal.local';
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || 'ChangeMe123!';

test.describe('Chatbot (extra credit, isolated)', () => {
  test('the widget is available to signed-in users and the rest of the app is unaffected when the chatbot is unavailable', async ({
    page,
  }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill(ADMIN_EMAIL);
    await page.getByLabel('Password').fill(ADMIN_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/admin/);

    // Acceptance Scenario 1: signed-in user can ask the chatbot a question.
    await page.getByRole('button', { name: 'Ask a question' }).click();
    await page.getByLabel('Question').fill('What classes am I in?');
    await page.getByRole('button', { name: 'Ask' }).click();

    // This sandbox has no ANTHROPIC_API_KEY configured, so the honest,
    // real behavior here is a graceful "unavailable" message rather than a
    // grounded answer — that path is covered for real by the backend
    // integration test (chatbot.test.ts) with a mocked LLM response.
    await expect(page.getByRole('alert')).toBeVisible();
    await page.getByRole('button', { name: 'Close' }).click();

    // Acceptance Scenario 2: the rest of the app is unaffected by the
    // chatbot being unavailable.
    await page.goto('/admin/users');
    await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible();
    await page.goto('/admin/teacher-groups');
    await expect(page.getByRole('heading', { name: 'Teacher Groups' })).toBeVisible();
  });
});
