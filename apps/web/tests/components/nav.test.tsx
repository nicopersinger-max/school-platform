import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { User } from '@school-portal/shared';
import { SessionProvider } from '@/lib/use-session';
import { Nav } from '@/components/nav';

let mockPathname = '/admin/users';
const pushMock = vi.fn();

vi.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({ push: pushMock }),
}));

vi.mock('next/link', () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>,
}));

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

function renderNav() {
  return render(
    <SessionProvider>
      <Nav />
    </SessionProvider>
  );
}

describe('Nav', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    pushMock.mockClear();
    mockPathname = '/admin/users';
  });

  it('renders nothing while the session is loading or signed out', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ message: 'Not signed in' }, 401)));
    const { container } = renderNav();
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it('renders nothing on the /login page even if signed in', async () => {
    mockPathname = '/login';
    const admin: User = {
      id: '1',
      role: 'admin',
      name: 'Admin',
      email: 'a@example.com',
      status: 'active',
      teacherGroupId: null,
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(admin)));
    const { container } = renderNav();
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it('shows admin links for an admin user', async () => {
    const admin: User = {
      id: '1',
      role: 'admin',
      name: 'Admin User',
      email: 'a@example.com',
      status: 'active',
      teacherGroupId: null,
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(admin)));
    renderNav();
    expect(await screen.findByText('Users')).toBeInTheDocument();
    expect(screen.getByText('Teacher Groups')).toBeInTheDocument();
    expect(screen.getByText('Admin User')).toBeInTheDocument();
  });

  it('shows teacher links for a teacher user', async () => {
    const teacher: User = {
      id: '2',
      role: 'teacher',
      name: 'Teacher User',
      email: 't@example.com',
      status: 'active',
      teacherGroupId: null,
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(teacher)));
    renderNav();
    expect(await screen.findByText('Classes')).toBeInTheDocument();
  });

  it('shows student links for a student user', async () => {
    const student: User = {
      id: '3',
      role: 'student',
      name: 'Student User',
      email: 's@example.com',
      status: 'active',
      teacherGroupId: null,
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(student)));
    renderNav();
    expect(await screen.findByText('Dashboard')).toBeInTheDocument();
  });

  it('signs out and redirects to /login', async () => {
    const admin: User = {
      id: '1',
      role: 'admin',
      name: 'Admin User',
      email: 'a@example.com',
      status: 'active',
      teacherGroupId: null,
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(admin))
      .mockResolvedValueOnce(jsonResponse({ message: 'Signed out' }));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    renderNav();
    await user.click(await screen.findByRole('button', { name: 'Sign out' }));

    await waitFor(() => expect(pushMock).toHaveBeenCalledWith('/login'));
  });
});
