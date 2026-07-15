import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { TeacherGroup } from '@school-portal/shared';
import AdminTeacherGroupsPage from '@/app/admin/teacher-groups/page';

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

const group: TeacherGroup = { id: 'g1', name: 'Math Department' };

describe('Admin teacher groups page', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('lists teacher groups fetched from the API', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse([group])));

    render(<AdminTeacherGroupsPage />);

    expect(await screen.findByText('Math Department')).toBeInTheDocument();
  });

  it('creates a new teacher group', async () => {
    const created: TeacherGroup = { id: 'g2', name: 'Science Department' };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse(created, 201))
      .mockResolvedValueOnce(jsonResponse([created]));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<AdminTeacherGroupsPage />);

    await user.type(await screen.findByLabelText('New group name'), 'Science Department');
    await user.click(screen.getByRole('button', { name: 'Add group' }));

    await waitFor(() => expect(screen.getByText('Science Department')).toBeInTheDocument());
  });

  it('renames a teacher group', async () => {
    const renamed: TeacherGroup = { id: 'g1', name: 'Math & Physics' };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([group]))
      .mockResolvedValueOnce(jsonResponse(renamed))
      .mockResolvedValueOnce(jsonResponse([renamed]));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<AdminTeacherGroupsPage />);

    await user.click(await screen.findByRole('button', { name: 'Rename' }));
    const input = screen.getByDisplayValue('Math Department');
    await user.clear(input);
    await user.type(input, 'Math & Physics');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.getByText('Math & Physics')).toBeInTheDocument());
  });

  it('deletes a teacher group and surfaces a conflict error', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([group]))
      .mockResolvedValueOnce(jsonResponse({ message: 'Teacher group still has teachers assigned to it' }, 409));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<AdminTeacherGroupsPage />);

    await user.click(await screen.findByRole('button', { name: 'Delete' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('still has teachers assigned');
  });

  it('deletes a teacher group successfully', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([group]))
      .mockResolvedValueOnce(jsonResponse({}, 204))
      .mockResolvedValueOnce(jsonResponse([]));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<AdminTeacherGroupsPage />);
    await user.click(await screen.findByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(screen.queryByText('Math Department')).not.toBeInTheDocument());
  });

  it('shows a generic error message when loading fails with a non-API error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')));
    render(<AdminTeacherGroupsPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to load teacher groups');
  });

  it('surfaces an API error message when loading fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ message: 'Forbidden' }, 403)));
    render(<AdminTeacherGroupsPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Forbidden');
  });

  it('shows a generic error message when create fails with a non-API error', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse([])).mockRejectedValueOnce(new Error('boom'));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<AdminTeacherGroupsPage />);
    await user.type(await screen.findByLabelText('New group name'), 'X');
    await user.click(screen.getByRole('button', { name: 'Add group' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to create teacher group');
  });

  it('surfaces an API error message when create fails (e.g. duplicate name)', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse({ message: 'Teacher group name already in use' }, 409));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<AdminTeacherGroupsPage />);
    await user.type(await screen.findByLabelText('New group name'), 'X');
    await user.click(screen.getByRole('button', { name: 'Add group' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Teacher group name already in use');
  });

  it('shows an error message when rename fails', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse([group])).mockRejectedValueOnce(new Error('boom'));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<AdminTeacherGroupsPage />);
    await user.click(await screen.findByRole('button', { name: 'Rename' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to rename teacher group');
  });

  it('surfaces an API error message when rename fails', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([group]))
      .mockResolvedValueOnce(jsonResponse({ message: 'Teacher group not found' }, 404));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<AdminTeacherGroupsPage />);
    await user.click(await screen.findByRole('button', { name: 'Rename' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Teacher group not found');
  });

  it('shows a generic error message when delete fails with a non-API error', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse([group])).mockRejectedValueOnce(new Error('boom'));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<AdminTeacherGroupsPage />);
    await user.click(await screen.findByRole('button', { name: 'Delete' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to delete teacher group');
  });
});
