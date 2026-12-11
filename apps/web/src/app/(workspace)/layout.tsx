import { redirect } from 'next/navigation';
import { session } from '@/lib/session';
import Workspace from '@/components/workspace';

export default async function Layout({ children }: { children: React.ReactNode }) {
  const user = await session();
  if (!user) redirect('/');
  return <Workspace user={user}>{children}</Workspace>;
}
