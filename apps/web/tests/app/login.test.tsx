import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { User } from '@school-portal/shared';
import { SessionProvider } from '@/lib/use-session';
import LoginPage from '@/app/(auth)/login/page';

const pushMock = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
}));

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

const admin: User = {
  id: '1',
  role: 'admin',
  name: 'Admin',
  email: 'admin@example.com',
  status: 'active',
  teacherGroupId: null,
};

describe('LoginPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    pushMock.mockClear();
  });

  it('signs in and redirects to the role home page', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ message: 'Not signed in' }, 401)) // initial session fetch
      .mockResolvedValueOnce(jsonResponse(admin)); // login
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(
      <SessionProvider>
        <LoginPage />
      </SessionProvider>
    );

    await user.type(screen.getByLabelText('Email'), 'admin@example.com');
    await user.type(screen.getByLabelText('Password'), 'Password123!');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => expect(pushMock).toHaveBeenCalledWith('/admin/users'));
  });

  it('shows an error message on invalid credentials', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ message: 'Not signed in' }, 401))
      .mockResolvedValueOnce(jsonResponse({ message: 'Invalid credentials' }, 401));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(
      <SessionProvider>
        <LoginPage />
      </SessionProvider>
    );

    await user.type(screen.getByLabelText('Email'), 'admin@example.com');
    await user.type(screen.getByLabelText('Password'), 'wrong');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid credentials');
  });

  it('shows a generic error message on a non-API login failure', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ message: 'Not signed in' }, 401))
      .mockRejectedValueOnce(new Error('network down'));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(
      <SessionProvider>
        <LoginPage />
      </SessionProvider>
    );

    await user.type(screen.getByLabelText('Email'), 'admin@example.com');
    await user.type(screen.getByLabelText('Password'), 'wrong');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong. Please try again.');
  });

  it('has a Google sign-in link', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ message: 'Not signed in' }, 401)));
    render(
      <SessionProvider>
        <LoginPage />
      </SessionProvider>
    );

    expect(await screen.findByRole('link', { name: 'Sign in with Google' })).toHaveAttribute(
      'href',
      '/api/v0/auth/google'
    );
  });
});
