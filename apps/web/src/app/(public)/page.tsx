import { session } from '@/lib/session';
import { redirect } from 'next/navigation';
import Login from '@/components/login';

export default async function Home() {
  if (await session()) redirect('/cabinet');
  return <Login/>;
}
