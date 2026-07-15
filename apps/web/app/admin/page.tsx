import { redirect } from 'next/navigation';

export default function AdminHomePage() {
  return redirect('/admin/users');
}
