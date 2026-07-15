import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Submission, User } from '@school-portal/shared';
import TeacherGradingPage from '@/app/teacher/classes/[classId]/assignments/[assignmentId]/page';

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

vi.mock('next/navigation', () => ({
  useParams: () => ({ classId: 'class-1', assignmentId: 'assignment-1' }),
}));

const student: User = {
  id: 's1',
  role: 'student',
  name: 'Grace Hopper',
  email: 'grace@example.com',
  status: 'active',
  teacherGroupId: null,
};

const ungradedSubmission: Submission = {
  id: 'sub-1',
  assignmentId: 'assignment-1',
  studentId: 's1',
  body: 'My essay answer',
  submittedAt: new Date().toISOString(),
  grade: null,
};

describe('Teacher grading page', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('shows ungraded submissions with the student name resolved from the roster', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([ungradedSubmission]))
      .mockResolvedValueOnce(jsonResponse([student]));
    vi.stubGlobal('fetch', fetchMock);

    render(<TeacherGradingPage />);

    expect(await screen.findByText('Grace Hopper')).toBeInTheDocument();
    expect(screen.getByText('My essay answer')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Grade' })).toBeInTheDocument();
  });

  it('submits a grade and shows the updated state', async () => {
    const gradedSubmission: Submission = {
      ...ungradedSubmission,
      grade: { score: 88, feedback: 'Nicely done', gradedAt: new Date().toISOString() },
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([ungradedSubmission]))
      .mockResolvedValueOnce(jsonResponse([student]))
      .mockResolvedValueOnce(jsonResponse(gradedSubmission))
      .mockResolvedValueOnce(jsonResponse([gradedSubmission]))
      .mockResolvedValueOnce(jsonResponse([student]));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<TeacherGradingPage />);

    await screen.findByText('Grace Hopper');
    await user.type(screen.getByLabelText('Score (0-100)'), '88');
    await user.type(screen.getByLabelText('Feedback'), 'Nicely done');
    await user.click(screen.getByRole('button', { name: 'Grade' }));

    await waitFor(() => expect(screen.getByRole('button', { name: 'Update grade' })).toBeInTheDocument());
  });

  it('shows a generic error message when loading fails with a non-API error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')));
    render(<TeacherGradingPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to load submissions');
  });

  it('shows a generic error message when saving a grade fails with a non-API error', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([ungradedSubmission]))
      .mockResolvedValueOnce(jsonResponse([student]))
      .mockRejectedValueOnce(new Error('boom'));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<TeacherGradingPage />);
    await screen.findByText('Grace Hopper');
    await user.type(screen.getByLabelText('Score (0-100)'), '50');
    await user.click(screen.getByRole('button', { name: 'Grade' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to save grade');
  });

  it('surfaces an API error message when loading fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ message: 'Forbidden' }, 403)));
    render(<TeacherGradingPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Forbidden');
  });

  it('falls back to the raw student id when the student is not in the roster', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([ungradedSubmission]))
      .mockResolvedValueOnce(jsonResponse([]));
    vi.stubGlobal('fetch', fetchMock);

    render(<TeacherGradingPage />);

    expect(await screen.findByText('s1')).toBeInTheDocument();
  });

  it('does nothing when Grade is clicked before any score is entered', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([ungradedSubmission]))
      .mockResolvedValueOnce(jsonResponse([student]));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<TeacherGradingPage />);

    await screen.findByText('Grace Hopper');
    await user.click(screen.getByRole('button', { name: 'Grade' }));

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows the existing score and feedback for an already-graded submission on initial load', async () => {
    const gradedSubmission: Submission = {
      ...ungradedSubmission,
      grade: { score: 88, feedback: 'Nicely done', gradedAt: new Date().toISOString() },
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([gradedSubmission]))
      .mockResolvedValueOnce(jsonResponse([student]));
    vi.stubGlobal('fetch', fetchMock);

    render(<TeacherGradingPage />);

    await screen.findByText('Grace Hopper');
    expect(screen.getByLabelText('Score (0-100)')).toHaveValue(88);
    expect(screen.getByLabelText('Feedback')).toHaveValue('Nicely done');
  });

  it('surfaces an API error message when saving a grade fails', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([ungradedSubmission]))
      .mockResolvedValueOnce(jsonResponse([student]))
      .mockResolvedValueOnce(jsonResponse({ message: 'Score must be between 0 and 100' }, 400));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<TeacherGradingPage />);
    await screen.findByText('Grace Hopper');
    await user.type(screen.getByLabelText('Score (0-100)'), '50');
    await user.click(screen.getByRole('button', { name: 'Grade' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Score must be between 0 and 100');
  });
});
