import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Assignment, Submission } from '@school-portal/shared';
import StudentAssignmentPage from '@/app/student/assignments/[assignmentId]/page';

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

vi.mock('next/navigation', () => ({
  useParams: () => ({ assignmentId: 'a1' }),
}));

const assignment: Assignment = {
  id: 'a1',
  classId: 'c1',
  title: 'Cell Quiz',
  instructions: 'Answer in full sentences.',
  publishedAt: new Date().toISOString(),
};

describe('Student assignment submission page', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('lets the student submit an answer', async () => {
    const created: Submission = {
      id: 'sub-1',
      assignmentId: 'a1',
      studentId: 's1',
      body: 'The mitochondria is the powerhouse of the cell.',
      submittedAt: new Date().toISOString(),
      grade: null,
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([assignment]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse(created, 201))
      .mockResolvedValueOnce(jsonResponse([assignment]))
      .mockResolvedValueOnce(jsonResponse([created]));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<StudentAssignmentPage />);

    expect(await screen.findByText('Cell Quiz')).toBeInTheDocument();
    await user.type(
      screen.getByLabelText('Your answer'),
      'The mitochondria is the powerhouse of the cell.'
    );
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() => expect(screen.getByRole('button', { name: 'Resubmit' })).toBeInTheDocument());
  });

  it('shows the grade and feedback once graded', async () => {
    const gradedSubmission: Submission = {
      id: 'sub-1',
      assignmentId: 'a1',
      studentId: 's1',
      body: 'My answer',
      submittedAt: new Date().toISOString(),
      grade: { score: 85, feedback: 'Well done', gradedAt: new Date().toISOString() },
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([assignment]))
      .mockResolvedValueOnce(jsonResponse([gradedSubmission]));
    vi.stubGlobal('fetch', fetchMock);

    render(<StudentAssignmentPage />);

    expect(await screen.findByText('Grade: 85/100')).toBeInTheDocument();
    expect(screen.getByText('Well done')).toBeInTheDocument();
  });

  it('shows "Assignment not found" when the id does not match any assignment', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(jsonResponse([])).mockResolvedValueOnce(jsonResponse([]))
    );
    render(<StudentAssignmentPage />);
    expect(await screen.findByText('Assignment not found.')).toBeInTheDocument();
  });

  it('shows a generic error message on a non-API load failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')));
    render(<StudentAssignmentPage />);
    expect(await screen.findByText('Assignment not found.')).toBeInTheDocument();
  });

  it('surfaces an API error message on load failure (still shows "Assignment not found")', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ message: 'Not signed in' }, 401)));
    render(<StudentAssignmentPage />);
    expect(await screen.findByText('Assignment not found.')).toBeInTheDocument();
  });

  it('shows a generic error message when submitting fails with a non-API error', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([assignment]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockRejectedValueOnce(new Error('boom'));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<StudentAssignmentPage />);
    await screen.findByText('Cell Quiz');
    await user.type(screen.getByLabelText('Your answer'), 'answer');
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to submit');
  });

  it('surfaces an API error message when submitting fails (e.g. not enrolled)', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([assignment]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse({ message: "Not enrolled in this assignment's class" }, 403));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<StudentAssignmentPage />);
    await screen.findByText('Cell Quiz');
    await user.type(screen.getByLabelText('Your answer'), 'answer');
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(await screen.findByRole('alert')).toHaveTextContent("Not enrolled in this assignment's class");
  });
});
