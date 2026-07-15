import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';

const { redirectMock } = vi.hoisted(() => ({ redirectMock: vi.fn() }));
vi.mock('next/navigation', () => ({ redirect: redirectMock }));

import HomePage from '@/app/page';
import AdminHomePage from '@/app/admin/page';

describe('root redirect pages', () => {
  it('HomePage redirects to /login', () => {
    render(<HomePage />);
    expect(redirectMock).toHaveBeenCalledWith('/login');
  });

  it('AdminHomePage redirects to /admin/users', () => {
    render(<AdminHomePage />);
    expect(redirectMock).toHaveBeenCalledWith('/admin/users');
  });
});
