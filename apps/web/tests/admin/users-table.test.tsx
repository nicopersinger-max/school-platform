import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { User } from '@school-portal/shared';
import AdminUsersPage from '@/app/admin/users/page';

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

const teacher: User = {
  id: '1',
  role: 'teacher',
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  status: 'active',
  teacherGroupId: null,
};

describe('Admin users page', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('lists users fetched from the API', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse([teacher])));

    render(<AdminUsersPage />);

    expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument();
    expect(screen.getByText('ada@example.com')).toBeInTheDocument();
  });

  it('shows an error message when loading fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ message: 'Forbidden' }, 403)));

    render(<AdminUsersPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Forbidden');
  });

  it('creates a new user via the dialog form', async () => {
    const created: User = {
      id: '2',
      role: 'student',
      name: 'Grace Hopper',
      email: 'grace@example.com',
      status: 'active',
      teacherGroupId: null,
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse(created, 201))
      .mockResolvedValueOnce(jsonResponse([created]));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<AdminUsersPage />);

    await user.click(await screen.findByRole('button', { name: 'New user' }));
    await user.type(screen.getByLabelText('Name'), 'Grace Hopper');
    await user.type(screen.getByLabelText('Email'), 'grace@example.com');
    await user.type(screen.getByLabelText('Password'), 'Password123!');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => expect(screen.getByText('Grace Hopper')).toBeInTheDocument());
  });

  it('creates a new student via the role dropdown', async () => {
    const created: User = {
      id: '3',
      role: 'student',
      name: 'Grace Hopper',
      email: 'grace@example.com',
      status: 'active',
      teacherGroupId: null,
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse(created, 201))
      .mockResolvedValueOnce(jsonResponse([created]));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<AdminUsersPage />);

    await user.click(await screen.findByRole('button', { name: 'New user' }));
    await user.selectOptions(screen.getByLabelText('Role'), 'student');
    await user.type(screen.getByLabelText('Name'), 'Grace Hopper');
    await user.type(screen.getByLabelText('Email'), 'grace@example.com');
    await user.type(screen.getByLabelText('Password'), 'Password123!');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => expect(screen.getByText('Grace Hopper')).toBeInTheDocument());
  });

  it('toggles suspend/unsuspend for a user', async () => {
    const suspended: User = { ...teacher, status: 'suspended' };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([teacher]))
      .mockResolvedValueOnce(jsonResponse(suspended))
      .mockResolvedValueOnce(jsonResponse([suspended]));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<AdminUsersPage />);

    await user.click(await screen.findByRole('button', { name: 'Suspend' }));

    await waitFor(() => expect(screen.getByRole('button', { name: 'Unsuspend' })).toBeInTheDocument());
  });

  it('unsuspends an already-suspended user', async () => {
    const suspended: User = { ...teacher, status: 'suspended' };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([suspended]))
      .mockResolvedValueOnce(jsonResponse(teacher))
      .mockResolvedValueOnce(jsonResponse([teacher]));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<AdminUsersPage />);
    await user.click(await screen.findByRole('button', { name: 'Unsuspend' }));

    await waitFor(() => expect(screen.getByRole('button', { name: 'Suspend' })).toBeInTheDocument());
  });

  it('shows a generic error message when create fails with a non-API error', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse([])).mockRejectedValueOnce(new Error('boom'));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<AdminUsersPage />);
    await user.click(await screen.findByRole('button', { name: 'New user' }));
    await user.type(screen.getByLabelText('Name'), 'X');
    await user.type(screen.getByLabelText('Email'), 'x@example.com');
    await user.type(screen.getByLabelText('Password'), 'Password123!');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to create user');
  });

  it('shows an error message when suspending fails', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse([teacher])).mockRejectedValueOnce(new Error('boom'));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<AdminUsersPage />);
    await user.click(await screen.findByRole('button', { name: 'Suspend' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to update user');
  });

  it('shows a generic error message when loading fails with a non-API (network) error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')));
    render(<AdminUsersPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to load users');
  });

  it('surfaces an API error message when create fails (e.g. email already in use)', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse({ message: 'Email already in use' }, 409));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<AdminUsersPage />);
    await user.click(await screen.findByRole('button', { name: 'New user' }));
    await user.type(screen.getByLabelText('Name'), 'X');
    await user.type(screen.getByLabelText('Email'), 'x@example.com');
    await user.type(screen.getByLabelText('Password'), 'Password123!');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Email already in use');
  });

  it('surfaces an API error message when suspending fails', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([teacher]))
      .mockResolvedValueOnce(jsonResponse({ message: 'User not found' }, 404));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<AdminUsersPage />);
    await user.click(await screen.findByRole('button', { name: 'Suspend' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('User not found');
  });
});
