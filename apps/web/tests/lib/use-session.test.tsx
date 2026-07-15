import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { User } from '@school-portal/shared';
import { SessionProvider, useSession } from '@/lib/use-session';

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

const testUser: User = {
  id: '1',
  role: 'admin',
  name: 'Admin',
  email: 'admin@example.com',
  status: 'active',
  teacherGroupId: null,
};

function Consumer() {
  const { user, loading, logout, setUser } = useSession();
  if (loading) return <div>Loading</div>;
  return (
    <div>
      <div data-testid="user">{user ? user.name : 'none'}</div>
      <button onClick={() => logout()}>Logout</button>
      <button onClick={() => setUser(testUser)}>SetUser</button>
    </div>
  );
}

describe('SessionProvider / useSession', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('loads the current user on mount', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(testUser)));
    render(
      <SessionProvider>
        <Consumer />
      </SessionProvider>
    );
    await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent('Admin'));
  });

  it('shows no user when the session fetch fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ message: 'Not signed in' }, 401)));
    render(
      <SessionProvider>
        <Consumer />
      </SessionProvider>
    );
    await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent('none'));
  });

  it('logs out and clears the user', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(testUser))
      .mockResolvedValueOnce(jsonResponse({ message: 'Signed out' }));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(
      <SessionProvider>
        <Consumer />
      </SessionProvider>
    );
    await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent('Admin'));

    await user.click(screen.getByRole('button', { name: 'Logout' }));
    await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent('none'));
  });

  it('setUser immediately updates the shared session state', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ message: 'Not signed in' }, 401)));
    const user = userEvent.setup();
    render(
      <SessionProvider>
        <Consumer />
      </SessionProvider>
    );
    await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent('none'));

    await user.click(screen.getByRole('button', { name: 'SetUser' }));
    expect(screen.getByTestId('user')).toHaveTextContent('Admin');
  });

  it('throws when used outside a SessionProvider', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    function BadConsumer() {
      useSession();
      return null;
    }
    expect(() => render(<BadConsumer />)).toThrow('useSession must be used within a SessionProvider');
    consoleError.mockRestore();
  });
});
