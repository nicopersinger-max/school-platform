import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { Assignment, Class, Submission } from '@school-portal/shared';
import StudentDashboardPage from '@/app/student/page';

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

const cls: Class = { id: 'c1', teacherId: 't1', name: 'Biology', description: 'Intro biology' };
const assignmentUngraded: Assignment = {
  id: 'a1',
  classId: 'c1',
  title: 'Cell Quiz',
  instructions: null,
  publishedAt: new Date().toISOString(),
};
const assignmentGraded: Assignment = {
  id: 'a2',
  classId: 'c1',
  title: 'Lab Report',
  instructions: null,
  publishedAt: new Date().toISOString(),
};

describe('Student dashboard page', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('shows enrolled classes and assignment status', async () => {
    const submissions: Submission[] = [
      {
        id: 'sub-1',
        assignmentId: 'a1',
        studentId: 's1',
        body: 'my answer',
        submittedAt: new Date().toISOString(),
        grade: null,
      },
      {
        id: 'sub-2',
        assignmentId: 'a2',
        studentId: 's1',
        body: 'my report',
        submittedAt: new Date().toISOString(),
        grade: { score: 91, feedback: 'Great', gradedAt: new Date().toISOString() },
      },
    ];
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([cls]))
      .mockResolvedValueOnce(jsonResponse([assignmentUngraded, assignmentGraded]))
      .mockResolvedValueOnce(jsonResponse(submissions));
    vi.stubGlobal('fetch', fetchMock);

    render(<StudentDashboardPage />);

    expect(await screen.findByText('Biology')).toBeInTheDocument();
    expect(screen.getByText('Cell Quiz')).toBeInTheDocument();
    expect(screen.getByText('Submitted, awaiting grade')).toBeInTheDocument();
    expect(screen.getByText('Graded: 91/100')).toBeInTheDocument();
  });

  it('shows "Not submitted" when there is no submission at all', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([cls]))
      .mockResolvedValueOnce(jsonResponse([assignmentUngraded]))
      .mockResolvedValueOnce(jsonResponse([]));
    vi.stubGlobal('fetch', fetchMock);

    render(<StudentDashboardPage />);

    expect(await screen.findByText('Not submitted')).toBeInTheDocument();
  });

  it('shows an error message when loading fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ message: 'Not signed in' }, 401)));

    render(<StudentDashboardPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Not signed in');
  });

  it('shows a generic error message on a non-API (network) failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')));
    render(<StudentDashboardPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to load dashboard');
  });
});
