import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Assignment, Class, User } from '@school-portal/shared';
import TeacherClassesPage from '@/app/teacher/classes/page';
import TeacherClassDetailPage from '@/app/teacher/classes/[classId]/page';

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

vi.mock('next/navigation', () => ({
  useParams: () => ({ classId: 'class-1' }),
}));

const cls: Class = { id: 'class-1', teacherId: 't1', name: 'Algebra I', description: 'Intro algebra' };

describe('Teacher classes list page', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('lists classes fetched from the API', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse([cls])));

    render(<TeacherClassesPage />);

    expect(await screen.findByText('Algebra I')).toBeInTheDocument();
    expect(screen.getByText('Intro algebra')).toBeInTheDocument();
  });

  it('creates a new class via the dialog form', async () => {
    const created: Class = { id: 'class-2', teacherId: 't1', name: 'Geometry', description: null };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse(created, 201))
      .mockResolvedValueOnce(jsonResponse([created]));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<TeacherClassesPage />);

    await user.click(await screen.findByRole('button', { name: 'New class' }));
    await user.type(screen.getByLabelText('Name'), 'Geometry');
    await user.type(screen.getByLabelText('Description'), 'Shapes and proofs');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => expect(screen.getByText('Geometry')).toBeInTheDocument());
  });

  it('shows a generic error message when loading fails with a non-API error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')));
    render(<TeacherClassesPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to load classes');
  });

  it('shows a generic error message when create fails with a non-API error', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse([])).mockRejectedValueOnce(new Error('boom'));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<TeacherClassesPage />);
    await user.click(await screen.findByRole('button', { name: 'New class' }));
    await user.type(screen.getByLabelText('Name'), 'X');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to create class');
  });

  it('surfaces an API error message when loading fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ message: 'Forbidden' }, 403)));
    render(<TeacherClassesPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Forbidden');
  });

  it('surfaces an API error message when create fails', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse({ message: 'Class name already in use' }, 409));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<TeacherClassesPage />);
    await user.click(await screen.findByRole('button', { name: 'New class' }));
    await user.type(screen.getByLabelText('Name'), 'X');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Class name already in use');
  });
});

describe('Teacher class detail page (roster + assignments)', () => {
  const student: User = {
    id: 's1',
    role: 'student',
    name: 'Grace Hopper',
    email: 'grace@example.com',
    status: 'active',
    teacherGroupId: null,
  };
  const assignment: Assignment = {
    id: 'a1',
    classId: 'class-1',
    title: 'Essay 1',
    instructions: null,
    publishedAt: new Date().toISOString(),
  };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('shows the roster and lets the teacher remove a student', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([student])) // roster
      .mockResolvedValueOnce(jsonResponse([student])) // all students
      .mockResolvedValueOnce(jsonResponse([assignment])) // assignments
      .mockResolvedValueOnce(jsonResponse({}, 204)) // remove
      .mockResolvedValueOnce(jsonResponse([])) // roster reload
      .mockResolvedValueOnce(jsonResponse([student])) // all students reload
      .mockResolvedValueOnce(jsonResponse([assignment])); // assignments reload
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<TeacherClassDetailPage />);

    expect(await screen.findByText('Grace Hopper')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove' }));

    await waitFor(() => expect(screen.queryByText('Grace Hopper')).not.toBeInTheDocument());
  });

  it('adds a student to the class', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([])) // roster
      .mockResolvedValueOnce(jsonResponse([student])) // all students
      .mockResolvedValueOnce(jsonResponse([])) // assignments
      .mockResolvedValueOnce(jsonResponse({}, 204)) // add
      .mockResolvedValueOnce(jsonResponse([student])) // roster reload
      .mockResolvedValueOnce(jsonResponse([student])) // all students reload
      .mockResolvedValueOnce(jsonResponse([])); // assignments reload
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<TeacherClassDetailPage />);

    const select = await screen.findByLabelText('Add student');
    await user.selectOptions(select, student.id);
    await user.click(screen.getByRole('button', { name: 'Add' }));

    await waitFor(() => expect(screen.getByText('Grace Hopper')).toBeInTheDocument());
  });

  it('does nothing when the add-student form is submitted with no student selected', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([student]))
      .mockResolvedValueOnce(jsonResponse([]));
    vi.stubGlobal('fetch', fetchMock);

    render(<TeacherClassDetailPage />);

    const select = await screen.findByLabelText('Add student');
    fireEvent.submit(select.closest('form')!);

    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('publishes a new assignment', async () => {
    const newAssignment: Assignment = {
      id: 'a2',
      classId: 'class-1',
      title: 'Essay 2',
      instructions: null,
      publishedAt: new Date().toISOString(),
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse(newAssignment, 201))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([newAssignment]));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<TeacherClassDetailPage />);

    await user.type(await screen.findByLabelText('Title'), 'Essay 2');
    await user.type(screen.getByLabelText('Instructions'), 'Write 500 words');
    await user.click(screen.getByRole('button', { name: 'Publish assignment' }));

    await waitFor(() => expect(screen.getByText('Essay 2')).toBeInTheDocument());
  });

  it('shows a generic error message when loading the class fails with a non-API error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')));
    render(<TeacherClassDetailPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to load class');
  });

  it('shows an error message when removing a student fails', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([student]))
      .mockResolvedValueOnce(jsonResponse([student]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockRejectedValueOnce(new Error('boom'));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<TeacherClassDetailPage />);
    await user.click(await screen.findByRole('button', { name: 'Remove' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to remove student');
  });

  it('shows an error message when adding a student fails', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([student]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockRejectedValueOnce(new Error('boom'));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<TeacherClassDetailPage />);
    const select = await screen.findByLabelText('Add student');
    await user.selectOptions(select, student.id);
    await user.click(screen.getByRole('button', { name: 'Add' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to add student');
  });

  it('shows a generic error message when publishing an assignment fails with a non-API error', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockRejectedValueOnce(new Error('boom'));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<TeacherClassDetailPage />);
    await user.type(await screen.findByLabelText('Title'), 'Essay 3');
    await user.click(screen.getByRole('button', { name: 'Publish assignment' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to publish assignment');
  });

  it('surfaces an API error message when loading the class fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ message: 'Forbidden' }, 403)));
    render(<TeacherClassDetailPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Forbidden');
  });

  it('surfaces an API error message when removing a student fails', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([student]))
      .mockResolvedValueOnce(jsonResponse([student]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse({ message: 'Student not enrolled' }, 404));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<TeacherClassDetailPage />);
    await user.click(await screen.findByRole('button', { name: 'Remove' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Student not enrolled');
  });

  it('surfaces an API error message when adding a student fails', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([student]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse({ message: 'Student already enrolled' }, 409));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<TeacherClassDetailPage />);
    const select = await screen.findByLabelText('Add student');
    await user.selectOptions(select, student.id);
    await user.click(screen.getByRole('button', { name: 'Add' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Student already enrolled');
  });

  it('surfaces an API error message when publishing an assignment fails', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse({ message: 'Class not found' }, 404));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<TeacherClassDetailPage />);
    await user.type(await screen.findByLabelText('Title'), 'Essay 3');
    await user.click(screen.getByRole('button', { name: 'Publish assignment' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Class not found');
  });
});
