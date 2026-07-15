'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useSession } from '@/lib/use-session';
import { Button } from '@/components/ui/button';

const LINKS_BY_ROLE = {
  admin: [
    { href: '/admin/users', label: 'Users' },
    { href: '/admin/teacher-groups', label: 'Teacher Groups' },
  ],
  teacher: [{ href: '/teacher/classes', label: 'Classes' }],
  student: [{ href: '/student', label: 'Dashboard' }],
} as const;

export function Nav() {
  const { user, loading, logout } = useSession();
  const pathname = usePathname();
  const router = useRouter();

  if (loading || !user || pathname === '/login') {
    return null;
  }

  const links = LINKS_BY_ROLE[user.role];

  async function handleLogout() {
    await logout();
    router.push('/login');
  }

  return (
    <nav className="flex items-center justify-between border-b px-6 py-3">
      <div className="flex items-center gap-6">
        <span className="font-semibold">School Portal</span>
        {links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="text-sm text-muted-foreground hover:text-foreground"
          >
            {link.label}
          </Link>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <span className="text-sm text-muted-foreground">{user.name}</span>
        <Button variant="outline" size="sm" onClick={handleLogout}>
          Sign out
        </Button>
      </div>
    </nav>
  );
}
