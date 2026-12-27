import { requireAdmin } from '@/lib/auth';
import { AdminShell } from '@/components/admin-shell';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { admin } = await requireAdmin();
  return <AdminShell name={admin.display_name || admin.email} role={admin.role}>{children}</AdminShell>;
}
